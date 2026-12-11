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
