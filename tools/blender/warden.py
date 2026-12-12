"""Warden: hazard-yellow security android in an armoured diving suit, black rubber and brass.

Run: python -m tools.blender.run tools/blender/warden.py --out public/assets/models/warden.glb
Zone variants (same rig and silhouette, own colours and a few small add-ons baked into existing
parts): add --variant transit|servers|hydro|labs|core and --out public/assets/models/warden@<zone>.glb
The original translation-only rig is retained exactly; all detail is baked into meshes.
The rifle is carried by hand_R, as in the original (game posing supplies the firing grip).
"""
import argparse
import math
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = "warden"
# Shared enemy cues, the same in every variant: gunmetal joints and coral-red eyes and lamps.
METAL, JOINT = H("3b3f47"), H("26282d")
CORAL = H("ff4a3d")

# One palette per look. Roles: shell = helmet, chest, forearms; accent = shoulders, upper-arm plates,
# hip panel; tank = back tank; leg = thigh and shin shells; knee = knee pads; boot = boot uppers;
# gun = rifle body plate; rubber = suit; trim = fittings; scuff = enamel chips; frost = rime patches.
BASE = {  # hazard yellow suit, black rubber, brass fittings
    "shell": H("e3b324"), "accent": H("e3b324"), "tank": H("e3b324"), "leg": H("e3b324"),
    "knee": H("2a2a2e"), "boot": H("2a2a2e"), "gun": H("e3b324"), "rubber": H("2a2a2e"),
    "trim": H("b08a3e"), "scuff": H("9c7a1c"), "frost": H("dfeef5"),
}
PALETTES = {
    "base": BASE,
    # Rail crew: safety lime body and shoulders, dark grey legs and tank, silver reflective stripes.
    "transit": {**BASE, "shell": H("b5d334"), "accent": H("b5d334"), "tank": H("4a4d54"),
                "leg": H("4a4d54"), "knee": H("b5d334"), "gun": H("b5d334"), "scuff": H("86a024"),
                "frost": H("b5d334")},  # no rime here: the patches read as lime
    # Shrine guard: white lacquer body, vermilion shoulders, hip panel, tank, knees and boots.
    "servers": {**BASE, "shell": H("efe9dd"), "accent": H("d23b2a"), "tank": H("d23b2a"),
                "leg": H("efe9dd"), "knee": H("d23b2a"), "boot": H("d23b2a"), "gun": H("d23b2a"),
                "scuff": H("d4cab8"), "frost": H("efe9dd")},
    # Overgrown: moss green enamel, tarnished old brass, darker moss where the paint has gone.
    "hydro": {**BASE, "shell": H("5f7d3a"), "accent": H("5f7d3a"), "tank": H("4e6731"),
              "leg": H("5f7d3a"), "knee": H("8c7440"), "boot": H("4e6731"), "gun": H("5f7d3a"),
              "trim": H("8c7440"), "scuff": H("435a29"), "frost": H("7d9a48")},  # rime becomes moss tufts
    # Hazmat: clinical white, magenta tank, steel fittings instead of brass.
    "labs": {**BASE, "shell": H("eef0f2"), "accent": H("eef0f2"), "tank": H("c2347a"),
             "leg": H("eef0f2"), "knee": H("c9ccd0"), "boot": H("dcdfe2"), "gun": H("c2347a"),
             "trim": H("a2a3a6"), "scuff": H("c9ccd0")},
    # Scorched: black basalt all over, burnt brass, ash where the base model has frost.
    "core": {**BASE, "shell": H("2a2624"), "accent": H("2a2624"), "tank": H("2a2624"),
             "leg": H("2a2624"), "knee": H("35302c"), "boot": H("2a2624"), "gun": H("35302c"),
             "trim": H("6e5a3a"), "scuff": H("1b1817"), "frost": H("5e5752")},
}
P = dict(BASE)  # the palette in use; build() fills it
X90 = (90, 0, 0)

# Numbers copied verbatim from .placeholder/public/assets/models/warden.glb.
OFFSETS = {
    "hips": (0, 1, 0),
    "chest": (0, 0.09000003337860107, 0),
    "head": (0, 0.5099999904632568, -0.004999999888241291),
    "upperarm_L": (0.2150000035762787, 0.3999999761581421, 0),
    "forearm_L": (0.019999995827674866, -0.2849999666213989, 0),
    "hand_L": (0.004999995231628418, -0.2550000548362732, 0),
    "upperarm_R": (-0.2150000035762787, 0.3999999761581421, 0),
    "forearm_R": (-0.019999995827674866, -0.2849999666213989, 0),
    "hand_R": (-0.004999995231628418, -0.2550000548362732, 0),
    "gun": (0, 0, 0),
    "thigh_L": (0.10000000149011612, -0.019999980926513672, 0),
    "shin_L": (0, -0.4350000023841858, 0),
    "foot_L": (0, -0.45500001311302185, 0),
    "thigh_R": (-0.10000000149011612, -0.019999980926513672, 0),
    "shin_R": (0, -0.4350000023841858, 0),
    "foot_R": (0, -0.45500001311302185, 0),
}


