import { clamp, wrapAngle } from '../core/math';
import { difficulty } from './difficulty';
import { FOES, type FoeDef } from '../data/defs';
import type { Level } from '../world/level';
import { CELL, type EnemyKind, type Room } from '../world/types';
import { LANE, type BulletSpec } from './bullets';
import type { Fx } from './fx';
import type { FlowField } from './nav';
import { attack2, die2, damage2, hunt2, isFoes2, tick2, wake2 } from './foes2';
import { artDash, artFlinch, artTick, clearArt, pounceReady, sightArt, startArt } from './foeArts';
import type { Player } from './player';

export type FoeState = 'spawn' | 'idle' | 'chase' | 'attack' | 'hit' | 'dead' | 'blink' | 'dig';

export interface FoeWorld {
  level: Level;
  flow: FlowField;
  fx: Fx;
  foes: Foe[];
  depth: number;
  time: number;
  px: number;
  pz: number;
  pvx: number;
  pvz: number;
  pGhost: boolean;
  reach: number;
  fireRate: number;
  inView(x: number, z: number): boolean;
  bullet(x: number, y: number, z: number, a: number, spec: BulletSpec): void;
  hurtPlayer(dmg: number, fromX: number, fromZ: number, p?: Player): void;
  sfx(name: string, x: number, z: number, vol?: number): void;
  spawnFoe(kind: EnemyKind, x: number, z: number, room: number, mother?: Foe): Foe | null;
  detonate(f: Foe): void;
  crash(x: number, z: number, a: number): void;
  burst(x: number, z: number, dmg: number): void;
  sweepDamage(x: number, z: number, a: number, len: number, dmg: number): void;
  bossBeam(on: boolean, x: number, y: number, z: number, angle: number, len: number, warn: boolean): void;
  later(t: number, fn: () => void): void;
  warn(x: number, z: number, r: number, life: number, kind: 'strike' | 'fire'): void;
  strike(x: number, z: number, dmg: number): void;
  erupt(x: number, z: number, dmg: number): void;
  slam(x: number, z: number, r: number, dmg: number): void;
  /** the shared warn circles (read only): foe arts stand down when it is nearly full */
  readonly warns?: readonly unknown[];
  /** the diver this foe is acting on (the nearest one in co-op), and all of them */
  readonly player: Player;
  readonly players: readonly Player[];
}

const EYE = 1.6;
export const tmp = { x: 0, z: 0 };
const TAU = Math.PI * 2;
export const STRIDE: Partial<Record<EnemyKind, number>> = { warden: 2.1, doll: 2.6, skitter: 2.4, ox: 2.35, bulwark: 1.9, mortar: 1.6, lancer: 2.8, tick: 0.9, auger: 1.4 };

/** Talos (the B6 guardian) timings, shared with its forge poses in render/seaCast. */
export const TALOS_HAMMER_HIT = 1.3;
export const TALOS_FURNACE_LOCK = 0.8;
export const TALOS_SLAG = [0.6, 1.1, 1.6, 2.1];
export const TALOS_RUSH_WIND = 0.95;
const TALOS_RUSH_RUN = 1.1;
export const talosForgeDur = (phase: number) => 0.45 + (phase >= 1 ? 2 : 1) + 0.9;
const TALOS_CYCLE = ['hammer', 'furnace', 'rush', 'slag', 'forge', 'hammer', 'rush', 'quake'];

export const tierOf = (depth: number) => (depth <= 3 ? 0 : depth <= 6 ? 1 : 2);

function fan(w: FoeWorld, x: number, y: number, z: number, base: number, n: number, spread: number, spec: BulletSpec) {
  for (let i = 0; i < n; i++) w.bullet(x, y, z, n === 1 ? base : base - spread / 2 + (spread * i) / (n - 1), spec);
}

function ring(w: FoeWorld, x: number, y: number, z: number, n: number, off: number, spec: BulletSpec, gaps = 0, gapW = 2, r0 = 0) {
  const skip = new Set<number>();
  for (let g = 0; g < gaps; g++) {
    const at = Math.floor(Math.random() * n);
    for (let j = 0; j < gapW; j++) skip.add((at + j) % n);
  }
  for (let i = 0; i < n; i++) {
    if (skip.has(i)) continue;
    const a = off + (i / n) * TAU;
    w.bullet(x + Math.cos(a) * r0, y, z + Math.sin(a) * r0, a, spec);
  }
}

function wall(w: FoeWorld, x: number, y: number, z: number, base: number, n: number, width: number, spec: BulletSpec) {
  const gap = 1 + Math.floor(Math.random() * (n - 3));
  const px = -Math.sin(base);
  const pz = Math.cos(base);
  for (let i = 0; i < n; i++) {
    if (i === gap || i === gap + 1) continue;
    const o = -width / 2 + (width * i) / (n - 1);
    w.bullet(x + px * o, y, z + pz * o, base, spec);
  }
}

export class Foe {
  readonly def: FoeDef;
  hp: number;
  maxHp: number;
  y = 0;
  vx = 0;
  vz = 0;
  strayT = 0;
  face: number;
  state: FoeState = 'idle';
  t = 0;
  animT = 0;
  cd = 1;
  awake = false;
  sees = false;
  private losT = Math.random() * 0.3;
  strafe = Math.random() < 0.5 ? 1 : -1;
  strafeT = 0;
  fired = 0;
  pods: number[] | null = null;
  private struck = false;
  flash = 0;
  alpha = 1;
  deadT = 0;
  scale = 1;
  blinkCd = 2;
  kbx = 0;
  kbz = 0;
  walkPh = Math.random();
  moveSp = 0;
  moving = false;
  viewI = -1;
  flipS = false;
  painCd = 0;
  punch = 0;
  phase = 0;
  pattern = '';
  beamA = 0;
  homeX: number;
  homeZ: number;
  phaseSummoned = -1;
  stunT = 0;
  champion = false;
  /** carries the lift keycard: never fights, only runs */
  courier = false;
  spin = Math.random() * TAU;
  spinT = 0;
  pose = 0;
  pose2 = 0;
  under = 0;
  mother: Foe | null = null;
  made = 0;
  digT = 2;
  tx = 0;
  tz = 0;
  lx = 0;
  lz = 0;
  /** siren bubble: damage it soaks before hp */
  shield = 0;
  /** a mimic still pretending to be an urn */
  dormant = false;
  /** the other half of a moray pair */
  mate: Foe | null = null;
  /** damage taken since a tako's grab began (anyone's shots count) */
  grabDmg = 0;

  constructor(
    readonly kind: EnemyKind,
    public x: number,
    public z: number,
    readonly room: number,
    readonly elite: boolean,
    readonly depth: number,
    players = 1,
  ) {
    this.def = FOES[kind];
    const hpScale = 1 + Math.max(0, depth - 1) * 0.07;
    this.hp = this.def.hp * hpScale * (elite ? 2 : 1);
    if (kind === 'matriarch') this.hp = depth >= 9 ? 3800 : depth >= 6 ? 2300 : 1150;
    const scale = difficulty(players);
    this.hp *= kind === 'matriarch' ? scale.boss : scale.health;
    this.maxHp = this.hp;
    this.face = Math.random() * Math.PI * 2;
    this.scale = elite ? 1.12 : 1;
    this.homeX = x;
    this.homeZ = z;
    if (this.def.fly) this.y = this.def.fly;
    if (kind === 'matriarch') this.face = 0;
  }

  get alive() {
    return this.state !== 'dead';
  }

  get poseidon() {
    return this.kind === 'matriarch' && this.depth === 3;
  }

  get talos() {
    return this.kind === 'matriarch' && this.depth === 6;
  }

  get cy() {
    if (this.def.fly) return this.y;
    if (this.kind === 'matriarch') return this.def.cy + this.y;
    return this.def.cy * this.scale;
  }

  get radius() {
    return this.def.radius * this.scale;
  }

  get hidden() {
    return this.state === 'spawn' || this.under > 0.5;
  }

  wake(w: FoeWorld, quiet = false, rouse = false) {
    if (this.awake || this.state === 'dead' || this.state === 'spawn') return;
    if (this.dormant && !rouse) return;
    if (this.dormant) wake2(this, w);
    this.awake = true;
    if (this.state === 'idle') this.setState('chase');
    this.cd = 0.6 + Math.random() * 1.2;
    if (!quiet) w.sfx(this.def.alert, this.x, this.z, 0.8);
  }

  setState(s: FoeState) {
    clearArt(this);
    this.state = s;
    this.t = 0;
    this.animT = 0;
    this.fired = 0;
    this.struck = false;
  }

  shields(dx: number, dz: number): boolean {
    if (this.kind !== 'bulwark' || this.state === 'dead' || this.state === 'spawn' || this.pose > 0.45) return false;
    const l = Math.hypot(dx, dz);
    if (l < 1e-6) return false;
    return (Math.cos(this.face) * dx + Math.sin(this.face) * dz) / l < -0.45;
  }

  damage(w: FoeWorld, dmg: number, kx: number, kz: number): boolean {
    if (this.state === 'dead' || this.state === 'spawn') return false;
    if (isFoes2(this.kind) || this.shield > 0) {
      dmg = damage2(this, w, dmg, kx, kz);
      if (dmg <= 0) return false;
    }
    this.hp -= dmg;
    this.flash = 1;
    this.punch = 1;
    if (!this.awake) this.wake(w, true, true);
    if (this.hp <= 0) {
      if (this.kind !== 'matriarch' && this.kind !== 'ox') {
        this.kbx += kx * 2.4;
        this.kbz += kz * 2.4;
      }
      this.die(w);
      return true;
    }
    if (this.kind !== 'matriarch') {
      const push = Math.min(1.6, dmg / (this.def.hp * 0.5)) * (this.kind === 'ox' ? 0.2 : 1);
      this.kbx += kx * push * 3;
      this.kbz += kz * push * 3;
      if (this.painCd <= 0 && this.state !== 'attack' && this.state !== 'blink' && this.state !== 'dig' && Math.random() < this.def.pain * Math.min(1, dmg / 12)) {
        this.setState('hit');
        this.painCd = 0.8;
      } else if (artFlinch(this, dmg)) {
        // a heavy hit during an art's wind-up breaks it
        this.setState('hit');
        this.painCd = 0.8;
      }
    }
    return false;
  }

