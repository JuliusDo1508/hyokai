// Foe arts: one extra, telegraphed move for six common foes of the drowned city. Each unlocks on a floor
// (B1 → B6) or for elites/champions, replaces that cycle's normal attack (so the old attacks stay), and is
// rationed: a per-foe gap of several seconds, at most ROOM_CAP arts at once in a room, WORLD_CAP overall, and
// none within STAGGER s of another in the same room (a skitter pack pounce is the one deliberate pairing).
//
// Host only. A guest sees an art through what already crosses the wire: warn circles, bullets (lobbed ones
// draw their own landing ring), foe position/face, pose/pose2/spin/t/fired and sounds. No new fields.
// A stun, death or heavy hit during the wind-up cancels the art; nothing is scheduled with w.later.
import { clamp, wrapAngle } from '../core/math';
import type { EnemyKind } from '../world/types';
import type { BulletSpec } from './bullets';
import type { Foe, FoeWorld } from './foes';
import type { Player } from './player';

export type ArtId = 'bloom' | 'riptide' | 'pounce' | 'phalanx' | 'labyrinth' | 'cordon';

const TAU = Math.PI * 2;
const tierOf = (depth: number) => (depth <= 3 ? 0 : depth <= 6 ? 1 : 2);

export const ART_OF: Partial<Record<EnemyKind, ArtId>> = {
  medusa: 'bloom',
  manta: 'riptide',
  skitter: 'pounce',
  warden: 'phalanx',
  spindle: 'labyrinth',
  mortar: 'cordon',
};

/** first floor the art appears on (elites and champions get it from B4), and seconds between one foe's arts */
export const ART_RULES: Record<ArtId, { from: number; gap: [number, number] }> = {
  bloom: { from: 1, gap: [6.5, 9] },
  riptide: { from: 2, gap: [6.5, 9] },
  pounce: { from: 3, gap: [4.5, 6.5] },
  phalanx: { from: 4, gap: [7, 10] },
  labyrinth: { from: 5, gap: [6.5, 9] },
  cordon: { from: 6, gap: [8, 11] },
};
export const ELITE_FROM = 4;
export const ROOM_CAP = 2;
export const WORLD_CAP = 3;
export const STAGGER = 0.5;
/** warn-circle arts stand down when the shared warn list (cap 90) is this full, so no hit goes unmarked */
export const WARN_ROOM = 70;
/** a single hit of this share of max hp during a wind-up cancels the art */
export const FLINCH = 0.15;

/** Medusa "sting bloom" (B1): lobs pods onto your spot; each lands (ring shown in flight) and blooms slow orbs. */
export const BLOOM = { wind: 0.6, flight: 1.15, lob: 2.6, side: 2.8, dur: 1.25, near: 2.2, landR: 1.5 };
/** Manta "riptide pass" (B2): marks a lane through you with strike circles, then swoops down it. */
export const RIPTIDE = { wind: [0.9, 0.8, 0.7], speed: 13, width: 0.8, over: 3, maxLen: 13, step: 1.5, warnR: 0.75, near: 2.5, far: 10.5, recover: 0.4 };
/** Skitter "harpy pounce" (B3): marks your spot, then leaps onto it; a second skitter flanks a beat later. */
export const POUNCE = { wind: 0.55, partner: 0.3, leap: 0.38, recover: 0.45, r: 1.15, near: 3.6, far: 7.5, flank: 2.4 };
/** Warden "phalanx wall" (B4): a slow wall of bolts with one gap set off to your side (two walls from B7). */
export const PHALANX = { wind: 0.7, again: 0.45, n: 11, width: 9, speed: 6, shift: [1.6, 2.4] as [number, number], recover: 0.45, near: 3 };
/**
 * Spindle "labyrinth" (B5): concentric orb rings, each missing `gap` slots (a 90° hole) that turns `turn` rad per
 * ring. The holes of consecutive rings overlap by ~55°, so a diver who steps into the turn walks through all of them.
 */