def part(name, parent):
    return Part(K, name, parent, OFFSETS[name])


def finish(p):
    """Add the variant's add-ons to this part (extra shapes only, never new parts), then close it."""
    kind, _, side = p.name.partition("_")
    add = ADDONS.get(VARIANT, {}).get(kind)
    if add:
        add(p, {"L": 1, "R": -1}.get(side, 0))
    return p.done()


def bolt(p, at, radius=0.012, rot=X90):
    p.cyl(radius, 0.010, at, P["trim"], "metal", rot=rot, segs=10)


def front_chips(p, z, chips):
    """Broad, deliberately placed chips in the enamel, readable at gameplay size."""
    for x, y, w, h, angle in chips:
        p.box((w, h, 0.004), (x, y, z), P["scuff"], rot=(0, 0, angle))
        p.box((w * 0.45, h * 0.5, 0.005), (x - w * 0.2, y - h * 0.15, z + 0.001), P["rubber"],
              rot=(0, 0, angle))


def body(root):
    hips = (part("hips", root)
            .box((0.285, 0.16, 0.19), (0, -0.012, 0), P["rubber"])
            .box((0.295, 0.045, 0.205), (0, 0.055, 0), METAL, "metal")
            .box((0.105, 0.14, 0.025), (0, -0.035, 0.103), P["accent"])
            .box((0.06, 0.035, 0.018), (0, 0.055, 0.115), P["trim"], "metal")
            )
    hips = finish(hips)
    chest = (part("chest", hips)
             .cyl(0.105, 0.15, (0, 0.045, 0), JOINT, "metal", segs=12)
             .box((0.24, 0.26, 0.17), (0, 0.265, 0), P["rubber"])
             .sphere(0.19, (0, 0.285, 0.005), P["shell"], squash=(0.93, 0.83, 0.66), segs=16, rings=8)
             .box((0.29, 0.235, 0.024), (0, 0.29, 0.116), P["rubber"])
             .box((0.265, 0.205, 0.025), (0, 0.29, 0.132), P["shell"])
             .box((0.30, 0.06, 0.23), (0, 0.145, 0.005), P["rubber"])
             .cyl(0.115, 0.09, (0, 0.065, 0), P["rubber"], r2=0.14, segs=12)
             .box((0.26, 0.06, 0.20), (0, 0.425, 0), P["shell"])
             .cyl(0.173, 0.035, (0, 0.47, -0.005), P["rubber"], segs=16)
             .cyl(0.179, 0.025, (0, 0.49, -0.005), P["trim"], "metal", segs=16)
             .cyl(0.158, 0.012, (0, 0.508, -0.005), P["shell"], segs=16))
    for x in (-0.12, 0.12):
        bolt(chest, (x, 0.365, 0.15), 0.017)
    for x in (-0.044, 0, 0.044):
        chest.box((0.014, 0.065, 0.007), (x, 0.235, 0.148), P["rubber"], rot=(0, 0, -8))
    front_chips(chest, 0.146, [(-0.113, 0.31, 0.032, 0.055, -8), (0.10, 0.20, 0.04, 0.024, 5),
                                   (0.113, 0.375, 0.028, 0.02, 13), (-0.07, 0.38, 0.055, 0.016, 0)])
    # One squat tank is part of chest, never a new rig node.
    chest.cyl(0.072, 0.30, (0, 0.28, -0.152), P["tank"], segs=12)
    for y in (0.13, 0.43):
        chest.sphere(0.072, (0, y, -0.152), P["tank"], squash=(1, 0.45, 1), segs=12, rings=6)
    for y in (0.18, 0.37):
        chest.cyl(0.077, 0.034, (0, y, -0.152), P["trim"], "metal", segs=12)
    chest.cyl(0.025, 0.06, (0, 0.48, -0.152), P["trim"], "metal", segs=10)
    # Arched breathing hose behind the left side of the helmet.
    points = [(0, 0.5, -0.152), (0.02, 0.58, -0.16), (0.07, 0.62, -0.16),
              (0.12, 0.61, -0.15), (0.15, 0.56, -0.13), (0.15, 0.50, -0.10)]
    for a, b in zip(points, points[1:]):
        delta = [b[i] - a[i] for i in range(3)]
        length = math.sqrt(sum(v * v for v in delta))
        # Hose lies nearly in XY: bake its orientation into each cylinder's vertices.
        angle = -math.degrees(math.atan2(delta[0], delta[1]))
        chest.cyl(0.019, length + 0.012, tuple((a[i] + b[i]) / 2 for i in range(3)),
                  P["rubber"], rot=(0, 0, angle), segs=10)
    return hips, finish(chest)


