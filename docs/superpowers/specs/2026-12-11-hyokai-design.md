# HYŌKAI design (approved 2026-12-11)

> Approved by Julius on 2026-12-11. Working title and names are proposals, finalised at concept-art time.


## Context
Julius wants a browser bullet-hell dungeon shooter that keeps Hollowcore's mechanics and design but
is set under the sea in icy water, with Japanese 90s-anime art. Hollowcore is Kevin Ngo's game:
github.com/kevintngo/hollowcore, MIT licence, TypeScript + three.js r187 + Vite.
- **Hero:** wears Julius's orange squid hat.
- **Controls:** phone first.
- **Assets:** made the way Kevin's video shows. GPT Image paints, ElevenLabs makes the sound,
  Gemini listens to the audio for checking, and Blender builds the 3D cast from Python scripts.
- **End goal:** a public, playable link plus a YouTube video about how it was made.

### Decisions Julius made (11 Dec)
- **Hero:** an anime diver/operative in a cold-water suit wearing the orange squid hat. The hat's
  tentacles hang like hair.
- **Movement:** you walk through flooded, half-frozen stations. No swimming, so every Hollowcore
  mechanic stays as it is.
- **Orientation:** landscape first (twin sticks). Portrait keeps working but gets less polish.
- **Purpose:** a YouTube video and a public link. We keep a process log, publish on GitHub Pages with
  clean git history, and credit Hollowcore.

## Approach: fork the MIT code and replace everything players see and hear
This is the only sensible way.
- **Rewriting from scratch** is months of work and adds nothing the fork doesn't give us.
- **Refactoring zone logic into data first** is cleaner but not needed for a reskin.

Rules for the fork:
- Keep every internal id: foe kinds, gun ids, zone keys, prop and sign keys, radio line ids. They
  are wired into file names, GLB node names, sfx/voice keys and gameplay branches.
- Change only what players see and hear: display strings and asset contents.
- Hollowcore's own art, audio, characters, names, story and radio script don't ship. Only the
  engine and mechanics code carries over, under MIT, with credit.

## Findings that shape the plan
I read `rig()` and the touch toggle myself. The rest comes from the code survey.
- **The repo has code and finished assets only.** The asset-making tools (fal scripts, prompts,
  Blender scripts, atlas packer, `@half` generator) are gitignored and absent, so we write our own.
- **What has to be replaced:**
  - 6 zones × 13 texture layers
  - 16 prop textures
  - wall-sign and floor-decal atlases
  - hero face atlas
  - 27 GLB models
  - 4 ability icons, title art, og image, favicons
  - 9 music tracks, 132 sfx files, 45 voice lines
- **Leftover first-person art:**
  - The `world_*` atlas (≈10 MB) and the `topdown` atlas are mostly first-person sprites but are
    still loaded at boot, and a failed load stops the game.
  - The top-down game only uses the `fx_spark` and `fx_zap` frames from them.
  - The `view_*` atlases load only with `?fps`.
- **Models** (`src/render/cast.ts` `rig()`, read myself):
  - No skins and no animation. Each named part becomes a bone, with only its translation copied.
  - Every mesh must have `COLOR_0`. Without it, `c.getX` throws and boot aborts.
  - Vertex alpha picks the material: ≤.25 unlit glow, .25–.6 metal, .6–.9 gloss, ≥.9 matte.
  - UVs and materials are thrown away.
  - Required format:
    - a root object named `<kind>` with parts named `<kind>_<part>`;
    - rotation and scale applied, origin of each part at its joint;
    - feet at y=0, facing +Z, hero about 1.94 m tall.
  - Each foe kind has a fixed list of parts that the pose code moves by name.
  - These numbers are tuned to the current models' sizes and must be re-checked against ours:
    - `HOLD` (gun grip and muzzle points) in `src/game/topdown.ts`;
    - `FOES` hit heights, half-sizes and radii in `src/data/defs.ts`;
    - `STRIDE` in `src/game/foes.ts`;
    - `GAIT` in `src/game/topdown.ts`.
- **Textures:**
  - The shader turns brightness into bump, so paintings must have no baked-in lighting.
  - Walls are 3 m wide × 3.2 m tall, with the bottom of the image at the floor.
  - Floors repeat every 6 m.
  - Layer 01 is the wall-top cap, which is what you see most from above.
  - Props use hard-coded sub-rectangles of their textures (`src/world/props.ts`).
