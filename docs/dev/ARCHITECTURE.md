# ChaosCore – Architektur

Stand: 2.7.0. Für Entwickler: wie die Teile zusammenhängen, welche Regeln nie
gebrochen werden dürfen und was ein neues Spiel liefern muss.

## 1. Überblick

```
Twitch (EventSub-WebSocket)      CS2 (GSI, nur lesend)      Project Zomboid (Mod, Datei-Brücke)
        │ Einlösung / Cheer /             │ Spielzustand                │ Herzschlag + Quittungen
        │ Raid, Follow, Abo, Hype Train   ▼                             ▼
        ▼                              gsi.js                  games/adapters/pz.js (PzLink)
   twitch.js ──────────────►  engine.js  ◄──────────────────────────────┘
                              │  prüfen → Warteschlange → ausführen → abschließen/erstatten
                              ├─► bridge.js (Tasten-Spiele: steps.js → AutoHotkey-Runner)
                              ├─► gameLink.run() (Mod-Spiele: ein Baustein je Befehl)
                              ├─► Overlay (WebSocket-Ereignisse "fx", web/overlay.html)
                              └─► db.js (Protokoll, Zeitleiste, Zuschauer, Season, Bits-Guthaben)
   server.js: startet alles, liefert Dashboard/Overlay aus, Routen in src/routes/
```

ChaosCore ist ein einzelner Node-Prozess (Node ≥ 22.13, keine npm-Abhängigkeiten). Alles läuft
lokal beim Streamer; nach außen spricht das Programm nur mit Twitch, OBS (lokal), optional
GitHub (Updates) und optional dem KI-/Upload-Anbieter des Streamers.

## 2. Module nach Schichten

| Schicht | Dateien | Aufgabe |
|---|---|---|
| Start und HTTP | `server.js`, `routes/*.js`, `web-pages.js` | Prozess, Dashboard-/Overlay-Server, API. Routen nach Thema in `src/routes/`, jede bekommt `{ body, res, json, cfg, rt, logger, p, deps }`. |
| Kern | `engine.js` + `engine-bits.js`, `engine-goals.js`, `engine-specials.js`, `engine-scenes.js`, `engine-factions.js`, `engine-ledger.js`, `engine-track.js`, `engine-idle.js`, `engine-shared.js`, dazu `bits-select.js` | Einlösungen und Cheers prüfen, Warteschlange, Ausführung, Abschluss, Erstattung, Not-Aus. Die Teildateien sind Methodengruppen derselben Klasse (in `Engine.prototype` eingemischt). `bits-select.js`: eine Auswahlregel für Anzeige, Vorschau und Ausführung. `engine-ledger.js`: Verbleib jeder Einlösung (Spiel und Twitch getrennt, Klärungsfälle, Wiederanlauf). `engine-track.js`: Vorgangsnummer je Probe. `engine-idle.js`: Auto-Lebendig mit Wartegrund. |
| Effekt-Sprache und Prüfung | `steps.js`, `keys.js`, `validate.js`, `effect-builder.js` | Mini-Sprache für Tasten-Effekte mit festen Grenzen (`LIMITS`), Tasten-Erlaubnisliste, die eine zentrale Prüfstelle für jede Aktion, Baukasten. |
| Ausführung | `bridge.js`, `games/adapters/pz.js` | Tasten-Spiele über AutoHotkey (oder Mock), Mod-Spiele über die Datei-Brücke. |
| Spiele | `games/index.js`, `games/pz-blocks.js`, `games/pz-effects.js`, `games/adapters/cs2-events.js`, `cs2.js`, `gsi.js` | Spiel-Profile, Zomboid-Bausteine und -Effekte, CS2-Ereignisse für die Statistik. |
| Twitch, OBS, Medien | `twitch.js`, `rewards.js`, `reward-job.js`, `obs.js`, `highlights.js`, `local-clips.js`, `uploads.js`, `ai*.js` | Login, Belohnungen, EventSub, Marker/Clips, lokale Clips, Uploads, KI-Assistent. |
| Einstellungen | `config.js` + `config-overlay.js`, `config-settings.js`, `config-actions.js`, `config-profile.js` | Pfade, Standardwerte, Laden/Speichern; Overlay, Streamer-Einstellungen, Aktionen/Bits-Stufen, Profil-Export/-Import. `config.js` exportiert alles weiter – Aufrufer importieren nur `config.js`. |
| Daten | `db.js`, `atomic-file.js`, `secret-store.js`, `backups.js` | SQLite mit Migrationen, absturzsicheres Schreiben, verschlüsselte Zugangsdaten, Sicherungen. |
| Diagnose | `health.js`, `checks.js`, `log.js` | Ampel pro Dienst, Systemprüfungen, Protokoll ohne Geheimnisse. |
| Lage und Erinnerung | `situation.js`, `rescue.js`, `rescue-flow.js`, `crisis.js`, `world-events.js`, `item-stories.js`, `ai-texts.js` | Lagebild aus festen Regeln (fail-closed), Rettungsaufruf, Ausgang je Krise (`crisis.js`), Ereignis-Schicht mit Legenden, Gegenstände mit Geschichte, experimentelle KI-Formulierung (nur Text, nie Entscheidungen). Server verdrahtet sie in `server.js` am Herzschlag. |
| Übersicht | `library.js` (`effectKind`, `pickRotation`, `slotPlan`) | Wirkungsarten, gemischte Rotation, Platzplan der 50 Twitch-Plätze. |

