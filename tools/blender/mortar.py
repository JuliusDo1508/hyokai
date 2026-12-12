"""Mortar: a sand-tan sea-spider mortar walker.

A low, round sand-tan hull on four long, thin dark-tan spider legs with gunmetal joints.
A short, wide black mortar sleeve (tube) sits in a gunmetal yoke on top, and its long black
barrel points forward and slightly up. A small gunmetal sensor head with a coral-red lens
looks out from the front.

Every joint translation and the hierarchy are copied from the original GLB
(.placeholder/public/assets/models/mortar.glb). Shapes are in game axes (x = the model's
left, y up, z forward), each part's origin at its joint, feet on y = 0.

The muzzle is placed for the game's shell spawn point (src/game/foes.ts: muzzle ahead
0.38 * scale, y 2.66 * scale, at a model scale of 1.25). When the mortar fires, the pose code
pitches the tube up by 1.08 rad and the hull drops 0.05 and pitches up 0.04 rad, so at rest
the muzzle sits about 1.14 in front of the tube pivot, almost level with it.
"""
import argparse
import math
import sys
from pathlib import Path

import bmesh
from mathutils import Matrix, Vector

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = "mortar"
SAND, LEGC, TUBE = H("c9a36b"), H("8a6a3d"), H("24262a")
CORAL, GUN, DARK, FROST = H("ff4a3d"), H("3b3f47"), H("26282d"), H("dfeef5")
BONE, BORE = H("d6c7a4"), H("121315")  # barnacle shells; the dark inside of the muzzle

# Joints, copied from the original GLB (parent-relative translations).
HULL_J = (0, 0.7400000095367432, 0)
TUBE_J = (0, 0.41999995708465576, -0.17000000178813934)
BARREL_J = (0, 0, 0.27000001072883606)
SENSOR_J = (0, 0, 0.7200000286102295)
LEG_J = {
    "BL": (0.33000001311302185, -0.07999998331069946, -0.4000000059604645),
    "BR": (-0.33000001311302185, -0.07999998331069946, -0.4000000059604645),
    "FL": (0.33000001311302185, -0.07999998331069946, 0.4399999976158142),
    "FR": (-0.33000001311302185, -0.07999998331069946, 0.4399999976158142),
}
SHIN_J = (0.20000001788139343, -0.2199999988079071, -0.15000000596046448)  # x mirrored on R
FOOT_J = (0.06999999284744263, -0.320000022649765, 0.21000000834465027)  # x mirrored on R

# Hull: a low elliptical drum in hull-local space, equator at the hull joint.
HW, HD = 0.44, 0.62
# (y, scale of HW/HD) from the belly up to the equator, then from the equator to the deck.
LOWER = [(-0.18, 0.40), (-0.165, 0.66), (-0.14, 0.82), (-0.10, 0.93), (-0.05, 0.985), (0.0, 1.0)]
UPPER = [(0.0, 1.0), (0.05, 0.99), (0.10, 0.95), (0.14, 0.88), (0.17, 0.77), (0.19, 0.62),
         (0.198, 0.42), (0.201, 0.2)]

# Mortar line, in tube-local space: the muzzle centre and the barrel direction (6 deg up).
TILT = math.radians(6)
AXIS = Vector((0, math.sin(TILT), math.cos(TILT)))
MUZZLE = Vector((0, 0.02, 1.14))
BARREL_OFF = Vector(BARREL_J)


# -- helpers -------------------------------------------------------------------------------------
def finish(p):
    """Point every face outward (the shells below are all closed), then build the part."""
    bmesh.ops.recalc_face_normals(p.bm, faces=list(p.bm.faces))
    return p.done()


def basis_rot(y_axis, up_hint=(0, 1, 0)):
    """Euler XYZ (degrees) turning local +Y onto y_axis, local +Z as close to up_hint as it goes."""
    y = Vector(y_axis).normalized()
    up = Vector(up_hint)
    z = (up - y * up.dot(y))
    if z.length < 1e-6:
        z = Vector((0, 0, 1)) - y * y.z
    z.normalize()
    x = y.cross(z)
    m = Matrix((x, y, z)).transposed()
    return tuple(math.degrees(a) for a in m.to_euler("XYZ"))


