# Floor 1 asset survey — 2026-12-12

Read-only survey of the local checkout at D:\Claude\Browser Game\1st game. Sources and placeholder media were inspected directly; no game launch, paid API, installation, or source edit was performed. Paths below are repository-relative; every assets/... original lives under .placeholder/public/, and replacements belong at the same relative path under public/. Pixel sizes are width × height. Metres mean engine world units (CELL = 3 at src/world/types.ts:1); model measurements are bind/rest-pose scene bounds, not animation envelopes. Audio durations are ffprobe format durations in seconds, including container/encoder padding, rather than decoded playback sample counts. Measurements below are rounded, with no inferred content labels where evidence is missing.

The main scope is **market B1 in default top-down mode**. Unmodified B1 is not guaranteed to be market. Dependencies loaded at boot are identified separately from art actually drawn on B1. Normal phone auto-quality uses @half images (src/main.ts:49-53); faces and ability icons have no half path. Existing replacement files observed: public/assets/models/hero.glb, public/assets/tex/market/02.webp and 02@half.webp, public/assets/audio/sfx/hornet_1.mp3. This report measures the originals even where a public replacement exists. The dev server chooses public first and otherwise serves .placeholder/public (vite.config.ts:30-48); production does not copy that fallback and the build gate checks the whole asset manifest (vite.config.ts:51-65).

## 1. Floor-to-zone mapping

| Question | Exact result | Evidence |
|---|---|---|
| B1 zone | flip = (seed >>> 3) & 1. flip 0 → transit; flip 1 → market. A fixed B1 seed was not specified. | src/data/themes.ts:209-225 |
| Market floors in one ordinary nine-floor run | flip 0 → only B2 (1 floor); flip 1 → B1 and B3 (2 floors). Market can occupy any of B1–B3 across runs, never B4–B9 without override. B3 is a boss floor, including when market. | src/data/themes.ts:205-225 |
| Choice | tier = min(2, floor((depth - 1)/3)); TIERS = [market/transit, servers/hydro, labs/core]; select (depth + flip + tier) % 2; depth ≥ 9 always core. | src/data/themes.ts:209-225 |
| Force market for reskin review | ?debug&zone=market selects forceZone; it applies to every depth, not just B1. Merely ?zone=market is insufficient. | src/main.ts:39-45; src/data/themes.ts:214-225 |
| Actual generation and boot | generateFloor calls themeFor(depth, seed); boot preloads themeFor(1,nextSeed), and descending selects themeFor(depth,g.seed). | src/gen/dungeon.ts:116-119; src/main.ts:154-156,227 |

## 2. Market zone textures / UV coverage

Layer names are src/data/themes.ts:3-17. Every original market layer is 1024 × 1024; each @half is 512 × 512 (26 measured files). loadZoneTextures always asks for 13 layers; only layer 12 may fall back to layer 7 when missing (src/render/assets.ts:96-100,132-150). Other absent zone layers reject loading.

Top-down walls are clipped to 3 m (TD_WALL_H, src/game/topdown.ts:12; src/main.ts:235), below the 3.2 m lower-wall split. Thus lower walls show v = 0..0.9375 (source pixel-edge rows 0..960 of1024, or0..480 of512; data textures use flipY=false at src/render/assets.ts:162), while the original upper-wall vertical band is absent from the main view. The camera is oblique, not vertically overhead (default pitch 50°, src/game/topdown.ts:337-344); visibility of a specific side is view/occlusion-dependent. A claim that a particular decorative motif is always visible was not found.

| File prefix assets/tex/market/ | Key / use | One image repeat in metres | Image portion visible in top-down / evidence |
|---|---|---|---|
| 00.webp / 00@half.webp | L.wall: stalls/default lower room wall | 3 horizontal × 3.2 vertical | Full u repeat per cell; lower 93.75% v band up to 3 m. src/world/mesh.ts:146-171,206-229 |
| 01.webp / 01@half.webp | L.wallUp: upper vertical wall; also top-down solid wall/pillar cap | Vertical: 3 × 3; cap: 3 × 3 detail and 9 × 9 broad blurred sample | Upper vertical wall starts y=3.2, absent in normal clipped view. Cap uses full world-projected image, **not** a thin strip copied from 00 or 11. src/world/mesh.ts:227-229,327-350; src/render/shaders.ts:142-160 |
| 02.webp / 02@half.webp | L.floor: stalls/arcade floor; alternate patch for floor2 | 6 × 6 | Full repeating image, each 3 m cell spans half the image per axis. src/world/mesh.ts:55,189-197,246-264 |
| 03.webp / 03@half.webp | L.ceil: room/corridor/lift ceiling | 3 × 3 | No ceiling in main top-down world; separately constructed and hidden except reflection pass. src/world/mesh.ts:265-282; src/render/renderer.ts:374-379,582-597 |
| 04.webp / 04@half.webp | L.cWall: corridor lower wall | 3 × 3.2 | v=0..0.9375 clipped wall; full u. src/world/mesh.ts:192,225 |
| 05.webp / 05@half.webp | L.cFloor: corridor and lift floor | 6 × 6 | Full repeating image; src/world/mesh.ts:190-192,255-260 |
| 06.webp / 06@half.webp | L.door: every face of box door | One stretched UV image per box face; main faces 3 × 3.2 normally, 3 × 3 top-down; sides 0.28 × 3; top 3 × 0.28 | Standard BoxGeometry 0..1 UVs, not wall UVs; whole image stretched on narrow faces too. Doors lower into floor when opening top-down. src/render/renderer.ts:392-396,475,698-704 |
| 07.webp / 07@half.webp | L.block: cover block vertical faces | 3 × 3.2 below y=3.2; 3 × 3 above split | stalls block height 1..1.2 m shows v=0..0.3125–0.375; generated tall blocks up to clipped 3 m show more. src/world/mesh.ts:291-296; src/data/themes.ts:78 |
| 08.webp / 08@half.webp | L.wall2: flooded/arcade lower wall | 3 × 3.2 | v=0..0.9375; src/data/themes.ts:79-80; src/world/mesh.ts:225 |
| 09.webp / 09@half.webp | L.floor2: flooded floor; alternate wet patch in stalls/arcade | 6 × 6 | Full repeating image with noise mask and wet distortion/offset; 02/09 can both appear in same room. src/world/mesh.ts:195-197; src/render/shaders.ts:181-198 |
| 10.webp / 10@half.webp | L.elev: lift shaft lower/upper walls | 3 × 3.2 lower, 3 × 3 upper | Lower 93.75% v in main view. Lift floor uses 05, not 10. src/world/mesh.ts:190 |
| 11.webp / 11@half.webp | L.pillar: interior solid-cell vertical faces | 3 × 3.2 lower, 3 × 3 upper | Same clipped lower-wall band; pillar caps use 01. src/world/mesh.ts:289-291,327-350 |
| 12.webp / 12@half.webp | L.blockTop: cover block horizontal tops | 3 × 3 (one full image per cell) | Full UV image; some rows rotate 90° with mask bit 256; procedural edge bevel. Missing 12 alone substitutes 07. src/world/mesh.ts:301-325; src/render/shaders.ts:162-175,247-251 |

| Original path under .placeholder/public | Original px | Half path under same folder | Half px |
|---|---|---|---|
| assets/tex/market/00.webp | 1024×1024 | 00@half.webp | 512×512 |
| assets/tex/market/01.webp | 1024×1024 | 01@half.webp | 512×512 |
| assets/tex/market/02.webp | 1024×1024 | 02@half.webp | 512×512 |
| assets/tex/market/03.webp | 1024×1024 | 03@half.webp | 512×512 |
| assets/tex/market/04.webp | 1024×1024 | 04@half.webp | 512×512 |
| assets/tex/market/05.webp | 1024×1024 | 05@half.webp | 512×512 |
| assets/tex/market/06.webp | 1024×1024 | 06@half.webp | 512×512 |
| assets/tex/market/07.webp | 1024×1024 | 07@half.webp | 512×512 |
| assets/tex/market/08.webp | 1024×1024 | 08@half.webp | 512×512 |
| assets/tex/market/09.webp | 1024×1024 | 09@half.webp | 512×512 |
| assets/tex/market/10.webp | 1024×1024 | 10@half.webp | 512×512 |
| assets/tex/market/11.webp | 1024×1024 | 11@half.webp | 512×512 |
| assets/tex/market/12.webp | 1024×1024 | 12@half.webp | 512×512 |

## 3. Market props, wall props, clutter, pillars and blocks

The three room lists at src/data/themes.ts:78-80 contain **11 unique prop keys**: crate, boxes, drum, foodcart, diner, cart, vending, locker, cone, stool, bags. A holdout can additionally place a fixed console variant 1 (src/gen/dungeon.ts:1567-1570), making **12 possible market B1 prop kits**: 22 style-kit variants plus the fixed holdout console variant, 23 build configurations in total. No prop GLB is used: buildProps builds buffer geometry from boxes, cylinders, spheres, prisms and tubes in src/world/props.ts:39-342,1184-1209. Texture symbolic names map to numeric files by PROP_TEX order (src/world/props.ts:5-8). A FULL rectangle is [0,0,1,1]; normalized rectangle values are [u0,v0,u1,v1], not pixel x/y/width/height. FULL on a 512 image is [0,0,512,512] in pixel edge coordinates. Repeating materials use random offsets plus face width/height × rep (src/world/props.ts:97-105,1195-1196), so their sampled rectangle is not a fixed atlas crop.

Sizes below are the declared placement/collision footprint W × D × H = 2hw × 2hd × h; exact decorative geometry may exceed it (notably diner seats and foodcart awning). Code geometry extents and examples are called out rather than silently treating footprint as the rendered bound.

