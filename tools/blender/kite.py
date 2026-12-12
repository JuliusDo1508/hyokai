"""Violet manta drone with a pearl belly and dark violet wingtips; translation-only rig copied from the original kite.

Run: python -m tools.blender.run tools/blender/kite.py --out public/assets/models/kite.glb
All shape coordinates use game axes: x right, y up, z forward, in metres.
"""
import argparse
import math
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = "kite"
# The default palette preserves the current kite. Zone palettes keep the same shared enemy cues.
PALETTES = {
    "base": {
        "deck": H("8b5cc7"), "belly": H("ece8f0"), "tip": H("3a2f6b"),
        "metal": H("3b3f47"), "joint": H("26282d"), "frost": H("dfeef5"),
        "coral": H("ff4a3d"), "stripe": H("dfeef5"), "signal": H("ff4a3d"),
        "paper": H("ece8f0"), "rope": H("c9a46a"), "rope_shadow": H("a78352"),
        "kelp": H("6d8f2e"), "barnacle": H("d8cbb0"), "magma": H("ff7a2a"),
    },
    "transit": {
        "deck": H("b5d334"), "belly": H("45494d"), "tip": H("34383c"),
        "metal": H("3b3f47"), "joint": H("26282d"), "frost": H("c5c9c9"),
        "coral": H("ff4a3d"), "stripe": H("c5c9c9"), "signal": H("ffad2f"),
        "paper": H("ece8e0"), "rope": H("c9a46a"), "rope_shadow": H("a78352"),
        "kelp": H("6d8f2e"), "barnacle": H("d8cbb0"), "magma": H("ff7a2a"),
    },
    "servers": {
        "deck": H("f2eee6"), "belly": H("fffdfa"), "tip": H("d23b2a"),
        "metal": H("3b3f47"), "joint": H("26282d"), "frost": H("e5e1d9"),
        "coral": H("ff4a3d"), "stripe": H("d23b2a"), "signal": H("ff4a3d"),
        "paper": H("fffdfa"), "rope": H("c9a46a"), "rope_shadow": H("a78352"),
        "kelp": H("6d8f2e"), "barnacle": H("d8cbb0"), "magma": H("ff7a2a"),
    },
    "hydro": {
        "deck": H("5f7d3a"), "belly": H("4b5c34"), "tip": H("a7854c"),
        "metal": H("3b3f47"), "joint": H("26282d"), "frost": H("d5c8ae"),
        "coral": H("ff4a3d"), "stripe": H("a7854c"), "signal": H("ff4a3d"),
        "paper": H("ece8e0"), "rope": H("c9a46a"), "rope_shadow": H("a78352"),
        "kelp": H("6d8f2e"), "barnacle": H("d8cbb0"), "magma": H("ff7a2a"),
    },
    "labs": {
        "deck": H("eef0f2"), "belly": H("f7f8f9"), "tip": H("c2347a"),
        "metal": H("3b3f47"), "joint": H("26282d"), "frost": H("ffffff"),
        "coral": H("ff4a3d"), "stripe": H("c2347a"), "signal": H("ff4a3d"),
        "paper": H("fffdfa"), "rope": H("c9a46a"), "rope_shadow": H("a78352"),
        "kelp": H("6d8f2e"), "barnacle": H("d8cbb0"), "magma": H("ff7a2a"),
    },
    "core": {
        "deck": H("2a2624"), "belly": H("41342e"), "tip": H("1d1a19"),
        "metal": H("3b3f47"), "joint": H("26282d"), "frost": H("5b4639"),
        "coral": H("ff4a3d"), "stripe": H("ff7a2a"), "signal": H("ff4a3d"),
        "paper": H("ece8e0"), "rope": H("c9a46a"), "rope_shadow": H("a78352"),
        "kelp": H("6d8f2e"), "barnacle": H("d8cbb0"), "magma": H("ff7a2a"),
    },
}


