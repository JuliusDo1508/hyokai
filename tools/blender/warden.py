"""Warden: hazard-yellow security android in an armoured diving suit, black rubber and brass.

Run: python -m tools.blender.run tools/blender/warden.py --out public/assets/models/warden.glb
The original translation-only rig is retained exactly; all detail is baked into meshes.
The rifle is carried by hand_R, as in the original (game posing supplies the firing grip).
"""
import argparse
import math
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = "warden"
# Own identity: hazard yellow suit, black rubber, brass fittings.
YELLOW, RUBBER, BRASS = H("e3b324"), H("2a2a2e"), H("b08a3e")
SCUFF = H("9c7a1c")  # worn-through yellow, a darker shade of the suit for chips
# Shared enemy cues.
METAL, JOINT = H("3b3f47"), H("26282d")
FROST, CORAL = H("dfeef5"), H("ff4a3d")
X90 = (90, 0, 0)

# Numbers copied verbatim from .placeholder/public/assets/models/warden.glb.
OFFSETS = {
    "hips": (0, 1, 0),
    "chest": (0, 0.09000003337860107, 0),
    "head": (0, 0.5099999904632568, -0.004999999888241291),
    "upperarm_L": (0.2150000035762787, 0.3999999761581421, 0),
    "forearm_L": (0.019999995827674866, -0.2849999666213989, 0),
    "hand_L": (0.004999995231628418, -0.2550000548362732, 0),
    "upperarm_R": (-0.2150000035762787, 0.3999999761581421, 0),
    "forearm_R": (-0.019999995827674866, -0.2849999666213989, 0),
    "hand_R": (-0.004999995231628418, -0.2550000548362732, 0),
    "gun": (0, 0, 0),
    "thigh_L": (0.10000000149011612, -0.019999980926513672, 0),
    "shin_L": (0, -0.4350000023841858, 0),
    "foot_L": (0, -0.45500001311302185, 0),
    "thigh_R": (-0.10000000149011612, -0.019999980926513672, 0),
    "shin_R": (0, -0.4350000023841858, 0),
    "foot_R": (0, -0.45500001311302185, 0),
}


def part(name, parent):
    return Part(K, name, parent, OFFSETS[name])


def bolt(p, at, radius=0.012, rot=X90, colour=BRASS):
    p.cyl(radius, 0.010, at, colour, "metal", rot=rot, segs=10)


def front_chips(p, z, chips):
    """Broad, deliberately placed chips in the enamel, readable at gameplay size."""
    for x, y, w, h, angle in chips:
        p.box((w, h, 0.004), (x, y, z), SCUFF, rot=(0, 0, angle))
        p.box((w * 0.45, h * 0.5, 0.005), (x - w * 0.2, y - h * 0.15, z + 0.001), RUBBER,
              rot=(0, 0, angle))


