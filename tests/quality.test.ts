import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CoopLoad, qualityFor } from '../src/render/quality.ts';

test('battery preset turns the reflection pass and MSAA off', () => {
  const q = qualityFor('lite', true);
  assert.equal(q.reflections, false);
  assert.equal(q.msaa, 0);
  assert.equal(q.half, true);
  assert.ok(q.scale < qualityFor('low', true).scale);
});

test('auto on a touch screen is the fast preset, on desktop the full one', () => {
  assert.deepEqual(qualityFor('auto', true), qualityFor('low', false));
  assert.deepEqual(qualityFor('auto', false), qualityFor('high', false));
});

test('every preset except battery keeps reflections', () => {
  for (const p of ['auto', 'low', 'high'] as const) assert.equal(qualityFor(p, true).reflections, true, p);
});

test('co-op sheds render work on sustained stalls and restores it after recovery', () => {
  const load = new CoopLoad();
  assert.equal(load.update(1.2,true),false);
  for (let i=0; i<120; i++) assert.equal(load.update(1/30,true),false);
  for (let i=0; i<4; i++) load.update(0.4,true);
  assert.equal(load.active,true);
  for (let i=0; i<280; i++) assert.equal(load.update(1/60,true),true);
  for (let i=0; i<120; i++) load.update(1/60,true);
  assert.equal(load.active,false);
  for (let i=0; i<5; i++) load.update(0.08,true);
  assert.equal(load.active,true);
  assert.equal(load.update(1/60,false),false);
  for (let i=0; i<8; i++) assert.equal(load.update(0.5,false),false);
});
