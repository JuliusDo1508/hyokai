# Dungeon look: darker, taller, more textured

The owner asked for "a bit darker, the walls a bit taller, more dungeon vibes, similar vibes to Hades
perhaps, improve the texture of the map". Hades is a mood reference only: dramatic contrast, deep
shadow at room edges, warm and cold pools of light, tall walls framing each arena, rich floors. Nothing
was copied from it; HYŌKAI stays icy, underwater Greek-temple ruins under a frozen sea.

All changes are render-only and apply to the top-down view (`wallH` set). Collision, line of sight and
the baked lightmap that gameplay samples (`sampleLight`) are untouched.

## Before / after

Same seed (4242), same position, same frame count. `docs/screens/dungeon/<name>-before.jpg` and
`-after.jpg`; the `-844` files are phone landscape 844×390 with touch controls.

| Shot | 1440×900 | 844×390 |
| --- | --- | --- |
| Drowned Agora, B1 | `market-*.jpg` | `market-844-*.jpg` |
| Tidal Causeway, B1 | `transit-*.jpg` | `transit-844-*.jpg` |
| Frozen Archive, B2 | `servers-*.jpg` | `servers-844-*.jpg` |
| Temple of Tides, B3 | `hydro-*.jpg` | `hydro-844-*.jpg` |
| Ember realm, B5 (braziers) | `ember-*.jpg` | `ember-844-*.jpg` |
| Grove realm, B7 / B8 | `labs-*.jpg`, `core-*.jpg` | `labs-844-*.jpg`, `core-844-*.jpg` |
| Busy fight, 25 spawned foes plus the lockdown wave | `fight-*.jpg` | `fight-844-*.jpg` |
| Wall occlusion probe (see Walls) | | `occl-<zone>-844-*.jpg` |

The best pairs: `market`, `ember` and `fight` at 1440×900, and `fight-844`.

Reproduce with Playwright on `NODE_PATH`, Chrome and a dev server:
`PORT=<port> node tools/dungeon-shots.cjs <tag> [shots|occl|perf|all]` (env `ZONE=<label>` for one shot).

## Lighting (`src/data/themes.ts`, `src/render/renderer.ts`, `src/render/shaders.ts`, `src/world/lightmap.ts`)

Each zone has a `mood` in `themes.ts`. All six zones get darker but keep their own colours:

| Zone | amb | expo | sea | edge | pool |
| --- | --- | --- | --- | --- | --- |
| market | 0.50 | 0.82 | 0.62 | 0.60 | 1.25 |
| transit | 0.50 | 0.80 | 0.58 | 0.62 | 1.30 |
| servers | 0.55 | 0.84 | 0.50 | 0.58 | 1.25 |
| hydro | 0.48 | 0.80 | 0.58 | 0.64 | 1.30 |
| labs | 0.45 | 0.82 | 0.62 | 0.60 | 1.25 |
| core | 0.48 | 0.80 | 0.56 | 0.66 | 1.35 |

- **amb** scales the ambient fill (`uAmbient` = theme ambient × 1.6 × amb; it was × 1.6).
- **expo** is the exposure before tone mapping (`uExpo` in the post pass). Pixels brighter than about
  0.8 are spared, so they are untouched at 1.6 and above (see Readability).
- **sea** dims the flooded rock around the rooms, and the ruins on it (`ruinsDim` = sea × 0.88). Rock far
  from a room falls further, to 38 % at depth 2.6.
- **edge**: room-edge falloff. `wallDistance()` (a two-pass chamfer over the lightmap grid) gives each
  texel's distance to the nearest wall. Within 3.6 m of a wall the lightmap's AO channel is multiplied by
  `1 − edge × (1 − smoothstep)`. The floor then takes `mix(1, ao, 0.9)`, so walls and corners sink into
  shadow.
- **pool** scales the baked lamp light (rgb) so lamp pools stand out. Floors and walls outside any pool
  fall to `uPoolLo` = 0.34 of their lit value. Inside a pool (lamp luminance over 0.06…0.85,
  live lights included) they keep full value. Inside pools the surface also takes back 38 % of the
  lamp's hue at the same luminance, so warm braziers and cold crystals read as coloured light.
- Vignette: strength 0.42 → 0.60, starting nearer the centre (r² 0.05…0.62, was 0.14…0.8).
- Ember realm (floors 4–6): a low, slowly breathing lava glow spills over the room edges.

## Walls (`src/render/ruins.ts`, `src/world/mesh.ts`)

- The flooded rock tops that frame each room rise from `SEA_LEVEL` 0.76 m to `RIM_H` 1.5 m (about 2×).
  Raised blocks stay at `TD_WALL_H` 3.0 m.
