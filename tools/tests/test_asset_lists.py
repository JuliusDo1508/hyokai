"""The build refuses any original asset that is neither replaced nor dropped (vite.config.ts shipCheck).
These tests keep the dropped list honest: nothing the game still loads may be dropped."""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _lines(name: str) -> list[str]:
    f = ROOT / "tools" / name
    if not f.exists():
        return []
    return [l.strip() for l in f.read_text(encoding="utf8").splitlines() if l.strip() and not l.strip().startswith("#")]


def dropped(path: str) -> bool:
    return any(path.startswith(d[:-1]) if d.endswith("*") else path == d for d in _lines("dropped-assets.txt"))


def _src_text() -> str:
    return "\n".join(p.read_text(encoding="utf8") for p in (ROOT / "src").rglob("*.ts"))


class AssetListTest(unittest.TestCase):
    def test_sounds_json_files_not_dropped(self):
        sfx = json.loads((ROOT / "src/data/sounds.json").read_text(encoding="utf8"))["sfx"]
        bad = [f"assets/audio/sfx/{k}_{i}.mp3" for k, v in sfx.items() for i in range(1, v["n"] + 1)
               if dropped(f"assets/audio/sfx/{k}_{i}.mp3")]
        self.assertEqual(bad, [])

    def test_dropped_assets_not_loaded(self):
        src = _src_text()
        for name in ("topdown.json", "topdown_", "view.json", "view_hornet"):
            self.assertNotIn(name, src, f"src/ still loads {name}")
        pages = json.loads((ROOT / "public/assets/atlas/world.json").read_text(encoding="utf8"))["pages"]
        for p in pages:
            self.assertFalse(dropped(f"assets/atlas/{p['file']}.webp"), p["file"])

    def test_unused_originals_are_dropped(self):
        """First-person atlases, the top-down atlas and sfx variants above each key's n are retired."""
        sfx = json.loads((ROOT / "src/data/sounds.json").read_text(encoding="utf8"))["sfx"]
        for path in _lines("asset-manifest.txt"):
            m = re.fullmatch(r"assets/audio/sfx/(.+)_(\d+)\.mp3", path)
            extra = m and (m.group(1) not in sfx or int(m.group(2)) > sfx[m.group(1)]["n"])
            retired = re.match(r"assets/atlas/(view|topdown|world_([1-9]|1[0-2])[@.])", path)
            if extra or retired:
                self.assertTrue(dropped(path), f"{path} is unused but not in dropped-assets.txt")


if __name__ == "__main__":
    unittest.main()