def helmet(chest):
    p = (part("head", chest)
         .cyl(0.117, 0.065, (0, -0.015, 0), JOINT, "metal", segs=16)
         .sphere(0.17, (0, 0.13, 0), P["shell"], squash=(1, 1, 0.94), segs=16, rings=10)
         .cyl(0.142, 0.045, (0, 0.135, 0.15), P["trim"], "metal", rot=X90, segs=16)
         .cyl(0.135, 0.018, (0, 0.135, 0.18), METAL, "metal", rot=X90, segs=16)
         .cyl(0.113, 0.020, (0, 0.135, 0.193), JOINT, "gloss", rot=X90, segs=16)
         .sphere(0.104, (0, 0.135, 0.207), CORAL, "glow", squash=(1, 1, 0.27), segs=16, rings=8))
    for i in range(8):
        a = math.tau * i / 8
        bolt(p, (0.124 * math.cos(a), 0.135 + 0.124 * math.sin(a), 0.194), 0.009)
    for sx in (-1, 1):
        p.cyl(0.044, 0.025, (sx * 0.162, 0.13, -0.005), P["trim"], "metal", rot=(0, 0, 90), segs=12)
        p.cyl(0.029, 0.028, (sx * 0.175, 0.13, -0.005), P["rubber"], rot=(0, 0, 90), segs=12)
    # Worn scuffs on crown and side; no extra light that could read as another eye.
    p.sphere(0.050, (-0.075, 0.275, 0.004), P["scuff"], squash=(1, 0.18, 0.8), rot=(0, 0, 27), segs=10, rings=6)
    p.sphere(0.036, (0.119, 0.241, -0.032), P["scuff"], squash=(1, 0.17, 1), rot=(0, 0, -45), segs=10, rings=6)
    p.sphere(0.036, (-0.144, 0.115, 0.066), P["scuff"], squash=(0.14, 1, 1), rot=(0, 23, 0), segs=10, rings=6)
    p.sphere(0.033, (0.079, 0.06, -0.126), P["scuff"], squash=(1, 1, 0.16), rot=(0, -27, 0), segs=10, rings=6)
    p.box((0.018, 0.045, 0.023), (0.014, 0.282, -0.01), P["trim"], "metal", rot=(10, 0, 0))
    p.sphere(0.036, (-0.04, 0.292, -0.022), P["frost"], squash=(1, 0.12, 0.8), segs=10, rings=6)
    for x, y, z, r in [(0.122, 0.246, 0.035, 0.017), (0.145, 0.218, 0.041, 0.013), (0.123, 0.226, 0.064, 0.011)]:
        p.sphere(r, (x, y, z), P["trim"], squash=(1, 0.7, 0.7), segs=10, rings=6)
    return finish(p)


