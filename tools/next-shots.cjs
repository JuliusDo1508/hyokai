// Integration shots for branch `next` (foes2 + dungeon look): every foes2 kind with its telegraph forced,
// in the water, ice and ember zones, at 1440x900 and at 844x390 with touch controls, HUD on (except the
// floor-start banner, which only fades on real frames).
// Run with Playwright on NODE_PATH, Chrome, and the dev server on 5173 (or GAME_URL):
//   node tools/next-shots.cjs <tag> [scene,scene...]       writes docs/screens/next/<scene>-<zone>[-844]-<tag>.jpg
// Env: ZONES=water,ice,ember to pick zones, SIZES=1440,844 to pick sizes, OUT_DIR to write elsewhere.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const tag = process.argv[2] || 'after';
const only = process.argv[3] ? new Set(process.argv[3].split(',')) : null;
const BASE = process.env.GAME_URL || 'http://localhost:5173/';
const OUT = process.env.OUT_DIR || path.join(__dirname, '..', 'docs', 'screens', 'next');
fs.mkdirSync(OUT, { recursive: true });

// label, zone, floor, seed: Drowned Agora (water), Frozen Archive (ice), ember realm (lava braziers)
const ZONES = [
  ['water', 'market', 1, 4242],
  ['ice', 'servers', 2, 4242],
  ['ember', 'transit', 5, 4242],
].filter((z) => !process.env.ZONES || process.env.ZONES.split(',').includes(z[0]));
const SIZES = [
  [1440, 900, false, ''],
  [844, 390, true, '-844'],
].filter((s) => !process.env.SIZES || process.env.SIZES.split(',').includes(String(s[0])));

// Each scene spawns foes around the player (camera looks north, -z) and forces their state.
// Runs in the page: (g, p, room, spawn) => void. spawn(kind, dx, dz) places a foe relative to the player.
const SCENES = {
  // the kani beside a warden (colour reference), the kani's cone mid wind-up
  kani_cleave: (g, p, room, spawn, KANI) => {
    const k = spawn('kani', -1.2, -3.4);
    spawn('warden', 2.6, -2.2);
    k.setState('attack');
    k.pattern = 'cleave';
    k.face = k.beamA = Math.atan2(p.z - k.z, p.x - k.x);
    k.t = KANI.wind * 0.75;
  },
  // the coordinator's repro: the kani in the brightest lamp pool of the room, a warden beside it
  kani_lamp: (g, p, room, spawn) => {
    const s = window.__spot;
    const r = g.plan.rooms[room];
    const lm = g.lm;
    const LM_RES = 2; // texels per metre, src/world/lightmap.ts
    let best = null;
    for (let z = r.z * 3 + 1.5; z < (r.z + r.h) * 3 - 1.5; z += 0.5) {
      for (let x = r.x * 3 + 2.5; x < (r.x + r.w) * 3 - 2.5; x += 0.5) {
        if (!g.level.free(x - 1.7, z - 1, 0.9) || !g.level.free(x + 1.7, z - 1, 0.6) || !g.level.free(x, z, 0.5)) continue;
        const i = (Math.floor(z * LM_RES) * lm.w + Math.floor(x * LM_RES)) * 4;
        const l = 0.3 * lm.data[i] + 0.55 * lm.data[i + 1] + 0.15 * lm.data[i + 2];
        if (!best || l > best.l) best = { x, z, l };
      }
    }
    const b = best ?? { x: s.x, z: s.z };
    spawn('kani', b.x - 1.7 - s.x, b.z - 1 - s.z);
    spawn('warden', b.x + 1.7 - s.x, b.z - 1 - s.z);
    return { px: b.x, pz: b.z + 0.8 };
  },
  kani_slam: (g, p, room, spawn, KANI) => {
    const k = spawn('kani', 0, -3.2);
    k.setState('attack');
    k.pattern = 'slam';
    k.face = k.beamA = Math.atan2(p.z - k.z, p.x - k.x);
    k.t = KANI.slamWind * 0.7;
  },
  kani_ring: (g, p, room, spawn, KANI) => {
    const k = spawn('kani', 0, -3.2);
    k.setState('attack');
    k.pattern = 'slam';
    k.face = k.beamA = Math.atan2(p.z - k.z, p.x - k.x);
    k.fired = 1;
    k.t = KANI.slamWind + KANI.slamGrow * 0.55;
  },
  tako_lash: (g, p, room, spawn, KANI, TAKO) => {
    const t = spawn('tako', -3.6, -3.0);
    t.setState('attack');
    t.pattern = 'lash';
    t.face = t.beamA = Math.atan2(p.z - t.z, p.x - t.x);
    t.t = TAKO.lock + 0.08;
  },
  tako_grab: (g, p, room, spawn) => {
    const t = spawn('tako', -3.0, -2.6);
    t.setState('attack');
    t.pattern = 'hold';
    t.face = t.beamA = Math.atan2(p.z - t.z, p.x - t.x);
    t.tx = p.x;
    t.tz = p.z;
    t.t = 0.2;
    t.spinT = 9;
    p.grabBy = t;
    p.grabT = 0.2;
  },
  moray_fence: (g, p, room, spawn) => {
    const a = spawn('moray', -2.8, -2.4);
    const b = spawn('moray', 2.8, -2.4);
    a.mate = b;
    b.mate = a;
    for (const f of [a, b]) {
      f.state = 'chase';
      f.awake = true;
      f.cd = 99;
    }
  },
  siren_song: (g, p, room, spawn) => {
    const s = spawn('siren', 0, -4.2);
    const w = spawn('warden', -2.6, -2.2);
    const k = spawn('skitter', 2.4, -2.4);
    s.setState('attack');
    s.pattern = 'song';
    s.t = 0.5;
    w.shield = k.shield = 40;
  },
  mimic: (g, p, room, spawn) => {
    const d = spawn('mimic', -2.4, -2.8);
    d.state = 'idle';
    d.awake = false;
    d.dormant = true;
    const m = spawn('mimic', 2.4, -2.8);
    m.setState('attack');
    m.pattern = 'bite';
    m.face = Math.atan2(p.z - m.z, p.x - m.x);
    m.t = 0.15;
  },
  // the older foes in the same light, for the same washed-out check
  older: (g, p, room, spawn) => {
    const row = ['warden', 'skitter', 'doll', 'spindle', 'lancer', 'tick', 'ram', 'auger'];
    row.forEach((k, i) => spawn(k, -5.6 + (i % 4) * 3.7, i < 4 ? -4.2 : -1.6));
  },
};