| Prop / styles | Variants | Texture sample(s), normalized subrectangle(s) | World footprint W × D × H m; geometry | Exact source |
|---|---:|---|---|---|
| crate / all | 3 | 00 crate FULL | v0 1.44×1.16×1.3; v1 1.44×1.16×1.95; v2 2.6×1.16×1.3. v0 visual box 1.4×1.1×1.3 WDH; stacks/pairs in other variants. | src/world/props.ts:420-437 |
| boxes / all | 2 | 01 box FULL; v1 pallet uses 00 crate [0.1,0.12,0.9,0.3] → pixel edges [51.2,61.44,460.8,153.6] (half all ÷2) | v0 1.56×0.9×1.25; v1 1.24×1.04×1.4; multiple randomly yawed boxes/pallet | src/world/props.ts:439-458 |
| drum / stalls,flooded | 3 | 02 drum FULL sides; 03 drumTop FULL caps; raised hoops 02 [0,0.45,1,0.55] → [0,230.4,512,281.6] | v0 0.6×0.6×0.9, round radius .31; v1 1.32×.68×.9; v2 1.36×1.36×.9. Upright cylinder .6 diameter×.9 high; lying drum .9 long×.6 diameter. Red paint marks explosive drum. | src/world/props.ts:393-417,460-474 |
| foodcart / stalls,flooded | 2 | 13 metal repeat; ordinary metal helper .9/m (1.111 m repeat), wheel rep=3/m, poles 2/m, canopy [1.2,1.2]/m; full sheet via tiling, no fixed crop | footprint 1.7×1×1.0; actual awning reaches y=2.14, W=1.95, z=-.66...672, handle to x=-1.16. Boxes+cylinders+striped prisms. | src/world/props.ts:852-896 |
| diner / stalls,arcade | 2 | 13 metal; top .8/m, chrome 2/m; flat drink interiors use tint p=2 (texture RGB not used) | footprint .9×.9×.78, round .46; table radius .46, tabletop y=.72...77, cups to .85; 3 seats v0 / 4 v1 at radius .62...82, seat radius .17 extend beyond footprint. Cylinders. | src/world/props.ts:898-932 |
| cart / flooded,arcade | 1 | 13 metal (.9/m frame, 3/m tyre), 01 box FULL on boxes | 1.16×.66×1.2 footprint; shelving W1.1 D.6, cardboard to y1.24 | src/world/props.ts:638-660 |
| vending / all wallProps | 2 | 04 vending FULL front; 13 metal repeat .9/m other faces; front glow=.16 | v0 1×.8×1.95; v1 2.04×.8×1.95; box model generated in code | src/world/props.ts:476-491 |
| locker / arcade wallProps | 3 | 07 locker FULL each .48×1.84 door; 13 metal repeat .9/m case | v0 1.06×.52×1.92; v1 1.56×.52×1.92; v2 2.06×.52×1.92; 2/3/4 doors | src/world/props.ts:507-522 |
| cone / stalls,arcade clutter | 2 | 13 metal, orange/white repeat 2/m | declared .4×.4×.62 for both; v1 pair centers (-.25,0),(.25,.1), actual base extent .86×.46; boxes+tapered cylinders | src/world/props.ts:771-789 |
| stool / stalls,arcade clutter | 1 | 13 metal, rep 2/m | .4×.4×.72 footprint; base diameter .42, seat diameter .38; cylinders | src/world/props.ts:839-850 |
| bags / stalls,flooded clutter | 1 | 13 metal, rep 1.5/m | 1.2×1×.5 footprint; 3–5 bags with random radii .26...36 × .2...28 × .24...32 and tied necks; spheres+cylinders | src/world/props.ts:815-837 |
| console / optional holdout, not style list | 2; B1 holdout uses v1 | 05 console FULL sloping panel glow=.1; 13 metal repeat .9/m | v0 1.64×.84×1.3; v1 1.64×1.68×1.3; two back-to-back 1.6 m wide prisms | src/world/props.ts:568-591; src/gen/dungeon.ts:1567-1570 |
| pillars | cell geometry | 11 sides, 01 cap | 3×3 m cell; height 3 m top-down; original ceil varies 5.5...8.5 m | src/gen/dungeon.ts:1013-1018; src/world/mesh.ts:289-291,327-350 |
| blocks | cell geometry | 07 sides,12 top | 3×3 m cell; style islands height1...1.2; templates/fill patterns can make taller blocks (clipped3m) | src/gen/dungeon.ts:990-998,1021-1048,1113-1132 |

All 16 texture layers below load even if the B1 style never uses them. B1 market needs the pixels in layers **00,01,02,03,04,05,07,13** (8 distinct files per quality); keeping the current loader also needs replacements for the other 8 files.

| Index / symbolic key | Original path | Original px | Half path / px | Market B1 use |
|---|---|---|---|---|
| 00 / crate | assets/props/00.webp | 512×512 | assets/props/00@half.webp / 256×256 | yes |
| 01 / box | assets/props/01.webp | 512×512 | assets/props/01@half.webp / 256×256 | yes |
| 02 / drum | assets/props/02.webp | 512×512 | assets/props/02@half.webp / 256×256 | yes |
| 03 / drumTop | assets/props/03.webp | 512×512 | assets/props/03@half.webp / 256×256 | yes |
| 04 / vending | assets/props/04.webp | 512×512 | assets/props/04@half.webp / 256×256 | yes |
| 05 / console | assets/props/05.webp | 512×512 | assets/props/05@half.webp / 256×256 | yes |
| 06 / rack | assets/props/06.webp | 512×512 | assets/props/06@half.webp / 256×256 | boot only |
| 07 / locker | assets/props/07.webp | 512×512 | assets/props/07@half.webp / 256×256 | yes |
| 08 / ticket | assets/props/08.webp | 512×512 | assets/props/08@half.webp / 256×256 | boot only |
| 09 / barrier | assets/props/09.webp | 512×512 | assets/props/09@half.webp / 256×256 | boot only |
| 10 / plants | assets/props/10.webp | 512×512 | assets/props/10@half.webp / 256×256 | boot only |
| 11 / cabinet | assets/props/11.webp | 512×512 | assets/props/11@half.webp / 256×256 | boot only |
| 12 / electric | assets/props/12.webp | 512×512 | assets/props/12@half.webp / 256×256 | boot only |
| 13 / metal | assets/props/13.webp | 512×512 | assets/props/13@half.webp / 256×256 | yes |
| 14 / pipe | assets/props/14.webp | 512×512 | assets/props/14@half.webp / 256×256 | boot only |
| 15 / seat | assets/props/15.webp | 512×512 | assets/props/15@half.webp / 256×256 | boot only |

## 4. Wall signs

assets/atlas/decals.json defines one page {file,w,h} and 26 named rect objects {u0,v0,u1,v1,aspect}; these are normalized UV edges, not TexturePacker frames. Page assets/atlas/decals_0.webp is 2048×2048, @half 1024×1024. The market style union has 8 signs, plus 2 mandatory lift markers = **10 B1 sign keys**. Each has one static frame. Frame dimensions below come from UV edge differences × page size, rounded to nearest pixel (JSON UVs have six decimals); half crops may straddle half-pixels. The game stretches to SIGN_SIZE rather than deriving wall-plane aspect from atlas aspect.

Signs attach to a solid wall with normal (nx,nz), .03 m outward offset, on a W×H vertical quad (src/gen/dungeon.ts:1357-1371; src/world/mesh.ts:399-441). Clipped top-down sign center y=min(original center,2.95-H/2-.12); signs whose bottom would be <.2 m are skipped. Emissive signs glow=1 and add a point light (radius7.5); some are assigned intermittent flicker (src/world/mesh.ts:432-434; src/render/shaders.ts:403-423). Posters/lift markers use lighting.

| Key | Frame px | Half frame px | Atlas aspect | Normalized edges | W×H m / center height | Emissive | Evidence |
|---|---|---|---|---|---|---|---|
| neon_ramen | 470×153 | 235×76.5 | 3.0719 (actual 3.071895) | [0.702148,0.789551,0.931641,0.864258] | 2.2×1.1; y=3.2; TD y=2.28 | yes | .placeholder/public/assets/atlas/decals.json:78; src/gen/dungeon.ts:31; size src/gen/dungeon.ts:58 |
| neon_tea | 191×470 | 95.5×235 | 0.4064 (actual 0.406383) | [0.208984,0.235352,0.302246,0.464844] | 1×1.9; y=3; TD y=1.88 | yes | .placeholder/public/assets/atlas/decals.json:85; src/gen/dungeon.ts:32; size src/gen/dungeon.ts:59 |
| neon_night | 159×470 | 79.5×235 | 0.3383 (actual 0.338298) | [0.483398,0.235352,0.561035,0.464844] | 1×1.9; y=3.1; TD y=1.88 | yes | .placeholder/public/assets/atlas/decals.json:64; src/gen/dungeon.ts:33; size src/gen/dungeon.ts:60 |
| neon_pharm | 210×470 | 105×235 | 0.4468 (actual 0.446809) | [0.001953,0.235352,0.104492,0.464844] | 1×1.6; y=2.9; TD y=2.03 | yes | .placeholder/public/assets/atlas/decals.json:71; src/gen/dungeon.ts:34; size src/gen/dungeon.ts:61 |
| neon_game | 161×470 | 80.5×235 | 0.3426 (actual 0.342553) | [0.400879,0.235352,0.479492,0.464844] | 1×1.6; y=2.8; TD y=2.03 | yes | .placeholder/public/assets/atlas/decals.json:57; src/gen/dungeon.ts:35; size src/gen/dungeon.ts:62 |
| screen_ad | 470×295 | 235×147.5 | 1.5932 (actual 1.593220) | [0.702148,0.638184,0.931641,0.782227] | 2×1.2; y=2.6; TD y=2.23 | yes | .placeholder/public/assets/atlas/decals.json:106; src/gen/dungeon.ts:36; size src/gen/dungeon.ts:63 |
| poster_a | 334×470 | 167×235 | 0.7106 (actual 0.710638) | [0.818359,0.001953,0.981445,0.231445] | 1×1.4; y=1.7; TD y=1.7 | no | .placeholder/public/assets/atlas/decals.json:92; src/gen/dungeon.ts:42; size src/gen/dungeon.ts:69 |
| poster_b | 336×470 | 168×235 | 0.7149 (actual 0.714894) | [0.650391,0.001953,0.814453,0.231445] | 1×1.4; y=1.7; TD y=1.7 | no | .placeholder/public/assets/atlas/decals.json:99; src/gen/dungeon.ts:43; size src/gen/dungeon.ts:70 |
| lift_down | 470×470 | 235×235 | 1.0 (actual 1.000000) | [0.001953,0.001953,0.231445,0.231445] | 1.5×1.5; y=1.7; TD y=1.7 | no | .placeholder/public/assets/atlas/decals.json:176; src/gen/dungeon.ts:1834 |
| lift_up | 470×470 | 235×235 | 1.0 (actual 1.000000) | [0.235352,0.001953,0.464844,0.231445] | 1.5×1.5; y=1.7; TD y=1.7 | no | .placeholder/public/assets/atlas/decals.json:183; src/gen/dungeon.ts:1834 |

## 5. Floor decals

assets/atlas/floor_decals.json is {size:2048,rects:{key:[u0,v0,u1,v1,aspect]}}. Image assets/atlas/floor_decals.webp is 2048×2048, @half 1024×1024. **14 frames exist, 11 can be used by market B1**: 7 scatter weights, drain, manhole, lift hazard strip, and enemy-death oil_splat. Arrow, scorch and spill are not found as market B1 atlas draw calls; procedural blast scars are separate generated geometry rather than the scorch frame.

Market weights and density are src/world/floordecals.ts:35-41,44-71; drains/manholes follow at :72-95. Hazard is zero for random market room cover, but lift-door approaches still unconditionally add hazard at src/world/floordecals.ts:144-152. Oil splat is queued at src/game/game.ts:1051 and drawn at :2149. Quads sit y=.012; dimensions preserve rect aspect with the listed longest-side size and random multipliers (src/render/floordecals.ts:19-24,95-112). No fixed number of decal instances per floor exists: placement is seeded, room-dependent and filtered for water/open cells.

