import * as THREE from 'three';
import { Rng } from '../core/rng';
import {
  Kit,
  MAT,
  MO,
  ball,
  box,
  chip,
  cone,
  cyl,
  facet,
  fluted,
  hash3,
  lathe,
  mixRgb,
  mtx,
  mulRgb,
  octa,
  sheet,
  smooth,
  span,
  torus,
  tube,
  v3,
  rgb,
  type Rgb,
  type V3,
} from './ruinKit';

// The sculpted prop library for ruins.ts. Every template sits on its own origin (y = 0 is where it
// meets the rock, or the top of the shaft for capitals) and is built once per floor, in the realm's
// palette, the first time the placement asks for it.

export interface Pal {
  basalt: Rgb;
  marble: Rgb;
  pale: Rgb;
  gold: Rgb;
  water: Rgb;
  bronze: Rgb;
  terra: Rgb;
  stain: Rgb;
  leaf: Rgb;
  leafHi: Rgb;
  bark: Rgb;
}

export function palette(realm: number): Pal {
  const t = [
    [0x22475c, 0x90babb, 0xc4d9c9, 0xe6a84e, 0x36eadc, 0x9a6a3a, 0x9c5a3c, 0x2f5a4a, 0x2a5a3a, 0x8aa04a, 0x3d3a30],
    [0x281728, 0x9a5037, 0x563747, 0xfbac42, 0xff7621, 0x8c5a2c, 0x7a3524, 0x1a0c10, 0x3a2a20, 0x6a4a30, 0x2a1a18],
    [0x1c243f, 0x9e88b9, 0xd7b8d5, 0xdaac64, 0x7af9e6, 0x7d6a8a, 0x8a4a5a, 0x2c4a3c, 0x2e5a4e, 0x8fb6a6, 0x3a2a35],
  ][realm].map((h) => rgb(h));
  const [basalt, marble, pale, gold, water, bronze, terra, stain, leaf, leafHi, bark] = t;
  return { basalt, marble, pale, gold, water, bronze, terra, stain, leaf, leafHi, bark };
}

export interface Tpl {
  name: string;
  geo: THREE.BufferGeometry;
  /** highest point above the origin */
  top: number;
  /** extra bounding radius for vertex motion */
  pad: number;
}

/** Height of the column base (plinth and mouldings); the shaft starts here. */
export const BASE_H = 0.48;
/** Underside of each capital's abacus, where icicles hang. */
export const ABACUS: Record<string, number> = { capDoric: 0.18, capIonic: 0.36, capCorinth: 0.51 };

const tau = Math.PI * 2;
const W: Rgb = [1, 1, 1];
const PI = Math.PI;

type Build = (L: RuinLibrary) => { kit: Kit; pad?: number };

export class RuinLibrary {
  readonly P: Pal;
  private cache = new Map<string, Tpl>();
  constructor(
    readonly realm: number,
    readonly frozen: boolean,
  ) {
    this.P = palette(realm);
  }
  /** The stone kind for columns: the ember realm's basalt shows glowing veins. */
  get stone() {
    return this.realm === 1 ? MAT.stone : MAT.marble;
  }
  get(name: string): Tpl {
    let t = this.cache.get(name);
    if (!t) {
      const make = BUILDS[name];
      if (!make) throw new Error(`no ruin template ${name}`);
      const { kit, pad = 0.3 } = make(this);
      const geo = kit.build();
      geo.computeBoundingBox();
      t = { name, geo, top: geo.boundingBox!.max.y, pad };
      this.cache.set(name, t);
    }
    return t;
  }
}

// ---------------------------------------------------------------- columns

function colBase(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  k.add(box(1.56, 0.17, 1.56), mtx(0, 0.085, 0), { c: P.basalt, m: MAT.stone });
  k.add(box(1.46, 0.05, 1.46), mtx(0, 0.195, 0), { c: mixRgb(P.basalt, P.marble, 0.5), m: MAT.stone });
  const mould: [number, number][] = [
    [0.7, 0.21], [0.74, 0.25], [0.74, 0.29], [0.69, 0.33], [0.6, 0.34], [0.56, 0.37],
    [0.59, 0.4], [0.63, 0.42], [0.63, 0.44], [0.58, 0.465], [0.5, 0.48],
  ];
  k.add(lathe(mould, 24), null, {
    c: (p) => (p.y > 0.335 && p.y < 0.41 ? mulRgb(P.marble, 0.55) : P.marble),
    m: L.stone,
  });
  k.add(torus(0.535, 0.03, 5, 24), mtx(0, 0.455, 0, PI / 2), { c: P.gold, m: MAT.gold });
  return { kit: k };
}

function colShaft(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(false);
  // A unit-height drum: the placement scales it to the shaft's length. Algae, soot or moss
  // stains the lower fifth; the arrises catch a little more light near the top.
  k.add(fluted(0.5, 0.44, 1, 20, 4, 0.085, 0.022), null, {
    c: (p) => mulRgb(mixRgb(P.stain, P.pale, smooth(0.0, 0.24, p.y)), 0.82 + 0.18 * smooth(0.5, 1, p.y)),
    m: L.stone,
    cav: 0.55,
  });
  return { kit: k };
}

function capitalNeck(k: Kit, P: Pal) {
  k.add(torus(0.45, 0.03, 5, 24), mtx(0, 0.03, 0, PI / 2), { c: P.gold, m: MAT.gold });
}

function capDoric(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(false);
  capitalNeck(k, P);
  k.add(lathe([[0.43, 0.0], [0.46, 0.06], [0.54, 0.11], [0.63, 0.15], [0.67, 0.18], [0.6, 0.19]], 24), null, { c: P.marble, m: L.stone });
  k.add(box(1.42, 0.035, 1.42), mtx(0, 0.2, 0), { c: P.gold, m: MAT.gold });
  k.add(box(1.36, 0.15, 1.36), mtx(0, 0.29, 0), { c: P.marble, m: L.stone });
  k.add(box(1.04, 0.03, 1.04), mtx(0, 0.375, 0), { c: mixRgb(P.pale, W, 0.12), m: L.stone });
  // A gilt rosette carved on the abacus.
  k.add(lathe([[0.13, 0], [0.11, 0.03], [0.05, 0.05], [0.0, 0.055]], 12), mtx(0, 0.39, 0), { c: P.gold, m: MAT.gold });
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8;
    k.add(ball(0), mtx(Math.cos(a) * 0.2, 0.395, Math.sin(a) * 0.2, 0, -a, 0, 0.09, 0.022, 0.045), { c: P.gold, m: MAT.gold });
  }
  return { kit: k };
}

