// Streamer-Einstellungen aus dem Dashboard: Ziele, Pausen, Modus-Sperre, Highlights, OBS, Uploads, Chat, Tasten, Spiele.
// Aus config.js ausgelagert; config.js reicht alles weiter, Aufrufer importieren wie bisher aus config.js.

import { normalizeAi } from './ai-settings.js';
import { normalizeSituation } from './situation.js';
import { normalizeRescue } from './rescue.js';
import { normalizeItemStories } from './item-stories.js';
import { CUSTOM_TEXTS, CUSTOM_TEXT_MAX } from './engine-shared.js';
import { normalizeBitsMenu } from './bits-menu.js';
import { getProfile, isKnownProfile, profileIds } from './games/index.js';
import { normalizeHardcore } from './games/pz-effects.js';
import { normalizeCustomTitles, normalizeHighlights } from './highlights.js';
import { CRITICAL_KEY_NAMES, criticalGroup } from './keys.js';
import { normalizeLocalClips } from './local-clips.js';
import { normalizeStreamEvents } from './stream-events.js';
import { checkProgramTarget, normalizeObs, normalizeSystem } from './system-config.js';
import { normalizeUploads } from './upload-settings.js';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { CHAT_MAX_COMMANDS, CHAT_STATS_TRIGGER, DEFAULTS, HOTKEY_FIELDS, HOTKEY_LABEL, HOTKEY_RE, saveConfig, validatePortable } from './config.js';
import { loadActions, loadBitsActions } from './config-actions.js';

export function applyBitsCredit(cfg, patch) {
  for (const k of ['autoResume', 'announce']) if (patch && typeof patch[k] === 'boolean') cfg.bitsCredit[k] = patch[k];
  saveConfig(cfg);
  return cfg.bitsCredit;
}

export function applyBitsMenu(cfg, patch) {
  const next = { ...cfg.bitsMenu };
  for (const k of ['enabled', 'bitsPerMinute', 'maxMinutes', 'maxPerStream', 'noKeyword', 'items', 'custom', 'challenge', 'pot']) if (patch && patch[k] !== undefined) next[k] = patch[k];
  cfg.bitsMenu = normalizeBitsMenu(next);
  saveConfig(cfg);
  return cfg.bitsMenu;
}

export function applyUpdateChannel(cfg, channel) {
  if (!['auto', 'stable', 'beta'].includes(channel)) throw new Error('Update-Kanal muss "auto", "stable" oder "beta" sein.');
  cfg.updates = { ...(cfg.updates || {}), channel };
  saveConfig(cfg);
  return cfg.updates;
}

// ---------- Community-Ziel ----------
// Bewusst EINE Schwelle mindestens, mehrere möglich - jede mit eigenem Namen/Wert/Aktion. Ersetzt
// das gesamte Objekt (wie bei applyOverlayConfig), weil das Dashboard immer den vollständigen
// aktuellen Stand mitschickt.
const GOAL_MAX_THRESHOLDS = 5;

