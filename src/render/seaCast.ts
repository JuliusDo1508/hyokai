import * as THREE from 'three';
import type { Actor } from './cast';
import { type Foe, TALOS_FURNACE_LOCK, TALOS_HAMMER_HIT, TALOS_RUSH_WIND, TALOS_SLAG, talosForgeDur } from '../game/foes';

// Rigid parts in the same +Z facing, Y-up space as the imported cast. Bake
// offsets into the vertices, leaving each named joint at its animation pivot.
type XYZ = [number, number, number];
const gold = 0xffba45,
  light = 0xffed99,
  teal = 0x18767c,
  navy = 0x102547,
  jade = 0x4ae5ce;
const white = 0xd7fff9;
function joint(parent: THREE.Object3D, name: string, ...at: XYZ) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(...at);
  parent.add(group);
  return group;
}

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, tint: number, at: XYZ, glow = false) {
  const color = new THREE.Color(tint).convertSRGBToLinear();
  const count = geo.attributes.position.count;
  const rgba = new Float32Array(4 * count);
  for (let i = 0; i < count; i++) rgba.set([color.r, color.g, color.b, glow ? 0.1 : 0.7], i * 4);
  geo.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
  const mesh = new THREE.Mesh(geo);
  mesh.name = 'piece' + mesh.id;
  mesh.position.set(...at);
  parent.add(mesh);
}

function oval(parent: THREE.Object3D, color: number, at: XYZ, size: XYZ, glow = false) {
  part(parent, new THREE.SphereGeometry(1, 12, 8).scale(...size), color, at, glow);
}

function taper(parent: THREE.Object3D, color: number, a: XYZ, b: XYZ, r: number, end = 0, glow = false) {
  const start = new THREE.Vector3(...a),
    axis = new THREE.Vector3(...b).sub(start);
  const g = new THREE.CylinderGeometry(end, r, axis.length(), 10);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize()));
  part(parent, g, color, start.addScaledVector(axis, 0.5).toArray(), glow);
}

function circlet(parent: THREE.Object3D, color: number, y: number, r: number, thickness: number) {
  part(parent, new THREE.TorusGeometry(r, thickness, 6, 20).rotateX(Math.PI / 2), color, [0, y, 0]);
}

function medusa() {
  const root = new THREE.Group();
  const bell = joint(root, 'bell', 0, 0, 0);
  oval(bell, 0xb22c9c, [0, 0, 0], [0.53, 0.44, 0.53]);
  circlet(bell, 0xff86c5, -0.08, 0.52, 0.066);
  oval(bell, 0xff6195, [0, 0.26, 0], [0.43, 0.23, 0.43], true);
  oval(bell, light, [0, 0.44, 0], [0.19, 0.09, 0.19], true);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      x = Math.cos(a),
      z = Math.sin(a);
    const leg = joint(root, 't' + i, x * 0.36, -0.1, z * 0.36);
    taper(leg, 0xff72cc, [0, 0, 0], [x * 0.06, -0.45, z * 0.06], 0.08, 0.05);
    taper(leg, 0xffbd98, [x * 0.06, -0.45, z * 0.06], [x * 0.25, -0.78 - (i % 2) * 0.2, z * 0.25], 0.055);
    oval(bell, 0xffc9d4, [x * 0.425, 0.205, z * 0.425], [0.07, 0.09, 0.07], true);
  }
  for (const s of [-1, 1]) {
    oval(bell, navy, [s * 0.17, 0.08, 0.47], [0.105, 0.13, 0.07]);
    oval(bell, white, [s * 0.17, 0.11, 0.52], [0.05, 0.07, 0.04], true);
  }
  return root;
}

