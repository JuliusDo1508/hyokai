import { LOG, MISSION, PATROL, rescued } from '../data/story';
import { bank, obols, shrineButton, ShrineMenu } from './shrine';
import { VOWS, type Ranks } from '../game/shrine';
import { armoryCards, startingArm, chooseArm } from './armory';
import { mythIcon, treasureIcon } from './mythArt';
import { ARMS, blessing, armOf, pactOf, runeOf, secondPact, draftKind, newArm, pactDelay } from '../data/myths';
import { readLog } from '../game/diveLog';
import { chooseDiver, picker, gift, selected } from './divers';
import { GUNS, type GunId, IMPLANTS, RELICS, TRIALS, type ImplantDef } from '../data/defs';
import { saveSettings, type Settings } from '../input/input';

export type ScreenId = 'coop' | 'loading' | 'title' | 'pause' | 'shrine' | 'armory' | 'settings' | 'howto' | 'implant' | 'dead' | 'won';

const h = (html: string) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
};

const btn = (label: string, act: string) => `<div class="btn" data-act="${act}"><span>${label}</span><i></i></div>`;

const MARK = `<svg class="emblem" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2"><path d="M24 3l18 10.5v21L24 45 6 34.5v-21z"/><path d="M24 12v17"/><path d="M18 23l6 6 6-6"/><path d="M13 36c4-3 7 3 11 0s7 3 11 0"/></svg>`;
const WORD = `<div class="wordmark">${MARK}<span>HYŌKAI</span></div>`;

function icon(id: string) {
  const art = blessing(id);
  if (art) return mythIcon(art.icon);
  const relic = RELICS.findIndex(r=>r.id===id);
  if (relic>=0) return treasureIcon(4+relic);
  const upgrade = [...IMPLANTS,...Object.values(TRIALS)].findIndex(u=>u.id===id);
  return upgrade<0 ? treasureIcon(15) : treasureIcon(upgrade,true);
}

interface Row {
  label: HTMLElement;
  adjust: (dir: number) => void;
}

export interface RunStats {
  chain: number;
  score: number;
  kills: number;
  shots: number;
  hits: number;
  time: number;
  damage: number;
  floors: number;
}

export class Screens {
  current: ScreenId | null = null;
  private shrine: ShrineMenu;
  private earned = 0;
  private els = new Map<ScreenId, HTMLElement>();
  private focus = 0;
  private back: ScreenId | null = null;
  private rows: Row[] = [];
  private padPrev: boolean[] = [];
  private padRepeat = 0;
  private shownAt = 0;
  onAct: (act: string) => void = () => {};
  onSettings: (s: Settings) => void = () => {};
  onSound: (name: string) => void = () => {};
  private implantPick: ((id: string) => void) | null = null;

