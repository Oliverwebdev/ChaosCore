// Ressourcen-Anzeige: der Start zählt nicht als Spitze, die Ampel braucht 30 s Last am Stück
import assert from 'node:assert/strict';
import { Resources } from '../src/resources.js';

let t = 0;
const r = new Resources({ everyMs: 1e9, warmupMs: 60000, now: () => t });
r.close();
const mem = { rss: 100 * 1048576, heapUsed: 50 * 1048576 };
const at = (ms, pct) => { t = ms; r.record(pct, mem); return r.publicState(); };

let s = at(10000, 40);
assert.equal(s.warmup, true);
assert.equal(s.level, 'ok', 'Startspitze ist kein Fehler');
assert.equal(s.peakCpu, 0, 'Startspitze zählt nicht als Spitze');
s = at(70000, 40);
assert.equal(s.warmup, false);
assert.equal(s.level, 'ok', 'eine einzelne hohe Messung reicht nicht');
at(80000, 40);
s = at(90000, 40);
assert.equal(s.level, 'warn', '30 s Last am Stück');
assert.equal(s.peakCpu, 40);
at(100000, 1); at(110000, 1);
s = at(120000, 1);
assert.equal(s.level, 'ok', 'wieder ruhig');
t = 140000; r.record(1, { rss: 500 * 1048576, heapUsed: 0 });
assert.equal(r.publicState().level, 'warn', 'viel Speicher');
console.log('RESOURCES-OK');
