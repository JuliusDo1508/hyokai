"""KAI, a young male diver in a navy suit and orange squid hat.

Shapes use game axes: x across, y up, z forward. Part origins are the fixed
animation joints; change local shapes without changing these translations.
"""
import argparse
import math
import sys

import bmesh
from pathlib import Path
from mathutils import Vector
REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H
K = 'hero'
NAVY, NAVY2 = (H('212a3d'), H('2f3b57'))
ORANGE = H('ff7a1a')
TEAL = H('4df2e6')
SKIN, EYE, MOUTH = (H('eeb995'), H('302027'), H('895a48'))
WHITE, BLACK = (H('fffaf1'), H('141012'))
BOOT, METAL, METAL_D = (H('1b1e26'), H('727985'), H('353a46'))
HAIR = H('251b19')
X90 = (90, 0, 0)

def loft(part, sections, colour, code='matte', n=12):
    # Join elliptical rings into a suit, head, or tentacle surface.
    circle = [
        (math.cos(i * math.tau / n), math.sin(i * math.tau / n))
        for i in range(n)
    ]
    rings = []
    vertices = []
    for x, y, z, width, depth in sections:
        ring = [
            part.bm.verts.new((x + a * width, y, z + b * depth))
            for a, b in circle
        ]
        rings.append(ring)
        vertices += ring
    faces = [part.bm.faces.new(list(reversed(rings[0])))]
    for lower, upper in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            faces.append(part.bm.faces.new((lower[i], lower[j], upper[j], upper[i])))
    faces.append(part.bm.faces.new(rings[-1]))
    # The ring order above winds inward for a y-up loft; without this the hat, chest and hips render
    # inside out in game (back-face culled), so the squid hat looked black from the top-down camera.
    bmesh.ops.recalc_face_normals(part.bm, faces=faces)
    part._finish(vertices, (0, 0, 0), colour, code, (0, 0, 0), True)
    return part

def beam(p, a, b, w, d, c, code='matte'):
    # A rectangular strap or bar between two local points.
    v = Vector(b) - Vector(a)
    p.box(
        (w, v.length, d),
        (Vector(a) + Vector(b)) / 2,
        c,
        code,
        rot=tuple((math.degrees(t) for t in v.to_track_quat('Y', 'Z').to_euler())),
    )

def pipe(p, pts, r, c, code='matte'):
    # Short cylinders follow a seam or a breathing hose.
    for a, b in zip(pts, pts[1:]):
        v = Vector(b) - Vector(a)
        p.cyl(
            r,
            v.length + r * 0.4,
            (Vector(a) + Vector(b)) / 2,
            c,
            code,
            rot=tuple((math.degrees(t) for t in v.to_track_quat('Y', 'Z').to_euler())),
            segs=8,
        )

def buckle(p, x, y, z, w=0.036, h=0.039):
    # Silver rim around a dark harness buckle.
    p.box((w, h, 0.012), (x, y, z), METAL, 'metal')
    p.box((w - 0.009, h - 0.01, 0.014), (x, y, z + 0.004), BOOT)