def body(root):
    hips = (part("hips", root)
            .box((0.285, 0.16, 0.19), (0, -0.012, 0), RUBBER)
            .box((0.295, 0.045, 0.205), (0, 0.055, 0), METAL, "metal")
            .box((0.105, 0.14, 0.025), (0, -0.035, 0.103), YELLOW)
            .box((0.06, 0.035, 0.018), (0, 0.055, 0.115), BRASS, "metal")
            .done())
    chest = (part("chest", hips)
             .cyl(0.105, 0.15, (0, 0.045, 0), JOINT, "metal", segs=12)
             .box((0.24, 0.26, 0.17), (0, 0.265, 0), RUBBER)
             .sphere(0.19, (0, 0.285, 0.005), YELLOW, squash=(0.93, 0.83, 0.66), segs=16, rings=8)
             .box((0.29, 0.235, 0.024), (0, 0.29, 0.116), RUBBER)
             .box((0.265, 0.205, 0.025), (0, 0.29, 0.132), YELLOW)
             .box((0.30, 0.06, 0.23), (0, 0.145, 0.005), RUBBER)
             .cyl(0.115, 0.09, (0, 0.065, 0), RUBBER, r2=0.14, segs=12)
             .box((0.26, 0.06, 0.20), (0, 0.425, 0), YELLOW)
             .cyl(0.173, 0.035, (0, 0.47, -0.005), RUBBER, segs=16)
             .cyl(0.179, 0.025, (0, 0.49, -0.005), BRASS, "metal", segs=16)
             .cyl(0.158, 0.012, (0, 0.508, -0.005), YELLOW, segs=16))
    for x in (-0.12, 0.12):
        bolt(chest, (x, 0.365, 0.15), 0.017)
    for x in (-0.044, 0, 0.044):
        chest.box((0.014, 0.065, 0.007), (x, 0.235, 0.148), RUBBER, rot=(0, 0, -8))
    front_chips(chest, 0.146, [(-0.113, 0.31, 0.032, 0.055, -8), (0.10, 0.20, 0.04, 0.024, 5),
                                   (0.113, 0.375, 0.028, 0.02, 13), (-0.07, 0.38, 0.055, 0.016, 0)])
    # One squat tank is part of chest, never a new rig node.
    chest.cyl(0.072, 0.30, (0, 0.28, -0.152), YELLOW, segs=12)
    for y in (0.13, 0.43):
        chest.sphere(0.072, (0, y, -0.152), YELLOW, squash=(1, 0.45, 1), segs=12, rings=6)
    for y in (0.18, 0.37):
        chest.cyl(0.077, 0.034, (0, y, -0.152), BRASS, "metal", segs=12)
    chest.cyl(0.025, 0.06, (0, 0.48, -0.152), BRASS, "metal", segs=10)
    # Arched breathing hose behind the left side of the helmet.
    points = [(0, 0.5, -0.152), (0.02, 0.58, -0.16), (0.07, 0.62, -0.16),
              (0.12, 0.61, -0.15), (0.15, 0.56, -0.13), (0.15, 0.50, -0.10)]
    for a, b in zip(points, points[1:]):
        delta = [b[i] - a[i] for i in range(3)]
        length = math.sqrt(sum(v * v for v in delta))
        # Hose lies nearly in XY: bake its orientation into each cylinder's vertices.
        angle = -math.degrees(math.atan2(delta[0], delta[1]))
        chest.cyl(0.019, length + 0.012, tuple((a[i] + b[i]) / 2 for i in range(3)),
                  RUBBER, rot=(0, 0, angle), segs=10)
    return hips, chest.done()


def helmet(chest):
    p = (part("head", chest)
         .cyl(0.117, 0.065, (0, -0.015, 0), JOINT, "metal", segs=16)
         .sphere(0.17, (0, 0.13, 0), YELLOW, squash=(1, 1, 0.94), segs=16, rings=10)
         .cyl(0.142, 0.045, (0, 0.135, 0.15), BRASS, "metal", rot=X90, segs=16)
         .cyl(0.135, 0.018, (0, 0.135, 0.18), METAL, "metal", rot=X90, segs=16)
         .cyl(0.113, 0.020, (0, 0.135, 0.193), JOINT, "gloss", rot=X90, segs=16)
         .sphere(0.104, (0, 0.135, 0.207), CORAL, "glow", squash=(1, 1, 0.27), segs=16, rings=8))
    for i in range(8):
        a = math.tau * i / 8
        bolt(p, (0.124 * math.cos(a), 0.135 + 0.124 * math.sin(a), 0.194), 0.009)
    for sx in (-1, 1):
        p.cyl(0.044, 0.025, (sx * 0.162, 0.13, -0.005), BRASS, "metal", rot=(0, 0, 90), segs=12)
        p.cyl(0.029, 0.028, (sx * 0.175, 0.13, -0.005), RUBBER, rot=(0, 0, 90), segs=12)
    # Worn scuffs on crown and side; no extra light that could read as another eye.
    p.sphere(0.050, (-0.075, 0.275, 0.004), SCUFF, squash=(1, 0.18, 0.8), rot=(0, 0, 27), segs=10, rings=6)
    p.sphere(0.036, (0.119, 0.241, -0.032), SCUFF, squash=(1, 0.17, 1), rot=(0, 0, -45), segs=10, rings=6)
    p.sphere(0.036, (-0.144, 0.115, 0.066), SCUFF, squash=(0.14, 1, 1), rot=(0, 23, 0), segs=10, rings=6)
    p.sphere(0.033, (0.079, 0.06, -0.126), SCUFF, squash=(1, 1, 0.16), rot=(0, -27, 0), segs=10, rings=6)
    p.box((0.018, 0.045, 0.023), (0.014, 0.282, -0.01), BRASS, "metal", rot=(10, 0, 0))
    p.sphere(0.036, (-0.04, 0.292, -0.022), FROST, squash=(1, 0.12, 0.8), segs=10, rings=6)
    for x, y, z, r in [(0.122, 0.246, 0.035, 0.017), (0.145, 0.218, 0.041, 0.013), (0.123, 0.226, 0.064, 0.011)]:
        p.sphere(r, (x, y, z), BRASS, squash=(1, 0.7, 0.7), segs=10, rings=6)
    return p.done()


