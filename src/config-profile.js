// Profil und Presets: exportieren, Vorschau, importieren.
// Aus config.js ausgelagert; config.js reicht alles weiter, Aufrufer importieren wie bisher aus config.js.

import { writeFileAtomic, writeJsonAtomic } from './atomic-file.js';
import { getProfile, isKnownProfile } from './games/index.js';
import { classifyKey, criticalGroup } from './keys.js';
import { HISTORY_MAX } from './overlay-windows.js';
import { compile } from './steps.js';
import { actionsFileProblem } from './validate.js';
import fs from 'node:fs';
import { UPLOADS_DIR, actionsDefaultFile, actionsFile, readJson, saveConfig, validatePortable } from './config.js';
import { loadActions } from './config-actions.js';
import { checkOverlayAsset, normalizeHidden, normalizeLayout, normalizeStyles, overlayAssetFile, readOverlayAsset } from './config-overlay.js';

// ---------- Profil exportieren/importieren (Dashboard: Personalisierung übertragen/sichern) ----------
// Bewusst NICHT enthalten: Twitch-Zugangsdaten, Server-Host/Port/Tokens, CS2-Ordnerpfad —
// das ist kontospezifisch bzw. maschinenspezifisch und würde beim Import auf einem anderen
// Rechner/Kanal sowieso nicht (sicher) passen.
// preset: optionale { name, author } fürs Teilen - rein informativ,
// landet nur mit drin, wenn mindestens eines davon angegeben wurde.
export function exportProfile(cfg, preset) {
  loadActions(cfg.game.profile);
  const actionsRaw = readJson(actionsFile(cfg.game.profile), null);
  const { cs2CfgDir, ...game } = cfg.game;
  const overlay = structuredClone(cfg.overlay);
  delete overlay.customCss; // eigenes CSS bleibt bewusst auf diesem PC
  // Eigener Sound/Bild werden hier zusätzlich als Base64 eingebettet (die Datei selbst liegt sonst
  // nur lokal in data/uploads/) - das macht aus dem Preset EINE Datei, die komplett weitergegeben
  // werden kann, ohne dass der Empfänger separat eine Sound-/Bild-Datei mitschicken muss.
  for (const key of ['customSound', 'customImage']) {
    const meta = overlay[key];
    if (!meta?.filename) { overlay[key] = null; continue; }
    const buf = readOverlayAsset(meta);
    overlay[key] = buf ? { name: meta.name, mime: meta.mime, dataBase64: buf.toString('base64') } : null;
  }
  const out = {
    schema: 1,
    exportedAt: new Date().toISOString(),
    product: cfg.overlay.brand,
    game,
    keys: structuredClone(cfg.keys),
    bridge: { panicHotkey: cfg.bridge.panicHotkey },
    engine: structuredClone(cfg.engine),
    contract: structuredClone(cfg.contract),
    overlay,
    actions: actionsRaw, // Effekte/Preise/Kategorien — enthält keine Geheimnisse, nur Spiel-Logik
  };
  const name = String(preset?.name || '').trim().slice(0, 60);
  const author = String(preset?.author || '').trim().slice(0, 60);
  if (name || author) out.preset = { ...(name ? { name } : {}), ...(author ? { author } : {}) };
  return out;
}

// Für den Fehlerbericht: dieselbe geheimnisfreie Auswahl wie beim
// Preset-Export oben (keine Twitch-Zugangsdaten, keine Server-Tokens, kein CS2-Ordnerpfad - schon
// durch den bestehenden Diagnose-Test geprüft), aber OHNE die teils mehrere MB großen
// Base64-Sound-/Bild-Daten - ein Fehlerbericht soll klein und schnell anhängbar bleiben, nicht die
// eigentliche Asset-Datei transportieren. Ergänzt um ein paar unkritische, rein lokale
// Server-Einstellungen, die beim Preset-Export bewusst fehlen (weil maschinenspezifisch), für die
// Diagnose aber hilfreich sind.
export function safeConfigSnapshot(cfg) {
  const full = exportProfile(cfg, {});
  const overlay = { ...full.overlay };
  for (const key of ['customSound', 'customImage']) {
    if (overlay[key]) overlay[key] = { name: overlay[key].name, mime: overlay[key].mime };
  }
  return { ...full, overlay, server: { dashboardMode: cfg.server.dashboardMode, locale: cfg.server.locale } };
}