def body(root):
    # Narrow pelvis and a straight belt line.
    hips = Part(K, 'hips', root, (0, 0.93, 0))
    loft(hips, [
        (0, -0.11, 0, 0.132, 0.096),
        (0, -0.02, 0, 0.138, 0.101),
        (0, 0.055, 0, 0.138, 0.096),
    ], NAVY)
    hips.box((0.284, 0.04, 0.21), (0, 0.03, 0), BOOT)
    buckle(hips, 0, 0.03, 0.11, 0.05, 0.044)
    for s in (-1, 1):
        hips.box((0.05, 0.08, 0.045), (s * 0.122, -0.015, 0.1), METAL_D)
        pipe(hips, [(s * 0.08, 0, 0.11), (s * 0.1, -0.07, 0.11), (s * 0.12, -0.11, 0.1)], 0.005, TEAL, 'glow')
    hips = hips.done()
    # Broad, flat chest tapers gently to the waist, with no bust shapes.
    chest = Part(K, 'chest', hips, (0, 0.09, 0))
    loft(chest, [
        (0, -0.04, 0, 0.138, 0.096),
        (0, 0.08, 0, 0.145, 0.1),
        (0, 0.23, 0, 0.183, 0.112),
        (0, 0.32, 0, 0.188, 0.112),
        (0, 0.355, 0, 0.167, 0.101),
        (0, 0.38, 0, 0.105, 0.083),
    ], NAVY)
    # Teal seams sit inside the two black harness straps.
    for s in (-1, 1):
        pipe(chest, [
            (s * 0.065, -0.02, 0.1),
            (s * 0.066, 0.08, 0.106),
            (s * 0.095, 0.19, 0.114),
            (s * 0.104, 0.3, 0.108),
        ], 0.007, TEAL, 'glow')
        beam(chest, (s * 0.109, -0.02, 0.11), (s * 0.145, 0.31, 0.115), 0.034, 0.022, BOOT)
        beam(chest, (s * 0.145, 0.31, 0.115), (s * 0.14, 0.365, -0.02), 0.036, 0.022, BOOT)
        buckle(chest, s * 0.139, 0.26, 0.135)
        # Twin metal air tanks and their top valves, on the chest's back.
        chest.cyl(0.048, 0.27, (s * 0.057, 0.185, -0.15), METAL, 'metal', segs=12)
        chest.sphere(0.048, (s * 0.057, 0.327, -0.15), METAL, 'metal', squash=(1, 0.65, 1), segs=12, rings=6)
        chest.cyl(0.018, 0.025, (s * 0.057, 0.35, -0.15), METAL_D, 'metal')
    for y in (0.1, 0.28):
        chest.box((0.21, 0.023, 0.02), (0, y, -0.195), BOOT)
    # Raised collar and the round regulator below the face.
    chest.cyl(0.079, 0.07, (0, 0.37, 0), NAVY2, segs=16)
    pipe(
        chest,
        [
            (-0.11, 0.34, 0.08),
            (-0.1, 0.31, 0.12),
            (-0.07, 0.29, 0.145),
            (0, 0.28, 0.155),
            (0.07, 0.29, 0.145),
            (0.1, 0.31, 0.12),
            (0.11, 0.34, 0.08),
        ],
        0.014,
        BOOT,
    )
    chest.cyl(0.045, 0.026, (0, 0.29, 0.16), METAL, 'metal', rot=X90, segs=20)
    chest.cyl(0.028, 0.03, (0, 0.29, 0.18), METAL_D, 'metal', rot=X90, segs=16)
    chest.box((0.024, 0.006, 0.008), (0, 0.326, 0.182), TEAL, 'glow')
    return (hips, chest.done())

