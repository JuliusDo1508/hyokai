# HYŌKAI 氷海

A top-down bullet-hell dungeon shooter for the browser, set under a frozen sea and drawn like a 1990s anime.
KAI, a diver in an orange squid hat, descends nine floors through submerged Greek ruins to reach the
Trench Heart. Each seed opens in the Drowned Agora or Tidal Causeway. The Frozen Archive is always on B2,
followed by Poseidon in the Temple of Tides on B3. Cross the Cinder Quay and Brass Kilns to fight Talos on B6.
The Moonlit Grove and Orchard of Woe lead to the Kraken Queen on B9.

[See the temples, guardians and co-op in the local build](docs/temple-run.md)

HYŌKAI is a reskin of Kevin Ngo's [Hollowcore](https://github.com/kevintngo/hollowcore) (MIT): its code and mechanics are his.
Every model, texture, sound, voice line, piece of music and UI image players see or hear has been replaced.

**Play:** https://juliusdo1508.github.io/hyokai/ (best in landscape on phones; CO-OP for up to 3 players)

## Controls

- **Keyboard and mouse:** WASD moves, the cursor aims, click fires. Shift, Space or right click rolls. R reloads,
  1–4 or the wheel swaps guns, Esc pauses. Q casts EEL, E throws a FLARE, F lets ABYSS go.
- **Touch** (hold the phone sideways): the left thumb moves; a second stick on the right aims and fires while it
  is dragged. ROLL dodges; EEL, FLARE and ABYSS cast. Tap the gun panel to reload, or one of its numbers to swap guns.
- **Gamepad:** the left stick moves, the right stick aims, RT fires, A or LT rolls, LB casts EEL, RB throws a FLARE,
  B lets ABYSS go, X reloads, Y swaps guns, Start pauses.

Roll through an incoming shot in the first 0.16 seconds to absorb it, earn up to 12% ABYSS and
cut a quarter second from your next roll. A roll absorbs one shot. Pillars stop rounds from
both sides; crates and racks do too, until they break. Floors 3, 6 and 9 hold a trench guardian, and the Kraken
Queen waits at the bottom. Follow the gold chevrons and dotted sonar route to the upper-left objective.
The map stays north-up. During lockdown, stay inside the marked ring if one appears, or clear the waves.

## Build a dive

Press Tab, press D-pad up or tap the radar to cycle between the Champion trial, Storm trial and main objective.
These side rooms are optional. The first trial you clear on each floor earns the whole crew a bonus
for the rest of the dive. Champion grants 8% more gun damage. Storm grants 15 more max health.
The same bonus stacks across floors. Guardian floors have no trials.

The first lockdown you clear on each floor without a guardian offers three relics. Use 1–3 or pick a card.
Each diver chooses separately. The crew resumes together, with an automatic pick after 30 seconds in co-op.
On B2, the first option completes your first pair. Pause to inspect your loadout. Relics last for this dive.

| Relics | Bonus when paired |
| --- | --- |
| Riptide and Tempest | A roll shock that hits an enemy cuts one second from EEL's cooldown. |
| Trident and Frostbite | Every fourth shot freezes normal enemies. |
| Nautilus and Black Pearl | Breaking an urn restores eight health as well as charging ABYSS. |
| Undertow and Sunspark | Pulling enemies into a flare adds 12% ABYSS. |

Choose an implant between floors. A floor retry restores your equipment from the start of that floor.
Reaching B2 unlocks 10 starting armor on new descents. Reaching B4 adds 25% starting ABYSS.
These milestones and best scores live in this browser. Co-op uses the host's starting bonuses for the whole crew.

## How it was made

This is a one-person project made for a YouTube video, with AI tools doing most of the asset work:

- **Images** (concept art, textures, signs, title art): painted by OpenAI Codex's image tool, then cut, tiled
  and packed by the Python scripts in `tools/`.
- **3D models** include Blender builds in `tools/blender/` and procedural skinned actors in
  `src/render/seaCast.ts`. The latter implements Poseidon, mantas and jellyfish. The ruins are built in `src/render/ruins.ts`.
- **Sound effects, music and voices:** ElevenLabs, checked by ear with Gemini and by loudness with ffmpeg.
- **Code changes** by Claude Code and Codex.

Each shipped file's source, model and prompt is recorded in `tools/provenance.json`. The story of the build is in
[docs/devlog.md](docs/devlog.md).

## Run it locally

```bash
npm install
npm run dev
```

Then open the address Vite prints. `npm run build` writes a static site to `dist/` that any web host can serve.
`npm test` runs the game tests; `npm run test:tools` and `npm run check:ship` check the asset tools and that every
shipped file is ours.

Built with three.js (WebGL2), TypeScript and Vite.

## Play with friends

Everyone should refresh to the same build, choose **CO-OP**, and enter a diver name.
The host picks two or three seats and creates a room. Friends can enter the five-character code
or select the room in Open Lobbies. Wait for everyone to appear before the host presses **DESCEND**.
Stay near a downed diver for three seconds to revive them. All surviving players must board the lift.

- Online play uses WebRTC on HTTPS or localhost. Direct connections may fail on restrictive networks.
- For a shared Wi-Fi network, run `npm run dev:lan` on one computer. Everyone, including the host,
  opens the same **Network** address printed by Vite. This mode uses the local server and works without
  public signaling. Use it on a trusted network and keep the terminal open.

## License

MIT, see [LICENSE](LICENSE). The code of [Hollowcore](https://github.com/kevintngo/hollowcore) is © 2026 Kevin Ngo under the same licence.
Third-party code and fonts keep their own licences, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
