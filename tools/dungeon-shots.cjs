// Before/after screenshots and a busy-fight frame-time probe for the dungeon look.
// Run with Playwright on NODE_PATH, Vite on PORT (default 5175) and a local Chrome install:
//   node tools/dungeon-shots.cjs <before|after> [shots|perf|all]
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const tag = process.argv[2] || 'after';
const what = process.argv[3] || 'all';
const PORT = process.env.PORT || 5175;
const OUT = path.join(__dirname, '..', 'docs', 'screens', 'dungeon');
fs.mkdirSync(OUT, { recursive: true });

// zone, floor, seed[, file label]: every zone, plus the ember realm (floors 4-6, braziers) and the
// grove realm (floors 7-9).
const SHOTS = [
  ['market', 1, 4242],
  ['transit', 1, 4242],
  ['servers', 2, 4242],
  ['hydro', 3, 4242],
  ['labs', 7, 4242],
  ['core', 8, 4242],
  ['transit', 5, 4242, 'ember'],
];
const SIZES = [
  [1440, 900, ''],
  [844, 390, '-844'],
];

async function open(browser, w, h, url, touch, preset) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!touch });
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  // preset: a PICTURE setting to force ('low' is the FAST tier that AUTO gives phones)
  if (preset) await page.addInitScript((q) => localStorage.setItem('hyokai.settings', JSON.stringify({ quality: q })), preset);
  await page.goto(url);
  await page.waitForFunction(() => window.__hc?.state === 'play' && window.__hc.game, null, { timeout: 120000 });
  await page.evaluate(() => {
    const h = window.__hc;
    h.god(true);
    h.dbg.manual = true;
    let seed = 99;
    Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    h.step(260);
  });
  return page;
}

async function busy(page) {
  return page.evaluate(() => {
    const h = window.__hc;
    const g = h.game;
    const rooms = g.plan.rooms.filter((r) => r.kind === 'combat' || r.kind === 'hall');
    rooms.sort((a, b) => b.w * b.h - a.w * a.h);
    const r = rooms[0];
    const CELL = 3;
    const cx = (r.x + r.w / 2) * CELL;
    const cz = (r.z + r.h / 2) * CELL;
    h.tp(cx, cz + 2);
    h.step(20);
    const kinds = ['warden', 'skitter', 'kite', 'doll', 'spindle', 'ox', 'lancer', 'gnat', 'tick'];
    let made = 0;
    for (let i = 0; made < 25 && i < 200; i++) {
      const a = (i * 2.399) % (Math.PI * 2);
      const d = 3 + (i % 5) * 1.6;
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d * 0.7;
      if (!g.level.free(x, z, 0.6)) continue;
      if (g.spawnFoe(kinds[i % kinds.length], x, z, r.id)) made++;
    }
    for (let i = 0; i < 150; i++) {
      const p = g.player;
      const f = g.foes.find((f) => f.alive);
      h.step(1, 1 / 60, f ? { aim: { kind: 'dir', x: f.x - p.x, y: p.z - f.z }, fire: true, mx: Math.sin(i / 30) * 0.4 } : null);
    }
    return { made, alive: g.foes.filter((f) => f.alive).length, bullets: g.bullets?.length ?? -1 };
  });
}

async function perf(page) {
  return page.evaluate(() => {
    const h = window.__hc;
    const g = h.game;
    const ctx = h.renderer.gl.getContext();
    const px = new Uint8Array(4);
    const ts = [];
    for (let i = 0; i < 260; i++) {
      const p = g.player;
      const f = g.foes.find((f) => f.alive);
      const t0 = performance.now();
      h.step(1, 1 / 60, f ? { aim: { kind: 'dir', x: f.x - p.x, y: p.z - f.z }, fire: false } : null);
      ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px);
      if (i >= 60) ts.push(performance.now() - t0);
    }
    ts.sort((a, b) => a - b);
    const mean = ts.reduce((a, b) => a + b, 0) / ts.length;
    const dbg = ctx.getExtension('WEBGL_debug_renderer_info');
    return {
      gpu: dbg ? ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '?',
      mean: +mean.toFixed(2),
      median: +ts[ts.length >> 1].toFixed(2),
      p90: +ts[Math.floor(ts.length * 0.9)].toFixed(2),
      alive: g.foes.filter((f) => f.alive).length,
    };
  });
}

