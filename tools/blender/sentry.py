"""Sentry: a lighthouse gun turret. A squat, tapered lighthouse tower in red and white bands stands on a
bolted gunmetal floor plate with buttress fins; on top sits the rotating lamp house: a banded drum with a
big coral-red lamp lens on its front, flanked by twin cannons that come out of the drum front,
a white gallery deck with a black rail, a glowing lantern in a black cage and a red domed roof.

Run: python -m tools.blender.run tools/blender/sentry.py --out public/assets/models/sentry.glb
Shapes use game axes: x = the model's left, y up, z forward. Every part's origin is the original
joint (numbers copied from .placeholder/public/assets/models/sentry.glb); only the shapes changed.
The game turns `base` (whole tower), turns and nods `head` (lamp house), swivels `eye` a little while
asleep and kicks each `barrel_*` back 0.09 along z when it fires, so each moving piece lives in its part:
the eye lens sits low on the drum, below its joint (a yaw about the joint slides it along the drum face),
and each barrel's axis runs at x = +-0.17 (where src/game/foes.ts spawns the sentry's bullets), its rear
sunk into a sleeve on the drum front (on `head`) so the recoil slides it in and out.
"""
import argparse
import math
import sys
from pathlib import Path

from mathutils import Matrix, Vector

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

import bmesh  # noqa: E402

from tools.blender import kit  # noqa: E402
from tools.blender.kit import Part, hex_rgb as H  # noqa: E402

K = "sentry"
# Own identity: lighthouse red and white bands, black lantern cage.
RED, WHITE, CAGE = H("c62f2f"), H("f3efe6"), H("1f2226")
# Shared enemy cues.
METAL, DARK = H("3b3f47"), H("26282d")
FROST, CORAL = H("dfeef5"), H("ff4a3d")
X90 = (90, 0, 0)

# Numbers copied verbatim from the original model.
OFFSETS = {
    "base": (0, 0.36000001430511475, 0),
    "head": (0, 0.25, 0),
    "eye": (0, 0.35499995946884155, 0.11999999731779099),
    "barrel_L": (0.07500000298023224, 0.13499999046325684, 0.41999998688697815),
    "barrel_R": (-0.07500000298023224, 0.13499999046325684, 0.41999998688697815),
}
PARENT = {"base": None, "head": "base", "eye": "head", "barrel_L": "head", "barrel_R": "head"}


def joint_world(name):
    """A part's joint in model space: its offset plus its parents' offsets."""
    v = Vector(OFFSETS[name])
    while PARENT[name]:
        name = PARENT[name]
        v += Vector(OFFSETS[name])
    return v


class W:
    """Wraps a Part so shapes are placed in model (world) coordinates; it subtracts the joint."""

    def __init__(self, name, parent):
        self.p = Part(K, name, parent, OFFSETS[name])
        self.j = joint_world(name)

    def at(self, v):
        return tuple(Vector(v) - self.j)

    def box(self, size, at, c, code="matte", rot=(0, 0, 0)):
        self.p.box(size, self.at(at), c, code, rot=rot)

    def cyl(self, r, y0, y1, c, code="matte", r2=None, x=0.0, z=0.0, segs=16):
        """Upright cylinder (cone with r2) from height y0 to y1, axis at (x, z)."""
        self.p.cyl(r, y1 - y0, self.at((x, (y0 + y1) / 2, z)), c, code, r2=r2, segs=segs)

    def zcyl(self, r, z0, z1, x, y, c, code="matte", r2=None, segs=14):
        """Cylinder lying along +z from z0 to z1 (r at z0, r2 at z1), axis at (x, y)."""
        # cyl runs along +y with r at the bottom; turned +90 about x, +y goes to +z.
        self.p.cyl(r, z1 - z0, self.at((x, y, (z0 + z1) / 2)), c, code, r2=r2, rot=X90, segs=segs)

    def sphere(self, r, at, c, code="matte", squash=(1, 1, 1), rot=(0, 0, 0), segs=12, rings=8):
        self.p.sphere(r, self.at(at), c, code, squash=squash, rot=rot, segs=segs, rings=rings)

    def done(self):
        return self.p.done()


