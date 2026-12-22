import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import * as S from './state.js';
import { createWorld, heightAt, rng, SITES, BELL, LIMIT, std } from './world.js';
import { makePerson, makeEnemy, walkPose } from './actors.js';
import { INTRO, STONE_TEXT, CHOICE, ENDINGS, NPCS } from './story.js';
import { UI, PADS } from './ui.js';
import { Input } from './input.js';
import { Sound, TONES } from './audio.js';

const canvas = document.getElementById('view');
const input = new Input(canvas), sound = new Sound();
const pref = k => { try { return localStorage.getItem(k); } catch { return null; } };
let low = (pref('klangwacht.low') ?? (input.touch ? '1' : '0')) === '1';

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.1, 700);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.6, 0.9));
composer.addPass(new OutputPass());
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, low ? 1.25 : 2);
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  composer.setPixelRatio(pr); composer.setSize(w, h);
  camera.aspect = w / h; camera.fov = w < h ? 74 : 62; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const world = createWorld(scene, low), ui = new UI(input, input.touch);
let s = S.newGame(), mode = 'title', elapsed = 0, saveT = 0, place = '';
let enemies = [], shots = [], rings = [], bits = [], finds = [], boss = null, puzzle = null;

// --- Figuren -----------------------------------------------------------
const hero = makePerson(0xd8553f, { hero: true }); scene.add(hero.g);
const p = { pos: new THREE.Vector3(0, 0, 14), vy: 0, ground: true, face: Math.PI, hp: 100, klang: 100, stamina: 100, phase: 0, atk: 0, dodge: 0, dx: 0, dz: 0, inv: 0, cd: { atk: 0, wave: 0, heal: 0 } };
const cam = { yaw: 0, pitch: 0.28 };
const npcs = NPCS.map(n => {
  const m = makePerson(n.color); m.g.position.set(n.x, heightAt(n.x, n.z), n.z); m.g.scale.setScalar(n.scale ?? 1);
  m.g.rotation.y = Math.atan2(-n.x, 12 - n.z); scene.add(m.g);
  world.colliders.push({ x: n.x, z: n.z, r: 0.5 });
  return { ...n, m };
});

const FINDS = { herbs: [], shards: [[176, -48], [-178, -70], [32, 118]] };
{ const r = rng(31); while (FINDS.herbs.length < 11) { const a = r() * 6.28, d = 34 + r() * 45, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!world.colliders.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 1)) FINDS.herbs.push([x, z]); } }
const WILD = [['schlucker', 50, 45], ['schlucker', 54, 42], ['fluesterer', -60, 50], ['schlucker', -56, 54], ['hohlklang', 70, -95], ['schlucker', -50, -100], ['fluesterer', -45, -104], ['hohlklang', -90, 40], ['schlucker', 85, 60], ['schlucker', 60, -20], ['schlucker', -62, -22]];
const GUARDS = {
  hain: [['schlucker', 6, 4], ['schlucker', -6, 5], ['fluesterer', 0, -8]],
  salz: [['schlucker', 6, 3], ['fluesterer', -5, 6], ['fluesterer', 5, -6], ['schlucker', -6, -3]],
  grat: [['hohlklang', 5, 5], ['fluesterer', -6, -4], ['schlucker', 6, -5], ['schlucker', -6, 5]],
};

function spawn(type, x, z, site) { const e = makeEnemy(type, x, z, site); scene.add(e.g); enemies.push(e); return e; }
function populate() {
  for (const e of enemies) scene.remove(e.g);
  for (const o of [...shots, ...rings, ...bits, ...finds]) scene.remove(o.m);
  enemies = []; shots = []; rings = []; bits = []; finds = []; boss = null;
  WILD.forEach(([t, x, z]) => spawn(t, x, z, 'wild'));
  for (const [k, l] of Object.entries(GUARDS)) if (!s.stones[k]) l.forEach(([t, x, z]) => spawn(t, SITES[k].x + x, SITES[k].z + z, k));
  for (const k of S.STONES) world.setFreed(k, s.stones[k]);
  world.setFreed('turm', ['choice', 'end_ring', 'end_melt'].includes(s.quest));
  world.bell.visible = s.quest !== 'end_melt';
  for (const [kind, list] of Object.entries(FINDS)) list.forEach(([x, z], id) => {
    if (s[kind].taken.includes(id) || s[kind].done) return;
    const c = kind === 'herbs' ? 0xb8ff6a : 0xff8ac8;
    const m = new THREE.Mesh(kind === 'herbs' ? new THREE.ConeGeometry(0.16, 1.1, 5) : new THREE.OctahedronGeometry(0.45), std(c, { emissive: c, emissiveIntensity: 1.1 }));
    m.position.set(x, heightAt(x, z) + (kind === 'herbs' ? 0.5 : 1.3), z); m.visible = s[kind].active; scene.add(m);
    finds.push({ kind, id, x, z, m, y: m.position.y });
  });
}

