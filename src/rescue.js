// Rettungsaufruf (Zomboid, ab Werk aus): Wird das Lagebild "kritisch", öffnet sich ein Countdown.
// Lösen Zuschauer in dieser Zeit genug Hilfe-Effekte ein, kommt zusätzlich die Rettung (ein Hilfe-Effekt,
// den der Streamer wählt) - als Gemeinschaftsaktion, ohne Zufall und ohne Einsatz.
// Nicht jedes Mal: Abklingzeit zwischen zwei Aufrufen. Simulator und Tests zählen nie.
import { EventEmitter } from 'node:events';

export const RESCUE_DEFAULTS = { enabled: false, seconds: 60, need: 3, cooldownMin: 20, actionId: 'pz_firstaid' };

export function normalizeRescue(v = {}, cur = RESCUE_DEFAULTS) {
  const o = v && typeof v === 'object' ? v : {};
  const out = { ...RESCUE_DEFAULTS, ...cur };
  const int = (x, lo, hi, name) => { const n = Math.round(Number(x)); if (!(n >= lo && n <= hi)) throw new Error(`${name}: ${lo} bis ${hi}`); return n; };
  if (o.enabled !== undefined) out.enabled = o.enabled === true;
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

export class RescueCall extends EventEmitter {
  constructor({ now = () => Date.now() } = {}) {
    super();
    this.now = now;
    this.active = null; // { started, until, need, got, helpers: [] }
    this.lastAt = 0;
  }

  // Lagebild wurde kritisch: Aufruf starten, wenn eingeschaltet und die Abklingzeit vorbei ist
  maybeStart(cfg) {
    const c = cfg || RESCUE_DEFAULTS;
    const t = this.now();
    if (!c.enabled || this.active) return false;
    if (this.lastAt && t - this.lastAt < c.cooldownMin * 60000) return false;
    this.active = { started: t, until: t + c.seconds * 1000, need: c.need, got: 0, helpers: [] };
    this.lastAt = t;
    this.emit('start', this.view());
    return true;
  }

  // Ein Hilfe-Effekt lief im Spiel (echte Einlösung)
  contribute(user) {
    const a = this.active;
    if (!a || this.now() > a.until) return false;
    a.got++;
    if (user && !a.helpers.some((h) => h.toLowerCase() === String(user).toLowerCase())) a.helpers.push(String(user).slice(0, 40));
    this.emit('progress', this.view());
    if (a.got >= a.need) { this.active = null; this.emit('success', { ...a }); }
    return true;
  }

  // regelmäßig aufrufen: abgelaufener Aufruf endet ohne Rettung
  tick() {
    const a = this.active;
    if (a && this.now() > a.until) { this.active = null; this.emit('expired', { ...a }); }
  }

  cancel() { if (this.active) { const a = this.active; this.active = null; this.emit('expired', { ...a, cancelled: true }); } }

  view() {
    const a = this.active;
    return a ? { until: a.until, need: a.need, got: a.got, helpers: a.helpers.slice(0, 5) } : null;
  }
}

export function rescueChatLine(kind, d, loc = 'de') {
  const en = loc === 'en';
  if (kind === 'start') return en ? `🚨 Rescue call! ${d.need}× help within ${Math.round((d.until - Date.now()) / 1000)} s and the rescue arrives.` : `🚨 Rettungsaufruf! ${d.need}× Hilfe in ${Math.round((d.until - Date.now()) / 1000)} s, und die Rettung kommt.`;
  if (kind === 'success') return en ? `🛟 Rescue is coming – thanks ${d.helpers.join(', ')}!` : `🛟 Die Rettung kommt – danke ${d.helpers.join(', ')}!`;
  return null;
}
