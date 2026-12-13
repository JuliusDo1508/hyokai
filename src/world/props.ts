import * as THREE from 'three';
import { Rng, hashSeed } from '../core/rng';
import { CELL, type FloorPlan } from './types';
import { PALETTES, RELIEF, URN_FIG, HAZARD_TOOTH, FLAME, biomeFor, type Biome, type Glyph, type TemplePalette } from './templeProps';

export const PROP_TEX = ['crate', 'box', 'drum', 'drumTop', 'vending', 'console', 'rack', 'locker', 'ticket', 'barrier', 'plants', 'cabinet', 'electric', 'metal', 'pipe', 'seat'] as const;
type TexName = (typeof PROP_TEX)[number];
const T = {} as Record<TexName, number>;
PROP_TEX.forEach((k, i) => (T[k] = i));

type V3 = [number, number, number];
export type RGB = [number, number, number];

interface Mat {
  l: number;
  r?: [number, number, number, number];
  rep?: [number, number];
  t?: RGB;
  p?: number;
  g?: number;
  ink?: boolean;
}

const WHITE: RGB = [1, 1, 1];
const FULL: [number, number, number, number] = [0, 0, 1, 1];
const metal = (t: RGB, p = 0.75, rep = 0.9): Mat => ({ l: T.metal, rep: [rep, rep], t, p });
const flat = (t: RGB, g = 0): Mat => ({ l: T.metal, t, p: 2, g, ink: false });
const pipeMat: Mat = { l: T.pipe, rep: [1, 1] };

/** One ring of a surface of revolution. fl sinks every other angular sample into a flute,
 *  tw twists the ring, ink draws a contour along it. Two rings at the same height switch colour hard. */
interface Ring {
  y: number;
  r: number;
  m: Mat;
  ink?: boolean;
  fl?: number;
  tw?: number;
}

/** The key light (render/keylight.ts), baked into temple props as a painted light side and shade side. */
const KEY: V3 = [-0.42, 0.8, 0.43];

interface Faces {
  f?: Mat;
  b?: Mat;
  l?: Mat;
  r?: Mat;
  t?: Mat;
  u?: Mat;
}
const sides = (m: Mat, top: Mat = m): Faces => ({ f: m, b: m, l: m, r: m, t: top });

class PropBuilder {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  lay: number[] = [];
  tint: number[] = [];
  edge: number[] = [];
  glow: number[] = [];
  idx: number[] = [];
  private tx = 0;
  private tz = 0;
  private c = 1;
  private s = 0;
  private stack: [number, number, number, number][] = [];
  uo = 0;
  vo = 0;
  shade = 1;
  explosive = false;
  /** the court this floor is painted as, and its palette */
  biome: Biome = 0;
  pal: TemplePalette = PALETTES[0];
  /** decoration randomness, kept apart from the kit's own stream so drum flags never move */
  D = new Rng(1);
  /** 0..1: bake the key light into the tint, the hand-painted light and shade side */
  paint = 0;
  /** multiplies the tint of the vertices that follow */
  mul = 1;
  /** a local frame (row-major rotation and offset) applied before the prop's own placement */
  fr: { m: number[]; t: V3 } | null = null;

  at(x: number, z: number, rot: number) {
    this.tx = x;
    this.tz = z;
    this.c = Math.cos(rot);
    this.s = Math.sin(rot);
    this.stack.length = 0;
  }

  push(x: number, z: number, yaw: number) {
    this.stack.push([this.tx, this.tz, this.c, this.s]);
    const c2 = Math.cos(yaw);
    const s2 = Math.sin(yaw);
    const { tx, tz, c, s } = this;
    this.tx = tx + x * c - z * s;
    this.tz = tz + x * s + z * c;
    this.c = c * c2 - s * s2;
    this.s = s * c2 + c * s2;
  }

  pop() {
    const f = this.stack.pop()!;
    [this.tx, this.tz, this.c, this.s] = f;
  }

  private vert(p: V3, n: V3, u: number, v: number, m: Mat, e0: number, e1: number, e2: number, e3: number): number {
    if (this.fr) {
      const M = this.fr.m;
      const t = this.fr.t;
      p = [M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + t[0], M[3] * p[0] + M[4] * p[1] + M[5] * p[2] + t[1], M[6] * p[0] + M[7] * p[1] + M[8] * p[2] + t[2]];
      n = [M[0] * n[0] + M[1] * n[1] + M[2] * n[2], M[3] * n[0] + M[4] * n[1] + M[5] * n[2], M[6] * n[0] + M[7] * n[1] + M[8] * n[2]];
    }
    const { tx, tz, c, s } = this;
    const nx = n[0] * c - n[2] * s;
    const nz = n[0] * s + n[2] * c;
    this.pos.push(tx + p[0] * c - p[2] * s, p[1], tz + p[0] * s + p[2] * c);
    this.nor.push(nx, n[1], nz);
    this.uv.push(u, v);
    this.lay.push(m.l);
    const t = m.t ?? WHITE;
    let k = ((m.p ?? 0) > 1.5 ? 1 : this.shade) * this.mul;
    if (this.paint && (m.g ?? 0) < 0.6) {
      const d = nx * KEY[0] + n[1] * KEY[1] + nz * KEY[2];
      k *= 1 + this.paint * (0.36 * Math.max(0, d) - 0.14 + 0.06 * Math.min(1, p[1] / 1.6));
    }
    this.tint.push(t[0] * k, t[1] * k, t[2] * k, m.p ?? 0);
    if (m.ink === false) this.edge.push(0.5, 0.5, 1e3, 1e3);
    else this.edge.push(e0, e1, e2, e3);
    this.glow.push(m.g ?? 0);
    return this.pos.length / 3 - 1;
  }

  private rect(m: Mat, fw: number, fh: number): [number, number, number, number] {
    if (m.rep) return [this.uo, this.vo, this.uo + fw * m.rep[0], this.vo + fh * m.rep[1]];
    return m.r ?? FULL;
  }

  quad(a: V3, b: V3, c: V3, d: V3, n: V3 | null, m: Mat, fw: number, fh: number, flip = false) {
    const nn = n ?? normal(a, b, c);
    let [u0, v0, u1, v1] = this.rect(m, fw, fh);
    if (flip) [u0, v0, u1, v1] = [u1, v1, u0, v0];
    const i0 = this.vert(a, nn, u0, v0, m, 0, 0, fw, fh);
    const i1 = this.vert(b, nn, u1, v0, m, 1, 0, fw, fh);
    const i2 = this.vert(c, nn, u1, v1, m, 1, 1, fw, fh);
    const i3 = this.vert(d, nn, u0, v1, m, 0, 1, fw, fh);
    this.idx.push(i0, i1, i2, i0, i2, i3);
  }

  box(cx: number, y0: number, cz: number, w: number, h: number, d: number, m: Faces, yaw = 0) {
    const hw = w / 2;
    const hd = d / 2;
    const y1 = y0 + h;
    this.push(cx, cz, yaw);
    if (m.f) this.quad([-hw, y0, hd], [hw, y0, hd], [hw, y1, hd], [-hw, y1, hd], [0, 0, 1], m.f, w, h);
    if (m.b) this.quad([hw, y0, -hd], [-hw, y0, -hd], [-hw, y1, -hd], [hw, y1, -hd], [0, 0, -1], m.b, w, h);
    if (m.r) this.quad([hw, y0, hd], [hw, y0, -hd], [hw, y1, -hd], [hw, y1, hd], [1, 0, 0], m.r, d, h);
    if (m.l) this.quad([-hw, y0, -hd], [-hw, y0, hd], [-hw, y1, hd], [-hw, y1, -hd], [-1, 0, 0], m.l, d, h);
    if (m.t) this.quad([-hw, y1, hd], [hw, y1, hd], [hw, y1, -hd], [-hw, y1, -hd], [0, 1, 0], m.t, w, d);
    if (m.u) this.quad([-hw, y0, -hd], [hw, y0, -hd], [hw, y0, hd], [-hw, y0, hd], [0, -1, 0], m.u, w, d);
    this.pop();
  }

  prism(P: [number, number][], x0: number, x1: number, edge: (Mat | null)[], ends: Mat | null, flip: boolean[] = []) {
    const n = P.length;
    for (let i = 0; i < n; i++) {
      const m = edge[i];
      if (!m) continue;
      const [za, ya] = P[i];
      const [zb, yb] = P[(i + 1) % n];
      const len = Math.hypot(zb - za, yb - ya);
      const nrm: V3 = [0, -(zb - za) / len, (yb - ya) / len];
      this.quad([x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb], nrm, m, x1 - x0, len, flip[i]);
    }
    if (ends) {
      let zmin = Infinity;
      let zmax = -Infinity;
      let ymin = Infinity;
      let ymax = -Infinity;
      for (const [z, y] of P) {
        zmin = Math.min(zmin, z);
        zmax = Math.max(zmax, z);
        ymin = Math.min(ymin, y);
        ymax = Math.max(ymax, y);
      }
      this.fan(
        P.map(([z, y]) => [x0, y, z] as V3),
        [-1, 0, 0],
        ends,
        P.map(([z, y]) => [(z - zmin) / (zmax - zmin), (y - ymin) / (ymax - ymin)] as [number, number]),
      );
      const rev = P.slice().reverse();
      this.fan(
        rev.map(([z, y]) => [x1, y, z] as V3),
        [1, 0, 0],
        ends,
        rev.map(([z, y]) => [(zmax - z) / (zmax - zmin), (y - ymin) / (ymax - ymin)] as [number, number]),
      );
    }
  }

