import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { tex } from './models.js';
import { heightAt, noise, hash, ss, mix, dist, pathDist, rng, indoor, SITES, CRYPT, hushMaterial } from './world.js';

const load = src => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = './a/tex/' + src + '.webp'; });
const LAYERS = ['gras', 'erde', 'moosfels', 'schnee', 'risse'];
let arrC, arrN; const stoffe = {};
// Fotoscans in Texturfelder packen und Mauerwerk sowie Schindeln daraus zusammensetzen
export async function prepare(low) {
  const S = low ? 512 : 1024, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true });
  const pack = async (suffix, srgb) => { const im = await Promise.all(LAYERS.map(l => load(l + suffix))), d = new Uint8Array(S * S * 4 * LAYERS.length); im.forEach((m, i) => { x.drawImage(m, 0, 0, S, S); d.set(x.getImageData(0, 0, S, S).data, i * S * S * 4); }); const t = new THREE.DataArrayTexture(d, S, S, LAYERS.length); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = low ? 2 : 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  arrC = await pack('', true); arrN = await pack('_n', false);
  const [fels, moos, holz] = await Promise.all(['fels', 'moosfels', 'balken'].map(load)); stoffe.mauer = mauer(fels, moos, S); stoffe.schindel = schindel(holz, S);
}
function bumped(h, S, k) { // Hoehenfeld -> Normalentextur
  const d = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = (h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S]) * k, b = (h[(y + 1) % S * S + x] - h[(y + S - 1) % S * S + x]) * k, l = Math.hypot(a, b, 1); d.set([127.5 - a / l * 127, 127.5 + b / l * 127, 127.5 + 127 / l, 255], (y * S + x) * 4); } return d;
}
function finish(c, h, S, k) { const n = document.createElement('canvas'); n.width = n.height = S; n.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(bumped(h, S, k)), S, S), 0, 0); const t = [c, n].map((q, i) => { const t = new THREE.CanvasTexture(q); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (!i) t.colorSpace = THREE.SRGBColorSpace; return t; }); return { map: t[0], normalMap: t[1] }; }
const blur = (h, S) => { const o = new Float32Array(h.length); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) o[y * S + x] = (h[y * S + x] * 2 + h[y * S + (x + 1) % S] + h[y * S + (x + S - 1) % S] + h[(y + 1) % S * S + x] + h[(y + S - 1) % S * S + x]) / 6; return o; };
function mauer(fels, moos, S) {
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }), r = rng(12); x.drawImage(fels, 0, 0, S, S); x.fillStyle = 'rgba(62,58,52,.72)'; x.fillRect(0, 0, S, S); const H = new Float32Array(S * S);
  // Bruchsteine: Reihen verschiedener Hoehe, Steine verschiedener Breite, runde Ecken
  let y = 0; const rows = [.11, .14, .1, .13, .12, .15, .11, .14]; for (const q of rows) { const h = q * S; let u = -r() * .1 * S; const end = u + S; while (u < end - 2) { let w = Math.min((.13 + r() * .17) * S, end - u); if (end - u - w < .07 * S) w = end - u; for (const o of [0, S]) { const sr = r; const g = S * .008, X = u + o + g, Y = y + g, W = w - 2 * g, B = h - 2 * g; x.save(); x.beginPath(); { const j = () => (r() - .5) * S * .016, k = S * .02, pts = [[X + k, Y + j()], [X + W / 2, Y + j() * .8], [X + W - k, Y + j()], [X + W + j() * .5, Y + k], [X + W + j() * .5, Y + B - k], [X + W - k, Y + B + j()], [X + W / 2, Y + B + j() * .8], [X + k, Y + B + j()], [X + j() * .5, Y + B - k], [X + j() * .5, Y + k]]; const M = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; x.moveTo(...M(pts[9], pts[0])); pts.forEach((q, i) => x.quadraticCurveTo(...q, ...M(q, pts[(i + 1) % 10]))); } x.clip(); const im = (Math.floor(u * 7 + y) % 3) ? moos : fels, sx = (u * 3.7 + y * 1.3 + 9999) % (im.width * .6); x.drawImage(im, sx, (y * 2.9) % (im.height * .6), im.width * .4 * w / (h * 1.5) , im.height * .28, X, Y, W, B); x.fillStyle = `rgba(150,146,138,${.38 + r() * .2})`; x.fillRect(X, Y, W, B); const k = r(); x.fillStyle = k < .5 ? `rgba(20,18,16,${k * .5})` : `rgba(235,228,212,${(k - .5) * .35})`; x.fillRect(X, Y, W, B); x.restore(); } u += w; } y += h; }
  const d = x.getImageData(0, 0, S, S).data; for (let i = 0; i < S * S; i++) { const l = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765; H[i] = ss(.2, .42, l) * .5 + l * .5; } let h = H; for (let i = 0; i < 4; i++) h = blur(h, S); return finish(c, h, S, 5);
}
function schindel(holz, S) {
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), r = rng(8); const R = 6, h = S / R, H = new Float32Array(S * S).fill(.5);
  for (let i = 0; i < R; i++) { let u = 0; while (u < S) { const w = Math.min((.08 + r() * .08) * S, S - u); x.save(); x.beginPath(); x.rect(u, i * h, w, h); x.clip(); x.translate(u + w / 2, i * h + h / 2); x.rotate(Math.PI / 2); const q = holz.width; x.drawImage(holz, r() * q * .5, r() * q * .7, q * .4, q * .2, -h / 2, -w / 2, h, w); x.restore(); const k = r(); x.fillStyle = k < .6 ? `rgba(10,10,12,${k * .5})` : `rgba(190,180,165,${(k - .6) * .3})`; x.fillRect(u, i * h, w, h); const g = x.createLinearGradient(0, i * h, 0, i * h + h); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(.25, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(u, i * h, w, h); x.fillStyle = 'rgba(0,0,0,.65)'; x.fillRect(u, i * h, S * .004, h); u += w; } }
  return finish(c, H, S, 1);
}
export const stoff = name => stoffe[name];
const scan = (name, rep, o = {}) => new THREE.MeshStandardMaterial({ map: tex(name, { rep }), normalMap: tex(name + '_n', { rep, srgb: false }), roughness: .92, ...o });
export { scan };

