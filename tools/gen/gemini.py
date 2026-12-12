"""Google Gemini through the Interactions API (the current REST surface in Google's docs, Dec 2026).

POST https://generativelanguage.googleapis.com/v1beta/interactions
headers: x-goog-api-key, Api-Revision: 2026-05-20
body:    {"model", "input": [blocks], "response_format": {...}}
blocks:  {"type": "text", "text"} | {"type": "image"|"audio", "mime_type", "data": base64}
reply:   steps[] -> the step with type "model_output" -> content[] blocks (text or image)
"""
from __future__ import annotations

import base64
import re
import time
from pathlib import Path

import requests

from tools.gen import net
from tools.gen.net import ApiError

URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
API_REVISION = "2026-05-20"
# "High demand" (503) and server errors pass; quota errors (429) do not, so they are not retried.
TRANSIENT = {500, 502, 503, 504}
ATTEMPTS = 4
MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".mp3": "audio/mp3", ".wav": "audio/wav"}


def inline(path: Path) -> dict:
    """A file as an inline input block (fine up to the 20 MB request limit)."""
    path = Path(path)
    mime = MIME[path.suffix.lower()]
    return {"type": mime.split("/")[0], "mime_type": mime, "data": base64.b64encode(path.read_bytes()).decode()}


def _short_wait(reason: str, longest: float = 90) -> float | None:
    """Seconds to wait for a per-minute rate limit ("Please retry in 53s"); None for quota or daily limits."""
    m = re.search(r"retry in (\d+(?:\.\d+)?)s", reason)
    return float(m.group(1)) + 1 if m and float(m.group(1)) <= longest else None


def interact(model: str, blocks: list[dict], response_format: dict | None = None, timeout_s: float = 300) -> list[dict]:
    """Send one request; return the model_output content blocks, or raise ApiError with Google's reason."""
    body = {"model": model, "input": blocks}
    if response_format:
        body["response_format"] = response_format
    headers = {"x-goog-api-key": net.env_key("GEMINI_API_KEY"), "Content-Type": "application/json", "Api-Revision": API_REVISION}
    for attempt in range(ATTEMPTS):
        resp = requests.post(URL, headers=headers, json=body, timeout=timeout_s)
        if attempt == ATTEMPTS - 1:
            break
        if resp.status_code in TRANSIENT:
            time.sleep(5 * 2**attempt)
        elif resp.status_code == 429 and (wait := _short_wait(net.reason(resp))) is not None:
            time.sleep(wait)  # free tier: a few requests per minute; Google says how long to wait
        else:
            break
    if not resp.ok:
        raise ApiError(f"Gemini {model} {resp.status_code}: {net.reason(resp)}")
    data = resp.json()
    out = [c for s in data.get("steps", []) if s.get("type") == "model_output" for c in (s.get("content") or [])]
    if not out:
        raise ApiError(f"Gemini {model}: no output (status {data.get('status')})")
    return out


def text_of(blocks: list[dict]) -> str:
    return "".join(b.get("text", "") for b in blocks if b.get("type") == "text")
