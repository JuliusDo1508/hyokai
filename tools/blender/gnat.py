"""Gnat: a chrome flying-fish drone with a cobalt back and yellow fin edges, facing game +Z.

Run: python -m tools.blender.run tools/blender/gnat.py --out public/assets/models/gnat.glb
The three parts, hierarchy and joint offsets match the original placeholder.
All shaping is baked into vertices; the animated nodes carry translation only.
"""
import argparse
import math
import sys
from pathlib import Path

import bmesh

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

from tools.blender import kit  # noqa: E402
from tools.blender.kit import Part, hex_rgb as H  # noqa: E402

K = "gnat"
# Own identity: chrome silver body, cobalt back, yellow fin edges.
CHROME, COBALT, YELLOW = H("b9c3cc"), H("2f5fae"), H("f0c53a")
# Shared enemy cues.
GUNMETAL, JOINT, FROST, CORAL = H("3b3f47"), H("26282d"), H("dfeef5"), H("ff4a3d")
X90 = (90, 0, 0)


def bar(part, a, b, width, thickness, colour, code="matte"):
    """A flattened box along an arbitrary line in the game XZ plane."""
    dx, dz = b[0] - a[0], b[2] - a[2]
    length = math.hypot(dx, dz)
    angle = math.degrees(math.atan2(-dz, dx))
    return part.box((length, thickness, width),
                    tuple((a[i] + b[i]) / 2 for i in range(3)),
                    colour, code, rot=(0, angle, 0))


def panel(part, corners, thickness, colour, code="matte"):
    """Flatten a box and taper its four corners into a swept fin panel.

    Corners run round the XZ outline. This keeps the simple box topology and
    puts its taper in mesh vertices rather than node rotation or scale.
    """
    old = set(part.bm.verts)
    part.box((1, thickness, 1), (0, 0, 0), colour, code)
    for v in set(part.bm.verts) - old:
        i = (0 if v.co.z < 0 else 3) if v.co.x < 0 else (1 if v.co.z < 0 else 2)
        x, y, z = corners[i]
        v.co.x, v.co.y, v.co.z = x, y + v.co.y, z
    a, b, _, d = corners
    if (b[0] - a[0]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[0] - a[0]) < 0:
        added_faces = {f for v in set(part.bm.verts) - old for f in v.link_faces}
        bmesh.ops.reverse_faces(part.bm, faces=list(added_faces))
    return part


def body(root):
    p = Part(K, "body", root, (0, 0, 0))
    # A long chrome pressure hull. Its broad dorsal facets form the cobalt back.
    p.sphere(0.068, (0, 0, 0.025), CHROME, "metal",
             squash=(1, 1, 3.45), segs=12, rings=10)
    back_rgba = (*[kit.srgb_to_linear(c) for c in COBALT], kit.CODES["gloss"])
    for f in p.bm.faces:
        c = f.calc_center_median()
        if abs(c.x) < 0.032 and c.y > 0.028:
            for loop in f.loops:
                loop[p.col] = back_rgba

    # Dark forward shroud, tapered nose, and one large coral eye.
    p.cyl(0.053, 0.018, (0, 0, 0.231), COBALT, "metal", rot=X90, segs=12)
    p.cyl(0.052, 0.074, (0, 0, 0.272), GUNMETAL, "metal",
          r2=0.036, rot=X90, segs=12)
    p.cyl(0.037, 0.015, (0, 0, 0.3165), JOINT, "metal", rot=X90, segs=12)
    p.cyl(0.031, 0.009, (0, 0, 0.3285), GUNMETAL, "metal", rot=X90, segs=12)
    p.sphere(0.028, (0, 0, 0.333), CORAL, "glow",
             squash=(1, 1, 0.60), segs=12, rings=6)
    # A tiny highlight is separate from the single glowing optic.
    p.sphere(0.005, (-0.009, 0.010, 0.348), CHROME, "gloss",
             squash=(1, 1, 0.25), segs=10, rings=4)

    # Narrow tail stock and two lobes, with an open V at the trailing edge.
    p.cyl(0.023, 0.055, (0, 0, -0.198), GUNMETAL, "metal",
          r2=0.030, rot=X90, segs=10)
    for sx in (-1, 1):
        panel(p, [(0, 0, -0.215), (sx * 0.081, 0, -0.270),
                  (sx * 0.069, 0, -0.227), (sx * 0.014, 0, -0.193)],
              0.012, COBALT, "gloss")
        bar(p, (sx * 0.011, 0.008, -0.207),
            (sx * 0.072, 0.008, -0.257), 0.007, 0.006, YELLOW)

    # A low dorsal keel makes the fish read in front and oblique views.
    old = set(p.bm.verts)
    p.box((0.012, 0.050, 0.110), (0, 0.068, -0.055), COBALT, "gloss")
    for v in set(p.bm.verts) - old:
        if v.co.y > 0.068:
            v.co.y = 0.100 if v.co.z < -0.055 else 0.067

    # Gill vents, enamel fasteners, and a few deliberate weather marks.
    for sx in (-1, 1):
        for z in (0.120, 0.145, 0.170):
            p.box((0.007, 0.030, 0.006), (sx * 0.057, 0.002, z),
                  JOINT, "metal", rot=(0, 0, sx * 12))
        p.box((0.009, 0.015, 0.034), (sx * 0.064, 0.013, -0.014), YELLOW,
              rot=(0, 0, sx * 10))
        p.box((0.007, 0.012, 0.019), (sx * 0.058, -0.024, 0.085), GUNMETAL, "metal")
        p.cyl(0.006, 0.004, (sx * 0.062, 0.022, 0.073), GUNMETAL, "metal",
              rot=(0, 0, 90), segs=10)
    # Two small frost patches on the back.
    p.box((0.014, 0.004, 0.022), (0.026, 0.062, 0.043), FROST,
          rot=(0, 0, -12))
    p.box((0.012, 0.004, 0.016), (-0.015, 0.061, -0.045), FROST)
    return p.done()