// --- Effekte -----------------------------------------------------------
const bitGeo = new THREE.OctahedronGeometry(0.12);
function burst(pos, color, n = 12, power = 5) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(bitGeo, new THREE.MeshBasicMaterial({ color, transparent: true })); m.position.copy(pos); scene.add(m);
    bits.push({ m, t: 0.8, v: new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(power * 2) });
  }
}
function ringFx(x, z, max, speed, color, dmg = 0) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 56).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true }));
  m.position.set(x, heightAt(x, z) + 0.45, z); scene.add(m); rings.push({ m, r: 0.5, max, speed, dmg });
}
function shoot(e, angle) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshBasicMaterial({ color: e.d.color }));
  m.position.set(e.g.position.x, e.g.position.y + 1.3, e.g.position.z); scene.add(m);
  shots.push({ m, t: 3, dmg: e.d.dmg, vx: Math.sin(angle) * 11, vz: Math.cos(angle) * 11 });
  sound.tone(620, 0.25, 0.08, 'triangle', 0.5);
}

// --- Regeln im Kampf ---------------------------------------------------
function gainXp(n) {
  if (S.addXp(s, n)) { p.hp = S.maxHp(s); p.klang = S.maxKlang(s); ui.toast(`Stufe ${s.level}! Im Menü wartet ein Punkt.`); [0, 1, 2, 3].forEach(i => setTimeout(() => sound.tone(TONES[i], 0.6, 0.12), i * 90)); }
}
function hitEnemy(e, dmg, kx, kz) {
  if (e.hp <= 0) return;
  e.hp -= dmg; e.flash = 0.15; if (e.state === 'idle') e.state = 'chase';
  const k = e.d.boss ? 0.15 : 1 / e.d.size; e.kx = kx * k; e.kz = kz * k;
  const at = e.g.position.clone(); at.y += e.d.size; burst(at, 0xffd38a, 5, 3); sound.bell(e.d.boss ? 196 : 330, 0.12);
  if (e.hp > 0) return;
  burst(at, e.d.color, 22, 6); sound.bell(523, 0.2); scene.remove(e.g); enemies = enemies.filter(o => o !== e);
  gainXp(e.d.xp); p.klang = Math.min(S.maxKlang(s), p.klang + 12);
  if (!e.d.boss && Math.random() < 0.18) { s.potions++; ui.toast('Trank gefunden'); }
  if (e.site === 'wild') respawns.push({ t: 75, e });
  if (S.STONES.includes(e.site) && !enemies.some(o => o.site === e.site)) ui.toast('Der Klangstein ist frei. Geh zu ihm.');
  if (e.d.boss) {
    boss = null; s.quest = 'choice'; world.free('turm');
    for (const o of enemies.filter(o => o.site === 'boss')) scene.remove(o.g);
    enemies = enemies.filter(o => o.site !== 'boss');
    ui.toast('Orvane sinkt auf die Knie: „Dann lies wenigstens die Namen.“', true); store();
  }
}
let respawns = [];
function hurt(dmg) {
  if (p.inv > 0 || mode !== 'play') return;
  p.hp -= dmg; p.inv = 0.5; ui.hurt(); sound.tone(150, 0.3, 0.25, 'sawtooth', 0.5);
  if (p.hp > 0) return;
  ui.toast('Alles wird still. Tilda zieht dich zurück ins Dorf.', true);
  p.pos.set(0, heightAt(0, 14), 14); p.hp = S.maxHp(s); p.klang = S.maxKlang(s); p.stamina = 100; p.vy = 0; p.inv = 2; p.dodge = 0;
  populate(); respawns = []; store();
}
function store() { s.hp = p.hp; s.x = p.pos.x; s.z = p.pos.z; S.save(s); }

