"""The link-preview card (public/og.jpg, 1200x630): our title art with the HYŌKAI wordmark drawn over it.

Fonts are the game's own UI fonts (Chakra Petch, Share Tech Mono; OFL, from the @fontsource npm packages).
The emblem uses the favicon's geometry (tools/ui/favicons.py) in the menu's mint line colour.
Usage: python -m tools.ui.og   (after tools.ui.ui_art has written public/assets/ui/title.webp)
"""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from tools.lib import provenance
from tools.ui.favicons import CHEVRON, HEX

SIZE = (1200, 630)
SS = 2  # draw at 2x, then shrink, for smooth edges
MINT, PAPER = (134, 255, 190), (233, 244, 236)
FONTS = provenance.REPO / "node_modules" / "@fontsource"
BOLD = FONTS / "chakra-petch" / "files" / "chakra-petch-latin-700-normal.woff"
BOLD_EXT = FONTS / "chakra-petch" / "files" / "chakra-petch-latin-ext-700-normal.woff"  # has Ō
MONO = FONTS / "share-tech-mono" / "files" / "share-tech-mono-latin-400-normal.woff"
TITLE = "public/assets/ui/title.webp"


def _cover(im: Image.Image, size: tuple[int, int]) -> Image.Image:
    k = max(size[0] / im.width, size[1] / im.height)
    im = im.resize((math.ceil(im.width * k), math.ceil(im.height * k)), Image.LANCZOS)
    x, y = (im.width - size[0]) // 2, (im.height - size[1]) // 2
    return im.crop((x, y, x + size[0], y + size[1]))


def _spaced(d: ImageDraw.ImageDraw, xy: tuple[float, float], text: str, fonts: dict[str, ImageFont.FreeTypeFont],
            base: ImageFont.FreeTypeFont, spacing: float, fill) -> None:
    x, y = xy
    for ch in text:
        f = fonts.get(ch, base)
        d.text((x, y), ch, font=f, fill=fill, anchor="ls")
        x += f.getlength(ch) + spacing


def _emblem(d: ImageDraw.ImageDraw, x0: float, y0: float, size: float, width: float) -> None:
    k = size / 48
    P = lambda pts: [(x0 + x * k, y0 + y * k) for x, y in pts]
    d.polygon(P(HEX), outline=MINT, width=round(width))
    d.line(P([(24, 12), (24, 27)]), fill=MINT, width=round(width))
    d.line(P(CHEVRON), fill=MINT, width=round(width), joint="curve")
    wave = [(15 + t * 18 / 40, 34 - 1.5 * math.sin(t / 40 * 4 * math.pi)) for t in range(41)]
    d.line(P(wave), fill=MINT, width=round(width * 0.8), joint="curve")


def card(title: Image.Image) -> Image.Image:
    W, H = SIZE[0] * SS, SIZE[1] * SS
    img = _cover(title.convert("RGB"), (W, H)).convert("RGBA")
    shade = Image.new("L", (W, H))
    shade.putdata([round(200 * max(0.0, 1 - x / (W * 0.58)) ** 1.4) for _y in range(H) for x in range(W)])
    img = Image.composite(Image.new("RGBA", (W, H), (4, 12, 14, 255)), img, shade)
    d = ImageDraw.Draw(img, "RGBA")  # blend the semi-transparent text lines
    _emblem(d, 84 * SS, 218 * SS, 112 * SS, 4.5 * SS)
    big = ImageFont.truetype(str(BOLD), 104 * SS)
    _spaced(d, (226 * SS, 316 * SS), "HYŌKAI", {"Ō": ImageFont.truetype(str(BOLD_EXT), 104 * SS)}, big, 20 * SS, PAPER)
    mono = ImageFont.truetype(str(MONO), 24 * SS)
    _spaced(d, (88 * SS, 392 * SS), "NINE FLOORS DOWN · ONE FROZEN HEART", {}, mono, 5 * SS, MINT + (210,))
    _spaced(d, (88 * SS, 430 * SS), "A BROWSER TWIN-STICK SHOOTER", {}, mono, 5 * SS, PAPER + (150,))
    return img.convert("RGB").resize(SIZE, Image.LANCZOS)


def write(*, root: Path = provenance.REPO) -> Path:
    out = root / "public" / "og.jpg"
    out.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(root / TITLE) as t:
        card(t).save(out, "JPEG", quality=88, optimize=True, progressive=True)
    provenance.record(out, source="composite:tools/ui/og.py", refs=[TITLE], root=root,
                      notes="title art (Codex GPT Image) with the wordmark set in Chakra Petch / Share Tech Mono (OFL)")
    return out


if __name__ == "__main__":
    print(write())
