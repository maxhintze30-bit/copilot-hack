import * as THREE from 'three';
// Wolf: Koerper als weich verschmolzene Rundkegel (Abstandsfeld), daraus ein Netz per Surface Nets.
// Fell sind mehrere Schalen, die im Shader zu Straehnen ausgestanzt werden.
const C = [ // [x,y,z,r] -> [x,y,z,r], Knochen
  [0, .75, -.42, .135, 0, .73, -.1, .14, 0], [0, .73, -.1, .14, 0, .71, .22, .185, 1], [0, .62, .16, .12, 0, .62, .3, .14, 1], [0, .82, .14, .11, 0, .82, .28, .13, 1], [0, .78, .32, .155, 0, .95, .58, .108, 2],
  [0, .985, .64, .09, 0, .965, .73, .078, 3], [.05, .945, .665, .055, .035, .93, .74, .04, 3], [0, .945, .77, .05, 0, .918, .915, .03, 3], [0, .895, .74, .034, 0, .887, .885, .02, 3], [0, .932, .93, .017, 0, .928, .94, .017, 3], [.036, 1.0, .725, .026, .02, .975, .79, .024, 3], [.052, 1.045, .635, .034, .076, 1.15, .625, .006, 3],
  [0, .77, -.53, .055, 0, .62, -.72, .066, 4], [0, .62, -.72, .066, 0, .36, -.86, .02, 5],
  [.095, .68, .25, .09, .112, .46, .17, .05, 6], [.112, .46, .17, .05, .11, .20, .2, .031, 7], [.11, .20, .2, .03, .11, .07, .215, .028, 8], [.11, .035, .22, .035, .11, .032, .27, .032, 8],
  [.085, .70, -.40, .125, .125, .47, -.29, .068, 9], [.125, .47, -.29, .062, .115, .27, -.51, .03, 10], [.115, .27, -.51, .031, .115, .07, -.455, .027, 11], [.115, .035, -.44, .035, .115, .032, -.385, .032, 11],
];
// Knochen: 0 Huefte 1 Brust 2 Hals 3 Kopf 4/5 Rute, links 6-11, rechts 12-17
const JOINT = [[0, .74, -.35], [0, .74, .0], [0, .78, .30], [0, .95, .60], [0, .78, -.52], [0, .62, -.72], [.095, .68, .25], [.112, .46, .17], [.11, .20, .2], [.085, .70, -.40], [.125, .47, -.29], [.115, .27, -.51]];
const J = [...JOINT, ...JOINT.slice(6).map(([x, y, z]) => [-x, y, z])].map(a => new THREE.Vector3(...a));
const cone = (c, x, y, z) => { const ax = c[4] - c[0], ay = c[5] - c[1], az = c[6] - c[2], px = x - c[0], py = y - c[1], pz = z - c[2]; const t = Math.max(0, Math.min(1, (px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az))); return Math.hypot(px - ax * t, py - ay * t, pz - az * t) - (c[3] + (c[7] - c[3]) * t); };
function field(x, y, z) { x = Math.abs(x); let d = 1; for (const c of C) { const e = cone(c, x, y, z), k = c[8] < 2 ? .055 : c[8] === 3 ? .018 : .035, h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * .25; } return d; }
let geo = null;
function build(low) {
  const s = low ? .024 : .0165, O = [-.3, -.012, -1], N = [Math.round(.6 / s) + 1, Math.round(1.24 / s) + 1, Math.round(2.05 / s) + 1], [X, Y, Z] = N, F = new Float32Array(X * Y * Z), at = (i, j, k) => i + X * (j + Y * k);
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i <= X >> 1; i++) F[at(i, j, k)] = F[at(X - 1 - i, j, k)] = field(O[0] + i * s, O[1] + j * s, O[2] + k * s);
  const id = new Int32Array(X * Y * Z).fill(-1), P = [], I = [];
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    let n = 0, x = 0, y = 0, z = 0;
    for (let e = 0; e < 12; e++) { const ax = e >> 2, u = e & 1, v = (e >> 1) & 1, a = ax === 0 ? [0, u, v] : ax === 1 ? [u, 0, v] : [u, v, 0], b = [...a]; b[ax] = 1; const fa = F[at(i + a[0], j + a[1], k + a[2])], fb = F[at(i + b[0], j + b[1], k + b[2])]; if (fa < 0 === fb < 0) continue; const t = fa / (fa - fb); x += a[0] + (b[0] - a[0]) * t; y += a[1] + (b[1] - a[1]) * t; z += a[2] + (b[2] - a[2]) * t; n++; }
    if (n) { id[at(i, j, k)] = P.length / 3; P.push(O[0] + (i + x / n) * s, O[1] + (j + y / n) * s, O[2] + (k + z / n) * s); }
  }
  const quad = (a, b, c, d, f) => { if (f) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); };
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const f = F[at(i, j, k)] < 0;
    if (f !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], f);
    if (f !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], f);
    if (f !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], f); }
  const n = P.length / 3, nor = new Float32Array(n * 3), si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), col = new Float32Array(n * 3), fur = new Float32Array(n), c = new THREE.Color(), grey = new THREE.Color(0x4d4a46), back = new THREE.Color(0x24221f), pale = new THREE.Color(0x9a9184), dark = new THREE.Color(0x0c0b0b), e = .006;
  const ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], g = [field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)], l = Math.hypot(...g) || 1; nor.set(g.map(v => v / l), i * 3);
    const w = new Array(12).fill(0); for (const q of C) w[q[8]] = Math.max(w[q[8]], 1 / Math.pow(Math.max(.012, cone(q, Math.abs(x), y, z) + .03), 3)); if (z < -.1) w[1] *= .3;
    const o = w.map((v, b) => [v, b]).sort((a, b) => b[0] - a[0]).slice(0, 4), sum = o.reduce((a, b) => a + b[0], 0); o.forEach(([v, b], q) => { si[i * 4 + q] = b > 5 && x < 0 ? b + 6 : b; sw[i * 4 + q] = v / sum; });
    const top = nor[i * 3 + 1], leg = 1 - ss(.36, .56, y), head = ss(.6, .72, z), tail = ss(-.5, -.62, z);
    c.copy(grey).lerp(back, ss(.25, .85, top) * .85).lerp(pale, Math.max(ss(.1, -.7, top) * .8, leg * .6) * (1 - tail * .4)); if (head) c.lerp(pale, head * ss(.96, .9, y) * .7); if (z > .915) c.copy(dark); if (y < .025) c.lerp(dark, .6);
    col.set([c.r, c.g, c.b], i * 3); fur[i] = (.05 + ss(.1, .35, z) * (1 - head) * .035 + tail * .02 - Math.max(0, -top) * .008) * (1 - leg * .75) * (1 - head * .86) * (z > .9 ? 0 : 1);
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('color', new THREE.BufferAttribute(col, 3)); G.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); G.setAttribute('fur', new THREE.BufferAttribute(fur, 1)); G.setIndex(I); return G;
}
const shells = [];
function furMat(u) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: u ? .95 : .85 });
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute float fur; varying vec3 vB; varying float vF;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vB = position; vF = fur; transformed += normalize(normal * .75 + vec3(0., -.35, -.55) * ${u.toFixed(3)}) * fur * ${u.toFixed(3)};`);
    s.fragmentShader = 'varying vec3 vB; varying float vF; float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 q = vB * 210.; vec3 f = fract(q) - .5; float hh = h3(floor(q)), big = h3(floor(vB * 38.));
      ${u ? `if (vF < .004 || hh * .75 + big * .3 < ${u.toFixed(3)} || dot(f, f) > ${(0.62 * (1 - u * .75)).toFixed(3)}) discard;` : ''}
      diffuseColor.rgb *= ${(0.42 + u * 1.0).toFixed(3)} * (.75 + .5 * hh) * (.85 + .3 * big);`);
  }; m.customProgramCacheKey = () => 'fell' + u; return m;
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), qx = (a, b = 0, c = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(a, b, c, 'YXZ'));
export class Wolf {
  constructor(low) {
    geo ??= build(low); const n = low ? 5 : 12; while (shells.length < n) shells.push(furMat(shells.length / n));
    this.g = new THREE.Group(); this.bones = J.map(p => { const b = new THREE.Bone(); b.position.copy(p); this.g.add(b); return b; }); this.g.updateMatrixWorld(true); const sk = new THREE.Skeleton(this.bones);
    this.meshes = shells.map((m, i) => { const o = new THREE.SkinnedMesh(geo, m); o.bind(sk, new THREE.Matrix4()); o.frustumCulled = false; o.castShadow = i === 0; o.receiveShadow = true; this.g.add(o); return o; });
    const eye = new THREE.MeshStandardMaterial({ color: 0xc98a2a, roughness: .1, emissive: 0x7a4a10, emissiveIntensity: .5 }), pup = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: .1 }); this.wolf = true;
    for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.SphereGeometry(.0125, 12, 8), eye), b = new THREE.Mesh(new THREE.SphereGeometry(.0065, 8, 6), pup); a.position.set(s * .045, .975, .775).sub(J[3]); b.position.set(s * .049, .976, .785).sub(J[3]); this.bones[3].add(a, b); }
    this.phase = Math.random(); this.clip = null; this.t = 0; this.w = 0; this.sp = 0; this.dead = 0; this.time = Math.random() * 9;
  }
  play(name) { this.clip = { biss: { name, dur: 1.15, hit: [.52, .72], frei: 1.05 }, treffer: { name, dur: .45, frei: .4 }, tod: { name, dur: 1 } }[name]; this.t = 0; }
  update(dt, vx, vz) {
    this.time += dt; const sp = Math.hypot(vx, vz); this.sp += (sp - this.sp) * Math.min(1, dt * 8); const v = this.sp, run = Math.min(1, Math.max(0, (v - 3) / 2.5)), go = Math.min(1, v / .8), stride = .7 + v * .32; this.phase += dt * v / stride;
    let root = 0, crouch = 0, pitch = 0, lift = 0, headP = 0, roll = 0, neckP = 0, hit = 0; const e = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    if (this.clip) {
      const o = this.t; this.t += dt; const t = this.t;
      if (this.clip.name === 'biss') { const w = e(0, .35, t) * (1 - e(.48, .58, t)), l = e(.48, .6, t) * (1 - e(.7, .95, t)); crouch = w * .14; pitch = w * .10 - l * .28; lift = l * .2; headP = w * .25 - l * .3 + e(.6, .68, t) * (1 - e(.7, .85, t)) * .55; neckP = -w * .15; const r = x => e(.45, .8, x) * 1.7; root = r(t) - r(o); }
      if (this.clip.name === 'treffer') { hit = Math.sin(Math.min(1, t / .45) * 3.14); crouch = hit * .1; headP = -hit * .5; neckP = -hit * .3; root = -dt * hit * 1.6; }
      if (this.clip.name === 'tod') this.dead = e(0, .55, t); else if (t >= this.clip.dur) this.clip = null;
    }
    roll = this.dead * 1.45;
    const w = this.phase * 6.283, bob = Math.sin(w * (run > .5 ? 1 : 2)) * (.015 + run * .05) * go, flex = Math.sin(w + .6) * .2 * run, br = Math.sin(this.time * 2.2) * .006, B = this.bones, D = [], pos = [];
    const base = V(0, -crouch - bob * .5 + lift + br - this.dead * .53, 0), Rr = qx(0, 0, roll);
    D[0] = qx(pitch - flex * .5, 0, 0).premultiply(Rr); D[1] = qx(pitch + flex * .5, Math.sin(w) * .04 * go, 0).premultiply(Rr); const about = V(0, .74, -.12), pl = (i, p, q) => V().copy(J[i]).sub(J[p]).applyQuaternion(q).add(pos[p]);
    pos[0] = V().copy(J[0]).sub(about).applyQuaternion(D[0]).add(about).add(base); pos[1] = pl(1, 0, D[0]);
    const stalk = Math.min(1, crouch * 7); D[2] = qx(pitch * .3 + neckP + .28 * run + stalk * .5 - bob, 0, 0).premultiply(Rr); pos[2] = pl(2, 1, D[1]); D[3] = qx(headP + .1 * run - stalk * .15 + bob * 1.5 + Math.sin(this.time * .7) * .05 * (1 - go), Math.sin(this.time * .43) * .25 * (1 - go), 0).premultiply(Rr); pos[3] = pl(3, 2, D[2]);
    D[4] = qx(-.15 - .55 * run + Math.sin(this.time * 1.9) * .06 + this.dead * .3, Math.sin(w) * .15 * go, 0).premultiply(D[0]); pos[4] = pl(4, 0, D[0]); D[5] = qx(-.1 - .35 * run + Math.sin(this.time * 1.9 - .8) * .1, Math.sin(w - .8) * .25 * go, 0).premultiply(D[4]); pos[5] = pl(5, 4, D[4]);
    const dx = sp ? vx / sp : 0, dz = sp ? vz / sp : 1;
    [[6, 0, 0], [12, .5, .13], [9, .5, .52], [15, 0, .66]].forEach(([b, tr, ga], k) => {
      let ph = this.phase + tr + (ga - tr) * run; ph -= Math.floor(ph); const front = k < 2, duty = .58 - .24 * run, reach = Math.min(.62, stride * duty * (run ? .8 : 1)); let a, up = 0, pa = 0;
      if (ph < duty) { a = reach * (.5 - ph / duty); pa = Math.max(0, ph / duty - .6) * .9; } else { const u = (ph - duty) / (1 - duty); a = reach * (-.5 + u * u * (3 - 2 * u)); up = Math.sin(u * 3.14) * (.09 + .12 * run); pa = Math.sin(u * 3.14) * 1.1; }
      const par = front ? 1 : 0, m = b + 2, ground = front ? .03 : .03; D[m] = qx(pa * go, 0, 0); pos[b] = pl(b, par, D[par]);
      const paw = V(J[m].x + dx * a * go, 0, J[m].z + (front ? .02 : .055) + dz * a * go), tip = V(0, ground - J[m].y, front ? .02 : .055); paw.y = ground + up * go;
      if (this.clip?.name === 'biss' && front) { paw.y += lift * 1.3; paw.z += lift * 1.1; }
      if (this.dead > 0) { const s = b < 12 ? 1 : -1; const r2 = V(J[m].x, J[m].y - .74, J[m].z + (front ? .18 : -.1)).applyQuaternion(Rr).add(V(0, .21, 0)); paw.lerp(r2.add(V(0, s > 0 ? .02 : -.02, 0)), this.dead); D[m].slerp(Rr.clone().multiply(qx(.5)), this.dead); }
      const end = paw.clone().sub(tip.applyQuaternion(D[m])), A = pos[b], l1 = J[b].distanceTo(J[b + 1]), l2 = J[b + 1].distanceTo(J[m]), dir = end.sub(A); let d = Math.min(dir.length(), (l1 + l2) * .995); d = Math.max(d, Math.abs(l1 - l2) + .02); dir.normalize();
      const pole = V(0, 0, front ? -1 : 1).applyQuaternion(D[par]); pole.addScaledVector(dir, -pole.dot(dir)).normalize(); const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), h = Math.sqrt(Math.max(0, 1 - c * c)), kn = V().copy(A).addScaledVector(dir, c * l1).addScaledVector(pole, h * l1), en = V().copy(A).addScaledVector(dir, d);
      const rot = (i, j, p, q) => { const r = V().copy(J[j]).sub(J[i]).normalize(); D[i] = new THREE.Quaternion().setFromUnitVectors(r, V().copy(q).sub(p).normalize()); }; rot(b, b + 1, A, kn); rot(b + 1, m, kn, en); pos[b + 1] = kn; pos[m] = en;
    });
    B.forEach((b, i) => { b.position.copy(pos[i]); b.quaternion.copy(D[i]); });
    return root;
  }
}
