// The five foes that ask for something other than strafe-and-shoot: kani (get behind it), mimic (check
// the urns), moray (don't cross the fence), tako (roll the line) and siren (chase it down).
// Everything a co-op client draws is read from replicated foe fields: t, fired, pose, pose2, beamA,
// tx/tz, phase, pattern, shield and the dormant flag. See docs/superpowers/plans/2026-12-12-foes2.md.
import { clamp, wrapAngle } from '../core/math';
import type { EnemyKind } from '../world/types';
import type { BulletSpec } from './bullets';
import { difficulty } from './difficulty';
import { tmp, type Foe, type FoeWorld } from './foes';
import { GRAB_MAX, RADIUS, type Player } from './player';

const KINDS = new Set<EnemyKind>(['kani', 'mimic', 'moray', 'tako', 'siren']);
export const isFoes2 = (k: EnemyKind) => KINDS.has(k);

const TAU = Math.PI * 2;
const tierOf = (depth: number) => (depth <= 3 ? 0 : depth <= 6 ? 1 : 2);

// ---- numbers shared with the draw code and the tests -------------------------------------------
export const KANI = {
  /** cleave: telegraph, then the cone lands */
  wind: 0.6,
  recover: 0.55,
  reach: 3,
  half: (55 * Math.PI) / 180,
  /** slam (every third attack): wind-up, ring growth, recovery */
  slamWind: 0.75,
  slamGrow: 0.5,
  slamRecover: 0.4,
  slamR: 4,
  /** turn rate cap in rad/s while walking and while winding up */
  turn: 1.45,
  turnWind: 1.0,
};
export const TAKO = { wind: 0.7, lock: 0.45, shoot: 0.15, retract: 0.3, reach: 8.5, width: 0.5, rescue: 0.3, tick: 0.3 };
export const MORAY = { sep: 5.5, minSep: 4, maxSep: 7, fence: 0.62, tick: 0.5, slow: 0.8 };
export const SIREN = { near: 9, far: 14, flee: 6, song: 7, wind: 0.8, every: 5, shield: 40 };
export const MIMIC = { wake: 3.5, wind: 0.3, lunge: 0.25, burst: 0.7, rounds: 8 };

// ---- pure rules (unit tested) -------------------------------------------------------------------

/** Damage factor on a kani for a hit travelling along (dx, dz): 40% from its front 120°, 130% from its back 120°. */
export function kaniArmour(face: number, dx: number, dz: number): number {
  const l = Math.hypot(dx, dz);
  if (l < 1e-6) return 1;
  const c = (Math.cos(face) * dx + Math.sin(face) * dz) / l;
  // A shot from the front travels against the way it faces.
  if (c < -0.5) return 0.4;
  if (c > 0.5) return 1.3;
  return 1;
}

/** Is (px, pz) inside the cone of `range` and half-angle `half` that points along `face` from (x, z)? */
export function inCone(x: number, z: number, face: number, px: number, pz: number, range: number, half: number): boolean {
  const dx = px - x;
  const dz = pz - z;
  const d = Math.hypot(dx, dz);
  if (d > range) return false;
  if (d < 0.35) return true;
  return Math.abs(wrapAngle(Math.atan2(dz, dx) - face)) <= half;
}

/** Distance from (px, pz) to the segment (ax, az)-(bx, bz). */
export function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const ex = bx - ax;
  const ez = bz - az;
  const l2 = ex * ex + ez * ez;
  const u = l2 > 1e-9 ? clamp(((px - ax) * ex + (pz - az) * ez) / l2, 0, 1) : 0;
  return Math.hypot(px - ax - ex * u, pz - az - ez * u);
}

/** Does a ring growing from r0 to r1 this frame sweep over something at distance d (with half-width band)? */
export const ringSweeps = (r0: number, r1: number, d: number, band = 0.45) => r0 <= d + band && r1 >= d - band;

