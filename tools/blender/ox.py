"""Ox: a heavy walking anglerfish mech. The body is one big dark-brown anglerfish head with an open,
underbitten mouth full of bone-white fangs and a coral glow in the throat; a segmented lure stalk arches
forward from the top of the head to a caged coral lamp. Thick gunmetal legs, brown armour plates, a
claw on the left arm (the two pincers are jaw_I and jaw_O, with jagged teeth) and a gatling cannon on
the right arm.

Run: python -m tools.blender.run tools/blender/ox.py --out public/assets/models/ox.glb
Shapes use game axes: x = the model's left, y up, z forward. Every part's origin is the original
joint (numbers copied from .placeholder/public/assets/models/ox.glb); only the shapes changed.
The claw and cannon hang down at rest: the pose code swings them forward when the ox aims.
The game spawns the ox's shots on its centreline, 0.85 ahead at y 1.75 (src/game/foes.ts: radius
ahead of the foe), which the right-arm cannon cannot reach with the original joints, so a throat
cannon (gunmetal ring, coral glow) sits on the centreline at the front of the mouth.
"""
import argparse
import math
import sys
from pathlib import Path

from mathutils import Vector

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

import bmesh  # noqa: E402

from tools.blender import kit  # noqa: E402
from tools.blender.kit import Part, hex_rgb as H  # noqa: E402

K = "ox"
# Own identity: dark anglerfish brown enamel, charcoal trim, bone-white teeth.
BROWN, CHAR, BONE = H("4b3426"), H("2b2725"), H("ece4d2")
MAW = H("4a1c1a")  # dark red inside of the mouth
BARN = H("bfb3a0")  # duller bone for barnacles, so they don't read as teeth or frost
# Shared enemy cues.
METAL, DARK = H("3b3f47"), H("26282d")
FROST, CORAL = H("dfeef5"), H("ff4a3d")
X90 = (90, 0, 0)
Z90 = (0, 0, 90)

# Numbers copied verbatim from the original model.
OFFSETS = {
    "hips": (0, 1.2200000286102295, 0),
    "body": (0, 0.13999998569488525, 0),
    "upperarm_L": (0.800000011920929, 0.8600000143051147, 0),
    "forearm_L": (0, -0.6000000238418579, 0),
    "hand_L": (0, -0.5399999618530273, 0),
    "jaw_I": (-0.07999998331069946, -0.11000001430511475, 0),
    "jaw_O": (0.07999998331069946, -0.11000001430511475, 0),
    "upperarm_R": (-0.800000011920929, 0.8600000143051147, 0),
    "forearm_R": (0, -0.6000000238418579, 0),
    "cannon": (0, -0.5399999618530273, 0),
    "thigh_L": (0.30000001192092896, -0.040000081062316895, 0),
    "shin_L": (0, -0.4599999189376831, 0),
    "foot_L": (0, -0.5, 0),
    "thigh_R": (-0.30000001192092896, -0.040000081062316895, 0),
    "shin_R": (0, -0.4599999189376831, 0),
    "foot_R": (0, -0.5, 0),
}


def part(name, parent):
    return Part(K, name, parent, OFFSETS[name])


def _rot(v):
    """Euler angles (degrees) that turn +y onto the direction v."""
    return tuple(math.degrees(t) for t in Vector(v).to_track_quat("Y", "Z").to_euler())


def seg(p, a, b, r, c, code="matte", r2=None, segs=12, extra=0.0):
    """A cylinder (or cone) from local point a to b; r at a, r2 at b."""
    v = Vector(b) - Vector(a)
    p.cyl(r, v.length + extra, (Vector(a) + Vector(b)) / 2, c, code, r2=r2, rot=_rot(v), segs=segs)


def bar(p, a, b, w, d, c, code="matte"):
    """A rectangular bar from a to b: w across (in x/y), d deep (in z)."""
    v = Vector(b) - Vector(a)
    p.box((w, v.length, d), (Vector(a) + Vector(b)) / 2, c, code, rot=_rot(v))


def disc(p, at, d, r, h, c, code="matte", segs=12):
    """A short cylinder centred on `at` whose axis points along d."""
    p.cyl(r, h, at, c, code, rot=_rot(d), segs=segs)


