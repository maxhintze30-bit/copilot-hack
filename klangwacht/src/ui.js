import { SITES, LIMIT, heightAt } from './world.js';
import { maxHp, maxKlang, xpNeed, strikeDamage, waveDamage } from './state.js';
import { questText, sideTexts } from './story.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const $ = id => document.getElementById(id);
export const PADS = ['#ff7f6e', '#ffc46b', '#5fe0b0', '#7cc8ff'];

export class UI {
  constructor(input, touch) {
    $('ui').innerHTML = `
      <div id="hud" hidden>
        <div class="bars"><div class="bar hp"><i id="hp"></i><b id="hpT"></b></div><div class="bar kl"><i id="kl"></i></div><div class="bar st"><i id="st"></i></div>
          <p id="lvl"></p></div>
        <div class="map"><canvas id="map" width="150" height="150"></canvas><span id="place"></span></div>
        <div id="quest"><h2 id="qT"></h2><p id="qD"></p><div id="qS"></div></div>
        <div id="boss" hidden><span id="bossN"></span><div class="bar"><i id="bossH"></i></div></div>
        <div id="prompt" hidden></div>
        <div id="skills"></div>
        <div id="pads" hidden></div>
      </div>
      <div id="toast" role="status"></div><div id="hurt"></div><div id="panel" hidden></div>`;
    this.input = input; this.touch = touch;
    this.skills = [['wave', 'Q', 'Stoßton'], ['heal', 'R', 'Heilklang'], ['potion', 'F', 'Trank'], ['dodge', 'C', 'Ausweichen']].map(([a, k, n]) => {
      const b = el('button', 'skill'); b.append(el('kbd', '', k), el('span', '', n)); b.dataset.a = a; $('skills').append(b);
      this.bind(b, a); return b;
    });
    if (touch) this.touchControls();
    this.drawMap();
  }
  bind(b, action) { b.addEventListener('pointerdown', e => { e.preventDefault(); this.input.pressed.add(action); }); }
  touchControls() {
    document.body.classList.add('touch');
    const p = $('pads'); p.hidden = false;
    p.innerHTML = '<div id="stick"><i></i></div><button id="bA">Schlag</button><button id="bJ">Sprung</button><button id="bM" aria-label="Menü">Menü</button>';
    this.bind($('bA'), 'attack'); this.bind($('bJ'), 'jump'); this.bind($('bM'), 'menu'); this.bind($('prompt'), 'use');
    const s = $('stick'), k = s.firstChild; let id = null;
    const mv = e => {
      if (e.pointerId !== id) return;
      const r = s.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1;
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.input.stick = { x, y: -y }; k.style.transform = `translate(${x * 34}px,${y * 34}px)`;
    };
    s.addEventListener('pointerdown', e => { id = e.pointerId; s.setPointerCapture(id); mv(e); });
    s.addEventListener('pointermove', mv);
    const up = () => { id = null; this.input.stick = { x: 0, y: 0 }; k.style.transform = ''; };
    s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up);
  }
  drawMap() {
    const c = this.mapBase = document.createElement('canvas'); c.width = c.height = 150;
    const x = c.getContext('2d'), im = x.createImageData(150, 150);
    for (let j = 0; j < 150; j++) for (let i = 0; i < 150; i++) {
      const wx = (i / 75 - 1) * LIMIT, wz = (j / 75 - 1) * LIMIT, h = heightAt(wx, wz), k = (j * 150 + i) * 4;
      const l = Math.min(1, Math.max(0, h / 28)), sh = (heightAt(wx + 3, wz + 3) - h) * 14;
      im.data.set(h < 0 ? [120, 190, 215, 255] : [80 + l * 150 + sh, 125 + l * 100 + sh, 110 + l * 120 + sh, 255], k);
    }
    x.putImageData(im, 0, 0);
  }
  hud(s, p, info) {
    const w = (id, v, m) => { $(id).style.width = Math.max(0, v / m * 100) + '%'; };
    w('hp', p.hp, maxHp(s)); w('kl', p.klang, maxKlang(s)); w('st', p.stamina, 100);
    $('hpT').textContent = Math.ceil(p.hp);
    $('lvl').textContent = `Stufe ${s.level} · ${s.xp}/${xpNeed(s.level)} EP` + (s.points ? ` · ${s.points} Punkt${s.points > 1 ? 'e' : ''} frei` : '');
    const [t, d] = questText(s); $('qT').textContent = t; $('qD').textContent = d; $('qS').textContent = sideTexts(s).join('\n');
    $('place').textContent = info.place;
    this.skills[0].classList.toggle('off', p.klang < 25 || p.cd.wave > 0);
    this.skills[1].classList.toggle('off', p.klang < 35 || p.cd.heal > 0);
    this.skills[2].classList.toggle('off', !s.potions); this.skills[2].lastChild.textContent = `Trank ×${s.potions}`;
    $('boss').hidden = !info.boss;
    if (info.boss) { $('bossN').textContent = info.boss.d.name; w('bossH', info.boss.hp, info.boss.d.hp); }
    const pr = $('prompt'); pr.hidden = !info.prompt;
    if (info.prompt) pr.textContent = (this.touch ? '' : 'E  ') + info.prompt;
    const c = $('map').getContext('2d'), m = v => (v / LIMIT + 1) * 75;
    c.drawImage(this.mapBase, 0, 0);
    const dot = (x, z, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(m(x), m(z), r, 0, 7); c.fill(); };
    for (const o of info.finds) dot(o.x, o.z, 2, o.kind === 'herbs' ? '#c6ff7a' : '#ff9ad0');
    for (const g of info.goals) dot(g.x, g.z, 4 + Math.sin(info.elapsed * 4), '#ff5a4a');
    c.save(); c.translate(m(p.pos.x), m(p.pos.z)); c.rotate(-p.face + Math.PI);
    c.fillStyle = '#fff'; c.strokeStyle = '#1e2a3a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5); c.lineTo(-5, 5); c.closePath(); c.fill(); c.stroke(); c.restore();
  }
  toast(text, long) {
    const t = el('p', '', text); $('toast').append(t);
    while ($('toast').children.length > 3) $('toast').firstChild.remove();
    setTimeout(() => t.remove(), long ? 8000 : 3200);
  }
  hurt() { const h = $('hurt'); h.classList.remove('on'); void h.offsetWidth; h.classList.add('on'); }
  panel(cls) { const p = $('panel'); p.replaceChildren(); p.className = cls; p.hidden = false; $('hud').hidden = cls !== 'talk' && cls !== 'puzzle'; return p; }
  close() { $('panel').hidden = true; $('hud').hidden = false; }
  buttons(p, options) {
    const row = el('div', 'row');
    options.forEach(([label, fn]) => { const b = el('button', '', label); b.addEventListener('click', fn); row.append(b); });
    p.append(row); row.firstChild?.focus({ preventScroll: true });
  }
  title(hasSave, onNew, onLoad) {
    const p = this.panel('title'), box = el('div', 'intro');
    box.append(el('h1', '', 'Klangwacht'), el('p', '', 'Ein Hochland hat seine Stimme verloren. Du trägst die letzte Stimmgabel, die noch schwingt.'));
    p.append(box);
    this.buttons(box, hasSave ? [['Weiterspielen', onLoad], ['Neues Spiel', onNew]] : [['Spiel beginnen', onNew]]);
  }
  pages(title, texts, last, done) {
    let i = 0;
    const show = () => {
      const p = this.panel('pages'); if (title) p.append(el('h2', '', title)); p.append(el('p', '', texts[i]));
      this.buttons(p, [[i < texts.length - 1 ? 'Weiter' : last, () => { if (++i < texts.length) show(); else done(); }]]);
    };
    show();
  }
  talk(name, text, options) { const p = this.panel('talk'); p.append(el('h2', '', name), el('p', '', text)); this.buttons(p, options); }
  puzzle(place, onPad, onReplay, onLeave) {
    const p = this.panel('puzzle'), info = el('p', '', ''), row = el('div', 'tones');
    p.append(el('h2', '', `Melodie: ${place}`), info, row);
    const pads = PADS.map((c, i) => { const b = el('button', 'pad', i + 1); b.style.setProperty('--c', c); b.addEventListener('pointerdown', () => onPad(i)); b.addEventListener('keydown', e => { if (e.key === 'Enter') onPad(i); }); row.append(b); return b; });
    this.buttons(p, [['Noch einmal hören', onReplay], ['Abbrechen', onLeave]]);
    return { say: t => { info.textContent = t; }, flash: i => { pads[i].classList.add('lit'); setTimeout(() => pads[i].classList.remove('lit'), 280); } };
  }
  menu(s, a) {
    const p = this.panel('menu'), l = el('div'), r = el('div');
    const [t, d] = questText(s);
    l.append(el('h2', '', 'Pause'), el('h3', '', t), el('p', '', d)); sideTexts(s).forEach(x => l.append(el('p', '', x)));
    l.append(el('h3', '', `Stufe ${s.level}, freie Punkte: ${s.points}`));
    for (const [k, n, v] of [['str', 'Kraft', `Schlag ${strikeDamage(s)}`], ['vit', 'Zähigkeit', `Leben ${maxHp(s)}`], ['res', 'Resonanz', `Klang ${maxKlang(s)}, Stoßton ${waveDamage(s)}`]]) {
      const row = el('div', 'stat'), b = el('button', '', '+'); b.disabled = !s.points; b.setAttribute('aria-label', n + ' steigern'); b.addEventListener('click', () => a.spend(k));
      row.append(el('span', '', `${n} ${s[k]}`), el('small', '', v), b); l.append(row);
    }
    r.append(el('h3', '', 'Steuerung'));
    const keys = this.touch ? [['Links', 'Laufen, ganz außen sprinten'], ['Wischen', 'Kamera'], ['Tasten', 'Kampf und Klänge']] :
      [['WASD', 'Laufen'], ['Umschalt', 'Sprinten'], ['Maus', 'Kamera, links Schlag, rechts Stoßton'], ['Leertaste', 'Springen'], ['C', 'Ausweichen'], ['R / F', 'Heilklang / Trank'], ['E', 'Ansprechen, sammeln'], ['M', 'Ton an/aus']];
    const dl = el('dl'); keys.forEach(([k, v]) => dl.append(el('dt', '', k), el('dd', '', v))); r.append(dl);
    p.append(l, r); this.buttons(p, [['Weiterspielen', a.resume], [a.low ? 'Grafik: einfach' : 'Grafik: hoch', a.quality], ['Ton an/aus', a.mute]]);
  }
}
