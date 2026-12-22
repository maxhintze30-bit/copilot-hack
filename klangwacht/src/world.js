import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const SITES = {
  dorf: { x: 0, z: 0, r: 30, name: 'Hellgrund' },
  hain: { x: -115, z: -55, r: 52, name: 'Flüsterhain', color: 0x5fe0b0 },
  salz: { x: 118, z: -35, r: 56, name: 'Salzspiegel', color: 0x7cc8ff },
  grat: { x: 20, z: -150, r: 54, name: 'Windgrat', color: 0xffc46b },
  turm: { x: 0, z: 135, r: 40, name: 'Glockenturm', color: 0xff7f9a },
};
export const BELL = { x: 0, z: 156 };
export const LIMIT = 200;
const WATER = 0;

const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
function hash(x, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), u = ss(0, 1, x - ix), v = ss(0, 1, z - iz);
  return mix(mix(hash(ix, iz), hash(ix + 1, iz), u), mix(hash(ix, iz + 1), hash(ix + 1, iz + 1), u), v);
}
export function rng(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const dist = (s, x, z) => Math.hypot(x - s.x, z - s.z);

export function heightAt(x, z) {
  let h = 2 + noise(x * 0.018 + 9, z * 0.018) * 9 + noise(x * 0.06, z * 0.06 + 5) * 1.8;
  h = mix(4, h, ss(26, 55, dist(SITES.dorf, x, z)));
  h = mix(5, h, ss(14, 34, dist(SITES.hain, x, z)));
  h = mix(26, h, ss(13, 68, dist(SITES.grat, x, z)));
  h = mix(6, h, ss(30, 52, dist(SITES.turm, x, z)));
  const d = dist(SITES.salz, x, z);
  h = mix(-0.7, h, ss(38, 62, d));
  h = mix(1.2, h, ss(9, 17, d));
  return h + ss(192, 240, Math.hypot(x, z)) * 45;
}
function pathDist(x, z) {
  let best = 99;
  for (const k of ['hain', 'salz', 'grat', 'turm']) {
    const s = SITES[k], l2 = s.x * s.x + s.z * s.z;
    const t = Math.min(1, Math.max(0, (x * s.x + z * s.z) / l2));
    const wob = Math.sin(t * 14) * 5 * Math.sin(t * Math.PI);
    const l = Math.sqrt(l2);
    best = Math.min(best, Math.hypot(x - s.x * t + (s.z / l) * wob, z - s.z * t - (s.x / l) * wob));
  }
  return best;
}

// Stille Gebiete sind entfaerbt. Kehrt der Klang zurueck, waechst die Farbe vom Stein aus.
export const hushUniforms = {
  uZones: { value: ['hain', 'salz', 'grat', 'turm'].map(k => new THREE.Vector4(SITES[k].x, SITES[k].z, SITES[k].r + 14, 0)) },
  uTime: { value: 0 },
};
export function hushMaterial(mat, sway = 0) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, hushUniforms);
    sh.vertexShader = 'varying vec2 vHushPos; uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec4 hp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        hp = instanceMatrix * hp;
      #endif
      vHushPos = (modelMatrix * hp).xz;
      transformed.x += sin(uTime * 1.6 + vHushPos.x * 0.3 + vHushPos.y * 0.2) * ${sway.toFixed(3)} * max(0.0, transformed.y);
      ${sway > 0.1 ? '// Gras direkt vor der Kamera einklappen.\n transformed *= smoothstep(2.5, 6.0, distance((modelMatrix * hp).xyz, cameraPosition));' : ''}`);
    sh.fragmentShader = 'varying vec2 vHushPos; uniform vec4 uZones[4];\n' + sh.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float hush = 0.0;
      for (int i = 0; i < 4; i++) {
        float hd = distance(vHushPos, uZones[i].xy);
        // w ist der bereits befreite Radius.
        hush = max(hush, (1.0 - smoothstep(uZones[i].z * 0.6, uZones[i].z, hd)) * smoothstep(uZones[i].w - 6.0, uZones[i].w, hd));
      }
      float grey = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grey) * vec3(0.8, 0.86, 1.0) + 0.03, hush * 0.92);`);
  };
  mat.customProgramCacheKey = () => 'hush' + sway;
  return mat;
}
export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...o });

