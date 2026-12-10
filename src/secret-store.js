// Twitch-Login verschlüsselt speichern. Unter Windows mit der eingebauten Benutzer-Verschlüsselung
// (DPAPI, "CurrentUser"): nur dieses Windows-Konto auf diesem PC kann die Datei wieder lesen - ein
// anderes Programm, das die Datei kopiert, kann damit auf einem anderen PC nichts anfangen.
// Andere Systeme: wie bisher als Datei mit eingeschränkten Rechten.
//
// Node hat keinen direkten DPAPI-Zugang; PowerShell (gehört zu jedem Windows) übernimmt das. Die
// Daten laufen über stdin/stdout, nie über die Befehlszeile.
import { spawnSync } from 'node:child_process';

const PS_PROTECT = `
Add-Type -AssemblyName System.Security
$in = [Console]::In.ReadToEnd().Trim()
$b = [Convert]::FromBase64String($in)
$e = [Text.Encoding]::UTF8.GetBytes('ChaosCore')
$o = [Security.Cryptography.ProtectedData]::__OP__($b, $e, [Security.Cryptography.DataProtectionScope]::CurrentUser)
[Console]::Out.Write([Convert]::ToBase64String($o))
`;

function powershell(op, b64) {
  const script = PS_PROTECT.replace('__OP__', op);
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
    { input: b64, encoding: 'utf8', windowsHide: true, timeout: 20000 });
  if (r.status !== 0 || !r.stdout) throw new Error((r.stderr || r.error?.message || 'PowerShell-Fehler').trim().slice(0, 200));
  return r.stdout.trim();
}

// Nur für Tests: umkehrbare Ersatz-"Verschlüsselung", damit der Weg auch ohne Windows prüfbar ist.
const testCrypt = {
  protect: (b64) => Buffer.from(b64, 'base64').map((x) => x ^ 0x5a).toString('base64'),
  unprotect: (b64) => Buffer.from(b64, 'base64').map((x) => x ^ 0x5a).toString('base64'),
};

export function cryptoAvailable() {
  return process.env.UCC_TEST_TOKEN_CRYPT === '1' || (process.platform === 'win32' && process.env.UCC_NO_DPAPI !== '1');
}

export function protect(text) {
  const b64 = Buffer.from(text, 'utf8').toString('base64');
  return process.env.UCC_TEST_TOKEN_CRYPT === '1' ? testCrypt.protect(b64) : powershell('Protect', b64);
}

export function unprotect(b64) {
  const out = process.env.UCC_TEST_TOKEN_CRYPT === '1' ? testCrypt.unprotect(b64) : powershell('Unprotect', b64);
  return Buffer.from(out, 'base64').toString('utf8');
}

// ---------- Gemeinsamer Speicherweg für alle Zugangsdaten (OBS-Passwort, KI-Schlüssel, Upload-Konten) ----------
// Vorher hatte jedes Modul seine eigene Kopie dieses Wegs, und jede fiel bei einem Verschlüsselungsfehler
// still auf Klartext zurück. Jetzt gibt es genau einen Weg: Gelingt die Verschlüsselung nicht, wird das
// protokolliert und gemerkt, und die Diagnose zeigt jede unverschlüsselte Datei als Warnung an.
let lastSealError = '';
export const sealError = () => lastSealError;

// Text -> { protected, value } zum Speichern.
export function sealSecret(text) {
  const value = String(text ?? '');
  if (!cryptoAvailable()) return { protected: false, value };
  try {
    const rec = { protected: true, value: protect(value) };
    lastSealError = '';
    return rec;
  } catch (e) {
    lastSealError = String(e?.message || e).slice(0, 200);
    console.warn(`Zugangsdaten konnten nicht verschlüsselt werden (${lastSealError}) - sie werden vorerst unverschlüsselt gespeichert.`);
    return { protected: false, value };
  }
}

// { protected, value } -> Text. Wirft, wenn sich ein verschlüsselter Wert nicht entschlüsseln lässt.
export function openSecret(rec) {
  if (!rec) return '';
  return rec.protected ? unprotect(rec.value) : String(rec.value ?? '');
}

// Enthält ein gespeicherter Datensatz (oder eine Sammlung davon, z. B. je Plattform) Klartext?
export function hasPlaintext(data) {
  if (!data || typeof data !== 'object') return false;
  if ('protected' in data && 'value' in data) return data.protected !== true && data.value !== '';
  return Object.values(data).some((v) => hasPlaintext(v));
}

// Welche gespeicherten Zugangsdaten liegen unverschlüsselt im Datenordner? (für Diagnose und Dashboard-Ampel)
// Nur unter Windows sinnvoll: ohne DPAPI gibt es keine Verschlüsselung, dann ist Klartext der Normalfall.
export const SECRET_FILES = { 'obs-secret.json': 'OBS-Passwort', 'ai-key.json': 'KI-Schlüssel', 'upload-tokens.json': 'YouTube-/TikTok-Anmeldung', 'upload-apps.json': 'eigene Upload-App-Daten' };
export function plaintextSecrets(dataDir, readJsonFile) {
  const out = [];
  for (const [file, label] of Object.entries(SECRET_FILES)) {
    const data = readJsonFile(`${dataDir}/${file}`);
    if (data && hasPlaintext(data)) out.push(label);
  }
  return out;
}
