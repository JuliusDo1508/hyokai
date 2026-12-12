"""Draw the site icons from the HYŌKAI emblem (the ice hexagon with a dive chevron and a waterline).

Writes public/favicon.svg, public/favicon-32.png and public/apple-touch-icon.png (180, opaque for iOS).
The emblem's shapes match the wordmark's SVG in src/ui/screens.ts (24-unit grid scaled from its 48 box).
Usage: python -m tools.ui.favicons
"""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw

NAVY, TEAL, ORANGE = "#07131c", "#4df2e6", "#ff7a1a"
HEX = [(24, 3), (42, 13.5), (42, 34.5), (24, 45), (6, 34.5), (6, 13.5)]
CHEVRON = [(17, 21), (24, 28), (31, 21)]

SVG = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
  <rect width="48" height="48" rx="10" fill="{NAVY}"/>
  <path d="M24 3l18 10.5v21L24 45 6 34.5v-21z" fill="none" stroke="{TEAL}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M24 11v16" stroke="{ORANGE}" stroke-width="3.4" stroke-linecap="round"/>
  <path d="M17 21l7 7 7-7" fill="none" stroke="{ORANGE}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M15 34c3.5-3 5.5 3 9 0s5.5 3 9 0" fill="none" stroke="{TEAL}" stroke-width="2.6" stroke-linecap="round"/>
</svg>
"""


def _png(size: int) -> Image.Image:
    k = size * 8 / 48  # draw 8x larger, then shrink: smooth edges without an SVG renderer
    big = Image.new("RGB", (size * 8, size * 8), NAVY)
    d = ImageDraw.Draw(big)
    P = lambda pts: [(x * k, y * k) for x, y in pts]
    d.polygon(P(HEX), outline=TEAL, width=round(3 * k))
    d.line(P([(24, 11), (24, 27)]), fill=ORANGE, width=round(3.4 * k))
    d.line(P(CHEVRON), fill=ORANGE, width=round(3.4 * k), joint="curve")
    wave = [(15 + t * 18 / 40, 34 - 1.5 * math.sin(t / 40 * 4 * math.pi)) for t in range(41)]
    d.line(P(wave), fill=TEAL, width=round(2.6 * k), joint="curve")
    return big.resize((size, size), Image.LANCZOS)


def write(out_dir: Path) -> list[Path]:
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    svg = out_dir / "favicon.svg"
    svg.write_text(SVG, encoding="utf8", newline="\n")
    small = out_dir / "favicon-32.png"
    _png(32).save(small)
    touch = out_dir / "apple-touch-icon.png"
    _png(180).save(touch)
    return [svg, small, touch]


if __name__ == "__main__":
    from tools.lib import provenance

    for p in write(provenance.REPO / "public"):
        provenance.record(p, source="procedural:tools/ui/favicons.py", notes="HYŌKAI emblem drawn in code")
        print(p)
