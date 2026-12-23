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
// Eine Hilfe in kritischer Lage ist noch keine Rettung (die entscheidet crisis.js); Kombi zählt einmal
engine.situationState = () => ({ level: 'critical' });
engine.emit('game_result', { ok: true, user: 'Eva', stepIndex: 0, action: { title: 'Verband', direction: 'help' }, step: { cmd: 'heal' } });
engine.emit('game_result', { ok: true, user: 'Eva', stepIndex: 1, action: { title: 'Verband', direction: 'help' }, step: { cmd: 'heal' } });
engine.emit('game_result', { ok: true, user: 'Eva', part: 'after', action: { title: 'Nachwirkung', direction: 'harm' }, step: { cmd: 'noise' } });
engine.emit('game_result', { ok: true, user: 'Eva', action: { title: 'Horde', direction: 'harm' }, step: { cmd: 'zombies' } });
engine.emit('game_result', { ok: true, user: 'Eva', action: { title: 'Verband', direction: 'help' }, step: { cmd: 'heal' } });
assert.equal(w.recent(50, { type: 'save' }).length, 0, 'ohne überstandene Krise keine Rettung');
w.record('save', { user: 'Eva', title: 'Verband', crisis: 1 });
assert.equal(w.recent(50, { user: 'Eva' }).filter((e) => e.type === 'effect').length, 3, 'Kombi zählt einmal');
// Legenden: Titel ab festen Schwellen, Text für den Chat
const { legendText, legendTitles } = await import('../src/world-events.js');
for (let i = 0; i < 2; i++) w.record('save', { user: 'Eva', title: 'x' });
w.record('death', { user: 'Ben', hours: 3 });
const le = w.legend('eva');
assert.equal(le.user, 'Eva'); assert.equal(le.saves, 3); assert.deepEqual(le.titles.map((t) => t.id), ['lifesaver']);
assert.match(legendText(le), /🏅 Eva: Lebensretter \(3 Rettungen\)/);
assert.deepEqual(w.legend('ben').titles.map((t) => t.id), ['nemesis'], 'zwei Tode durch Bens Druck');
assert.match(legendText(w.legend('cleo')), /Noch kein Titel – bis .* fehlen/);
assert.match(legendText(w.legend('niemand'), 'en'), /no story yet/);
assert.deepEqual(legendTitles({ help: 30, harm: 30 }).map((t) => t.id), ['angel', 'chaos']);
// Schwellen einstellbar: 0 = Titel aus, ungültig beim Laden still Standard, beim Speichern Fehler
const { normalizeLegendThresholds, LEGEND_DEFAULTS } = await import('../src/world-events.js');
assert.equal(LEGEND_DEFAULTS.angel, 25);
assert.deepEqual(legendTitles({ help: 30, harm: 30 }, { ...LEGEND_DEFAULTS, angel: 0, chaos: 40 }).map((t) => t.id), [], 'aus und höher');
assert.deepEqual(legendTitles({ help: 3 }, { ...LEGEND_DEFAULTS, angel: 3 }).map((t) => t.id), ['angel']);
assert.equal(normalizeLegendThresholds({ angel: -1 }).angel, 25);
assert.throws(() => normalizeLegendThresholds({ angel: -1 }, undefined, true), /0 \(aus\) bis 10000/);
const w2 = new WorldEvents(db, { thresholds: () => ({ lifesaver: 0, angel: 1 }), logger: { warn() {} } });
assert.ok(!w2.legend('Eva').titles.some((t) => t.id === 'lifesaver'), 'Lebensretter abgeschaltet');
assert.doesNotMatch(legendText(w2.legend('cleo')), /Lebensretter/, 'abgeschalteter Titel nicht als nächstes Ziel');
assert.deepEqual(w.legends().map((l) => l.user).sort(), ['Ben', 'Eva']);
// Aufräumen: alte Einträge fallen weg
w.maintain(Date.now() + 400 * 24 * 3600 * 1000);
assert.equal(w.recent(500).length, 0);
console.log('WORLD-OK');
