"""Title art and ability icons painted by Codex, made into the files the game loads.

Reads tools/_cache/raw/ui/title.png and icon_<key>.png with their prompts (tools/_cache/prompts/ui_<name>.txt).
Writes public/assets/ui/title.webp + title@half.webp (16:9, centre crop) and public/assets/ui/icons/<key>.webp
(256 px, opaque: the HUD greys them out while they recharge). Every prompt is read before anything is written.
Usage: python -m tools.ui.ui_art
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image

from tools.atlas.pack import write_page
from tools.gen.record_codex import MODEL, NOTE
from tools.lib import provenance

TITLE = (2048, 1152)
ICON = 256
ICONS = ("roll", "arc", "flare", "od")  # src/ui/art.ts Ability
TITLE_REFS = ["art/concept/look_board_v1.png", "art/concept/hero_sheet_v2.png", "art/concept/foe_matriarch_v1.png", "art/concept/hero_squidhat_v1.png"]
ICON_REFS = ["art/concept/look_board_v1.png", "art/concept/hero_sheet_v2.png"]


def _crop(im: Image.Image, aspect: float) -> Image.Image:
    w, h = im.size
    if w / h > aspect:
        cw = round(h * aspect)
        return im.crop(((w - cw) // 2, 0, (w - cw) // 2 + cw, h))
    ch = round(w / aspect)
    return im.crop((0, (h - ch) // 2, w, (h - ch) // 2 + ch))


def process(*, root: Path = provenance.REPO) -> list[Path]:
    raw = root / "tools" / "_cache" / "raw" / "ui"
    jobs = [n for n in ["title"] + [f"icon_{k}" for k in ICONS] if (raw / f"{n}.png").exists()]
    prompts = {n: (root / "tools" / "_cache" / "prompts" / f"ui_{n}.txt").read_text(encoding="utf8").strip() for n in jobs}
    out_dir = root / "public" / "assets" / "ui"
    made: list[Path] = []
    for n in jobs:
        with Image.open(raw / f"{n}.png") as im:
            rgb = im.convert("RGB")
        if n == "title":
            full, half = write_page(_crop(rgb, TITLE[0] / TITLE[1]).resize(TITLE, Image.LANCZOS), out_dir / "title.webp", quality=88)
            outs, refs = [full, half], TITLE_REFS
        else:
            p = out_dir / "icons" / f"{n[5:]}.webp"
            p.parent.mkdir(parents=True, exist_ok=True)
            _crop(rgb, 1.0).resize((ICON, ICON), Image.LANCZOS).save(p, "WEBP", quality=90, method=6)
            outs, refs = [p], ICON_REFS
        for o in outs:
            provenance.record(o, source="codex-image", model=MODEL, prompt=prompts[n], refs=refs, cost_usd=0.0, notes=NOTE, root=root)
        made += outs
    return made


if __name__ == "__main__":
    print("\n".join(str(p) for p in process()) or "nothing to do (no raw images)")
