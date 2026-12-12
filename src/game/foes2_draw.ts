// Floor telegraphs and effects for the foes2 kinds, drawn from replicated foe state only,
// so a co-op client sees exactly what the host does.
import type { Renderer } from '../render/renderer';
import { KANI, MORAY, SIREN, TAKO, lashLength, slamRadius } from './foes2';
import type { Foe } from './foes';
import type { Game } from './game';

const Y = 0.05;
const CORAL: [number, number, number] = [1.25, 0.22, 0.1];
const HOT: [number, number, number] = [1.7, 0.75, 0.45];
const VOLT: [number, number, number] = [1.6, 1.45, 0.55];
const PEARL: [number, number, number] = [1.0, 0.8, 0.95];
const PLUM: [number, number, number] = [0.62, 0.22, 0.48];
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

type Visible = (x: number, z: number, rad: number) => boolean;

function circle(r: Renderer, x: number, y: number, z: number, rad: number, px: number, c: [number, number, number], a: number, n = 28, dash = false, spin = 0) {
  const cam = r.camera.position;
  for (let i = 0; i < n; i++) {
    if (dash && i % 2) continue;
    const a0 = spin + (i / n) * Math.PI * 2;
    const a1 = spin + ((i + 1) / n) * Math.PI * 2;
    r.lines.add(cam, x + Math.cos(a0) * rad, y, z + Math.sin(a0) * rad, x + Math.cos(a1) * rad, y, z + Math.sin(a1) * rad, px, c[0], c[1], c[2], a);
  }
}

function arc(r: Renderer, x: number, z: number, face: number, half: number, rad: number, px: number, c: [number, number, number], a: number, n = 12) {
  const cam = r.camera.position;
  for (let i = 0; i < n; i++) {
    const a0 = face - half + (2 * half * i) / n;
    const a1 = face - half + (2 * half * (i + 1)) / n;
    r.lines.add(cam, x + Math.cos(a0) * rad, Y, z + Math.sin(a0) * rad, x + Math.cos(a1) * rad, Y, z + Math.sin(a1) * rad, px, c[0], c[1], c[2], a);
  }
}

function kani(r: Renderer, f: Foe) {
  const cam = r.camera.position;
  if (f.pattern === 'cleave') {
    const u = clamp01(f.t / KANI.wind);
    const R = KANI.reach;
    if (f.fired === 0) {
      const a = 0.35 + 0.6 * u;
      for (const s of [-1, 1]) {
        const ang = f.beamA + s * KANI.half;
        r.lines.add(cam, f.x, Y, f.z, f.x + Math.cos(ang) * R, Y, f.z + Math.sin(ang) * R, 3, CORAL[0], CORAL[1], CORAL[2], a);
      }
      arc(r, f.x, f.z, f.beamA, KANI.half, R, 3.2, CORAL, a);
      // the fill grows out to the rim as the claws rise
      arc(r, f.x, f.z, f.beamA, KANI.half, Math.max(0.3, R * u), 4.5, HOT, 0.3 + 0.6 * u);
      for (let i = 1; i < 6; i++) {
        const ang = f.beamA - KANI.half + (2 * KANI.half * i) / 6;
        r.lines.add(cam, f.x, Y, f.z, f.x + Math.cos(ang) * R * u, Y, f.z + Math.sin(ang) * R * u, 1.6, CORAL[0], CORAL[1], CORAL[2], 0.18 + 0.3 * u, 0.05);
      }
    } else if (f.t < KANI.wind + 0.16) {
      const k = 1 - (f.t - KANI.wind) / 0.16;
      for (let i = 0; i <= 8; i++) {
        const ang = f.beamA - KANI.half + (2 * KANI.half * i) / 8;
        r.lines.add(cam, f.x, Y, f.z, f.x + Math.cos(ang) * R, Y, f.z + Math.sin(ang) * R, 3, HOT[0], HOT[1], HOT[2], 0.9 * k, 0.4 * k);
      }
    }
  } else if (f.pattern === 'slam') {
    if (f.fired === 0) {
      const u = clamp01(f.t / KANI.slamWind);
      circle(r, f.x, Y, f.z, KANI.slamR, 2.6, CORAL, 0.35 + 0.6 * u, 36, true, f.t * 1.5);
      circle(r, f.x, Y, f.z, KANI.slamR * (1 - 0.85 * u) + 0.2, 2, HOT, 0.3 + 0.5 * u, 28);
    } else {
      const rad = slamRadius(f.t);
      const fade = 1 - clamp01((f.t - KANI.slamWind - KANI.slamGrow) / 0.3);
      if (rad > 0.1 && fade > 0) {
        circle(r, f.x, Y + 0.05, f.z, rad, 4.5, HOT, 0.95 * fade, 40);
        circle(r, f.x, Y, f.z, Math.max(0.1, rad - 0.35), 2, CORAL, 0.5 * fade, 40);
      }
    }
  }
}