export const LABYRINTH = { wind: 0.65, every: 0.6, n: 20, gap: 4, speed: 3.4, turn: 0.5, recover: 0.5 };
/** Mortar "siege cordon" (B6): five shells ring your spot with one open slot; the centre shell follows. */
export const CORDON = { wind: 0.55, slots: 6, r: 2.8, flight: 1.3, center: 0.6, recover: 0.6, near: 4, landR: 1.5 };

// ---- pure rules (unit tested) -------------------------------------------------------------------

export const artUnlocked = (id: ArtId, depth: number, elite: boolean) =>
  depth >= ART_RULES[id].from || (elite && depth >= ELITE_FROM);

/** Which two consecutive slots of an n-bolt wall `width` wide to leave out so the gap centres nearest `lateral`. */
export function wallGap(n: number, width: number, lateral: number): [number, number] {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < n - 1; i++) {
    const mid = -width / 2 + (width * (i + 0.5)) / (n - 1);
    const d = Math.abs(mid - lateral);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return [best, best + 1];
}

/** Bearing of the gap in labyrinth ring k: the first faces the diver, each next one turns `turn` along `side`. */
export const labyrinthGap = (k: number, bearing: number, side: number) => bearing + k * LABYRINTH.turn * side;

/** Is the slot at angle `a` one of those left out of the ring whose gap is centred at `gap`? (slots sit half a step off the centre) */
export function inLabyrinthGap(a: number, gap: number): boolean {
  const half = (LABYRINTH.gap / LABYRINTH.n) * Math.PI;
  return Math.abs(wrapAngle(a - gap)) < half - 1e-6;
}

/** Half-width of the open hole between the orbs either side of a labyrinth gap. */
export const labyrinthHole = () => ((LABYRINTH.gap + 1) / LABYRINTH.n) * Math.PI;

/** Landing points of the cordon: `slots` evenly round (cx, cz), without slot `open`. */
export function cordonPoints(cx: number, cz: number, open: number, turn = 0): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < CORDON.slots; i++) {
    if (i === open) continue;
    const a = turn + (i / CORDON.slots) * TAU;
    out.push([cx + Math.cos(a) * CORDON.r, cz + Math.sin(a) * CORDON.r]);
  }
  return out;
}

/** Distance from (px, pz) to the segment (ax, az)-(bx, bz). */
export function laneDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const ex = bx - ax;
  const ez = bz - az;
  const l2 = ex * ex + ez * ez;
  const u = l2 > 1e-9 ? clamp(((px - ax) * ex + (pz - az) * ez) / l2, 0, 1) : 0;
  return Math.hypot(px - ax - ex * u, pz - az - ez * u);
}

// ---- per-foe memory (host only) -----------------------------------------------------------------

interface Mem {
  id: ArtId | '';
  /** world time the next art may start */
  next: number;
  started: number;
  ringsDue: number;
  wind: number;
  side: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** time a phase ended (riptide dash end) */
  mark: number;
  hit: Set<Player>;
}
const mems = new WeakMap<Foe, Mem>();

function memOf(f: Foe, w: FoeWorld, id: ArtId): Mem {
  let m = mems.get(f);
  if (!m) {
    // This clock starts on first sight, not at the first spent attack.
    // In the shallows the diver gets to see the ordinary ring first.
    const elite = f.elite || f.champion;
    const delay = w.depth === 1 ? 2.8 + Math.random()*1.2 : elite ? 0 :
      w.depth <= 3 ? 1.24 + Math.random()*1.55 : .86 + Math.random()*1.68;
    m = { id: '', next: w.time + delay, started: -99, ringsDue: 0, wind: 0, side: 1, ax: 0, az: 0, bx: 0, bz: 0, mark: 0, hit: new Set() };
    mems.set(f, m);
  }
  return m;
}

export function sightArt(f: Foe, w: FoeWorld) {
  const id=ART_OF[f.kind];
  if (!id || f.courier || mems.has(f) || !artUnlocked(id,w.depth,f.elite || f.champion)) return;
  memOf(f,w,id);
}

