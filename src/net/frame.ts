import { VOWS } from '../game/shrine';
import { BLESSINGS } from '../data/myths';
import { CASTS } from '../game/myths';
import { FOES, GUN_ORDER, IMPLANTS, RELICS, TRIALS } from '../data/defs';
import { BOOSTS, PICK_TEXT, type Game } from '../game/game';
import { Foe } from '../game/foes';
import type { Player } from '../game/player';
import type { EnemyKind, PickupKind } from '../world/types';
import { Reader, Writer, readPose, writePose } from './codec';

const kinds = Object.keys(FOES) as EnemyKind[];
const upgrades = [...IMPLANTS, ...RELICS, ...Object.values(TRIALS), ...BLESSINGS];
const items = Object.keys(PICK_TEXT) as PickupKind[];
const states = ['spawn', 'idle', 'chase', 'attack', 'hit', 'dead', 'blink', 'dig'] as const;
const modes = ['play', 'lift', 'dead', 'won'] as const;
const guns = ['ready', 'reload', 'lower', 'raise'] as const;
const boosts = [null, ...BOOSTS] as const;
const shots = ['orb', 'bolt', 'needle', 'slug'] as const;
const rooms = ['idle', 'locked', 'clear'] as const;
const roomEvents = ['', 'storm', 'swarm', 'champion', 'blitz'] as const;
const playerFields = [
  'vx',
  'vz',
  'maxHp',
  'armor',
  'dashT',
  'dashCd',
  'dashX',
  'dashZ',
  'ghostT',
  'hurtT',
  'aimOff',
  'aimHold',
  'gunT',
  'fireT',
  'fireDur',
  'kick',
  'muzzle',
  'od',
  'arcCd',
  'flareCd',
  'pactCd',
  'swing',
  'comboT',
  'boostT',
  'downT',
  'reviveT',
  'pickFlash',
  'whiteFlash',
  'grabT',
  'grabX',
  'grabZ',
  'grabCd',
  'slowT',
] as const;
const foeFields = [
  'y',
  'face',
  'hp',
  'maxHp',
  'scale',
  'flash',
  't',
  'fired',
  'walkPh',
  'moveSp',
  'punch',
  'pose',
  'pose2',
  'under',
  'spin',
  'strafe',
  'beamA',
  'phase',
  'alpha',
  'stunT',
  'lx',
  'lz',
  'tx',
  'tz',
  'kbx',
  'kbz',
  'shield',
] as const;
/** foes whose current move is named by `pattern` */
const patterned = new Set<EnemyKind>(['matriarch', 'brood', 'kani', 'mimic', 'moray', 'tako', 'siren']);
const stats = ['kills', 'shots', 'hits', 'time', 'damage', 'floors', 'score', 'chain'] as const;
const beam = ['x', 'y', 'z', 'a', 'len'] as const;

function put<K extends string>(w: Writer, obj: Record<K, number>, fields: readonly K[]) {
  for (const key of fields) w.int(obj[key] * 100);
}
function get<K extends string>(r: Reader, obj: Record<K, number>, fields: readonly K[]) {
  for (const key of fields) obj[key] = r.num();
}

function writeDiver(w: Writer, p: Player, ack: number) {
  writePose(w, p);
  w.int(ack);
  for (const vow of VOWS) w.int(p.vows[vow.id]);
  w.int(p.breathSpent);
  put(w, p, playerFields);
  w.int(GUN_ORDER.indexOf(p.gun));
  w.int(guns.indexOf(p.gunState));
  w.int(boosts.indexOf(p.boost));
  for (const gun of GUN_ORDER) w.int(p.guns.has(gun) ? p.mag[gun] : -1);
  w.int(p.ammo.bullets);
  w.int(p.ammo.shells);
  w.int(p.ammo.cells);
  for (const imp of upgrades) w.int(p.imp(imp.id));
}

export type MoveReplica = (obj: { x: number; z: number }, x: number, z: number, ack?: number) => void;

