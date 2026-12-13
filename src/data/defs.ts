import type { EnemyKind } from '../world/types';

export type GunId = 'hornet' | 'kestrel' | 'breaker' | 'lance' | 'glaive' | 'sun' | 'moon';
export type AmmoKind = 'bullets' | 'shells' | 'cells' | 'none';

export interface GunDef {
  id: GunId;
  name: string;
  ammo: AmmoKind;
  mag: number;
  rate: number;
  damage: number;
  pellets: number;
  spread: number;
  reload: number;
  pierce?: boolean;
  auto: boolean;
  kick: number;
  sound: string;
  reloadSound: string;
  fireAnim: number;
  tracer: [number, number, number];
  maxAmmo: number;
}

export const GUNS: Record<GunId, GunDef> = {
  hornet: {
    id: 'hornet', name: 'HARPOON', ammo: 'none', mag: 12, rate: 0.26, damage: 16, pellets: 1, spread: 0.008, reload: 1.05,
    auto: true, kick: 0.6, sound: 'hornet', reloadSound: 'reload_mag', fireAnim: 0.3, tracer: [1.0, 0.78, 0.5], maxAmmo: 0,
  },
  kestrel: {
    id: 'kestrel', name: 'NEEDLER', ammo: 'bullets', mag: 40, rate: 0.078, damage: 9, pellets: 1, spread: 0.03, reload: 1.45,
    auto: true, kick: 0.35, sound: 'kestrel', reloadSound: 'reload_big', fireAnim: 0.16, tracer: [1.0, 0.8, 0.52], maxAmmo: 320,
  },
  breaker: {
    id: 'breaker', name: 'ICEBREAKER', ammo: 'shells', mag: 6, rate: 0.82, damage: 10, pellets: 10, spread: 0.11, reload: 1.9,
    auto: true, kick: 1.6, sound: 'breaker', reloadSound: 'reload_drum', fireAnim: 0.5, tracer: [1.0, 0.72, 0.45], maxAmmo: 60,
  },
  lance: {
    id: 'lance', name: 'COIL LANCE', ammo: 'cells', mag: 4, rate: 1.05, damage: 150, pellets: 1, spread: 0, reload: 1.7, pierce: true,
    auto: true, kick: 2.0, sound: 'lance', reloadSound: 'reload_cell', fireAnim: 0.6, tracer: [0.6, 1.0, 0.98], maxAmmo: 40,
  },
  glaive: {
    id: 'glaive', name: 'TIDEGLAIVE', ammo: 'none', mag: 3, rate: .32, damage: 32, pellets: 1, spread: 0, reload: .46,
    auto: true, kick: .32, sound: 'tide_cut', reloadSound: 'reload_cell', fireAnim: .32, tracer: [.28, 1.5, 1.33], maxAmmo: 0,
  },
  sun: {
    id: 'sun', name: 'SUNFALL', ammo: 'none', mag: 4, rate: .93, damage: 62, pellets: 1, spread: 0, reload: 1.28,
    auto: true, kick: .9, sound: 'sun_cast', reloadSound: 'reload_cell', fireAnim: .53, tracer: [1.86,.81,.21], maxAmmo: 0,
  },
  moon: {
    id: 'moon', name: 'MOONRING', ammo: 'none', mag: 5, rate: .72, damage: 39, pellets: 1, spread: 0, reload: 1.14,
    auto: true, kick: .55, sound: 'moon_cast', reloadSound: 'reload_cell', fireAnim: .48, tracer: [1.35,.64,1.86], maxAmmo: 0,
  },
};
export const GUN_ORDER: GunId[] = ['hornet', 'kestrel', 'breaker', 'lance', 'glaive', 'sun', 'moon'];

export interface FoeDef {
  hp: number;
  speed: number;
  radius: number;
  pain: number;
  cooldown: [number, number];
  range: [number, number];
  cy: number;
  half: number;
  fly?: number;
  deadY?: number;
  sight: number;
  alert: string;
  die: string;
  score: number;
}

