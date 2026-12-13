import { GUN_ORDER, GUNS, TRIALS } from '../data/defs';
import { rescued } from '../data/story';
import { FLOORS, guardianName, themeFor } from '../data/themes';
import { RadarRoute } from './route';
import { emblem } from './divers';
import { ARC_CD, FLARE_CD, PICK_TEXT, type Game, type GameEvent } from '../game/game';
import { GRAB_LOCK } from '../game/player';
import { BLEED, REVIVE, REVIVE_RADIUS } from '../game/team';
import type { Faces } from '../render/assets';
import { C, CELL } from '../world/types';
import { armOf, pactDelay } from '../data/myths';
import { equipBadge, mythIcon, treasureIcon } from './mythArt';
import { abilityIcon } from './art';

const h = (html: string) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
};

const DIVER_COLORS = ['#86ffbe','#ffbf5f','#c5a3ff'];
const SHORT: Record<string, string> = { hornet: 'HRN', kestrel: 'KST', breaker: 'BRK', lance: 'LNC', glaive: 'GLV', sun: 'SUN', moon: 'LUN' };
const BOOST_CSS: Record<string, string> = { pRapid: '#ffc14d', pSpread: '#7dff9a', pVolt: '#7fd8ff', pBlaze: '#ff6a3d' };

type Banner = Extract<GameEvent, { type: 'banner' }>;
type Slot = { root: HTMLElement; key: HTMLElement; cdn: HTMLElement; k: number };

export class Hud {
  pingMs?: ReadonlyMap<number,number>;
  readonly root: HTMLElement;
  private crew = h('<div class="squad"></div>');
  private prompt = h('<div class="team-status panel"></div>');
  private tags = DIVER_COLORS.map(color => {
    const row = h('<div class="squad-row"><span></span><b></b><small></small><i></i></div>');
    const tag = h('<div class="diver-tag"></div>');
    const ring = h('<div class="diver-ring"></div>');
    for (const el of [row,tag,ring]) el.style.setProperty('--diver',color);
    return {row,tag,ring};
  });
  private el: Record<string, HTMLElement> = {};
  private slots: Slot[] = [];
  private face: CanvasRenderingContext2D;
  private faceAnim = 'idle';
  private faceT = 0;
  private faceHold = 0;
  private radar: CanvasRenderingContext2D;
  private radarSize = 0;
  /** CSS width of the radar canvas, kept by a ResizeObserver: reading clientWidth every frame forced a layout. */
  private radarCss = 0;
  private route = new RadarRoute();
  private heading?: number;
  private radarHeading?: number;
  private guideRadius = 0;
  private guideAlpha = 0;
  private portraitId = '';
  private abyssHint = 0;
  private charged = false;
  private detour?: Game['trials'][number];
  private target?: ReturnType<Game['trialTarget']>;
  private switches = 0;
  private lastHp = 100;
  private banners: Banner[] = [];
  private bannerT = 0;
  private radioT = 0;
  private hitT = 0;
  device: 'mouse' | 'touch' | 'pad' = 'mouse';
  onReload: () => void = () => {};
  onGun: (i: number) => void = () => {};
  onPause: () => void = () => {};

