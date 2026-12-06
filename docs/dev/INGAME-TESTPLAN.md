# Ingame-Testplan (Roadmap Phase 3)

Abnahme auf dem echten Windows-PC, bevor ein Release 2.3 gebaut wird. Was die automatischen Tests nicht
können: echtes Project Zomboid (Build 42), echtes CS2, AutoHotkey, DPAPI, NSIS-Installer.

Ergebnis je Zeile in die Spalte **Ergebnis** eintragen (`ok`, `Fehler: …`, `nicht geprüft`) und am Ende
`TEST_STATUS.md` um eine Zeile mit Datum, Build und Zusammenfassung ergänzen.

Vorher festhalten: ChaosCore-Build ____, Windows ____, Zomboid-Build ____ (42.21 oder 42.22?), CS2-Stand ____.

## 1. Grundlagen nach dem Update (PR 2)

| # | Prüfung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| 1.1 | Bestehende Installation mit alter `ucc.db` starten | Startet ohne Fehler; Statistik, Season, Highlights sind noch da | |
| 1.2 | Diagnose öffnen | Keine Warnung „unverschlüsselt“ für Twitch, OBS, KI, Uploads (sofern eingetragen) | |
| 1.3 | OBS-Passwort und KI-Schlüssel neu eintragen, Datenordner ansehen | `obs-secret.json` / `ai-key.json` enthalten `"protected": true` | |
| 1.4 | Einstellung ändern, dann `config.json.bak` im Datenordner ansehen | `.bak` existiert und ist lesbar | |
| 1.5 | ChaosCore beenden, `config.json` mit Editor kaputt machen (z. B. letzte `}` löschen), neu starten | Startet mit dem vorigen Stand; Diagnose warnt; Datei `config.json.broken-…` liegt daneben | |
| 1.6 | Mehrmals schnell hintereinander speichern, während ein Virenscanner läuft | Keine Fehlermeldung, keine `.tmp`-Reste im Datenordner | |

## 2. Project Zomboid (Mod 1.4.1)

Vorbereitung: Mod über „Mod installieren“ neu installieren (Version muss 1.4.1 zeigen), neuen
Test-Spielstand (Einzelspieler) laden, Figur in einem Haus mit Türen und Fenstern.

**Stream-Check:** Im Dashboard unter Zomboid den Stream-Check starten. Er löst jeden eingeschalteten Effekt
einmal aus, schützt die Figur und räumt danach auf. Jede Zeile mit `fail` hier notieren.

Zusätzlich von Hand (der Stream-Check prüft nur, dass die Mod quittiert, nicht ob man es sieht):

| # | Baustein | Was prüfen | Ergebnis |
| --- | --- | --- | --- |
| 2.1 | Verbindung | Dashboard zeigt „Mod verbunden“, Herzschlag mit Leben und Zombies in der Nähe | |
| 2.2 | give | Gegenstand mit Zuschauername im Inventar | |
| 2.3 | stat | Hunger/Müdigkeit/Panik sichtbar verändert (Moodle) | |
| 2.4 | heal, surgery | Wunden verbunden, Gesundheit steigt | |
| 2.5 | injury | Kratzer ohne Infektion | |
| 2.6 | noise | Geräusch hörbar, Zombies reagieren | |
| 2.7 | zombies (behind, around, two_sides, building) | Zombies erscheinen im angegebenen Muster, nicht in Sichtweite direkt neben der Figur | |
| 2.8 | message | Text über der Figur | |
| 2.9 | last_chance | Wellen kommen, Ende wird gemeldet (überlebt/gescheitert) | |
| 2.10 | time | Uhrzeit springt | |
| 2.11 | weather (storm, blizzard, tropical, rain, clear, lightning, fog, heat, cold) | Jede Art sichtbar; Nebel, Hitze und Kälte wirken | |
| 2.12 | sickness cold, fake_bite, cure | Erkältung; Biss-Moodle ohne echte Infektion; Heilung beendet beides | |
| 2.13 | **sickness sneeze (Fix 1.4.1)** | Figur niest kurz und hört nach wenigen Sekunden **von selbst** auf | |
| 2.14 | **Altes Dauerniesen (Fix 1.4.1)** | Spielstand, in dem die Figur unter Mod 1.4.0 endlos niest, laden: Niesen endet nach ca. 6 s | |
| 2.15 | helicopter | Hubschrauber-Ereignis startet | |
| 2.16 | mishap (drop, trip, battery, blunt, sleep, shout) | Jede Art sichtbar | |
| 2.17 | xp | Erfahrung in der Fertigkeit steigt | |
| 2.18 | fire | Feuer in sicherem Abstand, nicht an der Figur | |
| 2.19 | vehicle, airdrop | Fahrzeug bzw. Kiste erscheint in der Nähe | |
| 2.20 | zombie_mod (freeze, flee, one_hp, drop_food, outfit, smell, hivemind, hydra, rain) | Jede Art sichtbar | |
| 2.21 | player_mod (14 Arten) | Stichprobe: no_sprint, drop_shoes, mirror, cough enden nach der Dauer | |
| 2.22 | world_mod unlock_doors, campfire, tvs, windows_break, lights_off, alarm | Jede Art sichtbar | |
| 2.23 | **world_mod open_doors (Fix 1.4.1)** | Unverschlossene Türen und Fenster gehen auf; Meldung nennt die echte Zahl | |
| 2.24 | **open_doors an Tür mit Schlüssel-Schloss, Figur draußen (Fix 1.4.1)** | Keine Erfolgsmeldung, stattdessen „keine unverschlossene Tür …“; Punkte werden erstattet | |
| 2.25 | vehicle_mod keys, flat_tire, empty_tank | Wirkung am nächsten Fahrzeug | |
| 2.26 | hardcore (nur mit Test-Figur!) | Countdown, Abbruch durch Streamer funktioniert; erst dann einmal echt | |
| 2.27 | Pause | Spiel pausieren, Effekt einlösen: wartet, läuft nach dem Fortsetzen | |
| 2.28 | Spielstand neu laden | Kein alter Befehl wird nachgeholt | |
| 2.29 | ChaosCore während eines Effekts beenden und neu starten | Einlösung wird erledigt oder erstattet, nichts doppelt | |
| 2.30 | Not-Aus | Laufende Wellen enden, Warteschlange wird erstattet | |

