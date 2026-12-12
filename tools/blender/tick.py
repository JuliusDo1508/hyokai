"""Tick: an olive-khaki, brown-spotted puffer bomb with black spines, on six rigid, jointed crab legs.

All articulated origins and parent relationships are copied from the original GLB.
Geometry is authored in game axes, facing +Z, with the pointed toes on y=0.
"""
import argparse
import math
import random
import sys
from pathlib import Path

from mathutils import Vector
from mathutils.bvhtree import BVHTree

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = "tick"
# Own colour identity: olive khaki body, dark brown spots, near-black spines.
OLIVE, DARK_OLIVE, SPOT, SPINE = H("7f8b3b"), H("5c6428"), H("4a3a22"), H("1f1f22")
GUNMETAL, JOINT = H("3b3f47"), H("26282d")
FROST, CORAL = H("dfeef5"), H("ff4a3d")
BODY_JOINT = (0, 0.3199999928474426, 0)
LEG_Y = -0.03999999165534973
LEG_Z = {"B": -0.17000000178813934, "F": 0.12999999523162842,
         "M": -0.019999999552965164}
CENTER = Vector((0, .018, -.027))
RADII = Vector((.273, .257, .282))
SHELL_SURFACE = None


def rotation(v):
    return tuple(math.degrees(a) for a in Vector(v).to_track_quat("Y", "Z").to_euler())


def rod(p, a, b, radius, colour, code="metal", end_radius=None, segs=10):
    a, b = Vector(a), Vector(b)
    p.cyl(radius, (b-a).length, (a+b)/2, colour, code, r2=end_radius,
          rot=rotation(b-a), segs=segs)


def surface(theta, phi, offset=.0):
    t, f = math.radians(theta), math.radians(phi)
    normal = Vector((math.cos(f)*math.sin(t), math.sin(f), math.cos(f)*math.cos(t)))
    radial = Vector(tuple(normal[i]*RADII[i] for i in range(3)))
    if SHELL_SURFACE is not None:
        hit, face_normal, _, _ = SHELL_SURFACE.ray_cast(CENTER, radial.normalized())
        if hit is not None:
            return hit + face_normal*offset
    return CENTER + radial + normal*offset


def patch(p, theta, phi, width, height, colour, seed):
    """Angular, shell-following paint loss, rather than floating spheres."""
    rng = random.Random(seed)
    angles = [i*math.tau/8 for i in range(8)]
    rim = [surface(theta+math.cos(a)*width*rng.uniform(.65, 1.2),
                   phi+math.sin(a)*height*rng.uniform(.65, 1.2), .0015) for a in angles]
    vertices = [p.bm.verts.new(surface(theta, phi, .0017))]
    vertices += [p.bm.verts.new(v) for v in rim]
    for i in range(8):
        p.bm.faces.new((vertices[0], vertices[i+1], vertices[(i+1)%8+1]))
    p._finish(vertices, (0, 0, 0), colour, "matte", (0, 0, 0), False)


def shell(root):
    global SHELL_SURFACE
    p = Part(K, "body", root, BODY_JOINT)
    p.sphere(1, CENTER, OLIVE, squash=RADII, segs=16, rings=12)
    SHELL_SURFACE = BVHTree.FromBMesh(p.bm)
    # The lower, darker skirt and mechanical belly emerge beneath the shell.
    p.sphere(.245, (0, -.036, -.027), DARK_OLIVE, "matte",
             squash=(1, .68, 1.04), segs=16, rings=8)
    p.cyl(.172, .052, (0, -.194, -.027), GUNMETAL, "metal", segs=12)
    # Puffer spots: broad dark-brown patches that follow the shell.
    for i, (t, f, w, h) in enumerate([
        (54, -28, 22, 12), (110, -15, 19, 13), (-80, -25, 24, 15),
        (172, -18, 23, 14), (-142, 14, 12, 12), (28, 25, 8, 11),
        (85, 36, 13, 8), (-35, 45, 9, 7), (150, 50, 11, 8),
        (-6, -10, 7, 9), (-57, 13, 8, 12), (126, 18, 6, 11)]):
        patch(p, t, f, w, h, SPOT, 100+i)
    # Sparse small freckles, kept small so the olive still dominates.
    rng = random.Random(34)
    for i in range(27):
        patch(p, rng.uniform(-180, 180), rng.uniform(-38, 66),
              rng.uniform(1.0, 2.5), rng.uniform(1.5, 3.5), SPOT, i)
    # Narrow shell seams, with four dark fasteners at each equatorial side.
    for theta in (-120, -40, 40, 120):
        pts = [surface(theta, f, .0035) for f in range(-35, 72, 4)]
        for a, b in zip(pts, pts[1:]):
            rod(p, a, b, .0023, SPOT, "matte", segs=6)
    pts = [surface(t, -12, .0036) for t in range(-180, 181, 4)]
    for a, b in zip(pts, pts[1:]):
        rod(p, a, b, .003, SPOT, "matte", segs=6)
    for t in (-150, -105, -65, -25, 25, 65, 105, 150):
        p.sphere(.007, surface(t, -7, .005), GUNMETAL, "metal", segs=8, rings=4)
    # Two staggered crowns of stout, sharp puffer spines; no spine hides the face.
    spikes = [(t, 4, .108) for t in (-155, -112, -68, 68, 112, 155, 180)]
    spikes += [(t, 45, .112) for t in (-155, -90, -38, 38, 90, 155)]
    for t, f, length in spikes:
        base = surface(t, f, -.012)
        direction = (surface(t, f, .015)-surface(t, f)).normalized()
        rod(p, base, base+direction*.022, .038, SPOT, "matte", .031, 8)
        rod(p, base+direction*.008, base+direction*length, .031, SPINE, "gloss", .001, 6)
    # Tiny frost caps and three barnacle clusters, confined to the upper shell.
    for i, (t, f) in enumerate([(-115, 58), (52, 66), (157, 46)]):
        patch(p, t, f, 12, 4.5, FROST, 56+i)
    for theta, phi in [(72, 28), (-134, 35), (135, -4)]:
        for j, (dt, df, r) in enumerate([(0, 0, .019), (7, 3, .015), (-6, 5, .014), (2, 8, .012)]):
            at = surface(theta+dt, phi+df, .004)
            normal = (at-CENTER).normalized()
            rod(p, at, at+normal*.018, r, DARK_OLIVE, "matte", r*.83, 8)
            rod(p, at+normal*.018, at+normal*.019, r*.44, SPINE, "matte", segs=8)
    return p.done()


