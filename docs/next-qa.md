# `next` integration QA: foes2 under the dungeon look

Branch `next` = foes2 (kani, mimic, moray, tako, siren) merged with dungeon-look. This file records
what was checked together on 2026-12-12.

## Kani washed out (fixed)

On `next` the kani rendered pale pink, almost white, in lit rooms. The worst case was the ember realm's
lamp pools, where it looked white. A warden beside it looked normal.

- **Cause:** two dungeon-look actor tweaks compounded.
  - The lamp-pool boost (`mood.pool`, ×1.25–1.35) is baked into `uLight`, and the cast shader samples
    `uLight` too.
  - The flat `uActorK` = 1/expo lift multiplied that light. The post pass spares pixels peaking above
    0.8 from the exposure that the lift was meant to cancel.
  - The kani has the brightest saturated paint, so its red channel ran far past 1. The tone map
    flattened red while green and blue kept climbing, and the kani washed out to pink.
- **Measurement:** 844×390, `?zone=hydro&floor=4&seed=11`, kani 1.8 m south of the start, mean over its
  silhouette:

  | Build | Colour | pale pixels |
  | --- | --- | --- |
  | `next` before the fix | (207, 142, 129) | 26 % |
  | foes2 alone | (195, 116, 100) | 15 % |
  | after the fix | (184, 103, 92) | 15 % |

- **Fix:** `actorTone()` in `src/render/shaders.ts`, used by the cast and sprite shaders. See
  `docs/dungeon-look.md`, Readability.
  - Actors' lights no longer get the pool boost.
  - A soft, hue-keeping ceiling.
  - A lift that mirrors the post pass's spared exposure.
  - The mood's extra rim takes the paint's hue.

  Outside the lamp pools, actors look the same as before.

## Matrix

`node tools/next-shots.cjs <tag> [scenes]` writes `docs/screens/next/<scene>-<zone>[-844]-<tag>.jpg`.
It runs at 1440×900 and at 844×390 with touch controls, in three zones: water (Drowned Agora B1), ice
(Frozen Archive B2) and ember (B5). Every scene has an `-after` shot. The `-before` shots are kept only
where they differ: `kani_lamp`, `kani_cleave` and `older`.

| Scene | What is forced | Result |
| --- | --- | --- |
| `kani_lamp` | kani and warden in the room's brightest lamp pool | was pale pink or white; now red |
| `kani_cleave` | cone mid wind-up, warden beside it | readable in all zones |
| `kani_slam`, `kani_ring` | slam telegraph, growing ring | readable |
| `tako_lash` | locked lash line and tip marker | readable |
| `tako_grab` | tentacle hold on the hero | readable; plum is dimmest on the ember floor, but visible |
| `moray_fence` | pair with the fence up | strongly readable |
| `siren_song` | song ring, two bubble-shielded foes | readable; the pale 7 m dashes are faint on ice (secondary cue) |
| `mimic` | dormant urn and a biting one | reads as before |
| `older` | warden, skitter, doll, spindle, lancer, tick, ram, auger | not washed out; same as before outside pools |

- **Zone tint:** in the ice zone the kani reads orange-brown, under the zone's cool light. That was
  the case before the fix as well. It is a zone tint, not the wash-out.
- **Walls:** telegraph lines are depth-tested, so a 1.5 m rim wall can cover the same strip of
  neighbouring floor as `docs/dungeon-look.md` measures: up to about 1.2 m at the phone edge. No
  telegraph that can hit the player is hidden:
  - A foe at the screen edge is 10–14 m away. The kani reaches 4 m.
  - The tako lash stops at walls.
  - The siren song only shields foes.
  - The fence stays between its own pair.

  A probe that put a kani slam ring just beyond a side wall at 844×390 showed the ring. The touch
  buttons cover more of that edge than the wall does.

## Checks

At the fix commit:
- `npx tsc --noEmit` passes.
- `npm test` passes (65 tests).
- `npm run build` passes.
- `python -m tools.check_ship` is clean.
- `tools/coop-solo.cjs` gives the four hashes recorded on foes2, before and after the fix.
- `tools/coop-foes2.cjs` passes (`SHOT_DIR` set outside the repo).