export function applyCommunityGoal(cfg, patch) {
  const name = String(patch?.name ?? cfg.communityGoal.name).trim().slice(0, 40) || 'Community-Ziel';
  if (patch?.basis !== undefined && !['points', 'bits', 'both'].includes(patch.basis)) {
    throw new Error('Grundlage muss "points", "bits" oder "both" sein.');
  }
  const basis = patch?.basis !== undefined ? patch.basis : cfg.communityGoal.basis;
  const rawThresholds = Array.isArray(patch?.thresholds) ? patch.thresholds : cfg.communityGoal.thresholds;
  if (!rawThresholds.length) throw new Error('Mindestens eine Schwelle nötig.');
  if (rawThresholds.length > GOAL_MAX_THRESHOLDS) throw new Error(`Maximal ${GOAL_MAX_THRESHOLDS} Schwellen.`);
  // Bekannte Aktions-IDs (Kanalpunkte UND Bits) - eine Schwelle darf eine feste Aktion aus BEIDEN
  // Pools wählen, nicht nur Kanalpunkte.
  const knownActionIds = new Set();
  try { for (const a of loadActions(cfg.game.profile).list) knownActionIds.add(a.id); } catch { /* dann eben leer */ }
  try { for (const a of loadBitsActions().list) knownActionIds.add(a.id); } catch { /* egal */ }
  const seenIds = new Set();
  const thresholds = rawThresholds.map((t, i) => {
    const id = String(t.id || '').trim().slice(0, 30) || `stufe${i + 1}`;
    if (seenIds.has(id)) throw new Error(`Schwellen-ID "${id}" kommt doppelt vor.`);
    seenIds.add(id);
    const tName = String(t.name || '').trim().slice(0, 40) || `Stufe ${i + 1}`;
    const value = Math.round(Number(t.value));
    if (!(value >= 1 && value <= 100000)) throw new Error(`Schwelle "${tName}": Wert muss zwischen 1 und 100000 liegen.`);
    const actionId = t.actionId ? String(t.actionId) : null;
    if (actionId && !knownActionIds.has(actionId)) throw new Error(`Schwelle "${tName}": unbekannte Aktion "${actionId}".`);
    const reward = ['effect', 'salvo', 'honor'].includes(t.reward) ? t.reward : 'effect';
    const salvoDir = ['help', 'harm'].includes(t.salvoDir) ? t.salvoDir : null;
    return { id, name: tName, value, actionId, ...(reward !== 'effect' ? { reward } : {}), ...(salvoDir ? { salvoDir } : {}) };
  }).sort((a, b) => a.value - b.value);
  // Ziel-Art (engine-goals.js): chaos (Standard), together, sprint, tug
  const kindIn = patch?.kind !== undefined ? patch.kind : (cfg.communityGoal.kind || 'chaos');
  if (!['chaos', 'together', 'sprint', 'tug'].includes(kindIn)) throw new Error('Ziel-Art muss chaos, together, sprint oder tug sein.');
  const windowMin = Math.max(1, Math.min(120, Math.round(Number(patch?.windowMin ?? cfg.communityGoal.windowMin ?? 10)) || 10));
  cfg.communityGoal = { name, basis, thresholds, ...(kindIn !== 'chaos' ? { kind: kindIn } : {}), ...(kindIn === 'sprint' ? { windowMin } : {}) };
  saveConfig(cfg);
  return cfg.communityGoal;
}

export const AUTO_IDLE_MAX_WHITELIST = 20;

// "Auto-Lebendig" - an/aus, Ruhezeit und eine eigene, begrenzte
// Whitelist (nie der volle Aktions-Pool). Jede Whitelist-ID muss eine bekannte, aktuell
// existierende Aktion sein (Kanalpunkte ODER Bits) - unbekannte IDs werden abgelehnt statt
// stillschweigend ignoriert, damit im Dashboard kein Eintrag "verschwindet", ohne dass der
// Streamer das merkt.
export function applyAutoIdle(cfg, patch) {
  const enabled = !!patch?.enabled;
  const idleSec = Math.round(Number(patch?.idleSec ?? cfg.autoIdle.idleSec));
  if (!(idleSec >= 30 && idleSec <= 3600)) throw new Error('Ruhezeit muss zwischen 30 und 3600 Sekunden liegen.');
  const rawWhitelist = Array.isArray(patch?.whitelist) ? patch.whitelist : cfg.autoIdle.whitelist;
  if (rawWhitelist.length > AUTO_IDLE_MAX_WHITELIST) throw new Error(`Maximal ${AUTO_IDLE_MAX_WHITELIST} Aktionen in der Whitelist.`);
  const knownActionIds = new Set();
  try { for (const a of loadActions(cfg.game.profile).list) knownActionIds.add(a.id); } catch { /* dann eben leer */ }
  try { for (const a of loadBitsActions().list) knownActionIds.add(a.id); } catch { /* egal */ }
  const whitelist = [...new Set(rawWhitelist.map((id) => String(id)))];
  for (const id of whitelist) {
    if (!knownActionIds.has(id)) throw new Error(`Whitelist: unbekannte Aktion "${id}".`);
  }
  cfg.autoIdle = { enabled, idleSec, whitelist };
  saveConfig(cfg);
  return cfg.autoIdle;
}

// Warteschlangen-Länge und Voll-Politik aus dem Dashboard übernehmen.
// maxQueue betrifft nur echte Tasten-/Spiel-Effekte (die "schnelle Spur" für reine Overlay-
// Meldungen ohne Tastendruck braucht keine Warteschlangen-Länge, siehe engine.js: isOverlayOnly()).
// Bekannte CS2-Modi (map.mode im Spielzustand) - für die Auswahl im Dashboard.
export const CS2_MODES = ['casual', 'competitive', 'premier', 'scrimcomp2v2', 'deathmatch', 'gungameprogressive', 'gungametrbomb', 'custom'];

