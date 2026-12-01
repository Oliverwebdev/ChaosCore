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