def polar(r, a):
    """Point at radius r and angle a (degrees, 0 = front +z, 90 = the model's left +x) in the floor plane."""
    t = math.radians(a)
    return r * math.sin(t), r * math.cos(t)


def tube(w, r_out, r_in, y0, y1, c, code="matte", n=16, at=None, rot=(0, 0, 0)):
    """A flat ring (thick-walled tube) along +y from y0 to y1; `at`/`rot` move a ring made at the origin."""
    prof = [(r_out, y0), (r_out, y1), (r_in, y1), (r_in, y0)]
    rings = []
    verts = []
    for r, y in prof:
        ring = [w.p.bm.verts.new((r * math.cos(i * math.tau / n), y, r * math.sin(i * math.tau / n))) for i in range(n)]
        rings.append(ring)
        verts += ring
    faces = []
    for a, b in zip(rings, rings[1:] + rings[:1]):
        for i in range(n):
            k = (i + 1) % n
            faces.append(w.p.bm.faces.new((a[i], a[k], b[k], b[i])))
    bmesh.ops.recalc_face_normals(w.p.bm, faces=faces)
    w.p._finish(verts, w.at(at if at else (0, 0, 0)), c, code, rot, False)


def fin(w, a, profile, t, c, code="metal"):
    """A buttress fin: a flat prism with `profile` [(radius, y), ...] standing radially at angle a."""
    side = []
    for s in (-1, 1):
        side.append([w.p.bm.verts.new((s * t / 2, y, r)) for r, y in profile])
    n = len(profile)
    faces = [w.p.bm.faces.new(side[0]), w.p.bm.faces.new(list(reversed(side[1])))]
    for i in range(n):
        k = (i + 1) % n
        faces.append(w.p.bm.faces.new((side[0][i], side[1][i], side[1][k], side[0][k])))
    bmesh.ops.recalc_face_normals(w.p.bm, faces=faces)
    w.p._finish(side[0] + side[1], w.at((0, 0, 0)), c, code, (0, a, 0), False)


def frost(w, at, r, a, normal=(0, 1, 0), squash=(1, 0.2, 0.55)):
    """A small flat patch of frost lying on a top surface, stretched along the ring it sits on (angle a),
    and tilted to `normal` on a slope."""
    n = Vector(normal).normalized()
    t = Vector((math.cos(math.radians(a)), 0, -math.sin(math.radians(a))))  # tangent of the ring at a
    t = (t - n * t.dot(n)).normalized()
    m = Matrix((t, n, t.cross(n))).transposed()
    rot = tuple(math.degrees(v) for v in m.to_euler("XYZ"))
    w.sphere(r, at, FROST, "matte", squash=squash, rot=rot, segs=10, rings=5)


# ---- the tower ----------------------------------------------------------------------------------------
PLATE_R, PLATE_TOP = 0.55, 0.07
T_Y0, T_Y1, T_R0, T_R1 = 0.07, 0.535, 0.43, 0.28  # tapered tower: bottom/top height and radius


def tower_r(y):
    return T_R0 + (T_R1 - T_R0) * (y - T_Y0) / (T_Y1 - T_Y0)


def on_tower(a, y, out=0.0):
    """A point on the tower's skin at angle a and height y, pushed `out` along the surface normal."""
    x, z = polar(tower_r(y) + out, a)
    return (x, y, z)


