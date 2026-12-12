import json
import tempfile
import unittest
from pathlib import Path

from PIL import Image

from tools.atlas import floor_decals as fd


def blob(size, box, colour=(200, 40, 40, 255)):
    im = Image.new("RGBA", size, (0, 0, 0, 0))
    im.paste(Image.new("RGBA", (box[2] - box[0], box[3] - box[1]), colour), box[:2])
    return im


class FloorDecalTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.art = Path(self.tmp.name) / "art"
        self.out = Path(self.tmp.name) / "out"
        self.art.mkdir()

    def tearDown(self):
        self.tmp.cleanup()

    def build(self):
        js = fd.build(self.art, self.out)
        return json.loads(js.read_text(encoding="utf8"))

    def test_every_key_the_game_places_is_in_the_atlas(self):
        blob((400, 400), (100, 150, 300, 250)).save(self.art / "decal_crack_a.png")
        d = self.build()
        self.assertEqual(sorted(d["rects"]), sorted(fd.KEYS))
        self.assertEqual(d["size"], fd.PAGE)
        for r in d["rects"].values():
            self.assertEqual(len(r), 5)
            self.assertTrue(all(0 <= v <= 1 for v in r[:4]))

    def test_frame_is_cropped_to_its_subject(self):
        blob((400, 400), (100, 150, 300, 250)).save(self.art / "decal_crack_a.png")  # 200 x 100 subject
        r = self.build()["rects"]["crack_a"]
        self.assertAlmostEqual(r[4], 2.0, delta=0.05)
        self.assertAlmostEqual((r[2] - r[0]) * fd.PAGE, fd.CELL, delta=2)  # longest side fills the cell

    def test_hazard_is_tiled_into_a_long_strip(self):
        blob((300, 100), (0, 0, 300, 100), (230, 180, 20, 255)).save(self.art / "decal_hazard.png")
        r = self.build()["rects"]["hazard"]
        self.assertAlmostEqual(r[4], fd.HAZARD[0] / fd.HAZARD[1], delta=0.05)

    def test_square_hazard_is_cut_as_one_band_not_repeated(self):
        im = Image.new("RGBA", (400, 400), (230, 40, 40, 255))  # left half red, right half blue
        im.paste(Image.new("RGBA", (200, 400), (40, 40, 230, 255)), (200, 0))
        strip = fd.frame("hazard", self._save(im, "decal_hazard.png"))
        self.assertEqual(strip.size, fd.HAZARD)
        self.assertGreater(strip.getpixel((40, 90))[0], 150)  # red at the left end
        self.assertGreater(strip.getpixel((fd.HAZARD[0] - 40, 90))[2], 150)  # blue at the right end: no repeat

    def _save(self, im, name):
        p = self.art / name
        im.save(p)
        return p

    def test_missing_frames_are_faint_standins(self):
        fd.build(self.art, self.out)
        page = Image.open(self.out / "floor_decals.webp").convert("RGBA")
        self.assertLessEqual(max(page.getchannel("A").getdata()), fd.STANDIN_ALPHA + 2)

    def test_writes_half_page(self):
        fd.build(self.art, self.out)
        with Image.open(self.out / "floor_decals@half.webp") as im:
            self.assertEqual(im.size, (fd.PAGE // 2, fd.PAGE // 2))


if __name__ == "__main__":
    unittest.main()
