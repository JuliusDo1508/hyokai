// Which input device the player is using right now. Kept free of DOM code so it can be unit-tested.
//
// The bug this replaces: once a key press or a gamepad switched the device away from touch, the touch
// layer was hidden, and a hidden layer never receives the touch that would switch it back. Now every
// touch anywhere on the page reports here first (a window listener), so touch always wins its device back.
// Browsers also fire a fake mousedown right after a tap; those must not flip the device to mouse.

export type Device = 'mouse' | 'touch' | 'pad';

export type DeviceEvent =
  | { kind: 'key' }
  | { kind: 'pad' }
  | { kind: 'mouse'; t: number }
  | { kind: 'pointer'; pointerType: string; t: number };

/** A mousedown this soon after a touch (ms) is the browser's compatibility event, not a real mouse. */
export const COMPAT_MOUSE_MS = 800;

export class DeviceTracker {
  device: Device;
  private lastTouch = -Infinity;

  constructor(initial: Device) {
    this.device = initial;
  }

  /** True when a mouse event at time t is the fake one that follows a tap. */
  ignoresMouse(t: number): boolean {
    return t - this.lastTouch < COMPAT_MOUSE_MS;
  }

  /** Feed one input event; returns the device after it. */
  see(e: DeviceEvent): Device {
    switch (e.kind) {
      case 'key':
        this.device = 'mouse';
        break;
      case 'pad':
        this.device = 'pad';
        break;
      case 'mouse':
        if (!this.ignoresMouse(e.t)) this.device = 'mouse';
        break;
      case 'pointer':
        if (e.pointerType === 'touch' || e.pointerType === 'pen') {
          this.device = 'touch';
          this.lastTouch = e.t;
        }
        break;
    }
    return this.device;
  }
}
