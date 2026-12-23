<p align="center">
  <img src="docs/images/banner.png" alt="ChaosCore – Dein Twitch-Chat spielt dein Spiel" width="100%">
</p>

<!-- download:start (updated automatically by the release workflow) -->
<p align="center">
  <a href="https://github.com/Oliverwebdev/ChaosCore/releases/download/v2.7.0-beta.1/ChaosCore-2.7.0-beta.1-Setup.exe"><img src="docs/images/download-windows-de.png" alt="ChaosCore für Windows herunterladen" width="440"></a>
  <br>
  <sub><b>v2.7.0-beta.1</b> · <a href="https://github.com/Oliverwebdev/ChaosCore/releases/download/v2.7.0-beta.1/ChaosCore-2.7.0-beta.1-Setup.exe">Setup.exe</a> · <a href="https://github.com/Oliverwebdev/ChaosCore/releases/download/v2.7.0-beta.1/ChaosCore-2.7.0-beta.1-portable.zip">portable ZIP (ohne Installation)</a> · <a href="https://github.com/Oliverwebdev/ChaosCore/releases">alle Versionen</a></sub>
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
  <br>
  <a href="docs/EFFEKTE.md">Alle Effekte</a> · <a href="docs/FAQ.de.md">Häufige Fragen</a> · <a href="docs/README.md">Dokumentation</a> · <a href="CHANGELOG.md">Changelog</a> · <a href="SUPPORT.md">Hilfe</a>
</p>

---

**ChaosCore macht deine Zuschauer zum unberechenbarsten Teammate, das du je hattest.**
Sie geben Twitch-**Kanalpunkte** oder **Bits** aus, und in deinem Spiel passiert etwas, *live*.

- In **Counter-Strike 2** dreht sich WASD um, dein Fadenkreuz wird so groß wie eine Wand, du darfst nur
  noch das Messer halten. Stirbst du deswegen, merkt sich ChaosCore, **wer es war**.
- In **Project Zomboid** entscheidet der Chat, ob du überlebst: Einer schenkt dir einen Verband mit seinem
  Namen, der Nächste schickt dir drei Zombies in den Rücken, Nebel zieht auf, ein Hubschrauber kreist, und
  plötzlich stehst du in einem Feuerkreis, den du 60 Sekunden überleben musst.

Und die Welt erinnert sich: wer dich gerettet hat, welche Axt 200 Zombies erschlagen hat, wer dich
immer wieder ins Chaos stürzt.

Läuft komplett auf deinem PC. Keine Cloud, kein Konto bei uns, kein Stream-Key, kein Speicherzugriff aufs Spiel.

<p align="center">
  <img src="docs/images/demo.gif" alt="Animierte Demo: Zuschauer lösen in Project Zomboid Hilfe und Chaos aus, das Overlay zeigt Alerts, Spieler-HUD mit Wunden, Bits-Moment, kritische Lage und Rettung" width="100%">
  <br><sub>So sieht es im Stream aus: Lena schickt einen Verband, Tom drei Zombies von hinten, Mia cheert 3.000 Bits für einen Hubschrauber, die Lage wird kritisch, und Kai schickt den Feldchirurgen. Aufgenommen mit dem eingebauten Simulator und Beispieldaten; der Hintergrund ist nachgestellt, kein Spielmaterial.</sub>
</p>

## Inhalt

