# Floor-1 Slice (Phase 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Market floor B1 plays on a phone (iPhone 13 Pro, landscape) with our own art, models and
audio wherever floor 1 shows or plays them.

**Architecture:**
- **Images:** Codex workers started through Orca paint raw images with their built-in GPT Image.
  Each saves its exact prompt to `tools/_cache/prompts/<stem>.txt`.
- **Processing:** Python tools under `tools/` turn the raw images into game files and record
  provenance.
- **Models:** Blender scripts using `tools/blender/kit.py`.
- **Audio:** made with `tools/gen/run.py` jobs, checked by Gemini listening.
- **Code changes:** only where floor 1 needs them (names and text, boot atlases, mobile).

**Tech Stack:**
- Python 3.13 with Pillow and requests
- Blender 5.2.2
- ffmpeg
- TypeScript, three.js, Vite
- Node's built-in test runner (`npm test`) and stdlib unittest (`npm run test:tools`)

**Spec:** `docs/superpowers/specs/2026-12-11-hyokai-design.md` (incl. "Look lock").
**Survey:** `docs/superpowers/research/2026-12-12-floor1-survey.md`, cited as §N.
- Read a task's cited survey sections at task start. They hold the exact paths, frame lists,
  sizes and sound keys.

## Global Constraints

- Keep every internal id: foe kinds, gun ids, zone keys, prop and sign keys, radio ids, sound
  keys. Change only what players see or hear.
- No Hollowcore asset ever enters git. Every new file in `public/` is in `tools/provenance.json`
  with its sha.
- **Colour rules:**
  - teal is the hero's alone;
  - enemies glow coral-red, with off-white and rust-red enamel;
  - the world is cold blue and teal, with one accent per zone.
- **Textures:**
  - 1024² WebP plus a 512² `@half`, made with `save_webp_pair`;
  - no baked lighting, because brightness becomes bump;
  - walls are 3 m wide × 3.2 m tall, image bottom at the floor, clipped at 3 m;
  - floors repeat every 6 m.
- **Models:**
  - root `<kind>`, parts `<kind>_<part>` exactly as in `tools/glb/parts.py`;
  - COLOR_0 VEC4 with the alpha codes;
  - facing +Z, translation-only parts;
  - must pass `python -m tools.glb.check`.
- **Japanese text on signs** comes only from a checked string list rendered with an OFL font. The
  image model never paints text.
- **ElevenLabs budget for this phase:** ≤ 12k credits. Never buy anything.
- **Testing the slice:**
  - B1 depends on the run seed, so use `?debug&zone=market` and leave the seed logic alone;
  - Julius tests on an iPhone 13 Pro in landscape;
  - iOS has no Fullscreen API and ignores the manifest's orientation lock.

## Review Focus

1. **A texture or atlas the phone loads lacks its `@half`.** The phone then shows nothing or fails
   to boot. Every zone and prop texture written through `save_webp_pair` must have both files.
   Task 1 test.
2. **A wall layer tiled vertically.** A seam band would appear halfway up the wall and the bottom
   would no longer meet the floor. The layer rules must tile walls in x only. Task 1 test.
3. **A boot-critical file missing after the atlas trim.** Boot aborts. Market and transit B1 must
   load with 0 console errors. Task 7 Playwright check.
4. **AI-made or unchecked Japanese text on a sign.** The sign builder may render only strings from
   `tools/atlas/sign_text.json`. Task 4 test.
5. **Portrait on a phone.** It must show the rotate hint and stay playable; landscape hides the
   hint. Task 10 Playwright check at 390×844 and 844×390.

---

### Task 1: Zone texture processor

**Files:** Create `tools/tex/zone.py`, `tools/tests/test_zone.py`.

**Interfaces:**
- Consumes:
  - `make_tileable(img, axes)`
  - `save_webp_pair(img, out, size=, **prov)`
  - `record_codex.MODEL`
  - provenance
