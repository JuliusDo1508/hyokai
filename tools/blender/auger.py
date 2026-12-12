"""Auger: a drill-nose lobster burrower. A domed cobalt-blue carapace with round shoulder plates crusted
with barnacles, four tapering abdomen plates and a five-blade tail fan; a big yellow screw drill with a
black spiral groove sticks out where the face should be, flanked by coral-red eye dots, with two big
pincer claws at its sides and six thin gunmetal walking legs under the shell.

Run: python -m tools.blender.run tools/blender/auger.py --out public/assets/models/auger.glb
Shapes use game axes: x = the model's left, y up, z forward. Every part's origin is the original
joint (numbers copied from .placeholder/public/assets/models/auger.glb); only the shapes changed.
The game (src/game/pose_extra.ts poseAuger) spins `drill` about its z axis, lifts each `claw_*` about x,
sways `tail` about y and pitches the whole `body`, so the drill is built round its joint's z axis.
The spit attack (src/game/foes.ts) spawns its fan of shots at radius 0.5 straight ahead, 0.75 up:
the glowing slot vent above the drill sits there (centred, front face at z 0.5-0.54, y 0.75).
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

K = "auger"
# Own identity: cobalt shell, pale blue underside, yellow drill with a black groove, bone barnacles.
BLUE, PALE = H("2d58a8"), H("a9c3e6")
YELLOW, BLACK = H("e8b92a"), H("141518")
BONE = H("d6cfbf")
# Shared enemy cues.
METAL, DARK = H("3b3f47"), H("26282d")
FROST, CORAL = H("dfeef5"), H("ff4a3d")
X90 = (90, 0, 0)

# Numbers copied verbatim from the original model.
OFFSETS = {
    "body": (0, 0.44999998807907104, 0),
    "claw_L": (0.3199999928474426, -0.09999999403953552, 0.44999998807907104),
    "claw_R": (-0.3199999928474426, -0.09999999403953552, 0.44999998807907104),
    "drill": (0, 0, 0.4699999988079071),
    "tail": (0, -0.04999998211860657, -0.6000000238418579),
}
PARENT = {"body": None, "claw_L": "body", "claw_R": "body", "drill": "body", "tail": "body"}


def joint_world(name):
    """A part's joint in model space: its offset plus its parents' offsets."""
    v = Vector(OFFSETS[name])
    while PARENT[name]:
        name = PARENT[name]
        v += Vector(OFFSETS[name])
    return v


def rgba(rgb, code):
    lin = [kit.srgb_to_linear(c) for c in rgb]
    return (lin[0], lin[1], lin[2], kit.CODES[code])


class W:
    """Wraps a Part so shapes are placed in model (world) coordinates; it subtracts the joint."""

    def __init__(self, name, parent):
        self.p = Part(K, name, parent, OFFSETS[name])
        self.j = joint_world(name)

    def at(self, v):
        return tuple(Vector(v) - self.j)

    def paint(self, faces, rgb, code="matte"):
        c = rgba(rgb, code)
        for f in faces:
            for loop in f.loops:
                loop[self.p.col] = c

    def two_tone(self, verts, rgb, code="matte", test=lambda n: n.y < -0.35):
        """Repaint the faces of a finished shape whose normal passes `test` (default: facing down)."""
        faces = {f for v in verts for f in v.link_faces}
        for f in faces:
            f.normal_update()
        self.paint([f for f in faces if test(f.normal)], rgb, code)

    def box(self, size, at, c, code="matte", rot=(0, 0, 0)):
        self.p.box(size, self.at(at), c, code, rot=rot)

    def ell(self, radii, at, c, code="matte", under=None, rot=(0, 0, 0), segs=14, rings=8, test=None):
        """Ellipsoid with radii (x, y, z) centred at `at`; `under` paints its downward faces."""
        res = bmesh.ops.create_uvsphere(self.p.bm, u_segments=segs, v_segments=rings, radius=1.0)
        bmesh.ops.scale(self.p.bm, vec=Vector(radii), verts=res["verts"])
        self.p._finish(res["verts"], self.at(at), c, code, rot, True)
        if under:
            self.two_tone(res["verts"], under, "matte", test or (lambda n: n.y < -0.35))
        return res["verts"]

    def rod(self, a, b, r, c, code="matte", r2=None, segs=10):
        """Cylinder (cone with r2) from world point a (radius r) to b (radius r2)."""
        a, b = Vector(a), Vector(b)
        v = b - a
        rot = tuple(math.degrees(t) for t in v.to_track_quat("Y", "Z").to_euler())
        self.p.cyl(r, v.length, self.at((a + b) / 2), c, code, r2=r2, rot=rot, segs=segs)

    def zcyl(self, r, z0, z1, x, y, c, code="matte", r2=None, segs=14):
        """Cylinder lying along +z from z0 to z1 (r at z0, r2 at z1), axis at (x, y)."""
        self.p.cyl(r, z1 - z0, self.at((x, y, (z0 + z1) / 2)), c, code, r2=r2, rot=X90, segs=segs)

    def loft(self, sections, c, code="matte", under=None, n=16):
        """Closed shell through rings across z: sections are (z, cy, half width, height above cy, depth below cy).

        Each ring is two half-ellipses (domed top, flatter bottom); `under` paints the downward faces."""
        bm = self.p.bm
        rings, verts = [], []
        for z, cy, hw, top, bot in sections:
            ring = []
            for i in range(n):
                a = i * math.tau / n
                s = math.sin(a)
                ring.append(bm.verts.new(self.at((hw * math.cos(a), cy + s * (top if s > 0 else bot), z))))
            rings.append(ring)
            verts += ring
        faces = [bm.faces.new(rings[0]), bm.faces.new(list(reversed(rings[-1])))]
        for p, q in zip(rings, rings[1:]):
            for i in range(n):
                k = (i + 1) % n
                faces.append(bm.faces.new((p[i], p[k], q[k], q[i])))
        bmesh.ops.recalc_face_normals(bm, faces=faces)
        self.p._finish(verts, (0, 0, 0), c, code, (0, 0, 0), True)
        if under:
            self.two_tone(verts, under)
        return verts

    def done(self):
        return self.p.done()


def unit(*v):
    return Vector(v).normalized()


def on_ell(centre, radii, u):
    """Point on an ellipsoid's surface in direction u, and the surface normal there."""
    p = Vector(centre) + Vector((radii[0] * u.x, radii[1] * u.y, radii[2] * u.z))
    n = Vector((u.x / radii[0], u.y / radii[1], u.z / radii[2])).normalized()
    return p, n