// ---------- Preset-Import ----------
// Was ein Preset mitbringen darf, steht hier als Erlaubnisliste - alles andere wird NICHT übernommen
// und in der Vorschau als "nicht übernommen" genannt:
//   immer:            Aktionen, Tastenbelegung (nur normale Tasten), Ziel-Spiel-Profil,
//                     Overlay-Aussehen (IMPORT_OVERLAY_FIELDS, Layout), eigener Sound/eigenes Bild
//   nur nach eigener  Contract-Ziel ("contract"), Warteschlangen-Länge/-Wartezeit ("queue"),
//   Zustimmung:       persönliche Spielwerte wie Empfindlichkeit/Fadenkreuz ("gameTuning")
//   nie:              Fokusprüfung, Fenstername, Spielzustand-Pflicht, Ordnerpfade, Not-Aus-Hotkey,
//                     Zeitlimits und Erstattungs-Einstellung der Engine, Produktname, Tasten-Freigabe,
//                     Server-/Twitch-Einstellungen
const IMPORT_OVERLAY_FIELDS = ['accent', 'sound', 'history', 'top', 'reduceFlash', 'historyCount', 'topCount', 'topMode', 'topRotateSec'];
const IMPORT_GAME_TUNING = ['sensitivity', 'crosshairAlpha', 'crosshairSize', 'crosshairBigSize', 'mPitch', 'crosshairColor'];
const IMPORT_QUEUE_FIELDS = ['maxQueue', 'queueWaitSec'];
const IMPORT_TOP_LEVEL = ['schema', 'exportedAt', 'product', 'preset', 'game', 'keys', 'bridge', 'engine', 'contract', 'overlay', 'actions'];
export const IMPORT_OPTIONAL_GROUPS = ['contract', 'queue', 'gameTuning'];

const plainObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const short = (v) => { const t = typeof v === 'string' ? v : JSON.stringify(v); return String(t).slice(0, 60); };