export const artOf = (f: Foe): ArtId | '' => mems.get(f)?.id ?? '';

/** Read-only view of a foe's art for tests and debugging. */
export function artInfo(f: Foe) {
  const m = mems.get(f);
  return m ? { id: m.id, side: m.side, wind: m.wind, next: m.next, ax: m.ax, az: m.az } : null;
}

/** Called by Foe.setState: any state change ends the art (finish, stun, hit, death). */
export function clearArt(f: Foe) {
  const m = mems.get(f);
  if (m) m.id = '';
}

/** While a manta swoops down its lane it passes through the diver; the push-off would knock it off the line. */
export const artDash = (f: Foe) => {
  const m = mems.get(f);
  return !!m && m.id === 'riptide' && f.fired === 1;
};

/** A heavy hit during the wind-up (before anything is launched) cancels the art. */
export function artFlinch(f: Foe, dmg: number): boolean {
  const m = mems.get(f);
  return !!m && m.id !== '' && f.state === 'attack' && f.fired === 0 && dmg >= f.maxHp * FLINCH;
}

const busy = (o: Foe) => o.alive && o.state === 'attack' && artOf(o) !== '';
const warnRoom = (w: FoeWorld) => (w.warns?.length ?? 0) < WARN_ROOM;

/** Room and world caps, the stagger, and the pack partner a pounce may join. */
function admit(f: Foe, w: FoeWorld, id: ArtId): { ok: boolean; partner: Foe | null } {
  let room = 0;
  let all = 0;
  let partner: Foe | null = null;
  let recent = false;
  for (const o of w.foes) {
    if (o === f || !busy(o)) continue;
    all++;
    if (o.room !== f.room) continue;
    room++;
    const m = mems.get(o)!;
    if (w.time - m.started < STAGGER) {
      if (id === 'pounce' && m.id === 'pounce' && o.fired === 0 && m.side === 0) partner = o;
      else recent = true;
    }
  }
  const ok = all < WORLD_CAP && room < ROOM_CAP && !recent;
  return { ok, partner };
}

/** Can a skitter that is too far for its bite pounce now? (cheap; checked by its hunt every frame) */
export function pounceReady(f: Foe, w: FoeWorld, dist: number): boolean {
  if (f.kind !== 'skitter' || dist < POUNCE.near || dist > POUNCE.far) return false;
  if (!artUnlocked('pounce', w.depth, f.elite || f.champion)) return false;
  return w.time >= memOf(f, w, 'pounce').next;
}

/**
 * Called right after a foe enters 'attack'. Picks this cycle's art (or none, keeping the normal attack) and
 * lays its telegraph. `force` skips the floor, gap and cap checks (tests), not the geometry.
 */
export function startArt(f: Foe, w: FoeWorld, dist: number, force?: ArtId): boolean {
  const id = force ?? ART_OF[f.kind];
  if (!id || f.courier) return false;
  const m = memOf(f, w, id);
  const gate = admit(f, w, id);
  if (!force) {
    // Teach the ordinary ring between volleys. A slow first-floor jelly
    // can otherwise finish the cooldown during a single regular attack.
    if (id === 'bloom' && m.ringsDue > 0) {
      m.ringsDue--;
      return false;
    }
    if (!artUnlocked(id, w.depth, f.elite || f.champion) || w.time < m.next) return false;
    if (!gate.ok) return false;
    if ((id === 'riptide' || id === 'pounce') && !warnRoom(w)) return false;
  }
  const partner = gate.partner;
  m.hit.clear();
  m.mark = 0;
  m.side = Math.random() < 0.5 ? 1 : -1;
  if (!begin(f, w, id, m, dist, partner)) {
    // Blocked lane or no room: try again shortly rather than every frame.
    m.next = Math.max(m.next, w.time + 0.6);
    return false;
  }
  m.id = id;
  m.started = w.time;
  if (id === 'bloom') m.ringsDue = w.depth === 1 ? 2 : 1;
  const [a, b] = ART_RULES[id].gap;
  m.next = w.time + (a + Math.random() * (b - a)) * (f.elite || f.champion ? 0.75 : 1);
  return true;
}

