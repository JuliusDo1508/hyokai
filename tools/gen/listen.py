"""Claude can't hear, so Gemini listens: describe the clip, then judge it against what was asked for.

These models take audio and are free on the free tier (Gemini 4 Neon is not, on this project).
The free tier caps each model per day (Gemini 4 Hydrogen: 20), so a model that hits its cap hands over to the next.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

from tools.gen import gemini
from tools.gen.net import ApiError

LISTEN_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-4-hydrogen"]
SCHEMA = {
    "type": "object",
    "properties": {
        "heard": {"type": "string", "description": "What the clip actually sounds like, in plain words."},
        "ok": {"type": "boolean", "description": "True only if it clearly matches the intent and has no defects."},
        "issues": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["heard", "ok", "issues"],
}
PROMPT = (
    "You are the audio QA for a 90s-anime underwater bullet-hell game. Listen to the attached clip.\n"
    "First describe what you actually hear (sound sources, timbre, length, loudness, any music or voices).\n"
    "Then judge it against this intent: {intent}\n"
    "Set ok=true only if it clearly matches and has no defects: clicks, clipping, distortion, cut-off tails, "
    "unwanted voices or music, long silence. List every problem in issues."
)


@dataclass
class Verdict:
    ok: bool
    heard: str
    issues: list[str] = field(default_factory=list)


def listen(path: Path, intent: str, *, model: str | None = None) -> Verdict:
    blocks = [{"type": "text", "text": PROMPT.format(intent=intent)}, gemini.inline(Path(path))]
    fmt = {"type": "text", "mime_type": "application/json", "schema": SCHEMA}
    models = [model] if model else LISTEN_MODELS
    for i, m in enumerate(models):
        try:
            reply = gemini.interact(m, blocks, fmt)
            break
        except ApiError as e:
            if " 429:" not in str(e) or i == len(models) - 1:
                raise  # only a used-up quota moves on to the next model
    d = json.loads(gemini.text_of(reply))
    return Verdict(ok=bool(d["ok"]), heard=d["heard"], issues=list(d.get("issues", [])))