def limbs(hips, chest):
    hands = {}
    for side, sx in (("L", 1), ("R", -1)):
        ua = (part(f"upperarm_{side}", chest)
              .sphere(0.075, (0, 0, 0), JOINT, "metal", segs=12, rings=6)
              .sphere(0.095, (sx * 0.012, 0.012, 0), RUBBER, squash=(1, 0.85, 1), segs=12, rings=6)
              .sphere(0.091, (sx * 0.014, 0.035, 0), YELLOW, squash=(1, 0.72, 1), segs=12, rings=6)
              .cyl(0.053, 0.19, (sx * 0.01, -0.155, 0), RUBBER, segs=12)
              .box((0.078, 0.13, 0.028), (sx * 0.01, -0.14, 0.048), YELLOW)
              .sphere(0.035, (sx * 0.014, 0.096, -0.009), FROST, squash=(1, 0.12, 0.7), segs=10, rings=6)
              .done())
        fa = (part(f"forearm_{side}", ua)
              .sphere(0.054, (0, 0, 0), JOINT, "metal", segs=12, rings=6)
              .cyl(0.04, 0.105, (0, 0, 0), METAL, "metal", rot=(0, 0, 90), segs=12)
              .cyl(0.059, 0.17, (0, -0.14, 0), YELLOW, r2=0.070, segs=12)
              .cyl(0.064, 0.025, (0, -0.215, 0), BRASS, "metal", segs=12)
              .cyl(0.043, 0.048, (0, -0.241, 0), JOINT, "metal", segs=12))
        front_chips(fa, 0.059, [(0.018 * sx, -0.095, 0.04, 0.022, 15), (-0.01 * sx, -0.19, 0.035, 0.027, -8)])
        fa = fa.done()
        hand = (part(f"hand_{side}", fa)
                .box((0.065, 0.08, 0.073), (0, -0.003, 0.042), RUBBER)
                .box((0.065, 0.045, 0.014), (0, 0.008, 0.082), RUBBER))
        for x in (-0.021, 0, 0.021):
            hand.box((0.017, 0.05, 0.018), (x, -0.019, 0.088), RUBBER)
        hands[side] = hand.done()
        thigh = (part(f"thigh_{side}", hips)
                 .sphere(0.073, (0, -0.015, 0), JOINT, "metal", segs=12, rings=6)
                 .cyl(0.066, 0.30, (0, -0.22, 0), YELLOW, r2=0.080, segs=12)
                 .cyl(0.069, 0.028, (0, -0.36, 0), RUBBER, segs=12)
                 .box((0.035, 0.09, 0.13), (sx * 0.055, -0.048, 0), YELLOW, rot=(0, 0, sx * 12)))
        front_chips(thigh, 0.073, [(0.023 * sx, -0.14, 0.04, 0.053, 7), (-0.023 * sx, -0.315, 0.037, 0.032, -12)])
        thigh = thigh.done()
        shin = (part(f"shin_{side}", thigh)
                .sphere(0.062, (0, 0, 0), JOINT, "metal", segs=12, rings=6)
                .cyl(0.043, 0.145, (0, 0, 0), METAL, "metal", rot=(0, 0, 90), segs=12)
                .box((0.095, 0.09, 0.045), (0, 0.002, 0.055), RUBBER, rot=(8, 0, 0))
                .cyl(0.056, 0.31, (0, -0.235, 0), YELLOW, r2=0.069, segs=12)
                .cyl(0.058, 0.052, (0, -0.405, 0), JOINT, "metal", segs=12))
        bolt(shin, (0, 0.01, 0.083), 0.012)
        front_chips(shin, 0.063, [(0.025 * sx, -0.17, 0.035, 0.045, -9), (-0.02 * sx, -0.34, 0.038, 0.06, 8)])
        shin = shin.done()
        foot = (part(f"foot_{side}", shin)
                .box((0.142, 0.04, 0.27), (0, -0.07, 0.06), JOINT, "metal")
                .box((0.138, 0.065, 0.23), (0, -0.021, 0.067), RUBBER)
                .sphere(0.068, (0, -0.009, 0.125), BRASS, "metal", squash=(1, 0.65, 1.0), segs=12, rings=6)
                .cyl(0.067, 0.035, (0, 0.015, 0), BRASS, "metal", segs=12)
                .sphere(0.048, (0, 0.03, 0.116), FROST, squash=(1, 0.10, 0.55), segs=10, rings=6))
        for x in (-0.05, 0, 0.05):
            foot.box((0.017, 0.024, 0.005), (x, -0.077, 0.197), METAL, "metal")
        foot.done()
    return hands