  constructor(
    private settings: Settings,
    titleArt: string,
    private readonly topdown = true,
  ) {
    this.add(
      'loading',
      `<div class="screen" id="loading">${WORD}<div class="bar panel"><i style="width:0%"></i></div><div class="what">LOADING</div></div>`,
    );
    this.add(
      'title',
      `<div class="screen" id="title">
        <div class="art" style="background-image:url('${titleArt}')"></div><div class="shade"></div><div class="grain"></div>
        <div class="logo">${WORD}<div class="line">NINE FLOORS  ·  THREE MISSING  ·  ONE WAY HOME</div><div class="premise">${MISSION}</div></div>
        ${picker()}
        <div class="menu">${btn('DESCEND', 'start')}${btn('SHRINE','shrine')}${btn('CO-OP', 'coop')}${btn('ARMORY','armory')}${btn('SETTINGS', 'settings')}${btn('HOW TO PLAY', 'howto')}</div>
        <div class="hint">Break the lockdowns, find the lift, dive deeper. Every floor is new.</div>
        <div class="credit">A reskin of <a href="https://github.com/kevintngo/hollowcore" target="_blank" rel="noopener">Hollowcore</a> by Kevin Ngo · MIT</div>
      </div>`,
    );
    this.add('shrine',
      `<div class="screen" id="shrine">
        <div class="shrine-panel">
          <div class="shrine-head">
            <div><div class="shrine-save"></div><h2>THE TIDE SHRINE</h2></div>
            <div class="shrine-balance"></div>
          </div>
          <div class="shrine-guide">First kill +1 · Room +1 · First trial per floor +1 extra · Guardian +5</div>
          <div class="vows"></div>
          <div class="shrine-foot"><div class="shrine-info" role="status"></div>${btn('BACK','back')}</div>
        </div>
      </div>`);
    this.shrine = new ShrineMenu(this.get('shrine'));
    this.add(
      'armory',
      `<div class="screen" id="armory"><div class="eyebrow">PERMANENT UNLOCKS</div>
        <h2 class="head">THE ARMORY</h2>
        <p class="arm-hint">Choose a starting weapon. Unlock more on B3, B5 and B8.</p>
        <div class="cards"></div><div class="menu">${btn('BACK','back')}</div></div>`,
    );
    this.add(
      'pause',
      `<div class="screen" id="pause"><div class="eyebrow">RUN HELD</div><h2 class="head">PAUSED</h2><div class="loadout"></div>
        <div class="pause-gift"></div><div class="dive-guide"></div>
        <div class="abyss-note"><strong>ABYSS</strong> Clear enemy shots · 1.8s invulnerability · Chain lightning to 8 foes<br>Charge with kills, perfect rolls and shattered urns.</div>
        <div class="menu">${btn('RESUME', 'resume')}${btn('SETTINGS', 'settings')}${btn('HOW TO PLAY', 'howto')}${btn('QUIT TO TITLE', 'quit')}</div></div>`,
    );
    this.add('settings', `<div class="screen" id="settings"><h2 class="head">SETTINGS</h2><div class="settings"></div><div class="menu">${btn('BACK', 'back')}</div></div>`);
    const controls = this.topdown
      ? `<span>TOUCH</span><span>Left thumb: move. Right thumb: drag to aim and fire.</span>
          <span></span><span>ROLL dodges · EEL, FLARE and ABYSS cast · tap the gun panel to reload, its numbers to swap guns</span>
          <span class="kb">KEYBOARD</span><span class="kb">WASD move · aim with the mouse · click fire · Shift, Space or right click roll</span>
          <span class="kb"></span><span class="kb">Q eel · E flare · F abyss · C pact · R reload · 1–7 or wheel swap · Esc pause</span>
          <span class="kb">GAMEPAD</span><span class="kb">Left stick move · right stick aim · RT fire · A or LT roll · X reload · Y swap</span>
          <span class="kb"></span><span class="kb">LB eel · RB flare · B abyss · D-pad down pact · Start pause</span>`
      : `<span>TOUCH</span><span>Left thumb: move. Right side: drag to look. FIRE: hold to shoot.</span>
          <span></span><span>ROLL dodges · EEL, FLARE and ABYSS cast · tap the gun panel to reload, its numbers to swap guns</span>
          <span class="kb">KEYBOARD</span><span class="kb">WASD move · mouse look · click fire · Shift or Space roll</span>
          <span class="kb"></span><span class="kb">Q eel · E flare · F abyss · C pact · R reload · 1–7 or wheel swap · Esc pause</span>
          <span class="kb">GAMEPAD</span><span class="kb">Sticks move and look · RT fire · A or LT roll · X reload · Y swap</span>
          <span class="kb"></span><span class="kb">LB eel · RB flare · B abyss · D-pad down pact · Start pause</span>`;
    this.add(
      'howto',
      `<div class="screen" id="howto"><h2 class="head">HOW TO PLAY</h2>
        <div class="howto">
          <span>MISSION</span><span>${MISSION} Take Kai, Reef or Pearl into the ruins. Defeat each guardian to send a soldier back through the rift. Follow the gold line home.</span>
          ${controls}
          <span>FIGHT</span><span>Enemy rounds are slow and bright: move through the gaps in a pattern.</span>
          <span></span><span>Roll through an incoming shot at the last moment for +12% ABYSS and a faster next roll.</span>
          <span></span><span>Pillars stop rounds, yours and theirs. Crates and racks do too, until they break. Red drums go up.</span>
          <span>SPELLS</span><span>EEL chains lightning through a pack. FLARE sets the floor alight where it lands.</span>
          <span>ABYSS</span><span>Kills, perfect rolls and broken urns charge it. At 100%, clear all enemy shots, become invulnerable for 1.8 seconds and chain lightning through up to eight enemies.</span>
          <span>PACT</span><span>After B1, choose Aegis, Whirlpool or Sunbird. Use C, D-pad down or tap its icon. Add a finishing rune after B3, then bind a second power or echo your first after B6.</span>
          <span>SHRINE</span><span>Earn Obols by clearing rooms. You keep them after death. Spend them at the Tide Shrine for permanent upgrades on new dives. A retry keeps your previous build.</span>
          <span>ARMORY</span><span>B3 Tideglaive · B5 Sunfall · B8 Moonring. Reach a milestone to wield its weapon and keep it as a starting option. See the Armory on the title screen.</span>
          <span>THE DESCENT</span><span>Nine floors, new every descent. A sealed room opens when its waves are down.</span>
          <span></span><span>Lightning marks your EEL target. Fangs mean Reef is in bite range. Follow the gold sonar route to the next objective. North stays up. Clear the lift room and gather your crew at the lift.</span>
          <span></span><span>Stand in a ring to charge it. Press Tab or tap the radar to track a trial. The first trial you clear grants its prize to the whole crew.</span>
          <span></span><span>Every zone bites: water carries your eel charge, trains still run the rails, racks surge, tanks heal, cryo pods freeze, vents flare. It all hurts them too.</span>
          <span></span><span>Floors 3, 6 and 9 hold a trench guardian.</span>
          <span></span><span>Clear a lockdown on each non-boss floor for a relic. Pair relics for bonuses. Smash urns to charge ABYSS. Choose a pact upgrade or implant at each lift.</span>
        </div>
        <div class="menu">${btn('BACK', 'back')}</div></div>`,
    );
    this.add(
      'implant',
      `<div class="screen" id="implant"><div class="eyebrow what"></div><h2 class="head">CHOOSE AN IMPLANT</h2>
        <div class="offering-pay"></div><div class="draft-hint"></div><div class="cards"></div><div class="draft-after"></div><div class="field-log"></div></div>`,
    );
    this.add(
      'dead',
      `<div class="screen" id="dead"><div class="eyebrow red">RIFT CLOSED</div><h2 class="head big red">SIGNAL LOST</h2>
        <div class="stats"></div>
        <div class="menu">${btn('RETRY THIS FLOOR', 'retry')}${btn('NEW DESCENT', 'new')}${btn('SHRINE','shrine')}${btn('TITLE', 'title')}</div></div>`,
    );
    this.add(
      'won',
      `<div class="screen" id="won"><div class="eyebrow">HOKKAIDO  ·  04:17:07</div><h2 class="head big">BACK HOME</h2>
        <div class="homecoming">Two tugs. Kai breaks the surface. Aki, Ren and Sora haul him aboard. The pilot swears he was gone for seven seconds.</div>
        <div class="stats"></div>
        <div class="menu">${btn('NEW DESCENT', 'new')}${btn('SHRINE','shrine')}${btn('TITLE', 'title')}</div></div>`,
    );
    this.add('coop', '<div class="screen" id="coop" tabindex="-1"></div>');
    this.buildSettings();

    window.addEventListener('keydown', (e) => {
      if (this.current === 'coop') {
        if (e.key === 'Escape' && !this.get('coop').contains(e.target as Node)) this.onAct('title');
        return;
      }
      if (!this.current || this.current === 'loading') return;
      const k = e.code;
      if (k === 'ArrowDown' || k === 'KeyS') this.move(1, 0);
      else if (k === 'ArrowUp' || k === 'KeyW') this.move(-1, 0);
      else if (k === 'ArrowLeft' || k === 'KeyA') this.move(0, -1);
      else if (k === 'ArrowRight' || k === 'KeyD') this.move(0, 1);
      else if (k === 'Enter' || k === 'Space' || k === 'NumpadEnter') { if (!e.repeat) this.activate(); }
      else if (k === 'Escape' || k === 'Backspace') this.cancel();
      else if (this.current === 'implant' && /^Digit[1-3]$/.test(k)) this.pickCard(Number(k.slice(5)) - 1);
      else return;
      e.preventDefault();
    });
  }

