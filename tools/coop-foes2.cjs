// tools/coop-foes2.cjs — two local pages, host and guest, over the real co-op lobby.
// The guest is grabbed by a tako and must see it, be unable to fire,
// and roll free after 0.5 s; then the host rescues it by shooting the tako; mimic dormancy and a siren
// shield replicate. Run with Playwright on NODE_PATH and the dev server on 5173.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const OUT = (process.env.SHOT_DIR || 'docs/screens/foes2') + '/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
  const errors = [];
  const log = (...a) => console.log(...a);
  try {
    const a = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const b = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
    for (const [i, p] of [a, b].entries()) {
      p.on('pageerror', (e) => errors.push(i + ' ' + e.message));
      p.on('console', (m) => { if (m.type() === 'error' && !/failed to load/.test(m.text())) errors.push(i + ' ' + m.text().slice(0, 160)); });
    }
    const divers = ['hero', 'reef'];
    await Promise.all([a, b].map(async (p, i) => {
      await p.goto((process.env.GAME_URL || 'http://localhost:5173/') + '?debug&seed=71223' + (i === 1 ? '&touch' : ''));
      await p.waitForSelector('#title.on', { timeout: 90000 });
      await p.click('[data-act=coop]');
      await p.fill('#diver', ['KAI', 'MINNOW'][i]);
      await p.locator('#diver').blur();
      await p.click('#coop [data-diver=' + divers[i] + ']');
    }));
    await a.click('button[value=host]');
    const code = await a.locator('.waiting h2').innerText();
    await b.fill('#join-code', code);
    await b.click('button[value=join]');
    await a.waitForFunction(() => window.__hc.session.seats.length === 2, null, { timeout: 30000 });
    await a.click('button[value=start]');
    await Promise.all([a, b].map((p) => p.waitForFunction(() => window.__hc.state === 'play', null, { timeout: 30000 })));
    log('play');
    // Fixture on the host: a big room, everyone tough, the guest 6 m from a tako with a clear line.
    const fx = await a.evaluate(() => {
      const h = window.__hc, g = h.game;
      for (const p of g.players) { p.hp = p.maxHp = 1e4; }
      for (const f of g.foes) { f.state = 'dead'; f.hp = 0; f.deadT = 99; }
      const rooms = g.plan.rooms.filter((r) => r.kind !== 'corridor' && r.kind !== 'start' && r.kind !== 'boss').sort((x, y) => y.w * y.h - x.w * x.h);
      const room = rooms[0];
      room.state = 'clear'; room.waves = [];
      const q = g.players[1];
      const clear = (x0, z0, x1, z1) => { const d = Math.hypot(x1 - x0, z1 - z0); for (let s = 0; s <= d; s += 0.25) if (!g.level.free(x0 + (x1 - x0) * s / d, z0 + (z1 - z0) * s / d, 0.45)) return false; return true; };
      for (const c of room.cells) {
        const x = ((c % g.plan.w) + 0.5) * 3, z = (Math.floor(c / g.plan.w) + 0.5) * 3;
        for (let k = 0; k < 8; k++) {
          const an = k / 8 * Math.PI * 2, tx = x + Math.cos(an) * 6, tz = z + Math.sin(an) * 6;
          if (g.level.regionAt(tx, tz) !== room.id || !clear(x, z, tx, tz)) continue;
          // host stands 9 m off to the side of the guest, so the guest is the tako's nearest diver
          for (let j = 0; j < 8; j++) {
            const bn = j / 8 * Math.PI * 2, hx = x + Math.cos(bn) * 9, hz = z + Math.sin(bn) * 9;
            if (Math.hypot(hx - tx, hz - tz) < 8.5 || !g.level.free(hx, hz, 0.5)) continue;
            g.player.x = hx; g.player.z = hz;
            q.x = x; q.z = z;
            window.__spot = { x, z, tx, tz, room: room.id };
            return window.__spot;
          }
        }
      }
      return null;
    });
    log('fixture', JSON.stringify(fx));
    if (!fx) throw Error('no fixture spot');
    await sleep(1500);
    // 1. a dormant mimic replicates dormant
    await a.evaluate(() => { const s = window.__spot, g = window.__hc.game; const m = g.spawnFoe('mimic', g.player.x + (g.player.x - s.x) * 0.7, g.player.z + (g.player.z - s.z) * 0.7, s.room); m.state = 'idle'; m.awake = false; m.dormant = true; window.__m = m; });
    await sleep(1200);
    const dorm = [await a.evaluate(() => window.__m.dormant), await b.evaluate(() => window.__hc.game.foes.filter((f) => f.kind === 'mimic' && f.alive).map((f) => f.dormant))];
    log('mimic dormant: host', dorm[0], 'guest', dorm[1]);
    assert.ok(dorm[0] && dorm[1].length === 1 && dorm[1][0], 'a dormant mimic replicates dormant');
    await a.evaluate(() => { const g = window.__hc.game, m = window.__m; g.players[1].x = m.x + 3; g.players[1].z = m.z; });
    await sleep(800);
    log('guest walked up (host moves it 3 m away): host dormant', await a.evaluate(() => window.__m.dormant), 'guest sees', await b.evaluate(() => window.__hc.game.foes.filter((f) => f.kind === 'mimic' && f.alive).map((f) => [f.dormant, f.state, f.pattern])));
    assert.ok(!(await a.evaluate(() => window.__m.dormant)) && !(await b.evaluate(() => window.__hc.game.foes.find((f) => f.kind === 'mimic' && f.alive)?.dormant)), 'the guest walking up wakes it');
    await a.evaluate(() => { const s = window.__spot, g = window.__hc.game; g.players[1].x = s.x; g.players[1].z = s.z; });
    await sleep(800);
    await a.evaluate(() => { window.__m.state = 'dead'; window.__m.hp = 0; });
    // 2. tako lash at the guest
    await a.evaluate(() => { const s = window.__spot, g = window.__hc.game; const f = g.spawnFoe('tako', s.tx, s.tz, s.room); f.state = 'chase'; f.awake = true; f.cd = 0; window.__t = f; });
    await b.waitForFunction(() => window.__hc.game.foes.some((f) => f.kind === 'tako' && f.state === 'attack' && f.pattern === 'lash' && f.t > 0.3), null, { timeout: 15000 });
    await b.screenshot({ path: OUT + 'coop_guest_tako_telegraph.png' });
    await b.waitForFunction(() => window.__hc.game.local.grabT > 0.2, null, { timeout: 8000 });
    const m0 = await a.evaluate(() => { const q = window.__hc.game.players[1]; return q.mag[q.gun]; });
    await b.evaluate(() => { window.__hc.dbg.input = { fire: true, aim: { kind: 'dir', x: 1, y: 0 } }; });
    await sleep(250);
    await b.screenshot({ path: OUT + 'coop_guest_grabbed.png' });
    const held = await b.evaluate(() => ({ grabT: +window.__hc.game.local.grabT.toFixed(2) }));
    const m1 = await a.evaluate(() => { const q = window.__hc.game.players[1]; return { mag: q.mag[q.gun], grabT: +q.grabT.toFixed(2) }; });
    log('guest held', JSON.stringify(held), 'host sees', JSON.stringify(m1), 'mag before', m0, '(equal = no shots while held)');
    assert.equal(m1.mag, m0, 'a held guest cannot fire');
    assert.ok(held.grabT > 0 && m1.grabT > 0, 'both sides agree the guest is held');
    // roll free after the lock
    await b.waitForFunction(() => window.__hc.game.local.grabT > 0.6, null, { timeout: 5000 }).catch(() => {});
    const before = await b.evaluate(() => { const p = window.__hc.game.local; return [p.x, p.z]; });
    await b.evaluate(() => { window.__hc.dbg.input = { dash: true, mx: 1, fire: false }; });
    await sleep(120);
    await b.evaluate(() => { window.__hc.dbg.input = { mx: 1 }; });
    await sleep(600);
    const after = await Promise.all([b.evaluate(() => { const p = window.__hc.game.local; return { grabT: p.grabT, grabCd: +p.grabCd.toFixed(2), x: p.x, z: p.z }; }), a.evaluate(() => { const q = window.__hc.game.players[1]; return { grabT: q.grabT, grabCd: +q.grabCd.toFixed(2), x: q.x, z: q.z }; })]);
    log('after roll: guest', JSON.stringify(after[0]), 'host', JSON.stringify(after[1]), 'moved', Math.hypot(after[0].x - before[0], after[0].z - before[1]).toFixed(2), 'guest/host gap', Math.hypot(after[0].x - after[1].x, after[0].z - after[1].z).toFixed(2));
    assert.equal(after[0].grabT, 0);
    assert.equal(after[1].grabT, 0);
    assert.ok(Math.hypot(after[0].x - after[1].x, after[0].z - after[1].z) < 1, 'no rubber-band after the roll');
    const c0 = await a.evaluate(() => { const q = window.__hc.game.players[1]; return q.mag[q.gun]; });
    await b.evaluate(() => { window.__hc.dbg.input = { fire: true, aim: { kind: 'dir', x: 1, y: 0 } }; });
    await sleep(500);
    const c1 = await a.evaluate(() => { const q = window.__hc.game.players[1]; return q.mag[q.gun]; });
    log('control: guest mag while free', c0, '->', c1);
    assert.ok(c1 < c0, 'control: the same input fires when free');
    await b.evaluate(() => { window.__hc.dbg.input = null; });
    // 3. rescue: wait out the immunity, get grabbed again, host shoots the tako hard
    await a.evaluate(() => { const s = window.__spot, g = window.__hc.game, q = g.players[1]; q.x = s.x; q.z = s.z; });
    await sleep(3300);
    await a.evaluate(() => { window.__t.cd = 0; window.__t.x = window.__spot.tx; window.__t.z = window.__spot.tz; });
    let grabbed2 = false;
    for (let i = 0; i < 20 && !grabbed2; i++) {
      await sleep(500);
      grabbed2 = await b.evaluate(() => window.__hc.game.local.grabT > 0.1);
      if (i % 4 === 0 || grabbed2) log('  host:', JSON.stringify(await a.evaluate(() => { const t = window.__t, g = window.__hc.game, q = g.players[1]; return { st: t.state, pat: t.pattern, cd: +t.cd.toFixed(2), sees: t.sees, alive: t.alive, dGuest: +Math.hypot(t.x - q.x, t.z - q.z).toFixed(2), dHost: +Math.hypot(t.x - g.player.x, t.z - g.player.z).toFixed(2), qcd: +q.grabCd.toFixed(2), qghost: +q.ghostT.toFixed(2), grabT: +q.grabT.toFixed(2) }; })));
    }
    await a.evaluate(() => { const t = window.__t; t.damage(window.__hc.game, t.maxHp * 0.35, 1, 0); });
    await sleep(500);
    log('rescue: grabbed again', grabbed2, 'guest grabT after host hit', await b.evaluate(() => window.__hc.game.local.grabT), 'tako stunned', await a.evaluate(() => window.__t.stunT > 0 || window.__t.pattern !== 'hold'));
    assert.ok(grabbed2, 'grabbed again after the immunity');
    assert.equal(await b.evaluate(() => window.__hc.game.local.grabT), 0, 'the host shooting the tako frees the guest');
    await a.evaluate(() => { window.__t.damage(window.__hc.game, 1e4, 1, 0); });
    // 4. siren shield shows on the guest
    await a.evaluate(() => { const s = window.__spot, g = window.__hc.game; const k = g.spawnFoe('skitter', s.tx, s.tz, s.room); k.state = 'chase'; k.awake = true; k.cd = 99; const r = g.spawnFoe('siren', s.tx + (s.tx - s.x) * 0.5, s.tz + (s.tz - s.z) * 0.5, s.room); r.state = 'chase'; r.awake = true; r.blinkCd = 0; window.__k = k; });
    let shielded = false;
    for (let i = 0; i < 24 && !shielded; i++) {
      await sleep(500);
      shielded = await b.evaluate(() => window.__hc.game.foes.some((f) => f.alive && f.shield > 0));
      if (i % 4 === 0) log('  host siren:', JSON.stringify(await a.evaluate(() => window.__hc.game.foes.filter((f) => f.alive && (f.kind === 'siren' || f.kind === 'skitter')).map((f) => [f.kind, f.state, f.pattern, +f.blinkCd.toFixed(2), f.awake, Math.round(f.shield), +f.x.toFixed(1), +f.z.toFixed(1)]))));
    }
    await b.screenshot({ path: OUT + 'coop_guest_shield.png' });
    log('guest sees a shield:', shielded, await b.evaluate(() => window.__hc.game.foes.filter((f) => f.alive && f.shield > 0).map((f) => f.kind + ':' + Math.round(f.shield))));
    assert.ok(shielded, 'the guest sees the siren shield');
    // 5. a moray pair: the guest sees the fence, is zapped and slowed on it without drifting from the host's copy,
    // and one kill drops the fence and enrages the survivor.
    await a.evaluate(() => {
      const s = window.__spot, g = window.__hc.game;
      for (const f of g.foes) if (f.alive) { f.state = 'dead'; f.hp = 0; }
      const m1 = g.spawnFoe('moray', s.x - 2.6, s.z - 0.5, s.room), m2 = g.spawnFoe('moray', s.x + 2.6, s.z - 0.5, s.room);
      m1.mate = m2; m2.mate = m1;
      for (const f of [m1, m2]) { f.state = 'chase'; f.awake = true; f.cd = 99; }
      window.__pin = setInterval(() => { m1.x = s.x - 2.6; m1.z = s.z - 0.5; m2.x = s.x + 2.6; m2.z = s.z - 0.5; m1.cd = m2.cd = 99; }, 8);
      window.__mo = [m1, m2];
      const q = g.players[1]; q.x = s.x; q.z = s.z + 3;
    });
    await sleep(900);
    const fence = await b.evaluate(() => window.__hc.game.foes.filter((f) => f.alive && f.kind === 'moray').map((f) => ({ phase: f.phase, tx: +f.tx.toFixed(1), tz: +f.tz.toFixed(1), x: +f.x.toFixed(1), z: +f.z.toFixed(1) })));
    log('guest sees morays', JSON.stringify(fence));
    assert.equal(fence.length, 2);
    assert.ok(fence.every((f) => f.phase === 1), 'fence up on the guest');
    assert.ok(Math.hypot(fence[0].tx - fence[1].x, fence[0].tz - fence[1].z) < 0.6, 'tx/tz track the mate');
    await b.screenshot({ path: OUT + 'coop_guest_moray_fence.png' });
    await a.evaluate(() => { const s = window.__spot, q = window.__hc.game.players[1]; q.x = s.x; q.z = s.z - 0.5; });
    await sleep(700);
    const zap = await Promise.all([b.evaluate(() => { const p = window.__hc.game.local; return { slowT: +p.slowT.toFixed(2), hp: Math.round(p.hp), x: p.x, z: p.z }; }), a.evaluate(() => { const q = window.__hc.game.players[1]; return { slowT: +q.slowT.toFixed(2), hp: Math.round(q.hp), x: q.x, z: q.z }; })]);
    const gap = Math.hypot(zap[0].x - zap[1].x, zap[0].z - zap[1].z);
    log('on the fence: guest', JSON.stringify(zap[0]), 'host', JSON.stringify(zap[1]), 'gap', gap.toFixed(2));
    assert.ok(zap[0].slowT > 0 && zap[1].slowT > 0, 'zapped and slowed on both sides');
    assert.ok(gap < 1, 'slowed guest stays with the host copy');
    await a.evaluate(() => { clearInterval(window.__pin); window.__mo[0].damage(window.__hc.game, 1e4, 1, 0); });
    await sleep(700);
    const left = await b.evaluate(() => window.__hc.game.foes.filter((f) => f.alive && f.kind === 'moray').map((f) => f.phase));
    log('after one dies, guest sees', JSON.stringify(left));
    assert.deepEqual(left, [2], 'fence down, survivor enraged');
    await b.screenshot({ path: OUT + 'coop_guest_moray_enraged.png' });
    log('errors', JSON.stringify(errors));
    assert.deepEqual(errors, []);
    log('coop foes2: ok');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
