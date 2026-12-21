// Erzeugt den Effekt-Katalog für Besucher aus den mitgelieferten Effektlisten (config/actions*.default.json):
//   docs/EFFECTS.md  (Englisch)    docs/EFFEKTE.md  (Deutsch)
// Die Dateien werden nie von Hand bearbeitet. Nach einer Änderung an den Effektlisten:
//   node scripts/effects-catalog.mjs           Dateien neu schreiben
//   node scripts/effects-catalog.mjs --check   nur prüfen, ob sie aktuell sind (Exit 1, wenn nicht)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { effectKind, KINDS } from '../src/library.js';
import { effectRisk } from '../src/games/pz-effects.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'config', f), 'utf8'));
const MOD_VERSION = (fs.readFileSync(path.join(ROOT, 'games/pz/mod/ChaosCore/42/mod.info'), 'utf8').match(/modversion=(.+)/) || [])[1]?.trim() || '?';

const T = {
  en: {
    file: 'EFFECTS.md', other: 'EFFEKTE.md', otherName: 'Deutsch',
    title: 'ChaosCore effect catalog',
    intro: (n) => `Every effect that ships with ChaosCore, ${n} in total. Generated from the built-in effect lists `
      + `(\`config/actions*.default.json\`, Zomboid mod ${MOD_VERSION}) by \`scripts/effects-catalog.mjs\`; do not edit by hand.`,
    note: 'Prices are the defaults for a medium channel. In the app you can change every price, text and cooldown, turn effects on '
      + 'or off, move effects between channel points and Bits, and build your own effects without code. Twitch allows 50 '
      + 'channel point rewards per channel, so only a selection is on by default; Bits have no such limit.',
    contents: 'Contents', pz: 'Project Zomboid', cs2: 'Counter-Strike 2',
    pzPoints: 'Channel points', pzBits: 'Bits ladder', pzHard: 'Hardcore (opt-in, Bits only)',
    cs2Points: 'Channel points', cs2Bits: 'Bits moments',
    pzIntro: 'Every effect either **♥ helps** or **☠ causes chaos**. "On" marks effects that are switched on in a new '
      + 'install ("core" for channel points, because of the 50-slot limit). The stream-check column says whether the '
      + 'stream check may run the effect on a real save (✓) or only in its own test world (test world), because the '
      + 'effect leaves lasting traces.',
    hardIntro: 'Off until you turn Hardcore on. Bits only, minimum price 5,000 Bits by default, with a countdown in the '
      + 'overlay and a cancel button for you.',
    cs2Intro: 'Sent into the focused CS2 window as simulated input through AutoHotkey. Effects marked "live" wait for '
      + 'a live round.',
    cols: ['Effect', 'Price', 'Type', 'What happens', 'On', 'Stream check'],
    colsCs: ['Effect', 'Price', 'Strength', 'What happens', 'On'],
    colsCsBits: ['Moment', 'Bits', 'What happens', 'On'],
    help: '♥ help', harm: '☠ chaos', yes: '✓', core: 'core', no: '–', testWorld: 'test world', live: 'live',
    pts: 'pts', bits: 'Bits', count: (n, on) => `${n} effects, ${on} on by default`,
    strength: { small: 'small', medium: 'medium', strong: 'strong' },
    back: '[↑ Contents](#contents)',
    readme: 'Back to the [README](../README.md).',
  },
  de: {
    file: 'EFFEKTE.md', other: 'EFFECTS.md', otherName: 'English',
    title: 'ChaosCore-Effektkatalog',
    intro: (n) => `Alle Effekte, die ChaosCore mitbringt, insgesamt ${n}. Erzeugt aus den eingebauten Effektlisten `
      + `(\`config/actions*.default.json\`, Zomboid-Mod ${MOD_VERSION}) mit \`scripts/effects-catalog.mjs\`; bitte nicht von Hand bearbeiten.`,
    note: 'Die Preise sind die Vorgaben für einen mittleren Kanal. In der App lässt sich jeder Preis, Text und Cooldown ändern, '
      + 'jeder Effekt ein- und ausschalten, zwischen Kanalpunkten und Bits verschieben, und eigene Effekte entstehen im '
      + 'Baukasten ohne Code. Twitch erlaubt 50 Kanalpunkte-Belohnungen pro Kanal, deshalb ist ab Werk nur eine Auswahl an; '
      + 'für Bits gibt es diese Grenze nicht.',
    contents: 'Inhalt', pz: 'Project Zomboid', cs2: 'Counter-Strike 2',
    pzPoints: 'Kanalpunkte', pzBits: 'Bits-Leiter', pzHard: 'Hardcore (nur auf Wunsch, nur Bits)',
    cs2Points: 'Kanalpunkte', cs2Bits: 'Bits-Momente',
    pzIntro: 'Jeder Effekt **♥ hilft** oder **☠ macht Chaos**. „An“ heißt: in einer neuen Installation eingeschaltet '
      + '(„Kern“ bei Kanalpunkten, wegen der 50-Plätze-Grenze). Die Spalte Stream-Check sagt, ob der Stream-Check den '
      + 'Effekt im echten Spielstand auslösen darf (✓) oder nur in einer eigenen Testwelt (Testwelt), weil der Effekt '
      + 'bleibende Spuren hinterlässt.',
    hardIntro: 'Aus, bis du Hardcore einschaltest. Nur für Bits, ab Werk mindestens 5.000 Bits, mit Countdown im Overlay '
      + 'und Abbrechen-Knopf für dich.',
    cs2Intro: 'Wird als simulierte Eingabe über AutoHotkey ins aktive CS2-Fenster geschickt. Effekte mit „live“ warten '
      + 'auf eine laufende Runde.',
    cols: ['Effekt', 'Preis', 'Art', 'Was passiert', 'An', 'Stream-Check'],
    colsCs: ['Effekt', 'Preis', 'Stärke', 'Was passiert', 'An'],
    colsCsBits: ['Moment', 'Bits', 'Was passiert', 'An'],
    help: '♥ Hilfe', harm: '☠ Chaos', yes: '✓', core: 'Kern', no: '–', testWorld: 'Testwelt', live: 'live',
    pts: 'Pkt.', bits: 'Bits', count: (n, on) => `${n} Effekte, davon ${on} ab Werk an`,
    strength: { small: 'klein', medium: 'mittel', strong: 'stark' },
    back: '[↑ Inhalt](#inhalt)',
    readme: 'Zurück zur [README](../README.de.md).',
  },
};

