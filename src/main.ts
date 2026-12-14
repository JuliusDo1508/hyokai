import '@fontsource/chakra-petch/400.css';
import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/share-tech-mono/400.css';
import './ui/style.css';
import './ui/myths.css';
import './ui/shrine.css';
import './ui/story.css';
import { bank, obols } from './ui/shrine';
import { DivePurse } from './game/shrine';
import { Sync } from './net/sync';
import type { Lobby } from './ui/lobby';
import type { Command } from './net/session';
import type * as THREE from 'three';
import { AudioEngine } from './audio/audio';
import { Radio, RADIO_LINES } from './audio/radio';
import { equipBadge } from './ui/mythArt';
import { BLESSINGS, pactDelay } from './data/myths';
import { GUN_ORDER, GUNS, IMPLANTS, RELICS, type AmmoKind, type GunId } from './data/defs';
import { readLog, recordDive, startingGift, logLine } from './game/diveLog';
import { FLOORS, forceZone, themeFor } from './data/themes';
import { ARC_CD, FLARE_CD, Game, neutralInput, type GameEvent, type GameInput } from './game/game';
import { PICK_SECONDS } from './game/team';
import type { Player } from './game/player';
import { startingArm } from './ui/armory';
import { grantArm } from './game/myths';
import { selected } from './ui/divers';
import { TD_GUN_Y, TD_WALL_H, TopDown } from './game/topdown';
import { Input, loadSettings, type Settings } from './input/input';
import {
  loadDecals,
  loadFloorDecals,
  loadFaces,
  loadPropTextures,
  loadWorldAtlas,
  loadZoneTextures,
  surfaceTones,
  makeNoiseTexture,
  setMaxAnisotropy,
  ZONE_LAYERS,
  type Decals,
  type Faces,
  type GunView,
  type WorldAtlas,
} from './render/assets';
import { Cast } from './render/cast';
import { variantKeys } from './render/skins';
import { Renderer, type Quality } from './render/renderer';
import { PROP_TEX } from './world/props';
import { Hud } from './ui/hud';
import { Screens } from './ui/screens';
import { mountRotateHint } from './ui/rotate';
import { CourtArt, paving } from './render/courts';
import { CoopLoad, qualityFor as presetQuality } from './render/quality';

const params = new URLSearchParams(location.search);
const CAST_MODELS = ['hero', 'warden', 'skitter', 'kite', 'doll', 'spindle', 'ox', 'matriarch', 'sentry', 'bulwark', 'mortar', 'gnat', 'lancer', 'tick', 'ram', 'auger', 'brood', 'kani', 'mimic', 'moray', 'tako', 'siren'];
const PICKUP_MODELS = ['health', 'healthBig', 'armor', 'armorBig', 'ammoBullets', 'ammoShells', 'ammoCells', 'wKestrel', 'wBreaker', 'wLance'].map((k) => 'pk_' + k);
const DEBUG = params.has('debug');
// HYŌKAI is top-down only: the original's first-person mode (?fps) and its gun-view atlases are not shipped.
const TOPDOWN = true;
let topDown: TopDown | null = null;
if (DEBUG) forceZone(params.get('zone'));
const settings = loadSettings();
const coarse = matchMedia('(pointer: coarse)').matches;

function qualityFor(s: Settings): Quality {
  return presetQuality(s.quality, coarse);
}

const canvas = document.getElementById('game') as HTMLCanvasElement;
let renderer: Renderer;
try {
  renderer = new Renderer(canvas, qualityFor(settings));
} catch (err) {
  document.body.innerHTML = `<div style="padding:40px;font-family:monospace;color:#86ffbe">HYŌKAI needs WebGL2, which this browser could not start.<br><br>${String(err)}</div>`;
  throw err;
}
const quality = renderer.quality;
const art = new CourtArt(quality.half);
renderer.brightness = settings.bright;
const input = new Input(canvas, settings);
const audio = new AudioEngine();
audio.setVolumes(settings.music, settings.sfx, settings.voice);
const BASE = import.meta.env.BASE_URL + 'assets/';
const screens = new Screens(settings, `${BASE}ui/temple-dusk${quality.half ? '@half' : ''}.webp`, TOPDOWN);
let hud: Hud | null = null;
const radio = new Radio(
  audio,
  (who, text, dur) => hud?.radio(who, text, dur),
  () => hud?.radioOff(),
  () => game?.local.diver ?? 'hero',
);
let atlas: WorldAtlas;
let decals: Decals;
let faces: Faces | null = null;
const views: Partial<Record<GunId, GunView>> = {};
const zoneCache = new Map<string, Promise<THREE.DataArrayTexture>>();
let nextSeed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
const takeSeed = () => {
  const s = nextSeed;
  nextSeed = Math.floor(Math.random() * 1e9);
  return s;
};

