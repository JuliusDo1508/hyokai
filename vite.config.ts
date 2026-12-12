import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { lanRooms } from './tools/lan.mjs';

const notices = { 'LICENSE.txt': 'LICENSE', 'THIRD_PARTY_NOTICES.txt': 'THIRD_PARTY_NOTICES.md' };

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PUBLIC = join(ROOT, 'public');
// Hollowcore's original assets, kept locally (gitignored) only so the game runs while we replace them.
const PLACEHOLDER = join(ROOT, '.placeholder', 'public');
const MIME: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
};

const lines = (file: string) =>
  existsSync(join(ROOT, file))
    ? readFileSync(join(ROOT, file), 'utf8')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#'))
    : [];

/** Dev only: any file we have not made yet is served from .placeholder/public. */
function placeholders(): Plugin {
  return {
    name: 'placeholders',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = decodeURIComponent((req.url ?? '').split('?')[0]);
        const rel = normalize(url).replace(/^[\\/]+/, '');
        if (!rel || rel.includes('..')) return next();
        if (existsSync(join(PUBLIC, rel))) return next();
        const file = join(PLACEHOLDER, rel);
        if (!existsSync(file) || !statSync(file).isFile()) return next();
        res.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream');
        res.setHeader('X-Placeholder', '1');
        createReadStream(file).pipe(res);
      });
    },
  };
}

/** Build only: refuse to build while any original asset is neither replaced in public/ nor dropped on purpose. */
function shipCheck(): Plugin {
  return {
    name: 'ship-check',
    apply: 'build',
    buildStart() {
      const dropped = lines('tools/dropped-assets.txt');
      const isDropped = (p: string) => dropped.some((d) => (d.endsWith('*') ? p.startsWith(d.slice(0, -1)) : p === d));
      const missing = lines('tools/asset-manifest.txt').filter((p) => !isDropped(p) && !existsSync(join(PUBLIC, p)));
      if (missing.length) {
        this.error(
          `${missing.length} assets are still Hollowcore placeholders, e.g. ${missing.slice(0, 6).join(', ')}. ` +
            'Make our own in public/, or list them in tools/dropped-assets.txt once the code no longer needs them.',
        );
      }
    },
  };
}

export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
  server: { host: '127.0.0.1', hmr: false },
  plugins: [
    ...(process.argv.includes('--host') ? [lanRooms()] : []),
    placeholders(),
    shipCheck(),
    {
      name: 'notices',
      generateBundle() {
        for (const [fileName, from] of Object.entries(notices)) {
          this.emitFile({ type: 'asset', fileName, source: readFileSync(new URL(from, import.meta.url), 'utf8') });
        }
      },
    },
  ],
});
