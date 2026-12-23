// Bits-Auswahl: EINE Regel für Anzeige und Ausführung.
// Jede Stelle, die Zuschauern sagt, was sie schreiben sollen (Overlay-Banner, Zuschauer-Seite, !effekt, Dashboard),
// bekommt den Text aus bitsInput()/bitsOffers(); jede Stelle, die einen Cheer auswertet (echter Cheer, Simulation,
// Vorschau), fragt resolveBits(). Der Rundlauf (angezeigter Text -> genau diese ID) ist in test/unit-bits-select.mjs geprüft.
//
// Reihenfolge:
//   1. Kurzcode "#bandage": stabil, hängt nur an der ID (nicht an Titel, Preis oder Sprache).
//   2. Effektname im Text ("Cheer500 Hubschrauber"), längster Treffer zuerst.
//   3. Nur der Betrag: höchste erreichte Stufe der gewünschten Richtung ("hilfe"/"chaos").
// Wer einen Effekt ausdrücklich nennt (1 oder 2), bekommt nie einen anderen: ist er aus, pausiert, unbekannt oder
// reicht der Betrag nicht, meldet resolveBits "blocked" mit Grund, und der Cheer wird ein offener Fall (engine-bits.js).
import { menuEntries } from './bits-menu.js';

const strip = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const words = (s) => s.replace(/[^a-z0-9]+/g, ' ').trim();
const norm = (s) => words(strip(s));
// Cheermotes wie "Cheer100" fallen weg
const normMessage = (s) => words(strip(s).replace(/(^|\s)[a-z]+\d+(?=\s|$)/g, ' '));

