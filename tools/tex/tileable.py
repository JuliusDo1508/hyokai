"""Make a painting repeat without a visible seam.

For each axis: crossfade the last `band` of the image into the first, drop that band, and stretch back to
the original size. The new right edge is the old pixel just before the new left edge, so tiles meet smoothly.
Walls only repeat sideways (axes="x"), so their floor line stays at the bottom; floors and wall tops use "xy".
"""
from __future__ import annotations

import numpy as np
from PIL import Image


def _fold(a: np.ndarray, axis: int, band: float) -> np.ndarray:
    n = a.shape[axis]
    b = max(2, int(round(n * band)))
    head = np.take(a, np.arange(0, b), axis=axis)
    tail = np.take(a, np.arange(n - b, n), axis=axis)
    shape = [1] * a.ndim
    shape[axis] = b
    t = np.linspace(0.0, 1.0, b, dtype=np.float32).reshape(shape)
    blended = head * t + tail * (1.0 - t)
    middle = np.take(a, np.arange(b, n - b), axis=axis)
    return np.concatenate([blended, middle], axis=axis)


def make_tileable(img: Image.Image, *, axes: str = "xy", band: float = 0.125) -> Image.Image:
    size = img.size
    a = np.asarray(img.convert("RGB"), dtype=np.float32)
    if "x" in axes:
        a = _fold(a, 1, band)
    if "y" in axes:
        a = _fold(a, 0, band)
    out = Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8), "RGB")
    return out.resize(size, Image.BICUBIC)
