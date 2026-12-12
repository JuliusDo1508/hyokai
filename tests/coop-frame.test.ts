import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('host snapshot restores floor combat, loadouts, active hazards and boss on another local slot', async () => {
  // Vite resolves the game modules' TypeScript imports in-process. No port or WebGL context is needed.
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { Game } = await vite.ssrLoadModule('/src/game/game.ts');
    const { encodeFrame, readFrame } = await vite.ssrLoadModule('/src/net/frame.ts');
    const seats = [
      { slot: 0, name: 'HOST' },
      { slot: 1, name: 'GUEST' },
      { slot: 2, name: 'THIRD' },
    ];
    const host = new Game({ anims: {} }, 71223, seats);
    const guest = new Game({ anims: {} }, 71223, seats, 1);
    host.setupFloor(9);
    guest.setupFloor(9);
    assert.equal(host.boss.maxHp, 3800 * 2.4);
    const [hostDiver, guestDiver, other] = host.players;
    for (const diver of host.players) {
      diver.x = diver.slot + 1;
      diver.z = 0;
    }
    other.ghostT = 1;
    host.sweepDamage(0, 0, 0, 10, 5);
    assert.deepEqual(
      host.players.map((p) => p.hp),
      [95, 95, 100],
    );
    guestDiver.alive = false;
    assert.equal(host.nearest(2.1, 0), other);
    guestDiver.alive = true;
    assert.equal(host.nearest(2.1, 0), guestDiver);
    assert.equal(host.local, hostDiver);
    const p = host.players[1];
    p.x = 42.123;
    p.hp = 24;
    p.arcCd = 1.23;
    p.od = 0.7;
    p.mag.hornet = 4;
    p.implants.servo = 2;
    p.implants.riptide = 1;
    p.implants.tempest = 1;
    host.plan.doors[0].open = 0.42;
    host.boss.awake = true;
    host.boss.state = 'attack';
    host.boss.pattern = 'ring';
    host.boss.hp -= 400;
    host.pickups[0].taken = true;
    host.bullet(7, 1, 8, 0, { speed: 9, dmg: 10, color: 1, kind: 'needle' });
    host.warn(4, 7, 1.1, 1.2, 'fire');
    host.score = 360;
    const cues = [{ type: 'chain', n: 3 }];
    const bytes = encodeFrame(host, [0, 12, 10], true, cues);
    const move = (obj, x, z, ack) => {
      obj.x = x;
      obj.z = z;
      if (obj === guest.local) assert.equal(ack, 12);
    };
    assert.deepEqual(readFrame(guest, bytes, move), cues);
    assert.equal(guest.local.imp('riptide'), 1);
    assert.equal(guest.local.imp('tempest'), 1);
    assert.equal(guest.players[0].imp('riptide'), 0);
    assert.equal(guest.local.x, 42.12);
    assert.equal(guest.local.hp, p.hp);
    assert.equal(guest.local.arcCd, p.arcCd);
    assert.equal(guest.local.od, p.od);
    assert.equal(guest.local.mag.hornet, 4);
    assert.equal(guest.local.implants.servo, 2);
    assert.equal(guest.players[0].implants.servo, 0);
    assert.equal(guest.boss.hp, host.boss.hp);
    assert.equal(guest.boss.pattern, 'ring');
    assert.equal(guest.plan.doors[0].open, 0.42);
    assert.ok(guest.pickups[0].taken);
    assert.equal(guest.bullets.list[0].kind, 'needle');
    assert.equal(guest.warns[0].kind, 'fire');
    assert.equal(guest.score, 360);
    host.bullets.clear();
    readFrame(guest, encodeFrame(host, [0, 12, 10], false, []), move);
    assert.equal(guest.bullets.count, 0);
    assert.throws(() => readFrame(guest, bytes.subarray(0, bytes.length - 1), move));
  } finally {
    await vite.close();
  }
});
