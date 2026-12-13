import { GUNS, type GunId } from '../data/defs';
import { armOf } from '../data/myths';
import type { Game, GameInput } from '../game/game';
import type { MoveInput } from '../game/player';

type Step = MoveInput & { seq: number; dt: number; yaw: number };
type Position = { x: number; z: number };
const silent = () => {};
const dry = () => false;

// Store actual render steps, including the ones batched into the next packet.
// Host snapshots are authoritative for collision state, health and inventory.
export class GuestPrediction {
  private steps: Step[] = [];
  private correction = { x: 0, z: 0 };
  private shotAge = Infinity;
  private shotGun?: GunId;

  reset() {
    this.steps.length = 0;
    this.correction.x = this.correction.z = 0;
    this.shotAge = Infinity;
    this.shotGun = undefined;
  }

  reconcile(g: Game, ack: number, shown: Position) {
    const p = g.local;
    if (!p.alive || g.mode !== 'play') return this.reset();
    // Ordered transport. The window is much smaller than half the sequence range.
    while (this.steps.length) {
      const ahead = (this.steps[0].seq - ack) & 65535;
      if (ahead && ahead < 32768) break;
      this.steps.shift();
    }
    // Start at the host's position and replay only movement it hasn't seen.
    // Animation, footsteps and one-shot effects must advance just once per tick.
    const { yaw, bobAmt, bobPhase, stepDist, roll, rolled, caughtShot, grabBroke } = p;
    for (const step of this.steps) {
      p.yaw = step.yaw;
      p.move(g.level, step, step.dt, silent, dry, true);
    }
    Object.assign(p, { yaw, bobAmt, bobPhase, stepDist, roll, rolled, caughtShot, grabBroke });
    const dx = p.x - shown.x, dz = p.z - shown.z;
    if (Math.hypot(dx, dz) > 3) {
      // Teleport or regroup. Don't ease through a wall.
      this.correction.x = this.correction.z = 0;
    } else {
      this.correction.x = dx;
      this.correction.z = dz;
      p.x = shown.x;
      p.z = shown.z;
    }
    this.showShot(g);
  }

  tick(g: Game, dt: number, input: GameInput, seq: number) {
    const p = g.local;
    const k = 1 - Math.exp(-dt * 12);
    p.x += this.correction.x * k;
    p.z += this.correction.z * k;
    this.correction.x *= 1 - k;
    this.correction.z *= 1 - k;
    g.predict(dt, input);
    if (!p.alive || g.mode !== 'play') return;
    const {mx, my, dash} = input;
    this.steps.push({ seq, dt, mx, my, dash, yaw:p.yaw, dyaw:0, dpitch:0 });
    // Bound replay work even when a browser is backgrounded or loses its link.
    if (this.steps.length > 180) this.steps.shift();

    // Respond on the input frame. Only the host fires real shots or applies damage.
    this.shotAge += dt;
    const gun = p.gun;
    const cooldown = p.fireRate(gun) * (p.boost === 'pRapid' ? 0.55 : 1);
    if (input.fire && !input.reload && !input.weapon && !input.cycle && !armOf(gun) &&
        p.gunState === 'ready' && p.mag[gun] > 0 && p.dashT <= 0 && p.grabT <= 0 &&
        (this.shotGun !== gun || this.shotAge >= cooldown)) {
      this.shotGun = gun;
      this.shotAge = 0;
      g.fx.muzzle(gun, g.stats.shots * 0.618);
    }
    this.showShot(g);
  }

  private showShot(g: Game) {
    const p = g.local;
    if (p.gun !== this.shotGun || p.gunState !== 'ready') {
      this.shotGun = undefined;
      return;
    }
    p.fireT = this.shotAge;
    p.fireDur = GUNS[p.gun].fireAnim;
    p.kick = Math.max(0, GUNS[p.gun].kick - this.shotAge * 6);
    p.muzzle = Math.max(0, 1 - this.shotAge * 18);
  }
}
