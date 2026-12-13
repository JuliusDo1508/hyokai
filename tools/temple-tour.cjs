// Real Chrome stills of the current run at a fixed seed. Avoid zone overrides so all nine floors use their own themes.
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const out = process.env.SHOT_DIR || '.playwright-mcp/temple-tour';
const url = process.env.GAME_URL || 'http://127.0.0.1:5173/';
const seed = +(process.env.SEED || 4242);
const width = +(process.env.WIDTH || 1280);
const height = +(process.env.HEIGHT || 720);
const touch = width < 900;
const floors = (process.argv[2] || '1,2,3,4,5,6,7,8,9').split(',').map(Number);
fs.mkdirSync(out,{recursive:true});
(async () => {
  const browser = await chromium.launch({ channel:'chrome', args:['--enable-unsafe-swiftshader','--disable-renderer-backgrounding'] });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport:{width,height}, hasTouch:touch });
    page.on('pageerror',e => errors.push(e.message));
    page.on('console',m => { if(m.type()==='error')errors.push(m.text().slice(0,700)) });
    await page.goto(url+'?debug&seed='+seed+(touch?'&touch':''));
    await page.waitForSelector('#title.on',{timeout:90000});
    const snap = async name => {
      await page.waitForTimeout(150);
      await page.screenshot({path:path.join(out,name+'.jpg'), quality:94});
    };
    for(const depth of floors){
      const summary = await page.evaluate(async ({depth,seed})=>{
        const h = window.__hc;
        h.dbg.manual = true;
        let r = 99;
        Math.random = ()=> (r=(Math.imul(1664525,r)+1013904223)>>>0)/4294967296;
        h.god(true);
        await h.start(depth,seed);
        h.step(245);
        const g = h.game;
        return [g.theme.name,g.local.gun,g.foes.length,g.plan.rooms.length,g.plan.start.x,g.plan.start.z];
      },{depth,seed});
      console.log(depth,...summary);
      await snap('b'+depth);
      if(process.env.ARENAS){
        await page.evaluate(()=>{
          const h = __hc,g=h.game;
          const r = g.plan.rooms.filter(r=>r.kind===(g.plan.boss?'boss':'combat')).sort((a,b)=>b.cells.length-a.cells.length)[0];
          if(!r) return;
          const cell=r.cells.slice().filter(i=>g.level.free((i%g.plan.w+.5)*3, (Math.floor(i/g.plan.w)+.5)*3,.65))
            .map(i=>({x:(i%g.plan.w+.5)*3,z:(Math.floor(i/g.plan.w)+.5)*3}))
            .sort((a,b)=>Math.hypot(a.x-r.cx,a.z-r.cz-2)-Math.hypot(b.x-r.cx,b.z-r.cz-2))[0];
          if(cell)h.tp(cell.x,cell.z);
          h.step(92);
        });
        await snap('b'+depth+'-arena');
      }
      if(errors.length)throw new Error(errors[0]);
    }
  } finally { await browser.close() }
})().catch(e=>{ console.error(e);process.exitCode=1; });
