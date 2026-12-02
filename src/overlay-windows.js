// Einstellungen einzelner Overlay-Fenster: Verlauf, Zomboid-Statistik und Effekt-Banner.
// Alles wird hier geprüft (Dashboard, Schnittstelle, Presets) - ungültige Werte werden mit Grund abgelehnt.
// Gespeichert in cfg.overlay.historyOpts, cfg.overlay.pzStats und cfg.overlay.banner.

export const HISTORY_MAX = 30;

export const HISTORY_DEFAULTS = { time: true, effect: true, compact: false, fade: true, newest: true };

// Zomboid-Werte fürs Statistik-Fenster. scopes = in welcher Ansicht es den Wert gibt.
export const PZ_STAT_KEYS = {
  hours: ['session', 'season', 'figure'], help: ['session', 'season'], harm: ['session', 'season'],
  sent: ['session', 'season'], down: ['session', 'season'], gifts: ['session', 'season'], lc: ['session', 'season'],
  kills: ['session', 'season', 'figure'], deaths: ['session', 'season'], chaosDeaths: ['session', 'season'], mercy: ['session', 'season'],
  walked: ['session', 'season', 'figure'], driven: ['session', 'season', 'figure'], shots: ['session', 'season', 'figure'],
  hits: ['session', 'season', 'figure'], scratches: ['session', 'season', 'figure'], bites: ['session', 'season', 'figure'],
  hpLost: ['session', 'season', 'figure'], slept: ['session', 'season', 'figure'], xp: ['session', 'season', 'figure'],
  // 2.3: mehr Auswahl - Nahkampf, alle Wundarten, Level-Ups, Trefferquote, Gesamtstrecke, Tage, Live-Werte
  swings: ['session', 'season', 'figure'], cuts: ['session', 'season', 'figure'], bullets: ['session', 'season', 'figure'],
  fractures: ['session', 'season', 'figure'], burns: ['session', 'season', 'figure'], levels: ['session', 'season', 'figure'],
  accuracy: ['session', 'season', 'figure'], km: ['session', 'season', 'figure'], days: ['session', 'season', 'figure'],
  hp: ['session', 'season', 'figure'], near: ['session', 'season', 'figure'],
};
export const PZ_STATS_MAX = 10;
export const PZ_STATS_DEFAULTS = { scope: 'session', show: ['hours', 'sent', 'down', 'gifts', 'lc'], fatal: true };

// Effekt-Banner: Design, Animation, was gezeigt wird und wann
// card: eine Effekt-Karte (Name, Preis, Beschreibung) im Wechsel - z. B. rechts unter der Facecam
export const BANNER_DESIGNS = ['pages', 'ticker', 'spotlight', 'neon', 'arcade', 'minimal', 'card'];
export const BANNER_ANIMS = ['fade', 'slide', 'flip', 'pop', 'typewriter', 'glitch'];
export const BANNER_SORTS = ['price', 'priceDesc', 'random', 'title'];
export const BANNER_DIRS = ['all', 'help', 'harm'];
export const BANNER_DEFAULTS = {
  design: 'pages', anim: 'fade', speed: 3, sort: 'price', dir: 'all', maxCost: 0,
  show: 'always', showSec: 40, everyMin: 4, headline: '', highlight: true, hold: 8,
};
// Voreinstellungen: ein Klick, fertiger Look
export const BANNER_PRESETS = {
  news: { design: 'ticker', anim: 'slide', speed: 3, show: 'always', highlight: false, headline: '' },
  spotlight: { design: 'spotlight', anim: 'pop', hold: 6, show: 'always', highlight: true, headline: '' },
  neon: { design: 'neon', anim: 'flip', hold: 7, show: 'periodic', showSec: 45, everyMin: 3, highlight: true, headline: '' },
  arcade: { design: 'arcade', anim: 'typewriter', hold: 7, show: 'always', highlight: true, headline: '' },
  quiet: { design: 'minimal', anim: 'fade', hold: 10, show: 'always', highlight: false, headline: '' },
  shop: { design: 'pages', anim: 'slide', hold: 8, show: 'periodic', showSec: 60, everyMin: 5, highlight: true, headline: '' },
  card: { design: 'card', anim: 'slide', hold: 9, show: 'always', sort: 'random', highlight: false, headline: '' },
};

const bool = (v, name) => { if (typeof v !== 'boolean') throw new Error(`${name} muss an oder aus sein (true/false).`); return v; };
const int = (v, lo, hi, name) => { const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) throw new Error(`${name} muss eine ganze Zahl von ${lo} bis ${hi} sein.`); return n; };
const oneOf = (v, list, name) => { if (!list.includes(v)) throw new Error(`${name} muss eines davon sein: ${list.join(', ')}.`); return v; };

export function normalizeHistoryOpts(patch = {}, cur = HISTORY_DEFAULTS) {
  if (!patch || typeof patch !== 'object') throw new Error('Verlauf-Einstellungen fehlen.');
  const out = { ...HISTORY_DEFAULTS, ...cur };
  for (const k of Object.keys(patch)) {
    if (k === 'count') continue;
    if (!(k in HISTORY_DEFAULTS)) throw new Error(`Unbekannte Verlauf-Einstellung: ${String(k).slice(0, 30)}`);
    out[k] = bool(patch[k], `Verlauf: ${k}`);
  }
  return out;
}