function readDiver(r: Reader, g: Game, move: MoveReplica) {
  const pose = readPose(r);
  const p = g.players.find((other) => other.slot === pose.slot);
  if (!p) throw Error('Diver left');
  const ack = r.int();
  for (const vow of VOWS) p.vows[vow.id]=r.count(vow.costs.length);
  p.breathSpent=r.count(1);
  const local = p === g.local;
  if (!local || !p.alive) p.yaw = pose.yaw;
  p.hp = pose.hp;
  p.alive = p.hp > 0;
  get(r, p, playerFields);
  move(p, pose.x, pose.z, local ? ack : undefined);
  p.gun = r.one(GUN_ORDER);
  p.gunState = r.one(guns);
  p.boost = r.one(boosts);
  p.guns.clear();
  for (const gun of GUN_ORDER) {
    const mag = r.int();
    if (mag >= 0) p.guns.add(gun);
    p.mag[gun] = Math.max(0, mag);
  }
  p.ammo.bullets = r.int();
  p.ammo.shells = r.int();
  p.ammo.cells = r.int();
  for (const imp of upgrades) p.implants[imp.id] = r.count(255);
}

// Foes and pickups have append-only floor indices. Dormant foes are already
// present from the seed. Periodic full frames also correct random swarm offsets.
function writeFoes(w: Writer, g: Game, full: boolean) {
  w.int(g.foes.length);
  for (const f of g.foes) {
    if (!full && f.state === 'idle' && !f.awake) {
      w.int(0);
      continue;
    }
    if (!f.alive && f.deadT > 2) {
      w.int(1);
      continue;
    }
    w.int(2 + kinds.indexOf(f.kind));
    w.int(f.room);
    w.int(+f.elite | (+f.awake << 1) | (+f.champion << 2) | (+f.courier << 3) | (+f.moving << 4) | (+f.dormant << 5));
    w.int(states.indexOf(f.state));
    w.numbers(f.x, f.z);
    put(w, f, foeFields);
    if (patterned.has(f.kind)) w.text(f.pattern);
  }
}

function readFoes(r: Reader, g: Game, move: MoveReplica) {
  const n = r.count(4096);
  for (let i = 0; i < n; i++) {
    const tag = r.count(kinds.length + 1);
    let f = g.foes[i];
    if (tag === 0 && f) continue;
    if (tag < 2) {
      if (!f) f = g.foes[i] = new Foe('gnat', 0, 0, 0, false, g.depth);
      f.state = 'dead';
      f.hp = 0;
      f.deadT = 10;
      continue;
    }
    const kind = kinds[tag - 2],
      room = r.count(g.plan.rooms.length - 1),
      flags = r.int();
    const state = r.one(states),
      x = r.num(),
      z = r.num();
    if (!f || f.kind !== kind || f.room !== room) f = g.foes[i] = new Foe(kind, x, z, room, !!(flags & 1), g.depth);
    if (f.alive && state === 'dead') {
      f.deadT = 0;
      g.fx.sparks(x, f.cy, z, 0, 0.5, 0, 8, 6);
    }
    f.state = state;
    f.awake = !!(flags & 2);
    f.champion = !!(flags & 4);
    f.courier = !!(flags & 8);
    f.moving = !!(flags & 16);
    f.dormant = !!(flags & 32);
    get(r, f, foeFields);
    if (patterned.has(kind)) f.pattern = r.text();
    if (kind === 'matriarch') g.boss = f;
    if (f.courier) g.courier = f;
    move(f, x, z);
  }
  g.foes.length = n;
}

function writeBullets(w: Writer, g: Game) {
  w.int(g.bullets.count);
  for (const b of g.bullets.list) {
    w.int(b.id);
    w.numbers(b.x, b.z, b.y, b.r);
    w.int(Math.atan2(b.vz, b.vx) * 32);
    w.int(b.color | (shots.indexOf(b.kind) << 3) | (b.lob > 0 ? 32 : 0));
    if (b.lob > 0) w.numbers(b.tx, b.tz, b.age, b.burstAt);
  }
}

