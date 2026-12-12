"""REEF (shark diver) and PEARL (axolotl diver): two playable variants of the hero.

Built on tools/blender/hero.py: the body, limbs and the four guns are hero.py's own geometry with a
new palette, and every part keeps hero's node name (hero_*) and joint translation, so Cast rigs and
animates them exactly like hero.glb. Only the head and hat (and the six hat_t* parts on the same
joints) are new shapes.

Run headless:
    python -m tools.blender.run tools/blender/divers.py            # writes reef.glb and pearl.glb
    python -m tools.blender.run tools/blender/divers.py --only reef --out some/dir
"""
import argparse
import math
import sys
from pathlib import Path

import bmesh
from mathutils import Vector

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from tools.blender import hero, kit
from tools.blender.hero import beam, loft, pipe
from tools.blender.kit import Part, hex_rgb as H

K = hero.K  # 'hero': the game rigs these models by hero's part names

# Palettes: keys are hero.py's colour globals, swapped in before reusing its body, limbs and guns.
PALETTES = {
    'reef': dict(
        NAVY=H('1f5fe8'), NAVY2=H('1640b0'), ORANGE=H('e9f7ff'), TEAL=H('3ff4ff'),
        BOOT=H('0e1830'), METAL=H('8a98ad'), METAL_D=H('2c3a52'),
        SKIN=H('e8b48f'), HAIR=H('121a30'), EYE=H('10141f'), MOUTH=H('7a4a3c'),
    ),
    'pearl': dict(
        NAVY=H('f1e6ee'), NAVY2=H('dc5a86'), ORANGE=H('ff4f93'), TEAL=H('58f0c8'),
        BOOT=H('3b1c34'), METAL=H('a9a0ae'), METAL_D=H('4a3446'),
        SKIN=H('f2c2a4'), HAIR=H('f6b9d0'), EYE=H('2a1626'), MOUTH=H('a8405e'),
    ),
}
WHITE, BLACK = H('fffaf1'), H('0b0d14')
# REEF hood: cobalt shark with a white jaw and cyan trim.
COBALT, COBALT_D, CYAN = H('1d4fd8'), H('12318f'), H('3ff4ff')
# PEARL hood: pink axolotl with rose spots and coral gills.
PINK, ROSE, ROSE_D = H('ffb3cc'), H('f07aa0'), H('8a2a52')
CORAL, CORAL_L, BLUSH = H('ef3f7c'), H('ff86ad'), H('ff8fb0')


def use_palette(name):
    for k, v in PALETTES[name].items():
        setattr(hero, k, v)


# -- shape helpers -------------------------------------------------------------------------------
def frames(pts, up):
    """A ring frame (point, tangent, width axis, thickness axis) at each point of a polyline."""
    pts = [Vector(p) for p in pts]
    out = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        u = Vector(up)
        a = u.cross(t)
        if a.length < 1e-4:
            a = Vector((1, 0, 0)).cross(t)
        a.normalize()
        out.append((p, t, a, t.cross(a).normalized()))
    return out


def sweep(part, pts, sizes, colour, code='matte', up=(0, 1, 0), n=10):
    """An elliptical tube along a polyline: sizes are (width along the frame's a, thickness along b).
    A thin thickness makes a fin or a flat gill stalk. Faces always point outwards."""
    fr = frames(pts, up)
    circle = [(math.cos(i * math.tau / n), math.sin(i * math.tau / n)) for i in range(n)]
    rings, verts = [], []
    for (p, _t, a, b), (w, d) in zip(fr, sizes):
        ring = [part.bm.verts.new(p + a * (ca * w) + b * (sa * d)) for ca, sa in circle]
        rings.append(ring)
        verts += ring
    faces = [part.bm.faces.new(list(reversed(rings[0])))]
    for lo, hi in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            faces.append(part.bm.faces.new((lo[i], lo[j], hi[j], hi[i])))
    faces.append(part.bm.faces.new(rings[-1]))
    side = faces[1]
    side.normal_update()
    centre = sum((v.co for v in rings[0]), Vector()) / n + sum((v.co for v in rings[1]), Vector()) / n
    if side.normal.dot(side.calc_center_median() - centre / 2) < 0:
        bmesh.ops.reverse_faces(part.bm, faces=faces)
    part._finish(verts, (0, 0, 0), colour, code, (0, 0, 0), True)
    return fr


