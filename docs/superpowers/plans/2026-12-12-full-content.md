# Full Content (Phase 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace every Hollowcore asset the game still loads, so `npm run build` passes and all six zones plus the boss run on our own art and sound.

**Architecture:**
- Reuse the floor-1 pipeline unchanged:
  - Codex workers paint (`tools/_cache/raw/…`) and write Blender scripts;
  - `tools.tex.zone`, `tools.tex.props` and `tools.atlas.signs` process the paintings;
  - `tools.gen.run` makes and listens to the audio;
  - `tools.glb.check` gates the models.
- New code is limited to retiring originals the game no longer needs (Task 1) and one test per new rule.

**Tech Stack:** TypeScript, three.js r187, Vite; Python 3.13 tools; Blender 5.2; Codex (ChatGPT plan) for images; ElevenLabs Starter; Gemini free tier.

**Spec:** `docs/superpowers/specs/2026-12-11-hyokai-design.md` (Phase 4, Look lock).

## Global Constraints

- Keep every internal id (foe kinds, gun ids, zone keys, prop, sign, sfx and voice keys).
- Hollowcore's original art, audio, characters, names, story and radio script don't ship.
- Originals never enter git. Every file in `public/` must be in `tools/provenance.json` with a matching SHA (`python -m tools.check_ship`).
- Look lock:
  - **Teal is the hero's alone.** Enemies use off-white or rust-red enamel with coral-red glow.
  - World: cold blue and teal, with one warm or toxic accent per zone.
- Textures are flat albedo: no baked lighting, perspective or text. Walls tile in x only, with the image bottom at the floor.
- Models:
  - root named `<kind>`, parts named `<kind>_<part>`, joints copied from the original;
  - bounding box within about 10% of the original, `COLOR_0` on every mesh;
  - `python -m tools.glb.check` prints ok.
- Japanese text appears only from `tools/atlas/sign_text.json`, each string with its English meaning. The image model never paints text.
- Voices: OPERATOR is Eric (eleven_multilingual_v2), MIO is Sarah. Every line passes `speech_check` and `listen_speech`.
- Money:
  - never buy anything;
  - ElevenLabs stays inside the Starter credits (5,757 of 55,233 used at plan time);
  - Gemini stays on the free tier;
  - Codex runs on the ChatGPT plan only, with no purchase at its usage limit.
- Nothing is pushed or published: that is Phase 5 and needs Julius.

## Review Focus

1. **A zone that never ran in a test loads an original or a missing file.** The build check only
   sees the file list. Task 8 drives every zone with `?debug&zone=<key>` and logs placeholder hits
   and console errors; both must be 0.
2. **A sign key with no painted board.** The atlas builder falls back to a stand-in and nothing
   errors. Task 4 test `test_every_theme_sign_is_painted`.
3. **A foe model that passes the checker but reads wrong in play** (floating, sunk into the floor,
   gun far from the muzzle point). Task 5 eyeballs the previews and takes an in-game screenshot of
   each foe.
4. **An unverified audio file shipped as checked.** Gemini quota can run out mid-batch. Task 6
   reports any file that wasn't listened to by name, and the devlog never calls it checked.
5. **A dropped original that the code still requests.** That gives a 404 in production. Task 1 test
   `test_dropped_assets_not_loaded`.

---

### Task 1: Retire the originals the game no longer needs

**Files:**
- Modify: `src/main.ts:180` and `src/render/assets.ts:85-94`: remove the `topdown` atlas load.
- Modify: `src/data/sounds.json`: `n` goes to 1 for every key that still lacks files, except `lance`
  and `boss_hit`, which keep 2. That is 26 files to make instead of 36.
- Modify: `tools/dropped-assets.txt`:
  - `assets/atlas/world_*` (our `world.json` pages are `world_0`, so list the originals `world_1` to
    `world_12` exactly);
  - `assets/atlas/view*`;
  - `assets/atlas/topdown*`;
  - every sfx variant above its key's `n`.
- Test: `tools/tests/test_asset_lists.py`

- [ ] **Step 1: Write the failing tests**
  - `test_sounds_json_files_not_dropped`: for every key and every `i ≤ n`,
    `assets/audio/sfx/{key}_{i}.mp3` is not matched by the dropped list.
  - `test_dropped_assets_not_loaded`:
    - no dropped path's file name (for example `topdown.json`, `view_hornet_0`) appears in `src/`;
    - no page `file` in `public/assets/atlas/world.json` is dropped.
  - `test_build_list_is_all_ours`: every path in `asset-manifest.txt` that isn't dropped either
    exists in `public/` or is listed in `tools/_cache/phase4_todo.txt`.

    That todo list shrinks to empty by Task 8, where the test becomes a plain "exists".
