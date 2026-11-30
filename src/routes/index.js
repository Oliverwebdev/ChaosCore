// Routen-Verzeichnis: die Routen sind nach Themen auf Module verteilt, statt alle in server.js zu stehen.
// Neue Themen bekommen ein eigenes Modul hier; server.js fragt zuerst diese Tabellen ab.
import * as media from './media.js';
import * as safety from './safety.js';
import * as games from './games.js';

const merge = (kind, ...mods) => {
  const out = {};
  for (const m of mods) for (const [p, fn] of Object.entries(m[kind] || {})) {
    if (out[p]) throw new Error(`Route doppelt: ${kind} ${p}`);
    out[p] = fn;
  }
  return out;
};

export const GET_ROUTES = merge('get', media, safety, games);
export const POST_ROUTES = merge('post', media, safety, games);
