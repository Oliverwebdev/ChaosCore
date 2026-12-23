// Läuft als eigener Prozess mit UCC_DATA_DIR (siehe run-test.js "Datenbank-Migrationen").
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

const { DATA } = await import('../src/config.js');
const { openDb, SCHEMA_VERSION, transaction } = await import('../src/db.js');
fs.mkdirSync(DATA, { recursive: true });
const cols = (d, t) => d.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
const ver = (d) => Number(d.prepare('PRAGMA user_version').get().user_version);

// 1. Alte Datenbank von vor 2.0: Tabellen ohne die späteren Spalten, user_version 0
const oldFile = path.join(DATA, 'alt.db');
let raw = new DatabaseSync(oldFile);
raw.exec(`CREATE TABLE highlights (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, offset_sec REAL, type TEXT, score INTEGER, title TEXT,
  users TEXT, status TEXT, marker_id TEXT, clip_id TEXT, clip_url TEXT, edit_url TEXT, video_file TEXT);
  CREATE TABLE bits_credit (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, user_name TEXT, kind TEXT NOT NULL, effect_id TEXT NOT NULL,
  minutes INTEGER DEFAULT 0, remaining_ms INTEGER DEFAULT 0, bits INTEGER DEFAULT 0, state TEXT NOT NULL, auto INTEGER DEFAULT 1, reason TEXT, created_at INTEGER, updated_at INTEGER);
  INSERT INTO bits_credit (kind, effect_id, state) VALUES ('fx', 'e1', 'credit');`);
raw.close();
let db = openDb(oldFile);
assert.equal(ver(db.raw), SCHEMA_VERSION);
assert.ok(cols(db.raw, 'highlights').includes('short_file') && cols(db.raw, 'highlights').includes('ai'));
assert.ok(cols(db.raw, 'bits_credit').includes('unit'));
assert.ok(cols(db.raw, 'redemption_events').includes('step'), 'Zeitleisten-Tabelle nachgerüstet');
assert.equal(db.raw.prepare('SELECT unit FROM bits_credit').get().unit, 'minute', 'alte Guthaben bekommen den Standard');
db.raw.close();

// 2. Datenbank aus 2.2 (Spalten schon da, aber user_version 0) -> kein Fehler, nur Version gesetzt
raw = new DatabaseSync(oldFile); raw.exec('PRAGMA user_version = 0'); raw.close();
db = openDb(oldFile); assert.equal(ver(db.raw), SCHEMA_VERSION); db.raw.close();

// 3. Zweites Öffnen ändert nichts
db = openDb(oldFile); assert.equal(ver(db.raw), SCHEMA_VERSION); db.raw.close();

// 3b. Rückweg: Vor der Umstellung einer 2.7-Datenbank (Schema 4) bleibt eine Kopie liegen, die 2.7 weiter öffnen kann
const f27 = path.join(DATA, 'v27.db');
db = openDb(f27); db.record({ redemptionId: 'alt-1', userId: 'u1', userName: 'Anna', rewardId: 'r', actionId: 'a', category: 'c', cost: 1 }); db.raw.close();
raw = new DatabaseSync(f27);
raw.exec(`DROP INDEX idx_red_review; DROP INDEX idx_red_twitch; DROP TABLE seen_messages; ALTER TABLE bits_credit DROP COLUMN red_id;
  ${['game_state', 'game_note', 'twitch_want', 'twitch_state', 'twitch_tries', 'review'].map((c) => `ALTER TABLE redemptions DROP COLUMN ${c};`).join(' ')} PRAGMA user_version = 4;`);
raw.close();
db = openDb(f27);
assert.equal(ver(db.raw), SCHEMA_VERSION); assert.equal(db.raw.prepare("SELECT status FROM redemptions WHERE redemption_id = 'alt-1'").get().status, 'received', 'alte Einlösung unverändert');
db.raw.close();
const back = new DatabaseSync(`${f27}.schema4.bak`);
assert.equal(ver(back), 4); assert.equal(back.prepare('SELECT user_name n FROM redemptions').get().n, 'Anna'); assert.ok(!cols(back, 'redemptions').includes('game_state'));
back.close();
assert.ok(!fs.existsSync(path.join(DATA, 'neu.db.schema0.bak')));

