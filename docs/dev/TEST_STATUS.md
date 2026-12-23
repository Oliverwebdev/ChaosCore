# Teststand

Ergebnis-Begriffe: `BESTANDEN` · `TEILWEISE` · `NICHT GETESTET` · `NICHT AUSFÜHRBAR` ·
`FEHLGESCHLAGEN` · `BLOCKIERT (Umgebung/Zugang)`

## Abnahme im echten Spiel (je Version)

Eine Zeile je Version. Erst wenn hier „BESTANDEN“ steht, gilt eine Version als im echten Spiel geprüft;
bis dahin bleibt jedes Release eine Vorabversion (Beta). CS2 und OBS wurden vor 2.3 live getestet, die Version
ist nicht festgehalten. Ablauf: [INGAME-TESTPLAN.md](INGAME-TESTPLAN.md).

| Version (App / Mod) | CS2 | Project Zomboid (Build) | OBS | Installer | Datum, wer |
| --- | --- | --- | --- | --- | --- |
| 2.3.0-beta.1 / 1.4.1 | nicht eingetragen | nicht eingetragen | nicht eingetragen | nicht eingetragen | – |
| 2.4.0-beta.1 / 1.5.0 | nicht eingetragen | nicht eingetragen | nicht eingetragen | nicht eingetragen | – |
| 2.5.0-beta.1 / 1.5.0 | nicht eingetragen | nicht eingetragen | nicht eingetragen | nicht eingetragen | – |
| 2.6.0-beta.1 / 1.6.0 | offen | offen (Testplan Abschnitte 7–11) | offen | offen | – |
| 2.7.0-beta.1 / 1.7.0 | BESTANDEN (alle Effekte und Chatbefehle) | TEILWEISE (Build 42, genaue Nummer nicht notiert): alle Effekte laufen; Feuerring flackert kurz (behoben in Mod 1.7.1, Bestätigung offen); Teleport versetzt, wirft aber Lua-Fehler unten rechts (offen, Fehlertext aus `console.txt` fehlt noch) | nicht eingetragen | nicht eingetragen | vor 21.12.2026, Oliver (Rückmeldung, nicht Zeile für Zeile nach Testplan) |
| main nach 2.7.0 / 1.7.1 | – | offen: Feuerring ohne Flackern (12.1), Teleport (12.6) | – | – | – |

## Automatische Tests (Verlauf)