def rod(p, a, b, r, colour, code="metal", r2=None, segs=12):
    """Cylinder (or cone) from point a to point b."""
    a, b = Vector(a), Vector(b)
    p.cyl(r, (b - a).length, (a + b) / 2, colour, code, r2=r2, rot=basis_rot(b - a), segs=segs)


def beam(p, a, b, w, t, colour, code="matte"):
    """Box from a to b, w wide and t thick, its thickness kept as upright as the line allows."""
    a, b = Vector(a), Vector(b)
    p.box((w, (b - a).length, t), (a + b) / 2, colour, code, rot=basis_rot(b - a))


def top_dir(v):
    """The upright unit vector square to v (the 'top' of a beam running along v)."""
    v = Vector(v).normalized()
    up = Vector((0, 1, 0))
    return (up - v * up.dot(v)).normalized()


def loft(p, rings, colour, code="matte", n=20):
    """Closed elliptical shell through rings (y, half-width, half-depth), bottom to top."""
    rr, vs = [], []
    for y, rx, rz in rings:
        ring = [p.bm.verts.new((rx * math.sin(i * math.tau / n), y, rz * math.cos(i * math.tau / n)))
                for i in range(n)]
        rr.append(ring)
        vs += ring
    p.bm.faces.new(rr[0])
    p.bm.faces.new(rr[-1])
    for lo, up in zip(rr, rr[1:]):
        for i in range(n):
            j = (i + 1) % n
            p.bm.faces.new((lo[i], lo[j], up[j], up[i]))
    p._finish(vs, (0, 0, 0), colour, code, (0, 0, 0), True)


def frustum(p, y0, y1, lo, hi, colour, code="matte"):
    """Rectangular frustum: lo and hi are (x0, x1, z0, z1) at heights y0 and y1."""
    vs = []
    for y, (x0, x1, z0, z1) in ((y0, lo), (y1, hi)):
        vs += [p.bm.verts.new(c) for c in ((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1))]
    p.bm.faces.new(vs[0:4])
    p.bm.faces.new(vs[4:8])
    for i in range(4):
        j = (i + 1) % 4
        p.bm.faces.new((vs[i], vs[j], vs[j + 4], vs[i + 4]))
    p._finish(vs, (0, 0, 0), colour, code, (0, 0, 0), False)


def hull_s(y):
    """Hull scale (of HW/HD) at height y, from the profile tables."""
    prof = LOWER + UPPER[1:]
    for (y0, s0), (y1, s1) in zip(prof, prof[1:]):
        if y0 <= y <= y1:
            return s0 + (s1 - s0) * (y - y0) / (y1 - y0)
    return prof[-1][1] if y > 0 else prof[0][1]


def deck_y(x, z):
    """Height of the hull's upper surface over (x, z)."""
    s = math.hypot(x / HW, z / HD)
    for (y0, s0), (y1, s1) in zip(UPPER, UPPER[1:]):
        if s1 <= s <= s0:
            return y0 + (y1 - y0) * (s0 - s) / (s0 - s1)
    return UPPER[-1][0] if s < UPPER[-1][1] else 0.0


def hull_pt(theta, y, off=0.0):
    """Point on the hull side at azimuth theta (deg, 0 = front, 90 = left) and height y, and its normal."""
    def at(t, yy):
        s = hull_s(yy)
        t = math.radians(t)
        return Vector((HW * s * math.sin(t), yy, HD * s * math.cos(t)))
    p = at(theta, y)
    n = (at(theta + 0.5, y) - at(theta - 0.5, y)).cross(at(theta, y + 0.005) - at(theta, y - 0.005))
    n = n.normalized()
    if n.dot(Vector((p.x, 0, p.z))) < 0:
        n = -n
    return p + n * off, n


