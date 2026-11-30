// Läuft als eigener Prozess mit UCC_DATA_DIR (siehe run-test.js "Sicherungen").
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const { DATA } = await import('../src/config.js');
const { openDb } = await import('../src/db.js');
const B = await import('../src/backups.js');

fs.mkdirSync(DATA, { recursive: true });
fs.writeFileSync(path.join(DATA, 'config.json'), JSON.stringify({ v: 1 }));
fs.writeFileSync(path.join(DATA, 'actions.json'), JSON.stringify({ a: 1 }));
for (const s of ['tokens.json', 'upload-tokens.json', 'obs-secret.json', 'ai-key.json', 'upload-apps.json']) fs.writeFileSync(path.join(DATA, s), '{"secret":"geheim-123"}');
const db = openDb();
db.raw.exec("CREATE TABLE IF NOT EXISTS probe (v TEXT); DELETE FROM probe; INSERT INTO probe VALUES ('alt')");

const b1 = B.createBackup('manual', { db, note: 'erste' });
assert.deepEqual(b1.files.sort(), ['actions.json', 'config.json', 'ucc.db']);
const inDir = fs.readdirSync(path.join(DATA, 'backups', b1.id));
assert.ok(!inDir.some((n) => /token|secret|key|apps/.test(n)), `Geheimnisse in der Sicherung: ${inDir}`);
assert.ok(!fs.readFileSync(path.join(DATA, 'backups', b1.id, 'config.json'), 'utf8').includes('geheim'));

// Stand ändern, dann Wiederherstellen vormerken
fs.writeFileSync(path.join(DATA, 'config.json'), JSON.stringify({ v: 2 }));
db.raw.exec("UPDATE probe SET v = 'neu'");
const r = B.scheduleRestore(b1.id, { db });
assert.equal(r.from, b1.id);
assert.ok(B.pendingRestore(), 'vorgemerkt');
assert.equal(B.listBackups()[0].reason, 'restore', 'Sicherheitskopie vor dem Wiederherstellen');
assert.throws(() => B.scheduleRestore('../../etc'), /Unbekannte Sicherung/);
db.close();
assert.equal(B.applyPendingRestore(), b1.id);
assert.equal(JSON.parse(fs.readFileSync(path.join(DATA, 'config.json'), 'utf8')).v, 1, 'config zurück');
assert.equal(fs.readFileSync(path.join(DATA, 'tokens.json'), 'utf8'), '{"secret":"geheim-123"}', 'Login unangetastet');
const db2 = openDb();
assert.equal(db2.raw.prepare('SELECT v FROM probe').get().v, 'alt', 'Datenbank zurück');
assert.equal(B.pendingRestore(), null);
assert.equal(B.applyPendingRestore(), null, 'nichts doppelt');

// Aufräumen: höchstens KEEP
for (let i = 0; i < B.KEEP + 4; i++) B.createBackup('start');
let all = B.listBackups();
assert.equal(all.length, B.KEEP);
assert.equal(fs.readdirSync(path.join(DATA, 'backups')).filter((n) => !n.startsWith('.')).length, B.KEEP);
// Viele Importe hintereinander verdrängen die neueste tägliche Sicherung nicht
for (let i = 0; i < B.KEEP + 2; i++) B.createBackup('import');
all = B.listBackups();
assert.equal(all.length, B.KEEP + 1);
assert.equal(all.filter((b) => b.reason === 'start').length, 1, 'tägliche Sicherung bleibt');
db2.close();
console.log('BACKUPS-OK');