function paint(g, color, shade = 0) {
  if (g.index) g = g.toNonIndexed();
  const c = new THREE.Color(color), p = g.attributes.position, a = new Float32Array(p.count * 3);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  for (let i = 0; i < p.count; i++) {
    const k = 1 - shade + shade * 2 * ((p.getY(i) - min.y) / (max.y - min.y || 1));
    a.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}

function terrain() {
  const g = new THREE.PlaneGeometry(500, 500, 230, 230).rotateX(-Math.PI / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const C = Object.fromEntries(Object.entries({ grass: 0x5f9b62, lush: 0x2f8074, gold: 0xc9a75a, sand: 0xe6cfa8, salt: 0xe8e4f0, rock: 0x7a7088, snow: 0xf2f1fa }).map(([k, v]) => [k, new THREE.Color(v)]));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), h = heightAt(x, z);
    p.setY(i, h);
    const slope = Math.abs(heightAt(x + 1.5, z) - h) + Math.abs(heightAt(x, z + 1.5) - h);
    c.copy(C.grass).lerp(C.gold, ss(0.45, 0.8, noise(x * 0.03 + 40, z * 0.03)));
    c.lerp(C.lush, 1 - ss(30, 65, dist(SITES.hain, x, z)));
    c.lerp(C.salt, 1 - ss(48, 68, dist(SITES.salz, x, z)));
    c.lerp(C.rock, Math.max(ss(1.3, 2.2, slope), ss(13, 18, h)));
    c.lerp(C.snow, ss(20, 25, h));
    c.lerp(C.sand, (1 - ss(1.4, 3.2, pathDist(x, z))) * 0.85);
    c.multiplyScalar(0.9 + hash(i, 7) * 0.2);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, hushMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })));
  m.receiveShadow = true;
  return m;
}

function treeGeometries() {
  const trunk = (h, r, c) => paint(new THREE.CylinderGeometry(r * 0.6, r, h, 6).translate(0, h / 2, 0), c, 0.2);
  const blob = (r, x, y, z, c) => paint(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.75, 1).translate(x, y, z), c, 0.25);
  return {
    laub: mergeGeometries([trunk(3.4, 0.35, 0x6a4a45), blob(1.9, 0, 4.2, 0, 0xf0895a), blob(1.3, 1.2, 3.5, 0.4, 0xe56f58), blob(1.2, -1, 3.7, -0.6, 0xf5a765)]),
    hain: mergeGeometries([trunk(6.5, 0.45, 0x4b4560), blob(2.5, 0, 7.2, 0, 0x2fa08d), blob(1.7, 1.5, 6, 0.8, 0x248378), blob(1.6, -1.4, 6.2, -0.7, 0x49bda0)]),
    nadel: mergeGeometries([trunk(1.6, 0.25, 0x584552), ...[0, 1, 2].map(i => paint(new THREE.ConeGeometry(1.7 - i * 0.45, 2, 7).translate(0, 2.2 + i * 1.25, 0), [0x3f6d7a, 0x528592, 0xb9d3dc][i], 0.2))]),
    salz: mergeGeometries([[0, 0, 0, 3.4], [0.7, 0.2, 0.5, 2.1], [-0.6, 0.1, -0.45, 1.6]].map(([x, z, r, h]) => paint(new THREE.OctahedronGeometry(0.6, 0).scale(0.7, h, 0.7).rotateZ(-r).translate(x, h * 0.5, z), 0xc9b8f2, 0.3))),
    fels: paint(new THREE.DodecahedronGeometry(1, 0).scale(1.2, 0.8, 1), 0x857b92, 0.2),
  };
}

