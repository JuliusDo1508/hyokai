import json
import tempfile
import unittest
from pathlib import Path

from PIL import Image

from tools.ui import ui_art


class UiArtTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.raw = self.root / "tools" / "_cache" / "raw" / "ui"
        self.prompts = self.root / "tools" / "_cache" / "prompts"
        self.raw.mkdir(parents=True)
        self.prompts.mkdir(parents=True)

    def tearDown(self):
        self.tmp.cleanup()

    def paint(self, name, size, colour=(20, 60, 80, 255)):
        Image.new("RGBA", size, colour).save(self.raw / f"{name}.png")
        (self.prompts / f"ui_{name}.txt").write_text(f"prompt for {name}", encoding="utf8")

    def test_title_is_cropped_to_16_9_with_a_half_copy(self):
        im = Image.new("RGB", (1536, 1024), (0, 0, 0))
        im.paste(Image.new("RGB", (1536, 864), (200, 100, 50)), (0, 80))  # the middle 16:9 band is orange
        im.save(self.raw / "title.png")
        (self.prompts / "ui_title.txt").write_text("title prompt", encoding="utf8")
        ui_art.process(root=self.root)
        out = self.root / "public" / "assets" / "ui"
        with Image.open(out / "title.webp") as t, Image.open(out / "title@half.webp") as h:
            self.assertEqual((t.size, h.size), (ui_art.TITLE, (ui_art.TITLE[0] // 2, ui_art.TITLE[1] // 2)))
            self.assertGreater(t.convert("RGB").getpixel((10, 10))[0], 150)  # crop kept the band, not the black bars
        prov = json.loads((self.root / "tools" / "provenance.json").read_text(encoding="utf8"))
        self.assertEqual(prov["public/assets/ui/title.webp"]["prompt"], "title prompt")
        self.assertIn("public/assets/ui/title@half.webp", prov)

    def test_icons_are_opaque_256_squares(self):
        self.paint("icon_arc", (1024, 1024), (10, 200, 220, 128))
        ui_art.process(root=self.root)
        with Image.open(self.root / "public" / "assets" / "ui" / "icons" / "arc.webp") as im:
            self.assertEqual((im.size, im.mode), ((ui_art.ICON, ui_art.ICON), "RGB"))

    def test_missing_prompt_writes_nothing(self):
        Image.new("RGB", (512, 512)).save(self.raw / "icon_roll.png")
        with self.assertRaises(FileNotFoundError):
            ui_art.process(root=self.root)
        self.assertFalse((self.root / "public").exists())


if __name__ == "__main__":
    unittest.main()