| Datum | Abschnitt | Test | Ergebnis | Hinweise |
| --- | --- | --- | --- | --- |
| 2026-11-30 | Ausgang (main 429b3dd) | `npm test` (174 Tests) | BESTANDEN | auch auf GitHub (Linux) |
| 2026-11-30 | Ausgang | `npm run test:windows` | BESTANDEN (6), 4 nur unter Windows | Windows-Teil läuft auf GitHub |
| 2026-11-30 | M1+M2 | `npm test` | BESTANDEN 174/174 | Binds-Referenz neu erzeugt (Version 12); Clip-Titel/-Länge im Twitch-Mock geprüft |
| 2026-11-30 | M3–M5 | `npm test` | BESTANDEN 176/176 | neu: Sicherungen (Einheit + API), Hotkeys (API + Skript-Prüfung) |
| 2026-11-30 | M3–M5 | `npm run test:windows` | BESTANDEN 6, 4 nur Windows | |
| 2026-11-30 | M5 | Hotkeys im Spiel (AutoHotkey) | NICHT AUSFÜHRBAR hier | nur auf Windows mit AutoHotkey prüfbar – Oliver |
| 2026-11-30 | M4 | Wiederherstellen mit echtem Neustart unter Windows | NICHT AUSFÜHRBAR hier | Ablauf (vormerken → beim Start zurückspielen) automatisch getestet, Windows-Neustart nicht |
| 2026-11-30 | M6 | `npm test` | BESTANDEN 177/177 | Diagnosezentrum; Handy-/Desktop-Bildschirmfotos geprüft |
| 2026-11-30 | M7 | `npm test` | BESTANDEN 177/177 | Routen verschoben, Verhalten gleich |
| 2026-11-30 | M8/M9 | `npm test` | BESTANDEN 179/179 | Spielwechsel mit Twitch-Mock + Mod-Attrappe; Fehler gefunden: Mod-Effekte liefen an der Warteschlange vorbei – behoben |
| 2026-11-30 | M9 | `python3 test/pz-mod-lua.py` | BESTANDEN (14 Prüfungen) | echte Lua-Mod gegen nachgebaute Spielfunktionen (Lua 5.1); API-Namen gegen Build-42.21-Verzeichnis geprüft |
| 2026-11-30 | Overlay | Bildschirmfoto Zomboid-Look | BESTANDEN (Sichtprüfung) | keine Fehler in der Konsole |
| 2026-11-30 | Abschluss | `npm test` | BESTANDEN 183/183 | inkl. Einrichtung, KI-Bauer, Effekt-Clips, chaoscore.cfg-Umstellung |
| 2026-11-30 | Abschluss | `npm run test:windows` | BESTANDEN 6, 4 nur Windows | |
| 2026-11-30 | Abschluss | `npm run build:win -- --build=dev.22` | BESTANDEN | Setup 23,8 MB, portable 34,8 MB; Mod, Routen, Kataloge enthalten |
| 2026-11-30 | M9 | Project Zomboid im echten Spiel | NICHT AUSFÜHRBAR hier | Oliver, Test-Spielstand |
| 2026-12-01 | Simulation | `npm test` | BESTANDEN 184/184 | Zuschauer simulieren (CS2 + Zomboid-Attrappe), Bits-Stufe nach Betrag, Cooldown, keine Statistik/Twitch; Fehler gefunden: Zomboid-Effekte hießen „nur Overlay“, Lazarett-Text versprach einen Verband – behoben |
| 2026-12-01 | Simulation | Bildschirmfotos Desktop/Handy | BESTANDEN (Sichtprüfung) | |
| 2026-12-01 | Build | `npm run build:win -- --build=dev.23` | BESTANDEN | Setup b514db8a…, Commit 057e1cf |
| 2026-12-01 | Dashboard für Zomboid | `npm test` | BESTANDEN 185/185 | neu: Versionen; Hilfe/Chaos-Vorgaben inkl. Twitch-Abgleich und Bits-Gleichstand; Statistik (Hilfe, Geschenke, Kills aus Herzschlag, Tod durch Chaos, Simulation zählt nicht, Zurücksetzen); Baustein-Editor; Dashboard im Browser mit Zomboid. Gefunden und behoben: Einzelschalter lieferte „Interner Fehler“ (Hilfsfunktion im falschen Bereich), Overlay-Meldung verlor ihren Typ, Bühne zeigte vor dem Laden der Texte CS2-Flächen, „auf Mirage“ in Zomboid-Highlights |
| 2026-12-01 | Fahrplan Zomboid 2.0 | `npm test` + `python3 test/pz-mod-lua.py` | BESTANDEN 185/185, Lua OK (15 Prüfungen) | neu: Katalog 3 (Kern-Effekte für 50-Belohnungen-Grenze), Baukasten-Formen, Stream-Check mit Ergebnisliste, Twitch-Plätze, Hardcore mit Countdown und Abbruch, Zomboid-Theme; Mod-Blöcke Wetter, Krankheit/Scheinbiss, Hubschrauber, Missgeschick, Feuer, Fahrzeug, Versorgungsabwurf, Hardcore. Im echten Spiel noch ungeprüft: Soundnamen, neue Blöcke, Hardcore |
| 2026-12-01 | Übersicht + Figur-Statistik | `npm test` + `python3 test/pz-mod-lua.py` | BESTANDEN 185/185, Lua OK (16 Prüfungen) | neu: Unterreiter in allen Bereichen, Bereiche OBS und ChaosCore & PC, Sprung zu Karte öffnet Reiter, Schublade für ausgeschaltete Effekte, Bits-Leiter zweispaltig mit Richtungswahl; Mod 1.3.0 zählt Strecke, Schüsse, Treffer, Wunden, Schaden, Erfahrung, Schlaf (eigene Chat-Wunden ausgenommen), Nachruf der Figur. Im echten Spiel noch ungeprüft: Ereignisnamen OnWeaponSwing/OnWeaponHitCharacter/AddXP/LevelPerk in Build 42 |
| 2026-12-01 | Dashboard für Zomboid | `python3 test/pz-mod-lua.py` | BESTANDEN | Mod 1.1.0: Zähler im Herzschlag, Letzte Chance überlebt/nicht überlebt, Not-Aus beendet Wellen |
| 2026-12-01 | Dashboard für Zomboid | Bildschirmfotos Zomboid (Live, Effekte, Statistik, Overlay, Bits; 390/1440 px; Overlay 1920) | BESTANDEN (Sichtprüfung) | |
| 2026-12-23 | Entwicklungsauftrag 3.0, Pakete 1–6 | `CI=true npm test` (mit Browser und Lua) | BESTANDEN 216/216 | keine übersprungenen oder teilweisen Tests. Die drei Fehler aus der Analyse (A7) sind geklärt: Auto-Lebendig und die Folgefehler (Fokusverlust, Bits-Menü) kamen vom veralteten CS2-Spielstand und einer liegen gebliebenen Automatik; der Test setzt seinen Zustand jetzt selbst und räumt in `finally` auf |
| 2026-12-23 | Entwicklungsauftrag 3.0 | Zufallstest Warteschlange, 3 × 60 Startwerte | BESTANDEN | 4.397 Einlösungen, 1.937 Spielbefehle, 173 sichtbare Klärungsfälle, keine Doppelausführung, keine Doppelabrechnung |
| 2026-12-23 | Entwicklungsauftrag 3.0 | `npm run lint`, `npm run test:windows` | BESTANDEN (6), 4 nur unter Windows | |
| 2026-12-23 | Entwicklungsauftrag 3.0 | Bildschirmfotos 1440 px und Dock 400 px | BESTANDEN (Sichtprüfung) | gegen Attrappen |

