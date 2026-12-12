# Devlog: making HYŌKAI

Notes for the YouTube video: what was asked, what came back, what changed after each build.
Prompts and costs live in `tools/provenance.json`; this file is the story.

## 2026-12-11 · Day 0: from Hollowcore to an ice sea

- **Prompt to Claude:** make the same game as Hollowcore (Kevin Ngo's MIT-licensed 90s-anime bullet-hell
  dungeon shooter), but underwater and icy, Subnautica-like, still Japanese, and give the hero my orange squid hat.
  GPT Image for art, ElevenLabs for sound, music and voice, Gemini to listen, Blender for models, playable
  in the browser with mobile-first controls.
- **Decisions:**
  - The hero is an anime diver wearing the squid hat, with its tentacles hanging like hair.
  - You walk through flooded, frozen stations; no swimming, so every mechanic stays.
  - Landscape twin sticks come first on phones.
  - The game ends up public, with a video.
- **What we found in Hollowcore's repo:**
  - The repo has the game's code and finished assets, but not the tools that made them.
  - We forked the code under its MIT licence and are replacing every picture, model and sound.
  - The original assets: about 300 images, 27 models, 132 sound effects, 45 voice lines and 9 songs.
- **Setup:**
  - Hollowcore's assets sit in a local folder that git never sees, as stand-ins until ours replace them.
  - `npm run build` refuses to build while any stand-in is still in use.
  - First boot: the original game runs as-is on the stand-ins.

## 2026-12-11 · Hero v0: the squid hat, built from code

- **How:** `tools/blender/hero.py` stacks boxes, cylinders and spheres into 27 parts and paints them
  with vertex colours. Each colour's alpha tells the game's toon shader what the surface is: matte,
  gloss, metal or glow.
- **Look:** a navy dry suit, an orange harness and knee pads, twin air tanks and teal glow strips.
  The squid hat has two big eyes, side fins and six tentacles that hang like hair.
- **Fit:** the joints sit exactly where the original hero's were, so the existing code for holding
  guns, aiming and walking works untouched. Both hands grip the guns correctly on the first try.
- **Movement:** the tentacles sway in code and trail back while running.
- **Checks:** `python -m tools.glb.check` confirms the game's export rules. Colours come back from
  the export exactly as painted, for example the hat orange `#F07A29`.
- **Previews:** front, three-quarter and top renders in `art/previews/hero_*.png`.
- **In-game screenshots** are not committed yet, because the floors around the hero are still
  Hollowcore's stand-in art. Capture fresh ones for the video once the market zone is ours.

## 2026-12-11 · Pipeline spike: first sound, music test, texture and concept art

- **Harpoon pistol shot** (`hornet_1.mp3`): ElevenLabs sound effects v3, then trimmed and set to the
  game's level with ffmpeg. Gemini listened and heard "a compact pneumatic thump paired with a crisp
  metallic spring twang and a brief, muffled decay tail". Passed first try. Cost: 8 credits.
- **Market music test (30 s):** the first take came back as "warm modern synthwave" with no koto or
  shakuhachi, so Gemini marked it RETAKE. A prompt led by the Japanese instruments passed on the
  second try. Two 30 s takes cost about 760 credits. The test stays out of the game.
- **Images:** Google's image models turned out to need billing (the free tier allows 0 images).
  Instead, Codex, running as a worker through Orca, used its built-in GPT Image tool on the ChatGPT
  plan, which is also what the original video used. No API charge.
  - **Market floor:** worn blue-grey concrete with small tiles and frost in the cracks, painted flat
    with no lighting. `tools/tex` makes it seamless, checks a 3×3 tiled preview and saves a
    1024² WebP plus a 512² `@half` copy for phones. It is the first Hollowcore texture replaced.
  - **Hero concept** (`art/concept/hero_squidhat_v1.png`): made with the channel avatar as the hat
    reference. A 90s OVA-style diver in a navy suit with teal trim, a harpoon pistol and the squid
    hat. The hat matches; the face reads boyish, which is for the look lock.
