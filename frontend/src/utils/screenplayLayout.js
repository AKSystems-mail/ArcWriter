// Screenplay layout — mirrors backend/app/services/pdf_service.py. Keep both in sync.
// Industry standard (Final Draft / WriterSolo): US Letter, 1.5in left / 1.0in right / 1.0in top /
// 1.0in bottom margins, Courier 12pt, 6 lines per inch (12pt line pitch).
export const PAGE_LINES = 54; // 9in text area / 12pt line pitch

// block type -> [characters per line, blank 12pt line after]
export const BLOCK_LAYOUT = {
  'Scene Heading': [60, true],
  'Action': [60, true],
  'Character': [23, false],
  'Dialogue': [35, true],
  'Parenthetical': [25, false],
  'Act Break': [60, true],
};

// Greedy word wrap identical to wrap_lines() in pdf_service.py.
// Returns [{ text, start, end }] — start/end are char offsets into the source text,
// so a page break inside a block can slice the text without losing or inventing a space.
export function wrapLines(text, chars) {
  const src = String(text ?? '');
  const out = [];
  let paraStart = 0;
  for (const para of src.split('\n')) {
    let line = '';
    let start = paraStart;
    let at = 0;
    for (const word of para.split(' ')) {
      const wordAt = paraStart + at;
      if (line && line.length + 1 + word.length <= chars) {
        line += ' ' + word;
      } else if (!line) {
        let w = word;
        let wAt = wordAt;
        while (w.length > chars) { out.push({ text: w.slice(0, chars), start: wAt, end: wAt + chars }); w = w.slice(chars); wAt += chars; }
        line = w; start = wAt;
      } else {
        out.push({ text: line, start, end: start + line.length });
        let w = word;
        let wAt = wordAt;
        while (w.length > chars) { out.push({ text: w.slice(0, chars), start: wAt, end: wAt + chars }); w = w.slice(chars); wAt += chars; }
        line = w; start = wAt;
      }
      at += word.length + 1;
    }
    out.push({ text: line, start, end: start + line.length });
    paraStart += para.length + 1;
  }
  return out;
}

export function wrapText(text, chars) {
  return wrapLines(text, chars).map(l => l.text);
}

export function blockUnits(block) {
  const [chars, gap] = BLOCK_LAYOUT[block.type] || BLOCK_LAYOUT.Action;
  return wrapText(block.text, chars).length + (gap ? 1 : 0);
}

// A Character cue / parenthetical must share its page with any cue/parenthetical that follows it
// plus at least 2 lines of the dialogue after those (a cue alone at the bottom is an orphan).
function dialogueRoom(blocks, index) {
  let j = index + 1;
  let extra = 0;
  while (j < blocks.length && (blocks[j].type === 'Character' || blocks[j].type === 'Parenthetical')) {
    extra += blockUnits(blocks[j]);
    j++;
  }
  if (j >= blocks.length || blocks[j].type !== 'Dialogue') return 0;
  return extra + Math.min(2, wrapText(blocks[j].text, BLOCK_LAYOUT.Dialogue[0]).length);
}

function segment(block, index, wrapped, fromLine, toLine, cue, part, more) {
  const text = block.text || '';
  const from = fromLine === 0 ? 0 : wrapped[fromLine].start;
  // A head ends at the end of its last line, not at the next line's start: keeping the "\n" or
  // " " separator out of the textarea stops a trailing newline rendering as an extra line, and
  // handleTextChange() rebuilds the text as slice(0, from) + value + slice(to), so it survives.
  const to = toLine >= wrapped.length ? text.length : wrapped[toLine - 1].end;
  const [chars, gap] = BLOCK_LAYOUT[block.type] || BLOCK_LAYOUT.Action;
  return {
    key: `${block.id}:${part}`,
    id: block.id, index, type: block.type || 'Action', text,
    from, to, value: text.slice(from, to),
    cue,                                   // (CONT'D) cue lines above a dialogue continuation
    more,                                  // dialogue head: print "(MORE)" under it
    gap: gap && toLine >= wrapped.length,  // blank line after the block's last part
    chars,
  };
}

// Splits a block across pages the way Final Draft does: Action breaks at any line,
// Dialogue breaks with "(MORE)" / cue "(CONT'D)"; cues, parentheticals, sluglines and
// act breaks never split. Mirrors paginate_script() in pdf_service.py.
export function paginate(blocks) {
  const pages = [];
  let page = [];
  let units = 0;
  let charName = '';
  const newPage = () => { pages.push(page); page = []; units = 0; };

  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index];
    const type = block.type || 'Action';
    const [chars, gap] = BLOCK_LAYOUT[type] || BLOCK_LAYOUT.Action;
    const wrapped = wrapLines(block.text || '', chars);
    const gapUnits = gap ? 1 : 0;
    const keep = (type === 'Character' || type === 'Parenthetical') ? dialogueRoom(blocks, index) : 0;
    const splittable = type === 'Action' || type === 'Dialogue';
    let cue = null;
    let from = 0;
    let part = 0;

    for (;;) {
      const rest = wrapped.length - from;
      const cueUnits = cue ? cue.length : 0;
      const total = cueUnits + rest + gapUnits;
      if (units + total + keep <= PAGE_LINES) {
        page.push(segment(block, index, wrapped, from, wrapped.length, cue, part, false));
        units += total;
        if (type === 'Character') charName = (block.text || '').trim();
        break;
      }
      // (MORE) costs a line; both halves of a split need >= 2 lines so no orphans.
      const reserve = type === 'Dialogue' ? 1 : 0;
      const avail = PAGE_LINES - units - cueUnits - reserve;
      const split = splittable && avail >= 1 && rest > avail &&
                    (units === 0 || (avail >= 2 && rest - avail >= 2));
      if (split) {
        page.push(segment(block, index, wrapped, from, from + avail, cue, part, type === 'Dialogue'));
        units += cueUnits + avail + reserve;
        newPage();
        from += avail;
        part += 1;
        cue = type === 'Dialogue' ? wrapText(`${charName} (CONT'D)`, BLOCK_LAYOUT.Character[0]) : null;
        continue;
      }
      if (units === 0) {
        // Taller than a whole page on an empty page (only non-splittable types reach here): overflow.
        page.push(segment(block, index, wrapped, from, wrapped.length, cue, part, false));
        units += total;
        break;
      }
      newPage();
    }
  }
  if (page.length) pages.push(page);
  return pages;
}
