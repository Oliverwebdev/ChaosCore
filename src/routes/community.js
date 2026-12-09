// Routen - Community: Zuschauer, Session-Statistik, Season, Chat-Befehle.
// Aus server.js ausgelagert. Jede Route bekommt { body, res, json, cfg, rt, logger, p, deps } (siehe server.js: routeCtx).
import { addChatCommand, applyChatSettings, applySeasonConfig, applyStatsConfig, removeChatCommand, setChatCommandEnabled, setViewerBlocked } from '../config.js';

export const post = {
  // Wer gerade im Chat ist (nur Dashboard): höchstens einmal pro Minute bei Twitch, force nur per Knopf
  '/api/viewers/now': async ({ body, res, json, rt, deps }) => {
    if (!deps.needReady(res)) return;
    if (!rt.viewersNow) return json(res, 200, { ok: false, reason: 'offline' });
    try { return json(res, 200, await rt.viewersNow.list({ force: !!body.force })); } catch (e) { return json(res, 502, { error: e.message }); }
  },
  '/api/viewers/person': async ({ body, res, json, rt, deps }) => {
    if (!deps.needReady(res)) return;
    if (!rt.viewersNow) return json(res, 409, { error: 'Twitch ist nicht verbunden.' });
    try { return json(res, 200, await rt.viewersNow.person(body.id)); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/viewers/block': async ({ body, res, json, cfg, logger }) => {
    try { setViewerBlocked(cfg, body); } catch (e) { return json(res, 400, { error: e.message }); }
    logger.info(`Zuschauer ${String(body.name || body.id).slice(0, 40)} ${body.blocked ? 'gesperrt' : 'entsperrt'}.`);
    return json(res, 200, { ok: true, blocked: cfg.viewers.blocked });
  },
  '/api/viewers/delete': async ({ body, res, json, rt, logger }) => {
    const { engine } = rt;
    const id = String(body.id || '');
    if (!id || id === 'anon') return json(res, 400, { error: 'Unbekannter Zuschauer.' });
    const n = rt.db.deleteViewer(id);
    engine.refreshViewerCaches();
    logger.info(`Daten eines Zuschauers auf Wunsch gelöscht (${n} Einträge).`);
    return json(res, 200, { ok: true, removed: n });
  },
  '/api/season/config': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    // Season-Dauer - wirkt auch auf die laufende
    // Season, siehe config.js: applySeasonConfig().
    let next;
    try { next = applySeasonConfig(cfg, body); }
    catch (e) { return json(res, 400, { error: e.message }); }
    engine.refreshSeasonLength();
    engine.emitState();
    return json(res, 200, { ok: true, season: next });
  },
  '/api/stats/session': async ({ body, res, json, rt }) => {
    if (body.action === 'start') { const s2 = rt.stats.start('manual'); if (!s2) return json(res, 400, { error: 'Session Stats sind ausgeschaltet.' }); return json(res, 200, { ok: true, session: s2 }); }
    if (body.action === 'stop') return json(res, 200, { ok: true, session: rt.stats.stop('manual') });
    return json(res, 400, { error: 'action muss "start" oder "stop" sein.' });
  },
  '/api/stats/fail': async ({ res, json, rt }) => {
    const r = rt.stats.addFail('dashboard');
    return json(res, r.ok ? 200 : 409, r.ok ? r : { error: r.reason === 'no_session' ? 'Keine Sitzung aktiv.' : r.reason });
  },
  '/api/stats/adjust': async ({ body, res, json, rt }) => {
    const r = rt.stats.adjust(String(body.stat || ''), body.delta);
    return json(res, r.ok ? 200 : 400, r.ok ? r : { error: r.reason });
  },
  '/api/stats/correct': async ({ body, res, json, rt }) => {
    const r = rt.stats.correctDeath(body.id, body.cause);
    return json(res, r.ok ? 200 : 400, r.ok ? r : { error: r.reason });
  },
  '/api/stats/config': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    let next;
    try { next = applyStatsConfig(cfg, body); }
    catch (e) { return json(res, 400, { error: e.message }); }
    if (!next.enabled) rt.stats.stop('disabled');
    if (body.failHotkey !== undefined) rt.bridge.restartPanicWatcher?.();
    // Modusfilter wirkt sofort: der Adapter liest cfg.stats.excludeModes bei jedem Paket.
    engine.emitState();
    return json(res, 200, { ok: true, stats: next, failHotkey: cfg.bridge.failHotkey });
  },
  '/api/season/end': async ({ res, json, rt }) => {
    const { engine } = rt;
    const winner = engine.finishSeason();
    return json(res, 200, { ok: true, winner });
  },
  '/api/chat/config': async ({ body, res, json, cfg }) => {
    // Chat an/aus, welche Ankündigungen, Abklingzeit.
    let next;
    try { next = applyChatSettings(cfg, body); }
    catch (e) { return json(res, 400, { error: e.message }); }
    return json(res, 200, { ok: true, chat: next });
  },
  '/api/chat/command/add': async ({ body, res, json, cfg }) => {
    let created;
    try { created = addChatCommand(cfg, body); }
    catch (e) { return json(res, 400, { error: e.message }); }
    return json(res, 200, { ok: true, command: created });
  },
  '/api/chat/command/remove': async ({ body, res, json, cfg }) => {
    try { removeChatCommand(cfg, body.id); }
    catch (e) { return json(res, 400, { error: e.message }); }
    return json(res, 200, { ok: true });
  },
  '/api/chat/command/toggle': async ({ body, res, json, cfg }) => {
    let next;
    try { next = setChatCommandEnabled(cfg, body.id, body.enabled); }
    catch (e) { return json(res, 400, { error: e.message }); }
    return json(res, 200, { ok: true, command: next });
  },
};
