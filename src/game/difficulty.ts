// Multiply attack cooldown progress, not movement or projectile speed.
const tuning = [
  { health: 1,   boss: 1,   wave: 1,    fire: 1 },
  { health: 1.6, boss: 1.7, wave: 1.35, fire: 1.1 },
  { health: 2.2, boss: 2.4, wave: 1.7,  fire: 1.2 },
] as const;

export const FOE_CAP = 40;
export const difficulty = (players: number) => tuning[Math.max(1, Math.min(3, Math.trunc(players))) - 1];

export function waveSize(base: number, players: number) {
  if (players === 1) return base;
  return Math.min(FOE_CAP, Math.round(base * difficulty(players).wave));
}
