// Automatische Chatbefehle: !wie, !effekte, !effekt <Name>, !figur, !akte und die Moderatorbefehle !cc.
// Nur Textbau und Erkennung, ohne Seiteneffekte - die Engine (engine-commands.js) führt aus.
// Twitch erlaubt höchstens 500 Zeichen pro Nachricht; alles hier bleibt darunter (MAX).
export const MAX = 480;

// Befehle mit deutschem und englischem Namen. Der Streamer kann jeden umbenennen oder abschalten (cfg.commands).
export const AUTO_COMMANDS = {
  how: { de: '!wie', en: '!how', label: 'Wie funktioniert das hier?', labelEn: 'How does this work?' },
  effects: { de: '!effekte', en: '!effects', label: 'Liste der Effekte nach Gruppen und Seiten', labelEn: 'List of effects by group and page' },
  effect: { de: '!effekt', en: '!effect', label: 'Ein Effekt im Detail, mit Abklingzeit', labelEn: 'One effect in detail, with cooldown' },
  figure: { de: '!figur', en: '!figure', label: 'Charakterkarte im Overlay', labelEn: 'Character card in the overlay' },
  file: { de: '!akte', en: '!file', label: 'Überlebensakte im Overlay', labelEn: 'Survival file in the overlay' },
  legend: { de: '!legende', en: '!legend', label: 'Titel und Geschichte eines Zuschauers (Lebensretter, Nemesis, …)', labelEn: 'A viewer\'s titles and story (lifesaver, nemesis, …)' },
};
export const MOD_TRIGGER = '!cc';

export const COMMANDS_DEFAULT = {
  enabled: Object.fromEntries(Object.keys(AUTO_COMMANDS).map((k) => [k, true])),
  names: {}, // eigener Name je Befehl, z. B. { how: '!hilfe' }
  cooldownSec: 20,
  mods: { level: 'standard' }, // off | standard | extended
};

const NAME_RE = /^![a-z0-9äöüß_-]{2,24}$/;
export function normalizeCommands(c) {
  const s = c && typeof c === 'object' && !Array.isArray(c) ? c : {};
  const en = s.enabled && typeof s.enabled === 'object' ? s.enabled : {};
  const names = {};
  for (const [k, v] of Object.entries(s.names || {})) if (AUTO_COMMANDS[k] && NAME_RE.test(String(v).toLowerCase()) && String(v).toLowerCase() !== MOD_TRIGGER) names[k] = String(v).toLowerCase();
  const cd = Math.round(Number(s.cooldownSec));
  return {
    enabled: Object.fromEntries(Object.keys(AUTO_COMMANDS).map((k) => [k, en[k] !== false])),
    names,
    cooldownSec: Number.isFinite(cd) ? Math.min(600, Math.max(5, cd)) : COMMANDS_DEFAULT.cooldownSec,
    mods: { level: ['off', 'standard', 'extended'].includes(s.mods?.level) ? s.mods.level : 'standard' },
  };
}

// Welcher automatische Befehl ist das? Eigener Name zuerst, dann deutscher und englischer Standard.
export function matchCommand(cfgCmds, trigger) {
  const c = cfgCmds || COMMANDS_DEFAULT;
  for (const [k, def] of Object.entries(AUTO_COMMANDS)) {
    if (c.enabled?.[k] === false) continue;
    const own = c.names?.[k];
    if (own ? trigger === own : (trigger === def.de || trigger === def.en)) return k;
  }
  return null;
}

const fmt = (n, loc) => Number(n).toLocaleString(loc === 'en' ? 'en-US' : 'de-DE');
const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Effekte nach Gruppe: help = Hilfe, harm = Chaos, bits = Bits
export function effectGroups(points = [], bits = []) {
  const on = (a) => a.enabled !== false && a.cost > 0 && !a.system && !a.hardcore;
  const pts = points.filter(on);
  return {
    help: pts.filter((a) => a.direction !== 'harm').sort((a, b) => a.cost - b.cost),
    harm: pts.filter((a) => a.direction === 'harm').sort((a, b) => a.cost - b.cost),
    bits: bits.filter(on).sort((a, b) => a.cost - b.cost),
  };
}

const GROUP_WORDS = { help: ['hilfe', 'help'], harm: ['chaos'], bits: ['bits'] };
const GROUP_NAME = { help: ['Hilfe', 'Help'], harm: ['Chaos', 'Chaos'], bits: ['Bits', 'Bits'] };

export function howText(loc, { game = 'Project Zomboid', names = {} } = {}) {
  const e = names.effects || (loc === 'en' ? '!effects' : '!effekte');
  return loc === 'en'
    ? `🎮 You play along here: redeem channel points or cheer Bits and the effect happens right away in ${game}. Help or chaos, you decide. List: ${e}`
    : `🎮 Hier spielt ihr mit: Kanalpunkte einlösen oder Bits cheeren, und der Effekt passiert sofort in ${game}. Hilfe oder Chaos, ihr entscheidet. Liste: ${e}`;
}

