// Läuft als eigener Prozess mit UCC_DATA_DIR (siehe run-test.js "Absturzsicheres Speichern").
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const { DATA, loadConfig, saveConfig, recoveredFiles } = await import('../src/config.js');
const A = await import('../src/atomic-file.js');
const S = await import('../src/secret-store.js');

fs.mkdirSync(DATA, { recursive: true });
const f = path.join(DATA, 'probe.json');

// 1. Schreiben lässt keine Zwischendateien liegen, hebt den letzten guten Stand als .bak auf
A.writeJsonAtomic(f, { v: 1 });
A.writeJsonAtomic(f, { v: 2 });
assert.deepEqual(JSON.parse(fs.readFileSync(f, 'utf8')), { v: 2 });
assert.deepEqual(JSON.parse(fs.readFileSync(`${f}.bak`, 'utf8')), { v: 1 });
assert.ok(!fs.readdirSync(DATA).some((n) => n.endsWith('.tmp')), 'Zwischendatei liegen geblieben');

// 2. Eine kaputte Datei wird nicht als .bak übernommen
fs.writeFileSync(f, '{"v": 3');
A.writeJsonAtomic(f, { v: 4 });
assert.deepEqual(JSON.parse(fs.readFileSync(`${f}.bak`, 'utf8')), { v: 1 }, 'kaputter Stand darf die .bak nicht überschreiben');

// 3. Halb geschriebene Datei (Absturz) -> Wiederherstellung aus .bak, kaputte Datei bleibt erhalten
fs.writeFileSync(f, '{"v": 5, "hal');
let seen = null;
const r = A.readJsonWithRecovery(f, null, (file, broken) => { seen = broken; });
assert.equal(r.recovered, true);
assert.deepEqual(r.value, { v: 1 });
assert.ok(seen && fs.existsSync(seen), 'kaputte Datei beiseitegelegt');
assert.deepEqual(JSON.parse(fs.readFileSync(f, 'utf8')), { v: 1 }, 'Hauptdatei repariert');

// 4. Ohne .bak bleibt es beim klaren Fehler; fehlende Datei -> fallback
const g = path.join(DATA, 'ohne-bak.json');
fs.writeFileSync(g, '{kaputt');
assert.throws(() => A.readJsonWithRecovery(g, null), SyntaxError);
assert.equal(A.readJsonWithRecovery(path.join(DATA, 'fehlt.json'), 'x').value, 'x');

// 5. Rechte für Geheimnisse
if (process.platform !== 'win32') {
  A.writeFileAtomic(path.join(DATA, 'geheim.json'), '{}', { mode: 0o600 });
  assert.equal(fs.statSync(path.join(DATA, 'geheim.json')).mode & 0o777, 0o600);
}

// 6. config.json: halb geschrieben -> ChaosCore startet trotzdem mit dem letzten guten Stand
const cfg = loadConfig();
cfg.server.port = 8123; saveConfig(cfg);
cfg.server.port = 8124; saveConfig(cfg);
fs.writeFileSync(path.join(DATA, 'config.json'), '{"server": {"po');
const back = loadConfig();
assert.equal(back.server.port, 8123, 'letzter guter Stand');
assert.ok(recoveredFiles.some((x) => x.file === 'config.json'), 'Wiederherstellung gemeldet');

// 7. Zugangsdaten: Verschlüsselung schlägt fehl -> Klartext nur mit gemerktem Fehler, Diagnose erkennt Klartext
assert.equal(S.hasPlaintext({ protected: true, value: 'abc' }), false);
assert.equal(S.hasPlaintext({ protected: false, value: 'abc' }), true);
assert.equal(S.hasPlaintext({ youtube: { protected: true, value: 'a' }, tiktok: { protected: false, value: 'b' } }), true);
assert.equal(S.openSecret(S.sealSecret('pw-123')), 'pw-123');

console.log('ATOMIC-OK');
