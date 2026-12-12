"""Draw the two impact effects the top-down game uses, and write them as the world atlas.

  fx_spark - shots hitting walls, enemy shots hitting MIO: an amber-white burst of streaks.
  fx_zap   - MIO's shots hitting an enemy: a teal-white electric crackle (her energy colour).
8 frames each, 20 fps, drawn with Pillow (no AI). Output: public/assets/atlas/world.json + world_0.webp
(+@half), replacing the 13 first-person sprite pages the original loaded at boot. Row format per frame
(src/render/assets.ts): [page, u0, v0, u1, v1, width m, height m, anchor x, anchor y].
Usage: python -m tools.fx.impacts
"""
from __future__ import annotations

import json
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from tools.atlas.pack import write_page

CELL = 128
FRAMES = 8
# World size (m) per frame: a quick bloom then a slow fade, close to the original effects' growth
SPARK_SIZE = [0.16, 0.32, 0.6, 0.8, 0.76, 0.62, 0.52, 0.46]
ZAP_SIZE = [0.14, 0.46, 0.74, 0.92, 0.9, 0.84, 0.78, 0.7]
AMBER, AMBER_HOT = (255, 168, 60), (255, 226, 160)
TEAL, TEAL_HOT = (77, 242, 230), (210, 255, 252)


def _glow(lines: Image.Image, colour: tuple[int, int, int], hot: tuple[int, int, int], fade: float) -> Image.Image:
    """Mask of strokes -> RGBA with a coloured halo and a hot core."""
    m = np.asarray(lines, dtype=np.float32) / 255
    halo = np.asarray(lines.filter(ImageFilter.GaussianBlur(5)), dtype=np.float32) / 255
    a = np.clip(m + halo * 1.6, 0, 1) * fade
    t = np.clip(m * 1.2, 0, 1)[..., None]  # strokes run hot, halo takes the colour
    rgb = np.array(colour, np.float32) * (1 - t) + np.array(hot, np.float32) * t
    out = np.dstack([rgb, a[..., None] * 255]).clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def spark(i: int, rng: random.Random) -> Image.Image:
    k = i / (FRAMES - 1)
    m = Image.new("L", (CELL, CELL), 0)
    d = ImageDraw.Draw(m)
    c = CELL / 2
    if i < 2:  # hot flash at the start: graded, bright centre
        r0 = CELL * (0.1 + 0.05 * i)
        for j in range(6):
            r = r0 * (1 - j / 6)
            d.ellipse((c - r, c - r, c + r, c + r), fill=round((230 - 110 * i) * (j + 1) / 6))
    for _ in range(14):
        a = rng.uniform(0, 2 * math.pi)
        start = CELL * (0.05 + 0.3 * k)
        length = CELL * rng.uniform(0.12, 0.3) * (1 - 0.6 * k)
        x0, y0 = c + math.cos(a) * start, c + math.sin(a) * start
        x1, y1 = c + math.cos(a) * (start + length), c + math.sin(a) * (start + length)
        d.line((x0, y0, x1, y1), fill=255, width=max(1, round(3 * (1 - k))))
    return _glow(m, AMBER, AMBER_HOT, 1.0 - 0.75 * k)


def zap(i: int, rng: random.Random) -> Image.Image:
    k = i / (FRAMES - 1)
    m = Image.new("L", (CELL, CELL), 0)
    d = ImageDraw.Draw(m)
    c = CELL / 2
    reach = CELL * (0.18 + 0.26 * min(1.0, k * 2.5))
    for _ in range(5 if i < 6 else 3):  # jagged bolts out from the centre, one fork each
        a = rng.uniform(0, 2 * math.pi)
        pts = [(c, c)]
        steps = 5
        for s in range(1, steps + 1):
            r = reach * s / steps
            jit = rng.uniform(-0.45, 0.45)
            pts.append((c + math.cos(a + jit) * r, c + math.sin(a + jit) * r))
        d.line(pts, fill=255, width=2, joint="curve")
        fx, fy = pts[2]
        fa = a + rng.choice((-1, 1)) * 0.8
        d.line([(fx, fy), (fx + math.cos(fa) * reach * 0.35, fy + math.sin(fa) * reach * 0.35)], fill=200, width=1)
    if i < 4:  # contact ring
        r = CELL * (0.06 + 0.1 * i)
        d.ellipse((c - r, c - r, c + r, c + r), outline=255, width=2)
    return _glow(m, TEAL, TEAL_HOT, 1.0 - 0.7 * k)


def build(seed: int = 7) -> tuple[Image.Image, dict]:
    rng = random.Random(seed)
    cols = 4
    page = Image.new("RGBA", (CELL * cols, CELL * 4), (0, 0, 0, 0))
    W, H = page.size
    anims: dict[str, list[list[float]]] = {}
    for row0, key, draw, sizes in ((0, "fx_spark", spark, SPARK_SIZE), (2, "fx_zap", zap, ZAP_SIZE)):
        rows = []
        for i in range(FRAMES):
            x, y = (i % cols) * CELL, (row0 + i // cols) * CELL
            page.alpha_composite(draw(i, rng), (x, y))
            rows.append([0, round(x / W, 6), round(y / H, 6), round((x + CELL) / W, 6), round((y + CELL) / H, 6),
                         sizes[i], sizes[i], 0.5, 0.5])
        anims[key] = rows
    return page, {"pages": [{"file": "world_0", "w": W, "h": H}], "anims": anims}


def write(out_dir: Path) -> Path:
    page, data = build()
    write_page(page, Path(out_dir) / "world_0.webp")
    js = Path(out_dir) / "world.json"
    js.write_text(json.dumps(data), encoding="utf8", newline="\n")
    return js


if __name__ == "__main__":
    from tools.lib import provenance

    js = write(provenance.REPO / "public" / "assets" / "atlas")
    for name in ("world_0.webp", "world_0@half.webp"):
        provenance.record(js.with_name(name), source="procedural:tools/fx/impacts.py", notes="impact sparks and zaps drawn in code")
    provenance.record(js, source="tools/fx/impacts.py")
    print(js)
