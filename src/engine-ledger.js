// Teil der Engine (src/engine.js): Verbleib jeder Einlösung. Zwei Fragen werden getrennt beantwortet:
//   1. Was ist im Spiel passiert?   game_state: sent (Befehl ist raus) | ok | partial | failed | unknown
//   2. Was weiß Twitch davon?       twitch_want (FULFILLED/CANCELED) + twitch_state: ok | retry | failed
// Eine fehlende Twitch-Bestätigung wird nur als Statusmeldung nachgeholt, nie durch erneutes Ausführen.
// Ist der Ausgang im Spiel unbekannt (Quittung fehlt, Absturz mitten im Befehl), wird nicht geraten: review = 'unclear'
// ist ein sichtbarer Klärungsfall im Dashboard. Trifft die Quittung doch noch ein, löst sie den Fall auf; hat der
// Streamer schon anders entschieden, bleibt der Widerspruch sichtbar (review = 'contradiction').
// Die Methoden werden in Engine.prototype eingemischt und laufen mit derselben Instanz (this).
import * as logger from './log.js';
import { real, withOverrides } from './engine-shared.js';

const RETRY_SEC = [5, 15, 60, 300, 900]; // Abstand der Statusversuche, danach alle 15 Minuten
const RETRY_MAX = 30;
// Twitch sagt endgültig nein: Einlösung unbekannt oder schon abgeschlossen (400/404), fremde Belohnung (403)
const isFinal = (e) => [400, 403, 404].includes(Number(e?.status));

export class EngineLedger {
  // Direkt bevor ein Befehl an Spiel oder Tastatur geht. Ab hier ist nach einem Absturz unklar, ob er gewirkt hat.
  gameSent(item) {
    this.track(item, 'sent');
    if (item.gameSent) return;
    item.gameSent = true;
    if (item.dbId) this.db.game?.(item.dbId, 'sent');
  }

  // ---------- Twitch-Status ----------
  async setStatus(item, status) {
    if (!item.redemptionId) return;
    this.db.twitch?.(item.dbId, status, 'retry', 0); // erst die Absicht merken: nach einem Absturz wird genau das nachgeholt
    await this.pushStatus({ id: item.dbId, redemptionId: item.redemptionId, rewardId: item.rewardId, twitchWant: status, tries: 0, user: item.user });
  }

  async pushStatus(row) {
    this.statusBusy ||= new Set();
    if (this.statusBusy.has(row.id)) return false; // läuft schon (Taktgeber und Neustart-Abgleich gleichzeitig)
    const now = row.id ? this.db.ledger?.(row.id) : null;
    if (now?.twitch === 'ok') return true; // inzwischen gemeldet
    this.statusBusy.add(row.id);
    try {
      await this.twitch.setRedemption(row.redemptionId, row.rewardId, row.twitchWant);
      if (this.closed) return true;
      this.db.twitch?.(row.id, row.twitchWant, 'ok', row.tries);
      this.db.event(row.id, 'twitch', row.twitchWant);
      return true;
    } catch (e) {
      if (this.closed) return false;
      const tries = row.tries + 1;
      // „Nein“ kann heißen: schon abgeschlossen. Kam die Antwort auf einen früheren Versuch nicht an, steht dort bereits das Richtige.
      if (isFinal(e)) {
        const is = await Promise.resolve(this.twitch.redemptionStatus?.(row.redemptionId, row.rewardId)).catch(() => null);
        if (this.closed) return false;
        if (is === row.twitchWant) { this.db.twitch?.(row.id, row.twitchWant, 'ok', tries); this.db.event(row.id, 'twitch', `${row.twitchWant} (war schon gemeldet)`); return true; }
      }
      const final = isFinal(e) || tries >= RETRY_MAX;
      this.db.twitch?.(row.id, row.twitchWant, final ? 'failed' : 'retry', tries);
      this.db.event(row.id, 'twitch_failed', `${row.twitchWant}: ${e.message}`);
      (this.statusNext ||= new Map()).set(row.id, Date.now() + real(RETRY_SEC[Math.min(tries, RETRY_SEC.length) - 1] * 1000));
      logger.error(`Twitch-Status ${row.twitchWant} für ${row.user} fehlgeschlagen: ${e.message}${final ? ' (kein weiterer Versuch)' : ' - nur die Statusmeldung wird später wiederholt'}`);
      return false;
    } finally { this.statusBusy.delete(row.id); }
  }