type State = 'boot' | 'title' | 'loading' | 'play' | 'pause' | 'implant' | 'over';
let state: State = 'boot';
let game: Game | null = null;
let liftT = -1;
let deadT = -1;
let fadeIn = false;
let pauseMenu: 'pause' | 'title' = 'pause';

interface Snap {
  hp: number;
  od: number;
  volley: number;
  maxHp: number;
  armor: number;
  guns: GunId[];
  gun: GunId;
  mag: Record<GunId, number>;
  ammo: Record<AmmoKind, number>;
  implants: Record<string, number>;
}
let snap: Snap | null = null;
let purse = new DivePurse();

function collectObols(g: Game) {
  if (DEBUG || game !== g) return;
  const gain = purse.collect(g.depth, g.stats.kills, g.plan.rooms);
  if (!gain) return;
  const balance = bank.deposit(gain);
  hud?.event({ type:'pickup', text:'+'+obols(gain)+'  ·  '+balance+' IN SHRINE' });
  audio.play('pick_armor',undefined,undefined,.42);
  screens.earnings(purse.earned);
}
const floorSaves = new Map<number, Snap>();
let floorScore = 0;
const offers = new Map<number, string[]>();
let pickDeadline = 0;
let picked = false;
let choosingRelic = false;
const takeSnap = (p: Player): Snap => ({
  hp: p.hp,
  od: p.od,
  volley: p.volley,
  maxHp: p.maxHp,
  armor: p.armor,
  guns: [...p.guns],
  gun: p.gun,
  mag: { ...p.mag },
  ammo: { ...p.ammo },
  implants: { ...p.implants },
});
function restoreSnap(p: Player, s: Snap) {
  p.hp = s.hp;
  p.od = s.od;
  p.volley = s.volley;
  p.maxHp = s.maxHp;
  p.armor = s.armor;
  p.guns = new Set(s.guns);
  p.gun = s.gun;
  p.mag = { ...s.mag };
  p.ammo = { ...s.ammo };
  p.implants = { ...s.implants };
}

const dbg = { manual: false, god: false, input: null as Partial<GameInput> | null };

function zoneTex(dir: string) {
  let p = zoneCache.get(dir);
  if (!p) {
    p = loadZoneTextures(dir, quality.half, () => {});
    zoneCache.set(dir, p);
  }
  return p;
}

async function boot() {
  screens.show('loading');
  renderer.resize();
  setMaxAnisotropy(renderer.gl.capabilities.getMaxAnisotropy());
  renderer.setNoise(makeNoiseTexture());
  let done = 0;
  let total = ZONE_LAYERS + 4 + (TOPDOWN ? 2 : 0);
  let worldCounted = false;
  let shown = 0;
  const tick = (what: string) => {
    done++;
    shown = Math.max(shown, Math.min(1, done / total));
    screens.loading(shown, what);
  };
  screens.loading(0, 'LOADING');
  const first = themeFor(1, nextSeed);
  const zp = loadZoneTextures(first.dir, quality.half, () => tick('SURFACES'));
  zoneCache.set(first.dir, zp);
  void art.prepare(1, first);
  const [a, d, f, hv] = await Promise.all([
    loadWorldAtlas(quality.half, (pages) => {
      if (!worldCounted) {
        worldCounted = true;
        total += pages;
      }
      tick('SPRITES');
    }),
    loadDecals(quality.half).then((x) => (tick('SIGNS'), x)),
    loadFaces()
      .then((x) => (tick('OPERATIVE'), x))
      .catch(() => null),
    Promise.resolve(null).then((x) => (tick('SIDEARM'), x)),
    loadPropTextures(PROP_TEX.length, quality.half).then((t) => (tick('PROPS'), renderer.setPropTextures(t))),
    loadFloorDecals(quality.half).then((t) => t && renderer.setFloorDecalAtlas(t)),
    zp,
  ]);
  atlas = a;
  decals = d;
  faces = f;
  if (hv) views.hornet = hv;
  if (TOPDOWN) {
    // The original's flat stand-in sprites are retired: every character is a model now
    tick('VIEW');
    topDown = new TopDown({});
    topDown.cam = renderer.camera;
    topDown.canvas = canvas;
    input.topdown = true;
    renderer.setSpritePages(atlas.pages);
    if (!(DEBUG && params.has('drawn'))) {
      const cast = new Cast(renderer.U);
      await cast.load(`${BASE}models/`, [...CAST_MODELS, 'reef', 'pearl', ...PICKUP_MODELS]);
      renderer.setCast(cast);
    }
    tick('CAST');
    document.body.classList.add('topdown');
  } else renderer.setSpritePages(atlas.pages);
  hud = new Hud(faces);
  layout();
  hud.onReload = () => input.queue('KeyR');
  hud.onGun = (i) => input.queue('Digit' + (i + 1));
  hud.onPause = () => pause();
  input.onRoute = () => hud?.cycleRoute();
  const auto = DEBUG && (params.has('play') || params.has('floor'));
  if (auto) {
    void startRun(takeSeed(), Number(params.get('floor')) || 1);
  } else toTitle();
}