function scatter(scene, colliders) {
  const r = rng(77), lists = { laub: [], hain: [], nadel: [], salz: [], fels: [] };
  for (let i = 0; i < 2600; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 222, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (pathDist(x, z) < 4.5 || dist(SITES.dorf, x, z) < 31 || dist(SITES.turm, x, z) < 33) continue;
    if (['hain', 'grat', 'salz'].some(k => dist(SITES[k], x, z) < 13)) continue;
    const h = heightAt(x, z), inHain = dist(SITES.hain, x, z) < 58, inSalz = dist(SITES.salz, x, z) < 64;
    let k = 'laub';
    if (inHain) k = 'hain'; else if (inSalz) k = 'salz'; else if (h > 12) k = 'nadel';
    if (r() < 0.13) k = 'fels';
    if (r() > { laub: 0.32, hain: 0.8, nadel: 0.4, salz: 0.3, fels: 1 }[k]) continue;
    const s = 0.75 + r() * 0.7;
    if (lists[k].some(o => Math.hypot(o.x - x, o.z - z) < 2.8)) continue;
    lists[k].push({ x, z, y: h - 0.15, s, a: r() * 6.28 });
    colliders.push({ x, z, r: (k === 'fels' ? 1.05 : 0.55) * s });
  }
  const geos = treeGeometries(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const [k, list] of Object.entries(lists)) {
    const mat = hushMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: k === 'salz' ? 0.25 : 0.9 }), k === 'fels' || k === 'salz' ? 0 : 0.012);
    const mesh = new THREE.InstancedMesh(geos[k], mat, list.length);
    list.forEach((o, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(o.x, o.y, o.z), q.setFromAxisAngle(up, o.a), new THREE.Vector3(o.s, o.s, o.s))));
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    scene.add(mesh);
  }
}

function grass(scene, count) {
  const blades = [];
  for (let i = 0; i < 5; i++) blades.push(paint(new THREE.ConeGeometry(0.05, 0.75, 3).translate(0, 0.35, 0).rotateZ((i - 2) * 0.16).rotateY(i * 1.3).translate(Math.cos(i * 1.3) * 0.18, 0, Math.sin(i * 1.3) * 0.18), 0xffffff, 0.35));
  const g = mergeGeometries(blades), r = rng(5), items = [];
  for (let i = 0; i < count; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 190, x = Math.cos(a) * d, z = Math.sin(a) * d, h = heightAt(x, z);
    if (h < 1 || h > 15 || pathDist(x, z) < 2.6 || dist(SITES.dorf, x, z) < 13 || dist(SITES.salz, x, z) < 60) continue;
    items.push([x, h, z, 0.7 + r() * 0.8, r()]);
  }
  const mesh = new THREE.InstancedMesh(g, hushMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 0.12), items.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  items.forEach(([x, y, z, s, k], i) => {
    m.makeScale(s, s, s).setPosition(x, y, z); mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.set(dist(SITES.hain, x, z) < 55 ? 0x3aa08a : k < 0.12 ? 0xf28a8a : k < 0.5 ? 0xd8b660 : 0x7cb56c));
  });
  mesh.receiveShadow = true; mesh.frustumCulled = false;
  scene.add(mesh);
}

const profile = pts => pts.map(p => new THREE.Vector2(...p));
export const bellShape = () => new THREE.LatheGeometry(profile([[0.01, 1], [0.3, 0.98], [0.42, 0.85], [0.5, 0.5], [0.66, 0.2], [0.9, 0]]), 24);

// Haeuser in Hellgrund sind umgedrehte Glockenformen aus Lehm und Kupfer.
function house(scene, colliders, x, z, s, color, look) {
  const g = new THREE.Group(), glow = std(0xffd890, { emissive: 0xffb050, emissiveIntensity: 1.4 });
  const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  add(new THREE.CylinderGeometry(2.6, 2.8, 2.6, 14), std(0xf0dfc8), 0, 1.3, 0);
  add(bellShape(), std(color, { metalness: 0.35, roughness: 0.45, side: THREE.DoubleSide }), 0, 2.4, 0).scale.set(3.9, 3.8, 3.9);
  add(new THREE.SphereGeometry(0.3, 10, 8), std(0xe9b45a, { metalness: 0.7, roughness: 0.3 }), 0, 6.4, 0);
  add(new THREE.BoxGeometry(1.1, 1.9, 0.3), std(0x5b3f4a), 0, 0.95, 2.65);
  for (const a of [-1, 1]) { const w = add(new THREE.CylinderGeometry(0.38, 0.38, 0.2, 12), glow, Math.sin(a) * 2.68, 1.6, Math.cos(a) * 2.68); w.rotation.set(Math.PI / 2, 0, -a); }
  g.position.set(x, heightAt(x, z) - 0.1, z); g.scale.setScalar(s); g.rotation.y = Math.atan2(look.x - x, look.z - z);
  scene.add(g); colliders.push({ x, z, r: 3.3 * s, tall: true });
}

