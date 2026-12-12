import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rememberDismissed, showRotateHint, wasDismissed } from '../src/ui/rotate.ts';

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

// Browsers with site data blocked throw SecurityError on any sessionStorage access; the hint must not stop the boot.
const blocked = () => {
  throw new Error('SecurityError: storage is blocked');
};
const brokenStore = { getItem: blocked, setItem: blocked } as unknown as Storage;

test('blocked storage reads as not dismissed', () => {
  assert.equal(wasDismissed(blocked), false);
  assert.equal(wasDismissed(() => brokenStore), false);
});

test('remembering a dismissal with blocked storage does not throw', () => {
  assert.doesNotThrow(() => rememberDismissed(blocked));
  assert.doesNotThrow(() => rememberDismissed(() => brokenStore));
});

test('a working store remembers the dismissal', () => {
  const m = new Map<string, string>();
  const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
  assert.equal(wasDismissed(() => store), false);
  rememberDismissed(() => store);
  assert.equal(wasDismissed(() => store), true);
});
