// Absturzsicheres Schreiben von Einstellungsdateien.
//
// Direktes fs.writeFileSync() kürzt die Datei zuerst und schreibt dann: Wird ChaosCore genau dazwischen
// beendet (Absturz, Stromausfall, Task-Manager), bleibt eine leere oder halbe Datei zurück - und beim
// nächsten Start bricht loadConfig() mit "config.json ist kaputt" ab.
//
// Hier wird stattdessen erst eine Zwischendatei vollständig geschrieben und auf die Platte gebracht
// (fsync), dann per Umbenennen an die Stelle der alten gesetzt. Das Umbenennen ist auf demselben
// Laufwerk atomar: Es gibt danach entweder die alte oder die neue Datei, nie eine halbe.
//
// Zusätzlich bleibt der letzte lesbare Stand als "<datei>.bak" liegen. readJsonWithRecovery() greift
// darauf zurück, falls die Hauptdatei trotzdem einmal unlesbar ist (z. B. von Hand kaputt bearbeitet).
import fs from 'node:fs';
import path from 'node:path';

const SLEEP = new Int32Array(new SharedArrayBuffer(4));
const RETRY_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);

// Unter Windows kann das Umbenennen kurz scheitern, solange ein anderes Programm (Virenscanner,
// Spiel, Editor) die Zieldatei gerade geöffnet hat - dann kurz erneut versuchen.
function renameWithRetry(from, to) {
  for (let i = 0; ; i++) {
    try { fs.renameSync(from, to); return; } catch (e) {
      if (i >= 20 || !RETRY_CODES.has(e.code)) throw e;
      Atomics.wait(SLEEP, 0, 0, 15);
    }
  }
}

function isReadableJson(file) {
  try { JSON.parse(fs.readFileSync(file, 'utf8')); return true; } catch { return false; }
}

// Schreibt text atomar nach file. mode: Dateirechte (z. B. 0o600 für Geheimnisse).
// backup: vor dem Ersetzen den bisherigen, lesbaren Stand als "<file>.bak" aufheben.
export function writeFileAtomic(file, text, { mode, backup = false } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  let fd;
  try {
    fd = fs.openSync(tmp, 'w', mode);
    fs.writeSync(fd, text);
    try { fs.fsyncSync(fd); } catch { /* manche Dateisysteme kennen kein fsync - Umbenennen bleibt atomar */ }
    fs.closeSync(fd);
    fd = undefined;
    if (mode !== undefined) { try { fs.chmodSync(tmp, mode); } catch { /* Windows */ } }
    if (backup && fs.existsSync(file) && isReadableJson(file)) {
      try { fs.copyFileSync(file, `${file}.bak`); } catch { /* ohne Sicherungskopie trotzdem speichern */ }
    }
    renameWithRetry(tmp, file);
  } catch (e) {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch { /* schon zu */ } }
    try { fs.rmSync(tmp, { force: true }); } catch { /* egal */ }
    throw e;
  }
}

// JSON atomar schreiben (eingerückt wie bisher). Einstellungsdateien behalten standardmäßig eine .bak.
export function writeJsonAtomic(file, value, { mode, backup = true, indent = 2 } = {}) {
  writeFileAtomic(file, JSON.stringify(value, null, indent), { mode, backup });
}

// Liest eine JSON-Datei. Ist sie unlesbar, wird der letzte gute Stand (.bak) genommen und die kaputte
// Datei als "<file>.broken-<zeit>" beiseitegelegt, damit nichts verloren geht und man sie ansehen kann.
// Rückgabe: { value, recovered, brokenFile } - value ist fallback, wenn die Datei fehlt.
// Ist weder die Datei noch die .bak lesbar, wird der ursprüngliche Lesefehler geworfen.
// onRecover(file, brokenFile): wird nach einer Wiederherstellung aufgerufen (Protokoll, Diagnose).
export function readJsonWithRecovery(file, fallback, onRecover) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return { value: fallback, recovered: false, brokenFile: null };
    throw e;
  }
  try { return { value: JSON.parse(raw), recovered: false, brokenFile: null }; } catch (parseError) {
    let good;
    try { good = JSON.parse(fs.readFileSync(`${file}.bak`, 'utf8')); } catch { throw parseError; }
    const brokenFile = `${file}.broken-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    try { fs.renameSync(file, brokenFile); } catch { /* dann eben nur überschreiben */ }
    writeJsonAtomic(file, good, { backup: false });
    if (onRecover) onRecover(file, brokenFile);
    return { value: good, recovered: true, brokenFile };
  }
}
