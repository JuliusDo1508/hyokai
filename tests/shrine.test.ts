import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('Tide Shrine and search mission', async t => {
  const vite = await createServer({
    configFile:false, appType:'custom', server:{middlewareMode:true,hmr:false,ws:false,watch:null},
    optimizeDeps:{noDiscovery:true},
  });
  try {
    const get = path => vite.ssrLoadModule('/src/'+path+'.ts');
    const { Shrine, DivePurse, VOWS, ranks } = await get('game/shrine');
    const { Game } = await get('game/game');
    const { TopDown } = await get('game/topdown');
    const { encodeFrame, readFrame } = await get('net/frame');
    const { PATROL, rescued, DISPATCHES, LOG } = await get('data/story');
    const { RADIO_LINES } = await get('audio/radio');
    const store = () => {
      const map = new Map();
      return {getItem:k=>map.get(k) ?? null, setItem:(k,v)=>map.set(k,v)};
    };
    const full = {heart:4,current:3,spring:3,breath:3};
    const game = (depth=1, slot=0) => {
      const g = new Game({anims:{}},1779,[{slot:0,name:'Kai'},{slot:1,name:'Reef',diver:'reef',vows:full}],slot);
      g.td = new TopDown({});
      g.setupFloor(depth);
      return g;
    };

    await t.test('old profiles receive tribute only once, even across reloads, purchases and stale confirmations',()=>{
      const disk=store();
      const bank=new Shrine(()=>disk,8);
      assert.equal(bank.read().balance,8);
      assert.equal(bank.buy('breath',0),false);
      const second=new Shrine(()=>disk,9);
      assert.equal(bank.buy('heart',0),true);
      second.deposit(50);
      assert.equal(second.buy('heart',0),false);
      assert.equal(second.buy('unknown',0),false);
      const loaded=new Shrine(()=>disk,9).read();
      assert.deepEqual(loaded,{balance:55,ranks:ranks({heart:1}),tribute:0});
      loaded.ranks.heart=4;
      assert.equal(bank.read().ranks.heart,1);
    });

    await t.test('blocked saves stay playable, invalid or excessive ranks cannot affect combat',()=>{
      const bank=new Shrine(()=>{throw Error('blocked')});
      assert.ok(bank.temporary);
      bank.deposit(500);
      let spent=0;
      for (const v of VOWS) {
        for (const [i,cost] of v.costs.entries()) {
          assert.ok(bank.buy(v.id,i));
          spent+=cost;
        }
        assert.equal(bank.buy(v.id,v.costs.length),false);
      }
      assert.equal(bank.read().balance,500-spent);
      assert.deepEqual(bank.read().ranks,full);
      assert.deepEqual(ranks({heart:5,current:-1,spring:1.5,breath:'3'}),ranks());
      const disk=store();
      disk.setItem('hyokai.shrine.v1','{');
      const damaged=new Shrine(()=>disk,8);
      assert.equal(damaged.deposit(3),3);
      assert.ok(damaged.buy('heart',0));
    });

    await t.test('first kill, trials, guardian and missed frames pay once per dive, including after a floor retry',()=>{
      const wallet=new DivePurse();
      const room=(id,trial='',kind='combat')=>({id,state:'clear',trial,kind});
      const first=[room(7),room(9,'tide'),room(12,'ring')];
      assert.equal(wallet.collect(1,0,[]),0);
      assert.equal(wallet.collect(1,6,first),5);
      assert.equal(wallet.collect(1,0,[]),0);
      assert.equal(wallet.collect(1,2,[...first,room(14,'ring')]),1);
      assert.equal(wallet.collect(2,3,first),4);
      const boss=room(7,'','boss');
      assert.equal(wallet.collect(3,22,[boss]),5);
      assert.equal(wallet.collect(3,23,[boss]),0);
      assert.equal(wallet.earned,15);
      assert.equal(new DivePurse().collect(1,1,[room(7)]),2);
    });

    await t.test('individual co-op ranks, roll timing, lift heal and one rescue survive full and delta snapshots',()=>{
      const host=game(), guest=game(1,1);
      const p=host.players[1];
      assert.equal(host.local.maxHp,100);
      assert.equal(p.maxHp,120);
      const idle={mx:0,my:0,dyaw:0,dpitch:0,assist:0,autoFire:false,fire:false,dash:false,reload:false,
        weapon:null,cycle:0,aim:{kind:'world',x:0,y:-6}};
      host.update(1/60,idle,new Map([[1,{...idle,dash:true}]]));
      assert.ok(Math.abs(p.dashCd-.68)<.0001);
      host.local.hp=p.hp=50;
      host.ascend();
      assert.equal(host.local.hp,50);
      assert.equal(p.hp,56);
      p.ghostT=0;
      host.hurtPlayer(900,0,0,p);
      assert.equal(p.hp,35);
      assert.ok(p.alive && p.ghostT>=1.5);
      host.hurtPlayer(900,0,0,p);
      assert.equal(p.hp,35);
      for (const keyframe of [true,false]) {
        guest.local.vows=ranks();
        guest.local.breathSpent=0;
        readFrame(guest,encodeFrame(host,[1,1],keyframe,[]),(o,x,z)=>{o.x=x;o.z=z});
        assert.deepEqual(guest.local.vows,full);
        assert.equal(guest.local.breathSpent,1);
        assert.equal(guest.local.maxHp,120);
        assert.equal(guest.local.hp,35);
      }
      p.ghostT=0;
      host.hurtPlayer(900,0,0,p);
      assert.equal(p.alive,false);
      host.ascend();
      assert.equal(p.alive,false);
    });

    await t.test('the three guardians free the patrol in order, with no bonus for an untouched level',()=>{
      for (let depth=1;depth<=9;depth++) {
        const g=game(depth);
        assert.ok(LOG[depth] && RADIO_LINES.includes(DISPATCHES[depth]));
        assert.ok(g.events.some(e=>e.type==='radio' && e.line===DISPATCHES[depth]));
        const wallet=new DivePurse();
        assert.equal(wallet.collect(depth,0,g.plan.rooms),0);
        if (depth%3) continue;
        const n=depth/3;
        assert.equal(rescued(depth,g.liftOnline),n-1);
        g.clearRoom(g.plan.rooms[g.plan.exit.room]);
        assert.ok(g.liftOnline);
        assert.equal(rescued(depth,g.liftOnline),n);
        assert.equal(wallet.collect(depth,0,g.plan.rooms),5);
        assert.ok(g.events.some(e=>e.title===PATROL[n-1].toUpperCase()+' RESCUED'));
        if (depth===9) assert.equal(g.objective,'Return through the rift');
      }
    });
  } finally { await vite.close(); }
});
