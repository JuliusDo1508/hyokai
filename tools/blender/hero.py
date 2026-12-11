"""MIO, the hero: a diver in a navy cold-water suit wearing Julius's orange squid hat.

Run: python -m tools.blender.run tools/blender/hero.py --out public/assets/models/hero.glb

Joint offsets are the original rig's, so the game's gun grips (HOLD in src/game/topdown.ts), stride
lengths and arm/leg IK keep working. Guns hang from hand_R with their muzzles at HOLD's m points.
The squid hat's six tentacles (hat_t0..hat_t5) are separate parts so the game can sway them.
Coordinates are game axes: x = model's left, y = up, z = forward.
"""
import argparse
import math
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

from tools.blender import kit  # noqa: E402
from tools.blender.kit import Part, hex_rgb as H  # noqa: E402

K = "hero"
NAVY, NAVY2 = H("212a3d"), H("2f3b57")
ORANGE, ORANGE_D, ORANGE_L = H("f07a29"), H("c4561b"), H("ff9a4d")
TEAL = H("4df2e6")
SKIN, EYE, MOUTH = H("fbe3cf"), H("231a26"), H("a8473f")
WHITE, BLACK = H("faf7f0"), H("141012")
BOOT, METAL, METAL_D = H("1b1e26"), H("4b525e"), H("2e333b")
HAIR = H("3a2218")


def body(root):
    hips = (
        Part(K, "hips", root, (0, 0.93, 0))
        .box((0.30, 0.17, 0.21), (0, -0.04, 0), NAVY)
        .box((0.31, 0.035, 0.22), (0, 0.035, 0), ORANGE, "gloss")
        .box((0.07, 0.06, 0.035), (0.08, -0.01, 0.115), NAVY2)
        .done()
    )
    chest = (
        Part(K, "chest", hips, (0, 0.09, 0))
        .box((0.25, 0.16, 0.19), (0, 0.07, 0), NAVY)
        .box((0.34, 0.24, 0.23), (0, 0.27, 0.005), NAVY2)
        .box((0.04, 0.30, 0.02), (0.09, 0.24, 0.115), ORANGE, "gloss")
        .box((0.04, 0.30, 0.02), (-0.09, 0.24, 0.115), ORANGE, "gloss")
        .box((0.02, 0.18, 0.012), (0, 0.27, 0.122), TEAL, "glow")
        .cyl(0.075, 0.07, (0, 0.41, 0), NAVY2)
        .cyl(0.055, 0.30, (0.07, 0.25, -0.165), METAL, "metal")
        .cyl(0.055, 0.30, (-0.07, 0.25, -0.165), METAL, "metal")
        .sphere(0.055, (0.07, 0.40, -0.165), METAL, "metal", squash=(1, 0.6, 1))
        .sphere(0.055, (-0.07, 0.40, -0.165), METAL, "metal", squash=(1, 0.6, 1))
        .done()
    )
    return hips, chest


def head_and_hat(chest):
    head = (
        Part(K, "head", chest, (0, 0.38, 0))
        .cyl(0.045, 0.09, (0, 0.035, 0), SKIN)
        .sphere(0.13, (0, 0.17, 0.005), SKIN, squash=(0.92, 1.0, 0.95))
        .sphere(0.032, (0.048, 0.165, 0.105), EYE, squash=(0.75, 1.15, 0.35))
        .sphere(0.032, (-0.048, 0.165, 0.105), EYE, squash=(0.75, 1.15, 0.35))
        .sphere(0.01, (0.04, 0.18, 0.118), WHITE, "glow")
        .sphere(0.01, (-0.056, 0.18, 0.118), WHITE, "glow")
        .box((0.03, 0.007, 0.01), (0, 0.105, 0.118), MOUTH)
        .box((0.22, 0.05, 0.06), (0, 0.255, 0.08), HAIR, "hair")
        .done()
    )
    hat = (
        Part(K, "hat", head, (0, 0.255, -0.005))
        .cyl(0.165, 0.05, (0, 0.0, 0), ORANGE_D, "gloss", segs=20)
        .cyl(0.155, 0.36, (0, 0.20, 0), ORANGE, "gloss", r2=0.025, segs=20)
        .sphere(0.03, (0, 0.385, 0), ORANGE, "gloss")
        .box((0.13, 0.11, 0.025), (0.115, 0.30, 0), ORANGE, "gloss", rot=(0, 0, 35))
        .box((0.13, 0.11, 0.025), (-0.115, 0.30, 0), ORANGE, "gloss", rot=(0, 0, -35))
    )
    for sx in (1, -1):
        hat.sphere(0.06, (0.09 * sx, 0.10, 0.10), WHITE, squash=(1, 1, 0.7))
        hat.sphere(0.03, (0.085 * sx, 0.105, 0.142), BLACK)
        hat.sphere(0.01, (0.075 * sx, 0.12, 0.165), WHITE, "glow")
    hat = hat.done()

    # Six tentacles round the back and sides of the brim (the face stays clear), hanging to the shoulders.
    angles = (70, 115, 155, -70, -115, -155)
    for i, a in enumerate(angles):
        dx, dz = math.sin(math.radians(a)), math.cos(math.radians(a))
        t = Part(K, f"hat_t{i}", hat, (0.145 * dx, -0.01, 0.145 * dz))
        for y, out, r, r2, h in ((-0.06, 0.012, 0.030, 0.036, 0.12), (-0.17, 0.028, 0.022, 0.030, 0.11), (-0.27, 0.040, 0.013, 0.022, 0.10)):
            t.cyl(r, h, (out * dx, y, out * dz), ORANGE, "gloss", r2=r2, segs=10)
        t.sphere(0.014, (0.045 * dx, -0.32, 0.045 * dz), ORANGE_L, "gloss")
        t.done()
    return head, hat


