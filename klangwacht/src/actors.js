import * as THREE from 'three';
import { bellShape, boxGeo, heightAt } from './world.js';
import { mat } from './textures.js';

function part(parent, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; parent.add(o); return o;
}
const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 18);
const steel = () => mat('metal', 0xa9adb2, { metalness: 0.9, roughness: 0.32 });
const wood = () => mat('bark', 0x5a3f28), hide = () => mat('cloth', 0x3a281b);

export function makeWeapon(id) {
  const g = new THREE.Group();
  const blade = (w, l, m) => { const s = new THREE.Shape([[-w, 0], [w, 0], [w * 0.8, l * 0.86], [0, l], [-w * 0.8, l * 0.86]].map(p => new THREE.Vector2(...p))); return part(g, new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 1 }), m, 0, 0.12, -0.004); };
  if (id.endsWith('bogen')) {
    const c = new THREE.CatmullRomCurve3([[0, -0.75, 0.2], [0, -0.45, -0.02], [0, 0, -0.1], [0, 0.45, -0.02], [0, 0.75, 0.2]].map(p => new THREE.Vector3(...p)));
    part(g, new THREE.TubeGeometry(c, 24, 0.018, 7), id === 'eibenbogen' ? mat('bark', 0x8a4a2a) : wood()); part(g, new THREE.CylinderGeometry(0.003, 0.003, 1.5, 4), hide(), 0, 0, 0.2); part(g, new THREE.CylinderGeometry(0.024, 0.024, 0.16, 8), hide(), 0, 0, -0.1);
  } else if (id === 'streitaxt') {
    part(g, new THREE.CylinderGeometry(0.018, 0.022, 0.95, 8), wood(), 0, 0.32); const s = new THREE.Shape(); s.moveTo(0, -0.06); s.quadraticCurveTo(0.12, -0.06, 0.2, -0.16); s.quadraticCurveTo(0.27, 0, 0.2, 0.16); s.quadraticCurveTo(0.12, 0.06, 0, 0.06);
    part(g, new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 }), steel(), 0, 0.68, -0.01);
  } else if (id === 'gabelstab') {
    part(g, new THREE.CylinderGeometry(0.018, 0.024, 0.9, 8), wood(), 0, 0.2); const m = mat('metal', 0xc08a45, { metalness: 0.9, roughness: 0.35 });
    part(g, new THREE.TorusGeometry(0.07, 0.016, 8, 14, Math.PI).rotateZ(Math.PI), m, 0, 0.72); for (const x of [-0.07, 0.07]) part(g, new THREE.CylinderGeometry(0.014, 0.016, 0.36, 8), m, x, 0.9);
  } else {
    const relic = id === 'nachhall', l = { kurzschwert: 0.62, langschwert: 0.88 }[id] ?? 0.92;
    blade(relic ? 0.036 : 0.028, l, relic ? mat('metal', 0x6fa8b0, { metalness: 0.9, roughness: 0.25, emissive: 0x2a8f9a, emissiveIntensity: 0.12 }) : steel());
    const m = mat('metal', relic ? 0xb08040 : 0x6a5a42, { metalness: 0.85, roughness: 0.4 });
    part(g, boxGeo(0.24, 0.03, 0.045), m, 0, 0.11); part(g, new THREE.CylinderGeometry(0.017, 0.019, 0.2, 8), hide()); part(g, new THREE.SphereGeometry(0.03, 10, 8), m, 0, -0.12);
  }
  return g;
}

