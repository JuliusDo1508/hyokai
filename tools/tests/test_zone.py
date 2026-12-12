import tempfile
import unittest
from pathlib import Path

from PIL import Image

from tools.lib import provenance
from tools.tex import zone


class LayerRulesTest(unittest.TestCase):
    def test_wall_layers_tile_x_only(self):
        for n in (0, 4, 7, 8, 10, 11):
            self.assertEqual(zone.LAYERS[n]["axes"], "x", n)

    def test_floor_layers_tile_both(self):
        for n in (1, 2, 3, 5, 9, 12):
            self.assertEqual(zone.LAYERS[n]["axes"], "xy", n)

    def test_door_not_tiled(self):
        self.assertEqual(zone.LAYERS[6]["axes"], "")

    def test_all_13_layers(self):
        self.assertEqual(sorted(zone.LAYERS), list(range(13)))


class ProcessZoneTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "tools" / "_cache" / "raw" / "market").mkdir(parents=True)
        (self.root / "tools" / "_cache" / "prompts").mkdir(parents=True)

    def tearDown(self):
        self.tmp.cleanup()

    def raw(self, n, prompt=True):
        Image.new("RGB", (80, 72), (40, 60, 90)).save(self.root / "tools" / "_cache" / "raw" / "market" / f"{n:02d}.png")
        if prompt:
            (self.root / "tools" / "_cache" / "prompts" / f"market_{n:02d}.txt").write_text(f"layer {n}\n", encoding="utf8")

    def test_process_writes_pair_and_records_prompt(self):
        self.raw(0)
        out = zone.process_zone("market", size=64, root=self.root)
        full = self.root / "public" / "assets" / "tex" / "market" / "00.webp"
        self.assertEqual(out, [full])
        self.assertTrue(full.exists())
        self.assertTrue((full.parent / "00@half.webp").exists())
        with Image.open(full) as im:
            self.assertEqual(im.size, (64, 64))
        e = provenance.load(root=self.root)["public/assets/tex/market/00.webp"]
        self.assertEqual(e["prompt"], "layer 0")
        self.assertEqual(e["source"], "codex-image")
        self.assertEqual(e["refs"], ["art/concept/zone_market_v1.png"])
        self.assertTrue((self.root / "tools" / "_cache" / "preview" / "market_00.png").exists())

    def test_missing_prompt_writes_nothing(self):
        self.raw(0)
        self.raw(1, prompt=False)
        with self.assertRaises(FileNotFoundError):
            zone.process_zone("market", size=64, root=self.root)
        self.assertFalse((self.root / "public").exists())
        self.assertEqual(provenance.load(root=self.root), {})

    def test_layers_without_raw_are_skipped(self):
        self.raw(6)
        out = zone.process_zone("market", size=64, root=self.root)
        self.assertEqual([p.name for p in out], ["06.webp"])

    def test_only_requested_layers(self):
        self.raw(0)
        self.raw(2)
        out = zone.process_zone("market", layers=[2], size=64, root=self.root)
        self.assertEqual([p.name for p in out], ["02.webp"])


if __name__ == "__main__":
    unittest.main()
