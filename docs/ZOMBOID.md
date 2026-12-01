# Project Zomboid mit ChaosCore

Gilt für **Project Zomboid Build 42, Einzelspieler**. Mehrspieler-Server werden nicht unterstützt.

## So funktioniert es

ChaosCore drückt in Project Zomboid **keine Tasten**. Stattdessen läuft im Spiel eine kleine Mod
namens **ChaosCore**, die nur die geprüften ChaosCore-Bausteine ausführen kann (Gegenstände schenken,
Hunger/Müdigkeit/Panik ändern, Erste Hilfe, leichter Kratzer, Lärm, Zombies, „Letzte Chance“).

- Die Mod bleibt **auf deinem PC**. Sie kommt nicht aus dem Workshop und wird nirgends hochgeladen.
- Programm und Spiel tauschen kleine Dateien im Ordner `Zomboid\Lua` aus (dein Benutzerordner).
  Es wird kein Netzwerk-Port geöffnet.
- Jeder Befehl wird höchstens einmal ausgeführt. Lädst du einen Spielstand neu, wird nichts nachgeholt.
- Ist das Spiel pausiert (Esc-Menü), warten die Effekte, bis du weiterspielst.

## Einrichten

1. **Spiele auswählen:** Einrichtung, Schritt 1 („Welche Spiele streamst du?“) oder später im
   Dashboard unter Einstellungen → System → **Deine Spiele**. Project Zomboid anhaken.
2. **Mod installieren:** Einrichtung Schritt 4 oder Dashboard → Project Zomboid → **Mod installieren**.
   ChaosCore kopiert die Mod nach `Zomboid\mods\ChaosCore`. Liegt dein Zomboid-Ordner woanders,
   trag ihn im Dashboard ein.
3. **Im Spiel aktivieren:** Hauptmenü → **Mods** → „ChaosCore“ einschalten. Beim Spielstand ebenfalls
   (neues Spiel: im Mod-Schritt; bestehender Spielstand: „Laden“ → Mods).
4. **Spiel wechseln:** oben im Dashboard Project Zomboid auswählen. ChaosCore erstattet wartende
   Effekte, schaltet die CS2-Belohnungen auf Twitch aus und die Zomboid-Belohnungen an.
5. **Verbindung testen:** Spielstand laden, dann im Dashboard **Verbindung testen**. Im Spiel erscheint
   „ChaosCore ist verbunden“.

**Tipp für den ersten Test:** Leg im Spiel einen eigenen Sandbox-Spielstand an (z. B. „ChaosCore Test“),
bevor du einen Spielstand nutzt, an dem du hängst.

## Balance

Dashboard → Project Zomboid → **Balance**:

| | Sanft | Ausgewogen (Standard) | Hart |
| --- | --- | --- | --- |
| ChaosCore-Zombies gleichzeitig höchstens | 12 | 25 | 45 |
| Gnadenregel ab Leben unter | 50 % | 35 % | 20 % |
| Gnadenregel ab Zombies in der Nähe (15 Felder) | 8 | 12 | 20 |
| Zombie-Anzahl | × 0,6 | × 1 | × 1,4 |

Greift die **Gnadenregel** oder ist die Obergrenze erreicht, wird der Effekt nicht ausgeführt:
Kanalpunkte gehen zurück, Bits bleiben als Guthaben. Das Overlay zeigt den Grund.

## Wer hilft, wer schadet?

Jeder Zomboid-Effekt hat eine Richtung: **♥ Hilfe** (Verband, Wasser, Essen, Kaffee, Erste Hilfe, Waffen
mit Widmung) oder **☠ Chaos** (Hunger, Müdigkeit, Lärm, Kratzer, Zombies, Horde, Letzte Chance). Jeden
Effekt gibt es für Kanalpunkte **und** für Bits. Dashboard → Effekte → **Hilfe und Chaos**:

| Vorgabe | Kanalpunkte | Bits |
| --- | --- | --- |
| Kanalpunkte helfen, Bits schaden (Standard) | ♥ an, ☠ aus | ♥ aus, ☠ an |
| Kanalpunkte schaden, Bits helfen | ♥ aus, ☠ an | ♥ an, ☠ aus |
| Beides überall | alles an | alles an |

Danach kannst du jeden Effekt einzeln an- oder ausschalten; die Vorgabe zeigt dann „Eigene Auswahl“.
Auf Twitch werden nur eingeschaltete Effekte zu Belohnungen (Twitch erlaubt 50 pro Kanal).

**Gleiche Bits-Summe, zwei Effekte?** Bei „Beides überall“ liegen Hilfe und Chaos teils auf demselben
Betrag (z. B. 300 Bits: Kaffee oder Besuch von hinten). Dann entscheidet die Cheer-Nachricht:
„hilfe“/„help“ → Hilfe, „chaos“/„zombies“ → Chaos. Ohne Stichwort gilt die Bits-Richtung der Vorgabe.

## Was die Effekte tun

- **Gegenstände** bekommen den Namen des Zuschauers („Zuschauer123s Axt“). Gibt es einen Gegenstand in
  deiner Spielversion nicht, probiert ChaosCore Alternativen; fehlt alles, gibt es die Punkte zurück.