  private add(id: ScreenId, html: string) {
    const el = h(html);
    document.body.appendChild(el);
    this.els.set(id, el);
    el.addEventListener('click', (e) => {
      const diver = (e.target as HTMLElement).closest<HTMLElement>('[data-diver]');
      if (diver?.dataset.diver) {
        chooseDiver(diver.dataset.diver);
        if (id === 'title') this.onSound('ui_tap');
        return;
      }
      const b = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!b || !el.contains(b)) return;
      this.choose(b);
    });
    el.addEventListener('pointermove', (e) => {
      const b = (e.target as HTMLElement).closest('.btn, .card') as HTMLElement | null;
      if (!b) return;
      const i = this.items().indexOf(b);
      if (i >= 0 && i !== this.focus) {
        this.focus = i;
        this.paint();
      }
    });
  }

  get(id: ScreenId) {
    return this.els.get(id)!;
  }

  show(id: ScreenId | null, back: ScreenId | null = null) {
    for (const [k, el] of this.els) el.classList.toggle('on', k === id);
    this.current = id;
    if (id === 'shrine') this.shrine.open();
    if (id === 'title' || id === 'dead' || id === 'won') shrineButton(this.get(id));
    if (id === 'armory') this.get(id).querySelector('.cards')!.innerHTML = armoryCards();
    if (id === 'title') {
      const label = this.get(id).querySelector('[data-act=armory] span')!;
      const best = readLog().depth, arm = startingArm();
      const accessible = ARMS.filter(a=>a.at <= best).length;
      label.innerHTML = 'ARMORY <small>'+(arm==='hornet' ? (accessible+1)+'/4' : GUNS[arm].name)+'</small>';
    }
    this.back = back;
    this.focus = 0;
    this.shownAt = performance.now();
    this.paint();
  }

  loading(p: number, what: string) {
    const el = this.get('loading');
    (el.querySelector('.bar i') as HTMLElement).style.width = `${Math.round(p * 100)}%`;
    (el.querySelector('.what') as HTMLElement).textContent = what;
  }

  earnings(value:number) {
    this.earned=value;
    this.get('implant').querySelector('.offering-pay')!.textContent=value ? '+'+obols(value)+' THIS DIVE  ·  '+bank.read().balance+' AT SHRINE' : '';
  }

  loadout(levels: Record<string, number>, id = selected, depth = 1, gun: GunId = 'hornet', vows?:Ranks, spent=0, liftOnline=false) {
    const arm=armOf(gun), power=pactOf(levels), rune=runeOf(levels), twin=secondPact(levels);
    const next = ['', 'B2  ·  Choose your pact', 'B3  ·  Claim Tideglaive', 'B4  ·  Bind a rune', 'B5  ·  Claim Sunfall', 'B6  ·  Face Talos', 'B7  ·  Ascend your pact', 'B8  ·  Claim Moonring', 'B9  ·  Face the Kraken Queen'];
    const guide = this.get('pause').querySelector('.dive-guide')!;
    const permanent = VOWS.filter(v=>vows?.[v.id]).map(v=>v.id==='breath' ? (spent?'Last Breath used':'Last Breath ready') : v.effect(vows![v.id]));
    const wallet = bank.read();
    const line = '<b>SHRINE</b> '+obols(wallet.balance)+' (+'+this.earned+' this dive)'+(permanent.length?' · '+permanent.join(' · '):'');
    const saved = rescued(depth,liftOnline);
    const mission = '<b>PATROL</b> ' + saved + '/3 safe' + (saved < PATROL.length ? ' · Find ' + PATROL[saved] + ' on B' + (saved+1)*3 : ' · Return to Hokkaido');
    guide.innerHTML = [mission, '<b>SGT. MIZUNO</b> ' + LOG[depth], line, arm ? '<b>'+GUNS[gun].name+'</b> '+arm.text : '',
      power ? '<b>'+power.name+(levels.echo?' ×2':'')+'</b> '+power.text : '',
      twin ? '<b>'+twin.name+'</b> '+twin.text : '',
      rune ? '<b>'+rune.name+'</b> '+rune.text : '',
      next[depth] ? '<b>NEXT</b> '+next[depth] : ''].filter(Boolean).map(s=>'<div>'+s+'</div>').join('');
    this.get('pause').querySelector('.pause-gift')!.innerHTML = gift(id);
    const all: ImplantDef[] = [...RELICS, ...IMPLANTS,...Object.values(TRIALS)];
    this.get('pause').querySelector('.loadout')!.innerHTML = all.filter(c => levels[c.id]).map(c => {
      const active = c.pair && levels[c.pair];
      const rank = levels[c.id] > 1 ? ' ×' + levels[c.id] : '';
      return `<span class="${active ? 'paired' : ''}" title="${c.text} ${active ? c.synergy : ''}">${icon(c.id)}${c.name}${rank}${active ? ' ◆' : ''}</span>`;
    }).join('');
  }

  implant(choices: ImplantDef[], levels: Record<string, number>, floor: number, pick: (id: string) => void) {
    const el = this.get('implant');
    el.classList.remove('picked');
    const relic = RELICS.includes(choices[0]);
    const draft = draftKind(choices[0].id);
    const power = pactOf(levels);
    const upcoming = newArm(floor);
    el.classList.toggle('pact-draft', !!draft);
    el.classList.toggle('relic', relic);
    el.querySelector('.head')!.textContent = draft==='pact' ? 'CHOOSE A PACT' : draft==='rune' ? 'BIND A RUNE' : draft==='ascend' ? 'ASCEND YOUR PACT' : relic ? 'CHOOSE A RELIC' : 'CHOOSE AN IMPLANT';
    const use = document.body.classList.contains('touch') ? 'Tap your new power' : 'C or D-pad down';
    el.querySelector('.draft-hint')!.textContent = draft==='pact' ? use+'  ·  '+pactDelay(levels).toFixed(1).replace(/\.0$/,'')+'s cooldown  ·  This dive'
      : draft==='rune' ? 'Add a finishing effect to '+power?.name+'. It triggers each time your pact ends.'
      : draft==='ascend' ? 'Keep '+power?.name+' and '+runeOf(levels)?.name+'. Strengthen the same cast.'
      : '';
    el.querySelector('.field-log')!.textContent = relic ? '' : 'MIZUNO  /  B'+floor+'   “'+LOG[floor]+'”';
    el.querySelector('.draft-after')!.textContent = !relic && upcoming ? 'B'+floor+'  ·  '+GUNS[upcoming.id].name+'    /    '+upcoming.text : '';
    el.querySelector('.what')!.textContent = relic ? `TEMPLE OFFERING  ·  B${floor}` : `BEFORE FLOOR B${floor}`;
    const cards = el.querySelector('.cards') as HTMLElement;
    cards.innerHTML = '';
    choices.forEach((c, i) => {
      const lv = levels[c.id] ?? 0;
      const pair = RELICS.find(r => r.id === c.pair);
      const active = pair && levels[pair.id];
      const combo = pair ? `<span class="pair${active ? ' active' : ''}"><b>${active ? '◆ ACTIVATE' : 'PAIR WITH'} ${pair.name}</b>${c.synergy}</span>` : '';
      const art = blessing(c.id);
      const tag = draft==='pact' ? 'ACTIVE POWER' : draft==='rune' ? 'FINISHING RUNE' : draft==='ascend' ? (c.id==='echo'?'REPEAT CAST':'DUAL CAST') : relic ? 'THIS DIVE' : lv ? `MK ${lv} → MK ${lv + 1}` : 'NEW';
      const card = h(
        `<div class="card" data-act="implant:${c.id}"><span class="key">${i + 1}</span>${icon(c.id)}<span class="nm">${c.name}</span><span class="tx">${c.text}</span>${combo}<span class="lv">${tag}</span></div>`,
      );
      if (art) card.style.setProperty('--tint',art.tint);
      cards.appendChild(card);
    });
    this.implantPick = pick;
    this.show('implant');
  }

  stats(id: 'dead' | 'won', s: RunStats) {
    const el = this.get(id).querySelector('.stats') as HTMLElement;
    const m = Math.floor(s.time / 60);
    const sec = Math.floor(s.time % 60);
    const acc = s.shots ? Math.round((s.hits / s.shots) * 100) : 0;
    const rows: [string, string][] = [
      ['DEEPEST FLOOR', `B${s.floors}`],
      ['SCORE', String(s.score)],
      ['OBOLS KEPT', '+'+this.earned],
      ['BEST CHAIN', '×' + s.chain],
      ['HOSTILES DOWN', String(s.kills)],
      ['ACCURACY', `${acc}%`],
      ['DAMAGE TAKEN', String(Math.round(s.damage))],
      ['TIME', `${m}:${String(sec).padStart(2, '0')}`],
    ];
    el.innerHTML = rows.map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join('');
  }

  poll(dt: number) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp: Gamepad | null = null;
    for (const p of pads) if (p && p.connected) gp = p;
    if (!gp) return;
    if (!this.current || this.current === 'loading') {
      this.padPrev = gp.buttons.map((x) => x.pressed);
      return;
    }
    const b = (i: number) => !!gp!.buttons[i]?.pressed;
    const edge = (i: number) => b(i) && !this.padPrev[i];
    const ly = gp.axes[1] ?? 0;
    const lx = gp.axes[0] ?? 0;
    const up = b(12) || ly < -0.6;
    const down = b(13) || ly > 0.6;
    const left = b(14) || lx < -0.6;
    const right = b(15) || lx > 0.6;
    this.padRepeat -= dt;
    if ((up || down || left || right) && this.padRepeat <= 0) {
      this.padRepeat = this.padRepeat < -0.5 ? 0.28 : 0.16;
      if (up) this.move(-1, 0);
      else if (down) this.move(1, 0);
      else if (left) this.move(0, -1);
      else this.move(0, 1);
    }
    if (!(up || down || left || right)) this.padRepeat = -1;
    if (edge(0)) this.activate();
    if (edge(1)) this.cancel();
    if (edge(9) && this.current === 'pause') this.onAct('resume');
    this.padPrev = gp.buttons.map((x) => x.pressed);
  }

  private items(): HTMLElement[] {
    if (!this.current) return [];
    const el = this.get(this.current);
    const list: HTMLElement[] = [];
    if (this.current === 'settings') for (const r of this.rows) list.push(r.label);
    list.push(...(Array.from(el.querySelectorAll('.btn, .card')) as HTMLElement[]));
    return list.filter(item => !item.closest('.guest #dead, .guest #won') || item.dataset.act === 'title' || item.dataset.act === 'shrine');
  }

  private paint() {
    const items = this.items();
    if (!this.current) return;
    const el = this.get(this.current);
    for (const x of Array.from(el.querySelectorAll('.focus'))) x.classList.remove('focus');
    const f = items[this.focus];
    if (f) f.classList.add('focus');
  }

  private move(dy: number, dx: number) {
    const items = this.items();
    if (!items.length) return;
    if (this.current === 'title' && dx) {
      chooseDiver(dx);
    } else if (this.current === 'implant' || this.current === 'armory' || this.current === 'shrine') {
      const d = dx || dy;
      this.focus = (this.focus + d + items.length) % items.length;
    } else if (dx && this.current === 'settings' && this.focus < this.rows.length) {
      this.rows[this.focus].adjust(dx);
      return;
    } else if (dy) {
      this.focus = (this.focus + dy + items.length) % items.length;
    } else return;
    this.onSound('ui_tap');
    this.paint();
    if (this.current === 'shrine') items[this.focus]?.scrollIntoView({block:'nearest'});
  }

  private activate() {
    if (performance.now() - this.shownAt < 250) return;
    const items = this.items();
    const f = items[this.focus];
    if (!f) return;
    if (this.current === 'settings' && this.focus < this.rows.length) {
      this.rows[this.focus].adjust(1);
      return;
    }
    this.choose(f);
  }

  private cancel() {
    if (performance.now() - this.shownAt < 250) return;
    if (this.current === 'shrine' && this.shrine.cancel()) { this.paint(); return; }
    if (this.current === 'settings' || this.current === 'howto' || this.current === 'armory' || this.current === 'shrine') this.onAct('back');
    else if (this.current === 'pause') this.onAct('resume');
  }

  private pickCard(i: number) {
    const cards = this.items();
    if (cards[i]) this.choose(cards[i]);
  }

  private choose(b: HTMLElement) {
    const act = b.dataset.act;
    if (!act || b.getAttribute('aria-disabled')==='true') return;
    this.onSound('ui_ok');
    if (act.startsWith('vow:')) {
      this.focus=this.items().indexOf(b);
      if (this.shrine.select(act.slice(4))) {
        this.onSound('implant');
        this.onAct('purchased');
      }
      this.paint();
      return;
    }
    if (act.startsWith('arm:')) {
      chooseArm(act.slice(4));
      this.get('armory').querySelector('.cards')!.innerHTML=armoryCards();
      this.paint();
      return;
    }
    if (act.startsWith('implant:')) {
      const pick = this.implantPick;
      this.implantPick = null;
      if (pick) pick(act.slice(8));
      return;
    }
    this.onAct(act);
  }

  get backTo() {
    return this.back;
  }

  private buildSettings() {
    const grid = this.get('settings').querySelector('.settings') as HTMLElement;
    const s = this.settings;
    const save = () => {
      saveSettings(s);
      this.onSettings(s);
    };
    const range = (label: string, key: 'sens' | 'touchSens' | 'padSens' | 'bright' | 'music' | 'sfx' | 'voice', min: number, max: number, step: number, fmt: (v: number) => string) => {
      const lab = h(`<label>${label}</label>`);
      const inp = h(`<input type="range" min="${min}" max="${max}" step="${step}">`) as HTMLInputElement;
      const val = h(`<span class="val"></span>`);
      inp.value = String(s[key]);
      val.textContent = fmt(s[key]);
      inp.addEventListener('input', () => {
        s[key] = Number(inp.value);
        val.textContent = fmt(s[key]);
        save();
      });
      grid.append(lab, inp, val);
      this.rows.push({
        label: lab,
        adjust: (d) => {
          s[key] = Math.min(max, Math.max(min, Math.round((s[key] + d * step) / step) * step));
          inp.value = String(s[key]);
          val.textContent = fmt(s[key]);
          save();
        },
      });
    };
    const toggle = (label: string, key: 'invertY' | 'assist' | 'autoFire') => {
      const lab = h(`<label>${label}</label>`);
      const inp = h(`<input type="checkbox">`) as HTMLInputElement;
      const val = h(`<span class="val"></span>`);
      const show = () => {
        inp.checked = s[key];
        val.textContent = s[key] ? 'ON' : 'OFF';
      };
      show();
      inp.addEventListener('change', () => {
        s[key] = inp.checked;
        show();
        save();
      });
      const wrap = h(`<div></div>`);
      wrap.appendChild(inp);
      grid.append(lab, wrap, val);
      this.rows.push({
        label: lab,
        adjust: () => {
          s[key] = !s[key];
          show();
          save();
        },
      });
    };
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const mul = (v: number) => `${v.toFixed(2)}×`;
    if (!this.topdown) {
      range('LOOK · MOUSE', 'sens', 0.2, 3, 0.05, mul);
      range('LOOK · TOUCH', 'touchSens', 0.3, 2.5, 0.05, mul);
      range('LOOK · GAMEPAD', 'padSens', 0.3, 2.5, 0.05, mul);
      toggle('INVERT LOOK', 'invertY');
    }
    toggle('AIM HELP · TOUCH & PAD', 'assist');
    if (!this.topdown) toggle('AUTO-FIRE ON TARGET · TOUCH', 'autoFire');
    {
      const lab = h(`<label>PICTURE</label>`);
      const sel = h(`<select><option value="auto">AUTO</option><option value="lite">BATTERY</option><option value="low">FAST</option><option value="high">SHARP</option></select>`) as HTMLSelectElement;
      const val = h(`<span class="val"></span>`);
      const opts: Settings['quality'][] = ['auto', 'lite', 'low', 'high'];
      sel.value = s.quality;
      sel.addEventListener('change', () => {
        s.quality = sel.value as Settings['quality'];
        save();
      });
      grid.append(lab, sel, val);
      this.rows.push({
        label: lab,
        adjust: (d) => {
          const i = (opts.indexOf(s.quality) + d + opts.length) % opts.length;
          s.quality = opts[i];
          sel.value = s.quality;
          save();
        },
      });
    }
    range('BRIGHTNESS', 'bright', 0.6, 1.8, 0.05, pct);
    range('MUSIC', 'music', 0, 1, 0.05, pct);
    range('EFFECTS', 'sfx', 0, 1, 0.05, pct);
    range('RADIO', 'voice', 0, 1, 0.05, pct);
  }
}
