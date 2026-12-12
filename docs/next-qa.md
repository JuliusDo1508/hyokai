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
  | after the fix | (189, 108, 94) | 14 % |

  The warden beside it: (173, 162, 113) before the fix, (164, 144, 100) on foes2 alone, (150, 136, 81)
  after. Lit actors are now a little dimmer than on foes2 alone, up to about 10 % on their brightest
  parts, because the ceiling trims them. In shade, at the light floor, they are unchanged. None of
  them is lost in the dark. (Warden numbers are noisy: its zone skin loads late, so some frames show
  the yellow base skin.)

- **Fix:** `actorTone()` in `src/render/shaders.ts`, used by the cast and sprite shaders. See
  `docs/dungeon-look.md`, Readability.
  - Actors' lights no longer get the pool boost or the dimmer ambient.
  - A soft, hue-keeping ceiling.
  - A lift that mirrors the post pass's spared exposure.
  - The mood's extra rim takes the paint's hue.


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
| `moray_fence` | pair with the fence up | strongly readable. There is no pre-fence line: the fence and its floor footprint appear as soon as both are awake (foes2 plan, section 3; `drawFoes2` draws them at `phase === 1`) |
| `siren_song` | song ring, two bubble-shielded foes | readable; the pale 7 m dashes are faint on ice (secondary cue) |
| `mimic` | dormant urn and one mid-bite (the wake flash itself is not shot) | reads as before |
| `older` | warden, skitter, doll, spindle, lancer, tick, ram, auger | not washed out; same as before outside pools |

- **Against the previews (`art/previews/<kind>_top.png`), after the fix:**
  - **kani:** red in water and ember. In ice it reads orange-brown, as it did before the fix: a zone
    tint, not the wash-out.
  - **tako:** magenta-plum in water and ice. In the ember room's brighter lamp light it is a lighter
    lilac, but keeps its hue.
  - **siren:** lavender and cream as in the preview. It is lightest in ice, where the light is
    brightest, but keeps its hue.
  - **moray:** navy-purple with yellow spots, matching the preview.
  - **mimic:** terracotta urn with dark bands and a gold lid, matching the preview.
  - All five are lighter than their previews, which are rendered under dimmer studio light. None is
    lost in the dark.
- **Walls:** telegraph lines are depth-tested, so a 1.5 m rim wall can cover the same strip of
  neighbouring floor as `docs/dungeon-look.md` measures: up to about 1.2 m at the phone edge. No
  telegraph that can hit the player is hidden:
  - A foe at the screen edge is 10–14 m away. The kani reaches 4 m.
  - The tako lash stops at walls.
  - The siren song only shields foes.
  - The fence stays between its own pair.

  A probe at 844×390 put a kani slam ring just beyond a side wall, in water and ice. The ring showed;
  the touch buttons cover more of that edge than the wall does. The probe's shots were not kept.

## Checks

At the fix commit:
- `npx tsc --noEmit` passes.
- `npm test` passes (65 tests).
- `npm run build` passes.
- `python -m tools.check_ship` is clean.
- `tools/coop-solo.cjs` gives the four hashes recorded on foes2, before and after the fix.
- `tools/coop-foes2.cjs` passes (`SHOT_DIR` set outside the repo). One of four runs failed at "grabbed again after the
  immunity", right after a heavy job. That step races real-time sleeps, and the next two runs passed.
