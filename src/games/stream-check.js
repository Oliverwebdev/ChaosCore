// Stream-Check: vor dem Stream alle eingeschalteten Effekte nacheinander im Spiel auslösen und zeigen,
// ob jeder wirklich wirkt. Läuft als Simulation (keine Statistik, kein Twitch), wartet aber auf die
// Quittung der Mod. Ergebnis je Effekt:
//   ok      lief im Spiel (mit dem, was die Mod gemeldet hat)
//   guard   eine Schutzregel hat ihn bewusst verhindert (Gnadenregel, Obergrenze, Cooldown, Bedingung) - kein Fehler
//   fail    Problem: Gegenstand fehlt, Mod zu alt, keine Antwort, Fehler im Spiel
// Hardcore-Effekte werden nie mitgeprüft.
import { EventEmitter } from 'node:events';

const USER = 'Stream-Check';
const GUARD_ERRS = new Set(['mercy', 'budget', 'busy']);
const GUARD_TEXT = /Gnadenregel|Obergrenze|Cooldown|Bedingung|abgewehrt|nicht möglich|pausiert/i;

export class StreamCheck extends EventEmitter {
  constructor({ engine, logger = console, stepTimeoutMs = 75000 }) {
    super();
    Object.assign(this, { engine, logger, stepTimeoutMs });
    this.state = { running: false, items: [], startedAt: null, finishedAt: null };
  }

  // Liste der zu prüfenden Effekte: eingeschaltete Kanalpunkte zuerst Hilfe, dann Chaos; danach Bits
  plan(kinds = ['points', 'bits']) {
    const e = this.engine;
    const pick = (list, kind) => (list || []).filter((a) => a.enabled && !a.hardcore && !a.invalid && a.effect && (a.effect.game || a.effect.combo || a.effect.pool || a.effect.shield))
      .sort((a, b) => (a.direction === 'help' ? 0 : 1) - (b.direction === 'help' ? 0 : 1) || a.cost - b.cost)
      .map((a) => ({ id: a.id, kind, title: a.title, direction: a.direction || null, cost: a.cost, status: 'wait', detail: '' }));
    return [...(kinds.includes('points') ? pick(e.actions?.list, 'points') : []), ...(kinds.includes('bits') ? pick(e.bitsActions?.list, 'bits') : [])];
  }

  status() { return { ...this.state, items: this.state.items.map((i) => ({ ...i })) }; }

  cancel() { if (this.state.running) this.cancelled = true; return this.status(); }

  start({ kinds } = {}) {
    if (this.state.running) throw new Error('Der Stream-Check läuft schon.');
    if (!this.engine.gameLink) throw new Error('Die Spiel-Mod ist nicht verbunden – Project Zomboid starten und einen Spielstand laden.');
    const items = this.plan(kinds);
    if (!items.length) throw new Error('Kein eingeschalteter Effekt zum Prüfen.');
    this.cancelled = false;
    this.state = { running: true, items, startedAt: Date.now(), finishedAt: null };
    this.run().catch((e) => this.logger.error?.(`Stream-Check abgebrochen: ${e.message}`));
    return this.status();
  }

  async run() {
    this.logger.info?.(`Stream-Check: ${this.state.items.length} Effekte werden nacheinander im Spiel ausgelöst.`);
    for (const it of this.state.items) {
      if (this.cancelled) { it.status = 'skip'; it.detail = 'abgebrochen'; continue; }
      it.status = 'run'; this.emit('change');
      const res = await this.one(it);
      Object.assign(it, res);
      this.emit('change');
    }
    // Zeitlich begrenzte Effekte (Nebel, Hitze, Wellen) zurücksetzen
    try { await this.engine.gameLink?.run('stop', {}, '', { timeoutMs: 5000 }); } catch { /* egal */ }
    this.state.running = false;
    this.state.finishedAt = Date.now();
    const n = (s) => this.state.items.filter((i) => i.status === s).length;
    this.logger.info?.(`Stream-Check fertig: ${n('ok')} wirken, ${n('guard')} von Schutzregeln verhindert, ${n('fail')} Probleme.`);
    this.emit('change');
  }

  one(it) {
    const e = this.engine;
    return new Promise((resolve) => {
      let done = false;
      const finish = (r) => {
        if (done) return; done = true;
        clearTimeout(timer); e.off('game_result', onGame); e.off('fx', onFx); e.off('effect_done', onDone);
        resolve(r);
      };
      const mine = (user, title) => user === USER && title === it.title;
      const onGame = (r) => {
        if (!r.sim || !mine(r.user, r.action?.title)) return;
        if (r.ok) finish({ status: 'ok', detail: JSON.stringify(r.info || {}).slice(0, 200) });
        else finish({ status: GUARD_ERRS.has(r.err) ? 'guard' : 'fail', detail: r.err || 'Fehler' });
      };
      const onFx = (f) => {
        if (f.type !== 'rejected' || !mine(f.user, f.title)) return;
        finish({ status: GUARD_TEXT.test(f.reason || '') ? 'guard' : 'fail', detail: f.reason || '' });
      };
      const onDone = (d) => { if (mine(d.user, d.title)) finish({ status: 'ok', detail: 'ausgeführt' }); };
      const timer = setTimeout(() => finish({ status: 'fail', detail: 'keine Rückmeldung' }), this.stepTimeoutMs);
      timer.unref?.();
      e.on('game_result', onGame); e.on('fx', onFx); e.on('effect_done', onDone);
      e.simulate({ kind: it.kind, actionId: it.id, user: USER, ignoreCooldown: true, check: true })
        .then((r) => { if (!r.queued) finish({ status: GUARD_TEXT.test(r.reason || '') ? 'guard' : 'fail', detail: r.reason || '' }); })
        .catch((err) => finish({ status: 'fail', detail: err.message }));
    });
  }
}