def frost(p, x, z, w, d, lift=0.004):
    """A small, flat frost patch lying on the hull deck."""
    p.sphere(1, (x, deck_y(x, z) + lift, z), FROST, "matte", squash=(w, 0.012, d), segs=10, rings=5)


def barnacles(p, theta, y, seed):
    """A cluster of three or four small cone shells with dark mouths on the hull side."""
    offs = [(0, 0, 0.028), (9, 0.025, 0.022), (-8, 0.02, 0.019), (4, -0.03, 0.018)][: 3 + seed % 2]
    for dt, dy, r in offs:
        at, n = hull_pt(theta + dt, y + dy)
        rod(p, at - n * 0.01, at + n * 0.022, r, BONE, "matte", r2=r * 0.6, segs=8)
        rod(p, at + n * 0.021, at + n * 0.025, r * 0.4, DARK, "matte", segs=8)


def on_axis(s, origin=Vector((0, 0, 0))):
    """Point s along the mortar line (s = 0 at the muzzle, negative towards the breech)."""
    return MUZZLE + AXIS * s - origin


def axis_cyl(p, r, s0, s1, colour, code, origin=Vector((0, 0, 0)), segs=16):
    rod(p, on_axis(s0, origin), on_axis(s1, origin), r, colour, code, segs=segs)


# -- parts ---------------------------------------------------------------------------------------
def hull(root):
    p = Part(K, "hull", root, HULL_J)
    loft(p, [(y, HW * s, HD * s) for y, s in LOWER], SAND)
    loft(p, [(y, HW * s, HD * s) for y, s in UPPER], SAND)
    # Gunmetal belt around the equator and the machinery under the belly.
    loft(p, [(-0.035, HW + 0.014, HD + 0.014), (0.035, HW + 0.014, HD + 0.014)], GUN, "metal")
    p.cyl(0.17, 0.05, (0, -0.19, 0.0), DARK, "metal", segs=16)
    # A thin dark seam around the deck plate, so the top reads as a lid from the high camera.
    loft(p, [(0.163, HW * 0.795, HD * 0.795), (0.175, HW * 0.762, HD * 0.762)], DARK, "metal")
    # Hip sockets: dark bosses where each leg leaves the belly.
    for j in LEG_J.values():
        hip = Vector(j)
        out = Vector((hip.x, 0, hip.z)).normalized()
        rod(p, hip - out * 0.09, hip - out * 0.01, 0.07, DARK, "metal", segs=12)
    # Turret ring and the yoke that carries the mortar's trunnions.
    tz = TUBE_J[2]
    ty = deck_y(0, tz)
    p.cyl(0.2, 0.04, (0, ty + 0.005, tz), GUN, "metal", segs=16)
    p.cyl(0.165, 0.012, (0, ty + 0.028, tz), DARK, "metal", segs=16)
    for sx in (-1, 1):
        p.box((0.035, TUBE_J[1] - ty, 0.15), (sx * 0.15, (TUBE_J[1] + ty) / 2, tz), GUN, "metal")
        p.cyl(0.072, 0.035, (sx * 0.15, TUBE_J[1], tz), GUN, "metal", rot=(0, 0, 90), segs=14)
        p.cyl(0.03, 0.045, (sx * 0.15, TUBE_J[1], tz), DARK, "metal", rot=(0, 0, 90), segs=10)
    # Side handrails (dark pipe loops) on the left and right of the upper hull.
    for sx in (-1, 1):
        y = 0.07
        a, _ = hull_pt(sx * 74, y, -0.02)
        b, _ = hull_pt(sx * 106, y, -0.02)
        ao, bo = Vector((sx * 0.5, y, a.z)), Vector((sx * 0.5, y, b.z))
        rod(p, a, ao, 0.018, DARK)
        rod(p, b, bo, 0.018, DARK)
        rod(p, ao, bo, 0.018, DARK)
        for c in (ao, bo):
            p.sphere(0.02, c, DARK, "metal", segs=8, rings=5)
    # Sensor mount: a gunmetal bracket out to the sensor neck.
    p.box((0.1, 0.06, 0.12), (0, -0.005, SENSOR_J[2] - 0.07), GUN, "metal")
    # Rear: a shell locker with two dark exhaust stubs.
    p.box((0.28, 0.15, 0.12), (0, 0.0, -0.62), GUN, "metal")
    p.box((0.24, 0.02, 0.10), (0, 0.083, -0.62), SAND)
    for sx in (-1, 1):
        rod(p, (sx * 0.08, 0.06, -0.6), (sx * 0.08, 0.13, -0.6), 0.025, DARK, segs=10)
    # Barnacles on the lower sides and frost only on the deck.
    for i, (theta, y) in enumerate([(62, -0.07), (-128, -0.06), (168, -0.09), (-58, -0.1), (122, -0.11)]):
        barnacles(p, theta, y, i)
    frost(p, 0.17, 0.2, 0.08, 0.06)
    frost(p, -0.2, 0.08, 0.06, 0.09)
    frost(p, 0.14, -0.4, 0.07, 0.05)
    return finish(p)