def base(root):
    b = W("base", root)
    # Bolted floor plate with a chamfered top edge and a dark underside lip.
    b.cyl(PLATE_R + 0.005, 0.0, 0.02, DARK, "metal", segs=24)
    b.cyl(PLATE_R, 0.02, PLATE_TOP, METAL, "metal", r2=PLATE_R - 0.02, segs=24)
    for i in range(12):
        x, z = polar(0.495, 15 + i * 30)
        b.cyl(0.026, PLATE_TOP - 0.004, PLATE_TOP + 0.022, DARK, "metal", x=x, z=z, segs=6)
    # Tapered tower in three bold bands: red, white, red.
    bands = [(T_Y0, 0.25, RED), (0.25, 0.39, WHITE), (0.39, 0.505, RED)]
    for y0, y1, c in bands:
        b.cyl(tower_r(y0), y0, y1, c, r2=tower_r(y1), segs=16)
    # Raised red lip at the tower top, then the dark neck the lamp house turns on.
    b.cyl(T_R1 + 0.03, 0.505, T_Y1, RED, segs=16)
    b.cyl(0.2, T_Y1, 0.607, DARK, "metal", segs=16)
    for i in range(8):
        x, z = polar(0.2, 22.5 + i * 45)
        b.box((0.035, 0.07, 0.03), (x, 0.571, z), METAL, "metal", rot=(0, 22.5 + i * 45, 0))
    # Eight gunmetal buttress fins brace the tower onto the plate.
    for i in range(8):
        a = 22.5 + i * 45
        r_in = tower_r(0.26) - 0.03
        fin(b, a, [(r_in, PLATE_TOP - 0.005), (0.525, PLATE_TOP - 0.005), (0.525, 0.12), (r_in, 0.26)], 0.065, METAL)
    # Dark side grips on the upper red band, and rivet clusters on the lower one.
    for a in (60, 120, 240, 300):
        b.box((0.05, 0.09, 0.05), on_tower(a, 0.45, 0.012), DARK, "metal", rot=(0, a, 0))
    for a in (-42, 42, 180):
        for dy, da in ((0.0, -3.2), (0.0, 3.2), (0.045, 0.0)):
            b.sphere(0.02, on_tower(a + da, 0.15 + dy, 0.004), METAL, "metal", segs=8, rings=5)
    # Frost on the plate and on the tower's top lip.
    for a, r in ((-45, 0.06), (135, 0.05)):
        x, z = polar(0.485, a)
        frost(b, (x, PLATE_TOP + 0.004, z), r, a)
    for a, r in ((-25, 0.075), (80, 0.06), (170, 0.07), (255, 0.06)):
        x, z = polar(T_R1 - 0.005, a)
        frost(b, (x, T_Y1 + 0.002, z), r, a)
    return b.done()


# ---- the lamp house -----------------------------------------------------------------------------------
DRUM_R, DRUM_Y0, DRUM_MID, DRUM_Y1 = 0.27, 0.64, 0.765, 0.845
DECK_R, DECK_Y = 0.305, 0.87
GUN_X, GUN_Y = 0.17, 0.765  # barrel axes; as high as the drum allows under the deck
EYE_Y, EYE_Z = GUN_Y, DRUM_R