def head_and_hat(chest):
    # A stronger neck and an angular young man's jaw below the brim.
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
    # Short hair covers the back of the head, leaving the jaw exposed.
    head.sphere(0.111, (0, 0.197, -0.027), HAIR, 'hair', squash=(1, 0.84, 0.8), segs=16, rings=10)
    for s in (-1, 1):
        # Ears, cropped temples, narrow eyes, and assertive dark brows.
        head.sphere(0.019, (s * 0.102, 0.146, 0.005), SKIN, squash=(0.65, 1.2, 0.8), segs=10, rings=8)
        head.sphere(
            0.021,
            (s * 0.099, 0.208, 0.025),
            HAIR,
            'hair',
            squash=(0.65, 1.65, 1.1),
            segs=10,
            rings=8,
        )
        head.sphere(0.023, (s * 0.043, 0.171, 0.099), WHITE, squash=(1, 0.52, 0.28), segs=12, rings=8)
        head.sphere(0.011, (s * 0.041, 0.17, 0.106), EYE, squash=(0.8, 1, 0.3), segs=10, rings=8)
        head.sphere(0.0035, (s * 0.039, 0.174, 0.11), WHITE, segs=8, rings=6)
        head.box((0.044, 0.009, 0.011), (s * 0.043, 0.192, 0.103), HAIR, 'hair', rot=(0, 0, s * 13))
    # Small nose bridge and a neutral, straight mouth.
    head.sphere(0.013, (0, 0.146, 0.104), SKIN, squash=(0.6, 1.6, 1.25), segs=8, rings=6)
    head.box((0.031, 0.0035, 0.005), (0, 0.108, 0.098), MOUTH)
    # Four short pointed locks peek from beneath the hat, above the eyes.
    for x, y, z, out_x in [
        (-0.068, 0.247, 0.075, -0.084),
        (-0.028, 0.253, 0.091, -0.043),
        (0.018, 0.252, 0.094, 0.031),
        (0.06, 0.243, 0.077, 0.077),
    ]:
        b = (out_x, 0.203, 0.104)
        vs = [head.bm.verts.new(v) for v in [
            (x - 0.022, y, z),
            (x + 0.022, y, z),
            b,
            (x, y, z - 0.015),
        ]]
        for ii in ((0, 1, 2), (0, 3, 1), (0, 2, 3), (1, 3, 2)):
            head.bm.faces.new([vs[i] for i in ii])
        head._finish(vs, (0, 0, 0), HAIR, 'hair', (0, 0, 0), False)
    head = head.done()
    # The orange squid crown keeps the original overall height.
    hat = Part(K, 'hat', head, (0, 0.255, -0.005))
    loft(hat, [
        (0, -0.012, 0, 0.164, 0.14),
        (0, 0.01, 0, 0.174, 0.15),
        (0, 0.04, 0, 0.155, 0.135),
        (0, 0.11, -0.004, 0.13, 0.116),
        (0, 0.19, -0.006, 0.09, 0.085),
        (0, 0.26, -0.006, 0.04, 0.04),
        (0, 0.285, -0.006, 0.004, 0.004),
    ], ORANGE, 'gloss', 24)
    for s in (-1, 1):
        hat.sphere(0.055, (s * 0.09, 0.07, 0.12), WHITE, squash=(1, 1, 0.65), segs=16, rings=10)
        hat.sphere(0.026, (s * 0.095, 0.078, 0.15), BLACK, squash=(1, 1, 0.5), segs=12, rings=8)
        hat.sphere(0.008, (s * 0.09, 0.09, 0.16), WHITE, 'glow', segs=8, rings=6)
        # Broad side fins fold down from the mantle into soft outer tips.
        loft(hat, [
            (s * 0.122, 0.093, -0.006, 0.014, 0.023),
            (s * 0.151, 0.12, -0.006, 0.052, 0.042),
            (s * 0.142, 0.153, -0.006, 0.069, 0.046),
            (s * 0.109, 0.189, -0.006, 0.049, 0.034),
            (s * 0.074, 0.22, -0.006, 0.012, 0.012),
        ], ORANGE, 'gloss', 12)
    hat = hat.done()
    # Six separate tentacles sway from their original brim joints.
    for i, a in enumerate((70, 115, 155, -70, -115, -155)):
        out_x, out_z = (math.sin(math.radians(a)), math.cos(math.radians(a)))
        tentacle = Part(K, f'hat_t{i}', hat, (0.145 * out_x, -0.01, 0.145 * out_z))
        length = (0.28, 0.23, 0.2)[i % 3]
        loft(tentacle, [
            (0, 0.005, 0, 0.03, 0.027),
            (out_x * 0.025, -length * 0.25, out_z * 0.02, 0.037, 0.03),
            (out_x * 0.045, -length * 0.52, out_z * 0.03, 0.034, 0.028),
            (out_x * 0.042, -length * 0.82, out_z * 0.04, 0.028, 0.023),
            (out_x * 0.025, -length * 0.97, out_z * 0.035, 0.018, 0.016),
            (out_x * 0.02, -length, out_z * 0.03, 0.006, 0.007),
        ], ORANGE, 'gloss', 10).done()