- **Touch bug, verified:**
  - `setEnabled()` (`input.ts:189-191`) only shows the touch layer while `device==='touch'`.
  - Any keypress sets the device to mouse, and a gamepad hides the layer.
  - The hidden layer can't get the `pointerdown` that would switch touch back on.
  - Result: touch is gone until reload. A touchscreen laptop never gets touch controls at all.
- **Portrait camera:** about 4 cells wide versus about 8 in landscape. Ranged foes only act on
  screen. This is fine because we chose landscape first.
- **Performance on phones:**
  - Each frame draws the scene 3 times: shadow map, always-on planar reflection, main pass.
  - MSAA renders into a half-float target, and the final pass runs at full resolution.
  - Every character is 3 skinned meshes.
  - The HUD uses `backdrop-filter`.
  - The AUTO preset on touch already drops to the cheap settings and adjusts resolution on the fly.
- **Machine:**
  - Node 24.19, Python 3.13.7 with Pillow, numpy and requests
  - ffmpeg 9.0.2
  - Blender 5.2.2 at `D:/blender.exe`
  - gh logged in as JuliusDo1508
- **API keys:**
  - `ELEVENLABS_API_KEY` is set: Starter plan, about 54k of 55k credits left, refill around 25 Dec,
    no paid overage.
  - There is **no fal key and no Gemini key**.

## Proposed setting (working names; finalised at concept-art time)
- **Working title:** **HYŌKAI 氷海**, read *hyōkai*, meaning "frozen sea". A quick search found no
  game with this name.
- **Hero:** **KAI** (海, the "kai" of HYŌKAI), a young man. The operator talks to him over the radio.
  He replaced MIO, a young woman, when Julius made the hero male on 2026-12-12.
- **Place:** a sunken, half-frozen Japanese research city under polar ice. Subnautica-style
  bioluminescence, kanji neon, shrine and torii motifs, frost and kelp.

| zone key (kept) | new zone | hazard (mechanic kept) |
|---|---|---|
| market | Sunken Fish Market | water carries ARC |
| transit | Abyssal Line (seabed rail tunnel) | trains on the rails |
| servers | Frozen Archive (ice-crusted racks) | racks break and stun |
| hydro | Kelp Farm Vault | water + gel tanks (heal / gum up) |
| labs | Cryo Ward | cryo pods freeze foes |
| core | The Trench Heart (geothermal) | floor vents → **hydrothermal vents** |

- **Foes:** each one is redesigned *around its fixed part list*. Examples: kite = a manta drone with
  2 propellers, tick = a pufferfish bomb, spindle = an urchin turret, ram = a body, frame and wheel
  ice-sled, matriarch = a mechanical kraken whose 8 cables and 8 tail sections become tentacles.
- **Guns and abilities:** same mechanics, new display names; for example the hornet becomes a
  harpoon pistol and ARC becomes EEL.
- **Squid-hat tentacles:** the hero's part list has no hair part, so the tentacles would stay rigid.
  Add 4–6 `hat_t*` parts. `rig()` turns any extra node into a bone, so a small sway in the hero's
  pose code in `topdown.ts` can move them.
- **Japanese signs:** use a fixed list of checked strings, each with its translation in the devlog.
  Set them in a real OFL Japanese font and composite them onto sign backgrounds painted by GPT
  Image. The image model never paints the text, so nothing has to be proofread on YouTube.
- **Look:** keep the 2-tone toon shading and ink outline. Add small underwater touches: floor
  caustics in the world shader, `motes.ts` recoloured as marine snow and bubbles, new fog, mist and
  grade values per zone.

## Asset pipeline (new `tools/`, plain `requests` REST, no new Python dependencies)
- **Images:** `tools/gen/image.py` sends jobs (JSON: prompt, reference images, size, output path) to
  GPT Image on fal and writes a provenance log.
- **Audio:** `tools/gen/eleven.py` makes sfx, music and TTS jobs (JSON → mp3), then uses ffmpeg to
  trim and normalise to the original specs:
  - music: 44.1 kHz, 128 kbps, about −17 LUFS
  - sfx: 96 kbps mono
  - voice: 64 kbps mono, about −16 LUFS
- **Listening check:** `tools/gen/listen.py` uploads each take to Gemini. Gemini describes what it
  hears and compares it with what was asked for. Bad takes are queued for a retake.
- **Textures:** `tools/tex/`
  - make tileable (offset plus seam blend);
  - a 3×3 tiled preview that I look at myself;
  - WebP encode, plus the `@half` generator (**Julius writes this one**: about 15 lines of Pillow).
