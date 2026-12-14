// Chrome and touch WebKit, optionally on different machines. No WebRTC.
const {chromium,webkit} = require('playwright-core');
const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const {resolve,sep} = require('node:path');
const origin = process.argv.includes('--mirror') || process.env.COOP_SITE==='cloudflare'
  ? 'https://hyokai-crew.hyokai.workers.dev/' : 'https://juliusdo1508.github.io/hyokai/';
const browsers = [];
const hostOnly = process.argv.includes('--host');
const guestOnly = process.argv.includes('--guest');

async function open(touch) {
  const b = touch ? await webkit.launch() : await chromium.launch({
    channel:'chrome',args:['--enable-unsafe-swiftshader','--disable-renderer-backgrounding','--disable-background-timer-throttling']
  });
  browsers.push(b);
  const p = await b.newPage({viewport:touch ? {width:844,height:390} : {width:1100,height:680}, hasTouch:touch});
  p.setDefaultTimeout(45000);
  p.on('pageerror',e=>console.error(e.message.slice(0,160)));
  if (process.argv.includes('--built')) {
    // Serve only the new static build, using the real relay and production origin.
    const dist = resolve('dist');
    await p.route(origin+'**', async route => {
      const file = resolve(dist,new URL(route.request().url()).pathname.slice(new URL(origin).pathname.length) || 'index.html');
      if (!file.startsWith(dist+sep) || !existsSync(file)) return route.abort();
      return route.fulfill({path:file});
    });
  }
  await p.addInitScript(()=>Object.defineProperty(window,'RTCPeerConnection',{value:undefined}));
  await p.goto(origin+'?debug&seed=71223'+(touch?'&touch':''));
  await p.waitForSelector('#title.on',{timeout:90000});
  await p.click('#title [data-act=coop]');
  await p.waitForSelector('#coop-arm');
  assert.match(await p.locator('#coop footer').innerText(),/Online relay/);
  await p.fill('#diver', touch?'TIDE':'REEF');
  await p.locator('#diver').blur();
  return p;
}

async function play(p,host) {
  await p.waitForFunction(()=>window.__hc?.session?.seats.length===2,null,{timeout:hostOnly?210000:30000});
  if (host) {
    await p.waitForFunction(()=>/\d+ ms/.test(document.querySelector('.crew small')?.textContent));
    // Give both sides several heartbeats before the initial floor load.
    if (hostOnly) await p.waitForTimeout(4500);
    console.log('Lobby ping',await p.locator('.crew small').first().innerText());
    await p.click('button[value=start]');
  } else if (guestOnly) {
    await p.waitForFunction(()=>/\d+ ms/.test(document.querySelector('.crew small')?.textContent));
    console.log('Guest lobby ping',await p.locator('.crew small').first().innerText());
  }
  await p.waitForFunction(()=>__hc.state==='play' && __hc.game.time>1);
  const status=await p.evaluate(()=>[__hc.game.players.length,__hc.game.local.slot,__hc.game.seed]);
  assert.deepEqual(status,[2,host?0:1,71223]);
  console.log('Connected',status);
  await p.waitForFunction(()=>/\d+ms/.test(document.querySelector('.squad-row:not([hidden]) small')?.textContent));
  console.log('In-game ping',await p.locator('.squad-row:not([hidden]) small').first().innerText());
  // Verify both directions. A guest input must cause authoritative movement
  // and the resulting host snapshot must arrive back at the guest.
  if (!host) {
    await p.waitForFunction(()=>__hc.game.local.hp===76);
    await p.evaluate(()=>{__hc.dbg.input={mx:1,my:0,aim:{kind:'dir',x:1,y:0}}});
  } else {
    const x=await p.evaluate(()=>{const q=__hc.game.players[1];q.hp=76;return q.x});
    await p.waitForFunction(x=>__hc.game.players[1].x>x+.2,x);
    await p.evaluate(()=>{__hc.game.players[1].hp=84});
  }
  if(!host) await p.waitForFunction(()=>__hc.game.local.hp===84);
  console.log('Two-way gameplay passed',host?'host':'guest');
  if (guestOnly) {
    // A busy browser also delays ping replies. Report both the render cadence
    // and the late-run reading, separately from the initial load.
    const sample=await p.evaluate(async()=>{
      const start=performance.now();
      let frames=0;
      await new Promise(resolve=>{
        function frame(){
          frames++;
          if (performance.now()-start>=8500) resolve();
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
      return {fps:Math.round(10000*frames/(performance.now()-start))/10,
        ping:__hc.session?.pingMs.get(0),reduced:__hc.renderer.reduced,scale:__hc.renderer.quality.scale};
    });
    console.log('Settled guest',sample);
  }
  await p.waitForTimeout(hostOnly?17500:host?3500:800);
}

(async()=>{
  try {
    const host=guestOnly?null:await open(hostOnly);
    let code=process.env.ROOM_CODE;
    if (host) {
      await host.selectOption('[aria-label=Players]','2');
      if (process.env.COOP_REGION) await host.selectOption('[aria-label="Relay region"]',process.env.COOP_REGION);
      if (hostOnly) await host.selectOption('[aria-label=Visibility]','PRIVATE');
      await host.click('button[value=host]');
      code=await host.locator('.waiting h2').innerText();
      console.log(hostOnly?'Host ready '+code:'Public host ready');
    }
    assert.match(code,/^[A-HJ-NP-Z2-9]{5}$/);
    const runs=[];
    if(host) runs.push(play(host,true));
    if(!hostOnly) {
      const guest=await open(!guestOnly);
      if(guestOnly) {
        await guest.fill('#join-code',code);
        await guest.click('button[value=join]');
      } else {
        await guest.locator('.listings button[value="'+code+'"]').tap();
        console.log('Touch WebKit discovered and selected public Chrome host');
      }
      runs.push(play(guest,false));
    }
    await Promise.all(runs);
  } finally { await Promise.all(browsers.map(b=>b.close())); }
})().catch(e=>{console.error(e);process.exitCode=1});
