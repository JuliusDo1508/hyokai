"""Crab-orange crab drone with a cream underside and a steel saw, facing +Z in game metres.

Run: python -m tools.blender.run tools/blender/skitter.py --out public/assets/models/skitter.glb
The original's local joint offsets and hierarchy are copied verbatim. All
orientation belongs to mesh vertices: the exported nodes translate only.
"""
import argparse
import math
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

from mathutils import Vector
from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = "skitter"
# Own identity: crab orange shell, cream underside, steel saw.
ORANGE, CREAM, STEEL = H("e0662a"), H("efe3c8"), H("9aa3ad")
# Shared enemy cues.
METAL, JOINT, FROST, CORAL = H("3b3f47"), H("26282d"), H("dfeef5"), H("ff4a3d")

# Original GLB translations, including their float32 rounding.
BODY = (0, 0.30000001192092896, 0)
HEAD = (0, 0, 0.25)
SAW = (0, -0.17000001668930054, 0.19999998807907104)
TAIL = (0, -0.010000020265579224, -0.30000001192092896)
LEG = {
    "BL": (0.14000000059604645, -0.030000001192092896, -0.15000000596046448),
    "BR": (-0.14000000059604645, -0.030000001192092896, -0.15000000596046448),
    "FL": (0.14000000059604645, -0.030000001192092896, 0.12999999523162842),
    "FR": (-0.14000000059604645, -0.030000001192092896, 0.12999999523162842),
}
SHIN = {
    "BL": (0.2200000137090683, 0.16999998688697815, -0.12000000476837158),
    "BR": (-0.2200000137090683, 0.16999998688697815, -0.12000000476837158),
    "FL": (0.2200000137090683, 0.16999998688697815, 0.10999999940395355),
    "FR": (-0.2200000137090683, 0.16999998688697815, 0.10999999940395355),
}


def beam(p, a, b, width, depth, colour, code="matte"):
    """Orient a box between mesh-space endpoints without rotating its node."""
    a, b = Vector(a), Vector(b)
    direction = b - a
    rot = direction.to_track_quat("Y", "Z").to_euler("XYZ")
    return p.box((width, direction.length, depth), (a + b) / 2, colour,
                 code, rot=tuple(math.degrees(v) for v in rot))


def plate(p, a, b, width, depth, colour, taper=.65):
    """Taper a box's far end, then bake its orientation into the vertices."""
    a, b = Vector(a), Vector(b)
    direction = b - a
    old = set(p.bm.verts)
    p.box((width, direction.length, depth), (0, 0, 0), colour)
    rotation = direction.to_track_quat("Y", "Z")
    for v in p.bm.verts:
        if v in old:
            continue
        if v.co.y > 0:
            v.co.x *= taper
            v.co.z *= taper
        v.co = rotation @ v.co + (a+b)/2
    return p


def paint_faces(p, colour, predicate, code="matte"):
    rgba = (*[kit.srgb_to_linear(c) for c in colour], kit.CODES[code])
    for face in p.bm.faces:
        if predicate(face.calc_center_median()):
            for loop in face.loops:
                loop[p.col] = rgba


def shell(root):
    # A shallow 16-sided dome; broad stripes follow its actual curved surface.
    p = Part(K, "body", root, BODY)
    # Orange dome, cream below the rim, like a crab's underside.
    p.sphere(0.285, (0, 0.005, -0.012), ORANGE,
             squash=(1, 0.37, 1.04), segs=16, rings=8)
    paint_faces(p, CREAM, lambda c: c.y < 0.0)
    p.cyl(0.268, 0.065, (0, -0.06, -0.012), CREAM, segs=16)
    p.cyl(0.286, 0.027, (0, -0.008, -0.012), CREAM, segs=16)
    p.cyl(0.273, 0.016, (0, -0.024, -0.012), METAL, "metal", segs=16)
    p.cyl(0.133, 0.024, (0, 0.106, -0.018), JOINT, "metal", segs=16)
    p.cyl(0.116, 0.012, (0, 0.123, -0.018), ORANGE, segs=16)
    for a in (30, 150, 270):
        t = math.radians(a)
        p.cyl(0.009, 0.006, (0.091 * math.cos(t), 0.132, -0.018 + 0.091 * math.sin(t)), METAL, "metal", segs=10)
    # Sparse chipped paint, cold deposits and a recognisable barnacle cluster.
    for x, z, yaw in ((-.205, .10, 30), (.205, -.09, -25), (.06, -.246, 0)):
        p.box((0.036, 0.009, 0.02), (x, 0.063, z), CREAM, rot=(0, yaw, 0))
    for x, z in ((-.22, -.12), (.215, .12)):
        p.sphere(0.03, (x, 0.065, z), FROST, squash=(1, .22, .7), segs=10, rings=4)
    for x, z, r in ((-.16, .12, .018), (-.19, .10, .014), (-.17, .08, .012)):
        p.cyl(r, 0.017, (x, .09, z), CREAM, r2=r*.68, segs=10)
        p.cyl(r*.34, .002, (x, .1, z), JOINT, segs=10)
    return p.done()