def wing(body_ob, side, sx):
    # These are the original GLB's float32 offsets, copied verbatim.
    p = Part(K, f"wing_{side}", body_ob,
             (sx * 0.05000000074505806, 0.03400000184774399, 0.06499999761581421))
    p.cyl(0.018, 0.026, (0.009 * sx, 0, -0.005), JOINT, "metal",
          rot=(0, 0, 90), segs=12)
    p.cyl(0.012, 0.030, (0.010 * sx, 0, -0.005), COBALT, "metal",
          rot=(0, 0, 90), segs=12)

    # Three tapered, flattened boxes form each stiff pectoral membrane.
    # Span reaches x = +/-0.300 m including the preserved joint offset.
    sections = [(0.013, 0.075, 0.030, 0.021, -0.115, -0.143),
                (0.075, 0.180, 0.021, -0.018, -0.143, -0.126),
                (0.180, 0.250, -0.018, -0.063, -0.126, -0.075)]
    for a, b, leading_a, leading_b, trailing_a, trailing_b in sections:
        panel(p, [(sx*a, 0, trailing_a), (sx*b, 0, trailing_b),
                  (sx*b, 0, leading_b), (sx*a, 0, leading_a)],
              0.008, CHROME, "metal")

    # Ribs fan from the shoulder; dark outlines stay legible from above.
    for end in ((0.073, -0.138), (0.125, -0.134), (0.180, -0.122),
                (0.224, -0.092), (0.247, -0.071)):
        bar(p, (sx * 0.016, 0.007, 0.017),
            (sx * end[0], 0.007, end[1]), 0.004, 0.004, GUNMETAL, "metal")
    for a, b in (((0.013, 0.030), (0.075, 0.021)),
                 ((0.075, 0.021), (0.180, -0.018)),
                 ((0.180, -0.018), (0.247, -0.063))):
        bar(p, (sx*a[0], 0.006, a[1]), (sx*b[0], 0.006, b[1]),
            0.007, 0.008, YELLOW)
    # Chrome fin panels; a cobalt root ties the fins to the back.
    bar(p, (sx*0.016, 0.009, 0.012), (sx*0.041, 0.009, -0.094),
        0.013, 0.006, COBALT)
    return p.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    body_ob = body(root)
    wing(body_ob, "L", 1)
    wing(body_ob, "R", -1)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/gnat.glb"))
    a = ap.parse_args(argv)
    kit.export_glb(build(), Path(a.out))
    print("EXPORTED", a.out)
