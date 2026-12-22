// Prozedurale Oberflaechen: Aus einer Hoehenkarte entstehen Farb- und Normalentextur.
import * as THREE from 'three';

function lattice(seed) { return (x, y) => { let h = Math.imul(x + seed * 131, 374761393) ^ Math.imul(y + seed * 57, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }; }
function tileNoise(seed) {
  const l = lattice(seed), f = t => t * t * (3 - 2 * t);
  return (u, v, px, py = px) => {
    const x = u * px, y = v * py, ix = Math.floor(x), iy = Math.floor(y), a = f(x - ix), b = f(y - iy), m = (n, p) => ((n % p) + p) % p;
    const g = (i, j) => l(m(i, px), m(j, py));
    return (g(ix, iy) * (1 - a) + g(ix + 1, iy) * a) * (1 - b) + (g(ix, iy + 1) * (1 - a) + g(ix + 1, iy + 1) * a) * b;
  };
}
const n = tileNoise(3), fbm = (u, v, px, py = px) => n(u, v, px, py) * 0.5 + n(u, v, px * 2, py * 2) * 0.27 + n(u, v, px * 4, py * 4) * 0.15 + n(u, v, px * 8, py * 8) * 0.08;
const edge = (d, w) => Math.min(1, Math.max(0, d / w));
const blocks = (u, v, cols, rows, gap) => {
  const r = Math.floor(v * rows), x = u * cols + (r % 2) * 0.5, c = Math.floor(x) % cols, fx = x - Math.floor(x), fy = v * rows - r;
  return [edge(Math.min(fx, 1 - fx) / cols * rows, gap) * edge(Math.min(fy, 1 - fy), gap), lattice(9)(c, r)];
};
const KINDS = {
  ground: [(u, v) => fbm(u, v, 8) * 0.6 + n(u, v, 90) * 0.4, 1.6],
  rock: [(u, v) => 1 - Math.abs(fbm(u, v, 4) * 2 - 1) * 1.1 + (fbm(u, v, 24) - 0.5) * 0.5, 3],
  bark: [(u, v) => Math.abs(fbm(u, v, 14, 3) * 2 - 1) * 1.2 + n(u, v, 60, 12) * 0.25, 3],
  plank: [(u, v) => { const c = Math.floor(u * 6), f = u * 6 - c; return (0.55 + lattice(4)(c, 1) * 0.3 + (n(u, v, 70, 4) - 0.5) * 0.35) * edge(Math.min(f, 1 - f), 0.05); }, 1.6],
  stone: [(u, v) => { const [e, k] = blocks(u, v, 4, 8, 0.12); return (0.5 + k * 0.3 + (fbm(u, v, 16) - 0.5) * 0.5) * (0.35 + e * 0.65); }, 2.6],
  shingle: [(u, v) => { const [e, k] = blocks(u, v, 10, 12, 0.08); const f = v * 12 % 1; return (0.45 + k * 0.35 + (n(u, v, 80, 20) - 0.5) * 0.2) * (0.35 + e * 0.65) * (1 - f * 0.35); }, 2.4],
  cloth: [(u, v) => 0.6 + Math.sin(u * 402) * 0.08 + Math.sin(v * 402) * 0.08 + (fbm(u, v, 6) - 0.5) * 0.5, 0.8],
  metal: [(u, v) => 0.72 + (fbm(u, v, 5) - 0.5) * 0.5 + (n(u, v, 4, 110) - 0.5) * 0.15, 0.7],
};
const cache = {};
export function surface(kind) {
  if (cache[kind]) return cache[kind];
  const S = 256, [fn, bump] = KINDS[kind], h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] = fn(x / S, y / S);
  const col = new Uint8Array(S * S * 4), nor = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, k = i * 4, g = Math.min(255, Math.max(20, 90 + h[i] * 165));
    col.set([g, g, g, 255], k);
    const dx = (h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S]) * bump, dy = (h[(y + 1) % S * S + x] - h[(y + S - 1) % S * S + x]) * bump, l = Math.hypot(dx, dy, 1);
    nor.set([127.5 - dx / l * 127, 127.5 - dy / l * 127, 127.5 + 127 / l, 255], k);
  }
  const make = (d, srgb) => { const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return cache[kind] = { map: make(col, true), normalMap: make(nor, false) };
}
export const mat = (kind, color, o = {}) => new THREE.MeshStandardMaterial({ ...surface(kind), color, roughness: 0.9, ...o });

// Blattwerk als freigestellte Karten.
export function foliage(kind) {
  const c = document.createElement('canvas'), S = c.width = c.height = 256, x = c.getContext('2d'); let q = 5;
  const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  const stroke = (x1, y1, x2, y2, w, g) => { x.strokeStyle = `rgb(${g * 0.92},${g},${g * 0.8})`; x.lineWidth = w; x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke(); };
  x.lineCap = 'round';
  if (kind === 'nadel') {
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 26; i++) {
      const t = i / 26, y = 250 - t * 240, len = (1 - t * 0.75) * 112;
      for (const s of [-1, 1]) {
        const ex = 128 + s * len, ey = y - len * 0.35; stroke(128, y, ex, ey, 2.5, 70);
        for (let k = 0; k < 18; k++) { const u = k / 18, a = 128 + (ex - 128) * u, b = y + (ey - y) * u; stroke(a, b, a + s * (4 + r() * 8), b + (r() - 0.5) * 26, 2.2, 110 + r() * 130); }
      }
    }
    stroke(128, 254, 128, 10, 5, 70);
  } else if (kind === 'laub') {
    for (let i = 0; i < 420; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 108, g = 110 + r() * 140; x.fillStyle = `rgb(${g},${g * 0.97},${g * 0.75})`; x.beginPath(); x.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 8, 4, r() * 6.28, 0, 7); x.fill(); }
  } else for (let i = 0; i < 46; i++) {
    const a = 14 + r() * 228, h = 90 + r() * 150, g = 120 + r() * 120, b = (r() - 0.5) * 70; x.fillStyle = `rgb(${g},${g},${g * 0.7})`;
    x.beginPath(); x.moveTo(a - 4.5, S); x.quadraticCurveTo(a, S - h * 0.6, a + b, S - h); x.quadraticCurveTo(a + 5, S - h * 0.5, a + 4.5, S); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