def limbs(hips, chest):
    hands = {}
    for side, sx in (("L", 1), ("R", -1)):
        ua = (part(f"upperarm_{side}", chest)
              .sphere(0.075, (0, 0, 0), JOINT, "metal", segs=12, rings=6)
              .sphere(0.095, (sx * 0.012, 0.012, 0), P["rubber"], squash=(1, 0.85, 1), segs=12, rings=6)
              .sphere(0.091, (sx * 0.014, 0.035, 0), P["accent"], squash=(1, 0.72, 1), segs=12, rings=6)
              .cyl(0.053, 0.19, (sx * 0.01, -0.155, 0), P["rubber"], segs=12)
              .box((0.078, 0.13, 0.028), (sx * 0.01, -0.14, 0.048), P["accent"])
              .sphere(0.035, (sx * 0.014, 0.096, -0.009), P["frost"], squash=(1, 0.12, 0.7), segs=10, rings=6)
              )
        ua = finish(ua)
        fa = (part(f"forearm_{side}", ua)
              .sphere(0.054, (0, 0, 0), JOINT, "metal", segs=12, rings=6)
              .cyl(0.04, 0.105, (0, 0, 0), METAL, "metal", rot=(0, 0, 90), segs=12)
              .cyl(0.059, 0.17, (0, -0.14, 0), P["shell"], r2=0.070, segs=12)
              .cyl(0.064, 0.025, (0, -0.215, 0), P["trim"], "metal", segs=12)
              .cyl(0.043, 0.048, (0, -0.241, 0), JOINT, "metal", segs=12))
        front_chips(fa, 0.059, [(0.018 * sx, -0.095, 0.04, 0.022, 15), (-0.01 * sx, -0.19, 0.035, 0.027, -8)])
        fa = finish(fa)
        hand = (part(f"hand_{side}", fa)
                .box((0.065, 0.08, 0.073), (0, -0.003, 0.042), P["rubber"])
                .box((0.065, 0.045, 0.014), (0, 0.008, 0.082), P["rubber"]))
        for x in (-0.021, 0, 0.021):
            hand.box((0.017, 0.05, 0.018), (x, -0.019, 0.088), P["rubber"])
        hands[side] = finish(hand)
        thigh = (part(f"thigh_{side}", hips)
                 .sphere(0.073, (0, -0.015, 0), JOINT, "metal", segs=12, rings=6)
                 .cyl(0.066, 0.30, (0, -0.22, 0), P["leg"], r2=0.080, segs=12)
                 .cyl(0.069, 0.028, (0, -0.36, 0), P["rubber"], segs=12)
                 .box((0.035, 0.09, 0.13), (sx * 0.055, -0.048, 0), P["leg"], rot=(0, 0, sx * 12)))
        front_chips(thigh, 0.073, [(0.023 * sx, -0.14, 0.04, 0.053, 7), (-0.023 * sx, -0.315, 0.037, 0.032, -12)])
        thigh = finish(thigh)
        shin = (part(f"shin_{side}", thigh)
                .sphere(0.062, (0, 0, 0), JOINT, "metal", segs=12, rings=6)
                .cyl(0.043, 0.145, (0, 0, 0), METAL, "metal", rot=(0, 0, 90), segs=12)
                .box((0.095, 0.09, 0.045), (0, 0.002, 0.055), P["knee"], rot=(8, 0, 0))
                .cyl(0.056, 0.31, (0, -0.235, 0), P["leg"], r2=0.069, segs=12)
                .cyl(0.058, 0.052, (0, -0.405, 0), JOINT, "metal", segs=12))
        bolt(shin, (0, 0.01, 0.083), 0.012)
        front_chips(shin, 0.063, [(0.025 * sx, -0.17, 0.035, 0.045, -9), (-0.02 * sx, -0.34, 0.038, 0.06, 8)])
        shin = finish(shin)
        foot = (part(f"foot_{side}", shin)
                .box((0.142, 0.04, 0.27), (0, -0.07, 0.06), JOINT, "metal")
                .box((0.138, 0.065, 0.23), (0, -0.021, 0.067), P["boot"])
                .sphere(0.068, (0, -0.009, 0.125), P["trim"], "metal", squash=(1, 0.65, 1.0), segs=12, rings=6)
                .cyl(0.067, 0.035, (0, 0.015, 0), P["trim"], "metal", segs=12)
                .sphere(0.048, (0, 0.03, 0.116), P["frost"], squash=(1, 0.10, 0.55), segs=10, rings=6))
        for x in (-0.05, 0, 0.05):
            foot.box((0.017, 0.024, 0.005), (x, -0.077, 0.197), METAL, "metal")
        finish(foot)
    return hands


def rifle(hand_r):
    p = (part("gun", hand_r)
         .box((0.063, 0.09, 0.29), (0, 0.08, 0.12), METAL, "metal")
         .box((0.055, 0.065, 0.14), (0, 0.067, -0.13), JOINT, "metal")
         .box((0.038, 0.095, 0.05), (0, -0.012, 0.033), JOINT, "metal", rot=(12, 0, 0))
         .box((0.045, 0.11, 0.067), (0, -0.005, 0.15), METAL, "metal", rot=(-8, 0, 0))
         .box((0.073, 0.075, 0.15), (0, 0.08, 0.265), P["gun"], "gloss")
         .cyl(0.019, 0.14, (0, 0.083, 0.395), METAL, "metal", rot=X90, segs=12)
         .cyl(0.025, 0.03, (0, 0.083, 0.475), JOINT, "metal", rot=X90, segs=12)
         .cyl(0.011, 0.002, (0, 0.083, 0.491), JOINT, "metal", rot=X90, segs=10)
         .box((0.022, 0.02, 0.24), (0, 0.135, 0.16), JOINT, "metal"))
    for z in (0.23, 0.27, 0.31):
        for sx in (-1, 1):
            p.box((0.004, 0.013, 0.021), (sx * 0.037, 0.084, z), JOINT, "metal")
    p.box((0.008, 0.012, 0.055), (-0.034, 0.09, 0.12), CORAL, "glow")
    finish(p)


