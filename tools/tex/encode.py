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
    # Both files are written under temp names first; @half goes in place before the full file, so a
    # failure never leaves a full texture without its half (phones load only the @half files).
    tmp = out.with_name(out.stem + ".part.webp")
    half = out.with_name(f"{out.stem}@half.webp")
    tmp_half = None
    try:
        rgb.save(tmp, "WEBP", quality=quality, method=6)
        tmp_half = make_half(tmp)
        os.replace(tmp_half, half)
        os.replace(tmp, out)
    finally:
        for p in (tmp, tmp_half):
            if p is not None and Path(p).exists():
                Path(p).unlink()
    provenance.record(out, root=root, **prov)
    provenance.record(half, root=root, **prov)
    return out, half