let lobby: Lobby | undefined;
let sync: Sync | undefined;
let joining = false;

async function showLobby() {
  if (joining) return;
  joining = true;
  try {
    const { Lobby } = await import('./ui/lobby');
    lobby ??= new Lobby(screens, toTitle, onCommand, updateRoster);
    if (state === 'title') lobby.open();
  } catch {
    toTitle('Connection module unavailable. Select CO-OP to retry.');
  } finally { joining = false; }
}

function updateRoster() {
  const session = lobby?.session;
  if (!session?.started || !game) return;
  for (const p of game.players.slice()) {
    if (!session.seats.some(s => s.slot === p.slot)) game.players.splice(game.players.indexOf(p),1);
  }
  if (session.host) {
    game.checkWipe();
    for (const slot of offers.keys()) if (!game.players.some(p => p.slot === slot)) offers.delete(slot);
  }
}

function onCommand(cmd: Command, slot: number) {
  const session = lobby?.session;
  if (!session) return;
  if (cmd.type === 'choices') {
    if (!session.host && game && cmd.ids.length === 3 &&
        [IMPLANTS, RELICS, BLESSINGS].some(pool => cmd.ids.every(id => pool.some(i => i.id === id)))) showChoices(cmd.ids);
    return;
  }
  if (cmd.type === 'resume') {
    if (!session.host && state === 'implant' && choosingRelic) resumeRelic();
    return;
  }
  if (cmd.type === 'pick') {
    if (session.host && state === 'implant' && offers.get(slot)?.includes(cmd.id)) {
      const p = game?.players.find(p => p.slot === slot);
      if (p) game!.applyImplant(cmd.id,p);
      offers.delete(slot);
    }
    return;
  }
  if (cmd.type === 'floor') {
    if (session.host) {
      if (!session.started) cmd.seed = takeSeed();
      session.started = true;
      session.onSeats();
      session.send(cmd);
    }
    offers.clear();
    sync = undefined;
    session.onData = () => {};
    audio.duck(false);
    goFullscreen();
    const prev = game;
    const next = !!prev && !cmd.retry && cmd.depth === prev.depth + 1 && cmd.seed === prev.seed;
    state = 'loading';
    screens.show('loading');
    const loading = next
      ? enterFloor(cmd.depth).then(() => { if (game === prev) beginPlay(); })
      : startRun(cmd.seed,cmd.depth,null,cmd.retry);
    void loading.catch(() => { if (lobby?.session === session) toTitle('Floor loading failed. Select CO-OP to retry.'); });
  }
}

function toTitle(reason?: string) {
  lobby?.close();
  sync = undefined;
  offers.clear();
  document.body.classList.remove('guest','online');
  audio.duck(false);
  screens.get('title').querySelector('.hint')!.textContent = reason ?? logLine(readLog());
  state = 'title';
  game = null;
  radio.clear();
  hud?.show(false);
  input.setEnabled(false);
  input.unlock();
  screens.show('title');
  pauseMenu = 'title';
  void zoneTex(themeFor(1, nextSeed).dir);
  if (audio.ctx) audio.setMusic('title', 2);
}

