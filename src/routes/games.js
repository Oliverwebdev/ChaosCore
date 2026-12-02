// Routen: Spiel-Pakete (derzeit Project Zomboid). GET /api/pz; POST /api/pz, /api/pz/install, /api/pz/test.
// Jede Route bekommt { body, res, json, cfg, rt, logger, deps } (siehe server.js: routeCtx).
import { ROOT, applyPz, addAction, loadActions, loadBitsActions, loadRewardMap, applyDirectionPreset, DIRECTION_MODES, allLinkedRewardIds } from '../config.js';
import { syncOne, explain } from '../rewards.js';
import { modState, installMod, pzDirs } from '../games/adapters/pz.js';
import { PZ_BALANCE, PZ_BLOCKS, gameEffectProblem } from '../games/pz-blocks.js';

// Für die KI: Bausteine mit ihren erlaubten Werten (ohne interne Felder)
const blockSpec = () => Object.fromEntries(Object.entries(PZ_BLOCKS).map(([k, b]) => [k, { was: b.label, werte: b.args }]));

// Prüft einen Vorschlag vollständig (Baustein, Werte, Titel, Kosten, Stufe). Gibt Fehlertext oder null.
function proposalProblem(p, categories) {
  if (!p || typeof p !== 'object') return 'Kein Vorschlag';
  if (!p.title || p.title.length > 45) return 'Titel fehlt oder ist zu lang';
  if (!Number.isInteger(p.cost) || p.cost < 1 || p.cost > 1000000) return 'Kosten ungültig';
  if (!categories.includes(p.category)) return `Stufe muss eine von ${categories.join(', ')} sein`;
  return gameEffectProblem(p.effect || {});
}

const pzState = (cfg, rt) => ({
  settings: cfg.pz, balances: Object.keys(PZ_BALANCE), blocks: Object.fromEntries(Object.entries(PZ_BLOCKS).map(([k, b]) => [k, b.label])),
  dirs: pzDirs(cfg), mod: modState(cfg, ROOT), link: rt.gameLink ? rt.gameLink.status() : null, active: cfg.game.profile === 'pz',
});

// Twitch erlaubt höchstens 50 eigene Belohnungen pro Kanal - ausgeschaltete zählen mit.
export const TWITCH_REWARD_LIMIT = 50;
async function rewardSlots(cfg, rt) {
  const ours = new Set(Object.keys(loadRewardMap()));
  const linked = new Set(allLinkedRewardIds());
  let list = null; let error = null;
  let all = null;
  if (rt.twitch?.status === 'connected') {
    try { list = await rt.twitch.listRewards(); } catch (e) { error = explain(e); }
    try { all = await rt.twitch.listAllRewards(); } catch { /* nur zum Zählen */ }
  }
  const acts = rt.actions?.list || [];
  const bits = rt.bitsActions?.list || [];
  const out = {
    limit: TWITCH_REWARD_LIMIT, connected: !!list, error,
    game: cfg.game.profile,
    effects: { points: acts.length, pointsOn: acts.filter((a) => a.enabled).length, bits: bits.length, bitsOn: bits.filter((a) => a.enabled).length },
  };
  if (list) {
    const mine = new Set(list.map((r) => r.id));
    const outside = (all || []).filter((r) => !mine.has(r.id)); // von Hand oder von anderen Programmen - ChaosCore kann sie nicht löschen
    const used = list.length + outside.length;
    out.outside = outside.length;
    out.used = used;
    out.free = Math.max(0, TWITCH_REWARD_LIMIT - used);
    out.thisGame = list.filter((r) => ours.has(r.id)).length;
    out.thisGameOn = list.filter((r) => ours.has(r.id) && r.is_enabled).length;
    out.otherGames = list.filter((r) => !ours.has(r.id) && linked.has(r.id)).length;
    out.foreign = list.filter((r) => !linked.has(r.id) && !ours.has(r.id)).length; // von ChaosCore verwaltbar, aber keinem Effekt zugeordnet
    out.wouldNeed = acts.filter((a) => a.enabled && !Object.values(loadRewardMap()).includes(a.id)).length; // eingeschaltet, aber noch keine Belohnung
    out.rewards = [...list.map((r) => ({ title: r.title, cost: r.cost, on: !!r.is_enabled, owner: ours.has(r.id) ? 'game' : linked.has(r.id) ? 'other' : 'foreign' })),
      ...outside.map((r) => ({ title: r.title, cost: r.cost, on: r.is_enabled !== false, owner: 'outside' }))]
      .sort((a, b) => ({ game: 0, other: 1, foreign: 2, outside: 3 }[a.owner] - { game: 0, other: 1, foreign: 2, outside: 3 }[b.owner]) || a.cost - b.cost);
  }
  return out;
}

