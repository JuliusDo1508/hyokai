import { test } from 'node:test';
import assert from 'node:assert/strict';
import { showRotateHint } from '../src/ui/rotate.ts';

test('portrait on a touch device shows the hint', () => {
  assert.equal(showRotateHint({ w: 390, h: 844, device: 'touch', dismissed: false }), true);
});

test('landscape hides the hint', () => {
  assert.equal(showRotateHint({ w: 844, h: 390, device: 'touch', dismissed: false }), false);
});

test('mouse and gamepad never see it', () => {
  assert.equal(showRotateHint({ w: 390, h: 844, device: 'mouse', dismissed: false }), false);
  assert.equal(showRotateHint({ w: 390, h: 844, device: 'pad', dismissed: false }), false);
});

test('once dismissed it stays hidden', () => {
  assert.equal(showRotateHint({ w: 390, h: 844, device: 'touch', dismissed: true }), false);
});
