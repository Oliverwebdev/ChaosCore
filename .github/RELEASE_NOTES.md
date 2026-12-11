**ChaosCore 2.6 beta — the world remembers: a situation view, viewer legends, a rescue call and 40 new Zomboid effects.**
*Deutsch weiter unten.*

> **Test release (beta):** everything new in 2.6 is tested against a stand-in for the game's Lua, a simulated game and mocked Twitch, not yet in the real game. Please report anything odd. Windows SmartScreen may warn because the installer isn't code-signed yet ("More info" → "Run anyway"). The Zomboid mod moves to **1.6.0**: ChaosCore marks the old mod under Settings → Games → Project Zomboid, one click installs the new one (with Zomboid closed). Existing installs keep their settings.

### New in 2.6
- **Safer on your real save:** the stream check on an existing save skips effects it cannot undo; every effect carries a risk class, shown in the library and the editor. The fake bite never cures a real infection, the mercy rule stays on when health or nearby zombies cannot be read, and a crash never refunds an effect the game already confirmed.
- **Situation view:** calm, tense or critical, decided by fixed rules and never "calm" with missing values. In a critical moment the effect banner shows only help; optional as an overlay window and a chat line.
- **Viewer legends:** lifesaver, nemesis, regular, guardian, troublemaker and patron, with `!legend` in chat.
- **Rescue call** (off by default): when it turns critical, viewers get a countdown to redeem help together; success queues a rescue effect.
- **Items with a story:** a dedicated item counts the zombies it kills; milestones and the moment it breaks show in the overlay and chat.
- **Sound per effect** with built-in tones and an overlay volume slider.
- **Overview and builder:** effect kinds as filter chips, a slot plan for the 50 Twitch rewards, a rotation that mixes kinds, and combo steps with "if … then … else".
- **40 new Zomboid effects** (ideas from the MIT-licensed Chaos Mod), from batteries, a katana and supply drops to wobbly legs, engine trouble and a night blackout. Off for channel points (50 Twitch slots), on for Bits.
- **My layouts:** save the overlay look under a name and switch between up to 12.
- **Adjustable thresholds** for legend titles, item milestones and situation levels.
- **Experimental, off by default:** AI phrases the situation line from facts only, with a fallback to the template.

### Also new since 2.0
#### 2.5
- **Overlay studio:** blocks on the left, the real overlay with sample data on a 16:9 stage, every setting of the selected block next to it. The effect banner now shows descriptions, the HUD comes in layers.
- **Built-in Twitch app:** setup no longer asks you to register your own Twitch app; sign in and go. Switching apps moves your existing rewards along.
- **Simple view and search:** "Simple" shows only what you need for a stream, Ctrl+K finds every setting.
- **Look back after the stream:** a review of what happened, with the best moments rated.
- **Stream recipes:** ready-made plans for a stream that never change your prices, effects or Hardcore.
- **Viewer page:** an HTML page that explains your effects to viewers; `!effekte` links to it.
- **Performance view, language switch, access token you can show and renew.**
- **Bits:** naming an effect in the cheer message picks exactly that effect.
- **Better defaults for new installs:** 20 core effects in both directions and all Bits tiers, banner and HUD on, chat answers to `!wie`/`!effekte` work out of the box, custom chat texts.
- **Fixes:** setup no longer skips consent and game choice, correct Twitch permission text, a clearer Valve note for CS2.

