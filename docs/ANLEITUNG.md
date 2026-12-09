# Kurzanleitung

## 1. Einrichten (einmalig, ca. 5 Minuten)
Beim ersten Start öffnet sich das Einrichtungs-Fenster. Es fragt zuerst, welche Spiele du streamst
(Counter-Strike 2, Project Zomboid oder beide), und führt dich dann durch diese Schritte:
1. **Willkommen:** Übersicht, was schon passt.
2. **Twitch-App:** ChaosCore bringt eine eigene Twitch-Anwendung mit, du musst nichts anlegen. Wer lieber eine eigene App nutzt, findet den Weg unter „Eigene Twitch-Anwendung verwenden (für Profis)“.
3. **Anmelden:** Du bestätigst die Anmeldung bei Twitch mit einem Code. Dein Stream-Key wird nie gebraucht.
4. **Spiel:** Für CS2 Spielordner, Mausempfindlichkeit (Konsole: `sensitivity`) und Taste deiner Blendgranate – die nötigen CS2-Dateien werden installiert. Für Project Zomboid installiert ChaosCore seine kleine Mod in deinen Zomboid-Ordner (Details: [ZOMBOID.md](ZOMBOID.md)).
5. **Belohnungen:** Die Kanalpunkte-Belohnungen werden auf deinem Kanal angelegt (seit Mai 2026 für jeden Twitch-Kanal möglich, kein Affiliate nötig).
6. **Fertig:** Optional Desktop-Icon, Startmenü und Autostart.

## 2. OBS einrichten
Neue **Browser-Quelle**, Adresse `http://127.0.0.1:7788/overlay`, Größe 1920 x 1080. In der Quelle "Quelle beenden, wenn nicht sichtbar" aktivieren und FPS auf 30 stellen.

## 3. Im Stream
- Programm über das Icon starten, danach das Spiel starten (CS2 neu starten, damit die Dateien geladen werden; in Project Zomboid die Mod „ChaosCore“ im Spielstand aktivieren).
- Oben wählst du das aktive Spiel; ChaosCore legt die passenden Belohnungen auf Twitch an und löscht die des anderen Spiels.
- Das Dashboard zeigt links die Bereiche (Live, Effekte, Highlights, Statistik, Community, Overlay, OBS, Bits, Einstellungen, ChaosCore & PC), oben die Unterreiter des Bereichs und rechts immer das Live-Feld mit Warteschlange und **Not-Aus** (Hotkey `Strg+Alt+Ende`).
- Vor dem ersten Stream: bei CS2 Einstellungen → Spiele → „Hast du ChaosCore schon in echtem CS2 getestet?“ einmal Schritt für Schritt durchgehen; bei Project Zomboid Effekte → Vorbereitung → **Stream-Check** starten.
- Du kannst das Dashboard-Fenster schließen. Das Programm läuft im Hintergrund weiter. Zum Beenden: Dashboard öffnen (Icon erneut anklicken) und "Beenden".

## 4. Hilfe
- Maustaste oder Crosshair hängt nach einem Abbruch? CS2-Konsole: `ucc_restore`
- Project Zomboid reagiert nicht? Mod installiert und im Spielstand aktiviert? Läuft das Spiel (nicht im Pausenmenü)? ChaosCore & PC → Programm & PC → Systemcheck zeigt den Grund.
- Effekte reagieren nicht? Läuft CS2 als Administrator, muss auch dieses Programm als Administrator laufen.
- Blick-Effekt dreht zu weit oder zu wenig: Sensitivity in den Einstellungen prüfen.
- Probleme melden: Protokolldatei `ucc.log` im Datenordner (`%APPDATA%\<Programmname>`) mitschicken.

## 5. Hinweise
- Die Effekte simulieren Tasten wie ein Makro. Nutze nur Effekte ohne Vorteil im Spiel und prüfe die aktuellen Regeln von Valve (CS2/VAC) und Twitch selbst.
- Dieses Programm ist nicht mit Twitch, Valve oder The Indie Stone verbunden.
