"""Clam-shell tracked carrier for the Brood foe.

Shapes use game axes (x across, y up, z forward). Part joints and their parent
hierarchy are copied from the original cast rig; all detail stays in mesh space.
"""
import argparse
import math
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = "brood"
SHELL = H("c99a2e")
SHELL_D = H("a97822")
PEARL = H("efe2cf")
PEARL_RIB = H("d5c4aa")
RUBBER = H("1f2023")
RUBBER_HI = H("303238")
METAL = H("3b3f47")
DARK = H("26282d")
CORAL = H("ff4a3d")
FROST = H("dfeef5")
X90 = (90, 0, 0)


def tracks(part: Part, side: int) -> None:
    """A chunky rubber loop with exposed rollers and closely spaced cleats."""
    part.box((0.32, 0.37, 1.15), (0, -0.185, 0), RUBBER)
    for z in (-0.575, 0.575):
        part.cyl(0.185, 0.32, (0, -0.185, z), RUBBER, segs=14, rot=(0, 0, 90))

    # Gunmetal road wheels sit just proud of the outer rubber face.
    for z in (-0.49, -0.25, 0, 0.25, 0.49):
        part.cyl(0.132, 0.027, (side * 0.158, -0.185, z), METAL, "metal", segs=12, rot=(0, 0, 90))
        part.cyl(0.061, 0.032, (side * 0.174, -0.185, z), DARK, "metal", segs=10, rot=(0, 0, 90))
        part.sphere(0.018, (side * 0.194, -0.185, z), RUBBER_HI, segs=8, rings=6)

    # Tread bars across the top and ground-contact run; these remain legible from above.
    tread_z = [round(-0.70 + i * 0.14, 3) for i in range(11)]
    for z in tread_z:
        part.box((0.34, 0.038, 0.076), (0, 0.025, z), RUBBER_HI)
        part.box((0.34, 0.034, 0.072), (0, -0.403, z), RUBBER_HI)
        for x in (-side * 0.17, side * 0.17):
            part.box((0.032, 0.064, 0.075), (x, -0.185, z), RUBBER_HI)

    # Short cleats wrap the rounded noses at both ends of the loop.
    for z in (-0.73, 0.73):
        for y in (-0.31, -0.185, -0.06):
            part.box((0.34, 0.064, 0.045), (0, y, z), RUBBER_HI)


RIBS = 4


def _valve_point(side: int, r: float, t: float, inner: bool = False):
    """Sweep from the narrow rear umbo to the lobed lip, seam to hinge across."""
    angle = math.pi * 0.5 * t
    s, c = math.sin(angle), math.cos(angle)
    wave = math.sin(math.pi * RIBS * t) ** 2
    flute = wave * (1.45 - 0.45 * wave)
    swell = math.sin(math.pi * r)
    # The two halves share a crown. The first rib starts just off the split
    # so that the centreline is another valley when the shell is shut.
    flare = 0.19 + 0.293 * (1 - (1 - r) ** 4.5)
    x = s * (flare + 0.11 * r ** 1.4 * flute)
    z = -0.63 + (0.89 + 0.48 * c) * r
    z += 0.143 * c * r ** 3 * flute
    y = 0.078 + (0.096 + 0.386 * swell ** 0.87 + 0.102 * r - 0.162 * r ** 5) * c
    y += (0.119 * r + 0.032 * swell) * (0.3 + 0.7 * c) * flute
    # A wavy return along the split becomes the upper rim as the valve rises.
    y += 0.044 * c ** 36 * math.sin(3 * math.pi * r) ** 2
    if inner:
        # Turn the lip in on all sides, keeping a continuous, hollow fluted bowl.
        x -= 0.063 * s
        z -= 0.05 * (2 * r - 1)
        y -= 0.067 * c
    return (side * (x - 0.5), y, z)