/** Walk from (x, z) along angle a; how far is clear for a body of radius r (up to len)? */
function clearRun(w: FoeWorld, x: number, z: number, a: number, len: number, r: number): number {
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  let s = 0;
  while (s < len) {
    const n = Math.min(len, s + 0.35);
    if (!w.level.free(x + ca * n, z + sa * n, r)) break;
    s = n;
  }
  return s;
}

function begin(f: Foe, w: FoeWorld, id: ArtId, m: Mem, dist: number, partner: Foe | null): boolean {
  const tier = tierOf(w.depth);
  const toP = Math.atan2(w.pz - f.z, w.px - f.x);
  switch (id) {
    case 'bloom':
      if (dist < BLOOM.near) return false;
      w.sfx('orb', f.x, f.z, 0.5);
      return true;
    case 'riptide': {
      if (dist < RIPTIDE.near * w.reach || dist > RIPTIDE.far) return false;
      const want = Math.min(dist + RIPTIDE.over, RIPTIDE.maxLen);
      const len = clearRun(w, f.x, f.z, toP, want, f.radius * 0.9);
      if (len < dist + 0.5) return false;
      m.wind = RIPTIDE.wind[tier];
      f.beamA = toP;
      f.face = toP;
      m.ax = f.x;
      m.az = f.z;
      m.bx = f.x + Math.cos(toP) * len;
      m.bz = f.z + Math.sin(toP) * len;
      f.tx = m.bx;
      f.tz = m.bz;
      for (let s = 1.2; s <= len + 0.01; s += RIPTIDE.step) w.warn(f.x + Math.cos(toP) * s, f.z + Math.sin(toP) * s, RIPTIDE.warnR, m.wind, 'strike');
      w.sfx('ram_rev', f.x, f.z, 0.6);
      return true;
    }
    case 'pounce': {
      let tx = w.px;
      let tz = w.pz;
      m.wind = POUNCE.wind;
      m.side = 0;
      if (partner) {
        // The pack partner lands a beat later, beside the first circle: the diver's way out is any other side.
        const side = Math.random() < 0.5 ? 1 : -1;
        tx += -Math.sin(toP) * POUNCE.flank * side;
        tz += Math.cos(toP) * POUNCE.flank * side;
        m.wind += POUNCE.partner;
        m.side = side;
      }
      const a = Math.atan2(tz - f.z, tx - f.x);
      const d = Math.hypot(tx - f.x, tz - f.z);
      if (clearRun(w, f.x, f.z, a, d, f.radius * 0.9) < d - 0.05) return false;
      f.tx = tx;
      f.tz = tz;
      m.ax = f.x;
      m.az = f.z;
      w.warn(tx, tz, POUNCE.r, m.wind + POUNCE.leap, 'fire');
      w.sfx('skitter_chitter', f.x, f.z, 0.8);
      return true;
    }
    case 'phalanx':
      if (dist < PHALANX.near * w.reach) return false;
      m.wind = PHALANX.wind;
      w.sfx('warden_alert', f.x, f.z, 0.6);
      return true;
    case 'labyrinth':
      m.ax = toP;
      w.sfx('spindle_spin', f.x, f.z, 0.9);
      return true;
    case 'cordon':
      if (dist < CORDON.near * w.reach) return false;
      w.sfx('ox_shot', f.x, f.z, 0.35);
      return true;
  }
}

function finish(f: Foe) {
  f.setState('chase');
  const [a, b] = f.def.cooldown;
  // a touch longer than the normal cooldown: an art is the bigger move, not an extra one
  f.cd = (a + Math.random() * (b - a)) * 1.1 * (f.elite ? 0.75 : 1);
}