export const DEBRIS: Record<EnemyKind, string[]> = {
  medusa: ['#eb64af', '#9236ba', '#ffe3a4'],
  manta: ['#115882', '#7afff2', '#ffd372'],
  warden: ['#e4e0d5', '#2b2c32', '#e4e0d5', '#f2c11b'],
  skitter: ['#57623b', '#373e27', '#a3a7ae'],
  kite: ['#ece8df', '#2c2d32', '#ec741c'],
  ox: ['#dca424', '#1b1b1e', '#6e7179', '#dca424'],
  doll: ['#4a4c54', '#e8dccb', '#8f7546'],
  spindle: ['#ddd3c1', '#3d3f46', '#767981'],
  matriarch: ['#eee6da', '#3b3c43', '#c99331', '#eee6da'],
  sentry: ['#d4682a', '#e4e0d5', '#34363c'],
  bulwark: ['#5f6879', '#818b9d', '#3d4350', '#ec741c'],
  mortar: ['#a8946a', '#7b6b4c', '#4a5236'],
  gnat: ['#f2c11b', '#19191d', '#c4c9d1'],
  lancer: ['#4d3c5a', '#e4e0d5', '#6f5c7e', '#ec741c'],
  tick: ['#2b2c32', '#f2c11b', '#19191d', '#ff2e2e'],
  ram: ['#9e3a2c', '#2b2c32', '#e4e0d5', '#f2c11b'],
  auger: ['#3d5154', '#567174', '#b4692e', '#2b2c32'],
  brood: ['#34363c', '#c99331', '#19191d', '#ffb54d'],
  kani: ['#b8432c', '#e9e2d6', '#3a2a2a', '#ff4a3d'],
  mimic: ['#e06a2e', '#ffbb47', '#1a1416', '#ff4a3d'],
  moray: ['#2c2438', '#e8c642', '#4b3d5c', '#fff3b0'],
  tako: ['#8e3a6e', '#f0c7d6', '#4e1f40', '#ff4a3d'],
  siren: ['#efe6f2', '#6a4c8c', '#d7a24a', '#ff4a3d'],
};