const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const num = (n, loc) => Number(n).toLocaleString(loc === 'en' ? 'en-US' : 'de-DE');
const on = (a) => a.enabled === true || a.enabled === 1;
const row = (cols) => `| ${cols.map(cell).join(' | ')} |`;
const table = (head, rows) => [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n');
const slug = (s) => s.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').trim().replace(/ /g, '-');

export function build(loc) {
  const t = T[loc];
  const en = loc === 'en';
  const title = (a) => (en ? a.title_en : a.title) || a.title;
  const what = (a) => (en ? a.prompt_en : a.prompt) || a.prompt || '';
  const pz = load('actions.pz.default.json').actions;
  const pzBitsAll = load('actions-bits.pz.default.json').actions;
  const pzBits = pzBitsAll.filter((a) => a.category !== 'hardcore');
  const pzHard = pzBitsAll.filter((a) => a.category === 'hardcore');
  const cs = load('actions.default.json').actions;
  const csBits = load('actions-bits.default.json').actions;
  const total = pz.length + pzBitsAll.length + cs.length + csBits.length;

  const dir = (a) => (a.direction === 'harm' ? t.harm : t.help);
  const check = (a) => (effectRisk(a.effect).undo ? t.yes : t.testWorld);
  const pzRow = (unit, coreMark) => (a) => [`**${title(a)}**`, `${num(a.cost, loc)} ${unit}`, dir(a), what(a),
    on(a) ? (coreMark && a.core ? t.core : t.yes) : t.no, check(a)];

  const kindName = Object.fromEntries(KINDS.map(([id, de, enName]) => [id, en ? enName : de]));
  const byKind = (list) => KINDS.map(([id]) => [id, list.filter((a) => effectKind(a) === id).sort((a, b) => a.cost - b.cost)])
    .filter(([, l]) => l.length);

  const out = [];
  out.push(`# ${t.title}`, '', `<sub>[${t.otherName}](${t.other})</sub>`, '', t.intro(num(total, loc)), '', t.note, '');
  const sections = [
    [t.pz, [[t.pzPoints, pz], [t.pzBits, pzBits], [t.pzHard, pzHard]]],
    [t.cs2, [[t.cs2Points, cs], [t.cs2Bits, csBits]]],
  ];
  out.push(`## ${t.contents}`, '');
  for (const [g, subs] of sections) {
    out.push(`- [${g}](#${slug(g)})`);
    for (const [s, list] of subs) out.push(`  - [${s}](#${slug(`${g} ${s}`)}) (${list.length})`);
  }
  out.push('');

  out.push(`## ${t.pz}`, '', t.pzIntro, '');
  for (const [name, list, unit, coreMark] of [[t.pzPoints, pz, t.pts, true], [t.pzBits, pzBits, t.bits, false]]) {
    out.push(`### ${t.pz} ${name}`, '', t.count(list.length, list.filter(on).length), '');
    for (const [kind, l] of byKind(list)) {
      out.push(`#### ${kindName[kind]} (${l.length})`, '', table(t.cols, l.map(pzRow(unit, coreMark))), '');
    }
    out.push(t.back, '');
  }
  out.push(`### ${t.pz} ${t.pzHard}`, '', t.hardIntro, '',
    table(t.cols.slice(0, 4), pzHard.sort((a, b) => a.cost - b.cost).map((a) => pzRow(t.bits, false)(a).slice(0, 4))), '', t.back, '');

  out.push(`## ${t.cs2}`, '', t.cs2Intro, '');
  out.push(`### ${t.cs2} ${t.cs2Points}`, '', t.count(cs.length, cs.filter(on).length), '');
  const order = { small: 0, medium: 1, strong: 2 };
  out.push(table(t.colsCs, [...cs].sort((a, b) => (order[a.category] ?? 9) - (order[b.category] ?? 9) || a.cost - b.cost)
    .map((a) => [`**${title(a)}**`, `${num(a.cost, loc)} ${t.pts}`, t.strength[a.category] || a.category,
      what(a) + ((a.requires || []).includes('live') ? ` (${t.live})` : ''), on(a) ? t.yes : t.no])), '', t.back, '');
  out.push(`### ${t.cs2} ${t.cs2Bits}`, '', t.count(csBits.length, csBits.filter(on).length), '');
  out.push(table(t.colsCsBits, [...csBits].sort((a, b) => a.cost - b.cost)
    .map((a) => [`**${title(a)}**`, num(a.cost, loc), what(a), on(a) ? t.yes : t.no])), '', t.back, '');
  out.push('---', '', t.readme, '');
  return out.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const checkOnly = process.argv.includes('--check');
  let stale = 0;
  for (const loc of ['en', 'de']) {
    const file = path.join(ROOT, 'docs', T[loc].file);
    const want = build(loc);
    const have = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (have === want) { console.log(`${T[loc].file}: aktuell`); continue; }
    if (checkOnly) { stale++; console.log(`${T[loc].file}: veraltet – node scripts/effects-catalog.mjs ausführen`); continue; }
    fs.writeFileSync(file, want);
    console.log(`${T[loc].file}: geschrieben`);
  }
  process.exit(stale ? 1 : 0);
}
