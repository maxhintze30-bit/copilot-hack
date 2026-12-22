import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/state.js';

test('Hauptquest: erst der dritte Klangstein oeffnet den Turm', () => {
  const s = S.newGame();
  assert.equal(S.restoreStone(s, 'hain'), false);
  s.quest = 'stones';
  assert.ok(S.restoreStone(s, 'hain'));
  assert.equal(S.restoreStone(s, 'hain'), false);
  S.restoreStone(s, 'salz');
  assert.equal(s.quest, 'stones');
  S.restoreStone(s, 'grat');
  assert.equal(s.quest, 'tower');
});

test('Erfahrung traegt ueber mehrere Stufen', () => {
  const s = S.newGame();
  assert.equal(S.addXp(s, 165), 2);
  assert.deepEqual([s.level, s.xp, s.points], [3, 5, 2]);
  assert.ok(S.spendPoint(s, 'vit'));
  assert.equal(S.maxHp(s), 120);
  assert.equal(S.spendPoint(s, 'level'), false);
});

test('Nebenquest zaehlt jeden Fund einmal', () => {
  const s = S.newGame();
  assert.equal(S.collect(s, 'shards', 0), false);
  s.shards.active = true;
  assert.ok(S.collect(s, 'shards', 0));
  assert.equal(S.collect(s, 'shards', 0), false);
  assert.equal(S.finishSide(s, 'shards'), false);
  S.collect(s, 'shards', 1); S.collect(s, 'shards', 2);
  assert.ok(S.finishSide(s, 'shards'));
  assert.equal(S.maxKlang(s), 120);
});

test('Melodie hat die Laenge und keine Doppeltoene', () => {
  const m = S.makeMelody(30);
  assert.equal(m.length, 30);
  assert.ok(m.every((n, i) => n >= 0 && n < 4 && n !== m[i - 1]));
});

test('Spielstand: speichern, laden, defekte Daten', () => {
  let v = null;
  const store = { setItem: (_, x) => { v = x; }, getItem: () => v };
  const s = S.newGame(); s.level = 4;
  S.save(s, store);
  assert.deepEqual(S.load(store), s);
  v = '{kaputt';
  assert.equal(S.load(store), null);
});

test('Handel und Ausruestung', () => {
  const s = S.newGame();
  assert.equal(S.buy(s, 'langschwert'), false);
  s.gold = 200;
  assert.ok(S.buy(s, 'langschwert'));
  assert.equal(s.gold, 20);
  const before = S.weaponDamage(s);
  assert.ok(S.equip(s, 'langschwert'));
  assert.ok(S.weaponDamage(s) > before);
  assert.equal(S.sell(s, 'langschwert'), false, 'Angelegtes bleibt');
  assert.ok(S.sell(s, 'gabelstab'));
  assert.equal(s.inv.gabelstab, undefined);
  assert.equal(S.equip(s, 'platte'), false);
});

test('Uebung macht staerker, Ruestung und Block schuetzen', () => {
  const s = S.newGame();
  assert.equal(S.train(s, 'klinge', 29), false);
  assert.ok(S.train(s, 'klinge', 1));
  assert.deepEqual(s.skills.klinge, [2, 0]);
  const open = S.damageTaken(s, 20, false);
  assert.ok(S.damageTaken(s, 20, true) < open);
  S.give(s, 'platte'); S.equip(s, 'platte');
  assert.ok(S.damageTaken(s, 20, false) < open);
});

test('Alter Spielstand ohne Inventar wird ergaenzt', () => {
  const s = S.load({ getItem: () => JSON.stringify({ v: 1, level: 3, quest: 'stones' }) });
  assert.equal(s.level, 3);
  assert.ok(s.inv.trank);
});
