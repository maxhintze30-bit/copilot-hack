import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import * as S from './state.js';
import { createWorld, heightAt, rng, SITES, BELL, CRYPT, LIMIT, indoor, isWall, cells, makeChest, DUNGEON } from './world.js';
import { makePerson, makeEnemy, makeWeapon, walkPose, poseEnemy } from './actors.js';
import { ITEMS, rollLoot } from './items.js';
import { mat } from './textures.js';
import { INTRO, STONE_TEXT, CHOICE, ENDINGS, NPCS } from './story.js';
import { UI, PADS } from './ui.js';
import { Input } from './input.js';
import { Sound, TONES } from './audio.js';

const canvas = document.getElementById('view');
const input = new Input(canvas), sound = new Sound();
const pref = k => { try { return localStorage.getItem(k); } catch { return null; } };
let first = pref('klangwacht.view') !== 'schulter';
let low = (pref('klangwacht.low') ?? (input.touch ? '1' : '0')) === '1';

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, 0.05, 1200); scene.add(camera);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.18, 0.5, 0.95));
composer.addPass(new OutputPass());
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, low ? 1.25 : 2);
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  composer.setPixelRatio(pr); composer.setSize(w, h);
  camera.aspect = w / h; camera.fov = w < h ? 78 : 68; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const world = createWorld(scene, low), ui = new UI(input, input.touch);
let s = S.newGame(), mode = 'title', elapsed = 0, saveT = 0, place = '', tabNow = 'bag', stepT = 0;
let enemies = [], shots = [], rings = [], bits = [], finds = [], arrows = [], corpses = [], chests = [], boss = null, puzzle = null, target = null, targetT = 0;

