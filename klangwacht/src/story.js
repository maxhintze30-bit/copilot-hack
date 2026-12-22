// Alle Texte der Geschichte. Die Welt "Varnholm" ist eigenstaendig erfunden.
import { stonesDone, finishSide, give, HERB_GOAL, SHARD_GOAL } from './state.js';

export const INTRO = [
  'Varnholm war das lauteste Land der Welt. Der Wind hatte hier Akkorde, und selbst der Schnee fiel hörbar.',
  'Dann blieb eines Morgens die große Glocke stumm. Zuerst verstummten die Vögel. Dann das Wasser. Dann die Namen der Leute.',
  'Du hast bei der Gießerin Tilda gelernt, Glocken zu stimmen. Deine Stimmgabel ist die letzte, die noch schwingt.',
];

export const STONE_TEXT = {
  hain: 'Der Flüsterhain atmet auf. In den Blättern hängt eine Frauenstimme: „Ich habe es euch genommen, weil es euch nahm.“',
  salz: 'Der Salzspiegel klirrt wieder. Im Wasser steht ein Satz: „Zähl nach, wen ihr vergessen habt.“',
  grat: 'Der Windgrat singt. Ganz oben ist ein Name eingeritzt: Orvane, erste Glöcknerin.',
};

export const CHOICE = {
  who: 'Die große Glocke',
  text: 'Orvanes Umhang liegt leer am Boden. In die Glocke sind Tausende Namen geritzt. Jeder Schlag hat Varnholm einen Tag Klang geschenkt und dafür einem Menschen eine Erinnerung genommen. Orvane wollte das beenden.',
};

export const ENDINGS = {
  ring: ['Der Schlag',
    'Du schlägst die Glocke. Der Ton rollt über das Hochland, und alles antwortet: Bäche, Vögel, Lachen.',
    'Im Dorf fällt Tilda dir um den Hals. Dann hält sie kurz inne und fragt freundlich, wie du heißt.'],
  melt: ['Die Schmelze',
    'Du setzt die Stimmgabel an den Riss. Die Glocke zerspringt, und die Namen steigen auf wie Funken.',
    'Es bleibt still. Bis Jonne im Dorf anfängt zu summen, schief und selbst erfunden. Bald summen alle.'],
};

export function questText(s) {
  switch (s.quest) {
    case 'start': return ['Stille über Hellgrund', 'Sprich mit Tilda auf dem Dorfplatz.'];
    case 'stones': return ['Drei Steine, drei Stimmen', `Erwecke die Klangsteine (${stonesDone(s)}/3).`];
    case 'tower': return ['Die erste Glöcknerin', 'Stelle Orvane am Glockenturm im Süden.'];
    case 'choice': return ['Der letzte Ton', 'Entscheide an der großen Glocke.'];
    default: return ['Nachklang', 'Varnholm steht dir offen.'];
  }
}

export function sideTexts(s) {
  const out = [];
  if (s.hammer.active && !s.hammer.done) out.push(s.hammer.found ? 'Bring Hauke seinen Hammer.' : 'Finde Haukes Hammer in der Krypta im Flüsterhain.');
  if (s.herbs.active && !s.herbs.done) out.push(`Glimmhalme für Ilka (${s.herbs.taken.length}/${HERB_GOAL})`);
  if (s.shards.active && !s.shards.done) out.push(`Jonnes Liedscherben (${s.shards.taken.length}/${SHARD_GOAL})`);
  return out;
}

