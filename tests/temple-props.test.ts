import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

// The temple art redraws the arena props. These guard what play depends on: the same footprints
// and heights, the same drums exploding, terracotta urns for mimics, and a bounded triangle cost.

// Captured from the props before the temple pass (seed 4242, 24 copies at depths 1, 2, 4, 7).
const BOX: Record<string, number[]> = {
  plinth0: [-0.69, 0, -0.69, 0.69, 1.25, 0.69],
  plinth1: [-0.69, 0, -0.69, 0.69, 1.81, 0.69],
  amphora0: [-0.589, 0, -0.48, 0.589, 1.48, 0.48],
  amphora1: [-0.589, 0, -0.48, 0.589, 1.48, 0.48],
  drum0: [-0.307, 0, -0.307, 0.307, 0.9, 0.307],
  drum1: [-0.637, 0, -0.346, 0.637, 0.9, 0.344],
  drum2: [-0.637, -0.007, -0.657, 0.637, 0.9, 0.667],
  crate0: [-0.7, 0, -0.55, 0.7, 1.3, 0.55],
  crate1: [-0.764, 0, -0.663, 0.751, 1.95, 0.649],
  crate2: [-1.226, 0, -0.616, 1.325, 1.3, 0.605],
  barrier0: [-1, 0, -0.32, 1, 1.3, 0.32],
  barrier1: [-0.7, 0, -0.32, 0.7, 1.3, 0.32],
  tank0: [-0.8, 0, -0.8, 0.8, 3.2, 0.8],
  tank1: [-0.8, 0, -0.8, 0.8, 3.2, 0.8],
};
const FOOT: Record<string, object> = {
  plinth0: { hw: 0.69, hd: 0.69, h: 1.25 },
  plinth1: { hw: 0.69, hd: 0.69, h: 1.81 },
  amphora0: { hw: 0.6, hd: 0.48, h: 1.48, round: 0.49 },
  amphora1: { hw: 0.6, hd: 0.48, h: 1.48, round: 0.49 },
  drum0: { hw: 0.3, hd: 0.3, h: 0.9, round: 0.31 },
  drum1: { hw: 0.66, hd: 0.34, h: 0.9 },
  drum2: { hw: 0.68, hd: 0.68, h: 0.9 },
  crate0: { hw: 0.72, hd: 0.58, h: 1.3 },
  crate1: { hw: 0.72, hd: 0.58, h: 1.95 },
  crate2: { hw: 1.3, hd: 0.58, h: 1.3 },
  barrier0: { hw: 1.0, hd: 0.33, h: 1.3 },
  barrier1: { hw: 0.7, hd: 0.33, h: 1.3 },
  tank0: { hw: 0.76, hd: 0.76, h: 2.7, round: 0.77 },
  tank1: { hw: 0.76, hd: 0.76, h: 2.7, round: 0.77 },
};
// Which of 64 drums of each variant explode, before the temple pass.
const HOT: Record<string, string> = {
  '4242/1/0': '0000000000100110010000000001000101000011001010010000001001010000',
  '4242/2/1': '0000011101110010100110111100011000010010110011101011101011010000',
  '71223/4/2': '1000010100111000011110101010101011111110110000010111011111100011',
  '12344/7/1': '0110010101100101101000010010110100010100000101000100111100000010',
  '12344/1/2': '0101010001011000101010101011011110110011000110000011010000110010',
};
// Triangles per prop, the most any court may spend.
const BUDGET: Record<string, number> = { plinth: 900, amphora: 800, drum: 300, crate: 160, barrier: 200, tank: 450 };

