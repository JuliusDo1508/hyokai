"""Turn raw prop paintings into the game's prop textures (public/assets/props/NN.webp + @half, 512/256).

Raw images: tools/_cache/raw/props/NN.png, prompts tools/_cache/prompts/props_NN.txt.
Layer numbers follow PROP_TEX in src/world/props.ts. Most props show one whole texture per face, so only
the drum side (wraps a cylinder) and the generic metal (repeats per metre) are made tileable.
Usage: python -m tools.tex.props [layer ...]
"""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Iterable

from tools.lib import provenance
from tools.tex.zone import process_layers

_NAMES = ["crate", "box", "drum", "drumTop", "vending", "console", "rack", "locker",
          "ticket", "barrier", "plants", "cabinet", "electric", "metal", "pipe", "seat"]
_AXES = {"drum": "x", "metal": "xy", "pipe": "xy"}  # pipes tile around (u = circumference) and along their length (v = metres)
LAYERS: dict[int, dict] = {i: {"name": n, "axes": _AXES.get(n, "")} for i, n in enumerate(_NAMES)}


def process_props(*, layers: Iterable[int] | None = None, size: int = 512, root: Path = provenance.REPO) -> list[Path]:
    return process_layers(LAYERS, root / "tools" / "_cache" / "raw" / "props", "props", root / "public" / "assets" / "props",
                          layers=layers, size=size, refs=["art/concept/zone_market_v1.png", "public/assets/tex/market/07.webp"], root=root)


if __name__ == "__main__":
    made = process_props(layers=[int(a) for a in sys.argv[1:]] or None)
    print("\n".join(str(p) for p in made) or "nothing to do (no raw images)")