- Produces:
  - `LAYERS: dict[int, dict]` with `name` and `axes` in `"xy" | "x" | ""` for layers 0..12;
  - `process_zone(zone: str, *, layers=None, root=REPO) -> list[Path]`.
    - Reads `tools/_cache/raw/<zone>/<NN>.png` and the prompt
      `tools/_cache/prompts/<zone>_<NN>.txt`.
    - Writes `public/assets/tex/<zone>/<NN>.webp` plus `@half`.
    - Records each with source `codex-image`, the prompt, and ref `art/concept/zone_<zone>_v1.png`.
    - Skips layers with no raw file.

**Layer rules:**

| Axes | Layers |
|---|---|
| `x` (walls) | 0 wall, 4 cWall, 7 block, 8 wall2, 10 elev, 11 pillar |
| `xy` | 1 wallUp/cap, 2 floor, 3 ceil, 5 cFloor, 9 floor2, 12 blockTop |
| `""` (no tiling) | 6 door |

- [ ] **Tests:**
  - `test_wall_layers_tile_x_only`: axes of 0, 4, 7, 8, 10, 11 are `"x"`;
  - `test_floor_layers_tile_both`;
  - `test_door_not_tiled`;
  - `test_process_writes_pair_and_records_prompt`;
  - `test_missing_prompt_writes_nothing`;
  - `test_layers_without_raw_are_skipped`.

  Run `npm run test:tools`. Expected: they fail, then pass.
- [ ] **Commit:** `tools: zone texture processor with per-layer tiling rules`.

### Task 2: Market textures (12 layers)

**Inputs:** §2, `art/concept/zone_market_v1.png`, the existing `public/assets/tex/market/02.webp`.

- [ ] **Codex brief:** one worker paints the raw 1024+ px squares for layers 00, 01, 03–12 into
  `tools/_cache/raw/market/NN.png`. It attaches the zone keyframe and `02.webp` as references and
  saves the prompts.
  - **Every layer:** flat albedo, no lighting or perspective, Look-lock palette.
  - **Walls:** a straight-on elevation 3 m wide × 3.2 m tall, image bottom at the floor line, so
    the bottom 94% is what shows. Seamless left to right.
  - **Per layer:**

    | Layer | Content |
    |---|---|
    | 00 | stall wall: tiled lower wall, pipes, frost at the base |
    | 01 | wall-top cap from above: concrete slab with frost, rebar, ice crust (seen most) |
    | 03 | ceiling: pipes, conduits |
    | 04 | corridor wall: plain panels, cable trays |
    | 05 | corridor floor: grating with puddles |
    | 06 | door: heavy steel bulkhead with ice, one coral-red status light, full-frame |
    | 07 | cover block sides: stacked fish crates, foam boxes, ice |
    | 08 | flooded wall: tiles, waterline, algae glow |
    | 09 | flooded floor: dark wet tiles, standing water, glowing algae flecks |
    | 10 | lift shaft wall: industrial frame, caution stripes |
    | 11 | pillar: concrete column, kelp and frost |
    | 12 | block top: crate lids and tarps from above |

- [ ] **Process:**
  - run `python -m tools.tex.zone market`;
  - inspect the 3×3 previews (written by `process_zone` to `tools/_cache/preview/`);
  - retake at most once per layer.
- [ ] **In-game check:** Playwright at 844×390 on `?debug&zone=market`: walls, floor, blocks and
  door read correctly, the wall bottoms meet the floor, and there are 0 console errors. Commit the
  screenshot to `art/screens/` now that the market is ours.
- [ ] **Commit:** `market: 13 zone textures`.

### Task 3: Market prop textures

**Inputs:** §3 (which 8 prop layers market uses, their sub-rectangles, world sizes).

- [ ] **Guide images:** write `tools/tex/prop_guides.py`, which makes one guide PNG per used prop
  layer. Each sub-rectangle is outlined and colour-filled, with no text, so Codex knows where each
  prop's face lands.
  - Test `test_guide_marks_every_subrect`.
