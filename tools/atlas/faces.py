"""Build the HUD portrait atlas (public/assets/atlas/faces.webp + faces.json) from painted key portraits.

The game (src/ui/hud.ts) plays 28 frames of 256x256 from an 8-column atlas: idle 0-7 (1.6 fps loop),
hurt 8-13 (12 fps, once), low 14-21 (3 fps loop, under 30% health), grin 22-27 (12 fps, once, after a kill).
Codex paints two 2x2 sheets of key portraits on flat magenta (#FF00FF); this keys them out and makes
the in-between motion in code: a breathing bob, blinks, a hit shake with a red flash, a grin pulse.

Usage: python -m tools.atlas.faces <sheet_a.png> <sheet_b.png>
  sheet a cells (reading order): neutral, blink, fierce, grin
  sheet b cells: hurt, grimace, tired, tired_blink
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Sequence

import numpy as np
from PIL import Image

CELL, COLS, ROWS = 256, 8, 4
ANIMS = {"idle": list(range(0, 8)), "hurt": list(range(8, 14)), "low": list(range(14, 22)), "grin": list(range(22, 28))}
NAMES = ["neutral", "blink", "fierce", "grin", "hurt", "grimace", "tired", "tired_blink"]


def key_out(img: Image.Image) -> Image.Image:
    """Flat magenta becomes transparent; edge pixels get partial alpha and lose their magenta tint."""
    if img.mode == "RGBA" and img.getchannel("A").getextrema()[0] < 255:
        return img  # already transparent
    a = np.asarray(img.convert("RGB")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    magenta = np.clip((np.minimum(r, b) - g - 60.0) / 120.0, 0.0, 1.0)
    alpha = 1.0 - magenta
    # Despill: pull red and blue back towards green where the key bled in
    r = np.where(magenta > 0, np.minimum(r, g + (r - g) * alpha), r)
    b = np.where(magenta > 0, np.minimum(b, g + (b - g) * alpha), b)
    out = np.dstack([r, g, b, alpha * 255.0]).clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


TOP_MARGIN = 6  # px of headroom above the hat in every frame
KEEP = 0.8  # keep the top 80% of the portrait (hat to collar): the HUD box is small, so the face needs the room
MIN_RUN = 4  # rows/columns need this many solid pixels to count as the subject (ignores stray specks)


def subject_box(img: Image.Image) -> tuple[int, int, int, int]:
    """Bounding box (l, t, r, b) of the portrait itself, ignoring isolated specks in the transparency."""
    solid = np.asarray(img.getchannel("A")) > 128
    rows = np.flatnonzero(solid.sum(axis=1) >= MIN_RUN)
    cols = np.flatnonzero(solid.sum(axis=0) >= MIN_RUN)
    if not len(rows) or not len(cols):
        return (0, 0, img.width, img.height)
    return (int(cols[0]), int(rows[0]), int(cols[-1]) + 1, int(rows[-1]) + 1)


def _frame(img: Image.Image) -> Image.Image:
    """Same framing for every key: subject scaled to one height, centred, cut line on the bottom edge."""
    l, t, r, b = subject_box(img)
    subj = img.crop((l, t, r, t + round((b - t) * KEEP)))
    k = min((CELL - TOP_MARGIN) / subj.height, CELL / subj.width)
    subj = subj.resize((max(1, round(subj.width * k)), max(1, round(subj.height * k))), Image.LANCZOS)
    out = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    out.alpha_composite(subj, ((CELL - subj.width) // 2, CELL - subj.height))
    return out


def _cells(sheet: Image.Image) -> list[Image.Image]:
    w, h = sheet.width // 2, sheet.height // 2
    return [_frame(key_out(sheet.crop(((i % 2) * w, (i // 2) * h, (i % 2) * w + w, (i // 2) * h + h)))) for i in range(4)]


def load_keys(sheets: Sequence[Path], names: Sequence[str] = NAMES) -> dict[str, Image.Image]:
    cells = []
    for s in sheets:
        with Image.open(s) as im:
            cells += _cells(im.convert("RGBA") if im.mode == "RGBA" else im.convert("RGB"))
    return dict(zip(names, cells))


def _shift(img: Image.Image, dx: int = 0, dy: int = 0) -> Image.Image:
    out = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    out.paste(img, (dx, dy))  # paste clips at the edges, negative offsets included
    return out


def _scale(img: Image.Image, s: float) -> Image.Image:
    n = round(CELL * s)
    big = img.resize((n, n), Image.LANCZOS)
    off = (n - CELL) // 2
    return big.crop((off, off, off + CELL, off + CELL))


def _flash(img: Image.Image, k: float) -> Image.Image:
    if k <= 0:
        return img
    a = np.asarray(img).astype(np.float32)
    a[..., :3] = a[..., :3] * (1 - k) + np.array([255.0, 60.0, 60.0]) * k
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def frames(k: dict[str, Image.Image]) -> list[Image.Image]:
    n, bl, t, tb = k["neutral"], k["blink"], k["tired"], k["tired_blink"]
    idle = [_shift(n), _shift(n), _shift(n, 0, 1), _shift(n, 0, 2), _shift(n, 0, 2), _shift(bl, 0, 2), _shift(n, 0, 1), _shift(n)]
    shake = [(-6, 0.45, "hurt"), (6, 0.35, "hurt"), (-3, 0.25, "hurt"), (3, 0.15, "grimace"), (-1, 0.07, "grimace"), (0, 0.0, "grimace")]
    hurt = [_flash(_shift(k[name], dx), f) for dx, f, name in shake]
    low = [_shift(t), _shift(t, 0, 1), _shift(t, 0, 2), _shift(t, 0, 3), _shift(tb, 0, 3), _shift(t, 0, 2), _shift(t, 0, 1), _shift(t)]
    grin = [k["fierce"], k["grin"], _scale(k["grin"], 1.03), _scale(k["grin"], 1.05), _scale(k["grin"], 1.03), k["grin"]]
    return idle + hurt + low + grin


def build_atlas(keys: dict[str, Image.Image]) -> tuple[Image.Image, dict]:
    atlas = Image.new("RGBA", (CELL * COLS, CELL * ROWS), (0, 0, 0, 0))
    for i, f in enumerate(frames(keys)):
        atlas.alpha_composite(f, ((i % COLS) * CELL, (i // COLS) * CELL))
    return atlas, {"cell": CELL, "cols": COLS, "anims": ANIMS}


def write(keys: dict[str, Image.Image], out_dir: Path) -> Path:
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    atlas, meta = build_atlas(keys)
    webp = out_dir / "faces.webp"
    tmp = out_dir / "faces.part.webp"
    atlas.save(tmp, "WEBP", quality=90, method=6)
    tmp.replace(webp)
    (out_dir / "faces.json").write_text(json.dumps(meta), encoding="utf8", newline="\n")
    return webp


if __name__ == "__main__":
    from tools.lib import provenance

    if len(sys.argv) != 3:
        sys.exit(__doc__)
    sheets = [Path(a) for a in sys.argv[1:]]
    out = write(load_keys(sheets), provenance.REPO / "public" / "assets" / "atlas")
    refs = [provenance.ref_label(s) for s in sheets]
    provenance.record(out, source="composite:tools/atlas/faces.py", refs=refs,
                      notes="key portraits by Codex GPT Image (prompts in the sheets' provenance); motion made in code")
    provenance.record(out.with_name("faces.json"), source="tools/atlas/faces.py")
    print(out)