- **Atlases:** `tools/atlas/pack.py` packs wall signs, floor decals, fx and faces in the existing
  JSON formats.
- **Models:**
  - `tools/blender/<kind>.py` builds each model from primitives, with vertex colours and alpha codes,
    and exports a GLB. It runs headless:
    `D:/blender.exe -b --factory-startup --python …`.
  - `tools/blender/check_glb.py` checks names, `COLOR_0` RGBA, translation-only parts, feet at y=0,
    facing +Z and height. It also renders a toon preview.
- **Provenance and licence check:**
  - Every generator appends to `tools/provenance.json`: output path, SHA, model, prompt and
    reference images.
  - `tools/check_ship.py` passes only if all of these hold:
    1. Every file in `public/` appears in provenance with a matching SHA. This is an allow-list, so
       a re-encoded original fails it.
    2. No file matches the original repo's blob SHAs.
    3. `src/`, `index.html` and the README contain no original names (HOLLOWCORE, Rin, Matriarch,
       zone and gun names, and so on).
  - Original art that lives in code is also replaced:
    - the inline wordmark SVG and implant icon SVGs in `src/ui/screens.ts`;
    - the CSS palette in `src/ui/style.css`;
    - `public/favicon.svg`.
- **Concept art first:** about 12–15 concept paintings to lock the look. After that, almost every
  image request sends one of them along as a style reference.
- **Model ids:** look them up live from fal, ElevenLabs and Google, not from the video.

## Code changes (critical files)
- **Names and text:**
  - `src/data/themes.ts`: zone names, fog, neon, grade, music, signs.
  - `src/data/defs.ts`: display names and fit numbers.
  - `src/data/radio.json`: all 45 lines rewritten.
  - `src/data/sounds.json`: variant counts may drop to save credits.
  - On-screen text in `src/ui/screens.ts`, `src/ui/hud.ts`, `src/game/game.ts` (`PICK_TEXT`,
    banners, `CHAMPION ${kind}`).
  - `index.html` meta and URLs; the localStorage key in `input.ts`; favicon; README; `package.json`.
- **Rendering:**
  - `src/main.ts` and `src/render/assets.ts`: slim the boot-critical `world` atlas to our own fx
    frames, make `topdown` optional, and drop `?fps` mode and the `view_*` atlases.
  - `src/render/shaders.ts`: caustics. `src/render/motes.ts`: marine snow. `cast.ts`: ink, x-ray and
    spawn-cut colours.
  - `src/game/hazards.ts`: the drawn train look.
  - `src/world/props.ts`: prop kits and tints for new props such as kelp, ice blocks, coral and
    lanterns.
- **Mobile, landscape first:**
  - `src/input/input.ts`: fix the touch bug. Watch window-level touch `pointerdown` and ignore the
    mouse events browsers fake after a touch.
  - `src/ui/style.css`: landscape button reach and sizes.
  - Add a PWA manifest (`display: fullscreen`, `orientation: landscape`) for Add-to-Home-Screen,
    because iOS has no element fullscreen.
    - Android should honour the orientation lock. iOS support is unverified, so check it.
    - If iOS ignores it, portrait still plays and we show a small "rotate for best play" hint.
  - Add a picture setting that turns reflections and shadows off.
  - **Testing on a phone:**
    - Feel and frame rate: `vite --host` over the LAN.
    - PWA and fullscreen need HTTPS, which the LAN server isn't. Use private Pages if the plan
      allows it, otherwise a free Cloudflare quick tunnel (asking before installing `cloudflared`).

## Look lock (Phase 2, 2026-12-12)

The look is locked. Julius delegated the picks ("you decide").
- **Board:** `art/concept/look_board_v1.png`.
- **Sources:** every concept is in `art/concept/` and in provenance.

**Colour rules**
- **Hero:** navy suit, teal glow, orange squid hat. **Teal is hers alone.**
- **Enemies** (changed 2026-12-12: Julius found they all looked alike): each kind has **its own
  colour identity**, like the original cast. The table is in `tools/_cache/foe_colours.py`, for
  example a hazard-yellow warden, an orange skitter, a violet kite and a red-and-white sentry.
  - Shared cues: they glow hot **coral-red**, never teal; gunmetal joints; light frost on top.
  - The three commonest (skitter, warden, kite) also get a variant per zone with the same
    silhouette and new colours and add-ons (`foe_<kind>_v2.png`).
  - Models are written by Claude workers from now on, as in the original's making-of. The
    finished Codex-built ones get a Claude recolour pass, and provenance says so.
