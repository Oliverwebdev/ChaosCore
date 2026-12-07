// Leistung der Overlays in OBS (overlay-perf.js), ohne Server.
import assert from 'node:assert/strict';
const { OverlayPerf, normalizeReport, verdict, STALE_MS } = await import('../src/overlay-perf.js');

assert.equal(normalizeReport(null), null);
assert.equal(normalizeReport({ fps: 'x', longMs: 0, nodes: 1 }), null, 'ungültige Zahl');
assert.equal(normalizeReport({ fps: 60, longMs: -1, nodes: 1 }), null, 'negativ');
assert.equal(normalizeReport({ fps: 999, longMs: 0, nodes: 1 }), null, 'zu groß');
assert.deepEqual(normalizeReport({ id: 'history,queue<script>', fps: 59.94, longMs: 12.34, nodes: 300.4, lite: 'ja' }), { id: 'history,queuescript', fps: 59.9, longMs: 12.3, nodes: 300, lite: false });
assert.equal(verdict({ fps: 60, longMs: 10 }), 'ok');
assert.equal(verdict({ fps: 60, longMs: 400 }), 'heavy');
assert.equal(verdict({ fps: 12, longMs: 0 }), 'slow');
assert.equal(verdict({ fps: 0, longMs: 0 }), 'ok', '0 = ausgeblendete Quelle, kein Urteil');

let now = 1_000_000;
const p = new OverlayPerf({ now: () => now });
assert.ok(p.report({ id: 'all', fps: 60, longMs: 5, nodes: 400 }));
assert.ok(!p.report({ id: 'all', fps: 60, longMs: 5, nodes: 400 }), 'zu schnell hintereinander');
now += 6000;
assert.ok(p.report({ id: 'all', fps: 15, longMs: 5, nodes: 400 }));
assert.equal(p.list()[0].verdict, 'slow');
for (let i = 0; i < 11; i++) assert.ok(p.report({ id: 'o' + i, fps: 60, longMs: 0, nodes: 1 }));
assert.ok(!p.report({ id: 'zuviel', fps: 60, longMs: 0, nodes: 1 }), 'höchstens 12 Overlays');
now += STALE_MS + 1;
assert.equal(p.list().length, 0, 'alte Meldungen verfallen');
console.log('OVERLAY-PERF-OK');
