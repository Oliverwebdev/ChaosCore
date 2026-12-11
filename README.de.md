<p align="center">
  <img src="docs/images/banner.png" alt="ChaosCore – Dein Twitch-Chat spielt dein Spiel" width="100%">
</p>

<!-- download:start (updated automatically by the release workflow) -->
<p align="center">
  <a href="https://github.com/Oliverwebdev/ChaosCore/releases/download/v2.6.0-beta.1/ChaosCore-2.6.0-beta.1-Setup.exe"><img src="docs/images/download-windows-de.png" alt="ChaosCore für Windows herunterladen" width="440"></a>
  <br>
  <sub><b>v2.6.0-beta.1</b> · <a href="https://github.com/Oliverwebdev/ChaosCore/releases/download/v2.6.0-beta.1/ChaosCore-2.6.0-beta.1-Setup.exe">Setup.exe</a> · <a href="https://github.com/Oliverwebdev/ChaosCore/releases/download/v2.6.0-beta.1/ChaosCore-2.6.0-beta.1-portable.zip">portable ZIP (ohne Installation)</a> · <a href="https://github.com/Oliverwebdev/ChaosCore/releases">alle Versionen</a></sub>
</p>
<!-- download:end -->

<p align="center">
  <a href="https://github.com/Oliverwebdev/ChaosCore/releases"><img alt="Download" src="https://img.shields.io/github/v/release/Oliverwebdev/ChaosCore?include_prereleases&label=download&color=B026FF&style=for-the-badge"></a>
  <a href="https://github.com/Oliverwebdev/ChaosCore/actions/workflows/tests.yml"><img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/Oliverwebdev/ChaosCore/tests.yml?branch=main&label=tests&style=for-the-badge"></a>
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-00f0ff?style=for-the-badge">
  <img alt="Spiele: CS2 und Project Zomboid" src="https://img.shields.io/badge/games-CS2%20%7C%20Project%20Zomboid-c9b26b?style=for-the-badge">
  <a href="LICENSE"><img alt="License: GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-5cff9a?style=for-the-badge"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Deutsch</b>
</p>

---

**ChaosCore macht deine Zuschauer zum unberechenbarsten Teammate, das du je hattest.**
Sie geben Twitch-**Kanalpunkte** oder **Bits** aus, und in deinem Spiel passiert etwas — *live*.

- In **Counter-Strike 2** dreht sich WASD um, dein Fadenkreuz wird so groß wie eine Wand, du darfst nur
  noch das Messer halten — und wenn du deswegen stirbst, merkt sich ChaosCore, **wer es war**.
- In **Project Zomboid** entscheidet der Chat, ob du überlebst: einer schenkt dir einen Verband mit seinem
  Namen, der Nächste schickt dir drei Zombies in den Rücken, Nebel zieht auf, ein Hubschrauber kreist.

Läuft komplett auf deinem PC. Keine Cloud, kein Konto bei uns, kein Stream-Key, kein Speicherzugriff aufs Spiel.

<p align="center">
  <img src="docs/images/overlay.png" alt="ChaosCore-OBS-Overlay in CS2: Effekt-Banner, Warteschlange, letzte Effekte, Chaos-Level, Season-Rangliste, Bits-Moment und Session Stats" width="100%">
  <br><sub>Das OBS-Overlay in CS2: Effekt-Banner mit dem, was Zuschauer gerade einlösen können, Warteschlange, letzte Effekte, Chaos-Level, Season-Rangliste, Bits-Moment und Session Stats (Beispieldaten).</sub>
</p>

## Warum es ChaosCore gibt

