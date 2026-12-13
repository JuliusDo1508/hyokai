import { neutralInput, type Game, type GameEvent, type GameInput } from '../game/game';
import { encodeFrame, readFrame, type MoveReplica } from './frame';
import { GuestPrediction } from './prediction';
import { decodeInput, encodeInput, mergeEdges } from './protocol';
import type { Session } from './session';

type Point = { x: number; z: number };
type Target = Point & { object: Point; vx: number; vz: number };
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
  private prediction = new GuestPrediction();
  private previousInput = neutralInput();
  private localAck?: number;
  private targets = new Map<Point | number, Target>();
  private nextTargets = new Map<Point | number, Target>();
  private snapshotTime = 0;
  private age = 0;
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
          this.nextTargets.clear();
          this.localAck = undefined;
          const previous = g.mode;
          const shown = { x:g.local.x, z:g.local.z };
          for (const event of readFrame(g, bytes, this.move)) this.play(event);
          if (this.localAck === undefined) return;
          this.prediction.reconcile(g, this.localAck, shown);
          [this.targets, this.nextTargets] = [this.nextTargets, this.targets];
          this.snapshotTime = g.time;
          this.age = 0;
          this.onSnapshot(g);
          // Asset loads can overlap an event packet. A later authoritative mode
          // change must still trigger the associated screen and audio locally.
          const mode = g.mode;
          if (previous !== mode && mode !== 'play' && !g.events.some((e) => e.type === mode)) g.events.push({ type: mode });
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
    if (ack !== undefined) {
      this.localAck = ack;
      object.x = x;
      object.z = z;
      return;
    }
    // Bullets are pooled. Track them by network ID, not their recycled object.
    const key = 'id' in object && typeof object.id === 'number' ? object.id : object;
    const prior = this.targets.get(key);
    const dt = this.g.time - this.snapshotTime;
    let vx = 0, vz = 0;
    if (!this.synced || Math.hypot(x - object.x, z - object.z) > 3) {
      object.x = x;
      object.z = z;
    } else if (prior && dt > 0.015 && dt < 0.2 && Math.hypot(x - prior.x, z - prior.z) < dt * 22) {
      vx = (x - prior.x) / dt;
      vz = (z - prior.z) / dt;
    }
    this.nextTargets.set(key, { object, x, z, vx, vz });
  };

  resume() {
    this.prediction.reset();
    this.targets.clear();
    this.previousInput = neutralInput();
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
      // Carry motion between snapshots. Limit speculation during stalls and
      // direction changes, even on a very long route.
      this.age += dt;
      const lead = Math.min(0.12, this.age + Math.min(0.06, (this.session.pingMs?.get(0) ?? 0) / 2000));
      const k = 1 - Math.exp(-dt * 40);
      for (const {object, x, z, vx, vz} of this.targets.values()) {
        object.x += (x + vx * lead - object.x) * k;
        object.z += (z + vz * lead - object.z) * k;
      }
      for (const f of g.foes) if (!f.alive) f.deadT += dt;
      const p = g.local;
      const next = (this.seq + 1) & 65535;
      this.prediction.tick(g, dt, input, next);
      this.pending = mergeEdges(input, this.pending);
      this.elapsed += dt;
      const last = this.previousInput;
      const urgent = this.pending.dash || this.pending.reload || this.pending.arc || this.pending.flare ||
        this.pending.over || this.pending.pact || this.pending.weapon || this.pending.cycle ||
        this.pending.fire !== last.fire || Math.hypot(input.mx - last.mx, input.my - last.my) > 0.4;
      if (!this.session.congested && this.elapsed >= (urgent ? 1 / 60 : 1 / 30) - 1e-6) {
        this.elapsed = urgent ? 0 : Math.max(0, Math.min(this.elapsed - 1 / 30, 1 / 60));
        this.seq = next;
        this.previousInput = this.pending;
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
    // Coalesce ordinary snapshots during upload stalls. Keep queued cues and
    // always flush transitions, which may be the final tick on this floor.
    const transition = g.relicPending || g.events.some(e => e.type === 'won' || e.type === 'dead' || e.type === 'lift');
    if (transition || (this.untilSend <= 0 && !this.session.congested)) {
      const bytes = encodeFrame(g, this.acks, this.full <= 0, this.events);
      this.session.frame(bytes);
      this.events.length = 0;
      if (this.full <= 0) this.full = 2;
      // Leave headroom for inputs, protocol overhead and occasional full frames.
      this.untilSend = Math.max(0, this.untilSend + 1 / 18, bytes.length / 50000 - 0.005);
    }
  }
}