def top_y(sections, x, z):
    """Height of a loft's top surface at (x, z), interpolating its sections linearly."""
    for a, b in zip(sections, sections[1:]):
        if b[0] <= z <= a[0]:
            t = (a[0] - z) / (a[0] - b[0])
            cy, hw, top = (a[i] + (b[i] - a[i]) * t for i in (1, 2, 3))
            return cy + top * math.sqrt(max(0.0, 1 - (x / hw) ** 2))
    raise ValueError(z)


def frost(w, at, r, squash=(1, 0.24, 0.8)):
    """A small flattened frost patch lying on a top surface."""
    w.ell((r * squash[0], r * squash[1], r * squash[2]), at, FROST, segs=8, rings=4)


def barnacle(w, p, n, r=0.026):
    """A short bone cone standing on the surface along normal n, with a dark opening on top."""
    base, tip = p - n * 0.012, p + n * 0.03
    w.rod(base, tip, r, BONE, r2=r * 0.6, segs=6)
    w.rod(tip - n * 0.004, tip + n * 0.003, r * 0.42, DARK, segs=6)


# Head shell, front (z = 0.53, around the drill) to back (z = -0.14).
CARAPACE = [
    (0.53, 0.51, 0.22, 0.19, 0.17),
    (0.47, 0.5, 0.33, 0.32, 0.26),
    (0.33, 0.5, 0.40, 0.39, 0.29),
    (0.12, 0.5, 0.42, 0.405, 0.3),
    (-0.05, 0.5, 0.39, 0.37, 0.28),
    (-0.14, 0.5, 0.32, 0.29, 0.22),
]
# Abdomen plates: (front z, rear z, cy, half width, height above, depth below).
PLATES = [
    (-0.11, -0.255, 0.53, 0.30, 0.20, 0.17),
    (-0.27, -0.395, 0.505, 0.27, 0.18, 0.15),
    (-0.41, -0.52, 0.48, 0.24, 0.16, 0.13),
    (-0.535, -0.615, 0.455, 0.21, 0.14, 0.12),
]


def plate(w, zf, zr, cy, hw, top, bot):
    """One armoured abdomen ring: tucked-in front, full middle, slightly narrower rear."""
    L = zf - zr
    w.loft([
        (zf, cy - 0.01, hw * 0.88, top * 0.82, bot * 0.85),
        (zf - L * 0.3, cy, hw, top, bot),
        (zr, cy - 0.005, hw * 0.95, top * 0.9, bot * 0.92),
    ], BLUE, under=PALE)


def sec_at(sections, z):
    """A loft's ring (cy, half width, top, bottom) at z, interpolating its sections linearly."""
    for a, b in zip(sections, sections[1:]):
        if b[0] <= z <= a[0]:
            t = (a[0] - z) / (a[0] - b[0])
            return tuple(a[i] + (b[i] - a[i]) * t for i in (1, 2, 3, 4))
    raise ValueError(z)


