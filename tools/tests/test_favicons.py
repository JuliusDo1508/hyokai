import tempfile
import unittest
from pathlib import Path

from PIL import Image

from tools.ui import favicons


class FaviconTest(unittest.TestCase):
    def test_writes_svg_and_both_pngs_at_their_sizes(self):
        with tempfile.TemporaryDirectory() as d:
            out = favicons.write(Path(d))
            self.assertEqual(sorted(p.name for p in out), ["apple-touch-icon.png", "favicon-32.png", "favicon.svg"])
            with Image.open(Path(d) / "favicon-32.png") as im:
                self.assertEqual(im.size, (32, 32))
            with Image.open(Path(d) / "apple-touch-icon.png") as im:
                self.assertEqual((im.size, im.mode), ((180, 180), "RGB"))  # iOS ignores transparency
            self.assertIn("<svg", (Path(d) / "favicon.svg").read_text(encoding="utf8"))


if __name__ == "__main__":
    unittest.main()
