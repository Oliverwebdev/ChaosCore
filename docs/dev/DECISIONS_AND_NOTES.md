# Entscheidungen und Notizen

Bereits getroffene Entscheidungen – nicht erneut diskutieren, ohne dass Oliver es anstößt.

## Produkt

- ChaosCore soll ein vermarktbares Produkt für andere Streamer werden; Name überall „ChaosCore“.
- Spiel-offen: Einrichtung und Dashboard richten sich nach den gewählten Spielen.
- Uploads zu YouTube/TikTok sind kein Kernziel; Clips zuverlässig erkennen und lokal speichern ist der Kern.
  Upload-Code bleibt als ausblendbares Zusatzmodul.
- Clips auf Twitch: Twitch-Clip mit Titel und Länge (Helix `POST /clips` mit `title`, `duration` 5–60 s).
  Datei-Upload zu Twitch gibt es nicht. „Clip aus VOD“ (`POST /videos/clips`) erst, wenn nicht mehr Beta.
- Bits wählen nie zufällig (seit 2.0).
- Kanalpunkte = „Zuschauer-Coins“; keine eigene Währung.
- Arbeitsweise: pro Stufe ein Branch, Oliver testet, dann Merge.

## Project Zomboid

- Build 42 Stable, Einzelspieler, Sandbox; Mod „Viewpoint“ (First Person) + Optik-Mods.
- Anbindung über eigene Lua-Mod + Dateiprotokoll mit Quittung; Mod nur lokal, in ChaosCore eingebaut.
- Balance-Start: „Ausgewogen“. Todes-Aktion als „Letzte Chance“ (spielbar), kein Sofort-Tod.
- KI baut neue Effekte nur aus geprüften Bausteinen, schreibt keinen Mod-Code.
- Test-Spielstand darf angelegt werden; echter Spielstand wird nie angefasst.
- Volle Planung: Doc „ChaosCore × Project Zomboid – Konzept & Planung“.

## Technik

- Sicherungen enthalten nie Zugangsdaten; Wiederherstellen erst beim nächsten Start (Windows sperrt die offene Datenbank).
  Aufbewahrung: letzte 10 + immer die neueste tägliche (sonst verdrängen viele Importe den ruhigen Stand – im Test aufgefallen).
- Hotkey-Standards Strg+Alt+Pos1 (Pause) und Strg+Alt+Bild↓ (Beenden): neben Strg+Alt+Ende (Not-Aus), kollidiert kaum mit OBS-Kürzeln.
  Gelten auch für bestehende Nutzer nach dem Update (im Dashboard änderbar oder abschaltbar).
- Standard-Effektnamen mit „UNKNOWN“ heißen jetzt „ChaosCore …“ – nur neue Installationen; gespeicherte Titel (= Twitch-Belohnungsnamen) bleiben.

- Keine Fremdbibliotheken (Node-eigene Module, SQLite eingebaut) – beibehalten.
- AutoHotkey für Tasten-Effekte bleibt für CS2; für neue Spiele Mod-/API-Wege bevorzugen.

## Ergänzt am 30.11. (Umsetzung)

- Die Ausführungsanweisung („die gesamte Liste“) wurde als Freigabe für die Zomboid-Umsetzung gelesen – nach der 2.2-Basis.
- Belohnungen pro Spiel: CS2 behält rewards.json / actions-bits.json; andere Spiele bekommen „-<spiel>“. Beim Wechsel
  werden Belohnungen ausgeschaltet, nicht gelöscht (Twitch-Limit 50 zählt auch ausgeschaltete – Warnung im Dashboard).
- Zomboid-Protokoll: Befehlsliste mit Sitzung + seq, Quittungen, Herzschlag; erster Blick nach dem Laden holt nichts nach.
- Zomboid-Werte relativ zum Wertebereich (CharacterStat min/max) – unabhängig von der Skala der Spielversion.
- Einrichtung: keine automatische Anlage eines Zomboid-Spielstands (Format nicht sicher von außen beschreibbar);
  stattdessen Anleitung für einen eigenen Test-Spielstand.
- FACEIT: geprüft – FACEIT verbietet Skripte/Makros mit Vorteil, nennt AutoHotkey nicht; Doku sagt genau das.
- %LOCALAPPDATA% für Zwischendateien: nicht umgesetzt (Risiko für bestehende Installationen > Nutzen).

## Ergänzt am 01.12. (Dashboard für Zomboid)

