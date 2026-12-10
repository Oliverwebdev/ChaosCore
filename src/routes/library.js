// Routen: Effekt-Bibliothek (Landkarte), Aufstellungen mit Rotation, Tauschvorschlag.
// GET /api/library; POST /api/lineup/save, /api/lineup/delete, /api/lineup/preview, /api/lineup/apply.
// Regeln (Alle → Gruppe → Effekt): GET /api/rules; POST /api/rules/group, /api/rules/bulk, /api/rules/undo.
import { loadActions, loadBitsActions, loadRewardMap, patchActions, setActionsEnabled, setBitsActionsEnabled, setCategoryRules } from '../config.js';
import { MAX_UNDO, effectiveRules, normalizeChange, normalizeScope, previewBulk } from '../rules.js';
import { syncOne, explain } from '../rewards.js';
import { MAX_LINEUPS, TWITCH_LIMIT, libraryMap, lineupDiff, normalizeLineup, pickRotation, swapSuggestions, effectKind } from '../library.js';
// Wirkungsart eines Kanalpunkte-Effekts (für "Mischung halten" bei der Rotation)
const kindOfIn = (rt) => (id) => { const a = rt.actions?.byId?.get(id); return a ? effectKind(a) : null; };

const KEY = 'lineups';
const lineups = (rt) => (rt.db?.kvGet?.(KEY, []) || []).filter((l) => l && l.id);
const saveLineups = (rt, list) => rt.db?.kvSet?.(KEY, list.slice(0, MAX_LINEUPS));
const usageMap = (rt) => Object.fromEntries((rt.db?.perAction?.() || []).map((r) => [r.id, r.done || 0]));
const isLive = (rt) => rt.highlights?.streamStart != null;

export const get = {
  '/api/library': async ({ res, json, cfg, rt }) => {
    const usage = usageMap(rt);
    const map = libraryMap(rt.actions?.list || [], rt.bitsActions?.list || [], { locale: cfg.server?.locale, usage });
    return json(res, 200, { ...map, lineups: lineups(rt), swap: swapSuggestions(rt.actions?.list || [], usage), live: isLive(rt) });
  },
};

const UNDO_KEY = 'rulesUndo';
// Nach einer Regeländerung: Aktionen neu laden und geänderte eingeschaltete Belohnungen auf Twitch nachziehen
async function resync(rt, cfg, ids) {
  rt.actions = loadActions(cfg.game.profile); rt.engine.setActions(rt.actions);
  const warnings = [];
  for (const id of ids) {
    if (!rt.actions.byId.get(id)?.enabled) continue;
    try { await syncOne(rt.twitch, rt.actions, id); } catch (e) { warnings.push(`${rt.actions.byId.get(id)?.title || id}: ${explain(e)}`); }
  }
  rt.engine.emitState();
  return warnings;
}
const rulesState = (rt) => ({
  categories: rt.actions?.categories || {},
  effects: effectiveRules(rt.actions?.list || [], rt.actions?.categories || {}),
  undo: (rt.db?.kvGet?.(UNDO_KEY, []) || []).map((u) => ({ at: u.at, label: u.label, count: Object.keys(u.before || {}).length || (u.group ? 1 : 0) })),
});

get['/api/rules'] = async ({ res, json, rt }) => json(res, 200, rulesState(rt));

