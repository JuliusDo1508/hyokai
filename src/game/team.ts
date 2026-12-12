export const REVIVE = 3;
export const BLEED = 30;
export const PICK_SECONDS = 30;
export const REVIVE_RADIUS = 1.8;

interface Diver {
  alive: boolean;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  downT: number;
  reviveT: number;
  ghostT: number;
}

export function recover(p: Diver, fraction: number) {
  p.alive = true;
  p.hp = Math.ceil(p.maxHp * fraction);
  p.downT = p.reviveT = 0;
  p.ghostT = 1.5;
}

export function rescue(p: Diver, team: Diver[], dt: number) {
  if (p.alive || p.downT >= BLEED) return false;
  p.downT = Math.min(BLEED, p.downT + dt);
  const near = team.some((other) => other.alive && Math.hypot(other.x - p.x, other.z - p.z) <= REVIVE_RADIUS);
  p.reviveT = near && p.downT < BLEED ? p.reviveT + dt : 0;
  if (p.reviveT + 1e-8 < REVIVE) return false;
  recover(p, 0.3);
  return true;
}

export function liftCount(team: Diver[], x: number, z: number, normal: { x: number; z: number }) {
  let living = 0,
    aboard = 0;
  for (const p of team) {
    if (!p.alive) continue;
    living++;
    const dx = p.x - x,
      dz = p.z - z;
    // Count the marked centre as well as the back of the car. The old threshold
    // left less than half a unit between the boarding line and the back wall.
    if (Math.abs(dx) < 1.5 && Math.abs(dz) < 1.5 && dx * normal.x + dz * normal.z < 0.42) aboard++;
  }
  return { living, aboard, ready: living > 0 && living === aboard };
}