def body(root):
    w = W("body", root)
    w.loft(CARAPACE, BLUE, under=PALE)
    # A dark seam ring splits the head shell into a front helmet and a back plate.
    cy, hw, top, bot = sec_at(CARAPACE, 0.03)
    w.loft([(0.045, cy, hw + 0.012, top + 0.012, bot + 0.01), (0.015, cy, hw + 0.012, top + 0.012, bot + 0.01)],
           DARK, "metal", n=16)
    # Round shoulder plates over the claw roots, crusted with barnacles on their outer tops.
    for s in (-1, 1):
        c, r = (s * 0.3, 0.66, 0.27), (0.15, 0.14, 0.17)
        w.ell(r, c, BLUE, segs=14, rings=8)
        for ux, uy, uz, br in ((0.5, 0.8, 0.05, 0.032), (0.78, 0.5, -0.12, 0.028), (0.38, 0.85, -0.32, 0.024),
                               (0.8, 0.45, 0.28, 0.024), (0.5, 0.72, 0.45, 0.021)):
            p, n = on_ell(c, r, unit(s * ux, uy, uz))
            barnacle(w, p, n, br)
        p, _ = on_ell(c, r, unit(-s * 0.3, 1, -0.1))
        frost(w, p - Vector((0, 0.004, 0)), 0.038)
    # Two small frost patches on the head shell's top.
    for x, z, r in ((0.08, 0.19, 0.055), (-0.11, -0.06, 0.04)):
        frost(w, (x, top_y(CARAPACE, x, z) - 0.006, z), r)
    # Drill socket: a dark ring the drill's collar spins in front of.
    w.zcyl(0.228, 0.42, 0.505, 0, 0.45, DARK, "metal", segs=16)
    w.zcyl(0.236, 0.47, 0.5, 0, 0.45, METAL, "metal", segs=16)
    # Spit vent above the drill: the attack's shots spawn here (0 across, 0.75 up, 0.5 ahead).
    w.box((0.23, 0.08, 0.075), (0, 0.75, 0.5), DARK, "metal")
    w.box((0.19, 0.036, 0.02), (0, 0.748, 0.53), CORAL, "glow")
    w.ell((0.15, 0.03, 0.06), (0, 0.8, 0.5), BLUE, segs=12, rings=6)  # brow over the vent
    # Coral-red eye dots in dark sockets beside the drill.
    for s in (-1, 1):
        for x, y, z, r in ((0.25, 0.62, 0.49, 0.032), (0.315, 0.53, 0.475, 0.022)):
            w.ell((r * 1.35,) * 3, (s * x, y, z), DARK, "metal", segs=8, rings=4)
            w.ell((r,) * 3, (s * x, y, z + r * 0.6), CORAL, "glow", segs=8, rings=4)
    # Abdomen: dark core showing in the gaps between four blue plates.
    w.loft([
        (-0.09, 0.53, 0.25, 0.16, 0.14),
        (-0.4, 0.48, 0.2, 0.13, 0.11),
        (-0.63, 0.445, 0.16, 0.11, 0.1),
    ], DARK, "metal", n=12)
    for pl in PLATES:
        plate(w, *pl)
    # Six walking legs splay out from under the shell rim; front ones reach forward, back ones back.
    for s in (-1, 1):
        for z, dz in ((0.25, 0.07), (0.06, 0.0), (-0.13, -0.07)):
            hip, knee, foot = (s * 0.22, 0.3, z), (s * 0.37, 0.37, z + dz * 0.4), (s * 0.465, 0.012, z + dz)
            w.rod(hip, knee, 0.034, DARK, "metal", r2=0.03, segs=8)
            w.ell((0.036,) * 3, knee, DARK, "metal", segs=8, rings=4)
            w.rod(knee, foot, 0.03, METAL, "metal", r2=0.009, segs=8)
    return w.done()


def drill(bodyo):
    """Screw drill along the joint's +z: dark collar, then a yellow cone with one black spiral groove."""
    w = W("drill", bodyo)
    j = w.j
    w.zcyl(0.205, j.z - 0.002, j.z + 0.062, 0, j.y, DARK, "metal", segs=16)
    w.zcyl(0.198, j.z + 0.04, j.z + 0.07, 0, j.y, METAL, "metal", segs=16)
    # The spiral below is built straight in the part's local space (origin = joint, spin axis = +z).
    bm = w.p.bm
    M, N, turns, groove = 18, 22, 3.0, 6          # columns around, rings along, spiral turns, groove width
    z0, z1, r0 = 0.06, 0.5, 0.19
    rings = []
    for i in range(N):
        t = i / N
        r = r0 * (1 - t) ** 0.9
        ring = []
        for k in range(M):
            # The grid twists with t, so column k follows a helix: columns 0..5 are the groove.
            a = k * math.tau / M + turns * math.tau * t
            d = 0.17 * math.sin(math.pi * k / groove) if k < groove else 0.0
            ring.append(bm.verts.new(((r * (1 - d)) * math.cos(a), (r * (1 - d)) * math.sin(a), z0 + (z1 - z0) * t)))
        rings.append(ring)
    tip = bm.verts.new((0, 0, z1))
    faces = {}
    for p, q in zip(rings, rings[1:]):
        for k in range(M):
            n = (k + 1) % M
            faces[bm.faces.new((p[k], p[n], q[n], q[k]))] = k
    for k in range(M):
        faces[bm.faces.new((rings[-1][k], rings[-1][(k + 1) % M], tip))] = k
    cap = bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.recalc_face_normals(bm, faces=list(faces) + [cap])
    for f, k in faces.items():
        f.smooth = True
        w.paint([f], BLACK if k < groove else YELLOW, "matte" if k < groove else "gloss")
    w.paint([cap], DARK, "metal")
    return w.done()