Ich streame als [Mr.Unknown_GER](https://twitch.tv/mr_unknown_ger). Kanalpunkte enden meistens
als Sound oder Chatzeile — kurz lustig, dann vergessen. Ich wollte, dass meine Zuschauer wirklich
*ins Spiel greifen*: meine Steuerung umdrehen, mir das Gewehr wegnehmen, meine Figur mit einem
Erste-Hilfe-Kasten retten oder unter einer Horde begraben. Und es sollte hinterher zählen — wer mich
erwischt hat, bekommt es gutgeschrieben. Das ist ChaosCore: zuerst für meinen eigenen Stream gebaut,
so gemacht, dass jeder Streamer es in ein paar Minuten einrichten kann.

## Download

Kein Git, keine Befehle — einfach oben auf den großen Download-Knopf klicken.

1. Die `Setup.exe` herunterladen und doppelklicken. Keine Administrator-Rechte, nichts
   nachzuinstallieren — Node.js und AutoHotkey sind dabei.
2. Das Einrichtungs-Fenster führt dich in etwa fünf Minuten durch alles: welche Spiele du streamst, Anmeldung bei Twitch (ohne
   eigene Twitch-App, mit Standard- oder erweiterten Rechten), Spieldateien bzw. die Zomboid-Mod, Belohnungen. Jeder Schritt wird geprüft und erklärt.
3. In OBS eine **Browser-Quelle** anlegen: `http://127.0.0.1:7788/overlay`, 1920 × 1080. Fertig.

Lieber ohne Installer? `portable.zip` entpacken und die `.exe` starten.

> **Early Access:** ChaosCore wird aktiv entwickelt (aktuell: **2.7 Beta**). CS2 ist live in CS2 und OBS
> unter Windows getestet. Für Project Zomboid läuft der echte Mod-Code in automatischen Tests gegen ein nachgebautes
> Spiel; die Abnahme im echten Spiel steht in [TEST_STATUS](docs/dev/TEST_STATUS.md). Die neuesten Funktionen (Lagebild, Zuschauer-Legenden,
> Rettungsruf, Gegenstände mit Geschichte, Overlay-Studio, Spieler-HUD, Effekt-Tests, Rückblick) sind bisher nur gegen ein simuliertes Spiel und ein nachgebautes Twitch getestet. Rechne mit Ecken und Kanten —
> [Fehlermeldungen](https://github.com/Oliverwebdev/ChaosCore/issues/new/choose) sind sehr willkommen.
> Windows SmartScreen kann warnen, weil der Installer noch nicht signiert ist (siehe unten).

<details>
<summary><b>Windows warnt „Der Computer wurde durch Windows geschützt“?</b></summary>

Das passiert bei Programmen ohne kostenpflichtiges Code-Signing-Zertifikat, die noch wenige Leute
heruntergeladen haben. Es heißt nicht, dass etwas mit der Datei nicht stimmt. Klicke auf
**Weitere Informationen** und dann auf **Trotzdem ausführen**.

Wer sichergehen will: Jedes Release enthält `SHA256SUMS.txt` mit den Prüfsummen aller Dateien, vom
Entwickler signiert (`SHA256SUMS.txt.sig`). In der Eingabeaufforderung zeigt
`certutil -hashfile ChaosCore-…-Setup.exe SHA256` die Prüfsumme deiner Datei, sie muss mit der Zeile in
`SHA256SUMS.txt` übereinstimmen. Updates aus dem Dashboard prüft ChaosCore selbst, Prüfsumme und
Signatur. Details in [SECURITY.md](SECURITY.md).
</details>

## Spiele

| | Counter-Strike 2 | Project Zomboid (Build 42, Einzelspieler) |
|---|---|---|
| **Wie Effekte ins Spiel kommen** | Simulierte Tastatur-/Mauseingaben über AutoHotkey, nur ins aktive Spielfenster | Eine kleine lokale Mod, die ChaosCore installiert (kein Workshop) und die nur geprüfte Bausteine ausführt |
| **Spiel auslesen** | Valves offizielle Game State Integration | Herzschlag der Mod: Leben, Zombies in der Nähe, Überlebenszeit, Kills … |
| **Effekte** | 23 fertige Effekte (WASD invertiert, Knife Time, Fadenkreuz riesig, Kauf-Sperre …) | 184 Kanalpunkte-Effekte und 181 Bits-Stufen (dazu 2 Hardcore auf Wunsch) — jeder Effekt **♥ hilft** oder **☠ macht Chaos** |
| **Statistik** | Session Stats mit Toden *durch Chaos* und Folter-Rangliste | Hilfe gegen Chaos, Helfer und Chaosstifter, was deine Figur erlebt hat, ein Nachruf pro Figur |

Du wählst einmal deine Spiele; jedes hat eigene Kanalpunkte-Belohnungen und Bits-Stufen. Wechseln ist ein
Klick — ChaosCore löscht die Belohnungen des alten Spiels auf Twitch und legt die des neuen an.

## Project Zomboid

<p align="center">
  <img src="docs/images/zomboid.png" alt="ChaosCore-Dashboard im Zomboid-Design: Effekte wie Eigenschaften, Hilfe grün, Chaos rot" width="100%">
  <br><sub>Das Dashboard im Zomboid-Design: Effekte sehen aus wie Eigenschaften bei der Figurenerstellung (Beispieldaten).</sub>
</p>

- **Hilfe oder Chaos.** Geschenke mit Zuschauernamen (*„Lenas Axt“*), Wasser, Kaffee, Erste Hilfe, ein
  Feldchirurg, ein Versorgungsabwurf oder ein Fluchtwagen — oder Heißhunger, Niesanfälle, Lärm, Zombies von
  hinten, Nebel, Gewitter, ein Hubschrauber, Feuer, ein Fake-Biss und die Wellen der **Letzten Chance**.
  Eine Vorgabe entscheidet: ab Werk *Beides für alle* (oder Kanalpunkte helfen und Bits schaden, oder umgekehrt).
  Wer cheert, wählt einen Effekt genau, indem er ihn in der Nachricht nennt (*Cheer500 Hubschrauber*).
- **Passt zu Twitchs Grenzen.** Twitch erlaubt 50 Belohnungen pro Kanal, deshalb schalten die Vorgaben bei
  Kanalpunkten 20 **Kern**-Effekte ein; die Karte **Twitch-Plätze** zeigt, was belegt und was frei ist.
- **Über 180 Effekte** (Mod 1.7.0), darunter eigene Erfindungen wie *Ring of Fire* (überlebe den Feuerkreis) und *Mutproben*, viele angelehnt an die MIT-lizenzierte Chaos Mod: *Schwarmgeist*,
  *Zombie-Hydra*, *Zombie-Regen*, Sprinter, Spiegelschaden, *Beweg dich oder blute*, Alarmanlage, platter
  Reifen — und zum Helfen *Erstarrt!*, *Zweiter Atem*, ein Schlüsselbund oder ein Lagerfeuer.
- **Effekt-Baukasten ohne Code.** Einzelne Bausteine, **Kombis** (Lärm, 10 s später Zombies),
  **Zufallstöpfe** für Kanalpunkte, ein **Schutzengel**, der den nächsten Chaos-Effekt abwehrt, Stärke
  sanft/normal/heftig und Bedingungen (nur nachts, nur draußen, Mindest-Leben).
- **Szenen statt Einzeleffekte.** Jeder Effekt kann zur kurzen Szene werden: Warnung im Overlay, eine
  Chat-Zeile, eine Nachricht im Spiel, der Effekt selbst und ein Nachspiel, alles mit festen Zeitgrenzen.
- **Helfer gegen Chaos.** Auf Wunsch sammeln helfende Zuschauer gemeinsam Punkte, und mit genug Punkten
  trifft der nächste Chaos-Effekt eine Stufe sanfter. Ab Werk aus.
- **Überlebens-Chronik.** Nach jedem Spieltag (oder mit `!chronik` im Chat) fasst deine Figur im Spiel
  zusammen, wer geholfen und wer Chaos gestiftet hat.
- **Spenderspuren.** Versorgungsabwürfe können den Namen des Zuschauers tragen (*„Lenas Vorräte“*), so
  bleibt das Geschenk in der Welt.
- **Stream-Check.** Ein Knopf löst alle eingeschalteten Effekte nacheinander im Spiel aus und zeigt, ob
  jeder wirklich gewirkt hat — bevor du live gehst. Die Figur kann dabei nicht sterben und wird danach
  wiederhergestellt.
- **Effekt-Tests, die bleiben.** Der Stream-Check merkt sich das Ergebnis je Effekt (auch nach einem Neustart,
  ein geänderter Effekt gilt wieder als offen). Effekte von Hand markieren, fehlerhafte pausieren (auf Twitch
  sichtbar, aber nicht einlösbar), Check in einer gemerkten Testwelt oder im echten Spielstand — danach sind
  Waffenzustand, Batterien, fallengelassene Gegenstände, Wetter und Werte wie vorher.
- **Spieler-HUD (Mod 1.5.0).** Live-Werte deiner Figur im Overlay — Leben, Waffe, Zustände, Wunden je
  Körperteil, Infektion — ruhig oder im Zomboid-Look. Wenig dauerhaft, viel bei Bedarf; Zuschauer rufen eine
  Charakterkarte (`!figur`) und eine Überlebensakte (`!akte`) auf.
- **Simulator.** Ein erfundener Spielverlauf (Zombies, Wunden, Gewitter, Infektion), um Overlay, HUD und Effekte
  ohne laufendes Spiel einzurichten.
- **Hardcore — nur mit deinem Ja.** Echter, infizierter Biss oder Todesurteil, nur für Bits, mit
  Mindestpreis (ab Werk 5.000 Bits), Countdown im Overlay und Abbrechen-Knopf für dich. Ab Werk aus.
- **Sicher ab Werk.** Gnadenregel bei wenig Leben (für einen schweren Lauf abschaltbar), Zombie-Obergrenze, außerhalb von Hardcore tötet nichts
  und nichts infiziert wirklich. Effekte warten, solange das Spiel pausiert ist, und laufen nach dem Laden
  eines Spielstands nie doppelt.
- **Statistik.** Strecke zu Fuß und im Auto, Schüsse, Treffer und Trefferquote, Kratzer, Bisse,
  Knochenbrüche, Erfahrung, Schlaf — pro Figur, Stream und Season, dazu ein Nachruf, wenn die Figur stirbt.
  Alles jederzeit einzeln zurücksetzbar.

Ausführlich: [`docs/ZOMBOID.md`](docs/ZOMBOID.md).

## Was es kann

| | |
|---|---|
| **Kanalpunkte *und* Bits** | Für jeden Kanal nutzbar, seit Twitch im Mai 2026 die [Monetarisierung für alle](https://blog.twitch.tv/en/2026/05/13/monetization-for-all/) geöffnet hat — kein Affiliate nötig. |
| **Bits ohne Zufall** | Zuschauer bekommen immer genau das, was auf der Stufe steht. CS2: *Goldener Kill*, *Rundentaufe*, *Boss-Runde*, *Chaos-Parlament*, optional das Bits-Menü (`Cheer300 wasd` = 3 Minuten). Zomboid: eine Leiter von 100 bis 5.000 Bits, dazu Hardcore auf Wunsch. |
| **Preise für deinen Kanal** | Eine Preisstufe getrennt für Kanalpunkte und Bits — von *Kanal im Aufbau* (aus einem 5.000-Bits-Effekt werden 500) bis *großer Kanal*. Jeden Effekt mit einem Klick zwischen Kanalpunkten und Bits verschieben. |
| **Sauberer Twitch-Abgleich** | Ein Knopf löscht alle ChaosCore-Belohnungen auf Twitch (offene Einlösungen erstattet) und legt genau die gewählten neu an — keine Reste anderer Spiele, immer Platz. |
| **Effekt-Baukasten ohne Code** | Jeden Effekt bearbeiten, kopieren, testen und teilen, auch die mitgelieferten; eine KI baut auf Wunsch aus einer Idee einen Effekt aus geprüften Bausteinen. |
| **Verlauf jeder Einlösung** | Jede Einlösung zeigt ihren ganzen Weg: empfangen, in der Warteschlange, ans Spiel geschickt, bestätigt oder gescheitert, erstattet — so siehst du genau, warum etwas nicht passiert ist. |
| **Ausprobieren vor dem Stream** | „Zuschauer simulieren“ löst Belohnungen und Bits wie echt aus, ohne Twitch oder deine Statistik zu berühren; für CS2 gibt es eine Erst-Test-Checkliste, für Zomboid den Stream-Check. |
| **Highlights & Clips** | Starke Momente werden Stream-Marker, Twitch-Clips und lokale OBS-Clips — auch hochkant mit deinem Logo (ffmpeg per Klick). Optional Upload zu YouTube Shorts und TikTok, optional KI für Titel und Hashtags. |
| **Raid, Follow, Abo, Hype Train** | Können selbst einen Effekt auslösen — als Begrüßung oder Dankeschön. |
| **OBS** | Ein eigener Bereich: Verbindung, Overlay-Quelle, Clips & Aufnahme und System-Aktionen (Szene wechseln, Quelle ein/aus, Stream nach Countdown beenden, Spiel starten) — nur freigeschaltet, auf Wunsch mit deinem OK. Das Dashboard läuft auch als OBS-Dock; Adresse und Schlüssel für Stream-Deck-Plugins und Skripte stehen unter *ChaosCore & PC*. |
| **OBS-Overlay** | Alerts, Warteschlange, Verlauf (bis 30), Chaos-Level bzw. *Hilfe gegen Chaos*, Community-Ziel, frei wählbare Statistik, Bits-Momente, Hardcore-Countdown und ein **Effekt-Banner** (Karte oder Leiste), das zeigt, was ein Effekt tut, mit demselben Text, den Zuschauer auf Twitch sehen. Alles im **Overlay-Studio** auf einer Bühne anordnen, die die Spielanzeigen markiert, mit Vorlagen und Beispieldaten; Fenster überlappen nie; OBS-Quellen per Klick anlegen. Über eine lokale Schnittstelle kann ein Helfer (z. B. ein KI-Assistent auf deinem PC) das Layout bauen — siehe [`docs/OBS-LAYOUT.md`](docs/OBS-LAYOUT.md). |
| **Dashboard für jeden Bildschirm** | Zehn Bereiche mit Unterreitern, eine Ansicht *Einfach* mit nur den Alltags-Reitern, Suche über alle Einstellungen (Strg+K) und ein Live-Feld mit Not-Aus — vom schmalen OBS-Dock bis zum Ultrawide-Monitor. Vier Designs: Dunkel, Unknown, Hell und Zomboid. |
| **Updates, Sicherungen, Diagnose** | Signierte Updates per Klick (auch Wechsel auf jede andere Version), automatische Sicherungen, ein Systemcheck mit Ampel pro Dienst und „Beheben“-Knopf, der an die richtige Stelle springt. |
| **Bibliothek, Aufstellungen, Regeln** | Alle Effekte auf einer Karte (Wirkung × Preis), gespeicherte Aufstellungen mit Rotation (z. B. 40 feste + 10 wechselnde) und Tauschvorschläge; Cooldown und Limit pro Gruppe, Sammeländerungen mit Vorschau und Rückgängig — keine 50 Effekte einzeln einstellen. Von Hand angelegte Belohnungen lassen sich übernehmen. |
| **Live-Cockpit** | Bereit-Check vor dem Stream, wer gerade im Chat aktiv ist (nur im Dashboard), große Cockpit-Ansicht für den zweiten Monitor, Stream-Infos und eine schlanke Statusleiste (Twitch, Live, Spiel — alles andere nur als roter Punkt bei Problemen). |
| **Rückblick nach dem Stream** | Welche Effekte den Chat wirklich bewegt haben (Nachrichten in der Minute danach gegen den üblichen Chat), was oft gewollt und erstattet wurde, was nie lief — mit begründeten Vorschlägen für Preise und Auswahl, die erst ein Klick übernimmt. |
| **Stream-Rezepte** | Wie soll der Abend werden? Ein Klick stellt Balance, Helfer, Ziel-Art, Warteschlange und Auto-Lebendig passend ein, mit Vorschau, eigenen Rezepten und einem Schritt zurück. |
| **Zuschauer-Seite** | Alle aktiven Effekte mit Preis und Beschreibung als eine Datei zum Hochladen, dazu ein fertiger Twitch-Panel-Text; `!effekte` nennt den Link. |
| **Overlay für Neue** | Info-Banner *„Wer spielt hier eigentlich?“*, Chat im Overlay, „Passt gerade“ im Effekt-Banner, und Zuschauer dürfen das Overlay in vorbereiteten Grenzen umgestalten. |
| **Chat-Befehle** | `!wie`, `!effekte`, `!effekt <Name>` eingebaut; Moderatoren bekommen `!cc`-Befehle in zwei Stufen (Pause, Weiter, Status …) — den Not-Aus gibt es nie per Chat. Chat-Ansagen gehen auch mit eigenen Texten. Auto-Pause pausiert deine Belohnungen auf Twitch, solange das Spiel nicht bereit ist. |
| **Community** | Community-Ziel (Chaos, Gemeinsam, Sprint oder Tauziehen, mit Salve oder Ehrung), Seasons, Daily Contract, Auto-Lebendig, Chat-Befehle, teilbare Presets mit Vorschau vor dem Import. |
| **Deutsch & Englisch** | Einrichtung, Dashboard, Overlay und Chat-Nachrichten, im Dashboard umschaltbar. |

<p align="center">
  <img src="docs/images/dashboard.png" alt="Das ChaosCore-Dashboard: Live-Bereich mit laufendem Effekt, Warteschlange, Session-Zahlen und Not-Aus" width="100%">
  <br><sub>Das Dashboard, während Project Zomboid im Simulator läuft: laufender Effekt mit Restzeit, Warteschlange, Session-Zahlen und das Live-Feld mit Not-Aus.</sub>
</p>

## Sicher im Stream

- **Feste Effektliste.** Zuschauer wählen aus dem, was *du* eingerichtet hast — nie Konsolenbefehle oder Code aus dem Chat.
- **CS2: Eingaben gehen nur ins Spiel.** Vor jeder einzelnen Eingabe wird der Fokus geprüft. Wechselst du
  mitten im Effekt mit Alt-Tab, stoppt er sofort und lässt jede Taste los.
- **Zomboid: nur geprüfte Bausteine.** Jeder Wert wird in ChaosCore und noch einmal in der Mod begrenzt;
  Gnadenregel und Zombie-Obergrenze; Hardcore bleibt aus, bis du es einschaltest.
- **Not-Aus** im Dashboard und als Hotkey `Strg+Alt+Ende` — stoppt in Zomboid auch laufende Wellen und
  setzt das Wetter zurück.
- **Warteschlange, Cooldowns und Limits pro Zuschauer.** Was nicht laufen kann, wird automatisch erstattet, mit Grund.
- **Abgesicherter Preset-Import.** Fremde Presets dürfen keine gefährlichen Tasten nutzen, nicht an
  Fokusprüfung oder Not-Aus-Hotkey, und eine fehlerhafte Datei wird als Ganzes abgelehnt.
- **Nur lokal.** Der Server hört auf `127.0.0.1`, Tokens bleiben in deinem Datenordner, und der
  Fehlerbericht wird nie automatisch verschickt.

> **Deine Verantwortung:** In CS2 simuliert ChaosCore Tastatur- und Mauseingaben wie ein Makro. Ob ein
> Anti-Cheat darauf reagiert, kann sich jederzeit ändern und liegt außerhalb von ChaosCore. Nutzung auf
> eigenes Risiko, nur Effekte ohne Vorteil im Spiel, und prüfe die aktuellen Regeln des Spiels und von
> Twitch. ChaosCore lässt dich das beim ersten Start einmal bestätigen.

## So funktioniert es

```mermaid
flowchart LR
  V[Zuschauer] -- Kanalpunkte / Bits --> T[Twitch EventSub]
  T --> E[ChaosCore<br/>Warteschlange · Limits · Erstattung]
  E -- simulierte Eingaben --> CS[CS2]
  CS -- Game State Integration --> E
  E -- Befehlsdatei --> M[Zomboid-Mod]
  M -- Quittung + Herzschlag --> E
  E --> O[OBS-Overlay]
  E --> D[Dashboard]
```

ChaosCore ist ein kleiner lokaler Node.js-Server. Er hört auf Twitch EventSub und liefert Dashboard und
Overlay an deinen Browser und OBS. Für **CS2** schickt er Effekte über AutoHotkey ins Spielfenster und liest
den Spielzustand über Valves offizielle Game State Integration (kein Speicherzugriff). Für **Project Zomboid**
spricht er über Dateien im Lua-Ordner des Spiels mit seiner eigenen Mod: Jeder Befehl wird quittiert, läuft
höchstens einmal und wartet, solange das Spiel pausiert ist.

## Selbst bauen

Braucht Node.js ≥ 22.13 (nutzt das eingebaute `node:sqlite`; keine npm-Abhängigkeiten).

```bash
git clone https://github.com/Oliverwebdev/ChaosCore.git
cd ChaosCore
npm run setup     # geführte Einrichtung im Terminal
npm start         # Server starten
npm test          # kompletter Selbsttest gegen simuliertes Twitch, OBS und Zomboid-Mod (~5 Min.; mit Lua-Test der Mod, wenn lupa installiert ist)
python3 test/pz-mod-lua.py   # die echte Zomboid-Mod (Lua 5.1) gegen nachgebaute Spielfunktionen (braucht lupa)
npm i --no-save eslint@9 @eslint/js@9 globals@17 && npm run lint   # Code-Prüfung (ESLint wird nur dafür geholt)
```

Der Windows-Installer wird unter Linux/WSL mit `npm run build:win` gebaut
(braucht `gcc-mingw-w64-x86-64-win32`, `nsis`, `zip`, `unzip`, `python3-pil`).

Anleitungen: Schnellstart in [`docs/ANLEITUNG.md`](docs/ANLEITUNG.md), alle Funktionen und Einstellungen in
[`docs/HANDBUCH.md`](docs/HANDBUCH.md), Project Zomboid in [`docs/ZOMBOID.md`](docs/ZOMBOID.md).

## Stand & Fahrplan

- [x] 1.x: CS2-Effekte, Bits-Stufen, Overlay, Dashboard, Presets, Seasons, Session Stats, Effekt-Editor, Highlights, OBS- & System-Aktionen, signierte Updates
- [x] 2.0: neues Dashboard für jede Bildschirmgröße, Overlay-Bühne mit Spielanzeigen, Bits-Leiter ohne Zufall, Erst-Test-Checkliste
- [x] 2.1: Uploads zu YouTube Shorts & TikTok, Belohnung „Clip das!“, KI-Assistent, Clip-Bereitschaft
- [x] 2.2: mehrere Spiele, **Project Zomboid** (Mod, 95 Effekte, Hilfe & Chaos, Baukasten, geschützter Stream-Check, Hardcore, Statistik), Preisstufen für kleine Kanäle, sauberer Twitch-Abgleich, Effekt-Banner und OBS-Layout-Schnittstelle, Effekt-Clips, Sicherungen, Diagnose, Dashboard mit Unterreitern sowie den Bereichen OBS und *ChaosCore & PC*
- [x] 2.3 (Beta, erstes Release seit 2.0, enthält 2.1 und 2.2): Zuverlässigkeit (Erstattungen, Twitch-Ausfälle, Mod-Neustarts), Verlauf jeder Einlösung, Zomboid-Szenen, Helfer gegen Chaos, Überlebens-Chronik, Spenderspuren
- [x] 2.4 (Beta, Test-Release, Mod 1.5.0): Spieler-HUD und Simulator, Effekt-Tests je Effekt, Bibliothek mit Aufstellungen und Rotation, Regeln mit Rückgängig, Live-Cockpit, Info-Banner und Chat im Overlay, Chat- und Moderatoren-Befehle, Auto-Pause, neue Community-Ziel-Arten — gegen ein simuliertes Spiel getestet, der Ingame-Test steht noch aus
- [x] 2.5 (Beta, Test-Release, Mod 1.5.0): Overlay-Studio, Effekt-Banner mit Beschreibung, eingebaute Twitch-App, Ansicht Einfach und Suche, Rückblick nach dem Stream, Stream-Rezepte, Zuschauer-Seite, Leistungsanzeige, Sprachwahl, Bits-Effekte per Name, bessere Werte für neue Installationen — gegen nachgebautes Twitch und Spiel getestet, der Ingame-Test steht noch aus
- [x] 2.6 (Beta, Test-Release, Mod 1.6.0): sichererer Stream-Check im echten Spielstand (Risikoklasse je Effekt), Lagebild (ruhig, angespannt, kritisch), Zuschauer-Legenden, Rettungsruf, Gegenstände mit Geschichte, Sound je Effekt, Effekt-Arten und Platzplan, Baukasten mit „wenn … dann … sonst“, Meine Layouts, Signieren per Klick, 40 neue Zomboid-Effekte — gegen Lua-Nachbau, simuliertes Spiel und nachgebautes Twitch getestet, der Ingame-Test steht noch aus
- [x] 2.7 (Beta, Test-Release, Mod 1.7.0): verrückte Effekte-Bibliothek mit 49 neuen Effekten — Ring of Fire (überlebe den Feuerkreis), Mutproben, Teleport und Zurückspulen, Tarnkappe, Turbo-Zombies, Gegenstandsregen, neue Reihe „Mutproben“ — gegen Lua-Nachbau und nachgebautes Twitch getestet, der Ingame-Test steht noch aus
- [ ] Weitere Spiele
- [ ] Signierter Installer

Alle Änderungen: [`CHANGELOG.md`](CHANGELOG.md). Fortschritt unter [Releases](https://github.com/Oliverwebdev/ChaosCore/releases).

## Mitmachen

Ideen, Fehlermeldungen und Pull Requests sind willkommen — siehe [CONTRIBUTING.md](CONTRIBUTING.md).
Sicherheitslücke gefunden? Bitte zuerst [SECURITY.md](SECURITY.md) lesen.

## Lizenz

ChaosCore ist freie Software unter der [GNU General Public License v3.0](LICENSE) oder später.
Mitgelieferte Software (Node.js, AutoHotkey) behält ihre eigenen Lizenzen — siehe
[THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md).

Gemacht von [WebDevOli](https://github.com/Oliverwebdev) · live auf Twitch als
[Mr.Unknown_GER](https://twitch.tv/mr_unknown_ger).

<sub>ChaosCore ist nicht mit Twitch, Valve oder The Indie Stone verbunden. Twitch ist eine Marke von Twitch
Interactive, Inc. Counter-Strike und CS2 sind Marken der Valve Corporation. Project Zomboid ist eine Marke
von The Indie Stone.</sub>