- **Nothing is hidden on the camera side.** The camera sits south of the player looking north (pitch
  50°, about 19 m up), so only a wall with open floor directly north of it can lean over the play area.
  `rimHeights()` keeps those cells at the old 0.76 m rim and raises every other rock cell. Step faces
  close the joins between high and low rock. Columns, braziers, reefs, gardens and fish on the rock
  stand on the new height. Door gates are unchanged (3 m, the existing `wallH` scale).
- East/west walls lean outward from the screen centre. Over a neighbouring room or corridor to the
  side, a 1.5 m wall covers about 1.5 × X / 18 m of floor beyond it, where X is its sideways distance
  from the camera. That is about 0.8 m at 10 m and 1.5 m at the far edge of a phone screen; the old
  0.76 m rim covered half of that. Foes, the hero and bullets keep their X-ray silhouettes through
  walls, which already existed. The probe in `occl-<zone>-844-*.jpg` puts a foe and a pickup against
  the far side of such a wall 9–12 m to the side; both stay visible in every zone. Floor telegraphs
  there could lose that strip. No dynamic cut was added, because the probe showed no real loss.
- Shading: a contact shadow where wall meets floor (38 % → 100 % over the first 0.75 m). Tall faces
  darken by up to 35 % toward the top (0.9…2.4 m). The stone lip on the rock top is at 82 %. A third
  gilded coping band is at 1.36 m. Water stains run down from the coping (noise streaks, 72…114 %).

## Materials (`src/render/shaders.ts`, world fragment, top-down floor branch)

No new images. The top-down floor is mostly procedural, with the zone texture adding luminance detail:

- Flagstones instead of a flat repeat: each 1.5 m slab gets its own tone (±14 %) and a worn bevel
  (up to −16 %). The ember and grove realms have their own slab pattern, so they get 35 % of this.
- Grout grime: up to −40 % in the joints, scaled by (1 − ao), so it thickens toward walls and corners.
- Already present, kept: anisotropy 8 on the zone textures (`assets.ts`), the luminance bump
  (`uBump`/`uRelief`), wet patches with planar reflections, caustics, and frost in the Frozen Archive.

## Readability (`src/render/shaders.ts`, `src/render/cast.ts`)

- Exposure and vignette spare bright pixels: exposure blends back to 1 for source peaks 0.8…1.6, and
  the vignette loses 65 % of its strength there. Bullets, telegraphs, glows and pickups keep full
  strength against the darker floor.
- Actors (hero, foes, lit sprites) get `uActorK` = 1/expo, capped at 1.25, plus a little more rim
  (0.3 → about 0.3 + 0.8 × (uActorK − 1)). They keep their old brightness while the world around them
  is darker, so contrast improves (`fight-*-after.jpg`).
- The HUD is untouched.

## Brightness setting (`src/input/input.ts`, `src/ui/screens.ts`, `src/main.ts`, `src/ui/style.css`)

SETTINGS → BRIGHTNESS, 60–180 %, default 100 % (the dark look above). It is saved with the other
settings and applied at startup and on change. The value b splits into exposure × √b and a gamma of
1/√b after tone mapping. A higher setting opens the shadows without clipping glows, and 100 % changes
nothing. On screens under 420 px high the settings rows are packed 4 px apart instead of 12 px, so BACK
stays on screen at 844×390 (it fit exactly before the extra row).

## Performance

Busy fight: market B1, 25 spawned foes plus the lockdown wave (42–53 alive), firing, 200 frames
timed per run, `step()` plus a 1-pixel `readPixels` to wait for the GPU. AMD Radeon 860M (ANGLE D3D11),
Chrome. Mean ms per frame, the steady runs (2 and 3) of three sessions each, baseline `main` at
0bd5882 vs this branch:

| Run | main | this branch | change |
| --- | --- | --- | --- |
| 844×390, AUTO (SHARP on desktop) | 8.61 | 8.42 | −2 % (noise) |
| 1440×900, AUTO | 12.07 | 12.05 | 0 % |
| 844×390, FAST (the tier AUTO gives phones) | 7.77 | 7.67 | −1 % (noise) |

The new cost is a few ALU ops and one noise fetch per world pixel, plus a one-off chamfer pass when a
floor loads. Quality tiers are unchanged: BATTERY and FAST still skip what they skipped before.

## Checks

- `npx tsc --noEmit`, `npm test` (47 pass), `npm run build`, `python -m tools.check_ship` (clean).
- Single-player gameplay is unchanged. `tools/coop-solo.cjs` (now takes `GAME_URL`) gives exactly the
  same four state hashes on this branch as on `main` 0bd5882. Both differ from the hashes stored in
  the script, which date from 7574ff8, so its assert fails on `main` as well.