# ---- zone variant add-ons ---------------------------------------------------------------------
# Each add-on is a few extra shapes on an existing part, in that part's own space (origin = its
# joint), so the rig is exactly the base one. sx is +1 for a _L part, -1 for _R, 0 otherwise.
VARIANT = "base"

# Limb shells as (bottom y, bottom radius, top y, top radius), copied from the cones above.
CONES = {"forearm": (-0.225, 0.059, -0.055, 0.070), "thigh": (-0.37, 0.066, -0.07, 0.080),
         "shin": (-0.39, 0.056, -0.08, 0.069)}


def cone_r(limb, y):
    y0, r0, y1, r1 = CONES[limb]
    return r0 + (y - y0) / (y1 - y0) * (r1 - r0)


def on_cone(limb, deg, y, lift=0.002):
    """A point on a limb shell's surface; deg 0 is straight forward (+z), 90 the model's left."""
    r = cone_r(limb, y) + lift
    return (r * math.sin(math.radians(deg)), y, r * math.cos(math.radians(deg)))


def on_ball(c, radii, deg, elev, lift=0.002):
    """A point on an ellipsoid shell: deg is the heading from +z toward +x, elev the height angle."""
    a, e = math.radians(deg), math.radians(elev)
    return (c[0] + (radii[0] + lift) * math.cos(e) * math.sin(a), c[1] + (radii[1] + lift) * math.sin(e),
            c[2] + (radii[2] + lift) * math.cos(e) * math.cos(a))


def aim(d):
    """Euler (degrees) that turns a shape's +y axis to point along d."""
    n = math.sqrt(sum(v * v for v in d))
    return (math.degrees(math.asin(d[2] / n)), 0, math.degrees(math.atan2(-d[0], d[1])))


def rod(p, a, b, r, rgb, code="matte", segs=6):
    """A thin round rod from a to b, with a ball at b so chained rods have no gaps."""
    d = [b[i] - a[i] for i in range(3)]
    p.cyl(r, math.sqrt(sum(v * v for v in d)), tuple((a[i] + b[i]) / 2 for i in range(3)), rgb, code,
          rot=aim(d), segs=segs)
    p.sphere(r, b, rgb, code, segs=segs, rings=4)


def crack(p, points, r=0.0065):
    """A glowing magma crack along points that already sit on the surface."""
    for a, b in zip(points, points[1:]):
        rod(p, a, b, r, MAGMA, "glow")


def frond(p, top, face, length=5, step=0.065, width=0.042):
    """A kelp frond hanging from top: overlapping blades, staggered side to side, tapering as they
    fall. Its flat face looks along heading `face` (degrees from +z toward +x)."""
    a = math.radians(face)
    across = (math.cos(a), 0, -math.sin(a))
    for i in range(length):
        sway = 0.011 * (1 if i % 2 else -1)
        at = (top[0] + across[0] * sway, top[1] - (i + 0.5) * step, top[2] + across[2] * sway)
        p.box((width * (1 - 0.09 * i), step * 1.15, 0.006), at, KELP if i % 2 == 0 else KELP_LT,
              rot=(0, face, 0))


def barnacle(p, at, normal, r=0.013):
    """A cream barnacle cone growing out of the surface along normal, with a dark mouth."""
    n = math.sqrt(sum(v * v for v in normal))
    u = [v / n for v in normal]
    p.cyl(r, r * 0.9, tuple(at[i] + u[i] * r * 0.35 for i in range(3)), BARNACLE, r2=r * 0.55,
          rot=aim(u), segs=8)
    p.cyl(r * 0.3, 0.004, tuple(at[i] + u[i] * r * 0.8 for i in range(3)), MOUTH, rot=aim(u), segs=6)


def shide(p, top, face, n=4, w=0.022, h=0.038):
    """A blank white paper talisman strip hanging in a zigzag; it lies flat facing `face` ('x' or 'z')."""
    x, y, z = top
    for i in range(n):
        kink = 0.005 * (1 if i % 2 else -1)
        at = (x + kink, y - i * h * 0.8, z) if face == "z" else (x, y - i * h * 0.8, z + kink)
        p.box((w, h, 0.004) if face == "z" else (0.004, h, w), at, PAPER)


