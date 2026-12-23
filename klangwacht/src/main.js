import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import * as S from './state.js';
import { createWorld, prepare, heightAt, rng, SITES, BELL, CRYPT, LIMIT, indoor, isWall, cells, makeChest, DUNGEON } from './world.js';
import { Actor, makeEnemy, flash } from './actors.js';
import { CLIPS } from './clips.js';
import { AT, STAND, POSE, write } from './rig.js';
import { loadFigures, loadHDR } from './models.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Luft, FARBE } from './post.js';
import { ITEMS, rollLoot } from './items.js';
import { mat } from './textures.js';
import { INTRO, STONE_TEXT, CHOICE, ENDINGS, NPCS } from './story.js';
import { UI, PADS } from './ui.js';
import { Input } from './input.js';
import { Sound, TONES } from './audio.js';

const canvas = document.getElementById('view');
const input = new Input(canvas), sound = new Sound();
const pref = k => { try { return localStorage.getItem(k); } catch { return null; } };
let low = (pref('klangwacht.low') ?? (input.touch ? '1' : '0')) === '1';

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1200); scene.add(camera);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) }));
const luft = new Luft(camera), farbe = new ShaderPass(FARBE); composer.addPass(new RenderPass(scene, camera)); composer.addPass(luft);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.6, 1.0));
composer.addPass(new OutputPass()); composer.addPass(farbe);
let scale = 1; // passt sich der Bildrate an
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, low ? 1.4 : 1.75) * scale;
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  composer.setPixelRatio(pr); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

await prepare(low); const [hT, hA, hN] = await Promise.all(['tag', 'abend', 'nacht'].map(loadHDR));
const world = createWorld(scene, low); world.setEnv(renderer, { tag: hT, abend: hA, nacht: hN });
const ui = new UI(input, input.touch);
let s = S.newGame(), mode = 'title', elapsed = 0, saveT = 0, place = '', tabNow = 'bag', stepT = 0;
let enemies = [], shots = [], rings = [], bits = [], finds = [], arrows = [], corpses = [], chests = [], boss = null, puzzle = null, target = null, targetT = 0;

// --- Figuren -----------------------------------------------------------
await loadFigures(['held', 'raeuber', 'hohl', 'raunen', 'orvane', 'tilda', 'ilka', 'jonne', 'hauke', 'bruno'], low);
document.getElementById('laden')?.remove();
// Eigene Grundhaltungen aus den Bewegungsdaten
const poseOf = (n, t = 0) => CLIPS[n].data.slice(Math.round(t * 60) * POSE, Math.round(t * 60) * POSE + POSE);
const GUARD = poseOf('block'), AIM = poseOf('zielen', 0.4), READY = write(new Float32Array(POSE), STAND);
Object.entries({ R: [-0.27, -0.36, 0.26], r: [0.05, 0.25, 0.95], h: [0, -0.06, 0], H: [0.05, -0.28, 0], n: [-0.06, 0.22, 0], L: [0.27, -0.34, 0.24], l: [0, 0.6, 0.7] }).forEach(([k, v]) => v.forEach((x, i) => { READY[AT[k] + i] = x; }));
const hero = new Actor('held'); scene.add(hero.g);
let heroKey = '';
function dress() {
  const key = s.armor + s.weapon; if (key === heroKey) return; heroKey = key; hero.arm(s.weapon);
}
const p = { pos: new THREE.Vector3(0, 0, 14), vy: 0, ground: true, face: Math.PI, hp: 100, klang: 100, stamina: 100, dodge: 0, inv: 0, combo: 0, buf: null, bufT: 0, lock: null, vx: 0, vz: 0, dead: 0, rest: 0, regen: 0 };
const cam = { yaw: 0, pitch: 0.12, dist: 3.9, fov: 0 };
const npcs = NPCS.map(n => {
  const m = new Actor(n.id, n.id === 'hauke' ? 'hammer' : null, n.scale ?? 1); m.g.position.set(n.x, heightAt(n.x, n.z), n.z);
  m.g.rotation.y = n.face = n.id === 'hauke' ? Math.atan2(13.5 - n.x, 9.3 - n.z) : Math.atan2(-n.x, 12 - n.z); scene.add(m.g); if (n.id === 'hauke') m.idle = 'schmieden';
  world.colliders.push({ x: n.x, z: n.z, r: 0.5 });
  return { ...n, m };
});

const FINDS = { herbs: [], shards: [[176, -48], [-178, -70], [32, 118]] };
{ const r = rng(31); while (FINDS.herbs.length < 11) { const a = r() * 6.28, d = 34 + r() * 45, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!world.colliders.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 1)) FINDS.herbs.push([x, z]); } }
const WILD = [['wolf', 50, 45], ['wolf', 54, 42], ['raunen', -60, 50], ['raeuber', -56, 54], ['hohl', 70, -95], ['wolf', -50, -100], ['wolf', -45, -104], ['raeuber', -90, 40], ['raeuber', -94, 43], ['wolf', 85, 60], ['raeuber', 60, -20], ['wolf', -62, -22]];
const GUARDS = {
  hain: [['wolf', 6, 5], ['raeuber', -6, 6], ['raunen', 0, -9]],
  salz: [['hohl', 6, 4], ['raunen', -6, 6], ['raeuber', 6, -6]],
  grat: [['hohl', 5, 6], ['raunen', -6, -5], ['hohl', -6, 6], ['wolf', 7, -5]],
};
const CHESTS = [{ x: 20, z: -8 }, { x: -96, z: 43 }, { x: 74, z: -97 }, { x: 118, z: -46 }, { x: 14, z: -159 }, { x: 9, z: 160 }, ...cells('C')];
const VAULT = cells('B')[0], HAMMER = cells('H')[0], INSIDE = cells('E')[0];

function spawn(type, x, z, site) { const e = makeEnemy(type, x, z, site, low); scene.add(e.g); enemies.push(e); return e; }
function populate() {
  for (const e of enemies) scene.remove(e.g);
  for (const o of [...shots, ...rings, ...bits, ...finds, ...arrows]) scene.remove(o.m);
  for (const o of corpses) scene.remove(o.e.g);
  for (const o of chests) scene.remove(o.g);
  enemies = []; shots = []; rings = []; bits = []; finds = []; arrows = []; corpses = []; chests = []; boss = null; target = null; p.lock = null;
  WILD.forEach(([t, x, z]) => spawn(t, x, z, 'wild'));
  for (const [k, l] of Object.entries(GUARDS)) if (!s.stones[k]) l.forEach(([t, x, z]) => spawn(t, SITES[k].x + x, SITES[k].z + z, k));
  cells('g').forEach(c => spawn('hohl', c.x, c.z, 'krypta')); cells('r').forEach(c => spawn('raunen', c.x, c.z, 'krypta'));
  [...CHESTS, VAULT].forEach((c, id) => { const m = makeChest(); m.g.position.set(c.x, heightAt(c.x, c.z), c.z); m.g.rotation.y = indoor(c.x) ? 0 : id * 1.3; scene.add(m.g); const open = s.opened.includes(id); if (open) m.lid.rotation.x = -1.5; chests.push({ ...c, ...m, id, open }); });
  for (const k of S.STONES) world.setFreed(k, s.stones[k]);
  world.setFreed('turm', ['choice', 'end_ring', 'end_melt'].includes(s.quest));
  world.bell.visible = s.quest !== 'end_melt';
  for (const [kind, list] of Object.entries(FINDS)) list.forEach(([x, z], id) => {
    if (s[kind].taken.includes(id) || s[kind].done) return;
    const c = kind === 'herbs' ? 0xb8ff6a : 0xff8ac8;
    const m = new THREE.Mesh(kind === 'herbs' ? new THREE.ConeGeometry(0.16, 1.1, 5) : new THREE.OctahedronGeometry(0.45), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9 }));
    m.position.set(x, heightAt(x, z) + (kind === 'herbs' ? 0.5 : 1.3), z); m.visible = s[kind].active; scene.add(m);
    finds.push({ kind, id, x, z, m, y: m.position.y });
  });
}