export const FOES: Record<EnemyKind, FoeDef> = {
  medusa: { hp: 34, speed: 2.1, radius: 0.45, pain: 0.42, cooldown: [2.1, 3], range: [3, 7], fly: 1.45, cy: 0, half: 0.6, sight: 23, alert: 'spindle_alert', die: 'drone_die', score: 95 },
  manta: { hp: 48, speed: 4.2, radius: 0.51, pain: 0.3, cooldown: [1.6, 2.4], range: [4, 10], fly: 1.2, cy: 0, half: 0.46, sight: 26, alert: 'skitter_chitter', die: 'drone_die', score: 120 },
  warden: { hp: 60, speed: 2.6, radius: 0.42, pain: 0.55, cooldown: [1.6, 2.8], range: [5, 13], cy: 1.15, half: 0.95, sight: 26, alert: 'warden_alert', die: 'robot_die', score: 100 },
  skitter: { hp: 26, speed: 6.4, radius: 0.4, pain: 0.35, cooldown: [0.9, 1.4], range: [0, 3.4], cy: 0.42, half: 0.4, sight: 20, alert: 'skitter_chitter', die: 'robot_die', score: 60 },
  kite: { hp: 38, speed: 3.6, radius: 0.4, pain: 0.6, cooldown: [1.4, 2.4], range: [6, 15], cy: 0, half: 0.45, fly: 2.3, sight: 28, alert: 'warden_alert', die: 'drone_die', score: 90 },
  doll: { hp: 95, speed: 3.4, radius: 0.38, pain: 0.3, cooldown: [1.3, 2.0], range: [0, 2.3], cy: 1.0, half: 0.88, sight: 24, alert: 'doll_alert', die: 'robot_die', score: 160 },
  spindle: { hp: 150, speed: 1.3, radius: 0.5, pain: 0.2, cooldown: [1.8, 2.9], range: [7, 16], cy: 0, half: 0.8, fly: 1.75, deadY: 0.92, sight: 28, alert: 'spindle_alert', die: 'drone_die', score: 220 },
  ox: { hp: 420, speed: 1.9, radius: 0.85, pain: 0.12, cooldown: [2.4, 3.6], range: [6, 18], cy: 1.5, half: 1.45, sight: 30, alert: 'ox_step', die: 'boom', score: 400 },
  matriarch: { hp: 3200, speed: 0, radius: 1.1, pain: 0, cooldown: [1.6, 2.6], range: [0, 60], cy: 2.8, half: 2.6, sight: 80, alert: 'boss_wail', die: 'boss_die', score: 5000 },
  sentry: { hp: 140, speed: 0, radius: 0.55, pain: 0, cooldown: [2.0, 2.8], range: [0, 15], cy: 0.8, half: 0.6, sight: 24, alert: 'warden_alert', die: 'robot_die', score: 150 },
  bulwark: { hp: 230, speed: 1.7, radius: 0.6, pain: 0.1, cooldown: [2.0, 2.8], range: [3, 9], cy: 1.1, half: 1.0, sight: 24, alert: 'warden_alert', die: 'robot_die', score: 260 },
  mortar: { hp: 120, speed: 1.6, radius: 0.7, pain: 0.25, cooldown: [2.6, 3.4], range: [7, 18], cy: 0.7, half: 0.62, sight: 28, alert: 'ox_step', die: 'boom', score: 200 },
  gnat: { hp: 9, speed: 5.2, radius: 0.24, pain: 0.8, cooldown: [1.2, 2.0], range: [2, 8], cy: 0, half: 0.2, fly: 1.5, deadY: 0.1, sight: 24, alert: 'skitter_chitter', die: 'drone_die', score: 25 },
  lancer: { hp: 75, speed: 2.5, radius: 0.4, pain: 0.45, cooldown: [2.8, 3.8], range: [9, 22], cy: 1.25, half: 1.05, sight: 32, alert: 'warden_alert', die: 'robot_die', score: 180 },
  tick: { hp: 30, speed: 4.4, radius: 0.38, pain: 0.2, cooldown: [0.5, 0.9], range: [0, 2.4], cy: 0.42, half: 0.4, sight: 22, alert: 'skitter_chitter', die: 'drone_die', score: 70 },
  ram: { hp: 170, speed: 2.6, radius: 0.6, pain: 0.12, cooldown: [2.0, 3.0], range: [3, 15], cy: 0.85, half: 0.85, sight: 28, alert: 'ram_rev', die: 'robot_die', score: 240 },
  auger: { hp: 120, speed: 2.2, radius: 0.5, pain: 0.3, cooldown: [1.2, 2.0], range: [0, 15], cy: 0.6, half: 0.6, sight: 26, alert: 'auger_dig', die: 'robot_die', score: 220 },
  brood: { hp: 360, speed: 1.4, radius: 0.9, pain: 0.08, cooldown: [3.2, 4.2], range: [6, 16], cy: 0.9, half: 0.9, sight: 26, alert: 'warden_alert', die: 'boom', score: 380 },
  kani: { hp: 260, speed: 1.7, radius: 0.8, pain: 0.05, cooldown: [1.1, 1.7], range: [0, 2.5], cy: 0.62, half: 0.62, sight: 24, alert: 'kani_clack', die: 'robot_die', score: 300 },
  mimic: { hp: 90, speed: 3.8, radius: 0.46, pain: 0.3, cooldown: [1.5, 2.3], range: [0, 2.2], cy: 0.74, half: 0.74, sight: 22, alert: 'mimic_wake', die: 'break_glass', score: 160 },
  moray: { hp: 70, speed: 2.6, radius: 0.38, pain: 0.35, cooldown: [3.0, 4.0], range: [4, 11], cy: 0, half: 0.3, fly: 0.75, deadY: 0.12, sight: 26, alert: 'moray_fence', die: 'drone_die', score: 140 },
  tako: { hp: 140, speed: 2.4, radius: 0.55, pain: 0.25, cooldown: [2.2, 3.0], range: [4, 8], cy: 0.6, half: 0.6, sight: 26, alert: 'tako_lash', die: 'drone_die', score: 230 },
  siren: { hp: 80, speed: 3.4, radius: 0.42, pain: 0.5, cooldown: [1.8, 2.6], range: [9, 14], cy: 0, half: 0.62, fly: 1.25, deadY: 0.3, sight: 30, alert: 'siren_song', die: 'drone_die', score: 210 },
};

