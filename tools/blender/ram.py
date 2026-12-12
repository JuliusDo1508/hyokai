"""Studded monowheel ice ram in fire-engine red with a hazard-striped plow; rigid parts and joints match the shipped placeholder."""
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

K = "ram"
# Own colour identity: fire-engine red, off-white ram teeth, yellow/black hazard stripes.
FIRE, DEEP_RED, TOOTH = H("c0262d"), H("7e171c"), H("f1ede4")
HAZ_Y, HAZ_K = H("f0c020"), H("1c1c1c")
METAL, DARK, FROST = H("3b3f47"), H("26282d"), H("dfeef5")
CORAL = H("ff4a3d")
AXLE = (0, 0, 90)  # kit cylinders start on Y; bake the wheel's axle onto X.
FRAME_JOINT = (0, 0.5299999713897705, 0)
BODY_JOINT = (0, 0.42000001668930054, -0.15000000596046448)


def prism(p, x, width, yz, colour, code="matte"):
    """Extrude a counterclockwise Y/Z silhouette across X, without node transforms."""
    rings = [[p.bm.verts.new((x + s * width / 2, y, z)) for y, z in yz]
             for s in (-1, 1)]
    p.bm.faces.new(list(reversed(rings[0])))
    p.bm.faces.new(rings[1])
    for i in range(len(yz)):
        j = (i + 1) % len(yz)
        p.bm.faces.new((rings[0][i], rings[0][j], rings[1][j], rings[1][i]))
    return p._finish(rings[0] + rings[1], (0, 0, 0), colour, code, (0, 0, 0), False)


def hull(p, sections, colour, code="matte"):
    """Eight-sided, flat-shaded armour loft. Sections: Y, centre Z, half-width/depth."""
    outline = [(-.72, -1), (.72, -1), (1, -.68), (1, .68),
               (.72, 1), (-.72, 1), (-1, .68), (-1, -.68)]
    rr = [[p.bm.verts.new((x * w, y, z + d * zz)) for x, zz in outline]
          for y, z, w, d in sections]
    p.bm.faces.new(list(reversed(rr[0])))
    for a, b in zip(rr, rr[1:]):
        for i in range(8):
            j = (i + 1) % 8
            p.bm.faces.new((a[i], a[j], b[j], b[i]))
    p.bm.faces.new(rr[-1])
    return p._finish([v for r in rr for v in r], (0, 0, 0), colour, code, (0, 0, 0), False)


def beam(p, a, b, width, depth, colour, code="metal"):
    v = Vector(b) - Vector(a)
    rot = tuple(math.degrees(t) for t in v.to_track_quat("Y", "Z").to_euler())
    return p.box((width, v.length, depth), (Vector(a) + Vector(b)) / 2, colour, code, rot)


def finish(p):
    # Custom extrusions are closed islands; make their winding consistently outward.
    bmesh.ops.recalc_face_normals(p.bm, faces=list(p.bm.faces))
    return p.done()


