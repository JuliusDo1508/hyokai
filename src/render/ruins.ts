import * as THREE from 'three';
import { RuinLibrary, ABACUS, BASE_H, type Tpl } from './ruinProps';
import { ruinMaterial } from './ruinKit';
import type { Shrine } from './shrines';
import { Rng, hashSeed } from '../core/rng';
import { realmFor } from '../data/themes';
import { C, CELL, type FloorPlan } from '../world/types';

// The submerged rim sits on the solid side of each walkable cell. Keep the
// centre lanes and all door cells clear, even around irregular room corners.
export const SEA_LEVEL = 0.76;
/** Height of the flooded wall tops that frame a room in the top-down view (about 2x SEA_LEVEL). */
export const RIM_H = 1.5;

/**
 * The top of every solid cell in the top-down view. The camera sits south of the player looking
 * north, so a wall with open floor directly north of it would lean over the play area: those cells
 * keep the old low rim (SEA_LEVEL). So do solid cells inside a room (pillars, and the corners cut off
 * irregular rooms), which would otherwise lean sideways over that room's own floor. Every other solid
 * cell, the rock between rooms, rises to RIM_H. Render-only: collision and line of sight use the cell
 * grid, not these heights.
 */
export function rimHeights(plan: FloorPlan): Float32Array {
  const { w, h, cell, region } = plan;
  const inRoom = new Uint8Array(w * h);
  for (const r of plan.rooms) {
    if (r.kind === 'corridor') continue;
    for (let z = r.z; z < r.z + r.h; z++) for (let x = r.x; x < r.x + r.w; x++) inRoom[z * w + x] = 1;
  }
  const out = new Float32Array(w * h);
  for (let z = 0; z < h; z++)
    for (let x = 0; x < w; x++) {
      const q = z * w + x;
      if (cell[q] !== C.Solid) continue;
      const low = (z > 0 && cell[q - w] !== C.Solid) || region[q] >= 0 || inRoom[q];
      out[q] = low ? SEA_LEVEL : RIM_H;
    }
  return out;
}

type Batch = { shape: Tpl; items: { matrix: THREE.Matrix4; light: number }[] };