def shell_door(part: Part, side: int) -> None:
    """One fan-shaped valve, with a rolled gold rim and pearl lining."""
    steps, across = 16, RIBS * 8

    def tint(rgb, code="gloss"):
        return (*map(kit.srgb_to_linear, rgb), kit.CODES[code])

    def quad(verts, colors, smooth=True):
        if side < 0:
            verts, colors = verts[::-1], colors[::-1]
        face = part.bm.faces.new(verts)
        face.smooth = smooth
        for loop, color in zip(face.loops, colors):
            loop[part.col] = color

    # Raise the snow directly out of the rib grid. Vary the start and end of
    # each column so that the patches break into short drips at the edges.
    frost = {}
    patches = ((0, 10), (2, 8), (3, 11)) if side > 0 else ((0, 9), (1, 11), (3, 8))
    for rib, start in patches:
        for column, drip in enumerate((-0.42, 0.38, -0.13, 0.21, -0.14, 0.48, -0.57)):
            for row in range(4):
                i, j = start + row, rib * 8 + 1 + column
                u, v = row / 3, (column - 3) / 3
                r = (i + drip * u + (0.5 * v * v - 0.15) * (1 - u)) / steps
                t = (j + v * (0.7 * math.sin(math.pi * u) - 0.58)) / across
                depth = 0.021 * (1 - v * v) * math.sin(math.pi * u)
                x, y, z = _valve_point(side, r, t)
                frost[i, j] = (x + side * depth * t, y + depth, z + depth * r)

    def point(i, j, inner):
        if not inner and (i, j) in frost:
            return frost[i, j]
        return _valve_point(side, rows[i], j / across, inner)

    # Close-set rows give the gold return on the inside a narrow reveal.
    rows = [i / steps for i in range(steps + 1)]
    rows[1], rows[-2] = 0.024, 0.982
    snow = tint(FROST, "matte")
    gold = tint(H("e7a735"))

    def skin(inner, palette):
        grid = [[part.bm.verts.new(point(i, j, inner)) for j in range(across + 1)]
                for i in range(steps + 1)]
        for i in range(steps):
            for j in range(across):
                a, b = palette[j % 8], palette[(j + 1) % 8]
                verts = (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])
                colors = (a, a, b, b)
                if inner:
                    if i in (0, steps - 1) or j in (0, across - 1):
                        colors = (gold,) * 4
                    verts, colors = verts[::-1], colors[::-1]
                elif (i, j) in frost and (i + 1, j + 1) in frost:
                    colors = (snow,) * 4
                quad(verts, colors)
        return grid

    def flute_colors(groove, shadow, base, crest):
        return [tint(rgb) for rgb in (groove, shadow, base, base, crest, base, base, shadow)]

    outer = skin(False, flute_colors(H("744319"), SHELL_D, H("c99331"), H("efb84c")))
    inner = skin(True, flute_colors(H("aa816a"), PEARL_RIB, PEARL, H("fff5de")))

    # Wind the perimeter opposite the outside faces. Colour only these loops
    # so that the gold lip leaves the adjacent ivory and ochre intact.
    edge = ([(i, 0) for i in range(steps)] +
            [(steps, j) for j in range(across)] +
            [(i, across) for i in range(steps, 0, -1)] +
            [(0, j) for j in range(across, 0, -1)])
    for (i, j), (k, m) in zip(edge, edge[1:] + edge[:1]):
        quad((outer[k][m], outer[i][j], inner[i][j], inner[k][m]),
             (tint(H("f7bd4b")),) * 2 + (tint(H("bd7923")),) * 2, smooth=False)

    # Two gold knuckles engage the ends of the hull's existing hinge pin.
    # Leave the middle clear for the fixed bracket and bore out the pin radius.
    for centre in (-0.149, 0.149):
        rings = []
        for radius, dz in ((0.057, -0.038), (0.086, -0.038), (0.095, -0.03),
                           (0.095, 0.03), (0.086, 0.038), (0.057, 0.038)):
            ring = []
            for j in range(16):
                a = math.tau * j / 16
                ring.append(part.bm.verts.new((side * radius * math.cos(a),
                                               radius * math.sin(a), centre + dz)))
            rings.append(ring)
        for a, b in zip(rings, rings[1:] + rings[:1]):
            color = tint(SHELL if a is rings[2] else SHELL_D)
            for j in range(16):
                quad((a[j - 1], a[j], b[j], b[j - 1]), (color,) * 4, smooth=False)

    # Retain the three coral release lights on the lining.
    for r in (0.32, 0.54, 0.76):
        x, y, z = _valve_point(side, r, 0.375, inner=True)
        part.sphere(0.025, (x, y - 0.01, z), CORAL, "glow", segs=10, rings=6)