def sensor(hull_ob):
    """A turntable at the hull front swings a short arm; the head sits at the front-left edge,
    clear of the barrel, so the high camera sees it."""
    p = Part(K, "sensor", hull_ob, SENSOR_J)
    hx, hz = 0.22, -0.17
    p.cyl(0.05, 0.07, (0, 0.0, 0), DARK, "metal", segs=12)
    beam(p, (0, 0.0, 0), (hx, 0.0, hz), 0.06, 0.05, GUN, "metal")
    p.cyl(0.04, 0.05, (hx, 0.0, hz), DARK, "metal", segs=10)
    p.cyl(0.032, 0.13, (hx, 0.07, hz), GUN, "metal", segs=10)
    p.cyl(0.088, 0.035, (hx, 0.135, hz), DARK, "metal", segs=16)
    p.sphere(0.085, (hx, 0.16, hz), GUN, "metal", squash=(1.0, 0.85, 1.0), segs=14, rings=8)
    p.cyl(0.055, 0.03, (hx, 0.165, hz + 0.074), DARK, "metal", rot=(90, 0, 0), segs=14)
    p.cyl(0.044, 0.03, (hx, 0.165, hz + 0.083), CORAL, "glow", rot=(90, 0, 0), segs=14)
    p.sphere(1, (hx, 0.23, hz - 0.01), FROST, "matte", squash=(0.045, 0.009, 0.035), segs=10, rings=5)
    return finish(p)


def tube(hull_ob):
    p = Part(K, "tube", hull_ob, TUBE_J)
    # Short, wide black sleeve with a gunmetal breech cap and a sand clamp band.
    axis_cyl(p, 0.12, -1.32, -0.92, TUBE, "metal")
    axis_cyl(p, 0.1, -1.355, -1.315, GUN, "metal")
    axis_cyl(p, 0.128, -1.02, -0.97, SAND, "matte")
    axis_cyl(p, 0.128, -1.27, -1.23, SAND, "matte")
    # Trunnion pins into the yoke.
    p.cyl(0.035, 0.34, (0, 0, 0), GUN, "metal", rot=(0, 0, 90), segs=10)
    # Frost on top of the sleeve.
    top = on_axis(-1.12) + Vector((0, 0.12, 0))
    p.sphere(1, top, FROST, "matte", squash=(0.06, 0.012, 0.08), rot=(-math.degrees(TILT), 0, 0), segs=10, rings=5)
    return finish(p)