def tooth(p, at, h, r, up=False):
    """A small white cone; points down (upper jaw) unless up=True (lower jaw)."""
    if up:
        p.cyl(r, h, at, WHITE, 'gloss', r2=0.0008, segs=5)
    else:
        p.cyl(0.0008, h, at, WHITE, 'gloss', r2=r, segs=5)


def bezier(a, c, b, k=5):
    a, c, b = Vector(a), Vector(c), Vector(b)
    return [(1 - t) ** 2 * a + 2 * (1 - t) * t * c + t * t * b for t in (i / (k - 1) for i in range(k))]


# -- shared face ---------------------------------------------------------------------------------
def head_base(chest, style):
    """hero's neck, skull and ears, then a face in the given style ('fierce' or 'cute')."""
    SKIN, HAIR, EYE, MOUTH = hero.SKIN, hero.HAIR, hero.EYE, hero.MOUTH
    head = Part(K, 'head', chest, (0, 0.38, 0))
    head.cyl(0.049, 0.09, (0, 0.03, 0), SKIN)
    loft(head, [
        (0, 0.058, 0.018, 0.045, 0.055),
        (0, 0.079, 0.016, 0.071, 0.073),
        (0, 0.115, 0.008, 0.094, 0.088),
        (0, 0.163, 0.003, 0.104, 0.1),
        (0, 0.213, 0, 0.105, 0.1),
        (0, 0.252, -0.004, 0.088, 0.08),
        (0, 0.268, -0.008, 0.045, 0.043),
    ], SKIN, n=16)
    head.sphere(0.111, (0, 0.197, -0.027), HAIR, 'hair', squash=(1, 0.84, 0.8), segs=16, rings=10)
    head.sphere(0.013, (0, 0.146, 0.104), SKIN, squash=(0.6, 1.6, 1.25), segs=8, rings=6)
    for s in (-1, 1):
        head.sphere(0.019, (s * 0.102, 0.146, 0.005), SKIN, squash=(0.65, 1.2, 0.8), segs=10, rings=8)
        head.sphere(0.021, (s * 0.099, 0.208, 0.025), HAIR, 'hair', squash=(0.65, 1.65, 1.1), segs=10, rings=8)
        if style == 'fierce':
            # Narrow, hard eyes under heavy brows angled down to the nose, cyan cheek stripes.
            head.sphere(0.024, (s * 0.043, 0.169, 0.099), WHITE, squash=(1, 0.4, 0.28), segs=12, rings=8)
            head.sphere(0.0105, (s * 0.04, 0.169, 0.106), EYE, squash=(0.85, 0.85, 0.3), segs=10, rings=8)
            head.sphere(0.0032, (s * 0.038, 0.171, 0.11), CYAN, 'glow', segs=8, rings=6)
            head.box((0.05, 0.012, 0.013), (s * 0.044, 0.186, 0.104), HAIR, 'hair', rot=(0, 0, s * 26))
            for k in range(2):
                head.box((0.028, 0.005, 0.006), (s * (0.062 + 0.006 * k), 0.142 - 0.011 * k, 0.079),
                         CYAN, 'glow', rot=(0, s * 35, s * -12))
        else:
            # Big round eyes with two highlights, lifted brows and rosy cheeks.
            head.sphere(0.027, (s * 0.044, 0.168, 0.096), WHITE, squash=(1, 0.95, 0.3), segs=14, rings=10)
            head.sphere(0.0165, (s * 0.043, 0.166, 0.103), EYE, squash=(0.9, 1, 0.3), segs=12, rings=8)
            head.sphere(0.0055, (s * 0.038, 0.174, 0.109), WHITE, 'glow', segs=8, rings=6)
            head.sphere(0.0028, (s * 0.049, 0.159, 0.109), WHITE, 'glow', segs=6, rings=4)
            head.box((0.04, 0.008, 0.01), (s * 0.045, 0.206, 0.1), HAIR, 'hair', rot=(0, 0, s * -14))
            head.sphere(0.017, (s * 0.07, 0.133, 0.07), BLUSH, squash=(1, 0.6, 0.5), segs=10, rings=6)
    if style == 'fierce':
        # Set mouth, turned down at the corners.
        head.box((0.03, 0.0038, 0.005), (0, 0.108, 0.098), MOUTH)
        for s in (-1, 1):
            head.box((0.008, 0.0035, 0.005), (s * 0.018, 0.105, 0.097), MOUTH, rot=(0, 0, s * 30))
        # The shark's lower jaw: white straps from the hood down the cheeks, round under the chin,
        # with a row of teeth pointing up.
        for s in (-1, 1):
            pipe(head, [(s * 0.128, 0.25, 0.015), (s * 0.118, 0.19, 0.04), (s * 0.104, 0.12, 0.06),
                        (s * 0.075, 0.07, 0.075), (s * 0.035, 0.05, 0.085), (0, 0.046, 0.088)], 0.012, WHITE, 'gloss')
        for i in range(-3, 4):
            x = i * 0.02
            tooth(head, (x, 0.064, 0.086 - 0.9 * x * x), 0.022, 0.0075, up=True)
    else:
        # Wide open smile, curling up at the corners.
        pts = [(x, 0.104 + 0.009 * (x / 0.024) ** 2, 0.098 - 2.2 * x * x) for x in (-0.024, -0.012, 0, 0.012, 0.024)]
        pipe(head, pts, 0.0035, MOUTH)
        head.sphere(0.008, (0, 0.1, 0.094), H('e36a86'), squash=(1.4, 0.6, 0.5), segs=8, rings=6)
    # Short locks peek from under the hood above the eyes.
    for x, y, z, out_x in [(-0.068, 0.247, 0.075, -0.084), (-0.028, 0.253, 0.091, -0.043),
                           (0.018, 0.252, 0.094, 0.031), (0.06, 0.243, 0.077, 0.077)]:
        b = (out_x, 0.21 if style == 'fierce' else 0.203, 0.104)
        vs = [head.bm.verts.new(v) for v in [(x - 0.022, y, z), (x + 0.022, y, z), b, (x, y, z - 0.015)]]
        for ii in ((0, 1, 2), (0, 3, 1), (0, 2, 3), (1, 3, 2)):
            head.bm.faces.new([vs[i] for i in ii])
        head._finish(vs, (0, 0, 0), HAIR, 'hair', (0, 0, 0), False)
    return head.done()


