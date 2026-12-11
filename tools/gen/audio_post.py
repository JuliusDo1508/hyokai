"""Bring raw generated audio to the game's formats (measured from Hollowcore's shipped files).

music: 44.1 kHz stereo MP3 128 kbps, -17 LUFS integrated
voice: 44.1 kHz mono MP3 64 kbps, -16 LUFS (the game adds its own radio filter on top)
sfx:   44.1 kHz mono MP3 96 kbps, leading/trailing silence trimmed, peak -4 dBFS
ffmpeg is always called with an argument list, so paths with spaces are safe.
"""
from __future__ import annotations

import os
import re
import subprocess
import tempfile
from pathlib import Path
from typing import Literal

# Peak detection: only truly silent edges go (RMS detection would eat quiet tails and soft effects).
_CUT = "silenceremove=start_periods=1:start_threshold=-50dB:detection=peak"
TRIM = f"{_CUT},areverse,{_CUT},areverse"


def _ff(*args: str) -> str:
    """Run ffmpeg; return its log (stderr), where the analysis filters print."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-y", *args], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"ffmpeg failed: {r.stderr[-500:]}")
    return r.stderr


def peak_db(path: Path) -> float:
    log = _ff("-i", str(path), "-af", "volumedetect", "-f", "null", "-")
    return float(re.findall(r"max_volume:\s*(-?[\d.]+) dB", log)[-1])


def loudness(path: Path) -> float:
    log = _ff("-i", str(path), "-af", "ebur128", "-f", "null", "-")
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", log)[-1])


def normalize(src: Path, out: Path, kind: Literal["sfx", "music", "voice"]) -> Path:
    src, out = Path(src), Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_name(out.stem + ".part.mp3")
    if kind == "music":
        _ff("-i", str(src), "-af", "loudnorm=I=-17:TP=-1.5:LRA=11", "-ar", "44100", "-ac", "2", "-b:a", "128k", str(tmp))
    elif kind == "voice":
        _ff("-i", str(src), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "44100", "-ac", "1", "-b:a", "64k", str(tmp))
    elif kind == "sfx":
        with tempfile.TemporaryDirectory() as td:
            wav = Path(td) / "trimmed.wav"
            _ff("-i", str(src), "-af", TRIM, "-ar", "44100", "-ac", "1", str(wav))
            gain = -4.0 - peak_db(wav)
            _ff("-i", str(wav), "-af", f"volume={gain:.2f}dB", "-ar", "44100", "-ac", "1", "-b:a", "96k", str(tmp))
    else:
        raise ValueError(f"unknown kind {kind!r}")
    os.replace(tmp, out)
    return out
