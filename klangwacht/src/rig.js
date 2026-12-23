import * as THREE from 'three';
// Laufzeit-Skelett: Eine Pose ist ein Zahlenvektor (Huefte, Rumpf, Hand- und Fussziele).
// Posen lassen sich frei mischen; Arme und Beine werden danach per inverser Kinematik geloest,
// deshalb bleiben Fuesse am Boden und Haende an der Waffe.
const SLOTS = { h: 3, H: 3, s: 3, c: 3, n: 3, R: 3, r: 3, L: 3, l: 3, eR: 3, eL: 3, fl: 3, fr: 3, al: 3, ar: 3, two: 1, gR: 1, gL: 1, flip: 1 };
export const AT = {}; let size = 0; for (const k in SLOTS) { AT[k] = size; size += SLOTS[k]; }
export const POSE = size;

// Ruhestand: Schwert gesenkt, linker Fuss leicht vor. Haende relativ zur Schultermitte, Fuesse zur Mitte.
export const STAND = {
  h: [0, -0.035, 0], H: [0.02, -0.12, 0], s: [0.04, 0.04, 0], c: [0.05, 0.03, 0], n: [-0.15, 0.06, 0],
  R: [-0.31, -0.46, 0.1], r: [-0.12, -0.42, 0.9], L: [0.31, -0.5, 0.06], l: [0.1, 0.35, 0.93], eR: [-0.5, -0.3, -1], eL: [0.5, -0.3, -1],
  fl: [0.13, 0, 0.13], fr: [-0.14, 0, -0.12], al: [0, 0.16, 0], ar: [0, -0.42, 0], two: 0, gR: 1, gL: 0.35, flip: 0,
};
export function write(out, o, base) {
  if (base) out.set(base);
  for (const k in o) { const v = o[k], i = AT[k]; if (i === undefined) throw new Error('Unbekannter Posenwert ' + k); if (Array.isArray(v)) for (let j = 0; j < SLOTS[k]; j++) out[i + j] = v[j]; else out[i] = v; }
  return out;
}
export const standPose = write(new Float32Array(POSE), STAND);
export const mix = (out, a, b, k) => { for (let i = 0; i < POSE; i++) out[i] = a[i] + (b[i] - a[i]) * k; return out; };

