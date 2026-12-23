// Stops a release while README.md or README.de.md still describe an older version.
// The release workflow only updates the download links; the text has to be written by hand.
// Used by .github/workflows/release.yml before building, also by hand:
//   node scripts/check-readme.mjs            next release is a beta
//   node scripts/check-readme.mjs --stable   next release is not a pre-release
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export const READMES = {
  'README.md': { status: /\bcurrently \*\*(\d+\.\d+)( beta)?\*\*/i, mod: /\(Zomboid mod (\d+\.\d+\.\d+)/, next: /\*\*Next: (\d+\.\d+)/, pending: /^#+ .*already in `main` for (\d+\.\d+)/m },
  'README.de.md': { status: /\baktuell \*\*(\d+\.\d+)( beta)?\*\*/i, mod: /\(Zomboid-Mod (\d+\.\d+\.\d+)/, next: /\*\*Als Nächstes: (\d+\.\d+)/, pending: /^#+ .*für (\d+\.\d+) schon in `main`/m },
};

const num = (v) => { const [a, b] = v.split('.').map(Number); return a * 1000 + b; };

// List of problems for one README; empty = fits the release
export function readmeProblems(file, text, { version, mod, beta }) {
  const re = READMES[file];
  const want = version.split('.').slice(0, 2).join('.');
  const label = want + (beta ? ' beta' : '');
  const out = [];
  const status = text.match(re.status);
  if (!status) out.push('test status: sentence with the current version not found');
  else if (status[1] !== want || !!status[2] !== beta) out.push(`test status says ${status[1]}${status[2] || ''}, the release is ${label}`);
  const modFound = text.match(re.mod);
  if (!modFound) out.push('test status: Zomboid mod version not found');
  else if (modFound[1] !== mod) out.push(`test status says Zomboid mod ${modFound[1]}, the release contains ${mod}`);
  const rows = [...text.matchAll(/^\| \*\*(\d+\.\d+)( beta)?\*\* \|/gim)];
  if (rows.length !== 1 || rows[0][1] !== want || !!rows[0][2] !== beta) out.push(`version table: exactly one bold row for ${label} expected, found ${rows.map((r) => r[1] + (r[2] || '')).join(', ') || 'none'}`);
  const next = text.match(re.next);
  if (next && num(next[1]) <= num(want) && !(beta && next[1] === want)) out.push(`roadmap still announces ${next[1]} as the next version`);
  const pending = text.match(re.pending);
  if (pending && num(pending[1]) <= num(want)) out.push(`the section "already in main for ${pending[1]}" is no longer true once this is released`);
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const mod = fs.readFileSync(path.join(ROOT, 'games/pz/mod/ChaosCore/42/mod.info'), 'utf8').match(/^modversion=(.+)$/m)[1].trim();
  const beta = !process.argv.includes('--stable');
  let failed = false;
  for (const file of Object.keys(READMES)) {
    for (const p of readmeProblems(file, fs.readFileSync(path.join(ROOT, file), 'utf8'), { version, mod, beta })) {
      failed = true;
      console.error(`${process.env.GITHUB_ACTIONS ? `::error file=${file}::` : '✖ '}${file}: ${p}`);
    }
  }
  if (failed) { console.error('Update the text in both READMEs first, then start the release again. Nothing was built.'); process.exit(1); }
  console.log(`✔ README.md and README.de.md fit ${version}${beta ? ' beta' : ''} (Zomboid mod ${mod}).`);
}
