// Großer Twitch-Abgleich als Auftrag: Fortschritt fürs Dashboard, Nachholen, wenn Twitch gerade nicht
// verbunden ist (Vorgabe gewechselt, Spiel gewechselt, Knopf gedrückt), und ein klarer Bericht am Ende.
// Die eigentliche Arbeit macht rebuildRewards() in rewards.js (löschen, neu anlegen, nachprüfen).
import { rebuildRewards, explain } from './rewards.js';
import { loadRewardMap } from './config.js';

export function makeRewardJob({ rt, logger }) {
  const job = { running: false, phase: null, done: 0, total: 0, pending: false, reason: null, last: null, at: null };
  let lastEmit = 0;
  const emit = (force) => {
    const now = Date.now();
    if (force || now - lastEmit > 250) { lastEmit = now; rt.engine?.emitState(); }
  };
  const ready = (tw) => tw && tw.status === 'connected' && (!tw.hasScope || tw.hasScope('channel:manage:redemptions'));

  async function rebuild(reason = 'manual') {
    const tw = rt.twitch;
    if (!ready(tw)) {
      job.pending = true; job.reason = reason; emit(true);
      logger.info('Twitch-Abgleich vorgemerkt – wird nachgeholt, sobald Twitch verbunden ist.');
      return { pending: true };
    }
    job.pending = false; job.running = true; job.reason = reason; job.phase = 'start'; job.done = 0; job.total = 0;
    emit(true);
    try {
      // Wartende Effekte gehören zu Belohnungen, die gleich gelöscht werden: erstatten
      if (rt.engine?.queue?.length) await rt.engine.clearQueue();
      const report = await rebuildRewards(tw, rt.actions, { onProgress: (p) => { Object.assign(job, p); emit(); } });
      rt.rewardMap = loadRewardMap();
      rt.engine?.setRewardMap(rt.rewardMap);
      job.last = report; job.at = Date.now();
      const sum = `${report.deleted} gelöscht, ${report.created.length} angelegt${report.refunded ? `, ${report.refunded} offene Einlösungen erstattet` : ''}`;
      if (report.ok) logger.info(`Twitch-Abgleich fertig: ${sum}.`);
      else logger.warn(`Twitch-Abgleich mit Problemen: ${sum}; ${[...report.failed.map((f) => `${f.title}: ${f.message}`), ...report.noRoom.map((t) => `${t}: kein Platz`), ...report.missing.map((t) => `${t}: fehlt auf Twitch`), ...report.errors].join('; ')}`);
      return report;
    } catch (e) {
      job.last = { ok: false, deleted: 0, refunded: 0, created: [], failed: [], noRoom: [], missing: [], extra: [], foreign: 0, errors: [explain(e)] };
      job.at = Date.now();
      job.pending = true; // beim nächsten Verbinden nochmal
      logger.warn(`Twitch-Abgleich fehlgeschlagen: ${explain(e)} – wird nachgeholt.`);
      return job.last;
    } finally {
      job.running = false; job.phase = null;
      emit(true);
    }
  }

  return {
    rebuild,
    state: () => ({ ...job }),
    retryPending: () => (job.pending && !job.running && ready(rt.twitch) ? rebuild(job.reason || 'pending') : null),
  };
}