// Schluesselposen -> glatte Spuren (monotone Kubik: weich, ohne Ueberschwingen)
function track(ts, vs) {
  const n = ts.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (ts[i + 1] - ts[i - 1]) / ((2 * ts[i + 1] - ts[i] - ts[i - 1]) / d[i - 1] + (ts[i + 1] + ts[i] - 2 * ts[i - 1]) / d[i]);
  return t => {
    if (t <= ts[0]) return vs[0]; if (t >= ts[n - 1]) return vs[n - 1];
    let i = 0; while (t > ts[i + 1]) i++;
    const h = ts[i + 1] - ts[i], u = (t - ts[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * vs[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}
const FPS = 60;
// def: { dur, keys: [[t, pose], ...], root: [[t, z], ...], welt: Fuesse stehen im Raum, nicht am Koerper }
export function compile(def, base = STAND) {
  const n = Math.round(def.dur * FPS) + 1, data = new Float32Array(n * POSE), root = new Float32Array(n), b = write(new Float32Array(POSE), base);
  const full = def.keys.map(([t, o]) => [t, o]);
  for (let i = 0; i < POSE; i++) {
    const name = Object.keys(AT).filter(k => AT[k] <= i).pop(), j = i - AT[name];
    const ks = full.filter(([, o]) => o[name] !== undefined || o === 0).map(([t, o]) => [t, o === 0 ? b[i] : Array.isArray(o[name]) ? o[name][j] : o[name]]);
    if (!ks.length) { for (let f = 0; f < n; f++) data[f * POSE + i] = b[i]; continue; }
    if (ks[0][0] > 0 && !def.loop) ks.unshift([0, b[i]]);
    const fn = ks.length > 1 ? track(ks.map(k => k[0]), ks.map(k => k[1])) : () => ks[0][1];
    for (let f = 0; f < n; f++) data[f * POSE + i] = fn(f / FPS);
  }
  if (def.root) {
    const fn = track(def.root.map(k => k[0]), def.root.map(k => k[1]));
    for (let f = 0; f < n; f++) { root[f] = fn(f / FPS); if (def.welt) { data[f * POSE + AT.fl + 2] -= root[f]; data[f * POSE + AT.fr + 2] -= root[f]; } }
  }
  return { ...def, n, data, rootZ: root };
}
export function sample(clip, t, out) {
  const f = Math.max(0, Math.min(clip.n - 1.001, (clip.loop ? t % clip.dur : t) * FPS)), i = Math.floor(f), k = f - i, a = i * POSE, d = clip.data;
  for (let j = 0; j < POSE; j++) out[j] = d[a + j] + (d[a + POSE + j] - d[a + j]) * k;
  return out;
}
export const rootAt = (clip, t) => { const f = Math.max(0, Math.min(clip.n - 1.001, t * FPS)), i = Math.floor(f); return clip.rootZ[i] + (clip.rootZ[i + 1] - clip.rootZ[i]) * (f - i); };

// Gang aus Geschwindigkeit: Standfuss wandert genau mit dem Boden, Schwungfuss hebt ab.
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export function gait(out, base, phase, vx, vz, o = {}) {
  out.set(base);
  const sp = Math.hypot(vx, vz), go = ss(0.05, 1.1, sp); if (go <= 0) return out;
  const run = ss(2.6, 5, sp), sprint = ss(5.6, 7.2, sp), duty = 0.62 - 0.26 * run - 0.04 * sprint, stride = strideOf(sp), dx = vx / sp, dz = vz / sp, back = dz < -0.3 ? 1 : 0;
  const foot = (ph, i, a, side) => {
    ph -= Math.floor(ph); const reach = stride * duty; let along, up = 0, pitch = 0;
    if (ph < duty) { const u = ph / duty; along = reach * (0.5 - u); pitch = u < 0.18 ? -0.32 * (1 - u / 0.18) * (1 - run * 0.7) : u > 0.62 ? 0.62 * ss(0.62, 1, u) * (0.7 + 0.5 * run) : 0; up = u > 0.62 ? 0.055 * ss(0.62, 1, u) * (1 + run) : 0; }
    else { const u = (ph - duty) / (1 - duty), e = u * u * (3 - 2 * u); along = reach * (-0.5 + e); up = Math.sin(Math.PI * Math.pow(u, 0.85)) * (0.09 + 0.23 * run + 0.10 * sprint) + 0.055 * (1 - u) * (1 + run); pitch = 0.62 * (0.7 + 0.5 * run) * (1 - ss(0, 0.65, u)) - 0.32 * ss(0.6, 1, u) * (1 - run * 0.7); }
    if (run && !back) along -= 0.10 * run * stride * 0.25;
    const w = side * (0.105 - 0.035 * run);
    out[i] = base[i] * (1 - go) + (w + dx * along) * go; out[i + 1] = up * go; out[i + 2] = base[i + 2] * (1 - go) + dz * along * go;
    out[a] = pitch * go * (Math.abs(dz) * 0.8 + 0.2) * (back ? -0.6 : 1); out[a + 1] = base[a + 1] * (1 - go * 0.8);
  };
  foot(phase, AT.fl, AT.al, 1); foot(phase + 0.5, AT.fr, AT.ar, -1);
  const w = phase * Math.PI * 2, s = Math.sin(w + 0.35), b2 = Math.cos(w * 2 - 0.6 - run * 1.9), add = (k, j, v) => { out[AT[k] + j] += v * go; };
  add('h', 1, -0.015 - 0.055 * run - 0.02 * sprint + b2 * (0.018 + 0.026 * run)); add('h', 0, Math.cos(w - 0.4) * 0.022 * (1 - run * 0.6)); add('h', 2, 0.02 * run);
  const face = Math.abs(dz);
  add('H', 0, (0.03 + 0.13 * run + 0.12 * sprint) * dz); add('H', 1, s * -(0.09 + 0.10 * run) * face); add('H', 2, Math.cos(w - 0.4) * 0.045 - dx * 0.08 * run);
  add('s', 0, 0.05 * run * dz); add('s', 1, s * 0.06 * face); add('c', 0, 0.05 * run * dz + b2 * 0.02 * run); add('c', 1, s * (0.10 + 0.17 * run) * face); add('n', 0, -0.10 * run - 0.06 * sprint); add('n', 1, -s * 0.10 * face);
  if (o.arme !== false) {
    // Arme pendeln gegengleich, beim Laufen angewinkelt
    const f = (1 - (o.haltung ?? 0)) * go, set = (k, a) => { for (let j = 0; j < 3; j++) out[AT[k] + j] += (a[j] - out[AT[k] + j]) * f; };
    const L = -s, R = s, A = 0.16 + 0.12 * run;
    const arm = (q, sd) => [sd * (0.27 - 0.03 * run + 0.05 * Math.max(0, -q)), -0.52 + 0.17 * run + 0.05 * sprint + Math.max(0, q) * (0.05 + 0.18 * run) + Math.max(0, -q) * 0.05 * run, 0.05 + 0.08 * run + q * A];
    set('L', arm(-L * 1, 1)); set('R', arm(-R * 1, -1)); set('l', [-0.1, 0.55 + 0.2 * run, 0.8]); set('r', [-0.22 - 0.1 * run, -0.35 + 0.1 * run - R * 0.2, 0.9 - 0.35 * sprint]); set('eL', [0.45, -0.2, -1]); set('eR', [-0.45, -0.2, -1]);
    out[AT.gL] += (0.75 - out[AT.gL]) * run * f;
  }
  return out;
}
export const strideOf = sp => 0.75 + sp * 0.42 + Math.max(0, sp - 3) * 0.08; // Doppelschritt in Metern

// ------------------------------------------------------------------ Loeser
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), M = new THREE.Matrix4();
const e1 = new THREE.Euler(0, 0, 0, 'YXZ'), qa = Q(), qb = Q(), qc = Q(), va = V(), vb = V(), vc = V(), vd = V(), ve = V();
const frame = (out, y, z) => { // Drehung mit Y-Achse y, Z moeglichst nah an z
  va.crossVectors(y, z).normalize(); vb.crossVectors(va, y); M.makeBasis(va, y, vb); return out.setFromRotationMatrix(M);
};
const SIDE = ['L', 'R'];
export class Rig {
  constructor(root, scale = 1) {
    this.root = root; this.bones = {}; root.updateMatrixWorld(true);
    root.traverse(o => { if (o.isBone) this.bones[o.name] = o; });
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), B = this.bones; this.rest = {}; this.D = {}; this.pos = {};
    for (const n in B) { const m = new THREE.Matrix4().multiplyMatrices(inv, B[n].matrixWorld), p = V(), q = Q(), s = V(); m.decompose(p, q, s); this.rest[n] = { p, q, qi: q.clone().invert() }; this.D[n] = Q(); this.pos[n] = p.clone(); }
    const armature = B.hips.parent; armature.updateMatrixWorld(true); this.armInv = new THREE.Matrix4().multiplyMatrices(inv, armature.matrixWorld).invert(); this.armQ = Q().setFromRotationMatrix(this.armInv);
    const r = this.rest; this.k = r.hips.p.y / 0.98; // Groesse gegenueber der Bezugsfigur
    this.scale = scale; this.sh = V().addVectors(r.uparmL.p, r.uparmR.p).multiplyScalar(0.5);
    this.limb = {};
    for (const s of SIDE) {
      const mk = (a, b, c, hint) => { const A = r[a].p, Bp = r[b].p, C = r[c].p, d1 = V().subVectors(Bp, A), d2 = V().subVectors(C, Bp), o = { a, b, c, l1: d1.length(), l2: d2.length() }; d1.normalize(); d2.normalize(); o.q1 = frame(Q(), d1, hint).invert(); o.q2 = frame(Q(), d2, hint).invert(); return o; };
      this.limb['arm' + s] = mk('uparm' + s, 'loarm' + s, 'hand' + s, new THREE.Vector3(0, 0, 1)); this.limb['leg' + s] = mk('thigh' + s, 'shin' + s, 'foot' + s, new THREE.Vector3(0, 0, 1));
      // Handrahmen: f = Fingerrichtung, k = quer durch die Faust (Daumenseite), n = Handflaeche
      const f = V().subVectors(r['fingA' + s].p, r['hand' + s].p).normalize(), k = V().subVectors(r['thumA' + s].p, r['hand' + s].p); k.addScaledVector(f, -k.dot(f)).normalize();
      const n = V().crossVectors(f, k); if (n.y > 0) n.negate();
      this['hand' + s] = { f, k, n, qi: frame(Q(), k, f).invert() };
      const h = new THREE.Group(), hb = B['hand' + s], g = V().copy(r['hand' + s].p).addScaledVector(f, 0.088 * this.k).addScaledVector(n, 0.036 * this.k);
      h.position.copy(g.sub(r['hand' + s].p).applyQuaternion(r['hand' + s].qi)); va.crossVectors(k, f); vb.crossVectors(va, k).normalize(); // Waffe: y = Klinge, x = Schneide
      M.makeBasis(f.clone(), k.clone(), V().crossVectors(f, k)); h.quaternion.copy(r['hand' + s].qi).multiply(qa.setFromRotationMatrix(M)); hb.add(h); this['grip' + s] = h;
    }
    this.capes = []; for (let i = 0; i < 3; i++) if (B[`cape${i}0`]) this.capes.push([0, 1, 2, 3].map(j => `cape${i}${j}`));
    this.chain = this.capes.map(c => c.map((n, j) => { const next = c[j + 1], p = r[n].p; const len = next ? r[next].p.distanceTo(p) : r[c[j - 1]].p.distanceTo(p); return { n, len, x: V(), v: V(), dir: next ? V().subVectors(r[next].p, p).normalize() : V().subVectors(p, r[c[j - 1]].p).normalize() }; }));
    this.fresh = true; this.ground = null; this.lookAt = null; this.lookK = 0;
  }
  put(n, parent) { // Weltdrehung D[n] in lokale Knochendrehung uebersetzen
    const b = this.bones[n], r = this.rest[n]; qa.copy(this.D[n]).multiply(r.q);
    if (parent) { qb.copy(this.D[parent]).multiply(this.rest[parent].q).invert(); b.quaternion.copy(qb.multiply(qa)); } else b.quaternion.copy(qc.copy(this.armQ).multiply(qa));
  }
  fk(n, parent) { return this.pos[n].copy(this.rest[n].p).sub(this.rest[parent].p).applyQuaternion(this.D[parent]).add(this.pos[parent]); }
  two(L, target, pole) { // Zwei-Knochen-IK; liefert Drehungen fuer L.a und L.b
    const A = this.pos[L.a]; vc.subVectors(target, A); let d = vc.length(); const max = (L.l1 + L.l2) * 0.9985; if (d > max) d = max; d = Math.max(d, Math.abs(L.l1 - L.l2) + 0.02); vc.normalize();
    vd.copy(pole).addScaledVector(vc, -pole.dot(vc)).normalize();
    const c = (L.l1 * L.l1 + d * d - L.l2 * L.l2) / (2 * L.l1 * d), s = Math.sqrt(Math.max(0, 1 - c * c));
    ve.copy(vc).multiplyScalar(c * L.l1).addScaledVector(vd, s * L.l1); const el = this.pos[L.b].copy(A).add(ve); const end = this.pos[L.c].copy(A).addScaledVector(vc, d);
    const flip = L.a[0] === 'u' ? -1 : 1; // Ellbogen zeigen nach hinten, Knie nach vorn
    const up = ve.normalize().clone(), hint = vd.clone().multiplyScalar(flip); this.D[L.a].copy(frame(qa, up, hint)).multiply(L.q1);
    const lo = end.clone().sub(el).normalize(); this.D[L.b].copy(frame(qa, lo, hint)).multiply(L.q2); return lo;
  }
  apply(p, dt = 0) {
    const { D, pos, rest, k } = this, eu = (q, i, s = 1) => q.setFromEuler(e1.set(p[i] * s, p[i + 1] * s, p[i + 2] * s)), g = AT;
    pos.hips.set(p[g.h] * k, p[g.h + 1] * k, p[g.h + 2] * k).add(rest.hips.p); eu(D.hips, g.H);
    const flip = p[g.flip];
    // Huefte so weit senken, dass beide Fuesse ihr Ziel erreichen
    const feet = {}; for (const s of SIDE) {
      const i = g[s === 'L' ? 'fl' : 'fr'], a = g[s === 'L' ? 'al' : 'ar'], f = feet[s] = { t: V(), pitch: p[a], yaw: p[a + 1], toe: p[a + 2] };
      f.t.set(p[i] * k, rest['foot' + s].p.y + p[i + 1] * k, p[i + 2] * k + rest['foot' + s].p.z * 0.4);
      const dx = f.t.x - pos.hips.x, dz = f.t.z - pos.hips.z, dd = Math.hypot(dx, dz), far = 0.60 * k; if (dd > far) { f.t.x = pos.hips.x + dx / dd * far; f.t.z = pos.hips.z + dz / dd * far; if (dz < 0) f.pitch = Math.max(f.pitch, Math.min(0.75, (dd - far) * 3)); } // Fuss schleift nach
      if (this.ground && Math.abs(flip) < 0.01) f.t.y += this.ground(f.t.x, f.t.z);
      f.t.y += Math.max(0, Math.sin(f.pitch)) * 0.10 * k; f.t.z += Math.max(0, Math.sin(f.pitch)) * 0.03 * k;
    }
    if (Math.abs(flip) < 0.01) for (const s of SIDE) { const L = this.limb['leg' + s], T = this.pos['thigh' + s].copy(rest['thigh' + s].p).sub(rest.hips.p).applyQuaternion(D.hips).add(pos.hips), f = feet[s].t, r = (L.l1 + L.l2) * 0.997, h2 = (T.x - f.x) ** 2 + (T.z - f.z) ** 2, lim = f.y + Math.sqrt(Math.max(0.01, r * r - h2)); if (T.y > lim) pos.hips.y -= Math.min(0.5, T.y - lim); }
    let F = null; if (Math.abs(flip) >= 0.01) { F = qc.setFromAxisAngle(vc.set(1, 0, 0), flip).clone(); D.hips.premultiply(F); }
    eu(D.spine, g.s).premultiply(D.hips); eu(D.chest, g.c).premultiply(D.spine); this.fk('spine', 'hips'); this.fk('chest', 'spine'); this.fk('neck', 'chest');
    eu(D.neck, g.n, 0.45).premultiply(D.chest); eu(D.head, g.n).premultiply(D.chest);
    if (this.lookAt && this.lookK > 0.01) { // Blick folgt einem Ziel, begrenzt
      va.copy(this.lookAt).sub(this.fk('head', 'neck')); const a = Math.max(-1.1, Math.min(1.1, Math.atan2(va.x, va.z))), b = Math.max(-0.5, Math.min(0.5, -Math.atan2(va.y, Math.hypot(va.x, va.z)))); qb.setFromEuler(e1.set(b, a, 0)); D.head.slerp(qb, this.lookK * 0.8); D.neck.slerp(D.head, 0.4 * this.lookK);
    }
    this.fk('head', 'neck');
    // Arme: Ziele im Raum des Brustkorbs
    const S = V().copy(this.sh).sub(rest.chest.p).applyQuaternion(D.chest).add(pos.chest), tg = {};
    for (const s of ['R', 'L']) {
      const t = V().set(p[g[s]], p[g[s] + 1], p[g[s] + 2]).multiplyScalar(k).applyQuaternion(D.chest).add(S), i = g[s === 'R' ? 'r' : 'l'], b = V().set(p[i], p[i + 1], p[i + 2]).normalize().applyQuaternion(D.chest);
      if (s === 'L' && p[g.two] > 0.01) { const w = p[g.two], h = tg.R; t.lerp(V().copy(h.t).addScaledVector(h.b, -0.115 * k).addScaledVector(h.lo, 0.0), w); b.lerp(h.b, w).normalize(); }
      const c = 'clav' + s; this.fk(c, 'chest'); D[c].copy(D.chest); // Schluesselbein geht bei hohen Armen mit
      const U = this.fk('uparm' + s, c), dir = va.subVectors(t, U).normalize(), out = vb.subVectors(U, pos[c]).normalize(); qb.setFromUnitVectors(out, vd.copy(out).addScaledVector(dir, 0.32).normalize()); D[c].premultiply(qb); this.fk('uparm' + s, c);
      const e = g['e' + s], pole = V().set(p[e], p[e + 1], p[e + 2]).normalize().applyQuaternion(D.chest);
      const lo = this.two(this.limb['arm' + s], t, pole), H = this['hand' + s], hf = V().copy(lo).addScaledVector(b, -lo.dot(b)); hf.addScaledVector(pole, -0.12).addScaledVector(b, -hf.dot(b)).normalize();
      const hq = D['hand' + s]; hq.copy(frame(qa, b, hf)).multiply(H.qi);
      // halbe Handdrehung auf den Unterarm verteilen
      qb.copy(hq).multiply(qc.copy(D['loarm' + s]).invert()); const tw = 2 * Math.atan2(qb.x * lo.x + qb.y * lo.y + qb.z * lo.z, qb.w), wr = Math.atan2(Math.sin(tw), Math.cos(tw)); D['twist' + s].copy(D['loarm' + s]).premultiply(qb.setFromAxisAngle(lo, wr * 0.6)); D['loarm' + s].premultiply(qb.setFromAxisAngle(lo, wr * 0.2)); 
      tg[s] = { t: V().copy(pos['hand' + s]), b, lo };
      const cu = p[g['g' + s]]; va.crossVectors(H.f, H.n).normalize(); qb.setFromAxisAngle(va, 1.25 * cu); D['fingA' + s].copy(hq).multiply(qb); qb.setFromAxisAngle(va, 2.55 * cu); D['fingB' + s].copy(hq).multiply(qb);
      vb.copy(H.f).negate(); qb.setFromAxisAngle(vb, (s === 'R' ? 1 : -1) * 0.5 * cu); D['thumA' + s].copy(hq).multiply(qb); qc.setFromAxisAngle(va, 0.9 * cu); D['thumB' + s].copy(hq).multiply(qb).multiply(qc);
    }
    for (const s of SIDE) {
      const L = this.limb['leg' + s], f = feet[s]; this.fk('thigh' + s, 'hips'); const pole = V().set(Math.sin(f.yaw * 0.7) * 1 + (s === 'L' ? 0.06 : -0.06), 0, Math.cos(f.yaw * 0.7));
      if (F) { f.t.sub(pos.hips).applyQuaternion(F).add(pos.hips); pole.applyQuaternion(F); } else pole.applyQuaternion(qb.setFromAxisAngle(vc.set(0, 1, 0), p[g.H + 1] * 0.5));
      this.two(L, f.t, pole);
      const q = D['foot' + s]; q.setFromEuler(e1.set(f.pitch, f.yaw, 0)); if (F) q.premultiply(F); D['toe' + s].setFromEuler(e1.set(f.pitch > 0 ? f.pitch * 0.15 : f.pitch, f.yaw, 0)); if (F) D['toe' + s].premultiply(F);
    }
    this.bones.hips.position.copy(pos.hips).applyMatrix4(this.armInv);
    this.put('hips'); this.put('spine', 'hips'); this.put('chest', 'spine'); this.put('neck', 'chest'); this.put('head', 'neck');
    for (const s of SIDE) { this.put('clav' + s, 'chest'); this.put('uparm' + s, 'clav' + s); this.put('loarm' + s, 'uparm' + s); this.put('twist' + s, 'loarm' + s); this.put('hand' + s, 'loarm' + s); this.put('fingA' + s, 'hand' + s); this.put('fingB' + s, 'fingA' + s); this.put('thumA' + s, 'hand' + s); this.put('thumB' + s, 'thumA' + s); this.put('thigh' + s, 'hips'); this.put('shin' + s, 'thigh' + s); this.put('foot' + s, 'shin' + s); this.put('toe' + s, 'foot' + s); }
    if (this.chain.length) this.cloth(dt);
  }
  // Umhang: Federketten im Weltraum mit Koerperkollision
  cloth(dt) {
    const R = this.root, sc = R.scale.x, wq = R.getWorldQuaternion(new THREE.Quaternion()), wp = R.getWorldPosition(V()), toW = v => v.multiplyScalar(sc).applyQuaternion(wq).add(wp), iq = wq.clone().invert(), h = Math.min(0.033, dt);
    const down = V().set(0, -1, 0), back = V().set(0, 0, -1).applyQuaternion(this.D.chest).applyQuaternion(wq), chest = toW(V().copy(this.pos.chest)), hip = toW(V().copy(this.pos.hips)), t = (this.time = (this.time ?? Math.random() * 9) + dt);
    this.chain.forEach((c, ci) => {
      let parent = 'chest';
      for (let j = 0; j < c.length; j++) {
        const o = c[j], base = this.fk(o.n, parent), head = toW(V().copy(base)), len = o.len * sc, rest = V().copy(o.dir).applyQuaternion(this.D.chest).applyQuaternion(wq);
        if (this.fresh || o.x.distanceToSquared(head) > 9) { o.x.copy(head).addScaledVector(rest, len); o.v.set(0, 0, 0); }
        const old = o.x.clone(); o.v.multiplyScalar(Math.exp(-3.2 * h)); o.v.y -= 9.8 * h; const w = Math.sin(t * 1.7 + ci + j * 0.7) + 0.5 * Math.sin(t * 3.9 + ci * 2 + j); o.v.addScaledVector(back, (0.5 + w * 0.45) * h * 1.6); o.v.addScaledVector(rest, 3 * h);
        o.x.addScaledVector(o.v, h);
        const fix = () => { va.subVectors(o.x, head).normalize(); o.x.copy(head).addScaledVector(va, len); }; fix();
        // vor dem Ruecken und den Beinen bleiben
        for (const [a, b, r] of [[chest, hip, 0.21], [hip, V().set(hip.x, wp.y, hip.z), 0.24]]) { vb.subVectors(b, a); const u = Math.max(0, Math.min(1, vc.subVectors(o.x, a).dot(vb) / vb.lengthSq())); vc.copy(a).addScaledVector(vb, u); vd.subVectors(o.x, vc); const d = vd.length(), m = r * sc * this.k; if (d < m) { vd.addScaledVector(back, 0.12).normalize(); o.x.copy(vc).addScaledVector(vd, m); } if (vd.dot(back) < 0) o.x.addScaledVector(back, -vd.dot(back) * 0.35); }
        fix();
        // Nur bis zu einem Hoechstwinkel vom Ruhefall abheben; so schlaegt der Stoff nie um
        va.subVectors(o.x, head).normalize(); vb.copy(rest).lerp(down, 0.6).normalize(); const an = va.angleTo(vb), mx = 0.75 + j * 0.12; if (an > mx) { qb.setFromUnitVectors(vb, va); qc.identity().slerp(qb, mx / an); va.copy(vb).applyQuaternion(qc); o.x.copy(head).addScaledVector(va, len); }
        if (h > 0) { vb.subVectors(o.x, old).divideScalar(h); if (vb.lengthSq() > 49) vb.setLength(7); o.v.lerp(vb, 0.85); }
        va.subVectors(o.x, head).normalize().applyQuaternion(iq); vb.copy(o.dir).applyQuaternion(this.D.chest); this.D[o.n].copy(this.D.chest).premultiply(qb.setFromUnitVectors(vb, va)); this.put(o.n, parent); parent = o.n;
      }
    });
    this.fresh = false;
  }
}