## 3. Lebenslauf einer Einlösung

1. **Eingang** – `twitch.js` meldet die Einlösung, `engine.onRedemption()` ordnet sie über
   `rewardMap` einer Aktion zu. Fremde Belohnungen werden ignoriert. `db.record()` legt eine Zeile
   an; eine doppelt zugestellte Twitch-ID wird verworfen (`redemption_id UNIQUE`).
2. **Prüfen** – Sperre, deaktiviert, Pause, Zugriffsrolle, Limit pro Zuschauer, Cooldown. Jede
   Ablehnung geht über `reject()`: Status `refunded` mit Grund, Kanalpunkte zurück (`CANCELED`),
   Meldung im Overlay.
3. **Warteschlange** – reine Overlay-Effekte nehmen die schnelle Spur, alles andere wartet in
   `engine.queue` (Länge und Wartezeit konfigurierbar). Bei CS2 wartet die Ausführung auf eine
   lebende Runde (GSI), sonst läuft der „blinde“ Modus.
4. **Ausführen** – Tasten-Spiele: `steps.js` übersetzt, `bridge.run()` startet einen kurzen
   AutoHotkey-Lauf. Mod-Spiele: `runGame()` schickt jeden Baustein über `gameLink.run()` und wartet
   auf die Quittung der Mod.
5. **Abschluss** – `finish()`: Status `done`, Twitch `FULFILLED`, Statistik, Ziel, Highlights.
   Spiel-Ausgang (`game_state`) und Twitch-Status (`twitch_state`) stehen getrennt. Antwortet Twitch nicht, wird nur
   die Meldung nachgeholt, nie die Spielaktion. Fehlt die Quittung des Spiels, entsteht ein Klärungsfall (`review`),
   den eine späte Quittung oder der Streamer entscheidet (`POST /api/redemption/review`).
   Schlägt etwas fehl: Status `failed`/`refunded`, Kanalpunkte zurück.

**Bits** lassen sich bei Twitch nicht erstatten. Darum geht ein bezahlter Bits-Effekt nie
verloren: Pause, Not-Aus, Tod oder Neustart schreiben die Restzeit als Guthaben gut
(`bits_credit`), das von Hand oder automatisch fortgesetzt wird.

**Szenen** (`engine-scenes.js`, Feld `scene` einer Aktion): Vorwarnung → Hauptteil → Nachwirkung → Aufräumen.
Teile sind andere, geprüfte Aktionen derselben Liste (`validate.js: sceneProblem/sceneRefProblem`); keine
Verschachtelung, keine Sondereffekte mit eigener Logik. Das Aufräumen läuft auch nach Abbruch, nur nicht nach dem Not-Aus.

**Helfer gegen Chaos** (`engine-factions.js`, `cfg.factions`): zählt pro Stream je Richtung einen Punkt pro
gelaufenem Effekt (Kanalpunkte = Bits) und senkt bei genug Helfer-Punkten die Stärke des nächsten Mod-Chaos-Effekts.

**Zeitleiste:** Jeder Schritt landet mit Zeitpunkt in `redemption_events` (Eingang mit Quelle,
jeder Statuswechsel mit Grund, Quittung oder Ablehnung der Mod, Erfolg der Twitch-Meldung). Im
Dashboard unter „Verlauf & Protokoll“ zeigt ein Klick auf eine Zeile die Schritte
(`POST /api/redemption/timeline`). Aufbewahrung 30 Tage.