// --- Effekte -----------------------------------------------------------
const bitGeo = new THREE.OctahedronGeometry(0.035);
function burst(pos, color, n = 12, power = 5) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(bitGeo, new THREE.MeshBasicMaterial({ color, transparent: true })); m.scale.setScalar(0.35 + Math.random() * 0.5); m.position.copy(pos); scene.add(m);
    bits.push({ m, t: 0.8, v: new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(power * 2) });
  }
}
function ringFx(x, z, max, speed, color, dmg = 0) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 56).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true }));
  m.position.set(x, heightAt(x, z) + 0.45, z); scene.add(m); rings.push({ m, r: 0.5, max, speed, dmg });
}
function shoot(e, angle) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshBasicMaterial({ color: 0x8fd8e8 }));
  m.position.set(e.g.position.x, e.g.position.y + 1.3, e.g.position.z); scene.add(m);
  shots.push({ m, t: 3, dmg: e.d.dmg, vx: Math.sin(angle) * 11, vz: Math.cos(angle) * 11 });
  sound.tone(620, 0.25, 0.08, 'triangle', 0.5);
}

// --- Regeln im Kampf ---------------------------------------------------
function gainXp(n) {
  if (S.addXp(s, n)) { p.hp = S.maxHp(s); p.klang = S.maxKlang(s); ui.toast(`Stufe ${s.level}! Im Menü wartet ein Punkt.`); [0, 1, 2, 3].forEach(i => setTimeout(() => sound.tone(TONES[i], 0.6, 0.12), i * 90)); }
}
function hitEnemy(e, dmg, kx, kz, force = 1) {
  if (e.hp <= 0) return;
  e.hp -= dmg; e.flash = 0.09; if (e.state === 'idle' || e.state === 'home') e.state = 'chase'; target = e; targetT = 5; e.poise -= 9 * force;
  const k = e.d.boss ? 0.12 : e.type === 'hohl' ? 0.4 : 0.8; e.kx = kx * k; e.kz = kz * k;
  const at = e.g.position.clone(); at.y += e.d.h * 0.62; const living = e.type === 'wolf' || e.type === 'raeuber'; burst(at, living ? 0x5a0f0a : 0xffd38a, living ? 14 : 18, 2.2 + force * 0.6); if (living) { sound.hiss(0.14, 280, 0.45); sound.tone(110, 0.14, 0.24, 'triangle', 0.6); } else { sound.bell(300 + Math.random() * 60, 0.14); sound.hiss(0.08, 1800, 0.2); }
  if (e.hp > 0) { if (e.poise <= 0 && e.state !== 'taumel') { const big = !e.m.wolf && (force > 1.6 || e.d.boss); e.poise = e.d.poise; e.m.play(big ? 'taumel' : 'treffer', { blend: 0.05 }); e.state = 'taumel'; e.cool = 0.5; } return; }
  enemies = enemies.filter(o => o !== e); flash(e, false); if (p.lock === e) p.lock = nextLock(e); target = null;
  e.m.play('tod', { blend: 0.08 }); corpses.push({ e, t: 0, loot: rollLoot(e.type) });
  gainXp(e.d.xp); p.klang = Math.min(S.maxKlang(s), p.klang + 12);
  if (e.site === 'wild') respawns.push({ t: 75, e });
  if (S.STONES.includes(e.site) && !enemies.some(o => o.site === e.site)) ui.toast('Der Klangstein ist frei. Geh zu ihm.');
  if (e.d.boss) {
    boss = null; s.quest = 'choice'; world.free('turm');
    for (const o of enemies.filter(o => o.site === 'boss')) scene.remove(o.g);
    enemies = enemies.filter(o => o.site !== 'boss'); p.lock = null;
    ui.toast('Orvane sinkt auf die Knie: „Dann lies wenigstens die Namen.“', true); store();
  }
}
let respawns = [];
function practise(skill, n) { if (S.train(s, skill, n)) { ui.toast(`${{ klinge: 'Klingen', bogen: 'Bogen', klang: 'Klangmagie', schutz: 'Rüstung und Block' }[skill]} verbessert auf ${s.skills[skill][0]}`); gainXp(12); } }
function hurt(dmg, from, force = 1) {
  if (p.inv > 0 || p.dead || mode !== 'play') return false;
  const facing = from ? Math.cos(Math.atan2(from.x - p.pos.x, from.z - p.pos.z) - p.face) > 0.2 : false, block = p.block && facing && p.stamina > 5;
  p.hp -= S.damageTaken(s, dmg, block); p.inv = 0.45; practise('schutz', block ? 5 : 2); p.regen = 0.8; p.buf = null;
  const push = (k) => { if (!from) return; const dx = p.pos.x - from.x, dz = p.pos.z - from.z, l = Math.hypot(dx, dz) || 1; p.vx = dx / l * k; p.vz = dz / l * k; };
  if (block) { p.stamina = Math.max(0, p.stamina - 12 - dmg * 0.6); const broken = p.stamina <= 0; hero.play(broken ? 'taumel' : 'blockhit', { blend: 0.04 }); push(2); sound.bell(620, 0.16); sound.hiss(0.08, 2600, 0.2); shake = 0.1; stopT = 0.06; const at = p.pos.clone(); at.y += 1.25; at.x += Math.sin(p.face) * 0.5; at.z += Math.cos(p.face) * 0.5; burst(at, 0xffc878, 10, 2.5); }
  else { hero.play(force > 1.4 ? 'taumel' : 'treffer', { blend: 0.05 }); if (from) p.face = Math.atan2(from.x - p.pos.x, from.z - p.pos.z); push(3 * force); ui.hurt(); sound.tone(120, 0.25, 0.3, 'triangle', 0.5); sound.hiss(0.12, 300, 0.4); shake = 0.2; stopT = 0.07; }
  if (p.hp > 0) return true;
  p.hp = 0; p.dead = 2.6; p.lock = null; hero.play('tod', { blend: 0.1 }); sound.tone(70, 1.6, 0.35, 'sine', 0.5); return true;
}
function revive() {
  ui.fade(); ui.toast('Alles wird still. Tilda zieht dich zurück ins Dorf.', true);
  hero.stop(0.01); warp(0, 14); p.hp = S.maxHp(s); p.klang = S.maxKlang(s); p.stamina = 100; p.inv = 2; p.dead = 0; p.face = Math.PI; cam.yaw = 0;
  populate(); respawns = []; store();
}
let stopT = 0;
let shake = 0;
function warp(x, z) { p.pos.set(x, heightAt(x, z), z); p.vy = 0; p.vx = p.vz = 0; p.lock = null; place = ''; hero.rig.fresh = true; camera.userData.jump = true; }
function lootText(l) { return [l.gold ? `${l.gold} Gold` : '', ...l.items.map(([id, n]) => ITEMS[id].name + (n > 1 ? ` ×${n}` : ''))].filter(Boolean).join(', ') || 'Nichts Brauchbares'; }
function takeLoot(l) { s.gold += l.gold; l.items.forEach(([id, n]) => S.give(s, id, n)); ui.toast(lootText(l)); sound.bell(700, 0.08); store(); }
function store() { s.hp = p.hp; s.x = p.pos.x; s.z = p.pos.z; S.save(s); }