async function enterFloor(depth: number) {
  const g = game!;
  const theme = themeFor(depth, g.seed);
  if (!zoneCache.has(theme.dir)) {
    state = 'loading';
    screens.show('loading');
    screens.loading(0.6, 'DESCENDING');
  }
  const [tex, paint] = await Promise.all([zoneTex(theme.dir), art.prepare(depth, theme)]);
  if (game !== g) return;
  radio.clear();
  hud?.resetFloor();
  const ascending = g.plan && depth === g.depth + 1;
  g.setupFloor(depth);
  if (ascending && (!lobby?.session || lobby.session.host)) g.ascend();
  if (!DEBUG) {
    const best = readLog().depth;
    recordDive(depth, g.score, g.stats.chain);
    if (depth > best && (depth === 2 || depth === 4)) {
      hud?.event({type:'pickup', text:depth === 2 ? 'NEW DIVES  +10 ARMOR' : 'NEW DIVES  +25% ABYSS'});
    }
  }
  renderer.setFloor(g.plan, g.theme, g.lm, tex, decals, topDown ? { wallH: TD_WALL_H } : {}, paint);
  g.fx.tones = surfaceTones(tex);
  g.fx.shards = renderer.shards;
  g.propHost = { geo: renderer.propGeo, hide: (i) => renderer.hideProp(i) };
  topDown?.snap();
  const nextTheme = depth < FLOORS ? themeFor(depth + 1, g.seed) : undefined;
  const next = nextTheme?.dir ?? '';
  art.retain(paint.key, nextTheme && paving(depth + 1, nextTheme));
  if (nextTheme) {
    void zoneTex(next);
    void art.prepare(depth + 1, nextTheme);
  }
  // this zone's foe variants (wearing the base models until they arrive), then the next zone's
  const cast = renderer.cast;
  if (cast) {
    const later = depth < FLOORS ? variantKeys(themeFor(depth + 1, g.seed).key) : [];
    void cast.load(`${BASE}models/`, variantKeys(theme.key)).then(() => cast.load(`${BASE}models/`, later));
  }
  for (const [dir, p] of zoneCache) {
    if (dir === theme.dir || dir === next) continue;
    zoneCache.delete(dir);
    void p.then((t) => t.dispose());
  }
  snap = takeSnap(g.player);
  floorScore = g.score;
  const session = lobby?.session;
  // Each floor installs a fresh relay, including on a reused Game.
  g.sound = (n, x, z, v) => audio.play(n, x, z, v ?? 1);
  g.near = (n, v) => audio.near(n, v ?? 1);
  if (hud) hud.pingMs = session?.pingMs;
  sync = session?.started ? new Sync(g,session,toTitle,collectObols) : undefined;
  document.body.classList.toggle('guest',!!session && !session.host);
  document.body.classList.toggle('online',!!session);
  if (session?.host) {
    floorSaves.clear();
    for (const p of g.players) floorSaves.set(p.slot,takeSnap(p));
  }
  audio.setMusic(theme.music, 2.5);
  g.fade = 0;
  fadeIn = true;
  liftT = -1;
  deadT = -1;
}

function newGame(seed: number) {
  const session = lobby?.session;
  const g = new Game(atlas, seed, session?.seats ?? [{slot:0, name:'', diver:selected, vows:DEBUG ? undefined : bank.read().ranks}], session?.slot);
  g.td = topDown;
  Object.assign(g.views, views);
  return g;
}

async function startRun(seed: number, depth = 1, from: Snap | null = null, keepStats = false) {
  const old = game;
  if (keepStats) radio.clear();
  else {
    purse = new DivePurse();
    screens.earnings(0);
    radio.newRun();
  }
  game = newGame(seed);
  if (!from && !keepStats && depth === 1) {
    const seats = lobby?.session?.seats;
    for (const p of game.players) {
      const start = seats ? seats.find(s=>s.slot===p.slot)?.arm : startingArm();
      if (start) grantArm(p, start);
    }
  }
  if (!DEBUG && !keepStats && depth === 1 && (!lobby?.session || lobby.session.host)) {
    const gift = startingGift(readLog().depth);
    for (const p of game.players) Object.assign(p,gift);
  }
  if (from) {
    restoreSnap(game.player, from);
    game.score = floorScore;
  }
  if (keepStats && old) {
    Object.assign(game.stats, old.stats);
    for (const p of game.players) {
      const prior=old.players.find(other=>other.slot===p.slot);
      if (!prior) continue;
      p.vows=prior.vows;
      p.breathSpent=prior.breathSpent;
    }
  }
  if (keepStats && lobby?.session?.host) {
    for (const p of game.players) {
      const saved = floorSaves.get(p.slot);
      if (saved) restoreSnap(p,saved);
    }
    game.score = floorScore;
    game.stats.score = floorScore;
  }
  state = 'loading';
  screens.show('loading');
  screens.loading(0.8, 'DESCENDING');
  const started = game;
  await enterFloor(depth);
  if (game === started) beginPlay();
}

function beginPlay() {
  state = 'play';
  screens.show(null);
  hud?.show(true);
  input.reset();
  input.setEnabled(true);
  last = performance.now();
}

function pause() {
  if (state !== 'play') return;
  state = 'pause';
  pauseMenu = 'pause';
  input.setEnabled(false);
  input.unlock();
  screens.get('pause').querySelector('.eyebrow')!.textContent = sync ? 'CO-OP · RUN CONTINUES' : 'RUN HELD';
  screens.get('pause').querySelector('h2')!.textContent = sync ? 'MENU' : 'PAUSED';
  screens.loadout(game!.local.implants,game!.local.diver,game!.depth,game!.local.gun,game!.local.vows,game!.local.breathSpent,game!.liftOnline);
  screens.show('pause');
  audio.duck(true);
}

function resume() {
  if (state !== 'pause') return;
  audio.duck(false);
  input.lock();
  beginPlay();
}