function bellTower(scene, colliders) {
  const g = new THREE.Group(), stone = std(0x8a7f9a), y = heightAt(BELL.x, BELL.z);
  const add = (geo, mat, x, yy, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, yy, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
    add(new THREE.CylinderGeometry(0.8, 1.3, 22, 7), stone, x, 11, z);
    colliders.push({ x: BELL.x + x, z: BELL.z + z, r: 1.4, tall: true });
  }
  add(new THREE.TorusGeometry(7.2, 0.7, 6, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4), stone, 0, 21, 0);
  add(new THREE.ConeGeometry(8.6, 11, 4).rotateY(Math.PI / 4), std(0x3f6d7a, { metalness: 0.4, roughness: 0.4 }), 0, 27.5, 0);
  const bell = add(bellShape(), std(0xc98a4a, { metalness: 0.8, roughness: 0.28, side: THREE.DoubleSide, flatShading: false }), 0, 4, 0);
  bell.scale.set(4, 6.5, 4);
  add(new THREE.CylinderGeometry(0.15, 0.15, 11, 6), std(0x4b4048), 0, 15.7, 0);
  colliders.push({ x: BELL.x, z: BELL.z, r: 2.2, tall: true });
  g.position.set(BELL.x, y, BELL.z); scene.add(g);
  return bell;
}

function klangstein(scene, colliders, key) {
  const s = SITES[key], g = new THREE.Group();
  const glow = std(s.color, { emissive: s.color, emissiveIntensity: 0.15 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.2, 5.4, 6), std(0x575067)); body.position.y = 2.7;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.14, 8, 40), glow); ring.position.y = 4.4;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.7), glow); core.position.y = 6.5;
  g.add(body, ring, core);
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * 6.283, p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6 + (i % 3) * 0.7, 0.5), std(0x6b637c));
    p.position.set(Math.cos(a) * 7, 0.7, Math.sin(a) * 7); p.rotation.y = -a; g.add(p);
    colliders.push({ x: s.x + p.position.x, z: s.z + p.position.z, r: 0.65, tall: true });
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.position.set(s.x, heightAt(s.x, s.z), s.z); scene.add(g);
  colliders.push({ x: s.x, z: s.z, r: 1.3, tall: true });
  return { ring, core, glow };
}

function sky(scene) {
  const u = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, night: { value: 0 } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(480, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 vD; uniform vec3 top, low, sun; uniform float night;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9,78.2,37.7))) * 43758.5); }
      void main(){ vec3 d = normalize(vD);
        vec3 c = mix(low, top, pow(clamp(d.y * 1.4, 0., 1.), .6));
        float s = max(dot(d, sun), 0.);
        c += vec3(1., .62, .35) * (pow(s, 900.) * 5. + pow(s, 9.) * .22) * (1. - night);
        c += vec3(.5, .62, .9) * pow(max(dot(d, -sun), 0.), 1500.) * 3. * night;
        c += step(.9975, h(floor(d * 170.))) * night * smoothstep(.05, .3, d.y) * .8;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false; scene.add(m);
  return { mesh: m, u };
}

const PALETTE = [ // Tageszeit, Himmel oben, Horizont, Lichtfarbe, Staerke
  [0, 0x101a3c, 0x2b3c66, 0x8ca8e8, 0.7], [0.2, 0x26376b, 0xd98074, 0xffa878, 1.1], [0.3, 0x3d86b8, 0xf6cfa6, 0xffd9ab, 2.6],
  [0.5, 0x3790c4, 0xcfe5e3, 0xfff2dc, 3.1], [0.7, 0x416fae, 0xffb988, 0xffc48a, 2.6], [0.8, 0x33326e, 0xec7467, 0xff8f68, 1.2], [1, 0x101a3c, 0x2b3c66, 0x8ca8e8, 0.7],
].map(([t, a, b, c, i]) => ({ t, a: new THREE.Color(a), b: new THREE.Color(b), c: new THREE.Color(c), i }));