  fan(pts: V3[], n: V3, m: Mat, uvs: [number, number][]) {
    const [u0, v0, u1, v1] = m.rep ? [0, 0, 1, 1] : (m.r ?? FULL);
    const k = pts.length;
    const c: V3 = [0, 0, 0];
    let cu = 0;
    let cv = 0;
    for (let i = 0; i < k; i++) {
      c[0] += pts[i][0] / k;
      c[1] += pts[i][1] / k;
      c[2] += pts[i][2] / k;
      cu += uvs[i][0] / k;
      cv += uvs[i][1] / k;
    }
    const U = (u: number) => u0 + (u1 - u0) * u;
    const V = (v: number) => v0 + (v1 - v0) * v;
    for (let i = 0; i < k; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % k];
      const ap = distToLine(c, a, b) * 2;
      const i0 = this.vert(c, n, U(cu), V(cv), m, 0.5, 0.5, ap, ap);
      const i1 = this.vert(a, n, U(uvs[i][0]), V(uvs[i][1]), m, 0.5, 0, ap, ap);
      const i2 = this.vert(b, n, U(uvs[(i + 1) % k][0]), V(uvs[(i + 1) % k][1]), m, 0.5, 0, ap, ap);
      this.idx.push(i0, i1, i2);
    }
  }

  cyl(a: V3, b: V3, r0: number, r1: number, segs: number, side: Mat | null, capA: Mat | null, capB: Mat | null, turns = 1, rot0 = 0) {
    const k = sub(b, a);
    const L = len(k);
    k[0] /= L;
    k[1] /= L;
    k[2] /= L;
    const e1: V3 = Math.abs(k[1]) > 0.9 ? [1, 0, 0] : norm(cross([0, 1, 0], k));
    const e2 = cross(k, e1);
    const ring = (th: number, r: number, base: V3): V3 => [base[0] + (e1[0] * Math.cos(th) + e2[0] * Math.sin(th)) * r, base[1] + (e1[1] * Math.cos(th) + e2[1] * Math.sin(th)) * r, base[2] + (e1[2] * Math.cos(th) + e2[2] * Math.sin(th)) * r];
    if (side) {
      const [u0, v0, u1, v1] = side.rep ? [this.uo, this.vo, this.uo + Math.PI * (r0 + r1) * side.rep[0], this.vo + L * side.rep[1]] : (side.r ?? FULL);
      const base = this.pos.length / 3;
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const th = rot0 + f * Math.PI * 2;
        const rad: V3 = [e1[0] * Math.cos(th) + e2[0] * Math.sin(th), e1[1] * Math.cos(th) + e2[1] * Math.sin(th), e1[2] * Math.cos(th) + e2[2] * Math.sin(th)];
        const nn = norm([rad[0] * L + k[0] * (r0 - r1), rad[1] * L + k[1] * (r0 - r1), rad[2] * L + k[2] * (r0 - r1)]);
        const u = side.rep ? u0 + (u1 - u0) * f : u0 + (u1 - u0) * f * turns;
        this.vert(ring(th, r0, a), nn, u, v0, side, 0.5, 0, 1e3, L);
        this.vert(ring(th, r1, b), nn, u, v1, side, 0.5, 1, 1e3, L);
      }
      for (let i = 0; i < segs; i++) {
        const p = base + i * 2;
        this.idx.push(p, p + 2, p + 3, p, p + 3, p + 1);
      }
    }
    for (const [m, at, r, out] of [
      [capB, b, r1, 1],
      [capA, a, r0, -1],
    ] as const) {
      if (!m || r < 1e-3) continue;
      const [u0, v0, u1, v1] = m.rep ? [0, 0, 1, 1] : (m.r ?? FULL);
      const nn: V3 = [k[0] * out, k[1] * out, k[2] * out];
      const cu = (u0 + u1) / 2;
      const cv = (v0 + v1) / 2;
      const c0 = this.vert(at, nn, cu, cv, m, 0.5, 0.5, r * 2, r * 2);
      const first = this.pos.length / 3;
      for (let i = 0; i <= segs; i++) {
        const th = rot0 + (i / segs) * Math.PI * 2;
        this.vert(ring(th, r, at), nn, cu + ((u1 - u0) / 2) * Math.cos(th), cv + ((v1 - v0) / 2) * Math.sin(th) * out, m, 0.5, 0, r * 2, r * 2);
      }
      for (let i = 0; i < segs; i++) {
        if (out > 0) this.idx.push(c0, first + i, first + i + 1);
        else this.idx.push(c0, first + i + 1, first + i);
      }
    }
  }

  ball(c: V3, rx: number, ry: number, rz: number, m: Mat, segs = 10, rings = 7) {
    const base = this.pos.length / 3;
    for (let i = 0; i <= rings; i++) {
      const ph = (i / rings) * Math.PI;
      for (let j = 0; j <= segs; j++) {
        const th = (j / segs) * Math.PI * 2;
        const x = Math.sin(ph) * Math.cos(th);
        const y = -Math.cos(ph);
        const z = Math.sin(ph) * Math.sin(th);
        const n = norm([x / rx, y / ry, z / rz]);
        this.vert([c[0] + x * rx, c[1] + y * ry, c[2] + z * rz], n, this.uo + j / segs, this.vo + i / rings, { ...m, ink: false }, 0, 0, 0, 0);
      }
    }
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < segs; j++) {
        const p = base + i * (segs + 1) + j;
        const q = p + segs + 1;
        this.idx.push(p, q + 1, q, p, p + 1, q + 1);
      }
    }
  }

  tube(path: V3[], r: number, m: Mat, sides = 6) {
    const base = this.pos.length / 3;
    let along = 0;
    for (let i = 0; i < path.length; i++) {
      const p = path[i];
      const q = path[Math.min(path.length - 1, i + 1)];
      const o = path[Math.max(0, i - 1)];
      const k = norm(sub(q, o));
      const e1 = Math.abs(k[1]) > 0.9 ? ([1, 0, 0] as V3) : norm(cross([0, 1, 0], k));
      const e2 = cross(k, e1);
      if (i > 0) along += len(sub(p, path[i - 1]));
      for (let j = 0; j <= sides; j++) {
        const th = (j / sides) * Math.PI * 2;
        const n: V3 = [e1[0] * Math.cos(th) + e2[0] * Math.sin(th), e1[1] * Math.cos(th) + e2[1] * Math.sin(th), e1[2] * Math.cos(th) + e2[2] * Math.sin(th)];
        this.vert([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, this.uo + j / sides, this.vo + along * 2, { ...m, ink: false }, 0, 0, 0, 0);
      }
    }
    for (let i = 0; i < path.length - 1; i++) {
      for (let j = 0; j < sides; j++) {
        const p = base + i * (sides + 1) + j;
        const q = p + sides + 1;
        this.idx.push(p, p + 1, q + 1, p, q + 1, q);
      }
    }
  }

  torus(c: V3, axis: 'x' | 'z', R: number, r: number, m: Mat, segs = 18, sides = 6) {
    const base = this.pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      const ring: V3 = axis === 'z' ? [Math.cos(th), Math.sin(th), 0] : [0, Math.sin(th), Math.cos(th)];
      const ax: V3 = axis === 'z' ? [0, 0, 1] : [1, 0, 0];
      for (let j = 0; j <= sides; j++) {
        const ph = (j / sides) * Math.PI * 2;
        const n: V3 = [ring[0] * Math.cos(ph) + ax[0] * Math.sin(ph), ring[1] * Math.cos(ph) + ax[1] * Math.sin(ph), ring[2] * Math.cos(ph) + ax[2] * Math.sin(ph)];
        this.vert([c[0] + ring[0] * R + n[0] * r, c[1] + ring[1] * R + n[1] * r, c[2] + ring[2] * R + n[2] * r], n, this.uo + i / segs, j / sides, { ...m, ink: false }, 0, 0, 0, 0);
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < sides; j++) {
        const p = base + i * (sides + 1) + j;
        const q = p + sides + 1;
        if (axis === 'z') this.idx.push(p, q, q + 1, p, q + 1, p + 1);
        else this.idx.push(p, q + 1, q, p, p + 1, q + 1);
      }
    }
  }

  gem(c: V3, r: number, h: number, m: Mat) {
    const top: V3 = [c[0], c[1] + h, c[2]];
    const bot: V3 = [c[0], c[1] - h * 0.5, c[2]];
    const ring: V3[] = [0, 1, 2, 3].map((i) => [c[0] + Math.cos((i * Math.PI) / 2) * r, c[1], c[2] + Math.sin((i * Math.PI) / 2) * r]);
    for (let i = 0; i < 4; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % 4];
      this.tri(top, b, a, m);
      this.tri(bot, a, b, m);
    }
  }

  tri(a: V3, b: V3, c: V3, m: Mat) {
    const n = normal(a, b, c);
    const i0 = this.vert(a, n, 0.5, 1, { ...m, ink: false }, 0, 0, 0, 0);
    const i1 = this.vert(b, n, 0, 0, { ...m, ink: false }, 0, 0, 0, 0);
    const i2 = this.vert(c, n, 1, 0, { ...m, ink: false }, 0, 0, 0, 0);
    this.idx.push(i0, i1, i2);
  }

  /** A triangle turned to face `out`, flat or with the given normal, without ink. */
  face(a: V3, b: V3, c: V3, m: Mat, out: V3, n?: V3) {
    const fn = normal(a, b, c);
    if (fn[0] * out[0] + fn[1] * out[1] + fn[2] * out[2] < 0) [b, c] = [c, b];
    const nn = n ?? (Number.isFinite(fn[0]) ? (fn[0] * out[0] + fn[1] * out[1] + fn[2] * out[2] < 0 ? ([-fn[0], -fn[1], -fn[2]] as V3) : fn) : out);
    const mm = m.ink === false ? m : { ...m, ink: false };
    const i0 = this.vert(a, nn, 0.5, 0.5, mm, 0, 0, 0, 0);
    const i1 = this.vert(b, nn, 0.5, 0.5, mm, 0, 0, 0, 0);
    const i2 = this.vert(c, nn, 0.5, 0.5, mm, 0, 0, 0, 0);
    this.idx.push(i0, i1, i2);
  }

  /**
   * A surface of revolution about the local y axis, ring by ring, with K samples around.
   * facet gives every segment its own flat normal (staves, flutes, hewn basalt); seams inks
   * the vertical joins between them. Tints blend between rings that share a texture layer.
   */
  rev(K: number, rings: Ring[], o: { facet?: boolean; seams?: boolean; rot0?: number } = {}) {
    const rot0 = o.rot0 ?? 0;
    const P = (k: number, R: Ring): V3 => {
      const th = rot0 + (k / K) * Math.PI * 2 + (R.tw ?? 0);
      const r = R.r * (k & 1 && R.fl ? 1 - R.fl : 1);
      return [Math.cos(th) * r, R.y, Math.sin(th) * r];
    };
    const groove = (k: number, R: Ring) => (k & 1 && R.fl ? Math.max(0.6, 1 - R.fl * 2.4) : 1);
    for (let i = 0; i < rings.length - 1; i++) {
      const A = rings[i];
      const B = rings[i + 1];
      if (A.y === B.y && A.r === B.r) continue;
      const mA = A.m;
      const mB = B.m.l === A.m.l && (B.m.p ?? 0) === (A.m.p ?? 0) && (B.m.g ?? 0) === (A.m.g ?? 0) ? B.m : A.m;
      const L = Math.max(1e-3, Math.hypot(B.y - A.y, B.r - A.r));
      const e0 = A.ink ? 0 : 0.5;
      const e1 = B.ink ? 1 : 0.5;
      const rr = (A.r + B.r) / 2;
      const [u0, v0, u1, v1] = mA.rep ? [this.uo, this.vo, this.uo + Math.PI * 2 * rr * mA.rep[0], this.vo + L * mA.rep[1]] : (mA.r ?? FULL);
      if (!o.facet || !(o.seams || A.fl || B.fl)) {
        const base = this.pos.length / 3;
        for (let k = 0; k <= K; k++) {
          const a = P(k, A);
          const b = P(k, B);
          const around = sub(P(k + 1, A), P(k - 1, A));
          const n = norm(cross(sub(b, a), around));
          const f = k / K;
          this.mul = groove(k, A);
          this.vert(a, n, u0 + (u1 - u0) * f, v0, mA, 0.5, e0, 1e3, L);
          this.mul = groove(k, B);
          this.vert(b, n, u0 + (u1 - u0) * f, v1, mB, 0.5, e1, 1e3, L);
        }
        this.mul = 1;
        for (let k = 0; k < K; k++) {
          const p = base + k * 2;
          this.idx.push(p, p + 1, p + 3, p, p + 3, p + 2);
        }
        continue;
      }
      for (let k = 0; k < K; k++) {
        const a0 = P(k, A);
        const b0 = P(k, B);
        const a1 = P(k + 1, A);
        const b1 = P(k + 1, B);
        const up = sub(add(b0, b1), add(a0, a1));
        const n = norm(cross(up, sub(add(a1, b1), add(a0, b0))));
        const w = Math.max(1e-3, len(sub(a1, a0)), len(sub(b1, b0)));
        const sx = o.seams ? 0 : 0.5;
        const ex = o.seams ? 1 : 0.5;
        const ez = o.seams ? w : 1e3;
        const fa = k / K;
        const fb = (k + 1) / K;
        this.mul = groove(k, A);
        const i0 = this.vert(a0, n, u0 + (u1 - u0) * fa, v0, mA, sx, e0, ez, L);
        this.mul = groove(k, B);
        const i1 = this.vert(b0, n, u0 + (u1 - u0) * fa, v1, mB, sx, e1, ez, L);
        this.mul = groove(k + 1, A);
        const i2 = this.vert(a1, n, u0 + (u1 - u0) * fb, v0, mA, ex, e0, ez, L);
        this.mul = groove(k + 1, B);
        const i3 = this.vert(b1, n, u0 + (u1 - u0) * fb, v1, mB, ex, e1, ez, L);
        this.idx.push(i0, i1, i3, i0, i3, i2);
      }
      this.mul = 1;
    }
  }

  /** Close a ring of rev() with a flat disc, facing up or down, inked around its rim. */
  cap(K: number, R: Ring, up: boolean, m: Mat, rot0 = 0) {
    const pts: V3[] = [];
    for (let k = 0; k < K; k++) {
      const th = rot0 + (k / K) * Math.PI * 2 + (R.tw ?? 0);
      const r = R.r * (k & 1 && R.fl ? 1 - R.fl : 1);
      pts.push([Math.cos(th) * r, R.y, Math.sin(th) * r]);
    }
    if (up) pts.reverse();
    const r = R.r || 1;
    this.fan(pts, [0, up ? 1 : -1, 0], m, pts.map((p) => [0.5 + p[0] / r / 2, 0.5 + p[2] / r / 2] as [number, number]));
  }

  /** A glyph laid on a plane through o, spanned by U (right) and V (up), facing their cross product. */
  planeGlyph(g: Glyph, o: V3, U: V3, V: V3, s: number, m: Mat) {
    const out = norm(cross(U, V));
    const at = (x: number, y: number): V3 => [o[0] + (U[0] * x + V[0] * y) * s, o[1] + (U[1] * x + V[1] * y) * s, o[2] + (U[2] * x + V[2] * y) * s];
    for (const poly of g) {
      let cx = 0;
      let cy = 0;
      for (const [x, y] of poly) {
        cx += x / poly.length;
        cy += y / poly.length;
      }
      if (poly.length <= 4) {
        for (let i = 1; i < poly.length - 1; i++) this.face(at(poly[0][0], poly[0][1]), at(poly[i][0], poly[i][1]), at(poly[i + 1][0], poly[i + 1][1]), m, out, out);
        continue;
      }
      const c = at(cx, cy);
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        this.face(c, at(a[0], a[1]), at(b[0], b[1]), m, out, out);
      }
    }
  }

  /** A glyph wrapped round the local y axis at angle th, on a surface whose radius at height y is rAt(y). */
  wrapGlyph(g: Glyph, th: number, y: number, rAt: (y: number) => number, s: number, m: Mat, lift = 0.006) {
    const at = (x: number, yy: number): V3 => {
      const Y = y + yy * s;
      const r = rAt(Y) + lift;
      const a = th - (x * s) / r;
      return [Math.cos(a) * r, Y, Math.sin(a) * r];
    };
    const out: V3 = [Math.cos(th), 0, Math.sin(th)];
    for (const poly of g) {
      let cx = 0;
      let cy = 0;
      for (const [x, yy] of poly) {
        cx += x / poly.length;
        cy += yy / poly.length;
      }
      if (poly.length <= 4) {
        for (let i = 1; i < poly.length - 1; i++) this.face(at(poly[0][0], poly[0][1]), at(poly[i][0], poly[i][1]), at(poly[i + 1][0], poly[i + 1][1]), m, out, out);
        continue;
      }
      const c = at(cx, cy);
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        this.face(c, at(a[0], a[1]), at(b[0], b[1]), m, out, out);
      }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('layer', new THREE.Float32BufferAttribute(this.lay, 1));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.tint, 4));
    g.setAttribute('edge', new THREE.Float32BufferAttribute(this.edge, 4));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(this.glow, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const normal = (a: V3, b: V3, c: V3) => norm(cross(sub(b, a), sub(c, a)));
function distToLine(p: V3, a: V3, b: V3) {
  const ab = sub(b, a);
  const l = len(ab) || 1;
  return len(cross(sub(p, a), ab)) / l;
}

export interface Foot {
  hw: number;
  hd: number;
  h: number;
  round?: number;
}

export interface PropLight {
  c: RGB;
  r: number;
  y: number;
  fwd: number;
}

interface Kit {
  n: number;
  wall?: boolean;
  clutter?: boolean;
  foot(v: number): Foot;
  light?(v: number): PropLight | null;
  build(b: PropBuilder, v: number, R: Rng, ceil: number): void;
}

const CRATE_TINTS: RGB[] = [
  [1, 1, 1],
  [0.86, 0.9, 0.94],
  [1.06, 1.03, 0.96],
  [0.78, 0.82, 0.8],
];
const BOX_TINTS: RGB[] = [
  [1, 1, 1],
  [0.9, 0.88, 0.86],
  [1.05, 1.02, 0.98],
];

const RED_DRUM: RGB = [0.66, 0.17, 0.11];

function drumPaint(R: Rng): { t: RGB; p: number } {
  const x = R.next();
  if (x < 0.4) return { t: WHITE, p: 0 };
  if (x < 0.6) return { t: RED_DRUM, p: 0.85 };
  if (x < 0.8) return { t: [0.82, 0.58, 0.13], p: 0.85 };
  return { t: [0.34, 0.42, 0.34], p: 0.75 };
}

// ---- temple art: shared by the playable arena props ------------------------------------

const UP: V3 = [0, 1, 0];
const sc = (t: RGB, k: number): RGB => [t[0] * k, t[1] * k, t[2] * k];
const mix3 = (a: RGB, b: RGB, f: number): RGB => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const rectG = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
/** Stone over the cloudy brushwork of the crate paint: marble, moonstone, basalt. */
const stoneM = (t: RGB, g = 0.12): Mat => ({ l: T.box, r: [0.04, 0.48, 0.96, 0.8], t, p: 1, g });
/** Gold leaf over a mottled ground, rubbed through in places. */
const giltM = (t: RGB): Mat => ({ l: T.drum, r: [0.05, 0.56, 0.95, 0.82], t: sc(t, 2.1), p: 1 });
/** Smooth glaze or paint that still takes ink. */
const glaze = (t: RGB): Mat => ({ l: T.metal, t, p: 2 });

/**
 * The broken crown of a column, chiselled so it reads from above: a skirt carries the shaft up
 * to a jagged rim that stands tallest on one side, then fractured facets step down to the heart.
 */
function brokenTop(b: PropBuilder, K: number, rAt: (k: number) => number, tw: number, y0: number, top: number, side: Mat, fresh: [Mat, Mat], core: Mat | null) {
  const D = b.D;
  const phi = D.range(0, Math.PI * 2);
  const th = (k: number) => (k / K) * Math.PI * 2 + tw;
  const hs: number[] = [];
  for (let k = 0; k < K; k++) {
    const f = 0.5 + 0.5 * Math.cos(th(k) - phi);
    hs.push(y0 + 0.05 + (top - y0 - 0.05) * Math.min(1, Math.max(0, f * f * 0.92 + D.range(-0.07, 0.1) + (k % 3 === 0 ? 0.07 : 0))));
  }
  const rim = (k: number): V3 => [Math.cos(th(k)) * rAt(k), hs[k], Math.sin(th(k)) * rAt(k)];
  const bot = (k: number): V3 => [Math.cos(th(k)) * rAt(k), y0, Math.sin(th(k)) * rAt(k)];
  const skirt: Mat = { ...side, ink: false };
  for (let k = 0; k < K; k++) {
    const k1 = (k + 1) % K;
    const a = (th(k) + th(k) + Math.PI * 2 / K) / 2;
    b.quad(bot(k1), bot(k), rim(k), rim(k1), [Math.cos(a), 0, Math.sin(a)], skirt, 0.2, Math.max(hs[k], hs[k1]) - y0);
  }
  const mid: V3[] = [];
  let cy = 0;
  for (let k = 0; k < K; k++) {
    const y = y0 + (hs[k] - y0) * 0.55 + D.range(-0.02, 0.03);
    mid.push([Math.cos(th(k) + 0.08) * rAt(k) * 0.56, y, Math.sin(th(k) + 0.08) * rAt(k) * 0.56]);
    cy += y / K;
  }
  const c: V3 = [D.range(-0.05, 0.05), Math.max(y0 + 0.02, cy - 0.04), D.range(-0.05, 0.05)];
  const pick = () => (D.chance(0.42) ? fresh[1] : fresh[0]);
  for (let k = 0; k < K; k++) {
    const k1 = (k + 1) % K;
    b.face(rim(k), rim(k1), mid[k], pick(), UP);
    b.face(mid[k], rim(k1), mid[k1], pick(), UP);
    b.face(c, mid[k], mid[k1], core ?? pick(), UP);
  }
  const lo = hs.indexOf(Math.min(...hs));
  return { phi, low: mid[lo], lowY: hs[lo], hs, th, c };
}

/** The stepped base every plinth stands on, with the court's emblem carved into each face. */
function plinthBase(b: PropBuilder) {
  const P = b.pal;
  b.box(0, 0, 0, 1.38, 0.2, 1.38, sides(stoneM(P.base), stoneM(P.baseHi)));
  b.box(0, 0.2, 0, 1.3, 0.035, 1.3, sides(giltM(P.gilt)));
  b.box(0, 0.235, 0, 1.18, 0.1, 1.18, sides(stoneM(P.stoneLo), stoneM(mix3(P.stoneLo, P.stone, 0.6))));
  const panel = flat(mix3(P.base, [0, 0, 0], 0.5));
  const relief = flat(P.relief, 0.1);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const out: V3 = [Math.sin(a), 0, Math.cos(a)];
    const U: V3 = [Math.cos(a), 0, -Math.sin(a)];
    b.planeGlyph([rectG(-2.6, -1.25, 2.6, 1.25)], [out[0] * 0.693, 0.1, out[2] * 0.693], U, UP, 0.068, panel);
    b.planeGlyph(RELIEF[b.biome], [out[0] * 0.697, 0.1, out[2] * 0.697], U, UP, 0.068, relief);
  }
}