function manta() {
  // Hostile reads first: a plum and crimson ray with coral edges, warm against the water floor.
  const body = 0x3b1430,
    tail = 0x7a1f35,
    wingCol = 0x9b2f45,
    edge = 0xff4a3d,
    spot = 0xffd9c2;
  const root = new THREE.Group();
  oval(root, body, [0, 0, 0], [0.4, 0.25, 0.7]);
  taper(root, tail, [0, 0, -0.43], [0, 0.08, -1.54], 0.13, 0.025);
  taper(root, gold, [0, 0.08, -1.45], [0, 0.14, -1.86], 0.065);
  for (const s of [-1, 1]) {
    const wing = joint(root, 'wing' + s, s * 0.18, 0, 0);
    taper(wing, wingCol, [0, 0, 0], [s * 0.99, 0.08, -0.33], 0.58, 0.02);
    (wing.children[0] as THREE.Mesh).geometry.scale(1, 0.24, 1);
    taper(wing, edge, [0, 0.035, 0.52], [s * 1.01, 0.08, -0.34], 0.083, 0.012, true);
    taper(root, light, [s * 0.25, 0, 0.32], [s * 0.32, 0.13, 0.85], 0.094);
    oval(root, gold, [s * 0.19, 0.19, 0.32], [0.09, 0.065, 0.12], true);
    for (let i = 0; i < 3; i++)
      oval(wing, spot, [s * (0.16 + i * 0.16), 0.14 - i * 0.016, 0.1 - i * 0.12], [0.047, 0.028, 0.08], true);
  }
  return root;
}

function poseidon() {
  // A bronze sea god in oxblood and crimson with coral eyes and gems, so he never sinks into the
  // cyan water floor of his own temple. navy, teal, jade and white shadow the shared names.
  const navy = 0x3a0f22,
    teal = 0x9c2a3a,
    jade = 0xff4a3d,
    skin = 0xc0763f,
    hair = 0xeee2cc,
    white = 0xfff3dc;
  const root = new THREE.Group();
  // An armoured torso rising out of a coiled, gold-edged wave.
  taper(root, navy, [0, 0.08, 0], [0, 1.9, 0], 0.92, 0.54);
  for (let i = 0; i < 3; i++) circlet(root, i === 1 ? jade : teal, 0.25 + i * 0.33, 1.02 - i * 0.16, 0.16);
  taper(root, teal, [0, 1.25, 0], [0, 2.72, 0], 0.61, 1.03);
  circlet(root, gold, 1.58, 0.72, 0.12);
  oval(root, skin, [0, 2.75, 0], [1.05, 0.52, 0.62]);
  oval(root, gold, [0, 2.29, 0.87], [0.34, 0.46, 0.16]);
  oval(root, jade, [0, 2.3, 1], [0.17, 0.29, 0.09], true);
  const head = joint(root, 'head', 0, 3.53, 0.15);
  oval(head, hair, [0, 0, -0.22], [0.79, 0.9, 0.7]);
  oval(head, skin, [0, 0, 0.15], [0.64, 0.72, 0.56]);
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.155;
    taper(head, i % 2 ? hair : white, [x, -0.23, 0.56], [x * 0.63, -1.32 + Math.abs(x), 0.97], 0.24);
  }
  circlet(head, gold, 0.42, 0.74, 0.14);
  for (let i = 0; i < 9; i++) {
    const a = (i * 2 * Math.PI) / 9,
      x = Math.sin(a),
      z = Math.cos(a);
    taper(head, gold, [x * 0.71, 0.42, z * 0.71], [x * 1.05, 1.12 + 0.27 * z, z * 1.05], 0.18);
    oval(head, light, [x * 0.84, 0.45, z * 0.84], [0.065, 0.095, 0.065], true);
  }
  for (const s of [-1, 1]) {
    oval(head, navy, [s * 0.27, 0.03, 0.65], [0.23, 0.13, 0.08]);
    oval(head, jade, [s * 0.27, 0.03, 0.73], [0.16, 0.055, 0.055], true);
    taper(head, white, [s * 0.08, 0.1, 0.7], [s * 0.63, 0.29, 0.61], 0.11, 0.06);
    taper(head, hair, [s * 0.1, -0.16, 0.82], [s * 0.71, -0.46, 0.81], 0.16);
    oval(root, gold, [s * 1.02, 2.88, 0], [0.64, 0.44, 0.69]);
    oval(root, teal, [s * 1.1, 3.05, 0], [0.49, 0.32, 0.54]);
    taper(root, light, [s * 1.2, 3.18, 0], [s * 1.68, 3.7, -0.16], 0.18);
    const arm = joint(root, 'arm' + s, s * 1.12, 2.73, 0);
    taper(arm, skin, [0, 0, 0], [s * 0.37, -0.68, 0.5], 0.34, 0.27);
    taper(arm, gold, [s * 0.37, -0.68, 0.5], [s * 0.65, -0.28, 1.18], 0.32, 0.2);
    oval(arm, skin, [s * 0.68, -0.24, 1.2], [0.28, 0.3, 0.28]);
    if (s < 0) {
      const fork = joint(arm, 'fork', -0.68, -0.24, 1.2);
      taper(fork, gold, [0, -2.35, 0], [0, 2.06, 0], 0.082, 0.1);
      taper(fork, light, [-0.52, 1.46, 0], [0.52, 1.46, 0], 0.1, 0.1);
      for (const x of [-0.52, 0, 0.52]) {
        const h = x ? 2.28 : 2.7;
        taper(fork, gold, [x, 1.4, 0], [x, h, 0], 0.087, 0.07);
        taper(fork, light, [x, h, 0], [x, h + 0.53, 0], 0.175, 0, true);
      }
      oval(fork, jade, [0, 1.51, 0], [0.18, 0.23, 0.18], true);
    } else oval(arm, jade, [0.72, 0.08, 1.3], [0.29, 0.29, 0.29], true);
  }
  return root;
}

