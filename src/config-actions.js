// Kanalpunkte-Aktionen und Bits-Stufen: laden, migrieren, ändern, kopieren, verschieben, Preise, Effekte teilen.
// Aus config.js ausgelagert; config.js reicht alles weiter, Aufrufer importieren wie bisher aus config.js.

import { writeJsonAtomic } from './atomic-file.js';
import { gameEffectProblem } from './games/pz-blocks.js';
import { modEffectProblem } from './games/pz-effects.js';
import { actionProblem, sceneProblem, sceneRefProblem } from './validate.js';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { actionsDefaultFile, actionsFile, activeProfile, bitsDefaultFile, bitsFile, ensureData, loadConfig, readJson, safeId, saveConfig } from './config.js';
import { keyPolicy } from './config-settings.js';

import { ACCESS_LEVELS } from './validate.js';
// title/prompt/flavor sind Zuschauer-
// sichtbar (Twitch-Belohnungsname, Overlay-Meldung) - das sind Dateninhalte, keine normalen
// UI-Strings, darum nicht über locale/*.json übersetzt, sondern direkt in den mitgelieferten
// Aktionen-Dateien mit einem optionalen "<feld>_en"-Feld je Aktion. Wird NUR beim allerersten
// Anlegen von data/actions(-bits).json und bei einer Schema-Migration angewendet (siehe
// migrateActions/loadActions/loadBitsActions unten) - eine schon laufende, vom Streamer ggf.
// individuell umbenannte Installation wird dadurch nie nachträglich überschrieben (title bleibt
// bei einer Migration sowieso unberührt, siehe migrateActions).
function pickText(obj, field, locale) {
  return (locale === 'en' && obj[`${field}_en`]) || obj[field];
}
function localizeAction(a, locale) {
  const { title_en, prompt_en, flavor_en, since, effect_en, ...rest } = a; // since: nur für die Migration (Schema, mit dem die Aktion kam)
  // effect_en: Spiel-Effekt mit englischen Texten im Spiel (z. B. Rufe, Tipps), sonst der deutsche
  return { ...rest, ...(locale === 'en' && effect_en ? { effect: effect_en } : {}), title: pickText(a, 'title', locale), prompt: pickText(a, 'prompt', locale), flavor: pickText(a, 'flavor', locale) };
}
function localizeDefaultActions(def, locale) {
  return { ...def, actions: def.actions.map((a) => localizeAction(a, locale)) };
}

// Spiel-Pakete (nicht CS2): neuere Katalog-Version (catalogVersion) einspielen. Neue mitgelieferte Effekte
// kommen dazu, bei vorhandenen mitgelieferten werden Baustein, Richtung (Hilfe/Chaos) und Stufe erneuert -
// deine Preise, Titel und eigenen Effekte bleiben. Mitgelieferte Effekte, die es nicht mehr gibt, fallen weg.
// An/Aus folgt danach der eingestellten Richtungs-Vorgabe (applyDirectionPreset), außer bei "eigene Auswahl".
function syncGameCatalog(raw, defFile, file, locale, kind) {
  const def0 = readJson(defFile, null);
  if (!def0 || (raw.catalogVersion || 1) >= (def0.catalogVersion || 1)) return raw;
  const def = localizeDefaultActions(def0, locale);
  const builtin = new Map(def.actions.map((a) => [a.id, a]));
  const have = new Map(raw.actions.map((a) => [a.id, a]));
  raw.categories = { ...def.categories, ...raw.categories };
  raw.actions = raw.actions.filter((a) => a.custom || builtin.has(a.id));
  for (const d of def.actions) {
    const a = have.get(d.id);
    if (!a) { const n = structuredClone(d); n.cost = scaledCost(kind, priceLevels(loadConfig())[kind], n.cost); raw.actions.push(n); continue; }
    if (a.custom) continue;
    a.direction = d.direction;
    a.category = d.category;
    if (d.core) a.core = true; else delete a.core;
    if (d.hardcore) a.hardcore = true; else delete a.hardcore;
    if (!a.customEffect) a.effect = structuredClone(d.effect);
  }
  const mode = loadConfig().pz?.directionMode || 'all';
  if (mode !== 'custom') for (const a of raw.actions) { if (a.custom) continue; const on = presetState(mode, kind, a); if (on !== null) a.enabled = on; }
  raw.catalogVersion = def0.catalogVersion;
  writeJsonAtomic(file, raw);
  return raw;
}

// Richtungs-Vorgabe: welche Effekte bei Kanalpunkten (kind 'points') bzw. Bits ('bits') an sind.
//   all (ab Werk): Kanalpunkte und Bits helfen und schaden (Bits ohne Wort in der Cheer-Nachricht: Chaos)
//   points-help: Kanalpunkte helfen, Bits schaden · points-harm: umgekehrt · custom: frei
export const DIRECTION_MODES = ['all', 'points-help', 'points-harm', 'custom'];
export function directionEnabled(mode, kind, direction) {
  if (mode === 'all') return true;
  const helpSide = mode === 'points-harm' ? 'bits' : 'points';
  return direction === 'help' ? kind === helpSide : kind !== helpSide;
}
// Was eine Vorgabe mit einem Effekt macht: Kanalpunkte nur die Kern-Effekte (core) und eigene - Twitch erlaubt
// höchstens 50 Belohnungen pro Kanal, auch ausgeschaltete zählen. Bits haben keine Grenze. Hardcore nie automatisch.
// null = Effekt bleibt, wie er ist.
export function presetState(mode, kind, a) {
  if (!a.direction || a.hardcore) return null;
  const on = directionEnabled(mode, kind, a.direction);
  return kind === 'points' ? on && (!!a.core || !!a.custom) : on;
}