// All visible detail stays on the solid side of the banks. Place a complete
// sculpture or cluster, then draw identical parts in spatial batches. Every
// instance shares its shape's buffers, including animated parts.
export function ruins(plan: FloorPlan, frozen: boolean, time: THREE.IUniform,
  dim: THREE.IUniform = { value: 1 }, shrines: Shrine[] = []) {
  const realm = realmFor(plan.depth);
  const lib = new RuinLibrary(realm, frozen);
  const random = new Rng(hashSeed(plan.seed, plan.depth, 34007));
  const { cell, w, region } = plan;
  const rim = rimHeights(plan);
  const occupied = new Set<number>();
  const batches = new Map<string, Batch>();
  const nearShrine = (x: number, z: number) => shrines.some(s =>
    Math.abs(s.x - x) < s.size * .5 + .86 && z > s.z - s.size && z < s.z + 2.7);
  function add(name: string, x: number, y: number, z: number, size = 1, turn = 0, height = size, light = 1) {
    const shape = lib.get(name);
    const key = [name, Math.floor(x / 24), Math.floor(z / 24)].join(',');
    let batch = batches.get(key);
    if (!batch) batches.set(key, batch = { shape, items: [] });
    const matrix = new THREE.Matrix4().makeRotationY(turn);
    matrix.scale(scale.set(size, height, size)).setPosition(x, y, z);
    batch.items.push({ matrix, light });
    return y + shape.top * height;
  }
  const scale = new THREE.Vector3();
  const gateCap = realm === 2 ? 'capCorinth' : realm === 1 ? 'capDoric' : 'capIonic';
  function column(x: number, y: number, z: number, h: number, cap: string, k: number, lit = false) {
    const dull = random.range(.9,1.13);
    add('colBase', x, y, z, k, 0, k, dull);
    const sy = y + BASE_H * k;
    const sh = Math.max(.16, h - (BASE_H + lib.get(cap).top) * k);
    const neck = add('colShaft', x, sy, z, k, 0, sh, dull);
    if (!frozen && realm !== 1 && sh > .65 && random.chance(realm === 2 ? .9 : .35))
      add('ivy', x, sy, z, k, random.range(-1,1), sh);
    const top = add(cap, x, neck, z, k, 0, k, dull);
    if (frozen && ABACUS[cap]) add('icicles', x, neck + ABACUS[cap] * k, z, k);
    if (lit) add(realm === 1 ? 'fireBowl' : realm === 2 ? 'lotus' : 'lantern', x, top, z, k);
  }

  const stone = ['rubble','drum','amphora','frieze'];
  const small = frozen ? ['crystalLow','crystalLow','rubble'] :
    realm === 1 ? ['slag','helm','forge','slag'] :
    realm === 2 ? ['bush','shrooms','asphodel','weed'] :
    ['coral','sponge','anemone','urchins','clam','weed'];
  const tall = frozen ? ['crystal','stele','crystal'] :
    realm === 1 ? ['organ','tripod','organ','stele'] :
    realm === 2 ? ['olive','cypress','olive','stele'] :
    ['fan','kelp','coral','stele','kelp'];

  function bank(x: number, y: number, z: number, high: boolean) {
    const flip = random.chance(.5) ? 1 : -1;
    const main = high ? random.pick(tall) : random.chance(.24) ? random.pick(stone) : random.pick(small);
    const k = random.range(.87,1.23) * (high ? 1 : .87);
    add(main, x - .26 * flip, y, z, k, random.range(-.6,.6));
    const count = high ? 2 : random.chance(.62) ? 1 : 0;
    for (let i=0;i<count;i++) {
      const little = random.chance(.22) ? random.pick(stone) : random.pick(small);
      const dx = (i === 0 ? .48 : -.48) * flip;
      add(little, x + dx, y, z + (i === 0 ? -.22 : .44),
          random.range(.63,.98),random.range(-1.4,1.4));
    }
    if (high && random.chance(.62))
      add(realm === 1 ? 'embers' : realm === 2 ? 'fireflies' : 'bubbles', x+.24, y+.3, z);
  }

  // Matching lit pairs mark thresholds. South-facing banks stay low, so
  // capitals and tree crowns cannot lean into the arena from the foreground.
  for (const door of plan.doors) {
    const lift = Math.hypot(plan.exit.x-(door.cx+.5)*CELL,plan.exit.z-(door.cz+.5)*CELL) < 2.9;
    const dx = door.axis === 'x' ? 1 : 0, dz = 1 - dx;
    for (const side of [-1,1]) {
      const q = (door.cz + side*dz)*w + door.cx + side*dx;
      if (cell[q] !== C.Solid || occupied.has(q)) continue;
      occupied.add(q);
      const x = (door.cx+.5)*CELL + dx*side*2.34;
      const z = (door.cz+.5)*CELL + dz*side*2.34;
      const h = cell[q-w] === C.Open ? 1.27 : lift ? 3.38 : 2.48;
      column(x, rim[q], z, h, gateCap, lift ? 1.02 : .92, true);
      add(random.pick(small),x+dz*.95,rim[q],z+dx*.93,.75);
    }
  }
  for (const site of shrines) {
    for (const side of [-1,1]) {
      const x = site.x + side * site.size * .36;
      add(realm === 1 ? 'tripod' : frozen ? 'crystalLow' : realm === 2 ? 'asphodel' : 'coral',
          x, RIM_H, site.z-.04, .84, side*.36);
    }
    add(realm === 1 ? 'embers' : realm === 2 ? 'fireflies' : 'bubbles',site.x-.25,RIM_H,site.z-.1);
  }
  for (let q = 0; q < cell.length; q++) {
    if (cell[q] !== C.Solid || occupied.has(q)) continue;
    const cx = q % w, cz = Math.floor(q / w);
    const x = (cx+.5)*CELL, z = (cz+.5)*CELL;
    const near = [q-1,q+1,q-w,q+w].filter(i => cell[i] === C.Open);
    if (!near.length || nearShrine(x,z)) continue;
    const room = plan.rooms[region[near[0]]];
    const temple = room?.kind === 'boss' || room?.kind === 'start';
    const high = !near.includes(q-w) && ![q-w-1,q-w+1].some(i => cell[i] === C.Door);
    const pillar = near.length >= 3 || (temple && (cx + cz) % 3 === 0);
    const base = rim[q];
    if (pillar || random.chance(.12)) {
      const full = high && (pillar || random.chance(.53));
      const cap = full ? random.pick([gateCap,gateCap,'capDoric']) : 'colBreak';
      const h = high ? full ? random.range(2.26,3.6) : random.range(1.23,1.86) : 1.01;
      column(x,base,z,h,cap,full ? .97 : .84, full && realm === 1 && random.chance(.53));
      if (random.chance(.7)) add(random.pick(small),x+.57,base,z+.86,.78);
    } else if (temple || random.chance(.57)) {
      bank(x,base,z,high && random.chance(temple ? .84 : .58));
    }
    if (high && !realm && !frozen && random.chance(.18)) add('fish',x,base+.61,z-.7,random.range(.72,1.02));
  }
  const material = ruinMaterial(time, dim, realm, frozen);
  const meshes: THREE.InstancedMesh[] = [];
  const color = new THREE.Color();
  for (const {shape, items} of batches.values()) {
    const mesh = new THREE.InstancedMesh(shape.geo, material, items.length);
    mesh.name = 'temple/' + shape.name;
    for (let i=0;i<items.length;i++) {
      mesh.setMatrixAt(i,items[i].matrix);
      mesh.setColorAt(i,color.setScalar(items[i].light));
    }
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += shape.pad;
    meshes.push(mesh);
  }
  return meshes;
}
