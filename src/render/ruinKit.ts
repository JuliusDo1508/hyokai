import * as THREE from 'three';

// Geometry kit and shader for the sculpted ruins (see ruins.ts). Each prop is merged once per floor
// into one template BufferGeometry whose vertices carry their own colour (palette, carving cavities,
// contact shade) and surface kind, so a whole column capital or coral tree costs one instance.

export type Rgb = [number, number, number];
export type ColFn = (p: THREE.Vector3, n: THREE.Vector3) => Rgb;

/** Surface kinds the ruin shader knows (aInfo.x). */
export const MAT = { stone: 0, marble: 1, gold: 2, bronze: 3, flora: 4, crystal: 5, glow: 6, coral: 7 } as const;
/** Vertex motions (aInfo.y). aInfo.z is a per-part parameter: flexibility, phase or flame base. */
export const MO = { none: 0, sway: 1, fish: 2, shimmer: 3, flame: 4, bob: 5, rise: 6, drift: 7 } as const;

const tmpC = new THREE.Color();
export const rgb = (hex: number, k = 1): Rgb => {
  tmpC.set(hex);
  return [tmpC.r * k, tmpC.g * k, tmpC.b * k];
};
export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mulRgb = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Deterministic 0..1 hash of a position. */
export function hash3(x: number, y: number, z: number) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}

export interface Part {
  c: Rgb | ColFn;
  m?: number;
  mo?: number;
  k?: number;
  /** how much the geometry's `cav` attribute (0..1 carving depth) darkens it */
  cav?: number;
}

const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nm = new THREE.Matrix3();

/** Collects parts into one template geometry. */
export class Kit {
  private P: number[] = [];
  private N: number[] = [];
  private C: number[] = [];
  private X: number[] = [];
  private I: number[] = [];
  /** ground: darken toward y = 0, where the template meets the rock (contact shade). */
  constructor(private ground = true) {}

  add(geo: THREE.BufferGeometry, mx: THREE.Matrix4 | null, o: Part): this {
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const pos = geo.getAttribute('position');
    const nor = geo.getAttribute('normal');
    const cav = geo.getAttribute('cav');
    const base = this.P.length / 3;
    if (mx) _nm.getNormalMatrix(mx);
    for (let i = 0; i < pos.count; i++) {
      _p.fromBufferAttribute(pos, i);
      _n.fromBufferAttribute(nor, i);
      if (mx) {
        _p.applyMatrix4(mx);
        _n.applyMatrix3(_nm).normalize();
      }
      this.P.push(_p.x, _p.y, _p.z);
      this.N.push(_n.x, _n.y, _n.z);
      const c = typeof o.c === 'function' ? o.c(_p, _n) : o.c;
      let s = 1;
      if (cav) s *= 1 - (o.cav ?? 0.5) * cav.getX(i);
      // Undersides sit in their own shadow.
      if (_n.y < 0) s *= 1 + 0.4 * _n.y;
      this.C.push(c[0] * s, c[1] * s, c[2] * s);
      this.X.push(o.m ?? 0, o.mo ?? 0, o.k ?? 0);
    }
    const idx = geo.getIndex();
    if (idx) for (let i = 0; i < idx.count; i++) this.I.push(base + idx.getX(i));
    else for (let i = 0; i < pos.count; i++) this.I.push(base + i);
    return this;
  }

  get verts() {
    return this.P.length / 3;
  }

  build(): THREE.BufferGeometry {
    const n = this.P.length / 3;
    const col = new Float32Array(this.C);
    for (let i = 0; i < n; i++) {
      const x = this.P[i * 3],
        y = this.P[i * 3 + 1],
        z = this.P[i * 3 + 2];
      // Painterly mottling, then contact shade where the piece meets the rock.
      let s = 0.93 + 0.14 * hash3(x * 7.1, y * 7.1, z * 7.1);
      if (this.ground) s *= 0.42 + 0.58 * smooth(0, 0.5, y);
      col[i * 3] *= s;
      col[i * 3 + 1] *= s;
      col[i * 3 + 2] *= s;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.X, 3));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// ---------------------------------------------------------------- transforms

const Y = new THREE.Vector3(0, 1, 0);
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
export function mtx(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(rx, ry, rz, 'YXZ');
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e).clone(), new THREE.Vector3(sx, sy, sz));
}
export type V3 = THREE.Vector3;
export const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Maps a unit-height, origin-centred Y geometry onto the segment a..b. */
export function span(a: V3, b: V3, sx = 1, sz = sx) {
  const d = b.clone().sub(a);
  const len = Math.max(1e-4, d.length());
  const q = new THREE.Quaternion().setFromUnitVectors(Y, d.divideScalar(len));
  return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(sx, len, sz));
}

