"""Per-foe colour identity (Julius, 2026-12-12: the foes all looked the same; give each its own colours like the original cast)."""
SHARED = ("Shared enemy cues, keep on every foe: coral-red glow #ff4a3d for eyes, lamps and lights (code \"glow\"); "
          "gunmetal #3b3f47 and dark #26282d for joints and machinery (code \"metal\"); small frost patches #dfeef5 on top surfaces only. "
          "Never use teal or cyan (the hero's colour). The game camera looks down from high up, so the TOP surfaces must show the body colour clearly.")
FOES = {
    "warden":    "hazard yellow #e3b324 diving suit and helmet, black rubber #2a2a2e, brass fittings #b08a3e",
    "skitter":   "crab orange #e0662a shell, cream underside #efe3c8, steel saw #9aa3ad",
    "kite":      "light violet #8b5cc7 top, pearl white belly #ece8f0, dark violet wingtips #3a2f6b",
    "gnat":      "chrome silver #b9c3cc body, cobalt back #2f5fae, yellow fin edges #f0c53a",
    "tick":      "olive khaki #7f8b3b pufferfish body, dark brown spots #4a3a22, near-black spines #1f1f22",
    "spindle":   "red-violet urchin #8e2a6e, deep plum spines #3a1a48, brass collar ring #b08a3e",
    "ram":       "fire-engine red #c0262d body, off-white ram teeth #f1ede4, yellow-and-black hazard stripes #f0c020 / #1c1c1c on the plow edge",
    "doll":      "porcelain white #f2ede6 face and limbs, pale pink-lilac #e7a9c8 jellyfish bell skirt and hair (code \"gloss\"), plum #6b3a5e accents",
    "bulwark":   "copper #b8693a old diving armour and helmet, brass trim #c9a24a, dark iron shield #4a4f57 with a copper rim",
    "lancer":    "mottled narwhal grey #8e99a3, dark slate #4d5660, ivory horn #efe6cf",
    "sentry":    "lighthouse red #c62f2f and white #f3efe6 horizontal bands, black lantern cage #1f2226",
    "ox":        "dark anglerfish brown #4b3426, charcoal #2b2725, bone-white teeth #ece4d2, coral lure lamp",
    "mortar":    "sand tan #c9a36b body, dark tan #8a6a3d legs, black mortar tube #24262a",
    "auger":     "cobalt blue lobster shell #2d58a8, pale blue underside #a9c3e6, yellow drill #e8b92a with a black spiral groove",
    "brood":     "mustard clam shell #c99a2e, pearl inside #efe2cf, black tracks #1f2023",
    "matriarch": "deep maroon tentacles #7d1f2a, ivory porcelain torso #efe6d6, black cable hair #1a1a1f",
}
def line(kind: str) -> str:
    return (f"- Colours (CHANGED, these override the concept sheet's colours; keep the sheet's shapes): {FOES[kind]}. " + SHARED +
            " Use \"metal\" for joints and guns, \"gloss\" for enamel or lenses, \"matte\" elsewhere.")
if __name__ == "__main__":
    import json, sys; print(json.dumps(FOES, indent=1))