export function normalizeModeLock(m) {
  const v = m && typeof m === 'object' ? m : DEFAULTS.modeLock;
  const blocked = Array.isArray(v.blocked) ? v.blocked : DEFAULTS.modeLock.blocked;
  if (blocked.some((x) => typeof x !== 'string' || !/^[a-z0-9_]{1,32}$/.test(x))) throw new Error('Spielmodi: nur kurze Namen wie "competitive".');
  return { enabled: v.enabled !== false, blocked: [...new Set(blocked)].slice(0, 20) };
}

export function applyModeLock(cfg, patch) {
  cfg.modeLock = normalizeModeLock({ ...cfg.modeLock, ...(patch || {}) });
  saveConfig(cfg);
  return cfg.modeLock;
}

export function applyHighlights(cfg, patch) {
  if (patch?.customTitles !== undefined) normalizeCustomTitles(patch.customTitles); // wirft bei falschem Platzhalter
  cfg.highlights = normalizeHighlights({ ...cfg.highlights, ...(patch || {}), types: { ...cfg.highlights.types, ...(patch?.types || {}) } });
  saveConfig(cfg);
  return cfg.highlights;
}

export function applyStreamEvents(cfg, patch) {
  const next = { ...cfg.events };
  for (const [k, v] of Object.entries(patch || {})) if (next[k] && v && typeof v === 'object') next[k] = { ...next[k], ...v };
  cfg.events = normalizeStreamEvents(next, cfg.events); // ungültige Werte: der bisherige bleibt
  saveConfig(cfg);
  return cfg.events;
}

export function applyObs(cfg, patch) {
  cfg.obs = normalizeObs({ ...cfg.obs, ...(patch || {}) });
  saveConfig(cfg);
  return cfg.obs;
}

export function applyLocalClips(cfg, patch) {
  const p = patch || {};
  for (const k of ['folder', 'ffmpeg']) {
    if (p[k] && !path.isAbsolute(String(p[k]).trim())) throw new Error(k === 'folder' ? 'Bitte einen vollständigen Ordnerpfad angeben (z. B. D:\\Clips)' : 'Bitte den vollständigen Pfad zu ffmpeg.exe angeben');
  }
  if (p.ffmpeg && !fs.existsSync(String(p.ffmpeg).trim())) throw new Error('ffmpeg nicht gefunden');
  if (p.logoPath) {
    const l = String(p.logoPath).trim();
    if (!path.isAbsolute(l) || !/\.(png|jpe?g|webp)$/i.test(l)) throw new Error('Logo: bitte den vollständigen Pfad zu einer PNG-, JPG- oder WebP-Datei angeben');
    if (!fs.existsSync(l)) throw new Error('Logo-Datei nicht gefunden');
  }
  cfg.localClips = normalizeLocalClips({ ...cfg.localClips, ...p });
  saveConfig(cfg);
  return cfg.localClips;
}

// KI-Assistent: Uploads-Texte an/aus, Ton, Sprache (Schlüssel liegt getrennt, siehe ai.js).
export function applyAi(cfg, patch) {
  // Anbieter, Adresse und Fähigkeiten ändern sich nur über "Verbinden" (ai.js), nicht hier.
  const p = patch && typeof patch === 'object' ? patch : {};
  const allowed = Object.fromEntries(['analyze', 'apply', 'uploads', 'maxPerStream', 'tone', 'lang', 'model', 'texts'].filter((k) => p[k] !== undefined).map((k) => [k, p[k]]));
  if (allowed.texts !== undefined) allowed.texts = { ...(cfg.ai.texts || {}), ...(allowed.texts && typeof allowed.texts === 'object' ? allowed.texts : {}) };
  cfg.ai = normalizeAi({ ...cfg.ai, ...allowed });
  saveConfig(cfg);
  return cfg.ai;
}

// Uploads (YouTube/TikTok): Zeitpunkt, Grenzen, YouTube-Sichtbarkeit und Texte.
export function applyUploads(cfg, patch) {
  const p = patch && typeof patch === 'object' ? patch : {};
  cfg.uploads = normalizeUploads({ ...cfg.uploads, ...p, youtube: { ...cfg.uploads.youtube, ...(p.youtube || {}) }, tiktok: { ...cfg.uploads.tiktok, ...(p.tiktok || {}) } });
  saveConfig(cfg);
  return cfg.uploads;
}

