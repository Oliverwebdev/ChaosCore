// Routen: Spielwerte (HUD), Simulator und Bereichs-Schalter.
// Jede Route bekommt { body, res, json, cfg, rt, logger, deps } (siehe server.js: routeCtx).
import { saveConfig } from '../config.js';
import { normalizeCommands } from '../chat-commands.js';
import { FEATURES, normalizeAutoPause, normalizeFeatures } from '../features.js';
import { getProfile } from '../games/index.js';
import { HUD_FIELDS, applyHud } from '../hud-config.js';
import { AUTO_COMMANDS } from '../chat-commands.js';
import { normalizeChatBox, normalizeInfo, normalizeViewerStyle } from '../overlay-extras.js';

const simState = (cfg, rt) => ({
  available: getProfile(cfg.game.profile).kind === 'mod', on: !!rt.gameLink?.sim,
  calls: rt.gameLink?.sim ? rt.gameLink.calls.slice(-10).map((c) => ({ cmd: c.cmd, user: c.user, at: c.at })) : [],
});

// Bereit für den Stream? Kurze Prüfliste aus dem, was ChaosCore ohnehin weiß (keine Twitch-Aufrufe).
// ok: true = gut, false = bitte ansehen, null = nur zur Info. go: wohin im Dashboard (Bereich/Reiter).
export function readiness(cfg, rt, overlays = 0, gsi = null) {
  const out = [];
  const add = (id, ok, text, go = null) => out.push({ id, ok, text, go });
  const tw = rt.twitch?.status;
  add('twitch', tw === 'connected', tw === 'connected' ? 'Twitch verbunden' : 'Twitch nicht verbunden', 'system');
  const kind = getProfile(cfg.game.profile).kind;
  if (kind === 'mod') {
    const st = rt.gameLink?.status?.() || {};
    if (rt.gameLink?.sim) add('game', false, 'Der Simulator läuft – für den Stream ausschalten', 'effects:try');
    else add('game', !!(st.connected && st.alive), st.connected ? (st.alive ? 'Project Zomboid verbunden, Figur lebt' : 'Project Zomboid läuft, aber kein Spielstand geladen') : 'Project Zomboid nicht verbunden', 'effects:prep');
    if (st.missing?.length) add('items', false, `${st.missing.length} Gegenstände fehlen in deiner Spielversion`, 'effects:prep');
  } else {
    const g = gsi?.get?.() || {};
    add('game', !!g.connected, g.connected ? 'Spiel verbunden' : 'Spiel nicht verbunden', 'settings:games');
  }
  const on = (rt.actions?.list || []).filter((a) => a.enabled).length;
  add('effects', on > 0 && on <= 50, on ? `${on} Kanalpunkte-Effekte eingeschaltet` : 'Kein Effekt eingeschaltet', 'effects:library');
  if (rt.streamCheck && kind === 'mod') {
    const sm = rt.streamCheck.overview().sum;
    if (sm.fail) add('tests', false, `${sm.fail} Effekte haben den Test nicht bestanden`, 'effects:prep');
    else add('tests', sm.open === 0 ? true : null, sm.open ? `${sm.open} Effekte noch nicht geprüft` : 'Alle Effekte geprüft', 'effects:prep');
  }
  add('overlay', overlays > 0 ? true : null, overlays > 0 ? `Overlay ist offen (${overlays}×)` : 'Overlay ist nirgends offen – in OBS als Browserquelle hinzufügen', 'overlay:layout');
  if (kind === 'mod') add('autopause', cfg.features?.autoPause !== false ? true : null, cfg.features?.autoPause !== false ? 'Auto-Pause schützt bei Spielabsturz' : 'Auto-Pause ist aus', 'settings:areas');
  if (rt.engine?.paused) add('paused', false, 'ChaosCore ist pausiert', 'live');
  if (rt.resources) { const r = rt.resources.publicState(); add('resources', r.level === 'ok' ? null : false, `ChaosCore braucht ${String(r.cpuPct).replace('.', ',')} % CPU und ${r.rssMb} MB Speicher`, null); }
  return out;
}

export const get = {
  '/api/cockpit': async ({ res, json, cfg, rt, deps }) => json(res, 200, {
    ready: readiness(cfg, rt, deps.overlayClients?.() || 0, deps.gsi),
    chatters: rt.chatters ? rt.chatters.list() : { count: 0, newCount: 0, list: [] },
    live: { stream: !!rt.stats?.streamLive, since: rt.highlights?.streamStart ?? null },
  }),
  '/api/hud': async ({ res, json, cfg, rt }) => json(res, 200, {
    hud: rt.gameLink?.hud || null, sim: !!rt.gameLink?.sim, save: rt.gameLink?.status?.()?.save || '', on: cfg.features.hud !== false, config: cfg.overlay.hud,
    fields: Object.entries(HUD_FIELDS).map(([id, f]) => ({ id, label: cfg.server.locale === 'en' ? f.labelEn : f.label, def: f.def })),
  }),
  '/api/sim': async ({ res, json, cfg, rt }) => json(res, 200, simState(cfg, rt)),
  '/api/overlay/extras': async ({ res, json, cfg, rt }) => json(res, 200, { info: cfg.overlay.info, chatBox: cfg.overlay.chatBox, viewerStyle: cfg.overlay.viewerStyle, vstyle: rt.engine.viewerStyleState() }),
  '/api/commands': async ({ res, json, cfg, rt }) => json(res, 200, {
    commands: cfg.commands, modLog: rt.engine.modLog || [],
    list: Object.entries(AUTO_COMMANDS).map(([id, c]) => ({ id, de: c.de, en: c.en, label: cfg.server.locale === 'en' ? c.labelEn : c.label })),
  }),
  '/api/features': async ({ res, json, cfg }) => json(res, 200, {
    features: cfg.features, list: Object.entries(FEATURES).map(([id, f]) => ({ id, label: cfg.server.locale === 'en' ? f.labelEn : f.label, def: f.def })),
  }),
};