- **Zombies** erscheinen bevorzugt **hinter dir** und mit Abstand (gut für die Ego-Perspektive mit Viewpoint).
- **Kratzer** sind immer ohne Infektion. Nichts tötet direkt, nichts infiziert.
- **Letzte Chance** (höchste Bits-Stufe) statt Sofort-Tod: Panik, dann drei Wellen aus wechselnden
  Richtungen. Wer gut spielt, überlebt.
- **Bits ohne Zufall:** es läuft immer die höchste erreichte Stufe. Chaos: 100 Heißhunger · 150 Müdigkeit ·
  200 Lärm · 250 Kratzer · 300 Besuch von hinten · 500 Sirenen-Lärm · 800 Kleine Horde · 1000 Horde ·
  2500 Letzte Chance. Hilfe: 100 Verband · 150 Wasser · 200 Notration · 250 Durchatmen · 300 Kaffee ·
  400 Erste Hilfe · 500 Schläger · 800 Lazarett · 1000 Axt.

**Effekte bearbeiten:** Effekte → „Bearbeiten“. Bei Zomboid wählst du statt Tasten einen **Baustein**
(Gegenstand, Wert ändern, Erste Hilfe, Kratzer, Lärm, Zombies, Nachricht, Letzte Chance) und seine Werte –
z. B. wie viele Zombies, wie weit weg, welcher Gegenstand mit welchem Namen. Jeder Wert hat Grenzen, die
ChaosCore prüft; die Balance gilt zusätzlich. „+ Neuer Effekt“ baut einen eigenen Effekt auf dieselbe Art.
Ausprobieren: Effekte → **Zuschauer simulieren**.

Neue Effekte aus einer Idee: Einstellungen → Project Zomboid → **Neuer Effekt aus deiner Idee** (braucht
einen verbundenen KI-Assistenten). Die KI wählt nur einen der Bausteine und Werte innerhalb der Grenzen;
du siehst den Vorschlag, bevor er gespeichert wird.

## Statistik

Statistik → **Überleben mit Chat**, umschaltbar zwischen diesem Stream und der Season:

- **Hilfe gegen Chaos:** wie oft der Chat geholfen und wie oft er Chaos geschickt hat.
- **Geschenke**, **Zombies geschickt / erledigt**, deine **Kills**, **Letzte Chance** überlebt,
  **Tode** (davon durch Chaos: Tod bis 90 Sekunden nach einem Chaos-Effekt), **längstes Überleben**,
  wie oft die **Gnadenregel** dich geschont hat.
- Ranglisten: **Helfer**, **Großzügigste**, **Chaosstifter**, **Zombie-Lieferanten**, **Hat dich erwischt**.

Simulationen zählen nie. Die Werte kommen aus den Quittungen der Mod und ihrem Herzschlag (Mod 1.1.0 –
nach dem Update „Neu installieren“). „Zurücksetzen“ leert den Stream, in der Season-Ansicht die Season.

## Overlay und Clips

- Solange Project Zomboid aktiv ist, wechselt das Overlay in einen eigenen Zomboid-Look.
  Wer was ausgelöst hat, steht wie gewohnt im Overlay – Hilfe grün, Chaos rot.
- Statt Chaos-Level zeigt es **Hilfe gegen Chaos**, statt Top-Einlösern abwechselnd **Helfer** und
  **Chaosstifter**, statt CS2-Werten Überlebenszeit, Zombies, Geschenke und Letzte Chance.
- **Highlights:** „Letzte Chance überlebt“ und „Tod durch Chaos“ zählen als starke Momente (Marker, Clip)
  und erscheinen groß im Overlay.
- Im Bereich Overlay zeigt die Bühne die Zomboid-Anzeigen (Seitenleiste, Uhr, Stimmungs-Symbole,
  Schnellleiste, Bildmitte für Viewpoint) als gestrichelte Flächen. In der Ego-Perspektive (Viewpoint) sind
  Texte über der Spielfigur kaum zu sehen – das Overlay ist die verlässliche Anzeige.
- **Effekt-Clips:** Highlights → lokale Clips → „Effekt-Clips“. Standard: bei Bits und Belohnungen ab
  1000 Punkten wird ein Clip von kurz vor dem Effekt bis zu seinem Ende gespeichert. Der
  Wiederholungspuffer in OBS muss dafür lang genug sein (Letzte Chance dauert gut eine Minute).

## Wenn etwas nicht klappt

- **„Die ChaosCore-Mod meldet sich nicht“:** Ist die Mod im Hauptmenü **und** beim Spielstand aktiviert?
  Läuft ein Spielstand (nicht nur das Hauptmenü)?
- **Nach einem ChaosCore-Update:** „Neu installieren“ im Dashboard, wenn dort eine neue Mod-Version steht.
- **Gegenstand fehlt:** Das Diagnosezentrum (Einstellungen → System) meldet fehlende Gegenstände.
  Die betroffenen Effekte geben dann die Punkte zurück.

## Ehrlicher Stand

Die Mod ist gegen die Spielfunktionen von Build 42.21 geschrieben und automatisch gegen nachgebaute
Spielfunktionen getestet. Ein Test im echten Spiel steht noch aus – bitte zuerst im Test-Spielstand ausprobieren.