/** Can a tako's tentacle take this diver? Not while rolling, not while held, not in the 3 s after a release. */
export const canGrab = (p: Pick<Player, 'alive' | 'ghostT' | 'grabT' | 'grabCd'>) => p.alive && p.ghostT <= 0 && p.grabT === 0 && p.grabCd <= 0;

/** Why a hold ends this frame, if it does: held too long, or the tako took enough damage (anyone's). */
export function grabEnds(grabT: number, dmgTaken: number, maxHp: number): 'time' | 'rescue' | null {
  if (grabT >= GRAB_MAX) return 'time';
  if (dmgTaken >= maxHp * TAKO.rescue) return 'rescue';
  return null;
}

/** The slam ring's radius at foe time t (0 before it lands). */
export const slamRadius = (t: number) => KANI.slamR * clamp((t - KANI.slamWind) / KANI.slamGrow, 0, 1);

/** How far the tentacle reaches at foe time t of a lash. */
export function lashLength(t: number): number {
  if (t < TAKO.wind) return 0;
  const out = (t - TAKO.wind) / TAKO.shoot;
  if (out <= 1) return TAKO.reach * out;
  return TAKO.reach * Math.max(0, 1 - (out - 1) * (TAKO.shoot / TAKO.retract));
}

// ---- helpers ------------------------------------------------------------------------------------

function turnCap(f: Foe, ax: number, az: number, dt: number, rate: number) {
  if (Math.abs(ax) + Math.abs(az) < 1e-5) return;
  const d = wrapAngle(Math.atan2(az, ax) - f.face);
  f.face += clamp(d, -rate * dt, rate * dt);
}

const hits = new WeakMap<Foe, Set<Player>>();
function struck(f: Foe) {
  let s = hits.get(f);
  if (!s) hits.set(f, (s = new Set()));
  return s;
}

const enraged = (f: Foe) => f.kind === 'moray' && f.phase === 2;
const cooldown = (f: Foe, k = 1) => {
  const [a, b] = f.def.cooldown;
  f.cd = (a + Math.random() * (b - a)) * k * (f.elite ? 0.75 : 1);
};
function done(f: Foe, k = 1) {
  f.setState('chase');
  f.pattern = '';
  cooldown(f, k);
}

