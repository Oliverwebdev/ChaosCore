// Szenen-Prüfung (validate.js): Form, Verweise, keine Verschachtelung, keine Sondereffekte.
import assert from 'node:assert/strict';
const { sceneProblem, sceneRefProblem, actionsFileProblem, actionProblem } = await import('../src/validate.js');
assert.equal(sceneProblem({ warnSec: 5 }), null);
assert.match(sceneProblem({}), /braucht/);
assert.match(sceneProblem({ warnSec: 31 }), /0 bis 30/);
assert.match(sceneProblem({ warnText: 'a\u0007' , warnSec: 1}), /Warntext/);
assert.match(sceneProblem({ foo: 1 }), /unbekannte Feld/);
const byId = new Map([['a', { id: 'a', title: 'A', scene: { warnSec: 1 } }], ['b', { id: 'b', title: 'B' }], ['c', { id: 'c', title: 'C', effect: { dynamic: 'curse' } }]]);
assert.equal(sceneRefProblem({ id: 'x', scene: { after: 'b' } }, byId), null);
assert.match(sceneRefProblem({ id: 'x', scene: { after: 'a' } }, byId), /verschachteln/);
assert.match(sceneRefProblem({ id: 'x', scene: { cleanup: 'c' } }, byId), /Sondereffekt/);
assert.match(sceneRefProblem({ id: 'x', scene: { cleanup: 'x' } }, byId), /selbst/);
const cats = { s: { cooldownSec: 1, perUser: 1, chaos: 1, color: '#000000' } };
const act = (id, extra = {}) => ({ id, title: id, cost: 10, category: 's', effect: { steps: ['wait 100'] }, ...extra });
assert.equal(actionsFileProblem({ categories: cats, actions: [act('m', { scene: { warnSec: 2, after: 'p' } }), act('p')] }, { keys: {}, policy: {} }), null);
assert.match(actionsFileProblem({ categories: cats, actions: [act('m', { scene: { after: 'zz' } })] }, { keys: {}, policy: {} }), /gibt es nicht/);
assert.match(actionProblem(act('m', { effect: { dynamic: 'curse' }, scene: { warnSec: 2 } }), { categories: cats, keys: {}, policy: {} }), /Sondereffekte/);
console.log('SCENE-OK');