def limbs(hips, chest):
    hands = {}
    for side, s in (('L', 1), ('R', -1)):
        # Broad shoulder caps overlap the torso at the fixed shoulder joint.
        upperarm = Part(K, f'upperarm_{side}', chest, (0.168 * s, 0.315, -0.004))
        loft(
            upperarm,
            [
                (0, 0.02, 0, 0.062, 0.061),
                (0, -0.08, 0, 0.065, 0.064),
                (0, -0.19, 0, 0.052, 0.054),
                (0, -0.26, 0, 0.043, 0.044),
            ],
            NAVY,
        )
        upperarm.sphere(0.072, (s * 0.018, 0, 0.006), NAVY2, 'metal', squash=(1.1, 0.8, 1), segs=12, rings=8)
        upperarm.box((0.025, 0.055, 0.1), (s * 0.057, -0.07, 0), BOOT)
        pipe(
            upperarm,
            [
                (s * 0.052, -0.06, 0.05),
                (s * 0.03, -0.15, 0.05),
                (0, -0.23, 0.04),
            ],
            0.006,
            TEAL,
            'glow',
        )
        upperarm = upperarm.done()
        # Forearm, wrist cuff, and glove; grip and hand origins stay fixed.
        forearm = Part(K, f'forearm_{side}', upperarm, (0.02 * s, -0.26, 0))
        loft(
            forearm,
            [
                (0, 0, 0, 0.04, 0.045),
                (0, -0.08, 0, 0.047, 0.05),
                (0, -0.16, 0, 0.038, 0.04),
                (0, -0.21, 0, 0.033, 0.035),
            ],
            NAVY2,
        )
        forearm.cyl(0.042, 0.05, (0, -0.17, 0), BOOT)
        forearm.box((0.025, 0.02, 0.01), (0, -0.17, 0.045), TEAL, 'glow')
        forearm = forearm.done()
        hand = Part(K, f'hand_{side}', forearm, (0.006 * s, -0.217, 0))
        hand.box((0.05, 0.052, 0.06), (0, 0, 0.03), NAVY2)
        hand.box((0.032, 0.02, 0.01), (0, 0, 0.065), TEAL, 'glow')
        for j in range(4):
            hand.box((0.01, 0.032, 0.02), ((j - 1.5) * 0.012, -0.03, 0.04), BOOT)
        hand.box((0.018, 0.035, 0.022), (-s * 0.028, -0.01, 0.025), BOOT)
        hands[side] = hand.done()
        # Straighter thighs keep the hip silhouette narrow.
        thigh = Part(K, f'thigh_{side}', hips, (0.088 * s, -0.06, 0))
        loft(
            thigh,
            [
                (0, 0, 0, 0.063, 0.075),
                (0, -0.08, 0, 0.066, 0.077),
                (0, -0.22, 0, 0.061, 0.07),
                (0, -0.37, 0, 0.055, 0.058),
                (0, -0.395, 0, 0.055, 0.055),
            ],
            NAVY,
        )
        pipe(
            thigh,
            [
                (s * 0.02, -0.02, 0.08),
                (s * 0.035, -0.18, 0.07),
                (s * 0.04, -0.31, 0.06),
                (s * 0.02, -0.37, 0.05),
            ],
            0.006,
            TEAL,
            'glow',
        )
        if side == 'R':
            for yy in (-0.12, -0.27):
                thigh.cyl(0.07, 0.03, (0, yy, 0), BOOT)
                buckle(thigh, s * 0.045, yy, 0.07)
            thigh.box((0.05, 0.19, 0.075), (s * 0.085, -0.19, 0), METAL_D)
            thigh.box((0.055, 0.04, 0.084), (s * 0.085, -0.09, 0), BOOT)
        else:
            thigh.box((0.035, 0.15, 0.09), (s * 0.08, -0.17, 0), NAVY2)
        thigh = thigh.done()
        # Knee guard and lower trouser leg, with a teal shin seam.
        shin = Part(K, f'shin_{side}', thigh, (0, -0.395, 0.004))
        loft(
            shin,
            [
                (0, 0.02, 0, 0.055, 0.06),
                (0, -0.08, 0, 0.058, 0.06),
                (0, -0.22, 0, 0.05, 0.055),
                (0, -0.32, 0, 0.055, 0.052),
                (0, -0.39, 0, 0.045, 0.045),
            ],
            NAVY2,
        )
        shin.sphere(0.057, (0, -0.015, 0.04), NAVY2, 'metal', squash=(0.95, 1.1, 0.45), segs=12, rings=8)
        for xx in (-0.03, 0.03):
            for yy in (-0.045, 0.02):
                shin.sphere(0.004, (xx, yy, 0.063), METAL, 'metal', segs=6, rings=4)
        pipe(shin, [(0, -0.08, 0.05), (s * 0.02, -0.2, 0.05), (s * 0.03, -0.3, 0.05)], 0.006, TEAL, 'glow')
        shin.cyl(0.055, 0.06, (0, -0.35, 0), BOOT)
        shin = shin.done()
        # Chunky boots and their tread keep both soles at floor level.
        foot = Part(K, f'foot_{side}', shin, (0, -0.39, -0.004))
        foot.box((0.126, 0.03, 0.26), (0, -0.07, 0.05), METAL_D)
        foot.box((0.118, 0.05, 0.24), (0, -0.032, 0.05), BOOT)
        foot.box((0.1, 0.07, 0.1), (0, 0.004, -0.008), BOOT)
        foot.box((0.11, 0.018, 0.03), (0, 0.006, 0.065), NAVY2)
        foot.box((0.07, 0.007, 0.01), (0, 0.028, 0.11), TEAL, 'glow')
        for z in (-0.05, -0.005, 0.04, 0.085, 0.13, 0.17):
            foot.box((0.128, 0.012, 0.016), (0, -0.074, z), BOOT)
        foot.done()
    return hands

