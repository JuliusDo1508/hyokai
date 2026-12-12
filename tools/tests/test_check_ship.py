import tempfile
import unittest
from pathlib import Path

from tools.check_ship import check
from tools.lib import provenance
from tools.lib.hashing import blob_sha


class CheckShipTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "tools").mkdir()
        (self.root / "public").mkdir()
        (self.root / "src").mkdir()
        (self.root / "public" / ".gitkeep").write_bytes(b"")
        (self.root / "tools" / "original-names.txt").write_text("# names\nHOLLOWCORE\nHollowcore\nRin\n", encoding="utf8")
        (self.root / "tools" / "original-blobs.txt").write_text("0" * 40 + " public/x.webp\n", encoding="utf8")

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, rel: str, data: bytes) -> Path:
        p = self.root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        return p

    def test_missing_names_list_fails_closed(self):
        (self.root / "tools" / "original-names.txt").unlink()
        self.write("src/a.ts", b"const who = 'Rin';\n")
        problems = check(self.root)
        self.assertTrue(any("original-names.txt" in p for p in problems), problems)

    def test_empty_blob_list_fails_closed(self):
        (self.root / "tools" / "original-blobs.txt").write_text("# nothing\n", encoding="utf8")
        problems = check(self.root)
        self.assertTrue(any("original-blobs.txt" in p for p in problems), problems)

    def test_names_list_with_byte_order_mark(self):
        (self.root / "tools" / "original-names.txt").write_text("HOLLOWCORE\nRin\n", encoding="utf-8-sig")
        self.write("src/a.ts", b"title = 'HOLLOWCORE';\n")
        self.assertTrue(any("HOLLOWCORE" in p for p in check(self.root)))

    def interface(self, rel: str, data: bytes, listed_at: str) -> None:
        """An original layout table our tool rebuilds byte for byte, listed as an interface."""
        p = self.write(rel, data)
        provenance.record(p, source="test", root=self.root)
        sha = blob_sha(data)
        with open(self.root / "tools" / "original-blobs.txt", "a", encoding="utf8") as f:
            f.write(f"{sha} {listed_at}\n")
        (self.root / "tools" / "interface-blobs.txt").write_text(f"{sha} {listed_at} frame index table the HUD code reads\n", encoding="utf8")

    def test_listed_interface_table_may_match_an_original(self):
        self.interface("public/assets/atlas/faces.json", b'{"cell": 256}', "public/assets/atlas/faces.json")
        self.assertEqual(check(self.root), [])

    def test_interface_listing_does_not_cover_another_path(self):
        self.interface("public/assets/atlas/other.json", b'{"cell": 256}', "public/assets/atlas/faces.json")
        self.assertTrue(any("original Hollowcore file" in p for p in check(self.root)))

    def test_listed_interface_still_needs_provenance(self):
        self.interface("public/assets/atlas/faces.json", b'{"cell": 256}', "public/assets/atlas/faces.json")
        (self.root / "tools" / "provenance.json").write_text("{}\n", encoding="utf8")
        self.assertTrue(any("not in provenance" in p for p in check(self.root)))

    def test_clean_tree_passes(self):
        p = self.write("public/a.webp", b"ours")
        provenance.record(p, source="test", root=self.root)
        self.assertEqual(check(self.root), [])

    def test_check_ship_flags_unlisted_file(self):
        self.write("public/a.webp", b"ours")
        problems = check(self.root)
        self.assertEqual(len(problems), 1)
        self.assertIn("public/a.webp", problems[0])
        self.assertIn("not in provenance", problems[0])

    def test_check_ship_flags_sha_mismatch(self):
        p = self.write("public/a.webp", b"ours")
        provenance.record(p, source="test", root=self.root)
        p.write_bytes(b"edited later")
        problems = check(self.root)
        self.assertTrue(any("changed since recorded" in x for x in problems), problems)

    def test_check_ship_flags_original_blob(self):
        p = self.write("public/a.webp", b"theirs")
        provenance.record(p, source="test", root=self.root)
        (self.root / "tools" / "original-blobs.txt").write_text(f"{blob_sha(b'theirs')} public/x.webp\n", encoding="utf8")
        problems = check(self.root)
        self.assertTrue(any("original Hollowcore file" in x for x in problems), problems)

    def test_check_ship_flags_original_name(self):
        self.write("src/x.ts", b"const t = 'Rin';\n")
        problems = check(self.root)
        self.assertEqual(len(problems), 1)
        self.assertIn("src/x.ts:1", problems[0])
        self.assertIn("Rin", problems[0])

    def test_check_ship_ignores_lowercase_ids(self):
        self.write("src/x.ts", b"if (kind === 'rin') {}\nconst Ring = 1;\n")
        self.assertEqual(check(self.root), [])

    def test_check_ship_allows_credit_line(self):
        self.write("README.md", b"Built on Hollowcore (github.com/kevintngo/hollowcore).\n")
        self.assertEqual(check(self.root), [])

    def test_names_in_index_html_are_flagged(self):
        self.write("index.html", b"<title>HOLLOWCORE</title>\n")
        problems = check(self.root)
        self.assertTrue(any("index.html:1" in x for x in problems), problems)


if __name__ == "__main__":
    unittest.main()