// --- Modi --------------------------------------------------------------
function play() { mode = 'play'; input.playing = true; ui.close(); input.pressed.clear(); }
function pauseTo(m) { mode = m; input.playing = false; input.unlock(); }
function begin(state, intro) {
  sound.start(); s = state; respawns = [];
  p.pos.set(s.x, heightAt(s.x, s.z), s.z); p.hp = Math.min(s.hp, S.maxHp(s)); p.klang = S.maxKlang(s); p.face = Math.PI; cam.yaw = 0; cam.pitch = 0.28; populate();
  if (intro) ui.pages('', INTRO, 'Aufbrechen', () => { play(); input.lock(); }); else { play(); input.lock(); }
}
function openMenu() {
  pauseTo('menu');
  ui.menu(s, {
    low, resume: () => { play(); input.lock(); }, mute: () => sound.toggle(),
    spend: k => { const a = S.maxHp(s); if (S.spendPoint(s, k)) { p.hp += S.maxHp(s) - a; store(); openMenu(); } },
    quality: () => { low = !low; try { localStorage.setItem('klangwacht.low', low ? '1' : '0'); } catch { /* egal */ } resize(); openMenu(); },
  });
}
function talk(n) {
  pauseTo('talk'); sound.tone(300 + n.name.length * 9, 0.2, 0.1, 'triangle');
  const t = n.talk(s);
  ui.talk(n.name, t.text, t.options.map(([label, fn]) => [label, () => {
    const xp = fn?.(); if (xp) { gainXp(xp); sound.bell(440); }
    for (const f of finds) f.m.visible = s[f.kind].active && !s[f.kind].done;
    store(); play(); input.lock();
  }]));
}
function startPuzzle(key) {
  pauseTo('puzzle');
  const melody = S.makeMelody(3 + S.stonesDone(s)); let at = 0, busy = true, timers = [];
  const stop = () => { timers.forEach(clearTimeout); timers = []; };
  const listen = () => {
    stop(); busy = true; at = 0; view.say('Hör zu …');
    melody.forEach((n, i) => timers.push(setTimeout(() => { view.flash(n); sound.tone(TONES[n], 0.7, 0.25); }, 500 + i * 560)));
    timers.push(setTimeout(() => { busy = false; view.say(input.touch ? 'Jetzt du: Spiel die Melodie nach.' : 'Jetzt du: Spiel sie mit den Tasten 1 bis 4 nach.'); }, 500 + melody.length * 560));
  };
  const pad = i => {
    if (busy || mode !== 'puzzle') return;
    view.flash(i); sound.tone(TONES[i], 0.6, 0.25);
    if (melody[at] !== i) { busy = true; view.say('Fast. Der Stein wiederholt sie für dich.'); timers.push(setTimeout(listen, 1000)); return; }
    if (++at < melody.length) return;
    busy = true; puzzle = null; S.restoreStone(s, key); world.free(key);
    const c = SITES[key]; ringFx(c.x, c.z, 70, 24, c.color); [0, 1, 2, 3].forEach(k => setTimeout(() => sound.bell(TONES[k], 0.18), k * 160));
    play(); input.lock(); ui.toast(STONE_TEXT[key], true); gainXp(80); store();
  };
  const leave = () => { stop(); puzzle = null; play(); input.lock(); };
  const view = ui.puzzle(SITES[key].name, pad, listen, leave);
  puzzle = { pad, leave, melody }; listen();
}
function finale() {
  pauseTo('choice');
  const end = k => {
    s.quest = 'end_' + k; if (k === 'melt') world.bell.visible = false;
    sound.bell(k === 'ring' ? 98 : 147, 0.4); ringFx(BELL.x, BELL.z, 120, 30, 0xffc46b); store();
    ui.pages(ENDINGS[k][0], ENDINGS[k].slice(1), 'Weiter durch Varnholm ziehen', () => { play(); input.lock(); });
  };
  ui.talk(CHOICE.who, CHOICE.text, [['Die Glocke schlagen', () => end('ring')], ['Die Glocke zerspringen lassen', () => end('melt')]]);
}

