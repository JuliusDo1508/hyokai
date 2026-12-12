import json
import tempfile
import unittest
from pathlib import Path

from PIL import Image

from tools.atlas import faces

KEYS = ["neutral", "blink", "fierce", "grin", "hurt", "grimace", "tired", "tired_blink"]


def magenta_sheet(path: Path, colours):
    """A 2x2 sheet on flat magenta, one coloured 'face' disc per cell."""
    s = 400
    im = Image.new("RGB", (s * 2, s * 2), (255, 0, 255))
    for i, c in enumerate(colours):
        x, y = (i % 2) * s, (i // 2) * s
        for yy in range(y + 100, y + 330):
            for xx in range(x + 120, x + 280):
                im.putpixel((xx, yy), c)
    im.save(path)


class FacesTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.a = self.root / "a.png"
        self.b = self.root / "b.png"
        magenta_sheet(self.a, [(200, 120, 90), (190, 110, 80), (180, 100, 70), (210, 130, 100)])
        magenta_sheet(self.b, [(170, 90, 60), (160, 80, 50), (150, 70, 40), (140, 60, 30)])

    def tearDown(self):
        self.tmp.cleanup()

    def test_key_out_makes_magenta_transparent(self):
        cut = faces.key_out(Image.open(self.a).convert("RGB"))
        self.assertEqual(cut.mode, "RGBA")
        self.assertEqual(cut.getpixel((5, 5))[3], 0)
        self.assertEqual(cut.getpixel((200, 200))[3], 255)

    def test_frame_layout_matches_original(self):
        atlas, meta = faces.build_atlas(faces.load_keys([self.a, self.b], KEYS))
        self.assertEqual(atlas.size, (2048, 1024))
        self.assertEqual(atlas.mode, "RGBA")
        used = [f for frames in meta["anims"].values() for f in frames]
        self.assertEqual(sorted(used), list(range(28)))
        for f in range(28):
            cell = atlas.crop(((f % 8) * 256, (f // 8) * 256, (f % 8) * 256 + 256, (f // 8) * 256 + 256))
            self.assertGreater(cell.getchannel("A").getextrema()[1], 0, f"frame {f} is empty")
            self.assertEqual(cell.getpixel((1, 1))[3], 0, f"frame {f} corner should be transparent")
        for f in range(28, 32):
            cell = atlas.crop(((f % 8) * 256, (f // 8) * 256, (f % 8) * 256 + 256, (f // 8) * 256 + 256))
            self.assertEqual(cell.getchannel("A").getextrema()[1], 0, f"unused cell {f} should be empty")

    def test_json_schema(self):
        _, meta = faces.build_atlas(faces.load_keys([self.a, self.b], KEYS))
        self.assertEqual(meta, {"cell": 256, "cols": 8, "anims": {
            "idle": [0, 1, 2, 3, 4, 5, 6, 7], "hurt": [8, 9, 10, 11, 12, 13],
            "low": [14, 15, 16, 17, 18, 19, 20, 21], "grin": [22, 23, 24, 25, 26, 27]}})

    def test_keys_are_aligned_to_one_framing(self):
        """Painted cells drift in size and position; every key must end up framed the same."""
        s = 400
        im = Image.new("RGBA", (s * 2, s * 2), (0, 0, 0, 0))
        boxes = [(120, 100, 280, 400), (150, 160, 270, 400), (60, 40, 340, 400), (130, 120, 290, 400)]
        for i, (x0, y0, x1, y1) in enumerate(boxes):
            ox, oy = (i % 2) * s, (i // 2) * s
            im.paste((200, 120, 90, 255), (ox + x0, oy + y0, ox + x1, oy + y1))
        im.putpixel((5, 5), (255, 0, 0, 255))  # a stray speck must not count as the subject
        path = self.root / "drift.png"
        im.save(path)
        keys = faces.load_keys([path], ["k0", "k1", "k2", "k3"])
        tops = [k.getchannel("A").getbbox()[1] for k in keys.values()]
        bottoms = [k.getchannel("A").getbbox()[3] for k in keys.values()]
        centres = [(lambda b: (b[0] + b[2]) / 2)(faces.subject_box(k)) for k in keys.values()]
        self.assertLessEqual(max(tops) - min(tops), 2, tops)
        self.assertEqual(set(bottoms), {256})
        self.assertLessEqual(max(centres) - min(centres), 2, centres)

    def test_write_outputs(self):
        out = faces.write(faces.load_keys([self.a, self.b], KEYS), self.root / "atlas")
        self.assertTrue((self.root / "atlas" / "faces.webp").exists())
        self.assertEqual(json.loads((self.root / "atlas" / "faces.json").read_text())["cols"], 8)
        self.assertEqual(out, self.root / "atlas" / "faces.webp")


if __name__ == "__main__":
    unittest.main()