  constructor(private faces: Faces | null) {
    const root = h(`
      <div class="hud">
        <div class="where">
          <div class="floor num">B1</div>
          <div class="zone"><span class="tag zname">SUNKEN FISH MARKET</span><span class="obj">FIND THE LIFT DOWN</span><span class="scoreline"><span class="tag">SCORE</span><span class="num score">000000</span><span class="patrol"></span></span></div>
        </div>
        <div class="radar">
          <div class="panel"><canvas></canvas><span class="north">N</span></div>
          <button type="button" class="paths" hidden></button>
          <div class="options" hidden></div>
        </div>
        <div class="grab-notice" hidden></div>
        <div class="eel-lock" hidden aria-hidden="true">
          <svg viewBox="0 0 72 54" fill="none">
            <path d="M17 8C-2 14-2 32 17 38M55 8C74 14 74 32 55 38" stroke="currentColor" stroke-width="2.4"/>
            <path class="fang" d="M6 18L18 23L6 28M66 18L54 23L66 28" fill="currentColor"/>
            <path d="M37 32L28 44H35L33 52L45 39H38L41 32Z" fill="currentColor"/>
          </svg>
        </div>
        <div class="gate-tag" hidden></div>
        <div class="abyss-tip" hidden></div>
        <svg class="guide" viewBox="0 0 28 28" fill="none" stroke="#ffe6a0" stroke-width="3" aria-hidden="true">
          <path d="M4 14L14 6L24 14"/><path d="M6 21L14 15L22 21" opacity=".68"/>
        </svg>
        <div class="panel pausebtn"><i></i><i></i></div>
        <div class="lockinfo panel"></div>
        <div class="bossbar"><div class="nm"><span class="tag bname">KRAKEN ECHO</span><span class="tag bpct"></span></div><div class="track"><i></i></div></div>
        <div class="vitals">
          <div class="panel portrait"><canvas width="160" height="160"></canvas></div>
          <div class="panel bars">
            <div class="bar-row hpr"><span class="tag">HP</span><div class="bar hp"><b></b><i></i></div><span class="num hpn">100</span></div>
            <div class="bar-row arr"><span class="tag">AR</span><div class="bar armor"><i></i></div><span class="num arn">0</span></div>
            <div class="dashline"><span></span><span></span><span></span><span></span><span></span><span></span></div>
          </div>
          <div class="skills">
            <div class="skill arc"><div class="ico">${abilityIcon('arc')}<b class="cdn"></b><span class="key">Q</span></div><span class="nm">EEL</span></div>
            <div class="skill flare"><div class="ico">${abilityIcon('flare')}<b class="cdn"></b><span class="key">E</span></div><span class="nm">FLARE</span></div>
            <div class="skill od"><div class="ico">${abilityIcon('od')}<b class="cdn"></b><span class="key">F</span></div><span class="nm">ABYSS</span></div>
            <div class="skill pact" hidden><div class="ico"><span class="badge"></span><b class="cdn"></b><span class="key">C</span></div><span class="nm"></span></div>
          </div>
        </div>
        <div class="chainbox"><span class="num cn">×2</span><span class="tag">CHAIN</span><div class="ct"><i></i></div></div>
        <div class="panel arms">
          <div class="boost"><span class="tag bn"></span><div class="bt"><i></i></div></div>
          <div class="arm-art"></div><div class="gun"><span class="idx">01</span><span class="name">HARPOON</span></div>
          <div class="ammo"><span class="num mag">12</span><span class="num res">∞</span></div>
          <div class="reloading"></div>
          <div class="chips"></div>
        </div>
        <div class="dock"></div>
        <div class="radio panel"><span class="who">OPERATOR</span><span class="line"></span></div>
        <div class="cross"><i></i><i></i><i></i><i></i></div>
        <div class="hitmark"><i></i><i></i><i></i><i></i></div>
        <div class="dmgdir"><i></i></div>
        <div class="banner"><span class="title"></span><span class="sub"></span><span class="rule"></span></div>
        <div class="feed"></div>
      </div>`);
    document.body.appendChild(root);
    this.root = root;
    root.append(this.crew,this.prompt);
    for (const {row,tag,ring} of this.tags) {
      this.crew.append(row);
      root.append(tag,ring);
    }
    const q = (s: string) => root.querySelector(s) as HTMLElement;
    this.el = {
      floor: q('.where .floor'),
      zone: q('.where .zname'),
      obj: q('.where .obj'),
      patrol: q('.where .patrol'),
      lock: q('.lockinfo'),
      boss: q('.bossbar'),
      bossName: q('.bossbar .bname'),
      bossPct: q('.bossbar .bpct'),
      bossFill: q('.bossbar .track i'),
      vitals: q('.vitals'),
      portrait: q('.portrait'),
      hpFill: q('.bar.hp i'),
      hpLag: q('.bar.hp b'),
      hpNum: q('.hpn'),
      arFill: q('.bar.armor i'),
      arNum: q('.arn'),
      dash: q('.dashline'),
      arms: q('.arms'),
      gunIdx: q('.arms .gun .idx'),
      gunName: q('.arms .gun .name'),
      mag: q('.arms .mag'),
      res: q('.arms .res'),
      reloading: q('.arms .reloading'),
      chips: q('.chips'),
      dock: q('.dock'),
      radio: q('.radio'),
      radioWho: q('.radio .who'),
      radioLine: q('.radio .line'),
      cross: q('.cross'),
      hit: q('.hitmark'),
      dmg: q('.dmgdir'),
      banner: q('.banner'),
      feed: q('.feed'),
      north: q('.radar .north'),
      map: q('.radar'),
      paths: q('.radar .paths'),
      options: q('.radar .options'),
      gate: q('.gate-tag'),
      abyss: q('.abyss-tip'),
      grab: q('.grab-notice'),
      eelLock: q('.eel-lock'),
      guide: q('.guide'),
      score: q('.where .score'),
      chain: q('.chainbox'),
      chainN: q('.chainbox .cn'),
      chainBar: q('.chainbox .ct i'),
      boost: q('.arms .boost'),
      boostName: q('.arms .boost .bn'),
      boostBar: q('.arms .boost .bt i'),
    };
    this.slots = ['arc', 'flare', 'od', 'pact'].map((s) => {
      const root = q(`.skill.${s}`);
      return { root, key: root.querySelector('.key') as HTMLElement, cdn: root.querySelector('.cdn') as HTMLElement, k: -1 };
    });
    this.face = (q('.portrait canvas') as HTMLCanvasElement).getContext('2d')!;
    this.radar = (q('.radar canvas') as HTMLCanvasElement).getContext('2d')!;
    const radarCanvas = this.radar.canvas;
    this.radarCss = radarCanvas.clientWidth;
    new ResizeObserver((entries) => {
      for (const e of entries) this.radarCss = e.contentRect.width;
    }).observe(radarCanvas);
    this.el.map.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.cycleRoute();
    });
    GUN_ORDER.forEach((g, i) => {
      const c = document.createElement('span');
      c.className = 'chip';
      c.dataset.gun = g;
      c.title = GUNS[g].name + (armOf(g) ? '  ·  '+armOf(g)!.text : '');
      c.textContent = `${i + 1} ${SHORT[g]}`;
      c.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.onGun(i);
      });
      this.el.chips.appendChild(c);
    });
    q('.arms').addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('.chip')) return;
      this.onReload();
    });
    q('.pausebtn').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.onPause();
    });
  }

  reticle(at: { x: number; y: number } | null, on: boolean) {
    const el = this.el;
    const vis = on && !!at;
    el.cross.style.visibility = vis ? 'visible' : 'hidden';
    if (!at) return;
    for (const e of [el.cross, el.hit]) {
      e.style.left = `${at.x.toFixed(1)}px`;
      e.style.top = `${at.y.toFixed(1)}px`;
    }
  }

  show(on: boolean) {
    this.root.classList.toggle('on', on);
  }

  resetFloor() {
    this.heading = this.radarHeading = undefined;
    this.guideAlpha = this.abyssHint = 0;
    this.charged = false;
    this.detour = undefined;
    this.target = undefined;
    this.switches = 0;
    this.bannerT = 0;
    this.banners.length = 0;
    this.el.banner.classList.remove('show');
    this.el.feed.replaceChildren();
  }

  cycleRoute() {
    if (!this.el.paths.hidden) this.switches++;
  }

  explainAbyss() {
    this.abyssHint = 3.4;
  }

  // Each diver can scout a different route. Only an actual clear commits the crew.
  private trackTrial(g: Game, locked: boolean) {
    const { map, paths, options, gate } = this.el;
    const available = g.trials.length && !g.trials.some((r) => r.state === 'clear');
    if (!available || (this.detour && !g.trials.includes(this.detour))) {
      this.target = this.detour = undefined;
    }
    paths.hidden = locked || !available || !g.player.alive;
    map.classList.toggle('selectable', !paths.hidden);
    gate.hidden = true;
    options.hidden = true;
    if (g.liftOnline && !locked && g.depth < FLOORS && g.mode === 'play') {
      const { x, z } = g.plan.exit;
      const at = g.td?.screenOf(x, 3.95, z);
      if (at && at.x > 82 && at.x < innerWidth - 82 && at.y > 90 && at.y < innerHeight - 62) {
        gate.textContent = '↓  B' + (g.depth+1) + '  ↓\n' + themeFor(g.depth+1, g.seed).name;
        gate.style.color = '#86ffbe';
        gate.style.transform = `translate(${at.x}px,${at.y}px) translate(-50%,-100%)`;
        gate.hidden = false;
      }
    }
    const taps = this.switches;
    this.switches = 0;
    if (paths.hidden) return;
    if (taps) {
      const next = ((this.detour ? g.trials.indexOf(this.detour) + 1 : 0) + taps) % (g.trials.length + 1);
      this.detour = g.trials[next - 1];
      this.target = this.detour && g.trialTarget(this.detour);
      options.replaceChildren(...g.trials.map((r) => {
        const prize = TRIALS[r.trial];
        const row = h('<div><b></b><span></span></div>');
        row.firstElementChild!.textContent = prize.title;
        row.lastElementChild!.textContent = prize.text;
        if (r === this.detour) row.style.color = prize.color;
        return row;
      }));
    }
    const key = this.device === 'touch' ? 'TAP' : this.device === 'pad' ? 'D↑' : 'TAB';
    const action = !this.detour ? 'TRIALS' : this.detour === g.trials.at(-1) ? 'MAIN' : 'SWITCH';
    paths.textContent = key + ' · ' + action;
    options.hidden = !this.detour;
    // Preview a nearby trial on its door even if the main objective is selected.
    let nearest = 10;
    for (const room of g.trials) {
      const door = g.plan.doors[room.doors[0]];
      if (!door) continue;
      const x = (door.cx + 0.5) * CELL;
      const z = (door.cz + 0.5) * CELL;
      const distance = Math.hypot(x - g.player.x, z - g.player.z);
      if (distance >= nearest || !g.level.seen[g.level.idx(door.cx,door.cz)]) continue;
      const at = g.td?.screenOf(x, 2.1, z);
      if (!at || at.x < 76 || at.x > innerWidth - 76 || at.y < 84 || at.y > innerHeight - 64) continue;
      nearest = distance;
      const prize = TRIALS[room.trial];
      gate.textContent = prize.title + ' TRIAL\n' + prize.text;
      gate.style.color = prize.color;
      gate.style.transform = `translate(${at.x}px,${at.y}px) translate(-50%,-100%)`;
      gate.hidden = false;
    }
    return this.detour && TRIALS[this.detour.trial];
  }

  setUpright(on: boolean) {
    const home = on ? this.el.dock : this.el.arms;
    if (this.el.chips.parentElement !== home) home.appendChild(this.el.chips);
  }

  radio(who: string, text: string, dur: number) {
    this.el.radioWho.textContent = who;
    this.el.radioLine.textContent = text;
    this.el.radio.classList.toggle('self', who !== 'OPERATOR');
    this.el.radio.classList.add('on');
    this.radioT = dur + 0.5;
  }

  radioOff() {
    this.radioT = 0;
    this.el.radio.classList.remove('on');
  }

  event(e: GameEvent) {
    switch (e.type) {
      case 'banner':
        this.banners.push(e);
        break;
      case 'hit': {
        const m = this.el.hit;
        m.classList.remove('show', 'kill');
        void m.offsetWidth;
        m.classList.add('show');
        if (e.kill) {
          m.classList.add('kill');
          if (Math.random() < 0.3 && this.faceAnim !== 'hurt') this.setFace('grin', 0.9);
        }
        break;
      }
      case 'hurt': {
        const d = this.el.dmg;
        d.style.transform = `rotate(${-e.dir}rad)`;
        d.classList.remove('show');
        void d.offsetWidth;
        d.classList.add('show');
        this.setFace('hurt', 0.55);
        this.el.portrait.classList.add('hit');
        this.hitT = 0.16;
        break;
      }
      case 'chain': {
        const c = this.el.chain;
        c.classList.remove('bump');
        void c.offsetWidth;
        c.classList.add('bump');
        break;
      }
      case 'pickup': {
        const div = document.createElement('div');
        div.textContent = e.text;
        if (e.text.includes('IN SHRINE')) div.className='obol-gain';
        this.el.feed.appendChild(div);
        setTimeout(() => div.remove(), 2300);
        break;
      }
    }
  }

  private setFace(a: string, hold: number) {
    this.faceAnim = a;
    this.faceT = 0;
    this.faceHold = hold;
  }

  private updateCrew(g: Game) {
    const me = g.local;
    const placed: {x:number;y:number}[] = [];
    for (let i=0; i<this.tags.length; i++) {
      const {row,tag,ring} = this.tags[i];
      const p = g.players.find(v=>v.slot===i);
      tag.hidden = ring.hidden = true;
      row.hidden = !p || p === me;
      if (!p) continue;
      const down = !p.alive;
      const expired = down && p.downT >= BLEED;
      if (p !== me) {
        row.children[0].textContent = p.name;
        const ping = this.pingMs?.get(p.slot);
        const latency = row.children[2];
        const reading = ping === undefined ? '' : ping + 'ms';
        if (latency.textContent !== reading) latency.textContent = reading;
        row.children[1].textContent = expired ? 'OUT' : down ? Math.ceil(BLEED-p.downT)+'s' : String(Math.ceil(p.hp));
        row.style.setProperty('--life',String(down ? p.reviveT/REVIVE : p.hp/p.maxHp));
        row.classList.toggle('down',down);
      }
      if (expired) continue;
      const foot = g.td?.screenOf(p.x,0.04,p.z);
      if (!foot) continue;
      ring.hidden = false;
      ring.style.left = foot.x+'px';
      ring.style.top = foot.y+'px';
      ring.classList.toggle('down',down);
      ring.classList.toggle('self',p===me);
      if (p===me) continue;
      const head = g.td?.screenOf(p.x,down ? 1.1 : 2.3,p.z);
      if (!head) continue;
      for (const prev of placed) if (Math.abs(prev.x-head.x)<92 && Math.abs(prev.y-head.y)<18) head.y=prev.y-18;
      placed.push(head);
      tag.textContent = down ? '+ '+p.name+'  '+Math.ceil(BLEED-p.downT)+'s' : p.grabT > 0 ? 'HIT TAKO · FREE ' + p.name : p.name;
      tag.classList.toggle('down',down || p.grabT > 0);
      tag.hidden = false;
      tag.style.left = head.x+'px';
      tag.style.top = head.y+'px';
    }
    const out = !me.alive && me.downT >= BLEED;
    const rescue = g.players.find(p=>!p.alive && p.reviveT>0 && (p===me || Math.hypot(me.x-p.x,me.z-p.z)<REVIVE_RADIUS));
    const living = g.players.filter(p=>p.alive).length;
    const text = out ? 'OUT · BACK NEXT FLOOR' :
      rescue ? (rescue===me ? 'REVIVING' : 'REVIVING '+rescue.name) + ' · ' + (REVIVE-rescue.reviveT).toFixed(1)+' s' :
      !me.alive ? 'DOWNED · '+Math.ceil(BLEED-me.downT)+' s' :
      g.liftOnline && g.depth < FLOORS ? g.aboard+'/'+living+' ON LIFT' :
      g.players.some(p=>!p.alive && p.downT<BLEED) ? 'STAND BY A DOWNED DIVER FOR 3 s' : '';
    this.prompt.hidden = !text || g.mode!=='play';
    this.prompt.textContent = text;
  }

  update(g: Game, dt: number, target: boolean) {
    if (g.coop) this.updateCrew(g);
    const p = g.player;
    const el = this.el;
    el.floor.textContent = `B${g.depth}`;
    el.zone.textContent = `${g.theme.name}  ${g.depth}/${FLOORS}`;
    const hpk = Math.max(0, p.hp / p.maxHp);
    el.hpFill.style.width = `${hpk * 100}%`;
    el.hpLag.style.width = `${Math.max(0, this.lastHp / p.maxHp) * 100}%`;
    this.lastHp = p.hp;
    el.hpNum.textContent = String(Math.ceil(p.hp));
    el.arFill.style.width = `${Math.min(100, p.armor)}%`;
    el.arNum.textContent = String(Math.ceil(p.armor));
    el.vitals.classList.toggle('low', hpk < 0.3);
    el.dash.classList.toggle('ready', p.dashCd <= 0);
    equipBadge(this.slots[3].root,p.implants);
    const keys = this.device === 'pad' ? ['LB', 'RB', 'B', '↓'] : ['Q', 'E', 'F','C'];
    const cds = [Math.max(0, g.player.arcCd), Math.max(0, g.player.flareCd), 0, p.pactCd];
    const ks = [1 - cds[0] / ARC_CD, 1 - cds[1] / FLARE_CD, g.player.od, 1 - p.pactCd/pactDelay(p.implants)];
    this.slots.forEach((s, i) => {
      if (s.key.textContent !== keys[i]) s.key.textContent = keys[i];
      const t = i === 2 ? (ks[i] >= 1 ? '' : Math.floor(ks[i]*100)+'%') : cds[i] > 0 ? String(Math.ceil(cds[i])) : '';
      if (s.cdn.textContent !== t) s.cdn.textContent = t;
      const k = ks[i] >= 1 ? 1 : Math.floor(Math.max(0, ks[i]) * 400) / 400;
      if (k === s.k) return;
      s.k = k;
      s.root.style.setProperty('--k', String(k));
      s.root.classList.toggle('ready', k >= 1);
    });
    if (!this.charged && p.od >= 1) this.explainAbyss();
    if (this.charged && p.od < 1) this.abyssHint = 0;
    this.charged = p.od >= 1;
    this.abyssHint -= dt;
    el.abyss.hidden = this.abyssHint <= 0 || !p.alive;
    if (!el.abyss.hidden) {
      const key = this.device === 'touch' ? 'TAP' : keys[2];
      el.abyss.textContent = this.charged
        ? key + '  ·  ABYSS READY\nClear shots · 1.8s invulnerable · Zap up to 8 foes'
        : 'ABYSS  ·  ' + Math.floor(100*p.od) + '%  ·  Charge with kills, perfect rolls or urns\nClear shots · 1.8s invulnerable · Zap up to 8 foes';
    }
    el.score.textContent = String(g.score).padStart(6, '0');
    const chainOn = g.chain >= 2 && g.chainT > 0;
    el.chain.classList.toggle('on', chainOn);
    if (chainOn) {
      el.chainN.textContent = `×${g.chain}`;
      el.chainBar.style.width = `${(g.chainT / 2.8) * 100}%`;
    }
    el.boost.classList.toggle('on', !!g.player.boost);
    if (g.player.boost) {
      el.boostName.textContent = PICK_TEXT[g.player.boost];
      el.boostBar.style.width = `${(g.player.boostT / 12) * 100}%`;
      el.boost.style.setProperty('--bc', BOOST_CSS[g.player.boost]);
    }
    if (this.hitT > 0) {
      this.hitT -= dt;
      if (this.hitT <= 0) el.portrait.classList.remove('hit');
    }
    const gd = GUNS[p.gun];
    el.gunIdx.textContent = `0${GUN_ORDER.indexOf(p.gun) + 1}`;
    el.gunName.textContent = gd.name;
    const arm=armOf(p.gun);
    if (el.arms.dataset.arm !== p.gun) {
      el.arms.dataset.arm=p.gun;
      el.arms.style.setProperty('--weapon',arm?.tint??'var(--g)');
      el.arms.querySelector('.arm-art')!.innerHTML = arm ? mythIcon(arm.icon) : treasureIcon(GUN_ORDER.indexOf(p.gun));
    }
    const blade=p.gun==='glaive';
    el.mag.textContent = blade ? (p.swing===3 ? 'SPIN' : (p.swing+1)+'/3') : String(p.mag[p.gun]);
    const res = p.reserve(p.gun);
    el.res.textContent = blade ? '' : res === Infinity ? '∞' : String(res);
    el.arms.classList.toggle('empty', p.mag[p.gun] === 0);
    el.reloading.textContent = p.gunState === 'reload' ? (arm ? 'RECHARGING' : 'RELOADING')
      : blade ? (p.swing===2?'SPIN READY':p.swing===3?'CUTS SHOTS':'COMBO')
      : arm?.id==='sun' ? 'DOUBLE BURST' : arm?.id==='moon' ? 'RETURNS' : p.mag[p.gun]===0 && res===0 ? 'NO AMMO' : '';
    for (const c of Array.from(el.chips.children) as HTMLElement[]) {
      const gid = c.dataset.gun as keyof typeof GUNS;
      c.classList.toggle('own', p.guns.has(gid));
      c.classList.toggle('none', !p.guns.has(gid));
      c.hidden = !p.guns.has(gid);
      c.classList.toggle('on', p.gun === gid);
    }
    el.cross.classList.toggle('target', target);
    const lock = g.lockInfo();
    const bossOn = !!g.boss?.alive && g.boss.awake;
    const trial = this.trackTrial(g, !!lock || bossOn);
    const task = !p.alive && g.coop ? (p.downT < BLEED ? 'Wait for rescue' : 'Rejoin at next floor')
      : bossOn ? 'Defeat ' + guardianName(g.depth)
      : lock?.hold ? (lock.hold.inside ? 'Hold the ring' : 'Enter the ring')
      : lock && g.courier?.alive && g.courier.awake ? 'Stop the key courier'
      : lock ? (lock.left ? 'Clear the room' : 'Prepare for next wave')
      : trial ? 'Find ' + trial.title + ' trial'
      : g.liftOnline && g.coop && g.depth < FLOORS ? 'Gather at the lift' : g.objective;
    if (trial) el.zone.textContent = 'OPTIONAL · ' + trial.text.toUpperCase();
    el.obj.textContent = task.toUpperCase();
    el.patrol.textContent = 'SAVED ' + rescued(g.depth, g.liftOnline) + '/3';
    if (lock && !bossOn) {
      el.lock.classList.add('on');
      const blitz = g.blitzLeft();
      const foes = `${lock.left} HOSTILE${lock.left === 1 ? '' : 'S'}`;
      if (lock.hold) el.lock.textContent = `${lock.hold.label}  ·  ${Math.floor(lock.hold.k * 100)}%  ·  ${lock.hold.inside ? foes : 'GET BACK IN THE RING'}`;
      else el.lock.textContent = `LOCKDOWN  ·  WAVE ${lock.wave}/${lock.waves}  ·  ${foes}${blitz > 0 ? `  ·  BLITZ ${Math.ceil(blitz)} S` : ''}`;
      el.lock.classList.toggle('hurry', lock.hold ? !lock.hold.inside : blitz > 0 && blitz < 8);
    } else el.lock.classList.remove('on');
    const b = g.boss;
    const champ = bossOn ? null : g.foes.find((f) => f.champion && f.alive && f.state !== 'spawn' && f.awake);
    el.boss.classList.toggle('on', bossOn || !!champ);
    const big = bossOn ? b : champ;
    if (big) {
      const k = Math.max(0, big.hp / big.maxHp);
      el.bossFill.style.width = `${k * 100}%`;
      el.bossName.textContent = bossOn ? guardianName(g.depth).toUpperCase() : `CHAMPION  ${big.kind.toUpperCase()}`;
      if (big.poseidon && big.state === 'attack') {
        if (big.pattern === 'trident' && big.t < 1.2) el.bossName.textContent += '  ·  DODGE THE MARKS';
        if (big.pattern === 'tide' && big.t < 1.9) el.bossName.textContent += '  ·  FIND THE GAP';
      }
      if (big.talos && big.state === 'attack') {
        if (big.pattern === 'hammer' && big.t < 1.3) el.bossName.textContent += '  ·  DODGE THE MARKS';
        if (big.pattern === 'rush' && big.t < 1.4) el.bossName.textContent += '  ·  SIDESTEP';
        if (big.pattern === 'furnace') el.bossName.textContent += '  ·  FIND THE GAP';
        if (big.pattern === 'slag') el.bossName.textContent += '  ·  KEEP MOVING';
        if (big.pattern === 'forge') el.bossName.textContent += '  ·  AVOID THE CROSS';
      }
      el.bossPct.textContent = `${Math.ceil(k * 100)}%`;
    }
    if (this.radioT > 0) {
      this.radioT -= dt;
      if (this.radioT <= 0) el.radio.classList.remove('on');
    }
    this.bannerT -= dt;
    if (this.bannerT <= 0 && this.banners.length) {
      const e = this.banners.shift()!;
      const bn = el.banner;
      (bn.querySelector('.title') as HTMLElement).textContent = e.title;
      (bn.querySelector('.sub') as HTMLElement).textContent = e.sub ?? '';
      bn.className = 'banner ' + e.tone + (lock || bossOn ? ' combat' : '');
      void bn.offsetWidth;
      bn.classList.add('show');
      this.bannerT = this.banners.length ? 1.4 : 2.0;
    }
    this.updateGrab(g);
    this.drawEelLock(g);
    this.drawFace(g, dt);
    this.drawRadar(g, lock, dt);
  }

  private updateGrab(g: Game) {
    const p = g.local;
    const el = this.el.grab;
    el.hidden = p.grabT <= 0 || !p.alive || g.mode !== 'play';
    if (el.hidden) return;
    const delay = Math.max(0, GRAB_LOCK - p.grabT, p.dashCd);
    const button = this.device === 'touch' ? 'TAP ROLL' : this.device === 'pad' ? 'PRESS A' : 'SPACE';
    el.classList.toggle('escape', delay <= 0);
    el.textContent = delay > 0
      ? 'GRABBED  ·  ROLL IN ' + (Math.ceil(delay * 10) / 10).toFixed(1) + 's'
      : button + '  ·  ROLL FREE';
  }

  private drawEelLock(g: Game) {
    const el = this.el.eelLock;
    const f = g.td && g.mode === 'play' ? g.eelTarget() : null;
    const at = f && g.td?.screenOf(f.x, f.cy, f.z);
    el.hidden = !at;
    if (!at || !f || !g.td) return;
    const edge = g.td.screenOf(f.x + f.radius, f.cy, f.z);
    const width = Math.max(32, 2 * Math.abs((edge?.x ?? at.x) - at.x) + 26);
    el.style.width = width + 'px';
    el.style.transform = `translate(${at.x}px,${at.y}px) translate(-50%,-42%)`;
    el.classList.toggle('bite', g.canBite(f));
  }

  private drawFace(g: Game, dt: number) {
    const id = g.player.diver;
    if (id !== this.portraitId) {
      this.portraitId = id;
      this.el.portrait.querySelector('svg')?.remove();
      this.face.canvas.style.display = id === 'hero' ? '' : 'none';
      if (id !== 'hero') this.el.portrait.insertAdjacentHTML('beforeend', emblem(id));
    }
    if (id !== 'hero') return;
    const F = this.faces;
    if (!F) return;
    const p = g.player;
    this.faceT += dt;
    this.faceHold -= dt;
    if (this.faceHold <= 0) {
      const want = p.hp < p.maxHp * 0.3 ? 'low' : 'idle';
      if (this.faceAnim !== want) this.setFace(want, 0);
    }
    const frames = F.anims[this.faceAnim] ?? F.anims.idle;
    let i: number;
    if (this.faceAnim === 'idle' || this.faceAnim === 'low') {
      const cyc = this.faceT * (this.faceAnim === 'low' ? 3 : 1.6);
      i = Math.floor(cyc) % frames.length;
    } else i = Math.min(frames.length - 1, Math.floor(this.faceT * 12));
    const idx = frames[i];
    const c = this.face;
    const s = F.cell;
    c.clearRect(0, 0, 160, 160);
    c.drawImage(F.image, (idx % F.cols) * s, Math.floor(idx / F.cols) * s, s, s, 0, 0, 160, 160);
    if (!p.alive) {
      c.fillStyle = 'rgba(255,60,80,0.35)';
      c.fillRect(0, 0, 160, 160);
    }
  }

  private drawRadar(g: Game, lock: ReturnType<Game['lockInfo']>, dt: number) {
    const cv = this.radar.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = Math.round(this.radarCss * dpr);
    if (size !== this.radarSize && size > 0) {
      cv.width = cv.height = size;
      this.radarSize = size;
    }
    const c = this.radar;
    const S = this.radarSize;
    if (!S) return;
    const lv = g.level;
    const p = g.player;
    const range = 22;
    const k = S / 2 / range;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, S, S);
    c.save();
    c.translate(S / 2, S / 2);
    c.scale(k, k);
    c.translate(-p.x, -p.z);
    const cx0 = Math.floor((p.x - range * 1.5) / CELL);
    const cx1 = Math.floor((p.x + range * 1.5) / CELL);
    const cz0 = Math.floor((p.z - range * 1.5) / CELL);
    const cz1 = Math.floor((p.z + range * 1.5) / CELL);
    c.fillStyle = 'rgba(134,255,190,0.10)';
    for (let z = cz0; z <= cz1; z++) {
      for (let x = cx0; x <= cx1; x++) {
        if (!lv.inBounds(x, z)) continue;
        const q = lv.idx(x, z);
        if (!lv.seen[q]) continue;
        const cl = lv.cell[q];
        if (cl === C.Open || cl === C.Door) c.fillRect(x * CELL, z * CELL, CELL + 0.05, CELL + 0.05);
        else if (cl === C.Block) {
          c.fillStyle = 'rgba(134,255,190,0.22)';
          c.fillRect(x * CELL + 0.3, z * CELL + 0.3, CELL - 0.6, CELL - 0.6);
          c.fillStyle = 'rgba(134,255,190,0.10)';
        }
      }
    }
    c.strokeStyle = 'rgba(134,255,190,0.75)';
    c.lineWidth = 1.2 / k;
    c.beginPath();
    const solid = (xx: number, zz: number) => !lv.inBounds(xx, zz) || lv.cell[lv.idx(xx, zz)] === C.Solid;
    for (let z = cz0; z <= cz1; z++) {
      for (let x = cx0; x <= cx1; x++) {
        if (!lv.inBounds(x, z)) continue;
        const q = lv.idx(x, z);
        if (!lv.seen[q] || !(lv.cell[q] === C.Open || lv.cell[q] === C.Door)) continue;
        if (solid(x - 1, z)) {
          c.moveTo(x * CELL, z * CELL);
          c.lineTo(x * CELL, (z + 1) * CELL);
        }
        if (solid(x + 1, z)) {
          c.moveTo((x + 1) * CELL, z * CELL);
          c.lineTo((x + 1) * CELL, (z + 1) * CELL);
        }
        if (solid(x, z - 1)) {
          c.moveTo(x * CELL, z * CELL);
          c.lineTo((x + 1) * CELL, z * CELL);
        }
        if (solid(x, z + 1)) {
          c.moveTo(x * CELL, (z + 1) * CELL);
          c.lineTo((x + 1) * CELL, (z + 1) * CELL);
        }
      }
    }
    c.stroke();
    for (const d of g.plan.doors) {
      if (!lv.seen[lv.idx(d.cx, d.cz)]) continue;
      const lift = (d as { lift?: string }).lift;
      c.fillStyle = lift === 'exit' ? (d.locked ? 'rgba(255,84,104,0.9)' : '#86ffbe') : d.locked ? '#ff5468' : d.open > 0.5 ? 'rgba(255,181,77,0.4)' : '#ffb54d';
      const mx = (d.cx + 0.5) * CELL;
      const mz = (d.cz + 0.5) * CELL;
      if (d.axis === 'x') c.fillRect(d.cx * CELL, mz - 0.25, CELL, 0.5);
      else c.fillRect(mx - 0.25, d.cz * CELL, 0.5, CELL);
    }
    for (const f of g.foes) {
      if (!f.alive || f.state === 'spawn') continue;
      if (!f.awake && !lv.seen[lv.idxAt(f.x, f.z)]) continue;
      if (Math.abs(f.x - p.x) > range * 1.5 || Math.abs(f.z - p.z) > range * 1.5) continue;
      c.fillStyle = f.awake ? (f.kind === 'matriarch' ? '#ff5468' : '#ff6a7a') : 'rgba(255,106,122,0.45)';
      const r = f.kind === 'matriarch' ? 1.4 : f.kind === 'ox' ? 0.9 : 0.6;
      c.beginPath();
      c.arc(f.x, f.z, r, 0, Math.PI * 2);
      c.fill();
    }
    const room = lock ? g.plan.rooms.find(r => r.state === 'locked') : undefined;
    // If the remaining enemies are behind cover, guide the player around it.
    // Do not draw an arrow into a live exchange or expose a hidden foe.
    const remaining = room && lock && lock.left <= 3 && !room.hold && room.kind !== 'boss'
      ? g.foes.filter(f => f.room === room.id && f.alive && !f.hidden && f.state !== 'spawn') : [];
    const hunt = remaining.length > 0 && !remaining.some(f =>
      Math.hypot(f.x - p.x, f.z - p.z) < 9 && lv.los(p.x, 1.15, p.z, f.x, 1.15, f.z));
    const marks = room
      ? room.hold ? [{...room.hold, col:'#ffb54d'}]
        : hunt ? remaining.map(f => ({x:f.x, z:f.z, col:f.courier ? '#f070ff' : '#ff727d'}))
        : g.markers().filter(m => g.level.regionAt(m.x, m.z) === room.id)
      : this.target ? [this.target] : g.markers();
    let visible = false;
    const guide = this.el.guide.style;
    const guideToRoom = !!room && ((lock?.hold && !lock.hold.inside) || hunt);
    const goals = !lock || guideToRoom ? marks.filter(m => !m.optional) : [];
    const path = this.route.to(g.plan, p, goals, g.breakage, room?.id);
    if (path.length) {
      // Project the next step onto the floor so the cue turns at corners.
      // Avoid the diver silhouette, boss fights and the middle of a firefight.
      const step = path.find(q => Math.hypot(q.x - p.x, q.z - p.z) >= 2.7) ?? path.at(-1);
      if (step && p.alive && g.td && g.mode === 'play' && !p.target && !(g.boss?.alive && g.boss.awake)) {
        const d = Math.hypot(step.x - p.x, step.z - p.z);
        const ahead = 2.85 / Math.max(0.01, d);
        const origin = g.td.screenOf(p.x, 0.15, p.z);
        const at = g.td.screenOf(p.x + (step.x - p.x) * ahead, 0.15, p.z + (step.z - p.z) * ahead);
        if (origin && at && d > 1.35) {
          const dx = at.x - origin.x, dy = origin.y - at.y;
          const angle = Math.atan2(dx, dy);
          const radius = Math.hypot(dx,dy);
          const k = 1 - Math.exp(-dt * 10);
          if (this.heading === undefined || this.guideAlpha < 0.03) {
            this.heading = angle;
            this.guideRadius = radius;
          }
          // Follow the shortest arc even when the bearing crosses due south.
          const turn = angle - this.heading;
          this.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
          this.guideRadius += (radius - this.guideRadius) * k;
          const x = origin.x + Math.sin(this.heading) * this.guideRadius;
          const y = origin.y - Math.cos(this.heading) * this.guideRadius;
          guide.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${this.heading}rad)`;
          visible = true;
        }
      }
      c.beginPath();
      c.moveTo(p.x,p.z);
      for (const q of path) {
        c.lineTo(q.x,q.z);
        if (Math.max(Math.abs(q.x-p.x),Math.abs(q.z-p.z)) > range) break;
      }
      c.lineWidth = 1.7 * dpr / k;
      c.strokeStyle = '#ffda83';
      c.setLineDash([3 * dpr / k, 2 * dpr / k]);
      c.stroke();
    }
    this.guideAlpha += (Number(visible) - this.guideAlpha) * (1 - Math.exp(-dt * 16));
    guide.opacity = String(this.guideAlpha);
    guide.visibility = this.guideAlpha < 0.025 ? 'hidden' : 'visible';
    c.restore();
    const rim = S * 0.455;
    const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 180);
    if (g.coop) for (const mate of g.players) {
      if (mate !== p && mate.downT < BLEED) marks.push({x:mate.x,z:mate.z,col:mate.alive ? DIVER_COLORS[mate.slot] : '#ff5468'});
    }
    for (const m of marks) {
      let sx = (m.x - p.x) * k;
      let sy = (m.z - p.z) * k;
      const d = Math.hypot(sx, sy);
      const off = d > rim;
      if (off) {
        sx *= rim / d;
        sy *= rim / d;
      }
      c.save();
      c.translate(S / 2 + sx, S / 2 + sy);
      c.fillStyle = m.col;
      c.globalAlpha = pulse;
      const u = (off ? 3.2 : 4.2) * dpr;
      c.beginPath();
      if (off) {
        c.rotate(Math.atan2(sy, sx));
        c.moveTo(u * 1.5, 0);
        c.lineTo(-u, u);
        c.lineTo(-u, -u);
      } else {
        c.moveTo(0, -u);
        c.lineTo(u, 0);
        c.lineTo(0, u);
        c.lineTo(-u, 0);
      }
      c.closePath();
      c.fill();
      c.restore();
    }
    c.save();
    c.translate(S/2, S/2);
    // Only the map marker is damped. Combat still uses the player's immediate aim.
    this.radarHeading ??= p.yaw;
    const delta = p.yaw - this.radarHeading;
    this.radarHeading += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 16));
    c.rotate(-this.radarHeading);
    c.translate(-S/2, -S/2);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.moveTo(S / 2, S / 2 - 6 * dpr);
    c.lineTo(S / 2 + 4.5 * dpr, S / 2 + 5 * dpr);
    c.lineTo(S / 2, S / 2 + 2.5 * dpr);
    c.lineTo(S / 2 - 4.5 * dpr, S / 2 + 5 * dpr);
    c.closePath();
    c.fill();
    c.restore();
    c.strokeStyle = 'rgba(134,255,190,0.12)';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(S / 2, S / 2, S * 0.25, 0, Math.PI * 2);
    c.stroke();
  }
}
