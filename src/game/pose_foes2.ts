// Procedural poses for the foes2 rigs (tools/blender/{kani,mimic,moray,tako,siren}.py).
// Everything is driven by replicated foe state, so co-op clients pose the same way.
import * as THREE from 'three';
import type { Actor } from '../render/cast';
import type { Foe } from './foes';
import { KANI, MIMIC, SIREN, TAKO } from './foes2';

const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const flinch = (f: Foe) => (f.state === 'hit' ? Math.sin(Math.min(1, f.t / 0.36) * Math.PI) : 0);
const LR = [['L', 1], ['R', -1]] as const;

export function poseFoes2(a: Actor, f: Foe, t: number): boolean {
  switch (f.kind) {
    case 'kani':
      poseKani(a, f, t);
      return true;
    case 'mimic':
      poseMimic(a, f, t);
      return true;
    case 'tako':
      poseTako(a, f, t);
      return true;
    case 'moray':
      poseMoray(a, f, t);
      return true;
    case 'siren':
      poseSiren(a, f, t);
      return true;
    default:
      return false;
  }
}

const KANI_LEGS = [['FL', 1, 0], ['ML', 1, 0.5], ['BL', 1, 0], ['FR', -1, 0.5], ['MR', -1, 0], ['BR', -1, 0.5]] as const;

function poseKani(a: Actor, f: Foe, t: number) {
  const B = a.bone;
  const k = clamp(f.moveSp / 1.2, 0, 1);
  const hit = flinch(f);
  const seed = f.homeX * 0.7;
  // Sideways crab walk: tripods swing and lift in turn.
  for (const [leg, s, off] of KANI_LEGS) {
    const ph = (f.walkPh * 2 + off) * TAU;
    const lift = Math.max(0, Math.sin(ph)) * 0.35 * k;
    const sw = Math.cos(ph) * 0.22 * k;
    B['leg_' + leg].rotation.set(0, sw + 0.03 * Math.sin(t * 1.3 + seed), s * lift);
  }
  let raise = 0;
  let spread = 0;
  let snap = 0;
  if (f.state === 'attack') {
    if (f.pattern === 'slam') {
      if (f.fired === 0) raise = 1.45 * ease(f.t / KANI.slamWind);
      else {
        const u = clamp((f.t - KANI.slamWind) / 0.12, 0, 1);
        raise = 1.45 - 1.85 * ease(u) + 0.4 * ease((f.t - KANI.slamWind - 0.3) / 0.5);
      }
    } else {
      if (f.fired === 0) {
        raise = 0.85 * ease(f.t / KANI.wind);
        spread = 0.45 * ease(f.t / KANI.wind);
        snap = 0.6 * ease(f.t / KANI.wind);
      } else {
        const u = clamp((f.t - KANI.wind) / 0.1, 0, 1);
        raise = 0.85 - 1.15 * ease(u) + 0.3 * ease((f.t - KANI.wind - 0.2) / 0.3);
        spread = 0.45 - 0.8 * ease(u) + 0.35 * ease((f.t - KANI.wind - 0.2) / 0.3);
        snap = 0.6 * (1 - u);
      }
    }
  }
  const idle = 0.05 * Math.sin(t * 2.1 + seed);
  for (const [sd, s] of LR) {
    B['arm_' + sd].rotation.set(-raise - 0.15 * hit + idle, s * spread, 0);
    B['claw_' + sd].rotation.set(-0.3 * raise, s * 0.15 * spread, 0);
    B['pincer_' + sd].rotation.set(0.15 + 0.5 * snap + 0.12 * (0.5 + 0.5 * Math.sin(t * 3 + s)), 0, 0);
    B['eye_' + sd].rotation.set(0.15 * Math.sin(t * 1.7 + s) - 0.3 * hit, 0, s * 0.1 * Math.sin(t * 1.1));
  }
  const slam = f.state === 'attack' && f.pattern === 'slam' && f.fired ? Math.max(0, 1 - (f.t - KANI.slamWind) / 0.25) : 0;
  B.body.position.y += 0.02 * Math.abs(Math.sin(f.walkPh * TAU * 2)) * k - 0.08 * slam + 0.04 * (raise > 1 ? 1 : 0);
  B.body.rotation.set(-0.08 * hit + 0.1 * slam - 0.04 * Math.min(raise, 1), 0, 0.03 * Math.sin(f.walkPh * TAU * 2) * k);
}

/** how far the rig's rest pose stands the urn up on its legs (tools/blender/mimic.py LIFT) */
const MIMIC_LIFT = 0.16;
const MIMIC_LEGS = [['FL', 1, 1], ['FR', -1, 1], ['BL', 1, -1], ['BR', -1, -1]] as const;

