# HYŌKAI Phase 0–1: Tooling and Pipeline Spike Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the asset tooling (provenance, ship check, textures, GLB check, Blender kit, API clients), then prove one of each asset type end to end in the running game: a hero model with the squid hat, a tileable texture, an SFX, a music test and a Gemini listening pass. Along the way, measure the real costs.

**Architecture:** `tools/` is a Python package with no new dependencies (requests, Pillow and numpy are already installed; tests use stdlib `unittest`). Generators write into `public/` and record every output in `tools/provenance.json`. Blender runs headless from `tools/blender/*.py`. Game code changes are limited to the hero id rename and the hat sway.

**Tech Stack:** Python 3.13 (requests, Pillow, numpy, unittest) · Blender 5.2.2 (`D:/blender.exe`, glTF exporter 5.2.40) · ffmpeg 9.0.2 · TypeScript, three.js r187 and Vite (existing game) · fal (GPT Image) · ElevenLabs REST · Gemini REST.

**Spec:** `docs/superpowers/specs/2026-12-11-hyokai-design.md`

## Global Constraints

- **Internal ids stay.** Foe kinds, gun ids, zone keys, prop and sign keys and radio line ids keep
  their names. **One exception, decided here:** the hero kind `rin` becomes `hero`. It is a
  character name and appears in only 3 places.
- **No original asset in git.** Originals live in gitignored `.placeholder/public/`. `npm run build`
  refuses while any path in `tools/asset-manifest.txt` is neither in `public/` nor listed in
  `tools/dropped-assets.txt`.
- **No new dependencies.** Python uses stdlib plus requests, Pillow and numpy. Tests run with
  `python -m unittest discover -s tools/tests -t .` from the repo root.
- **Textures:** lossy WebP, no alpha, 1024² plus a 512² `<name>@half.webp`. No baked-in lighting.
  - Walls (layers 00, 04, 07, 08, 10, 11) tile horizontally only, and the image bottom is the floor.
  - Floors and caps (01, 02, 03, 05, 09, 12) tile both ways.
- **GLB rules:**
  - The root node is named `<kind>`; every other node is named `<kind>_<part>`.
  - Nodes carry translation only: no rotation, and scale 1.
  - Every mesh primitive has `COLOR_0` as `VEC4`.
  - Feet at y = 0 (nothing below −0.004). The model faces +Z.
  - The hero is about 1.94 m tall.
  - Vertex alpha codes: glow 0.2, metal 0.5, gloss 0.75, hair 0.95, matte 1.0.
- **Audio:** MP3, 44.1 kHz.
  - Music: 128 kbps stereo, −17 LUFS.
  - SFX: 96 kbps mono, peak −4 dBFS.
  - Voice: 64 kbps mono, −16 LUFS.
- **Provenance:** every generated file in `public/` gets a `tools/provenance.json` entry (path, git
  blob SHA, source, model, prompt, refs, cost) **only after** the file is fully written.
- **Model ids** (fal, ElevenLabs, Gemini) are looked up live at implementation time and never taken
  from the video.
- **Secrets:** keys come only from environment variables. They never appear in files, logs or
  provenance.
- **Spend cap for this plan:** about $1 on fal, about 1.5k ElevenLabs credits, Gemini on the free tier.
- **Commits:** every message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  Nothing is pushed.

## Review Focus

1. **Blender exports `COLOR_0` as `VEC3` or drops it** (exporter setting). The game would lose
   material codes or abort boot. `check_glb` must flag it (Task 3 test).
2. **A part with unapplied rotation or scale.** The skeleton copies only translation, so the pose
   breaks. `check_glb` must flag it (Task 3 test).
3. **A texture written without its `@half`.** Touch devices load only the half-size files, so the
   texture would be missing on phones. `save_webp_pair` must always write both (Task 2 test).
4. **An API error or timeout mid-job.** It must leave no partial output file, no provenance entry,
   and no key in any log (Task 5 tests).
5. **The project path contains spaces** (`D:/Claude/Browser Game/1st game`). Every ffmpeg and Blender
   call must use argument lists, never shell strings (Task 5 test on a path with a space).