| Key | Frame px | Half frame px | Aspect | Nominal longest side m | Market B1 usage | JSON location |
|---|---|---|---|---|---|---|
| arrow | 357×500 | 178.5×250 | 0.714 | 1.3 | not found on market B1 | .placeholder/public/assets/atlas/floor_decals.json:4 |
| crack_a | 500×500 | 250×250 | 1.0 | 1.9 | scatter weight 1 | .placeholder/public/assets/atlas/floor_decals.json:11 |
| crack_b | 500×491 | 250×245.5 | 1.0183 | 0.5 | scatter weight 0.5 | .placeholder/public/assets/atlas/floor_decals.json:18 |
| drain | 491×500 | 245.5×250 | 0.982 | 0.75 | wall-adjacent drains | .placeholder/public/assets/atlas/floor_decals.json:25 |
| footprints | 175×500 | 87.5×250 | 0.35 | 1.7 | scatter weight 0.3 | .placeholder/public/assets/atlas/floor_decals.json:32 |
| litter | 473×500 | 236.5×250 | 0.946 | 1.5 | scatter weight 1.6 | .placeholder/public/assets/atlas/floor_decals.json:39 |
| manhole | 495×500 | 247.5×250 | 0.99 | 1.05 | room chance .5 | .placeholder/public/assets/atlas/floor_decals.json:46 |
| oil_splat | 494×500 | 247×250 | 0.988 | 1.4 | enemy death | .placeholder/public/assets/atlas/floor_decals.json:53 |
| scorch | 481×500 | 240.5×250 | 0.962 | 2 | not found on market B1 | .placeholder/public/assets/atlas/floor_decals.json:60 |
| spill | 494×500 | 247×250 | 0.988 | 1.5 | not found on market B1 | .placeholder/public/assets/atlas/floor_decals.json:67 |
| stain_dry | 500×500 | 250×250 | 1.0 | 2 | scatter weight 1.2 | .placeholder/public/assets/atlas/floor_decals.json:74 |
| stain_oil | 500×500 | 250×250 | 1.0 | 1.5 | scatter weight 0.3 | .placeholder/public/assets/atlas/floor_decals.json:81 |
| stain_rust | 500×496 | 250×248 | 1.0081 | 1.3 | scatter weight 0.6 | .placeholder/public/assets/atlas/floor_decals.json:88 |
| hazard | 1524×182 | 762×91 | 8.3736 | 2.6 | lift approaches only | .placeholder/public/assets/atlas/floor_decals.json:95 |

## 6. Hero face / HUD portrait

assets/atlas/faces.json:1 = {cell:256,cols:8,anims:{...}}; assets/atlas/faces.webp is 2048×1024, 32 cell slots, **28 referenced 256×256 frames**; no @half file/path. Render destination is a 160×160 HUD canvas (src/ui/hud.ts:52,334-357), frame x=(index%8)×256, y=floor(index/8)×256.

| State | Exact frame indices | When shown |
|---|---|---|
| idle | 0,1,2,3,4,5,6,7 | Default, health ≥30%; repeats1.6fps. src/ui/hud.ts:341-349 |
| hurt | 8,9,10,11,12,13 | Damage event, hold .55s; plays12fps, clamps last frame. src/ui/hud.ts:201-209,349 |
| low | 14,15,16,17,18,19,20,21 | hp < maxHp×.3 after hold; loops3fps. src/ui/hud.ts:341-349 |
| grin | 22,23,24,25,26,27 | 30% chance on confirmed kill unless already hurt; hold .9s,12fps. src/ui/hud.ts:195-197,349 |
| dead expression | not found | Existing expression plus red rgba(255,60,80,.35) canvas overlay when player dead. src/ui/hud.ts:355-357 |

## 7. Pickups / pk_* models

**10 pk_* GLBs exist and all are requested at boot**, including wLance that normal B1 does not place (src/main.ts:40-41,188). Every model uses vertex-colour geometry; embedded image count is zero in the measured GLBs. Measured sizes below are scene-transformed local-axis AABB W×H×D before animation, rounded to 0.0001 m. The top-down draw multiplies all dimensions by **1.15**, bobs at y=.1±.05 and rotates continuously (src/game/game.ts:2172-2181). These bounds are not an exact screen footprint during rotation.

| File | Meaning (effects src/game/game.ts:2034-2114) | Placement / use | Local W×H×D m | Drawn W×H×D m at scale1.15 | Bytes |
|---|---|---|---|---|---|
| assets/models/pk_health.glb | Heal15 (×scav multiplier) | room/loot random; src/gen/dungeon.ts:1684,1699 | 0.3300×0.5150×0.3244 | 0.3795×0.5922×0.3731 | 20240 |
| assets/models/pk_healthBig.glb | Heal40 (×scav) | loot/closets; src/gen/dungeon.ts:1684,1802 | 0.6450×0.3200×0.4585 | 0.7417×0.3680×0.5273 | 11676 |
| assets/models/pk_armor.glb | Armor+20 up to100 | room/loot/closets; src/gen/dungeon.ts:1684,1699,1802 | 0.5686×0.5300×0.1291 | 0.6539×0.6095×0.1485 | 23472 |
| assets/models/pk_armorBig.glb | Armor+60 up to100 | closets; src/gen/dungeon.ts:1802 | 0.5000×0.5700×0.3080 | 0.5750×0.6555×0.3542 | 14280 |
| assets/models/pk_ammoBullets.glb | 40 Kestrel bullets (×scav) | room/loot/closets; src/gen/dungeon.ts:1684,1699,1802 | 0.5200×0.3650×0.3375 | 0.5980×0.4198×0.3881 | 12316 |
| assets/models/pk_ammoShells.glb | 8 Breaker shells (×scav) | room/loot/closets even if no Breaker yet; src/gen/dungeon.ts:1684,1699,1802 | 0.4600×0.2854×0.4323 | 0.5290×0.3282×0.4971 | 29956 |
| assets/models/pk_ammoCells.glb | 4 Lance cells (×scav) | loot/closets even on B1 without Lance; src/gen/dungeon.ts:1684,1802 | 0.4200×0.4550×0.2400 | 0.4830×0.5232×0.2760 | 18380 |
| assets/models/pk_wKestrel.glb | Kestrel gun + magazine and2 magazines reserve | B1 start room near entry lift; src/gen/dungeon.ts:1818-1819 | 0.3424×0.0780×0.7950 | 0.3937×0.0897×0.9142 | 13684 |
| assets/models/pk_wBreaker.glb | Breaker gun + magazine and2 magazines reserve | B1 nearest fighting room or supply; src/gen/dungeon.ts:1820 | 0.3174×0.1350×0.6100 | 0.3650×0.1553×0.7015 | 15460 |
| assets/models/pk_wLance.glb | Lance gun + magazine and2 magazines reserve | B2/B3 supply; not placed normal B1; src/gen/dungeon.ts:1821 | 0.3144×0.1000×0.8035 | 0.3615×0.1150×0.9240 | 18588 |

Additional B1 pickups are four temporary power boosts pRapid/pSpread/pVolt/pBlaze (random3.5% ordinary kill drop, guaranteed on elites/champions; src/game/game.ts:1088-1100), and optional vault implant cache (src/gen/dungeon.ts:1729-1739). They draw procedural gems/prizes, **pk_* model not found**, src/game/game.ts:2164-2170. No keycard objective on B1 (src/gen/dungeon.ts:96-98).

## 8. Sounds needed on market B1

The table gives **all reachable sound keys** for a market B1 run using Hornet/Kestrel, including optional rooms/events/power drops and UI. Breaker sounds are explicitly marked extra because the unmodified B1 places and auto-selects that gun on pickup (src/gen/dungeon.ts:1818-1820; src/game/game.ts:2101-2114). Keeping only Hornet/Kestrel requires code/content scope changes not performed here.

Audio mapping is not an array of named files: sounds.json.sfx[key].n expands assets/audio/sfx/{key}_{1..n}.mp3 (src/audio/audio.ts:259-284). Each row below lists each actual original file with duration/channel count. Variant selection is from successfully decoded buffers; failed loads are swallowed and absent buffers play silently (src/audio/audio.ts:266-274,304-308). File metadata is measured from .placeholder/public, not public overrides.

52 keys including2 conditional Breaker keys; 96 original files including Breaker. File names below are complete paths relative to .placeholder/public/.

