export const DIVERS = {
  hero: { name: 'KAI', species: 'Squid', color: '#ffac56', gift: 'SURGE',
    detail: 'EEL adds 2% ABYSS per foe, up to 8%.' },
  reef: { name: 'REEF', species: 'Shark', color: '#60dfff', gift: 'BITE',
    detail: 'EEL hits its first target 50% harder within 5 m.' },
  pearl: { name: 'PEARL', species: 'Axolotl', color: '#ffa4c9', gift: 'BLOOM',
    detail: 'EEL heals you and allies within 8 m by 1 HP per foe, up to 4.' },
} as const;
export const BITE_RADIUS = 5;
export const BLOOM_RADIUS = 8;
export type DiverId = keyof typeof DIVERS;
export const diverId = (value: unknown): DiverId => value === 'reef' || value === 'pearl' ? value : 'hero';