/** A gilt torus where the shaft meets its base, closed by a ledge at radius `inner`. */
function footTorus(b: PropBuilder, r: number, inner: number) {
  const P = b.pal;
  b.rev(16, [
    { y: 0.335, r: r + 0.05, m: giltM(P.giltLo) },
    { y: 0.37, r: r + 0.085, m: giltM(P.gilt), ink: true },
    { y: 0.41, r: r + 0.05, m: giltM(P.giltLo) },
    { y: 0.41, r: inner, m: giltM(P.giltLo) },
  ]);
}

/** A proud gilt ring round a shaft. */
function giltRing(b: PropBuilder, K: number, y: number, r: number, h = 0.03) {
  b.rev(K, [
    { y: y - h / 2, r: r - 0.012, m: giltM(b.pal.giltLo), ink: true },
    { y, r, m: giltM(b.pal.gilt) },
    { y: y + h / 2, r: r - 0.012, m: giltM(b.pal.giltLo), ink: true },
  ]);
}

/** Poseidon's causeway: a Doric drum of sea-washed marble under a running-wave frieze, coral in the break. */
function tidePlinth(b: PropBuilder, H: number) {
  const P = b.pal;
  const K = 28;
  const y0 = H - 0.2;
  const fA = H * 0.56;
  const fB = fA + 0.24;
  const tone = (f: number) => stoneM(f < 0.5 ? mix3(P.stoneLo, P.stone, f * 2) : mix3(P.stone, P.stoneHi, f * 2 - 1));
  footTorus(b, 0.5, 0.47);
  b.rev(K, [
    { y: 0.41, r: 0.5, m: tone(0) },
    { y: 0.47, r: 0.5, m: tone(0.1), fl: 0.06 },
    { y: fA, r: 0.485, m: tone(0.55), fl: 0.11 },
  ], { facet: true });
  b.rev(20, [
    { y: fA, r: 0.49, m: stoneM(P.stoneHi) },
    { y: fB, r: 0.49, m: stoneM(P.stoneHi) },
  ]);
  b.rev(K, [
    { y: fB, r: 0.475, m: tone(0.75), fl: 0.11 },
    { y: y0, r: 0.465, m: tone(1), fl: 0.11 },
  ], { facet: true });
  giltRing(b, 20, fA + 0.012, 0.505);
  giltRing(b, 20, fB - 0.012, 0.505);
  const wave = flat(P.base);
  for (let i = 0; i < 8; i++) b.wrapGlyph(URN_FIG[0], (i / 8) * Math.PI * 2, (fA + fB) / 2 - 0.02, () => 0.49, 0.14, wave);
  const t = brokenTop(b, K / 2, () => 0.465, 0, y0, H, stoneM(P.stoneHi), [flat(P.fresh, 0.3), flat(P.freshLo)], null);
  // coral and barnacles have taken the low side of the break
  const coral: Mat = flat(P.life, P.lifeGlow);
  const [lx, ly, lz] = t.low;
  for (let i = 0; i < 3; i++) {
    const a = t.phi + Math.PI + b.D.range(-0.9, 0.9);
    const h = Math.min(H - ly - 0.03, b.D.range(0.14, 0.24));
    const x0 = lx + b.D.range(-0.06, 0.06);
    const z0 = lz + b.D.range(-0.06, 0.06);
    b.tube([[x0, ly - 0.02, z0], [x0 + Math.cos(a) * 0.05, ly + h * 0.6, z0 + Math.sin(a) * 0.05], [x0 + Math.cos(a) * 0.1, ly + h, z0 + Math.sin(a) * 0.1]], 0.026, coral, 5);
  }
  const shell = flat(mix3(P.fresh, P.stoneLo, 0.35));
  for (let i = 0; i < 4; i++) {
    const a = b.D.range(0, Math.PI * 2);
    const y = b.D.range(0.55, y0 - 0.05);
    const r = 0.47;
    b.cyl([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a) * (r + 0.035), y + 0.01, Math.sin(a) * (r + 0.035)], 0.035, 0.012, 5, shell, null, flat(P.base));
  }
}

/** The frozen archive: a slender Ionic shaft of frost-blue marble; ice has grown out of the break. */
function frostPlinth(b: PropBuilder, H: number) {
  const P = b.pal;
  const K = 36;
  const y0 = H - 0.4;
  const tone = (f: number) => stoneM(mix3(P.stoneLo, P.stoneHi, f));
  footTorus(b, 0.46, 0.44);
  giltRing(b, 16, 0.45, 0.515, 0.06);
  b.rev(K, [
    { y: 0.41, r: 0.45, m: tone(0) },
    { y: 0.52, r: 0.45, m: tone(0.15), fl: 0.03 },
    { y: y0, r: 0.425, m: tone(1), fl: 0.07 },
  ], { facet: true });
  giltRing(b, 16, y0 - 0.09, 0.465, 0.06);
  const ice: Mat = { l: T.metal, t: P.life, p: 2, g: P.lifeGlow };
  const rime: Mat = { l: T.metal, t: P.life2, p: 2, g: 0.15 };
  const t = brokenTop(b, K / 2, () => 0.425, 0, y0, y0 + 0.24, stoneM(P.stoneHi), [rime, flat(P.freshLo)], null);
  // icicles under the astragal
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + b.D.range(-0.15, 0.15);
    const L = b.D.range(0.08, 0.2);
    const r = 0.45;
    b.cyl([Math.cos(a) * r, y0 - 0.12 - L, Math.sin(a) * r], [Math.cos(a) * r, y0 - 0.12, Math.sin(a) * r], 0.004, 0.026, 4, ice, null, null);
  }
  // a crown of ice crystals, leaning out from the low side of the break
  for (let i = 0; i < 5; i++) {
    const a = t.phi + Math.PI + (i - 2) * 0.55 + b.D.range(-0.15, 0.15);
    const d = i === 2 ? 0.05 : b.D.range(0.12, 0.24);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const y = y0 + 0.02;
    const L = Math.min(H - y - 0.01, i === 2 ? 0.4 : b.D.range(0.22, 0.34));
    const lean = i === 2 ? 0 : 0.35;
    const tip: V3 = [x + Math.cos(a) * L * lean, y + L * 0.78, z + Math.sin(a) * L * lean];
    const r = i === 2 ? 0.085 : b.D.range(0.05, 0.075);
    b.cyl([x, y, z], tip, r, r * 0.9, 6, ice, null, null);
    b.cyl(tip, [tip[0] + Math.cos(a) * L * lean * 0.28, Math.min(H, y + L), tip[2] + Math.sin(a) * L * lean * 0.28], r * 0.9, 0.004, 6, rime, null, null);
  }
}

