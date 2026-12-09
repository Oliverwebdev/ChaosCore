// Routen - Programm: Spielauswahl, Updates, Fehlerbericht, GSI-Aufnahme.
// Aus server.js ausgelagert. Jede Route bekommt { body, res, json, cfg, rt, logger, p, deps } (siehe server.js: routeCtx).
import crypto from 'node:crypto';
import { applyGames, saveConfig } from '../config.js';
import { normalizeLocale } from '../i18n.js';
import { switchGame } from '../game-switch.js';

export const post = {
  // Sprache des Dashboards, des Overlays und der Chat-Antworten (Einstellungen → Aussehen). Effektnamen und
  // Twitch-Belohnungen behalten ihre Sprache: die sind deine Texte und werden nicht übersetzt.
  '/api/locale': async ({ body, res, json, cfg, rt }) => {
    if (!['de', 'en'].includes(body.locale)) return json(res, 400, { error: 'Unbekannte Sprache' });
    cfg.server.locale = normalizeLocale(body.locale);
    cfg.server.localeSet = true;
    saveConfig(cfg);
    rt.highlights?.setLocale?.(cfg.server.locale);
    rt.engine?.emitState?.();
    return json(res, 200, { ok: true, locale: cfg.server.locale });
  },
  // Neuer Admin-Schlüssel (ChaosCore & PC → Zugang für andere Programme): der alte gilt sofort nicht mehr,
  // z. B. wenn die Dock-Adresse in einem Stream zu sehen war. Das Dashboard übernimmt den neuen selbst.
  '/api/admin-token/rotate': async ({ res, json, cfg, logger }) => {
    cfg.server.adminToken = crypto.randomBytes(16).toString('hex');
    saveConfig(cfg);
    logger.info('Neuer Admin-Schlüssel erzeugt, der alte gilt nicht mehr.');
    return json(res, 200, { ok: true, token: cfg.server.adminToken });
  },
  '/api/game/profile': async ({ body, res, json, cfg, rt, logger }) => {
    // Schneller Profil-Wechsel: ohne Neustart, ohne die
    // Aktionen/Tasten eines anderen Profils zu verlieren - jede Profil-Aktionen-Datei
    // bleibt für sich bestehen (siehe config.js: actionsFile()).
    let r;
    try { r = await switchGame({ cfg, rt, to: String(body.id), logger, backup: rt.safetyBackup, twitchSync: body.twitch !== false }); }
    catch (e) { return json(res, 400, { error: e.message }); }
    return json(res, 200, { ...r, profile: cfg.game.profile });
  },
  '/api/games': async ({ body, res, json, cfg, rt, logger }) => {
    const { engine } = rt;
    // "Welche Spiele streamst du?" - ist das aktive nicht mehr dabei, wird auf das erste gewechselt.
    let r;
    try { r = applyGames(cfg, body.games); } catch (e) { return json(res, 400, { error: e.message }); }
    let sw = null;
    if (r.needsSwitch) sw = await switchGame({ cfg, rt, to: r.needsSwitch, logger, backup: rt.safetyBackup });
    engine.emitState();
    return json(res, 200, { ok: true, games: cfg.game.games, profile: cfg.game.profile, switched: sw });
  },
  '/api/gsi/record': async ({ body, res, json, deps }) => {
    const { gsiRecorder } = deps;
    // echte GSI-Pakete für Tests aufzeichnen (an/aus).
    const st = body.on ? gsiRecorder.start() : (gsiRecorder.stop(), gsiRecorder.status());
    return json(res, 200, { ok: true, recording: st });
  },
  '/api/report': async ({ body, res, json, deps }) => {
    const { buildDiagnostics } = deps;
    // "Fehlerbericht erstellen": wie /api/diagnostics,
    // zusätzlich mit einem Freitextfeld ("was ist passiert?"), damit man nicht erst
    // per Rückfrage danach fragen muss.
    const note = String(body.note || '').trim().slice(0, 2000);
    const bundle = await buildDiagnostics();
    return json(res, 200, { ...bundle, note, createdAt: new Date().toISOString() });
  },
};
