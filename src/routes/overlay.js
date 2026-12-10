// Routen - Overlay: Aussehen, Fenster, Layout, Vorlagen, eigene Dateien, OBS-Quellen.
// Aus server.js ausgelagert. Jede Route bekommt { body, res, json, cfg, rt, logger, p, deps } (siehe server.js: routeCtx).
import { applyOverlayArrange, applyOverlayConfig, applyOverlayHidden, applyOverlayLayout, applyOverlayStyles, applySavedLayout, removeOverlayAsset, saveConfig, savedLayoutList, setOverlayAsset } from '../config.js';
import { DEFAULT_LAYOUT, PANEL_SIZE, PZ_DEFAULT_LAYOUT, describeOverlay, presetLayout, visibleWindows } from '../overlay-describe.js';
import { applyWindowOpts } from '../overlay-windows.js';

export const get = {
  // Meine Layouts: Namen, Spiel, Zeitpunkt, Anzahl sichtbarer Fenster
  '/api/overlay/saved': async ({ res, json, cfg }) => json(res, 200, { list: savedLayoutList(cfg.overlay) }),
};

export const post = {
  '/api/overlay/saved': async ({ body, res, json, cfg, rt }) => {
    let list;
    try { list = applySavedLayout(cfg, { op: String(body.op || ''), name: body.name, to: body.to }); }
    catch (e) { return json(res, 400, { error: e.message }); }
    if (body.op === 'apply') rt.engine.emitState();
    return json(res, 200, { ok: true, list, overlay: body.op === 'apply' ? describeOverlay(cfg, { base: `http://localhost:${cfg.server.port}`, locale: cfg.server.locale }) : undefined });
  },
  '/api/overlay/asset': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    // Eigene Overlay-Sounds/-Bilder hochladen.
    let meta;
    try { meta = setOverlayAsset(cfg, String(body.kind), { name: body.name, mime: body.mime, dataBase64: body.dataBase64 }); }
    catch (e) { return json(res, 400, { error: e.message }); }
    engine.emitState();
    return json(res, 200, { ok: true, [body.kind === 'sound' ? 'customSound' : 'customImage']: meta });
  },
  '/api/overlay/asset/remove': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    try { removeOverlayAsset(cfg, String(body.kind)); }
    catch (e) { return json(res, 400, { error: e.message }); }
    engine.emitState();
    return json(res, 200, { ok: true });
  },
  '/api/overlay': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    try { applyOverlayConfig(cfg, body); }
    catch (e) { return json(res, 400, { error: e.message }); }
    engine.emitState();
    return json(res, 200, { ok: true });
  },
  '/api/overlay/styles': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    let next;
    try { next = applyOverlayStyles(cfg, { styles: body.styles, customCss: body.customCss }); }
    catch (e) { return json(res, 400, { error: e.message }); }
    engine.emitState();
    return json(res, 200, { ok: true, ...next });
  },
  '/api/overlay/hidden': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    try { applyOverlayHidden(cfg, body.hidden); }
    catch (e) { return json(res, 400, { error: e.message }); }
    engine.emitState();
    return json(res, 200, { ok: true, hidden: cfg.overlay.hidden });
  },
  '/api/overlay/arrange': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    let pd = null;
    try {
      if (body.preset !== undefined) pd = presetLayout(body.preset, cfg.game.profile === 'pz' ? 'pz' : 'cs2');
      applyOverlayArrange(cfg, body, pd);
    } catch (e) { return json(res, 400, { error: e.message }); }
    engine.emitState();
    return json(res, 200, { ok: true, overlay: describeOverlay(cfg, { base: `http://localhost:${cfg.server.port}`, locale: cfg.server.locale }) });
  },
  '/api/overlay/window': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    // Einstellungen eines Fensters (Verlauf, Zomboid-Statistik, Effekt-Banner) - Dashboard-Reiter „Fenster“
    let r;
    try { r = applyWindowOpts(cfg.overlay, String(body.id || ''), body.set || {}); } catch (e) { return json(res, 400, { error: e.message }); }
    saveConfig(cfg); engine.emitState();
    return json(res, 200, { ok: true, id: body.id, settings: r });
  },
  '/api/overlay/demo': async ({ body, res, json, rt }) => {
    const { engine } = rt;
    const until = engine.setOverlayDemo(!!body.on, Number(body.minutes) || 10);
    return json(res, 200, { ok: true, until });
  },
  '/api/obs/overlay-sources': async ({ body, res, json, cfg, rt }) => {
    // Browser-Quellen fürs Overlay in OBS anlegen oder aktualisieren - nur auf ausdrücklichen Klick/Aufruf
    const mode = body.mode === 'split' ? 'split' : 'single';
    try {
      const base = `http://localhost:${cfg.server.port}`;
      const game = cfg.game.profile === 'pz' ? 'pz' : 'cs2';
      const defs = game === 'pz' ? PZ_DEFAULT_LAYOUT : DEFAULT_LAYOUT;
      const list = mode === 'single'
        ? [{ name: 'ChaosCore Overlay', url: `${base}/overlay`, w: 1920, h: 1080, x: 0, y: 0 }]
        : visibleWindows(cfg.overlay).map((id) => {
          const pos = cfg.overlay.layout?.[id] || defs[id]; const k = pos.scale || 1; const [w, h] = PANEL_SIZE[id];
          return { name: `ChaosCore ${id}`, url: `${base}/overlay?only=${id}`, w: Math.round(w * k) + 24, h: Math.round(h * k) + 24, x: Math.round(pos.x * 19.2), y: Math.round(pos.y * 10.8) };
        });
      const done = await rt.obs.ensureBrowserSources(typeof body.scene === 'string' ? body.scene : null, list);
      return json(res, 200, { ok: true, mode, ...done });
    } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/overlay/layout': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    try { applyOverlayLayout(cfg, body.layout); }
    catch (e) { return json(res, 400, { error: e.message }); }
    engine.emitState();
    return json(res, 200, { ok: true });
  },
};