- Richtung je Effekt (Hilfe/Chaos); Vorgabe pro Spiel (Standard: Kanalpunkte helfen, Bits schaden), danach frei
  pro Effekt („Eigene Auswahl“). Jeder Effekt existiert für Punkte und Bits; ausgeschaltete legen keine Twitch-Belohnung an.
- Bits-Gleichstand (zwei Stufen, gleicher Betrag): Cheer-Nachricht entscheidet, sonst Bits-Richtung der Vorgabe. Kein Zufall.
- „Tod durch Chaos“ = Tod bis 90 s nach einem Chaos-Effekt. Simulationen zählen nie in die Statistik.
- Not-Aus schickt der Mod „stop“: laufende Wellen enden, erschienene Zombies bleiben (Annahme, Rückfrage an Oliver offen).
- Mod 1.1.0 (Herzschlag mit Zählern): nach dem Update im Dashboard „Neu installieren“.

## Ergänzt am 01.12. (Effekt-Katalog 2.0, Fahrplan)

- Hardcore (echter Biss, Todesurteil) als Zusatzstufe: aus ab Werk, nur Bits, Mindestpreis 5.000, Countdown 15 s,
  Abbruch 1× pro Stream. „Letzte Chance“ bleibt Standard. Die Mod führt Hardcore nur mit Freigabe (allow) aus.
- Vorgaben schalten für Kanalpunkte nur Kern-Effekte ein (10 Hilfe + 10 Chaos): Twitch-Grenze 50 inkl. CS2-Belohnungen.
- Zufalls-Pools nur für Kanalpunkte (Bits wählen nie zufällig; Bits-Regeln von Twitch sind dazu unklar).
- Sound-Namen der Spielversion sind nicht verifiziert: Mod probiert Alternativen und meldet, welcher lief.
- Quittung: warten, solange der Herzschlag kommt (max. 60 s); erstatten, wenn er 10 s fehlt.

## Ergänzt am 09.12. (Vision, Etappe B: Technik)

- **`channel.bits.use` statt/zusätzlich zu `channel.cheer`: vorerst nein.** `channel.bits.use` meldet Cheers
  *und* Bits für Power-ups (`type: cheer | power_up`), braucht ebenfalls `bits:read`. Ein Umstieg brächte nur
  Power-up-Bits dazu; eigene „Custom Power-ups“ sind laut Twitch (01.05.2026) im Alpha-Test für wenige
  Kanäle, ihre API/EventSub in offener Beta, und anlegen lassen sie sich per API nicht. Beide Abos gleichzeitig
  würden Cheers doppelt zählen. Wieder prüfen, wenn Custom Power-ups für alle Partner/Affiliates offen sind:
  dann `channel.bits.use` allein abonnieren, `type === 'cheer'` wie heute, `power_up` als eigene Effekt-Quelle.
- **Versionswächter** (`src/games/pz-compat.js`): Die Mod meldet `getCore():getGameVersion()`. Anderer
  Haupt-Build als 42 → Effekte abgelehnt; neuer als `testedUpTo` → Warnung. Die Sperrliste `disable` ist leer,
  bis ein Ingame-Test einen Baustein in einer bestimmten Version als kaputt zeigt.
- **Ereignis-Schicht** (`src/world-events.js`): eigene Tabelle ohne Migration (ältere Versionen öffnen die
  Datenbank weiter). Nur feste Arten und Felder, kein freier Chat-Text.
- **Spiel-Vertrag**: Mod-Spiele bringen `effects` und `compat` im Profil mit; `checkProfile()` prüft das.
- **Update-Kanäle** (stabil/Beta/automatisch) und das **Ressourcen-Budget** (`src/resources.js`, Karte
  „ChaosCore & PC“) gab es schon; nichts Neues nötig.
- **`run-test.js` teilen: bewusst nicht in diesem Schritt.** Die Tests teilen sich einen laufenden Server und
  bauen aufeinander auf; ein Umbau auf einzelne Dateien wäre groß und ohne neuen Schutz. Stattdessen
  `UCC_TEST_GREP` zum Nachstellen einzelner Fehler. Die bekannten Wackel-Tests auf CI (Auto-Lebendig,
  Bits-Vorrang, Szenen, Fokusverlust, Bits-Menü) hängen an festen Wartezeiten unter `UCC_TIME_SCALE=0.02`.

## Ergänzt am 09.12. (Vision, Etappen C bis E)