| Sound key | Variants | Original file — duration; channels | Reachable trigger | Definition |
|---|---|---|---|---|
| hornet | 3 | assets/audio/sfx/hornet_1.mp3 — 0.501s; mono<br>assets/audio/sfx/hornet_2.mp3 — 0.505s; mono<br>assets/audio/sfx/hornet_3.mp3 — 0.455s; mono | Hornet fire; src/data/defs.ts:29; src/game/game.ts:825 | src/data/sounds.json:3 |
| kestrel | 3 | assets/audio/sfx/kestrel_1.mp3 — 0.311s; mono<br>assets/audio/sfx/kestrel_2.mp3 — 0.361s; mono<br>assets/audio/sfx/kestrel_3.mp3 — 0.412s; mono | Kestrel fire; src/data/defs.ts:33; src/game/game.ts:825 | src/data/sounds.json:4 |
| breaker | 4 | assets/audio/sfx/breaker_1.mp3 — 0.954s; mono<br>assets/audio/sfx/breaker_2.mp3 — 0.988s; mono<br>assets/audio/sfx/breaker_3.mp3 — 1.032s; mono<br>assets/audio/sfx/breaker_4.mp3 — 1.012s; mono | CONDITIONAL: existing B1 Breaker gun; src/data/defs.ts:37; src/gen/dungeon.ts:1820 | src/data/sounds.json:5 |
| reload_mag | 1 | assets/audio/sfx/reload_mag_1.mp3 — 0.385s; mono | Hornet reload; src/data/defs.ts:29; src/game/player.ts:228 | src/data/sounds.json:7 |
| reload_big | 1 | assets/audio/sfx/reload_big_1.mp3 — 1.119s; mono | Kestrel reload; src/data/defs.ts:33; src/game/player.ts:228 | src/data/sounds.json:8 |
| reload_drum | 1 | assets/audio/sfx/reload_drum_1.mp3 — 1.522s; mono | CONDITIONAL: existing B1 Breaker reload; src/data/defs.ts:37; src/game/player.ts:228 | src/data/sounds.json:10 |
| empty | 1 | assets/audio/sfx/empty_1.mp3 — 0.458s; mono | Empty trigger; src/game/game.ts:811 | src/data/sounds.json:11 |
| swap | 1 | assets/audio/sfx/swap_1.mp3 — 0.403s; mono | Gun swap; src/game/player.ts:251 | src/data/sounds.json:12 |
| hit_wall | 3 | assets/audio/sfx/hit_wall_1.mp3 — 0.480s; mono<br>assets/audio/sfx/hit_wall_2.mp3 — 0.480s; mono<br>assets/audio/sfx/hit_wall_3.mp3 — 0.480s; mono | Hitscan wall; src/game/game.ts:1010 | src/data/sounds.json:13 |
| hit_robot | 3 | assets/audio/sfx/hit_robot_1.mp3 — 0.405s; mono<br>assets/audio/sfx/hit_robot_2.mp3 — 0.368s; mono<br>assets/audio/sfx/hit_robot_3.mp3 — 0.307s; mono | Hitscan foe hit; src/game/game.ts:1001 | src/data/sounds.json:14 |
| warden_shot | 2 | assets/audio/sfx/warden_shot_1.mp3 — 0.480s; mono<br>assets/audio/sfx/warden_shot_2.mp3 — 0.476s; mono | Warden attacks; src/game/foes.ts:613 | src/data/sounds.json:15 |
| kite_shot | 2 | assets/audio/sfx/kite_shot_1.mp3 — 0.430s; mono<br>assets/audio/sfx/kite_shot_2.mp3 — 0.228s; mono | Kite and gnat shots; src/game/foes.ts:625,758 | src/data/sounds.json:16 |
| skitter_leap | 1 | assets/audio/sfx/skitter_leap_1.mp3 — 0.632s; mono | Skitter attack; src/game/foes.ts:671 | src/data/sounds.json:19 |
| skitter_chitter | 2 | assets/audio/sfx/skitter_chitter_1.mp3 — 0.664s; mono<br>assets/audio/sfx/skitter_chitter_2.mp3 — 0.680s; mono | Skitter/gnat alert; src/data/defs.ts:84,93; src/game/foes.ts:177 | src/data/sounds.json:20 |
| warden_alert | 2 | assets/audio/sfx/warden_alert_1.mp3 — 0.680s; mono<br>assets/audio/sfx/warden_alert_2.mp3 — 0.645s; mono | Warden/kite alert; src/data/defs.ts:83,85; src/game/foes.ts:177 | src/data/sounds.json:21 |
| robot_die | 3 | assets/audio/sfx/robot_die_1.mp3 — 1.189s; mono<br>assets/audio/sfx/robot_die_2.mp3 — 1.290s; mono<br>assets/audio/sfx/robot_die_3.mp3 — 1.285s; mono | Warden/skitter death; src/data/defs.ts:83,84; src/game/foes.ts:227 | src/data/sounds.json:26 |
| drone_die | 1 | assets/audio/sfx/drone_die_1.mp3 — 1.272s; mono | Kite/gnat death; src/data/defs.ts:85,93; src/game/foes.ts:227 | src/data/sounds.json:27 |
| hurt | 2 | assets/audio/sfx/hurt_1.mp3 — 0.432s; mono<br>assets/audio/sfx/hurt_2.mp3 — 0.457s; mono | Low-damage unarmored; src/game/game.ts:348 | src/data/sounds.json:28 |
| hurt_armor | 3 | assets/audio/sfx/hurt_armor_1.mp3 — 0.276s; mono<br>assets/audio/sfx/hurt_armor_2.mp3 — 0.419s; mono<br>assets/audio/sfx/hurt_armor_3.mp3 — 0.325s; mono | Low-damage armored; src/game/game.ts:348 | src/data/sounds.json:29 |
| hurt_heavy | 2 | assets/audio/sfx/hurt_heavy_1.mp3 — 0.341s; mono<br>assets/audio/sfx/hurt_heavy_2.mp3 — 0.564s; mono | Damage >=11; src/game/game.ts:348 | src/data/sounds.json:30 |
| kill_confirm | 2 | assets/audio/sfx/kill_confirm_1.mp3 — 0.300s; mono<br>assets/audio/sfx/kill_confirm_2.mp3 — 0.300s; mono | Hitscan kill confirm; src/game/game.ts:893 | src/data/sounds.json:31 |
| hit_tick | 2 | assets/audio/sfx/hit_tick_1.mp3 — 0.069s; mono<br>assets/audio/sfx/hit_tick_2.mp3 — 0.068s; mono | Hitscan hit confirm; src/game/game.ts:893 | src/data/sounds.json:32 |
| pick_health | 1 | assets/audio/sfx/pick_health_1.mp3 — 0.515s; mono | Health pickup; src/game/game.ts:2037,2042 | src/data/sounds.json:33 |
| pick_ammo | 1 | assets/audio/sfx/pick_ammo_1.mp3 — 0.358s; mono | Ammo pickup default; src/game/game.ts:2027 | src/data/sounds.json:34 |
| pick_armor | 1 | assets/audio/sfx/pick_armor_1.mp3 — 0.280s; mono | Armor pickup; src/game/game.ts:2050,2057 | src/data/sounds.json:35 |
| pick_weapon | 1 | assets/audio/sfx/pick_weapon_1.mp3 — 0.729s; mono | Gun pickup; src/game/game.ts:2114 | src/data/sounds.json:36 |
| door_open | 1 | assets/audio/sfx/door_open_1.mp3 — 0.901s; mono | Door / lift opening; src/game/game.ts:1698,1721 | src/data/sounds.json:37 |
| door_shut | 1 | assets/audio/sfx/door_shut_1.mp3 — 0.593s; mono | Door / lockdown closing; src/game/game.ts:1702,1898 | src/data/sounds.json:38 |
| lockdown | 1 | assets/audio/sfx/lockdown_1.mp3 — 1.218s; mono | Enter sealed room; src/game/game.ts:1892 | src/data/sounds.json:39 |
| clear | 1 | assets/audio/sfx/clear_1.mp3 — 0.922s; mono | Sector clear; src/game/game.ts:1954 | src/data/sounds.json:40 |
| lift | 1 | assets/audio/sfx/lift_1.mp3 — 2.826s; mono | Start descending; src/game/game.ts:2014 | src/data/sounds.json:41 |
| step | 4 | assets/audio/sfx/step_1.mp3 — 0.480s; mono<br>assets/audio/sfx/step_2.mp3 — 0.447s; mono<br>assets/audio/sfx/step_3.mp3 — 0.460s; mono<br>assets/audio/sfx/step_4.mp3 — 0.465s; mono | Dry footsteps; src/game/player.ts:168 | src/data/sounds.json:42 |
| splash | 3 | assets/audio/sfx/splash_1.mp3 — 0.461s; mono<br>assets/audio/sfx/splash_2.mp3 — 0.450s; mono<br>assets/audio/sfx/splash_3.mp3 — 0.439s; mono | Wet footsteps; src/game/player.ts:168 | src/data/sounds.json:43 |
| teleport | 1 | assets/audio/sfx/teleport_1.mp3 — 0.767s; mono | Swarm/event and incoming wave; src/game/game.ts:1560,1927 | src/data/sounds.json:44 |
| ui_tap | 1 | assets/audio/sfx/ui_tap_1.mp3 — 0.443s; mono | Menu focus/holdout charge; src/ui/screens.ts:281; src/game/game.ts:1773 | src/data/sounds.json:49 |
| ui_ok | 1 | assets/audio/sfx/ui_ok_1.mp3 — 0.158s; mono | Menu selection; src/ui/screens.ts:311 | src/data/sounds.json:50 |
| implant | 1 | assets/audio/sfx/implant_1.mp3 — 1.184s; mono | Optional vault and between-floor implant; src/game/game.ts:2093; src/main.ts:443 | src/data/sounds.json:51 |
| roll | 2 | assets/audio/sfx/roll_1.mp3 — 0.505s; mono<br>assets/audio/sfx/roll_2.mp3 — 0.478s; mono | Player roll; src/game/player.ts:136 | src/data/sounds.json:54 |
| arc | 2 | assets/audio/sfx/arc_1.mp3 — 0.702s; mono<br>assets/audio/sfx/arc_2.mp3 — 0.695s; mono | ARC/OD; src/game/game.ts:1413,1491 | src/data/sounds.json:55 |
| zap | 3 | assets/audio/sfx/zap_1.mp3 — 0.426s; mono<br>assets/audio/sfx/zap_2.mp3 — 0.480s; mono<br>assets/audio/sfx/zap_3.mp3 — 0.479s; mono | Conductive water / Volt boost; src/game/game.ts:938,1172,1184 | src/data/sounds.json:56 |
| flare_throw | 2 | assets/audio/sfx/flare_throw_1.mp3 — 0.800s; mono<br>assets/audio/sfx/flare_throw_2.mp3 — 0.800s; mono | FLARE ability; src/game/game.ts:1438 | src/data/sounds.json:57 |
| explode_small | 2 | assets/audio/sfx/explode_small_1.mp3 — 0.968s; mono<br>assets/audio/sfx/explode_small_2.mp3 — 1.000s; mono | Small foe death and Blaze boost; src/game/game.ts:1073,942 | src/data/sounds.json:58 |
| explode_big | 3 | assets/audio/sfx/explode_big_1.mp3 — 2.065s; mono<br>assets/audio/sfx/explode_big_2.mp3 — 2.018s; mono<br>assets/audio/sfx/explode_big_3.mp3 — 2.182s; mono | Drum/flare blast; src/game/game.ts:1287 | src/data/sounds.json:59 |
| thunder | 3 | assets/audio/sfx/thunder_1.mp3 — 1.600s; mono<br>assets/audio/sfx/thunder_2.mp3 — 1.600s; mono<br>assets/audio/sfx/thunder_3.mp3 — 1.598s; mono | Storm event; src/game/game.ts:1307,1670 | src/data/sounds.json:60 |
| storm_charge | 2 | assets/audio/sfx/storm_charge_1.mp3 — 0.991s; mono<br>assets/audio/sfx/storm_charge_2.mp3 — 1.000s; mono | Storm event charge; src/game/game.ts:1672 | src/data/sounds.json:61 |
| break_wood | 2 | assets/audio/sfx/break_wood_1.mp3 — 0.743s; mono<br>assets/audio/sfx/break_wood_2.mp3 — 0.587s; mono | crate,boxes,stool,diner,foodcart; src/game/breakage.ts:167; src/world/props.ts:1214-1220 | src/data/sounds.json:66 |
| break_metal | 2 | assets/audio/sfx/break_metal_1.mp3 — 1.000s; mono<br>assets/audio/sfx/break_metal_2.mp3 — 0.963s; mono | drum,cart,locker; src/game/breakage.ts:167; src/world/props.ts:1221-1225 | src/data/sounds.json:67 |
| break_glass | 3 | assets/audio/sfx/break_glass_1.mp3 — 0.834s; mono<br>assets/audio/sfx/break_glass_2.mp3 — 0.762s; mono<br>assets/audio/sfx/break_glass_3.mp3 — 0.765s; mono | vending,console; src/game/breakage.ts:167; src/world/props.ts:1235-1237 | src/data/sounds.json:68 |
| break_soft | 1 | assets/audio/sfx/break_soft_1.mp3 — 0.600s; mono | bags,cone; src/game/breakage.ts:167; src/world/props.ts:1243-1244 | src/data/sounds.json:69 |
| od_ready | 1 | assets/audio/sfx/od_ready_1.mp3 — 0.550s; mono | Overdrive charged; src/game/game.ts:1086 | src/data/sounds.json:70 |
| overdrive | 1 | assets/audio/sfx/overdrive_1.mp3 — 2.348s; mono | Overdrive cast; src/game/game.ts:1446 | src/data/sounds.json:71 |
| pick_power | 2 | assets/audio/sfx/pick_power_1.mp3 — 0.450s; mono<br>assets/audio/sfx/pick_power_2.mp3 — 0.616s; mono | Random temporary boost pickup; src/game/game.ts:2068-2075 | src/data/sounds.json:72 |