export const post = {
  '/api/rules/group': async ({ body, res, json, cfg, rt, logger }) => {
    const cat = String(body.category || '');
    let before;
    try { before = setCategoryRules(cat, { cooldownSec: body.cooldownSec === '' ? undefined : body.cooldownSec, perUser: body.perUser === '' ? undefined : body.perUser }, cfg.game.profile); }
    catch (e) { return json(res, 400, { error: e.message }); }
    const undo = rt.db?.kvGet?.(UNDO_KEY, []) || [];
    undo.unshift({ at: Date.now(), label: `Gruppe ${cat}`, group: { category: cat, ...before } });
    rt.db?.kvSet?.(UNDO_KEY, undo.slice(0, MAX_UNDO));
    const ids = (rt.actions?.list || []).filter((a) => a.category === cat && a.cooldownSec == null).map((a) => a.id);
    const warnings = await resync(rt, cfg, (rt.actions?.list || []).filter((a) => a.category === cat).map((a) => a.id));
    logger.info(`Regeln: Gruppe „${cat}“ geändert (${ids.length} Effekte erben den Wert).`);
    return json(res, 200, { ok: true, warnings, ...rulesState(rt) });
  },
  '/api/rules/bulk': async ({ body, res, json, cfg, rt, logger }) => {
    // dry: true = nur Vorschau. Sonst anwenden und den alten Stand für Rückgängig merken.
    let scope, change;
    try { scope = normalizeScope(body.scope || {}); change = normalizeChange(body.change || {}); } catch (e) { return json(res, 400, { error: e.message }); }
    const pv = previewBulk(rt.actions?.list || [], rt.actions?.categories || {}, scope, change);
    if (body.dry !== false) return json(res, 200, { ok: true, dry: true, ...pv });
    const patches = Object.fromEntries(pv.rows.filter((r) => r.changed).map((r) => [r.id, { cost: r.after.cost, cooldownSec: r.after.cooldownSec }]));
    if (!Object.keys(patches).length) return json(res, 200, { ok: true, ...pv, warnings: [] });
    const before = patchActions(patches, cfg.game.profile);
    const undo = rt.db?.kvGet?.(UNDO_KEY, []) || [];
    const label = String(body.label || 'Sammeländerung').slice(0, 60);
    undo.unshift({ at: Date.now(), label, before });
    rt.db?.kvSet?.(UNDO_KEY, undo.slice(0, MAX_UNDO));
    const warnings = await resync(rt, cfg, Object.keys(patches));
    logger.info(`Regeln: ${label} – ${Object.keys(patches).length} Effekte geändert.`);
    return json(res, 200, { ok: true, ...pv, warnings, ...rulesState(rt) });
  },
  '/api/rules/undo': async ({ res, json, cfg, rt, logger }) => {
    const undo = rt.db?.kvGet?.(UNDO_KEY, []) || [];
    const last = undo.shift();
    if (!last) return json(res, 409, { error: 'Nichts zum Rückgängigmachen' });
    let ids = [];
    try {
      if (last.group) {
        setCategoryRules(last.group.category, { cooldownSec: last.group.cooldownSec, perUser: last.group.perUser }, cfg.game.profile);
        ids = (rt.actions?.list || []).filter((a) => a.category === last.group.category).map((a) => a.id);
      } else {
        patchActions(last.before, cfg.game.profile);
        ids = Object.keys(last.before);
      }
    } catch (e) { return json(res, 400, { error: e.message }); }
    rt.db?.kvSet?.(UNDO_KEY, undo);
    const warnings = await resync(rt, cfg, ids);
    logger.info(`Regeln: „${last.label}“ rückgängig gemacht.`);
    return json(res, 200, { ok: true, undone: last.label, warnings, ...rulesState(rt) });
  },
  '/api/lineup/save': async ({ body, res, json, rt }) => {
    // Aus der aktuellen Auswahl (from: 'current') oder mit ausdrücklichen Listen; gleiche Id = überschreiben
    const list = lineups(rt);
    const cur = body.from === 'current';
    let lu;
    try {
      lu = normalizeLineup({
        ...body,
        points: cur ? (rt.actions?.list || []).filter((a) => a.enabled && a.effect && !a.hardcore).map((a) => a.id) : body.points,
        bits: cur ? (rt.bitsActions?.list || []).filter((a) => a.enabled && a.effect && !a.hardcore).map((a) => a.id) : body.bits,
      });
    } catch (e) { return json(res, 400, { error: e.message }); }
    const i = list.findIndex((l) => l.id === lu.id);
    if (i < 0 && list.length >= MAX_LINEUPS) return json(res, 400, { error: `Höchstens ${MAX_LINEUPS} Aufstellungen` });
    if (i >= 0) list[i] = lu; else list.unshift(lu);
    saveLineups(rt, list);
    return json(res, 200, { ok: true, lineup: lu, lineups: list });
  },
  '/api/lineup/delete': async ({ body, res, json, rt }) => {
    const list = lineups(rt).filter((l) => l.id !== body.id);
    saveLineups(rt, list);
    return json(res, 200, { ok: true, lineups: list });
  },
  '/api/lineup/preview': async ({ body, res, json, rt }) => {
    const lu = lineups(rt).find((l) => l.id === body.id);
    if (!lu) return json(res, 404, { error: 'Unbekannte Aufstellung' });
    const picked = pickRotation(lu, Math.random, kindOfIn(rt));
    return json(res, 200, { ok: true, lineup: lu, diff: lineupDiff(lu, rt.actions?.list, rt.bitsActions?.list, picked) });
  },
  '/api/lineup/apply': async ({ body, res, json, cfg, rt, logger, deps }) => {
    // Nur vor dem Stream: während des Livestreams würden Belohnungen unter den Zuschauern verschwinden
    if (isLive(rt) && body.force !== true) return json(res, 409, { error: 'Du bist live – Aufstellungen werden nur vor dem Stream gewechselt.' });
    const list = lineups(rt);
    const lu = list.find((l) => l.id === body.id);
    if (!lu) return json(res, 404, { error: 'Unbekannte Aufstellung' });
    // Die Vorschau zeigt eine Ziehung; die wird übernommen, damit angewendet wird, was der Streamer gesehen hat
    const picked = Array.isArray(body.picked) ? body.picked.filter((id) => lu.pool.includes(id)).slice(0, lu.rotate) : pickRotation(lu, Math.random, kindOfIn(rt));
    const diff = lineupDiff(lu, rt.actions?.list, rt.bitsActions?.list, picked);
    const wantOn = (rt.actions?.list || []).filter((a) => (a.enabled && !diff.points.off.includes(a.id)) || diff.points.on.includes(a.id)).length;
    // Fremde Belohnungen zählen mit: was nicht von ChaosCore ist, belegt trotzdem einen der 50 Plätze
    let outside = 0;
    try { const all = await rt.twitch?.listAllRewards?.(); if (Array.isArray(all)) { const mine = new Set(Object.keys(loadRewardMap())); outside = all.filter((r) => !mine.has(r.id)).length; } } catch { /* offline: nur eigene zählen */ }
    if (wantOn + outside > TWITCH_LIMIT) return json(res, 400, { error: `Zu viele Kanalpunkte-Effekte: ${wantOn} + ${outside} fremde Belohnungen, Twitch erlaubt ${TWITCH_LIMIT}.` });
    const changes = Object.fromEntries([...diff.points.off.map((id) => [id, false]), ...diff.points.on.map((id) => [id, true])]);
    const changed = setActionsEnabled(changes, cfg.game.profile);
    const bitsChanged = setBitsActionsEnabled(Object.fromEntries([...diff.bits.off.map((id) => [id, false]), ...diff.bits.on.map((id) => [id, true])]));
    rt.actions = loadActions(cfg.game.profile); rt.engine.setActions(rt.actions);
    rt.bitsActions = loadBitsActions(); rt.engine.setBitsActions(rt.bitsActions);
    for (const id of [...changed, ...bitsChanged]) deps.markCustomDirection?.((rt.actions.byId.get(id) || rt.bitsActions.byId.get(id)));
    // Twitch: erst löschen (macht Plätze frei), dann anlegen
    const warnings = [];
    for (const id of [...diff.points.off, ...diff.points.on].filter((x) => changed.includes(x))) {
      try { await syncOne(rt.twitch, rt.actions, id); } catch (e) { warnings.push(`${rt.actions.byId.get(id)?.title || id}: ${explain(e)}`); }
    }
    rt.rewardMap = loadRewardMap(); rt.engine.setRewardMap(rt.rewardMap);
    lu.lastPicked = picked; lu.appliedAt = Date.now();
    saveLineups(rt, list);
    logger.info(`Aufstellung „${lu.name}“ angewendet: ${diff.points.on.length} Effekte an, ${diff.points.off.length} aus, Bits ${diff.bits.on.length} an / ${diff.bits.off.length} aus${picked.length ? `, ${picked.length} aus der Rotation` : ''}.`);
    rt.engine.emitState();
    return json(res, 200, { ok: true, diff, warnings, lineup: lu });
  },
};