  die(w: FoeWorld) {
    this.setState('dead');
    this.hp = 0;
    this.stunT = 0;
    this.vx *= 0.3;
    this.vz *= 0.3;
    w.sfx(this.def.die, this.x, this.z, this.kind === 'matriarch' ? 1.2 : 1);
    this.shield = 0;
    if (isFoes2(this.kind)) die2(this, w);
    if (this.kind === 'skitter' && this.elite && tierOf(w.depth) >= 1) {
      ring(w, this.x, 0.6, this.z, 8, Math.random(), { speed: 4.2, dmg: 5 + w.depth * 0.4, color: 0, r: 0.2 }, 0);
    }
  }

  stun(t: number) {
    if (this.kind === 'matriarch' || this.state === 'dead' || this.state === 'spawn' || this.dormant) return;
    this.stunT = Math.max(this.stunT, t);
    if (this.state === 'attack' || this.state === 'blink') this.setState('hit');
  }

  update(w: FoeWorld, dt: number) {
    this.t += dt;
    this.animT += dt;
    this.flash = Math.max(0, this.flash - dt * 9);
    this.punch = Math.max(0, this.punch - dt * 7);
    this.painCd -= dt;
    this.shove(w, dt);
    this.stride(w, dt);
    if (this.state === 'dead') {
      this.deadT += dt;
      this.vx *= Math.pow(0.02, dt);
      this.vz *= Math.pow(0.02, dt);
      if (this.def.fly) this.y = Math.max(this.def.deadY ?? 0.3, this.y - dt * 4.5);
      this.moveBy(w, this.vx * dt, this.vz * dt, false);
      return;
    }
    if (this.state === 'spawn') {
      this.alpha = 0;
      if (this.t > 0.55) {
        this.alpha = 1;
        this.awake = true;
        this.setState('chase');
        this.cd = 0.8 + Math.random();
      }
      return;
    }
    this.alpha = 1;
    this.cd -= dt * w.fireRate;
    this.blinkCd -= dt;
    if (this.state !== 'attack') {
      const k = Math.pow(0.004, dt);
      this.pose *= k;
      this.pose2 *= k;
    }

    const dx = w.px - this.x;
    const dz = w.pz - this.z;
    const dist = Math.hypot(dx, dz);
    this.lx = w.px;
    this.lz = w.pz;
    this.losT -= dt;
    if (this.losT <= 0) {
      this.losT = 0.2 + Math.random() * 0.1;
      const eyeY = this.def.fly ? this.y : Math.min(this.cy + this.def.half * 0.6, 2.4);
      this.sees = dist < this.def.sight && w.level.los(this.x, eyeY, this.z, w.px, EYE, w.pz);
      if (!this.awake && this.sees) {
        const facing = Math.cos(this.face) * dx + Math.sin(this.face) * dz;
        if (facing > -0.3 * dist || dist < 7) this.wake(w);
      }
    }
    if (this.dormant && dist < 3.5 && w.player.alive) this.wake(w, true, true);
    if (!this.awake) {
      this.bob(w, dt);
      return;
    }
    if (this.sees && this.state==='chase') sightArt(this,w);
    if (isFoes2(this.kind)) tick2(this, w, dt);
    if (this.stunT > 0) {
      this.stunT -= dt;
      this.vx *= Math.pow(0.01, dt);
      this.vz *= Math.pow(0.01, dt);
      this.cd = Math.max(this.cd, 0.4);
      this.flash = Math.max(this.flash, Math.sin(this.t * 40) > 0.6 ? 0.35 : 0);
      if (this.kind !== 'matriarch') this.keepOff(w);
      this.bob(w, dt);
      return;
    }

    if (this.kind === 'matriarch') return this.boss(w, dt, dx, dz, dist);

    switch (this.state) {
      case 'idle':
      case 'chase':
        if (!isFoes2(this.kind) || !hunt2(this, w, dt, dx, dz, dist)) this.hunt(w, dt, dx, dz, dist);
        break;
      case 'hit':
        this.vx *= Math.pow(0.01, dt);
        this.vz *= Math.pow(0.01, dt);
        this.moveBy(w, this.vx * dt, this.vz * dt);
        if (this.t > 0.36) this.setState('chase');
        break;
      case 'attack':
        this.attack(w, dt, dx, dz, dist);
        break;
      case 'blink':
        this.blink(w, dx, dz, dist);
        break;
      case 'dig':
        this.dig(w, dt, dist);
        break;
    }
    if (this.under === 0 && !(this.kind === 'ram' && this.state === 'attack' && this.fired === 1) && !artDash(this)) this.keepOff(w);
    this.bob(w, dt);
  }

  keepOff(w: FoeWorld) {
    const min = this.radius * 0.8 + 0.42;
    const dx = this.x - w.px;
    const dz = this.z - w.pz;
    const d = Math.hypot(dx, dz);
    if (d >= min) return;
    const ux = d > 1e-3 ? dx / d : -Math.cos(this.face);
    const uz = d > 1e-3 ? dz / d : -Math.sin(this.face);
    this.moveBy(w, ux * (min - d), uz * (min - d));
  }

  private shove(w: FoeWorld, dt: number) {
    if (this.kbx === 0 && this.kbz === 0) return;
    this.moveBy(w, this.kbx * dt, this.kbz * dt, this.state !== 'dead');
    const k = Math.pow(0.003, dt);
    this.kbx *= k;
    this.kbz *= k;
    if (Math.abs(this.kbx) + Math.abs(this.kbz) < 0.03) this.kbx = this.kbz = 0;
  }

  private stride(w: FoeWorld, dt: number) {
    const sp = Math.hypot(this.vx, this.vz);
    this.moveSp += (sp - this.moveSp) * Math.min(1, dt * 10);
    const ph0 = this.walkPh;
    this.walkPh = (ph0 + (dt * this.moveSp) / (STRIDE[this.kind] ?? 2.2)) % 1;
    const full = this.def.speed;
    if (this.moving) {
      if (this.moveSp < full * 0.1) this.moving = false;
    } else if (this.moveSp > full * 0.25) this.moving = true;
    if (this.kind === 'ox' && this.moving && this.state !== 'dead' && Math.floor(ph0 * 2) !== Math.floor(this.walkPh * 2)) w.sfx('ox_step', this.x, this.z, 0.55);
  }

  private bob(w: FoeWorld, dt: number) {
    if (!this.def.fly) return;
    const ceil = w.level.ceilAt(this.x, this.z);
    const target = Math.min(this.def.fly!, ceil - 0.9) + Math.sin(w.time * 2.1 + this.homeX) * 0.12;
    this.y += (target - this.y) * Math.min(1, dt * 3);
  }

  turnTo(ax: number, az: number, dt: number, rate = 8) {
    if (Math.abs(ax) + Math.abs(az) < 1e-5) return;
    const want = Math.atan2(az, ax);
    this.face += wrapAngle(want - this.face) * Math.min(1, dt * rate);
  }

  moveBy(w: FoeWorld, mx: number, mz: number, props = true) {
    w.level.move(this.x, this.z, mx, mz, this.radius * 0.9, tmp, props);
    this.x = tmp.x;
    this.z = tmp.z;
  }

  steer(w: FoeWorld, dt: number, tx: number, tz: number, speed: number) {
    let ax = tx - this.x;
    let az = tz - this.z;
    const l = Math.hypot(ax, az);
    if (l > 1e-4) {
      ax = (ax / l) * speed;
      az = (az / l) * speed;
    } else {
      ax = az = 0;
    }
    for (const o of w.foes) {
      if (o === this || o.state === 'dead' || o.hidden) continue;
      const ox = this.x - o.x;
      const oz = this.z - o.z;
      const rr = this.radius + o.radius + 0.25;
      const d2 = ox * ox + oz * oz;
      if (d2 < rr * rr && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const k = ((rr - d) / rr) * 4;
        ax += (ox / d) * k;
        az += (oz / d) * k;
      }
    }
    const k = 1 - Math.pow(0.0005, dt);
    this.vx += (ax - this.vx) * k;
    this.vz += (az - this.vz) * k;
    this.moveBy(w, this.vx * dt, this.vz * dt);
    // A crab walks sideways: the kani turns on its own, slowly, toward its target.
    if (l > 0.05 && this.kind !== 'kani') this.turnTo(this.vx, this.vz, dt);
  }