def head(body):
    p = Part(K, "head", body, (0, LEG_Y, .25))
    p.sphere(.116, (0, .004, .055), JOINT, "metal", squash=(1.05, .94, 1.15), segs=12, rings=8)
    p.sphere(.108, (0, .016, .093), OLIVE, squash=(1.02, .88, 1.12), segs=12, rings=8)
    p.box((.162, .035, .033), (0, .074, .15), SPOT, rot=(-12, 0, 0))
    p.box((.154, .066, .022), (0, .02, .183), JOINT, "metal")
    for s in (-1, 1):
        p.cyl(.029, .015, (s*.047, .027, .2), GUNMETAL, "metal", rot=(90, 0, 0), segs=12)
        p.sphere(.021, (s*.047, .027, .21), CORAL, "glow", squash=(1, 1, .45), segs=12, rings=6)
        p.cyl(.034, .026, (s*.112, -.002, .055), GUNMETAL, "metal", rot=(0, 0, 90), segs=10)
        p.cyl(.018, .028, (s*.12, -.002, .055), SPOT, "metal", rot=(0, 0, 90), segs=10)
    p.box((.074, .025, .018), (0, -.053, .168), GUNMETAL, "metal", rot=(20, 0, 0))
    for x in (-.024, 0, .024):
        p.box((.007, .024, .006), (x, -.053, .18), JOINT, "metal", rot=(20, 0, 0))
    p.box((.025, .022, .006), (-.069, .052, .174), SPOT, rot=(0, 0, 18))
    p.done()


def lamp(body):
    p = Part(K, "lamp", body, (0, .23000001907348633, -.029999999329447746))
    # Compact caged beacon rising above the shell, within the original height envelope.
    p.cyl(.060, .025, (0, .025, 0), GUNMETAL, "metal", segs=12)
    p.cyl(.047, .014, (0, .043, 0), JOINT, "metal", segs=12)
    p.cyl(.038, .035, (0, .066, 0), CORAL, "glow", segs=12)
    p.sphere(.038, (0, .082, 0), CORAL, "glow", squash=(1, .75, 1), segs=12, rings=8)
    p.cyl(.044, .009, (0, .060, 0), GUNMETAL, "metal", segs=12)
    for t in (0, 90, 180, 270):
        a = math.radians(t)
        x, z = math.sin(a)*.041, math.cos(a)*.041
        rod(p, (x, .044, z), (x*.8, .095, z*.8), .004, GUNMETAL, segs=6)
        rod(p, (x*.8, .095, z*.8), (0, .113, 0), .004, GUNMETAL, segs=6)
    p.done()


def legs(body):
    for row in ("B", "F", "M"):
        for side, s in (("L", 1), ("R", -1)):
            p = Part(K, f"leg_{row}{side}", body, (.25*s, LEG_Y, LEG_Z[row]))
            spread = {"B": -.115, "F": .135, "M": 0}[row]
            hip = Vector((0, 0, 0))
            knee = Vector((s*.125, .012, spread*.68))
            ankle = Vector((s*.176, -.157, spread))
            toe = Vector((s*(.194 if row == "M" else .178), -.280, spread*1.3))
            p.sphere(.044, hip, JOINT, "metal", segs=10, rings=6)
            rod(p, hip, knee, .030, GUNMETAL, end_radius=.026)
            rod(p, hip+(knee-hip)*.25, knee-(knee-hip)*.22, .034, OLIVE, "matte", end_radius=.029)
            p.sphere(.039, knee, JOINT, "metal", segs=10, rings=6)
            rod(p, knee-Vector((s*.008, 0, 0)), knee+Vector((s*.038, 0, 0)), .029, GUNMETAL)
            rod(p, knee+Vector((s*.038, 0, 0)), knee+Vector((s*.042, 0, 0)), .017, SPOT)
            rod(p, knee, ankle, .029, GUNMETAL, end_radius=.024)
            # Chunky olive cuffs carry the body colour down the legs.
            rod(p, knee+(ankle-knee)*.20, knee+(ankle-knee)*.78, .035, OLIVE,
                "matte", .028, 8)
            rod(p, knee+(ankle-knee)*.69, knee+(ankle-knee)*.82, .029, SPOT, "matte", .027, 8)
            p.sphere(.026, ankle, JOINT, "metal", segs=10, rings=6)
            rod(p, ankle, toe, .026, SPINE, "matte", 0.0, 6)
            p.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    body = shell(root)
    head(body)
    lamp(body)
    legs(body)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/tick.glb"))
    args = ap.parse_args(argv)
    kit.export_glb(build(), Path(args.out))
    print("EXPORTED", args.out)
