import * as THREE from 'three';
import { bellShape, heightAt } from './world.js';
import { figure, glow, material } from './models.js';
import { Rig, POSE, AT, standPose, sample, rootAt, gait, strideOf, mix } from './rig.js';
import { CLIPS } from './clips.js';
import { makeWeapon } from './weapons.js';
import { Wolf } from './wolf.js';
export { makeWeapon };

// Bewegungssteuerung einer menschlichen Figur: Gangart aus Geschwindigkeit, darueber Aktionen mit Ueberblendung.
const OBEN = ['s', 'c', 'n', 'R', 'r', 'L', 'l', 'eR', 'eL', 'two', 'gR', 'gL'].flatMap(k => Array.from({ length: { two: 1, gR: 1, gL: 1 }[k] ?? 3 }, (_, i) => AT[k] + i));
export class Actor {
  constructor(who, weapon, scale = 1) {
    const f = figure(who); this.g = f.g; this.meshes = f.meshes; this.who = who; this.rig = new Rig(f.m); f.m.scale.setScalar(scale); this.scale = scale;
    this.out = new Float32Array(POSE); this.tmp = new Float32Array(POSE); this.from = new Float32Array(POSE); this.act = new Float32Array(POSE); this.base = standPose.slice(); this.out.set(standPose);
    this.blend = 1; this.blendT = 0.15; this.clip = null; this.t = 0; this.phase = Math.random(); this.vx = this.vz = 0; this.time = Math.random() * 9; this.idle = null; this.idleW = 0; this.lean = 0; this.stance = standPose; this.haltung = 0;
    if (weapon) this.arm(weapon);
  }
  arm(id) {
    this.rig.gripR.clear(); this.rig.gripL.clear(); this.weapon = makeWeapon(id); const bow = id.endsWith('bogen'); (bow ? this.rig.gripL : this.rig.gripR).add(this.weapon); if (bow) this.weapon.rotation.y = Math.PI / 2;
  }
  play(name, { rate = 1, blend = 0.12, oben = false } = {}) { this.from.set(this.out); this.from[AT.flip] = 0; this.blend = 0; this.blendT = blend; this.clip = CLIPS[name]; this.name = name; this.t = 0; this.rate = rate; this.oben = oben; this.fired = false; }
  stop(blend = 0.18) { if (!this.clip) return; this.from.set(this.out); this.from[AT.flip] = 0; this.clip = null; this.name = null; this.blend = 0; this.blendT = blend; }
  get busy() { return this.clip && this.t < (this.clip.frei ?? this.clip.dur); }
  in(window) { return this.clip && window && this.t >= window[0] && this.t <= window[1]; }
  // vx, vz: Geschwindigkeit im Koerperraum (z = vorwaerts). Liefert den Vortrieb der Aktion in Metern.
  update(dt, vx = 0, vz = 0, { stance = standPose, arme = 1, turn = 0, air = false } = {}) {
    this.time += dt; const k = Math.min(1, dt * 11), s = this.scale; this.vx += (vx / s - this.vx) * k; this.vz += (vz / s - this.vz) * k; for (let i = 0; i < POSE; i++) this.base[i] += (stance[i] - this.base[i]) * Math.min(1, dt * 13); this.haltung += ((1 - arme) - this.haltung) * k;
    const sp = Math.hypot(this.vx, this.vz); this.phase += dt * sp / strideOf(sp); if (sp < 0.05 && Math.abs(turn) > 0.8) this.phase += dt * 0.9;
    const o = this.tmp; gait(o, this.base, this.phase, this.vx, this.vz, { haltung: this.haltung });
    const br = Math.sin(this.time * 1.9), st = Math.max(0, 1 - sp); o[AT.c] += br * 0.018; o[AT.h + 1] += br * 0.004; o[AT.R + 1] += br * 0.006; o[AT.L + 1] += br * 0.006; o[AT.H + 1] += Math.sin(this.time * 0.37) * 0.05 * st; o[AT.h] += Math.sin(this.time * 0.37) * 0.018 * st; o[AT.n + 1] += Math.sin(this.time * 0.53) * 0.12 * st;
    this.lean += (Math.max(-0.22, Math.min(0.22, turn * sp * 0.012)) - this.lean) * Math.min(1, dt * 6); o[AT.H + 2] -= this.lean; o[AT.n + 2] += this.lean * 0.6;
    if (this.idle && !this.clip) { this.idleW = Math.min(1, this.idleW + dt * 3); sample(CLIPS[this.idle], this.time, this.act); mix(o, o, this.act, this.idleW); }
    else this.idleW = 0;
    let root = 0;
    if (this.clip) {
      const a = this.t, b = this.t = this.t + dt * this.rate, c = this.clip; sample(c, b, this.act); if (c.root) root = (rootAt(c, b) - rootAt(c, a)) * s;
      if (this.oben && sp > 0.2) for (const i of OBEN) o[i] = this.act[i]; else o.set(this.act);
      if (b >= c.dur && !c.loop && c.name !== 'tod' && c.name !== 'sprung') { this.from.set(o); this.from[AT.flip] = 0; this.out.set(this.from); this.clip = null; this.name = null; this.blend = 0; this.blendT = 0.16; gait(o, this.base, this.phase, this.vx, this.vz, { haltung: this.haltung }); }
    }
    if (this.blend < 1) { this.blend = Math.min(1, this.blend + dt / this.blendT); const u = this.blend, e = u * u * (3 - 2 * u); mix(this.out, this.from, o, e); this.out[AT.flip] = o[AT.flip]; } else this.out.set(o);
    return root;
  }
  // Nach dem Setzen von Ort und Drehung aufrufen
  pose(dt, ground) {
    const g = this.g; g.updateMatrixWorld(true);
    if (ground) { const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y), S = this.scale; this.rig.ground = (x, z) => Math.max(-0.35, Math.min(0.35, (heightAt(g.position.x + (x * c + z * s) * S, g.position.z + (z * c - x * s) * S) - g.position.y) / S)); } else this.rig.ground = null;
    this.rig.apply(this.out, dt);
  }
  look(target, on, dt) { const r = this.rig; r.lookK += ((on ? 1 : 0) - r.lookK) * Math.min(1, dt * 4); if (target) { r.lookAt ??= new THREE.Vector3(); r.lookAt.copy(target); this.g.worldToLocal(r.lookAt).divideScalar(this.scale); } }
}
export const ENEMIES = {
  wolf: { name: 'Hochlandwolf', hp: 38, speed: 6.4, dmg: 9, range: 2.5, cool: 1.5, moves: ['biss'], poise: 6, xp: 16, h: 1 },
  raeuber: { name: 'Wegelagerer', hp: 60, speed: 4, dmg: 13, range: 2.6, cool: 1.2, moves: ['stich', 'hohlschwung', 'hieb1'], rate: { hieb1: 0.62 }, combo: { hieb1: 'hieb2' }, poise: 10, xp: 26, h: 1.8 },
  hohl: { name: 'Hohler Wächter', hp: 95, speed: 2.7, dmg: 20, range: 2.7, cool: 1.5, moves: ['hohlhieb', 'hohlschwung'], poise: 32, xp: 40, h: 1.95 },
  raunen: { name: 'Raunende', hp: 52, speed: 2.6, dmg: 13, range: 15, cool: 1.8, moves: ['raunenwurf'], poise: 8, xp: 32, h: 2.1, ranged: true },
  orvane: { name: 'Orvane, die erste Glöcknerin', hp: 520, speed: 4.2, dmg: 24, range: 4, cool: 0.9, moves: ['orvbogen', 'hieb1', 'orvschlag'], rate: { hieb1: 0.75, hieb2: 0.8, hieb3: 0.8 }, combo: { hieb1: 'hieb2', hieb2: 'hieb3' }, poise: 90, xp: 250, h: 2.3, boss: true },
};
export function makeEnemy(type, x, z, site, low) {
  const d = ENEMIES[type], m = type === 'wolf' ? new Wolf(low) : new Actor(type, { raeuber: Math.random() < 0.6 ? 'kurzschwert' : 'streitaxt', hohl: 'rostschwert', orvane: 'orvane' }[type], { hohl: 1.1, orvane: 1.12 }[type] ?? 0.97 + Math.random() * 0.06);
  if (type === 'wolf') m.g.scale.setScalar(1.12 + Math.random() * 0.12);
  m.g.position.set(x, heightAt(x, z), z); m.g.rotation.y = Math.random() * 6.28;
  return { type, d, m, g: m.g, site, hp: d.hp, home: { x, z }, state: 'idle', cool: 1, kx: 0, kz: 0, flash: 0, poise: d.poise, special: 4, summoned: false, side: Math.random() < 0.5 ? -1 : 1, sideT: 0, turn: 0 };
}
export function flash(e, on) { if (e.m.wolf) return; if (on !== e.lit) { e.lit = on; glow(e.m.meshes, 0xff6a3a, on ? 0.22 : 0); } }
export { bellShape, material };
