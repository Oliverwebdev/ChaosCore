// Routen - Aktionen und Bits-Stufen: anlegen, ändern, kopieren, verschieben, Preise, Presets und Profil-Import/-Export, Effekt-Baukasten, Tests.
// Aus server.js ausgelagert. Jede Route bekommt { body, res, json, cfg, rt, logger, p, deps } (siehe server.js: routeCtx).
import { addAction, addBitsAction, applyPriceLevel, copyAction, exportEffect, exportProfile, gameBuilt, importEffect, importProfile, keyPolicy, loadActions, loadBitsActions, loadRewardMap, moveAction, previewImport, removeAction, removeBitsAction, restoreAction, setActionAccess, setActionCost, setActionEnabled, setBitsActionAccess, setBitsActionCost, setBitsActionEnabled, updateAction } from '../config.js';
import { describeAction } from '../effect-builder.js';
import { getProfile } from '../games/index.js';
import { deleteRewardFor, explain, syncOne } from '../rewards.js';
import { compile } from '../steps.js';

export const post = {
  '/api/profile/export': async ({ body, res, json, cfg }) => {
    // "Preset teilen" - technisch derselbe Export wie bisher,
    // optional mit Name/Autor fürs Teilen an andere Streamer (rein informativ, keine
    // Auswirkung auf die Technik).
    return json(res, 200, exportProfile(cfg, { name: body.name, author: body.author }));
  },
  '/api/profile/preview': async ({ body, res, json, cfg, deps }) => {
    const { isImportEnvelope } = deps;
    // Import-Vorschau: zeigt, was ein Preset tun würde,
    // ohne irgendetwas zu ändern. body: { preset, accept } oder direkt das Preset.
    const wrapped = isImportEnvelope(body);
    return json(res, 200, previewImport(cfg, wrapped ? body.preset : body, wrapped ? body.accept || {} : {}));
  },
  '/api/profile/import': async ({ body, res, json, cfg, rt, deps }) => {
    const { engine } = rt;
    const { isImportEnvelope } = deps;
    // body: { preset, accept } (Dashboard, nach der Vorschau) oder direkt das Preset. Ohne
    // accept werden die zustimmungspflichtigen Gruppen (Contract-Ziel, Warteschlange,
    // persönliche Spielwerte) nie übernommen.
    const wrapped = isImportEnvelope(body);
    let r;
    rt.safetyBackup('import');
    try { r = importProfile(cfg, wrapped ? body.preset : body, wrapped ? body.accept || {} : {}); }
    catch (e) { return json(res, 400, { error: e.message }); }
    rt.actions = loadActions(cfg.game.profile);
    engine.setActions(rt.actions);
    engine.emitState();
    return json(res, 200, { ok: true, actionsImported: r.actionsImported });
  },
  '/api/preset/preview': async ({ body, res, json, cfg, deps }) => {
    const { readBundledPreset } = deps;
    // auch mitgelieferte Presets zeigen vor der Übernahme
    // die Vorschau (erster Klick), erst der zweite Klick übernimmt - Sicherheit und
    // Transparenz gehen vor einem echten Ein-Klick-Import. Ändert nichts.
    let data;
    try { data = readBundledPreset(body.id); }
    catch (e) { return json(res, 400, { error: e.message }); }
    return json(res, 200, previewImport(cfg, data, body.accept || {}));
  },
  '/api/preset/apply': async ({ body, res, json, cfg, rt, deps }) => {
    const { engine } = rt;
    const { readBundledPreset } = deps;
    // One-Click-Setup: läuft durch denselben, schon getesteten Import-Pfad wie eine von
    // Hand hochgeladene Preset-Datei - keine eigene Übernahme-Logik.
    let r;
    rt.safetyBackup('preset', { note: String(body.id || '').slice(0, 60) });
    try { r = importProfile(cfg, readBundledPreset(body.id), body.accept || {}); }
    catch (e) { return json(res, 400, { error: e.message }); }
    rt.actions = loadActions(cfg.game.profile);
    engine.setActions(rt.actions);
    engine.emitState();
    return json(res, 200, { ok: true, actionsImported: r.actionsImported });
  },
  '/api/action/copy': async ({ body, res, json, cfg, p, deps }) => {
    const { reloadBits, reloadPoints } = deps;
    const bits = p.startsWith('/api/bits/');
    let copy;
    try { copy = copyAction(bits ? 'bits' : 'points', String(body.id), cfg.game.profile); } catch (e) { return json(res, 400, { error: e.message }); }
    if (bits) reloadBits(); else reloadPoints();
    return json(res, 200, { ok: true, id: copy.id, title: copy.title });
  },
  '/api/bits/action/copy': async ({ body, res, json, cfg, p, deps }) => {
    const { reloadBits, reloadPoints } = deps;
    const bits = p.startsWith('/api/bits/');
    let copy;
    try { copy = copyAction(bits ? 'bits' : 'points', String(body.id), cfg.game.profile); } catch (e) { return json(res, 400, { error: e.message }); }
    if (bits) reloadBits(); else reloadPoints();
    return json(res, 200, { ok: true, id: copy.id, title: copy.title });
  },
  '/api/prices': async ({ body, res, json, cfg, rt, logger, deps }) => {
    const { reloadBits, reloadPoints } = deps;
    // Preisstufe für mitgelieferte Effekte (z. B. „Kanal im Aufbau“): Preise neu rechnen, Twitch neu abgleichen
    let r;
    try { r = applyPriceLevel(cfg, { points: body.points, bits: body.bits }); } catch (e) { return json(res, 400, { error: e.message }); }
    reloadPoints(); reloadBits();
    logger.info(`Preisstufe: Kanalpunkte ${r.levels.points}, Bits ${r.levels.bits} (${r.changed.points} Kanalpunkte- und ${r.changed.bits} Bits-Preise geändert).`);
    let twitch = null;
    if (body.points !== undefined && r.changed.points) twitch = await rt.rewardSync.rebuild('prices');
    return json(res, 200, { ok: true, ...r, twitch });
  },
  '/api/action/move': async ({ body, res, json, cfg, rt, logger, deps }) => {
    const { engine, twitch } = rt;
    const { markCustomDirection, reloadBits, reloadPoints } = deps;
    // Effekt zwischen Kanalpunkten und Bits verschieben; Twitch: Belohnung anlegen bzw. löschen
    const from = body.from === 'bits' ? 'bits' : 'points';
    const id = String(body.id);
    const src = (from === 'bits' ? rt.bitsActions : rt.actions).byId.get(id);
    let warning = null;
    // Eigene Kanalpunkte-Effekte werden dabei gelöscht: Belohnung vorher von Twitch entfernen (Zuordnung noch da)
    if (from === 'points' && src?.custom && twitch.status === 'connected') { try { await deleteRewardFor(twitch, id); } catch (e) { warning = explain(e); } }
    let r;
    try { r = moveAction(from, id, { cost: body.cost }, cfg.game.profile); } catch (e) { return json(res, 400, { error: e.message }); }
    reloadPoints(); reloadBits();
    markCustomDirection(src);
    if (twitch.status === 'connected') {
      try {
        if (r.to === 'points') await syncOne(twitch, rt.actions, r.target);
        else if (!r.removed) await syncOne(twitch, rt.actions, r.source);
        rt.rewardMap = loadRewardMap(); engine.setRewardMap(rt.rewardMap);
      } catch (e) { warning = explain(e); }
    }
    logger.info(`Effekt verschoben: "${r.title}" ${from === 'points' ? 'Kanalpunkte → Bits' : 'Bits → Kanalpunkte'} (${r.cost} ${r.to === 'bits' ? 'Bits' : 'Punkte'}).`);
    return json(res, 200, { ok: true, ...r, warning });
  },
  '/api/action/restore': async ({ body, res, json, cfg, rt, p, deps }) => {
    const { engine, twitch } = rt;
    const { reloadBits, reloadPoints } = deps;
    const bits = p.startsWith('/api/bits/');
    try { restoreAction(bits ? 'bits' : 'points', String(body.id), cfg.game.profile); } catch (e) { return json(res, 400, { error: e.message }); }
    let warning = null;
    if (bits) reloadBits();
    else {
      reloadPoints();
      try { await syncOne(twitch, rt.actions, String(body.id)); rt.rewardMap = loadRewardMap(); engine.setRewardMap(rt.rewardMap); } catch (e) { warning = explain(e); }
    }
    return json(res, 200, { ok: true, warning });
  },
  '/api/bits/action/restore': async ({ body, res, json, cfg, rt, p, deps }) => {
    const { engine, twitch } = rt;
    const { reloadBits, reloadPoints } = deps;
    const bits = p.startsWith('/api/bits/');
    try { restoreAction(bits ? 'bits' : 'points', String(body.id), cfg.game.profile); } catch (e) { return json(res, 400, { error: e.message }); }
    let warning = null;
    if (bits) reloadBits();
    else {
      reloadPoints();
      try { await syncOne(twitch, rt.actions, String(body.id)); rt.rewardMap = loadRewardMap(); engine.setRewardMap(rt.rewardMap); } catch (e) { warning = explain(e); }
    }
    return json(res, 200, { ok: true, warning });
  },
  '/api/action/export': async ({ body, res, json, cfg }) => {
    try { return json(res, 200, { ok: true, data: exportEffect(body.kind === 'bits' ? 'bits' : 'points', String(body.id), cfg.game.profile) }); }
    catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/action/import': async ({ body, res, json, cfg, deps }) => {
    const { reloadBits, reloadPoints } = deps;
    const kind = body.kind === 'bits' ? 'bits' : 'points';
    let a;
    try { a = importEffect(body.data, kind, cfg.game.profile, { commit: !!body.commit }); } catch (e) { return json(res, 400, { error: e.message }); }
    if (body.commit) { if (kind === 'bits') reloadBits(); else reloadPoints(); }
    return json(res, 200, { ok: true, committed: !!body.commit, id: a.id, title: a.title, cost: a.cost, describe: describeAction(a, cfg.server.locale) });
  },
  '/api/builder/preview': async ({ body, res, json, cfg, deps }) => {
    const { buildChecked } = deps;
    try {
      const { built, text } = buildChecked(body.builder, body.self ? { id: String(body.self.id), kind: body.self.kind === 'bits' ? 'bits' : 'points' } : null);
      const lists = built.effect.variants || [built.effect.steps];
      const est = lists.map((l) => compile(l, cfg.keys, keyPolicy(cfg)).est);
      return json(res, 200, { ok: true, text, ms: Math.max(...est.map((e) => e.ms)), untilStop: est.some((e) => e.untilStop) });
    } catch (e) { return json(res, 200, { ok: false, error: e.message }); }
  },
  '/api/builder/test': async ({ body, res, json, rt, deps }) => {
    const { engine } = rt;
    const { buildChecked } = deps;
    try {
      const { built } = buildChecked(body.builder, body.self ? { id: String(body.self.id), kind: body.self.kind === 'bits' ? 'bits' : 'points' } : null);
      engine.enqueueTestAction({ id: 'builder_test', title: String(body.title || 'Test').slice(0, 45), flavor: '', category: 'medium', requires: built.requires, effect: built.effect }, { dry: body.dry !== false });
      return json(res, 200, { ok: true });
    } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/valvetest': async ({ body, res, json, rt, deps }) => {
    const { VALVE_STEPS } = deps;
    // Erst-Test in echtem CS2: Ergebnis je Schritt (ok/bad/null) mit kurzer Notiz, nur auf diesem PC.
    const results = rt.db.kvGet('valve_test', {});
    if (body.reset === true) { rt.db.kvSet('valve_test', {}); return json(res, 200, { ok: true, results: {} }); }
    if (!VALVE_STEPS.includes(body.id)) return json(res, 400, { error: 'Unbekannter Prüfschritt' });
    if (![null, 'ok', 'bad'].includes(body.result ?? null)) return json(res, 400, { error: 'Ergebnis: ok, bad oder leer' });
    if (body.result == null) delete results[body.id];
    else results[body.id] = { result: body.result, note: String(body.note || '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 200), at: Date.now() };
    rt.db.kvSet('valve_test', results);
    return json(res, 200, { ok: true, results });
  },
  // Was würde dieser Cheer auslösen? Gleiche Auswahl wie bei der Ausführung, ohne etwas auszulösen.
  '/api/bits/preview': async ({ body, res, json, cfg, rt }) => {
    const r = rt.engine.previewCheer(body.bits, String(body.message || '').slice(0, 200));
    const a = r.id && r.mode === 'ladder' ? rt.bitsActions.byId.get(r.id) : null;
    return json(res, 200, { ok: true, ...r, describe: a ? describeAction(a, cfg.server.locale) : '' });
  },
  '/api/simulate': async ({ body, res, json, rt }) => {
    const { engine } = rt;
    // Zuschauer simulieren: Kanalpunkte (id) oder Bits (bits) - wie echt, ohne Statistik und Twitch
    try {
      const r = await engine.simulate({ kind: body.kind === 'bits' ? 'bits' : 'points', actionId: body.id, bits: body.bits, user: body.user, target: String(body.target || (body.dry === true ? 'overlay' : 'preview')), ignoreCooldown: !!body.ignoreCooldown, message: String(body.message || '').slice(0, 200) });
      return json(res, 200, { ok: true, ...r });
    } catch (e) { return json(res, 400, { error: e.message }); }
  },
  // Stand genau dieser Probe-Auslösung (Vorgangsnummer aus /api/simulate)
  '/api/simulate/status': async ({ body, res, json, rt }) => {
    const op = rt.engine.trackView(body.op);
    return op ? json(res, 200, { ok: true, ...op }) : json(res, 404, { error: 'Diesen Testlauf gibt es nicht mehr.' });
  },
  '/api/test': async ({ body, res, json, rt }) => {
    const { engine } = rt;
    try { engine.enqueueTest(String(body.id), { dry: body.dry !== false }); return json(res, 200, { ok: true }); }
    catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/action': async ({ body, res, json, cfg, rt, deps }) => {
    const { engine, twitch } = rt;
    const { markCustomDirection } = deps;
    // eine ungültige Aktion lässt sich nicht einschalten - mit dem Grund als Antwort.
    if (body.enabled && rt.actions.byId.get(String(body.id))?.invalid) {
      return json(res, 400, { error: `Diese Aktion ist ungültig und bleibt aus: ${rt.actions.byId.get(String(body.id)).invalid}` });
    }
    setActionEnabled(String(body.id), !!body.enabled, cfg.game.profile);
    markCustomDirection(rt.actions.byId.get(String(body.id)));
    rt.actions = loadActions(cfg.game.profile);
    engine.setActions(rt.actions);
    let warning = null;
    try { await syncOne(twitch, rt.actions, String(body.id)); rt.rewardMap = loadRewardMap(); engine.setRewardMap(rt.rewardMap); }
    catch (e) { warning = explain(e); }
    return json(res, 200, { ok: true, warning });
  },
  '/api/action/update': async ({ body, res, json, cfg, rt, deps }) => {
    const { engine, twitch } = rt;
    const { buildChecked } = deps;
    try {
      const keys = Object.keys(body).filter((k) => k !== 'id');
      if (keys.length === 1 && keys[0] === 'cost') setActionCost(String(body.id), body.cost, cfg.game.profile);
      else updateAction('points', String(body.id), { ...body, built: body.builder ? buildChecked(body.builder, { id: String(body.id), kind: 'points' }).built : undefined }, cfg.game.profile);
    } catch (e) { return json(res, 400, { error: e.message }); }
    rt.actions = loadActions(cfg.game.profile);
    engine.setActions(rt.actions);
    let warning = null;
    try { await syncOne(twitch, rt.actions, String(body.id)); rt.rewardMap = loadRewardMap(); engine.setRewardMap(rt.rewardMap); }
    catch (e) { warning = explain(e); }
    return json(res, 200, { ok: true, warning });
  },
  '/api/action/access': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    // Zugriffsregel einer Aktion ändern.
    try { setActionAccess(String(body.id), body.access, cfg.game.profile); }
    catch (e) { return json(res, 400, { error: e.message }); }
    rt.actions = loadActions(cfg.game.profile);
    engine.setActions(rt.actions);
    return json(res, 200, { ok: true });
  },
  '/api/bits/action/access': async ({ body, res, json, rt }) => {
    const { engine } = rt;
    try { setBitsActionAccess(String(body.id), body.access); }
    catch (e) { return json(res, 400, { error: e.message }); }
    rt.bitsActions = loadBitsActions();
    engine.setBitsActions(rt.bitsActions);
    return json(res, 200, { ok: true });
  },
  '/api/action/add': async ({ body, res, json, cfg, rt, deps }) => {
    const { engine, twitch } = rt;
    const { buildChecked } = deps;
    let created;
    try {
      let builtEffect;
      if (body.builder) builtEffect = buildChecked(body.builder).built; // geprüft wie jeder andere Effekt
      else if (body.game && getProfile(cfg.game.profile).kind === 'mod') builtEffect = gameBuilt(body.game, body.durationMs);
      created = addAction({ ...body, builtEffect }, cfg.game.profile);
    } catch (e) { return json(res, 400, { error: e.message }); }
    rt.actions = loadActions(cfg.game.profile);
    engine.setActions(rt.actions);
    let warning = null;
    try { await syncOne(twitch, rt.actions, created.id); rt.rewardMap = loadRewardMap(); engine.setRewardMap(rt.rewardMap); }
    catch (e) { warning = explain(e); }
    return json(res, 200, { ok: true, id: created.id, warning });
  },
  '/api/action/delete': async ({ body, res, json, cfg, rt }) => {
    const { engine, twitch } = rt;
    // // ERST lokal entfernen (wirft für mitgelieferte/geschützte Aktionen - siehe removeAction()),
    // und NUR wenn das klappt, die Belohnung bei Twitch löschen. Vorher stand das in der
    // falschen Reihenfolge: eine abgelehnte Löschung (z. B. "mitgelieferte Aktion") löschte die
    // Twitch-Belohnung trotzdem schon, bevor der Fehler überhaupt zurückkam - die Aktion blieb
    // lokal bestehen, aber "verwaist" (keine zugehörige Belohnung mehr auf Twitch).
    try { removeAction(String(body.id), cfg.game.profile); }
    catch (e) { return json(res, 400, { error: e.message }); }
    let warning = null;
    try { await deleteRewardFor(twitch, String(body.id)); }
    catch (e) { warning = explain(e); } // Belohnung bei Twitch ggf. nicht löschbar, Aktion lokal trotzdem entfernt
    rt.actions = loadActions(cfg.game.profile);
    engine.setActions(rt.actions);
    rt.rewardMap = loadRewardMap();
    engine.setRewardMap(rt.rewardMap);
    return json(res, 200, { ok: true, warning });
  },
  '/api/bits/action': async ({ body, res, json, rt, deps }) => {
    const { engine } = rt;
    const { markCustomDirection } = deps;
    if (body.enabled && rt.bitsActions.byId.get(String(body.id))?.invalid) {
      return json(res, 400, { error: `Diese Bits-Stufe ist ungültig und bleibt aus: ${rt.bitsActions.byId.get(String(body.id)).invalid}` });
    }
    try { setBitsActionEnabled(String(body.id), !!body.enabled); }
    catch (e) { return json(res, 400, { error: e.message }); }
    markCustomDirection(rt.bitsActions.byId.get(String(body.id)));
    rt.bitsActions = loadBitsActions();
    engine.setBitsActions(rt.bitsActions);
    return json(res, 200, { ok: true });
  },
  '/api/bits/action/update': async ({ body, res, json, rt, deps }) => {
    const { engine } = rt;
    const { buildChecked } = deps;
    try {
      const keys = Object.keys(body).filter((k) => k !== 'id');
      if (keys.length === 1 && keys[0] === 'cost') setBitsActionCost(String(body.id), body.cost);
      else updateAction('bits', String(body.id), { ...body, category: undefined, built: body.builder ? buildChecked(body.builder, { id: String(body.id), kind: 'bits' }).built : undefined });
    } catch (e) { return json(res, 400, { error: e.message }); }
    rt.bitsActions = loadBitsActions();
    engine.setBitsActions(rt.bitsActions);
    return json(res, 200, { ok: true });
  },
  '/api/bits/action/add': async ({ body, res, json, cfg, rt, deps }) => {
    const { engine } = rt;
    const { buildChecked } = deps;
    let created;
    try {
      let builtEffect;
      if (body.builder) builtEffect = buildChecked(body.builder).built; // geprüft wie jeder andere Effekt
      else if (body.game && getProfile(cfg.game.profile).kind === 'mod') builtEffect = gameBuilt(body.game, body.durationMs);
      created = addBitsAction({ ...body, builtEffect });
    } catch (e) { return json(res, 400, { error: e.message }); }
    rt.bitsActions = loadBitsActions();
    engine.setBitsActions(rt.bitsActions);
    return json(res, 200, { ok: true, id: created.id });
  },
  '/api/bits/action/delete': async ({ body, res, json, rt }) => {
    const { engine } = rt;
    try { removeBitsAction(String(body.id)); }
    catch (e) { return json(res, 400, { error: e.message }); }
    rt.bitsActions = loadBitsActions();
    engine.setBitsActions(rt.bitsActions);
    return json(res, 200, { ok: true });
  },
};
