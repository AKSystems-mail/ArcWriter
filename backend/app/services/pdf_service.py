from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image, PageBreak, Table, TableStyle
from reportlab.platypus.flowables import Flowable
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib import colors
from io import BytesIO
from datetime import datetime
from xml.sax.saxutils import escape
import requests
import qrcode
import logging
from typing import Dict, Any, List

logger = logging.getLogger(__name__)

# Screenplay layout — mirrors frontend/src/utils/screenplayLayout.js. Keep both in sync.
# Industry standard (Final Draft / WriterSolo): US Letter, 1.5in left / 1.0in right /
# 1.0in top / 1.0in bottom margins, Courier 12pt, 6 lines per inch (= 12pt line pitch).
SCRIPT_LINE_PT = 12
PAGE_LINES = 54  # 9in of text (11in - 1in - 1in) / 12pt line pitch
# block type -> (characters per line, blank 12pt line after the block)
BLOCK_LAYOUT = {
    'scene heading': (60, True),   # 6.0in column = 60 chars
    'slugline': (60, True),
    'action': (60, True),
    'character': (23, False),      # 3.7in from page edge, 2.3in wide
    'dialogue': (35, True),        # 2.5in from page edge, 3.5in wide
    'parenthetical': (25, False),  # 3.1in from page edge, 2.5in wide
    'act break': (60, True),
}


def wrap_lines(text: str, chars: int) -> List[Dict[str, Any]]:
    """Greedy word wrap identical to wrapLines() in screenplayLayout.js (screen + PDF page counts must match).

    Returns [{'text', 'start', 'end'}] with char offsets into the source text so a page
    break inside a block can slice the text without losing or inventing a space.
    """
    src = text or ''
    out = []
    para_start = 0
    for para in src.split('\n'):
        line = ''
        start = para_start
        at = 0
        for word in para.split(' '):
            word_at = para_start + at
            if line and len(line) + 1 + len(word) <= chars:
                line += ' ' + word
            elif not line:
                w, w_at = word, word_at
                while len(w) > chars:
                    out.append({'text': w[:chars], 'start': w_at, 'end': w_at + chars})
                    w, w_at = w[chars:], w_at + chars
                line, start = w, w_at
            else:
                out.append({'text': line, 'start': start, 'end': start + len(line)})
                w, w_at = word, word_at
                while len(w) > chars:
                    out.append({'text': w[:chars], 'start': w_at, 'end': w_at + chars})
                    w, w_at = w[chars:], w_at + chars
                line, start = w, w_at
            at += len(word) + 1
        out.append({'text': line, 'start': start, 'end': start + len(line)})
        para_start += len(para) + 1
    return out


def wrap_text(text, chars: int) -> List[str]:
    """Greedy word wrap identical to wrapText() in screenplayLayout.js (screen + PDF page counts must match)."""
    return [ln['text'] for ln in wrap_lines(text, chars)]


def block_units(block: Dict[str, Any]) -> int:
    chars, gap = BLOCK_LAYOUT.get((block.get('type') or 'Action').lower(), (60, True))
    return len(wrap_text(block.get('text'), chars)) + (1 if gap else 0)


def _dialogue_room(blocks: List[Dict[str, Any]], index: int) -> int:
    """Lines of the following Dialogue (plus any cue/parenthetical between) a cue must share its page with."""
    j = index + 1
    extra = 0
    while j < len(blocks) and (blocks[j].get('type') or '').lower() in ('character', 'parenthetical'):
        extra += block_units(blocks[j])
        j += 1
    if j >= len(blocks) or (blocks[j].get('type') or '').lower() != 'dialogue':
        return 0
    return extra + min(2, len(wrap_text(blocks[j].get('text'), BLOCK_LAYOUT['dialogue'][0])))


def _script_segment(block: Dict[str, Any], b_type: str, wrapped: List[Dict[str, Any]],
                    from_line: int, to_line: int, cue, more: bool):
    chars, gap = BLOCK_LAYOUT.get(b_type, (60, True))
    return {
        'type': b_type,
        'chars': chars,
        'lines': [ln['text'] for ln in wrapped[from_line:to_line]],
        'cue': cue,
        'more': more,
        'gap': bool(gap) and to_line >= len(wrapped),
    }