def stripes(p, centre, deg, n=3, gap=0.03, size=(0.011, 0.05, 0.008)):
    """Diagonal magenta hazard stripes stacked down a front surface, tilted deg."""
    for i in range(n):
        p.box(size, (centre[0], centre[1] - i * gap, centre[2]), HAZARD, rot=(0, 0, deg))


def snow(p, at, r, height=0.22):
    """A drift of rime: a flat lump of frost."""
    p.sphere(r, at, P["frost"], squash=(1, height, 0.9), segs=12, rings=6)


def icicles(p, points, length=0.035):
    """Short frost icicles hanging down from each point."""
    for i, (x, y, z) in enumerate(points):
        h = length * (1 - 0.25 * (i % 2))
        p.cyl(0.0015, h, (x, y - h / 2, z), P["frost"], r2=0.008, segs=6)


SILVER, AMBER = H("c8ccd2"), H("ffb021")              # transit
PAPER, STRAW, STRAW_DK = H("fbfaf4"), H("c9a46a"), H("a5844c")  # servers
KELP, KELP_LT = H("6d8f2e"), H("86a63c")                # hydro
BARNACLE, MOUTH = H("d8cbb0"), H("4a4238")
HAZARD = H("c2347a")                                    # labs
MAGMA = H("ff7a2a")                                     # core


# Transit, rail crew: reflective bands round the limbs and a signal lamp on the helmet.
def transit_head(p, sx):
    # Amber signal lamp on a gunmetal socket, just in front of the crown.
    p.cyl(0.034, 0.024, (0, 0.297, 0.045), JOINT, "metal", segs=12)
    p.sphere(0.03, (0, 0.318, 0.045), AMBER, "glow", squash=(1, 1.2, 1), segs=12, rings=6)


def transit_chest(p, sx):
    # Silver reflective stripe across the chest plate; a lime band round the dark grey tank.
    p.box((0.268, 0.028, 0.006), (0, 0.335, 0.147), SILVER, "gloss")
    p.cyl(0.075, 0.05, (0, 0.28, -0.152), P["shell"], segs=12)


def transit_upperarm(p, sx):
    # Silver band round the shoulder dome and across the upper-arm plate.
    p.cyl(0.094, 0.018, (sx * 0.014, 0.035, 0), SILVER, "gloss", segs=12)
    p.box((0.081, 0.02, 0.005), (sx * 0.01, -0.14, 0.063), SILVER, "gloss")


def transit_forearm(p, sx):
    # One silver band round the forearm shell.
    p.cyl(cone_r("forearm", -0.14) + 0.003, 0.02, (0, -0.14, 0), SILVER, "gloss", segs=12)


def transit_thigh(p, sx):
    # Silver band round the grey thigh.
    p.cyl(cone_r("thigh", -0.24) + 0.003, 0.028, (0, -0.24, 0), SILVER, "gloss", segs=12)


def transit_shin(p, sx):
    # Two silver bands round the grey shin, clear of the enamel chips.
    for y in (-0.115, -0.255):
        p.cyl(cone_r("shin", y) + 0.003, 0.026, (0, y, 0), SILVER, "gloss", segs=12)


# Servers, shrine guard: a twisted straw rope round the collar and blank paper talismans.
def servers_chest(p, sx):
    # Straw rope round the collar, sagging onto the chest plate at the front. Two strand tones,
    # each bead tilted the other way, read as a twist.
    n = 30
    for i in range(n):
        t = math.tau * i / n
        front = max(0.0, math.cos(t))
        r, y = 0.19 - 0.045 * front, 0.462 - 0.062 * front * front
        tilt = 28 if i % 2 else -28
        p.sphere(0.019, (r * math.sin(t), y, r * math.cos(t)), STRAW if i % 2 else STRAW_DK,
                 squash=(1, 1, 1.7), rot=(tilt, math.degrees(t) + 90, 0), segs=8, rings=5)


def servers_upperarm(p, sx):
    # Paper strips hanging over the vermilion arm plate and down the outer side.
    shide(p, (sx * 0.026, -0.085, 0.067), "z")
    shide(p, (sx * 0.066, -0.035, 0.0), "x", n=3)


def servers_hips(p, sx):
    # One paper strip hanging on the vermilion hip panel.
    shide(p, (0, 0.012, 0.121), "z")