// ------------------------------------------------------------------ Boden
const TRI = `
  vec4 tapC(float l, vec2 u, vec2 dx, vec2 dy){ return textureGrad(tC, vec3(u, l), dx, dy); }
  vec3 tapN(float l, vec2 u, vec2 dx, vec2 dy){ return textureGrad(tN, vec3(u, l), dx, dy).xyz * 2. - 1.; }`;
export function groundWeights(x, z, h, slope) { // Erde, Fels, Schnee, Salz
  const r = Math.hypot(x, z), line = r > 215 ? 58 : 19, n = noise(x * .09, z * .09);
  const erde = Math.max((1 - ss(1, 3.6, pathDist(x, z) + n - .5)), (1 - ss(6, 16, r + n * 4)) * .9, ss(.62, .8, noise(x * .05 + 11, z * .05)) * .55 * ss(30, 45, r), (1 - ss(3, 8, dist(CRYPT, x, z))) * .8);
  return [erde, Math.max(ss(.75, 1.7, slope + (n - .5) * .5), ss(17, 27, h) * .8, ss(205, 240, r)), ss(line, line * 1.3, h + n * 6) * (1 - ss(1.7, 3.2, slope)), 1 - ss(46, 68, dist(SITES.salz, x, z) + n * 6)];
}
export function landscape(scene, low) {
  const build = (g, farN) => {
    const p = g.attributes.position, W = new Float32Array(p.count * 4), T = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i); let h = heightAt(x, z), e = farN ? 6 : 1.5, r = Math.hypot(x, z); if (farN) { const k = ss(228, 300, r); h += k * ((1 - Math.abs(noise(x * .055, z * .055) * 2 - 1)) * 13 + noise(x * .12 + 5, z * .12) * 4 - 7) * Math.min(1, h / 45); }
      const slope = (Math.abs(heightAt(x + e, z) - h) + Math.abs(heightAt(x, z + e) - h)) * 1.5 / e; p.setY(i, h); W.set(groundWeights(x, z, h, slope), i * 4); T[i] = (1 - ss(30, 62, dist(SITES.hain, x, z))) - ss(.45, .8, noise(x * .03 + 40, z * .03)) * .8;
    }
    g.setAttribute('aW', new THREE.BufferAttribute(W, 4)); g.setAttribute('aT', new THREE.BufferAttribute(T, 1)); g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
  };
  const material = (scale, far) => hushMaterial(new THREE.MeshStandardMaterial({ roughness: .95 }), 0, sh => {
    sh.uniforms.tC = { value: arrC }; sh.uniforms.tN = { value: arrN };
    sh.vertexShader = 'attribute vec4 aW; attribute float aT; varying vec4 vW; varying float vT; varying vec3 vP, vG;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = aW; vT = aT; vP = position; vG = normal;');
    sh.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray tC, tN; varying vec4 vW; varying float vT; varying vec3 vP, vG; vec3 gN; float gR;\n${TRI}
      float vh(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(vh(i), vh(i+vec2(1,0)), f.x), mix(vh(i+vec2(0,1)), vh(i+vec2(1,1)), f.x), f.y); }\n` + sh.fragmentShader.replace('#include <map_fragment>', `
      vec2 u = vP.xz * ${scale.toFixed(3)}; mat2 rot = mat2(.8, -.6, .6, .8); vec2 u2 = rot * u * .37 + .5, dx = dFdx(u), dy = dFdy(u), dx2 = rot * dx * .37, dy2 = rot * dy * .37;
      float mac = vn(vP.xz * .045) * .6 + vn(vP.xz * .17) * .4, br = smoothstep(.35, .65, vn(vP.xz * .21 + 7.)), camD = length(vViewPosition); br = mix(br, .75, smoothstep(12., 60., camD));
      float w[5]; w[1] = vW.x; w[2] = vW.y; w[4] = vW.w * (1. - vW.y); w[3] = vW.z; w[1] *= 1. - w[2]; w[0] = max(0., 1. - w[1] - w[2] - w[4]);
      vec3 col = vec3(0.), nn = vec3(0.); float sum = 0., rough = 0.;
      for (int i = 0; i < 5; i++) { if (w[i] < .02) continue; float l = float(i); vec3 c, n;
        if (i == 2) { vec3 b = pow(abs(normalize(vG)), vec3(5.)); b /= b.x + b.y + b.z; vec3 q = vP * ${(scale * .62).toFixed(3)}; vec3 qx = dFdx(q), qy = dFdy(q); c = vec3(0.); n = vec3(0.);
          if (b.y > .05) { c += b.y * tapC(l, q.xz, qx.xz, qy.xz).rgb; n += b.y * tapN(l, q.xz, qx.xz, qy.xz); } if (b.x > .05) { c += b.x * tapC(l, q.zy, qx.zy, qy.zy).rgb; n += b.x * tapN(l, q.zy, qx.zy, qy.zy); } if (b.z > .05) { c += b.z * tapC(l, q.xy, qx.xy, qy.xy).rgb; n += b.z * tapN(l, q.xy, qx.xy, qy.xy); }
          vec3 big = tapC(l, q.xz * .17 + q.y * .1, qx.xz * .17, qy.xz * .17).rgb; float g0 = dot(c, vec3(.33)); c = mix(vec3(g0), c, .55) * (.55 + 1.6 * dot(big, vec3(.33))) * vec3(.80, .78, .77); n.xy *= 1.4;
        } else { c = mix(tapC(l, u, dx, dy).rgb, tapC(l, u2, dx2, dy2).rgb, br); n = mix(tapN(l, u, dx, dy), tapN(l, u2, dx2, dy2), br); }
        float lum = dot(c, vec3(.33));
        if (i == 0) { c = mix(vec3(lum), c, .75) * mix(vec3(1.05, 1.0, .72), vec3(.62, .92, .55), clamp(.5 + vT * .5, 0., 1.)) * (.62 + mac * .55); }
        if (i == 1) c = mix(vec3(lum), c, .8) * vec3(.62, .56, .5) * (.6 + mac * .7);
        if (i == 4) c = mix(vec3(lum), c, .28) * vec3(.98, 1., 1.02) * (.7 + mac * .5);
        if (i == 3) c *= vec3(.86, .9, .96);
        float k = i == 3 ? 0. : pow(w[i], 1.3) * (.18 + lum * lum * 2.2); if (i == 3) { col = mix(col / max(sum, 1e-4), c, smoothstep(.25, .75, w[3] + (mac - .5) * .5)); nn = mix(nn / max(sum, 1e-4), n, w[3]); rough = mix(rough / max(sum, 1e-4), .6, w[3]); sum = 1.; if (w[4] < .02) break; continue; }
        col += c * k; nn += n * k; rough += (i == 1 ? .88 : i == 4 ? .8 : .97) * k; sum += k; }
      col /= sum; nn /= sum; gR = rough / sum; gN = nn; diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
      .replace('#include <normal_fragment_maps>', `vec3 wn = normalize(vG); wn = normalize(wn + (vec3(1., 0., 0.) * gN.x + vec3(0., 0., -1.) * gN.y) * ${far ? '1.3' : '1.0'}); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);`);
  }, 'boden' + far);
  const N = low ? 200 : 330, near = new THREE.Mesh(build(new THREE.PlaneGeometry(460, 460, N, N).rotateX(-Math.PI / 2)), material(.34, false)); near.receiveShadow = true;
  const far = new THREE.Mesh(build(new THREE.RingGeometry(222, 660, low ? 200 : 420, low ? 50 : 110).rotateX(-Math.PI / 2), true), material(.045, true)); far.position.y = -.6; scene.add(near, far); near.name = 'boden';
}

