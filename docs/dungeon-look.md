# Dungeon look: darker, taller, more textured

The owner asked for "a bit darker, the walls a bit taller, more dungeon vibes, similar vibes to Hades
perhaps, improve the texture of the map". Hades is a mood reference only: dramatic contrast, deep
shadow at room edges, warm and cold pools of light, tall walls framing each arena, rich floors. Nothing
was copied from it; HYŌKAI stays icy, underwater Greek-temple ruins under a frozen sea.

All changes are render-only. The look applies wherever a floor is drawn in the top-down view
(`wallH` set). Other screens, such as the title, keep the old post pass; only the Brightness setting
reaches them, and at its default of 100 % it changes nothing. Collision, line of sight and the baked
lightmap that gameplay samples (`sampleLight`) are untouched.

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
- Vignette: strength 0.42 → 0.60, starting nearer the centre (r² 0.05…0.62, was 0.14…0.8), set
  through `uVigR` only when the mood is on.
- Ember realm (floors 4–6): a low, slowly breathing lava glow spills over the room edges.

## Walls (`src/render/ruins.ts`, `src/world/mesh.ts`)

- The flooded rock between rooms rises from `SEA_LEVEL` 0.76 m to `RIM_H` 1.5 m (about 2×), so each
  room is framed like an arena. Raised blocks inside rooms are unchanged: their style's `blockH`
  (for example 1.0–1.2 m in the market stalls), capped at `TD_WALL_H` 3.0 m.
- **Nothing inside the active room is hidden.** The camera sits south of the player looking north
  (pitch 50°, 19.3 m up, 15.4 m back). `rimHeights()` keeps three kinds of rock at the old 0.76 m rim:
  - Every rock cell with open floor directly north of it: the camera-side wall of every room and
    corridor, the only wall that leans over the room it frames.
  - Every solid cell that keeps a room's region: the in-room pillars.
  - Every solid cell inside a room's rectangle: the corners cut off irregular rooms.

  A room's own east, west and north walls lean outward, away from its floor.
- Step faces close the joins between high and low rock. Columns, braziers, reefs, gardens and fish on
  the rock stand on the new height. Door gates are unchanged (3 m, the existing `wallH` scale).
  Wall signs (floors 7–9), wall props (lockers, vending) and the lift gate line up exactly as before:
  same height and place, now standing against a wall at least as tall as before.
- What remains is rock between rooms, seen at the side of the screen. A 1.5 m wall X metres to the
  side of the camera covers a strip of floor just beyond its far face. These widths were measured with
  the live camera; the visible half-width at the player's depth is 14.6 m at 844×390 and 10.8 m at
  1440×900:

  | X | old 0.76 m rim | 1.5 m wall |
  | --- | --- | --- |
  | 6 m | 0.25 m | 0.51 m |
  | 10 m | 0.41 m | 0.84 m |
  | 14 m | 0.57 m | 1.18 m |

  So at the edge of a phone screen, up to about 1.2 m of a neighbouring room or corridor sits behind
  the wall (0.6 m before), and the rightmost part of that is under the touch buttons anyway. Foes, the
  hero and bullets there keep their X-ray silhouettes through walls, which already existed. Floor
  telegraphs and pickups in that strip can be covered until the player moves toward them: the strip
  narrows as X shrinks and is gone once that room is the active one. No dynamic cut was added.

  The probe `occl-<zone>-844-*.jpg` puts a foe 0.4 m beyond such a wall and a pickup next to it, but
  it proves little. The spawned foe never shows in these shots, before or after; its room is not
  awake, so it seems to stay in its spawn-in state. The pickup is small and often under the touch
  buttons. Pickups have no X-ray silhouette, so one lying in that strip is covered until the player
  comes closer.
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
  the vignette loses 65 % of its strength there. Bullets, telegraphs, glows and pickups keep most of
  their strength (a bullet core near 1.3 keeps about 94 %), and all of it above 1.6.
- Actors (hero, foes, lit sprites) keep their old brightness while the world around them is darker,
  so contrast improves (`fight-*-after.jpg`). `actorTone()` (`ACTOR_TONE` in `shaders.ts`) does it,
  with `uActorK` = 1/expo, capped at 1.25:
  - Actors light themselves without the pool boost (`uLmActor` = 1/pool) or the dimmer ambient
    (`uAmbActor` = 1/amb), because both are for the floor.
  - A soft ceiling scales all three channels together above a peak of 0.75 (the peak tends to 1.05).
  - The lift is 1/expo where the post pass applies the exposure, and fades to 1 where it spares the
    pixel (peak 0.8…1.6).
  - The rim gets a little stronger (0.3 → 0.3 + 0.8 × (uActorK − 1)), and that extra takes the paint's
    hue.

  Before this, a flat `uActorK` lift multiplied the pool-boosted light, and the post pass spared the
  same bright pixels the exposure it was meant to cancel. In a lamp pool the kani's red ran far past 1
  and washed out to pale pink (`docs/screens/next/kani_lamp-*-before.jpg` / `-after.jpg`). With the
  mood off, nothing changes.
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

Measured at 1c10660. The one later code commit (b2b7680) only changes load-time wall heights and
one post uniform. The new cost is a few ALU ops and one noise fetch per world pixel, plus a one-off
chamfer pass when a floor loads. Quality tiers are unchanged: BATTERY and FAST still skip what they skipped before.

## Checks

All run at the final commit:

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
