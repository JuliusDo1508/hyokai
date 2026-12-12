"""Build the wall-sign atlas (public/assets/atlas/decals_0.webp + @half + decals.json).

Japanese lettering is set here, in code, from the checked list in tools/atlas/sign_text.json (text + English
meaning per line) with OFL fonts from tools/fonts/. The image model only paints the empty backboards
(art/signs/sign_<key>.png), so no AI-made text can reach the game.

Styles: neon (glowing tubes), screen (bright text on a video screen), print (faded ink on paper),
lift (whole marker drawn in code: frame, arrow, label). Keys not yet designed (other zones) get a plain
stand-in plate so every one of the original 26 keys exists.
Usage: python -m tools.atlas.signs
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from tools.atlas.faces import key_out, subject_box
from tools.atlas.pack import decals_json, pack, write_page

HERE = Path(__file__).resolve().parent
TABLE = HERE / "sign_text.json"
FONTS = HERE.parent / "fonts"
ROUNDED = FONTS / "MPLUSRounded1c-Bold.ttf"  # neon tubes, screen
HEAVY = FONTS / "DelaGothicOne-Regular.ttf"  # printed posters, stencils
PAGE = 2048


def load_table(path: Path = TABLE) -> dict:
    return json.loads(Path(path).read_text(encoding="utf8"))


def _rgb(hex_colour: str) -> np.ndarray:
    h = hex_colour.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def _text_mask(size: tuple[int, int], line: dict, font_path: Path) -> Image.Image:
    """White-on-black mask of one line, as large as fits its box (vertical lines stack the characters)."""
    W, H = size
    x0, y0, x1, y1 = (round(v * d) for v, d in zip(line["box"], (W, H, W, H)))
    bw, bh = x1 - x0, y1 - y0
    text, vertical = line["text"], line["dir"] == "v"
    mask = Image.new("L", size, 0)
    d = ImageDraw.Draw(mask)
    if vertical:
        px = int(min(bw, bh / (len(text) * 1.05)))
        font = ImageFont.truetype(str(font_path), max(px, 4))
        step = bh / len(text)
        for i, ch in enumerate(text):
            d.text((x0 + bw / 2, y0 + step * (i + 0.5)), ch, font=font, fill=255, anchor="mm")
        return mask
    px = bh
    while px > 4:
        font = ImageFont.truetype(str(font_path), px)
        l, t, r, b = d.textbbox((0, 0), text, font=font, anchor="mm")
        if r - l <= bw and b - t <= bh:
            break
        px -= 2
    d.text((x0 + bw / 2, y0 + bh / 2), text, font=font, fill=255, anchor="mm")
    return mask


def _over(base: Image.Image, rgb: np.ndarray, alpha: np.ndarray) -> Image.Image:
    """Composite a colour layer (H×W×3, H×W alpha 0..1) over base."""
    b = np.asarray(base).astype(np.float32)
    a = alpha[..., None]
    b[..., :3] = b[..., :3] * (1 - a) + rgb * a
    b[..., 3] = np.maximum(b[..., 3], alpha * 255)
    return Image.fromarray(b.clip(0, 255).astype(np.uint8), "RGBA")


def _neon(img: Image.Image, line: dict, glow: float = 1.0) -> Image.Image:
    m = _text_mask(img.size, line, ROUNDED)
    stroke = max(2, round(min(img.size) * 0.012))
    col = _rgb(line["color"])
    tube = np.asarray(m, dtype=np.float32) / 255
    core = np.asarray(m.filter(ImageFilter.MinFilter(stroke * 2 + 1)), dtype=np.float32) / 255
    halo = np.asarray(m.filter(ImageFilter.GaussianBlur(stroke * 3)), dtype=np.float32) / 255
    wide = np.asarray(m.filter(ImageFilter.GaussianBlur(stroke * 8)), dtype=np.float32) / 255
    out = _over(img, np.broadcast_to(col, (*tube.shape, 3)), np.clip((halo * 0.9 + wide * 0.6) * glow, 0, 0.85))
    out = _over(out, np.broadcast_to(col * 0.55 + 255 * 0.45, (*tube.shape, 3)), tube)
    return _over(out, np.broadcast_to(np.array([255.0, 255.0, 250.0]), (*tube.shape, 3)), core * 0.9)


def _print(img: Image.Image, line: dict, seed: int) -> Image.Image:
    m = np.asarray(_text_mask(img.size, line, HEAVY), dtype=np.float32) / 255
    rng = np.random.default_rng(seed)  # faded, uneven ink
    wear = np.asarray(Image.fromarray((rng.random((img.height // 6 + 1, img.width // 6 + 1)) * 255).astype(np.uint8))
                      .resize(img.size, Image.BICUBIC), dtype=np.float32) / 255
    return _over(img, np.broadcast_to(_rgb(line["color"]), (*m.shape, 3)), m * (0.55 + 0.35 * wear))


def _lift(size: tuple[int, int], arrow: str, line: dict, seed: int) -> Image.Image:
    W, H = size
    mask = Image.new("L", size, 0)
    d = ImageDraw.Draw(mask)
    t = round(W * 0.03)
    d.rounded_rectangle((t, t, W - t, H - t), radius=round(W * 0.07), outline=255, width=t)
    cx, top, bot = W / 2, H * 0.14, H * 0.70
    shaft, head = W * 0.11, W * 0.24
    if arrow == "down":
        mid = bot - (bot - top) * 0.45
        poly = [(cx - shaft, top), (cx + shaft, top), (cx + shaft, mid), (cx + head, mid), (cx, bot), (cx - head, mid), (cx - shaft, mid)]
    else:
        mid = top + (bot - top) * 0.45
        poly = [(cx, top), (cx + head, mid), (cx + shaft, mid), (cx + shaft, bot), (cx - shaft, bot), (cx - shaft, mid), (cx - head, mid)]
    d.polygon(poly, fill=255)
    shape = np.asarray(mask, dtype=np.float32) / 255
    label = np.asarray(_text_mask(size, line, HEAVY), dtype=np.float32) / 255
    rng = np.random.default_rng(seed)  # stencil wear: small worn patches, lighter on the label so it stays legible
    blots = np.asarray(Image.fromarray((rng.random((H // 28 + 1, W // 28 + 1)) * 255).astype(np.uint8))
                       .resize(size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(1)), dtype=np.float32) / 255
    wear = np.clip((blots - 0.1) * 4.0, 0.0, 1.0)
    m = np.maximum(shape * (0.5 + 0.5 * wear), label * (0.8 + 0.2 * wear))
    return _over(Image.new("RGBA", size, (0, 0, 0, 0)), np.broadcast_to(_rgb(line["color"]), (H, W, 3)), m)


def _standin(size: tuple[int, int]) -> Image.Image:
    """Plain dark plate for keys of zones not designed yet (Phase 4 replaces them)."""
    im = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    r = max(4, min(size) // 12)
    d.rounded_rectangle((2, 2, size[0] - 3, size[1] - 3), radius=r, fill=(34, 44, 56, 255), outline=(84, 100, 116, 255), width=3)
    return im


def prepare_board(img: Image.Image, size: tuple[int, int]) -> Image.Image:
    """Painted backboard: key out a flat background, crop to the sign, stretch to the frame size."""
    cut = key_out(img.convert("RGBA") if img.mode == "RGBA" else img.convert("RGB"))
    return cut.crop(subject_box(cut)).resize(size, Image.LANCZOS)


def compose(key: str, board: Image.Image | None, table: dict) -> Image.Image:
    """One sign frame. All lettering comes from table['signs'][key]['lines']; KeyError for unlisted keys."""
    s = table["signs"][key]
    size = tuple(s["size"])
    seed = sum(map(ord, key))
    if s["style"] == "lift":
        return _lift(size, s["arrow"], s["lines"][0], seed)
    img = prepare_board(board, size)
    for line in s["lines"]:
        if s["style"] == "neon":
            img = _neon(img, line)
        elif s["style"] == "screen":
            img = _neon(img, line, glow=0.5)
        else:
            img = _print(img, line, seed)
    return img


def build_signs(board_dir: Path, out_dir: Path, table: dict | None = None) -> Path:
    table = table or load_table()
    frames: dict[str, Image.Image] = {}
    for key, s in table["signs"].items():
        board = None
        if s["style"] != "lift":
            with Image.open(Path(board_dir) / f"sign_{key}.png") as im:
                board = im.copy()
        frames[key] = compose(key, board, table)
    for key, size in table["standins"].items():
        frames[key] = _standin(tuple(size))
    page, rects = pack(frames, PAGE)
    out_dir = Path(out_dir)
    write_page(page, out_dir / "decals_0.webp")
    js = out_dir / "decals.json"
    js.write_text(json.dumps(decals_json(rects, PAGE, "decals_0")), encoding="utf8", newline="\n")
    return js


if __name__ == "__main__":
    from tools.lib import provenance

    js = build_signs(provenance.REPO / "art" / "signs", provenance.REPO / "public" / "assets" / "atlas")
    t = load_table()
    boards = [f"art/signs/sign_{k}.png" for k, s in t["signs"].items() if s["style"] != "lift"]
    note = "lettering set in code from tools/atlas/sign_text.json (M PLUS Rounded 1c, Dela Gothic One, OFL); backboards by Codex GPT Image; other-zone keys are stand-in plates"
    for name in ("decals_0.webp", "decals_0@half.webp"):
        provenance.record(js.with_name(name), source="composite:tools/atlas/signs.py", refs=boards, notes=note)
    provenance.record(js, source="tools/atlas/signs.py")
    print(js)
