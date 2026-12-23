// Moment-Wertung (moments.js) und Rückblick nach dem Stream (stream-review.js), ohne Server.
import assert from 'node:assert/strict';
const { MomentMeter, scoreMoment, countsAsReaction, momentLabel } = await import('../src/moments.js');
const { buildReview, suggestCost } = await import('../src/stream-review.js');
const { openDb } = await import('../src/db.js');

// --- Moment-Wertung ---
const T0 = 1_000_000_000;
// Grundrauschen: 9 Nachrichten in 4,5 Minuten = 2/min; danach 10 in der Minute ab dem Effekt
const ts = [...Array.from({ length: 9 }, (_, i) => T0 - 290_000 + i * 30_000), ...Array.from({ length: 10 }, (_, i) => T0 + i * 5_000)];
let r = scoreMoment(ts, T0);
assert.deepEqual(r, { after: 10, basePerMin: 2, lift: 5 });
// die letzte halbe Minute vor dem Effekt zählt nicht zum Grundrauschen (Vorfreude)
r = scoreMoment([T0 - 10_000, T0 - 20_000, T0 + 1000], T0);
assert.equal(r.basePerMin, 0); assert.equal(r.lift, 1, 'leerer Kanal: Grundrauschen mindestens 1/min');
assert.equal(momentLabel(5), 'hot'); assert.equal(momentLabel(2.1), 'good'); assert.equal(momentLabel(0.5), 'quiet'); assert.equal(momentLabel(null), null);
// Bots und Befehle zählen nicht
assert.equal(countsAsReaction({ chatter_user_login: 'nightbot', message: { text: 'hi' } }), false);
assert.equal(countsAsReaction({ chatter_user_login: 'lena', message: { text: '!effekte' } }), false);
assert.equal(countsAsReaction({ chatter_user_login: 'lena', message: { text: 'LUL' } }), true);

// Messung mit Uhr und Zeitgebern aus dem Test
let now = T0;
const timers = []; const fakeTimers = { setTimeout: (fn, ms) => { const h = { fn, at: now + ms }; timers.push(h); return h; }, clearTimeout: (h) => { const i = timers.indexOf(h); if (i >= 0) timers.splice(i, 1); } };
const saved = {};
const store = { get: (sid) => saved[sid], set: (sid, v) => { saved[sid] = v; } };
const mm = new MomentMeter({ store, now: () => now, timers: fakeTimers });
mm.track({ redId: 7, sessionId: 1, actionId: 'a', startTs: now });
now += 61_000; timers.shift().fn();
assert.equal(saved[1], undefined, 'ohne je eine Chat-Nachricht keine Wertung');
for (let i = 0; i < 4; i++) { now = T0 + 120_000 + i * 60_000; mm.chat({ chatter_user_login: 'x', message: { text: 'hallo' } }); }
now = T0 + 400_000;
mm.track({ redId: 8, sessionId: 1, actionId: 'a', startTs: now });
for (let i = 0; i < 6; i++) { now += 5_000; mm.chat({ chatter_user_login: 'y', message: { text: 'OMG' } }); }
now = T0 + 400_000 + 61_000; timers.shift().fn();
assert.deepEqual(saved[1][8], { a: 'a', at: T0 + 400_000, n: 6, b: 0.9, l: 6 });
mm.track({ redId: 9, sessionId: 1, actionId: 'a' }); mm.close();
assert.equal(timers.length, 0, 'close räumt offene Messungen ab');

