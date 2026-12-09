// Moment-Wertung: Wie stark hat der Chat auf einen Effekt reagiert?
// Gemessen wird nur, was ChaosCore ohnehin sieht: Chat-Nachrichten (EventSub channel.chat.message).
//   Grundrauschen  Nachrichten pro Minute in den 5 Minuten VOR dem Effekt (ohne die letzte halbe Minute,
//                  damit die Vorfreude auf einen angekündigten Effekt nicht als Grundrauschen zählt).
//   Reaktion       Nachrichten in der Minute AB dem Effekt.
//   Wert (lift)    Reaktion / max(Grundrauschen, 1). 1 = wie immer, 3 = dreimal so viel los wie sonst.
// Ohne Chat-Daten (Chat-Abo fehlt, leerer Kanal) gibt es keinen Wert - lieber keine Zahl als eine falsche.
// Nachrichten von Bots und Befehle (!…) zählen nicht: Sie sagen nichts über die Stimmung.
// Speicher: nur Zeitstempel (keine Texte, keine Namen), höchstens 6 Minuten zurück, höchstens 5000 Einträge.

export const WINDOW_MS = 60_000;
export const BASE_MS = 300_000;
export const BASE_SKIP_MS = 30_000;
const MAX_TS = 5000;
const BOT_NAMES = new Set(['nightbot', 'streamelements', 'streamlabs', 'moobot', 'fossabot', 'wizebot', 'soundalerts', 'sery_bot', 'kofistreambot']);

export function countsAsReaction(ev = {}) {
  const login = String(ev.chatter_user_login || ev.chatter_user_name || '').toLowerCase();
  if (BOT_NAMES.has(login)) return false;
  const text = String(ev.message?.text ?? ev.text ?? '').trim();
  if (!text || text.startsWith('!')) return false;
  return true;
}

// Reiner Rechenteil (für Tests und für die Auswertung im Rückblick)
export function scoreMoment(ts, startTs, { windowMs = WINDOW_MS, baseMs = BASE_MS, skipMs = BASE_SKIP_MS } = {}) {
  let after = 0, before = 0;
  const baseFrom = startTs - baseMs, baseTo = startTs - skipMs;
  for (const t of ts) {
    if (t >= startTs && t < startTs + windowMs) after++;
    else if (t >= baseFrom && t < baseTo) before++;
  }
  const basePerMin = before / ((baseMs - skipMs) / 60_000);
  const lift = Math.round((after / Math.max(basePerMin, 1)) * 10) / 10;
  return { after, basePerMin: Math.round(basePerMin * 10) / 10, lift };
}

// Einordnung für die Anzeige
export function momentLabel(lift) {
  if (lift == null) return null;
  if (lift >= 4) return 'hot';
  if (lift >= 2) return 'good';
  if (lift >= 1) return 'ok';
  return 'quiet';
}

export class MomentMeter {
  // store: { get(sessionId) -> {}, set(sessionId, obj) } (DB-kv); now: Uhr (Tests)
  constructor({ store, now = () => Date.now(), timers = { setTimeout, clearTimeout } } = {}) {
    this.ts = [];
    this.store = store;
    this.now = now;
    this.timers = timers;
    this.pending = new Set();
    this.chatSeen = false; // ohne eine einzige Chat-Nachricht gibt es keine Wertung
  }

  chat(ev) {
    this.chatSeen = true;
    if (!countsAsReaction(ev)) return;
    const t = this.now();
    this.ts.push(t);
    if (this.ts.length > MAX_TS) this.ts.splice(0, this.ts.length - MAX_TS);
    const keepFrom = t - BASE_MS - WINDOW_MS;
    let i = 0;
    while (i < this.ts.length && this.ts[i] < keepFrom) i++;
    if (i) this.ts.splice(0, i);
  }

  // Effekt hat begonnen: nach Ablauf des Fensters auswerten und beim Effekt speichern.
  // m: { redId, sessionId, actionId, startTs }
  track(m) {
    if (!m?.redId || !m.sessionId) return;
    const startTs = m.startTs || this.now();
    const wait = Math.max(0, startTs + WINDOW_MS - this.now()) + 250;
    const h = this.timers.setTimeout(() => { this.pending.delete(h); this.evaluate({ ...m, startTs }); }, wait);
    h?.unref?.();
    this.pending.add(h);
  }

  evaluate(m) {
    if (!this.chatSeen) return null;
    const r = scoreMoment(this.ts, m.startTs);
    const all = this.store?.get(m.sessionId) || {};
    all[m.redId] = { a: m.actionId, at: m.startTs, n: r.after, b: r.basePerMin, l: r.lift };
    const keys = Object.keys(all);
    if (keys.length > 2000) for (const k of keys.slice(0, keys.length - 2000)) delete all[k];
    this.store?.set(m.sessionId, all);
    return r;
  }

  close() { for (const h of this.pending) this.timers.clearTimeout(h); this.pending.clear(); }
}