// System-Aktionen: Freischaltung, Bestätigung, Verknüpfungen (Effekt -> Aktion) und Programmliste.
export function applySystem(cfg, patch) {
  const p = patch || {};
  const next = structuredClone(cfg.system);
  if (p.enabled !== undefined) next.enabled = p.enabled === true;
  if (p.confirm !== undefined) next.confirm = p.confirm !== false;
  if (p.program) { // hinzufügen/ändern
    const { target } = checkProgramTarget(p.program.target);
    const id = p.program.id && /^[\w-]{1,40}$/.test(p.program.id) ? p.program.id : `p${Date.now().toString(36)}`;
    const prog = { id, name: String(p.program.name || '').slice(0, 40) || path.basename(target), target, args: String(p.program.args || ''), profile: p.program.profile || null };
    if (prog.profile && !isKnownProfile(prog.profile)) throw new Error('Unbekanntes Spiel-Profil');
    next.programs = [...next.programs.filter((x) => x.id !== id), prog];
    if (next.programs.length > 20) throw new Error('Höchstens 20 Programme');
  }
  if (p.removeProgram) {
    next.programs = next.programs.filter((x) => x.id !== p.removeProgram);
    for (const [k, l] of Object.entries(next.links)) if (l.kind === 'game' && l.programId === p.removeProgram) delete next.links[k];
  }
  if (p.link) {
    const { actionId, ...link } = p.link;
    if (!/^[\w.-]{1,64}$/.test(String(actionId))) throw new Error('Unbekannter Effekt');
    if (link.kind === null || link.kind === 'none') delete next.links[actionId];
    else {
      const probe = normalizeSystem({ ...next, links: { [actionId]: link } }, { profiles: profileIds() });
      if (!probe.links[actionId]) throw new Error('Bitte alle Felder der System-Aktion ausfüllen');
      next.links[actionId] = probe.links[actionId];
    }
  }
  cfg.system = normalizeSystem(next, { profiles: profileIds() });
  saveConfig(cfg);
  return cfg.system;
}

export function setViewerBlocked(cfg, { id, name, blocked }) {
  id = String(id || '');
  if (!id || id.length > 64 || id === 'anon') throw new Error('Unbekannter Zuschauer.');
  const list = cfg.viewers.blocked.filter((v) => v.id !== id);
  if (blocked) {
    if (list.length >= 500) throw new Error('Die Sperrliste ist voll (500).');
    list.push({ id, name: String(name || '').slice(0, 40) });
  }
  cfg.viewers.blocked = list;
  saveConfig(cfg);
  return cfg.viewers.blocked;
}

// Helfer gegen Chaos: zwei Gemeinschaftskonten. Jeder gelaufene Effekt mit Richtung zählt einen Punkt für
// seine Seite - Kanalpunkte und Bits zählen gleich (Geld kauft hier keinen Vorsprung). Haben die Helfer
// genug gesammelt, schwächen sie den nächsten Chaos-Effekt ab (Stärke "sanft") und geben die Punkte aus.
// Ab Werk aus, damit sich für bestehende Streams nichts ändert.
export const FACTIONS_DEFAULT = Object.freeze({ enabled: false, softenCost: 3 });
export function normalizeFactions(f) {
  const enabled = !!f?.enabled;
  const softenCost = Math.round(Number(f?.softenCost ?? FACTIONS_DEFAULT.softenCost));
  if (!(softenCost >= 1 && softenCost <= 20)) throw new Error('Die Helfer brauchen 1 bis 20 Punkte, um einen Chaos-Effekt abzuschwächen.');
  return { enabled, softenCost };
}
export function applyFactions(cfg, patch) {
  cfg.factions = normalizeFactions({ ...cfg.factions, ...(patch || {}) });
  saveConfig(cfg);
  return cfg.factions;
}

export function normalizeBitsPriority(p) {
  const v = { ...DEFAULTS.bitsPriority, ...(p && typeof p === 'object' ? p : {}) };
  const maxInRow = Math.round(Number(v.maxInRow));
  if (!(maxInRow >= 1 && maxInRow <= 10)) throw new Error('Bits hintereinander: 1 bis 10.');
  const maxWaitSec = Math.round(Number(v.maxWaitSec));
  if (!(maxWaitSec >= 30 && maxWaitSec <= 1800)) throw new Error('Längste Wartezeit für Kanalpunkte: 30 bis 1800 Sekunden.');
  return { enabled: v.enabled !== false, maxInRow, maxWaitSec };
}