def muzzle(p, a, b, y, r):
    # Original pointed muzzle geometry, matched to the game's HOLD points.
    v = [p.bm.verts.new(z) for z in [(0, y, b), (-r, y, a), (0, y + r * 0.5, a), (r, y, a), (0, y - r * 0.5, a)]]
    for ii in ((0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 1), (1, 4, 3, 2)):
        p.bm.faces.new([v[i] for i in ii])
    p._finish(v, (0, 0, 0), METAL, 'metal', (0, 0, 0), False)

def grips(p):
    # Original pistol grip inside the right glove.
    p.box((0.038, 0.1, 0.047), (0, -0.02, 0.01), BOOT, rot=(14, 0, 0))
    for s in (-1, 1):
        p.box((0.005, 0.07, 0.028), (s * 0.02, -0.025, 0.01), ORANGE, 'gloss', rot=(14, 0, 0))

def lights(p, y, z, l, x):
    # Paired teal indicators along a weapon's sides.
    for s in (-1, 1):
        p.box((0.008, 0.008, l), (s * x, y, z), TEAL, 'glow')

def guns(hand):
    # Keep all four original gun meshes at their original hand origin.
    # Hornet: compact sidearm.
    p = Part(K, 'hornet', hand, (0, 0, 0))
    grips(p)
    p.box((0.06, 0.05, 0.14), (0, 0.0757, 0.07), NAVY2)
    p.box((0.065, 0.03, 0.1), (0, 0.08, 0.08), METAL, 'metal')
    p.cyl(0.018, 0.07, (0, 0.0757, 0.2), METAL_D, 'metal', rot=X90)
    muzzle(p, 0.23, 0.2718, 0.0757, 0.023)
    lights(p, 0.08, 0.09, 0.06, 0.033)
    p.cyl(0.022, 0.06, (0, 0.012, 0.12), TEAL, 'glow', rot=X90)
    p.box((0.06, 0.02, 0.03), (0.03, -0.003, -0.005), METAL_D)
    p.box((0.027, 0.06, 0.035), (0.06, -0.035, -0.005), BOOT)
    p.done()
    # Kestrel: stock, drum, and long barrel.
    p = Part(K, 'kestrel', hand, (0, 0, 0))
    grips(p)
    p.box((0.075, 0.085, 0.26), (0, 0.08, 0.12), NAVY2)
    p.box((0.08, 0.05, 0.11), (0, 0.09, 0.11), METAL_D, 'metal')
    for y in (0.055, 0.11):
        beam(p, (0, y, -0.01), (0, y, -0.17), 0.016, 0.016, METAL, 'metal')
    p.box((0.05, 0.12, 0.025), (0, 0.06, -0.175), BOOT)
    p.cyl(0.06, 0.06, (0, -0.015, 0.13), METAL_D, 'metal', rot=(0, 90, 0), segs=16)
    p.cyl(0.03, 0.13, (0, 0.0925, 0.31), NAVY2, rot=X90)
    lights(p, 0.1, 0.31, 0.08, 0.034)
    p.cyl(0.015, 0.14, (0, 0.0925, 0.44), METAL_D, 'metal', rot=X90)
    for z in (0.39, 0.46, 0.49):
        p.cyl(0.022, 0.014, (0, 0.0925, z), METAL, 'metal', rot=X90)
    muzzle(p, 0.5, 0.5687, 0.0925, 0.008)
    for s in (-1, 1):
        for z in (0.08, 0.12, 0.16):
            p.box((0.005, 0.034, 0.01), (s * 0.041, 0.09, z), TEAL, 'glow')
    p.box((0.04, 0.02, 0.03), (0.028, -0.005, 0.1645), METAL_D)
    p.box((0.03, 0.09, 0.04), (0.0438, -0.0535, 0.1645), BOOT)
    p.done()
    # Breaker: twin barrels and orange pump.
    p = Part(K, 'breaker', hand, (0, 0, 0))
    grips(p)
    p.box((0.09, 0.09, 0.22), (0, 0.08, 0.08), NAVY2)
    p.box((0.09, 0.045, 0.13), (0, 0.09, 0.09), METAL, 'metal')
    p.box((0.05, 0.12, 0.1), (0, 0.05, -0.15), NAVY2)
    p.box((0.06, 0.13, 0.02), (0, 0.05, -0.2), ORANGE, 'gloss')
    for y in (0.1, 0.04):
        p.cyl(0.027, 0.37, (0, y, 0.375), METAL_D, 'metal', rot=X90, segs=16)
        p.cyl(0.03, 0.02, (0, y, 0.55), METAL, 'metal', rot=X90, segs=16)
    for z in (0.22, 0.26, 0.3, 0.34, 0.38):
        p.box((0.08, 0.11, 0.015), (0, 0.08, z), METAL, 'metal')
    lights(p, 0.11, 0.46, 0.06, 0.03)
    p.box((0.105, 0.04, 0.15), (0.02, 0.005, 0.28), ORANGE, 'gloss')
    p.box((0.035, 0.06, 0.1), (0.065, 0.03, 0.26), METAL_D, 'metal')
    p.box((0.038, 0.034, 0.095), (0.0816, 0.056, 0.266), ORANGE, 'gloss')
    p.done()
    # Lance: glowing rail enclosed by three collars.
    p = Part(K, 'lance', hand, (0, 0, 0))
    grips(p)
    p.box((0.08, 0.09, 0.2), (0, 0.08, 0.06), NAVY2)
    for y in (0.04, 0.12):
        beam(p, (0, y, -0.02), (0, y, -0.18), 0.016, 0.016, METAL, 'metal')
    p.box((0.055, 0.14, 0.025), (0, 0.05, -0.2), NAVY2)
    p.box((0.06, 0.14, 0.012), (0, 0.05, -0.21), ORANGE, 'gloss')
    p.cyl(0.023, 0.43, (0, 0.0864, 0.37), METAL, 'metal', rot=X90)
    p.cyl(0.014, 0.43, (0, 0.0864, 0.37), TEAL, 'glow', rot=X90)
    for z in (0.29, 0.42, 0.55):
        p.cyl(0.045, 0.035, (0, 0.0864, z), BOOT, rot=X90, segs=16)
        for dz in (-0.012, 0, 0.012):
            p.cyl(0.042, 0.006, (0, 0.0864, z + dz), ORANGE, 'metal', rot=X90, segs=16)
    lights(p, 0.09, 0.06, 0.06, 0.04)
    p.cyl(0.03, 0.02, (0, 0.0864, 0.6), METAL_D, 'metal', rot=X90)
    muzzle(p, 0.63, 0.6772, 0.0864, 0.036)
    p.box((0.043, 0.075, 0.065), (0, 0.0064, 0.1812), BOOT)
    p.done()

def build():
    kit.new_scene()
    root = kit.root(K)
    hips, ch = body(root)
    head_and_hat(ch)
    hands = limbs(hips, ch)
    guns(hands['R'])
    return root
if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=str(REPO / 'public/assets/models/hero.glb'))
    a = ap.parse_args(argv)
    kit.export_glb(build(), Path(a.out))
    print('EXPORTED', a.out)
