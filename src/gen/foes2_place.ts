// Where the foes2 kinds appear. A separate pass with its own seeded random stream, run on a finished
// floor, so the layout, props and every other spawn of a floor stay exactly what they were.
import { Rng, hashSeed } from '../core/rng';
import { C, CELL, type EnemyKind, type FloorPlan, type Room, type Spawn } from '../world/types';

type New = 'mimic' | 'kani' | 'moray' | 'tako' | 'siren';
/** the floor each kind first appears on */
export const INTRO: Record<New, number> = { mimic: 1, kani: 2, moray: 3, tako: 4, siren: 5 };
const COST: Record<Exclude<New, 'mimic'>, number> = { kani: 4, moray: 4, tako: 3, siren: 3 };
const WEIGHT: Record<Exclude<New, 'mimic'>, number> = { kani: 1.4, moray: 0.8, tako: 0.9, siren: 0.6 };
const NEW = new Set<EnemyKind>(['mimic', 'kani', 'moray', 'tako', 'siren']);

/** chance that an ordinary spawn is swapped for one of the new kinds */
export const swapChance = (depth: number) => 0.07 + 0.012 * depth;

const fighting = (r: Room) => r.waves.length > 0 && r.kind !== 'start' && r.kind !== 'loot' && r.kind !== 'boss' && r.kind !== 'corridor';

export function foes2Pass(plan: FloorPlan, seed: number, depth: number, cost: (k: EnemyKind) => number) {
  const rng = new Rng(hashSeed(seed, depth, 0xf0e5));
  const W = plan.w;
  const open = (x: number, z: number, room: number) => {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    if (cx < 1 || cz < 1 || cx >= W - 1 || cz >= plan.h - 1) return false;
    const q = cz * W + cx;
    return plan.cell[q] === C.Open && plan.region[q] === room;
  };
  const partner = (s: Spawn, room: number): Spawn => {
    for (const [ox, oz] of [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6], [1.2, 1.2], [-1.2, -1.2]]) {
      if (open(s.x + ox, s.z + oz, room)) return { kind: 'moray', x: s.x + ox, z: s.z + oz, elite: s.elite };
    }
    return { kind: 'moray', x: s.x, z: s.z, elite: s.elite };
  };
  const eligible = (room: Room, wi: number, i: number, s: Spawn) =>
    !s.courier && !NEW.has(s.kind) && s.kind !== 'sentry' && s.kind !== 'matriarch' && !(room.trial && wi === 0 && i === 0);
  const unlocked = (Object.keys(COST) as (keyof typeof COST)[]).filter((k) => depth >= INTRO[k]);
  const placed = new Map<EnemyKind, number>();
  const swap = (room: Room, wave: Spawn[], i: number, k: keyof typeof COST) => {
    const s = wave[i];
    s.kind = k;
    if (k === 'moray') wave.splice(i + 1, 0, partner(s, room.id));
    placed.set(k, (placed.get(k) ?? 0) + 1);
  };
  const rooms = plan.rooms.filter(fighting);

  if (unlocked.length) {
    const p = swapChance(depth);
    for (const room of rooms) {
      room.waves.forEach((wave, wi) => {
        for (let i = 0; i < wave.length; i++) {
          const s = wave[i];
          if (!eligible(room, wi, i, s) || !rng.chance(p)) continue;
          const k = rng.weighted(unlocked, unlocked.map((u) => WEIGHT[u] * (INTRO[u] === depth ? 1.4 : 1)));
          if (COST[k] > cost(s.kind) + 1.5) continue;
          if (k === 'siren' && (wave.length < 3 || wave.some((o) => o.kind === 'siren'))) continue;
          swap(room, wave, i, k);
          if (k === 'moray') i++;
        }
      });
    }
    // A kind's first floor always shows it at least once, in the biggest ordinary fight.
    for (const k of unlocked) {
      if (INTRO[k] !== depth || placed.get(k)) continue;
      const order = rooms
        .filter((r) => !r.hold)
        .sort((a, b) => b.waves.reduce((n, w) => n + w.length, 0) - a.waves.reduce((n, w) => n + w.length, 0));
      done: for (const room of order) {
        for (let wi = 0; wi < room.waves.length; wi++) {
          const wave = room.waves[wi];
          if (k === 'siren' && wave.length < 3) continue;
          for (let i = wave.length - 1; i >= 0; i--) {
            if (!eligible(room, wi, i, wave[i])) continue;
            swap(room, wave, i, k);
            break done;
          }
        }
      }
    }
  }

  // Mimics: 0-2 of a fighting room's terracotta urns are not urns.
  if (depth >= INTRO.mimic) {
    const take = new Set<object>();
    for (const room of rooms) {
      const n = rng.weighted([0, 1, 2], depth <= 1 ? [0.65, 0.3, 0.05] : [0.5, 0.38, 0.12]);
      if (!n) continue;
      const urns = plan.props.filter((p) => p.key === 'amphora' && p.v === 1 && !p.wall && !p.fixed && open(p.x, p.z, room.id));
      for (const u of rng.shuffle(urns).slice(0, n)) {
        take.add(u);
        (room.mimics ??= []).push({ kind: 'mimic', x: u.x, z: u.z, face: Math.PI / 2 - (u.rot ?? 0) });
      }
    }
    // Their first floor always has one, if any fighting room has an urn to hide among.
    if (depth === INTRO.mimic && !take.size) {
      for (const room of rng.shuffle([...rooms])) {
        const urns = plan.props.filter((p) => p.key === 'amphora' && p.v === 1 && !p.wall && !p.fixed && open(p.x, p.z, room.id));
        if (!urns.length) continue;
        const u = rng.pick(urns);
        take.add(u);
        (room.mimics ??= []).push({ kind: 'mimic', x: u.x, z: u.z, face: Math.PI / 2 - (u.rot ?? 0) });
        break;
      }
    }
    if (take.size) plan.props = plan.props.filter((p) => !take.has(p));
  }
  return placed;
}
