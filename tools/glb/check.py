"""Check a cast model against what src/render/cast.ts rig() and the pose code need.

- a node named exactly <kind>; every node under it named <kind>_<part>
- parts carry translation only (rig() copies only node.position into the bone)
- every mesh primitive has COLOR_0 as VEC4 (rig() reads it, and vertex alpha picks the material)
- all the parts the pose code moves by name exist (PARTS)
- feet on the floor: lowest point between -0.004 (shader discards below) and 0.02,
  except for kinds the game lifts into the air (flyers, the hovering boss, pickups)
- optional overall height within a tolerance

Usage: python -m tools.glb.check <file.glb> <kind> [--height H]
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Sequence

from tools.glb.parts import PARTS
from tools.glb.read import read_glb

FLOOR_MIN, FLOOR_MAX = -0.004, 0.02
# The game lifts these into the air itself, so their model space is not tied to the floor.
AIRBORNE = {"gnat", "kite", "spindle", "matriarch", "moray", "siren"}


def is_grounded(kind: str) -> bool:
    return kind not in AIRBORNE and not kind.startswith("pk_")


def _is_identity_rotation(q: Sequence[float]) -> bool:
    return abs(q[0]) < 1e-6 and abs(q[1]) < 1e-6 and abs(q[2]) < 1e-6 and abs(abs(q[3]) - 1) < 1e-6


def check_glb(
    path: Path,
    kind: str,
    *,
    height: float | None = None,
    tol: float = 0.1,
    parts: Sequence[str] | None = None,
    grounded: bool | None = None,
) -> list[str]:
    doc, _ = read_glb(path)
    nodes = doc.get("nodes", [])
    problems: list[str] = []
    root = next((i for i, n in enumerate(nodes) if n.get("name") == kind), None)
    if root is None:
        return [f"no node named '{kind}' (the game looks the model up by that name)"]

    prefix = kind + "_"
    present: set[str] = set()
    lo, hi = float("inf"), float("-inf")

    def walk(i: int, offset_y: float) -> None:
        nonlocal lo, hi
        n = nodes[i]
        name = n.get("name", f"#{i}")
        if i != root:
            if not name.startswith(prefix):
                problems.append(f"node '{name}' must be named {prefix}<part>")
            else:
                present.add(name[len(prefix):])
            if "matrix" in n:
                problems.append(f"{name}: has a matrix; apply rotation and scale, keep translation only")
            if "rotation" in n and not _is_identity_rotation(n["rotation"]):
                problems.append(f"{name}: has a rotation; apply it in Blender (only translation survives rig())")
            if "scale" in n and any(abs(s - 1) > 1e-6 for s in n["scale"]):
                problems.append(f"{name}: has a scale {n['scale']}; apply it in Blender")
            offset_y += n.get("translation", [0, 0, 0])[1]
        if "mesh" in n:
            for p, prim in enumerate(doc["meshes"][n["mesh"]].get("primitives", [])):
                attrs = prim.get("attributes", {})
                if "COLOR_0" not in attrs:
                    problems.append(f"{name}: primitive {p} has no COLOR_0 (the game will fail to boot)")
                elif doc["accessors"][attrs["COLOR_0"]].get("type") != "VEC4":
                    problems.append(f"{name}: COLOR_0 is {doc['accessors'][attrs['COLOR_0']].get('type')}, needs VEC4 (alpha = material code)")
                acc = doc["accessors"][attrs["POSITION"]] if "POSITION" in attrs else None
                if acc and "min" in acc and "max" in acc:
                    lo = min(lo, acc["min"][1] + offset_y)
                    hi = max(hi, acc["max"][1] + offset_y)
        for c in n.get("children", []):
            walk(c, offset_y)

    walk(root, 0.0)

    required = PARTS.get(kind, ()) if parts is None else parts
    missing = [p for p in required if p not in present]
    if missing:
        problems.append(f"missing part(s) the pose code needs: {', '.join(missing)}")
    if grounded is None:
        grounded = is_grounded(kind)
    if lo != float("inf"):
        if not grounded:
            pass
        elif lo < FLOOR_MIN:
            problems.append(f"lowest point y={lo:.4f} is below the floor (min {FLOOR_MIN}); it gets cut off")
        elif lo > FLOOR_MAX:
            problems.append(f"lowest point y={lo:.4f}: the model floats above the floor (max {FLOOR_MAX})")
        if height is not None and abs(hi - height) > tol * height:
            problems.append(f"height {hi:.3f} is outside {height} ± {tol * 100:.0f}%")
    return problems


def main(argv: Sequence[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("file", type=Path)
    ap.add_argument("kind")
    ap.add_argument("--height", type=float)
    a = ap.parse_args(argv)
    problems = check_glb(a.file, a.kind, height=a.height)
    for p in problems:
        print(p)
    print(f"{len(problems)} problem(s)" if problems else f"{a.file.name}: ok")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