def limbs(hips, chest):
    hands = {}
    for side, sx in (("L", 1), ("R", -1)):
        ua = (
            Part(K, f"upperarm_{side}", chest, (0.168 * sx, 0.315, -0.004))
            .sphere(0.07, (0.01 * sx, 0.0, 0), ORANGE, "gloss", squash=(1, 0.8, 1))
            .cyl(0.048, 0.26, (0, -0.13, 0), NAVY, r2=0.052)
            .done()
        )
        fa = (
            Part(K, f"forearm_{side}", ua, (0.02 * sx, -0.26, 0))
            .cyl(0.040, 0.21, (0, -0.105, 0), NAVY2, r2=0.045)
            .cyl(0.047, 0.03, (0, -0.17, 0), TEAL, "glow")
            .done()
        )
        hands[side] = Part(K, f"hand_{side}", fa, (0.006 * sx, -0.217, 0)).box((0.05, 0.075, 0.07), (0, 0.0, 0.045), BOOT, "gloss").done()

        th = (
            Part(K, f"thigh_{side}", hips, (0.088 * sx, -0.06, 0))
            .cyl(0.06, 0.36, (0, -0.18, 0), NAVY, r2=0.08)
            .box((0.025, 0.10, 0.07), (0.075 * sx, -0.15, 0), NAVY2)
            .done()
        )
        sh = (
            Part(K, f"shin_{side}", th, (0, -0.395, 0.004))
            .sphere(0.06, (0, 0.0, 0.035), ORANGE, "gloss", squash=(1, 1, 0.8))
            .cyl(0.050, 0.33, (0, -0.165, 0), NAVY2, r2=0.058)
            .cyl(0.065, 0.10, (0, -0.30, 0), BOOT, "gloss")
            .done()
        )
        # ankle sits at y 0.085, so the boot's sole lands on y = 0
        (
            Part(K, f"foot_{side}", sh, (0, -0.39, -0.004))
            .box((0.11, 0.125, 0.25), (0, -0.0225, 0.05), BOOT, "gloss")
            .box((0.112, 0.02, 0.252), (0, -0.075, 0.05), ORANGE_D)
            .done()
        )
    return hands


def guns(hand_r):
    X90 = (90, 0, 0)  # turns a y-axis cylinder to run along +z (bottom radius at the back)
    (
        Part(K, "hornet", hand_r, (0, 0, 0))
        .box((0.035, 0.10, 0.05), (0, -0.02, 0.03), BOOT, "gloss", rot=(15, 0, 0))
        .box((0.045, 0.055, 0.17), (0, 0.075, 0.10), METAL, "metal")
        .cyl(0.014, 0.08, (0, 0.0757, 0.225), METAL_D, "metal", rot=X90)
        .cyl(0.020, 0.03, (0, 0.0757, 0.257), ORANGE, "gloss", r2=0.002, rot=X90)
        .box((0.012, 0.02, 0.10), (0, 0.11, 0.10), TEAL, "glow")
        .done()
    )
    (
        Part(K, "kestrel", hand_r, (0, 0, 0))
        .box((0.06, 0.09, 0.36), (0, 0.075, 0.17), METAL, "metal")
        .cyl(0.016, 0.22, (0, 0.0925, 0.459), METAL_D, "metal", rot=X90)
        .box((0.04, 0.06, 0.20), (0, 0.06, -0.10), BOOT, "gloss")
        .box((0.035, 0.12, 0.05), (0, -0.04, 0.12), NAVY2)
        .box((0.035, 0.10, 0.045), (0, -0.03, 0.0), BOOT, "gloss", rot=(15, 0, 0))
        .box((0.03, 0.07, 0.04), (0, 0.0, 0.24), BOOT, "gloss")
        .box((0.01, 0.015, 0.30), (0, 0.125, 0.20), TEAL, "glow")
        .done()
    )
    (
        Part(K, "breaker", hand_r, (0, 0, 0))
        .box((0.075, 0.10, 0.30), (0, 0.08, 0.10), METAL, "metal")
        .cyl(0.028, 0.32, (0, 0.10, 0.40), METAL_D, "metal", rot=X90)
        .box((0.06, 0.05, 0.12), (0, 0.055, 0.36), ORANGE, "gloss")
        .box((0.05, 0.08, 0.10), (0, 0.06, -0.068), BOOT, "gloss")
        .box((0.035, 0.10, 0.045), (0, -0.03, 0.0), BOOT, "gloss", rot=(15, 0, 0))
        .done()
    )
    (
        Part(K, "lance", hand_r, (0, 0, 0))
        .box((0.07, 0.11, 0.50), (0, 0.08, 0.10), METAL, "metal")
        .box((0.014, 0.03, 0.33), (0.022, 0.0864, 0.51), METAL_D, "metal")
        .box((0.014, 0.03, 0.33), (-0.022, 0.0864, 0.51), METAL_D, "metal")
        .cyl(0.008, 0.33, (0, 0.0864, 0.51), TEAL, "glow", rot=X90)
        .box((0.05, 0.08, 0.12), (0, 0.06, -0.20), BOOT, "gloss")
        .box((0.035, 0.10, 0.045), (0, -0.03, 0.0), BOOT, "gloss", rot=(15, 0, 0))
        .box((0.04, 0.06, 0.08), (0, 0.0, 0.18), TEAL, "glow")
        .done()
    )


def build():
    kit.new_scene()
    root = kit.root(K)
    hips, chest = body(root)
    head_and_hat(chest)
    hands = limbs(hips, chest)
    guns(hands["R"])
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/hero.glb"))
    a = ap.parse_args(argv)
    kit.export_glb(build(), Path(a.out))
    print("EXPORTED", a.out)
