// Routen-Verzeichnis: die Routen sind nach Themen auf Module verteilt, statt alle in server.js zu stehen.
// Neue Themen bekommen ein eigenes Modul hier; server.js fragt zuerst diese Tabellen ab.
import * as media from './media.js';
import * as safety from './safety.js';
import * as games from './games.js';
import * as overlay from './overlay.js';
import * as actions from './actions.js';
import * as control from './control.js';
import * as community from './community.js';
import * as stream from './stream.js';
import * as app from './app.js';
import * as live from './live.js';
import * as library from './library.js';
import * as review from './review.js';
import * as recipes from './recipes.js';
import * as viewerPage from './viewer-page.js';

const merge = (kind, ...mods) => {
  const out = {};
  for (const m of mods) for (const [p, fn] of Object.entries(m[kind] || {})) {
    if (out[p]) throw new Error(`Route doppelt: ${kind} ${p}`);
    out[p] = fn;
  }
  return out;
};

export const GET_ROUTES = merge('get', media, safety, games, overlay, actions, control, community, stream, app, live, library, review, recipes, viewerPage);
export const POST_ROUTES = merge('post', media, safety, games, overlay, actions, control, community, stream, app, live, library, review, recipes, viewerPage);
