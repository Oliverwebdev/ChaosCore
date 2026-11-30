# Teststand

Ergebnis-Begriffe: `BESTANDEN` · `TEILWEISE` · `NICHT GETESTET` · `NICHT AUSFÜHRBAR` ·
`FEHLGESCHLAGEN` · `BLOCKIERT (Umgebung/Zugang)`

| Datum | Abschnitt | Test | Ergebnis | Hinweise |
| --- | --- | --- | --- | --- |
| 2026-11-30 | Ausgang (main 429b3dd) | `npm test` (174 Tests) | BESTANDEN | auch auf GitHub (Linux) |
| 2026-11-30 | Ausgang | `npm run test:windows` | BESTANDEN (6), 4 nur unter Windows | Windows-Teil läuft auf GitHub |

## Fehlende Tests (bekannt)

- Echte Dienste: Google, TikTok, KI-Anbieter, echte Bits – BLOCKIERT (Zugangsdaten / Olivers Konto)
- Ingame CS2 / Project Zomboid – BLOCKIERT (nur auf Olivers PC)
- Installer/Update/Deinstallation automatisiert – NICHT GETESTET
- Lasttest (viele Einlösungen gleichzeitig) – NICHT GETESTET