/** Hit every diver within r of (x, z) once per art (rolling divers are spared by hurtPlayer). */
function hurtNear(f: Foe, w: FoeWorld, m: Mem, x: number, z: number, r: number, dmg: number) {
  for (const p of w.players) {
    if (!p.alive || m.hit.has(p) || Math.hypot(p.x - x, p.z - z) > r) continue;
    if (p.ghostT > 0) continue;
    m.hit.add(p);
    w.hurtPlayer(dmg, f.x, f.z, p);
  }
}

function lob(w: FoeWorld, ox: number, oy: number, oz: number, tx: number, tz: number, flight: number, height: number, spec: Omit<BulletSpec, 'speed' | 'lob' | 'life'>) {
  const d = Math.max(0.3, Math.hypot(tx - ox, tz - oz));
  w.bullet(ox, oy, oz, Math.atan2(tz - oz, tx - ox), { ...spec, speed: d / flight, lob: height, life: flight + 1 });
}

/** One tick of the foe's current art. Returns false if it has none (the normal attack runs). */
export function artTick(f: Foe, w: FoeWorld, dt: number): boolean {
  const m = mems.get(f);
  if (!m || m.id === '') return false;
  const depth = w.depth;
  const tier = tierOf(depth);
  switch (m.id) {
    case 'bloom': {
      f.steer(w, dt, f.x, f.z, 0);
      f.pose = Math.min(1, f.t / 0.55) * Math.max(0, 1 - (f.t - BLOOM.wind - 0.05) * 3);
      if (f.fired === 0 && f.t >= BLOOM.wind) {
        f.fired = 1;
        const toP = Math.atan2(w.pz - f.z, w.px - f.x);
        const px = -Math.sin(toP);
        const pz = Math.cos(toP);
        const spots: [number, number][] = [[w.px, w.pz]];
        if (tier >= 1) spots.push([w.px + px * BLOOM.side * m.side, w.pz + pz * BLOOM.side * m.side]);
        if (tier >= 2) spots.push([w.px - px * BLOOM.side * m.side, w.pz - pz * BLOOM.side * m.side]);
        for (const [tx, tz] of spots)
          lob(w, f.x, f.y, f.z, tx, tz, BLOOM.flight, BLOOM.lob, {
            dmg: 5 + depth * 0.5,
            color: 3,
            kind: 'orb',
            r: 0.28,
            burst: { at: BLOOM.flight, n: 5 + tier, speed: 3, r: 0.16, dmg: 3 + depth * 0.3 },
          });
        w.sfx('orb', f.x, f.z, 0.75);
        w.fx.flash(f.x, f.y, f.z, 1, 0.17, 0.55, 4, 0.14);
      }
      if (f.t >= BLOOM.dur) finish(f);
      return true;
    }
    case 'riptide': {
      const ca = Math.cos(f.beamA);
      const sa = Math.sin(f.beamA);
      f.face = f.beamA;
      if (f.t < m.wind) {
        f.steer(w, dt, f.x, f.z, 0);
        f.pose = 0.3 * Math.sin(f.t * 26);
        return true;
      }
      if (f.fired === 0) {
        f.fired = 1;
        w.sfx('skitter_leap', f.x, f.z, 0.9);
      }
      if (f.fired === 1) {
        const sp = RIPTIDE.speed * (f.elite ? 1.08 : 1);
        const left = (m.bx - f.x) * ca + (m.bz - f.z) * sa;
        const step = Math.min(sp * dt, Math.max(0, left));
        const ox = f.x;
        const oz = f.z;
        if (step > 0) f.moveBy(w, ca * step, sa * step);
        const moved = (f.x - ox) * ca + (f.z - oz) * sa;
        f.vx = ca * sp;
        f.vz = sa * sp;
        f.pose = f.strafe * 0.9;
        for (const p of w.players) {
          if (!p.alive || p.ghostT > 0 || m.hit.has(p)) continue;
          if (laneDist(p.x, p.z, ox, oz, f.x, f.z) > RIPTIDE.width) continue;
          m.hit.add(p);
          w.hurtPlayer(7 + depth * 0.6, ox - ca, oz - sa, p);
        }
        if (left <= 0.05 || (step > 0.01 && moved < step * 0.45) || f.t > m.wind + RIPTIDE.maxLen / sp + 0.3) {
          f.fired = 2;
          m.mark = f.t;
          f.vx *= 0.3;
          f.vz *= 0.3;
        }
        return true;
      }
      f.steer(w, dt, f.x, f.z, 0);
      f.pose *= Math.pow(0.02, dt);
      if (f.t >= m.mark + RIPTIDE.recover) finish(f);
      return true;
    }
    case 'pounce': {
      const lead = m.wind + POUNCE.leap;
      if (f.t < m.wind) {
        f.steer(w, dt, f.x, f.z, 0);
        f.turnTo(f.tx - f.x, f.tz - f.z, dt, 10);
        return true;
      }
      if (f.fired === 0) {
        f.fired = 1;
        w.sfx('skitter_leap', f.x, f.z, 0.9);
      }
      if (f.fired === 1) {
        const u = clamp((f.t - m.wind) / POUNCE.leap, 0, 1);
        const gx = m.ax + (f.tx - m.ax) * u;
        const gz = m.az + (f.tz - m.az) * u;
        f.vx = (f.tx - m.ax) / POUNCE.leap;
        f.vz = (f.tz - m.az) / POUNCE.leap;
        f.moveBy(w, gx - f.x, gz - f.z);
        if (f.t >= lead) {
          f.fired = 2;
          f.vx = f.vz = 0;
          hurtNear(f, w, m, f.tx, f.tz, POUNCE.r, 7 + depth * 0.6);
          w.fx.dust(f.x, f.z, 4, 0.35, 1.8);
          w.sfx('skitter_leap', f.x, f.z, 0.5);
        }
        return true;
      }
      f.steer(w, dt, f.x, f.z, 0);
      if (f.t >= lead + POUNCE.recover) finish(f);
      return true;
    }
    case 'phalanx': {
      f.steer(w, dt, f.x, f.z, 0);
      const times = tier >= 2 || f.elite || f.champion ? [PHALANX.wind, PHALANX.wind + PHALANX.again] : [PHALANX.wind];
      while (f.fired < times.length && f.t >= times[f.fired]) {
        const k = f.fired++;
        const [mx, mz] = f.muzzle(w, f.radius, 0);
        const base = Math.atan2(w.pz - mz, w.px - mx);
        const [s0, s1] = PHALANX.shift;
        const px = -Math.sin(base);
        const pz = Math.cos(base);
        // The gap goes where the diver can actually stand: open floor with a clear step from where they are.
        const shift = s0 + Math.random() * (s1 - s0);
        const want = m.side * (k === 0 ? 1 : -1);
        // A blocked corridor needs the safe lane straight down the middle.
        let lateral = 0;
        for (const side of [want, -want]) {
          const l = shift * side;
          if (w.level.free(w.px + px * l, w.pz + pz * l, 0.5) && clearRun(w, w.px, w.pz, Math.atan2(pz * side, px * side), shift, 0.35) >= shift - 0.05) {
            lateral = l;
            break;
          }
        }
        const gap = wallGap(PHALANX.n, PHALANX.width, lateral);
        const spec: BulletSpec = { speed: PHALANX.speed, dmg: 4 + depth * 0.4, color: 0, kind: 'bolt', r: 0.15 };
        for (let i = 0; i < PHALANX.n; i++) {
          if (i === gap[0] || i === gap[1]) continue;
          const o = -PHALANX.width / 2 + (PHALANX.width * i) / (PHALANX.n - 1);
          w.bullet(mx + px * o, 1.45 * f.scale, mz + pz * o, base, spec);
        }
        w.sfx('breaker', f.x, f.z, 0.65);
        w.fx.flash(f.x, 1.5, f.z, 1.4, 0.35, 0.2, 5, 0.08);
      }
      if (f.t >= times[times.length - 1] + PHALANX.recover) finish(f);
      return true;
    }
    case 'labyrinth': {
      f.steer(w, dt, f.x, f.z, 0);
      const rings = tier >= 2 ? 4 : 3;
      f.spin += dt * (f.t < LABYRINTH.wind ? 4 : 1.2) * m.side;
      while (f.fired < rings && f.t >= LABYRINTH.wind + f.fired * LABYRINTH.every) {
        const k = f.fired++;
        const gap = labyrinthGap(k, m.ax, m.side);
        const spec: BulletSpec = { speed: LABYRINTH.speed, dmg: 4 + depth * 0.35, color: 3, r: 0.19 };
        const off = gap + Math.PI / LABYRINTH.n;
        for (let i = 0; i < LABYRINTH.n; i++) {
          const a = off + (i / LABYRINTH.n) * TAU;
          if (inLabyrinthGap(a, gap)) continue;
          w.bullet(f.x + Math.cos(a) * 0.5, f.y, f.z + Math.sin(a) * 0.5, a, spec);
        }
        w.sfx('orb', f.x, f.z, 0.6);
      }
      if (f.t >= LABYRINTH.wind + (rings - 1) * LABYRINTH.every + LABYRINTH.recover) finish(f);
      return true;
    }
    case 'cordon': {
      f.steer(w, dt, f.x, f.z, 0);
      const dur = CORDON.wind + CORDON.center + CORDON.recover;
      f.pose2 = clamp(f.t / 0.4, 0, 1) * clamp((dur - f.t) / 0.35, 0, 1);
      f.pose = Math.max(0, f.pose - dt * 3);
      const fire = (tx: number, tz: number, centre: boolean) => {
        const [ox, oz] = f.muzzle(w, 0.38 * f.scale, 0);
        lob(w, ox, 2.66 * f.scale, oz, tx, tz, CORDON.flight, 3.4, {
          dmg: 8 + depth * 0.7,
          color: 2,
          kind: 'slug',
          r: 0.3,
          burst: { at: CORDON.flight, offset: m.bx + Math.PI / (6 + tier), n: centre ? 6 + tier : 0, speed: 3.6, r: 0.17, dmg: 4 + depth * 0.35 },
        });
        f.pose = 1;
      };
      if (f.fired === 0 && f.t >= CORDON.wind) {
        f.fired = 1;
        m.ax = w.px;
        m.az = w.pz;
        // The open slot: a random one that is floor, so the way out is real.
        let turn = Math.random() * TAU;
        const open: number[] = [];
        for (let i = 0; i < CORDON.slots; i++) {
          const a = turn + (i / CORDON.slots) * TAU;
          const out = CORDON.r + CORDON.landR + 0.3;
          if (clearRun(w, m.ax, m.az, a, out, 0.35) >= out - 0.05) open.push(i);
        }
        if (!open.length) {
          // Try finer bearings in a tight passage. Never seal the diver in.
          const out = CORDON.r + CORDON.landR + .3;
          for (let i=1; i<CORDON.slots*4; i++) {
            if (i%4===0) continue;
            const a = turn + i*TAU/(CORDON.slots*4);
            if (clearRun(w,m.ax,m.az,a,out,.35)<out-.05) continue;
            turn = a;
            open.push(0);
            break;
          }
        }
        if (!open.length) { finish(f); return true; }
        const gap = open[Math.floor(Math.random() * open.length)];
        // Keep a gap in the follow-up burst on the same bearing as the exit.
        m.bx = turn + (gap / CORDON.slots) * TAU;
        for (const [tx, tz] of cordonPoints(m.ax, m.az, gap, turn)) fire(tx, tz, false);
        w.sfx('ox_shot', f.x, f.z, 0.8);
        w.fx.flash(f.x, 2.6, f.z, 1.6, 0.8, 0.3, 4, 0.08);
      }
      if (f.fired === 1 && f.t >= CORDON.wind + CORDON.center) {
        f.fired = 2;
        fire(m.ax, m.az, true);
        w.sfx('ox_shot', f.x, f.z, 0.7);
      }
      if (f.t >= dur) finish(f);
      return true;
    }
  }
}