---

### Task 1: Tools package, provenance and ship check

**Files:**
- Create: `tools/__init__.py`, `tools/lib/__init__.py`, `tools/tests/__init__.py`
- Create: `tools/lib/hashing.py`, `tools/lib/provenance.py`, `tools/check_ship.py`, `tools/original-names.txt`
- Modify: `package.json` (scripts)
- Test: `tools/tests/test_provenance.py`, `tools/tests/test_check_ship.py`

**Interfaces:**
- Produces:
  - `blob_sha(data: bytes) -> str`: the git blob SHA-1, `sha1(b"blob %d\0" % len(data) + data)`.
  - `provenance.record(path: Path, *, source: str, model: str | None = None, prompt: str | None = None, refs: Sequence[str] = (), cost_usd: float | None = None, credits: int | None = None, notes: str | None = None, root: Path = REPO) -> dict`
    - Upserts the entry keyed by the POSIX path relative to `root/public`.
    - Stores `sha` = `blob_sha(file bytes)` and `created` as an ISO date.
  - `provenance.load(root: Path = REPO) -> dict[str, dict]`.
  - `check_ship.check(root: Path) -> list[str]` returns human-readable problems; an empty list means
    shippable. CLI: `python -m tools.check_ship`, which exits 1 on problems.

- [ ] **Step 1: Write failing tests.**
  - `test_blob_sha_matches_git`: `blob_sha(b"hello\n") == "ce013625030ba8dba906f756967f9e9ca394464a"`.
  - `test_record_upserts_and_hashes`: record a temp file twice with different `prompt`. Expect one
    entry whose `sha` equals `blob_sha` of the content and whose `prompt` is the second value.
  - `test_check_ship_flags_unlisted_file`: a temp root with `public/a.webp` and empty provenance
    yields a problem containing `a.webp` and `not in provenance`.
  - `test_check_ship_flags_sha_mismatch`: provenance lists `a.webp` with a stale SHA, which yields a
    `changed since recorded` problem.
  - `test_check_ship_flags_original_blob`: the file's blob SHA is listed in the temp
    `tools/original-blobs.txt`, which yields an `original Hollowcore file` problem.
  - `test_check_ship_flags_original_name`: `src/x.ts` containing `const t = 'Rin';` yields a problem
    with `src/x.ts:1` and `Rin`.
  - `test_check_ship_ignores_lowercase_ids`: `src/x.ts` containing `kind === 'rin'` yields no problem.
  - `test_check_ship_allows_credit_line`: `README.md` containing
    `Built on Hollowcore (github.com/kevintngo/hollowcore)` yields no problem.
- [ ] **Step 2: Run the tests.**
  Run `python -m unittest discover -s tools/tests -t . -v`. Expected: FAIL (`ModuleNotFoundError`).
- [ ] **Step 3: Implement** `hashing.py`, `provenance.py` and `check_ship.py`.
  - The name scan is case-sensitive and whole-word (`\b`) over `src/**/*.{ts,css,json}`,
    `index.html` and `README.md`.
  - Names are read from `tools/original-names.txt`: one per line, `#` comments allowed.
  - Seed that file with: `HOLLOWCORE, Hollowcore, Rin, RIN, Matriarch, MATRIARCH, DROWNED MARKET,
    RIVERGATE STATION, SERVER CATACOMBS, HYDROPONIC VAULT, RESEARCH WARD B, THE HOLLOW CORE, HORNET,
    KESTREL, BREAKER, OVERDRIVE`.
  - Lines containing `kevintngo/hollowcore` are allowed.
  - `public/.gitkeep` is ignored.
  - Write `provenance.json` with `indent=1` and sorted keys, so git diffs stay readable.
- [ ] **Step 4: Run the tests.** Expected: PASS.
  Then run `python -m tools.check_ship`. Expected: exit 1, with many name problems from today's
  `src/`. That is correct: it is the go-public gate.