// Naechstes Ziel zum Ansprechen, Sammeln oder Bedienen.
function nearby() {
  const d = (x, z) => Math.hypot(p.pos.x - x, p.pos.z - z);
  for (const n of npcs) if (d(n.x, n.z) < 2.8) return { label: `Mit ${n.name.split(/[ ,]/)[0]} sprechen`, run: () => talk(n) };
  for (const f of finds) if (f.m.visible && d(f.x, f.z) < 2.4) return {
    label: f.kind === 'herbs' ? 'Glimmhalm pflücken' : 'Liedscherbe aufheben',
    run: () => { if (S.collect(s, f.kind, f.id)) { scene.remove(f.m); finds = finds.filter(o => o !== f); burst(f.m.position, f.kind === 'herbs' ? 0xb8ff6a : 0xff8ac8); sound.bell(587); gainXp(6); store(); } },
  };
  for (const k of S.STONES) if (!s.stones[k] && d(SITES[k].x, SITES[k].z) < 4) {
    if (s.quest === 'start') return { label: 'Der Stein schweigt. Frag zuerst Tilda.', run() {} };
    if (enemies.some(e => e.site === k)) return { label: 'Vertreibe zuerst die Wächter', run() {} };
    return { label: 'Dem Klangstein zuhören', run: () => startPuzzle(k) };
  }
  if (d(BELL.x, BELL.z) < 5 && s.quest === 'choice') return { label: 'Die Glocke berühren', run: finale };
  return null;
}

// --- Spielschritt ------------------------------------------------------
function collide(o, r) {
  for (const c of world.colliders) {
    const dx = o.x - c.x, dz = o.z - c.z, m = c.r + r, d2 = dx * dx + dz * dz;
    if (d2 < m * m && d2 > 1e-6) { const d = Math.sqrt(d2); o.x = c.x + dx / d * m; o.z = c.z + dz / d * m; }
  }
  const l = Math.hypot(o.x, o.z); if (l > LIMIT) { o.x *= LIMIT / l; o.z *= LIMIT / l; }
}
function updatePlayer(dt) {
  for (const k in p.cd) p.cd[k] = Math.max(0, p.cd[k] - dt);
  p.inv -= dt; p.atk = Math.max(0, p.atk - dt);
  const mv = input.move(), len = Math.hypot(mv.x, mv.y), sin = Math.sin(cam.yaw), cos = Math.cos(cam.yaw);
  let vx = mv.x * cos - mv.y * sin, vz = -mv.x * sin - mv.y * cos;
  const run = mv.sprint && len > 0.3 && p.stamina > 1, wet = p.pos.y < -0.2 ? 0.7 : 1;
  if (input.hit('dodge') && p.dodge <= 0 && p.stamina >= 20) {
    p.dodge = 0.28; p.inv = Math.max(p.inv, 0.35); p.stamina -= 20;
    p.dx = len > 0.1 ? vx / len : Math.sin(p.face); p.dz = len > 0.1 ? vz / len : Math.cos(p.face); sound.hiss(0.2, 700);
  }
  if (p.dodge > 0) { p.dodge -= dt; vx = p.dx * 17; vz = p.dz * 17; }
  else { const sp = (run ? 9.5 : 6) * wet * (p.atk > 0 ? 0.55 : 1); vx *= sp; vz *= sp; if (len > 0.1 && p.atk <= 0) turn(p, Math.atan2(vx, vz), dt * 12); }
  p.stamina = Math.min(100, Math.max(0, p.stamina + (run ? -14 : 20) * dt));
  p.klang = Math.min(S.maxKlang(s), p.klang + 3.5 * dt);
  p.pos.x += vx * dt; p.pos.z += vz * dt; collide(p.pos, 0.4);
  if (input.hit('jump') && p.ground) { p.vy = 8.5; p.ground = false; sound.tone(260, 0.15, 0.06, 'sine', 1.5); }
  const h = heightAt(p.pos.x, p.pos.z);
  p.vy -= 23 * dt; p.pos.y += p.vy * dt;
  if (p.pos.y <= h || (p.ground && p.pos.y - h < 0.6)) { p.pos.y = h; p.vy = 0; p.ground = true; } else p.ground = false;

  if (input.hit('attack') && p.cd.atk <= 0) {
    p.cd.atk = 0.42; p.atk = 0.32; sound.hiss(0.14, 1500);
    // Zielhilfe: zum naechsten Gegner in Reichweite drehen, sonst in Blickrichtung der Kamera.
    let best = null, bd = 4.2;
    for (const e of enemies) { const d = e.g.position.distanceTo(p.pos) - e.d.size * 0.4; if (d < bd) { bd = d; best = e; } }
    p.face = best ? Math.atan2(best.g.position.x - p.pos.x, best.g.position.z - p.pos.z) : cam.yaw + Math.PI;
    for (const e of [...enemies]) {
      const dx = e.g.position.x - p.pos.x, dz = e.g.position.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < 2.8 + e.d.size * 0.4 && Math.cos(Math.atan2(dx, dz) - p.face) > 0.2) hitEnemy(e, S.strikeDamage(s), dx / d * 6, dz / d * 6);
    }
  }
  if (input.hit('wave') && p.klang >= 25 && p.cd.wave <= 0) {
    p.klang -= 25; p.cd.wave = 0.9; ringFx(p.pos.x, p.pos.z, 8, 22, 0x7cc8ff); sound.tone(110, 0.7, 0.4, 'sine', 0.6); sound.bell(220, 0.15);
    for (const e of [...enemies]) { const dx = e.g.position.x - p.pos.x, dz = e.g.position.z - p.pos.z, d = Math.hypot(dx, dz) || 1; if (d < 8) hitEnemy(e, S.waveDamage(s), dx / d * 17, dz / d * 17); }
    shots = shots.filter(o => o.m.position.distanceTo(p.pos) > 8 || (scene.remove(o.m), false));
  }
  if (input.hit('heal') && p.klang >= 35 && p.cd.heal <= 0) { p.klang -= 35; p.cd.heal = 2; heal(35 + s.res * 5); }
  if (input.hit('potion') && s.potions > 0 && p.hp < S.maxHp(s)) { s.potions--; heal(55); }

  hero.g.position.copy(p.pos); hero.g.rotation.y = p.face;
  const speed = Math.hypot(vx, vz); p.phase += speed * dt * 1.6;
  walkPose(hero, p.phase, p.ground ? Math.min(1, speed / 7) : 0.6);
  if (p.atk > 0) { const t = 1 - p.atk / 0.32; hero.arms[1].rotation.x = -2.7 + t * 2.6; hero.body.rotation.y = 0.5 - t; } else hero.body.rotation.y = 0;
  hero.body.rotation.x = p.dodge > 0 ? 0.6 : run ? 0.16 : 0;
}
function heal(n) { p.hp = Math.min(S.maxHp(s), p.hp + n); const at = p.pos.clone(); at.y += 1; burst(at, 0x5fe0b0, 14, 3); sound.tone(440, 0.8, 0.15); sound.tone(660, 0.9, 0.12); }
function turn(o, to, k) { const d = Math.atan2(Math.sin(to - o.face), Math.cos(to - o.face)); o.face += d * Math.min(1, k); }

