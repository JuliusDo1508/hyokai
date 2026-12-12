import tempfile
import unittest
from pathlib import Path

from tools.gen import record_codex
from tools.lib import provenance


class RecordCodexTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "tools" / "_cache" / "prompts").mkdir(parents=True)
        (self.root / "art" / "concept").mkdir(parents=True)
        self.img = self.root / "art" / "concept" / "zone_x_v1.png"
        self.img.write_bytes(b"png")

    def tearDown(self):
        self.tmp.cleanup()

    def test_records_prompt_from_sidecar_file(self):
        (self.root / "tools" / "_cache" / "prompts" / "zone_x_v1.txt").write_text("a frozen hall\n", encoding="utf8")
        record_codex.record_images([self.img], refs=[self.root / "art" / "concept" / "hero_squidhat_v1.png"], root=self.root)
        e = provenance.load(root=self.root)["art/concept/zone_x_v1.png"]
        self.assertEqual(e["source"], "codex-image")
        self.assertEqual(e["prompt"], "a frozen hall")
        self.assertEqual(e["refs"], ["art/concept/hero_squidhat_v1.png"])
        self.assertEqual(e["cost_usd"], 0.0)

    def test_missing_prompt_file_records_nothing(self):
        with self.assertRaises(FileNotFoundError):
            record_codex.record_images([self.img], root=self.root)
        self.assertEqual(provenance.load(root=self.root), {})


if __name__ == "__main__":
    unittest.main()