// --- Modi --------------------------------------------------------------
function play() { mode = 'play'; input.playing = true; ui.close(); input.endFrame(); }
function pauseTo(m) { mode = m; input.playing = false; input.unlock(); }
function begin(state, intro) {
  sound.start(); s = state; respawns = [];
  p.pos.set(s.x, heightAt(s.x, s.z), s.z); p.hp = Math.min(s.hp, S.maxHp(s)); p.klang = S.maxKlang(s); p.face = Math.PI; cam.yaw = 0; cam.pitch = 0.12; p.dead = 0; p.lock = null; hero.stop(0.01); hero.rig.fresh = true; camera.userData.jump = true; dress(); populate();
  if (intro) ui.pages('', INTRO, 'Aufbrechen', () => { play(); input.lock(); }); else { play(); input.lock(); }
}
function openBook(tab) {
  tabNow = tab; pauseTo('book');
  const again = () => { dress(); store(); openBook(tabNow); }, setPref = (k, v) => { try { localStorage.setItem(k, v); } catch { /* egal */ } };
  ui.book(tab, s, p.pos, {
    low, goals: goals(), canTravel: !indoor(p.pos.x) && !enemies.some(e => e.state !== 'idle' && e.g.position.distanceTo(p.pos) < 40),
    tab: openBook, resume: () => { play(); input.lock(); }, mute: () => sound.toggle(),
    equip: id => { S.equip(s, id); sound.hiss(0.15, 900); again(); }, use: id => { if (p.hp < S.maxHp(s) && S.take(s, id)) heal(ITEMS[id].heal); again(); },
    spend: k => { const a = S.maxHp(s); if (S.spendPoint(s, k)) { p.hp += S.maxHp(s) - a; again(); } },
    travel: k => { const o = SITES[k], d = Math.hypot(o.x, o.z) || 1, off = k === 'dorf' ? 14 : k === 'turm' ? 26 : 17; if (k === 'dorf') warp(0, 14); else warp(o.x - o.x / d * off, o.z - o.z / d * off); s.time = (s.time + 0.08) % 1; ui.fade(); play(); input.lock(); store(); },
    quality: () => { setPref('klangwacht.low', low ? '0' : '1'); store(); location.reload(); },
  });
}
function openShop() {
  pauseTo('shop'); ui.shop(s, { buy: id => { if (S.buy(s, id)) sound.bell(700, 0.08); store(); openShop(); }, sell: id => { if (S.sell(s, id)) sound.bell(600, 0.08); store(); openShop(); }, close: () => { play(); input.lock(); } });
}
let talker = null;
const endTalk = () => { if (talker) talker.m.idle = talker.id === 'hauke' ? 'schmieden' : null; talker = null; };
function talk(n) {
  pauseTo('talk'); talker = n; n.m.idle = 'reden'; hero.stop(); sound.tone(300 + n.name.length * 9, 0.2, 0.1, 'triangle');
  const t = n.talk(s);
  ui.talk(n.name, t.text, t.options.map(([label, fn]) => [label, () => {
    const xp = fn?.(); if (xp === 'shop') { endTalk(); openShop(); return; } if (xp) { gainXp(xp); sound.bell(440); }
    for (const f of finds) f.m.visible = s[f.kind].active && !s[f.kind].done;
    store(); play(); input.lock(); endTalk();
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
  if (indoor(p.pos.x)) {
    if (d(INSIDE.x, INSIDE.z) < 2.2) return { label: 'Krypta verlassen', run: () => { ui.fade(); warp(CRYPT.x, CRYPT.z + 4.5); cam.yaw = Math.PI; } };
    if (s.hammer.active && !s.hammer.found && d(HAMMER.x, HAMMER.z) < 2.6) return { label: 'Haukes Hammer nehmen', run: () => { s.hammer.found = true; hammer.visible = false; ui.toast('Haukes Hammer. Der Griff ist warm.'); sound.bell(300); store(); } };
  } else if (d(CRYPT.x, CRYPT.z + 2.5) < 2.6) return { label: 'Krypta der Namenlosen betreten', run: () => { ui.fade(); warp(INSIDE.x, INSIDE.z); cam.yaw = -Math.PI / 2; } };
  for (const c of chests) if (!c.open && d(c.x, c.z) < 2.2) return { label: 'Truhe öffnen', run: () => { hero.play('nehmen'); p.face = Math.atan2(c.x - p.pos.x, c.z - p.pos.z); c.open = true; s.opened.push(c.id); const l = rollLoot('truhe'); if (c.id === CHESTS.length) l.items.push(['nachhall', 1], ['platte', 1]); takeLoot(l); } };
  for (const c of corpses) if (c.loot && d(c.e.g.position.x, c.e.g.position.z) < 2.3) return { label: `${c.e.d.name} durchsuchen`, run: () => { hero.play('nehmen'); takeLoot(c.loot); c.loot = null; } };
  for (const f of finds) if (f.m.visible && d(f.x, f.z) < 2.4) return {
    label: f.kind === 'herbs' ? 'Glimmhalm pflücken' : 'Liedscherbe aufheben',
    run: () => { hero.play('nehmen'); if (S.collect(s, f.kind, f.id)) { scene.remove(f.m); finds = finds.filter(o => o !== f); burst(f.m.position, f.kind === 'herbs' ? 0xb8ff6a : 0xff8ac8); sound.bell(587); gainXp(6); store(); } },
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
  if (indoor(o.x)) {
    // Wuerfelwaende der Krypta: aus jeder Nachbarwand herausschieben.
    const cx = Math.round((o.x - DUNGEON.x) / 4), cz = Math.round((o.z - DUNGEON.z) / 4);
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) {
      const wx = DUNGEON.x + i * 4, wz = DUNGEON.z + j * 4; if (!isWall(wx, wz)) continue;
      const nx = Math.max(wx - 2, Math.min(wx + 2, o.x)), nz = Math.max(wz - 2, Math.min(wz + 2, o.z)), dx = o.x - nx, dz = o.z - nz, d = Math.hypot(dx, dz);
      if (d < r && d > 1e-6) { o.x = nx + dx / d * r; o.z = nz + dz / d * r; }
    }
    return;
  }
  const l = Math.hypot(o.x, o.z); if (l > LIMIT) { o.x *= LIMIT / l; o.z *= LIMIT / l; }
}
const sees = (a, b) => { if (!indoor(a.x)) return true; const n = Math.ceil(a.distanceTo(b)); for (let i = 1; i < n; i++) if (isWall(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false; return true; };
function fire() {
  if (!S.take(s, 'pfeil')) { ui.toast('Keine Pfeile mehr'); return; }
  const from = new THREE.Vector3(p.pos.x + Math.sin(p.face) * 0.6, p.pos.y + 1.55, p.pos.z + Math.cos(p.face) * 0.6), aim = p.lock ? p.lock.g.position.clone().setY(p.lock.g.position.y + p.lock.d.h * 0.62 + p.lock.g.position.distanceTo(p.pos) * 0.035) : camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(38).add(camera.position), dir = aim.sub(from).normalize();
  const m = new THREE.Group(), shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.8, 6).rotateX(Math.PI / 2), mat('bark', 0x8a6a45)), tip = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.07, 6).rotateX(Math.PI / 2), mat('metal', 0x9a9fa5)); tip.position.z = 0.43; m.add(shaft, tip); for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.14).rotateX(Math.PI / 2).translate(0.02, 0, -0.32).rotateZ(i * 2.09), mat('cloth', 0xc9c0ae, { side: THREE.DoubleSide })); m.add(f); }
  m.position.copy(from); scene.add(m); arrows.push({ m, v: dir.multiplyScalar(52), t: 4, dmg: S.weaponDamage(s) }); sound.tone(180, 0.2, 0.2, 'triangle', 2); sound.hiss(0.2, 2400, 0.15);
}
// Zielerfassung: das Ziel, das am ehesten in Blickrichtung steht
const lockable = e => e.hp > 0 && e.g.position.distanceTo(p.pos) < 22 && indoor(e.g.position.x) === indoor(p.pos.x) && sees(p.pos, e.g.position);
function nextLock(skip) {
  let best = null, bs = 1e9; for (const e of enemies) { if (e === skip || !lockable(e)) continue; const q = e.g.position, a = Math.atan2(q.x - p.pos.x, q.z - p.pos.z) - cam.yaw - Math.PI, off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (off > 1.5 && !skip) continue; const v = q.distanceTo(p.pos) + off * 9; if (v < bs) { bs = v; best = e; } } return best;
}
const near = r => { let best = null, bd = r; for (const e of enemies) { const d = e.g.position.distanceTo(p.pos); if (d < bd && Math.abs(e.g.position.y - p.pos.y) < 2.5) { bd = d; best = e; } } return best; };
const CHAIN = { hieb1: 'hieb2', hieb2: 'hieb3', sturm: 'hieb2', schwer: 'hieb2' };
const ACT = { attack: 7, heavy: 18, dodge: 16, jump: 6 };
const HANDSCHWER = { streitaxt: 0.86, kurzschwert: 1.18, gabelstab: 1.06 };
function updatePlayer(dt) {
  p.inv -= dt; p.regen -= dt; p.bufT -= dt;
  if (p.dead) { p.dead -= dt; hero.update(dt); placeHero(dt); if (p.dead <= 0) revive(); return; }
  const mv = input.move(), len = Math.min(1, Math.hypot(mv.x, mv.y)), sin = Math.sin(cam.yaw), cos = Math.cos(cam.yaw), bow = S.isBow(s);
  const ix = mv.x * cos - mv.y * sin, iz = -mv.x * sin - mv.y * cos, clip = hero.name, free = !hero.busy, act = hero.clip;
  if (p.lock && !lockable(p.lock) && (p.lock.hp <= 0 || p.lock.g.position.distanceTo(p.pos) > 26)) p.lock = null;
  if (input.hit('lock')) p.lock = p.lock ? null : nextLock();
  // Eingaben puffern: Wer kurz vor Ende einer Aktion drueckt, bekommt die naechste ohne Loch.
  for (const k of ['dodge', 'heavy', 'attack', 'wave', 'heal', 'potion', 'jump']) if (input.hit(k)) { p.buf = k; p.bufT = 0.42; }
  if (p.bufT <= 0) p.buf = null;
  p.block = input.block && !bow && (free || clip === 'blockhit') && p.ground;
  const attacking = act && act.hit && clip !== 'taumel', canChain = attacking && hero.t > act.kette, canRoll = free || (attacking && (hero.t < act.hit[0] * 0.45 || hero.t > act.hit[1] + 0.06)) || (clip === 'schuss' && hero.t > 0.4);
  const go = (name, o) => { hero.play(name, o); p.buf = null; p.hits = new Set(); };
  if (p.buf && p.ground) {
    const k = p.buf, cost = ACT[k] ?? 0, tired = p.stamina < Math.min(5, cost);
    if (tired) p.buf = null;
    else if (k === 'dodge' && canRoll) {
      p.stamina -= cost; p.regen = 0.5;
      if (len > 0.15) { p.face = Math.atan2(ix, iz); go('rolle', { blend: 0.06 }); p.inv = Math.max(p.inv, 0.46); } else { go('rueck', { blend: 0.05 }); p.inv = Math.max(p.inv, 0.26); }
      sound.hiss(0.22, 600, 0.3);
    } else if ((k === 'attack' || k === 'heavy') && (free || canChain)) {
      p.stamina -= bow ? 5 : cost; p.regen = 0.7;
      if (bow) { p.face = p.lock ? p.face : cam.yaw + Math.PI; go('schuss', { blend: 0.14 }); }
      else {
        const sprint = Math.hypot(p.vx, p.vz) > 6.2, name = k === 'heavy' ? 'schwer' : canChain ? CHAIN[clip] ?? 'hieb1' : sprint ? 'sturm' : 'hieb1', aim = p.lock ?? near(4.2);
        if (aim) p.want = Math.atan2(aim.g.position.x - p.pos.x, aim.g.position.z - p.pos.z); else p.want = len > 0.15 ? Math.atan2(ix, iz) : p.face;
        go(name, { blend: canChain ? 0.09 : 0.1, rate: HANDSCHWER[s.weapon] ?? 1 }); p.swung = false;
      }
    } else if (k === 'jump' && free) { p.stamina -= cost; p.vy = 7; p.ground = false; go('sprung', { blend: 0.08 }); sound.tone(260, 0.12, 0.04, 'sine', 1.4); }
    else if (k === 'wave' && free) { if (p.klang >= 25) { p.klang -= 25; go('stosston'); } else p.buf = null; }
    else if (k === 'heal' && free) { if (p.klang >= 35 && p.hp < S.maxHp(s)) { p.klang -= 35; go('heilen'); } else p.buf = null; }
    else if (k === 'potion' && free) { if (p.hp < S.maxHp(s) && s.inv.trank) go('trinken', { oben: true }); else p.buf = null; }
  }
  // Wirkung an festen Stellen der Bewegung
  const c = hero.clip, n = hero.name;
  if (c?.wirkt && !hero.fired && hero.t >= c.wirkt) {
    hero.fired = true;
    if (n === 'schuss') fire(); if (n === 'heilen') { heal(35 + s.res * 5); practise('klang', 3); } if (n === 'trinken' && S.take(s, 'trank')) heal(55);
    if (n === 'stosston') {
      ringFx(p.pos.x, p.pos.z, 8, 22, 0x7cc8ff); sound.tone(110, 0.7, 0.4, 'sine', 0.6); sound.bell(220, 0.15); shake = 0.12;
      for (const e of [...enemies]) { const dx = e.g.position.x - p.pos.x, dz = e.g.position.z - p.pos.z, d = Math.hypot(dx, dz) || 1; if (d < 8 && sees(p.pos, e.g.position)) { hitEnemy(e, S.waveDamage(s), dx / d * 12, dz / d * 12, 2); practise('klang', 3); } }
      shots = shots.filter(o => o.m.position.distanceTo(p.pos) > 8 || (scene.remove(o.m), false));
    }
  }
  const moving = !hero.busy || (n === 'trinken') || (hero.clip && hero.t > (c.frei ?? 9)), aiming = bow && (n === 'schuss' || input.block);
  const sprint = mv.sprint && len > 0.3 && !p.block && p.stamina > (p.sprinting ? 0 : 12) && !aiming && n !== 'trinken'; p.sprinting = sprint && moving;
  const wet = p.pos.y < -0.2 ? 0.7 : 1, top = (sprint ? 7.4 : p.block || aiming ? 2.1 : n === 'trinken' ? 1.7 : p.lock ? 4.1 : 4.9) * wet, tx = moving ? ix * top : 0, tz = moving ? iz * top : 0;
  const acc = Math.min(1, dt * (hero.busy ? 9 : p.ground ? (len > 0.1 ? 8 : 11) : 1.5)); p.vx += (tx - p.vx) * acc; p.vz += (tz - p.vz) * acc; // Masse: anlaufen, auslaufen
  if (moving && len > 0.12 && hero.clip && !hero.oben && n !== 'sprung' && p.ground) hero.stop(0.2);
  const old = p.face, strafe = p.lock && !sprint;
  if (attacking && hero.t < act.hit[0]) turn(p, p.lock ? Math.atan2(p.lock.g.position.x - p.pos.x, p.lock.g.position.z - p.pos.z) : p.want ?? p.face, dt * 12);
  else if (n !== 'rolle' && n !== 'rueck' && n !== 'taumel' && n !== 'treffer') { if (strafe) turn(p, Math.atan2(p.lock.g.position.x - p.pos.x, p.lock.g.position.z - p.pos.z), dt * 10); else if (aiming || (p.block && len < 0.1)) turn(p, cam.yaw + Math.PI, dt * 14); else if (len > 0.12 && moving) turn(p, Math.atan2(ix, iz), dt * (sprint ? 7 : 10)); }
  const spin = Math.atan2(Math.sin(p.face - old), Math.cos(p.face - old)) / Math.max(dt, 1e-3), fs = Math.sin(p.face), fc = Math.cos(p.face), lx = p.vx * fc - p.vz * fs, lz = p.vx * fs + p.vz * fc;
  let root = hero.update(dt, lx, lz, { stance: p.block ? GUARD : aiming ? AIM : p.lock && !sprint ? READY : undefined, arme: p.block || aiming ? 0 : p.lock && !sprint ? 0.15 : 1, turn: spin });
  if (n !== 'rolle' && root > 0) { const e = near(2.4); if (e) { const d = e.g.position.distanceTo(p.pos); root = Math.min(root, Math.max(0, d - 1.05)); } }
  p.pos.x += p.vx * dt + fs * root; p.pos.z += p.vz * dt + fc * root; collide(p.pos, 0.4); for (const e of enemies) { const dx = p.pos.x - e.g.position.x, dz = p.pos.z - e.g.position.z, d = Math.hypot(dx, dz); if (d < 0.75 && d > 1e-3 && n !== 'rolle') { p.pos.x += dx / d * (0.75 - d); p.pos.z += dz / d * (0.75 - d); } }
  p.dodge = n === 'rolle' && hero.t < 0.5 ? 1 : 0;
  p.stamina = Math.min(100, Math.max(0, p.stamina + (p.sprinting ? -10 : p.regen > 0 ? 0 : p.block ? 9 : 34) * dt)); p.klang = Math.min(S.maxKlang(s), p.klang + 3.5 * dt);
  // Klinge: trifft im Zeitfenster der Bewegung jeden Gegner einmal
  if (hero.clip?.hit && !hero.d) {
    const w = ITEMS[s.weapon], h = hero.clip; if (!p.swung && hero.t > h.hit[0] - 0.05) { p.swung = true; sound.hiss(h.kraft ? 0.3 : 0.2, h.kraft ? 700 : 1100, h.kraft ? 0.35 : 0.25); trail.on(); }
    if (hero.in(h.hit)) for (const e of [...enemies]) {
      if (p.hits.has(e)) continue; const dx = e.g.position.x - p.pos.x, dz = e.g.position.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
      if (d < w.reach && Math.abs(e.g.position.y - p.pos.y) < 2 && Math.cos(Math.atan2(dx, dz) - p.face) > (n === 'schwer' ? 0.1 : 0.45) && sees(p.pos, e.g.position)) { p.hits.add(e); const f = h.kraft ?? 1; hitEnemy(e, Math.round(S.weaponDamage(s) * f), dx / d * 4 * f, dz / d * 4 * f, f); practise('klinge', 4); shake = 0.06 * f; stopT = 0.045 + 0.03 * f; }
    }
  }
  if (input.hit('swap') && free) { const best = Object.keys(s.inv).filter(id => ITEMS[id].kind === (bow ? 'weapon' : 'bow')).sort((a, b) => ITEMS[b].dmg - ITEMS[a].dmg)[0]; if (best) { S.equip(s, best); ui.toast(ITEMS[best].name); sound.hiss(0.15, 900); } }

  const h = heightAt(p.pos.x, p.pos.z), was = p.ground; p.vy -= 23 * dt; p.pos.y += p.vy * dt;
  if (p.pos.y <= h || (p.ground && p.pos.y - h < 0.6)) { p.pos.y = h; if (!was) { if (hero.name === 'sprung') hero.play('landen', { blend: 0.06 }); sound.hiss(0.1, 260, 0.2); } p.vy = 0; p.ground = true; } else p.ground = false;
  dress(); placeHero(dt);
  const ph = Math.floor(hero.phase * 2 + 0.1), speed = Math.hypot(p.vx, p.vz); if (ph !== p.step && speed > 0.8 && p.ground && !hero.busy) { p.step = ph; sound.hiss(0.06, indoor(p.pos.x) ? 900 : 360, 0.05 + speed * 0.012); if (hero.weapon) sound.hiss(0.03, 3800, 0.012 * speed / 5); if (speed > 6 && !indoor(p.pos.x)) dust(p.pos.x, p.pos.z, 2); }
}
let sy = 0;
function placeHero(dt) {
  sy += (p.pos.y - sy) * (p.ground ? Math.min(1, dt * 18) : 1); if (Math.abs(sy - p.pos.y) > 1) sy = p.pos.y;
  hero.g.position.set(p.pos.x, sy, p.pos.z); hero.g.rotation.y = p.face; const foe = p.lock ?? near(9); if (foe) eye.copy(foe.g.position).setY(foe.g.position.y + foe.d.h * 0.85); hero.look(foe ? eye : null, foe && !hero.busy, dt); hero.pose(dt, p.ground && !indoor(p.pos.x) && hero.name !== 'tod'); trail.update(dt);
}
const eye = new THREE.Vector3();
// Schliere der Klinge: Band aus den letzten Lagen von Klingenfuss und Spitze
const trail = (() => {
  const N = 14, pos = new Float32Array(N * 6), a = new Float32Array(N * 2), g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 1)); for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'attribute float a; varying float v; void main(){ v = a; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float v; uniform float k; void main(){ gl_FragColor = vec4(vec3(.62,.72,.85) * v * v * k * .32, 1.); }' })); m.frustumCulled = false; scene.add(m);
  const L = [], v = new THREE.Vector3(), w = new THREE.Vector3(); let t = 0;
  return { on() { t = 0.3; L.length = 0; }, update(dt) { t -= dt; m.visible = t > 0 && !!hero.weapon && !S.isBow(s); if (!m.visible) return; hero.g.updateMatrixWorld(true); hero.weapon.localToWorld(v.set(0, 0.45, 0)); hero.weapon.localToWorld(w.set(0, 1, 0)); L.unshift([...v, ...w]); if (L.length > N) L.pop(); for (let i = 0; i < N; i++) { const q = L[Math.min(i, L.length - 1)]; pos.set(q, i * 6); a[i * 2] = 0; a[i * 2 + 1] = 1 - i / (N - 1); } g.attributes.position.needsUpdate = g.attributes.a.needsUpdate = true; m.material.uniforms.k.value = Math.min(1, t / 0.12); } };
})();
function dust(x, z, n = 3) { for (let i = 0; i < n; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0x9a8c74, transparent: true, opacity: 0.16, depthWrite: false })); m.position.set(x + (Math.random() - 0.5) * 0.4, heightAt(x, z) + 0.12, z + (Math.random() - 0.5) * 0.4); m.scale.setScalar(0.3); scene.add(m); bits.push({ m, t: 0.8, soft: 0.16, v: new THREE.Vector3(Math.random() - 0.5, 0.5, Math.random() - 0.5) }); } }
const puff = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#ffffff70'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
function heal(n) { p.hp = Math.min(S.maxHp(s), p.hp + n); const at = p.pos.clone(); at.y += 1; burst(at, 0x5fe0b0, 14, 3); sound.tone(440, 0.8, 0.15); sound.tone(660, 0.9, 0.12); }
function turn(o, to, k) { const d = Math.atan2(Math.sin(to - o.face), Math.cos(to - o.face)); o.face += d * Math.min(1, k); }

