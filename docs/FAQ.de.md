# ChaosCore – Häufige Fragen

<sub>[English](FAQ.md) · zurück zur [README](../README.de.md)</sub>

- [Allgemein](#allgemein)
- [Einrichtung und Voraussetzungen](#einrichtung-und-voraussetzungen)
- [Twitch, Kanalpunkte und Bits](#twitch-kanalpunkte-und-bits)
- [Project Zomboid](#project-zomboid)
- [Counter-Strike 2](#counter-strike-2)
- [Datenschutz und Sicherheit](#datenschutz-und-sicherheit)
- [Wenn etwas nicht klappt](#wenn-etwas-nicht-klappt)
- [Entwicklung](#entwicklung)

## Allgemein

**Was ist ChaosCore?**
Eine kostenlose Windows-App, mit der deine Twitch-Zuschauer per Kanalpunkte oder Bits Effekte in dem Spiel
auslösen, das du gerade streamst. Sie läuft auf deinem PC, spricht direkt mit Twitch und zeigt alles in einem
OBS-Overlay und einem Dashboard. Unterstützt werden derzeit Project Zomboid (Build 42, Einzelspieler) und
Counter-Strike 2.

**Was kostet es?**
Nichts. ChaosCore ist freie Software unter der GPL-3.0. Kein Abo, keine Umsatzbeteiligung, kein Konto bei uns.
Bits deiner Zuschauer gehen wie gewohnt über Twitch an dich.

**Was ist anders als bei anderen Chat-Interaktions-Tools?**
ChaosCore baut auf drei Ideen: Jeder Effekt ist eine eigene Twitch-Belohnung (keine Abstimmung, kein Glücksrad,
außer du willst eins), Zuschauer hinterlassen bleibende Spuren (Legenden, Gegenstände mit Geschichte,
Überlebens-Chronik), und alles läuft lokal ohne Dienst dazwischen. Es unterstützt weniger Spiele als große
kommerzielle Tools, geht dafür in jedem Spiel tiefer.

**Ist es fertig?**
Es ist eine Beta. CS2 und die Zomboid-Effekte sind im echten Spiel getestet, einzelne Funktionen werden noch
geprüft. Den ehrlichen Stand je Version und die bekannten Fehler zeigt [TEST_STATUS](dev/TEST_STATUS.md), dort
steht auch der Weg zur stabilen 3.0.

**Welche Sprachen?**
Die App (Einrichtung, Dashboard, Overlay, Chat-Nachrichten) gibt es auf Deutsch und Englisch. Die ausführlichen
Anleitungen in `docs/` sind deutsch; README, diese Fragen, der [Effektkatalog](EFFEKTE.md) und der Changelog gibt
es auch auf Englisch.

## Einrichtung und Voraussetzungen

**Was brauche ich?**
Windows 10 oder 11, ein Twitch-Konto und OBS (oder eine andere Streaming-Software mit Browser-Quelle). Node.js und
AutoHotkey sind im Installer dabei, Administrator-Rechte sind nicht nötig.

**Wie lange dauert die Einrichtung?**
Etwa fünf Minuten. Das Einrichtungs-Fenster fragt, welche Spiele du streamst, meldet dich mit einem Code bei Twitch
an, installiert die CS2-Dateien oder die Zomboid-Mod und legt deine Belohnungen an. Jeder Schritt wird geprüft.

**Wie kommt das Overlay in OBS?**
Browser-Quelle mit `http://127.0.0.1:7788/overlay` in 1920 × 1080 anlegen, oder die Quellen im Dashboard anlegen
lassen (Bereich OBS, braucht die OBS-WebSocket-Verbindung).

**Geht das auf einem zweiten PC?**
ChaosCore ist für einen PC gebaut: Es hört nur auf `127.0.0.1`, und für CS2 muss es Eingaben an das Spielfenster
auf demselben Rechner schicken. Das Dashboard läuft als OBS-Dock oder als eigenes Fenster auf einem zweiten Monitor.

**Wo liegen meine Einstellungen? Wie deinstalliere ich?**
Einstellungen, Statistik und Protokolle liegen in `%APPDATA%\ChaosCore`, das Programm in
`%LOCALAPPDATA%\Programs\ChaosCore`. Deinstallieren über Windows-Einstellungen → Apps; dabei fragt ChaosCore, ob
auch Einstellungen und Twitch-Login gelöscht werden sollen. Die ChaosCore-Belohnungen auf Twitch entfernt vorher
ein Knopf im Dashboard.

**Warum warnt Windows SmartScreen?**
Der Installer hat noch kein kostenpflichtiges Code-Signing-Zertifikat. Jedes Release enthält `SHA256SUMS.txt`, mit
der du die Datei prüfen kannst; siehe README und [SECURITY.md](../SECURITY.md).

**Wie funktionieren Updates?**
Das Dashboard prüft die GitHub-Releases, lädt das Update, prüft Prüfsumme und Signatur des Entwicklers und
installiert es. Dort kannst du auch auf jede andere Version wechseln.

## Twitch, Kanalpunkte und Bits

**Brauche ich Affiliate oder Partner?**
Nein. Seit Mai 2026 erlaubt Twitch Kanalpunkte und Bits für jeden Kanal
([Twitch-Blog](https://blog.twitch.tv/en/2026/05/13/monetization-for-all/)).

**Brauche ich eine eigene Twitch-Entwickler-App?**
Nein. ChaosCore bringt eine eigene öffentliche Twitch-App mit, du bestätigst die Anmeldung nur mit einem Code. Wer
möchte, kann weiter eine eigene App nutzen.

**Welche Twitch-Rechte fragt es an?**
Du wählst bei der Anmeldung. *Standard*: Kanalpunkte-Einlösungen verwalten und lesen, Bits lesen, Chat lesen und
schreiben. *Erweitert* zusätzlich: Stream-Marker und Clips, Stream-Titel, Regeln für Abo/VIP/Mod, Follows und Hype
Train sowie die Liste der Zuschauer im Chat. Deinen Stream-Key braucht ChaosCore nie.

**Twitch erlaubt nur 50 Belohnungen. Wie passen 184 Effekte?**
Es ist immer nur eine Auswahl an, ab Werk 20 Kern-Effekte für Kanalpunkte. Der Platzplan zeigt, welche Plätze
belegt sind, gespeicherte Aufstellungen wechseln die Auswahl, und die Rotation tauscht auf Wunsch einen Teil je
Stream. Bits sind keine Belohnungen, deshalb kann die ganze Bits-Leiter an sein; Zuschauer wählen einen Effekt,
indem sie Kurzcode oder Namen in den Cheer schreiben (`Cheer3000 #helicopter`).

**Was passiert, wenn ein Effekt nicht laufen kann?**
Er wird automatisch erstattet, mit Grund im Verlauf der Einlösung: Spiel pausiert, Warteschlange voll, Cooldown,
Spielwechsel oder Twitch-Ausfall. Bits kann Twitch nicht erstatten, deshalb führt ChaosCore sie als Guthaben für den
Zuschauer.

**Kann ich Preise und Texte ändern?**
Ja, jeden Preis, Text, Cooldown und jedes Limit pro Zuschauer. Preisstufen von *Kanal im Aufbau* bis *großer Kanal*
passen alle Preise auf einmal an, getrennt für Kanalpunkte und Bits.

## Project Zomboid

**Welche Version wird unterstützt?**
Build 42, Einzelspieler. Mehrspieler-Server werden nicht unterstützt. Die Mod meldet den Spiel-Build; ist er neuer
als der zuletzt geprüfte, warnt das Dashboard, und alles läuft weiter.

**Brauche ich den Steam Workshop?**
Nein. ChaosCore installiert seine kleine Mod in deinen Ordner `Zomboid\mods`; du schaltest sie im Mod-Menü und im
Spielstand ein. Sie wird nirgends hochgeladen.

**Kann ein Zuschauer meine Figur töten?**
Nur wenn du es erlaubst. Außerhalb von Hardcore tötet nichts und nichts infiziert wirklich. Eine Gnadenregel hält
Chaos bei wenig Leben zurück (auch wenn das Leben nicht lesbar ist), eine Obergrenze begrenzt Zombies. Hardcore
(echter infizierter Biss, Todesurteil) ist ab Werk aus, nur für Bits, mit Mindestpreis, Countdown und
Abbrechen-Knopf.

**Macht es meinen Spielstand kaputt?**
Der Stream-Check löst im echten Spielstand nur Effekte aus, die sich rückgängig machen lassen, und stellt danach
Waffenzustand, Batterien, Gegenstände, Wetter und Werte wieder her. Effekte mit bleibenden Spuren laufen nur in einer
eigenen Testwelt. Befehle laufen höchstens einmal, nie doppelt nach dem Laden und warten, solange das Spiel
pausiert ist.

**Welche Effekte gibt es?**
184 Kanalpunkte-Effekte, 181 Bits-Stufen und 2 Hardcore-Stufen, alle im [Effektkatalog](EFFEKTE.md). Eigene baust
du im Baukasten ohne Code.

## Counter-Strike 2

**Wie kommen Effekte in CS2?**
Als simulierte Tastatur- und Mauseingaben über AutoHotkey, nur ins aktive CS2-Fenster. Den Spielzustand liefert
Valves offizielle Game State Integration (nur lesend). Kein Speicherzugriff; ChaosCore legt nur die GSI- und
Tastenbelegungs-Dateien an.

**Ist das sicher wegen Anti-Cheat?**
ChaosCore verhält sich wie ein Makro. Ob ein Anti-Cheat darauf reagiert, kann sich jederzeit ändern und liegt
außerhalb von ChaosCore. Valves Regel zu Automatisierung (seit August 2024) steht neben der Spielmodus-Sperre. Nutze
nur Effekte ohne Vorteil im Spiel, am besten in lockeren Modi, und prüfe die aktuellen Regeln selbst. ChaosCore lässt
dich das beim ersten Start bestätigen.

**Nach einem Abbruch hängt eine Taste oder das Fadenkreuz.**
In der CS2-Konsole `ucc_restore` eingeben. Läuft CS2 als Administrator, muss auch ChaosCore als Administrator laufen.

## Datenschutz und Sicherheit

**Was verlässt meinen PC?**
Nur was eine Funktion braucht: Twitch (Anmeldung, Belohnungen, Chat, EventSub), GitHub (Update-Prüfung) und, nur
wenn du sie einrichtest, YouTube, TikTok oder ein KI-Anbieter. Keine Telemetrie, und der Fehlerbericht wird nie
automatisch verschickt.

**Kann der Chat Befehle auf meinem PC ausführen?**
Nein. Zuschauer wählen aus den Effekten, die du eingerichtet hast. Chat-Text wird nie ausgeführt. Moderatoren
bekommen feste `!cc`-Befehle (Status, Pause, Weiter …; Erstatten und Sperren nur in der Stufe Erweitert), den Not-Aus
gibt es nie per Chat.

**Wie werden meine Zugangsdaten gespeichert?**
Im Datenordner, mit Windows DPAPI geschützt: Nur dein Windows-Konto auf diesem PC kann sie lesen.

**Wie stoppe ich sofort alles?**
Not-Aus im Dashboard oder `Strg+Alt+Ende`. Er pausiert ChaosCore, stoppt den laufenden Effekt, erstattet alles
Wartende und beendet in Zomboid auch Wellen, Feuerkreise und das Wetter.

## Wenn etwas nicht klappt

**Zomboid reagiert nicht.**
Ist die Mod installiert und im Spielstand aktiviert, und läuft das Spiel (nicht im Pausenmenü)? ChaosCore & PC →
Programm & PC → Systemcheck zeigt den Grund und einen „Beheben“-Knopf.

**Belohnungen erscheinen nicht auf Twitch.**
Im Systemcheck die Anmeldung prüfen, dann die Belohnungen im Dashboard erneut mit Twitch abgleichen. Twitch zählt
auch Belohnungen anderer Apps zur 50er-Grenze.

**Wie melde ich einen Fehler?**
Über die [Fehler-Vorlage](https://github.com/Oliverwebdev/ChaosCore/issues/new/choose), mit der Datei vom Knopf
„Fehlerbericht erstellen“ im Dashboard. Sie enthält Protokoll und Einstellungen ohne Geheimnisse.

## Entwicklung

**Wie ist es gebaut?**
Ein kleiner Node.js-Server (≥ 22.13) ohne npm-Abhängigkeiten, mit dem eingebauten `node:sqlite`. Dashboard und
Overlay sind schlichtes HTML/JS, die Zomboid-Seite ist eine Lua-Mod. Mehr in [ARCHITECTURE](dev/ARCHITECTURE.md) und
[CONTRIBUTING](../CONTRIBUTING.md).

**Wie wird getestet?**
`npm test` ist ein kompletter Selbsttest gegen simuliertes Twitch, OBS und die Zomboid-Mod; die echte Lua-Mod läuft
gegen nachgebaute Spielfunktionen. Die CI läuft unter Linux und Windows. Die Abnahme im Spiel folgt dem
[Ingame-Testplan](dev/INGAME-TESTPLAN.md).

**Kann ich ein Spiel hinzufügen?**
Das Architektur-Dokument beschreibt, was ein neues Spiel liefern muss. Bitte zuerst ein Issue öffnen; bis 3.0 gilt
ein Funktionsstopp mit Fokus auf Stabilität.