function readBullets(r: Reader, g: Game, move: MoveReplica) {
  const last = new Map(g.bullets.list.map((b) => [b.id, [b.x, b.z]]));
  g.bullets.clear();
  const count = r.count(700);
  for (let i = 0; i < count; i++) {
    const id = r.int(),
      x = r.num(),
      z = r.num(),
      y = r.num(),
      radius = r.num(),
      a = r.int() / 32,
      flags = r.count(63);
    const old = last.get(id);
    const b = g.bullets.spawn(old?.[0] ?? x, y, old?.[1] ?? z, a, {
      speed: 8,
      dmg: 0,
      color: flags & 7,
      kind: shots[(flags >> 3) & 3],
      r: radius,
    })!;
    b.id = id;
    b.age = 0.2;
    if (flags & 32) {
      b.lob = 1;
      b.tx = r.num();
      b.tz = r.num();
      b.age = r.num();
      b.burstAt = r.num();
    }
    move(b, x, z);
  }
}

function writeFloor(w: Writer, g: Game) {
  w.int(+g.liftOnline | (+g.keycard << 1) | (g.aboard << 2));
  w.int(g.gens);
  w.text(g.objective);
  for (const d of g.plan.doors) w.int(Math.round(d.open * 50) | (+d.locked << 6));
  for (const room of g.plan.rooms) {
    const i = room.id;
    w.int(rooms.indexOf(room.state) | (+!!room.seen << 2) | (roomEvents.indexOf(g.roomEv[i]) << 3));
    if (room.state === 'locked') {
      w.int(g.roomWave[i]);
      w.numbers(g.holdT[i], g.evT[i]);
    }
  }
  w.int(g.pickups.length);
  g.pickups.forEach((p, i) => {
    w.int(+p.taken);
    if (i >= g.plan.pickups.length) {
      w.int(items.indexOf(p.kind));
      w.numbers(p.x, p.z);
    }
  });
  const broken: number[] = [];
  g.plan.props.forEach((_, i) => {
    if (g.breakage.isBroken(i)) broken.push(i);
  });
  w.int(broken.length);
  for (const i of broken) w.int(i);
  for (const t of g.hazards.trains) {
    w.int(t.state);
    w.int(t.dir);
    w.numbers(t.head, t.t);
  }
  for (const v of g.hazards.vents) {
    w.int(+v.armed);
    w.numbers(v.t);
  }
  w.int(g.warns.length);
  for (const h of g.warns) {
    w.int(+(h.kind === 'fire'));
    w.numbers(h.x, h.z, h.r, h.t, h.life);
  }
  w.int(g.flares.length);
  for (const f of g.flares) w.numbers(f.x, f.y, f.z, f.vx, f.vy, f.vz);
  w.int(g.casts.length);
  for (const c of g.casts) {
    w.int(CASTS.indexOf(c.kind));
    w.int(c.owner.slot);
    w.numbers(c.x,c.z,c.tx,c.tz,c.age,c.life,c.size);
    w.int(c.stage);
  }
  w.int(g.fx.fires.length);
  for (const f of g.fx.fires) w.numbers(f.x, f.z, f.r, f.t, f.life);
  w.int(+g.beam.on | (+g.beam.warn << 1));
  if (g.beam.on) put(w, g.beam, beam);
}

