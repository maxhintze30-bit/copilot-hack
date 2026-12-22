import * as THREE from 'three';
import { std, bellShape, heightAt } from './world.js';

function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}
function limb(parent, len, r, mat, x, y) {
  const j = new THREE.Group(); j.position.set(x, y, 0); parent.add(j);
  part(j, new THREE.CapsuleGeometry(r, len, 3, 7), mat, 0, -len / 2, 0);
  return j;
}

export function makePerson(color, { hero = false } = {}) {
  const g = new THREE.Group(), cloth = std(color, { side: THREE.DoubleSide }), dark = std(0x3c3347), skin = std(0xd9a07e);
  const body = new THREE.Group(); g.add(body);
  part(body, new THREE.CylinderGeometry(0.24, 0.42, 0.95, 9), cloth, 0, 1.12);
  part(body, new THREE.SphereGeometry(0.23, 12, 10), skin, 0, 1.82);
  part(body, new THREE.SphereGeometry(0.27, 10, 8, 0, 6.3, 0, 1.7), hero ? cloth : std(0x5a3a34), 0, 1.86, -0.04).rotation.x = -0.35;
  part(body, new THREE.TorusGeometry(0.24, 0.09, 6, 12).rotateX(Math.PI / 2), std(hero ? 0xffc46b : 0xf0dfc8), 0, 1.58);
  const legs = [limb(g, 0.6, 0.1, dark, -0.15, 0.75), limb(g, 0.6, 0.1, dark, 0.15, 0.75)];
  const arms = [limb(body, 0.5, 0.08, cloth, -0.34, 1.5), limb(body, 0.5, 0.08, cloth, 0.34, 1.5)];
  let cape;
  if (hero) {
    cape = part(body, new THREE.CylinderGeometry(0.26, 0.55, 1.15, 9, 1, true, Math.PI * 0.6, Math.PI * 0.8).translate(0, -0.55, 0), std(0x2c6f78, { side: THREE.DoubleSide }), 0, 1.6, -0.03);
    // Waffe: ein Stab mit grosser Stimmgabel.
    const fork = new THREE.Group(), metal = std(0xffd38a, { metalness: 0.6, roughness: 0.3, emissive: 0xff9a40, emissiveIntensity: 0.5 });
    part(fork, new THREE.CylinderGeometry(0.035, 0.045, 1.5, 6), std(0x5b3f4a));
    part(fork, new THREE.TorusGeometry(0.16, 0.035, 6, 12, Math.PI).rotateZ(Math.PI), metal, 0, 0.9);
    for (const x of [-0.16, 0.16]) part(fork, new THREE.CylinderGeometry(0.035, 0.035, 0.55, 6), metal, x, 1.17);
    fork.position.set(0, -0.55, 0.1); fork.rotation.x = 1.1; arms[1].add(fork);
  }
  return { g, body, legs, arms, cape };
}

export function walkPose(p, phase, amount) {
  const s = Math.sin(phase) * 0.75 * amount;
  p.legs[0].rotation.x = s; p.legs[1].rotation.x = -s;
  p.arms[0].rotation.x = -s * 0.8; p.arms[1].rotation.x = s * 0.5 - 0.25;
  p.body.position.y = Math.abs(Math.cos(phase)) * 0.05 * amount;
  if (p.cape) p.cape.rotation.x = 0.08 + amount * 0.35 + Math.sin(phase * 2) * 0.04;
}

export const ENEMIES = {
  schlucker: { name: 'Schlucker', hp: 42, speed: 4.6, dmg: 9, range: 1.9, wind: 0.45, xp: 18, size: 0.8, color: 0x9fb4d8 },
  hohlklang: { name: 'Hohlklang', hp: 110, speed: 2.7, dmg: 20, range: 2.9, wind: 0.8, xp: 38, size: 1.6, color: 0x8d7fb5 },
  fluesterer: { name: 'Flüsterer', hp: 48, speed: 3.2, dmg: 11, range: 15, wind: 0.7, xp: 26, size: 1, color: 0xd59ac0, ranged: true },
  orvane: { name: 'Orvane, die erste Glöcknerin', hp: 460, speed: 4, dmg: 18, range: 3.4, wind: 0.65, xp: 200, size: 1.5, color: 0xff7f9a, boss: true },
};

// Stillwesen: schwebende, hohle Glasglocken mit einem dunklen Kern statt eines Gesichts.
export function makeEnemy(type, x, z, site) {
  const d = ENEMIES[type], g = new THREE.Group();
  const glass = std(d.color, { transparent: true, opacity: 0.82, roughness: 0.2, emissive: d.color, emissiveIntensity: 0.25, side: THREE.DoubleSide });
  if (d.boss) {
    const p = makePerson(0x4a2c4f); p.g.scale.setScalar(0.95); g.add(p.g);
    const crown = part(p.body, bellShape(), std(0xc98a4a, { metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide }), 0, 1.92); crown.scale.set(0.42, 0.6, 0.42);
    for (let i = 0; i < 5; i++) { const b = part(g, bellShape(), glass, Math.cos(i * 1.257) * 1.1, 1.1, Math.sin(i * 1.257) * 1.1); b.scale.set(0.25, 0.4, 0.25); }
  } else {
    part(g, bellShape(), glass, 0, 0.7).scale.set(0.75, 1.15, 0.75);
    part(g, new THREE.OctahedronGeometry(0.22), std(0x1c1428, { emissive: 0xff5a6a, emissiveIntensity: 1.5 }), 0, 1, 0.25);
    for (let i = 0; i < 5; i++) part(g, new THREE.ConeGeometry(0.08, type === 'schlucker' ? 0.6 : 0.95, 4).rotateX(Math.PI), glass, Math.cos(i * 1.257) * 0.42, 0.4, Math.sin(i * 1.257) * 0.42);
    if (d.ranged) part(g, new THREE.TorusGeometry(0.95, 0.05, 6, 24).rotateX(1.4), glass, 0, 1.2);
  }
  g.scale.setScalar(d.size); g.position.set(x, heightAt(x, z), z);
  return { type, d, g, glass, site, hp: d.hp, home: { x, z }, state: 'idle', t: 0, cool: 1, kx: 0, kz: 0, flash: 0, phase: Math.random() * 6, special: 4, summoned: false };
}