## 4. Vertrag für ein Spiel

Ein Spiel besteht aus bis zu drei Teilen. Nur der erste ist Pflicht.

### 4.1 Profil (`src/games/index.js`) – Pflicht

```js
export const MY_PROFILE = {
  id: 'mygame',            // gespeichert in cfg.game.profile
  name: 'Mein Spiel',      // Anzeige
  kind: 'keys' | 'mod',    // Tasten-Effekte über die Bridge oder eigene Mod
  supportsGsi: false,      // hat das Spiel eine eigene Zustands-Schnittstelle?
  theme: 'default',        // Dashboard-/Overlay-Thema
  keyDefaults: {},         // Vorlage für cfg.keys (füllt nur fehlende Tasten)
  extraKeyCheck(keys) {},  // eigene Tastenregeln, wirft bei Fehler
  // nur kind 'mod':
  effects: { isOwn, problem, risk, describe }, // Effekt-Schnittstelle, der Kern kennt kein Spiel beim Namen
  compat(gameVersion) {},  // Versionswächter: { level: ok|untested|unsupported|unknown, blocked }
};
```

`checkProfile()` prüft den Vertrag (Test in `test/unit-risk.mjs`). `validate.js` fragt Mod-Effekte nur
über `isAnyModEffect`/`anyModEffectProblem` ab, nicht über Zomboid-Code.

Dazu die mitgelieferten Aktionen `config/actions.<id>.default.json` (und Bits-Stufen). Die
Engine braucht für ein Tasten-Spiel keine neue Logik.

### 4.2 Ausführung für Mod-Spiele (`kind: 'mod'`)

Ein „Game Link“ wie `PzLink` muss Folgendes bieten (die Engine ruft nichts anderes auf):

| Methode / Ereignis | Vertrag |
|---|---|
| `start()`, `close()` | Verbindung aufbauen / sauber beenden; offene Befehle mit `{ ok: false, err: 'closed' }` auflösen. |
| `status()` | Sofort, ohne I/O: `{ connected, mod, inGame, alive, paused, blocks, active, … }`. `connected` heißt: Herzschlag frisch. |
| `run(cmd, args, user, { timeoutMs, meta })` | Promise `{ ok, err?, msg?, info? }`. **Höchstens einmal** ausführen (Sitzung + laufende Nummer), nichts Veraltetes nachholen, ohne Quittung gilt der Effekt als **nicht** ausgeführt. `meta.redemptionId` dient der Klärung nach einem Absturz. |
| `writeItems(items)` | optional: Daten, die die Mod vorab braucht (bei Zomboid der Gegenstands-Katalog). |
| Ereignis `beat` | Herzschlag mit Spielzustand (für Statistik und Bedingungen `when`). |
| Ereignis `late` | Quittung, die nach dem Aufgeben noch kam (wird protokolliert, nicht doppelt abgerechnet). |

Die Bausteine selbst (Name, Argumente, Grenzen, Ausgleich, Hardcore) gehören in eine eigene
Datei wie `games/pz-blocks.js`; jede Zahl aus einem Effekt wird dort begrenzt, bevor sie das
Spiel erreicht. Der Chat liefert nie Code oder Befehle, nur Auswahl aus geprüften Bausteinen.

### 4.3 Ereignisse für die Statistik – optional

Wie `games/adapters/cs2-events.js`: `feed(rohdaten, ts)` gibt spielneutrale Ereignisse zurück
(`match_start`, `round_end`, `kill`, `death`, …), `exportState()`/`importState()` erlauben die
Wiederherstellung nach einem Absturz. Alles Spielspezifische bleibt in dieser Datei.

### 4.4 Checkliste neues Spiel

1. Profil in `games/index.js`, Aktionen-Datei, Texte in `locale/de.json` und `locale/en.json`.
2. Bei `kind: 'mod'`: Game Link nach 4.2, Mod mit Sitzung/Nummer/Quittung, Baustein-Katalog mit Grenzen.
3. Tests: Profil-Wechsel, Ausführung gegen einen nachgebauten Spielzustand (wie `test/mock-pz.js`
   und `test/pz-mod-lua.py`), Erstattung bei fehlender Quittung.
4. Ingame-Prüfung auf echtem Windows in `docs/dev/INGAME-TESTPLAN.md` eintragen.

## 5. Sicherheitsregeln (nie aufweichen)

