// Rettungsaufruf (Zomboid, ab Werk aus): Wird das Lagebild "kritisch", öffnet sich ein Countdown.
// Lösen Zuschauer in dieser Zeit genug Hilfe-Effekte ein, kommt zusätzlich die Rettung (ein Hilfe-Effekt,
// den der Streamer wählt) - als Gemeinschaftsaktion, ohne Zufall und ohne Einsatz.
// Nicht jedes Mal: Abklingzeit zwischen zwei Aufrufen. Simulator und Tests zählen nie.
//
// Drei Zusagen:
//   1. Das Ziel ist mit den gerade angebotenen Kanalpunkte-Hilfen erreichbar (reachableHelp). Reichen sie nicht für das
//      eingestellte Ziel, wird es für diesen Aufruf kleiner; geht gar keine, startet kein Aufruf.
//   2. Aufruf und Rettung gehören zu genau einer Figur. Tod, Figur- oder Spielwechsel, Not-Aus und Verbindungsverlust beenden ihn.
//   3. Hat sich die Lage vorher gelöst, wird das gesagt - die Rettung kommt nicht mehr hinterher.
import { EventEmitter } from 'node:events';

export const RESCUE_DEFAULTS = { enabled: false, seconds: 60, need: 1, cooldownMin: 20, actionId: 'pz_firstaid', bitsFirst: false };
// So lange darf eine zugesagte Rettung auf ihren Platz warten (laufender Effekt, kurze Spielpause), danach verfällt sie
export const RESCUE_VALID_MS = 120000;

export function normalizeRescue(v = {}, cur = RESCUE_DEFAULTS) {
  const o = v && typeof v === 'object' ? v : {};
  const out = { ...RESCUE_DEFAULTS, ...cur };
  const int = (x, lo, hi, name) => { const n = Math.round(Number(x)); if (!(n >= lo && n <= hi)) throw new Error(`${name}: ${lo} bis ${hi}`); return n; };
  if (o.enabled !== undefined) out.enabled = o.enabled === true;
  if (o.bitsFirst !== undefined) out.bitsFirst = o.bitsFirst === true; // bewusste Wahl: Bits vor der Rettung
  if (o.seconds !== undefined) out.seconds = int(o.seconds, 20, 180, 'Dauer des Rettungsaufrufs (Sekunden)');
  if (o.need !== undefined) out.need = int(o.need, 1, 10, 'Nötige Hilfe-Effekte');
  if (o.cooldownMin !== undefined) out.cooldownMin = int(o.cooldownMin, 5, 120, 'Abstand zwischen zwei Aufrufen (Minuten)');
  if (o.actionId !== undefined) {
    const id = String(o.actionId || '');
    if (id && !/^[\w.-]{1,80}$/.test(id)) throw new Error('Ungültiger Rettungs-Effekt');
    out.actionId = id;
  }
  return out;
}

// Wie viele Hilfe-Effekte können Zuschauer im Zeitfenster wirklich auslösen?
// offers: [{ id, key, readyAt, cooldownMs, runMs }] - key = Abklinggruppe. Effekte derselben Gruppe sperren sich gegenseitig,
// alle zusammen laufen nacheinander (runMs je Effekt samt Atempause).
export function reachableHelp(offers, { now = Date.now(), windowMs = 60000 } = {}) {
  const groups = new Map();
  for (const o of offers || []) {
    const g = groups.get(o.key) || { at: Math.max(now, o.readyAt || 0), cooldownMs: Math.max(0, o.cooldownMs || 0), runMs: o.runMs || 0 };
    g.runMs = Math.min(g.runMs, o.runMs || 0);
    groups.set(o.key, g);
  }
  // Einfaches Durchspielen: immer die Gruppe nehmen, die als nächste bereit ist
  const end = now + windowMs;
  let t = now, n = 0;
  while (n < 20) {
    const next = [...groups.values()].sort((a, b) => a.at - b.at || a.cooldownMs - b.cooldownMs)[0];
    if (!next) break;
    const start = Math.max(t, next.at);
    const done = start + next.runMs;
    if (start > end || done > end) break;
    n++; t = done;
    next.at = done + next.cooldownMs;
  }
  return n;
}

