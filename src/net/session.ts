import { connect, relayed, signallingOnline } from './transport';
import { ranks, type Ranks } from '../game/shrine';
import { unlockedArm } from '../data/myths';
import type { GunId } from '../data/defs';
import { diverId, type DiverId } from '../data/divers';
import { cleanName, validListing, type Listing, type Seat } from './protocol';

const TIMEOUT = 15000;
const timeoutText = 'Connection timed out. Check the code and that both players have the same version open. Try another network if direct connections are blocked.';
type Failure = (reason: string) => void;

export class Directory {
  private room = connect('open', reason => this.unavailable(reason));
  private adverts = this.room.makeAction<Listing>('list');
  private entries = new Map<string, { item: Listing; time: number }>();
  private timer: number;
  private offline = performance.now();
  private closed = false;
  listing?: Listing;

  constructor(
    private display: (items: Listing[]) => void,
    private fail: Failure,
  ) {
    this.adverts.onMessage((item, { peerId }) => {
      if (!validListing(item)) return;
      this.entries.set(peerId, { item, time: performance.now() });
      this.refresh();
    });
    this.room.onPeerJoin(() => this.announce());
    this.room.onPeerLeave(({ peerId }) => {
      this.entries.delete(peerId);
      this.refresh();
    });
    this.room.ready.then(() => this.refresh(), () => this.unavailable('Lobby unavailable. Check your connection and press Refresh.'));
    this.timer = window.setInterval(() => {
      if (relayed) return; // The relay sends listing changes and departures immediately.
      if (signallingOnline()) this.offline = performance.now();
      else if (performance.now() - this.offline > TIMEOUT && !this.listing?.started) {
        this.offline = performance.now();
        this.unavailable('Discovery offline. You can still join by code.');
      }
      this.announce();
      this.refresh();
    }, 2500);
  }

  announce() {
    if (this.listing) void this.adverts.send(this.listing).catch(() => {});
  }

  private unavailable(message: string) {
    if (this.closed || this.listing) return;
    this.entries.clear();
    this.refresh();
    this.fail(message);
  }

  refresh() {
    for (const [id, e] of this.entries) if (!relayed && performance.now() - e.time > 10000) this.entries.delete(id);
    this.display(Array.from(this.entries.values(), (e) => e.item));
  }

  close() {
    this.closed = true;
    clearInterval(this.timer);
    void this.room.leave().catch(() => {});
  }
}

export type Command =
  | { type: 'hello'; name: string; diver: DiverId; arm: GunId; vows: Ranks }
  | { type: 'vows'; vows: Ranks }
  | { type: 'reject'; started: boolean }
  | { type: 'seats'; seats: Seat[]; slot: number; max: number }
  | { type: 'floor'; depth: number; seed: number; retry: boolean }
  | { type: 'choices'; ids: string[] }
  | { type: 'resume' }
  | { type: 'pick'; id: string }
  | { type: 'beat' };

export class Session {
  private room;
  private control;
  private advert;
  online = false;
  private data;
  private peers = new Map<string, number>();
  private connecting = new Set<string>();
  private joiningSince = performance.now();
  rejected = false;
  private hostId = '';
  private last = new Map<string, number>();
  private timer: number;
  private closed = false;
  started = false;
  seats: Seat[] = [];
  slot = 0;
  onSeats = () => {};
  onCommand = (_command: Command, _slot: number) => {};
  onData = (_bytes: Uint8Array, _slot: number) => {};

  constructor(
    readonly code: string,
    readonly name: string,
    readonly host: boolean,
    public max: number,
    private fail: Failure,
    private diver: DiverId = 'hero',
    private arm: GunId = 'hornet',
    private vows: Ranks = ranks(),
  ) {
    this.room = connect('game-' + code, reason => {
      this.rejected = false;
      this.error(reason);
    }, host);
    this.advert = this.room.makeAction<Listing>('list');
    this.control = this.room.makeAction<Command>('crew');
    this.data = this.room.makeAction<Uint8Array>('frame');
    if (host) this.seats.push({ slot: 0, name, diver, arm, vows });
    this.room.onPeerJoin(({ peerId }) => {
      if (!host && !this.hostId) {
        this.connecting.add(peerId);
        if (!this.rejected) this.send({ type: 'hello', name, diver, arm, vows }, peerId);
      }
    });
    this.room.onPeerLeave(({ peerId }) => this.drop(peerId));
    this.room.ready.then(() => {
      this.online = true;
      if (!this.closed && relayed) this.onSeats();
    }, e => this.error(relayed && e instanceof Error ? e.message : 'Unable to open game room.'));
    this.control.onMessage((c, { peerId }) => {
      if (!this.closed && c && typeof c === 'object') this.receive(c, peerId);
    });
    this.data.onMessage((bytes, { peerId }) => {
      const slot = this.peers.get(peerId);
      if (this.closed || !this.started || slot === undefined || !(bytes instanceof Uint8Array)) return;
      this.last.set(peerId, performance.now());
      this.onData(bytes, slot);
    });
    this.timer = window.setInterval(() => {
      const now = performance.now();
      if (this.rejected) return;
      if (!host && !this.hostId && now - this.joiningSince > TIMEOUT)
        return this.error(relayed ? 'The host is not responding. Keep the game open on both devices and retry.' : signallingOnline() ? timeoutText : 'Cannot reach the lobby service. Check your network, then retry.');
      // Keep the host code alive while relays reconnect. Retry lost handshakes.
      if (!host && !this.hostId) for (const id of this.connecting) this.send({ type: 'hello', name, diver, arm, vows }, id);
      for (const [peer, time] of this.last) if (now - time > TIMEOUT) this.drop(peer);
      if (this.peers.size) this.send({ type: 'beat' });
    }, 2000);
  }

