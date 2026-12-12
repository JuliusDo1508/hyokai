"""Violet manta drone with a pearl belly and dark violet wingtips; translation-only rig copied from the original kite.

Run: python -m tools.blender.run tools/blender/kite.py --out public/assets/models/kite.glb
All shape coordinates use game axes: x right, y up, z forward, in metres.
"""
import argparse
import math
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = "kite"
# Own identity: light violet top, pearl white belly, dark violet wingtips.
VIOLET, PEARL, TIP = H("8b5cc7"), H("ece8f0"), H("3a2f6b")
# Shared enemy cues.
METAL, JOINT, FROST, CORAL = H("3b3f47"), H("26282d"), H("dfeef5"), H("ff4a3d")


def paint_new(p, old, colour, predicate, code="matte"):
    """Recolour faces added since `old` (a set of faces) whose centre and normal pass `predicate`."""
    rgba = (*[kit.srgb_to_linear(c) for c in colour], kit.CODES[code])
    for f in set(p.bm.faces) - old:
        if predicate(f.calc_center_median(), f.normal):
            for loop in f.loops:
                loop[p.col] = rgba

# These are the original GLB's exact float32 translations, not rounded design values.
GUN_JOINT = (0, -0.30000001192092896, 0.05999999865889549)
ROTOR_X = 0.5199999809265137


def hull(root):
    p = Part(K, "body", root, (0, 0, 0))
    # A broad, shallow diamond deck with a swept centre tail and scalloped wings.
    # Violet deck above, pearl below (faces whose normals point down).
    old = set(p.bm.faces)
    p.sphere(1, (0, 0.025, -0.005), VIOLET,
             squash=(0.185, 0.056, 0.295), segs=16, rings=8)
    for sx in (1, -1):
        # The lower wing layer shows past the deck as a dark violet trailing edge and tip.
        p.sphere(1, (sx * 0.258, 0.003, -0.005), TIP,
                 squash=(0.315, 0.043, 0.175), rot=(0, sx * -24, 0), segs=12, rings=6)
        p.sphere(1, (sx * 0.256, 0.017, 0.025), VIOLET,
                 squash=(0.306, 0.039, 0.144), rot=(0, sx * -24, 0), segs=12, rings=6)
        p.sphere(1, (sx * 0.117, 0.018, -0.025), VIOLET,
                 squash=(0.15, 0.043, 0.181), rot=(0, sx * -30, 0), segs=12, rings=6)
    paint_new(p, old, PEARL, lambda c, n: n.y < -0.35)
    for sx in (1, -1):
        # Low belly cheeks and dark intake mouths flank the single eye.
        p.sphere(1, (sx * 0.167, -0.032, 0.115), PEARL, "gloss",
                 squash=(0.108, 0.049, 0.12), rot=(0, sx * 18, 0), segs=12, rings=6)
        p.box((0.097, 0.025, 0.025), (sx * 0.18, -0.032, 0.204), JOINT, "metal",
              rot=(0, sx * -18, sx * -12))
        p.box((0.10, 0.018, 0.055), (sx * 0.437, 0.042, 0.006), TIP,
              rot=(0, sx * -10, 0))
        # Broad chipped patches rather than texture noise at the game's camera distance.
        p.box((0.10, 0.005, 0.027), (sx * 0.297, 0.055, -0.075), TIP,
              rot=(0, sx * -24, 0))
        p.box((0.055, 0.005, 0.022), (sx * 0.341, 0.053, -0.049), TIP,
              rot=(0, sx * -24, 0))
        p.box((0.062, 0.006, 0.014), (sx * 0.408, 0.038, 0.062), FROST,
              rot=(0, sx * -24, 0))
        for bx, bz, r in ((0.37, 0.073, 0.012), (0.391, 0.069, 0.009),
                          (0.38, 0.089, 0.008)):
            p.sphere(r, (sx * bx, 0.048, bz), PEARL,
                     squash=(1, 0.65, 1), segs=10, rings=6)
            p.cyl(r * 0.36, 0.003, (sx * bx, 0.048 + r * 0.65, bz),
                  JOINT, segs=10)
        # The original tall envelope is retained by a slender rear radio aerial.
        # It leaves the wide manta deck flat, rather than inflating the entire hull.
        p.box((0.006, 0.58, 0.006), (sx * 0.055, 0.33, -0.22), METAL, "metal")
        p.sphere(0.012, (sx * 0.055, 0.623, -0.22), TIP,
                 squash=(0.65, 1, 0.65), segs=10, rings=6)
        # Suspended gun cradle is rigid with the body; gun itself has its own pivot.
        p.box((0.027, 0.19, 0.045), (sx * 0.072, -0.157, 0.072), METAL, "metal",
              rot=(-12, 0, sx * -6))
        p.cyl(0.043, 0.033, (sx * 0.078, -0.238, 0.102), JOINT, "metal",
              rot=(0, 0, 90), segs=12)
        p.cyl(0.027, 0.037, (sx * 0.078, -0.238, 0.102), METAL, "metal",
              rot=(0, 0, 90), segs=12)
    # Armoured coral eye set on the front underside; no additional eye-like lights.
    p.sphere(1, (0, -0.015, 0.232), PEARL,
             squash=(0.105, 0.072, 0.057), segs=12, rings=8)
    p.cyl(0.062, 0.026, (0, -0.023, 0.277), JOINT, "metal",
          rot=(90, 0, 0), segs=16)
    p.sphere(0.047, (0, -0.023, 0.293), CORAL, "glow",
             squash=(1, 1, 0.40), segs=16, rings=8)
    # Small raised maintenance hatch and four dark captive bolts.
    p.box((0.145, 0.012, 0.153), (0, 0.073, -0.015), TIP)
    p.box((0.132, 0.008, 0.14), (0, 0.083, -0.015), VIOLET)
    for x in (-0.053, 0.053):
        for z in (-0.07, 0.04):
            p.cyl(0.008, 0.006, (x, 0.091, z), METAL, "metal", segs=10)
    return p.done()