# Hydro, overgrown: kelp fronds and barnacle clusters.
def hydro_head(p, sx):
    # Barnacles on the crown and around the right side port.
    c, radii = (0, 0.13, 0), (0.17, 0.17, 0.16)
    for deg, elev, r in [(-30, 62, 0.014), (-55, 55, 0.011), (-95, 28, 0.013), (-80, 34, 0.011),
                         (-112, 30, 0.010)]:
        at = on_ball(c, radii, deg, elev, lift=-0.002)
        barnacle(p, at, [at[i] - c[i] for i in range(3)], r)


def hydro_chest(p, sx):
    # Barnacles on the brass collar ring (seen from above); a frond hanging off the breathing hose.
    for deg, r in [(40, 0.014), (62, 0.011), (-55, 0.012), (-140, 0.012)]:
        a = math.radians(deg)
        barnacle(p, (0.168 * math.sin(a), 0.5, -0.005 + 0.168 * math.cos(a)), (0, 1, 0), r)
    frond(p, (0.172, 0.55, -0.118), 90, length=3, width=0.034)


def hydro_upperarm(p, sx):
    # Barnacles on the shoulder dome; the left arm trails a long kelp frond down its outer side.
    c, radii = (sx * 0.014, 0.035, 0), (0.091, 0.0655, 0.091)
    for deg, elev, r in [(30, 55, 0.014), (60, 40, 0.011), (-10, 35, 0.012)]:
        at = on_ball(c, radii, sx * deg, elev, lift=-0.002)
        barnacle(p, at, [(at[i] - c[i]) / radii[i] for i in range(3)], r)
    if sx > 0:
        frond(p, (0.088, 0.02, 0.045), 45, length=6)


def hydro_thigh(p, sx):
    # Barnacles on the front of the thigh; the right one trails a frond down its outer side.
    for deg, y, r in [(sx * 20, -0.11, 0.013), (sx * 45, -0.15, 0.010), (sx * -15, -0.27, 0.011)]:
        at = on_cone("thigh", deg, y, lift=-0.002)
        barnacle(p, at, (at[0], 0, at[2]), r)
    if sx < 0:
        frond(p, (-0.076, -0.05, 0.036), -45, length=4, width=0.036)


def hydro_foot(p, sx):
    # A barnacle on top of the boot, next to the toe cap.
    barnacle(p, (sx * 0.052, 0.011, 0.075), (0, 1, 0), 0.012)


# Labs, hazmat: magenta hazard stripes, rime caps and icicles.
def labs_head(p, sx):
    # A cap of rime over the crown.
    snow(p, (0.0, 0.258, 0.0), 0.11, height=0.45)


def labs_chest(p, sx):
    # A rime cap on the tank top; icicles under the tank.
    snow(p, (0, 0.44, -0.152), 0.068, height=0.45)
    icicles(p, [(-0.03, 0.1, -0.17), (0.0, 0.1, -0.2), (0.035, 0.1, -0.165)])


def labs_upperarm(p, sx):
    # Hazard stripes on the arm plate; rime on the shoulder dome and icicles under its rim.
    stripes(p, (sx * 0.01, -0.11, 0.064), sx * 40, size=(0.011, 0.05, 0.005))
    snow(p, (sx * 0.014, 0.074, 0.0), 0.07, height=0.5)
    icicles(p, [(sx * 0.094, 0.03, 0.028), (sx * 0.098, 0.03, -0.01), (sx * 0.088, 0.03, -0.043)])


def labs_shin(p, sx):
    # Hazard stripes down the front of the lower shin.
    for y in (-0.215, -0.25, -0.285):
        p.box((0.011, 0.05, 0.008), (0, y, cone_r("shin", y) - 0.0005), HAZARD, rot=(0, 0, sx * 40))


def labs_foot(p, sx):
    # A drift of rime on the outer side of the boot top.
    snow(p, (sx * 0.055, 0.013, 0.07), 0.035, height=0.3)


# Core, scorched: glowing magma cracks through the basalt.
def core_head(p, sx):
    # Two cracks running down from the crown.
    c, radii = (0, 0.13, 0), (0.17, 0.17, 0.16)
    crack(p, [on_ball(c, radii, d, e) for d, e in [(-150, 80), (-120, 62), (-130, 45), (-105, 30), (-112, 12)]])
    crack(p, [on_ball(c, radii, d, e) for d, e in [(160, 75), (120, 58), (135, 40), (110, 25)]])


