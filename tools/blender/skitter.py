"""Crab-orange crab drone with a cream underside and a steel saw, facing +Z in game metres.

Run: python -m tools.blender.run tools/blender/skitter.py --out public/assets/models/skitter.glb
Zone variant: add --variant transit|servers|hydro|labs|core (default out: skitter@<zone>.glb).
A variant swaps the palette and adds small shapes inside the existing parts; it never adds,
removes, renames, re-parents or moves a part, so every variant has exactly the base rig.
The original's local joint offsets and hierarchy are copied verbatim. All
orientation belongs to mesh vertices: the exported nodes translate only.
"""
import argparse
import math
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree
from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = "skitter"
# Shared enemy cues, the same in every variant: gunmetal joints, steel saw, coral-red eyes.
METAL, JOINT, STEEL, CORAL = H("3b3f47"), H("26282d"), H("9aa3ad"), H("ff4a3d")

# One palette per look. Roles: shell = dome, outer leg/tail plates, saw arm; under = underside,
# rim and inner plates; head = head dome; cap = hatch lid; trim = paint chips and small marks;
# frost = the rime blobs; crust = the barnacle cluster. Other keys are the variant's add-ons.
BASE = {  # own identity: crab orange shell, cream underside
    "shell": H("e0662a"), "under": H("efe3c8"), "head": H("e0662a"), "cap": H("e0662a"),
    "trim": H("efe3c8"), "frost": H("dfeef5"), "crust": H("efe3c8"),
}
PALETTES = {
    "base": BASE,
    # Rail crew: safety lime on top, dark grey underneath, silver reflective tape, amber lamp.
    "transit": {**BASE, "shell": H("b5d334"), "under": H("4a4d54"), "head": H("b5d334"),
                "cap": H("b5d334"), "trim": H("4a4d54"), "crust": H("4a4d54"),
                "tape": H("d4d8dc"), "lamp": H("ffb02e")},
    # Shrine guard: vermilion lacquer on top, white lacquer underneath and on the face.
    "servers": {**BASE, "shell": H("d23b2a"), "under": H("f1ece2"), "head": H("f1ece2"),
                "cap": H("d23b2a"), "trim": H("f1ece2"), "crust": H("f1ece2"),
                "paper": H("fbfaf5"), "rope": H("c9a46a"), "rope_dark": H("a9844c")},
    # Overgrown: moss green enamel, old brass underneath and on the face, moss where the rime was.
    "hydro": {**BASE, "shell": H("5f7d3a"), "under": H("8c7440"), "head": H("8c7440"),
              "cap": H("8c7440"), "trim": H("8c7440"), "frost": H("8fae3c"), "crust": H("d8cbb0"),
              "kelp": H("6d8f2e")},
    # Hazmat: clinical white, pale grey underneath, magenta hazard stripes, extra frost.
    "labs": {**BASE, "shell": H("eef0f2"), "under": H("c3c7cc"), "head": H("eef0f2"),
             "cap": H("eef0f2"), "trim": H("c3c7cc"), "crust": H("c3c7cc"),
             "stripe": H("c2347a")},
    # Scorched: black basalt everywhere, ash where the rime was, glowing magma cracks.
    "core": {**BASE, "shell": H("2a2624"), "under": H("35302c"), "head": H("2a2624"),
             "cap": H("2a2624"), "trim": H("1b1817"), "frost": H("5e5752"), "crust": H("35302c"),
             "magma": H("ff7a2a")},
}
VARIANTS = [k for k in PALETTES if k != "base"]
P = dict(BASE)  # the palette in use; build() fills it
VARIANT = "base"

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
UP = Vector((0, 1, 0))
SHIN_FACE = Vector((0, .35, 1)).normalized()  # the shins' outer (shell) plates face +z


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


# -- helpers for the variants' add-ons: they lay shapes onto what a part already has ----------

def frame(n, along=(1, 0, 0), yaw=0):
    """Rotation taking a shape's +Y to the normal n and its +X toward `along`, then yaw degrees about n."""
    n = Vector(n).normalized()
    x = Vector(along) - n * Vector(along).dot(n)
    x = (x if x.length > 1e-6 else n.orthogonal()).normalized()
    x = Quaternion(n, math.radians(yaw)) @ x
    return Matrix((x, n, x.cross(n))).transposed()