#### 2.4
- **Player HUD (Zomboid, mod 1.5.0):** health, moodles, wounds per body part, infection, hands, load and weather in the overlay — little permanent, more on demand; `!figur` and `!akte` for viewers. Two looks: calm and Zomboid.
- **Simulator:** an invented game run to set up overlay, HUD and effects without starting the game.
- **Effect tests:** the stream check remembers a result per effect, failed effects can be paused on Twitch with one click. Runs in a test world or in your existing save, which now gets weapon condition, batteries, dropped items, sleep and weather back.
- **Library and rules:** all effects on a map (kind × price), saved line-ups with rotation, swap suggestions; cooldowns and limits per group, bulk price changes with preview and undo.
- **Live cockpit:** ready-for-stream check, who is active in chat, a large view for a second monitor; a slimmer top bar.
- **Overlay:** info banner "Who is playing here?", chat in the overlay, effect showcase "fits now", viewers can restyle within limits (`!look`, `!farbe`).
- **Chat commands:** `!wie`, `!effekte`, `!effekt`, moderator commands `!cc` in two levels (never the emergency stop).
- **Auto-pause:** rewards pause on Twitch while the game isn't ready.
- **Community goals:** together, sprint and tug of war; rewards effect, salvo of 3 or shout-out.
- **Adopt foreign rewards** as ChaosCore effects, and an OBS tab that explains what the connection is for.

#### 2.3
- **Scenes:** any effect can become a short sequence: a warning with countdown in overlay, chat and the game, the effect, an optional aftermath and a cleanup that always runs. Skipping during the warning refunds the viewer.
- **Helpers vs. chaos** (off by default): helpers collect points as a team; with enough points the next chaos effect hits one level softer.
- **Survival chronicle (Zomboid):** after every in-game day, or with `!chronik`, your character sums up who helped and who caused chaos.
- **Donor traces (Zomboid):** supply drops carry the viewer's name.
- **Timeline per redemption:** see every step of a redemption, from received to confirmed by the game or refunded with the reason.
- **More reliable:** settings survive a crash while saving, a broken settings file is restored from the last good copy, versioned database updates, Zomboid mod 1.4.1 with fixes.

