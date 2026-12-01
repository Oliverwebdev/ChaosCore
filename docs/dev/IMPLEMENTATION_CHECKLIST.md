# Umsetzungs-Checkliste

Status-Begriffe (eindeutig):
`OFFEN` · `IN ARBEIT` · `UMGESETZT (ungetestet)` · `UMGESETZT + GETESTET (automatisch)` ·
`ECHT GEPRÜFT (Oliver, Windows)` · `BLOCKIERT` · `NACHARBEIT`

## 2.2 Produkt-Basis

| ID | Anforderung | Quelle | Status |
| --- | --- | --- | --- |
| P1 | Name überall „ChaosCore“ (keine Altnamen) | Audit, Oliver 30.11. | UMGESETZT + GETESTET (automatisch) |
| P2 | Twitch-Clips mit Titel und passender Länge | Oliver 30.11. | UMGESETZT + GETESTET (automatisch) |
| P3 | Uploads YouTube/TikTok nur noch als Zusatzmodul, standardmäßig aus | Oliver 30.11. | UMGESETZT + GETESTET (automatisch) |
| P4 | Automatische Sicherungen vor Update, Import, Spielwechsel; letzte 10; Wiederherstellen | Audit | UMGESETZT + GETESTET (automatisch) |
| P5 | Hotkeys für Pause und Überspringen | Audit | UMGESETZT + GETESTET (automatisch) |
| P6 | Diagnosezentrum (Ampel je Dienst, Selbsttest, Bericht, Wiederherstellen) | Audit | UMGESETZT + GETESTET (automatisch) |
| P7 | server.js in Routen-Module aufteilen | Audit | NACHARBEIT (teilweise: src/routes/ für neue Themen) |
| P8 | Hinweis FACEIT/AutoHotkey in Einrichtung und Doku | Audit | UMGESETZT (Doku; Aussage gegen FACEIT-Regeln geprüft) |
| P9 | Zwischendateien/Logs nach %LOCALAPPDATA% | Audit | BLOCKIERT (bewusst nicht: Risiko > Nutzen, siehe Entscheidungen) |

## Spiel-Pakete

| ID | Anforderung | Quelle | Status |
| --- | --- | --- | --- |
| G1 | Einrichtung fragt „Welche Spiele streamst du?“ (Mehrfachauswahl) | Oliver 30.11. | UMGESETZT + GETESTET (automatisch) |
| G2 | Dashboard zeigt nur Inhalte der gewählten Spiele; Spiel-Auswahl oben | Oliver 30.11. | UMGESETZT + GETESTET (automatisch) |
| G3 | Bits-Aktionen pro Spiel | PZ-Konzept | UMGESETZT + GETESTET (automatisch) |
| G4 | Twitch-Belohnungen pro Spiel, Ein-Klick-Wechsel schaltet um | PZ-Konzept | UMGESETZT + GETESTET (automatisch) |
| G5 | Sicherer Wechsel (Queue erstatten, Bits gutschreiben) | PZ-Konzept | UMGESETZT + GETESTET (automatisch) |
| G6 | Spiel-Paket-Vertrag (status, catalog, run, restore, events) | Audit | UMGESETZT + GETESTET (automatisch) |

## Project Zomboid

| ID | Anforderung | Quelle | Status |
| --- | --- | --- | --- |
| Z1 | Spike: Datei-Protokoll, Item, Zombies, Verletzung | PZ-Konzept | UMGESETZT + GETESTET (automatisch) – Spieltest offen |
| Z2 | Lua-Mod lokal, in ChaosCore eingebaut, Installation per Knopf | Oliver 30.11. | UMGESETZT + GETESTET (automatisch) |
| Z3 | Kanalpunkte-Katalog (Hilfe) | PZ-Konzept | UMGESETZT + GETESTET (automatisch) |
| Z4 | Bits-Leiter (Chaos), „Letzte Chance“ statt Sofort-Tod | PZ-Konzept | UMGESETZT + GETESTET (automatisch) |
| Z5 | Balance „Ausgewogen“, Zombie-Budget, Gnadenregel | Oliver 30.11. | UMGESETZT + GETESTET (automatisch) |
| Z6 | Gegenstände mit Spendernamen | Oliver 30.11. | UMGESETZT + GETESTET (automatisch) |
| Z7 | Overlay im Zomboid-Look, wer hat was gemacht | Oliver 30.11. | UMGESETZT + GETESTET (automatisch) |
| Z8 | Automatische Effekt-Clips (Vorlauf bis Ende) | Oliver 30.11. | UMGESETZT + GETESTET (automatisch) |
| Z9 | Viewpoint (First Person) berücksichtigen | Oliver 30.11. | UMGESETZT + GETESTET (automatisch) |
| Z10 | KI baut neue Effekte aus Bausteinen (kein Code) | Oliver 30.11. | UMGESETZT + GETESTET (automatisch) |

