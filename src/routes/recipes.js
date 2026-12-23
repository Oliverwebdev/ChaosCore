// Routen - Stream-Rezepte (recipes.js): mitgelieferte und eigene Rezepte, Vorschau, Anwenden, ein Schritt zurück.
// GET /api/recipes; POST /api/recipes/preview {id}, /api/recipes/apply {id}, /api/recipes/save {name},
// /api/recipes/delete {id}, /api/recipes/undo.
import { applyAutoIdle, applyCommunityGoal, applyFactions, applyPz, applyQueuePolicy } from '../config.js';
import { MAX_OWN, cleanSet, gameOf, leverPatches, localizedBuiltin, matchingRecipe, ownFromCurrent, readLevers, recipeChanges } from '../recipes.js';

const OWN_KEY = 'recipes';
const UNDO_KEY = 'recipeUndo';
const BACKUP_GAP_MS = 6 * 3600 * 1000; // höchstens eine Sicherung alle 6 Stunden (Sicherungen sind auf 10 begrenzt)

const own = (rt) => (rt.db?.kvGet?.(OWN_KEY, []) || []).filter((r) => r && r.id && r.set);
const all = (cfg, rt) => [...localizedBuiltin(gameOf(cfg), cfg.server?.locale), ...own(rt).filter((r) => r.game === gameOf(cfg))];
const find = (cfg, rt, id) => all(cfg, rt).find((r) => r.id === String(id || ''));

// Hinweise, die ein Rezept nicht selbst lösen kann (ehrlich statt still wirkungslos)
function notes(cfg, set, locale) {
  const en = locale === 'en';
  const out = [];
  if (set.autoIdle && !(cfg.autoIdle?.whitelist || []).length) out.push(en ? 'Auto-alive still needs setting up: choose the effects it may trigger under Settings → Automation. Until then it does nothing.' : 'Auto-Lebendig ist noch einzurichten: Wähle unter Einstellungen → Automatik, welche Effekte es auslösen darf. Bis dahin passiert nichts.');
  if (set.goalKind === 'tug' && !cfg.factions?.enabled && set.factions !== true) out.push(en ? 'Tug of war counts help and chaos effects; it works best with helpers on.' : 'Tauziehen zählt Hilfe- und Chaos-Effekte; am besten mit Helfern an.');
  return out;
}

function state(cfg, rt) {
  const list = all(cfg, rt);
  const undo = rt.db?.kvGet?.(UNDO_KEY, null);
  return {
    game: gameOf(cfg), current: readLevers(cfg), active: matchingRecipe(cfg, list), recipes: list, maxOwn: MAX_OWN,
    undo: undo && undo.game === gameOf(cfg) ? { at: undo.at, name: undo.name } : null,
  };
}

// Änderungen über die geprüften Setter anwenden; danach Engine aktualisieren
function applyChanges(cfg, rt, changes) {
  const p = leverPatches(changes);
  if (p.pz) { applyPz(cfg, p.pz); rt.applyGameLink?.(); }
  if (p.factions) applyFactions(cfg, p.factions);
  if (p.goal) {
    applyCommunityGoal(cfg, p.goal);
    if (p.goal.kind !== undefined) { rt.engine.goalRun = null; rt.engine.chaos = 0; rt.engine.goalIdx = 0; } // neue Ziel-Art: von vorn
  }
  if (p.queue) { applyQueuePolicy(cfg, p.queue); rt.engine.arrange?.(); }
  if (p.autoIdle) applyAutoIdle(cfg, { ...cfg.autoIdle, ...p.autoIdle });
  rt.engine.emitState?.();
}

export const get = {
  '/api/recipes': async ({ res, json, cfg, rt }) => json(res, 200, state(cfg, rt)),
};