function capIonic(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(false);
  capitalNeck(k, P);
  k.add(lathe([[0.43, 0], [0.47, 0.05], [0.52, 0.1], [0.5, 0.13]], 24), null, { c: P.marble, m: L.stone });
  // Egg-and-dart moulding.
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    k.add(ball(0), mtx(Math.cos(a) * 0.5, 0.08, Math.sin(a) * 0.5, 0, -a, 0, 0.045, 0.05, 0.065), { c: P.gold, m: MAT.gold });
  }
  // Canalis and the two scrolled bolsters, belted in gold.
  k.add(box(0.96, 0.13, 1.0), mtx(0, 0.27, 0), { c: P.marble, m: L.stone });
  for (const x of [-0.48, 0.48]) {
    k.add(cyl(0.19, 0.19, 16, false), span(v3(x, 0.24, -0.58), v3(x, 0.24, 0.58)), { c: P.marble, m: L.stone });
    k.add(torus(0.2, 0.026, 4, 16), mtx(x, 0.24, 0), { c: P.gold, m: MAT.gold });
    // Volute spiral on the face toward the camera.
    const pts: V3[] = [];
    for (let i = 0; i <= 28; i++) {
      const t = i / 28;
      const r = 0.175 * (1 - t * 0.82);
      const a = t * 2.3 * tau * Math.sign(x);
      pts.push(v3(x + r * Math.cos(a), 0.24 + r * Math.sin(a), 0.585));
    }
    k.add(tube(pts, 0.02, 28, 3), null, { c: P.gold, m: MAT.gold });
    k.add(ball(0), mtx(x, 0.24, 0.585, 0, 0, 0, 0.035), { c: P.gold, m: MAT.gold });
  }
  k.add(box(1.24, 0.025, 1.2), mtx(0, 0.355, 0), { c: P.gold, m: MAT.gold });
  k.add(box(1.2, 0.07, 1.16), mtx(0, 0.4, 0), { c: P.marble, m: L.stone });
  return { kit: k };
}

function acanthus(k: Kit, n: number, r0: number, y0: number, hh: number, yaw0: number, c: (p: V3) => Rgb, stone: number) {
  const leaf = sheet(2, 4, (u, v) => {
    const s = u * 2 - 1;
    const w = 0.12 * (1 - v * 0.55) * s;
    const r = 0.04 * v + 0.15 * v * v * v - 0.03 * (1 - s * s);
    return [w, v * hh - 0.05 * v ** 4, r];
  });
  for (let i = 0; i < n; i++) {
    const a = yaw0 + (tau * i) / n;
    const m = mtx(Math.sin(a) * r0, y0, Math.cos(a) * r0, 0, a, 0);
    k.add(leaf, m, { c, m: stone });
  }
}

function capCorinth(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(false);
  capitalNeck(k, P);
  k.add(lathe([[0.43, 0], [0.44, 0.15], [0.47, 0.3], [0.53, 0.42], [0.6, 0.5], [0.55, 0.51]], 24), null, {
    c: mulRgb(P.marble, 0.8),
    m: L.stone,
  });
  acanthus(k, 8, 0.43, 0.02, 0.27, 0, (p) => mixRgb(P.marble, P.pale, smooth(0.05, 0.25, p.y)), L.stone);
  acanthus(k, 8, 0.45, 0.13, 0.36, PI / 8, (p) => mixRgb(P.pale, P.gold, smooth(0.4, 0.5, p.y)), L.stone);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    k.add(torus(0.07, 0.024, 4, 10, PI * 1.4), mtx(x * 0.47, 0.47, z * 0.47, 0, Math.atan2(x, z) + PI / 2, 0), { c: P.gold, m: MAT.gold });
    // The abacus horns give the capital its four-pointed silhouette from above.
    k.add(box(0.22, 0.085, 0.22), mtx(x * 0.53, 0.56, z * 0.53, 0, PI / 4, 0), { c: P.marble, m: L.stone });
  }
  k.add(box(1.2, 0.025, 1.2), mtx(0, 0.505, 0), { c: P.gold, m: MAT.gold });
  k.add(box(1.14, 0.085, 1.14), mtx(0, 0.56, 0), { c: P.marble, m: L.stone });
  k.add(ball(1), mtx(0, 0.56, 0.6, 0, 0, 0, 0.07, 0.07, 0.045), { c: P.gold, m: MAT.gold });
  k.add(lathe([[0.16, 0], [0.12, 0.03], [0.05, 0.05], [0.0, 0.055]], 12), mtx(0, 0.6, 0), { c: P.gold, m: MAT.gold });
  return { kit: k };
}

/** The snapped top of a broken shaft: fluted wall with a jagged rim and a rough, paler break. */
function colBreak(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(false);
  const seg = 80,
    R = 0.44,
    rnd = new Rng(911);
  const tops: number[] = [];
  const ph = rnd.range(0, tau);
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * tau;
    const t = 0.05 + 0.17 * (0.5 + 0.5 * Math.sin(a * 2 + ph)) * (0.55 + 0.45 * hash3(i % seg, 3, 7)) + (hash3(i % seg, 9, 1) > 0.85 ? 0.08 : 0);
    tops.push(t);
  }
  tops[seg] = tops[0];
  const pos: number[] = [],
    cav: number[] = [];
  const ring = (i: number, y: number) => {
    const a = (i / seg) * tau;
    const g = Math.sin(PI * ((i % 4) / 4));
    const r = R * (1 - 0.085 * g);
    return [Math.cos(a) * r, y, Math.sin(a) * r, g] as const;
  };
  const push = (...vs: (readonly number[])[]) => {
    for (const v of vs) {
      pos.push(v[0], v[1], v[2]);
      cav.push(v[3] ?? 0);
    }
  };
  for (let i = 0; i < seg; i++) {
    const a0 = ring(i, 0),
      a1 = ring(i + 1, 0),
      b0 = ring(i, tops[i]),
      b1 = ring(i + 1, tops[i + 1]);
    push(a0, b0, a1, b0, b1, a1);
  }
  const wall = new THREE.BufferGeometry();
  wall.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wall.setAttribute('cav', new THREE.Float32BufferAttribute(cav, 1));
  wall.computeVertexNormals();
  k.add(wall, null, { c: P.pale, m: L.stone, cav: 0.55 });
  // The break: an uneven fan from a low centre to the rim, with an inner ring of chips.
  const cap: number[] = [];
  const inner = (i: number) => {
    const a = (i / seg) * tau;
    return [Math.cos(a) * 0.25, tops[i] * 0.55 + 0.03 * hash3(i % seg, 5, 5), Math.sin(a) * 0.25];
  };
  const c0 = [0, 0.07, 0];
  for (let i = 0; i < seg; i += 2) {
    const o0 = ring(i, tops[i]),
      o1 = ring(i + 2, tops[i + 2]);
    const n0 = inner(i),
      n1 = inner(i + 2);
    cap.push(...c0, ...n1, ...n0);
    cap.push(...n0, ...n1, o0[0], o0[1], o0[2]);
    cap.push(...n1, o1[0], o1[1], o1[2], o0[0], o0[1], o0[2]);
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(cap, 3));
  top.computeVertexNormals();
  const fresh = mixRgb(P.pale, [0.95, 0.88, 0.78], 0.3);
  k.add(top, null, { c: (p) => mulRgb(fresh, 0.75 + 0.25 * smooth(0.04, 0.2, p.y)), m: L.stone });
  return { kit: k };
}

