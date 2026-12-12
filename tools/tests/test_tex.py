import tempfile
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

from tools.lib import provenance
from tools.tex.encode import save_webp_pair
from tools.tex.half import make_half
from tools.tex.preview import tile_preview
from tools.tex.tileable import make_tileable


def smooth_non_tiling(size=256, seed=1) -> Image.Image:
    """Low-frequency noise plus a strong diagonal ramp: edges cannot match, neighbours are close."""
    rng = np.random.default_rng(seed)
    small = Image.fromarray(rng.integers(0, 255, (8, 8, 3), dtype=np.uint8)).resize((size, size), Image.BICUBIC)
    ramp = np.add.outer(np.linspace(0, 120, size), np.linspace(0, 120, size))[..., None]
    arr = np.clip(np.asarray(small, dtype=float) * 0.5 + ramp, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, "RGB")


def seam_and_interior(img: Image.Image, axis: int) -> tuple[float, float]:
    a = np.asarray(img, dtype=float)
    if axis == 1:  # x: compare first and last column
        seam = np.abs(a[:, 0] - a[:, -1]).mean()
        interior = np.abs(a[:, 1:] - a[:, :-1]).mean()
    else:  # y: first and last row
        seam = np.abs(a[0] - a[-1]).mean()
        interior = np.abs(a[1:] - a[:-1]).mean()
    return seam, interior


class TileableTest(unittest.TestCase):
    def test_input_really_does_not_tile(self):
        seam, interior = seam_and_interior(smooth_non_tiling(), 1)
        self.assertGreater(seam, 10 * interior)

    def test_tileable_xy_has_no_seam(self):
        out = make_tileable(smooth_non_tiling(), axes="xy")
        self.assertEqual(out.size, (256, 256))
        for axis in (0, 1):
            seam, interior = seam_and_interior(out, axis)
            self.assertLessEqual(seam, 1.5 * interior + 1.0, f"axis {axis}: seam {seam:.2f} vs interior {interior:.2f}")

    def test_tileable_x_keeps_vertical_layout(self):
        src = smooth_non_tiling()
        out = make_tileable(src, axes="x")
        seam_x, interior_x = seam_and_interior(out, 1)
        self.assertLessEqual(seam_x, 1.5 * interior_x + 1.0)
        # rows keep their brightness profile (the floor line of a wall stays at the bottom)
        rows_in = np.asarray(src, dtype=float).mean(axis=(1, 2))
        rows_out = np.asarray(out, dtype=float).mean(axis=(1, 2))
        self.assertLess(np.abs(rows_in - rows_out).mean(), 12)
        # y is untouched, so top and bottom still differ a lot
        seam_y, interior_y = seam_and_interior(out, 0)
        self.assertGreater(seam_y, 10 * interior_y)


class PreviewTest(unittest.TestCase):
    def test_tile_preview_size(self):
        self.assertEqual(tile_preview(Image.new("RGB", (100, 100)), n=3).size, (300, 300))


class HalfAndPairTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "tools").mkdir()
        (self.root / "public" / "assets" / "tex").mkdir(parents=True)

    def tearDown(self):
        self.tmp.cleanup()

    def _half_or_skip(self, src: Path) -> Path:
        try:
            return make_half(src)
        except NotImplementedError:
            self.skipTest("Julius's exercise: implement make_half in tools/tex/half.py")

    def test_make_half(self):
        src = self.root / "public" / "assets" / "tex" / "x.webp"
        smooth_non_tiling(1024).save(src, "WEBP", quality=88)
        out = self._half_or_skip(src)
        self.assertEqual(out, src.with_name("x@half.webp"))
        with Image.open(out) as im:
            self.assertEqual(im.size, (512, 512))
            self.assertEqual(im.mode, "RGB")

    def test_save_webp_pair_writes_both(self):
        out = self.root / "public" / "assets" / "tex" / "02.webp"
        try:
            full, half = save_webp_pair(smooth_non_tiling(300).convert("RGBA"), out, size=1024, root=self.root, source="test", prompt="p")
        except NotImplementedError:
            self.skipTest("needs make_half (Julius's exercise)")
        self.assertEqual((full, half), (out, out.with_name("02@half.webp")))
        with Image.open(full) as a, Image.open(half) as b:
            self.assertEqual((a.size, a.mode), ((1024, 1024), "RGB"))
            self.assertEqual(b.size, (512, 512))
        prov = provenance.load(root=self.root)
        self.assertIn("public/assets/tex/02.webp", prov)
        self.assertIn("public/assets/tex/02@half.webp", prov)
        self.assertEqual(prov["public/assets/tex/02.webp"]["prompt"], "p")

    def test_failed_half_leaves_neither_file(self):
        from unittest import mock
        from tools.tex.encode import save_webp_pair
        out = self.root / "public" / "tex" / "02.webp"
        with mock.patch("tools.tex.encode.make_half", side_effect=RuntimeError("disk full")):
            with self.assertRaises(RuntimeError):
                save_webp_pair(Image.new("RGB", (64, 64)), out, size=64, source="t", root=self.root)
        self.assertEqual(sorted(p.name for p in out.parent.iterdir()), [])
        self.assertEqual(provenance.load(root=self.root), {})

    def test_save_webp_pair_with_stand_in_half(self):
        """Proves the encoder itself while make_half is still Julius's exercise."""
        from unittest import mock

        def stand_in(src: Path) -> Path:
            dst = src.with_name(src.stem + "@half.webp")
            with Image.open(src) as im:
                im.resize((im.width // 2, im.height // 2)).save(dst, "WEBP")
            return dst

        out = self.root / "public" / "assets" / "tex" / "07.webp"
        with mock.patch("tools.tex.encode.make_half", stand_in):
            full, half = save_webp_pair(smooth_non_tiling(300).convert("RGBA"), out, size=1024, root=self.root, source="test")
        with Image.open(full) as a, Image.open(half) as b:
            self.assertEqual((a.size, a.mode, b.size), ((1024, 1024), "RGB", (512, 512)))
        self.assertFalse(list(out.parent.glob("*.part*")))
        prov = provenance.load(root=self.root)
        self.assertEqual(set(prov), {"public/assets/tex/07.webp", "public/assets/tex/07@half.webp"})


if __name__ == "__main__":
    unittest.main()