  advertise(item: Listing) {
    if (relayed && this.host && this.online) void this.advert.send(item).catch(() => {});
  }

  // A full room may free a seat. Reuse the established data channel on Retry
  // instead of tearing it down and racing signalling for the same room.
  retryAdmission() {
    if (!this.rejected || this.closed) return;
    this.rejected = false;
    this.joiningSince = performance.now();
    this.onSeats();
    for (const id of this.connecting) this.send({ type: 'hello', name: this.name, diver: this.diver, arm: this.arm, vows: this.vows }, id);
  }

  // Purchases made between dives affect the next launch, never the current simulation.
  updateVows(vows: Ranks) {
    this.vows = ranks(vows);
    if (this.host) this.seats[0].vows = this.vows;
    else this.send({ type: 'vows', vows:this.vows });
  }

  private receive(c: Command, id: string) {
    if (this.rejected) return;
    if (this.host && c.type === 'hello' && this.peers.has(id)) {
      this.send({ type: 'seats', seats: this.seats, slot: this.peers.get(id)!, max: this.max }, id);
      return;
    }
    if (this.host && c.type === 'hello' && !this.peers.has(id)) {
      const name = cleanName(c.name);
      if (!name) return;
      const slot = [1, 2].find((i) => i < this.max && !this.seats.some((s) => s.slot === i));
      if (this.started || slot === undefined) return this.send({ type: 'reject', started: this.started }, id);
      this.peers.set(id, slot);
      this.seats.push({ slot, name, diver: diverId(c.diver), arm: unlockedArm(c.arm,9), vows:ranks(c.vows) });
      this.roster();
    } else if (!this.host && (!this.hostId || id === this.hostId)) {
      if (c.type === 'reject' && !this.hostId) {
        this.rejected = true;
        return this.error(c.started ? 'This game has started.' : 'This game is full.');
      }
      if (c.type === 'seats') {
        if (
          ![2, 3].includes(c.max) ||
          !Array.isArray(c.seats) ||
          c.seats.length > c.max ||
          !c.seats.every((s) => s && Number.isInteger(s.slot) && s.slot >= 0 && s.slot < c.max && cleanName(s.name) === s.name) ||
          new Set(c.seats.map((s) => s.slot)).size !== c.seats.length ||
          c.seats[0]?.slot !== 0 ||
          !c.slot ||
          !c.seats.some((s) => s.slot === c.slot && s.name === this.name)
        )
          return;
        this.hostId = id;
        this.connecting.clear();
        this.peers.set(id, 0);
        this.slot = c.slot;
        this.max = c.max;
        this.seats = c.seats.map(s => ({ slot:s.slot, name:s.name, diver:diverId(s.diver), arm:unlockedArm(s.arm,9), vows:ranks(s.vows) }));
        this.onSeats();
      }
    }
    const slot = this.peers.get(id);
    if (slot === undefined) return;
    this.last.set(id, performance.now());
    if (this.host) {
      if (this.started && c.type === 'vows') {
        const seat = this.seats.find(s=>s.slot===slot);
        if (seat) seat.vows=ranks(c.vows);
        return;
      }
      if (this.started && c.type === 'pick' && typeof c.id === 'string') this.onCommand(c, slot);
    } else if (c.type === 'floor' && Number.isInteger(c.depth) && c.depth > 0 && c.depth <= 9 && Number.isSafeInteger(c.seed)) {
      this.started = true;
      this.onCommand(c, slot);
    } else if (c.type === 'resume' || (c.type === 'choices' && Array.isArray(c.ids) && c.ids.length === 3)) this.onCommand(c, slot);
  }

  private roster() {
    for (const [id, slot] of this.peers) this.send({ type: 'seats', seats: this.seats, slot, max: this.max }, id);
    this.onSeats();
  }

  private drop(id: string) {
    this.connecting.delete(id);
    if (this.closed || !this.peers.has(id)) return;
    if (!this.host) return this.error('Host left');
    const slot = this.peers.get(id);
    this.peers.delete(id);
    this.last.delete(id);
    this.seats = this.seats.filter((s) => s.slot !== slot);
    this.roster();
  }

  private error(reason: string) {
    if (!this.closed) this.fail(reason);
  }

  send(c: Command, target: string | string[] = [...this.peers.keys()]) {
    if (!this.closed) void this.control.send(c, { target }).catch(() => {});
  }

  sendTo(slot: number, c: Command) {
    for (const [id, n] of this.peers) if (slot === n) this.send(c, id);
  }

  frame(bytes: Uint8Array) {
    if (!this.closed && this.peers.size) void this.data.send(bytes, { target: [...this.peers.keys()] }).catch(() => {});
  }

  close() {
    this.closed = true;
    clearInterval(this.timer);
    void this.room.leave().catch(() => {});
  }
}
