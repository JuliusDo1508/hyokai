"""Measured checks for a voice line: how fast it is spoken, how long it pauses, how high the voice sits.

Gemini judges what a take sounds like; these numbers catch what it misses. The first voices passed Gemini
while speaking at half of Hollowcore's pace. Each speaker's pitch range keeps the deep older operator apart from KAI, a young man.
"""
from __future__ import annotations

import math
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path

import numpy as np

SR = 16000
HOP = 0.01  # seconds per loudness frame
QUIET_DB = 30  # a frame this far under the loudest one counts as silence
PACE_MIN = 2.2  # words per second, lines of 5+ words (Hollowcore's lines run 2.3-3.4)
SHORT_PACE_MIN = 1.5  # a 3-word reply has room to breathe
SHORT = 5
PAUSE_MAX = 0.8  # seconds of silence inside a line


@dataclass
class Speech:
    seconds: float  # first sound to last sound
    longest_pause: float
    f0: float  # median pitch in Hz, nan if nothing voiced


def _pcm(path: Path) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768


def _pitch(x: np.ndarray, loud: np.ndarray) -> float:
    """Median of per-window autocorrelation pitch over the loud windows, 70-350 Hz."""
    n, hop = int(0.04 * SR), int(HOP * SR)
    lo, hi = SR // 350, SR // 70
    win = np.hanning(n)
    found = []
    for i in range(0, len(x) - n, hop):
        if not loud[min(i // hop, len(loud) - 1)]:
            continue
        f = x[i:i + n] * win
        ac = np.correlate(f, f, "full")[n - 1:]
        lag = lo + int(np.argmax(ac[lo:hi]))
        if ac[0] > 0 and ac[lag] > 0.45 * ac[0]:
            found.append(SR / lag)
    return float(np.median(found)) if found else math.nan


def measure(path: Path) -> Speech:
    x = _pcm(Path(path))
    hop = int(HOP * SR)
    frames = len(x) // hop
    if frames == 0:
        return Speech(0.0, 0.0, math.nan)
    rms = np.sqrt(np.mean(x[:frames * hop].reshape(frames, hop) ** 2, axis=1)) + 1e-9
    db = 20 * np.log10(rms)
    loud = db > db.max() - QUIET_DB
    on = np.flatnonzero(loud)
    if not len(on):
        return Speech(0.0, 0.0, math.nan)
    first, last = on[0], on[-1]
    longest = run = 0
    for v in loud[first:last + 1]:
        run = 0 if v else run + 1
        longest = max(longest, run)
    return Speech(seconds=(last - first + 1) * HOP, longest_pause=longest * HOP, f0=_pitch(x, loud))


def words(text: str) -> int:
    return len(re.findall(r"[A-Za-z0-9]+(?:'[A-Za-z]+)?", text))


def rate(m: Speech, text: str) -> float:
    return words(text) / m.seconds if m.seconds else 0.0


def issues(m: Speech, text: str, *, f0_range: tuple[float, float], pace_min: float | None = None) -> list[str]:
    """pace_min overrides the floor for a line meant to be slow, like a call into silence."""
    n = words(text)
    out = []
    pace = rate(m, text)
    floor = pace_min if pace_min is not None else PACE_MIN if n >= SHORT else SHORT_PACE_MIN
    if pace < floor:
        out.append(f"slow: {pace:.1f} words/s (want at least {floor})")
    if m.longest_pause > PAUSE_MAX:
        out.append(f"long pause: {m.longest_pause:.1f} s (want at most {PAUSE_MAX})")
    lo, hi = f0_range
    if not lo <= m.f0 <= hi:
        out.append(f"pitch {m.f0:.0f} Hz is outside this speaker's {lo:.0f}-{hi:.0f} Hz")
    return out
