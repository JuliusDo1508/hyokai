"""Doll: a jellyfish-geisha android. Porcelain enamel body, a pink-lilac jellyfish-bell hairdo
with trailing tendrils, and a six-panel jellyfish-bell skirt with coral-red hem lights.

Run: python -m tools.blender.run tools/blender/doll.py --out public/assets/models/doll.glb
Shapes use game axes: x across (+x is the doll's left), y up, z forward. The translation-only rig
of the original (.placeholder/public/assets/models/doll.glb) is kept exactly; only meshes change.
The engine has no transparency, so the skirt's translucency is suggested by a pale rim band.
"""
import argparse
import math
import sys
from pathlib import Path

import bmesh
from mathutils import Vector

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = 'doll'
# Own identity: porcelain enamel, pink-lilac jellyfish bells, plum accents.
PORC, LILAC, PALE, PLUM = H('f2ede6'), H('e7a9c8'), H('f3e2ee'), H('6b3a5e')
# Shared enemy cues.
GUN, DARK, FROST, GLOW = H('3b3f47'), H('26282d'), H('dfeef5'), H('ff4a3d')
X90 = (90, 0, 0)

# (parent, translation), copied verbatim from the original doll.glb.
JOINTS = {
    'hips': (K, (0, 1.0199999809265137, 0)),
    'chest': ('hips', (0, 0.08000004291534424, 0)),
    'head': ('chest', (0, 0.4299999475479126, -0.004999999888241291)),
    'hair': ('head', (0, 0.21000003814697266, -0.06499999761581421)),
    'upperarm_L': ('chest', (0.16500000655651093, 0.36500000953674316, -0.009999999776482582)),
    'forearm_L': ('upperarm_L', (0.03999999165534973, -0.2900000810623169, 0)),
    'hand_L': ('forearm_L', (0.03300000727176666, -0.2449999451637268, 0.009999999776482582)),
    'upperarm_R': ('chest', (-0.16500000655651093, 0.36500000953674316, -0.009999999776482582)),
    'forearm_R': ('upperarm_R', (-0.03999999165534973, -0.2900000810623169, 0)),
    'hand_R': ('forearm_R', (-0.03300000727176666, -0.2449999451637268, 0.009999999776482582)),
    'skirt_B': ('hips', (0, 0.10000002384185791, -0.0989999994635582)),
    'skirt_BL': ('hips', (0.12643970549106598, 0.10000002384185791, -0.0494999997317791)),
    'skirt_BR': ('hips', (-0.12643970549106598, 0.10000002384185791, -0.0494999997317791)),
    'skirt_F': ('hips', (0, 0.10000002384185791, 0.0989999994635582)),
    'skirt_FL': ('hips', (0.12643970549106598, 0.10000002384185791, 0.0494999997317791)),
    'skirt_FR': ('hips', (-0.12643970549106598, 0.10000002384185791, 0.0494999997317791)),
    'thigh_L': ('hips', (0.08500000089406967, -0.039999961853027344, 0)),
    'shin_L': ('thigh_L', (0, -0.4500000476837158, 0)),
    'foot_L': ('shin_L', (0, -0.45499998331069946, -0.012000000104308128)),
    'thigh_R': ('hips', (-0.08500000089406967, -0.039999961853027344, 0)),
    'shin_R': ('thigh_R', (0, -0.4500000476837158, 0)),
    'foot_R': ('shin_R', (0, -0.45499998331069946, -0.012000000104308128)),
}


def part(name, parent):
    return Part(K, name, parent, JOINTS[name][1])


def outward(p, faces):
    # Closed custom shells get outward normals (the game paints back faces a flat cut colour).
    bmesh.ops.recalc_face_normals(p.bm, faces=list(faces))