export interface ImplantDef {
  id: string;
  name: string;
  text: string;
  pair?: string;
  synergy?: string;
}

// One crew-wide prize per floor. The same prize stacks across floors.
export const TRIALS = {
  champion: { id: 'valor', name: 'VALOR', text: '+8% gun damage', color: '#ffc472', title: 'CHAMPION' },
  storm: { id: 'vigor', name: 'VIGOR', text: '+15 max health', color: '#aeffda', title: 'STORM' },
};

// Relics change the way a move works. Each can be claimed once per dive.
export const RELICS: ImplantDef[] = [
  { id: 'riptide', name: 'RIPTIDE', text: 'End each roll with a shock that hits nearby enemies for 24.', pair: 'tempest', synergy: 'A shock hit also cuts 1s off EEL.' },
  { id: 'tempest', name: 'TEMPEST', text: 'EEL jumps to two more enemies and loses less power per jump.', pair: 'riptide', synergy: 'A shock hit also cuts 1s off EEL.' },
  { id: 'trident', name: 'TRIDENT', text: 'Every fourth attack fires a spread or makes a mythic strike wider and 24% stronger.', pair: 'ice', synergy: 'Each fourth shot also freezes.' },
  { id: 'ice', name: 'FROSTBITE', text: 'Open a mag or glaive combo with a freezing hit for +50% damage.', pair: 'trident', synergy: 'Each fourth shot also freezes.' },
  { id: 'shell', name: 'NAUTILUS', text: 'Gain 12 armor now and 8 after each lockdown.', pair: 'pearl', synergy: 'Shatter an urn to restore 8 health.' },
  { id: 'pearl', name: 'BLACK PEARL', text: 'Kills charge ABYSS twice as fast.', pair: 'shell', synergy: 'Shatter an urn to restore 8 health.' },
  { id: 'ember', name: 'SUNSPARK', text: 'Every kill takes 1.5s off FLARE. A ready flare adds 20% to gun damage.', pair: 'undertow', synergy: 'Catching a foe adds 12% ABYSS.' },
  { id: 'undertow', name: 'UNDERTOW', text: 'FLARE pulls nearby foes into the fire and briefly stuns them.', pair: 'ember', synergy: 'Catching a foe adds 12% ABYSS.' },
];

export const IMPLANTS: ImplantDef[] = [
  { id: 'reflex', name: 'REFLEX BOOSTER', text: 'Roll recharges 35% faster.' },
  { id: 'frame', name: 'TITANIUM FRAME', text: '+25 maximum health, and heals 25.' },
  { id: 'weave', name: 'WEAVE PLATING', text: 'Armor soaks 80% of damage instead of 60%. +30 armor.' },
  { id: 'target', name: 'TARGETING SUITE', text: 'All guns deal 18% more damage.' },
  { id: 'cycler', name: 'RAPID CYCLER', text: 'Fire 15% faster. Cut reload by 20%, EEL and FLARE by 15%, and pact cooldown by 10%.' },
  { id: 'mags', name: 'EXTENDED MAGS', text: 'Magazines hold 40% more.' },
  { id: 'nanite', name: 'NANITE MESH', text: 'Slowly repairs you back up to half health.' },
  { id: 'leech', name: 'LEECH ROUTINE', text: 'Every kill restores 4 health.' },
  { id: 'servo', name: 'KINETIC SERVOS', text: 'Move 12% faster. Rolls go farther.' },
  { id: 'scav', name: 'SCAVENGER', text: 'Ammo and health pickups give 50% more.' },
];