def loft(p, sections, c, code="matte", n=12, smooth=True):
    """Join elliptical rings (x, y, z, half-width, half-depth) into a closed surface."""
    circle = [(math.cos(i * math.tau / n + math.pi / n), math.sin(i * math.tau / n + math.pi / n)) for i in range(n)]
    rings, verts = [], []
    for x, y, z, w, d in sections:
        ring = [p.bm.verts.new((x + a * w, y, z + b * d)) for a, b in circle]
        rings.append(ring)
        verts += ring
    faces = [p.bm.faces.new(list(reversed(rings[0])))]
    for lo, hi in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            faces.append(p.bm.faces.new((lo[i], lo[j], hi[j], hi[i])))
    faces.append(p.bm.faces.new(rings[-1]))
    bmesh.ops.recalc_face_normals(p.bm, faces=faces)
    p._finish(verts, (0, 0, 0), c, code, (0, 0, 0), smooth)
    return p


def band(p, x, y, z, w, d, h, c=CHAR, code="matte", n=16):
    """A thin flat ring (a trim stripe) of half-width w, half-depth d and height h."""
    loft(p, [(x, y - h / 2, z, w, d), (x, y + h / 2, z, w, d)], c, code, n, smooth=n > 8)


def frost(p, at, r, squash=(1, 0.22, 0.8)):
    """A small flat patch of frost lying on a top surface."""
    p.sphere(r, at, FROST, "matte", squash=squash, segs=10, rings=5)


def barnacle(p, at, d, r):
    """A little volcano-shaped barnacle growing out along d, with a dark hole on top."""
    d = Vector(d).normalized()
    a = Vector(at)
    seg(p, a - d * 0.01, a + d * r * 0.75, r, BARN, "matte", r2=r * 0.7, segs=8)
    disc(p, a + d * r * 0.75, d, r * 0.45, 0.012, CHAR, segs=8)


def tooth(p, base, tip, r):
    seg(p, base, tip, r, BONE, "gloss", r2=0.004, segs=8)


# --------------------------------------------------------------------------------------------
def hips(root):
    hp = part("hips", root)
    # Gunmetal pelvis block, a dark waist ring the head sits on, and big hip sockets.
    hp.box((0.5, 0.22, 0.38), (0, -0.07, 0), METAL, "metal")
    hp.cyl(0.25, 0.16, (0, 0.06, 0), DARK, "metal", segs=14)
    for s in (-1, 1):
        hp.cyl(0.13, 0.16, (s * 0.3, -0.04, 0), DARK, "metal", rot=Z90, segs=12)
        # Brown hip plates outside the sockets.
        hp.box((0.05, 0.2, 0.28), (s * 0.385, -0.06, 0), BROWN, "gloss", rot=(0, 0, s * 6))
    # Brown front and back plates with charcoal edges.
    hp.box((0.32, 0.18, 0.06), (0, -0.1, 0.21), BROWN, "gloss", rot=(-10, 0, 0))
    hp.box((0.33, 0.03, 0.066), (0, -0.18, 0.225), CHAR, rot=(-10, 0, 0))
    hp.box((0.32, 0.16, 0.05), (0, -0.09, -0.21), BROWN, "gloss", rot=(10, 0, 0))
    return hp.done()


