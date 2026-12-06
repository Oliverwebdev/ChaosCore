// Teil der Engine (src/engine.js): Community-Ziel, Bestenliste, Meilensteine und Stream-Ereignisse (Raid, Follow, Abo, Hype Train).
// Die Methoden werden in Engine.prototype eingemischt und laufen mit derselben Instanz (this).
import { pick } from './util.js';
import * as logger from './log.js';
import { hasGameEffect } from './validate.js';
import { real, withOverrides } from './engine-shared.js';

export class EngineGoals {
  // Neuer Platz 1? Nur wenn es vorher schon einen Spitzenreiter gab und jemand anderes ihn überholt hat.
  announceLeader(before) {
    const now = { today: this.hallToday[0], all: this.hall[0] };
    const changed = (k) => before[k] && now[k] && now[k].name !== before[k];
    const scope = changed('today') ? 'today' : changed('all') ? 'all' : null;
    if (!scope) return;
    logger.info(`Neuer Platz 1 (${scope === 'today' ? 'heute' : 'gesamt'}): ${now[scope].name} überholt ${before[scope]}.`);
    this.fx('newleader', { scope, user: now[scope].name, prev: before[scope], count: now[scope].total });
  }

  // die Schwellen des Community-Ziels, mit Rückfalllösung, falls die
  // Konfiguration (z. B. durch ein altes Preset) einmal leer sein sollte - EXAKT das bisherige
  // Alleinverhalten ("Chaos Overload" bei 100, zufälliger Effekt).
  goalThresholds() {
    const t = this.cfg.communityGoal?.thresholds;
    return t?.length ? t : [{ id: 'overload', name: 'Chaos Overload', value: 100, actionId: null }];
  }

  currentGoalThreshold() {
    const thresholds = this.goalThresholds();
    return thresholds[this.goalIdx % thresholds.length];
  }

  // Fortschritt als Prozent der aktuell dran befindlichen Schwelle (nicht des rohen chaos-Werts) -
  // bei der mitgelieferten Standard-Schwelle (value: 100) ist das exakt derselbe Wert wie bisher.
  goalPercent() {
    const target = this.currentGoalThreshold().value || 100;
    return Math.round(Math.min(100, (this.chaos / target) * 100));
  }

  // isBits: kommt der Beitrag aus einem Bits-Cheer (item.bits) oder aus einer Kanalpunkte-
  // Einlösung/einem Trockentest? Die "basis"-Einstellung des Community-Ziels entscheidet, ob er
  // überhaupt zählt - 'both' (Standard, bisheriges Verhalten) zählt immer beides zusammen.
  addChaos(n, isBits = false) {
    const basis = this.cfg.communityGoal?.basis || 'both';
    if (basis === 'points' && isBits) return;
    if (basis === 'bits' && !isBits) return;
    this.chaos += n;
    const thresholds = this.goalThresholds();
    const idx = this.goalIdx % thresholds.length;
    const th = thresholds[idx];
    if (this.chaos >= th.value) {
      this.chaos = 0;
      this.fx('overload', { name: th.name });
      logger.info(`Community-Ziel "${th.name}" erreicht.`);
      this.triggerGoalEffect(th.actionId);
      this.goalIdx = (idx + 1) % thresholds.length;
    }
  }

  // Das Overlay sagt beim Erreichen der Schwelle "ChaosCore übernimmt kurz die Kontrolle" — das soll
  // auch wirklich etwas im Spiel auslösen, nicht nur eine Bildschirmmeldung sein. actionId: eine
  // vom Streamer fest gewählte Aktion (Kanalpunkte- oder Bits-Pool) - ohne das (null, der Standard)
  // ein zufälliger, aktuell aktivierter Effekt wie bisher.
  triggerGoalEffect(actionId) {
    if (this.queue.length >= this.cfg.engine.maxQueue) return; // Warteschlange voll: nur die Bildschirmmeldung
    // Nur Effekte mit echter Spiel-Wirkung (Tasten/Steps/dynamisch) — reine Overlay-Meldungen ohne
    // Spiel-Effekt würden das Versprechen "ChaosCore übernimmt die Kontrolle" nicht einlösen.
    const pool = [...this.actions.list, ...(this.bitsActions?.list || [])]
      .filter((a) => a.enabled && hasGameEffect(a));
    if (!pool.length) return; // nichts aktiviert, womit ChaosCore etwas anstellen könnte
    const chosen = actionId && pool.find((a) => a.id === actionId);
    const action = chosen || pick(pool); // feste Aktion unbekannt/deaktiviert geworden -> wie bisher zufällig
    const cat = withOverrides(action, this.actions.categories[action.category] || this.bitsActions?.categories?.[action.category]);
    if (!cat) return;
    this.queue.push({ user: 'ChaosCore', action, cat, queuedAt: Date.now(), test: null, system: true });
    this.emitState();
    this.kick();
  }

