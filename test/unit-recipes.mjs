// Stream-Rezepte (recipes.js), ohne Server.
import assert from 'node:assert/strict';
const { BUILTIN, LEVERS, cleanSet, gameOf, leverPatches, localizedBuiltin, matchingRecipe, ownFromCurrent, readLevers, recipeChanges } = await import('../src/recipes.js');

const pzCfg = () => ({ game: { profile: 'pz' }, server: { locale: 'de' }, pz: { balance: 'balanced', mercy: true }, factions: { enabled: false }, communityGoal: { name: 'x' }, engine: { maxQueue: 3 }, autoIdle: { enabled: false, whitelist: [] } });

// Lesen: nur Stellschrauben des Spiels, Endspurt-Fenster nur beim Endspurt
assert.equal(gameOf(pzCfg()), 'pz'); assert.equal(gameOf({ game: { profile: 'cs2' } }), 'cs2');
assert.deepEqual(readLevers(pzCfg()), { balance: 'balanced', mercy: true, factions: false, goalKind: 'chaos', maxQueue: 3, autoIdle: false });
assert.deepEqual(Object.keys(readLevers({ ...pzCfg(), game: { profile: 'cs2' } })).sort(), ['autoIdle', 'goalKind', 'maxQueue']);

// Prüfen: Unbekanntes und falsche Werte werden abgelehnt, fremde Spiele still übergangen
assert.throws(() => cleanSet({ price: 2 }, 'pz'), /Unbekannte Einstellung/);
assert.throws(() => cleanSet({ balance: 'brutal' }, 'pz'), /Ungültiger Wert/);
assert.throws(() => cleanSet({ maxQueue: 0 }, 'pz'), /Ungültiger Wert/);
assert.throws(() => cleanSet({ balance: 'hard' }, 'cs2'), /ohne Einstellungen für dieses Spiel/);
assert.deepEqual(cleanSet({ balance: 'hard', maxQueue: 2 }, 'cs2'), { maxQueue: 2 });
assert.deepEqual(cleanSet({ goalKind: 'chaos', goalWindowMin: 15 }, 'pz'), { goalKind: 'chaos' }, 'Fenster ohne Endspurt fällt weg');

// Alle mitgelieferten Rezepte sind gültig, ändern nie Preise/Hardcore und lassen die Gnadenregel an
for (const r of BUILTIN) {
  assert.doesNotThrow(() => cleanSet(r.set, r.game), r.id);
  assert.ok(Object.keys(r.set).every((k) => LEVERS[k]), r.id);
  if (r.game === 'pz') assert.equal(r.set.mercy, true, `${r.id}: Gnadenregel bleibt an`);
  assert.ok(r.de[0] && r.de[1] && r.en[0] && r.en[1], `${r.id}: Texte`);
}
assert.ok(localizedBuiltin('cs2', 'en').every((r) => r.game === 'cs2' && r.builtin && /[a-z]/.test(r.name)));

// Vorschau: nur was sich ändert
const c = pzCfg();
const night = BUILTIN.find((r) => r.id === 'night');
const ch = recipeChanges(c, cleanSet(night.set, 'pz'));
assert.deepEqual(ch, [{ key: 'balance', from: 'balanced', to: 'hard' }, { key: 'maxQueue', from: 3, to: 4 }, { key: 'autoIdle', from: false, to: true }]);
assert.deepEqual(leverPatches(ch), { pz: { balance: 'hard' }, queue: { maxQueue: 4 }, autoIdle: { enabled: true } });
// Endspurt: Fenster wird mitgeändert
const short = recipeChanges(c, cleanSet(BUILTIN.find((r) => r.id === 'short').set, 'pz'));
assert.deepEqual(leverPatches(short).goal, { kind: 'sprint', windowMin: 15 });
assert.deepEqual(leverPatches([{ key: 'factions', to: true }, { key: 'mercy', to: false }]), { factions: { enabled: true }, pz: { mercy: false } });

// Passendes Rezept erkennen
c.pz.balance = 'hard'; c.engine.maxQueue = 4; c.autoIdle.enabled = true;
assert.equal(matchingRecipe(c, localizedBuiltin('pz')), 'night');
c.engine.maxQueue = 5;
assert.equal(matchingRecipe(c, localizedBuiltin('pz')), null);

// Eigenes Rezept = aktueller Stand
const o = ownFromCurrent(c, '  Freitag  ', 1000);
assert.equal(o.name, 'Freitag'); assert.equal(o.game, 'pz'); assert.equal(o.set.maxQueue, 5); assert.ok(o.id.startsWith('own-'));
assert.throws(() => ownFromCurrent(c, ' '), /Namen/);
assert.equal(matchingRecipe(c, [o]), o.id);
console.log('RECIPES-OK');
