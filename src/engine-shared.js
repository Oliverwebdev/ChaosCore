// Gemeinsame Helfer und Texte der Engine-Teile (engine.js, engine-bits.js, engine-goals.js, engine-specials.js).
import { TIME_SCALE } from './util.js';
import { isModEffect } from './games/pz-effects.js';

export const real = (ms) => ms * TIME_SCALE;

// Chat-Ankündigungen/Befehls-Antworten - bewusst zweisprachig von Hand
// statt über locale/*.json (das sind UI-Strings für die eigenen Fenster; Chat-Text ist wie die
// Aktionstexte eher Zuschauer-sichtbarer Inhalt, aber hier so kurz und spezifisch,
// dass eine eigene kleine Tabelle klarer ist als der _en-Mechanismus der Aktionsdateien).
// Ansagen mit eigenem Text (Community → Chat): Platzhalter je Ansage. Leer = eingebauter Text in der Sprache.
export const CUSTOM_TEXTS = { effect: ['user', 'effect'], chaosDeath: ['user', 'effect'], seasonEndingSoon: [], seasonWinner: ['name', 'chaos'] };
export const CUSTOM_TEXT_MAX = 300;
export function chatText(cfg, key, ...args) {
  const own = cfg.chat?.texts?.[key];
  if (CUSTOM_TEXTS[key] && typeof own === 'string' && own.trim()) {
    const names = CUSTOM_TEXTS[key];
    return own.replace(/\{(\w+)\}/g, (m, n) => (names.includes(n) ? String(args[names.indexOf(n)] ?? '') : m)).slice(0, 450);
  }
  return CHAT_TEXT[key][chatLocale(cfg)](...args);
}
export const CHAT_TEXT = {
  clipDone: { de: (u) => `🎬 ${u} hat den Moment geclippt - danke!`, en: (u) => `🎬 ${u} clipped the moment - thanks!` },
  clipRefund: { de: (u, r) => `🎬 ${u}, gerade geht kein Clip (${r}) - deine Punkte sind zurück.`, en: (u, r) => `🎬 ${u}, no clip possible right now (${r}) - your points are back.` },
  goldenKillPending: { de: (u) => `✨ ${u} hat den nächsten Kill gekauft - er wird golden!`, en: (u) => `✨ ${u} bought the next kill - it will be golden!` },
  goldenKill: { de: (u) => `✨ Goldener Kill für ${u}!`, en: (u) => `✨ Golden kill for ${u}!` },
  roundPending: { de: (u) => `✨ Die nächste Runde gehört ${u}.`, en: (u) => `✨ The next round belongs to ${u}.` },
  roundNamed: { de: (u, r) => `✨ Runde ${r} gehört ${u}!`, en: (u, r) => `✨ Round ${r} belongs to ${u}!` },
  voteOpen: {
    de: (opts, s) => `🏛️ Chaos-Parlament! Schreibt die Zahl in den Chat: ${opts.map((t, i) => `${i + 1} = ${t}`).join(' · ')} (${s} Sekunden)`,
    en: (opts, s) => `🏛️ Chaos Parliament! Type the number in chat: ${opts.map((t, i) => `${i + 1} = ${t}`).join(' · ')} (${s} seconds)`,
  },
  voteResult: { de: (t, n) => `🏛️ Das Parlament hat entschieden: ${t} (${n} Stimmen).`, en: (t, n) => `🏛️ Parliament has decided: ${t} (${n} votes).` },
  effect: { de: (u, t) => `🎲 ${u} hat „${t}“ ausgelöst!`, en: (u, t) => `🎲 ${u} triggered "${t}"!` },
  seasonEndingSoon: {
    de: () => '⏳ Die aktuelle Season endet bald - letzte Chance, Chaos-Punkte zu sammeln!',
    en: () => '⏳ The current season is ending soon - last chance to rack up Chaos points!',
  },
  seasonWinner: {
    de: (name, chaos) => `🏆 Season beendet! Sieger: ${name} mit ${chaos} Chaos-Punkten.`,
    en: (name, chaos) => `🏆 Season over! Winner: ${name} with ${chaos} Chaos points.`,
  },
  statsNone: { de: (u) => `@${u}: Noch keine Aktion ausgelöst.`, en: (u) => `@${u}: No actions triggered yet.` },
  stats: {
    de: (u, total, chaos, fav) => `@${u}: ${total} Aktionen ausgelöst, ${chaos} Chaos-Punkte gesammelt${fav ? `, Lieblings-Effekt: ${fav}` : ''}.`,
    en: (u, total, chaos, fav) => `@${u}: ${total} actions triggered, ${chaos} Chaos points collected${fav ? `, favorite effect: ${fav}` : ''}.`,
  },
  // Tod durch einen Zuschauer-Effekt (soll Lust auf mehr Chaos machen).
  chaosDeath: { de: (u, t) => `💀 Kurz nach „${t}“ von ${u} war es vorbei!`, en: (u, t) => `💀 Shortly after "${t}" from ${u} it was over!` },
  credit: {
    de: (u, what) => `💜 @${u}: ${what} bleiben dir gutgeschrieben und laufen später weiter.`,
    en: (u, what) => `💜 @${u}: ${what} stay credited to you and will run later.`,
  },
  failCounted: { de: (n) => `🤦 Fail gezählt (${n} in diesem Stream).`, en: (n) => `🤦 Fail counted (${n} this stream).` },
};
export const FAIL_TRIGGER = '!fail';
export const chatLocale = (cfg) => (cfg.server?.locale === 'en' ? 'en' : 'de');