- [ ] **Codex:** paints the 8 prop layers over the guides, in Look-lock style.
- [ ] **Process:** `save_webp_pair` and provenance.
- [ ] **Check:** in game.
- [ ] **Commit:** `market: prop textures`.

### Task 4: Signs and floor decals

**Inputs:** §4 (10 sign frames, the atlas JSON format), §5 (11 decal frames).

- [ ] **Font:** download an OFL Japanese font (M PLUS 1 Code or Noto Sans JP, from Google Fonts or
  GitHub) to `tools/fonts/`, with its licence file.
- [ ] **Sign text list:** `tools/atlas/sign_text.json` maps each sign key to its Japanese text and
  English meaning; the devlog lists the translations.
- [ ] **Packer:** `tools/atlas/pack.py` packs frames into the existing atlas JSON format, kept
  identical to the original's.
- [ ] **Sign builder:** `tools/atlas/signs.py` composites the text onto backgrounds painted by
  Codex (no text in them) and packs them with `pack.py`.
  - Tests: `test_only_listed_text_is_rendered`, `test_atlas_json_matches_original_schema`,
    `test_frame_sizes_match`.
- [ ] **Decals:** Codex paints the 11 frames (puddles, frost, cracks, fish scales, cables, from
  above, transparent where needed); pack them.
- [ ] **Check:** in game.
- [ ] **Commit:** `market: signs and floor decals`.

### Task 5: Models — hero v1, warden, skitter, kite, gnat, 10 pickups

**Inputs:**
- §7;
- the Look-lock enemy table;
- concept sheets;
- original joint translations: run `tools/glb/read.py` on `.placeholder/public/assets/models/<kind>.glb`.

- [ ] **Hero v1:** update `tools/blender/hero.py` to `hero_sheet_v2`: chest regulator, harness,
  thigh holster, boot straps. Keep the joints and `HOLD`.
- [ ] **Enemies and pickups:** one script per kind, `tools/blender/<kind>.py`, for warden,
  skitter, kite and gnat, and `tools/blender/pickups.py` for all 10 `pk_*`.
  - The originals' joint translations and overall sizes are kept, so `FOES` hit sizes and
    `STRIDE` still fit.
  - Codex workers may write these in parallel, one kind each. Every brief requires:
    `tools.glb.check` passing, preview renders written to `art/previews/<kind>_*.png`, and the
    kit's API.
- [ ] **Checks:**
  - every GLB passes `python -m tools.glb.check <file> <kind>`;
  - inspect the previews;
  - Playwright: each enemy is visible and animates in game (`?debug`).
- [ ] **Commit:** one commit per model group.

### Task 6: HUD face atlas (28 frames)

**Inputs:** §6: cell 256, 8 columns, idle 0–7, hurt 8–13, low 14–21, grin 22–27, 2048×1024, no
`@half`.

- [ ] **Key images:**
  - cut neutral, fierce, hurt and grin from the `hero_faces_v2.png` cells;
  - Codex paints one more 2×2 sheet: blink, exhausted (low hp), exhausted-blink, and a pained
    grimace.
- [ ] **Atlas builder:** `tools/atlas/faces.py` builds the frames from the key images.
  - **idle:** neutral, gentle bob, one blink.
  - **hurt:** hurt with shake offsets and a red flash fading out.
  - **low:** exhausted with a slow bob and a blink.
  - **grin:** grin with a small scale pulse.
  - Writes `public/assets/atlas/faces.webp` and `faces.json` with the same schema.
  - Tests: `test_frame_layout_matches_original`, `test_json_schema`.
- [ ] **Commit:** `hud: MIO face atlas`.

### Task 7: Boot atlases and FX

**Inputs:** §12.

- [ ] **FX frames:** draw the 16 spark/zap impact frames and the 4 top-down fallback frames
  procedurally in `tools/fx/impacts.py` with Pillow (additive glow). Sparks are coral-red for
  enemy hits and teal for hero energy.