### Offen im Freigabeprotokoll (Stand 23.12.2026)

Nur gegen Attrappen geprüft, im echten Einsatz **nicht**: Build 42 mit Rettung, Waffenwechsel, Mod-Neustart, Not-Aus
(Testplan 11 und 13), Feuerring (12.1), Teleport (12.6), echter Twitch-Stream mit Bits, echte OBS-Sitzung,
Windows-Eingabe, Installation, Update und Deinstallation (4, 13.1, 13.13), Moderationsgrenzen und Sprachprüfung
durch eine zweite Person.

## Weg zu 3.0 (ohne Beta) – mit Oliver festgelegt am 21.12.2026

Bis P0 und P1 erledigt sind: **Funktionsstopp** (keine neuen Effekte, kein drittes Spiel, keine neue KI-Funktion).
3.0 ist fertig („release-ready“), wenn alle Punkte erfüllt sind:

| # | Bedingung | Stand |
| --- | --- | --- |
| 1 | Fehler aus dem Briefing behoben (Pause bei wartendem Effekt, „Queue leeren“, Feuerring, Teleport, Testanzeige) | Queue, Feuerring, Testanzeige behoben; Teleport wartet auf `console.txt` |
| 2 | Teleport und Feuerring von Oliver ingame bestätigt (Testwelt, Mod 1.7.1) | offen |
| 3 | Zufallstest der Warteschlange grün (Pause, Skip, Not-Aus, Tod, Spielwechsel gemischt; jede bezahlte Einlösung endet genau einmal als erledigt, erstattet, Guthaben oder sichtbarer Klärungsfall) | erfüllt gegen Attrappen: `test/unit-queue-random.mjs` mit protokolliertem Startwert (`UCC_SEED`, `UCC_RUNS`) |
| 4 | Installieren, Updaten, Deinstallieren einmal echt unter Windows geprüft | offen |
| 5 | Eine ehrliche Statusdatei (diese hier): Version, Ingame-Stand, bekannte Fehler, nächste Aufgabe | begonnen |

Umfang von 3.0 (Olivers Zustimmung zu den Vorschlägen, 21.12.2026), gebaut erst nach P0 und P1:
- Moderatoren steuern mit: nur Pausieren, Effekte tauschen und Preis innerhalb einer Spanne, alles umkehrbar. Chat-Abstimmung erst nach 3.0.
- Autonomie: nur Automatiken, die der Streamer selbst einschaltet (z. B. Rotation, Auto-Pause). Kein „Game Director“ in 3.0.
- Englisch kommt in 3.0 (Texte sind angelegt).
- Nach 3.0: Sound pro Effekt, eigenes Bot-Konto. Zuschauer-Texteingabe nur für Namen, mit Filter.

Danach (P1, in dieser Reihenfolge): Zufallstest Warteschlange → Installer real → `run-test.js` aufteilen →
Zomboid-Robustheit (Neustart, Verbindungsabbruch, große Horden). P2 (Warteschlange als Zustandsmaschine,
Entkopplung von Engine und Server) erst danach.

## Bekannte Fehler (offen)

| Seit | Bereich | Fehler | Stand |
| --- | --- | --- | --- |
| 2.7.0 / Mod 1.7.0 | Zomboid: Teleport (`warp`, Art `hop`) | Versetzen klappt, aber Lua-Fehlermeldungen unten rechts im Spiel | Fehlertext aus `C:\Users\<Name>\Zomboid\console.txt` fehlt; erst danach beheben |

## Fehlende Tests (bekannt)

- Echte Dienste: Google, TikTok, KI-Anbieter, echte Bits – BLOCKIERT (Zugangsdaten / Olivers Konto)
- Ingame CS2 / Project Zomboid – BLOCKIERT (nur auf Olivers PC)
- Installer/Update/Deinstallation automatisiert – NICHT GETESTET