def paint_new(p, old, colour, predicate, code="matte"):
    """Recolour faces added since `old` (a set of faces) whose centre and normal pass `predicate`."""
    rgba = (*[kit.srgb_to_linear(c) for c in colour], kit.CODES[code])
    for f in set(p.bm.faces) - old:
        if predicate(f.calc_center_median(), f.normal):
            for loop in f.loops:
                loop[p.col] = rgba

# These are the original GLB's exact float32 translations, not rounded design values.
GUN_JOINT = (0, -0.30000001192092896, 0.05999999865889549)
ROTOR_X = 0.5199999809265137


def hull(root, palette, variant):
    p = Part(K, "body", root, (0, 0, 0))
    # A broad, shallow diamond deck with a swept centre tail and scalloped wings.
    # The selected deck colour stays on top; downward faces take the belly colour.
    old = set(p.bm.faces)
    p.sphere(1, (0, 0.025, -0.005), palette["deck"],
             squash=(0.185, 0.056, 0.295), segs=16, rings=8)
    for sx in (1, -1):
        # The lower wing layer shows past the deck as a darker trailing edge and tip.
        p.sphere(1, (sx * 0.258, 0.003, -0.005), palette["tip"],
                 squash=(0.315, 0.043, 0.175), rot=(0, sx * -24, 0), segs=12, rings=6)
        p.sphere(1, (sx * 0.256, 0.017, 0.025), palette["deck"],
                 squash=(0.306, 0.039, 0.144), rot=(0, sx * -24, 0), segs=12, rings=6)
        p.sphere(1, (sx * 0.117, 0.018, -0.025), palette["deck"],
                 squash=(0.15, 0.043, 0.181), rot=(0, sx * -30, 0), segs=12, rings=6)
    paint_new(p, old, palette["belly"], lambda c, n: n.y < -0.35)
    for sx in (1, -1):
        # Low belly cheeks and dark intake mouths flank the single eye.
        p.sphere(1, (sx * 0.167, -0.032, 0.115), palette["belly"], "gloss",
                 squash=(0.108, 0.049, 0.12), rot=(0, sx * 18, 0), segs=12, rings=6)
        p.box((0.097, 0.025, 0.025), (sx * 0.18, -0.032, 0.204), palette["joint"], "metal",
              rot=(0, sx * -18, sx * -12))
        p.box((0.10, 0.018, 0.055), (sx * 0.437, 0.042, 0.006), palette["tip"],
              rot=(0, sx * -10, 0))
        # Broad chipped patches rather than texture noise at the game's camera distance.
        p.box((0.10, 0.005, 0.027), (sx * 0.297, 0.055, -0.075), palette["tip"],
              rot=(0, sx * -24, 0))
        p.box((0.055, 0.005, 0.022), (sx * 0.341, 0.053, -0.049), palette["tip"],
              rot=(0, sx * -24, 0))
        p.box((0.062, 0.006, 0.014), (sx * 0.408, 0.038, 0.062), palette["frost"],
              rot=(0, sx * -24, 0))
        for bx, bz, r in ((0.37, 0.073, 0.012), (0.391, 0.069, 0.009),
                          (0.38, 0.089, 0.008)):
            p.sphere(r, (sx * bx, 0.048, bz), palette["belly"],
                     squash=(1, 0.65, 1), segs=10, rings=6)
            p.cyl(r * 0.36, 0.003, (sx * bx, 0.048 + r * 0.65, bz),
                  palette["joint"], segs=10)
        # The original tall envelope is retained by a slender rear radio aerial.
        # It leaves the wide manta deck flat, rather than inflating the entire hull.
        p.box((0.006, 0.58, 0.006), (sx * 0.055, 0.33, -0.22), palette["metal"], "metal")
        # The rail crew's left aerial tip doubles as its small amber signal lamp.
        lamp = variant == "transit" and sx < 0
        p.sphere(0.012, (sx * 0.055, 0.623, -0.22),
                 palette["signal"] if lamp else palette["tip"],
                 "glow" if lamp else "matte", squash=(0.65, 1, 0.65), segs=10, rings=6)
        # Suspended gun cradle is rigid with the body; gun itself has its own pivot.
        p.box((0.027, 0.19, 0.045), (sx * 0.072, -0.157, 0.072), palette["metal"], "metal",
              rot=(-12, 0, sx * -6))
        p.cyl(0.043, 0.033, (sx * 0.078, -0.238, 0.102), palette["joint"], "metal",
              rot=(0, 0, 90), segs=12)
        p.cyl(0.027, 0.037, (sx * 0.078, -0.238, 0.102), palette["metal"], "metal",
              rot=(0, 0, 90), segs=12)
    # Armoured coral eye set on the front underside; no additional eye-like lights.
    p.sphere(1, (0, -0.015, 0.232), palette["belly"],
             squash=(0.105, 0.072, 0.057), segs=12, rings=8)
    p.cyl(0.062, 0.026, (0, -0.023, 0.277), palette["joint"], "metal",
          rot=(90, 0, 0), segs=16)
    p.sphere(0.047, (0, -0.023, 0.293), palette["coral"], "glow",
             squash=(1, 1, 0.40), segs=16, rings=8)
    # Small raised maintenance hatch and four dark captive bolts.
    p.box((0.145, 0.012, 0.153), (0, 0.073, -0.015), palette["tip"])
    p.box((0.132, 0.008, 0.14), (0, 0.083, -0.015), palette["deck"])
    for x in (-0.053, 0.053):
        for z in (-0.07, 0.04):
            p.cyl(0.008, 0.006, (x, 0.091, z), palette["metal"], "metal", segs=10)
    add_body_details(p, palette, variant)
    return p.done()