export function normalizePzStats(patch = {}, cur = PZ_STATS_DEFAULTS) {
  if (!patch || typeof patch !== 'object') throw new Error('Statistik-Einstellungen fehlen.');
  const out = { ...PZ_STATS_DEFAULTS, ...cur, show: [...(cur.show || PZ_STATS_DEFAULTS.show)] };
  for (const k of Object.keys(patch)) if (!['scope', 'show', 'fatal'].includes(k)) throw new Error(`Unbekannte Statistik-Einstellung: ${String(k).slice(0, 30)}`);
  if (patch.scope !== undefined) out.scope = oneOf(patch.scope, ['session', 'season', 'figure'], 'Ansicht');
  if (patch.fatal !== undefined) out.fatal = bool(patch.fatal, '„Hat dich erwischt“');
  if (patch.show !== undefined) {
    if (!Array.isArray(patch.show) || patch.show.length < 1 || patch.show.length > PZ_STATS_MAX) throw new Error(`Statistik: 1 bis ${PZ_STATS_MAX} Werte auswählen.`);
    for (const k of patch.show) if (!PZ_STAT_KEYS[k]) throw new Error(`Unbekannter Statistik-Wert: ${String(k).slice(0, 30)}`);
    out.show = [...new Set(patch.show)];
  }
  const avail = out.show.filter((k) => PZ_STAT_KEYS[k].includes(out.scope));
  if (!avail.length) throw new Error('Keiner der gewählten Werte gibt es in dieser Ansicht (Figur kennt z. B. keine Geschenke).');
  return out;
}

export function normalizeBanner(patch = {}, cur = BANNER_DEFAULTS) {
  if (!patch || typeof patch !== 'object') throw new Error('Banner-Einstellungen fehlen.');
  let out = { ...BANNER_DEFAULTS, ...cur };
  if (patch.preset !== undefined) {
    const p = BANNER_PRESETS[patch.preset];
    if (!p) throw new Error(`Unbekannte Banner-Vorlage: ${String(patch.preset).slice(0, 30)}`);
    out = { ...out, ...p };
  }
  for (const k of Object.keys(patch)) {
    if (k === 'preset') continue;
    const v = patch[k];
    switch (k) {
      case 'design': out.design = oneOf(v, BANNER_DESIGNS, 'Design'); break;
      case 'anim': out.anim = oneOf(v, BANNER_ANIMS, 'Animation'); break;
      case 'speed': out.speed = int(v, 1, 5, 'Tempo'); break;
      case 'sort': out.sort = oneOf(v, BANNER_SORTS, 'Reihenfolge'); break;
      case 'dir': out.dir = oneOf(v, BANNER_DIRS, 'Auswahl'); break;
      case 'maxCost': out.maxCost = int(v, 0, 1000000, 'Höchstpreis'); break;
      case 'show': out.show = oneOf(v, ['always', 'periodic'], 'Anzeige'); break;
      case 'showSec': out.showSec = int(v, 10, 300, 'Anzeigedauer (Sek.)'); break;
      case 'everyMin': out.everyMin = int(v, 1, 30, 'Abstand (Min.)'); break;
      case 'hold': out.hold = int(v, 3, 30, 'Wechsel alle (Sek.)'); break;
      case 'highlight': out.highlight = bool(v, 'Angebot hervorheben'); break;
      case 'headline':
        if (typeof v !== 'string' || v.length > 30 || /[<>]/.test(v)) throw new Error('Überschrift: höchstens 30 Zeichen, ohne < und >.');
        out.headline = v.trim(); break;
      default: throw new Error(`Unbekannte Banner-Einstellung: ${String(k).slice(0, 30)}`);
    }
  }
  return out;
}

// Beim Laden: kaputte oder alte Werte still auf Standard
export function loadWindowOpts(ov) {
  const safe = (fn, v, def) => { try { return fn(v || {}, def); } catch { return { ...def }; } };
  ov.historyOpts = safe(normalizeHistoryOpts, ov.historyOpts && Object.fromEntries(Object.entries(ov.historyOpts).filter(([k]) => k in HISTORY_DEFAULTS)), HISTORY_DEFAULTS);
  ov.pzStats = safe(normalizePzStats, ov.pzStats, PZ_STATS_DEFAULTS);
  ov.banner = safe(normalizeBanner, ov.banner && Object.fromEntries(Object.entries(ov.banner).filter(([k]) => k in BANNER_DEFAULTS)), BANNER_DEFAULTS);
  const n = Math.round(Number(ov.historyCount));
  ov.historyCount = n >= 1 && n <= HISTORY_MAX ? n : 5;
}

// Ein Fenster ändern (Dashboard „Fenster“-Reiter, POST /api/overlay/window). Gibt die neuen Werte zurück.
export function applyWindowOpts(ov, id, patch) {
  if (id === 'history') {
    const next = normalizeHistoryOpts(patch, ov.historyOpts);
    let count = ov.historyCount;
    if (patch.count !== undefined) count = int(patch.count, 1, HISTORY_MAX, 'Verlauf: Einträge');
    ov.historyOpts = next; ov.historyCount = count;
    return { ...next, count };
  }
  if (id === 'pzStats') return (ov.pzStats = normalizePzStats(patch, ov.pzStats));
  if (id === 'banner') return (ov.banner = normalizeBanner(patch, ov.banner));
  throw new Error('Fenster muss history, pzStats oder banner sein.');
}
