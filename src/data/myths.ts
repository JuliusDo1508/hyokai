import type { GunId, ImplantDef } from './defs';

// Odd floors teach a new attack. The intervening ascents teach one active
// ability, change what happens when it ends, then let the player bind a pair.
export const ARMS = [
  { id: 'glaive', at: 3, label: 'GLAIVE', tint: '#55ead7', icon: 0,
    text: 'Sweep in an arc. Every third swing spins and cuts incoming shots.' },
  { id: 'sun', at: 5, label: 'SUN', tint: '#ffbd63', icon: 1,
    text: 'Aim at the ground. A falling sun bursts twice. Lead moving foes.' },
  { id: 'moon', at: 8, label: 'MOON', tint: '#d6b8ff', icon: 2,
    text: 'Throw a piercing disc. Move to steer it back through foes.' },
] as const;
export type MythId = typeof ARMS[number]['id'];
export const armOf = (id: string) => ARMS.find(a => a.id === id);
export const newArm = (depth: number) => ARMS.find(a => a.at === depth);
export const unlockedArm = (id: unknown, best: number): GunId =>
  ARMS.find(a => a.id === id && a.at <= best)?.id ?? 'hornet';

export const PACT_CD = 12;
export const PACT_LENGTH = 2.6;
export const PACTS = [
  { id:'aegis', name:'AEGIS', icon:3, tint:'#64f5d3',
    text:'Carry a shield that erases shots for 2.6s. It bursts for 32 damage plus 6 per shot caught, up to 92.' },
  { id:'vortex', name:'WHIRLPOOL', icon:4, tint:'#82caff',
    text:'Pull foes toward your aim for 2.6s, then crush the group for 72 damage. Guardians resist the pull.' },
  { id:'bird', name:'SUNBIRD', icon:5, tint:'#ffc060',
    text:'Call a firebird for 2.6s. It flies with you and strikes nearby foes six times for 20 damage each.' },
] as const;
export type PactId = typeof PACTS[number]['id'];
export const RUNES = [
  { id:'glacier', name:'SHATTER', icon:6, tint:'#8ce3ff', text:'When your pact ends, the area erupts for 40 damage and freezes ordinary enemies for 1.5s.' },
  { id:'harbor', name:'HAVEN', icon:7, tint:'#89ffce', text:'When your pact ends, erase nearby shots and give 12 armor to you and nearby allies.' },
  { id:'thunder', name:'THUNDERHEAD', icon:8, tint:'#ddc1ff', text:'When your pact ends, lightning hits up to three different foes within 9m for 44 damage each.' },
] as const;
export const ASCENTS = [
  ...PACTS.map(a => ({...a, id:'duo_'+a.id, name:'BIND '+a.name, text:'Cast both pacts together. '+a.text})),
  { id:'echo', name:'ECHO', icon:8, tint:'#ffe598', text:'Your pact casts itself again when it ends. Both casts trigger your rune.' },
];
export const BLESSINGS = [...PACTS, ...RUNES, ...ASCENTS];
export const blessing = (id: string) => BLESSINGS.find(b=>b.id===id);
export type Build = Record<string, number>;
export const pactOf = (build: Build) => PACTS.find(p=>build[p.id]);
export const runeOf = (build: Build) => RUNES.find(r=>build[r.id]);
export const secondPact = (build: Build) => PACTS.find(p=>build['duo_'+p.id]);

/** The depth leaving the lift, before the next floor is built. */
export function pactDraft(depth: number, build: Build): ImplantDef[] | null {
  const pact = pactOf(build);
  if (!pact) return [...PACTS];
  if (depth >= 3 && !runeOf(build)) return [...RUNES];
  if (depth >= 6 && !ASCENTS.some(a=>build[a.id])) return ASCENTS.filter(a=>a.id !== 'duo_'+pact.id);
  return null;
}

export function draftKind(id: string) {
  if (PACTS.some(p=>p.id===id)) return 'pact';
  if (RUNES.some(p=>p.id===id)) return 'rune';
  if (ASCENTS.some(p=>p.id===id)) return 'ascend';
  return null;
}

export function pactDelay(build: Build) {
  return Math.max(5.5, PACT_CD * Math.pow(.9, build.cycler ?? 0));
}