def loft(p, sections, c, code='matte', n=12, at=(0, 0, 0), rot=(0, 0, 0)):
    # Elliptical rings (x, y, z, half-width, half-depth) joined into a closed tube.
    rows, verts, faces = [], [], []
    for x, y, z, w, d in sections:
        row = [p.bm.verts.new((x + math.cos(i * math.tau / n) * w, y, z + math.sin(i * math.tau / n) * d))
               for i in range(n)]
        rows.append(row)
        verts += row
    faces.append(p.bm.faces.new(list(reversed(rows[0]))))
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            faces.append(p.bm.faces.new((a[i], a[j], b[j], b[i])))
    faces.append(p.bm.faces.new(rows[-1]))
    outward(p, faces)
    p._finish(verts, at, c, code, rot, True)
    return p


def rod(p, a, b, r, c, code='metal', r2=None, segs=8):
    # Cylinder or cone from local point a (radius r) to b (radius r2).
    a, b = Vector(a), Vector(b)
    v = b - a
    rot = tuple(math.degrees(t) for t in v.to_track_quat('Y', 'Z').to_euler())
    p.cyl(r, v.length, (a + b) / 2, c, code, r2=r2, rot=rot, segs=segs)


def frost(p, at, r, rot=(0, 0, 0)):
    # A small flat frost patch resting on a top surface.
    p.sphere(r, at, FROST, squash=(1, 0.18, 0.8), rot=rot, segs=8, rings=4)


# -- skirt: one elliptical jellyfish bell cut into six hinged panels ---------------------------
# Bell profile in hips space: s runs 0 (waist) to 1 (hem); half-widths (rx, rz) per s.
# The widest x stays inside 0.25 so the hands, which the pose code holds at x ~0.28, clear it.
BELL = [(0.0, 0.125, 0.1), (0.08, 0.158, 0.13), (0.2, 0.198, 0.163), (0.35, 0.226, 0.187),
        (0.55, 0.242, 0.2), (0.75, 0.246, 0.204), (0.9, 0.243, 0.202), (1.0, 0.234, 0.196)]
BELL_TOP, HEM, LOBE = 0.14, -0.40, 0.065


def bell_r(s):
    for (s0, x0, z0), (s1, x1, z1) in zip(BELL, BELL[1:]):
        if s <= s1:
            t = (s - s0) / (s1 - s0)
            return x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
    return BELL[-1][1:]


def bell_y(s, u):
    # Each panel's hem drops into a rounded lobe at its middle (u = 0..1 across the panel).
    hem = HEM - LOBE * math.sin(math.pi * min(max(u, 0.0), 1.0))
    return BELL_TOP + s * (hem - BELL_TOP)


def bell_pt(th, s, u, grow, off):
    rx, rz = bell_r(s)
    return (Vector(((rx + grow) * math.sin(th), bell_y(s, u), (rz + grow) * math.cos(th))) - off)


class Panel:
    def __init__(self, p, off, a0, a1):
        self.p, self.off, self.a0, self.a1 = p, Vector(off), a0, a1

    def u(self, deg):
        return (deg - self.a0) / (self.a1 - self.a0)

    def shell(self, d0, d1, ss, grow, thick, c, code='gloss', nu=6):
        """Closed curved slab over angles d0..d1 (degrees) and profile steps ss, `thick` deep."""
        bm = self.p.bm
        outer, inner = [], []
        for i in range(nu + 1):
            deg = d0 + (d1 - d0) * i / nu
            th, u = math.radians(deg), self.u(deg)
            outer.append([bm.verts.new(bell_pt(th, s, u, grow, self.off)) for s in ss])
            inner.append([bm.verts.new(bell_pt(th, s, u, grow - thick, self.off)) for s in ss])
        nv = len(ss) - 1
        faces = []
        for i in range(nu):
            for j in range(nv):
                faces.append(bm.faces.new((outer[i][j], outer[i + 1][j], outer[i + 1][j + 1], outer[i][j + 1])))
                faces.append(bm.faces.new((inner[i][j], inner[i][j + 1], inner[i + 1][j + 1], inner[i + 1][j])))
            faces.append(bm.faces.new((outer[i][0], inner[i][0], inner[i + 1][0], outer[i + 1][0])))
            faces.append(bm.faces.new((outer[i][nv], outer[i + 1][nv], inner[i + 1][nv], inner[i][nv])))
        for i in (0, nu):
            for j in range(nv):
                faces.append(bm.faces.new((outer[i][j], outer[i][j + 1], inner[i][j + 1], inner[i][j])))
        outward(self.p, faces)
        verts = [v for col in outer + inner for v in col]
        self.p._finish(verts, (0, 0, 0), c, code, (0, 0, 0), True)

    def at(self, deg, s, grow):
        return bell_pt(math.radians(deg), s, self.u(deg), grow, self.off)


