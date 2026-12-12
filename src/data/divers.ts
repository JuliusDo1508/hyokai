export const DIVERS = {
  hero: { name: 'KAI', species: 'Squid', color: '#ffac56' },
  reef: { name: 'REEF', species: 'Shark', color: '#60dfff' },
  pearl: { name: 'PEARL', species: 'Axolotl', color: '#ffa4c9' },
} as const;
export type DiverId = keyof typeof DIVERS;
export const diverId = (value: unknown): DiverId => value === 'reef' || value === 'pearl' ? value : 'hero';