function goFullscreen() {
  if (input.device !== 'touch') return;
  const el = document.documentElement;
  if (document.fullscreenElement || !el.requestFullscreen) return;
  el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}

screens.onSound = (n) => audio.play(n, undefined, undefined, 0.6);
screens.onAct = (act) => {
  unlockAudio();
  switch (act) {
    case 'coop':
      void showLobby();
      break;
    case 'start':
      input.lock();
      goFullscreen();
      void startRun(takeSeed());
      break;
    case 'resume':
      resume();
      break;
    case 'shrine':
      screens.show('shrine',screens.current);
      break;
    case 'purchased':
      lobby?.session?.updateVows(bank.read().ranks);
      break;
    case 'armory':
      screens.show('armory', 'title');
      break;
    case 'settings':
      screens.show('settings', state === 'title' ? 'title' : 'pause');
      break;
    case 'howto':
      screens.show('howto', state === 'title' ? 'title' : 'pause');
      break;
    case 'back':
      screens.show(screens.backTo ?? (pauseMenu === 'title' ? 'title' : 'pause'));
      break;
    case 'quit':
      toTitle();
      break;
    case 'retry':
      if (lobby?.session) {
        if (lobby.session.host && game) onCommand({type:'floor',depth:game.depth,seed:game.seed,retry:true},0);
        break;
      }
      if (game && snap) {
        input.lock();
        void startRun(game.seed, game.depth, snap, true);
      }
      break;
    case 'new':
      if (lobby?.session) {
        if (lobby.session.host) onCommand({type:'floor',depth:1,seed:takeSeed(),retry:false},0);
        break;
      }
      input.lock();
      void startRun(takeSeed());
      break;
    case 'title':
      toTitle();
      break;
  }
};
screens.onSettings = (s) => {
  audio.setVolumes(s.music, s.sfx, s.voice);
  renderer.brightness = s.bright;
  const q = qualityFor(s);
  quality.scale = q.scale;
  quality.maxDpr = q.maxDpr;
  quality.reflScale = q.reflScale;
  renderer.resize();
};

input.onPause = () => pause();
const rotateHint = mountRotateHint(); // before hudTouch(), which calls layout()
if (DEBUG && params.has('touch')) input.device = 'touch';
hudTouch();

function hudTouch() {
  const set = () => {
    document.body.classList.toggle('touch', input.device === 'touch');
    layout();
  };
  set();
  input.onAny = set;
}

function layout() {
  const up = input.device === 'touch' && window.innerHeight > window.innerWidth;
  rotateHint.update(input.device);
  document.body.classList.toggle('upright', up);
  input.setUpright(up);
  hud?.setUpright(up);
}

type Rumbler = { playEffect?: (type: string, o: object) => Promise<unknown> };

function rumble(k: number) {
  if (input.device === 'touch') {
    navigator.vibrate?.(Math.round(18 + 30 * k));
    return;
  }
  if (input.device !== 'pad' || !navigator.getGamepads) return;
  for (const pad of navigator.getGamepads()) {
    const act = (pad as (Gamepad & { vibrationActuator?: Rumbler }) | null)?.vibrationActuator;
    void act?.playEffect?.('dual-rumble', { startDelay: 0, duration: Math.round(90 + 120 * k), weakMagnitude: 0.35 + 0.4 * k, strongMagnitude: 0.2 + 0.6 * k })?.catch(() => {});
  }
}

function onEvent(e: GameEvent) {
  const g = game!;
  if ('slot' in e && e.slot !== undefined && e.slot !== g.local.slot) return;
  switch (e.type) {
    case 'banner':
    case 'hit':
    case 'pickup':
    case 'chain':
      hud?.event(e);
      break;
    case 'hurt':
      hud?.event(e);
      if (e.dmg >= 9) audio.stun(Math.min(1, Math.max(0.25, (e.dmg - 6) / 14)));
      rumble(Math.min(1, Math.max(0.25, e.dmg / 14)));
      break;
    case 'boss':
      if (e.on) radio.clear();
      audio.setMusic(e.on ? 'boss' : g.theme.music, e.on ? 1 : 3);
      break;
    case 'lift':
      liftT = 0;
      audio.setMusic('lift', 2.5);
      break;
    case 'dead':
      if (!DEBUG) recordDive(g.depth,g.score,g.stats.chain);
      deadT = 0;
      audio.setMusic('', 2.5);
      radio.clear();
      break;
    case 'radio':
      radio.say(e.line, e.delay, e.ttl);
      break;
    case 'won':
      if (!DEBUG) recordDive(g.depth,g.score,g.stats.chain);
      state = 'over';
      input.setEnabled(false);
      input.unlock();
      hud?.show(false);
      screens.stats('won', g.stats);
      screens.show('won');
      audio.setMusic('title', 3);
      break;
  }
}