  // Offene Statusmeldungen nachholen (Taktgeber in engine.js). Führt nie einen Effekt aus.
  async retryStatus() {
    if (this.closed || this.statusRun) return;
    this.statusRun = true;
    try {
      for (const row of this.db.twitchRetry?.() || []) {
        if (this.closed) return;
        if ((this.statusNext?.get(row.id) || 0) > Date.now()) continue;
        await this.pushStatus(row);
      }
    } finally { this.statusRun = false; }
  }

  // ---------- Unbekannter Ausgang ----------
  // Weder erledigt noch erstattet: Punkte bleiben bei Twitch offen, Bits bleiben als Guthaben (ohne automatisches Weiterlaufen).
  async holdUnclear(item, reason) {
    logger.warn(`${item.user}: Ausgang von "${item.action.title}" ist unklar (${reason}). Bitte im Dashboard klären.`);
    if (item.dbId) {
      this.db.set(item.dbId, 'failed', { reason, finished: Date.now() });
      this.db.game?.(item.dbId, 'unknown', reason);
      this.db.review?.(item.dbId, 'unclear');
    }
    if (item.creditId) this.keepCredit(item, reason, true, true);
    if (!item.test && !item.system) this.fx('rejected', { user: item.user, title: item.action.title, reason, bits: !!(item.bits || item.bitsMenu) });
    this.refreshReviews();
  }

  refreshReviews() {
    if (this.closed) return;
    this.reviews = (this.db.reviews?.() || []).map((r) => {
      const credit = this.db.creditByRed(r.id);
      return { id: r.id, ts: r.ts, user: r.user, title: this.allActionsById().get(r.actionId)?.title || r.actionId, cost: r.cost, bits: !r.rewardId, review: r.review, reason: r.reason, status: r.status, note: r.note, credit: !!credit };
    });
    this.emitState();
  }

  // Entscheidung des Streamers. done = es lief, refund = es lief nicht (Punkte zurück, Bits bleiben Guthaben). Gibt einen Fehlertext zurück oder null.
  async resolveReview(id, decision) {
    const r = this.db.ledger(id);
    if (!r || !['unclear', 'contradiction'].includes(r.review)) return 'Diesen Klärungsfall gibt es nicht (mehr).';
    if (r.review === 'contradiction') { this.db.review(r.id, 'settled'); this.db.event(r.id, 'review', 'gesehen'); this.refreshReviews(); return null; }
    if (!['done', 'refund'].includes(decision)) return 'Bitte „lief“ oder „lief nicht“ wählen.';
    this.db.review(r.id, 'settled');
    this.db.event(r.id, 'review', decision);
    await this.settleRow(r, decision === 'done');
    this.refreshReviews();
    return null;
  }

  // Eine gelaufene Leistung vom Guthaben abziehen. Mehrteilige Käufe behalten nur den Rest, nie dieselbe Leistung doppelt.
  spendCredit(c) {
    const minute = c.unit === 'minute';
    const left = c.kind === 'menu' ? c.remainingMs - (minute ? 60000 : 1) : 0;
    if (left >= (minute ? 2000 : 1)) this.db.creditRemaining(c.id, left); else this.db.creditDelete(c.id);
  }

  // Eine Zeile endgültig abschließen: genau eine Abrechnung. Guthaben und volle Erfüllung schließen sich aus.
  async settleRow(r, ran, { score = true } = {}) {
    const credit = this.db.creditByRed(r.id);
    if (ran) {
      if (credit) { this.spendCredit(credit); this.refreshCredits(); }
      this.db.set(r.id, 'done', { reason: 'Geklärt: lief im Spiel', finished: Date.now() });
      if (r.game !== 'partial') this.db.game(r.id, 'ok');
      if (score) this.scoreRow(r);
      if (r.rewardId) await this.setStatus({ dbId: r.id, redemptionId: r.redemptionId, rewardId: r.rewardId, user: r.user }, 'FULFILLED');
    } else {
      this.db.set(r.id, 'refunded', { reason: 'Geklärt: lief nicht', finished: Date.now() });
      this.db.game(r.id, 'failed');
      if (r.rewardId && this.cfg.engine.autoRefund) await this.setStatus({ dbId: r.id, redemptionId: r.redemptionId, rewardId: r.rewardId, user: r.user }, 'CANCELED');
    }
  }

