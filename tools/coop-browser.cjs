// Same-machine WebRTC smoke test. Use Chrome, Playwright on NODE_PATH and npm run dev.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const sleep = ms => new Promise(r => setTimeout(r,ms));
const each = fn => Promise.all(pages.map(fn));
const pages = [], errors = [];
const shot = (p,name) => p.screenshot({path:'docs/screens/coop_'+name+'.png'});
const wait = (page,fn,arg) => page.waitForFunction(fn,arg,{timeout:25000});
(async()=>{
  fs.mkdirSync('docs/screens',{recursive:true});
  const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader','--disable-renderer-backgrounding','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows']});
  try {
    for (let i=0;i<3;i++) {
      const p=await browser.newPage({viewport: i===2 ? {width:844,height:390} : {width:960,height:540},hasTouch:i===2});
      pages.push(p);
      p.on('pageerror',e=>{errors.push(e.message); console.log(i,e.stack)});
      p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(i,m.text().slice(0,180))}});
    }
    const [a,b,c]=pages;
    await each(async(p,i)=>{
      await p.goto('http://localhost:5173/?debug&seed=71223'+(i===2?'&touch':''));
      await p.waitForSelector('#title.on',{timeout:90000});
      await p.click('[data-act=coop]');
      await p.fill('#diver',['KAI','MINNOW','CORAL'][i]);
      await p.locator('#diver').blur();
    });
    await a.click('button[value=host]');
    const code=await a.locator('.waiting h2').innerText();
    console.log('host',code);
    await b.fill('#join-code',code);
    await b.click('button[value=join]');
    await wait(a,()=>window.__hc.session.seats.length===2);
    console.log('code admitted');
    await c.waitForSelector('.listings button[value="'+code+'"]',{timeout:20000});
    await shot(c,'open');
    await c.click('.listings button[value="'+code+'"]');
    await each(p=>wait(p,()=>window.__hc.session?.seats.length===3));
    console.log('public admitted');
    await shot(a,'crew');
    await a.click('button[value=start]');
    await each(p=>wait(p,()=>window.__hc.state==='play'));
    console.log('play',await each(p=>p.evaluate(()=>[__hc.game.seed,__hc.game.player.slot,__hc.game.players.length])));
    // Put the crew in the same open room for a controlled combat fixture.
    await a.evaluate(()=>{
      const g=__hc.game;
      __hc.god();
      const room=g.plan.rooms.find(r=>r.kind==='combat' && r.waves.length);
      const cells=room.cells.map(q=>[(q%g.plan.w+0.5)*3,(Math.floor(q/g.plan.w)+0.5)*3]);
      const [x,z]=cells.find(([x,z])=>g.level.free(x,z,1.35) && room.doors.every(i=>Math.hypot(x-(g.plan.doors[i].cx+.5)*3,z-(g.plan.doors[i].cz+.5)*3)>3));
      __hc.tp(x,z);
      for (const p of g.players) p.ghostT=120;
      window.combat=room.id;
    });
    await each(p=>wait(p,()=>window.__hc.game.plan.rooms.some(r=>r.state==='locked')));
    const room=await a.evaluate(()=>window.combat);
    await each(p=>wait(p,id=>__hc.game.players.every(v=>__hc.game.level.regionAt(v.x,v.z)===id),room));
    console.log('lockdown regrouped');
    const net = () => a.evaluate(async()=>Promise.all(Object.values(__hc.session.room.getPeers()).map(async ({connection})=>{
      const stats=await connection.getStats();
      return [...stats.values()].filter(s=>s.type==='data-channel').reduce((o,s)=>({tx:o.tx+s.bytesSent,rx:o.rx+s.bytesReceived,t:s.timestamp}),{tx:0,rx:0});
    })));
    const start=await net();
    const positions=()=>each(p=>p.evaluate(()=>__hc.game.players.map(v=>[v.x,v.z])));
    const before=await positions();
    await each((p,i)=>p.evaluate(i=>{__hc.dbg.input={mx:[1,-1,0][i],my:[0,0,1][i],fire:true,aim:{kind:'dir',x:1,y:0}};},i));
    await each(p=>wait(p,start=>__hc.game.players.every((v,i)=>Math.hypot(v.x-start[i][0],v.z-start[i][1])>.22),before[0]));
    await each(p=>p.evaluate(()=>{__hc.dbg.input={fire:true,aim:{kind:'dir',x:1,y:0}};}));
    console.log('movement on all pages');
    await sleep(2000);
    await shot(b,'dive');
    await shot(c,'touch');
    await a.evaluate(()=>{
      const g=__hc.game;
      const f=g.foes.find(f=>f.room===window.combat && f.alive);
      if (!f) throw Error('No combat target');
      const p=g.players[1];
      p.mag.hornet=12;
      p.fireCd=0;
      p.gunState='ready';
      f.x=p.x+0.75; f.z=p.z; f.hp=1; f.state='hit'; f.stunT=10;
      window.targetId=g.foes.indexOf(f);
    });
    const foeId=await a.evaluate(()=>window.targetId);
    await each(p=>wait(p,i=>!__hc.game.foes[i].alive && __hc.game.stats.kills>0,foeId));
    await each(p=>p.evaluate(()=>{__hc.dbg.input=null;}));
    console.log('enemy down',await each(p=>p.evaluate(()=>[__hc.game.score,__hc.game.stats.kills])));
    const end=await net();
    console.log('RTC data channel bytes/second per client',end.map((n,i)=>({tx:(n.tx-start[i].tx)*1000/(n.t-start[i].t),rx:(n.rx-start[i].rx)*1000/(n.t-start[i].t),duration:(n.t-start[i].t)/1000})));
    await a.evaluate(()=>{
      const g=__hc.game,p=g.players[1];
      p.x=g.local.x; p.z=g.local.z;
      p.ghostT=0;
      g.hurtPlayer(1000,p.x,p.z,p);
    });
    await each(p=>wait(p,()=>!__hc.game.players[1].alive && __hc.game.players[1].reviveT>0));
    await shot(b,'revive');
    await each(p=>wait(p,()=>__hc.game.players[1].alive && __hc.game.players[1].hp===30));
    console.log('revived on all pages');
    await a.evaluate(()=>{
      const g=__hc.game,d=g.exitDoor,n=g.exitN;
      for (const r of g.plan.rooms) r.state='clear';
      for (const f of g.foes) { f.state='dead'; f.deadT=5; }
      d.locked=false; d.open=1; g.liftOnline=true;
      for (const p of g.players) {
        p.x=(d.cx+0.5)*3-n.x*(p.slot===2?-2:1);
        p.z=(d.cz+0.5)*3-n.z*(p.slot===2?-2:1);
        p.vx=p.vz=0;
      }
    });
    await each(p=>wait(p,()=>__hc.game.aboard===2 && __hc.game.mode==='play'));
    await sleep(600);
    await shot(a,'lift');
    console.log('lift waited');
    await a.evaluate(()=>{const g=__hc.game;g.players[2].x=g.local.x;g.players[2].z=g.local.z;});
    await each(p=>wait(p,()=>__hc.game.mode==='lift'));
    console.log('all aboard');
    await each(p=>p.waitForSelector('#implant.on'));
    const ids=await each((p,i)=>p.locator('#implant .card').nth(i).getAttribute('data-act'));
    await a.keyboard.press('1');
    await b.keyboard.press('2');
    await sleep(400);
    assert.equal(await a.evaluate(()=>__hc.state),'implant');
    const box = await c.locator('#implant .card').nth(2).boundingBox();
    await c.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
    await each(p=>wait(p,ids=>__hc.state==='play' && __hc.game.depth===2 && __hc.game.players.every((v,i)=>v.imp(ids[i])>0),ids.map(s=>s.slice(8))));
    console.log('individual implants',ids);
    await a.keyboard.press('Escape');
    const clock=await a.evaluate(()=>__hc.game.time);
    await wait(a,time=>__hc.game.time>time+.25,clock);
    await a.click('[data-act=resume]');
    await a.evaluate(()=>{
      __hc.god(false);
      const g=__hc.game;
      for(const p of g.players) {p.ghostT=0;g.hurtPlayer(1000,p.x,p.z,p);}
    });
    await each(p=>p.waitForSelector('#dead.on',{timeout:20000}));
    await a.click('#dead [data-act=retry]');
    await each(p=>wait(p,ids=>__hc.state==='play' && __hc.game.depth===2 && __hc.game.players.every((v,i)=>v.alive && v.imp(ids[i])>0),ids.map(s=>s.slice(8))));
    console.log('pause, team wipe and floor retry verified');
    await c.close();
    await wait(a,()=>__hc.game.players.length===2);
    await wait(b,()=>__hc.game.players.length===2);
    await a.keyboard.press('Escape');
    await a.click('[data-act=quit]');
    await wait(b,()=>__hc.state==='title' && document.querySelector('#title .hint').textContent==='Host left');
    console.log('client departure and host loss verified');
    assert.deepEqual(errors,[]);
  } catch(err) {
    for (const p of pages) console.log(await p.evaluate(()=>[window.__hc?.state, window.__hc?.game?.players.map(p=>[p.slot,p.x,p.z,p.hp,p.reviveT]),window.__hc?.game?.mode,window.__hc?.game?.aboard,window.__hc?.game?.time,document.querySelector('.screen.on')?.innerText.slice(0,300)]).catch(()=>null));
    throw err;
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
