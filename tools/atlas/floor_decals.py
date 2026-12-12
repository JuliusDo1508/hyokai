"""Floor decal atlas: Codex paints each decal from above on transparency; this crops, sizes and packs them.

Reads art/decals/decal_<key>.png and writes public/assets/atlas/floor_decals.webp, its @half and
floor_decals.json ({size, rects: {key: [u0, v0, u1, v1, aspect]}}), the format src/render/assets.ts reads.
Every zone reads this one atlas, so a key with no painting yet gets a faint stand-in stain.
Usage: python -m tools.atlas.floor_decals
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from tools.atlas import pack

KEYS = ["arrow", "crack_a", "crack_b", "drain", "footprints", "hazard", "litter", "manhole",
        "oil_splat", "scorch", "spill", "stain_dry", "stain_oil", "stain_rust"]
PAGE = 2048
CELL = 500  # longest side of a frame, as in the original page (4 frames a row)
HAZARD = (1524, 182)  # the striped edge strip shares the last row with one frame
SOLID = 8  # alpha above this counts as part of the subject
STANDIN_ALPHA = 40


def _subject(im: Image.Image) -> Image.Image:
    a = np.asarray(im.getchannel("A"))
    ys, xs = np.nonzero(a > SOLID)
    if len(xs) == 0:
        raise ValueError("decal has no visible pixels")
    return im.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


def _fit(im: Image.Image, longest: int) -> Image.Image:
    k = longest / max(im.size)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)


def _strip(im: Image.Image) -> Image.Image:
    """Cut one centred band at the strip's proportions and scale it: the game draws the strip once,
    so repeating a painted tile would only add seams where its stripes don't line up."""
    w, h = HAZARD
    if im.width / im.height < w / h:
        bh = max(1, round(im.width * h / w))
        top = (im.height - bh) // 2
        im = im.crop((0, top, im.width, top + bh))
    return im.resize(HAZARD, Image.LANCZOS)


def _bleed(im: Image.Image) -> Image.Image:
    """Give fully transparent pixels the frame's mean colour, so filtering doesn't draw dark halos."""
    a = np.asarray(im).copy()
    clear = a[..., 3] == 0
    if clear.any() and (~clear).any():
        a[clear, :3] = a[~clear, :3].mean(axis=0).round().astype(np.uint8)
    return Image.fromarray(a, "RGBA")


def _standin(key: str) -> Image.Image:
    size = HAZARD if key == "hazard" else (256, 256)
    im = Image.new("RGBA", size, (40, 52, 60, 0))
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).ellipse((size[0] * 0.15, size[1] * 0.15, size[0] * 0.85, size[1] * 0.85), fill=STANDIN_ALPHA)
    im.putalpha(mask.filter(ImageFilter.GaussianBlur(min(size) * 0.08)))
    return im


def frame(key: str, path: Path | None) -> Image.Image:
    if path is None or not path.exists():
        return _standin(key)
    im = _subject(Image.open(path).convert("RGBA"))
    return _bleed(_strip(im) if key == "hazard" else _fit(im, CELL))


def build(art_dir: Path, out_dir: Path) -> Path:
    frames = {k: frame(k, Path(art_dir) / f"decal_{k}.png") for k in KEYS}
    page, rects = pack.pack(frames, PAGE)
    pack.write_page(page, Path(out_dir) / "floor_decals.webp")
    js = Path(out_dir) / "floor_decals.json"
    js.write_text(json.dumps(pack.floor_json(rects, PAGE)) + "\n", encoding="utf8", newline="\n")
    return js


if __name__ == "__main__":
    from tools.lib import provenance

    art = provenance.REPO / "art" / "decals"
    js = build(art, provenance.REPO / "public" / "assets" / "atlas")
    painted = [f"art/decals/decal_{k}.png" for k in KEYS if (art / f"decal_{k}.png").exists()]
    missing = [k for k in KEYS if not (art / f"decal_{k}.png").exists()]
    note = "decals painted by Codex GPT Image, cropped and packed in code" + (f"; faint stand-ins for {', '.join(missing)}" if missing else "")
    for name in ("floor_decals.webp", "floor_decals@half.webp"):
        provenance.record(js.with_name(name), source="composite:tools/atlas/floor_decals.py", refs=painted, notes=note)
    provenance.record(js, source="tools/atlas/floor_decals.py")
    print(js, "missing:", missing or "none")