  /** the neighbouring cell of this room that is furthest from the player by foot */
  flee(w: FoeWorld): boolean {
    const lv = w.level;
    const cx = Math.floor(this.x / CELL);
    const cz = Math.floor(this.z / CELL);
    if (!lv.inBounds(cx, cz)) return false;
    const D = w.flow.dist;
    const here = D[lv.idx(cx, cz)];
    let best = here < 0 ? -1 : here + 0.3;
    let bx = -1;
    let bz = -1;
    const vl = Math.hypot(this.vx, this.vz) || 1;
    for (let oz = -1; oz <= 1; oz++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oz) continue;
        const nx = cx + ox;
        const nz = cz + oz;
        if (!lv.inBounds(nx, nz)) continue;
        const q = lv.idx(nx, nz);
        const dd = D[q];
        if (dd < 0 || lv.region[q] !== this.room) continue;
        if (ox && oz && (D[lv.idx(nx, cz)] < 0 || D[lv.idx(cx, nz)] < 0)) continue;
        const score = dd - (ox && oz ? 0.3 : 0) + ((ox * this.vx + oz * this.vz) / vl) * 0.25;
        if (score > best) {
          best = score;
          bx = nx;
          bz = nz;
        }
      }
    }
    if (bx < 0) return false;
    tmp.x = (bx + 0.5) * CELL;
    tmp.z = (bz + 0.5) * CELL;
    return true;
  }

  goal(w: FoeWorld, dist: number): boolean {
    if (this.sees && dist < 11) {
      tmp.x = w.px;
      tmp.z = w.pz;
      return true;
    }
    return w.flow.next(this.x, this.z, tmp);
  }

  private hunt(w: FoeWorld, dt: number, dx: number, dz: number, dist: number) {
    const d = this.def;
    const k = this.kind;
    const ranged = k !== 'skitter' && k !== 'doll';
    const near = d.range[0] * (ranged ? w.reach : 1);
    const far = d.range[1] * (ranged ? w.reach : 1);
    if (this.courier) {
      const sp = d.speed * 1.12;
      if (this.flee(w)) this.steer(w, dt, tmp.x, tmp.z, sp);
      else if (dist < 6) this.steer(w, dt, this.x - dx - (dz / (dist || 1)) * 2 * this.strafe, this.z - dz + (dx / (dist || 1)) * 2 * this.strafe, sp);
      else this.steer(w, dt, this.x, this.z, 0);
      return;
    }
    if (k === 'sentry') {
      this.vx = this.vz = 0;
      if (this.sees) this.turnTo(dx, dz, dt, 1.8);
      if (this.cd <= 0 && this.sees && w.inView(this.x, this.z) && dist < far + 2 * w.reach) this.setState('attack');
      return;
    }
    if (k === 'gnat') {
      const sp = d.speed * (this.elite ? 1.1 : 1);
      if (this.sees && dist < 16) {
        const orbit = w.time * (0.8 + (this.homeX % 0.5)) * this.strafe + this.homeZ * 1.7;
        const rr = 4.2 + Math.sin(w.time * 1.4 + this.homeX) * 1.6;
        this.steer(w, dt, w.px + Math.cos(orbit) * rr, w.pz + Math.sin(orbit) * rr, sp);
      } else if (this.goal(w, dist)) this.steer(w, dt, tmp.x, tmp.z, sp);
      else this.steer(w, dt, this.x, this.z, 0);
      if (this.cd <= 0 && this.sees && w.inView(this.x, this.z) && dist < 10) this.setState('attack');
      return;
    }
    if (k === 'tick') {
      const sp = d.speed * (this.elite ? 1.1 : 1);
      if (this.goal(w, dist)) {
        let gx = tmp.x;
        let gz = tmp.z;
        if (this.sees && dist > 3) {
          const wv = Math.sin(w.time * 4.2 + this.homeX * 1.3) * Math.min(1.4, dist * 0.18);
          gx += (-dz / dist) * wv;
          gz += (dx / dist) * wv;
        }
        this.steer(w, dt, gx, gz, sp);
      } else this.steer(w, dt, this.x, this.z, 0);
      if (this.cd <= 0 && this.sees && dist < d.range[1]) {
        this.setState('attack');
        w.sfx('tick_arm', this.x, this.z, 0.9);
      }
      return;
    }
    if (k === 'ram' || k === 'auger' || k === 'brood') {
      const sp = d.speed * (this.elite ? 1.1 : 1);
      const shown = w.inView(this.x, this.z);
      const near = d.range[0] * w.reach;
      const far = d.range[1] * w.reach;
      this.strafeT -= dt;
      if (this.strafeT <= 0) {
        this.strafeT = 1.4 + Math.random() * 1.6;
        if (Math.random() < 0.6) this.strafe = -this.strafe;
      }
      if (this.sees && shown && dist >= near && dist <= far) {
        const sx = (-dz / dist) * this.strafe;
        const sz = (dx / dist) * this.strafe;
        this.steer(w, dt, this.x + sx * 2 + dx * 0.15, this.z + sz * 2 + dz * 0.15, sp * (k === 'brood' ? 0.6 : 0.45));
        if (k === 'ram') this.turnTo(dx, dz, dt, 5);
      } else if (this.sees && dist < near) {
        this.steer(w, dt, this.x - dx, this.z - dz, sp * 0.8);
      } else if (this.goal(w, dist)) {
        this.steer(w, dt, tmp.x, tmp.z, sp);
      } else this.steer(w, dt, this.x, this.z, 0);
      this.digT -= dt;
      if (k === 'auger' && this.digT <= 0 && this.cd <= 0 && (dist > far + 3 || !this.sees || Math.random() < 0.55)) {
        this.digT = 3;
        this.setState('dig');
        return;
      }
      if (this.cd <= 0 && this.sees && shown && dist < far + (k === 'ram' ? 2 : 4) * w.reach && (k !== 'ram' || dist > 3.2)) {
        this.setState('attack');
        this.vx *= 0.2;
        this.vz *= 0.2;
        if (k === 'ram') w.sfx('ram_rev', this.x, this.z, 0.9);
        if (k === 'brood') {
          this.pattern = this.canHatch(w) ? 'hatch' : 'flak';
          if (this.pattern === 'hatch') w.sfx('brood_hatch', this.x, this.z, 0.9);
        }
      }
      return;
    }
    this.strafeT -= dt;
    if (this.strafeT <= 0) {
      this.strafeT = 1.2 + Math.random() * 1.6;
      if (Math.random() < 0.6) this.strafe = -this.strafe;
    }
    const speed = d.speed * (this.elite ? 1.1 : 1);
    if (k === 'doll' && dist > 6 && dist < 24 && this.blinkCd <= 0 && this.sees) {
      this.setState('blink');
      w.sfx('doll_blink', this.x, this.z, 0.9);
      w.fx.glitch(this.x, this.z, 2.0, [0.8, 0.95, 1.0], 0.45);
      return;
    }
    if (ranged) {
      const shown = w.inView(this.x, this.z);
      if (this.sees && shown && dist >= near && dist <= far) {
        const sx = (-dz / dist) * this.strafe;
        const sz = (dx / dist) * this.strafe;
        this.steer(w, dt, this.x + sx * 2, this.z + sz * 2, speed * (k === 'kite' ? 0.85 : k === 'spindle' ? 0.4 : 0.6));
      } else if (this.sees && dist < near) {
        this.steer(w, dt, this.x - dx, this.z - dz, speed * 0.8);
      } else if (this.goal(w, dist)) {
        this.steer(w, dt, tmp.x, tmp.z, speed);
      } else {
        this.steer(w, dt, this.x, this.z, 0);
      }
      if (k === 'bulwark' && this.sees) this.turnTo(dx, dz, dt, 14);
      if (this.cd <= 0 && this.sees && shown && dist < far + 4 * w.reach) {
        this.setState('attack');
        this.vx *= 0.2;
        this.vz *= 0.2;
        startArt(this, w, dist);
      }
      return;
    }
    if (this.goal(w, dist)) this.steer(w, dt, tmp.x, tmp.z, speed);
    else this.steer(w, dt, this.x, this.z, 0);
    if (this.cd <= 0 && this.sees && dist < far) {
      this.setState('attack');
    } else if (this.cd <= 0 && this.sees && w.inView(this.x, this.z) && pounceReady(this, w, dist)) {
      this.setState('attack');
      if (!startArt(this, w, dist)) this.setState('chase');
    }
  }

  private attack(w: FoeWorld, dt: number, dx: number, dz: number, dist: number) {
    if (isFoes2(this.kind)) return attack2(this, w, dt, dx, dz, dist);
    const k = this.kind;
    const depth = w.depth;
    this.turnTo(dx, dz, dt, k === 'sentry' ? 1.8 : k === 'bulwark' ? 3.5 : k === 'lancer' ? 2.4 : k === 'brood' ? 2.5 : k === 'ram' ? 0 : 12);
    if (artTick(this, w, dt)) return;
    const fireAt = (times: number[], fn: () => void) => {
      while (this.fired < times.length && this.t >= times[this.fired]) {
        this.fired++;
        fn();
      }
    };
    const tier = tierOf(depth);
    const mx = this.x + Math.cos(this.face) * this.radius;
    const mz = this.z + Math.sin(this.face) * this.radius;
    const aim = (speed: number, lead: number, jitter = 0) => {
      const tt = dist / speed;
      const tx = w.px + w.pvx * tt * lead;
      const tz = w.pz + w.pvz * tt * lead;
      return Math.atan2(tz - mz, tx - mx) + (Math.random() - 0.5) * jitter;
    };
    const lead = clamp((depth - 2) * 0.12, 0, 0.6);
    let dur = 1.0;
    if (k === 'medusa') {
      dur = 1.45;
      this.steer(w, dt, this.x, this.z, 0);
      this.pose = Math.min(1, this.t / 0.65) * Math.max(0, 1 - (this.t - 0.68) * 3);
      fireAt(tier ? [0.68, 1.14] : [0.68], () => {
        const n = 8 + 2 * tier;
        ring(w, this.x, this.y, this.z, n, this.face + (this.fired - 1) * Math.PI / n,
          { speed: 3.6, accel: 2, maxSpeed: 8, dmg: 4 + tier, color: 3, r: 0.15 });
        w.sfx('orb', this.x, this.z, 0.65);
        w.fx.flash(this.x, this.y, this.z, 1, 0.17, 0.55, 4, 0.14);
      });
    } else if (k === 'manta') {
      dur = 1.28;
      const bank = Math.sin(Math.PI * clamp((this.t - 0.32) / 0.7, 0, 1));
      this.pose = bank * this.strafe;
      this.moveBy(w, -Math.sin(this.face) * this.pose * dt * 7, Math.cos(this.face) * this.pose * dt * 7);
      fireAt([0.32, 1.02], () => {
        fan(w, mx, this.y, mz, aim(10, lead), 2 + tier, 0.31 + 0.1 * tier,
          { speed: 10, dmg: 4 + tier, color: 1, kind: 'bolt', turn: -this.strafe * 0.22 });
        w.sfx('kite_shot', this.x, this.z, 0.6);
      });
    } else if (k === 'warden') {
      const times = tier === 0 ? [0.4, 0.64] : tier === 1 ? [0.4, 0.6, 0.8] : [0.38, 0.54, 0.7, 0.86];
      dur = times[times.length - 1] + 0.4;
      this.steer(w, dt, this.x, this.z, 0);
      fireAt(times, () => {
        const odd = this.fired % 2 === 0;
        const n = odd ? 2 + tier : 3 + tier;
        const speed = 9 + tier * 1.2;
        fan(w, mx, 1.45 * this.scale, mz, aim(speed, lead, 0.04), n, 0.13 * (n - 1), { speed, dmg: 4 + depth * 0.45, color: 0, kind: 'bolt' });
        w.sfx('warden_shot', this.x, this.z, 0.75);
        w.fx.flash(this.x, 1.5, this.z, 1.4, 0.35, 0.2, 5, 0.06);
      });
    } else if (k === 'kite') {
      dur = 1.0;
      this.steer(w, dt, this.x, this.z, 0);
      fireAt([0.3, 0.38, 0.46, 0.54, 0.62, 0.7], () => {
        const speed = 15 + tier * 2;
        const a = aim(speed, lead) + Math.sin(this.fired * 1.4) * 0.07;
        const spec: BulletSpec = { speed, dmg: 2.5 + depth * 0.3, color: 1, kind: 'needle' };
        if (tier >= 1 && this.fired % 2 === 1) fan(w, mx, this.y - 0.25, mz, a, 3, 0.36, spec);
        else w.bullet(mx, this.y - 0.25, mz, a, spec);
        if (this.fired % 2 === 1) w.sfx('kite_shot', this.x, this.z, 0.55);
      });
    } else if (k === 'ox') {
      const times = tier === 0 ? [0.5] : tier === 1 ? [0.5, 0.95] : [0.45, 0.85, 1.2];
      dur = times[times.length - 1] + 0.5;
      this.steer(w, dt, this.x, this.z, 0);
      fireAt(times, () => {
        if (this.fired === 2) {
          wall(w, mx, 1.6, mz, aim(5.5, 0), 11, 8, { speed: 5.5, dmg: 7 + depth * 0.5, color: 2, r: 0.24 });
        } else {
          w.bullet(mx, 1.75, mz, aim(7.5, lead * 0.5), {
            speed: 7.5,
            dmg: 12 + depth,
            color: 2,
            kind: 'slug',
            burst: { at: 0.9 + Math.random() * 0.35, n: 10 + tier * 4, speed: 4.6 + tier * 0.6, r: 0.18, dmg: 5 + depth * 0.4 },
          });
        }
        w.sfx('ox_shot', this.x, this.z, 0.95);
        w.fx.flash(this.x, 1.8, this.z, 1.6, 0.8, 0.3, 6, 0.08);
      });
    } else if (k === 'spindle') {
      dur = 2.4 + tier * 0.4;
      this.steer(w, dt, this.x, this.z, 0);
      if (this.fired === 0) {
        this.fired = 1;
        this.spinT = 0.35;
        w.sfx('spindle_spin', this.x, this.z, 0.8);
      }
      this.spin += dt * (1.6 + tier * 0.25) * this.strafe;
      this.spinT -= dt;
      if (this.t < dur - 0.3) {
        while (this.spinT <= 0) {
          this.spinT += 0.13 - tier * 0.015;
          const arms = 3 + tier;
          const spec: BulletSpec = { speed: 5.6 + tier * 0.6, dmg: 4 + depth * 0.4, color: 3, r: 0.19 };
          for (let i = 0; i < arms; i++) w.bullet(this.x, this.y, this.z, this.spin + (i * TAU) / arms, spec);
          if (tier >= 1) for (let i = 0; i < arms - 1; i++) w.bullet(this.x, this.y, this.z, -this.spin * 0.8 + (i * TAU) / (arms - 1) + 0.3, spec);
        }
      }
    } else if (k === 'skitter') {
      dur = 0.8;
      if (this.t < 0.18) this.steer(w, dt, this.x, this.z, 0);
      else if (this.t < 0.5) {
        if (this.fired === 0) {
          this.fired = 1;
          w.sfx('skitter_leap', this.x, this.z, 0.8);
        }
        this.steer(w, dt, w.px, w.pz, 8.5);
      } else this.steer(w, dt, this.x, this.z, 0);
      if (!this.struck && this.t > 0.36 && dist < 1.35 + this.radius) {
        this.struck = true;
        w.hurtPlayer(6 + depth * 0.6, this.x, this.z);
      }
    } else if (k === 'sentry') {
      dur = 1.9;
      const sweep = 0.55 + tier * 0.08;
      if (this.fired === 0) {
        this.fired = 1;
        this.strafe = Math.random() < 0.5 ? 1 : -1;
        this.spinT = 0;
        w.sfx('spindle_spin', this.x, this.z, 0.55);
      }
      const s = clamp((this.t - 0.45) / 1.1, 0, 1);
      this.pose = this.strafe * sweep * (this.t < 0.45 ? -this.t / 0.45 : -1 + 2 * s);
      this.pose2 = Math.max(0, this.pose2 - dt * 9);
      if (this.t >= 0.45 && this.t < 1.55) {
        this.spinT -= dt;
        while (this.spinT <= 0) {
          this.spinT += 0.08 - tier * 0.012;
          const a = this.face + this.pose;
          const side = this.fired++ % 2 ? 0.17 : -0.17;
          const bx = this.x + Math.cos(a) * 0.6 - Math.sin(a) * side;
          const bz = this.z + Math.sin(a) * 0.6 + Math.cos(a) * side;
          const spec: BulletSpec = { speed: 10 + tier, dmg: 2.5 + depth * 0.3, color: 1, kind: 'needle' };
          w.bullet(bx, 0.95, bz, a, spec);
          if (tier >= 1) w.bullet(bx, 0.95, bz, this.face - this.pose * 0.85, spec);
          this.pose2 = 1;
          if (this.fired % 3 === 0) w.sfx('kite_shot', this.x, this.z, 0.4);
        }
      }
    } else if (k === 'bulwark') {
      const times = tier === 0 ? [0.62] : [0.62, 0.98];
      dur = times[times.length - 1] + 0.75;
      this.steer(w, dt, this.x, this.z, 0);
      this.pose = clamp(this.t / 0.45, 0, 1) * clamp((dur - this.t) / 0.4, 0, 1);
      fireAt(times, () => {
        const n = 7 + tier * 2;
        const speed = 8.5 + tier;
        const [gx, gz] = this.muzzle(w, 0.99 * this.scale, 0.27 * this.scale);
        fan(w, gx, 1.35 * this.scale, gz, aim(speed, lead * 0.5), n, 0.8, { speed, dmg: 3 + depth * 0.35, color: 0, kind: 'bolt', r: 0.13 });
        w.sfx('breaker', this.x, this.z, 0.6);
        w.fx.flash(gx, 1.35 * this.scale, gz, 1.5, 0.6, 0.3, 5, 0.07);
      });
    } else if (k === 'mortar') {
      const times = tier === 0 ? [0.6] : tier === 1 ? [0.6, 1.0] : [0.55, 0.85, 1.15];
      dur = times[times.length - 1] + 0.6;
      this.steer(w, dt, this.x, this.z, 0);
      this.pose2 = clamp(this.t / 0.4, 0, 1) * clamp((dur - this.t) / 0.35, 0, 1);
      this.pose = Math.max(0, this.pose - dt * 3);
      fireAt(times, () => {
        const flight = 1.3;
        let tx = w.px + w.pvx * flight * lead;
        let tz = w.pz + w.pvz * flight * lead;
        if (this.fired > 1) {
          const ra = Math.random() * TAU;
          tx += Math.cos(ra) * 2.4;
          tz += Math.sin(ra) * 2.4;
        }
        const [ox, oz] = this.muzzle(w, 0.38 * this.scale, 0);
        const oy = 2.66 * this.scale;
        const d = Math.max(1, Math.hypot(tx - ox, tz - oz));
        const n = 10 + tier * 3;
        w.bullet(ox, oy, oz, Math.atan2(tz - oz, tx - ox), {
          speed: d / flight,
          dmg: 10 + depth,
          color: 2,
          kind: 'slug',
          r: 0.3,
          lob: 3.4,
          life: flight + 1,
          burst: { at: flight, n, speed: 4.4 + tier * 0.5, r: 0.17, dmg: 4.5 + depth * 0.4 },
        });
        this.pose = 1;
        w.sfx('ox_shot', this.x, this.z, 0.7);
        w.fx.flash(ox, oy, oz, 1.6, 0.8, 0.3, 4, 0.08);
      });
    } else if (k === 'gnat') {
      dur = 0.55;
      this.steer(w, dt, this.x, this.z, 0);
      fireAt([0.3], () => {
        const speed = 7.5 + tier;
        w.bullet(this.x, this.y - 0.1, this.z, aim(speed, lead, 0.1), { speed, dmg: 2 + depth * 0.25, color: 1, kind: 'needle' });
        if (Math.random() < 0.5) w.sfx('kite_shot', this.x, this.z, 0.3);
      });
    } else if (k === 'lancer') {
      dur = 1.75;
      this.steer(w, dt, this.x, this.z, 0);
      this.pose = clamp(this.t / 0.35, 0, 1);
      if (this.t < 1.0) this.beamA = this.face;
      fireAt([1.15], () => {
        const speed = 30 + tier * 3;
        const [lx, lz, ly] = this.lancerMuzzle(w);
        w.bullet(lx, ly, lz, this.beamA, { speed, dmg: 13 + depth * 1.1, color: 0, kind: 'needle', r: 0.12 });
        w.sfx('lance', this.x, this.z, 0.7);
        w.fx.flash(lx, ly, lz, 1.6, 0.5, 0.4, 4, 0.08);
      });
    } else if (k === 'doll') {
      dur = 0.75;
      if (this.t > 0.12 && this.t < 0.34) this.steer(w, dt, w.px, w.pz, 5);
      else this.steer(w, dt, this.x, this.z, 0);
      if (this.fired === 0 && this.t > 0.26) {
        this.fired = 1;
        w.sfx('doll_slash', this.x, this.z, 0.9);
      }
      if (!this.struck && this.t > 0.36 && this.t < 0.5 && dist < 2.0 + this.radius) {
        this.struck = true;
        w.hurtPlayer(12 + depth, this.x, this.z);
      }
    } else if (k === 'tick') {
      const fuse = 0.85 - tier * 0.1;
      dur = fuse + 1;
      this.steer(w, dt, w.px, w.pz, this.def.speed * 0.45);
      const u = clamp(this.t / fuse, 0, 1);
      this.pose = u;
      if (Math.floor(Math.pow(u, 1.5) * 12) % 2 === 1) this.flash = Math.max(this.flash, 0.5);
      if (this.t >= fuse) {
        if (tier >= 1) ring(w, this.x, 0.5, this.z, 8 + tier * 4, Math.random() * TAU, { speed: 4.6, dmg: 5 + depth * 0.4, color: 2, r: 0.2 }, 1, 2);
        w.detonate(this);
        return;
      }
    } else if (k === 'ram') {
      const wind = 0.85 - tier * 0.08;
      const run = 1.3;
      dur = wind + run + 0.45;
      if (this.t < wind) {
        this.steer(w, dt, this.x, this.z, 0);
        if (this.t < wind - 0.25) {
          this.turnTo(dx, dz, dt, 6);
          this.beamA = this.face;
        }
        this.pose2 = clamp(this.t / 0.3, 0, 1);
        if (Math.random() < dt * 14) w.fx.dust(this.x - Math.cos(this.face) * 0.45, this.z - Math.sin(this.face) * 0.45, 1, 0.3, 2.2, -Math.cos(this.face), -Math.sin(this.face));
      } else if (this.fired === 0) {
        this.fired = 1;
        this.face = this.beamA;
      }
      if (this.fired === 1) {
        const ca = Math.cos(this.beamA);
        const sa = Math.sin(this.beamA);
        const sp = (12 + tier * 1.2) * (this.elite ? 1.08 : 1);
        const want = sp * dt;
        const ox = this.x;
        const oz = this.z;
        this.face = this.beamA;
        this.moveBy(w, ca * want, sa * want);
        this.vx = ca * sp;
        this.vz = sa * sp;
        this.pose = Math.min(1, this.pose + dt * 6);
        this.pose2 = 1;
        if (Math.random() < dt * 24) w.fx.dust(this.x - ca * 0.5, this.z - sa * 0.5, 1, 0.26, 1.6, -ca, -sa);
        if (!this.struck && Math.hypot(w.px - this.x, w.pz - this.z) < this.radius + 0.55) {
          this.struck = true;
          w.hurtPlayer(14 + depth * 1.2, this.x - ca, this.z - sa);
        }
        if ((this.x - ox) * ca + (this.z - oz) * sa < want * 0.45) {
          w.crash(this.x + ca * this.radius, this.z + sa * this.radius, this.beamA);
          if (tier >= 1) ring(w, this.x, 0.7, this.z, 10 + tier * 4, Math.random() * TAU, { speed: 4.2, dmg: 5 + depth * 0.4, color: 2, r: 0.2 }, 1, 3);
          this.vx = this.vz = 0;
          this.kbx -= ca * 3;
          this.kbz -= sa * 3;
          this.stun(1.5 - tier * 0.2);
          this.cd = 1.4 + Math.random();
          return;
        }
        if (this.t >= wind + run) this.fired = 2;
      } else if (this.fired === 2) {
        this.steer(w, dt, this.x, this.z, 0);
        this.pose = Math.max(0, this.pose - dt * 3);
        this.pose2 = Math.max(0, this.pose2 - dt * 3);
      }
    } else if (k === 'auger') {
      const times = tier === 0 ? [0.45, 0.8] : tier === 1 ? [0.45, 0.75, 1.05] : [0.4, 0.65, 0.9, 1.15];
      dur = times[times.length - 1] + 0.4;
      this.steer(w, dt, this.x, this.z, 0);
      this.pose = clamp(this.t / 0.3, 0, 1) * clamp((dur - this.t) / 0.3, 0, 1);
      fireAt(times, () => {
        const n = 5 + tier;
        const speed = 7.5 + tier;
        fan(w, mx, 0.75, mz, aim(speed, lead, 0.05), n, 0.16 * (n - 1), { speed, dmg: 4 + depth * 0.4, color: 2, r: 0.16 });
        w.sfx('warden_shot', this.x, this.z, 0.6);
        w.fx.flash(mx, 0.8, mz, 1.6, 0.7, 0.3, 4, 0.06);
      });
    } else if (k === 'brood') {
      this.steer(w, dt, this.x, this.z, 0);
      if (this.pattern === 'hatch') {
        const times = tier === 0 ? [0.55, 0.85] : [0.55, 0.8, 1.05];
        dur = times[times.length - 1] + 0.65;
        this.pose = clamp(this.t / 0.45, 0, 1) * clamp((dur - this.t) / 0.4, 0, 1);
        fireAt(times, () => {
          if (!this.canHatch(w)) return;
          const a = this.face + Math.PI + (Math.random() - 0.5) * 1.2;
          let hx = this.x + Math.cos(a) * 0.5;
          let hz = this.z + Math.sin(a) * 0.5;
          if (!w.level.free(hx, hz, 0.3)) {
            hx = this.x;
            hz = this.z;
          }
          if (w.spawnFoe('gnat', hx, hz, this.room, this)) this.made++;
        });
      } else {
        const times = tier === 0 ? [0.5] : [0.5, 0.85];
        dur = times[times.length - 1] + 0.55;
        this.pose = 0.35 * clamp(this.t / 0.3, 0, 1) * clamp((dur - this.t) / 0.3, 0, 1);
        fireAt(times, () => {
          ring(w, this.x, 1.3, this.z, 14 + tier * 4, Math.random() * TAU, { speed: 4.4 + tier * 0.5, dmg: 4 + depth * 0.4, color: 1, r: 0.19 }, 2, 3, 0.6);
          w.sfx('ox_shot', this.x, this.z, 0.7);
          w.fx.flash(this.x, 1.4, this.z, 1.6, 1.0, 0.4, 5, 0.08);
        });
      }
    }
    if (this.t >= dur) {
      this.setState('chase');
      const [a, b] = this.def.cooldown;
      this.cd = a + Math.random() * (b - a);
      if (this.elite) this.cd *= 0.75;
    }
  }

  muzzle(w: FoeWorld, ahead: number, right: number, a = this.face): [number, number] {
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const x = this.x + ca * ahead - sa * right;
    const z = this.z + sa * ahead + ca * right;
    for (let i = 1; i <= 4; i++) {
      const k = i / 4;
      if (w.level.bulletBlocked(this.x + (x - this.x) * k, LANE, this.z + (z - this.z) * k)) return [this.x + ca * this.radius, this.z + sa * this.radius];
    }
    return [x, z];
  }

  lancerMuzzle(w: FoeWorld): [number, number, number] {
    const [x, z] = this.muzzle(w, 2.28 * this.scale, 0.25 * this.scale, this.beamA);
    return [x, z, 2.08 * this.scale];
  }

  private blink(w: FoeWorld, dx: number, dz: number, dist: number) {
    this.alpha = Math.floor(this.t * 30) % 2 ? 0.25 : 0.85;
    if (this.fired === 0 && this.t > 0.28) {
      this.fired = 1;
      const pa = Math.atan2(-dz, -dx);
      for (let i = 0; i < 14; i++) {
        const side = i % 2 ? 1 : -1;
        const a = pa + side * (0.9 + Math.random() * 1.2);
        const r = 2.2 + Math.random() * 1.0;
        const nx = w.px + Math.cos(a) * r;
        const nz = w.pz + Math.sin(a) * r;
        if (!w.level.free(nx, nz, this.radius + 0.05)) continue;
        if (!w.level.los(nx, 1.2, nz, w.px, EYE, w.pz)) continue;
        this.x = nx;
        this.z = nz;
        this.vx = this.vz = 0;
        w.fx.glitch(nx, nz, 2.0, [0.8, 0.95, 1.0], 0.45);
        w.sfx('doll_blink', nx, nz, 0.9);
        if (tierOf(w.depth) >= 1) ring(w, nx, 1.2, nz, 10, Math.random(), { speed: 4.2, dmg: 5 + w.depth * 0.4, color: 6, r: 0.2 }, 1, 2, 0.5);
        break;
      }
    }
    if (this.t > 0.5) {
      this.alpha = 1;
      this.blinkCd = 3.5 + Math.random() * 2.5;
      if (dist < 3.2) {
        this.setState('attack');
        this.cd = 0;
      } else this.setState('chase');
    }
  }

  private canHatch(w: FoeWorld) {
    let kids = 0;
    for (const o of w.foes) if (o.mother === this && o.alive) kids++;
    const tier = tierOf(w.depth);
    return kids < 3 + tier + (this.elite ? 1 : 0) && this.made < 8 + tier * 3;
  }

  private dig(w: FoeWorld, dt: number, dist: number) {
    const tier = tierOf(w.depth);
    if (this.fired === 0) {
      if (this.t <= dt) w.sfx('auger_dig', this.x, this.z, 0.85);
      this.steer(w, dt, this.x, this.z, 0);
      this.under = clamp(this.t / 0.55, 0, 1);
      if (Math.random() < dt * 30) w.fx.dust(this.x + Math.cos(this.face) * 0.5, this.z + Math.sin(this.face) * 0.5, 2, 0.32, 1.4);
      if (this.t >= 0.55) {
        this.fired = 1;
        this.t = 0;
        this.spinT = 0.9;
        this.beamA = Math.random() * TAU;
      }
    } else if (this.fired === 1) {
      this.under = 1;
      const home = this.t < 1.0 + tier * 0.25;
      if (home) {
        const r0 = (tier >= 2 ? 0.4 : tier === 1 ? 0.8 : 1.2) * Math.min(1, dist / 4);
        this.tx = w.px + w.pvx * 0.35 + Math.cos(this.beamA) * r0;
        this.tz = w.pz + w.pvz * 0.35 + Math.sin(this.beamA) * r0;
      }
      const ex = this.tx - this.x;
      const ez = this.tz - this.z;
      const el = Math.hypot(ex, ez);
      const sp = (6.5 + tier * 0.8) * (this.elite ? 1.1 : 1);
      if (el > 0.05) {
        const step = Math.min(el, sp * dt);
        w.level.move(this.x, this.z, (ex / el) * step, (ez / el) * step, this.radius * 0.9, tmp, false);
        this.x = tmp.x;
        this.z = tmp.z;
        this.face = Math.atan2(ez, ex);
        this.vx = (ex / el) * sp;
        this.vz = (ez / el) * sp;
      }
      if (Math.random() < dt * 22) w.fx.dust(this.x, this.z, 1, 0.3, 0.9);
      this.spinT -= dt;
      if (this.spinT <= 0) {
        this.spinT = 0.9;
        w.sfx('auger_dig', this.x, this.z, 0.45);
      }
      if ((!home && el < 0.3) || this.t > 2.6) {
        this.fired = 2;
        this.t = 0;
        this.vx = this.vz = 0;
        w.warn(this.x, this.z, 1.5, 0.75, 'fire');
      }
    } else if (this.fired === 2) {
      this.under = 1;
      if (Math.random() < dt * 16) w.fx.dust(this.x + (Math.random() - 0.5) * 1.2, this.z + (Math.random() - 0.5) * 1.2, 1, 0.22, 1.2);
      if (this.t >= 0.75) {
        this.fired = 3;
        this.t = 0;
        w.burst(this.x, this.z, 12 + w.depth);
        ring(w, this.x, 0.6, this.z, 8 + tier * 4, Math.random() * TAU, { speed: 4.4 + tier * 0.4, dmg: 5 + w.depth * 0.4, color: 2, r: 0.2 }, 1, 2, 0.4);
        this.face = Math.atan2(w.pz - this.z, w.px - this.x);
      }
    } else {
      this.under = Math.max(0, 1 - this.t / 0.22);
      if (this.t >= 0.22) {
        this.under = 0;
        this.setState('attack');
      }
    }
    this.alpha = this.under >= 0.98 ? 0 : 1;
  }

  private boss(w: FoeWorld, dt: number, dx: number, dz: number, dist: number) {
    // Talos stands on the floor; the floating guardians bob.
    this.y = this.talos ? 0 : 0.35 + Math.sin(w.time * 0.8) * 0.15;
    this.face = Math.atan2(dz, dx);
    const frac = this.hp / this.maxHp;
    const phase = frac < 0.34 ? 2 : frac < 0.67 ? 1 : 0;
    if (phase > this.phase) {
      this.phase = phase;
      w.bossBeam(false, 0, 0, 0, 0, 0, false);
      this.setState('hit');
      w.sfx('boss_wail', this.x, this.z, 1.1);
      w.fx.shake(0.01, 0.6);
    }
    const hard = w.depth >= 9 ? 1 : w.depth >= 6 ? 0.6 : 0.25;
    if (this.state === 'hit') {
      if (this.t > 0.6) {
        this.setState('chase');
        this.cd = 0.5;
        if (this.phaseSummoned < this.phase) {
          this.phaseSummoned = this.phase;
          this.summon(w);
        }
      }
      return;
    }
    if (this.state === 'chase' || this.state === 'idle') {
      if (this.cd <= 0) {
        const opts = ['fan', 'ring', 'spiral'];
        if (this.phase >= 1 || hard > 0.5) opts.push('sweep', 'flower', 'storm');
        if (this.phase >= 1) opts.push('blink', 'wall', 'quake');
        if (this.phase >= 2) opts.push('homing', 'spiral', 'pyre');
        let p = opts[Math.floor(Math.random() * opts.length)];
        if (p === this.pattern) p = opts[Math.floor(Math.random() * opts.length)];
        if (this.poseidon) {
          const tide = ['trident', 'tide', 'trident', 'ring', 'tide', 'spiral'];
          p = tide[this.made++ % tide.length];
        } else if (this.talos) p = TALOS_CYCLE[this.made++ % TALOS_CYCLE.length];
        this.pattern = p;
        this.setState('attack');
        this.spinT = 0;
        if (p === 'blink') {
          w.sfx('teleport', this.x, this.z, 1);
          w.fx.glitch(this.x, this.z, 5.5, [1.0, 0.4, 0.7], 0.7);
        }
        if (p === 'sweep') this.beamA = Math.atan2(dz, dx) - 0.9 * (Math.random() < 0.5 ? 1 : -1);
      }
      return;
    }
    if (this.state !== 'attack') return;
    let chestY = this.y + 3.3;
    let r0 = 1.2;
    if (this.pods) {
      let sy = 0;
      let sr = 0;
      for (let i = 0; i < 18; i += 3) {
        sy += this.pods[i + 1];
        sr += Math.hypot(this.pods[i] - this.x, this.pods[i + 2] - this.z);
      }
      chestY = sy / 6;
      r0 = clamp(sr / 6, 1.2, 2.4);
    }
    const dmg = 8 + w.depth * 0.6;
    const toP = Math.atan2(dz, dx);
    const ox = this.x + Math.cos(toP) * r0;
    const oz = this.z + Math.sin(toP) * r0;
    let idx = 0;
    const at = (time: number, fn: () => void) => {
      const i = idx++;
      if (this.fired <= i && this.t >= time) {
        this.fired = i + 1;
        fn();
        if (this.talos) w.fx.flash(this.x, chestY, this.z, 1.6, 0.7, 0.2, 7, 0.12);
        else w.fx.flash(this.x, chestY, this.z, 0.75, 0.6, 1.3, 7, 0.1);
      }
    };
    let dur = 1.0;
    if (this.talos && this.forge(w, dt, dmg, toP, ox, oz, chestY, at)) dur = this.talosDur;
    else if (this.pattern === 'trident') {
      // Lock the three strike locations in before the flash so a sidestep works.
      dur = 2.05;
      at(0.25, () => {
        this.beamA = toP;
        w.sfx('storm_charge', this.x, this.z, 0.9);
        for (const tine of [-1, 0, 1]) {
          const x = w.px - Math.sin(toP) * tine * 3.4;
          const z = w.pz + Math.cos(toP) * tine * 3.4;
          if (!w.level.free(x, z, 0.1)) continue;
          w.warn(x, z, 1.35, 0.95, 'strike');
          w.later(0.95, () => {
            if (this.alive && this.state === 'attack' && this.pattern === 'trident')
              w.strike(x, z, dmg + 3);
          });
        }
      });
      at(1.25, () => {
        for (const side of [-1, 0, 1]) fan(w, ox, chestY, oz, this.beamA + side * 0.62,
          1 + this.phase, 0.22, { speed: 8, kind: 'bolt', color: 1, dmg });
      });
    } else if (this.pattern === 'tide') {
      dur = 2.5;
      for (let i = 0; i < 3; i++) at(0.45 + 0.64 * i, () => {
        if (i === 0) this.beamA = toP;
        const count = 5 + this.phase;
        for (let n = -count; n <= count; n++) {
          if (Math.abs(n - (i % 2 ? 1 : -1)) <= 1) continue;
          w.bullet(this.x, chestY, this.z, this.beamA + n * 0.22,
            { speed: 4.5 + i, accel: 1.4, maxSpeed: 9, dmg, color: 4, r: 0.23 });
        }
        w.sfx('orb', this.x, this.z, 1);
      });
    } else if (this.pattern === 'fan') {
      const volleys = this.phase >= 1 || hard > 0.5 ? [0.45, 0.75, 1.05] : [0.5, 0.85];
      dur = volleys[volleys.length - 1] + 0.45;
      volleys.forEach((tv, i) =>
        at(tv, () => {
          const n = 9 + this.phase * 2 - (i % 2);
          fan(w, ox, chestY, oz, toP + (i % 2 ? 0.65 / (n - 1) : 0), n, 1.3, { speed: 7.5 + hard * 1.5, dmg, color: 4 });
          w.sfx('orb', this.x, this.z, 1);
        }),
      );
    } else if (this.pattern === 'ring') {
      const rings = this.phase >= 1 ? [0.5, 0.9, 1.3] : [0.55, 1.05];
      dur = rings[rings.length - 1] + 0.5;
      rings.forEach((tr) =>
        at(tr, () => {
          ring(w, this.x, chestY, this.z, 24 + this.phase * 4, Math.random() * TAU, { speed: 5.4 + hard, dmg, color: 5 }, 2, 3, r0);
          w.sfx('orb', this.x, this.z, 1);
        }),
      );
    } else if (this.pattern === 'spiral') {
      dur = 2.8;
      this.spin += dt * 1.35 * this.strafe;
      this.spinT -= dt;
      if (this.t > 0.4 && this.t < dur - 0.3) {
        if (this.fired === 0) {
          this.fired = 1;
          w.sfx('spindle_spin', this.x, this.z, 1);
        }
        while (this.spinT <= 0) {
          this.spinT += 0.1;
          const arms = 4 + (this.phase >= 2 ? 1 : 0);
          for (let i = 0; i < arms; i++) {
            const a = this.spin + (i * TAU) / arms;
            w.bullet(this.x + Math.cos(a) * r0, chestY, this.z + Math.sin(a) * r0, a, { speed: 6.2 + hard, dmg, color: i % 2 ? 5 : 4 });
          }
          if (this.phase >= 1) {
            for (let i = 0; i < 3; i++) {
              const a = -this.spin * 1.2 + (i * TAU) / 3;
              w.bullet(this.x + Math.cos(a) * r0, chestY, this.z + Math.sin(a) * r0, a, { speed: 5 + hard, dmg, color: 5, r: 0.17 });
            }
          }
        }
      }
      if (this.t >= dur) this.strafe = -this.strafe;
    } else if (this.pattern === 'flower') {
      const rings = [0.45, 0.75, 1.05, 1.35, 1.65];
      dur = 2.1;
      rings.forEach((tr, i) =>
        at(tr, () => {
          ring(w, this.x, chestY, this.z, 16, (i * Math.PI) / 16, { speed: 5 + hard * 0.8, dmg, color: i % 2 ? 4 : 5, turn: i % 2 ? 0.35 : -0.35, r: 0.18 }, 0, 0, r0);
          if (i % 2 === 0) w.sfx('orb', this.x, this.z, 0.8);
        }),
      );
    } else if (this.pattern === 'wall') {
      const walls = [0.5, 1.1, 1.7];
      dur = 2.2;
      walls.forEach((tw) =>
        at(tw, () => {
          wall(w, ox, chestY, oz, Math.atan2(w.pz - oz, w.px - ox), 17, 16, { speed: 5.6 + hard * 0.8, dmg, color: 4, r: 0.22 });
          w.sfx('orb', this.x, this.z, 0.9);
        }),
      );
    } else if (this.pattern === 'homing') {
      dur = 1.6;
      at(0.5, () => {
        ring(w, this.x, chestY, this.z, 6, Math.random(), { speed: 3, accel: 2.5, maxSpeed: 8, dmg: dmg + 2, color: 5, r: 0.26, home: 1.15, homeFor: 2.4 }, 0, 0, r0 + 0.2);
        w.sfx('orb', this.x, this.z, 1);
      });
      at(1.0, () => fan(w, ox, chestY, oz, toP, 7, 0.9, { speed: 7 + hard, dmg, color: 4 }));
    } else if (this.pattern === 'sweep') {
      const warn = 0.8;
      const sweep = 2.2 - hard * 0.4;
      dur = warn + sweep + 0.2;
      const dir = this.strafe;
      const a = this.beamA + (this.t > warn ? ((this.t - warn) / sweep) * 1.8 * dir : 0);
      const on = this.t < warn + sweep;
      if (on) {
        const hit = w.level.ray(this.x, 1.0, this.z, Math.cos(a), 0, Math.sin(a), 60, rayTmp);
        w.bossBeam(true, this.x, chestY, this.z, a, hit.t, this.t < warn);
        if (this.t >= warn) w.sweepDamage(this.x, this.z, a, hit.t, 60 * dt);
        if (this.fired === 0 && this.t >= warn) {
          this.fired = 1;
          w.sfx('lance', this.x, this.z, 0.6);
        }
      } else w.bossBeam(false, 0, 0, 0, 0, 0, false);
    } else if (this.pattern === 'storm') {
      const volleys = this.phase >= 2 ? 4 : 3;
      dur = 0.4 + volleys * 0.6 + 1.0;
      for (let v = 0; v < volleys; v++) {
        at(0.35 + v * 0.6, () => {
          const n = 3 + this.phase + (hard > 0.5 ? 1 : 0);
          for (let i = 0; i < n; i++) {
            const a = Math.random() * TAU;
            const d = i === 0 ? Math.random() * 0.7 : 1.8 + Math.random() * 4.5;
            const tx = w.px + w.pvx * 0.4 + Math.cos(a) * d;
            const tz = w.pz + w.pvz * 0.4 + Math.sin(a) * d;
            if (!w.level.free(tx, tz, 0.2) || Math.hypot(tx - this.x, tz - this.z) < 1.5) continue;
            w.warn(tx, tz, 1.3, 0.85, 'strike');
            w.later(0.85, () => w.strike(tx, tz, dmg + 4));
          }
          w.sfx('storm_charge', this.x, this.z, 0.9);
        });
      }
    } else if (this.pattern === 'quake') {
      dur = 2.3;
      const up = Math.min(1, this.t / 0.75);
      const down = this.t > 0.95 ? Math.min(1, (this.t - 0.95) / 0.1) : 0;
      this.y += up * up * (3 - 2 * up) * (1 - down) * 1.7;
      at(0.15, () => w.sfx('quake_rise', this.x, this.z, 0.9));
      at(1.05, () => {
        w.slam(this.x, this.z, 15, dmg + 6);
        ring(w, this.x, 0.8, this.z, 18 + this.phase * 4, Math.random() * TAU, { speed: 4 + hard, dmg, color: this.talos ? 2 : 4, r: 0.22 }, 2, 3, r0);
      });
      at(1.6, () => ring(w, this.x, 0.8, this.z, 14 + this.phase * 4, Math.random() * TAU, { speed: 3.4 + hard, dmg, color: this.talos ? 0 : 5, r: 0.26 }, 2, 3, r0));
    } else if (this.pattern === 'pyre') {
      dur = 2.1;
      at(0.35, () => {
        const base = Math.atan2(w.pz - this.z, w.px - this.x);
        for (const off of [-0.55, 0, 0.55]) {
          const a = base + off;
          for (let k = 1; k <= 11; k++) {
            const d = r0 + 0.4 + k * 1.25;
            const tx = this.x + Math.cos(a) * d;
            const tz = this.z + Math.sin(a) * d;
            if (!w.level.free(tx, tz, 0.1)) break;
            const t = 0.6 + k * 0.07;
            w.warn(tx, tz, 0.75, t, 'fire');
            w.later(t, () => w.erupt(tx, tz, dmg));
          }
        }
        w.sfx('pyre', this.x, this.z, 1);
      });
    } else if (this.pattern === 'blink') {
      dur = 0.9;
      this.alpha = this.t < 0.45 ? (Math.floor(this.t * 30) % 2 ? 0.2 : 0.8) : 1;
      if (this.fired === 0 && this.t > 0.45) {
        this.fired = 1;
        const room = this.roomRef(w);
        if (room) {
          for (let i = 0; i < 20; i++) {
            const q = room.cells[Math.floor(Math.random() * room.cells.length)];
            const nx = ((q % w.level.w) + 0.5) * CELL;
            const nz = (Math.floor(q / w.level.w) + 0.5) * CELL;
            if (Math.hypot(nx - w.px, nz - w.pz) < 8 || !w.level.free(nx, nz, 1.3)) continue;
            this.x = nx;
            this.z = nz;
            break;
          }
        }
        w.fx.glitch(this.x, this.z, 5.5, [1.0, 0.4, 0.7], 0.7);
        w.sfx('teleport', this.x, this.z, 1);
        ring(w, this.x, chestY, this.z, 20, Math.random() * TAU, { speed: 5 + hard, dmg, color: 5 }, 2, 3, r0);
      }
    }
    if (this.t >= dur) {
      w.bossBeam(false, 0, 0, 0, 0, 0, false);
      if (this.pattern === 'sweep') this.strafe = -this.strafe;
      this.setState('chase');
      this.cd = (1.3 + Math.random() * 1.1) * (1 - this.phase * 0.18) * (1.15 - hard * 0.3);
    }
  }

  private talosDur = 1;
  private marks: number[] = [];
  private laneLen = 0;

  /**
   * Talos's forge attacks. Each one shows a body telegraph (raised fists, open
   * furnace, lowered horns, fists to the floor) plus ground marks that are
   * locked in before anything lands. Returns false for shared patterns (quake).
   */
  private forge(w: FoeWorld, dt: number, dmg: number, toP: number, ox: number, oz: number, chestY: number,
    at: (time: number, fn: () => void) => void): boolean {
    const p = this.pattern;
    if (p === 'hammer') {
      // Twin Hammerfall: marks lock at 0.3 s, fists land on them a full second later.
      this.talosDur = TALOS_HAMMER_HIT + 0.85;
      const marks = this.marks;
      at(0.3, () => {
        marks.length = 0;
        const lead = this.phase >= 1 ? 0.8 : 0;
        const spots = [[w.px, w.pz], [w.px + w.pvx * lead, w.pz + w.pvz * lead]];
        if (this.phase >= 1 && Math.hypot(spots[1][0] - w.px, spots[1][1] - w.pz) < 3) {
          spots[1][0] = w.px - Math.sin(toP) * 3.4 * this.strafe;
          spots[1][1] = w.pz + Math.cos(toP) * 3.4 * this.strafe;
        }
        for (const [x, z] of spots.slice(0, this.phase >= 1 ? 2 : 1)) {
          if (!w.level.free(x, z, 0.1)) continue;
          marks.push(x, z);
          w.warn(x, z, 1.6, TALOS_HAMMER_HIT - 0.3, 'fire');
        }
        w.sfx('quake_rise', this.x, this.z, 1);
      });
      at(TALOS_HAMMER_HIT, () => {
        for (let i = 0; i + 1 < marks.length; i += 2) {
          const x = marks[i],
            z = marks[i + 1];
          w.burst(x, z, dmg + 6);
          w.fx.explode(x, 0.1, z, { r: 1.3, burn: 2.2, foes: false, shake: 0.016 });
          ring(w, x, 0.6, z, 10 + 2 * this.phase, Math.random() * TAU, { speed: 3.8, dmg: dmg * 0.6, color: 2, r: 0.2 }, 2, 2, 0.8);
        }
        w.sfx('quake', this.x, this.z, 1);
      });
    } else if (p === 'furnace') {
      // Furnace Breath: doors open and the heart swells, then three molten
      // fans sweep out with a gap that alternates sides.
      this.talosDur = 2.4;
      at(0.1, () => w.sfx('pyre', this.x, this.z, 1));
      at(TALOS_FURNACE_LOCK - 0.1, () => (this.beamA = toP));
      for (let i = 0; i < 3; i++)
        at(TALOS_FURNACE_LOCK + 0.4 * i, () => {
          const count = 6 + this.phase;
          const gap = i === 1 ? 2 : -2;
          for (let n = -count; n <= count; n++) {
            if (Math.abs(n - gap) <= 1) continue;
            w.bullet(ox, chestY - 0.1, oz, this.beamA + n * 0.15,
              { speed: 5 + i * 0.8, accel: 1.2, maxSpeed: 9.5, dmg, color: i === 1 ? 1 : 0, kind: 'slug', r: 0.26 });
          }
          w.sfx('fire_burst', this.x, this.z, 1);
        });
    } else if (p === 'slag') {
      // Slag Rain: each hurled lump marks its landing spot for its whole flight.
      this.talosDur = TALOS_SLAG[TALOS_SLAG.length - 1] + 0.9;
      const flight = 1.15;
      TALOS_SLAG.forEach((tv, i) =>
        at(tv, () => {
          const n = 1 + (this.phase >= 1 ? 1 : 0) + (this.phase >= 2 ? 1 : 0);
          for (let k = 0; k < n; k++) {
            const a = Math.random() * TAU;
            const d = k === 0 ? 0 : 2.2 + Math.random() * 2.8;
            const tx = w.px + w.pvx * 0.5 + Math.cos(a) * d;
            const tz = w.pz + w.pvz * 0.5 + Math.sin(a) * d;
            if (!w.level.free(tx, tz, 0.2) || Math.hypot(tx - this.x, tz - this.z) < 2) continue;
            const hx = this.x + Math.cos(toP + (i % 2 ? 0.9 : -0.9)) * 1.4;
            const hz = this.z + Math.sin(toP + (i % 2 ? 0.9 : -0.9)) * 1.4;
            const far = Math.max(1, Math.hypot(tx - hx, tz - hz));
            w.warn(tx, tz, 1.1, flight, 'fire');
            w.bullet(hx, chestY + 0.8, hz, Math.atan2(tz - hz, tx - hx), {
              speed: far / flight, dmg, color: 2, kind: 'slug', r: 0.32, lob: 3.8, life: flight + 1,
              burst: { at: flight, n: 6 + this.phase * 2, speed: 3.6, r: 0.17, dmg: dmg * 0.5, color: 0 },
            });
            w.later(flight, () => w.erupt(tx, tz, dmg));
          }
          w.sfx('ox_shot', this.x, this.z, 0.9);
        }),
      );
    } else if (p === 'rush') {
      // Bull Rush: horns lowered, lane of fire marks, then a straight charge
      // that scorches the floor behind it and shatters on a wall.
      const wind = TALOS_RUSH_WIND;
      this.talosDur = wind + TALOS_RUSH_RUN + 0.75;
      if (this.t < wind) {
        if (this.t < wind - 0.35) this.beamA = toP;
        this.face = this.beamA;
        this.pose = 0;
        this.pose2 = 0;
        this.spinT = 0;
        at(0.05, () => w.sfx('boss_wail', this.x, this.z, 0.8));
        at(wind - 0.35, () => {
          const ca = Math.cos(this.beamA),
            sa = Math.sin(this.beamA);
          this.laneLen = 0;
          for (let d = this.radius + 0.6; d < 17; d += 1.3) {
            const x = this.x + ca * d,
              z = this.z + sa * d;
            if (!w.level.free(x, z, this.radius * 0.8)) break;
            this.laneLen = d;
            w.warn(x, z, 1.2, 0.35 + d * 0.035, 'fire');
          }
        });
        return true;
      }
      this.face = this.beamA;
      const ca = Math.cos(this.beamA),
        sa = Math.sin(this.beamA);
      if (this.pose2 === 0 && this.t < wind + TALOS_RUSH_RUN) {
        const sp = 15 + this.phase * 1.5;
        const want = sp * dt;
        const x0 = this.x,
          z0 = this.z;
        this.moveBy(w, ca * want, sa * want);
        const moved = (this.x - x0) * ca + (this.z - z0) * sa;
        this.pose = Math.min(1, this.pose + dt * 8);
        this.spinT += moved;
        this.laneLen -= moved;
        if (Math.random() < dt * 20) w.fx.dust(this.x - ca, this.z - sa, 1, 0.4, 2.2, -ca, -sa);
        while (this.spinT > 1.5) {
          this.spinT -= 1.5;
          const tx = this.x - ca * 1.2,
            tz = this.z - sa * 1.2;
          w.warn(tx, tz, 0.8, 0.5, 'fire');
          w.later(0.5, () => w.erupt(tx, tz, dmg * 0.7));
        }
        if (!this.struck && Math.hypot(w.px - this.x, w.pz - this.z) < this.radius + 0.7) {
          this.struck = true;
          w.hurtPlayer(dmg + 9, this.x - ca, this.z - sa);
        }
        if (moved < want * 0.45 || this.laneLen < -1.5) {
          this.pose2 = 1;
          w.crash(this.x + ca * this.radius, this.z + sa * this.radius, this.beamA);
          w.fx.shake(0.014, 0.45);
          ring(w, this.x, 0.8, this.z, 14 + this.phase * 4, Math.random() * TAU, { speed: 4.2, dmg: dmg * 0.7, color: 2, r: 0.22 }, 2, 3, 1.2);
        }
      } else {
        this.pose = Math.max(0, this.pose - dt * 3);
        if (this.pose2 === 0) this.pose2 = 0.001;
      }
    } else if (p === 'forge') {
      // Anvil Cross: fists hit the floor and lines of eruptions run outward;
      // in later phases a second cross fills the gaps of the first.
      this.talosDur = talosForgeDur(this.phase);
      const arms = this.phase >= 1 ? 5 : 4;
      const waves = this.phase >= 1 ? 2 : 1;
      for (let v = 0; v < waves; v++)
        at(0.45 + v, () => {
          if (v === 0) this.beamA = toP;
          for (let i = 0; i < arms; i++) {
            const a = this.beamA + ((i + v * 0.5) * TAU) / arms;
            for (let k = 1; k <= 9; k++) {
              const d = 1.9 + k * 1.3;
              const tx = this.x + Math.cos(a) * d,
                tz = this.z + Math.sin(a) * d;
              if (!w.level.free(tx, tz, 0.1)) break;
              const tw = 0.55 + k * 0.08;
              w.warn(tx, tz, 0.8, tw, 'fire');
              w.later(tw, () => w.erupt(tx, tz, dmg));
            }
          }
          w.fx.shake(0.01, 0.3);
          w.sfx(v === 0 ? 'quake' : 'pyre', this.x, this.z, 1);
        });
    } else return false;
    return true;
  }

  private roomRef(w: FoeWorld): Room | undefined {
    return w.level.rooms[this.room];
  }

  private summon(w: FoeWorld) {
    const room = this.roomRef(w);
    if (!room) return;
    const kinds: EnemyKind[] = this.poseidon ? ['medusa', 'manta', 'skitter']
      : this.phase >= 2 ? ['doll', 'doll', 'skitter'] : ['skitter', 'skitter', 'skitter'];
    if (w.depth >= 6) kinds.push(this.phase >= 2 ? 'warden' : 'skitter');
    let made = 0;
    for (let i = 0; i < 40 && made < kinds.length; i++) {
      const q = room.cells[Math.floor(Math.random() * room.cells.length)];
      const nx = ((q % w.level.w) + 0.5) * CELL;
      const nz = (Math.floor(q / w.level.w) + 0.5) * CELL;
      if (Math.hypot(nx - w.px, nz - w.pz) < 6 || !w.level.free(nx, nz, 0.6)) continue;
      if (w.spawnFoe(kinds[made], nx, nz, this.room)) made++;
    }
  }
}

const rayTmp = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, what: 'none' as const } as import('../world/level').RayHit;
