// Screenplay layout — mirrors backend/app/services/pdf_service.py. Keep both in sync.
// Industry standard (Final Draft / WriterSolo): US Letter, 1.5in left / 1.0in right / 1.0in top /
// 1.0in bottom margins, Courier 12pt, 6 lines per inch (12pt line pitch).
export const PAGE_LINES = 54; // 9in text area / 12pt line pitch
export const FIRST_PAGE_LINES = 48; // page 1 carries the "PRODUCTION ASSET / The Screenplay" heading (6 lines)

// block type -> [characters per line, blank 12pt line after]
export const BLOCK_LAYOUT = {
  'Scene Heading': [60, true],
  'Action': [60, true],
  'Character': [23, false],
  'Dialogue': [35, true],
  'Parenthetical': [25, false],
  'Act Break': [60, true],
};

// Greedy word wrap identical to wrap_text() in pdf_service.py.
export function wrapText(text, chars) {
  const out = [];
  for (const para of String(text || '').split('\n')) {
    let line = '';
    for (let word of para.split(' ')) {
      if (line && line.length + 1 + word.length <= chars) {
        line += ' ' + word;
      } else if (!line) {
        while (word.length > chars) { out.push(word.slice(0, chars)); word = word.slice(chars); }
        line = word;
      } else {
        out.push(line);
        while (word.length > chars) { out.push(word.slice(0, chars)); word = word.slice(chars); }
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

export function blockUnits(block) {
  const [chars, gap] = BLOCK_LAYOUT[block.type] || BLOCK_LAYOUT.Action;
  return wrapText(block.text, chars).length + (gap ? 1 : 0);
}

// Pages break at the same block the PDF renderer breaks at (see compile_master_deck).
export function paginate(blocks) {
  const pages = [];
  let page = [];
  let units = 0;
  let capacity = FIRST_PAGE_LINES;
  blocks.forEach((block, index) => {
    const u = blockUnits(block);
    if (units && units + u > capacity) {
      pages.push(page);
      page = [];
      units = 0;
      capacity = PAGE_LINES;
    }
    page.push({ ...block, index });
    units += u;
  });
  if (page.length) pages.push(page);
  return pages;
}
