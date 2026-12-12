"""Lancer: a narwhal-horn sniper diver. A lean diver in mottled narwhal-grey armour with dark slate spots,
a sleek helmet with a long ivory spiral horn on the forehead and one coral-red glowing eye slit, an air
tank on the back, and a long harpoon rifle (barbed ivory harpoon tip, coral laser sight at the muzzle).

Run: python -m tools.blender.run tools/blender/lancer.py --out public/assets/models/lancer.glb
Shapes use game axes: x = the model's left, y up, z forward. Every part's origin is the original
joint (numbers copied from .placeholder/public/assets/models/lancer.glb); only the shapes changed.
The legs keep the original's dog-leg stance (knee forward, hock back, a tall foot part down to the floor).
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

K = "lancer"
# Own identity: mottled narwhal grey, dark slate spots and plates, ivory horn.
GREY, SLATE, IVORY = H("8e99a3"), H("4d5660"), H("efe6cf")
# Shared enemy cues.
METAL, DARK = H("3b3f47"), H("26282d")
FROST, CORAL = H("dfeef5"), H("ff4a3d")
X90 = (90, 0, 0)
Z90 = (0, 0, 90)

# Numbers copied verbatim from the original model.
OFFSETS = {
    "pelvis": (0, 1.2400000095367432, 0),
    "thigh_L": (0.10999999940395355, -0.019999980926513672, 0),
    "shin_L": (0, -0.4700000286102295, 0.17000000178813934),
    "foot_L": (0, -0.3499999940395355, -0.3199999928474426),
    "thigh_R": (-0.10999999940395355, -0.019999980926513672, 0),
    "shin_R": (0, -0.4700000286102295, 0.17000000178813934),
    "foot_R": (0, -0.3499999940395355, -0.3199999928474426),
    "torso": (0, 0.09000003337860107, 0),
    "head": (0, 0.5899999141693115, 0.014999999664723873),
    "upperarm_L": (0.20000000298023224, 0.46999990940093994, 0),
    "forearm_L": (0.019999995827674866, -0.4299999475479126, 0),
    "hand_L": (0.004999995231628418, -0.4100000262260437, 0),
    "upperarm_R": (-0.20000000298023224, 0.46999990940093994, 0),
    "forearm_R": (-0.019999995827674866, -0.4299999475479126, 0),
    "hand_R": (-0.004999995231628418, -0.4100000262260437, 0),
    "rifle": (0, 0, 0),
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


def spot(p, at, normal, r, c=SLATE, flat=0.2):
    """A flat, slightly oval mottling spot lying on a surface: a squashed sphere turned to face `normal`."""
    n = Vector(normal).normalized()
    rot = tuple(math.degrees(t) for t in n.to_track_quat("Y", "Z").to_euler())
    p.sphere(r, Vector(at) + n * 0.002, c, "matte", squash=(1, flat, 0.7), rot=rot, segs=10, rings=5)


def ring_spot(p, section, ang, r, lift=0.0):
    """A spot on the surface of a loft section (x, y, z, half-width, half-depth) at angle `ang` (0 = +x)."""
    x, y, z, w, d = section
    a = math.radians(ang)
    pos = Vector((x + w * math.cos(a), y, z + d * math.sin(a)))
    n = Vector((math.cos(a) / w, lift, math.sin(a) / d)).normalized()
    spot(p, pos, n, r)


def limb_spot(p, a, b, rad, t, ang, r):
    """A spot on the side of the cylinder from a to b (radius rad), at fraction t, angle ang (0 = +x side)."""
    a, b = Vector(a), Vector(b)
    v = (b - a).normalized()
    u = v.cross(Vector((0, 0, 1)))
    if u.length < 1e-3:
        u = v.cross(Vector((1, 0, 0)))
    u.normalize()
    w = v.cross(u).normalized()
    if u.x < 0:
        u = -u
    th = math.radians(ang)
    n = u * math.cos(th) + w * math.sin(th)
    spot(p, a.lerp(b, t) + n * rad, n, r)


def frost(p, at, r, squash=(1, 0.22, 0.8)):
    """A small flat patch of frost lying on a top surface."""
    p.sphere(r, at, FROST, "matte", squash=squash, segs=10, rings=5)


def horn(p, base, direction, length, r0, c=IVORY, code="gloss", sides=12, rings=18, turns=3.0, lobes=3):
    """A narwhal tusk: a tapering cone with lobed rings that twist along the length, so grooves spiral."""
    axis = Vector(direction).normalized()
    m = Matrix.Translation(Vector(base)) @ axis.to_track_quat("Y", "Z").to_matrix().to_4x4()
    allv, prev = [], None
    faces = []
    for k in range(rings):
        t = k / rings
        rr = r0 * (1 - t) ** 0.85
        ring = []
        for i in range(sides):
            th = math.tau * i / sides
            g = 1 + 0.16 * math.cos(lobes * th + math.tau * turns * t)
            ring.append(p.bm.verts.new(m @ Vector((rr * g * math.cos(th), length * t, rr * g * math.sin(th)))))
        allv += ring
        if prev is None:
            faces.append(p.bm.faces.new(list(reversed(ring))))
        else:
            for i in range(sides):
                j = (i + 1) % sides
                faces.append(p.bm.faces.new((prev[i], prev[j], ring[j], ring[i])))
        prev = ring
    tip = p.bm.verts.new(m @ Vector((0, length, 0)))
    allv.append(tip)
    for i in range(sides):
        faces.append(p.bm.faces.new((prev[i], prev[(i + 1) % sides], tip)))
    bmesh.ops.recalc_face_normals(p.bm, faces=faces)
    p._finish(allv, (0, 0, 0), c, code, (0, 0, 0), True)


def arc_band(p, cy, rx, rz, a0, a1, h, th, c, code, n=10, z0=0.0):
    """A curved strip around the y axis (an elliptical arc from angle a0 to a1, 90 = +z), h tall, th thick."""
    outer_lo, outer_hi, inner_lo, inner_hi = [], [], [], []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        for lst, k, y in ((outer_lo, 1, cy - h / 2), (outer_hi, 1, cy + h / 2),
                          (inner_lo, 0, cy - h / 2), (inner_hi, 0, cy + h / 2)):
            rxx, rzz = rx + th * k, rz + th * k
            lst.append(p.bm.verts.new((rxx * math.cos(a), y, z0 + rzz * math.sin(a))))
    faces = []
    for i in range(n):
        j = i + 1
        faces.append(p.bm.faces.new((outer_lo[i], outer_lo[j], outer_hi[j], outer_hi[i])))
        faces.append(p.bm.faces.new((inner_lo[j], inner_lo[i], inner_hi[i], inner_hi[j])))
        faces.append(p.bm.faces.new((outer_hi[i], outer_hi[j], inner_hi[j], inner_hi[i])))
        faces.append(p.bm.faces.new((inner_lo[i], inner_lo[j], outer_lo[j], outer_lo[i])))
    for e in (0, n):
        faces.append(p.bm.faces.new((outer_lo[e], outer_hi[e], inner_hi[e], inner_lo[e])))
    bmesh.ops.recalc_face_normals(p.bm, faces=faces)
    p._finish(outer_lo + outer_hi + inner_lo + inner_hi, (0, 0, 0), c, code, (0, 0, 0), False)


# --------------------------------------------------------------------------------------------
def body(root):
    # Pelvis: gunmetal hips under a dark belt with pouches, grey hip plates with slate spots.
    pel = part("pelvis", root)
    pel.box((0.26, 0.17, 0.18), (0, -0.06, 0), METAL, "metal")
    pel.box((0.33, 0.055, 0.23), (0, 0.025, 0), DARK)
    pel.box((0.06, 0.045, 0.02), (0, 0.025, 0.12), METAL, "metal")
    pel.box((0.13, 0.13, 0.035), (0, -0.075, 0.1), GREY, rot=(-8, 0, 0))
    spot(pel, (0.03, -0.06, 0.12), (0, 0, 1), 0.025)
    for s in (-1, 1):
        pel.box((0.06, 0.15, 0.19), (s * 0.165, -0.055, 0.0), GREY, rot=(0, 0, s * 8))
        spot(pel, (s * 0.198, -0.07, 0.03), (s, 0, 0), 0.03)
        pel.box((0.07, 0.065, 0.045), (s * 0.1, 0.02, -0.12), SLATE)
        pel.sphere(0.055, (s * 0.11, -0.03, 0), METAL, "metal", segs=12, rings=8)
    pel = pel.done()

    # Torso: lean grey cuirass over a slate ribbed waist, harness, air tank on the back.
    t = part("torso", pel)
    t.cyl(0.12, 0.18, (0, 0.06, 0), SLATE, r2=0.14, segs=14)
    for y in (0.03, 0.08, 0.13):
        t.cyl(0.128 + y * 0.12, 0.018, (0, y, 0), METAL, "metal", segs=14)
    sec = [
        (0, 0.14, 0.0, 0.15, 0.105),
        (0, 0.25, 0.01, 0.185, 0.125),
        (0, 0.4, 0.015, 0.205, 0.135),
        (0, 0.5, 0.01, 0.2, 0.125),
        (0, 0.58, 0, 0.15, 0.1),
        (0, 0.615, -0.005, 0.09, 0.07),
    ]
    loft(t, sec, GREY, n=14)
    # Curved chest plate hugging the cuirass, a slate edge under it and a slate belly band.
    arc_band(t, 0.43, 0.205, 0.132, 25, 155, 0.15, 0.022, GREY, "matte", n=12, z0=0.015)
    arc_band(t, 0.35, 0.205, 0.132, 25, 155, 0.022, 0.026, SLATE, "matte", n=12, z0=0.015)
    arc_band(t, 0.22, 0.17, 0.115, 15, 165, 0.06, 0.016, SLATE, "matte", n=12, z0=0.007)
    for y in (0.205, 0.235):
        arc_band(t, y, 0.186, 0.131, 30, 150, 0.006, 0.004, DARK, "matte", n=10, z0=0.007)
    # Mottling on the cuirass.
    for (si, ang, r) in ((2, 15, 0.055), (3, 30, 0.035), (2, 165, 0.05), (1, 200, 0.045), (3, 330, 0.045),
                         (2, 250, 0.06), (1, 300, 0.04), (3, 130, 0.04), (1, 25, 0.035), (4, 220, 0.035)):
        ring_spot(t, sec[si], ang, r)
    plate = (0, 0.45, 0.015, 0.227, 0.154)
    ring_spot(t, plate, 115, 0.042)
    ring_spot(t, (0, 0.4, 0.015, 0.227, 0.154), 62, 0.032)
    ring_spot(t, (0, 0.47, 0.015, 0.227, 0.154), 35, 0.028)
    # Harness: straps over the shoulders to the belt, a buckle and a chest pouch.
    for s in (-1, 1):
        bar(t, (s * 0.1, 0.61, 0.07), (s * 0.11, 0.5, 0.158), 0.04, 0.02, DARK)
        bar(t, (s * 0.1, 0.6, -0.05), (s * 0.08, 0.15, -0.14), 0.04, 0.025, DARK)
        t.box((0.045, 0.035, 0.02), (s * 0.11, 0.5, 0.168), METAL, "metal")
    # Neck collar ring the helmet sits in.
    t.cyl(0.115, 0.04, (0, 0.62, 0.01), METAL, "metal", segs=16)
    t.cyl(0.085, 0.03, (0, 0.65, 0.015), DARK, "metal", segs=14)
    # Air tank on a gunmetal frame, valve and a hose up to the helmet.
    t.box((0.24, 0.36, 0.05), (0, 0.37, -0.14), METAL, "metal")
    t.cyl(0.095, 0.38, (0, 0.36, -0.22), GREY, segs=14)
    t.sphere(0.095, (0, 0.55, -0.22), GREY, squash=(1, 0.5, 1), segs=14, rings=6)
    t.sphere(0.095, (0, 0.17, -0.22), DARK, "metal", squash=(1, 0.5, 1), segs=14, rings=6)
    for y in (0.24, 0.47):
        t.cyl(0.099, 0.03, (0, y, -0.22), SLATE, segs=14)
    limb_spot(t, (0, 0.2, -0.22), (0, 0.55, -0.22), 0.095, 0.5, 200, 0.045)
    limb_spot(t, (0, 0.2, -0.22), (0, 0.55, -0.22), 0.095, 0.4, 320, 0.04)
    limb_spot(t, (0, 0.2, -0.22), (0, 0.55, -0.22), 0.095, 0.6, 40, 0.035)
    t.cyl(0.025, 0.05, (0, 0.6, -0.22), METAL, "metal", segs=8)
    t.cyl(0.04, 0.015, (0, 0.63, -0.22), DARK, "metal", segs=10)
    seg(t, (0, 0.63, -0.22), (-0.09, 0.69, -0.13), 0.018, DARK, "metal", segs=8)
    seg(t, (-0.09, 0.69, -0.13), (-0.08, 0.72, -0.05), 0.018, DARK, "metal", segs=8)
    frost(t, (0.02, 0.58, -0.23), 0.05)
    frost(t, (0.13, 0.57, 0.03), 0.045)
    return pel, t.done()


def head(torso):
    h = part("head", torso)
    # Neck and a sleek, slightly long helmet shell.
    h.cyl(0.06, 0.08, (0, 0.0, 0), METAL, "metal", segs=12)
    h.sphere(0.125, (0, 0.14, 0.0), GREY, squash=(0.82, 0.95, 1.12), segs=16, rings=10)
    # Slate crest ridge running back over the crown, and a back fin.
    h.box((0.024, 0.08, 0.1), (0, 0.2, -0.165), GREY, rot=(-30, 0, 0))
    # Dark visor band and one coral eye slit across the front.
    arc_band(h, 0.13, 0.093, 0.128, 25, 155, 0.055, 0.012, DARK, "gloss", n=12)
    arc_band(h, 0.13, 0.1, 0.135, 40, 140, 0.02, 0.012, CORAL, "glow", n=10)
    # Jaw/rebreather under the visor.
    h.box((0.1, 0.05, 0.06), (0, 0.055, 0.1), METAL, "metal", rot=(15, 0, 0))
    for s in (-1, 1):
        h.cyl(0.03, 0.025, (s * 0.1, 0.12, -0.01), METAL, "metal", rot=Z90, segs=10)
    # Mottling on the shell.
    for at, n, r in (((0.095, 0.17, -0.03), (1, 0.3, -0.2), 0.035), ((-0.09, 0.12, -0.06), (-1, 0, -0.4), 0.04),
                     ((0.05, 0.09, -0.12), (0.4, -0.2, -1), 0.032), ((-0.05, 0.235, -0.07), (-0.4, 1, -0.3), 0.03),
                     ((0.06, 0.23, 0.04), (0.4, 1, 0.3), 0.022)):
        spot(h, at, n, r)
    # Horn socket and the long spiral narwhal horn from the forehead, angled forward.
    h.cyl(0.052, 0.03, (0, 0.235, 0.085), SLATE, rot=(50, 0, 0), segs=12)
    horn(h, (0, 0.235, 0.085), (0, math.cos(math.radians(50)), math.sin(math.radians(50))), 0.4, 0.045)
    frost(h, (-0.03, 0.25, -0.03), 0.04, squash=(1, 0.3, 0.9))
    h.done()


def _pauldron(up, s):
    """Rounded grey shoulder pad with slate spots and frost on top."""
    up.sphere(0.09, (s * 0.02, 0.02, 0), GREY, squash=(0.95, 0.72, 1.08), segs=14, rings=8)
    up.cyl(0.091, 0.06, (s * 0.02, -0.02, 0), GREY, r2=0.085, segs=14)
    up.cyl(0.093, 0.018, (s * 0.02, -0.05, 0), SLATE, segs=14)
    spot(up, (s * 0.07, 0.035, -0.045), (s, 0.6, -0.6), 0.035)
    spot(up, (s * 0.04, 0.045, 0.065), (s * 0.4, 0.6, 1), 0.03)
    frost(up, (s * 0.015, 0.085, 0.0), 0.045)


def arm(torso, side, s):
    up = part(f"upperarm_{side}", torso)
    elbow = Vector(OFFSETS[f"forearm_{side}"])
    _pauldron(up, s)
    seg(up, (0, -0.04, 0), elbow, 0.035, METAL, "metal", segs=10)
    a, b = (s * 0.01, -0.09, 0), (s * 0.017, -0.36, 0)
    seg(up, a, b, 0.05, GREY, r2=0.045, segs=12)
    up.cyl(0.048, 0.02, (s * 0.017, -0.36, 0), SLATE, segs=12)
    limb_spot(up, a, b, 0.048, 0.45, 0 if s > 0 else 180, 0.03)
    limb_spot(up, a, b, 0.047, 0.7, 250, 0.028)
    up.sphere(0.045, elbow, METAL, "metal", segs=12, rings=8)
    up = up.done()

    fo = part(f"forearm_{side}", up)
    hand = Vector(OFFSETS[f"hand_{side}"])
    seg(fo, (0, 0, 0), hand, 0.03, METAL, "metal", segs=10)
    a, b = hand * 0.12, hand * 0.82
    seg(fo, a, b, 0.048, GREY, r2=0.04, segs=12)
    seg(fo, hand * 0.6, hand * 0.68, 0.047, SLATE, segs=12)
    limb_spot(fo, a, b, 0.046, 0.3, 0 if s > 0 else 180, 0.03)
    limb_spot(fo, a, b, 0.044, 0.45, 100, 0.026)
    fo.box((0.06, 0.06, 0.03), (s * 0.002, -0.17, 0.045), DARK)
    fo = fo.done()

    hd = part(f"hand_{side}", fo)
    hd.box((0.055, 0.075, 0.065), (0, -0.04, 0.018), DARK)
    hd.box((0.058, 0.02, 0.068), (0, -0.006, 0.018), METAL, "metal")
    return hd.done()


def rifle(hand):
    """Long harpoon rifle: gunmetal receiver and stock, grey handguard, long barrel, barbed ivory
    harpoon tip, scope on top and a coral laser sight lens at the muzzle."""
    g = part("rifle", hand)
    # Pistol grip in the glove.
    g.box((0.035, 0.09, 0.045), (0, -0.01, 0.02), DARK, rot=(14, 0, 0))
    # Receiver, magazine, trigger guard.
    g.box((0.065, 0.085, 0.34), (0, 0.075, 0.07), METAL, "metal")
    g.box((0.07, 0.03, 0.2), (0, 0.125, 0.08), GREY)
    g.box((0.045, 0.1, 0.06), (0, 0.0, 0.15), DARK, "metal", rot=(-10, 0, 0))
    g.box((0.012, 0.03, 0.06), (0, 0.02, 0.06), METAL, "metal")
    for s in (-1, 1):
        g.box((0.006, 0.012, 0.13), (s * 0.034, 0.085, 0.09), CORAL, "glow")
    # Stock back to the shoulder.
    g.box((0.05, 0.07, 0.24), (0, 0.06, -0.2), DARK, "metal")
    g.box((0.055, 0.035, 0.18), (0, 0.105, -0.19), GREY)
    g.box((0.055, 0.12, 0.035), (0, 0.04, -0.395), METAL, "metal")
    # Scope on top.
    g.cyl(0.024, 0.22, (0, 0.165, 0.08), METAL, "metal", rot=X90, segs=12)
    g.cyl(0.03, 0.035, (0, 0.165, 0.2), DARK, "metal", rot=X90, segs=12)
    g.cyl(0.022, 0.01, (0, 0.165, 0.22), SLATE, "gloss", rot=X90, segs=12)
    for z in (0.02, 0.13):
        g.box((0.02, 0.03, 0.02), (0, 0.135, z), DARK, "metal")
    # Grey handguard round the barrel's root, slate spots on it.
    g.cyl(0.045, 0.44, (0, 0.075, 0.46), GREY, rot=X90, segs=12)
    for z in (0.26, 0.5, 0.67):
        g.cyl(0.048, 0.022, (0, 0.075, z), SLATE, rot=X90, segs=12)
    limb_spot(g, (0, 0.075, 0.24), (0, 0.075, 0.68), 0.045, 0.3, 70, 0.025)
    limb_spot(g, (0, 0.075, 0.24), (0, 0.075, 0.68), 0.045, 0.55, 140, 0.022)
    limb_spot(g, (0, 0.075, 0.24), (0, 0.075, 0.68), 0.045, 0.85, 40, 0.02)
    # Long barrel and muzzle.
    g.cyl(0.026, 0.4, (0, 0.075, 0.83), METAL, "metal", rot=X90, segs=12)
    g.cyl(0.036, 0.07, (0, 0.075, 1.025), DARK, "metal", rot=X90, segs=12)
    # Laser sight under the muzzle: housing and a coral lens facing forward.
    g.box((0.03, 0.03, 0.08), (0, 0.03, 0.99), METAL, "metal")
    g.cyl(0.013, 0.012, (0, 0.03, 1.035), CORAL, "glow", rot=X90, segs=10)
    # Harpoon: shaft and a barbed ivory head.
    g.cyl(0.011, 0.24, (0, 0.075, 1.18), METAL, "metal", rot=X90, segs=8)
    g.cyl(0.038, 0.12, (0, 0.075, 1.34), IVORY, "gloss", r2=0.0, rot=X90, segs=8)
    for s in (-1, 1):
        seg(g, (0, 0.075, 1.31), (s * 0.06, 0.075, 1.23), 0.015, IVORY, "gloss", r2=0.0, segs=6)
        seg(g, (0, 0.075, 1.31), (0, 0.075 + s * 0.05, 1.24), 0.012, IVORY, "gloss", r2=0.0, segs=6)
    g.cyl(0.018, 0.02, (0, 0.075, 1.29), METAL, "metal", rot=X90, segs=8)
    frost(g, (0, 0.142, 0.1), 0.03, squash=(0.8, 0.25, 1))
    g.done()


def legs(pel):
    for side, s in (("L", 1), ("R", -1)):
        th = part(f"thigh_{side}", pel)
        knee = Vector(OFFSETS[f"shin_{side}"])
        seg(th, (0, 0, 0), knee, 0.035, METAL, "metal", segs=10)
        tsec = [
            (s * 0.005, -0.03, 0.01, 0.065, 0.065),
            (s * 0.005, -0.15, 0.05, 0.07, 0.07),
            (s * 0.003, -0.3, 0.1, 0.06, 0.062),
            (0, -0.4, 0.135, 0.05, 0.052),
        ]
        loft(th, tsec, GREY, n=12)
        th.cyl(0.067, 0.02, (s * 0.004, -0.2, 0.068), SLATE, rot=(-20, 0, 0), segs=12)
        ring_spot(th, tsec[1], 0 if s > 0 else 180, 0.04)
        ring_spot(th, tsec[2], 70, 0.034)
        ring_spot(th, tsec[1], 230, 0.032)
        th.sphere(0.048, knee, METAL, "metal", segs=12, rings=8)
        th = th.done()

        sh = part(f"shin_{side}", th)
        ankle = Vector(OFFSETS[f"foot_{side}"])
        # Grey knee cap, then a lean shin guard sloping back to the hock.
        sh.sphere(0.055, (0, 0.005, 0.03), GREY, squash=(1, 1, 0.8), segs=12, rings=8)
        spot(sh, (0, 0.02, 0.07), (0, 0.3, 1), 0.02)
        seg(sh, (0, 0, 0), ankle, 0.03, METAL, "metal", segs=10)
        a, b = ankle * 0.15, ankle * 0.85
        seg(sh, a, b, 0.048, GREY, r2=0.04, segs=12)
        seg(sh, ankle * 0.55, ankle * 0.62, 0.047, SLATE, segs=12)
        limb_spot(sh, a, b, 0.046, 0.3, 0 if s > 0 else 180, 0.032)
        limb_spot(sh, a, b, 0.044, 0.75, 90, 0.026)
        sh.sphere(0.042, ankle, METAL, "metal", segs=12, rings=8)
        sh = sh.done()

        ft = part(f"foot_{side}", sh)
        # Tall grey foot greave down to a slate-toed boot; dark sole on the floor (local y = -0.4).
        seg(ft, (0, 0, 0), (0, -0.33, 0.03), 0.028, METAL, "metal", segs=10)
        a, b = (0, -0.04, 0.0), (0, -0.28, 0.025)
        seg(ft, a, b, 0.042, GREY, r2=0.046, segs=12)
        limb_spot(ft, a, b, 0.044, 0.5, 0 if s > 0 else 180, 0.03)
        ft.box((0.115, 0.032, 0.32), (0, -0.384, 0.09), DARK)
        ft.box((0.105, 0.075, 0.22), (0, -0.33, 0.05), GREY)
        ft.box((0.108, 0.055, 0.11), (0, -0.345, 0.195), SLATE, rot=(12, 0, 0))
        spot(ft, (s * 0.053, -0.33, 0.06), (s, 0, 0), 0.025)
        ft.box((0.05, 0.05, 0.07), (0, -0.35, -0.08), METAL, "metal")
        ft.cyl(0.05, 0.025, (0, -0.29, 0.025), SLATE, segs=12)
        frost(ft, (s * 0.01, -0.318, 0.16), 0.035, squash=(1, 0.25, 0.9))
        ft.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    pel, torso = body(root)
    head(torso)
    arm(torso, "L", 1)
    hand_r = arm(torso, "R", -1)
    rifle(hand_r)
    legs(pel)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/lancer.glb"))
    a = ap.parse_args(argv)
    kit.export_glb(build(), Path(a.out))
    print("EXPORTED", a.out)
