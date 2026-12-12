"""Siren: a support foe that hangs back and sings shields onto its pack. An upright sea creature,
pearl-skinned with lavender scales, a long violet tail and a fluke, a frilled crest, coral eyes, a mane
of plum fin-hair, and a glowing pearl in each webbed hand (the song's source). No teal anywhere.

Rig (pose code: src/game/pose_foes2.ts): root > torso > head > hair, torso > arm_L/R > hand_L/R,
root > tail_0 > tail_1 > tail_2 > tail_3 > fin. Game axes, facing +Z, centred on y=0 (the game floats it).
Script written by a Claude worker.
"""
import argparse
import math
import sys
from pathlib import Path

from mathutils import Vector

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = "siren"
PEARL, SCALE, DEEP = H("f2d9e2"), H("b49ad8"), H("6a4a90")
HAIR, HAIR_DK, CORAL = H("b04a9a"), H("7a2f6e"), H("ff4a3d")
GOLD, ORB, DARK = H("e8c26a"), H("fff2e6"), H("2a1a30")
TAIL = [(0.15, 0.2), (0.125, 0.19), (0.1, 0.17), (0.075, 0.15)]
BACK = [0.0, 0.05, 0.09, 0.12]


def rot_to(v):
    return tuple(math.degrees(a) for a in Vector(v).to_track_quat("Y", "Z").to_euler())


def rod(p, a, b, r, col, code="matte", r2=None, segs=10):
    a, b = Vector(a), Vector(b)
    p.cyl(r, (b - a).length, (a + b) / 2, col, code, r2=r2, rot=rot_to(b - a), segs=segs)


def torso(root):
    p = Part(K, "torso", root, (0, 0.02, 0))
    p.sphere(1, (0, 0.2, 0), PEARL, squash=(0.16, 0.25, 0.12), segs=16, rings=10)
    # lavender scale bodice and a gold-edged shell collar
    p.sphere(1, (0, 0.08, 0.01), SCALE, squash=(0.165, 0.14, 0.125), segs=16, rings=8)
    p.sphere(1, (0, 0.38, 0), GOLD, "gloss", squash=(0.18, 0.04, 0.12), segs=16, rings=6)
    for s in (-1, 1):
        p.sphere(0.065, (s * 0.15, 0.37, 0), SCALE, "gloss", squash=(1, 0.7, 1), segs=10, rings=6)
        # side fins at the waist, spread wide so it reads from above
        p.sphere(1, (s * 0.2, 0.02, -0.08), DEEP, squash=(0.16, 0.02, 0.09), rot=(0, s * 35, s * -15), segs=12, rings=6)
        p.sphere(1, (s * 0.19, 0.03, -0.07), SCALE, "gloss", squash=(0.12, 0.022, 0.04), rot=(0, s * 35, s * -15), segs=10, rings=5)
    return p.done()


def head(t):
    p = Part(K, "head", t, (0, 0.44, 0))
    p.cyl(0.05, 0.08, (0, 0.03, 0), PEARL, segs=10)
    p.sphere(1, (0, 0.15, 0.01), PEARL, squash=(0.12, 0.14, 0.12), segs=16, rings=10)
    for s in (-1, 1):
        p.sphere(0.034, (s * 0.05, 0.16, 0.1), DARK, segs=10, rings=6)
        p.sphere(0.026, (s * 0.052, 0.162, 0.115), CORAL, "glow", segs=10, rings=6)
        # ear fins
        p.sphere(1, (s * 0.135, 0.18, -0.03), SCALE, "gloss", squash=(0.015, 0.07, 0.06), rot=(25, 0, s * 25), segs=10, rings=6)
    # a cap of fin-hair over the crown and back of the head, with a pearl circlet
    p.sphere(1, (0, 0.19, -0.02), HAIR, squash=(0.135, 0.13, 0.13), segs=16, rings=10)
    p.sphere(1, (0, 0.235, 0.05), HAIR_DK, squash=(0.12, 0.06, 0.08), segs=12, rings=6)
    p.cyl(0.128, 0.02, (0, 0.2, 0.005), GOLD, "gloss", rot=(-12, 0, 0), segs=16)
    o = p.done()
    hair = Part(K, "hair", o, (0, 0.2, -0.06))
    for i in range(9):
        a = (i / 8 - 0.5) * 2.4
        end = Vector((math.sin(a) * 0.3, -0.34 - 0.06 * abs(math.cos(a)), -0.3 - 0.06 * math.cos(a)))
        mid = end * 0.5 + Vector((0, 0.08, 0.02))
        col = HAIR if i % 2 == 0 else HAIR_DK
        rod(hair, (math.sin(a) * 0.08, 0, 0), mid, 0.055, col, r2=0.05)
        rod(hair, mid, end, 0.05, col, r2=0.012)
    hair.done()


def arms(t):
    for sd, s in (("L", 1), ("R", -1)):
        a = Part(K, f"arm_{sd}", t, (s * 0.17, 0.36, 0))
        a.sphere(0.05, (0, 0, 0), PEARL, segs=10, rings=6)
        rod(a, (0, 0, 0), (0, -0.24, 0), 0.042, PEARL, r2=0.035)
        a.cyl(0.046, 0.04, (0, -0.15, 0), GOLD, "gloss", segs=10)
        ao = a.done()
        h = Part(K, f"hand_{sd}", ao, (0, -0.24, 0))
        rod(h, (0, 0, 0), (0, -0.2, 0.02), 0.035, PEARL, r2=0.03)
        h.sphere(1, (0, -0.24, 0.03), SCALE, squash=(0.05, 0.06, 0.03), segs=10, rings=6)
        # a pearl held in the webbed hand: the song's light
        h.sphere(0.045, (0, -0.27, 0.07), ORB, "glow", segs=12, rings=8)
        h.done()


def tail(root):
    parent = root
    y = 0.0
    for i, (r, ln) in enumerate(TAIL):
        p = Part(K, f"tail_{i}", parent, (0, 0, 0) if i == 0 else (0, -TAIL[i - 1][1], -BACK[i]))
        nxt = TAIL[i + 1][0] if i + 1 < len(TAIL) else r * 0.6
        rod(p, (0, 0.02, 0), (0, -ln, -(BACK[i + 1] if i + 1 < len(BACK) else 0.14)), r, SCALE if i % 2 == 0 else DEEP, r2=nxt, segs=14)
        p.sphere(r, (0, 0, 0), SCALE if i % 2 == 0 else DEEP, segs=14, rings=8)
        p.sphere(1, (0, -ln / 2, r * 0.6), PEARL, squash=(r * 0.55, ln * 0.5, r * 0.35), segs=10, rings=5)
        if i == 1:
            p.sphere(1, (0, -ln / 2, -r - 0.02), DEEP, squash=(0.015, 0.09, 0.07), segs=10, rings=6)
        parent = p.done()
        y -= ln
    fin = Part(K, "fin", parent, (0, -TAIL[-1][1], -0.14))
    for s in (-1, 1):
        fin.sphere(1, (s * 0.12, -0.05, -0.04), DEEP, squash=(0.15, 0.02, 0.08), rot=(0, s * 25, s * 35), segs=12, rings=6)
        fin.sphere(1, (s * 0.11, -0.04, -0.03), SCALE, "gloss", squash=(0.1, 0.024, 0.035), rot=(0, s * 25, s * 35), segs=10, rings=5)
    fin.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    t = torso(root)
    head(t)
    arms(t)
    tail(root)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/siren.glb"))
    args = ap.parse_args(argv)
    kit.export_glb(build(), Path(args.out))
    print("EXPORTED", args.out)
