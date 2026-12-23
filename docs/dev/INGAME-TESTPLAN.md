# Ingame-Testplan

Abnahme auf dem echten Windows-PC. Gilt für 2.7.0-beta.1 (Mod 1.7.0, neu: Abschnitt 12), 2.6.0-beta.1 (Mod 1.6.0) und die Versionen davor ab 2.4 (Mod ab 1.5.0). Was die
automatischen Tests nicht können: echtes Project Zomboid (Build 42), echtes CS2, AutoHotkey, DPAPI, NSIS-Installer.

Ergebnis je Zeile in die Spalte **Ergebnis** eintragen (`ok`, `Fehler: …`, `nicht geprüft`) und am Ende in
`TEST_STATUS.md` die Abnahmezeile der Version ausfüllen (eine Zeile je Version, oben in der Datei).

Für die aktuelle Version (2.7) reichen die Abschnitte 7 bis 12, für 3.0 zusätzlich 13; 1 bis 6 sind Regression aus älteren Versionen und
nur nötig, wenn dort etwas auffällt.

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
| 5.3 | Release starten, während eine README noch die alte Version oder Mod nennt | Lauf bricht vor dem Bauen ab und nennt Datei und Stelle; Prüfung vorab: `node scripts/check-readme.mjs` | |

## 6. Overlay- und Bedienungs-Umbau (Mod 1.5.0)

Vorher: unter ChaosCore & PC → Sicherungen gibt es einen Eintrag „vor dem Umbau der Einstellungen“. Jeder neue Bereich lässt sich unter Einstellungen → Bereiche einzeln abschalten.

| # | Prüfung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| 6.1 | Mod neu installieren, Spielstand laden | Statusleiste zeigt „Spiel verbunden“; Mod meldet 1.5.0 | |
| 6.2 | Overlay → Spieler-HUD: einschalten, Look „Ruhig“ und „Zomboid“ | HUD erscheint in OBS mit Leben, Waffe in der Hand, Zuständen ab Stufe 2 | |
| 6.3 | Figur verletzen (Kratzer/Biss) | Moment-Einblendung „neue Wunde“, Körperfigur markiert die richtige Stelle; bei Biss erscheint INFIZIERT | |
| 6.4 | `!figur` und `!akte` im Chat | Charakterkarte bzw. Überlebensakte für einige Sekunden im Overlay | |
| 6.5 | Effekt-Banner bei wenig Leben bzw. Hunger | Passende Hilfe-Effekte tragen „Passt gerade: …“ und stehen vorn | |
| 6.6 | Info-Banner „Jetzt zeigen“, danach einen Raid simulieren | Banner mit Hilfe-gegen-Chaos-Balken, letztem Eingriff und Befehlen | |
| 6.7 | Chat im Overlay einschalten, Nachricht schreiben, als Mod löschen | Nachricht erscheint und verschwindet nach dem Löschen auch im Overlay | |
| 6.8 | `!wie`, `!effekte`, `!effekt <Name>` | Antworten im Chat, kurz genug für Twitch | |
| 6.9 | Als Moderator `!cc pause`, `!cc weiter`, `!cc reset` | Wirkt, steht im Cockpit; `!cc notaus` gibt es nicht | |
| 6.10 | Spiel ins Hauptmenü, 30 Sekunden warten | Auto-Pause pausiert die Belohnungen auf Twitch, nach dem Laden wieder frei | |
| 6.11 | Stream-Check „Eigene Testwelt“ (neue Welt), „Nur offene“ | Alle Effekte laufen, Ergebnis je Effekt bleibt nach Neustart erhalten | |
| 6.12 | Stream-Check „Bestehender Spielstand“ mit Waffe in der Hand und Taschenlampe | Danach: Waffenzustand und Batterie wie vorher, kein Sturm, keine angelockte Horde, Gegenstand wieder in der Hand | |
| 6.13 | Einen Effekt als „wirkt nicht“ markieren, „Fehlerhafte pausieren“ | Belohnung auf Twitch pausiert (sichtbar, nicht einlösbar); „Alle wieder freigeben“ hebt es auf | |
| 6.14 | Effekte → Bibliothek: Aufstellung speichern, Effekte ändern, Aufstellung anwenden | Vorschau stimmt, danach genau die gespeicherten Belohnungen auf Twitch | |
| 6.15 | Effekte → Regeln: Gruppe „Hilfe“ Cooldown ändern, Sammeländerung „Preis × 1,5“, Rückgängig | Twitch zeigt neue Cooldowns/Preise, Rückgängig stellt alles her | |
| 6.16 | Live: Bereit-Check und Cockpit-Ansicht auf dem zweiten Monitor | Punkte stimmen, Klick auf einen roten Punkt führt zur richtigen Stelle | |
| 6.17 | Community-Ziel „Tauziehen“ mit Belohnung Salve | Siegerseite bekommt bis zu 3 Effekte, Overlay meldet den Sieger | |
| 6.18 | Ressourcen | Task-Manager: ChaosCore bleibt im Leerlauf unter ca. 2 % CPU | |