// Rollendaten zwischenspeichern statt pro Einlösung live bei Twitch
// abzufragen (API-Limits!). 5 Minuten ist eine sinnvolle Aktualisierungsfrequenz - frisch genug,
// dass z. B. ein neues Abo zeitnah wirkt, aber kein API-Aufruf pro einzelner Einlösung.
export const ACCESS_CACHE_MS = 300000;

export function accessDeniedReason(access) {
  return { subscriber: 'Nur für Abonnenten', vip: 'Nur für VIPs', moderator: 'Nur für Moderatoren' }[access] || 'Zugriffsregel nicht erfüllt';
}

// Effekte, die echte Tasten drücken (effect.steps/effect.dynamic),
// MÜSSEN seriell über this.queue/this.current laufen - sonst drücken sich zwei Effekte gegenseitig
// ihre Tasten weg. Eine reine Overlay-Meldung ohne Tastendruck blockiert dagegen nichts im Spiel
// und braucht nicht auf dieselbe Warteschlange zu warten - die läuft über die "schnelle Spur"
// (runFast()), parallel zu einem gerade laufenden echten Spiel-Effekt.
export const isBitsItem = (i) => !!(i.bits || i.bitsMenu || i.creditId);
// "2:30 Min.", "3 Runden", "2×"
export function amountText(unit, remaining, loc) {
  const en = loc === 'en';
  if (unit === 'round') return en ? `${remaining} round(s)` : `${remaining} Runde(n)`;
  if (unit === 'once') return `${remaining}×`;
  const secs = Math.ceil(remaining / 1000);
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} ${en ? 'min' : 'Min.'}`;
}

// Trocken = nichts im Spiel auslösen: Dashboard-Testlauf "Trocken" oder Simulation "ohne Spiel".
export const isDry = (item) => !!(item.test?.dry || item.simDry);

// Bits-Stufe für einen Betrag, ohne Zufall:
// 1. Nennt die Cheer-Nachricht einen Effekt beim Namen ("Cheer500 Hubschrauber") und reicht der Betrag, kommt genau der.
// 2. Sonst die höchste erreichte Stufe in der gewünschten Richtung: "hilfe"/"help" bzw. "chaos" in der Nachricht,
//    ohne Wort die Richtung, die Bits laut Vorgabe haben (Chaos, bei "Kanalpunkte schaden" Hilfe).
//    Gibt es in dieser Richtung nichts Erreichbares, die höchste Stufe überhaupt.
const bitsNorm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\b[a-z]+\d+\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(); // Cheermotes wie "Cheer100" fallen weg
export function bitsWish(message, mode = 'all') {
  const msg = bitsNorm(message);
  const kw = /\b(hilfe|help|hilf|heal|rette?|rettung)\b/.test(msg) ? 'help' : /\b(chaos|harm|schaden|zombies?)\b/.test(msg) ? 'harm' : null;
  return { msg, direction: kw || (mode === 'points-harm' ? 'help' : 'harm'), keyword: !!kw };
}
export function pickBitsTier(list, bits, message = '', mode = 'all') {
  const cands = list.filter((a) => a.enabled && a.cost <= bits);
  if (!cands.length) return null;
  const wish = bitsWish(message, mode);
  if (wish.msg) {
    const padded = ` ${wish.msg} `;
    let named = null, len = 0;
    for (const a of cands) {
      const t = bitsNorm(a.title);
      if (t.length < 4 || !padded.includes(` ${t} `)) continue;
      if (t.length > len || (t.length === len && a.cost > named.cost)) { named = a; len = t.length; }
    }
    if (named) return named;
  }
  const fits = cands.filter((a) => !a.direction || a.direction === wish.direction);
  const pool = fits.length ? fits : cands;
  const top = Math.max(...pool.map((a) => a.cost));
  const atTop = pool.filter((a) => a.cost === top);
  return atTop.find((a) => a.direction === wish.direction) || atTop[0];
}

export function isOverlayOnly(action) {
  const eff = action.effect || {};
  if (action.scene) return false; // Szenen brauchen die Warteschlange (Vorwarnung, Nachwirkung, Aufräumen)
  return !(eff.steps?.length || eff.variants?.length) && !eff.dynamic && !isModEffect(eff); // Spiel-Mod: läuft durch die Warteschlange
}

// Goldene Bits-Momente (2.0): laufen neben der Warteschlange und drücken keine Tasten.
export const GOLDEN = new Set(['goldenKill', 'roundName', 'goldenFrame']);
export const isGolden = (action) => GOLDEN.has(action?.effect?.dynamic);
// Stimmen im Chat-Parlament: "1", "!1", "#1" ...
export const VOTE_RE = /^[!#]?([1-9])$/;
export const PARLIAMENT_DEFAULT = ['wasd_invert', 'mouse_invert', 'pistol_only'];

// Eigene Farbe/Cooldown einer Aktion gehen vor die Werte ihrer Stufe.
export const withOverrides = (action, cat) => (cat && (action.color || action.cooldownSec != null)
  ? { ...cat, ...(action.color ? { color: action.color } : {}), ...(action.cooldownSec != null ? { cooldownSec: action.cooldownSec } : {}) } : cat);
export const coolKey = (action) => (action.cooldownSec != null ? `a:${action.id}` : action.category);
