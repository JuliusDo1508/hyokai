"""Go-public gate. Passes only when nothing of Hollowcore's art, audio or names is left to ship.

1. Every file in public/ is in tools/provenance.json with a matching SHA (an allow-list).
2. No file in public/ is byte-identical to a file in Hollowcore's repo (tools/original-blobs.txt),
   except layout tables listed with a reason in tools/interface-blobs.txt (exact sha and path).
3. src/, index.html and README.md use none of the names in tools/original-names.txt
   (case-sensitive whole words; lines crediting kevintngo/hollowcore are allowed).

Usage: python -m tools.check_ship   (exit code 1 when there are problems)
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

from tools.lib import provenance
from tools.lib.hashing import blob_sha

CREDIT = "kevintngo/hollowcore"
SKIP = {".gitkeep"}


def _lines(p: Path) -> list[str]:
    if not p.exists():
        return []
    # utf-8-sig: a list saved by Windows PowerShell starts with a byte-order mark
    return [l.strip() for l in p.read_text(encoding="utf-8-sig").splitlines() if l.strip() and not l.strip().startswith("#")]


def _text_files(root: Path) -> list[Path]:
    files = [p for ext in ("ts", "css", "json") for p in (root / "src").rglob(f"*.{ext}")]
    files += [root / n for n in ("index.html", "README.md") if (root / n).exists()]
    return sorted(files)


def check(root: Path) -> list[str]:
    problems: list[str] = []
    prov = provenance.load(root)
    originals = {l.split()[0] for l in _lines(root / "tools" / "original-blobs.txt")}
    # Layout tables the game code reads (frame indices), which our tools rebuild byte for byte:
    # "<sha> <path> <reason>". Exact sha and path only, and the file still needs provenance.
    interfaces = {tuple(l.split()[:2]) for l in _lines(root / "tools" / "interface-blobs.txt")}
    names =_lines(root / "tools" / "original-names.txt")
    # Fail closed: a missing or empty list would silently switch its check off
    for lst, entries in (("tools/original-blobs.txt", originals), ("tools/original-names.txt", names)):
        if not entries:
            problems.append(f"{lst}: missing or empty, so its check cannot run")

    for f in sorted((root / "public").rglob("*")):
        if not f.is_file() or f.name in SKIP:
            continue
        k = f.relative_to(root).as_posix()
        sha = blob_sha(f.read_bytes())
        if sha in originals and (sha, k) not in interfaces:
            problems.append(f"{k}: original Hollowcore file")
        elif k not in prov:
            problems.append(f"{k}: not in provenance")
        elif prov[k].get("sha") != sha:
            problems.append(f"{k}: changed since recorded in provenance")

    patterns = [(n, re.compile(r"(?<![A-Za-z0-9_])" + re.escape(n) + r"(?![A-Za-z0-9_])")) for n in names]
    for f in _text_files(root):
        rel = f.relative_to(root).as_posix()
        for i, line in enumerate(f.read_text(encoding="utf8", errors="replace").splitlines(), 1):
            if CREDIT in line:
                continue
            for n, rx in patterns:
                if rx.search(line):
                    problems.append(f"{rel}:{i}: original name '{n}'")
    return problems


def main() -> int:
    problems = check(provenance.REPO)
    for p in problems[:200]:
        print(p)
    if len(problems) > 200:
        print(f"... and {len(problems) - 200} more")
    print(f"{len(problems)} problem(s)" if problems else "ship check: clean")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