// ------------------------------------------------------------------ Baeume
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function tube(P, R, seg, uvk = 1) { // Ast entlang einer Punktfolge
  const pos = [], uv = [], I = [], up = V(.2, 0, 1).normalize(), a = V(), b = V(), t = V(); let len = 0;
  P.forEach((p, i) => { t.subVectors(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]).normalize(); a.crossVectors(t, up).normalize(); b.crossVectors(t, a); if (i) len += p.distanceTo(P[i - 1]); for (let j = 0; j <= seg; j++) { const q = j / seg * 6.283; pos.push(p.x + (a.x * Math.cos(q) + b.x * Math.sin(q)) * R[i], p.y + (a.y * Math.cos(q) + b.y * Math.sin(q)) * R[i], p.z + (a.z * Math.cos(q) + b.z * Math.sin(q)) * R[i]); uv.push(j / seg * uvk, len * .35); } });
  for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < seg; j++) { const o = i * (seg + 1) + j; I.push(o, o + 1, o + seg + 1, o + 1, o + seg + 2, o + seg + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
class Leaves {
  constructor(center) { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.o = center; }
  add(at, dir, side, w, l, col, droop = 0, uv = [0, 1]) { // gebogene Karte vom Astpunkt nach aussen
    const k = this.p.length / 3, d = V().copy(dir), s = V().copy(side), q = V().copy(at), n = V(), N = 2; for (let i = 0; i <= N; i++) { for (const e of [-.5, .5]) { const x = q.x + s.x * e * w, y = q.y + s.y * e * w, z = q.z + s.z * e * w; this.p.push(x, y, z); n.set(x, y, z).sub(this.o); n.y *= 1.1; n.normalize(); n.y += .3; n.normalize(); this.n.push(n.x, n.y, n.z); this.u.push(uv[0] + (e + .5) * (uv[1] - uv[0]), i / N); const sh = .55 + .45 * Math.min(1, n.set(x, 0, z).length() / (this.R ?? 2.2)); this.c.push(col.r * sh, col.g * sh, col.b * sh); } q.addScaledVector(d, l / N); d.y -= droop; d.normalize(); } for (let i = 0; i < N; i++) { const o = k + i * 2; this.i.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(this.i); return g; }
}
function tree(kind, r, low) {
  const wood = [], q = low ? .6 : 1, W = new THREE.Color(1, 1, 1); let L;
  const spread = (d, a, roll) => { const s = V().crossVectors(d, Math.abs(d.y) > .95 ? V(1) : V(0, 1)).normalize(); return V().copy(d).applyAxisAngle(s, a).applyAxisAngle(d, roll).normalize(); };
  if (kind.includes('fichte')) {
    const H = 13 + r() * 4, snow = kind[0] === 's'; L = new Leaves(V(0, H * .35, 0)); L.R = 2.6; wood.push(tube(Array.from({ length: 7 }, (_, i) => V(Math.sin(i * 1.3) * .05, i / 6 * H - .3, Math.cos(i) * .05)), [.36, .27, .22, .17, .12, .07, .02], 9, 2));
    const rows = Math.round(24 * (low ? .7 : 1)); for (let i = 0; i < rows; i++) { const t = i / (rows - 1), y = 1.3 + (H - 1.6) * t, len = (3.5 * Math.pow(1 - t, .85) + .55) * (.85 + r() * .3), n = Math.round((7.5 - t * 3.5)); for (let k = 0; k < n; k++) { const a = k / n * 6.283 + i * 2.4 + r() * .5, e = .28 - (1 - t) * .5 + r() * .15, d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), s = V(-Math.sin(a), 0, Math.cos(a)), c = W.clone().setRGB(.62, .74, .62).multiplyScalar(.75 + r() * .35); if (snow) c.lerp(new THREE.Color(1.6, 1.75, 1.9), .25 + r() * .35); const at = V(0, y + r() * .25, 0).addScaledVector(d, .1); for (const tl of low ? [0] : [-.42, .42]) L.add(at, d, V().copy(s).applyAxisAngle(d, tl + (r() - .5) * .3), len * .86, len, c, .10 + (1 - t) * .1); } }
    for (let k = 0; k < 4; k++) L.add(V(0, H - 1.5, 0), V(0, 1, 0), V(Math.cos(k * .8), 0, Math.sin(k * .8)), .9, 1.7, W.clone().setRGB(.7, .85, .7)); return [mergeGeometries(wood), L.geo()];
  }
  const eiche = kind === 'eiche', cy = eiche ? 6.5 : 6; L = new Leaves(V(0, cy - 1, 0)); L.R = eiche ? 5 : 2;
  const grow = (p, d, len, rad, depth) => {
    const n = 5, P = [p.clone()], R = [rad], dir = d.clone(), q0 = p.clone(); for (let i = 1; i <= n; i++) { dir.x += (r() - .5) * (eiche ? .5 : .22); dir.z += (r() - .5) * (eiche ? .5 : .22); dir.y += (depth ? .06 : .04) + (r() - .5) * .15; dir.normalize(); q0.addScaledVector(dir, len / n); P.push(q0.clone()); R.push(rad * (1 - i / n * (depth === 0 && !eiche ? .85 : .55))); } wood.push(tube(P, R, depth === 0 ? 10 : depth === 1 ? 6 : 4, depth === 0 ? 2 : 1));
    const last = depth >= (eiche ? 2 : 1), kids = last ? 0 : eiche ? [7, 4][depth] : 13;
    for (let k = 0; k < kids; k++) { const t = eiche ? (depth ? .35 + .65 * k / kids : .55 + .45 * k / kids) : .3 + .7 * k / kids, f = t * n, i = Math.min(n - 1, Math.floor(f)), at = P[i].clone().lerp(P[i + 1], f - i), a = eiche ? .75 + r() * .45 : .95 - t * .4, ax = V().subVectors(P[i + 1], P[i]).normalize(); grow(at, spread(ax, a, k * 2.4 + r()), len * (eiche ? [.85, .55][depth] : (.42 - .2 * t)) * (.8 + r() * .4), R[i] * (eiche ? .5 : .34), depth + 1); }
    if (last || depth === (eiche ? 1 : 0)) { const m = Math.round((last ? (eiche ? 7 : 6) : eiche ? 3 : 7) * q); for (let k = 0; k < m; k++) { const t = last ? .2 + .8 * k / m : .6 + .4 * k / m, f = Math.min(n - .01, t * n), i = Math.floor(f), at = P[i].clone().lerp(P[i + 1], f - i), ax = V().subVectors(P[i + 1], P[i]).normalize(), dd = spread(ax, .5 + r() * .6, r() * 6.28), s = V().crossVectors(dd, V(r() - .5, r() - .2, r() - .5)).normalize(), z = (eiche ? 1.9 : 1.25) * (.8 + r() * .45) / Math.sqrt(q), c = W.clone(); if (eiche) c.setRGB(.55, .66, .42).multiplyScalar(.8 + r() * .5); else c.setRGB(.82, .74, .5).lerp(new THREE.Color(.55, .62, .35), r() * .5).multiplyScalar(.75 + r() * .35); L.add(at, dd, s, z, z, c, .12); } }
  };
  grow(V(0, -.3, 0), V((r() - .5) * .1, 1, (r() - .5) * .1), eiche ? 5.4 : 8.5, eiche ? .62 : .17, 0); return [mergeGeometries(wood), L.geo()];
}
// Fels: mehrfach gestoerte Kugel mit flachen Bruchkanten
export function rockGeo(seed = 1, detail = 5) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, v = V(), r = rng(seed), cuts = Array.from({ length: 11 }, () => [V(r() - .5, (r() - .5) * .9, r() - .5).normalize(), .62 + r() * .3]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let k = 1; for (const [n, d] of cuts) { const q = v.dot(n); if (q * k > d) k = d / q; } k *= .92 + noise(v.x * 2.3 + seed, v.y * 2.3 + v.z * 1.9) * .18 + noise(v.x * 7 + 3, v.y * 7 + v.z * 6) * .06; p.setXYZ(i, v.x * k * 1.35, v.y * k * .95, v.z * k * 1.1); } g.computeVertexNormals(); return g;
}
export function felsMat(o = {}, scale = .5) { // von drei Seiten projiziert, Moos auf waagerechten Flaechen
  return hushMaterial(new THREE.MeshStandardMaterial({ roughness: .9, ...o }), 0, sh => {
    sh.uniforms.tC = { value: arrC }; sh.uniforms.tN = { value: arrN };
    sh.vertexShader = 'varying vec3 vQ, vWn;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      mat4 wm = modelMatrix;
      #ifdef USE_INSTANCING
        wm = modelMatrix * instanceMatrix;
      #endif
      vQ = (wm * vec4(position, 1.)).xyz * ${scale.toFixed(3)}; vWn = normalize(mat3(wm) * normal);`);
    sh.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray tC, tN; varying vec3 vQ, vWn; vec3 gN;\n${TRI}\n` + sh.fragmentShader.replace('#include <map_fragment>', `
      vec3 b = pow(abs(vWn), vec3(4.)); b /= b.x + b.y + b.z; vec3 qx = dFdx(vQ), qy = dFdy(vQ); vec3 c = b.x * tapC(2., vQ.zy, qx.zy, qy.zy).rgb + b.y * tapC(2., vQ.xz, qx.xz, qy.xz).rgb + b.z * tapC(2., vQ.xy, qx.xy, qy.xy).rgb;
      vec3 n1 = tapN(2., vQ.zy, qx.zy, qy.zy), n2 = tapN(2., vQ.xz, qx.xz, qy.xz), n3 = tapN(2., vQ.xy, qx.xy, qy.xy); gN = b.x * vec3(0., n1.y, n1.x) + b.y * vec3(n2.x, 0., -n2.y) + b.z * vec3(n3.x, n3.y, 0.);
      float g0 = dot(c, vec3(.33)); c = mix(vec3(g0), c, .6) * 1.15; float moss = smoothstep(.55, .9, vWn.y + (g0 - .4) * .9); vec3 gm = tapC(0., vQ.xz * 1.4, qx.xz * 1.4, qy.xz * 1.4).rgb; c = mix(c, gm * vec3(.62, .8, .5), moss * .75); diffuseColor.rgb *= c;`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vWn * faceDirection + gN * 1.1), 0.)).xyz);');
  }, 'fels' + scale + (o.vertexColors ? 1 : 0));
}
export function scatter(scene, colliders, low) {
  const r = rng(77), lists = { fichte: [], schneefichte: [], birke: [], eiche: [], fels: [] };
  for (let i = 0; i < 4200; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 226, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (pathDist(x, z) < 4.5 || dist(SITES.dorf, x, z) < 31 || dist(SITES.turm, x, z) < 33 || dist(CRYPT, x, z) < 10) continue;
    if (['hain', 'grat', 'salz'].some(k => dist(SITES[k], x, z) < 13)) continue;
    const h = heightAt(x, z), salz = dist(SITES.salz, x, z) < 64; let k = r() < .65 ? 'fichte' : 'birke';
    if (dist(SITES.hain, x, z) < 55) k = r() < .75 ? 'eiche' : 'fichte'; else if (h > 15) k = 'schneefichte'; if (salz || r() < .12) k = 'fels';
    if (k !== 'fels' && noise(x * .025 + 70, z * .025) < .42 && dist(SITES.hain, x, z) > 55) continue; if (r() > { fichte: .5, birke: .4, eiche: .75, schneefichte: .35, fels: salz ? .12 : .9 }[k]) continue;
    const s = .75 + r() * .6, gap = { eiche: 6, fels: 2 }[k] ?? 3.4; if (Object.values(lists).some(l => l.some(o => Math.hypot(o.x - x, o.z - z) < gap))) continue;
    lists[k].push({ x, z, y: h - .15, s, a: r() * 6.28 }); colliders.push({ x, z, r: { fels: 1.1, eiche: .75 }[k] ? { fels: 1.1, eiche: .75 }[k] * s : .35 * s, tall: k === 'eiche' });
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), chunks = [];
  // Je Feld von 90 m ein Block, damit ausserhalb des Bildes nichts gezeichnet wird
  const place = (geo, material, list, shadow = true, flat = 0) => {
    const by = new Map(); list.forEach(o => { const k = Math.floor(o.x / 90) + ',' + Math.floor(o.z / 90); by.set(k, [...(by.get(k) ?? []), o]); });
    for (const l of by.values()) { const mesh = new THREE.InstancedMesh(geo, material, l.length); l.forEach((o, i) => mesh.setMatrixAt(i, m.compose(V(o.x, o.y, o.z), q.setFromEuler(e.set(flat * Math.sin(o.a * 7), o.a, flat * Math.cos(o.a * 5))), V(o.s, o.s * (flat ? .75 + .4 * Math.abs(Math.sin(o.a * 3)) : 1), o.s)))); mesh.computeBoundingSphere(); mesh.castShadow = shadow; mesh.receiveShadow = true; scene.add(mesh); chunks.push(mesh); }
  };
  const leaf = n => hushMaterial(new THREE.MeshStandardMaterial({ map: tex('laub_' + n, { wrap: false }), vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, roughness: .8, envMapIntensity: .6 }), .006);
  const bark = (c) => hushMaterial(scan('borke', 1, { color: c }), .002), LM = { fichte: leaf('pine'), birke: leaf('aspen'), eiche: leaf('oak') }, BM = { fichte: bark(0x9a8a7c), birke: bark(0xe8e2d6), eiche: bark(0xb0a595) }; LM.schneefichte = LM.fichte; BM.schneefichte = BM.fichte;
  for (const [k, list] of Object.entries(lists)) {
    if (k === 'fels') { for (let v = 0; v < 3; v++) place(rockGeo(v * 7 + 3, low ? 12 : 22), felsMat(), list.filter((_, i) => i % 3 === v), true, .25); continue; }
    for (let v = 0; v < 2; v++) { const [wood, lf] = tree(k, rng(v * 31 + k.length), low), l = list.filter((_, i) => i % 2 === v); place(wood, BM[k], l); place(lf, LM[k], l); }
  }
  // Farne und Jungwuchs im Hain und am Waldrand
  const fern = new Leaves(V(0, -.6, 0)); fern.R = .5; for (let i = 0; i < 9; i++) { const a = i * .7 + r() * .3, d = V(Math.cos(a) * .6, .8, Math.sin(a) * .6).normalize(), c = Math.floor(r() * 3); fern.add(V(), d, V(-Math.sin(a), 0, Math.cos(a)), .24, .85 + r() * .3, new THREE.Color(1.5, 1.6, .9).multiplyScalar(.8 + r() * .4), .5, [c / 3, (c + 1) / 3]); }
  const fl = []; for (let i = 0; i < (low ? 1200 : 4200); i++) { const a = r() * 6.283, inH = r() < .5, d = Math.sqrt(r()) * (inH ? 52 : 190), x = (inH ? SITES.hain.x : 0) + Math.cos(a) * d, z = (inH ? SITES.hain.z : 0) + Math.sin(a) * d, h = heightAt(x, z); if (h > 15 || h < 1 || pathDist(x, z) < 2.5 || dist(SITES.dorf, x, z) < 27 || dist(SITES.salz, x, z) < 66 || dist(SITES.turm, x, z) < 30 || dist(CRYPT, x, z) < 6 || dist(SITES.hain, x, z) < 4 || (!inH && noise(x * .025 + 70, z * .025) < .5)) continue; fl.push({ x, z, y: h - .04, s: .6 + r() * .7, a: r() * 6.28 }); }
  place(fern.geo(), hushMaterial(new THREE.MeshStandardMaterial({ map: tex('farn', { wrap: false }), vertexColors: true, alphaTest: .4, side: THREE.DoubleSide, roughness: .85 }), .05), fl, false);
  const peb = []; for (let i = 0; i < (low ? 500 : 1500); i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 195, x = Math.cos(a) * d, z = Math.sin(a) * d; if (dist(SITES.dorf, x, z) < 10) continue; peb.push({ x, z, y: heightAt(x, z), s: .06 + Math.pow(r(), 3) * .35, a: r() * 6.28 }); } place(rockGeo(5, 3), felsMat({}, 1), peb, false, .5);
  return pos => { for (const c of chunks) { const b = c.boundingSphere, d = Math.hypot(b.center.x - pos.x, b.center.z - pos.z) - b.radius; c.castShadow = d < 25 && c.userData.s !== 0; } };
}

