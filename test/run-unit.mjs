// Schneller Lauf nur der Einheitentests (test/unit-*.mjs), jeweils als eigener Prozess mit eigenem
// Datenordner. Dauert Sekunden statt Minuten und eignet sich zum Arbeiten an einer einzelnen Stelle.
//   npm run test:unit                 alle Einheitentests
//   npm run test:unit -- scenes db    nur Dateien, deren Name einen der Begriffe enthält
// Der volle Lauf (npm test) ruft dieselben Dateien ebenfalls auf.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(DIR, '..');
const filters = process.argv.slice(2).map((a) => a.toLowerCase());
const files = fs.readdirSync(DIR).filter((f) => /^unit-.+\.mjs$/.test(f))
  .filter((f) => !filters.length || filters.some((x) => f.toLowerCase().includes(x))).sort();
if (!files.length) { console.error(`Kein Einheitentest passt zu: ${filters.join(', ')}`); process.exit(1); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ucc-unit-'));
let failed = 0;
for (const f of files) {
  const started = Date.now();
  const data = path.join(tmp, f.replace(/\.mjs$/, ''), 'data');
  const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(DIR, f)], {
    cwd: ROOT, encoding: 'utf8', timeout: 120000,
    env: { ...process.env, UCC_DATA_DIR: data, NO_COLOR: '1', UCC_NO_OPEN: '1' },
  });
  // Jeder Einheitentest meldet am Ende eine Zeile "<NAME>-OK"
  const ok = r.status === 0 && /\b[A-Z][A-Z0-9-]*-OK\b/.test(r.stdout || '');
  const ms = Date.now() - started;
  if (ok) console.log(`  ✔ ${f} (${ms} ms)`);
  else {
    failed++;
    console.log(`  ✖ ${f} (${ms} ms)\n${String((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-25).map((l) => `      ${l}`).join('\n')}`);
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n✖ ${failed} von ${files.length} Einheitentests fehlgeschlagen` : `\n✔ ${files.length} Einheitentests bestanden`);
process.exit(failed ? 1 : 0);
