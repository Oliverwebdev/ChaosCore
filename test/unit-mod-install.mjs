// Mod-Installation mit Rückweg: gesperrte Dateien (Zomboid läuft) lassen die alte Mod unverändert.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const { installMod } = await import('../src/games/adapters/pz.js');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ucc-pz-'));
const cfg = { pz: { pzDir: base } };
const target = path.join(base, 'mods', 'ChaosCore');
fs.mkdirSync(target, { recursive: true });
fs.writeFileSync(path.join(target, 'alt.txt'), 'alte Mod');
const locked = (fail) => ({ ...fs, renameSync: (a, b) => { if (fail(a, b)) throw Object.assign(new Error('busy'), { code: 'EBUSY' }); return fs.renameSync(a, b); } });

// 1. Alte Mod lässt sich nicht wegschieben (gesperrt) -> alte bleibt, Hinweis "schließen"
assert.throws(() => installMod(cfg, ROOT, { fsx: locked((a) => a === target) }), /unverändert.*schließen/s);
assert.equal(fs.readFileSync(path.join(target, 'alt.txt'), 'utf8'), 'alte Mod');
assert.ok(!fs.existsSync(`${target}.new`), 'keine Reste');
// 2. Neue lässt sich nicht einsetzen -> alte zurück
assert.throws(() => installMod(cfg, ROOT, { fsx: locked((a) => a.endsWith('.new')) }), /wiederhergestellt/);
assert.equal(fs.readFileSync(path.join(target, 'alt.txt'), 'utf8'), 'alte Mod');
assert.ok(!fs.existsSync(`${target}.old`) && !fs.existsSync(`${target}.new`));
// 3. Normalfall: neue Mod drin, alte weg, keine Reste
const st = installMod(cfg, ROOT);
assert.ok(st.installed && !st.outdated, JSON.stringify(st));
assert.ok(!fs.existsSync(path.join(target, 'alt.txt')) && !fs.existsSync(`${target}.old`));
fs.rmSync(base, { recursive: true, force: true });
console.log('MODINSTALL-OK');
