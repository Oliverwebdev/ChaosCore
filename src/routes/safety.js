// Routen: Sicherungen, Hotkeys, Diagnosezentrum. GET /api/backups, /api/health; POST /api/backups/*, /api/hotkeys.
// Jede Route bekommt { body, res, json, cfg, rt, logger, deps } (siehe server.js: routeCtx).
import fs from 'node:fs';
import { DATA, applyHotkeys, tokensProtected, loadTokens } from '../config.js';
import { cryptoAvailable, plaintextSecrets, sealError } from '../secret-store.js';
import { createBackup, listBackups, scheduleRestore, pendingRestore, cancelRestore, KEEP as BACKUP_KEEP } from '../backups.js';
import { healthReport, freeBytes } from '../health.js';
import { getProfile } from '../games/index.js';

// Zugangsdaten unverschlüsselt? (nur Windows; DPAPI-Rückfall auf Klartext soll sichtbar sein, nicht nur im Protokoll)
function secretsState() {
  if (!cryptoAvailable()) return { available: false, plain: [] };
  const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  const plain = plaintextSecrets(DATA, read);
  if (loadTokens() && !tokensProtected()) plain.unshift('Twitch-Login');
  return { available: true, plain, error: sealError() };
}

export const get = {
  '/api/backups': async ({ res, json }) => json(res, 200, { list: listBackups(), keep: BACKUP_KEEP, pending: pendingRestore() }),
  '/api/health': async ({ res, json, cfg, rt, logger, deps }) => {
    if (!deps.needReady(res)) return;
    // Diagnosezentrum: Ampel pro Dienst (health.js)
    const prof = getProfile(cfg.game.profile);
    return json(res, 200, healthReport({
      twitch: { status: rt.twitch.status, login: cfg.twitch.login }, gsi: deps.gsi.get(), game: { name: prof.name, supportsGsi: prof.supportsGsi, kind: prof.kind, link: rt.gameLink?.status() || null },
      bridge: { kind: rt.bridge.kind, note: rt.bridge.note }, overlayClients: deps.overlayClients(),
      obs: { enabled: !!cfg.obs.enabled, status: rt.obs.status }, ai: { provider: cfg.ai.provider || '', connected: !!rt.ai.connected },
      uploads: { enabled: !!cfg.uploads.enabled, accounts: { youtube: rt.uploads.account('youtube'), tiktok: rt.uploads.account('tiktok') }, queue: rt.uploads.queue },
      backups: listBackups(), freeBytes: freeBytes(DATA), log: logger.recent.slice(-200),
      secrets: secretsState(),
    }));
  },
};

export const post = {
  '/api/backups/create': async ({ body, res, json, rt, deps }) => {
    try { const b = createBackup('manual', { db: rt.db, note: String(body.note || ''), version: deps.version }); return json(res, 200, { ok: true, backup: b, list: listBackups() }); } catch (e) { return json(res, 500, { error: `Sicherung fehlgeschlagen: ${e.message}` }); }
  },
  '/api/backups/restore': async ({ body, res, json, rt, logger, deps }) => {
    // Merkt die Sicherung vor (vorher wird der jetzige Stand gesichert) und startet neu; das
    // Zurückspielen passiert beim Start, bevor Einstellungen und Datenbank geöffnet werden.
    let r;
    try { r = scheduleRestore(String(body.id || ''), { db: rt.db, version: deps.version }); } catch (e) { return json(res, 400, { error: e.message }); }
    logger.info(`Wiederherstellen von ${r.from} vorgemerkt (vorher gesichert: ${r.safety}) - Neustart.`);
    json(res, 200, { ok: true, ...r, restarting: body.restart !== false });
    if (body.restart !== false) setTimeout(() => deps.restart('Wiederherstellen'), 300);
    return;
  },
  '/api/hotkeys': async ({ body, res, json, cfg, rt }) => {
    let r;
    try { r = applyHotkeys(cfg, body); } catch (e) { return json(res, 400, { error: e.message }); }
    rt.bridge.restartPanicWatcher?.();
    return json(res, 200, { ok: true, hotkeys: r, bridge: rt.bridge.kind });
  },
  '/api/backups/cancel': async ({ res, json }) => { cancelRestore(); return json(res, 200, { ok: true }); },
};