export class RescueCall extends EventEmitter {
  constructor({ now = () => Date.now() } = {}) {
    super();
    this.now = now;
    this.active = null; // { id, figure, started, until, need, got, helpers: [] }
    this.lastAt = 0;
    this.seq = 0;
    this.waiting = null; // warum gerade kein Aufruf startet, obwohl es kritisch ist: 'no_help'
  }

  // Lagebild ist kritisch: Aufruf starten, wenn eingeschaltet, Abklingzeit vorbei und Hilfe wirklich verfügbar
  // ctx: { figure, reachable } - reachable = Ergebnis von reachableHelp für dieses Zeitfenster
  maybeStart(cfg, { figure = null, reachable = Infinity } = {}) {
    const c = cfg || RESCUE_DEFAULTS;
    const t = this.now();
    this.waiting = null;
    if (!c.enabled || this.active) return false;
    if (this.lastAt && t - this.lastAt < c.cooldownMin * 60000) return false;
    if (!(reachable >= 1)) { this.waiting = 'no_help'; return false; } // verbraucht keine Abklingzeit: der nächste Takt versucht es wieder
    this.active = { id: ++this.seq, figure, started: t, until: t + c.seconds * 1000, need: Math.min(c.need, reachable), got: 0, helpers: [] };
    this.lastAt = t;
    this.emit('start', this.view());
    return true;
  }

  // Ein Hilfe-Effekt lief im Spiel (echte Einlösung)
  contribute(user, { figure = undefined } = {}) {
    const a = this.active;
    if (!a || this.now() > a.until) return false;
    if (figure !== undefined && figure !== a.figure) { this.cancel('figure'); return false; }
    a.got++;
    if (user && !a.helpers.some((h) => h.toLowerCase() === String(user).toLowerCase())) a.helpers.push(String(user).slice(0, 40));
    this.emit('progress', this.view());
    if (a.got >= a.need) { this.active = null; this.emit('success', { ...a, expiresAt: this.now() + RESCUE_VALID_MS }); }
    return true;
  }

  // regelmäßig aufrufen: abgelaufener Aufruf endet ohne Rettung
  tick() {
    const a = this.active;
    if (a && this.now() > a.until) { this.active = null; this.emit('expired', { ...a }); }
  }

  // reason: death | figure | link | panic | game | off | resolved ('resolved' = die Lage hat sich vorher gelöst)
  cancel(reason = 'off') {
    if (!this.active) return false;
    const a = this.active; this.active = null;
    this.emit(reason === 'resolved' ? 'resolved' : 'cancelled', { ...a, cancelled: true, reason });
    return true;
  }

  view() {
    const a = this.active;
    return a ? { until: a.until, need: a.need, got: a.got, helpers: a.helpers.slice(0, 5) } : null;
  }
}

export function rescueChatLine(kind, d, loc = 'de') {
  const en = loc === 'en';
  const names = (d.helpers || []).join(', ');
  if (kind === 'start') return en ? `🚨 Rescue call! ${d.need}× help within ${Math.round((d.until - Date.now()) / 1000)} s and the rescue arrives.` : `🚨 Rettungsaufruf! ${d.need}× Hilfe in ${Math.round((d.until - Date.now()) / 1000)} s, und die Rettung kommt.`;
  if (kind === 'success') return en ? `🛟 Rescue is coming – thanks ${names}!` : `🛟 Die Rettung kommt – danke ${names}!`;
  if (kind === 'resolved') return en ? `💚 You already made it${names ? ` – thanks ${names}` : ''}!` : `💚 Ihr habt es bereits geschafft${names ? ` – danke ${names}` : ''}!`;
  return null;
}
