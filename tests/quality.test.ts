import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qualityFor } from '../src/render/quality.ts';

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