async function open(browser, w, h, touch, zone, floor, seed) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: touch });
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(`${BASE}?debug&play${touch ? '&touch' : ''}&zone=${zone}&seed=${seed}&floor=${floor}`);
  await page.waitForFunction(() => window.__hc?.state === 'play' && window.__hc.game, null, { timeout: 120000 });
  await page.evaluate(() => {
    const h = window.__hc;
    h.god(true);
    h.dbg.manual = true;
    let seed = 99;
    Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const g = h.game;
    // the start room's centre: lamp-lit and never locked down, so no wave joins in
    h.step(60);
    const p = g.player;
    const rid = g.level.regionAt(p.x, p.z);
    const r = g.plan.rooms[rid];
    const CELL = 3;
    const cx = (r.x + r.w / 2) * CELL;
    const cz = (r.z + r.h / 2) * CELL;
    window.__spot = g.level.free(cx, cz, 0.6) ? { x: cx, z: cz, room: rid } : { x: p.x, z: p.z, room: rid };
    // the floor-start banner (LIFT OFFLINE) only fades on real frames; hide it so it does not cover the foes
    const st = document.createElement('style');
    st.textContent = '.banner { display: none !important; }';
    document.head.appendChild(st);
    // let the floor banner and radio line clear
    h.step(420);
  });
  return page;
}

async function scene(page, name) {
  return page.evaluate(
    ([name, src]) => {
      const h = window.__hc;
      const g = h.game;
      const s = window.__spot;
      // clear foes from the last scene and any that wandered in
      for (const f of g.foes) if (f.alive && Math.hypot(f.x - s.x, f.z - s.z) < 16) { f.alive = false; f.state = 'dead'; f.deadT = 99; f.hp = 0; }
      g.foes = g.foes.filter((f) => f.alive);
      h.tp(s.x, s.z);
      const p = g.player;
      if (p.grabBy) { p.grabBy = null; p.grabT = 0; }
      const made = [];
      const spawn = (kind, dx, dz) => {
        const f = g.spawnFoe(kind, s.x + dx, s.z + dz, s.room);
        if (!f) return null;
        f.state = 'chase';
        f.awake = true;
        f.alpha = 1;
        f._pin = [s.x + dx, s.z + dz];
        made.push(f);
        return f;
      };
      const fn = (0, eval)('(' + src + ')');
      // KANI and TAKO timings from src/game/foes2.ts (the page has no handle on that module)
      const KANI = { wind: 0.6, slamWind: 0.75, slamGrow: 0.5 };
      const TAKO = { lock: 0.45 };
      // let spawned foes finish their spawn-in first, then force the scene's state
      const at = fn(g, p, s.room, spawn, KANI, TAKO) || { px: s.x, pz: s.z };
      h.tp(at.px, at.pz);
      h.step(50, 1 / 60, null);
      // re-force after spawn-in (spawn-in resets states): run the scene again on the same foes
      for (const f of made) { f.x = f._pin[0]; f.z = f._pin[1]; f.vx = f.vz = 0; f.alpha = 1; }
      const again = [];
      const spawn2 = (kind) => {
        const f = made.find((m) => m.kind === kind && !again.includes(m));
        again.push(f);
        return f;
      };
      fn(g, p, s.room, spawn2, KANI, TAKO);
      h.tp(at.px, at.pz);
      h.step(1, 1e-4, null);
      return made.map((f) => `${f.kind}:${f.state}/${f.pattern || '-'}${f.phase ? ' ph' + f.phase : ''}${f.shield ? ' sh' : ''}${f.dormant ? ' dorm' : ''}`).join(' ');
    },
    [name, SCENES[name].toString()],
  );
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  try {
    for (const [label, zone, floor, seed] of ZONES) {
      for (const [w, h, touch, sfx] of SIZES) {
        const page = await open(browser, w, h, touch, zone, floor, seed);
        for (const name of Object.keys(SCENES)) {
          if (only && !only.has(name)) continue;
          const st = await scene(page, name);
          const file = `${name}-${label}${sfx}-${tag}.jpg`;
          await page.screenshot({ path: path.join(OUT, file), quality: 85, type: 'jpeg' });
          console.log(file, st);
        }
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
})();
