# Overlay in OBS anordnen

Diese Anleitung ist für dich – und für einen Helfer (zum Beispiel einen KI-Assistenten mit Zugriff auf
deinen PC), der dein OBS-Layout bauen soll. Alles läuft über ChaosCore auf demselben PC; nichts davon
braucht das Internet.

## Kurz: was es gibt

- **Overlay-URL:** `http://localhost:<port>/overlay` – eine Browser-Quelle in 1920 × 1080 zeigt alle
  eingeschalteten Fenster an ihrem Platz.
- **Einzelnes Fenster:** `http://localhost:<port>/overlay?only=history` (mehrere mit Komma,
  z. B. `?only=queue,effect`). Das Fenster sitzt dann oben links in der Quelle; Position und Größe legst du in
  OBS fest.
- **Beispieldaten:** Dashboard → Overlay → Anordnung → **Beispieldaten zeigen**. Zehn Minuten lang zeigt
  jedes Fenster Beispielinhalt (oben steht „Beispieldaten“), damit man auch Warteschlange, aktiven Effekt
  oder Bits-Bühne sieht, die sonst nur bei Bedarf erscheinen. Für eine Vorschau-Quelle: `?demo=1`.
- **Kein Überlappen:** Fenster, die in derselben Spalte übereinander liegen, rutschen automatisch nach
  unten, wenn das obere wächst (z. B. Verlauf mit 10 Einträgen). Abschaltbar.

## Die Fenster

| ID | Name | Wann sichtbar |
| --- | --- | --- |
| `chaos` | Chaos-Meter (Zomboid: Hilfe gegen Chaos) | immer |
| `queue` | Warteschlange | wenn etwas wartet |
| `history` | Verlauf, 1–15 Einträge | ab dem ersten Effekt |
| `hall` | Top-Einlöser / Helfer und Chaosstifter, Daily Contract | immer |
| `effect` | Aktiver Effekt mit Restzeit | während ein Effekt läuft |
| `season` | Season-Ranking | mit laufender Season |
| `stats` | Statistik (CS2 oder Zomboid), als Zeile oder Spalte | wenn Statistik an ist |
| `bits` | Bits-Bühne in Gold | wenn jemand Bits gibt |
| `banner` | Effekt-Banner: einlösbare Effekte mit Preis, seitenweise im Wechsel | nach dem Einschalten |

Das Banner ist anfangs aus und muss eingeschaltet werden.

## Vorlagen

| ID | Anordnung |
| --- | --- |
| `standard` | alles an den Rändern, Spiel-Anzeigen frei |
| `banner-stats` | Effekt-Banner unten, Statistik als Spalte rechts, Verlauf links |
| `minimal` | nur Chaos-Meter, aktiver Effekt und Bits |
| `zomboid-ego` | Zomboid in Ego-Sicht (Viewpoint): Survival-Log oben links, Effekt-Karte rechts unter der Facecam, Verlauf links, Bildmitte und Schnellleiste frei |

Bei Project Zomboid setzt `banner-stats` Banner, Effekt und Bits etwas höher, damit die Schnellleiste
frei bleibt. `zomboid-ego` stellt zusätzlich das Banner auf die Effekt-Karte und die Statistik auf die
aktuelle Figur (Tage, Kills, km, Treffer, Live-Gesundheit, Zombies nah).

### Zomboid-Look

`options.pzLook`: `neon` (Standard: dunkel, Leuchtkanten in der Akzentfarbe, Hilfe grün, Chaos rot) oder
`paper` (verblichenes Papier, Schreibmaschine). Im Dashboard unter Overlay → Anordnung → Zomboid-Look.

### Zomboid-Statistik (bis zu 10 Werte)

`hours`, `days`, `kills`, `walked`, `driven`, `km` (gesamt), `shots`, `swings` (Nahkampf-Schläge), `hits`,
`accuracy` (Treffer je Schuss/Schlag), `scratches`, `cuts`, `bites`, `bullets`, `fractures`, `burns`,
`hpLost`, `slept`, `xp`, `levels`, Live-Werte `hp` (Gesundheit) und `near` (Zombies im Umkreis), dazu für
Stream/Season `help`, `harm`, `sent`, `down`, `gifts`, `lc`, `deaths`, `chaosDeaths`, `mercy`. Live-Werte
kommen mit jedem Herzschlag der Mod (jede Sekunde) und zeigen „–“, wenn das Spiel nicht antwortet.

