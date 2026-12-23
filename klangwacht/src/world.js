import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat } from './textures.js';
import { landscape, scatter, grass, stoff, scan, felsMat, prepare } from './landschaft.js';
import { loadHDR } from './models.js';
export { prepare };

export const SITES = {
  dorf: { x: 0, z: 0, r: 30, name: 'Hellgrund' },
  hain: { x: -115, z: -55, r: 52, name: 'Flüsterhain', color: 0x6fe0b8 },
  salz: { x: 118, z: -35, r: 56, name: 'Salzspiegel', color: 0x7cc8ff },
  grat: { x: 20, z: -150, r: 54, name: 'Windgrat', color: 0xffc46b },
  turm: { x: 0, z: 135, r: 40, name: 'Glockenturm', color: 0xff8f7a },
};
export const BELL = { x: 0, z: 156 };
export const CRYPT = { x: -112, z: -26 };
export const LIMIT = 200;

// Krypta als Raster, weit ausserhalb der Oberwelt. # Wand, T Fackel, C Truhe, H Hammer, B Schatztruhe, g/r Gegner.
export const DUNGEON = { x: 1000, z: 1000, cell: 4, map: [
  '#############', '#E..#...#..C#', '#...#.g.#..g#', '#T.....T....#', '##.###.###.##', '#..#C..g.#..#', '#.T#..T..#.T#',
  '#..####.##..#', '#.g.....r...#', '#T.##.T..##T#', '#..#H.g...#.#', '#C.#..B...#C#', '#############'] };
export const indoor = x => x > 700;
export const cellPos = (c, r) => ({ x: DUNGEON.x + c * DUNGEON.cell, z: DUNGEON.z + r * DUNGEON.cell });
export const cells = ch => DUNGEON.map.flatMap((row, r) => [...row].flatMap((v, c) => (v === ch ? [cellPos(c, r)] : [])));
export const isWall = (x, z) => (DUNGEON.map[Math.round((z - DUNGEON.z) / 4)]?.[Math.round((x - DUNGEON.x) / 4)] ?? '#') === '#';

