"""Write a texture the way the game loads it: square WebP, no alpha, plus its @half copy, both in provenance."""
from __future__ import annotations

import os
from pathlib import Path

from PIL import Image

from tools.lib import provenance
from tools.tex.half import make_half


def save_webp_pair(img: Image.Image, out: Path, *, size: int, quality: int = 88, root: Path = provenance.REPO, **prov) -> tuple[Path, Path]:
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    rgb = img.convert("RGB")
    if rgb.size != (size, size):
        rgb = rgb.resize((size, size), Image.LANCZOS)
    tmp = out.with_name(out.stem + ".part.webp")
    rgb.save(tmp, "WEBP", quality=quality, method=6)
    os.replace(tmp, out)
    half = make_half(out)
    provenance.record(out, root=root, **prov)
    provenance.record(half, root=root, **prov)
    return out, half
