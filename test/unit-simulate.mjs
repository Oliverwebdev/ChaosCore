// Proben aus dem Dashboard: Vorschau und "Nur Overlay" bleiben folgenlos, jede Auslösung wird einzeln verfolgt.
import assert from 'node:assert/strict';
import { until, wait, world } from './engine-harness.mjs';

const w = world(); const e = await w.start();
const chat = []; e.sendChat = (x) => chat.push(x); e.replyChat = (x) => chat.push(x);
const started = [], clips = []; e.on('started', (s) => started.push(s)); e.on('effect_done', (d) => { if (!d.quiet) clips.push(d); });
e.actions.categories.test.cooldownSec = 300;
const extra = (a) => { e.actions.list.push(a); e.actions.byId.set(a.id, a); };
extra({ id: 'schild', title: 'SCHILD', cost: 1, category: 'test', direction: 'help', enabled: true, effect: { shield: { minutes: 5 }, durationMs: 100 } });
const traces = () => JSON.stringify([w.game.sent.length, [...e.cool], e.chaos, e.goalRun || null, e.shield || null, e.golden, e.history, e.lastActivityAt, e.bitsStreak, w.twitch.log, chat, started, clips, w.db.raw.prepare('SELECT COUNT(*) n FROM redemptions').get().n]);

// 1) Standard ist die Vorschau, unbekannte Ziele werden abgelehnt
const before = traces();
let r = await e.simulate({ actionId: 'horde' });
assert.deepEqual([r.preview, r.queued, e.queue.length], [true, false, 0]);
await assert.rejects(() => e.simulate({ actionId: 'horde', target: 'quatsch' }), /Unbekanntes Ziel/);
await assert.rejects(() => e.simulate({ actionId: 'horde', target: 'simworld' }), /Simulator/);
assert.equal(traces(), before);

// 2) Nur Overlay: Chaos, Schutzengel, Szene und Bits hinterlassen nirgends eine Spur
for (const o of [{ actionId: 'horde' }, { actionId: 'schild' }, { actionId: 'szene' }, { kind: 'bits', bits: 100, message: 'Cheer100 #horde' }]) {
  r = await e.simulate({ ...o, target: 'overlay' });
  assert.ok(r.queued, JSON.stringify(r)); await w.idle();
  assert.equal(e.trackView(r.op).state, 'done');
  assert.equal(e.trackView(r.op).confirmed, false);
}
assert.equal(traces(), before, 'folgenlos');
// Ein echter Schutzengel wird von einer Probe nicht verbraucht
e.shield = { user: 'x', until: Date.now() + 60000 };
await e.simulate({ actionId: 'horde', target: 'overlay' }); await w.idle(); assert.ok(e.shield); e.shield = null;

// 3) Eigene Vorgangsnummer: eine gleichzeitig eingelöste Bandage bestätigt nie den Axt-Test
w.game.mode = () => 'hang';
r = await e.simulate({ actionId: 'horde', target: 'game', user: 'Axt' });
assert.ok(['queued', 'running', 'sent'].includes(e.trackView(r.op).state));
await until(() => e.trackView(r.op).state === 'sent', 'gesendet');
await w.redeem('b1', 'verband');
e.emit('game_result', { ok: true, user: 'zoe', action: e.actions.byId.get('verband'), stepIndex: 0, part: 'main', step: { cmd: 'heal' }, info: {} });
await wait(20);
assert.equal(e.trackView(r.op).state, 'sent', 'fremde Quittung ändert nichts');
w.game.hanging.shift()({ ok: true, info: { spawned: 1 } });
await until(() => e.trackView(r.op).confirmed, 'eigene Quittung');
w.game.mode = () => 'fail';
await w.idle();
assert.equal(e.trackView(r.op).state, 'done');
e.cool.clear();
r = await e.simulate({ actionId: 'horde', target: 'game' }); await w.idle();
assert.equal(e.trackView(r.op).state, 'rejected');
assert.equal(e.trackView('gibtsnicht'), null);
assert.equal(w.twitch.log.filter((x) => x.id !== 'b1').length, 0, 'nie bei Twitch');

// 4) Wechselt die Welt zwischen Einreihen und Start, trifft der Test nie die andere
w.game.sim = true; w.game.mode = () => 'ok'; e.cool.clear(); w.game.state.paused = true;
r = await e.simulate({ actionId: 'horde', target: 'simworld' });
const n = w.game.runs.length;
w.game.sim = false; w.game.state.paused = false;
await w.idle();
assert.equal(w.game.runs.length, n); assert.equal(e.trackView(r.op).state, 'rejected');
w.crash();
console.log('SIMULATE-OK');
process.exit(0);
