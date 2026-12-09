// Overlay beschreiben und anordnen - für das Dashboard und für Helfer (z. B. ein KI-Assistent mit
// Desktop-Zugriff), die das OBS-Layout bauen sollen. GET /api/overlay/describe liefert alles, was man dafür
// wissen muss: Fenster mit Zweck, Position, ungefährer Größe, Einzel-URL, die Anzeigen des Spiels, die nicht
// verdeckt werden sollten, und die fertigen Vorlagen. POST /api/overlay/arrange setzt Layout, sichtbare
// Fenster und Optionen in einem Schritt. Anleitung: docs/OBS-LAYOUT.md.
import { LAYOUT_PANELS, OPT_IN_PANELS } from './config.js';
import { PZ_STAT_KEYS, BANNER_DESIGNS, BANNER_ANIMS, BANNER_SORTS, BANNER_DIRS, HISTORY_MAX } from './overlay-windows.js';

export const CANVAS = { width: 1920, height: 1080 };

// Ungefähre Größe in Pixeln bei 1920 x 1080 (gleich wie PANEL_SIZE im Dashboard)
export const PANEL_SIZE = { chaos: [300, 72], queue: [300, 220], history: [300, 190], hall: [300, 170], effect: [420, 110], season: [300, 200], stats: [380, 150], bits: [420, 120], banner: [1080, 80], hud: [300, 230], chatbox: [360, 200], situation: [300, 90] };

export const DEFAULT_LAYOUT = { chaos: { x: 1.2, y: 39 }, history: { x: 1.2, y: 48 }, stats: { x: 1.2, y: 70 }, queue: { x: 82.3, y: 21 }, season: { x: 82.3, y: 44 }, hall: { x: 82.3, y: 66 }, effect: { x: 23, y: 86 }, bits: { x: 56, y: 86 }, banner: { x: 21.9, y: 92.4 }, hud: { x: 1.2, y: 6 }, chatbox: { x: 60, y: 6 }, situation: { x: 40, y: 2 } };
export const PZ_DEFAULT_LAYOUT = { ...DEFAULT_LAYOUT, hud: { x: 3.2, y: 2 }, chaos: { x: 3.2, y: 26 }, history: { x: 3.2, y: 35 }, stats: { x: 3.2, y: 56 }, queue: { x: 81.5, y: 12 }, season: { x: 81.5, y: 35 }, hall: { x: 81.5, y: 56 }, effect: { x: 24, y: 70 }, bits: { x: 56, y: 70 }, banner: { x: 21.9, y: 83 }, chatbox: { x: 60, y: 2 }, situation: { x: 81.5, y: 2 } };

const PANEL_INFO = {
  chaos: { de: ['Chaos-Meter', 'Füllt sich mit jedem Effekt; bei Zomboid „Hilfe gegen Chaos“.'], en: ['Chaos meter', 'Fills with every effect; in Zomboid "help vs. chaos".'], when: 'always' },
  queue: { de: ['Warteschlange', 'Die nächsten Effekte. Nur sichtbar, wenn etwas wartet.'], en: ['Queue', 'The next effects. Only visible while something waits.'], when: 'queue' },
  history: { de: ['Verlauf', 'Die letzten Effekte mit Namen (Anzahl einstellbar, 1–15).'], en: ['History', 'The latest effects with names (count adjustable, 1–15).'], when: 'after first effect' },
  hall: { de: ['Top & Contract', 'Top-Einlöser (heute/gesamt im Wechsel), bei Zomboid Helfer und Chaosstifter, dazu der Daily Contract.'], en: ['Top & contract', 'Top redeemers (today/all time), in Zomboid helpers and troublemakers, plus the daily contract.'], when: 'always' },
  effect: { de: ['Aktiver Effekt', 'Der gerade laufende Effekt mit Restzeit. Nur während ein Effekt läuft.'], en: ['Active effect', 'The running effect with time left. Only while an effect runs.'], when: 'effect running' },
  season: { de: ['Season-Ranking', 'Bestenliste der Season. Nur mit laufender Season.'], en: ['Season ranking', 'Season leaderboard. Only with a running season.'], when: 'season' },
  stats: { de: ['Statistik', 'CS2: Kills, Tode, Chaos-Tode. Zomboid: Überlebt, Zombies, Geschenke, Letzte Chance. Als Zeile oder Spalte.'], en: ['Stats', 'CS2: kills, deaths, chaos deaths. Zomboid: survived, zombies, gifts, last chance. As a row or a column.'], when: 'stats on' },
  bits: { de: ['Bits-Bühne', 'Bits-Momente, Topf, Mutprobe in Gold. Nur wenn jemand Bits gibt.'], en: ['Bits stage', 'Bits moments, pot, dare in gold. Only when someone cheers.'], when: 'bits' },
  hud: { de: ['Spieler-HUD', 'Live-Werte der Figur aus Project Zomboid: Leben, Waffe, Zustände, Wunden, Infektion. Wenig dauerhaft, viel bei Bedarf. Muss eingeschaltet werden.'], en: ['Player HUD', 'Live values of the Project Zomboid character: health, weapon, moodles, wounds, infection. Little permanent, more on demand. Off until turned on.'], when: 'Zomboid (when on)' },
  chatbox: { de: ['Chat', 'Die letzten Chatnachrichten; Befehle und Bots ausgeblendet, gelöschte verschwinden auch hier. Muss eingeschaltet werden.'], en: ['Chat', 'The latest chat messages; commands and bots hidden, deleted ones vanish here too. Off until turned on.'], when: 'chat (when on)' },
  situation: { de: ['Lagebild', 'Wie brenzlig es für die Figur gerade ist (ruhig, angespannt, kritisch) mit höchstens drei Gründen. Nur Project Zomboid, muss eingeschaltet werden.'], en: ['Situation', 'How dangerous it is for the character right now (calm, tense, critical) with up to three reasons. Project Zomboid only, off until turned on.'], when: 'game data (when on)' },
  banner: { de: ['Effekt-Banner', 'Laufband mit den einlösbaren Effekten und Preisen (Kanalpunkte und Bits). Muss eingeschaltet werden.'], en: ['Effect banner', 'Ticker with the redeemable effects and prices (channel points and Bits). Off until turned on.'], when: 'always (when on)' },
};