function limb(parent, x, y, a, b, r, m1, m2, end) {
  const j = new THREE.Group(), k = new THREE.Group(); j.position.set(x, y, 0); parent.add(j); part(j, new THREE.CapsuleGeometry(r, a - r, 4, 10), m1, 0, -a / 2);
  k.position.y = -a; j.add(k); part(k, new THREE.CapsuleGeometry(r * 0.82, b - r, 4, 10), m2, 0, -b / 2); end?.(k, -b); j.low = k; return j;
}
// Mensch mit normalen Proportionen. opts: style (volk, wams, eisen, robe, hohl), hair, beard, helm.
export function makePerson(color, o = {}) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const hollow = o.style === 'hohl', plate = hollow || o.style === 'eisen', robe = o.style === 'robe';
  const coat = plate ? mat('metal', color, { metalness: 0.75, roughness: 0.5 }) : mat('cloth', color, { side: THREE.DoubleSide }), leather = hide(), skin = hollow ? new THREE.MeshBasicMaterial({ color: 0x030405 }) : mat('cloth', o.skin ?? 0xb98a6c, { roughness: 0.7 });
  part(body, lathe([[0.16, 0.92], [0.175, 1.05], [0.17, 1.15], [0.2, 1.32], [0.205, 1.42], [0.15, 1.5], [0.06, 1.55]]), coat).scale.z = 0.72;
  part(body, lathe(robe ? [[0.36, 0.06], [0.3, 0.4], [0.2, 0.95]] : [[0.24, 0.72], [0.21, 0.85], [0.175, 1]]), coat).scale.z = 0.8;
  part(body, new THREE.TorusGeometry(0.172, 0.022, 6, 20), leather, 0, 1, 0, Math.PI / 2).scale.y = 0.75;
  part(body, new THREE.CylinderGeometry(0.05, 0.06, 0.12, 10), skin, 0, 1.56);
  const head = new THREE.Group(); head.position.y = 1.7; body.add(head);
  part(head, new THREE.SphereGeometry(0.105, 18, 14), skin).scale.set(0.88, 1.18, 1);
  if (!hollow) {
    part(head, new THREE.ConeGeometry(0.018, 0.05, 6), skin, 0, -0.01, 0.108, -0.35);
    for (const x of [-0.036, 0.036]) { part(head, new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.3 }), x, 0.02, 0.092); part(head, new THREE.SphereGeometry(0.0065, 6, 6), new THREE.MeshBasicMaterial({ color: 0x1c140e }), x, 0.02, 0.102); part(head, boxGeo(0.034, 0.007, 0.012), hide(), x, 0.046, 0.097); }
    part(head, boxGeo(0.045, 0.006, 0.01), mat('cloth', 0x7a4a3c), 0, -0.055, 0.092);
    const hair = mat('bark', o.hair ?? 0x3a2516);
    if (!o.hood) { part(head, new THREE.SphereGeometry(0.115, 16, 12, 0, 6.3, 0, 1.55), hair, 0, 0.018, -0.012, -0.3).scale.set(0.95, 1.15, 1.02); if (o.long) part(head, new THREE.CapsuleGeometry(0.07, 0.16, 4, 10), hair, 0, -0.1, -0.075); }
    if (o.beard) part(head, new THREE.SphereGeometry(0.08, 12, 10), hair, 0, -0.09, 0.05).scale.set(0.85, 1.1, 0.65);
  } else for (const x of [-0.035, 0.035]) part(head, new THREE.SphereGeometry(0.011, 8, 6), new THREE.MeshBasicMaterial({ color: 0x9fe8ff }), x, 0.02, 0.1);
  if (o.hood) part(head, new THREE.SphereGeometry(0.15, 18, 14, 2.3, 4.85, 0, 2.3), coat, 0, 0.01, -0.02, 0, 0.08).scale.set(0.9, 1.15, 1.05);
  if (plate) {
    part(head, new THREE.SphereGeometry(0.132, 18, 12, 0, 6.3, 0, 1.6), coat, 0, 0.03, -0.005).scale.set(0.95, 1.15, 1.05);
    part(head, boxGeo(0.02, 0.13, 0.02), coat, 0, 0, 0.125); if (hollow) part(head, bellShape(), mat('metal', 0x7a5a35, { metalness: 0.8, roughness: 0.5 }), 0, 0.16).scale.set(0.05, 0.09, 0.05);
    for (const s of [-1, 1]) part(body, new THREE.SphereGeometry(0.11, 14, 8, 0, 6.3, 0, 1.6), coat, s * 0.225, 1.42, 0, 0, 0, -s * 0.35);
  }
  if (o.style === 'wams') { part(body, new THREE.TorusGeometry(0.2, 0.02, 5, 20), leather, 0, 1.24, 0, 1.2, 0.6).scale.y = 0.8; for (const s of [-1, 1]) part(body, new THREE.SphereGeometry(0.1, 12, 8, 0, 6.3, 0, 1.6), leather, s * 0.22, 1.42, 0, 0, 0, -s * 0.4); }
  const boot = (k, y) => part(k, boxGeo(0.1, 0.1, 0.25), leather, 0, y, 0.05), hand = (k, y) => part(k, new THREE.SphereGeometry(0.045, 10, 8), plate ? coat : skin, 0, y - 0.03);
  const trousers = plate ? coat : mat('cloth', 0x3b342b);
  const legs = [-0.095, 0.095].map(x => limb(g, x, 0.92, 0.43, 0.42, 0.075, trousers, leather, boot)), arms = [-0.235, 0.235].map(x => limb(body, x, 1.42, 0.3, 0.28, 0.055, coat, plate || o.style === 'wams' ? leather : coat, hand));
  if (o.cape) part(body, new THREE.CylinderGeometry(0.2, 0.36, 1.15, 14, 1, true, Math.PI * 0.62, Math.PI * 0.76), mat('cloth', o.cape, { side: THREE.DoubleSide }), 0, 0.9, 0.02);
  const grip = new THREE.Group(); grip.position.set(0, -0.31, 0.03); grip.rotation.x = 1.5; arms[1].low.add(grip);
  return { g, body, head, legs, arms, grip, coat };
}
export function walkPose(p, phase, amount, attack = 0) {
  const s = Math.sin(phase) * 0.6 * amount;
  p.legs[0].rotation.x = s; p.legs[1].rotation.x = -s; p.legs[0].low.rotation.x = Math.max(0, -Math.cos(phase)) * 0.9 * amount; p.legs[1].low.rotation.x = Math.max(0, Math.cos(phase)) * 0.9 * amount;
  p.arms[0].rotation.x = -s * 0.8; p.arms[1].rotation.x = attack > 0 ? -2.6 + attack * 2 : s * 0.5; p.arms[0].rotation.z = -0.1; p.arms[1].rotation.z = 0.1;
  p.arms[0].low.rotation.x = p.arms[1].low.rotation.x = -0.25 - amount * 0.35; p.body.position.y = Math.abs(Math.cos(phase)) * 0.035 * amount;
}