export const get = {
  '/api/pz': async ({ res, json, cfg, rt }) => json(res, 200, pzState(cfg, rt)),
  '/api/twitch/slots': async ({ res, json, cfg, rt }) => json(res, 200, await rewardSlots(cfg, rt)),
  '/api/pz/check': async ({ res, json, rt }) => json(res, 200, rt.streamCheck ? { ...rt.streamCheck.status(), plan: rt.streamCheck.state.running ? null : rt.streamCheck.plan().length } : { running: false, items: [] }),
};

export const post = {
  '/api/pz': async ({ body, res, json, cfg, rt }) => {
    try { applyPz(cfg, body); } catch (e) { return json(res, 400, { error: e.message }); }
    rt.applyGameLink?.();
    return json(res, 200, { ok: true, ...pzState(cfg, rt) });
  },
  '/api/pz/guard': async ({ body, res, json, rt, logger }) => {
    // Leibwächter (Mod 1.5.0) direkt aus dem Dashboard: neuen rufen (Test) oder einen Befehl geben
    const link = rt.gameLink;
    if (!link || !link.status().inGame) return json(res, 409, { error: 'Project Zomboid läuft nicht (oder die Mod ist nicht verbunden).' });
    const spawn = body.spawn === true;
    const args = spawn ? { hp: 100, hours: 72, max: 6, perUser: 3, stance: 'guard', power: 'normal' } : { order: body.order, ...(body.target ? { target: body.target } : { target: 'all' }), ...(body.hours ? { hours: body.hours } : {}), ...(body.radius ? { radius: body.radius } : {}) };
    const cmd = spawn ? 'guard' : 'guard_cmd';
    const problem = gameEffectProblem({ game: { cmd, args } });
    if (problem) return json(res, 400, { error: problem });
    const r = await link.run(cmd, args, spawn ? String(body.name || 'Test').slice(0, 25) : 'Dashboard');
    if (!r.ok) return json(res, 400, { error: r.msg || r.err });
    logger.info(spawn ? `Leibwächter gerufen (Test): ${r.info?.name}.` : `Leibwächter-Befehl: ${body.order}.`);
    return json(res, 200, { ok: true, info: r.info });
  },
  '/api/pz/direction': async ({ body, res, json, cfg, rt, logger }) => {
    // Vorgabe "wer hilft, wer schadet": Kanalpunkte und Bits passend an/aus, Twitch-Belohnungen abgleichen
    if (!DIRECTION_MODES.includes(body.mode)) return json(res, 400, { error: 'Unbekannte Vorgabe' });
    const r = applyDirectionPreset(cfg, body.mode, 'pz');
    let twitch = null;
    if (cfg.game.profile === 'pz') {
      rt.actions = loadActions('pz'); rt.bitsActions = loadBitsActions();
      rt.engine.setActions(rt.actions); rt.engine.setBitsActions(rt.bitsActions);
      // Twitch: sauber neu aufbauen (alles von ChaosCore löschen, gewählte Effekte anlegen); ohne Verbindung vorgemerkt
      if (r.changed && rt.rewardSync) {
        const rep = await rt.rewardSync.rebuild('direction');
        twitch = rep.pending ? { pending: true, errors: [] } : { report: rep, errors: [...rep.failed.map((x) => `${x.title}: ${x.message}`), ...rep.noRoom.map((t) => `${t}: kein Platz auf Twitch`), ...rep.errors] };
      }
      rt.engine.emitState();
    }
    logger.info(`Zomboid-Vorgabe: ${body.mode} (${r.changed} Effekte umgeschaltet).`);
    return json(res, 200, { ok: true, mode: cfg.pz.directionMode, changed: r.changed, twitch });
  },
  '/api/pz/stats/reset': async ({ body, res, json, rt, logger }) => {
    // Zomboid-Statistik: Stream-Werte (Standard) oder die ganze Season zurücksetzen
    const scope = ['season', 'figure', 'all'].includes(body.scope) ? body.scope : 'session';
    rt.pzStats.reset(scope);
    logger.info({ season: 'Zomboid-Season zurückgesetzt.', figure: 'Zomboid-Figurenwerte zurückgesetzt.', all: 'Zomboid-Statistik komplett zurückgesetzt.' }[scope] || 'Zomboid-Stream-Statistik zurückgesetzt.');
    return json(res, 200, { ok: true, scope, stats: rt.pzStats.publicState() });
  },
  '/api/pz/check': async ({ body, res, json, rt }) => {
    // Stream-Check: alle eingeschalteten Effekte nacheinander im Spiel (Simulation, keine Statistik, kein Twitch)
    const kinds = Array.isArray(body.kinds) ? body.kinds.filter((k) => k === 'points' || k === 'bits') : ['points', 'bits'];
    try { return json(res, 200, { ok: true, ...rt.streamCheck.start({ kinds: kinds.length ? kinds : ['points', 'bits'] }) }); }
    catch (e) { return json(res, 409, { error: e.message }); }
  },
  '/api/pz/check/cancel': async ({ res, json, rt }) => json(res, 200, { ok: true, ...rt.streamCheck.cancel() }),
  '/api/pz/hardcore/abort': async ({ res, json, rt, logger }) => {
    const r = rt.engine.abortHardcore();
    if (!r.ok) return json(res, 409, { error: r.error });
    logger.warn('Hardcore-Countdown vom Streamer abgebrochen.');
    return json(res, 200, r);
  },
  '/api/pz/install': async ({ res, json, cfg, rt, logger }) => {
    // Kopiert die mitgelieferte Mod nach Zomboid\mods\ChaosCore (nur lokal, kein Workshop)
    let st;
    try { st = installMod(cfg, ROOT); } catch (e) { return json(res, 400, { error: e.message }); }
    logger.info(`Project-Zomboid-Mod installiert (${st.version}) in ${st.path}.`);
    return json(res, 200, { ok: true, ...pzState(cfg, rt) });
  },
  '/api/pz/idea': async ({ body, res, json, rt }) => {
    // Idee -> Vorschlag aus Bausteinen (wird NICHT gespeichert, erst nach "Übernehmen")
    if (!rt.ai?.connected) return json(res, 409, { error: 'Dafür einen KI-Assistenten verbinden (Highlights → KI).' });
    const idea = String(body.idea || '').trim().slice(0, 300);
    if (idea.length < 3) return json(res, 400, { error: 'Beschreib deine Idee in ein paar Worten.' });
    const cats = Object.keys(loadActions('pz').categories);
    try {
      let p = await rt.ai.buildGameEffect({ idea, blocks: blockSpec(), categories: cats });
      let problem = proposalProblem(p, cats);
      if (problem) { p = await rt.ai.buildGameEffect({ idea, blocks: blockSpec(), categories: cats, problem }); problem = proposalProblem(p, cats); }
      if (problem) return json(res, 422, { error: `Der Vorschlag passt nicht zu den Bausteinen (${problem}). Formuliere die Idee anders.` });
      return json(res, 200, { ok: true, proposal: p, blockLabel: PZ_BLOCKS[p.effect.game.cmd].label });
    } catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/pz/idea/apply': async ({ body, res, json, cfg, rt }) => {
    // Übernehmen: noch einmal vollständig prüfen (der Vorschlag kommt vom Browser zurück)
    const p = body.proposal;
    const cats = Object.keys(loadActions('pz').categories);
    const problem = proposalProblem(p, cats);
    if (problem) return json(res, 400, { error: problem });
    let created;
    try { created = addAction({ title: p.title, cost: p.cost, category: p.category, prompt: p.prompt || '', direction: ['help', 'harm'].includes(p.direction) ? p.direction : (PZ_BLOCKS[p.effect.game.cmd]?.pressure ? 'harm' : 'help'), builtEffect: { effect: { game: { cmd: p.effect.game.cmd, args: p.effect.game.args || {} }, durationMs: p.effect.durationMs ?? 3000 }, requires: [] } }, 'pz'); }
    catch (e) { return json(res, 400, { error: e.message }); }
    let warning = null;
    if (cfg.game.profile === 'pz') {
      rt.actions = loadActions('pz');
      rt.engine.setActions(rt.actions);
      rt.applyGameLink?.();
      try { await syncOne(rt.twitch, rt.actions, created.id); rt.rewardMap = loadRewardMap(); rt.engine.setRewardMap(rt.rewardMap); } catch (e) { warning = explain(e); }
    }
    return json(res, 200, { ok: true, id: created.id, warning });
  },
  '/api/pz/test': async ({ res, json, rt }) => {
    // Verbindungstest: kurze Nachricht an der Spielfigur
    if (!rt.gameLink) return json(res, 409, { error: 'Project Zomboid ist nicht das aktive Spiel.' });
    const r = await rt.gameLink.run('message', { text: 'ChaosCore ist verbunden', good: true }, 'ChaosCore', { timeoutMs: 5000 });
    return json(res, r.ok ? 200 : 409, r.ok ? { ok: true } : { error: r.msg || r.err });
  },
};