def orient(n, along=(1, 0, 0), yaw=0):
    """frame() as the Euler degrees Part shapes take for rot."""
    return tuple(math.degrees(a) for a in frame(n, along, yaw).to_euler("XYZ"))


def caster(p):
    """Ray caster over the part's shapes so far: cast(at, toward) is where a ray through `at`,
    coming from the `toward` side, first meets the surface, with the outward normal (or None)."""
    p.bm.normal_update()
    tree = BVHTree.FromBMesh(p.bm)

    def cast(at, toward):
        toward = Vector(toward).normalized()
        loc, n, _, _ = tree.ray_cast(Vector(at) + toward * .6, -toward)
        if loc is None:
            return None
        return loc, (n if n.dot(toward) > 0 else -n)
    return cast


def across(a, b, t, u, toward):
    """A point on the axis a->b at fraction t, shifted u sideways across the face seen from `toward`."""
    a, b = Vector(a), Vector(b)
    side = (b - a).cross(Vector(toward)).normalized()
    return a.lerp(b, t) + side * u


def stripe(p, pts, toward, width, colour, code="matte", thick=.005, step=.025):
    """A flat band laid on the surface along pts (seen from `toward`), cut into short boxes that hug it."""
    pts = [Vector(q) for q in pts]
    dense = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        k = max(1, math.ceil((b - a).length / step))
        dense += [a.lerp(b, i / k) for i in range(1, k + 1)]
    cast = caster(p)
    hits = [cast(q, toward) for q in dense]
    for h0, h1 in zip(hits, hits[1:]):
        if h0 is None or h1 is None:
            continue
        (a, na), (b, nb) = h0, h1
        n = (na + nb).normalized()
        p.box(((b - a).length + width * .4, thick, width), (a + b) / 2 + n * (thick / 2 - .0015),
              colour, code, rot=orient(n, b - a))


def barnacles(p, spots, toward):
    """Little crust cones with a dark mouth, standing on the surface: spots = [(at, radius)]."""
    cast = caster(p)
    for at, r in spots:
        h = cast(at, toward)
        if h is None:
            continue
        loc, n = h
        p.cyl(r, r * .95, loc + n * (r * .95 / 2 - .003), P["crust"], r2=r * .68, rot=orient(n), segs=10)
        p.cyl(r * .34, .002, loc + n * (r * .95 - .002), JOINT, rot=orient(n), segs=10)


def patches(p, spots, toward, colour):
    """Flat blobs (moss, frost) pressed onto the surface: spots = [(at, radius)]."""
    cast = caster(p)
    for at, r in spots:
        h = cast(at, toward)
        if h is not None:
            p.sphere(r, h[0], colour, squash=(1, .24, .7), rot=orient(h[1], (1, 0, .4)), segs=10, rings=4)


def frond(p, top, out, segs=3):
    """A kelp ribbon hanging from `top`, its flat side facing `out`, swaying left-right as it drops."""
    out = Vector((out[0], 0, out[2])).normalized()
    side = UP.cross(out)
    pos = Vector(top)
    for i in range(segs):
        d = (-UP + side * (.35 if i % 2 else -.35) + out * .12).normalized()
        length, width = .055 - .006 * i, .032 - .006 * i
        p.box((length, .005, width), pos + d * length / 2, P["kelp"], rot=orient(out, d))
        pos = pos + d * length * .9


def dome_at(r, deg):
    """A point above the dome at radius r from its centre, deg clockwise from straight ahead (+z)."""
    t = math.radians(deg)
    return Vector((r * math.sin(t), 0, -.012 + r * math.cos(t)))


# -- the base model ----------------------------------------------------------------------------

def finish(p, **geo):
    """Give the part the variant's add-ons (extra shapes on this part only), then close it."""
    ADDONS.get(VARIANT, lambda *a, **k: None)(p.name, p, **geo)
    return p.done()