/** Ivy or algae climbing a shaft: shares the shaft's matrix (unit height). */
function ivy(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(false);
  const pts: V3[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40,
      a = t * 2.1 * tau;
    pts.push(v3(Math.cos(a) * 0.5, t * 0.92, Math.sin(a) * 0.5));
  }
  k.add(tube(pts, 0.018, 40, 3), null, { c: mulRgb(P.leaf, 0.6), m: MAT.flora });
  for (let i = 0; i < 22; i++) {
    const t = (i + 0.5) / 22,
      a = t * 2.1 * tau + (i % 2 ? 0.25 : -0.25);
    const c = i % 3 ? P.leaf : P.leafHi;
    k.add(ball(0), mtx(Math.cos(a) * 0.53, t * 0.92, Math.sin(a) * 0.53, 0, -a, 0.4, 0.035, 0.06, 0.085), { c, m: MAT.flora, mo: MO.sway, k: 0.05 });
  }
  return { kit: k };
}

/** Icicles hanging from an abacus edge: origin at its underside. */
function icicles() {
  const k = new Kit(false);
  const rnd = new Rng(57);
  const ice = rgb(0xc1f6ff, 0.8);
  const drop = (x: number, z: number) => {
    const len = rnd.range(0.12, 0.38),
      r = rnd.range(0.025, 0.045);
    k.add(cone(1, 1, 5), mtx(x, -len / 2, z, PI, 0, 0, r, len, r), { c: (p) => mixRgb(ice, rgb(0x5db9e9), smooth(0, -0.35, p.y)), m: MAT.crystal, mo: MO.shimmer, k: x });
  };
  for (let i = 0; i < 8; i++) drop(-0.6 + (1.2 * i) / 7, 0.63);
  for (let i = 0; i < 4; i++) {
    drop(-0.63, -0.45 + 0.3 * i);
    drop(0.63, -0.45 + 0.3 * i);
  }
  return { kit: k };
}

// ---------------------------------------------------------------- finials (door columns)

function lantern(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(false);
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3 + 0.5;
    k.add(cyl(0.016, 0.02, 4), span(v3(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2), v3(Math.cos(a) * 0.12, 0.19, Math.sin(a) * 0.12)), { c: P.gold, m: MAT.gold });
  }
  k.add(torus(0.14, 0.02, 4, 16), mtx(0, 0.19, 0, PI / 2), { c: P.gold, m: MAT.gold });
  k.add(ball(1), mtx(0, 0.34, 0, 0, 0, 0, 0.16), { c: mulRgb(P.water, 0.9), m: MAT.glow, mo: MO.bob });
  k.add(cone(1, 1, 6), mtx(0, 0.55, 0, 0, 0, 0, 0.04, 0.12, 0.04), { c: P.gold, m: MAT.glow, mo: MO.bob });
  return { kit: k, pad: 0.5 };
}

function flames(k: Kit, base: number, n: number, spread: number, hMin: number, hMax: number, seed: number) {
  const rnd = new Rng(seed);
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n + rnd.range(-0.3, 0.3);
    const r = i ? spread : 0;
    const h = i ? rnd.range(hMin, (hMin + hMax) / 2) : hMax;
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    k.add(cone(1, 1, 5), mtx(x, base + h / 2 - 0.05, z, 0, a, i ? 0.18 * Math.sign(x || 1) : 0, i ? 0.16 : 0.22, h, i ? 0.16 : 0.22), {
      c: i ? rgb(0xff4f12) : rgb(0xffbf46),
      m: MAT.glow,
      mo: MO.flame,
      k: base,
    });
  }
}

function embersIn(k: Kit, y: number, n: number, r: number, seed: number) {
  const rnd = new Rng(seed);
  for (let i = 0; i < n; i++)
    k.add(octa(), mtx(rnd.range(-r, r), y + rnd.range(0, 0.2), rnd.range(-r, r), 0, 0, 0, 0.028), {
      c: rgb(0xffa040, 1.2),
      m: MAT.glow,
      mo: MO.rise,
      k: i / n + rnd.range(0, 0.1),
    });
}

function fireBowl(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(false);
  k.add(lathe([[0.16, 0], [0.1, 0.06], [0.1, 0.1], [0.22, 0.14], [0.4, 0.22], [0.5, 0.3], [0.46, 0.31]], 18), null, { c: P.bronze, m: MAT.bronze });
  k.add(torus(0.48, 0.032, 4, 20), mtx(0, 0.3, 0, PI / 2), { c: P.gold, m: MAT.gold });
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6;
    k.add(chip(i + 3), mtx(Math.cos(a) * 0.22, 0.27, Math.sin(a) * 0.22, 0, a, 0, 0.12, 0.08, 0.12), { c: rgb(0xff5a10, 0.55), m: MAT.glow });
  }
  flames(k, 0.28, 5, 0.22, 0.6, 1.1, 41);
  embersIn(k, 0.5, 5, 0.2, 77);
  return { kit: k, pad: 2.4 };
}

function lotus(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(false);
  k.add(lathe([[0.18, 0], [0.12, 0.05], [0.16, 0.1], [0.14, 0.11]], 14), null, { c: P.gold, m: MAT.gold });
  const petal = sheet(2, 3, (u, v) => {
    const s = u * 2 - 1;
    return [s * 0.08 * Math.sin(PI * (0.15 + 0.85 * v)), v * 0.26, 0.05 + v * 0.1 + 0.08 * v * v - 0.02 * (1 - s * s)];
  });
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8;
    k.add(petal, mtx(0, 0.08, 0, 0, a, 0), { c: (p) => mixRgb(P.pale, rgb(0xf3a6d8), smooth(0.1, 0.32, p.y)), m: MAT.flora });
  }
  k.add(ball(1), mtx(0, 0.3, 0, 0, 0, 0, 0.13), { c: mulRgb(P.water, 0.85), m: MAT.glow, mo: MO.bob });
  return { kit: k, pad: 0.5 };
}

// ---------------------------------------------------------------- ornaments and fragments

function drum(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  k.add(fluted(0.45, 0.45, 0.74, 20, 1, 0.085, 0), mtx(-0.37, 0.4, 0, 0, 0, -PI / 2), { c: P.pale, m: L.stone, cav: 0.55 });
  const disc = new THREE.CircleGeometry(0.43, 20);
  const fresh = mixRgb(P.pale, [0.95, 0.88, 0.78], 0.25);
  k.add(disc, mtx(0.37, 0.4, 0, 0, PI / 2, 0), { c: fresh, m: L.stone });
  k.add(disc, mtx(-0.37, 0.4, 0, 0, -PI / 2, 0), { c: fresh, m: L.stone });
  k.add(chip(5), mtx(0.55, 0.06, 0.32, 0, 0.4, 0, 0.11, 0.08, 0.09), { c: P.pale, m: L.stone });
  k.add(chip(6), mtx(-0.5, 0.05, -0.36, 0, 1.2, 0, 0.08, 0.06, 0.1), { c: P.marble, m: L.stone });
  return { kit: k };
}

