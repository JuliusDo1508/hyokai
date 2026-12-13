import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, decodeInput, encodeInput, mergeEdges, newCode, validCode, validListing } from '../src/net/protocol.ts';

test('five unambiguous uppercase characters, bounded lobby fields', () => {
  for (let i = 0; i < 500; i++) assert.match(newCode(), /^[A-HJ-NP-Z2-9]{5}$/);
  for (const invalid of ['IO012', '1AAAA', '0AAAA', 'OAAAA', 'IAAAA', 'abcde', 'ABCDEF', 'ABC']) assert.equal(validCode(invalid), false);
  const ad = { code: 'AB2D9', name: 'DIVER-99', count: 2, max: 3, started: false };
  assert.ok(validListing(ad));
  assert.equal(validListing({ ...ad, count: 4 }), false);
  assert.equal(validListing({ ...ad, name: '<b>' }), false);
  assert.equal(cleanName('   <KAI>   '), 'KAI');
});

test('input preserves movement, world-space aim, held fire and buffered actions', () => {
  const input = {
    mx: -0.3,
    my: 1,
    dyaw: 0,
    dpitch: 0,
    dash: true,
    fire: true,
    arc: true,
    over: true,
    pact: true,
    flare: false,
    weapon: 'lance' as const,
    cycle: -1,
    autoFire: false,
    assist: 0.75,
    reload: true,
  };
  const data = encodeInput(mergeEdges({ ...input, dash: false, pact: false, weapon: null }, input), 65535, 4.35, -9.2);
  assert.equal(data.length, 12);
  const packet = decodeInput(data)!;
  assert.equal(packet.seq, 65535);
  assert.ok(Math.abs(packet.input.mx - input.mx) < 0.01);
  assert.ok(Math.abs(packet.input.aim!.x - 4.35) < 0.001 && Math.abs(packet.input.aim!.y + 9.2) < 0.001);
  const { aim, ...rest } = packet.input;
  assert.deepEqual({ ...rest, mx: input.mx }, input);
  assert.equal(decodeInput(data.subarray(1)), null);
  for (const weapon of ['glaive','sun','moon'] as const) {
    const next = decodeInput(encodeInput({ ...input, weapon }, 1, 6, 3))!;
    assert.equal(next.input.weapon, weapon);
    assert.equal(next.input.pact, true);
  }
  data[8] = 128;
  assert.equal(decodeInput(data), null);
  data[8] = 0;
  data[9] = 32;
  assert.equal(decodeInput(data), null);
});

import { liftCount, rescue, recover } from '../src/game/team.ts';
import { Reader, Writer, readPose, writePose } from '../src/net/codec.ts';

test('snapshot round-trip is quantized, rejects truncation and invalid slots', () => {
  const w = new Writer();
  writePose(w, { slot: 2, x: 172.123, z: 0, yaw: -2.246, hp: 76.43 });
  w.text('B1 · LOCKDOWN');
  const bytes = w.bytes();
  const r = new Reader(bytes);
  assert.deepEqual(readPose(r), { slot: 2, x: 172.12, z: 0, yaw: -2.25, hp: 76.43 });
  assert.equal(r.text(), 'B1 · LOCKDOWN');
  r.end();
  assert.throws(() => readPose(new Reader(bytes.slice(0, 4))));
  bytes[0] = 10;
  assert.throws(() => readPose(new Reader(bytes)));
});

test('rescue requires continuous proximity, expiry waits for floor recovery and lift counts only survivors', () => {
  const p = { alive: false, x: 0, z: 0, hp: 0, maxHp: 100, downT: 0, reviveT: 0, ghostT: 0 };
  const q = { ...p, alive: true, x: 1 };
  const team = [p, q];
  assert.equal(rescue(p, team, 2), false);
  q.z = 5;
  rescue(p, team, 1);
  assert.equal(p.reviveT, 0);
  q.z = 0;
  const lift = () => liftCount(team, 0, 0, { x: -1, z: 0 });
  assert.equal(lift().ready, true);
  assert.equal(rescue(p, team, 3), true);
  assert.equal(p.hp, 30);
  assert.equal(lift().ready, true); // The sonar endpoint is the centre of the lift.
  p.x = -1;
  assert.equal(lift().ready, false);
  p.alive = false;
  p.downT = 29;
  assert.equal(rescue(p, team, 1), false);
  assert.equal(rescue(p, team, 3), false);
  recover(p, 0.5);
  assert.equal(p.hp, 50);
});

import { difficulty, waveSize } from '../src/game/difficulty.ts';

test('party difficulty scales health, boss health, wave size and fire cadence independently', () => {
  assert.deepEqual(difficulty(1), { health: 1, boss: 1, wave: 1, fire: 1 });
  assert.deepEqual(difficulty(2), { health: 1.6, boss: 1.7, wave: 1.35, fire: 1.1 });
  assert.deepEqual(difficulty(3), { health: 2.2, boss: 2.4, wave: 1.7, fire: 1.2 });
  assert.equal(waveSize(7, 1), 7);
  assert.equal(waveSize(7, 2), 9);
  assert.equal(waveSize(7, 3), 12);
  assert.equal(waveSize(30, 3), 40);
  assert.equal(waveSize(0, 3), 0);
});
