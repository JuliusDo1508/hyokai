import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('Talos guards B6 with telegraphed forge attacks', async (t) => {
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { Game } = await vite.ssrLoadModule('/src/game/game.ts');
    const { TopDown } = await vite.ssrLoadModule('/src/game/topdown.ts');
    const { Cast } = await vite.ssrLoadModule('/src/render/cast.ts');
    const { poseSea } = await vite.ssrLoadModule('/src/render/seaCast.ts');
    const { encodeFrame, readFrame } = await vite.ssrLoadModule('/src/net/frame.ts');
    const fresh = (depth, seed = 71223) => {
      const g = new Game({ anims: {} }, seed);
      g.td = new TopDown({});
      g.setupFloor(depth);
      return g;
    };
    const facing = (g) => {
      const boss = g.boss;
      g.player.x = boss.x;
      g.player.z = boss.z + 5;
      if (!g.level.free(g.player.x, g.player.z, 0.5)) g.player.z = boss.z - 5;
      boss.wake(g, true);
      boss.cd = 0;
      return boss;
    };

    await t.test('only the B6 matriarch is Talos; Poseidon and the B9 boss are unchanged', () => {
      for (const d of [3, 6, 9]) {
        const boss = fresh(d).boss;
        assert.equal(boss.kind, 'matriarch');
        assert.equal(boss.talos, d === 6);
        assert.equal(boss.poseidon, d === 3);
      }
    });

    await t.test('Hammerfall locks its mark before the fists land on it', () => {
      const g = fresh(6);
      const boss = facing(g);
      const warns = [],
        bursts = [];
      g.warn = (x, z, r, life, kind) => warns.push({ x, z, r, life, kind });
      g.burst = (x, z) => bursts.push([x, z]);
      boss.update(g, 0.05);
      assert.equal(boss.pattern, 'hammer');
      assert.equal(boss.y, 0);
      boss.update(g, 0.3);
      assert.equal(warns.length, 1);
      assert.equal(warns[0].kind, 'fire');
      assert.equal(bursts.length, 0);
      const mark = [warns[0].x, warns[0].z];
      g.player.x += 3;
      for (let i = 0; i < 12; i++) boss.update(g, 0.1);
      assert.deepEqual(bursts, [mark]);
    });

    for (const frac of [1, 0.5, 0.2])
    await t.test(`the forge cycle runs every attack without leaving the arena at ${frac * 100}% health`, () => {
      const g = fresh(6);
      const boss = facing(g);
      boss.hp = boss.maxHp * frac;
      g.player.hp = g.player.maxHp = 1e9;
      const seen = new Set();
      const timers = [];
      const home = [boss.x, boss.z];
      let charged = 0;
      g.later = (delay, fn) => timers.push({ at: g.time + delay, fn });
      for (let i = 0; i < 900; i++) {
        g.time += 0.05;
        boss.update(g, 0.05);
        for (let k = timers.length - 1; k >= 0; k--) if (timers[k].at <= g.time) timers.splice(k, 1)[0].fn();
        if (boss.state === 'attack') seen.add(boss.pattern);
        assert.ok(Number.isFinite(boss.x) && Number.isFinite(boss.z) && Number.isFinite(boss.y));
        assert.ok(g.level.free(boss.x, boss.z, 0.2));
        charged = Math.max(charged, Math.hypot(boss.x - home[0], boss.z - home[1]));
      }
      assert.equal(boss.phase, frac > 0.67 ? 0 : frac > 0.34 ? 1 : 2);
      assert.ok(charged > 3, `charge moved ${charged}`);
      for (const p of ['hammer', 'furnace', 'rush', 'slag', 'forge', 'quake']) assert.ok(seen.has(p), p);
      assert.ok(g.warns.length <= 90);
    });

    await t.test('the procedural model poses every attack with finite bones', () => {
      const cast = new Cast({});
      assert.ok(cast.has('talos'));
      assert.ok(cast.height('talos') > 4);
      const a = cast.take('talos');
      for (const n of ['torso', 'head', 'heart', 'door-1', 'door1', 'arm-1', 'fore1', 'fist-1', 'fist1', 'leg-1', 'leg1'])
        assert.ok(a.bone[n], n);
      const boss = fresh(6).boss;
      const cases = [['chase', ''], ['hit', ''], ...['hammer', 'furnace', 'slag', 'rush', 'forge', 'quake'].map((p) => ['attack', p])];
      for (const [state, pattern] of cases)
        for (const ft of [0, 0.4, 0.9, 1.3, 1.8, 2.4]) {
          boss.state = state;
          boss.pattern = pattern;
          boss.t = ft;
          boss.pose = ft > 1 ? 1 : 0;
          a.reset();
          poseSea(a, boss, 3 + ft);
          for (const b of Object.values(a.bone)) assert.ok(b.quaternion.toArray().every(Number.isFinite) && Number.isFinite(b.scale.x));
          assert.ok(Number.isFinite(a.group.position.y));
        }
    });

    await t.test('co-op snapshots carry the Talos pattern and pose', () => {
      const seats = [
        { slot: 0, name: 'HOST' },
        { slot: 1, name: 'GUEST' },
      ];
      const host = new Game({ anims: {} }, 71223, seats);
      const guest = new Game({ anims: {} }, 71223, seats, 1);
      host.setupFloor(6);
      guest.setupFloor(6);
      Object.assign(host.boss, { awake: true, state: 'attack', pattern: 'rush', t: 1.2, pose: 0.8, face: 1.1 });
      readFrame(guest, encodeFrame(host, [0, 0], true, []), (o, x, z) => Object.assign(o, { x, z }));
      assert.ok(guest.boss.talos);
      assert.equal(guest.boss.pattern, 'rush');
      assert.equal(guest.boss.pose, 0.8);
      assert.equal(guest.boss.t, 1.2);
    });
  } finally {
    await vite.close();
  }
});