// Plant einen Import vollständig durch, OHNE irgendetwas zu schreiben oder cfg zu verändern.
// Wirft beim ersten Fehler (dann wird nichts übernommen - keine Teilübernahme).
// accept: { contract, queue, gameTuning } - nur was hier ausdrücklich true ist, wird aus den
// zustimmungspflichtigen Gruppen übernommen.
// Rückgabe: { candidate, validatedActions, overlayAssetWrites, report } - report ist die Grundlage
// der Vorschau im Dashboard.
function planImport(cfg, data, accept = {}) {
  if (!plainObj(data) || data.schema !== 1) throw new Error('Das ist keine gültige ChaosCore-Profildatei.');
  const candidate = structuredClone(cfg);
  const report = {
    preset: { name: typeof data.preset?.name === 'string' ? data.preset.name.slice(0, 60) : null, author: typeof data.preset?.author === 'string' ? data.preset.author.slice(0, 60) : null },
    targetGame: null, keys: { changed: [] }, overlay: { changed: [] }, media: { sound: null, image: null },
    actions: { added: [], changed: [], removed: [], unchanged: 0 },
    optional: {}, notImported: [], criticalUsed: [],
  };
  for (const k of Object.keys(data)) if (!IMPORT_TOP_LEVEL.includes(k)) report.notImported.push(k.slice(0, 40));

  // ----- Spiel -----
  if (data.game !== undefined) {
    if (!plainObj(data.game)) throw new Error('Der Abschnitt "game" im Preset ist ungültig.');
    if (data.game.profile !== undefined) {
      if (typeof data.game.profile !== 'string' || !isKnownProfile(data.game.profile)) throw new Error(`Das Preset ist für ein unbekanntes Spiel-Profil gedacht ("${short(data.game.profile)}").`);
      candidate.game.profile = data.game.profile;
    }
    const tuning = IMPORT_GAME_TUNING.filter((f) => data.game[f] !== undefined && data.game[f] !== cfg.game[f]).map((f) => ({ field: f, from: cfg.game[f], to: data.game[f] }));
    if (tuning.length) {
      report.optional.gameTuning = { changes: tuning, accepted: accept.gameTuning === true };
      if (accept.gameTuning === true) for (const t of tuning) candidate.game[t.field] = t.to; // Bereiche prüft validatePortable() unten
    }
    for (const f of Object.keys(data.game)) if (f !== 'profile' && !IMPORT_GAME_TUNING.includes(f)) report.notImported.push(`game.${f}`.slice(0, 40));
  }
  const profile = getProfile(candidate.game.profile);
  report.targetGame = { id: profile.id, name: profile.name, switches: profile.id !== cfg.game.profile };

  // ----- Tasten -----
  if (data.keys !== undefined) {
    if (!plainObj(data.keys) || Object.keys(data.keys).length > 200) throw new Error('Der Abschnitt "keys" im Preset ist ungültig.');
    // eine Taste, die das Preset MITBRINGT, darf nur eine normale Taste sein. Ausnahme: der
    // Wert ist identisch mit dem, was lokal schon eingestellt ist - dann ändert das Preset nichts,
    // und eine dort lokal freigegebene kritische Taste bleibt die Entscheidung des Nutzers.
    for (const [name, value] of Object.entries(data.keys)) {
      if (!/^[A-Za-z0-9_]{1,24}$/.test(name)) throw new Error(`Der Tastenname "${name.slice(0, 40)}" im Preset ist ungültig.`);
      if (typeof value !== 'string') throw new Error(`Taste "${name}" im Preset ist kein Text.`);
      if (Object.hasOwn(cfg.keys, name) && cfg.keys[name] === value) continue;
      const cls = classifyKey(value);
      if (cls !== 'normal') throw new Error(`Das Preset belegt "${name}" mit der Taste "${value.slice(0, 40)}" - ${cls === 'critical' ? 'kritische Tasten dürfen nicht importiert werden' : 'diese Taste ist gesperrt oder unbekannt'}.`);
      report.keys.changed.push({ name, from: Object.hasOwn(cfg.keys, name) ? cfg.keys[name] : null, to: value });
    }
    candidate.keys = { ...candidate.keys, ...data.keys };
  }

  // ----- Nie importierbar: nur für die Vorschau festhalten -----
  if (plainObj(data.bridge)) for (const f of Object.keys(data.bridge)) report.notImported.push(`bridge.${f}`.slice(0, 40));
  else if (data.bridge !== undefined) throw new Error('Der Abschnitt "bridge" im Preset ist ungültig.');

  // ----- Zustimmungspflichtig: Warteschlange, Contract -----
  if (data.engine !== undefined) {
    if (!plainObj(data.engine)) throw new Error('Der Abschnitt "engine" im Preset ist ungültig.');
    const q = IMPORT_QUEUE_FIELDS.filter((f) => data.engine[f] !== undefined && data.engine[f] !== cfg.engine[f]).map((f) => ({ field: f, from: cfg.engine[f], to: data.engine[f] }));
    if (q.length) {
      report.optional.queue = { changes: q, accepted: accept.queue === true };
      if (accept.queue === true) for (const c of q) candidate.engine[c.field] = c.to; // Bereiche prüft validatePortable()
    }
    for (const f of Object.keys(data.engine)) if (!IMPORT_QUEUE_FIELDS.includes(f)) report.notImported.push(`engine.${f}`.slice(0, 40));
  }
  if (data.contract !== undefined) {
    if (!plainObj(data.contract)) throw new Error('Der Abschnitt "contract" im Preset ist ungültig.');
    const to = data.contract.distinctViewers;
    if (to !== undefined && to !== cfg.contract.distinctViewers) {
      if (!Number.isInteger(to) || to < 1 || to > 100000) throw new Error('Das Contract-Ziel im Preset muss eine ganze Zahl von 1 bis 100000 sein.');
      report.optional.contract = { changes: [{ field: 'distinctViewers', from: cfg.contract.distinctViewers, to }], accepted: accept.contract === true };
      if (accept.contract === true) candidate.contract.distinctViewers = to;
    }
    for (const f of Object.keys(data.contract)) if (f !== 'distinctViewers') report.notImported.push(`contract.${f}`.slice(0, 40));
  }

  // ----- Overlay-Aussehen und Medien -----
  // Eingebettete Sound-/Bild-Datei: erst vollständig prüfen, NICHT sofort auf die
  // Platte schreiben - das passiert erst zusammen mit dem Rest ganz am Ende.
  const overlayAssetWrites = []; // [{ filename, buf }]
  if (data.overlay !== undefined) {
    if (!plainObj(data.overlay)) throw new Error('Der Abschnitt "overlay" im Preset ist ungültig.');
    const o = data.overlay;
    for (const f of ['sound', 'history', 'top', 'reduceFlash']) if (o[f] !== undefined && typeof o[f] !== 'boolean') throw new Error(`Overlay-Einstellung "${f}" im Preset muss wahr oder falsch sein.`);
    if (o.accent !== undefined && (typeof o.accent !== 'string' || !/^#[0-9a-f]{6}$/i.test(o.accent))) throw new Error('Die Overlay-Farbe im Preset muss ein Hex-Code sein, z. B. #B026FF.');
    if (o.historyCount !== undefined && !(Number.isInteger(o.historyCount) && o.historyCount >= 1 && o.historyCount <= HISTORY_MAX)) throw new Error(`Overlay-Einstellung "historyCount" im Preset muss eine ganze Zahl von 1 bis ${HISTORY_MAX} sein.`);
    if (o.topCount !== undefined && !(Number.isInteger(o.topCount) && o.topCount >= 1 && o.topCount <= 15)) throw new Error('Overlay-Einstellung "topCount" im Preset muss eine ganze Zahl von 1 bis 15 sein.');
    if (o.topMode !== undefined && !['both', 'today', 'all'].includes(o.topMode)) throw new Error('Overlay-Einstellung "topMode" im Preset ist ungültig.');
    if (o.topRotateSec !== undefined && !(typeof o.topRotateSec === 'number' && o.topRotateSec >= 4 && o.topRotateSec <= 120)) throw new Error('Overlay-Einstellung "topRotateSec" im Preset muss zwischen 4 und 120 liegen.');
    for (const f of IMPORT_OVERLAY_FIELDS) {
      if (o[f] === undefined || o[f] === cfg.overlay[f]) continue;
      report.overlay.changed.push({ field: f, from: cfg.overlay[f], to: o[f] });
      candidate.overlay[f] = o[f];
    }
    if (o.layout !== undefined) {
      const layout = normalizeLayout(o.layout); // wirft bei unbekanntem Panel / Wert außerhalb des Bereichs
      if (JSON.stringify(layout) !== JSON.stringify(cfg.overlay.layout || {})) report.overlay.changed.push({ field: 'layout', from: Object.keys(cfg.overlay.layout || {}).length, to: Object.keys(layout).length });
      candidate.overlay.layout = layout;
    }
    if (o.styles !== undefined) {
      const styles = normalizeStyles(o.styles);
      if (JSON.stringify(styles) !== JSON.stringify(cfg.overlay.styles || {})) report.overlay.changed.push({ field: 'styles', from: Object.keys(cfg.overlay.styles || {}).length, to: Object.keys(styles).length });
      candidate.overlay.styles = styles;
    }
    if (o.hidden !== undefined || o.history === false) {
      // ältere Presets kennen nur history: false
      const hidden = normalizeHidden([...(o.hidden ?? cfg.overlay.hidden ?? []), ...(o.history === false ? ['history'] : [])]);
      if (JSON.stringify(hidden) !== JSON.stringify(cfg.overlay.hidden || [])) report.overlay.changed.push({ field: 'hidden', from: (cfg.overlay.hidden || []).join(', ') || '-', to: hidden.join(', ') || '-' });
      candidate.overlay.hidden = hidden;
    }
    for (const [kind, metaKey] of [['sound', 'customSound'], ['image', 'customImage']]) {
      const raw = o[metaKey];
      if (raw === undefined) continue; // Preset sagt nichts dazu -> lokale Datei bleibt
      if (raw === null) {
        if (cfg.overlay[metaKey]) report.media[kind] = { action: 'removed', name: cfg.overlay[metaKey].name };
        candidate.overlay[metaKey] = null;
        continue;
      }
      if (!plainObj(raw)) throw new Error(`Eingebetteter ${kind === 'sound' ? 'Sound' : 'Bild-Eintrag'} im Preset ist unvollständig.`);
      const { meta, buf } = checkOverlayAsset(kind, raw);
      candidate.overlay[metaKey] = meta;
      overlayAssetWrites.push({ filename: meta.filename, buf });
      report.media[kind] = { action: cfg.overlay[metaKey] ? 'replaced' : 'added', name: meta.name, mime: meta.mime, kb: Math.max(1, Math.round(buf.length / 1024)) };
    }
    for (const f of Object.keys(o)) if (!IMPORT_OVERLAY_FIELDS.includes(f) && !['layout', 'hidden', 'styles', 'customSound', 'customImage'].includes(f)) report.notImported.push(`overlay.${f}`.slice(0, 40));
  }

  validatePortable(candidate); // wirft bei ungültigem Wert — ab hier nichts mehr schreiben
  // Auch NICHT angenommene Zustimmungs-Gruppen müssen gültig sein: ein Preset mit einem unsinnigen
  // Wert dort ist fehlerhaft und wird ganz abgelehnt, statt dass der Fehler erst auffällt, wenn
  // jemand das Häkchen setzt.
  const probe = structuredClone(candidate);
  for (const c of report.optional.gameTuning?.changes || []) probe.game[c.field] = c.to;
  for (const c of report.optional.queue?.changes || []) probe.engine[c.field] = c.to;
  validatePortable(probe);

  // ----- Aktionen -----
  let validatedActions = null;
  if (data.actions !== undefined && data.actions !== null) {
    // vollständige, strenge Prüfung JEDER Aktion - auch deaktivierter (sie ließen sich später
    // mit einem Klick aktivieren), inklusive requires, effect.dynamic, unbekannter Felder, Stufen
    // und Fluchrad. Roh geschriebene kritische Tasten sind in einem Import nie erlaubt
    // (rawCritical: []); über "@name" darf eine Aktion nur auf eine lokal bereits freigegebene
    // Belegung zeigen. Der erste Fehler lehnt das ganze Preset ab.
    const policy = { critical: cfg.input?.criticalKeys || [], rawCritical: [] };
    const problem = actionsFileProblem(data.actions, { keys: candidate.keys, policy });
    if (problem) throw new Error(problem);
    validatedActions = data.actions;

    // Vergleich mit dem, was lokal für das Ziel-Profil gerade gilt (nur lesen, nichts anlegen).
    const localRaw = readJson(actionsFile(profile.id), null) || readJson(actionsDefaultFile(profile.id), null) || { actions: [] };
    const local = new Map((localRaw.actions || []).map((a) => [a.id, a]));
    const critical = new Set();
    for (const a of validatedActions.actions) {
      let info = { keys: [], seconds: 0, untilStop: false, maxHoldMs: 0 };
      if (a.effect?.steps) {
        const c = compile(a.effect.steps, candidate.keys, policy);
        const holds = c.lines.filter((l) => l.startsWith('hold ')).map((l) => Number(l.split(' ')[2]));
        info = { keys: c.keys, seconds: Math.round(c.est.ms / 100) / 10, untilStop: c.est.untilStop, maxHoldMs: holds.length ? Math.max(...holds) : 0 };
        for (const k of c.keys) { const g = criticalGroup(k); if (g) critical.add(g); }
      }
      const entry = { id: a.id, title: a.title, enabled: !!a.enabled, cost: a.cost, kind: a.effect?.steps ? 'steps' : a.effect?.dynamic ? `dynamic:${a.effect.dynamic}` : a.effect?.overlay ? 'overlay' : 'none', ...info };
      const old = local.get(a.id);
      if (!old) { report.actions.added.push(entry); continue; }
      const what = [];
      if (old.title !== a.title) what.push('title');
      if (old.cost !== a.cost) what.push('cost');
      if (!!old.enabled !== !!a.enabled) what.push('enabled');
      if (old.category !== a.category) what.push('category');
      if ((old.access || 'everyone') !== (a.access || 'everyone')) what.push('access');
      if (JSON.stringify(old.requires || []) !== JSON.stringify(a.requires || [])) what.push('requires');
      if (JSON.stringify(old.effect || {}) !== JSON.stringify(a.effect || {})) what.push('effect');
      if (what.length) report.actions.changed.push({ ...entry, what }); else report.actions.unchanged++;
    }
    const incoming = new Set(validatedActions.actions.map((a) => a.id));
    for (const a of local.values()) if (!incoming.has(a.id)) report.actions.removed.push({ id: a.id, title: a.title, custom: !!a.custom });
    report.criticalUsed = [...critical];
  }
  return { candidate, validatedActions, overlayAssetWrites, report };
}

// Vorschau: was WÜRDE dieser Import tun? Schreibt nichts.
// Rückgabe: { ok: true, report } oder { ok: false, error } - bei ok: false würde der Import
// vollständig abgelehnt.
export function previewImport(cfg, data, accept) {
  try { return { ok: true, report: planImport(cfg, data, accept).report }; }
  catch (e) { return { ok: false, error: e.message }; }
}

// Wendet ein Preset an. Alles wird geprüft, BEVOR etwas geschrieben wird — bei einem Fehler bleiben
// die laufende Konfiguration, die Aktionen-Datei und die Medien unangetastet (keine Teilübernahme).
// Gibt zurück, ob Aktionen mit übernommen wurden (dann sollte danach mit Twitch abgeglichen werden,
// siehe rewards.js).
export function importProfile(cfg, data, accept) {
  const { candidate, validatedActions, overlayAssetWrites, report } = planImport(cfg, data, accept);
  Object.assign(cfg, candidate);
  saveConfig(cfg);
  if (validatedActions) writeJsonAtomic(actionsFile(cfg.game.profile), validatedActions);
  if (overlayAssetWrites.length) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    for (const w of overlayAssetWrites) writeFileAtomic(overlayAssetFile(w.filename), w.buf);
  }
  return { actionsImported: !!validatedActions, report };
}
