// Verbindet Lagebild, Rettungsaufruf (rescue.js) und Krisen (crisis.js) mit Engine und Spielverbindung.
// server.js ruft nur beat() je Herzschlag, tick() je Sekunde und end() bei Spielwechsel auf.
import { CrisisTracker, FigureWatch } from './crisis.js';
import { RescueCall, reachableHelp, rescueChatLine } from './rescue.js';
import { levelOf } from './situation.js';
import { whenProblem } from './games/pz-effects.js';
import { modSupports } from './games/pz-blocks.js';
import { versionBlocks } from './games/pz-compat.js';
import { hasGameEffect } from './validate.js';
import { coolKey, real, withOverrides } from './engine-shared.js';

const EFFECT_GAP_MS = 2500; // Atempause und Weg ins Spiel zwischen zwei Effekten

export class RescueFlow {
  // link: () => Spielverbindung | null, situation: Situation, world: () => WorldEvents | null, checkRunning: () => bool
  constructor({ engine, cfg, link, situation, world = () => null, checkRunning = () => false, logger = console, now = () => Date.now() }) {
    Object.assign(this, { engine, cfg, link, situation, world, checkRunning, logger, now });
    this.watch = new FigureWatch();
    this.call = new RescueCall({ now });
    this.crisis = new CrisisTracker({ now, firstId: (Number(engine.db.kvGet?.('crisis_seq')) || 0) + 1 });
    this.wasPlaying = false;
    engine.rescue = this.call;
    engine.figureKey = () => this.watch.key;
    engine.rescueInfo = () => this.view();
    const loc = () => cfg.server.locale;

    this.call.on('start', (v) => { engine.fx('rescue_call', v); engine.replyChat(rescueChatLine('start', v, loc())); engine.emitState(); });
    this.call.on('progress', () => engine.emitState());
    this.call.on('expired', (a) => { engine.fx('rescue_failed', { got: a.got, need: a.need }); engine.emitState(); });
    this.call.on('cancelled', (a) => { logger.info?.(`Rettungsaufruf beendet (${a.reason}).`); engine.fx('rescue_cancelled', { reason: a.reason }); engine.emitState(); });
    this.call.on('resolved', (a) => this.already(a.helpers));
    this.call.on('success', (a) => {
      if (this.level() !== 'critical' && this.situation.last.known) { this.crisis.bonus('resolved', a.figure); return this.already(a.helpers); }
      engine.fx('rescue_done', { helpers: a.helpers });
      engine.queueRescue(cfg.pz?.rescue?.actionId, a.helpers, { figure: a.figure, expiresAt: a.expiresAt });
      engine.replyChat(rescueChatLine('success', a, loc()));
    });
    // Zugesagte Rettung kam nicht mehr zum Zug: expired (zu lange gewartet), figure (andere Figur), resolved (schon geschafft)
    engine.on('rescue_dropped', ({ reason, item }) => {
      this.crisis.bonus(reason === 'resolved' ? 'resolved' : 'expired', item.figure);
      if (reason === 'resolved') this.already(item.helpers);
      else engine.fx('rescue_cancelled', { reason });
    });
    engine.on('game_result', (r) => this.onResult(r));
    engine.on('fx', (f) => { if (f.type === 'panic') this.end('panic'); });

    this.crisis.on('start', (c) => { engine.db.kvSet?.('crisis_seq', c.id); engine.emitState(); });
    this.crisis.on('end', (c) => {
      const w = this.world();
      const sec = Math.round((c.endedAt - c.startedAt) / 1000);
      w?.record('crisis', { crisis: c.id, outcome: c.outcome, helpers: c.helpers.length, bonus: c.bonus || '', sec });
      // Erst jetzt ist es eine Rettung: dieselbe Figur hat nachweislich überlebt. Höchstens eine je Person und Krise.
      if (c.outcome === 'survived') for (const p of c.people) w?.record('save', { user: p.user, title: p.title, crisis: c.id, ...(c.bonus === 'arrived' ? { call: 1 } : {}) });
      logger.info?.(`Krise ${c.id}: ${c.outcome === 'survived' ? 'überlebt' : c.outcome === 'died' ? 'Figur gestorben' : 'Ausgang offen'}${c.helpers.length ? `, Hilfe von ${c.helpers.join(', ')}` : ''}.`);
      if (this.call.active && c.outcome === 'survived') this.call.cancel('resolved');
      engine.emitState();
    });
  }

  level() { return this.situation.level; }

  already(helpers) {
    this.engine.fx('rescue_resolved', { helpers: helpers || [] });
    this.engine.replyChat(rescueChatLine('resolved', { helpers: helpers || [] }, this.cfg.server.locale));
    this.engine.emitState();
  }

