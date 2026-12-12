"""Claude can't hear, so Gemini listens: describe the clip, then judge it against what was asked for.

These models take audio and are free on the free tier (Gemini 4 Neon is not, on this project).
The free tier caps each model per day (Gemini 4 Hydrogen: 20), so a model that hits its cap hands over to the next.
"""
from __future__ import annotations

import json
import re
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

from tools.gen import gemini
from tools.gen.net import ApiError

# Free-tier models, tried in order when one hits its daily cap. gemini-4-hydrogen answers in seconds;
# gemini-3.8-flash took over a minute per clip on 2026-12-12, so it is last.
LISTEN_MODELS = ["gemini-4-hydrogen", "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.8-flash"]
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
    model: str = ""  # which model judged: a lite fallback is a more lenient ear


# Speech gets its own, stricter check: the first voices passed the general prompt with a Japanese accent at half pace.
ACCENTS = ["General American", "British", "Australian", "Japanese-accented English", "other non-native English", "not English"]
NATIVE = ("General American", "British")
SPEECH_SCHEMA = {
    "type": "object",
    "properties": {
        "transcript": {"type": "string", "description": "Every word you hear, verbatim. Do not correct it to the script."},
        "gender": {"type": "string", "enum": ["male", "female", "unclear"]},
        "accent": {"type": "string", "enum": ACCENTS},
        "pace": {"type": "string", "enum": ["slow", "natural", "brisk"]},
        "heard": {"type": "string", "description": "The voice and delivery in plain words: age, tone, any processing or noise."},
        "ok": {"type": "boolean"},
        "issues": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["transcript", "gender", "accent", "pace", "heard", "ok", "issues"],
}
SPEECH_PROMPT = (
    "You are the voice QA for a game's radio lines. Listen to the whole clip carefully.\n"
    "1. transcript: write every word you actually hear, verbatim, mistakes included.\n"
    "2. The speaker's gender, accent and pace. slow = drawn out, long gaps between phrases; "
    "natural = an ordinary radio call; brisk = quick and clipped.\n"
    "3. Judge it against the script and the brief. Script: \"{text}\" Brief: {brief}\n"
    "Set ok=true only if every word is said clearly as written, the speaker sounds like a native English speaker, "
    "the pace is natural or brisk, and there are no defects: clicks, clipping, distortion, cut-off words, mispronunciation, "
    "odd emphasis, background noise or music, long silence. List every problem in issues."
)


def _ask(blocks: list, schema: dict, model: str | None) -> tuple[str, dict]:
    fmt = {"type": "text", "mime_type": "application/json", "schema": schema}
    models = [model] if model else LISTEN_MODELS
    for i, m in enumerate(models):
        try:
            return m, json.loads(gemini.text_of(gemini.interact(m, blocks, fmt)))
        except ApiError as e:
            if " 429:" not in str(e) or i == len(models) - 1:
                raise  # only a used-up quota moves on to the next model
    raise AssertionError("unreachable")


def listen(path: Path, intent: str, *, model: str | None = None) -> Verdict:
    blocks = [{"type": "text", "text": PROMPT.format(intent=intent)}, gemini.inline(Path(path))]
    m, d = _ask(blocks, SCHEMA, model)
    return Verdict(ok=bool(d["ok"]), heard=d["heard"], issues=list(d.get("issues", [])), model=m)


def _tokens(s: str) -> list[str]:
    return re.findall(r"[a-z0-9']+", s.lower().replace("’", "'").replace("-", ""))


def missing_words(text: str, transcript: str) -> list[str]:
    """Script words the transcript lacks, counting repeats."""
    have = Counter(_tokens(transcript))
    out = []
    for w in _tokens(text):
        if have[w]:
            have[w] -= 1
        else:
            out.append(w)
    return out


def listen_speech(path: Path, text: str, *, gender: str, brief: str = "", accents: tuple[str, ...] = NATIVE,
                  model: str | None = None) -> Verdict:
    """Gemini transcribes and describes; the pass rules are applied here, not left to its own ok."""
    blocks = [{"type": "text", "text": SPEECH_PROMPT.format(text=text, brief=brief)}, gemini.inline(Path(path))]
    m, d = _ask(blocks, SPEECH_SCHEMA, model)
    issues = list(d.get("issues", []))
    if d["gender"] != gender:
        issues.append(f"heard a {d['gender']} voice, want {gender}")
    if d["accent"] not in accents:
        issues.append(f"accent: {d['accent']}")
    if d["pace"] == "slow":
        issues.append("pace: slow")
    miss = missing_words(text, d["transcript"])
    if len(miss) > len(_tokens(text)) // 10:  # one slip in ten words is Gemini's ear, not the take
        issues.append("missing or misheard: " + ", ".join(miss))
    return Verdict(ok=bool(d["ok"]) and not issues, heard=f"\"{d['transcript']}\" / {d['heard']}", issues=issues, model=m)