def claw(bodyo, side, s):
    """Big pincer: ball shoulder, short arm down to the wrist, a fat palm on the floor and two fingers."""
    w = W(f"claw_{side}", bodyo)
    j = w.j

    def L(x, y, z):  # claw-local offsets (x mirrored by side) to model space
        return (j.x + s * x, j.y + y, j.z + z)

    w.ell((0.066,) * 3, L(0, 0, 0), DARK, "metal", segs=10, rings=6)
    w.rod(L(0, 0, 0), L(0.02, -0.15, 0.1), 0.058, BLUE, r2=0.05, segs=10)
    w.ell((0.05,) * 3, L(0.02, -0.15, 0.1), DARK, "metal", segs=10, rings=6)
    palm_c, palm_r = L(0.02, -0.245, 0.16), (0.105, 0.095, 0.13)
    w.ell(palm_r, palm_c, BLUE, under=PALE, segs=14, rings=8)
    # Two long fingers bow apart then hook together at the tips; pale teeth line the inner edges.
    y = -0.25
    for fx, r0, rm in (((0.06, 0.098, 0.03, 0.44), 0.06, 0.042), ((-0.04, -0.066, -0.004, 0.43), 0.052, 0.036)):
        base, mid, tip = L(fx[0], y, 0.22), L(fx[1], y, 0.33), L(fx[2], y - 0.005, fx[3])
        inner = -1 if fx[0] > 0 else 1  # sign (claw-local x) that points into the gap
        w.rod(base, mid, r0, BLUE, r2=rm, segs=10)
        w.ell((rm,) * 3, mid, BLUE, segs=10, rings=5)
        w.rod(mid, tip, rm, BLUE, r2=0.007, segs=10)
        for a in (Vector(base).lerp(Vector(mid), 0.45), Vector(mid), Vector(mid).lerp(Vector(tip), 0.4)):
            a = a.copy()
            a.x += s * inner * (rm - 0.008)
            b = a.copy()
            b.x += s * inner * 0.03
            w.rod(a, b, 0.014, PALE, r2=0.002, segs=6)
    frost(w, (palm_c[0] - s * 0.01, palm_c[1] + palm_r[1] - 0.008, palm_c[2] - 0.03), 0.04)
    return w.done()


def tail(bodyo):
    """Last abdomen plate, then a five-blade fan tilted up a little behind it."""
    w = W("tail", bodyo)
    w.loft([(-0.57, 0.42, 0.14, 0.1, 0.08), (-0.69, 0.415, 0.15, 0.09, 0.075)], DARK, "metal", n=12)
    plate(w, -0.63, -0.705, 0.425, 0.18, 0.12, 0.1)
    root = Vector((0, 0.425, -0.69))
    w.ell((0.05,) * 3, root, DARK, "metal", segs=8, rings=6)
    pitch = 20
    for yaw, dist, half, wid in ((0, 0.085, 0.085, 0.062), (33, 0.095, 0.09, 0.056), (-33, 0.095, 0.09, 0.056),
                                 (68, 0.1, 0.095, 0.05), (-68, 0.1, 0.095, 0.05)):
        d = Vector((-math.sin(math.radians(yaw)) * math.cos(math.radians(pitch)), math.sin(math.radians(pitch)),
                    -math.cos(math.radians(yaw)) * math.cos(math.radians(pitch))))
        c = root + d * dist
        w.ell((wid, 0.018, half), c, BLUE, under=PALE, rot=(pitch, yaw, 0), segs=12, rings=6)
        if yaw == 0:
            frost(w, c + d * 0.02 + Vector((0, 0.014, 0)), 0.03, (1, 0.3, 1.2))
    return w.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    b = body(root)
    drill(b)
    claw(b, "L", 1)
    claw(b, "R", -1)
    tail(b)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/auger.glb"))
    a = ap.parse_args(argv)
    kit.export_glb(build(), Path(a.out))
    print("EXPORTED", a.out)