  // Kanalpunkte-Hilfen, die gerade wirklich laufen würden (an, nicht pausiert, Bedingung erfüllt, Mod kann es)
  offers() {
    const e = this.engine;
    const st = this.link()?.status?.() || {};
    if (e.paused || !st.connected || !st.alive) return [];
    const linked = new Set(Object.values(e.rewardMap || {}));
    const steps = (eff) => (eff.game ? [{ game: eff.game }] : eff.combo || eff.pool || []);
    return (e.actions?.list || []).filter((a) => a.enabled !== false && !a.invalid && !a.hardcore && a.direction === 'help' && a.cost > 0 && hasGameEffect(a)
      && linked.has(a.id) && !e.held?.has(`points:${a.id}`) && !whenProblem(a.effect.when, st, 'de')
      && (a.effect.shield || steps(a.effect).slice(0, 1).every((s) => modSupports(s.game.cmd, { blocks: st.blocks, version: st.mod }) && !versionBlocks(s.game.cmd, st.gameVersion))))
      .map((a) => {
        const cat = withOverrides(a, e.actions.categories?.[a.category]);
        return { id: a.id, key: coolKey(a), readyAt: e.cool.get(coolKey(a)) || 0, cooldownMs: real((cat?.cooldownSec || 0) * 1000), runMs: real(Math.min(a.effect.durationMs ?? 3000, 600000) + EFFECT_GAP_MS) };
      });
  }

  reachable(seconds = this.cfg.pz?.rescue?.seconds || 60) {
    // Was schon wartet oder läuft, braucht seine Zeit, bevor eine neue Hilfe ankommt
    const c = this.engine.current;
    const busy = (c?.endsAt ? Math.max(0, c.endsAt - Date.now()) : 0) + this.engine.queue.length * real(EFFECT_GAP_MS + 3000);
    return reachableHelp(this.offers(), { now: Date.now(), windowMs: real(seconds * 1000) - busy });
  }

  onResult(r) {
    if (!r || r.sim || r.test) return;
    const figure = this.watch.key;
    if (r.rescue) { if (!r.stepIndex) this.crisis.bonus(r.ok ? 'arrived' : 'failed', r.rescue.figure); this.engine.emitState(); return; }
    if (!r.ok || r.system || r.stepIndex || (r.part && r.part !== 'main') || r.action?.direction !== 'help' || !r.user || r.user === 'Stream-Check') return;
    const id = this.crisis.contribute({ user: r.user, title: r.action.title, figure });
    if (id && r.redId) this.engine.db.event(r.redId, 'crisis', `#${id}`);
    this.call.contribute(r.user, { figure });
  }

  // Jeder Herzschlag, nachdem das Lagebild ihn bewertet hat
  beat() {
    const link = this.link();
    if (!link || link.sim) return;
    const st = link.status();
    const key = this.watch.update(st);
    if (this.call.active && st.connected && (!st.alive || !st.inGame)) this.call.cancel('death');
    else if (this.call.active && this.call.active.figure !== key) this.call.cancel('figure');
    if (this.checkRunning()) return;
    const last = this.situation.last;
    const c = this.cfg.pz?.situation;
    const raw = last.known ? levelOf(last.score, c) === 'critical' : null;
    const partial = last.partial && !raw;
    this.crisis.beat({ connected: st.connected, inGame: st.inGame, alive: st.alive, paused: st.paused, critical: partial ? null : raw, figure: key });
    if (this.level() === 'critical' && !st.paused && st.alive) {
      const c2 = this.cfg.pz?.rescue;
      if (c2?.enabled && !this.call.active) this.call.maybeStart(c2, { figure: key, reachable: this.reachable(c2.seconds) });
    } else {
      this.call.waiting = null;
      if (this.call.active && last.known && ['calm', 'tense'].includes(this.level())) this.call.cancel('resolved');
    }
    this.wasPlaying = true;
  }

  // Jede Sekunde: Ablauf des Countdowns und Verbindungsverlust (dann kommt kein Herzschlag mehr)
  tick() {
    this.call.tick();
    const st = this.link()?.status?.();
    if (this.wasPlaying && !st?.connected) this.end('link');
  }

  // Not-Aus, Spielwechsel, Verbindung weg: Aufruf und Krise enden, ohne etwas zu behaupten
  end(reason = 'game') {
    this.wasPlaying = false;
    this.call.waiting = null;
    this.call.cancel(reason);
    this.crisis.close('open', reason);
  }

  view() {
    const v = this.crisis.last;
    return { waiting: this.call.waiting, crisis: this.crisis.view(), last: v ? { id: v.id, outcome: v.outcome, helpers: v.helpers.slice(0, 5), bonus: v.bonus, at: v.endedAt } : null };
  }
}
