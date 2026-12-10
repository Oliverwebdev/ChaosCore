// Baukasten 2.0: Wenn-dann je Schritt (Prüfung, Auswertung fail-closed, Klartext, Risiko des sonst-Zweigs).
import assert from 'node:assert/strict';
const { modEffectProblem, stepIfProblem, stepIfMet, describeModEffect, gameSteps, effectRisk } = await import('../src/games/pz-effects.js');
const { itemsOfActions } = await import('../src/games/pz-blocks.js');

const msg = (t) => ({ game: { cmd: 'message', args: { text: t } } });
// Prüfung
assert.equal(stepIfProblem({}), 'braucht mindestens eine Bedingung');
assert.match(stepIfProblem({ night: true, day: true }), /zugleich/);
assert.match(stepIfProblem({ minHp: 120 }), /zwischen 0 und 100/);
assert.match(stepIfProblem({ foo: 1 }), /unbekannte/);
assert.equal(stepIfProblem({ minZombies: 5, outside: true }), null);
assert.match(modEffectProblem({ combo: [{ ...msg('a'), if: { night: true } }, msg('b')] }), /erste Schritt/);
assert.match(modEffectProblem({ pool: [{ ...msg('a'), weight: 1 }, { ...msg('b'), weight: 1, if: { night: true } }] }), /nur in einer Kombi/);
assert.match(modEffectProblem({ combo: [msg('a'), { ...msg('b'), if: { night: true }, else: { game: { cmd: 'nope' } } }] }), /else/);
assert.match(modEffectProblem({ combo: [msg('a'), { ...msg('b'), if: { night: true }, else: { game: { cmd: 'hardcore', args: {} } } }] }), /Hardcore|else/);
assert.equal(modEffectProblem({ combo: [msg('a'), { ...msg('b'), if: { night: true }, else: msg('c') }] }), null);

// Auswertung: fail-closed bei fehlenden Werten
const st = { connected: true, hour: 23, outside: true, hp: 80, zombiesNear: 2, hpOk: true, nearOk: true };
assert.deepEqual(stepIfMet({ night: true }, st), { ok: true, unknown: false });
assert.equal(stepIfMet({ day: true }, st).ok, false);
assert.equal(stepIfMet({ inside: true }, st).ok, false);
assert.equal(stepIfMet({ minHp: 50, maxZombies: 3 }, st).ok, true);
assert.equal(stepIfMet({ minZombies: 3 }, st).ok, false);
assert.deepEqual(stepIfMet({ minHp: 10 }, { ...st, hpOk: false }), { ok: false, unknown: true }, 'Leben nicht lesbar -> nicht erfüllt');
assert.deepEqual(stepIfMet({ maxZombies: 10 }, { ...st, nearOk: false }), { ok: false, unknown: true });
assert.deepEqual(stepIfMet({ night: true }, { connected: false, hour: 23 }), { ok: false, unknown: true }, 'Mod getrennt');
assert.deepEqual(stepIfMet(undefined, {}), { ok: true, unknown: false });

// Klartext, Bausteinliste, Risiko und Gegenstände schließen den sonst-Zweig ein
const eff = { combo: [msg('a'), { ...msg('b'), if: { night: true }, else: { game: { cmd: 'zombies', args: { count: 3 } } } }] };
assert.match(describeModEffect(eff), /wenn nachts: .*sonst/);
assert.match(describeModEffect(eff, 'en'), /if at night: .*otherwise/);
assert.equal(gameSteps(eff).length, 3);
assert.equal(effectRisk(eff).risk, 'critical', 'sonst-Zweig mit Zombies zählt fürs Risiko');
const items = itemsOfActions([{ effect: { combo: [msg('a'), { ...msg('b'), if: { night: true }, else: { game: { cmd: 'give', args: { items: ['Base.Axe'] } } } }] } }]);
assert.deepEqual(items, [['Base.Axe']]);
console.log('BUILDER-OK');