def body(hp):
    b = part("body", hp)
    # The anglerfish head: one big dark-brown egg, flatter on top so it reads from above.
    loft(b, [
        (0, -0.06, -0.02, 0.30, 0.26),
        (0, 0.10, 0.0, 0.47, 0.39),
        (0, 0.30, 0.0, 0.57, 0.44),
        (0, 0.60, -0.02, 0.61, 0.42),
        (0, 0.92, -0.02, 0.61, 0.45),
        (0, 1.16, -0.04, 0.56, 0.43),
        (0, 1.34, -0.06, 0.44, 0.35),
        (0, 1.44, -0.07, 0.27, 0.22),
        (0, 1.48, -0.07, 0.08, 0.07),
    ], BROWN, "gloss", n=16)
    # Jutting lower jaw (an underbite), with a charcoal seam across it.
    loft(b, [
        (0, 0.08, 0.05, 0.44, 0.37),
        (0, 0.24, 0.07, 0.55, 0.46),
        (0, 0.42, 0.08, 0.6, 0.48),
        (0, 0.50, 0.08, 0.6, 0.47),
        (0, 0.53, 0.08, 0.57, 0.45),
    ], BROWN, "gloss", n=16)
    band(b, 0, 0.515, 0.08, 0.605, 0.475, 0.03)
    # Overhanging upper jaw (the brow over the mouth), with a charcoal lip.
    loft(b, [
        (0, 0.90, 0.03, 0.6, 0.5),
        (0, 0.98, 0.02, 0.62, 0.5),
        (0, 1.08, 0.0, 0.6, 0.47),
    ], BROWN, "gloss", n=16)
    band(b, 0, 0.915, 0.03, 0.605, 0.505, 0.03)
    # Inside of the mouth: dark red, a dark tongue, and a throat cannon on the centreline: a gunmetal
    # ring round a coral glow. The game spawns the ox's shots on the centreline just ahead of it.
    b.sphere(1.0, (0, 0.72, 0.16), MAW, "matte", squash=(0.5, 0.24, 0.3), segs=16, rings=10)
    b.sphere(1.0, (0, 0.535, 0.1), MAW, "matte", squash=(0.5, 0.025, 0.4), segs=16, rings=6)
    b.cyl(0.15, 0.06, (0, 0.68, 0.445), METAL, "metal", rot=X90, segs=16)
    b.cyl(0.115, 0.064, (0, 0.68, 0.447), DARK, "metal", rot=X90, segs=16)
    b.sphere(0.1, (0, 0.68, 0.46), CORAL, "glow", squash=(1, 1, 0.55), segs=14, rings=8)
    # Jagged fangs: long canines at the corners, short ones between, top and bottom interleaved.
    upper = [(-64, 0.16), (-48, 0.27), (-32, 0.12), (-16, 0.19), (0, 0.11),
             (16, 0.19), (32, 0.12), (48, 0.27), (64, 0.16)]
    for deg, ln in upper:
        t = math.radians(deg)
        base = Vector((0.555 * math.sin(t), 0.925, 0.03 + 0.46 * math.cos(t)))
        r = 0.05 if ln > 0.2 else 0.034
        tooth(b, base, base + Vector((0, -ln, -0.03)), r)
    lower = [(-70, 0.12), (-56, 0.24), (-40, 0.1), (-24, 0.15), (-8, 0.09),
             (8, 0.09), (24, 0.15), (40, 0.1), (56, 0.24), (70, 0.12)]
    for deg, ln in lower:
        t = math.radians(deg)
        base = Vector((0.54 * math.sin(t), 0.51, 0.08 + 0.43 * math.cos(t)))
        r = 0.048 if ln > 0.2 else 0.032
        tooth(b, base, base + Vector((0, ln, -0.04)), r)
    # Glowing eyes high on the head, in gunmetal sockets under a brown brow.
    for s in (-1, 1):
        d = Vector((s * math.sin(math.radians(38)), 0.3, math.cos(math.radians(38)))).normalized()
        c = Vector((s * 0.335, 1.13, 0.285))
        disc(b, c, d, 0.11, 0.12, METAL, "metal", segs=14)
        disc(b, c + d * 0.06, d, 0.085, 0.02, DARK, "metal", segs=14)
        b.sphere(0.072, c + d * 0.045, CORAL, "glow", segs=12, rings=8)
        b.sphere(0.13, c + Vector((0, 0.09, -0.03)), BROWN, "gloss", squash=(1.1, 0.45, 0.9), segs=12, rings=6)
    # Jaw hinges and the shoulder hubs, gunmetal.
    for s in (-1, 1):
        b.cyl(0.1, 0.05, (s * 0.6, 0.55, 0.06), METAL, "metal", rot=Z90, segs=14)
        b.cyl(0.05, 0.03, (s * 0.63, 0.55, 0.06), DARK, "metal", rot=Z90, segs=10)
        b.cyl(0.16, 0.18, (s * 0.62, 0.86, 0), METAL, "metal", rot=Z90, segs=14)
        b.cyl(0.11, 0.04, (s * 0.72, 0.86, 0), DARK, "metal", rot=Z90, segs=12)
    # Machinery on the back: a gunmetal box and two exhaust stacks.
    b.box((0.46, 0.42, 0.12), (0, 0.82, -0.43), METAL, "metal")
    b.box((0.36, 0.05, 0.13), (0, 0.72, -0.435), DARK, "metal")
    for s in (-1, 1):
        b.cyl(0.06, 0.48, (s * 0.17, 1.08, -0.45), DARK, "metal", segs=10)
        b.cyl(0.072, 0.05, (s * 0.17, 1.32, -0.45), METAL, "metal", segs=10)
        b.cyl(0.072, 0.04, (s * 0.17, 0.98, -0.45), METAL, "metal", segs=10)
    # Lure: gunmetal mount, a charcoal hose with gunmetal collars arching forward, caged coral lamp.
    b.cyl(0.1, 0.08, (-0.05, 1.43, -0.2), METAL, "metal", segs=12)
    stalk = [(-0.05, 1.46, -0.2), (-0.09, 1.62, -0.15), (-0.16, 1.73, -0.04), (-0.25, 1.77, 0.09),
             (-0.35, 1.74, 0.22), (-0.43, 1.66, 0.34), (-0.47, 1.58, 0.41)]
    for a, c in zip(stalk, stalk[1:]):
        seg(b, a, c, 0.04, CHAR, "matte", segs=8, extra=0.02)
    for pt in stalk[1:-1]:
        b.sphere(0.052, pt, METAL, "metal", segs=10, rings=6)
    lamp = Vector((-0.48, 1.47, 0.445))
    b.cyl(0.06, 0.06, lamp + Vector((0, 0.1, 0)), METAL, "metal", segs=10)
    b.sphere(0.1, lamp, CORAL, "glow", segs=14, rings=10)
    b.cyl(0.106, 0.02, lamp, DARK, "metal", segs=14)
    b.cyl(0.106, 0.02, lamp, DARK, "metal", rot=X90, segs=14)
    b.cyl(0.106, 0.02, lamp, DARK, "metal", rot=Z90, segs=14)
    b.sphere(0.026, lamp + Vector((0, -0.105, 0)), DARK, "metal", segs=8, rings=6)
    # Barnacle clusters on the cheeks and lower jaw sides.
    for s, pts in ((1, [(0.56, 0.3, 0.12), (0.5, 0.2, 0.28), (0.57, 0.4, -0.05)]),
                   (-1, [(-0.56, 0.32, -0.1), (-0.52, 0.2, -0.24), (-0.58, 1.0, -0.15)])):
        for i, (x, y, z) in enumerate(pts):
            barnacle(b, (x, y, z), (x, 0.1, z), 0.04 - 0.008 * i)
    barnacle(b, (0.2, 0.62, -0.42), (0.3, 0.1, -1), 0.035)
    # Frost on the top of the head and on the brow ledge.
    frost(b, (0.16, 1.43, -0.12), 0.13, squash=(1, 0.18, 0.75))
    frost(b, (-0.26, 1.36, 0.06), 0.09, squash=(1, 0.2, 0.7))
    frost(b, (0.12, 1.085, 0.44), 0.08, squash=(1, 0.18, 0.45))
    return b.done()


