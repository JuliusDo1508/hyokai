import { C, CELL, type FloorPlan } from '../world/types';
import type { Breakage } from '../game/breakage';

type Point = { x: number; z: number };
const SUB = 3;
const STEP = CELL / SUB;

// The floor grid is three metres across. A rack can divide a single tile
// into two walkable lanes, so trace the sonar on a finer grid.
export class RadarRoute {
  private plan?: FloorPlan;
  private version = -1;
  private blocked = new Uint8Array();
  private prev = new Int32Array();
  private queue = new Int32Array();
  private key = '';
  private path: Point[] = [];

  private bake(plan: FloorPlan, cover?: Breakage) {
    this.plan = plan;
    this.version = cover?.revision ?? -1;
    this.key = '';
    const width = plan.w * SUB;
    const size = width * plan.h * SUB;
    if (size !== this.blocked.length) {
      this.blocked = new Uint8Array(size);
      this.prev = new Int32Array(size);
      this.queue = new Int32Array(size);
    }
    this.blocked.fill(0);
    for (let i = 0; i < plan.props.length; i++) {
      const p = plan.props[i];
      if (p.solid <= 0 || cover?.isBroken(i)) continue;
      const extent = (p.box ? Math.hypot(p.box[0], p.box[1]) : p.solid) + 0.5;
      const c = Math.cos(p.box?.[2] ?? 0),
        s = Math.sin(p.box?.[2] ?? 0);
      for (
        let z = Math.max(0, Math.floor((p.z - extent) / STEP));
        z <= Math.min(plan.h * SUB - 1, Math.floor((p.z + extent) / STEP));
        z++
      ) {
        for (
          let x = Math.max(0, Math.floor((p.x - extent) / STEP));
          x <= Math.min(width - 1, Math.floor((p.x + extent) / STEP));
          x++
        ) {
          const dx = (x + 0.5) * STEP - p.x,
            dz = (z + 0.5) * STEP - p.z;
          const distance = p.box
            ? Math.hypot(Math.max(0, Math.abs(dx * c + dz * s) - p.box[0]), Math.max(0, Math.abs(dz * c - dx * s) - p.box[1]))
            : Math.hypot(dx, dz) - p.solid;
          if (distance < 0.46) this.blocked[z * width + x] = 1;
        }
      }
    }
  }

  to(plan: FloorPlan, player: Point, goals: Point[], cover?: Breakage, room?: number) {
    if (this.plan !== plan || this.version !== (cover?.revision ?? -1)) this.bake(plan, cover);
    const width = plan.w * SUB;
    const tile = (p: Point) => Math.floor(p.x / STEP) + width * Math.floor(p.z / STEP);
    const cell = (q: number) => Math.floor((q % width) / SUB) + plan.w * Math.floor(q / (width * SUB));
    const from = tile(player);
    const targets = goals.map(tile);
    const key = [from, room ?? -1, ...targets].join(',');
    if (key === this.key) return this.path;
    this.key = key;
    this.path = [];
    if (!targets.length) return this.path;
    const { prev, queue, blocked } = this;
    // Targets can be inside breakable cover. Prefer a clear approach and only
    // show a way through destructible scenery if it blocks the only passage.
    for (const avoid of [true, false]) {
      prev.fill(-1);
      prev[from] = from;
      queue[0] = from;
      let tail = 1;
      for (let i = 0; i < tail; i++) {
        const q = queue[i];
        if (targets.includes(q)) {
          for (let j = q; j !== from; j = prev[j]) {
            this.path.push({ x: ((j % width) + 0.5) * STEP, z: (Math.floor(j / width) + 0.5) * STEP });
          }
          this.path.reverse();
          return this.path;
        }
        for (let k = 0; k < 4; k++) {
          const n = q + (k === 0 ? -width : k === 1 ? width : k === 2 ? -1 : 1);
          if (prev[n] !== -1 || Math.abs((n % width) - (q % width)) > 1) continue;
          if (avoid && blocked[n] && !targets.includes(n)) continue;
          const index = cell(n),
            kind = plan.cell[index];
          if (kind !== C.Open && kind !== C.Door) continue;
          if (room !== undefined && (plan.region[index] !== room || kind === C.Door)) continue;
          prev[n] = q;
          queue[tail++] = n;
        }
      }
    }
    return this.path;
  }
}
