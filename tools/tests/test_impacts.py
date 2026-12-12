import json
import tempfile
import unittest
from pathlib import Path

from tools.fx import impacts


class ImpactsTest(unittest.TestCase):
    def test_world_json_has_both_impacts_in_the_original_row_format(self):
        page, data = impacts.build()
        self.assertEqual(data["pages"], [{"file": "world_0", "w": page.width, "h": page.height}])
        self.assertEqual(sorted(data["anims"]), ["fx_spark", "fx_zap"])
        for key, rows in data["anims"].items():
            self.assertEqual(len(rows), 8, key)
            for r in rows:
                self.assertEqual(len(r), 9)  # page, u0, v0, u1, v1, w, h, ax, ay
                self.assertEqual(r[0], 0)
                self.assertTrue(0 <= r[1] < r[3] <= 1 and 0 <= r[2] < r[4] <= 1, r)
                self.assertTrue(0 < r[5] <= 1.2 and 0 < r[6] <= 1.2, r)

    def test_every_frame_is_drawn_on_transparency(self):
        page, data = impacts.build()
        for key, rows in data["anims"].items():
            for i, r in enumerate(rows):
                box = (round(r[1] * page.width), round(r[2] * page.height), round(r[3] * page.width), round(r[4] * page.height))
                cell = page.crop(box)
                self.assertGreater(cell.getchannel("A").getextrema()[1], 40, (key, i))
                self.assertEqual(cell.getpixel((0, 0))[3], 0, (key, i))

    def test_spark_is_warm_and_zap_is_cool(self):
        page, data = impacts.build()
        def mean_rgb(key):
            r = data["anims"][key][2]
            cell = page.crop((round(r[1] * page.width), round(r[2] * page.height), round(r[3] * page.width), round(r[4] * page.height)))
            px = [p for p in cell.getdata() if p[3] > 100]
            return [sum(p[c] for p in px) / len(px) for c in range(3)]
        sr, sg, sb = mean_rgb("fx_spark")
        zr, zg, zb = mean_rgb("fx_zap")
        self.assertGreater(sr, sb)  # amber
        self.assertGreater(zb, zr)  # teal

    def test_write_outputs(self):
        with tempfile.TemporaryDirectory() as d:
            js = impacts.write(Path(d))
            self.assertEqual(json.loads(js.read_text())["pages"][0]["file"], "world_0")
            self.assertTrue((Path(d) / "world_0.webp").exists())
            self.assertTrue((Path(d) / "world_0@half.webp").exists())


if __name__ == "__main__":
    unittest.main()
