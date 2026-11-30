# ChaosCore – Arbeitsstand (Wiederaufnahme-Datei)

Diese Datei ist der Einstieg für jede neue Arbeitssitzung. Zuerst diese Datei, dann
`IMPLEMENTATION_CHECKLIST.md`, `TEST_STATUS.md`, `DECISIONS_AND_NOTES.md` lesen und gegen
`git log` / `git status` prüfen.

## Rahmen

- Branch: `feature/2.2-produkt-basis` (von `main` @ 429b3dd, Version 2.1.0)
- Merge nach `main` erst nach Olivers Test.
- Commits als `WebDevOli`, englische Commit-Texte, keine Tool-/KI-Hinweise im Repo.
- Kein Release, keine Signatur ohne Olivers ausdrückliche Freigabe.
- Tests: `npm test` (~5 min), `npm run test:windows`. Nach jedem Lauf `rm -rf data`.

## Meilensteine

| # | Meilenstein | Status |
| --- | --- | --- |
| M0 | Branch, Arbeitsdokumente | erledigt |
| M1 | Name überall ChaosCore | offen |
| M2 | Twitch-Clips mit Titel und Länge | offen |
| M3 | Uploads YouTube/TikTok als ausgeblendetes Modul | offen |
| M4 | Automatische Sicherungen + Wiederherstellen | offen |
| M5 | Hotkeys Pause / Überspringen | offen |
| M6 | Diagnosezentrum im Dashboard | offen |
| M7 | Große Dateien aufteilen (server.js-Routen zuerst) | offen |
| M8 | Spiel-Pakete: spiel-offene Einrichtung, Profile pro Spiel (Bits, Belohnungen), Ein-Klick-Wechsel | offen |
| M9 | Project Zomboid: Adapter, Lua-Mod, Aktionen, Overlay-Design, Effekt-Clips | offen (Spiel-Test nur auf Olivers PC) |
| M10 | Doku, Abschlussprüfung, Testbuild | offen |

## Aktueller Stand

- Aktueller Meilenstein: M1
- Zuletzt geändert: Arbeitsdokumente angelegt.
- Nächster Schritt: M1 – Altnamen „UNKNOWN Chat Control“ in `src/product.js`, `src/cs2.js` (Bind-Kopf, Binds-Version erhöhen), `scripts/doctor.js`, Tests/Fixtures.

## Bekannte Fehler

- keine neuen

## Voraussetzungen / Blocker

- Ingame-Tests (CS2, Project Zomboid) nur auf Olivers Windows-PC möglich.
- Upload-App-Daten (Google/TikTok) fehlen – Uploads werden ohnehin Zusatzmodul.