## Dashboard für Zomboid (Oliver 01.12.)

| ID | Anforderung | Quelle | Status |
| --- | --- | --- | --- |
| D1 | Versionen: alle Releases anzeigen, wechseln (auch zurück, mit Sicherung) | Oliver 01.12. | UMGESETZT + GETESTET (automatisch) |
| D2 | Spieltexte: Zomboid-Begriffe, CS2-Karten ausgeblendet | Oliver 01.12. | UMGESETZT + GETESTET (automatisch) |
| D3 | Hilfe/Chaos: Vorgabe pro Spiel + frei pro Effekt, Bits-Gleichstand per Nachricht | Oliver 01.12. | UMGESETZT + GETESTET (automatisch) |
| D4 | Effekt-Editor mit Bausteinen für Zomboid | Oliver 01.12. | UMGESETZT + GETESTET (automatisch) |
| D5 | Statistik: Geschenke, Zombies, Überleben, Helfer & Chaosstifter (Stream/Season) | Oliver 01.12. | UMGESETZT + GETESTET (automatisch) |
| D6 | Overlay: Zomboid-Bühne, Hilfe gegen Chaos, Ranglisten, Meldungen | Oliver 01.12. | UMGESETZT + GETESTET (automatisch) |
| D7 | Highlights: Letzte Chance überlebt, Tod durch Chaos | Oliver 01.12. | UMGESETZT + GETESTET (automatisch) |
| D8 | Not-Aus beendet laufende Wellen in der Mod | Annahme (Frage offen) | UMGESETZT + GETESTET (Lua) |

## Fahrplan Effekte (Oliver 01.12., Effekt-Katalog 2.0)

| ID | Anforderung | Quelle | Status |
| --- | --- | --- | --- |
| F1 | Mod 1.2: neue Bausteine (Uhrzeit, Wetter, Krankheit, Fake-Biss, Hubschrauber, Missgeschicke, Feldchirurg, Lehrstunde, Feuer, Fahrzeug, Abwurf, Zombie-Formen, Lärm mit Sound) | Katalog 2.0 | UMGESETZT + GETESTET (Lua gegen Attrappe) |
| F2 | Katalog 3 ohne Doppelte, Kern-Effekte wegen 50er-Grenze | Katalog 2.0 | UMGESETZT + GETESTET (automatisch) |
| F3 | Zuverlässigkeit: Quittung bis 60 s bei Herzschlag, späte Quittungen, Klärung nach Absturz, Versionsabgleich | Katalog 2.0 | UMGESETZT + GETESTET (automatisch, Absturzfall nur Einheit) |
| F4 | Stream-Check | Oliver 01.12. | UMGESETZT + GETESTET (automatisch) |
| F5 | Twitch-Plätze | Oliver 01.12. | UMGESETZT + GETESTET (automatisch) |
| F6 | Baukasten: Kombi, Zufall (nur Kanalpunkte), Schutzengel, Stärke, Bedingungen | Katalog 2.0 | UMGESETZT + GETESTET (automatisch) |
| F7 | Hardcore (aus ab Werk, nur Bits, Mindestpreis, Countdown, Abbruch) | Oliver 01.12. | UMGESETZT + GETESTET (automatisch) |
| F8 | Zomboid-Design, Effekte gruppiert wie Eigenschaften, Overlay-Sparmodus | Oliver 01.12. | UMGESETZT (Sichtprüfung offen) |
| F9 | Sound-Namen im echten Spiel prüfen | Katalog 2.0 | OFFEN (Stream-Check zeigt es) |

## Hinweis

„GETESTET (automatisch)“ heißt: npm test bzw. Lua-Test gegen nachgebaute Spielfunktionen. Nichts davon ist
im echten Project Zomboid oder auf Olivers PC geprüft (`ECHT GEPRÜFT` steht nirgends).
