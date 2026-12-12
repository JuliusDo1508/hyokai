"""Run a list of generation jobs: python -m tools.gen.run tools/jobs/<file>.json [--force]

Each job is a few lines of JSON. "type" picks the generator, "out" is where the result goes (relative to
the repo root), everything else is passed to the generator. Jobs whose output already exists are skipped.
  {"type": "sfx",    "out": "public/assets/audio/sfx/hornet_1.mp3", "prompt": "...", "seconds": 0.8, "listen": "<intent>"}
  {"type": "music",  "out": "...", "prompt": "...", "ms": 30000, "listen": "<intent>"}
  {"type": "speech", "out": "...", "text": "...", "voice_id": "..."}
  {"type": "image",  "out": "art/concept/x.png", "prompt": "...", "refs": ["..."], "size": "2K"}
  {"type": "image",  "out": "public/assets/tex/market/02.webp", "prompt": "...", "texture": {"axes": "xy", "size": 1024}}
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from PIL import Image

from tools.gen import eleven, gemini_image, listen, speech_check
from tools.lib import provenance
from tools.tex.encode import save_webp_pair
from tools.tex.preview import tile_preview
from tools.tex.tileable import make_tileable

META = ("type", "out", "listen", "texture", "speaker", "pace_min")
VOICES = provenance.REPO / "tools" / "jobs" / "voices.json"  # speaker -> voice_id, gender, f0 range


def _path(p: str) -> Path:
    q = Path(p)
    return q if q.is_absolute() else provenance.REPO / q


def _key(out: Path) -> str:
    try:
        return provenance.key(out, provenance.REPO)
    except ValueError:
        return str(out)


def _image(job: dict, out: Path, kw: dict) -> None:
    kw["refs"] = [_path(r) for r in kw.get("refs", [])]
    tex = job.get("texture")
    if not tex:
        gemini_image.generate(out=out, **kw)
        return
    cache = provenance.REPO / "tools" / "_cache"
    res = gemini_image.generate(out=cache / f"{out.parent.name}_{out.stem}.png", record=False, **kw)
    with Image.open(res.path) as im:
        tiled = make_tileable(im, axes=tex.get("axes", "xy"))
    tile_preview(tiled.resize((512, 512))).save(cache / f"{out.parent.name}_{out.stem}_preview.png")
    save_webp_pair(tiled, out, size=tex.get("size", 1024), source="gemini-image", model=res.model,
                   prompt=res.prompt, refs=res.refs, cost_usd=res.cost_usd)


def _check(out: Path, intent: str) -> None:
    """Advisory listening: print what Gemini heard; never stop the batch over it."""
    try:
        v = listen.listen(out, intent)
    except Exception as e:
        print(f"  listen failed, check it later: {type(e).__name__}: {e}")
        return
    print(f"  heard [{v.model}]: {v.heard}\n  {'OK' if v.ok else 'RETAKE'}: {'; '.join(v.issues) or 'no issues'}")


def _check_speech(out: Path, job: dict) -> None:
    """A voice line is measured (pace, pauses, pitch) and then heard as its speaker. Advisory, like _check."""
    sp = json.loads(Path(VOICES).read_text(encoding="utf8"))[job["speaker"]]
    m = speech_check.measure(out)
    bad = speech_check.issues(m, job["text"], f0_range=tuple(sp["f0"]), pace_min=job.get("pace_min"))
    print(f"  measured: {speech_check.rate(m, job['text']):.1f} words/s, longest pause {m.longest_pause:.1f} s, {m.f0:.0f} Hz")
    try:
        v = listen.listen_speech(out, job["text"], gender=sp["gender"], brief=job.get("listen", ""))
    except Exception as e:
        print(f"  listen failed, check it later: {type(e).__name__}: {e}")
        v = None
    if v:
        print(f"  heard [{v.model}]: {v.heard}")
    problems = bad + (v.issues if v else [])
    print(f"  {'OK' if not problems and v and v.ok else 'RETAKE'}: {'; '.join(problems) or 'no issues'}")


def _listen(out: Path, job: dict) -> None:
    if job["type"] == "speech" and job.get("speaker"):
        _check_speech(out, job)
    elif job.get("listen"):
        _check(out, job["listen"])


def run_jobs(jobs_file: Path, force: bool = False, listen_only: bool = False) -> None:
    for job in json.loads(Path(jobs_file).read_text(encoding="utf8")):
        out = _path(job["out"])
        if listen_only:  # re-check what exists, make nothing
            if out.exists() and (job.get("listen") or job.get("speaker")) and job["type"] != "image":
                print(f"listen {job['out']}")
                _listen(out, job)
            continue
        if out.exists() and not force:
            note = ""
            if job.get("record", True) and _key(out) not in provenance.load(root=provenance.REPO):
                note = ", but has no provenance entry: record it, or re-run with --force"
            print(f"skip   {job['out']} (exists{note})")
            continue
        kw = {k: v for k, v in job.items() if k not in META}
        t = job["type"]
        if t == "image":
            _image(job, out, kw)
        elif t == "sfx":
            eleven.sfx(out=out, **kw)
        elif t == "music":
            eleven.music(out=out, **kw)
        elif t == "speech":
            eleven.speech(out=out, **kw)
        else:
            raise ValueError(f"unknown job type {t!r}")
        print(f"made   {job['out']}")
        if t != "image":
            _listen(out, job)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Run generation jobs")
    ap.add_argument("jobs", type=Path)
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--listen-only", action="store_true", help="only re-check existing outputs with Gemini")
    a = ap.parse_args()
    run_jobs(a.jobs, a.force, a.listen_only)
    sys.exit(0)
