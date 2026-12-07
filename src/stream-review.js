// Rückblick nach dem Stream: was lief, was hat den Chat bewegt, was blieb liegen, was sollte sich ändern.
// Rein rechnend aus den gespeicherten Einlösungen einer Sitzung (db.sessionRows) und den Moment-Werten
// (moments.js). Vorschläge sind bewusst vorsichtig und begründet; geändert wird hier nichts.
import { momentLabel } from './moments.js';

const DEMAND_REASONS = ['Cooldown läuft noch', 'Limit pro Zuschauer erreicht', 'Warteschlange ist voll', 'Warteschlange war zu lange voll'];
const OWN_REASONS = ['ChaosCore ist gerade pausiert', 'Aktion ist deaktiviert', 'Not-Aus ausgelöst', 'Vom Streamer übersprungen'];
const QUIET_LIFT = 0.8;
const MIN_JUDGE_MIN = 45; // ab so vielen Minuten Stream ist "nie eingelöst" eine Aussage
const LOWER_MAX = 3;

const round = (v, step) => Math.max(step, Math.round(v / step) * step);
export const suggestCost = (cost, factor) => { const v = cost * factor; return round(v, v < 300 ? 10 : v < 2000 ? 50 : 100); };

// rows: Einlösungen einer Sitzung · moments: { redId: { a, n, b, l } } · actions/bitsActions: aktuelle Listen
// recent: { actionId: Anzahl erledigt in den letzten Sitzungen vor dieser } (für "lange nicht genutzt")
export function buildReview({ session = {}, rows = [], moments = {}, actions = [], bitsActions = [], recent = {}, recentSessions = 0, locale = 'de', game = null } = {}) {
  const en = locale === 'en';
  const byId = new Map([...actions.map((a) => [a.id, { ...a, kind: 'points' }]), ...bitsActions.map((a) => [a.id, { ...a, kind: 'bits' }])]);
  const titleOf = (id) => byId.get(id)?.title || id;
  const done = rows.filter((r) => r.status === 'done');
  const refunded = rows.filter((r) => r.status === 'refunded');
  const failed = rows.filter((r) => r.status === 'failed');
  const start = rows.length ? Math.min(...rows.map((r) => r.ts)) : session.startedAt || null;
  const end = rows.length ? Math.max(...rows.map((r) => r.finishedAt || r.ts)) : session.lastSeen || null;

  // je Effekt
  const per = new Map();
  const slot = (id) => { if (!per.has(id)) per.set(id, { id, title: titleOf(id), done: 0, refunded: 0, failed: 0, demand: 0, lifts: [], kind: byId.get(id)?.kind || 'points', direction: byId.get(id)?.direction || null }); return per.get(id); };
  for (const r of rows) {
    const p = slot(r.actionId);
    if (r.status === 'done') p.done++;
    else if (r.status === 'refunded') { p.refunded++; if (DEMAND_REASONS.includes(r.reason)) p.demand++; }
    else if (r.status === 'failed') p.failed++;
    const m = moments[r.id];
    if (m && r.status === 'done') p.lifts.push(m.l);
  }
  const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
  const effects = [...per.values()].map((p) => ({ ...p, lift: avg(p.lifts), label: momentLabel(avg(p.lifts)), lifts: undefined }))
    .sort((a, b) => b.done - a.done || (b.lift ?? -1) - (a.lift ?? -1));

  // die stärksten Momente (einzelne Einlösungen)
  const top = done.filter((r) => moments[r.id] && moments[r.id].l >= 1).map((r) => ({ id: r.id, title: titleOf(r.actionId), user: r.user, at: r.startedAt || r.ts, lift: moments[r.id].l, msgs: moments[r.id].n, base: moments[r.id].b ?? null }))
    .sort((a, b) => b.lift - a.lift || b.msgs - a.msgs).slice(0, 5);

  // Zuschauer
  const viewers = new Map();
  for (const r of done) { if (!r.userId) continue; const v = viewers.get(r.userId) || { name: r.user, n: 0, help: 0, harm: 0 }; v.n++; const d = byId.get(r.actionId)?.direction; if (d === 'help') v.help++; if (d === 'harm') v.harm++; viewers.set(r.userId, v); }
  const topViewers = [...viewers.values()].sort((a, b) => b.n - a.n).slice(0, 5);

  // Gründe für Erstattungen
  const reasons = {};
  for (const r of [...refunded, ...failed]) { const k = r.reason || (en ? 'unknown' : 'unbekannt'); reasons[k] = (reasons[k] || 0) + 1; }
  const refundReasons = Object.entries(reasons).map(([reason, n]) => ({ reason, n, own: OWN_REASONS.includes(reason), demand: DEMAND_REASONS.includes(reason) })).sort((a, b) => b.n - a.n);

  // Vorschläge
  const suggestions = [];
  const hours = start && end ? Math.max(0.5, (end - start) / 3_600_000) : 1;
  for (const p of per.values()) {
    const a = byId.get(p.id);
    if (!a) continue;
    if (p.failed >= 2 && p.failed >= p.done) {
      suggestions.push({ type: 'fix', id: p.id, title: p.title, text: en ? `Failed ${p.failed}× – test it before the next stream (Effects → Preparation).` : `${p.failed}× fehlgeschlagen – vor dem nächsten Stream testen (Effekte → Vorbereitung).` });
    } else if (a.kind !== 'points') {
      continue; // Bits-Preise sind Stufen, die schlägt der Rückblick nicht um
    } else if (p.demand >= 2 && p.done >= 2) {
      const to = suggestCost(a.cost, 1.25);
      suggestions.push({ type: 'raise', id: p.id, title: p.title, cost: a.cost, to, text: en ? `Wanted more often than allowed (${p.demand}× refunded for cooldown, limit or full queue). Try ${to} instead of ${a.cost}.` : `Öfter gewollt als erlaubt (${p.demand}× erstattet wegen Cooldown, Limit oder voller Warteschlange). Probier ${to} statt ${a.cost}.` });
    } else if (p.done / hours >= 6 && (p.lift == null || p.lift < 1.5)) {
      const to = suggestCost(a.cost, 1.2);
      suggestions.push({ type: 'raise', id: p.id, title: p.title, cost: a.cost, to, text: en ? `Ran ${p.done}× but the chat barely reacted. A higher price (${to}) makes it rarer and more special.` : `Lief ${p.done}×, der Chat hat aber kaum reagiert. Ein höherer Preis (${to}) macht ihn seltener und besonderer.` });
    }
  }
  // eingeschaltet, aber in dieser und den letzten Sitzungen nie eingelöst. Erst ab einem längeren Stream
  // oder mit früheren Streams zum Vergleich - nach 10 Minuten ist "nie eingelöst" noch keine Aussage.
  // Die teuersten zuerst (dort liegt der Grund am ehesten im Preis), höchstens 3 einzeln, der Rest gesammelt.
  const minutes = start && end ? Math.round((end - start) / 60_000) : 0;
  const judge = recentSessions > 0 || minutes >= MIN_JUDGE_MIN;
  const unused = judge ? actions.filter((a) => a.enabled && !a.hardcore && !per.get(a.id) && !(recent[a.id] > 0)).sort((a, b) => b.cost - a.cost) : [];
  const swap = game === 'pz' ? (en ? ' or swap it in the library' : ' oder in der Bibliothek tauschen') : (en ? ' or switch it off' : ' oder ausschalten');
  for (const a of unused.slice(0, LOWER_MAX)) {
    const to = suggestCost(a.cost, 0.75);
    suggestions.push({ type: 'lower', id: a.id, title: a.title, cost: a.cost, to, text: recentSessions
      ? (en ? `Not redeemed in the last ${recentSessions + 1} streams. Lower it to ${to}${swap}.` : `In den letzten ${recentSessions + 1} Streams nie eingelöst. Auf ${to} senken${swap}.`)
      : (en ? `Not redeemed in this stream. Lower it to ${to}${swap}.` : `In diesem Stream nie eingelöst. Auf ${to} senken${swap}.`) });
  }
  if (unused.length > LOWER_MAX) {
    const rest = unused.slice(LOWER_MAX);
    suggestions.push({ type: 'unused', id: null, title: en ? `${rest.length} more effects never redeemed` : `${rest.length} weitere Effekte nie eingelöst`, ids: rest.map((a) => a.id),
      text: rest.map((a) => a.title).join(', ') + (game === 'pz'
        ? (en ? '. The library shows what fits instead.' : '. Die Bibliothek zeigt, was stattdessen passt.')
        : (en ? '. Fewer, clearer effects are often redeemed more.' : '. Weniger, klarere Effekte werden oft öfter eingelöst.')) });
  }
  // stille Effekte: liefen mehrfach, Chat blieb ruhiger als sonst
  for (const e of effects) if (e.done >= 2 && e.lift != null && e.lift < QUIET_LIFT && !suggestions.some((s) => s.id === e.id)) {
    suggestions.push({ type: 'quiet', id: e.id, title: e.title, text: en ? `Ran ${e.done}×, the chat got quieter than usual. Maybe it is hard to see on stream – a scene with a warning can help.` : `Lief ${e.done}×, der Chat wurde ruhiger als sonst. Vielleicht sieht man ihn im Stream schlecht – eine Szene mit Vorwarnung kann helfen.` });
  }

  const helpN = done.filter((r) => byId.get(r.actionId)?.direction === 'help').length;
  const harmN = done.filter((r) => byId.get(r.actionId)?.direction === 'harm').length;
  return {
    session: { id: session.id || null, start, end, minutes },
    totals: { received: rows.length, done: done.length, refunded: refunded.length, failed: failed.length, viewers: viewers.size, points: done.filter((r) => byId.get(r.actionId)?.kind !== 'bits').reduce((s, r) => s + r.cost, 0), help: helpN, harm: harmN },
    hasMoments: Object.keys(moments).length > 0, early: !judge,
    top, effects: effects.slice(0, 30), topViewers, refundReasons, suggestions: suggestions.slice(0, 12),
  };
}