## 7. Overlay-Umbau Teil 2 (Studio, Banner mit Beschreibung, HUD-Röntgenblick, Zuschauer im Chat)

Vorher: einmal neu bei Twitch anmelden (neues Recht `moderator:read:chatters`).

| # | Prüfung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| 7.1 | Overlay → Studio mit Zomboid-Profil, Standard-Anordnung | Keine gelben Punkte, Bühne zeigt das echte Overlay; nichts liegt auf Uhr, Moodles, Seitenleiste oder Schnellleiste des Spiels | |
| 7.2 | Effekt-Banner einschalten, Darstellung „Karte“ | Pro Effekt Name, Beschreibung aus Twitch, Preis „Kanalpunkte“ bzw. „Cheer…“, laufender Cooldown „wieder in m:ss“ | |
| 7.3 | Figur verletzen, sodass sie blutet; Banner mit „Moment“ an | Karte „… blutet. Verband vom Chat würde jetzt helfen“ für einige Sekunden | |
| 7.4 | Spieler-HUD im echten Spiel: Hunger, Panik, Wunde, Biss | Höchstens 4 Chips, Infiziert/Blutet oben, genaue Werte stimmen ungefähr mit dem Spiel überein, Körperstelle richtig | |
| 7.5 | Neue Wunde | Große Figur mit der richtigen Körperstelle in der Bildmitte | |
| 7.6 | `!akte` nach mindestens 2 Minuten Spiel | Überlebensakte mit Lebenskurve | |
| 7.7 | Community → Zuschauer → Gerade im Chat, mit einem zweiten Konto im Chat | Zweites Konto erscheint (Twitch braucht evtl. einige Minuten), Klick zeigt Konto-Alter, Folgen, Abo | |
| 7.8 | Ressourcen mit offener Zuschauer-Karte | ChaosCore fragt Twitch höchstens einmal pro Minute (Protokoll ruhig), CPU im Leerlauf unter ca. 2 % | |

## 8. Ausbau nach der Durchsicht (Twitch-App, Einfach/Alles, Rückblick, Rezepte, Zuschauer-Seite, Leistung)

Reihenfolge: zuerst 8.1 bis 8.4 (Einrichtung, betrifft jeden neuen Nutzer), dann einen echten Stream mit 8.9 bis 8.12,
danach 8.13 bis 8.16. Alles hier ist bisher nur gegen das nachgebaute Twitch und den Simulator getestet.
Die eingebaute Client-ID konnte aus der Testumgebung nicht gegen Twitch geprüft werden (Netz gesperrt), 8.1 ist darum der wichtigste Punkt.