// Anzeigen des Spiels in Prozent der Bildfläche (x, y, Breite, Höhe) - gleich wie im Dashboard-Editor
export const HUD_ZONES = {
  cs2: [['radar', 0.8, 1.5, 15, 27], ['money', 0.8, 31, 10, 6], ['round', 41, 0.8, 18, 6.5], ['killfeed', 76, 2, 23, 16], ['health', 0.8, 88, 20, 10.5], ['ammo', 80, 88, 19, 10.5]],
  pz: [['sidebar', 0, 12, 2.4, 40], ['clock', 85, 0.6, 14.4, 8], ['moodles', 97.6, 10, 2.4, 44], ['hotbar', 33, 91, 34, 8.5], ['center', 40, 36, 20, 28]],
};

// Fertige Anordnungen. layout fehlt = Standardplatz. visible = welche Fenster an sind.
export const PRESETS = {
  standard: {
    de: 'Standard: alles an den Rändern, Spiel-Anzeigen frei', en: 'Standard: everything at the edges, game HUD free',
    visible: ['chaos', 'queue', 'history', 'hall', 'effect', 'season', 'stats', 'bits'], layout: {}, options: { statsLayout: 'row' },
  },
  'banner-stats': {
    de: 'Banner unten mit den Effekten, Statistik als Spalte rechts', en: 'Effect banner at the bottom, stats as a column on the right',
    visible: ['chaos', 'queue', 'history', 'effect', 'stats', 'bits', 'banner'],
    layout: { chaos: { x: 1.2, y: 39 }, history: { x: 1.2, y: 48 }, queue: { x: 82.3, y: 21 }, stats: { x: 84.5, y: 44 }, effect: { x: 23, y: 80 }, bits: { x: 56, y: 80 }, banner: { x: 21.9, y: 92.4 } },
    pz: { chaos: { x: 3.2, y: 26 }, history: { x: 3.2, y: 35 }, queue: { x: 81.5, y: 12 }, effect: { x: 24, y: 70 }, bits: { x: 56, y: 70 }, banner: { x: 21.9, y: 83 }, stats: { x: 84.5, y: 56 } },
    options: { statsLayout: 'column' },
  },
  minimal: {
    de: 'Schlicht: nur Chaos-Meter, aktiver Effekt und Bits', en: 'Minimal: chaos meter, active effect and Bits only',
    visible: ['chaos', 'effect', 'bits'], layout: {}, options: { statsLayout: 'row' },
  },
};

const pick = (o, locale) => o[locale === 'en' ? 'en' : 'de'];

