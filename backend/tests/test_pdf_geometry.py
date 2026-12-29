"""Locks the screenplay page to the industry standard and to frontend/src/utils/screenplayLayout.js.

Standard (Final Draft / WriterSolo): US Letter, 1.5in left / 1.0in right binding margins,
1.0in top / 1.0in bottom, Courier 12pt, 12pt line pitch (6 lines per inch, 54 lines per page).
Block boxes taken from the editor CSS (6.0in text column):
  action/slugline 1.5in -> 7.5in from page edge (6.0in = 60 chars)
  character       3.7in -> 6.0in (2.3in = 23 chars)
  parenthetical   3.1in -> 5.6in (2.5in = 25 chars)
  dialogue        2.5in -> 6.0in (3.5in = 35 chars)
"""
import io
import unittest

from pypdf import PdfReader
from reportlab.lib.units import inch
from PIL import Image

from app.services.pdf_service import (BLOCK_LAYOUT, PAGE_LINES,
                                      PDFService, block_units, paginate_script,
                                      wrap_lines, wrap_text)

TEXT_WIDTH = 6.0


def model_pages(blocks):
    """Same segmentation the editor (paginate) and the PDF renderer use."""
    return len(paginate_script(blocks))


class PdfScriptGeometryTest(unittest.TestCase):
    def setUp(self):
        self.s = PDFService().styles

    def box(self, name):
        st = self.s[name]
        left = st.leftIndent / inch
        width = TEXT_WIDTH - (st.leftIndent + st.rightIndent) / inch
        return round(left, 2), round(width, 2)

    def test_block_boxes_are_industry_standard(self):
        self.assertEqual(self.box('ScriptAction'), (0.0, 6.0))
        self.assertEqual(self.box('ScriptSlug'), (0.0, 6.0))
        self.assertEqual(self.box('ScriptChar'), (2.2, 2.3))          # 3.7in from page edge
        self.assertEqual(self.box('ScriptDialogue'), (1.0, 3.5))      # 2.5in -> 6.0in
        self.assertEqual(self.box('ScriptParenthetical'), (1.6, 2.5)) # 3.1in -> 5.6in

    def test_line_pitch_is_six_lines_per_inch(self):
        for name in ('ScriptAction', 'ScriptSlug', 'ScriptChar', 'ScriptDialogue', 'ScriptParenthetical', 'ScriptActBreak'):
            self.assertAlmostEqual(self.s[name].leading, 12.0)
            self.assertEqual(self.s[name].fontSize, 12)
        self.assertEqual(PAGE_LINES, 54)                              # 9in of text / 12pt

    def test_chars_per_line_match_column_widths(self):
        for btype, (chars, _gap) in BLOCK_LAYOUT.items():
            style = {'scene heading': 'ScriptSlug', 'slugline': 'ScriptSlug', 'action': 'ScriptAction',
                     'character': 'ScriptChar', 'dialogue': 'ScriptDialogue',
                     'parenthetical': 'ScriptParenthetical', 'act break': 'ScriptActBreak'}[btype]
            _left, width = self.box(style)
            self.assertAlmostEqual(chars / 10, width, places=2)       # 10 chars per inch at 12pt Courier

    def test_blank_line_after_matches_editor_css(self):
        gap = {'ScriptSlug': 12, 'ScriptAction': 12, 'ScriptDialogue': 12, 'ScriptActBreak': 12,
               'ScriptChar': 0, 'ScriptParenthetical': 0}
        for name, expected in gap.items():
            self.assertAlmostEqual(self.s[name].spaceAfter, expected)

    def test_wrap_counts_spaces_word_wrap_and_long_words(self):
        self.assertEqual(len(wrap_text("word " * 20, 60)), 2)          # 100 chars, greedy at 60
        self.assertEqual(len(wrap_text(" ".join(["abc"] * 30), 60)), 2)   # 30*4-1 = 119 chars -> 2 lines
        self.assertEqual(len(wrap_text("x" * 130, 60)), 3)                # hard-split long word
        self.assertEqual(len(wrap_text("a\n\nb", 60)), 3)                 # newlines preserved


