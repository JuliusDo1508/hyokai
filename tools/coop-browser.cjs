// Same-machine WebRTC smoke test. Use Chrome, Playwright on NODE_PATH and npm run dev.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const each = (fn) => Promise.all(pages.map(fn));
const pages = [],
  errors = [];
const base = process.env.GAME_URL || 'http://localhost:5173/';
const out = process.env.SHOT_DIR || 'docs/screens';
const shot = (p, name) => p.screenshot({ path: out + '/coop_' + name + '.png' });
const wait = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 25000 });
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    channel: 'chrome',
    args: [
      '--enable-unsafe-swiftshader',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
    ],
  });
  try {
    for (let i = 0; i < 3; i++) {
      const p = await browser.newPage({ viewport: i === 2 ? { width: 844, height: 390 } : { width: 960, height: 540 }, hasTouch: i === 2 });
      pages.push(p);
      p.on('pageerror', (e) => {
        errors.push(e.message);
        console.log(i, e.stack);
      });
      p.on('console', (m) => {
        if (m.type() === 'error') {
          errors.push(m.text());
          console.log(i, m.text().slice(0, 180));
        }
      });
    }
    const [a, b, c] = pages;
    const divers = ['hero', 'reef', 'pearl'];
    const armed = process.argv.includes('--arms');
    const arms = armed ? ['glaive','sun','moon'] : ['hornet','hornet','hornet'];
    await each(async (p, i) => {
      if (process.argv.includes('--relay')) await p.addInitScript(() => {
        Object.defineProperty(window,'RTCPeerConnection',{value:undefined});
      });
      if (armed) await p.addInitScript(slot => {
        localStorage.setItem('hyokai.diveLog.v1', JSON.stringify({depth:8,score:5000,chain:5}));
        localStorage.setItem('hyokai.shrine.v1', JSON.stringify({balance:slot+3, ranks:{heart:slot,current:2-slot,spring:slot}}));
      }, i);
      await p.goto(base + '?debug&seed=71223' + (i === 2 ? '&touch' : ''));
      await p.waitForSelector('#title.on', { timeout: 90000 });
      await p.click('[data-act=coop]');
      await p.fill('#diver', ['KAI', 'MINNOW', 'CORAL'][i]);
      await p.locator('#diver').blur();
      await p.click('#coop [data-diver=' + divers[i] + ']');
      assert.equal(await p.locator('#coop-arm').inputValue(), 'hornet');
      assert.equal(await p.locator('#coop-arm option:disabled').count(), armed ? 0 : 3);
      if (armed) await p.selectOption('#coop-arm', arms[i]);
      assert.equal(await p.locator('[aria-label=Players]').inputValue(),'3');
      assert.equal(await p.locator('[aria-label=Visibility]').inputValue(),'PUBLIC');
    });
    if (process.argv.includes('--relay')) {
      for (const text of await each(p=>p.locator('#coop footer').innerText())) assert.match(text,/Online relay/);
      console.log('WebRTC disabled on all clients');
    }
    if (process.argv.includes('--lobbies')) {
      await a.selectOption('[aria-label=Players]', '2');
      await a.selectOption('[aria-label=Visibility]', 'PRIVATE');
      await a.click('button[value=host]');
      const key = await a.locator('.waiting h2').innerText();
      await b.fill('#join-code', key.toLowerCase());
      await b.click('button[value=join]');
      await wait(a, () => __hc.session.seats.length === 2);
      await sleep(2900);
      assert.equal(await c.locator('.listings button[value="' + key + '"]').count(), 0);
      await c.fill('#join-code', 'O01IX');
      await c.click('button[value=join]');
      assert.match(await c.locator('#coop footer').innerText(), /Enter 5/);
      await c.fill('#join-code', key);
      await c.click('button[value=join]');
      await c.waitForSelector('[value=again]', { timeout: 20000 });
      assert.match(await c.locator('.waiting p').innerText(), /full/);
      console.log('private two-player room, invalid code and full lobby verified');
      await a.click('[value=start]');
      await wait(a, () => __hc.state === 'play');
      await c.click('button[value=again]');
      await c.waitForSelector('[value=again]', { timeout: 20000 });
      assert.match(await c.locator('.waiting p').innerText(), /started/);
      console.log('late retry rejected');
      await c.click('button[value=leave]');
      await c.fill('#join-code', key === 'ZZZ99' ? 'ZZZ98' : 'ZZZ99');
      const at = Date.now();
      await c.click('button[value=join]');
      await c.waitForSelector('[value=again]', { timeout: 20000 });
      assert.match(await c.locator('.waiting p').innerText(), process.argv.includes('--relay') ? /No host/ : /timed out/);
      console.log('unknown code with Retry (ms)', Date.now() - at);
      assert.deepEqual(errors, []);
      return;
    }
    await a.click('button[value=host]');
    assert.equal(await a.isDisabled('button[value=start]'), true);
    const code = await a.locator('.waiting h2').innerText();
    console.log('host', code);
    await b.fill('#join-code', code);
    await b.click('button[value=join]');
    await wait(a, () => window.__hc.session.seats.length === 2);
    console.log('code admitted');
    await c.waitForSelector('.listings button[value="' + code + '"]', { timeout: 20000 });
    await shot(c, 'open');
    await c.click('.listings button[value="' + code + '"]');
    await each((p) => wait(p, () => window.__hc.session?.seats.length === 3));
    console.log('public admitted');
    await shot(a, 'crew');
    await a.click('button[value=start]');
    await each((p) => wait(p, () => window.__hc.state === 'play'));
    const checkDivers = async () => {
      for (const picks of await each(p => p.evaluate(() => __hc.game.players.map(v => v.diver)))) {
        if (String(picks) !== String(divers)) throw Error('Diver mismatch ' + picks);
      }
      if (armed) {
        for (const party of await each(p=>p.evaluate(()=>__hc.game.players.map(v=>[v.maxHp,v.vows.current,v.vows.spring])))) {
          assert.deepEqual(party,[[100,2,0],[105,1,1],[110,0,2]]);
        }
        console.log('individual Shrine bonuses verified on all three clients');
      }
    };
    await checkDivers();
    for (const picks of await each(p=>p.evaluate(()=>__hc.game.players.map(v=>v.gun)))) assert.deepEqual(picks,arms);
    console.log('starting weapons',arms);
    // Trigger the guest Pearl's team heal on the authoritative simulation.
    // Confirm each client sees the resulting HP, then restore the opening health.
    await a.evaluate(() => {
      const g = __hc.game;
      const pearl = g.players.find(v => v.diver === 'pearl');
      for (const p of g.players) p.hp = 80;
      g.asPlayer(pearl, () => g.eelGift(3));
    });
    await each(p => wait(p, () => __hc.game.players.every(v => v.hp === 83)));
    await a.evaluate(() => { for (const v of __hc.game.players) v.hp = v.maxHp; });
    console.log('Pearl healed all three divers on every client');
    console.log('play', await each((p) => p.evaluate(() => [__hc.game.seed, __hc.game.player.slot, __hc.game.players.length])));
    // Put the crew in the same open room for a controlled combat fixture.
    await a.evaluate(() => {
      const g = __hc.game;
      __hc.god();
      const room = g.plan.rooms.find((r) => r.kind === 'combat' && r.waves.length);
      const cells = room.cells.map((q) => [((q % g.plan.w) + 0.5) * 3, (Math.floor(q / g.plan.w) + 0.5) * 3]);
      const [x, z] = cells.find(
        ([x, z]) =>
          g.level.free(x, z, 1.35) &&
          room.doors.every((i) => Math.hypot(x - (g.plan.doors[i].cx + 0.5) * 3, z - (g.plan.doors[i].cz + 0.5) * 3) > 3),
      );
      __hc.tp(x, z);
      for (const p of g.players) p.ghostT = 120;
      window.combat = room.id;
    });
    await each((p) => wait(p, () => window.__hc.game.plan.rooms.some((r) => r.state === 'locked')));
    const room = await a.evaluate(() => window.combat);
    await each((p) => wait(p, (id) => __hc.game.players.every((v) => __hc.game.level.regionAt(v.x, v.z) === id), room));
    console.log('lockdown regrouped');
    const net = () =>
      a.evaluate(async () =>
        Promise.all(
          Object.values(__hc.session.room.getPeers?.() ?? {}).map(async ({ connection }) => {
            const stats = await connection.getStats();
            return [...stats.values()]
              .filter((s) => s.type === 'data-channel')
              .reduce((o, s) => ({ tx: o.tx + s.bytesSent, rx: o.rx + s.bytesReceived, t: s.timestamp }), { tx: 0, rx: 0 });
          }),
        ),
      );
    const start = await net();
    const positions = () => each((p) => p.evaluate(() => __hc.game.players.map((v) => [v.x, v.z])));
    const before = await positions();
    await each((p, i) =>
      p.evaluate((i) => {
        __hc.dbg.input = { mx: [1, -1, 0][i], my: [0, 0, 1][i], fire: true, aim: { kind: 'dir', x: 1, y: 0 } };
      }, i),
    );
    await each((p) =>
      wait(p, (start) => __hc.game.players.every((v, i) => Math.hypot(v.x - start[i][0], v.z - start[i][1]) > 0.22), before[0]),
    );
    await each((p) =>
      p.evaluate(() => {
        __hc.dbg.input = { fire: true, aim: { kind: 'dir', x: 1, y: 0 } };
      }),
    );
    console.log('movement on all pages');
    // Exercise a sustained firefight with all three heroes inside the camera frame.
    await a.evaluate(() => {
      const g = __hc.game,
        r = g.plan.rooms[window.combat];
      const cells = r.cells.map((q) => [((q % g.plan.w) + 0.5) * 3, (Math.floor(q / g.plan.w) + 0.5) * 3]);
      const [x, z] = cells
        .sort(([x, z], [a, b]) => Math.hypot(x - r.cx, z - r.cz) - Math.hypot(a - r.cx, b - r.cz))
        .find(([x, z]) => [-2.6, 0, 2.6].every((dx) => g.level.free(x + dx, z, 0.6)));
      for (const p of g.players) {
        p.x = x + (p.slot - 1) * 2.6;
        p.z = z;
        p.vx = p.vz = 0;
      }
    });
    await sleep(4200);
    await shot(b, 'dive');
    await shot(c, 'touch');
    await sleep(2000);
    await a.evaluate(() => {
      const g = __hc.game;
      const f = g.foes.find((f) => f.room === window.combat && f.alive);
      if (!f) throw Error('No combat target');
      const p = g.players[1];
      p.mag.hornet = 12;
      p.fireCd = 0;
      p.gunState = 'ready';
      f.x = p.x + 0.75;
      f.z = p.z;
      f.hp = 1;
      f.state = 'hit';
      f.stunT = 10;
      window.targetId = g.foes.indexOf(f);
    });
    const foeId = await a.evaluate(() => window.targetId);
    await each((p) => wait(p, (i) => !__hc.game.foes[i].alive && __hc.game.stats.kills > 0, foeId));
    await each((p) =>
      p.evaluate(() => {
        __hc.dbg.input = null;
      }),
    );
    console.log('enemy down', await each((p) => p.evaluate(() => [__hc.game.score, __hc.game.stats.kills])));
    const end = await net();
    if (end.length) console.log(
      'RTC data channel bytes/second per client',
      end.map((n, i) => ({
        tx: ((n.tx - start[i].tx) * 1000) / (n.t - start[i].t),
        rx: ((n.rx - start[i].rx) * 1000) / (n.t - start[i].t),
        duration: (n.t - start[i].t) / 1000,
      })),
    );
    await a.evaluate(() => {
      const g = __hc.game,
        p = g.players[1];
      p.x = g.local.x + 1.2;
      p.z = g.local.z;
      p.ghostT = 0;
      g.hurtPlayer(1000, p.x, p.z, p);
    });
    await each((p) => wait(p, () => !__hc.game.players[1].alive && __hc.game.players[1].reviveT > 0));
    await sleep(650);
    await shot(b, 'revive');
    await each((p) => wait(p, () => __hc.game.players[1].alive && __hc.game.players[1].hp === Math.ceil(.3 * __hc.game.players[1].maxHp)));
    console.log('revived on all pages');
    await a.evaluate(() => {
      const g = __hc.game;
      const r = g.plan.rooms[window.combat];
      for (const f of g.foes) if (f.room === r.id) f.state = 'dead';
      g.clearRoom(r);
    });
    await each((p) => p.waitForSelector('#implant.relic.on'));
    const relics = await each((p, i) => p.locator('#implant .card').nth(i).getAttribute('data-act'));
    await shot(c, 'relic');
    await shot(a, 'offering');
    await each((p,i) => p.keyboard.press(String(i+1)));
    await each((p) => wait(p, (ids) => __hc.state === 'play' && __hc.game.depth === 1 &&
      __hc.game.players.every((v,i) => v.imp(ids[i]) === 1), relics.map(s => s.slice(8))));
    console.log('relics synchronized on B1', relics);
    await a.evaluate(() => {
      const g = __hc.game,
        d = g.exitDoor,
        n = g.exitN;
      for (const r of g.plan.rooms) r.state = 'clear';
      for (const f of g.foes) {
        f.state = 'dead';
        f.deadT = 5;
      }
      d.locked = false;
      d.open = 1;
      g.liftOnline = true;
      for (const p of g.players) {
        p.x = (d.cx + 0.5) * 3 - n.x * (p.slot === 2 ? -2 : 1) + n.z * (p.slot === 0 ? -0.75 : 0.75);
        p.z = (d.cz + 0.5) * 3 - n.z * (p.slot === 2 ? -2 : 1) + n.x * (p.slot === 0 ? -0.75 : 0.75);
        p.vx = p.vz = 0;
      }
    });
    await each((p) => wait(p, () => __hc.game.aboard === 2 && __hc.game.mode === 'play'));
    await sleep(1650);
    await shot(a, 'lift');
    console.log('lift waited');
    await a.evaluate(() => {
      const g = __hc.game;
      g.players[2].x = g.local.x;
      g.players[2].z = g.local.z;
    });
    await each((p) => wait(p, () => __hc.game.mode === 'lift'));
    console.log('all aboard');
    await each((p) => p.waitForSelector('#implant.on'));
    const ids = await each((p, i) => p.locator('#implant .card').nth(i).getAttribute('data-act'));
    await a.keyboard.press('1');
    await b.keyboard.press('2');
    await sleep(400);
    assert.equal(await a.evaluate(() => __hc.state), 'implant');
    const box = await c.locator('#implant .card').nth(2).boundingBox();
    await c.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await each((p) =>
      wait(
        p,
        (ids) => __hc.state === 'play' && __hc.game.depth === 2 && __hc.game.players.every((v, i) => v.imp(ids[i]) > 0),
        ids.map((s) => s.slice(8)),
      ),
    );
    console.log('individual implants', ids);
    assert.deepEqual(ids.map(s=>s.slice(8)),['aegis','vortex','bird']);
    await a.keyboard.press('c');
    await b.keyboard.press('c');
    await c.locator('.tpact').tap();
    await each(p=>wait(p,()=>__hc.game.players.every(v=>v.pactCd>0)));
    await each(p=>wait(p,()=>__hc.game.casts.some(v=>v.kind==='bird' && v.owner.slot===2)));
    console.log('keyboard and touch pacts replicated');
    await a.keyboard.press('Escape');
    const clock = await a.evaluate(() => __hc.game.time);
    await wait(a, (time) => __hc.game.time > time + 0.25, clock);
    await a.click('[data-act=resume]');
    await a.evaluate(() => {
      __hc.god(false);
      const g = __hc.game;
      for (const p of g.players) {
        p.ghostT = 0;
        g.hurtPlayer(1000, p.x, p.z, p);
      }
    });
    await each((p) => p.waitForSelector('#dead.on', { timeout: 20000 }));
    await a.click('#dead [data-act=retry]');
    await each((p) =>
      wait(
        p,
        (ids) => __hc.state === 'play' && __hc.game.depth === 2 && __hc.game.players.every((v, i) => v.alive && v.imp(ids[i]) > 0),
        ids.map((s) => s.slice(8)),
      ),
    );
    await checkDivers();
    console.log('pause, team wipe, diver picks and floor retry verified');
    await c.close();
    await wait(a, () => __hc.game.players.length === 2);
    await wait(b, () => __hc.game.players.length === 2);
    await a.keyboard.press('Escape');
    await a.click('[data-act=quit]');
    await wait(b, () => __hc.state === 'title' && document.querySelector('#title .hint').textContent === 'Host left');
    console.log('client departure and host loss verified');
    await b.goto(base + '?debug&play&seed=71223');
    await wait(b, () => window.__hc?.state === 'play' && __hc.game.time > 0.8);
    assert.equal(await b.evaluate(() => __hc.game.players.length), 1);
    console.log('solo debug play verified, errors', errors);
    assert.deepEqual(errors, []);
  } catch (err) {
    for (const p of pages)
      console.log(
        await p
          .evaluate(() => [
            window.__hc?.state,
            window.__hc?.game?.players.map((p) => [p.slot, p.x, p.z, p.hp, p.reviveT]),
            window.__hc?.game?.mode,
            window.__hc?.game?.aboard,
            window.__hc?.game?.time,
            document.querySelector('.screen.on')?.innerText.slice(0, 300),
          ])
          .catch(() => null),
      );
    throw err;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