function poseMimic(a: Actor, f: Foe, t: number) {
  const B = a.bone;
  if (f.dormant || !f.awake) {
    // An urn: legs tucked inside, lid shut, perfectly still.
    for (const [leg] of MIMIC_LEGS) B['leg_' + leg].scale.setScalar(0.001);
    B.body.position.y -= MIMIC_LIFT;
    return;
  }
  const hop = Math.abs(Math.sin(t * 5.5 + f.homeX));
  const k = clamp(f.moveSp / 1.5, 0, 1);
  const hit = flinch(f);
  const open = f.state === 'attack' ? ease(f.pose) : 0.15 + 0.1 * Math.sin(t * 7);
  const lift = 0.14 * hop * k;
  B.body.position.y += lift;
  B.body.rotation.set(-0.25 * open + 0.1 * hit + 0.08 * Math.sin(t * 11) * k, 0, 0.06 * Math.sin(t * 5.5 + f.homeX) * k);
  B.lid.rotation.set(-1.25 * open - 0.25 * (f.pose2 > 0.5 && f.state === 'attack' && f.t < MIMIC.burst ? 1 : 0), 0, 0);
  for (const [leg, s, fz] of MIMIC_LEGS) {
    const kick = Math.sin(t * 11 + (s + fz) * 1.3) * 0.35 * k;
    B['leg_' + leg].rotation.set(fz * (0.25 - 0.35 * hop * k) + kick * 0.4, 0, s * (0.25 + 0.2 * (1 - hop)));
  }
}

function poseTako(a: Actor, f: Foe, t: number) {
  const B = a.bone;
  const k = clamp(f.moveSp / 1.5, 0, 1);
  const hit = flinch(f);
  const atk = f.state === 'attack';
  const coil = atk && f.pattern === 'lash' ? ease(f.t / TAKO.wind) * (f.t < TAKO.wind ? 1 : Math.max(0, 1 - (f.t - TAKO.wind) / 0.2)) : 0;
  const hold = atk && f.pattern === 'hold' ? 1 : 0;
  // which arm reaches for the target: the one most in front
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * TAU;
    const ph = t * 3 + i * 0.9 + f.homeX;
    const curl = 0.35 + 0.25 * Math.sin(ph) + 0.3 * k * Math.sin(t * 6 + i);
    const front = Math.cos(ang) > 0.85;
    const reach = front ? Math.max(coil, hold) : 0;
    B['arm_' + i].rotation.set(-0.25 - 0.5 * coil * (front ? 0 : 1) + 0.15 * hit - 0.6 * reach, 0, 0);
    B['tip_' + i].rotation.set(curl * (1 - reach) - 0.4 * reach, 0, 0);
  }
  B.mantle.rotation.set(-0.25 * coil - 0.1 * hold + 0.2 * hit + 0.05 * Math.sin(t * 2), 0, 0.04 * Math.sin(t * 1.6));
  B.mantle.position.y += 0.06 * Math.sin(t * 2.4 + f.homeZ) + 0.1 * coil;
  const pulse = 1 + 0.06 * Math.sin(t * 4) + 0.12 * coil;
  B.mantle.scale.set(pulse, 1 / pulse, pulse);
  for (const [sd] of LR) B['eye_' + sd].scale.setScalar(1 + 0.25 * coil + 0.15 * hold);
}

function poseMoray(a: Actor, f: Foe, t: number) {
  const B = a.bone;
  const k = clamp(f.moveSp / 2, 0.25, 1);
  const rage = f.phase === 2 ? 1 : 0;
  const hit = flinch(f);
  const spd = 7 + 5 * k + 4 * rage;
  for (let i = 1; i <= 5; i++) B['seg_' + i].rotation.set(0, (0.22 + 0.08 * rage) * Math.sin(t * spd - i * 0.9 + f.homeX), 0);
  B.seg_0.rotation.set(0.15 * hit - 0.25 * (f.state === 'attack' ? f.pose : 0), 0.12 * Math.sin(t * spd + f.homeX), 0);
  B.jaw.rotation.set(0.15 + 0.55 * (f.state === 'attack' ? f.pose : 0) + 0.1 * Math.sin(t * 9), 0, 0);
  B.fin.rotation.set(0, 0, 0.3 * Math.sin(t * spd * 1.3));
}

function poseSiren(a: Actor, f: Foe, t: number) {
  const B = a.bone;
  const k = clamp(f.moveSp / 2, 0, 1);
  const hit = flinch(f);
  const song = f.state === 'attack' && f.pattern === 'song' ? ease(f.pose) : 0;
  const shot = f.state === 'attack' && f.pattern === 'shot' ? Math.sin(clamp(f.t / 0.6, 0, 1) * Math.PI) : 0;
  for (let i = 0; i < 4; i++) B['tail_' + i].rotation.set(0.25 * Math.sin(t * 3.2 - i * 0.8) * (0.6 + 0.6 * k) + 0.05 * i, 0, 0);
  B.fin.rotation.set(0.35 * Math.sin(t * 3.2 - 3.4), 0, 0);
  B.torso.rotation.set(-0.12 * k + 0.2 * hit - 0.15 * song, 0, 0.05 * Math.sin(t * 1.4));
  B.head.rotation.set(-0.35 * song + 0.1 * Math.sin(t * 1.9), 0, 0);
  B.hair.rotation.set(0.25 + 0.15 * Math.sin(t * 2.6) + 0.3 * k, 0, 0);
  for (const [sd, s] of LR) {
    const up = song * 2.3;
    B['arm_' + sd].rotation.set(-up - (s === 1 ? shot * 1.3 : 0) + 0.12 * Math.sin(t * 2 + s), 0, s * (0.35 + 0.4 * song));
    B['hand_' + sd].rotation.set(-0.3 * song, 0, 0);
  }
  void SIREN;
}