- **`make_half`** (the half-size texture copy) was planned as Julius's exercise. It was written here
  because the first texture needed it.
- **Gotchas:**
  - ElevenLabs' usage counter updates a few seconds late, so the tools now wait for it.
  - Gemini 4 Hydrogen sometimes answers "high demand" (503), so calls retry with a growing wait.
  - With ffmpeg's default (RMS) silence detection, a quiet test tone counted as silence and was cut
    to nothing. Peak detection fixed it.

## 2026-12-12 · Touch controls that never get lost

- **The bug, in the original:** on a phone, any key press (a Bluetooth keyboard, say) or a gamepad
  switched the game to "mouse" mode and hid the touch buttons. The hidden layer could no longer feel
  the touch that should bring it back, so touch stayed gone until a reload. A touchscreen laptop
  never got touch controls at all.
- **A second trap:** after a tap, browsers fire a fake mouse click for older websites. That fake
  click flipped the game back to mouse mode.
- **The fix:** a small `DeviceTracker` (`src/input/device.ts`) now makes the decision. Every touch
  anywhere on the page reports to it first, through a window-level listener, so touch always wins
  the controls back. Mouse clicks within 0.8 s of a touch are ignored as fake.
- **Tests:** the project's first TypeScript tests, run with `npm test` using Node's built-in test
  runner (no new packages).
- **Browser check:** start with the keyboard, touch, press a key, pause and resume, touch again. The
  touch buttons came back every time.

## 2026-12-12 · Look lock: 19 concept paintings in one sitting

- **How:** Codex agents, started from Claude through Orca, each with its own brief. Four ran in
  parallel: the hero, zones A, zones B and the key enemies. A fifth did the enemy line-ups and a
  sixth retook the faces. All images use the built-in GPT Image on the ChatGPT plan, so there was
  no API charge. Every exact prompt is saved in provenance.
- **Hero:** a model sheet (front, three-quarter and back) and four HUD expressions.
  - The first face sheet made MIO look like a boy. A retake spelled out a 90s-anime heroine (softer
    jaw, lashes, bob haircut) and fixed it.
- **Zones:** six top-down keyframes, all at the game's camera angle. Lighting moves from amber
  lanterns, through ice and kelp-green, to the orange vents at the core.
- **Enemies:** all 16, each built around the fixed list of moving parts the game expects. A
  diving-suit android guard, a saw crab, a manta drone, a pufferfish bomb, an anglerfish mech, a
  jellyfish-geisha android and the kraken queen boss, among others.
  - One rule keeps them readable from above: enemies glow coral-red, and teal belongs to the hero.
- **Weapons:** a harpoon pistol, a needle SMG, a frost scatter gun and a coil lance.
  - A retake to fix their relative lengths was blocked by the image tool's moderation, so the first
    sheet stays.
- **The whole look on one page:** `art/concept/look_board_v1.png`.

## 2026-12-12 · Floor 1 slice, part 1: the market, its cast and its voice

- **Market textures:** all 13 layers (walls, floor, wall caps, door, trims) painted by Codex GPT
  Image, then made tileable per layer in Python: walls repeat sideways, floors and caps both ways,
  the door not at all. Each has a full and a `@half` copy for phones.
- **Cast built from code in Blender:** the warden (a hard-hat diver android), the skitter (a saw
  crab), the kite (a manta drone), the gnat (a flying-fish drone) and 10 pickups. Each model is a
  Python script that builds the parts the game moves by name, so the game's pose code works
  unchanged.
- **MIO's HUD face:** 8 painted key frames, keyed out and aligned in Python. The small motions
  (blinks, flinches) are done in code, so 8 paintings are enough.