def core_chest(p, sx):
    # A forked crack down the chest plate, and one over the tank's top and down its back.
    z = 0.146
    crack(p, [(-0.11, 0.385, z), (-0.07, 0.35, z), (-0.08, 0.31, z), (-0.03, 0.28, z), (-0.04, 0.24, z),
              (0.0, 0.2, z)])
    crack(p, [(-0.03, 0.28, z), (0.03, 0.29, z), (0.06, 0.33, z), (0.11, 0.345, z)])
    cap = [on_ball((0, 0.43, -0.152), (0.072, 0.0324, 0.072), d, e) for d, e in [(20, 60), (100, 70), (150, 30)]]
    side = [(0.074 * math.sin(math.radians(d)), y, -0.152 + 0.074 * math.cos(math.radians(d)))
            for d, y in [(150, 0.42), (175, 0.37), (160, 0.3), (190, 0.24), (170, 0.17)]]
    crack(p, cap + side)


def core_upperarm(p, sx):
    # A crack over the shoulder dome.
    c, radii = (sx * 0.014, 0.035, 0), (0.091, 0.0655, 0.091)
    crack(p, [on_ball(c, radii, sx * d, e) for d, e in [(-20, 70), (30, 55), (55, 30), (90, 20), (100, 0)]])


def core_forearm(p, sx):
    # A crack down the outer side of the forearm.
    crack(p, [on_cone("forearm", sx * d, y) for d, y in [(60, -0.07), (80, -0.11), (65, -0.15), (85, -0.2)]])


def core_thigh(p, sx):
    # A forked crack down the thigh front.
    crack(p, [on_cone("thigh", sx * d, y) for d, y in [(-40, -0.08), (-10, -0.12), (-25, -0.19), (10, -0.24),
                                                       (-5, -0.3), (20, -0.34)]])
    crack(p, [on_cone("thigh", sx * d, y) for d, y in [(10, -0.24), (45, -0.27)]])


def core_shin(p, sx):
    # A crack down the shin front.
    crack(p, [on_cone("shin", sx * d, y) for d, y in [(35, -0.1), (5, -0.15), (20, -0.22), (-15, -0.27),
                                                      (0, -0.34)]])


def core_foot(p, sx):
    # A crack down the outer side of the boot and onto its top beside the toe cap.
    x = sx * 0.071
    crack(p, [(x, -0.04, -0.02), (x, -0.015, 0.03), (x, -0.03, 0.07), (x, 0.005, 0.1),
              (sx * 0.06, 0.013, 0.07), (sx * 0.045, 0.013, 0.04)])


ADDONS = {
    "transit": {"head": transit_head, "chest": transit_chest, "upperarm": transit_upperarm,
                "forearm": transit_forearm, "thigh": transit_thigh, "shin": transit_shin},
    "servers": {"chest": servers_chest, "upperarm": servers_upperarm, "hips": servers_hips},
    "hydro": {"head": hydro_head, "chest": hydro_chest, "upperarm": hydro_upperarm, "thigh": hydro_thigh,
              "foot": hydro_foot},
    "labs": {"head": labs_head, "chest": labs_chest, "upperarm": labs_upperarm, "shin": labs_shin,
             "foot": labs_foot},
    "core": {"head": core_head, "chest": core_chest, "upperarm": core_upperarm, "forearm": core_forearm,
             "thigh": core_thigh, "shin": core_shin, "foot": core_foot},
}


def build(variant="base"):
    global VARIANT
    VARIANT = variant
    P.clear()
    P.update(PALETTES[variant])
    kit.new_scene()
    root = kit.root(K)
    hips, chest = body(root)
    helmet(chest)
    hands = limbs(hips, chest)
    rifle(hands["R"])
    # Chamfer the box armour, boots, and rifle while leaving round shells faceted.
    # Applying the modifier changes vertices only, so bone nodes remain translation-only.
    import bpy
    for ob in kit.descendants(root):
        if ob.type != "MESH":
            continue
        bevel = ob.modifiers.new("cast armour edges", "BEVEL")
        bevel.width = 0.007
        bevel.segments = 1
        bevel.limit_method = "ANGLE"
        bevel.angle_limit = math.radians(45)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=bevel.name)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--variant", choices=[v for v in PALETTES if v != "base"],
                    help="zone variant: its colours and add-ons; leave out for the base model")
    ap.add_argument("--out", help="default public/assets/models/warden.glb, or warden@<variant>.glb")
    args = ap.parse_args(argv)
    name = f"warden@{args.variant}.glb" if args.variant else "warden.glb"
    args.out = args.out or str(REPO / "public/assets/models" / name)
    kit.export_glb(build(args.variant or "base"), Path(args.out))
    print("EXPORTED", args.out)