// ---------- Kurzcodes ----------
const flat = (id) => String(id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function shortCode(id) {
  const s = String(id || '').toLowerCase();
  const own = /^(?:bits_)?custom_(.+)$/.exec(s); // eigene Effekte: ID ist zufällig, fünf Zeichen reichen
  if (own) return `c${flat(own[1]).slice(0, 5)}`;
  return flat(s.replace(/^(?:pz_)?bits_|^pz_/, '')) || flat(s);
}
// id -> Kurzcode, eindeutig über die ganze Liste (auch ausgeschaltete Effekte behalten ihren Code)
export function bitsCodes(list) {
  const seen = new Map();
  for (const a of list) { const c = shortCode(a.id); seen.set(c, (seen.get(c) || 0) + 1); }
  return new Map(list.map((a) => { const c = shortCode(a.id); return [a.id, seen.get(c) > 1 ? flat(a.id) : c]; }));
}
const CODE_RE = /(?:^|\s)#([\p{L}\p{N}_-]{1,60})/u;

// Was ein Zuschauer schreiben muss, um genau diesen Effekt zu bekommen
export const bitsInput = (action, list) => `Cheer${action.cost} #${bitsCodes(list).get(action.id)}`;

// Was Bits gerade auslösen können, mit genauer Eingabe. Ist das Bits-Menü an, gilt nur das Menü (engine-bits.js: onCheer).
// Hardcore wird nie beworben. held: Set mit "bits:<id>" (vom Stream-Check pausiert)
export function bitsOffers({ list = [], held = null, menu = null, actionsById = null, menuTitle = (id) => id } = {}) {
  if (menu?.enabled) {
    return menuEntries(menu, actionsById).map((e) => ({
      id: e.key, menu: true, keyword: e.keyword, cost: e.price, unit: e.unit, input: `Cheer${e.price} ${e.keyword}`,
      title: e.kind === 'action' ? (actionsById?.get(e.id)?.title || e.id) : menuTitle(e.id), action: e.kind === 'action' ? actionsById?.get(e.id) || null : null,
    }));
  }
  const codes = bitsCodes(list);
  return list.filter((a) => a.enabled !== false && a.cost > 0 && !a.hardcore && !held?.has(`bits:${a.id}`))
    .map((a) => ({ id: a.id, title: a.title, cost: a.cost, input: `Cheer${a.cost} #${codes.get(a.id)}`, action: a }));
}

// ---------- Auswahl ----------
export function bitsWish(message, mode = 'all') {
  const msg = normMessage(message);
  const kw = /\b(hilfe|help|hilf|heal|rette?|rettung)\b/.test(msg) ? 'help' : /\b(chaos|harm|schaden|zombies?)\b/.test(msg) ? 'harm' : null;
  return { msg, direction: kw || (mode === 'points-harm' ? 'help' : 'harm'), keyword: !!kw };
}

// Ergebnis: { action, by: 'code'|'title'|'amount', wanted, blocked }
//   action   was läuft (null = nichts)
//   wanted   ausdrücklich genannter Effekt (auch wenn er nicht laufen kann)
//   blocked  null | 'unknown_code' | 'off' | 'held' | 'cost'   (nur bei ausdrücklicher Nennung)
export function resolveBits(list, bits, message = '', { mode = 'all', held = null } = {}) {
  const why = (a) => (!a.enabled ? 'off' : held?.has(`bits:${a.id}`) ? 'held' : a.cost > bits ? 'cost' : null);
  const named = (a, by) => { const blocked = why(a); return { action: blocked ? null : a, by, wanted: a, blocked }; };

  const code = CODE_RE.exec(String(message || ''));
  if (code) {
    const c = flat(strip(code[1]));
    const codes = bitsCodes(list);
    const hit = list.find((a) => codes.get(a.id) === c);
    return hit ? named(hit, 'code') : { action: null, by: 'code', wanted: null, blocked: 'unknown_code' };
  }

  const wish = bitsWish(message, mode);
  if (wish.msg) {
    const padded = ` ${norm(message)} `; // ungekürzt: Titel wie "Level5" sehen aus wie Cheermotes
    let best = null, len = 0;
    for (const a of list) {
      const t = norm(a.title);
      // Kurze Titel ("Saw") zählen nur, wenn sonst nichts in der Nachricht steht - als Wort im Satz sind sie zu häufig
      if (!t || (t.length < 4 ? wish.msg !== t : !padded.includes(` ${t} `))) continue;
      // Gleicher Name mehrfach: der verfügbare gewinnt, sonst der teurere
      const better = !best || t.length > len || (t.length === len && (!!why(best) !== !!why(a) ? !why(a) : a.cost > best.cost));
      if (better) { best = a; len = t.length; }
    }
    if (best) return named(best, 'title');
  }

  const cands = list.filter((a) => !why(a));
  if (!cands.length) return { action: null, by: 'amount', wanted: null, blocked: null };
  const fits = cands.filter((a) => !a.direction || a.direction === wish.direction);
  const pool = fits.length ? fits : cands;
  const top = Math.max(...pool.map((a) => a.cost));
  const atTop = pool.filter((a) => a.cost === top);
  return { action: atTop.find((a) => a.direction === wish.direction) || atTop[0], by: 'amount', wanted: null, blocked: null };
}
export const pickBitsTier = (list, bits, message = '', mode = 'all') => resolveBits(list, bits, message, { mode }).action;

// Kurzer Grund für Protokoll, Chat und Vorschau
export function bitsBlockText(r, bits, loc = 'de') {
  const en = loc === 'en';
  const t = r.wanted?.title;
  switch (r.blocked) {
    case 'unknown_code': return en ? 'This code does not exist' : 'Diesen Code gibt es nicht';
    case 'off': return en ? `"${t}" is switched off right now` : `„${t}“ ist gerade ausgeschaltet`;
    case 'held': return en ? `"${t}" is paused right now` : `„${t}“ ist gerade pausiert`;
    case 'cost': return en ? `"${t}" costs ${r.wanted.cost} Bits, not ${bits}` : `„${t}“ kostet ${r.wanted.cost} Bits, nicht ${bits}`;
    case 'broken': return en ? `"${t}" cannot run with the current settings` : `„${t}“ geht mit den aktuellen Einstellungen nicht`;
    case 'cap': return en ? 'The limit for this stream is reached' : 'Die Obergrenze für diesen Stream ist erreicht';
    default: return '';
  }
}