export const post = {
  // Simulator an/aus: ersetzt die Spielverbindung (nur Spiele mit eigener Mod)
  '/api/sim': async ({ body, res, json, cfg, rt, logger }) => {
    if (getProfile(cfg.game.profile).kind !== 'mod') return json(res, 409, { error: 'Den Simulator gibt es nur für Spiele mit ChaosCore-Mod (Project Zomboid).' });
    const on = !!body.on;
    if (rt.sim !== on) {
      rt.sim = on;
      rt.applyGameLink();
      logger.info(on ? 'Simulator gestartet: erfundenes Spiel, echte Einlösungen werden erstattet.' : 'Simulator beendet.');
    }
    if (on && body.reset) rt.gameLink?.reset?.();
    if (on && body.paused !== undefined) rt.gameLink?.setPaused?.(!!body.paused);
    if (on && body.scene !== undefined) {
      if (!rt.gameLink?.scene) return json(res, 409, { error: 'Simulator läuft nicht.' });
      try { rt.gameLink.scene(String(body.scene)); } catch (e) { return json(res, 400, { error: e.message }); }
    }
    rt.engine.emitState();
    return json(res, 200, { ok: true, ...simState(cfg, rt) });
  },
  // Spieler-HUD einstellen: Ebene je Feld, Schwellen, Momente, Karten, Look
  '/api/hud/config': async ({ body, res, json, cfg, rt }) => {
    try { cfg.overlay.hud = applyHud(cfg.overlay.hud, body.set || {}); } catch (e) { return json(res, 400, { error: e.message }); }
    saveConfig(cfg); rt.engine.emitState();
    return json(res, 200, { ok: true, config: cfg.overlay.hud });
  },
  // Karte auf Abruf im Overlay zeigen (Dashboard-Knopf; im Chat !figur / !akte)
  '/api/hud/card': async ({ body, res, json, rt }) => {
    const kind = ['figure', 'file'].includes(body.kind) ? body.kind : null;
    if (!kind) return json(res, 400, { error: 'kind muss figure oder file sein' });
    rt.engine.fx('hud_card', { kind, user: 'Streamer' });
    return json(res, 200, { ok: true });
  },
  // Auto-Pause: Wartezeit, bevor die Belohnungen pausiert werden
  '/api/autopause': async ({ body, res, json, cfg, rt }) => {
    cfg.autoPause = normalizeAutoPause({ ...cfg.autoPause, ...body });
    saveConfig(cfg); rt.engine.emitState();
    return json(res, 200, { ok: true, ...rt.autoPause.publicState() });
  },
  // Info-Banner, Chat im Overlay, Zuschauer-Stil
  '/api/overlay/extras': async ({ body, res, json, cfg, rt }) => {
    if (body.info) cfg.overlay.info = normalizeInfo({ ...cfg.overlay.info, ...body.info });
    if (body.chatBox) cfg.overlay.chatBox = normalizeChatBox({ ...cfg.overlay.chatBox, ...body.chatBox });
    if (body.viewerStyle) cfg.overlay.viewerStyle = normalizeViewerStyle({ ...cfg.overlay.viewerStyle, ...body.viewerStyle });
    saveConfig(cfg);
    if (body.showInfo) rt.engine.fx('info_banner', { by: 'Streamer' });
    if (body.resetStyle) { rt.engine.vstyle = null; rt.engine.fx('overlay_reset', { by: 'Streamer' }); }
    rt.engine.emitState();
    return json(res, 200, { ok: true, info: cfg.overlay.info, chatBox: cfg.overlay.chatBox, viewerStyle: cfg.overlay.viewerStyle });
  },
  // Automatische Chatbefehle und Moderatorrechte
  '/api/commands': async ({ body, res, json, cfg, rt }) => {
    const set = body.set && typeof body.set === 'object' ? body.set : {};
    cfg.commands = normalizeCommands({ ...cfg.commands, ...set, enabled: { ...cfg.commands.enabled, ...(set.enabled || {}) }, names: { ...cfg.commands.names, ...(set.names || {}) }, mods: { ...cfg.commands.mods, ...(set.mods || {}) } });
    saveConfig(cfg); rt.engine.emitState();
    return json(res, 200, { ok: true, commands: cfg.commands });
  },
  '/api/features': async ({ body, res, json, cfg, rt }) => {
    const set = body.set && typeof body.set === 'object' ? body.set : {};
    for (const k of Object.keys(set)) if (!FEATURES[k]) return json(res, 400, { error: `Unbekannter Bereich: ${k}` });
    cfg.features = normalizeFeatures({ ...cfg.features, ...set });
    // Bereiche mit eigenem Overlay-Fenster: ein Schalter für beides (Daten und Sichtbarkeit im Overlay)
    for (const [feat, panel] of [['hud', 'hud'], ['chatOverlay', 'chatbox']]) {
      if (set[feat] === true && !cfg.overlay.optIn.includes(panel)) cfg.overlay.optIn = [...cfg.overlay.optIn, panel];
      if (set[feat] === false) cfg.overlay.optIn = cfg.overlay.optIn.filter((x) => x !== panel);
    }
    saveConfig(cfg);
    rt.applyGameLink?.(); // HUD an/aus an die Mod weitergeben
    rt.engine.emitState();
    return json(res, 200, { ok: true, features: cfg.features });
  },
};
