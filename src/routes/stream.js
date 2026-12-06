// Routen - Stream: Highlights und Clips, Stream-Ereignisse, OBS, Systemaktionen, Stream-Infos, lokale Clips, ffmpeg.
// Aus server.js ausgelagert. Jede Route bekommt { body, res, json, cfg, rt, logger, p, deps } (siehe server.js: routeCtx).
import { applyHighlights, applyLocalClips, applyObs, applyStreamEvents, applySystem } from '../config.js';
import { previewTitles } from '../highlight-titles.js';
import { normalizeCustomTitles } from '../highlights.js';
import { saveObsPassword } from '../obs.js';
import { explain } from '../rewards.js';
import { STREAM_EVENTS } from '../stream-events.js';

export const post = {
  '/api/highlights/settings': async ({ body, res, json, cfg, rt }) => {
    try { applyHighlights(cfg, body); } catch (e) { return json(res, 400, { error: e.message }); }
    rt.highlights.setLocale(cfg.server.locale);
    return json(res, 200, { ok: true, settings: cfg.highlights });
  },
  '/api/events': async ({ body, res, json, cfg, rt }) => {
    let ev;
    try { ev = applyStreamEvents(cfg, body); } catch (e) { return json(res, 400, { error: e.message }); }
    let subs = rt.twitch.eventSubs || {};
    if (rt.twitch.status === 'connected') { try { subs = await rt.twitch.subscribeEvents(); } catch { /* steht im Log */ } }
    return json(res, 200, { ok: true, settings: ev, subs });
  },
  '/api/obs': async ({ body, res, json, cfg, rt }) => {
    try { applyObs(cfg, { enabled: body.enabled, host: body.host, port: body.port }); } catch (e) { return json(res, 400, { error: e.message }); }
    if (typeof body.password === 'string') saveObsPassword(body.password);
    rt.obs.start();
    return json(res, 200, { ok: true, settings: cfg.obs });
  },
  '/api/obs/replay/start': async ({ res, json, rt }) => {
    try { return json(res, 200, { ok: true, replayActive: await rt.obs.startReplay() }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/obs/replay/length': async ({ body, res, json, rt }) => {
    try { return json(res, 200, { ok: true, seconds: await rt.obs.setReplaySeconds(body.seconds) }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/localclips': async ({ body, res, json, cfg }) => {
    try { return json(res, 200, { ok: true, settings: applyLocalClips(cfg, body) }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/ffmpeg/install': async ({ body, res, json, deps }) => {
    const { ffmpegInstaller } = deps;
    // startet im Hintergrund; den Fortschritt liefert GET /api/localclips (ffmpegInstall)
    if (body.remove === true) { try { ffmpegInstaller.remove(); } catch (e) { return json(res, 409, { error: e.message }); } return json(res, 200, { ok: true, ffmpegInstall: ffmpegInstaller.publicState() }); }
    ffmpegInstaller.install();
    return json(res, 200, { ok: true, ffmpegInstall: ffmpegInstaller.publicState() });
  },
  '/api/highlights/short': async ({ body, res, json, rt }) => {
    try { const out = await rt.localClips.makeShort(body.id); return json(res, 200, { ok: true, file: out }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/system': async ({ body, res, json, cfg, rt }) => {
    const { engine } = rt;
    try { applySystem(cfg, body); } catch (e) { return json(res, 400, { error: e.message }); }
    if (!cfg.system.enabled) rt.system.abort('System-Aktionen ausgeschaltet');
    engine.emitState();
    return json(res, 200, { ok: true, settings: cfg.system });
  },
  '/api/system/answer': async ({ body, res, json, rt }) => {
    try { return json(res, 200, { ok: true, result: await rt.system.answer(body.id, body.yes === true) }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/system/abort': async ({ res, json, rt }) => {
    return json(res, 200, { ok: true, aborted: rt.system.abort('im Dashboard abgebrochen') });
  },
  '/api/system/start': async ({ body, res, json, rt }) => {
    try { return json(res, 200, { ok: true, name: rt.system.startProgram(String(body.id), 'Dashboard') }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/events/test': async ({ body, res, json, cfg, rt }) => {
    if (!STREAM_EVENTS.includes(body.kind)) return json(res, 400, { error: 'Unbekanntes Ereignis' });
    const conf = cfg.events[body.kind];
    rt.engine.fx('event', { kind: body.kind, user: 'TEST', amount: Math.max(conf.min, body.kind === 'raid' ? 42 : 1), title: '', test: true });
    if (conf.actionId) { try { rt.engine.enqueueTest(conf.actionId, { dry: true }); } catch (e) { return json(res, 400, { error: e.message }); } }
    return json(res, 200, { ok: true });
  },
  '/api/highlights/preview': async ({ body, res, json, cfg }) => {
    let custom;
    try { custom = body.customTitles !== undefined ? normalizeCustomTitles(body.customTitles) : cfg.highlights.customTitles; } catch (e) { return json(res, 400, { error: e.message }); }
    const tone = ['frech', 'episch', 'trocken'].includes(body.tone) ? body.tone : cfg.highlights.tone;
    return json(res, 200, { titles: previewTitles({ locale: cfg.server.locale, tone, custom }) });
  },
  '/api/highlights/check': async ({ res, json, cfg, rt }) => {
    // Einrichtungs-Check: Rechte, VODs gespeichert?
    const tw = rt.twitch;
    const out = { markers: tw.hasScope('channel:manage:broadcast'), clips: tw.hasScope('clips:edit'), vods: null, live: rt.highlights.streamStart !== null,
      // Für lokale Clips: OBS verbunden und Wiederholungspuffer an? (null = OBS-Verbindung aus)
      obs: rt.obs.status === 'connected' ? { connected: true, replayActive: rt.obs.replayActive } : (cfg.obs.enabled ? { connected: false } : null),
      clipsThisStream: rt.highlights.clipsThisStream, maxClips: cfg.highlights.maxClips };
    try { out.vods = await tw.hasArchives(); } catch (e) { out.vodsError = explain(e); }
    return json(res, 200, out);
  },
  '/api/highlights/clip': async ({ body, res, json, rt }) => {
    // Öffentliche Clip-Adresse nachladen (Twitch braucht nach dem Erstellen ein paar Sekunden).
    const row = rt.highlights.list(1000).find((r) => r.id === Number(body.id));
    if (!row?.clipId) return json(res, 404, { error: 'Zu diesem Highlight gibt es keinen Clip.' });
    try { const c = await rt.twitch.getClip(row.clipId); if (c?.url) rt.db.highlightSet(row.id, { clipUrl: c.url }); return json(res, 200, { ok: true, url: c?.url || null }); }
    catch (e) { return json(res, 502, { error: explain(e) }); }
  },
  '/api/stream/info': async ({ body, res, json, rt, logger, p }) => {
    if (!rt.twitch.hasScope('channel:manage:broadcast')) return json(res, 409, { error: 'Dafür fehlt ein Recht im Twitch-Login - bitte im Highlight-Menü neu anmelden.' });
    const patch = {};
    if (typeof body.title === 'string') { const t = body.title.trim(); if (!t || t.length > 140) return json(res, 400, { error: 'Der Titel braucht 1 bis 140 Zeichen.' }); patch.title = t; }
    if (typeof body.gameId === 'string' && /^\d{1,20}$/.test(body.gameId)) patch.game_id = body.gameId;
    if (Array.isArray(body.tags)) {
      const tags = body.tags.map((x) => String(x).trim()).filter(Boolean);
      if (tags.length > 10 || tags.some((x) => !/^[\p{L}\p{N}]{1,25}$/u.test(x))) return json(res, 400, { error: 'Höchstens 10 Tags, je 1-25 Buchstaben/Ziffern ohne Leerzeichen.' });
      patch.tags = tags;
    }
    if (!Object.keys(patch).length) return json(res, 400, { error: 'Nichts zu ändern.' });
    try { await rt.twitch.updateChannel(patch); logger.info('Stream-Infos bei Twitch geändert.'); return json(res, 200, { ok: true }); }
    catch (e) { return json(res, 502, { error: explain(e) }); }
  },
};