def shell(root):
    # A shallow 16-sided dome; broad stripes follow its actual curved surface.
    p = Part(K, "body", root, BODY)
    # Orange dome, cream below the rim, like a crab's underside.
    p.sphere(0.285, (0, 0.005, -0.012), P["shell"],
             squash=(1, 0.37, 1.04), segs=16, rings=8)
    paint_faces(p, P["under"], lambda c: c.y < 0.0)
    p.cyl(0.268, 0.065, (0, -0.06, -0.012), P["under"], segs=16)
    p.cyl(0.286, 0.027, (0, -0.008, -0.012), P["under"], segs=16)
    p.cyl(0.273, 0.016, (0, -0.024, -0.012), METAL, "metal", segs=16)
    p.cyl(0.133, 0.024, (0, 0.106, -0.018), JOINT, "metal", segs=16)
    p.cyl(0.116, 0.012, (0, 0.123, -0.018), P["cap"], segs=16)
    for a in (30, 150, 270):
        t = math.radians(a)
        p.cyl(0.009, 0.006, (0.091 * math.cos(t), 0.132, -0.018 + 0.091 * math.sin(t)), METAL, "metal", segs=10)
    # Sparse chipped paint, cold deposits and a recognisable barnacle cluster.
    for x, z, yaw in ((-.205, .10, 30), (.205, -.09, -25), (.06, -.246, 0)):
        p.box((0.036, 0.009, 0.02), (x, 0.063, z), P["trim"], rot=(0, yaw, 0))
    for x, z in ((-.22, -.12), (.215, .12)):
        p.sphere(0.03, (x, 0.065, z), P["frost"], squash=(1, .22, .7), segs=10, rings=4)
    for x, z, r in ((-.16, .12, .018), (-.19, .10, .014), (-.17, .08, .012)):
        p.cyl(r, 0.017, (x, .09, z), P["crust"], r2=r*.68, segs=10)
        p.cyl(r*.34, .002, (x, .1, z), JOINT, segs=10)
    return finish(p)


def face(body):
    p = Part(K, "head", body, HEAD)
    p.box((.184, .105, .114), (0, -.031, .039), JOINT, "metal")
    p.sphere(.108, (0, .006, .027), P["head"],
             squash=(1, .60, .83), segs=12, rings=6)
    p.box((.028, .016, .075), (0, .061, .035), P["trim"])
    for s in (-1, 1):
        p.sphere(.047, (s*.051, -.029, .097), METAL, "metal", squash=(1, .83, .36), segs=12, rings=6)
        p.sphere(.036, (s*.051, -.026, .112), CORAL, "glow", squash=(1, .78, .30), segs=12, rings=6)
        beam(p, (s*.01, .014, .117), (s*.09, .031, .093), .018, .02, METAL, "metal")
    p.box((.068, .027, .035), (0, -.078, .095), METAL, "metal")
    return finish(p)


def saw(head):
    p = Part(K, "saw", head, SAW)
    # Short fork arm and a broad horizontal cutter, visible from the high camera.
    beam(p, (0, .075, -.10), (0, .012, 0), .065, .042, P["shell"])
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
    return finish(p)