function makeWolf() {
  const g = new THREE.Group(), fur = mat('bark', 0x59544d), pale = mat('bark', 0x857d70), body = new THREE.Group(); g.add(body);
  part(body, new THREE.CapsuleGeometry(0.2, 0.6, 6, 12), fur, 0, 0.72, -0.05, Math.PI / 2); part(body, new THREE.SphereGeometry(0.25, 14, 10), fur, 0, 0.75, 0.32).scale.set(0.95, 1.1, 1.1);
  part(body, new THREE.CapsuleGeometry(0.13, 0.25, 4, 10), fur, 0, 0.93, 0.55, 0.8);
  const head = new THREE.Group(); head.position.set(0, 1.05, 0.72); body.add(head);
  part(head, new THREE.SphereGeometry(0.135, 14, 10), fur); part(head, new THREE.CylinderGeometry(0.04, 0.085, 0.24, 10), pale, 0, -0.04, 0.19, Math.PI / 2); part(head, new THREE.SphereGeometry(0.03, 8, 6), hide(), 0, -0.02, 0.31);
  for (const s of [-1, 1]) { part(head, new THREE.ConeGeometry(0.05, 0.14, 6), fur, s * 0.08, 0.15, -0.03); part(head, new THREE.SphereGeometry(0.014, 6, 6), new THREE.MeshBasicMaterial({ color: 0xe8b84a }), s * 0.06, 0.03, 0.115); }
  part(body, new THREE.CapsuleGeometry(0.065, 0.42, 4, 8), fur, 0, 0.62, -0.62, 0.7);
  const legs = [[-0.12, 0.3], [0.12, 0.3], [-0.12, -0.38], [0.12, -0.38]].map(([x, z]) => { const j = new THREE.Group(); j.position.set(x, 0.66, z); g.add(j); part(j, new THREE.CapsuleGeometry(0.055, 0.5, 4, 8), fur, 0, -0.32); part(j, new THREE.SphereGeometry(0.06, 8, 6), pale, 0, -0.62, 0.03); return j; });
  return { g, body, head, legs, coat: fur, wolf: true };
}
export const ENEMIES = {
  wolf: { name: 'Hochlandwolf', hp: 38, speed: 6.4, dmg: 9, range: 1.9, wind: 0.4, xp: 16, h: 1 },
  raeuber: { name: 'Wegelagerer', hp: 60, speed: 4, dmg: 13, range: 2.3, wind: 0.55, xp: 26, h: 1.8 },
  hohl: { name: 'Hohler Wächter', hp: 95, speed: 2.9, dmg: 20, range: 2.6, wind: 0.75, xp: 40, h: 1.95 },
  raunen: { name: 'Raunende', hp: 52, speed: 3, dmg: 13, range: 15, wind: 0.8, xp: 32, h: 1.8, ranged: true },
  orvane: { name: 'Orvane, die erste Glöcknerin', hp: 520, speed: 4, dmg: 24, range: 2.9, wind: 0.65, xp: 250, h: 2.1, boss: true },
};
export function makeEnemy(type, x, z, site) {
  const d = ENEMIES[type]; let m;
  if (type === 'wolf') m = makeWolf();
  else if (type === 'raeuber') m = makePerson([0x4b3a2a, 0x3f4436, 0x54382c][Math.floor(Math.random() * 3)], { style: 'wams', beard: Math.random() < 0.6, hood: Math.random() < 0.4, hair: 0x2c1c12 });
  else if (type === 'hohl') m = makePerson(0x5c6066, { style: 'hohl' });
  else if (type === 'raunen') m = makePerson(0x2f3b40, { style: 'robe', hood: true, skin: 0x7f8c8c });
  else m = makePerson(0x4a2530, { style: 'robe', cape: 0x241820, hair: 0xb9b4aa, long: true });
  if (type === 'raeuber') m.grip.add(makeWeapon(Math.random() < 0.6 ? 'kurzschwert' : 'streitaxt')); if (type === 'hohl') m.grip.add(makeWeapon('langschwert'));
  if (type === 'orvane') { m.grip.add(makeWeapon('gabelstab')); const b = part(m.head, new THREE.TorusGeometry(0.115, 0.014, 6, 24), mat('metal', 0xb08040, { metalness: 0.9, roughness: 0.35 }), 0, 0.07, 0, Math.PI / 2); for (let i = 0; i < 7; i++) part(b, bellShape(), b.material, Math.cos(i * 0.9) * 0.115, Math.sin(i * 0.9) * 0.115, 0, -Math.PI / 2).scale.set(0.025, 0.06, 0.025); }
  const s = d.h / (type === 'wolf' ? 1 : 1.83); m.g.scale.setScalar(s); m.g.position.set(x, heightAt(x, z), z);
  return { type, d, m, g: m.g, site, hp: d.hp, home: { x, z }, state: 'idle', t: 0, cool: 1, kx: 0, kz: 0, flash: 0, phase: Math.random() * 6, special: 4, summoned: false, vis: 0 };
}
export function poseEnemy(e, speed, dt) {
  e.phase += dt * (1.5 + speed * 1.7); const a = Math.min(1, speed / 3), wind = e.state === 'wind' ? Math.max(0.01, 1 - e.t / e.d.wind) * 0.35 : e.cool > e.coolMax - 0.25 ? 1 : 0;
  if (e.m.wolf) { const s = Math.sin(e.phase) * 0.7 * a; e.m.legs.forEach((l, i) => { l.rotation.x = i === 0 || i === 3 ? s : -s; }); e.m.body.rotation.x = e.state === 'wind' ? -0.22 : wind ? 0.18 : 0; e.m.body.position.y = Math.abs(Math.sin(e.phase)) * 0.05 * a; }
  else { walkPose(e.m, e.phase, a, wind); if (e.d.ranged && e.state === 'wind') e.m.arms[0].rotation.x = -1.6; }
  e.m.coat.emissive.setHex(e.flash > 0 ? 0x7a1c10 : 0);
}