function rubble(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  const rnd = new Rng(23);
  const cols = [P.pale, P.marble, P.basalt, P.pale, P.marble, mixRgb(P.basalt, P.pale, 0.5), P.pale];
  for (let i = 0; i < 7; i++) {
    const a = rnd.range(0, tau),
      r = i ? rnd.range(0.2, 0.62) : 0;
    const s = i ? rnd.range(0.09, 0.2) : 0.26;
    k.add(chip(i * 7 + 1), mtx(Math.cos(a) * r, s * 0.45, Math.sin(a) * r, rnd.range(0, 1), rnd.range(0, tau), 0, s * 1.2, s * 0.8, s), { c: cols[i], m: L.stone });
  }
  // A shard of gilded moulding among the stones.
  k.add(box(0.36, 0.06, 0.12), mtx(0.18, 0.05, 0.3, 0, 0.6, 0.12), { c: P.marble, m: L.stone });
  k.add(box(0.36, 0.022, 0.13), mtx(0.18, 0.09, 0.3, 0, 0.6, 0.12), { c: P.gold, m: MAT.gold });
  return { kit: k };
}

function frieze(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  k.add(box(1.3, 0.46, 0.6), mtx(0, 0.23, 0), { c: P.marble, m: L.stone });
  k.add(box(1.38, 0.08, 0.66), mtx(0, 0.5, 0), { c: P.pale, m: L.stone });
  const dark = mulRgb(P.basalt, 0.6);
  for (const x of [-0.5, 0, 0.5]) {
    k.add(box(0.17, 0.34, 0.03), mtx(x, 0.24, 0.31), { c: mulRgb(P.pale, 0.92), m: L.stone });
    for (const g of [-0.035, 0.035]) k.add(box(0.025, 0.3, 0.01), mtx(x + g, 0.24, 0.327), { c: dark, m: MAT.stone });
  }
  for (const x of [-0.25, 0.25]) {
    k.add(cyl(0.09, 0.09, 12, false), mtx(x, 0.24, 0.31, PI / 2, 0, 0, 1, 0.03, 1), { c: P.gold, m: MAT.gold });
    k.add(ball(0), mtx(x, 0.24, 0.33, 0, 0, 0, 0.035), { c: P.gold, m: MAT.gold });
  }
  // Greek key on the cornice face.
  const segs: [number, number, number, number][] = [
    [0, 0, 0, 4], [0, 4, 4, 4], [4, 4, 4, 1], [4, 1, 2, 1], [2, 1, 2, 2], [0, 0, 5, 0],
  ];
  const sx = 0.044,
    sy = 0.013,
    t = 0.009;
  for (let u = 0; u < 6; u++) {
    const ox = -0.66 + u * 5 * sx;
    for (const [x0, y0, x1, y1] of segs) {
      const cx = ox + ((x0 + x1) / 2) * sx,
        cy = 0.475 + ((y0 + y1) / 2) * sy;
      k.add(box(Math.abs(x1 - x0) * sx + t, Math.abs(y1 - y0) * sy + t, 0.012), mtx(cx, cy, 0.335), { c: P.gold, m: MAT.gold });
    }
  }
  return { kit: k };
}

function amphora(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  const pr: [number, number][] = [
    [0.0, 0], [0.11, 0], [0.13, 0.03], [0.09, 0.07], [0.14, 0.12], [0.24, 0.25], [0.3, 0.4], [0.31, 0.52],
    [0.27, 0.66], [0.18, 0.76], [0.1, 0.82], [0.085, 0.9], [0.12, 0.93], [0.1, 0.95], [0.07, 0.95],
  ];
  const dark = mulRgb(P.basalt, 0.5);
  k.add(lathe(pr, 16), null, {
    c: (p) => {
      if (p.y > 0.915) return P.gold;
      if (p.y > 0.43 && p.y < 0.445) return P.gold;
      if (p.y > 0.6 && p.y < 0.615) return P.gold;
      return p.y > 0.445 && p.y < 0.6 ? dark : P.terra;
    },
    m: MAT.stone,
  });
  const handle = mtx(0.2, 0.72, 0, 0, 0, -0.9);
  k.add(torus(0.11, 0.022, 4, 10, PI), handle, { c: P.terra, m: MAT.stone });
  k.add(torus(0.11, 0.022, 4, 10, PI), new THREE.Matrix4().makeRotationY(PI).multiply(handle), { c: P.terra, m: MAT.stone });
  return { kit: k };
}

function stele(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  k.add(box(0.8, 0.12, 0.26), mtx(0, 0.06, 0), { c: P.basalt, m: MAT.stone });
  k.add(box(0.72, 1.2, 0.16), mtx(0, 0.72, 0), { c: P.marble, m: L.stone });
  k.add(cyl(1, 1, 3, false), mtx(0, 1.445, 0, -PI / 2, 0, 0, 0.42, 0.18, 0.26), { c: P.pale, m: L.stone });
  k.add(ball(0), mtx(0, 1.72, 0, 0, 0, 0, 0.05), { c: P.gold, m: MAT.gold });
  // Carved sun disc and a band of waves.
  k.add(torus(0.17, 0.024, 4, 20), mtx(0, 0.92, 0.085), { c: P.gold, m: MAT.gold });
  k.add(cyl(0.1, 0.1, 12, false), mtx(0, 0.92, 0.085, PI / 2, 0, 0, 1, 0.02, 1), { c: P.gold, m: MAT.gold });
  for (let i = 0; i < 3; i++) k.add(torus(0.08, 0.018, 3, 8, PI), mtx(-0.2 + i * 0.2, 0.5, 0.085), { c: P.gold, m: MAT.gold });
  return { kit: k };
}

// ---------------------------------------------------------------- the sea (realm 0)

function lum(lo: number, hi: number, y0: number, y1: number) {
  return (p: V3): Rgb => {
    const v = lo + (hi - lo) * smooth(y0, y1, p.y);
    return [v, v * 0.97, v * 0.94];
  };
}

function coral() {
  const k = new Kit(true);
  const rnd = new Rng(1301);
  const col = lum(0.32, 1.0, 0, 1.3);
  const grow = (a: V3, d: V3, len: number, r: number, depth: number) => {
    const b = a.clone().addScaledVector(d, len);
    k.add(cyl(r * 0.72, r, 5), span(a, b), { c: col, m: MAT.coral, mo: MO.sway, k: 0.22 });
    if (!depth) {
      k.add(octa(), mtx(b.x, b.y, b.z, 0, 0, 0, r * 1.4), { c: [1.15, 1.1, 1.05], m: MAT.coral, mo: MO.sway, k: 0.22 });
      return;
    }
    const n = depth === 3 ? 3 : rnd.chance(0.5) ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const nd = d.clone().add(v3(rnd.range(-0.9, 0.9), rnd.range(0.15, 0.55), rnd.range(-0.9, 0.9))).normalize();
      grow(b, nd, len * rnd.range(0.66, 0.8), r * 0.7, depth - 1);
    }
  };
  grow(v3(0, -0.05, 0), v3(0, 1, 0), 0.42, 0.08, 3);
  return { kit: k, pad: 0.4 };
}

