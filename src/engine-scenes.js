// Teil der Engine (src/engine.js): Szenen - aus einem Effekt wird ein Moment mit Ablauf:
//   Vorwarnung (Countdown) -> Hauptteil -> Nachwirkung -> garantiertes Aufräumen.
// Die Methoden werden in Engine.prototype eingemischt und laufen mit derselben Instanz (this).
// Form und Grenzen prüft validate.js (sceneProblem / sceneRefProblem); Teile sind immer andere, geprüfte
// Aktionen derselben Liste - eine Szene bringt keinen eigenen Code mit.
import { clean, sleep } from './util.js';
import * as logger from './log.js';
import { modSupports } from './games/pz-blocks.js';
import { SCENE_BLOCKED_DYNAMIC } from './validate.js';
import { chatLocale, isDry, real } from './engine-shared.js';

export class EngineScenes {
  // Teil einer Szene (Nachwirkung/Aufräumen) aus derselben Liste wie die Szene selbst - oder null.
  scenePart(action, id) {
    if (!id) return null;
    const list = this.actions?.byId.has(action.id) ? this.actions : this.bitsActions;
    const t = list?.byId.get(id);
    if (!t || t.scene || t.invalid || SCENE_BLOCKED_DYNAMIC.includes(t.effect?.dynamic)) {
      logger.warn(`Szene "${action.title}": Teil "${id}" gibt es nicht (mehr) oder taugt nicht als Szenen-Teil - wird übersprungen.`);
      return null;
    }
    return t;
  }

  // Ausgefallener Szenen-Teil steht mit seinem Titel im Teilerfolg (statt des einzelnen Bausteins)
  sceneMissed(item, part) {
    item.arrived = item.arrived?.length ? item.arrived : [item.action.title];
    (item.missed ||= []).push(part.title);
  }

  // Wartet ms (Spielzeit), bis der Streamer überspringt/abbricht. true = regulär abgelaufen.
  async sceneWait(ms) {
    const cur = this.current;
    let stopped = false;
    cur.handle = { stop: () => { stopped = true; }, hardStop: () => { stopped = true; } };
    cur.endsAt = Date.now() + real(ms);
    this.emitState();
    const until = Date.now() + real(ms);
    while (Date.now() < until && !stopped && !cur.aborted) await sleep(Math.min(100, Math.max(10, until - Date.now())));
    cur.handle = null;
    return !stopped && !cur.aborted;
  }

  async runScene(item, action) {
    const sc = action.scene || {};
    const cur = this.current;
    const loc = chatLocale(this.cfg);
    const dry = isDry(item);
    const event = (step, detail) => this.db.event(item.dbId, step, detail);

    // 1. Vorwarnung: Overlay, Chat und (bei Mod-Spielen) eine Nachricht im Spiel. Abbrechen = Punkte zurück.
    if (sc.warnSec > 0) {
      const secs = dry ? Math.min(sc.warnSec, 1) : sc.warnSec;
      const text = clean(sc.warnText, 80) || (loc === 'en' ? `${action.title} in ${sc.warnSec} s` : `${action.title} in ${sc.warnSec} Sek.`);
      this.fx('scene_warn', { user: item.user, title: action.title, text, seconds: secs, dir: action.direction || null });
      event('scene_warn', `${secs} s · ${text}`);
      if (!item.test && !item.sim) this.sendChat(`⚠️ ${text} (${item.user})`);
      const st = this.gameLink?.status?.() || {};
      if (this.gameLink && !dry && st.connected && modSupports('message', { blocks: st.blocks, version: st.mod })) {
        // Nicht abwarten: die Vorwarnung soll pünktlich laufen, auch wenn die Mod langsam quittiert.
        this.gameLink.run('message', { text, good: action.direction === 'help' }, item.user, { timeoutMs: 5000 }).catch(() => {});
      }
      if (!(await this.sceneWait(secs * 1000))) {
        event('scene_aborted', cur.stopReason || null);
        return { ok: false, reason: loc === 'en' ? 'Scene cancelled during the warning' : 'Szene in der Vorwarnung abgebrochen' };
      }
    }

    // 2. Hauptteil, 3. Nachwirkung, 4. Aufräumen (immer, außer nach dem Not-Aus)
    let res = { ok: false, reason: 'Effekt fehlgeschlagen' };
    try {
      res = await this.runBody(item, action);
      const after = res.ok && !cur.aborted ? this.scenePart(action, sc.after) : null;
      if (after) {
        if (!sc.afterDelaySec || await this.sceneWait(sc.afterDelaySec * 1000)) {
          event('scene_after', after.title);
          this.fx('scene_after', { user: item.user, title: action.title, part: after.title });
          const r = await this.runBody(item, after, 'after').catch((e) => ({ ok: false, reason: e.message }));
          // Die Nachwirkung ist Zugabe: scheitert sie, bleibt der Hauptteil gelaufen (keine Erstattung).
          if (!r.ok) { event('scene_after_failed', r.reason || null); this.sceneMissed(item, after); logger.warn(`Szene "${action.title}": Nachwirkung "${after.title}" lief nicht (${r.reason || '?'}).`); }
        }
      }
    } finally {
      // Nach dem Not-Aus laufen keine weiteren Schritte; laufende Wellen beendet der Not-Aus selbst (panic -> 'stop')
      const cleanup = cur.panicked ? null : this.scenePart(action, sc.cleanup);
      if (cleanup) {
        // Ein Abbruch (Überspringen, Tod, Rundenende) beendet den Hauptteil - das Aufräumen soll trotzdem laufen.
        const { aborted, stopReason } = cur;
        cur.aborted = false;
        event('scene_cleanup', cleanup.title);
        const r = await this.runBody(item, cleanup, 'cleanup').catch((e) => ({ ok: false, reason: e.message }));
        if (!r.ok) { event('scene_cleanup_failed', r.reason || null); this.sceneMissed(item, cleanup); logger.warn(`Szene "${action.title}": Aufräumen "${cleanup.title}" lief nicht (${r.reason || '?'}).`); }
        cur.aborted = cur.aborted || aborted;
        cur.stopReason = cur.stopReason || stopReason;
      }
    }
    return res;
  }
}
