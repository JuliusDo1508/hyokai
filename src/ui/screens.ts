import { chooseDiver, picker } from './divers';
import { IMPLANTS, RELICS, TRIALS, type ImplantDef } from '../data/defs';
import { saveSettings, type Settings } from '../input/input';

export type ScreenId = 'coop' | 'loading' | 'title' | 'pause' | 'settings' | 'howto' | 'implant' | 'dead' | 'won';

const h = (html: string) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
};

const btn = (label: string, act: string) => `<div class="btn" data-act="${act}"><span>${label}</span><i></i></div>`;

const MARK = `<svg class="emblem" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2"><path d="M24 3l18 10.5v21L24 45 6 34.5v-21z"/><path d="M24 12v17"/><path d="M18 23l6 6 6-6"/><path d="M13 36c4-3 7 3 11 0s7 3 11 0"/></svg>`;
const WORD = `<div class="wordmark">${MARK}<span>HYŌKAI</span></div>`;

const ICONS: Record<string, string> = {
  valor: '<path d="M12 2l8 4v6l-8 10-8-10V6zM9 11l3-4 3 4m-3-4v9"/>',
  vigor: '<path d="M12 20L4 12C-1 6 7 0 12 7c5-7 13-1 8 5zM9 12h6m-3-3v6"/>',
  undertow: '<path d="M3 6c3-4 15-4 18 0 3 5-15 7-15 1 0-2 9-2 10 0M4 11q8 6 16 0M7 16q5 3 10 0M10 20l2 2 2-2"/>',
  riptide: '<path d="M2 16C9 16 4 3 15 4c4 0 6 3 6 6-6-5-10 3-3 5l4 1M3 20q3-3 6-1t6 0 6 0M5 6l2-2"/>',
  tempest: '<path d="M14 2 4 14h7l-1 8 10-13h-7zM4 8l3-4m10 16 3-4"/>',
  trident: '<path d="M12 22V2m-2 3 2-3 2 3M5 6v4q0 5 7 5t7-5V6M3 8l2-3 2 3m10 0 2-3 2 3M10 19h4"/>',
  ice: '<path d="M12 1v22M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 11l4-2-1-4m15 8-4 2 1 4M3 13l4 2-1 4m15-8-4-2 1-4"/>',
  shell: '<path d="M12 21A9 9 0 1 1 21 12c0 7-12 10-14 1-1-6 9-8 9-1 0 3-4 3-4 1M12 3v4M4 8l4 2m-4 6 3-2M19 6l-4 3m6 3h-5"/>',
  pearl: '<circle cx="12" cy="12" r="6"/><path d="M3 12a9 9 0 0 0 18 0M10 11l1-1m7-8v4m-2-2h4M4 6v2m-1-1h2"/>',
  ember: '<circle cx="12" cy="12" r="5"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3"/>',
  reflex: '<path d="M4 15a8 8 0 0 1 14-5"/><path d="M18 5v5h-5"/><path d="M4 19h16"/>',
  frame: '<circle cx="12" cy="11" r="7"/><circle cx="12" cy="11" r="3"/><path d="M7 20h10"/><path d="M12 18v2"/>',
  weave: '<path d="M4 9c2.5-3 5.5-3 8 0 2.5-3 5.5-3 8 0"/><path d="M4 14c2.5-3 5.5-3 8 0 2.5-3 5.5-3 8 0"/><path d="M8 19c1.3-1.8 2.7-1.8 4 0 1.3-1.8 2.7-1.8 4 0"/>',
  target: '<path d="M3 21L15 9"/><path d="M15 9l1-6 5 5-6 1z"/><path d="M8 16l-3-1"/><path d="M8 16l1 3"/>',
  cycler: '<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 3-7 6-6-1 3-3 5-6 6z"/><path d="M14 12c4 0 7 3 6 6-3-1-5-3-6-6z"/><path d="M12 14c0 4-3 7-6 6 1-3 3-5 6-6z"/><path d="M10 12c-4 0-7-3-6-6 3 1 5 3 6 6z"/>',
  mags: '<path d="M7 21V8l2-5 2 5v13"/><path d="M13 21V8l2-5 2 5v13"/><path d="M5 17h14"/>',
  nanite: '<path d="M2 15h5l2-4 3 8 2-4h8"/><circle cx="16" cy="6" r="1.5"/><circle cx="20" cy="9" r="1"/>',
  leech: '<circle cx="12" cy="12" r="7.5"/><path d="M12 7.5v2"/><path d="M16.5 12h-2"/><path d="M12 16.5v-2"/><path d="M7.5 12h2"/><path d="M15.2 8.8l-1.4 1.4"/><path d="M15.2 15.2l-1.4-1.4"/><path d="M8.8 15.2l1.4-1.4"/><path d="M8.8 8.8l1.4 1.4"/>',
  servo: '<path d="M9 5c6 2 10 6 11 14-5-3-9-4-14-3 2-3 3-7 3-11z"/><path d="M1.5 9h4"/><path d="M1 13h3.5"/>',
  scav: '<path d="M3 12a9 8 0 0 1 18 0z"/><path d="M3 12c2 5 5 7.5 9 7.5s7-2.5 9-7.5"/><circle cx="12" cy="14.5" r="2"/>',
};
const icon = (id: string) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square">${ICONS[id] ?? ICONS.target}</svg>`;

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
        <div class="logo">${WORD}<div class="line">NINE FLOORS DOWN · ONE FROZEN HEART · NO WAY BACK UP</div></div>
        ${picker()}
        <div class="menu">${btn('DESCEND', 'start')}${btn('CO-OP', 'coop')}${btn('SETTINGS', 'settings')}${btn('HOW TO PLAY', 'howto')}</div>
        <div class="hint">Break the lockdowns, find the lift, dive deeper. Every floor is new.</div>
        <div class="credit">A reskin of <a href="https://github.com/kevintngo/hollowcore" target="_blank" rel="noopener">Hollowcore</a> by Kevin Ngo · MIT</div>
      </div>`,
    );
    this.add(
      'pause',
      `<div class="screen" id="pause"><div class="eyebrow">RUN HELD</div><h2 class="head">PAUSED</h2><div class="loadout"></div>
        <div class="abyss-note"><strong>ABYSS</strong> Clear enemy shots · 1.8s invulnerability · Chain lightning to 8 foes<br>Charge with kills, perfect rolls and shattered urns.</div>
        <div class="menu">${btn('RESUME', 'resume')}${btn('SETTINGS', 'settings')}${btn('HOW TO PLAY', 'howto')}${btn('QUIT TO TITLE', 'quit')}</div></div>`,
    );
    this.add('settings', `<div class="screen" id="settings"><h2 class="head">SETTINGS</h2><div class="settings"></div><div class="menu">${btn('BACK', 'back')}</div></div>`);
    const controls = this.topdown
      ? `<span>TOUCH</span><span>Left thumb: move. Right thumb: drag to aim and fire.</span>
          <span></span><span>ROLL dodges · EEL, FLARE and ABYSS cast · tap the gun panel to reload, its numbers to swap guns</span>
          <span class="kb">KEYBOARD</span><span class="kb">WASD move · aim with the mouse · click fire · Shift, Space or right click roll</span>
          <span class="kb"></span><span class="kb">Q eel · E flare · F abyss · R reload · 1–4 or wheel swap guns · Esc pause</span>
          <span class="kb">GAMEPAD</span><span class="kb">Left stick move · right stick aim · RT fire · A or LT roll · X reload · Y swap</span>
          <span class="kb"></span><span class="kb">LB eel · RB flare · B abyss · Start pause</span>`
      : `<span>TOUCH</span><span>Left thumb: move. Right side: drag to look. FIRE: hold to shoot.</span>
          <span></span><span>ROLL dodges · EEL, FLARE and ABYSS cast · tap the gun panel to reload, its numbers to swap guns</span>
          <span class="kb">KEYBOARD</span><span class="kb">WASD move · mouse look · click fire · Shift or Space roll</span>
          <span class="kb"></span><span class="kb">Q eel · E flare · F abyss · R reload · 1–4 or wheel swap guns · Esc pause</span>
          <span class="kb">GAMEPAD</span><span class="kb">Sticks move and look · RT fire · A or LT roll · X reload · Y swap</span>
          <span class="kb"></span><span class="kb">LB eel · RB flare · B abyss · Start pause</span>`;
    this.add(
      'howto',
      `<div class="screen" id="howto"><h2 class="head">HOW TO PLAY</h2>
        <div class="howto">
          ${controls}
          <span>FIGHT</span><span>Enemy rounds are slow and bright: move through the gaps in a pattern.</span>
          <span></span><span>Roll through an incoming shot at the last moment for +12% ABYSS and a faster next roll.</span>
          <span></span><span>Pillars stop rounds, yours and theirs. Crates and racks do too, until they break. Red drums go up.</span>
          <span>SPELLS</span><span>EEL chains lightning through a pack. FLARE sets the floor alight where it lands.</span>
          <span>ABYSS</span><span>Kills, perfect rolls and broken urns charge it. At 100%, clear all enemy shots, become invulnerable for 1.8 seconds and chain lightning through up to eight enemies.</span>
          <span>THE DESCENT</span><span>Nine floors, new every descent. A sealed room opens when its waves are down.</span>
          <span></span><span>Follow the gold sonar route to the next objective. North stays up. Clear the lift room and gather your crew at the lift.</span>
          <span></span><span>Stand in a ring to charge it. Press Tab or tap the radar to track a trial. The first trial you clear grants its prize to the whole crew.</span>
          <span></span><span>Every zone bites: water carries your eel charge, trains still run the rails, racks surge, tanks heal, cryo pods freeze, vents flare. It all hurts them too.</span>
          <span></span><span>Floors 3, 6 and 9 hold a trench guardian.</span>
          <span></span><span>Clear a lockdown on each non-boss floor for a relic. Pair relics for bonuses. Smash urns to charge ABYSS. Choose an implant between floors.</span>
        </div>
        <div class="menu">${btn('BACK', 'back')}</div></div>`,
    );
    this.add(
      'implant',
      `<div class="screen" id="implant"><div class="eyebrow what"></div><h2 class="head">CHOOSE AN IMPLANT</h2>
        <div class="cards"></div></div>`,
    );
    this.add(
      'dead',
      `<div class="screen" id="dead"><div class="eyebrow red">OPERATIVE DOWN</div><h2 class="head big red">SIGNAL LOST</h2>
        <div class="stats"></div>
        <div class="menu">${btn('RETRY THIS FLOOR', 'retry')}${btn('NEW DESCENT', 'new')}${btn('TITLE', 'title')}</div></div>`,
    );
    this.add(
      'won',
      `<div class="screen" id="won"><div class="eyebrow">B9 · THE TRENCH HEART</div><h2 class="head big">THE DEEP GOES QUIET</h2>
        <div class="stats"></div>
        <div class="menu">${btn('NEW DESCENT', 'new')}${btn('TITLE', 'title')}</div></div>`,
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
      else if (k === 'Enter' || k === 'Space' || k === 'NumpadEnter') this.activate();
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

  loadout(levels: Record<string, number>) {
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
    el.classList.toggle('relic', relic);
    el.querySelector('.head')!.textContent = relic ? 'CHOOSE A RELIC' : 'CHOOSE AN IMPLANT';
    el.querySelector('.what')!.textContent = relic ? `TEMPLE OFFERING  ·  B${floor}` : `BEFORE FLOOR B${floor}`;
    const cards = el.querySelector('.cards') as HTMLElement;
    cards.innerHTML = '';
    choices.forEach((c, i) => {
      const lv = levels[c.id] ?? 0;
      const pair = RELICS.find(r => r.id === c.pair);
      const active = pair && levels[pair.id];
      const combo = pair ? `<span class="pair${active ? ' active' : ''}"><b>${active ? '◆ ACTIVATE' : 'PAIR WITH'} ${pair.name}</b>${c.synergy}</span>` : '';
      const tag = relic ? 'THIS DIVE' : lv ? `MK ${lv} → MK ${lv + 1}` : 'NEW';
      const card = h(
        `<div class="card" data-act="implant:${c.id}"><span class="key">${i + 1}</span>${icon(c.id)}<span class="nm">${c.name}</span><span class="tx">${c.text}</span>${combo}<span class="lv">${tag}</span></div>`,
      );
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
    return list.filter(item => !item.closest('.guest #dead, .guest #won') || item.dataset.act === 'title');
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
    } else if (this.current === 'implant') {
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
    if (this.current === 'settings' || this.current === 'howto') this.onAct('back');
    else if (this.current === 'pause') this.onAct('resume');
  }

  private pickCard(i: number) {
    const cards = this.items();
    if (cards[i]) this.choose(cards[i]);
  }

  private choose(b: HTMLElement) {
    const act = b.dataset.act;
    if (!act) return;
    this.onSound('ui_ok');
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
