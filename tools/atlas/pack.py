"""Pack frames into one square atlas page and write the game's two atlas JSON formats.

Rects are pixel edges (x0, y0, x1, y1) with y down; the JSON files use the same edges divided by the
page size (v counts from the top, as in the original atlases).
  decals.json       {"page": {"file", "w", "h"}, "rects": {key: {"u0","v0","u1","v1","aspect"}}}
  floor_decals.json {"size": n, "rects": {key: [u0, v0, u1, v1, aspect]}}
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image

Rect = tuple[int, int, int, int]


def pack(frames: dict[str, Image.Image], size: int, pad: int = 4) -> tuple[Image.Image, dict[str, Rect]]:
    """Shelf packing, tallest first. Raises ValueError if the frames don't fit on one page."""
    page = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    rects: dict[str, Rect] = {}
    x = y = pad
    shelf = 0
    for key in sorted(frames, key=lambda k: (-frames[k].height, k)):
        w, h = frames[key].size
        if x + w + pad > size:  # next shelf
            x, y, shelf = pad, y + shelf + pad, 0
        if x + w + pad > size or y + h + pad > size:
            raise ValueError(f"atlas page {size}px is full at '{key}' ({w}x{h})")
        page.alpha_composite(frames[key].convert("RGBA"), (x, y))
        rects[key] = (x, y, x + w, y + h)
        x += w + pad
        shelf = max(shelf, h)
    return page, rects


def _uv(r: Rect, size: int) -> tuple[float, float, float, float, float]:
    x0, y0, x1, y1 = r
    return (round(x0 / size, 6), round(y0 / size, 6), round(x1 / size, 6), round(y1 / size, 6), round((x1 - x0) / (y1 - y0), 4))


def decals_json(rects: dict[str, Rect], size: int, file: str) -> dict:
    out = {}
    for k in sorted(rects):
        u0, v0, u1, v1, a = _uv(rects[k], size)
        out[k] = {"u0": u0, "v0": v0, "u1": u1, "v1": v1, "aspect": a}
    return {"page": {"file": file, "w": size, "h": size}, "rects": out}


def floor_json(rects: dict[str, Rect], size: int) -> dict:
    return {"size": size, "rects": {k: list(_uv(rects[k], size)) for k in sorted(rects)}}


def write_page(img: Image.Image, out: Path, quality: int = 90) -> tuple[Path, Path]:
    """Write <out> and <stem>@half.webp (half size, for phones), each via a .part file."""
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    half = out.with_name(f"{out.stem}@half.webp")
    for path, im in ((half, img.resize((img.width // 2, img.height // 2), Image.LANCZOS)), (out, img)):
        tmp = path.with_name(path.stem + ".part.webp")
        im.save(tmp, "WEBP", quality=quality, method=6, exact=True)
        tmp.replace(path)
    return out, half