- **Signs:** the image model never writes Japanese. Codex paints blank sign boards and Python sets
  the text in two OFL fonts (Dela Gothic One, M PLUS Rounded 1c) from a checked list:

  | Sign | Text | Meaning |
  |---|---|---|
  | ramen stall | ラーメン | ramen |
  | tea room | 喫茶 | tea room |
  | market banner | 夜市 | night market |
  | pharmacy | 薬局 | pharmacy |
  | arcade | 遊技場 | amusement arcade |
  | screen ad | 鮮魚 / 氷海市場 | fresh fish / Hyōkai Market |
  | posters | 安全第一 / 立入禁止 | safety first / no entry |
  | lift markers | 昇降機 | lift |

- **Hit effects:** amber sparks and teal electric zaps are drawn in code. They replace a 10 MB
  sprite atlas the top-down game barely used.
- **Names:** every player-facing name changed. Zones are the Sunken Fish Market, Abyssal Line,
  Frozen Archive, Kelp Farm Vault, Cryo Ward and the Trench Heart. Guns are the harpoon, needler,
  icebreaker and coil lance. Abilities are EEL and ABYSS. The boss is the Kraken Queen. All 45
  radio lines were rewritten for MIO and her operator.
- **Phones:** a BATTERY picture setting (no reflection pass, no anti-aliasing, 60% resolution), a
  "rotate for best play" hint and a landscape, fullscreen home-screen app manifest.
- **Sound:** ElevenLabs made 57 floor-1 sound effects (two variants for the most frequent ones), 13
  voice lines and 3 music tracks (title, market loop, lift). Voices:
  - the operator is RYO, a calm, slightly low male voice;
  - MIO is Satsuki, a young, calm woman's voice from the shared library.
- **Free-tier walls hit, and how the tools now cope:**
  - Gemini's free tier allows 5 listening checks a minute and 20 a day per model. The tools wait
    out the per-minute limit and switch to another free model when one runs out for the day.
  - ElevenLabs rate-limited its usage counter mid-batch. Generation now carries on and records the
    cost as unknown instead of stopping.
  - Codex hit its plan's usage limit for a few hours. Nothing was bought; the workers resume after
    the reset.
- **Code-drawn UI:** new implant icons (sea-themed line art) and favicons from the HYŌKAI emblem.

## 2026-12-12 · Floor 1 slice, part 2: the market comes together

- **Hero v1:** a Codex agent detailed MIO's Blender script from the concept sheets: harness,
  regulator, twin tanks, teal piping, a squid-face hat with big eyes and four distinct gun shapes.
  The moving parts kept the same names and joints, so the game's pose code didn't change.
- **Props:** 8 painted textures (crates, boxes, drums, vending machines, console, lockers, metal).
- **Signs:** 8 painted blank boards. The Japanese text is set in code, then fitted inside each
  board's painted frame or screen.
- **Floor decals:** all 14, from cracks and salt stains to drains and fish-market litter.
  - The hazard stripes came back as a square. Cutting one band from it beat repeating it, which
    left seams.
  - One salt stain came out as a few specks and needed a retake.
- **Title screen:** MIO on an icy catwalk above the sunken city, with the kraken queen's red
  lights deep below. The left side stays dark for the menu.
- **Ability icons:** EEL, FLARE, ABYSS and the dodge roll.
- **Link-preview card:** drawn in code from the title art with the game's own fonts.
- **Audio check:** Gemini flagged 16 of 58 sound effects, among them a gunshot that was a human
  sigh and a footstep that sounded wet. One retake each fixed 11; for the other 5 the better take
  was kept. One robot-alert retake even had a voice saying "Intruder", so the first take stayed.
- **Ship check:** one false alarm. A 200-byte table of frame numbers has to match the original,
  because the game code reads it. It is now listed as an exception with its reason, instead of
  being reformatted to slip past the check.

## 2026-12-12 · Floor 1 slice, part 3: new voices, phone check

- **Voices recast:** Julius heard the first radio voices as accented and "slow motion". They were
  Japanese ElevenLabs voices reading English at 1.0–1.8 words a second. The operator is now
  "Eric" (American, calm) and MIO is "Sarah" (American, young). All 13 lines were re-recorded.