| # | Prüfung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| 8.1 | Frische Installation (oder `data` umbenennen), Einrichtung Schritt 2 | „Eingebaute ChaosCore-App“ ist vorgewählt, kein Feld für eine Client-ID nötig; Anmelden per Code klappt mit deinem Konto | |
| 8.2 | Nach 8.1: Belohnungen anlegen lassen | Effekte erscheinen auf Twitch, Einlösung löst sie aus, Erstattung klappt (zeigt, dass die eingebaute App Belohnungen verwalten darf) | |
| 8.3 | Bestehende Installation mit eigener App auf die eingebaute umstellen | Rückfrage nennt die Zahl der alten ChaosCore-Belohnungen; „Ja“ löscht nur diese, von Hand angelegte bleiben; danach legt die neue App sie neu an | |
| 8.4 | Installer herunterladen und starten (Windows-Warnung) | Warnung entspricht der Beschreibung im README („Weitere Informationen“ → „Trotzdem ausführen“), Prüfsumme per `certutil` stimmt | |
| 8.5 | Dashboard frisch öffnen | Oben „Einfach“ aktiv, je Bereich nur die Alltags-Reiter, „+N weitere“ zeigt den Rest; „Alles“ wird gemerkt | |
| 8.6 | Strg+K, „cooldown“, „sicherung“, „not-aus“ tippen, Enter | Treffer springen zum richtigen Reiter, auch wenn er in „Einfach“ versteckt ist | |
| 8.7 | CS2-Profil → Einstellungen → Sicherheit | Valve-Hinweis zur Automatisierungsregel steht über der Modus-Sperre, Wettkampf und Premier sind gesperrt | |
| 8.8 | Live → Stream-Rezept „Konzentriert spielen“ (CS2) bzw. „Chaos-Nacht“ (PZ), dann „Zurück zu vor …“ | Vorschau listet nur echte Änderungen, Anwenden ändert Ziel-Art/Warteschlange (PZ: Balance) sichtbar in den anderen Reitern; Zurück stellt alles her; Preise und Effekte unverändert | |
| 8.9 | Echter Stream, Chat aktiv, ein paar Effekte | Nach dem Stream: Statistik → Rückblick zeigt Dauer, Effekte, Zuschauer, Erstattungen | |
| 8.10 | Rückblick → „Die stärksten Momente“ | Effekte, bei denen der Chat wirklich lebhaft wurde, stehen oben; „5×“ bzw. „+12“ passt zum Gefühl im Stream | |
| 8.11 | Rückblick → Vorschläge (Stream länger als 45 Minuten) | Begründungen stimmen (z. B. „Öfter gewollt als erlaubt“ nur bei echten Cooldown-Erstattungen); „Auf … setzen“ ändert den Preis auch auf Twitch | |
| 8.12 | Kurzer Teststream (unter 45 Minuten) | Statt Senken-Vorschlägen der Hinweis „noch zu kurz“ | |
| 8.13 | Community → Zuschauer-Seite → „Seite herunterladen“, Datei im Browser öffnen, am Handy ansehen | Alle aktiven Effekte mit Preis und Beschreibung, Suche filtert, gut lesbar hell und dunkel | |
| 8.14 | Datei öffentlich ablegen (z. B. GitHub Pages), Adresse eintragen, im Chat `!effekte` | Antwort endet mit „Alle: <Adresse>“; `!effekte chaos` ohne Link; Panel-Text nennt die Adresse | |
| 8.15 | ChaosCore & PC → Leistung, Overlay in OBS offen | Nach etwa 20 Sekunden eine Zeile pro Overlay-Quelle mit Bildern/s nahe der OBS-Bildrate; CPU von ChaosCore im Leerlauf unter ca. 2 % | |
| 8.16 | Sparmodus über den Knopf oder unter Overlay → OBS & Technik | Overlay ohne Leucht- und Bewegungseffekte; nach etwa einer Minute steht „Sparmodus“ in der Leistungs-Zeile | |

## 9. Nach der Prüfung aus Nutzersicht (Einrichtung, Ab-Werk-Werte, Bits per Name, Zugang, Sprache)

Reihenfolge: 9.1 zuerst (betrifft jeden neuen Nutzer). Alles hier ist bisher nur gegen das nachgebaute Twitch und
den Simulator getestet.

