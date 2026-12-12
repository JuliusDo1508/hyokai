import tempfile
import unittest
from pathlib import Path

from PIL import Image

from tools.lib import provenance
from tools.tex import props


class PropRulesTest(unittest.TestCase):
    def test_drum_wraps_sideways_metal_tiles_both(self):
        self.assertEqual(props.LAYERS[2]["axes"], "x")
        self.assertEqual(props.LAYERS[13]["axes"], "xy")

    def test_pipe_tiles_around_and_along(self):
        # src/world/props.ts maps a pipe with rep [1, 1]: u runs round the circumference, v along its length in metres
        self.assertEqual(props.LAYERS[props._NAMES.index("pipe")]["axes"], "xy")

    def test_faces_are_not_tiled(self):
        for n in (0, 1, 3, 4, 5, 7):
            self.assertEqual(props.LAYERS[n]["axes"], "", n)

    def test_names_follow_prop_tex_order(self):
        self.assertEqual(props.LAYERS[4]["name"], "vending")
        self.assertEqual(props.LAYERS[13]["name"], "metal")


class ProcessPropsTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "tools" / "_cache" / "raw" / "props").mkdir(parents=True)
        (self.root / "tools" / "_cache" / "prompts").mkdir(parents=True)

    def tearDown(self):
        self.tmp.cleanup()

    def raw(self, n):
        Image.new("RGB", (90, 90), (90, 60, 40)).save(self.root / "tools" / "_cache" / "raw" / "props" / f"{n:02d}.png")
        (self.root / "tools" / "_cache" / "prompts" / f"props_{n:02d}.txt").write_text(f"prop {n}", encoding="utf8")

    def test_writes_512_pair_with_provenance(self):
        self.raw(13)
        out = props.process_props(root=self.root)
        full = self.root / "public" / "assets" / "props" / "13.webp"
        self.assertEqual(out, [full])
        with Image.open(full) as im:
            self.assertEqual(im.size, (512, 512))
        with Image.open(full.with_name("13@half.webp")) as im:
            self.assertEqual(im.size, (256, 256))
        e = provenance.load(root=self.root)["public/assets/props/13.webp"]
        self.assertEqual((e["prompt"], e["source"]), ("prop 13", "codex-image"))

    def test_missing_prompt_writes_nothing(self):
        self.raw(0)
        (self.root / "tools" / "_cache" / "prompts" / "props_00.txt").unlink()
        with self.assertRaises(FileNotFoundError):
            props.process_props(root=self.root)
        self.assertFalse((self.root / "public").exists())


if __name__ == "__main__":
    unittest.main()
