"""Images from Google's Nano Banana models (Gemini image generation), with optional reference images.

Image generation has no free tier: the Google project needs billing enabled.
Prices (Standard, per image, Google pricing page Dec 2026): Nano Banana 3 at 1K $0.0336, 2K $0.0504.
"""
from __future__ import annotations

import base64
from dataclasses import dataclass, field
from pathlib import Path
from typing import Sequence

from tools.gen import gemini, net
from tools.gen.net import ApiError
from tools.lib import provenance

IMAGE_MODEL = "gemini-nano-banana-3"
PRICE: dict[tuple[str, str], float] = {
    ("gemini-nano-banana-3", "1K"): 0.0336,
    ("gemini-nano-banana-3", "2K"): 0.0504,
    ("gemini-nano-banana-3", "4K"): 0.113,
    ("gemini-3.1-flash-image", "1K"): 0.067,
    ("gemini-3-pro-image", "1K"): 0.134,
}


@dataclass
class Generated:
    path: Path
    model: str
    prompt: str
    refs: list[str] = field(default_factory=list)
    cost_usd: float | None = None


def generate(prompt: str, out: Path, *, aspect: str = "1:1", size: str = "1K", refs: Sequence[Path] = (),
             model: str = IMAGE_MODEL, timeout_s: float = 300, record: bool = True, root: Path = provenance.REPO) -> Generated:
    blocks = [gemini.inline(r) for r in refs] + [{"type": "text", "text": prompt}]
    fmt = {"type": "image", "mime_type": "image/png", "aspect_ratio": aspect, "image_size": size}
    content = gemini.interact(model, blocks, fmt, timeout_s)
    images = [c for c in content if c.get("type") == "image" and c.get("data")]
    if not images:
        raise ApiError(f"Gemini {model} returned no image: {gemini.text_of(content)[:300]}")
    path = net.write_atomic(Path(out), base64.b64decode(images[0]["data"]))
    res = Generated(path, model, prompt, [provenance.ref_label(r, root) for r in refs], PRICE.get((model, size)))
    if record:
        provenance.record(path, source="gemini-image", model=model, prompt=prompt, refs=res.refs, cost_usd=res.cost_usd, root=root)
    return res
