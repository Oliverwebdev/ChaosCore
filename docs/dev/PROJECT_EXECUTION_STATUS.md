# ChaosCore – Arbeitsstand (Wiederaufnahme-Datei)

Diese Datei ist der Einstieg für jede neue Arbeitssitzung. Zuerst diese Datei, dann
`IMPLEMENTATION_CHECKLIST.md`, `TEST_STATUS.md`, `DECISIONS_AND_NOTES.md` lesen und gegen
`git log` / `git status` prüfen.

> **Veraltet ab „Meilensteine“:** Der Teil darunter beschreibt den Stand von 2.2 (Dezember 2026, Anfang). Aktueller
> Stand: Version laut `package.json`, Ingame-Abnahme und offene Fehler in [`TEST_STATUS.md`](TEST_STATUS.md),
> Änderungen in [`CHANGELOG.md`](../../CHANGELOG.md).

## Rahmen

- Arbeit direkt auf `main` (Olivers Festlegung vom 11.12.2026). Version 2.7.0 (Beta), Zomboid-Mod 1.7.1.
- Commits als `WebDevOli`, englische Commit-Texte, keine Tool-/KI-Hinweise im Repo.
- Kein Release, keine Signatur ohne Olivers ausdrückliche Freigabe.
- Tests: `npm test` (~5 min, enthält den Lua-Test, wenn `lupa` installiert ist; in der CI Pflicht), `npm run test:windows`, `npm run lint` (ESLint vorher mit `npm i --no-save eslint@9 @eslint/js@9 globals@17` holen). Nach jedem Lauf `rm -rf data`.
- Roadmap (Stand 06.12.2026): Phase 0 Aufräumen, 1 Datensicherheit, 2 Testsystem, 3 Ingame-Nachweis und Release 2.3, danach Architektur und Szenen. Die Branches 2.3-leibwaechter, 2.4-statistik und zomboid-neon-overlay sind verworfen.

## Meilensteine

| # | Meilenstein | Status |
| --- | --- | --- |
| M0 | Branch, Arbeitsdokumente | erledigt |
| M1 | Name überall ChaosCore (inkl. CS2-Datei chaoscore.cfg) | erledigt |
| M2 | Twitch-Clips mit Titel und Länge | erledigt |
| M3 | Uploads YouTube/TikTok als Zusatzmodul | erledigt |
| M4 | Automatische Sicherungen + Wiederherstellen | erledigt |
| M5 | Hotkeys Pause / Überspringen | erledigt |
| M6 | Diagnosezentrum | erledigt |
| M7 | server.js aufteilen | erledigt (Roadmap Phase 4): Routen in src/routes/, nur update/channel und update/install bleiben in server.js; config.js und engine.js ebenfalls in Module zerlegt |
| M8 | Spiel-Pakete, Spiele-Auswahl, Ein-Klick-Wechsel | erledigt (automatisch getestet) |
| M9 | Project Zomboid | umgesetzt, automatisch getestet; **Test im echten Spiel offen** |
| M10 | Doku, Abschlussprüfung, Testbuild | erledigt (Testbuild dev.22 lokal gebaut) |

## Aktueller Stand

- Branch `claude/project-thread-uk4t7c` (PR 2), Stand 06.12.2026: Roadmap Phase 1 bis 5 umgesetzt, `npm test` 195/195
  (mit Playwright und Lua-Test), Lint grün. Phase 1 Datensicherheit, Phase 2 Tests/CI, Phase 3 Mod 1.4.1 + Ingame-Testplan +
  Release-Schutz, Phase 4 Module + Einlösungs-Zeitleiste + ARCHITECTURE.md, Phase 5 Szenen, Helfer gegen Chaos,
  Überlebens-Chronik, Spenderspuren. Alles nur automatisch getestet; Ingame-Prüfung nach `docs/dev/INGAME-TESTPLAN.md`.
  Offen aus der Roadmap: 2.3 (run-test.js in Suiten aufteilen).

- Letzter Lauf: `npm test` 185/185, Lua-Mod OK (Mod 1.2.0). Effekt-Katalog 3 mit Kern-Effekten, Baukasten (Kombi,
  Zufallstopf, Schutzschild, Stärke, Bedingungen), Stream-Check, Twitch-Plätze, Hardcore (aus, nur Bits, Countdown,
  Abbruch), Zuverlässigkeit (Quittung bis 60 s, offene Befehle überstehen Neustart), Zomboid-Theme. Danach: Unterreiter
  in allen Bereichen, neue Bereiche OBS und ChaosCore & PC, Figur-Statistik (Mod 1.3.0). Testbuild dev.27.
- Nächster Schritt: Oliver testet auf Windows (CS2 unverändert? Zomboid im Test-Spielstand, Mod 1.1.0 neu installieren), dann Merge.
- Offene Rückfrage: Not-Aus beendet jetzt laufende Wellen in der Mod (Annahme) - so gewollt?

## Offene Punkte

- Zomboid im echten Spiel (Build 42) prüfen: Mod laden, Verbindungstest, jeder Baustein einmal.
- Viewpoint-Overlay-Position (eigenes Layout-Preset) – noch nicht gemacht.
- Zwischendateien/Logs nach %LOCALAPPDATA% – bewusst nicht gemacht (Datenordner ist schon %APPDATA%, Umzug riskant).
- Zomboid-Effekte im Effekt-Editor bearbeiten (Werte ändern): bisher nur Preis/An-Aus und KI-Bauer.

## Voraussetzungen / Blocker

- Ingame-Tests (CS2, Project Zomboid) nur auf Olivers Windows-PC möglich.
