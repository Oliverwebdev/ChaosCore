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
   Dashboard unter Einstellungen → Spiele → **Deine Spiele**. Project Zomboid anhaken.
2. **Mod installieren:** Einrichtung Schritt 4 oder Dashboard → Project Zomboid → **Mod installieren**.
   ChaosCore kopiert die Mod nach `Zomboid\mods\ChaosCore`. Liegt dein Zomboid-Ordner woanders,
   trag ihn im Dashboard ein.
3. **Im Spiel aktivieren:** Hauptmenü → **Mods** → „ChaosCore“ einschalten. Beim Spielstand ebenfalls
   (neues Spiel: im Mod-Schritt; bestehender Spielstand: „Laden“ → Mods).
4. **Spiel wechseln:** oben im Dashboard Project Zomboid auswählen. ChaosCore erstattet wartende
   Effekte, löscht die CS2-Belohnungen auf Twitch und legt die Zomboid-Belohnungen an.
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

Jeder Zomboid-Effekt hat eine Richtung: **♥ Hilfe** oder **☠ Chaos**. Jeden Effekt gibt es für Kanalpunkte
**und** für Bits: 25 Hilfe- und 35 Chaos-Effekte, dazu zwei Hardcore-Stufen nur für Bits. Dashboard →
Effekte → **Hilfe und Chaos**:

| Vorgabe | Kanalpunkte | Bits |
| --- | --- | --- |
| Beides für alle (Standard ab 2.5) | Kern-Effekte beider Richtungen an | alle an |
| Kanalpunkte helfen, Bits schaden | ♥ Kern-Effekte an, ☠ aus | ♥ aus, ☠ alle an |
| Kanalpunkte schaden, Bits helfen | ♥ aus, ☠ Kern-Effekte an | ♥ alle an, ☠ aus |

Bestehende Installationen behalten ihre bisherige Vorgabe.

**Kern-Effekte** (Abzeichen „Kern“) sind die 10 Hilfe- und 10 Chaos-Effekte, die eine Vorgabe für
Kanalpunkte einschaltet. Grund: Twitch erlaubt höchstens 50 Belohnungen pro Kanal, und ausgeschaltete
Belohnungen anderer Spiele zählen mit. Weitere Effekte schaltest du einzeln dazu; die Karte
**Twitch-Plätze** zeigt, wie viele Plätze belegt und frei sind. Bits-Stufen liegen nur in ChaosCore und
haben keine Grenze. Hardcore schaltet keine Vorgabe ein.

**Übersicht:** Unter Effekte und Bits stehen nur die eingeschalteten Effekte als Karten. Die ausgeschalteten
liegen je Richtung in einer zugeklappten **Schublade** („34 weitere Chaos-Effekte – ausgeschaltet“) als
kurze Zeilen mit Schalter, Preis und Bearbeiten. Suche und die Filter „Aus“ / „Eigene“ klappen sie
automatisch auf.

**Welcher Bits-Effekt kommt?** Ohne Zufall, in dieser Reihenfolge:
1. Steht in der Nachricht ein Kurzcode, kommt genau dieser Effekt (`Cheer100 #verband`). Diese Schreibweise zeigen
   Zuschauer-Seite, Overlay, `!effekt` und der Simulator, denn viele Effekte kosten gleich viel. Gibt es den Code
   nicht, ist der Effekt aus oder pausiert oder reicht der Betrag nicht, läuft **kein** anderer Effekt: Die Bits
   stehen dann als offener Fall unter Bits → Guthaben, und du entscheidest. Eine Rückzahlung von Bits gibt es bei
   Twitch nicht.
2. Nennt die Cheer-Nachricht einen Effekt beim Namen und reicht der Betrag, kommt genau der
   (`Cheer2000 Taschenlampe vom Chat` → Taschenlampe, auch wenn 2.000 Bits für mehr reichen würden).
   `!effekt Name` im Chat zeigt Preis und die genaue Eingabe.
3. Sonst die höchste erreichte Stufe der gewünschten Richtung: „hilfe“/„help“/„rettung“ → Hilfe,
   „chaos“/„zombies“ → Chaos. Ohne Stichwort gilt die Bits-Richtung der Vorgabe (bei „Beides für alle“: Chaos).