- **Keine Codeausführung aus dem Chat.** Zuschauer wählen nur vorhandene, geprüfte Aktionen.
- **Eine Prüfstelle:** jede Aktion – mitgeliefert, Baukasten, Import, KI-Vorschlag – läuft durch
  `validate.js` und `steps.js: compile()`. Grenzen in `LIMITS` sind eingefroren und nicht konfigurierbar.
- **Tasten-Erlaubnisliste** (`keys.js`): normal / kritisch (nur nach Freigabe, nie aus Importen) /
  gesperrt (u. a. Windows-Tasten). Roh-Codes sind ausgeschlossen.
- **Streamer behält die Kontrolle:** Not-Aus leert alles und stellt Tasten wieder her, Pause,
  Überspringen, Hardcore-Countdown mit Abbruch, System-Aktionen nur freigeschaltet und mit Bestätigung.
- **Bezahltes geht nicht verloren:** Kanalpunkte werden bei jedem Fehler erstattet, Bits als Guthaben gehalten.
- **Mod-Befehle:** höchstens einmal, nichts älter als 60 s, ohne Quittung kein Erfolg.

## 6. Daten

- Alles unter `data/` (bzw. `UCC_DATA_DIR`). Einstellungsdateien werden atomar geschrieben
  (Zwischendatei, `fsync`, Umbenennen) mit `.bak`; eine kaputte Datei wird beim Start aus der
  Sicherung geholt und als `.broken-<Zeit>` aufbewahrt.
- Eigene Overlay-Layouts (`cfg.overlay.saved`, höchstens 12) sind Schnappschüsse ohne eigenes CSS und ohne
  Dateien; beim Laden wird jedes Feld neu geprüft (`config-overlay.js`).
- Gegenstände mit Geschichte: Spender, Name und Kill-Zähler stehen in der ModData des Gegenstands im Spielstand
  (`ccGiver`, `ccName`, `ccKills`, `ccFallen`); die Mod meldet Meilensteine im Herzschlag (`stories`).
- Zugangsdaten (Twitch, OBS, KI, Uploads) unter Windows per DPAPI verschlüsselt; Klartext wird in
  der Diagnose gemeldet.
- Ereignis-Schicht (`src/world-events.js`, Tabelle `world_events`): feste Ereignisarten (effect, gift,
  rescue, crisis, death, day, save, item) mit festen Feldern, 365 Tage / höchstens 50 000 Einträge, nie aus Simulationen.
  Grundlage für Zuschauer-Legenden und Gegenstände mit Geschichte. Eigenständige neue Tabellen wie diese
  entstehen mit `CREATE TABLE IF NOT EXISTS` im Modul, damit ältere Versionen die Datenbank weiter öffnen.
- SQLite (`node:sqlite`): Änderungen an bestehenden Tabellen nur als neue Migration in `db.js: MIGRATIONS`
  (`PRAGMA user_version`), jede in einer Transaktion. Eine Datenbank einer neueren Version wird abgelehnt.
- **Migration 5 (nach 2.7.0):** nur neue Spalten (`game_state`, `game_note`, `twitch_want`, `twitch_state`,
  `twitch_tries`, `review`, `bits_credit.red_id`) und die Tabelle `seen_messages`. Preise, Belegungen, Layouts, Guthaben
  und Chronik bleiben unverändert. **Rückweg:** Vor jeder Umstellung legt ChaosCore einmal `ucc.db.schema<alt>.bak`
  an. ChaosCore beenden, `ucc.db` (samt `-wal`/`-shm`) wegsichern, die `.bak` in `ucc.db` umbenennen, alte Version
  starten. Was nach der Umstellung dazukam, fehlt dann. Einstellungsdateien brauchen keinen Rückweg: Neue Felder
  (`pz.rescue.bitsFirst`) ignoriert 2.7.0. Die `.bak` enthält Zuschauernamen; nach erfolgreichem Umstieg kann man sie löschen.

## 7. Tests

- `npm test` – ein großer Ablauf (`test/run-test.js`, rund 5 Minuten) mit nachgebautem Twitch,
  OBS, CS2 und Zomboid, dazu Einzeltests (`test/unit-*.mjs`).
- `python3 test/pz-mod-lua.py` – das echte Lua der Mod gegen nachgebaute Spielfunktionen (in CI Pflicht).
- `npm run lint`, `npm run test:windows` (Windows-Teile).
- Was nur im echten Spiel prüfbar ist, steht in `docs/dev/INGAME-TESTPLAN.md`.
