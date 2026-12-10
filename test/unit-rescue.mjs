// Rettungsaufruf: Start nur eingeschaltet und nach Abklingzeit, Zählen, Erfolg, Ablauf, Einstellungen, Chatzeilen.
import assert from 'node:assert/strict';
const { RescueCall, normalizeRescue, rescueChatLine, RESCUE_DEFAULTS } = await import('../src/rescue.js');
assert.equal(RESCUE_DEFAULTS.enabled, false, 'ab Werk aus');
assert.throws(() => normalizeRescue({ seconds: 5 }), /20 bis 180/);
assert.throws(() => normalizeRescue({ actionId: '../x' }), /Ungültig/);
assert.equal(normalizeRescue({ enabled: true, need: 2 }).need, 2);
let t = 1_000_000;
const r = new RescueCall({ now: () => t });
const ev = [];
for (const k of ['start', 'progress', 'success', 'expired']) r.on(k, (d) => ev.push([k, d.got ?? null]));
const cfg = normalizeRescue({ enabled: true, need: 2, seconds: 60, cooldownMin: 20 });
assert.equal(r.maybeStart({ ...cfg, enabled: false }), false, 'aus = kein Aufruf');
assert.equal(r.contribute('Lena'), false, 'ohne Aufruf zählt nichts');
assert.equal(r.maybeStart(cfg), true);
assert.equal(r.maybeStart(cfg), false, 'nur einer gleichzeitig');
r.contribute('Lena'); r.contribute('lena');
assert.deepEqual(ev.map((e) => e[0]), ['start', 'progress', 'progress', 'success']);
assert.equal(r.view(), null);
// Abklingzeit
t += 5 * 60000; assert.equal(r.maybeStart(cfg), false, 'Abklingzeit');
t += 16 * 60000; assert.equal(r.maybeStart(cfg), true);
r.contribute('Tom');
t += 61000; r.tick();
assert.equal(ev.at(-1)[0], 'expired'); assert.equal(r.contribute('Tom'), false, 'nach Ablauf zählt nichts');
// Chatzeilen
assert.match(rescueChatLine('start', { need: 3, until: Date.now() + 60000 }), /Rettungsaufruf! 3× Hilfe in 60 s/);
assert.match(rescueChatLine('success', { helpers: ['Lena', 'Tom'] }, 'en'), /thanks Lena, Tom/);
console.log('RESCUE-OK');