4. Gibt es in dieser Richtung keine erreichbare Stufe, die höchste erreichte überhaupt.

## Was die Effekte tun

Die Effekte sind in der Effekte-Ansicht nach Richtung gruppiert, jede Karte sagt in einem Satz, was im Spiel
passiert. Bausteine der Mod (ab Mod 1.2):

| Baustein | Was er kann |
| --- | --- |
| Gegenstand | schenken mit Zuschauernamen („Zuschauer123s Axt“), Alternativen je Spielversion |
| Wert ändern | bis zu zwei Werte: Hunger, Durst, Müdigkeit, Panik, Stress, Schmerz, Ausdauer, Nässe, Rausch, Übelkeit, Nikotin-Entzug … (Krankheitswerte nie über 40 %) |
| Erste Hilfe / Feldchirurg | Blutung stoppen; Feldchirurg verbindet alle Wunden, schient Brüche, entfernt Kugeln |
| Krankheit | Erkältung (Niesen, Husten), Niesanfall, Fake-Biss (Bisswunde **ohne** Infektion, nach Minuten Entwarnung), Heilung |
| Lärm | lockt Zombies an, mit echtem Spiel-Sound; „Ablenkung“ macht den Lärm weit weg |
| Zombies | hinter dir, um dich herum, von zwei Seiten, im nächsten Gebäude; Kriecher, sitzend, Outfits (Polizei, Clown …) |
| Uhrzeit / Wetter | Mitternacht, Tageslicht; Gewitter, Blizzard, Regen, Nebel, Hitzewelle, Kälte, Blitz, Schönwetter (zeitlich begrenzt) |
| Missgeschick | Waffe fällt, Stolpern, Batterie leer, stumpfe Klinge, Sekundenschlaf, lauter Ruf |
| Welt | Hubschrauber-Ereignis, Feuer in sicherem Abstand, Fluchtwagen, Versorgungsabwurf, Lehrstunde (Erfahrung) |
| Letzte Chance | statt Sofort-Tod: Panik, dann Wellen aus wechselnden Richtungen – überlebbar |
| Hardcore | echter Biss oder Tod – nur mit deinem Ja (siehe unten) |

Ab Mod 1.4.0 kommen vier weitere Bausteine dazu (35 neue Effekte, alle für Kanalpunkte und Bits):

| Baustein | Was er kann |
| --- | --- |
| Zombies beeinflussen | erstarren, weglaufen, ein Treffer reicht, Proviant-Zombies (helfen); Schwarmgeist, „Sie riechen dich“, Zombie-Hydra (Klone, höchstens 10), Zombie-Regen, Skelett- und Polizei-Party (Chaos) |
| Die Figur | Zweiter Atem, Wucht, Waffen reparieren, alles verbinden, Tipps vom Chat (helfen); Spiegelschaden, Beweg dich oder blute, Dauerschreien, Husten, kein Sprint, Schleichzwang, Schuhe/Hose weg, neue Frisur (Chaos) |
| Umgebung | Türen aufschließen, Lagerfeuer (helfen); Fernseher an, Fenster zerbrechen, Türen auf, Licht aus, Alarmanlage (Chaos) |
| Fahrzeug | Schlüsselbund (helfen); platter Reifen, Tank leer (Chaos) |
| Zombies (neu) | „Sprinter“: gerufene Zombies rennen |

Alle neuen Chaos-Effekte laufen über Gnadenregel und Zombie-Obergrenze; ihre Spieltexte gibt es auf Deutsch
und Englisch. Mit einer älteren Mod blendet ChaosCore sie aus, bis die Mod aktualisiert ist. Einige Ideen
stammen aus der Chaos Mod für Project Zomboid von clixff (MIT-Lizenz).