function updateEnemies(dt) {
  if (s.quest === 'tower' && !boss && Math.hypot(p.pos.x - SITES.turm.x, p.pos.z - SITES.turm.z) < 20) {
    boss = spawn('orvane', 0, 144, 'boss'); boss.home.z = 135; boss.state = 'chase'; ui.toast('Orvane: „Du bringst ihnen den Lärm zurück. Weißt du, was er kostet?“', true);
  }
  for (const e of [...enemies]) {
    if (e.hp <= 0) continue;
    const g = e.g.position, dx = p.pos.x - g.x, dz = p.pos.z - g.z, d = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz), D = e.d, m = e.m;
    e.g.visible = d < 90; if (d > 80) continue;
    if (e.flash > 0) { e.flash -= dt; flash(e, e.flash > 0); }
    if (indoor(g.x) !== indoor(p.pos.x)) { if (e.state !== 'idle') { e.state = 'idle'; g.x = e.home.x; g.z = e.home.z; } continue; } e.cool -= dt; e.poise = Math.min(D.poise, e.poise + dt * 4);
    let vx = 0, vz = 0, face = null, ts = 7;
    const away = Math.hypot(g.x - e.home.x, g.z - e.home.z), name = m.clip?.name;
    if (e.state === 'idle') { if (away > 1) { vx = (e.home.x - g.x) / away * 1.3; vz = (e.home.z - g.z) / away * 1.3; face = Math.atan2(vx, vz); } if (d < (indoor(g.x) ? 11 : 17) && !p.dead && sees(g, p.pos)) { e.state = 'chase'; e.cool = 0.6 + Math.random() * 0.8; sound.tone(e.type === 'wolf' ? 150 : 200, 0.4, 0.06, 'triangle', 0.6); } }
    else if (e.state === 'home') { const hx = e.home.x - g.x, hz = e.home.z - g.z, l = Math.hypot(hx, hz); if (l < 1.5) { e.state = 'idle'; e.hp = D.hp; } else { vx = hx / l * 3.6; vz = hz / l * 3.6; face = Math.atan2(vx, vz); } }
    else if (e.state === 'taumel') { if (!m.clip || m.t > (m.clip.frei ?? 0.4)) e.state = 'chase'; }
    else if (e.state === 'angriff') {
      const c = m.clip; if (!c || (m.t > c.frei && !m.queued)) { e.state = 'chase'; e.cool = D.cool * (0.7 + Math.random() * 0.7); }
      else {
        const lead = c.hit ? c.hit[0] : c.wirkt; if (m.t < lead - 0.12) { face = a; ts = D.boss ? 7 : 5; }
        if (c.wirkt && !m.fired && m.t >= c.wirkt) {
          m.fired = true;
          if (name === 'raunenwurf') { if (sees(g, p.pos)) shoot(e, a); } else if (name === 'orvruf') { for (let i = -2; i <= 2; i++) shoot(e, a + i * 0.24); }
          else if (name === 'orvschlag') { ringFx(g.x + Math.sin(e.g.rotation.y) * 1.8, g.z + Math.cos(e.g.rotation.y) * 1.8, 20, 11, 0xff9a6a, 20); sound.tone(70, 0.9, 0.45, 'sine', 0.6); shake = 0.25; dust(g.x + Math.sin(e.g.rotation.y) * 1.8, g.z + Math.cos(e.g.rotation.y) * 1.8, 8); }
        }
        if (c.hit && m.t >= c.hit[0] - 0.06 && !e.swung) { e.swung = true; sound.hiss(0.22, e.type === 'wolf' ? 500 : 750, 0.3); }
        if (c.hit && m.t >= c.hit[0] && m.t <= c.hit[1] && !e.struck && d < Math.min(D.range, 3) + 0.25 && Math.cos(a - e.g.rotation.y) > 0.45 && p.pos.y - g.y < 1.5 && sees(g, p.pos)) { if (p.inv > 0) { if (p.dodge) e.struck = true; } else { e.struck = true; hurt(D.dmg * (c.kraft ?? 1), g, D.boss || e.type === 'hohl' ? 1.5 : 1); } }
        const next = D.combo?.[name]; if (next && m.t > (c.kette ?? 9) && d < 3.6 && !e.ended) { if (Math.random() < 0.75) { m.play(next, { rate: D.rate?.[next] ?? 1, blend: 0.12 }); e.struck = e.swung = false; } else e.ended = true; }
      }
    } else {
      face = a; if ((away > 38 && !D.boss) || p.dead) e.state = p.dead ? 'home' : 'home';
      if (D.boss) {
        e.special -= dt;
        if (e.hp < D.hp / 2 && !e.summoned) { e.summoned = true; spawn('hohl', g.x + 4, g.z, 'boss').state = 'chase'; spawn('raunen', g.x - 4, g.z, 'boss').state = 'chase'; ui.toast('Orvane ruft die Stille zu sich.'); }
        if (d > 60) { for (const o of enemies.filter(o => o.site === 'boss')) scene.remove(o.g); enemies = enemies.filter(o => o.site !== 'boss'); boss = null; return; }
      }
      // Nur zwei Gegner greifen gleichzeitig an, die anderen umkreisen
      const special = D.boss && e.special <= 0, turnFree = D.boss || enemies.filter(o => o.state === 'angriff').length < 2;
      if (e.cool <= 0 && turnFree && (d < D.range || special) && sees(g, p.pos)) {
        let mv = D.moves[Math.floor(Math.random() * D.moves.length)]; if (special) { mv = Math.random() < 0.5 ? 'orvschlag' : 'orvruf'; e.special = e.hp < D.hp / 2 ? 5 : 7; }
        e.state = 'angriff'; e.struck = e.swung = e.ended = false; m.play(mv, { rate: D.rate?.[mv] ?? 1, blend: 0.18 });
      } else {
        const want = D.ranged ? (d > 11 ? 1 : d < 6 ? -0.8 : 0) : d > D.range * (e.cool > 0.3 ? 1.35 : 0.8) ? 1 : d < 1.5 ? -0.5 : 0, sp = D.speed * (d < 5 && want > 0 && e.type !== 'wolf' ? 0.6 : 1);
        if ((e.sideT -= dt) < 0) { e.sideT = 1.5 + Math.random() * 2; e.side = Math.random() < 0.5 ? -1 : 1; }
        const orbit = want === 0 || (e.cool > 0.3 && d < D.range * 1.8) ? e.side * 1.1 : 0; vx = dx / d * sp * want + dz / d * orbit; vz = dz / d * sp * want - dx / d * orbit;
      }
      for (const o of enemies) if (o !== e) { const ox = g.x - o.g.position.x, oz = g.z - o.g.position.z, l = Math.hypot(ox, oz); if (l < 1.7 && l > 0.01) { vx += ox / l * 1.6; vz += oz / l * 1.6; } }
    }
    const r = e.g.rotation, old = r.y; if (face !== null) r.y += Math.atan2(Math.sin(face - r.y), Math.cos(face - r.y)) * Math.min(1, dt * ts); const spin = (r.y - old) / Math.max(dt, 1e-3);
    e.vx = (e.vx ?? 0) + (vx - (e.vx ?? 0)) * Math.min(1, dt * 7); e.vz = (e.vz ?? 0) + (vz - (e.vz ?? 0)) * Math.min(1, dt * 7);
    const fs = Math.sin(r.y), fc = Math.cos(r.y); let root = m.update(dt, e.vx * fc - e.vz * fs, e.vx * fs + e.vz * fc, { turn: spin, stance: e.state === 'idle' || D.ranged ? undefined : READY, arme: e.state === 'idle' || D.ranged ? 1 : 0.2 }); if (root > 0) root = Math.min(root * (m.wolf ? 1.15 : 1), Math.max(0, d - 1.0));
    e.kx *= Math.exp(-6 * dt); e.kz *= Math.exp(-6 * dt); g.x += (e.vx + e.kx) * dt + fs * root; g.z += (e.vz + e.kz) * dt + fc * root; collide(g, 0.45); const gy = Math.max(-0.4, heightAt(g.x, g.z)); g.y += (gy - g.y) * Math.min(1, dt * 15); if (Math.abs(g.y - gy) > 1) g.y = gy;
    if (m.wolf) { const n1 = heightAt(g.x + fs * 0.5, g.z + fc * 0.5) - heightAt(g.x - fs * 0.5, g.z - fc * 0.5); r.order = 'YXZ'; r.x += (-Math.atan(n1) - r.x) * Math.min(1, dt * 8); }
    else { m.look(eye.copy(p.pos).setY(p.pos.y + 1.5), e.state !== 'idle' && e.state !== 'taumel' && !m.clip, dt); if (d < (low ? 30 : 55) || elapsed * 10 % 2 < 1) m.pose(dt, d < 25 && !indoor(g.x)); }
  }
  respawns = respawns.filter(r => { r.t -= dt; if (r.t > 0 || Math.hypot(r.e.home.x - p.pos.x, r.e.home.z - p.pos.z) < 40) return true; spawn(r.e.type, r.e.home.x, r.e.home.z, 'wild'); return false; });
}
function updateFx(dt) {
  arrows = arrows.filter(o => {
    o.t -= dt; const q = o.m.position; if (o.stuck) { if (o.t > 0) return true; scene.remove(o.m); return false; }
    const n = 3; // Teilschritte, damit schnelle Pfeile nichts ueberspringen
    for (let i = 0; i < n; i++) {
      o.v.y -= 9 * dt / n; q.addScaledVector(o.v, dt / n);
      for (const e of enemies) if (Math.hypot(q.x - e.g.position.x, q.z - e.g.position.z) < 0.6 && q.y > e.g.position.y - 0.1 && q.y < e.g.position.y + e.d.h + 0.15) { const l = Math.hypot(o.v.x, o.v.z) || 1; hitEnemy(e, o.dmg, o.v.x / l * 3, o.v.z / l * 3); practise('bogen', 6); scene.remove(o.m); return false; }
      if (q.y < heightAt(q.x, q.z) || (indoor(q.x) && isWall(q.x, q.z)) || world.colliders.some(c => c.r < 3 && Math.hypot(q.x - c.x, q.z - c.z) < c.r * 0.9 && q.y < heightAt(c.x, c.z) + 5)) { o.stuck = true; o.t = 12; return true; }
    }
    o.m.lookAt(q.clone().add(o.v)); return o.t > 0 || (scene.remove(o.m), false);
  });
  corpses = corpses.filter(c => { c.t += dt; const m = c.e.m, g = c.e.g; if (c.t < 2.5) { m.update(dt, 0, 0); g.position.y = heightAt(g.position.x, g.position.z); if (!m.wolf) { m.look(null, false, dt); m.pose(dt, false); const n = [Math.sin(g.rotation.y), Math.cos(g.rotation.y)], sl = heightAt(g.position.x + n[0], g.position.z + n[1]) - heightAt(g.position.x - n[0], g.position.z - n[1]), k = Math.max(0, Math.min(1, (c.t - 0.9) * 2)); g.rotation.order = 'YXZ'; g.rotation.x = -Math.atan(sl / 2) * k; } } else if (c.t > 84) g.position.y -= dt * 0.12; if (c.t < 90) return true; scene.remove(g); return false; });
  for (const c of chests) if (c.open && c.lid.rotation.x > -1.5) c.lid.rotation.x -= dt * 3;
  hammer.visible = s.hammer.active && !s.hammer.found;
  shots = shots.filter(o => {
    o.t -= dt; const q = o.m.position; q.x += o.vx * dt; q.z += o.vz * dt; q.y = Math.max(0, heightAt(q.x, q.z)) + 1.2;
    const hit = Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < 0.7 && Math.abs(q.y - p.pos.y - 1) < 1.1 && p.dodge <= 0;
    if (hit) hurt(o.dmg, q);
    if (hit || o.t <= 0 || (indoor(q.x) && isWall(q.x, q.z))) { scene.remove(o.m); return false; } return true;
  });
  rings = rings.filter(o => {
    o.r += o.speed * dt; o.m.scale.set(o.r, 1, o.r); o.m.material.opacity = 1 - o.r / o.max;
    if (o.dmg && Math.abs(Math.hypot(o.m.position.x - p.pos.x, o.m.position.z - p.pos.z) - o.r) < 0.6 && p.pos.y - heightAt(p.pos.x, p.pos.z) < 0.6) { hurt(o.dmg, o.m.position); }
    if (o.r >= o.max) { scene.remove(o.m); o.m.geometry.dispose(); return false; } return true;
  });
  bits = bits.filter(o => { o.t -= dt; if (o.soft) { o.m.position.addScaledVector(o.v, dt); o.m.scale.setScalar(0.3 + (0.8 - o.t) * 1.5); o.m.material.opacity = Math.max(0, o.t / 0.8) * o.soft; if (o.t > 0) return true; scene.remove(o.m); o.m.material.dispose(); return false; } o.v.y -= 9 * dt; o.m.position.addScaledVector(o.v, dt); o.m.rotation.x += dt * 8; o.m.material.opacity = Math.max(0, o.t / 0.8); if (o.t <= 0) { scene.remove(o.m); return false; } return true; });
}
const look = new THREE.Vector3(0, 6, 14), tall = world.colliders.filter(c => c.tall), aimC = new THREE.Vector3(), wantC = new THREE.Vector3(), lockDot = document.createElement('div'); lockDot.id = 'lock'; document.getElementById('hud').append(lockDot);
function updateCamera(dt) {
  if (mode === 'title') {
    // Titelbild: die Figur steht vor dem Dorf, die Kamera zieht langsam
    const a = 0.55 + Math.sin(elapsed * 0.07) * 0.35, hx = -8, hz = 26, hy = heightAt(hx, hz), D = 3.4; hero.g.visible = true; hero.g.position.set(hx, hy, hz); hero.g.rotation.y = 0.25; hero.update(dt); hero.pose(dt, true); dress();
    camera.fov = innerWidth < innerHeight ? 60 : 38; camera.updateProjectionMatrix(); camera.position.set(hx + Math.sin(a) * D, hy + 1.35, hz + Math.cos(a) * D); camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.5); const side = innerWidth < innerHeight ? 0 : 0.75; camera.lookAt(hx - Math.cos(a) * side, hy + 1.25, hz + Math.sin(a) * side); return;
  }
  const touchy = input.touch ? 1 : 0; hero.g.visible = true;
  if (mode === 'play') { cam.yaw -= input.look.x * 0.0023; cam.pitch = Math.min(1.2, Math.max(-0.35, cam.pitch + input.look.y * 0.0021)); }
  if (talker) { // Gespraech: ueber die Schulter auf das Gesicht
    const n = talker.m.g.position, dx = p.pos.x - n.x, dz = p.pos.z - n.z, d = Math.hypot(dx, dz) || 1, h = 1.55 * (talker.scale ?? 1); wantC.set(n.x + dx / d * 1.75 + dz / d * 0.55, n.y + h + 0.06, n.z + dz / d * 1.75 - dx / d * 0.55); aimC.set(n.x, n.y + h - (innerWidth < innerHeight ? 0.2 : 0.27), n.z); camera.position.lerp(wantC, Math.min(1, dt * 5)); look.lerp(aimC, Math.min(1, dt * 6)); camera.lookAt(look); hero.g.visible = camera.position.distanceTo(hero.g.position) > 1.9; camera.fov += (38 - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); camera.userData.jump = true; return;
  }
  if (p.lock && mode === 'play') { // Ziel erfasst: Kamera haelt beide im Bild
    const q = p.lock.g.position, a = Math.atan2(q.x - p.pos.x, q.z - p.pos.z) + Math.PI, d = q.distanceTo(p.pos); cam.yaw += Math.atan2(Math.sin(a - cam.yaw), Math.cos(a - cam.yaw)) * Math.min(1, dt * 5); cam.pitch += ((d < 5 ? 0.24 : 0.16) - cam.pitch) * Math.min(1, dt * 3);
  }
  const c = Math.cos(cam.pitch), dx = -Math.sin(cam.yaw) * c, dy = -Math.sin(cam.pitch), dz = -Math.cos(cam.yaw) * c, inn = indoor(p.pos.x), aiming = S.isBow(s) && (hero.name === 'schuss' || input.block), speed = Math.hypot(p.vx, p.vz);
  shake = Math.max(0, shake - dt * 0.45); const jx = Math.sin(elapsed * 70) * shake * 0.35, jy = Math.cos(elapsed * 83) * shake * 0.35;
  const off = aiming ? 0.55 : p.lock ? 0.25 : 0.32, k = camera.userData.jump ? 1 : Math.min(1, dt * 11); aimC.set(p.pos.x + Math.cos(cam.yaw) * off, sy + (aiming ? 1.62 : 1.45), p.pos.z - Math.sin(cam.yaw) * off); look.x += (aimC.x - look.x) * k; look.z += (aimC.z - look.z) * k; look.y += (aimC.y - look.y) * (camera.userData.jump ? 1 : Math.min(1, dt * 8)); camera.userData.jump = false;
  const full = (aiming ? 2.0 : inn ? 3.0 : 3.9) + (boss && !inn ? 1.1 : 0) + speed * 0.06; let D = 0.5;
  while (D < full && !(inn && isWall(look.x - dx * (D + 0.35), look.z - dz * (D + 0.35))) && !tall.some(o => Math.hypot(look.x - dx * (D + 0.3) - o.x, look.z - dz * (D + 0.3) - o.z) < o.r + 0.2)) D += 0.08;
  cam.dist += (Math.min(D, full) - cam.dist) * (D < cam.dist ? Math.min(1, dt * 20) : Math.min(1, dt * 4));
  camera.position.set(look.x - dx * cam.dist, look.y - dy * cam.dist, look.z - dz * cam.dist); camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.3); if (inn) camera.position.y = Math.min(camera.position.y, 3.9);
  camera.lookAt(camera.position.x + dx + jx, camera.position.y + dy + jy, camera.position.z + dz); hero.g.visible = cam.dist > 0.9;
  const fov = (innerWidth < innerHeight ? 70 : 55) + (p.sprinting ? 4 : 0) - (aiming ? 9 : 0); if (Math.abs(fov - camera.fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }
  lockDot.hidden = !p.lock; if (p.lock) { const q = p.lock.g.position; aimC.set(q.x, q.y + p.lock.d.h * 0.62, q.z).project(camera); lockDot.style.transform = `translate(${(aimC.x * 0.5 + 0.5) * innerWidth}px,${(-aimC.y * 0.5 + 0.5) * innerHeight}px)`; }
}
const hammer = new THREE.Group(); { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.6, 8).rotateZ(Math.PI / 2), mat('bark', 0x6a4a2c)), k = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.32), mat('metal', 0x80858a, { metalness: 0.8 })); k.position.x = 0.3; hammer.add(h, k); hammer.position.set(HAMMER.x, 0.9, HAMMER.z); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 0.8, 10), mat('stone', 0x8c877e)); b.position.set(HAMMER.x, 0.4, HAMMER.z); scene.add(hammer, b); }
function goals() {
  if (indoor(p.pos.x)) return [s.hammer.active && !s.hammer.found ? HAMMER : INSIDE];
  if (s.quest === 'start') return [NPCS[0]];
  if (s.quest === 'stones') return S.STONES.filter(k => !s.stones[k]).map(k => SITES[k]);
  if (s.quest === 'tower' || s.quest === 'choice') return [BELL];
  return [];
}
function step(dt) {
  if (stopT > 0) { stopT -= dt; dt *= 0.08; } // Trefferstopp: ein Wimpernschlag Stillstand
  elapsed += dt;
  if (input.hit('mute')) sound.toggle();
  if (mode === 'play') {
    updatePlayer(dt); updateEnemies(dt);
    s.time = (s.time + dt / 480) % 1;
    const n = nearby();
    if (n && input.hit('use')) n.run();
    else if (input.hit('menu')) openBook('options'); else if (input.hit('bag')) openBook('bag'); else if (input.hit('map')) openBook('map');
    if ((saveT += dt) > 10) { saveT = 0; store(); }
    const hit = Object.entries(SITES).find(([, o]) => Math.hypot(p.pos.x - o.x, p.pos.z - o.z) < o.r), name = indoor(p.pos.x) ? 'Krypta der Namenlosen' : hit?.[1].name ?? 'Hochland';
    if (hit && !s.seen.includes(hit[0])) { s.seen.push(hit[0]); ui.toast('Neuer Ort entdeckt'); gainXp(10); }
    if (name !== place) { place = name; if (name !== 'Hochland') ui.place(name); }
    if ((targetT -= dt) <= 0) target = null;
    if (mode === 'play') ui.hud(s, p, { target: (indoor(p.pos.x) ? null : boss) ?? target, prompt: n?.label, yaw: -cam.yaw, goals: goals(), finds: finds.filter(f => f.m.visible), foes: enemies.filter(e => e.state !== 'idle' && e.g.position.distanceTo(p.pos) < 45).map(e => e.g.position) });
  } else if (mode === 'puzzle') {
    for (let i = 0; i < PADS.length; i++) if (input.hit('t' + i)) puzzle?.pad(i);
    if (input.hit('menu')) puzzle?.leave();
  } else if ((mode === 'book' || mode === 'shop') && (input.hit('menu') || input.hit('bag') || input.hit('map'))) { play(); input.lock(); }
  updateFx(dt);
  if (mode === 'talk' || mode === 'shop' || mode === 'puzzle') { hero.update(dt); if (talker) turn(p, Math.atan2(talker.x - p.pos.x, talker.z - p.pos.z), dt * 5); placeHero(dt); }
  for (const n of npcs) {
    const g = n.m.g, d = g.position.distanceTo(p.pos); g.visible = d < 75; if (!g.visible) continue; const close = d < 6 && (n.id !== 'hauke' || talker === n), to = close ? Math.atan2(p.pos.x - n.x, p.pos.z - n.z) : n.face, off = Math.atan2(Math.sin(to - g.rotation.y), Math.cos(to - g.rotation.y)), spin = Math.abs(off) > (close ? 0.5 : 0.05) || talker === n ? Math.max(-2.5, Math.min(2.5, off * 3)) : 0; g.rotation.y += spin * dt;
    n.m.update(dt, 0, 0, { turn: spin }); n.m.look(eye.copy(p.pos).setY(p.pos.y + 1.6), d < 7, dt); n.m.pose(dt, true);
  }
  for (const f of finds) { f.m.rotation.y = elapsed; if (f.kind === 'shards') f.m.position.y = f.y + Math.sin(elapsed * 2 + f.x) * 0.2; }
  world.update(dt, s.time, p.pos, elapsed);
  sound.update(dt, mode === 'title' ? 0 : world.hushAt(p.pos.x, p.pos.z));
  updateCamera(dt); input.endFrame();
}
const draw = () => { if (low) { renderer.render(scene, camera); return; } const u = luft.u; u.sun.value.copy(world.sunDir); u.sc.value.copy(world.sunColor).multiplyScalar(indoor(p.pos.x) ? 0 : 0.07); u.fog.value.copy(world.fogC); u.den.value = world.fogD; u.hf.value = indoor(p.pos.x) ? 0 : 0.25; farbe.uniforms.t.value = elapsed % 10; composer.render(); };

