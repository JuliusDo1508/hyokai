"""Where every generated file came from: one JSON entry per file, keyed by its path from the repo root.

Generators call record() only after the file is fully written, so a crash never leaves an entry
for a file that does not exist. tools/check_ship.py uses this as an allow-list.
"""
from __future__ import annotations

import contextlib
import datetime as _dt
import json
import os
import time
from pathlib import Path
from typing import Sequence

from .hashing import blob_sha

REPO = Path(__file__).resolve().parents[2]


def _file(root: Path) -> Path:
    return root / "tools" / "provenance.json"


STALE_S = 120  # a lock older than this was left by a crashed writer


@contextlib.contextmanager
def _locked(root: Path):
    """Serialise writers across processes: the audio, texture and model tools often run at once."""
    lock = _file(root).with_suffix(".json.lock")
    lock.parent.mkdir(parents=True, exist_ok=True)
    while True:
        try:
            fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            break
        except (FileExistsError, PermissionError):  # Windows says PermissionError while the holder deletes it
            try:
                if time.time() - lock.stat().st_mtime > STALE_S:
                    lock.unlink()
                    continue
            except (FileNotFoundError, PermissionError):
                pass
            time.sleep(0.05)
    try:
        yield
    finally:
        os.close(fd)
        lock.unlink()


def load(root: Path = REPO) -> dict[str, dict]:
    f = _file(root)
    return json.loads(f.read_text(encoding="utf8")) if f.exists() else {}


def key(path: Path, root: Path = REPO) -> str:
    return Path(path).resolve().relative_to(root.resolve()).as_posix()


def ref_label(path: Path, root: Path = REPO) -> str:
    """How a reference image is named in the public provenance: repo-relative, or just its file name."""
    try:
        return key(path, root)
    except ValueError:
        return Path(path).name


def record(
    path: Path,
    *,
    source: str,
    model: str | None = None,
    prompt: str | None = None,
    refs: Sequence[str] = (),
    cost_usd: float | None = None,
    credits: int | None = None,
    notes: str | None = None,
    root: Path = REPO,
) -> dict:
    """Add or replace the entry for `path` with its current blob SHA and how it was made."""
    entry = {
        "sha": blob_sha(Path(path).read_bytes()),
        "source": source,
        "model": model,
        "prompt": prompt,
        "refs": [str(r) for r in refs],
        "cost_usd": cost_usd,
        "credits": credits,
        "notes": notes,
        "created": _dt.date.today().isoformat(),
    }
    entry = {k: v for k, v in entry.items() if v not in (None, [])}
    with _locked(root):
        data = load(root)
        data[key(path, root)] = entry
        f = _file(root)
        tmp = f.with_suffix(f".json.{os.getpid()}.tmp")
        tmp.write_text(json.dumps(data, indent=1, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf8", newline="\n")
        tmp.replace(f)
    return entry
