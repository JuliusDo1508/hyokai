import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('sunken temple runs', async (t) => {
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { Game } = await vite.ssrLoadModule('/src/game/game.ts');
    const { TopDown } = await vite.ssrLoadModule('/src/game/topdown.ts');
    const { RadarRoute } = await vite.ssrLoadModule('/src/ui/route.ts');
    const { startingGift } = await vite.ssrLoadModule('/src/game/diveLog.ts');
    const fresh = (depth, seed = 71223) => {
      const g = new Game({ anims: {} }, seed);
      g.td = new TopDown({});
      g.setupFloor(depth);
      return g;
    };
    await t.test('both opening routes lead through ice and Poseidon with reachable objectives', () => {
      const radar = new RadarRoute();
      const first = new Set();
      for (const seed of [71223, 12344])
        for (let d = 1; d <= 9; d++) {
          const g = fresh(d, seed);
          const p = g.player;
          if (d === 1) first.add(g.theme.key);
          if (d === 2) assert.equal(g.theme.key, 'servers');
          if (d === 3) assert.equal(g.theme.key, 'hydro');
          assert.equal(!!g.boss?.poseidon, d === 3);
          assert.ok(g.level.free(p.x, p.z, 0.5));
          assert.equal(g.isWater(p.x, p.z), d <= 3);
          assert.equal(g.trials.length, d % 3 === 0 ? 0 : 2);
          for (const room of g.trials) {
            assert.equal(room.doors.length, 1);
            assert.equal(g.roomEv[room.id], room.trial);
            assert.equal(room.waves.length, 2);
            assert.ok(room.waves.every((wave) => wave.length));
            assert.ok(!room.role);
            const target = g.trialTarget(room);
            assert.equal(g.level.regionAt(target.x, target.z), room.id);
            assert.ok(radar.to(g.plan, p, [target], g.breakage).length);
          }
          const targets = g.markers().filter((m) => !m.optional);
          assert.ok(targets.length);
          for (const target of [...targets, g.plan.exit]) {
            const path = radar.to(g.plan, p, [target], g.breakage);
            assert.ok(path.length > 0);
            assert.equal(path, radar.to(g.plan, p, [target], g.breakage));
            assert.equal(g.level.idxAt(path.at(-1).x, path.at(-1).z), g.level.idxAt(target.x, target.z));
          }
        }
      assert.equal(first.size, 2);
    });
    await t.test('the first trial pays once per floor, including downed divers and guest snapshots', async () => {
      const { encodeFrame, readFrame } = await vite.ssrLoadModule('/src/net/frame.ts');
      const seats = [
        { slot: 0, name: 'A' },
        { slot: 1, name: 'B' },
      ];
      const host = new Game({ anims: {} }, 71223, seats);
      const guest = new Game({ anims: {} }, 71223, seats, 1);
      for (const depth of [1, 2, 4]) {
        host.setupFloor(depth);
        guest.setupFloor(depth);
        const [champion, storm] = host.trials;
        const down = host.players[1];
        down.hp = 0;
        down.alive = false;
        const first = depth === 1 ? storm : champion;
        const other = depth === 1 ? champion : storm;
        host.clearRoom(first);
        assert.equal(host.roomEv[other.id], '');
        host.clearRoom(first);
        host.clearRoom(other);
        readFrame(guest, encodeFrame(host, [0, 0], true, []), () => {});
        for (const p of [...host.players, ...guest.players]) {
          assert.equal(p.maxHp, 115);
          assert.equal(p.imp('valor'), [1, 2, 4].indexOf(depth));
          assert.equal(p.imp('vigor'), 1);
        }
        assert.equal(guest.local.hp, 0);
        assert.equal(guest.local.alive, false);
        assert.ok(guest.trials.every((r) => r.state === 'clear'));
      }
    });
    await t.test('rolling builds speed and plants the feet over the same distance at different frame rates', () => {
      for (const hz of [30, 60, 120]) {
        const g = fresh(1);
        const p = g.player;
        const from = p.x;
        const speeds = [];
        do {
          p.move(g.level, { dash: !speeds.length, mx: -1, my: 0, dyaw: 0, dpitch: 0 }, 1 / hz, () => {}, () => false, true);
          speeds.push(Math.abs(p.vx));
          assert.ok(speeds.length < hz);
        } while (p.dashT > 0);
        assert.ok(Math.abs(Math.abs(p.x - from) - 3.6) < 0.12);
        assert.ok(Math.max(...speeds) > speeds[0] * 1.7);
        assert.ok(speeds.at(-1) < 5);
      }
    });
    await t.test('EEL targets and gifts respect cooldown, range, first hit and crew health', () => {
      const roster = ['hero','reef','pearl'].map((diver,slot) => ({diver,slot,name:diver}));
      const g = new Game({anims:{}}, 71223, roster);
      g.td = new TopDown({});
      g.setupFloor(1);
      const [kai,reef,pearl] = g.players;
      const foes = g.foes.filter(f => f.alive && !f.hidden).slice(0, 2);
      g.foes = foes;
      const damage: number[] = [];
      g.level.los = () => true;
      g.isWater = () => false;
      for (const p of g.players) {
        p.x = kai.x;
        p.z = kai.z;
        p.yaw = 0;
        p.hp = 75;
        p.od = 0;
      }
      for (const [i,f] of foes.entries()) {
        f.x = kai.x;
        f.z = kai.z - 3 - 3*i;
        f.damage = (_g,n) => { damage.push(n); return false; };
      }
      kai.grabT = 0.2;
      assert.equal(g.eelTarget(), null);
      kai.grabT = 0;
      foes[0].dormant = true;
      assert.equal(g.eelTarget(), foes[1]);
      foes[0].dormant = false;
      assert.equal(g.eelTarget(), foes[0]);
      g.castArc();
      assert.equal(kai.od, 0.04);
      assert.equal(g.eelTarget(), null);
      assert.deepEqual(damage, [42,31.5]);
      damage.length = 0;
      g.asPlayer(reef, () => {
        assert.ok(g.canBite(foes[0]));
        assert.equal(g.canBite(foes[1]), false);
        g.castArc();
      });
      assert.deepEqual(damage, [63,31.5]);
      reef.x += 9;
      g.asPlayer(pearl, () => g.castArc());
      assert.deepEqual(g.players.map(p => p.hp), [77,75,77]);
      g.asPlayer(pearl, () => g.eelGift(20));
      assert.deepEqual(g.players.map(p => p.hp), [81,75,81]);
      kai.alive = false;
      kai.hp = 0;
      g.asPlayer(pearl, () => g.eelGift(2));
      assert.equal(kai.hp, 0);
      g.level.los = () => false;
      kai.alive = true;
      kai.hp = 75;
      kai.arcCd = 0;
      kai.od = 0;
      assert.equal(g.eelTarget(), null);
      g.castArc();
      assert.equal(kai.od, 0);
    });
    await t.test('ABYSS spends the charge, clears airborne shots and protects the diver', () => {
      const g = fresh(1);
      const p = g.player;
      p.od = 1;
      g.bullet(p.x, 1, p.z, 0, { speed: 1, dmg: 5, color: 2 });
      assert.equal(g.bullets.count, 1);
      g.overdrive();
      assert.equal(p.od, 0);
      assert.equal(g.bullets.count, 0);
      assert.equal(p.ghostT, 1.8);
    });
    await t.test('a perfect roll catches one shot and a late roll passes through', () => {
      const g = fresh(1);
      const p = g.player;
      const roll = () =>
        p.move(
          g.level,
          { dash: true, mx: 1, my: 0, dyaw: 0, dpitch: 0 },
          0.02,
          () => {},
          () => false,
          true,
        );
      const shoot = () => g.bullet(p.x, 1, p.z, 0, { speed: 1, dmg: 5, color: 2 });
      roll();
      const cd = p.dashCd;
      shoot();
      shoot();
      g.updateBullets(0.01);
      assert.equal(p.od, 0.12);
      assert.equal(p.dashCd, cd - 0.25);
      assert.equal(p.hp, 100);
      assert.equal(g.bullets.count, 1);
      g.bullets.clear();
      p.dashCd = p.ghostT = 0;
      roll();
      p.dashT = 0.14;
      shoot();
      g.updateBullets(0.01);
      assert.equal(p.hp, 100);
      assert.equal(p.od, 0.12);
      assert.equal(g.bullets.count, 1);
      p.ghostT = 0;
      g.updateBullets(0.01);
      assert.equal(p.hp, 95);
    });
    await t.test('sonar skirts a rack within a single floor tile and updates after it breaks', () => {
      const g = fresh(2);
      const radar = new RadarRoute();
      const start = { x: 87.7, z: 106.5 };
      const finish = { x: 90.5, z: 106.5 };
      const room = g.level.regionAt(start.x, start.z);
      const rack = g.plan.props.findIndex(p => p.key === 'rack' && p.x === 88.5 && p.z === start.z);
      assert.ok(rack >= 0);
      const route = () => radar.to(g.plan, start, [finish], g.breakage, room);
      const detour = route();
      assert.ok(detour.length > 3);
      assert.ok(!detour.some(p => p.x === 88.5 && p.z === start.z));
      g.breakage.remove(rack);
      assert.equal(route().length, 3);
    });
    await t.test('boarding at the sonar endpoint works and the final guardian has no tenth floor', () => {
      for (const depth of [1, 9]) {
        const g = fresh(depth);
        const d = g.exitDoor;
        d.locked = false;
        d.open = 1;
        g.liftOnline = true;
        g.player.x = g.plan.exit.x;
        g.player.z = g.plan.exit.z;
        g.checkLift();
        assert.equal(g.mode, depth === 9 ? 'play' : 'lift');
        if (depth === 9) assert.deepEqual(g.markers(), []);
      }
    });
    await t.test('aiming across the room never pans a stationary camera', () => {
      const g = fresh(1);
      const a = {},
        b = {};
      g.frameDt = 0.1;
      g.td.camera(g, a);
      g.td.aimX = g.player.x + 15;
      g.td.aimZ = g.player.z + 9;
      g.player.yaw = 1.9;
      g.td.camera(g, b);
      assert.deepEqual(a, b);
    });
    await t.test('relic trigger, distinct choices, paired offerings and armor', () => {
      const g = fresh(1);
      const rooms = g.plan.rooms.filter((r) => r.kind === 'combat');
      g.clearRoom(rooms[0], true);
      assert.equal(g.relicPending, false);
      g.clearRoom(rooms[1]);
      assert.equal(g.relicPending, true);
      g.relicPending = false;
      g.applyImplant('shell');
      g.applyImplant('shell');
      assert.equal(g.player.armor, 12);
      g.clearRoom(rooms[2]);
      assert.equal(g.player.armor, 20);
      assert.equal(g.relicPending, false);
      assert.equal(g.relicChoices()[0].id, 'pearl');
      for (const id of ['ice', 'tempest', 'trident', 'ember']) g.applyImplant(id);
      const choices = g.relicChoices();
      assert.equal(new Set(choices.map((c) => c.id)).size, 3);
      assert.ok(choices.every((c) => !g.player.imp(c.id)));
      g.setupFloor(2);
      g.clearRoom(g.plan.rooms.find((r) => r.kind === 'combat'));
      assert.equal(g.relicPending, true);
      g.setupFloor(3);
      g.clearRoom(g.plan.rooms.find((r) => r.kind === 'combat'));
      assert.equal(g.relicPending, false);
    });
    await t.test('six offerings keep three unclaimed options and pair up before Poseidon', () => {
      const g = fresh(1);
      for (const depth of [1, 2, 4, 5, 7, 8]) {
        g.setupFloor(depth);
        const choices = g.relicChoices();
        assert.equal(choices.length, 3);
        if (depth === 2) assert.ok(g.player.imp(choices[0].pair));
        g.applyImplant(choices[0].id);
      }
      assert.equal(Object.keys(g.player.implants).length, 6);
    });
    await t.test('Undertow pulls nearby foes and charges ABYSS once per flare', () => {
      const g = fresh(1),
        p = g.player;
      g.applyImplant('undertow');
      g.applyImplant('ember');
      for (const f of g.foes.slice(0, 2)) {
        f.x = p.x + 0.7;
        f.z = p.z;
      }
      g.undertow(p, p.x, p.z);
      assert.ok(g.foes[0].kbx < 0 && g.foes[1].stunT > 0);
      assert.equal(p.od, 0.12);
    });
    await t.test('Poseidon locks in three marks before the trident strikes and changes phase', () => {
      const g = fresh(3);
      const boss = g.boss;
      g.player.x = boss.x;
      g.player.z = boss.z + 4;
      const warnings = [],
        strikes = [],
        timers = [];
      g.warn = (x, z, r, dur) => warnings.push([x, z, dur]);
      g.strike = (x, z) => strikes.push([x, z]);
      g.later = (delay, fn) => timers.push({ delay, fn });
      boss.wake(g, true);
      boss.cd = 0;
      boss.update(g, 0.05);
      assert.equal(boss.pattern, 'trident');
      boss.update(g, 0.28);
      assert.equal(warnings.length, 3);
      assert.equal(strikes.length, 0);
      g.player.x += 2;
      for (const timer of timers) {
        assert.equal(timer.delay, 0.95);
        timer.fn();
      }
      assert.deepEqual(
        strikes,
        warnings.map(([x, z]) => [x, z]),
      );
      boss.hp = boss.maxHp * 0.6;
      boss.update(g, 0.05);
      assert.equal(boss.phase, 1);
      assert.equal(boss.state, 'hit');
      g.bullet(boss.x, 1, boss.z, 0, { speed: 5, dmg: 10, color: 3 });
      assert.ok(g.bullets.count > 0);
      g.bossDown(boss);
      assert.equal(g.bullets.count, 0);
    });
    await t.test('future dive bonuses use the deepest floor reached', () => {
      assert.deepEqual(startingGift(1), { armor: 0, od: 0 });
      assert.deepEqual(startingGift(2), { armor: 10, od: 0 });
      assert.deepEqual(startingGift(4), { armor: 10, od: 0.25 });
    });
  } finally {
    await vite.close();
  }
});
