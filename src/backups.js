// Automatische Sicherungen der Einstellungen (vor Update, Import, Preset, Spielwechsel, Wiederherstellen).
//
// Gesichert werden die Einstellungsdateien im Datenordner (config.json, Aktionen, Belohnungs-Zuordnung …)
// und - wenn übergeben - die Datenbank (Statistik, Saison, Highlights) als konsistente Kopie
// (SQLite "VACUUM INTO"). NICHT gesichert werden Zugangsdaten (Twitch-Login, Upload-Konten, OBS-Passwort,
// KI-Schlüssel): Ein altes Token zurückzuspielen bringt nichts und eine Sicherung soll gefahrlos
// weitergegeben werden können. Clips, Protokolle und heruntergeladene Werkzeuge bleiben ebenfalls außen vor.
//
// Wiederherstellen schreibt die Dateien nicht im laufenden Betrieb zurück (unter Windows ist die
// Datenbank geöffnet und gesperrt), sondern legt sie in "restore-pending" ab. Beim nächsten Start
// spielt applyPendingRestore() sie zurück, bevor Einstellungen oder Datenbank geladen werden.
import fs from 'node:fs';
import path from 'node:path';

import { DATA } from './config.js';

export const KEEP = 10;
const SECRET_FILES = new Set(['tokens.json', 'upload-tokens.json', 'upload-apps.json', 'obs-secret.json', 'ai-key.json']);
const DB_FILE = 'ucc.db';
const REASONS = new Set(['manual', 'update', 'import', 'preset', 'game', 'restore', 'start', 'migrate', 'recipe']);
const ID_RE = /^\d{8}-\d{6}-\d{3}-[a-z]+$/;

const dir = () => path.join(DATA, 'backups');
const pendingDir = () => path.join(DATA, 'restore-pending');

// Welche Dateien aus dem Datenordner gehören in eine Sicherung? Nur Einstellungs-JSON der obersten
// Ebene, ohne Geheimnisse.
function settingsFiles() {
  let names = [];
  try { names = fs.readdirSync(DATA, { withFileTypes: true }).filter((d) => d.isFile() && d.name.endsWith('.json')).map((d) => d.name); } catch { return []; }
  return names.filter((n) => !SECRET_FILES.has(n)).sort();
}

function stamp(d = new Date()) {
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${p(d.getMilliseconds(), 3)}`;
}

function dirSize(d) {
  let n = 0;
  for (const f of fs.readdirSync(d)) { try { n += fs.statSync(path.join(d, f)).size; } catch { /* weg */ } }
  return n;
}

// Legt eine Sicherung an und gibt ihre Kurzbeschreibung zurück. db: Objekt aus openDb() (optional).
export function createBackup(reason = 'manual', { db = null, note = '', version = '' } = {}) {
  const why = REASONS.has(reason) ? reason : 'manual';
  fs.mkdirSync(dir(), { recursive: true });
  let id = `${stamp()}-${why}`;
  for (let i = 0; fs.existsSync(path.join(dir(), id)); i++) id = `${stamp(new Date(Date.now() + i + 1))}-${why}`;
  const tmp = path.join(dir(), `.tmp-${id}`);
  fs.mkdirSync(tmp, { recursive: true });
  try {
    const files = [];
    for (const n of settingsFiles()) { fs.copyFileSync(path.join(DATA, n), path.join(tmp, n)); files.push(n); }
    if (db?.raw) {
      const target = path.join(tmp, DB_FILE).replace(/'/g, "''");
      db.raw.exec(`VACUUM INTO '${target}'`);
      files.push(DB_FILE);
    }
    const meta = { id, reason: why, created: Date.now(), note: String(note || '').slice(0, 200), version: String(version || ''), files };
    fs.writeFileSync(path.join(tmp, 'backup.json'), JSON.stringify(meta, null, 2));
    fs.renameSync(tmp, path.join(dir(), id));
    prune();
    return { ...meta, size: dirSize(path.join(dir(), id)) };
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw e;
  }
}

// Behält die neuesten KEEP Sicherungen - und zusätzlich immer die neueste tägliche ("start"), damit
// viele Importe/Spielwechsel hintereinander nicht den letzten ruhigen Stand verdrängen.
export function prune(keep = KEEP) {
  const all = listBackups();
  const daily = all.find((b) => b.reason === 'start');
  const migrate = all.find((b) => b.reason === 'migrate'); // der Stand vor dem Umbau bleibt immer erhalten
  for (const b of all.slice(keep)) if (b !== daily && b !== migrate) fs.rmSync(path.join(dir(), b.id), { recursive: true, force: true });
}

export function listBackups() {
  let names = [];
  try { names = fs.readdirSync(dir()).filter((n) => ID_RE.test(n)); } catch { return []; }
  const out = [];
  for (const n of names) {
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(dir(), n, 'backup.json'), 'utf8'));
      out.push({ id: n, reason: meta.reason, created: meta.created, note: meta.note || '', version: meta.version || '', files: meta.files || [], size: dirSize(path.join(dir(), n)) });
    } catch { /* unvollständig - ignorieren */ }
  }
  return out.sort((a, b) => b.created - a.created || (b.id > a.id ? 1 : -1));
}

// Merkt eine Sicherung zum Zurückspielen beim nächsten Start vor. Vorher wird der jetzige Stand
// selbst gesichert ("restore"), damit auch das Wiederherstellen rückgängig gemacht werden kann.
export function scheduleRestore(id, { db = null, version = '' } = {}) {
  if (!ID_RE.test(String(id))) throw new Error('Unbekannte Sicherung');
  const src = path.join(dir(), id);
  if (!fs.existsSync(path.join(src, 'backup.json'))) throw new Error('Unbekannte Sicherung');
  const before = createBackup('restore', { db, version, note: `vor dem Wiederherstellen von ${id}` });
  fs.rmSync(pendingDir(), { recursive: true, force: true });
  fs.mkdirSync(pendingDir(), { recursive: true });
  const meta = JSON.parse(fs.readFileSync(path.join(src, 'backup.json'), 'utf8'));
  for (const n of meta.files || []) {
    if (n !== path.basename(n) || SECRET_FILES.has(n)) continue;
    if (fs.existsSync(path.join(src, n))) fs.copyFileSync(path.join(src, n), path.join(pendingDir(), n));
  }
  fs.writeFileSync(path.join(pendingDir(), 'restore.json'), JSON.stringify({ from: id, at: Date.now() }));
  return { from: id, safety: before.id };
}

export function pendingRestore() {
  try { return JSON.parse(fs.readFileSync(path.join(pendingDir(), 'restore.json'), 'utf8')); } catch { return null; }
}

export function cancelRestore() { fs.rmSync(pendingDir(), { recursive: true, force: true }); }

// Beim Start aufrufen, BEVOR Einstellungen oder Datenbank geöffnet werden.
// Gibt die Id der zurückgespielten Sicherung zurück (oder null).
export function applyPendingRestore() {
  const info = pendingRestore();
  if (!info) { if (fs.existsSync(pendingDir())) cancelRestore(); return null; }
  for (const n of fs.readdirSync(pendingDir())) {
    if (n === 'restore.json' || n !== path.basename(n) || SECRET_FILES.has(n)) continue;
    if (n === DB_FILE) for (const side of ['-wal', '-shm']) fs.rmSync(path.join(DATA, DB_FILE + side), { force: true });
    fs.copyFileSync(path.join(pendingDir(), n), path.join(DATA, n));
  }
  cancelRestore();
  return info.from;
}