Ab Mod 1.6.0 kommen 17 Effekte dazu, für Kanalpunkte (ab Werk aus, wegen der 50 Twitch-Plätze) und für Bits
(ab Werk an). Die meisten sind Zusammenstellungen der vorhandenen Bausteine, Ideen nach der öffentlichen
Effektliste der Chaos Mod. Hilfe: Batterien, Chips-Pause, Hundefutter, Vorschlaghammer, Barrikaden-Set,
Volltanken, Rettungspaket (Erste Hilfe → alles verbinden → weniger Panik), Guten Morgen (8 Uhr → weniger
müde). Chaos: Wackelige Beine (dreimal stolpern), Wahnsinn (Nebel → suchende Zombies), Handschuhe weg, Uhr weg,
Motorschaden (nie unter 10 Zustand), Betrunken, Autopech (Reifen → Tank), Stromausfall bei Nacht, Sie kommen
alle (Knall → fünf Zombies). Neu in der Mod sind dafür nur vier Arten: Volltanken, Motorschaden, Handschuhe und
Uhr ablegen.

Eine zweite Runde bringt 23 weitere Effekte, ebenfalls Kanalpunkte ab Werk aus und Bits an. Hilfe:
Schraubenzieher, Säge, Schachtel Nägel, Hotdog-Packung, Sixpack, zwei Flaschen Wasser, Schmerztabletten,
Angel-Set, Steinzeit-Set, Katana, Der Löffel, Militärrucksack, Molotow-Cocktails (werfen tut der Streamer),
Munition, Sanitätsabwurf, Militärabwurf, Morgensport (Fitness-Erfahrung), Satt und zufrieden. Chaos: Trübsal,
Trockener Mund, Mütze weg, Langer Tag, Nachtjagd (23 Uhr → drei suchende Zombies). Neu in der Mod ist nur „Mütze
ablegen“. Bewusst nicht nachgebaut: NPCs und Tiere, Teleports, Explosionen, Bildfilter, Eigenschaften
(Traits), Gegenstände wegnehmen, Fähigkeitsstufen verlieren und alles, was dauerhaft den Spielstand umbaut.

**Ab Mod 1.7.0: die verrückte Runde (49 Effekte).** Wieder für Kanalpunkte ab Werk aus und für Bits an
(Zufallseffekte nur Kanalpunkte). Neu in der Mod sind vier Bausteine und 13 Arten:

| Baustein | Was er kann |
| --- | --- |
| Feuerring (eigene Idee) | Ein Kreis aus Feuer um die Figur für einstellbar 30 s bis 10 Min., Radius 4–12. Nur draußen, nie näher als 2 Felder an einem Gebäude (sonst Erstattung). Innen bleibt es sicher: Feuer, das nach innen oder über den Ring hinaus springt, wird jede Sekunde gelöscht. Optional schrumpft der Ring bis auf 3 Felder, optional kommen Zombies von außen durchs Feuer. Am Ende (und beim Not-Aus) geht alles aus, wer durchhält, bekommt „Feuerring überlebt!“. |
| Mutprobe (eigene Idee) | Ziel in der Zeit: X Zombies erledigen, die ganze Zeit keinen Schlag (Pazifist) oder nicht rennen (Schleichmission). Geschafft: Belohnung mit Spendernamen und/oder Gesundheit. Nicht geschafft: Lärm (mit Gnadenregel zum Zeitpunkt der Strafe), Panik oder nichts. Fortschritt steht alle 15 s an der Figur. |
| Versetzen | Sprung 5–40 Felder an einen freien Platz (gleiche Etage, drinnen nur im selben Haus, draußen nur draußen), „Notausgang“ an einen Platz ohne Zombies, oder Zurückspulen: nach X Sekunden zurück an den gemerkten Platz. Nie im Auto. |
| Gegenstandsregen | 1–30 Gegenstände fallen nach und nach um die Figur (Dosen, Bratpfannen, Klopapier, Geld, Munition …). |
| Neue Arten | Figur: Tarnkappe, Unverwundbar, Leihwaffe (Bratpfanne, Löffel, Pümpel – danach ist die eigene Waffe zurück), Butterfinger-Fluch, Elefantenschritte. Zombies: Piñata, Zeitlupe, Strike (alle fallen um), Turbo (Tempo danach wieder laut Spieleinstellung). Umgebung: Feuerwerk (lockt Zombies weg), Scherbenmeer. Fahrzeug: Boxenstopp, Autoalarm. |

