import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('nine-floor progression and mythic combat', async t => {
  const vite = await createServer({
    configFile:false, appType:'custom', server:{middlewareMode:true,hmr:false,ws:false,watch:null},
    optimizeDeps:{noDiscovery:true},
  });
  try {
    const get = path=>vite.ssrLoadModule('/src/'+path+'.ts');
    const {Game} = await get('game/game');
    const {TopDown} = await get('game/topdown');
    const {GUNS,IMPLANTS} = await get('data/defs');
    const {ARMS,PACT_CD,PACTS,RUNES,pactDraft,pactDelay,unlockedArm} = await get('data/myths');
    const {useArm,usePact,grantArm,stepCast,MOON_OUT} = await get('game/myths');
    const {encodeFrame,readFrame} = await get('net/frame');
    const {tones,synth} = await get('audio/tones');
    const SEED=1779, crew=[{slot:0,name:'Sea'},{slot:1,name:'Pearl',diver:'pearl'}];
    const fresh=(seats=crew.slice(0,1),slot=0)=>{
      const g=new Game({anims:{}},SEED,seats,slot);
      g.td=new TopDown({});
      return g;
    };
    const input={mx:0,my:0,dyaw:0,dpitch:0,assist:0,autoFire:false,fire:false,dash:false,reload:false,
      weapon:null,cycle:0,aim:{kind:'world',x:0,y:-6}};
    const close=(a,b,delta=1e-4)=>assert.ok(Math.abs(a-b)<delta,a+' expected '+b);
    function arena(depth=1, players=1) {
      const g=fresh(crew.slice(0,players));
      g.setupFloor(depth);
      const room = g.plan.rooms.filter(r=>r.kind==='combat'||r.kind==='hall')
        .sort((a,b)=>Math.min(b.w,b.h)-Math.min(a.w,a.h))[0];
      const p=g.local;
      g.foes.length=g.pickups.length=g.events.length=0;
      g.boss=null;
      for (const prop of g.plan.props) g.level.removeProp(prop);
      for (let z=room.z;z<room.z+room.h;z++) for (let x=room.x;x<room.x+room.w;x++) {
        const i=z*g.plan.w+x;
        g.plan.cell[i]=1;
        g.plan.blockH[i]=0;
      }
      room.state='clear';
      room.waves=[];
      const x=3*(room.x+Math.floor(room.w/2)+.5),z=3*(room.z+room.h-1.5);
      for(const player of g.players) {
        player.x=x;
        player.z=z;
        player.yaw=0;
        player.armor=0;
        player.view.aimX=x;
        player.view.aimZ=z-6;
      }
      const enemy=(dx,dz,kind='skitter')=>{
        const f=g.spawnFoe(kind,x+dx,z+dz,room.id);
        f.state='chase'; f.hp=f.maxHp=1000; f.awake=true; f.cd=99;
        return f;
      };
      const bolt=(dx=0,dz=-1)=>g.bullets.spawn(x+dx,1,z+dz,0,{speed:1,dmg:5,color:1});
      const launch=(id,fan=false)=>{
        useArm(g,id,0,1,fan);
        return g.casts.at(-1);
      };
      return {g,p,x,z,room,launch,enemy,bolt};
    }

    await t.test('every combination offers three distinct choices and never duplicates the first pact',()=>{
      for (const a of PACTS) for (const b of RUNES) {
        const build={[a.id]:1,[b.id]:1};
        assert.equal(pactDraft(5,build),null);
        const options=pactDraft(6,build).map(v=>v.id);
        assert.equal(new Set(options).size,3);
        assert.ok(!options.includes('duo_'+a.id));
        assert.ok(options.includes('echo'));
        for (const id of options) assert.equal(pactDraft(8,{...build,[id]:1}),null);
      }
      assert.equal(pactDelay({}),PACT_CD);
      close(pactDelay({cycler:1}),10.8);
      assert.ok(pactDelay({cycler:30})>5.2);
    });

    await t.test('a continuous dive equips all three arms and keeps pickups independent of lift choices',()=>{
      const g=fresh(crew);
      const [a,b]=g.players;
      grantArm(b,'glaive');
      for(let d=1; d<=9; d++) {
        g.events.length=0;
        g.setupFloor(d);
        assert.deepEqual([...a.guns],['hornet',...ARMS.filter(v=>v.at<=d).map(v=>v.id)]);
        assert.equal(g.implantChoices(1).every(o=>IMPLANTS.some(v=>v.id===o.id)),true);
        const ids=g.implantChoices().map(v=>v.id);
        if(d===1) {
          assert.deepEqual(ids,PACTS.map(v=>v.id));
          g.applyImplant('aegis'); g.applyImplant('bird');
          assert.equal(a.imp('bird'),0);
        } else if(d===3) {
          assert.deepEqual(ids,RUNES.map(v=>v.id));
          g.applyImplant('glacier');
          const equip=g.events.filter(e=>e.title===GUNS.glaive.name);
          assert.deepEqual(equip.map(e=>e.slot),[0]);
        } else if(d===6) {
          assert.deepEqual(ids,['duo_vortex','duo_bird','echo']);
          g.applyImplant('echo');
        } else assert.ok(ids.every(id=>IMPLANTS.some(v=>v.id===id)));
        const reward=ARMS.find(v=>v.at===d);
        if (reward) {
          assert.equal(a.gun,reward.id);
          assert.equal(a.mag[reward.id],a.magSize(reward.id));
          assert.equal(unlockedArm(a.gun,d-1),'hornet');
          assert.equal(unlockedArm(a.gun,d),a.gun);
        }
      }
      assert.equal(unlockedArm('kestrel',9),'hornet');
      assert.equal(unlockedArm('constructor',9),'hornet');
    });

    await t.test('glaive alternates two forward arcs then spins, intercepts, and hits once per swing',()=>{
      const {g,p,enemy,bolt,launch}=arena(3);
      const front=enemy(0,-2),rear=enemy(0,2),far=enemy(5,0),shot=bolt();
      for(let i=1;i<=3;i++){
        const c=launch('glaive');
        assert.equal(c.stage,i);
        stepCast(g,c,.02);
        assert.equal(rear.hp,1000);
        stepCast(g,c,.04);
        stepCast(g,c,.05);
        close(front.hp,1000-GUNS.glaive.damage*(i===3?3.68:i));
        assert.equal(shot.dead,i===3);
      }
      close(rear.hp,1000-GUNS.glaive.damage*1.68);
      assert.equal(far.hp,1000);
      assert.equal(g.stats.hits,3);
      assert.equal(p.startReload(()=>{}),false);
      p.updateGun(1,()=>{});
      assert.equal(p.swing,0);
    });

    await t.test('sunfall locks the location and applies two timed bursts, even after changing weapons',()=>{
      const {g,p,enemy,launch}=arena(5);
      const f=enemy(0,-6);
      const c=launch('sun');
      p.view.aimZ=p.z+3;
      p.gun='hornet';
      stepCast(g,c,.4);
      assert.equal(f.hp,1000);
      stepCast(g,c,.02);
      close(f.hp,1000-GUNS.sun.damage);
      assert.ok(stepCast(g,c,.36));
      close(f.hp,1000-GUNS.sun.damage*1.56);
      assert.equal(g.stats.hits,1);
    });

    await t.test('moonring covers both legs at low FPS and can be steered into a second target',()=>{
      const {g,p,enemy,launch}=arena(8);
      const f=enemy(0,-5),side=enemy(3,-5);
      const c=launch('moon');
      assert.ok(stepCast(g,c,1));
      close(f.hp,1000-2*GUNS.moon.damage);
      assert.equal(side.hp,1000);
      const steer=launch('moon');
      stepCast(g,steer,MOON_OUT);
      p.x+=6;
      stepCast(g,steer,.45);
      close(f.hp,1000-3*GUNS.moon.damage);
      close(side.hp,1000-GUNS.moon.damage);
    });

    await t.test('solid walls block discs, marks, pulls and Sunbird target selection',()=>{
      const {g,p,enemy,x,z,launch}=arena(8);
      const f=enemy(0,-6);
      g.plan.cell[(Math.floor(z/3)-1)*g.plan.w+Math.floor(x/3)]=0;
      for (const id of ['moon','sun']) {
        const c=launch(id);
        assert.ok(Math.abs(c.tz-z)<1.6);
        stepCast(g,c,.85);
      }
      p.implants={vortex:1,duo_bird:1};
      usePact(g);
      for (const c of g.casts.slice(-2)) {
        stepCast(g,c,.25);
        stepCast(g,c,2.4);
      }
      close(f.hp,1000); close(f.kbz,0);
    });

    await t.test('Aegis absorbs ordinary shots, caps its burst and respects a grab, roll and cooldown',()=>{
      const {g,p,enemy,bolt}=arena();
      p.implants={aegis:1};
      const f=enemy(0,-3);
      p.dashT=.2; usePact(g); p.dashT=0;
      p.grabT=.2; usePact(g); p.grabT=0;
      assert.equal(g.casts.length,0);
      for(let i=0;i<13;i++) bolt();
      const outside=bolt(4,0),shell=bolt();
      shell.lob=3;
      usePact(g); usePact(g);
      assert.equal(g.casts.length,1);
      assert.equal(p.pactCd,12);
      const c=g.casts[0];
      stepCast(g,c,.1);
      assert.equal(c.stage,10);
      assert.equal(g.bullets.list.filter(b=>b.dead).length,13);
      assert.ok(!outside.dead&&!shell.dead);
      stepCast(g,c,2.51);
      close(f.hp,908);
    });

    await t.test('Whirlpool pulls ordinary enemies, leaves guardians anchored and shatters on expiry',()=>{
      const {g,p,enemy}=arena(4);
      const f=enemy(2,-6),boss=enemy(-2,-6,'matriarch');
      p.implants={vortex:1,glacier:1};
      usePact(g);
      const c=g.casts[0];
      stepCast(g,c,.12);
      assert.ok(f.kbx<0);
      close(boss.kbx,0);
      stepCast(g,c,2.5);
      close(f.hp,888);
      close(f.stunT,1.5);
      close(boss.stunT,0);
    });

    await t.test('Sunbird strikes six times. Thunderhead then hits only the nearest three enemies',()=>{
      const {g,p,enemy}=arena(5);
      const targets=[-2,-3,-4,-5].map(d=>enemy(0,d));
      p.implants={bird:1,thunder:1};
      usePact(g);
      const c=g.casts[0];
      for(let i=0;i<160;i++) if(stepCast(g,c,1/60)) break;
      assert.equal(c.stage,6);
      assert.deepEqual(targets.map(f=>f.hp),[836,956,956,1000]);
    });

    await t.test('Haven protects close teammates. Binding triggers one rune, Echo triggers two',()=>{
      const {g,p,bolt}=arena(7,2);
      const other=g.players[1];
      const b=bolt(3,0);
      p.implants={aegis:1,harbor:1,duo_bird:1};
      usePact(g);
      for(const c of [...g.casts]) stepCast(g,c,2.61);
      assert.ok(b.dead);
      assert.equal(p.armor,12);
      assert.equal(other.armor,12);
      other.x+=7;
      p.pactCd=0;
      p.implants={aegis:1,harbor:1,echo:1};
      usePact(g);
      stepCast(g,g.casts.at(-1),2.61);
      const next=g.casts.at(-1);
      assert.ok(next.repeat);
      stepCast(g,next,2.61);
      assert.equal(p.armor,36);
      assert.equal(other.armor,12);
      assert.equal(g.casts.filter(c=>c.repeat).length,1);
    });

    await t.test('remote fire, arm, aim, cooldown, rune, owner and dual pact survive full and delta frames',()=>{
      const {g}=arena(8,2);
      const guest=fresh(crew,1);
      guest.setupFloor(8);
      const other=g.players[1];
      other.gun='sun';
      other.implants={aegis:1,glacier:1,duo_vortex:1};
      g.update(1/60,input,new Map([[1,{...input,aim:{kind:'world',x:4,y:0},pact:true,fire:true}]]));
      const move=(o,x,z)=>{o.x=x;o.z=z};
      for(const full of [true,false]) {
        const payload=encodeFrame(g,[1,1],full,[]);
        readFrame(guest,payload,move);
        const theirs=guest.local;
        assert.equal(theirs.gun,'sun');
        assert.equal(theirs.mag.sun,GUNS.sun.mag-1);
        assert.equal(theirs.imp('glacier'),1);
        assert.equal(theirs.imp('duo_vortex'),1);
        close(theirs.pactCd,other.pactCd,.005);
        assert.equal(guest.player.slot,1);
        assert.deepEqual(guest.casts.map(c=>c.kind).sort(),['aegis','sun','vortex']);
        assert.ok(guest.casts.every(c=>c.owner===theirs));
        close(guest.casts.find(c=>c.kind==='vortex').tx,theirs.x+4,.02);
        g.update(.05,input);
      }
    });

    await t.test('the new sound cues have finite envelopes with peak headroom and silent endpoints',()=>{
      const keys=[...ARMS.map(a=>GUNS[a.id].sound),...PACTS.map(a=>'pact_'+a.id),'sun_chirp','tide_spin'];
      for(const id of keys){
        const s=synth(tones[id],24000);
        assert.ok(s.length>3000);
        assert.ok(Math.abs(s[0])+Math.abs(s.at(-1))<.0005);
        assert.ok(s.every(x=>Number.isFinite(x)&&Math.abs(x)<.9),id);
        assert.ok(s.some(x=>Math.abs(x)>.25),id);
      }
    });
  } finally {
    await vite.close();
  }
});
