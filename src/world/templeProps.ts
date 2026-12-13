// Art direction for the playable props in the temple arenas: one palette and one set of
// carved motifs per court (see render/courts.ts). Geometry lives in props.ts. This file is
// data only, so the look can be tuned without touching footprints, heights or behaviour.
import { realmFor, themeFor } from '../data/themes';
import { courtPalette } from '../gen/courtyards';

export type RGB = [number, number, number];
/** Flat-ish 2D polygons, each star-shaped about its own centroid, about one unit across. */
export type Glyph = [number, number][][];

/** 0 tide (B1, B3), 1 frost (B2), 2 cinder (B4-6), 3 grove (B7-9), the same pick as the floor paint. */
export type Biome = 0 | 1 | 2 | 3;
export const BIOMES = ['tide', 'frost', 'cinder', 'grove'] as const;

export function biomeFor(depth: number, seed: number): Biome {
  try {
    return courtPalette(depth, themeFor(depth, seed)) as Biome;
  } catch {
    const realm = realmFor(depth);
    return (realm ? realm + 1 : depth === 2 ? 1 : 0) as Biome;
  }
}

export interface TemplePalette {
  /** weathered stone: foot shadow, body and sunlit crown */
  stoneLo: RGB;
  stone: RGB;
  stoneHi: RGB;
  /** the floor of a flute */
  groove: RGB;
  /** freshly broken stone, two tones so the chiselled facets read from above */
  fresh: RGB;
  freshLo: RGB;
  /** the stepped base */
  base: RGB;
  baseHi: RGB;
  /** gilding, bright and rubbed through */
  gilt: RGB;
  giltLo: RGB;
  /** the court's living thing: coral, ice, ember, moss */
  life: RGB;
  lifeGlow: number;
  life2: RGB;
  /** relief medallions on the base */
  relief: RGB;
  /** v0 amphora glaze, foot to shoulder, with its painted band and figures */
  urnLo: RGB;
  urnHi: RGB;
  urnBand: RGB;
  urnFig: RGB;
  urnNeck: RGB;
  /** what the amphora holds, a faint glimmer in the mouth */
  urnGleam: RGB;
  /** inert drums: wooden casks and their hoops */
  caskWood: RGB;
  caskHoop: RGB;
  /** explosive drums: lacquer, black bands and the fire inside */
  fireBody: RGB;
  fireBand: RGB;
  fireGlow: RGB;
  fireHot: RGB;
  /** crates: bronze corner straps */
  strap: RGB;
}