def paginate_script(blocks: List[Dict[str, Any]]) -> List[List[Dict[str, Any]]]:
    """Splits blocks across pages like Final Draft; mirrors paginate() in screenplayLayout.js."""
    pages: List[List[Dict[str, Any]]] = []
    page: List[Dict[str, Any]] = []
    units = 0
    char_name = ''

    for index, block in enumerate(blocks):
        b_type = (block.get('type') or 'Action').lower()
        text = block.get('text') or ''
        chars, gap = BLOCK_LAYOUT.get(b_type, (60, True))
        wrapped = wrap_lines(text, chars)
        gap_units = 1 if gap else 0
        keep = _dialogue_room(blocks, index) if b_type in ('character', 'parenthetical') else 0
        splittable = b_type in ('action', 'dialogue')
        cue = None
        from_line = 0
        part = 0
        while True:
            rest = len(wrapped) - from_line
            cue_units = len(cue) if cue else 0
            total = cue_units + rest + gap_units
            if units + total + keep <= PAGE_LINES:
                page.append(_script_segment(block, b_type, wrapped, from_line, len(wrapped), cue, False))
                units += total
                if b_type == 'character':
                    char_name = text.strip()
                break
            # (MORE) costs a line; both halves of a split need >= 2 lines so no orphans.
            reserve = 1 if b_type == 'dialogue' else 0
            avail = PAGE_LINES - units - cue_units - reserve
            split = splittable and avail >= 1 and rest > avail and (
                units == 0 or (avail >= 2 and rest - avail >= 2))
            if split:
                page.append(_script_segment(block, b_type, wrapped, from_line, from_line + avail, cue, b_type == 'dialogue'))
                units += cue_units + avail + reserve
                pages.append(page)
                page, units = [], 0
                from_line += avail
                part += 1
                cue = wrap_text(f"{char_name} (CONT'D)", BLOCK_LAYOUT['character'][0]) if b_type == 'dialogue' else None
                continue
            if units == 0:
                page.append(_script_segment(block, b_type, wrapped, from_line, len(wrapped), cue, False))
                units += total
                break
            pages.append(page)
            page, units = [], 0
    if page:
        pages.append(page)
    return pages


class _ScriptStart(Flowable):
    """Zero-size marker recording the physical page where the screenplay starts."""
    width = 0
    height = 0

    def __init__(self, doc):
        super().__init__()
        self.doc = doc

    def draw(self):
        self.doc._script_first_page = self.canv.getPageNumber()