def hat_joint(i):
    """hero's six hat_t joints on the brim: three per side, from the temple round to the back."""
    a = (70, 115, 155, -70, -115, -155)[i]
    return math.sin(math.radians(a)), math.cos(math.radians(a))


# -- REEF ----------------------------------------------------------------------------------------
REEF_HOOD = [
    (0, -0.012, 0.0, 0.164, 0.142),
    (0, 0.01, 0.01, 0.172, 0.158),
    (0, 0.045, 0.03, 0.16, 0.178),
    (0, 0.09, 0.03, 0.136, 0.168),
    (0, 0.14, 0.015, 0.104, 0.136),
    (0, 0.18, 0.0, 0.064, 0.094),
    (0, 0.2, -0.005, 0.018, 0.028),
]


def reef_head(chest):
    head = head_base(chest, 'fierce')
    hat = Part(K, 'hat', head, (0, 0.255, -0.005))
    # Shark hood: a lower, longer dome than the squid, its snout pushed out over the brow.
    loft(hat, REEF_HOOD, COBALT, 'gloss', 24)
    # White upper jaw round the front of the brim, with teeth hanging over the forehead.
    arc = [(0.172 * math.sin(math.radians(a)), -0.006, 0.004 + 0.156 * math.cos(math.radians(a))) for a in range(-80, 81, 16)]
    pipe(hat, arc, 0.017, WHITE, 'gloss')
    for a in range(-60, 61, 15):
        r = math.radians(a)
        tooth(hat, (0.168 * math.sin(r), -0.03, 0.154 * math.cos(r)), 0.036, 0.0105)
    # Pale belly under the snout.
    hat.sphere(0.1, (0, 0.025, 0.11), WHITE, 'gloss', squash=(1.25, 0.32, 0.8), segs=16, rings=8)
    for s in (-1, 1):
        # Fierce slanted eyes with a cyan glint, under brow ridges angled to the snout.
        hat.sphere(0.034, (s * 0.118, 0.068, 0.142), BLACK, 'gloss', squash=(1, 0.42, 0.55), rot=(0, s * 40, s * 16), segs=14, rings=8)
        hat.sphere(0.008, (s * 0.124, 0.074, 0.156), CYAN, 'glow', segs=8, rings=6)
        hat.box((0.08, 0.018, 0.034), (s * 0.104, 0.098, 0.15), COBALT_D, 'gloss', rot=(0, s * 40, s * 20))
        # Three gill slits behind each eye.
        for k in range(3):
            hat.box((0.008, 0.055, 0.012), (s * 0.149, 0.05, -0.02 - 0.026 * k), COBALT_D, rot=(0, s * -20, 0))
    # Tall dorsal fin, swept back, with a cyan leading edge.
    fin = [(0, 0.12, -0.02, 0.017, 0.125), (0, 0.19, -0.05, 0.014, 0.095), (0, 0.26, -0.085, 0.011, 0.062),
           (0, 0.32, -0.115, 0.007, 0.03), (0, 0.345, -0.128, 0.003, 0.008)]
    loft(hat, fin, COBALT_D, 'gloss', 12)
    pipe(hat, [(0, y, z + d - 0.002) for _x, y, z, _w, d in fin[1:]], 0.0055, CYAN, 'glow')
    hat = hat.done()
    for i in range(6):
        ox, oz = hat_joint(i)
        s = 1 if ox > 0 else -1
        p = Part(K, f'hat_t{i}', hat, (0.145 * ox, -0.01, 0.145 * oz))
        k = i % 3
        if k == 0:
            # Pectoral side fins: broad blades swept out, down and back.
            pts = [(0, 0.02, 0), (s * 0.07, -0.01, -0.02), (s * 0.14, -0.05, -0.06), (s * 0.19, -0.085, -0.1), (s * 0.215, -0.1, -0.125)]
            fr = sweep(p, pts, [(0.045, 0.016), (0.06, 0.014), (0.05, 0.011), (0.03, 0.008), (0.006, 0.004)], COBALT, 'gloss')
            sweep(p, [f[0] + f[2] * (-0.6 * w) + Vector((0, 0.008, 0)) for f, w in zip(fr[1:], (0.06, 0.05, 0.03))],
                  [(0.006, 0.004)] * 3, CYAN, 'glow')
        elif k == 1:
            # Gill flaps beside the head, with dark slits.
            pts = [(0, 0.01, 0), (s * 0.03, -0.05, -0.02), (s * 0.04, -0.11, -0.035), (s * 0.035, -0.14, -0.04)]
            sweep(p, pts, [(0.035, 0.012), (0.045, 0.012), (0.035, 0.01), (0.008, 0.005)], COBALT_D, 'gloss', up=(s, 0, 0))
            for j in range(2):
                p.box((0.012, 0.05, 0.006), (s * (0.03 + 0.008 * j), -0.07, -0.0 - 0.025 * j), CYAN, 'glow', rot=(0, 0, s * 12))
        else:
            # Two halves of a forked tail fin down the back of the hood.
            pts = [(0, 0.01, 0), (s * -0.01, -0.08, -0.04), (s * 0.04, -0.16, -0.1), (s * 0.11, -0.2, -0.14)]
            sweep(p, pts, [(0.035, 0.014), (0.04, 0.014), (0.032, 0.011), (0.006, 0.005)], COBALT, 'gloss', up=(0, 0, 1))
        p.done()