def arm(b, side, s):
    up = part(f"upperarm_{side}", b)
    up.sphere(0.15, (0, 0, 0), METAL, "metal", segs=12, rings=8)
    # Big brown shoulder pauldron with a charcoal rim.
    up.sphere(0.27, (s * 0.04, 0.16, 0), BROWN, "gloss", squash=(1, 0.78, 1.12), segs=16, rings=10)
    band(up, s * 0.04, 0.06, 0, 0.255, 0.285, 0.04, n=14)
    # Gunmetal piston upper arm under a brown sleeve plate, gunmetal elbow ball.
    up.cyl(0.095, 0.5, (0, -0.33, 0), DARK, "metal", segs=12)
    loft(up, [
        (0, -0.12, 0, 0.15, 0.15),
        (s * 0.01, -0.3, 0, 0.16, 0.16),
        (0, -0.45, 0, 0.13, 0.13),
    ], BROWN, "gloss", n=8, smooth=False)
    up.sphere(0.13, OFFSETS[f"forearm_{side}"], METAL, "metal", segs=12, rings=8)
    frost(up, (s * 0.1, 0.35, -0.06), 0.12, squash=(1, 0.16, 0.75))
    frost(up, (s * -0.02, 0.36, 0.06), 0.08, squash=(1, 0.16, 0.7))
    barnacle(up, (s * 0.3, 0.12, 0.06), (s, 0.2, 0.2), 0.035)
    barnacle(up, (s * 0.29, 0.08, -0.08), (s, 0.1, -0.3), 0.028)
    up = up.done()

    fo = part(f"forearm_{side}", up)
    loft(fo, [
        (0, -0.06, 0, 0.15, 0.15),
        (0, -0.18, 0, 0.175, 0.18),
        (0, -0.36, 0, 0.165, 0.17),
        (0, -0.44, 0, 0.14, 0.15),
    ], BROWN, "gloss", n=8, smooth=False)
    band(fo, 0, -0.25, 0, 0.178, 0.183, 0.035, n=8)
    fo.cyl(0.11, 0.1, (0, -0.48, 0), METAL, "metal", segs=12)
    return fo.done()