Die Effekte: Ring of Fire, Der Ring schrumpft, Feuer-Arena, Feuer und Eis, Phönix, Höllenhitze, Kopfgeld,
Blutbad-Wette, Pazifist, Schleichmission, Spießrutenlauf, Trainingslager, Stille Nacht, Teleport-Unfall,
Zurückspulen, Flummi, Notausgang, Zaubertrick, Zeitreise, Dosenregen, Es regnet Bratpfannen, Klopapier-Regen,
Geldregen, Munitionsregen, Obstregen, Party-Regen, Tarnkappe, Unverwundbar, Bratpfannen-Duell, Nur mit Löffel,
Pümpel-Ritter, Butterfinger-Fluch, Elefantenschritte, Schluckauf, Piñata-Zombies, Zeitlupen-Zombies, Strike!,
Turbo-Zombies, Zombie-Disco, Feuerwerk, Scherbenmeer, Autoalarm, Boxenstopp, Weltuntergang, Teufelspakt,
Chaos-Roulette, Glückstüte, Gottesurteil, Falscher Notausgang. Feuerring und Mutproben stehen in der Bibliothek
in einer eigenen Reihe „Mutproben“. Radius, Dauer, Ziel, Belohnung und Strafe stellst du im Effekt-Editor ein.
Teleport, Zurückspulen und Gegenstandsregen sind Ideen nach der Chaos Mod; Feuerring und Mutprobe sind eigene
Erfindungen. Der Stream-Check räumt alles davon wieder ab (Feuer, Gegenstände, Platz vor dem Sprung, laufende
Zeiteffekte); nur Scherben bleiben liegen und laufen darum im echten Spielstand nicht mit.

Außerhalb von Hardcore tötet nichts direkt und nichts infiziert wirklich. Gnadenregel und Zombie-Obergrenze
gelten für alle Chaos-Bausteine.

**Schonung ausschalten (schwerer):** Einstellungen → Project Zomboid → „Schonung (Gnadenregel)“. Aus heißt:
Chaos-Effekte kommen auch bei wenig Leben und vielen Zombies in der Nähe – die Figur kann dadurch sterben.
Die Zombie-Obergrenze bleibt. Beim Stream-Check ist die Schonung immer aus (die Figur ist dort geschützt),
damit jeder Effekt wirklich geprüft wird.

**Effekte bearbeiten (Baukasten):** Effekte → „Bearbeiten“. Bei Zomboid wählst du statt Tasten:

- **Form:** ein Baustein, eine **Kombi** (bis 5 Bausteine nacheinander, mit Wartezeit – z. B. Mitternacht →
  Gewitter → Horde), **Zufall** (2–8 Bausteine mit Gewicht, nur Kanalpunkte – Bits wählen nie zufällig) oder
  **Schutzengel** (der nächste Chaos-Effekt in X Minuten prallt ab).
- **Stärke:** sanft / normal / heftig – ein Regler für alle Werte (auch direkt auf der Karte).
- **Bedingungen:** nur nachts, tagsüber, draußen, drinnen oder ab einem Mindest-Leben. Passt es nicht, gibt
  es die Punkte zurück, mit Grund im Overlay.
- Alle Werte der Bausteine mit Grenzen, die ChaosCore prüft.

Ausprobieren: Effekte → **Zuschauer simulieren** (bei Bits auch mit Cheer-Nachricht).

Neue Effekte aus einer Idee: Einstellungen → Project Zomboid → **Neuer Effekt aus deiner Idee** (braucht
einen verbundenen KI-Assistenten). Die KI wählt nur einen der Bausteine und Werte innerhalb der Grenzen;
du siehst den Vorschlag, bevor er gespeichert wird.

## Stream-Check vor dem Stream

Effekte → **Stream-Check**: löst alle eingeschalteten Effekte (Kanalpunkte und/oder Bits) nacheinander im
Spiel aus und zeigt bei jedem ✔ (wirkt, mit Rückmeldung der Mod), ⚠ (von einer Schutzregel verhindert –
z. B. Zombie-Obergrenze, das ist kein Fehler) oder ✖ (Problem: Gegenstand fehlt, Mod zu alt, keine Antwort).
Erst Hilfe, dann Chaos. Am Ende setzt ChaosCore zeitlich begrenzte Effekte (Nebel, Hitze, Wellen) zurück.

