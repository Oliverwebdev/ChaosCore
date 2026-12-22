// Ereignis-Schicht ("Die Welt erinnert sich"): was im Spiel mit wem passiert ist, dauerhaft und abfragbar.
// Grundlage für Zuschauer-Legenden, Gegenstände mit Geschichte, Chronik und Nachruf. Nur feste Ereignisarten
// mit festen Feldern (kein freier Text aus dem Chat, Namen gekürzt); Simulationen und Tests zählen nie.
//
//   effect          ein Effekt lief im Spiel (user, direction help/harm, title, cmd)
//   gift            Gegenstand mit Widmung (user, item, name)        -> "Gegenstände mit Geschichte"
//   rescue          Letzte Chance überlebt (user = wer die Horde schickte)
//   death           Figur gestorben (hours, by = letzter Druck-Effekt, afterSec)
//   day             ein weiterer Spieltag überlebt (days)
//   item            Gegenstand mit Geschichte: Meilenstein (k=kills) oder zerbrochen (k=fall), user = Spender
//   save            Hilfe in kritischer Lage (Lagebild "kritisch") oder Beitrag zu einem gelungenen Rettungsaufruf
const TYPES = {
  save: ['title', 'call'],
  item: ['k', 'name', 'kills'],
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
  constructor(db, { game = () => 'pz', figure = () => null, thresholds = () => LEGEND_DEFAULTS, logger = console } = {}) {
    this.db = db; this.game = game; this.figure = figure; this.logger = logger; this.th = () => normalizeLegendThresholds(thresholds());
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
      legend: db.prepare(`SELECT
        SUM(CASE WHEN type = 'effect' AND json_extract(data, '$.direction') = 'help' THEN 1 ELSE 0 END) AS help,
        SUM(CASE WHEN type = 'effect' AND json_extract(data, '$.direction') = 'harm' THEN 1 ELSE 0 END) AS harm,
        SUM(CASE WHEN type = 'save' THEN 1 ELSE 0 END) AS saves, SUM(CASE WHEN type = 'gift' THEN 1 ELSE 0 END) AS gifts,
        SUM(CASE WHEN type = 'death' THEN 1 ELSE 0 END) AS deaths,
        COUNT(DISTINCT CASE WHEN type = 'effect' THEN date(ts / 1000, 'unixepoch', 'localtime') END) AS days,
        MIN(ts) AS first, MAX(user_name) AS name
        FROM world_events WHERE user_name = ? COLLATE NOCASE`),
      legendUsers: db.prepare(`SELECT user_name AS user FROM world_events WHERE user_name IS NOT NULL AND user_name != '' AND ts > ?
        GROUP BY user_name COLLATE NOCASE ORDER BY COUNT(*) DESC LIMIT ?`),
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
  // Zuschauer-Legende: Zähler aus allen Ereignissen dieses Namens und die daraus verdienten Titel
  legend(user) {
    const name = clean(user, 40);
    if (!name) return null;
    const r = this.q.legend.get(name);
    if (!r || !r.name) return { user: name, known: false, help: 0, harm: 0, saves: 0, gifts: 0, deaths: 0, days: 0, titles: [], th: this.th() };
    const s = { help: Number(r.help) || 0, harm: Number(r.harm) || 0, saves: Number(r.saves) || 0, gifts: Number(r.gifts) || 0, deaths: Number(r.deaths) || 0, days: Number(r.days) || 0 };
    return { user: r.name, known: true, ...s, first: Number(r.first), titles: legendTitles(s, this.th()), th: this.th() };
  }
  // Legenden der aktivsten Zuschauer der letzten 90 Tage (Dashboard)
  legends(n = 20) {
    const since = Date.now() - 90 * 24 * 3600 * 1000;
    return this.q.legendUsers.all(since, Math.max(1, Math.min(100, Number(n) || 20))).map((r) => this.legend(r.user)).filter((l) => l?.titles.length);
  }
  // Zuschauer mit ihrer Geschichte: wie oft geholfen, wie oft geschadet, seit wann dabei
  // Gegenstände mit Geschichte: je Gegenstand (Spender + Name) der neueste Stand, gefallene zuletzt erwähnt
  items(n = 20) {
    const seen = new Map();
    for (const e of this.recent(300, { type: 'item' })) {
      const key = `${e.user.toLowerCase()}|${e.data.name || ''}`;
      if (!seen.has(key)) seen.set(key, { giver: e.user, name: e.data.name || '', kills: e.data.kills || 0, fallen: e.data.k === 'fall', ts: e.ts });
      if (seen.size >= n) break;
    }
    return [...seen.values()];
  }
  people(n = 20) { return this.q.tally.all(Math.max(1, Math.min(200, Number(n) || 20))).map((r) => ({ user: r.user, help: Number(r.help), harm: Number(r.harm), total: Number(r.total), first: Number(r.first), last: Number(r.last) })); }
}

// Titel aus dem Verhalten. Reihenfolge = Wichtigkeit. Die Zahl ist der Standard; der Streamer stellt jede
// Schwelle selbst ein (cfg.legends, 0 = dieser Titel ist aus).
export const LEGENDS = [
  ['lifesaver', 'Lebensretter', 'Lifesaver', 'saves', 3, ['{n} Rettungen', '{n} saves']],
  ['nemesis', 'Nemesis', 'Nemesis', 'deaths', 2, ['{n} Figuren auf dem Gewissen', '{n} characters on their conscience']],
  ['regular', 'Stammgast', 'Regular', 'days', 5, ['an {n} Tagen dabei', 'here on {n} days']],
  ['angel', 'Schutzengel', 'Guardian', 'help', 25, ['{n}× Hilfe', '{n}× help']],
  ['chaos', 'Chaosstifter', 'Troublemaker', 'harm', 25, ['{n}× Chaos', '{n}× chaos']],
  ['patron', 'Gönner', 'Patron', 'gifts', 5, ['{n} Geschenke', '{n} gifts']],
];
export const LEGEND_DEFAULTS = Object.fromEntries(LEGENDS.map(([id, , , , min]) => [id, min]));
export function normalizeLegendThresholds(v = {}, cur = LEGEND_DEFAULTS, strict = false) {
  const o = v && typeof v === 'object' ? v : {};
  const out = { ...LEGEND_DEFAULTS, ...cur };
  for (const id of Object.keys(LEGEND_DEFAULTS)) {
    if (o[id] === undefined) continue;
    const n = Math.round(Number(o[id]));
    if (!(n >= 0 && n <= 10000)) { if (strict) throw new Error(`Schwelle für „${id}“: 0 (aus) bis 10000`); continue; }
    out[id] = n;
  }
  return out;
}
const minOf = (th, id, min) => (th && th[id] !== undefined ? th[id] : min);
export function legendTitles(s, th = LEGEND_DEFAULTS) {
  return LEGENDS.filter(([id, , , k, min]) => minOf(th, id, min) > 0 && (s[k] || 0) >= minOf(th, id, min)).map(([id, de, en, k, , why]) => ({ id, de, en, n: s[k], why }));
}
export function legendText(l, loc = 'de') {
  const en = loc === 'en';
  if (!l) return '';
  const base = en ? `${l.help}× help, ${l.harm}× chaos` : `${l.help}× Hilfe, ${l.harm}× Chaos`;
  if (!l.known) return en ? `${l.user}: no story yet. Redeem an effect to start one.` : `${l.user}: noch keine Geschichte. Ein Effekt, und sie beginnt.`;
  if (!l.titles.length) {
    const next = LEGENDS.filter(([id, , , , min]) => minOf(l.th, id, min) > 0).map(([id, de, enN, k, min]) => ({ t: en ? enN : de, left: minOf(l.th, id, min) - (l[k] || 0) })).filter((x) => x.left > 0).sort((a, b) => a.left - b.left)[0];
    return (en ? `${l.user}: ${base}. No title yet` : `${l.user}: ${base}. Noch kein Titel`) + (next ? (en ? ` – ${next.t} is ${next.left} away.` : ` – bis ${next.t} fehlen ${next.left}.`) : '.');
  }
  const t = l.titles.map((x) => `${en ? x.en : x.de} (${x.why[en ? 1 : 0].replace('{n}', x.n)})`).join(' · ');
  return `🏅 ${l.user}: ${t}`;
}

// Quellen anschließen: Engine-Quittungen (echte Einlösungen) und Zomboid-Statistik (Tod, Rettung, Spieltage)
export function wireWorldEvents(world, { engine, pzStats }) {
  engine.on('game_result', (r) => {
    if (!r || !r.ok || r.sim || r.test || r.dry || r.system || !r.user || r.user === 'Stream-Check') return;
    const a = r.action || {}, cmd = r.step?.cmd || a.effect?.game?.cmd || '';
    const first = !r.stepIndex && (!r.part || r.part === 'main'); // Szene: nur der Hauptteil zählt; Kombi: ein Effekt, nicht je Schritt
    if (first) world.record('effect', { user: r.user, direction: a.direction || '', title: a.title, cmd });
    // Hilfe, während das Lagebild "kritisch" zeigt, zählt als Rettung (einmal je Einlösung, nicht je Kombi-Schritt)
    if (a.direction === 'help' && engine.situationState?.()?.level === 'critical' && first) world.record('save', { user: r.user, title: a.title });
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