def claw(fo):
    hd = part("hand_L", fo)
    hd.cyl(0.13, 0.1, (0, -0.04, 0), METAL, "metal", segs=14)
    hd.box((0.28, 0.08, 0.15), (0, -0.11, 0), DARK, "metal")
    hd = hd.done()
    # Two curved brown pincers with jagged bone teeth on their inner edges; they open sideways.
    pts = [(0, 0), (0.12, -0.07), (0.19, -0.18), (0.2, -0.29), (0.15, -0.37), (0.03, -0.42)]
    widths = [0.1, 0.095, 0.085, 0.07, 0.05]
    depths = [0.16, 0.15, 0.13, 0.11, 0.08]
    for name, s in (("jaw_O", 1), ("jaw_I", -1)):
        j = part(name, hd)
        P = [Vector((s * x, y, 0)) for x, y in pts]
        for i, (a, c) in enumerate(zip(P, P[1:])):
            bar(j, a, c, widths[i], depths[i], BROWN, "gloss")
            if i:
                j.sphere(widths[i] / 2, a, BROWN, "gloss", squash=(1, 1, depths[i] / widths[i]), segs=10, rings=6)
        j.cyl(0.065, 0.2, (0, 0, 0), METAL, "metal", rot=X90, segs=12)
        j.cyl(0.03, 0.21, (0, 0, 0), DARK, "metal", rot=X90, segs=8)
        # Teeth point toward the middle of the claw.
        centre = Vector((-s * 0.08, -0.26, 0))
        for i in (1, 2, 3, 4):
            m = (P[i] + P[i + 1]) / 2 if i < 4 else P[i]
            n = (centre - m).normalized()
            base = m + n * widths[i] * 0.4
            ln = 0.07 if i % 2 else 0.045
            tooth(j, base, base + n * ln, 0.024)
        frost(j, (s * 0.1, -0.03, 0), 0.05, squash=(1, 0.3, 0.8))
        j.done()


def cannon(fo):
    g = part("cannon", fo)
    # Mount collar and a gunmetal receiver under a brown armour shroud (the shroud faces up when aiming).
    g.cyl(0.13, 0.12, (0, -0.02, 0), METAL, "metal", segs=14)
    g.box((0.28, 0.3, 0.28), (0, -0.2, 0), DARK, "metal")
    # Brown armour wraps the front (+z, which faces up when the ox aims) and the outer side.
    g.box((0.3, 0.28, 0.08), (0, -0.2, 0.15), BROWN, "gloss")
    g.box((0.07, 0.28, 0.3), (-0.15, -0.2, 0.0), BROWN, "gloss")
    g.box((0.31, 0.035, 0.09), (0, -0.33, 0.155), CHAR)
    g.box((0.08, 0.035, 0.31), (-0.155, -0.33, 0.0), CHAR)
    # Coral heat vents across the armour, readable from above when aiming.
    for y in (-0.13, -0.19, -0.25):
        g.box((0.19, 0.026, 0.02), (0.02, y, 0.19), CORAL, "glow")
    g.box((0.1, 0.2, 0.06), (0.06, -0.19, -0.16), METAL, "metal")
    # Three barrels in a clamp, then a perforated muzzle shroud with a glowing bore.
    for i in range(3):
        a = math.tau * i / 3 + math.pi / 6
        g.cyl(0.05, 0.24, (0.07 * math.cos(a), -0.45, 0.07 * math.sin(a)), DARK, "metal", segs=10)
    g.cyl(0.135, 0.045, (0, -0.38, 0), METAL, "metal", segs=14)
    g.cyl(0.14, 0.14, (0, -0.54, 0), METAL, "metal", segs=14)
    for i in range(8):
        a = math.tau * i / 8
        d = Vector((math.cos(a), 0, math.sin(a)))
        disc(g, Vector((0, -0.54, 0)) + d * 0.137, d, 0.026, 0.02, DARK, "metal", segs=8)
    g.cyl(0.1, 0.012, (0, -0.612, 0), DARK, "metal", segs=14)
    g.cyl(0.07, 0.014, (0, -0.615, 0), CORAL, "glow", segs=12)
    g.done()