function fan() {
  const k = new Kit(true);
  const rnd = new Rng(77);
  const col = lum(0.35, 1.0, 0, 1.4);
  const grow = (a: V3, ang: number, len: number, r: number, depth: number) => {
    const b = a.clone().add(v3(Math.sin(ang) * len, Math.cos(ang) * len, rnd.range(-0.03, 0.03)));
    k.add(cyl(r * 0.75, r, 4), span(a, b), { c: col, m: MAT.coral, mo: MO.sway, k: 0.32 });
    if (!depth) return;
    const spread = rnd.range(0.3, 0.55);
    grow(b, ang - spread, len * rnd.range(0.68, 0.8), r * 0.75, depth - 1);
    grow(b, ang + spread, len * rnd.range(0.68, 0.8), r * 0.75, depth - 1);
  };
  grow(v3(0, 0, 0), 0, 0.3, 0.05, 5);
  return { kit: k, pad: 0.5 };
}

function kelp(L: RuinLibrary) {
  const k = new Kit(true);
  const rnd = new Rng(5);
  const lo = mulRgb(rgb(0x2c4a2a), L.realm === 2 ? 0.8 : 1),
    hi = rgb(0x8aa04a);
  for (let i = 0; i < 4; i++) {
    const ox = rnd.range(-0.24, 0.24),
      oz = rnd.range(-0.24, 0.24),
      H = rnd.range(1.3, 2.3),
      ph = rnd.range(0, tau),
      lean = rnd.range(-0.3, 0.3);
    const blade = sheet(2, 7, (u, v) => {
      const s = u * 2 - 1;
      const w = 0.1 * (1 - v * 0.55) * s;
      const tw = v * 2.4 + ph;
      return [ox + Math.cos(tw) * w + lean * v * v, v * H, oz + Math.sin(tw) * w + 0.02 * (1 - s * s)];
    });
    k.add(blade, null, { c: (p) => mixRgb(lo, hi, smooth(0, H, p.y)), m: MAT.flora, mo: MO.sway, k: 1 });
    // Gas floats along the blade.
    for (let j = 1; j < 4; j++) {
      const v = j / 4;
      k.add(ball(0), mtx(ox + lean * v * v, v * H, oz, 0, 0, 0, 0.04), { c: mulRgb(hi, 1.2), m: MAT.flora, mo: MO.sway, k: 1 });
    }
  }
  return { kit: k, pad: 0.7 };
}

function anemone() {
  const k = new Kit(true);
  const rnd = new Rng(31);
  k.add(lathe([[0.12, 0], [0.14, 0.08], [0.12, 0.2], [0.17, 0.26], [0.15, 0.28], [0.05, 0.27]], 12), null, { c: lum(0.35, 0.8, 0, 0.28), m: MAT.coral });
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16 + rnd.range(-0.1, 0.1);
    const r1 = rnd.range(0.27, 0.34);
    const a0 = v3(Math.cos(a) * 0.12, 0.26, Math.sin(a) * 0.12),
      b = v3(Math.cos(a) * r1, 0.42 + rnd.range(0, 0.08), Math.sin(a) * r1);
    k.add(cyl(0.008, 0.024, 4), span(a0, b), { c: [0.85, 0.82, 0.8], m: MAT.coral, mo: MO.sway, k: 0.9 });
    k.add(octa(), mtx(b.x, b.y, b.z, 0, 0, 0, 0.026), { c: [1.3, 1.25, 1.2], m: MAT.coral, mo: MO.sway, k: 0.9 });
  }
  return { kit: k };
}

function sponge() {
  const k = new Kit(true);
  const rnd = new Rng(8);
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3 + rnd.range(0, 0.5),
      x = Math.cos(a) * 0.17,
      z = Math.sin(a) * 0.17;
    const h = rnd.range(0.3, 0.6),
      r = rnd.range(0.1, 0.15);
    const g = lathe([[r * 0.8, 0], [r * 1.1, h * 0.3], [r * 1.15, h * 0.85], [r * 1.22, h], [r * 0.88, h * 0.98], [r * 0.76, h * 0.4]], 10);
    k.add(g, mtx(x, 0, z), {
      c: (p, n) => ((p.x - x) * n.x + (p.z - z) * n.z < 0 ? [0.25, 0.22, 0.2] : [0.85, 0.82, 0.75]),
      m: MAT.coral,
    });
  }
  return { kit: k };
}

function urchins() {
  const k = new Kit(true);
  const rnd = new Rng(19);
  const dirs: V3[] = [];
  for (let i = 0; i < 14; i++) {
    const y = 1 - (i + 0.5) / 14,
      r = Math.sqrt(1 - y * y),
      a = i * 2.399;
    dirs.push(v3(Math.cos(a) * r, y * 0.9 + 0.1, Math.sin(a) * r).normalize());
  }
  for (let u = 0; u < 3; u++) {
    const c = v3(rnd.range(-0.35, 0.35), 0.06, rnd.range(-0.35, 0.35));
    k.add(ball(0), mtx(c.x, c.y, c.z, 0, 0, 0, 0.09, 0.07, 0.09), { c: rgb(0x3a1a4a), m: MAT.coral });
    for (const d of dirs) k.add(cyl(0.003, 0.012, 3), span(c.clone().addScaledVector(d, 0.06), c.clone().addScaledVector(d, 0.21)), { c: rgb(0x5a2a6a), m: MAT.coral });
  }
  const star = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * tau,
      r = i % 2 ? 0.06 : 0.17;
    if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else star.moveTo(r, 0);
  }
  const sg = new THREE.ExtrudeGeometry(star, { depth: 0.03, bevelEnabled: false });
  for (let s = 0; s < 2; s++)
    k.add(sg, mtx(rnd.range(-0.4, 0.4), 0.035, rnd.range(-0.4, 0.4), -PI / 2, rnd.range(0, tau), 0), { c: rgb(s ? 0xff7a3a : 0xe0503a), m: MAT.coral });
  return { kit: k };
}

function weed(L: RuinLibrary) {
  const k = new Kit(true);
  const rnd = new Rng(12);
  for (let i = 0; i < 8; i++) {
    const ox = rnd.range(-0.25, 0.25),
      oz = rnd.range(-0.25, 0.25),
      H = rnd.range(0.35, 0.85),
      lx = rnd.range(-0.3, 0.3),
      lz = rnd.range(-0.3, 0.3);
    const blade = sheet(1, 4, (u, v) => [ox + (u - 0.5) * 0.07 * (1 - v) + lx * v * v, v * H, oz + lz * v * v]);
    k.add(blade, null, { c: (p) => mixRgb(mulRgb(L.P.leaf, 0.6), L.P.leafHi, smooth(0, 0.8, p.y)), m: MAT.flora, mo: MO.sway, k: 1 });
  }
  return { kit: k, pad: 0.5 };
}

