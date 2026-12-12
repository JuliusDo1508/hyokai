"""Kani: an armoured king crab brute. A wide, spiked brick-red shell crusted with sea ice, two huge
frost-tipped claws carried in front like shields, six walking legs and coral eyes on stalks.

Rig (pose code: src/game/pose_foes2.ts): body > eye_L/R, arm_L/R > claw_L/R > pincer_L/R,
leg_{FL,ML,BL,FR,MR,BR}. Game axes, facing +Z, toes on y=0. Script written by a Claude worker.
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

K = "kani"
SHELL, SHELL_DK, RIM = H("c2452d"), H("7a2618"), H("e0703f")
BELLY, ICE, ICE_DK = H("ecdcc6"), H("eef3f5"), H("c9d3dc")
JOINT, SPIKE, CORAL = H("3a2a2a"), H("2a1d1d"), H("ff4a3d")
BODY_Y = 0.46
LEG_ROWS = {"F": 0.16, "M": -0.04, "B": -0.24}


def rot_to(v):
    return tuple(math.degrees(a) for a in Vector(v).to_track_quat("Y", "Z").to_euler())


def rod(p, a, b, r, col, code="matte", r2=None, segs=10):
    a, b = Vector(a), Vector(b)
    p.cyl(r, (b - a).length, (a + b) / 2, col, code, r2=r2, rot=rot_to(b - a), segs=segs)


def shell(root):
    p = Part(K, "body", root, (0, BODY_Y, 0))
    # carapace: a wide, low dome with a darker skirt and a pale belly plate
    p.sphere(1, (0, 0.06, -0.02), SHELL, squash=(0.6, 0.27, 0.48), segs=20, rings=12)
    p.sphere(1, (0, 0.0, -0.02), SHELL_DK, squash=(0.62, 0.17, 0.5), segs=20, rings=8)
    p.sphere(1, (0, -0.07, -0.02), BELLY, squash=(0.44, 0.12, 0.36), segs=16, rings=8)
    # front rim ridge with teeth, so the armoured face reads from above
    for i in range(9):
        a = math.radians(-60 + i * 15)
        x, z = math.sin(a) * 0.6, math.cos(a) * 0.49
        p.cyl(0.05, 0.13, (x, 0.06, z), RIM, "gloss", r2=0.004, rot=rot_to((x * 0.6, 0.55, z * 0.8)), segs=8)
    # spikes over the back and a crust of sea ice on the crown
    for x, z, h in [(0, 0.05, 0.16), (0.22, -0.02, 0.12), (-0.22, -0.02, 0.12), (0.12, -0.24, 0.12),
                    (-0.12, -0.24, 0.12), (0.34, 0.14, 0.09), (-0.34, 0.14, 0.09), (0, -0.36, 0.1)]:
        y = 0.06 + 0.27 * math.sqrt(max(0.0, 1 - (x / 0.6) ** 2 - ((z + 0.02) / 0.48) ** 2))
        p.cyl(0.045, h, (x, y + h * 0.4, z), SPIKE, "gloss", r2=0.003, segs=8)
    for x, z, s in [(0.1, -0.1, 0.17), (-0.18, 0.06, 0.13), (0.26, -0.18, 0.1), (-0.06, -0.3, 0.11)]:
        y = 0.06 + 0.25 * math.sqrt(max(0.0, 1 - (x / 0.6) ** 2 - ((z + 0.02) / 0.48) ** 2))
        p.sphere(s, (x, y, z), ICE, squash=(1, 0.32, 0.8), segs=10, rings=6)
        p.sphere(s * 0.55, (x + s * 0.3, y + 0.02, z - s * 0.2), ICE_DK, "gloss", squash=(1, 0.4, 1), segs=8, rings=5)
    # mouth plates under the front rim
    p.box((0.22, 0.08, 0.06), (0, -0.02, 0.44), JOINT, "metal")
    for s in (-1, 1):
        p.box((0.05, 0.1, 0.04), (s * 0.06, -0.06, 0.47), SHELL_DK, rot=(10, 0, s * 8))
    return p.done()


def eyes(body):
    for sd, s in (("L", 1), ("R", -1)):
        p = Part(K, f"eye_{sd}", body, (s * 0.14, 0.2, 0.36))
        rod(p, (0, 0, 0), (s * 0.03, 0.17, 0.04), 0.028, SHELL_DK)
        p.sphere(0.06, (s * 0.03, 0.2, 0.05), JOINT, "metal", segs=10, rings=6)
        p.sphere(0.046, (s * 0.03, 0.21, 0.085), CORAL, "glow", squash=(1, 1, 0.7), segs=10, rings=6)
        p.done()


def claws(body):
    for sd, s in (("L", 1), ("R", -1)):
        arm = Part(K, f"arm_{sd}", body, (s * 0.4, 0.0, 0.3))
        arm.sphere(0.09, (0, 0, 0), JOINT, "metal", segs=10, rings=6)
        rod(arm, (0, 0, 0), (s * 0.12, 0.06, 0.24), 0.075, SHELL, r2=0.085)
        rod(arm, (s * 0.04, 0.02, 0.08), (s * 0.1, 0.05, 0.2), 0.08, SHELL_DK)
        arm.sphere(0.08, (s * 0.12, 0.06, 0.26), JOINT, "metal", segs=10, rings=6)
        armo = arm.done()
        claw = Part(K, f"claw_{sd}", armo, (s * 0.12, 0.06, 0.28))
        # the big palm: a heavy wedge carried in front, frost crusted on top
        claw.sphere(1, (s * 0.02, 0.02, 0.18), SHELL, squash=(0.2, 0.17, 0.27), segs=16, rings=10)
        claw.sphere(1, (s * 0.02, 0.15, 0.16), ICE, squash=(0.13, 0.06, 0.17), segs=12, rings=6)
        for k in range(3):
            claw.cyl(0.035, 0.1, (s * (0.1 - k * 0.04), 0.17, 0.06 + k * 0.1), SPIKE, "gloss", r2=0.003, segs=6)
        # fixed upper finger, tipped in white enamel
        rod(claw, (s * -0.03, 0.06, 0.34), (s * -0.06, 0.04, 0.58), 0.07, SHELL, r2=0.04)
        rod(claw, (s * -0.06, 0.04, 0.56), (s * -0.07, 0.02, 0.66), 0.04, BELLY, "gloss", r2=0.006)
        clawo = claw.done()
        pin = Part(K, f"pincer_{sd}", clawo, (s * 0.07, -0.05, 0.32))
        rod(pin, (0, 0, 0), (s * 0.0, -0.02, 0.22), 0.06, SHELL_DK, r2=0.035)
        rod(pin, (s * 0.0, -0.02, 0.2), (s * -0.02, -0.01, 0.3), 0.034, BELLY, "gloss", r2=0.005)
        pin.done()


def legs(body):
    root_y = -0.04
    for row, z in LEG_ROWS.items():
        for sd, s in (("L", 1), ("R", -1)):
            p = Part(K, f"leg_{row}{sd}", body, (s * 0.46, root_y, z))
            splay = {"F": 0.16, "M": 0.0, "B": -0.18}[row]
            knee = Vector((s * 0.3, 0.16, splay * 0.6))
            toe = Vector((s * 0.5, -(BODY_Y + root_y), splay))
            p.sphere(0.06, (0, 0, 0), JOINT, "metal", segs=10, rings=6)
            rod(p, (0, 0, 0), knee, 0.055, SHELL, r2=0.05)
            p.sphere(0.055, knee, SHELL_DK, segs=10, rings=6)
            rod(p, knee, knee + (toe - knee) * 0.7, 0.048, SHELL, r2=0.04)
            rod(p, knee + (toe - knee) * 0.7, toe, 0.04, SPIKE, "gloss", r2=0.006)
            p.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    body = shell(root)
    eyes(body)
    claws(body)
    legs(body)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/kani.glb"))
    args = ap.parse_args(argv)
    kit.export_glb(build(), Path(args.out))
    print("EXPORTED", args.out)