# Panel spans (degrees from +z toward +x), split halfway between the original joint directions.
SPLIT = math.degrees(math.atan2(0.12643970549106598, 0.0494999997317791)) / 2  # 34.3
SKIRT = {
    'F': (-SPLIT, SPLIT, 0.0), 'FL': (SPLIT, 90.0, 0.005), 'BL': (90.0, 180 - SPLIT, 0.0),
    'B': (180 - SPLIT, 180 + SPLIT, 0.005), 'BR': (180 + SPLIT, 270.0, 0.0), 'FR': (270.0, 360 - SPLIT, 0.005),
}


def skirt(hips):
    for name, (a0, a1, grow) in SKIRT.items():
        p = part(f'skirt_{name}', hips)
        pn = Panel(p, JOINTS[f'skirt_{name}'][1], a0, a1)
        nu = 5 if name in ('F', 'B') else 4
        lap = 2.5  # neighbours overlap a little so the sway never opens a gap
        # Pink-lilac bell, then a pale lilac-white rim where a real bell turns translucent.
        pn.shell(a0 - lap, a1 + lap, [0.0, 0.08, 0.2, 0.35, 0.55, 0.72], grow, 0.014, LILAC, nu=nu)
        pn.shell(a0 - lap, a1 + lap, [0.72, 0.86, 1.0], grow, 0.014, PALE, nu=nu)
        # Plum waist plate on top, a plum seam rib, and the inner rim's darker underside.
        pn.shell(a0 + 3, a1 - 3, [0.0, 0.07, 0.15], grow + 0.008, 0.024, PLUM, nu=4)
        pn.shell(a1 - 1.5, a1 + 1.5, [0.1, 0.35, 0.6, 0.8, 0.97], grow + 0.004, 0.012, PLUM, nu=1)
        # Coral hem lights: small lenses sitting on the rim band.
        for k in (0.2, 0.5, 0.8):
            deg = a0 + (a1 - a0) * k
            p.sphere(0.012, pn.at(deg, 0.9, grow + 0.003), GLOW, 'glow', squash=(1, 1, 0.45),
                     rot=(0, deg, 0), segs=6, rings=3)
        # Two pale tendrils trail from just inside each hem.
        for k, length in ((0.3, 0.2), (0.7, 0.15)):
            deg = a0 + (a1 - a0) * k
            th = math.radians(deg)
            top = pn.at(deg, 0.96, grow - 0.03)
            tx, tz = math.cos(th), -math.sin(th)
            secs = []
            for t in (0.0, 0.33, 0.67, 1.0):
                wav = 0.018 * math.sin(t * math.pi * 2.2)
                secs.append((top.x + tx * wav, top.y - length * t, top.z + tz * wav,
                             0.011 - 0.007 * t, 0.009 - 0.006 * t))
            loft(p, list(reversed(secs)), PALE, 'gloss', n=5)
        if name in ('FL', 'B', 'FR'):
            mid = (a0 + a1) / 2
            frost(p, pn.at(mid, 0.03, grow + 0.012) + Vector((0, 0.006, 0)), 0.022, rot=(0, mid, 0))
        p.done()