def legs(body):
    for name, offset in LEG.items():
        sx = 1 if name.endswith("L") else -1
        sz = 1 if name.startswith("F") else -1
        knee = Vector(SHIN[name])
        p = Part(K, "leg_"+name, body, offset)
        p.cyl(.038, .05, (sx*.025, 0, 0), METAL, "metal", rot=(0, 0, 90), segs=12)
        beam(p, (0, 0, 0), knee, .056, .056, JOINT, "metal")
        plate(p, knee*.28, knee*.91, .087, .093, P["under"], taper=1.14)
        plate(p, knee*.30 + Vector((0, .014, 0)), knee*.91 + Vector((0, .014, 0)), .075, .081, P["shell"], taper=1.10)
        p = finish(p, knee=knee, sx=sx, sz=sz)

        q = Part(K, "shin_"+name, p, SHIN[name])
        q.cyl(.038, .078, (0, 0, 0), METAL, "metal", rot=(0, 0, 90), segs=12)
        q.cyl(.024, .082, (0, 0, 0), JOINT, "metal", rot=(0, 0, 90), segs=12)
        q.cyl(.016, .085, (0, 0, 0), METAL, "metal", rot=(0, 0, 90), segs=12)
        end = Vector((sx*.105, -.44, sz*.09))
        beam(q, (0, -.028, 0), end*.86, .042, .045, JOINT, "metal")
        plate(q, end*.10, end*.81, .096, .097, P["under"])
        plate(q, end*.11+Vector((0, 0, .014)), end*.76+Vector((0, 0, .014)), .079, .078, P["shell"])
        # A tapered metal spike lands exactly on the ground, not a round foot.
        v = -end*.18
        rot = v.to_track_quat("Y", "Z").to_euler("XYZ")
        q.cyl(0, v.length, end*.91, METAL, "metal", r2=.030,
              rot=tuple(math.degrees(a) for a in rot), segs=10)
        q.box((.026, .012, .022), (sx*.025, -.109, sz*.025+.031), METAL, "metal")
        q.box((.016, .019, .009), (sx*.05, -.20, sz*.041+.043), P["trim"], rot=(0, 0, sx*12))
        if name in ("BL", "FR"):
            q.sphere(.025, (0, -.05, .028), P["frost"],
                     squash=(1,.25,.65), segs=10, rings=4)
        if name == "FL":
            for dx, dy in ((0, -.25), (.016, -.274)):
                q.sphere(.012, (sx*.062+dx, dy, .079), P["crust"], squash=(1,1,.45), segs=10, rings=4)
        finish(q, end=end, sx=sx, sz=sz)


def tail(body):
    p = Part(K, "tail", body, TAIL)
    points = [(0, 0, .013), (0, -.025, -.205), (.025, -.09, -.416), (.042, -.205, -.65)]
    for i, (a, b) in enumerate(zip(points, points[1:])):
        a, b = Vector(a), Vector(b)
        p.sphere(.028-i*.004, a, JOINT, "metal", segs=10, rings=6)
        beam(p, a, b, .05-i*.011, .048-i*.01, JOINT, "metal")
        plate(p, a.lerp(b,.16), a.lerp(b,.88), .083-i*.016, .071-i*.013, P["under"])
        plate(p, a.lerp(b,.18)+Vector((0,.012,0)), a.lerp(b,.82)+Vector((0,.012,0)), .073-i*.015, .057-i*.009, P["shell"])
    finish(p, points=[Vector(q) for q in points])


# -- zone variants: add-ons per part. Upper-leg plates run 0.3..0.91 of the knee vector (shell
# side up), shin plates 0.11..0.76 of `end` (shell side +z), so add-ons sit on the shell colour.

def leg_axis(knee):
    return knee * .3 + Vector((0, .014, 0)), knee * .91 + Vector((0, .014, 0))


def shin_axis(end):
    return end * .11 + Vector((0, 0, .014)), end * .76 + Vector((0, 0, .014))


def diagonal(p, a, b, t, toward, width, colour, code="matte", half=.03, slant=.06):
    """One slanted stripe across a plate's face, from one edge to the other."""
    stripe(p, [across(a, b, t, -half, toward), across(a, b, t + slant, half, toward)],
           toward, width, colour, code)


def transit(part, p, knee=None, end=None, **_):
    if part == "body":
        # Amber signal lamp on a gunmetal collar, on the dome's right shoulder.
        loc, n = caster(p)(dome_at(.16, -78), UP)
        rot = orient(n)
        p.cyl(.036, .016, loc + n * .005, METAL, "metal", rot=rot, segs=12)
        p.sphere(.028, loc + n * .028, P["lamp"], "glow", squash=(1, 1.15, 1), rot=rot, segs=12, rings=6)
        p.cyl(.01, .007, loc + n * .06, METAL, "metal", rot=rot, segs=8)
        # Three silver reflective chevrons across the dome's front-left.
        for i in range(3):
            c = dome_at(.2, 45) + Vector((-.04, 0, .04)) * (i - 1)
            stripe(p, [c + Vector((-.045, 0, -.045)), c + Vector((.045, 0, .045))], UP, .024, P["tape"], "metal")
    elif part.startswith("leg_"):
        # One silver tape band across each upper leg.
        diagonal(p, *leg_axis(knee), .5, UP, .026, P["tape"], "metal", half=.042)
    elif part.startswith("shin_"):
        # Two silver tape bands down each shin.
        for t in (.25, .6):
            diagonal(p, *shin_axis(end), t, SHIN_FACE, .024, P["tape"], "metal", slant=.08)