function showChoices(ids: string[]) {
  const g = game!;
  const s = lobby!.session!;
  state = 'implant';
  liftT = -1;
  audio.duck(false);
  input.setEnabled(false);
  input.unlock();
  hud?.show(false);
  picked = false;
  pickDeadline = performance.now() + PICK_SECONDS * 1000;
  choosingRelic = RELICS.some(r => r.id === ids[0]);
  const choices = ids.map(id => (choosingRelic ? RELICS : [...IMPLANTS,...BLESSINGS]).find(i => i.id === id)!);
  screens.implant(choices,g.local.implants,choosingRelic ? g.depth : g.depth+1,id => {
    picked = true;
    audio.play('implant',undefined,undefined,0.8);
    if (s.host) onCommand({type:'pick',id},s.slot);
    else s.send({type:'pick',id});
    screens.get('implant').classList.add('picked');
  });
}

function updateChoices() {
  const s = lobby!.session!;
  const g = game!;
  const left = Math.max(0,Math.ceil((pickDeadline-performance.now())/1000));
  screens.get('implant').querySelector('.what')!.textContent =
    (picked ? 'WAITING FOR CREW' : choosingRelic ? 'TEMPLE OFFERING  ·  B' + g.depth : 'BEFORE FLOOR B' + (g.depth+1)) + '  ·  ' + left + ' S';
  if (!s.host) return;
  if (!left) for (const [slot, ids] of offers) {
    const id = ids[Math.floor(Math.random()*ids.length)];
    onCommand({type:'pick',id},slot);
  }
  if (!offers.size) {
    if (choosingRelic) {
      s.send({type:'resume'});
      resumeRelic();
    } else onCommand({type:'floor',depth:g.depth+1,seed:g.seed,retry:false},0);
  }
}

function resumeRelic() {
  choosingRelic = false;
  sync?.resume();
  input.lock();
  beginPlay();
}

function toImplant(relic = false) {
  const g = game!;
  choosingRelic = relic;
  state = 'implant';
  input.setEnabled(false);
  input.unlock();
  hud?.show(false);
  const session = lobby?.session;
  if (session) {
    if (!session.host) return;
    for (const p of g.players) {
      const ids = (relic ? g.relicChoices(p) : g.implantChoices(3,p)).map(i=>i.id);
      offers.set(p.slot,ids);
      if (p === g.local) showChoices(ids);
      else session.sendTo(p.slot,{type:'choices',ids});
    }
    return;
  }
  const next = relic ? g.depth : g.depth + 1;
  screens.implant(relic ? g.relicChoices() : g.implantChoices(3), g.player.implants, next, (id) => {
    g.applyImplant(id);
    audio.play('implant', undefined, undefined, 0.8);
    if (relic) return resumeRelic();
    input.lock();
    void enterFloor(next).then(beginPlay);
  });
}

let last = performance.now();
const coopLoad = new CoopLoad();
let ema = 1 / 60;
let dynT = 0;
let paintedPause = false;