  // Raid/Follow/Sub/Hype Train (stream-events.js). ev: { kind, user, userId, amount, gift? }
  // Gibt zurück, was passiert ist ('queued' | Grund), damit Tests und Log es nachvollziehen können.
  onStreamEvent(ev) {
    const conf = this.cfg.events?.[ev.kind];
    if (!conf?.enabled) return 'off';
    // Hype Train: Start und jedes neue Level lösen aus, Zwischenstände im selben Level nicht.
    let levelUp = false;
    if (ev.kind === 'hype') {
      if (ev.phase === 'end') { this.hypeLevel = 0; return 'end'; }
      if (ev.phase === 'progress') {
        if ((ev.amount || 1) <= (this.hypeLevel || 0)) return 'same_level';
        levelUp = (this.hypeLevel || 0) > 0;
      }
      this.hypeLevel = Math.max(this.hypeLevel || 0, ev.amount || 1);
    }
    if ((ev.amount || 1) < conf.min) return 'below_min';
    // Follow: jeder nur einmal pro Programmstart (Folgen-Entfolgen-Folgen soll nichts auslösen)
    this.followSeen ||= new Set();
    if (ev.kind === 'follow' && ev.userId) {
      if (this.followSeen.has(ev.userId)) return 'repeat';
      this.followSeen.add(ev.userId);
      if (this.followSeen.size > 5000) this.followSeen.delete(this.followSeen.values().next().value);
    }
    if (ev.userId && this.isBlocked(ev.userId)) return 'blocked';
    this.eventCool ||= {};
    const now = Date.now();
    if (!levelUp && now - (this.eventCool[ev.kind] || 0) < real(conf.cooldownSec * 1000)) return 'cooldown';
    if (this.blockedMode()) return 'mode';
    if (this.queue.length >= this.cfg.engine.maxQueue) return 'full';
    const pool = [...this.actions.list, ...(this.bitsActions?.list || [])].filter((a) => a.enabled && hasGameEffect(a));
    const action = (conf.actionId && pool.find((a) => a.id === conf.actionId)) || (pool.length ? pick(pool) : null);
    if (!action) return 'no_action';
    const cat = withOverrides(action, this.actions.categories[action.category] || this.bitsActions?.categories?.[action.category]);
    if (!cat) return 'no_action';
    this.eventCool[ev.kind] = now;
    const who = ev.user || (ev.kind === 'hype' ? 'Hype Train' : 'Community');
    this.queue.push({ user: who, action, cat, queuedAt: now, test: null, system: true, event: ev.kind });
    this.fx('event', { kind: ev.kind, user: who, amount: ev.amount || 1, gift: !!ev.gift, levelUp, title: action.title });
    logger.info(`${who}: ${ev.kind} löst "${action.title}" aus.`);
    if (ev.kind === 'raid') this.emit('moment', { type: 'raid', user: who, effect: action.title, viewers: ev.amount });
    this.emitState();
    this.kick();
    return 'queued';
  }

  // ---------- Erfolge eigener Effekte ----------
  // Kleine Freude für den Streamer: ein selbst gebauter oder bearbeiteter Effekt wurde zum ersten,
  // 10., 50., ... Mal eingelöst. Das Dashboard zeigt das einmal als Hinweis.
  checkMilestone(action) {
    if (!action || !(action.custom || action.customEffect)) return;
    const n = this.db.doneCount(action.id);
    if (![1, 10, 50, 100, 500, 1000].includes(n)) return;
    this.milestones = [{ id: action.id, title: action.title, n, at: Date.now() }, ...(this.milestones || [])].slice(0, 5);
    logger.info(`Erfolg: "${action.title}" wurde ${n === 1 ? 'zum ersten Mal' : `${n}-mal`} eingelöst.`);
    this.emitState();
  }

  // ---------- Zuschauer ----------
  isBlocked(userId) { return !!userId && (this.cfg.viewers?.blocked || []).some((v) => v.id === String(userId)); }
}