def tooth(p, x, tip_y, tip_z):
    # A broad enamel root tapers to a narrow, sharp chisel point in front view.
    v = [p.bm.verts.new(q) for q in
         [(x - .07, .207, .748), (x + .07, .207, .748),
          (x + .07, .16, .712), (x - .07, .16, .712),
          (x - .012, tip_y, tip_z), (x + .012, tip_y, tip_z),
          (x + .012, tip_y + .034, tip_z - .044),
          (x - .012, tip_y + .034, tip_z - .044)]]
    for ids in ((0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1),
                (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        p.bm.faces.new([v[i] for i in ids])
    p._finish(v, (0, 0, 0), TOOTH, "metal", (0, 0, 0), False)


def hazard(p):
    """Yellow/black diagonal hazard stripes along the plow's leading edge, just above the teeth.

    They sit on the broad plate's sloped face, (y .20, z .755) to (y .36, z .65), starting where
    the front lip stops covering it (t ~ .07) and lifted clear of the paint chips.
    """
    a, b = Vector((0, .20, .755)), Vector((0, .36, .65))
    along = (b - a).normalized()
    normal = Vector((0, -along.z, along.y))  # points up and forward, out of the face
    def slab(corners, colour, lift):
        # corners: (x, distance along the slope) in order; extruded .004 off the face.
        verts = []
        for off in (lift, lift + .004):
            verts.append([p.bm.verts.new(a + along * t + normal * off + Vector((x, 0, 0)))
                          for x, t in corners])
        lo, hi = verts
        n = len(corners)
        p.bm.faces.new(list(reversed(lo)))
        p.bm.faces.new(hi)
        for i in range(n):
            j = (i + 1) % n
            p.bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
        p._finish(lo + hi, (0, 0, 0), colour, "matte", (0, 0, 0), False)
    t0, t1, half, width, skew = .07, .165, .445, .055, .05
    slab([(-half, t0), (half, t0), (half, t1), (-half, t1)], HAZ_Y, .006)
    x = -half
    while x + width + skew <= half:
        slab([(x, t0), (x + width, t0), (x + width + skew, t1), (x + skew, t1)], HAZ_K, .007)
        x += 2 * width


def chip(p, points, colour=DEEP_RED):
    verts = [p.bm.verts.new(q) for q in points]
    p.bm.faces.new(verts)
    p._finish(verts, (0, 0, 0), colour, "matte", (0, 0, 0), False)


def build_frame(root):
    p = Part(K, "frame", root, FRAME_JOINT)
    # Grounded steel sled runners, curved leading toes, open rear cross-brace.
    for s in (-1, 1):
        x = s * .398
        prism(p, x, .13, [(-.5299999713897705, -.755),
                           (-.5299999713897705, .49), (-.46, .64),
                           (-.36, .69), (-.355, .59), (-.455, .46),
                           (-.475, -.755)], FIRE)
        p.box((.135, .016, 1.18), (x, -.519, -.15), METAL, "metal")
        p.box((.09, .012, .33), (x, -.466, -.47), METAL, "metal")
        # The stationary fork flanks the wheel, leaving the rotating tyre clear.
        prism(p, s * .265, .095, [(-.15, -.12), (.04, -.115),
                                 (.43, -.38), (.46, -.53), (.34, -.61),
                                 (-.11, -.27)], FIRE)
        beam(p, (s * .29, -.035, -.06), (s * .398, -.465, -.52), .075, .075, FIRE)
        beam(p, (s * .30, .06, .01), (s * .398, -.40, .47), .065, .075, METAL)
        p.cyl(.125, .105, (s * .286, 0, 0), DEEP_RED, "metal", rot=AXLE, segs=12)
        p.cyl(.084, .113, (s * .30, 0, 0), METAL, "metal", rot=AXLE, segs=12)
        p.cyl(.046, .12, (s * .307, 0, 0), DARK, "metal", rot=AXLE, segs=10)
        p.box((.012, .07, .10), (s * .319, .31, -.435), FIRE)
        # Small snow deposits on runner heels and armour ledges.
        p.box((.085, .018, .18), (x, -.454, -.58), FROST, rot=(0, s * 9, 0))
        p.box((.097, .022, .09), (s * .265, .458, -.47), FROST)
        for z in (-.64, -.38):
            p.cyl(.014, .009, (x, -.463, z), METAL, "metal", segs=8)
    p.box((.79, .065, .08), (0, -.445, -.71), METAL, "metal")
    p.box((.57, .09, .12), (0, .365, -.40), DARK, "metal")
    # A deep, broad, sloped impact plate dominates the +Z silhouette.
    prism(p, 0, .90, [(.12, .585), (.20, .755), (.36, .65), (.40, .48)], FIRE)
    prism(p, 0, .86, [(.19, .761), (.25, .741), (.40, .535), (.40, .47)], FIRE)
    # Dark-red central nose rib, a hazard-striped plow edge and the toothed, jagged lower jaw.
    prism(p, 0, .21, [(.26, .738), (.29, .711), (.407, .55), (.407, .505)], DEEP_RED)
    hazard(p)
    for i, x in enumerate((-.34, -.17, 0, .17, .34)):
        end = .864 if i % 2 == 0 else .835
        tooth(p, x, .012 + .035 * (i % 2), end)
        p.box((.10, .018, .022), (x, .208, .753), METAL, "metal")
    # Broken paint along the impact plate. The panels follow the plate's slope.
    for s in (-1, 1):
        chip(p, [(s * .15, .255, .72291), (s * .30, .255, .72291),
                 (s * .325, .31, .68681), (s * .27, .295, .69666),
                 (s * .21, .34, .66713), (s * .14, .34, .66713)], DEEP_RED)
        chip(p, [(s * .15, .32, .68125), (s * .19, .32, .68125),
                 (s * .18, .335, .67141)], DEEP_RED)
    for s in (-1, 1):
        p.cyl(.018, .014, (s * .345, .33, .649), METAL, "metal", rot=(90, 0, 0), segs=8)
        p.cyl(.018, .014, (s * .35, .234, .745), METAL, "metal", rot=(90, 0, 0), segs=8)
        p.box((.23, .025, .047), (s * .26, .413, .51), FROST, rot=(0, s * 5, 0))
        p.box((.085, .012, .055), (s * .24, .404, .57), DEEP_RED, rot=(0, s * 17, 0))
    return finish(p)


def build_wheel(frame):
    p = Part(K, "wheel", frame, (0, 0, 0))
    p.cyl(.474, .30, (0, 0, 0), DARK, rot=AXLE, segs=16)
    p.cyl(.438, .326, (0, 0, 0), DARK, rot=AXLE, segs=16)
    p.cyl(.365, .338, (0, 0, 0), METAL, "metal", rot=AXLE, segs=16)
    p.cyl(.302, .343, (0, 0, 0), DEEP_RED, "metal", rot=AXLE, segs=12)
    p.cyl(.25, .348, (0, 0, 0), DARK, "metal", rot=AXLE, segs=12)
    # Broad tread bars and paired tapered metal studs are in the spinning mesh.
    for i in range(16):
        t = i * math.tau / 16
        deg = math.degrees(t)
        p.box((.30, .038, .112), (0, .468 * math.cos(t), .468 * math.sin(t)),
              DARK, rot=(deg, 0, 0))
        for s in (-1, 1):
            p.cyl(.042, .090, (s * .083, .485 * math.cos(t), .485 * math.sin(t)),
                  TOOTH if i % 3 == 0 else METAL, "metal", r2=.004,
                  rot=(deg, 0, 0), segs=8)
        # Frost is restricted to a few small tread caps.
        if i in (1, 3, 6):
            p.box((.105, .009, .048), (.02, .489 * math.cos(t), .489 * math.sin(t)),
                  FROST, rot=(deg, 0, 0))
    for s in (-1, 1):
        for i in range(6):
            t = i * math.tau / 6
            p.box((.013, .21, .055), (s * .178, .213 * math.cos(t), .213 * math.sin(t)),
                  FIRE, "metal", rot=(math.degrees(t), 0, 0))
        p.cyl(.136, .022, (s * .179, 0, 0), FIRE, "metal", rot=AXLE, segs=12)
        p.cyl(.08, .03, (s * .194, 0, 0), METAL, "metal", rot=AXLE, segs=12)
    return finish(p)


def build_body(frame):
    p = Part(K, "body", frame, BODY_JOINT)
    # Rider-less armoured pod with chamfered shoulders and a low brow.
    hull(p, [(-.055, -.015, .22, .24), (.045, -.015, .34, .30),
             (.23, -.035, .35, .29), (.375, -.055, .245, .22)], FIRE)
    hull(p, [(-.075, -.01, .22, .23), (-.035, -.01, .28, .255),
             (.015, -.01, .29, .26)], DARK, "metal")
    # Broad dark gasket, recessed glossy visor, luminous coral horizontal slit.
    p.box((.49, .105, .035), (0, .19, .263), DARK, "metal")
    p.box((.438, .061, .014), (0, .19, .287), DARK, "gloss")
    p.box((.385, .027, .012), (0, .19, .297), CORAL, "glow")
    p.box((.50, .036, .07), (0, .256, .25), HAZ_K, rot=(-10, 0, 0))
    p.box((.49, .027, .042), (0, .12, .266), DEEP_RED)
    # Thick central hazard-yellow roof stripe, rear engine block and paired exhaust stacks.
    p.box((.105, .018, .33), (0, .38, -.047), HAZ_Y)
    p.box((.19, .13, .11), (0, .285, -.322), METAL, "metal")
    for s in (-1, 1):
        p.cyl(.054, .22, (s * .24, .335, -.28), METAL, "metal", segs=10)
        p.cyl(.061, .028, (s * .24, .427, -.28), DEEP_RED, "metal", segs=10)
        p.cyl(.034, .008, (s * .24, .444, -.28), DARK, segs=10)
        p.box((.075, .022, .09), (s * .20, .375, -.10), FROST, rot=(0, s * 12, 0))
        p.box((.06, .021, .055), (s * .28, .274, .13), FROST, rot=(0, s * 15, 0))
        p.box((.018, .12, .15), (s * .345, .115, -.08), DEEP_RED)
        for z in (-.12, -.06, 0):
            p.box((.022, .045, .018), (s * .357, .12, z), DARK, "metal")
        for y, z in ((.05, .14), (.20, -.21)):
            p.cyl(.013, .018, (s * .342, y, z), METAL, "metal", rot=AXLE, segs=8)
        # Irregular paint chips: broad enough to survive the game's high camera.
        for y, z, w in ((.33, .04, .045), (.32, -.13, .026), (.28, .18, .025)):
            p.box((w, .012, .043), (s * .19, y, z), DEEP_RED, rot=(0, s * 27, s * 9))
    # A few barnacle-like encrustations on one shoulder, kept out of the visor.
    for x, y, z, r in ((-.28, .285, -.17, .030), (-.30, .27, -.11, .024),
                        (-.25, .32, -.13, .023)):
        p.cyl(r, .023, (x, y, z), TOOTH, segs=10)
        p.cyl(r * .46, .026, (x, y + .004, z), DEEP_RED, segs=8)
    # Darker worn paint interrupts the red roof instead of covering it in snow.
    chip(p, [(-.20, .376, -.16), (-.13, .376, -.17), (-.15, .376, -.12),
             (-.12, .376, -.10), (-.20, .376, -.11)])
    chip(p, [(.12, .376, .06), (.19, .376, .035), (.20, .376, .09),
             (.16, .376, .078), (.145, .376, .10)])
    return finish(p)


def build():
    kit.new_scene()
    root = kit.root(K)
    frame = build_frame(root)
    build_body(frame)
    build_wheel(frame)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/ram.glb"))
    args = ap.parse_args(argv)
    kit.export_glb(build(), Path(args.out))
    print("EXPORTED", args.out)
