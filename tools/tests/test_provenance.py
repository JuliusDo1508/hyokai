import json
import tempfile
import unittest
from pathlib import Path

from tools.lib.hashing import blob_sha
from tools.lib import provenance


class BlobShaTest(unittest.TestCase):
    def test_blob_sha_matches_git(self):
        # `printf 'hello\n' | git hash-object --stdin`
        self.assertEqual(blob_sha(b"hello\n"), "ce013625030ba8dba906f756967f9e9ca394464a")


class RecordTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "tools").mkdir()
        (self.root / "public" / "assets").mkdir(parents=True)

    def tearDown(self):
        self.tmp.cleanup()

    def test_record_upserts_and_hashes(self):
        f = self.root / "public" / "assets" / "a.webp"
        f.write_bytes(b"first")
        provenance.record(f, source="test", prompt="one", root=self.root)
        f.write_bytes(b"second")
        provenance.record(f, source="test", prompt="two", root=self.root)
        data = provenance.load(root=self.root)
        self.assertEqual(list(data), ["public/assets/a.webp"])
        entry = data["public/assets/a.webp"]
        self.assertEqual(entry["sha"], blob_sha(b"second"))
        self.assertEqual(entry["prompt"], "two")
        self.assertEqual(entry["source"], "test")

    def test_record_outside_public_is_keyed_from_repo_root(self):
        f = self.root / "art" / "concept" / "hero.png"
        f.parent.mkdir(parents=True)
        f.write_bytes(b"png")
        provenance.record(f, source="test", root=self.root)
        self.assertIn("art/concept/hero.png", provenance.load(root=self.root))

    def test_file_is_stable_json(self):
        f = self.root / "public" / "b.mp3"
        f.write_bytes(b"x")
        provenance.record(f, source="test", refs=["r1"], cost_usd=0.04, root=self.root)
        text = (self.root / "tools" / "provenance.json").read_text(encoding="utf8")
        self.assertEqual(json.loads(text)["public/b.mp3"]["refs"], ["r1"])
        self.assertTrue(text.endswith("\n"))


if __name__ == "__main__":
    unittest.main()


def _record_many(root: str, tag: str, n: int) -> None:
    from pathlib import Path as _P
    from tools.lib import provenance as _prov
    r = _P(root)
    for i in range(n):
        f = r / "public" / f"{tag}_{i}.bin"
        f.write_bytes(f"{tag}{i}".encode())
        _prov.record(f, source="test", root=r)


class ConcurrentRecordTest(unittest.TestCase):
    """Audio, texture and model tools run at the same time and all record into one file."""

    def test_parallel_writers_lose_no_entries(self):
        import multiprocessing as mp
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root / "tools").mkdir()
            (root / "public").mkdir()
            ps = [mp.Process(target=_record_many, args=(d, t, 15)) for t in "abcd"]
            for p in ps:
                p.start()
            for p in ps:
                p.join(60)
            self.assertTrue(all(p.exitcode == 0 for p in ps), [p.exitcode for p in ps])
            data = provenance.load(root)
            self.assertEqual(len(data), 60, sorted(data)[:5])