  // Wertung nachtragen, wenn eine Einlösung erst später als gelaufen feststeht (finish() lief dafür nie)
  scoreRow(r) {
    const a = this.allActionsById().get(r.actionId);
    const cat = a && withOverrides(a, this.actions?.categories?.[a.category] || this.bitsActions?.categories?.[a.category]);
    if (!r.userId || r.userId === 'anon') return;
    this.db.addViewer(r.userId, r.user, cat?.chaos || 0);
    this.db.addSeasonViewer(r.userId, r.user, cat?.chaos || 0);
    this.refreshViewerCaches();
  }

  // Quittung kam nach der Zeitüberschreitung: mit der ursprünglichen Einlösung verbinden. Startet nie etwas neu.
  async lateReceipt(l) {
    const r = l.meta?.redId ? this.db.ledger(l.meta.redId) : null;
    if (!r) return null;
    this.db.event(r.id, 'game_late', `${l.cmd}: ${l.ok ? 'ok' : l.err || 'abgelehnt'}`);
    // Nur der Hauptteil entscheidet über die Einlösung - Nachwirkung, Aufräumen und weitere Kombi-Schritte nicht
    if ((l.meta.part && l.meta.part !== 'main') || l.meta.step > 0) return null;
    if (r.review === 'unclear') {
      this.db.review(r.id, 'settled');
      await this.settleRow(r, !!l.ok);
      logger.info(`Klärungsfall gelöst: "${l.meta.title}" von ${r.user} ${l.ok ? 'lief doch im Spiel' : 'lief nicht'} (späte Quittung).`);
      this.refreshReviews();
      return l.ok ? 'done' : 'refunded';
    }
    if (!l.ok || r.status === 'done') return null;
    // Schon anders abgeschlossen (z. B. erstattet), lief aber: Widerspruch zeigen, Guthaben für dieselbe Leistung weg
    this.db.game(r.id, 'ok', 'späte Quittung');
    const credit = this.db.creditByRed(r.id);
    if (credit?.state === 'credit') { this.spendCredit(credit); this.refreshCredits(); }
    this.db.review(r.id, 'contradiction');
    logger.warn(`Widerspruch: "${l.meta.title}" von ${r.user} lief im Spiel, ist aber schon als "${r.status}" abgeschlossen. Es wird nichts erneut ausgeführt.`);
    this.refreshReviews();
    return 'contradiction';
  }

  // ---------- Neustart ----------
  // Beim Start (ohne Netz): Was beim letzten Beenden offen war, bekommt genau einen Verbleib. Ausgeführt wird nichts.
  recoverLedger() {
    if (!this.db.unfinished) { this.db.creditRecoverPending?.('Neustart von ChaosCore'); return; }
    const n = { done: 0, unclear: 0, open: 0 };
    for (const r of this.db.unfinished()) {
      const credit = this.db.creditByRed(r.id);
      const timed = credit?.kind === 'menu' && credit.unit !== 'once'; // Bits-Menü nach Minuten/Runden: der Rest ist laufend gespeichert, nur der wird gutgeschrieben
      const ran = r.game === 'ok' || r.game === 'partial' || this.db.gameRan(r.redemptionId);
      if (ran && !timed) {
        if (credit) this.spendCredit(credit);
        this.db.set(r.id, 'done', { finished: Date.now() });
        if (r.game !== 'partial') this.db.game(r.id, 'ok');
        this.scoreRow(r); // finish() lief nicht mehr: Wertung genau einmal nachtragen
        if (r.rewardId && r.twitch !== 'ok') this.db.twitch(r.id, 'FULFILLED', 'retry', 0);
        n.done++;
      } else if (r.game === 'sent' && !timed) {
        this.db.set(r.id, 'failed', { reason: 'Neustart mitten im Effekt – Ausgang unklar', finished: Date.now() });
        this.db.game(r.id, 'unknown');
        this.db.review(r.id, 'unclear');
        if (credit) this.db.creditToCredit(credit.id, { remainingMs: credit.remainingMs, auto: false, reason: 'Neustart mitten im Effekt – Ausgang unklar' });
        n.unclear++;
      } else {
        this.db.set(r.id, 'refunded', { reason: 'Neustart von ChaosCore', finished: Date.now() });
        if (r.rewardId && this.cfg.engine.autoRefund) this.db.twitch(r.id, 'CANCELED', 'retry', 0);
        n.open++;
      }
    }
    // Wartendes Guthaben: läuft später von selbst weiter
    const credits = this.db.creditRecoverPending('Neustart von ChaosCore');
    if (credits) logger.info(`Bits-Guthaben: ${credits} offene Bits-Effekt(e) aus der letzten Sitzung gutgeschrieben.`);
    if (n.done || n.unclear || n.open) logger.info(`Offene Einlösungen aus der letzten Sitzung: ${n.done} waren gelaufen, ${n.open} noch nicht begonnen, ${n.unclear} unklar.`);
  }

