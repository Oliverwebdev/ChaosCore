# ChaosCore-Effektkatalog

<sub>[English](EFFECTS.md)</sub>

Alle Effekte, die ChaosCore mitbringt, insgesamt 401. Erzeugt aus den eingebauten Effektlisten (`config/actions*.default.json`, Zomboid-Mod 1.7.1) mit `scripts/effects-catalog.mjs`; bitte nicht von Hand bearbeiten.

Die Preise sind die Vorgaben für einen mittleren Kanal. In der App lässt sich jeder Preis, Text und Cooldown ändern, jeder Effekt ein- und ausschalten, zwischen Kanalpunkten und Bits verschieben, und eigene Effekte entstehen im Baukasten ohne Code. Twitch erlaubt 50 Kanalpunkte-Belohnungen pro Kanal, deshalb ist ab Werk nur eine Auswahl an; für Bits gibt es diese Grenze nicht.

## Inhalt

- [Project Zomboid](#project-zomboid)
  - [Kanalpunkte](#project-zomboid-kanalpunkte) (184)
  - [Bits-Leiter](#project-zomboid-bits-leiter) (181)
  - [Hardcore (nur auf Wunsch, nur Bits)](#project-zomboid-hardcore-nur-auf-wunsch-nur-bits) (2)
- [Counter-Strike 2](#counter-strike-2)
  - [Kanalpunkte](#counter-strike-2-kanalpunkte) (24)
  - [Bits-Momente](#counter-strike-2-bits-momente) (10)

## Project Zomboid

Jeder Effekt **♥ hilft** oder **☠ macht Chaos**. „An“ heißt: in einer neuen Installation eingeschaltet („Kern“ bei Kanalpunkten, wegen der 50-Plätze-Grenze). Die Spalte Stream-Check sagt, ob der Stream-Check den Effekt im echten Spielstand auslösen darf (✓) oder nur in einer eigenen Testwelt (Testwelt), weil der Effekt bleibende Spuren hinterlässt.

### Project Zomboid Kanalpunkte

184 Effekte, davon 20 ab Werk an

#### Heilung (3)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Erste Hilfe** | 400 Pkt. | ♥ Hilfe | Blutungen stoppen, etwas Gesundheit. | Kern | ✓ |
| **Feldchirurg** | 900 Pkt. | ♥ Hilfe | Alle Wunden verbunden, Brüche geschient, Kugeln entfernt. | Kern | ✓ |
| **Rettungspaket** | 1.500 Pkt. | ♥ Hilfe | Erste Hilfe, alle Wunden verbunden, dann weniger Panik. | – | ✓ |

#### Mutproben (14)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Pazifist** | 700 Pkt. | ☠ Chaos | Mutprobe: 60 s lang keinen Schlag. Geschafft: +20 Gesundheit und Wasser. Sonst Panik. | – | ✓ |
| **Schleichmission** | 700 Pkt. | ☠ Chaos | Mutprobe: 90 s nicht rennen. Geschafft: Schokolade und Chips. Sonst Lärm. | – | ✓ |
| **Kopfgeld** | 900 Pkt. | ☠ Chaos | Mutprobe: 5 Zombies in 60 s. Geschafft: Verbände und Tabletten. Sonst lockt Lärm Zombies an. | – | ✓ |
| **Chaos-Roulette** | 1.000 Pkt. | ☠ Chaos | Eins von sechs: Feuerring, Tarnkappe, Dosenregen, Turbo-Zombies, Teleport oder Bratpfanne. | – | ✓ |
| **Blutbad-Wette** | 1.500 Pkt. | ☠ Chaos | Mutprobe: 15 Zombies in 3 Minuten. Geschafft: Munition und Erste-Hilfe-Set. Sonst Lärm. | – | ✓ |
| **Stille Nacht** | 1.500 Pkt. | ☠ Chaos | Es wird 23 Uhr, alle Lampen gehen aus, dann 90 s nicht rennen. Geschafft: Taschenlampe und Batterien. | – | Testwelt |
| **Trainingslager** | 1.800 Pkt. | ☠ Chaos | Unendliche Ausdauer, 5 Zombies, Mutprobe: alle in 75 s. Geschafft: Lehrstunde Fitness obendrauf. | – | Testwelt |
| **Spießrutenlauf** | 2.200 Pkt. | ☠ Chaos | 6 Zombies kommen von allen Seiten, dann die Mutprobe: 6 erledigen in 90 s. Geschafft: Erste-Hilfe-Set. | – | ✓ |
| **Ring of Fire** | 3.000 Pkt. | ☠ Chaos | Ein Feuerkreis um dich, 2 Minuten. Innen sicher, draußen brennt es. Überleben! (nur draußen, nie an Gebäuden) | – | ✓ |
| **Phönix** | 3.500 Pkt. | ☠ Chaos | Der Feldchirurg flickt dich zusammen, dann musst du 90 Sekunden im Feuerring überstehen. | – | ✓ |
| **Der Ring schrumpft** | 4.000 Pkt. | ☠ Chaos | Feuerring mit Radius 10, der in 2,5 Minuten bis auf 3 Felder zusammenschrumpft. | – | ✓ |
| **Höllenhitze** | 4.200 Pkt. | ☠ Chaos | 42 °C und ein Feuerring für 2 Minuten. | – | ✓ |
| **Feuer und Eis** | 4.500 Pkt. | ☠ Chaos | Erst ein Blizzard, dann ein Feuerring. Wärmt wenigstens. | – | ✓ |
| **Feuer-Arena** | 5.000 Pkt. | ☠ Chaos | Feuerring, 2 Minuten, und 6 Zombies kommen von außen durch die Flammen (Gnadenregel). | – | ✓ |

#### Geschenke (47)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Der Löffel** | 50 Pkt. | ♥ Hilfe | Ein Löffel mit deinem Namen. Als Waffe. Viel Glück. | – | ✓ |
| **Hundefutter** | 100 Pkt. | ♥ Hilfe | Eine Dose Hundefutter. Besser als nichts. | – | ✓ |
| **Verband vom Chat** | 150 Pkt. | ♥ Hilfe | Zwei Verbände mit deinem Namen. | Kern | ✓ |
| **Chips-Pause** | 150 Pkt. | ♥ Hilfe | Zwei Tüten Chips mit deinem Namen. | – | ✓ |
| **Schachtel Nägel** | 150 Pkt. | ♥ Hilfe | Eine Schachtel Nägel. | – | ✓ |
| **Notration** | 200 Pkt. | ♥ Hilfe | Eine Dose Essen mit deinem Namen. | Kern | ✓ |
| **Schraubenzieher** | 200 Pkt. | ♥ Hilfe | Ein Schraubenzieher mit deinem Namen. | – | ✓ |
| **Hotdog-Packung** | 250 Pkt. | ♥ Hilfe | Eine Packung Würstchen mit deinem Namen. | – | ✓ |
| **Sixpack** | 250 Pkt. | ♥ Hilfe | Ein Sixpack Bier. Trinken auf eigene Gefahr. | – | ✓ |
| **Zwei Flaschen Wasser** | 250 Pkt. | ♥ Hilfe | Zwei volle Wasserflaschen mit deinem Namen. | – | ✓ |
| **Schmerztabletten** | 250 Pkt. | ♥ Hilfe | Eine Packung Schmerztabletten. | – | ✓ |
| **Taschenlampe vom Chat** | 300 Pkt. | ♥ Hilfe | Eine Taschenlampe mit deinem Namen. | Kern | ✓ |
| **Batterien vom Chat** | 300 Pkt. | ♥ Hilfe | Drei Batterien mit deinem Namen. | – | ✓ |
| **Säge** | 300 Pkt. | ♥ Hilfe | Eine Säge mit deinem Namen. | – | ✓ |
| **Klopapier-Regen** | 300 Pkt. | ♥ Hilfe | 15 Rollen Klopapier. Der wahre Schatz der Apokalypse. | – | ✓ |
| **Geldregen** | 300 Pkt. | ♥ Hilfe | 20 Geldbündel regnen herab. Wertlos, aber man fühlt sich reich. | – | ✓ |
| **Steinzeit-Set** | 400 Pkt. | ♥ Hilfe | Ein selbstgebauter Speer, ein Stein und Stoffstreifen. | – | ✓ |
| **Obstregen** | 450 Pkt. | ♥ Hilfe | 10 Äpfel und Bananen regnen herab. Vitamine vom Chat. | – | ✓ |
| **Angel-Set** | 500 Pkt. | ♥ Hilfe | Eine Angel und Köder. | – | ✓ |
| **Es regnet Bratpfannen** | 500 Pkt. | ♥ Hilfe | 8 Bratpfannen fallen vom Himmel. Warum? Darum. | – | ✓ |
| **Schläger mit Widmung** | 600 Pkt. | ♥ Hilfe | Ein Baseballschläger mit deinem Namen. | Kern | ✓ |
| **Benzinkanister** | 600 Pkt. | ♥ Hilfe | Ein voller Kanister. | – | ✓ |
| **Platter Reifen** | 600 Pkt. | ☠ Chaos | Ein Reifen deines Autos (oder des nächsten) ist platt. | – | Testwelt |
| **Munition** | 600 Pkt. | ♥ Hilfe | Eine Schachtel 9-mm-Patronen und eine Schachtel Schrot. | – | ✓ |
| **Autoalarm** | 600 Pkt. | ☠ Chaos | Die Alarmanlage deines Autos (oder des nächsten) geht los (Gnadenregel). | – | Testwelt |
| **Glückstüte** | 600 Pkt. | ♥ Hilfe | Eins von drei Geschenken: Munitionsregen, Obstregen oder ein Erste-Hilfe-Set. | – | ✓ |
| **Rucksack mit Widmung** | 700 Pkt. | ♥ Hilfe | Ein großer Rucksack mit deinem Namen. | – | ✓ |
| **Werkzeugkiste** | 800 Pkt. | ♥ Hilfe | Hammer, Säge und Nägel. | – | ✓ |
| **Tank leer** | 800 Pkt. | ☠ Chaos | Der Tank deines Autos (oder des nächsten) ist leer. | – | Testwelt |
| **Volltanken** | 800 Pkt. | ♥ Hilfe | Der Tank deines Autos (oder des nächsten) wird voll. | – | Testwelt |
| **Dosenregen** | 800 Pkt. | ♥ Hilfe | 12 Konservendosen regnen um dich herum. | – | ✓ |
| **Barrikaden-Set** | 900 Pkt. | ♥ Hilfe | Hammer, Nägel und drei Bretter. | – | ✓ |
| **Party-Regen** | 900 Pkt. | ☠ Chaos | Bier regnet vom Himmel, und alle Fernseher und Radios gehen laut an. | – | Testwelt |
| **Schlüsselbund** | 1.000 Pkt. | ♥ Hilfe | Schlüssel für bis zu 3 Autos in der Nähe. | – | Testwelt |
| **Motorschaden** | 1.000 Pkt. | ☠ Chaos | Der Motor deines Autos (oder des nächsten) verliert 35 Punkte Zustand (nie unter 10). | – | Testwelt |
| **Vorschlaghammer** | 1.200 Pkt. | ♥ Hilfe | Ein Vorschlaghammer mit deinem Namen – für Wände und Zombies. | – | ✓ |
| **Autopech** | 1.200 Pkt. | ☠ Chaos | Erst ein platter Reifen, dann ist der Tank leer. | – | Testwelt |
| **Molotow-Cocktails** | 1.200 Pkt. | ♥ Hilfe | Zwei Molotow-Cocktails und ein Feuerzeug. Werfen tut der Streamer selbst. | – | ✓ |
| **Boxenstopp** | 1.200 Pkt. | ♥ Hilfe | Alle Teile deines Autos (oder des nächsten in 15 Feldern) sind wieder heil. | – | Testwelt |
| **Axt mit Widmung** | 1.500 Pkt. | ♥ Hilfe | Eine Axt mit deinem Namen. | Kern | ✓ |
| **Militärrucksack** | 1.500 Pkt. | ♥ Hilfe | Ein großer Militärrucksack mit deinem Namen. | – | ✓ |
| **Munitionsregen** | 1.800 Pkt. | ♥ Hilfe | 6 Schachteln Munition fallen um dich herum. | – | ✓ |
| **Sanitätsabwurf** | 2.000 Pkt. | ♥ Hilfe | Eine Kiste mit Erste-Hilfe-Set, Antibiotika, Schiene, Vitaminen und Alkoholtüchern landet in der Nähe. | – | ✓ |
| **Versorgungsabwurf** | 2.500 Pkt. | ♥ Hilfe | Eine Kiste mit Essen, Wasser und Medizin liegt ein Stück entfernt. | – | ✓ |
| **Katana** | 3.000 Pkt. | ♥ Hilfe | Ein Katana mit deinem Namen. Selten und stark. | – | ✓ |
| **Militärabwurf** | 3.000 Pkt. | ♥ Hilfe | Rucksack, Schutzweste, Stiefel, Munition und Konserven landen in der Nähe. | – | ✓ |
| **Fluchtwagen** | 5.000 Pkt. | ♥ Hilfe | Ein Auto mit etwas Benzin in der Nähe. | – | ✓ |

#### Zombies (29)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Lärm machen** | 300 Pkt. | ☠ Chaos | Lauter Krach an der Figur lockt Zombies an. | Kern | ✓ |
| **Besuch von hinten** | 600 Pkt. | ☠ Chaos | 3 Zombies hinter dir. | Kern | ✓ |
| **Skelett-Party** | 600 Pkt. | ☠ Chaos | Zombies in der Nähe werden zu Skeletten. | – | Testwelt |
| **Alle sind Polizei** | 600 Pkt. | ☠ Chaos | Zombies in der Nähe tragen Polizeiuniform. | – | Testwelt |
| **Ablenkung** | 700 Pkt. | ♥ Hilfe | Lauter Lärm weit weg – Zombies ziehen ab. | – | ✓ |
| **Proviant-Zombies** | 800 Pkt. | ♥ Hilfe | 2 Minuten lang lassen erledigte Zombies Essen fallen. | – | ✓ |
| **Piñata-Zombies** | 900 Pkt. | ♥ Hilfe | 60 Sekunden lang lassen erledigte Zombies Süßes, Verbände oder Munition fallen. | – | ✓ |
| **Strike!** | 900 Pkt. | ♥ Hilfe | Alle Zombies im Umkreis von 10 Feldern fallen um. | – | ✓ |
| **Sirenen-Lärm** | 1.000 Pkt. | ☠ Chaos | Lauter Alarm im großen Umkreis. | Kern | ✓ |
| **Schrei im Haus** | 1.000 Pkt. | ☠ Chaos | Krach aus dem nächsten Gebäude – dort warten Zombies. | – | ✓ |
| **Weg hier** | 1.000 Pkt. | ♥ Hilfe | Zombies im Umkreis drehen ab und laufen weg. | – | ✓ |
| **Polizeistreife** | 1.200 Pkt. | ☠ Chaos | 4 Zombies in Polizeiuniform. | – | ✓ |
| **Kriecher** | 1.200 Pkt. | ☠ Chaos | 3 kriechende Zombies am Boden in der Nähe. | – | ✓ |
| **Erstarrt!** | 1.200 Pkt. | ♥ Hilfe | 15 Sekunden lang stehen alle Zombies in der Nähe still. | – | ✓ |
| **Schwarmgeist** | 1.200 Pkt. | ☠ Chaos | 2 Minuten lang: Sieht dich ein Zombie, wissen es alle in der Nähe. | – | ✓ |
| **Zeitlupen-Zombies** | 1.200 Pkt. | ♥ Hilfe | 45 Sekunden lang schlurfen alle Zombies im Umkreis von 30 Feldern ganz langsam. | – | ✓ |
| **Die Toten wachen auf** | 1.300 Pkt. | ☠ Chaos | Sitzende Zombies in der Nähe – sie stehen gleich auf. | – | ✓ |
| **Kleine Horde** | 1.500 Pkt. | ☠ Chaos | 8 Zombies hinter dir. | – | ✓ |
| **Clown-Parade** | 1.500 Pkt. | ☠ Chaos | 6 Zombies im Clown-Kostüm. | – | ✓ |
| **Ein Treffer reicht** | 1.500 Pkt. | ♥ Hilfe | 60 Sekunden lang fällt jeder Zombie nach einem Treffer. | – | ✓ |
| **Sie riechen dich** | 1.500 Pkt. | ☠ Chaos | 60 Sekunden lang kommen alle Zombies in der Nähe gezielt auf dich zu. | – | ✓ |
| **Zombie-Hydra** | 1.800 Pkt. | ☠ Chaos | 90 Sekunden lang kommt jeder erledigte Zombie als Klon zurück (höchstens 10). | – | ✓ |
| **Sprinter** | 1.800 Pkt. | ☠ Chaos | 3 rennende Zombies hinter dir. | – | ✓ |
| **Zombie-Regen** | 2.000 Pkt. | ☠ Chaos | 8 Zombies tauchen über 20 Sekunden nach und nach um dich herum auf. | – | ✓ |
| **Sie kommen alle** | 2.000 Pkt. | ☠ Chaos | Ein lauter Knall lockt Zombies von weit her, dann stehen fünf um dich herum (Gnadenregel). | – | ✓ |
| **Turbo-Zombies** | 2.200 Pkt. | ☠ Chaos | 30 Sekunden lang rennen alle Zombies im Umkreis von 25 Feldern (Gnadenregel). | – | ✓ |
| **Horde** | 2.500 Pkt. | ☠ Chaos | 10 Zombies von zwei Seiten. | Kern | ✓ |
| **Hubschrauber** | 4.000 Pkt. | ☠ Chaos | Das Hubschrauber-Ereignis – zieht Zombies hinter sich her. | – | ✓ |
| **Letzte Chance** | 5.000 Pkt. | ☠ Chaos | Statt Sofort-Tod: drei Wellen aus wechselnden Richtungen. Überleben ist möglich. | – | ✓ |

#### Körper (58)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Schluck Wasser** | 150 Pkt. | ♥ Hilfe | Der Durst sinkt deutlich. | Kern | ✓ |
| **Durchatmen** | 200 Pkt. | ♥ Hilfe | Panik und Stress sinken. | Kern | ✓ |
| **Zigarettenpause** | 200 Pkt. | ♥ Hilfe | Nikotin-Entzug weg, weniger Stress. | – | ✓ |
| **Heißhunger** | 200 Pkt. | ☠ Chaos | Der Hunger steigt. | Kern | ✓ |
| **Tipps vom Chat** | 200 Pkt. | ♥ Hilfe | 30 Sekunden lang gibt die Figur kluge Spieltipps von sich. | – | ✓ |
| **Kaffee vom Chat** | 250 Pkt. | ♥ Hilfe | Die Müdigkeit sinkt. | Kern | ✓ |
| **Trockene Klamotten** | 250 Pkt. | ♥ Hilfe | Nässe weg, weniger Unbehagen. | – | ✓ |
| **Gute-Laune-Paket** | 250 Pkt. | ♥ Hilfe | Traurigkeit und Langeweile sinken. | – | ✓ |
| **Schnaps vom Chat** | 300 Pkt. | ♥ Hilfe | Weniger Schmerz, aber leicht beschwipst. | – | ✓ |
| **Bleierne Müdigkeit** | 300 Pkt. | ☠ Chaos | Die Müdigkeit steigt. | Kern | ✓ |
| **Niesanfall** | 300 Pkt. | ☠ Chaos | Die Figur niest sofort – laut. | Kern | ✓ |
| **Durchsage** | 300 Pkt. | ☠ Chaos | Die Figur ruft laut „HIER BIN ICH!“. | – | ✓ |
| **Neue Frisur** | 300 Pkt. | ☠ Chaos | Der Chat verpasst der Figur einen neuen Haarschnitt. | – | Testwelt |
| **Uhr weg** | 300 Pkt. | ☠ Chaos | Die Uhr liegt auf dem Boden. | – | Testwelt |
| **Trübsal** | 300 Pkt. | ☠ Chaos | Die Figur wird traurig und gelangweilt. | – | ✓ |
| **Trockener Mund** | 300 Pkt. | ☠ Chaos | Die Figur hat plötzlich großen Durst. | – | ✓ |
| **Mütze weg** | 300 Pkt. | ☠ Chaos | Mütze oder Helm liegt auf dem Boden. | – | Testwelt |
| **Adrenalin** | 400 Pkt. | ♥ Hilfe | Ausdauer voll, Panik sinkt. | – | ✓ |
| **Hausmittel** | 400 Pkt. | ♥ Hilfe | Erkältung weg, kein Niesen mehr. | – | ✓ |
| **Butterfinger** | 400 Pkt. | ☠ Chaos | Die Waffe fällt aus der Hand. | – | ✓ |
| **Leere Batterie** | 400 Pkt. | ☠ Chaos | Die Taschenlampe ist leer. | – | ✓ |
| **Nasse Socken** | 400 Pkt. | ☠ Chaos | Nässe und Unbehagen steigen. | – | ✓ |
| **Hustenanfall** | 400 Pkt. | ☠ Chaos | 60 Sekunden Husten – lockt Zombies an. | – | ✓ |
| **Schleichmodus** | 400 Pkt. | ☠ Chaos | 30 Sekunden Zwangs-Schleichen. | – | ✓ |
| **Hose runter** | 400 Pkt. | ☠ Chaos | Die Hose liegt auf dem Boden. | – | Testwelt |
| **Handschuhe weg** | 400 Pkt. | ☠ Chaos | Die Handschuhe liegen auf dem Boden. | – | Testwelt |
| **Satt und zufrieden** | 400 Pkt. | ♥ Hilfe | Hunger und Durst sinken. | – | ✓ |
| **Schluckauf** | 400 Pkt. | ☠ Chaos | 45 Sekunden Schluckauf. Laut. Die Zombies hören mit. | – | ✓ |
| **Stolperfalle** | 500 Pkt. | ☠ Chaos | Die Figur stolpert (nicht, wenn Zombies direkt daneben sind). | – | ✓ |
| **Kratzer** | 500 Pkt. | ☠ Chaos | Leichter Kratzer, nie infiziert. | Kern | ✓ |
| **Stumpfe Klinge** | 500 Pkt. | ☠ Chaos | Die Waffe in der Hand verliert die Hälfte ihres Zustands. | – | ✓ |
| **Panikattacke** | 500 Pkt. | ☠ Chaos | Panik und Stress auf Maximum. | – | ✓ |
| **Zweiter Atem** | 500 Pkt. | ♥ Hilfe | 60 Sekunden unendliche Ausdauer. | – | ✓ |
| **Schuhe weg** | 500 Pkt. | ☠ Chaos | Die Schuhe liegen auf dem Boden, daneben Glasscherben. | – | Testwelt |
| **Kein Sprint** | 500 Pkt. | ☠ Chaos | 60 Sekunden kein Rennen und kein Springen. | – | ✓ |
| **Betrunken** | 500 Pkt. | ☠ Chaos | Die Figur ist plötzlich betrunken. | – | ✓ |
| **Langer Tag** | 500 Pkt. | ☠ Chaos | Hunger und Müdigkeit steigen. | – | ✓ |
| **Kater** | 600 Pkt. | ☠ Chaos | Betrunken und leicht übel. | – | ✓ |
| **Erkältung** | 600 Pkt. | ☠ Chaos | Erkältung mit Niesen und Husten – jedes Niesen kann Zombies anlocken. | – | ✓ |
| **Verdorbenes Essen** | 700 Pkt. | ☠ Chaos | Leichte Lebensmittelvergiftung (nie gefährlich). | – | ✓ |
| **Schmied** | 700 Pkt. | ♥ Hilfe | Alle Waffen im Inventar werden repariert. | – | ✓ |
| **Dauerschreien** | 700 Pkt. | ☠ Chaos | 30 Sekunden lang ruft die Figur immer wieder laut. | – | ✓ |
| **Pümpel-Ritter** | 700 Pkt. | ☠ Chaos | 40 Sekunden nur mit Pümpel oder Nudelholz (Gnadenregel). | – | ✓ |
| **Butterfinger-Fluch** | 700 Pkt. | ☠ Chaos | 60 Sekunden lang rutscht die Waffe immer wieder aus der Hand (Gnadenregel). | – | ✓ |
| **Wucht** | 800 Pkt. | ♥ Hilfe | 60 Sekunden lang werfen deine Treffer Zombies um. | – | ✓ |
| **Spiegelschaden** | 800 Pkt. | ☠ Chaos | 30 Sekunden lang trifft jeder deiner Treffer auch dich. | – | ✓ |
| **Bratpfannen-Duell** | 800 Pkt. | ☠ Chaos | 45 Sekunden nur mit Bratpfanne. Danach ist die eigene Waffe zurück (Gnadenregel). | – | ✓ |
| **Elefantenschritte** | 800 Pkt. | ☠ Chaos | 60 Sekunden lang ist jeder Schritt laut und lockt Zombies (Gnadenregel). | – | ✓ |
| **Rundum verbunden** | 900 Pkt. | ♥ Hilfe | Jede Wunde wird verbunden. | – | ✓ |
| **Beweg dich oder blute** | 900 Pkt. | ☠ Chaos | 20 Sekunden lang kostet Stillstehen Leben. | – | ✓ |
| **Wackelige Beine** | 900 Pkt. | ☠ Chaos | Die Figur stolpert dreimal hintereinander (nie mit Zombies direkt daneben). | – | ✓ |
| **Nur mit Löffel** | 1.000 Pkt. | ☠ Chaos | 30 Sekunden nur mit einem Löffel bewaffnet (Gnadenregel). | – | ✓ |
| **Tarnkappe** | 1.800 Pkt. | ♥ Hilfe | 30 Sekunden sehen Zombies die Figur nicht. | – | ✓ |
| **Fake-Biss** | 2.000 Pkt. | ☠ Chaos | Eine Bisswunde und Infektionsangst – nach ein paar Minuten: nur ein Kratzer. | Kern | ✓ |
| **Unverwundbar** | 2.500 Pkt. | ♥ Hilfe | 20 Sekunden lang kann der Figur nichts passieren. | – | ✓ |
| **Gottesurteil** | 2.500 Pkt. | ☠ Chaos | 50 zu 50: 20 Sekunden unverwundbar – oder 20 Sekunden Turbo-Zombies. | – | ✓ |
| **Sekundenschlaf** | 3.000 Pkt. | ☠ Chaos | Die Figur schläft kurz ein (nur ohne Zombies in der Nähe). | – | ✓ |
| **Teufelspakt** | 3.000 Pkt. | ☠ Chaos | Erst 20 Sekunden unverwundbar, dann kommt 60 Sekunden lang jeder erledigte Zombie als Klon zurück. | – | ✓ |

#### Welt (31)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Lagerfeuer** | 400 Pkt. | ♥ Hilfe | Ein brennendes Lagerfeuer neben dir (nur draußen). | – | Testwelt |
| **Fernseher an** | 400 Pkt. | ☠ Chaos | Alle Fernseher und Radios in der Nähe gehen laut an. | – | Testwelt |
| **Licht aus** | 500 Pkt. | ☠ Chaos | Lampen in der Nähe gehen aus. | – | Testwelt |
| **Scherbenmeer** | 500 Pkt. | ☠ Chaos | Bis zu 12 Felder um dich liegen voller Glasscherben (Gnadenregel). Schuhe an? | – | Testwelt |
| **Aufgeschlossen** | 600 Pkt. | ♥ Hilfe | Türen im Umkreis sind aufgeschlossen. | – | Testwelt |
| **Tür auf** | 600 Pkt. | ☠ Chaos | Türen und Fenster in der Nähe gehen auf. | – | Testwelt |
| **Zurückspulen** | 600 Pkt. | ☠ Chaos | Merkt sich deinen Platz. In 30 Sekunden wirst du dorthin zurückgezogen, egal wo du bist. | – | ✓ |
| **Scherben** | 700 Pkt. | ☠ Chaos | Fenster in der Nähe zerbrechen – laut, und die Basis ist offen. | – | Testwelt |
| **Guten Morgen** | 700 Pkt. | ♥ Hilfe | Die Uhr springt auf 8 Uhr, die Müdigkeit sinkt. | – | ✓ |
| **Feuerwerk** | 700 Pkt. | ♥ Hilfe | 6 Raketen knallen 20 Felder entfernt. Die Zombies schauen hin und gehen weg von dir. | – | ✓ |
| **Schönwetter** | 800 Pkt. | ♥ Hilfe | Sturm, Regen und Nebel enden. | – | ✓ |
| **Alarmanlage** | 900 Pkt. | ☠ Chaos | Die Alarmanlage des nächsten Hauses geht los. | – | Testwelt |
| **Teleport-Unfall** | 900 Pkt. | ☠ Chaos | Die Figur springt 6–15 Felder weit an einen freien Platz. Nie in ein fremdes Haus (Gnadenregel). | – | ✓ |
| **Zeitreise** | 900 Pkt. | ☠ Chaos | Die Uhr springt auf 3 Uhr nachts, und in 25 Sekunden zieht es dich an diesen Platz zurück. | – | ✓ |
| **Mitternacht** | 1.000 Pkt. | ☠ Chaos | Die Uhr springt auf 0 Uhr. | Kern | ✓ |
| **Zaubertrick** | 1.100 Pkt. | ☠ Chaos | Ta-da! Die Figur verschwindet und taucht woanders auf, die Zombies drumherum sind plötzlich Skelette. | – | Testwelt |
| **Tageslicht** | 1.200 Pkt. | ♥ Hilfe | Die Uhr springt auf 8 Uhr morgens. | – | ✓ |
| **Dichter Nebel** | 1.200 Pkt. | ☠ Chaos | Dichter Nebel für 5 Minuten. | – | ✓ |
| **Falscher Notausgang** | 1.300 Pkt. | ☠ Chaos | Teleport an einen freien Platz – und dort warten schon 4 Zombies (Gnadenregel). | – | ✓ |
| **Stromausfall bei Nacht** | 1.400 Pkt. | ☠ Chaos | Es wird 22 Uhr, dann gehen die Lampen in der Nähe aus. | – | Testwelt |
| **Flummi** | 1.400 Pkt. | ☠ Chaos | Drei Teleport-Sprünge hintereinander, alle 4 Sekunden. | – | ✓ |
| **Gewitter** | 1.500 Pkt. | ☠ Chaos | Gewitter mit Donner und Regen. | – | ✓ |
| **Notausgang** | 1.500 Pkt. | ♥ Hilfe | Die Figur springt 12–25 Felder weit an einen Platz ohne Zombies. Funktioniert auch, wenn es eng ist. | – | ✓ |
| **Nachtjagd** | 1.600 Pkt. | ☠ Chaos | Es wird 23 Uhr, dann suchen drei Zombies nach dir (Gnadenregel). | – | ✓ |
| **Zombie-Disco** | 1.600 Pkt. | ☠ Chaos | Licht aus, Fernseher und Radios an, die Zombies drumherum tragen Clownskostüme. | – | Testwelt |
| **Hitzewelle** | 1.800 Pkt. | ☠ Chaos | 40 °C für 10 Minuten – Durst und Schwitzen. | – | ✓ |
| **Blitzeinschlag** | 1.800 Pkt. | ☠ Chaos | Ein Blitz schlägt in der Nähe ein. | – | ✓ |
| **Wahnsinn** | 1.800 Pkt. | ☠ Chaos | Dichter Nebel, dann kommen Zombies, die dich suchen (Gnadenregel). | – | ✓ |
| **Feuer!** | 2.500 Pkt. | ☠ Chaos | Feuer 10–15 Felder entfernt, nie an dir oder in einem Gebäude. | – | ✓ |
| **Blizzard** | 3.000 Pkt. | ☠ Chaos | Schneesturm, die Temperatur fällt. | – | ✓ |
| **Weltuntergang** | 4.500 Pkt. | ☠ Chaos | Mitternacht, Gewitter, und dann tauchen nach und nach 6 Zombies um dich auf (Gnadenregel). | – | ✓ |

#### Show (2)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Lehrstunde** | 1.000 Pkt. | ♥ Hilfe | Erfahrung in einer Fähigkeit (Standard: Schreinern). | – | Testwelt |
| **Morgensport** | 1.000 Pkt. | ♥ Hilfe | Die Figur bekommt Erfahrung in Fitness. | – | Testwelt |

[↑ Inhalt](#inhalt)

### Project Zomboid Bits-Leiter

181 Effekte, davon 181 ab Werk an

#### Heilung (3)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Erste Hilfe** | 400 Bits | ♥ Hilfe | Blutungen stoppen, etwas Gesundheit. | ✓ | ✓ |
| **Feldchirurg** | 800 Bits | ♥ Hilfe | Alle Wunden verbunden, Brüche geschient, Kugeln entfernt. | ✓ | ✓ |
| **Rettungspaket** | 900 Bits | ♥ Hilfe | Erste Hilfe, alle Wunden verbunden, dann weniger Panik. | ✓ | ✓ |

#### Mutproben (13)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Pazifist** | 375 Bits | ☠ Chaos | Mutprobe: 60 s lang keinen Schlag. Geschafft: +20 Gesundheit und Wasser. Sonst Panik. | ✓ | ✓ |
| **Schleichmission** | 390 Bits | ☠ Chaos | Mutprobe: 90 s nicht rennen. Geschafft: Schokolade und Chips. Sonst Lärm. | ✓ | ✓ |
| **Kopfgeld** | 450 Bits | ☠ Chaos | Mutprobe: 5 Zombies in 60 s. Geschafft: Verbände und Tabletten. Sonst lockt Lärm Zombies an. | ✓ | ✓ |
| **Blutbad-Wette** | 900 Bits | ☠ Chaos | Mutprobe: 15 Zombies in 3 Minuten. Geschafft: Munition und Erste-Hilfe-Set. Sonst Lärm. | ✓ | ✓ |
| **Stille Nacht** | 950 Bits | ☠ Chaos | Es wird 23 Uhr, alle Lampen gehen aus, dann 90 s nicht rennen. Geschafft: Taschenlampe und Batterien. | ✓ | Testwelt |
| **Trainingslager** | 1.150 Bits | ☠ Chaos | Unendliche Ausdauer, 5 Zombies, Mutprobe: alle in 75 s. Geschafft: Lehrstunde Fitness obendrauf. | ✓ | Testwelt |
| **Spießrutenlauf** | 1.450 Bits | ☠ Chaos | 6 Zombies kommen von allen Seiten, dann die Mutprobe: 6 erledigen in 90 s. Geschafft: Erste-Hilfe-Set. | ✓ | ✓ |
| **Ring of Fire** | 2.750 Bits | ☠ Chaos | Ein Feuerkreis um dich, 2 Minuten. Innen sicher, draußen brennt es. Überleben! (nur draußen, nie an Gebäuden) | ✓ | ✓ |
| **Phönix** | 3.100 Bits | ☠ Chaos | Der Feldchirurg flickt dich zusammen, dann musst du 90 Sekunden im Feuerring überstehen. | ✓ | ✓ |
| **Der Ring schrumpft** | 3.250 Bits | ☠ Chaos | Feuerring mit Radius 10, der in 2,5 Minuten bis auf 3 Felder zusammenschrumpft. | ✓ | ✓ |
| **Höllenhitze** | 3.600 Bits | ☠ Chaos | 42 °C und ein Feuerring für 2 Minuten. | ✓ | ✓ |
| **Feuer und Eis** | 3.750 Bits | ☠ Chaos | Erst ein Blizzard, dann ein Feuerring. Wärmt wenigstens. | ✓ | ✓ |
| **Feuer-Arena** | 4.500 Bits | ☠ Chaos | Feuerring, 2 Minuten, und 6 Zombies kommen von außen durch die Flammen (Gnadenregel). | ✓ | ✓ |

#### Geschenke (46)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Verband vom Chat** | 100 Bits | ♥ Hilfe | Zwei Verbände mit deinem Namen. | ✓ | ✓ |
| **Chips-Pause** | 100 Bits | ♥ Hilfe | Zwei Tüten Chips mit deinem Namen. | ✓ | ✓ |
| **Hundefutter** | 100 Bits | ♥ Hilfe | Eine Dose Hundefutter. Besser als nichts. | ✓ | ✓ |
| **Schachtel Nägel** | 100 Bits | ♥ Hilfe | Eine Schachtel Nägel. | ✓ | ✓ |
| **Der Löffel** | 100 Bits | ♥ Hilfe | Ein Löffel mit deinem Namen. Als Waffe. Viel Glück. | ✓ | ✓ |
| **Klopapier-Regen** | 115 Bits | ♥ Hilfe | 15 Rollen Klopapier. Der wahre Schatz der Apokalypse. | ✓ | ✓ |
| **Schraubenzieher** | 120 Bits | ♥ Hilfe | Ein Schraubenzieher mit deinem Namen. | ✓ | ✓ |
| **Geldregen** | 130 Bits | ♥ Hilfe | 20 Geldbündel regnen herab. Wertlos, aber man fühlt sich reich. | ✓ | ✓ |
| **Notration** | 150 Bits | ♥ Hilfe | Eine Dose Essen mit deinem Namen. | ✓ | ✓ |
| **Batterien vom Chat** | 150 Bits | ♥ Hilfe | Drei Batterien mit deinem Namen. | ✓ | ✓ |
| **Hotdog-Packung** | 150 Bits | ♥ Hilfe | Eine Packung Würstchen mit deinem Namen. | ✓ | ✓ |
| **Sixpack** | 150 Bits | ♥ Hilfe | Ein Sixpack Bier. Trinken auf eigene Gefahr. | ✓ | ✓ |
| **Zwei Flaschen Wasser** | 150 Bits | ♥ Hilfe | Zwei volle Wasserflaschen mit deinem Namen. | ✓ | ✓ |
| **Schmerztabletten** | 150 Bits | ♥ Hilfe | Eine Packung Schmerztabletten. | ✓ | ✓ |
| **Obstregen** | 160 Bits | ♥ Hilfe | 10 Äpfel und Bananen regnen herab. Vitamine vom Chat. | ✓ | ✓ |
| **Es regnet Bratpfannen** | 170 Bits | ♥ Hilfe | 8 Bratpfannen fallen vom Himmel. Warum? Darum. | ✓ | ✓ |
| **Säge** | 175 Bits | ♥ Hilfe | Eine Säge mit deinem Namen. | ✓ | ✓ |
| **Steinzeit-Set** | 250 Bits | ♥ Hilfe | Ein selbstgebauter Speer, ein Stein und Stoffstreifen. | ✓ | ✓ |
| **Dosenregen** | 260 Bits | ♥ Hilfe | 12 Konservendosen regnen um dich herum. | ✓ | ✓ |
| **Taschenlampe vom Chat** | 300 Bits | ♥ Hilfe | Eine Taschenlampe mit deinem Namen. | ✓ | ✓ |
| **Angel-Set** | 300 Bits | ♥ Hilfe | Eine Angel und Köder. | ✓ | ✓ |
| **Platter Reifen** | 340 Bits | ☠ Chaos | Ein Reifen deines Autos (oder des nächsten) ist platt. | ✓ | Testwelt |
| **Munition** | 350 Bits | ♥ Hilfe | Eine Schachtel 9-mm-Patronen und eine Schachtel Schrot. | ✓ | ✓ |
| **Autoalarm** | 365 Bits | ☠ Chaos | Die Alarmanlage deines Autos (oder des nächsten) geht los (Gnadenregel). | ✓ | Testwelt |
| **Party-Regen** | 410 Bits | ☠ Chaos | Bier regnet vom Himmel, und alle Fernseher und Radios gehen laut an. | ✓ | Testwelt |
| **Volltanken** | 450 Bits | ♥ Hilfe | Der Tank deines Autos (oder des nächsten) wird voll. | ✓ | Testwelt |
| **Schläger mit Widmung** | 500 Bits | ♥ Hilfe | Ein Baseballschläger mit deinem Namen. | ✓ | ✓ |
| **Barrikaden-Set** | 500 Bits | ♥ Hilfe | Hammer, Nägel und drei Bretter. | ✓ | ✓ |
| **Benzinkanister** | 550 Bits | ♥ Hilfe | Ein voller Kanister. | ✓ | ✓ |
| **Rucksack mit Widmung** | 600 Bits | ♥ Hilfe | Ein großer Rucksack mit deinem Namen. | ✓ | ✓ |
| **Motorschaden** | 600 Bits | ☠ Chaos | Der Motor deines Autos (oder des nächsten) verliert 35 Punkte Zustand (nie unter 10). | ✓ | Testwelt |
| **Tank leer** | 675 Bits | ☠ Chaos | Der Tank deines Autos (oder des nächsten) ist leer. | ✓ | Testwelt |
| **Werkzeugkiste** | 700 Bits | ♥ Hilfe | Hammer, Säge und Nägel. | ✓ | ✓ |
| **Vorschlaghammer** | 700 Bits | ♥ Hilfe | Ein Vorschlaghammer mit deinem Namen – für Wände und Zombies. | ✓ | ✓ |
| **Autopech** | 700 Bits | ☠ Chaos | Erst ein platter Reifen, dann ist der Tank leer. | ✓ | Testwelt |
| **Molotow-Cocktails** | 700 Bits | ♥ Hilfe | Zwei Molotow-Cocktails und ein Feuerzeug. Werfen tut der Streamer selbst. | ✓ | ✓ |
| **Boxenstopp** | 760 Bits | ♥ Hilfe | Alle Teile deines Autos (oder des nächsten in 15 Feldern) sind wieder heil. | ✓ | Testwelt |
| **Militärrucksack** | 900 Bits | ♥ Hilfe | Ein großer Militärrucksack mit deinem Namen. | ✓ | ✓ |
| **Schlüsselbund** | 1.050 Bits | ♥ Hilfe | Schlüssel für bis zu 3 Autos in der Nähe. | ✓ | Testwelt |
| **Munitionsregen** | 1.125 Bits | ♥ Hilfe | 6 Schachteln Munition fallen um dich herum. | ✓ | ✓ |
| **Axt mit Widmung** | 1.200 Bits | ♥ Hilfe | Eine Axt mit deinem Namen. | ✓ | ✓ |
| **Sanitätsabwurf** | 1.250 Bits | ♥ Hilfe | Eine Kiste mit Erste-Hilfe-Set, Antibiotika, Schiene, Vitaminen und Alkoholtüchern landet in der Nähe. | ✓ | ✓ |
| **Versorgungsabwurf** | 1.500 Bits | ♥ Hilfe | Eine Kiste mit Essen, Wasser und Medizin liegt ein Stück entfernt. | ✓ | ✓ |
| **Katana** | 1.750 Bits | ♥ Hilfe | Ein Katana mit deinem Namen. Selten und stark. | ✓ | ✓ |
| **Militärabwurf** | 1.750 Bits | ♥ Hilfe | Rucksack, Schutzweste, Stiefel, Munition und Konserven landen in der Nähe. | ✓ | ✓ |
| **Fluchtwagen** | 2.500 Bits | ♥ Hilfe | Ein Auto mit etwas Benzin in der Nähe. | ✓ | ✓ |

#### Zombies (29)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Lärm machen** | 200 Bits | ☠ Chaos | Lauter Krach an der Figur lockt Zombies an. | ✓ | ✓ |
| **Skelett-Party** | 460 Bits | ☠ Chaos | Zombies in der Nähe werden zu Skeletten. | ✓ | Testwelt |
| **Alle sind Polizei** | 470 Bits | ☠ Chaos | Zombies in der Nähe tragen Polizeiuniform. | ✓ | Testwelt |
| **Besuch von hinten** | 500 Bits | ☠ Chaos | 3 Zombies hinter dir. | ✓ | ✓ |
| **Piñata-Zombies** | 560 Bits | ♥ Hilfe | 60 Sekunden lang lassen erledigte Zombies Süßes, Verbände oder Munition fallen. | ✓ | ✓ |
| **Strike!** | 590 Bits | ♥ Hilfe | Alle Zombies im Umkreis von 10 Feldern fallen um. | ✓ | ✓ |
| **Ablenkung** | 650 Bits | ♥ Hilfe | Lauter Lärm weit weg – Zombies ziehen ab. | ✓ | ✓ |
| **Sirenen-Lärm** | 650 Bits | ☠ Chaos | Lauter Alarm im großen Umkreis. | ✓ | ✓ |
| **Proviant-Zombies** | 675 Bits | ♥ Hilfe | 2 Minuten lang lassen erledigte Zombies Essen fallen. | ✓ | ✓ |
| **Schrei im Haus** | 700 Bits | ☠ Chaos | Krach aus dem nächsten Gebäude – dort warten Zombies. | ✓ | ✓ |
| **Zeitlupen-Zombies** | 790 Bits | ♥ Hilfe | 45 Sekunden lang schlurfen alle Zombies im Umkreis von 30 Feldern ganz langsam. | ✓ | ✓ |
| **Polizeistreife** | 800 Bits | ☠ Chaos | 4 Zombies in Polizeiuniform. | ✓ | ✓ |
| **Kriecher** | 850 Bits | ☠ Chaos | 3 kriechende Zombies am Boden in der Nähe. | ✓ | ✓ |
| **Weg hier** | 850 Bits | ♥ Hilfe | Zombies im Umkreis drehen ab und laufen weg. | ✓ | ✓ |
| **Die Toten wachen auf** | 900 Bits | ☠ Chaos | Sitzende Zombies in der Nähe – sie stehen gleich auf. | ✓ | ✓ |
| **Schwarmgeist** | 950 Bits | ☠ Chaos | 2 Minuten lang: Sieht dich ein Zombie, wissen es alle in der Nähe. | ✓ | ✓ |
| **Kleine Horde** | 1.100 Bits | ☠ Chaos | 8 Zombies hinter dir. | ✓ | ✓ |
| **Erstarrt!** | 1.100 Bits | ♥ Hilfe | 15 Sekunden lang stehen alle Zombies in der Nähe still. | ✓ | ✓ |
| **Sie riechen dich** | 1.150 Bits | ☠ Chaos | 60 Sekunden lang kommen alle Zombies in der Nähe gezielt auf dich zu. | ✓ | ✓ |
| **Clown-Parade** | 1.200 Bits | ☠ Chaos | 6 Zombies im Clown-Kostüm. | ✓ | ✓ |
| **Sie kommen alle** | 1.250 Bits | ☠ Chaos | Ein lauter Knall lockt Zombies von weit her, dann stehen fünf um dich herum (Gnadenregel). | ✓ | ✓ |
| **Ein Treffer reicht** | 1.300 Bits | ♥ Hilfe | 60 Sekunden lang fällt jeder Zombie nach einem Treffer. | ✓ | ✓ |
| **Zombie-Hydra** | 1.350 Bits | ☠ Chaos | 90 Sekunden lang kommt jeder erledigte Zombie als Klon zurück (höchstens 10). | ✓ | ✓ |
| **Sprinter** | 1.450 Bits | ☠ Chaos | 3 rennende Zombies hinter dir. | ✓ | ✓ |
| **Turbo-Zombies** | 1.550 Bits | ☠ Chaos | 30 Sekunden lang rennen alle Zombies im Umkreis von 25 Feldern (Gnadenregel). | ✓ | ✓ |
| **Zombie-Regen** | 1.600 Bits | ☠ Chaos | 8 Zombies tauchen über 20 Sekunden nach und nach um dich herum auf. | ✓ | ✓ |
| **Horde** | 2.000 Bits | ☠ Chaos | 10 Zombies von zwei Seiten. | ✓ | ✓ |
| **Hubschrauber** | 3.000 Bits | ☠ Chaos | Das Hubschrauber-Ereignis – zieht Zombies hinter sich her. | ✓ | ✓ |
| **Letzte Chance** | 5.000 Bits | ☠ Chaos | Statt Sofort-Tod: drei Wellen aus wechselnden Richtungen. Überleben ist möglich. | ✓ | ✓ |

#### Körper (57)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Heißhunger** | 100 Bits | ☠ Chaos | Der Hunger steigt. | ✓ | ✓ |
| **Tipps vom Chat** | 110 Bits | ♥ Hilfe | 30 Sekunden lang gibt die Figur kluge Spieltipps von sich. | ✓ | ✓ |
| **Schluck Wasser** | 120 Bits | ♥ Hilfe | Der Durst sinkt deutlich. | ✓ | ✓ |
| **Bleierne Müdigkeit** | 120 Bits | ☠ Chaos | Die Müdigkeit steigt. | ✓ | ✓ |
| **Neue Frisur** | 140 Bits | ☠ Chaos | Der Chat verpasst der Figur einen neuen Haarschnitt. | ✓ | Testwelt |
| **Niesanfall** | 150 Bits | ☠ Chaos | Die Figur niest sofort – laut. | ✓ | ✓ |
| **Hustenanfall** | 160 Bits | ☠ Chaos | 60 Sekunden Husten – lockt Zombies an. | ✓ | ✓ |
| **Durchatmen** | 175 Bits | ♥ Hilfe | Panik und Stress sinken. | ✓ | ✓ |
| **Durchsage** | 175 Bits | ☠ Chaos | Die Figur ruft laut „HIER BIN ICH!“. | ✓ | ✓ |
| **Schluckauf** | 185 Bits | ☠ Chaos | 45 Sekunden Schluckauf. Laut. Die Zombies hören mit. | ✓ | ✓ |
| **Schleichmodus** | 190 Bits | ☠ Chaos | 30 Sekunden Zwangs-Schleichen. | ✓ | ✓ |
| **Zigarettenpause** | 200 Bits | ♥ Hilfe | Nikotin-Entzug weg, weniger Stress. | ✓ | ✓ |
| **Uhr weg** | 200 Bits | ☠ Chaos | Die Uhr liegt auf dem Boden. | ✓ | Testwelt |
| **Trübsal** | 200 Bits | ☠ Chaos | Die Figur wird traurig und gelangweilt. | ✓ | ✓ |
| **Trockener Mund** | 200 Bits | ☠ Chaos | Die Figur hat plötzlich großen Durst. | ✓ | ✓ |
| **Mütze weg** | 200 Bits | ☠ Chaos | Mütze oder Helm liegt auf dem Boden. | ✓ | Testwelt |
| **Kaffee vom Chat** | 225 Bits | ♥ Hilfe | Die Müdigkeit sinkt. | ✓ | ✓ |
| **Butterfinger** | 225 Bits | ☠ Chaos | Die Waffe fällt aus der Hand. | ✓ | ✓ |
| **Hose runter** | 240 Bits | ☠ Chaos | Die Hose liegt auf dem Boden. | ✓ | Testwelt |
| **Trockene Klamotten** | 250 Bits | ♥ Hilfe | Nässe weg, weniger Unbehagen. | ✓ | ✓ |
| **Leere Batterie** | 250 Bits | ☠ Chaos | Die Taschenlampe ist leer. | ✓ | ✓ |
| **Handschuhe weg** | 250 Bits | ☠ Chaos | Die Handschuhe liegen auf dem Boden. | ✓ | Testwelt |
| **Satt und zufrieden** | 250 Bits | ♥ Hilfe | Hunger und Durst sinken. | ✓ | ✓ |
| **Gute-Laune-Paket** | 275 Bits | ♥ Hilfe | Traurigkeit und Langeweile sinken. | ✓ | ✓ |
| **Nasse Socken** | 275 Bits | ☠ Chaos | Nässe und Unbehagen steigen. | ✓ | ✓ |
| **Stolperfalle** | 300 Bits | ☠ Chaos | Die Figur stolpert (nicht, wenn Zombies direkt daneben sind). | ✓ | ✓ |
| **Betrunken** | 300 Bits | ☠ Chaos | Die Figur ist plötzlich betrunken. | ✓ | ✓ |
| **Langer Tag** | 300 Bits | ☠ Chaos | Hunger und Müdigkeit steigen. | ✓ | ✓ |
| **Schuhe weg** | 310 Bits | ☠ Chaos | Die Schuhe liegen auf dem Boden, daneben Glasscherben. | ✓ | Testwelt |
| **Schnaps vom Chat** | 325 Bits | ♥ Hilfe | Weniger Schmerz, aber leicht beschwipst. | ✓ | ✓ |
| **Kratzer** | 325 Bits | ☠ Chaos | Leichter Kratzer, nie infiziert. | ✓ | ✓ |
| **Butterfinger-Fluch** | 330 Bits | ☠ Chaos | 60 Sekunden lang rutscht die Waffe immer wieder aus der Hand (Gnadenregel). | ✓ | ✓ |
| **Adrenalin** | 350 Bits | ♥ Hilfe | Ausdauer voll, Panik sinkt. | ✓ | ✓ |
| **Stumpfe Klinge** | 350 Bits | ☠ Chaos | Die Waffe in der Hand verliert die Hälfte ihres Zustands. | ✓ | ✓ |
| **Kein Sprint** | 360 Bits | ☠ Chaos | 60 Sekunden kein Rennen und kein Springen. | ✓ | ✓ |
| **Panikattacke** | 375 Bits | ☠ Chaos | Panik und Stress auf Maximum. | ✓ | ✓ |
| **Zweiter Atem** | 375 Bits | ♥ Hilfe | 60 Sekunden unendliche Ausdauer. | ✓ | ✓ |
| **Kater** | 400 Bits | ☠ Chaos | Betrunken und leicht übel. | ✓ | ✓ |
| **Pümpel-Ritter** | 420 Bits | ☠ Chaos | 40 Sekunden nur mit Pümpel oder Nudelholz (Gnadenregel). | ✓ | ✓ |
| **Hausmittel** | 450 Bits | ♥ Hilfe | Erkältung weg, kein Niesen mehr. | ✓ | ✓ |
| **Erkältung** | 450 Bits | ☠ Chaos | Erkältung mit Niesen und Husten – jedes Niesen kann Zombies anlocken. | ✓ | ✓ |
| **Bratpfannen-Duell** | 480 Bits | ☠ Chaos | 45 Sekunden nur mit Bratpfanne. Danach ist die eigene Waffe zurück (Gnadenregel). | ✓ | ✓ |
| **Elefantenschritte** | 520 Bits | ☠ Chaos | 60 Sekunden lang ist jeder Schritt laut und lockt Zombies (Gnadenregel). | ✓ | ✓ |
| **Dauerschreien** | 525 Bits | ☠ Chaos | 30 Sekunden lang ruft die Figur immer wieder laut. | ✓ | ✓ |
| **Verdorbenes Essen** | 550 Bits | ☠ Chaos | Leichte Lebensmittelvergiftung (nie gefährlich). | ✓ | ✓ |
| **Wackelige Beine** | 550 Bits | ☠ Chaos | Die Figur stolpert dreimal hintereinander (nie mit Zombies direkt daneben). | ✓ | ✓ |
| **Schmied** | 625 Bits | ♥ Hilfe | Alle Waffen im Inventar werden repariert. | ✓ | ✓ |
| **Nur mit Löffel** | 640 Bits | ☠ Chaos | 30 Sekunden nur mit einem Löffel bewaffnet (Gnadenregel). | ✓ | ✓ |
| **Wucht** | 725 Bits | ♥ Hilfe | 60 Sekunden lang werfen deine Treffer Zombies um. | ✓ | ✓ |
| **Spiegelschaden** | 725 Bits | ☠ Chaos | 30 Sekunden lang trifft jeder deiner Treffer auch dich. | ✓ | ✓ |
| **Beweg dich oder blute** | 775 Bits | ☠ Chaos | 20 Sekunden lang kostet Stillstehen Leben. | ✓ | ✓ |
| **Rundum verbunden** | 950 Bits | ♥ Hilfe | Jede Wunde wird verbunden. | ✓ | ✓ |
| **Tarnkappe** | 1.225 Bits | ♥ Hilfe | 30 Sekunden sehen Zombies die Figur nicht. | ✓ | ✓ |
| **Fake-Biss** | 1.500 Bits | ☠ Chaos | Eine Bisswunde und Infektionsangst – nach ein paar Minuten: nur ein Kratzer. | ✓ | ✓ |
| **Unverwundbar** | 1.650 Bits | ♥ Hilfe | 20 Sekunden lang kann der Figur nichts passieren. | ✓ | ✓ |
| **Teufelspakt** | 2.100 Bits | ☠ Chaos | Erst 20 Sekunden unverwundbar, dann kommt 60 Sekunden lang jeder erledigte Zombie als Klon zurück. | ✓ | ✓ |
| **Sekundenschlaf** | 2.500 Bits | ☠ Chaos | Die Figur schläft kurz ein (nur ohne Zombies in der Nähe). | ✓ | ✓ |

#### Welt (31)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Lagerfeuer** | 210 Bits | ♥ Hilfe | Ein brennendes Lagerfeuer neben dir (nur draußen). | ✓ | Testwelt |
| **Fernseher an** | 210 Bits | ☠ Chaos | Alle Fernseher und Radios in der Nähe gehen laut an. | ✓ | Testwelt |
| **Scherbenmeer** | 235 Bits | ☠ Chaos | Bis zu 12 Felder um dich liegen voller Glasscherben (Gnadenregel). Schuhe an? | ✓ | Testwelt |
| **Licht aus** | 290 Bits | ☠ Chaos | Lampen in der Nähe gehen aus. | ✓ | Testwelt |
| **Zurückspulen** | 340 Bits | ☠ Chaos | Merkt sich deinen Platz. In 30 Sekunden wirst du dorthin zurückgezogen, egal wo du bist. | ✓ | ✓ |
| **Guten Morgen** | 400 Bits | ♥ Hilfe | Die Uhr springt auf 8 Uhr, die Müdigkeit sinkt. | ✓ | ✓ |
| **Tür auf** | 425 Bits | ☠ Chaos | Türen und Fenster in der Nähe gehen auf. | ✓ | Testwelt |
| **Feuerwerk** | 440 Bits | ♥ Hilfe | 6 Raketen knallen 20 Felder entfernt. Die Zombies schauen hin und gehen weg von dir. | ✓ | ✓ |
| **Scherben** | 475 Bits | ☠ Chaos | Fenster in der Nähe zerbrechen – laut, und die Basis ist offen. | ✓ | Testwelt |
| **Aufgeschlossen** | 525 Bits | ♥ Hilfe | Türen im Umkreis sind aufgeschlossen. | ✓ | Testwelt |
| **Teleport-Unfall** | 575 Bits | ☠ Chaos | Die Figur springt 6–15 Felder weit an einen freien Platz. Nie in ein fremdes Haus (Gnadenregel). | ✓ | ✓ |
| **Mitternacht** | 600 Bits | ☠ Chaos | Die Uhr springt auf 0 Uhr. | ✓ | ✓ |
| **Zeitreise** | 610 Bits | ☠ Chaos | Die Uhr springt auf 3 Uhr nachts, und in 25 Sekunden zieht es dich an diesen Platz zurück. | ✓ | ✓ |
| **Zaubertrick** | 690 Bits | ☠ Chaos | Ta-da! Die Figur verschwindet und taucht woanders auf, die Zombies drumherum sind plötzlich Skelette. | ✓ | Testwelt |
| **Schönwetter** | 750 Bits | ♥ Hilfe | Sturm, Regen und Nebel enden. | ✓ | ✓ |
| **Dichter Nebel** | 750 Bits | ☠ Chaos | Dichter Nebel für 5 Minuten. | ✓ | ✓ |
| **Falscher Notausgang** | 820 Bits | ☠ Chaos | Teleport an einen freien Platz – und dort warten schon 4 Zombies (Gnadenregel). | ✓ | ✓ |
| **Alarmanlage** | 825 Bits | ☠ Chaos | Die Alarmanlage des nächsten Hauses geht los. | ✓ | Testwelt |
| **Stromausfall bei Nacht** | 850 Bits | ☠ Chaos | Es wird 22 Uhr, dann gehen die Lampen in der Nähe aus. | ✓ | Testwelt |
| **Flummi** | 875 Bits | ☠ Chaos | Drei Teleport-Sprünge hintereinander, alle 4 Sekunden. | ✓ | ✓ |
| **Notausgang** | 975 Bits | ♥ Hilfe | Die Figur springt 12–25 Felder weit an einen Platz ohne Zombies. Funktioniert auch, wenn es eng ist. | ✓ | ✓ |
| **Tageslicht** | 1.000 Bits | ♥ Hilfe | Die Uhr springt auf 8 Uhr morgens. | ✓ | ✓ |
| **Gewitter** | 1.000 Bits | ☠ Chaos | Gewitter mit Donner und Regen. | ✓ | ✓ |
| **Nachtjagd** | 1.000 Bits | ☠ Chaos | Es wird 23 Uhr, dann suchen drei Zombies nach dir (Gnadenregel). | ✓ | ✓ |
| **Zombie-Disco** | 1.020 Bits | ☠ Chaos | Licht aus, Fernseher und Radios an, die Zombies drumherum tragen Clownskostüme. | ✓ | Testwelt |
| **Wahnsinn** | 1.100 Bits | ☠ Chaos | Dichter Nebel, dann kommen Zombies, die dich suchen (Gnadenregel). | ✓ | ✓ |
| **Hitzewelle** | 1.300 Bits | ☠ Chaos | 40 °C für 10 Minuten – Durst und Schwitzen. | ✓ | ✓ |
| **Blitzeinschlag** | 1.400 Bits | ☠ Chaos | Ein Blitz schlägt in der Nähe ein. | ✓ | ✓ |
| **Feuer!** | 1.750 Bits | ☠ Chaos | Feuer 10–15 Felder entfernt, nie an dir oder in einem Gebäude. | ✓ | ✓ |
| **Blizzard** | 2.250 Bits | ☠ Chaos | Schneesturm, die Temperatur fällt. | ✓ | ✓ |
| **Weltuntergang** | 3.900 Bits | ☠ Chaos | Mitternacht, Gewitter, und dann tauchen nach und nach 6 Zombies um dich auf (Gnadenregel). | ✓ | ✓ |

#### Show (2)

| Effekt | Preis | Art | Was passiert | An | Stream-Check |
| --- | --- | --- | --- | --- | --- |
| **Morgensport** | 600 Bits | ♥ Hilfe | Die Figur bekommt Erfahrung in Fitness. | ✓ | Testwelt |
| **Lehrstunde** | 900 Bits | ♥ Hilfe | Erfahrung in einer Fähigkeit (Standard: Schreinern). | ✓ | Testwelt |

[↑ Inhalt](#inhalt)

### Project Zomboid Hardcore (nur auf Wunsch, nur Bits)

Aus, bis du Hardcore einschaltest. Nur für Bits, ab Werk mindestens 5.000 Bits, mit Countdown im Overlay und Abbrechen-Knopf für dich.

| Effekt | Preis | Art | Was passiert |
| --- | --- | --- | --- |
| **Echter Biss** | 10.000 Bits | ☠ Chaos | Ein echter, infizierter Biss. Die Figur hat noch Spieltage. |
| **Todesurteil** | 25.000 Bits | ☠ Chaos | Die Figur stirbt sofort. Der Spielstand bleibt, eine neue Figur beginnt. |

[↑ Inhalt](#inhalt)

## Counter-Strike 2

Wird als simulierte Eingabe über AutoHotkey ins aktive CS2-Fenster geschickt. Effekte mit „live“ warten auf eine laufende Runde.

### Counter-Strike 2 Kanalpunkte

24 Effekte, davon 21 ab Werk an

| Effekt | Preis | Stärke | Was passiert | An |
| --- | --- | --- | --- | --- |
| **ChaosCore entdeckt dich** | 50 Pkt. | klein | Der Streamer schaut automatisch kurz nach oben. (live) | ✓ |
| **Shift-Polizei** | 100 Pkt. | klein | 5 Sekunden nur langsam gehen. (live) | ✓ |
| **Zufällige Crosshair-Farbe** | 100 Pkt. | klein | Das Crosshair wechselt für 15 Sekunden die Farbe. (live) | – |
| **Waffe abwerfen** | 100 Pkt. | klein | Aktuelle Waffe fallen lassen. (live) | – |
| **Feuerpause** | 150 Pkt. | klein | 3 Sekunden nicht schießen (linke Maustaste gesperrt). (live) | ✓ |
| **Eigene Flashbang** | 150 Pkt. | klein | Die Blendgranate wird automatisch geworfen (falls vorhanden). (live) | ✓ |
| **Waffe inspizieren** | 150 Pkt. | klein | Die Waffe wird inspiziert. (live) | – |
| **Sprung-Spam** | 150 Pkt. | klein | Ca. 3 Sekunden Sprung-Spam. (live) | ✓ |
| **Ducken-Spam** | 200 Pkt. | klein | Ca. 3 Sekunden Ducken-Spam. (live) | ✓ |
| **Scoreboard-Sicht** | 200 Pkt. | klein | 4 Sekunden Scoreboard eingeblendet (verdeckt einen Teil der Sicht). (live) | ✓ |
| **Clip das!** | 2.000 Pkt. | klein | Speichert die letzten Sekunden als Clip und Highlight. Kein Clip möglich? Du bekommst deine Punkte zurück. | ✓ |
| **Knife Time** | 200 Pkt. | mittel | 5 Sekunden Messerpflicht. (live) | ✓ |
| **Kein Zoom** | 250 Pkt. | mittel | 15 Sekunden nicht zoomen (Rechtsklick gesperrt). (live) | ✓ |
| **Fadenkreuz riesig** | 250 Pkt. | mittel | 15 Sekunden ein riesiges Fadenkreuz. (live) | ✓ |
| **Utility-Steuer** | 300 Pkt. | mittel | Die nächste Granate im Inventar wird automatisch geworfen. (live) | ✓ |
| **Crosshair unsichtbar** | 300 Pkt. | mittel | 20 Sekunden ohne Crosshair. (live) | ✓ |
| **Routenwechsel** | 350 Pkt. | mittel | Der Streamer wechselt seine Route (wenn die Lage es zulässt). (live) | ✓ |
| **Bewegungssperre** | 350 Pkt. | mittel | 5 Sekunden keine Bewegung (WASD gesperrt). (live) | ✓ |
| **WASD invertiert** | 400 Pkt. | mittel | 20 Sekunden invertierte Steuerung. (live) | ✓ |
| **Kauf-Sperre** | 400 Pkt. | stark | Kaufmenü ca. 25 Sekunden gesperrt (deckt meist die nächste Kaufphase ab, aber kein exaktes Runden-Timing). | ✓ |
| **Waffensteuer** | 450 Pkt. | stark | Primärwaffe abwerfen und bis Rundenende nicht aufheben. (live) | ✓ |
| **Maus invertiert** | 450 Pkt. | stark | 10 Sekunden invertierte Maus (hoch/runter vertauscht). (live) | ✓ |
| **Pistol Only** | 500 Pkt. | stark | Bis zum Rundenende nur Pistole. (live) | ✓ |
| **ChaosCore-Fluch** | 600 Pkt. | stark | Das Schicksalsrad wählt eine zufällige Challenge. (live) | ✓ |

[↑ Inhalt](#inhalt)

### Counter-Strike 2 Bits-Momente

10 Effekte, davon 6 ab Werk an

| Moment | Bits | Was passiert | An |
| --- | --- | --- | --- |
| **Goldener Kill** | 100 | Dein nächster Kill wird dir gewidmet - golden im Overlay und im Chat. | ✓ |
| **Bits-Sprung-Spam** | 100 | Ca. 3 Sekunden Sprung-Spam (ausgelöst durch Bits). | – |
| **Rundentaufe** | 150 | Die nächste Runde trägt deinen Namen - groß im Overlay. | ✓ |
| **Goldener Rahmen** | 200 | Eine Minute lang ein goldener Rahmen um den Stream, mit deinem Namen. | ✓ |
| **Fluch der Runde: Nur Pistole** | 300 | Bis Rundenende nur die Pistole - genau dieser Fluch, kein Zufall. | ✓ |
| **Bits-Feuerpause** | 300 | 3 Sekunden nicht schießen (ausgelöst durch Bits). | – |
| **Boss-Runde** | 500 | Premium: riesiges Fadenkreuz und kein Zielfernrohr bis Rundenende - dein Name in Gold. | ✓ |
| **Bits-Fadenkreuz riesig** | 500 | 15 Sekunden ein riesiges Fadenkreuz (ausgelöst durch Bits). | – |
| **Chaos-Parlament** | 800 | Premium: der Chat stimmt 30 Sekunden lang über drei Effekte ab, der Gewinner läuft. | ✓ |
| **Bits-Fluch** | 1.000 | Alt (vor 2.0): startet die erste passende Challenge aus dem Fluch-Pool. | – |

[↑ Inhalt](#inhalt)

---

Zurück zur [README](../README.de.md).
