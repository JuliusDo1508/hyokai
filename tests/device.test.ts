// Run: npm test  (Node's built-in runner; Node 24 runs TypeScript files directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMPAT_MOUSE_MS, DeviceTracker } from '../src/input/device.ts';

test('a touch after a key press brings touch back', () => {
  const d = new DeviceTracker('touch');
  assert.equal(d.see({ kind: 'key' }), 'mouse');
  assert.equal(d.see({ kind: 'pointer', pointerType: 'touch', t: 1000 }), 'touch');
});

test('a touch after a gamepad brings touch back', () => {
  const d = new DeviceTracker('touch');
  assert.equal(d.see({ kind: 'pad' }), 'pad');
  assert.equal(d.see({ kind: 'pointer', pointerType: 'touch', t: 50 }), 'touch');
});

test('a pen counts as touch', () => {
  const d = new DeviceTracker('mouse');
  assert.equal(d.see({ kind: 'pointer', pointerType: 'pen', t: 10 }), 'touch');
});

test('the fake mouse event a browser fires after a tap is ignored', () => {
  const d = new DeviceTracker('mouse');
  d.see({ kind: 'pointer', pointerType: 'touch', t: 1000 });
  assert.equal(d.see({ kind: 'mouse', t: 1000 + COMPAT_MOUSE_MS - 1 }), 'touch');
  assert.equal(d.ignoresMouse(1000 + COMPAT_MOUSE_MS - 1), true);
});

test('a real mouse click later switches to mouse', () => {
  const d = new DeviceTracker('touch');
  d.see({ kind: 'pointer', pointerType: 'touch', t: 1000 });
  assert.equal(d.see({ kind: 'mouse', t: 1000 + COMPAT_MOUSE_MS + 1 }), 'mouse');
});

test('a mouse pointer event alone does not change the device', () => {
  const d = new DeviceTracker('pad');
  assert.equal(d.see({ kind: 'pointer', pointerType: 'mouse', t: 5 }), 'pad');
});
