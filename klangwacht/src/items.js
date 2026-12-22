// Gegenstaende, Beute und Preise. Alles eigene Namen und Werte.
export const ITEMS = {
  gabelstab: { name: 'Stimmgabelstab', kind: 'weapon', dmg: 12, reach: 2.9, time: 0.5, value: 15 },
  kurzschwert: { name: 'Kurzschwert', kind: 'weapon', dmg: 16, reach: 2.6, time: 0.42, value: 60 },
  langschwert: { name: 'Hellgrunder Langschwert', kind: 'weapon', dmg: 23, reach: 3.1, time: 0.55, value: 180 },
  streitaxt: { name: 'Holzfälleraxt', kind: 'weapon', dmg: 32, reach: 2.9, time: 0.85, value: 210 },
  nachhall: { name: 'Nachhall, Klinge der Krypta', kind: 'weapon', dmg: 38, reach: 3.2, time: 0.52, value: 600 },
  jagdbogen: { name: 'Jagdbogen', kind: 'bow', dmg: 22, time: 0.9, value: 90 },
  eibenbogen: { name: 'Eibenbogen', kind: 'bow', dmg: 36, time: 1, value: 260 },
  wolljacke: { name: 'Wolljacke', kind: 'armor', def: 6, value: 10, color: 0x5d4a3a },
  leder: { name: 'Lederharnisch', kind: 'armor', def: 20, value: 90, color: 0x4a3222 },
  kette: { name: 'Kettenhemd', kind: 'armor', def: 38, value: 240, color: 0x7b8086 },
  platte: { name: 'Wächterplatte', kind: 'armor', def: 60, value: 520, color: 0x59616b },
  trank: { name: 'Heiltrank', kind: 'use', heal: 55, value: 25 },
  brot: { name: 'Brot und Käse', kind: 'use', heal: 20, value: 6 },
  pfeil: { name: 'Pfeile', kind: 'ammo', value: 1 },
  fell: { name: 'Wolfsfell', kind: 'misc', value: 14 },
  silber: { name: 'Silberkelch', kind: 'misc', value: 45 },
  glocke: { name: 'Grabglöckchen', kind: 'misc', value: 30 },
};
export const SHOP = ['trank', 'brot', 'pfeil', 'kurzschwert', 'langschwert', 'streitaxt', 'jagdbogen', 'eibenbogen', 'leder', 'kette'];

export function rollLoot(type, rnd = Math.random) {
  const out = { gold: 0, items: [] }, maybe = (p, id, n = 1) => { if (rnd() < p) out.items.push([id, n]); };
  if (type === 'wolf') { maybe(1, 'fell'); return out; }
  out.gold = 5 + Math.floor(rnd() * 20);
  if (type === 'raeuber') { maybe(0.4, 'brot'); maybe(0.4, 'pfeil', 8); maybe(0.25, 'trank'); maybe(0.15, 'kurzschwert'); maybe(0.1, 'leder'); }
  if (type === 'hohl') { maybe(0.5, 'glocke'); maybe(0.3, 'trank'); maybe(0.12, 'kette'); }
  if (type === 'raunen') { maybe(0.5, 'trank'); maybe(0.3, 'silber'); }
  if (type === 'truhe') { out.gold += 25; maybe(0.8, 'trank'); maybe(0.6, 'pfeil', 12); maybe(0.4, 'silber'); }
  return out;
}