def head(b):
    h = W("head", b)
    # Turntable ring, then the drum: white below, red above, and a white gallery deck on top.
    h.cyl(0.215, 0.6, DRUM_Y0, DARK, "metal", segs=16)
    h.cyl(DRUM_R + 0.012, DRUM_Y0, DRUM_Y0 + 0.03, WHITE, segs=16)
    h.cyl(DRUM_R, DRUM_Y0 + 0.03, DRUM_MID, WHITE, segs=16)
    h.cyl(DRUM_R, DRUM_MID, DRUM_Y1, RED, segs=16)
    h.cyl(DECK_R, DRUM_Y1, DECK_Y, WHITE, segs=20)
    # Gallery rail: black posts and two rings, low enough to show the lantern behind it.
    for i in range(12):
        x, z = polar(DECK_R - 0.02, 15 + i * 30)
        h.box((0.018, 0.055, 0.018), (x, DECK_Y + 0.027, z), CAGE, "metal", rot=(0, 15 + i * 30, 0))
    tube(h, DECK_R - 0.008, DECK_R - 0.032, DECK_Y + 0.045, DECK_Y + 0.06, CAGE, "metal", n=20)
    tube(h, DECK_R - 0.012, DECK_R - 0.028, DECK_Y + 0.02, DECK_Y + 0.028, CAGE, "metal", n=20)
    # Lantern: glowing glass in a black cage, on a black plinth.
    gl0, gl1 = DECK_Y + 0.018, 1.012
    h.cyl(0.19, DECK_Y, gl0, CAGE, "metal", segs=16)
    h.cyl(0.165, gl0, gl1, CORAL, "glow", segs=16)
    for i in range(8):
        a = 22.5 + i * 45
        x, z = polar(0.168, a)
        h.box((0.026, gl1 - gl0, 0.022), (x, (gl0 + gl1) / 2, z), CAGE, "metal", rot=(0, a, 0))
    tube(h, 0.185, 0.155, gl0 + 0.05, gl0 + 0.062, CAGE, "metal", n=16)
    h.cyl(0.19, gl1, gl1 + 0.016, CAGE, "metal", segs=16)
    # Red domed roof with a ball-and-spike finial (top at the original's height, 1.168).
    r0, ry0, ry1 = 0.225, gl1 + 0.016, gl1 + 0.058
    h.cyl(r0, ry0, ry1, RED, "gloss", r2=0.11, segs=16)
    h.sphere(0.11, (0, ry1, 0), RED, "gloss", squash=(1, 0.4, 1), segs=16, rings=8)
    h.cyl(0.026, ry1 + 0.033, ry1 + 0.056, DARK, "metal", segs=10)
    h.sphere(0.022, (0, ry1 + 0.067, 0), RED, "gloss", segs=10, rings=6)
    h.cyl(0.009, ry1 + 0.08, 1.168, RED, "gloss", r2=0.003, segs=8)
    # Gun sleeves in the drum front: the barrels slide in and out of them.
    for sx in (1, -1):
        x = sx * GUN_X
        h.zcyl(0.06, 0.12, 0.25, x, GUN_Y, DARK, "metal", segs=14)
        h.zcyl(0.066, 0.232, 0.256, x, GUN_Y, METAL, "metal", segs=14)
    # Thin frost along the roof's eave (kept to the rim so the red roof still reads from above).
    k = (r0 - 0.11) / (ry1 - ry0)  # run over rise of the roof cone
    for a, r in ((-30, 0.075), (165, 0.065)):
        rr = r0 - 0.018
        x, z = polar(rr, a)
        nx, nz = polar(1.0 / k, a)
        frost(h, (x, ry0 + (r0 - rr) / k, z), r, a, normal=(nx, 1, nz), squash=(1, 0.18, 0.28))
    return h.done()


def eye(h):
    e = W("eye", h)
    # A big lamp lens in a bolted gunmetal bezel on the drum front, between the two cannons.
    z = EYE_Z
    e.zcyl(0.07, z - 0.03, z + 0.005, 0, EYE_Y, DARK, "metal", segs=16)
    tube(e, 0.079, 0.057, -0.025, 0.025, METAL, "metal", n=16, at=(0, EYE_Y, z + 0.02), rot=X90)
    e.sphere(0.06, (0, EYE_Y, z + 0.012), CORAL, "glow", squash=(1, 1, 0.5), segs=16, rings=8)
    for i in range(6):
        a = math.radians(30 + i * 60)
        e.sphere(0.008, (0.068 * math.cos(a), EYE_Y + 0.068 * math.sin(a), z + 0.046), DARK, "metal", segs=6, rings=4)
    return e.done()


def barrel(h, side, s):
    g = W(f"barrel_{side}", h)
    x = s * GUN_X
    # Rear sits inside the drum sleeve; gunmetal barrel; dark cooling jacket; muzzle with a coral glow.
    g.zcyl(0.04, 0.04, 0.62, x, GUN_Y, METAL, "metal", segs=14)
    g.zcyl(0.05, 0.27, 0.45, x, GUN_Y, DARK, "metal", segs=14)
    for zz in (0.3, 0.42):
        g.zcyl(0.054, zz - 0.012, zz + 0.012, x, GUN_Y, METAL, "metal", segs=14)
    g.zcyl(0.054, 0.6, 0.68, x, GUN_Y, DARK, "metal", segs=14)
    tube(g, 0.054, 0.034, -0.006, 0.006, METAL, "metal", n=14, at=(x, GUN_Y, 0.68), rot=X90)
    g.zcyl(0.035, 0.67, 0.688, x, GUN_Y, CORAL, "glow", segs=14)
    return g.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    b = base(root)
    h = head(b)
    eye(h)
    barrel(h, "L", 1)
    barrel(h, "R", -1)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/sentry.glb"))
    a = ap.parse_args(argv)
    kit.export_glb(build(), Path(a.out))
    print("EXPORTED", a.out)