class PdfScriptPaginationTest(unittest.TestCase):
    def build(self, blocks):
        pdf = PDFService().compile_master_deck({"title": "PARITY"}, blocks, ["script"])
        data = pdf.getvalue() if hasattr(pdf, "getvalue") else pdf.read()
        return PdfReader(io.BytesIO(data))

    def test_ten_editor_pages_make_ten_pdf_script_pages(self):
        # Action blocks with newlines give exact line counts: units = lines + 1 blank line.
        blocks = [{"type": "Action", "text": "\n".join(["line"] * 53)}]            # 54 units: fills page 1
        blocks += [{"type": "Action", "text": "\n".join(["line"] * 53)}] * 9        # 54 units each: exact pages
        self.assertEqual(model_pages(blocks), 10)
        reader = self.build(blocks)
        self.assertEqual(len(reader.pages), 11)                                    # title page + 10 script pages

    def test_page_numbers_start_on_script_page_two(self):
        blocks = [{"type": "Action", "text": "\n".join(["line"] * 53)}] + \
                 [{"type": "Action", "text": "\n".join(["line"] * 53)}] * 2
        reader = self.build(blocks)
        script_pages = [p.extract_text() for p in reader.pages[1:]]
        self.assertEqual(len(script_pages), 3)
        self.assertNotIn("1.", script_pages[0].split("\n")[0])
        self.assertIn("2.", script_pages[1].split("\n")[0])
        self.assertIn("3.", script_pages[2].split("\n")[0])

    def test_title_page_never_spills_with_wga_and_multiline_contact(self):
        project = {"title": "THE ART OF BEING INVISIBLE",
                   "registration": {"wga_number": "123456", "author_name": "Akil Bjorn",
                                    "contact_info": "Line one\nLine two\nLine three"}}
        pdf = PDFService().compile_master_deck(project, [{"type": "Action", "text": "One."}], ["script"])
        data = pdf.getvalue() if hasattr(pdf, "getvalue") else pdf.read()
        reader = PdfReader(io.BytesIO(data))
        self.assertEqual(len(reader.pages), 2)                 # title page + 1 script page
        self.assertIn("WGAw Reg", reader.pages[0].extract_text())
        self.assertIn("Line three", reader.pages[0].extract_text())

    def test_cover_never_spills_with_poster_and_long_title(self):
        svc = PDFService()
        buf = io.BytesIO()
        Image.new("RGB", (8, 8), "black").save(buf, format="PNG")
        buf.seek(0)
        svc._fetch_image = lambda url: (buf.seek(0), buf)[1]
        project = {"title": "THE EXTRAORDINARILY LONG TITLE OF A SCREENPLAY THAT WRAPS",
                   "logline": "A long logline that also wraps across more than one line of the cover page. " * 2,
                   "poster_url": "fake"}
        pdf = svc.compile_master_deck(project, [{"type": "Action", "text": "One."}], ["cover", "script"])
        data = pdf.getvalue() if hasattr(pdf, "getvalue") else pdf.read()
        reader = PdfReader(io.BytesIO(data))
        self.assertEqual(len(reader.pages), 3)                 # cover + title + 1 script page
        self.assertIn("THE EXTRAORDINARILY", reader.pages[0].extract_text())

    def test_mixed_blocks_break_at_same_block_as_editor(self):
        blocks = [
            {"type": "Scene Heading", "text": "INT. WAREHOUSE - NIGHT"},
            {"type": "Action", "text": "The quick brown fox jumps over the lazy dog. " * 8},
            {"type": "Character", "text": "DORIS"},
            {"type": "Parenthetical", "text": "(softly, almost to herself)"},
            {"type": "Dialogue", "text": "We should go before the cameras roll again. " * 5},
            {"type": "Dialogue", "text": "Okay."},
        ] * 12
        self.assertEqual(len(self.build(blocks).pages) - 1, model_pages(blocks))