def servers(part, p, knee=None, end=None, **_):
    if part == "body":
        # A twisted straw rope (shimenawa) round the dome: slanted strands in two straw tones.
        cast = caster(p)
        n_strands = 36
        for i in range(n_strands):
            deg = i * 360 / n_strands
            loc, n = cast(dome_at(.205, deg), UP)
            tangent = Vector((math.cos(math.radians(deg)), 0, -math.sin(math.radians(deg))))
            p.sphere(.016, loc + n * .008, P["rope" if i % 2 else "rope_dark"],
                     squash=(1.9, .85, 1), rot=orient(n, tangent, 35), segs=8, rings=4)
        # Two blank white paper talismans (shide), zig-zagging down from the rope at the front.
        for side in (-1, 1):
            deg = side * 38
            out = dome_at(1, deg) - dome_at(0, deg)
            tangent = Vector((out.z, 0, -out.x))
            for j, r in enumerate((.228, .252, .274)):
                loc, n = cast(dome_at(r, deg) + tangent * (.01 if j % 2 else -.01), UP)
                p.box((.027, .004, .028), loc + n * .001, P["paper"], rot=orient(n, out))
            loc, n = cast(dome_at(0, deg) + out * .3 + Vector((0, -.022, 0)), out)
            p.box((.03, .004, .028), loc + n * .001 + tangent * .01, P["paper"], rot=orient(n, UP))
    elif part.startswith("leg_"):
        # A white lacquer panel set into each vermilion upper leg.
        a, b = leg_axis(knee)
        stripe(p, [across(a, b, .4, 0, UP), across(a, b, .78, 0, UP)], UP, .036, P["under"])


def hydro(part, p, knee=None, end=None, sx=1, sz=1, **_):
    if part == "body":
        # Moss creeping over the top of the dome.
        patches(p, [(dome_at(.17, 70), .045), (dome_at(.19, 160), .04), (dome_at(.16, -140), .035)], UP, P["frost"])
        # A second barnacle cluster on the dome's back-left.
        barnacles(p, [(dome_at(.2, 125), .02), (dome_at(.22, 135), .016), (dome_at(.18, 138), .014),
                      (dome_at(.215, 115), .012)], UP)
        # Kelp fronds draped over the rim, clear of the head and legs, rooted in moss.
        cast = caster(p)
        for deg in (-35, 40, 95):
            out = dome_at(1, deg) - dome_at(0, deg)
            loc, _ = cast(dome_at(0, deg) + Vector((0, -.012, 0)), out)
            frond(p, loc + out * .006, out, segs=4)
        patches(p, [(dome_at(.255, deg), .032) for deg in (-35, 40, 95)], UP, P["kelp"])
    elif part.startswith("leg_"):
        a, b = leg_axis(knee)
        # Moss on top of each upper leg.
        patches(p, [(across(a, b, .7, 0, UP), .03)], UP, P["frost"])
        if part in ("leg_FL", "leg_BR"):
            # A kelp frond trailing from under the plate.
            loc, _ = caster(p)(knee * .5, -UP)
            frond(p, loc, Vector((sx, 0, sz)), segs=2)
        if part == "leg_FR":
            # Barnacles on the upper leg.
            barnacles(p, [(across(a, b, .45, -.012, UP), .016), (across(a, b, .52, .014, UP), .013)], UP)
    elif part.startswith("shin_") and part in ("shin_FL", "shin_BR", "shin_BL"):
        # Barnacle clusters low on the shins.
        a, b = shin_axis(end)
        barnacles(p, [(across(a, b, .5, -.012, SHIN_FACE), .016), (across(a, b, .58, .014, SHIN_FACE), .013),
                      (across(a, b, .66, -.006, SHIN_FACE), .011)], SHIN_FACE)