function clam() {
  const k = new Kit(true);
  const shell = (p: V3): Rgb => {
    const v = 0.55 + 0.45 * smooth(0, 0.3, p.y);
    return [v * 0.9, v * 0.85, v * 0.95];
  };
  k.add(new THREE.SphereGeometry(1, 12, 4, 0, tau, PI / 2, PI / 2), mtx(0, 0.12, 0, 0, 0, 0, 0.32, 0.12, 0.24), { c: shell, m: MAT.coral });
  const hinge = new THREE.Matrix4().makeTranslation(0, 0.12, -0.24);
  const upper = hinge
    .clone()
    .multiply(new THREE.Matrix4().makeRotationX(-0.75))
    .multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.24))
    .multiply(new THREE.Matrix4().makeScale(0.32, 0.12, 0.24));
  k.add(new THREE.SphereGeometry(1, 12, 4, 0, tau, 0, PI / 2), upper, { c: shell, m: MAT.coral });
  k.add(ball(1), mtx(0, 0.14, 0.02, 0, 0, 0, 0.07), { c: [1.0, 0.95, 0.9], m: MAT.glow });
  return { kit: k };
}

function fish() {
  const k = new Kit(false);
  const rnd = new Rng(3);
  const back = rgb(0x2697b2),
    belly = rgb(0xc8e4ea);
  for (let i = 0; i < 5; i++) {
    const ox = i ? rnd.range(-1.0, 1.0) : 0,
      oy = i ? rnd.range(-0.25, 0.25) : 0,
      oz = i ? rnd.range(-0.45, 0.45) : 0;
    const s = rnd.range(0.8, 1.1);
    const o = { m: MAT.flora, mo: MO.fish, k: i * 0.37 };
    k.add(octa(), mtx(ox, oy, oz, 0, 0, 0, 0.26 * s, 0.085 * s, 0.065 * s), { ...o, c: (p) => mixRgb(belly, back, smooth(oy - 0.05, oy + 0.06, p.y)) });
    k.add(octa(), mtx(ox - 0.28 * s, oy, oz, 0, 0, 0, 0.07 * s, 0.1 * s, 0.015), { ...o, c: rgb(0xe6ae5a) });
    k.add(octa(), mtx(ox + 0.02, oy + 0.08 * s, oz, 0, 0, 0, 0.08 * s, 0.05 * s, 0.01), { ...o, c: rgb(0xe6ae5a, 0.8) });
  }
  return { kit: k, pad: 2.8 };
}

function bubbles() {
  const k = new Kit(false);
  const rnd = new Rng(14);
  for (let i = 0; i < 7; i++)
    k.add(ball(0), mtx(rnd.range(-0.12, 0.12), rnd.range(0, 0.1), rnd.range(-0.12, 0.12), 0, 0, 0, rnd.range(0.025, 0.05)), {
      c: [0.45, 0.75, 0.8],
      m: MAT.crystal,
      mo: MO.rise,
      k: i / 7 + rnd.range(0, 0.08),
    });
  return { kit: k, pad: 2.4 };
}

// ---------------------------------------------------------------- frost (Frozen Archive)

const prismBody = () => {
  const g = facet(new THREE.CylinderGeometry(0.86, 1, 1, 6, 1, true));
  g.translate(0, 0.5, 0);
  return g;
};
const prismTip = () => {
  const g = facet(new THREE.ConeGeometry(0.86, 1, 6, 1, true));
  g.translate(0, 0.5, 0);
  return g;
};

function crystalCluster(n: number, hMain: number, hLo: number, hHi: number, seed: number) {
  const k = new Kit(true);
  const rnd = new Rng(seed);
  const body = prismBody(),
    tip = prismTip();
  const deep = rgb(0x2a6fae),
    mid = rgb(0x5db9e9),
    pale = rgb(0xc1f6ff);
  const col = (p: V3, nn: V3): Rgb => {
    const t = smooth(0, hMain * 1.1, p.y);
    const c = t < 0.5 ? mixRgb(deep, mid, t * 2) : mixRgb(mid, pale, t * 2 - 1);
    return mulRgb(c, 0.8 + 0.25 * Math.abs(nn.x * 0.6 + nn.z * 0.8));
  };
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n + rnd.range(-0.3, 0.3);
    const r = i ? rnd.range(0.16, 0.34) : 0;
    const h = i ? rnd.range(hLo, hHi) : hMain;
    const rad = i ? rnd.range(0.08, 0.14) : 0.18 * Math.max(0.6, hMain / 2);
    const tilt = i ? rnd.range(0.2, 0.6) : rnd.range(0, 0.08);
    const m = mtx(Math.cos(a) * r, -0.06, Math.sin(a) * r, 0, -a + PI / 2, -tilt);
    const o = { c: col, m: MAT.crystal, mo: MO.shimmer, k: i * 0.3 };
    k.add(body, m.clone().multiply(new THREE.Matrix4().makeScale(rad, h, rad)), o);
    k.add(tip, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, h, 0)).multiply(new THREE.Matrix4().makeScale(rad, rad * 2.2, rad)), o);
  }
  return { kit: k };
}

// ---------------------------------------------------------------- the forge (realm 1)

function organ(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  const rnd = new Rng(66);
  const hex = facet(new THREE.CylinderGeometry(1, 1, 1, 6, 1, false));
  hex.translate(0, 0.5, 0);
  const ring = facet(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true));
  for (let i = 0; i < 7; i++) {
    const a = (tau * i) / 7 + rnd.range(-0.2, 0.2);
    const r = i ? rnd.range(0.3, 0.44) : 0;
    const h = i ? rnd.range(0.45, 1.4) : rnd.range(1.6, 2.2);
    const rad = i ? rnd.range(0.14, 0.2) : 0.24;
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    const tilt = i ? rnd.range(-0.12, 0.12) : 0;
    const yaw = rnd.range(0, 1);
    k.add(hex, mtx(x, -0.05, z, tilt, yaw, 0, rad, h, rad), {
      c: (_p, n) => (n.y > 0.5 ? mulRgb(P.basalt, 1.7) : mulRgb(P.basalt, 0.9 + 0.2 * Math.abs(n.x))),
      m: MAT.stone,
    });
    if (i % 2 === 0) k.add(ring, mtx(x, h * 0.72 - 0.05, z, tilt, yaw, 0, rad * 1.05, 0.045, rad * 1.05), { c: rgb(0xff5a12, 0.9), m: MAT.glow });
  }
  return { kit: k };
}

function tripod(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3;
    const foot = v3(Math.cos(a) * 0.36, 0.04, Math.sin(a) * 0.36);
    k.add(cyl(0.025, 0.035, 5), span(foot, v3(Math.cos(a) * 0.22, 0.76, Math.sin(a) * 0.22)), { c: P.bronze, m: MAT.bronze });
    k.add(ball(0), mtx(foot.x, 0.05, foot.z, 0, 0, 0, 0.06), { c: P.gold, m: MAT.gold });
  }
  k.add(torus(0.27, 0.016, 4, 16), mtx(0, 0.36, 0, PI / 2), { c: P.bronze, m: MAT.bronze });
  k.add(lathe([[0.08, 0.68], [0.25, 0.74], [0.36, 0.84], [0.39, 0.92], [0.34, 0.92]], 16), null, { c: P.bronze, m: MAT.bronze });
  k.add(torus(0.37, 0.026, 4, 18), mtx(0, 0.92, 0, PI / 2), { c: P.gold, m: MAT.gold });
  for (let i = 0; i < 5; i++) {
    const a = (tau * i) / 5;
    k.add(chip(i + 11), mtx(Math.cos(a) * 0.16, 0.88, Math.sin(a) * 0.16, 0, a, 0, 0.09, 0.07, 0.09), { c: rgb(0xff5010, 0.55), m: MAT.glow });
  }
  flames(k, 0.88, 4, 0.16, 0.45, 0.85, 52);
  embersIn(k, 1.0, 5, 0.18, 88);
  return { kit: k, pad: 2.4 };
}

