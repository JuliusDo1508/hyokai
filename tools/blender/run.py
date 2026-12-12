"""Run a Blender script headless: python -m tools.blender.run <script.py> [script args...]

Arguments go to Blender as a list (never a shell string), so paths with spaces work.
Set BLENDER to override the executable (default D:/blender.exe, Blender 5.2.2 LTS).
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path
from typing import Sequence

BLENDER = os.environ.get("BLENDER", "D:/blender.exe")


def blender_cmd(script: Path, args: Sequence[object] = ()) -> list[str]:
    # --python-exit-code must come before --python, or a script that raises still exits 0
    return [BLENDER, "-b", "--factory-startup", "--python-exit-code", "1", "--python", str(script), "--", *(str(a) for a in args)]


def run(script: Path, args: Sequence[object] = ()) -> int:
    return subprocess.run(blender_cmd(script, args)).returncode


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    sys.exit(run(Path(sys.argv[1]), sys.argv[2:]))
