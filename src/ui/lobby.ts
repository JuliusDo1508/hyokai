import type { Screens } from './screens';
import { bank } from './shrine';
import { armOptions, chooseArm, startingArm } from './armory';
import { GUNS } from '../data/defs';
import { picker, selected } from './divers';
import { DIVERS } from '../data/divers';
import { lan, relayed, signallingOnline } from '../net/transport';
import { Directory, Session, type Command } from '../net/session';
import { cleanName, newCode, validCode, type Listing } from '../net/protocol';

function getName() {
  try {
    const name = cleanName(localStorage.getItem('hyokai.diver'));
    if (name) return name;
  } catch {
    /* Storage is optional. */
  }
  const generated = 'DIVER-' + (10 + Math.floor(Math.random() * 90));
  try {
    localStorage.setItem('hyokai.diver', generated);
  } catch {
    /* optional */
  }
  return generated;
}

export class Lobby {
  session?: Session;
  private directory?: Directory;
  private el: HTMLElement;
  private name = getName();
  private retry = () => this.open();
  private listing = false;
  private max = 3;
  private isPublic = true;
  private region = '';
  private code = '';
  private monitor?: number;

  constructor(
    private screens: Screens,
    private title: (reason?: string) => void,
    private command: (cmd: Command, slot: number) => void,
    private changed: () => void,
  ) {
    this.el = screens.get('coop');
    this.el.onclick = (event) => {
      const b = (event.target as HTMLElement).closest('button');
      if (!b) return;
      screens.onSound('ui_ok');
      switch (b.value) {
        case 'host':
          this.join(newCode(), true);
          break;
        case 'join':
          this.join(this.code);
          break;
        case 'again':
          if (this.session?.rejected) this.session.retryAdmission();
          else this.retry();
          break;
        case 'leave':
          this.open();
          break;
        case 'back':
          this.title();
          break;
        case 'refresh':
          this.open();
          break;
        case 'start':
          if (!this.session?.host || this.session.started || this.session.seats.length < 2) return;
          this.command({ type: 'floor', seed: 0, depth: 1, retry: false }, 0);
          break;
        default:
          if (validCode(b.value)) this.join(b.value);
      }
    };
    this.el.onkeydown = (e) => {
      if (e.key === 'Escape') this.session ? this.open() : this.title();
      else if (e.key === 'Enter' && (e.target as HTMLElement).id === 'join-code') this.join(this.code);
    };
  }

  open() {
    this.close();
    this.screens.show('coop');
    this.el.innerHTML = `
      <section class="link-panel">
        <header><h2>CO-OP</h2><label>DIVER NAME <input id="diver" maxlength="16" autocomplete="off"></label>
        <button value="back">BACK</button></header>
        ${picker()}
        <label class="arm-select">STARTING WEAPON <select id="coop-arm">${armOptions()}</select></label>
        <div class="link-grid">
        <div><h3>HOST GAME</h3>
        <div class="link-row"><select aria-label="Players"><option value="2">2 PLAYERS</option><option value="3">3 PLAYERS</option></select>
        <select aria-label="Visibility"><option>PUBLIC</option><option>PRIVATE</option></select></div>
        ${relayed ? `<label class="region">REGION <select aria-label="Relay region">
          <option value="">AUTO · NEAR HOST</option>
          <option value="wnam">US WEST</option><option value="enam">US EAST</option>
          <option value="apac-se">SOUTHEAST ASIA</option><option value="apac-ne">NORTHEAST ASIA</option>
          <option value="apac">ASIA PACIFIC</option><option value="oc">OCEANIA</option>
          <option value="weur">WESTERN EUROPE</option><option value="eeur">EASTERN EUROPE</option>
        </select></label>` : ''}
        <button class="launch" value="host">HOST GAME</button>
        <h3>JOIN WITH CODE</h3><div class="link-row"><input id="join-code" aria-label="Game code" maxlength="5" placeholder="CODE" autocapitalize="characters" autocomplete="off"><button value="join">JOIN</button></div>
        </div>
        <div><h3>OPEN LOBBIES <button value="refresh">REFRESH</button></h3><div class="listings"></div></div>
        </div><footer aria-live="polite">${lan ? 'Local network · Everyone must open the same LAN server.' : relayed ? 'Online relay · Compare lobby ping across regions. Lower is better.' : 'Direct WebRTC · Both players must use direct mode.'}</footer>
      </section>`;
    const arms = this.el.querySelector<HTMLSelectElement>('#coop-arm')!;
    arms.addEventListener('change', () => chooseArm(arms.value));
    const name = this.el.querySelector<HTMLInputElement>('#diver')!;
    name.value = this.name;
    name.onchange = () => {
      this.name = name.value = cleanName(name.value) || this.name;
      try {
        localStorage.setItem('hyokai.diver', this.name);
      } catch {
        /* optional */
      }
    };
    const size = this.el.querySelector<HTMLSelectElement>('select[aria-label=Players]')!;
    const visibility = this.el.querySelector<HTMLSelectElement>('select[aria-label=Visibility]')!;
    size.value = String(this.max);
    size.onchange = () => {
      this.max = +size.value;
    };
    visibility.selectedIndex = this.isPublic ? 0 : 1;
    visibility.onchange = () => {
      this.isPublic = visibility.selectedIndex === 0;
    };
    const region = this.el.querySelector<HTMLSelectElement>('.region select');
    if (region) {
      region.value = this.region;
      region.onchange = () => { this.region = region.value; };
    }
    const code = this.el.querySelector<HTMLInputElement>('#join-code')!;
    code.value = this.code;
    code.oninput = () => {
      this.code = code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    };
    this.listing = true;
    this.list([]);
    this.retry = () => this.open();
    try {
      this.directory = new Directory(
        (items) => this.list(items),
        (reason) => {
          if (this.listing) this.el.querySelector('footer')!.textContent = reason;
        },
      );
    } catch {
      this.error(relayed ? 'Lobby relay unavailable. Refresh and retry.' : 'WebRTC unavailable. Use HTTPS and a supported browser.');
    }
  }