- **World:** cold blue and teal, with one warm or toxic accent per zone.

**Hero** (changed 2026-12-12: Julius made the hero male, KAI replacing MIO)
- `hero_sheet_v3.png`: KAI's front, three-quarter and back views. Same outfit and hat as MIO's sheet
  (`hero_sheet_v2.png`, kept for history); the model is rebuilt from v3.
- `faces_keys_kai_a.png` and `faces_keys_kai_b.png`: the HUD portrait keys.
- **Voices:** the operator is an older man close to Hollowcore's (Brian); KAI is a young man (Liam).
  The reasons and measurements are in `tools/jobs/voices.json`.

**Weapons** (`guns_v1.png`)

| gun | design |
|---|---|
| hornet | harpoon pistol |
| kestrel | needle SMG with a teal dart drum |
| breaker | frost-finned double-bore scatter gun |
| lance | coil lance with three copper rings |

The lengths on the sheet are loose. The models keep the `HOLD` grip and muzzle points.

**Zones** (`zone_<key>_v1.png`): each keyframe guides that zone's 13 texture layers, props and lights.
- **market:** amber lanterns in teal fog, tarp stalls, fish crates, arcing puddles.
- **transit:** platform with a yellow line, frozen rails, a pressure window onto the deep sea.
- **servers:** racks encased in ice, a red torii shrine alcove.
- **hydro:** green kelp tanks, gold lamps, floor channels.
- **labs:** cryo pods, surgical lamps, frost over white tile.
- **core:** basalt floor, orange hydrothermal vents, black smokers, reactor.

**Enemies**: each design is built around the fixed part list for its kind.

| kind | design | sheet |
|---|---|---|
| warden | hard-hat diving-suit android, rifle | `foe_warden_v1` |
| skitter | crab drone with a front circular saw | `foe_skitter_v1` |
| kite | manta drone with wingtip rotors, gun pod | `foe_kite_v1` |
| matriarch | kraken queen: android torso, 8 tentacles (the sheet shows 6; the part list rules), cable hair, 3 pod-arm pairs | `foe_matriarch_v1` |
| gnat | flying-fish drone | lineup a |
| tick | pufferfish bomb on 6 crab legs with a warning lamp | lineup a |
| spindle | floating urchin, collar ring, 3 claw arms | lineup a |
| ram | monowheel ice-sled with ram teeth | lineup a |
| doll | jellyfish-geisha android with a translucent 6-panel bell skirt | lineup b |
| bulwark | riot diver with a submarine-hatch shield and arm cannon | lineup b |
| lancer | narwhal-horn sniper diver with a harpoon rifle | lineup b |
| sentry | lighthouse turret with two barrels | lineup b |
| ox | anglerfish mech: inner and outer jaw, lure lamp, cannon arm | lineup c |
| mortar | sea-spider walker with a mortar tube | lineup c |
| auger | drill-nose lobster burrower | lineup c |
| brood | clam-shell tracked carrier that releases the gnats | lineup c |

## Phases and checkpoints (Julius approves before each paid phase)
0. **Setup ($0).**
   - Shallow-clone into `D:\Claude\Browser Game\1st game`, start fresh git history, run
     `npm install`, confirm `npm run build` and the dev server work.
   - Save this design as `docs/superpowers/specs/2026-12-11-hyokai-design.md` and write the detailed
     task plan.
   - Start `docs/devlog.md` for the video.
   - **Originals never enter git.** From the first commit, the original `public/assets` live only in
     a gitignored `.placeholder/`. A dev-only Vite middleware serves a placeholder whenever our own
     file doesn't exist yet, and `npm run build` fails if any placeholder would be used. That keeps
     git history clean, so the repo can later go public as it is.
   - Check whether Julius's GitHub plan allows Pages on a private repo (the free plan doesn't; the
     Student Pack's Pro does).
   - **Julius:**
     - create a fal.ai account and add about $20 credit, then set `FAL_KEY`;
     - create a free Gemini key in AI Studio, then set `GEMINI_API_KEY`;
     - play the live original on his phone in both orientations and report the phone model and how
       smooth it feels.

     I never buy anything.
