import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

// Foe arts: the six extra moves, their gates and caps, their counters, cancels, and what a co-op guest sees.
test('foe arts: bloom, riptide, pounce, phalanx, labyrinth, cordon', async (t) => {
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const A = await vite.ssrLoadModule('/src/game/foeArts.ts');
    const { Game } = await vite.ssrLoadModule('/src/game/game.ts');
    const { TopDown } = await vite.ssrLoadModule('/src/game/topdown.ts');
    const { encodeFrame, readFrame } = await vite.ssrLoadModule('/src/net/frame.ts');

    const IN = { mx: 0, my: 0, dyaw: 0, dpitch: 0, fire: false, dash: false, reload: false, weapon: null, cycle: 0, assist: 0, autoFire: false };
    /** a floor emptied of foes and hazards' victims, with the player standing in its biggest room */
    const arena = (depth: number, seats?: unknown[], seed = 71223) => {
      const g = seats ? new Game({ anims: {} }, seed, seats) : new Game({ anims: {} }, seed);
      g.td = new TopDown({});
      g.setupFloor(depth);
      g.foes.length = 0;
      const room = g.plan.rooms.filter((r) => r.kind !== 'corridor' && r.kind !== 'start').sort((a, b) => b.w * b.h - a.w * a.h)[0];
      // Test the actual projectiles and player collision in an open court.
      // A procedural column should never decide if a test shot connects.
      for (const prop of g.plan.props) g.level.removeProp(prop);
      for (let z = room.z; z < room.z + room.h; z++) {
        for (let x = room.x; x < room.x + room.w; x++) {
          const q = z * g.plan.w + x;
          g.plan.cell[q] = 1;
          g.plan.blockH[q] = 0;
        }
      }
      room.cx = (room.x + room.w / 2) * 3;
      room.cz = (room.z + room.h / 2) * 3;
      room.waves = [];
      room.state = 'clear';
      for (const p of g.players) {
        p.x = room.cx;
        p.z = room.cz;
        p.hp = p.maxHp = 1e4;
        p.armor = 0;
      }
      g.mode = 'play';
      return { g, room, p: g.player };
    };
    const put = (g, kind, x, z, room) => {
      const f = g.spawnFoe(kind, x, z, room.id);
      f.state = 'chase';
      f.awake = true;
      f.t = 0;
      f.cd = 99;
      return f;
    };
    /** a foe d metres from the diver with a clear walk between them */
    const near = (g, room, p, kind, d = 6, r = 0.6, wide = 0) => {
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        const x = p.x + Math.cos(a) * d;
        const z = p.z + Math.sin(a) * d;
        if (!g.level.free(x, z, r)) continue;
        if (wide && [-1, 1].some((s) => !g.level.free(x - Math.sin(a) * wide * s, z + Math.cos(a) * wide * s, 0.3))) continue;
        let ok = true;
        for (let s = 0; s < d + 3; s += 0.25) if (!g.level.free(p.x + Math.cos(a) * (d - s), p.z + Math.sin(a) * (d - s), r)) ok = false;
        if (ok && g.level.los(x, 1.2, z, p.x, 1.2, p.z)) return put(g, kind, x, z, room);
      }
      throw new Error('no clear spot for ' + kind);
    };
    /** put a foe into its art now (forced: skips the floor, gap and cap checks, not the geometry) */
    const go = (g, f, id) => {
      f.setState('attack');
      f.cd = 99;
      const ok = A.startArt(f, g, Math.hypot(g.player.x - f.x, g.player.z - f.z), id);
      assert.ok(ok, id + ' did not start');
      return f;
    };
    /** step the game; foes that finish their move get a long cooldown so only the art is measured */
    const run = (g, s, each = (_i: number) => {}) => {
      for (let i = 0; i < s * 60; i++) {
        g.update(1 / 60, IN);
        for (const f of g.foes) if (f.state !== 'attack') f.cd = 99;
        if (each(i) === true) break;
      }
    };
    const hurt = (g) => g.stats.damage;
    /** move the diver `d` metres from (x0, z0) onto open floor, trying directions around `a` */
    const stepOff = (g, p, x0, z0, a, d) => {
      for (let i = 0; i < 16; i++) {
        const b = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8);
        const x = x0 + Math.cos(b) * d;
        const z = z0 + Math.sin(b) * d;
        if (!g.level.free(x, z, 0.5)) continue;
        p.x = x;
        p.z = z;
        return;
      }
      throw new Error('nowhere to step');
    };

    await t.test('floors: B1 bloom, B2 riptide, B3 pounce, B4 phalanx, B5 labyrinth, B6 cordon; elites from B4', () => {
      const first = { bloom: 1, riptide: 2, pounce: 3, phalanx: 4, labyrinth: 5, cordon: 6 };
      for (const [id, d] of Object.entries(first)) {
        assert.ok(A.artUnlocked(id, d, false), id + ' on B' + d);
        if (d > 1) assert.ok(!A.artUnlocked(id, d - 1, false), id + ' before B' + d);
        assert.ok(A.artUnlocked(id, 4, true), id + ' elite B4');
      }
      assert.ok(!A.artUnlocked('cordon', 3, true));
    });

    await t.test('geometry: wall gap off to the side, cordon open slot, labyrinth holes overlap', () => {
      // the wall's gap is never on the diver's line, but always within reach
      for (const lat of [1.6, 2.4, -1.6, -2.4]) {
        const [a, b] = A.wallGap(A.PHALANX.n, A.PHALANX.width, lat);
        assert.equal(b, a + 1);
        const o = (i) => -A.PHALANX.width / 2 + (A.PHALANX.width * i) / (A.PHALANX.n - 1);
        assert.ok(Math.abs((o(a) + o(b)) / 2 - lat) < 0.5);
        assert.ok(Math.min(Math.abs(o(a)), Math.abs(o(b))) > 0.4, 'gap must not sit on the diver');
      }
      const pts = A.cordonPoints(0, 0, 2);
      assert.equal(pts.length, A.CORDON.slots - 1);
      for (const [x, z] of pts) assert.ok(Math.abs(Math.hypot(x, z) - A.CORDON.r) < 1e-9);
      // standing still in the middle, the ring shells miss; between two neighbours there is no way through
      assert.ok(A.CORDON.r - A.CORDON.landR > 1);
      const step = 2 * A.CORDON.r * Math.sin(Math.PI / A.CORDON.slots);
      assert.ok(step < 2 * A.CORDON.landR, 'closed slots overlap');
      assert.ok(2 * step - 2 * A.CORDON.landR > 1.5, 'the open slot is a real way out');
      // ring k's hole and ring k+1's hole overlap by most of their width
      const hole = A.labyrinthHole();
      assert.ok(2 * hole - A.LABYRINTH.turn > 0.9);
      assert.ok(A.inLabyrinthGap(0.1, 0) && !A.inLabyrinthGap(hole, 0));
      assert.equal(A.labyrinthGap(2, 1, -1), 1 - 2 * A.LABYRINTH.turn);
      assert.equal(A.laneDist(0, 1, -1, 0, 1, 0), 1);
    });

    await t.test('medusa sting bloom (B1): pod lands on your spot; step off and it misses', () => {
      for (const dodge of [false, true]) {
        const { g, room, p } = arena(1);
        const f = go(g, near(g, room, p, 'medusa', 6), 'bloom');
        const x0 = p.x;
        const z0 = p.z;
        let pods = [];
        let landed = false;
        run(g, 4, () => {
          if (!pods.length && f.fired === 1) {
            pods = g.bullets.list.filter((b) => b.lob > 0);
            if (dodge) stepOff(g, p, x0, z0, Math.atan2(p.z - f.z, p.x - f.x) + Math.PI / 2, 2.6);
          }
          if (pods.length && !g.bullets.list.some((b) => b.lob > 0)) landed = true;
          return landed;
        });
        assert.equal(pods.length, 1, 'one pod on B1');
        assert.ok(Math.hypot(pods[0].tx - x0, pods[0].tz - z0) < 0.05, 'aimed at the spot you stood on');
        assert.ok(landed);
        if (dodge) assert.equal(hurt(g), 0, 'stepped off the ring');
        else assert.ok(hurt(g) >= 5, 'stood on the ring');
      }
    });

    await t.test('medusa still casts its normal ring, and blooms only now and then', () => {
      const { g, room, p } = arena(1);
      const f = near(g, room, p, 'medusa', 6);
      f.cd = 0.5;
      let rings = 0;
      let blooms = 0;
      let was = '';
      for (let i = 0; i < 40 * 60; i++) {
        g.update(1 / 60, IN);
        const now = f.state === 'attack' ? A.artOf(f) || 'ring' : '';
        if (now !== was && now === 'ring') rings++;
        if (now !== was && now === 'bloom') blooms++;
        was = now;
      }
      assert.ok(rings >= 3, 'normal attacks remain: ' + rings);
      assert.ok(blooms >= 1 && blooms < rings, `blooms ${blooms}, rings ${rings}`);
    });

    await t.test('manta riptide pass (B2): the lane is marked first; stay in it and you are hit once, step out and you are not', () => {
      for (const dodge of [false, true]) {
        const { g, room, p } = arena(2);
        const f = go(g, near(g, room, p, 'manta', 6), 'riptide');
        const marks = g.warns.length;
        assert.ok(marks >= 3, 'lane of strike circles: ' + marks);
        for (const w of g.warns) assert.ok(A.laneDist(w.x, w.z, f.x, f.z, f.tx, f.tz) < 0.01);
        assert.ok(g.warns.some((w) => Math.hypot(w.x - p.x, w.z - p.z) < A.RIPTIDE.step), 'the lane covers the diver');
        const lane = f.beamA;
        let hits = 0;
        const d0 = hurt(g);
        run(g, 3, () => {
          if (dodge && f.t > 0.3 && f.fired === 0 && A.laneDist(p.x, p.z, f.x, f.z, f.tx, f.tz) < 1) stepOff(g, p, p.x, p.z, lane + Math.PI / 2, 2.2);
          if (hurt(g) > d0 + hits * 0.01) hits = Math.round(hurt(g) - d0);
          return f.state !== 'attack';
        });
        if (dodge) assert.equal(hurt(g), 0);
        else assert.ok(Math.abs(hurt(g) - (7 + 2 * 0.6)) < 1e-6, 'one hit only: ' + hurt(g));
      }
    });

    await t.test('skitter harpy pounce (B3): marks the spot, leaps; a second skitter flanks a beat later', () => {
      for (const dodge of [false, true]) {
        const { g, room, p } = arena(3);
        const f = go(g, near(g, room, p, 'skitter', 5.5, 0.5), 'pounce');
        const w = g.warns.find((w) => w.kind === 'fire');
        assert.ok(w && Math.hypot(w.x - p.x, w.z - p.z) < 0.01, 'circle on the diver');
        run(g, 2, () => {
          if (dodge && f.t > 0.25 && f.fired === 0 && Math.hypot(p.x - f.tx, p.z - f.tz) < 1) stepOff(g, p, f.tx, f.tz, Math.atan2(p.z - f.z, p.x - f.x) + Math.PI / 2, 2.2);
          return f.state !== 'attack';
        });
        if (dodge) assert.equal(hurt(g), 0);
        else assert.ok(hurt(g) > 0);
      }
      const { g, room, p } = arena(3);
      const a = go(g, near(g, room, p, 'skitter', 5.5, 0.5), 'pounce');
      const b = near(g, room, p, 'skitter', 6.5, 0.5);
      go(g, b, 'pounce');
      const ia = A.artInfo(a);
      const ib = A.artInfo(b);
      assert.ok(Math.abs(ib.wind - ia.wind - A.POUNCE.partner) < 1e-9, 'partner lands a beat later');
      assert.ok(Math.abs(Math.hypot(b.tx - a.tx, b.tz - a.tz) - A.POUNCE.flank) < 0.05, 'beside the first circle');
      // a third may not: the room cap (and outside the pack, the stagger) hold
      const c = near(g, room, p, 'skitter', 7, 0.5);
      c.setState('attack');
      A.artInfo(c) ?? A.pounceReady(c, g, 7);
      assert.ok(!A.startArt(c, g, 7), 'room cap: no third pounce');
    });

    await t.test('warden phalanx wall (B4): one gap off your line; stand in it and the wall passes', () => {
      for (const dodge of [false, true]) {
        const { g, room, p } = arena(4);
        const f = go(g, near(g, room, p, 'warden', 7, 0.6, 4.6), 'phalanx');
        let wall = [];
        run(g, 5, () => {
          if (!wall.length && f.fired === 1) {
            wall = g.bullets.list.slice();
            if (dodge) {
              const a = Math.atan2(wall[0].vz, wall[0].vx);
              const lat = (b) => -(b.x - p.x) * Math.sin(a) + (b.z - p.z) * Math.cos(a);
              const ls = wall.map(lat).sort((x, y) => x - y);
              let gi = 0;
              for (let i = 1; i < ls.length - 1; i++) if (ls[i + 1] - ls[i] > ls[gi + 1] - ls[gi]) gi = i;
              const mid = (ls[gi] + ls[gi + 1]) / 2;
              p.x += -Math.sin(a) * mid;
              p.z += Math.cos(a) * mid;
            }
          }
          return wall.length > 0 && g.bullets.count === 0;
        });
        assert.equal(wall.length, A.PHALANX.n - 2, 'ten bolts and a gap');
        if (dodge) assert.equal(hurt(g), 0, 'stood in the gap');
        else assert.ok(hurt(g) > 0, 'stood on the line');
      }
      const { g, room, p } = arena(7);
      const f = go(g, near(g, room, p, 'warden', 7), 'phalanx');
      let walls = 0;
      run(g, 1.5, () => { walls = Math.max(walls, f.fired); return f.state !== 'attack'; });
      assert.equal(walls, 2, 'two walls from B7');
    });

    await t.test('spindle labyrinth (B5): stepping into the turn walks through every hole', () => {
      for (const safe of [true, false]) {
        const { g, room, p } = arena(5);
        const f = go(g, near(g, room, p, 'spindle', 5.5), 'labyrinth');
        const info = A.artInfo(f);
        // the second ring's hole is the middle of the three: stand on its bearing (or far outside them)
        const a = safe ? A.labyrinthGap(1, info.ax, info.side) : info.ax + (5.5 * Math.PI * 2) / A.LABYRINTH.n;
        const r = Math.hypot(p.x - f.x, p.z - f.z);
        const tx = f.x + Math.cos(a) * r;
        const tz = f.z + Math.sin(a) * r;
        assert.ok(g.level.free(tx, tz, 0.4), 'test bearing must be on open ground');
        p.x = tx;
        p.z = tz;
        let rings = 0;
        run(g, 6, () => {
          rings = Math.max(rings, f.fired);
          return f.fired >= 3 && g.bullets.count === 0;
        });
        assert.equal(rings, 3, 'three rings on B5');
        if (safe) assert.equal(hurt(g), 0);
        else assert.ok(hurt(g) > 0);
      }
    });

    await t.test('mortar siege cordon (B6): stay in the middle and only the last shell hits; leave by the open slot and none do', () => {
      for (const plan of ['stay', 'leave', 'wall']) {
        const { g, room, p } = arena(6);
        const f = go(g, near(g, room, p, 'mortar', 8), 'cordon');
        const x0 = p.x;
        const z0 = p.z;
        let ring = [];
        let moved = false;
        run(g, 6, (i) => {
          if (!ring.length && f.fired === 1) {
            ring = g.bullets.list.filter((b) => b.lob > 0).map((b) => [b.tx, b.tz]);
            const angs = ring.map(([x, z]) => Math.atan2(z - z0, x - x0)).sort((a, b) => a - b);
            let open = 0;
            let best = -1;
            for (let i = 0; i < angs.length; i++) {
              const span = ((angs[(i + 1) % angs.length] - angs[i]) + Math.PI * 4) % (Math.PI * 2);
              if (span > best) {
                best = span;
                open = angs[i] + span / 2;
              }
            }
            if (plan === 'leave') {
              p.x = x0 + Math.cos(open) * 4.6;
              p.z = z0 + Math.sin(open) * 4.6;
              moved = true;
            }
            if (plan === 'wall') {
              p.x = ring[0][0];
              p.z = ring[0][1];
            }
          }
          return i > 160 && !g.bullets.count;
        });
        assert.equal(ring.length, A.CORDON.slots - 1);
        for (const [x, z] of ring) assert.ok(Math.abs(Math.hypot(x - x0, z - z0) - A.CORDON.r) < 0.05);
        if (plan === 'leave') assert.ok(moved && hurt(g) === 0, 'left by the open slot: ' + hurt(g));
        if (plan === 'stay') assert.ok(hurt(g) >= 8 + 6 * 0.7 - 1e-6, 'the centre shell lands on you');
        if (plan === 'wall') assert.ok(hurt(g) > 0, 'stood under a ring shell');
      }
    });

    await t.test('a stun, a death or a heavy hit in the wind-up cancels the art: nothing is fired, nothing hurts', () => {
      for (const how of ['stun', 'die', 'flinch']) {
        for (const [id, kind, depth] of [['bloom', 'medusa', 1], ['riptide', 'manta', 2], ['cordon', 'mortar', 6], ['phalanx', 'warden', 4]]) {
          const { g, room, p } = arena(depth);
          const f = go(g, near(g, room, p, kind, 6), id);
          run(g, 0.25);
          assert.equal(f.fired, 0);
          if (how === 'stun') f.stun(1);
          if (how === 'die') f.die(g);
          if (how === 'flinch') f.damage(g, f.maxHp * (A.FLINCH + 0.02), 1, 0);
          assert.equal(A.artOf(f), '', `${how} ${id}: art cleared`);
          let fastest = 0;
          let x0 = f.x;
          let z0 = f.z;
          run(g, 3, () => {
            fastest = Math.max(fastest, Math.hypot(f.x - x0, f.z - z0) * 60);
            x0 = f.x;
            z0 = f.z;
          });
          assert.equal(g.bullets.list.filter((b) => b.lob > 0 || b.kind === 'bolt').length, 0, `${how} ${id}: nothing fired`);
          assert.equal(hurt(g), 0, `${how} ${id}: no damage`);
          if (id === 'riptide') assert.ok(fastest < A.RIPTIDE.speed * 0.6, 'no swoop: ' + fastest);
        }
      }
      // a light hit does not break it
      const { g, room, p } = arena(1);
      const f = go(g, near(g, room, p, 'medusa', 6), 'bloom');
      f.damage(g, f.maxHp * 0.05, 1, 0);
      assert.equal(A.artOf(f), 'bloom');
    });

    await t.test('caps: never more than ROOM_CAP arts at once in a room, none started inside the stagger', () => {
      const { g, room, p } = arena(6);
      const foes = [];
      for (const [k, d] of [['medusa', 5], ['medusa', 6.5], ['manta', 6], ['warden', 7], ['spindle', 6], ['mortar', 8], ['manta', 7.5]]) {
        try {
          const f = near(g, room, p, k, d);
          f.cd = Math.random();
          A.artInfo(f);
          foes.push(f);
        } catch {
          /* crowded room */
        }
      }
      assert.ok(foes.length >= 5);
      let most = 0;
      let starts = [];
      const seen = new Set();
      for (let i = 0; i < 40 * 60; i++) {
        g.update(1 / 60, IN);
        p.hp = 1e4;
        let now = 0;
        for (const f of foes) {
          const id = f.state === 'attack' ? A.artOf(f) : '';
          if (id) {
            now++;
            const key = f.homeX + ':' + A.artInfo(f).next;
            if (!seen.has(key)) {
              seen.add(key);
              starts.push(g.time);
            }
          }
        }
        most = Math.max(most, now);
      }
      assert.ok(starts.length >= 4, 'arts happen: ' + starts.length);
      assert.ok(most <= A.ROOM_CAP, 'room cap: ' + most);
      starts = starts.sort((a, b) => a - b);
      for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= A.STAGGER - 1 / 60 - 1e-9, 'stagger');
    });

    await t.test('co-op: a guest gets the riptide lane, the cordon shells with their landing rings, and the swoop', () => {
      const seats = [{ slot: 0, name: 'A' }, { slot: 1, name: 'B' }];
      const { g: host, room, p } = arena(6, seats);
      const guest = new Game({ anims: {} }, 71223, seats, 1);
      guest.setupFloor(6);
      const move = (obj, x, z) => {
        obj.x = x;
        obj.z = z;
      };
      const m = go(host, near(host, room, p, 'manta', 6), 'riptide');
      const c = go(host, near(host, room, p, 'mortar', 8), 'cordon');
      run(host, 0.7);
      readFrame(guest, encodeFrame(host, [0, 0], true, []), move);
      assert.equal(guest.warns.length, host.warns.length);
      assert.ok(guest.warns.length >= 3);
      const lobs = (g) => g.bullets.list.filter((b) => b.lob > 0);
      assert.equal(c.fired, 1);
      // Packet positions are quantized. Rounding both sides as strings can
      // yield different tenths for points either side of a rounding boundary.
      for (const a of lobs(host)) {
        assert.ok(lobs(guest).some(b => Math.hypot(a.tx-b.tx, a.tz-b.tz) < 0.02), 'every landing marker crosses the wire');
      }
      assert.equal(lobs(guest).length, A.CORDON.slots - 1);
      run(host, 0.4);
      readFrame(guest, encodeFrame(host, [0, 0], false, []), move);
      const gm = guest.foes[host.foes.indexOf(m)];
      assert.equal(gm.state, 'attack');
      assert.ok(Math.hypot(gm.x - m.x, gm.z - m.z) < 0.05 && gm.fired === m.fired, 'swoop position and phase');
    });

    await t.test('co-op: a second diver in the lane is hit by the swoop too', () => {
      const seats = [{ slot: 0, name: 'A' }, { slot: 1, name: 'B' }];
      const { g, room, p } = arena(2, seats);
      const q = g.players[1];
      const f = go(g, near(g, room, p, 'manta', 6), 'riptide');
      // the second diver stands in the lane between the manta and the first
      q.x = (f.x + p.x) / 2;
      q.z = (f.z + p.z) / 2;
      const hp = q.hp;
      run(g, 2.5, () => f.state !== 'attack');
      assert.ok(q.hp < hp, 'both divers in the lane are hit');
    });
  } finally {
    await vite.close();
  }
});