### Momente (Phase 5)

| # | Prüfung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| 2.31 | Szene: Effekt mit 10 s Vorwarnung, Nachwirkung und Aufräumen einlösen | Warnung über der Figur und im Overlay, dann Effekt, Pause, Nachwirkung, Aufräumen; Zeitleiste im Verlauf zeigt alle Schritte | |
| 2.32 | Szene in der Vorwarnung überspringen | Nichts läuft im Spiel, Kanalpunkte zurück | |
| 2.33 | Szene: Figur stirbt während des Hauptteils | Aufräumen läuft trotzdem, keine hängenden Effekte | |
| 2.34 | Helfer gegen Chaos an (Preis 2), zwei Hilfen, dann „Besuch von hinten“ | Meldung „Die Helfer schwächen … ab“ über der Figur, weniger Zombies als sonst | |
| 2.35 | Chronik: Knopf „Chronik im Spiel zeigen“ und `!chronik` im Chat | Eine Zeile über der Figur mit Helfern (♥) und Chaosstiftern (☠); zweites `!chronik` innerhalb einer Minute ohne Wirkung | |
| 2.36 | Chronik nach einem vollen Spieltag | „Tag N überlebt …“ erscheint einmal | |
| 2.37 | Versorgungsabwurf | Gegenstände am Boden heißen „&lt;Name&gt;s Vorräte“ (Rechtsklick/Inventar) | |

## 3. CS2 (Regression)

| # | Prüfung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| 3.1 | `chaoscore.cfg` und GSI-Datei neu installieren | Dateien im cfg-Ordner, `autoexec` enthält genau eine `exec chaoscore`-Zeile | |
| 3.2 | Je ein Effekt aus Bewegung, Maus, Crosshair, Kauf-Sperre | Wirkung im Spiel, am Ende alles zurückgesetzt | |
| 3.3 | Fokus wechseln (Alt+Tab) während eines Effekts | Effekt bricht ab, keine Tasten hängen | |
| 3.4 | Not-Aus-Hotkey | Stoppt sofort, alle Tasten los | |

## 4. Installer

| # | Prüfung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| 4.1 | Frische Installation auf einem Benutzerkonto ohne ChaosCore | Einrichtung öffnet sich, Sprache wird übernommen | |
| 4.2 | Update über eine bestehende Installation | Einstellungen bleiben, keine alten Programmdateien | |
| 4.3 | Deinstallieren | Hinweis nennt Twitch-Belohnungen, `chaoscore.cfg`, GSI-Datei und den Zomboid-Mod-Ordner | |
| 4.4 | Deinstallieren mit „Daten behalten: Nein“ | `%APPDATA%\ChaosCore` ist weg | |

## 5. Release-Workflow (GitHub)

| # | Prüfung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| 5.1 | Workflow „release“ mit `replace` an, ohne `confirm_replace` | Lauf bricht vor dem Bauen ab, nichts wird gelöscht | |
| 5.2 | Mit `replace` und richtig ausgeschriebenem Tag | Release wird ersetzt | |