function tick(dt: number, raw: number) {
  screens.poll(dt);
  if (state === 'implant' && lobby?.session) updateChoices();
  if (state === 'play' || state === 'over' || state === 'implant') radio.update(dt);
  const g = game;
  if (!g || (state !== 'play' && !(sync && state === 'pause'))) {
    if (g && (state === 'pause' || state === 'implant' || state === 'over') && !paintedPause) {
      paintedPause = true;
      draw(g);
    }
    return;
  }
  paintedPause = false;
  const inp = state === 'pause' ? neutralInput() : input.frame(dt);
  if (dbg.input) Object.assign(inp, dbg.input);
  if (inp.over && g.local.alive && g.local.od < 1) hud?.explainAbyss();
  if (dbg.god) g.player.ghostT = Math.max(g.player.ghostT, 0.5);
  if (sync) sync.tick(dt, inp);
  else g.update(dt, inp);
  if (game !== g) return;
  if (!sync || lobby?.session?.host) collectObols(g);
  for (const e of g.events) onEvent(e);
  g.events.length = 0;
  if (g.relicPending && g.mode === 'play' && state === 'play' && !g.lockInfo()) {
    g.relicPending = false;
    toImplant(true);
    return;
  }
  if (fadeIn) {
    g.fade = Math.min(1, g.fade + dt * 1.4);
    if (g.fade >= 1) fadeIn = false;
  }
  if (liftT >= 0) {
    liftT += dt;
    g.fade = Math.max(0, 1 - Math.max(0, liftT - 0.6) / 1.0);
    if (liftT > 1.9) {
      liftT = -1;
      if (!lobby?.session || lobby.session.host) toImplant();
    }
  }
  if (deadT >= 0) {
    deadT += dt;
    if (deadT > 2.4 && (state === 'play' || (sync && state === 'pause'))) {
      deadT = -1;
      state = 'over';
      input.setEnabled(false);
      input.unlock();
      hud?.show(false);
      audio.duck(false);
      screens.stats('dead', g.stats);
      screens.show('dead');
    }
  }
  const p = g.player;
  audio.listener.x = p.x;
  audio.listener.z = p.z;
  audio.listener.yaw = topDown ? 0 : p.yaw;
  draw(g);
  if (hud) hud.device = input.device;
  hud?.update(g, dt, !!g.player.target && g.mode === 'play');
  const sb = input.spellBtns;
  equipBadge(sb.Pact,p.implants);
  if (!sb.Pact.hidden) {
    sb.Pact.classList.toggle('wait',p.pactCd>0);
    sb.Pact.dataset.cd=p.pactCd > 0 ? String(Math.ceil(p.pactCd)) : '';
    sb.Pact.style.setProperty('--k', String(Math.max(0,1-p.pactCd/pactDelay(p.implants))));
  }
  sb.Arc.classList.toggle('wait', g.player.arcCd > 0);
  sb.Flare.classList.toggle('wait', g.player.flareCd > 0);
  sb.Over.classList.toggle('full', g.player.od >= 1);
  sb.Arc.style.setProperty('--k', String(1 - Math.max(0, g.player.arcCd) / ARC_CD));
  sb.Flare.style.setProperty('--k', String(1 - Math.max(0, g.player.flareCd) / FLARE_CD));
  sb.Over.style.setProperty('--k', String(g.player.od));
  sb.Over.dataset.charge = g.player.od >= 1 ? 'READY' : Math.floor(g.player.od * 100) + '%';
  input.dashBtn.classList.toggle('wait', p.dashCd > 0);
  if (topDown && hud) {
    const c = (input.device === 'mouse' && input.cursorAt()) || topDown.screenOf(topDown.aimX, TD_GUN_Y, topDown.aimZ);
    hud.reticle(c, g.mode === 'play' && p.alive);
  }
  dynamicResolution(raw);
}

function draw(g: Game) {
  renderer.view.view = topDown ? null : (g.views[g.player.gun] ?? null);
  g.draw(renderer);
  renderer.render(g.frameView(renderer.vw / renderer.vh));
}

function dynamicResolution(raw: number) {
  if (raw <= 0 || document.hidden) return;
  const reduced = coopLoad.update(raw, !!sync && settings.quality === 'auto');
  if (reduced !== renderer.reduced) {
    renderer.reduced = reduced;
    quality.scale = reduced ? 0.5 : qualityFor(settings).scale;
    renderer.applyScale();
    ema = 1 / 60;
    dynT = 0;
  }
  if (raw > 0.25) return;
  ema += (raw - ema) * 0.05;
  dynT += raw;
  if (dynT < 1.5 || settings.quality !== 'auto') return;
  dynT = 0;
  const top = reduced ? 0.65 : qualityFor(settings).scale;
  let s = quality.scale;
  if (ema > 1 / 40 && s > 0.5) s = Math.max(0.5, s - 0.08);
  else if (ema < 1 / 56 && s < top) s = Math.min(top, s + 0.04);
  if (s !== quality.scale) {
    quality.scale = s;
    renderer.applyScale();
  }
}

function loop(now: number) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000;
  last = now;
  if (dbg.manual) return;
  tick(Math.min(1 / 20, Math.max(0, raw)), raw);
}

audio.occluded = (x, z) => {
  const g = game;
  if (!g) return false;
  return !g.level.los(g.player.x, 1.5, g.player.z, x, 1.3, z);
};

window.addEventListener('resize', () => {
  layout();
  renderer.resize();
  paintedPause = false;
});
new ResizeObserver(() => {
  renderer.resize();
  paintedPause = false;
}).observe(canvas);
document.addEventListener('visibilitychange', () => {
  if (DEBUG) return;
  if (document.hidden) {
    pause();
    audio.suspend(true);
  } else audio.suspend(false);
});
let voicesAsked = false;
function unlockAudio() {
  audio.unlock();
  if (voicesAsked || !audio.ctx) return;
  voicesAsked = true;
  setTimeout(() => audio.preloadVoices(RADIO_LINES), 2500);
}
const firstGesture = () => {
  unlockAudio();
  if (state === 'title') audio.setMusic('title', 2);
  window.removeEventListener('pointerdown', firstGesture);
  window.removeEventListener('keydown', firstGesture);
};
window.addEventListener('pointerdown', firstGesture);
window.addEventListener('keydown', firstGesture);