function readFloor(r: Reader, g: Game) {
  const flags = r.int();
  g.liftOnline = !!(flags & 1);
  g.keycard = !!(flags & 2);
  g.aboard = flags >> 2;
  g.gens = r.int();
  g.objective = r.text();
  for (const d of g.plan.doors) {
    const f = r.int();
    d.open = (f & 63) / 50;
    d.locked = !!(f & 64);
  }
  for (const room of g.plan.rooms) {
    const i = room.id,
      f = r.int();
    room.state = rooms[f & 3];
    if (!room.seen && f & 4) {
      room.seen = true;
      for (const q of room.cells) g.level.seen[q] = 1;
    }
    g.roomEv[i] = roomEvents[f >> 3];
    if (room.state === 'locked') {
      g.roomWave[i] = r.int();
      g.holdT[i] = r.num();
      g.evT[i] = r.num();
    } else g.evT[i] = 0;
  }
  const count = r.count(4096);
  for (let i = 0; i < count; i++) {
    const taken = !!r.int();
    if (i < g.plan.pickups.length) g.pickups[i].taken = taken;
    else g.pickups[i] = { kind: r.one(items), x: r.num(), z: r.num(), taken, t: g.pickups[i]?.t ?? 0 };
  }
  g.pickups.length = count;
  for (let i = r.count(g.plan.props.length); i > 0; i--) g.breakage.remove(r.count(g.plan.props.length - 1));
  for (const t of g.hazards.trains) {
    t.state = r.one([0, 1, 2] as const);
    t.dir = r.int() > 0 ? 1 : -1;
    t.head = r.num();
    t.t = r.num();
  }
  for (const v of g.hazards.vents) {
    v.armed = !!r.int();
    v.t = r.num();
  }
  g.warns.length = 0;
  for (let i = r.count(90); i > 0; i--)
    g.warns.push({ kind: r.int() ? 'fire' : 'strike', x: r.num(), z: r.num(), r: r.num(), t: r.num(), life: r.num() });
  g.flares.length = 0;
  for (let i = r.count(12); i > 0; i--)
    g.flares.push({ owner: g.local, x: r.num(), y: r.num(), z: r.num(), vx: r.num(), vy: r.num(), vz: r.num(), t: 0 });
  g.casts.length = 0;
  for (let i = r.count(96); i > 0; i--) {
    const kind = r.one(CASTS), slot = r.count(2);
    const owner = g.players.find(p=>p.slot===slot) ?? g.local;
    g.casts.push({ kind,owner,x:r.num(),z:r.num(),tx:r.num(),tz:r.num(),age:r.num(),life:r.num(),size:r.num(),stage:r.count(10) });
  }
  const fires = r.count(10);
  for (let i = 0; i < fires; i++) {
    const prev = g.fx.fires[i];
    g.fx.fires[i] = {
      x: r.num(),
      z: r.num(),
      r: r.num(),
      t: r.num(),
      life: r.num(),
      owe: prev?.owe ?? 0,
      oweSmoke: prev?.oweSmoke ?? 0,
      tick: 0,
      foes: false,
    };
  }
  g.fx.fires.length = fires;
  const b = r.int();
  g.beam.on = !!(b & 1);
  g.beam.warn = !!(b & 2);
  if (g.beam.on) get(r, g.beam, beam);
}

export function encodeFrame(g: Game, acks: number[], full: boolean, events: unknown[]) {
  const w = new Writer();
  w.int(g.depth);
  w.int(modes.indexOf(g.mode));
  w.numbers(g.time, g.modeT, g.floorT, g.chainT);
  w.int(g.chain);
  put(w, g.stats, stats);
  w.int(g.score);
  w.int(g.players.length);
  for (const p of g.players) writeDiver(w, p, acks[p.slot]);
  writeFoes(w, g, full);
  writeBullets(w, g);
  writeFloor(w, g);
  w.text(JSON.stringify(events));
  return w.bytes();
}

export function readFrame(g: Game, bytes: Uint8Array, move: MoveReplica) {
  const r = new Reader(bytes);
  if (r.int() !== g.depth) return [];
  g.mode = r.one(modes);
  g.time = r.num();
  g.modeT = r.num();
  g.floorT = r.num();
  g.chainT = r.num();
  g.chain = r.int();
  get(r, g.stats, stats);
  g.score = r.int();
  if (r.count(3) !== g.players.length) return [];
  for (const _ of g.players) readDiver(r, g, move);
  readFoes(r, g, move);
  readBullets(r, g, move);
  readFloor(r, g);
  const events = JSON.parse(r.text());
  r.end();
  if (!Array.isArray(events)) throw Error('Invalid events');
  return events;
}
