"""Mimic: a terracotta amphora that is not one. The urn's silhouette is the temple prop's exactly
(src/world/props.ts KITS.amphora, variant 1: terracotta clay, gilt bands), scaled by 1/1.25 because the
game draws cast models 1.25x. Under the lid hide a coral eye and teeth; four crab legs fold inside
until it wakes.

Rig (pose code: src/game/pose_foes2.ts): body > lid, leg_FL/FR/BL/BR. Game axes, facing +Z, base on y=0.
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
from tools.blender.kit import Part

K = "mimic"
S = 0.95 / 1.25
# the prop's own colours (linear in props.ts: flat([0.88,0.4,0.18]), gilt [1,0.73,0.28], dark [0.05,0.09,0.13])
CLAY, GILT, DARK = (0.74, 0.33, 0.15), (0.9, 0.64, 0.25), (0.12, 0.1, 0.1)
MAW, TOOTH, CORAL, LEG, LEG_DK = (0.22, 0.05, 0.06), (0.95, 0.9, 0.82), (1.0, 0.29, 0.24), (0.55, 0.22, 0.12), (0.16, 0.1, 0.1)
# (height, radius) profile of the amphora, and which bands are gilt / dark
PROFILE = [(0, .28), (.12, .28), (.22, .25), (.62, .46), (.72, .48), (.86, .47), (.92, .45), (1.08, .38), (1.21, .19), (1.38, .19), (1.42, .26), (1.48, .26)]
GILT_BANDS, DARK_BAND = {1, 4, 6, 11}, 5
LID_Y = 1.21
# Rest pose is awake: the urn stands on its legs LIFT above the floor. Dormant, the pose code drops it
# to the floor and hides the legs.
LIFT = .16


def rot_to(v):
    return tuple(math.degrees(a) for a in Vector(v).to_track_quat("Y", "Z").to_euler())


def rod(p, a, b, r, col, code="matte", r2=None, segs=8):
    a, b = Vector(a), Vector(b)
    p.cyl(r, (b - a).length, (a + b) / 2, col, code, r2=r2, rot=rot_to(b - a), segs=segs)


def band(p, y0, r0, y1, r1, col, code="matte", oy=0.0):
    h = (y1 - y0) * S
    if h <= 1e-4:
        return
    p.cyl(r0 * S, h, (0, (y0 + y1) / 2 * S - oy, 0), col, code, r2=r1 * S, segs=16)


def body(root):
    p = Part(K, "body", root, (0, LIFT, 0))
    for i in range(1, len(PROFILE)):
        (y, r), (h, t) = PROFILE[i - 1], PROFILE[i]
        if y >= LID_Y:
            break
        col = GILT if i in GILT_BANDS else DARK if i == DARK_BAND else CLAY
        band(p, y, r, h, t, col, "gloss" if col == GILT else "matte")
    # handles, as on the prop
    for s in (-1, 1):
        rod(p, (s * .36 * S, 1.0 * S, 0), (s * .55 * S, 1.34 * S, 0), .058 * S, GILT, "gloss", .045 * S)
        rod(p, (s * .55 * S, 1.34 * S, 0), (s * .16 * S, 1.32 * S, 0), .045 * S, GILT, "gloss", .06 * S)
    # the maw inside the neck, seen only when the lid lifts
    p.cyl(.17 * S, .06 * S, (0, 1.18 * S, 0), MAW, segs=14)
    for i in range(8):
        a = i / 8 * math.tau
        x, z = math.sin(a) * .15 * S, math.cos(a) * .15 * S
        p.cyl(.025 * S, .08 * S, (x, 1.22 * S, z), TOOTH, "gloss", r2=.003, segs=6)
    p.sphere(.06 * S, (0, 1.2 * S, .04 * S), CORAL, "glow", segs=10, rings=6)
    return p.done()


def lid(b):
    # hinged at the back of the neck; the neck and lip above LID_Y are the lid
    p = Part(K, "lid", b, (0, LID_Y * S, -.19 * S))
    for i in range(1, len(PROFILE)):
        (y, r), (h, t) = PROFILE[i - 1], PROFILE[i]
        if h <= LID_Y:
            continue
        col = GILT if i in GILT_BANDS else DARK if i == DARK_BAND else CLAY
        p.cyl(r * S, (h - y) * S, (0, ((y + h) / 2 - LID_Y) * S, .19 * S), col, "gloss" if col == GILT else "matte", r2=t * S, segs=16)
    # a row of teeth under the lip
    for i in range(6):
        a = (i / 6 - .5) * math.pi
        x, z = math.sin(a) * .15 * S, .19 * S + math.cos(a) * .15 * S
        p.cyl(.02 * S, .07 * S, (x, -.02 * S, z), TOOTH, "gloss", r2=.003, rot=(180, 0, 0), segs=6)
    p.done()


def legs(b):
    for name, sx, sz in (("FL", 1, 1), ("FR", -1, 1), ("BL", 1, -1), ("BR", -1, -1)):
        p = Part(K, f"leg_{name}", b, (sx * .2 * S, .2 * S, sz * .16 * S))
        knee = Vector((sx * .34, .06, sz * .28)) * S
        toe = Vector((sx * .42 * S, -(LIFT + .2 * S), sz * .34 * S))
        p.sphere(.06 * S, (0, 0, 0), LEG_DK, "metal", segs=8, rings=5)
        rod(p, (0, 0, 0), knee, .05 * S, LEG, r2=.045 * S)
        p.sphere(.05 * S, knee, LEG_DK, "metal", segs=8, rings=5)
        rod(p, knee, toe, .045 * S, LEG, r2=.012 * S)
        p.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    b = body(root)
    lid(b)
    legs(b)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/mimic.glb"))
    args = ap.parse_args(argv)
    kit.export_glb(build(), Path(args.out))
    print("EXPORTED", args.out)