/** Hephaestus' quay: a hewn basalt altar bound in bronze, with the forge still alive in its cracks. */
function cinderPlinth(b: PropBuilder, H: number) {
  const P = b.pal;
  const K = 8;
  const y0 = H - 0.18;
  const rot0 = Math.PI / 8;
  const ap = Math.cos(Math.PI / K);
  const S = (y: number, r: number, f: number, o: Partial<Ring> = {}): Ring => ({ y, r, m: stoneM(mix3(P.stoneLo, P.stoneHi, f)), ...o });
  const rTop = 0.48;
  const rBot = 0.53;
  const rAtY = (y: number) => rBot + (rTop - rBot) * ((y - 0.41) / (y0 - 0.41));
  footTorus(b, 0.5, 0.47);
  b.rev(K, [S(0.41, rBot, 0, { ink: true }), S((0.41 + y0) / 2, (rBot + rTop) / 2, 0.45), S(y0, rTop, 0.9)], { facet: true, seams: true, rot0 });
  // two hammered bronze hoops with rivet heads
  const bronze = giltM(P.gilt);
  for (const y of [0.62, y0 - 0.26]) {
    const r = rAtY(y) + 0.025;
    b.rev(K, [{ y: y - 0.05, r, m: giltM(P.giltLo), ink: true }, { y, r: r + 0.008, m: bronze }, { y: y + 0.05, r, m: giltM(P.giltLo), ink: true }], { facet: true, seams: true, rot0 });
    for (let k = 0; k < K; k++) {
      const a = rot0 + ((k + 0.5) / K) * Math.PI * 2;
      const d = (r + 0.008) * ap + 0.01;
      b.box(Math.cos(a) * d, y - 0.02, Math.sin(a) * d, 0.035, 0.04, 0.035, { f: flat(P.giltLo), l: flat(P.giltLo), r: flat(P.giltLo), t: flat(P.gilt) }, a - Math.PI / 2);
    }
  }
  // the forge glows through cracks in the stone
  const ember: Mat = flat(P.life, 1);
  for (let n = 0; n < 4; n++) {
    const k = Math.floor(b.D.range(0, K));
    const a = rot0 + ((k + 0.5) / K) * Math.PI * 2;
    const out: V3 = [Math.cos(a), 0, Math.sin(a)];
    const U: V3 = [Math.sin(a), 0, -Math.cos(a)];
    let x = b.D.range(-0.1, 0.1);
    let y = y0;
    const y1 = b.D.range(0.5, 0.8);
    while (y > y1) {
      const ny = Math.max(y1, y - b.D.range(0.1, 0.2));
      const nx = Math.max(-0.14, Math.min(0.14, x + b.D.range(-0.08, 0.08)));
      const w = 0.024 * (0.6 + (ny - y1) / (y0 - y1));
      const at = (px: number, py: number, s: number): V3 => {
        const d = rAtY(py) * ap + 0.006;
        return [out[0] * d + U[0] * (px + s), py, out[2] * d + U[2] * (px + s)];
      };
      b.face(at(x, y, -w), at(x, y, w), at(nx, ny, w), ember, out, out);
      b.face(at(x, y, -w), at(nx, ny, w), at(nx, ny, -w), ember, out, out);
      x = nx;
      y = ny;
    }
  }
  const t = brokenTop(b, K, () => rTop, rot0, y0, H, stoneM(P.stoneHi), [stoneM(P.fresh, 0.2), stoneM(P.freshLo, 0.05)], null);
  // a small pool of the forge's fire in the heart of the break, dimmer than any drum's vent
  const pool = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const a = (i / 7) * Math.PI * 2;
    const r = 0.1 * (0.75 + 0.25 * Math.sin(i * 2.3));
    return [t.c[0] + Math.cos(a) * r, t.c[1] + 0.012, t.c[2] + Math.sin(a) * r] as V3;
  });
  for (let i = 0; i < 7; i++) b.face([t.c[0], t.c[1] + 0.012, t.c[2]], pool[i], pool[(i + 1) % 7], flat(P.life, 0.7), UP);
  // a forge mouth glows at the foot of one face
  const a = rot0 + ((Math.floor(b.D.range(0, K)) + 0.5) / K) * Math.PI * 2;
  const out: V3 = [Math.cos(a), 0, Math.sin(a)];
  const U: V3 = [Math.sin(a), 0, -Math.cos(a)];
  const arch: Glyph = [rectG(-1, -1, 1, 0.3), ...Array.from({ length: 4 }, (_, i) => {
    const a0 = (i / 4) * Math.PI;
    const a1 = ((i + 1) / 4) * Math.PI;
    return [[0, 0.3], [Math.cos(a0), 0.3 + Math.sin(a0)], [Math.cos(a1), 0.3 + Math.sin(a1)]] as [number, number][];
  })];
  const mouthY = 0.6;
  const d = rAtY(mouthY) * ap;
  b.planeGlyph(arch, [out[0] * (d + 0.006), mouthY, out[2] * (d + 0.006)], U, UP, 0.13, flat(P.giltLo));
  b.planeGlyph(arch, [out[0] * (d + 0.01), mouthY + 0.005, out[2] * (d + 0.01)], U, UP, 0.1, flat(P.life, 1));
  for (const x of [-0.05, 0, 0.05]) b.box(out[0] * (d + 0.02) + U[0] * x, mouthY - 0.1, out[2] * (d + 0.02) + U[2] * x, 0.016, 0.16, 0.016, sides(flat(P.stoneLo)), -a);
}

/** The moonlit grove: a twisted moonstone column wound with ivy, moss and a pomegranate in the break. */
function grovePlinth(b: PropBuilder, H: number) {
  const P = b.pal;
  const K = 24;
  const y0 = H - 0.2;
  const twist = 1.5;
  const S = (y: number, r: number, f: number, fl = 0.12): Ring => ({ y, r, m: stoneM(mix3(P.stoneLo, P.stoneHi, f)), fl, tw: (y - 0.47) * twist });
  footTorus(b, 0.5, 0.46);
  b.rev(K, [S(0.41, 0.48, 0, 0), S(0.47, 0.48, 0.05, 0.05), S(0.47 + (y0 - 0.47) * 0.5, 0.47, 0.5), S(y0, 0.455, 1)], { facet: true });
  const tw = (y0 - 0.47) * twist;
  const t = brokenTop(b, K / 2, () => 0.455, tw, y0, H, stoneM(P.stoneHi), [stoneM(P.fresh, 0.3), stoneM(P.freshLo, 0)], null);
  // ivy winds up the shaft
  const ivy: Mat = { l: T.metal, rep: [2, 2], t: sc(P.life, 0.55), p: 2 };
  const leaf = flat(P.life);
  const leafDk = flat(sc(P.life, 0.7));
  const a0 = b.D.range(0, Math.PI * 2);
  const path: V3[] = [];
  const N = 10;
  for (let i = 0; i <= N; i++) {
    const f = i / N;
    const a = a0 + f * Math.PI * 2.4;
    path.push([Math.cos(a) * 0.49, 0.42 + f * (y0 - 0.5), Math.sin(a) * 0.49]);
  }
  b.tube(path, 0.026, ivy, 4);
  const g: Glyph = [[[0, -0.5], [0.42, 0.05], [0, 0.62], [-0.42, 0.05]]];
  for (let i = 1; i < 2 * N; i++) {
    const f = i / (2 * N);
    const a = a0 + f * Math.PI * 2.4 + (i & 1 ? 0.1 : -0.1);
    const y = 0.42 + f * (y0 - 0.5) + (i & 1 ? 0.035 : -0.025);
    const out: V3 = [Math.cos(a), 0, Math.sin(a)];
    const U: V3 = [Math.sin(a), 0, -Math.cos(a)];
    b.planeGlyph(g, [out[0] * 0.52, y, out[2] * 0.52], U, UP, 0.16, i % 3 ? leaf : leafDk);
  }
  // moss cushion and a fallen pomegranate in the low side of the break
  const [lx, ly, lz] = t.low;
  const moss = { l: T.metal, rep: [1, 1] as [number, number], t: P.life, p: 1 };
  b.ball([lx * 0.7, ly + 0.01, lz * 0.7], 0.2, Math.min(0.07, H - ly - 0.02), 0.17, moss, 8, 4);
  const py = Math.min(H - 0.11, ly + 0.1);
  const px = lx * 0.4;
  const pz = lz * 0.4;
  b.ball([px, py, pz], 0.1, 0.09, 0.1, { l: T.metal, rep: [1, 1], t: P.life2, p: 2 }, 8, 5);
  b.cyl([px, py + 0.07, pz], [px, py + 0.11, pz], 0.035, 0.05, 6, flat(P.gilt), null, flat(sc(P.life2, 0.4)));
}

/** A drum that does not explode: a wooden cask in bronze hoops. */
function cask(b: PropBuilder, rot0: number, tone: number) {
  const P = b.pal;
  const wood = (f: number): Mat => ({ l: T.metal, t: sc(P.caskWood, f * tone), p: 2 });
  const K = 12;
  const prof = (y: number) => 0.262 + 0.035 * Math.sin((y / 0.885) * Math.PI);
  const rings: Ring[] = [0, 0.22, 0.44, 0.66, 0.885].map((y, i) => ({ y, r: prof(y), m: wood(0.82 + 0.1 * Math.sin((i / 4) * Math.PI)) }));
  b.rev(K, rings, { facet: true, seams: true, rot0 });
  for (const y of [0.04, 0.27, 0.62, 0.845]) {
    const r = prof(y) + 0.01;
    b.rev(K, [
      { y: y - 0.028, r, m: giltM(P.caskHoop), ink: true },
      { y: y + 0.028, r, m: giltM(sc(P.caskHoop, 0.8)), ink: true },
    ], { rot0 });
  }
  b.cap(K, { y: 0.885, r: prof(0.885), m: wood(1) }, true, { l: T.metal, t: sc(P.caskWood, 1.05 * tone), p: 2 }, rot0);
  b.cyl([0.1, 0.885, 0.05], [0.1, 0.9, 0.05], 0.04, 0.034, 6, flat(sc(P.caskHoop, 0.6)), null, flat(sc(P.caskWood, 0.4)));
}

/** A drum that does: a lacquered jar of sea-fire, banded black, burning through its seams and vent. */
function fireJar(b: PropBuilder, rot0: number) {
  const P = b.pal;
  const body: Mat = { l: T.metal, t: P.fireBody, p: 2, g: 0.18 };
  const band = glaze(P.fireBand);
  const glow = flat(P.fireGlow, 0.95);
  const hot = flat(P.fireHot, 1);
  const K = 14;
  b.rev(K, [
    { y: 0, r: 0.27, m: band },
    { y: 0.06, r: 0.3, m: band, ink: true },
    { y: 0.06, r: 0.3, m: body },
    { y: 0.25, r: 0.3, m: body },
    { y: 0.25, r: 0.3, m: glow },
    { y: 0.37, r: 0.3, m: glow },
    { y: 0.37, r: 0.3, m: body },
    { y: 0.64, r: 0.3, m: body },
    { y: 0.64, r: 0.3, m: band, ink: true },
    { y: 0.73, r: 0.295, m: band, ink: true },
    { y: 0.73, r: 0.295, m: body },
    { y: 0.8, r: 0.285, m: body },
    { y: 0.8, r: 0.285, m: band, ink: true },
    { y: 0.885, r: 0.2, m: band, ink: true },
    { y: 0.885, r: 0.14, m: glaze(sc(P.fireBand, 0.6)) },
    { y: 0.9, r: 0.12, m: hot },
  ], { rot0 });
  b.cap(K, { y: 0.9, r: 0.12, m: hot }, true, hot, rot0);
  // painted flames climb the belly and a sunburst rings the vent: this one explodes
  for (let i = 0; i < 4; i++) {
    const a = rot0 + (i / 4) * Math.PI * 2;
    b.wrapGlyph(HAZARD_TOOTH, a, 0.44, () => 0.3, 0.1, glow);
    b.wrapGlyph(FLAME, a + Math.PI / 4, 0.5, () => 0.3, 0.11, hot);
  }
  for (let i = 0; i < 8; i++) {
    const a = rot0 + (i / 8) * Math.PI * 2;
    const out: V3 = [Math.cos(a), 0, Math.sin(a)];
    b.face([out[0] * 0.15 - out[2] * 0.03, 0.887, out[2] * 0.15 + out[0] * 0.03], [out[0] * 0.15 + out[2] * 0.03, 0.887, out[2] * 0.15 - out[0] * 0.03], [out[0] * 0.24, 0.868, out[2] * 0.24], glow, UP);
  }
}

interface DrumSpec {
  x: number;
  z: number;
  lying: boolean;
  red: boolean;
  tone: number;
  rot0: number;
}

/** Draw a drum's paint and spin from the kit stream exactly as the original drums did. */
function drumSpec(R: Rng, x: number, z: number, lying = false): DrumSpec {
  const paint = drumPaint(R);
  const rot0 = R.range(0, Math.PI * 2);
  return { x, z, lying, red: paint.t === RED_DRUM, tone: paint.t === WHITE ? 1 : paint.p === 0.75 ? 0.82 : 1.12, rot0 };
}

function drum(b: PropBuilder, s: DrumSpec, hot: boolean) {
  b.push(s.x, s.z, 0);
  if (s.lying) b.fr = { m: [0, 1, 0, -1, 0, 0, 0, 0, 1], t: [-0.45, 0.3, 0] };
  if (hot) fireJar(b, s.rot0);
  else cask(b, s.rot0, s.tone);
  b.fr = null;
  b.pop();
}

/** Votive chests: bronze corner straps, a rim and the court's emblem stamped front and back. */
function templeCrate(b: PropBuilder, x: number, y: number, z: number, w: number, h: number, d: number, yaw: number) {
  const P = b.pal;
  const strap = giltM(P.strap);
  const dark = giltM(sc(P.strap, 0.6));
  b.push(x, z, yaw);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) b.box(sx * (w / 2 - 0.03), y, sz * (d / 2 - 0.03), 0.075, h, 0.075, sides(strap));
  for (const sz of [-1, 1]) b.box(0, y + h - 0.07, sz * (d / 2 - 0.025), w - 0.1, 0.07, 0.06, sides(dark));
  for (const sx of [-1, 1]) b.box(sx * (w / 2 - 0.025), y + h - 0.07, 0, 0.06, 0.07, d - 0.1, sides(dark));
  const s = Math.min(w, h) * 0.13;
  for (const f of [1, -1]) b.planeGlyph(RELIEF[b.biome], [0, y + h * 0.5, f * (d / 2 + 0.004)], [f, 0, 0], UP, s, flat(P.relief, 0.1));
  b.pop();
}

/**
 * The glazed amphora (v0): the same pot in every court so it always reads as a pickup, in the
 * court's glaze. Rays at the foot, a painted frieze of the
 * court's figure round the belly, gilt handles and lip, and what it holds glimmering in the mouth.
 */