export const PALETTES: Record<Biome, TemplePalette> = {
  // Poseidon's causeway: sea-washed aqua marble, gold leaf, coral and verdigris
  0: {
    stoneLo: [0.42, 0.62, 0.6],
    stone: [0.7, 0.9, 0.84],
    stoneHi: [0.94, 1.0, 0.92],
    groove: [0.2, 0.34, 0.38],
    fresh: [1.0, 0.95, 0.82],
    freshLo: [0.46, 0.56, 0.54],
    base: [0.1, 0.32, 0.35],
    baseHi: [0.22, 0.52, 0.5],
    gilt: [1.0, 0.78, 0.32],
    giltLo: [0.6, 0.38, 0.14],
    life: [1.0, 0.4, 0.3],
    lifeGlow: 0.12,
    life2: [0.16, 0.44, 0.34],
    relief: [1.0, 0.8, 0.36],
    urnLo: [0.04, 0.3, 0.34],
    urnHi: [0.2, 0.74, 0.7],
    urnBand: [0.94, 0.84, 0.6],
    urnFig: [0.04, 0.12, 0.16],
    urnNeck: [0.03, 0.07, 0.09],
    urnGleam: [0.3, 1.0, 0.9],
    caskWood: [0.66, 0.54, 0.4],
    caskHoop: [0.32, 0.66, 0.56],
    fireBody: [0.86, 0.13, 0.07],
    fireBand: [0.08, 0.04, 0.04],
    fireGlow: [1.0, 0.5, 0.1],
    fireHot: [1.0, 0.86, 0.38],
    strap: [0.36, 0.7, 0.58],
  },
  // the frozen archive: Parian marble gone blue with frost, lapis and pale gold
  1: {
    stoneLo: [0.5, 0.64, 0.88],
    stone: [0.8, 0.9, 1.0],
    stoneHi: [0.97, 0.99, 1.0],
    groove: [0.4, 0.54, 0.78],
    fresh: [0.9, 0.97, 1.0],
    freshLo: [0.42, 0.56, 0.8],
    base: [0.12, 0.2, 0.52],
    baseHi: [0.26, 0.4, 0.76],
    gilt: [0.96, 0.86, 0.56],
    giltLo: [0.56, 0.5, 0.36],
    life: [0.58, 0.92, 1.0],
    lifeGlow: 0.3,
    life2: [0.9, 0.98, 1.0],
    relief: [0.98, 0.9, 0.6],
    urnLo: [0.66, 0.74, 0.86],
    urnHi: [0.97, 0.98, 1.0],
    urnBand: [0.14, 0.26, 0.6],
    urnFig: [0.1, 0.2, 0.52],
    urnNeck: [0.12, 0.2, 0.46],
    urnGleam: [0.6, 0.95, 1.0],
    caskWood: [0.56, 0.6, 0.68],
    caskHoop: [0.82, 0.86, 0.92],
    fireBody: [0.9, 0.16, 0.08],
    fireBand: [0.08, 0.05, 0.06],
    fireGlow: [1.0, 0.48, 0.1],
    fireHot: [1.0, 0.86, 0.4],
    strap: [0.8, 0.84, 0.9],
  },
  // Hephaestus' quay and kilns: basalt, hammered bronze and a fire still living inside
  2: {
    stoneLo: [0.06, 0.06, 0.08],
    stone: [0.17, 0.16, 0.2],
    stoneHi: [0.34, 0.31, 0.36],
    groove: [0.08, 0.06, 0.06],
    fresh: [0.4, 0.34, 0.36],
    freshLo: [0.2, 0.17, 0.2],
    base: [0.16, 0.1, 0.08],
    baseHi: [0.34, 0.22, 0.16],
    gilt: [1.0, 0.72, 0.36],
    giltLo: [0.6, 0.36, 0.16],
    life: [1.0, 0.46, 0.1],
    lifeGlow: 1,
    life2: [1.0, 0.8, 0.36],
    relief: [1.0, 0.64, 0.3],
    urnLo: [0.06, 0.05, 0.05],
    urnHi: [0.2, 0.15, 0.13],
    urnBand: [0.9, 0.46, 0.2],
    urnFig: [0.92, 0.48, 0.22],
    urnNeck: [0.04, 0.03, 0.03],
    urnGleam: [1.0, 0.6, 0.2],
    caskWood: [0.34, 0.22, 0.16],
    caskHoop: [0.86, 0.54, 0.26],
    fireBody: [0.07, 0.06, 0.06],
    fireBand: [0.96, 0.78, 0.2],
    fireGlow: [1.0, 0.86, 0.36],
    fireHot: [1.0, 0.98, 0.78],
    strap: [0.86, 0.54, 0.26],
  },
  // the moonlit grove: moonstone, silver, ivy and Persephone's pomegranates
  3: {
    stoneLo: [0.44, 0.36, 0.62],
    stone: [0.8, 0.74, 0.96],
    stoneHi: [0.94, 0.92, 1.0],
    groove: [0.36, 0.3, 0.52],
    fresh: [0.96, 0.94, 1.0],
    freshLo: [0.46, 0.4, 0.64],
    base: [0.16, 0.09, 0.26],
    baseHi: [0.32, 0.2, 0.46],
    gilt: [1.0, 0.82, 0.42],
    giltLo: [0.58, 0.42, 0.2],
    life: [0.3, 0.62, 0.3],
    lifeGlow: 0,
    life2: [0.8, 0.1, 0.18],
    relief: [0.88, 0.92, 1.0],
    urnLo: [0.32, 0.12, 0.44],
    urnHi: [0.7, 0.42, 0.88],
    urnBand: [1.0, 0.8, 0.42],
    urnFig: [1.0, 0.8, 0.42],
    urnNeck: [0.1, 0.04, 0.14],
    urnGleam: [0.78, 0.5, 1.0],
    caskWood: [0.5, 0.34, 0.28],
    caskHoop: [0.9, 0.78, 0.46],
    fireBody: [0.88, 0.12, 0.08],
    fireBand: [0.08, 0.04, 0.05],
    fireGlow: [1.0, 0.52, 0.12],
    fireHot: [1.0, 0.88, 0.42],
    strap: [0.9, 0.78, 0.46],
  },
};

// The terracotta v1 amphora is not in a palette: mimics copy it (tools/blender/mimic.py), so it never changes.

// ---- carved and painted motifs ---------------------------------------------------------

