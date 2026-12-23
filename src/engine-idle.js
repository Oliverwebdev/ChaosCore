// Teil der Engine (src/engine.js): "Auto-Lebendig" - löst nach einer Ruhezeit selbst einen Effekt aus der Auswahl des
// Streamers aus, immer als "ChaosCore", nie als Zuschauer und nie aus dem vollen Pool.
//   idleGate()       Darf die Automatik gerade? Eine Prüfung je Spiel, liefert sonst den Grund fürs Warten
//   checkAutoIdle()  Takt (alle 5 s): auslösen, zurückziehen, Grund melden, aktive Spielzeit zählen
//   yieldIdle()      Ein Mensch löst etwas aus: wartende Automatik macht sofort Platz
import * as logger from './log.js';
import { coolKey, real, withOverrides } from './engine-shared.js';
import { hasGameEffect } from './validate.js';

const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const ACTIVE_SAVE_MS = 60_000;

export class EngineIdle {
  // Aus der Auswahl das, was heute wirklich laufen kann (an, mit Spiel-Wirkung, nicht pausiert)
  idlePool() {
    const ids = this.cfg.autoIdle?.whitelist || [];
    const list = (kind, xs) => (xs || []).filter((a) => ids.includes(a.id) && a.enabled && !a.invalid && hasGameEffect(a) && !this.held?.has(`${kind}:${a.id}`));
    return [...list('points', this.actions?.list), ...list('bits', this.bitsActions?.list)];
  }

  // Läuft das Spiel gerade so, dass man es Spielzeit nennen darf?
  gameActive() {
    if (this.gameLink) { const s = this.gameLink.status(); return !this.gameLink.sim && !!(s.connected && s.inGame && s.alive && !s.paused); }
    return !!this.gsi.get().connected;
  }

  // null = darf, sonst der Grund (Texte: dash.idleWhy.*)
  idleGate() {
    const c = this.cfg.autoIdle;
    if (!c?.enabled) return 'off';
    if (!c.whitelist?.length) return 'setup';
    const pool = this.idlePool();
    if (!pool.length) return 'none';
    if (this.paused) return 'paused';
    if (this.gameLink) {
      const s = this.gameLink.status();
      if (!s.connected) return 'game';
      if (this.gameLink.sim) return 'sim';
      if (!s.inGame) return 'menu';
      if (!s.alive) return 'dead';
      if (s.paused) return 'gamePaused';
    } else {
      const g = this.gsi.get();
      if (!g.connected) return 'game';
      if (this.blockedMode()) return 'mode';
      if (!g.live) return 'round';
    }
    if (this.checkRunning?.()) return 'check';
    if (this.rescue?.active || this.queue.some((i) => i.rescue) || this.current?.item?.rescue) return 'rescue';
    if (this.gameLink && this.situation?.last?.known && this.situation.level === 'critical') return 'crisis';
    if (this.current?.item?.auto) return 'running';
    if (this.current || this.queue.some((i) => !i.auto)) return 'busy';
    const now = Date.now();
    if (!pool.some((a) => now >= (this.cool.get(coolKey(a)) || 0) && this.evaluate(a) === 'ok')) return 'cooldown';
    return null;
  }

  // Fürs Dashboard: warum wartet die Automatik, und wann wäre sie dran?
  idleState() {
    const c = this.cfg.autoIdle || {};
    const why = this.idleGate();
    return { why: why || 'quiet', dueAt: why ? null : this.lastActivityAt + real((c.idleSec ?? 300) * 1000) };
  }

  yieldIdle() {
    const n = this.queue.length;
    for (let i = n - 1; i >= 0; i--) if (this.queue[i].auto) this.queue.splice(i, 1);
    if (this.queue.length === n) return;
    logger.info('Auto-Lebendig macht Platz: ein Zuschauer ist wieder da.');
    this.emitState();
  }

  checkAutoIdle() {
    this.countActive();
    const why = this.idleGate();
    if (why !== this.idleWhy) { this.idleWhy = why; this.emitState(); }
    if (why) { if (why !== 'running' && this.queue.some((i) => i.auto)) this.yieldIdle(); return; }
    if (this.queue.length || Date.now() - this.lastActivityAt < real(this.cfg.autoIdle.idleSec * 1000)) return;
    const now = Date.now();
    const action = pick(this.idlePool().filter((a) => now >= (this.cool.get(coolKey(a)) || 0) && this.evaluate(a) === 'ok'));
    const cat = withOverrides(action, this.actions.categories[action.category] || this.bitsActions?.categories?.[action.category]);
    if (!cat) return;
    this.lastActivityAt = now; // Ruhe-Timer läuft ab jetzt neu
    this.queue.push({ user: 'ChaosCore', action, cat, queuedAt: now, test: null, system: true, auto: true });
    logger.info(`ChaosCore löst wegen Inaktivität selbst "${action.title}" aus (Queue: ${this.queue.length}).`);
    this.emitState();
    this.kick();
  }

  // Aktive Spielzeit dieser Sitzung (für den Rückblick: Einsätze pro Stunde brauchen echte Spielzeit)
  countActive(now = Date.now()) {
    const last = this._activeAt;
    this._activeAt = this.gameActive() ? now : null;
    if (last && this._activeAt) this._activeMs = (this._activeMs || 0) + Math.min(now - last, 30_000);
    if (!(this._activeMs >= ACTIVE_SAVE_MS || (this._activeMs > 0 && !this._activeAt))) return;
    const key = `active_${this.db.session()}`;
    this.db.kvSet?.(key, (this.db.kvGet?.(key, 0) || 0) + this._activeMs);
    this._activeMs = 0;
  }
}