| # | Prüfung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| 9.1 | Frische Installation (oder `data` umbenennen), Einrichtung starten | Beginnt bei Schritt 1 „Willkommen“ mit Spielauswahl und Haken; ohne Haken geht es nicht weiter; nur Zomboid gewählt → keine CS2-Fragen, keine CS2-Belohnungen; „ChaosCore starten“ klappt | |
| 9.2 | Schritt 3: „Standard“ anmelden, danach im Dashboard Highlights → Rechte ergänzen | Twitch fragt beim ersten Mal nur Belohnungen, Bits und Chat ab; Ergänzen fragt die erweiterten Rechte ab | |
| 9.3 | Chat-Ansagen aus, im Chat `!wie`, `!effekte`, `!effekt Taschenlampe`, als Moderator `!cc status` und `!cc pause` | Alle antworten trotzdem; `!cc status` nennt Pause, laufenden Effekt und Warteschlange | |
| 9.4 | Frische Zomboid-Installation: Effekte → Hilfe und Chaos | „Beides für alle (empfohlen)“ gewählt, 20 Kern-Belohnungen auf Twitch (10 Hilfe, 10 Chaos) | |
| 9.5 | Cheer mit `Cheer2000 Taschenlampe vom Chat` (oder simulieren mit Nachricht) | Genau die Taschenlampe kommt, nicht die höchste Stufe; `Cheer2000 hilfe` gibt die höchste Hilfe-Stufe; ohne Wort Chaos | |
| 9.6 | Overlay frisch in OBS (neue Installation) | Effekt-Banner und Spieler-HUD sind sichtbar, Chat im Overlay nicht | |
| 9.7 | Einstellungen → Aussehen → Sprache „English“ | Dashboard lädt neu auf Englisch, Overlay und `!wie` antworten englisch; Effektnamen bleiben wie sie sind; zurück auf Deutsch klappt | |
| 9.8 | ChaosCore & PC → Zugang für andere Programme → Adresse kopieren, in OBS als benutzerdefiniertes Browser-Dock einfügen | Dock zeigt das Dashboard (schmale Ansicht); „Neuen Schlüssel erzeugen“ → Dock zeigt beim nächsten Klick „Nicht erlaubt“, neue Adresse klappt | |
| 9.9 | ChaosCore starten, Statusleiste die erste Minute beobachten | Kein roter Punkt wegen CPU beim Start | |
| 9.10 | Zomboid-Effekt mit Gegenstand (z. B. Bohnen) im Dashboard und per `!effekt` | Text nennt „Dose Bohnen“ statt `TinnedBeans`; Werte-Effekte sagen „(Skala 0–100)“ | |
| 9.11 | Beide Spiele eingerichtet, Dashboard bei 1280 und 1920 Pixel Breite | Spielauswahl steht in der Kopfzeile, keine zusätzlichen Zeilen | |
| 9.12 | Community → Chat → Eigene Texte: „Effekt ausgelöst“ = `>> {user}: {effect}`, dann einlösen | Ansage im Chat mit Name und Effekt; Feld leeren → wieder der eingebaute Text | |
| 9.13 | CS2: Einstellungen → Erst-Test | Letzter Schritt ist „Ein echter Stream-Abend auf deinem Server“, kein offizielles Casual mehr | |
| 9.14 | Zomboid im Mehrspieler (auch selbst gehostet) laden | Live zeigt „meldet sich nicht“ mit dem Hinweis „nur Einzelspieler“ | |

## 10. Spielstand-Sicherheit (Gutachten-Paket)

Reihenfolge: 10.1 bis 10.3 zuerst, sie schützen den echten Spielstand. Mod vorher neu installieren
(Einstellungen → Project Zomboid → „Neu installieren“). Alles hier ist bisher nur gegen die Lua-Attrappe und das
nachgebaute Twitch getestet.