// 4. Datenbank einer neueren ChaosCore-Version -> klare Meldung statt stiller Fehler
raw = new DatabaseSync(oldFile); raw.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 5}`); raw.close();
assert.throws(() => openDb(oldFile), /neueren ChaosCore-Version/);

// 5. Transaktion: Fehler mittendrin -> nichts geschrieben; Zuschauer löschen ist vollständig
db = openDb(path.join(DATA, 'neu.db'));
db.raw.exec("CREATE TABLE probe (v TEXT)");
assert.throws(() => transaction(db.raw, () => { db.raw.exec("INSERT INTO probe VALUES ('a')"); throw new Error('Abbruch'); }), /Abbruch/);
assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM probe').get().n, 0, 'zurückgerollt');
// Zeitleiste: jede Einlösung bekommt ihre Schritte in Reihenfolge, und die Datenschutz-Löschung nimmt sie mit
const rid = db.record({ redemptionId: 'tw-1', userId: 'u1', userName: 'Anna', rewardId: 'r1', actionId: 'a1', category: 'c', cost: 500 });
assert.equal(db.record({ redemptionId: 'tw-1', userId: 'u1', userName: 'Anna', rewardId: 'r1', actionId: 'a1', category: 'c', cost: 500 }), null, 'doppelt');
db.set(rid, 'queued');
db.set(rid, 'running', { started: Date.now() });
db.event(rid, 'game_ok', 'spawn_zombies {"n":3}');
db.set(rid, 'refunded', { reason: 'Cooldown läuft noch' });
db.event(rid, 'twitch', 'CANCELED');
const tl = db.timeline(rid);
assert.equal(tl.source, 'twitch');
assert.equal(tl.status, 'refunded');
assert.deepEqual(tl.events.map((e) => e.step), ['received', 'queued', 'running', 'game_ok', 'refunded', 'twitch']);
assert.equal(tl.events[0].detail, 'twitch · 500');
assert.equal(tl.events[4].detail, 'Cooldown läuft noch');
assert.equal(db.timeline(rid + 999), null);
const bid = db.record({ redemptionId: 'bits_u9_1_100', userId: 'u9', userName: 'Bo', rewardId: null, actionId: 'b1', category: 'bits', cost: 100 });
assert.equal(db.timeline(bid).source, 'bits');
assert.equal(db.recent(5)[0].id, bid, 'Verlauf liefert die ID für die Zeitleiste');
db.addViewer('u1', 'Anna', 2);
db.addSeasonViewer('u1', 'Anna', 2);
assert.ok(db.deleteViewer('u1') >= 2);
assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM season_viewers WHERE user_id = 'u1'").get().n, 0);
assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM redemption_events WHERE red_id = ?').get(rid).n, 0, 'Zeitleiste mitgelöscht');
assert.ok(db.timeline(bid).events.length > 0, 'andere Zuschauer bleiben');

// 6. Season wechseln: alte beendet, neue offen
const s1 = db.currentSeason();
db.addSeasonViewer('u2', 'Ben', 5);
assert.deepEqual(db.endSeason(), { name: 'Ben', chaos: 5 });
assert.notEqual(db.currentSeason(), s1);
assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM seasons WHERE ended_at IS NULL').get().n, 1, 'genau eine offene Season');

// 7. Neustart nach Absturz: game_ok in der Zeitleiste heißt "lief schon" (nicht erstatten)
const gr = db.record({ redemptionId: 'tw-ran', userId: 'u9', userName: 'Cleo', rewardId: 'rw', actionId: 'a', category: 's', cost: 5 });
assert.equal(db.gameRan('tw-ran'), false);
db.event(gr, 'game_failed', 'zombies: mercy');
assert.equal(db.gameRan('tw-ran'), false, 'abgelehnt zählt nicht');
db.event(gr, 'game_ok', 'zombies');
assert.equal(db.gameRan('tw-ran'), true);
assert.equal(db.gameRan('gibt-es-nicht'), false);
db.raw.close();

console.log('DB-OK');