def legs(hp):
    for side, s in (("L", 1), ("R", -1)):
        th = part(f"thigh_{side}", hp)
        th.sphere(0.13, (0, 0, 0), METAL, "metal", segs=12, rings=8)
        th.cyl(0.085, 0.46, (0, -0.23, 0), DARK, "metal", segs=12)
        loft(th, [
            (s * 0.01, -0.08, 0.01, 0.16, 0.17),
            (s * 0.015, -0.22, 0.015, 0.175, 0.185),
            (s * 0.01, -0.36, 0.01, 0.155, 0.165),
            (0, -0.4, 0, 0.13, 0.14),
        ], BROWN, "gloss", n=8, smooth=False)
        band(th, s * 0.012, -0.3, 0.012, 0.168, 0.178, 0.035, n=8)
        th.sphere(0.12, OFFSETS[f"shin_{side}"], METAL, "metal", segs=12, rings=8)
        th = th.done()

        sh = part(f"shin_{side}", th)
        # Brown knee pad with frost, a brown greave over a gunmetal shin, a gunmetal ankle.
        sh.box((0.22, 0.2, 0.09), (0, 0.0, 0.14), BROWN, "gloss", rot=(-10, 0, 0))
        sh.box((0.225, 0.03, 0.095), (0, -0.09, 0.16), CHAR, rot=(-10, 0, 0))
        frost(sh, (0, 0.1, 0.13), 0.08, squash=(1, 0.22, 0.6))
        sh.cyl(0.08, 0.46, (0, -0.26, 0), DARK, "metal", segs=12)
        loft(sh, [
            (0, -0.1, 0.01, 0.15, 0.16),
            (0, -0.24, 0.02, 0.165, 0.18),
            (0, -0.37, 0.02, 0.155, 0.17),
            (0, -0.42, 0.01, 0.13, 0.15),
        ], BROWN, "gloss", n=8, smooth=False)
        band(sh, 0, -0.33, 0.02, 0.162, 0.176, 0.03, n=8)
        sh.cyl(0.09, 0.22, OFFSETS[f"foot_{side}"], METAL, "metal", rot=Z90, segs=12)
        sh = sh.done()

        ft = part(f"foot_{side}", sh)
        # Wide wedge foot: charcoal sole, brown upper sloping to the toe, gunmetal ankle block.
        ft.box((0.44, 0.05, 0.6), (0, -0.193, 0.08), CHAR)
        ft.box((0.38, 0.12, 0.44), (0, -0.11, 0.02), BROWN, "gloss")
        ft.box((0.36, 0.08, 0.2), (0, -0.14, 0.28), BROWN, "gloss", rot=(20, 0, 0))
        ft.box((0.24, 0.12, 0.22), (0, -0.03, -0.02), METAL, "metal")
        frost(ft, (s * 0.03, -0.05, 0.16), 0.08, squash=(1, 0.18, 0.7))
        ft.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    hp = hips(root)
    b = body(hp)
    fl = arm(b, "L", 1)
    claw(fl)
    fr = arm(b, "R", -1)
    cannon(fr)
    legs(hp)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/ox.glb"))
    a = ap.parse_args(argv)
    kit.export_glb(build(), Path(a.out))
    print("EXPORTED", a.out)