#### 2.1 and 2.2
- **Clips to YouTube Shorts and TikTok**, a "Clip that!" reward and an optional AI assistant (2.1).
- **Your games:** pick which games you stream; each has its own channel point rewards and Bits tiers. Switching is one click — ChaosCore removes the old game's rewards on Twitch and creates the new game's.
- **Project Zomboid (Build 42, single player):** a small local mod installed by ChaosCore (no Workshop). 95 channel point effects and 95 Bits tiers (plus 2 opt-in Hardcore), each one either **helps** (gifts with the viewer's name, first aid, supply drop, escape car …) or **causes chaos** (zombies from behind, fog, thunderstorm, helicopter, fire, fake bite, Last Chance waves …).
- **Help or chaos presets** with 20 core effects for channel points (Twitch allows 50 rewards) and a **Twitch slots** card.
- **Effect builder:** combos, random pools, guardian angel, strength and conditions — no code.
- **Stream check:** triggers every enabled effect in the game in turn and shows whether it really worked; your character can't die meanwhile and is restored afterwards.
- **Hardcore (opt-in):** real bite and death sentence, Bits only, minimum price, countdown and a cancel button.
- **Statistics:** help vs. chaos, helpers and troublemakers, distance, shots, hits, wounds, XP and an obituary per character.
- **Prices for your channel:** price levels for channel points and Bits separately (a 5,000-Bits effect becomes 500 for a growing channel); move effects between channel points and Bits with one click.
- **Clean Twitch sync:** removes every ChaosCore reward on Twitch and recreates exactly the selected ones.
- **Overlay:** effect banner with six designs, transitions and a schedule, history up to 30, stats of your choice, templates, sample data, no overlapping windows, OBS sources with one click and a local layout API.
- **Dashboard:** every area split into tabs, new **OBS** and **ChaosCore & PC** areas, a Zomboid design.
- **Also:** effect clips, automatic backups, pause/skip hotkeys, a system check with one status light per service.

All changes: [CHANGELOG.md](https://github.com/Oliverwebdev/ChaosCore/blob/main/CHANGELOG.md) · Zomboid guide (German): [docs/ZOMBOID.md](https://github.com/Oliverwebdev/ChaosCore/blob/main/docs/ZOMBOID.md)

---

**ChaosCore 2.6 Beta — Die Welt erinnert sich: Lagebild, Zuschauer-Legenden, Rettungsruf und 40 neue Zomboid-Effekte.**

> **Test-Release (Beta):** Alles Neue in 2.6 ist gegen einen Nachbau der Spiel-Lua, ein simuliertes Spiel und ein nachgebautes Twitch getestet, noch nicht im echten Spiel. Bitte alles Merkwürdige melden. Windows SmartScreen kann warnen, weil der Installer noch nicht signiert ist („Weitere Informationen“ → „Trotzdem ausführen“). Die Zomboid-Mod springt auf **1.6.0**: ChaosCore markiert die alte Mod unter Einstellungen → Spiele → Project Zomboid, ein Klick installiert die neue (bei geschlossenem Zomboid). Bestehende Installationen behalten ihre Einstellungen.

### Neu in 2.6
- **Sicherer im echten Spielstand:** Der Stream-Check in einem bestehenden Spielstand überspringt Effekte, die er nicht rückgängig machen kann; jeder Effekt hat eine Risikoklasse, sichtbar in Bibliothek und Editor. Der Fake-Biss heilt nie eine echte Infektion, die Gnadenregel bleibt an, wenn Gesundheit oder Zombies in der Nähe nicht lesbar sind, und nach einem Absturz wird kein Effekt erstattet, den das Spiel schon bestätigt hat.
- **Lagebild:** ruhig, angespannt oder kritisch nach festen Regeln, nie „ruhig“ bei fehlenden Werten. In kritischen Momenten zeigt das Effekt-Banner nur Hilfe; wahlweise als Overlay-Fenster und Chatzeile.
- **Zuschauer-Legenden:** Lebensretter, Nemesis, Stammgast, Schutzengel, Chaosstifter und Gönner, mit `!legende` im Chat.
- **Rettungsruf** (ab Werk aus): Wird es kritisch, haben Zuschauer einen Countdown, um gemeinsam Hilfe einzulösen; klappt es, folgt ein Rettungseffekt.
- **Gegenstände mit Geschichte:** Ein gewidmeter Gegenstand zählt die Zombies, die er erledigt; Meilensteine und sein Zerbrechen erscheinen in Overlay und Chat.
- **Sound je Effekt** mit eingebauten Tönen und einem Lautstärkeregler im Overlay.
- **Übersicht und Baukasten:** Effekt-Arten als Filter, ein Platzplan für die 50 Twitch-Belohnungen, eine Rotation, die Arten mischt, und Kombi-Schritte mit „wenn … dann … sonst“.
- **40 neue Zomboid-Effekte** (Ideen aus der MIT-lizenzierten Chaos Mod), von Batterien, Katana und Versorgungsabwürfen bis zu Wackelbeinen, Motorschaden und nächtlichem Stromausfall. Für Kanalpunkte ab Werk aus (50 Twitch-Plätze), für Bits an.
- **Meine Layouts:** den Overlay-Look unter einem Namen speichern und zwischen bis zu 12 wechseln.
- **Einstellbare Schwellen** für Legenden-Titel, Meilensteine und Lagestufen.
- **Experimentell, ab Werk aus:** KI formuliert die Lagezeile nur aus Fakten, mit Rückfall auf die Vorlage.

### Außerdem neu seit 2.0
#### 2.5
- **Overlay-Studio:** Bausteine links, das echte Overlay mit Beispieldaten auf einer 16:9-Bühne, alle Einstellungen des gewählten Bausteins daneben. Das Effekt-Banner zeigt jetzt Beschreibungen, das HUD kommt in Ebenen.
- **Eingebaute Twitch-App:** Die Einrichtung verlangt keine eigene Twitch-App mehr, anmelden und los. Beim Wechsel ziehen deine Belohnungen mit um.
- **Ansicht Einfach und Suche:** „Einfach“ zeigt nur, was du für den Stream brauchst, Strg+K findet jede Einstellung.
- **Rückblick nach dem Stream:** was passiert ist, mit bewerteten Momenten.
- **Stream-Rezepte:** fertige Abläufe für einen Stream, die nie Preise, Effekte oder Hardcore ändern.
- **Zuschauer-Seite:** eine HTML-Seite, die Zuschauern deine Effekte erklärt; `!effekte` verlinkt sie.
- **Leistungsanzeige, Sprachwahl, Zugangsschlüssel zum Anzeigen und Erneuern.**
- **Bits:** Wer in der Cheer-Nachricht einen Effekt nennt, bekommt genau diesen Effekt.
- **Bessere Werte für neue Installationen:** 20 Kern-Effekte in beide Richtungen und alle Bits-Stufen, Banner und HUD an, Chat-Antworten auf `!wie`/`!effekte` funktionieren ab Werk, eigene Chat-Texte.
- **Korrekturen:** Die Einrichtung überspringt Zustimmung und Spielauswahl nicht mehr, richtiger Text zu den Twitch-Rechten, klarerer Valve-Hinweis für CS2.

#### 2.4
- **Spieler-HUD (Zomboid, Mod 1.5.0):** Gesundheit, Moodles, Wunden je Körperstelle, Infektion, Hände, Beladung und Wetter im Overlay — wenig dauerhaft, mehr bei Bedarf; `!figur` und `!akte` für Zuschauer. Zwei Looks: ruhig und Zomboid.
- **Simulator:** ein erfundener Spielverlauf, um Overlay, HUD und Effekte ohne laufendes Spiel einzurichten.
- **Effekt-Tests:** Der Stream-Check merkt sich ein Ergebnis je Effekt, fehlerhafte Effekte lassen sich mit einem Klick auf Twitch pausieren. Läuft in einer Testwelt oder in deinem bestehenden Spielstand, der jetzt auch Waffenzustand, Batterien, fallengelassene Gegenstände, Schlaf und Wetter zurückbekommt.
- **Bibliothek und Regeln:** alle Effekte auf einer Landkarte (Wirkung × Preis), gespeicherte Aufstellungen mit Rotation, Tauschvorschläge; Cooldowns und Limits je Gruppe, Sammeländerungen am Preis mit Vorschau und Rückgängig.
- **Live-Cockpit:** Bereit-Check vor dem Stream, wer gerade im Chat aktiv ist, große Ansicht für einen zweiten Monitor; schlankere Statusleiste.
- **Overlay:** Info-Banner „Wer spielt hier eigentlich?“, Chat im Overlay, Effekt-Schaufenster „passt gerade“, Zuschauer dürfen in Grenzen umgestalten (`!look`, `!farbe`).
- **Chatbefehle:** `!wie`, `!effekte`, `!effekt`, Moderatoren-Befehle `!cc` in zwei Stufen (nie der Not-Aus).
- **Auto-Pause:** Belohnungen pausieren auf Twitch, solange das Spiel nicht bereit ist.
- **Community-Ziele:** Gemeinsam, Sprint und Tauziehen; Belohnung Effekt, Salve aus 3 oder Ehrung.
- **Fremde Belohnungen übernehmen** als ChaosCore-Effekt, und ein OBS-Reiter, der erklärt, wozu die Verbindung da ist.

#### 2.3
- **Szenen:** Jeder Effekt kann zur kurzen Abfolge werden: Warnung mit Countdown in Overlay, Chat und Spiel, der Effekt, ein optionales Nachspiel und ein Aufräumen, das immer läuft. Überspringst du während der Warnung, bekommt der Zuschauer seine Punkte zurück.
- **Helfer gegen Chaos** (ab Werk aus): Helfer sammeln gemeinsam Punkte; mit genug Punkten trifft der nächste Chaos-Effekt eine Stufe sanfter.
- **Überlebens-Chronik (Zomboid):** Nach jedem Spieltag oder mit `!chronik` fasst deine Figur zusammen, wer geholfen und wer Chaos gestiftet hat.
- **Spenderspuren (Zomboid):** Versorgungsabwürfe tragen den Namen des Zuschauers.
- **Verlauf jeder Einlösung:** jeder Schritt einer Einlösung, vom Empfang bis zur Bestätigung durch das Spiel oder zur Erstattung mit Grund.
- **Zuverlässiger:** Einstellungen überstehen einen Absturz beim Speichern, eine kaputte Einstellungsdatei wird aus der letzten guten Kopie geholt, versionierte Datenbank-Updates, Zomboid-Mod 1.4.1 mit Korrekturen.

#### 2.1 und 2.2
- **Clips zu YouTube Shorts und TikTok**, eine Belohnung „Clip das!“ und ein optionaler KI-Assistent (2.1).
- **Deine Spiele:** Du wählst, welche Spiele du streamst; jedes hat eigene Kanalpunkte-Belohnungen und Bits-Stufen. Wechseln ist ein Klick — ChaosCore löscht die Belohnungen des alten Spiels auf Twitch und legt die des neuen an.
- **Project Zomboid (Build 42, Einzelspieler):** eine kleine lokale Mod, die ChaosCore installiert (kein Workshop). 95 Kanalpunkte-Effekte und 95 Bits-Stufen (dazu 2 Hardcore auf Wunsch), jeder **hilft** (Geschenke mit Zuschauernamen, Erste Hilfe, Versorgungsabwurf, Fluchtwagen …) oder **macht Chaos** (Zombies von hinten, Nebel, Gewitter, Hubschrauber, Feuer, Fake-Biss, Letzte Chance …).
- **Vorgaben Hilfe/Chaos** mit 20 Kern-Effekten für Kanalpunkte (Twitch erlaubt 50 Belohnungen) und der Karte **Twitch-Plätze**.
- **Baukasten:** Kombis, Zufallstöpfe, Schutzengel, Stärke und Bedingungen — ohne Code.
- **Stream-Check:** löst alle eingeschalteten Effekte nacheinander im Spiel aus und zeigt, ob jeder wirklich wirkt; die Figur kann dabei nicht sterben und wird danach wiederhergestellt.
- **Hardcore (nur mit deinem Ja):** echter Biss und Todesurteil, nur Bits, Mindestpreis, Countdown und Abbrechen-Knopf.
- **Statistik:** Hilfe gegen Chaos, Helfer und Chaosstifter, Strecke, Schüsse, Treffer, Wunden, Erfahrung und ein Nachruf pro Figur.
- **Preise für deinen Kanal:** Preisstufen getrennt für Kanalpunkte und Bits (bei einem Kanal im Aufbau werden aus 5.000 Bits 500); Effekte per Klick zwischen Kanalpunkten und Bits verschieben.
- **Sauberer Twitch-Abgleich:** löscht alle ChaosCore-Belohnungen auf Twitch und legt genau die gewählten neu an.
- **Overlay:** Effekt-Banner mit sechs Designs, Übergängen und Zeitplan, Verlauf bis 30, frei wählbare Statistik, Vorlagen, Beispieldaten, keine Überlappungen, OBS-Quellen per Klick und eine lokale Layout-Schnittstelle.
- **Dashboard:** jeder Bereich in Unterreiter geteilt, neue Bereiche **OBS** und **ChaosCore & PC**, ein Zomboid-Design.
- **Außerdem:** Effekt-Clips, automatische Sicherungen, Hotkeys für Pause/Überspringen, ein Systemcheck mit Ampel pro Dienst.

Alle Änderungen: [CHANGELOG.md](https://github.com/Oliverwebdev/ChaosCore/blob/main/CHANGELOG.md) · Zomboid-Anleitung: [docs/ZOMBOID.md](https://github.com/Oliverwebdev/ChaosCore/blob/main/docs/ZOMBOID.md)
