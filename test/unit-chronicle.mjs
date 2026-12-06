// Überlebens-Chronik (games/pz-chronicle.js): Kopf, beide Seiten, höchstens 80 Zeichen, Steuerzeichen raus.
import assert from 'node:assert/strict';
const { chronicleText } = await import('../src/games/pz-chronicle.js');
assert.equal(chronicleText({ hours: 3.7, users: {} }), 'Chronik · 3 Std. · noch ohne Hilfe und Chaos');
assert.equal(chronicleText({ hours: 3, users: {} }, { locale: 'en' }), 'Chronicle · 3 h · no help, no chaos yet');
assert.equal(chronicleText({ hours: 30, users: { Anna: { help: 3, harm: 0 }, Kai: { help: 0, harm: 2 }, Ben: { help: 3, harm: 1 } } }, { days: 1 }),
  'Tag 1 überlebt · ♥ Anna 3, Ben 3 · ☠ Kai 2, Ben 1');
const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`Zuschauer_mit_langem_Namen${i}`, { help: 30 - i, harm: i % 3 }]));
const t = chronicleText({ hours: 10, users: many });
assert.ok(t.length <= 80, t);
assert.ok(/♥ /.test(t) && /☠ /.test(t), `beide Seiten: ${t}`);
assert.ok(!/[\u0000-\u001f]/.test(chronicleText({ hours: 1, users: { 'Böse\nZeile': { help: 1, harm: 0 } } })));
console.log('CHRONICLE-OK');
