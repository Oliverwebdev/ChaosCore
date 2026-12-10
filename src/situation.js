// Lagebild (Stufe 1): wie brenzlig ist es für die Figur gerade? Drei Stufen, höchstens drei Gründe.
// Regeln entscheiden, nichts wird ausgelöst - das Lagebild ist nur Anzeige (Dashboard, Overlay, auf Wunsch eine Chatzeile)
// und filtert in kritischer Lage das Effekt-Banner auf Hilfe.
//
// Datenvertrauen zuerst (fail-closed): Ohne frischen Herzschlag oder lebende Figur gibt es kein Lagebild.
// Fehlt ein Wert (Leben oder Zombies nicht lesbar), sagt das Lagebild nie "ruhig" - lieber "unklar".
// Hysterese: hoch sofort, herunter erst, wenn die niedrigere Stufe 15 s lang hält (kein Flackern).
// Verlauf: 60 s Werte für Trends (Leben fällt schnell) und eine kleine Stufen-Leiste.
import { EventEmitter } from 'node:events';

export const LEVELS = ['calm', 'tense', 'critical'];
// tenseAt / criticalAt: ab wie vielen Punkten die Lage angespannt bzw. kritisch ist (einstellbar, Standard 2 / 5)
export const SITUATION_DEFAULTS = { enabled: true, helpOnlyCritical: true, chat: false, chatCooldownSec: 120, tenseAt: 2, criticalAt: 5 };

export function normalizeSituation(v = {}, cur = SITUATION_DEFAULTS) {
  const o = v && typeof v === 'object' ? v : {};
  const out = { ...SITUATION_DEFAULTS, ...cur };
  for (const k of ['enabled', 'helpOnlyCritical', 'chat']) if (o[k] !== undefined) out[k] = o[k] === true;
  if (o.chatCooldownSec !== undefined) {
    const n = Math.round(Number(o.chatCooldownSec));
    if (!(n >= 60 && n <= 1800)) throw new Error('Abstand der Chatzeile: 60 bis 1800 Sekunden');
    out.chatCooldownSec = n;
  }
  for (const [k, lo, hi, what] of [['tenseAt', 1, 20, 'Angespannt ab'], ['criticalAt', 2, 30, 'Kritisch ab']]) {
    if (o[k] === undefined) continue;
    const n = Math.round(Number(o[k]));
    if (!(n >= lo && n <= hi)) throw new Error(`${what}: ${lo} bis ${hi} Punkte`);
    out[k] = n;
  }
  if (!(out.criticalAt > out.tenseAt)) throw new Error('„Kritisch ab“ muss über „Angespannt ab“ liegen.');
  return out;
}

const WORDS = {
  hp: ['Wenig Leben ({v})', 'Low health ({v})'],
  hpfall: ['Leben fällt schnell (−{v} in 60 s)', 'Health dropping fast (−{v} in 60 s)'],
  horde: ['{v} Zombies in der Nähe', '{v} zombies nearby'],
  bleeding: ['Blutet', 'Bleeding'],
  infected: ['Infiziert', 'Infected'],
  panic: ['Panik', 'Panic'],
  pain: ['Starke Schmerzen', 'Severe pain'],
  nightout: ['Nachts draußen', 'Outside at night'],
};
export const reasonText = (r, loc = 'de') => (WORDS[r.k]?.[loc === 'en' ? 1 : 0] || r.k).replace('{v}', String(r.v ?? ''));

// Bewertung eines Augenblicks: Punkte je Grund. st = PzLink.status(), hud = Spielwerte (oder null), hpMax60 = höchstes Leben der letzten 60 s
export function assess(st, hud, hpMax60 = null) {
  if (!st?.connected || !st.alive || !st.inGame) return { known: false, partial: false, score: 0, reasons: [] };
  const hpOk = typeof st.hp === 'number' && st.hpOk !== false;
  const nearOk = typeof st.zombiesNear === 'number' && st.nearOk !== false;
  const r = [];
  if (hpOk) {
    if (st.hp < 20) r.push({ k: 'hp', v: Math.round(st.hp), p: 5 });
    else if (st.hp < 35) r.push({ k: 'hp', v: Math.round(st.hp), p: 3 });
    else if (st.hp < 60) r.push({ k: 'hp', v: Math.round(st.hp), p: 1 });
    const fall = hpMax60 != null ? Math.round(hpMax60 - st.hp) : 0;
    if (fall >= 30) r.push({ k: 'hpfall', v: fall, p: 3 });
    else if (fall >= 15) r.push({ k: 'hpfall', v: fall, p: 2 });
  }
  if (nearOk) {
    const z = st.zombiesNear;
    if (z >= 15) r.push({ k: 'horde', v: z, p: 3 });
    else if (z >= 6) r.push({ k: 'horde', v: z, p: 2 });
    else if (z >= 3) r.push({ k: 'horde', v: z, p: 1 });
  }
  if (hud) {
    if ((hud.body || []).some((b) => b.bleed && !b.band)) r.push({ k: 'bleeding', p: 2 });
    if (hud.infected) r.push({ k: 'infected', p: 1 });
    const m = hud.moodles || {};
    if ((m.panic || 0) >= 3) r.push({ k: 'panic', p: 1 });
    if ((m.pain || 0) >= 3) r.push({ k: 'pain', p: 1 });
  }
  const night = typeof st.hour === 'number' && st.hour >= 0 ? (st.hour >= 21 || st.hour < 6) : false;
  if (night && st.outside === true && r.length) r.push({ k: 'nightout', p: 1 }); // nur verstärkend, nie allein
  r.sort((a, b) => b.p - a.p);
  return { known: true, partial: !hpOk || !nearOk, score: r.reduce((s, x) => s + x.p, 0), reasons: r };
}
export const levelOf = (score, c = SITUATION_DEFAULTS) => (score >= (c.criticalAt || 5) ? 'critical' : score >= (c.tenseAt || 2) ? 'tense' : 'calm');

