"""Every ContextualHelp sectionId the frontend asks for must resolve in the guide."""
import pathlib
import re
import unittest

from app.routers.manual import find_section_line

ROOT = pathlib.Path(__file__).resolve().parents[2]
GUIDE = ROOT / 'backend' / 'Screenwriter_Guide.md'


class ManualSectionTest(unittest.TestCase):
    def setUp(self):
        self.lines = GUIDE.read_text(encoding='utf-8').splitlines(keepends=True)

    def frontend_section_ids(self):
        ids = set()
        for path in (ROOT / 'frontend' / 'src').rglob('*.jsx'):
            text = path.read_text(encoding='utf-8', errors='ignore')
            ids.update(re.findall(r'sectionId="([A-Z0-9_]+)"', text))
            # ternary form in StoryInsights: 'INSIGHTS_SCENE' etc.
            ids.update(re.findall(r"'((?:INSIGHTS|STORY|SCRIPT|VISUAL|BEAT|WIZARD)\w*)'", text))
        return sorted(ids)

    def test_every_frontend_section_resolves(self):
        ids = self.frontend_section_ids()
        self.assertIn('INSIGHTS_SCENE', ids)
        missing = [i for i in ids if find_section_line(self.lines, i) < 0]
        self.assertEqual(missing, [], f'unresolvable help sections: {missing}')

    def test_insights_tabs_hit_their_own_scenes(self):
        for sid, heading in (('INSIGHTS_SCENE', 'SCENE'), ('INSIGHTS_MACRO', 'MACRO'), ('INSIGHTS_HOOK', 'HOOK')):
            line = self.lines[find_section_line(self.lines, sid)]
            self.assertIn('STORY INSIGHTS', line)
            self.assertIn(heading, line)

    def test_unknown_section_still_misses(self):
        self.assertEqual(find_section_line(self.lines, 'NO_SUCH_SECTION_XYZ'), -1)


if __name__ == '__main__':
    unittest.main()
