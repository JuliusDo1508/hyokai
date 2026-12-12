"""ElevenLabs: sound effects, music and voice, saved straight into the game's audio formats.

Endpoints (ElevenLabs API reference, Dec 2026), all with header xi-api-key and ?output_format=mp3_44100_128:
  POST /v1/sound-generation      {text, duration_seconds (0.5-30 or null), prompt_influence, loop, model_id}
  POST /v1/music                 {prompt, music_length_ms (3000-600000), model_id, force_instrumental}
  POST /v1/text-to-speech/{voice} {text, model_id, voice_settings?}
The Starter plan has no paid overage, so credits are a hard limit: every call records the credits it used,
from the response's character-cost header when present, else from the subscription counter, which
updates some seconds after a generation (so it is polled until it moves; None if it never does).
"""
from __future__ import annotations

import time
from pathlib import Path

import requests

from tools.gen import audio_post, net
from tools.gen.net import ApiError
from tools.lib import provenance

BASE = "https://api.elevenlabs.io"
SFX_MODEL = "eleven_text_to_sound_v3"
MUSIC_MODEL = "music_v2_5"
TTS_MODEL = "eleven_v3"
FORMAT = {"output_format": "mp3_44100_128"}
POLLS = 10          # counter checks after a generation
POLL_GAP_S = 3.0


def _headers() -> dict:
    return {"xi-api-key": net.env_key("ELEVENLABS_API_KEY"), "Content-Type": "application/json"}


def credits() -> tuple[int, int]:
    """(used, limit) this billing period."""
    r = requests.get(f"{BASE}/v1/user/subscription", headers=_headers(), timeout=30)
    if not r.ok:
        raise ApiError(f"ElevenLabs subscription {r.status_code}: {net.reason(r)}")
    d = r.json()
    return int(d["character_count"]), int(d["character_limit"])


def _balance() -> int | None:
    """Credits used so far, or None if the counter can't be read (it is rate limited too)."""
    try:
        return credits()[0]
    except (requests.RequestException, ApiError, KeyError, ValueError):
        return None


def _charged(resp, before: int | None) -> int | None:
    header = (getattr(resp, "headers", None) or {}).get("character-cost")
    if header is not None:
        return int(header)
    if before is None:
        return None
    for i in range(POLLS):
        try:
            now = credits()[0]
        except (requests.RequestException, ApiError, KeyError, ValueError):
            return None  # best effort: the asset is already paid for and written
        if now != before:
            return now - before
        if i < POLLS - 1:
            time.sleep(POLL_GAP_S)
    return None


def _make(path: str, body: dict, out: Path, kind: str, *, model: str, prompt: str, record: bool, root: Path, timeout_s: float) -> Path:
    out = Path(out)
    before = _balance()  # best effort: never block a paid-for generation on the usage counter
    r = requests.post(BASE + path, headers=_headers(), params=FORMAT, json=body, timeout=timeout_s)
    if not r.ok:
        raise ApiError(f"ElevenLabs {path} {r.status_code}: {net.reason(r)}")
    raw = net.write_atomic(root / "tools" / "_cache" / f"{out.stem}.raw.mp3", r.content)
    audio_post.normalize(raw, out, kind)
    used = _charged(r, before)
    if record:
        provenance.record(out, source=f"elevenlabs-{kind}", model=model, prompt=prompt, credits=used, root=root,
                          notes=None if used is not None else "credits unknown (usage counter unavailable)")
    return out


def sfx(prompt: str, out: Path, *, seconds: float | None = None, influence: float = 0.5, loop: bool = False,
        model: str = SFX_MODEL, record: bool = True, root: Path = provenance.REPO) -> Path:
    body = {"text": prompt, "duration_seconds": seconds, "prompt_influence": influence, "loop": loop, "model_id": model}
    return _make("/v1/sound-generation", body, out, "sfx", model=model, prompt=prompt, record=record, root=root, timeout_s=120)


def music(prompt: str, out: Path, *, ms: int, instrumental: bool = True, model: str = MUSIC_MODEL,
          record: bool = True, root: Path = provenance.REPO) -> Path:
    body = {"prompt": prompt, "music_length_ms": ms, "model_id": model, "force_instrumental": instrumental}
    return _make("/v1/music", body, out, "music", model=model, prompt=prompt, record=record, root=root, timeout_s=600)


def speech(text: str, out: Path, *, voice_id: str, model: str = TTS_MODEL, settings: dict | None = None,
           record: bool = True, root: Path = provenance.REPO) -> Path:
    body = {"text": text, "model_id": model}
    if settings:
        body["voice_settings"] = settings
    return _make(f"/v1/text-to-speech/{voice_id}", body, out, "voice", model=model, prompt=text, record=record, root=root, timeout_s=120)
