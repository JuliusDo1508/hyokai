// Picture presets. AUTO picks FAST on touch screens (phones) and SHARP elsewhere; BATTERY is for long
// sessions on a phone: it skips the planar-reflection pass (the scene is otherwise drawn twice) and MSAA.
import type { Quality } from './renderer';

export type Preset = 'auto' | 'lite' | 'low' | 'high';

export function qualityFor(preset: Preset, coarse: boolean): Quality {
  if (preset === 'lite') return { half: true, scale: 0.6, maxDpr: 2, reflections: false, reflScale: 0.35, msaa: 0 };
  if (preset === 'low' || (preset === 'auto' && coarse)) return { half: true, scale: 0.72, maxDpr: 2, reflections: true, reflScale: 0.35, msaa: 2 };
  return { half: false, scale: 1, maxDpr: 2, reflections: true, reflScale: 0.5, msaa: 4 };
}