// Talos: a molten-bronze forge automaton. Silhouette from the top-down camera
// reads as horned crest + twin smokestacks + two oversized fists around a
// blazing furnace heart, so every forge attack has a visible body telegraph.
const bronze = 0xb8692a,
  dusk = 0x6b3a1c,
  shine = 0xe8a656,
  iron = 0x2f2724,
  plume = 0x8f2a16,
  ember = 0xff6a1a,
  molten = 0xffb23c,
  hot = 0xfff0b4;

function talos() {
  const root = new THREE.Group();
  for (const s of [-1, 1]) {
    // Legs hang from the hips so a charge can drive them independently.
    const leg = joint(root, 'leg' + s, s * 0.52, 1.3, 0);
    taper(leg, dusk, [0, 0, 0], [s * 0.1, -0.62, 0.12], 0.36, 0.3);
    oval(leg, shine, [s * 0.1, -0.64, 0.16], [0.3, 0.28, 0.3]);
    taper(leg, bronze, [s * 0.1, -0.64, 0.12], [s * 0.08, -1.18, 0], 0.34, 0.42);
    circlet(leg, iron, -1.0, 0.36, 0.06);
    oval(leg, iron, [s * 0.08, -1.2, 0.16], [0.36, 0.14, 0.52]);
    oval(leg, ember, [s * 0.08, -1.2, 0.62], [0.2, 0.06, 0.08], true);
  }
  const torso = joint(root, 'torso', 0, 1.3, 0);
  oval(torso, dusk, [0, 0.05, 0], [0.62, 0.32, 0.5]);
  circlet(torso, iron, 0.12, 0.6, 0.08);
  taper(torso, dusk, [0, 0.1, 0], [0, 0.85, 0], 0.56, 0.82);
  for (let i = 0; i < 3; i++) circlet(torso, i === 1 ? shine : bronze, 0.32 + i * 0.2, 0.62 + i * 0.07, 0.07);
  oval(torso, bronze, [0, 1.38, -0.04], [1.24, 0.92, 0.84]);
  for (const s of [-1, 1]) {
    oval(torso, shine, [s * 0.5, 1.6, 0.52], [0.5, 0.42, 0.3]);
    for (let r = 0; r < 3; r++) oval(torso, iron, [s * (0.22 + r * 0.24), 1.98 - r * 0.04, 0.42], [0.05, 0.05, 0.05]);
    // Twin smokestacks: the shape that names the boss from straight above.
    taper(torso, iron, [s * 0.46, 1.7, -0.58], [s * 0.6, 2.95, -0.78], 0.2, 0.15);
    oval(torso, ember, [s * 0.6, 2.98, -0.78], [0.15, 0.06, 0.15], true);
    oval(torso, hot, [s * 0.6, 3.02, -0.78], [0.08, 0.04, 0.08], true);
    oval(torso, bronze, [s * 1.18, 1.92, -0.02], [0.62, 0.48, 0.64]);
    oval(torso, shine, [s * 1.28, 2.1, -0.02], [0.44, 0.24, 0.48]);
    taper(torso, shine, [s * 1.4, 2.18, 0], [s * 1.78, 2.42, -0.08], 0.13);
  }
  // The furnace heart sits in a grated port; doors swing open before it vents.
  part(torso, new THREE.TorusGeometry(0.42, 0.08, 6, 20), iron, [0, 1.3, 0.78]);
  const heart = joint(torso, 'heart', 0, 1.3, 0.76);
  oval(heart, ember, [0, 0, 0], [0.36, 0.36, 0.14], true);
  oval(heart, molten, [0, 0, 0.06], [0.24, 0.24, 0.1], true);
  oval(heart, hot, [0, 0, 0.12], [0.12, 0.12, 0.06], true);
  for (const s of [-1, 1]) {
    const door = joint(torso, 'door' + s, s * 0.44, 1.3, 0.8);
    oval(door, bronze, [-s * 0.21, 0, 0.04], [0.21, 0.38, 0.05]);
    for (let r = -1; r <= 1; r++) oval(door, iron, [-s * 0.21, r * 0.2, 0.09], [0.15, 0.03, 0.025]);
  }
  const head = joint(torso, 'head', 0, 2.22, 0.12);
  oval(head, bronze, [0, 0.36, 0], [0.46, 0.5, 0.5]);
  oval(head, dusk, [0, 0.24, 0.3], [0.33, 0.4, 0.22]);
  oval(head, ember, [0, 0.36, 0.48], [0.29, 0.05, 0.04], true);
  oval(head, molten, [0, 0.16, 0.5], [0.05, 0.19, 0.03], true);
  circlet(head, shine, 0.12, 0.44, 0.06);
  // A swept forge-plume crest, with bull horns breaking the helm line.
  for (let i = 0; i < 8; i++) {
    const a = 0.25 + (i / 7) * 2.5,
      y = 0.4 + Math.sin(a) * 0.62,
      z = Math.cos(a) * 0.6;
    oval(head, plume, [0, y, z], [0.08, 0.2, 0.15]);
    oval(head, ember, [0, y + 0.14, z], [0.045, 0.08, 0.1], true);
  }
  for (const s of [-1, 1]) {
    oval(head, shine, [s * 0.36, 0.14, 0.18], [0.12, 0.24, 0.22]);
    taper(head, shine, [s * 0.36, 0.48, 0.04], [s * 0.92, 0.6, 0.26], 0.14, 0.09);
    taper(head, light, [s * 0.92, 0.6, 0.26], [s * 1.12, 1.02, 0.5], 0.09);
    const arm = joint(torso, 'arm' + s, s * 1.26, 1.86, 0);
    taper(arm, dusk, [0, 0, 0], [s * 0.22, -0.74, 0.1], 0.3, 0.26);
    oval(arm, shine, [s * 0.22, -0.76, 0.1], [0.27, 0.25, 0.27]);
    const fore = joint(arm, 'fore' + s, s * 0.22, -0.76, 0.1);
    taper(fore, bronze, [0, 0, 0], [0, -0.74, 0.3], 0.3, 0.42);
    oval(fore, ember, [s * 0.3, -0.42, 0.18], [0.04, 0.2, 0.08], true);
    // Huge articulated gauntlet: fist, knuckle plates, glowing seams, thumb.
    const fist = joint(fore, 'fist' + s, 0, -0.86, 0.36);
    oval(fist, bronze, [0, 0, 0], [0.56, 0.5, 0.56]);
    oval(fist, dusk, [0, 0.3, -0.1], [0.44, 0.22, 0.4]);
    for (let k = 0; k < 4; k++) {
      const x = -0.3 + k * 0.2;
      oval(fist, shine, [x, -0.06, 0.44], [0.12, 0.15, 0.14]);
      oval(fist, molten, [x + 0.1, -0.06, 0.48], [0.022, 0.12, 0.05], true);
    }
    oval(fist, shine, [-s * 0.44, 0.02, 0.22], [0.15, 0.22, 0.16]);
    oval(fist, ember, [0, 0.36, -0.12], [0.24, 0.05, 0.2], true);
  }
  return root;
}