export const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export function hash(x, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), u = ss(0, 1, x - ix), v = ss(0, 1, z - iz);
  return mix(mix(hash(ix, iz), hash(ix + 1, iz), u), mix(hash(ix, iz + 1), hash(ix + 1, iz + 1), u), v);
}
export function rng(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const dist = (s, x, z) => Math.hypot(x - s.x, z - s.z);
const ridge = (x, z) => { const a = 1 - Math.abs(noise(x * 0.011 + 3, z * 0.011) * 2 - 1), b = 1 - Math.abs(noise(x * 0.03, z * 0.03 + 8) * 2 - 1); return a * a * 0.75 + b * 0.25; };

export function heightAt(x, z) {
  if (indoor(x)) return 0;
  let h = 2 + noise(x * 0.018 + 9, z * 0.018) * 9 + noise(x * 0.06, z * 0.06 + 5) * 1.8;
  h = mix(4, h, ss(26, 55, dist(SITES.dorf, x, z)));
  h = mix(5, h, ss(14, 34, dist(SITES.hain, x, z)));
  h = mix(5.5, h, ss(7, 18, dist(CRYPT, x, z)));
  h = mix(26, h, ss(13, 68, dist(SITES.grat, x, z)));
  h = mix(6, h, ss(30, 52, dist(SITES.turm, x, z)));
  const d = dist(SITES.salz, x, z);
  h = mix(-0.7, h, ss(38, 62, d));
  h = mix(1.2, h, ss(9, 17, d));
  const r = Math.hypot(x, z);
  return h + ss(190, 330, r) * (25 + ridge(x, z) * 135);
}
export function pathDist(x, z) {
  let best = 99;
  for (const k of ['hain', 'salz', 'grat', 'turm']) {
    const s = SITES[k], l = Math.hypot(s.x, s.z), t = Math.min(1, Math.max(0, (x * s.x + z * s.z) / (l * l)));
    const wob = Math.sin(t * 14) * 5 * Math.sin(t * Math.PI);
    best = Math.min(best, Math.hypot(x - s.x * t + (s.z / l) * wob, z - s.z * t - (s.x / l) * wob));
  }
  return best;
}

// Stille Gebiete verlieren ihre Farbe. Kehrt der Klang zurueck, waechst sie vom Stein aus.
export const hushUniforms = {
  uZones: { value: ['hain', 'salz', 'grat', 'turm'].map(k => new THREE.Vector4(SITES[k].x, SITES[k].z, SITES[k].r + 14, 0)) },
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() },
};
export function hushMaterial(m, sway = 0, extra = null, key = '') {
  const leafy = m.alphaTest > 0, blade = key === 'gras';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, hushUniforms); extra?.(sh);
    sh.vertexShader = 'varying vec2 vHushPos; uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec4 hp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        hp = instanceMatrix * hp;
      #endif
      vHushPos = (modelMatrix * hp).xz;
      transformed.x += (sin(uTime * 1.4 + vHushPos.x * 0.3 + vHushPos.y * 0.2) + 0.4 * sin(uTime * 3.7 + vHushPos.x)) * ${sway.toFixed(3)} * max(0.0, transformed.y);`);
    sh.fragmentShader = 'varying vec2 vHushPos; uniform vec4 uZones[4];\n' + sh.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float hush = 0.0;
      for (int i = 0; i < 4; i++) {
        float hd = distance(vHushPos, uZones[i].xy);
        // w ist der bereits befreite Radius.
        hush = max(hush, (1.0 - smoothstep(uZones[i].z * 0.6, uZones[i].z, hd)) * smoothstep(uZones[i].w - 6.0, uZones[i].w, hd));
      }
      float grey = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grey) * vec3(0.85, 0.92, 1.0), hush * 0.85);`);
    // Laub und Halme: beidseitig beleuchtet, gegen die Sonne durchscheinend, nahe der Kamera ausgeblendet
    if (leafy) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { vec2 a = dFdx(vMapUv * 512.), b = dFdy(vMapUv * 512.); diffuseColor.a *= 1. + max(0., .5 * log2(max(dot(a, a), dot(b, b)))) * .28; }');
    if (leafy || blade) sh.fragmentShader = 'uniform vec3 uSun, uSunC;\n' + sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal); if (length(vViewPosition) < 1.3) discard;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 s = normalize((viewMatrix * vec4(uSun, 0.)).xyz); float b = pow(max(dot(-normalize(vViewPosition), s), 0.), 4.); totalEmissiveRadiance += diffuseColor.rgb * uSunC * (b * .22 + .012); }`);
  };
  m.customProgramCacheKey = () => 'hush' + sway + leafy + key;
  return m;
}

export function boxGeo(w, h, d, scale = 0.4) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < 24; i++) { const [a, b] = dims[i >> 2]; uv.setXY(i, uv.getX(i) * a * scale, uv.getY(i) * b * scale); }
  return g;
}
export const bellShape = () => new THREE.LatheGeometry([[0.01, 1], [0.12, 0.99], [0.28, 0.95], [0.38, 0.85], [0.43, 0.65], [0.49, 0.42], [0.6, 0.2], [0.76, 0.07], [0.82, 0], [0.76, 0.02]].map(p => new THREE.Vector2(...p)), 40);

const M = {};
function mats() {
  const mauer = stoff('mauer'), dach = stoff('schindel'), W = (name, rep, c, o) => scan(name, rep, { color: c, ...o });
  Object.assign(M, { stone: new THREE.MeshStandardMaterial({ ...mauer, roughness: 0.93, color: 0xd8d2c8 }), plank: W('bretter', 1, 0x8a7666), beam: W('balken', 1, 0x7d6a58), roof: new THREE.MeshStandardMaterial({ ...dach, color: 0xb4aca4, roughness: 0.95 }), plaster: W('risse', 0.5, 0xb9b2a6, { map: null, color: 0x9c9079, normalScale: new THREE.Vector2(0.7, 0.7) }), rock: felsMat(), floor: W('risse', 1, 0x8d8a88, { map: mauer.map, normalMap: mauer.normalMap }),
    bronze: mat('metal', 0xa8743c, { metalness: 1, roughness: 0.45, side: THREE.DoubleSide }), iron: mat('metal', 0x5d6166, { metalness: 1, roughness: 0.6 }), window: new THREE.MeshStandardMaterial({ color: 0x3a2a18, emissive: 0xff9a3c, emissiveIntensity: 0.9 }) });
  for (const k in M) M[k].name = k; // Namen fuer den Export
}
const adder = g => (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; if ((m === M.beam || m === M.plank) && geo.type === 'BoxGeometry' && !geo.userData.g) { const q = geo.parameters, uv = geo.attributes.uv, k = geo.userData.g = 1; if (q.height > Math.max(q.width, q.depth) * (m === M.plank ? 1.2 : 1)) for (let i = 0; i < 16 + 8 * k; i++) if (i < 8 || i > 15) { const u = uv.getX(i); uv.setXY(i, uv.getY(i), u); } const o2 = Math.abs(Math.sin(x * 12.9 + y * 7.1 + z * 3.3)); for (let i = 0; i < 24; i++) uv.setXY(i, uv.getX(i) + o2, uv.getY(i) + o2 * 3); } g.add(o); return o; };

// Fachwerkhaus mit Steinsockel und steilem Schindeldach.
function house(scene, colliders, lamps, x, z, face, w = 7) {
  const g = new THREE.Group(), add = adder(g), d = 5.4, H = 2.7, rise = 3.3;
  add(boxGeo(w + 0.3, 1.5, d + 0.3), M.stone, 0, 0.35, 0); add(boxGeo(w, H, d), M.plaster, 0, H / 2 + 0.9, 0);
  const top = H + 0.9, L = Math.hypot(d / 2 + 0.7, rise * 1.2);
  for (const s of [-1, 1]) add(boxGeo(w + 1.3, 0.22, L, 0.35), M.roof, 0, top + rise / 2 - 0.35, s * (d / 4 + 0.2), s * Math.atan2(rise * 1.2, d / 2 + 0.7));
  for (const s of [-1, 1]) { const ang = Math.atan2(rise * 1.2, d / 2 + 0.7), rows = 11; for (let i = 0; i < rows; i++) { const t = (i + 0.5) / rows - 0.5, y0 = top + rise / 2 - 0.35, z0 = s * (d / 4 + 0.2); add(boxGeo(w + 1.36 + (i % 2) * 0.06, 0.05, L / rows + 0.1, 0.35), M.roof, 0, y0 - t * L * Math.sin(ang) + 0.14 * Math.cos(ang), z0 + s * t * L * Math.cos(ang) + s * 0.14 * Math.sin(ang), s * (ang - 0.09)); } }
  add(boxGeo(w + 1.4, 0.16, 0.34), M.beam, 0, top + rise - 0.02, 0);
  const tri = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
  for (const s of [-1, 1]) add(new THREE.ExtrudeGeometry(tri, { depth: 0.12, bevelEnabled: false }), M.plank, s * w / 2 - 0.06, top, 0, 0, Math.PI / 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(boxGeo(0.26, H, 0.26), M.beam, sx * w / 2, H / 2 + 0.9, sz * d / 2);
  for (const sz of [-1, 1]) { add(boxGeo(w, 0.24, 0.24), M.beam, 0, top, sz * d / 2); add(boxGeo(w, 0.2, 0.2), M.beam, 0, 1.15, sz * d / 2); for (const bx of [-0.18, 0.2]) add(boxGeo(0.2, H, 0.2), M.beam, bx * w, H / 2 + 0.9, sz * d / 2); add(boxGeo(0.16, 2.6, 0.16), M.beam, 0.35 * w, 2.2, sz * d / 2 + 0.02, 0, 0, 0.75); }
  add(boxGeo(1.2, 2.2, 0.18, 0.8), M.plank, 0, 1.4, d / 2 + 0.1); add(boxGeo(1.9, 0.3, 1.1), M.stone, 0, 0.15, d / 2 + 0.7);
  for (const wx of [-0.34, 0.34]) { add(boxGeo(0.95, 0.95, 0.1), M.window, wx * w, 2.3, d / 2 + 0.03); add(boxGeo(0.07, 1, 0.16), M.beam, wx * w, 2.3, d / 2 + 0.03); add(boxGeo(1.1, 0.07, 0.16), M.beam, wx * w, 2.3, d / 2 + 0.03); }
  add(boxGeo(0.9, 4.2, 0.9), M.stone, w * 0.3, top + 1.6, -0.9);
  g.position.set(x, heightAt(x, z) - 0.1, z); g.rotation.y = face; scene.add(g);
  const c = Math.cos(face), s = Math.sin(face);
  for (const o of [-(w / 2 - 2.6), 0, w / 2 - 2.6]) colliders.push({ x: x + c * o, z: z - s * o, r: 3.05, tall: true });
  lamps.push(new THREE.Vector3(x + s * 3.6, heightAt(x, z) + 2.6, z + c * 3.6));
}
function props(scene, colliders, lamps) {
  const g = new THREE.Group(), add = adder(g), y = 4; scene.add(g);
  // Brunnen, Zaeune, Schmiede und Laternen.
  add(new THREE.CylinderGeometry(1.25, 1.35, 1, 18, 1, true), Object.assign(M.stone.clone(), { side: THREE.DoubleSide }), 0, y + 0.45, 0); add(new THREE.CylinderGeometry(1.2, 1.2, 0.05, 18), new THREE.MeshStandardMaterial({ color: 0x0a1418, roughness: 0.05 }), 0, y + 0.6, 0);
  for (const s of [-1, 1]) { add(boxGeo(0.16, 2.6, 0.16), M.beam, s * 1.15, y + 1.3, 0); add(boxGeo(3, 0.1, 1.2), M.roof, 0, y + 2.75, s * 0.5, s * 0.6); }
  colliders.push({ x: 0, z: 0, r: 1.5 });
  add(boxGeo(1.1, 0.5, 0.45), M.iron, 13.5, y + 0.95, 9.3); add(new THREE.CylinderGeometry(0.4, 0.45, 0.75, 10), M.beam, 13.5, y + 0.35, 9.3); colliders.push({ x: 13.5, z: 9.3, r: 0.6 });
  for (const [x, z] of [[-6, 6], [6, -5], [-8, -7], [8, 13]]) { add(boxGeo(0.14, 2.5, 0.14), M.beam, x, y + 1.25, z); add(boxGeo(0.3, 0.4, 0.3), M.window, x, y + 2.6, z); add(new THREE.ConeGeometry(0.3, 0.25, 4), M.iron, x, y + 2.92, z, 0, 0.78); lamps.push(new THREE.Vector3(x, y + 2.7, z)); colliders.push({ x, z, r: 0.14, tall: true }); }
  for (let i = 0; i < 64; i++) { const a = i / 64 * 6.283, x = Math.cos(a) * 28, z = Math.sin(a) * 28; if (pathDist(x, z) < 3) continue; const h = heightAt(x, z); add(boxGeo(0.14, 1.2, 0.14), M.beam, x, h + 0.55, z); for (const k of [0.5, 0.95]) add(boxGeo(2.8, 0.1, 0.07), M.beam, x, h + k, z, 0, Math.PI / 2 - a); }
  for (const [x, z] of [[-13.5, 6], [14.8, 11], [15.6, 10.2], [-5, -17]]) { add(new THREE.CylinderGeometry(0.42, 0.36, 1, 14), M.plank, x, y + 0.5, z); for (const k of [0.25, 0.75]) add(new THREE.TorusGeometry(0.42, 0.025, 5, 18), M.iron, x, y + k, z, Math.PI / 2); colliders.push({ x, z, r: 0.45 }); }
}
function bellTower(scene, colliders) {
  const g = new THREE.Group(), add = adder(g);
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
    add(boxGeo(2, 22, 2), M.stone, x, 11, z); add(boxGeo(2.7, 1.6, 2.7), M.stone, x, 0.5, z); add(boxGeo(2.5, 0.8, 2.5), M.stone, x, 15, z);
    colliders.push({ x: BELL.x + x, z: BELL.z + z, r: 1.6, tall: true });
  }
  for (const s of [-1, 1]) { add(boxGeo(12, 1.8, 1.8), M.stone, 0, 21.4, s * 5); add(boxGeo(1.8, 1.8, 12), M.stone, s * 5, 21.4, 0); add(boxGeo(10, 0.5, 0.5), M.beam, 0, 15.5, s * 5); }
  add(new THREE.ConeGeometry(9.4, 13, 4).rotateY(Math.PI / 4), M.roof, 0, 28.7, 0); add(boxGeo(12, 0.7, 0.7), M.beam, 0, 12, 0);
  add(boxGeo(15, 0.5, 15), M.stone, 0, 0, 0);
  const bell = add(bellShape(), M.bronze, 0, 4.2, 0); bell.scale.set(4, 7, 4);
  colliders.push({ x: BELL.x, z: BELL.z, r: 2.2, tall: true });
  g.position.set(BELL.x, heightAt(BELL.x, BELL.z), BELL.z); scene.add(g);
  // Umgestuerzte Saeulen rahmen den Platz davor.
  const ruins = new THREE.Group(), put = adder(ruins); scene.add(ruins);
  for (let i = 0; i < 9; i++) { const a = 0.5 + i * 0.64, x = Math.cos(a) * 24, z = 131 + Math.sin(a) * 21; if (Math.hypot(x, z - 156) < 11 || pathDist(x, z) < 4) continue; const h = 1.5 + hash(i, 4) * 5; put(new THREE.CylinderGeometry(0.75, 0.85, h, 14), M.stone, x, 6 + h / 2, z, 0, 0, (hash(i, 9) - 0.5) * 0.2); put(boxGeo(2.1, 0.6, 2.1), M.stone, x, 6.1, z); colliders.push({ x, z, r: 1.1, tall: true }); }
  return bell;
}
function klangstein(scene, colliders, key) {
  const s = SITES[key], g = new THREE.Group(), add = adder(g), glow = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: s.color, emissiveIntensity: 0.1 });
  const shape = (geo, k) => { geo.deleteAttribute('uv'); geo.deleteAttribute('normal'); geo = mergeVertices(geo, 1e-3); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), q = 1 - Math.abs(((a * 7 / 6.283 + k) % 1 + 1) % 1 - 0.5) * 0.12 + (noise(a * 1.5 + 9 + k, y * 0.9) - 0.5) * 0.3 + (noise(x * 5 + k, y * 5 + z * 4) - 0.5) * 0.08; p.setXYZ(i, x * q, y + (noise(x * 3 + k, z * 3) - 0.5) * 0.3, z * q); } geo.computeVertexNormals(); return geo; };
  add(shape(new THREE.CylinderGeometry(0.62, 1.25, 6.4, 24, 30), 1), M.rock, 0, 3, 0);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) { const a = i * 1.571 + 0.45, r = 1.24 - (0.9 + k * 0.95) * 0.095; add(boxGeo(0.07, 0.55, 0.12), glow, Math.sin(a) * r, 1 + k * 0.95, Math.cos(a) * r, 0, a, (hash(i, k) - 0.5) * 1.6); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, h = 1.6 + hash(i, 2) * 1.8, x = Math.cos(a) * 8, z = Math.sin(a) * 8; add(shape(new THREE.CylinderGeometry(0.42, 0.62, h, 18, 14), i), M.rock, x, h / 2 - 0.2, z, (hash(i, 5) - 0.5) * 0.3, 0, (hash(i, 6) - 0.5) * 0.3); colliders.push({ x: s.x + x, z: s.z + z, r: 0.65, tall: true }); }
  g.position.set(s.x, heightAt(s.x, s.z), s.z); scene.add(g); colliders.push({ x: s.x, z: s.z, r: 1.3, tall: true });
  return { glow };
}
function crypt(scene, colliders, lamps) {
  const g = new THREE.Group(), add = adder(g), black = new THREE.MeshBasicMaterial({ color: 0x050505 });
  for (const s of [-1, 1]) { add(boxGeo(1.4, 3.4, 4), M.stone, s * 2, 1.5, 0); add(boxGeo(0.5, 2.8, 0.5), M.stone, s * 1.1, 1.4, 2.1); }
  add(boxGeo(6, 1, 4.6), M.stone, 0, 3.5, 0); add(boxGeo(4.4, 0.7, 3.6), M.stone, 0, 4.3, 0); add(boxGeo(2.7, 2.9, 0.2), black, 0, 1.4, 1.2); add(bellShape(), M.bronze, 0, 4.6, 0).scale.set(0.7, 1, 0.7);
  g.position.set(CRYPT.x, heightAt(CRYPT.x, CRYPT.z), CRYPT.z); scene.add(g);
  for (const s of [-1.7, 0, 1.7]) colliders.push({ x: CRYPT.x + s, z: CRYPT.z - 0.3, r: 1.7, tall: true });

  const walls = DUNGEON.map.flatMap((row, r) => [...row].flatMap((v, c) => (v === '#' ? [cellPos(c, r)] : [])));
  const inst = new THREE.InstancedMesh(boxGeo(4, 4.4, 4, 0.4), M.stone, walls.length), m = new THREE.Matrix4();
  walls.forEach((w, i) => inst.setMatrixAt(i, m.makeTranslation(w.x, 2.1, w.z))); inst.frustumCulled = false; scene.add(inst);
  const D = new THREE.Group(), put = adder(D), mid = cellPos(6, 6); scene.add(D);
  const floor = boxGeo(52, 0.2, 52, 0.4); put(floor, M.floor, mid.x, -0.1, mid.z); put(floor, M.floor, mid.x, 4.3, mid.z);
  const flame = new THREE.MeshBasicMaterial({ color: 0xffb050 });
  for (const t of cells('T')) { put(new THREE.CylinderGeometry(0.32, 0.12, 0.25, 10), M.iron, t.x, 1.25, t.z); put(new THREE.CylinderGeometry(0.05, 0.16, 1.2, 8), M.iron, t.x, 0.6, t.z); put(new THREE.ConeGeometry(0.17, 0.5, 8), flame, t.x, 1.6, t.z); colliders.push({ x: t.x, z: t.z, r: 0.35 }); lamps.push(new THREE.Vector3(t.x, 2.1, t.z)); }
  for (const [c, r] of [[5, 3], [7, 8], [5, 8], [9, 10]]) { const p = cellPos(c, r); put(boxGeo(1.1, 0.8, 2.3, 0.6), M.stone, p.x + 1, 0.4, p.z); put(boxGeo(1.25, 0.18, 2.5, 0.6), M.stone, p.x + 1.1, 0.88, p.z, 0, 0.08); colliders.push({ x: p.x + 1, z: p.z - 0.6, r: 0.65 }, { x: p.x + 1, z: p.z + 0.6, r: 0.65 }); }
  const e = cells('E')[0]; put(boxGeo(0.2, 3, 2.2), new THREE.MeshBasicMaterial({ color: 0xcfe0ea }), e.x - 1.95, 1.5, e.z);
  D.traverse(o => { o.castShadow = false; });
}
export function makeChest() {
  const g = new THREE.Group(), add = adder(g); add(boxGeo(1.1, 0.55, 0.7, 0.9), M.plank, 0, 0.28, 0);
  const lid = new THREE.Group(); lid.position.set(0, 0.55, -0.35); g.add(lid); const top = adder(lid);
  top(boxGeo(1.12, 0.22, 0.72, 0.9), M.plank, 0, 0.11, 0.35); for (const x of [-0.4, 0.4]) { top(boxGeo(0.1, 0.25, 0.76), M.iron, x, 0.11, 0.35); add(boxGeo(0.1, 0.56, 0.74), M.iron, x, 0.28, 0); }
  top(boxGeo(0.16, 0.2, 0.06), M.bronze, 0, 0, 0.72); return { g, lid };
}

function sky(scene) {
  const u = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, night: { value: 0 }, t: hushUniforms.uTime };
  const m = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 vD; uniform vec3 top, low, sun; uniform float night, t;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9,78.2,37.7))) * 43758.5); }
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<5;i++){ s += a*n(p); p = p*2.03+7.; a *= .5; } return s; }
      void main(){ vec3 d = normalize(vD);
        vec3 c = mix(low, top, pow(clamp(d.y * 1.6, 0., 1.), .55));
        float s = max(dot(d, sun), 0.);
        c += vec3(1., .72, .45) * (pow(s, 1400.) * 8. + pow(s, 12.) * .25) * (1. - night);
        c += vec3(.6, .7, .9) * smoothstep(.9995, .9997, dot(d, -sun)) * night;
        c += step(.9985, h3(floor(d * 260.))) * night * smoothstep(.05, .3, d.y) * .7;
        vec2 p = d.xz / (max(d.y, 0.) + .12) * 1.1 + t * .008;
        float k = smoothstep(.42, .78, fbm(p)) * smoothstep(.0, .18, d.y), l = fbm(p + sun.xz * .25);
        vec3 cloud = mix(low * 1.15 + .12 * (1. - night), mix(low, top, .6) * .62, smoothstep(.3, .75, l));
        c = mix(c, cloud, k * .88);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false; scene.add(m);
  return { mesh: m, u };
}
const PALETTE = [ // Tageszeit, Himmel oben, Horizont, Lichtfarbe, Staerke
  [0, 0x0a1226, 0x1b2740, 0x7f9bd0, 0.5], [0.2, 0x1f2c4c, 0x9a6f62, 0xff9a62, 0.9], [0.3, 0x476f98, 0xd9bd9c, 0xffcf98, 2.6],
  [0.5, 0x3f77ab, 0xb9cbd6, 0xfff0da, 3.4], [0.7, 0x436a94, 0xd8b48c, 0xffbf85, 2.7], [0.8, 0x272c4e, 0xb0624c, 0xff7d4c, 1], [1, 0x0a1226, 0x1b2740, 0x7f9bd0, 0.5],
].map(([t, a, b, c, i]) => ({ t, a: new THREE.Color(a), b: new THREE.Color(b), c: new THREE.Color(c), i }));

export function createWorld(scene, low) {
  const colliders = [], lamps = []; mats();
  scene.fog = low ? new THREE.FogExp2(0xffffff, 0.004) : null; const fogC = new THREE.Color(); let fogD = 0.004;
  const dome = sky(scene), dark = new THREE.Color(0x07080b), white = new THREE.Color(1, 1, 1);
  landscape(scene, low); const cull = scatter(scene, colliders, low); const growGrass = grass(scene, low);
  [[-18, -5, 1.2, 7], [-15, 13, 2.2, 7.5], [18, 13, -2.2, 7], [18, -12, -0.95, 8], [-3, -21, 0.1, 9], [1.5, 24, 3.05, 7]].forEach(h => house(scene, colliders, lamps, ...h));
  props(scene, colliders, lamps);
  const bell = bellTower(scene, colliders); crypt(scene, colliders, lamps);
  const stones = Object.fromEntries(['hain', 'salz', 'grat'].map(k => [k, klangstein(scene, colliders, k)]));
  const water = new THREE.Mesh(new THREE.CircleGeometry(66, 48).rotateX(-Math.PI / 2), mat('ground', 0x2f4a52, { roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.78, map: null, normalScale: new THREE.Vector2(0.18, 0.18) }));
  { const uv = water.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 16, uv.getY(i) * 16); water.material.normalMap = water.material.normalMap.clone(); water.material.normalMap.needsUpdate = true; }
  water.position.set(SITES.salz.x, 0, SITES.salz.z); scene.add(water);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x4a4238, 1.2), sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(low ? 1536 : 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.035; const SH = low ? 26 : 42;
  Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 260 });
  scene.add(hemi, sun, sun.target);
  // Feste Zahl an Punktlichtern, die immer zu den naechsten Lampen wandern.
  const pts = Array.from({ length: low ? 3 : 5 }, () => { const l = new THREE.PointLight(0xffb878, 0, 22, 1.7); scene.add(l); return l; });

  const env = {}; const setEnv = (renderer, list) => { const g = new THREE.PMREMGenerator(renderer); for (const [k, t] of Object.entries(list)) { env[k] = g.fromEquirectangular(t).texture; t.dispose(); } g.dispose(); };
  const zone = Object.fromEntries(['hain', 'salz', 'grat', 'turm'].map((k, i) => [k, hushUniforms.uZones.value[i]])), dir = new THREE.Vector3(), snap = new THREE.Vector3();
  return {
    colliders, bell, setEnv, sunDir: dir, sunColor: hushUniforms.uSunC.value, fogC, get fogD() { return fogD; },
    setFreed(key, done) { zone[key].w = done ? 999 : 0; if (stones[key]) stones[key].glow.emissiveIntensity = done ? 3 : 0.1; },
    free(key) { zone[key].w = 0.01; if (stones[key]) stones[key].glow.emissiveIntensity = 3; },
    hushAt(x, z) { if (indoor(x)) return 0.6; return Math.max(...Object.values(zone).map(v => { const d = Math.hypot(x - v.x, z - v.y); return d < v.w ? 0 : 1 - ss(v.z * 0.6, v.z, d); })); },
    update(dt, time, pos, elapsed) {
      hushUniforms.uTime.value = elapsed; growGrass(pos);
      water.material.normalMap.offset.set(elapsed * 0.02, elapsed * 0.013);
      for (const v of Object.values(zone)) if (v.w > 0 && v.w < 999) v.w = v.w > v.z + 20 ? 999 : v.w + dt * 22;
      let i = 1; while (PALETTE[i].t < time) i++;
      const a = PALETTE[i - 1], b = PALETTE[i], t = (time - a.t) / (b.t - a.t), inside = indoor(pos.x);
      dome.u.top.value.lerpColors(a.a, b.a, t); dome.u.low.value.lerpColors(a.b, b.b, t); dome.mesh.visible = !inside;
      sun.color.lerpColors(a.c, b.c, t); sun.intensity = inside ? 0 : mix(a.i, b.i, t);
      if (inside) { fogC.copy(dark); fogD = 0.026; hemi.color.set(0x9fb0c8); hemi.intensity = 1.7; }
      else { fogC.copy(dome.u.low.value); fogD = 0.0012; hemi.color.copy(dome.u.top.value).lerp(white, 0.35); hemi.intensity = 0.25 + sun.intensity * 0.12; }
      if (scene.fog) { scene.fog.color.copy(fogC); scene.fog.density = fogD * 1.15; }
      const ek = inside || time < 0.2 || time > 0.82 ? 'nacht' : time < 0.29 || time > 0.71 ? 'abend' : 'tag'; if (env[ek] && scene.environment !== env[ek]) scene.environment = env[ek]; scene.environmentIntensity = inside ? 0.6 : { tag: 0.62, abend: 0.5, nacht: 0.9 }[ek];
      const ang = (time - 0.25) * 6.283; dir.set(Math.cos(ang), Math.sin(ang), 0.45).normalize();
      dome.u.sun.value.copy(dir); const night = dome.u.night.value = 1 - ss(-0.12, 0.12, dir.y);
      M.window.emissiveIntensity = 0.35 + night * 1.8;
      if (dir.y < 0) dir.negate(); dir.y = Math.max(dir.y, 0.25);
      hushUniforms.uSun.value.copy(dir); hushUniforms.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity);
      // Schattenkarte in ganzen Bildpunkten verschieben, damit Kanten nicht flimmern
      const tx = SH * 2 / sun.shadow.mapSize.x * 8, sp = snap.set(Math.round(pos.x / tx) * tx, Math.round(pos.y / tx) * tx, Math.round(pos.z / tx) * tx); sun.position.copy(sp).addScaledVector(dir, 120); sun.target.position.copy(sp); cull(pos); dome.mesh.position.set(pos.x, 0, pos.z);
      const nearLamps = lamps.map(l => [l.distanceToSquared(pos), l]).sort((x, y) => x[0] - y[0]);
      pts.forEach((l, k) => { l.position.copy(nearLamps[k][1]); l.intensity = (inside ? 150 : night * 34) * (0.88 + Math.sin(elapsed * 9 + k * 2) * 0.07 + Math.sin(elapsed * 23 + k) * 0.05); });
    },
  };
}