- Co-op: `tools/coop-browser.cjs` passes against this branch (host plus two joiners, relic sync, revive,
  lift, departures, host loss).

## Needs repainting

The zone textures were painted for the old first-person look of a sunken Japanese city: grates, pipes,
tactile strips, server racks, kelp tanks, a furnace. Top-down, the floor shader keeps 45 % of the floor
texture's colour and all of its luminance. Walls and raised blocks keep only luminance (24 %) under
procedural stone. So the shapes in these paintings still show as bright and dark lines, and modern
details fight the temple-ruin read. The ceilings (03–05), door (06), lift (10) and walls (00, 01, 08)
are invisible or nearly so top-down and need nothing.

Repaint these, per zone, with `python -m tools.tex.zone <zone> 2 9 12 7` after the raw PNGs land in
`tools/_cache/raw/<zone>/NN.png` (prompts go in `tools/_cache/prompts/<zone>_NN.txt`):

| File | Layer | Why |
| --- | --- | --- |
| `public/assets/tex/<zone>/02.webp` | floor | the main surface you see; transit's yellow tactile cross, hydro's grate grid and servers' tile grid show through as lines |
| `public/assets/tex/<zone>/09.webp` | floor2 (flooded rooms) | same, smaller issue |
| `public/assets/tex/<zone>/12.webp` | blockTop | the tops of raised blocks, big and right under the camera: server-rack pipes, kelp grates, lab panels, core grates |
| `public/assets/tex/<zone>/07.webp` (optional) | block side | hydro's kelp tank and core's furnace window glow through the stone |

Shared prompt header, as in the existing prompts:

> Use case: stylized-concept. Asset type: seamless square raw albedo game texture viewed straight
> down, for HYOKAI, drowned Greek temple ruins under a frozen sea. Input images: Image 1 is the zone
> concept for materials and mood; Image 2 is a finished floor texture for the muted painted 1990s
> Japanese anime background style, value range and detail scale, not its colours. Flat albedo only,
> perfectly even shadowless lighting; no highlights, reflections, shadows, ambient occlusion or
> vignette. Mid-dark values, low-to-medium contrast, detail spread evenly with no focal point. Seamless
> on all four edges, orthographic, no perspective or framing. No text, letters, numbers, kanji, logos,
> symbols or signage. Square canvas, 2048 × 2048 or the largest square available.

Per layer (append to the header; put the zone palette from the table below where it says {palette}):

- **02 floor**: "Layer 02: temple courtyard floor seen from directly above. Exactly 2 × 2 large worn
  flagstones filling the canvas (each slab is one quarter, joints exactly at the half and at the
  edges), so the slabs line up with a 1.5 m tile grid in game. Slightly uneven slab tones, rounded
  chipped edges, hairline cracks, fine pitting, a little silt and frost settled in the joints. No
  grates, drains, pipes, painted lines, tactile strips or modern tiles. {palette}"
- **09 floor2**: as 02, plus "waterlogged: darker damp slabs, a thin film of silt, small barnacle and
  algae specks along the joints."
- **12 blockTop**: "Layer 12: the flat top of a fallen marble temple block or plinth seen from
  directly above. One continuous weathered stone surface with a carved border 6 % in from every edge
  (a simple Greek key or plain double fillet), shallow erosion pits, a few hairline cracks, faint frost
  bloom. No vents, grilles, cables, panels, plants or machinery. {palette}"
- **07 block (optional)**: "Layer 07: straight-on side face of a marble temple block, 3 m wide,
  repeating left to right only. Ashlar courses of large cut stone, worn arrises, a thin gilded band
  near the top, silt and frost concentrated at the bottom edge. No windows, tanks, glowing panels or
  machinery. {palette}"

| Zone | {palette} |
| --- | --- |
| market (Drowned Agora) | Cold blue-grey and muted teal marble, tiny rust and amber flecks; no bright cyan. |
| transit (Tidal Causeway) | Pale weathered limestone, grey-green, salt-white veining; no yellow. |
| servers (Frozen Archive) | Ice-blue white marble under a thin frost crust, steel-grey veins. |
| hydro (Temple of Tides) | Green-grey marble, dark algae in the joints, sea-glass green accents. |
| labs (Cryo Ward) | Pale blue-white marble with faint grey veining; keep values mid-dark, not white. |
| core (Trench Heart) | Dark basalt and charcoal marble, faint ember-orange hairline veins. |

The ember and grove realms rebuild colour from the texture's luminance, so the value structure (slab
joints, cracks, bevels) matters more than the hue.
