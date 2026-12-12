import tempfile
import unittest
import wave
from pathlib import Path

import numpy as np

from tools.gen import speech_check as sc

SR = 16000


def _wav(path: Path, parts: list[tuple[str, float, float]]) -> Path:
    """parts: ("tone", seconds, hz) or ("gap", seconds, 0). A sawtooth stands in for a voice: rich harmonics, clear pitch."""
    chunks = []
    for kind, secs, hz in parts:
        t = np.arange(int(secs * SR)) / SR
        chunks.append(0.3 * (2 * ((t * hz) % 1) - 1) if kind == "tone" else np.zeros_like(t))
    pcm = (np.concatenate(chunks) * 32767).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    return path


class Measure(unittest.TestCase):
    def test_trims_the_ends_and_finds_the_pitch_and_the_longest_pause(self):
        with tempfile.TemporaryDirectory() as d:
            p = _wav(Path(d) / "a.wav", [("gap", 0.4, 0), ("tone", 0.5, 120), ("gap", 0.2, 0), ("tone", 0.5, 120),
                                         ("gap", 1.0, 0), ("tone", 0.5, 120), ("gap", 0.6, 0)])
            m = sc.measure(p)
        self.assertAlmostEqual(m.seconds, 2.7, delta=0.08)  # 0.5+0.2+0.5+1.0+0.5, lead and tail cut
        self.assertAlmostEqual(m.longest_pause, 1.0, delta=0.08)
        self.assertAlmostEqual(m.f0, 120, delta=8)

    def test_a_higher_voice_reads_higher(self):
        with tempfile.TemporaryDirectory() as d:
            m = sc.measure(_wav(Path(d) / "b.wav", [("tone", 1.0, 230)]))
        self.assertAlmostEqual(m.f0, 230, delta=12)
        self.assertAlmostEqual(m.longest_pause, 0.0, delta=0.01)


class Words(unittest.TestCase):
    def test_counts_spoken_words_not_punctuation(self):
        self.assertEqual(sc.words("Kites. Manta drones. Don't stand still."), 6)
        self.assertEqual(sc.words("You're on B1."), 3)


class Issues(unittest.TestCase):
    MALE = (80, 165)

    def test_a_good_take_has_none(self):
        m = sc.Speech(seconds=3.0, longest_pause=0.3, f0=120)
        self.assertEqual(sc.issues(m, "one two three four five six seven eight", f0_range=self.MALE), [])

    def test_slow_speech_is_flagged_with_the_numbers(self):
        m = sc.Speech(seconds=6.0, longest_pause=0.3, f0=120)
        got = sc.issues(m, "one two three four five six seven eight", f0_range=self.MALE)
        self.assertEqual(len(got), 1)
        self.assertIn("slow", got[0])
        self.assertIn("1.3", got[0])

    def test_short_lines_get_a_lower_pace_floor(self):
        m = sc.Speech(seconds=1.6, longest_pause=0.3, f0=230)
        self.assertEqual(sc.issues(m, "Copy. Diving in.", f0_range=(165, 320)), [])

    def test_a_line_can_set_its_own_pace_floor(self):
        m = sc.Speech(seconds=2.5, longest_pause=0.6, f0=130)
        self.assertEqual(sc.issues(m, "Kai? Kai, respond.", f0_range=self.MALE, pace_min=1.0), [])

    def test_a_long_pause_is_flagged(self):
        m = sc.Speech(seconds=3.0, longest_pause=1.1, f0=120)
        got = sc.issues(m, "one two three four five six seven eight", f0_range=self.MALE)
        self.assertEqual(len(got), 1)
        self.assertIn("pause", got[0])

    def test_pitch_outside_the_speakers_range_is_flagged(self):
        m = sc.Speech(seconds=3.0, longest_pause=0.3, f0=230)
        got = sc.issues(m, "one two three four five six seven eight", f0_range=self.MALE)
        self.assertEqual(len(got), 1)
        self.assertIn("pitch", got[0])


if __name__ == "__main__":
    unittest.main()
