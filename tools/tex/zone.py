"""Turn a zone's raw paintings into the game's 13 texture layers.

Raw images: tools/_cache/raw/<zone>/<NN>.png (painted by a Codex worker), with the exact prompt in
tools/_cache/prompts/<zone>_<NN>.txt. Output: public/assets/tex/<zone>/<NN>.webp + @half, in provenance.
Usage: python -m tools.tex.zone <zone> [layer ...]

Tiling per layer (layer ids from src/data/themes.ts `L`): walls repeat sideways only, so the floor line
stays at the bottom of the image; floors, caps and tops repeat both ways; the door is one image per face.
"""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Iterable

from PIL import Image

from tools.gen.record_codex import MODEL, NOTE
from tools.lib import provenance
from tools.tex.encode import save_webp_pair
from tools.tex.preview import tile_preview
from tools.tex.tileable import make_tileable

LAYERS: dict[int, dict] = {
    0: {"name": "wall", "axes": "x"},
    1: {"name": "wallUp", "axes": "xy"},  # also the wall-top cap seen from above
    2: {"name": "floor", "axes": "xy"},
    3: {"name": "ceil", "axes": "xy"},
    4: {"name": "cWall", "axes": "x"},
    5: {"name": "cFloor", "axes": "xy"},
    6: {"name": "door", "axes": ""},
    7: {"name": "block", "axes": "x"},
    8: {"name": "wall2", "axes": "x"},
    9: {"name": "floor2", "axes": "xy"},
    10: {"name": "elev", "axes": "x"},
    11: {"name": "pillar", "axes": "x"},
    12: {"name": "blockTop", "axes": "xy"},
}


def _square(img: Image.Image) -> Image.Image:
    s = min(img.size)
    left, top = (img.width - s) // 2, (img.height - s) // 2
    return img.crop((left, top, left + s, top + s))


def _preview(img: Image.Image, axes: str) -> Image.Image:
    small = img.resize((256, 256), Image.LANCZOS)
    if axes == "xy":
        return tile_preview(small, 3)
    strip = Image.new("RGB", (256 * 3, 256))  # walls and doors: side by side, as they stand in a room
    for i in range(3):
        strip.paste(small, (256 * i, 0))
    return strip


def process_layers(rules: dict[int, dict], raw_dir: Path, prompt_prefix: str, out_dir: Path, *, layers: Iterable[int] | None,
                   size: int, refs: list[str], root: Path) -> list[Path]:
    """Shared by zones and props: square, tile per rule, preview, write the WebP pair, record provenance.

    Every prompt is read before anything is written, so a missing one stops the run with no output.
    """
    todo = [n for n in (layers if layers is not None else rules) if (raw_dir / f"{n:02d}.png").exists()]
    prompts = {n: (root / "tools" / "_cache" / "prompts" / f"{prompt_prefix}_{n:02d}.txt").read_text(encoding="utf8").strip() for n in todo}
    preview_dir = root / "tools" / "_cache" / "preview"
    preview_dir.mkdir(parents=True, exist_ok=True)
    out: list[Path] = []
    for n in todo:
        axes = rules[n]["axes"]
        with Image.open(raw_dir / f"{n:02d}.png") as im:
            img = _square(im.convert("RGB"))
        if axes:
            img = make_tileable(img, axes=axes)
        _preview(img, axes).save(preview_dir / f"{prompt_prefix}_{n:02d}.png")
        full, _half = save_webp_pair(img, out_dir / f"{n:02d}.webp", size=size, root=root,
                                     source="codex-image", model=MODEL, prompt=prompts[n], refs=refs, cost_usd=0.0,
                                     notes=f"{NOTE}; layer {n} {rules[n]['name']}, tiled '{axes or 'none'}'")
        out.append(full)
    return out


def process_zone(zone: str, *, layers: Iterable[int] | None = None, size: int = 1024, root: Path = provenance.REPO) -> list[Path]:
    return process_layers(LAYERS, root / "tools" / "_cache" / "raw" / zone, zone, root / "public" / "assets" / "tex" / zone,
                          layers=layers, size=size, refs=[f"art/concept/zone_{zone}_v1.png"], root=root)


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    made = process_zone(sys.argv[1], layers=[int(a) for a in sys.argv[2:]] or None)
    print("\n".join(str(p) for p in made) or "nothing to do (no raw images)")
