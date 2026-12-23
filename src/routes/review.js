// Routen - Rückblick nach dem Stream (stream-review.js) mit Moment-Wertung (moments.js).
// body: { session } = Sitzungs-Id; ohne Angabe die jüngste Sitzung mit Einlösungen.
import { buildReview } from '../stream-review.js';

const RECENT = 3; // so viele Sitzungen davor zählen für "lange nicht eingelöst"

export const post = {
  '/api/review': async ({ body, res, json, cfg, rt }) => {
    const db = rt.db;
    if (!db?.sessionList) return json(res, 409, { error: 'Noch keine Daten.' });
    const sessions = db.sessionList(12);
    const want = Number(body?.session) || sessions[0]?.id;
    const idx = sessions.findIndex((s) => s.id === want);
    if (!want || idx < 0) return json(res, 200, { sessions: [], review: null });
    const recent = {};
    const before = sessions.slice(idx + 1, idx + 1 + RECENT);
    for (const s of before) for (const r of db.sessionRows(s.id)) if (r.status === 'done') recent[r.actionId] = (recent[r.actionId] || 0) + 1;
    const review = buildReview({
      session: { ...sessions[idx], activeMs: db.kvGet(`active_${want}`, 0) }, rows: db.sessionRows(want), moments: db.kvGet(`moments_${want}`, {}),
      actions: rt.actions?.list || [], bitsActions: rt.bitsActions?.list || [], recent, recentSessions: before.length, locale: cfg.server.locale, game: cfg.game?.profile === 'pz' ? 'pz' : 'cs2',
    });
    return json(res, 200, { sessions: sessions.map((s) => ({ id: s.id, startedAt: s.startedAt, n: s.n })), current: db.session?.() === want, review });
  },
};