export function presetLayout(id, game) {
  const p = PRESETS[id];
  if (!p) throw new Error(`Unbekannte Vorlage: ${String(id).slice(0, 30)}`);
  return { visible: [...p.visible], layout: { ...p.layout, ...(game === 'pz' ? p.pz || {} : {}) }, options: { ...p.options } };
}

export function visibleWindows(ov = {}) {
  const hidden = new Set(ov.hidden || []), optIn = new Set(ov.optIn || []);
  return [...LAYOUT_PANELS, ...OPT_IN_PANELS].filter((id) => (OPT_IN_PANELS.includes(id) ? optIn.has(id) : true) && !hidden.has(id));
}

export function describeOverlay(cfg, { base = '', locale = 'de' } = {}) {
  const game = cfg.game?.profile === 'pz' ? 'pz' : 'cs2';
  const ov = cfg.overlay || {};
  const defaults = game === 'pz' ? PZ_DEFAULT_LAYOUT : DEFAULT_LAYOUT;
  const vis = new Set(visibleWindows(ov));
  const windows = [...LAYOUT_PANELS, ...OPT_IN_PANELS].map((id) => {
    const pos = ov.layout?.[id] || defaults[id];
    const k = pos.scale || 1;
    const [w, h] = PANEL_SIZE[id];
    const [label, purpose] = pick(PANEL_INFO[id], locale);
    return {
      id, label, purpose, shownWhen: PANEL_INFO[id].when, visible: vis.has(id), optIn: OPT_IN_PANELS.includes(id),
      position: { x: pos.x, y: pos.y, scale: k, custom: !!ov.layout?.[id] },
      px: { x: Math.round((pos.x / 100) * CANVAS.width), y: Math.round((pos.y / 100) * CANVAS.height), width: Math.round(w * k), height: Math.round(h * k) },
      url: `${base}/overlay?only=${id}`,
    };
  });
  return {
    canvas: CANVAS, game, units: 'x/y in percent of 1920x1080, top-left anchored; scale 0.5-2',
    overlayUrl: `${base}/overlay`, demoUrl: `${base}/overlay?demo=1`,
    windows,
    options: { historyCount: ov.historyCount, topCount: ov.topCount, topMode: ov.topMode, statsLayout: ov.statsLayout || 'row', bannerMode: ov.bannerMode || 'both', autoStack: ov.autoStack !== false, reduceFlash: !!ov.reduceFlash },
    windowSettings: {
      history: { count: ov.historyCount, ...ov.historyOpts, choices: { count: `1-${HISTORY_MAX}`, time: 'bool (Zeit „vor 3 Min“)', effect: 'bool (Effektname)', compact: 'bool (eine Zeile je Eintrag)', fade: 'bool (ältere Einträge blasser)', newest: 'bool (neuester Eintrag hervorgehoben)' } },
      pzStats: { ...ov.pzStats, choices: { scope: 'session|season|figure', show: Object.entries(PZ_STAT_KEYS).map(([k, sc]) => `${k} (${sc.join('/')})`), fatal: 'bool (Hat dich erwischt)', limit: '1-8 Werte' } },
      banner: { ...ov.banner, choices: { design: BANNER_DESIGNS, anim: BANNER_ANIMS, speed: '1-5', sort: BANNER_SORTS, dir: BANNER_DIRS, maxCost: '0 = alle', show: 'always|periodic', showSec: '10-300', everyMin: '1-30', hold: '3-30 Sek. je Seite', headline: 'Text, max. 30', moment: 'bool (Passt-gerade-Moment)', momentChaos: 'bool (Moment auch für Chaos-Effekte)' } },
    },
    hudZones: HUD_ZONES[game].map(([id, x, y, w, h]) => ({ id, x, y, w, h })),
    presets: Object.entries(PRESETS).map(([id, p]) => ({ id, label: pick(p, locale), visible: p.visible })),
    api: {
      describe: 'GET /api/overlay/describe',
      arrange: 'POST /api/overlay/arrange {preset?, layout?: {id: {x, y, scale?}}, visible?: [ids], options?: {historyCount, statsLayout: row|column, bannerMode: both|points|bits, autoStack}}',
      window: 'POST /api/overlay/window {id: history|pzStats|banner, set: {...}} – settings of one window, see windowSettings.choices (also as arrange {windows: {history: {...}, banner: {...}}})',
      demo: 'POST /api/overlay/demo {on: true|false, minutes?: 1-30} – sample data in every window while arranging',
      obsSources: 'POST /api/obs/overlay-sources {mode: "single"|"split", scene?} – creates/updates browser sources in OBS (needs OBS connected)',
    },
  };
}