def barrel(tube_ob):
    p = Part(K, "barrel", tube_ob, BARREL_J)
    o = BARREL_OFF
    axis_cyl(p, 0.078, -1.08, -0.06, TUBE, "metal", o)
    axis_cyl(p, 0.1, -0.09, 0.0, TUBE, "metal", o)
    axis_cyl(p, 0.064, -0.02, 0.002, BORE, "matte", o)
    axis_cyl(p, 0.088, -0.47, -0.41, SAND, "matte", o)
    axis_cyl(p, 0.086, -0.2, -0.17, GUN, "metal", o)
    return finish(p)


def legs(hull_ob):
    for name in ("BL", "BR", "FL", "FR"):
        sx = 1 if name.endswith("L") else -1
        kn = Vector((sx * SHIN_J[0], SHIN_J[1], SHIN_J[2]))
        ft = Vector((sx * FOOT_J[0], FOOT_J[1], FOOT_J[2]))
        hinge = kn.cross(ft).normalized()
        # Upper leg: hip ball and a long, thin dark-tan strut to the knee.
        p = Part(K, "leg_" + name, hull_ob, LEG_J[name])
        p.sphere(0.068, (0, 0, 0), GUN, "metal", segs=12, rings=7)
        beam(p, kn * 0.12, kn * 0.88, 0.07, 0.06, LEGC)
        up = top_dir(kn)
        beam(p, kn * 0.6 + up * 0.034, kn * 0.86 + up * 0.034, 0.055, 0.012, FROST)
        leg = finish(p)
        # Shin: knee knuckle, a long strut and the ankle knuckle.
        s = Part(K, "shin_" + name, leg, kn)
        rod(s, -hinge * 0.06, hinge * 0.06, 0.055, GUN, "metal", segs=12)
        rod(s, -hinge * 0.072, hinge * 0.072, 0.026, DARK, "metal", segs=8)
        beam(s, ft * 0.1, ft * 0.86, 0.065, 0.06, LEGC)
        rod(s, ft - hinge * 0.045, ft + hinge * 0.045, 0.04, GUN, "metal", segs=10)
        shin = finish(s)
        # Foot: a flat wedge on the floor (the pose keeps it level), dark sole, frost on top.
        f = Part(K, "foot_" + name, shin, ft)
        f.sphere(0.034, (0, 0, 0), DARK, "metal", segs=10, rings=6)
        rod(f, (0, -0.01, 0), (0, -0.05, 0), 0.026, DARK, segs=8)
        frustum(f, -0.108, -0.045, (-0.078, 0.078, -0.082, 0.105), (-0.05, 0.05, -0.05, 0.07), LEGC)
        f.box((0.165, 0.012, 0.2), (0, -0.114, 0.012), DARK, "metal")
        f.sphere(1, (0, -0.043, 0.01), FROST, "matte", squash=(0.04, 0.008, 0.05), segs=10, rings=5)
        finish(f)


def build():
    kit.new_scene()
    root = kit.root(K)
    h = hull(root)
    legs(h)
    sensor(h)
    t = tube(h)
    barrel(t)
    return root


def muzzle_report():
    """Where the muzzle sits at rest and in the firing pose (model space), for the spawn check."""
    hull = Vector(HULL_J)
    pivot_rest = hull + Vector(TUBE_J)
    m_rest = pivot_rest + MUZZLE
    # Firing pose: hull drops 0.05 and pitches up 0.04 rad; the tube pitches up 1.08 rad.
    def rx(v, a):
        return Matrix.Rotation(a, 3, "X") @ v
    pivot = hull + Vector((0, -0.05, 0)) + rx(Vector(TUBE_J), -0.04)
    m_fire = pivot + rx(rx(MUZZLE, -1.08), -0.04)
    return m_rest, m_fire


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/mortar.glb"))
    a = ap.parse_args(argv)
    kit.export_glb(build(), Path(a.out))
    rest, fire = muzzle_report()
    print("MUZZLE rest", tuple(round(c, 3) for c in rest), "fire", tuple(round(c, 3) for c in fire),
          "spawn", (0.0, round(2.66 / 1.25, 3), round(0.38 / 1.25, 3)))
    print("EXPORTED", a.out)
