import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('delayed snapshots preserve guest rolls, stops and immediate shot feedback', async () => {
  // Vite resolves the game modules' TypeScript imports in-process. No port or WebGL context is needed.
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { Game, neutralInput } = await vite.ssrLoadModule('/src/game/game.ts');
    const { TopDown } = await vite.ssrLoadModule('/src/game/topdown.ts');
    const { Sync } = await vite.ssrLoadModule('/src/net/sync.ts');
    const seats = [{ slot:0, name:'Kai' }, { slot:1, name:'Reef' }];
    const games = seats.map(({slot}) => {
      const g = new Game({ anims:{} }, 1779, seats, slot);
      g.td = new TopDown({});
      g.setupFloor(1);
      g.events.length = 0;
      // Isolate travel on a flat surface from random scenery and foes.
      g.level.move = (x,z,dx,dz,r,out) => { out.x = x+dx; out.z = z+dz; };
      g.foes.length = 0;
      return g;
    });
    const [host,guest] = games;
    const p = guest.local;
    let tick = 0;
    const queue = [[],[]];
    // Ordered packets with 7-9 ticks each way, or 233-300 ms round trip.
    const rooms = games.map((_,i) => ({
      host:i===0,
      congested:false,
      frame(bytes) {
        queue[1-i].push({ bytes, at:tick+7+((tick*7+i)%3) });
      },
    }));
    const [server,client] = games.map((g,i)=>new Sync(g, rooms[i], assert.fail));
    let starts = 0, reverse = 0, firstFlash = -1, flashes = 0;
    guest.fx.muzzle = () => { if (!flashes++) firstFlash = tick; };
    for (;tick<185;tick++) {
      const x = p.x, rolling = p.dashT>0;
      queue.forEach((packets,i) => {
        while (packets.length && packets[0].at <= tick) rooms[i].onData(packets.shift().bytes,1-i);
      });
      const inp = { ...neutralInput(), aim:{kind:'world',x:6,y:0}, mx:tick>=40 && tick<62 ? 1 : 0, dash:tick===40, fire:tick===131 };
      client.tick(1/60,inp);
      server.tick(1/60,neutralInput());
      for (const g of games) g.events.length=0;
      if (!rolling && p.dashT>0) starts++;
      if (tick>=40 && tick<62) reverse = Math.max(reverse,x-p.x);
    }
    const drift = Math.hypot(p.x-host.players[1].x,p.z-host.players[1].z);
    assert.ok(Number.isFinite(drift));
    assert.equal(starts,1);
    assert.ok(reverse<0.04);
    assert.ok(drift<0.04);
    assert.equal(firstFlash,131);
    assert.equal(flashes,1);
    assert.equal(host.stats.shots,1);

    // A temporary upload stall must preserve taps without sending a backlog.
    const { decodeInput } = await vite.ssrLoadModule('/src/net/protocol.ts');
    for (const room of rooms) room.congested=true;
    queue.forEach(packets => { packets.length=0; });
    for (let i=0; i<12; i++) {
      client.tick(1/60, { ...neutralInput(), dash:i===0, mx:1 });
      server.tick(1/60,neutralInput());
    }
    assert.deepEqual(queue,[[],[]]);
    for (const room of rooms) room.congested=false;
    client.tick(1/60,{ ...neutralInput(), mx:1 });
    server.tick(1/60,neutralInput());
    assert.deepEqual(queue.map(packets=>packets.length),[1,1]);
    assert.equal(decodeInput(queue[0][0].bytes).input.dash,true);
  } finally {
    await vite.close();
  }
});
