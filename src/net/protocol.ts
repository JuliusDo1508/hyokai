import type { GunId } from '../data/defs';
import type { GameInput } from '../game/game';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => alphabet[n & 31]).join('');
export const validCode = (v: unknown): v is string => typeof v === 'string' && /^[A-HJ-NP-Z2-9]{5}$/.test(v);
export const cleanName = (v: unknown) =>
  typeof v === 'string'
    ? v
        .replace(/[^a-zA-Z0-9 _-]/g, '')
        .trim()
        .slice(0, 16)
    : '';
export type Seat = { slot: number; name: string; diver?: import('../data/divers').DiverId; arm?: GunId; vows?: import('../game/shrine').Ranks };
export type Listing = { code: string; name: string; count: number; max: number; started: boolean };

export function validListing(v: Partial<Listing> | null): v is Listing {
  return (
    !!v &&
    validCode(v.code) &&
    !!cleanName(v.name) &&
    cleanName(v.name) === v.name &&
    (v.max === 2 || v.max === 3) &&
    Number.isInteger(v.count) &&
    v.count! > 0 &&
    v.count! <= v.max &&
    typeof v.started === 'boolean'
  );
}

// Stable indices on the wire. The UI can reorder its shortcuts independently.
const weapons: (GunId | null)[] = [null, 'hornet', 'kestrel', 'breaker', 'lance', 'glaive', 'sun', 'moon'];
const scale = (x: number, k: number) => Math.round(Math.max(-1, Math.min(1, x)) * k);

// Send ground-plane offsets, never screen coordinates. A single packet holds every edge
// accumulated since the last send, independently of rendering or host tick frequency.
export function encodeInput(i: GameInput, seq: number, ax: number, az: number) {
  const bytes = new Uint8Array(12);
  const d = new DataView(bytes.buffer);
  d.setUint16(0, seq);
  d.setInt8(2, scale(i.mx, 127));
  d.setInt8(3, scale(i.my, 127));
  d.setInt16(4, scale(ax / 32, 32767));
  d.setInt16(6, scale(az / 32, 32767));
  bytes[8] = +i.fire | (+i.dash << 1) | (+i.reload << 2) | (+!!i.arc << 3) | (+!!i.flare << 4) | (+!!i.over << 5) | (+!!i.pact << 6);
  bytes[9] = weapons.indexOf(i.weapon);
  d.setInt8(10, Math.sign(i.cycle));
  bytes[11] = scale(i.assist, 100);
  return bytes;
}

export function decodeInput(bytes: Uint8Array) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== 12) return null;
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const bits = bytes[8];
  if (bits > 127 || bytes[9] >= weapons.length || Math.abs(d.getInt8(10)) > 1 || bytes[11] > 100) return null;
  const input: GameInput = {
    mx: d.getInt8(2) / 127,
    my: d.getInt8(3) / 127,
    dyaw: 0,
    dpitch: 0,
    aim: { kind: 'world', x: (d.getInt16(4) * 32) / 32767, y: (d.getInt16(6) * 32) / 32767 },
    fire: !!(bits & 1),
    dash: !!(bits & 2),
    reload: !!(bits & 4),
    arc: !!(bits & 8),
    flare: !!(bits & 16),
    over: !!(bits & 32),
    pact: !!(bits & 64),
    weapon: weapons[bytes[9]],
    cycle: d.getInt8(10),
    assist: bytes[11] / 100,
    autoFire: false,
  };
  return { seq: d.getUint16(0), input };
}

export function mergeEdges(now: GameInput, pending?: GameInput): GameInput {
  if (!pending) return now;
  return {
    ...now,
    dash: now.dash || pending.dash,
    reload: now.reload || pending.reload,
    arc: now.arc || pending.arc,
    flare: now.flare || pending.flare,
    over: now.over || pending.over,
    pact: now.pact || pending.pact,
    fire: now.fire || pending.fire,
    cycle: now.cycle || pending.cycle,
    weapon: now.weapon ?? pending.weapon,
  };
}