  private list(items: Listing[]) {
    if (!this.listing) return;
    const box = this.el.querySelector('.listings')!;
    box.replaceChildren();
    if (!items.length) box.textContent = relayed && signallingOnline() ? 'No public games yet. Host a game or join by code.' : 'Listening for public games…';
    for (const ad of items) {
      const row = document.createElement('div');
      row.className = 'link-row';
      const button = document.createElement('button');
      button.value = ad.code;
      button.textContent = ad.started ? 'STARTED' : ad.count >= ad.max ? 'FULL' : 'JOIN';
      button.disabled = ad.started || ad.count >= ad.max;
      const label = document.createElement('span');
      label.textContent = [ad.code, ad.name, ad.count + '/' + ad.max].join(' · ');
      row.append(label, button);
      box.append(row);
    }
  }

  private join(code: string, host = false) {
    if (!validCode(code)) {
      this.el.querySelector('footer')!.textContent = 'Enter 5 letters or digits. Leave out 0, O, 1 and I.';
      return;
    }
    this.listing = false;
    if (relayed || !host || !this.isPublic) {
      this.directory?.close();
      this.directory = undefined;
    }
    this.retry = () => {
      this.open();
      this.join(host ? newCode() : code, host);
    };
    try {
      const s = (this.session = new Session(code, this.name, host, this.max, (reason) => this.error(reason), selected, startingArm(), bank.read().ranks, this.region));
      const roster = () => {
        if (s !== this.session) return;
        if (host && this.isPublic) {
          const ad = { code, name:s.name, count:s.seats.length, max:s.max, started:s.started };
          if (relayed) s.advertise(ad);
          else if (this.directory) {
            this.directory.listing = ad;
            this.directory.announce();
          }
        }
        this.changed();
        clearInterval(this.monitor);
        if (s.started) return;
        this.el.innerHTML = `<section class="link-panel waiting">
          <h3>GAME CODE</h3>${relayed && host && !s.online ? '<span>Opening room…</span>' : '<h2>'+code+'</h2>'}
          <div class="crew"></div>
          <footer aria-live="polite"></footer>
          <div class="link-row"><button value="leave">LEAVE</button>
          ${host ? '<button class="launch" value="start" ' + (s.seats.length < 2 ? 'disabled' : '') + '>DESCEND</button>' : '<span>' + (s.seats.length ? 'Waiting for host' : 'Connecting…') + '</span>'}</div>
          </section>`;
        const crew = this.el.querySelector('.crew')!;
        const status = this.el.querySelector('footer')!;
        const readings = new Map<number, HTMLElement>();
        const update = () => {
          for (const [slot,label] of readings) {
            const ping = s.pingMs.get(slot);
            label.textContent = ping === undefined ? '…' : ping + ' ms';
          }
          status.textContent = s.seats.length >= 2
            ? (host ? 'Crew connected. Starting locks the room.' : 'Connected. Only the host can start the dive.')
            : relayed && !s.online ? 'Connecting to the co-op relay…'
            : !signallingOnline() ? 'Connecting to the lobby service…'
            : host ? 'Share this code. At least one friend must join first.' : 'Looking for the host…';
        };
        for (let i = 0; i < s.max; i++) {
          const row = document.createElement('div');
          const seat = s.seats.find((p) => p.slot === i);
          row.textContent =
            '0' + (i + 1) + '   ' + (seat?.name ?? '—') + (seat && !i ? '   HOST' : '') + (seat && i === s.slot ? '   YOU' : '');
          if (seat) {
            if (host ? i !== 0 : i === 0) {
              const ping = document.createElement('small');
              readings.set(i,ping);
              row.prepend(ping);
            }
            const character = DIVERS[seat.diver ?? 'hero'];
            const badge = document.createElement('span');
            badge.style.color = character.color;
            badge.textContent = ' · ' + character.name + ' · ' + GUNS[seat.arm ?? 'hornet'].name;
            row.appendChild(badge);
          }
          crew.append(row);
        }
        update();
        this.monitor = window.setInterval(update, 1000);
        this.el.focus();
      };
      s.onCommand = this.command;
      s.onSeats = roster;
      roster();
    } catch {
      this.error(relayed ? 'Unable to reach the co-op relay.' : 'Connection failed. Check WebRTC support.');
    }
  }

  error(reason: string) {
    if (reason === 'Host left' || this.session?.started) {
      this.title(reason);
      return;
    }
    if (this.session?.rejected) {
      clearInterval(this.monitor);
    } else this.close();
    this.screens.show('coop');
    this.el.innerHTML =
      '<section class="link-panel waiting"><h3>CONNECTION</h3><p></p><div class="link-row"><button value="leave">BACK</button><button class="launch" value="again">RETRY</button></div></section>';
    this.el.querySelector('p')!.textContent = reason;
  }

  close() {
    clearInterval(this.monitor);
    this.listing = false;
    this.session?.close();
    this.directory?.close();
    this.session = undefined;
    this.directory = undefined;
  }
}
