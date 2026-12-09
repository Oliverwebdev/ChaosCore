// Ereignis-Schicht: feste Arten, bereinigte Felder, Abfragen je Zuschauer, Anschluss an Engine und Statistik.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
const { WorldEvents, wireWorldEvents } = await import('../src/world-events.js');
const db = new DatabaseSync(':memory:');
const w = new WorldEvents(db, { figure: () => 'fig1', logger: { warn() {} } });
assert.throws(() => w.record('hack', {}), /Unbekannte/);
const r = w.record('effect', { user: 'Anna\u0007', direction: 'help', title: 'Verband', cmd: 'heal', evil: 'x' });
assert.equal(r.user, 'Anna'); assert.deepEqual(r.data, { direction: 'help', title: 'Verband', cmd: 'heal' });
w.record('effect', { user: 'anna', direction: 'harm', title: 'Horde', cmd: 'zombies' });
w.record('effect', { user: 'Ben', direction: 'harm', title: 'Horde', cmd: 'zombies' });
assert.equal(w.recent(10, { user: 'ANNA' }).length, 2, 'Name ohne Groß/klein');
const ppl = w.people();
assert.equal(ppl[0].user.toLowerCase(), 'anna'); assert.equal(ppl[0].help, 1); assert.equal(ppl[0].harm, 1);
assert.equal(w.recent(1)[0].figure, 'fig1');
// Anschluss: echte Quittung zählt, Simulation und Stream-Check nie
const engine = new EventEmitter(), stats = new EventEmitter();
wireWorldEvents(w, { engine, pzStats: stats });
const n0 = w.recent(500).length;
engine.emit('game_result', { ok: true, sim: true, user: 'Sim', action: { title: 'x' } });
engine.emit('game_result', { ok: true, user: 'Stream-Check', action: { title: 'x' } });
engine.emit('game_result', { ok: false, user: 'Cleo', action: { title: 'x' } });
assert.equal(w.recent(500).length, n0, 'nichts gezählt');
engine.emit('game_result', { ok: true, user: 'Cleo', action: { title: 'Axt mit Widmung', direction: 'help' }, step: { cmd: 'give', args: { items: [['Base.Axe']], name: '{user}s Axt' } }, info: {} });
const gift = w.recent(5, { type: 'gift' })[0];
assert.deepEqual([gift.user, gift.data.item, gift.data.name], ['Cleo', 'Base.Axe', 'Cleos Axt']);
stats.emit('figure_end', { hours: 51.25, kills: 12, by: 'Ben', byTitle: 'Horde', afterSec: 14 });
const d = w.recent(1, { type: 'death' })[0];
assert.deepEqual([d.user, d.data.hours, d.data.afterSec], ['Ben', 51.3, 14]);
stats.emit('moment', { type: 'pz_last_chance', user: 'Dora', effect: 'Letzte Chance' });
assert.equal(w.recent(1, { type: 'rescue' })[0].user, 'Dora');
// Aufräumen: alte Einträge fallen weg
w.maintain(Date.now() + 400 * 24 * 3600 * 1000);
assert.equal(w.recent(500).length, 0);
console.log('WORLD-OK');