function tako(r: Renderer, f: Foe, g: Game) {
  const cam = r.camera.position;
  const ca = Math.cos(f.beamA);
  const sa = Math.sin(f.beamA);
  if (f.pattern === 'lash' && f.t < TAKO.wind) {
    const locked = f.t >= TAKO.lock;
    let len = 0.5;
    while (len < TAKO.reach && g.level.free(f.x + ca * len, f.z + sa * len, 0.05)) len += 0.25;
    const a = locked ? 0.95 : 0.3 + 0.5 * (f.t / TAKO.lock);
    const px = locked ? 3 : 1.8;
    r.lines.add(cam, f.x, Y, f.z, f.x + ca * len, Y, f.z + sa * len, px, CORAL[0], CORAL[1], CORAL[2], a, a * 0.5);
    for (const s of [-1, 1]) {
      const ox = -sa * TAKO.width * s;
      const oz = ca * TAKO.width * s;
      r.lines.add(cam, f.x + ox, Y, f.z + oz, f.x + ca * len + ox, Y, f.z + sa * len + oz, 1.2, CORAL[0], CORAL[1], CORAL[2], a * 0.45, a * 0.15);
    }
    // a marker where the tentacle tip will land
    const tx = f.x + ca * len;
    const tz = f.z + sa * len;
    r.lines.add(cam, tx - 0.25, Y, tz - 0.25, tx + 0.25, Y, tz + 0.25, 2, CORAL[0], CORAL[1], CORAL[2], a);
    r.lines.add(cam, tx - 0.25, Y, tz + 0.25, tx + 0.25, Y, tz - 0.25, 2, CORAL[0], CORAL[1], CORAL[2], a);
  }
  const holding = f.pattern === 'hold';
  const out = f.pattern === 'lash' ? lashLength(f.t) : 0;
  if (!holding && out <= 0.05) return;
  const ex = holding ? f.tx : f.x + ca * out;
  const ez = holding ? f.tz : f.z + sa * out;
  const len = Math.hypot(ex - f.x, ez - f.z);
  if (len < 0.1) return;
  const n = Math.max(4, Math.ceil(len / 0.45));
  const nx = -(ez - f.z) / len;
  const nz = (ex - f.x) / len;
  let px0 = f.x + Math.cos(f.face) * 0.35;
  let pz0 = f.z + Math.sin(f.face) * 0.35;
  let py0 = 0.55;
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    const wv = Math.sin(u * 9 - g.time * (holding ? 14 : 6)) * 0.18 * Math.sin(u * Math.PI);
    const x = f.x + (ex - f.x) * u + nx * wv;
    const z = f.z + (ez - f.z) * u + nz * wv;
    const y = 0.55 + (holding ? 0.4 : 0.1) * u;
    const w = 6 - 3.5 * u;
    r.lines.add(cam, px0, py0, pz0, x, y, z, w, PLUM[0], PLUM[1], PLUM[2], 1, 1, w - 3.5 / n);
    px0 = x;
    pz0 = z;
    py0 = y;
  }
  r.lines.add(cam, f.x, 0.6, f.z, ex, holding ? 0.95 : 0.65, ez, 1.3, 1.0, 0.55, 0.7, 0.55);
}