function helm(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  const s = mtx(0, 0.32, 0, 0, 0, 0, 0.3, 0.34, 0.36);
  k.add(new THREE.SphereGeometry(1, 14, 6, 0, tau, 0, PI * 0.55), s, { c: P.bronze, m: MAT.bronze });
  // Cheek guards wrap round, leaving the face open toward the camera.
  k.add(new THREE.SphereGeometry(1, 12, 4, PI * 0.62, tau * 0.8, PI * 0.55, PI * 0.38), s, { c: P.bronze, m: MAT.bronze });
  k.add(box(0.045, 0.17, 0.03), mtx(0, 0.22, 0.35), { c: P.bronze, m: MAT.bronze });
  for (const x of [-0.09, 0.09]) k.add(box(0.09, 0.035, 0.02), mtx(x, 0.29, 0.345), { c: [0.02, 0.01, 0.01], m: MAT.stone });
  k.add(torus(0.37, 0.028, 4, 14, PI), mtx(0, 0.32, 0, 0, PI / 2, 0), { c: P.gold, m: MAT.gold });
  const plume = rgb(0xb33a1a);
  for (let i = 0; i < 9; i++) {
    const a = PI * (0.1 + (0.8 * i) / 8);
    k.add(box(0.06, 0.15, 0.06), mtx(0, 0.32 + Math.sin(a) * 0.42, Math.cos(a) * 0.42, a - PI / 2, 0, 0), { c: plume, m: MAT.flora });
  }
  return { kit: k };
}

function forge(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  k.add(box(0.3, 0.25, 0.25), mtx(0, 0.125, 0), { c: P.basalt, m: MAT.stone });
  k.add(box(0.55, 0.12, 0.25), mtx(0, 0.31, 0), { c: P.bronze, m: MAT.bronze });
  k.add(cone(1, 1, 8), mtx(0.41, 0.31, 0, 0, 0, -PI / 2, 0.1, 0.28, 0.08), { c: P.bronze, m: MAT.bronze });
  for (let j = 0; j < 3; j++)
    for (const z of j === 2 ? [0] : [-0.06, 0.06])
      k.add(box(0.22, 0.055, 0.09), mtx(-0.48, 0.03 + j * 0.056, z + 0.1, 0, j * 0.3, 0), { c: P.gold, m: MAT.gold });
  k.add(lathe([[0.08, 0], [0.14, 0.05], [0.17, 0.2], [0.18, 0.26], [0.15, 0.26]], 12), mtx(0.12, 0, 0.42), { c: P.basalt, m: MAT.stone });
  k.add(cyl(0.155, 0.155, 12, false), mtx(0.12, 0.25, 0.42, 0, 0, 0, 1, 0.01, 1), { c: rgb(0xffa030, 1.1), m: MAT.glow });
  return { kit: k };
}

function slag() {
  const k = new Kit(true);
  const rnd = new Rng(90);
  const pool = new THREE.CircleGeometry(0.5, 10);
  const pp = pool.getAttribute('position');
  for (let i = 1; i < pp.count; i++) {
    const f = 0.7 + 0.45 * hash3(i, 2, 9);
    pp.setXY(i, pp.getX(i) * f, pp.getY(i) * f);
  }
  k.add(pool, mtx(0, 0.025, 0, -PI / 2, 0, 0, 1, 0.75, 1), { c: rgb(0xff4a08, 0.55), m: MAT.glow });
  for (let i = 0; i < 5; i++) {
    const a = rnd.range(0, tau),
      r = rnd.range(0.2, 0.45);
    k.add(chip(i + 40), mtx(Math.cos(a) * r, 0.03, Math.sin(a) * r * 0.75, 0, a, 0, 0.18, 0.05, 0.14), { c: [0.035, 0.025, 0.03], m: MAT.stone });
  }
  const shard = facet(new THREE.ConeGeometry(1, 1, 4, 1, false));
  for (let i = 0; i < 4; i++) {
    const a = rnd.range(0, tau),
      h = rnd.range(0.25, 0.5),
      r = rnd.range(0.35, 0.55);
    k.add(shard, mtx(Math.cos(a) * r, h * 0.4, Math.sin(a) * r * 0.8, rnd.range(-0.4, 0.4), a, rnd.range(-0.4, 0.4), rnd.range(0.06, 0.1), h, 0.07), { c: [0.05, 0.03, 0.06], m: MAT.crystal });
  }
  return { kit: k };
}

function embers() {
  const k = new Kit(false);
  embersIn(k, 0, 8, 0.32, 101);
  return { kit: k, pad: 2.4 };
}

// ---------------------------------------------------------------- the grove (realm 2)

function canopyCol(P: Pal, y0: number, y1: number) {
  return (p: V3, n: V3): Rgb => mulRgb(mixRgb(mulRgb(P.leaf, 0.55), P.leafHi, clamp(smooth(y0, y1, p.y) * 0.75 + n.y * 0.3)), 0.95);
}
const clamp = (x: number) => Math.max(0, Math.min(1, x));

function olive(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  const rnd = new Rng(404);
  const bark = { c: (p: V3) => mulRgb(P.bark, 0.8 + 0.4 * smooth(0, 1.5, p.y)), m: MAT.flora };
  const p0 = v3(0, -0.05, 0),
    p1 = v3(0.16, 0.6, 0.04),
    p2 = v3(-0.04, 1.15, -0.06);
  k.add(cyl(0.11, 0.15, 7), span(p0, p1), bark);
  k.add(cyl(0.085, 0.11, 7), span(p1, p2), bark);
  const ends: V3[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3 + rnd.range(-0.3, 0.3);
    const d = v3(Math.cos(a) * 0.55, rnd.range(0.55, 0.8), Math.sin(a) * 0.45).normalize();
    const b = p2.clone().addScaledVector(d, rnd.range(0.5, 0.65));
    k.add(cyl(0.035, 0.07, 6), span(p2, b), bark);
    ends.push(b);
    const t = b.clone().add(v3(rnd.range(-0.25, 0.25), rnd.range(0.25, 0.4), rnd.range(-0.2, 0.2)));
    k.add(cyl(0.02, 0.035, 5), span(b, t), bark);
    ends.push(t);
  }
  const crown = canopyCol(P, 1.2, 2.6);
  const leaf = facet(new THREE.IcosahedronGeometry(1, 1));
  for (const e of ends) {
    const s = rnd.range(0.36, 0.48);
    k.add(leaf, mtx(e.x, e.y + 0.08, e.z, 0, rnd.range(0, tau), 0, s, s * 0.68, s), { c: crown, m: MAT.flora, mo: MO.sway, k: 0.1 });
  }
  // Pomegranates that hold a faint glow in the dark.
  for (let i = 0; i < 9; i++) {
    const e = ends[i % ends.length];
    const a = rnd.range(0, tau);
    k.add(ball(0), mtx(e.x + Math.cos(a) * 0.36, e.y - 0.1 + rnd.range(-0.06, 0.06), e.z + Math.sin(a) * 0.32, 0, 0, 0, 0.055), {
      c: i % 3 ? rgb(0xd8344a, 0.7) : rgb(0xf0c060, 0.7),
      m: MAT.glow,
      mo: MO.sway,
      k: 0.1,
    });
  }
  return { kit: k, pad: 0.6 };
}