# -- body ---------------------------------------------------------------------------------------
def body(root):
    hips = part('hips', root)
    loft(hips, [(0, -0.115, 0, 0.088, 0.072), (0, -0.05, 0, 0.115, 0.086),
                (0, 0.03, 0, 0.104, 0.078), (0, 0.11, 0, 0.078, 0.064)], PORC, 'gloss', n=14)
    hips.cyl(0.092, 0.03, (0, 0.11, 0), GUN, 'metal', segs=14)
    for s in (-1, 1):
        hips.sphere(0.03, (s * 0.085, -0.04, 0), DARK, 'metal', segs=10, rings=6)
    hips = hips.done()

    chest = part('chest', hips)
    # Segmented gunmetal waist, then a slim porcelain bodice.
    chest.cyl(0.074, 0.05, (0, 0.0, 0), GUN, 'metal', segs=14)
    chest.cyl(0.08, 0.012, (0, 0.03, 0), DARK, 'metal', segs=14)
    loft(chest, [(0, 0.02, 0, 0.078, 0.064), (0, 0.1, 0, 0.087, 0.07), (0, 0.19, 0, 0.11, 0.079),
                 (0, 0.28, 0, 0.126, 0.082), (0, 0.345, -0.005, 0.138, 0.078),
                 (0, 0.39, -0.008, 0.112, 0.066), (0, 0.418, -0.008, 0.05, 0.045)], PORC, 'gloss', n=12)
    for s in (-1, 1):
        chest.sphere(0.05, (s * 0.044, 0.24, 0.042), PORC, 'gloss', squash=(1, 0.85, 0.75), segs=10, rings=6)
    # Plum corset band under the bust and a plum collar at the neck.
    loft(chest, [(0, 0.06, 0, 0.088, 0.073), (0, 0.11, 0, 0.096, 0.077), (0, 0.165, 0, 0.106, 0.082)],
         PLUM, 'gloss', n=14)
    chest.cyl(0.058, 0.04, (0, 0.412, -0.008), PLUM, 'gloss', r2=0.042, segs=14)
    # Gunmetal spine plate on the back.
    chest.box((0.04, 0.26, 0.02), (0, 0.22, -0.082), GUN, 'metal')
    for y in (0.13, 0.22, 0.31):
        chest.box((0.06, 0.016, 0.022), (0, y, -0.086), DARK, 'metal')
    return hips, chest.done()