// Wall occlusion probe: stand in a room and put a foe and a pickup hugging the far side of an
// east/west wall 9-12 m to the side, where a tall wall leans over the floor behind it at the edge of
// a phone-landscape screen. Writes occl-<zone>-844-<tag>.jpg.
async function occlusion(page) {
  return page.evaluate(() => {
    const h = window.__hc;
    const g = h.game;
    const { cell, w, h: H } = g.plan;
    const CELL = 3;
    const open = (x, z) => x >= 0 && z >= 0 && x < w && z < H && cell[z * w + x] !== 0;
    const solid = (x, z) => x >= 0 && z >= 0 && x < w && z < H && cell[z * w + x] === 0;
    for (let pz = 2; pz < H - 2; pz++)
      for (let px = 2; px < w - 2; px++) {
        if (!open(px, pz) || !open(px, pz - 1) || !open(px, pz + 1)) continue;
        const x0 = (px + 0.5) * CELL;
        const z0 = (pz + 0.5) * CELL;
        if (!g.level.free(x0, z0, 0.6)) continue;
        for (const s of [-1, 1]) {
          // target cell tx is s*3..4 cells to the side; the wall cell beside it faces the player
          for (let d = 3; d <= 4; d++) {
            const tx = px + s * d;
            if (!open(tx, pz) || !solid(tx - s, pz) || !solid(tx - s, pz - 1)) continue;
            let wall = 0;
            for (let x = tx - s; x !== px; x -= s) if (solid(x, pz)) wall++;
            if (wall < 1) continue;
            // hug the wall's far face (0.4 m off it), inside the strip a leaning wall can cover
            const face = (tx + (s > 0 ? 0 : 1)) * CELL;
            const fx = face + s * 0.4;
            if (!g.level.free(fx, z0, 0.3)) continue;
            h.tp(x0, z0);
            h.step(30);
            const room = g.plan.region[pz * w + tx];
            const f = g.spawnFoe('skitter', fx, z0, room);
            g.pickups.push({ kind: 'pRapid', x: fx, z: z0 + 1.1, taken: false, t: 0 });
            h.step(40);
            return { px, pz, tx, side: s, foe: !!f, fx: +fx.toFixed(2), wallX: face };
          }
        }
      }
    return null;
  });
}

(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: process.env.HEADED ? false : true,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
  });
  try {
    if (what === 'shots' || what === 'all') {
      const only = process.env.ZONE;
      for (const [zone, floor, seed, label = zone] of SHOTS) {
        if (only && only !== label) continue;
        for (const [w, hh, sfx] of SIZES) {
          const touch = w < 1000;
          const page = await open(browser, w, hh, `http://127.0.0.1:${PORT}/?debug&play${touch ? '&touch' : ''}&zone=${zone}&seed=${seed}&floor=${floor}`, touch);
          await page.screenshot({ path: path.join(OUT, `${label}${sfx}-${tag}.jpg`), quality: 88, type: 'jpeg' });
          await page.close();
          console.log('shot', label, w);
        }
      }
      for (const [w, hh, sfx] of SIZES) {
        if (only && only !== 'fight') continue;
        const touch = w < 1000;
        const page = await open(browser, w, hh, `http://127.0.0.1:${PORT}/?debug&play${touch ? '&touch' : ''}&zone=market&seed=4242&floor=1`, touch);
        console.log('fight', await busy(page));
        await page.screenshot({ path: path.join(OUT, `fight${sfx}-${tag}.jpg`), quality: 88, type: 'jpeg' });
        await page.close();
      }
    }
    if (what === 'occl' || what === 'all') {
      for (const [zone, floor, seed] of SHOTS.slice(0, 6)) {
        const page = await open(browser, 844, 390, `http://127.0.0.1:${PORT}/?debug&play&touch&zone=${zone}&seed=${seed}&floor=${floor}`, true);
        const at = await occlusion(page);
        console.log('occl', zone, JSON.stringify(at));
        if (at) await page.screenshot({ path: path.join(OUT, `occl-${zone}-844-${tag}.jpg`), quality: 88, type: 'jpeg' });
        await page.close();
      }
    }
    if (what === 'perf' || what === 'all') {
      for (const [w, hh, preset] of [[844, 390], [1440, 900], [844, 390, 'low']]) {
        const page = await open(browser, w, hh, `http://127.0.0.1:${PORT}/?debug&play&zone=market&seed=4242&floor=1`, false, preset);
        await busy(page);
        const runs = [];
        for (let k = 0; k < 3; k++) runs.push(await perf(page));
        console.log('perf', w, hh, preset || 'auto', JSON.stringify(runs.map(({ gpu, ...r }) => r)), runs[0].gpu);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
})();