// --- Rückblick ---
const actions = [
  { id: 'heal', title: 'Verband', cost: 300, enabled: true, direction: 'help' },
  { id: 'horde', title: 'Horde', cost: 1000, enabled: true, direction: 'harm' },
  { id: 'fog', title: 'Nebel', cost: 500, enabled: true, direction: 'harm' },
  { id: 'never', title: 'Nie genutzt', cost: 800, enabled: true, direction: 'harm' },
  { id: 'off', title: 'Aus', cost: 800, enabled: false },
  { id: 'broken', title: 'Kaputt', cost: 400, enabled: true },
];
let id = 0;
const row = (actionId, status, extra = {}) => ({ id: ++id, ts: T0 + id * 60_000, userId: extra.u || 'u1', user: extra.u || 'Lena', actionId, cost: actions.find((a) => a.id === actionId).cost, status, reason: extra.reason || null, startedAt: T0 + id * 60_000, finishedAt: T0 + id * 60_000 + 20_000 });
const rows = [
  row('heal', 'done'), row('heal', 'done', { u: 'Tom' }), row('horde', 'done'), row('horde', 'done', { u: 'Tom' }), row('horde', 'refunded', { reason: 'Cooldown läuft noch' }),
  row('horde', 'refunded', { reason: 'Limit pro Zuschauer erreicht' }), row('fog', 'done'), row('fog', 'done'), row('broken', 'failed', { reason: 'Effekt fehlgeschlagen' }),
  row('broken', 'failed', { reason: 'Effekt fehlgeschlagen' }), row('heal', 'refunded', { reason: 'ChaosCore ist gerade pausiert' }),
];
const moments = { 3: { a: 'horde', n: 30, b: 3, l: 10 }, 4: { a: 'horde', n: 20, b: 4, l: 5 }, 7: { a: 'fog', n: 1, b: 3, l: 0.3 }, 8: { a: 'fog', n: 2, b: 4, l: 0.5 }, 1: { a: 'heal', n: 6, b: 3, l: 2 } };
const rv = buildReview({ session: { id: 5 }, rows, moments, actions, recent: {}, recentSessions: 2 });
assert.deepEqual(rv.totals, { received: 11, done: 6, refunded: 3, failed: 2, viewers: 2, points: 300 + 300 + 1000 + 1000 + 500 + 500, help: 2, harm: 4 });
assert.equal(rv.top[0].title, 'Horde'); assert.equal(rv.top[0].lift, 10);
assert.equal(rv.effects.find((e) => e.id === 'horde').lift, 7.5);
assert.equal(rv.effects.find((e) => e.id === 'horde').label, 'hot');
const sug = Object.fromEntries(rv.suggestions.map((s) => [s.id, s]));
assert.equal(sug.horde.type, 'raise'); assert.equal(sug.horde.to, 1250, 'Nachfrage höher als erlaubt: +25 %');
assert.equal(sug.broken.type, 'fix');
assert.equal(sug.never.type, 'lower'); assert.equal(sug.never.to, 600); assert.match(sug.never.text, /letzten 3 Streams/);
assert.match(buildReview({ rows, moments, actions, recentSessions: 1, game: 'pz' }).suggestions.find((s) => s.id === 'never').text, /Bibliothek/);
assert.match(buildReview({ rows, moments, actions, recentSessions: 1, game: 'cs2' }).suggestions.find((s) => s.id === 'never').text, /ausschalten/);
// kurzer erster Stream (11 Minuten, keine früheren): noch keine Aussage über "nie eingelöst"
const early = buildReview({ rows, moments, actions });
assert.ok(early.early && !early.suggestions.some((s) => s.type === 'lower'), 'zu früh zum Senken');
assert.ok(!buildReview({ rows, moments: { 3: { a: 'horde', n: 0, b: 2, l: 0 } }, actions }).top.length, 'ein stiller Effekt ist kein starker Moment');
// viele ungenutzte: 3 einzeln (teuerste zuerst), Rest gesammelt
const many = [...actions, ...Array.from({ length: 6 }, (_, i) => ({ id: 'u' + i, title: 'U' + i, cost: 100 + i * 100, enabled: true }))];
const ms = buildReview({ rows, moments, actions: many, recentSessions: 1 }).suggestions;
assert.deepEqual(ms.filter((s) => s.type === 'lower').map((s) => s.id), ['never', 'u5', 'u4']);
const grp = ms.find((s) => s.type === 'unused');
assert.deepEqual(grp.ids, ['u3', 'u2', 'u1', 'u0']); assert.match(grp.title, /4 weitere/);
assert.equal(sug.fog.type, 'quiet');
assert.ok(!sug.off && !sug.heal, 'ausgeschaltete und gut laufende Effekte ohne Vorschlag');
assert.deepEqual(rv.refundReasons.map((x) => [x.reason, x.n, x.demand, x.own]), [['Effekt fehlgeschlagen', 2, false, false], ['Cooldown läuft noch', 1, true, false], ['Limit pro Zuschauer erreicht', 1, true, false], ['ChaosCore ist gerade pausiert', 1, false, true]]);
assert.deepEqual(rv.topViewers[0], { name: 'Lena', n: 4, help: 1, harm: 3 });
// in einer der letzten Sitzungen eingelöst: kein Senken-Vorschlag
assert.ok(!buildReview({ rows, moments, actions, recent: { never: 1 }, recentSessions: 1 }).suggestions.some((s) => s.id === 'never'));
// englisch
assert.match(buildReview({ rows, moments, actions, locale: 'en' }).suggestions.find((s) => s.id === 'horde').text, /Wanted more often/);
assert.equal(suggestCost(95, 1.25), 120); assert.equal(suggestCost(1000, 1.25), 1250); assert.equal(suggestCost(4000, 0.75), 3000);

