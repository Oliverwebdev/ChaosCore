// Der Effekt-Katalog für Besucher (docs/EFFECTS.md, docs/EFFEKTE.md) muss zu den eingebauten Effektlisten passen.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { build } = await import('../scripts/effects-catalog.mjs');
for (const [loc, file] of [['en', 'docs/EFFECTS.md'], ['de', 'docs/EFFEKTE.md']]) {
  const want = build(loc);
  assert.equal(fs.readFileSync(file, 'utf8'), want, `${file} ist veraltet: node scripts/effects-catalog.mjs ausführen`);
  assert.ok(!/undefined|NaN/.test(want), `${file} enthält undefined/NaN`);
}
console.log('EFFECTS-CATALOG-OK');