[Auf einen Blick](#auf-einen-blick) ·
[Download & Einrichtung](#download--einrichtung) ·
[Teststand](#teststand) ·
[Project Zomboid](#project-zomboid) ·
[Counter-Strike 2](#counter-strike-2) ·
[Overlay & OBS](#overlay--obs) ·
[Twitch, Kanalpunkte & Bits](#twitch-kanalpunkte--bits) ·
[Dashboard & Stream-Alltag](#dashboard--stream-alltag) ·
[Community](#community) ·
[Sicher im Stream](#sicher-im-stream) ·
[So funktioniert es](#so-funktioniert-es) ·
[Dokumentation](#dokumentation) ·
[Selbst bauen](#selbst-bauen) ·
[Versionen & Fahrplan](#versionen--fahrplan)

## Auf einen Blick

| | |
|---|---|
| **Zwei Spiele** | Project Zomboid (Build 42, Einzelspieler) über eine eigene kleine Mod, Counter-Strike 2 über simulierte Eingaben und Valves Game State Integration. |
| **Über 200 Effekte** | 184 Kanalpunkte-Effekte und 181 Bits-Stufen für Zomboid (dazu 2 Hardcore-Stufen auf Wunsch), 23 Effekte und 10 Bits-Momente für CS2. Jeder Zomboid-Effekt **♥ hilft** oder **☠ macht Chaos**. Alle im [Effektkatalog](docs/EFFEKTE.md). |
| **Kanalpunkte *und* Bits** | Für jeden Kanal, seit Twitch im Mai 2026 die [Monetarisierung für alle](https://blog.twitch.tv/en/2026/05/13/monetization-for-all/) geöffnet hat. Bits bringen immer genau das, was auf der Stufe steht, ohne Zufall. |
| **Effekte ohne Code** | Baukasten mit Kombis, Bedingungen, „wenn … dann … sonst“ und Zufallstöpfen, auf Wunsch mit KI-Hilfe aus geprüften Bausteinen. |
| **Overlay-Studio** | Effekt-Banner, Spieler-HUD, Lagebild, Chat, Info-Banner, Community-Ziel und mehr auf einer 16:9-Bühne anordnen, mit Beispieldaten und gespeicherten Layouts. |
| **Die Welt erinnert sich** | Zuschauer-Legenden, Gegenstände mit Geschichte, Rettungsruf in kritischen Momenten, Überlebens-Chronik, Spenderspuren. |
| **Vor dem Stream geprüft** | Stream-Check löst jeden Effekt einmal im Spiel aus und stellt danach alles wieder her; „Zuschauer simulieren“ testet ohne Twitch. |
| **Sicher ab Werk** | Feste Effektliste statt Chat-Befehlen, Fokusprüfung, Gnadenregel, Zombie-Obergrenze, Not-Aus per Hotkey, alles nur lokal. |

## Download & Einrichtung

Kein Git, keine Befehle: einfach oben auf den großen Download-Knopf klicken.

1. Die `Setup.exe` herunterladen und doppelklicken. Keine Administrator-Rechte, nichts
   nachzuinstallieren, Node.js und AutoHotkey sind dabei.
2. Die Einrichtung führt dich in etwa fünf Minuten durch alles: welche Spiele du streamst, Anmeldung bei
   Twitch (die eingebaute Twitch-App reicht, Standard- oder erweiterte Rechte), Spieldateien bzw. die
   Zomboid-Mod, Belohnungen. Jeder Schritt wird geprüft und erklärt.
3. In OBS eine **Browser-Quelle** anlegen: `http://127.0.0.1:7788/overlay`, 1920 × 1080. Oder im
   Dashboard unter OBS die Quellen per Klick anlegen lassen.

Lieber ohne Installer? `portable.zip` entpacken und die `.exe` starten. Updates und der Wechsel auf jede
andere Version gehen später per Klick im Dashboard (ChaosCore & PC → Aktualisierung).

<details>
<summary><b>Windows warnt „Der Computer wurde durch Windows geschützt“?</b></summary>

Das passiert bei Programmen ohne kostenpflichtiges Code-Signing-Zertifikat, die noch wenige Leute
heruntergeladen haben. Es heißt nicht, dass etwas mit der Datei nicht stimmt. Klicke auf
**Weitere Informationen** und dann auf **Trotzdem ausführen**.

Wer sichergehen will: Jedes Release enthält `SHA256SUMS.txt` mit den Prüfsummen aller Dateien. In der
Eingabeaufforderung zeigt `certutil -hashfile ChaosCore-…-Setup.exe SHA256` die Prüfsumme deiner Datei,
sie muss mit der Zeile in `SHA256SUMS.txt` übereinstimmen. Hat der Entwickler ein Release signiert, liegt
zusätzlich `SHA256SUMS.txt.sig` dabei. Updates aus dem Dashboard prüft ChaosCore selbst, Prüfsumme und
Signatur. Details in [SECURITY.md](SECURITY.md).
</details>

## Teststand

ChaosCore ist **Early Access**, aktuell **2.7 Beta** (Zomboid-Mod 1.7.0; auf `main` liegt schon Mod 1.7.1 mit
Fehlerkorrekturen und die [Verlässlichkeits-Arbeit für 3.0](#was-für-30-schon-in-main-liegt), die noch nicht im
Download ist). Jedes Release bleibt eine Vorabversion, bis alle Bedingungen für 3.0 erfüllt sind. Ehrlich
aufgeschlüsselt:

| Bereich | Wie geprüft | Im echten Spiel |
|---|---|---|
| CS2: alle Effekte und Chat-Befehle | Automatische Tests und live in CS2 und OBS unter Windows | ✅ bestanden (2.7) |
| Project Zomboid: alle Effekte, Stream-Check und Testfunktionen | Die echte Lua-Mod in automatischen Tests gegen nachgebaute Spielfunktionen, dazu im echten Spiel (Build 42) | ✅ laufen (2.7); offen: Teleport wirft eine Lua-Meldung, Feuerring-Korrektur aus Mod 1.7.1 noch zu bestätigen |
| Overlay-Studio, Spieler-HUD, Rückblick, Lagebild, Legenden, Rettungsruf | Gegen simuliertes Spiel und nachgebautes Twitch | ⏳ noch nicht Punkt für Punkt nach Testplan abgenommen |
| Verlässlichkeits-Arbeit für 3.0 (auf `main`, nicht veröffentlicht) | Über 200 automatische Tests mit Browser und Lua, dazu ein Zufallstest der Warteschlange, alles gegen Attrappen | ⏳ Ingame-Testplan, Abschnitt 13 |
| Installer, Update, Deinstallation | Build automatisch, Bedienung von Hand | ⏳ echter Durchlauf unter Windows steht aus |
| Echte Dienste (YouTube, TikTok, KI-Anbieter) | Gegen Attrappen | ⏳ offen |

Stand je Version, bekannte Fehler und der Weg zu 3.0 stehen in [TEST_STATUS](docs/dev/TEST_STATUS.md), die
Prüfschritte im [Ingame-Testplan](docs/dev/INGAME-TESTPLAN.md). Fehler gefunden?
[Fehlermeldungen](https://github.com/Oliverwebdev/ChaosCore/issues/new/choose) sind sehr willkommen.

## Project Zomboid

<p align="center">
  <img src="docs/images/zomboid.png" alt="ChaosCore-Dashboard im Zomboid-Design: Effekte wie Eigenschaften, Hilfe grün, Chaos rot" width="100%">
  <br><sub>Das Dashboard im Zomboid-Design: Effekte sehen aus wie Eigenschaften bei der Figurenerstellung (Beispieldaten).</sub>
</p>

Für **Build 42, Einzelspieler**. ChaosCore drückt hier keine Tasten: Eine kleine lokale Mod (kein Workshop)
führt nur geprüfte Bausteine aus und tauscht Dateien im Lua-Ordner des Spiels mit ChaosCore. Kein Netzwerk-Port,
jeder Befehl läuft höchstens einmal, und solange das Spiel pausiert ist, warten die Effekte.

### Effekte: helfen oder Chaos

- **Hilfe:** Geschenke mit Zuschauernamen (*„Lenas Axt“*), Wasser, Kaffee, Erste Hilfe, ein Feldchirurg,
  Versorgungsabwurf, Fluchtwagen, Schlüsselbund, Lagerfeuer, *Erstarrt!*, *Zweiter Atem*.
- **Chaos:** Heißhunger, Niesanfälle, Lärm, Zombies von hinten, Nebel, Gewitter, Hubschrauber, Feuer,
  Fake-Biss, Sprinter, *Zombie-Hydra*, *Schwarmgeist*, *Beweg dich oder blute* und die Wellen der **Letzten Chance**.
- **Verrückte Bibliothek (Mod 1.7.0):** *Ring of Fire* (überlebe den Feuerkreis, auf Wunsch schrumpfend oder
  mit Zombies durch die Flammen), **Mutproben** (töte X Zombies in der Zeit, keine Treffer, nicht rennen, mit
  Belohnung oder Strafe), Teleport, Notausgang und Zurückspulen, Gegenstandsregen, Tarnkappe, Unverwundbar,
  geliehene Waffe (Bratpfanne, Löffel, Pümpel), Zeitlupen- und Turbo-Zombies, Feuerwerk, Glasmeer und
  Glücksspiele wie *Pakt mit dem Teufel* oder *Chaos-Roulette*.
- **Effekt-Arten** (Heilen, Geschenke, Zombies, Körper, Welt, Show, Mutproben) als Filter in der Bibliothek.
  Viele Ideen sind an die MIT-lizenzierte Chaos Mod angelehnt.
- **Eine Vorgabe entscheidet**, wer was darf: ab Werk *Beides für alle*, oder Kanalpunkte helfen und Bits
  schaden, oder umgekehrt. Wer cheert, wählt einen Effekt genau, indem er Kurzcode oder Namen dazuschreibt (*Cheer3000 #helicopter*).
- **Passt zu Twitchs Grenzen:** Twitch erlaubt 50 Belohnungen pro Kanal. Ab Werk sind 20 **Kern**-Effekte für
  Kanalpunkte an, der **Platzplan** zeigt, was belegt und frei ist. Bits haben keine solche Grenze.

### Die Welt erinnert sich

- **Lagebild:** ruhig, angespannt oder kritisch, aus festen Regeln berechnet. Im kritischen Moment zeigt das
  Effekt-Banner nur noch Hilfe; auf Wunsch als Overlay-Fenster und Chat-Zeile.
- **Rettungsruf** (ab Werk aus): Wird es kritisch, läuft ein Countdown, in dem der Chat dich retten kann.
- **Zuschauer-Legenden:** Lebensretter, Nemesis, Stammgast, Schutzengel, Chaosstifter, Gönner, abrufbar mit `!legende`.
- **Gegenstände mit Geschichte:** Geschenkte Waffen zählen ihre Kills; Meilensteine und das Zerbrechen
  erscheinen im Overlay und im Chat.
- **Überlebens-Chronik** nach jedem Spieltag oder mit `!chronik`, **Spenderspuren** auf Versorgungsabwürfen
  (*„Lenas Vorräte“*) und ein **Nachruf**, wenn die Figur stirbt.

### Bauen, testen, spielen

- **Effekt-Baukasten ohne Code:** Bausteine, **Kombis** (Lärm, 10 s später Zombies), „wenn … dann … sonst“ ab
  Schritt 2, **Zufallstöpfe**, ein **Schutzengel**, der den nächsten Chaos-Effekt abwehrt, Stärke
  sanft/normal/heftig und Bedingungen (nur nachts, nur draußen, Mindest-Leben).
- **Szenen statt Einzeleffekte:** Warnung im Overlay, Chat-Zeile, Nachricht im Spiel, der Effekt und ein
  Nachspiel, alles mit festen Zeitgrenzen. Dazu ein Ton je Effekt.
- **Stream-Check:** Ein Knopf löst alle eingeschalteten Effekte nacheinander im Spiel aus und zeigt, ob jeder
  gewirkt hat. Die Figur kann dabei nicht sterben. Im echten Spielstand überspringt er Effekte, die sich nicht
  rückgängig machen lassen (jeder Effekt hat eine Risikoklasse), und stellt danach Waffenzustand, Batterien,
  Gegenstände, Wetter und Werte wieder her. Ergebnisse je Effekt bleiben gespeichert; fehlerhafte Effekte
  lassen sich pausieren.
- **Spieler-HUD:** zeigt, was das Spiel versteckt: genaue Werte, die Körperstelle jeder Wunde, Infektion,
  Waffenzustand. Ruhig oder im Zomboid-Look; Zuschauer rufen eine Charakterkarte (`!figur`) und eine
  Überlebensakte (`!akte`) auf.
- **Simulator:** ein erfundener, stimmiger Spielverlauf mit Szenen (ruhig, Kampf, gebissen, kritisch), um
  Overlay, HUD und Effekte ohne laufendes Spiel einzurichten.
- **Hardcore, nur mit deinem Ja:** echter, infizierter Biss oder Todesurteil, nur für Bits, mit Mindestpreis
  (ab Werk 5.000 Bits), Countdown im Overlay und Abbrechen-Knopf. Ab Werk aus.
- **Statistik:** Strecke zu Fuß und im Auto, Schüsse, Trefferquote, Kratzer, Bisse, Brüche, Erfahrung, Schlaf,
  Hilfe gegen Chaos, pro Figur, Stream und Season. Ehrlich gezählt („Tod nach einem Chaos-Effekt“ mit Abstand in
  Sekunden), alles einzeln zurücksetzbar.

Ausführlich: [`docs/ZOMBOID.md`](docs/ZOMBOID.md).

## Counter-Strike 2

<p align="center">
  <img src="docs/images/overlay.png" alt="ChaosCore-OBS-Overlay in CS2: Effekt-Banner, Warteschlange, letzte Effekte, Chaos-Level, Season-Rangliste, Bits-Moment und Session Stats" width="100%">
  <br><sub>Das OBS-Overlay in CS2: Effekt-Banner mit dem, was Zuschauer gerade einlösen können, Warteschlange, letzte Effekte, Chaos-Level, Season-Rangliste, Bits-Moment und Session Stats (Beispieldaten).</sub>
</p>

- **23 Effekte:** WASD invertiert, Maus invertiert, *Knife Time*, nur Pistole, Fadenkreuz riesig oder weg,
  Kauf-Sperre, Bewegungssperre, Flash auf dich selbst, Duck- und Sprung-Spam, *ChaosCore-Fluch* und mehr, dazu
  „Clip das!“ als Belohnung.
- **Bits-Momente ohne Zufall:** *Goldener Kill*, *Rundentaufe*, *Goldener Rahmen*, *Boss-Runde*,
  *Chaos-Parlament* und mehr; optional das Bits-Menü (`Cheer300 wasd` = 3 Minuten).
- **Spiel auslesen** über Valves offizielle Game State Integration: Tode *durch Chaos*, Folter-Rangliste,
  Session Stats. Kein Speicherzugriff.
- **Eingaben gehen nur ins Spiel:** Der Fokus wird vor jeder Eingabe geprüft; bei Alt-Tab stoppt der Effekt
  sofort. Spielmodi lassen sich sperren, mit Hinweis auf Valves Automatisierungsregel.
- **Erst-Test-Checkliste**, um jeden Effekt vor dem ersten Stream einmal zu sehen.

Du wählst einmal deine Spiele; jedes hat eigene Belohnungen und Bits-Stufen. Wechseln ist ein Klick:
ChaosCore erstattet Wartendes, löscht die Belohnungen des alten Spiels auf Twitch und legt die neuen an.

## Overlay & OBS

- **Overlay-Studio:** links die Bausteine, in der Mitte das echte Overlay mit Beispieldaten auf einer
  16:9-Bühne, die die Spielanzeigen markiert, rechts die Einstellungen. Fenster überlappen nie. Vorlagen,
  **Meine Layouts** (bis zu 12 gespeicherte Looks) und zwei Stile: ruhig oder Zomboid.
- **Effekt-Banner:** zeigt, was Zuschauer gerade einlösen können, mit Preis, Cooldown und derselben
  Beschreibung wie auf Twitch, als Karte oder Leiste. „Passt gerade“ hebt Effekte hervor, die jetzt helfen würden.
- **Weitere Fenster:** Alerts, Warteschlange, Verlauf, Chaos-Level bzw. *Hilfe gegen Chaos*, Community-Ziel,
  frei wählbare Statistik, Bits-Momente, Hardcore-Countdown, Spieler-HUD, Lagebild, Twitch-Chat und ein
  Info-Banner *„Wer spielt hier eigentlich?“*. Zuschauer dürfen das Overlay in vorbereiteten Grenzen umgestalten.
- **Ressourcenschonend:** Jedes Overlay misst sich selbst (Bilder pro Sekunde, Last); ein schweres Overlay
  bekommt einen Hinweis und einen Knopf für den Sparmodus.
- **OBS-Bereich:** Verbindung per WebSocket, Overlay-Quellen per Klick, Clips & Aufnahme und System-Aktionen
  (Szene wechseln, Quelle ein/aus, Stream nach Countdown beenden), nur freigeschaltet und auf Wunsch mit deinem OK.
  Das Dashboard läuft auch als OBS-Dock.
- **Highlights & Clips:** Starke Momente werden Stream-Marker, Twitch-Clips und lokale OBS-Clips, auch hochkant
  mit deinem Logo. Optional Upload zu YouTube Shorts und TikTok und KI für Titel und Hashtags.
- Ein Helfer (z. B. ein KI-Assistent auf deinem PC) kann das Layout über eine lokale Schnittstelle bauen:
  [`docs/OBS-LAYOUT.md`](docs/OBS-LAYOUT.md).

## Twitch, Kanalpunkte & Bits

- **Eingebaute Twitch-App:** Keine eigene Entwickler-App nötig. Standard-Rechte oder erweiterte Rechte (z. B.
  für die Zuschauerliste) wählst du bei der Anmeldung.
- **Preise für deinen Kanal:** eine Preisstufe getrennt für Kanalpunkte und Bits, von *Kanal im Aufbau* (aus
  einem 5.000-Bits-Effekt werden 500) bis *großer Kanal*. Jeden Effekt mit einem Klick zwischen Kanalpunkten
  und Bits verschieben.
- **Sauberer Twitch-Abgleich:** Ein Knopf löscht alle ChaosCore-Belohnungen (offene Einlösungen werden erstattet)
  und legt genau die gewählten neu an. Von Hand angelegte Belohnungen lassen sich übernehmen.
- **Bibliothek, Aufstellungen und Regeln:** alle Effekte auf einer Karte (Wirkung × Preis), gespeicherte
  Aufstellungen mit Rotation (z. B. 40 feste + 10 wechselnde), Cooldown und Limit pro Gruppe, Sammeländerungen
  mit Vorschau und Rückgängig.
- **Verlauf jeder Einlösung:** empfangen, in der Warteschlange, ans Spiel geschickt, bestätigt oder
  gescheitert, erstattet. So siehst du genau, warum etwas nicht passiert ist.
- **Auto-Pause** pausiert deine Belohnungen auf Twitch, solange das Spiel nicht bereit ist.
- **Raid, Follow, Abo, Hype Train** können selbst einen Effekt auslösen.

## Dashboard & Stream-Alltag

<p align="center">
  <img src="docs/images/dashboard.png" alt="Das ChaosCore-Dashboard: Live-Bereich mit laufendem Effekt, Warteschlange, Session-Zahlen und Not-Aus" width="100%">
  <br><sub>Das Dashboard, während Project Zomboid im Simulator läuft: laufender Effekt mit Restzeit, Warteschlange, Session-Zahlen und das Live-Feld mit Not-Aus.</sub>
</p>

- **Für jeden Bildschirm:** zehn Bereiche mit Unterreitern, vom schmalen OBS-Dock bis Ultrawide. Die Ansicht
  *Einfach* zeigt nur die Alltags-Reiter, **Strg+K** durchsucht alle Einstellungen. Vier Designs (Dunkel,
  Unknown, Hell, Zomboid), Deutsch oder Englisch.
- **Live-Cockpit:** Bereit-Check vor dem Stream, „Braucht dich“ mit genau den Dingen, die gerade eine Handlung
  brauchen, große Ansicht für den zweiten Monitor, Mini-Ansicht und eine schlanke Statusleiste.
- **Stream-Rezepte:** Wie soll der Abend werden? Ein Klick stellt Balance, Helfer, Ziel-Art, Warteschlange und
  Auto-Lebendig passend ein, mit Vorschau und einem Schritt zurück. Preise und Hardcore bleiben unberührt.
- **Rückblick nach dem Stream:** welche Effekte den Chat wirklich bewegt haben (Nachrichten in der Minute danach
  gegen den üblichen Chat, nur Zahlen, keine Texte), was erstattet wurde, was nie lief, mit begründeten
  Vorschlägen, die erst ein Klick übernimmt.
- **Ausprobieren vor dem Stream:** „Zuschauer simulieren“ löst Belohnungen und Bits wie echt aus, ohne Twitch
  oder Statistik zu berühren.
- **Updates, Sicherungen, Diagnose:** signierte Updates per Klick (auch auf jede andere Version), automatische
  Sicherungen, Systemcheck mit Ampel pro Dienst und „Beheben“-Knopf, Hotkeys.

## Community

- **Community-Ziel** in vier Arten (Chaos, Gemeinsam, Sprint, Tauziehen) mit Salve oder Ehrung, **Seasons**
  mit Rangliste, Daily Contract, Auto-Lebendig.
- **Helfer gegen Chaos** (ab Werk aus): Helfende Zuschauer sammeln Punkte; mit genug Punkten trifft der nächste
  Chaos-Effekt eine Stufe sanfter.
- **Zuschauer-Seite:** alle aktiven Effekte mit Preis und Beschreibung als eine Datei zum Hochladen, dazu ein
  fertiger Twitch-Panel-Text. `!effekte` nennt den Link.
- **Wer gerade im Chat ist:** Rolle, Abo, Follow und was die Person in ChaosCore ausgelöst hat, nur im Dashboard,
  nie im Overlay.
- **Chat-Befehle:** `!wie`, `!effekte`, `!effekt <Name>`, `!legende`, `!figur`, `!akte`, `!chronik`.
  Moderatoren bekommen `!cc`-Befehle in zwei Stufen (Pause, Weiter, Status …); den Not-Aus gibt es nie per Chat.
- **Teilbare Presets** mit Vorschau vor dem Import.

## Sicher im Stream

- **Feste Effektliste.** Zuschauer wählen aus dem, was *du* eingerichtet hast, nie Konsolenbefehle oder Code
  aus dem Chat.
- **CS2: Eingaben gehen nur ins Spiel.** Fokusprüfung vor jeder Eingabe; bei Alt-Tab stoppt der Effekt und
  lässt jede Taste los.
- **Zomboid: nur geprüfte Bausteine.** Jeder Wert wird in ChaosCore und noch einmal in der Mod begrenzt.
  Gnadenregel bei wenig Leben (greift auch, wenn Werte nicht lesbar sind), Zombie-Obergrenze; außerhalb von
  Hardcore tötet nichts und nichts infiziert wirklich. Nach dem Laden eines Spielstands läuft nichts doppelt,
  nach einem Absturz wird nichts erstattet, was das Spiel schon bestätigt hat.
- **Versionsschutz:** Die Mod meldet den Spiel-Build; ist er neuer als der zuletzt geprüfte, warnt das Dashboard. Bei der
  Mod-Installation wird der alte Ordner gesichert und bei gesperrten Dateien zurückgerollt.
- **Not-Aus** im Dashboard und als Hotkey `Strg+Alt+Ende`; stoppt in Zomboid auch Wellen, Feuerkreise und
  das Wetter.
- **Warteschlange, Cooldowns und Limits pro Zuschauer.** Was nicht laufen kann, wird automatisch erstattet, mit Grund.
- **Abgesicherter Preset-Import.** Fremde Presets dürfen keine gefährlichen Tasten nutzen und nicht an
  Fokusprüfung oder Not-Aus; eine fehlerhafte Datei wird als Ganzes abgelehnt.
- **Nur lokal.** Der Server hört auf `127.0.0.1`, Geheimnisse liegen mit Windows DPAPI geschützt im Datenordner,
  und der Fehlerbericht wird nie automatisch verschickt.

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

ChaosCore ist ein kleiner lokaler Node.js-Server ohne npm-Abhängigkeiten. Er hört auf Twitch EventSub und
liefert Dashboard und Overlay an deinen Browser und OBS. Für **CS2** schickt er Effekte über AutoHotkey ins
Spielfenster und liest den Spielzustand über Valves Game State Integration. Für **Project Zomboid** spricht er
über Dateien im Lua-Ordner des Spiels mit seiner Mod: Jeder Befehl wird quittiert, läuft höchstens einmal und
wartet, solange das Spiel pausiert ist. Ein Herzschlag der Mod liefert Leben, Wunden, Zombies in der Nähe und
mehr für HUD, Lagebild und Statistik. Mehr in [`docs/dev/ARCHITECTURE.md`](docs/dev/ARCHITECTURE.md).

## Dokumentation

| Dokument | Inhalt |
|---|---|
| [`docs/FAQ.de.md`](docs/FAQ.de.md) | Häufige Fragen: Kosten, Voraussetzungen, Twitch-Grenzen, Sicherheit, Datenschutz |
| [`docs/EFFEKTE.md`](docs/EFFEKTE.md) | Alle mitgelieferten Effekte mit Preis, Art und Vorgabe |
| [`docs/ANLEITUNG.md`](docs/ANLEITUNG.md) | Schnellstart |
| [`docs/HANDBUCH.md`](docs/HANDBUCH.md) | Alle Funktionen und Einstellungen |
| [`docs/ZOMBOID.md`](docs/ZOMBOID.md) | Project Zomboid: Mod, Effekte, Stream-Check, Hardcore |
| [`docs/OBS-LAYOUT.md`](docs/OBS-LAYOUT.md) | Overlay-Layout über die lokale Schnittstelle |
| [`docs/UPLOADS-EINRICHTEN.md`](docs/UPLOADS-EINRICHTEN.md) | Uploads zu YouTube Shorts und TikTok |
| [`CHANGELOG.md`](CHANGELOG.md) | Alle Änderungen je Version |
| [`docs/README.md`](docs/README.md) | Übersicht aller Dokumente, auch für Mitwirkende |
| [`SUPPORT.md`](SUPPORT.md) · [`SECURITY.md`](SECURITY.md) | Hilfe bekommen, Sicherheitslücken melden |

## Selbst bauen

Braucht Node.js ≥ 22.13 (nutzt das eingebaute `node:sqlite`; keine npm-Abhängigkeiten).

```bash
git clone https://github.com/Oliverwebdev/ChaosCore.git
cd ChaosCore
npm run setup     # geführte Einrichtung im Terminal
npm start         # Server starten
pip install lupa  # einmalig, für den Lua-Test der Mod
npm test          # Selbsttest gegen simuliertes Twitch, OBS und die Zomboid-Mod (~5 Min.)
UCC_TEST_GREP="Stream-Check" npm test   # nur passende Tests
python3 test/pz-mod-lua.py               # nur die echte Zomboid-Mod (Lua 5.1) gegen nachgebaute Spielfunktionen
npm i --no-save eslint@9 @eslint/js@9 globals@17 && npm run lint   # Code-Prüfung (ESLint wird nur dafür geholt)
```

Der Windows-Installer wird unter Linux/WSL mit `npm run build:win` gebaut
(braucht `gcc-mingw-w64-x86-64-win32`, `nsis`, `zip`, `unzip`, `python3-pil`).

## Versionen & Fahrplan

| Version | Schwerpunkt |
|---|---|
| 1.x | CS2-Effekte, Bits-Stufen, Overlay, Dashboard, Presets, Seasons, Effekt-Editor, Highlights, signierte Updates |
| 2.0 – 2.2 | Dashboard für jede Bildschirmgröße, Bits ohne Zufall, Uploads und KI-Assistent, mehrere Spiele und **Project Zomboid** |
| 2.3 Beta | Zuverlässigkeit (Erstattungen, Twitch-Ausfälle, Mod-Neustarts), Verlauf jeder Einlösung, Szenen, Helfer gegen Chaos, Chronik |
| 2.4 Beta | Spieler-HUD, Simulator, Effekt-Tests, Bibliothek mit Rotation, Live-Cockpit, Chat im Overlay, Moderatoren-Befehle |
| 2.5 Beta | Overlay-Studio, Banner mit Beschreibung, eingebaute Twitch-App, Ansicht Einfach, Rückblick, Stream-Rezepte, Zuschauer-Seite |
| 2.6 Beta | Spielstand-Sicherheit, Lagebild, Legenden, Rettungsruf, Gegenstände mit Geschichte, Baukasten 2.0, Meine Layouts, 40 neue Effekte |
| **2.7 Beta** | Verrückte Effekte-Bibliothek: Ring of Fire, Mutproben, Teleport, Gegenstandsregen, 49 neue Effekte |

### Was für 3.0 schon in `main` liegt

Noch nicht im Download von 2.7 und noch nicht im echten Spiel bestätigt:

- **Bits treffen genau das, was angezeigt wird.** Stufen mit gleichem Preis haben einen Kurzcode (`Cheer100 #code`).
  Ein unbekannter oder gesperrter Code löst nie etwas anderes aus, die Bits bleiben als offener Fall sichtbar.
- **Jede Einlösung hat ein nachvollziehbares Ergebnis.** Ausgang im Spiel und Bestätigung bei Twitch werden getrennt
  geführt. Nach einem Neustart läuft kein Spielbefehl doppelt, unklare Fälle stehen unter „Braucht dich“.
- **Rettungen klappen mit kostenloser Hilfe.** Ab Werk reicht eine kostenlose Hilfe, und eine fällige Rettung läuft
  vor Bits.
- **Ausprobieren hat keine Folgen.** „Zuschauer simulieren“ zeigt ab Werk nur eine Vorschau. Overlay, simulierte Welt
  und echtes Spiel wählst du ausdrücklich.
- **Auto-Lebendig und Rückblick verstehen Zomboid.** Kein CS2-Signal nötig, der Grund fürs Warten wird angezeigt, und
  fehlende Chatdaten führen nicht mehr zu Preisvorschlägen.

**Als Nächstes: 3.0, die erste Version ohne Beta.** Bis dahin gilt ein Funktionsstopp: keine neuen Effekte, kein
weiteres Spiel. 3.0 ist fertig, wenn die bekannten Fehler behoben und im Spiel bestätigt sind, ein Zufallstest der
Warteschlange zeigt, dass jede bezahlte Einlösung genau einmal endet (erledigt, erstattet oder Guthaben), und
Installieren, Updaten und Deinstallieren einmal echt unter Windows geprüft sind. 3.0 bringt außerdem
Moderatoren-Steuerung in Grenzen und Englisch als durchgehend geprüfte zweite Sprache. Später: weitere Spiele. Alle Änderungen im [`CHANGELOG.md`](CHANGELOG.md),
Downloads unter [Releases](https://github.com/Oliverwebdev/ChaosCore/releases).

## Warum es ChaosCore gibt

Ich streame als [Mr.Unknown_GER](https://twitch.tv/mr_unknown_ger). Kanalpunkte enden meistens als Sound oder
Chatzeile, kurz lustig, dann vergessen. Ich wollte, dass meine Zuschauer wirklich *ins Spiel greifen*: meine
Steuerung umdrehen, mir das Gewehr wegnehmen, meine Figur mit einem Erste-Hilfe-Kasten retten oder unter einer
Horde begraben. Und es sollte hinterher zählen. Das ist ChaosCore: zuerst für meinen eigenen Stream gebaut, so
gemacht, dass jeder Streamer es in ein paar Minuten einrichten kann.

## Mitmachen

Ideen, Fehlermeldungen und Pull Requests sind willkommen, siehe [CONTRIBUTING.md](CONTRIBUTING.md).
Sicherheitslücke gefunden? Bitte zuerst [SECURITY.md](SECURITY.md) lesen.

## Lizenz

ChaosCore ist freie Software unter der [GNU General Public License v3.0](LICENSE) oder später.
Mitgelieferte Software (Node.js, AutoHotkey) behält ihre eigenen Lizenzen, siehe
[THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md).

Gemacht von [WebDevOli](https://github.com/Oliverwebdev) · live auf Twitch als
[Mr.Unknown_GER](https://twitch.tv/mr_unknown_ger).

<sub>ChaosCore ist nicht mit Twitch, Valve oder The Indie Stone verbunden. Twitch ist eine Marke von Twitch
Interactive, Inc. Counter-Strike und CS2 sind Marken der Valve Corporation. Project Zomboid ist eine Marke
von The Indie Stone.</sub>
