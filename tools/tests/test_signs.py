import copy
import json
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageChops

from tools.atlas import signs

BOARDS = [k for k, v in signs.load_table()["signs"].items() if v["style"] != "lift"]


def diff(a, b):
    """Bounding box of changed pixels, colour included (RGBA getbbox would only look at alpha)."""
    return ImageChops.difference(a.convert("RGB"), b.convert("RGB")).getbbox()


def is_japanese(ch):
    return "\u3040" <= ch <= "\u30ff" or "\u4e00" <= ch <= "\u9fff"


class SignTableTest(unittest.TestCase):
    def test_every_line_is_japanese_with_a_translation(self):
        for key, s in signs.load_table()["signs"].items():
            for line in s["lines"]:
                self.assertTrue(line["text"] and all(is_japanese(c) for c in line["text"]), (key, line["text"]))
                self.assertTrue(line["en"].strip(), key)

    def test_every_theme_sign_is_painted(self):
        """Every sign a zone hangs (src/data/themes.ts) has checked lettering, none is a stand-in plate."""
        import re
        src = (Path(__file__).resolve().parents[2] / "src" / "data" / "themes.ts").read_text(encoding="utf8")
        used = {k for block in re.findall(r"signs: \[([^\]]*)\]", src) for k in re.findall(r"'(\w+)'", block)}
        self.assertGreater(len(used), 20)
        self.assertEqual(used - set(signs.load_table()["signs"]), set())

    def test_every_character_is_in_its_font(self):
        from fontTools.ttLib import TTFont
        cmaps = {f: TTFont(str(f)).getBestCmap() for f in (signs.ROUNDED, signs.HEAVY)}
        for key, s in signs.load_table()["signs"].items():
            font = signs.ROUNDED if s["style"] in ("neon", "screen") else signs.HEAVY  # lift and print use the heavy face
            for line in s["lines"]:
                missing = [c for c in line["text"] if ord(c) not in cmaps[font]]
                self.assertEqual(missing, [], (key, font.name))

    def test_b1_and_standins_cover_the_original_26_keys(self):
        t = signs.load_table()
        self.assertEqual(len(set(t["signs"]) | set(t["standins"])), 26)
        self.assertEqual(set(t["signs"]) & set(t["standins"]), set())


class ComposeTest(unittest.TestCase):
    def board(self, w=300, h=200):
        return Image.new("RGBA", (w, h), (30, 40, 50, 255))

    def test_unlisted_key_raises(self):
        with self.assertRaises(KeyError):
            signs.compose("neon_fake", self.board(), signs.load_table())

    def test_only_listed_text_is_rendered(self):
        t = signs.load_table()
        blank = copy.deepcopy(t)
        blank["signs"]["neon_ramen"]["lines"] = []
        plain = signs.compose("neon_ramen", self.board(), blank)
        lit = signs.compose("neon_ramen", self.board(), t)
        self.assertIsNone(diff(plain, signs.compose("neon_ramen", self.board(), blank)))
        self.assertEqual(plain.getpixel((235, 76)), (30, 40, 50, 255))  # nothing drawn without a listed line
        self.assertIsNotNone(diff(plain, lit))

    def test_frame_sizes_match(self):
        t = signs.load_table()
        for key, s in t["signs"].items():
            im = signs.compose(key, None if s["style"] == "lift" else self.board(), t)
            self.assertEqual(list(im.size), s["size"], key)


class BuildTest(unittest.TestCase):
    def test_build_writes_all_keys_and_both_pages(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            (d / "boards").mkdir()
            for k in BOARDS:
                Image.new("RGBA", (120, 90), (60, 70, 80, 255)).save(d / "boards" / f"sign_{k}.png")
            js = signs.build_signs(d / "boards", d / "out")
            data = json.loads(js.read_text(encoding="utf8"))
            self.assertEqual(data["page"], {"file": "decals_0", "w": 2048, "h": 2048})
            self.assertEqual(len(data["rects"]), 26)
            self.assertTrue((d / "out" / "decals_0.webp").exists())
            self.assertTrue((d / "out" / "decals_0@half.webp").exists())
            r = data["rects"]["neon_ramen"]
            self.assertAlmostEqual((r["u1"] - r["u0"]) * 2048, 470, delta=1)


if __name__ == "__main__":
    unittest.main()
