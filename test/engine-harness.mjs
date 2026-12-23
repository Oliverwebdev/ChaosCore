// Echte Engine mit echter Datenbank, aber gespieltem Spiel und Twitch. Für Tests des Einlösungs-Verbleibs:
// Quittungen, Ausfälle und Neustarts lassen sich gezielt steuern. Kein Netz, keine Tastatur, kein Spiel.
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

process.env.UCC_TIME_SCALE ||= '0.01'; // eine Sekunde Spielzeit = 10 ms
const { Engine } = await import('../src/engine.js');
const { DATA, loadConfig } = await import('../src/config.js');
const { openDb } = await import('../src/db.js');

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function until(fn, what = 'Bedingung', ms = 5000) {
  const end = performance.now() + ms;
  while (!fn()) { if (performance.now() > end) throw new Error(`Zeit abgelaufen: ${what}`); await wait(5); }
}

// Das Spiel: merkt sich jeden ausgeführten Befehl. mode bestimmt die Antwort auf den nächsten Befehl:
// 'ok' | 'fail' | 'silent-ran' (lief, Quittung fehlt) | 'silent-lost' (kam nie an) | 'hang' (Antwort über release())
export class FakeGame extends EventEmitter {
  constructor() { super(); this.runs = []; this.sent = []; this.recovered = {}; this.state = { connected: true, inGame: true, alive: true, paused: false, mod: '99.0.0', blocks: null, hp: 80 }; this.mode = () => 'ok'; this.hanging = []; }
  status() { return this.state; }
  setOpts() {}
  async run(cmd, args, user, { meta = {} } = {}) {
    if (cmd === 'stop' || cmd === 'message') return { ok: true, info: {} };
    this.sent.push({ cmd, meta, user });
    const mode = this.mode(cmd, meta);
    if (mode === 'ok' || mode === 'silent-ran' || mode === 'hang') this.runs.push({ cmd, redId: meta.redId, title: meta.title });
    if (mode === 'hang') return new Promise((r) => this.hanging.push(r));
    await wait(1);
    if (mode === 'ok') return { ok: true, info: {} };
    if (mode === 'fail') return { ok: false, err: 'no_space' };
    return { ok: false, err: 'timeout' };
  }
  count(redId) { return this.runs.filter((r) => r.redId === redId).length; }
}

export class FakeTwitch extends EventEmitter {
  constructor() { super(); this.state = new Map(); this.log = []; this.down = false; }
  add(id, rewardId) { if (!this.state.has(id)) this.state.set(id, { id, rewardId, status: 'UNFULFILLED' }); }
  async setRedemption(id, rewardId, status) {
    await wait(1);
    if (this.down) throw new Error('fetch failed');
    const r = this.state.get(id);
    if (!r || r.status !== 'UNFULFILLED') throw Object.assign(new Error('Not Found'), { status: 404 });
    r.status = status; this.log.push({ id, status });
  }
  async listRedemptions(rewardId) { if (this.down) throw new Error('fetch failed'); return [...this.state.values()].filter((r) => r.rewardId === rewardId && r.status === 'UNFULFILLED').map((r) => ({ id: r.id, user_name: 'x' })); }
  async redemptionStatus(id) { if (this.down) throw new Error('fetch failed'); return this.state.get(id)?.status || null; }
  async sendChat() {}
}

const fx = (id, extra = {}) => ({ id, title: id.toUpperCase(), cost: 100, category: 'test', direction: 'harm', enabled: true, effect: { game: { cmd: 'zombies', args: { count: 1 } }, durationMs: 3000 }, ...extra });
export const ACTIONS = [
  fx('horde'), fx('regen', { effect: { game: { cmd: 'weather', args: { kind: 'rain' } }, durationMs: 3000 } }),
  fx('verband', { direction: 'help', effect: { game: { cmd: 'heal', args: { health: 10 } }, durationMs: 3000 } }),
  fx('sirene', { effect: { game: { cmd: 'noise', args: {} }, durationMs: 3000 } }),
  fx('szene', { scene: { after: 'sirene', cleanup: 'regen' } }),
  fx('kombi', { effect: { combo: [{ game: { cmd: 'zombies', args: { count: 1 } } }, { game: { cmd: 'noise', args: {} } }], durationMs: 3000 } }),
];
const CATS = { test: { chaos: 10, perUser: 9999, cooldownSec: 0, color: '#fff' } };
const asSet = (list) => ({ list, byId: new Map(list.map((a) => [a.id, a])), categories: CATS });

let seq = 0;
export function world({ maxQueue = 50, configure } = {}) {
  fs.mkdirSync(DATA, { recursive: true });
  const file = path.join(DATA, `welt${++seq}.db`);
  const w = { twitch: new FakeTwitch(), game: new FakeGame(), engine: null, db: null };
  const rewardMap = Object.fromEntries(ACTIONS.map((a) => [`rw_${a.id}`, a.id]));
  w.start = async ({ recover = true } = {}) => {
    const cfg = loadConfig();
    cfg.game.profile = 'pz';
    Object.assign(cfg.engine, { maxQueue, queueWaitSec: 0, holdTimeoutSec: 600, autoRefund: true });
    cfg.commands = { ...cfg.commands, enabled: false };
    if (cfg.pz) { cfg.pz.mercy = false; if (cfg.pz.situation) cfg.pz.situation.enabled = false; }
    configure?.(cfg);
    w.cfg = cfg;
    w.db = openDb(file);
    w.db.session?.();
    const gsi = new EventEmitter(); gsi.get = () => ({ connected: false });
    const bridge = { panicAll() {}, restore() {}, run() { throw new Error('Tastatur ist im Test verboten'); } };
    w.engine = new Engine({ cfg, twitch: w.twitch, bridge, gsi, db: w.db, actions: asSet(ACTIONS), rewardMap, bitsActions: asSet(ACTIONS.map((a) => ({ ...a, cost: 100 }))) });
    w.results = [];
    w.engine.on('game_result', (r) => w.results.push(r));
    w.engine.setGameLink(w.game);
    if (recover) { await w.engine.retryStatus(); await w.engine.recover(); }
    return w.engine;
  };
  // Absturz: Speicher weg, Datenbank und Spiel bleiben, wie sie sind
  w.crash = () => { w.engine.close(); w.engine.queue.length = 0; if (w.engine.current) w.engine.current.aborted = true; w.db.raw.close(); w.game.hanging.length = 0; };
  w.redeem = (id, actionId, user = 'zoe') => { w.twitch.add(id, `rw_${actionId}`); return w.engine.onRedemption({ id, status: 'unfulfilled', reward: { id: `rw_${actionId}`, cost: 100, title: actionId }, user_id: `u_${user}`, user_name: user }); };
  w.cheer = (messageId, code, bits = 100, user = 'bob') => w.engine.onCheer({ messageId, bits, message: `Cheer${bits} #${code}`, user_id: `u_${user}`, user_name: user, is_anonymous: false });
  w.row = (rid) => w.db.ledgerByRid(rid);
  w.idle = () => until(() => !w.engine.queue.length && !w.engine.current && !w.engine.looping, 'Warteliste leer');
  w.score = (user) => Number(w.db.raw.prepare('SELECT chaos FROM viewers WHERE user_id = ?').get(`u_${user}`)?.chaos || 0);
  w.steps = (rid) => w.db.raw.prepare('SELECT step FROM redemption_events WHERE red_id = ? ORDER BY id').all(w.row(rid).id).map((r) => r.step);
  return w;
}