def build():
    kit.new_scene()
    root = kit.root(K)

    # Original node translation: (0, 0.44999998807907104, 0).
    hull = Part(K, "hull", root, (0, 0.44999998807907104, 0))

    # Low central chassis, raised top deck and armored nose.
    hull.box((1.22, 0.43, 1.57), (0, -0.105, -0.005), SHELL, "gloss")
    hull.box((0.94, 0.13, 1.34), (0, 0.16, -0.015), SHELL, "gloss")
    hull.box((0.98, 0.22, 0.23), (0, -0.02, 0.70), SHELL, "gloss")
    hull.box((1.04, 0.20, 0.14), (0, -0.01, -0.86), SHELL, "gloss")
    hull.box((0.86, 0.12, 1.30), (0, -0.32, -0.01), DARK, "metal")

    # Gold fenders bridge the hull to each track; the top paint stays exposed.
    for side in (-1, 1):
        hull.box((0.22, 0.18, 1.34), (side * 0.55, 0.13, -0.01), SHELL, "gloss")
        hull.box((0.12, 0.035, 0.72), (side * 0.55, 0.241, -0.015), SHELL_D, "gloss")
        hull.sphere(0.055, (side * 0.43, 0.241, 0.32), CORAL, "glow", squash=(1.1, 0.26, 1.0), segs=10, rings=6)

    # Small cold-weather flecks are confined to upward-facing armor.
    hull.box((0.14, 0.012, 0.075), (-0.29, 0.229, 0.18), FROST)
    hull.box((0.10, 0.012, 0.06), (0.30, 0.229, -0.32), FROST)

    # Door hinges match their fixed joints and sit across the rear half of the deck.
    for side in (-1, 1):
        hull.cyl(0.055, 0.38, (side * 0.50, 0.40, -0.15), METAL, "metal", segs=12, rot=X90)
        hull.box((0.15, 0.12, 0.20), (side * 0.50, 0.34, -0.15), DARK, "metal")

    # Central flak emitter is centred on the game's projectile origin (x=0, z=0).
    hull.cyl(0.10, 0.14, (0, 0.78, 0), DARK, "metal", segs=14)
    hull.cyl(0.074, 0.035, (0, 0.82, 0), METAL, "metal", segs=14)
    hull.sphere(0.052, (0, 0.85, 0), CORAL, "glow", squash=(1, 0.72, 1), segs=12, rings=8)
    hull = hull.done()

    # Original door joints: x +/-0.5, y 0.40000003576278687, z -0.15000000596046448.
    door_l = Part(K, "door_L", hull, (0.5, 0.40000003576278687, -0.15000000596046448))
    shell_door(door_l, 1)
    door_l.done()
    door_r = Part(K, "door_R", hull, (-0.5, 0.40000003576278687, -0.15000000596046448))
    shell_door(door_r, -1)
    door_r.done()

    # Original head joint: (0, 0.25, 0.75). Two coral sensor eyes face +Z.
    head = Part(K, "head", hull, (0, 0.25, 0.75))
    head.box((0.34, 0.25, 0.18), (0, -0.105, -0.005), SHELL, "gloss")
    head.sphere(0.145, (0, -0.105, 0.025), METAL, "metal", squash=(1.0, 0.78, 0.84), segs=14, rings=9)
    head.box((0.28, 0.045, 0.12), (0, 0.006, 0.015), DARK, "metal")
    for side in (-1, 1):
        head.cyl(0.049, 0.035, (side * 0.073, -0.105, 0.142), DARK, "metal", segs=12, rot=X90)
        head.sphere(0.036, (side * 0.073, -0.105, 0.165), CORAL, "glow", squash=(1.0, 1.0, 0.48), segs=12, rings=8)
    head.box((0.12, 0.012, 0.065), (0, 0.036, 0.005), FROST)
    head.done()

    # Original track joints: x +/-0.6000000238418579, y -0.030000001192092896, z 0.
    track_l = Part(K, "track_L", hull, (0.6000000238418579, -0.030000001192092896, 0))
    tracks(track_l, 1)
    track_l.done()
    track_r = Part(K, "track_R", hull, (-0.6000000238418579, -0.030000001192092896, 0))
    tracks(track_r, -1)
    track_r.done()
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/brood.glb"))
    args = ap.parse_args(argv)
    kit.export_glb(build(), Path(args.out))
    print("EXPORTED", args.out)
