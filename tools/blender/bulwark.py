"""Bulwark: a riot diver in heavy copper diving armour with brass trim, a round copper helmet with a
coral-red glowing faceplate, a dark iron submarine-hatch shield on the left arm and an arm cannon on the right.

Run: python -m tools.blender.run tools/blender/bulwark.py --out public/assets/models/bulwark.glb
Shapes use game axes: x = the model's left, y up, z forward. Every part's origin is the original
joint (numbers copied from .placeholder/public/assets/models/bulwark.glb); only the shapes changed.
The shield stays in front of the body as in the original, so gameplay hit sizes are unchanged.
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

K = "bulwark"
# Own identity: old copper diving armour, brass trim, dark iron hatch with a copper rim.
COPPER, COPPER_D = H("b8693a"), H("8a4a28")
BRASS, IRON = H("c9a24a"), H("4a4f57")
# Shared enemy cues.
METAL, DARK = H("3b3f47"), H("26282d")
FROST, CORAL = H("dfeef5"), H("ff4a3d")
X90 = (90, 0, 0)
Z90 = (0, 0, 90)

# Numbers copied verbatim from the original model.
OFFSETS = {
    "pelvis": (0, 1.059999942779541, 0),
    "torso": (0, 0.10000002384185791, 0.009999999776482582),
    "head": (0, 0.6399999856948853, 0.1599999964237213),
    "upperarm_L": (0.4099999964237213, 0.5099999904632568, 0.06000000238418579),
    "forearm_L": (0.06999999284744263, -0.3700000047683716, 0.15000000596046448),
    "hand_L": (-0.2799999713897705, -0.07999992370605469, 0.24000000953674316),
    "shield": (-0.2799999713897705, -0.07999992370605469, 0.24000000953674316),
    "upperarm_R": (-0.4099999964237213, 0.5099999904632568, 0.06000000238418579),
    "forearm_R": (-0.06000000238418579, -0.3999999761581421, 0.009999997913837433),
    "hand_R": (0.02000001072883606, -0.12000000476837158, 0.3500000238418579),
    "gun": (0, 0, 0),
    "thigh_L": (0.18000000715255737, -0.039999961853027344, 0),
    "shin_L": (0, -0.45499998331069946, 0.014999999664723873),
    "foot_L": (0, -0.4449999928474426, -0.014999999664723873),
    "thigh_R": (-0.18000000715255737, -0.039999961853027344, 0),
    "shin_R": (0, -0.45499998331069946, 0.014999999664723873),
    "foot_R": (0, -0.4449999928474426, -0.014999999664723873),
}


def part(name, parent):
    return Part(K, name, parent, OFFSETS[name])


def _rot_to(a, b):
    v = Vector(b) - Vector(a)
    return v, tuple(math.degrees(t) for t in v.to_track_quat("Y", "Z").to_euler())


def seg(p, a, b, r, c, code="matte", r2=None, segs=12, extra=0.0):
    """A cylinder (or cone) from local point a to b; r at a, r2 at b."""
    v, rot = _rot_to(a, b)
    p.cyl(r, v.length + extra, (Vector(a) + Vector(b)) / 2, c, code, r2=r2, rot=rot, segs=segs)


def bar(p, a, b, w, d, c, code="matte"):
    """A rectangular strap or bar between two local points."""
    v, rot = _rot_to(a, b)
    p.box((w, v.length, d), (Vector(a) + Vector(b)) / 2, c, code, rot=rot)


def loft(p, sections, c, code="matte", n=12):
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
    p._finish(verts, (0, 0, 0), c, code, (0, 0, 0), True)
    return p


def rrect(cx, cy, w, h, r, k=4):
    """Counter-clockwise outline (seen from +z) of a rounded rectangle."""
    pts = []
    corners = ((cx + w / 2 - r, cy + h / 2 - r, 0), (cx - w / 2 + r, cy + h / 2 - r, 90),
               (cx - w / 2 + r, cy - h / 2 + r, 180), (cx + w / 2 - r, cy - h / 2 + r, 270))
    for x, y, start in corners:
        for i in range(k + 1):
            a = math.radians(start + 90 * i / k)
            pts.append((x + r * math.cos(a), y + r * math.sin(a)))
    return pts


def slab(p, outline, z0, z1, c, code="matte"):
    """A flat prism from a convex outline, thickness along z."""
    back = [p.bm.verts.new((x, y, z0)) for x, y in outline]
    front = [p.bm.verts.new((x, y, z1)) for x, y in outline]
    n = len(outline)
    faces = [p.bm.faces.new(front), p.bm.faces.new(list(reversed(back)))]
    for i in range(n):
        j = (i + 1) % n
        faces.append(p.bm.faces.new((back[i], back[j], front[j], front[i])))
    bmesh.ops.recalc_face_normals(p.bm, faces=faces)
    p._finish(back + front, (0, 0, 0), c, code, (0, 0, 0), False)


def frame(p, outer, inner, z0, z1, c, code="matte"):
    """A thick rim between two outlines with the same number of points."""
    n = len(outer)
    ob = [p.bm.verts.new((x, y, z0)) for x, y in outer]
    of = [p.bm.verts.new((x, y, z1)) for x, y in outer]
    ib = [p.bm.verts.new((x, y, z0)) for x, y in inner]
    inf = [p.bm.verts.new((x, y, z1)) for x, y in inner]
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces.append(p.bm.faces.new((of[i], of[j], inf[j], inf[i])))  # front
        faces.append(p.bm.faces.new((ob[j], ob[i], ib[i], ib[j])))  # back
        faces.append(p.bm.faces.new((ob[i], ob[j], of[j], of[i])))  # outer side
        faces.append(p.bm.faces.new((ib[j], ib[i], inf[i], inf[j])))  # inner side
    p._finish(ob + of + ib + inf, (0, 0, 0), c, code, (0, 0, 0), False)


def frost(p, at, r, squash=(1, 0.22, 0.8)):
    """A small flat patch of frost lying on a top surface."""
    p.sphere(r, at, FROST, "matte", squash=squash, segs=10, rings=5)


def rivet(p, at, r=0.016, rot=X90, c=BRASS):
    p.cyl(r, 0.014, at, c, "metal", rot=rot, segs=8)


# --------------------------------------------------------------------------------------------
def body(root):
    # Pelvis: dark undersuit, wide belt with pouches, copper tassets.
    pel = part("pelvis", root)
    pel.box((0.4, 0.2, 0.28), (0, -0.05, 0), METAL, "metal")
    pel.box((0.5, 0.07, 0.34), (0, 0.035, 0), DARK)
    pel.box((0.1, 0.055, 0.03), (0, 0.035, 0.175), BRASS, "metal")
    pel.box((0.2, 0.15, 0.05), (0, -0.075, 0.165), COPPER, rot=(-8, 0, 0))
    pel.box((0.2, 0.02, 0.052), (0, -0.145, 0.175), BRASS, "metal", rot=(-8, 0, 0))
    for s in (-1, 1):
        pel.box((0.1, 0.17, 0.3), (s * 0.265, -0.055, 0.0), COPPER, rot=(0, 0, s * 8))
        pel.box((0.105, 0.025, 0.305), (s * 0.275, -0.135, 0.0), BRASS, "metal", rot=(0, 0, s * 8))
        pel.box((0.09, 0.09, 0.05), (s * 0.15, 0.01, 0.17), METAL, "metal")
        pel.box((0.07, 0.07, 0.06), (s * 0.2, 0.01, -0.165), METAL, "metal")
    pel = pel.done()

    # Torso: barrel-chested copper cuirass, brass corselet, twin tanks on the back.
    t = part("torso", pel)
    t.cyl(0.2, 0.16, (0, 0.05, 0), DARK, "metal", r2=0.24, segs=14)
    loft(t, [
        (0, 0.06, 0, 0.24, 0.19),
        (0, 0.16, 0.01, 0.31, 0.24),
        (0, 0.33, 0.02, 0.37, 0.29),
        (0, 0.5, 0.02, 0.38, 0.29),
        (0, 0.6, 0.01, 0.32, 0.25),
        (0, 0.655, 0, 0.2, 0.18),
    ], COPPER, n=12)
    # Raised breastplate with a brass edge, and a belly plate.
    t.box((0.46, 0.25, 0.06), (0, 0.44, 0.27), COPPER, rot=(-10, 0, 0))
    t.box((0.47, 0.03, 0.065), (0, 0.31, 0.295), BRASS, "metal", rot=(-10, 0, 0))
    t.box((0.3, 0.13, 0.05), (0, 0.2, 0.25), COPPER_D)
    for x in (-0.18, 0.18):
        rivet(t, (x, 0.5, 0.31))
    # Belt with pouches round the waist.
    t.box((0.54, 0.075, 0.42), (0, 0.075, 0.0), DARK)
    t.box((0.08, 0.06, 0.03), (0, 0.075, 0.215), BRASS, "metal")
    for x in (-0.17, 0.17):
        t.box((0.1, 0.1, 0.06), (x, 0.065, 0.215), METAL, "metal")
    # Brass corselet (the diving breastplate) the helmet sits on.
    t.cyl(0.24, 0.05, (0, 0.625, 0.07), BRASS, "metal", r2=0.2, segs=16)
    t.cyl(0.165, 0.035, (0, 0.665, 0.1), METAL, "metal", segs=16)
    for i in range(8):
        a = math.tau * i / 8
        rivet(t, (0.215 * math.sin(a), 0.655, 0.07 + 0.215 * math.cos(a)), 0.014, rot=(0, 0, 0), c=COPPER_D)
    # Harness straps over the shoulders.
    for s in (-1, 1):
        bar(t, (s * 0.2, 0.62, 0.17), (s * 0.15, 0.12, 0.24), 0.06, 0.03, DARK)
        t.box((0.06, 0.05, 0.035), (s * 0.18, 0.38, 0.305), BRASS, "metal", rot=(-10, 0, 0))
    # Twin air tanks and a frame on the back, with a hose up to the helmet.
    t.box((0.5, 0.42, 0.1), (0, 0.38, -0.25), METAL, "metal")
    for s in (-1, 1):
        t.cyl(0.1, 0.44, (s * 0.13, 0.39, -0.29), DARK, "metal", segs=12)
        t.sphere(0.1, (s * 0.13, 0.61, -0.29), DARK, "metal", squash=(1, 0.5, 1), segs=12, rings=6)
        t.cyl(0.03, 0.05, (s * 0.13, 0.665, -0.29), BRASS, "metal", segs=8)
        t.cyl(0.103, 0.03, (s * 0.13, 0.25, -0.29), BRASS, "metal", segs=12)
        frost(t, (s * 0.13, 0.66, -0.3), 0.06)
    seg(t, (0.13, 0.67, -0.29), (0.2, 0.74, -0.12), 0.025, DARK, "metal", segs=8)
    seg(t, (0.2, 0.74, -0.12), (0.1, 0.72, 0.03), 0.025, DARK, "metal", segs=8)
    # Frost on the top of the cuirass.
    frost(t, (-0.24, 0.6, 0.05), 0.07)
    return pel, t.done()


def head(torso):
    h = part("head", torso)
    # Round copper helmet on a brass bonnet ring.
    h.cyl(0.135, 0.05, (0, -0.015, 0), BRASS, "metal", segs=16)
    h.sphere(0.16, (0, 0.125, 0), COPPER, "gloss", squash=(1, 1, 0.92), segs=16, rings=10)
    for i in range(10):
        a = math.tau * (i + 0.5) / 10
        rivet(h, (0.137 * math.sin(a), -0.015, 0.137 * math.cos(a)), 0.011, rot=(0, 0, 0), c=COPPER_D)
    # Brass band over the crown and a valve knob on top.
    h.cyl(0.161, 0.025, (0, 0.125, 0), BRASS, "metal", rot=Z90, segs=16)
    h.cyl(0.028, 0.03, (0, 0.285, -0.01), BRASS, "metal", segs=10)
    frost(h, (0.05, 0.26, -0.04), 0.06, squash=(1, 0.3, 0.9))
    # Glowing faceplate: brass port, coral glass, grille bars.
    h.cyl(0.095, 0.05, (0, 0.12, 0.13), BRASS, "metal", rot=X90, segs=16)
    h.sphere(0.077, (0, 0.12, 0.153), CORAL, "glow", squash=(1, 1, 0.38), segs=14, rings=8)
    h.box((0.016, 0.15, 0.014), (0, 0.12, 0.175), BRASS, "metal")
    h.box((0.15, 0.016, 0.014), (0, 0.12, 0.175), BRASS, "metal")
    # Small side ports.
    for s in (-1, 1):
        h.cyl(0.042, 0.03, (s * 0.147, 0.12, 0.0), BRASS, "metal", rot=Z90, segs=12)
        h.cyl(0.03, 0.034, (s * 0.147, 0.12, 0.0), CORAL, "glow", rot=Z90, segs=12)
    # Hose fitting at the back.
    h.cyl(0.035, 0.04, (0.06, 0.08, -0.135), BRASS, "metal", rot=X90, segs=10)
    h.done()


def arm_L(torso):
    s = 1
    up = part("upperarm_L", torso)
    elbow = Vector(OFFSETS["forearm_L"])
    _pauldron(up, s)
    seg(up, (0.04, -0.06, 0.0), elbow, 0.08, DARK, "metal", segs=12)
    seg(up, (0.05, -0.12, 0.03), (0.065, -0.3, 0.11), 0.11, COPPER, r2=0.1, segs=12)
    seg(up, (0.065, -0.3, 0.11), (0.067, -0.32, 0.12), 0.104, BRASS, "metal", segs=12, extra=0.015)
    up.sphere(0.085, elbow, METAL, "metal", segs=12, rings=8)
    up = up.done()

    fo = part("forearm_L", up)
    hand = Vector(OFFSETS["hand_L"])
    seg(fo, (0, 0, 0), hand * 0.85, 0.1, COPPER, r2=0.09, segs=12)
    seg(fo, hand * 0.12, hand * 0.2, 0.105, BRASS, "metal", segs=12)
    seg(fo, hand * 0.78, hand * 0.88, 0.095, DARK, "metal", segs=12)
    fo = fo.done()

    hd = part("hand_L", fo)
    hd.box((0.11, 0.115, 0.12), (-0.02, 0, 0.06), METAL, "metal")
    hd.box((0.115, 0.03, 0.11), (-0.02, 0.045, 0.065), DARK)
    hd.done()
    shield(fo)


def _pauldron(up, s):
    """Big copper shoulder pad, brass edge, frost on top."""
    up.sphere(0.17, (s * 0.09, 0.03, 0.02), COPPER, squash=(0.95, 0.72, 1.1), segs=14, rings=8)
    up.cyl(0.175, 0.1, (s * 0.09, -0.04, 0.02), COPPER, r2=0.16, segs=14)
    up.cyl(0.178, 0.028, (s * 0.09, -0.09, 0.02), BRASS, "metal", segs=14)
    for i in range(7):
        a = math.tau * i / 7
        rivet(up, (s * 0.09 + 0.17 * math.sin(a), -0.04, 0.02 + 0.17 * math.cos(a)), 0.013, rot=(0, 0, 0))
    frost(up, (s * 0.1, 0.145, -0.01), 0.075)


def arm_R(torso):
    s = -1
    up = part("upperarm_R", torso)
    elbow = Vector(OFFSETS["forearm_R"])
    _pauldron(up, s)
    seg(up, (-0.04, -0.06, 0.0), elbow, 0.08, DARK, "metal", segs=12)
    seg(up, (-0.05, -0.12, 0.01), (-0.06, -0.31, 0.01), 0.11, COPPER, r2=0.1, segs=12)
    up.cyl(0.104, 0.03, (-0.06, -0.32, 0.01), BRASS, "metal", segs=12)
    up.sphere(0.085, elbow, METAL, "metal", segs=12, rings=8)
    up = up.done()

    fo = part("forearm_R", up)
    hand = Vector(OFFSETS["hand_R"])
    seg(fo, (0, 0, 0), hand * 0.8, 0.09, COPPER, r2=0.085, segs=12)
    seg(fo, hand * 0.15, hand * 0.25, 0.095, BRASS, "metal", segs=12)
    fo = fo.done()

    hd = part("hand_R", fo)
    hd.box((0.11, 0.11, 0.12), (0.02, -0.005, 0.05), METAL, "metal")
    hd = hd.done()
    gun(hd)


def gun(hand):
    """Arm cannon over the right fist: gunmetal barrel, brass bands, coral muzzle glow."""
    g = part("gun", hand)
    g.cyl(0.082, 0.42, (0, 0.04, 0.16), METAL, "metal", rot=X90, segs=14)
    g.cyl(0.07, 0.11, (0, 0.04, 0.44), DARK, "metal", rot=X90, segs=14)
    g.cyl(0.078, 0.03, (0, 0.04, 0.495), METAL, "metal", rot=X90, segs=14)
    g.cyl(0.048, 0.02, (0, 0.04, 0.502), CORAL, "glow", rot=X90, segs=14)
    for z in (0.0, 0.3):
        g.cyl(0.088, 0.035, (0, 0.04, z), BRASS, "metal", rot=X90, segs=14)
    # Copper top cover and a feed box so the cannon reads from above.
    g.box((0.1, 0.035, 0.24), (0, 0.125, 0.15), COPPER)
    g.box((0.06, 0.05, 0.08), (0.0, 0.12, -0.01), DARK, "metal")
    for s in (-1, 1):
        g.box((0.012, 0.012, 0.14), (s * 0.075, 0.07, 0.2), CORAL, "glow")
    g.done()


def shield(forearm):
    """A tall submarine hatch: dark iron door, thick copper rim, brass porthole, wheel and rivets."""
    p = part("shield", forearm)
    cx, cy = -0.12, -0.23
    w, ht = 0.86, 1.48
    outer = rrect(cx, cy, w, ht, 0.22)
    inner = rrect(cx, cy, w - 0.14, ht - 0.14, 0.15)
    slab(p, rrect(cx, cy, w - 0.04, ht - 0.04, 0.2), 0.095, 0.19, IRON)
    frame(p, outer, inner, 0.09, 0.215, COPPER)
    # Brass rivets round the rim.
    for x, y in rrect(cx, cy, w - 0.07, ht - 0.07, 0.185, k=2):
        rivet(p, (x, y, 0.218), 0.017)
    for y in (-0.5, -0.23, 0.04):
        for x in (cx - (w - 0.07) / 2, cx + (w - 0.07) / 2):
            rivet(p, (x, y, 0.218), 0.017)
    # Porthole near the top: brass ring, coral glass, cross bars.
    py = 0.13
    p.cyl(0.165, 0.035, (cx, py, 0.205), BRASS, "metal", rot=X90, segs=16)
    p.cyl(0.12, 0.014, (cx, py, 0.229), CORAL, "glow", rot=X90, segs=16)
    p.box((0.022, 0.24, 0.014), (cx, py, 0.238), BRASS, "metal")
    p.box((0.24, 0.022, 0.014), (cx, py, 0.238), BRASS, "metal")
    for i in range(8):
        a = math.tau * (i + 0.5) / 8
        rivet(p, (cx + 0.145 * math.cos(a), py + 0.145 * math.sin(a), 0.225), 0.011)
    # Hatch wheel lower down: rim, four spokes, hub.
    wy, R = -0.47, 0.15
    ring = [(cx + R * math.cos(math.tau * i / 14), wy + R * math.sin(math.tau * i / 14), 0.222) for i in range(15)]
    for a, b in zip(ring, ring[1:]):
        seg(p, a, b, 0.019, BRASS, "metal", segs=8, extra=0.012)
    for i in range(4):
        a = math.tau * (i / 4 + 0.125)
        bar(p, (cx, wy, 0.215), (cx + R * math.cos(a), wy + R * math.sin(a), 0.222), 0.026, 0.02, BRASS, "metal")
        p.sphere(0.022, (cx + (R + 0.02) * math.cos(a), wy + (R + 0.02) * math.sin(a), 0.222), BRASS, "metal",
                 segs=8, rings=6)
    p.cyl(0.045, 0.035, (cx, wy, 0.215), BRASS, "metal", rot=X90, segs=12)
    p.cyl(0.075, 0.012, (cx, wy, 0.196), DARK, "metal", rot=X90, segs=12)
    # Hinges on the outer (left) edge.
    for y in (-0.62, 0.2):
        p.box((0.06, 0.16, 0.1), (cx + w / 2 + 0.005, y, 0.15), DARK, "metal")
        p.cyl(0.03, 0.2, (cx + w / 2 + 0.02, y, 0.15), METAL, "metal", segs=8)
    # Frost along the top edge.
    frost(p, (cx - 0.12, cy + ht / 2 - 0.005, 0.155), 0.1, squash=(1, 0.18, 0.55))
    frost(p, (cx + 0.15, cy + ht / 2 - 0.03, 0.155), 0.06, squash=(1, 0.2, 0.6))
    p.done()


def legs(pel):
    for side, s in (("L", 1), ("R", -1)):
        th = part(f"thigh_{side}", pel)
        knee = Vector(OFFSETS[f"shin_{side}"])
        th.cyl(0.075, 0.46, (0, -0.22, 0), DARK, "metal", segs=12)
        loft(th, [
            (s * 0.005, -0.03, 0, 0.095, 0.095),
            (s * 0.008, -0.15, 0.005, 0.105, 0.1),
            (s * 0.008, -0.3, 0.005, 0.1, 0.098),
            (s * 0.005, -0.36, 0.005, 0.092, 0.09),
        ], COPPER, n=10)
        th.cyl(0.098, 0.03, (s * 0.005, -0.36, 0.005), BRASS, "metal", segs=10)
        th.sphere(0.08, knee, METAL, "metal", segs=12, rings=8)
        th = th.done()

        sh = part(f"shin_{side}", th)
        # Big copper knee pad with a brass rim and rivets.
        sh.box((0.15, 0.16, 0.06), (0, -0.02, 0.08), COPPER)
        sh.box((0.155, 0.025, 0.065), (0, -0.1, 0.08), BRASS, "metal")
        for x in (-0.045, 0.045):
            rivet(sh, (x, 0.03, 0.112), 0.013)
        sh.cyl(0.06, 0.4, (0, -0.22, 0), DARK, "metal", segs=10)
        loft(sh, [
            (0, -0.08, -0.005, 0.072, 0.082),
            (0, -0.2, -0.005, 0.076, 0.088),
            (0, -0.33, -0.005, 0.079, 0.095),
            (0, -0.39, -0.005, 0.076, 0.09),
        ], COPPER, n=10)
        sh.cyl(0.081, 0.03, (0, -0.33, -0.005), BRASS, "metal", segs=10, r2=0.08)
        sh = sh.done()

        ft = part(f"foot_{side}", sh)
        # Heavy boots: dark treaded sole, copper upper, brass ankle band, frost on the toes.
        ft.box((0.19, 0.045, 0.38), (0, -0.0975, 0.06), DARK)
        for z in (-0.09, -0.01, 0.07, 0.15, 0.22):
            ft.box((0.192, 0.025, 0.04), (0, -0.1075, z), METAL, "metal")
        ft.box((0.17, 0.08, 0.3), (0, -0.04, 0.065), COPPER)
        ft.box((0.16, 0.06, 0.09), (0, -0.045, 0.2), COPPER_D, rot=(18, 0, 0))
        ft.box((0.15, 0.09, 0.15), (0, 0.0, -0.03), COPPER)
        ft.cyl(0.082, 0.03, (0, 0.012, -0.02), BRASS, "metal", segs=10)
        frost(ft, (s * 0.02, 0.003, 0.15), 0.05, squash=(1, 0.2, 0.9))
        ft.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    pel, torso = body(root)
    head(torso)
    arm_L(torso)
    arm_R(torso)
    legs(pel)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/bulwark.glb"))
    a = ap.parse_args(argv)
    kit.export_glb(build(), Path(a.out))
    print("EXPORTED", a.out)