class PDFService:
    def __init__(self):
        self.styles = getSampleStyleSheet()
        # Custom Branding Styles
        self.styles.add(ParagraphStyle(name='ArcTitle', fontSize=32, leading=36, alignment=TA_CENTER, fontName='Helvetica-Bold', textColor=colors.black))
        self.styles.add(ParagraphStyle(name='ArcLogline', fontSize=16, leading=20, alignment=TA_CENTER, fontName='Helvetica-Oblique', textColor=colors.grey))
        self.styles.add(ParagraphStyle(name='ArcHeading', fontSize=22, leading=26, fontName='Helvetica-Bold', spaceAfter=12))
        self.styles.add(ParagraphStyle(name='ArcSubHeading', fontSize=10, leading=14, fontName='Helvetica-Bold', textColor=colors.grey, uppercase=True, letterSpacing=2))
        self.styles.add(ParagraphStyle(name='ArcBody', fontSize=11, leading=15, fontName='Helvetica'))
        
        # Screenplay Standards (Courier)
        # Screenplay standards (Final Draft / WriterSolo): relative to the text frame
        # (6in wide: 1.5in left, 1.0in right on the page); see frontend/src/index.css.
        self.styles.add(ParagraphStyle(name='ScriptSlug', fontSize=12, leading=SCRIPT_LINE_PT, fontName='Courier-Bold', spaceAfter=12))
        self.styles.add(ParagraphStyle(name='ScriptAction', fontSize=12, leading=SCRIPT_LINE_PT, fontName='Courier', spaceAfter=12))
        self.styles.add(ParagraphStyle(name='ScriptChar', fontSize=12, leading=SCRIPT_LINE_PT, fontName='Courier', leftIndent=2.2*inch, rightIndent=1.5*inch))
        self.styles.add(ParagraphStyle(name='ScriptDialogue', fontSize=12, leading=SCRIPT_LINE_PT, fontName='Courier', leftIndent=1.0*inch, rightIndent=1.5*inch, spaceAfter=12))
        self.styles.add(ParagraphStyle(name='ScriptParenthetical', fontSize=12, leading=SCRIPT_LINE_PT, fontName='Courier', leftIndent=1.6*inch, rightIndent=1.9*inch))
        self.styles.add(ParagraphStyle(name='ScriptActBreak', fontSize=12, leading=SCRIPT_LINE_PT, fontName='Courier-Bold', alignment=TA_CENTER, spaceAfter=12))
        # A block that splits across pages: the head carries no blank line, and dialogue
        # gets a right-aligned "(MORE)" line (dialogue box, no spaceAfter).
        self.styles.add(ParagraphStyle(name='ScriptActionNoGap', parent=self.styles['ScriptAction'], spaceAfter=0))
        self.styles.add(ParagraphStyle(name='ScriptDialogueNoGap', parent=self.styles['ScriptDialogue'], spaceAfter=0))
        self.styles.add(ParagraphStyle(name='ScriptMore', parent=self.styles['ScriptDialogue'], alignment=TA_RIGHT, spaceAfter=0))
        
        # Industry Standard Title Page (Strict Courier)
        self.styles.add(ParagraphStyle(name='IndustryTitle', fontSize=12, fontName='Courier-Bold', alignment=TA_CENTER, leading=14, spaceAfter=12))
        self.styles.add(ParagraphStyle(name='IndustryStandard', fontSize=12, fontName='Courier', alignment=TA_CENTER, leading=14))
        self.styles.add(ParagraphStyle(name='IndustryContact', fontSize=12, fontName='Courier', alignment=TA_LEFT, leading=14))
        self.styles.add(ParagraphStyle(name='IndustryLegal', fontSize=10, fontName='Courier', alignment=TA_LEFT, leading=12))

    def _fetch_image(self, url: str):
        if not url or 'placehold.co' in url: return None
        try:
            resp = requests.get(url, timeout=10)
            if resp.ok: return BytesIO(resp.content)
        except Exception as e:
            logger.warning(f"PDFService: Failed to fetch {url}: {e}")
        return None

    def _generate_qr(self, data: str):
        qr = qrcode.QRCode(version=1, box_size=10, border=2)
        qr.add_data(data)
        qr.make(fit=True)
        img = qr.make_image(fill_color="black", back_color="white")
        buf = BytesIO()
        img.save(buf, format='PNG')
        buf.seek(0)
        return buf

    def _on_page(self, canvas, doc, watermark_text=None):
        """Canvas-level drawing for every page (Watermarks and Page Numbers)."""
        canvas.saveState()
        
        # 1. Watermark (Diagonal, Transparent)
        if watermark_text:
            canvas.setFont('Courier-Bold', 40)
            canvas.setStrokeColor(colors.grey)
            canvas.setFillColor(colors.grey)
            canvas.setStrokeAlpha(0.1)
            canvas.setFillAlpha(0.1)
            canvas.translate(3*inch, 3*inch)
            canvas.rotate(45)
            canvas.drawCentredString(0, 0, watermark_text.upper())
            canvas.setStrokeAlpha(1.0) # Reset
            canvas.setFillAlpha(1.0)
            
        # 2. Page Number (Top Right, flush to the right margin, 0.5in from the top)
        # Standard: title page and the first page of the screenplay are unnumbered.
        if doc.page > 1:
            first_script_page = getattr(doc, '_script_first_page', None)
            if first_script_page is not None and doc.page > first_script_page:
                canvas.setFont('Courier', 12)
                canvas.drawRightString(7.5*inch, 10.5*inch, f"{doc.page - first_script_page + 1}.")
            
        canvas.restoreState()

    def compile_master_deck(self, project_data: Dict[str, Any], script_blocks: List[Dict[str, Any]] = None, include_sections: List[str] = None, recipient: str = None) -> BytesIO:
        buffer = BytesIO()
        # SimpleDocTemplate hard-codes 6pt of frame padding per side. Subtract it from each margin so
        # the visible text box is exactly the standard 1.5in/1.0in left/right, 1.0in top/bottom,
        # giving a 6.0in x 9.0in column (60 chars / 54 lines of 12pt Courier) with no re-wrapping.
        pad = 6
        doc = SimpleDocTemplate(buffer, pagesize=letter,
                                topMargin=1.0*inch - pad, bottomMargin=1.0*inch - pad,
                                leftMargin=1.5*inch - pad, rightMargin=1.0*inch - pad)
        story = []

        # Default to all sections if none specified
        if not include_sections or 'all' in include_sections:
            include_sections = ['cover', 'story', 'cast', 'script']

        title = project_data.get('title', 'UNTITLED PROJECT').upper()
        logline = project_data.get('logline', 'No logline provided.')
        synopsis = project_data.get('synopsis') or project_data.get('bible_content', 'Synopsis in production.')
        poster_url = project_data.get('poster_url')
        teaser_url = project_data.get('teaser_url')
        characters = project_data.get('characters', [])
        
        # Registration Metadata (Robust Extraction)
        reg = project_data.get('registration') or {}
        author_name = str(reg.get('author_name') or project_data.get('author') or 'Unnamed Writer')
        contact_info = str(reg.get('contact_info') or '')
        wga_number = str(reg.get('wga_number') or '')
        
        # Safe year extraction
        try:
            current_year = str(datetime.now().year)
        except:
            current_year = "2026"
        copy_year = str(reg.get('copyright_year') or current_year)

        # 9.0in frame height minus a 6pt safety margin: the non-script pages size their flexible
        # spacers from this so a long title / multi-line contact / poster never pushes the page
        # onto a second sheet now that the frame is the standard 1.0in top/bottom.
        page_budget = 9*inch - 6

        def para_height(p):
            return p.wrap(6*inch, page_budget)[1] + p.getSpaceBefore() + p.getSpaceAfter()

        # --- PAGE 1: VISUAL SOUL COVER ---
        if 'cover' in include_sections:
            title_p = Paragraph(title, self.styles['ArcTitle'])
            log_p = Paragraph(logline, self.styles['ArcLogline'])
            cover_fixed = 1*inch + 0.2*inch + 0.5*inch + para_height(title_p) + para_height(log_p)
            story.append(Spacer(1, 1*inch))
            story.append(title_p)
            story.append(Spacer(1, 0.2*inch))
            story.append(log_p)
            story.append(Spacer(1, 0.5*inch))

            if poster_url:
                p_img = self._fetch_image(poster_url)
                avail = page_budget - cover_fixed
                if p_img and avail >= 1.5*inch:
                    # Keep the 4.5:6 ratio; shrink only when the text above needs the room.
                    img_h = min(6*inch, avail)
                    img = Image(p_img, width=img_h * 0.75, height=img_h)
                    img.hAlign = 'CENTER'
                    story.append(img)
            
            story.append(PageBreak())

        # --- INDUSTRY TITLE PAGE (Always before script if script included) ---
        if 'script' in include_sections:
            wga_p = Paragraph(f"WGAw Reg: {wga_number}", self.styles['IndustryContact']) if wga_number else None
            title_p = Paragraph(f"<u>{title}</u>", self.styles['IndustryTitle'])
            wb_p = Paragraph("Written by", self.styles['IndustryStandard'])
            author_p = Paragraph(author_name, self.styles['IndustryStandard'])
            footer_table = Table(
                [[Paragraph(contact_info.replace('\n', '<br/>'), self.styles['IndustryContact']),
                  Paragraph(f"&copy; {copy_year} {author_name}.<br/>All Rights Reserved.", self.styles['IndustryLegal'])]],
                colWidths=[3.2*inch, 2.8*inch])
            footer_table.setStyle(TableStyle([('VALIGN', (0,0), (-1,-1), 'BOTTOM')]))
            footer_h = footer_table.wrap(6*inch, page_budget)[1]

            fixed_h = ((para_height(wga_p) if wga_p else 0) + para_height(title_p) + 0.2*inch
                       + para_height(wb_p) + 0.1*inch + para_height(author_p) + footer_h)
            spare = max(0.5*inch, page_budget - fixed_h)

            if wga_p:
                story.append(wga_p)
            story.append(Spacer(1, spare * 0.45))
            story.append(title_p)
            story.append(Spacer(1, 0.2*inch))
            story.append(wb_p)
            story.append(Spacer(1, 0.1*inch))
            story.append(author_p)
            story.append(Spacer(1, spare * 0.55))
            story.append(footer_table)
            
            story.append(PageBreak())

        # --- PAGE 2: THE STORY & TEASER ---
        if 'story' in include_sections:
            story.append(Paragraph("THE NARRATIVE CORE", self.styles['ArcSubHeading']))
            story.append(Paragraph("Synopsis", self.styles['ArcHeading']))
            
            # Clean Synopsis (remove markdown artifacts)
            clean_syn = synopsis.replace('## Synopsis', '').replace('##', '\n').strip()
            for para in clean_syn.split('\n\n'):
                story.append(Paragraph(para.strip(), self.styles['ArcBody']))
                story.append(Spacer(1, 0.15*inch))

            if teaser_url:
                story.append(Spacer(1, 0.5*inch))
                story.append(Paragraph("CINEMATIC TEASER", self.styles['ArcSubHeading']))
                qr_buf = self._generate_qr(teaser_url)
                qr_img = Image(qr_buf, width=1.5*inch, height=1.5*inch)
                qr_img.hAlign = 'LEFT'
                
                # Table for QR + Text
                qr_data = [[qr_img, Paragraph("<b>Scan to view the Motion Teaser.</b><br/>This cinematic 8-second render captures the atmosphere and visual vibe of the production.", self.styles['ArcBody'])]]
                qr_table = Table(qr_data, colWidths=[1.6*inch, 4*inch])
                qr_table.setStyle(TableStyle([('VALIGN', (0,0), (-1,-1), 'MIDDLE')]))
                story.append(qr_table)

            story.append(PageBreak())

        # --- PAGE 3: PERSONNEL ---
        if 'cast' in include_sections:
            story.append(Paragraph("PERSONNEL DOSSIERS", self.styles['ArcSubHeading']))
            story.append(Paragraph("Principal Cast", self.styles['ArcHeading']))
            story.append(Spacer(1, 0.2*inch))

            for char in characters:
                char_name = char.get('name', 'Unknown').upper()
                char_role = char.get('role', 'Supporting').upper()
                char_desc = char.get('description', 'No dossier available.')
                char_anchor = char.get('anchor_url')

                char_img_data = self._fetch_image(char_anchor) if char_anchor else None
                
                row_data = []
                if char_img_data:
                    c_img = Image(char_img_data, width=1.2*inch, height=1.2*inch)
                    row_data.append(c_img)
                else:
                    row_data.append("")

                desc_text = f"<b>{char_name}</b> ({char_role})<br/><br/>{char_desc}"
                row_data.append(Paragraph(desc_text, self.styles['ArcBody']))

                c_table = Table([row_data], colWidths=[1.4*inch, 4.6*inch])
                c_table.setStyle(TableStyle([
                    ('VALIGN', (0,0), (-1,-1), 'TOP'),
                    ('BOTTOMPADDING', (0,0), (-1,-1), 24)
                ]))
                story.append(c_table)

            story.append(PageBreak())

        # --- PAGE 4+: THE SCRIPT ---
        if 'script' in include_sections:
            story.append(_ScriptStart(doc))

            if script_blocks:
                style_map = {
                    'slugline': 'ScriptSlug',
                    'scene heading': 'ScriptSlug',
                    'action': 'ScriptAction',
                    'character': 'ScriptChar',
                    'dialogue': 'ScriptDialogue',
                    'parenthetical': 'ScriptParenthetical',
                    'act break': 'ScriptActBreak'
                }
                nogap_map = {'action': 'ScriptActionNoGap', 'dialogue': 'ScriptDialogueNoGap'}

                for page_idx, page_segs in enumerate(paginate_script(script_blocks)):
                    if page_idx:
                        story.append(PageBreak())
                    for seg in page_segs:
                        b_type = seg['type']
                        if seg['cue']:
                            story.append(Paragraph('<br/>'.join(escape(ln.upper()) for ln in seg['cue']),
                                                   self.styles['ScriptChar']))
                        lines = seg['lines']
                        if b_type in ('slugline', 'scene heading', 'character', 'act break'):
                            lines = [ln.upper() for ln in lines]
                        # Explicit line breaks from the shared wrap model: page heights are exact,
                        # so ReportLab never re-wraps and silently adds a page.
                        para_text = '<br/>'.join(escape(ln) for ln in lines)
                        style_name = style_map.get(b_type, 'ScriptAction')
                        if not seg['gap']:
                            style_name = nogap_map.get(b_type, style_name)
                        story.append(Paragraph(para_text, self.styles.get(style_name)))
                        if seg['more']:
                            story.append(Paragraph('(MORE)', self.styles['ScriptMore']))
            else:
                story.append(Paragraph("Full script asset currently in production.", self.styles['ArcBody']))

        # Cleanup: Ensure we don't have a trailing PageBreak that causes an empty page
        if story and isinstance(story[-1], PageBreak):
            story.pop()

        # Build with Page Callback for Watermarks/Numbers
        doc.build(story, onLaterPages=lambda c, d: self._on_page(c, d, watermark_text=recipient), 
                  onFirstPage=lambda c, d: self._on_page(c, d, watermark_text=recipient))
        
        buffer.seek(0)
        return buffer

    def generate_coverage_report(self, report_data: Dict[str, Any], script_title: str) -> BytesIO:
        """Generates a professional studio-standard coverage report."""
        buffer = BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=letter, topMargin=0.75*inch, bottomMargin=0.75*inch, leftMargin=1*inch, rightMargin=1*inch)
        story = []

        # --- HEADER ---
        story.append(Paragraph("STUDIO COVERAGE REPORT", self.styles['ArcSubHeading']))
        story.append(Paragraph(script_title.upper(), self.styles['ArcTitle']))
        story.append(Spacer(1, 0.3*inch))

        # --- THE VERDICT BOX ---
        verdict = report_data.get('verdict', 'PASS').upper()
        v_color = colors.red if verdict == 'PASS' else colors.orange if verdict == 'CONSIDER' else colors.green
        
        verdict_data = [[
            Paragraph("OFFICIAL VERDICT", self.styles['ArcSubHeading']),
            Paragraph(f"<font color='{v_color}'><b>{verdict}</b></font>", self.styles['ArcHeading'])
        ]]
        v_table = Table(verdict_data, colWidths=[2.5*inch, 3.5*inch])
        v_table.setStyle(TableStyle([
            ('GRID', (0,0), (-1,-1), 1, colors.black),
            ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
            ('PADDING', (0,0), (-1,-1), 12)
        ]))
        story.append(v_table)
        story.append(Spacer(1, 0.4*inch))

        # --- THE GRID ---
        story.append(Paragraph("TECHNICAL ANALYSIS", self.styles['ArcSubHeading']))
        scores = report_data.get('scores', {})
        grid_data = [["CATEGORY", "SCORE"]]
        for cat, score in scores.items():
            grid_data.append([cat.upper(), f"{score}/10"])
        
        g_table = Table(grid_data, colWidths=[3*inch, 1*inch])
        g_table.setStyle(TableStyle([
            ('FONTNAME', (0,0), (-1,0), 'Helvetica-Bold'),
            ('GRID', (0,0), (-1,-1), 0.5, colors.grey),
            ('ALIGN', (1,0), (1,-1), 'CENTER')
        ]))
        story.append(g_table)
        story.append(Spacer(1, 0.5*inch))

        # --- SYNOPSIS ---
        story.append(Paragraph("SYNOPSIS", self.styles['ArcSubHeading']))
        syn = report_data.get('synopsis', '')
        for p in syn.split('\n\n'):
            story.append(Paragraph(p.strip(), self.styles['ArcBody']))
            story.append(Spacer(1, 0.15*inch))
        
        story.append(PageBreak())

        # --- ANALYSIS ---
        story.append(Paragraph("EXECUTIVE ANALYSIS", self.styles['ArcSubHeading']))
        analysis = report_data.get('analysis', {})
        
        story.append(Paragraph("<b>CORE STRENGTHS:</b>", self.styles['ArcBody']))
        for s in analysis.get('strengths', []):
            story.append(Paragraph(f"• {s}", self.styles['ArcBody']))
        story.append(Spacer(1, 0.2*inch))

        story.append(Paragraph("<b>CRITICAL WEAKNESSES:</b>", self.styles['ArcBody']))
        for w in analysis.get('weaknesses', []):
            story.append(Paragraph(f"• {w}", self.styles['ArcBody']))
        story.append(Spacer(1, 0.4*inch))

        # --- EXECUTIVE SUMMARY ---
        story.append(Paragraph("EXECUTIVE SUMMARY", self.styles['ArcSubHeading']))
        exec_sum = report_data.get('executive_summary', '')
        for p in exec_sum.split('\n\n'):
            story.append(Paragraph(p.strip(), self.styles['ArcBody']))
            story.append(Spacer(1, 0.15*inch))

        doc.build(story)
        buffer.seek(0)
        return buffer
