import * as THREE from 'three';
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

const vert = `
attribute float motion;
varying vec3 vCol;
uniform float uTime;
uniform float uDim;
void main() {
  vec4 p = instanceMatrix * vec4(position,1.);
  vec3 N = normalize(mat3(instanceMatrix) * normal);
  float wave = sin(uTime * 1.7 + p.z * 1.5 + p.x * .73);
  float h = max(0., p.y - .75);
  if (motion == 1.) p.x += (wave*.09+.08)*h;
  if (motion == 2.) {
    float phase = uTime*.58 + instanceMatrix[3].z;
    p.x += 2.4*sin(phase);
    p.z += cos(phase)*.74 + sin(uTime*5. + position.x)*.045;
  }
  float shade = .62 + .32*dot(N,vec3(-.4,.84,.36)) + .07*wave;
  shade *= .68 + .32*smoothstep(0.,1.,h);
  vCol = instanceColor * shade;
  // Dungeon mood: stone, weed and fish sink into the dark (more so low down); flames and the glowing
  // crystals (motion 3..5) keep full strength so they read as the room's warm and cold pools.
  if (motion < 2.5) vCol *= uDim * mix(.55, 1., smoothstep(.6, 3.6, p.y));
  if (motion == 3.) vCol += vec3(.07,.16,.19) * (.5 + .5*wave);
  if (motion == 4.) {
    float flame = sin(uTime*10.+p.x*4.+p.z);
    float tip = clamp(position.y+.5,0.,1.);
    p.x += tip*.11*flame;
    p.y += tip*(.23*flame+.13*wave);
    vCol = instanceColor*(1.5+.52*flame)+vec3(.64,.06,0.)*(1.-tip);
  }
  if (motion == 5.) {
    p.y += sin(uTime*1.2+p.z*3.)*.22;
    vCol = instanceColor*(1.35+.5*wave);
  }
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
const frag = `
varying vec3 vCol;
void main() { gl_FragColor = vec4(vCol,1.); }`;

type V = [number, number, number];
type Shape = 'cube' | 'shaft' | 'rod' | 'leaf' | 'shard' | 'fish';
const tau = Math.PI * 2;

export function ruins(plan: FloorPlan, frozen: boolean, time: THREE.IUniform, dim: THREE.IUniform = { value: 1 }) {
  const realm = realmFor(plan.depth);
  const [basalt, marble, pale, gold, water] = [
    [0x22475c, 0x90babb, 0xc4d9c9, 0xe6a84e, 0x36eadc],
    [0x281728, 0x9a5037, 0x563747, 0xfbac42, 0xff7621],
    [0x1c243f, 0x9e88b9, 0xd7b8d5, 0xdaac64, 0x7af9e6],
  ][realm];
  const random = new Rng(hashSeed(plan.seed, plan.depth, 34007));
  const { cell, w, region } = plan;
  const rim = rimHeights(plan);
  const templates: Record<Shape, THREE.BufferGeometry> = {
    cube: new THREE.BoxGeometry(),
    shaft: new THREE.CylinderGeometry(0.92, 1, 1, 16),
    rod: new THREE.CylinderGeometry(0.78, 1, 1, 6),
    leaf: new THREE.SphereGeometry(1, 5, 4),
    shard: new THREE.ConeGeometry(1, 1, 5),

    fish: new THREE.OctahedronGeometry(),
  };
  type Instance = { matrix: THREE.Matrix4; color: THREE.Color; motion: number };
  // Room-sized batches avoid drawing every fluted column and reef on the
  // entire floor in both the main pass and the water reflection.
  const batches = new Map<string, { shape: Shape; list: Instance[] }>();
  const obj = new THREE.Object3D();
  function add(shape: Shape, tint: number, origin: V, scale: V, yaw = 0, roll = 0, motion = 0) {
    obj.position.set(...origin);
    obj.scale.set(...scale);
    obj.rotation.set(0, yaw, roll, 'YXZ');
    obj.updateMatrix();
    const key = [shape, Math.floor(origin[0] / 27), Math.floor(origin[2] / 27)].join(',');
    if (!batches.has(key)) batches.set(key, { shape, list: [] });
    batches.get(key)!.list.push({ matrix: obj.matrix.clone(), color: new THREE.Color(tint), motion });
  }
  function column(x: number, z: number, height: number, whole: boolean, base = SEA_LEVEL) {
    const top = base + height;
    add('cube', basalt, [x, base + 0.1, z], [1.58, 0.22, 1.58]);
    add('cube', marble, [x, base + 0.26, z], [1.42, 0.13, 1.42]);
    add('shaft', pale, [x, base + height / 2 + 0.14, z], [0.5, height - 0.28, 0.5]);
    for (let j = 0; j < 10; j++) {
      const a = (tau * j) / 10;
      add(
        'rod',
        marble,
        [x + 0.46 * Math.cos(a), base + height / 2 + 0.16, z + 0.46 * Math.sin(a)],
        [0.063, height - 0.42, 0.063],
      );
    }
    for (const y of [base + 0.37, top - 0.09]) add('shaft', gold, [x, y, z], [0.57, 0.11, 0.57]);
    if (whole) {
      add('shaft', pale, [x, top + 0.04, z], [0.66, 0.18, 0.66]);
      // Gold band under a marble abacus: from the top-down camera the cap reads as carved stone
      // with a gilded rim, not as a flat unshaded gold tile.
      add('cube', gold, [x, top + 0.165, z], [1.54, 0.07, 1.54]);
      add('cube', marble, [x, top + 0.28, z], [1.4, 0.16, 1.4]);
      add('cube', pale, [x, top + 0.365, z], [1.04, 0.02, 1.04]);
    }
  }

  function brazier(x: number, y: number, z: number) {
    add('shaft', basalt, [x, y + 0.13, z], [0.49, 0.26, 0.49]);
    add('shaft', gold, [x, y + 0.28, z], [0.56, 0.095, 0.56]);
    add('shaft', water, [x, y + 0.33, z], [0.48, 0.065, 0.48], 0, 0, 4);
    for (let j = -1; j <= 1; j++) {
      const h = j ? 0.72 : 1.13;
      add('shard', j ? 0xff4f12 : 0xffbf46, [x + j * 0.22, y + 0.3 + h * 0.5, z], [0.245, h, 0.25], 0, -j * 0.26, 4);
    }
  }

  function garden(x: number, z: number, lift: number) {
    const tall = random.chance(0.32);
    if (tall) {
      const h = random.range(1.9, 3.65);
      add('rod', 0x4e2840, [x, 1.46 + lift, z], [0.14, 1.6, 0.14]);
      for (let j = 0; j < 3; j++)
        add(
          'shard',
          [0x155451, 0x217463, 0x239b72][j],
          [x, 1.16 + lift + h * 0.45 + j * 0.28, z],
          [0.85 - j * 0.18, h - j * 0.19, 0.78 - j * 0.15],
          0.7 * j,
          0,
          1,
        );
    }
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6;
      const dx = x + 0.46 * Math.cos(a),
        dz = z + 0.46 * Math.sin(a);
      add('leaf', i % 2 ? 0x1c8764 : 0x356968, [dx, 1.08 + lift, dz], [0.48, 0.37, 0.45], a, 0.3);
      if (i % 2) {
        for (let j = 0; j < 4; j++)
          add(
            'leaf',
            i === 1 ? 0xf393c4 : 0xcf4d90,
            [dx + 0.16 * Math.cos(j * 1.57), 1.48 + lift, dz + 0.16 * Math.sin(j * 1.57)],
            [0.19, 0.12, 0.18],
            j,
            0.26,
          );
        add('leaf', 0xffcf75, [dx, 1.56 + lift, dz], [0.105, 0.107, 0.1]);
      }
    }
    if (tall) add('fish', 0x85fff2, [x + 0.62, 2.4 + lift, z + 0.4], [0.105, 0.21, 0.105], 0, 0, 5);
  }

  function reef(x: number, z: number, ice: boolean, base = SEA_LEVEL) {
    const lift = base - SEA_LEVEL;
    if (realm === 1) {
      for (let i = 0; i < 4; i++) {
        const h = random.range(0.65, 2.45),
          dx = x + Math.cos(i * 1.57) * 0.53,
          dz = z + Math.sin(i * 1.57) * 0.53;
        add('rod', i % 2 ? 0x371e2a : 0x4e2930, [dx, base + h * 0.5, dz], [0.44, h, 0.44], i);
        add('rod', i % 2 ? 0x863432 : 0xec4a19, [dx, base + h * 0.74, dz], [0.435, 0.06, 0.435], i, 0, 4);
      }
      return;
    }
    if (realm === 2) return garden(x, z, lift);
    if (ice) {
      const h = random.range(1.3, frozen ? 3.8 : 2.35);
      for (let i = 0; i < 5; i++) {
        const a = (tau * i) / 5,
          r = i ? 0.42 : 0;
        const size = i ? h * random.range(0.37, 0.81) : h;
        add(
          'shard',
          [0x74dffc, 0x349fce, 0xc1f6ff, 0x5db9e9, 0x5198cf][i],
          [x + Math.cos(a) * r, base + size * 0.45, z + Math.sin(a) * r],
          [i ? 0.39 : 0.61, size, i ? 0.39 : 0.56],
          -a,
          i ? -0.32 : 0.08,
          3,
        );
      }
      return;
    }
    for (let i = 0; i < 6; i++) {
      const y = random.range(0.32, 0.97);
      add(
        'leaf',
        random.pick([0x089988, 0x1db78b, 0x1e6e70, 0x58b580]),
        [x + random.range(-0.37, 0.37), base + y * 0.72, z + random.range(-0.37, 0.37)],
        [0.12, y, 0.065],
        random.range(0, 6),
        random.range(-0.52, 0.52),
        1,
      );
    }
    if (random.chance(0.44)) {
      const tint = random.pick([0xff6450, 0xfc7c82, 0xf6a645]);
      for (const s of [-1, 0, 1]) {
        add('rod', tint, [x + 0.27 * s, 1.32 + lift, z], [0.082, 1.36, 0.082], 0, -s * 0.46);
        add('rod', tint, [x + 0.41 * s, 1.83 + lift, z + 0.14], [0.065, 0.65, 0.065], 1.2, 0.69);
        add('leaf', 0xffab71, [x + 0.56 * s, 1.95 + lift, z], [0.1, 0.16, 0.1]);
      }
    }
  }
  const along = new Set<number>();
  for (const door of plan.doors) {
    const lift = (door as { lift?: string }).lift;
    const acrossX = door.axis === 'x';
    const dx = acrossX ? 1 : 0,
      dz = 1 - dx;
    const x = (door.cx + 0.5) * CELL,
      z = (door.cz + 0.5) * CELL;
    for (const side of [-1, 1]) {
      const q = (door.cz + side * dz) * w + door.cx + side * dx;
      if (cell[q] !== C.Solid || along.has(q)) continue;
      along.add(q);
      const cx = x + dx * side * 2.34,
        cz = z + dz * side * 2.34;
      const base = rim[q];
      column(cx, cz, lift ? 3.45 : 2.42, true, base);
      if (realm === 1) brazier(cx, base + (lift ? 3.82 : 2.79), cz);
      else add('leaf', water, [cx, base + (lift ? 4.04 : 3.01), cz], [0.22, 0.32, 0.22], 0, 0, realm === 2 ? 5 : 3);
      reef(cx + dz * 0.93, cz + dx * 0.93, frozen || (!!lift && side === 1), base);
    }
  }
  for (let q = 0; q < cell.length; q++) {
    if (cell[q] !== C.Solid || along.has(q)) continue;
    const cx = q % w,
      cz = Math.floor(q / w),
      x = (cx + 0.5) * CELL,
      z = (cz + 0.5) * CELL;
    const near = [q - 1, q + 1, q - w, q + w].filter((o) => cell[o] === C.Open);
    if (!near.length) continue;
    const room = plan.rooms[region[near[0]]];
    const temple = room?.kind === 'boss' || room?.kind === 'start';
    const pillar = near.length >= 3 || (temple && (cx + cz) % 2 === 0);
    const base = rim[q];
    if (pillar || random.chance(0.14)) {
      const h = near.includes(q - w) ? 1.12 : temple ? 3.35 : random.range(1.55, 3.1);
      const full = pillar || random.chance(0.6);
      column(x, z, h, full, base);
      if (realm === 1 && full && !near.includes(q - w)) brazier(x, base + h + 0.36, z);
    }
    if (temple || random.chance(0.62)) {
      reef(x + random.range(-0.6, 0.6), z + (pillar ? 0.88 : 0), random.chance(frozen ? 0.93 : 0.05), base);
    }
    if (!realm && random.chance(0.1))
      for (let n = 0; n < 5; n++) {
        const fx = x + random.range(-1.5, 1.5),
          fz = z + random.range(-0.7, 0.7),
          y = random.range(1.26, 1.94) + base - SEA_LEVEL;
        add('fish', 0x2697b2, [fx, y, fz], [0.33, 0.1, 0.115], 0, 0, 2);
        add('fish', 0xe6ae5a, [fx - 0.31, y, fz], [0.088, 0.14, 0.03], 0, 0, 2);
      }
  }
  const material = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { uTime: time, uDim: dim } });
  const meshes: THREE.InstancedMesh[] = [];
  for (const { shape, list } of batches.values()) {
    const geo = templates[shape].clone();
    geo.setAttribute('motion', new THREE.InstancedBufferAttribute(new Float32Array(list.map((x) => x.motion)), 1));
    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((item, i) => {
      mesh.setMatrixAt(i, item.matrix);
      mesh.setColorAt(i, item.color);
    });
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += shape === 'fish' ? 2.6 : 0.5;
    meshes.push(mesh);
  }
  return meshes;
}