const rect = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const rot = (p: [number, number][], a: number): [number, number][] => p.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);

/** Poseidon's trident. */
export const TRIDENT: Glyph = [
  rect(-0.07, -1, 0.07, 0.3),
  rect(-0.5, 0.18, 0.5, 0.32),
  rect(-0.5, 0.18, -0.36, 0.72),
  [[-0.5, 0.7], [-0.36, 0.7], [-0.43, 0.98]],
  rect(-0.07, 0.25, 0.07, 0.75),
  [[-0.13, 0.72], [0.13, 0.72], [0, 1.08]],
  rect(0.36, 0.18, 0.5, 0.72),
  [[0.36, 0.7], [0.5, 0.7], [0.43, 0.98]],
];

/** A six-armed frost star with a hexagonal heart. */
export const SNOWFLAKE: Glyph = [
  ...[0, 1, 2].map((i) => rot(rect(-0.07, -1, 0.07, 1), (i * Math.PI) / 3)),
  ...[0, 1, 2, 3, 4, 5].map((i) => rot([[0, 0.5], [0.26, 0.8], [0, 0.66], [-0.26, 0.8]], (i * Math.PI) / 3)),
  Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3) * 0.28, Math.sin((i * Math.PI) / 3) * 0.28] as [number, number]),
];

/** Hephaestus' hammer over a tongue of flame. */
export const FORGE: Glyph = [
  rect(-0.08, -0.95, 0.08, 0.35),
  rect(-0.55, 0.3, 0.5, 0.62),
  [[0.5, 0.3], [0.72, 0.38], [0.72, 0.54], [0.5, 0.62]],
  [[0, 1.05], [0.22, 0.78], [0.12, 0.66], [-0.12, 0.66], [-0.24, 0.8]],
];

/** A crescent moon for Artemis, built from a strip of quads (a crescent is not star-shaped). */
export const CRESCENT: Glyph = (() => {
  const out: [number, number][][] = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI * 0.8 + (i / n) * Math.PI * 1.6;
    const a1 = -Math.PI * 0.8 + ((i + 1) / n) * Math.PI * 1.6;
    const o = (a: number): [number, number] => [Math.cos(a) * 0.9, Math.sin(a) * 0.9];
    const inner = (a: number): [number, number] => [0.38 + Math.cos(a) * 0.62, Math.sin(a) * 0.62];
    out.push([o(a0), o(a1), inner(a1), inner(a0)]);
  }
  return out.map((p) => rot(p, Math.PI / 2));
})();

/** One curling breaker of the running-wave border. */
export const WAVE: Glyph = [
  [[-0.9, -0.5], [0.9, -0.5], [0.9, -0.2], [-0.9, -0.2]],
  [[-0.5, -0.25], [0.1, -0.25], [0.35, 0.2], [0.1, 0.62], [-0.3, 0.7], [-0.62, 0.35]],
  [[0.1, 0.62], [0.35, 0.2], [0.62, 0.42], [0.5, 0.74]],
];

/** A tongue of flame. */
export const FLAME: Glyph = [[[0, 1], [0.26, 0.5], [0.42, 0.02], [0.32, -0.42], [0, -0.6], [-0.32, -0.42], [-0.42, 0.04], [-0.2, 0.36], [-0.06, 0.22]]];

/** A pair of laurel leaves on a stem. */
export const LAUREL: Glyph = [
  rect(-0.04, -0.8, 0.04, 0.6),
  rot([[0, 0], [0.18, 0.2], [0, 0.66], [-0.18, 0.2]], -0.7).map(([x, y]) => [x + 0.04, y - 0.3] as [number, number]),
  rot([[0, 0], [0.18, 0.2], [0, 0.66], [-0.18, 0.2]], 0.7).map(([x, y]) => [x - 0.04, y - 0.05] as [number, number]),
  [[0, 0.5], [0.14, 0.72], [0, 1.0], [-0.14, 0.72]],
];

/** The relief on each face of a plinth base, and the figure on each amphora, per court. */
export const RELIEF: Record<Biome, Glyph> = { 0: TRIDENT, 1: SNOWFLAKE, 2: FORGE, 3: CRESCENT };
export const URN_FIG: Record<Biome, Glyph> = { 0: WAVE, 1: SNOWFLAKE, 2: FLAME, 3: LAUREL };

/** A flame tooth for the warning band around explosive drums. */
export const HAZARD_TOOTH: Glyph = [[[-0.5, -0.5], [0.5, -0.5], [0, 0.6]]];