// Vorgabe anwenden: schaltet die mitgelieferten und eigenen Effekte mit Richtung um (beide Listen des Spiels).
// Gibt zurück, wie viele Effekte geändert wurden. "custom" ändert nichts, merkt sich nur die Wahl.
export function applyDirectionPreset(cfg, mode, profileId) {
  if (!DIRECTION_MODES.includes(mode)) throw new Error('Unbekannte Vorgabe');
  cfg.pz.directionMode = mode;
  saveConfig(cfg);
  if (mode === 'custom') return { changed: 0 };
  let changed = 0;
  for (const [kind, file] of [['points', actionsFile(profileId)], ['bits', bitsFile(profileId)]]) {
    if (kind === 'points') loadActions(profileId);
    else if (profileId === activeProfile()) loadBitsActions();
    else if (!fs.existsSync(file)) { const d = readJson(bitsDefaultFile(profileId), null); if (d) writeJsonAtomic(file, localizeDefaultActions(d, cfg.server.locale)); }
    const raw = readJson(file, null);
    if (!raw) continue;
    for (const a of raw.actions) {
      const on = presetState(mode, kind, a);
      if (on === null) continue;
      if (!!a.enabled !== on) { a.enabled = on; changed++; }
    }
    writeJsonAtomic(file, raw);
  }
  return { changed };
}

// Aktualisiert eine ältere data/actions.json: Effekte und Texte kommen aus der Vorlage,
// deine Preise, Titel, Kategorien und An/Aus-Schalter bleiben erhalten (außer bei "customEffect": true).
function migrateActions(raw, locale) {
  const def = readJson(actionsDefaultFile('cs2'), null);
  if (!def || (raw.schema || 1) >= def.schema) return raw;
  const have = new Map(raw.actions.map((a) => [a.id, a]));
  const from = raw.schema || 1;
  for (const d of def.actions) {
    const a = have.get(d.id);
    if (!a) {
      // Neue Aktion: komplett aus der (lokalisierten) Vorlage. Aktionen mit "since" kamen mit diesem
      // Schema dazu; ältere fehlen in einer Datei ab Schema 3 absichtlich (z. B. ein Preset mit eigener
      // Auswahl) und werden dann nicht nachgetragen.
      if (d.since ? d.since > from : from < 3) {
        const { since, ...rest } = d;
        if (!raw.categories[rest.category] && def.categories?.[rest.category]) raw.categories[rest.category] = structuredClone(def.categories[rest.category]);
        if (raw.categories[rest.category]) raw.actions.push(localizeAction(rest, locale));
      }
      continue;
    }
    if (!a.customEffect) { a.effect = structuredClone(d.effect); a.requires = structuredClone(d.requires); }
    const ld = localizeAction(d, locale);
    if (!a.customText) { a.prompt = ld.prompt; a.flavor = ld.flavor; } // title bleibt bewusst unberührt - siehe Kommentar oben an loadActions()
    if (a.legacy && !d.legacy) { delete a.legacy; a.enabled = true; } // früher "alt", jetzt Standard
  }
  const pool = new Set([...(raw.curse?.pool || []), ...(def.curse?.pool || [])]);
  raw.curse = { ...(raw.curse || {}), pool: [...pool] };
  raw.schema = def.schema;
  writeJsonAtomic(actionsFile('cs2'), raw);
  return raw;
}

// / Entscheidung eine lokale Aktion, die die zentrale Prüfung (validate.js)
// nicht besteht, wird NUR IM SPEICHER deaktiviert und bekommt den Grund als a.invalid - die Datei
// bleibt unangetastet, das Profil bleibt nutzbar, und sobald die Ursache behoben ist (z. B. eine
// kritische Taste freigegeben), ist die Aktion beim nächsten Laden wieder da. a.enabledInFile
// merkt sich, ob sie eigentlich eingeschaltet sein sollte (für Systemcheck und Dashboard).
function markInvalid(a, categories, cfg) {
  const reason = actionProblem(a, { categories, keys: cfg.keys, policy: keyPolicy(cfg), strict: false });
  if (!reason) return;
  a.invalid = reason;
  a.enabledInFile = !!a.enabled;
  a.enabled = false;
}

export function loadActions(profileId = 'cs2') {
  ensureData();
  const file = actionsFile(profileId);
  const cfg = loadConfig();
  const locale = cfg.server.locale; // nur für die Erstanlage/Migration unten (siehe Kommentar oben)
  if (!fs.existsSync(file)) {
    const def = readJson(actionsDefaultFile(profileId), null);
    writeJsonAtomic(file, localizeDefaultActions(def, locale));
  }
  let raw = readJson(file, null);
  if (!raw || !Array.isArray(raw.actions) || !raw.categories) throw new Error(`${path.basename(file)} hat ein ungültiges Format.`);
  if (profileId === 'cs2') raw = migrateActions(raw, locale); // Migration bisher nur für CS2 gepflegt
  else raw = syncGameCatalog(raw, actionsDefaultFile(profileId), file, locale, 'points');
  const byId = new Map();
  for (const a of raw.actions) {
    if (!a.id || !a.title || !a.category || !raw.categories[a.category]) {
      throw new Error(`Aktion "${a.id || a.title}" ist unvollständig (id, title, category).`);
    }
    if (a.title.length > 45) throw new Error(`Titel zu lang (max. 45 Zeichen): ${a.title}`);
    // "access" ist ein eigenes Feld, getrennt von "requires" (prüft
    // Spielzustand, nicht Zuschauer-Rolle). Fehlt es (ältere/mitgelieferte Dateien), gilt "jeder"
    // wie bisher - keine Datei-Migration nötig, nur eine Normalisierung beim Lesen.
    if (!ACCESS_LEVELS.includes(a.access)) a.access = 'everyone';
    markInvalid(a, raw.categories, cfg);
    byId.set(a.id, a);
  }
  return { categories: raw.categories, curse: raw.curse || { pool: [] }, list: raw.actions, byId };
}

// Zugriffsregel pro Aktion, unabhängig von Kosten/Kategorie.
export { ACCESS_LEVELS }; // definiert in validate.js (zentrale Prüfstelle), hier für bestehende Importe weitergereicht

function normalizeAccess(access) {
  const a = access === undefined || access === null || access === '' ? 'everyone' : access;
  if (!ACCESS_LEVELS.includes(a)) throw new Error(`Zugriffsregel unbekannt: "${a}". Erlaubt: ${ACCESS_LEVELS.join(', ')}.`);
  return a;
}

// Zugriffsregel einer bestehenden Aktion ändern (Dashboard) - auch bei mitgelieferten Effekten.
export function setActionAccess(id, access, profileId = 'cs2') {
  loadActions(profileId);
  const file = actionsFile(profileId);
  const raw = readJson(file, null);
  const a = raw.actions.find((x) => x.id === id);
  if (!a) throw new Error(`Unbekannte Aktion: ${id}`);
  a.access = normalizeAccess(access);
  writeJsonAtomic(file, raw);
}