def labs(part, p, knee=None, end=None, points=None, **_):
    if part == "body":
        # Magenta hazard stripes: one band of four on the front-left, one on the back-right.
        for deg in (50, -130):
            for i in range(4):
                c = dome_at(.2, deg) + Vector((math.sin(math.radians(deg + 90)), 0, math.cos(math.radians(deg + 90)))) * (i - 1.5) * .042
                stripe(p, [c + Vector((-.04, 0, -.04)), c + Vector((.04, 0, .04))], UP, .02, P["stripe"])
        # A grey vent grille on the right front of the dome.
        loc, n = caster(p)(dome_at(.23, -60), UP)
        along = (1, 0, -.6)
        p.box((.06, .005, .04), loc + n * .001, P["under"], rot=orient(n, along))
        for k in (-1, 0, 1):
            p.box((.048, .006, .006), loc + frame(n, along) @ Vector((0, .002, k * .012)), JOINT,
                  rot=orient(n, along))
        # Frost caked on the dome's back edge.
        patches(p, [(dome_at(.24, 170), .035), (dome_at(.25, -100), .03)], UP, P["frost"])
    elif part.startswith("leg_"):
        a, b = leg_axis(knee)
        # Two magenta hazard stripes per upper leg, frost on the knee end.
        for t in (.28, .55):
            diagonal(p, a, b, t, UP, .024, P["stripe"], half=.042)
        patches(p, [(across(a, b, .92, 0, UP), .032)], UP, P["frost"])
    elif part.startswith("shin_"):
        # Two magenta hazard stripes per shin.
        for t in (.45, .7):
            diagonal(p, *shin_axis(end), t, SHIN_FACE, .02, P["stripe"], slant=.08)


def core(part, p, knee=None, end=None, points=None, **_):
    glow = lambda pts, toward, w=.01: stripe(p, pts, toward, w, P["magma"], "glow", thick=.004)
    if part == "body":
        # Glowing magma cracks running from the hatch ring down the dome, some branching.
        for deg, bend, branch in ((20, 15, True), (100, -12, False), (165, 20, True), (235, -18, False), (300, 10, True)):
            pts = [dome_at(.15, deg), dome_at(.2, deg + bend), dome_at(.245, deg - bend / 2), dome_at(.275, deg + bend)]
            glow(pts, UP)
            if branch:
                glow([pts[1], dome_at(.24, deg + bend * 2.6)], UP, .007)
    elif part == "head":
        # A short crack across the brow.
        glow([(-.05, 0, .0), (-.01, 0, .03), (.04, 0, .02)], UP, .007)
    elif part.startswith("leg_"):
        # A zig-zag crack along each upper leg.
        a, b = leg_axis(knee)
        glow([across(a, b, t, u, UP) for t, u in ((.12, -.02), (.4, .015), (.62, -.012), (.9, .02))], UP)
    elif part.startswith("shin_"):
        # A zig-zag crack down each shin, with a short branch.
        a, b = shin_axis(end)
        pts = [across(a, b, t, u, SHIN_FACE) for t, u in ((.08, .015), (.35, -.018), (.6, .012), (.92, -.01))]
        glow(pts, SHIN_FACE)
        glow([pts[1], across(a, b, .5, -.032, SHIN_FACE)], SHIN_FACE, .007)
    elif part == "tail":
        # Cracks along the tail plates.
        for a, b in zip(points, points[1:]):
            a, b = a + Vector((0, .012, 0)), b + Vector((0, .012, 0))
            glow([across(a, b, .22, -.01, UP), across(a, b, .5, .01, UP), across(a, b, .8, -.006, UP)], UP, .007)


ADDONS = {"transit": transit, "servers": servers, "hydro": hydro, "labs": labs, "core": core}


def build(variant="base"):
    global VARIANT
    VARIANT = variant
    P.clear()
    P.update(PALETTES[variant])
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
    ap.add_argument("--variant", choices=VARIANTS, help="zone variant; omit for the base model")
    ap.add_argument("--out")
    args = ap.parse_args(argv)
    name = f"skitter@{args.variant}.glb" if args.variant else "skitter.glb"
    out = Path(args.out) if args.out else REPO / "public/assets/models" / name
    kit.export_glb(build(args.variant or "base"), out)
    print("EXPORTED", out)
