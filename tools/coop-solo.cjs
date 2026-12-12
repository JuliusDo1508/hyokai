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
    // Recorded at 7574ff8 before the co-op refactor.
    assert.deepEqual(hashes, [
      '3bfc9c1609a282e8f0c9dfb199376683529cde35a5f657cdb64d0f5ebe5469d0',
      '8b814d3a83af74d0d7a6f85e7ce0633d76aca8a8ef76be5bd8b7a92bc21b74b4',
      '03c73fe9eb91529348bf77c956bc0c042403ec3bf280f3bcb0f270f725636b5a',
      '597458429856a89c895a043d74da5e3e99ac73b97df9c8e536194da9e70c0e3b',
    ]);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
