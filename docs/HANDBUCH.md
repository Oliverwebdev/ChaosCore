# ChaosCore — Handbuch

Ausführliche Referenz zu allen Funktionen. Einstieg und Download: [README](../README.de.md). Schnellstart: [ANLEITUNG.md](ANLEITUNG.md).

## OBS
Browser-Quelle hinzufügen: `http://127.0.0.1:7788/overlay`, 1920×1080 (die genaue Adresse zeigt der Server beim Start).
**Eigene Overlays** als OBS-Browserquelle „Lokale Datei“ dürfen den Live-Datenstrom
`http://127.0.0.1:7788/events` mitlesen (Server-Sent Events, dieselben Daten wie das mitgelieferte
Overlay). Freigegeben ist nur der Absender, den OBS für lokale Dateien benutzt (`http://absolute`) —
normale Webseiten können nicht mitlesen.
Einzelne Panels pro Quelle ausblenden: `?history=0` (Verlauf), `?top=0` (Top Einlöser), `?chaos=0` (Chaos-Level).
Ressourcen sparen: in der OBS-Quelle „Quelle beenden, wenn nicht sichtbar“ aktivieren und die FPS auf 30 stellen.

## Dashboard
Öffnet sich beim Start als eigenes, schlankes App-Fenster (ohne Tabs und Erweiterungen, eigenes Profil in `data/app-profile`).
Fenster geschlossen? Einfach das Desktop-/Startmenü-Symbol nochmal anklicken (läuft das Programm schon, öffnet sich nur das Fenster neu).
Entwickler ohne Installer: `npm run dashboard`. Normaler Browser statt App-Fenster: in `data/config.json` bei `server` `"dashboardMode": "browser"` setzen.
Das Fenster fragt nur ab, solange es sichtbar ist (minimiert oder verdeckt = Pause).

**Aufbau (ab 2.2):** links die zehn Bereiche — Live, Effekte, Highlights, Statistik, Community,
Overlay, OBS, Bits (optional), Einstellungen und ChaosCore & PC. Jeder Bereich ist oben in
**Unterreiter** geteilt (z. B. Einstellungen: Spiele · Automatik · Sicherheit), damit nie eine endlose
Liste entsteht; ChaosCore merkt sich pro Fenster, welcher Reiter offen war. Reiter, die nur für ein
anderes Spiel gelten, erscheinen nicht.
- **Einfach oder Alles** (oben rechts): „Einfach“ zeigt je Bereich nur die Reiter für den Alltag
  (z. B. Einstellungen: Spiele · Sicherheit · Aussehen). Der Rest steckt hinter „+N weitere“; ein Klick
  darauf schaltet auf „Alles“. Neue Installationen starten mit „Einfach“, die Wahl wird gemerkt.
- **Suchen** (Knopf oben oder **Strg+K**): findet Karten, Felder und Schalter in allen Bereichen, auch
  in Reitern, die gerade verborgen sind. Enter öffnet den Treffer und hebt die Karte kurz hervor.
- **OBS:** Verbindung (WebSocket), Overlay als Browserquelle einbinden, Clips & Aufnahme (Zielordner,
  ffmpeg), Szenen & Programme (System-Aktionen).
- **ChaosCore & PC:** Aktualisierung (Version, alle Versionen), Programm & PC (Neustart/Beenden,
  Systemcheck, Hotkeys), Sicherungen & Presets, Erweitert (Zusatzmodule, eigene App-Daten).
  Liegt ein Update bereit, trägt der Bereich ein „Update“-Schild.

In der Mitte der gewählte Bereich, rechts das
**Live-Feld**: was gerade läuft, die Warteschlange, das Chaos-Level und der Not-Aus — in jedem
Bereich sichtbar. Das Fenster passt sich jeder Breite an: als OBS-Dock (schmal) stehen die Bereiche
als Leiste unten, auf breiten Bildschirmen (auch Ultrawide) verteilen sich die Karten auf mehrere
Spalten, ohne leere Ränder. Design (Dunkel, Unknown, Hell, Zomboid) und **Sprache** (Deutsch/English)
wählst du unter Einstellungen → Aussehen. Die Adresse für ein OBS-Dock (Docks → Benutzerdefinierte
Browser-Docks) steht unter ChaosCore & PC → **Zugang für andere Programme**: anzeigen, kopieren und bei
Bedarf einen neuen Schlüssel erzeugen (der alte gilt dann sofort nicht mehr).
- **Live:** großer Ring mit der Restzeit des laufenden Effekts, darunter **„Braucht dich“** — nur
  Dinge, die gerade eine Handlung von dir brauchen (Login abgelaufen, CS2 meldet sich nicht, offenes
  Bits-Guthaben …), jeweils mit dem passenden Knopf. Dazu die Zahlen der Session und die letzten Highlights.
- **Effekte:** alle Kanalpunkte-Effekte als Karten mit Suche und Filter. Jede Karte sagt in einem
  Satz, was der Effekt tut; Preis und Zugriff änderst du direkt auf der Karte.