| # | Prüfung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| 10.1 | Effekte → Teststand → Stream-Check mit „Bestehender Spielstand“, alle Effekte | Umgebung, Fahrzeugschäden, Schuhe/Hose ablegen, Frisur, Erfahrung und Zombie-Kleidung stehen als „nur in der Testwelt prüfbar“ in der Liste und laufen nicht; nach dem Check sind Türen, Fenster, Licht, Reifen, Tank, Frisur und Erfahrung unverändert | |
| 10.2 | Derselbe Check mit „Testwelt“ | Alles läuft, auch Umgebung und Fahrzeug; abgelegte Schuhe/Hose trägt die Figur am Ende wieder | |
| 10.3 | Figur mit echter Infektion (Testwelt: Debug → infizieren), dann Effekt „Scheinbiss“ | Infektion bleibt (Gesundheitsmenü), keine „Entwarnung“ nach Ablauf | |
| 10.4 | Gesunde Figur, „Scheinbiss“ | Bisswunde mit Infektionsangst, nach der eingestellten Zeit Entwarnung, nie echt infiziert | |
| 10.5 | „Hitzewelle“ (z. B. 5 Min.), nach 1 Min. „Kälteeinbruch“ (5 Min.) | Kälte hält volle 5 Minuten, endet nicht nach 4 Minuten mit der Hitze | |
| 10.6 | Zomboid läuft, Einstellungen → Project Zomboid → „Neu installieren“ | Klare Meldung „Project Zomboid bitte vorher schließen“; die alte Mod funktioniert weiter. Nach dem Schließen klappt es | |
| 10.7 | Chaos-Effekt mit Zombies, Figur stirbt danach | Overlay „Tod nach Chaos-Effekt“ mit Abstand in Sekunden; „Hose fallen lassen“ vor einem Tod zählt nicht | |
| 10.8 | Statistik → Figur: Schläge, Treffer, Erfahrung, Stufen | Zählen im echten Spiel; falls ein Ereignis fehlt, steht „–“ und der Hinweis nennt das Ereignis (dann bitte melden) | |
| 10.9 | Effekte → Bibliothek und Effekt-Editor | Jeder Effekt zeigt eine Risikoklasse (harmlos, läuft aus, bleibt im Spiel, kritisch); die Klasse passt zum Gefühl | |
| 10.10 | ChaosCore während eines laufenden Effekts hart beenden (Task-Manager), neu starten | Effekte, die im Spiel schon gewirkt haben, werden nicht erstattet; nur die nicht gelaufenen | |
| 10.11 | Zombie-Effekte „Einfrieren“ und „Schwarmwissen“ in voller Stadt (z. B. Louisville-Rand), FPS beobachten | Kein spürbares Ruckeln; sonst FPS-Wert notieren | |

## 11. Vision: Übersicht, Baukasten 2.0, Lagebild, Die Welt erinnert sich, Meine Layouts (Mod 1.6.0)

Mod vorher neu installieren (Einstellungen → Project Zomboid → „Neu installieren“, Zomboid geschlossen). Alles hier
ist bisher nur gegen die Lua-Attrappe, den Simulator und das nachgebaute Twitch getestet.