test('temple props', async (t) => {
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    logLevel: 'error',
  });
  try {
    const P = await vite.ssrLoadModule('/src/world/props.ts');
    const TP = await vite.ssrLoadModule('/src/world/templeProps.ts');
    const { courtPalette } = await vite.ssrLoadModule('/src/gen/courtyards.ts');
    const { themeFor } = await vite.ssrLoadModule('/src/data/themes.ts');
    const build = (key: string, v: number, depth: number, seed = 4242, n = 24) => {
      const props = Array.from({ length: n }, () => ({ key, v, x: 0, z: 0, rot: 0 }));
      return P.buildProps({ seed, depth, w: 1, h: 1, ceil: new Float32Array(1).fill(3.2), props });
    };

    await t.test('every court is the one its floor is painted as', () => {
      for (const seed of [4242, 71223, 12344, 8])
        for (let d = 1; d <= 9; d++) {
          const want = courtPalette(d, themeFor(d, seed));
          assert.equal(TP.biomeFor(d, seed), want, `B${d} seed ${seed}`);
          assert.equal(want, d === 2 ? 1 : d <= 3 ? 0 : d <= 6 ? 2 : 3);
        }
    });

    await t.test('footprints, heights and silhouettes stay where play expects them', () => {
      for (const [id, box] of Object.entries(BOX)) {
        const key = id.slice(0, -1);
        const v = +id.slice(-1);
        assert.deepEqual(P.propFoot(key, v), FOOT[id], id);
        const lo = [Infinity, Infinity, Infinity];
        const hi = [-Infinity, -Infinity, -Infinity];
        for (const depth of [1, 2, 4, 7]) {
          const g = build(key, v, depth);
          const a = g.attributes.position.array;
          const nr = g.attributes.normal.array;
          for (let i = 0; i < a.length; i += 3) {
            for (let j = 0; j < 3; j++) {
              assert.ok(Number.isFinite(a[i + j]), `${id} B${depth} position`);
              lo[j] = Math.min(lo[j], a[i + j]);
              hi[j] = Math.max(hi[j], a[i + j]);
            }
            assert.ok(Math.hypot(nr[i], nr[i + 1], nr[i + 2]) > 0.5, `${id} B${depth} normal`);
          }
        }
        for (let j = 0; j < 3; j++) {
          assert.ok(lo[j] >= box[j] - 0.012, `${id} reaches past its old bounds (${lo[j]} < ${box[j]})`);
          assert.ok(hi[j] <= box[j + 3] + 0.012, `${id} reaches past its old bounds (${hi[j]} > ${box[j + 3]})`);
        }
        if (key !== 'tank') assert.ok(hi[1] <= P.propFoot(key, v).h + 1e-6, `${id} rises above the height shots pass over`);
      }
    });

    await t.test('the same drums explode, and only they wear the fire', () => {
      for (const [id, want] of Object.entries(HOT)) {
        const [seed, depth, v] = id.split('/').map(Number);
        const g = build('drum', v, depth, seed, 64);
        assert.equal([...g.userData.explosive].join(''), want, id);
        const r = g.userData.ranges;
        const glow = g.attributes.glow.array;
        const idx = g.index.array;
        for (let i = 0; i < 64; i++) {
          let hot = false;
          for (let k = r[i * 2]; k < r[i * 2] + r[i * 2 + 1]; k++) if (glow[idx[k]] >= 0.9) hot = true;
          assert.equal(hot, want[i] === '1', `${id} drum ${i}`);
        }
      }
    });

    await t.test('terracotta urns keep the mimic model colours in every court, so mimics hide among them', () => {
      // tools/blender/mimic.py copies this urn: clay, gilt, one dark band
      const MIMIC = [[0.88, 0.4, 0.18], [1, 0.73, 0.28], [0.05, 0.09, 0.13]];
      for (const depth of [1, 2, 4, 7]) {
        const g = build('amphora', 1, depth, 4242, 1);
        const tint = g.attributes.tint.array;
        for (let i = 0; i < tint.length; i += 4) {
          const ok = MIMIC.some((c) => c.every((x, j) => Math.abs(x - tint[i + j]) < 1e-3));
          assert.ok(ok, `B${depth} urn vertex ${i / 4} tinted ${[...tint.slice(i, i + 3)].map((x) => x.toFixed(2))}`);
        }
      }
    });

    await t.test('only explosive drums show a hot glow from above', () => {
      for (const key of ['plinth', 'amphora', 'crate', 'barrier', 'tank'])
        for (let v = 0; v < P.propKit(key).n; v++)
          for (const depth of [1, 2, 4, 7]) {
            const g = build(key, v, depth, 4242, 6);
            const glow = g.attributes.glow.array;
            const nr = g.attributes.normal.array;
            for (let i = 0; i < glow.length; i++) assert.ok(!(glow[i] >= 0.9 && nr[i * 3 + 1] > 0.5), `${key}${v} B${depth} glows up like a drum vent`);
          }
    });

    await t.test('detail stays inside a triangle budget', () => {
      for (const [key, max] of Object.entries(BUDGET))
        for (let v = 0; v < P.propKit(key).n; v++)
          for (const depth of [1, 2, 4, 7]) {
            const g = build(key, v, depth, 4242, 24);
            const per = g.index.count / 3 / 24;
            const drums = key === 'drum' ? v + 1 : key === 'crate' && v ? 2 : 1;
            assert.ok(per <= max * drums, `${key}${v} B${depth}: ${per} triangles`);
          }
    });
  } finally {
    await vite.close();
  }
});
