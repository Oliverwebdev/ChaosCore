// README-Prüfung vor einem Release (scripts/check-readme.mjs), ohne Server.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { READMES, readmeProblems } = await import('../scripts/check-readme.mjs');

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
for (const file of Object.keys(READMES)) {
  const text = read(file), re = READMES[file];
  // Die echten READMEs müssen lesbar bleiben: sonst griffe die Prüfung beim nächsten Umformulieren ins Leere
  for (const k of ['status', 'mod']) assert.match(text, re[k], `${file}: ${k} nicht gefunden`);

  const [, ver] = text.match(re.status), [, mod] = text.match(re.mod);
  const now = { version: `${ver}.0`, mod, beta: !!text.match(re.status)[2] };
  assert.deepEqual(readmeProblems(file, text, now), [], `${file}: passt zur beschriebenen Version`);

  // Vergessen: neue Version, andere Mod, Beta-Zusatz falsch
  assert.equal(readmeProblems(file, text, { ...now, version: '99.0.0' }).length >= 2, true, `${file}: neue Version fällt auf`);
  assert.match(readmeProblems(file, text, { ...now, mod: '9.9.9' }).join(), /mod .*9\.9\.9/);
  assert.match(readmeProblems(file, text, { ...now, beta: !now.beta }).join(), /test status/);
  assert.match(readmeProblems(file, '', now).join(), /not found/);
}

// Ankündigung und "schon in main" dürfen das veröffentlichte Release nicht mehr nennen
const de = (extra) => `aktuell **3.0** (Zomboid-Mod 1.8.0)\n| **3.0** | x |\n${extra}`;
const rel = { version: '3.0.0', mod: '1.8.0', beta: false };
assert.deepEqual(readmeProblems('README.de.md', de(''), rel), []);
assert.deepEqual(readmeProblems('README.de.md', de('**Als Nächstes: 3.1, mehr**'), rel), []);
assert.match(readmeProblems('README.de.md', de('**Als Nächstes: 3.0, die erste**'), rel).join(), /roadmap/);
assert.match(readmeProblems('README.de.md', de('### Was für 3.0 schon in `main` liegt'), rel).join(), /no longer true/);
assert.match(readmeProblems('README.de.md', de('| **2.7 Beta** | x |'), rel).join(), /exactly one bold row/);

console.log('README-CHECK-OK');
