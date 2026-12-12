// Run with Playwright on NODE_PATH, Vite on port 5173 (or GAME_URL) and a local Chrome install.
const { chromium } = require('playwright');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 384, height: 216 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}?debug&seed=71223`);
    await page.waitForFunction(() => window.__hc?.state === 'title', null, { timeout: 90000 });
    const states = await page.evaluate(async () => {
      const h = window.__hc;
      h.dbg.manual = true;
      // Seed AI, particles and other Math.random users as well as the floor generator.
      let seed = 71223;
      Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
      await h.start(1, 71223);
      const g = h.game;
      const out = [];
      const first = g.foes.find((f) => g.plan.rooms[f.room].kind !== 'corridor');
      for (let i = 0; i < 360; i++) {
        if (i === 65) h.tp(first.x + 1, first.z + 1);
        const p = g.player;
        const f = g.foes.find((f) => f.room === first.room && f.alive) || first;
        h.step(1, 1 / 60, {
          mx: Math.sin(i / 33),
          my: 0.3,
          aim: { kind: 'dir', x: f.x - p.x, y: p.z - f.z },
          fire: i > 60,
          dash: i === 12 || i === 154,
          arc: i === 100,
          reload: i === 211,
          flare: i === 257,
        });
        if ([60, 120, 240, 360].includes(i + 1))
          out.push({
            frame: i + 1,
            player: [p.x, p.z, p.yaw, p.vx, p.vz, p.hp, p.armor, p.gun, p.mag.hornet, p.dashCd, g.player.od, g.player.arcCd],
            foes: g.foes.map((f) => [f.kind, f.x, f.z, f.hp, f.state, f.cd, f.face]),
            score: g.score,
            kills: g.stats.kills,
          });
      }
      return out;
    });
    const hashes = states.map((s) => createHash('sha256').update(JSON.stringify(s)).digest('hex'));
    console.log(JSON.stringify({ hashes, score: states.at(-1).score, kills: states.at(-1).kills, errors }));
    assert.deepEqual(errors, []);
    // Re-recorded on branch foes2 (2026-12-12). The 7574ff8 hashes had gone stale on main
    // (main gives 40f1a2a2..., 507f3a77..., 24c61c7e..., 32b9d13c...). foes2 with its placement pass
    // switched off gives exactly main's hashes; these differ only because B1 now hides mimics among
    // the urns (src/gen/foes2_place.ts).
    assert.deepEqual(hashes, [
      '3964209fa0616d1a7ec6fedcbbf44a2055be367abc85b9dcda5038519ad1f24e',
      '0d2fd2ee858a4781b410dbd5f8ae25c6c59fe84f270f5998e106f332828f4583',
      '43b500e81c30d5d75948c4cb3810fec9fdc75bdd66bc4bc6f61eae78605a78a0',
      '7c97fe1490e465f44e0b5131b50bd8d83aad240a2161329dbc53ab2e41e1d762',
    ]);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
