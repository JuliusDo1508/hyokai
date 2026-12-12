# HYŌKAI polish audit

Baseline: branch `polish` at a83cdac (the temple dive is included). The **Src** column shows where each issue comes from. **T** means the temple commit a83cdac. **P** means the game before it, at 978a278. Screenshots are in `docs/screens/polish/`.

**How this was checked:**
- **Tools:** Playwright with Chrome on the AMD Radeon 860M iGPU, against `npm run dev`.
- **Sizes:** desktop 1440×900, phone landscape 844×390 with touch, and portrait 390×844 for the menus.
- **Coverage:**
  - all six zones at B1, with `zone=`;
  - every floor B1–B9 at seed 71223, including the three guardians;
  - all 18 foe kinds in every zone (16 station kinds, plus the temple's medusa and manta);
  - hero close-ups and pickups;
  - every menu screen;
  - loudness of every audio file with ffmpeg ebur128;
  - a busy-fight frame-time test;
  - co-op with host and joiners (`tools/coop-browser.cjs`).

## Ranked issues

| # | Issue | Where | Screenshot | Severity | Fix type | Src | Proposed fix |
|---|---|---|---|---|---|---|---|
| 1 | KAI's orange squid hat reads **black** from the game camera. The hat dome, chest and hips are inside-out, so from above you see the dark inner faces and the hair through the hat. The GLB shows it: the normal at the hat's top vertex points down (y = −0.95), and the chest's +x side points −x. | Hero, every scene. Pearl's hat has the same problem. | a02-kai-hat-black.jpg | high | model script | P (Pearl: T) | In `tools/blender/hero.py`, `loft()` never calls `bmesh.ops.recalc_face_normals`, unlike bulwark.py and doll.py. Add that call, then rebuild hero.glb and pearl.glb. The rig and joints stay the same. |
| 2 | The manta and Poseidon use navy, teal and jade (#18767c, #4ae5ce, #187aa6). On the cyan water floor they blend into it and read as friendly. That breaks the "no teal/cyan on foes" rule. | B1–B3 water zones | a03-foes-agora.jpg (left and bottom), a04-poseidon.jpg | high | code (`src/render/seaCast.ts` palette) | T | Manta: deep plum or maroon body, coral #ff4a3d wing edges and tail glow, gold eyes kept. Poseidon: keep the gold crown and trident, turn the teal robe and skin to bronze and oxblood, and add a coral glow ring. |
| 3 | At 844×390 the title tagline runs over KAI's arm in the art, and the hint line runs into the credit. This was already known. | Title screen | a01-title-844.jpg | high | CSS | P | On short landscape: `max-width` about 44vw and lower letter-spacing on `.logo .line` so it wraps left of the art, and keep the hint clear of the credit. |
| 4 | When a raised block borders a sunken pool, the block's face toward the camera renders **solid black**, a hard black rectangle in the middle of a lit room. | Pool rooms in the B1–B3 zones (Cryo Ward, Temple of Tides) | a05-black-block-face.jpg | high | code (world mesh or shader) | T | Investigate first. The likely cause is the face below normal floor height getting zero lightmap or AO. Either clamp its light or give it the floor colour. |
| 5 | Every column capital ends in a flat, unshaded gold square. Seen from above it looks like a placeholder tile. | All rooms, all floors | a06-pillar-caps.jpg | medium | code (`src/render/ruins.ts`) | T | Swap the stacking order of the gold slab and the marble abacus, so the top face is marble with a thin gold rim. Optionally darken the top-face shade a little. |
| 6 | The temple floors on B4–B9, and the Frozen Archive ice, show **stair-stepped** Voronoi cell edges. The 256 px tide texture is magnified about 3× and its per-cell tone channel has hard steps. | Cinder Quay to Trench Heart; Frozen Archive | a07-floor-steps-forge.jpg, a07b-floor-steps-grove.jpg | medium | code (`src/render/tide.ts`, `shaders.ts`) | T | Make the texture 512 px (generation cost rises about 4×, roughly 40 ms once). Soften the tone at cell edges using the edge-distance channel. |
| 7 | When a guardian wakes, the 2.6 s "TRENCH GUARDIAN" banner (at 22% height) and the boss bar sit right over the guardian at the north end of the arena, during its first attack. | B3, B6, B9 | a08-guardian-banner.jpg | medium | CSS | T | Give the alert banner for guardians a lower position (about 58%), clear of the bar and the boss. |
| 8 | Touch targets under 44 px at 844×390: title menu 33 px, diver picker 36 px, co-op lobby controls (Back, Join, Refresh, selects, code field, Host) 31 px, settings sliders 16 px, trials chip 15 px. | Title, co-op, settings, HUD | a09-coop-844-targets.jpg | medium | CSS | P / T | Set min-height 44 px on the co-op controls, sliders and chip. Give the title buttons 40–44 px and drop the hint line on very short screens to make room. |
| 9 | CPU-bound under load. In a 25-foe fight at 844×390 (DPR 2, 50–100 foes alive after room waves) frames average 11 ms unthrottled. With 4× CPU throttling (a mid-range phone) they average **74–108 ms, about 10 fps**. Worst zone: Tidal Causeway (transit), 108 ms average and 208 ms p95. | Every zone | n/a | medium | code (profile first) | P / T | Profile with CDP. Likely culprits are per-foe AI and nav queries and the per-frame cast skinning. Fix only clear hot spots, keeping the solo hash. |
| 10 | Station props stay in the Greek temple rooms: server racks, consoles, hazard-striped crates, cryo tubes, fridges, gas cylinders. They clash with the temple look. | All zones B1–B9 | a10-station-props.jpg, a03-foes-agora.jpg (console) | medium | needs new art | T | The props are gameplay hazards (racks surge, tanks heal, pods freeze), so they can't just be removed. A temple version of each prop is needed (see "Needs new art"). Until then, a code-only tint toward marble and bronze could soften them. |
| 11 | When Poseidon's and Talos's marks land, the floor breaks into near-black shards that read as holes or a glitch on the bright water. | B3, B6 | a08-guardian-banner.jpg (around the hero) | medium | code (`shatter.ts` / fx tint) | T | Tint the shard pieces with the floor albedo, or a lighter stone, in the water realm. |
| 12 | Death and win stats are tiny (about 9 px at 844×390) and dim teal on dark. | Dead and won screens | a11-stats-844.jpg | low | CSS | P | Raise to at least 12 px with brighter values, and add a 2-column min-width. |
| 13 | Voice lines `dead.mp3` and `key_drop.mp3` are about 5 LU below the other radio lines (−22.5 against a median of −17.4 LUFS). | Radio | n/a | low | audio (tools/gen/audio_post normalise) | P | Re-run `normalize(..., 'voice')` on those two files. |
| 14 | `door_open` is almost inaudible: after its sounds.json gain it plays at −46 LUFS, 18 LU under the sfx median of −28. Other outliers (explosions +9, reload clicks −7) look deliberate. | Door sfx | n/a | low | audio gain (sounds.json) | P | Raise the `door_open` gain about ×4. |
| 15 | In portrait the "Rotate for the best view" pill sits over the first how-to lines for 7 s. | How to play, 390×844 | a12-howto-portrait.jpg | low | CSS | P | Hide the pill while a text-heavy screen (howto or settings) is open, or move it to the bottom. |
| 16 | The Frozen Archive water (pools and the void outside rooms) shows large dark-blue and white camouflage blotches. | B2 / servers | a13-frozen-camo.jpg | low | code (shader floe threshold) | P / T | Smaller floe scale and a softer edge. |
| 17 | The desktop title tagline (12 px) and hint (11 px) are dim and hard to read at 1440×900. Portrait wraps the tagline mid-phrase. | Title | a14-title-1440.jpg, a15-title-portrait.jpg | low | CSS | P | Scale with vmin (clamp 12–16 px), use a brighter colour, and break the tagline at the "·" separators. |
| 18 | `tools/coop-solo.cjs` fails since a83cdac: the temple changed floor generation and AI, so the 4 recorded hashes are stale. | Test | n/a | low | test data | T | Re-record the hashes at a83cdac (owner's call). Polish fixes are checked against the a83cdac hashes recorded in this audit. |

**What was clean:**
- **Assets and console:** no console errors, warnings or failed requests in any zone, floor, menu or guardian run.
- **Audio keys:** every sfx, music and voice key in `sounds.json`, `radio.json` and the code has its file.
- **Foes:**
  - All 16 station foes keep their warm variant palettes, stand on the floor and wreck correctly.
  - Their muzzles line up with their shots, and bullet colours stay warm.
- **Pickups:** readable.
- **Hero:** the gun is in KAI's hand.
- **HUD:** the radio panel, implant cards and pause screen fit at all three sizes.
- **Co-op:** `tools/coop-browser.cjs` passed with 3 pages over live signalling. Host, join, lockdown regroup, revive, relics, lift, implants, wipe and retry, and host loss all worked, with no errors and about 16 KB/s of host upload per client.

## Performance (busy fight, 844×390, DPR 2)

| Zone (floor) | 1× avg / p95 ms | 4× throttle avg / p95 ms |
|---|---|---|
| market B1 | 11.0 / 16.7 | 94.3 / 141.7 |
| transit B1 | 10.8 / 16.7 | **107.5 / 208.3** |
| servers B1 | 11.9 / 16.7 | 96.2 / 150.0 |
| hydro B1 | 10.7 / 16.7 | 86.7 / 125.0 |
| labs B1 | 11.8 / 16.8 | 95.9 / 141.6 |
| core B1 | 10.8 / 16.7 | 80.5 / 116.7 |
| hydro B6 (forge) | 10.2 / 16.7 | 74.2 / 100.1 |
| market B6 (forge) | 10.8 / 16.7 | 78.3 / 108.4 |
| core B9 (grove) | 11.7 / 16.7 | 82.7 / 124.9 |

## Fix status (Phase B)

| # | Status | Commit | Before / after (`docs/screens/polish/`) |
|---|---|---|---|
| 1 | Fixed: loft normals recalculated; hero.glb, reef.glb and pearl.glb rebuilt with the same joints and bbox | 9a5b698 | fix1-* |
| 2 | Fixed: plum/maroon manta with coral edges; Poseidon in oxblood and bronze with a coral eye glow | dbb506a | fix2-* |
| 3, 8, 12, 15, 17 | Fixed (CSS) | 149783b | fix3-* |
| 7 | Fixed: the banner drops to 68% while a boss bar is up | 149783b | fix3-* |
| 4 | Fixed. Root cause: block side faces were only built from open cells, so a block beside a flooded cell, or taller than a neighbouring block, had a hole that showed the black clear colour | 9dede28 | fix4-block-face-*, fix4-block-step-* |
| 5 | Fixed: gold band under a marble abacus | 9dede28 | fix4-caps-* |
| 6 | Fixed in the shader: the per-cell tone fades to neutral near cell edges (no 512 px texture needed) | 9dede28 | fix4-forge-floor-*, fix4-grove-floor-* |
| 9 | Partly fixed: the radar and the aim reticle forced a synchronous layout every frame (about 10% of main-thread time in a busy fight). The rest is three.js skinning and matrix updates for about 50 animated actors (≈15% `updateMatrixWorld` + `multiplyMatrices`, ≈4% bone-texture upload); cutting that means animation LOD, a feature-sized change | 7f6f0ef | n/a |
| 14 | Fixed: `door_open` gain 0.191 → 0.76 (+12 dB, about −34 LUFS effective) | this commit | n/a |
| 13 | Left: both lines already peak near −2 dBFS, so `normalize(..., 'voice')` only reaches −22.3 / −22.6 LUFS. Raising them needs a limiter pass or a per-line gain in radio playback; neither is in the existing tools | none | n/a |
| 11 | Left as designed: the dark pieces are the CRATER scar's "gone" plates (holes knocked in the floor) shared by every strike, not a tint bug | none | n/a |
| 16 | Left: the frost cell edges are smoothed (9dede28); the white floes are the intended ice look | none | n/a |
| 10 | Needs new art (below) | none | n/a |
| 18 | Owner's call: re-record the coop-solo hashes at a83cdac. Every polish commit matches the a83cdac hashes recorded for this audit | none | n/a |

Throttled (4×) timings on this machine vary ±20% from run to run. The CPU profile is the reliable before/after measure: the forced-layout share went from ~10% to 0.

## Needs new art

1. **Temple versions of the station hazard props** (rack, console, cryo pod, heal tank, fridge, hazard crate). Prompt for a Codex model or texture run:
   > Low-poly game prop set for a top-down 90s anime underwater Greek temple: a fluted marble shrine cabinet with bronze grille (replaces a server rack, crackles with blue lightning), a bronze offering brazier on a marble plinth (replaces a console), an ice-filled glass amphora in a bronze cage (replaces a cryo pod), a carved marble fountain basin with glowing green water (replaces a healing tank), a bronze-banded cedar chest (replaces a hazard crate). Palette: weathered marble #c4d9c9, bronze #e6a84e, deep sea shadow #22475c; matte cel shading, thick ink outlines, readable from a 55° top-down camera, each prop fits a 1.5 m cube.

## Blocked by temple work

None. The temple work was committed (a83cdac) before Phase B started.