function updateEnemies(dt) {
  if (s.quest === 'tower' && !boss && Math.hypot(p.pos.x - SITES.turm.x, p.pos.z - SITES.turm.z) < 20) {
    boss = spawn('orvane', 0, 146, 'boss'); boss.state = 'chase'; ui.toast('Orvane: „Du bringst ihnen den Lärm zurück. Weißt du, was er kostet?“', true);
  }
  for (const e of [...enemies]) {
    if (e.hp <= 0) continue;
    const g = e.g.position, dx = p.pos.x - g.x, dz = p.pos.z - g.z, d = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz);
    if (d > 90) continue;
    e.phase += dt * 3; e.flash -= dt; e.cool -= dt;
    let vx = 0, vz = 0;
    const away = Math.hypot(g.x - e.home.x, g.z - e.home.z);
    if (e.state === 'idle') { vx = Math.cos(e.phase * 0.2) * 0.5; vz = Math.sin(e.phase * 0.17) * 0.5; if (d < 17) { e.state = 'chase'; sound.tone(200, 0.4, 0.06, 'triangle', 0.6); } }
    else if (e.state === 'home') { const hx = e.home.x - g.x, hz = e.home.z - g.z, l = Math.hypot(hx, hz); if (l < 1.5) { e.state = 'idle'; e.hp = e.d.hp; } else { vx = hx / l * 5; vz = hz / l * 5; e.g.rotation.y = Math.atan2(vx, vz); } }
    else if (e.state === 'wind') {
      e.t -= dt; e.g.rotation.y = a;
      if (e.t <= 0) {
        e.state = 'chase'; e.cool = e.d.boss ? 0.9 : 1.3;
        if (e.d.ranged) shoot(e, a);
        else if (e.attack === 'ring') { ringFx(g.x, g.z, 24, 11, 0xff7f9a, 20); sound.tone(80, 0.9, 0.4, 'sine', 0.6); }
        else if (e.attack === 'fan') for (let i = -2; i <= 2; i++) shoot(e, a + i * 0.24);
        else { if (d < e.d.range + 0.6 && p.pos.y - g.y < 1.8) hurt(e.d.dmg); sound.hiss(0.2, 400); }
      }
    } else {
      e.g.rotation.y = a;
      if (away > 38 && !e.d.boss) e.state = 'home';
      if (e.d.boss) {
        e.special -= dt;
        if (e.hp < e.d.hp / 2 && !e.summoned) { e.summoned = true; spawn('schlucker', g.x + 4, g.z, 'boss').state = 'chase'; spawn('fluesterer', g.x - 4, g.z, 'boss').state = 'chase'; ui.toast('Orvane ruft die Stille zu sich.'); }
        if (d > 60) { for (const o of enemies.filter(o => o.site === 'boss')) scene.remove(o.g); enemies = enemies.filter(o => o.site !== 'boss'); boss = null; return; }
      }
      const special = e.d.boss && e.special <= 0;
      if (e.cool <= 0 && (d < e.d.range || special)) { e.state = 'wind'; e.t = e.d.wind; e.attack = special ? (Math.random() < 0.5 ? 'ring' : 'fan') : 'hit'; if (special) { e.special = e.hp < e.d.hp / 2 ? 3 : 4.5; e.t = 0.9; } }
      else { const want = e.d.ranged ? (d > 11 ? 1 : d < 6 ? -1 : 0) : d > e.d.range * 0.75 ? 1 : 0; vx = dx / d * e.d.speed * want; vz = dz / d * e.d.speed * want; }
      for (const o of enemies) if (o !== e) { const ox = g.x - o.g.position.x, oz = g.z - o.g.position.z, l = Math.hypot(ox, oz); if (l < 1.6 && l > 0.01) { vx += ox / l * 2; vz += oz / l * 2; } }
    }
    e.kx *= Math.exp(-6 * dt); e.kz *= Math.exp(-6 * dt);
    g.x += (vx + e.kx) * dt; g.z += (vz + e.kz) * dt; collide(g, 0.4 * e.d.size);
    g.y = Math.max(0, heightAt(g.x, g.z)) + (e.d.boss ? 0.15 : 0.2) + Math.sin(e.phase) * 0.12;
    const w = e.state === 'wind' ? 1 + (1 - e.t / e.d.wind) * 0.25 : 1;
    e.g.scale.set(e.d.size * w, e.d.size * (2 - w), e.d.size * w);
    e.glass.emissiveIntensity = e.flash > 0 ? 2 : e.state === 'wind' ? 1.3 : 0.25;
  }
  respawns = respawns.filter(r => { r.t -= dt; if (r.t > 0 || Math.hypot(r.e.home.x - p.pos.x, r.e.home.z - p.pos.z) < 40) return true; spawn(r.e.type, r.e.home.x, r.e.home.z, 'wild'); return false; });
}
function updateFx(dt) {
  shots = shots.filter(o => {
    o.t -= dt; const q = o.m.position; q.x += o.vx * dt; q.z += o.vz * dt; q.y = Math.max(0, heightAt(q.x, q.z)) + 1.2;
    const hit = Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < 0.7 && Math.abs(q.y - p.pos.y - 1) < 1.1 && p.dodge <= 0;
    if (hit) hurt(o.dmg);
    if (hit || o.t <= 0) { scene.remove(o.m); return false; } return true;
  });
  rings = rings.filter(o => {
    o.r += o.speed * dt; o.m.scale.set(o.r, 1 + o.r * 0.3, o.r); o.m.material.opacity = 1 - o.r / o.max;
    if (o.dmg && Math.abs(Math.hypot(o.m.position.x - p.pos.x, o.m.position.z - p.pos.z) - o.r) < 0.6 && p.pos.y - heightAt(p.pos.x, p.pos.z) < 0.6) { hurt(o.dmg); }
    if (o.r >= o.max) { scene.remove(o.m); o.m.geometry.dispose(); return false; } return true;
  });
  bits = bits.filter(o => { o.t -= dt; o.v.y -= 9 * dt; o.m.position.addScaledVector(o.v, dt); o.m.rotation.x += dt * 8; o.m.material.opacity = Math.max(0, o.t / 0.8); if (o.t <= 0) { scene.remove(o.m); return false; } return true; });
}
const look = new THREE.Vector3(0, 6, 14), tall = world.colliders.filter(c => c.tall);
function updateCamera(dt) {
  if (mode === 'title') {
    const a = 0.5 + Math.sin(elapsed * 0.05) * 0.25; camera.position.set(Math.sin(a) * 34, 15, Math.cos(a) * 34); camera.lookAt(-6, 5, -10); return;
  }
  if (mode === 'play') { cam.yaw -= input.look.x * 0.0025; cam.pitch = Math.min(1.2, Math.max(-0.25, cam.pitch + input.look.y * 0.0022)); }
  look.lerp(new THREE.Vector3(p.pos.x, p.pos.y + 1.7, p.pos.z), Math.min(1, dt * 14));
  if (look.distanceTo(p.pos) > 12) look.copy(p.pos);
  const c = Math.cos(cam.pitch);
  // Kamera heranholen, bevor sie in Haeusern oder Pfeilern steckt.
  let D = 1.2;
  while (D < 6.8 && !tall.some(o => Math.hypot(look.x + Math.sin(cam.yaw) * c * (D + 0.3) - o.x, look.z + Math.cos(cam.yaw) * c * (D + 0.3) - o.z) < o.r + 0.4)) D += 0.2;
  camera.position.set(look.x + Math.sin(cam.yaw) * c * D, look.y + Math.sin(cam.pitch) * D, look.z + Math.cos(cam.yaw) * c * D);
  camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.5);
  camera.lookAt(look);
}
function goals() {
  if (s.quest === 'start') return [NPCS[0]];
  if (s.quest === 'stones') return S.STONES.filter(k => !s.stones[k]).map(k => SITES[k]);
  if (s.quest === 'tower' || s.quest === 'choice') return [BELL];
  return [];
}
function step(dt) {
  elapsed += dt;
  if (input.hit('mute')) sound.toggle();
  if (mode === 'play') {
    updatePlayer(dt); updateEnemies(dt);
    s.time = (s.time + dt / 480) % 1;
    const n = nearby();
    if (n && input.hit('use')) n.run();
    else if (input.hit('menu')) openMenu();
    if ((saveT += dt) > 10) { saveT = 0; store(); }
    const site = Object.values(SITES).find(o => Math.hypot(p.pos.x - o.x, p.pos.z - o.z) < o.r), name = site?.name ?? 'Hochland';
    if (name !== place) { place = name; if (site) ui.toast(name); }
    ui.hud(s, p, { boss, place, prompt: mode === 'play' ? n?.label : null, goals: goals(), finds: finds.filter(f => f.m.visible), elapsed });
  } else if (mode === 'puzzle') {
    for (let i = 0; i < PADS.length; i++) if (input.hit('t' + i)) puzzle?.pad(i);
    if (input.hit('menu')) puzzle?.leave();
  } else if (mode === 'menu' && input.hit('menu') && !input.playing) { play(); input.lock(); }
  updateFx(dt);
  for (const n of npcs) { n.m.body.position.y = Math.sin(elapsed * 2 + n.x) * 0.025; if (n.m.g.position.distanceTo(p.pos) < 7) n.m.g.rotation.y = Math.atan2(p.pos.x - n.x, p.pos.z - n.z); }
  for (const f of finds) { f.m.rotation.y = elapsed; if (f.kind === 'shards') f.m.position.y = f.y + Math.sin(elapsed * 2 + f.x) * 0.2; }
  world.update(dt, s.time, p.pos, elapsed);
  sound.update(dt, mode === 'title' ? 0 : world.hushAt(p.pos.x, p.pos.z));
  updateCamera(dt); input.endFrame();
}
const draw = () => (low ? renderer.render(scene, camera) : composer.render());

hero.g.position.set(0, heightAt(0, 14), 14); hero.g.rotation.y = Math.PI; p.pos.copy(hero.g.position);
populate();
const saved = S.load();
ui.title(!!saved, () => begin(S.newGame(), true), () => begin(saved, false));
let last = performance.now(), manual = false;
renderer.setAnimationLoop(now => { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (manual) return; step(dt); draw(); });
addEventListener('pagehide', () => { if (mode === 'play') store(); });

// Nur im Entwicklungsmodus: Zugriff fuer den automatischen Durchlauf.
if (import.meta.env.DEV) window.__game = { get s() { return s; }, get mode() { return mode; }, get enemies() { return enemies; }, get puzzle() { return puzzle; }, get boss() { return boss; }, get finds() { return finds; }, p, cam, input, hitEnemy, step, draw, manual(v) { manual = v; } };
