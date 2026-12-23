// SQLite-Protokoll (eingebautes node:sqlite, keine Installation nötig).
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATA, ensureData } from './config.js';

const SESSION_GAP_MS = 6 * 3600 * 1000;

// KI-Vorschlag eines Highlights (JSON in der Spalte ai)
function parseAi(v) { if (!v) return null; try { return JSON.parse(v); } catch { return null; } }

// Mehrere Schreibschritte als eine Einheit: entweder alle oder keiner (z. B. Zuschauer löschen, Season wechseln).
// (Eigene Merkliste statt db.isTransaction: das gibt es erst ab Node 22.16, ChaosCore läuft ab 22.13.)
const openTx = new WeakSet();
export function transaction(db, fn) {
  if (openTx.has(db)) return fn(); // schon in einer Transaktion: einfach mitlaufen
  db.exec('BEGIN IMMEDIATE');
  openTx.add(db);
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* schon zurückgerollt */ }
    throw e;
  } finally { openTx.delete(db); }
}

// Schema-Änderungen nach dem Anlegen der Tabellen, nummeriert und genau einmal ausgeführt.
// Der erreichte Stand steht in PRAGMA user_version. Neue Änderungen NUR hinten anhängen, nie umsortieren.
// Ältere Datenbanken (vor diesem System, user_version 0) haben einen Teil der Spalten schon - darum
// prüft jeder Schritt erst, ob die Spalte fehlt.
const EVENT_KEEP_MS = 30 * 86400000;

// Woher eine Einlösung kam - steckt in der Kennung (Twitch-Einlösungen tragen die Twitch-ID).
export function redemptionSource(rid) {
  const m = /^(bits|pot|credit|sim|test)_/.exec(String(rid || ''));
  return m ? m[1] : 'twitch';
}

const MIGRATIONS = [
  // 1: Highlights - Hochkant-Datei
  (db) => addColumn(db, 'highlights', 'short_file', 'TEXT'),
  // 2: Highlights - KI-Vorschlag als JSON
  (db) => addColumn(db, 'highlights', 'ai', 'TEXT'),
  // 3: Bits-Guthaben - Abrechnungsart (minute: remaining_ms = Millisekunden; round/once: remaining_ms = Einheiten)
  (db) => addColumn(db, 'bits_credit', 'unit', "TEXT DEFAULT 'minute'"),
  // 4: Zeitleiste je Einlösung - jeder Schritt (Twitch, Warteschlange, Spiel, Erstattung) mit Zeitpunkt
  (db) => db.exec(`CREATE TABLE IF NOT EXISTS redemption_events (id INTEGER PRIMARY KEY AUTOINCREMENT,
    red_id INTEGER NOT NULL, ts INTEGER NOT NULL, step TEXT NOT NULL, detail TEXT);
    CREATE INDEX IF NOT EXISTS idx_red_events ON redemption_events(red_id, id);`),
  // 5: Verlässliche Einlösungen - Ergebnis im Spiel und Status bei Twitch getrennt, Klärungsfälle, schon gesehene Cheers.
  // Nur neue Spalten/Tabellen, vorhandene Zeilen bleiben unverändert. Rückweg: docs/dev/ARCHITECTURE.md, Abschnitt 6.
  (db) => {
    addColumn(db, 'redemptions', 'game_state', 'TEXT'); // sent | ok | partial | failed | unknown
    addColumn(db, 'redemptions', 'game_note', 'TEXT');
    addColumn(db, 'redemptions', 'twitch_want', 'TEXT'); // FULFILLED | CANCELED
    addColumn(db, 'redemptions', 'twitch_state', 'TEXT'); // ok | retry | failed
    addColumn(db, 'redemptions', 'twitch_tries', 'INTEGER DEFAULT 0');
    addColumn(db, 'redemptions', 'review', 'TEXT'); // unclear | contradiction (offen, bis der Streamer entscheidet), danach settled
    addColumn(db, 'bits_credit', 'red_id', 'INTEGER'); // Einlösung, zu der dieses Guthaben gehört
    db.exec(`CREATE TABLE IF NOT EXISTS seen_messages (mid TEXT PRIMARY KEY, ts INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS idx_red_review ON redemptions(review) WHERE review IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_red_twitch ON redemptions(twitch_state) WHERE twitch_state = 'retry';`);
  },
];
export const SCHEMA_VERSION = MIGRATIONS.length;

