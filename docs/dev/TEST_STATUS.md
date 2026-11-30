# Teststand

Ergebnis-Begriffe: `BESTANDEN` · `TEILWEISE` · `NICHT GETESTET` · `NICHT AUSFÜHRBAR` ·
`FEHLGESCHLAGEN` · `BLOCKIERT (Umgebung/Zugang)`

| Datum | Abschnitt | Test | Ergebnis | Hinweise |
| --- | --- | --- | --- | --- |
| 2026-11-30 | Ausgang (main 429b3dd) | `npm test` (174 Tests) | BESTANDEN | auch auf GitHub (Linux) |
| 2026-11-30 | Ausgang | `npm run test:windows` | BESTANDEN (6), 4 nur unter Windows | Windows-Teil läuft auf GitHub |
| 2026-11-30 | M1+M2 | `npm test` | BESTANDEN 174/174 | Binds-Referenz neu erzeugt (Version 12); Clip-Titel/-Länge im Twitch-Mock geprüft |
| 2026-11-30 | M3–M5 | `npm test` | BESTANDEN 176/176 | neu: Sicherungen (Einheit + API), Hotkeys (API + Skript-Prüfung) |
| 2026-11-30 | M3–M5 | `npm run test:windows` | BESTANDEN 6, 4 nur Windows | |
| 2026-11-30 | M5 | Hotkeys im Spiel (AutoHotkey) | NICHT AUSFÜHRBAR hier | nur auf Windows mit AutoHotkey prüfbar – Oliver |
| 2026-11-30 | M4 | Wiederherstellen mit echtem Neustart unter Windows | NICHT AUSFÜHRBAR hier | Ablauf (vormerken → beim Start zurückspielen) automatisch getestet, Windows-Neustart nicht |

## Fehlende Tests (bekannt)

- Echte Dienste: Google, TikTok, KI-Anbieter, echte Bits – BLOCKIERT (Zugangsdaten / Olivers Konto)
- Ingame CS2 / Project Zomboid – BLOCKIERT (nur auf Olivers PC)
- Installer/Update/Deinstallation automatisiert – NICHT GETESTET
- Lasttest (viele Einlösungen gleichzeitig) – NICHT GETESTET
