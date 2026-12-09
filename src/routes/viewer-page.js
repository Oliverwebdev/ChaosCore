// Routen - Zuschauer-Seite (viewer-page.js): Vorschau/Export als HTML, Text fürs Twitch-Panel, Einstellungen.
// GET /api/viewer-page; POST /api/viewer-page/settings { url, moments, names }.
import { saveConfig } from '../config.js';
import { BITS_MENU_TEMPLATES } from '../bits-menu.js';
import { describeAction } from '../effect-builder.js';
import { getProfile } from '../games/index.js';
import { buildViewerPage, normalizeViewerPage, panelText, viewerData } from '../viewer-page.js';

const MOMENTS_MAX = 3;
const MOMENT_MIN_LIFT = 2; // nur Momente, bei denen der Chat deutlich lebhafter war

// Stärkste Momente des letzten Streams (Moment-Wertung, moments.js)
function lastMoments(rt, cfg) {
  const db = rt.db;
  if (!cfg.viewerPage.moments || !db?.sessionList) return [];
  const s = db.sessionList(1)[0];
  if (!s) return [];
  const m = db.kvGet(`moments_${s.id}`, {}) || {};
  const titles = new Map([...(rt.actions?.list || []), ...(rt.bitsActions?.list || [])].map((a) => [a.id, a.title]));
  return db.sessionRows(s.id).filter((r) => r.status === 'done' && m[r.id]?.l >= MOMENT_MIN_LIFT)
    .sort((a, b) => m[b.id].l - m[a.id].l).slice(0, MOMENTS_MAX)
    .map((r) => ({ title: titles.get(r.actionId) || r.actionId, user: cfg.viewerPage.names ? r.user : null }));
}

function build(cfg, rt) {
  const locale = cfg.server?.locale === 'en' ? 'en' : 'de';
  const c = cfg.commands || {};
  const data = viewerData({
    actions: rt.actions?.list || [], bitsActions: rt.bitsActions?.list || [], categories: rt.actions?.categories || {},
    menu: cfg.bitsMenu, menuTitles: Object.fromEntries(Object.entries(BITS_MENU_TEMPLATES).map(([id, tpl]) => [id, locale === 'en' ? tpl.title_en || tpl.title : tpl.title])),
    commands: { how: c.names?.how, effects: c.names?.effects, effect: c.names?.effect },
    moments: lastMoments(rt, cfg), locale, describe: (a) => describeAction(a, locale),
  });
  const game = getProfile(cfg.game.profile).name;
  return {
    html: buildViewerPage(data, { channel: cfg.twitch?.login || '', game, locale, accent: cfg.overlay?.accent, chatCommands: !!cfg.chat?.enabled }),
    panel: panelText(data, { game, url: cfg.viewerPage.url, locale }),
    counts: { all: data.all.length, help: data.help.length, harm: data.harm.length, bits: data.bits.length, menu: data.menu?.items.length || 0, moments: data.moments.length },
  };
}

export const get = {
  '/api/viewer-page': async ({ res, json, cfg, rt }) => json(res, 200, { settings: cfg.viewerPage, chat: !!cfg.chat?.enabled, ...build(cfg, rt) }),
};

export const post = {
  '/api/viewer-page/settings': async ({ body, res, json, cfg, rt }) => {
    try { cfg.viewerPage = normalizeViewerPage({ ...cfg.viewerPage, ...(body || {}) }); }
    catch (e) { return json(res, 400, { error: e.message }); }
    saveConfig(cfg);
    return json(res, 200, { ok: true, settings: cfg.viewerPage, chat: !!cfg.chat?.enabled, ...build(cfg, rt) });
  },
};