class ScriptSplitTest(unittest.TestCase):
    """Blocks split across pages like Final Draft: action plain, dialogue with (MORE)/(CONT'D)."""

    def build(self, blocks):
        pdf = PDFService().compile_master_deck({"title": "SPLIT"}, blocks, ["script"])
        data = pdf.getvalue() if hasattr(pdf, "getvalue") else pdf.read()
        return PdfReader(io.BytesIO(data))

    def test_wrap_lines_offsets_slice_the_source_text(self):
        text = "The quick brown fox jumps over the lazy dog. " * 3
        for line in wrap_lines(text, 60):
            self.assertEqual(text[line['start']:line['end']], line['text'])

    def test_tall_action_splits_instead_of_jumping(self):
        blocks = [{"type": "Action", "text": "\n".join(["line"] * 49)}]          # 50 units
        blocks.append({"type": "Action", "text": " ".join(["word"] * 120)})     # 12 lines
        pages = paginate_script(blocks)
        self.assertEqual(len(pages), 2)
        self.assertEqual(len(pages[0]), 2)              # the action starts on page 1
        self.assertFalse(pages[0][1]['gap'])            # no blank line on a split head
        self.assertEqual(len(pages[0][1]['lines']), 4)  # 50 + 4 = 54 lines: page is full
        self.assertEqual(len(pages[1][0]['lines']), 6)
        self.assertEqual(len(self.build(blocks).pages), 3)   # title page + 2 script pages

    def test_dialogue_split_marks_more_and_contd(self):
        blocks = [{"type": "Action", "text": "\n".join(["line"] * 48)},          # 49 units
                  {"type": "Character", "text": "DORIS"},                        # 50
                  {"type": "Dialogue", "text": " ".join(["talking"] * 60)}]      # 15 lines
        pages = paginate_script(blocks)
        self.assertTrue(pages[0][-1]['more'])
        self.assertEqual(len(pages[0][-1]['lines']), 3)                          # 50 + 3 + (MORE) = 54
        self.assertEqual(pages[1][0]['cue'], ["DORIS (CONT'D)"])
        self.assertEqual(len(pages[1][0]['lines']), 12)
        reader = self.build(blocks)
        self.assertEqual(len(reader.pages), 3)
        self.assertIn("(MORE)", reader.pages[1].extract_text())
        self.assertIn("DORIS (CONT'D)", reader.pages[2].extract_text())

    def test_character_cue_is_never_orphaned(self):
        blocks = [{"type": "Action", "text": "\n".join(["line"] * 52)},          # 53 units
                  {"type": "Character", "text": "DORIS"},
                  {"type": "Dialogue", "text": " ".join(["talking"] * 12)}]      # 3 lines
        pages = paginate_script(blocks)
        self.assertEqual(len(pages[0]), 1)                     # cue moved to page 2 with its dialogue
        self.assertEqual([s['type'] for s in pages[1]], ['character', 'dialogue'])
        self.assertEqual(len(self.build(blocks).pages), 3)

    def test_cue_and_parenthetical_stay_together(self):
        blocks = [{"type": "Action", "text": "\n".join(["line"] * 50)},          # 51 units
                  {"type": "Character", "text": "DORIS"},                        # 52
                  {"type": "Parenthetical", "text": "(whispering)"},             # 53
                  {"type": "Dialogue", "text": " ".join(["talking"] * 8)}]          # 2 lines
        pages = paginate_script(blocks)
        self.assertEqual(len(pages[0]), 1)                     # the cue is not left behind alone
        self.assertEqual([s['type'] for s in pages[1]], ['character', 'parenthetical', 'dialogue'])
        self.assertEqual(len(self.build(blocks).pages), 3)


if __name__ == '__main__':
    unittest.main()