- **Wirkungsarten** werden automatisch aus dem Baustein abgeleitet; ein Feld `group` im Effekt überschreibt das.
  Keine eigene Kategorienverwaltung: sechs feste Arten reichen für Filter, Platzplan und gemischte Rotation.
- **Wenn-dann im Baukasten** nur ab Schritt 2 und nur mit festen Bedingungen (Leben mindestens/höchstens, Zombies
  mindestens/höchstens, Tag/Nacht, drinnen/draußen). Ist ein Wert nicht lesbar, gilt die Bedingung als nicht erfüllt (fail-closed). Kein
  freier Ausdruck, keine Schleifen.
- **Lagebild: Regeln entscheiden, KI formuliert.** Stufen kommen aus festen Punkten; die KI darf nur einen Satz
  aus den gemeldeten Gründen formulieren, mit Prüfung (keine Zahlen, die nicht in den Fakten stehen, Länge,
  keine Links) und 3 s Zeitlimit; ab Werk aus, höchstens 30 Sätze pro Stream, mindestens 60 s Abstand.
- **Rettungsaufruf** ohne Zufall und ohne Einsatz: zählt nur echte Hilfe-Einlösungen, ab Werk aus, Abstand
  20 Minuten. Keine Wetten (Olivers Festlegung).
- **Gegenstände mit Geschichte** zählen nur Kills, bei denen der Spieler als Angreifer lesbar ist und der
  gewidmete Gegenstand in der Haupthand liegt; unlesbar = nicht zählen. Meilensteine fest (10, 25, 50, 100,
  250, 500, 1000), damit Overlay und Chat nicht überlaufen. Mehrspieler-Sync der ModData ist nicht geprüft.
- **Meine Layouts** statt frei gestaltbarer Lagebild-Formen: Das Lagebild ist ein normales Overlay-Fenster und
  lässt sich wie alle anderen verschieben, skalieren und gestalten; mehrere Varianten speichert man als Layout.
- **Ein-Klick-Signieren** bleibt lokal (Schlüssel nie bei GitHub). Passwort merken nur freiwillig per DPAPI
  (Abwägung im Skript beschrieben), derselbe DPAPI-Weg wie für den Twitch-Login.
- **Mod 1.6.0:** Gegenstände mit Geschichte und die Sicherheits-Änderungen aus Etappe A brauchen die neue Mod.

## Ergänzt am 23.12. (Entwicklungsauftrag 3.0, Pakete 1 bis 6)

- **Eine Auswahlregel für Bits** (`bits-select.js`): Anzeige, Vorschau und Ausführung rufen dieselbe Funktion. Der
  Kurzcode kommt aus der ID, nicht aus dem Titel, und bleibt darum bei Umbenennung und Sprachwechsel gleich. Ein
  ausdrücklich genannter, gesperrter Effekt wird nie ersetzt; die Bits stehen als offener Fall.
- **Unklar ist ein eigener Ausgang.** Fehlt die Quittung, wird weder erstattet noch als erledigt gemeldet, bis eine späte
  Quittung oder der Streamer entscheidet. Lieber ein sichtbarer Fall als eine geratene Abrechnung.
- **Rettung ohne Chat-Abstimmung.** Die kostenlose Chat-Stimme aus der Analyse ist auf nach 3.0 gelegt (Olivers
  Entscheidung vom 21.12.). Erreichbar wird die Rettung über eine nötige Hilfe, eine eigene Abklingzeit für den
  Verband und die Prüfung, ob gerade eine Hilfe einlösbar ist. Eigene gespeicherte Werte bleiben.
- **Überstanden** heißt: 30 s aktive Spielzeit überlebt und 15 s stabil. Bei Datenlücke bleibt der Ausgang offen.
- **Proben:** Vorgabe ist „Nur Vorschau“. Ein altes `dry: true` an der API bedeutet weiter „nur Overlay“, ohne Angabe
  passiert jetzt nichts mehr im Spiel.
- **Auto-Lebendig** setzt keine Abklingzeit und räumt seinen Platz, sobald ein Mensch etwas einlöst. „Zufällig aus allen“
  meint die eingeschalteten Kanalpunkte-Effekte: Mit Bits-Stufen lag die Zomboid-Auswahl über der Grenze von 20 und
  ließ sich nicht speichern.
- **Rückblick:** Preise steigen nur bei eigener Abklingzeit/Limit oder gemessener schwacher Reaktion. Unter einer
  Nachricht pro Minute davor gilt der Chat als still, dann gibt es kein Urteil.