- [ ] **Slim the boot load:** change `src/render/assets.ts` and `src/main.ts` to load only our
  `fx` atlas instead of the 13 `world_*` pages. Make `topdown` optional and drop `?fps` mode and
  the `view_*` atlases.
- [ ] **Check:** Playwright on market and on transit B1 with 0 console errors, and hits show
  sparks.
- [ ] **Commit:** `render: own fx atlas, drop first-person boot atlases`.

### Task 8: Names, text and UI art

**Inputs:** §13, `tools/original-names.txt`.

- [ ] **Display names:**
  - title HYŌKAI;
  - hero MIO;
  - zones: Sunken Fish Market, Abyssal Line, Frozen Archive, Kelp Farm Vault, Cryo Ward, The
    Trench Heart;
  - guns: HARPOON, NEEDLER, ICEBREAKER, COIL LANCE;
  - abilities: EEL (arc), FLARE, ABYSS (overdrive);
  - boss KRAKEN QUEEN.

  Change them in `src/data/*.ts`, `src/ui/*.ts`, `src/game/game.ts` strings, `index.html` and the
  `package.json` name.
- [ ] **Radio script:** rewrite `src/data/radio.json` text for all ids in MIO's world, with the
  same ids and triggers.
- [ ] **UI art:**
  - **Codex:** title art (full and half) and the 4 ability icons;
  - **in code:** wordmark SVG, favicon SVG, apple-touch icon, og image and the implant SVGs, all
    in Look-lock style.
- [ ] **Checks:**
  - `python -m tools.check_ship` reports no name hits in src, index.html or README;
  - `tsc` passes;
  - Playwright on the title screen.
- [ ] **Commit:** `ui: HYŌKAI names, radio script and UI art`.

### Task 9: Floor-1 audio

**Inputs:** §8 (sound keys and variants), §9 (title, market, lift music), §10 (13 voice ids).

- [ ] **Jobs:** `tools/jobs/b1_sfx.json`, `b1_music.json` and `b1_voice.json`, each with a listen
  intent.
  - **Variants:** one per sfx key, two for very frequent shots (hornet, kestrel) and footsteps.
    Set the counts in `sounds.json` to match.
  - **Music:** title 60 s, market 90 s loop, lift 30 s.
- [ ] **Voices:** pick an ElevenLabs library voice for OPERATOR (calm adult) and one for MIO
  (young woman), each by a single cheap test line. Record the voice ids in `tools/jobs/voices.json`.
- [ ] **Run:**
  - check `credits()` before and after;
  - stop at 12k credits;
  - retake at most once per take marked RETAKE.
- [ ] **Commit:** `audio: floor-1 sfx, music and voice`.

### Task 10: Mobile polish and phone test

- [ ] **PWA:**
  - `public/manifest.webmanifest` (display standalone, orientation landscape, theme navy, icons);
  - in `index.html`: `apple-mobile-web-app-capable`, status-bar style, a `viewport-fit=cover`
    viewport and `env(safe-area-inset-*)` paddings on the HUD and touch layer.
- [ ] **Rotate hint:** a small portrait-only "rotate for best play" hint on touch devices that
  doesn't block play.
  - Test `rotateHint(width, height, device)` in `tests/`.
- [ ] **Picture setting:** reflections and shadows off, added to the settings menu.
- [ ] **Checks:**
  - Playwright at 844×390 and 390×844 with touch;
  - `npm run build` is expected to fail until Phase 4 replaces everything (the ship check), so
    the slice is tested with `npm run dev:lan`.
- [ ] **Julius:** plays `http://<pc-ip>:5173/?debug&zone=market` on the iPhone over the LAN and
  reports feel and frame rate. After the Student Pack, use private Pages for HTTPS and PWA tests.
- [ ] **Commit and devlog:** `mobile: PWA manifest, rotate hint, safe areas, low-power picture
  option`.
