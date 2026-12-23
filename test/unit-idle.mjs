// Auto-Lebendig: braucht bei Zomboid kein CS2-Signal, nennt den Wartegrund und lässt Menschen immer vor.
import assert from 'node:assert/strict';
import { wait, world } from './engine-harness.mjs';

const w = world(); const e = await w.start();
e.cfg.pz.mercy = false;
const real0 = e.cfg.autoIdle = { enabled: true, idleSec: 30, whitelist: [] };
const due = () => { e.lastActivityAt = 0; };
const tick = async () => { due(); e.checkAutoIdle(); await wait(5); };
const sent = () => w.game.sent.length;
clearInterval(e.idleTick);

await tick(); assert.equal(e.idleState().why, 'setup', 'leere Auswahl ist "noch einzurichten"');
real0.whitelist = ['gibtsnicht']; assert.equal(e.idleGate(), 'none');
real0.whitelist = ['horde']; real0.enabled = false; assert.equal(e.idleGate(), 'off'); real0.enabled = true;

// jeder Grund einzeln, nichts läuft
const st = w.game.state;
for (const [k, v, why] of [['connected', false, 'game'], ['inGame', false, 'menu'], ['alive', false, 'dead'], ['paused', true, 'gamePaused']]) {
  const old = st[k]; st[k] = v; await tick();
  assert.equal(e.idleState().why, why); assert.equal(e.idleState().dueAt, null); st[k] = old;
}
w.game.sim = true; assert.equal(e.idleGate(), 'sim'); w.game.sim = false;
e.paused = true; assert.equal(e.idleGate(), 'paused'); e.paused = false;
e.checkRunning = () => true; assert.equal(e.idleGate(), 'check'); e.checkRunning = null;
const resc = e.rescue; e.rescue = { active: {}, view: () => null }; assert.equal(e.idleGate(), 'rescue'); e.rescue = resc;
const sit = e.situation; e.situation = { level: 'critical', last: { known: true } }; assert.equal(e.idleGate(), 'crisis'); e.situation = sit;
assert.equal(sent(), 0);

// lebende Figur genügt: läuft als ChaosCore, ohne Einlösung und ohne Abklingzeit für Zuschauer
assert.ok(!e.gsi.get().live, 'CS2 meldet nichts');
assert.equal(e.idleState().why, 'quiet'); assert.ok(e.idleState().dueAt);
await tick(); await w.idle();
assert.equal(sent(), 1); assert.equal(w.game.sent[0].user, 'ChaosCore');
assert.equal(e.cool.size, 0); assert.equal(w.db.raw.prepare('SELECT COUNT(*) n FROM redemptions').get().n, 0);
e.checkAutoIdle(); assert.equal(e.queue.length, 0, 'Ruhezeit läuft neu');

// Ein Mensch kommt zurück: wartende Automatik macht Platz, auch bei nur einem Warteplatz
e.cfg.engine.maxQueue = 1;
e.looping = true; // Warteliste steht still
await tick(); assert.deepEqual(e.queue.map((i) => i.user), ['ChaosCore']);
await w.redeem('r1', 'verband');
assert.equal(e.queue.length, 1); assert.equal(!!e.queue[0].auto, false); assert.equal(e.idleGate(), 'busy');
e.looping = false; e.kick(); await w.idle();
assert.equal(w.db.raw.prepare("SELECT status s FROM redemptions WHERE redemption_id = 'r1'").get().s, 'done');
// Bedingung fällt weg, bevor der Effekt startet: zurückgezogen statt später nachgeholt
e.looping = true; await tick(); assert.equal(e.queue.length, 1); st.alive = false; e.checkAutoIdle(); assert.equal(e.queue.length, 0); st.alive = true; e.looping = false;

// aktive Spielzeit: nur solange die Figur wirklich lebt
const key = `active_${w.db.session()}`; w.db.kvSet(key, 0); e._activeMs = 0; e._activeAt = null;
e.countActive(1000); for (let i = 1; i <= 12; i++) e.countActive(1000 + i * 5000);
assert.equal(w.db.kvGet(key), 60000);
st.paused = true; e.countActive(66000); e.countActive(200000); st.paused = false; assert.equal(w.db.kvGet(key), 60000);
w.crash();
console.log('IDLE-OK');
process.exit(0);