// ------------------------------------------------------------------ Gras
export function grass(scene, low) {
  const R = low ? 20 : 36, step = low ? .8 : .56, N = Math.ceil(R * 2 / step), B = low ? 6 : 10, P = [], U = [], I = [], r = rng(4);
  for (let b = 0; b < B; b++) { const a = r() * 6.283, d = Math.sqrt(r()) * .34, x = Math.cos(a) * d, z = Math.sin(a) * d, h = .32 + r() * .42, w = .011 + r() * .009, f = r() * 6.283, bend = .08 + r() * .22, k = P.length / 3; for (let i = 0; i < 3; i++) { const t = i / 3, q = bend * t * t; for (const s of [-1, 1]) { P.push(x + Math.cos(f) * w * s * (1 - t * .5) + Math.sin(f) * q, h * t, z - Math.sin(f) * w * s * (1 - t * .5) + Math.cos(f) * q); U.push(b / B, t); } } P.push(x + Math.sin(f) * bend, h, z + Math.cos(f) * bend); U.push(b / B, 1); I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4, k + 3, k + 5, k + 4, k + 4, k + 5, k + 6); }
  const g = new THREE.BufferGeometry(), n = P.length / 3, nn = new Float32Array(n * 3), cc = new Float32Array(n * 3); for (let i = 0; i < n; i++) { nn.set([(U[i * 2] - .5) * .5, 1, .12], i * 3); const t = U[i * 2 + 1], v = .75 + U[i * 2] * .5, k = (.16 + t * 1.0) * v; cc.set([k * (1 + t * .12), k, k * (.9 - t * .15)], i * 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); g.setIndex(I);
  const mesh = new THREE.InstancedMesh(g, hushMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .75, envMapIntensity: .7 }), .12, null, 'gras'), N * N); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
  const m = new THREE.Matrix4(), c = new THREE.Color(), dry = new THREE.Color(.30, .25, .10), green = new THREE.Color(.10, .145, .035), lush = new THREE.Color(.05, .11, .03), sc = V(), at = V(), q = new THREE.Quaternion(), up = V(0, 1, 0); let lx = 1e9, lz = 1e9; mesh.setColorAt(0, c);
  return pos => {
    mesh.visible = !indoor(pos.x); if (!mesh.visible || Math.hypot(pos.x - lx, pos.z - lz) < 4) return;
    lx = pos.x; lz = pos.z; let k = 0; const ox = Math.round(lx / step), oz = Math.round(lz / step), H = N >> 1;
    for (let i = -H; i < H; i++) for (let j = -H; j < H; j++) {
      const a = ox + i, b = oz + j, u = hash(a, b), x = (a + u) * step, z = (b + hash(b, a + 91)) * step, d = Math.hypot(x - lx, z - lz); if (d > R) continue;
      const dd = dist(SITES.dorf, x, z); if (dd < 10 + u * 7 || dist(SITES.salz, x, z) < 58 + u * 8 || dist(CRYPT, x, z) < 6) continue; const pd = pathDist(x, z); if (pd < 1.6 + u * 1.8) continue;
      const patch = noise(x * .12, z * .12), erd = noise(x * .05 + 11, z * .05); if (erd > .7 && u > .3) continue; const h = heightAt(x, z); if (h < .9 || h > 17) continue;
      const s = (.45 + hash(a + 5, b) * .75) * (.4 + patch * .95) * ss(R, R * .7, d) * ss(1.4, 4.5, pd) * (h > 13 ? .7 : 1); if (s < .08) continue;
      m.compose(at.set(x, h - .02, z), q.setFromAxisAngle(up, u * 6.28), sc.set(.8 + s * .4, s * 1.15, .8 + s * .4)); mesh.setMatrixAt(k, m);
      c.copy(green).lerp(dry, ss(.35, .8, noise(x * .03 + 40, z * .03)) * .75 + (u - .5) * .35).lerp(lush, 1 - ss(30, 62, dist(SITES.hain, x, z))).multiplyScalar(1.15 + hash(b, a) * .5); mesh.setColorAt(k++, c); if (k >= N * N) break;
    }
    mesh.count = k; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
  };
}