def rotor(body, side, sx):
    p = Part(K, f"rotor_{side}", body, (sx * ROTOR_X, 0, 0))
    # Sixteen tangent blocks make a genuinely open short cylindrical duct.
    # Every shape stays baked into this one animated node, with identity transforms.
    for i in range(16):
        a = 2 * math.pi * i / 16
        at = (0.12 * math.sin(a), 0.012, 0.12 * math.cos(a))
        yaw = math.degrees(a)
        # Dark violet ducts and rims are the wingtips; a few violet blocks tie them to the body.
        p.box((0.049, 0.075, 0.025), at, VIOLET if i % 5 == 0 else TIP,
              rot=(0, yaw, 0))
        p.box((0.049, 0.009, 0.028), (at[0], 0.054, at[2]),
              FROST if i in (2, 3) else TIP, rot=(0, yaw, 0))
    # Six dark, separate blades remain readable through the hole.
    for i in range(6):
        a = math.radians(60 * i + 12)
        p.box((0.037, 0.009, 0.074),
              (0.066 * math.sin(a), 0.018, 0.066 * math.cos(a)),
              METAL, "metal", rot=(0, math.degrees(a) + 12, 0))
    p.cyl(0.033, 0.054, (0, 0.019, 0), JOINT, "metal", segs=12)
    p.cyl(0.028, 0.008, (0, 0.051, 0), CORAL, "glow", segs=12)
    p.cyl(0.016, 0.009, (0, 0.056, 0), METAL, "metal", segs=12)
    p.done()


def gun(body):
    p = Part(K, "gun", body, GUN_JOINT)
    p.sphere(1, (0, 0.022, 0.055), METAL, "metal",
             squash=(0.068, 0.057, 0.14), segs=12, rings=8)
    p.box((0.104, 0.036, 0.16), (0, 0.058, 0.05), PEARL)
    p.box((0.108, 0.028, 0.05), (0, 0.041, 0.126), TIP)
    p.cyl(0.046, 0.029, (0, 0.014, 0.171), TIP, "metal", rot=(90, 0, 0))
    p.cyl(0.035, 0.19, (0, 0.009, 0.245), METAL, "metal", rot=(90, 0, 0))
    p.cyl(0.040, 0.027, (0, 0.009, 0.350), JOINT, "metal", rot=(90, 0, 0))
    p.cyl(0.033, 0.018, (0, 0.009, 0.371), METAL, "metal", rot=(90, 0, 0))
    p.cyl(0.023, 0.002, (0, 0.009, 0.380), JOINT, "metal", rot=(90, 0, 0))
    p.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    body = hull(root)
    gun(body)
    rotor(body, "L", 1)
    rotor(body, "R", -1)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/kite.glb"))
    args = ap.parse_args(argv)
    kit.export_glb(build(), Path(args.out))
    print("EXPORTED", args.out)