function fence(r: Renderer, f: Foe, t: number) {
  const cam = r.camera.position;
  const y = f.y + 0.05;
  const len = Math.hypot(f.tx - f.x, f.tz - f.z);
  if (len < 0.2) return;
  const nx = -(f.tz - f.z) / len;
  const nz = (f.tx - f.x) / len;
  r.lines.add(cam, f.x, y, f.z, f.tx, y, f.tz, 9, VOLT[0] * 0.5, VOLT[1] * 0.5, VOLT[2] * 0.4, 0.22);
  const tick = Math.floor(t * 20);
  for (let k = 0; k < 3; k++) {
    const n = Math.max(4, Math.ceil(len / 0.55));
    let x0 = f.x;
    let z0 = f.z;
    let y0 = y;
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const j = i === n ? 0 : (hash(tick * 7.1 + i * 3.7 + k * 19.3 + f.x) - 0.5) * 0.5;
      const jy = i === n ? 0 : (hash(tick * 5.3 + i * 1.9 + k * 7.7 + f.z) - 0.5) * 0.4;
      const x = f.x + (f.tx - f.x) * u + nx * j;
      const z = f.z + (f.tz - f.z) * u + nz * j;
      const yy = y + jy;
      r.lines.add(cam, x0, y0, z0, x, yy, z, k === 0 ? 2.6 : 1.4, VOLT[0], VOLT[1], VOLT[2], k === 0 ? 0.95 : 0.6);
      x0 = x;
      z0 = z;
      y0 = yy;
    }
  }
  // the fence's footprint on the floor, so it reads from straight above too
  r.lines.add(cam, f.x, Y, f.z, f.tx, Y, f.tz, 2.2, VOLT[0] * 0.8, VOLT[1] * 0.7, VOLT[2] * 0.3, 0.45);
  void MORAY;
}

function siren(r: Renderer, f: Foe) {
  if (f.pattern !== 'song') return;
  if (f.fired === 0) {
    const u = clamp01(f.t / SIREN.wind);
    circle(r, f.x, Y, f.z, SIREN.song, 2, PEARL, 0.25 + 0.35 * u, 40, true, -f.t);
    circle(r, f.x, Y, f.z, Math.max(0.2, SIREN.song * u), 3, CORAL, 0.4 + 0.5 * u, 40);
  } else {
    const k = 1 - clamp01((f.t - SIREN.wind) / 0.4);
    if (k > 0) circle(r, f.x, Y + 0.05, f.z, SIREN.song, 4, PEARL, 0.9 * k, 44);
  }
}

function bubble(r: Renderer, f: Foe, t: number) {
  const rad = f.radius * 1.35 + 0.25;
  const y = f.cy;
  const a = 0.45 + 0.2 * Math.sin(t * 6 + f.x);
  circle(r, f.x, y, f.z, rad, 2.2, PEARL, a, 24, false, t * 0.6);
  circle(r, f.x, y + f.def.half * 0.65, f.z, rad * 0.72, 1.6, PEARL, a * 0.7, 18, false, -t * 0.8);
  circle(r, f.x, Math.max(0.08, y - f.def.half * 0.65), f.z, rad * 0.72, 1.6, PEARL, a * 0.5, 18, false, t);
}

function glint(r: Renderer, f: Foe, t: number) {
  // Now and then a coral eye catches the light under the lid: a fair warning, if you look.
  const ph = (t * 0.35 + f.x * 0.17 + f.z * 0.11) % 1;
  if (ph > 0.12) return;
  const k = Math.sin((ph / 0.12) * Math.PI);
  const cam = r.camera.position;
  const x = f.x + Math.cos(f.face) * 0.22;
  const z = f.z + Math.sin(f.face) * 0.22;
  const y = 1.32;
  r.lines.add(cam, x - 0.14, y, z, x + 0.14, y, z, 1.4, 1.6, 0.4, 0.3, 0.9 * k);
  r.lines.add(cam, x, y - 0.12, z, x, y + 0.12, z, 1.4, 1.6, 0.4, 0.3, 0.9 * k);
}

export function drawFoes2(r: Renderer, g: Game, visible: Visible) {
  const t = g.time;
  for (const f of g.foes) {
    if (!f.alive || !visible(f.x, f.z, 8)) continue;
    if (f.shield > 0 && !f.hidden) bubble(r, f, t);
    if (f.dormant) {
      glint(r, f, t);
      continue;
    }
    if (f.kind === 'moray' && f.phase === 1 && (f.x < f.tx || (f.x === f.tx && f.z < f.tz))) fence(r, f, t);
    if (f.state !== 'attack') continue;
    if (f.kind === 'kani') kani(r, f);
    else if (f.kind === 'tako') tako(r, f, g);
    else if (f.kind === 'siren') siren(r, f);
  }
}