/** The terracotta urn exactly as tools/blender/mimic.py copies it: clay, gilt bands, one dark band. */
function mimicUrn(b: PropBuilder) {
  const clay = flat([0.88, 0.4, 0.18]);
  const gilt = flat([1, 0.73, 0.28], 0.18);
  const dark = flat([0.05, 0.09, 0.13]);
  const profile = [[0, 0.28], [0.12, 0.28], [0.22, 0.25], [0.62, 0.46], [0.72, 0.48], [0.86, 0.47], [0.92, 0.45], [1.08, 0.38], [1.21, 0.19], [1.38, 0.19], [1.42, 0.26], [1.48, 0.26]];
  for (let i = 1; i < profile.length; i++) {
    const [y, r] = profile[i - 1];
    const [h, t] = profile[i];
    b.cyl([0, y, 0], [0, h, 0], r, t, 16, [1, 4, 6, 11].includes(i) ? gilt : i === 5 ? dark : clay, null, i === 11 ? dark : null);
  }
  for (const s of [-1, 1]) {
    b.cyl([s * 0.36, 1, 0], [s * 0.55, 1.34, 0], 0.058, 0.045, 8, gilt, null, gilt);
    b.cyl([s * 0.55, 1.34, 0], [s * 0.16, 1.32, 0], 0.045, 0.06, 8, gilt, gilt, null);
  }
}

function amphora(b: PropBuilder, v: number) {
  // mimics wear the terracotta urn, so it keeps their exact look in every court
  if (v === 1) {
    b.paint = 0;
    mimicUrn(b);
    return;
  }
  const P = b.pal;
  const lo = P.urnLo;
  const hi = P.urnHi;
  const ink = glaze(P.urnNeck);
  const fig = flat(P.urnFig, 0.05);
  const band: Mat = { ...glaze(P.urnBand), g: 0.1 };
  const body = (f: number): Mat => ({ ...glaze(mix3(lo, hi, f)), g: 0.1 });
  const gilt = giltM(P.gilt);
  const K = 16;
  const rot0 = b.D.range(0, Math.PI * 2);
  const rings: Ring[] = [
    { y: 0, r: 0.27, m: ink },
    { y: 0.1, r: 0.28, m: ink, ink: true },
    { y: 0.13, r: 0.215, m: ink },
    { y: 0.13, r: 0.215, m: body(0.05), ink: true },
    { y: 0.22, r: 0.25, m: body(0.15) },
    { y: 0.4, r: 0.4, m: body(0.45) },
    { y: 0.57, r: 0.468, m: body(0.7) },
    { y: 0.57, r: 0.468, m: band, ink: true },
    { y: 0.72, r: 0.48, m: band },
    { y: 0.87, r: 0.468, m: band, ink: true },
    { y: 0.87, r: 0.468, m: body(0.95) },
    { y: 0.95, r: 0.44, m: body(1) },
    { y: 1.08, r: 0.38, m: body(0.8) },
    { y: 1.08, r: 0.38, m: gilt, ink: true },
    { y: 1.1, r: 0.37, m: gilt, ink: true },
    { y: 1.1, r: 0.37, m: ink },
    { y: 1.21, r: 0.19, m: ink, ink: true },
    { y: 1.38, r: 0.19, m: ink },
    { y: 1.38, r: 0.19, m: gilt },
    { y: 1.42, r: 0.26, m: gilt, ink: true },
    { y: 1.48, r: 0.26, m: gilt },
    { y: 1.48, r: 0.2, m: gilt, ink: true },
    { y: 1.48, r: 0.2, m: ink },
    { y: 1.4, r: 0.17, m: ink },
  ];
  b.rev(K, rings, { rot0 });
  b.cap(K, { y: 1.4, r: 0.17, m: ink }, true, flat(P.urnGleam, 0.45), rot0);
  const rAt = (y: number) => {
    for (let i = 4; i < rings.length; i++) {
      const A = rings[i - 1];
      const B = rings[i];
      if (y >= A.y && y <= B.y && B.y > A.y) return A.r + ((B.r - A.r) * (y - A.y)) / (B.y - A.y);
    }
    return 0.3;
  };
  // black rays rising from the foot, the oldest ornament on a Greek pot
  for (let i = 0; i < 12; i++) b.wrapGlyph(HAZARD_TOOTH, rot0 + (i / 12) * Math.PI * 2, 0.3, rAt, 0.16, fig, 0.004);
  // the court's figure round the belly, set between the handles
  for (let i = 0; i < 6; i++) b.wrapGlyph(URN_FIG[b.biome], (i / 6) * Math.PI * 2 + Math.PI / 6, 0.72, rAt, 0.085, fig, 0.004);
  for (const s of [-1, 1]) {
    const path: V3[] = [
      [s * 0.4, 0.98, 0],
      [s * 0.52, 1.12, 0],
      [s * 0.545, 1.28, 0],
      [s * 0.46, 1.375, 0],
      [s * 0.3, 1.38, 0],
      [s * 0.2, 1.34, 0],
    ];
    b.tube(path, 0.042, gilt, 5);
  }
}

