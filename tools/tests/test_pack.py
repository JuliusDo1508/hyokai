import tempfile
import unittest
from pathlib import Path

from PIL import Image

from tools.atlas import pack


def frames():
    return {"wide": Image.new("RGBA", (470, 153), (255, 0, 0, 255)),
            "tall": Image.new("RGBA", (159, 470), (0, 255, 0, 255)),
            "sq": Image.new("RGBA", (300, 300), (0, 0, 255, 255))}


class PackTest(unittest.TestCase):
    def test_rects_fit_and_do_not_overlap(self):
        img, rects = pack.pack(frames(), 1024)
        self.assertEqual(img.size, (1024, 1024))
        boxes = list(rects.values())
        for b in boxes:
            self.assertTrue(0 <= b[0] < b[2] <= 1024 and 0 <= b[1] < b[3] <= 1024, b)
        for i, a in enumerate(boxes):
            for b in boxes[i + 1:]:
                self.assertFalse(a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3], (a, b))

    def test_pixels_land_where_rects_say(self):
        img, rects = pack.pack(frames(), 1024)
        for key, colour in (("wide", (255, 0, 0, 255)), ("tall", (0, 255, 0, 255)), ("sq", (0, 0, 255, 255))):
            x0, y0, x1, y1 = rects[key]
            self.assertEqual(img.getpixel(((x0 + x1) // 2, (y0 + y1) // 2)), colour)
            self.assertEqual((x1 - x0, y1 - y0), frames()[key].size)

    def test_too_big_raises(self):
        with self.assertRaises(ValueError):
            pack.pack({"huge": Image.new("RGBA", (600, 600))} | {f"k{i}": Image.new("RGBA", (600, 600)) for i in range(4)}, 1024)

    def test_decals_json_schema(self):
        j = pack.decals_json({"wide": (100, 200, 570, 353)}, 2048, "decals_0")
        self.assertEqual(j["page"], {"file": "decals_0", "w": 2048, "h": 2048})
        self.assertEqual(j["rects"]["wide"], {"u0": 0.048828, "v0": 0.097656, "u1": 0.27832, "v1": 0.172363, "aspect": 3.0719})

    def test_floor_json_schema(self):
        j = pack.floor_json({"strip": (0, 0, 1524, 182)}, 2048)
        self.assertEqual(j["size"], 2048)
        self.assertEqual(j["rects"]["strip"], [0.0, 0.0, 0.744141, 0.088867, 8.3736])

    def test_write_page_makes_full_and_half(self):
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / "atlas" / "decals_0.webp"
            pack.write_page(Image.new("RGBA", (64, 64), (9, 9, 9, 128)), out)
            with Image.open(out) as im:
                self.assertEqual((im.size, im.mode), ((64, 64), "RGBA"))
            with Image.open(out.with_name("decals_0@half.webp")) as im:
                self.assertEqual(im.size, (32, 32))
            self.assertEqual(sorted(p.name for p in out.parent.iterdir()), ["decals_0.webp", "decals_0@half.webp"])


if __name__ == "__main__":
    unittest.main()
