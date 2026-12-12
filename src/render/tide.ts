import * as THREE from 'three';
import { Rng } from '../core/rng';

// Store the distance to the nearest Voronoi edge once. Two drifting samples
// form the light on the seabed. A fixed sample forms fracture lines in ice.
export function tideTexture() {
  const n = 256,
    grid = 8,
    rng = new Rng(725);
  const points = Array.from({ length: grid * grid }, () => [rng.next(), rng.next(), rng.next()]);
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x * grid) / n,
        v = (y * grid) / n;
      let first = 10,
        next = 10,
        tone = 0;
      for (let j = Math.floor(v) - 2; j <= Math.floor(v) + 2; j++)
        for (let i = Math.floor(u) - 2; i <= Math.floor(u) + 2; i++) {
          const [a, b, c] = points[((j + grid) % grid) * grid + ((i + grid) % grid)];
          const d = (u - i - a) ** 2 + (v - j - b) ** 2;
          if (d < first) {
            next = first;
            first = d;
            tone = c;
          } else next = Math.min(d, next);
        }
      const q = (y * n + x) * 4;
      data[q] = Math.min(255, (Math.sqrt(next) - Math.sqrt(first)) * 380);
      data[q + 1] = tone * 255;
      data[q + 2] = Math.min(255, Math.sqrt(first) * 255);
      data[q + 3] = 255;
    }
  const texture = new THREE.DataTexture(data, n, n);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Bronze and enamel inlay, drawn once and projected onto the actual floor
// triangles so cover, walls and door cutouts naturally interrupt the pattern.
export function sealTexture(realm = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.translate(256, 256);
  const gold = '#f9c265',
    light = '#fff1b5',
    sea = '#29d3ca';
  c.fillStyle = ['#083449', '#441c20', '#240f39'][realm];
  c.beginPath();
  c.arc(0, 0, 248, 0, Math.PI * 2);
  c.fill();
  for (const r of [249, 241, 201, 194, 176, 166]) {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.lineWidth = r === 241 || r === 194 ? 6 : 2;
    c.strokeStyle = r === 176 || r === 249 ? sea : gold;
    c.stroke();
  }
  for (let j = 0; j < 32; j++) {
    c.rotate(Math.PI / 16);
    c.strokeStyle = gold;
    c.lineWidth = 4.5;
    c.beginPath();
    c.moveTo(-22, -233);
    c.lineTo(15, -233);
    c.lineTo(15, -210);
    c.lineTo(-12, -210);
    c.lineTo(-12, -221);
    c.lineTo(5, -221);
    c.stroke();
    c.fillStyle = sea;
    c.fillRect(-2, -190, 4, 10);
    c.fillStyle = ['#176679', '#9c3826', '#744280'][realm];
    c.beginPath();
    c.moveTo(-9, -160);
    c.lineTo(0, -112);
    c.lineTo(9, -160);
    c.fill();
  }
  if (realm) {
    c.lineWidth = 7;
    c.strokeStyle = gold;
    c.fillStyle = realm === 1 ? '#ff9744' : '#a5ffe0';
    if (realm === 1) {
      // A sun wheel with four long spear-shaped rays.
      for (let i = 0; i < 12; i++) {
        c.rotate(Math.PI / 6);
        c.beginPath();
        c.moveTo(-12, -72);
        c.lineTo(0, i % 3 ? -108 : -150);
        c.lineTo(12, -72);
        c.closePath();
        c.fill();
        c.stroke();
      }
      c.beginPath();
      c.arc(0, 0, 55, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    } else {
      c.beginPath();
      c.arc(0, 0, 98, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = '#240f39';
      c.beginPath();
      c.arc(38, -27, 81, 0, Math.PI * 2);
      c.fill();
      for (let i = 0; i < 8; i++) {
        c.rotate(Math.PI / 4);
        c.fillStyle = gold;
        c.beginPath();
        c.moveTo(0, -153);
        c.lineTo(9, -132);
        c.lineTo(0, -110);
        c.lineTo(-9, -132);
        c.fill();
      }
    }
    return new THREE.CanvasTexture(canvas);
  }
  c.lineWidth = 14;
  c.strokeStyle = gold;
  c.beginPath();
  c.moveTo(0, 125);
  c.lineTo(0, -100);
  c.stroke();
  for (const s of [-1, 0, 1]) {
    const x = s * 78,
      y = s ? -80 : -137;
    if (s) {
      c.beginPath();
      c.moveTo(0, 48);
      c.quadraticCurveTo(x, 25, x, -20);
      c.lineTo(x, y + 30);
      c.stroke();
    }
    c.fillStyle = light;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 21, y + 53);
    c.lineTo(x, y + 43);
    c.lineTo(x - 21, y + 53);
    c.fill();
  }
  c.fillStyle = sea;
  c.rotate(Math.PI / 4);
  c.fillRect(16, 16, 24, 24);
  return new THREE.CanvasTexture(canvas);
}