- [ ] **Step 5: Add scripts to `package.json`:**
  - `"test:tools": "python -m unittest discover -s tools/tests -t ."`
  - `"dev:lan": "vite --host 0.0.0.0"`
  - `"check:ship": "python -m tools.check_ship"`

  Run `npm run test:tools`. Expected: OK.
- [ ] **Step 6: Commit** with message `tools: provenance log and go-public ship check`.

### Task 2: Texture tools (tileable, preview, encode; `make_half` by Julius)

**Files:**
- Create: `tools/tex/__init__.py`, `tools/tex/tileable.py`, `tools/tex/preview.py`, `tools/tex/encode.py`, `tools/tex/half.py`
- Test: `tools/tests/test_tex.py`

**Interfaces:**
- Consumes: `provenance.record` (Task 1).
- Produces:
  - `make_tileable(img: Image.Image, *, axes: str = "xy", band: float = 0.125) -> Image.Image` keeps
    the size; `axes` is `"x"` for walls and `"xy"` for floors.
  - `tile_preview(img: Image.Image, n: int = 3) -> Image.Image`.
  - `make_half(src: Path) -> Path`: **Julius writes this.**
    - Writes `<stem>@half.webp` next to `src`, with each side exactly 50% (Lanczos), same quality.
    - Returns the new path.
  - `save_webp_pair(img: Image.Image, out: Path, *, size: int, quality: int = 88, **prov) -> tuple[Path, Path]`
    - Resizes to `size²`, drops alpha, writes `out` and then `make_half(out)`.
    - Records **both** in provenance with `prov`.