def add_body_details(p, palette, variant):
    if variant == "transit":
        # Silver reflective bands sit flush across the lime upper wings.
        for sx in (1, -1):
            for z in (-0.025, 0.018):
                p.box((0.11, 0.003, 0.018), (sx * 0.30, 0.052, z), palette["stripe"],
                      rot=(0, sx * -24, 0))
    elif variant == "servers":
        # Blank paper talismans hang just inside the forward wing edges.
        for sx in (1, -1):
            for x, z in ((0.28, 0.11), (0.32, 0.15)):
                p.box((0.018, 0.058, 0.006), (sx * x, -0.032, z), palette["paper"])
        # A short twisted straw rope crosses the raised front deck.
        for i in range(9):
            x = -0.14 + i * 0.035
            z = 0.115 + 0.012 * (abs(x) / 0.14)
            deck_top = 0.025 + 0.056 * math.sqrt(max(0.03, 1 - (x / 0.185) ** 2 - ((z + 0.005) / 0.295) ** 2))
            colour = palette["rope"] if i % 2 == 0 else palette["rope_shadow"]
            p.sphere(0.010, (x, deck_top + 0.002, z), colour,
                     squash=(1.35, 0.78, 0.85), segs=8, rings=5)
    elif variant == "hydro":
        # Mossy kelp fronds dangle from the wings without adding a new rig part.
        for sx in (1, -1):
            for z in (-0.055, 0.015, 0.085):
                p.box((0.012, 0.066, 0.008), (sx * 0.36, -0.035, z), palette["kelp"],
                      rot=(0, sx * 9, 0))
        # Pale barnacles cling to the upper moss-green shell.
        for sx in (1, -1):
            for z in (-0.025, 0.025):
                p.sphere(0.013, (sx * 0.29, 0.046, z), palette["barnacle"],
                         squash=(1.0, 0.72, 0.9), segs=10, rings=6)
    elif variant == "labs":
        # Magenta hazard bands are painted as short raised strips on the white deck.
        for sx in (1, -1):
            p.box((0.13, 0.003, 0.021), (sx * 0.18, 0.058, -0.005), palette["stripe"],
                  rot=(0, sx * -24, 0))
        # Low frost caps soften the tops of both wing roots.
        for sx in (1, -1):
            p.sphere(0.014, (sx * 0.39, 0.053, 0.005), palette["frost"],
                     squash=(1.25, 0.55, 0.8), segs=10, rings=6)
    elif variant == "core":
        # Thin glowing fissures branch across the dark hatch and inner wing plates.
        for size, at, angle in (
            ((0.058, 0.002, 0.005), (-0.028, 0.089, -0.045), 18),
            ((0.035, 0.002, 0.005), (-0.052, 0.089, -0.018), -28),
            ((0.045, 0.002, 0.005), (0.022, 0.089, -0.005), -20),
            ((0.052, 0.002, 0.005), (0.036, 0.089, 0.028), 24),
        ):
            p.box(size, at, palette["magma"], "glow", rot=(0, angle, 0))
        for sx in (1, -1):
            p.box((0.055, 0.002, 0.005), (sx * 0.27, 0.054, 0.012), palette["magma"],
                  "glow", rot=(0, sx * -24, 0))