- [ ] **Step 2:** `python -m unittest tools.tests.test_asset_lists -v`. Expected: FAIL, because
  `topdown.json` is referenced in `src/` and the dropped list is short.
- [ ] **Step 3:** Make the code and list edits above.
- [ ] **Step 4:** Run the tests: PASS. Also `npm test`, `npx tsc --noEmit`, and Playwright on
  `?debug&zone=market&touch`: 0 console errors, and no request for `topdown`.
- [ ] **Step 5:** Commit `assets: retire unused originals (first-person atlases, topdown, extra sfx variants)`.

### Task 2: Zone textures for transit, servers, hydro, labs and core (65 paintings)

**Inputs:**
- `art/concept/zone_<key>_v1.png`, plus the matching market texture as a style reference;
- the layer table and rules in the market brief (Phase 3 Task 2);
- the room styles in `src/data/themes.ts`.

- [ ] **Codex briefs:** one worker per zone, at most 2 running at once. Each paints the 13 layers
  (00 to 12) into `tools/_cache/raw/<key>/NN.png`, with prompts in `tools/_cache/prompts/<key>_NN.txt`.
  - Per-zone content follows the Look lock line:
    - **transit:** platform tile, yellow line, frozen rails, pressure-window wall;
    - **servers:** ice-encased racks, red torii shrine alcove (wall2);
    - **hydro:** kelp tank wall, gold-lamp ceiling, floor channels (floor2 water);
    - **labs:** white tile with frost, cryo-pod wall;
    - **core:** basalt floor, orange vent glow seams, reactor plating.
  - Layer 12 (block top) and layer 07 (block side) match each zone's block kind.
  - Wall layers have no wall-top cap.
- [ ] **Process:** `python -m tools.tex.zone <key>`. Look at every 3×3 preview; retake a layer at
  most once.
- [ ] **In-game:** Playwright 844×390 on `?debug&zone=<key>`. Walls meet the floor, there are 0
  console errors, and there are 0 placeholder hits under `assets/tex/<key>/`.
- [ ] **Commit:** one per zone, `<key>: 13 zone textures`.

### Task 3: The remaining 8 prop textures

Props: 06 rack, 08 ticket, 09 barrier, 10 plants, 11 cabinet, 12 electric, 14 pipe, 15 seat.
- [ ] **Brief:** follows the Phase 3 props brief. The prop code reads sub-rectangles of three
  textures, and the brief states each one's layout in words:
  - **barrier** (`src/world/props.ts:607-610`): lower band 0–0.2, slope 0.2–1, top strip
    0.02–0.1, end panel 0–0.3 × 0–0.55;
  - **seat** shell: 0.08–0.26 × 0.55–0.8;
  - **plants** leaf band: 0.4–0.6.
- [ ] **Pipe (14):** check its tiling axes against how `pipeMat` (`rep [1,1]` on a cylinder)
  wraps. Set `_AXES['pipe']` from that check, not by guess, and record a ruling.
- [ ] **Process:** `python -m tools.tex.props 6 8 9 10 11 12 14 15`, then look at the previews and
  check one zone that uses each prop in game.
- [ ] **Commit:** `props: 8 textures for the later floors`.

### Task 4: The 16 later-floor sign boards

Keys (now stand-ins): banner_a, banner_b, hazard, hydro_grow, hydro_tank, lab_bio, lab_clean,
lab_screen, screen_code, screen_core, screen_map, stencil, transit_exit, transit_map, transit_name,
transit_platform.
- [ ] **Step 1: Write the failing test** `test_every_theme_sign_is_painted` in
  `tools/tests/test_signs.py`:
  - every sign key used in `src/data/themes.ts` is under `signs` in `sign_text.json`;
  - `standins` is empty or absent.
- [ ] **Step 2:** Run it: FAIL, with 16 keys listed.
- [ ] **Step 3: Text:** add the 16 entries to `sign_text.json`.
  - Every Japanese string is a common, checkable word, with its English meaning in `en`. For
    example 出口 exit, 改札 ticket gate, 線路 track, 注意 caution, 冷凍保存 cryo storage, 培養槽
    culture tank, 立入禁止 no entry, 高電圧 high voltage.
  - Textless boards (stencil arrows, hazard stripes) get `lines: []`.
  - Sizes stay the stand-in sizes.
