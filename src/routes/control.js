// Routen - Live-Steuerung: Not-Aus, Pause, Warteschlange, Bits-Guthaben und -Menü, Ziele, Regeln, Twitch-Abgleich.
// Aus server.js ausgelagert. Jede Route bekommt { body, res, json, cfg, rt, logger, p, deps } (siehe server.js: routeCtx).
import { applyFactions, applyAutoIdle, applyBitsCredit, applyBitsMenu, applyCommunityGoal, applyCriticalKeys, applyModeLock, applyQueuePolicy, loadActions, loadBitsActions } from '../config.js';

export const post = {
  // Zeitleiste einer Einlösung: Twitch -> Warteschlange -> Spiel -> Abschluss oder Erstattung
  '/api/redemption/timeline': async ({ body, res, json, rt }) => {
    const id = Number(body.id);
    const tl = Number.isInteger(id) && id > 0 ? rt.db.timeline(id) : null;
    return json(res, tl ? 200 : 404, tl || { error: 'Diese Einlösung gibt es nicht (mehr).' });
  },
  '/api/panic': async ({ res, json, rt }) => {
    const { engine } = rt;
    await engine.panic('Not-Aus (Dashboard)'); return json(res, 200, { ok: true });
  },
  '/api/pause': async ({ body, res, json, rt }) => {
    const { engine } = rt;
    engine.setPaused(body.paused); return json(res, 200, { ok: true });
  },
  '/api/clear': async ({ res, json, rt }) => {
    const { engine } = rt;
    await engine.clearQueue(); return json(res, 200, { ok: true });
  },
  '/api/skip': async ({ res, json, rt }) => {
    const { engine } = rt;
    engine.skipCurrent(); return json(res, 200, { ok: true });
  },
  '/api/bits/credit/resume': async ({ body, res, json, rt }) => {
    const { engine } = rt;
    const err = engine.resumeCredit(body.id, body.effectId == null ? null : String(body.effectId).slice(0, 80));
    return json(res, err ? 409 : 200, err ? { error: err } : { ok: true });
  },
  // Klärungsfall entscheiden: done = lief im Spiel, refund = lief nicht (Punkte zurück; Bits bleiben Guthaben)
  '/api/redemption/review': async ({ body, res, json, rt }) => {
    const err = await rt.engine.resolveReview(body.id, body.decision);
    return json(res, err ? 409 : 200, err ? { error: err } : { ok: true });
  },
  '/api/bits/credit/drop': async ({ body, res, json, rt }) => {
    const { engine } = rt;
    const ok = engine.dropCredit(body.id);
    return json(res, ok ? 200 : 404, ok ? { ok: true } : { error: 'Dieses Guthaben gibt es nicht (mehr).' });
  },
  '/api/modelock': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    try { applyModeLock(cfg, body); } catch (e) { return json(res, 400, { error: e.message }); }
    engine.emitState();
    return json(res, 200, { ok: true, modeLock: cfg.modeLock });
  },
  '/api/bits/credit/settings': async ({ body, res, json, cfg }) => {
    return json(res, 200, { ok: true, bitsCredit: applyBitsCredit(cfg, body) });
  },
  '/api/bitsmenu': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    let next;
    try { next = applyBitsMenu(cfg, body); }
    catch (e) { return json(res, 400, { error: e.message }); }
    engine.emitState();
    return json(res, 200, { ok: true, bitsMenu: next });
  },
  '/api/twitch/reload': async ({ res, json, rt, deps }) => {
    const { reloadTwitchLogin, setup } = deps;
    // Nach der Notfall-Anmeldung im Dashboard: neuen Login übernehmen, ohne Neustart.
    if (!rt.ready) return json(res, 409, { error: 'Noch nicht eingerichtet.' });
    if (rt.reloadedLogin !== setup.login) { rt.reloadedLogin = setup.login; reloadTwitchLogin(); }
    return json(res, 200, { ok: true });
  },
  '/api/queue/remove': async ({ body, res, json, rt }) => {
    const { engine } = rt;
    const ok = await engine.removeQueued(body.qid);
    return json(res, ok ? 200 : 404, ok ? { ok: true } : { error: 'Nicht (mehr) in der Warteliste.' });
  },
  '/api/goal': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    // Community-Ziel umbenennen/Grundlage wählen/Schwellen festlegen.
    let next;
    try { next = applyCommunityGoal(cfg, body); }
    catch (e) { return json(res, 400, { error: e.message }); }
    if (body.kind !== undefined || body.reset) { engine.goalRun = null; engine.chaos = 0; engine.goalIdx = 0; } // neue Ziel-Art: von vorn
    engine.emitState();
    return json(res, 200, { ok: true, communityGoal: next });
  },
  // Helfer gegen Chaos: an/aus, Preis fürs Abschwächen, Konten zurücksetzen
  '/api/factions': async ({ body, res, json, cfg, rt }) => {
    let next;
    try { next = applyFactions(cfg, { enabled: body.enabled ?? cfg.factions.enabled, softenCost: body.softenCost ?? cfg.factions.softenCost }); }
    catch (e) { return json(res, 400, { error: e.message }); }
    if (body.reset === true) rt.engine.resetFactions();
    rt.engine.emitState();
    return json(res, 200, { ok: true, factions: next, state: rt.engine.factionsPublic() });
  },
  '/api/autoidle': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    // "Auto-Lebendig" an/aus, Ruhezeit, Whitelist.
    let next;
    try { next = applyAutoIdle(cfg, body); }
    catch (e) { return json(res, 400, { error: e.message }); }
    engine.emitState();
    return json(res, 200, { ok: true, autoIdle: next });
  },
  '/api/queuepolicy': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    // Warteschlangen-Länge und Voll-Politik.
    let next;
    try { next = applyQueuePolicy(cfg, body); }
    catch (e) { return json(res, 400, { error: e.message }); }
    engine.arrange();
    engine.emitState();
    return json(res, 200, { ok: true, engine: next, bitsPriority: cfg.bitsPriority });
  },
  '/api/input/critical': async ({ body, res, json, cfg, rt, logger }) => {
    const { engine } = rt;
    // Kritische Tasten ausdrücklich freigeben/zurücknehmen. Gilt nur lokal - ein Preset kann diese Liste nie setzen.
    let next;
    try { next = applyCriticalKeys(cfg, body.keys, body.declined); }
    catch (e) { return json(res, 400, { error: e.message }); }
    logger.info(`Kritische Tasten freigegeben: ${next.length ? next.join(', ') : 'keine'}.`);
    // Die Freigabe ändert, welche Aktionen gültig sind - beide Listen neu laden und prüfen.
    rt.actions = loadActions(cfg.game.profile); engine.setActions(rt.actions);
    rt.bitsActions = loadBitsActions(); engine.setBitsActions(rt.bitsActions);
    engine.emitState();
    return json(res, 200, { ok: true, criticalKeys: next });
  },
  '/api/sync': async ({ res, json, rt }) => {
    // Großer Abgleich: alles von ChaosCore auf Twitch löschen, eingeschaltete Effekte neu anlegen
    const report = await rt.rewardSync.rebuild('manual');
    return json(res, 200, { ok: true, report });
  },
};