- **A stricter ear:** the old Gemini check had passed both Japanese voices. Now every line gets
  two checks:
  - code measures its pace, longest pause and pitch;
  - Gemini writes down every word it hears and names the speaker's gender, accent and pace.
  A line fails if it is accented, slow, the wrong gender or missing words, even when Gemini
  calls it fine. Run on the old takes, the new check fails them for exactly what Julius heard.
- **Phone check:** the market plays at iPhone landscape (844×390) and portrait (390×844) with
  touch, with no console errors. Portrait shows the "rotate for the best view" hint.

## 2026-12-12 · Phase 4 begins: KAI, an older operator, the rest of the cast

- **Hero recast:** Julius made the hero male. **MIO** is now **KAI** (海, "sea", the *kai* of
  HYŌKAI): a young man in the same navy dive suit and orange squid hat. Codex painted a new
  turnaround sheet, a face sheet and the 28 HUD faces (calm, hurt, grin and so on).
- **Voices recast again:** Julius wanted an operator closer to the original game's: an older man
  with a deep voice.
  - Code measured the original operator first: about 121–140 Hz, 2.4–2.7 words a second.
  - Four older ElevenLabs voices auditioned. "Brian" at 0.85 speed matched best (119 Hz, 2.5
    words a second). Gemini heard him as "deep, raspy, 50s–60s".
  - KAI is "Liam", heard as a "warm, steady baritone, mid-to-late 20s".
  - All 45 radio lines were recorded with the pace, pause, pitch and Gemini checks. Each failure
    got one retake; a line still a touch slow after three takes was kept.
- **Unused originals retired:** the old first-person gun sprites and the top-down stand-in sheet
  are gone from the loader, and 79 original files are listed as never shipping, with a test
  that the game loads none of them.
- **Models so far:** the kraken queen (8 tentacles from her cable and tail parts), tick (a
  pufferfish bomb on crab legs), spindle (an urchin turret). Each keeps every joint of the
  original rig, so the original animation code moves them unchanged.
- **A save bug in the painters:** one Codex worker tried to save a 3.4 MB image by pasting it
  into a command line, which is too long. The fix: copy the file the image tool already wrote.
  It is now in every image brief.

## 2026-12-12 · Phase 4: every asset is ours

- **Zones:** the five later zones each got 13 painted layers (walls, floors, trims): Abyssal
  Line (transit), Frozen Archive (servers), Kelp Farm Vault (hydro), Cryo Ward (labs) and
  Trench Heart (core).
- **Props and signs:** 8 more prop textures (server rack, ticket gate, barrier, kelp tray,
  specimen cabinet, electric box, pipe, seat) and 16 sign boards. As on floor 1, Codex painted
  blank boards and the code sets the Japanese text (出口 exit, 立入禁止 no entry, 培養槽
  culture tank...).
- **All 16 foes have their own models now**, each on the original's skeleton so the game's
  animation code moves them unchanged:
  - a copper riot diver with a submarine-hatch shield (bulwark);
  - a narwhal-horn sniper (lancer);
  - a lighthouse turret (sentry);
  - an anglerfish brute with a lure lamp (ox);
  - a four-legged mortar walker;
  - a drill lobster (auger);
  - a clam-shell tank that hatches fish drones (brood).
- **Zone variants:** the three commonest foes (skitter, warden, kite) change colours in each
  zone: rail crew, shrine guard, overgrown, hazmat, scorched. That makes 15 extra models, all
  with the same silhouette.
- **New title screen:** KAI walks toward the camera down a frozen market street, past a red
  torii gate. The kraken queen is only two red eyes in the ice. The original title showed the
  hero from behind; this one doesn't copy it.
