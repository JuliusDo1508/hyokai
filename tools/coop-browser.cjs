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
    await shot(b,'dive');
    assert.deepEqual(errors,[]);
  } catch(err) {
    for (const p of pages) console.log(await p.evaluate(()=>[window.__hc?.state,document.querySelector('.screen.on')?.innerText.slice(0,300)]).catch(()=>null));
    throw err;
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
