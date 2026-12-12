import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelKind, skinKey, variantKeys } from '../src/render/skins.ts';

test('each later zone lists variants of the three common foes, the market none', () => {
  assert.deepEqual(variantKeys('transit'), ['skitter@transit', 'warden@transit', 'kite@transit']);
  assert.equal(variantKeys('core').length, 3);
  assert.deepEqual(variantKeys('market'), []);
  assert.deepEqual(variantKeys(undefined), []);
});

test('a variant key reads back its base kind', () => {
  assert.equal(modelKind('warden@labs'), 'warden');
  assert.equal(modelKind('pk_health'), 'pk_health');
});

test('a foe uses its zone variant only once that model has loaded', () => {
  const loaded = new Set(['skitter@hydro']);
  const has = (k: string) => loaded.has(k);
  assert.equal(skinKey('skitter', 'hydro', has), 'skitter@hydro');
  assert.equal(skinKey('warden', 'hydro', has), 'warden');
  assert.equal(skinKey('ox', 'hydro', has), 'ox');
  assert.equal(skinKey('skitter', undefined, has), 'skitter');
});