  // Die Verbindung zur Mod kennt nach einem Absturz vielleicht noch die Quittung (PzLink.recovered): Klärungsfälle damit auflösen
  async applyRecovered(link) {
    for (const [rid, ok] of Object.entries(link?.recovered || {})) {
      const r = this.db.ledgerByRid?.(rid);
      if (r?.review !== 'unclear') continue;
      this.db.review(r.id, 'settled');
      this.db.event(r.id, 'game_late', ok ? 'ok (Quittung aus der letzten Sitzung)' : 'abgelehnt (Quittung aus der letzten Sitzung)');
      await this.settleRow(r, ok);
    }
    this.refreshReviews();
  }

  // Bei Twitch noch offene Einlösungen eigener Belohnungen abschließen: gelaufene erledigen, unklare offen lassen, den Rest erstatten.
  async recover() {
    let n = 0;
    const unreadable = []; // eine fehlende Belohnung ergab früher bei jedem Start eine eigene Warnung - jetzt eine Zeile für alle
    for (const rid of Object.keys(this.rewardMap)) {
      let list = [];
      try { list = await this.twitch.listRedemptions(rid); } catch (e) { unreadable.push({ rid, msg: e.message }); continue; }
      for (const r of list) {
        const row = this.db.ledgerByRid?.(r.id) || null;
        if (['received', 'queued', 'running'].includes(row?.status)) continue; // aus dieser Sitzung: wartet oder läuft gerade
        if (row?.review === 'unclear') continue; // entscheidet der Streamer oder die späte Quittung
        let ran = this.gameLink?.recovered?.[r.id] === true;
        if (!ran) { try { ran = this.db.gameRan?.(r.id) === true; } catch { /* Datenbank nicht lesbar: wie nicht gelaufen */ } }
        const want = row?.status === 'done' ? 'FULFILLED' : row?.twitchWant || (ran ? 'FULFILLED' : 'CANCELED');
        try {
          if (row) { if (row.twitch !== 'retry') this.db.twitch(row.id, want, 'retry', row.tries); if (!(await this.pushStatus({ ...row, twitchWant: want }))) continue; }
          else await this.twitch.setRedemption(r.id, rid, want);
          if (want === 'FULFILLED') logger.info(`Einlösung von ${r.user_name || r.user_login || '?'} lief vor dem Neustart noch im Spiel - als erledigt markiert.`); else n++;
        } catch { /* bleibt offen: retryStatus() holt gemerkte Meldungen nach */ }
      }
    }
    if (unreadable.length) {
      const names = unreadable.map((u) => this.actions.byId.get(this.rewardMap[u.rid])?.title || this.rewardMap[u.rid]).join(', ');
      logger.warn(`Offene Einlösungen nicht lesbar für ${unreadable.length} Belohnung(en): ${names} (${unreadable[0].msg}). Meist fehlen sie auf Twitch - im Dashboard „Belohnungen mit Twitch abgleichen" klicken.`);
    }
    if (n) logger.info(`${n} offene Einlösung(en) aus der Zwischenzeit erstattet.`);
    return n;
  }
}