// Jede Funktion liefert { text, options: [[Beschriftung, Aktion?], ...] }.
export const NPCS = [
  {
    id: 'tilda', name: 'Tilda Marn, Gießerin', x: 4, z: 4, color: 0xd9643a,
    talk(s) {
      if (s.quest === 'start') return {
        text: 'Du hörst mich? Gut. Dann schwingt deine Gabel noch. Drei Klangsteine haben die Glocke getragen: im Flüsterhain, am Salzspiegel und auf dem Windgrat. Hohle Rüstungen stehen dort Wache, und in ihnen ist nichts als Stille.',
        options: [['Ich wecke die Steine.', () => { s.quest = 'stones'; }], ['Gib mir noch einen Moment.']],
      };
      if (s.quest === 'stones') return {
        text: 'Vertreib zuerst die Wächter. Dann spielt dir der Stein seine Melodie vor, und du gibst sie ihm zurück. Er will nur wissen, dass jemand zuhört.',
        options: [['Ich höre zu.']],
      };
      if (s.quest === 'tower') return {
        text: 'Orvane? Sie hat mir das Gießen beigebracht. Zumindest steht das in meinem Tagebuch. Erinnern kann ich mich nicht. Geh nach Süden zum Turm, und frag sie, bevor du zuschlägst.',
        options: [['Ich bringe dir eine Antwort.']],
      };
      if (s.quest === 'choice') return { text: 'Was immer du dort oben gefunden hast: Entscheide du. Du hast zugehört.', options: [['Danke, Tilda.']] };
      return s.quest === 'end_ring'
        ? { text: 'Schön, wie es wieder klingt! Verzeih, kennen wir uns?', options: [['Ja. Schon lange.']] }
        : { text: 'Mir ist heute der Name meiner Mutter eingefallen. Einfach so, beim Kehren.', options: [['Das ist schön.']] };
    },
  },
  {
    id: 'ilka', name: 'Ilka Rohr, Kräuterkundige', x: -12, z: 2, color: 0x4d9a7c,
    talk(s) {
      if (!s.herbs.active) return {
        text: 'Meine Tränke wirken nicht mehr, sie zischen nicht einmal. Glimmhalme könnten helfen. Sie leuchten hellgrün, rund ums Dorf und an den Wegen.',
        options: [[`Ich sammle dir ${HERB_GOAL}.`, () => { s.herbs.active = true; }], ['Später vielleicht.']],
      };
      if (!s.herbs.done && s.herbs.taken.length >= HERB_GOAL) return {
        text: 'Hörst du? Es blubbert! Hier, drei Tränke. Und einen Schluck vom ersten Sud, der macht zäh.',
        options: [['Zum Wohl. (+20 Leben, 3 Tränke)', () => { finishSide(s, 'herbs'); return 60; }]],
      };
      return { text: s.herbs.done ? 'Pass auf dich auf. Und trink, bevor du umfällst, nicht danach.' : 'Schau nach dem grünen Schimmer. Nachts sieht man ihn am besten.', options: [['Mach ich.']] };
    },
  },
  {
    id: 'jonne', name: 'Jonne, neun Jahre alt', x: 10, z: -8, color: 0xe0b03c, scale: 0.72,
    talk(s) {
      if (!s.shards.active) return {
        text: 'Ich hatte ein Lied. Es ist kaputtgegangen, und die Stücke sind weggeflogen. Eins ist im Osten hinterm See, eins im Westen hinterm Wald und eins nahe beim Turm.',
        options: [['Ich suche dein Lied.', () => { s.shards.active = true; }], ['Ich habe gerade viel zu tun.']],
      };
      if (!s.shards.done && s.shards.taken.length >= SHARD_GOAL) return {
        text: 'Das ist es! Es klingt ein bisschen anders. Aber ich ja auch. Du darfst mitsingen.',
        options: [['Gern. (+20 Klang)', () => { finishSide(s, 'shards'); return 80; }]],
      };
      return { text: s.shards.done ? 'La, la, lumm. Den Schluss denke ich mir noch aus.' : 'Die Stücke glitzern rosa. Eins war das mit dem hohen Ton.', options: [['Alles klar.']] };
    },
  },
  {
    id: 'hauke', name: 'Hauke Eisen, Schmied', x: 12, z: 8, color: 0x3f3a38, beard: true,
    talk(s) {
      const shop = ['Zeig mir deine Waren.', () => 'shop'];
      if (!s.hammer.active) return {
        text: 'Ich verkaufe, was ich noch habe. Neues schmieden geht nicht: Mein Hammer liegt in der Krypta im Flüsterhain. Ich wollte ein Grabglöckchen richten, da standen die Rüstungen auf.',
        options: [['Ich hole deinen Hammer.', () => { s.hammer.active = true; }], shop, ['Bis später.']],
      };
      if (s.hammer.found && !s.hammer.done) return {
        text: 'Das ist er! Sogar der Griff ist noch warm. Nimm das hier. Ich habe es für jemanden gemacht, dessen Namen ich vergessen habe.',
        options: [['Danke, Hauke. (Kettenhemd, 150 Gold)', () => { s.hammer.done = true; give(s, 'kette'); s.gold += 150; return 90; }]],
      };
      return { text: s.hammer.done ? 'Hörst du den Amboss? Endlich wieder ein ehrlicher Ton.' : 'Der Eingang liegt südlich vom Klangstein. Nimm Tränke mit.', options: [shop, ['Bis später.']] };
    },
  },
  {
    id: 'bruno', name: 'Bruno Quell, Fischer', x: -5, z: -14, color: 0x4a78b0,
    talk(s) {
      return {
        text: s.stones.salz ? 'Der See plätschert! Ich habe eine Stunde lang nur dagesessen.' :
          'Tipp von mir: Heb die Waffe zum Block, wenn einer ausholt. Und über Druckwellen springt man drüber. Hat mich nur zwei Zähne gekostet.',
        options: [['Danke, Bruno.']],
      };
    },
  },
];