def head_and_hair(chest):
    head = part('head', chest)
    head.cyl(0.026, 0.12, (0, 0.05, 0), GUN, 'metal', segs=10)
    head.cyl(0.034, 0.012, (0, 0.06, 0), DARK, 'metal', segs=10)
    # Porcelain egg face with an expressionless mask.
    head.sphere(0.09, (0, 0.2, 0.005), PORC, 'gloss', squash=(0.88, 1.12, 0.95), segs=14, rings=9)
    for s in (-1, 1):
        head.sphere(0.02, (s * 0.031, 0.205, 0.077), DARK, 'metal', squash=(1.4, 0.6, 0.35), segs=8, rings=4)
        head.sphere(0.015, (s * 0.031, 0.205, 0.082), GLOW, 'glow', squash=(1.4, 0.5, 0.4), segs=8, rings=4)
        # Round ear pieces: gunmetal housing, plum ring, coral light.
        head.cyl(0.034, 0.03, (s * 0.088, 0.21, 0.0), GUN, 'metal', rot=(0, 0, 90), segs=10)
        head.cyl(0.027, 0.034, (s * 0.088, 0.21, 0.0), PLUM, 'gloss', rot=(0, 0, 90), segs=10)
        head.cyl(0.012, 0.038, (s * 0.088, 0.21, 0.0), GLOW, 'glow', rot=(0, 0, 90), segs=8)
    head.sphere(0.012, (0, 0.135, 0.068), PLUM, 'gloss', squash=(1.3, 0.5, 0.5), segs=6, rings=4)
    head.sphere(0.007, (0, 0.252, 0.077), PLUM, 'gloss', squash=(0.8, 1.4, 0.5), segs=6, rings=4)
    head = head.done()

    hair = part('hair', head)
    # Plum hime cut under the bell: straight bangs, side locks and a back mass.
    hair.sphere(0.097, (0, -0.03, 0.045), PLUM, 'hair', squash=(0.95, 1.05, 0.88), segs=12, rings=7)
    hair.box((0.13, 0.04, 0.03), (0, 0.025, 0.14), PLUM, 'hair', rot=(-15, 0, 0))
    for s in (-1, 1):
        hair.box((0.024, 0.16, 0.07), (s * 0.077, -0.055, 0.105), PLUM, 'hair')
    # The jellyfish bell, tipped up at the front so the face shows.
    bell = dict(at=(0, 0.0, 0.07), rot=(-12, 0, 0))
    loft(hair, [(0, -0.02, 0, 0.15, 0.138), (0, 0.0, 0, 0.174, 0.158), (0, 0.03, 0, 0.178, 0.162),
                (0, 0.075, 0, 0.16, 0.146), (0, 0.115, 0, 0.122, 0.111), (0, 0.145, 0, 0.072, 0.066),
                (0, 0.16, 0, 0.02, 0.02)], LILAC, 'gloss', n=16, **bell)
    loft(hair, [(0, -0.006, 0, 0.181, 0.165), (0, 0.016, 0, 0.183, 0.167)], PLUM, 'gloss', n=16, **bell)
    # Frost on the crown only.
    frost(hair, (0.025, 0.148, 0.045), 0.034, rot=(-12, 0, 0))
    frost(hair, (-0.07, 0.135, 0.0), 0.022, rot=(-12, 0, 20))
    # Trailing tendrils from the bell rim, around the sides and back, flaring out past the arms.
    for s in (-1, 1):
        for deg, length, flare, c in ((62, 0.42, 0.11, PALE), (88, 0.58, 0.13, LILAC), (115, 0.66, 0.1, PALE),
                                      (142, 0.72, 0.06, LILAC), (168, 0.7, 0.04, PALE)):
            th = math.radians(deg)
            ox, oz = s * math.sin(th), math.cos(th)
            root = Vector((0.165 * ox, 0.163 * oz * math.sin(math.radians(12)) - 0.01, 0.07 + 0.15 * oz))
            secs = []
            for t in (0.0, 0.2, 0.4, 0.6, 0.8, 1.0):
                out = flare * math.sqrt(t)
                wav = 0.022 * math.sin(t * math.pi * 2.5 + deg)
                secs.append((root.x + ox * out + oz * wav * s, root.y - length * t,
                             root.z + oz * out * 0.6 - ox * wav * s,
                             0.024 - 0.017 * t, 0.017 - 0.012 * t))
            loft(hair, list(reversed(secs)), c, 'gloss', n=5)
    hair.done()