export function applyQueuePolicy(cfg, patch) {
  const maxQueue = Math.round(Number(patch?.maxQueue ?? cfg.engine.maxQueue));
  if (!(maxQueue >= 1 && maxQueue <= 50)) throw new Error('Warteschlangen-Länge muss zwischen 1 und 50 liegen.');
  const queueWaitSec = Math.round(Number(patch?.queueWaitSec ?? cfg.engine.queueWaitSec));
  if (!(queueWaitSec >= 0 && queueWaitSec <= 120)) throw new Error('Wartezeit muss zwischen 0 und 120 Sekunden liegen (0 = sofort erstatten).');
  const bitsPriority = patch?.bitsPriority ? normalizeBitsPriority({ ...cfg.bitsPriority, ...patch.bitsPriority }) : cfg.bitsPriority;
  Object.assign(cfg.engine, { maxQueue, queueWaitSec });
  cfg.bitsPriority = bitsPriority;
  saveConfig(cfg);
  return cfg.engine;
}

// season.lengthDays war bisher nur per Hand in
// data/config.json änderbar - jetzt über das Dashboard. Wirkt SOFORT auch auf die laufende Season
// (ihr Enddatum verschiebt sich entsprechend) - server.js aktualisiert direkt danach die
// zwischengespeicherte Anzeige (engine.refreshSeasonLength()), damit das Dashboard nicht das alte
// Enddatum zeigt.
export function applySeasonConfig(cfg, patch) {
  const lengthDays = Math.round(Number(patch?.lengthDays ?? cfg.season.lengthDays));
  if (!(lengthDays >= 1 && lengthDays <= 90)) throw new Error('Season-Dauer muss zwischen 1 und 90 Tagen liegen.');
  cfg.season.lengthDays = lengthDays;
  saveConfig(cfg);
  return cfg.season;
}

// ---------- Chat-Befehle & Chat-Ankündigungen ----------

// Nur die vier An/Aus-Schalter und die Abklingzeit - die Befehlsliste selbst hat eigene,
// dedizierte Funktionen unten (add/remove/toggle), damit ein einzelner Befehl ändern nicht
// versehentlich die ganze Liste überschreiben kann (anders als bei den Schaltern hier, wo ein
// "voller" Patch unproblematisch ist).
// Session-Stats-Einstellungen aus dem Dashboard.
export const STATS_SHOW_KEYS = ['kills', 'deaths', 'kd', 'fails', 'deathsChaos', 'deathsNatural', 'killsUnderChaos',
  'roundsWon', 'roundsLost', 'matchesWon', 'matchesLost', 'bestStreak'];
export function normalizeStats(st) {
  const win = Number(st.chaosWindowSec);
  if (!(win >= 0 && win <= 30)) throw new Error('Chaos-Zeitfenster muss zwischen 0 und 30 Sekunden liegen.');
  const streak = Math.round(Number(st.streakMin));
  if (!(streak >= 2 && streak <= 10)) throw new Error('Kill-Serie muss zwischen 2 und 10 liegen.');
  const failCd = Number(st.failCooldownSec);
  if (!(failCd >= 0 && failCd <= 60)) throw new Error('Fail-Sperre muss zwischen 0 und 60 Sekunden liegen.');
  if (!Array.isArray(st.show) || st.show.some((k) => !STATS_SHOW_KEYS.includes(k))) throw new Error(`stats.show darf nur enthalten: ${STATS_SHOW_KEYS.join(', ')}.`);
  if (!Array.isArray(st.excludeModes) || st.excludeModes.some((m) => typeof m !== 'string' || !/^[a-z0-9_]{1,32}$/.test(m))) throw new Error('stats.excludeModes: nur kurze Modus-Namen wie "deathmatch".');
  if (!['unknown', 'dark', 'light'].includes(st.overlayTheme)) throw new Error('stats.overlayTheme muss "unknown", "dark" oder "light" sein.');
  const ov = st.overlay && typeof st.overlay === 'object' ? st.overlay : {};
  return { enabled: !!st.enabled, autoStream: !!st.autoStream, chaosWindowSec: Math.round(win * 10) / 10, streakMin: streak,
    excludeModes: [...new Set(st.excludeModes)], show: [...new Set(st.show)], failCommand: !!st.failCommand, failCooldownSec: failCd,
    announceChaosDeath: !!st.announceChaosDeath, overlayTheme: st.overlayTheme,
    overlay: { bar: ov.bar !== false, split: ov.split !== false, torture: ov.torture !== false, popups: ov.popups !== false } };
}
// Project Zomboid: Balance und Spielordner (Dashboard)
export function applyPz(cfg, patch) {
  const p = patch && typeof patch === 'object' ? patch : {};
  if (p.balance !== undefined) {
    if (!['gentle', 'balanced', 'hard'].includes(p.balance)) throw new Error('Unbekanntes Balance-Modell');
    cfg.pz.balance = p.balance;
  }
  if (p.mercy !== undefined) cfg.pz.mercy = p.mercy !== false; // Gnadenregel aus = schwerer
  if (p.hardcore !== undefined) cfg.pz.hardcore = normalizeHardcore({ ...cfg.pz.hardcore, ...p.hardcore });
  if (p.overlayLite !== undefined) cfg.pz.overlayLite = p.overlayLite === true;
  if (p.rescue !== undefined) cfg.pz.rescue = normalizeRescue(p.rescue, cfg.pz.rescue); // Rettungsaufruf
  if (p.itemStories !== undefined) cfg.pz.itemStories = normalizeItemStories(p.itemStories, cfg.pz.itemStories, true); // Gegenstände mit Geschichte
  if (p.situation !== undefined) cfg.pz.situation = normalizeSituation(p.situation, cfg.pz.situation); // Lagebild
  if (p.pzDir !== undefined) {
    const d = String(p.pzDir || '').trim();
    if (d && (!path.isAbsolute(d) || d.length > 260)) throw new Error('Bitte den vollständigen Pfad zum Zomboid-Ordner angeben (z. B. C:\\Users\\Name\\Zomboid).');
    cfg.pz.pzDir = d;
  }
  saveConfig(cfg);
  return cfg.pz;
}

