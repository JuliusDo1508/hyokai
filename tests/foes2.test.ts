import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

// The five foes2 kinds: their pure rules, and their counter-play in a headless game.
test('foes2: kani, mimic, moray, tako, siren', async (t) => {
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const F2 = await vite.ssrLoadModule('/src/game/foes2.ts');
    const { Game } = await vite.ssrLoadModule('/src/game/game.ts');
    const { TopDown } = await vite.ssrLoadModule('/src/game/topdown.ts');
    const { encodeFrame, readFrame } = await vite.ssrLoadModule('/src/net/frame.ts');
    const { generateFloor } = await vite.ssrLoadModule('/src/gen/dungeon.ts');
    const { GRAB_LOCK, GRAB_MAX } = await vite.ssrLoadModule('/src/game/player.ts');

    /** a floor emptied of foes, with the player standing in its biggest room */
    const arena = (depth = 5, seed = 71223) => {
      const g = new Game({ anims: {} }, seed);
      g.td = new TopDown({});
      g.setupFloor(depth);
      g.foes.length = 0;
      const room = g.plan.rooms.filter((r) => r.kind !== 'corridor' && r.kind !== 'start').sort((a, b) => b.w * b.h - a.w * a.h)[0];
      room.waves = [];
      room.state = 'clear';
      const p = g.player;
      p.x = room.cx;
      p.z = room.cz;
      p.hp = p.maxHp = 1e4;
      g.mode = 'play';
      return { g, room, p };
    };
    const put = (g, kind, x, z, room) => {
      const f = g.spawnFoe(kind, x, z, room.id);
      f.state = 'chase';
      f.awake = true;
      f.t = 0;
      return f;
    };
    const run = (g, s, each = () => {}) => {
      for (let i = 0; i < s * 60; i++) {
        g.update(1 / 60, { mx: 0, my: 0, dyaw: 0, dpitch: 0, fire: false, dash: false, reload: false, weapon: null, cycle: 0, assist: 0, autoFire: false });
        if (each(i) === true) break;
      }
    };

    await t.test('kani armour: 40% from the front, 130% from behind, 100% from the side', () => {
      // facing +x; a shot travelling -x comes from in front of it
      assert.equal(F2.kaniArmour(0, -1, 0), 0.4);
      assert.equal(F2.kaniArmour(0, 1, 0), 1.3);
      assert.equal(F2.kaniArmour(0, 0, 1), 1);
      assert.equal(F2.kaniArmour(0, -0.6, 0.8), 0.4); // 53° off straight on: still the front 120°
      assert.equal(F2.kaniArmour(0, 0, 0), 1);
    });

    await t.test('cone, segment and ring maths', () => {
      const half = F2.KANI.half;
      assert.ok(F2.inCone(0, 0, 0, 2.5, 0, 3, half));
      assert.ok(F2.inCone(0, 0, 0, 1.5, 1.5, 3, half)); // 45°
      assert.ok(!F2.inCone(0, 0, 0, 1, 2, 3, half)); // 63°
      assert.ok(!F2.inCone(0, 0, 0, 3.5, 0, 3, half));
      assert.equal(F2.segDist(0, 1, -1, 0, 1, 0), 1);
      assert.equal(F2.segDist(3, 0, -1, 0, 1, 0), 2);
      assert.ok(F2.ringSweeps(1.8, 2.2, 2));
      assert.ok(!F2.ringSweeps(0.5, 0.9, 2));
      assert.equal(F2.slamRadius(0), 0);
      assert.equal(F2.slamRadius(F2.KANI.slamWind + F2.KANI.slamGrow), F2.KANI.slamR);
    });

    await t.test('tako grab rules: no grab while rolling, held, or within 3 s of a release', () => {
      const free = { alive: true, ghostT: 0, grabT: 0, grabCd: 0 };
      assert.ok(F2.canGrab(free));
      assert.ok(!F2.canGrab({ ...free, ghostT: 0.2 }));
      assert.ok(!F2.canGrab({ ...free, grabT: 0.3 }));
      assert.ok(!F2.canGrab({ ...free, grabCd: 2.9 }));
      assert.equal(F2.grabEnds(GRAB_MAX, 0, 100), 'time');
      assert.equal(F2.grabEnds(0.6, 30, 100), 'rescue');
      assert.equal(F2.grabEnds(0.6, 29, 100), null);
      assert.ok(GRAB_LOCK === 0.5 && GRAB_MAX === 1.5);
    });

    await t.test('kani cleave hits a diver standing in the cone, and a roll dodges it', () => {
      for (const roll of [false, true]) {
        const { g, room, p } = arena(2);
        const f = put(g, 'kani', p.x - 2, p.z, room);
        f.face = 0;
        f.cd = 0;
        let hp = p.hp;
        let rolled = false;
        for (let i = 0; i < 120; i++) {
          const dash = roll && !rolled && f.state === 'attack' && f.t > F2.KANI.wind - 0.2;
          if (dash) rolled = true;
          g.update(1 / 60, { mx: 0, my: dash ? 1 : 0, dyaw: 0, dpitch: 0, fire: false, dash, reload: false, weapon: null, cycle: 0, assist: 0, autoFire: false });
          if (f.state === 'attack' && f.fired) break;
        }
        assert.equal(f.pattern, 'cleave');
        assert.equal(hp - p.hp > 0, !roll, roll ? 'roll dodges' : 'standing is hit');
      }
    });

    await t.test('every third kani attack is a slam ring; outrunning it past 4 m is safe', () => {
      const { g, room, p } = arena(2);
      const f = put(g, 'kani', p.x - 2, p.z, room);
      f.phase = 2;
      f.cd = 0;
      run(g, 2, () => f.state === 'attack');
      assert.equal(f.pattern, 'slam');
      p.x = f.x + 4.8;
      const hp = p.hp;
      run(g, 1.6);
      assert.equal(p.hp, hp);
      // standing at 3 m, the ring catches you
      f.setState('chase');
      f.phase = 2;
      f.cd = 0;
      p.x = f.x + 2.3;
      p.z = f.z;
      const hp2 = p.hp;
      run(g, 2, () => f.state === 'attack');
      assert.equal(f.pattern, 'slam');
      run(g, 1.8);
      assert.ok(p.hp < hp2);
    });

    await t.test('kani takes more from behind than from the front', () => {
      const { g, room, p } = arena(2);
      const f = put(g, 'kani', p.x + 3, p.z, room);
      f.face = Math.PI; // facing the diver at -x
      const h0 = f.hp;
      f.damage(g, 20, 1, 0); // travelling +x: from the diver, in front of it
      const front = h0 - f.hp;
      const h1 = f.hp;
      f.damage(g, 20, -1, 0); // from behind
      const back = h1 - f.hp;
      assert.equal(Math.round(front), 8);
      assert.equal(Math.round(back), 26);
    });
    await t.test('mimics replace terracotta urns in fighting rooms only, from B1', () => {
      let seen = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const plan = generateFloor(seed * 131, 1);
        for (const r of plan.rooms) {
          const n = (r.mimics ?? []).length;
          seen += n;
          assert.ok(n <= 2);
          if (n) assert.ok(r.waves.length && !['start', 'loot', 'boss', 'corridor'].includes(r.kind), r.kind);
          for (const m of r.mimics ?? []) assert.ok(!plan.props.some((p) => p.key === 'amphora' && Math.hypot(p.x - m.x, p.z - m.z) < 0.01));
        }
      }
      assert.ok(seen > 3, `only ${seen} mimics on 12 B1 floors`);
    });

    await t.test('a dormant mimic does not hold a lockdown, ignores it, and wakes at 3.5 m or when shot', () => {
      const { g, room, p } = arena(1);
      const m = put(g, 'mimic', p.x + 5, p.z, room);
      Object.assign(m, { state: 'idle', awake: false, dormant: true });
      assert.equal(g.roomAlive(room.id), 0);
      m.wake(g); // what a lockdown does
      assert.ok(m.dormant && !m.awake);
      run(g, 0.5);
      assert.ok(m.dormant, 'still asleep at 5 m');
      assert.equal(g.findTarget && p.target, null);
      p.x = m.x - 3.2;
      run(g, 0.1);
      assert.ok(!m.dormant && m.awake);
      assert.equal(m.pattern, 'bite');
      assert.equal(g.roomAlive(room.id), 1);
      const m2 = put(g, 'mimic', p.x - 6, p.z, room);
      Object.assign(m2, { state: 'idle', awake: false, dormant: true });
      m2.damage(g, 5, 1, 0);
      assert.ok(!m2.dormant && m2.awake);
    });
    await t.test('a moray pair fences the floor between them; a roll crosses it; one kill drops it', () => {
      const { g, room, p } = arena(3);
      const a = put(g, 'moray', p.x - 2.7, p.z - 2, room);
      const b = put(g, 'moray', p.x + 2.7, p.z - 2, room);
      const { pairMorays } = F2;
      pairMorays(g.foes, room.id);
      assert.equal(a.mate, b);
      // freeze them in place to test the fence itself
      for (const f of [a, b]) f.cd = 99;
      const hold = () => { a.x = p.x - 2.7; b.x = p.x + 2.7; a.z = b.z = p.z - 2; };
      p.z = a.z + 1.5;
      hold();
      run(g, 0.1, hold);
      assert.equal(a.phase, 1);
      assert.equal(p.slowT, 0);
      // walk up into it
      const hp = p.hp;
      p.z = a.z + 0.2;
      run(g, 0.1, () => { hold(); });
      assert.ok(p.hp < hp && p.slowT > 0, 'touching the fence hurts and slows');
      // rolling through: i-frames
      p.slowT = 0;
      p.zapT = 0;
      p.z = a.z;
      p.ghostT = 0.3;
      const hp2 = p.hp;
      a.update(g, 1 / 60);
      assert.equal(p.hp, hp2);
      p.ghostT = 0;
      a.damage(g, 1e4, 0, 1);
      assert.equal(b.phase, 2, 'the survivor enrages');
      p.zapT = 0;
      const hp3 = p.hp;
      run(g, 0.2, hold);
      assert.equal(p.hp, hp3, 'no fence after one dies');
    });

    await t.test('co-op extra morays come in pairs', () => {
      const plan = generateFloor(71223, 5);
      const seats = [{ slot: 0, name: 'A' }, { slot: 1, name: 'B' }, { slot: 2, name: 'C' }];
      const g = new Game({ anims: {} }, 71223, seats);
      g.setupFloor(5);
      const n = g.foes.filter((f) => f.kind === 'moray');
      assert.equal(n.length % 2, 0);
      for (const f of n) assert.ok(f.mate && f.mate.mate === f);
      void plan;
    });
  } finally {
    await vite.close();
  }
});
