# HYŌKAI 氷海

A top-down bullet-hell dungeon shooter for the browser, set under a frozen sea and drawn like a 1990s anime.
KAI, a diver in an orange squid hat, goes nine floors down through flooded, iced-over stations to reach the
Trench Heart, with an operator on the radio. Every floor is generated fresh, across six zones: the Sunken Fish
Market, the Abyssal Line, the Frozen Archive, the Kelp Farm Vault, the Cryo Ward and the Trench Heart.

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

Rolling makes you untouchable for a moment, so roll through a pattern you can't dodge. Pillars stop rounds from
both sides; crates and racks do too, until they break. Floors 3, 6 and 9 hold a trench guardian, and the Kraken
Queen waits at the bottom. Between floors you choose one implant.

## How it was made

This is a one-person project made for a YouTube video, with AI tools doing most of the asset work:

- **Images** (concept art, textures, signs, title art): painted by OpenAI Codex's image tool, then cut, tiled
  and packed by the Python scripts in `tools/`.
- **3D models:** written as Blender Python scripts (`tools/blender/`) by Claude and Codex agents, each one fitted
  to the original rig so the game's animation code still drives it.
- **Sound effects, music and voices:** ElevenLabs, checked by ear with Gemini and by loudness with ffmpeg.
- **Code changes:** Claude Code.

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

## License

MIT, see [LICENSE](LICENSE). The code of [Hollowcore](https://github.com/kevintngo/hollowcore) is © 2026 Kevin Ngo under the same licence.
Third-party code and fonts keep their own licences, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