// ---------------------------------------------------------------- shapes

const memo = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = memo.get(key);
  if (!g) memo.set(key, (g = make()));
  return g;
}
export const box = (w: number, h: number, d: number) => cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
/** Open tapered cylinder of height 1, centred: use with span(). */
export const cyl = (rt: number, rb: number, segs: number, open = true) =>
  cached(`c${rt},${rb},${segs},${open}`, () => new THREE.CylinderGeometry(rt, rb, 1, segs, 1, open));
export const ball = (detail = 0) => cached(`i${detail}`, () => new THREE.IcosahedronGeometry(1, detail));
export const octa = () => cached('o', () => new THREE.OctahedronGeometry(1));
export const torus = (r: number, t: number, rs: number, ts: number, arc = Math.PI * 2) =>
  cached(`t${r},${t},${rs},${ts},${arc}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc));
export const cone = (r: number, h: number, segs: number) => cached(`k${r},${h},${segs}`, () => new THREE.ConeGeometry(r, h, segs, 1, true));

/** Flat-shaded copy: crisp facets for chipped stone and crystal. */
export function facet(g: THREE.BufferGeometry) {
  const f = g.index ? g.toNonIndexed() : g.clone();
  f.deleteAttribute('normal');
  f.computeVertexNormals();
  return f;
}

/** Lathe around Y from a [radius, y] profile, faces turned away from the axis. */
export function lathe(pr: [number, number][], segs: number) {
  const g = new THREE.LatheGeometry(
    pr.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-3), y)),
    segs,
  );
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  let best = -1,
    bi = 0;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    if (r > best) (best = r), (bi = i);
  }
  if (nor.getX(bi) * pos.getX(bi) + nor.getZ(bi) * pos.getZ(bi) < 0) flip(g);
  return g;
}
function flip(g: THREE.BufferGeometry) {
  const idx = g.getIndex();
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, a);
    }
  }
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
}

/**
 * Fluted drum on Y from 0 to h: `flutes` concave channels with sharp arrises, slight entasis. The
 * `cav` attribute (1 deep in a channel) lets the template darken the grooves.
 */
export function fluted(rb: number, rt: number, h: number, flutes: number, rings: number, depth = 0.08, entasis = 0.02) {
  const seg = flutes * 4;
  const pos: number[] = [],
    cav: number[] = [],
    idx: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const v = j / rings;
    const R = rb + (rt - rb) * v + entasis * Math.sin(Math.PI * v * 0.85);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const g = Math.sin(Math.PI * ((i % 4) / 4));
      const r = R * (1 - depth * g);
      pos.push(Math.cos(a) * r, v * h, Math.sin(a) * r);
      cav.push(g);
    }
  }
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i,
        b = a + seg + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('cav', new THREE.Float32BufferAttribute(cav, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A parametric sheet f(u, v), both sides when `two`. */
export function sheet(nu: number, nv: number, f: (u: number, v: number) => [number, number, number], two = true) {
  const pos: number[] = [],
    idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i,
        b = a + nu + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (!two) return g;
  const n = pos.length / 3;
  const nor = Array.from(g.getAttribute('normal').array as Float32Array);
  const back: number[] = [];
  for (let i = 0; i < idx.length; i += 3) back.push(idx[i] + n, idx[i + 2] + n, idx[i + 1] + n);
  const d = new THREE.BufferGeometry();
  d.setAttribute('position', new THREE.Float32BufferAttribute([...pos, ...pos], 3));
  d.setAttribute('normal', new THREE.Float32BufferAttribute([...nor, ...nor.map((x) => -x)], 3));
  d.setIndex([...idx, ...back]);
  return d;
}

/** A chipped stone: a jittered dodecahedron, flat shaded. */
export function chip(seed: number) {
  const g = new THREE.DodecahedronGeometry(1, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const k = 0.72 + 0.5 * hash3(Math.round(x * 50) + seed, Math.round(y * 50), Math.round(z * 50));
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return facet(g);
}

/** A small tube along a list of points. */
export function tube(pts: V3[], r: number, segs: number, radial = 3) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, r, radial, false);
}

// ---------------------------------------------------------------- shader

export const RUIN_VERT = /* glsl */ `
attribute vec3 aCol;
attribute vec3 aInfo;
uniform float uTime;
varying vec3 vCol;
varying vec3 vN;
varying vec3 vW;
varying vec2 vM;
void main() {
  mat4 im = instanceMatrix;
  vec3 org = im[3].xyz;
  vec3 s2 = vec3(dot(im[0].xyz, im[0].xyz), dot(im[1].xyz, im[1].xyz), dot(im[2].xyz, im[2].xyz));
  vec3 N = normalize(mat3(im) * (normal / s2));
  vec4 p = im * vec4(position, 1.);
  float mo = aInfo.y;
  float k = aInfo.z;
  vec3 col = aCol * instanceColor;
  float h = max(0., p.y - org.y);
  float wave = sin(uTime * 1.7 + p.z * 1.5 + p.x * .73 + k * 6.283);
  if (mo == 1.) {
    // sway: k is how supple the part is; the bend grows with height above the anchor
    p.x += (wave * .09 + .035) * h * k;
    p.z += sin(uTime * 1.13 + p.x * .9 + k * 3.) * .05 * h * k;
  } else if (mo == 2.) {
    // a fish school circles its anchor and turns to follow its path
    float ph = uTime * .58 + org.z;
    vec3 l = p.xyz - org;
    l.z += sin(uTime * 7. + l.x * 5. + k * 6.283) * .035;
    vec2 vel = vec2(2.4 * cos(ph), -.74 * sin(ph));
    float a = atan(vel.y, vel.x);
    float c = cos(a), s = sin(a);
    l.xz = vec2(c * l.x - s * l.z, s * l.x + c * l.z);
    p.xyz = org + l + vec3(2.4 * sin(ph), 0., .74 * cos(ph));
  } else if (mo == 4.) {
    // flame: k is the local height where the flame starts
    float fl = sin(uTime * 10. + p.x * 4. + p.z + k * 9.);
    float tip = clamp((position.y - k) / .7, 0., 1.);
    p.x += tip * .1 * fl;
    p.y += tip * (.2 * fl + .1 * wave);
    col = col * (1.5 + .5 * fl) + vec3(.64, .06, 0.) * (1. - tip);
  } else if (mo == 5.) {
    p.y += sin(uTime * 1.2 + org.z * 3. + k * 6.283) * .2;
  } else if (mo == 6.) {
    // rising bubbles and embers: k is the phase; they fade out near the top
    float f = fract(uTime * .2 + k);
    p.y += f * 2.2;
    p.x += sin(f * 9. + k * 20.) * .12;
    col *= 1. - f * f;
  } else if (mo == 7.) {
    // drifting motes (fireflies)
    p.xyz += vec3(sin(uTime * .7 + k * 11.) * .35, sin(uTime * 1.3 + k * 6.3) * .22, cos(uTime * .9 + k * 5.) * .3);
    col *= .55 + .45 * sin(uTime * 2.6 + k * 17.);
  }
  vCol = col;
  vN = N;
  vW = p.xyz;
  vM = aInfo.xy;
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

export const RUIN_FRAG = /* glsl */ `
uniform float uTime;
uniform float uDim;
uniform float uFrost;
uniform float uRealm;
varying vec3 vCol;
varying vec3 vN;
varying vec3 vW;
varying vec2 vM;
float n3(vec3 p) {
  return sin(p.x * 1.7 + sin(p.z * 2.3 + p.y * 1.1) * 1.9) * sin(p.z * 1.3 + sin(p.x * 2.9 - p.y * .7) * 1.6);
}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = vec3(-.4, .84, .36);
  float m = floor(vM.x + .5);
  vec3 c = vCol;
  float ndl = dot(N, L);
  float dif = clamp(ndl * .6 + .4, 0., 1.);
  float fr = pow(1. - clamp(dot(N, V), 0., 1.), 3.);
  float sp = pow(clamp(dot(N, normalize(L + V)), 0., 1.), 24.);
  vec3 add = vec3(0.);
  float shaded = 1.;
  if (m < 1.5) {
    // stone and marble: grain, veins, rain streaks down the vertical faces
    c *= .92 + .1 * n3(vW * 7.3) + .05 * n3(vW * 19.);
    float v = abs(n3(vW * vec3(1.3, .9, 1.3) + 3.) + .45 * n3(vW * 3.7 + 1.));
    float vein = 1. - smoothstep(.012, m > .5 ? .09 : .05, v);
    c *= 1. - vein * (m > .5 ? .34 : .2);
    float side = 1. - abs(N.y);
    c *= 1. - .2 * side * smoothstep(.55, 1., sin(vW.x * 5.3 + vW.z * 4.1 + n3(vW * .8) * 2.5));
    if (uRealm == 1.) add += vec3(1., .3, .05) * vein * (m < .5 ? .85 : .2) * (.6 + .4 * sin(uTime * 1.6 + vW.x * .8 + vW.z));
  } else if (m < 2.5) {
    // gilding: rubbed through to dark bronze in patches, bright specular and edge sheen
    c = mix(c, c * vec3(.5, .45, .36), smoothstep(.25, .95, n3(vW * 5.1 + 7.)) * .65);
    add += c * (sp * 1.5 + fr * .5);
  } else if (m < 3.5) {
    // bronze: verdigris collects on the upward faces and in patches
    float pat = smoothstep(-.3, .7, n3(vW * 2.6) + N.y * .5);
    c = mix(c, vec3(.05, .2, .16), pat * .7);
    add += c * sp * .8 * (1. - pat);
  } else if (m < 4.5 || m > 6.5) {
    // leaves and coral: soft wrap light and a little sheen at the rim
    dif = clamp(ndl * .45 + .55, 0., 1.);
    add += c * fr * .4;
  } else if (m < 5.5) {
    // crystal: keeps its own glow so the cold pools read
    shaded = 0.;
    c = c * (.45 + .45 * dif) + c * fr * 1.1 + vec3(.55, .85, 1.) * sp * .7;
    c += vCol * .22 * (.5 + .5 * sin(uTime * 1.7 + vW.x * 1.5 + vW.z * .7 + vW.y * 2.));
  } else {
    shaded = 0.;
  }
  vec3 col = c;
  if (shaded > .5) {
    col = c * (.3 + .2 * N.y + .55 * dif) + add;
    vec3 rimCol = uRealm == 1. ? vec3(.8, .3, .1) : uRealm == 2. ? vec3(.45, .32, .8) : vec3(.2, .5, .6);
    col += rimCol * fr * .22;
    if (uFrost > 0. && m < 4.5) {
      float f = smoothstep(.35, .85, N.y + .3 * n3(vW * 5.));
      col = mix(col, vec3(.6, .76, .85) * (.55 + .45 * dif), f * .72 * uFrost);
    }
    // Dungeon mood: sink into the dark, more so low down.
    col *= uDim * mix(.55, 1., smoothstep(.6, 3.6, vW.y));
  }
  gl_FragColor = vec4(col, 1.);
}`;

export function ruinMaterial(time: THREE.IUniform, dim: THREE.IUniform, realm: number, frozen: boolean) {
  return new THREE.ShaderMaterial({
    vertexShader: RUIN_VERT,
    fragmentShader: RUIN_FRAG,
    uniforms: { uTime: time, uDim: dim, uFrost: { value: frozen ? 1 : 0 }, uRealm: { value: realm } },
  });
}