/** Link each unpaired moray of a room to the nearest other unpaired one. */
export function pairMorays(foes: readonly Foe[], room: number) {
  const free = foes.filter((f) => f.kind === 'moray' && f.room === room && f.alive && !f.mate);
  while (free.length > 1) {
    const a = free.shift()!;
    let best = 0;
    let bd = Infinity;
    free.forEach((b, i) => {
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    const b = free.splice(best, 1)[0];
    a.mate = b;
    b.mate = a;
  }
}

/** The pair member that runs the fence (the other just follows): a stable pick both of them agree on. */
const leads = (f: Foe) => !!f.mate && (f.homeX < f.mate.homeX || (f.homeX === f.mate.homeX && f.homeZ <= f.mate.homeZ));
const fenceUp = (f: Foe) => !!f.mate && f.mate.alive && f.alive && f.awake && f.mate.awake && !f.mate.hidden;

// ---- hooks called from Foe ----------------------------------------------------------------------

/** A dormant mimic gives itself away: it bites first. */
export function wake2(f: Foe, w: FoeWorld) {
  f.dormant = false;
  f.setState('attack');
  f.pattern = 'bite';
  w.sfx('mimic_wake', f.x, f.z, 1);
  w.fx.sparks(f.x, 1.2, f.z, 0, 1, 0, 14, 4, 2, [1, 0.62, 0.3]);
  w.fx.flash(f.x, 1.1, f.z, 1.6, 0.55, 0.3, 4, 0.18);
}

/** Armour, bubbles and tako rescue damage. Returns what reaches hp. */
export function damage2(f: Foe, w: FoeWorld, dmg: number, kx: number, kz: number): number {
  if (f.kind === 'kani') {
    const k = kaniArmour(f.face, kx, kz);
    dmg *= k;
    if (k < 1) {
      const ca = Math.cos(f.face);
      const sa = Math.sin(f.face);
      w.fx.sparks(f.x + ca * f.radius, 0.8, f.z + sa * f.radius, ca, 0.4, sa, 5, 6, 1.2, [1.0, 0.85, 0.55]);
      w.sfx('hit_wall', f.x, f.z, 0.55);
    }
  }
  if (f.shield > 0) {
    const soak = Math.min(f.shield, dmg);
    f.shield -= soak;
    dmg -= soak;
    if (f.shield <= 0.01) {
      f.shield = 0;
      w.sfx('bubble_pop', f.x, f.z, 0.9);
      w.fx.sparks(f.x, f.cy + 0.2, f.z, 0, 1, 0, 14, 3.5, 2, [1.0, 0.85, 0.92]);
      w.fx.flash(f.x, f.cy, f.z, 1.2, 0.9, 1.0, 3, 0.12);
    } else f.flash = Math.max(f.flash, 0.25);
  }
  if (f.kind === 'tako' && f.pattern === 'hold') f.grabDmg += dmg;
  return dmg;
}

export function die2(f: Foe, w: FoeWorld) {
  if (f.kind === 'tako') for (const p of w.players) if (p.grabBy === f) letGo(p, w);
  if (f.kind === 'moray' && f.mate?.alive) {
    // The fence breaks and the survivor goes wild.
    f.mate.phase = 2;
    f.mate.cd = Math.min(f.mate.cd, 0.6);
    w.fx.flash(f.mate.x, f.mate.y, f.mate.z, 1.6, 1.4, 0.5, 4, 0.25);
    w.sfx('moray_fence', f.mate.x, f.mate.z, 0.8);
  }
  f.phase = f.kind === 'moray' ? 0 : f.phase;
  f.pattern = '';
}

function letGo(p: Player, w: FoeWorld) {
  p.release();
  p.grabBy = null;
  w.sfx('tako_lash', p.x, p.z, 0.5);
}

/** Every frame while awake, in every state: the moray fence. */
export function tick2(f: Foe, w: FoeWorld, dt: number) {
  if (f.kind !== 'moray') return;
  const up = fenceUp(f);
  if (f.phase !== 2) f.phase = up ? 1 : 0;
  if (!up) return;
  const m = f.mate!;
  f.tx = m.x;
  f.tz = m.z;
  if (!leads(f)) return;
  for (const p of w.players) {
    if (!p.alive || p.ghostT > 0) continue;
    p.zapT -= dt;
    if (p.zapT > 0) continue;
    if (segDist(p.x, p.z, f.x, f.z, m.x, m.z) > MORAY.fence) continue;
    p.zapT = MORAY.tick;
    p.slowT = MORAY.slow;
    w.hurtPlayer(6 + w.depth * 0.5, (f.x + m.x) / 2, (f.z + m.z) / 2, p);
    w.fx.arc(f.x, f.y, f.z, p.x, 1.0, p.z, 0.18);
    w.sfx('zap', p.x, p.z, 0.8);
  }
}

/** Movement and attack choice. Returns false to fall back to the stock hunt. */
export function hunt2(f: Foe, w: FoeWorld, dt: number, dx: number, dz: number, dist: number): boolean {
  const d = f.def;
  const sp = d.speed * (f.elite ? 1.1 : 1);
  switch (f.kind) {
    case 'kani': {
      if (f.goal(w, dist) && dist > 1.4) f.steer(w, dt, tmp.x, tmp.z, sp);
      else f.steer(w, dt, f.x, f.z, 0);
      if (f.sees || dist < 6) turnCap(f, dx, dz, dt, KANI.turn);
      if (f.cd <= 0 && f.sees && dist < d.range[1] + f.radius * 0.4) {
        f.phase++;
        f.setState('attack');
        f.pattern = f.phase % 3 === 0 ? 'slam' : 'cleave';
        struck(f).clear();
        f.vx *= 0.2;
        f.vz *= 0.2;
        w.sfx('kani_clack', f.x, f.z, 0.9);
      }
      return true;
    }
    case 'mimic': {
      // Hops: speed rises and falls with each hop.
      const hop = 0.35 + 0.65 * Math.abs(Math.sin(w.time * 5.5 + f.homeX));
      if (f.goal(w, dist) && dist > 1.0) f.steer(w, dt, tmp.x, tmp.z, sp * hop);
      else f.steer(w, dt, f.x, f.z, 0);
      if (f.cd <= 0 && f.sees && dist < d.range[1] + 0.6) {
        f.setState('attack');
        f.pattern = 'bite';
      }
      return true;
    }
    case 'tako': {
      const shown = w.inView(f.x, f.z);
      f.strafeT -= dt;
      if (f.strafeT <= 0) {
        f.strafeT = 1.3 + Math.random() * 1.5;
        if (Math.random() < 0.6) f.strafe = -f.strafe;
      }
      if (f.sees && dist >= 4 && dist <= 8) f.steer(w, dt, f.x + (-dz / dist) * f.strafe * 2, f.z + (dx / dist) * f.strafe * 2, sp * 0.55);
      else if (f.sees && dist < 4) f.steer(w, dt, f.x - dx, f.z - dz, sp * 0.8);
      else if (f.goal(w, dist)) f.steer(w, dt, tmp.x, tmp.z, sp);
      else f.steer(w, dt, f.x, f.z, 0);
      if (f.sees) f.turnTo(dx, dz, dt, 6);
      if (f.cd <= 0 && f.sees && shown && dist >= 3 && dist <= TAKO.reach - 0.3) {
        f.setState('attack');
        f.pattern = 'lash';
        f.beamA = Math.atan2(dz, dx);
        f.vx *= 0.2;
        f.vz *= 0.2;
      }
      return true;
    }
    case 'moray':
      return huntMoray(f, w, dt, dx, dz, dist, sp);
    case 'siren':
      return huntSiren(f, w, dt, dx, dz, dist, sp);
  }
  return false;
}

/** fence-line turns tried in order, radians from straight across the diver's way */
const FENCE_TURNS = [0, 0.5, -0.5, 1.0, -1.0, 1.57];

function huntMoray(f: Foe, w: FoeWorld, dt: number, dx: number, dz: number, dist: number, sp: number) {
  const shown = w.inView(f.x, f.z);
  const m = f.mate;
  if (fenceUp(f) && m) {
    // Lay the fence across the diver's path: the pair's middle goes a little ahead of them,
    // the pair's axis across the way they are heading.
    const p = w.player;
    let hx = p.vx;
    let hz = p.vz;
    let hl = Math.hypot(hx, hz);
    const cx = (f.x + m.x) / 2;
    const cz = (f.z + m.z) / 2;
    if (hl < 0.8) {
      hx = cx - p.x;
      hz = cz - p.z;
      hl = Math.hypot(hx, hz) || 1;
    }
    hx /= hl;
    hz /= hl;
    const ahead = hl < 0.8 ? 1.5 : 3;
    const side = leads(f) ? 1 : -1;
    const half = MORAY.sep / 2;
    const mx = p.x + hx * ahead;
    const mz = p.z + hz * ahead;
    // Both work this out from the same inputs, so they agree: the first fence line, turning away from
    // straight across, whose two ends are open floor (pillars and walls would squeeze them together).
    let ax = -hz;
    let az = hx;
    for (const turn of FENCE_TURNS) {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      const bx = -hz * c - hx * s;
      const bz = hx * c - hz * s;
      if (w.level.free(mx + bx * half, mz + bz * half, f.radius) && w.level.free(mx - bx * half, mz - bz * half, f.radius)) {
        ax = bx;
        az = bz;
        break;
      }
    }
    let tx = mx + ax * half * side;
    let tz = mz + az * half * side;
    // Keep the pair 4-7 m apart whatever the floor does to their targets.
    const sx = f.x - m.x;
    const sz = f.z - m.z;
    const sep = Math.hypot(sx, sz) || 1;
    if (sep < MORAY.minSep || sep > MORAY.maxSep) {
      const want = sep < MORAY.minSep ? MORAY.minSep + 0.5 : MORAY.maxSep - 0.5;
      tx = f.x + (sx / sep) * (want - sep);
      tz = f.z + (sz / sep) * (want - sep);
    }
    f.steer(w, dt, tx, tz, Math.hypot(tx - f.x, tz - f.z) > 0.5 ? sp * 0.6 : 0);
  } else {
    const k = enraged(f) ? 1.5 : 1;
    f.strafeT -= dt;
    if (f.strafeT <= 0) {
      f.strafeT = 1 + Math.random() * 1.2;
      if (Math.random() < 0.6) f.strafe = -f.strafe;
    }
    if (f.sees && dist >= 3.5 && dist <= 10) f.steer(w, dt, f.x + (-dz / dist) * f.strafe * 2, f.z + (dx / dist) * f.strafe * 2, sp * 0.8 * k);
    else if (f.sees && dist < 3.5) f.steer(w, dt, f.x - dx, f.z - dz, sp * k);
    else if (f.goal(w, dist)) f.steer(w, dt, tmp.x, tmp.z, sp * k);
    else f.steer(w, dt, f.x, f.z, 0);
  }
  if (f.cd <= 0 && f.sees && shown && dist < 12) {
    f.setState('attack');
    f.pattern = 'spit';
  }
  return true;
}

function huntSiren(f: Foe, w: FoeWorld, dt: number, dx: number, dz: number, dist: number, sp: number) {
  const shown = w.inView(f.x, f.z);
  if (dist < SIREN.flee) {
    if (f.flee(w)) f.steer(w, dt, tmp.x, tmp.z, sp * 1.15);
    else f.steer(w, dt, f.x - dx, f.z - dz, sp * 1.15);
  } else {
    // Stay behind the others: past their middle, on the far side from the diver, 9-14 m out.
    let cx = 0;
    let cz = 0;
    let n = 0;
    for (const o of w.foes) {
      if (o === f || !o.alive || !o.awake || o.dormant || o.kind === 'siren' || o.room !== f.room) continue;
      cx += o.x;
      cz += o.z;
      n++;
    }
    let tx = f.x;
    let tz = f.z;
    if (n) {
      cx /= n;
      cz /= n;
      const ax = cx - w.px;
      const az = cz - w.pz;
      const al = Math.hypot(ax, az) || 1;
      tx = cx + (ax / al) * 3;
      tz = cz + (az / al) * 3;
    }
    let ox = tx - w.px;
    let oz = tz - w.pz;
    const ol = Math.hypot(ox, oz) || 1;
    const want = clamp(ol, SIREN.near + 0.5, SIREN.far - 1);
    ox = w.px + (ox / ol) * want;
    oz = w.pz + (oz / ol) * want;
    const far = Math.hypot(ox - f.x, oz - f.z);
    if (!f.sees && dist > SIREN.far + 4 && f.goal(w, dist)) f.steer(w, dt, tmp.x, tmp.z, sp);
    else if (far > 0.8 && w.level.free(ox, oz, f.radius)) f.steer(w, dt, ox, oz, sp * 0.75);
    else f.steer(w, dt, f.x, f.z, 0);
  }
  if (f.sees) f.turnTo(dx, dz, dt, 5);
  if (f.blinkCd <= 0 && friendsNear(f, w) > 0) {
    f.setState('attack');
    f.pattern = 'song';
    f.blinkCd = SIREN.every;
    w.sfx('siren_song', f.x, f.z, 1);
    return true;
  }
  if (f.cd <= 0 && f.sees && shown && dist < SIREN.far + 3) {
    f.setState('attack');
    f.pattern = 'shot';
  }
  return true;
}

function friendsNear(f: Foe, w: FoeWorld) {
  let n = 0;
  for (const o of w.foes) if (singsTo(f, o)) n++;
  return n;
}

const singsTo = (f: Foe, o: Foe) =>
  o !== f && o.alive && o.awake && !o.hidden && o.kind !== 'siren' && o.kind !== 'matriarch' && Math.hypot(o.x - f.x, o.z - f.z) < SIREN.song;

export function attack2(f: Foe, w: FoeWorld, dt: number, dx: number, dz: number, dist: number) {
  const depth = w.depth;
  const tier = tierOf(depth);
  switch (f.kind) {
    case 'kani':
      return f.pattern === 'slam' ? kaniSlam(f, w, dt, dx, dz, depth) : kaniCleave(f, w, dt, dx, dz, depth);
    case 'mimic':
      return mimicBite(f, w, dt, dist, depth, tier);
    case 'tako':
      return f.pattern === 'hold' ? takoHold(f, w, dt, depth) : takoLash(f, w, dt, dx, dz);
    case 'moray':
      return morayStep(f, w, dt, dx, dz, dist, depth, tier);
    case 'siren':
      return f.pattern === 'song' ? sirenSong(f, w, dt) : sirenShot(f, w, dt, dx, dz, dist, depth, tier);
  }
}

function kaniCleave(f: Foe, w: FoeWorld, dt: number, dx: number, dz: number, depth: number) {
  f.steer(w, dt, f.x, f.z, 0);
  if (f.t < KANI.wind) turnCap(f, dx, dz, dt, KANI.turnWind);
  f.beamA = f.face;
  f.pose = clamp(f.t / KANI.wind, 0, 1);
  if (f.fired === 0 && f.t >= KANI.wind) {
    f.fired = 1;
    f.pose2 = 1;
    w.sfx('doll_slash', f.x, f.z, 1);
    const ca = Math.cos(f.face);
    const sa = Math.sin(f.face);
    w.fx.dust(f.x + ca * 1.8, f.z + sa * 1.8, 6, 0.35, 2.4, ca, sa);
    for (const p of w.players) {
      if (!p.alive || p.ghostT > 0) continue;
      if (inCone(f.x, f.z, f.face, p.x, p.z, KANI.reach + RADIUS, KANI.half)) w.hurtPlayer(14 + depth * 1.2, f.x, f.z, p);
    }
  }
  if (f.fired) f.pose = Math.max(0, 1 - (f.t - KANI.wind) / KANI.recover);
  if (f.t >= KANI.wind + KANI.recover) done(f);
}

function kaniSlam(f: Foe, w: FoeWorld, dt: number, dx: number, dz: number, depth: number) {
  f.steer(w, dt, f.x, f.z, 0);
  if (f.t < KANI.slamWind * 0.6) turnCap(f, dx, dz, dt, KANI.turnWind);
  f.beamA = f.face;
  const r1 = slamRadius(f.t);
  const r0 = slamRadius(f.t - dt);
  f.pose = clamp(f.t / KANI.slamWind, 0, 1);
  if (f.fired === 0 && f.t >= KANI.slamWind) {
    f.fired = 1;
    f.pose2 = 1;
    w.sfx('kani_slam', f.x, f.z, 1);
    w.fx.shake(0.012, 0.35);
    w.fx.dust(f.x, f.z, 14, 0.5, 4.5);
  }
  if (f.fired) {
    f.pose = Math.max(0, 1 - (f.t - KANI.slamWind) / 0.25);
    const hit = struck(f);
    for (const p of w.players) {
      if (!p.alive || hit.has(p) || p.ghostT > 0) continue;
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      if (r1 > r0 && ringSweeps(r0, r1, d)) {
        hit.add(p);
        w.hurtPlayer(10 + depth, f.x, f.z, p);
      }
    }
  }
  if (f.t >= KANI.slamWind + KANI.slamGrow + KANI.slamRecover) done(f);
}

function mimicBite(f: Foe, w: FoeWorld, dt: number, dist: number, depth: number, tier: number) {
  const lunge = f.t >= MIMIC.wind && f.t < MIMIC.wind + MIMIC.lunge;
  if (f.t < MIMIC.wind) f.turnTo(w.px - f.x, w.pz - f.z, dt, 10);
  if (lunge) f.steer(w, dt, w.px, w.pz, 9.5);
  else f.steer(w, dt, f.x, f.z, 0);
  f.pose = clamp(f.t / MIMIC.wind, 0, 1) * clamp((MIMIC.burst + 0.3 - f.t) / 0.3, 0, 1);
  if (f.fired === 0 && f.t >= MIMIC.wind) {
    f.fired = 1;
    w.sfx('doll_slash', f.x, f.z, 0.8);
  }
  if (f.fired === 1 && f.t >= MIMIC.wind + 0.05 && dist < 1.25 + f.radius) {
    f.fired = 2;
    f.pose2 = 1;
    w.hurtPlayer(10 + depth, f.x, f.z);
  }
  if (f.fired < 3 && f.t >= MIMIC.burst) {
    f.fired = 3;
    const n = MIMIC.rounds + tier * 2;
    const spec: BulletSpec = { speed: 6.5 + tier * 0.5, dmg: 3 + depth * 0.35, color: 2, r: 0.18 };
    for (let i = 0; i < n; i++) w.bullet(f.x, 0.9, f.z, f.face + (i / n) * TAU, spec);
    w.sfx('warden_shot', f.x, f.z, 0.7);
    w.fx.flash(f.x, 1.0, f.z, 1.6, 0.6, 0.3, 4, 0.08);
  }
  if (f.t >= MIMIC.burst + 0.4) done(f);
}

function takoLash(f: Foe, w: FoeWorld, dt: number, dx: number, dz: number) {
  f.steer(w, dt, f.x, f.z, 0);
  if (f.t < TAKO.lock) f.beamA = Math.atan2(dz, dx);
  f.turnTo(Math.cos(f.beamA), Math.sin(f.beamA), dt, 10);
  f.pose = clamp(f.t / TAKO.wind, 0, 1);
  const len = lashLength(f.t);
  const ca = Math.cos(f.beamA);
  const sa = Math.sin(f.beamA);
  f.tx = f.x + ca * len;
  f.tz = f.z + sa * len;
  if (f.fired === 0 && f.t >= TAKO.wind) {
    f.fired = 1;
    w.sfx('tako_lash', f.x, f.z, 0.9);
  }
  if (f.fired === 1 && f.t < TAKO.wind + TAKO.shoot + 0.02) {
    // Blocked by walls: the tentacle stops where the floor stops.
    let reach = len;
    for (let s = 0.4; s < len; s += 0.3) if (!w.level.free(f.x + ca * s, f.z + sa * s, 0.05)) { reach = s; break; }
    for (const p of w.players) {
      if (!canGrab(p)) continue;
      if (segDist(p.x, p.z, f.x, f.z, f.x + ca * reach, f.z + sa * reach) > TAKO.width + RADIUS * 0.5) continue;
      p.grabT = 1e-3;
      p.grabX = f.x;
      p.grabZ = f.z;
      p.grabBy = f;
      p.grabBroke = false;
      p.dashT = 0;
      f.grabDmg = 0;
      f.pattern = 'hold';
      f.t = 0;
      f.fired = 0;
      f.spinT = 0;
      f.tx = p.x;
      f.tz = p.z;
      w.sfx('tako_grab', p.x, p.z, 1);
      return;
    }
  }
  if (f.t >= TAKO.wind + TAKO.shoot + TAKO.retract) done(f);
}

function takoHold(f: Foe, w: FoeWorld, dt: number, depth: number) {
  f.steer(w, dt, f.x, f.z, 0);
  f.pose = 1;
  const p = w.players.find((q) => q.grabBy === f);
  if (!p || p.grabT === 0 || !p.alive) {
    if (p) p.grabBy = null;
    done(f, 0.8);
    return;
  }
  f.tx = p.x;
  f.tz = p.z;
  f.beamA = Math.atan2(p.z - f.z, p.x - f.x);
  f.turnTo(p.x - f.x, p.z - f.z, dt, 8);
  p.grabX = f.x;
  p.grabZ = f.z;
  f.spinT -= dt;
  if (f.spinT <= 0) {
    f.spinT += TAKO.tick;
    w.hurtPlayer(3 + depth * 0.3, f.x, f.z, p);
  }
  const why = grabEnds(p.grabT, f.grabDmg, f.maxHp);
  if (why) {
    letGo(p, w);
    if (why === 'rescue') {
      w.fx.flash(f.x, f.cy, f.z, 1.6, 0.6, 0.4, 4, 0.15);
      f.stunT = 0.6;
    }
    done(f, 1.1);
  }
}

function morayStep(f: Foe, w: FoeWorld, dt: number, dx: number, dz: number, dist: number, depth: number, tier: number) {
  f.steer(w, dt, f.x, f.z, 0);
  f.turnTo(dx, dz, dt, 9);
  f.pose = clamp(f.t / 0.35, 0, 1);
  if (f.fired === 0 && f.t >= 0.35) {
    f.fired = 1;
    const speed = 4.6 + tier * 0.4;
    const a = Math.atan2(w.pz - f.z, w.px - f.x);
    const spec: BulletSpec = { speed, dmg: 4 + depth * 0.4, color: 1, r: 0.2 };
    const mx = f.x + Math.cos(f.face) * 0.5;
    const mz = f.z + Math.sin(f.face) * 0.5;
    if (enraged(f)) for (const o of [-0.28, 0, 0.28]) w.bullet(mx, f.y, mz, a + o, spec);
    else w.bullet(mx, f.y, mz, a, spec);
    w.sfx('zap', f.x, f.z, 0.55);
    w.fx.flash(mx, f.y, mz, 1.4, 1.2, 0.4, 3, 0.08);
  }
  if (f.t >= 0.7) done(f, enraged(f) ? 0.55 : 1);
  void dist;
}

function sirenSong(f: Foe, w: FoeWorld, dt: number) {
  f.steer(w, dt, f.x, f.z, 0);
  f.pose = clamp(f.t / SIREN.wind, 0, 1);
  if (f.fired === 0 && f.t >= SIREN.wind) {
    f.fired = 1;
    const cap = SIREN.shield * difficulty(w.players.length).health;
    for (const o of w.foes) {
      if (!singsTo(f, o)) continue;
      if (o.shield <= 0) w.fx.flash(o.x, o.cy, o.z, 1.2, 0.85, 1.0, 3, 0.15);
      o.shield = Math.max(o.shield, cap);
    }
  }
  if (f.fired) f.pose = Math.max(0, 1 - (f.t - SIREN.wind) / 0.5);
  if (f.t >= SIREN.wind + 0.5) {
    f.setState('chase');
    f.pattern = '';
    f.cd = Math.max(f.cd, 0.8);
  }
}

function sirenShot(f: Foe, w: FoeWorld, dt: number, dx: number, dz: number, dist: number, depth: number, tier: number) {
  f.steer(w, dt, f.x, f.z, 0);
  f.turnTo(dx, dz, dt, 9);
  if (f.fired === 0 && f.t >= 0.3) {
    f.fired = 1;
    const speed = 6 + tier * 0.6;
    w.bullet(f.x, f.y, f.z, Math.atan2(dz, dx), { speed, dmg: 3 + depth * 0.3, color: 3, r: 0.17 });
    w.sfx('orb', f.x, f.z, 0.5);
  }
  if (f.t >= 0.6) done(f);
  void dist;
}
