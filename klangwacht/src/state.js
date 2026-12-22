// Spielstand und Regeln. Ohne DOM und Three.js, damit alles testbar bleibt.
import { ITEMS } from './items.js';

export const STONES = ['hain', 'salz', 'grat'];
export const HERB_GOAL = 6;
export const SHARD_GOAL = 3;
const KEY = 'klangwacht.save';

export function newGame() {
  return {
    v: 1, quest: 'start', stones: { hain: false, salz: false, grat: false },
    herbs: { active: false, done: false, taken: [] },
    shards: { active: false, done: false, taken: [] },
    level: 1, xp: 0, points: 0, str: 0, vit: 0, res: 0,
    hammer: { active: false, found: false, done: false },
    skills: { klinge: [1, 0], bogen: [1, 0], klang: [1, 0], schutz: [1, 0] },
    inv: { gabelstab: 1, jagdbogen: 1, wolljacke: 1, pfeil: 20, trank: 2, brot: 2 },
    weapon: 'gabelstab', armor: 'wolljacke', gold: 30, opened: [], seen: ['dorf'],
    hp: 100, x: 0, z: 14, time: 0.36,
  };
}

export const maxHp = s => 100 + s.vit * 20 + (s.herbs.done ? 20 : 0);
export const maxKlang = s => 100 + s.res * 20 + (s.shards.done ? 20 : 0);
export const isBow = s => ITEMS[s.weapon].kind === 'bow';
export const weaponDamage = s => Math.round(ITEMS[s.weapon].dmg * (1 + (s.skills[isBow(s) ? 'bogen' : 'klinge'][0] - 1) * 0.05) + s.str * 3);
export const waveDamage = s => Math.round(18 + s.res * 5 + (s.skills.klang[0] - 1) * 2);
export const armorValue = s => Math.round(ITEMS[s.armor].def * (1 + (s.skills.schutz[0] - 1) * 0.05));
export const damageTaken = (s, dmg, block) => Math.max(1, Math.round(dmg * 100 / (100 + armorValue(s)) * (block ? 0.25 : 1)));
export const xpNeed = level => 60 + (level - 1) * 40;
export const stonesDone = s => STONES.filter(k => s.stones[k]).length;

export function addXp(s, amount) {
  s.xp += amount;
  let ups = 0;
  while (s.xp >= xpNeed(s.level)) {
    s.xp -= xpNeed(s.level);
    s.level++; s.points++; ups++;
  }
  return ups;
}

export function spendPoint(s, stat) {
  if (s.points < 1 || !['str', 'vit', 'res'].includes(stat)) return false;
  s.points--; s[stat]++;
  return true;
}

// Fertigkeiten steigen durch Benutzen. Jede neue Stufe zaehlt auch als Erfahrung.
export function train(s, skill, amount) {
  const k = s.skills[skill];
  k[1] += amount;
  if (k[1] < 20 + k[0] * 10) return false;
  k[1] = 0; k[0]++;
  return true;
}

export function give(s, id, n = 1) { s.inv[id] = (s.inv[id] ?? 0) + n; }
export function take(s, id, n = 1) {
  if ((s.inv[id] ?? 0) < n) return false;
  s.inv[id] -= n;
  if (!s.inv[id]) delete s.inv[id];
  return true;
}
export function equip(s, id) {
  if (!s.inv[id]) return false;
  const k = ITEMS[id].kind;
  if (k === 'armor') s.armor = id; else if (k === 'weapon' || k === 'bow') s.weapon = id; else return false;
  return true;
}
export function buy(s, id) {
  const n = id === 'pfeil' ? 10 : 1, cost = ITEMS[id].value * n;
  if (s.gold < cost) return false;
  s.gold -= cost; give(s, id, n);
  return true;
}
export const sellPrice = id => Math.max(1, Math.floor(ITEMS[id].value * 0.5));
export function sell(s, id) {
  if ((id === s.weapon || id === s.armor) && s.inv[id] < 2) return false;
  if (!take(s, id)) return false;
  s.gold += sellPrice(id);
  return true;
}

export function restoreStone(s, key) {
  if (s.quest !== 'stones' || !STONES.includes(key) || s.stones[key]) return false;
  s.stones[key] = true;
  if (stonesDone(s) === STONES.length) s.quest = 'tower';
  return true;
}

export function collect(s, kind, id) {
  const q = s[kind];
  if (!q.active || q.done || q.taken.includes(id)) return false;
  q.taken.push(id);
  return true;
}

export function finishSide(s, kind) {
  const q = s[kind], goal = kind === 'herbs' ? HERB_GOAL : SHARD_GOAL;
  if (!q.active || q.done || q.taken.length < goal) return false;
  q.done = true;
  if (kind === 'herbs') give(s, 'trank', 3);
  return true;
}

export function makeMelody(length, rnd = Math.random) {
  const m = [];
  while (m.length < length) {
    const n = Math.floor(rnd() * 4);
    if (n !== m[m.length - 1]) m.push(n);
  }
  return m;
}

export function save(s, store = globalThis.localStorage) {
  try { store.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; }
}
export function load(store) {
  try {
    const s = JSON.parse((store ?? globalThis.localStorage).getItem(KEY));
    return s && s.v === 1 ? { ...newGame(), ...s } : null; // aeltere Staende auffuellen
  } catch { return null; }
}