## Schnittstelle (für Helfer und Skripte)

Alle Aufrufe gehen an `http://localhost:<port>/api/…` mit dem Admin-Schlüssel im Kopf
`x-admin-token: <token>` (bei POST zusätzlich `Content-Type: application/json`). Der Schlüssel steht in der
Adresse des Dashboard-Fensters hinter `#token=`. Er erlaubt alles im Dashboard – ein Helfer fragt dich
danach und gibt ihn nicht weiter.

1. **Ansehen:** `GET /api/overlay/describe` liefert Bildgröße, alle Fenster mit Zweck, Sichtbarkeit,
   Position (Prozent und Pixel), ungefährer Größe und Einzel-URL, die Anzeigen des aktiven Spiels
   (`hudZones`, die nicht verdeckt werden sollten), die Vorlagen und die Optionen.
2. **Anordnen:** `POST /api/overlay/arrange` mit einem oder mehreren Teilen:
   ```json
   {
     "preset": "banner-stats",
     "layout": { "stats": { "x": 84.5, "y": 44 }, "banner": { "x": 21.9, "y": 94.6, "scale": 1 } },
     "visible": ["chaos", "queue", "history", "effect", "stats", "bits", "banner"],
     "options": { "historyCount": 8, "statsLayout": "column", "bannerMode": "both", "autoStack": true }
   }
   ```
   `x`/`y` sind Prozent der Fläche 1920 × 1080, oben links verankert, `scale` 0.5–2. `layout` ersetzt das
   ganze Layout (fehlende Fenster gehen auf ihren Standardplatz). Ungültige Werte werden mit Grund
   abgelehnt, dann ändert sich nichts. Die Antwort enthält die neue Beschreibung.
3. **Einzelne Fenster:** `POST /api/overlay/window` mit `{ "id": "banner" | "history" | "pzStats", "set": {…} }`
   oder gesammelt in `arrange` als `"windows": { "banner": {…}, "history": {…} }`. Die erlaubten Werte stehen
   in `describe` unter `windowSettings.<id>.choices`. Beispiele:
   ```json
   { "id": "banner", "set": { "preset": "neon" } }
   { "id": "banner", "set": { "preset": "card" } }
   { "id": "banner", "set": { "design": "ticker", "speed": 4, "headline": "JETZT EINLÖSEN", "show": "periodic", "everyMin": 4, "showSec": 40 } }
   { "id": "history", "set": { "count": 12, "compact": true, "time": false } }
   { "id": "pzStats", "set": { "scope": "figure", "show": ["walked", "kills", "bites"] } }
   ```
4. **Beispieldaten:** `POST /api/overlay/demo` mit `{ "on": true, "minutes": 10 }` (1–30), aus mit
   `{ "on": false }`.
5. **OBS-Quellen anlegen:** `POST /api/obs/overlay-sources` mit `{ "mode": "single" }` (eine Quelle
   „ChaosCore Overlay“ in 1920 × 1080) oder `{ "mode": "split" }` (je sichtbarem Fenster eine Quelle
   „ChaosCore <id>“ an der passenden Stelle). Ohne `scene` landet alles in der aktuellen Szene. Quellen mit
   demselben Namen werden aktualisiert, andere nie angefasst. Braucht die OBS-Verbindung
   (Dashboard → OBS). Vorher den Streamer fragen – das ändert seine Szene.

## Arbeitsweise für einen Helfer

1. `describe` lesen, Spiel und HUD-Zonen beachten.
2. Mit dem Streamer klären, was er sehen will (z. B. „unten ein Banner, rechts Statistik“) und eine Vorlage
   als Ausgangspunkt nehmen.
3. Beispieldaten einschalten, anordnen, im Dashboard-Bild (Overlay → Anordnung) oder in OBS ansehen,
   nachjustieren.
4. Erst mit seinem Ja die OBS-Quellen anlegen; Beispieldaten danach ausschalten.
