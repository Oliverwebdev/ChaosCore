// Spielwechsel mit einem Klick: alle Kanalpunkte-Belohnungen und Bits-Stufen gehen auf das neue Spiel über.
//
// Ablauf (sicher, auch wenn Twitch gerade nicht erreichbar ist):
//   1. Sicherung des jetzigen Stands (backups.js, höchstens alle 30 Minuten).
//   2. Warteliste erstatten (die Effekte passen nicht zum neuen Spiel), laufenden Effekt beenden.
//   3. Lokal umschalten: Aktionen, Bits-Stufen und Belohnungs-Zuordnung des neuen Spiels laden.
//   4. Twitch: Belohnungen des alten Spiels ausschalten (bleiben angelegt und verknüpft), die des neuen
//      Spiels anlegen bzw. einschalten. Scheitert das, ist lokal trotzdem umgeschaltet - Einlösungen
//      alter Belohnungen werden ignoriert, und der Bericht sagt, was auf Twitch noch zu tun ist.
// Belohnungen eines Spiels, die für das neue Spiel nicht verknüpft sind, löst ChaosCore nie aus.
import { applyGameProfile, loadActions, loadBitsActions, loadRewardMap } from './config.js';
import { getProfile, isKnownProfile } from './games/index.js';
import { syncRewards, disableGameRewards, explain } from './rewards.js';

const TWITCH_REWARD_LIMIT = 50;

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

  const twitch = { done: false, disabled: 0, synced: [], errors: [], limit: null };
  const tw = rt.twitch;
  if (twitchSync && tw && tw.status === 'connected' && tw.hasScope?.('channel:manage:redemptions')) {
    try {
      const off = await disableGameRewards(tw, from);
      twitch.disabled = off.disabled;
      twitch.errors.push(...off.errors);
      twitch.synced = await syncRewards(tw, rt.actions);
      for (const r of twitch.synced) if (r.state === 'fehler') twitch.errors.push(`${r.title}: ${r.message}`);
      rt.rewardMap = loadRewardMap();
      engine.setRewardMap(rt.rewardMap);
      const total = (await tw.listRewards()).length;
      if (total >= TWITCH_REWARD_LIMIT - 5) twitch.limit = { total, max: TWITCH_REWARD_LIMIT };
      twitch.done = true;
    } catch (e) {
      twitch.errors.push(explain(e));
    }
    if (twitch.errors.length) logger?.warn(`Spielwechsel: Twitch-Belohnungen nicht vollständig umgestellt - ${twitch.errors.join('; ')}`);
  } else if (twitchSync) {
    twitch.errors.push('Twitch ist nicht verbunden - die Belohnungen werden beim nächsten Abgleich umgestellt.');
  }
  return { ok: true, from, to, changed: true, refunded, twitch };
}