**Mini-Ansicht** (Knopf „Mini-Ansicht" oben): dasselbe Fenster zeigt nur noch den laufenden Effekt
mit Restzeit, die Warteliste (einzelne Einträge per ✕ herausnehmen, der Zuschauer bekommt seine
Punkte zurück) und Pause, Leeren und Not-Aus. Zum Danebenlegen während des Spielens; „Volle Ansicht"
bringt alles zurück. Die Ansicht wird gemerkt.

## Overlay-Anzeige
- **Alert:** Name des Zuschauers und Aktion bei jeder Einlösung.
- **Zuletzt ausgelöst:** die letzten 5 Einlösungen mit Name, Aktion und Zeit (bleibt auch nach einem Neustart erhalten).
- **Top Einlöser:** wechselt automatisch zwischen **Heute** (aktueller Stream) und **Gesamt** (alle Streams).
  Ein neuer Stream beginnt nach 6 Stunden Pause.
- **Neuer Platz 1:** Überholt jemand den Spitzenreiter (heute oder gesamt), erscheint eine Meldung mit Name und Zähler.
  Die erste Einlösung überhaupt löst sie nicht aus.
- Einstellungen in `data/config.json` unter `overlay`: `history`, `top`, `historyCount`, `topCount`,
  `topMode` (`"both"`, `"today"` oder `"all"`) und `topRotateSec` (Wechselzeit, 4 bis 120 Sekunden).
- **Overlay → Studio:** links die Bausteine (an/aus), in der Mitte das echte Overlay mit Beispieldaten auf
  einer 16:9-Bühne (OBS bleibt unberührt, „Wie auf dem Handy“ zeigt es klein), daneben alle Einstellungen des
  gewählten Bausteins in zwei Reitern: „Einstellungen“ und „Größe & Aussehen“. Ein gelber Punkt heißt: liegt
  über einer Anzeige des Spiels, ragt über den Rand oder die Schrift ist bei 720p kaum lesbar.
  OBS-Quellen, Sparmodus und eigenes CSS stehen unter **Overlay → OBS & Technik**.
  - **Effekt-Banner:** zeigt pro Effekt, was er tut. Der Text ist die **Beschreibung der Twitch-Belohnung**
    (dieselbe, die Zuschauer auf Twitch sehen), ohne Beschreibung eine automatische. Effekte → Bibliothek
    warnt bei fehlender oder sehr langer Beschreibung. Zwei Darstellungen: **Karte** (ein Effekt mit
    Beschreibung, Preis, Einlöseweg und laufendem Cooldown) oder **Leiste** (Laufband). Bits-Effekte zeigen den
    Cheer-Betrag. „Moment“ (Zomboid): würde ein Effekt gerade helfen, sagt die Karte es ein paar Sekunden lang
    („Kate blutet. Verband vom Chat würde jetzt helfen“), ab Werk nur Hilfe-Effekte.
  - **Verlauf:** bis zu 30 Einträge, Zeit und Effektname ein/aus, kompakt (eine Zeile), ältere blasser,
    neuester hervorgehoben.
  - **Statistik (Zomboid):** bis zu 8 frei gewählte Werte aus diesem Stream, der Season oder der aktuellen
    Figur (z. B. km zu Fuß, Kills, Bisse, Schüsse, geschlafen), „Hat dich erwischt“ ein/aus.
  - **Spieler-HUD (Zomboid): Röntgenblick statt Kopie.** Das Spiel zeigt seine Moodles selbst; das HUD zeigt,
    was es verbirgt: genaue Werte (Hunger 46 %), Körperstelle jeder Wunde, Infektion, Zustand der Waffe.
    Oben stehen höchstens vier Lage-Chips, das Gefährlichste zuerst, mit Stufe (4 Kästchen) und Wert. Neue
    Wunde: große Figur mit Körperstelle. Im Simulator springen Knöpfe zu Lagen (Ruhe, Kampf, Gebissen,
    Kritisch, Verbunden), damit man das HUD in jeder Lage auf der Bühne sieht.
- **Vorlagen & Anordnen:** fertige Anordnungen (Standard, Banner unten mit Statistik-Spalte rechts, Schlicht),
  Statistik als Zeile oder Spalte, **Beispieldaten** (10 Minuten jedes Fenster mit Beispielinhalt, zum
  Anordnen in OBS) und Quellen direkt in OBS anlegen (eine Quelle oder je Fenster eine). Fenster überlappen
  nicht: wächst eines, rutscht das darunter mit. Einzelnes Fenster als eigene Quelle: `/overlay?only=history`.
  Alles auch per Schnittstelle, Anleitung: [`OBS-LAYOUT.md`](OBS-LAYOUT.md).

## Wichtige Befehle
| Befehl | Zweck |
|---|---|
| `npm run setup` | Geführte Einrichtung im Terminal (jederzeit wiederholbar) |
| `npm run build:win` | Baut Setup.exe und portables ZIP |
| `npm start` | Server starten |
| `npm run doctor` | Prüft Verbindung, Token, Belohnungen, CS2-Dateien |
| `npm test` | Selbsttest mit simuliertem Twitch |

## Anpassen
Preise, Cooldowns, Limits und Effekte stellst du im Dashboard ein. Die Dateien dahinter:
`data/actions.json` (Vorlage: `config/actions.default.json`) und `data/config.json`.
Nach Änderungen an Belohnungen im Dashboard oben auf „⚙ Einrichtung“ (Schritt 5) klicken, um
Twitch abzugleichen — oder, ohne Installer, `npm run rewards`.

## Effekte bauen und bearbeiten
Jeder Effekt hat einen **Bearbeiten**-Knopf. Im Editor änderst du Name, Beschreibung, Farbe,
Preis, Cooldown und den Ablauf — mitgelieferte Effekte genauso wie eigene.
- **Baukasten:** Bausteine (Sperren, Halten, Spammen, Tauschen, Maus, Fadenkreuz …) aneinanderhängen,
  beliebig oft wiederholen, „Bis Rundenende“ am letzten Baustein, „Zufällig einer“ statt „alle
  nacheinander“. Vorhandene Effekte (auch eigene) können selbst Bausteine sein.
- Der Satz unter dem Ablauf erklärt in Klartext, was passiert. **Testen** zeigt den Effekt sofort
  (trocken nur im Overlay, oder echt mit 5 Sekunden Countdown).
- **Kopieren** macht aus einem Effekt eine Vorlage für einen neuen. **Original wiederherstellen**
  setzt einen mitgelieferten Effekt zurück.
- **Export/Import** einzelner Effekte als Datei — zum Teilen mit anderen Streamern. Importiert wird
  streng geprüft; kritische Tasten (Windows, Enter, Escape, Alt) kommen nie über einen Import.
- Was bei deinem Tod passiert, stellst du pro Effekt ein: Effekt endet oder läuft weiter.

## Spiele (ab 2.2: CS2 und Project Zomboid)
- **Welche Spiele?** In der Einrichtung (Schritt 1) oder unter Einstellungen → Spiele → **Deine Spiele**.
  Jedes Spiel hat eigene Kanalpunkte-Belohnungen und eigene Bits-Stufen.
- **Wechseln mit einem Klick:** oben im Dashboard (ab zwei Spielen sichtbar). ChaosCore sichert vorher den
  Stand, erstattet wartende Effekte, **löscht** die ChaosCore-Belohnungen des alten Spiels auf
  Twitch und legt die des neuen **neu an**. Belohnungen anderer Programme bleiben unangetastet. Twitch erlaubt
  höchstens 50 Belohnungen pro Kanal (auch fremde zählen); das Dashboard warnt, wenn es eng wird.
- **Mit Twitch abgleichen** (Einstellungen → Kanalpunkte) räumt immer komplett auf: alle ChaosCore-Belohnungen
  auf Twitch werden gelöscht (offene Einlösungen erstattet), dann werden genau die eingeschalteten neu angelegt
  und nachgeprüft. Ist Twitch gerade nicht verbunden, holt ChaosCore das beim nächsten Verbinden nach.
- **Preise für deinen Kanal** (Effekte, unter der Liste): Preisstufe getrennt für Kanalpunkte und Bits –
  Kanal im Aufbau (Kanalpunkte × 0,2, Bits × 0,1), kleiner Kanal (× 0,5 / × 0,3), normal, großer Kanal (× 2).
  Rechnet alle mitgelieferten Effekte neu (Bits-Stufen bleiben eindeutig), eigene Effekte bleiben; danach
  wird Twitch neu abgeglichen.
- **Effekt verschieben:** auf jeder Karte „→ Bits“ bzw. bei Bits-Stufen „→ Kanalpunkte“; ChaosCore schlägt
  einen passenden Preis vor.
- **CS2:** Einstellungen → „Läuft alles, wie es soll?“ → **Profil-Selbsttest** prüft jede eingeschaltete
  Aktion gegen deine Tastenbelegung, bevor du live gehst.
- **Project Zomboid:** eigene Anleitung [`ZOMBOID.md`](ZOMBOID.md).

## Bits-Menü
Ab Werk aus — einschalten unter Bits → „Bits-Menü: Chaos nach Minuten“. Dann gilt z. B.
**100 Bits = 1 Minute Chaos**. Zuschauer schreiben ein Stichwort in ihre Cheer-Nachricht, z. B.
`Cheer300 maus` = 3 Minuten Maus invertiert. Ohne Stichwort löst der Cheer nichts aus oder einen
festen Menüpunkt, den du wählst — **nie etwas Zufälliges** (Twitch-Regeln für Bits).
- Pro Menüpunkt: Stichwort, Preis und **Abrechnung pro Minute oder pro Runde** (z. B. 300 Bits = eine
  ganze Runde Kauf-Sperre), dazu ein eigener Cooldown.
- **Eigene Effekte** aus deiner Liste kannst du ins Menü aufnehmen.
- Gekauft ist **Spielzeit**: Stirbst du oder endet die Runde, läuft der Rest in der nächsten Runde weiter.
- **Chaos-Mix** spielt mehrere Effekte in fester, angekündigter Reihenfolge, **Eskalation** steigert
  sich Minute für Minute.
- **Mutprobe:** Zuschauer stellen eine Aufgabe (z. B. 3 Kills in 2 Minuten, optional mit einer
  bestimmten Waffe). Das Overlay zeigt den Fortschritt; bestanden oder nicht, wird festgehalten.
  Es ist keine Wette — niemand gewinnt oder verliert etwas.
- **Gemeinschaftstopf:** Kleine Cheers mit dem Stichwort `topf` sammeln sich. Ist das Ziel voll,
  läuft der Topf-Effekt für alle, die mitgezahlt haben.
- **Obergrenze pro Stream** (optional), damit niemand den ganzen Abend kauft.
- **Bits haben Vorrang** in der Warteliste — aber nach höchstens 2 Bits-Effekten hintereinander
  kommt wieder ein Kanalpunkte-Effekt dran, und kein Kanalpunkte-Effekt wartet länger als
  3 Minuten (beides einstellbar unter Einstellungen → Warteschlange).
- **Bits-Guthaben:** Kann ein Bits-Effekt gerade nicht laufen (Spielmodus gesperrt, Stream offline,
  Zuschauer gesperrt), bleibt er als Guthaben stehen und läuft später automatisch weiter — oder du
  entscheidest im Dashboard (weiter / verwerfen). Bits gehen nie verloren.
- Im Overlay hat Bits ein eigenes Feld: Stufe des Abends, Topf, laufende Herausforderung.
- `!bits` im Chat erklärt das Menü (wenn die Chat-Funktion an ist).
- Solange das Bits-Menü aktiv ist, ist die Bits-Leiter (unten) aus.

## Bits-Leiter (ab 2.0)
Bits sind bei ChaosCore **optional** — Kanalpunkte bleiben das Herz. Die Leiter macht einen Moment
für wenig Geld golden, ohne Zufall und ohne Wetten: wer cheert, bekommt genau, was auf der Stufe
steht. Am sichersten ist der Kurzcode, den Zuschauer-Seite, Overlay und `!effekt` anzeigen (`Cheer100 #code`): Er trifft
genau diese Stufe oder gar keine. Ohne Code löst ein Cheer die höchste erreichte Stufe aus (Bereich Bits, Preise frei änderbar):
| Bits | Stufe | Was passiert |
|---|---|---|
| 100 | **Goldener Kill** | Dein nächster Kill wird dem Zuschauer gewidmet — groß und golden im Overlay, dazu im Chat. ChaosCore wartet dafür auf den echten Kill (CS2-Spielzustand), auch über einen Neustart hinweg. |
| 150 | **Rundentaufe** | Die laufende, noch ungetaufte Runde trägt den Namen des Zuschauers — sonst die nächste. Im Overlay als Banner und als kleines Abzeichen während der Runde. |
| 200 | **Goldener Rahmen** | Eine Minute lang ein goldener Rahmen um den Stream, mit dem Namen. |
| 300 | **Fluch der Runde: Nur Pistole** | Bis Rundenende nur die Pistole — genau dieser Fluch. |
| 500 | **Boss-Runde** | Riesiges Fadenkreuz und kein Zielfernrohr bis Rundenende, der Name in Gold. |
| 800 | **Chaos-Parlament** | Der Chat stimmt 30 Sekunden über drei Effekte ab (Zahl in den Chat schreiben, eine Stimme pro Person, die letzte zählt). Der Gewinner läuft; bei Gleichstand der erste Vorschlag. |

Goldener Kill, Rundentaufe und Rahmen drücken keine Tasten und laufen sofort neben der
Warteschlange. Die Stufen von vor 2.0 (Sprung-Spam, Feuerpause, Fadenkreuz, Fluch) bleiben als „alt“
in der Liste und lassen sich wieder einschalten; der alte Fluch wählt bei Bits nicht mehr zufällig.
Braucht beim Login das Recht `bits:read`. Bits sind nicht erstattbar — was nicht laufen kann, bleibt
als Guthaben.

## Spielmodi sperren
Einstellungen → „In welchen Spielmodi sollen keine Effekte laufen?“. In gesperrten Modi (Standard: Competitive, Premier, Wingman)
laufen keine Effekte, weil dort fremde Mitspieler mitverlieren würden. Kanalpunkte werden erstattet,
Bits als Guthaben gehalten.

**Offizielle Valve-Server:** Seit August 2024 wirft Valve Spieler von offiziellen Servern, wenn Software
Bewegung oder Schießen automatisiert ([Bericht bei PC Gamer](https://www.pcgamer.com/games/fps/valve-says-weve-decided-to-draw-a-clear-line-and-bans-snap-tap-keyboard-automation-from-counter-strike-2)).
ChaosCore-Effekte drücken Tasten über AutoHotkey. Ob Valve das bei ChaosCore erkennt, ist nicht
geprüft. Am sichersten: nur offline, auf eigenen oder auf Community-Servern spielen. Offizielle Server,
auch Casual und Deathmatch, auf eigenes Risiko. ChaosCore kann offizielle und Community-Server nicht
unterscheiden (CS2 meldet über den Spielzustand nur den Modus), darum sperrt die Karte „Spielmodi“ nur Modi
und zeigt denselben Hinweis.

## Zuschauer
Community → Zuschauer: suchen, **sperren** (lösen nichts mehr aus, Kanalpunkte zurück, Bits als
Guthaben zur Entscheidung) und auf Wunsch alle Daten eines Zuschauers löschen.

**Gerade im Chat** (nur im Dashboard, nie im Overlay): wer mit deinem Chat verbunden ist, mit Rolle (Mod,
VIP), Abo (Stufe, geschenkt von), Chatfarbe, Alter des Twitch-Kontos (Hinweis bei Konten unter 30 Tagen) und
was die Person bei ChaosCore schon ausgelöst hat. Beim Anklicken: seit wann sie folgt, Lieblingseffekt,
Sperren, Twitch-Karte. Filter: noch nie etwas ausgelöst, Mods & VIPs, Abonnenten, schreibt gerade, still dabei;
Bots sind ausgeblendet. Twitch zählt nur, wer mit dem Chat verbunden ist (nicht jeden Zuschauer), und
aktualisiert die Liste mit Verzögerung. ChaosCore fragt höchstens einmal pro Minute und nur, solange die
Karte offen ist; nichts davon wird gespeichert. Braucht das Twitch-Recht `moderator:read:chatters`: wer vor
dieser Version angemeldet war, meldet sich einmal neu an (Knopf in der Karte).

## Zuschauer-Seite (ab 2.5)
Community → Zuschauer-Seite. Eine Seite für deine Zuschauer mit allen aktiven Effekten, Preisen,
Beschreibungen (der Text aus der Twitch-Beschreibung, sonst eine automatische), Abklingzeiten,
Bits-Stufen und Stichworten des Bits-Menüs. Ausgeschaltete und Hardcore-Effekte fehlen.
- ChaosCore läuft nur auf deinem PC und ist von außen nicht erreichbar. Deshalb gibt es die Seite als
  **eine Datei** zum Herunterladen. Leg sie öffentlich ab, zum Beispiel bei GitHub Pages, und trag die
  Adresse ein (nur `https://`). Dann hängt `!effekte` den Link an und der Panel-Text nennt ihn.
- **Panel-Text:** fertiger Text für ein Twitch-Panel (Kanal → Über → Panels bearbeiten).
- **Momente:** Auf Wunsch zeigt die Seite die stärksten Momente des letzten Streams (Moment-Wertung).
  Namen von Zuschauern stehen nur dort, wenn du das ausdrücklich einschaltest.
- Nach größeren Änderungen an den Effekten die Datei neu herunterladen und hochladen.

## Raid, Follow, Abo, Hype Train
Einstellungen → „Was soll bei Raid, Follow, Abo oder Hype Train passieren?“. Jedes Ereignis kann einen Effekt auslösen (fester Effekt
oder zufällig), mit eigenem Cooldown und Mindestwert (z. B. Raid ab 5 Zuschauern, Hype Train ab
Level 2). Ein Follow zählt pro Zuschauer nur einmal. Standard: alles aus. Für Follows und Hype Train
braucht ChaosCore ein zusätzliches Recht — der Knopf „Rechte ergänzen“ führt durch eine kurze
Neu-Anmeldung.

## Highlights
Eigener Bereich in der Seitenleiste. ChaosCore erkennt starke Momente — Chaos-Tod, Kills trotz
Effekt, große Bits, Herausforderung, Kill-Serie, voller Topf, Community-Ziel, Raid — gibt ihnen
Punkte und fasst Momente, die kurz hintereinander passieren, zu einem Highlight zusammen.
- Oben die **Zeitleiste** des letzten Streams: jeder Punkt ein Moment, je größer, desto stärker.
  Ein Klick zeigt Titel, Zeit im VOD und die Werkzeuge (Titel kopieren, Clip, Datei, Hochkant).
- Die Regeln stehen als Sätze, jeder mit eigenem Schalter: ab 3 Punkten ein **Stream-Marker**, ab
  4 Punkten ein **Twitch-Clip** (beides nur, wenn der Stream läuft) — höchstens 5 Clips pro Stream
  (einstellbar, 0 = ohne Grenze). Höchstens ein schwächerer Marker alle 2 Minuten.
- **Punkte (ab 2.1):** 3 Kills in einer Runde = 3, 4 Kills = 4, Ace = 6; „schnelle Kills“ (die
  letzten drei innerhalb von 5 Sekunden) geben +1. Chaos-Tod durch einen Zuschauer = 3. Tode durch den
  Auto-Fluch zählen nur, wenn du den Schalter einschaltest (dann 2 Punkte). Unter den Reglern steht als
  Satz, welche Momente mit deinen Schwellen einen Marker, einen Twitch-Clip oder ein Video ergeben.
- **„Clip das!“ (Kanalpunkte, ab 2.1):** Zuschauer lösen für 2000 Kanalpunkte selbst einen Clip aus
  (2 Minuten Abklingzeit, zählt zur Clip-Obergrenze pro Stream). Es entstehen Twitch-Clip, Marker,
  Highlight und – wenn lokale Clips an sind – das Video. Ist kein Clip möglich (Stream offline,
  Obergrenze erreicht), gibt es die Punkte zurück. Preis und Abklingzeit änderst du wie bei jedem Effekt.
- **„Clip-Automatik bereit?“ (ab 2.1):** Im Live-Bereich unter *Braucht dich* steht jedes fehlende
  Glied der Kette mit dem passenden Knopf: Twitch-Rechte, OBS-Verbindung, Wiederholungspuffer, ffmpeg
  (wenn Hochkant an ist), verbundene Upload-Konten (bei automatischen Uploads). Läuft der Stream,
  sind die Hinweise hervorgehoben, und ChaosCore schreibt beim Live-Gehen genau eine Warnung ins Log.
  Bricht OBS mitten im Stream weg, steht das ebenfalls dort.
- Jedes Highlight bekommt einen **eigenen Titel** aus den Fakten des Moments und dem Verlauf des
  Abends („zum 3. Mal heute durch Lena“, „Runde 14“). Ton: frech, episch oder trocken. Unter
  „Eigene Titel“ legst du **eigene Titel-Bausteine** an; „Beispiel-Titel zeigen“ zeigt, wie es wirkt.
- **Einrichtungs-Check:** Rechte, ob Twitch deine Übertragungen speichert (ohne VODs keine Marker —
  der Knopf öffnet die richtige Twitch-Seite) und ob der Stream läuft.
- Twitch erlaubt keinen Clip-Titel über die Schnittstelle: **„Titel übernehmen“** kopiert den Titel
  und öffnet den Clip bei Twitch (24 Stunden möglich).
- Liste mit Zeit im VOD, Export als Text oder CSV für den Videoschnitt.
- **Stream-Infos:** Titel, Kategorie und Tags direkt aus ChaosCore setzen.

## OBS-Verbindung und lokale Clips
OBS → Verbindung. In OBS unter Werkzeuge → WebSocket-Servereinstellungen den Server
aktivieren und das Passwort in ChaosCore eintragen. Das Passwort bleibt auf diesem PC (unter Windows
verschlüsselt) und steht nie in Presets oder Exporten.
- **Lokale Clips:** Bei starken Momenten speichert OBS seinen Wiederholungspuffer. ChaosCore benennt
  die Datei nach dem Highlight-Titel und legt sie in einen Ordner pro Stream-Tag
  (`ChaosCore 2026-11-18\21-14-03 Lena schickt Maus-Drift ….mkv`). In der Highlight-Liste steht die
  Datei beim Eintrag.
- Wie viel **vor** dem Moment im Clip ist (Länge des Wiederholungspuffers) und wie lange **danach**
  noch aufgenommen wird, stellst du beides im Satz „Ab … Punkten speichert OBS das Video …“ ein —
  ChaosCore trägt die Puffer-Länge direkt in OBS ein.
- Ist der Puffer aus, zeigt ChaosCore das an — „Puffer starten“ schaltet ihn ein.
- **Effekt-Clips** (ab 2.2): ein Clip von kurz vor einem Effekt bis zu seinem Ende. Standard: bei Bits und
  Belohnungen ab 1000 Punkten; wahlweise bei jedem Effekt oder aus. Bei großen Effekten zusätzlich ein
  Twitch-Clip passender Länge (höchstens 60 s), wenn du live bist. Der OBS-Puffer muss so lang sein wie der
  längste Effekt plus ein paar Sekunden – sonst fehlt der Anfang (ChaosCore warnt im Protokoll).
- **Twitch-Clips** tragen ab 2.2 gleich den Highlight-Titel und sind 30 Sekunden lang.
- **Hochkant-Version für Shorts** (optional): 1080×1920 mit Titel oben und Logo unten. Du wählst,
  was groß zu sehen ist (Bildmitte, linke oder rechte Seite, oder das ganze Bild kleiner), und
  optional ein eigenes Logo (PNG/JPG; sonst dein Overlay-Bild). Braucht das kostenlose Video-Werkzeug **ffmpeg**: unter „Wo die Videos landen“ lädt
  **„ffmpeg installieren“** eine fest gewählte Version (gyan.dev-Build über GitHub, ca. 115 MB) in den
  ChaosCore-Datenordner, prüft vorher die SHA-256-Prüfsumme und entpackt nur `ffmpeg.exe` und die
  Lizenz. „Wieder entfernen“ löscht es. Ein schon vorhandenes ffmpeg wird ebenso gefunden (Pfad
  eintragen, falls nicht). Automatisch oder per Knopf „Hochkant“.
- Die Hochkant-Version ist höchstens **59 Sekunden** lang (Shorts-Grenze). Sind Puffer + „danach“
  länger, weist das Dashboard darauf hin und kürzt beim Rechnen. ffmpeg läuft mit niedriger Priorität;
  wahlweise wird die Hochkant-Version **erst nach Stream-Ende** gerechnet (schont die CPU).

## Uploads: YouTube Shorts und TikTok (ab 2.1, Zusatzmodul)
Ab 2.2 ein **Zusatzmodul**, standardmäßig aus: ChaosCore & PC → Erweitert → **Zusatzmodule** → „Clips zu YouTube
Shorts und TikTok hochladen“. Deine Clips werden immer lokal gespeichert; das Modul lädt sie zusätzlich hoch.
Eingeschaltet erscheint Highlights → **Uploads**. Hochgeladen wird immer die Hochkant-Version eines lokalen Clips.
- **Verbinden:** Ein Klick öffnet die Anmeldeseite von Google bzw. TikTok im Browser. Nach dem
  Bestätigen kommt der Browser auf eine kurzlebige Adresse auf deinem PC zurück und ChaosCore ist
  verbunden. Der Zugang liegt verschlüsselt im Datenordner (Windows: an dein Benutzerkonto gebunden)
  und steht nie in Presets, Exporten oder im Log. „Trennen“ widerruft den Zugang.
- **Wann:** Standard ist **nur auf Knopfdruck** — in der Highlight-Liste stehen dann „↑ YouTube“ und
  „↑ TikTok“. Wahlweise **automatisch nach Stream-Ende** (schont die Leitung) oder **sofort**, jeweils
  ab einer Punktzahl und mit einer Obergrenze pro Stream; pro Ziel ein- und ausschaltbar.
- **YouTube:** Titel = Highlight-Titel + Hashtags (Standard `#Shorts #CS2`), Beschreibung mit Link zu
  deinem Twitch-Kanal. Sichtbarkeit Standard **privat**. Solange die ChaosCore-App von Google nicht
  geprüft ist, setzt YouTube Uploads ohnehin auf privat.
- **TikTok:** Das Video landet als **Entwurf** in deiner TikTok-App (Benachrichtigungen); veröffentlichen
  musst du dort selbst. TikTok erlaubt höchstens **5 Entwürfe in 24 Stunden** — das Dashboard zeigt den Stand.
- **Upload-Liste:** wartet / lädt / fertig (mit Link) / Fehler, mit „Abbrechen“ und „Nochmal“. Netzfehler
  werden zweimal von selbst wiederholt.
- **Eigene App-Daten** (nur Entwickler, ChaosCore & PC → Erweitert): statt der eingebauten ChaosCore-App
  eine eigene Google- oder TikTok-App eintragen (siehe [`UPLOADS-EINRICHTEN.md`](UPLOADS-EINRICHTEN.md)).
  Normale Nutzer sehen das nie — sie klicken nur „Mit YouTube verbinden“ bzw. „Mit TikTok verbinden“.

## KI-Assistent (ab 2.1, freiwillig)
Highlights → **KI-Assistent**. Drei Klicks: **KI auswählen** → **Schlüssel einfügen** → **Verbinden**.
ChaosCore prüft den Schlüssel sofort, holt die Modelle des Anbieters und zeigt, was die KI sehen kann.

| KI | Kosten | sieht |
|---|---|---|
| Google Gemini (empfohlen) | kostenloses Kontingent | das Video (kleine Vorschau des Clips) |
| OpenAI (ChatGPT) | Guthaben beim Anbieter | vier Standbilder |
| Anthropic (Claude) | Guthaben beim Anbieter | vier Standbilder |
| Andere (OpenRouter, Groq, Mistral, LM Studio, Ollama …) | je nach Anbieter / lokal gratis | Standbilder, falls das Modell Bilder kann (wird geprüft), sonst Spieldaten |

Bei „Andere“ trägst du Adresse und Modellname ein (Vorschläge stehen in der Liste); lokale KIs
brauchen keinen Schlüssel. Unverschlüsseltes `http://` geht nur auf diesem PC oder im Heimnetz.

- **Clips analysieren:** Neue lokale Clips werden automatisch analysiert (höchstens 10 pro Stream,
  einstellbar) oder per **✨** in der Highlight-Liste. Ergebnis: Titel, Hashtags, Beschreibung und ein
  Satz, was passiert. Klappt das Video nicht, nimmt die KI Standbilder, dann die Spieldaten.
- **Vorschlag oder direkt eintragen:** Standard ist *Vorschlag* — unter dem Highlight stehen
  „Übernehmen“, „Titel + Hashtags kopieren“ und „Verwerfen“. Mit *direkt eintragen* wird der Titel sofort
  ersetzt; „Alten Titel zurück“ macht das rückgängig.
- **Uploads:** YouTube bekommt KI-Titel, Hashtags und Beschreibung (deine Hashtags und dein Text
  bleiben). Bei TikTok steht ein fertiger Text zum Kopieren in der Upload-Liste.
- **Stream-Infos:** „✨ KI-Vorschlag“ setzt Titel und Tags ein; gespeichert wird erst mit
  „Bei Twitch speichern“.
- **Ton** (frech, episch, trocken, witzig), **Sprache** (Deutsch/Englisch), **Modell** wählbar;
  „Beispiel ausprobieren“ zeigt sofort, wie es klingt. „Andere KI“ wechselt den Anbieter.
- **Datenschutz:** An die KI geht nur der Clip (bzw. Standbilder) und Spiel, Moment, ggf. der
  Zuschauername bei „Clip das!“ und dein Kanalname — kein Chat. Der Schlüssel liegt verschlüsselt auf
  dem PC, „Entfernen“ löscht ihn. Kosten rechnet dein Anbieter ab.
- Klappt die KI gar nicht (kein Internet, Kontingent leer), nimmt ChaosCore die eingebauten Vorlagen.
## System-Aktionen (Experte)
Einstellungen → „Darf ChaosCore OBS und Programme steuern?“. Erst freischalten. Ein Effekt kann dann zusätzlich:
eine OBS-Szene zeigen, eine Quelle ein-/ausblenden, den **Stream nach einem Countdown beenden** oder
ein **anderes Spiel starten** (aus deiner eigenen Programmliste, `.exe`, Verknüpfung oder
`steam://rungameid/…`; das Spielprofil wird mit umgestellt).
- Standard: ChaosCore **fragt dich vorher** im Dashboard (Ja/Nein). Ohne Ja passiert nichts.
- Stream-Ende hat immer einen Countdown im Overlay; „Abbrechen“ im Dashboard oder der Not-Aus stoppt ihn.
- Jede Verknüpfung hat einen eigenen Cooldown (Standard 10 Minuten).
- Nur echte Auslösungen durch Zuschauer zählen — keine Tests, keine ChaosCore-eigenen Effekte.
- System-Aktionen und Programmliste stehen nur in deiner lokalen Konfiguration — nie in Presets,
  Exporten oder Effekt-Dateien.

## Zugriffsregeln (Sub/VIP/Mod)
Jede Aktion (Kanalpunkte und Bits) lässt sich im Dashboard auf "Nur Abonnenten"/"Nur VIPs"/"Nur
Moderatoren" einschränken (Standard: jeder). Fehlt die Rolle, wird die Einlösung sofort mit einer
klaren Begründung erstattet statt stillschweigend ignoriert.

## Community-Ziel
Ein gemeinsames Fortschrittsziel für den ganzen Chat (Bereich Community): eigener
Name, Grundlage (Kanalpunkte, Bits oder beides) und bis zu 5 Schwellen, jede optional mit einer
fest hinterlegten Aktion statt einer zufälligen. Ohne eigene Konfiguration verhält es sich wie das
klassische "Chaos Overload" bei 100%.

**Ziel-Arten:** *Chaos sammeln* (wie bisher), *Gemeinsam* (Schwelle = Zahl verschiedener Zuschauer), *Sprint*
(Schwelle = Effekte im Zeitfenster, sonst verfällt der Fortschritt) und *Tauziehen* (Hilfe gegen Chaos, wer
zuerst die Schwelle erreicht, gewinnt). **Belohnung je Schwelle:** ein Effekt, eine *Salve* (bis zu 3 passende
Effekte, jeder geht einzeln durch die Gnadenregel) oder eine *Ehrung* der Beitragenden im Overlay.

## Bibliothek, Aufstellungen und Regeln
Effekte → **Bibliothek**: alle Effekte als Karte (Zeilen = Wirkung, Spalten = Preis); eine Zelle öffnet nur
ihre Effekte. **Aufstellungen** speichern die aktuelle Auswahl unter einem Namen, optional mit *wechselnden
Plätzen* aus einem markierten Vorrat (↻). Anwenden zeigt erst eine Vorschau, gleicht dann mit Twitch ab und
geht nur, wenn du nicht live bist. Der **Tauschvorschlag** nennt selten eingelöste Effekte und passende
ausgeschaltete. Effekte → **Regeln**: Cooldown und Limit pro Zuschauer je Gruppe (gilt für alle Effekte ohne
eigenen Cooldown), dazu die **Sammeländerung** für Preis oder Cooldown vieler Effekte — mit Vorschau und
Rückgängig (die letzten 5 Schritte).

**Fremde Belohnungen übernehmen** (Effekte → Vorbereitung → Twitch-Plätze): legt einen ChaosCore-Effekt mit
gleichem Namen und Preis an, ausgeschaltet. Das Original danach im Twitch-Dashboard löschen und den neuen
Effekt einschalten.

## Live-Cockpit und Statusleiste
Im Bereich Live: **Bereit für den Stream?** (Twitch, Spiel, Effekte, Tests, Overlay, Auto-Pause, Ressourcen;
ein Klick auf einen offenen Punkt führt zur richtigen Stelle), **Gerade im Chat aktiv** (nur im Dashboard, nie
im Overlay), die **Stream-Infos** und die **Cockpit-Ansicht** für einen zweiten Monitor. Die Statusleiste oben
zeigt nur Twitch, Live und Spiel; alles andere erscheint als roter Punkt, wenn etwas nicht stimmt. Die
Design-Knöpfe liegen unter Einstellungen → Aussehen. Jeder neue Bereich lässt sich unter Einstellungen →
**Bereiche** einzeln abschalten. Beim ersten Start nach dem Umbau entsteht eine Sicherung „vor dem Umbau der
Einstellungen“, die nie automatisch gelöscht wird.

## Stream-Rezepte (ab 2.5)
Live → „Wie soll der Stream heute werden?“. Ein Rezept stellt mit einem Klick ein, wie sich ein Abend
anfühlt: Balance, Gnadenregel und Helfer gegen Chaos (nur Project Zomboid), Art des Community-Ziels,
Länge der Warteschlange und Auto-Lebendig. Ein Klick zeigt zuerst, was sich ändert, erst „Anwenden“
stellt es um.
- Mitgeliefert: für Project Zomboid „Gemütlicher Überlebensabend“, „Helfer gegen Chaos“, „Chaos-Nacht“
  und „Kurzer Stream mit Endspurt“, für CS2 „Lockerer Abend“, „Konzentriert spielen“ und
  „Party mit dem Chat“. Die Gnadenregel bleibt in allen mitgelieferten Rezepten an.
- **Eigene Rezepte:** Stell alles von Hand ein und speichere den Stand unter einem Namen (höchstens 12).
- **Zurück zu vorher:** Ein Schritt zurück stellt den Stand vor dem letzten Rezept wieder her. Dazu legt
  ChaosCore vor einem Rezept eine Sicherung an (höchstens eine alle 6 Stunden).
- Nie geändert werden Preise, die Auswahl der Effekte (dafür gibt es Bibliothek und Regeln), Hardcore
  und die Sicherheitsregeln.

## Chat- und Moderatoren-Befehle
Eingebaut (umbenennbar, abschaltbar, Community → Ziel & Chat): `!wie` (so spielst du mit), `!effekte`
(Liste in Seiten), `!effekt <Name>` (Preis und Wirkung), `!figur` und `!akte` (Karten im Overlay).
Moderatoren: `!cc pause`, `!cc weiter`, `!cc banner`, `!cc reset`, `!cc moment`; in der Stufe *Erweitert*
zusätzlich `!cc erstatten`, `!cc sperren`, `!cc entsperren`. Den Not-Aus gibt es nie per Chat.

## Auto-Lebendig
Löst nach einer einstellbaren Ruhezeit ohne echte Einlösung automatisch eine zufällige Aktion aus
einer eigenen Whitelist aus (Einstellungen → „Was passiert, wenn lange niemand einlöst?“) — damit der Stream nie komplett still
steht, wenn gerade niemand einlöst. Standardmäßig ausgeschaltet.

## Warteschlange
`cfg.engine.maxQueue` (1-50) und eine optionale Wartezeit auf einen freien Platz
(`cfg.engine.queueWaitSec`) stellst du unter Einstellungen → „Wie viele Effekte dürfen gleichzeitig warten?“ ein — wichtig für
Kanäle mit vielen gleichzeitigen Einlösungen. Reine Overlay-Meldungen ohne Tastendruck laufen
unabhängig davon immer sofort parallel.

## Season / Chaos-Score
Ein laufender Punktestand pro Zuschauer über eine einstellbare Zeitspanne (`season.lengthDays`,
im Dashboard einstellbar), mit Spitzenreiter-Anzeige im Overlay. "Season beenden" hält den
Gewinner fest und setzt zurück.

## Session Stats
Zählt pro Stream Kills, Tode, K/D, Fails sowie Runden und Matches (CS2 über Game State Integration,
kein Speicherzugriff) und trennt Tode in „natürlich" und „durch Chaos": Stirbst du während eines
Zuschauer-Effekts oder bis zu 5 Sekunden danach, bekommt der Zuschauer den Tod gutgeschrieben
(Folter-Rangliste). Die Sitzung startet und endet mit dem Stream oder von Hand. Fails per Hotkey
(Strg+Alt+F), `!fail` (Mods) oder Dashboard. Im Dashboard unter „Session Stats": Werte wählen,
Tode umbuchen, Historie, CSV-Export. Im Overlay als eigenes Panel (drei Designs, eigene OBS-Quelle
mit `?only=stats`). Nach dem Update CS2 einmal neu starten (neue GSI-Datei).

## Rückblick nach dem Stream (ab 2.5)
Statistik → Rückblick beantwortet nach dem Stream: Was hat funktioniert, was sollte sich ändern?
- **Zahlen:** Dauer, gelaufene Effekte, beteiligte Zuschauer, Erstattungen, ausgegebene Kanalpunkte
  (bei Project Zomboid stattdessen Hilfe : Chaos).
- **Die stärksten Momente:** Zu jedem Effekt misst ChaosCore, wie viele Chat-Nachrichten in der Minute
  danach kamen, verglichen mit dem üblichen Chat davor (die 5 Minuten vorher, ohne die letzte halbe).
  „5×“ heißt: fünfmal so viel los wie sonst. „+12“ heißt: vorher war es still, danach kamen
  12 Nachrichten. Bots und `!Befehle` zählen nicht. Gespeichert werden nur Zahlen, keine Texte.
  Ohne Chat-Rechte gibt es keine Wertung statt einer falschen.
- **Vorschläge:** Effekte, die oft wegen Cooldown oder Limit erstattet wurden, sollten teurer werden.
  Effekte, die oft liefen, aber den Chat kalt ließen, ebenfalls. Effekte, die nie eingelöst wurden,
  sollten günstiger oder ausgetauscht werden. Kaputte Effekte solltest du testen.
  „Nie eingelöst“ wird erst ab 45 Minuten Stream oder mit früheren Streams zum Vergleich bewertet.
  Ein Vorschlag ändert nichts von selbst, erst der Knopf „Auf … setzen“.
- Oben wählst du den Stream, auch frühere.

## Overlay-Layout anpassen
Overlay → Studio: die **Bühne** zeigt das echte Overlay mit Beispieldaten. Gestrichelt sind die Anzeigen
des Spiels (CS2: Radar, Geld, Rundenzeit, Killfeed, Leben, Munition; Zomboid: Seitenleiste, Uhr, Moodles,
Schnellleiste, Bildmitte). Liegt ein Fenster darauf, ragt über den Rand oder ist die Schrift bei 720p kaum
lesbar, erscheint darunter ein Hinweis mit „Zeigen“.
- Fenster **anklicken** = Steckbrief rechts: was das Fenster zeigt, ob es im Stream sichtbar ist,
  Größe (50–200 %), Position in Pixeln und sein Aussehen.
- **Ziehen** verschiebt, mit der Tastatur geht es per Pfeiltasten (mit Umschalt in großen Schritten).
- Alles wirkt sofort im laufenden OBS-Overlay. Die Standard-Anordnung (ab 2.0) lässt die
  CS2-Anzeigen frei; „Positionen zurücksetzen“ kehrt dorthin zurück.

## Aussehen der Fenster
Jedes Overlay-Fenster bekommt auf Wunsch ein eigenes Design: Unknown, Dunkel, Hell oder Glas,
eigene Akzentfarbe, Deckkraft, abgeschrägte oder runde Ecken, Rahmen und Leuchten. „Auf alle
Fenster übertragen" setzt denselben Stil überall. Für Profis gibt es zusätzlich ein Feld für eigenes
CSS — das bleibt nur auf deinem PC und wird weder exportiert noch aus fremden Presets übernommen.

## Presets teilen / One-Click-Setups
"Preset teilen" exportiert dein komplettes Setup (Tastenbelegung, Aktionen, Overlay-Layout, sogar
eigene Sounds/Bilder) als eine einzelne Datei inklusive Name/Autor — "Preset importieren" wendet
sie bei jemand anderem an. Mitgelieferte, fertige Presets stehen unter Einstellungen → "Vorgefertigte
Presets" und lassen sich mit einem Klick übernehmen.

## Erst-Test in CS2
Einstellungen → „Hast du ChaosCore schon in echtem CS2 getestet?“. ChaosCore drückt Tasten für dich;
Valve erlaubt das nicht ausdrücklich. Darum führt eine Liste Schritt für Schritt vom sicheren
Offline-Spiel bis zum Stream-Abend auf deinem eigenen oder einem Community-Server:
1. CS2 meldet sich bei ChaosCore (hakt sich selbst ab).
2. Offline mit Bots: ein harmloser Effekt („Echt testen“, 5 Sekunden Vorlauf).
3. Offline: Effekt mit Rückstellung (Fadenkreuz riesig — kommt das normale zurück?).
4. Offline: Tasten-Sperre (Bewegungssperre — läufst du danach normal?).
5. Not-Aus mitten im Effekt.
6. Community-Server.
7. Ein echter Stream-Abend auf deinem Server (offizielle Valve-Server sind nicht Teil des Tests).

Zu jedem Schritt „Klappt“ oder „Problem“ (mit kurzer Notiz). Die Häkchen bleiben auf deinem PC;
„Ergebnis kopieren“ gibt dir eine Zusammenfassung für eine Fehlermeldung. In Competitive, Premier
und Wingman laufen ab Werk ohnehin keine Effekte.

## Sicherungen (ab 2.2)
ChaosCore & PC → Sicherungen & Presets → **Sicherungen**. ChaosCore sichert Einstellungen, Effekte, Belohnungs-Zuordnung und
Statistik automatisch: einmal am Tag beim Start und vor jedem Update, Import, Preset und Spielwechsel. Die letzten
10 bleiben, die neueste tägliche immer. **Zugangsdaten** (Twitch, OBS, KI, Uploads) sind nie in einer Sicherung.
„Wiederherstellen“ sichert vorher den jetzigen Stand und startet ChaosCore neu; zurückgespielt wird beim Start.

## Hotkeys (ab 2.2)
ChaosCore & PC → Programm & PC → **Hotkeys**: ins Feld klicken und die Tasten drücken. Standard:
Not-Aus **Strg+Alt+Ende**, Pausieren/Weiter **Strg+Alt+Pos1**, aktuellen Effekt beenden **Strg+Alt+Bild↓**,
Fail zählen **Strg+Alt+F**. Entf/Rücktaste schaltet einen Hotkey aus (Not-Aus bleibt immer an). Läuft nur mit AutoHotkey.

## Leistung (ab 2.5)
ChaosCore & PC → Programm & PC → „Was kostet ChaosCore deinen PC?“. Zeigt die CPU-Last von ChaosCore
(Anteil am ganzen PC, wie im Task-Manager), die Spitze seit dem Start (ohne die erste Minute, in der
ChaosCore lädt) und den Arbeitsspeicher. Der rote Punkt kommt erst bei 30 Sekunden Last am Stück.
Jedes Overlay in OBS misst sich einmal pro Minute selbst: Bilder pro Sekunde, wie lange es den Browser
in OBS blockiert hat (in Millisekunden pro Minute) und wie viele Elemente es hat. Läuft ein Overlay
schwer, erscheint ein roter Punkt in der Statusleiste und der Knopf „Sparmodus einschalten“
(keine Leucht- und Bewegungseffekte). Spiel und OBS selbst misst ChaosCore nicht. Die Gesamtlast zeigt
OBS unter Docks → Statistiken. Die Overlay-Meldung nimmt ChaosCore nur von Seiten des eigenen PCs an.

## Diagnose & Fehlerbericht
Einstellungen → „Läuft alles, wie es soll?“ zeigt ab 2.2 oben eine **Ampel pro Dienst** (Twitch, Spiel,
AutoHotkey, Overlay, OBS, KI, Uploads, Sicherungen, Speicherplatz, Fehler im Protokoll) mit „Beheben“-Knopf,
der zum passenden Bereich springt. Sie aktualisiert sich alle 5 Sekunden.

"Fehlerbericht erstellen" bündelt Systeminfo, die letzten Protokollzeilen, die aktive
Konfiguration (ohne Geheimnisse) und dein eigenes Freitextfeld in einer Datei zum Weitergeben —
wird NIE automatisch irgendwohin verschickt, das entscheidest du selbst.

## Die Effekte
| Belohnung | Was passiert |
|---|---|
| UNKNOWN entdeckt dich | Der Blick geht automatisch ca. 55° nach oben und wieder zurück |
| Feuerpause | Linke Maustaste 3 Sekunden gesperrt (im Programm **und** direkt in CS2) |
| Kein Zoom | Rechte Maustaste 15 Sekunden gesperrt (ebenso doppelt gesichert) |
| Utility-Steuer | Wählt die nächste Granate im Inventar, prüft per Spielstatus, dass sie in der Hand ist, und wirft sie. Ist keine Granate in der Hand, wird **nicht** geklickt und die Punkte werden erstattet |
| Eigene Flashbang | Wählt die Blendgranate (deine Taste, Standard 7), prüft und wirft sie |
| Bewegungssperre | WASD 5 Sekunden gesperrt (gehaltene Tasten werden sofort losgelassen) |
| WASD invertiert | 20 Sekunden vor/zurück und links/rechts vertauscht |
| Crosshair unsichtbar | 20 Sekunden ohne Crosshair, danach garantiert wieder sichtbar |
| Ducken-Spam | Ca. 3 Sekunden Ducken-Spam |
| Sprung-Spam | Presst die Sprungtaste ca. 3 Sekunden wiederholt |
| Scoreboard-Sicht | Hält die Scoreboard-Taste (Standard Tab) 4 Sekunden gedrückt — blockt die Sicht |
| Fadenkreuz riesig | 15 Sekunden ein riesiges Crosshair, danach kommt genau dein eigenes zurück. Funktioniert mit jedem Fadenkreuz-Stil: Kreis, Punkt und Quadrat werden dafür kurz zum Kreuz |
| Maus invertiert | 10 Sekunden vertikal invertierte Maus (hoch/runter vertauscht), danach garantiert zurückgestellt |
| Kauf-Sperre | Kaufmenü ca. 25 Sekunden gesperrt (deckt meist die nächste Kaufphase ab, kein exaktes Runden-Timing) |
| Shift-Polizei, Knife Time, Waffensteuer, Pistol Only, Routenwechsel, UNKNOWN-Fluch | siehe Dashboard |

## Einstellungen (data/config.json)
- `game.sensitivity`: deine CS2-Mausempfindlichkeit (Konsole: `sensitivity`). Bestimmt, wie weit der Blick-Effekt dreht. Der Assistent fragt danach.
- `keys.flash`: deine Taste für die Blendgranate (Standard `7`).
- `keys.forward/left/back/right`: Bewegungstasten (Standard WASD).
- `game.crosshairAlpha`: Deckkraft, auf die das Crosshair nach "Crosshair unsichtbar" zurückgestellt wird.
- **Dein Fadenkreuz** liest ChaosCore direkt aus CS2 (`Steam\userdata\<Konto>\730\local\cfg\cs2_user_convars_0_slot0.vcfg`, nur lesen): Stil, Linienlänge, Farbe und Deckkraft. Damit stellen alle Fadenkreuz-Effekte genau dein Fadenkreuz wieder her. Änderst du es in CS2, passt ChaosCore die Binds beim nächsten Start an (danach CS2 einmal neu starten).
- `game.crosshairBigSize`: Linienlänge für "Fadenkreuz riesig" (Konsole: `cl_crosshair_length`). `game.crosshairSize`, `game.crosshairColor` und `game.crosshairAlpha` gelten nur noch als Ersatz, wenn ChaosCore dein Fadenkreuz nicht lesen kann.
- `game.mPitch`: deine normale vertikale Mausempfindlichkeit (Konsole: `m_pitch`), auf die nach "Maus invertiert" zurückgestellt wird.
- `keys.jump/scoreboard/buy`: deine Tasten für Springen, Scoreboard und Kaufmenü (Standard Leertaste, Tab, `b`).
- Interne Binds liegen auf dem Nummernblock (Numpad 1-5, 7-9, `/ * - +`), weil die Source-Engine F13-F24 nicht kennt.
  Funktioniert auch ohne echten Nummernblock. Belege diese Tasten im Spiel nicht selbst.

## Updates
Das Dashboard fragt beim Öffnen (höchstens alle 10 Minuten) bei GitHub nach, ob es eine neuere
Version gibt. Wenn ja, erscheint oben „⬆ Update". Unter Einstellungen → „Ist ChaosCore aktuell?“ reicht dann ein
Klick auf **Jetzt aktualisieren**: ChaosCore lädt den Installer aus dem offiziellen Release, prüft
ihn gegen die veröffentlichten SHA-256-Prüfsummen, installiert ihn still und startet neu. Deine
Einstellungen, Statistiken und dein Twitch-Login bleiben erhalten.
- „Welche Versionen anbieten?": Automatisch (Beta-Versionen nur, solange du selbst eine Beta nutzt),
  nur fertige Versionen oder auch Betas.
- Releases sind signiert: Jedes Release enthält eine Signatur des Entwicklers (`SHA256SUMS.txt.sig`).
  Ist in `product.json` ein Release-Schlüssel eingetragen, installiert ChaosCore nur Updates mit
  passender Signatur. Ein frisch gebautes Release ist erst nach dem Signieren installierbar - bis
  dahin steht im Dashboard „wird gerade noch signiert". Details: `SECURITY.md`.
- Ohne Klick wird nie etwas installiert. Die portable Version und ein Start aus dem Quellcode zeigen
  nur den Download-Link.
- **Versionen** (ChaosCore & PC → Aktualisierung): listet alle Versionen auf GitHub mit Datum, Beta-Kennzeichen
  und Änderungen. „Neu laden“ fragt sofort nach. Jede Version lässt sich installieren, auch eine **ältere**
  (zurückwechseln) – nach einer Rückfrage; vorher legt ChaosCore eine Sicherung an. Eine ältere Version
  kennt neuere Einstellungen evtl. nicht; die Sicherung stellt den Stand von vorher wieder her.
- Wer gar keine Anfrage ins Netz möchte: `githubRepo` in `product.json` leeren.

## Fehlersuche
- **Twitch-Login hält nur ein paar Stunden?** Dann nutzt du eine eigene Twitch-App, die als „Vertraulich“ angelegt ist. ChaosCore erkennt das und zeigt einen Hinweis. Lösung: in der Einrichtung (Schritt 2) auf **„ChaosCore-App verwenden“** wechseln und einmal anmelden. Gehören deiner alten App schon Belohnungen, fragt ChaosCore nach, löscht sie mit dem alten Login und legt sie mit der neuen App wieder an (offene Einlösungen vorher abarbeiten). Ist der Login abgelaufen, startet ChaosCore trotzdem im Dashboard – dort reicht „Jetzt neu anmelden“.
- Nach einem Update einmal „⚙ Einrichtung" im Dashboard öffnen und bei Schritt 4/5 auf „Speichern und CS2-Dateien installieren" bzw. „Auf Twitch anlegen" klicken: erneuert die CS2-Dateien und gleicht die Belohnungen ab. (Ohne Installer: `npm run setup` bzw. `npm run cs2`.)
- Seit 2.2 heißt die CS2-Datei `chaoscore.cfg` (vorher `unknown_chat_control.cfg`). ChaosCore stellt die eigene Zeile in `autoexec.cfg` selbst um; von Hand: `exec chaoscore`.
- **Valve-Server:** siehe „Spielmodi sperren“. Auf offiziellen Servern kann Valve bei automatisierten Eingaben vom Server werfen.
- **FACEIT:** FACEIT verbietet externe Skripte/Makros, die einen Vorteil verschaffen. ChaosCore-Effekte behindern dich eher, aber ob ein Anti-Cheat auf AutoHotkey reagiert, kann niemand garantieren. Empfehlung: ChaosCore während FACEIT-Matches beenden.
- Maustaste im Spiel plötzlich tot? In der CS2-Konsole `ucc_restore` eingeben. Das stellt linke/rechte Maustaste und Crosshair zurück.
- Blick-Effekt dreht zu weit oder zu wenig: `game.sensitivity` prüfen.
- Läuft CS2 als Administrator, muss auch das Programm als Administrator laufen (Windows blockiert sonst die simulierten Tasten).
- Mit "Testlauf" im Dashboard kannst du jeden Effekt prüfen, ohne dass etwas bei Twitch eingelöst wird.