dress(); warp(0, 14);
populate();
const saved = S.load();
ui.title(!!saved, () => begin(S.newGame(), true), () => begin(saved, false));
let slow = 0, seen = 0;
function tune(dt) { if (document.hidden || mode !== 'play') return; seen++; slow += dt; if (seen < 90) return; const f = slow / seen; seen = slow = 0; if (f > 0.026 && scale > 0.55) { scale = Math.max(0.55, scale - 0.15); resize(); } else if (f < 0.0175 && scale < 1) { scale = Math.min(1, scale + 0.05); resize(); } }
let last = performance.now(), manual = false;
renderer.setAnimationLoop(now => { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (manual) return; step(dt); draw(); tune(dt); });
addEventListener('pagehide', () => { if (mode === 'play') store(); });

// Nur im Entwicklungsmodus: Zugriff fuer den automatischen Durchlauf.
if (import.meta.env.DEV) window.__game = { get s() { return s; }, get mode() { return mode; }, get enemies() { return enemies; }, get puzzle() { return puzzle; }, get chests() { return chests; }, get corpses() { return corpses; }, get place() { return place; }, hero, talk, npcs, spawn,  get boss() { return boss; }, get finds() { return finds; }, p, cam, input, hitEnemy, step, draw, manual(v) { manual = v; } };