// !effekte            -> Übersicht der Gruppen
// !effekte chaos 2    -> Seite 2 der Gruppe Chaos
export function effectsText(groups, args, loc, names = {}) {
  const cmd = names.effects || (loc === 'en' ? '!effects' : '!effekte');
  const one = names.effect || (loc === 'en' ? '!effect' : '!effekt');
  const L = loc === 'en' ? 1 : 0;
  const want = norm(args[0]);
  const g = Object.keys(GROUP_WORDS).find((k) => GROUP_WORDS[k].includes(want));
  if (!g) {
    const parts = Object.entries(groups).filter(([, l]) => l.length).map(([k, l]) => `${GROUP_NAME[k][L]} ${loc === 'en' ? 'from' : 'ab'} ${fmt(l[0].cost, loc)}${k === 'bits' ? ' Bits' : ''} (${l.length})`);
    if (!parts.length) return loc === 'en' ? 'No effects are active right now.' : 'Gerade sind keine Effekte aktiv.';
    return `${parts.join(', ')}. ${loc === 'en' ? 'Details' : 'Details'}: ${one} Name · ${loc === 'en' ? 'Pages' : 'Seiten'}: ${cmd} ${Object.keys(groups).find((k) => groups[k].length) === 'harm' ? 'chaos' : GROUP_WORDS[Object.keys(groups).find((k) => groups[k].length)][0]} 2`;
  }
  const list = groups[g];
  if (!list.length) return loc === 'en' ? `No ${GROUP_NAME[g][1]} effects active.` : `Keine ${GROUP_NAME[g][0]}-Effekte aktiv.`;
  // Seiten so füllen, dass jede Nachricht unter MAX bleibt
  const pages = [];
  let cur = [];
  for (const a of list) {
    const item = a.input ? `${a.title}: ${a.input}` : `${a.title} ${fmt(a.cost, loc)}`; // Bits: gleich die genaue Eingabe
    if ([...cur, item].join(' · ').length > MAX - 60) { pages.push(cur); cur = []; }
    cur.push(item);
  }
  if (cur.length) pages.push(cur);
  const n = Math.min(pages.length, Math.max(1, Math.round(Number(args[1])) || 1));
  const more = n < pages.length ? ` · ${loc === 'en' ? 'more' : 'weiter'}: ${cmd} ${GROUP_WORDS[g][0]} ${n + 1}` : '';
  return `${GROUP_NAME[g][L]} (${n}/${pages.length}): ${pages[n - 1].join(' · ')}${more}`.slice(0, MAX);
}

// Bester Treffer für einen Namen (genau, Anfang, enthalten)
export function findEffect(list, query) {
  const q = norm(query);
  if (!q) return null;
  const all = list.map((a) => [a, norm(a.title)]);
  return (all.find(([, t]) => t === q) || all.find(([, t]) => t.startsWith(q)) || all.find(([, t]) => t.includes(q)))?.[0] || null;
}

export function effectText(a, { loc, bits = false, coolLeftMs = 0 } = {}) {
  if (!a) return null;
  const desc = (loc === 'en' ? a.prompt_en || a.prompt : a.prompt) || '';
  const price = `${fmt(a.cost, loc)} ${bits ? 'Bits' : (loc === 'en' ? 'points' : 'Punkte')}`;
  const cool = coolLeftMs > 0 ? ` ${loc === 'en' ? 'Cooling down, still' : 'Gerade in Abklingzeit, noch'} ${Math.floor(coolLeftMs / 60000)}:${String(Math.floor((coolLeftMs % 60000) / 1000)).padStart(2, '0')}.` : '';
  const how = bits ? (loc === 'en' ? ` Type in chat: ${a.input}` : ` In den Chat: ${a.input}`) : '';
  const head = `${a.title}, ${price}`, tail = `${cool}${how}`;
  const room = MAX - head.length - tail.length - 3; // die Anleitung soll nicht abgeschnitten werden, eher die Beschreibung
  const d = desc && room > 10 ? `: ${desc.length > room ? desc.slice(0, room - 1) + '…' : desc}` : '.';
  return `${head}${d}${tail}`.slice(0, MAX);
}

// ---------- Moderatorbefehle ----------
// Standard: pause, weiter, banner, reset, moment. Erweitert zusätzlich: erstatten, sperren, entsperren, rettung.
// Den Not-Aus behält nur der Streamer (nie per Chat).
export const MOD_ACTIONS = {
  pause: { level: 'standard', words: ['pause', 'stopp'] },
  resume: { level: 'standard', words: ['weiter', 'resume', 'go'] },
  banner: { level: 'standard', words: ['banner'] },
  reset: { level: 'standard', words: ['reset', 'zurück', 'zurueck'] },
  moment: { level: 'standard', words: ['moment', 'clip', 'mark'] },
  status: { level: 'standard', words: ['status', 'info', 'lage'] },
  refund: { level: 'extended', words: ['erstatten', 'refund'] },
  block: { level: 'extended', words: ['sperren', 'block'] },
  unblock: { level: 'extended', words: ['entsperren', 'unblock'] },
};

export function parseModCommand(text) {
  const parts = String(text || '').trim().split(/\s+/);
  if (parts[0]?.toLowerCase() !== MOD_TRIGGER) return null;
  const w = (parts[1] || '').toLowerCase();
  const action = Object.keys(MOD_ACTIONS).find((k) => MOD_ACTIONS[k].words.includes(w));
  return { action: action || null, args: parts.slice(2) };
}

export function modAllowed(level, action) {
  if (!action || level === 'off') return false;
  return MOD_ACTIONS[action].level === 'standard' || level === 'extended';
}