export class Situation extends EventEmitter {
  constructor({ hysteresisMs = 15000, historyMs = 60000, now = () => Date.now() } = {}) {
    super();
    Object.assign(this, { hysteresisMs, historyMs, now });
    this.samples = []; // { t, hp, level }
    this.level = null; // null = unklar
    this.since = 0;
    this.downSince = 0;
    this.last = { known: false, partial: false, score: 0, reasons: [] };
  }

  // Neu anfangen (Einstellung geändert, Spiel gewechselt): kein alter Verlauf, keine alte Stufe
  reset() { this.line = null; this.samples = []; this.level = null; this.since = 0; this.downSince = 0; this.last = { known: false, partial: false, score: 0, reasons: [] }; }

  update(st, hud, cfg = SITUATION_DEFAULTS) {
    const t = this.now();
    this.samples = this.samples.filter((s) => t - s.t <= this.historyMs);
    const hpOk = typeof st?.hp === 'number' && st.hpOk !== false && st.connected && st.alive;
    const hps = this.samples.filter((s) => s.hp != null).map((s) => s.hp);
    const a = assess(st, hud, hps.length ? Math.max(...hps) : null);
    this.last = a;
    // Ohne Daten oder mit Lücken und ohne Grund zur Sorge: "unklar" statt "ruhig"
    const raw = !a.known ? null : (a.partial && levelOf(a.score, cfg) === 'calm' ? null : levelOf(a.score, cfg));
    const prev = this.level;
    if (raw === null || prev === null) { this.level = raw; this.downSince = 0; }
    else if (LEVELS.indexOf(raw) > LEVELS.indexOf(prev)) { this.level = raw; this.downSince = 0; }
    else if (LEVELS.indexOf(raw) < LEVELS.indexOf(prev)) {
      if (!this.downSince) this.downSince = t;
      if (t - this.downSince >= this.hysteresisMs) { this.level = raw; this.downSince = 0; }
    } else this.downSince = 0;
    this.samples.push({ t, hp: hpOk ? st.hp : null, level: this.level });
    if (this.level !== prev) { this.since = t; this.emit('change', { level: this.level, from: prev, reasons: a.reasons.slice(0, 3) }); }
    return this.view();
  }

  // Für Dashboard und Overlay: Stufe, Gründe (höchstens 3, mit Text), Verlauf in 5-s-Schritten (12 Felder)
  view(loc = 'de') {
    const t = this.now();
    const hist = [];
    for (let i = 11; i >= 0; i--) {
      const from = t - (i + 1) * 5000, to = t - i * 5000;
      const inSlot = this.samples.filter((s) => s.t > from && s.t <= to);
      hist.push(inSlot.length ? inSlot.reduce((w, s) => (LEVELS.indexOf(s.level) > LEVELS.indexOf(w) ? s.level : w), inSlot[0].level) : undefined);
    }
    return {
      level: this.level, since: this.since || null, partial: this.last.partial, score: this.last.score,
      line: this.line && this.line.level === this.level ? { text: this.line.text, src: this.line.src } : null,
      reasons: this.last.reasons.slice(0, 3).map((r) => ({ k: r.k, v: r.v ?? null, w: reasonText(r, loc) })),
      all: this.last.reasons.map((r) => ({ k: r.k, v: r.v ?? null, p: r.p, w: reasonText(r, loc) })),
      history: hist.map((l) => (l === undefined ? '' : l || '?')),
    };
  }
}

// Chatzeile beim Wechsel (ab Werk aus): nur bei "kritisch" und beim Ende davon, mit Mindestabstand
export function situationChatLine(ch, loc = 'de') {
  if (ch.level === 'critical') {
    const why = ch.reasons.map((r) => reasonText(r, loc)).join(', ');
    return loc === 'en' ? `Situation critical: ${why}. Help effects are in front now.` : `Lage kritisch: ${why}. Hilfe-Effekte stehen jetzt vorne.`;
  }
  if (ch.from === 'critical' && ch.level) return loc === 'en' ? 'Situation eased – thanks, chat.' : 'Lage entspannt sich – danke, Chat.';
  return null;
}
