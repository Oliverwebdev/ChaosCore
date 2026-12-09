// Ereignis-Schicht ("Die Welt erinnert sich"): was im Spiel mit wem passiert ist, dauerhaft und abfragbar.
// Grundlage für Zuschauer-Legenden, Gegenstände mit Geschichte, Chronik und Nachruf. Nur feste Ereignisarten
// mit festen Feldern (kein freier Text aus dem Chat, Namen gekürzt); Simulationen und Tests zählen nie.
//
//   effect          ein Effekt lief im Spiel (user, direction help/harm, title, cmd)
//   gift            Gegenstand mit Widmung (user, item, name)        -> "Gegenstände mit Geschichte"
//   rescue          Letzte Chance überlebt (user = wer die Horde schickte)
//   death           Figur gestorben (hours, by = letzter Druck-Effekt, afterSec)
//   day             ein weiterer Spieltag überlebt (days)
const TYPES = {
  effect: ['direction', 'title', 'cmd'],
  gift: ['item', 'name', 'title'],
  rescue: ['title'],
  death: ['hours', 'kills', 'afterSec', 'title'],
  day: ['days'],
};
export const WORLD_EVENT_TYPES = Object.keys(TYPES);
const KEEP_DAYS = 365;
const MAX_ROWS = 50000;

const clean = (v, n = 60) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);
function cleanData(type, d = {}) {
  const out = {};
  for (const k of TYPES[type]) {
    const v = d[k];
    if (v === undefined || v === null || v === '') continue;
    out[k] = typeof v === 'number' ? (Number.isFinite(v) ? Math.round(v * 10) / 10 : undefined) : clean(v, 80);
  }
  return out;
}

export class WorldEvents {
  constructor(db, { game = () => 'pz', figure = () => null, logger = console } = {}) {
    this.db = db; this.game = game; this.figure = figure; this.logger = logger;
    db.exec(`CREATE TABLE IF NOT EXISTS world_events (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, game TEXT, figure TEXT,
      type TEXT NOT NULL, user_id TEXT, user_name TEXT, data TEXT);
      CREATE INDEX IF NOT EXISTS idx_world_type ON world_events(type, ts);
      CREATE INDEX IF NOT EXISTS idx_world_user ON world_events(user_name, ts);`);
    this.q = {
      add: db.prepare('INSERT INTO world_events (ts, game, figure, type, user_id, user_name, data) VALUES (?, ?, ?, ?, ?, ?, ?)'),
      recent: db.prepare('SELECT id, ts, game, figure, type, user_id, user_name, data FROM world_events ORDER BY id DESC LIMIT ?'),
      byType: db.prepare('SELECT id, ts, game, figure, type, user_id, user_name, data FROM world_events WHERE type = ? ORDER BY id DESC LIMIT ?'),
      byUser: db.prepare('SELECT id, ts, game, figure, type, user_id, user_name, data FROM world_events WHERE user_name = ? COLLATE NOCASE ORDER BY id DESC LIMIT ?'),
      count: db.prepare('SELECT COUNT(*) AS n FROM world_events'),
      prune: db.prepare('DELETE FROM world_events WHERE ts < ?'),
      trim: db.prepare('DELETE FROM world_events WHERE id <= (SELECT id FROM world_events ORDER BY id DESC LIMIT 1 OFFSET ?)'),
      tally: db.prepare(`SELECT user_name AS user, SUM(CASE WHEN json_extract(data, '$.direction') = 'help' THEN 1 ELSE 0 END) AS help,
        SUM(CASE WHEN json_extract(data, '$.direction') = 'harm' THEN 1 ELSE 0 END) AS harm, COUNT(*) AS total, MIN(ts) AS first, MAX(ts) AS last
        FROM world_events WHERE type = 'effect' AND user_name IS NOT NULL AND user_name != '' GROUP BY user_name COLLATE NOCASE ORDER BY total DESC LIMIT ?`),
    };
    this.added = 0;
  }

  record(type, { user = '', userId = '', ...data } = {}) {
    if (!TYPES[type]) throw new Error(`Unbekannte Ereignisart: ${type}`);
    const row = { ts: Date.now(), game: clean(this.game(), 20), figure: this.figure() ? clean(this.figure(), 30) : null, type, user: clean(user, 40), userId: clean(userId, 40), data: cleanData(type, data) };
    try {
      this.q.add.run(row.ts, row.game, row.figure, type, row.userId || null, row.user || null, JSON.stringify(row.data));
      if (++this.added % 500 === 0) this.maintain();
    } catch (e) { this.logger.warn?.(`Ereignis "${type}" nicht gespeichert: ${e.message}`); return null; }
    return row;
  }

  maintain(now = Date.now()) {
    this.q.prune.run(now - KEEP_DAYS * 24 * 3600 * 1000);
    if (Number(this.q.count.get().n) > MAX_ROWS) this.q.trim.run(MAX_ROWS);
  }

  static row(r) { return { id: Number(r.id), ts: Number(r.ts), game: r.game, figure: r.figure, type: r.type, user: r.user_name || '', data: JSON.parse(r.data || '{}') }; }
  recent(n = 50, { type, user } = {}) {
    const lim = Math.max(1, Math.min(500, Number(n) || 50));
    const rows = user ? this.q.byUser.all(clean(user, 40), lim) : type ? this.q.byType.all(type, lim) : this.q.recent.all(lim);
    return rows.map(WorldEvents.row);
  }
  // Zuschauer mit ihrer Geschichte: wie oft geholfen, wie oft geschadet, seit wann dabei
  people(n = 20) { return this.q.tally.all(Math.max(1, Math.min(200, Number(n) || 20))).map((r) => ({ user: r.user, help: Number(r.help), harm: Number(r.harm), total: Number(r.total), first: Number(r.first), last: Number(r.last) })); }
}

// Quellen anschließen: Engine-Quittungen (echte Einlösungen) und Zomboid-Statistik (Tod, Rettung, Spieltage)
export function wireWorldEvents(world, { engine, pzStats }) {
  engine.on('game_result', (r) => {
    if (!r || !r.ok || r.sim || r.test || r.dry || !r.user || r.user === 'Stream-Check') return;
    const a = r.action || {}, cmd = r.step?.cmd || a.effect?.game?.cmd || '';
    world.record('effect', { user: r.user, direction: a.direction || '', title: a.title, cmd });
    const name = r.step?.args?.name;
    if ((cmd === 'give' || cmd === 'airdrop') && name) {
      const given = Array.isArray(r.info?.given) ? r.info.given[0] : r.step?.args?.items?.[0];
      world.record('gift', { user: r.user, item: Array.isArray(given) ? given[0] : given, name: String(name).replace(/\{user\}/g, r.user), title: a.title });
    }
  });
  if (!pzStats) return;
  pzStats.on('moment', (m) => { if (m.type === 'pz_last_chance') world.record('rescue', { user: m.user, title: m.effect }); });
  pzStats.on('day', (d) => world.record('day', { days: d.days }));
  pzStats.on('figure_end', (f) => world.record('death', { user: f.by || '', hours: f.hours, kills: f.kills, afterSec: f.afterSec ?? undefined, title: f.byTitle || '' }));
}