def face(body):
    p = Part(K, "head", body, HEAD)
    p.box((.184, .105, .114), (0, -.031, .039), JOINT, "metal")
    p.sphere(.108, (0, .006, .027), ORANGE,
             squash=(1, .60, .83), segs=12, rings=6)
    p.box((.028, .016, .075), (0, .061, .035), CREAM)
    for s in (-1, 1):
        p.sphere(.047, (s*.051, -.029, .097), METAL, "metal", squash=(1, .83, .36), segs=12, rings=6)
        p.sphere(.036, (s*.051, -.026, .112), CORAL, "glow", squash=(1, .78, .30), segs=12, rings=6)
        beam(p, (s*.01, .014, .117), (s*.09, .031, .093), .018, .02, METAL, "metal")
    p.box((.068, .027, .035), (0, -.078, .095), METAL, "metal")
    return p.done()


def saw(head):
    p = Part(K, "saw", head, SAW)
    # Short fork arm and a broad horizontal cutter, visible from the high camera.
    beam(p, (0, .075, -.10), (0, .012, 0), .065, .042, ORANGE)
    p.box((.044, .018, .105), (0, .038, -.048), METAL, "metal", rot=(29, 0, 0))
    p.cyl(.118, .014, (0, 0, .012), STEEL, "metal", segs=16)
    p.cyl(.099, .003, (0, .009, .012), STEEL, "metal", segs=16)
    p.cyl(.074, .004, (0, .012, .012), METAL, "metal", segs=16)
    for i in range(16):
        t = i * 2 * math.pi / 16
        p.box((.037, .017, .028), (.12*math.sin(t), 0, .012+.12*math.cos(t)),
              STEEL, "metal", rot=(0, math.degrees(t)+27, 0))
    p.cyl(.034, .022, (0, .023, .012), JOINT, "metal", segs=12)
    p.cyl(.023, .006, (0, .037, .012), STEEL, "metal", segs=12)
    for i in range(3):
        t = i * 2*math.pi/3
        p.cyl(.005, .004, (.025*math.sin(t), .038, .012+.025*math.cos(t)), JOINT, "metal", segs=10)
    return p.done()


def legs(body):
    for name, offset in LEG.items():
        sx = 1 if name.endswith("L") else -1
        sz = 1 if name.startswith("F") else -1
        knee = Vector(SHIN[name])
        p = Part(K, "leg_"+name, body, offset)
        p.cyl(.038, .05, (sx*.025, 0, 0), METAL, "metal", rot=(0, 0, 90), segs=12)
        beam(p, (0, 0, 0), knee, .056, .056, JOINT, "metal")
        plate(p, knee*.28, knee*.91, .087, .093, CREAM, taper=1.14)
        plate(p, knee*.30 + Vector((0, .014, 0)), knee*.91 + Vector((0, .014, 0)), .075, .081, ORANGE, taper=1.10)
        p = p.done()

        q = Part(K, "shin_"+name, p, SHIN[name])
        q.cyl(.038, .078, (0, 0, 0), METAL, "metal", rot=(0, 0, 90), segs=12)
        q.cyl(.024, .082, (0, 0, 0), JOINT, "metal", rot=(0, 0, 90), segs=12)
        q.cyl(.016, .085, (0, 0, 0), METAL, "metal", rot=(0, 0, 90), segs=12)
        end = Vector((sx*.105, -.44, sz*.09))
        beam(q, (0, -.028, 0), end*.86, .042, .045, JOINT, "metal")
        plate(q, end*.10, end*.81, .096, .097, CREAM)
        plate(q, end*.11+Vector((0, 0, .014)), end*.76+Vector((0, 0, .014)), .079, .078, ORANGE)
        # A tapered metal spike lands exactly on the ground, not a round foot.
        v = -end*.18
        rot = v.to_track_quat("Y", "Z").to_euler("XYZ")
        q.cyl(0, v.length, end*.91, METAL, "metal", r2=.030,
              rot=tuple(math.degrees(a) for a in rot), segs=10)
        q.box((.026, .012, .022), (sx*.025, -.109, sz*.025+.031), METAL, "metal")
        q.box((.016, .019, .009), (sx*.05, -.20, sz*.041+.043), CREAM, rot=(0, 0, sx*12))
        if name in ("BL", "FR"):
            q.sphere(.025, (0, -.05, .028), FROST,
                     squash=(1,.25,.65), segs=10, rings=4)
        if name == "FL":
            for dx, dy in ((0, -.25), (.016, -.274)):
                q.sphere(.012, (sx*.062+dx, dy, .079), CREAM, squash=(1,1,.45), segs=10, rings=4)
        q.done()


def tail(body):
    p = Part(K, "tail", body, TAIL)
    points = [(0, 0, .013), (0, -.025, -.205), (.025, -.09, -.416), (.042, -.205, -.65)]
    for i, (a, b) in enumerate(zip(points, points[1:])):
        a, b = Vector(a), Vector(b)
        p.sphere(.028-i*.004, a, JOINT, "metal", segs=10, rings=6)
        beam(p, a, b, .05-i*.011, .048-i*.01, JOINT, "metal")
        plate(p, a.lerp(b,.16), a.lerp(b,.88), .083-i*.016, .071-i*.013, CREAM)
        plate(p, a.lerp(b,.18)+Vector((0,.012,0)), a.lerp(b,.82)+Vector((0,.012,0)), .073-i*.015, .057-i*.009, ORANGE)
    p.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    body = shell(root)
    head = face(body)
    saw(head)
    legs(body)
    tail(body)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/skitter.glb"))
    args = ap.parse_args(argv)
    kit.export_glb(build(), Path(args.out))
    print("EXPORTED", args.out)