| # | Prüfung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| 11.1 | Effekte → Liste: Chips der Wirkungsarten anklicken | Nur Effekte dieser Art; „an/gesamt“ stimmt; ein im Editor gesetzter Typ (Feld „Wirkungsart“) gewinnt | |
| 11.2 | Effekte → Vorbereitung → Twitch-Plätze | 50 Felder, belegt/frei/anderes Spiel passend zu Twitch (Creator-Dashboard vergleichen); Klick springt zum Effekt | |
| 11.3 | Bibliothek → Rotation mit „gemischt“ | Die gewählten Effekte verteilen sich über die Wirkungsarten, nicht 5× Zombies | |
| 11.4 | Effekt-Editor → Kombi, Schritt 2 „wenn mind. 5 Zombies, sonst Heilung“; einmal mit Horde, einmal ohne auslösen | Mit Horde läuft Schritt 2, ohne Horde der Sonst-Schritt; Zeitleiste im Editor passt zum Ablauf | |
| 11.5 | Live: Lagebild beim Kämpfen, Bluten, wenig Leben | ruhig → angespannt → kritisch passend; fällt erst nach etwa 15 s zurück; Spiel pausiert/Hauptmenü: „kein Spiel“, nie „ruhig“ | |
| 11.6 | Lagebild kritisch, Effekt-Banner an | Banner zeigt nur Hilfe-Effekte; Overlay-Fenster „Lagebild“ (Studio einschalten) zeigt Stufe und Gründe | |
| 11.7 | Rettungsaufruf einschalten (Vorgabe: 1 Hilfe, 60 s), Lage kritisch werden lassen | Overlay „HILFE!“ mit Countdown, Chatzeile; nach einer Hilfe-Einlösung „RETTUNG KOMMT“ und Erste Hilfe läuft; ohne Hilfe nach 60 s Abbruchzeile; 20 Min. kein neuer Aufruf | |
| 11.8 | Effekt mit Sound „Alarm“ (Editor → Sound), Lautstärke im Overlay auf 30 % | Ton in OBS hörbar, leiser als vorher; ohne eigenen Sound bleibt der bisherige Ton | |
| 11.9 | Community → Legenden; im Chat `!legende <name>` | Titel stimmen mit dem Verlauf (z. B. 25× Hilfe = Schutzengel); Text unter 500 Zeichen | |
| 11.10 | Geschenk-Effekt mit Widmung (z. B. „{user}s Axt“), damit 10 Zombies töten | Overlay-Zeile „⚔ …s Axt: 10 Zombies erledigt“ und Chatzeile; Community → Legenden → Gegenstände zeigt den Stand | |
| 11.11 | Dieselbe Axt bis zum Zerbrechen benutzen | Einmal „🪦 …s Axt fiel nach N Zombies“, N stimmt ungefähr mit dem Spiel; Speichern/Laden zählt weiter (ModData) | |
| 11.12 | KI-Texte (Einstellungen → KI, „Lage-Satz“, experimentell) mit verbundener KI | Lage-Satz passt zur Lage, nie erfundene Werte; ohne Antwort binnen 3 s erscheint der Vorlagen-Satz; ab Werk aus | |
| 11.13 | Overlay → Studio → „Aktuelles Bild speichern als“ zwei Layouts, dann umschalten | OBS zeigt sofort das andere Layout (Positionen, Fenster, Aussehen); nach Neustart von ChaosCore sind beide noch da | |
| 11.14 | Doppelklick auf `scripts\Release-signieren.bat` bei einem neuen, unsignierten Release | Findet das Release, prüft alle Dateien, fragt nach, signiert, lädt hoch und meldet „Nachgeprüft: gültig“; ohne gh klare Anleitung zum Hochladen von Hand | |
| 11.15 | Beim ersten Doppelklick das Angebot „Passwort für nächstes Mal merken?“ mit ja beantworten, danach die .bat erneut | Kein Passwort mehr nötig; `Release-signieren.bat vergessen` löscht es wieder | |
| 11.16 | Effekte → Liste: die 17 neuen Effekte einzeln einschalten und auslösen (Batterien, Chips, Hundefutter, Vorschlaghammer, Barrikaden-Set, Volltanken, Rettungspaket, Guten Morgen, Wackelige Beine, Wahnsinn, Handschuhe weg, Uhr weg, Motorschaden, Betrunken, Autopech, Stromausfall bei Nacht, Sie kommen alle) | Jeder läuft wie beschrieben; fehlt ein Gegenstand in der Spielversion, wird sauber erstattet (dann Gegenstand melden); Motor nie unter 10 | |
| 11.17 | Gegenstände mit Geschichte: Meilensteine auf „3, 6“ stellen, mit einer gewidmeten Waffe 6 Zombies töten | Meldung bei 3 und bei 6 | |
| 11.18 | Lagebild: „Kritisch ab“ auf 3 stellen, in einen Kampf gehen | Kritisch kommt früher als vorher | |
| 11.19 | Die 23 Effekte der zweiten Runde per Bits-Simulation auslösen (vor allem Katana, Molotow, Munition, Sanitäts- und Militärabwurf, Steinzeit-Set, Angel-Set) | Alle Gegenstände kommen an; fehlt eine ID in der Spielversion, wird sauber erstattet (dann melden) | |
| 11.20 | Mütze weg, Handschuhe weg, Uhr weg, Schuhe weg mit angezogener Kleidung | Stück liegt am Boden (prüft auch die neuen ItemBodyLocation-Konstanten); im Stream-Check auf eigener Testwelt am Ende wieder angezogen | |

## 12. Verrückte Effekte-Bibliothek (Mod 1.7.0)