// --- Figuren -----------------------------------------------------------
let hero = null, heroKey = '';
const hands = new THREE.Group(); camera.add(hands); // Waffe in der Ego-Ansicht
let handWeapon = null;
function dress() {
  const key = s.armor + s.weapon; if (key === heroKey) return; heroKey = key;
  if (hero) scene.remove(hero.g);
  const a = ITEMS[s.armor]; hero = makePerson(a.color, { style: { leder: 'wams', kette: 'eisen', platte: 'eisen' }[s.armor] ?? 'volk', cape: 0x2f3a38, hair: 0x4a2f1b }); hero.grip.add(makeWeapon(s.weapon)); scene.add(hero.g);
  hands.clear(); handWeapon = new THREE.Group(); const w = makeWeapon(s.weapon), sleeve = mat('cloth', a.color), glove = mat('cloth', 0x3a281b), bow = S.isBow(s);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.36, 4, 10), sleeve), fist = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), glove);
  arm.position.set(0.05, -0.2, 0.13); arm.rotation.x = -0.75; fist.scale.set(0.85, 1.15, 0.95); handWeapon.add(w, fist, arm);
  handWeapon.userData = bow ? { x: -0.16, y: -0.12, z: -0.62, rx: 0, ry: 0, rz: -0.18 } : { x: 0.36, y: -0.36, z: -0.68, rx: -0.55, ry: 0.2, rz: 0.1 };
  handWeapon.scale.setScalar(s.weapon === 'gabelstab' ? 0.72 : 0.85); hands.add(handWeapon); hands.traverse(o => { o.castShadow = false; o.receiveShadow = false; });
}
const p = { pos: new THREE.Vector3(0, 0, 14), vy: 0, ground: true, face: Math.PI, hp: 100, klang: 100, stamina: 100, phase: 0, atk: 0, dodge: 0, dx: 0, dz: 0, inv: 0, cd: { atk: 0, wave: 0, heal: 0 } };
const cam = { yaw: 0, pitch: 0.05 };
const npcs = NPCS.map(n => {
  const m = makePerson(n.color, { style: 'volk', beard: n.beard, long: ['tilda', 'ilka'].includes(n.id), hood: n.id === 'ilka', hair: { tilda: 0x8a4a28, jonne: 0x9a7a45, bruno: 0x77706a }[n.id] }); m.g.position.set(n.x, heightAt(n.x, n.z), n.z); m.g.scale.setScalar(n.scale ?? 1);
  m.g.rotation.y = Math.atan2(-n.x, 12 - n.z); scene.add(m.g);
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

function spawn(type, x, z, site) { const e = makeEnemy(type, x, z, site); scene.add(e.g); enemies.push(e); return e; }
function populate() {
  for (const e of enemies) scene.remove(e.g);
  for (const o of [...shots, ...rings, ...bits, ...finds, ...arrows]) scene.remove(o.m);
  for (const o of corpses) scene.remove(o.e.g);
  for (const o of chests) scene.remove(o.g);
  enemies = []; shots = []; rings = []; bits = []; finds = []; arrows = []; corpses = []; chests = []; boss = null; target = null;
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
    const m = new THREE.Mesh(bitGeo, new THREE.MeshBasicMaterial({ color, transparent: true })); m.position.copy(pos); scene.add(m);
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
function hitEnemy(e, dmg, kx, kz) {
  if (e.hp <= 0) return;
  e.hp -= dmg; e.flash = 0.12; if (e.state === 'idle') e.state = 'chase'; target = e; targetT = 5;
  const k = e.d.boss ? 0.15 : e.type === 'hohl' ? 0.5 : 1; e.kx = kx * k; e.kz = kz * k;
  const at = e.g.position.clone(); at.y += e.d.h * 0.6; const living = e.type === 'wolf' || e.type === 'raeuber'; burst(at, living ? 0x5a0f0a : 0xffd38a, 8, 2); if (living) { sound.hiss(0.12, 300, 0.4); sound.tone(120, 0.12, 0.2, 'triangle', 0.6); } else sound.bell(330, 0.12);
  if (e.hp > 0) return;
  enemies = enemies.filter(o => o !== e); e.m.coat.emissive.setHex(0); target = null;
  corpses.push({ e, t: 0, loot: rollLoot(e.type) });
  gainXp(e.d.xp); p.klang = Math.min(S.maxKlang(s), p.klang + 12);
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
function practise(skill, n) { if (S.train(s, skill, n)) { ui.toast(`${{ klinge: 'Klingen', bogen: 'Bogen', klang: 'Klangmagie', schutz: 'Rüstung und Block' }[skill]} verbessert auf ${s.skills[skill][0]}`); gainXp(12); } }
function hurt(dmg, from) {
  if (p.inv > 0 || mode !== 'play') return;
  const facing = from ? Math.cos(Math.atan2(from.x - p.pos.x, from.z - p.pos.z) - (cam.yaw + Math.PI)) > 0.3 : false, block = p.block && facing && p.stamina > 5;
  p.hp -= S.damageTaken(s, dmg, block); p.inv = 0.4; practise('schutz', block ? 5 : 2);
  if (block) { p.stamina = Math.max(0, p.stamina - 18); sound.bell(620, 0.14); shake = 0.05; } else { ui.hurt(); sound.tone(120, 0.25, 0.3, 'triangle', 0.5); sound.hiss(0.12, 300, 0.4); shake = 0.12; }
  if (p.hp > 0) return;
  ui.fade(); ui.toast('Alles wird still. Tilda zieht dich zurück ins Dorf.', true);
  warp(0, 14); p.hp = S.maxHp(s); p.klang = S.maxKlang(s); p.stamina = 100; p.inv = 2; p.dodge = 0;
  populate(); respawns = []; store();
}
let shake = 0;
function warp(x, z) { p.pos.set(x, heightAt(x, z), z); p.vy = 0; place = ''; }
function lootText(l) { return [l.gold ? `${l.gold} Gold` : '', ...l.items.map(([id, n]) => ITEMS[id].name + (n > 1 ? ` ×${n}` : ''))].filter(Boolean).join(', ') || 'Nichts Brauchbares'; }
function takeLoot(l) { s.gold += l.gold; l.items.forEach(([id, n]) => S.give(s, id, n)); ui.toast(lootText(l)); sound.bell(700, 0.08); store(); }
function store() { s.hp = p.hp; s.x = p.pos.x; s.z = p.pos.z; S.save(s); }

// --- Modi --------------------------------------------------------------
function play() { mode = 'play'; input.playing = true; ui.close(); input.endFrame(); }
function pauseTo(m) { mode = m; input.playing = false; input.unlock(); }
function begin(state, intro) {
  sound.start(); s = state; respawns = [];
  p.pos.set(s.x, heightAt(s.x, s.z), s.z); p.hp = Math.min(s.hp, S.maxHp(s)); p.klang = S.maxKlang(s); p.face = Math.PI; cam.yaw = 0; cam.pitch = 0.05; dress(); populate();
  if (intro) ui.pages('', INTRO, 'Aufbrechen', () => { play(); input.lock(); }); else { play(); input.lock(); }
}
function openBook(tab) {
  tabNow = tab; pauseTo('book');
  const again = () => { dress(); store(); openBook(tabNow); }, setPref = (k, v) => { try { localStorage.setItem(k, v); } catch { /* egal */ } };
  ui.book(tab, s, p.pos, {
    low, first, goals: goals(), canTravel: !indoor(p.pos.x) && !enemies.some(e => e.state !== 'idle' && e.g.position.distanceTo(p.pos) < 40),
    tab: openBook, resume: () => { play(); input.lock(); }, mute: () => sound.toggle(),
    equip: id => { S.equip(s, id); sound.hiss(0.15, 900); again(); }, use: id => { if (p.hp < S.maxHp(s) && S.take(s, id)) heal(ITEMS[id].heal); again(); },
    spend: k => { const a = S.maxHp(s); if (S.spendPoint(s, k)) { p.hp += S.maxHp(s) - a; again(); } },
    travel: k => { const o = SITES[k], d = Math.hypot(o.x, o.z) || 1, off = k === 'dorf' ? 14 : k === 'turm' ? 26 : 17; if (k === 'dorf') warp(0, 14); else warp(o.x - o.x / d * off, o.z - o.z / d * off); s.time = (s.time + 0.08) % 1; ui.fade(); play(); input.lock(); store(); },
    view: () => { first = !first; setPref('klangwacht.view', first ? 'ego' : 'schulter'); again(); }, quality: () => { low = !low; setPref('klangwacht.low', low ? '1' : '0'); resize(); again(); },
  });
}
function openShop() {
  pauseTo('shop'); ui.shop(s, { buy: id => { if (S.buy(s, id)) sound.bell(700, 0.08); store(); openShop(); }, sell: id => { if (S.sell(s, id)) sound.bell(600, 0.08); store(); openShop(); }, close: () => { play(); input.lock(); } });
}
function talk(n) {
  pauseTo('talk'); sound.tone(300 + n.name.length * 9, 0.2, 0.1, 'triangle');
  const t = n.talk(s);
  ui.talk(n.name, t.text, t.options.map(([label, fn]) => [label, () => {
    const xp = fn?.(); if (xp === 'shop') { openShop(); return; } if (xp) { gainXp(xp); sound.bell(440); }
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
  if (indoor(p.pos.x)) {
    if (d(INSIDE.x, INSIDE.z) < 2.2) return { label: 'Krypta verlassen', run: () => { ui.fade(); warp(CRYPT.x, CRYPT.z + 4.5); cam.yaw = Math.PI; } };
    if (s.hammer.active && !s.hammer.found && d(HAMMER.x, HAMMER.z) < 2.6) return { label: 'Haukes Hammer nehmen', run: () => { s.hammer.found = true; hammer.visible = false; ui.toast('Haukes Hammer. Der Griff ist warm.'); sound.bell(300); store(); } };
  } else if (d(CRYPT.x, CRYPT.z + 2.5) < 2.6) return { label: 'Krypta der Namenlosen betreten', run: () => { ui.fade(); warp(INSIDE.x, INSIDE.z); cam.yaw = -Math.PI / 2; } };
  for (const c of chests) if (!c.open && d(c.x, c.z) < 2.2) return { label: 'Truhe öffnen', run: () => { c.open = true; s.opened.push(c.id); const l = rollLoot('truhe'); if (c.id === CHESTS.length) l.items.push(['nachhall', 1], ['platte', 1]); takeLoot(l); } };
  for (const c of corpses) if (c.loot && d(c.e.g.position.x, c.e.g.position.z) < 2.3) return { label: `${c.e.d.name} durchsuchen`, run: () => { takeLoot(c.loot); c.loot = null; } };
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
  const dir = camera.getWorldDirection(new THREE.Vector3()), m = new THREE.Group(), shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 5).rotateX(Math.PI / 2), mat('bark', 0x8a6a45)), tip = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.08, 6).rotateX(Math.PI / 2), mat('metal', 0x9a9fa5)); tip.position.z = 0.43; m.add(shaft, tip);
  m.position.set(p.pos.x, p.pos.y + 1.6, p.pos.z); scene.add(m); arrows.push({ m, v: dir.multiplyScalar(48), t: 4, dmg: S.weaponDamage(s) }); sound.tone(180, 0.2, 0.2, 'triangle', 2); sound.hiss(0.2, 2400, 0.15);
}
function updatePlayer(dt) {
  for (const k in p.cd) p.cd[k] = Math.max(0, p.cd[k] - dt);
  p.inv -= dt; p.atk = Math.max(0, p.atk - dt);
  const mv = input.move(), len = Math.hypot(mv.x, mv.y), sin = Math.sin(cam.yaw), cos = Math.cos(cam.yaw);
  let vx = mv.x * cos - mv.y * sin, vz = -mv.x * sin - mv.y * cos;
  p.block = input.block && p.dodge <= 0 && !S.isBow(s);
  const run = mv.sprint && !p.block && len > 0.3 && p.stamina > 1, wet = p.pos.y < -0.2 ? 0.7 : 1, w = ITEMS[s.weapon];
  if (input.hit('dodge') && p.dodge <= 0 && p.stamina >= 20) {
    p.dodge = 0.28; p.inv = Math.max(p.inv, 0.35); p.stamina -= 20;
    p.dx = len > 0.1 ? vx / len : Math.sin(p.face); p.dz = len > 0.1 ? vz / len : Math.cos(p.face); sound.hiss(0.2, 700);
  }
  if (p.dodge > 0) { p.dodge -= dt; vx = p.dx * 13; vz = p.dz * 13; }
  else { const sp = (run ? 8 : 4.8) * wet * (p.block ? 0.5 : p.atk > 0 ? 0.7 : 1); vx *= sp; vz *= sp; if (len > 0.1 && p.atk <= 0) turn(p, Math.atan2(vx, vz), dt * 12); }
  p.stamina = Math.min(100, Math.max(0, p.stamina + (run ? -11 : p.block ? 4 : 18) * dt));
  p.klang = Math.min(S.maxKlang(s), p.klang + 3.5 * dt);
  p.pos.x += vx * dt; p.pos.z += vz * dt; collide(p.pos, 0.4);
  if (input.hit('jump') && p.ground) { p.vy = 7; p.ground = false; sound.tone(260, 0.15, 0.06, 'sine', 1.5); }
  const h = heightAt(p.pos.x, p.pos.z);
  p.vy -= 23 * dt; p.pos.y += p.vy * dt;
  if (p.pos.y <= h || (p.ground && p.pos.y - h < 0.6)) { p.pos.y = h; p.vy = 0; p.ground = true; } else p.ground = false;

  if (first || S.isBow(s) || p.block) p.face = cam.yaw + Math.PI;
  if (input.hit('attack') && p.cd.atk <= 0 && p.stamina >= 6) {
    p.cd.atk = w.time; p.atk = p.atkLen = w.time * 0.8; p.stamina -= S.isBow(s) ? 4 : 8; p.swing = -p.swing || 1;
    if (S.isBow(s)) fire(); else { sound.hiss(0.18, 1100); p.strike = w.time * 0.3; }
  }
  if (p.strike > 0 && (p.strike -= dt) <= 0) {
    // Die Klinge trifft kurz nach dem Ausholen.
    if (!first) { let bd = 4; for (const e of enemies) { const d = e.g.position.distanceTo(p.pos); if (d < bd) { bd = d; p.face = Math.atan2(e.g.position.x - p.pos.x, e.g.position.z - p.pos.z); } } }
    let any = false;
    for (const e of [...enemies]) {
      const dx = e.g.position.x - p.pos.x, dz = e.g.position.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
      if (d < w.reach && Math.cos(Math.atan2(dx, dz) - p.face) > 0.6 && sees(p.pos, e.g.position)) { any = true; hitEnemy(e, S.weaponDamage(s), dx / d * 5, dz / d * 5); }
    }
    if (any) { practise('klinge', 4); shake = 0.03; }
  }
  if (input.hit('swap')) { const bow = S.isBow(s), best = Object.keys(s.inv).filter(id => ITEMS[id].kind === (bow ? 'weapon' : 'bow')).sort((a, b) => ITEMS[b].dmg - ITEMS[a].dmg)[0]; if (best) { S.equip(s, best); ui.toast(ITEMS[best].name); } }
  if (input.hit('view')) first = !first;
  if (input.hit('wave') && p.klang >= 25 && p.cd.wave <= 0) {
    p.klang -= 25; p.cd.wave = 0.9; ringFx(p.pos.x, p.pos.z, 8, 22, 0x7cc8ff); sound.tone(110, 0.7, 0.4, 'sine', 0.6); sound.bell(220, 0.15);
    for (const e of [...enemies]) { const dx = e.g.position.x - p.pos.x, dz = e.g.position.z - p.pos.z, d = Math.hypot(dx, dz) || 1; if (d < 8 && sees(p.pos, e.g.position)) { hitEnemy(e, S.waveDamage(s), dx / d * 14, dz / d * 14); practise('klang', 3); } }
    shots = shots.filter(o => o.m.position.distanceTo(p.pos) > 8 || (scene.remove(o.m), false));
  }
  if (input.hit('heal') && p.klang >= 35 && p.cd.heal <= 0) { p.klang -= 35; p.cd.heal = 2; heal(35 + s.res * 5); practise('klang', 3); }
  if (input.hit('potion') && p.hp < S.maxHp(s) && S.take(s, 'trank')) heal(55);

  dress(); hero.g.position.copy(p.pos); hero.g.rotation.y = p.face; hero.g.visible = !first; hands.visible = first;
  const speed = Math.hypot(vx, vz), t = p.atk > 0 ? 1 - p.atk / p.atkLen : 0; p.phase += speed * dt * 1.55;
  if (p.ground && speed > 1 && (stepT += speed * dt) > 2.1) { stepT = 0; sound.hiss(0.07, indoor(p.pos.x) ? 900 : 380, 0.09); }
  walkPose(hero, p.phase, p.ground ? Math.min(1, speed / 6) : 0.5, t); if (p.block) { hero.arms[1].rotation.x = -1.3; hero.arms[1].rotation.z = -0.6; }
  // Ego-Waffe: Laufwippen, Hieb als Bogen quer durchs Bild, Block vor der Brust.
  const o = handWeapon.userData, a = Math.sin(Math.min(1, t * 1.15) * Math.PI), side = p.swing ?? 1, bob = p.ground ? Math.min(1, speed / 6) : 0, k = p.blockT = (p.blockT ?? 0) + ((p.block ? 1 : 0) - (p.blockT ?? 0)) * Math.min(1, dt * 14);
  handWeapon.position.set(o.x + Math.cos(p.phase) * 0.012 * bob - k * 0.22, o.y + Math.abs(Math.sin(p.phase)) * 0.014 * bob + k * 0.1, o.z - (S.isBow(s) ? -a * 0.05 : a * 0.18)); handWeapon.rotation.set(o.rx, o.ry, o.rz + k * 1.15);
  if (t > 0 && !S.isBow(s)) { const q = t < 0.3 ? -t / 0.3 * 0.7 : -0.7 + (t - 0.3) / 0.7 * 2.2; handWeapon.position.x -= Math.max(0, q) * 0.3 * (side > 0 ? 1 : 0.5); handWeapon.position.y += a * 0.16; handWeapon.rotation.x += -a * 0.85; handWeapon.rotation.z += q * (side > 0 ? 1 : -0.5); }
}
function heal(n) { p.hp = Math.min(S.maxHp(s), p.hp + n); const at = p.pos.clone(); at.y += 1; burst(at, 0x5fe0b0, 14, 3); sound.tone(440, 0.8, 0.15); sound.tone(660, 0.9, 0.12); }
function turn(o, to, k) { const d = Math.atan2(Math.sin(to - o.face), Math.cos(to - o.face)); o.face += d * Math.min(1, k); }

function updateEnemies(dt) {
  if (s.quest === 'tower' && !boss && Math.hypot(p.pos.x - SITES.turm.x, p.pos.z - SITES.turm.z) < 20) {
    boss = spawn('orvane', 0, 144, 'boss'); boss.home.z = 135; boss.state = 'chase'; ui.toast('Orvane: „Du bringst ihnen den Lärm zurück. Weißt du, was er kostet?“', true);
  }
  for (const e of [...enemies]) {
    if (e.hp <= 0) continue;
    const g = e.g.position, dx = p.pos.x - g.x, dz = p.pos.z - g.z, d = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz);
    e.g.visible = d < 110; if (d > 90) continue;
    e.flash -= dt; if (indoor(g.x) !== indoor(p.pos.x)) { if (e.state !== 'idle') { e.state = 'idle'; g.x = e.home.x; g.z = e.home.z; } continue; } e.cool -= dt;
    let vx = 0, vz = 0;
    const away = Math.hypot(g.x - e.home.x, g.z - e.home.z);
    if (e.state === 'idle') { if (away > 0.6) { vx = (e.home.x - g.x) * 0.5; vz = (e.home.z - g.z) * 0.5; } if (d < (indoor(g.x) ? 11 : 17) && sees(g, p.pos)) { e.state = 'chase'; sound.tone(200, 0.4, 0.06, 'triangle', 0.6); } }
    else if (e.state === 'home') { const hx = e.home.x - g.x, hz = e.home.z - g.z, l = Math.hypot(hx, hz); if (l < 1.5) { e.state = 'idle'; e.hp = e.d.hp; } else { vx = hx / l * 5; vz = hz / l * 5; e.g.rotation.y = Math.atan2(vx, vz); } }
    else if (e.state === 'wind') {
      e.t -= dt; e.g.rotation.y = a;
      if (e.t <= 0) {
        e.state = 'chase'; e.cool = e.coolMax = e.d.boss ? 0.9 : 1.3;
        if (e.d.ranged) { if (sees(g, p.pos)) shoot(e, a); }
        else if (e.attack === 'ring') { ringFx(g.x, g.z, 24, 11, 0xff7f9a, 20); sound.tone(80, 0.9, 0.4, 'sine', 0.6); }
        else if (e.attack === 'fan') for (let i = -2; i <= 2; i++) shoot(e, a + i * 0.24);
        else { if (d < e.d.range + 0.6 && p.pos.y - g.y < 1.8 && sees(g, p.pos)) hurt(e.d.dmg, g); sound.hiss(0.2, 400); }
      }
    } else {
      e.g.rotation.y = a;
      if (away > 38 && !e.d.boss) e.state = 'home';
      if (e.d.boss) {
        e.special -= dt;
        if (e.hp < e.d.hp / 2 && !e.summoned) { e.summoned = true; spawn('hohl', g.x + 4, g.z, 'boss').state = 'chase'; spawn('raunen', g.x - 4, g.z, 'boss').state = 'chase'; ui.toast('Orvane ruft die Stille zu sich.'); }
        if (d > 60) { for (const o of enemies.filter(o => o.site === 'boss')) scene.remove(o.g); enemies = enemies.filter(o => o.site !== 'boss'); boss = null; return; }
      }
      const special = e.d.boss && e.special <= 0;
      if (e.cool <= 0 && (d < e.d.range || special) && sees(g, p.pos)) { e.state = 'wind'; e.t = e.d.wind; e.attack = special ? (Math.random() < 0.5 ? 'ring' : 'fan') : 'hit'; if (special) { e.special = e.hp < e.d.hp / 2 ? 3 : 4.5; e.t = 0.9; } }
      else { const want = e.d.ranged ? (d > 11 ? 1 : d < 6 ? -1 : 0) : d > e.d.range * 0.75 ? 1 : 0; vx = dx / d * e.d.speed * want; vz = dz / d * e.d.speed * want; }
      for (const o of enemies) if (o !== e) { const ox = g.x - o.g.position.x, oz = g.z - o.g.position.z, l = Math.hypot(ox, oz); if (l < 1.6 && l > 0.01) { vx += ox / l * 2; vz += oz / l * 2; } }
    }
    e.kx *= Math.exp(-6 * dt); e.kz *= Math.exp(-6 * dt);
    g.x += (vx + e.kx) * dt; g.z += (vz + e.kz) * dt; collide(g, 0.45);
    g.y = Math.max(-0.4, heightAt(g.x, g.z)); poseEnemy(e, Math.hypot(vx, vz), dt);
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
  corpses = corpses.filter(c => { c.t += dt; const k = Math.min(1, c.t * 2.2); if (c.e.m.wolf) { c.e.g.rotation.z = k * 1.5; c.e.g.position.y = heightAt(c.e.g.position.x, c.e.g.position.z) + k * 0.15; } else { c.e.g.rotation.order = 'YXZ'; c.e.g.rotation.x = -k * k * 1.5; c.e.g.position.y = heightAt(c.e.g.position.x, c.e.g.position.z) + k * 0.12; } if (c.t < 90) return true; scene.remove(c.e.g); return false; });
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
  bits = bits.filter(o => { o.t -= dt; o.v.y -= 9 * dt; o.m.position.addScaledVector(o.v, dt); o.m.rotation.x += dt * 8; o.m.material.opacity = Math.max(0, o.t / 0.8); if (o.t <= 0) { scene.remove(o.m); return false; } return true; });
}
const look = new THREE.Vector3(0, 6, 14), tall = world.colliders.filter(c => c.tall);
function updateCamera(dt) {
  if (mode === 'title') {
    const a = 0.15 + Math.sin(elapsed * 0.05) * 0.15; hands.visible = false; hero.g.visible = false; camera.position.set(Math.sin(a) * 44, 13, Math.cos(a) * 44); camera.lookAt(0, 9, -10); return;
  }
  if (mode === 'play') { cam.yaw -= input.look.x * 0.0023; cam.pitch = Math.min(1.35, Math.max(first ? -1.35 : -0.5, cam.pitch + input.look.y * 0.0021)); }
  const c = Math.cos(cam.pitch), dx = -Math.sin(cam.yaw) * c, dy = -Math.sin(cam.pitch), dz = -Math.cos(cam.yaw) * c;
  shake = Math.max(0, shake - dt * 0.4);
  const bob = p.ground ? Math.sin(p.phase * 2) * 0.02 : 0, jx = Math.sin(elapsed * 70) * shake * 0.4, jy = Math.cos(elapsed * 83) * shake * 0.4;
  if (first) { look.set(p.pos.x, look.y + (p.pos.y + 1.66 - look.y) * Math.min(1, dt * 22), p.pos.z); if (Math.abs(look.y - p.pos.y - 1.66) > 2) look.y = p.pos.y + 1.66; camera.position.set(look.x, look.y + bob, look.z); camera.lookAt(look.x + dx + jx, look.y + bob + dy + jy, look.z + dz); return; }
  look.set(p.pos.x + Math.cos(cam.yaw) * 0.5, p.pos.y + 1.7, p.pos.z - Math.sin(cam.yaw) * 0.5);
  let D = 0.6;
  while (D < 3.6 && !(indoor(look.x) && isWall(look.x - dx * (D + 0.4), look.z - dz * (D + 0.4))) && !tall.some(o => Math.hypot(look.x - dx * (D + 0.3) - o.x, look.z - dz * (D + 0.3) - o.z) < o.r + 0.2)) D += 0.15;
  camera.position.set(look.x - dx * D, look.y - dy * D, look.z - dz * D); camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.35);
  if (indoor(look.x)) camera.position.y = Math.min(camera.position.y, 3.9);
  camera.lookAt(camera.position.x + dx + jx, camera.position.y + dy + jy, camera.position.z + dz);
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
    if (mode === 'play') ui.hud(s, p, { target: boss ?? target, prompt: n?.label, yaw: -cam.yaw, goals: goals(), finds: finds.filter(f => f.m.visible), foes: enemies.filter(e => e.state !== 'idle' && e.g.position.distanceTo(p.pos) < 45).map(e => e.g.position) });
  } else if (mode === 'puzzle') {
    for (let i = 0; i < PADS.length; i++) if (input.hit('t' + i)) puzzle?.pad(i);
    if (input.hit('menu')) puzzle?.leave();
  } else if ((mode === 'book' || mode === 'shop') && (input.hit('menu') || input.hit('bag') || input.hit('map'))) { play(); input.lock(); }
  updateFx(dt);
  for (const n of npcs) { n.m.body.rotation.z = Math.sin(elapsed * 0.8 + n.x) * 0.015; n.m.arms[0].rotation.set(0.05, 0, -0.1); n.m.arms[1].rotation.set(0.05, 0, 0.1); n.m.arms[0].low.rotation.x = n.m.arms[1].low.rotation.x = -0.3; if (n.m.g.position.distanceTo(p.pos) < 7) n.m.g.rotation.y = Math.atan2(p.pos.x - n.x, p.pos.z - n.z); }
  for (const f of finds) { f.m.rotation.y = elapsed; if (f.kind === 'shards') f.m.position.y = f.y + Math.sin(elapsed * 2 + f.x) * 0.2; }
  world.update(dt, s.time, p.pos, elapsed);
  sound.update(dt, mode === 'title' ? 0 : world.hushAt(p.pos.x, p.pos.z));
  updateCamera(dt); input.endFrame();
}
const draw = () => (low ? renderer.render(scene, camera) : composer.render());

dress(); warp(0, 14);
populate();
const saved = S.load();
ui.title(!!saved, () => begin(S.newGame(), true), () => begin(saved, false));
let last = performance.now(), manual = false;
renderer.setAnimationLoop(now => { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (manual) return; step(dt); draw(); });
addEventListener('pagehide', () => { if (mode === 'play') store(); });

// Nur im Entwicklungsmodus: Zugriff fuer den automatischen Durchlauf.
if (import.meta.env.DEV) window.__game = { get s() { return s; }, get mode() { return mode; }, get enemies() { return enemies; }, get puzzle() { return puzzle; }, get chests() { return chests; }, get corpses() { return corpses; }, get place() { return place; }, setFirst(v) { first = v; }, get boss() { return boss; }, get finds() { return finds; }, p, cam, input, hitEnemy, step, draw, manual(v) { manual = v; } };
