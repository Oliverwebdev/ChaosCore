// Routen: Spiel-Pakete (derzeit Project Zomboid). GET /api/pz; POST /api/pz, /api/pz/install, /api/pz/test.
// Jede Route bekommt { body, res, json, cfg, rt, logger, deps } (siehe server.js: routeCtx).
import { ROOT, applyPz, addAction, gameBuilt, setActionsEnabled, loadActions, loadBitsActions, loadRewardMap, applyDirectionPreset, DIRECTION_MODES, allLinkedRewardIds, saveConfig } from '../config.js';
import { normalizeLegendThresholds } from '../world-events.js';
import { syncOne, explain } from '../rewards.js';
import { slotPlan } from '../library.js';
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
    out.rewards = [...list.map((r) => ({ id: r.id, title: r.title, cost: r.cost, on: !!r.is_enabled, owner: ours.has(r.id) ? 'game' : linked.has(r.id) ? 'other' : 'foreign' })),
      ...outside.map((r) => ({ title: r.title, cost: r.cost, on: r.is_enabled !== false, owner: 'outside', prompt: String(r.prompt || '').slice(0, 200), adopted: (rt.actions?.list || []).some((a) => a.title.toLowerCase() === String(r.title).toLowerCase()) }))]
      .sort((a, b) => ({ game: 0, other: 1, foreign: 2, outside: 3 }[a.owner] - { game: 0, other: 1, foreign: 2, outside: 3 }[b.owner]) || a.cost - b.cost);
  }
  // Platzplan: auch ohne Twitch-Verbindung (dann nur aus den eingeschalteten Effekten)
  out.plan = slotPlan({ actions: acts, rewards: out.rewards || null, rewardMap: loadRewardMap(), limit: TWITCH_REWARD_LIMIT });
  for (const r of out.rewards || []) delete r.id; // Twitch-Ids bleiben im Server
  return out;
}

export const get = {
  '/api/pz': async ({ res, json, cfg, rt }) => json(res, 200, pzState(cfg, rt)),
  '/api/twitch/slots': async ({ res, json, cfg, rt }) => json(res, 200, await rewardSlots(cfg, rt)),
  '/api/pz/check': async ({ res, json, rt }) => json(res, 200, rt.streamCheck ? { ...rt.streamCheck.status(), plan: rt.streamCheck.state.running ? null : rt.streamCheck.plan().length } : { running: false, items: [] }),
  // Effekt-Tests: Teststand aller Effekte (an und aus), Testwelt, pausierte
  '/api/pz/tests': async ({ res, json, rt }) => json(res, 200, rt.streamCheck ? { ...rt.streamCheck.overview(), save: rt.gameLink?.status?.().save || null } : { rows: [], sum: {} }),
  // Ereignis-Schicht: letzte Ereignisse und Zuschauer mit ihrer Geschichte
  '/api/world': async ({ res, json, rt }) => json(res, 200, rt.world ? { recent: rt.world.recent(50), people: rt.world.people(20), legends: rt.world.legends(20), items: rt.world.items(20), thresholds: rt.world.th() } : { recent: [], people: [], legends: [], items: [], thresholds: null }),
};