const KITS: Record<string, Kit> = {
  amphora: {
    n: 2,
    foot: () => ({ hw: 0.6, hd: 0.48, h: 1.48, round: 0.49 }),
    build(b, v) {
      amphora(b, v);
    },
  },
  plinth: {
    n: 2,
    foot: (v) => ({ hw: 0.69, hd: 0.69, h: 1.25 + v * 0.56 }),
    build(b, v) {
      const H = 1.25 + v * 0.56;
      plinthBase(b);
      [tidePlinth, frostPlinth, cinderPlinth, grovePlinth][b.biome](b, H);
    },
  },
  crate: {
    n: 3,
    foot: (v) => (v === 2 ? { hw: 1.3, hd: 0.58, h: 1.3 } : { hw: 0.72, hd: 0.58, h: v === 1 ? 1.95 : 1.3 }),
    build(b, v, R) {
      const one = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number) => {
        const m: Mat = { l: T.crate, t: R.pick(CRATE_TINTS) };
        b.box(x, y, z, w, h, d, sides(m), yaw);
        templeCrate(b, x, y, z, w, h, d, yaw);
      };
      if (v === 0) one(0, 0, 0, 1.4, 1.3, 1.1, 0);
      else if (v === 1) {
        one(0, 0, 0, 1.4, 1.1, 1.1, 0);
        one(R.range(-0.12, 0.12), 1.1, R.range(-0.06, 0.06), 1.05, 0.85, 0.9, R.range(-0.4, 0.4));
      } else {
        one(-0.55, 0, 0, 1.3, 1.3, 1.1, R.range(-0.05, 0.05));
        one(0.75, 0, R.range(-0.05, 0.05), 0.95, 0.9, 0.95, R.range(-0.25, 0.25));
      }
    },
  },

  boxes: {
    n: 2,
    foot: (v) => (v === 0 ? { hw: 0.78, hd: 0.45, h: 1.25 } : { hw: 0.62, hd: 0.52, h: 1.4 }),
    build(b, v, R) {
      const one = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number) => {
        const m: Mat = { l: T.box, t: R.pick(BOX_TINTS) };
        b.box(x, y, z, w, h, d, sides(m), yaw);
      };
      if (v === 0) {
        one(-0.3, 0, 0, 0.75, 0.7, 0.65, R.range(-0.08, 0.08));
        one(0.42, 0, 0.05, 0.6, 0.5, 0.55, R.range(-0.3, 0.3));
        one(-0.28, 0.7, 0, 0.6, 0.55, 0.55, R.range(-0.35, 0.35));
      } else {
        const wood: Mat = { l: T.crate, r: [0.1, 0.12, 0.9, 0.3], t: [0.5, 0.38, 0.26], p: 1 };
        b.box(0, 0, 0, 1.2, 0.14, 1.0, sides(wood));
        for (let i = 0; i < 4; i++) one(i % 2 ? 0.29 : -0.29, 0.14, i < 2 ? -0.24 : 0.24, 0.56, 0.52, 0.46, R.range(-0.05, 0.05));
        for (let i = 0; i < 2; i++) if (R.chance(0.8)) one(i ? 0.28 : -0.26, 0.66, R.range(-0.2, 0.2), 0.55, 0.5, 0.45, R.range(-0.25, 0.25));
      }
    },
  },

  drum: {
    n: 3,
    foot: (v) => (v === 0 ? { hw: 0.3, hd: 0.3, h: 0.9, round: 0.31 } : v === 1 ? { hw: 0.66, hd: 0.34, h: 0.9 } : { hw: 0.68, hd: 0.68, h: 0.9 }),
    build(b, v, R) {
      // the specs draw from R in the original order, so the same drums stay explosive
      const specs: DrumSpec[] = [];
      if (v === 0) specs.push(drumSpec(R, 0, 0));
      else if (v === 1) {
        specs.push(drumSpec(R, -0.33, 0));
        const z = R.range(-0.04, 0.04);
        specs.push(drumSpec(R, 0.33, z));
      } else {
        specs.push(drumSpec(R, -0.33, -0.35));
        specs.push(drumSpec(R, 0.33, -0.33));
        const x = R.range(-0.1, 0.1);
        specs.push(drumSpec(R, x, 0.36, true));
      }
      // a group goes up together, so every drum in it wears the warning
      const hot = specs.some((s) => s.red);
      b.explosive = hot;
      for (const s of specs) drum(b, s, hot);
    },
  },

  vending: {
    n: 2,
    wall: true,
    foot: (v) => ({ hw: v ? 1.02 : 0.5, hd: 0.4, h: 1.95 }),
    light: () => ({ c: [0.42, 0.56, 0.8], r: 3.6, y: 1.3, fwd: 0.7 }),
    build(b, v, R) {
      const one = (x: number) => {
        const side = metal(R.pick<RGB>([[0.3, 0.37, 0.45], [0.42, 0.18, 0.16], [0.38, 0.4, 0.42]]), 0.7);
        b.box(x, 0, 0, 1.0, 1.95, 0.8, { f: { l: T.vending, g: 0.16 }, b: side, l: side, r: side, t: side });
      };
      if (v) {
        one(-0.51);
        one(0.51);
      } else one(0);
    },
  },

  ticket: {
    n: 2,
    wall: true,
    foot: (v) => ({ hw: v ? 0.85 : 0.4, hd: 0.28, h: 1.8 }),
    build(b, v) {
      const side = metal([0.2, 0.36, 0.38], 0.7);
      const one = (x: number) => b.box(x, 0, 0, 0.8, 1.8, 0.55, { f: { l: T.ticket, g: 0.08 }, b: side, l: side, r: side, t: side });
      if (v) {
        one(-0.43);
        one(0.43);
      } else one(0);
    },
  },

  locker: {
    n: 3,
    wall: true,
    foot: (v) => ({ hw: (2 + v) * 0.25 + 0.03, hd: 0.26, h: 1.92 }),
    build(b, v, R) {
      const n = 2 + v;
      const W = n * 0.5 + 0.04;
      const body = metal(R.pick<RGB>([[0.42, 0.46, 0.5], [0.3, 0.38, 0.44], [0.5, 0.48, 0.42]]), 0.6);
      const dark = metal([0.12, 0.13, 0.14], 0.8);
      b.box(0, 0, -0.02, W, 1.92, 0.48, { f: dark, b: body, l: body, r: body, t: body });
      for (let i = 0; i < n; i++) {
        const k = R.range(0.88, 1.08);
        b.box(-W / 2 + 0.02 + 0.5 * (i + 0.5), 0.04, 0.23, 0.48, 1.84, 0.02, { f: { l: T.locker, t: [k, k, k] } });
      }
    },
  },

  cabinet: {
    n: 2,
    wall: true,
    foot: (v) => ({ hw: v ? 1.22 : 0.6, hd: 0.26, h: 2.0 }),
    build(b, v) {
      const side = metal([0.74, 0.76, 0.78], 0.85);
      const one = (x: number) => b.box(x, 0, 0, 1.2, 2.0, 0.5, { f: { l: T.cabinet }, b: side, l: side, r: side, t: side });
      if (v) {
        one(-0.61);
        one(0.61);
      } else one(0);
    },
  },

  electric: {
    n: 1,
    wall: true,
    foot: () => ({ hw: 0.52, hd: 0.23, h: 1.8 }),
    build(b, _v, _R, ceil) {
      const side = metal([0.34, 0.42, 0.48], 0.7);
      const plinth = metal([0.12, 0.13, 0.14], 0.8);
      b.box(0, 0, 0, 1.04, 0.08, 0.44, { f: plinth, l: plinth, r: plinth });
      b.box(0, 0.08, 0, 1.0, 1.7, 0.4, { f: { l: T.electric }, b: side, l: side, r: side, t: side });
      b.cyl([0.3, 1.78, -0.08], [0.3, ceil, -0.08], 0.045, 0.045, 8, metal([0.2, 0.21, 0.22], 0.8), null, null);
      b.cyl([-0.25, 1.78, -0.08], [-0.25, ceil, -0.08], 0.03, 0.03, 8, metal([0.2, 0.21, 0.22], 0.8), null, null);
    },
  },

  rack: {
    n: 3,
    wall: true,
    foot: (v) => ({ hw: (v + 1) * 0.36, hd: 0.48, h: 2.1 }),
    build(b, v, _R, ceil) {
      const n = v + 1;
      const side = metal([0.14, 0.16, 0.18], 0.85);
      const lid = metal([0.34, 0.37, 0.4], 0.75);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 0.72;
        b.box(x, 0, 0, 0.7, 2.1, 0.95, { f: { l: T.rack, g: 0.28 }, b: { l: T.rack, g: 0.28 }, l: side, r: side, t: lid });
      }
      if (v === 2) {
        const frost = metal([0.48, 0.85, 0.98], 0.24);
        const glacier = metal([0.15, 0.55, 0.91], 0.35);
        for (let i = -2; i <= 2; i++) {
          const x = i * 0.38, z = (i % 2) * 0.17;
          const tip = 2.98 - 0.19 * Math.abs(i);
          b.cyl([x,2,z], [x*1.12,tip,z], 0.31, 0.2, 5, i % 2 ? frost : glacier, null, null);
          b.cyl([x*1.12,tip,z], [x*1.18,tip+0.32,z], 0.2, 0.01, 5, frost, null, frost);
        }
      } else if (n > 1) b.box(0, 2.1, -0.3, 0.3, ceil - 2.1, 0.12, sides(metal([0.1, 0.11, 0.12], 0.85)));
    },
  },

  console: {
    n: 2,
    foot: (v) => ({ hw: 0.82, hd: v ? 0.84 : 0.42, h: 1.3 }),
    build(b, v, R) {
      const body = metal(R.pick<RGB>([[0.52, 0.52, 0.46], [0.4, 0.44, 0.46]]), 0.75);
      const panel: Mat = { l: T.console, g: 0.1 };
      const P: [number, number][] = [
        [-0.4, 0],
        [0.4, 0],
        [0.4, 0.82],
        [-0.12, 1.3],
        [-0.4, 1.3],
      ];
      const one = (z: number, yaw: number) => {
        b.push(0, z, yaw);
        b.prism(P, -0.8, 0.8, [null, body, panel, body, body], body, [false, false, false, false, true]);
        b.pop();
      };
      if (v) {
        one(0.42, 0);
        one(-0.42, Math.PI);
      } else one(0, 0);
    },
  },

  barrier: {
    n: 2,
    foot: (v) => ({ hw: v ? 0.7 : 1.0, hd: 0.33, h: 1.3 }),
    build(b, v) {
      const w = v ? 1.4 : 2.0;
      const P: [number, number][] = [
        [-0.32, 0],
        [0.32, 0],
        [0.32, 0.28],
        [0.14, 1.3],
        [-0.14, 1.3],
        [-0.32, 0.28],
      ];
      const u1 = w / 2;
      // a marble parapet: dark plinth course, carved slopes, gilt coping, the court's emblem each side
      const C = b.pal;
      const lo = stoneM(C.base);
      const slope = stoneM(C.stone);
      const top = stoneM(C.stoneHi);
      const end = stoneM(mix3(C.stone, C.stoneLo, 0.4));
      b.prism(P, -w / 2, w / 2, [null, lo, slope, top, slope, lo], end, [false, false, false, false, true, true]);
      b.box(0, 1.235, 0, w - 0.02, 0.065, 0.32, { ...sides(giltM(C.gilt)), u: giltM(C.giltLo) });
      b.box(0, 0.28, 0, w - 0.02, 0.05, 0.655, sides(giltM(C.giltLo)));
      const xs = v ? [0] : [-0.5, 0.5];
      const run = 0.18 / 1.02;
      const V = norm([0, 1, -run]);
      for (const f of [1, -1])
        for (const x of xs) {
          const y = 0.76;
          const z = f * (0.32 - (y - 0.28) * run + 0.008);
          b.planeGlyph([rectG(-2.4, -2.2, 2.4, 2.2)], [x, y, z], [f, 0, 0], [0, V[1], V[2] * f], 0.075, flat(mix3(C.base, [0, 0, 0], 0.35)));
          b.planeGlyph(RELIEF[b.biome], [x, y, z + f * 0.004], [f, 0, 0], [0, V[1], V[2] * f], 0.12, flat(C.relief, 0.12));
        }
    },
  },

  valve: {
    n: 2,
    wall: true,
    foot: (v) => ({ hw: v ? 0.55 : 0.28, hd: 0.3, h: 2.2 }),
    build(b, v, R, ceil) {
      const flange = metal([0.3, 0.32, 0.33], 0.8);
      const red = metal([0.62, 0.1, 0.08], 0.9, 3);
      const xs = v ? [-0.3, 0.3] : [0];
      for (const x of xs) {
        b.cyl([x, 0, -0.08], [x, ceil, -0.08], 0.16, 0.16, 14, pipeMat, null, null);
        b.cyl([x, 0, -0.08], [x, 0.08, -0.08], 0.22, 0.22, 14, flange, null, flange);
        const fy = R.range(1.9, 2.3);
        b.cyl([x, fy, -0.08], [x, fy + 0.07, -0.08], 0.21, 0.21, 14, flange, flange, flange);
      }
      const vx = xs[0];
      b.cyl([vx, 1.15, -0.08], [vx, 1.15, 0.24], 0.09, 0.09, 10, pipeMat, null, null);
      b.cyl([vx, 1.15, 0.18], [vx, 1.15, 0.28], 0.13, 0.13, 12, flange, null, flange);
      b.torus([vx, 1.15, 0.32], 'z', 0.22, 0.024, red, 20, 6);
      b.box(vx, 1.15 - 0.012, 0.32, 0.44, 0.024, 0.024, sides(red));
      b.box(vx, 1.15 - 0.22, 0.32, 0.024, 0.44, 0.024, sides(red));
    },
  },

  cart: {
    n: 1,
    foot: () => ({ hw: 0.58, hd: 0.33, h: 1.2 }),
    build(b, _v, R) {
      const fr = metal([0.45, 0.47, 0.5], 0.8);
      const tyre = metal([0.06, 0.06, 0.07], 0.9, 3);
      for (const [x, z] of [
        [-0.52, -0.27],
        [0.52, -0.27],
        [-0.52, 0.27],
        [0.52, 0.27],
      ]) {
        b.box(x, 0.1, z, 0.04, x > 0 ? 0.95 : 0.85, 0.04, sides(fr));
        b.cyl([x - 0.025, 0.06, z], [x + 0.025, 0.06, z], 0.06, 0.06, 10, tyre, tyre, tyre);
      }
      for (const y of [0.28, 0.9]) b.box(0, y, 0, 1.1, 0.04, 0.6, { ...sides(fr), u: fr });
      b.box(0.52, 1.03, 0, 0.04, 0.04, 0.58, sides(fr));
      const card = (x: number, y: number, z: number, w: number, h: number, d: number) => b.box(x, y, z, w, h, d, sides({ l: T.box, t: R.pick(BOX_TINTS) }), R.range(-0.2, 0.2));
      card(-0.22, 0.94, 0, 0.5, 0.3, 0.4);
      if (R.chance(0.6)) card(0.25, 0.94, 0.02, 0.36, 0.24, 0.32);
      card(0.1, 0.32, 0, 0.55, 0.36, 0.45);
    },
  },

  seat: {
    n: 2,
    wall: true,
    foot: (v) => ({ hw: (3 + v) * 0.25 + 0.05, hd: 0.27, h: 0.95 }),
    build(b, v) {
      const n = 3 + v;
      const W = n * 0.5;
      const frame = metal([0.55, 0.57, 0.6], 0.8);
      const shell: Mat = { l: T.seat, r: [0.08, 0.55, 0.26, 0.8] };
      b.box(0, 0.36, -0.04, W, 0.06, 0.08, sides(frame));
      for (const x of [-W / 2 + 0.14, W / 2 - 0.14]) {
        b.box(x, 0, -0.04, 0.06, 0.36, 0.06, sides(frame));
        b.box(x, 0, -0.04, 0.08, 0.02, 0.42, sides(frame));
      }
      for (let i = 0; i < n; i++) {
        const x = -W / 2 + 0.25 + i * 0.5;
        b.box(x, 0.42, 0.02, 0.46, 0.05, 0.42, { ...sides(shell), u: shell });
        b.box(x, 0.47, -0.2, 0.46, 0.46, 0.05, sides(shell));
      }
    },
  },

  plants: {
    n: 1,
    foot: () => ({ hw: 1.22, hd: 0.52, h: 1.4 }),
    light: () => ({ c: [0.85, 0.3, 0.78], r: 4.6, y: 1.5, fwd: 0 }),
    build(b, _v, R) {
      const frame = metal([0.78, 0.8, 0.8], 0.85);
      const leaves: Mat = { l: T.plants, r: [0, 0.4, 1, 0.6] };
      const lamp = flat([1.0, 0.42, 0.9], 1);
      for (const [x, z] of [
        [-1.17, -0.47],
        [1.17, -0.47],
        [-1.17, 0.47],
        [1.17, 0.47],
      ]) {
        b.box(x, 0, z, 0.05, 2.0, 0.05, sides(frame));
      }
      for (const y of [0.5, 1.2]) {
        b.box(0, y, 0, 2.4, 0.07, 1.0, { ...sides(frame), u: frame });
        b.box(0, y + 0.07, 0, 2.3, 0.13, 0.9, { f: leaves, b: leaves, l: leaves, r: leaves, t: { l: T.plants } });
        for (let i = 0; i < 8; i++) {
          for (const z of [-0.22, 0.22]) {
            if (R.chance(0.12)) continue;
            const g = R.range(0.8, 1.1);
            const leaf: Mat = { l: T.plants, rep: [1, 1], t: [0.42 * g, 0.86 * g, 0.34 * g], p: 1 };
            const r = R.range(0.1, 0.14);
            b.ball([-1.0 + i * 0.286 + R.range(-0.03, 0.03), y + 0.2 + r * 0.45, z + R.range(-0.04, 0.04)], r, r * 0.7, r, leaf, 7, 5);
          }
        }
      }
      for (const z of [-0.22, 0.22]) b.box(0, 1.15, z, 2.2, 0.03, 0.07, { u: lamp, f: frame, b: frame });
      b.box(0, 1.95, 0, 2.4, 0.05, 0.12, sides(frame));
      b.box(0, 1.93, 0, 2.3, 0.02, 0.08, { u: lamp });
    },
  },

  tank: {
    n: 2,
    foot: () => ({ hw: 0.76, hd: 0.76, h: 2.7, round: 0.77 }),
    build(b, v, _R, ceil) {
      // a cistern of the court's stone, bound in bronze, with a gauge of what it holds
      const C = b.pal;
      const shell = stoneM(v ? mix3(C.stone, C.base, 0.35) : C.stone);
      const band = giltM(C.giltLo);
      b.cyl([0, 0, 0], [0, 0.12, 0], 0.8, 0.8, 24, band, null, band);
      b.cyl([0, 0.12, 0], [0, 2.3, 0], 0.72, 0.72, 24, shell, null, null);
      b.cyl([0, 2.3, 0], [0, 2.7, 0], 0.72, 0.22, 24, shell, null, band);
      for (const y of [0.55, 1.7]) b.cyl([0, y, 0], [0, y + 0.07, 0], 0.735, 0.735, 24, band, null, null);
      b.cyl([0, 2.6, 0], [0, ceil, 0], 0.11, 0.11, 10, pipeMat, null, null);
      b.box(0, 0.4, 0.72, 0.06, 1.45, 0.025, { f: flat(C.urnGleam, 0.45), l: band, r: band });
      for (let i = 0; i < 3; i++) b.wrapGlyph(RELIEF[b.biome], Math.PI / 2 + ((i + 1) / 4) * Math.PI * 2, 1.15, () => 0.72, 0.2, flat(C.relief, 0.1));
    },
  },

  specimen: {
    n: 1,
    foot: () => ({ hw: 0.56, hd: 0.56, h: 2.25, round: 0.57 }),
    light: () => ({ c: [0.18, 0.7, 0.58], r: 4.2, y: 1.2, fwd: 0 }),
    build(b, _v, _R, ceil) {
      const dark = metal([0.17, 0.19, 0.21], 0.85);
      const fluid: Mat = { l: T.metal, rep: [0.45, 0.45], t: [0.2, 0.82, 0.68], p: 1, g: 0.55, ink: false };
      b.cyl([0, 0, 0], [0, 0.42, 0], 0.56, 0.56, 24, dark, null, dark);
      b.cyl([0, 0.42, 0], [0, 1.95, 0], 0.46, 0.46, 24, fluid, null, null);
      b.cyl([0, 1.95, 0], [0, 2.25, 0], 0.56, 0.5, 24, dark, dark, dark);
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        b.box(Math.cos(a) * 0.5, 0.42, Math.sin(a) * 0.5, 0.035, 1.53, 0.035, sides(dark), -a);
      }
      b.cyl([0, 2.25, 0], [0, ceil, 0], 0.08, 0.08, 10, pipeMat, null, null);
    },
  },

  candles: {
    n: 1,
    foot: () => ({ hw: 0.38, hd: 0.26, h: 0.35 }),
    light: () => ({ c: [1.0, 0.52, 0.22], r: 3.2, y: 0.6, fwd: 0 }),
    build(b, _v, R) {
      b.box(0, 0, 0, 0.76, 0.12, 0.5, sides(metal([0.2, 0.18, 0.17], 0.85)));
      const wax: Mat = { l: T.metal, rep: [3, 3], t: [0.95, 0.9, 0.8], p: 1 };
      const flame = flat([1.0, 0.72, 0.38], 1);
      for (let i = 0; i < 9; i++) {
        const x = R.range(-0.3, 0.3);
        const z = R.range(-0.18, 0.18);
        const r = R.range(0.02, 0.035);
        const h = R.range(0.06, 0.24);
        b.cyl([x, 0.12, z], [x, 0.12 + h, z], r, r, 8, wax, null, wax);
        b.gem([x, 0.12 + h + 0.03, z], 0.012, 0.03, flame);
      }
    },
  },

  cone: {
    n: 2,
    clutter: true,
    foot: () => ({ hw: 0.2, hd: 0.2, h: 0.62 }),
    build(b, v) {
      const orange: Mat = { l: T.metal, rep: [2, 2], t: [0.95, 0.36, 0.08], p: 1 };
      const white: Mat = { l: T.metal, rep: [2, 2], t: [0.9, 0.9, 0.88], p: 1 };
      const one = (x: number, z: number) => {
        b.box(x, 0, z, 0.36, 0.035, 0.36, sides(orange));
        b.cyl([x, 0.035, z], [x, 0.3, z], 0.15, 0.1, 12, orange, null, null);
        b.cyl([x, 0.3, z], [x, 0.4, z], 0.1, 0.075, 12, white, null, null);
        b.cyl([x, 0.4, z], [x, 0.62, z], 0.075, 0.022, 12, orange, null, orange);
      };
      if (v) {
        one(-0.25, 0);
        one(0.25, 0.1);
      } else one(0, 0);
    },
  },

  cables: {
    n: 1,
    clutter: true,
    foot: () => ({ hw: 1.0, hd: 0.6, h: 0.1 }),
    build(b, _v, R) {
      const n = R.int(2, 3);
      for (let i = 0; i < n; i++) {
        const t: RGB = i === 0 && R.chance(0.6) ? [0.72, 0.36, 0.08] : i === 1 && R.chance(0.5) ? [0.16, 0.3, 0.55] : [0.2, 0.21, 0.22];
        const m: Mat = { l: T.metal, rep: [3, 3], t, p: 1 };
        const z0 = R.range(-0.3, 0.3);
        const L = R.range(1.4, 2.0);
        const amp = R.range(0.06, 0.18);
        const ph = R.range(0, 6);
        const r = R.range(0.05, 0.065);
        const pts: V3[] = [];
        for (let k = 0; k <= 14; k++) {
          const f = k / 14;
          pts.push([(f - 0.5) * L, r + i * 0.006, z0 + Math.sin(f * 5 + ph) * amp]);
        }
        b.tube(pts, r, m, 6);
      }
    },
  },

  bags: {
    n: 1,
    clutter: true,
    foot: () => ({ hw: 0.6, hd: 0.5, h: 0.5 }),
    build(b, _v, R) {
      const n = R.int(3, 5);
      for (let i = 0; i < n; i++) {
        const t: RGB = R.pick<RGB>([
          [0.2, 0.3, 0.2],
          [0.2, 0.27, 0.4],
          [0.32, 0.33, 0.33],
          [0.36, 0.3, 0.2],
        ]);
        const m: Mat = { l: T.metal, rep: [1.5, 1.5], t, p: 1 };
        const rx = R.range(0.26, 0.36);
        const ry = R.range(0.2, 0.28);
        const x = R.range(-0.35, 0.35);
        const z = R.range(-0.25, 0.25);
        b.ball([x, ry * 0.92, z], rx, ry, R.range(0.24, 0.32), m);
        b.cyl([x, ry * 1.75, z], [x, ry * 1.75 + 0.1, z], 0.06, 0.02, 6, { ...m, ink: false }, null, null);
      }
    },
  },

  stool: {
    n: 1,
    clutter: true,
    foot: () => ({ hw: 0.2, hd: 0.2, h: 0.72 }),
    build(b) {
      const vinyl = metal([0.55, 0.1, 0.08], 0.9, 2);
      const chrome = metal([0.55, 0.57, 0.6], 0.6, 2);
      b.cyl([0, 0, 0], [0, 0.04, 0], 0.21, 0.21, 14, chrome, null, chrome);
      b.cyl([0, 0.04, 0], [0, 0.66, 0], 0.025, 0.025, 8, chrome, null, null);
      b.cyl([0, 0.66, 0], [0, 0.72, 0], 0.19, 0.19, 16, vinyl, null, vinyl);
    },
  },

  foodcart: {
    n: 2,
    foot: () => ({ hw: 0.85, hd: 0.5, h: 1.0 }),
    build(b, v, R) {
      const steel = metal([0.62, 0.64, 0.66], 0.7);
      const dark = metal([0.16, 0.17, 0.18], 0.85);
      const tyre = metal([0.06, 0.06, 0.07], 0.9, 3);
      const pole = metal([0.5, 0.52, 0.55], 0.8, 2);
      b.box(0, 0.22, 0, 1.6, 0.78, 0.9, sides(steel));
      b.box(0, 1.0, 0, 1.66, 0.04, 0.96, sides(dark));
      for (const z of [-0.45, 0.45]) b.cyl([-0.35, 0.3, z], [-0.35, 0.3, z + Math.sign(z) * 0.08], 0.3, 0.3, 14, tyre, tyre, tyre);
      for (const z of [-0.3, 0.3]) b.box(-0.98, 0.84, z, 0.36, 0.04, 0.04, sides(dark));
      for (const [x, z, r] of [
        [0.42, -0.12, 0.2],
        [-0.12, 0.16, 0.16],
      ] as V3[]) {
        b.cyl([x, 1.04, z], [x, 1.26, z], r, r, 16, steel, null, null);
        b.cyl([x, 1.2, z], [x, 1.21, z], r * 0.94, r * 0.94, 16, null, null, flat([0.32, 0.18, 0.08]));
      }
      if (R.chance(0.7)) b.box(-0.5, 1.04, -0.1, 0.42, 0.04, 0.3, sides(metal([0.55, 0.38, 0.2], 1, 1.5)));
      for (const [x, z] of [
        [-0.76, -0.43],
        [0.76, -0.43],
        [-0.76, 0.43],
        [0.76, 0.43],
      ])
        b.box(x, 1.04, z, 0.04, z < 0 ? 1.08 : 0.94, 0.04, sides(pole));
      const cA: RGB = v ? [0.08, 0.42, 0.44] : [0.64, 0.13, 0.1];
      const cB: RGB = [0.86, 0.82, 0.7];
      const N = 7;
      const W = 1.95;
      const P: [number, number][] = [
        [-0.66, 2.1],
        [0.66, 1.96],
        [0.66, 2.0],
        [-0.66, 2.14],
      ];
      for (let i = 0; i < N; i++) {
        const m: Mat = { l: T.metal, rep: [1.2, 1.2], t: i % 2 ? cB : cA, p: 1 };
        const x0 = -W / 2 + (i * W) / N;
        b.prism(P, x0, x0 + W / N, [m, m, m, m], m);
        b.box(x0 + W / N / 2, 1.86, 0.665, W / N, 0.12, 0.012, { f: m, b: m });
      }
    },
  },

  diner: {
    n: 2,
    foot: () => ({ hw: 0.45, hd: 0.45, h: 0.78, round: 0.46 }),
    build(b, v, R) {
      const plastic = R.pick<RGB>([
        [0.72, 0.16, 0.12],
        [0.1, 0.46, 0.5],
        [0.85, 0.55, 0.12],
      ]);
      const top: Mat = { l: T.metal, rep: [0.8, 0.8], t: plastic, p: 1 };
      const chrome = metal([0.55, 0.57, 0.6], 0.6, 2);
      b.cyl([0, 0, 0], [0, 0.03, 0], 0.26, 0.26, 14, chrome, null, chrome);
      b.cyl([0, 0.03, 0], [0, 0.72, 0], 0.035, 0.035, 8, chrome, null, null);
      b.cyl([0, 0.72, 0], [0, 0.77, 0], 0.46, 0.45, 22, top, top, top);
      const white = metal([0.9, 0.88, 0.84], 0.6);
      for (let i = 0, n = R.int(1, 3); i < n; i++) {
        const a = R.range(0, Math.PI * 2);
        const r = R.range(0.08, 0.26);
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        b.cyl([x, 0.77, z], [x, 0.85, z], 0.06, 0.095, 12, white, white, null);
        b.cyl([x, 0.83, z], [x, 0.835, z], 0.085, 0.085, 12, null, null, flat(R.pick<RGB>([[0.55, 0.3, 0.1], [0.7, 0.55, 0.3], [0.3, 0.2, 0.12]])));
      }
      const ns = v ? 4 : 3;
      for (let i = 0; i < ns; i++) {
        const a = (i / ns) * Math.PI * 2 + R.range(-0.35, 0.35);
        const d = R.range(0.62, 0.82);
        const x = Math.cos(a) * d;
        const z = Math.sin(a) * d;
        b.cyl([x, 0, z], [x, 0.03, z], 0.15, 0.15, 12, chrome, null, chrome);
        b.cyl([x, 0.03, z], [x, 0.42, z], 0.025, 0.025, 6, chrome, null, null);
        b.cyl([x, 0.42, z], [x, 0.46, z], 0.17, 0.16, 14, top, top, top);
      }
    },
  },

  bench: {
    n: 2,
    foot: (v) => ({ hw: v ? 1.25 : 0.95, hd: 0.34, h: 0.55 }),
    build(b, v) {
      const W = v ? 2.5 : 1.9;
      const frame = metal([0.2, 0.22, 0.24], 0.85);
      const wood: Mat = { l: T.metal, rep: [1.4, 1.4], t: [0.56, 0.36, 0.2], p: 1 };
      for (const x of [-W / 2 + 0.18, W / 2 - 0.18]) {
        b.box(x, 0, 0, 0.07, 0.42, 0.62, sides(frame));
        b.box(x, 0.42, 0, 0.07, 0.46, 0.06, sides(frame));
      }
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++) b.box(0, 0.42, side * (0.09 + i * 0.1), W, 0.045, 0.085, sides(wood));
      for (const y of [0.56, 0.72]) b.box(0, y, 0, W - 0.1, 0.11, 0.05, sides(wood));
      b.box(0, 0.86, 0, W, 0.04, 0.09, sides(frame));
    },
  },

  luggage: {
    n: 1,
    clutter: true,
    foot: () => ({ hw: 0.5, hd: 0.42, h: 0.6 }),
    build(b, _v, R) {
      const pick = () => R.pick<RGB>([
        [0.58, 0.14, 0.12],
        [0.14, 0.2, 0.38],
        [0.58, 0.44, 0.26],
        [0.22, 0.38, 0.32],
        [0.62, 0.62, 0.6],
      ]);
      const trim = metal([0.12, 0.12, 0.13], 0.9);
      const c1 = metal(pick(), 0.9, 1.5);
      const yaw = R.range(-0.5, 0.5);
      b.box(-0.12, 0, 0.08, 0.72, 0.22, 0.48, sides(c1), yaw);
      b.box(-0.12, 0.22, 0.08, 0.3, 0.035, 0.05, sides(trim), yaw);
      const c2 = metal(pick(), 0.9, 1.5);
      b.box(0.3, 0, -0.22, 0.42, 0.62, 0.22, sides(c2), R.range(-0.4, 0.4));
      b.box(0.3, 0.62, -0.22, 0.04, 0.1, 0.04, sides(trim));
      if (R.chance(0.6)) b.ball([-0.28, 0.14, -0.26], 0.34, 0.15, 0.17, metal(pick(), 0.9, 1.5));
    },
  },

  cooler: {
    n: 1,
    wall: true,
    foot: () => ({ hw: 0.95, hd: 0.48, h: 1.9 }),
    build(b) {
      const body = metal([0.74, 0.76, 0.74], 0.7);
      const grille = metal([0.12, 0.13, 0.14], 0.9, 4);
      const band = metal([0.2, 0.5, 0.42], 0.8);
      const blade = metal([0.5, 0.53, 0.56], 0.7, 2);
      b.box(0, 0, 0, 1.9, 1.85, 0.95, sides(body));
      for (let i = 0; i < 6; i++) b.box(0, 0.22 + i * 0.13, 0.476, 1.6, 0.06, 0.012, { f: grille, t: grille });
      b.box(0, 1.52, 0.476, 1.9, 0.09, 0.014, { f: band, t: band });
      for (const x of [-0.48, 0.48]) {
        b.cyl([x, 1.85, 0], [x, 1.92, 0], 0.4, 0.4, 24, body, null, grille);
        b.cyl([x, 1.92, 0], [x, 1.95, 0], 0.08, 0.08, 10, body, null, body);
        for (let k = 0; k < 5; k++) {
          const a = (k * Math.PI * 2) / 5;
          b.box(x + Math.cos(a) * 0.2, 1.925, Math.sin(a) * 0.2, 0.3, 0.012, 0.1, sides(blade), a + 0.25);
        }
        b.box(x, 1.95, 0, 0.8, 0.016, 0.03, sides(body));
        b.box(x, 1.95, 0, 0.03, 0.016, 0.8, sides(body));
      }
    },
  },

  reel: {
    n: 2,
    foot: () => ({ hw: 0.62, hd: 0.62, h: 0.8, round: 0.63 }),
    build(b, v) {
      const wood: Mat = { l: T.metal, rep: [1.2, 1.2], t: [0.5, 0.34, 0.2], p: 1 };
      const cable: Mat = { l: T.metal, rep: [6, 6], t: v ? [0.75, 0.38, 0.08] : [0.2, 0.21, 0.22], p: 1 };
      const iron = metal([0.25, 0.26, 0.28], 0.85);
      b.cyl([0, 0, 0], [0, 0.06, 0], 0.62, 0.62, 22, wood, wood, wood);
      b.cyl([0, 0.06, 0], [0, 0.72, 0], 0.47, 0.47, 22, cable, null, null);
      b.cyl([0, 0.72, 0], [0, 0.78, 0], 0.62, 0.62, 22, wood, wood, wood);
      b.cyl([0, 0.78, 0], [0, 0.8, 0], 0.11, 0.11, 10, iron, null, iron);
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        b.cyl([Math.cos(a) * 0.36, 0.78, Math.sin(a) * 0.36], [Math.cos(a) * 0.36, 0.795, Math.sin(a) * 0.36], 0.03, 0.03, 6, iron, null, iron);
      }
      b.tube([[0.42, 0.66, 0.16], [0.6, 0.5, 0.3], [0.72, 0.1, 0.42], [0.92, 0.05, 0.7], [1.15, 0.05, 0.95]], 0.04, cable, 6);
    },
  },

  pump: {
    n: 1,
    foot: () => ({ hw: 0.88, hd: 0.45, h: 1.0 }),
    build(b) {
      const base = metal([0.3, 0.32, 0.33], 0.85);
      const motor = metal([0.16, 0.38, 0.52], 0.85);
      const casing = metal([0.22, 0.44, 0.34], 0.85);
      const flange = metal([0.3, 0.32, 0.33], 0.8);
      const red = metal([0.66, 0.12, 0.09], 0.9, 3);
      b.box(0, 0, 0, 1.75, 0.12, 0.82, sides(base));
      b.cyl([-0.78, 0.46, 0], [0.04, 0.46, 0], 0.3, 0.3, 18, motor, motor, motor);
      for (let i = 0; i < 5; i++) {
        const x = -0.66 + i * 0.15;
        b.cyl([x - 0.018, 0.46, 0], [x + 0.018, 0.46, 0], 0.33, 0.33, 18, motor, motor, motor);
      }
      b.box(-0.38, 0.12, 0, 0.6, 0.2, 0.42, sides(base));
      b.cyl([0.08, 0.46, 0], [0.44, 0.46, 0], 0.38, 0.38, 20, casing, casing, casing);
      b.cyl([0.26, 0.8, 0], [0.26, 1.12, 0], 0.12, 0.12, 12, pipeMat, null, null);
      b.cyl([0.26, 1.12, 0], [0.88, 1.12, 0], 0.12, 0.12, 12, pipeMat, pipeMat, pipeMat);
      b.cyl([0.44, 0.46, 0], [0.88, 0.46, 0], 0.12, 0.12, 12, pipeMat, null, pipeMat);
      for (const [a, c] of [
        [[0.26, 0.96, 0], [0.26, 1.02, 0]],
        [[0.6, 1.12, 0], [0.66, 1.12, 0]],
        [[0.62, 0.46, 0], [0.68, 0.46, 0]],
      ] as [V3, V3][])
        b.cyl(a, c, 0.17, 0.17, 14, flange, flange, flange);
      b.cyl([0.63, 1.24, 0], [0.63, 1.36, 0], 0.03, 0.03, 6, flange, null, null);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        b.box(0.63 + Math.cos(a) * 0.17, 1.36, Math.sin(a) * 0.17, 0.035, 0.03, 0.14, sides(red), a);
      }
      b.box(0.63, 1.36, 0, 0.34, 0.025, 0.03, sides(red));
      b.box(0.63, 1.36, 0, 0.03, 0.025, 0.34, sides(red));
    },
  },

  hose: {
    n: 1,
    clutter: true,
    foot: () => ({ hw: 0.55, hd: 0.55, h: 0.12 }),
    build(b, _v, R) {
      const m: Mat = { l: T.metal, rep: [3, 3], t: R.pick<RGB>([[0.78, 0.6, 0.1], [0.2, 0.5, 0.26], [0.66, 0.2, 0.12]]), p: 1 };
      const pts: V3[] = [];
      const turns = 2.6;
      for (let k = 0; k <= 64; k++) {
        const f = k / 64;
        const a = f * Math.PI * 2 * turns;
        const r = 0.2 + f * 0.2;
        pts.push([Math.cos(a) * r, 0.045 + f * 0.03, Math.sin(a) * r]);
      }
      const [ex, , ez] = pts[pts.length - 1];
      pts.push([ex + 0.25, 0.045, ez + 0.2], [ex + 0.55, 0.045, ez + 0.28]);
      b.tube(pts, 0.042, m, 6);
    },
  },

  gurney: {
    n: 2,
    foot: () => ({ hw: 1.0, hd: 0.38, h: 0.95 }),
    build(b, v) {
      const fr = metal([0.7, 0.72, 0.75], 0.6, 2);
      const pad: Mat = { l: T.metal, rep: [1, 1], t: [0.34, 0.5, 0.58], p: 1 };
      const sheet: Mat = { l: T.metal, rep: [0.8, 0.8], t: [0.86, 0.87, 0.84], p: 1 };
      const tyre = metal([0.06, 0.06, 0.07], 0.9, 3);
      for (const x of [-0.88, 0.88])
        for (const z of [-0.28, 0.28]) {
          b.box(x, 0.1, z, 0.04, 0.68, 0.04, sides(fr));
          b.cyl([x - 0.02, 0.06, z], [x + 0.02, 0.06, z], 0.06, 0.06, 8, tyre, tyre, tyre);
        }
      b.box(0, 0.78, 0, 1.95, 0.05, 0.7, sides(fr));
      b.box(0, 0.83, 0, 1.85, 0.09, 0.62, sides(pad));
      b.box(0.74, 0.92, 0, 0.32, 0.07, 0.5, sides(sheet));
      if (v) b.ball([-0.12, 0.92, 0], 0.78, 0.13, 0.25, sheet, 12, 6);
      else b.box(-0.68, 0.92, 0, 0.42, 0.06, 0.6, sides(sheet));
      for (const z of [-0.36, 0.36]) b.box(-0.2, 0.98, z, 1.1, 0.03, 0.03, sides(fr));
      b.cyl([0.96, 0.83, -0.32], [0.96, 1.95, -0.32], 0.015, 0.015, 6, fr, null, fr);
      b.box(0.96, 1.62, -0.32, 0.16, 0.24, 0.06, sides(flat([0.8, 0.86, 0.6], 0.25)));
    },
  },

  cryo: {
    n: 1,
    foot: () => ({ hw: 1.15, hd: 0.55, h: 1.1 }),
    light: () => ({ c: [0.3, 0.72, 0.85], r: 3.4, y: 1.3, fwd: 0 }),
    build(b) {
      const shell = metal([0.84, 0.85, 0.83], 0.65);
      const dark = metal([0.18, 0.2, 0.22], 0.85);
      const glass = flat([0.4, 0.82, 0.9], 0.6);
      const panel: Mat = { l: T.console, g: 0.12 };
      b.box(0, 0, 0, 2.0, 0.34, 0.8, sides(dark));
      for (const x of [-0.6, 0.6]) b.box(x, 0.34, 0, 0.18, 0.12, 0.7, sides(dark));
      b.cyl([-0.84, 0.76, 0], [0.84, 0.76, 0], 0.42, 0.42, 24, shell, null, null);
      b.cyl([0.84, 0.76, 0], [1.06, 0.76, 0], 0.42, 0.18, 24, shell, null, shell);
      b.cyl([-0.84, 0.76, 0], [-1.06, 0.76, 0], 0.42, 0.18, 24, shell, null, shell);
      for (const x of [-0.84, 0.84]) b.cyl([x - 0.03, 0.76, 0], [x + 0.03, 0.76, 0], 0.44, 0.44, 24, dark, dark, dark);
      b.box(-0.05, 1.12, 0, 1.3, 0.07, 0.34, { t: glass, f: dark, b: dark, l: dark, r: dark });
      b.box(1.0, 0.34, 0.42, 0.3, 0.5, 0.05, { f: panel, t: dark, l: dark, r: dark });
      for (const z of [-0.18, 0.18]) b.cyl([-1.0, 0.8, z], [-1.25, 0.8, z], 0.05, 0.05, 8, pipeMat, null, null);
    },
  },

  bollards: {
    n: 2,
    foot: (v) => ({ hw: v ? 1.3 : 0.9, hd: 0.2, h: 1.0 }),
    build(b, v) {
      const n = v ? 4 : 3;
      const yel = metal([0.86, 0.62, 0.1], 0.85);
      const blk = metal([0.08, 0.08, 0.09], 0.9);
      const chain: Mat = { l: T.metal, rep: [4, 4], t: [0.5, 0.5, 0.52], p: 1 };
      const xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * 0.8);
      for (const x of xs) {
        b.cyl([x, 0, 0], [x, 0.06, 0], 0.2, 0.2, 16, blk, null, blk);
        b.cyl([x, 0.06, 0], [x, 0.92, 0], 0.13, 0.13, 16, yel, null, null);
        for (const y of [0.3, 0.62]) b.cyl([x, y, 0], [x, y + 0.1, 0], 0.134, 0.134, 16, blk, null, null);
        b.cyl([x, 0.92, 0], [x, 0.99, 0], 0.13, 0.09, 16, yel, null, yel);
      }
      for (let i = 0; i < n - 1; i++) {
        const a = xs[i];
        const pts: V3[] = [];
        for (let k = 0; k <= 8; k++) {
          const f = k / 8;
          pts.push([a + 0.13 + f * 0.54, 0.82 - Math.sin(f * Math.PI) * 0.16, 0]);
        }
        b.tube(pts, 0.018, chain, 5);
      }
    },
  },

  canisters: {
    n: 2,
    wall: true,
    foot: (v) => ({ hw: v ? 1.05 : 0.65, hd: 0.3, h: 1.6 }),
    build(b, v, R) {
      const n = v ? 5 : 3;
      const W = n * 0.4 + 0.1;
      const frame = metal([0.3, 0.32, 0.34], 0.85);
      const brass = metal([0.62, 0.48, 0.22], 0.7, 2);
      const label = metal([0.86, 0.86, 0.82], 0.6);
      for (const x of [-W / 2, W / 2]) b.box(x, 0, -0.16, 0.05, 1.4, 0.05, sides(frame));
      for (const y of [0.55, 1.05]) b.box(0, y, -0.16, W, 0.06, 0.05, sides(frame));
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 0.4;
        const c = metal(R.pick<RGB>([[0.2, 0.4, 0.64], [0.24, 0.5, 0.3], [0.62, 0.14, 0.1], [0.72, 0.72, 0.7]]), 0.85);
        b.cyl([x, 0, 0.02], [x, 1.3, 0.02], 0.16, 0.16, 16, c, null, null);
        b.cyl([x, 1.3, 0.02], [x, 1.42, 0.02], 0.16, 0.08, 16, c, null, c);
        b.cyl([x, 1.42, 0.02], [x, 1.52, 0.02], 0.045, 0.045, 8, brass, null, brass);
        b.cyl([x, 0.82, 0.02], [x, 0.94, 0.02], 0.163, 0.163, 16, label, null, null);
      }
      b.box(0, 1.0, 0.19, W, 0.03, 0.02, sides(metal([0.5, 0.5, 0.52], 0.8, 4)));
    },
  },
};