def rotor(body, side, sx, palette):
    p = Part(K, f"rotor_{side}", body, (sx * ROTOR_X, 0, 0))
    # Sixteen tangent blocks make a genuinely open short cylindrical duct.
    # Every shape stays baked into this one animated node, with identity transforms.
    for i in range(16):
        a = 2 * math.pi * i / 16
        at = (0.12 * math.sin(a), 0.012, 0.12 * math.cos(a))
        yaw = math.degrees(a)
        # Dark violet ducts and rims are the wingtips; a few violet blocks tie them to the body.
        p.box((0.049, 0.075, 0.025), at, palette["deck"] if i % 5 == 0 else palette["tip"],
              rot=(0, yaw, 0))
        p.box((0.049, 0.009, 0.028), (at[0], 0.054, at[2]),
              palette["frost"] if i in (2, 3) else palette["tip"], rot=(0, yaw, 0))
    # Six dark, separate blades remain readable through the hole.
    for i in range(6):
        a = math.radians(60 * i + 12)
        p.box((0.037, 0.009, 0.074),
              (0.066 * math.sin(a), 0.018, 0.066 * math.cos(a)),
              palette["metal"], "metal", rot=(0, math.degrees(a) + 12, 0))
    p.cyl(0.033, 0.054, (0, 0.019, 0), palette["joint"], "metal", segs=12)
    p.cyl(0.028, 0.008, (0, 0.051, 0), palette["coral"], "glow", segs=12)
    p.cyl(0.016, 0.009, (0, 0.056, 0), palette["metal"], "metal", segs=12)
    p.done()


def gun(body, palette):
    p = Part(K, "gun", body, GUN_JOINT)
    p.sphere(1, (0, 0.022, 0.055), palette["metal"], "metal",
             squash=(0.068, 0.057, 0.14), segs=12, rings=8)
    p.box((0.104, 0.036, 0.16), (0, 0.058, 0.05), palette["belly"])
    p.box((0.108, 0.028, 0.05), (0, 0.041, 0.126), palette["tip"])
    p.cyl(0.046, 0.029, (0, 0.014, 0.171), palette["tip"], "metal", rot=(90, 0, 0))
    p.cyl(0.035, 0.19, (0, 0.009, 0.245), palette["metal"], "metal", rot=(90, 0, 0))
    p.cyl(0.040, 0.027, (0, 0.009, 0.350), palette["joint"], "metal", rot=(90, 0, 0))
    p.cyl(0.033, 0.018, (0, 0.009, 0.371), palette["metal"], "metal", rot=(90, 0, 0))
    p.cyl(0.023, 0.002, (0, 0.009, 0.380), palette["joint"], "metal", rot=(90, 0, 0))
    p.done()


def build(variant=None):
    kit.new_scene()
    palette = PALETTES[variant or "base"]
    root = kit.root(K)
    body = hull(root, palette, variant)
    gun(body, palette)
    rotor(body, "L", 1, palette)
    rotor(body, "R", -1, palette)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "public/assets/models/kite.glb"))
    ap.add_argument("--variant", choices=("transit", "servers", "hydro", "labs", "core"))
    args = ap.parse_args(argv)
    kit.export_glb(build(args.variant), Path(args.out))
    print("EXPORTED", args.out)
