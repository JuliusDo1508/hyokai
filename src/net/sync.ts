import { neutralInput, type Game, type GameEvent, type GameInput } from '../game/game';
import { encodeFrame, readFrame, type MoveReplica } from './frame';
import { armOf } from '../data/myths';
import { decodeInput, encodeInput, mergeEdges } from './protocol';
import type { Session } from './session';

type Point = { x: number; z: number };
type Cue = GameEvent | [string, ...unknown[]];

export class Sync {
  private input = new Map<number, GameInput>();
  private changed = new Set<number>();
  private seen = [0, 0, 0];
  private acks = [0, 0, 0];
  private pending?: GameInput;
  private seq = 0;
  private elapsed = 0;
  private full = 0;
  private events: Cue[] = [];
  private history = new Map<number, Point>();
  private targets = new Map<Point, Point>();
  private correction = { x: 0, z: 0 };
  private lastSnapshot = performance.now();
  private synced = false;
  private untilSend = 0;

  constructor(
    private g: Game,
    private session: Session,
    private fail: (message: string) => void,
    private onSnapshot: (g: Game) => void = () => {},
  ) {
    if (session.host) {
      const { sound, near } = g;
      g.sound = (n, x, z, v) => {
        if (this.events.length < 90) this.events.push(['sound', n, x, z, v]);
        sound(n, x, z, v);
      };
      g.near = (n, v) => {
        if (g.player === g.local) near(n, v);
        else if (this.events.length < 90) this.events.push(['near', g.player.slot, n, v]);
      };
      g.fx.relay = (kind, ...args) => {
        if (this.events.length < 72) this.events.push([kind, ...args.map((n) => Math.round(n * 100) / 100)]);
      };
    }
    session.onData = (bytes, slot) => {
      if (session.host) {
        const parsed = decodeInput(bytes);
        if (!parsed) return;
        this.input.set(slot, mergeEdges(parsed.input, this.changed.has(slot) ? this.input.get(slot) : undefined));
        this.changed.add(slot);
        this.acks[slot] = parsed.seq;
        this.seen[slot] = performance.now();
      } else {
        try {
          this.targets.clear();
          const previous = g.mode;
          const fireT = g.local.fireT;
          for (const event of readFrame(g, bytes, this.move)) this.play(event);
          this.onSnapshot(g);
          // Asset loads can overlap an event packet. A later authoritative mode
          // change must still trigger the associated screen and audio locally.
          const mode = g.mode;
          if (previous !== mode && mode !== 'play' && !g.events.some((e) => e.type === mode)) g.events.push({ type: mode });
          if (!armOf(g.local.gun) && g.local.fireT < fireT && g.local.fireT < 0.1) g.fx.muzzle(g.local.gun, g.stats.shots * 0.618);
          this.lastSnapshot = performance.now();
          this.synced = true;
        } catch {
          this.fail('Invalid snapshot. Rejoin a compatible host.');
        }
      }
    };
  }

  private play(cue: Cue) {
    const g = this.g;
    if (!Array.isArray(cue)) {
      if (!cue || typeof cue !== 'object' || typeof cue.type !== 'string') throw Error('Invalid cue');
      g.events.push(cue);
      return;
    }
    const [kind, ...args] = cue;
    const [x, y, z, u, v, w, a, b, c, life, alpha, size] = args as number[];
    if (kind === 'sound' && typeof args[0] === 'string') g.sound(args[0], y ?? undefined, z ?? undefined, u);
    if (kind === 'near' && x === g.local.slot && typeof args[1] === 'string') g.near(args[1], z);
    if (kind === 'chain') g.fx.chain(x, y, z, u, v, w);
    if (kind === 'arc') g.fx.arc(x, y, z, u, v, w, a);
    if (kind === 'shot') g.fx.tracer(x, y, z, u, v, w, [a, b, c], life, alpha, size);
    if (kind === 'strike') g.fx.strike(x, y, z);
    if (kind === 'blast') g.fx.explode(x, y, z, { r: Math.min(8, u), shake: 0 });
  }

  private move: MoveReplica = (object, x, z, ack) => {
    if (!this.synced || Math.hypot(x - object.x, z - object.z) > 3 || (ack !== undefined && !this.g.local.alive)) {
      object.x = x;
      object.z = z;
      if (ack !== undefined) {
        this.history.clear();
        this.correction = { x: 0, z: 0 };
      }
    } else if (ack !== undefined) {
      // Compare like-for-like positions at the acknowledged input, leaving the
      // movement since then intact. Spread small drift over subsequent frames.
      const at = this.history.get(ack) ?? object;
      this.correction = { x: x - at.x, z: z - at.z };
    } else this.targets.set(object, { x, z });
  };

  resume() {
    this.lastSnapshot = performance.now();
    this.pending = undefined;
    this.input.clear();
    this.changed.clear();
    this.untilSend = 0;
  }

  tick(dt: number, input: GameInput) {
    const g = this.g;
    if (!this.session.host) {
      if (performance.now() - this.lastSnapshot > 15000) return this.fail('Host left');
      const k = 1 - Math.exp(-dt * 32);
      for (const [obj, target] of this.targets) {
        obj.x += (target.x - obj.x) * k;
        obj.z += (target.z - obj.z) * k;
      }
      for (const f of g.foes) if (!f.alive) f.deadT += dt;
      const p = g.local;
      const dx = this.correction.x * k,
        dz = this.correction.z * k;
      p.x += dx;
      p.z += dz;
      this.correction.x -= dx;
      this.correction.z -= dz;
      g.predict(dt, input);
      this.pending = mergeEdges(input, this.pending);
      this.elapsed += dt;
      if (this.elapsed >= 1 / 30) {
        this.elapsed %= 1 / 30;
        this.seq = (this.seq + 1) & 65535;
        this.history.set(this.seq, { x: p.x, z: p.z });
        this.history.delete((this.seq - 60) & 65535);
        this.session.frame(encodeInput(this.pending, this.seq, g.td!.aimX - p.x, g.td!.aimZ - p.z));
        this.pending = undefined;
      }
      return;
    }
    const now = performance.now();
    for (const slot of this.input.keys()) if (now - this.seen[slot] > 350) this.input.delete(slot);
    // Initial banners and radio are generated exactly once on each browser.
    const before = g.floorT === 0 ? g.events.length : 0;
    g.update(dt, input, this.input);
    for (const slot of this.changed) {
      const held = this.input.get(slot);
      if (held) this.input.set(slot, { ...neutralInput(), mx: held.mx, my: held.my, aim: held.aim, fire: held.fire, assist: held.assist });
    }
    this.changed.clear();
    this.events.push(...g.events.slice(before));
    this.untilSend -= dt;
    this.full -= dt;
    if (this.untilSend <= 0 || g.relicPending || g.events.some((e) => e.type === 'won' || e.type === 'dead' || e.type === 'lift')) {
      const bytes = encodeFrame(g, this.acks, this.full <= 0, this.events);
      this.session.frame(bytes);
      this.events.length = 0;
      if (this.full <= 0) this.full = 2;
      // Leave headroom for inputs, protocol overhead and occasional full frames.
      this.untilSend = Math.max(0, this.untilSend + 1 / 18, bytes.length / 50000 - 0.005);
    }
  }
}