export function propKit(key: string) {
  return KITS[key];
}

export function propFoot(key: string, v: number): Foot {
  return KITS[key].foot(v);
}

export function propLight(key: string, v: number): PropLight | null {
  return KITS[key].light?.(v) ?? null;
}

/** Kits drawn in the temple's painted style, with the key light baked into their tints. */
const TEMPLE_ART = new Set(['plinth', 'amphora', 'drum', 'barrier', 'tank']);

export function buildProps(plan: FloorPlan, top = Infinity): THREE.BufferGeometry {
  const b = new PropBuilder();
  b.biome = biomeFor(plan.depth, plan.seed);
  b.pal = PALETTES[b.biome];
  const ranges = new Int32Array(plan.props.length * 2);
  const explosive = new Uint8Array(plan.props.length);
  plan.props.forEach((p, i) => {
    const kit = KITS[p.key];
    if (!kit) return;
    const start = b.idx.length;
    b.explosive = false;
    const R = new Rng(hashSeed(plan.seed, plan.depth, i * 7919 + 17));
    b.at(p.x, p.z, p.rot ?? 0);
    b.uo = R.next();
    b.vo = R.next();
    b.shade = R.range(0.9, 1.06);
    b.D = new Rng(hashSeed(plan.seed, plan.depth, i * 7919 + 17, 0x7e3b1e));
    b.paint = TEMPLE_ART.has(p.key) ? 1 : 0;
    const cx = Math.floor(p.x / CELL);
    const cz = Math.floor(p.z / CELL);
    const ceil = Math.min(top, cx >= 0 && cz >= 0 && cx < plan.w && cz < plan.h ? plan.ceil[cz * plan.w + cx] : 3.2);
    kit.build(b, p.v ?? 0, R, ceil);
    ranges[i * 2] = start;
    ranges[i * 2 + 1] = b.idx.length - start;
    explosive[i] = b.explosive ? 1 : 0;
  });
  const g = b.build();
  g.userData.ranges = ranges;
  g.userData.explosive = explosive;
  return g;
}

export type PropStuff = 'wood' | 'metal' | 'glass' | 'soft' | 'heavy';
const STUFF: Record<string, PropStuff> = {
  amphora: 'glass',
  plinth: 'metal',
  crate: 'wood',
  boxes: 'wood',
  stool: 'wood',
  luggage: 'soft',
  diner: 'wood',
  foodcart: 'wood',
  bench: 'wood',
  drum: 'metal',
  locker: 'metal',
  cabinet: 'metal',
  barrier: 'metal',
  cart: 'metal',
  seat: 'metal',
  bollards: 'metal',
  canisters: 'metal',
  reel: 'wood',
  pump: 'metal',
  gurney: 'metal',
  cooler: 'metal',
  valve: 'metal',
  rack: 'heavy',
  vending: 'glass',
  ticket: 'glass',
  console: 'glass',
  cryo: 'glass',
  specimen: 'glass',
  tank: 'glass',
  electric: 'glass',
  plants: 'soft',
  bags: 'soft',
  cone: 'soft',
  cables: 'soft',
  hose: 'soft',
  candles: 'soft',
};
export function propStuff(key: string): PropStuff {
  return STUFF[key] ?? 'metal';
}