**Schutz (ab Mod 1.3.1):** Während des Checks ist die Figur unverwundbar. Zombies eines Prüfschritts sind
2,5 Sekunden zu sehen und verschwinden dann wieder (so wächst keine Horde, und die Zombie-Obergrenze blockiert
nichts). Am Ende entfernt die Mod alles, was der Check geschickt hat – Zombies, Geschenke, Versorgungsabwurf,
Fahrzeug, Feuer – und setzt Hunger, Durst, Müdigkeit, Panik usw., die Uhrzeit und das Leben auf den Stand vor
dem Check. Neue Wunden heilen; Wunden und eine echte Infektion von vorher bleiben. Der Not-Aus beendet den
Schutz nicht. Stürzt ChaosCore ab, endet der Schutz nach der geschätzten Check-Dauer von selbst, und ein
Spielstand, in dem er noch aktiv war, startet ohne ihn. Mit einer älteren Mod läuft der Check ohne Schutz
(Hinweis im Dashboard) – dann am besten in einem **Test-Spielstand**. Zählt nicht in die Statistik, ändert
nichts auf Twitch, Hardcore wird nie mitgeprüft. Bei Lärm-Effekten steht in der Rückmeldung, welcher Sound
lief (`"sound":"…"`) – steht dort `false`, kennt deine Spielversion keinen der Sound-Namen; im Editor
andere Namen eintragen.

**Teststand je Effekt (ab Mod 1.5.0):** Das Ergebnis jedes Effekts bleibt gemerkt, auch nach einem Neustart
(aufklappbar unter „Teststand aller Effekte“). Ändert sich ein Effekt, gilt er wieder als offen. „Nur offene“
prüft nur ungetestete, geänderte und fehlerhafte Effekte. Siehst du im Spiel selbst, ob etwas wirkt, markiere
es mit ✔ oder ✖. **Fehlerhafte pausieren:** ChaosCore lehnt diese Effekte ab, Kanalpunkte-Belohnungen werden auf
Twitch pausiert (sichtbar, aber nicht einlösbar); „Alle wieder freigeben“ hebt das auf.

**Wo prüfen?** *Eigene Testwelt*: eine neue Welt anlegen (z. B. „ChaosCore-Test“), laden und merken; ist eine
andere Welt geladen, startet der Check nicht. *Bestehender Spielstand*: nur mit Schutz. Zusätzlich zum Schutz
oben setzt die Mod dann auch Waffenzustand, Batterien, fallengelassene Gegenstände, Schlaf und Wetter (Sturm,
Regen) zurück; Lärm, Schreie und der Hubschrauber locken während des Checks keine echten Zombies an.

## Simulator, Spieler-HUD und Auto-Pause (ab Mod 1.5.0)

- **Simulator** (Effekte → Ausprobieren): spielt einen erfundenen Spielverlauf ab, damit du Overlay, HUD und
  Effekte ohne laufendes Spiel einrichten kannst. Echte Einlösungen werden in der Zeit erstattet; nach einem
  Neustart ist er immer aus.
- **Spieler-HUD** (Overlay → Spieler-HUD): Leben, Waffe, Zustände, Wunden je Körperteil, Infektion, auf Wunsch
  Wetter und Uhrzeit. Pro Feld „Immer“, „Bei Bedarf“ oder „Nie“. Die Mod schickt diese Werte nur, solange das
  HUD eingeschaltet ist. `!figur` und `!akte` zeigen Charakterkarte und Überlebensakte.
- **Auto-Pause:** Ist das Spiel nicht bereit (kein Spielstand, Figur tot, Spiel weg), pausiert ChaosCore nach
  einer Wartezeit die eigenen Belohnungen auf Twitch und gibt sie wieder frei, sobald alles läuft.

## Hardcore

Effekte → **Hardcore**: ab Werk aus. Eingeschaltet (mit Bestätigung) gibt es zwei Bits-Stufen: **Echter
Biss** (10.000 Bits, infiziert – die Figur hat noch Spieltage) und **Todesurteil** (25.000 Bits, sofort).
Schutz: nur Bits, Mindestpreis (Standard 5.000), Countdown im Overlay (Standard 15 s), Abbrechen per Knopf
im Dashboard (Standard 1× pro Stream – die Bits bleiben dann Guthaben). Der Spielstand bleibt; nach einem Tod
startest du mit einer neuen Figur. Die Mod führt Hardcore nur aus, wenn ChaosCore es ausdrücklich freigibt.