export const post = {
  '/api/recipes/preview': async ({ body, res, json, cfg, rt }) => {
    const r = find(cfg, rt, body?.id);
    if (!r) return json(res, 404, { error: 'Rezept nicht gefunden.' });
    let set;
    try { set = cleanSet(r.set, gameOf(cfg)); } catch (e) { return json(res, 400, { error: e.message }); }
    return json(res, 200, { id: r.id, changes: recipeChanges(cfg, set), notes: notes(cfg, set, cfg.server?.locale) });
  },
  '/api/recipes/apply': async ({ body, res, json, cfg, rt, logger }) => {
    const r = find(cfg, rt, body?.id);
    if (!r) return json(res, 404, { error: 'Rezept nicht gefunden.' });
    let set;
    try { set = cleanSet(r.set, gameOf(cfg)); } catch (e) { return json(res, 400, { error: e.message }); }
    const changes = recipeChanges(cfg, set);
    if (!changes.length) return json(res, 200, { ok: true, changes: [], ...state(cfg, rt) });
    const before = readLevers(cfg);
    if (set.goalKind === 'sprint' && before.goalWindowMin === undefined) before.goalWindowMin = cfg.communityGoal?.windowMin || 10;
    rt.safetyBackup?.('recipe', { minAgeMs: BACKUP_GAP_MS, note: String(r.name).slice(0, 60) });
    rt.db?.kvSet?.(UNDO_KEY, { game: gameOf(cfg), at: Date.now(), name: r.name, set: before }); // vorher merken, auch falls unten etwas scheitert
    try { applyChanges(cfg, rt, changes); }
    catch (e) { return json(res, 400, { error: e.message }); }
    logger?.info?.(`Stream-Rezept "${r.name}" angewendet (${changes.map((c) => c.key).join(', ')}).`);
    return json(res, 200, { ok: true, changes, notes: notes(cfg, set, cfg.server?.locale), ...state(cfg, rt) });
  },
  '/api/recipes/undo': async ({ res, json, cfg, rt, logger }) => {
    const u = rt.db?.kvGet?.(UNDO_KEY, null);
    if (!u || u.game !== gameOf(cfg)) return json(res, 409, { error: 'Nichts zum Zurücknehmen.' });
    let changes;
    try { changes = recipeChanges(cfg, cleanSet(u.set, gameOf(cfg))); applyChanges(cfg, rt, changes); }
    catch (e) { return json(res, 400, { error: e.message }); }
    rt.db?.kvSet?.(UNDO_KEY, null);
    logger?.info?.(`Stream-Rezept "${u.name}" zurückgenommen.`);
    return json(res, 200, { ok: true, changes, ...state(cfg, rt) });
  },
  '/api/recipes/save': async ({ body, res, json, cfg, rt }) => {
    const list = own(rt);
    if (list.length >= MAX_OWN) return json(res, 400, { error: `Höchstens ${MAX_OWN} eigene Rezepte. Lösche zuerst eins.` });
    let r;
    try { r = ownFromCurrent(cfg, body?.name); } catch (e) { return json(res, 400, { error: e.message }); }
    if (list.some((x) => x.game === r.game && x.name.toLowerCase() === r.name.toLowerCase())) return json(res, 400, { error: 'Ein Rezept mit diesem Namen gibt es schon.' });
    const same = matchingRecipe(cfg, all(cfg, rt));
    if (same) return json(res, 400, { error: `Genau so ist schon „${all(cfg, rt).find((x) => x.id === same).name}“ eingestellt. Ändere erst etwas, dann speichern.` });
    rt.db?.kvSet?.(OWN_KEY, [...list, r]);
    return json(res, 200, { ok: true, id: r.id, ...state(cfg, rt) });
  },
  '/api/recipes/delete': async ({ body, res, json, cfg, rt }) => {
    const list = own(rt);
    const next = list.filter((r) => r.id !== String(body?.id || ''));
    if (next.length === list.length) return json(res, 404, { error: 'Eigenes Rezept nicht gefunden.' });
    rt.db?.kvSet?.(OWN_KEY, next);
    return json(res, 200, { ok: true, ...state(cfg, rt) });
  },
};