export function createWorld(scene, low) {
  const colliders = [];
  scene.fog = new THREE.FogExp2(0xffffff, 0.0062);
  const dome = sky(scene);
  scene.add(terrain());
  scatter(scene, colliders); grass(scene, low ? 5000 : 16000);
  const village = [[-17, -6, 1, 0xc7663f], [-14, 11, 0.9, 0x3f8d84], [16, 6, 1.1, 0x3f8d84], [17, -13, 0.95, 0xd99a45], [-2, -21, 1.15, 0xc7663f], [12, 19, 0.85, 0xd99a45]];
  village.forEach(([x, z, s, c]) => house(scene, colliders, x, z, s, c, SITES.dorf));
  const bell = bellTower(scene, colliders);
  const stones = Object.fromEntries(['hain', 'salz', 'grat'].map(k => [k, klangstein(scene, colliders, k)]));

  const water = new THREE.Mesh(new THREE.CircleGeometry(66, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8fd0e6, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.72 }));
  water.position.set(SITES.salz.x, WATER, SITES.salz.z); scene.add(water);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x6a5a6a, 1.2), sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(low ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
  scene.add(hemi, sun, sun.target);

  const zone = Object.fromEntries(['hain', 'salz', 'grat', 'turm'].map((k, i) => [k, hushUniforms.uZones.value[i]]));
  const dir = new THREE.Vector3();
  return {
    colliders, stones, bell,
    setFreed(key, done) { zone[key].w = done ? 999 : 0; if (stones[key]) stones[key].glow.emissiveIntensity = done ? 1.6 : 0.15; },
    free(key) { zone[key].w = 0.01; if (stones[key]) stones[key].glow.emissiveIntensity = 1.6; },
    hushAt(x, z) {
      return Math.max(...Object.values(zone).map(v => { const d = Math.hypot(x - v.x, z - v.y); return d < v.w ? 0 : 1 - ss(v.z * 0.6, v.z, d); }));
    },
    update(dt, time, pos, elapsed) {
      hushUniforms.uTime.value = elapsed;
      for (const v of Object.values(zone)) if (v.w > 0 && v.w < 999) v.w = v.w > v.z + 20 ? 999 : v.w + dt * 22;
      for (const s of Object.values(stones)) { s.ring.rotation.set(elapsed * 0.5, elapsed * 0.7, 0); s.core.rotation.y = elapsed; s.core.position.y = 6.5 + Math.sin(elapsed * 1.5) * 0.2; }
      let i = 1; while (PALETTE[i].t < time) i++;
      const a = PALETTE[i - 1], b = PALETTE[i], t = (time - a.t) / (b.t - a.t);
      dome.u.top.value.lerpColors(a.a, b.a, t); dome.u.low.value.lerpColors(a.b, b.b, t);
      scene.fog.color.copy(dome.u.low.value);
      sun.color.lerpColors(a.c, b.c, t); sun.intensity = mix(a.i, b.i, t);
      hemi.color.copy(dome.u.top.value).lerp(new THREE.Color(1, 1, 1), 0.5); hemi.intensity = 0.7 + sun.intensity * 0.3;
      const ang = (time - 0.25) * 6.283;
      dir.set(Math.cos(ang), Math.sin(ang), 0.45).normalize();
      dome.u.sun.value.copy(dir); dome.u.night.value = 1 - ss(-0.12, 0.12, dir.y);
      if (dir.y < 0) dir.negate();
      dir.y = Math.max(dir.y, 0.22);
      sun.position.copy(pos).addScaledVector(dir, 100); sun.target.position.copy(pos);
      dome.mesh.position.set(pos.x, 0, pos.z);
    },
  };
}