function cypress(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  k.add(cyl(0.05, 0.07, 5), span(v3(0, -0.05, 0), v3(0, 0.35, 0)), { c: P.bark, m: MAT.flora });
  const g = lathe([[0.06, 0.2], [0.18, 0.35], [0.3, 0.7], [0.34, 1.1], [0.3, 1.6], [0.2, 2.1], [0.08, 2.5], [0.01, 2.68]], 9);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const f = 0.86 + 0.28 * hash3(Math.round(p.getX(i) * 40), Math.round(p.getY(i) * 40), Math.round(p.getZ(i) * 40));
    p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f);
  }
  k.add(facet(g), null, { c: canopyCol(P, 0.4, 2.6), m: MAT.flora, mo: MO.sway, k: 0.07 });
  return { kit: k, pad: 0.4 };
}

function asphodel(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  const rnd = new Rng(61);
  for (let i = 0; i < 6; i++) {
    const a = rnd.range(0, tau),
      l = rnd.range(0.12, 0.3);
    k.add(
      sheet(1, 3, (u, v) => [Math.cos(a) * l * v + (u - 0.5) * 0.04 * (1 - v), 0.18 * Math.sin(PI * v * 0.8), Math.sin(a) * l * v]),
      null,
      { c: mulRgb(P.leaf, 0.9), m: MAT.flora },
    );
  }
  for (let s = 0; s < 5; s++) {
    const ox = rnd.range(-0.2, 0.2),
      oz = rnd.range(-0.2, 0.2),
      H = rnd.range(0.55, 0.95),
      lx = rnd.range(-0.1, 0.1);
    const top = v3(ox + lx, H, oz);
    k.add(cyl(0.008, 0.014, 4), span(v3(ox, 0, oz), top), { c: mulRgb(P.leaf, 0.8), m: MAT.flora, mo: MO.sway, k: 0.8 });
    for (let f = 0; f < 6; f++) {
      const t = 0.6 + (0.4 * f) / 5;
      k.add(octa(), mtx(ox + lx * t, H * t, oz, 0, f, 0, 0.035, 0.02, 0.035), {
        c: f % 2 ? [0.95, 0.85, 0.92] : [0.95, 0.68, 0.84],
        m: MAT.flora,
        mo: MO.sway,
        k: 0.8,
      });
    }
  }
  return { kit: k, pad: 0.4 };
}

function bush(L: RuinLibrary) {
  const P = L.P;
  const k = new Kit(true);
  const rnd = new Rng(73);
  const leaf = facet(new THREE.IcosahedronGeometry(1, 1));
  const tops: V3[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (tau * i) / 4 + rnd.range(0, 0.6),
      r = i ? 0.24 : 0;
    const s = rnd.range(0.24, 0.34);
    const c = v3(Math.cos(a) * r, s * 0.55, Math.sin(a) * r);
    k.add(leaf, mtx(c.x, c.y, c.z, 0, a, 0, s, s * 0.7, s), { c: canopyCol(P, 0, 0.6), m: MAT.flora, mo: MO.sway, k: 0.12 });
    tops.push(c.setY(c.y + s * 0.62));
  }
  // Moonflowers: pale stars that keep a soft glow.
  for (let i = 0; i < 6; i++) {
    const t = tops[i % tops.length];
    const a = rnd.range(0, tau);
    const x = t.x + Math.cos(a) * 0.14,
      z = t.z + Math.sin(a) * 0.14;
    k.add(octa(), mtx(x, t.y - 0.03, z, 0, a, 0, 0.08, 0.018, 0.08), { c: [0.75, 0.78, 0.9], m: MAT.glow, mo: MO.sway, k: 0.12 });
    k.add(ball(0), mtx(x, t.y - 0.015, z, 0, 0, 0, 0.022), { c: P.gold, m: MAT.gold, mo: MO.sway, k: 0.12 });
  }
  return { kit: k, pad: 0.3 };
}

function shrooms(L: RuinLibrary) {
  const k = new Kit(true);
  const rnd = new Rng(29);
  const capG = new THREE.SphereGeometry(1, 9, 3, 0, tau, 0, PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = rnd.range(0, tau),
      r = i ? rnd.range(0.12, 0.32) : 0,
      h = rnd.range(0.1, 0.26),
      s = rnd.range(0.07, 0.14);
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    k.add(cyl(0.02, 0.03, 5), span(v3(x, 0, z), v3(x, h, z)), { c: mulRgb(L.P.pale, 0.7), m: MAT.flora });
    k.add(capG, mtx(x, h - 0.01, z, 0, 0, 0, s, s * 0.6, s), { c: (p) => (p.y < h + 0.005 ? [0.05, 0.2, 0.2] : rgb(0x5ff0d8, 0.6)), m: MAT.glow });
  }
  return { kit: k };
}

function fireflies() {
  const k = new Kit(false);
  const rnd = new Rng(17);
  for (let i = 0; i < 7; i++)
    k.add(octa(), mtx(rnd.range(-0.8, 0.8), rnd.range(0.5, 1.6), rnd.range(-0.6, 0.6), 0, 0, 0, 0.032), {
      c: [0.85, 1.0, 0.45],
      m: MAT.glow,
      mo: MO.drift,
      k: i * 0.31,
    });
  return { kit: k, pad: 0.6 };
}

const BUILDS: Record<string, Build> = {
  colBase,
  colShaft,
  capDoric,
  capIonic,
  capCorinth,
  colBreak,
  ivy,
  icicles,
  lantern,
  fireBowl,
  lotus,
  drum,
  rubble,
  frieze,
  amphora,
  stele,
  coral,
  fan,
  kelp,
  anemone,
  sponge,
  urchins,
  weed,
  clam,
  fish,
  bubbles,
  crystal: () => crystalCluster(7, 2.0, 0.5, 1.3, 211),
  crystalLow: () => crystalCluster(5, 0.62, 0.22, 0.45, 223),
  organ,
  tripod,
  helm,
  forge,
  slag,
  embers,
  olive,
  cypress,
  asphodel,
  bush,
  shrooms,
  fireflies,
};
export const TEMPLATE_NAMES = Object.keys(BUILDS);