// Aktion in der Aktionen-Datei des aktiven Profils an- oder ausschalten (Dashboard)
export function setActionEnabled(id, enabled, profileId = 'cs2') {
  loadActions(profileId);
  const file = actionsFile(profileId);
  const raw = readJson(file, null);
  const a = raw.actions.find((x) => x.id === id);
  if (!a) throw new Error(`Unbekannte Aktion: ${id}`);
  a.enabled = !!enabled;
  writeJsonAtomic(file, raw);
}

// Regeln: Werte einer Gruppe (Stufe) ändern - gilt für alle Effekte der Gruppe ohne eigenen Wert.
export function setCategoryRules(cat, { cooldownSec, perUser } = {}, profileId = 'cs2') {
  loadActions(profileId);
  const file = actionsFile(profileId);
  const raw = readJson(file, null);
  const c = raw.categories?.[cat];
  if (!c) throw new Error(`Unbekannte Gruppe: ${cat}`);
  const before = { cooldownSec: c.cooldownSec, perUser: c.perUser };
  if (cooldownSec !== undefined) { const v = Math.round(Number(cooldownSec)); if (!(v >= 0 && v <= 86400)) throw new Error('Cooldown muss zwischen 0 und 86400 Sekunden liegen'); c.cooldownSec = v; }
  if (perUser !== undefined) { const v = Math.round(Number(perUser)); if (!(v >= 1 && v <= 1000)) throw new Error('Limit pro Zuschauer muss zwischen 1 und 1000 liegen'); c.perUser = v; }
  writeJsonAtomic(file, raw);
  return before;
}
// Regeln: Sammeländerung an Effekten (Preis, eigener Cooldown). patches: { id: { cost?, cooldownSec? (null = Gruppe) } }.
// Gibt den alten Stand der geänderten Effekte zurück (für Rückgängig).
export function patchActions(patches, profileId = 'cs2') {
  loadActions(profileId);
  const file = actionsFile(profileId);
  const raw = readJson(file, null);
  const before = {};
  for (const a of raw.actions) {
    const p = patches[a.id];
    if (!p) continue;
    before[a.id] = { cost: a.cost, cooldownSec: a.cooldownSec ?? null };
    if (p.cost !== undefined) { const v = Math.round(Number(p.cost)); if (v >= 1 && v <= 1000000) a.cost = v; }
    if (p.cooldownSec !== undefined) { if (p.cooldownSec === null) delete a.cooldownSec; else { const v = Math.round(Number(p.cooldownSec)); if (v >= 0 && v <= 86400) a.cooldownSec = v; } }
  }
  if (Object.keys(before).length) writeJsonAtomic(file, raw);
  return before;
}

// Viele Aktionen auf einmal ein-/ausschalten (Aufstellungen): eine Datei, ein Schreibvorgang.
// changes: { id: true|false }. Unbekannte Ids werden übergangen. Gibt die tatsächlich geänderten Ids zurück.
export function setActionsEnabled(changes, profileId = 'cs2') {
  loadActions(profileId);
  const file = actionsFile(profileId);
  const raw = readJson(file, null);
  const changed = [];
  for (const a of raw.actions) {
    if (!(a.id in changes) || !!a.enabled === !!changes[a.id]) continue;
    a.enabled = !!changes[a.id]; changed.push(a.id);
  }
  if (changed.length) writeJsonAtomic(file, raw);
  return changed;
}
export function setBitsActionsEnabled(changes) {
  loadBitsActions();
  const raw = readJson(bitsFile(), null);
  const changed = [];
  for (const a of raw.actions) {
    if (!(a.id in changes) || !!a.enabled === !!changes[a.id]) continue;
    a.enabled = !!changes[a.id]; changed.push(a.id);
  }
  if (changed.length) writeJsonAtomic(bitsFile(), raw);
  return changed;
}

// Punktepreis einer bestehenden Aktion ändern (Dashboard) — auch bei mitgelieferten Effekten.
export function setActionCost(id, cost, profileId = 'cs2') {
  loadActions(profileId);
  const file = actionsFile(profileId);
  const raw = readJson(file, null);
  const a = raw.actions.find((x) => x.id === id);
  if (!a) throw new Error(`Unbekannte Aktion: ${id}`);
  cost = Math.round(Number(cost));
  if (!Number.isInteger(cost) || cost < 1 || cost > 1000000) throw new Error('Punkte müssen eine Zahl zwischen 1 und 1.000.000 sein.');
  a.cost = cost;
  writeJsonAtomic(file, raw);
}

// Neue, eigene Belohnung anlegen (Dashboard). Drei Wege zum Effekt, geprüft in dieser Reihenfolge:
//   1. builtEffect: bereits fertig berechnete {effect, requires} (vom Effekt-Baukasten, server.js
//      hat sie aus einer festen Bausteinliste erzeugt — siehe effect-builder.js).
//   2. templateId: übernimmt den Effekt einer bestehenden Aktion unverändert (z. B. "Bewegungssperre"
//      als Vorlage für eine teurere Variante).
//   3. keines von beiden: löst nur eine Overlay-Meldung/Sound aus, kein Spiel-Effekt.
export function addAction({ title, cost, category, prompt, templateId, builtEffect, direction }, profileId = 'cs2') {
  loadActions(profileId); // stellt sicher, dass die Aktionen-Datei existiert und aktuell ist
  const file = actionsFile(profileId);
  const raw = readJson(file, null);
  title = String(title || '').trim();
  prompt = String(prompt || '').trim();
  cost = Math.round(Number(cost));
  if (!title) throw new Error('Titel fehlt.');
  if (title.length > 45) throw new Error('Titel zu lang (max. 45 Zeichen).');
  if (!Number.isInteger(cost) || cost < 1 || cost > 1000000) throw new Error('Punkte müssen eine Zahl zwischen 1 und 1.000.000 sein.');
  if (!raw.categories[category]) throw new Error(`Unbekannte Stufe "${category}". Erlaubt: ${Object.keys(raw.categories).join(', ')}.`);
  if (raw.actions.some((a) => a.title.toLowerCase() === title.toLowerCase())) throw new Error('Es gibt schon eine Aktion mit diesem Titel.');
  let effect = {}; let requires = [];
  if (builtEffect) {
    effect = builtEffect.effect; requires = builtEffect.requires;
  } else if (templateId) {
    const tpl = raw.actions.find((x) => x.id === templateId);
    if (!tpl) throw new Error('Unbekannte Effekt-Vorlage.');
    effect = structuredClone(tpl.effect || {});
    requires = structuredClone(tpl.requires || []);
  }
  const id = 'custom_' + crypto.randomBytes(5).toString('hex');
  const action = { id, title, cost, category, enabled: true, custom: true, prompt, flavor: prompt, requires, effect, ...(templateId ? { templateId } : {}), ...(builtEffect?.builder ? { builder: builtEffect.builder } : {}), ...(['help', 'harm'].includes(direction) ? { direction } : {}) };
  raw.actions.push(action);
  writeJsonAtomic(file, raw);
  return action;
}

