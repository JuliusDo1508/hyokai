import * as THREE from 'three';
import { loadImage } from './assets';
import type { Theme } from '../data/themes';
import { courtPalette } from '../gen/courtyards';

const base = import.meta.env.BASE_URL + 'assets/tex/court/';

export const paving = (depth: number, theme: Theme) =>
  ['tide', 'frost', 'cinder', 'grove'][courtPalette(depth, theme)];

async function readPaint(name: string, small: boolean) {
  const im = await loadImage(base + name + '.webp');
  let source: HTMLImageElement | HTMLCanvasElement = im;
  if (small) {
    const page = document.createElement('canvas');
    page.width = Math.ceil(im.width / 2);
    page.height = Math.ceil(im.height / 2);
    const c = page.getContext('2d')!;
    c.imageSmoothingQuality = 'high';
    c.drawImage(im, 0, 0, page.width, page.height);
    source = page;
  }
  const tex = new THREE.Texture(source);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
  tex.minFilter = THREE.LinearMipMapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = small ? 1 : 4;
  tex.needsUpdate = true;
  return tex;
}

// Only one floor painting needs to be on the GPU. Reuse the shared atlases on
// repeated dives, and let unavailable art fall back to the procedural surface.
export class CourtArt {
  private readonly cache = new Map<string, Promise<THREE.Texture | null>>();

  constructor(private small: boolean) {}

  private get(name: string) {
    let entry = this.cache.get(name);
    if (!entry) {
      entry = readPaint(name, this.small).catch(() => {
        this.cache.delete(name);
        console.warn('Missing temple paint', name);
        return null;
      });
      this.cache.set(name, entry);
    }
    return entry;
  }

  async prepare(depth: number, theme: Theme) {
    const key = paving(depth, theme);
    const [floor, mosaic, trim, guardians, depths] = await Promise.all([
      this.get(key + '-paving'), this.get('roundels'), this.get('friezes'),
      this.get('guardians'), this.get('depths'),
    ]);
    return { floor, mosaic, trim, guardians, depths, key };
  }

  retain(current: string, next: string = '') {
    for (const [name, promise] of this.cache) {
      if (!name.endsWith('-paving') || name === current + '-paving' || name === next + '-paving') continue;
      this.cache.delete(name);
      void promise.then(tex => tex?.dispose());
    }
  }
}

export type CourtPaint = Awaited<ReturnType<CourtArt['prepare']>>;
