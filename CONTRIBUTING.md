# Contributing to ChaosCore

Thanks for wanting to help! *Deutsch weiter unten.*

Please follow our [Code of Conduct](CODE_OF_CONDUCT.md). Questions? See [SUPPORT.md](SUPPORT.md) and the [FAQ](docs/FAQ.md).

## Ways to help
- **Report bugs** with the bug template. The dashboard's *"Create error report"* button bundles
  everything useful without secrets.
- **Suggest effects or games** with the idea template — the best ideas come from streams.
- **Send pull requests.** For bigger changes please open an issue first so we can agree on the approach.

## Development
- Start with [docs/dev/ARCHITECTURE.md](docs/dev/ARCHITECTURE.md) (German): modules, the life of a redemption,
  the contract a new game must fulfil and the safety rules that never change.
- Node.js ≥ 22.13, no npm dependencies. `npm start` runs the server, `npm test` runs the full
  self-test against a simulated Twitch, OBS and Zomboid mod (about 5 minutes). It must stay green.
  Install the Python package `lupa` (`pip install lupa`) so the Lua mod test runs too; in CI it is mandatory.
- `npm run test:unit` runs only the unit tests (`test/unit-*.mjs`) in about a second;
  `npm run test:unit -- scenes db` runs only files whose name contains one of the words. Put new logic
  that does not need a running server into a unit test there.
- `UCC_TEST_GREP="Bits-Vorrang|Szenen" npm test` runs only matching tests of the full self-test (setup and
  server start always run). Tests share one server and some build on earlier ones, so a selected test may
  fail alone; use it to reproduce a single failure, then run the full suite.
- `npm run lint` checks for real error sources (undefined names, unused variables, ...), not formatting.
  ESLint is not a dependency; fetch it once with `npm i --no-save eslint@9 @eslint/js@9 globals@17`.
- Settings files are written with `writeJsonAtomic()` from `src/atomic-file.js`, never with a bare
  `fs.writeFileSync()`: a crash mid-write must not leave a broken file behind.
- Database schema changes go into the numbered `MIGRATIONS` list in `src/db.js` (append only).
- Keep changes small and focused. CS2 behavior is protected by a reference test
  (`scripts/cs2-reference.mjs`) — if you change an effect on purpose, regenerate it with
  `node scripts/cs2-reference.mjs --write` and explain why in the PR.
- Input-related changes (AutoHotkey runner, focus handling) can only be verified on Windows —
  please say in the PR what you tested there.
- User-facing text goes into `locale/de.json` **and** `locale/en.json`.
- Changed a built-in effect list (`config/actions*.default.json`)? Run `npm run docs:effects` to regenerate the
  effect catalog (`docs/EFFECTS.md`, `docs/EFFEKTE.md`); a unit test fails while it is out of date.
- Safety first: no feature may send input outside the game window, run chat text as commands, or
  weaken the preset-import checks.

## License
By contributing you agree that your work is licensed under the GNU GPL v3.0 or later.

---

## Mitmachen (Deutsch)
- **Fehler** über die Vorlage „Bug report" melden — der Knopf „Fehlerbericht erstellen" im
  Dashboard bündelt alles Nötige ohne Geheimnisse.
- **Ideen** für Effekte oder Spiele über die Vorlage „Idee".
- **Pull Requests** gern; bei größeren Änderungen bitte vorher ein Issue öffnen.
- Einstieg in den Code: [docs/dev/ARCHITECTURE.md](docs/dev/ARCHITECTURE.md).
- `npm test` muss grün bleiben (schnell zwischendurch: `npm run test:unit`), Texte immer in `locale/de.json` und `locale/en.json`.
- Effektlisten geändert? `npm run docs:effects` erzeugt den Effektkatalog neu.
- Es gilt der [Verhaltenskodex](CODE_OF_CONDUCT.md).
- Mit einem Beitrag stimmst du zu, dass er unter der GPL v3.0 oder neuer steht.