// --- Datenbank: Sitzungen und ihre Zeilen ---
const db = openDb();
db.record({ redemptionId: 'x1', userId: 'u1', userName: 'Lena', actionId: 'heal', category: 'small', cost: 300 });
const sl = db.sessionList(5);
assert.equal(sl.length, 1); assert.equal(sl[0].n, 1);
const sr = db.sessionRows(sl[0].id);
assert.equal(sr[0].actionId, 'heal'); assert.equal(sr[0].status, 'received'); assert.equal(sr[0].cost, 300);
db.close();
// --- Kleine Kanäle: keine Empfehlung aus fehlenden Messwerten (Befund 23.12.) ---
const H = 3_600_000;
const small = [{ id: 'bandage', title: 'Verband', cost: 150, enabled: true, category: 'help' }, { id: 'coffee', title: 'Kaffee', cost: 200, enabled: true, category: 'help' }];
const at = (i, min, actionId, status = 'done', x = {}) => ({ id: i, ts: T0 + min * 60_000, startedAt: T0 + min * 60_000, finishedAt: T0 + min * 60_000 + 5000, userId: 'u', user: 'Lena', actionId, status, cost: 150, ...x });
const two = { startedAt: T0, lastSeen: T0 + 2 * H };
let q = buildReview({ session: two, rows: [at(1, 0, 'bandage'), at(2, 3, 'bandage'), at(3, 6, 'bandage')], moments: {}, actions: small, recent: { coffee: 1 }, recentSessions: 1 });
assert.deepEqual(q.suggestions, [], 'drei Verbände in zwei Stunden ohne Chatdaten: nichts zu empfehlen');
assert.equal(q.session.minutes, 120); assert.deepEqual(q.observed, { done: 3, measured: 0 }); assert.equal(q.hasMoments, false);
// auch oft gelaufen: ohne Messung oder bei ohnehin stillem Chat keine Aussage zur Reaktion
const lots = Array.from({ length: 20 }, (_, i) => at(i + 1, i * 5, 'bandage'));
const flat = (b, l) => Object.fromEntries(lots.map((r) => [r.id, { a: 'bandage', n: b ? 1 : 0, b, l }]));
const types = (m, s = two) => buildReview({ session: s, rows: lots, moments: m, actions: small, recent: { coffee: 1 }, recentSessions: 1 }).suggestions.map((x) => x.type);
assert.deepEqual(types({}), []); assert.deepEqual(types(flat(0, 0)), []); assert.deepEqual(types(flat(0.4, 0.5)), []);
assert.deepEqual(types(flat(3, 0.4)), ['raise'], 'mit echten Messwerten bleibt die Empfehlung');
// aktive Spielzeit zählt statt der Zeit, die nur die App offen war
assert.equal(buildReview({ session: { ...two, lastSeen: T0 + 9 * H, activeMs: H }, rows: [at(1, 0, 'bandage')], actions: small }).session.minutes, 60);
// Ursachen trennen: gesperrt durch den Kaffee, volle Warteliste, eigene Abklingzeit
const no = (i, min, id2, reason) => at(i, min, id2, 'refunded', { reason, startedAt: null, finishedAt: null });
q = buildReview({ session: two, rows: [at(1, 0, 'bandage'), at(2, 10, 'bandage'), at(3, 20, 'coffee'), no(4, 21, 'bandage', 'Cooldown läuft noch'), no(5, 21, 'bandage', 'Cooldown läuft noch')], actions: small });
assert.equal(q.suggestions[0].type, 'cooldown'); assert.match(q.suggestions[0].text, /Kaffee/); assert.ok(!q.suggestions.some((x) => x.type === 'raise'));
q = buildReview({ session: two, rows: [at(1, 0, 'bandage'), at(2, 10, 'bandage'), no(3, 21, 'bandage', 'Warteschlange ist voll'), no(4, 21, 'bandage', 'Warteschlange war zu lange voll')], actions: small, recent: { coffee: 1 }, recentSessions: 1, locale: 'en' });
assert.deepEqual(q.suggestions.map((x) => x.type), ['queue']); assert.match(q.suggestions[0].text, /5 s on average/);
q = buildReview({ session: two, rows: [at(1, 0, 'bandage'), at(2, 10, 'bandage'), no(3, 10, 'bandage', 'Cooldown läuft noch'), no(4, 11, 'bandage', 'Cooldown läuft noch')], actions: small });
assert.equal(q.suggestions[0].type, 'raise');
// Überlappende Messfenster: eine gemeinsame Szene, kein Wert je Effekt
q = buildReview({ session: two, rows: [at(1, 0, 'bandage'), at(2, 0.5, 'coffee', 'done', { user: 'Tom', game: 'partial', note: 'Kaffee angekommen, Ton ausgefallen' })], moments: { 1: { n: 9, b: 2, l: 4.5 }, 2: { n: 12, b: 2, l: 6 } }, actions: small });
assert.equal(q.top.length, 1); assert.deepEqual([q.top[0].title, q.top[0].user, q.top[0].lift, q.top[0].scene], ['Verband + Kaffee', 'Lena, Tom', 6, true]);
assert.ok(q.effects.every((e) => e.lift === null)); assert.equal(q.partials[0].note, 'Kaffee angekommen, Ton ausgefallen');
console.log('REVIEW-OK');