if (DEBUG) {
  const hc = {
    get session() { return lobby?.session; },
    get game() {
      return game;
    },
    get state() {
      return state;
    },
    renderer,
    input,
    audio,
    screens,
    get hud() {
      return hud;
    },
    dbg,
    step(n = 1, dt = 1 / 60, inp: Partial<GameInput> | null = null) {
      dbg.manual = true;
      dbg.input = inp;
      for (let i = 0; i < n; i++) tick(dt, dt);
      dbg.input = null;
      return state;
    },
    run() {
      dbg.manual = false;
    },
    start(depth = 1, seed = 1234) {
      return startRun(seed, depth);
    },
    god(on = true) {
      dbg.god = on;
    },
    give() {
      const p = game?.player;
      if (!p) return;
      for (const g of GUN_ORDER) {
        p.guns.add(g);
        p.mag[g] = p.magSize(g);
        const def = GUNS[g];
        if (def.ammo !== 'none') p.ammo[def.ammo] = def.maxAmmo;
      }
      p.hp = p.maxHp;
      p.armor = 100;
    },
    killAll() {
      const g = game;
      if (!g) return;
      for (const f of g.foes) if (f.alive && f.state !== 'spawn') f.die(g);
    },
    floor(n: number) {
      if (game) return enterFloor(n).then(beginPlay);
    },
    tp(x: number, z: number, yaw?: number) {
      const p = game?.player;
      if (!p) return;
      p.x = x;
      p.z = z;
      if (yaw !== undefined) p.yaw = yaw;
    },
    look(yaw: number, pitch = 0) {
      const p = game?.player;
      if (!p) return;
      p.yaw = yaw;
      p.pitch = pitch;
    },
    walk(pts: [number, number][], maxN = 900) {
      const g = game;
      if (!g) return null;
      let i = 0;
      let n = 0;
      while (i < pts.length && n < maxN) {
        const p = g.player;
        const [tx, tz] = pts[i];
        const dx = tx - p.x;
        const dz = tz - p.z;
        if (Math.hypot(dx, dz) < 0.7) {
          i++;
          continue;
        }
        const dy = Math.atan2(Math.sin(Math.atan2(-dx, -dz) - p.yaw), Math.cos(Math.atan2(-dx, -dz) - p.yaw));
        hc.step(1, 1 / 60, { dyaw: -dy * 0.3, my: Math.abs(dy) < 0.5 ? 1 : 0.2 });
        n++;
        if (state !== 'play' || g.mode !== 'play') break;
      }
      return { i, n, x: g.player.x, z: g.player.z, hp: g.player.hp, mode: g.mode, lock: g.lockInfo() };
    },
    fight(maxN = 600, room?: number) {
      const g = game;
      if (!g) return null;
      let n = 0;
      while (n < maxN) {
        const p = g.player;
        const foes = g.foes.filter((f) => f.alive && f.state !== 'spawn' && (room === undefined || f.room === room));
        if (!foes.length) {
          hc.step(1);
          n++;
          if (!g.lockInfo()) break;
          continue;
        }
        foes.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
        const f = foes[0];
        const dx = f.x - p.x;
        const dz = f.z - p.z;
        const want = Math.atan2(-dx, -dz);
        const dy = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw));
        const pitchTo = Math.atan2(f.cy - 1.62, Math.hypot(dx, dz));
        hc.step(1, 1 / 60, { dyaw: -dy * 0.35, dpitch: -(pitchTo - p.pitch) * 0.35, fire: Math.abs(dy) < 0.08, mx: Math.sin(n / 40) });
        n++;
        if (g.mode !== 'play') break;
      }
      const p = g.player;
      return { n, hp: Math.round(p.hp), armor: p.armor, mode: g.mode, lock: g.lockInfo(), kills: g.stats.kills, shots: g.stats.shots, hits: g.stats.hits };
    },
    info() {
      const g = game;
      if (!g) return null;
      return {
        start: g.plan.start,
        exit: g.plan.exit,
        rooms: g.plan.rooms.map((r) => `${r.id}:${r.kind}@${r.x},${r.z} ${r.w}x${r.h} ${r.state} waves=${r.waves.map((w) => w.length).join('/')} doors=${r.doors.join(',')}`),
        doors: g.plan.doors.map((d) => `${d.id}:c${d.cx},${d.cz} ${d.axis}${(d as { lift?: string }).lift ? ' ' + (d as { lift?: string }).lift : ''}${d.locked ? ' locked' : ''}`),
      };
    },
  };
  (window as unknown as { __hc: typeof hc }).__hc = hc;
}

requestAnimationFrame(loop);
void boot().catch((err) => {
  console.error(err);
  screens.loading(1, String(err?.message ?? err).toUpperCase().slice(0, 80));
});