Mod vorher neu installieren (Einstellungen → Project Zomboid → „Neu installieren“, Zomboid geschlossen). Alles hier ist
nur gegen die Lua-Attrappe (`test/pz-mod-lua.py`) und das nachgebaute Twitch getestet. Unsicher sind vor allem echte
Spiel-Funktionen, die die Attrappe nur nachahmt: Feuer (`IsoFireManager.StartFire`, `stopFire`, Erkennen per `IsoFire`),
Teleport (`setX/setY/setLx/setLy`), `setGhostMode`, `doZombieSpeed`, `BaseVehicle:triggerAlarm/repair`. Am besten auf
einer eigenen Testwelt, die Effekte über Effekte → Ausprobieren oder die Bits-Simulation auslösen.

| # | Prüfung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| 12.1 | Ring of Fire draußen auf freiem Feld | Geschlossener Feuerkreis Radius ~6; innen kein Feuer, auch nicht nach 2 Min.; nach Ablauf alles aus und „Feuerring überlebt!“; **kein Feld geht kurz aus** (ab Mod 1.7.1) | 2.7.0/1.7.0 (Oliver, vor 21.12.2026): funktioniert gut, aber Kreis verschwindet gelegentlich ~1 s. Mod 1.7.1 zündet alle 0,2 s nach statt jede Sekunde: bitte erneut prüfen |
| 12.2 | Ring of Fire neben einem Haus (1–3 Felder) und in einem Haus | Neben dem Haus: entweder Ring mit Lücke zum Haus hin oder Erstattung „zu nah an Gebäuden“; im Haus: Erstattung „nur draußen“; **das Haus fängt nie Feuer** | |
| 12.3 | Feuer-Arena (6 Zombies von außen) | Zombies laufen durchs Feuer und brennen; brennende Zombies zünden innen nichts dauerhaft an (wird jede Sekunde gelöscht); FPS notieren | |
| 12.4 | Der Ring schrumpft | Ring wird alle paar Sekunden um ein Feld enger, „Der Ring wird enger!“, endet bei Radius 3 | |
| 12.5 | Während Ring of Fire: Not-Aus in ChaosCore | Alle Feuer aus, keine Überlebt-Meldung; Gras darf verbrannt aussehen | |
| 12.6 | Teleport-Unfall drinnen und draußen, Flummi | Drinnen landet die Figur im selben Haus, draußen nie in einem Haus; keine Figur in Wänden; Kamera folgt sofort; **keine roten Lua-Fehler** | Fehler (2.7.0/1.7.0, Oliver): Figur wird versetzt, aber Lua-Fehlermeldungen unten rechts. Bitte direkt danach `console.txt` schicken |
| 12.7 | Zurückspulen (30 s), dabei weglaufen; einmal im Auto sitzen, wenn die Zeit um ist | Nach 30 s zurück am Platz; im Auto: „Zurückspulen fällt aus“ | |
| 12.8 | Notausgang mitten in einer Gruppe Zombies | Sprung an einen Platz ohne Zombies in der Nähe, auch bei wenig Leben | |
| 12.9 | Mutprobe Kopfgeld: 5 Zombies in 60 s schaffen, einmal nicht schaffen | Fortschritt alle 15 s; geschafft: Verband/Tabletten mit Namen im Inventar; nicht geschafft: Lärm (bei wenig Leben fällt die Strafe aus) | |
| 12.10 | Pazifist (einmal zuschlagen), Schleichmission (einmal rennen) | Sofort „Nicht geschafft!“ mit Panik bzw. Lärm | |
| 12.11 | Tarnkappe 30 s neben Zombies | Zombies verlieren dich, nach 30 s sehen sie dich wieder; Speichern und Laden mittendrin: danach nicht mehr unsichtbar | |
| 12.12 | Unverwundbar 20 s, sich beißen lassen | Kein Schaden in den 20 s; danach wieder normal; Speichern/Laden mittendrin hebt es auf | |
| 12.13 | Bratpfannen-Duell mit Zweihandwaffe in der Hand | Bratpfanne in der Hand, Zweihandwaffe im Inventar; nach 45 s ist die eigene Waffe wieder in beiden Händen, die Pfanne weg | |
| 12.14 | Turbo-Zombies und Zeitlupen-Zombies | Zombies rennen bzw. schlurfen; nach Ablauf wieder Tempo laut Spieleinstellung (bei „gemischt“ werden sie schnelle Schlurfer, bitte notieren) | |
| 12.15 | Strike!, Piñata-Zombies | Zombies in 10 Feldern fallen um; erledigte Zombies tragen danach einen Gegenstand aus der Liste | |
| 12.16 | Feuerwerk | Blitze/Knall ~20 Felder entfernt, Zombies laufen dorthin, kein Feuer | |
| 12.17 | Scherbenmeer ohne Schuhe | Glas auf Feldern um die Figur, nie unter ihr | |
| 12.18 | Autoalarm und Boxenstopp an einem kaputten Auto | Alarm heult (oder Ersatzton), Zombies kommen; Boxenstopp macht alle Teile heil | |
| 12.19 | Dosen-, Bratpfannen-, Klopapier-, Geld-, Munitions-, Obstregen | Gegenstände fallen nach und nach um die Figur; fehlt eine ID in der Spielversion, Erstattung bzw. weniger Sorten (dann melden) | |
| 12.20 | Stream-Check auf eigener Testwelt mit Ring of Fire, Teleport, Gegenstandsregen | Am Ende: Feuer aus, Figur zurück am Startplatz, Regen-Gegenstände weg | |
| 12.21 | Bibliothek → Reihe „Mutproben“ | Feuerring-Effekte und Mutproben stehen dort; Platzplan zeigt die neue Farbe | |

