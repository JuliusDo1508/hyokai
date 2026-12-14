// Picture presets. AUTO picks FAST on touch screens (phones) and SHARP elsewhere; BATTERY is for long
// sessions on a phone: it skips the planar-reflection pass (the scene is otherwise drawn twice) and MSAA.
import type { Quality } from './renderer';

export type Preset = 'auto' | 'lite' | 'low' | 'high';

export function qualityFor(preset: Preset, coarse: boolean): Quality {
  if (preset === 'lite') return { half: true, scale: 0.6, maxDpr: 2, reflections: false, reflScale: 0.35, msaa: 0 };
  if (preset === 'low' || (preset === 'auto' && coarse)) return { half: true, scale: 0.72, maxDpr: 2, reflections: true, reflScale: 0.35, msaa: 2 };
  return { half: false, scale: 1, maxDpr: 2, reflections: true, reflScale: 0.5, msaa: 4 };
}

// A single floor-load hitch isn't evidence of a slow GPU. Repeated stalls
// starve the same browser thread that receives co-op inputs and snapshots.
export class CoopLoad {
  private slow = 0;
  private recovered = 0;
  active = false;

  update(seconds: number, enabled: boolean) {
    if (!enabled) {
      this.slow = this.recovered = 0;
      this.active = false;
    } else if (this.active) {
      this.recovered = seconds < 1 / 48 ? this.recovered + seconds : Math.max(0, this.recovered - 0.2);
      if (this.recovered >= 6) {
        this.slow = this.recovered = 0;
        this.active = false;
      }
    } else {
      this.slow = seconds > 1 / 15 ? this.slow + 1 : Math.max(0, this.slow - 2);
      if (this.slow >= 4) this.active = true;
    }
    return this.active;
  }
}