export const post = {
  // Schwellen der Zuschauer-Legenden (0 = Titel aus)
  '/api/world/settings': async ({ body, res, json, cfg }) => {
    try { if (body.legends !== undefined) cfg.legends = normalizeLegendThresholds(body.legends, cfg.legends, true); } catch (e) { return json(res, 400, { error: e.message }); }
    saveConfig(cfg);
    return json(res, 200, { ok: true, legends: cfg.legends });
  },
  // Überlebens-Chronik sofort im Spiel zeigen (Dashboard-Knopf)
  '/api/pz/chronicle': async ({ res, json, rt }) => {
    const r = rt.engine.showChronicle({ force: true });
    return json(res, r.ok ? 200 : 409, r.ok ? r : { error: r.reason });
  },
  '/api/pz': async ({ body, res, json, cfg, rt }) => {
    try { applyPz(cfg, body); } catch (e) { return json(res, 400, { error: e.message }); }
    if (body.situation !== undefined) rt.situation?.reset();
    rt.applyGameLink?.();
    return json(res, 200, { ok: true, ...pzState(cfg, rt) });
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
    const only = Array.isArray(body.only) ? body.only.filter((k) => typeof k === 'string' && /^(points|bits):[\w.-]{1,80}$/.test(k)).slice(0, 400)
      : ['all', 'open', 'failed'].includes(body.only) ? body.only : 'all';
    const world = body.world === 'test' ? 'test' : 'existing';
    try { return json(res, 200, { ok: true, ...rt.streamCheck.start({ kinds: kinds.length ? kinds : ['points', 'bits'], only, world }) }); }
    catch (e) { return json(res, 409, { error: e.message }); }
  },
  '/api/pz/check/cancel': async ({ res, json, rt }) => json(res, 200, { ok: true, ...rt.streamCheck.cancel() }),
  '/api/rewards/adopt': async ({ body, res, json, cfg, rt, logger }) => {
    // Fremde Belohnung "übernehmen": Twitch lässt nur das Programm, das sie angelegt hat, sie ändern. Darum legt
    // ChaosCore einen eigenen Effekt mit gleichem Namen und Preis an - ausgeschaltet, damit kein doppelter Titel
    // auf Twitch entsteht. Der Streamer löscht das Original im Twitch-Dashboard und schaltet den Effekt ein.
    const title = String(body.title || '').trim().slice(0, 45);
    const cost = Math.round(Number(body.cost));
    const cat = Object.keys(rt.actions?.categories || {})[0];
    let created;
    try {
      const builtEffect = cfg.game.profile === 'pz' ? gameBuilt({ cmd: 'message', args: { text: title.slice(0, 80), good: true } }) : undefined;
      created = addAction({ title, cost, category: cat, prompt: String(body.prompt || '').slice(0, 200), builtEffect }, cfg.game.profile);
      setActionsEnabled({ [created.id]: false }, cfg.game.profile);
    } catch (e) { return json(res, 400, { error: e.message }); }
    rt.actions = loadActions(cfg.game.profile); rt.engine.setActions(rt.actions);
    logger.info(`Belohnung „${title}“ als ChaosCore-Effekt übernommen (ausgeschaltet, bis das Original gelöscht ist).`);
    return json(res, 200, { ok: true, id: created.id });
  },
  '/api/pz/tests/mark': async ({ body, res, json, rt }) => {
    const kind = body.kind === 'bits' ? 'bits' : 'points';
    const status = body.status === 'ok' || body.status === 'fail' ? body.status : null;
    try { return json(res, 200, { ok: true, result: rt.streamCheck.mark(kind, String(body.id || ''), status, typeof body.note === 'string' ? body.note.slice(0, 200) : '') }); }
    catch (e) { return json(res, 400, { error: e.message }); }
  },
  '/api/pz/tests/hold': async ({ body, res, json, rt }) => {
    // Fehlerhafte Effekte pausieren (keys leer = alle fehlerhaften) bzw. wieder freigeben
    const keys = Array.isArray(body.keys) ? body.keys.filter((k) => typeof k === 'string' && /^(points|bits):[\w.-]{1,80}$/.test(k)).slice(0, 400) : [];
    if (body.on === false && !keys.length) keys.push(...rt.streamCheck.held);
    const map = loadRewardMap();
    const rewardIdsFor = (aid) => Object.entries(map).filter(([, a]) => a === aid).map(([rid]) => rid);
    const r = await rt.streamCheck.hold(keys, body.on !== false, rewardIdsFor);
    return json(res, 200, { ok: true, ...r, ...rt.streamCheck.overview() });
  },
  '/api/pz/tests/world': async ({ body, res, json, rt }) => {
    // Testwelt merken: aktuell geladenen Spielstand übernehmen oder vergessen
    if (body.clear) return json(res, 200, { ok: true, testWorld: rt.streamCheck.setTestWorld(null) });
    const save = rt.gameLink?.status?.().save;
    if (!save || rt.gameLink?.sim) return json(res, 409, { error: 'Kein Spielstand geladen – Project Zomboid mit der Testwelt starten.' });
    return json(res, 200, { ok: true, testWorld: rt.streamCheck.setTestWorld(save) });
  },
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