| Additional audio question | Finding / source |
|---|---|
| Ambient loop / room hum / water ambience | Separate sampled ambience key/file played on market B1: **not found** in audio engine or B1 sound call paths. Music plus movement/combat sounds supply audio. Theme.ambient is RGB lighting, not sound. |
| Radio channel squelch | Procedural noise/filter/gain, not a sound-table file; src/audio/audio.ts:225-245. Room reverb impulse also synthesized (:431 onward). |
| Other zone sounds | Normal B1 can be transit, adding train quake_rise,ram_rev,quake and tip_transit; outside this market-only sound table, src/game/hazards.ts:71-83. |
| Breaker excluded by requested gun scope | 4 breaker variants + reload_drum still needed if normal B1 pickup is allowed; listed as conditional. Lance/reload_cell are not needed for normal B1. |
| Boot preload breadth | All sounds.json SFX entries are fetched after audio unlock, even off-floor sounds; current loader can fail individual files silently. See manifest audit below. |

### Sound-table entries outside market B1

These are still requested by the all-SFX preloader; excluded from the visible/aural B1 requirement, not silently omitted from the inventory.

| Key | Variants | Original files / measurements | Scope |
|---|---|---|---|
| lance | 2 | assets/audio/sfx/lance_1.mp3 — 1.199s; mono<br>assets/audio/sfx/lance_2.mp3 — 1.182s; mono | not found reachable on market B1 |
| reload_cell | 1 | assets/audio/sfx/reload_cell_1.mp3 — 1.571s; mono | not found reachable on market B1 |
| ox_shot | 1 | assets/audio/sfx/ox_shot_1.mp3 — 0.685s; mono | not found reachable on market B1 |
| boom | 2 | assets/audio/sfx/boom_1.mp3 — 1.469s; mono<br>assets/audio/sfx/boom_2.mp3 — 1.534s; mono | not found reachable on market B1 |
| doll_alert | 1 | assets/audio/sfx/doll_alert_1.mp3 — 1.154s; mono | not found reachable on market B1 |
| doll_slash | 2 | assets/audio/sfx/doll_slash_1.mp3 — 0.434s; mono<br>assets/audio/sfx/doll_slash_2.mp3 — 0.463s; mono | not found reachable on market B1 |
| doll_blink | 1 | assets/audio/sfx/doll_blink_1.mp3 — 0.480s; mono | not found reachable on market B1 |
| ox_step | 2 | assets/audio/sfx/ox_step_1.mp3 — 0.600s; mono<br>assets/audio/sfx/ox_step_2.mp3 — 0.600s; mono | not found reachable on market B1 |
| boss_wail | 1 | assets/audio/sfx/boss_wail_1.mp3 — 1.721s; mono | not found reachable on market B1 |
| boss_hit | 2 | assets/audio/sfx/boss_hit_1.mp3 — 0.600s; mono<br>assets/audio/sfx/boss_hit_2.mp3 — 0.600s; mono | not found reachable on market B1 |
| boss_die | 1 | assets/audio/sfx/boss_die_1.mp3 — 4.064s; mono | not found reachable on market B1 |
| orb | 1 | assets/audio/sfx/orb_1.mp3 — 0.480s; mono | not found reachable on market B1 |
| spindle_spin | 2 | assets/audio/sfx/spindle_spin_1.mp3 — 0.976s; mono<br>assets/audio/sfx/spindle_spin_2.mp3 — 0.913s; mono | not found reachable on market B1 |
| spindle_alert | 1 | assets/audio/sfx/spindle_alert_1.mp3 — 0.867s; mono | not found reachable on market B1 |
| quake | 2 | assets/audio/sfx/quake_1.mp3 — 1.342s; mono<br>assets/audio/sfx/quake_2.mp3 — 1.372s; mono | not found reachable on market B1 |
| quake_rise | 1 | assets/audio/sfx/quake_rise_1.mp3 — 1.000s; mono | not found reachable on market B1 |
| pyre | 1 | assets/audio/sfx/pyre_1.mp3 — 1.500s; mono | not found reachable on market B1 |
| fire_burst | 3 | assets/audio/sfx/fire_burst_1.mp3 — 0.600s; mono<br>assets/audio/sfx/fire_burst_2.mp3 — 0.600s; mono<br>assets/audio/sfx/fire_burst_3.mp3 — 0.600s; mono | not found reachable on market B1 |
| tick_arm | 1 | assets/audio/sfx/tick_arm_1.mp3 — 0.862s; mono | not found reachable on market B1 |
| ram_rev | 2 | assets/audio/sfx/ram_rev_1.mp3 — 1.000s; mono<br>assets/audio/sfx/ram_rev_2.mp3 — 1.000s; mono | not found reachable on market B1 |
| ram_crash | 1 | assets/audio/sfx/ram_crash_1.mp3 — 0.634s; mono | not found reachable on market B1 |
| auger_dig | 2 | assets/audio/sfx/auger_dig_1.mp3 — 1.200s; mono<br>assets/audio/sfx/auger_dig_2.mp3 — 1.080s; mono | not found reachable on market B1 |
| auger_burst | 2 | assets/audio/sfx/auger_burst_1.mp3 — 0.691s; mono<br>assets/audio/sfx/auger_burst_2.mp3 — 0.787s; mono | not found reachable on market B1 |
| brood_hatch | 1 | assets/audio/sfx/brood_hatch_1.mp3 — 1.350s; mono | not found reachable on market B1 |

## 9. Music

| Track key | Original file | Measured duration / channels | Where / evidence |
|---|---|---|---|
| title | assets/audio/music/title.mp3 | 87.406s; stereo | Title; src/main.ts:222,579 |
| market | assets/audio/music/market.mp3 | 118.527s; stereo | Market floor; src/data/themes.ts:92; src/main.ts:248 |
| lift | assets/audio/music/lift.mp3 | 41.968s; stereo | B1 lift-ready event; src/main.ts:411-412 |
| transit | assets/audio/music/transit.mp3 | 117.235s; stereo | Conditional ordinary B1 seed; src/data/themes.ts:209-225; src/main.ts:248 |

Music is HTMLAudioElement streaming, whole-file el.loop=true, **custom loop start/end points not found** (src/audio/audio.ts:398-409). Tracks crossfade by fading old/new gain nodes (:379-409). Title first plays after a user gesture (src/main.ts:577-584), market is selected from theme.music when entering (:248), lift replaces zone music when the lift becomes ready (:411-412). B1 has no boss music trigger. Radio ducks music to55% and restores it after voice ends (src/audio/audio.ts:418-427); pause ducks it to35%.

## 10. Radio / voice

**13 possible recorded line IDs on market B1**, including optional events/rooms, using assets/audio/voice/{id}.mp3 (src/audio/audio.ts:160-200). Exact text below comes from src/data/radio.json. Triggerability does not guarantee playback: queue TTL, previous session/run hearing, cooldown and audio unlock apply (src/audio/radio.ts:37-75). Most foe/tip lines default to once per session; intro/intro_reply/holdout/vault/tip_market are once per run; lowhp/dead may repeat with configured limits.

| ID | Speaker | Exact text | Original file / duration; channels | Trigger | Data location |
|---|---|---|---|---|---|
| intro | OPERATOR | Signal's clean, Rin. You're on B1. Doors seal when they spot you. Clear each lockdown, then find the lift down. | assets/audio/voice/intro.mp3 — 7.482s; mono | B1 start, delay1.2; src/game/game.ts:558 | src/data/radio.json:3 |
| intro_reply | RIN | Copy. Going in. | assets/audio/voice/intro_reply.mp3 — 1.655s; mono | intro.next, delay previous duration+.35; src/data/radio.json:6; src/audio/radio.ts:74 | src/data/radio.json:9 |
| foe_skitter | OPERATOR | Skitters. Fast and fragile, and they come in packs. Keep moving. | assets/audio/voice/foe_skitter.mp3 — 4.603s; mono | First visible skitter; src/game/game.ts:386-405 | src/data/radio.json:14 |
| foe_warden | OPERATOR | Wardens fire bolts in fans. Strafe through the gaps. | assets/audio/voice/foe_warden.mp3 — 3.671s; mono | First visible warden; src/game/game.ts:386-405 | src/data/radio.json:18 |
| foe_kite | OPERATOR | Kites. They fly, and they fire quick needles. Don't stand still. | assets/audio/voice/foe_kite.mp3 — 4.743s; mono | First visible kite; src/game/game.ts:386-405 | src/data/radio.json:22 |
| foe_gnat | OPERATOR | Gnats. A swarm. Weak on their own, so thin them out fast. | assets/audio/voice/foe_gnat.mp3 — 5.085s; mono | First visible swarm-event gnat; src/game/game.ts:386-405,1550 | src/data/radio.json:58 |
| dash | OPERATOR | If you can't dodge it, roll through it. You're untouchable mid-roll. | assets/audio/voice/dash.mp3 — 4.265s; mono | At least3 recent hits; src/game/game.ts:364 | src/data/radio.json:82 |
| lift | OPERATOR | Lift's online. Go down when you're ready. | assets/audio/voice/lift.mp3 — 2.528s; mono | Lift ready, delay1.8; src/game/game.ts:1150 | src/data/radio.json:86 |
| lowhp | OPERATOR | Your vitals are dropping. Find a med kit. | assets/audio/voice/lowhp.mp3 — 2.761s; mono | Cross low-health threshold; src/game/game.ts:365-366 | src/data/radio.json:90 |
| dead | OPERATOR | Rin? Rin, respond. | assets/audio/voice/dead.mp3 — 2.521s; mono | Player death, delay.9; src/game/game.ts:359 | src/data/radio.json:131 |
| holdout | OPERATOR | That terminal can drop every unit in the room. Stay in the ring while it charges. | assets/audio/voice/holdout.mp3 — 4.716s; mono | Optional holdout lockdown; src/game/game.ts:1894 | src/data/radio.json:164 |
| vault | OPERATOR | Vault. Elite guard, and an implant cache at the back. Your call. | assets/audio/voice/vault.mp3 — 4.511s; mono | Optional vault lockdown; src/game/game.ts:1895 | src/data/radio.json:169 |
| tip_market | OPERATOR | The floor's flooded in places. Water carries your arc. Hit one in the water and they all feel it. | assets/audio/voice/tip_market.mp3 — 6.076s; mono | B1 market tip, delay16 TTL60; src/game/game.ts:562 | src/data/radio.json:179 |

