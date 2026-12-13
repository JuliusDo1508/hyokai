# HYŌKAI 氷海

A top-down bullet-hell dungeon shooter for the browser, drawn like a 1990s anime.

Rifts open at random off Hokkaido. Japan’s military sends Sgt. Kai Mizuno through one to find a missing patrol.
The rift closes behind him in a flooded Greek temple. Play as Kai the squid or his teammates Reef and Pearl.
Follow the gold route and defeat each guardian to bring Aki, Ren and Sora home. Read Kai’s field log at lifts or in the pause menu. Each seed opens in the Drowned Agora or Tidal Causeway. The Frozen Archive is always on B2,
followed by Poseidon in the Temple of Tides on B3. Cross the Cinder Quay and Brass Kilns to fight Talos on B6.
The Moonlit Grove and Orchard of Woe lead to the Kraken Queen on B9.

[See the temples, guardians and co-op in the local build](docs/temple-run.md)

HYŌKAI is a reskin of Kevin Ngo's [Hollowcore](https://github.com/kevintngo/hollowcore) (MIT): its code and mechanics are his.
Every model, texture, sound, voice line, piece of music and UI image players see or hear has been replaced.

**Play:** https://juliusdo1508.github.io/hyokai/ (best in landscape on phones; CO-OP for up to 3 players)

## Tide Shrine

Each dive earns one Obol for the first kill, one per cleared room (five for a guardian) and an extra one for the first trial on each floor. A retry keeps the original build and never pays for the same room twice. Each player banks rewards immediately in their own browser. An existing profile receives one Obol per floor of previous best depth once.

Open **Shrine** on the title or results screen. Select a vow twice to buy a rank for future dives. Heart of Stone adds up to 20 HP, Swift Current cuts roll cooldown by up to 15%, Sacred Spring heals up to 6 HP per lift and Last Breath restores up to 35 HP on a lethal hit once per dive. Clearing site data removes local progress. If storage is blocked, the Shrine shows a temporary balance.

## Controls

- **Keyboard and mouse:** WASD moves, the cursor aims, click fires. Shift, Space or right click rolls. R reloads,
  1–7 or the wheel swaps weapons, Esc pauses. Q casts EEL, E throws a FLARE, F releases ABYSS and C casts your pact.
- **Touch** (hold the phone sideways): the left thumb moves; a second stick on the right aims and fires while it
  is dragged. Tap ROLL to dodge or an ability icon to cast. Your fourth ability appears when you choose a pact.
  Tap the weapon panel to reload or one of its numbers to switch weapons.
- **Gamepad:** the left stick moves, the right stick aims, RT fires, A or LT rolls, LB casts EEL, RB throws a FLARE,
  B releases ABYSS, D-pad down casts your pact, X reloads, Y swaps weapons and Start pauses.

Roll through an incoming shot in the first 0.16 seconds to absorb it, earn up to 12% ABYSS and
cut a quarter second from your next roll. A roll absorbs one shot. Pillars stop rounds from
both sides; crates and racks do too, until they break. Floors 3, 6 and 9 hold a trench guardian, and the Kraken
Queen waits at the bottom. Follow the gold chevrons and dotted sonar route to the upper-left objective.
The map stays north-up. During lockdown, stay inside the marked ring if one appears, or clear the waves.

## Diver abilities

Choose a diver on the title screen or in the co-op lobby before joining. Your browser remembers your choice.
When EEL is ready, the lightning symbol marks the first target. Press Q, use LB, or tap EEL to chain lightning through the group.

| Diver | EEL bonus |
| --- | --- |
| Kai · Surge | Each enemy struck charges ABYSS by 2%, up to 8% per cast. |
| Reef · Bite | Gold fangs show when the first target is within 5 m. That target takes 50% extra EEL damage. |
| Pearl · Bloom | Each enemy struck restores 1 HP to Pearl and living teammates within 8 m, up to 4 HP each per cast. |

At full charge, press F, press B on a controller or tap ABYSS. It clears airborne shots, protects you for 1.8 seconds and strikes up to eight visible enemies. Kills, perfect rolls and shattered urns charge it.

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

Each diver can choose a starting weapon in the Armory or co-op lobby. Reaching a weapon's floor unlocks
it for future dives in this browser. Your Harpoon stays available in slot 1.

| Floor reached | What changes |
| --- | --- |
| B2 | Choose Aegis to catch shots, Whirlpool to pull foes together or Sunbird to attack alongside you. |
| B3 | Tideglaive (5) cuts through incoming shots on every third swing. |
| B4 | Add a rune that freezes foes, grants armor or calls lightning when your pact ends. |
| B5 | Sunfall (6) hits your chosen spot twice. Aim ahead of moving enemies. |
| B7 | Bind a second pact to the same button or choose Echo to repeat your first pact and its rune. |
| B8 | Moonring (7) pierces enemies on the way out and back. Move to steer its return. |

The other lifts offer implants. A floor retry restores your equipment from the start of that floor.
Reaching B2 unlocks 10 starting armor on new descents. Reaching B4 adds 25% starting ABYSS.
These milestones and best scores live in this browser. Co-op uses the host's starting bonuses for the whole crew.

## How it was made

This is a one-person project made for a YouTube video, with AI tools doing most of the asset work:

- **Images** (concept art, textures, signs, title art): painted by OpenAI Codex's image tool, then cut, tiled
  and packed by the Python scripts in `tools/`.
- **3D models** include Blender builds in `tools/blender/` and procedural skinned actors in
  `src/render/seaCast.ts`. The latter implements Poseidon, mantas and jellyfish. The ruins are built in `src/render/ruins.ts`.
- **Sound effects, music and voices** use ElevenLabs recordings. The new weapon and pact sounds are synthesized in `src/audio/tones.ts`.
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

If Pages is unavailable, the [backup site](https://hyokai-crew.hyokai.workers.dev/) shares its co-op rooms. Saved Obols, unlocks and settings stay on the address where you earned them.

Everyone should refresh to the same build, choose **CO-OP**, and enter a diver name.
The host picks two or three seats and creates a room. Friends can enter the five-character code
or select the room in Open Lobbies. Wait for everyone to appear before the host presses **DESCEND**.
For long-distance play, start with **Region → Auto**. Check the ping beside your teammate in the lobby or on the squad panel during the dive. The number measures a full round trip between your devices, in milliseconds. To compare regions, create a fresh room and wait a few seconds for the reading to settle. For a US–Vietnam crew, try **US West** and **Southeast Asia** and keep the lowest stable reading. Only the host picks a region.

Stay near a downed diver for three seconds to revive them. All surviving players must board the lift.

- The live game uses a secure WebSocket relay for public lobbies and games. No direct device connection is required. Both players should see **Online relay**. Keep the host tab active.
- A private room is hidden from the list. Anyone with the code can request a seat. Use a nickname. The relay forwards names, commands and game frames, with no game database. Obols stay in your browser.
- For direct WebRTC, open the game with `?direct` on every device. Direct rooms are separate and some networks block them.
- For a shared Wi-Fi network, run `npm run dev:lan` on one computer. Everyone, including the host,
  opens the same **Network** address printed by Vite. This mode uses the local server and works without
  public signaling. Use it on a trusted network and keep the terminal open.

## License

MIT, see [LICENSE](LICENSE). The code of [Hollowcore](https://github.com/kevintngo/hollowcore) is © 2026 Kevin Ngo under the same licence.
Third-party code and fonts keep their own licences, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