// Hotkeys im Dashboard ändern (siehe HOTKEY_* oben).
export function applyHotkeys(cfg, patch) {
  const next = { ...cfg.bridge };
  for (const k of HOTKEY_FIELDS) {
    if (!patch || patch[k] === undefined) continue;
    const v = String(patch[k] ?? '').trim();
    if (v === '' && k === 'panicHotkey') throw new Error('Der Not-Aus-Hotkey darf nicht leer sein.');
    if (v !== '' && !HOTKEY_RE.test(v)) throw new Error(`${HOTKEY_LABEL[k]}-Hotkey ist ungültig (z. B. ^!End für Strg+Alt+Ende, leer = aus).`);
    next[k] = v;
  }
  const seen = new Map();
  for (const k of HOTKEY_FIELDS) {
    const v = (next[k] || '').toLowerCase();
    if (!v) continue;
    if (seen.has(v)) throw new Error(`${HOTKEY_LABEL[k]}- und ${HOTKEY_LABEL[seen.get(v)]}-Hotkey dürfen nicht gleich sein.`);
    seen.set(v, k);
  }
  for (const k of HOTKEY_FIELDS) cfg.bridge[k] = next[k] || '';
  saveConfig(cfg);
  return Object.fromEntries(HOTKEY_FIELDS.map((k) => [k, cfg.bridge[k]]));
}