- **Muzzle check:** the first sentry had its cannons on side pods 15 cm away from where the
  game fires its bullets, which shows from the top-down camera. Moving the cannons fixed it,
  and every later model brief now asks for the muzzle at the game's spawn point. The ox's arm
  cannon can't reach its spawn point (the original model had the same gap), so it got a throat
  cannon instead: an anglerfish that shoots from its mouth.
- **Newer Codex models:** the plan includes GPT-6.3 Astra, but the Codex app the workers start
  was an old version (0.162.1) that only knew models up to 6.1, and `codex update` failed. We
  installed 0.177.3 by hand; the old files are kept as `.bak`. The first Astra job rebuilt the
  brood's two shell halves as ribbed scallop fans, which read as one clam from above.
- **Phone fix:** on touch screens the boss's name hid behind the HP panel. The bar now sits
  below the top panels.
- **Check:** all six zones and the boss load at 844×390 with touch, with 0 original files
  served and 0 console errors. `npm run build` passes, which means no Hollowcore file is still
  in use. The 19 game tests and 148 tool tests pass.
- **Cost:** ElevenLabs used 14,625 of 55,233 credits in total so far, including retakes;
  nothing was bought. Codex painted on the ChatGPT plan and Claude and Codex workers wrote
  the model scripts, at no per-image cost. Both hit their 5-hour usage limits once, and the work waited
  for the reset instead of paying for more.

## 2026-12-12 · Phase 5: getting ready to publish

- **Credit:** the title screen now says "A reskin of Hollowcore by Kevin Ngo · MIT" in small type, bottom right,
  with a link to his repo. A README explains what the game is, how each kind of asset was made, and the licence.
  LICENSE keeps Kevin's copyright line and adds ours; THIRD_PARTY_NOTICES lists Hollowcore first.
- **Balance check:** compared every gameplay number with the original fork. Guns, foes, abilities and implants
  are unchanged; only names changed (HORNET → HARPOON, ARC → EEL, OVERDRIVE → ABYSS, the Matriarch → the
  Kraken Queen). So the balance is Hollowcore's, which was already tuned.
- **Title screen** checked at desktop, phone landscape and phone portrait: the credit never covers the menu.

## 2026-12-12 · Going live, co-op, new foes, a darker dungeon

- **Published:** the repo went public and the game went live on GitHub Pages. Every push to main now
  redeploys it.
- **Co-op for 1–3 players:** a gpt-6.3-astra Codex worker built it peer-to-peer over Trystero, so there's no
  server to pay for. Players join through open lobbies or a 5-letter code. Foes get tougher with each extra
  diver (health ×1.6 for two players, ×2.2 for three), and downed divers can be revived. A replay of a solo
  run with a fixed seed showed single-player unchanged.
- **Temple redesign:** Julius's own Codex session turned the stations into drowned Greek temples, with
  Poseidon and Talos as guardians, trial gates and route markers.
- **Polish pass (Claude worker):**
  - KAI's hat no longer renders inside out.
  - Manta and Poseidon now stand out against the water.
  - Touch buttons are at least 44 px and the title fits phones.
  - The level geometry has no holes.
  - The game no longer forces a page layout every frame.
- **Five new foes:** each one asks the player for something different (Claude worker; about 280 ElevenLabs
  credits for sounds and operator lines).
  - **Kani:** an armoured crab with a telegraphed cleave and a slam ring. It is weak from behind.
  - **Mimic:** an urn that bites.
  - **Moray:** eels that work in pairs with a lightning fence between them.
  - **Tako:** an octopus that grabs a diver and drags them in. Teammates can shoot them free.
  - **Siren:** shields the foes around it and runs from you.
- **Darker dungeon look:**
  - Lower light, shadow at the room edges and pools of warm and cold light.
  - The rock between rooms is twice as tall, and camera-side walls stay low.
  - Floors no longer show their tiling.
  - Settings has a Brightness slider.
  - Combining it with the new foes exposed a bug: the crab washed out to white under lamps. The fix
    keeps actors' colours in bright pools.