| Requested edge | Result |
|---|---|
| Market zone arrival narration on B1 | zone_market exists, but B1 queues intro **instead**; zone_* branch only depth≠1. src/game/game.ts:558-562 |
| Pickup voice | **not found**. Pickups emit a sound, feed text and sometimes banner, not a radio request. src/game/game.ts:2020-2123 |
| First-enemy | Generic briefFoes finds kind, visibility and LOS, queues foe_{kind}; includes gnat event enemies. src/game/game.ts:386-405 |
| Intro reply | next field chains intro_reply after recorded/subtitle duration+.35s; src/audio/radio.ts:74 |
| Other objective voices | obj_generators,obj_keycard,lift_locked,gen_one,key_drop,gauntlet are not normal B1 triggers: B1 goal=lift, no gauntlet (depth≥2). |
| If B1 is transit | intro/first-foe/common lines still apply; tip_transit occurs when a train approaches (src/game/hazards.ts:72); tip_market does not. zone_transit is also skipped on B1. |

## 11. Enemies and special rooms/events on B1

| Source | Possible B1 kinds / model requirements | Exact evidence |
|---|---|---|
| Room spawn roster | warden,skitter,kite | src/gen/dungeon.ts:1633-1642,1644-1660 |
| Corridor patrols | warden,skitter,kite | src/gen/dungeon.ts:1788-1799 |
| Swarm event | **gnat**,skitter; gnat cluster is 5+tierOf(depth) individuals and more may be appended to later waves | src/game/game.ts:1505-1511,1538-1557,1931-1945 |
| Storm event | No extra foe model; procedural warning rings/lightning; storm_charge and thunder | src/game/game.ts:1652-1672 |
| Champion event | Existing largest eligible foe, HP×3.2,scale×1.3; no new model | src/game/game.ts:1529-1537 |
| Blitz | Existing enemies; timer and bonus; no new model | src/game/game.ts:1528,1673-1678,1951-1966 |
| Optional vault | 60% request chance at B1, placement may fail; elites from same base roster, no Ox or boss added; procedural cache | src/gen/dungeon.ts:133-136,1729-1739 |
| Optional holdout | console v1 prop and recurring waves from same base roster; no new foe kind | src/gen/dungeon.ts:716-718,1567-1570,1724-1727 |
| Gauntlet / sentry | Not B1; gated depth≥2 | src/gen/dungeon.ts:720-725,1743-1765 |
| Boss / Matriarch | Not B1; depth%3===0. Can occur on **market B3**, so “market assets” and “B1 assets” are different scopes. | src/data/themes.ts:206; src/gen/dungeon.ts:1772-1774 |

Required B1 enemy GLBs: assets/models/warden.glb,skitter.glb,kite.glb,gnat.glb; player requests assets/models/hero.glb. .placeholder has rin.glb but **hero.glb not found there**; public/assets/models/hero.glb is the current replacement. Top-down modelScale=1.25,foe scale multiplies it (src/game/topdown.ts:316,387,446-460). No asset texture image is embedded in the four measured foe GLBs; rest sizes W×H×D: warden .6190×1.9×.6928; skitter .94×.472×1.515; kite1.302×.97×.74; gnat .6×.168×.62. These are unposed measurements; fly heights/animation are separate.

## 12. Boot-critical atlases, frames, fonts and icons

Default mode is top-down unless ?fps (src/main.ts:43). Boot Promise.all requires world.json/pages, sign JSON/page, all16 prop textures and13 selected-zone textures; faces are caught to null; floor decals return null on failure (src/main.ts:157-179; src/render/assets.ts:194-201). Then topdown.json/page is awaited. Missing required files leave boot on loading with an error message (src/main.ts:714-717). Models each catch load failure and omit that template (src/render/cast.ts:225-235). The boot cast request is 27 GLBs (src/main.ts:40-41,188): hero,warden,skitter,kite,doll,spindle,ox,matriarch,sentry,bulwark,mortar,gnat,lancer,tick,ram,auger,brood and the10 pk_* files in section7; off-floor models are requested too.

| Asset group | Count, draw usage and missing-file behavior |
|---|---|
| world.json + world_0..world_12.webp or @half | **13 image pages,69 animations,528 frames**; all pages load even when most frames are unused by normal top-down. Frame rows [page,u0,v0,u1,v1,w,h,ax,ay] contain normalized UVs, world sprite size and anchors (src/render/assets.ts:68-82). JSON:1. Missing any selected page aborts boot. |
| world fx_spark,fx_zap | **8 frames each**,20fps,one-shot .4s, actually drawn in top-down impacts. Frames span **7 different world pages collectively** (see table). Thus simply dropping enemy sprite pages breaks these FX too. src/game/game.ts:313,998,1008,2217; src/render/assets.ts:61-65 |
| world fx_puff,fx_boom,fx_bolt,fx_orb,fx_slug | Present (8/12/8/8/8 frames), but spawn calls for these atlas keys were **not found**. Current effects/projectiles/explosions mostly procedural render geometry (src/game/fx.ts; src/render/bullets.ts,puffs.ts,scars.ts). Still loaded as part of the 13 pages. |
| world pick_* | 10 frames, one each. Fallback if corresponding pk_* model fails; B1 uses9 possibilities excluding wLance. src/game/game.ts:2172-2188 |
| world enemy animations | Normal models bypass these (src/game/game.ts:2192). If model missing: td_warden/td_skitter/td_kite cover these foes; gnat has **no td_gnat and no world gnat sprite found**, so missing gnat model leaves it visually unrepresented. Fallback further reaches world sprites if TopDown.foe returns false. src/game/topdown.ts:347-372; src/game/game.ts:2435-2497 |
| topdown.json + topdown_0.webp or @half | 1 page,4 one-frame entries td_rin,td_warden,td_skitter,td_kite. Only used as model fallbacks (src/game/topdown.ts:370,446-492); page still required at boot. Physical image2048×512 / half1024×256. |
| faces | Optional; missing JSON/image gives blank portrait rather than blocking boot; src/main.ts:166-168; src/ui/hud.ts:334-336 |
| floor_decals | Optional as a loader; absent atlas removes floor-decal rendering, not boot. Missing individual frame skips that decal (src/render/floordecals.ts:95-97). |
| signs | Required page; missing frame key skips only that sign (src/world/mesh.ts:405-407). |
| FPS weapon-view atlases | Not loaded in default top-down. ?fps awaits Hornet, then loads Kestrel/Breaker/Lance in background. assets/atlas/view.json and view_{gun}_{0,1}.webp/@half; src/main.ts:169,199-204; src/render/assets.ts:225-234 |
| fonts | Four CSS imports at src/main.ts:1-4, bundled from node_modules/@fontsource; no font bitmap atlas. Details in section13. Missing font files use CSS fallback; missing package/import would be a bundler-resolution failure. |
| title / ability icons | DOM image/background loads, no boot await or error-to-loading behavior. Missing title gives blank background; missing ability images gives broken/empty art. No separate icon atlas. |

| Full file | Measured full px | Half file | Measured half px |
|---|---|---|---|
| assets/atlas/world_0.webp | 2048×2048 | assets/atlas/world_0@half.webp | 1024×1024 |
| assets/atlas/world_1.webp | 2048×2048 | assets/atlas/world_1@half.webp | 1024×1024 |
| assets/atlas/world_2.webp | 2048×2048 | assets/atlas/world_2@half.webp | 1024×1024 |
| assets/atlas/world_3.webp | 2048×2048 | assets/atlas/world_3@half.webp | 1024×1024 |
| assets/atlas/world_4.webp | 2048×2048 | assets/atlas/world_4@half.webp | 1024×1024 |
| assets/atlas/world_5.webp | 2048×2048 | assets/atlas/world_5@half.webp | 1024×1024 |
| assets/atlas/world_6.webp | 2048×2048 | assets/atlas/world_6@half.webp | 1024×1024 |
| assets/atlas/world_7.webp | 2048×2048 | assets/atlas/world_7@half.webp | 1024×1024 |
| assets/atlas/world_8.webp | 2048×2048 | assets/atlas/world_8@half.webp | 1024×1024 |
| assets/atlas/world_9.webp | 2048×2048 | assets/atlas/world_9@half.webp | 1024×1024 |
| assets/atlas/world_10.webp | 2048×2048 | assets/atlas/world_10@half.webp | 1024×1024 |
| assets/atlas/world_11.webp | 2048×2048 | assets/atlas/world_11@half.webp | 1024×1024 |
| assets/atlas/world_12.webp | 2048×512 | assets/atlas/world_12@half.webp | 1024×256 |
| assets/atlas/topdown_0.webp | 2048×512 | assets/atlas/topdown_0@half.webp | 1024×256 |

### Actual impact FX frames (original pixels)

| Animation | Frame index | Page | Pixel crop x,y,w,h (UV direction preserved by JSON) | Half crop size px | Sprite world W×H m | Anchor ax,ay |
|---|---|---|---|---|---|---|
| fx_spark | 0 | assets/atlas/world_1.webp | 2034,1837,10,10 | 5×5 | 0.0833×0.0833 | 0.5106,0.5319 |
| fx_spark | 1 | assets/atlas/world_0.webp | 2009,625,30,36 | 15×18 | 0.25×0.3 | 0.5461,0.5412 |
| fx_spark | 2 | assets/atlas/world_8.webp | 886,1968,77,65 | 38.5×32.5 | 0.6417×0.5417 | 0.4986,0.5779 |
| fx_spark | 3 | assets/atlas/world_11.webp | 1942,746,100,86 | 50×43 | 0.8333×0.7167 | 0.4895,0.5739 |
| fx_spark | 4 | assets/atlas/world_11.webp | 1440,1902,91,77 | 45.5×38.5 | 0.7583×0.6417 | 0.4432,0.5041 |
| fx_spark | 5 | assets/atlas/world_7.webp | 1985,1586,55,66 | 27.5×33 | 0.4583×0.55 | 0.4826,0.5527 |
| fx_spark | 6 | assets/atlas/world_7.webp | 4,1981,59,54 | 29.5×27 | 0.4917×0.45 | 0.4306,0.5388 |
| fx_spark | 7 | assets/atlas/world_7.webp | 335,1981,61,35 | 30.5×17.5 | 0.5083×0.2917 | 0.4433,0.3772 |
| fx_zap | 0 | assets/atlas/world_0.webp | 2030,1244,13,11 | 6.5×5.5 | 0.1083×0.0917 | 0.5,0.3333 |
| fx_zap | 1 | assets/atlas/world_7.webp | 71,1981,55,48 | 27.5×24 | 0.4583×0.4 | 0.5064,0.4951 |
| fx_zap | 2 | assets/atlas/world_10.webp | 1947,831,93,88 | 46.5×44 | 0.775×0.7333 | 0.5251,0.5401 |
| fx_zap | 3 | assets/atlas/world_8.webp | 1901,1186,114,104 | 57×52 | 0.95×0.8667 | 0.4949,0.5418 |
| fx_zap | 4 | assets/atlas/world_9.webp | 1922,1541,112,99 | 56×49.5 | 0.9333×0.825 | 0.4781,0.4799 |
| fx_zap | 5 | assets/atlas/world_11.webp | 1125,1902,105,94 | 52.5×47 | 0.875×0.7833 | 0.4955,0.5249 |
| fx_zap | 6 | assets/atlas/world_11.webp | 1238,1902,94,85 | 47×42.5 | 0.7833×0.7083 | 0.4361,0.5801 |
| fx_zap | 7 | assets/atlas/world_8.webp | 786,1968,92,68 | 46×34 | 0.7667×0.5667 | 0.4194,0.4757 |

