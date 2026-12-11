"""A 3x3 (n x n) repeat of a texture, to eyeball seams and obvious repetition before it goes in the game."""
from PIL import Image


def tile_preview(img: Image.Image, n: int = 3) -> Image.Image:
    w, h = img.size
    out = Image.new(img.mode, (w * n, h * n))
    for y in range(n):
        for x in range(n):
            out.paste(img, (x * w, y * h))
    return out
