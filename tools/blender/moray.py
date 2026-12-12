"""Moray: an electric moray eel that swims low over the floor. Ink-violet hide with sulphur-yellow
spots, a glowing yellow dorsal stripe (the charge it shares with its partner), a gaping jaw and coral eyes.

Rig (pose code: src/game/pose_foes2.ts): seg_0 (head) > jaw, seg_0 > seg_1 > ... > seg_5 > fin.
Game axes, facing +Z, centred on y=0 (the game floats it). Script written by a Claude worker.
"""
import argparse
import math
import random
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = "moray"
HIDE, HIDE_DK, BELLY = H("5b4577"), H("3a2d4d"), H("9a88a8")
SPOT, VOLT, TOOTH, CORAL = H("e8c642"), H("fff0a0"), H("efe8dc"), H("ff4a3d")
SEG = 0.3
RADII = [0.15, 0.15, 0.135, 0.115, 0.09, 0.065]


def spots(p, r, seed, n=5):
    rng = random.Random(seed)
    for _ in range(n):
        a = rng.uniform(-2.2, 2.2)
        z = rng.uniform(-SEG * 0.8, 0.0)
        x, y = math.sin(a) * r * 0.97, math.cos(a) * r * 0.9
        p.sphere(r * rng.uniform(0.24, 0.34), (x, y, z), SPOT, squash=(1, 1, 1.3), segs=8, rings=5)


def head(root):
    p = Part(K, "seg_0", root, (0, 0, 0.75))
    p.sphere(1, (0, 0.01, 0.02), HIDE, squash=(0.15, 0.15, 0.26), segs=16, rings=10)
    p.sphere(1, (0, -0.05, 0.08), BELLY, squash=(0.11, 0.07, 0.2), segs=12, rings=6)
    p.sphere(1, (0, 0.06, -0.05), HIDE_DK, squash=(0.09, 0.08, 0.2), segs=12, rings=6)
    for s in (-1, 1):
        p.sphere(0.042, (s * 0.1, 0.06, 0.12), HIDE_DK, "metal", segs=10, rings=6)
        p.sphere(0.03, (s * 0.115, 0.065, 0.135), CORAL, "glow", segs=10, rings=6)
        # upper fangs
        for k in range(3):
            p.cyl(0.012, 0.05, (s * (0.035 + k * 0.025), -0.03, 0.22 - k * 0.04), TOOTH, "gloss", r2=0.002, rot=(180, 0, 0), segs=5)
    p.cyl(0.02, 0.08, (0, 0.14, -0.08), VOLT, "glow", r2=0.006, rot=(-30, 0, 0), segs=6)
    spots(p, 0.14, 1, 4)
    o = p.done()
    jaw = Part(K, "jaw", o, (0, -0.05, -0.04))
    jaw.sphere(1, (0, -0.02, 0.12), HIDE_DK, squash=(0.1, 0.045, 0.17), segs=12, rings=6)
    jaw.sphere(1, (0, -0.05, 0.1), BELLY, squash=(0.08, 0.025, 0.13), segs=10, rings=5)
    for s in (-1, 1):
        for k in range(3):
            jaw.cyl(0.011, 0.045, (s * (0.03 + k * 0.022), 0.02, 0.22 - k * 0.04), TOOTH, "gloss", r2=0.002, segs=5)
    jaw.done()
    return o


def body(seg0):
    parent = seg0
    for i in range(1, 6):
        r = RADII[i]
        p = Part(K, f"seg_{i}", parent, (0, 0, -SEG if i > 1 else -0.22))
        p.sphere(1, (0, 0, -SEG / 2), HIDE, squash=(r, r * 0.95, SEG * 0.86), segs=14, rings=8)
        p.sphere(1, (0, -r * 0.45, -SEG / 2), BELLY, squash=(r * 0.7, r * 0.45, SEG * 0.6), segs=10, rings=5)
        # the charged stripe down its back
        p.box((0.045, 0.04, SEG * 1.0), (0, r * 0.98, -SEG / 2), VOLT, "glow")
        spots(p, r, 10 + i)
        parent = p.done()
    fin = Part(K, "fin", parent, (0, 0, -SEG))
    fin.box((0.02, 0.24, 0.2), (0, 0, -0.08), HIDE_DK, rot=(10, 0, 0))
    fin.box((0.024, 0.05, 0.18), (0, 0.11, -0.06), VOLT, "glow", rot=(10, 0, 0))
    fin.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    seg0 = head(root)
    body(seg0)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/moray.glb"))
    args = ap.parse_args(argv)
    kit.export_glb(build(), Path(args.out))
    print("EXPORTED", args.out)
