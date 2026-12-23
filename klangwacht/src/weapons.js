import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { material } from './models.js';
// Waffen der Klangwacht. Ursprung = Griffmitte, +y = Klinge, +x = Schneide.
const lathe = (pts, n = 16) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
function part(g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  if (!geo.attributes.color) { const c = new Float32Array(geo.attributes.position.count * 3).fill(1); geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  const o = new THREE.Mesh(geo, material(m)); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o;
}
// Klinge mit Hohlkehle: Querschnitt entlang der Laenge gezogen
function blade(len, w, t, tip = 0.12, y0 = 0.1, curve = 0) {
  const S = 26, prof = [[-1, 0], [-0.55, 0.8], [-0.2, 0.55], [0.2, 0.55], [0.55, 0.8], [1, 0], [0.55, -0.8], [0.2, -0.55], [-0.2, -0.55], [-0.55, -0.8]], P = [], I = [], U = [];
  for (let i = 0; i <= S; i++) { const u = i / S, y = y0 + u * len, k = u > 1 - tip ? Math.sqrt(Math.max(0, (1 - u) / tip)) : 1, ww = w * (1 - 0.28 * u) * k, tt = t * (1 - 0.45 * u) * Math.max(0.15, k); for (const [a, b] of prof) { P.push(a * ww + curve * u * u, y, b * tt); U.push(a * 0.1, u); } }
  for (let i = 0; i < S; i++) for (let j = 0; j < 10; j++) { const a = i * 10 + j, b = i * 10 + (j + 1) % 10; I.push(a, a + 10, b, b, a + 10, b + 10); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
const griff = (l, r = 0.0155) => { const p = []; for (let i = 0; i <= 24; i++) p.push([r + 0.0018 * Math.cos(i * 2.6), -l / 2 + l * i / 24]); return lathe(p, 12); };
export function makeWeapon(id) {
  const g = new THREE.Group();
  if (id.endsWith('bogen')) {
    const c = new THREE.CatmullRomCurve3([[0.22, -0.78, 0], [0.12, -0.72, 0], [0.0, -0.4, 0], [-0.05, 0, 0], [0.0, 0.4, 0], [0.12, 0.72, 0], [0.22, 0.78, 0]].map(p => new THREE.Vector3(-p[0], p[1], p[2])));
    part(g, new THREE.TubeGeometry(c, 40, 0.014, 8), 'leder'); part(g, griff(0.16, 0.02), 'leder_dunkel', 0.045); for (const s of [-1, 1]) part(g, new THREE.SphereGeometry(0.018, 10, 8), 'bronze', -0.2, 0.775 * s);
    const st = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.2, -0.77, 0), new THREE.Vector3(-0.2, 0, 0), new THREE.Vector3(-0.2, 0.77, 0)]), new THREE.LineBasicMaterial({ color: 0xcfc6b0 })); g.add(st); g.userData.sehne = st;
  } else if (id === 'hammer') {
    part(g, lathe([[0.014, -0.16], [0.017, 0], [0.013, 0.26], [0, 0.26]], 10), 'leder'); part(g, new THREE.CylinderGeometry(0.03, 0.034, 0.15, 8).rotateZ(Math.PI / 2), 'eisen', 0, 0.25);
  } else if (id === 'streitaxt') {
    part(g, lathe([[0.016, -0.32], [0.019, -0.2], [0.015, 0.1], [0.017, 0.62], [0.012, 0.68], [0, 0.68]], 12), 'leder'); part(g, griff(0.26, 0.0185), 'leder_dunkel');
    const s = new THREE.Shape(); s.moveTo(-0.03, -0.05); s.quadraticCurveTo(0.06, -0.05, 0.15, -0.15); s.quadraticCurveTo(0.235, 0, 0.15, 0.13); s.quadraticCurveTo(0.06, 0.05, -0.03, 0.045);
    part(g, new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.010, bevelSegments: 2 }), 'eisen', 0, 0.56, -0.006); part(g, new THREE.CylinderGeometry(0.03, 0.03, 0.1, 12), 'bronze', 0, 0.56);
  } else if (id === 'gabelstab') { // Stimmgabel auf kurzem Schaft
    part(g, griff(0.34, 0.018), 'leder_dunkel'); part(g, lathe([[0, -0.24], [0.026, -0.23], [0.03, -0.2], [0.018, -0.17], [0.017, 0.2], [0.03, 0.22], [0.03, 0.25], [0.018, 0.28], [0.018, 0.42], [0, 0.43]]), 'bronze');
    part(g, new THREE.TorusGeometry(0.062, 0.0165, 10, 20, Math.PI).rotateZ(Math.PI), 'stahl', 0, 0.48); for (const x of [-0.062, 0.062]) part(g, lathe([[0.0165, 0], [0.0155, 0.3], [0.013, 0.46], [0, 0.465]], 10), 'stahl', x, 0.48);
  } else if (id === 'orvane') { // Klangspalter: doppelte Klinge wie eine Gabel
    part(g, griff(0.42, 0.02), 'leder_dunkel'); part(g, lathe([[0, -0.3], [0.03, -0.29], [0.036, -0.25], [0.022, -0.21], [0.02, 0.2], [0.05, 0.23], [0.055, 0.27], [0.03, 0.3], [0, 0.3]]), 'bronze');
    for (const s of [-1, 1]) { const b = blade(1.15, 0.032, 0.013, 0.2, 0.26, 0); b.translate(s * 0.058, 0, 0); part(g, b, 'stahl_dunkel'); } part(g, new THREE.TorusGeometry(0.055, 0.02, 10, 20), 'bronze', 0, 0.27, 0, Math.PI / 2); for (const h of [0.55, 0.85]) part(g, new THREE.CylinderGeometry(0.008, 0.008, 0.11, 8), 'bronze', 0, h, 0, 0, 0, Math.PI / 2);
  } else {
    const relic = id === 'nachhall', l = { kurzschwert: 0.62, langschwert: 0.9 }[id] ?? 0.96, k = relic ? 'bronze' : id === 'rostschwert' ? 'rost' : id === 'kurzschwert' ? 'eisen' : 'bronze';
    part(g, blade(l, relic ? 0.034 : 0.027, 0.0065, 0.1, 0.115), id === 'rostschwert' ? 'rost' : 'stahl'); part(g, griff(0.2), 'leder_dunkel');
    const q = new THREE.CatmullRomCurve3([[-0.13, 0.135, 0], [-0.07, 0.115, 0], [0, 0.108, 0], [0.07, 0.115, 0], [0.13, 0.135, 0]].map(p => new THREE.Vector3(...p))); part(g, new THREE.TubeGeometry(q, 20, 0.0115, 8), k); for (const s of [-1, 1]) part(g, new THREE.SphereGeometry(0.017, 12, 8), k, s * 0.13, 0.135);
    part(g, lathe([[0, -0.158], [0.012, -0.157], [0.028, -0.145], [0.030, -0.135], [0.022, -0.115], [0.015, -0.1], [0, -0.1]]), k); // Glockenknauf
    if (relic) for (let i = 0; i < 7; i++) { const m = part(g, new THREE.OctahedronGeometry(0.008), 'glut', 0, 0.2 + i * 0.1, 0); m.scale.z = 1.1; m.castShadow = false; }
  }
  // je Material ein Netz
  const by = new Map(), keep = []; g.updateMatrixWorld(true); for (const o of [...g.children]) { if (!o.isMesh) { keep.push(o); continue; } const e = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix); for (const a of Object.keys(e.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(a)) e.deleteAttribute(a); by.set(o.material, [...(by.get(o.material) ?? []), e]); }
  const out = new THREE.Group(); out.userData = g.userData; for (const [m, l] of by) { const o = new THREE.Mesh(mergeGeometries(l), m); o.castShadow = o.receiveShadow = true; out.add(o); } keep.forEach(o => out.add(o)); return out;
}