## 13. Freigabe 3.0: Verlässlichkeit (Mod 1.7.1)

Am besten mit einem zweiten Twitch-Konto und einer Testwelt. Vorher Sicherung anlegen.

| # | Prüfung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| 13.1 | Update von 2.7.0 mit echten Daten, danach Preise, Layouts, Guthaben und Chronik ansehen | Alles unverändert; im Datenordner liegt `ucc.db.schema4.bak` | |
| 13.2 | Zuschauer-Seite öffnen, drei Bits-Eingaben mit gleichem Preis nacheinander cheeren (`Cheer100 #…`) | Es kommt jedes Mal genau der angezeigte Effekt | |
| 13.3 | Mit falschem Code und mit dem Code eines ausgeschalteten Effekts cheeren | Kein Effekt; offener Fall unter Bits → Guthaben mit Grund | |
| 13.4 | Während ein Effekt läuft, Project Zomboid über den Task-Manager beenden | „Braucht dich“ zeigt einen Klärungsfall oder die Einlösung ist erstattet; nach Neustart kein zweiter Effekt | |
| 13.5 | Effekt einlösen, währenddessen Netzwerk 30 s trennen | Effekt läuft einmal; Einlösung zeigt „Twitch-Meldung wird nachgeholt“, danach bestätigt | |
| 13.6 | ChaosCore mitten in der Warteliste beenden und neu starten | Jede Einlösung hat danach einen Ausgang, nichts läuft doppelt | |
| 13.7 | Kritische Lage mit Rettungsaufruf, gleichzeitig ein Bits-Effekt | Rettung läuft vor dem Bits-Effekt | |
| 13.8 | Gerettet werden und eine Minute weiterspielen; danach dasselbe und vorher sterben | Erst nach dem Überstehen zählt die Rettung in der Legende (einmal je Person); beim Tod nicht | |
| 13.9 | Effekte → Ausprobieren, nichts umstellen, auslösen | „Nur Vorschau“: im Spiel, im Overlay und auf Twitch passiert nichts | |
| 13.10 | Dasselbe mit „Echtes Spiel“ | Erst Angenommen, dann An das Spiel gesendet, dann Bestätigt; Hinweis vor riskanten Effekten | |
| 13.11 | Nur Zomboid, kein CS2: Auto-Lebendig mit 60 s Ruhezeit und zwei harmlosen Effekten | Löst als „ChaosCore“ aus; bei Pause, Tod oder Menü steht der Wartegrund in der Karte | |
| 13.12 | Rückblick nach einem kurzen Stream ohne Chat | Keine Preisempfehlung wegen schwacher Reaktion; „Chat gemessen bei 0 von …“ | |
| 13.13 | Deinstallieren, bei der Frage nach den Einstellungen einmal „Nein“ und einmal „Ja“ | Bei „Nein“ bleiben Einstellungen und Login für die nächste Installation, bei „Ja“ sind sie gelöscht | |