// Short, swept primaries open one beat after the shoulders. All feathers
// are batched with the body, so the bird costs the same draw calls as a ray.
function sunbird() {
  const root = new THREE.Group();
  const flame = 0xff6331, scarlet = 0xb72928, wine = 0x731936, sun = 0xffd467;
  oval(root, scarlet, [0, 0, -.025], [.168, .166, .346]);
  oval(root, flame, [0, .055, .065], [.143, .149, .265], true);
  oval(root, sun, [0, .11, .269], [.121, .119, .144], true);
  taper(root, gold, [0, .135, .336], [0, .063, .524], .085, .005);
  taper(root, light, [0, .212, .298], [0, .29, -.072], .059, 0, true);
  const train = joint(root, 'train', 0, 0, -.19);
  taper(train, flame, [0, .014, 0], [0, -.07, -.8], .124, .016, true);
  taper(train, sun, [0, .1, -.06], [0, -.05, -.98], .055, 0, true);
  for (const s of [-1, 1]) {
    oval(root, wine, [s*.093, .15, .317], [.026, .034, .04]);
    taper(root, flame, [s*.06, .186, .232], [s*.138, .27, -.13], .052, 0, true);
    taper(train, scarlet, [s*.062, .006, 0], [s*.25, -.105, -.735], .087, .007);
    taper(train, gold, [s*.086, .067, -.054], [s*.226, -.064, -.63], .045, 0, true);
    const wing = joint(root, 'wing'+s, s*.114, .054, .079);
    oval(wing, scarlet, [s*.154, 0, -.053], [.23, .074, .226]);
    taper(wing, sun, [0, .04, .06], [s*.38, .09, .189], .094, .045, true);
    for (let j=0; j<3; j++) {
      taper(wing, flame, [s*(.09+.097*j), .04, .02*j],
        [s*(.16+.138*j), -.045, -.458+.051*j], .092, .01, true);
    }
    const fan = joint(wing, 'fan'+s, s*.328, .053, .106);
    for (let j=0; j<5; j++) {
      const x = s*(.598-.067*j), z = .11-.169*j;
      const point: XYZ = [x, .092-.031*j, z];
      taper(fan, [sun,gold,flame,scarlet,wine][j], [0, 0, -.037*j], point, .094, .006, j<3);
      taper(fan, light, [x*.74, .082-.024*j, z*.77], point, .032, .004, true);
    }
    oval(wing, sun, [s*.25, .084, .005], [.062, .035, .088], true);
  }
  return root;
}

