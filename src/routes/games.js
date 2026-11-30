// Routen: Spiel-Pakete (derzeit Project Zomboid). GET /api/pz; POST /api/pz, /api/pz/install, /api/pz/test.
// Jede Route bekommt { body, res, json, cfg, rt, logger, deps } (siehe server.js: routeCtx).
import { ROOT, applyPz } from '../config.js';
import { modState, installMod, pzDirs } from '../games/adapters/pz.js';
import { PZ_BALANCE, PZ_BLOCKS } from '../games/pz-blocks.js';

const pzState = (cfg, rt) => ({
  settings: cfg.pz, balances: Object.keys(PZ_BALANCE), blocks: Object.fromEntries(Object.entries(PZ_BLOCKS).map(([k, b]) => [k, b.label])),
  dirs: pzDirs(cfg), mod: modState(cfg, ROOT), link: rt.gameLink ? rt.gameLink.status() : null, active: cfg.game.profile === 'pz',
});

export const get = {
  '/api/pz': async ({ res, json, cfg, rt }) => json(res, 200, pzState(cfg, rt)),
};

export const post = {
  '/api/pz': async ({ body, res, json, cfg, rt }) => {
    try { applyPz(cfg, body); } catch (e) { return json(res, 400, { error: e.message }); }
    rt.applyGameLink?.();
    return json(res, 200, { ok: true, ...pzState(cfg, rt) });
  },
  '/api/pz/install': async ({ res, json, cfg, rt, logger }) => {
    // Kopiert die mitgelieferte Mod nach Zomboid\mods\ChaosCore (nur lokal, kein Workshop)
    let st;
    try { st = installMod(cfg, ROOT); } catch (e) { return json(res, 400, { error: e.message }); }
    logger.info(`Project-Zomboid-Mod installiert (${st.version}) in ${st.path}.`);
    return json(res, 200, { ok: true, ...pzState(cfg, rt) });
  },
  '/api/pz/test': async ({ res, json, rt }) => {
    // Verbindungstest: kurze Nachricht an der Spielfigur
    if (!rt.gameLink) return json(res, 409, { error: 'Project Zomboid ist nicht das aktive Spiel.' });
    const r = await rt.gameLink.run('message', { text: 'ChaosCore ist verbunden', good: true }, 'ChaosCore', { timeoutMs: 5000 });
    return json(res, r.ok ? 200 : 409, r.ok ? { ok: true } : { error: r.msg || r.err });
  },
};
