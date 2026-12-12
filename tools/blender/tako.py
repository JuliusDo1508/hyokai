"""Tako: an octopus grappler. A plum mantle freckled with pale spots and a frost cap, big coral eyes
with slit pupils, and eight arms with pale suckers that curl and reach.

Rig (pose code: src/game/pose_foes2.ts): mantle > eye_L/R, mantle > arm_0..arm_7 > tip_0..tip_7.
arm_0 points forward (+Z); the rest go round. Game axes, facing +Z, arm tips on y=0.
Script written by a Claude worker.
"""
import argparse
import math
import random
import sys
from pathlib import Path

from mathutils import Vector

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = "tako"
SKIN, SKIN_DK, PALE = H("8e3a6e"), H("5a2248"), H("f0c7d6")
ICE, EYE, PUPIL, CORAL = H("eef3f5"), H("ffe2c4"), H("1a1014"), H("ff4a3d")
MANTLE_Y = 0.62
ARM_Y = -0.26
UPPER, LOWER = 0.42, 0.42


def rot_to(v):
    return tuple(math.degrees(a) for a in Vector(v).to_track_quat("Y", "Z").to_euler())


def rod(p, a, b, r, col, code="matte", r2=None, segs=10):
    a, b = Vector(a), Vector(b)
    p.cyl(r, (b - a).length, (a + b) / 2, col, code, r2=r2, rot=rot_to(b - a), segs=segs)


def mantle(root):
    p = Part(K, "mantle", root, (0, MANTLE_Y, 0))
    # the bulb leans back over the arms, as an octopus does
    p.sphere(1, (0, 0.2, -0.12), SKIN, squash=(0.36, 0.42, 0.4), segs=18, rings=12)
    p.sphere(1, (0, -0.1, 0.0), SKIN_DK, squash=(0.33, 0.2, 0.33), segs=16, rings=8)
    p.sphere(1, (0, 0.5, -0.2), ICE, squash=(0.16, 0.06, 0.14), segs=10, rings=6)
    rng = random.Random(4)
    for _ in range(16):
        a = rng.uniform(-math.pi, math.pi)
        e = rng.uniform(-0.2, 0.9)
        n = Vector((math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)))
        at = Vector((0, 0.2, -0.12)) + Vector((n.x * 0.36, n.y * 0.42, n.z * 0.4))
        p.sphere(rng.uniform(0.025, 0.045), at, PALE, squash=(1, 0.5, 1), segs=8, rings=5)
    # siphon on the side
    rod(p, (0.22, -0.02, 0.05), (0.33, -0.06, 0.12), 0.05, SKIN_DK, r2=0.035)
    return p.done()


def eyes(m):
    for sd, s in (("L", 1), ("R", -1)):
        p = Part(K, f"eye_{sd}", m, (s * 0.2, 0.06, 0.24))
        p.sphere(0.11, (0, 0, 0), SKIN, segs=12, rings=8)
        p.sphere(0.085, (s * 0.01, 0.01, 0.05), EYE, "gloss", segs=12, rings=8)
        p.sphere(0.058, (s * 0.015, 0.012, 0.112), CORAL, "glow", squash=(1, 1, 0.6), segs=10, rings=6)
        p.box((0.07, 0.02, 0.02), (s * 0.015, 0.012, 0.148), PUPIL)
        p.done()


def arms(m):
    for i in range(8):
        a = i / 8 * math.tau
        d = Vector((math.sin(a), 0, math.cos(a)))
        arm = Part(K, f"arm_{i}", m, tuple(d * 0.22 + Vector((0, ARM_Y, 0))))
        knee = d * UPPER + Vector((0, -0.14, 0))
        rod(arm, (0, 0, 0), knee, 0.085, SKIN, r2=0.065)
        for k in range(3):
            at = d * (UPPER * (0.3 + k * 0.25)) + Vector((0, -0.08 - k * 0.04, 0))
            arm.sphere(0.03, at + Vector((0, -0.05, 0)), PALE, "gloss", squash=(1, 0.5, 1), segs=8, rings=4)
        armo = arm.done()
        tip = Part(K, f"tip_{i}", armo, tuple(knee))
        end = d * LOWER + Vector((0, -(MANTLE_Y + ARM_Y - 0.14) + 0.02, 0))
        rod(tip, (0, 0, 0), end, 0.065, SKIN, r2=0.018)
        for k in range(3):
            at = end * (0.25 + k * 0.25)
            tip.sphere(0.022 - k * 0.004, at + Vector((0, -0.04, 0)), PALE, "gloss", squash=(1, 0.5, 1), segs=8, rings=4)
        tip.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    m = mantle(root)
    eyes(m)
    arms(m)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/tako.glb"))
    args = ap.parse_args(argv)
    kit.export_glb(build(), Path(args.out))
    print("EXPORTED", args.out)
