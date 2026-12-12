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


def _dome_point(side: int, u: float, v: float, y_offset: float = 0.0):
    """Point on a quarter-ellipsoid valve, with a softly scalloped fore/aft rim."""
    ripple = 1.0 + 0.055 * math.sin(6 * math.pi * u)
    x = -side * 0.5 * u
    z = 0.62 * ripple * v
    crown = math.sqrt(max(0.0, (1.0 - u * u) * (1.0 - v * v)))
    y = 0.015 + 0.584 * crown + y_offset
    return (x, y, z)


def _dome_skin(part: Part, side: int, y_offset: float, color, code: str, underside: bool = False):
    """Create a smooth rectangular parameter grid from centre seam to hinge edge."""
    nu, nv = 16, 28
    grid = []
    for i in range(nu + 1):
        u = i / nu
        grid.append([
            part.bm.verts.new(_dome_point(side, u, -1.0 + 2.0 * j / nv, y_offset))
            for j in range(nv + 1)
        ])
    positive_y = (side > 0) != underside
    for i in range(nu):
        for j in range(nv):
            face = (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])
            part.bm.faces.new(face if positive_y else tuple(reversed(face)))
    vertices = [v for row in grid for v in row]
    part._finish(vertices, (0, 0, 0), color, code, (0, 0, 0), True)
    return grid


def _dome_rib(part: Part, side: int, fan: float, inner: bool = False) -> None:
    """Raised tapered rib fanning from the hinge midpoint to the centre seam."""
    segments = 14
    rows = []
    for i in range(segments + 1):
        u = 0.025 + 0.95 * i / segments
        v = fan * (1.0 - u)
        half_width = 0.028 * (1.0 - u) + 0.006
        # Sit the inner flutes proud of the ivory skin so they remain legible when opened.
        offset = -0.083 if inner else 0.013
        rows.append([
            part.bm.verts.new(_dome_point(side, u, max(-0.985, min(0.985, v + edge)), offset))
            for edge in (-half_width, half_width)
        ])
    positive_y = (side > 0) != inner
    for i in range(segments):
        face = (rows[i][0], rows[i + 1][0], rows[i + 1][1], rows[i][1])
        part.bm.faces.new(face if positive_y else tuple(reversed(face)))
    verts = [v for row in rows for v in row]
    part._finish(verts, (0, 0, 0), PEARL_RIB if inner else SHELL_D,
                 "matte" if inner else "gloss", (0, 0, 0), True)


def _dome_rim(part: Part, side: int, outer, inner) -> None:
    """Close the scalloped perimeter and leave a clean seam between the two valves."""
    nu, nv = len(outer) - 1, len(outer[0]) - 1
    faces = []
    # Hinge edge and the two scalloped fore/aft edges.
    for j in range(nv):
        faces.append((outer[nu][j], outer[nu][j + 1], inner[nu][j + 1], inner[nu][j]))
    for i in range(nu):
        for j in (0, nv):
            faces.append((outer[i][j], outer[i + 1][j], inner[i + 1][j], inner[i][j]))
    # A thin gold seam follows the centreline where the pair closes together.
    for j in range(nv):
        faces.append((outer[0][j], inner[0][j], inner[0][j + 1], outer[0][j + 1]))
    verts = {v for face in faces for v in face}
    for face in faces:
        part.bm.faces.new(face)
    part._finish(list(verts), (0, 0, 0), SHELL_D, "gloss", (0, 0, 0), True)


def shell_door(part: Part, side: int) -> None:
    """One shallow clam valve: domed gold outside and fluted ivory underside."""
    inner = _dome_skin(part, side, -0.055, PEARL, "gloss", underside=True)
    outer = _dome_skin(part, side, 0.0, SHELL, "gloss")
    _dome_rim(part, side, outer, inner)

    # Gold radial ribs catch light from above; cream flutes read when the valve swings out.
    for fan in (-0.90, -0.68, -0.45, -0.22, 0.0, 0.22, 0.45, 0.68, 0.90):
        _dome_rib(part, side, fan, inner=False)
    for fan in (-0.90, -0.68, -0.45, -0.22, 0.0, 0.22, 0.45, 0.68, 0.90):
        _dome_rib(part, side, fan, inner=True)

    # Small frost patches sit on the upper outside slopes, near the scalloped edges.
    for u, v, radius in ((0.66, -0.82, 0.060), (0.73, 0.78, 0.050)):
        x, y, z = _dome_point(side, u, v, 0.010)
        part.sphere(radius, (x, y, z), FROST, "matte",
                    squash=(1.35, 0.18, 0.90), segs=10, rings=6)

    # Coral release dots are inset on the cream cavity face and appear when the valves open.
    for u, v in ((0.26, -0.54), (0.34, 0.0), (0.26, 0.54)):
        x, y, z = _dome_point(side, u, v, -0.078)
        part.sphere(0.025, (x, y, z), CORAL, "glow", segs=10, rings=6)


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
