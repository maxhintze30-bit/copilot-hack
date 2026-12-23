import { SITES, CRYPT, LIMIT, heightAt, indoor } from './world.js';
import * as S from './state.js';
import { ITEMS, SHOP } from './items.js';
import { questText, sideTexts } from './story.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const $ = id => document.getElementById(id);
export const PADS = ['#a8483c', '#b98a3a', '#4d8a6a', '#4a7596'];
const TABS = [['bag', 'Ausrüstung'], ['skills', 'Fertigkeiten'], ['quests', 'Aufgaben'], ['map', 'Karte'], ['options', 'Optionen']];

export class UI {
  constructor(input, touch) {
    $('ui').innerHTML = `
      <div id="hud" hidden>
        <canvas id="compass" width="840" height="56"></canvas>
        <div id="target" hidden><span id="tN"></span><div class="bar"><i id="tH"></i></div></div>
        <div id="cross"></div>
        <div id="quest"><h2 id="qT"></h2><p id="qD"></p><p id="qS"></p></div>
        <div id="prompt" hidden></div>
        <div id="skills"></div>
        <div class="bars"><div class="bar kl"><i id="kl"></i></div><div class="bar hp"><i id="hp"></i></div><div class="bar st"><i id="st"></i></div></div>
        <div id="ammo"></div><div id="pads" hidden></div>
      </div>
      <div id="toast" role="status"></div><div id="hurt"></div><div id="fade"></div><div id="panel" hidden></div>`;
    this.input = input; this.touch = touch;
    this.skills = [['wave', 'Q', 'Stoßton'], ['heal', 'R', 'Heilklang'], ['potion', 'F', 'Trank'], ['swap', 'X', 'Waffe']].map(([a, k, n]) => { const b = el('button', 'skill'); b.append(el('kbd', '', k), el('span', '', n)); $('skills').append(b); this.bind(b, a); return b; });
    if (touch) this.touchControls();
    this.drawMap();
  }
  bind(b, action) { b.addEventListener('pointerdown', e => { e.preventDefault(); this.input.pressed.add(action); }); }
  touchControls() {
    document.body.classList.add('touch'); const p = $('pads'); p.hidden = false;
    p.innerHTML = '<div id="stick"><i></i></div><button id="bA">Hieb</button><button id="bH">Schwer</button><button id="bB">Block</button><button id="bJ">Rolle</button><button id="bL">Ziel</button><button id="bM">Menü</button>';
    this.bind($('bA'), 'attack'); this.bind($('bJ'), 'dodge'); this.bind($('bH'), 'heavy'); this.bind($('bL'), 'lock'); this.bind($('bM'), 'bag'); this.bind($('prompt'), 'use');
    const bl = $('bB'); bl.addEventListener('pointerdown', () => { this.input.block = true; }); for (const e of ['pointerup', 'pointercancel', 'pointerleave']) bl.addEventListener(e, () => { this.input.block = false; });
    const s = $('stick'), k = s.firstChild; let id = null;
    const mv = e => { if (e.pointerId !== id) return; const r = s.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.input.stick = { x, y: -y }; k.style.transform = `translate(${x * 34}px,${y * 34}px)`; };
    s.addEventListener('pointerdown', e => { id = e.pointerId; s.setPointerCapture(id); mv(e); }); s.addEventListener('pointermove', mv);
    const up = () => { id = null; this.input.stick = { x: 0, y: 0 }; k.style.transform = ''; }; s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up);
  }
  drawMap() {
    const N = 300, c = this.mapBase = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), im = x.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const wx = (i / N * 2 - 1) * LIMIT, wz = (j / N * 2 - 1) * LIMIT, h = heightAt(wx, wz), sh = Math.max(-45, Math.min(45, (heightAt(wx + 2, wz + 2) - h) * 22)), l = Math.min(45, h * 1.6), line = Math.floor(h / 3) !== Math.floor(heightAt(wx + 1.3, wz) / 3) ? -22 : 0;
      im.data.set(h < 0 ? [112, 122, 118, 255] : [150 + l + sh + line, 130 + l + sh + line, 98 + l + sh + line, 255], (j * N + i) * 4);
    }
    x.putImageData(im, 0, 0);
  }
  hud(s, p, info) {
    const w = (id, v, m) => { $(id).style.width = Math.max(0, Math.min(1, v / m)) * 100 + '%'; };
    w('hp', p.hp, S.maxHp(s)); w('kl', p.klang, S.maxKlang(s)); w('st', p.stamina, 100);
    const [t, d] = questText(s); $('qT').textContent = t; $('qD').textContent = d; $('qS').textContent = sideTexts(s).join('\n');
    this.skills[0].classList.toggle('off', p.klang < 25); this.skills[1].classList.toggle('off', p.klang < 35);
    this.skills[2].lastChild.textContent = `Trank ×${s.inv.trank ?? 0}`; this.skills[2].classList.toggle('off', !s.inv.trank);
    $('ammo').textContent = S.isBow(s) ? `${s.inv.pfeil ?? 0} Pfeile` : ''; $('cross').classList.toggle('bow', S.isBow(s));
    const e = info.target; $('target').hidden = !e; if (e) { $('tN').textContent = e.d.name; w('tH', e.hp, e.d.hp); }
    const pr = $('prompt'); pr.hidden = !info.prompt; if (info.prompt) pr.textContent = (this.touch ? '' : 'E   ') + info.prompt;
    this.compass(p, info);
  }
  compass(p, info) {
    const c = $('compass').getContext('2d'), W = 840; c.clearRect(0, 0, W, 56); c.fillStyle = '#0b0c0ea0'; c.fillRect(0, 10, W, 34); c.fillStyle = '#b79a62'; c.fillRect(0, 9, W, 1.5); c.fillRect(0, 44, W, 1.5);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const at = a => { const d = Math.atan2(Math.sin(a - info.yaw), Math.cos(a - info.yaw)); return Math.abs(d) < 1.4 ? W / 2 + d / 1.4 * W / 2 : null; };
    ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'].forEach((t, i) => { const x = at(i * Math.PI / 4); if (x === null) return; c.fillStyle = '#e9e2d2'; c.font = `${i % 2 ? 15 : 23}px Georgia, serif`; c.fillText(t, x, 28); });
    const mark = (o, col, big) => { const x = at(Math.atan2(o.x - p.pos.x, -(o.z - p.pos.z))); if (x === null) return; c.fillStyle = col; c.beginPath(); const r = big ? 10 : 6; c.moveTo(x, 27 - r); c.lineTo(x + r * 0.7, 27); c.lineTo(x, 27 + r); c.lineTo(x - r * 0.7, 27); c.fill(); };
    for (const o of info.finds) if (Math.hypot(o.x - p.pos.x, o.z - p.pos.z) < 70) mark(o, '#a9c27a'); for (const o of info.goals) mark(o, '#e8b95a', true); for (const o of info.foes) mark(o, '#c9402f');
  }
  toast(text, long) { const t = el('p', '', text); $('toast').append(t); while ($('toast').children.length > 3) $('toast').firstChild.remove(); setTimeout(() => t.remove(), long ? 8000 : 3200); }
  place(name) { document.querySelector('.place')?.remove(); const t = el('div', 'place', name); $('hud').append(t); setTimeout(() => t.remove(), 4000); }
  fade() { this.flash('fade'); } hurt() { this.flash('hurt'); }
  flash(id) { const h = $(id); h.classList.remove('on'); void h.offsetWidth; h.classList.add('on'); }
  panel(cls) { const p = $('panel'); p.replaceChildren(); p.className = cls; p.hidden = false; $('hud').hidden = true; return p; }
  close() { $('panel').hidden = true; $('hud').hidden = false; }
  buttons(p, options) { const row = el('div', 'row'); options.forEach(([label, fn]) => { const b = el('button', '', label); b.addEventListener('click', fn); row.append(b); }); p.append(row); row.firstChild?.focus({ preventScroll: true }); }
  title(hasSave, onNew, onLoad) {
    const p = this.panel('title'), box = el('div', 'intro'); box.append(el('h1', '', 'Klangwacht'), el('p', '', 'Ein Hochland hat seine Stimme verloren. Du trägst die letzte Stimmgabel, die noch schwingt.')); p.append(box);
    this.buttons(box, hasSave ? [['Weiterspielen', onLoad], ['Neues Spiel', onNew]] : [['Spiel beginnen', onNew]]);
  }
  pages(title, texts, last, done) {
    let i = 0; const show = () => { const p = this.panel('pages'); if (title) p.append(el('h2', '', title)); p.append(el('p', '', texts[i])); this.buttons(p, [[i < texts.length - 1 ? 'Weiter' : last, () => { if (++i < texts.length) show(); else done(); }]]); }; show();
  }
  talk(name, text, options) { const p = this.panel('talk'); p.append(el('h2', '', name), el('p', '', text)); this.buttons(p, options); }
  puzzle(place, onPad, onReplay, onLeave) {
    const p = this.panel('puzzle'), info = el('p', '', ''), row = el('div', 'tones'); p.append(el('h2', '', `Melodie: ${place}`), info, row);
    const pads = PADS.map((c, i) => { const b = el('button', 'pad', i + 1); b.style.setProperty('--c', c); b.addEventListener('pointerdown', () => onPad(i)); b.addEventListener('keydown', e => { if (e.key === 'Enter') onPad(i); }); row.append(b); return b; });
    this.buttons(p, [['Noch einmal hören', onReplay], ['Abbrechen', onLeave]]);
    return { say: t => { info.textContent = t; }, flash: i => { pads[i].classList.add('lit'); setTimeout(() => pads[i].classList.remove('lit'), 280); } };
  }
  itemInfo(s, id) {
    const i = ITEMS[id]; if (i.kind === 'weapon' || i.kind === 'bow') return `Schaden ${S.weaponDamage({ ...s, weapon: id })}`; if (i.kind === 'armor') return `Rüstung ${S.armorValue({ ...s, armor: id })}`; return i.heal ? `heilt ${i.heal}` : '';
  }
  list(parent, ids, s, line) { const t = el('div', 'items'); for (const id of ids) { const r = el('div', 'item'); r.append(el('span', '', line.name(id)), el('small', '', this.itemInfo(s, id)), el('small', '', line.price(id))); const [label, fn, off] = line.act(id); if (label) { const b = el('button', '', label); b.disabled = !!off; b.addEventListener('click', fn); r.append(b); } else r.append(el('small', 'on', line.note?.(id) ?? '')); t.append(r); } parent.append(t); }
  shop(s, a) {
    const p = this.panel('book'); p.append(el('h2', '', `Haukes Waren · ${s.gold} Gold`)); const cols = el('div', 'cols'), l = el('div'), r = el('div'); cols.append(l, r); p.append(cols);
    l.append(el('h3', '', 'Kaufen')); this.list(l, SHOP, s, { name: id => ITEMS[id].name + (id === 'pfeil' ? ' ×10' : ''), price: id => `${ITEMS[id].value * (id === 'pfeil' ? 10 : 1)} Gold`, act: id => ['Kaufen', () => a.buy(id), s.gold < ITEMS[id].value * (id === 'pfeil' ? 10 : 1)] });
    r.append(el('h3', '', 'Verkaufen')); this.list(r, Object.keys(s.inv), s, { name: id => `${ITEMS[id].name}${s.inv[id] > 1 ? ' ×' + s.inv[id] : ''}`, price: id => `${S.sellPrice(id)} Gold`, act: id => ['Verkaufen', () => a.sell(id), (id === s.weapon || id === s.armor) && s.inv[id] < 2] });
    this.buttons(p, [['Fertig', a.close]]);
  }
  book(tab, s, p0, a) {
    const p = this.panel('book'), nav = el('nav'); TABS.forEach(([k, n]) => { const b = el('button', k === tab ? 'on' : '', n); b.addEventListener('click', () => a.tab(k)); nav.append(b); }); p.append(nav); const box = el('div', 'page'); p.append(box);
    if (tab === 'bag') {
      box.append(el('p', '', `${s.gold} Gold · Schaden ${S.weaponDamage(s)} · Rüstung ${S.armorValue(s)}`)); const order = ['weapon', 'bow', 'armor', 'use', 'ammo', 'misc'];
      this.list(box, Object.keys(s.inv).sort((x, y) => order.indexOf(ITEMS[x].kind) - order.indexOf(ITEMS[y].kind)), s, { name: id => `${ITEMS[id].name}${s.inv[id] > 1 ? ' ×' + s.inv[id] : ''}`, price: id => `Wert ${ITEMS[id].value}`, note: id => (id === s.weapon || id === s.armor ? 'angelegt' : ''), act: id => (ITEMS[id].heal ? ['Benutzen', () => a.use(id)] : ['weapon', 'bow', 'armor'].includes(ITEMS[id].kind) && id !== s.weapon && id !== s.armor ? ['Anlegen', () => a.equip(id)] : []) });
    } else if (tab === 'skills') {
      box.append(el('p', '', `Stufe ${s.level} · ${s.xp}/${S.xpNeed(s.level)} Erfahrung · freie Punkte: ${s.points}`));
      for (const [k, n, v] of [['str', 'Kraft', `Schaden ${S.weaponDamage(s)}`], ['vit', 'Zähigkeit', `Leben ${S.maxHp(s)}`], ['res', 'Resonanz', `Klang ${S.maxKlang(s)}, Stoßton ${S.waveDamage(s)}`]]) { const r = el('div', 'item'), b = el('button', '', 'Steigern'); b.disabled = !s.points; b.addEventListener('click', () => a.spend(k)); r.append(el('span', '', `${n} ${s[k]}`), el('small', '', v), el('small'), b); box.append(r); }
      box.append(el('h3', '', 'Durch Übung'));
      for (const [k, n] of [['klinge', 'Klingen'], ['bogen', 'Bogen'], ['klang', 'Klangmagie'], ['schutz', 'Rüstung und Block']]) { const r = el('div', 'train'), [lv, x] = s.skills[k], b = el('div', 'bar'), i = el('i'); i.style.width = x / (20 + lv * 10) * 100 + '%'; b.append(i); r.append(el('span', '', n), b, el('b', '', lv)); box.append(r); }
    } else if (tab === 'quests') { const [t, d] = questText(s); box.append(el('h3', '', t), el('p', '', d)); sideTexts(s).forEach(x => box.append(el('p', '', x))); }
    else if (tab === 'map') {
      const wrap = el('div', 'mapwrap'); wrap.append(this.mapBase); const put = (o, cls, text) => { const e = el(cls === 'pin' ? 'button' : 'i', cls, text); e.style.left = (o.x / LIMIT + 1) * 50 + '%'; e.style.top = (o.z / LIMIT + 1) * 50 + '%'; wrap.append(e); return e; };
      const me = indoor(p0.x) ? CRYPT : p0; put(me, 'me'); a.goals.forEach(g => put(g, 'goal'));
      for (const [k, o] of Object.entries(SITES)) { const b = put(o, 'pin', s.seen.includes(k) ? o.name : '?'); b.disabled = !s.seen.includes(k) || !a.canTravel; b.addEventListener('click', () => a.travel(k)); }
      box.append(wrap, el('p', '', a.canTravel ? 'Tippe auf einen entdeckten Ort, um dorthin zu reisen.' : 'Schnellreise geht nicht in der Krypta oder wenn Gegner in der Nähe sind.'));
    } else {
      const keys = this.touch ? [['Links', 'Laufen, ganz außen sprinten'], ['Wischen', 'Umsehen'], ['Block', 'Gedrückt halten'], ['Rolle', 'Ausweichen, im Stand Rücksprung'], ['Ziel', 'Gegner erfassen']] : [['WASD', 'Laufen'], ['Umschalt', 'Sprinten'], ['Linke Maustaste', 'Hiebfolge oder Schuss'], ['K / Strg + Klick', 'Schwerer Hieb'], ['Leertaste', 'Rolle, im Stand Rücksprung'], ['L / Mausrad', 'Ziel erfassen'], ['Rechte Maustaste', 'Block'], ['Q / R / F', 'Stoßton, Heilklang, Trank'], ['X', 'Nahkampf und Bogen wechseln'], ['C', 'Springen'], ['I / M', 'Ausrüstung, Karte'], ['N', 'Ton an/aus']];
      const dl = el('dl'); keys.forEach(([k, v]) => dl.append(el('dt', '', k), el('dd', '', v))); box.append(dl); this.buttons(box, [[a.low ? 'Grafik: einfach' : 'Grafik: hoch', a.quality], ['Ton an/aus', a.mute]]);
    }
    this.buttons(p, [['Weiterspielen', a.resume]]);
  }
}
