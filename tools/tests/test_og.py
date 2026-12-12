import json
import tempfile
import unittest
from pathlib import Path

from PIL import Image

from tools.ui import og


class OgTest(unittest.TestCase):
    def test_card_is_1200x630_jpeg_drawn_over_the_title_art(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            title = root / "public" / "assets" / "ui" / "title.webp"
            title.parent.mkdir(parents=True)
            (root / "tools").mkdir()
            Image.new("RGB", (2048, 1152), (200, 120, 40)).save(title)
            out = og.write(root=root)
            with Image.open(out) as im:
                self.assertEqual((im.format, im.size, im.mode), ("JPEG", og.SIZE, "RGB"))
                self.assertGreater(im.getpixel((og.SIZE[0] - 20, og.SIZE[1] // 2))[0], 150)  # the art shows on the right
            prov = json.loads((root / "tools" / "provenance.json").read_text(encoding="utf8"))
            self.assertEqual(prov["public/og.jpg"]["refs"], ["public/assets/ui/title.webp"])


if __name__ == "__main__":
    unittest.main()