- [ ] **Step 4: Codex** paints the 16 blank boards, following the Phase 3 signs brief (the board
  only, no text).
- [ ] **Step 5:** Rebuild the atlas with `python -m tools.atlas.signs`. The test passes; look at the
  atlas view.
- [ ] **Step 6:** Commit `signs: 16 later-floor boards with set Japanese text`.

### Task 5: The 12 remaining foe models

Kinds: tick, spindle, ram (lineup a); doll, bulwark, lancer, sentry (lineup b); ox, mortar, auger,
brood (lineup c); matriarch (`foe_matriarch_v1`).
- [ ] **Codex workers:** one per kind, at most 3 at once.
  - Each brief is the Phase 3 model brief (`p3_model_common`) plus that kind's design line from
    the Look lock table and its concept sheet.
  - The worker writes `tools/blender/<kind>.py`, the GLB and three previews.
  - The matriarch keeps all 8 tentacles and 8 tail sections from its part list.
- [ ] **Gate for each kind** (I run it, not the worker):
  - `python -m tools.glb.check public/assets/models/<kind>.glb <kind>` prints ok;
  - joints match the original;
  - the bounding box is within 10%;
  - I look at the previews against the concept.
- [ ] **In-game:** spawn each kind in its zone and take a screenshot. It stands on the floor, its
  gun or muzzle lines up, and there are 0 console errors.
- [ ] **Commit:** one per kind, `models: <kind> (<design>)`.

### Task 6: Later-floor audio (26 sfx, 32 voice lines, 6 music tracks)

- [ ] **Jobs:**
  - `tools/jobs/p4_sfx.json`: the 24 keys, with prompts written using the
    `b1_sfx_retake.json` lessons. No "no voice" wording, since it summoned voices. Lengths are
    long enough that tails aren't cut.
  - `tools/jobs/p4_voice.json`: the 32 radio ids, built from `radio.json` text, `voices.json`
    speakers and briefs. `win_reply` is MIO.
  - `tools/jobs/p4_music.json`:
    - transit, servers, hydro, labs and core at 90 s;
    - boss at 90 s;
    - all of them say "steady energy so it loops", plus each zone's instrument colour.
- [ ] **Budget check before generating:** sum the estimates (sfx about 10 credits a second, music
  about 380 per 30 s, voice about 0.9 per character). Stop if used plus estimate is over 50,000.
- [ ] **Generate and listen:** `python -m tools.gen.run tools/jobs/<file>`.
  - Retake each failed take once.
  - If Gemini's daily quota runs out, the rest waits for the reset
    (`python -m tools.gen.run … --listen-only`). Name any file still unchecked.
- [ ] **Commit:** `audio: later-floor sfx, voice and music`.

### Task 7: Reframe the title art

The current title copies the original's composition: the hero seen from behind on a catwalk, the
boss looming at the centre.
- [ ] **Codex:** a new composition:
  - MIO in three-quarter front view, lit by her teal suit glow;
  - she walks a frozen platform toward the camera;
  - the sunken city's lanterns are behind her, and the kraken queen is only a red-eyed shadow in
    the ice on the right;
  - the left third stays dark for the menu.
- [ ] **Process:** `python -m tools.ui.ui_art`, the same pipeline as Phase 3, then rebuild the og
  card with `python -m tools.ui.og`.
- [ ] **Commit:** `ui: reframed title art`.

### Task 8: Whole-game verification and devlog

- [ ] **Empty the todo list:** `tools/_cache/phase4_todo.txt` is empty, and
  `test_build_list_is_all_ours` checks "exists".
- [ ] **Playwright, all six zones and the boss:**
  - check each zone at 844×390 with touch, via `?debug&zone=<key>`;
  - check the boss with `?debug&zone=core` plus teleporting to the boss room (`__hc`);
  - 0 placeholder hits (`X-Placeholder` response header) and 0 console errors;
  - one screenshot per zone in `art/screens/`.
- [ ] **Commands:** `npm run build` passes; `python -m tools.check_ship` is clean; `npm test`, the
  tool tests and `tsc` all pass.
- [ ] **Devlog:** Phase 4 entries (zones, models, audio, cost), then commit
  `devlog: full content`.
