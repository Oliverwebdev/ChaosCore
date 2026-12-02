// Spielwechsel mit einem Klick: alle Kanalpunkte-Belohnungen und Bits-Stufen gehen auf das neue Spiel über.
//
// Ablauf (sicher, auch wenn Twitch gerade nicht erreichbar ist):
//   1. Sicherung des jetzigen Stands (backups.js, höchstens alle 30 Minuten).
//   2. Warteliste erstatten (die Effekte passen nicht zum neuen Spiel), laufenden Effekt beenden.
//   3. Lokal umschalten: Aktionen, Bits-Stufen und Belohnungs-Zuordnung des neuen Spiels laden.
//   4. Twitch: alle Belohnungen von ChaosCore löschen (offene Einlösungen erstattet) und die eingeschalteten
//      des neuen Spiels anlegen (reward-job.js). Ist Twitch nicht verbunden, wird das nachgeholt.
// Belohnungen eines Spiels, die für das neue Spiel nicht verknüpft sind, löst ChaosCore nie aus.
import { applyGameProfile, loadActions, loadBitsActions, loadRewardMap } from './config.js';
import { getProfile, isKnownProfile } from './games/index.js';

export async function switchGame({ cfg, rt, to, logger, backup = () => null, twitchSync = true }) {
  const from = cfg.game.profile;
  to = String(to);
  if (!isKnownProfile(to)) throw new Error(`Unbekanntes Spiel: ${to}`);
  if (to === from) return { ok: true, from, to, changed: false };
  backup('game', { minAgeMs: 30 * 60 * 1000, note: `${getProfile(from).name} → ${getProfile(to).name}` });

  const engine = rt.engine;
  const refunded = engine.queue.length;
  await engine.clearQueue();
  engine.stopCurrent?.('Spielwechsel');

  applyGameProfile(cfg, to);
  rt.actions = loadActions(to);
  rt.bitsActions = loadBitsActions();
  rt.rewardMap = loadRewardMap();
  engine.setActions(rt.actions);
  engine.setBitsActions(rt.bitsActions);
  engine.setRewardMap(rt.rewardMap);
  rt.applyGameLink?.(); // Spiel-Mod verbinden bzw. trennen
  engine.emitState();
  logger?.info(`Spiel gewechselt: ${getProfile(from).name} → ${getProfile(to).name}${refunded ? ` (${refunded} wartende Effekte erstattet)` : ''}.`);

  // Twitch: sauber neu aufbauen - alle ChaosCore-Belohnungen (auch die des alten Spiels) löschen, die
  // eingeschalteten des neuen Spiels anlegen. Ohne Verbindung wird der Abgleich vorgemerkt und nachgeholt.
  const twitch = { done: false, deleted: 0, created: 0, errors: [], pending: false, report: null };
  if (twitchSync && rt.rewardSync) {
    const rep = await rt.rewardSync.rebuild('game');
    if (rep.pending) { twitch.pending = true; twitch.errors.push('Twitch ist nicht verbunden - die Belohnungen werden umgestellt, sobald Twitch wieder verbunden ist.'); }
    else {
      twitch.report = rep; twitch.deleted = rep.deleted; twitch.created = rep.created.length;
      twitch.errors.push(...rep.failed.map((x) => `${x.title}: ${x.message}`), ...rep.noRoom.map((t) => `${t}: kein Platz auf Twitch`), ...rep.errors);
      twitch.done = !rep.errors.length;
    }
    if (twitch.errors.length) logger?.warn(`Spielwechsel: Twitch-Belohnungen nicht vollständig umgestellt - ${twitch.errors.join('; ')}`);
  }
  return { ok: true, from, to, changed: true, refunded, twitch };
}
