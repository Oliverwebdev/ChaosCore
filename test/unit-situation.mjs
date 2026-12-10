// Lagebild: Stufen, Gründe, Datenvertrauen (fail-closed), Hysterese, Verlauf, Chatzeile.
import assert from 'node:assert/strict';
const { assess, levelOf, Situation, normalizeSituation, situationChatLine, SITUATION_DEFAULTS } = await import('../src/situation.js');

const base = { connected: true, alive: true, inGame: true, hp: 100, hpOk: true, zombiesNear: 0, nearOk: true, hour: 12, outside: true };
assert.equal(assess({ ...base, connected: false }).known, false);
assert.equal(assess({ ...base, alive: false }).known, false);
assert.equal(levelOf(assess(base).score), 'calm');
assert.equal(levelOf(assess({ ...base, zombiesNear: 7 }).score), 'tense');
assert.equal(levelOf(assess({ ...base, hp: 15 }).score), 'critical');
assert.equal(levelOf(assess({ ...base, hp: 50, zombiesNear: 20 }).score), 'tense');
const crit = assess({ ...base, hp: 30, zombiesNear: 8 }, { body: [{ bleed: true }], moodles: { panic: 3 } });
assert.equal(levelOf(crit.score), 'critical');
assert.deepEqual(crit.reasons.slice(0, 3).map((r) => r.k), ['hp', 'horde', 'bleeding']);
assert.equal(assess({ ...base, hp: 80 }, { body: [{ bleed: true, band: true }] }).reasons.length, 0, 'verbunden blutet nicht');
assert.equal(assess({ ...base, hour: 23 }).reasons.length, 0, 'nachts draußen allein ist kein Grund');
assert.equal(assess({ ...base, hp: 90 }, null, 120).reasons.find((r) => r.k === 'hpfall')?.v, 30, 'Leben fällt');

// Fail-closed: Leben nicht lesbar -> nie "ruhig"
let t = 0;
const s = new Situation({ now: () => t });
assert.equal(s.update({ ...base, hpOk: false }, null).level, null);
assert.equal(s.update({ ...base, hpOk: false, zombiesNear: 8 }, null).level, 'tense', 'Gründe trotz Lücke zeigen');
// Hysterese: hoch sofort, herunter erst nach 15 s
const changes = [];
const h = new Situation({ now: () => t });
h.on('change', (c) => changes.push(c.level));
t = 1000; h.update(base, null);
t = 2000; assert.equal(h.update({ ...base, hp: 15 }, null).level, 'critical');
t = 3000; assert.equal(h.update(base, null).level, 'critical', 'bleibt');
t = 10000; assert.equal(h.update(base, null).level, 'critical');
t = 18500; assert.equal(h.update(base, null).level, 'calm', 'nach 15 s herunter');
assert.deepEqual(changes, ['calm', 'critical', 'calm']);
const v = h.view('en');
assert.equal(v.history.length, 12); assert.ok(v.history.includes('critical'));
// Leben fällt binnen 60 s um 30+ -> kritischer Grund; Verlauf vergisst nach 60 s
const f = new Situation({ now: () => t });
t = 100000; f.update({ ...base, hp: 100 }, null);
t = 110000; assert.equal(f.update({ ...base, hp: 65 }, null).level, 'tense', '−35 in 10 s');
t = 200000; f.update({ ...base, hp: 65 }, null);
t = 230000; assert.ok(!f.update({ ...base, hp: 65 }, null).reasons.some((r) => r.k === 'hpfall'));
// Einstellungen und Chatzeile
assert.deepEqual(normalizeSituation({}), SITUATION_DEFAULTS);
assert.equal(SITUATION_DEFAULTS.chat, false, 'Chatzeile ab Werk aus');
assert.throws(() => normalizeSituation({ chatCooldownSec: 5 }), /60 bis 1800/);
assert.match(situationChatLine({ level: 'critical', from: 'tense', reasons: [{ k: 'horde', v: 9 }] }), /Lage kritisch: 9 Zombies/);
assert.match(situationChatLine({ level: 'calm', from: 'critical', reasons: [] }, 'en'), /eased/);
assert.equal(situationChatLine({ level: 'tense', from: 'calm', reasons: [] }), null);
// Schwellen einstellbar
assert.equal(levelOf(4, { tenseAt: 2, criticalAt: 4 }), 'critical');
assert.equal(levelOf(4), 'tense');
assert.equal(levelOf(1, { tenseAt: 1, criticalAt: 9 }), 'tense');
assert.throws(() => normalizeSituation({ tenseAt: 6 }), /über/);
assert.throws(() => normalizeSituation({ criticalAt: 99 }), /2 bis 30/);
assert.deepEqual([normalizeSituation({ tenseAt: 3, criticalAt: 8 }).tenseAt, SITUATION_DEFAULTS.criticalAt], [3, 5]);
console.log('SITUATION-OK');