### Top-down fallback frames (original pixels)

| Animation | Frame index | Page | Pixel crop x,y,w,h (UV direction preserved by JSON) | Half crop size px | Sprite world W×H m | Anchor ax,ay |
|---|---|---|---|---|---|---|
| td_rin | 0 | assets/atlas/topdown_0.webp | 276,4,272,335 | 136×167.5 | 1.36×1.675 | 0.5,0.9696 |
| td_warden | 0 | assets/atlas/topdown_0.webp | 4,4,264,381 | 132×190.5 | 1.32×1.905 | 0.5,0.9704 |
| td_skitter | 0 | assets/atlas/topdown_0.webp | 556,4,301,264 | 150.5×132 | 1.505×1.32 | 0.5,0.6149 |
| td_kite | 0 | assets/atlas/topdown_0.webp | 865,4,241,210 | 120.5×105 | 1.205×1.05 | 0.5,0.5 |

The full world animation inventory below records counts and page usage so replacements can repack or preserve JSON consistently. “Fallback” does not establish that the normal GLB path draws that sprite.

| Key in .placeholder/public/assets/atlas/world.json:1 | Frames | Page stems | Distinct original crop sizes px (half ÷2) | B1 use |
|---|---|---|---|---|
| warden_walk_front | 8 | world_2,world_3,world_4 | 193×460, 192×453, 192×452, 193×461, 192×463, 192×462, 192×461 | fallback enemy |
| warden_walk_front34 | 8 | world_2,world_3,world_4 | 190×462, 190×461, 190×458, 190×444, 199×463, 189×450 | fallback enemy |
| warden_walk_side | 8 | world_2,world_3,world_4 | 308×460, 260×461, 231×461, 200×462, 301×461, 265×461, 229×461, 200×461 | fallback enemy |
| warden_walk_back34 | 8 | world_2,world_3,world_4 | 231×460, 183×461, 194×461, 163×461, 249×460, 192×461, 184×461, 191×461 | fallback enemy |
| warden_walk_back | 8 | world_0,world_2,world_3,world_4 | 196×472, 196×461, 196×460, 196×457, 197×460 | fallback enemy |
| warden_idle | 8 | world_2,world_3,world_4 | 185×461, 185×462, 185×454 | fallback enemy |
| warden_attack | 12 | world_2,world_3,world_4 | 188×461, 197×461, 194×461, 188×463, 187×463, 186×463, 188×459, 191×459, 188×458, 186×459 | fallback enemy |
| warden_hit | 6 | world_2,world_3 | 209×461, 228×461, 249×461, 288×461, 238×461 | fallback enemy |
| warden_death | 12 | world_3,world_4,world_6,world_9,world_10,world_11 | 202×461, 203×461, 218×461, 244×461, 226×445, 287×407, 406×326, 477×270, 478×225, 455×173, 455×261, 455×263 | fallback enemy |
| skitter_walk_front | 8 | world_1,world_4,world_10,world_11 | 227×227, 236×250, 227×244, 229×201, 230×203, 233×198, 235×213, 231×215 | fallback enemy |
| skitter_walk_front34 | 8 | world_3,world_11,world_12 | 227×150, 225×163, 222×167, 221×170, 223×163, 228×150, 227×135, 228×151 | fallback enemy |
| skitter_walk_side | 8 | world_9,world_11 | 268×132, 277×131, 279×132, 278×131, 271×131, 274×129, 279×130, 275×132 | fallback enemy |
| skitter_walk_back34 | 8 | world_0,world_3,world_10,world_12 | 268×171, 271×165, 269×162, 254×180, 251×187, 235×164, 260×161, 273×170 | fallback enemy |
| skitter_walk_back | 8 | world_0,world_1,world_10,world_11 | 199×199, 225×209, 236×170, 245×199, 240×188, 209×186, 196×186, 203×201 | fallback enemy |
| skitter_idle | 8 | world_0,world_4,world_10,world_11 | 228×233, 228×217, 244×187, 245×193, 237×209, 235×225, 234×215, 237×213 | fallback enemy |
| skitter_attack | 12 | world_10,world_11,world_12 | 245×218, 247×211, 258×191, 266×166, 254×198, 279×225, 318×271, 267×272, 265×244, 257×216, 250×197, 245×213 | fallback enemy |
| skitter_hit | 6 | world_0,world_4,world_12 | 204×196, 210×232, 212×232, 220×185, 215×187, 212×182 | fallback enemy |
| skitter_death | 12 | world_1,world_4,world_10,world_11,world_12 | 287×219, 285×210, 291×208, 298×197, 296×206, 283×193, 268×237, 291×200, 286×195, 283×195, 283×231 | fallback enemy |
| kite_fly_front | 8 | world_10,world_11 | 286×261, 281×237, 279×230, 279×231, 280×236, 282×242, 284×255, 283×256 | fallback enemy |
| kite_fly_front34 | 8 | world_10,world_11 | 268×245, 268×236, 270×231, 269×229, 269×235, 268×243, 269×251 | fallback enemy |
| kite_fly_side | 8 | world_10,world_11 | 279×243, 278×238, 273×239, 272×236, 272×240, 274×243, 277×239, 278×243 | fallback enemy |
| kite_fly_back34 | 8 | world_4,world_10,world_11 | 244×246, 244×244, 244×237, 241×216, 240×217, 243×234, 243×242, 242×245 | fallback enemy |
| kite_fly_back | 8 | world_4,world_10,world_11 | 284×249, 281×248, 281×238, 279×233, 279×238, 280×239, 282×240 | fallback enemy |
| kite_attack | 12 | world_10,world_11 | 275×239, 273×239, 274×239, 273×240, 275×252, 273×252, 274×251, 273×250, 275×248, 273×249, 274×250, 273×237 | fallback enemy |
| kite_hit | 6 | world_10,world_11 | 277×249, 275×230, 278×231, 275×217, 274×236, 275×241 | fallback enemy |
| kite_death | 12 | world_9,world_10,world_11 | 249×240, 247×239, 246×236, 245×245, 248×274, 225×274, 216×268, 261×267, 259×264, 236×258, 209×226, 209×223 | fallback enemy |
| doll_walk_front | 8 | world_2,world_5 | 195×422, 194×422, 193×420, 194×420, 195×421, 193×421 | not found drawn on B1 |
| doll_walk_front34 | 8 | world_4,world_5 | 172×421, 176×421, 187×421, 202×421, 210×421, 201×426, 194×426, 195×426 | not found drawn on B1 |
| doll_walk_side | 8 | world_2,world_3,world_5 | 223×422, 184×420, 148×421, 159×421, 221×421, 197×421, 151×421, 168×421 | not found drawn on B1 |
| doll_walk_back34 | 8 | world_2,world_4,world_5 | 200×430, 183×424, 177×422, 177×421, 193×425, 203×418, 211×420 | not found drawn on B1 |
| doll_walk_back | 8 | world_5 | 203×421, 202×422, 205×422, 204×422 | not found drawn on B1 |
| doll_idle | 8 | world_2,world_5 | 179×423, 184×423, 185×423, 196×423, 192×419, 190×419, 185×420, 184×420 | not found drawn on B1 |
| doll_attack | 12 | world_4,world_6,world_8,world_9 | 207×428, 268×415, 383×400, 227×398, 233×385, 376×380, 416×376, 420×373, 350×401, 268×416, 209×430, 208×431 | not found drawn on B1 |
| doll_hit | 6 | world_2,world_5,world_6 | 205×423, 215×420, 232×417, 226×410, 222×417, 204×418 | not found drawn on B1 |
| doll_death | 12 | world_1,world_3,world_5,world_6,world_9,world_10,world_12 | 196×422, 189×422, 184×422, 179×408, 206×389, 215×366, 275×327, 344×299, 359×272, 397×201, 399×157 | not found drawn on B1 |
| ox_walk_front | 8 | world_6,world_8,world_9 | 401×389, 390×389, 376×369, 373×369, 373×381, 374×393, 382×385, 379×391 | not found drawn on B1 |
| ox_walk_front34 | 8 | world_6,world_8 | 367×383, 362×383, 358×386, 344×384, 344×391, 355×389, 360×389, 358×388 | not found drawn on B1 |
| ox_walk_side | 8 | world_6,world_7,world_8 | 355×387, 336×388, 331×388, 325×389, 329×387, 329×385, 336×384, 339×384 | not found drawn on B1 |
| ox_walk_back34 | 8 | world_6,world_8,world_9 | 340×393, 352×395, 353×387, 346×381, 352×379, 360×381, 371×386, 354×395 | not found drawn on B1 |
| ox_walk_back | 8 | world_7,world_8,world_9 | 374×381, 389×381, 394×388, 391×387, 387×388, 390×387, 396×388, 387×378 | not found drawn on B1 |
| ox_idle | 8 | world_6,world_7,world_8 | 381×383, 383×383, 385×387, 388×387, 386×393, 383×388, 379×386, 381×387 | not found drawn on B1 |
| ox_attack | 12 | world_7,world_8 | 400×387, 387×387, 375×387, 355×387, 380×386, 414×387, 417×387, 401×386, 403×387, 396×387, 382×387, 393×387 | not found drawn on B1 |
| ox_hit | 6 | world_6,world_7 | 413×387, 408×387, 411×387, 424×389, 410×388, 410×389 | not found drawn on B1 |
| ox_death | 12 | world_4,world_5,world_6,world_7 | 411×387, 411×423, 406×423, 414×429, 411×429, 368×428, 371×410, 360×407, 392×424, 408×422, 413×402 | not found drawn on B1 |
| spindle_idle | 8 | world_6,world_7,world_8,world_9 | 173×393, 171×388, 171×376, 170×370, 171×365, 170×371, 171×382, 171×391 | not found drawn on B1 |
| spindle_attack | 12 | world_8,world_9 | 179×379, 180×379, 177×377, 175×366, 171×361, 173×367, 175×373, 176×379, 178×383, 177×383 | not found drawn on B1 |
| spindle_hit | 6 | world_8,world_9 | 169×380, 203×378, 212×348, 168×374, 169×379 | not found drawn on B1 |
| spindle_death | 12 | world_5,world_9,world_12 | 163×380, 166×379, 180×378, 230×378, 261×370, 231×366, 235×362, 262×346, 288×322, 291×294, 290×283, 290×147 | not found drawn on B1 |
| matriarch_idle | 8 | world_0,world_1 | 393×609, 392×604, 391×602, 395×600, 390×605, 390×611, 392×613 | not found drawn on B1 |
| matriarch_attack | 12 | world_0,world_1 | 303×604, 321×606, 359×606, 384×606, 395×602, 385×602, 396×603, 389×612, 361×612, 326×612, 304×611 | not found drawn on B1 |
| matriarch_hit | 6 | world_1 | 393×603, 395×598, 398×603, 393×601 | not found drawn on B1 |
| matriarch_death | 12 | world_0,world_1,world_2,world_6 | 431×605, 431×604, 427×604, 379×597, 373×595, 353×590, 346×594, 362×596, 406×536, 448×471, 449×403 | not found drawn on B1 |
| pick_health | 1 | world_1 | 44×89 | fallback pickup |
| pick_healthBig | 1 | world_3 | 123×110 | fallback pickup |
| pick_armor | 1 | world_8 | 111×110 | fallback pickup |
| pick_armorBig | 1 | world_0 | 127×162 | fallback pickup |
| pick_ammoBullets | 1 | world_11 | 92×84 | fallback pickup |
| pick_ammoShells | 1 | world_3 | 72×78 | fallback pickup |
| pick_ammoCells | 1 | world_1 | 75×89 | fallback pickup |
| pick_wKestrel | 1 | world_11 | 201×104 | fallback pickup |
| pick_wBreaker | 1 | world_8 | 150×110 | fallback pickup |
| pick_wLance | 1 | world_11 | 218×110 | not placed B1; boot only |
| fx_spark | 8 | world_0,world_1,world_7,world_8,world_11 | 10×10, 30×36, 77×65, 100×86, 91×77, 55×66, 59×54, 61×35 | normal top-down B1 impacts |
| fx_zap | 8 | world_0,world_7,world_8,world_9,world_10,world_11 | 13×11, 55×48, 93×88, 114×104, 112×99, 105×94, 94×85, 92×68 | normal top-down B1 impacts |
| fx_puff | 8 | world_0,world_5,world_7,world_8,world_9,world_11 | 71×40, 108×69, 144×106, 162×139, 167×154, 166×145, 147×138, 101×91 | not found drawn on B1 |
| fx_boom | 12 | world_5,world_8,world_10,world_11,world_12 | 77×72, 161×122, 268×170, 300×245, 294×243, 291×256, 297×271, 312×276, 310×276, 292×275, 279×268, 265×241 | not found drawn on B1 |
| fx_bolt | 8 | world_1,world_3,world_5,world_6,world_7 | 25×24, 35×28, 41×33, 51×39, 55×40, 45×35, 34×28 | not found drawn on B1 |
| fx_orb | 8 | world_4,world_8 | 75×76 | not found drawn on B1 |
| fx_slug | 8 | world_3,world_7 | 46×33, 42×30, 45×26, 41×30, 43×31, 43×30, 43×28 | not found drawn on B1 |

