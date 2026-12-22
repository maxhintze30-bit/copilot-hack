// Spielstand und Regeln. Ohne DOM und Three.js, damit alles testbar bleibt.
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
    potions: 2, hp: 100, x: 0, z: 14, time: 0.3,
  };
}

export const maxHp = s => 100 + s.vit * 20 + (s.herbs.done ? 20 : 0);
export const maxKlang = s => 100 + s.res * 20 + (s.shards.done ? 20 : 0);
export const strikeDamage = s => 14 + s.str * 4;
export const waveDamage = s => 18 + s.res * 5;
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
  if (kind === 'herbs') s.potions += 3;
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
    return s && s.v === 1 ? s : null;
  } catch { return null; }
}