export const seaModels = { medusa, manta, poseidon, talos, sunbird };

const smooth = (v: number) => {
  const k = THREE.MathUtils.clamp(v, 0, 1);
  return k * k * (3 - 2 * k);
};

/** Forge poses read only replicated fields (state, pattern, t, y, pose, pose2, phase). */
function poseTalos(a: Actor, f: Foe, t: number) {
  const b = a.bone;
  const ft = f.t;
  const pat = f.state === 'attack' ? f.pattern : '';
  const breathe = Math.sin(t * 2.2);
  let lean = 0.04 + 0.03 * breathe,
    nod = 0,
    crouch = 0,
    open = 0.35,
    glow = 1 + 0.08 * Math.sin(t * 6),
    stride = 0;
  // Per-arm raise (negative x = forward/up), spread (outward z) and elbow bend.
  const raise = [0.1 + 0.05 * breathe, 0.1 - 0.05 * breathe],
    spread = [0.18, 0.18],
    bend = [-0.35, -0.35];
  const both = (r: number, s: number, e: number) => {
    raise[0] = raise[1] = r;
    spread[0] = spread[1] = s;
    bend[0] = bend[1] = e;
  };
  if (f.state === 'hit') {
    // Roar between phases: helm back, gauntlets thrown wide, furnace flaring.
    const k = Math.sin(Math.PI * Math.min(1, ft / 0.6));
    lean = -0.3 * k;
    nod = -0.45 * k;
    both(-0.5 * k, 1.1 * k + 0.18, -0.6);
    open = 0.35 + 0.65 * k;
    glow = 1 + 0.6 * k;
  } else if (pat === 'hammer') {
    // Both fists climb overhead, hang, then fall onto the marks at the impact time.
    const up = smooth(ft / TALOS_HAMMER_HIT * 1.15),
      down = smooth((ft - TALOS_HAMMER_HIT + 0.12) / 0.12),
      rise = smooth((ft - TALOS_HAMMER_HIT - 0.35) / 0.4);
    const r = -2.75 * up * (1 - down) - 1.25 * down * (1 - rise);
    both(r, 0.25 - 0.15 * up, -0.5 * up * (1 - down) - 0.15);
    lean = -0.18 * up * (1 - down) + 0.42 * down * (1 - rise);
    crouch = 0.28 * down * (1 - rise);
    nod = 0.2 * down * (1 - rise);
    glow += 0.25 * up;
  } else if (pat === 'furnace') {
    // Doors swing open and the heart swells before each molten volley.
    const charge = smooth(ft / TALOS_FURNACE_LOCK),
      done = smooth((ft - 2.0) / 0.35);
    const beat = ft > TALOS_FURNACE_LOCK ? Math.max(0, 1 - (((ft - TALOS_FURNACE_LOCK) / 0.4) % 1) * 3) : 0;
    lean = -0.22 * charge * (1 - done) + 0.12 * beat;
    open = 0.35 + 0.65 * charge * (1 - done);
    glow = 1 + charge * (1 - done) * (0.55 + 0.15 * Math.sin(t * 30)) + 0.35 * beat;
    both(0.35 * charge * (1 - done), 0.18 + 0.85 * charge * (1 - done), -0.9 * charge);
    nod = -0.2 * charge * (1 - done);
  } else if (pat === 'slag') {
    // Alternate hands dig into the heart and hurl molten slag overhead.
    let i = TALOS_SLAG.findIndex((v) => ft < v + 0.25);
    if (i < 0) i = TALOS_SLAG.length - 1;
    const u = THREE.MathUtils.clamp((ft - (TALOS_SLAG[i] - 0.45)) / 0.7, 0, 1);
    const side = i % 2;
    const scoop = Math.sin(Math.PI * Math.min(1, u / 0.6)),
      fling = smooth((u - 0.5) / 0.3) * (1 - smooth((u - 0.85) / 0.15));
    raise[side] = -1.1 * scoop - 2.4 * fling;
    spread[side] = -0.55 * scoop + 0.2 * fling;
    bend[side] = -1.4 * scoop - 0.2;
    glow += 0.35 * scoop;
    open = 0.35 + 0.4 * scoop;
    lean = 0.12 * scoop - 0.15 * fling;
  } else if (pat === 'rush') {
    // Head down, horns forward, fists back; legs pound while the charge runs.
    const wind = smooth(ft / 0.35),
      run = f.pose,
      dazed = f.pose2;
    lean = 0.38 * wind + 0.18 * run - 0.3 * dazed;
    nod = 0.55 * wind - 0.5 * dazed;
    crouch = 0.12 * wind * (1 - run);
    both(0.65 * wind, 0.35, -0.5);
    if (ft < TALOS_RUSH_WIND) stride = 0.25 * Math.sin(ft * 14) * smooth((ft - 0.3) / 0.2);
    else stride = 0.75 * run * Math.sin(ft * 17);
    raise[0] += stride;
    raise[1] -= stride;
    glow += 0.3 * run;
  } else if (pat === 'forge') {
    // Fists driven into the floor for the whole cross of eruptions.
    const drive = smooth((ft - 0.15) / 0.3),
      done = smooth((ft - talosForgeDur(f.phase) + 0.6) / 0.4);
    const k = drive * (1 - done);
    both(-0.95 * smooth(ft / 0.2) * (1 - drive) - 1.1 * k, 0.32, -0.25);
    lean = 0.5 * k;
    crouch = 0.42 * k;
    nod = 0.25 * k;
    glow += 0.45 * k;
  } else if (pat === 'quake') {
    // Leap: tuck and raise the gauntlets, then land in a crouch.
    const air = THREE.MathUtils.clamp(f.y / 1.7, 0, 1),
      land = ft > 1.05 ? Math.sin(Math.PI * Math.min(1, (ft - 1.05) / 0.6)) : 0;
    both(-2.4 * air - 1.2 * land, 0.4 + 0.3 * land, -0.7 * air);
    lean = -0.1 * air + 0.4 * land;
    crouch = 0.35 * land;
    b['leg-1'].rotation.x = b.leg1.rotation.x = -0.9 * air;
  }
  a.group.position.y = f.y - crouch;
  b.torso.rotation.x = lean;
  b.head.rotation.x = nod + 0.03 * Math.sin(t * 1.3);
  b.head.rotation.y = 0.08 * Math.sin(t * 0.7);
  if (pat !== 'quake') {
    b['leg-1'].rotation.x = stride + crouch * 0.6 - lean * 0.5;
    b.leg1.rotation.x = -stride + crouch * 0.6 - lean * 0.5;
  }
  for (const s of [-1, 1]) {
    const i = s < 0 ? 0 : 1;
    b['arm' + s].rotation.set(raise[i], 0, s * spread[i]);
    b['fore' + s].rotation.x = bend[i];
    b['fist' + s].rotation.x = 0.15 * Math.sin(t * 2 + i);
    b['door' + s].rotation.y = s * open * 1.6;
  }
  b.heart.scale.setScalar(glow);
  a.paint.uniforms.uFlash.value += Math.max(0, glow - 1.3) * 0.18;
}