- [ ] **Step 1: Write failing tests.**
  - `test_tileable_xy_has_no_seam`: random-noise 256² RGB in, output out.
    - `abs(out[:,0]-out[:,-1]).mean()` is within 1.5× the mean neighbour difference inside the image,
      and the same holds for rows.
    - `out.size == (256,256)`.
  - `test_tileable_x_keeps_vertical_layout`: with `axes="x"`, the top row of the input's middle
    column survives within tolerance (the vertical layout isn't scrambled), and the x seam is
    hidden.
  - `test_tile_preview_size`: a 100² input gives a 300² preview.
  - `test_make_half` (Julius's target): a 1024² WebP in gives a 512² `x@half.webp`, RGB mode, and
    the returned path matches.
  - `test_save_webp_pair_writes_both` (Review Focus 3): both files exist with sizes 1024² and 512²,
    and provenance has both keys.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement** `tileable.py`, `preview.py` and `encode.py`.
  - `half.py` starts as a stub that raises `NotImplementedError("Julius: see docs/devlog.md task")`.
  - Seam method: for each axis, crossfade the last `band` of pixels into the first with a linear
    ramp, drop that band, then resize back to the original size.
- [ ] **Step 4: Julius implements `make_half`.** Hand off with the test name and a 5-line hint:
  `Image.open`, `.resize((w//2, h//2), Image.LANCZOS)`, save as WebP with `quality=88`.
  If he isn't available before Task 6, implement it myself and note that in the devlog.
- [ ] **Step 5: Run the tests.** Expected: PASS.
- [ ] **Step 6: Commit** with message `tools: tileable texture, preview and webp pair encoder`.

### Task 3: GLB checker (pure Python)

**Files:**
- Create: `tools/glb/__init__.py`, `tools/glb/read.py`, `tools/glb/parts.py`, `tools/glb/check.py`
- Test: `tools/tests/test_glb.py` (builds tiny synthetic GLBs in-test with a `_make_glb(nodes, meshes, colour_type)` helper)

**Interfaces:**
- Produces:
  - `read_glb(path: Path) -> tuple[dict, bytes]` (JSON chunk, BIN chunk).
  - `PARTS: dict[str, list[str]]`: required part names per kind, from the design doc's part table.
    The hero gets the 15 humanoid parts, `hornet kestrel breaker lance`, and `hat hat_t0..hat_t5`.
    `PARTS['rin']` is the hero list minus `hat*`, for the sanity check against the original.
  - `check_glb(path: Path, kind: str, *, height: float | None = None, tol: float = 0.1) -> list[str]`
    checks:
    - the root node is named `kind`, and every other node is `kind_*`;
    - each node has no `rotation` or `matrix`, and `scale` is missing or `[1,1,1]`;
    - every primitive has `COLOR_0` with accessor `type == "VEC4"`;
    - `PARTS[kind]` are all present;
    - the world-space minimum y (accessor min plus the summed parent translations) is between
      −0.004 and 0.02;
    - if `height` is given, the maximum y is within `±tol·height`.
  - CLI: `python -m tools.glb.check <file> <kind> [--height H]`, which exits 1 on problems.

- [ ] **Step 1: Write failing tests:**
  - `test_valid_model_passes`
  - `test_vec3_colour_flagged` (Review Focus 1)
  - `test_missing_colour_flagged`
  - `test_rotation_flagged` (Review Focus 2)
  - `test_nonunit_scale_flagged`
  - `test_bad_prefix_flagged`
  - `test_missing_required_part_flagged`
  - `test_feet_below_floor_flagged`
  - `test_height_out_of_tolerance_flagged`
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
  Sanity-check against the local original:
  `python -m tools.glb.check .placeholder/public/assets/models/rin.glb rin --height 1.94`.
  Expected: the only problems are the missing `hat*` parts, because `PARTS['rin']` is an alias of
  the hero list.
- [ ] **Step 5: Commit** with message `tools: GLB checker for the cast's export rules`.

### Task 4: Blender kit, hero v0 with squid hat, game wiring

**Files:**
- Create: `tools/blender/kit.py`, `tools/blender/hero.py`, `tools/blender/preview.py`, `tools/blender/run.py`
- Modify: `src/main.ts:40` (`'rin'` → `'hero'`), `src/render/cast.ts:373`, `src/game/topdown.ts:446,456` plus a new `swayHat`
- Modify: `tools/dropped-assets.txt` (add `assets/models/rin.glb`)
- Output: `public/assets/models/hero.glb`, `art/previews/hero_*.png`

**Interfaces:**
- Consumes: `check_glb` and `PARTS` (Task 3), `provenance.record` (Task 1).
- Produces:
  - **`kit.py`**, which runs inside Blender. It works in glTF axes (x, y up, z forward) and converts
    internally to Blender's (x, −z, y).
    - `new_scene() -> None`
    - `root(kind: str) -> Object`
    - `part(kind: str, name: str, parent: Object, joint: Vec3, *meshes: Object) -> Object` joins the
      meshes into one object named `<kind>_<name>`, with its origin at `joint` (given relative to the
      parent) and transforms applied.
    - Primitives `box(size, at)`, `cyl(r, h, at, axis)`, `sphere(r, at, squash)`, `cone(r1, r2, h, at)`.
    - `paint(obj: Object, rgb: tuple[float, float, float], code: Literal["glow","metal","gloss","hair","matte"]) -> None`
      writes the active `FLOAT_COLOR` point attribute with alpha 0.2, 0.5, 0.75, 0.95 or 1.0.
    - `export_glb(root: Object, path: Path) -> None` sets GLB format, selection only, active vertex
      colour, no materials, no texcoords, Y-up and apply. Check the exact option names against
      `bpy.ops.export_scene.gltf.get_rna_type().properties` in 5.2 before relying on them.
  - **`run.py`**: `python -m tools.blender.run <script> [args]` calls
    `subprocess.run([BLENDER, "-b", "--factory-startup", "--python", script, "--", *args], check=True)`
    with an argument list, so paths with spaces work.
  - **`swayHat(a: Actor, t: number, runK: number): void`** in `topdown.ts`:
    - For each `hat_t{i}` bone, rotate x by `0.12*Math.sin(t*2.2 + i*0.9) + runK*0.35`.
    - Does nothing if the bones are absent.
    - Called after `poseRin` and `poseRoll` in `player()`.

- [ ] **Step 1: Probe the exporter.**
  Run `python -m tools.blender.run tools/blender/kit.py --probe`. It prints the gltf exporter
  property names. Confirm the active vertex-colour export option and that it writes a 4-component
  `COLOR_0`; set `export_glb` from that.
- [ ] **Step 2: Build `hero.py`.**
  - **Joints, from the original rig, so `HOLD`, `STRIDE` and the IK limb lengths stay valid:**
    - hips (0, .93, 0), chest (0, .09, 0), head (0, .38, 0)
    - upperarm_L (.168, .315, −.004), forearm (.02, −.26, 0), hand (.006, −.217, 0), mirrored for R
    - thigh_L (.088, −.06, 0), shin (0, −.395, .004), foot (0, −.39, −.004), mirrored for R
    - guns parented to hand_R, with muzzles at the `HOLD.m` points: hornet z .27, kestrel .57,
      breaker .56, lance .68
  - **Suit:** dark navy dry suit, matte, with orange accents and teal glow strips.
  - **Face:** pale skin and simple anime eyes.
  - **Squid hat:** the `hat` part is the orange mantle cone (#F07A2A, gloss) with two side fins, and
    two big eyes (white matte, black pupils). Six tentacles `hat_t0..5` are each a tapered chain of
    3 cylinders joined into one part. Their joints sit on the brim ring and they hang to shoulder
    height.
  - Build facing +Z with feet at y = 0, and export to `public/assets/models/hero.glb`.
- [ ] **Step 3: Check the model.** Run `python -m tools.glb.check public/assets/models/hero.glb hero --height 1.94`.
  Expected: no problems. Iterate on `hero.py` until it passes.
- [ ] **Step 4: Render previews.**
  `preview.py` renders front, three-quarter and top Workbench views (vertex-colour shading, flat
  lighting) to `art/previews/hero_{front,34,top}.png`. Look at them, iterate on proportions and
  hat, then record provenance with `source="blender:tools/blender/hero.py"`.
- [ ] **Step 5: Wire the game.**
  - Rename the kind in the 3 places listed above.
  - Add `swayHat`.
  - Add `assets/models/rin.glb` to `tools/dropped-assets.txt`.
  - Run `npm run typecheck`. Expected: no errors.
- [ ] **Step 6: Check in the game.**
  - Run `npx vite --port 5173`. In Playwright at 844×390, open `/?debug`, press DESCEND, take a
    screenshot, and check the console.
  - Expected: no errors, and the hero is visible with the hat, ink outline and gun.
  - Move with the keyboard and take another screenshot to confirm the tentacles move.
- [ ] **Step 7: Commit** with message `hero v0: Blender-built diver with squid hat, swaying tentacles`.
  The commit includes the GLB, the previews and the provenance. Add a devlog entry with the
  screenshots.

### Task 5: API clients and audio post (offline-tested)

**Files:**
- Create: `tools/gen/__init__.py`, `tools/gen/net.py`, `tools/gen/fal_image.py`, `tools/gen/eleven.py`, `tools/gen/audio_post.py`, `tools/gen/listen.py`, `tools/gen/run.py`
- Test: `tools/tests/test_gen.py`, `tools/tests/test_audio_post.py`

**Interfaces:**
- Consumes: `provenance.record` (Task 1), `save_webp_pair` and `make_tileable` (Task 2).
- Produces:
  - **`net.py`:**
    - `env_key(name: str) -> str` reads the environment variable (User scope on Windows) and raises
      `MissingKey(name)` if it is unset.
    - `download(url: str, out: Path) -> Path` writes to `out.with_suffix(".part")`, then
      `os.replace`.
  - **`fal_image.py`:**
    - `generate(prompt: str, out: Path, *, size: str = "1024x1024", quality: str = "medium", refs: Sequence[Path] = (), model: str = FAL_MODEL, timeout_s: int = 300) -> Path`
    - Uses fal's queue REST: submit, poll status, fetch result, download the first image.
    - With `refs`, it uses the model's edit endpoint and sends the refs as base64 data URIs.
    - Records provenance with `cost_usd` from `PRICE[(quality, size)]`, which is filled in Task 6.
  - **`eleven.py`:**
    - `credits() -> tuple[int, int]` returns (used, limit) from `/v1/user/subscription`.
    - `sfx(prompt: str, out: Path, *, seconds: float | None = None, influence: float = 0.5) -> Path`
    - `music(prompt: str, out: Path, *, ms: int) -> Path`
    - `speech(text: str, out: Path, *, voice_id: str, model: str) -> Path`
    - Raw MP3 goes to `tools/_cache/` first. Each function then calls
      `audio_post.normalize(raw, out, kind)` and records provenance with `credits`.
  - **`audio_post.py`:**
    - `normalize(src: Path, out: Path, kind: Literal["sfx","music","voice"]) -> Path`, with ffmpeg
      called as an argument list. Targets are in Global Constraints; for sfx, trim leading and
      trailing silence below −50 dB.
    - `loudness(path: Path) -> float` returns integrated LUFS from ffmpeg `ebur128`.
    - `peak_db(path: Path) -> float`.
  - **`listen.py`:**
    - `listen(path: Path, intent: str, *, model: str = GEMINI_MODEL) -> Verdict`
    - `Verdict` is a dataclass with `ok: bool`, `heard: str` and `issues: list[str]`.
    - Calls Gemini `generateContent` with inline base64 audio and a JSON response schema.
  - **`run.py`:** `python -m tools.gen.run <jobs.json> [--force]`
    - Each job is `{"type": "image"|"sfx"|"music"|"speech", "out": ..., ...kwargs}`.
    - Skips jobs whose `out` exists unless `--force`.
    - Audio jobs with `"listen": "<intent>"` print the Gemini verdict.

- [ ] **Step 1: Look up live API shapes** before writing the request code, and record them in a
  header comment in each module:
  - fal: GPT Image endpoints and parameters, quality and size options, and the queue flow. Use the
    latest GPT Image model fal lists.
  - ElevenLabs: sound-generation, music and TTS request bodies, and current model ids.
  - Gemini: the current audio-capable model id and the `generateContent` inline-audio and JSON-schema
    format.
- [ ] **Step 2: Write failing tests,** with `requests` mocked via `unittest.mock.patch`:
  - `test_fal_submit_shape`: the URL contains the model, the header is `Authorization: Key <k>`, and
    the body has prompt, size and quality.
  - `test_fal_edit_uses_refs`: refs become data URIs on the edit endpoint.
  - `test_fal_error_leaves_nothing` (Review Focus 4): the poll returns 500. Expect an exception, no
    `out` file, no `.part` file, no provenance entry, and the key string absent from the provenance
    file and from the exception message.
  - `test_fal_timeout`: the status is always `IN_QUEUE`. Expect `TimeoutError` after `timeout_s`
    (patch `time`).
  - `test_eleven_sfx_shape`: header `xi-api-key`, body text and duration, `audio_post.normalize`
    called.
  - `test_missing_key_message`: an unset key raises `MissingKey` naming the env var.
  - `test_listen_parses_verdict`: a mocked Gemini JSON gives `Verdict(ok=False, heard=..., issues=[...])`.
  - `test_run_skips_existing`.
  - In `test_audio_post.py`, using a real ffmpeg on a generated sine in a temp dir named
    `"with space"` (Review Focus 5):
    - `normalize(..., "music")` lands within −17 ± 1 LUFS and is stereo at 128 kbps;
    - `"voice"` lands within −16 ± 1 and is mono;
    - `"sfx"` peaks at −4 ± 0.5 dBFS.
- [ ] **Step 3: Run the tests.** Expected: FAIL.
- [ ] **Step 4: Implement** the modules.
- [ ] **Step 5: Run the tests.** Run `npm run test:tools`. Expected: OK.
- [ ] **Step 6: Commit** with message `tools: fal, ElevenLabs and Gemini clients with audio normalising`.

### Task 6: Live spike and cost measurement (needs `FAL_KEY` and `GEMINI_API_KEY` from Julius)

**Files:**
- Create: `tools/jobs/spike.json`, `art/concept/hero_squidhat_v1.png`
- Output:
  - `public/assets/tex/market/02.webp` and `@half`
  - `public/assets/audio/sfx/hornet_1.mp3`
  - `tools/_cache/music_test_market.mp3` (a test only, not shipped)
- Modify: `tools/gen/fal_image.py` (`PRICE`), `docs/devlog.md`, `docs/superpowers/specs/2026-12-11-hyokai-design.md` (cost re-estimate)

**Interfaces:**
- Consumes: everything from Tasks 1–5.

- [ ] **Step 1: Pre-flight.**
  - Check that `env_key` finds all 3 keys, without printing them.
  - Record `eleven.credits()`.
  - Ask Julius for his fal balance before the spike (from the dashboard).
- [ ] **Step 2: ElevenLabs SFX.**
  - Generate `hornet_1.mp3`: a compact harpoon-pistol shot (pressurised gas thump plus metallic
    twang, underwater-muffled tail), 0.8 s.
  - Run `listen` with that intent. If the verdict fails, retake once at most.
- [ ] **Step 3: ElevenLabs music.** Generate a 30 s market test: 90s anime film score, icy
  synth-pads, koto and shakuhachi over a steady electronic pulse, cold and mysterious. Run `listen`.
  Record `credits()` after each call, which gives the real per-second and per-minute rates.
- [ ] **Step 4: fal texture.**
  - Generate one market floor texture: top-down orthographic, flat even lighting, wet stone tiles of
    a sunken fish market with frost in the grout, no shadows, no perspective. Use `medium` quality
    at 1024².
  - Run `make_tileable(axes="xy")`, then `tile_preview`, and inspect the preview.
  - Save with `save_webp_pair` to `public/assets/tex/market/02.webp`.
- [ ] **Step 5: fal edit.**
  - Make one `high` quality edit from Julius's avatar (`C:/Users/LENOVO/Pictures/squid-stickman-youtube-avatar.png`)
    to a 90s-anime concept sheet: a female diver in a navy cold-water suit wearing this exact orange
    squid hat, with tentacles as hair; front and three-quarter views; cel-shaded.
  - Save it to `art/concept/hero_squidhat_v1.png`.
- [ ] **Step 6: Measure.**
  - Ask Julius for his fal balance after the spike.
  - Set the `PRICE` entries from the real deltas.
  - In the devlog, write the per-image costs, the credits per SFX-second and per music-minute, and
    the Gemini verdicts.
  - Set the quality tier per asset type: low or medium for tiling textures and 512² props, high
    only for concept art, title and hero.
  - Re-estimate the full-game totals in the design doc's spend section. Flag it if fal goes over
    $50 or ElevenLabs over the available credits.
- [ ] **Step 7: Check in the game.**
  - Pin floor 1 to the market zone with `?debug` if a param exists; otherwise move to the market
    floor.
  - Take a Playwright screenshot showing the new floor tile and the hero.
  - Fire the hornet and confirm the network tab serves `hornet_1.mp3` from `public/`
    (no `X-Placeholder` header).
- [ ] **Step 8: Commit and checkpoint.**
  - Commit with message `spike: first generated texture, sfx and concept; measured costs`.
  - Report to Julius with screenshots, the concept image and the cost table. Phase 2 (look lock)
    needs his go-ahead.

## Julius's tasks (outside the code)

- **Keys:**
  - Create a fal.ai account, add about $20, and set the user environment variable `FAL_KEY`.
  - Create a Gemini API key at Google AI Studio and set `GEMINI_API_KEY`.
  - Restart the terminal afterwards.
- **Phone check:** play kevintngo.github.io/hollowcore on your phone in landscape and portrait.
  Report the phone model and how smooth each orientation feels.
- **GitHub:** do you have GitHub Pro or the Student Developer Pack? That decides whether we can
  test on a private Pages site over HTTPS or need a tunnel.
- **Code:** write `make_half` in `tools/tex/half.py` until `test_make_half` passes (Task 2, Step 4).