## Statistik

Statistik → **Überleben mit Chat**, umschaltbar zwischen diesem Stream und der Season:

- **Hilfe gegen Chaos:** wie oft der Chat geholfen und wie oft er Chaos geschickt hat.
- **Geschenke**, **Zombies geschickt / erledigt**, deine **Kills**, **Letzte Chance** überlebt,
  **Tode** (davon durch Chaos: Tod bis 90 Sekunden nach einem Chaos-Effekt), **längstes Überleben**,
  wie oft die **Gnadenregel** dich geschont hat.
- Ranglisten: **Helfer**, **Großzügigste**, **Chaosstifter**, **Zombie-Lieferanten**, **Hat dich erwischt**.

Simulationen und der Stream-Check zählen nie. Die Werte kommen aus den Quittungen der Mod und ihrem Herzschlag
(ab Mod 1.1.0 – nach einem Update „Neu installieren“). „Zurücksetzen“ leert den Stream, in der Season-Ansicht die Season.

**Was deine Figur erlebt** (ab Mod 1.3.0), umschaltbar zwischen dieser Figur, diesem Stream und der Season:

- **Unterwegs:** Strecke zu Fuß und im Fahrzeug (1 Feld ≈ 1 m; Sprünge beim Laden zählen nicht), Schlaf in
  Spielstunden, Überlebenszeit.
- **Kampf:** Kills, Schüsse, Nahkampf-Schläge, Treffer und Trefferquote.
- **Wunden:** gekratzt, Schnittwunden, gebissen, angeschossen, Knochenbrüche, Verbrennungen, eingesteckter
  Schaden. Wunden, die ChaosCore selbst schickt (Kratzer-Effekt, Scheinbiss, Hardcore), zählen nicht mit.
- **Fortschritt:** Erfahrungspunkte und Stufenaufstiege.
- **Letzte Figur:** Stirbt die Figur, steht dort ihr Nachruf (Überlebenszeit, Strecke, Kills, Bisse, wer sie
  erwischt hat); die nächste Figur beginnt bei null.

Die Mod zählt dafür im Spiel mit (Datei `CCTrack.lua`); was eine Spielversion nicht kennt, bleibt 0.
**Zurücksetzen nach Belieben:** „Diese Ansicht zurücksetzen“ leert genau die gewählte Ansicht (Figur samt
Nachruf, dieser Stream oder Season), „Alles zurücksetzen“ alle drei. Gezählt wird danach einfach weiter.

## Momente statt Einzeleffekte

- **Szenen:** Im Effekt-Editor unter „Szene“ bekommt ein Effekt eine **Vorwarnung** (bis 30 s Countdown im
  Overlay, im Chat und als Nachricht über deiner Figur), danach den Effekt selbst, eine **Nachwirkung** (ein
  anderer Effekt nach einer Pause) und ein **Aufräumen**, das immer läuft – auch nach Überspringen, Tod oder
  Fehler, nur nicht nach dem Not-Aus. Überspringst du in der Warnung, gibt es die Punkte zurück.
- **Helfer gegen Chaos** (Community → Community-Ziel, ab Werk aus): Jeder gelaufene Hilfe-Effekt zählt einen
  Punkt für die Helfer, jeder Chaos-Effekt einen für das Chaos – Kanalpunkte und Bits zählen gleich. Haben die
  Helfer genug gesammelt, wird der nächste Chaos-Effekt eine Stufe sanfter (z. B. 3 statt 5 Zombies). Hardcore
  wird nie abgeschwächt.
- **Überlebens-Chronik:** ChaosCore merkt sich für jede Figur, wer geholfen und wer geschadet hat. Nach jedem
  vollen Spieltag erscheint über der Figur eine Zeile wie „Tag 2 überlebt · ♥ Anna 3, Ben 2 · ☠ Kai 2“; dazu
  auf Knopfdruck (Statistik → Was deine Figur erlebt) und wenn jemand `!chronik` in den Chat schreibt (einmal pro
  Minute). Eine neue Figur beginnt eine neue Chronik.