export function poseSea(a: Actor, f: Foe, t: number) {
  const b = a.bone;
  if (f.talos) return poseTalos(a, f, t);
  if (f.poseidon) {
    const lift =
      f.state === 'attack' && f.pattern === 'trident' ? Math.min(1, f.t * 4) * THREE.MathUtils.clamp((1.25 - f.t) * 10, 0, 1) : 0;
    a.group.position.y = f.y;
    b.head.rotation.x = -0.28 + Math.sin(t * 2) * 0.07;
    b['arm-1'].rotation.x = -lift * 0.75 + 0.07 * Math.sin(t * 2);
    // Keep the prongs silhouetted against the floor from the high camera.
    b.fork.rotation.x = -0.27 + lift * 0.45;
    b.fork.rotation.z = 0.47 - lift * 0.27 + 0.08 * Math.sin(t);
    b.arm1.rotation.x = -0.35 + 0.29 * Math.cos(t * 3);
    b.root.rotation.y = 0.12 * Math.sin(t * 1.7);
  } else if (f.kind === 'manta') {
    a.group.rotation.z = -f.pose * 0.5;
    for (const s of [-1, 1]) b['wing' + s].rotation.z = s * 0.49 * Math.sin(t * 6 + f.homeX);
  } else {
    const pulse = Math.sin(t * 4 + f.homeX);
    b.bell.scale.set(1 + 0.08 * pulse, 1 - 0.12 * pulse + 0.35 * f.pose, 1 + 0.08 * pulse);
    a.paint.uniforms.uFlash.value += f.pose * 0.45;
    for (let i = 0; i < 8; i++) b['t' + i].rotation.x = Math.sin(t * 4 + i * 0.8) * 0.36;
  }
}