function addColumn(db, table, column, type) {
  const has = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
  if (!has) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}

// Rückweg: Eine ältere Version lehnt eine umgestellte Datenbank ab. Darum bleibt der Stand vor der Umstellung einmal
// als eigene Datei liegen. Klappt die Kopie nicht (Platte voll), wird nicht umgestellt und die Daten bleiben, wie sie sind.
function keepOldSchema(db, file, version) {
  const copy = `${file}.schema${version}.bak`;
  if (fs.existsSync(copy)) return;
  try { db.exec(`VACUUM INTO '${copy.replaceAll("'", "''")}'`); }
  catch (e) {
    try { fs.rmSync(copy, { force: true }); } catch { /* nichts zu räumen */ }
    throw new Error(`Die Datenbank konnte vor der Umstellung nicht gesichert werden (${e.message}). Bitte Speicherplatz prüfen und neu starten.`);
  }
}

function migrate(db, file) {
  const current = Number(db.prepare('PRAGMA user_version').get().user_version) || 0;
  if (current > MIGRATIONS.length) {
    throw new Error(`Die Datenbank stammt aus einer neueren ChaosCore-Version (Schema ${current}, diese Version kennt ${MIGRATIONS.length}). Bitte die neuere Version verwenden oder eine Sicherung wiederherstellen.`);
  }
  if (current > 0 && current < MIGRATIONS.length) keepOldSchema(db, file, current);
  for (let v = current; v < MIGRATIONS.length; v++) {
    transaction(db, () => {
      MIGRATIONS.at(v)(db);
      db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
}

export function openDb(file) {
  ensureData();
  const dbFile = file || path.join(DATA, 'ucc.db');
  const db = new DatabaseSync(dbFile);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, started_at INTEGER NOT NULL, last_seen INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS redemptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, redemption_id TEXT UNIQUE, session_id INTEGER, ts INTEGER,
      user_id TEXT, user_name TEXT, reward_id TEXT, action_id TEXT, category TEXT, cost INTEGER,
      status TEXT, reason TEXT, queued_at INTEGER, started_at INTEGER, finished_at INTEGER, detail TEXT);
    CREATE INDEX IF NOT EXISTS idx_red_session ON redemptions(session_id, user_id, category);
    CREATE TABLE IF NOT EXISTS viewers (user_id TEXT PRIMARY KEY, name TEXT, total INTEGER DEFAULT 0, chaos INTEGER DEFAULT 0, last_seen INTEGER);
    CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT);
    CREATE TABLE IF NOT EXISTS seasons (id INTEGER PRIMARY KEY AUTOINCREMENT, started_at INTEGER NOT NULL, ended_at INTEGER, winner_name TEXT, winner_chaos INTEGER);
    -- Bits-Guthaben: bezahlte, aber (noch) nicht gelaufene Bits-Effekte. Bits lassen sich nicht
    -- erstatten - darum geht hier nichts verloren. state: 'pending' = in der Warteliste,
    -- 'credit' = gutgeschrieben (wartet auf Fortsetzung). auto: 1 = läuft von selbst weiter.
    CREATE TABLE IF NOT EXISTS bits_credit (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, user_name TEXT,
      kind TEXT NOT NULL, effect_id TEXT NOT NULL, minutes INTEGER DEFAULT 0, remaining_ms INTEGER DEFAULT 0, bits INTEGER DEFAULT 0,
      state TEXT NOT NULL, auto INTEGER DEFAULT 1, reason TEXT, created_at INTEGER, updated_at INTEGER);
    CREATE TABLE IF NOT EXISTS season_viewers (season_id INTEGER NOT NULL, user_id TEXT NOT NULL, name TEXT, total INTEGER DEFAULT 0, chaos INTEGER DEFAULT 0, last_seen INTEGER, PRIMARY KEY (season_id, user_id));
  `);
  // Highlights (Marker/Clips) - für die Liste nach dem Stream und den Videoschnitt.
  db.exec(`CREATE TABLE IF NOT EXISTS highlights (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, offset_sec REAL, type TEXT, score INTEGER, title TEXT,
    users TEXT, status TEXT, marker_id TEXT, clip_id TEXT, clip_url TEXT, edit_url TEXT, video_file TEXT)`);
  migrate(db, dbFile);
  const q = {
    lastSession: db.prepare('SELECT id, last_seen FROM sessions ORDER BY id DESC LIMIT 1'),
    newSession: db.prepare('INSERT INTO sessions (started_at, last_seen) VALUES (?, ?)'),
    touch: db.prepare('UPDATE sessions SET last_seen = ? WHERE id = ?'),
    insert: db.prepare(`INSERT OR IGNORE INTO redemptions
      (redemption_id, session_id, ts, user_id, user_name, reward_id, action_id, category, cost, status, queued_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?)`),
    update: db.prepare('UPDATE redemptions SET status = ?, reason = COALESCE(?, reason), started_at = COALESCE(?, started_at), finished_at = COALESCE(?, finished_at), detail = COALESCE(?, detail) WHERE id = ?'),
    idOf: db.prepare('SELECT id FROM redemptions WHERE redemption_id = ?'),
    countUser: db.prepare(`SELECT COUNT(*) AS n FROM redemptions WHERE session_id = ? AND user_id = ? AND category = ? AND status IN ('queued','running','done')`),
    viewers: db.prepare(`SELECT COUNT(DISTINCT user_id) AS n FROM redemptions WHERE session_id = ? AND status IN ('queued','running','done')`),
    viewerUpsert: db.prepare(`INSERT INTO viewers (user_id, name, total, chaos, last_seen) VALUES (?, ?, 1, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET name = excluded.name, total = total + 1, chaos = chaos + excluded.chaos, last_seen = excluded.last_seen`),
    hall: db.prepare('SELECT name, total, chaos FROM viewers ORDER BY total DESC, chaos DESC LIMIT ?'),
    hallSession: db.prepare(`SELECT user_name AS name, COUNT(*) AS total, MAX(finished_at) AS last FROM redemptions
      WHERE session_id = ? AND status = 'done' GROUP BY user_id ORDER BY total DESC, last ASC LIMIT ?`),
    recentDone: db.prepare("SELECT user_name, action_id, finished_at FROM redemptions WHERE status = 'done' AND finished_at IS NOT NULL ORDER BY id DESC LIMIT ?"),
    perAction: db.prepare(`SELECT action_id, COUNT(*) AS n, SUM(status = 'done') AS done, SUM(status = 'refunded') AS refunded,
      SUM(status = 'failed') AS failed, MAX(ts) AS last FROM redemptions GROUP BY action_id`),
    waits: db.prepare(`SELECT AVG(started_at - queued_at) AS avg FROM redemptions WHERE status = 'done' AND started_at IS NOT NULL AND queued_at IS NOT NULL AND ts > ?`),
    recent: db.prepare('SELECT id, ts, user_name, action_id, cost, status, reason, game_state AS game, game_note AS note, twitch_want AS twitchWant, twitch_state AS twitch, review FROM redemptions ORDER BY id DESC LIMIT ?'),
    // Rückblick (stream-review.js): Sitzungen mit Einlösungen und alle Zeilen einer Sitzung
    sessionList: db.prepare(`SELECT s.id, s.started_at, s.last_seen, COUNT(r.id) AS n FROM sessions s JOIN redemptions r ON r.session_id = s.id
      GROUP BY s.id ORDER BY s.id DESC LIMIT ?`),
    sessionRows: db.prepare(`SELECT id, ts, user_id, user_name, action_id, category, cost, status, reason, queued_at, started_at, finished_at, game_state, game_note
      FROM redemptions WHERE session_id = ? ORDER BY id ASC LIMIT 5000`),
    evAdd: db.prepare('INSERT INTO redemption_events (red_id, ts, step, detail) VALUES (?, ?, ?, ?)'),
    evList: db.prepare('SELECT ts, step, detail FROM redemption_events WHERE red_id = ? ORDER BY id ASC LIMIT 200'),
    evPrune: db.prepare('DELETE FROM redemption_events WHERE ts < ?'),
    gameRan: db.prepare(`SELECT 1 AS ran FROM redemptions r JOIN redemption_events e ON e.red_id = r.id
      WHERE r.redemption_id = ? AND e.step = 'game_ok' LIMIT 1`),
    redById: db.prepare(`SELECT id, redemption_id, ts, user_name, action_id, category, cost, status, reason, queued_at, started_at, finished_at, game_state, game_note, twitch_want, twitch_state, review
      FROM redemptions WHERE id = ?`),
    // Zuschauer-Statistik für den eingebauten Chat-Befehl - Daten, die
    // ChaosCore ohnehin schon sammelt (kein anderer Chatbot kann das wissen).
    favoriteAction: db.prepare(`SELECT action_id, COUNT(*) AS n FROM redemptions
      WHERE user_id = ? AND status = 'done' GROUP BY action_id ORDER BY n DESC, action_id ASC LIMIT 1`),
    totalSpent: db.prepare(`SELECT SUM(cost) AS total FROM redemptions WHERE user_id = ? AND status = 'done'`),
    viewerById: db.prepare('SELECT total, chaos FROM viewers WHERE user_id = ?'),
    kvGet: db.prepare('SELECT v FROM kv WHERE k = ?'),
    kvSet: db.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v'),
    lastSeasonRow: db.prepare('SELECT id, started_at, ended_at FROM seasons ORDER BY id DESC LIMIT 1'),
    newSeason: db.prepare('INSERT INTO seasons (started_at) VALUES (?)'),
    endSeasonRow: db.prepare('UPDATE seasons SET ended_at = ?, winner_name = ?, winner_chaos = ? WHERE id = ?'),
    seasonById: db.prepare('SELECT id, started_at FROM seasons WHERE id = ?'),
    lastEndedSeason: db.prepare('SELECT winner_name, winner_chaos FROM seasons WHERE ended_at IS NOT NULL ORDER BY id DESC LIMIT 1'),
    seasonViewerUpsert: db.prepare(`INSERT INTO season_viewers (season_id, user_id, name, total, chaos, last_seen) VALUES (?, ?, ?, 1, ?, ?)
      ON CONFLICT(season_id, user_id) DO UPDATE SET name = excluded.name, total = total + 1, chaos = chaos + excluded.chaos, last_seen = excluded.last_seen`),
    seasonHallStmt: db.prepare('SELECT name, total, chaos FROM season_viewers WHERE season_id = ? ORDER BY chaos DESC, total DESC LIMIT ?'),
    searchViewers: db.prepare(`SELECT user_id, user_name, COUNT(*) AS n, MAX(ts) AS last FROM redemptions
      WHERE user_id IS NOT NULL AND user_id != 'anon' AND lower(user_name) LIKE ? GROUP BY user_id ORDER BY last DESC LIMIT 20`),
    hlAdd: db.prepare('INSERT INTO highlights (ts, offset_sec, type, score, title, users, status) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    hlList: db.prepare('SELECT * FROM highlights ORDER BY id DESC LIMIT ?'),
    hlGet: db.prepare('SELECT * FROM highlights WHERE id = ?'),
    doneCount: db.prepare("SELECT COUNT(*) AS n FROM redemptions WHERE action_id = ? AND status = 'done'"),
    creditAdd: db.prepare(`INSERT INTO bits_credit (user_id, user_name, kind, effect_id, minutes, remaining_ms, bits, state, auto, reason, created_at, updated_at, unit, red_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    creditPending: db.prepare("SELECT * FROM bits_credit WHERE state = 'pending' ORDER BY id ASC"),
    creditByRed: db.prepare('SELECT * FROM bits_credit WHERE red_id = ? ORDER BY id DESC LIMIT 1'),
    creditLink: db.prepare('UPDATE bits_credit SET red_id = ?, updated_at = ? WHERE id = ?'),
    seenAdd: db.prepare('INSERT OR IGNORE INTO seen_messages (mid, ts) VALUES (?, ?)'),
    seenPrune: db.prepare('DELETE FROM seen_messages WHERE ts < ?'),
    gameSet: db.prepare('UPDATE redemptions SET game_state = ?, game_note = COALESCE(?, game_note) WHERE id = ?'),
    twitchSet: db.prepare('UPDATE redemptions SET twitch_want = ?, twitch_state = ?, twitch_tries = ? WHERE id = ?'),
    reviewSet: db.prepare('UPDATE redemptions SET review = ? WHERE id = ?'),
    ledger: db.prepare('SELECT * FROM redemptions WHERE id = ?'),
    ledgerByRid: db.prepare('SELECT * FROM redemptions WHERE redemption_id = ?'),
    unfinished: db.prepare("SELECT * FROM redemptions WHERE status IN ('received','queued','running') ORDER BY id ASC"),
    twitchRetry: db.prepare("SELECT * FROM redemptions WHERE twitch_state = 'retry' ORDER BY id ASC LIMIT 100"),
    reviews: db.prepare("SELECT * FROM redemptions WHERE review IN ('unclear','contradiction') ORDER BY id DESC LIMIT 50"),
    creditSet: db.prepare('UPDATE bits_credit SET state = ?, remaining_ms = ?, auto = ?, reason = ?, updated_at = ? WHERE id = ?'),
    creditRemaining: db.prepare('UPDATE bits_credit SET remaining_ms = ?, updated_at = ? WHERE id = ?'),
    creditDel: db.prepare('DELETE FROM bits_credit WHERE id = ?'),
    creditGet: db.prepare('SELECT * FROM bits_credit WHERE id = ?'),
    creditList: db.prepare("SELECT * FROM bits_credit WHERE state = 'credit' ORDER BY id ASC LIMIT ?"),
    creditRecover: db.prepare("UPDATE bits_credit SET state = 'credit', auto = 1, reason = ?, updated_at = ? WHERE state = 'pending'"),
    seasonTopOne: db.prepare('SELECT name, chaos FROM season_viewers WHERE season_id = ? ORDER BY chaos DESC, total DESC LIMIT 1'),
  };
  let sessionId = null;
  let seasonId = null;
  // Zeitleisten älter als 30 Tage braucht niemand mehr zur Fehlersuche - die Einlösung selbst bleibt.
  q.evPrune.run(Date.now() - EVENT_KEEP_MS);
  q.seenPrune.run(Date.now() - EVENT_KEEP_MS);
  const event = (id, step, detail = null) => {
    if (!id) return;
    try { q.evAdd.run(id, Date.now(), String(step).slice(0, 40), detail == null ? null : String(detail).slice(0, 300)); } catch { /* Zeitleiste ist nur Zusatz */ }
  };

  return {
    raw: db,
    close: () => db.close(),

    session() {
      const now = Date.now();
      if (sessionId) { q.touch.run(now, sessionId); return sessionId; }
      const last = q.lastSession.get();
      if (last && now - last.last_seen < SESSION_GAP_MS) sessionId = Number(last.id);
      else sessionId = Number(q.newSession.run(now, now).lastInsertRowid);
      q.touch.run(now, sessionId);
      return sessionId;
    },

    // gibt die interne ID zurück, oder null bei Duplikat
    record(r) {
      const now = Date.now();
      const res = q.insert.run(r.redemptionId, this.session(), now, r.userId, r.userName, r.rewardId || null, r.actionId, r.category, r.cost, now);
      if (!res.changes) return null;
      const id = Number(res.lastInsertRowid);
      event(id, 'received', `${redemptionSource(r.redemptionId)}${r.cost ? ` · ${r.cost}` : ''}`);
      return id;
    },
    set(id, status, { reason, started, finished, detail } = {}) {
      q.update.run(status, reason ?? null, started ?? null, finished ?? null, detail ?? null, id);
      event(id, status, reason ?? null);
    },
    // Zusätzlicher Schritt in der Zeitleiste (z. B. Twitch-Rückmeldung, Quittung der Spiel-Mod)
    event,
    // Hat die Spiel-Mod für diese Twitch-Einlösung schon eine Wirkung quittiert? (Neustart nach Absturz)
    gameRan(redemptionId) { return !!q.gameRan.get(String(redemptionId)); },

    // ----- Verlässliche Einlösungen: Spiel und Twitch getrennt -----
    // true = diese Twitch-Nachricht war schon da (Zustellung doppelt oder nach einem Neustart)
    seenMessage(mid) { return !Number(q.seenAdd.run(String(mid), Date.now()).changes); },
    game(id, state, note = null) { if (id) q.gameSet.run(state, note == null ? null : String(note).slice(0, 300), id); },
    twitch(id, want, state, tries = 0) { if (id) q.twitchSet.run(want, state, tries, id); },
    // review: 'unclear' (Ergebnis unbekannt) | 'contradiction' (Quittung kam zu spät) | 'settled' (vom Streamer geklärt)
    review(id, state) { if (id) q.reviewSet.run(state, id); },
    ledger(id) { const r = q.ledger.get(Number(id)); return r ? ledgerRow(r) : null; },
    ledgerByRid(rid) { const r = q.ledgerByRid.get(String(rid)); return r ? ledgerRow(r) : null; },
    unfinished: () => q.unfinished.all().map(ledgerRow),
    twitchRetry: () => q.twitchRetry.all().map(ledgerRow),
    reviews: () => q.reviews.all().map(ledgerRow),
    // Eine Einlösung mit allen Schritten, für die Fehlersuche im Dashboard
    timeline(id) {
      const r = q.redById.get(Number(id));
      if (!r) return null;
      const num = (v) => (v == null ? null : Number(v));
      return {
        id: Number(r.id), redemptionId: r.redemption_id, source: redemptionSource(r.redemption_id), ts: num(r.ts), user: r.user_name,
        actionId: r.action_id, category: r.category, cost: num(r.cost), status: r.status, reason: r.reason,
        queuedAt: num(r.queued_at), startedAt: num(r.started_at), finishedAt: num(r.finished_at),
        game: r.game_state || null, note: r.game_note || null, twitchWant: r.twitch_want || null, twitch: r.twitch_state || null, review: r.review || null,
        events: q.evList.all(Number(id)).map((e) => ({ ts: Number(e.ts), step: e.step, detail: e.detail })),
      };
    },
    userCount: (userId, category) => Number(q.countUser.get(db_session(), userId, category).n),
    distinctViewers: () => Number(q.viewers.get(db_session()).n),
    addViewer(userId, name, chaos) { q.viewerUpsert.run(userId, name, Math.round(chaos), Date.now()); },
    hall: (n = 5) => q.hall.all(n).map((r) => ({ name: r.name, total: Number(r.total), chaos: Number(r.chaos) })),
    // "Heute" = aktuelle Sitzung (ein neuer Stream beginnt nach 6 Stunden Pause)
    hallToday(n = 5) { return q.hallSession.all(this.session(), n).map((r) => ({ name: r.name, total: Number(r.total) })); },
    perAction: () => q.perAction.all().map((r) => ({ id: r.action_id, n: Number(r.n), done: Number(r.done), refunded: Number(r.refunded), failed: Number(r.failed), last: Number(r.last) })),
    avgWaitMs: () => Math.round(Number(q.waits.get(Date.now() - 14 * 86400000).avg) || 0),
    recentDone: (n = 8) => q.recentDone.all(n).map((r) => ({ user: r.user_name, actionId: r.action_id, ts: Number(r.finished_at) })),
    sessionList: (n = 10) => q.sessionList.all(n).map((r) => ({ id: Number(r.id), startedAt: Number(r.started_at), lastSeen: Number(r.last_seen), n: Number(r.n) })),
    sessionRows: (sid) => q.sessionRows.all(sid).map((r) => ({
      id: Number(r.id), ts: Number(r.ts), userId: r.user_id, user: r.user_name, actionId: r.action_id, category: r.category, cost: Number(r.cost) || 0,
      status: r.status, reason: r.reason, queuedAt: Number(r.queued_at) || null, startedAt: Number(r.started_at) || null, finishedAt: Number(r.finished_at) || null, game: r.game_state || null, note: r.game_note || null,
    })),
    recent: (n = 15) => q.recent.all(n).map((r) => ({ ...r, ts: Number(r.ts), cost: Number(r.cost) })),
    kvGet(k, d = null) { const r = q.kvGet.get(k); return r ? JSON.parse(r.v) : d; },
    kvSet(k, v) { q.kvSet.run(k, JSON.stringify(v)); },
    // Lieblings-Effekt (häufigste erfolgreich abgeschlossene Aktion)
    // und insgesamt eingesetzte Punkte eines einzelnen Zuschauers, für den eingebauten
    // "!chaosstats"-Chat-Befehl. null, falls der Zuschauer noch nichts (erfolgreich) ausgelöst hat.
    favoriteAction: (userId) => { const r = q.favoriteAction.get(userId); return r ? r.action_id : null; },
    totalSpent: (userId) => Number(q.totalSpent.get(userId).total) || 0,
    viewerStats(userId) {
      const r = q.viewerById.get(userId);
      return r ? { total: Number(r.total), chaos: Number(r.chaos) } : { total: 0, chaos: 0 };
    },

    // Season: längerer, konfigurierbarer Zeitraum (z. B. eine Woche) für das sichtbare
    // Chaos-Score-Ranking - unabhängig von "Heute" (einzelner Stream/Session). Läuft automatisch
    // ab (siehe engine.js checkSeasonExpiry), kann aber auch jederzeit von Hand beendet werden.
    currentSeason() {
      if (seasonId) return seasonId;
      const last = q.lastSeasonRow.get();
      if (last && !last.ended_at) seasonId = Number(last.id);
      else seasonId = Number(q.newSeason.run(Date.now()).lastInsertRowid);
      return seasonId;
    },
    seasonInfo() {
      const id = this.currentSeason();
      const row = q.seasonById.get(id);
      return { id, startedAt: Number(row.started_at) };
    },
    // Beendet die laufende Season (Sieger wird festgehalten) und startet sofort eine neue.
    // Gibt den Sieger zurück ({name, chaos}) oder null, falls niemand teilgenommen hat.
    endSeason() {
      // Abschließen und neue Season anlegen als eine Einheit: nie eine beendete Season ohne Nachfolgerin
      const prev = seasonId;
      try {
        return transaction(db, () => {
          const id = this.currentSeason();
          const top = q.seasonTopOne.get(id);
          q.endSeasonRow.run(Date.now(), top?.name || null, top ? Number(top.chaos) : null, id);
          seasonId = null;
          this.currentSeason(); // legt sofort die nächste Season an
          return top ? { name: top.name, chaos: Number(top.chaos) } : null;
        });
      } catch (e) { seasonId = prev; throw e; }
    },
    addSeasonViewer(userId, name, chaos) { q.seasonViewerUpsert.run(this.currentSeason(), userId, name, Math.round(chaos), Date.now()); },
    seasonHall(n = 5) { return q.seasonHallStmt.all(this.currentSeason(), n).map((r) => ({ name: r.name, total: Number(r.total), chaos: Number(r.chaos) })); },
    highlightAdd: (h) => Number(q.hlAdd.run(h.ts, h.offsetSec ?? null, h.type, h.score, h.title, h.users || '', h.status || 'list').lastInsertRowid),
    highlightSet(id, p) {
      const cols = { markerId: 'marker_id', clipId: 'clip_id', clipUrl: 'clip_url', editUrl: 'edit_url', status: 'status', title: 'title', videoFile: 'video_file', shortFile: 'short_file', ai: 'ai' };
      for (const [k, c] of Object.entries(cols)) if (p[k] !== undefined) db.prepare(`UPDATE highlights SET ${c} = ? WHERE id = ?`).run(p[k], id);
    },
    highlightGet(id) { const r = q.hlGet.get(Number(id)); return r ? this.hlRow(r) : null; },
    highlightList(n = 100) { return q.hlList.all(n).map((r) => this.hlRow(r)); },
    hlRow: (r) => ({ id: Number(r.id), ts: Number(r.ts), offsetSec: r.offset_sec === null ? null : Number(r.offset_sec), type: r.type, score: Number(r.score),
      title: r.title, users: r.users, status: r.status, markerId: r.marker_id, clipId: r.clip_id, clipUrl: r.clip_url, editUrl: r.edit_url, videoFile: r.video_file, shortFile: r.short_file || null, ai: parseAi(r.ai) }),
    doneCount: (actionId) => Number(q.doneCount.get(actionId).n),

    // ----- Zuschauer (Sperrliste, Datenschutz) -----
    searchViewers(text) {
      const like = `%${String(text || '').toLowerCase().replace(/[%_\\]/g, '')}%`;
      return q.searchViewers.all(like).map((r) => ({ id: r.user_id, name: r.user_name, count: Number(r.n), last: Number(r.last) }));
    },
    // Löscht alles, was ChaosCore über diesen Zuschauer gespeichert hat. Session-Stats-Tode bleiben als
    // Zahl erhalten (sonst stimmen K/D und Tode nicht mehr), verlieren aber den Namen.
    deleteViewer(userId) {
      const id = String(userId);
      // Datenschutz-Löschung: alles oder nichts - nie ein halb gelöschter Zuschauer
      return transaction(db, () => {
        let n = 0;
        // Zeitleisten zuerst (sie hängen an den Einlösungen und können Spielernamen in der Mod-Quittung enthalten)
        db.prepare('DELETE FROM redemption_events WHERE red_id IN (SELECT id FROM redemptions WHERE user_id = ?)').run(id);
        for (const sql of ['DELETE FROM redemptions WHERE user_id = ?', 'DELETE FROM viewers WHERE user_id = ?', 'DELETE FROM season_viewers WHERE user_id = ?', 'DELETE FROM bits_credit WHERE user_id = ?']) n += Number(db.prepare(sql).run(id).changes);
        const hasStats = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'stat_events'").get();
        if (hasStats) n += Number(db.prepare('UPDATE stat_events SET viewer_id = NULL, viewer_name = NULL WHERE viewer_id = ?').run(id).changes);
        return n;
      });
    },

    // ----- Bits-Guthaben -----
    creditAdd(c) {
      const now = Date.now();
      return Number(q.creditAdd.run(c.userId || null, c.userName || '', c.kind, c.effectId, c.minutes || 0, Math.round(c.remainingMs || 0),
        c.bits || 0, c.state || 'pending', c.auto === false ? 0 : 1, c.reason || null, now, now, c.unit || 'minute', c.redId || null).lastInsertRowid);
    },
    creditToCredit(id, { remainingMs, auto, reason }) { q.creditSet.run('credit', Math.round(remainingMs || 0), auto ? 1 : 0, reason || null, Date.now(), id); },
    creditToPending(id) { const r = q.creditGet.get(id); if (r) q.creditSet.run('pending', Number(r.remaining_ms), Number(r.auto), r.reason, Date.now(), id); },
    creditRemaining(id, ms) { q.creditRemaining.run(Math.round(ms), Date.now(), id); },
    creditDelete(id) { q.creditDel.run(id); },
    creditPending: () => q.creditPending.all().map(creditRow),
    creditByRed(redId) { const r = q.creditByRed.get(redId); return r ? creditRow(r) : null; },
    creditLink(id, redId) { q.creditLink.run(redId, Date.now(), id); },
    creditGet(id) { const r = q.creditGet.get(id); return r ? creditRow(r) : null; },
    creditList(n = 50) { return q.creditList.all(n).map(creditRow); },
    // Nach einem Neustart/Absturz: alles, was noch in der Warteliste stand, wird Guthaben.
    creditRecoverPending(reason) { return Number(q.creditRecover.run(reason, Date.now()).changes); },

    lastSeasonWinner() {
      const row = q.lastEndedSeason.get();
      if (!row || !row.winner_name) return null;
      return { name: row.winner_name, chaos: Number(row.winner_chaos) };
    },
  };

  function creditRow(r) {
    return { id: Number(r.id), userId: r.user_id, user: r.user_name, kind: r.kind, effectId: r.effect_id, minutes: Number(r.minutes),
      remainingMs: Number(r.remaining_ms), bits: Number(r.bits), state: r.state, auto: !!r.auto, reason: r.reason,
      createdAt: Number(r.created_at), updatedAt: Number(r.updated_at), unit: r.unit || 'minute', redId: r.red_id == null ? null : Number(r.red_id) };
  }

  // Spielausgang (game*) und Bearbeitungsstand bei Twitch (twitch*) stehen bewusst nebeneinander
  function ledgerRow(r) {
    const num = (v) => (v == null ? null : Number(v));
    return { id: Number(r.id), redemptionId: r.redemption_id, rewardId: r.reward_id, ts: num(r.ts), userId: r.user_id, user: r.user_name, actionId: r.action_id, category: r.category,
      cost: num(r.cost) || 0, status: r.status, reason: r.reason, game: r.game_state || null, note: r.game_note || null,
      twitchWant: r.twitch_want || null, twitch: r.twitch_state || null, tries: num(r.twitch_tries) || 0, review: r.review || null };
  }

  function db_session() {
    return sessionId || (sessionId = Number(q.lastSession.get()?.id) || null) || 0;
  }
}
