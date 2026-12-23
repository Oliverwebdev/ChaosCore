// Krisen (Zomboid): eine kritische Lage einer Figur, mit eigener Nummer. Ein Hilfe-Effekt ist ein Beitrag, noch keine Rettung.
// Getrennt festgehalten werden: wer beigetragen hat, ob der Bonus des Rettungsaufrufs ankam und ob dieselbe Figur überlebt hat.
//
//   survived   Figur lebt nach 30 s aktiver Spielzeit seit der letzten angekommenen Hilfe, und die Lage ist seit 15 s nicht mehr kritisch
//   died       dieselbe Figur ist gestorben
//   open       Daten fehlen (Verbindung weg, Spielstand oder Figur gewechselt, Not-Aus): Ausgang bleibt offen, niemand bekommt eine Rettung
//
// Aktive Spielzeit zählt nur zwischen frischen Herzschlägen ohne Pause. Höchstens eine Rettung je Person und Krise.
import { EventEmitter } from 'node:events';

export const SURVIVE_MS = 30000;
export const STABLE_MS = 15000;
const GAP_MS = 10000; // längere Lücke zwischen zwei Herzschlägen = Datenlücke

// Erkennt, ob noch dieselbe Figur gespielt wird: Spielstand, Mod-Start (Welt neu geladen), Tod, zurückgesprungene Überlebenszeit
export class FigureWatch {
  constructor() { this.n = 1; this.prev = null; }
  update(st) {
    if (!st?.connected || !st.inGame) return this.key; // keine Daten: nichts behaupten
    const p = this.prev;
    if (p) {
      const hoursBack = st.alive && p.hours != null && st.hours != null && st.hours < p.hours - 0.05;
      if ((st.save || '') !== p.save || (p.alive && !st.alive) || hoursBack) this.n++;
    }
    this.prev = { save: st.save || '', alive: !!st.alive, hours: st.alive ? st.hours ?? p?.hours ?? null : null };
    return this.key;
  }
  get key() { return `${this.prev?.save || ''}#${this.n}`; }
}

export class CrisisTracker extends EventEmitter {
  constructor({ now = () => Date.now(), firstId = 1 } = {}) {
    super();
    this.now = now;
    this.nextId = firstId;
    this.current = null;
    this.last = null;   // abgeschlossene Krise (für die Anzeige)
    this.beatAt = 0;
  }

  // Jeder Herzschlag. critical: true | false | null (unklar)
  beat({ connected, inGame, alive, paused, critical, figure }) {
    const t = this.now();
    const dt = this.beatAt ? t - this.beatAt : 0;
    this.beatAt = t;
    const c = this.current;
    if (c) {
      if (inGame && connected && !alive && figure !== c.figure) return this.close('died'); // der Tod selbst zählt die Figur weiter
      if (figure !== c.figure) return this.close('open', 'figure');
      if (!connected || !inGame || dt > GAP_MS) return this.close('open', 'link');
      if (!alive) return this.close('died');
      if (paused) return null;
      c.activeMs += dt;
      if (critical === null) { c.stableMs = 0; return null; }
      c.stableMs = critical ? 0 : c.stableMs + dt;
      if (critical) c.wasCriticalAt = t;
      if (c.stableMs >= STABLE_MS && (!c.people.size || c.activeMs - c.lastHelpMs >= SURVIVE_MS)) return this.close('survived');
      return null;
    }
    if (connected && inGame && alive && !paused && critical === true) {
      this.current = { id: this.nextId++, figure, startedAt: t, activeMs: 0, stableMs: 0, lastHelpMs: 0, people: new Map(), bonus: null };
      this.emit('start', this.view());
    }
    return null;
  }

  // Eine Hilfe ist im Spiel angekommen. Gibt die Nummer der Krise zurück oder null.
  contribute({ user, title = '', figure }) {
    const c = this.current;
    if (!c || (figure !== undefined && figure !== c.figure)) return null;
    c.lastHelpMs = c.activeMs;
    if (user) {
      const k = String(user).toLowerCase();
      const p = c.people.get(k) || { user: String(user).slice(0, 40), n: 0, title };
      p.n++; p.title = title || p.title;
      c.people.set(k, p);
    }
    return c.id;
  }

  // Bonus des Rettungsaufrufs: 'arrived' | 'failed' | 'expired' | 'resolved'
  bonus(state, figure) {
    const c = this.current;
    if (!c || (figure !== undefined && figure !== c.figure)) return null;
    c.bonus = state;
    if (state === 'arrived') c.lastHelpMs = c.activeMs;
    return c.id;
  }

  close(outcome, why = null) {
    const c = this.current;
    if (!c) return null;
    this.current = null;
    const people = [...c.people.values()];
    this.last = { id: c.id, outcome, why, startedAt: c.startedAt, endedAt: this.now(), helpers: people.map((p) => p.user), bonus: c.bonus };
    this.emit('end', { ...this.last, people });
    return this.last;
  }

  view() {
    const c = this.current;
    return c ? { id: c.id, startedAt: c.startedAt, helpers: [...c.people.values()].map((p) => p.user).slice(0, 5), bonus: c.bonus } : null;
  }
}