# -- PEARL ---------------------------------------------------------------------------------------
PEARL_HOOD = [
    (0, -0.012, 0, 0.176, 0.15),
    (0, 0.015, 0, 0.186, 0.16),
    (0, 0.05, 0, 0.172, 0.15),
    (0, 0.1, -0.005, 0.138, 0.122),
    (0, 0.14, -0.008, 0.09, 0.084),
    (0, 0.163, -0.008, 0.03, 0.03),
]


def on_hood(secs, y, deg, lift=0.0):
    """A point on a lofted hood's surface at height y and angle deg (0 = straight forward)."""
    for lo, hi in zip(secs, secs[1:]):
        if lo[1] <= y <= hi[1]:
            t = (y - lo[1]) / (hi[1] - lo[1])
            z0, w, d = (lo[i] + t * (hi[i] - lo[i]) for i in (2, 3, 4))
            r = math.radians(deg)
            return ((w + lift) * math.sin(r), y, z0 + (d + lift) * math.cos(r))
    raise ValueError(y)


def pearl_head(chest):
    head = head_base(chest, 'cute')
    hat = Part(K, 'hat', head, (0, 0.255, -0.005))
    # Axolotl hood: a broad, flat pink dome with a white brim band.
    loft(hat, PEARL_HOOD, PINK, 'gloss', 24)
    loft(hat, [(0, -0.018, 0, 0.17, 0.146), (0, -0.002, 0, 0.183, 0.158), (0, 0.016, 0, 0.175, 0.15)], WHITE, 'gloss', 24)
    # The axolotl's own little face: wide-set bead eyes and a long, gentle smile.
    for s in (-1, 1):
        e = on_hood(PEARL_HOOD, 0.062, s * 52)
        hat.sphere(0.024, e, H('1a0f18'), 'gloss', squash=(1, 1, 0.8), segs=12, rings=8)
        hat.sphere(0.007, (e[0] - s * 0.004, e[1] + 0.008, e[2] + 0.017), WHITE, 'glow', segs=8, rings=6)
    smile = [on_hood(PEARL_HOOD, 0.034 + 0.012 * (a / 30) ** 2, a, 0.003) for a in range(-30, 31, 10)]
    pipe(hat, smile, 0.0045, ROSE_D)
    # Rose spots over the crown.
    for y, a in [(0.11, 20), (0.12, -35), (0.09, 65), (0.085, -70), (0.13, 110), (0.1, -130), (0.075, 160), (0.145, -5)]:
        hat.sphere(0.017, on_hood(PEARL_HOOD, y, a, -0.004), ROSE, squash=(1, 0.55, 1), segs=10, rings=6)
    # A low frilled crest running back over the top.
    loft(hat, [(0, 0.12, -0.04, 0.008, 0.07), (0, 0.17, -0.06, 0.006, 0.05), (0, 0.19, -0.075, 0.003, 0.02)], ROSE, 'gloss', 10)
    hat = hat.done()
    # Six coral gills, three per side, fanned out wide: flat stalks with forked branches and nubs.
    ends = [(0.12, 0.175, 0.01), (0.2, 0.085, -0.05), (0.18, 0.005, -0.1)]
    for i in range(6):
        ox, oz = hat_joint(i)
        s = 1 if ox > 0 else -1
        p = Part(K, f'hat_t{i}', hat, (0.145 * ox, -0.01, 0.145 * oz))
        k = i % 3
        ex, ey, ez = ends[k]
        end = (s * ex, ey, ez)
        ctrl = (s * ex * 0.55, ey * 0.55 + 0.035, ez * 0.4)
        up = (0, 0, 1) if k == 0 else (0, 1, 0)
        pts = bezier((0, 0, 0), ctrl, end, 6)
        widths = [0.036, 0.04, 0.037, 0.032, 0.025, 0.016]
        fr = sweep(p, pts, [(w, 0.02) for w in widths], CORAL, 'gloss', up=up)
        # Forked side branches, alternating sides of the stalk.
        for j, (fi, side) in enumerate(((2, 1), (3, -1), (4, 1))):
            pt, t, a, _b = fr[fi]
            d = (t + a * side * 0.95).normalized()
            base = pt + a * side * widths[fi] * 0.6
            br = [base, base + d * 0.04, base + d * 0.075 + t * 0.015]
            bfr = sweep(p, br, [(0.016, 0.012), (0.013, 0.01), (0.007, 0.007)], CORAL_L, 'gloss', up=up, n=8)
            p.sphere(0.014, bfr[-1][0], CORAL_L, 'glow', segs=8, rings=6)
            p.sphere(0.0075, bfr[1][0] - a * side * 0.012, CORAL_L, segs=8, rings=6)
        # Feathery nubs along both edges of the stalk, and a bright tip.
        for fi in range(1, 6):
            pt, t, a, _b = fr[fi]
            for side in (-1, 1):
                p.sphere(0.012, pt + a * side * (widths[fi] + 0.004), CORAL_L, segs=8, rings=6)
        p.sphere(0.022, fr[-1][0] + fr[-1][1] * 0.008, CORAL_L, 'glow', segs=10, rings=8)
        p.done()


# -- build ---------------------------------------------------------------------------------------
HEADS = {'reef': reef_head, 'pearl': pearl_head}


def build(name):
    use_palette(name)
    kit.new_scene()
    root = kit.root(K)
    hips, ch = hero.body(root)
    HEADS[name](ch)
    hands = hero.limbs(hips, ch)
    hero.guns(hands['R'])
    return root


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', choices=sorted(HEADS))
    ap.add_argument('--out', default=str(REPO / 'public/assets/models'))
    a = ap.parse_args(argv)
    for name in [a.only] if a.only else sorted(HEADS):
        path = Path(a.out) / f'{name}.glb'
        kit.export_glb(build(name), path)
        print('EXPORTED', path)