1. **Pipeline spike (about $1, about 1k ElevenLabs credits).**
   - The spike model is MIO's head plus the squid hat, taken through Blender, GLB, the game, and a
     screenshot at phone-landscape size. This also checks that `COLOR_0` alpha survives Blender
     5.2's exporter.
   - Generate one tileable texture, one sfx, one 30 s music test (confirms Starter can use the Music
     API and the real credit rate), and run one Gemini check.
   - **Measure real fal cost:** one 1024² texture and one edit with a reference image. Then set the
     quality tier per asset type: low or medium for tiling textures and 512² props, high only for
     concept art, title and hero. Re-estimate the total against the cap.
2. **Look lock (about $3).**
   - Concept art: hero with the squid hat (from Julius's avatar image), 6 zones, key foes, guns, and
     a palette/style sheet.
   - **Julius picks.**
3. **Floor-1 slice (about $8–12, about 10–12k credits).**
   - The market zone pinned with all 13 textures and its props, signs and decals.
   - MIO's model and face, warden, skitter and kite, pickups.
   - Their sfx, the title and market music, the intro radio lines.
   - The touch fix, landscape polish and a phone performance pass.
   - **Julius plays it on his phone** over the LAN. Review cost and feel.
4. **Full content (about $25–35, about 35k credits, running into the 25 Dec refill).**
   - The other 5 zones, the 12 remaining foes, the boss, all sfx, music and voice, UI art and
     icons.
   - ElevenLabs priority when credits get tight: voice → core sfx → music → retakes.
5. **Polish and publish.**
   - Balance re-check, mobile QA, licence check passes.
   - Make the repo public and deploy on GitHub Pages with the existing workflow.
   - README with MIT and Hollowcore credit. Capture trailer footage and finish the devlog.

**Measured in phase 1 (2026-12-11), replacing the fal estimate below:**

| Asset | Route | Measured unit cost | Whole game (estimate, with ~50% retakes) |
|---|---|---|---|
| Images (~140 + retakes ≈ 210) | Codex built-in GPT Image (ChatGPT plan) | $0 API; limited by the plan's usage | $0 |
| Images, fallback | Google Nano Banana 3 (needs billing on) | $0.0336 at 1K, $0.0504 at 2K | ≈ $7–11 |
| SFX (132 keys) | ElevenLabs sound effects v3 | ≈ 10 credits per second (8 for 0.8 s) | ≈ 2–3k credits |
| Music (9 tracks × 60–90 s) | ElevenLabs music v2.5 | ≈ 380 credits per 30 s | ≈ 7–10k credits |
| Voice (45 lines) | ElevenLabs eleven_v3 | not measured yet (≈ 1 credit per character) | ≈ 4–7k credits |
| Listening | Gemini 4 Hydrogen | free tier | $0 |

ElevenLabs total ≈ 13–20k credits of the ~53k left: comfortable. The fal cap below no longer applies.

**Spend cap:** about $50 on fal in total. It rests on the real unit cost measured in phase 1 (search
results ranged $0.01–$0.41 per image), so it is re-checked at each checkpoint. ElevenLabs stays within
the Starter credits. Gemini stays on the free tier.

## Verification
- **Every build:** `npm run build`, which runs `tsc --noEmit` and Vite, has to pass.
- **Playwright:** load the dev server and check the console for errors. Take screenshots at desktop
  size and at phone landscape (844×390) and portrait (390×844) with touch emulation. Drive one floor
  through `?debug`.
- **Models:** `check_glb.py` passes for every model, and the toon preview renders in Blender.
- **Textures:** the 3×3 tiled preview is inspected. All `@half` files exist; on touch only those
  load.
- **Audio:** each file gets a Gemini verdict plus loudness from ffmpeg `ebur128`; failures get
  retaken.
- **On a real phone:** Julius plays over the LAN, and over HTTPS for the PWA checks. Checks: holds
  about 60 fps on AUTO, touch survives a keyboard or gamepad press, the PWA launches in landscape
  (Android; iOS as verified).
- **Before going public:**
  - `npm run build` passes with no placeholders in use.
  - `check_ship.py` passes all three checks.
  - `trailer/` was never copied.
  - LICENSE and THIRD_PARTY_NOTICES are kept, with the credit added.

## Risks / honest notes
- **This is big.** Expect several sessions. The 13 room-texture sets and 17 character models are
  the bulk of the work.
- **ElevenLabs credits are a hard limit.** Fewer variants per sfx key and shorter music loops (60–90
  s) are the levers.
- **Making parts in Blender from code** gives the same chunky-figure look as Hollowcore. Expect
  iteration on the hero's face and hat.
- **The video should credit Hollowcore as the code base.**
