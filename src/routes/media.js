// Routen: KI-Texte und Uploads (YouTube/TikTok, Zusatzmodul). POST /api/ai*, /api/uploads*.
// Jede Route bekommt { body, res, json, cfg, rt, logger, deps } (siehe server.js: routeCtx).
import { applyUploads, applyAi } from '../config.js';
import { setOwnApp } from '../uploads.js';
import { openUrl } from '../util.js';

export const post = {
  '/api/uploads': async ({ body, res, json, cfg, rt }) => {
    try { applyUploads(cfg, body); return json(res, 200, { ok: true, ...rt.uploads.publicState() }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/ai': async ({ body, res, json, cfg, rt }) => {
    try { applyAi(cfg, body); rt.uploads.emit('change'); return json(res, 200, { ok: true, ...rt.ai.publicState() }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/ai/connect': async ({ body, res, json, rt }) => {
    // Anbieter + Schlüssel (+ Adresse/Modell bei "Andere") prüfen und speichern
    try { await rt.ai.connect({ provider: String(body.provider || ''), key: String(body.key || ''), baseUrl: String(body.baseUrl || ''), model: String(body.model || '') }); return json(res, 200, { ok: true, ...rt.ai.publicState() }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/ai/models': async ({ res, json, rt }) => {
    await rt.ai.refreshModels(); return json(res, 200, { ok: true, ...rt.ai.publicState() });
  },
  '/api/ai/remove': async ({ res, json, rt }) => {
    rt.ai.disconnect(); return json(res, 200, { ok: true, ...rt.ai.publicState() });
  },
  '/api/ai/sample': async ({ res, json, rt }) => {
    // Beispiel mit einem erfundenen Moment - zeigt, wie Ton und Sprache klingen.
    const row = { type: 'streak', title: '4 Kills in einer Runde · auf Mirage', users: '', score: 5 };
    try { return json(res, 200, { ok: true, ...(await rt.ai.clipText(row, { material: false })) }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/ai/analyze': async ({ body, res, json, rt }) => {
    try { return json(res, 200, { ok: true, result: await rt.ai.analyze(body.id) }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/ai/apply': async ({ body, res, json, rt }) => {
    try { rt.ai.apply(body.id); return json(res, 200, { ok: true }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/ai/dismiss': async ({ body, res, json, rt }) => {
    try { rt.ai.dismiss(body.id); return json(res, 200, { ok: true }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/ai/stream': async ({ body, res, json, rt }) => {
    try {
      const r = await rt.ai.streamText({ title: String(body.title || ''), category: String(body.category || ''), tags: Array.isArray(body.tags) ? body.tags.slice(0, 10).map(String) : [] });
      return json(res, 200, { ok: true, ...r });
    } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/uploads/login': async ({ body, res, json, rt }) => {
    // Öffnet die Anmeldeseite von Google/TikTok im Browser; die Adresse geht zusätzlich zurück (zum Kopieren).
    try { const r = await rt.uploads.startLogin(String(body.platform)); openUrl(r.url); return json(res, 200, { ok: true, url: r.url }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/uploads/logout': async ({ body, res, json, rt }) => {
    try { await rt.uploads.logout(String(body.platform)); return json(res, 200, { ok: true }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/uploads/app': async ({ body, res, json, rt }) => {
    try { setOwnApp(String(body.platform), body.clientId, body.clientSecret); rt.uploads.emit('change'); return json(res, 200, { ok: true, ...rt.uploads.publicState() }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/uploads/enqueue': async ({ body, res, json, rt }) => {
    try { return json(res, 200, { ok: true, job: rt.uploads.enqueue(body.id, String(body.platform)) }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/uploads/cancel': async ({ body, res, json, rt }) => {
    try { return json(res, 200, { ok: true, job: rt.uploads.cancel(body.id) }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/uploads/retry': async ({ body, res, json, rt }) => {
    try { return json(res, 200, { ok: true, job: rt.uploads.retry(body.id) }); } catch (e) { return json(res, 400, { error: e.message }); }
  },
};