- **Spenderspuren:** Geschenke tragen den Namen des Zuschauers („Annas Verband“), ab Mod 1.4.1 auch der
  Versorgungsabwurf („Annas Vorräte“). Im Effekt-Editor heißt das Feld „Name“, `{user}` wird durch den
  Zuschauernamen ersetzt (höchstens 25 Zeichen, ohne Steuerzeichen).
- **Gegenstände mit Geschichte (ab Mod 1.6.0):** Ein gewidmeter Gegenstand zählt, wie viele Zombies mit ihm
  fallen. Bei 10, 25, 50, 100 … und wenn er zerbricht, erscheint eine Zeile im Overlay und im Chat („Annas Axt
  fiel nach 41 Zombies. Danke, Anna.“). Der Zähler steckt im Gegenstand selbst und überlebt Speichern und Laden.
  Abschalten unter Community → Legenden.
- **Lagebild:** ruhig, angespannt oder kritisch aus festen Regeln (Leben, Zombies in der Nähe, Blutung,
  Infektion, Panik, Schmerz, wie schnell das Leben fällt). In kritischer Lage zeigt das Effekt-Banner nur Hilfe.
  Optional: eigenes Overlay-Fenster, Chatzeile, **Rettungsaufruf** (ab Werk aus) und ein von der KI formulierter Lage-Satz (experimentell, ab Werk aus).
- **Rettungsaufruf:** In kritischer Lage läuft ein Countdown, in dem Zuschauer Hilfe einlösen. Ab Werk reicht **eine**
  Hilfe, damit ein einzelner Zuschauer ohne Bits retten kann. ChaosCore ruft nur auf, wenn eine Hilfe gerade
  wirklich einlösbar ist, und verlangt nie mehr, als erreichbar ist. Die Rettung läuft vor allen wartenden
  Effekten, auch vor Bits (umstellbar), und gilt nur für diese Figur. Als überstanden zählt eine Krise erst, wenn die
  Figur nach 30 Sekunden Spielzeit lebt und die Lage 15 Sekunden stabil war; pro Zuschauer zählt sie einmal.
- **Auto-Lebendig** (Einstellungen → Automatik): Löst nach einer Ruhezeit selbst einen Effekt aus deiner Auswahl aus,
  immer als „ChaosCore“. Die Karte sagt, worauf es gerade wartet. Zuschauer haben immer Vorrang.
- **Legenden:** Zuschauer verdienen Titel aus dem, was im Spiel passiert ist (Lebensretter, Nemesis,
  Stammgast, Schutzengel, Chaosstifter, Gönner). Im Chat mit `!legende`.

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
  Kann die installierte Mod einen Baustein noch nicht, lehnt ChaosCore den Effekt mit genau diesem Hinweis ab.
- **Spiel hängt kurz:** ChaosCore wartet auf die Quittung, solange der Herzschlag der Mod kommt (bis 60 s).
  Fehlt der Herzschlag 10 s, gibt es die Punkte zurück. Kommt die Quittung später doch, steht das im Protokoll.
- **ChaosCore abgestürzt:** Beim nächsten Start klärt ChaosCore offene Befehle über die Quittungsdatei: Lief ein
  Effekt noch im Spiel, wird die Einlösung als erledigt markiert, sonst erstattet.
- **Gegenstand fehlt:** Der Systemcheck (ChaosCore & PC → Programm & PC) meldet fehlende Gegenstände.
  Die betroffenen Effekte geben dann die Punkte zurück.

## Ehrlicher Stand

Die Mod ist gegen die Spielfunktionen von Build 42.21 geschrieben und automatisch gegen nachgebaute
Spielfunktionen getestet. Die Bausteine ab Mod 1.2 (Wetter, Uhrzeit, Krankheit, Missgeschicke, Feuer, Fahrzeug,
Abwurf, Hardcore) und die Sound-Namen sind im echten Spiel noch nicht geprüft – dafür ist der Stream-Check da.
Szenen, Helfer gegen Chaos, die Chronik und der Name am Versorgungsabwurf sind nur gegen den nachgebauten Spielzustand
getestet; die Prüfpunkte stehen im Ingame-Testplan.
Bitte zuerst im Test-Spielstand ausprobieren.