def rifle(hand_r):
    p = (part("gun", hand_r)
         .box((0.063, 0.09, 0.29), (0, 0.08, 0.12), METAL, "metal")
         .box((0.055, 0.065, 0.14), (0, 0.067, -0.13), JOINT, "metal")
         .box((0.038, 0.095, 0.05), (0, -0.012, 0.033), JOINT, "metal", rot=(12, 0, 0))
         .box((0.045, 0.11, 0.067), (0, -0.005, 0.15), METAL, "metal", rot=(-8, 0, 0))
         .box((0.073, 0.075, 0.15), (0, 0.08, 0.265), YELLOW, "gloss")
         .cyl(0.019, 0.14, (0, 0.083, 0.395), METAL, "metal", rot=X90, segs=12)
         .cyl(0.025, 0.03, (0, 0.083, 0.475), JOINT, "metal", rot=X90, segs=12)
         .cyl(0.011, 0.002, (0, 0.083, 0.491), JOINT, "metal", rot=X90, segs=10)
         .box((0.022, 0.02, 0.24), (0, 0.135, 0.16), JOINT, "metal"))
    for z in (0.23, 0.27, 0.31):
        for sx in (-1, 1):
            p.box((0.004, 0.013, 0.021), (sx * 0.037, 0.084, z), JOINT, "metal")
    p.box((0.008, 0.012, 0.055), (-0.034, 0.09, 0.12), CORAL, "glow")
    p.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    hips, chest = body(root)
    helmet(chest)
    hands = limbs(hips, chest)
    rifle(hands["R"])
    # Chamfer the box armour, boots, and rifle while leaving round shells faceted.
    # Applying the modifier changes vertices only, so bone nodes remain translation-only.
    import bpy
    for ob in kit.descendants(root):
        if ob.type != "MESH":
            continue
        bevel = ob.modifiers.new("cast armour edges", "BEVEL")
        bevel.width = 0.007
        bevel.segments = 1
        bevel.limit_method = "ANGLE"
        bevel.angle_limit = math.radians(45)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=bevel.name)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/warden.glb"))
    args = ap.parse_args(argv)
    kit.export_glb(build(), Path(args.out))
    print("EXPORTED", args.out)