export function applyStatsConfig(cfg, patch) {
  const allowed = ['enabled', 'autoStream', 'chaosWindowSec', 'streakMin', 'excludeModes', 'show', 'failCommand', 'failCooldownSec', 'announceChaosDeath', 'overlayTheme'];
  const next = { ...cfg.stats, overlay: { ...cfg.stats.overlay } };
  for (const k of allowed) if (patch && patch[k] !== undefined) next[k] = patch[k];
  if (patch?.overlay && typeof patch.overlay === 'object') for (const k of ['bar', 'split', 'torture', 'popups']) if (patch.overlay[k] !== undefined) next.overlay[k] = !!patch.overlay[k];
  const stats = normalizeStats(next);
  if (patch && patch.failHotkey !== undefined) {
    const k = String(patch.failHotkey || '').trim();
    if (k !== '' && !/^[\^!+#]*[A-Za-z0-9]+$/.test(k)) throw new Error('Fail-Hotkey ist ungültig (z. B. ^!f für Strg+Alt+F, leer = aus).');
    if (k && k.toLowerCase() === cfg.bridge.panicHotkey.toLowerCase()) throw new Error('Fail-Hotkey und Not-Aus-Hotkey dürfen nicht gleich sein.');
    if (k && [cfg.bridge.pauseHotkey, cfg.bridge.skipHotkey].some((x) => x && x.toLowerCase() === k.toLowerCase())) throw new Error('Der Fail-Hotkey ist schon für Pause oder Überspringen vergeben.');
    cfg.bridge.failHotkey = k;
  }
  cfg.stats = stats;
  saveConfig(cfg);
  return cfg.stats;
}

// Eigene Texte für die Chat-Ansagen: nur bekannte Ansagen, einzeilig, ohne Steuerzeichen. Leer = eingebauter Text.
export function normalizeChatTexts(texts) {
  if (texts === null) return {};
  if (!texts || typeof texts !== 'object' || Array.isArray(texts)) throw new Error('texts muss ein Objekt sein.');
  const out = {};
  for (const [k, v] of Object.entries(texts)) {
    if (!CUSTOM_TEXTS[k]) throw new Error(`Unbekannte Chat-Ansage: ${String(k).slice(0, 30)}`);
    const t = String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
    if (t.length > CUSTOM_TEXT_MAX) throw new Error(`Chat-Text ist zu lang (höchstens ${CUSTOM_TEXT_MAX} Zeichen).`);
    if (t) out[k] = t;
  }
  return out;
}
export function applyChatSettings(cfg, patch) {
  const cooldownSec = Math.round(Number(patch?.cooldownSec ?? cfg.chat.cooldownSec));
  if (!(cooldownSec >= 0 && cooldownSec <= 300)) throw new Error('Abklingzeit muss zwischen 0 und 300 Sekunden liegen.');
  cfg.chat = {
    ...cfg.chat,
    enabled: !!(patch?.enabled ?? cfg.chat.enabled),
    announceEffect: !!(patch?.announceEffect ?? cfg.chat.announceEffect),
    announceSeasonEndingSoon: !!(patch?.announceSeasonEndingSoon ?? cfg.chat.announceSeasonEndingSoon),
    announceSeasonWinner: !!(patch?.announceSeasonWinner ?? cfg.chat.announceSeasonWinner),
    cooldownSec,
    texts: patch?.texts !== undefined ? normalizeChatTexts(patch.texts) : (cfg.chat.texts || {}),
  };
  saveConfig(cfg);
  return cfg.chat;
}

function normalizeChatTrigger(trigger) {
  const t = String(trigger || '').trim().toLowerCase();
  if (!t) throw new Error('Ein Trigger-Wort wird gebraucht (z. B. "!discord").');
  if (t.length > 30) throw new Error('Trigger-Wort darf höchstens 30 Zeichen lang sein.');
  if (/\s/.test(t)) throw new Error('Trigger-Wort darf keine Leerzeichen enthalten (sonst würde es im Chat nie exakt passen).');
  if (t === CHAT_STATS_TRIGGER) throw new Error(`"${CHAT_STATS_TRIGGER}" ist der fest eingebaute Statistik-Befehl und kann nicht überschrieben werden.`);
  return t;
}

// Statische Befehle: Text-Trigger -> fester Text als Antwort, ohne Logik/Variablen/Moderations-
// rechte.
export function addChatCommand(cfg, { trigger, response }) {
  if (cfg.chat.commands.length >= CHAT_MAX_COMMANDS) throw new Error(`Maximal ${CHAT_MAX_COMMANDS} Chat-Befehle.`);
  const t = normalizeChatTrigger(trigger);
  if (cfg.chat.commands.some((c) => c.trigger === t)) throw new Error(`Der Trigger "${t}" existiert schon.`);
  const r = String(response || '').trim().slice(0, 450);
  if (!r) throw new Error('Die Antwort darf nicht leer sein.');
  const cmd = { id: crypto.randomUUID(), trigger: t, response: r, enabled: true };
  cfg.chat.commands.push(cmd);
  saveConfig(cfg);
  return cmd;
}

export function removeChatCommand(cfg, id) {
  const before = cfg.chat.commands.length;
  cfg.chat.commands = cfg.chat.commands.filter((c) => c.id !== id);
  if (cfg.chat.commands.length === before) throw new Error('Chat-Befehl nicht gefunden.');
  saveConfig(cfg);
}

export function setChatCommandEnabled(cfg, id, enabled) {
  const c = cfg.chat.commands.find((c) => c.id === id);
  if (!c) throw new Error('Chat-Befehl nicht gefunden.');
  c.enabled = !!enabled;
  saveConfig(cfg);
  return c;
}

// Welche kritischen Tasten der Nutzer lokal freigegeben hat - in der Form, die steps.js erwartet.
// Jede Prüfung und jede Ausführung LOKALER Aktionen benutzt genau diese Funktion.
export function keyPolicy(cfg) {
  return { critical: cfg.input?.criticalKeys || [] };
}

// Welche kritischen Tasten stecken in der eigenen Tastenbelegung, ohne dass der Nutzer dazu schon
// ja oder nein gesagt hat? Für jede davon fragt das Dashboard einmal nach. Solange die
// Antwort aussteht, gilt die Taste als NICHT freigegeben - Aktionen, die sie brauchen, sind
// deaktiviert und zeigen den Grund.
// Rückgabe: [{ group: 'Alt', bindings: [{ name: 'walk', key: 'LAlt' }] }]
export function pendingCriticalKeys(cfg) {
  const byGroup = new Map();
  for (const [name, key] of Object.entries(cfg.keys || {})) {
    const group = criticalGroup(key);
    if (!group || cfg.input.criticalKeys.includes(group) || cfg.input.criticalDeclined.includes(group)) continue;
    if (!byGroup.has(group)) byGroup.set(group, []);
    byGroup.get(group).push({ name, key: String(key) });
  }
  return [...byGroup].map(([group, bindings]) => ({ group, bindings }));
}

// Kritische Tasten ausdrücklich freigeben oder die Freigabe zurücknehmen.
// keys: vollständige neue Liste der freigegebenen Gruppen (z. B. ['Enter', 'Alt']).
// declined (optional): Gruppen, deren Nachfrage mit "nein" beantwortet wurde.
export function applyCriticalKeys(cfg, keys, declined) {
  const bad = (list) => !Array.isArray(list) || list.some((k) => !CRITICAL_KEY_NAMES.includes(k));
  if (bad(keys) || (declined !== undefined && bad(declined))) {
    throw new Error(`Unbekannte Taste. Freigebbar sind: ${CRITICAL_KEY_NAMES.join(', ')}.`);
  }
  cfg.input.criticalKeys = [...new Set(keys)];
  const nextDeclined = declined !== undefined ? [...cfg.input.criticalDeclined, ...declined] : cfg.input.criticalDeclined;
  cfg.input.criticalDeclined = [...new Set(nextDeclined)].filter((k) => !cfg.input.criticalKeys.includes(k));
  saveConfig(cfg);
  return cfg.input.criticalKeys;
}

// Zwei Ebenen: eine für jedes Profil gleiche Syntax-Prüfung (gültiger AHK-Tastenname), plus die
// profil-eigenen Zusatzregeln aus src/games/index.js (bisher nur CS2s Nummernblock-Zwang).
export function validateKeys(keys, profileId = 'cs2') {
  for (const [name, value] of Object.entries(keys)) {
    if (!/^[A-Za-z0-9]{1,20}$/.test(String(value))) {
      throw new Error(`Ungültige Taste "${value}" für "${name}" (nur Buchstaben/Ziffern, z. B. Shift, LCtrl, q, 1).`);
    }
  }
  getProfile(profileId).extraKeyCheck(keys);
}

// Spiel-Profil wechseln (Dashboard: schneller Profil-Wechsel).
// Ergänzt NUR fehlende Tasten aus der Profil-Vorlage - eine schon vom Streamer angepasste Taste
// bleibt unangetastet, auch wenn derselbe Tastenname in beiden Profilen vorkommt.
// Verantwortung als Produktmerkmal: die eine, generelle
// Zustimmung beim Setup deckt jedes Spiel-Profil gleich ab - kein zweites Nachfragen beim Wechsel.
// Liste der gestreamten Spiele: nur bekannte, ohne Doppelte, nie leer, das aktive immer dabei.
export function normalizeGames(list, active) {
  const out = [...new Set((Array.isArray(list) ? list : []).map(String).filter(isKnownProfile))];
  if (active && !out.includes(active)) out.unshift(active);
  return out.length ? out : ['cs2'];
}

// "Welche Spiele streamst du?" (Einrichtung/Dashboard). Ist das aktive Spiel nicht mehr dabei, wird
// das erste der Liste aktiv - das eigentliche Umschalten (Belohnungen usw.) macht game-switch.js.
export function applyGames(cfg, list) {
  const wanted = [...new Set((Array.isArray(list) ? list : []).map(String))];
  const bad = wanted.filter((g) => !isKnownProfile(g));
  if (bad.length) throw new Error(`Unbekanntes Spiel: ${bad.join(', ')}`);
  if (!wanted.length) throw new Error('Wähle mindestens ein Spiel.');
  cfg.game.games = wanted;
  saveConfig(cfg);
  return { games: cfg.game.games, needsSwitch: !wanted.includes(cfg.game.profile) ? wanted[0] : null };
}

export function applyGameProfile(cfg, profileId) {
  if (!isKnownProfile(profileId)) throw new Error(`Unbekanntes Spiel-Profil: "${profileId}". Erlaubt: ${profileIds().join(', ')}.`);
  const profile = getProfile(profileId);
  const defaults = profile.keyDefaults;
  for (const [name, value] of Object.entries(defaults)) {
    if (!(name in cfg.keys)) cfg.keys[name] = value;
  }
  cfg.game.profile = profileId;
  cfg.game.games = normalizeGames(cfg.game.games, profileId);
  validatePortable(cfg);
  saveConfig(cfg);
  return cfg;
}