def limbs(hips, chest):
    for side, s in (('L', 1), ('R', -1)):
        ua = part(f'upperarm_{side}', chest)
        ua.sphere(0.038, (0, 0, 0), GUN, 'metal', segs=10, rings=6)
        ua.sphere(0.058, (s * 0.012, 0.018, 0), PLUM, 'gloss', squash=(1.05, 0.62, 1.05), segs=12, rings=6)
        frost(ua, (s * 0.016, 0.052, -0.006), 0.026)
        loft(ua, [(s * 0.004, -0.03, 0, 0.036, 0.038), (s * 0.015, -0.12, 0, 0.034, 0.036),
                  (s * 0.03, -0.22, 0, 0.028, 0.03), (s * 0.036, -0.265, 0, 0.025, 0.027)], PORC, 'gloss', n=10)
        ua = ua.done()

        fa = part(f'forearm_{side}', ua)
        fa.sphere(0.03, (0, 0, 0), DARK, 'metal', segs=10, rings=6)
        loft(fa, [(s * 0.002, -0.025, 0, 0.03, 0.032), (s * 0.012, -0.1, 0, 0.031, 0.033),
                  (s * 0.026, -0.19, 0.006, 0.024, 0.026), (s * 0.03, -0.215, 0.008, 0.023, 0.025)],
             PORC, 'gloss', n=10)
        fa.cyl(0.033, 0.04, (s * 0.027, -0.198, 0.008), PLUM, 'gloss', segs=12)
        fa = fa.done()

        hand = part(f'hand_{side}', fa)
        hand.sphere(0.021, (0, 0, 0), GUN, 'metal', segs=10, rings=6)
        hand.box((0.03, 0.065, 0.05), (0, -0.045, 0.012), PORC, 'gloss')
        hand.box((0.036, 0.022, 0.056), (0, -0.082, 0.012), GUN, 'metal')
        # Three long hooked claws, fanned slightly away from the body.
        for k, z in enumerate((-0.012, 0.012, 0.036)):
            x0, x1, x2 = s * 0.005 * k, s * (0.012 + 0.01 * k), s * (0.024 + 0.014 * k)
            a, b, c = (x0, -0.09, z), (x1, -0.32, z + 0.03), (x2, -0.55, z + 0.075)
            hand.sphere(0.014, a, DARK, 'metal', segs=6, rings=4)
            rod(hand, a, b, 0.013, PORC, 'metal', r2=0.009, segs=6)
            rod(hand, b, c, 0.009, PORC, 'metal', r2=0.003, segs=6)
        hand.done()

        th = part(f'thigh_{side}', hips)
        th.sphere(0.048, (0, 0, 0), GUN, 'metal', segs=10, rings=6)
        loft(th, [(0, -0.03, 0, 0.06, 0.064), (0, -0.15, 0, 0.056, 0.06), (0, -0.3, 0, 0.046, 0.05),
                  (0, -0.41, 0, 0.04, 0.043)], PORC, 'gloss', n=10)
        th.cyl(0.05, 0.02, (0, -0.39, 0), DARK, 'metal', segs=12)
        th = th.done()

        sh = part(f'shin_{side}', th)
        sh.sphere(0.04, (0, 0, 0), GUN, 'metal', segs=10, rings=6)
        sh.sphere(0.03, (0, -0.005, 0.034), PORC, 'gloss', squash=(1, 1.1, 0.6), segs=10, rings=6)
        loft(sh, [(0, -0.035, 0, 0.04, 0.042), (0, -0.13, 0, 0.044, 0.048), (0, -0.3, 0, 0.032, 0.034),
                  (0, -0.42, 0, 0.026, 0.028)], PORC, 'gloss', n=10)
        sh.cyl(0.032, 0.04, (0, -0.385, 0), PLUM, 'gloss', segs=10)
        sh = sh.done()

        ft = part(f'foot_{side}', sh)
        ft.sphere(0.024, (0, 0, 0), GUN, 'metal', segs=10, rings=6)
        # Plum heeled shoes; heel and toe both reach the sole at local y -0.072 (world ~0.003).
        ft.box((0.045, 0.06, 0.04), (0, -0.042, -0.02), PLUM, 'gloss')
        ft.box((0.062, 0.045, 0.11), (0, -0.03, 0.045), PLUM, 'gloss', rot=(-12, 0, 0))
        ft.box((0.064, 0.035, 0.08), (0, -0.0545, 0.115), PLUM, 'gloss')
        ft.box((0.066, 0.01, 0.024), (0, -0.004, 0.035), DARK, 'metal', rot=(-12, 0, 0))
        frost(ft, (0, -0.036, 0.13), 0.02)
        ft.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    hips, chest = body(root)
    skirt(hips)
    head_and_hair(chest)
    limbs(hips, chest)
    return root


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=str(REPO / 'public/assets/models/doll.glb'))
    a = ap.parse_args(argv)
    kit.export_glb(build(), Path(a.out))
    print('EXPORTED', a.out)