// Eigene Belohnung löschen (Dashboard). Nur selbst angelegte ("custom") Aktionen, nicht die mitgelieferten.
// Szenen verweisen auf andere Aktionen derselben Datei. Verschwindet eine davon, fällt nur der Verweis
// weg - die Szene selbst bleibt (ohne ihn) nutzbar, statt still ungültig zu werden.
function dropSceneRefs(raw, id) {
  for (const a of raw.actions) {
    if (!a.scene) continue;
    for (const f of ['after', 'cleanup']) if (a.scene[f] === id) { delete a.scene[f]; if (f === 'after') delete a.scene.afterDelaySec; }
    if (!a.scene.warnSec && !a.scene.after && !a.scene.cleanup) delete a.scene;
  }
}

// Szene einer Aktion setzen (null = keine Szene). Prüft Form und Verweise gegen die eigene Datei.
function applyScene(a, raw, scene) {
  if (scene === null || scene === '' || scene === false) { delete a.scene; return; }
  const sc = {};
  const n = (v) => (v === '' || v === null || v === undefined ? undefined : Math.round(Number(v)));
  if (n(scene.warnSec)) sc.warnSec = n(scene.warnSec);
  const text = String(scene.warnText ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (text) sc.warnText = text;
  if (scene.after) { sc.after = String(scene.after); if (n(scene.afterDelaySec)) sc.afterDelaySec = n(scene.afterDelaySec); }
  if (scene.cleanup) sc.cleanup = String(scene.cleanup);
  if (!sc.warnSec && !sc.after && !sc.cleanup) { delete a.scene; return; }
  const user = raw.actions.find((x) => x !== a && x.scene && (x.scene.after === a.id || x.scene.cleanup === a.id));
  if (user) throw new Error(`So geht es nicht: "${a.title}" ist schon Teil der Szene "${user.title}" (Szenen lassen sich nicht verschachteln).`);
  const err = sceneProblem(sc) || sceneRefProblem({ ...a, scene: sc }, new Map(raw.actions.map((x) => [x.id, x])));
  if (err) throw new Error(`So geht es nicht: ${err}.`);
  a.scene = sc;
}

export function removeAction(id, profileId = 'cs2') {
  const file = actionsFile(profileId);
  const raw = readJson(file, null);
  const idx = raw?.actions.findIndex((x) => x.id === id) ?? -1;
  if (idx < 0) throw new Error(`Unbekannte Aktion: ${id}`);
  if (!raw.actions[idx].custom) throw new Error('Mitgelieferte Aktionen können nur deaktiviert, nicht gelöscht werden.');
  raw.actions.splice(idx, 1);
  dropSceneRefs(raw, id);
  writeJsonAtomic(file, raw);
}

// ---------- Bits-Belohnungen (eigene, von Kanalpunkten getrennte Liste) ----------
// Bits-Cheers haben keinen eigenen Twitch-"Reward" (anders als Kanalpunkte) - jeder beliebige
// Cheer-Betrag ist möglich. Eine Aktion hier definiert eine Schwelle ("cost" in Bits): wer
// mindestens so viel cheert, löst die höchste passende Stufe aus (siehe engine.js: onCheer).
export function loadBitsActions() {
  ensureData();
  if (!fs.existsSync(bitsFile())) {
    // siehe localizeDefaultActions()-Kommentar oben an loadActions().
    // Spiele ohne mitgelieferte Bits-Stufen starten mit einer leeren Liste (eigene Stufen im Dashboard).
    const def = readJson(bitsDefaultFile(), null) || { schema: 1, categories: { bits: { cooldownSec: 15, perUser: 100, chaos: 10, color: '#F4B400' } }, actions: [] };
    writeJsonAtomic(bitsFile(), localizeDefaultActions(def, loadConfig().server.locale));
  }
  let raw = readJson(bitsFile(), null);
  if (!raw || !Array.isArray(raw.actions) || !raw.categories) throw new Error(`${path.basename(bitsFile())} hat ein ungültiges Format.`);
  const bitsCfg = loadConfig();
  raw = migrateBitsActions(raw, bitsCfg.server.locale);
  if (activeProfile() !== 'cs2') raw = syncGameCatalog(raw, bitsDefaultFile(), bitsFile(), bitsCfg.server.locale, 'bits');
  const byId = new Map();
  for (const a of raw.actions) {
    if (!a.id || !a.title || !a.category || !raw.categories[a.category]) {
      throw new Error(`Bits-Aktion "${a.id || a.title}" ist unvollständig (id, title, category).`);
    }
    if (a.title.length > 45) throw new Error(`Titel zu lang (max. 45 Zeichen): ${a.title}`);
    if (!ACCESS_LEVELS.includes(a.access)) a.access = 'everyone'; // siehe loadActions() oben
    markInvalid(a, raw.categories, bitsCfg);
    byId.set(a.id, a);
  }
  return { categories: raw.categories, list: raw.actions, byId };
}

// 2.0 (Schema 2): die neue Bits-Leiter (Goldener Kill, Rundentaufe, Goldener Rahmen, Fluch der Runde,
// Boss-Runde, Chaos-Parlament) kommt dazu. Die alten mitgelieferten Stufen bleiben erhalten, werden
// aber als "alt" ausgeschaltet - sonst lägen zwei Stufen auf demselben Preis. Eigene Stufen bleiben, wie sie sind.
function migrateBitsActions(raw, locale) {
  const def = readJson(bitsDefaultFile(), null);
  if (!def || (raw.schema || 1) >= def.schema) return raw;
  const have = new Map(raw.actions.map((a) => [a.id, a]));
  const added = [];
  for (const d of def.actions) {
    const a = have.get(d.id);
    if (!a) { if (!d.legacy) added.push(localizeAction(d, locale)); continue; }
    if (d.legacy && !a.custom) { a.legacy = true; a.enabled = false; if (!a.customEffect) a.effect = structuredClone(d.effect); }
  }
  raw.actions = [...added, ...raw.actions];
  raw.schema = def.schema;
  writeJsonAtomic(bitsFile(), raw);
  return raw;
}

// Zugriffsregel einer bestehenden Bits-Stufe ändern (Dashboard).
export function setBitsActionAccess(id, access) {
  loadBitsActions();
  const raw = readJson(bitsFile(), null);
  const a = raw.actions.find((x) => x.id === id);
  if (!a) throw new Error(`Unbekannte Bits-Aktion: ${id}`);
  a.access = normalizeAccess(access);
  writeJsonAtomic(bitsFile(), raw);
}

export function setBitsActionEnabled(id, enabled) {
  loadBitsActions();
  const raw = readJson(bitsFile(), null);
  const a = raw.actions.find((x) => x.id === id);
  if (!a) throw new Error(`Unbekannte Bits-Aktion: ${id}`);
  a.enabled = !!enabled;
  writeJsonAtomic(bitsFile(), raw);
}

// Bits-Schwelle einer bestehenden Aktion ändern (Dashboard) - auch bei mitgelieferten Effekten.
export function setBitsActionCost(id, cost) {
  loadBitsActions();
  const raw = readJson(bitsFile(), null);
  const a = raw.actions.find((x) => x.id === id);
  if (!a) throw new Error(`Unbekannte Bits-Aktion: ${id}`);
  cost = Math.round(Number(cost));
  if (!Number.isInteger(cost) || cost < 1 || cost > 1000000) throw new Error('Bits müssen eine Zahl zwischen 1 und 1.000.000 sein.');
  a.cost = cost;
  writeJsonAtomic(bitsFile(), raw);
}

// Neue, eigene Bits-Stufe anlegen (Dashboard). Gleiche drei Wege zum Effekt wie bei addAction.
// Spiel-Effekt aus dem Editor (Mod-Spiele wie Project Zomboid): genau ein geprüfter Baustein.
export function gameBuilt(game, durationMs = 3000) {
  const eff = { game: { cmd: String(game?.cmd || ''), args: game?.args && typeof game.args === 'object' ? game.args : {} }, durationMs: Math.round(Number(durationMs ?? 3000)) };
  const problem = gameEffectProblem(eff);
  if (problem) throw new Error(`So geht es nicht: ${problem}.`);
  return { effect: eff, requires: [] };
}

export function addBitsAction({ title, cost, prompt, templateId, builtEffect, direction }) {
  loadBitsActions();
  const raw = readJson(bitsFile(), null);
  title = String(title || '').trim();
  prompt = String(prompt || '').trim();
  cost = Math.round(Number(cost));
  if (!title) throw new Error('Titel fehlt.');
  if (title.length > 45) throw new Error('Titel zu lang (max. 45 Zeichen).');
  if (!Number.isInteger(cost) || cost < 1 || cost > 1000000) throw new Error('Bits müssen eine Zahl zwischen 1 und 1.000.000 sein.');
  if (raw.actions.some((a) => a.title.toLowerCase() === title.toLowerCase())) throw new Error('Es gibt schon eine Bits-Stufe mit diesem Titel.');
  let effect = {}; let requires = [];
  if (builtEffect) {
    effect = builtEffect.effect; requires = builtEffect.requires;
  } else if (templateId) {
    const tpl = raw.actions.find((x) => x.id === templateId);
    if (!tpl) throw new Error('Unbekannte Effekt-Vorlage.');
    effect = structuredClone(tpl.effect || {});
    requires = structuredClone(tpl.requires || []);
  }
  const id = 'bits_custom_' + crypto.randomBytes(5).toString('hex');
  const action = { id, title, cost, category: 'bits', enabled: true, custom: true, prompt, flavor: prompt, requires, effect, ...(templateId ? { templateId } : {}), ...(builtEffect?.builder ? { builder: builtEffect.builder } : {}), ...(['help', 'harm'].includes(direction) ? { direction } : {}) };
  raw.actions.push(action);
  writeJsonAtomic(bitsFile(), raw);
  return action;
}

// ---------- Effekte bearbeiten, kopieren, wiederherstellen (Baukasten) ----------
// Gemeinsam für Kanalpunkte-Aktionen und Bits-Stufen: kind 'points' (Datei des aktiven Spiel-
// Profils) oder 'bits'.
function editTarget(kind, profileId) {
  if (kind === 'bits') { loadBitsActions(); return { file: bitsFile(), def: bitsDefaultFile(), idPrefix: 'bits_custom_', unit: 'Bits' }; }
  loadActions(profileId);
  return { file: actionsFile(profileId), def: actionsDefaultFile(profileId), idPrefix: 'custom_', unit: 'Punkte' };
}

function checkEdited(a, raw, cfg) {
  const err = actionProblem(a, { categories: raw.categories, keys: cfg.keys, policy: keyPolicy(cfg), strict: false });
  if (err) throw new Error(`So geht es nicht: Die Aktion ${err}.`);
}

// patch: title, prompt, flavor, cost, category, color ('' = Stufenfarbe), cooldownSec (null = Stufe),
// access, onDeath, phase ('live' | 'any'), built ({ effect, requires, builder } aus dem Baukasten).
export function updateAction(kind, id, patch, profileId = 'cs2') {
  const t = editTarget(kind, profileId);
  const cfg = loadConfig();
  const raw = readJson(t.file, null);
  const a = raw.actions.find((x) => x.id === id);
  if (!a) throw new Error(`Unbekannte Aktion: ${id}`);
  const p = patch || {};
  if (p.title !== undefined) {
    const title = String(p.title).trim();
    if (!title || title.length > 45) throw new Error('Der Name braucht 1 bis 45 Zeichen.');
    if (raw.actions.some((x) => x !== a && x.title.toLowerCase() === title.toLowerCase())) throw new Error('Es gibt schon eine Aktion mit diesem Namen.');
    a.title = title;
  }
  if (p.prompt !== undefined) { a.prompt = String(p.prompt).trim().slice(0, 200); a.customText = true; }
  if (p.flavor !== undefined) { a.flavor = String(p.flavor).trim().slice(0, 300); a.customText = true; }
  if (p.cost !== undefined) {
    const cost = Math.round(Number(p.cost));
    if (!Number.isInteger(cost) || cost < 1 || cost > 1000000) throw new Error(`${t.unit} müssen eine Zahl zwischen 1 und 1.000.000 sein.`);
    a.cost = cost;
  }
  if (p.category !== undefined) {
    if (!raw.categories[p.category]) throw new Error(`Unbekannte Stufe "${String(p.category).slice(0, 24)}".`);
    a.category = p.category;
  }
  if (p.color !== undefined) { if (p.color) a.color = String(p.color); else delete a.color; }
  if (p.cooldownSec !== undefined) { if (p.cooldownSec === null || p.cooldownSec === '') delete a.cooldownSec; else a.cooldownSec = Math.round(Number(p.cooldownSec)); }
  if (p.access !== undefined) a.access = normalizeAccess(p.access);
  if (p.onDeath !== undefined) { if (p.onDeath === 'continue') a.onDeath = 'continue'; else delete a.onDeath; }
  if (p.direction !== undefined) { if (['help', 'harm'].includes(p.direction)) a.direction = p.direction; else delete a.direction; }
  if (p.sound !== undefined) { if (['none', 'alarm', 'heal', 'horde', 'chime', 'thunder', 'gift', 'drum'].includes(p.sound)) a.sound = p.sound; else delete a.sound; } // '' = Standard
  if (p.group !== undefined) { if (['heal', 'gifts', 'zombies', 'body', 'world', 'show'].includes(p.group)) a.group = p.group; else delete a.group; } // '' = automatisch
  if (p.game) {
    // Mod-Spiele: Baustein mit Werten (geprüft), ersetzt den Ablauf
    const g = gameBuilt(p.game, p.durationMs ?? a.effect?.durationMs ?? 3000);
    a.effect = { ...g.effect, ...(a.effect?.strength ? { strength: a.effect.strength } : {}), ...(a.effect?.when ? { when: a.effect.when } : {}) };
    a.requires = g.requires; delete a.builder; a.customEffect = true;
  }
  if (p.modEffect) {
    // Baukasten: Baustein, Kombi, Zufalls-Pool oder Schutzengel - mit Stärke und Bedingung
    const e = p.modEffect;
    const eff = {};
    for (const k of ['game', 'combo', 'pool', 'shield', 'strength', 'when']) if (e[k] !== undefined && e[k] !== null) eff[k] = e[k];
    eff.durationMs = Math.round(Number(e.durationMs ?? a.effect?.durationMs ?? 3000));
    const problem = modEffectProblem(eff, { kind });
    if (problem) throw new Error(`So geht es nicht: ${problem}.`);
    a.effect = eff; a.requires = []; delete a.builder; a.customEffect = true;
  }
  if (p.built) {
    a.effect = p.built.effect;
    a.requires = p.built.requires;
    a.builder = p.built.builder;
    a.customEffect = true;
  }
  if (p.scene !== undefined) applyScene(a, raw, p.scene);
  if (p.phase !== undefined) {
    const req = new Set(a.requires || []);
    if (p.phase === 'any') req.delete('live'); else req.add('live');
    a.requires = [...req];
  }
  checkEdited(a, raw, cfg);
  writeJsonAtomic(t.file, raw);
  return a;
}

// Kopie als neue, eigene Aktion - zunächst AUS, damit sie nicht sofort auf Twitch erscheint.
export function copyAction(kind, id, profileId = 'cs2') {
  const t = editTarget(kind, profileId);
  const raw = readJson(t.file, null);
  const a = raw.actions.find((x) => x.id === id);
  if (!a) throw new Error(`Unbekannte Aktion: ${id}`);
  const base = a.title.replace(/ \(Kopie(?: \d+)?\)$/, '');
  let title;
  for (let n = 1; n < 100; n++) {
    const suffix = n === 1 ? ' (Kopie)' : ` (Kopie ${n})`;
    title = base.slice(0, 45 - suffix.length) + suffix;
    if (!raw.actions.some((x) => x.title.toLowerCase() === title.toLowerCase())) break;
  }
  const copy = { ...structuredClone(a), id: t.idPrefix + crypto.randomBytes(5).toString('hex'), title, custom: true, enabled: false, customEffect: true, customText: true };
  delete copy.legacy; delete copy.invalid; delete copy.enabledInFile;
  raw.actions.push(copy);
  if (raw.actions.length > 200) throw new Error('Zu viele Aktionen (höchstens 200).');
  writeJsonAtomic(t.file, raw);
  return copy;
}

// Effekt zwischen Kanalpunkten und Bits verschieben. from: 'points' | 'bits'.
//  - Gibt es den Effekt auf der anderen Seite schon (gleicher Name, z. B. Zomboid: jeder Effekt hat beide),
//    wird er dort eingeschaltet. Sonst entsteht dort eine Kopie (eigener Effekt) mit vorgeschlagenem Preis.
//  - Auf dieser Seite: mitgelieferte Effekte werden ausgeschaltet, eigene gelöscht.
//  - Zufallstopf gibt es bei Bits nicht (Bits ohne Zufall), Hardcore nur bei Bits.
// Gibt { from, to, source, target, created, removed } zurück; Twitch gleicht der Server danach ab.
export function suggestMovedCost(from, cost) {
  const n = from === 'points' ? cost / 2 : cost * 2;
  return Math.max(50, Math.min(1000000, Math.round(n / 50) * 50));
}
// ---------- Preisstufen: mitgelieferte Effekte günstiger oder teurer machen ----------
// Für kleine Kanäle ist ein 5000-Bits-Effekt unerreichbar. Die Stufe rechnet die Preise ALLER mitgelieferten
// Effekte aus dem Katalog neu (eigene Effekte bleiben, wie sie sind) - getrennt für Kanalpunkte und Bits.
export const PRICE_LEVELS = {
  points: { start: 0.2, small: 0.5, normal: 1, high: 2 },
  bits: { start: 0.1, small: 0.3, normal: 1, high: 2 },
};
const niceCost = (kind, v) => {
  if (kind === 'points') { const n = v < 100 ? Math.round(v / 10) * 10 : v < 1000 ? Math.round(v / 25) * 25 : Math.round(v / 50) * 50; return Math.max(10, n); }
  const n = v < 100 ? Math.round(v / 5) * 5 : v < 1000 ? Math.round(v / 25) * 25 : Math.round(v / 50) * 50;
  return Math.max(5, n);
};
export function scaledCost(kind, level, cost) {
  const f = PRICE_LEVELS[kind]?.[level] ?? 1;
  return f === 1 ? cost : niceCost(kind, cost * f);
}
export function priceLevels(cfg, profileId = cfg.game?.profile || 'cs2') {
  const p = cfg.prices?.[safeId(profileId)] || {};
  return { points: PRICE_LEVELS.points[p.points] ? p.points : 'normal', bits: PRICE_LEVELS.bits[p.bits] ? p.bits : 'normal' };
}
// Setzt die Stufe und schreibt die Preise der mitgelieferten Effekte neu. Bits: jede Stufe bleibt in ihrer
// Richtung eindeutig (sonst entscheidet die Cheer-Nachricht), die Reihenfolge bleibt erhalten.
export function applyPriceLevel(cfg, { points, bits } = {}, profileId = cfg.game?.profile || 'cs2') {
  const cur = priceLevels(cfg, profileId);
  const next = { points: points ?? cur.points, bits: bits ?? cur.bits };
  if (!PRICE_LEVELS.points[next.points]) throw new Error('Unbekannte Preisstufe für Kanalpunkte.');
  if (!PRICE_LEVELS.bits[next.bits]) throw new Error('Unbekannte Preisstufe für Bits.');
  const changed = { points: 0, bits: 0 };
  for (const kind of ['points', 'bits']) {
    if (kind === 'points' ? points === undefined : bits === undefined) continue;
    const t = editTarget(kind, profileId);
    const raw = readJson(t.file, null);
    const def = readJson(t.def, null);
    if (!raw || !def) continue;
    const base = new Map(def.actions.map((a) => [a.id, a.cost]));
    const own = raw.actions.filter((a) => !a.custom && base.has(a.id)).sort((x, y) => base.get(x.id) - base.get(y.id));
    const last = new Map();
    for (const a of own) {
      let c = scaledCost(kind, next[kind], base.get(a.id));
      // Bits-Momente (Goldener Kill …) liegen neben der Leiter; bei Stufe „normal“ gilt genau der Katalog
      if (kind === 'bits' && next.bits !== 'normal' && !a.effect?.dynamic) {
        const key = a.hardcore ? 'hc' : (a.direction || '-');
        const prev = last.get(key) || 0;
        if (c <= prev) c = prev + (prev < 100 ? 5 : 25);
        last.set(key, c);
      }
      if (a.cost !== c) { a.cost = c; changed[kind]++; }
    }
    if (kind === 'bits' && next.bits !== 'normal') {
      // eigene Bits-Stufen dürfen nicht auf denselben Betrag fallen: dann die eigene um 1 erhöhen
      const taken = new Set(own.filter((a) => a.enabled !== false && !a.effect?.dynamic).map((a) => `${a.hardcore ? 'hc' : (a.direction || '-')}:${a.cost}`));
      for (const a of raw.actions.filter((x) => x.custom && x.enabled !== false)) {
        const k = (c) => `${a.hardcore ? 'hc' : (a.direction || '-')}:${c}`;
        while (taken.has(k(a.cost))) { a.cost++; changed.bits++; }
        taken.add(k(a.cost));
      }
    }
    writeJsonAtomic(t.file, raw);
  }
  cfg.prices = { ...(cfg.prices || {}), [safeId(profileId)]: next };
  saveConfig(cfg);
  return { levels: next, changed };
}

export function moveAction(from, id, { cost } = {}, profileId = 'cs2') {
  if (!['points', 'bits'].includes(from)) throw new Error('Unbekannte Seite.');
  const to = from === 'points' ? 'bits' : 'points';
  const src = editTarget(from, profileId);
  const dst = editTarget(to, profileId);
  const sraw = readJson(src.file, null);
  const draw = readJson(dst.file, null);
  const a = sraw?.actions.find((x) => x.id === id);
  if (!a) throw new Error(`Unbekannte Aktion: ${id}`);
  if (to === 'bits' && a.effect?.pool) throw new Error('Ein Zufallstopf geht nur bei Kanalpunkten – Bits lösen immer genau das aus, was auf der Stufe steht.');
  if (to === 'points' && a.hardcore) throw new Error('Hardcore-Effekte gibt es nur für Bits.');
  if (a.effect?.dynamic) throw new Error(from === 'bits' ? 'Dieser Bits-Moment gehört fest zu Bits.' : 'Dieser Effekt gehört fest zu Kanalpunkten.');
  let target = draw.actions.find((x) => x.title.toLowerCase() === a.title.toLowerCase());
  let created = false;
  const wanted = cost !== undefined && cost !== null && cost !== '' ? Math.round(Number(cost)) : null;
  if (wanted !== null && (!Number.isInteger(wanted) || wanted < 1 || wanted > 1000000)) throw new Error(`${dst.unit} müssen eine Zahl zwischen 1 und 1.000.000 sein.`);
  if (target) {
    target.enabled = true;
    if (wanted !== null) target.cost = wanted;
  } else {
    if (draw.actions.length >= 200) throw new Error('Zu viele Aktionen (höchstens 200).');
    target = { ...structuredClone(a), id: dst.idPrefix + crypto.randomBytes(5).toString('hex'), custom: true, enabled: true, customEffect: true, customText: true, movedFrom: from };
    delete target.legacy; delete target.invalid; delete target.enabledInFile; delete target.core;
    delete target.scene; // Szenen-Teile liegen in der anderen Liste
    target.cost = wanted ?? suggestMovedCost(from, a.cost);
    if (to === 'bits') target.category = 'bits';
    else if (!draw.categories?.[target.category]) target.category = Object.keys(draw.categories || {})[0];
    // Bits: gleiche Stufe in derselben Richtung vermeiden (sonst entscheidet die Cheer-Nachricht)
    if (to === 'bits') while (draw.actions.some((x) => x.enabled && x.cost === target.cost && (x.direction || null) === (target.direction || null))) target.cost++;
    checkEdited(target, draw, loadConfig());
    draw.actions.push(target);
    created = true;
  }
  let removed = false;
  if (a.custom) { sraw.actions.splice(sraw.actions.indexOf(a), 1); dropSceneRefs(sraw, a.id); removed = true; } else a.enabled = false;
  writeJsonAtomic(dst.file, draw);
  writeJsonAtomic(src.file, sraw);
  return { from, to, source: a.id, target: target.id, title: target.title, cost: target.cost, created, removed };
}

// Mitgelieferte Aktion auf den Auslieferungszustand zurücksetzen (Name, Texte, Stufe, Ablauf, Regeln).
// Preis, An/Aus und Zugriff bleiben - das sind Einstellungen, keine Änderungen am Effekt.
export function restoreAction(kind, id, profileId = 'cs2') {
  const t = editTarget(kind, profileId);
  const raw = readJson(t.file, null);
  const a = raw.actions.find((x) => x.id === id);
  if (!a) throw new Error(`Unbekannte Aktion: ${id}`);
  if (a.custom) throw new Error('Eigene Aktionen haben kein Original.');
  const d = readJson(t.def, null)?.actions?.find((x) => x.id === id);
  if (!d) throw new Error('Für diese Aktion gibt es keine mitgelieferte Vorlage.');
  const ld = localizeAction(structuredClone(d), loadConfig().server.locale);
  for (const k of ['color', 'cooldownSec', 'onDeath', 'builder', 'customEffect', 'customText', 'scene']) delete a[k];
  if (ld.scene) a.scene = ld.scene;
  Object.assign(a, { title: ld.title, prompt: ld.prompt, flavor: ld.flavor, category: ld.category, requires: ld.requires, effect: ld.effect });
  if (ld.direction) a.direction = ld.direction; // Spiel-Pakete: Richtung kommt mit zurück
  writeJsonAtomic(t.file, raw);
  return a;
}

// Auslieferungszustand einer mitgelieferten Aktion (oder null).
export function defaultAction(kind, id, profileId = 'cs2') {
  const file = kind === 'bits' ? bitsDefaultFile() : actionsDefaultFile(profileId);
  const d = readJson(file, null)?.actions?.find((x) => x.id === id);
  return d ? structuredClone(d) : null;
}

// ---------- Einzelne Effekte teilen ----------
export const EFFECT_FORMAT = 'chaoscore-effect';
export function exportEffect(kind, id, profileId = 'cs2') {
  const t = editTarget(kind, profileId);
  const a = readJson(t.file, null).actions.find((x) => x.id === id);
  if (!a) throw new Error(`Unbekannte Aktion: ${id}`);
  const pick = {};
  for (const k of ['title', 'prompt', 'flavor', 'cost', 'category', 'color', 'cooldownSec', 'onDeath', 'requires', 'effect', 'builder']) if (a[k] !== undefined) pick[k] = structuredClone(a[k]);
  return { format: EFFECT_FORMAT, version: 1, kind, game: kind === 'bits' ? null : profileId, exportedAt: new Date().toISOString(), action: pick };
}

// Prüft eine geteilte Effekt-Datei so streng wie ein Preset (rohe kritische Tasten nie erlaubt) und
// legt sie bei commit als eigene, zunächst AUSGESCHALTETE Aktion an.
export function importEffect(data, kind, profileId = 'cs2', { commit = false } = {}) {
  if (!data || typeof data !== 'object' || data.format !== EFFECT_FORMAT || data.version !== 1) throw new Error('Das ist keine ChaosCore-Effekt-Datei.');
  if ((data.kind || 'points') !== kind) throw new Error(kind === 'bits' ? 'Das ist ein Kanalpunkte-Effekt - bitte bei den Kanalpunkten importieren.' : 'Das ist eine Bits-Stufe - bitte bei Bits importieren.');
  if (kind !== 'bits' && data.game && data.game !== profileId) throw new Error(`Dieser Effekt ist für das Spiel-Profil "${String(data.game).slice(0, 20)}" gebaut.`);
  const t = editTarget(kind, profileId);
  const cfg = loadConfig();
  const raw = readJson(t.file, null);
  const src = data.action || {};
  const allowed = ['title', 'prompt', 'flavor', 'cost', 'category', 'color', 'cooldownSec', 'onDeath', 'requires', 'effect', 'builder'];
  const extra = Object.keys(src).find((k) => !allowed.includes(k));
  if (extra) throw new Error(`Die Datei enthält das unbekannte Feld "${extra.slice(0, 30)}".`);
  const a = { id: t.idPrefix + crypto.randomBytes(5).toString('hex'), ...structuredClone(src), custom: true, enabled: false, customEffect: true, customText: true };
  if (kind === 'bits') a.category = 'bits';
  else if (!raw.categories[a.category]) a.category = raw.categories.medium ? 'medium' : Object.keys(raw.categories)[0];
  if (typeof a.title === 'string') {
    a.title = a.title.trim().slice(0, 45);
    let n = 2;
    const base = a.title.slice(0, 40);
    while (raw.actions.some((x) => x.title.toLowerCase() === a.title.toLowerCase()) && n < 100) a.title = `${base} ${n++}`;
  }
  const err = actionProblem(a, { categories: raw.categories, keys: cfg.keys, policy: { critical: cfg.input?.criticalKeys || [], rawCritical: [] }, strict: true });
  if (err) throw new Error(`Der Effekt ${err} - nicht übernommen.`);
  if (commit) {
    if (raw.actions.length >= 200) throw new Error('Zu viele Aktionen (höchstens 200).');
    raw.actions.push(a);
    writeJsonAtomic(t.file, raw);
  }
  return a;
}

export function removeBitsAction(id) {
  const raw = readJson(bitsFile(), null);
  const idx = raw?.actions.findIndex((x) => x.id === id) ?? -1;
  if (idx < 0) throw new Error(`Unbekannte Bits-Aktion: ${id}`);
  if (!raw.actions[idx].custom) throw new Error('Mitgelieferte Bits-Stufen können nur deaktiviert, nicht gelöscht werden.');
  raw.actions.splice(idx, 1);
  dropSceneRefs(raw, id);
  writeJsonAtomic(bitsFile(), raw);
}
