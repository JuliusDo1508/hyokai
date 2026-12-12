"""Record images made by a Codex worker (built-in GPT Image on the ChatGPT plan) in provenance.

Each worker saves the exact prompt it sent as tools/_cache/prompts/<image stem>.txt; this reads it.
Usage: python -m tools.gen.record_codex <image>... [--ref <image>]...
"""
from __future__ import annotations

import argparse
from pathlib import Path
from typing import Sequence

from tools.lib import provenance

MODEL = "gpt-image (Codex built-in image_generation, gpt-6.1-sol agent)"
NOTE = "Codex via ChatGPT plan: no per-image API charge"


def record_images(images: Sequence[Path], *, refs: Sequence[Path] = (), root: Path = provenance.REPO) -> None:
    # Read every prompt first, so a missing one records nothing at all
    prompts = [(root / "tools" / "_cache" / "prompts" / f"{Path(i).stem}.txt").read_text(encoding="utf8").strip() for i in images]
    labels = [provenance.ref_label(r, root) for r in refs]
    for img, prompt in zip(images, prompts):
        provenance.record(Path(img), source="codex-image", model=MODEL, prompt=prompt, refs=labels, cost_usd=0.0, notes=NOTE, root=root)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("images", nargs="+", type=Path)
    ap.add_argument("--ref", action="append", default=[], type=Path)
    a = ap.parse_args()
    record_images(a.images, refs=a.ref)
    print(f"recorded {len(a.images)} image(s)")
