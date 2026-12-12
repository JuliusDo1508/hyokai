import subprocess
import tempfile
import unittest
from pathlib import Path

from tools.gen.audio_post import loudness, normalize, peak_db


def ffprobe(path: Path, field: str) -> str:
    return subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", f"stream={field}", "-of", "default=nw=1:nk=1", str(path)],
                          capture_output=True, text=True, check=True).stdout.strip()


def duration(path: Path) -> float:
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(path)],
                                capture_output=True, text=True, check=True).stdout)


class AudioPostTest(unittest.TestCase):
    """Real ffmpeg, in a folder whose name has a space (the project path does too)."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name) / "with space"
        self.dir.mkdir()
        # 0.5 s of silence, then 4 s of a 440 Hz tone at about -30 dBFS: quiet, untrimmed, stereo
        self.src = self.dir / "raw tone.mp3"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo:d=0.5",
                        "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100:duration=4",
                        "-filter_complex", "[1]volume=-27dB,aformat=channel_layouts=stereo[t];[0][t]concat=n=2:v=0:a=1",
                        "-b:a", "192k", str(self.src)], check=True)

    def tearDown(self):
        self.tmp.cleanup()

    def test_music_is_loudness_normalised_stereo_128k(self):
        out = normalize(self.src, self.dir / "music out.mp3", "music")
        self.assertAlmostEqual(loudness(out), -17.0, delta=1.0)
        self.assertEqual(ffprobe(out, "channels"), "2")
        self.assertEqual(ffprobe(out, "sample_rate"), "44100")
        self.assertAlmostEqual(int(ffprobe(out, "bit_rate")) / 1000, 128, delta=2)

    def test_voice_is_mono_at_minus_16(self):
        out = normalize(self.src, self.dir / "voice out.mp3", "voice")
        self.assertAlmostEqual(loudness(out), -16.0, delta=1.0)
        self.assertEqual(ffprobe(out, "channels"), "1")

    def test_sfx_peaks_at_minus_4_and_is_trimmed(self):
        out = normalize(self.src, self.dir / "sfx out.mp3", "sfx")
        self.assertAlmostEqual(peak_db(out), -4.0, delta=0.5)
        self.assertEqual(ffprobe(out, "channels"), "1")
        self.assertLess(duration(out), duration(self.src) - 0.3)


if __name__ == "__main__":
    unittest.main()