## 13. Other visible title / HUD / page art

| Art | File / size / usage | Exact source |
|---|---|---|
| Title background | assets/ui/title.webp 2048×1152; title@half.webp1024×576, CSS background cover | src/main.ts:69; src/ui/screens.ts:70-72; src/ui/style.css:1092-1105 |
| Wordmark | HOLLOWCORE rendered text; no wordmark raster file found. Emblem is inline SVG viewBox0 0 48 48 | src/ui/screens.ts:14-15 |
| Ability icons | assets/ui/icons/roll.webp,arc.webp,flare.webp,od.webp; each256×256; no @half; all four are drawn on phone controls | src/ui/art.ts:1-7; HUD arc/flare/od at src/ui/hud.ts:59-61; phone roll at src/input/input.ts:169-172 and phone spells at :173-180. |
| Implant icons | 10 inline SVG glyphs viewBox0 0 24 24; no image files: reflex,frame,weave,target,cycler,mags,nanite,leech,servo,scav | src/ui/screens.ts:17-29,196; icon used on implant cards |
| Social/OG | .placeholder/public/og.jpg1200×630. HTML still explicitly references upstream HTTPS URL for OG and Twitter, not local relative URL | index.html:20-28 |
| Favicons | .placeholder/public/favicon-32.png32×32; favicon.svg viewBox0 0 48 48; apple-touch-icon.png180×180 | index.html:12-14 |
| CSS noise SVG | Inline data:image/svg+xml with 160×160 turbulence-generated noise, no disk image | src/ui/style.css:1114 |
| Other HUD art | Portrait canvas, radar canvas, crosshair, hit marker, direction wedge, pause bars, status bars, touch controls and all text are DOM/CSS/canvas, not separate raster assets | src/ui/hud.ts:42-79,361 onward; src/input/input.ts; src/ui/style.css |
| Fonts | Chakra Petch400,600,700; Share Tech Mono400; CSS fallback system-ui/ui-monospace | src/main.ts:1-4; src/ui/style.css:11-12 |

Imported font CSS resolves 26 WOFF/WOFF2 source alternatives (browser selects subset/format; these are dependency files, not .placeholder files).

| Font file | Bytes | Declaration | Pixel size |
|---|---|---|---|
| node_modules/@fontsource/chakra-petch/files/chakra-petch-thai-400-normal.woff2 | 7036 | node_modules/@fontsource/chakra-petch/400.css:7 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-thai-400-normal.woff | 9424 | node_modules/@fontsource/chakra-petch/400.css:7 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-vietnamese-400-normal.woff2 | 3640 | node_modules/@fontsource/chakra-petch/400.css:17 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-vietnamese-400-normal.woff | 5044 | node_modules/@fontsource/chakra-petch/400.css:17 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-ext-400-normal.woff2 | 8860 | node_modules/@fontsource/chakra-petch/400.css:27 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-ext-400-normal.woff | 12044 | node_modules/@fontsource/chakra-petch/400.css:27 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-400-normal.woff2 | 9756 | node_modules/@fontsource/chakra-petch/400.css:37 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-400-normal.woff | 13164 | node_modules/@fontsource/chakra-petch/400.css:37 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-thai-600-normal.woff2 | 7564 | node_modules/@fontsource/chakra-petch/600.css:7 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-thai-600-normal.woff | 9948 | node_modules/@fontsource/chakra-petch/600.css:7 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-vietnamese-600-normal.woff2 | 3688 | node_modules/@fontsource/chakra-petch/600.css:17 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-vietnamese-600-normal.woff | 5112 | node_modules/@fontsource/chakra-petch/600.css:17 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-ext-600-normal.woff2 | 9056 | node_modules/@fontsource/chakra-petch/600.css:27 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-ext-600-normal.woff | 12224 | node_modules/@fontsource/chakra-petch/600.css:27 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-600-normal.woff2 | 9968 | node_modules/@fontsource/chakra-petch/600.css:37 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-600-normal.woff | 13432 | node_modules/@fontsource/chakra-petch/600.css:37 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-thai-700-normal.woff2 | 7288 | node_modules/@fontsource/chakra-petch/700.css:7 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-thai-700-normal.woff | 9696 | node_modules/@fontsource/chakra-petch/700.css:7 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-vietnamese-700-normal.woff2 | 3696 | node_modules/@fontsource/chakra-petch/700.css:17 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-vietnamese-700-normal.woff | 5076 | node_modules/@fontsource/chakra-petch/700.css:17 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-ext-700-normal.woff2 | 9068 | node_modules/@fontsource/chakra-petch/700.css:27 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-ext-700-normal.woff | 12172 | node_modules/@fontsource/chakra-petch/700.css:27 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-700-normal.woff2 | 9900 | node_modules/@fontsource/chakra-petch/700.css:37 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-700-normal.woff | 13332 | node_modules/@fontsource/chakra-petch/700.css:37 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/share-tech-mono/files/share-tech-mono-latin-400-normal.woff2 | 13500 | node_modules/@fontsource/share-tech-mono/400.css:7 | font vector outlines; pixel dimensions not applicable |
| node_modules/@fontsource/share-tech-mono/files/share-tech-mono-latin-400-normal.woff | 10236 | node_modules/@fontsource/share-tech-mono/400.css:7 | font vector outlines; pixel dimensions not applicable |

### Verification and scope limits

Metadata was measured locally using Pillow, ffprobe and GLB POSITION vertices transformed through the scene graph (accessor-bound results were cross-checked against actual vertices); no image generation or paid API was invoked. Trigger claims are source-path analysis, not a runtime capture or a phone playtest. Exact seeded prop/enemy/decal instance counts are **not found** as a constant; procedural generation changes them. Source and originals are untouched; only this report was created. The single-page JSON files use line1 where applicable; multi-line JSON key locations are shown in the generated tables.

A market-only B1 replacement set does **not** alone make every ordinary B1 seed original-free: seed selection can choose transit, and the existing preload/build gate remains broader than visible B1 dependencies. Removing unused boot dependencies or changing zone/gun scope would be separate implementation work.

## Floor 1 replacement checklist

| Group | Everything market B1 needs |
|---|---|
| textures | 13 market layers00–12 at full+half (26 files); 12 may fall back07; ceilings03 are reflection-visible. Floor02 replacements already exist locally. |
| props | 11 style kits + optional holdout console;8 used texture layers00,01,02,03,04,05,07,13 at full+half (16 images). Current boot also requires the other8 prop layers (all32 images total); procedural boxes/cylinders/etc have no external model. |
| atlases | signs10 market/lift frames; floor decals11 reachable frames; faces28 portrait frames; FX spark/zap16 frames; topdown4 fallback frames; current boot needs all13 world pages, topdown page, sign page, JSON indices and optional faces/floor pages. Preserve or deliberately rewrite unused manifest content before removal. |
| models | hero,warden,skitter,kite,gnat; pickups health,healthBig,armor,armorBig,ammoBullets,ammoShells,ammoCells,wKestrel,wBreaker. wLance is boot-requested but not placed on B1. Cache/power gems are procedural. |
| sfx | Reachable keys and measured files in section8; include storm/swarm, destruction,boosts,roll/arc/flare/OD,UI,pickups,lift. Breaker/reload_drum are needed if the existing B1 gun remains; all sound-table entries are currently preloaded. |
| music | title,market,lift whole-file loops; transit additionally if B1 remains seed-dependent. |
| voice | 13 market-B1 IDs in section10; intro_reply chains from intro; pickup voice not found; all configured voices are proactively preloaded after audio unlock. |
| UI art | title/full+half,4 ability icons (including phone roll),portrait atlas,inline emblem/wordmark,10 implant SVGs,CSS noise,radar/touch/HUD styling,fonts,favicons/apple icon,OG image and its upstream URLs. |

