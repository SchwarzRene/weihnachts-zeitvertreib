# Bauplan: Schneekönig (Arbeitstitel)

Ein Aufbau- und Straßenspiel im Browser, inspiriert von Serien wie Snowfall: Du fängst mit ein paar Scheinen in der Tasche an, entscheidest, wie du daraus mehr machst, und baust ein Imperium auf. Anfangs rennst du selbst, später delegierst du an Leute, die für dich laufen. Endlos, allein oder mit bis zu 20 Leuten in einer Stadt.

Ton: Krimi-Drama mit trockenem Humor, comichafte Grafik. Erfundene Orte, Personen und Banden. Alle Figuren sind Erwachsene. Handelsware heißt „Schnee“ (Koks) und bleibt abstrakt: keine Herstellungsanleitungen, Mengen, Rezepte oder Chemie. Keine Konsum-Belohnung. Gewalt ohne Blut.

## Aussehen (geht älteren Stilangaben vor)

**Südkalifornien, 80er, später Nachmittag.** Ein Wohnviertel, in dem man aufgewachsen ist und in dem etwas nicht stimmt. Erwachsen, bewohnt, etwas verwittert. **Nicht**: Spielzeug, Bauernhofspiel, Bonbonfarben, dicke runde Kanten, glänzendes Plastik.

- **Häuser:** eingeschossige Bungalows (Craftsman): breites, flach geneigtes Satteldach mit weitem Überstand und einzelnen grauen oder braunen Schindeln, Gaube mit Fensterband, tiefe überdachte Veranda mit kräftigen, nach oben schmaleren Pfeilern auf Ziegelsockeln, zwei, drei Stufen, Schiebefenster mit Vorhängen, Fliegengittertür, sichtbare Sparren. Holzverkleidung oder Putz in Salbei, Creme, Staubblau, Ocker, verblichenem Rosa. Jedes Haus hat Spuren: Sofa oder Gartenstühle auf der Veranda, Hantelbank, Kakteen, Bananenstauden, Schlauch, Satellitenschüssel, Fenstergitter, geflickte Schindeln.
- **Grundstücke:** Rasen mit trockenen Stellen, Betonweg zur Tür, Einfahrt mit parkendem Auto, Briefkasten am Gehweg, niedrige Zäune: Bretter (auch verblichenes Orange), Maschendraht, Lochsteine.
- **Straße:** warmer grauer Asphalt mit Teerfugen, helle Gehwege aus Betonplatten, abgesenkte Bordsteine, Strommasten mit Leitungen, sehr hohe dünne Palmen in Reihen, einzelne dunkle große Bäume, Mülltonnen, Einkaufswagen.
- **Geschäftsstraßen:** flache Ziegel- und Putzbauten, Schnapsladen, Waschsalon, Autowerkstatt, Imbiss, Pfandhaus, Neonröhren, Wandbilder, Gitter. Reiche Gegend: spanischer Stil und Moderne auf dem Hügel mit Pool.
- **Licht:** tiefe goldene Sonne von links, lange weiche Schatten nach rechts, warme Lichter, leicht bläuliche Schatten. Farben gedeckt mit wenigen kräftigen Akzenten.
- **Dichte:** wie im dritten Vorbild: Natur und Kleinkram überall, nichts ist leer, aber jedes Teil gut lesbar.
- **Figuren:** erwachsene Proportionen (etwa 5 Köpfe hoch), ernste Gesichter, Kleidung der 80er: Raglanshirt, Jeans, Trainingsjacke, Goldkette, Rucksack, Kappe, Sonnenbrille.

### Pixelkunst (gilt für alles, was in der Welt zu sehen ist)

Die Welt oben, aber als **Pixelkunst** wie im fünften Vorbild: klare Pixel, dunkler farbiger Umriss, 3 bis 5 Farbstufen je Material, viel Kleinkram, Laub aus Büscheln. Keine Weichzeichnung, keine Verläufe, keine halbtransparenten Kanten.

- **Raster:** 1 Kunstpixel = 2 Weltpixel, 1 Feld = **24x24 Kunstpixel**. Alle Bilder in Kunstpixeln, `massstab: 0.5` (Bildpixel je Weltpixel). Nie gedreht, nie krumm skaliert; Fahrzeuge in 8 Richtungen oder 3 Ansichten statt Drehung.
- **Farben:** nur aus `kunst/palette.json`. Umriss: dunkelste Stufe des Materials oder `umriss`, nie reines Schwarz.
- **Licht** von links oben, Schatten nach rechts unten als einfarbige Fläche (`umriss[0]`, 35 % deckend, harte Kante).
- **Figuren:** 24 breit, 40 hoch je Bild, Figur etwa 30 Pixel hoch. Wenig Detail, aber sofort unterscheidbar an Umriss, Haaren, Kopfbedeckung und einer Hauptfarbe. `figuren.json`: `{ "breite": 24, "hoehe": 40, "ankerX": 12, "ankerY": 37, "massstab": 0.5, "spalten": 9, "animationen": { "gehen": [0,6], "stehen": [6,1], "zielen": [7,1], "liegen": [8,1] }, ... }`.
- **Portraits:** 64x64 Pixelkunst, in den Menüs scharf vergrößert (`image-rendering: pixelated`).
- **Bühne:** Welt in Kunstpixeln zeichnen und mit ganzzahligem Faktor vergrößern, `imageSmoothingEnabled = false`. Der Boden folgt demselben Raster und derselben Palette. Schrift, Namen und Menüs bleiben scharf in voller Auflösung.
- **Menüs** bleiben im jetzigen Stil, Symbole passend.

## Spielgefühl

1. **Laufen und reden.** Man klickt Leute auf der Straße an, sieht ihre Werte (Sterne) und heuert sie an: Dealer, Kämpfer, Läufer, Arbeiter.
2. **Kreislauf.** Beim Kontakt am Hafen Schnee holen -> an Dealer verteilen -> sie verkaufen im Viertel -> Schulden persönlich eintreiben. Bargeld und Ware trägt man bei sich und kann ausgeraubt werden; im Versteck ist sie sicher.
3. **Delegieren.** Läufer bekommen eine Runde (Stationen), kassieren und verteilen allein. Sie können überfallen werden, also gibt man ihnen eine Waffe oder Begleitschutz.
4. **Druck.** Räuber, Rivalenbanden, Fahndung und Razzien. Gegenmittel: Waffen, Bestechung von Polizei, Militär, Politik.
5. **Wachsen.** Importwege ausbauen (zu Fuß, Boot, Flugzeug), Viertel erobern, ins Ausland (Karte `plantage`) reisen und dort produzieren.
6. **Menschen.** Leute werden mit Erfahrung besser und wollen mehr Geld. Wer schlecht behandelt wird, haut mit der Kasse ab oder verrät dich.
7. **Zusammen.** Reden geht nur in der Nähe. Wer jemand Entfernten erreichen will, muss hingehen oder einen Boten schicken, der unterwegs erschossen werden kann. Klans, Drohungen, Verrat, Straßenkämpfe, Gebiete der anderen übernehmen.

## Geld verdienen: deine Entscheidung (geht allem anderen vor)

Start: 200 $, keine Waffe, ein kleiner Unterschlupf und ein Verkäufer am Hafen, der jedem verkauft, der zahlt. Die Kernfrage des Spiels: **Was mache ich mit meinem Geld?**

| Weg | Risiko | Ertrag |
| --- | --- | --- |
| **Arbeiten** im Laden (`laden`): eine Schicht dauert 40 s, man ist so lange dort, kann mit schneller Bedienung Trinkgeld verdienen | keins | klein, sicher |
| **Schnee** kaufen und über Leute verkaufen | Räuber, Rivalen, Polizei | mittel bis groß, wächst mit |
| **Börse** (`boerse`): Kurse mit echten Kerzencharts, Kauf, Verkauf, später Hebel | mittel bis hoch | mittel bis groß |
| **Kasino** (`kasino`): Roulette, Blackjack, Automat, mit Hausvorteil | hoch | schnell viel oder nichts |

**Geschäfte (Deals):** Etwa alle 3 Minuten bietet jemand ein begrenztes Geschäft an (große Lieferung billig, Exklusivrecht für ein Viertel, Waffenkiste, Schutz durch einen Beamten). Es läuft eine Versteigerung von 60 s, der Höchstbietende bekommt es. Im Mehrspieler ist es für alle im Raum dasselbe Geschäft: Wer mehr Geld hat, schnappt es den anderen weg. Allein bieten Vipern und Krone mit.

Waffen muss man kaufen (oder bei der Polizei rauben). Ohne Waffe kann man nur weglaufen oder zahlen.

## Grundprinzip: eine Handlung, zwei Wege (geht allem anderen vor)

Es gibt wenige **Grundhandlungen**. Jede kann der Spieler **selbst** tun (hingehen, antippen) oder **jemanden schicken** (derselbe Befehl, ausgeführt von einer eigenen Figur). Es gelten dieselben Regeln, Preise und Gefahren.

| Handlung | Beispiel | Befehl dahinter |
| --- | --- | --- |
| `kaufen` | Ware, Waffen | `wareKaufen`, `waffeKaufen` |
| `bringen` | Ware, Geld, Waffe zu Person oder Ort | `wareGeben`, `lagern`, `waffeGeben`, `lagerBringen` |
| `holen` | Schulden, Ware | `einsammeln`, `entnehmen`, `lagerHolen` |
| `bezahlen` | Lohn, Schmiergeld, Informant, Radio | `lohn`, `bestechen`, `informant`, `senderBieten` |
| `reden` | fragen, anheuern, Nachricht, drohen | `fragen`, `anheuern`, `botschaft`, `drohen` |
| `verkaufen` | in einem Viertel | Auftrag `verkaufen` |
| `beschuetzen` | Person, Ort, Gebäude | Auftrag `bewachen` |
| `angreifen` | Person, Viertel, Ort | `angreifen`, `ueberfallen` |
| `beobachten` | Person, Ort | Auftrag `verfolgen` |

**Technisch:** `imperium.ausfuehren(figur, schritt)` mit `schritt = { handlung, ziel: { figur | ort | platz | viertel }, was?, menge?, betrag?, text? }` ist die eine Stelle, die eine Handlung ausführt, egal wer handelt. Ein Auftrag ist eine Liste davon:

`auftrag { figur, auftrag: { typ: 'liste', schritte: [schritt, ...], wiederholen: false|true, danach: 'zurueck'|'warten'|'folgen' } }`

Die Figur geht zum ersten Ziel, führt aus, geht zum nächsten. `runde`, `zahlrunde` und `bote` sind nur noch fertige Listen, kein eigener Code. Was die Figur dafür braucht (Bargeld, Ware), muss sie bei sich haben; fehlt es, holt sie es zuerst aus dem Versteck, wenn der Spieler das erlaubt hat (`ausKasse: true`).

**Bedienung (muss mit höchstens 3 Tippern gehen):**

1. **Eigene Person antippen** -> Menü mit den Handlungen als große Knöpfe mit Symbol.
2. **Handlung wählen** -> Ziel antippen, in der Welt, auf der Karte oder in einer kurzen Liste mit Vorschlägen.
3. Menge ist sinnvoll vorbelegt -> **Los**. Mit **+ Schritt** hängt man die nächste Handlung an, mit **Wiederholen** wird eine Runde daraus.

Umgekehrt geht es auch: Fremde Person oder Ort antippen -> Handlung wählen -> **Selbst machen** oder **Jemanden schicken** (Liste der freien Leute, der Geeignetste zuerst). Oben im Menü steht in einem Satz, was die Person gerade tut („Rico bringt 20 Ware zu Mira, dann zurück“), mit **Stopp**.

`moeglich(id)` liefert deshalb für jeden Eintrag zusätzlich `handlung` und `schickbar: bool`, und `imperium.handlungenFuer(figurId) -> [{ handlung, text, ziele: [{ id, text, vorschlag }], gesperrt? }]` das Menü einer eigenen Person.

### Tiefe ohne Bedienaufwand

Komplex wird das Spiel dadurch, dass Systeme aufeinander wirken, **nicht** durch mehr Knöpfe. Für jedes Modul gilt:

- Keine neue Bedienart. Alles läuft über die Grundhandlungen und `moeglich()`. Eine neue Funktion ist ein neues Ziel oder ein neuer Eintrag, kein neuer Bildschirm, wenn es irgend geht.
- Jedes Ding (Feld, Lager, Laden, Person, Laster) zeigt beim Antippen dasselbe Muster: ein Satz zum Zustand, höchstens drei Bedarfsanzeigen, höchstens vier Knöpfe, der Rest hinter „Mehr“.
- Alles Wiederkehrende kann man abgeben: Eine zuständige Person (`zustaendig {ziel, figur}`) hält den Bedarf selbst in Ordnung, so gut sie es kann und solange Geld da ist.
- Sinnvolle Vorgaben: Wer nichts einstellt, spielt trotzdem vernünftig.

Beispiel Feld: **Wasser, Arbeiter, Wachen** als drei Anzeigen. Wasser sinkt mit der Zeit (Regen hilft, Bewässerung macht es seltener nötig), ohne Wasser wächst es langsamer. Arbeiter fehlen: Ernte bleibt stehen. Wachen fehlen: Überfälle gelingen leichter, viele Wachen fallen aber aus der Luft auf. Mit einem Verwalter kümmert sich jemand darum, ein unehrlicher zweigt etwas ab.

## Sauberes Geld, Häuser und Ansehen

**Zwei Töpfe:** `konto.geld`/`konto.lagerGeld` ist Bargeld (heiß, kann geraubt und beschlagnahmt werden), `konto.bank` ist sauberes Geld (sicher). Lohn aus dem Laden, Börse, Mieten: Bank. Schnee: Bargeld. Das Kasino nimmt beides und zahlt auf die Bank aus.

**Geldwäsche** bleibt ein abstrakter Spielwert, ohne echte Methoden: Jedes Geschäft wäscht pro Tag automatisch Bargeld aus dem Versteck bis zu seiner Grenze, abzüglich 15 %. Viel ungewaschenes Bargeld (über 5.000 $) oder mehr Waschen als die Grenze (`waschen` mit `eilig`) erhöht die Fahndung und kann eine Steuerprüfung auslösen.

**Bauen** auf festen Bauplätzen, die über die Viertel verteilt sind (Preis nach Wohlstand):

| `art` | Bild | Wirkung |
| --- | --- | --- |
| `wohnhaus` | `haus_a`/`haus_b` | Miete, kleine sichere Einnahme |
| `laden` | `laden_a`/`laden_b` | Einnahme, wäscht wenig |
| `hotel` | `hotel` | hohe Einnahme, wäscht viel, teuer |
| `spielplatz` | `spielplatz` | keine Einnahme, Ansehen im Viertel |
| `schule` | `schule` | keine Einnahme, viel Ansehen |

Stufen 1 bis 3. `konto.ansehen` (0..100) senkt den Anstieg der Fahndung, macht Polizei und Politik billiger und lässt Bewohner vor Razzien warnen. Schießereien und Handel neben Schule oder Spielplatz kosten viel Ansehen; Dealer verkaufen dort nicht. Gebäude können von Rivalen beschädigt werden (Einnahme steht still, bis repariert ist) und lassen sich bewachen. Kinder kommen nicht als Figuren vor.

- `spiel/stadt/welt.js`: `KARTEN[k].bauplaetze: [{ id: 'b1', x, y, viertel, felder: [5,4] }]`, 16 in `stadt`, Anker wie bei Gebäuden, ringsum begehbar. Bauplätze sind immer Hindernis (leer: Zaun mit Schild).
- `Imperium.bauten`: Map bauplatzId -> `{ art, stufe, besitzer: 'ich'|'vipern'|'krone'|<Spielername>, schaden: 0..1, fertigIn: Sekunden }`. Befehle: `bauen {platz, art}`, `ausbauen {platz}`, `reparieren {platz}`, `verkaufen {platz}`, `waschen {betrag, eilig}`. Bauplatz-IDs gehen auch in `moeglich()`. Im Mehrspieler laufen sie über `gebietRaus/gebietRein` mit der ID `bau:<id>`.
- `spiel/anzeige/buehne.js`: `szene.bauten` (dieselbe Map) zeichnet leer, `baustelle` oder fertig, Stufe an Fähnchen oder Größe sichtbar; `ortBei` liefert auch Bauplatz-IDs.
- Neue Bilder: `hotel` (5x4), `schule` (5x4), `spielplatz` (5x3), `baustelle` (5x4), `bauplatz` (5x4, leer mit Zaun und Schild).
- Neue Zieltypen: `gebaut`, `gewaschen`, `ansehen`. Neue Wirkungen: `ansehen`, `bank`. Neue Bedingung: `abAnsehen`.

## Geldboten und das Leben auf der Straße

**Zahlrunde:** Am Anfang bringt man jedem sein Geld selbst. Später bekommt ein Läufer den Auftrag `{ typ: 'zahlrunde', stationen: [{ figur, betrag, zweck: 'lohn'|'schmiergeld'|'informant'|'sender' }], wiederholen: Tage|0 }`. Das Bargeld gibt man ihm persönlich mit, er trägt es sichtbar als Koffer, geht wirklich zu jeder Person, wartet, wenn sie nicht da ist, zahlt, bringt mit, was sie zu erzählen hat (Informationen kommen erst mit ihm an), kommt zurück und rechnet ab.

- Unterwegs kann er überfallen, von Rivalen oder **Mitspielern** erschossen, von der Polizei kontrolliert oder selbst schwach werden (Loyalität gegen Summe im Koffer). Wer ihn ausraubt, bekommt den Rest des Geldes und sieht, bei wem er schon war: Das verrät Kontakte.
- Wird er nicht fertig, erfährt man das nicht sofort. Er kommt einfach nicht zurück. Wer nicht bezahlt wurde, ist verärgert, bis man es klärt.
- Schutz: Begleiter, Waffe, wechselnde Wege (`verteilt: true`), kleinere Summen, mehrere Boten. Wer immer dieselbe Runde zur selben Zeit läuft, wird leichter ausgespäht: Rivalen lernen Routen, Mitspieler können ihn beobachten und verfolgen (`auftrag {typ:'verfolgen', figur}` für eigene Leute).
- Im Mehrspieler sieht man bei fremden Figuren nur, was man sehen kann (Aussehen, Koffer, Waffe, Richtung), nie Auftrag, Ziel oder Summe. `sicht()` überträgt diese deshalb nicht.

**Normale Leute** haben einen Tagesablauf: Wohnung, Arbeit, Markt, Kirche, Strand, abends Klub. Manche gehören zusammen (`haushalt`: Paare, Geschwister, Großeltern, Nachbarn; nur Erwachsene). Sie sind keine Kulisse:

- Bei Schüssen fliehen sie, gehen in Deckung oder rufen die Polizei. Sie merken sich, wen sie gesehen haben, und können Zeugen sein (Beziehung und Angst entscheiden, ob sie reden).
- Sie können verletzt werden (setzen sich hin, dann kommt ein Krankenwagen; keine Darstellung von Wunden). Wer mit hohem Tempo überfahren wird, kann sterben. Das kostet den Schuldigen sehr viel Ansehen, der Haushalt spricht nicht mehr mit ihm, die Hitze springt. Gezielt angreifen geht seit dem 24.12. auch (Wunsch des Nutzers, siehe `doku/FEEDBACK.md`), mit denselben schweren Folgen.
- Hilfe (`helfen {figur}`) kostet Zeit am Tatort und bringt Ansehen.
- Ist es im Viertel oft gefährlich, bleiben sie abends zu Hause und ziehen weg: weniger Kundschaft, weniger Miete.

## Eine volle Stadt: Bewohner, Tag und Nacht (`spiel/stadt/bewohner.js`)

Die Stadt hat **1.000 Einwohner** mit Namen, Aussehen, Wohnung, Arbeit, Vorlieben und Tagesablauf, dazu wird der Vorrat nie leer: Wer wegzieht, eingestellt wird oder verschwindet, wird nach einigen Tagen durch Zugezogene ersetzt. (Alles Erwachsene; Schule und Spielplatz bleiben Gebäude.)

- **Für alle im Raum gleich:** Person Nr. n entsteht nur aus Saat und Nummer, ihr Aufenthalt aus der gemeinsamen Uhr. Nichts davon wird übertragen, nur Abweichungen (eingestellt von wem, verletzt, weggezogen) stehen knapp unter `reich:leute` mit Sammelzustand. Stellt ein Spieler jemanden ein, ist die Person für andere vergeben.
- **Nur in der Nähe echt:** Alle 1.000 laufen als billige Rechnung mit (Ort laut Plan, kein Bild pro Person und Tick). Im Umkreis des Bildschirms werden sie zu Figuren: tags 40 bis 70, auf Handys weniger, nie plötzlich im Bild auftauchend (sie kommen aus Türen, Bussen, Seitenstraßen).
- **Aussehen aus Baukasten:** Hautton, Frisur, Haarfarbe, Kopfbedeckung, Oberteil, Hose oder Rock, Farben, Zubehör. Tausende Kombinationen aus wenigen Lagen, übertragen als kurzer Text. Die 28 festen Aussehen bleiben für Hauptfiguren und Uniformen.
- **Uhr:** gemeinsam im Raum (echte Zeit und Saat), damit für alle gleichzeitig Nacht ist. Ein Spieltag dauert **8 Minuten** (`TAG = 480`): Morgen, Tag, Abend, Nacht mit sichtbarem Licht, Laternen, Neon und erleuchteten Fenstern.
- **Tageslauf:** morgens Bus und Arbeit, mittags Imbiss, nachmittags Markt, Strand und Park, abends Restaurant, Kino und Klub, nachts schlafen (Fenster dunkel, Straßen leer, nur Nachtschwärmer, Taxis und Streifen). Wochenende voller. Läden haben Öffnungszeiten.
- **Orte mit Betrieb:** Klub, Restaurant, Imbiss (`diner`), Bar, Kirche, Kino, Strand. Man sieht die Schlange vor dem Klub und die Gäste, drinnen zählt eine Zahl.
- **Viele Lokale:** mindestens 3 Klubs, 5 Bars, 5 Restaurants und 3 Imbisse, über die Viertel verteilt, jedes mit eigenem Namen, Besitzer, Publikum und Preisniveau (Nobelklub in `villen`, Kellerklub am `hafen`, Eckkneipe in der `siedlung` ...). Format in `karte.lokale`: `[{ id, art: 'klub'|'bar'|'restaurant'|'diner', name, viertel, x, y, klasse: 'einfach'|'mittel'|'nobel', bild }]`; `id` des ersten je Art bleibt `klub`, `bar`, `restaurant`, `diner`, weitere heißen `klub_2` usw. und stehen ebenso in `orte` und `gaesteplaetze`. Man kann mehrere beliefern, Rivalen und Mitspieler auch: Jeder Wirt hat nur einen Hauptlieferanten.
- **Wirte als Großabnehmer:** Besitzer von Klub, Bar und Restaurant sind Personen mit Namen und eigenem Willen. Man vereinbart Lieferungen (`beliefern {ort, menge, preis}`, einmalig oder täglich). Verkauft wird, wenn wirklich Gäste da sind: nachts und am Wochenende viel, mittags kaum. Der Wirt will Anteil, Schutz und Verlässlichkeit, wechselt zu besseren Lieferanten und kann reden. Eigener Klub: kein Anteil, dafür eigenes Risiko. Zu viel in einem Klub bringt Razzien und vertreibt Gäste.
- **Schüsse hört man.** Wer in Hörweite ist, bemerkt sie: draußen etwa 500 px, durch Wände 250, nachts weiter (Stille), neben lautem Klub weniger. Nachbarn wachen auf, Licht geht an, je nach Furcht, Beziehung und Ansehen ruft jemand die Polizei, schweigt oder erzählt es weiter (`spiel/leute/spitzel.js`, `spiel/leute/kreise.js`). In leeren Gegenden hört es niemand. Ein seltener teurer Schalldämpfer senkt die Reichweite.
- **Kundschaft kommt aus der Menge:** `spiel/handel/markt.js` nimmt die Zahl der Bewohner im Viertel zur jeweiligen Stunde als Grundlage; ein Dealer steht nachts besser vor dem Klub als im Wohngebiet.
- **Größe des Reichs:** Eigene Leute bis 40 als echte Figuren im eigenen Haus und eigenen Gebäuden; darüber hinaus **Mannschaften**: Ein Vorarbeiter führt bis zu 25 einfache Leute als Gruppe (eine Zeile im Menü, sichtbar als wechselnde Gesichter vor Ort). So sind mehrere Hundert Leute je Spieler möglich, ohne dass Menü, Netz oder Rechner leiden.

Schnittstelle: `export class Bewohner { constructor(imperium, stand); tick(dt); neuerTag(); stand(); nahe(x, y, r) -> Personen; anzahl(viertel|ort, zeit); gaeste(ort); hoeren(x, y, laut) -> { gehoert, zeugen }; person(nr); befehl(typ, daten); moeglich(ziel) }`

## Kreise des Vertrauens und Verrat

Alle eigenen Leute stehen in einem von vier Kreisen um den Spieler:

| Kreis | Wer | Weiß | Verrat |
| --- | --- | --- | --- |
| 4 Rand | neu angeheuert, Tagelöhner | nur seine eigene Aufgabe | häufig |
| 3 Leute | bewährt | seine Kontakte, sein Viertel | ab und zu |
| 2 Vertraute | lange dabei, geprüft | Lager, Routen, wen du bezahlst | selten |
| 1 Innerer Kreis | höchstens 4 | alles: Versteck, Kasse, Pläne | sehr selten, aber verheerend |

- **Nie null:** Auch im inneren Kreis bleibt ein Rest. Je näher jemand ist, desto unwahrscheinlicher ist Verrat und desto größer der Schaden, denn er kann nur verraten, was er **weiß** (er war dort, hat es getragen, wurde eingeweiht).
- **Aufstieg** befiehlt man (`naeherHolen {figur}`, `wegschieben {figur}`), Zeit und gemeinsame Taten machen es sinnvoll. Wer zu früh hereingeholt wird, ist nicht treuer, weiß nur mehr. Wegschieben kränkt. Nähe bringt Vorteile: Der innere Kreis darf selbst entscheiden (Vorarbeiter), warnt, springt ein, führt weiter, wenn du weg bist.
- **Gründe für Verrat**, immer nachvollziehbar: Geldnot, Angebot eines anderen, Kränkung, Angst, Gewissen, Ehrgeiz, **Druck im Verhör**. Neben der sichtbaren Loyalität (nur in Worten) gibt es verborgen `rueckgrat`.
- **Verhör:** Nimmt die Polizei jemanden fest oder verschleppt ihn eine Bande, läuft eine Frist (1 bis 2 Spieltage). Jeden Abschnitt entscheidet sich aus Kreis, Loyalität, Rückgrat, Dauer und Druck, ob er schweigt, wenig sagt, alles sagt oder die Seite wechselt. Gezeigt wird das nie, es bleibt bei Andeutungen im Text („Er kam anders zurück“). Der Spieler kann handeln: Anwalt (Bank), Beamten schmieren, freikaufen, befreien, Familie versorgen, oder sofort Lager und Routen wechseln.
- **Ausgänge:** Er schweigt und kommt frei (steigt in der Achtung, will Anerkennung). Er schweigt bis zuletzt und kommt nicht zurück (seine Leute erwarten, dass du dich um seine Familie kümmerst; tust du es nicht, sinkt die Loyalität aller). Er redet. Er läuft über und kommt als **Doppelagent** zurück.
- **Man erfährt es nicht:** nur Anzeichen und Folgen (Razzia an einem Ort, den nur drei kannten). Der Spieler kann eine **Falle** stellen: `falleStellen {figur, was}` gibt einer Person eine falsche Information; passiert dort etwas, weiß man es. Falsche Beschuldigung kostet Loyalität bei allen, die ihm nahestehen.
- Umgang mit Verrätern: verzeihen, wegschicken, zum Doppelspiel für dich machen, oder Schlimmeres mit allen Folgen (siehe „Nach einer Schießerei“).

```js
// spiel/leute/kreise.js (ohne DOM)
export class Kreise {
  constructor(imperium, stand = null); tick(dt); neuerTag()
  kreis(figurId) -> 1..4;  eindruck(figurId) -> string        // in Worten, kann täuschen
  kennt(figurId) -> [{ art, bezug }]                            // was er verraten könnte
  gefangen      // Map figurId -> { bei: 'polizei'|'vipern'|'krone'|'docks'|<Netz-ID>, seit, bis }
  festgenommen(figur, bei)                                      // von spiel/regeln/imperium.js gerufen
  befehl(typ, daten) -> {ok,text}|null; moeglich(id); stand()
}
```

Weitere Befehle: `anwalt {figur}`, `freikaufen {figur}`, `befreien {figur}`, `familieVersorgen {figur}`, `verzeihen {figur}`, `umdrehen {figur}`. Das Menü „Leute“ zeigt die Kreise als Ringe um den Spieler.

## Bande, Name, Gedächtnis

Kein neuer Knopf, nur Folgen dessen, was man ohnehin tut. Alles in `spiel/leute/kreise.js`.

- **Bande untereinander:** Eigene Leute mögen oder meiden sich (`bande(a, b)` -> -100..100), aus gemeinsamen Aufträgen, Kämpfen, Bezahlung und Charakter. Daraus werden Freunde, Paare, Rivalen (`verhaeltnis(a, b)` -> 'freunde'|'paar'|'rivalen'|null). Freunde arbeiten zusammen besser, decken einander, auch bei Verrat, und gehen oder trauern gemeinsam. Rivalen streiten, wenn man sie zusammen schickt. Im Menü steht es als halber Satz („arbeitet gern mit Mira“).
- **Dein Name:** `leumund` = `{ furcht, fairness, wort }` (je 0..100), wächst aus Taten: Drohen und Gewalt, pünktlich zahlen und helfen, Versprechen halten. Furcht: Schulden kommen schneller, aber Leute reden aus Angst mit der Polizei und Verrat geschieht heimlicher. Fairness: mehr Warnungen, bessere Leute bewerben sich, aber manche nutzen es aus. Wort: bessere Preise bei Geschäften und Bündnissen. Beides zugleich ist schwer. Gezeigt wird nur, wie man über dich redet (`gerede()` -> Satz). Im Mehrspieler sieht jeder das Gerede über die anderen.
- **Gedächtnis:** `erinnern(art, { figur, viertel, ... })` merkt sich höchstens 40 wichtige Momente (Zeuge, entlassen, betrogen, geholfen, verraten, umgekommen, Haus abgebrannt, Versprechen). Tage später kann daraus ein Ereignis werden: der Bruder, die alte Partnerin, der Zeuge, der heute Polizist ist, die Frau, der du einmal geholfen hast. `erinnerungFuer(bedingung)` liefert die passende Person. In `EREIGNISSE`: Bedingung `erinnerung: { art, nachTagen }`, Platzhalter `{person}` und `{damals}`.

## Markt und eigene Felder

**Der große Bogen:** kaufen und weiterverkaufen -> mehrere Lieferanten, eigene Preise -> eigene Felder im Ausland -> eigene Verarbeitung, Landebahn, Lager, Laster, Straße. Jede Stufe, die man selbst besitzt, spart die Marge der anderen und schafft ein neues Ziel, das man schützen muss.

**Lieferanten** haben begrenzte Mengen: Jeder hat einen Vorrat, der nur langsam nachwächst (Hafenverkäufer klein und teuer, Großhändler mit Mindestmenge, Bauern im Ausland billig). Der Preis steigt, je leerer das Lager ist. Im Mehrspieler ist der Vorrat für alle derselbe: Wer früh kauft oder mehr zahlt, nimmt ihn den anderen weg. Stammkunden bekommen etwas zurückgelegt (Beziehung).

**Preis setzen:** Je Viertel wählt man den Verkaufspreis (`preisSetzen {viertel, preis}`), einzelne Dealer können abweichen. Kunden vergleichen:

- Jedes Viertel hat eine Zahl von **Stammkunden** je Anbieter (du, Vipern, Krone, Docks, Mitspieler) und einen üblichen Preis, der sich aus allen Angeboten ergibt.
- Sie wechseln nach und nach zum besseren Angebot. Es zählen Preis, Qualität, Verlässlichkeit (war Ware da?), Nähe eines Dealers, Sicherheit (Hitze) und Gewohnheit. Zu teuer: Kunden gehen, zuerst wenige, dann schnell. **Verlorene Kunden kommen nur langsam zurück**, man muss sie mit besserem Angebot zurückholen.
- Zu billig: viel Andrang, aber wenig Gewinn, mehr Hitze, und Rivalen empfinden es als Kampfansage (Preiskrieg). Reiche Viertel zahlen mehr und achten auf Qualität, arme auf den Preis.
- Strecken der Ware ist nur ein abstrakter Regler `qualitaet` (1..3): mehr Menge, schlechterer Ruf, Kunden gehen. Keine Einzelheiten.
- Den Preis der anderen kennt man nicht automatisch. Man fragt Kunden, schickt jemanden hin (`beobachten`) oder merkt es am Umsatz. Leere Regale sind schlimmer als hohe Preise.

**Felder** (Karte `plantage`, 10 Parzellen, dazu eine zweite Gegend `hochland` mit 8 größeren): mit Bankgeld kaufen oder von Bauern pachten (bar).

- Stufen: brach -> bestellt -> wächst (etwa 1 Spieltag) -> reif -> Ernte durch Arbeiter -> Rohware -> `labor` macht daraus Ware. Alles nur Symbole und Mengen, keine Pflanzenkunde, keine Verarbeitungsschritte.
- Ausbau: Bewässerung, Wächter, Tarnung unter Bäumen, Wege, größeres Labor, eigener Feldflugplatz. Arbeiter brauchen Lohn und Unterkunft; behandelt man sie schlecht, gehen sie oder reden.
- Gefahren: Militär sucht aus der Luft (Größe und Tarnung zählen) und brennt Felder ab, Wetter, Überfälle von Rivalen und Mitspielern, Bauern, die von zwei Seiten bezahlt werden, Zoll am Flugplatz.
- Das Dorf nebenan: Wer dort Brunnen, Straße oder Krankenstation bezahlt (`dorfHelfen {was}`), bekommt Schweigen, Warnungen und Arbeiter. Wer es ausbeutet, bekommt Verrat.
- Transport zurück: eigenes Flugzeug oder Boot, Ladung, Zeitpunkt und Strecke wählbar, kann abgefangen werden. Ankunft über `logistik.ankunft`.
- Überproduktion drückt den Preis in der ganzen Stadt. Man kann auch an andere Banden oder Mitspieler **im Großen verkaufen** (`grosshandel {an, menge, preis}`) und wird so selbst zum Lieferanten, von dem andere abhängen.

```js
// spiel/handel/markt.js (ohne DOM)
export class Markt {
  constructor(imperium, stand = null); tick(dt); neuerTag()
  lieferanten   // Map id -> { name, ort, vorrat, preis, mindestmenge }
  preise        // Map viertelId -> eigener Preis;  kunden: Map viertelId -> { ich, vipern, krone, docks, ... } (eigene Zahl sichtbar, fremde nie)
  felder        // Map id -> { karte, besitzer, zustand, reife: 0..1, ausbau: {}, arbeiter: [] }
  rohware
  einkauf(lieferantId, menge) -> { preis, moeglich }            // von spiel/regeln/imperium.js bei wareKaufen benutzt
  absatz(viertelId, dealer, dt) -> { menge, preis }             // von spiel/regeln/imperium.js beim Verkaufen benutzt, statt eigener Formel
  befehl(typ, daten) -> {ok,text}|null; moeglich(id); stand()
  netzRaus(); netzRein(name, daten, vonId); gebietRaus(); gebietRein(id, wert)   // IDs vorrat:*, feld:*, markt:<viertel>
}
```

Befehle: `preisSetzen, qualitaetSetzen {stufe}, feldKaufen {feld}, feldPachten {feld}, feldBestellen {feld}, feldErnten {feld}, feldAusbauen {feld, was}, feldArbeiter {feld, figur}, dorfHelfen, grosshandel, flugPlanen {von, menge, zeit, strecke}`. Ernten und bestellen sind auch Schritte für eigene Leute. `spiel/stadt/welt.js`: Karte `hochland`, `KARTEN[k].felder: [{ id, x, y, felder: [6,4] }]`. `szene.felder` zeichnet die Zustände. Neue Zieltypen: `felder, geerntet, kunden, grosshandel`.

## Transport: Lager, Laster, Straßen, Kontrollen

Ware kommt nicht mehr einfach im Versteck an, sie **fährt sichtbar durch die Stadt**: Ankunft (Bootssteg, Flugplatz, eigene Landebahn) -> Laster -> eigenes Lager -> Dealer und Läufer holen dort ab.

- **Lager** (`lager`, Bild `lagerhalle`) auf Bauplätzen: Stufe 1 bis 3 = mehr Platz, bessere Tarnung, Wachen. Lager, Hotel und Laden können Ware aufnehmen (Hotel und Laden wenig, dafür unauffällig). Das Versteck bleibt als kleines Startlager, ohne Laster (die erste Ware trägt man selbst).
- **Produktion** (`produktion: true` an einem eigenen Hotel oder Lager, Arbeiter nötig): erzeugt Ware in der Stadt, zieht aber Verdacht auf dieses Gebäude. Bleibt abstrakt.
- **Eigene Landebahn** (`landebahn`, nur auf dem besonders großen Bauplatz `b_flug` am Stadtrand, sehr teuer): größere und häufigere Lieferungen, keine Flughafenkontrolle, braucht Gunst beim Militär, sonst werden Flugzeuge abgefangen.
- **Straßen ausbauen** je Viertel (Stufe 0 bis 3, mit Bankgeld): Laster fahren schneller, mehr gleichzeitig, etwas Ansehen. Ab Stufe 2 fahren dort Busse: mehr Kundschaft für Dealer und mehr Verkehr, in dem Laster weniger auffallen.
- **Laster** kaufen (Stufe 1 bis 3: Lieferwagen, Laster, getarnter Laster). Sie folgen dem Straßennetz und können überfallen werden; Kämpfer können mitfahren.
- **Verdacht je Gebäude** (0..100): steigt mit jeder Lasterfahrt dorthin, stärker bei vielen kurz hintereinander und durch Produktion, sinkt mit der Zeit. Hoher Verdacht zieht Streifenwagen an und führt am Ende zur Durchsuchung genau dieses Gebäudes.
- **Streifenwagen** fahren sichtbar auf den Straßen und sehen begrenzt weit. Kommt ein Laster in Sicht, wird er mit einer Wahrscheinlichkeit angehalten (Verdacht, Fahndung, Tarnung, Verkehr, Bestechung). Das kündigt sich 4 bis 6 s vorher an, damit man reagieren kann.
- **Umleiten:** Auf der Karte sieht man Laster, geplante Route und gesichtete Streifen. Antippen: anderes Ziel, Zwischenpunkt setzen, anhalten und warten, Ware abwerfen, umkehren. Eine Kontrolle kann man bestehen (leer oder gut getarnt), bezahlen, oder man flieht (Verfolgung, Fahndung steigt).
- **Fahrplan:** Dauerrouten von Ankunft zu Lager mit Abstand und wechselnden Wegen (`verteilt: true` nimmt abwechselnd Umwege und Ziele, langsamer, unauffälliger).
- **Feste Route:** `fahren {fahrzeug, von, nach, immer: true}` lässt einen Laster von allein pendeln, sobald Ware da ist, `routeBeenden {fahrzeug}` hört damit auf. `halte()` liefert alle wählbaren Orte, auch `zuhause`.

```js
// spiel/stadt/welt.js zusätzlich
KARTEN[k].strassen = { knoten: [{ id, x, y }], kanten: [{ von, nach, viertel }] }   // befahrbares Netz, Rechtsverkehr, verbindet Bootssteg, Flugplatz, Polizei und alle Bauplätze
export function strassenweg(karte, von, nach, { ueber = [], meiden = [] })  // -> [{x,y},...], meiden = Punkte mit Radius, [] wenn unmöglich
// KARTEN.stadt.bauplaetze enthält zusätzlich b_flug (felder [14,5])

// spiel/handel/logistik.js (ohne DOM), gehört zu einem Imperium und wird von ihm aufgerufen
export class Logistik {
  constructor(imperium, stand = null)
  tick(dt)
  fahrzeuge    // Map id -> { id, art: 'lieferwagen'|'laster'|'tarnlaster'|'bus'|'streife'|'auto', x, y, richtung, besitzer, ladung, route: [{x,y}], ziel, zustand: 'faehrt'|'wartet'|'kontrolle'|'flucht'|'laedt', warnung: Sekunden|null, wache: figurId|null }
  strassen     // Map viertelId -> Stufe 0..3
  verdacht     // Map bauplatzId -> 0..100
  bestand      // Map bauplatzId -> Ware
  fahrplaene   // [{ id, von, nach: [bauplatzId], abstand, verteilt, aktiv }]
  ankunft(ort, menge)                 // Lieferung ist da, von Imperium gerufen
  befehl(typ, daten) -> { ok, text } | null   // null = nicht zuständig
  moeglich(id) -> [...]               // für Fahrzeuge, Lager, Viertel
  stand()
}
```

Befehle: `lasterKaufen {stufe}`, `lasterVerkaufen {fahrzeug}`, `fahren {fahrzeug, von, nach, ladung}`, `umleiten {fahrzeug, nach?, ueber?, meiden?}`, `anhalten {fahrzeug}`, `weiterfahren {fahrzeug}`, `abwerfen {fahrzeug}`, `fliehen {fahrzeug}`, `schmieren {fahrzeug}`, `mitfahren {fahrzeug, figur}`, `fahrplan {von, nach, abstand, verteilt}`, `fahrplanLoeschen {id}`, `strasseAusbauen {viertel}`, `produzieren {platz, an}`, `lagerHolen {platz, menge}`, `lagerBringen {platz, menge}`.

`szene.fahrzeuge` (Map wie oben) für die Bühne, `buehne.fahrzeugBei(clientX, clientY)`. Fahrzeugbilder gibt es in drei Ansichten: `<name>_s` (seitlich nach rechts, links gespiegelt), `<name>_u` (nach unten fahrend, Front sichtbar), `<name>_o` (nach oben, Heck): `lieferwagen, laster, tarnlaster` (Eiswagen), `bus, polizeiauto, auto`. Dazu `landebahn` (14x5) und `strassensperre` (2x1). Neue Zieltypen: `laster, geliefert, umgeleitet, lager, strassen, landebahn`.

## Stadt mit Ordnung, Bahnhof und Zug

Jedes Viertel hat eine klare Aufgabe, die man auf den ersten Blick sieht: `siedlung` und `altstadt` dichte Wohnhäuser, `villen` große Häuser mit Gärten, `markt` Läden und Stände, `zentrum` Ämter, Bank, Börse, `hafen` Kais, Kräne, Container, Frachter, `industrie` das Transportgebiet mit Lagerhallen, Fabriken, Güterbahnhof und breiten Straßen, `strand` Hotels und Klub. Das wirkt auch im Spiel: Laster fallen in `industrie` und `hafen` kaum auf, in `villen` und `altstadt` sofort (Faktor auf den Verdacht: 0,5 bis 1,8). Kunden wohnen dort, wo Häuser stehen.

**Zug:** Ein Gleis führt vom Hafen durch die Industrie am Rand des Zentrums vorbei aus der Stadt, mit `bahnhof` (Personen, `zentrum`) und `gueterbahnhof` (`industrie`). Der Zug fährt sichtbar nach festem Fahrplan (etwa alle 3 Minuten), an Bahnübergängen schließen Schranken und Autos warten, auch Streifen und Verfolger.

- **Fracht:** `zugFracht {von, nach, menge}`: große Menge, billig, keine Straßenkontrolle, dafür nur zu festen Zeiten und Orten. Am Güterbahnhof wird stichprobenweise geprüft (mehr bei hoher Hitze in `industrie`), ein bestochener Lademeister hilft. Danach braucht es noch einen Laster bis zum Lager. Auch Ware aus dem `hochland` kann per Zug kommen.
- **Personen:** Eigene Leute und der Spieler fahren mit dem Personenzug schnell zwischen Hafen, Zentrum und Umland; kleine Taschen.
- **Überfall:** Banden und Spieler können die Fracht am Güterbahnhof abfangen.

`spiel/stadt/welt.js`: `KARTEN.stadt.gleis: [{x,y},...]`, `schranken: [{x,y}]`, Orte `bahnhof`, `gueterbahnhof`. `spiel/handel/logistik.js`: `zug: { x, y, winkel, wagen: [{x,y,winkel}], haelt }`, `zuege` nach Fahrplan aus Zeit (für alle gleich). `szene.zug`. Bilder: `bahnhof` (6x3), `gueterbahnhof` (6x4), `lok_s/_u/_o`, `gueterwagen_s/_u`, `personenwagen_s/_u`, `schranke`.

## Unterwegs: zu Fuß, Bus, Auto, Unfälle

Schickt man jemanden weiter als etwa 25 Felder weg, wählt er selbst ein Verkehrsmittel (im Menü unter „Mehr“ festlegbar: `mittel: 'auto'|'bus'|'fuss'|'egal'`):

| Mittel | Vorteil | Nachteil |
| --- | --- | --- |
| zu Fuß | unauffällig, kann ausweichen | langsam, leicht zu überfallen |
| Bus | billig, kaum Kontrollen, Überfall unwahrscheinlich | nur wo Busse fahren (Straßenstufe 2), Wartezeit, nur kleine Taschen; bei einer Kontrolle kann man nicht fliehen |
| Auto | schnell, viel Ladung | braucht ein Auto von dir (oder sein eigenes, klein), Kontrollen, Radar, Unfälle |

**Unfälle** kommen aus nachvollziehbaren Ursachen: Tempo, schlechte Straße, Nacht, Müdigkeit (zu viele Fahrten ohne Pause), Fahrkönnen (`werte.tempo`, Erfahrung), Zustand des Autos, Verfolgung. Bei normaler Fahrt selten (etwa 1 von 60 Fahrten), im Schlechtfall 1 von 8. Gilt auch für Laster und, bei hartem Aufprall, für den Spieler selbst. Niemand Unbeteiligtes kommt dabei um.

Danach steht der Wagen beschädigt auf der Straße, es staut sich, Leute schauen, und nach 15 bis 40 s kommt die Polizei zur Aufnahme und sieht in den Kofferraum (Chance hoch, nicht sicher). Bis dahin läuft die Uhr:

- Der Fahrer entscheidet nach Charakter, wenn niemand eingreift: warten und reden, mit der Ware zu Fuß weg, Ware verstecken, alles liegen lassen und abhauen, oder zu viel erzählen.
- Der Spieler kann eingreifen, wenn er davon erfährt (der Fahrer ruft an, falls er kann und sich traut): selbst hinfahren und umladen, jemanden schicken (`holen` am Wagen), den Beamten schmieren, Anweisung geben (`unfallAnweisung {fahrzeug, art: 'warten'|'fliehen'|'verstecken'|'liegenlassen'}`).
- Findet die Polizei Ware: Ware weg, Fahrer festgenommen, Hitze und Fahndung steigen, und seine Loyalität entscheidet, ob er **dich** nennt. Ist das Auto auf dich angemeldet, wird nach dir gefragt; ein Auto ohne Papiere (teurer, bar) führt nicht zu dir.
- Rivalen und Mitspieler können vor der Polizei da sein und den Kofferraum leeren.
- Reparatur oder Abschleppen kostet, sonst ist der Wagen weg.

Zuständig: `spiel/handel/logistik.js` mit `reise(figur, ziel, mittel) -> { id } | null` (null = zu Fuß), Zustand `reisen`: Map id -> `{ figur, mittel, zustand: 'wartet'|'faehrt'|'unfall'|'da', fahrzeug }`. `spiel/regeln/imperium.js` ruft beim Weg zum Ziel `logistik.reise` auf und versteckt die Figur, solange sie im Fahrzeug sitzt. Unfall des Spielers in `spiel/handel/fahren.js` mit derselben Folge. Ereignisse: Effekt `unfall`.

## Bank, Kredite, Beteiligungen

**Womit bezahlt wird, gilt streng** (ersetzt die automatische Ergänzung von der Bank; `moeglich()` nennt dafür immer `zahlart: 'bar'|'bank'`):

| Nur Bargeld | Nur Bankgeld |
| --- | --- |
| Schnee, Waffen, Bestechung, Leute auf der Straße, Schutzgeld | Grundstücke, Gebäude, Fahrzeuge, Straßen, Aktien, Beteiligungen, Kreditraten |

Im Kasino und bei Versteigerungen geht beides. In der **Bank** (Ort `bank`, im `zentrum`) kann man unbegrenzt abheben (`abheben {betrag}`). Einzahlen (`einzahlen {betrag}`) geht nur bis 500 $ am Tag unauffällig, darüber steigt die Fahndung; für mehr braucht man eigene Geschäfte. Die 200 $ Startgeld sind 100 $ bar und 100 $ auf der Bank.

- **Kredit:** `kreditAnfragen {betrag, tage}` -> Zusage, Ablehnung oder Gegenangebot (weniger Geld, mehr Zins). Es entscheidet eine **Bonität** (0..100) aus Bankguthaben, regelmäßigen Einnahmen, Gebäuden als Sicherheit, Ansehen, bisherigen Raten, Fahndung, dazu etwas Zufall (Laune des Beraters, Lage am Markt). Die Gründe werden genannt, damit man daran arbeiten kann. Rate pro Tag vom Bankkonto. Zweimal nicht gezahlt: Bonität sinkt; dreimal: ein Gebäude wird gepfändet.
- **Kredithai:** zahlt sofort bar, ohne Fragen, mit hohem Zins. Wer nicht zahlt, bekommt Besuch von Schlägern.
- **Beteiligungen:** ab 10 % der Anteile einer Aktiengesellschaft gibt es tägliche Gewinnausschüttung, ab 51 % gehört sie dir: Bonus je Branche (Reederei: Bootslieferungen billiger, Fluglinie: Flüge, Baufirma: Bauen und Straßen billiger, Spedition: Laster unauffälliger, Brauerei: Kundschaft im Klub, Zeitung: Ansehen). Im Mehrspieler sind die Anteile für alle zusammen begrenzt, man kann sich also gegenseitig aufkaufen. Eigene Käufe bewegen den Kurs nur in der Anzeige des Übernahmepreises, nicht im Chart.

### Glück und Pech an der Börse

Glück gehört ins Spiel. Der **Preis einer Firma folgt dem Markt**: Nach einem Absturz kann man sie billig übernehmen, im Hoch teuer verkaufen. Ob es weiter fällt, weiß niemand.

- **Schicksale:** Jede Firma durchläuft Lebensläufe aus Zeit und Saat (für alle im Raum gleich): ruhig, Aufschwung, Krise, selten **Höhenflug** (das 5- bis 20-Fache) oder **Pleite**. Eine Pleite kündigt sich manchmal an (Gerüchte, Schlagzeilen, fallender Kurs), manchmal kommt sie plötzlich; oft erholt sich eine Firma in der Krise auch wieder. Häufigkeit: so, dass man in ein paar Spielstunden beides erlebt, etwa alle 1 bis 2 echten Stunden ein großes Ereignis im ganzen Markt.
- **Pleite:** Aktien und Anteile sind wertlos, Hebelpositionen weg, Bonus und Ausschüttung enden. Danach geht eine Nachfolgerin derselben Branche (gleiche `id`, neuer Name) zu niedrigem Preis an die Börse. Wer Mehrheitseigner ist, kann vorher mit eigenem Geld **retten** (`firmaRetten {id, betrag}`), ohne Garantie.
- **Übernahme:** Preis = Zahl der Anteile x splitbereinigter Marktwert, plus Aufschlag. Aktiensplits ändern den Firmenwert nicht.
- **Fair bleibt es im Schnitt:** Der Erwartungswert einer Aktie ist etwa null, einzelne Ergebnisse liegen weit auseinander. Kein Muster aus alten Kursen verrät die Zukunft. Ein Insider-Tipp (`spiel/leute/spitzel.js`, Thema `firma`) kann echt oder falsch sein.

**Arten von Aktien** (vereinfachte Wirklichkeit, 10 Firmen, `AKTIEN[i].klasse`):

| Klasse | Firmen | Schwankung | Größe (ganze Firma) | Schicksal |
| --- | --- | --- | --- | --- |
| `riese` | `bank`, `strom` | sehr klein, zahlt kleine Dividende | 50 bis 100 Mio. $ | geht fast nie pleite, kein Höhenflug |
| `solide` | `reederei`, `brauerei`, `spedition` | klein | 2 bis 8 Mio. $ | selten Krise, sehr selten Pleite |
| `wechselhaft` | `baufirma`, `fluglinie`, `zeitung` | mittel bis groß | 300.000 bis 1,5 Mio. $ | Krise und Aufschwung gehören dazu, Pleite möglich |
| `zock` | `mine`, `funk` | sehr groß | 40.000 bis 200.000 $ | oft Pleite, selten das 5- bis 20-Fache |

- Sicher heißt langweilig: Mit Riesen wird man nicht reich, verliert aber kaum. Viel gewinnen kann nur, wer viel riskiert.
- Große Firmen kauft man nicht nebenbei. Je mehr Anteile man will, desto teurer werden sie (Aufschlag steigt bis zur Mehrheit auf etwa 50 %), und höchstens 5 % der Firma sind je Spieltag zu haben. Die Bank zu besitzen ist ein Ziel für das Ende des Spiels: bessere Kredite, mehr Geld unauffällig einzahlen.
- Hebel: Riesen bis 10x, solide 5x, wechselhaft 2x, `zock` keiner.
- Die Börse zeigt die Klasse in einem Wort und mit Symbol („sicher“, „solide“, „wechselhaft“, „Zockerpapier“).

**Zwei Kryptowährungen** (`KRYPTO` in `spiel/geld/boerse.js`: `palmcoin`, `mausmark`) für den schnellen Zufall am Anfang. Bewusst nicht zeitgemäß: Ein Bastler betreibt sie in seiner Garage auf drei Heimcomputern, die Stadt lacht darüber.

- Sehr wild: Verdopplung oder Halbierung innerhalb von Minuten ist normal, ab und zu ein Absturz um 90 % oder kurzer Rausch. Erwartungswert etwa null, abzüglich Gebühr.
- **Kleiner Markt:** höchstens 1.000 $ Einsatz je Währung. Verkaufen drückt den Kurs, ausgezahlt werden höchstens 5.000 $ je Verkauf, und mehr als etwa **8.000 $ Gewinn insgesamt je Spieler** gibt der Markt nicht her („Der Bastler hat kein Geld mehr“). Verlieren kann man nur den Einsatz. Danach bleibt es ein Spaß mit Kleingeld (Einsatz bis 100 $).
- Kaufen und verkaufen überall über das Menü der Börse, bar oder Bank (Gewinn auf die Bank). Kein Hebel, keine Anteile.
- Zweck: Jeder startet anders. Einer hat nach zehn Minuten 4.000 $ für die erste große Lieferung, ein anderer steht wieder im Laden. Das Ziel bleibt das Imperium.

Allgemein gilt: Börse, Krypto und Kasino sind Anschub und Nebenschauplatz. Auf Dauer bringt der Handel mit eigenen Leuten, Lagern und Feldern deutlich mehr.

## Der Anfang: ein normaler Mensch

Man beginnt nicht als Gangster, sondern als **ganz normaler Mensch**, der hineinrutscht (Stimmung wie bei „Breaking Bad“ und „Snowfall“, aber eigene Figuren und eigene Geschichte).

- **Zuhause statt Versteck.** Der Startort heißt überall „Zuhause“ („Dein Zuhause“, „nach Hause“, „zu Hause liegen 12 Pakete“): ein gewöhnliches kleines Haus der Familie in der Siedlung, mit Mutters Blumen vor der Tür. Die interne Kennung bleibt `versteck`, damit Spielstände und Module weiterlaufen; nur sichtbare Texte ändern sich. Im Ausland bleibt es der „Unterschlupf“.
- **Alltag:** eine ehrliche Arbeit im Eckladen, eine Miete, die fehlt, Menschen, die einem vertrauen. Der erste Handel ist eine Ausnahme aus Geldnot, nicht ein Plan. Anfangs keine Waffe, keine Bande, kein Spitzname, und niemand hat Angst vor einem.
- **Es kippt langsam:** Erst liegt eine Tüte unter dem Bett, dann ist der Schrank voll, dann stellt Mutter Fragen. Texte und Ereignisse zeigen diesen Wandel in Stufen: normal -> Nebenverdienst -> Doppelleben -> Boss.
- **Ware zu Hause ist ein Risiko für die Familie.** Darum lohnt sich bald ein eigenes Lager; wer groß ist und alles zu Hause lässt, bringt Ärger an die eigene Haustür.
- Startfiguren tragen Alltagskleidung.

## Große Stadt und viele Zuhause

Die bisherige Stadt (116x95 Felder, 9 Viertel) ist so groß wie **ein** Reich. Die neue ist etwa **viermal so groß** (rund 232x190 Felder) mit **18 bis 20 Vierteln**, damit vier Spieler je ein eigenes Reich aufbauen und sich trotzdem in die Quere kommen; auch 20 Spieler finden Platz.

- **Aufbau wie eine echte Stadt:** ein Zentrum, darum Altstadt, mehrere Wohngegenden (arm bis reich, auch Wohnblocks), zwei Hafenbecken, Industriegebiet, Markt, Ausgehviertel, Strand, Flughafen am Rand, ein **Fluss mit wenigen Brücken** (wichtige Engstellen), Parks, Bahn mit mehreren Halten, Umland mit einsamen Stellen. Mindestens 200 Wohngebäude mit Türen, rund 60 Bauplätze, jedes Viertel mit eigenem Charakter und Wahrzeichen.
- Vorhandene Kennungen von Vierteln und Orten bleiben, neue kommen dazu. Wichtige Einrichtungen gibt es mehrfach (Eckläden, Kontakte, Lokale, Haltestellen), damit niemand quer durch die Stadt muss, um anzufangen. Polizei, Rathaus, Börse, Bank gibt es einmal, dazu kleine Wachen in den Vierteln.
- **Zuhause je Spieler:** `karte.zuhause = [{ id: 'zuhause_1', viertel, x, y, bild }]`, mindestens 20, über mindestens 8 Viertel verteilt (Hafen, Altstadt, Siedlung, Strand, Industrie ...), jedes mit Eckladen und Kontakt in höchstens etwa 60 Sekunden Fußweg. Wer neu in einen Raum kommt, bekommt ein freies Zuhause möglichst weit weg von den anderen (Eintrag im Weltspeicher, bei Gleichzeitigkeit gewinnt der frühere). Es wird im Spielstand gemerkt. Der Ort `versteck` meint überall das **eigene** Zuhause; das der anderen heißt „Zuhause von Anna“.
- Der Anfang fühlt sich je Gegend anders an (Nachbarn, Kundschaft, Preise, Banden in der Nähe), ist aber gleich schwer.
- 2.500 Bewohner statt 1.000. Bodenbilder nur in Stücken um die Kamera herum im Speicher, Wege weiterhin schnell.

### Häuser kaufen und umziehen

- **Kaufen:** Wohnhäuser mit Schild „Zu verkaufen“ (`karte.tueren` mit `kaeuflich: true`, mindestens 40, in jedem Viertel, von der Hütte bis zur Villa) gehören danach dem Käufer: `hausKaufen {haus, zahlart}`. Preis nach Art, Viertel und Ruhe dort; er steigt und fällt mit der Gegend, verkaufen geht jederzeit (`hausVerkaufen`). Teure Häuser nur mit Bankgeld, billige auch bar mit Aufpreis. Im Raum gehört jedes Haus nur einem.
- **Umziehen:** `umziehen {haus}` macht ein eigenes Haus zum Zuhause (`versteck`). Man wählt, ob Ware und Geld im Auto mitfahren (selbst oder durch Leute, unterwegs angreifbar) oder zurückbleiben. Mutter und Familie ziehen mit und haben dazu eine Meinung. Der alte Ort bleibt eigener Besitz, die gemietete erste Wohnung wird frei. Wer umzieht, macht alte Hinweise auf seine Adresse wertlos: Razzien und Räuber stehen vor der falschen Tür, bis die neue bekannt wird.
- **Weitere Häuser nutzen** (eine Wahl je Haus): vermieten (kleines sauberes Einkommen), Leute unterbringen (mehr Platz für Mannschaft), Versteck (Ware und Geld verteilen, unauffällig, wenig Platz), Unterschlupf (Aufwachen, Untertauchen bei Fahndung).
- **Stufen des Zuhauses:** Hütte -> Haus -> Stadthaus -> Villa mit Tor und Wachen. Größer heißt mehr Platz, Ansehen und Schutz, aber auch Fragen, woher das Geld kommt, wenn kein sauberes Einkommen da ist. Der bisherige Ausbau des Zuhauses gilt je Haus.

## Was man sieht

- **Kleiner Ausschnitt:** Man sieht nur die Umgebung der eigenen Figur (am Steuer etwas mehr), auf jedem Schirm etwa gleich viel, höchstens rund 28x18 Felder. Kein Herauszoomen beim Spielen. Was außerhalb passiert, sieht man nicht, auch keine Streifenwagen: Man hört höchstens eine Sirene und ihre ungefähre Richtung, wenn sie nah ist.
- **Minikarte** in einer Ecke, immer an (auf dem Handy klein, antippen öffnet die große Karte): ganze Stadt oder Umgebung, eigene Figur, eigene Leute, Häuser, Ziele und Reviere. **Polizei, Rivalen und Mitspieler stehen nicht darauf**, außer eigene Leute sehen sie gerade oder ein Informant hat es gemeldet (dann als verblassender Punkt mit Uhrzeit, der auch falsch sein kann). Dasselbe gilt für die große Karte.
- **Späher** (`auftrag bewachen` an einer Ecke) erweitern so das Wissen: Wer Leute an den richtigen Stellen hat, sieht die Polizei früher kommen.

## Rennen

- **Umschalttaste halten** (Handy: Joystick ganz nach außen drücken) = rennen, etwa 1,8-mal so schnell. `tick(dt, { dx, dy, rennen })`, `ich.rennt`, `imperium.puste` (0..1).
- **Puste:** reicht für etwa 6 Sekunden, dann nur noch Gehen, kurz sogar etwas langsamer. Erholt sich in etwa 12 Sekunden Gehen oder 8 Sekunden Stehen; erst ab einem Viertel kann man wieder rennen. Schwere Taschen (viel Ware) kosten schneller Puste. Verletzte können nicht rennen. Dasselbe gilt für alle anderen Figuren: Fliehende, Räuber und Polizisten zu Fuß haben eigene Puste und Ausdauer, man kann sie also abhängen oder einholen.
- **Es fällt auf.** Passanten schauen hin und merken sich einen Rennenden besser. Ohne Anlass ist das harmlos (morgens am Strand oder im Park joggen Leute, da fällt es gar nicht auf), nachts, mit Koffer oder bei Streifen in Sichtweite führt es eher zu einer Kontrolle.
- **Nach einer Tat** entscheidet das Verhalten: Wer aus Hörweite eines Schusses oder vom Fundort **rennt**, wird von Zeugen deutlich eher beschrieben und von der Streife angehalten. Wer **ruhig weggeht**, fällt kaum auf, ist aber länger am Ort. Hat einen niemand gesehen, ist Rennen in eine leere Gasse die beste Wahl.
- Keine Anzeige von Verdacht, nur sichtbare Zeichen (Leute drehen sich um, zeigen, jemand geht zum Telefon).

## Ausbaustufen

**Reihenfolge (Entscheidung):** Erst Stufe 1 und 2 vollständig bauen und online stellen. Stufe 3 und 4 beginnen erst nach Absprache.

**Stufe 1 (jetzt): eine Stadt, spielbar.** Alles bisher Beschriebene verbunden, getestet und online. Bis dahin kommen keine neuen Systeme dazu.

**Stufe 2: Reviere, drei Waren, Streit und Abmachungen** (noch dieselbe Stadt)

- **Drei Waren:** `gras`, `schnee`, `lsd`. Reine Spielwerte mit eigenem Verhalten, nie mit Herstellungsanleitung:

| | Einkauf | Preis | Kundschaft | Platz im Laster | Herkunft |
| --- | --- | --- | --- | --- | --- |
| `gras` | billig | niedrig | viele, überall, treu | sehr viel | Felder nahe der Stadt |
| `schnee` | teuer | hoch | Klubs, Villen, Zentrum | mittel | nur Hochland, Boot, Flugzeug |
| `lsd` | mittel | mittel, schwankt stark | nachts, Klub, Strand, Schübe am Wochenende | fast keiner | Labor in der Stadt, seltene Zutat vom Händler |

  Jedes Feld taugt nur für eine Sorte, andere Sorten gibt es nur an anderen Orten. Jeder Spieler sucht sich sein Geschäft und kann wechseln.
- **Reviere auf der Karte markieren:** Der Spieler wählt Straßenblöcke (Teile der Viertel) und erklärt sie zu seinem Revier. Anspruch allein zählt nicht: Halten kann man nur, was eigene Leute begehen. Farben auf der Karte zeigen Anspruch und wirkliche Kontrolle.
- **Streifen und Grenzen:** Gruppen gehen im Revier Streife. Innen ist es ruhig, an Grenzen gibt es mehr Reibung. Treffen sich zwei Streifen, hängt der Ausgang von Befehl (`ausweichen`, `drohen`, `verteidigen`, `angreifen`), Stimmung, Stärke, Abmachungen und Vorgeschichte ab: vorbeigehen, Sprüche, Schubsen, Schlägerei, selten Schüsse. Reviere wachsen Block für Block.
- **Abmachungen zwischen Spielern und Banden:** „Du Gras, ich Schnee“, Grenzen, Durchfahrt, Mindestpreis, mit Laufzeit. Das Spiel erzwingt nichts. Man kann sie heimlich brechen; der andere merkt es nur durch Hinweise (Kunden erzählen es, Streifen sehen fremde Dealer, Umsatz fällt). Wortbruch kostet Ansehen bei allen, die davon erfahren.
- **Verdrängen über den Preis:** Wer reicher ist, kann den anderen unterbieten, bis dem das Geld ausgeht.
- **Streit mit Regler:** Eine Begegnung hat wenige Schritte: reden, drohen, zuschlagen (Regler von „Warnung“ bis „richtig“), Waffe zeigen, gehen. Vor jedem Schritt sieht man grob, was passieren kann. Folgen ergeben sich aus Werten, Waffen, Zeugen und Zufall: Der andere gibt nach, schlägt zurück, zieht eine Waffe (nur wenn er eine hat), stürzt unglücklich und ist schwer verletzt oder tot. Je höher der Regler, desto größer Wirkung und Risiko. Keine Darstellung von Wunden. Gilt für Leute aus dem Geschäft; Unbeteiligte bleiben geschützt wie bisher.
- **Danach entscheiden:** liegen lassen, Hilfe rufen oder ins Auto laden und in der Wüste vergraben (vorhandenes Bündel-System). Spuren sind einzeln: Zeugen, Auto, Waffe, Fundort. Die Polizei ermittelt nur mit dem, was wirklich zurückblieb.
- **Essen und Treffen:** Einladung an eigene Leute, Banden oder Mitspieler, mit Ort (Zuhause, Restaurant, Klub), Zeit und Anlass (Familie, Frieden, Geschäft, Aussprache). Jeder sagt zu, sagt ab oder kommt einfach nicht. Leere Stühle bedeuten etwas: Angst, Beleidigung, Verrat oder nur eine Panne, und man muss herausfinden, was. Am Tisch gibt es Trinksprüche, Bitten, Angebote und Beobachtungen (wer redet mit wem). Mögliche Folgen: Frieden, Bündnis, Kreis rückt näher, Kränkung, Falle.
- **Fuhrpark und Gruppen:** Laster kauft man selbst beim Händler, sie werden nach Hause geliefert. Leute lassen sich zu benannten Gruppen zusammenfassen (Fahrer, Streife, Feld), Aufträge gehen an die Gruppe: „von A nach B, täglich, diese Ware“. Ohne Leute fährt man selbst. Dasselbe für Boot, Zug und Flugzeug. Eine Kette zeigt auf einen Blick, wo es stockt.
- **Jede Partie anders:** Je Raum werden Ausgangslage, Banden, Händler, Charaktere, Preise und Ereignisfolge aus der Saat gemischt, dazu eine von mehreren Anfangslagen. Ereignisse reagieren auf das, was wirklich passiert ist, statt fest abzulaufen.

- **Ein neues Spiel anlegen** (Menü vor dem Spiel, `partie.js`): Wer den Raum anlegt, stellt einmal alles ein, danach ist es **fest** und im Spiel taucht nichts davon mehr auf. Eine Seite, große Auswahlknöpfe, sinnvolle Voreinstellung; „Los“ geht sofort. Gespeichert unter `reich:partie`, wer zuerst schreibt, gilt. Räume ohne Eintrag gelten als mittel, endlos, nur mit Link, Polizei vom Computer.
  - **Größe:** `klein` (nur einige Viertel, Rest abgesperrt), `mittel` (ganze Stadt), `welt` (erst mit Stufe 4, vorher nicht anzeigen).
  - **Dauer und Tempo:** `2 Stunden`, `1 Tag`, `endlos`, `Echtzeit` (ein Spieltag dauert einen echten Tag). Das Tempo regelt Tageslänge, Preise, Wachstum und Fristen gemeinsam über einen Wert, nie Laufen, Fahren oder Schießen. Partien mit Ende zeigen am Schluss eine Rangliste (Vermögen, Reviere, Ruf) und wer wen verraten hat.
  - **Mitspieler:** `nur mit Link` oder `offen für alle`. Offene Partien stehen in einer Liste auf der Startseite. Später Dazukommende bekommen ein freies Zuhause in einem ruhigen Viertel, etwas mehr Startgeld je nach Alter der Partie und eine kurze Schonzeit.
  - **Polizei:** `Computer` oder `ein Mitspieler`.
- **Leichen überall ablegen:** Man kann sie an jeder Stelle ablegen oder vergraben, die man erreicht: Garten, Park, Baustelle, Wasser, Müll, Wüste, Wald, eigener Keller. Es gibt keine Liste erlaubter Orte. Zwei Dinge zählen, beide ergeben sich aus dem Ort:
  - **Wird man dabei gesehen?** Wer gerade wirklich in Sichtweite ist (Bewohner, Fenster, Streifen, Mitspieler), Tageszeit, Zäune, Dauer. Zeugen gehen zum Telefon, schweigen oder erpressen.
  - **Wird sie später gefunden?** Betrieb am Ort, vergraben oder nur abgelegt, Hunde, Bauarbeiten, Flut. Park am Tag: fast sicher gesehen. Eigener Garten: kaum gesehen, aber der Fund zeigt auf den Besitzer. Wüste: selten gefunden, dafür der Weg mit Kontrollen.
  - Vor dem Ablegen nur ein halber Satz („Hier sind viele Fenster“), keine Prozentzahl. Ein Fund hebt die Fahndung **in diesem Viertel** und trifft, wem Grundstück oder Revier gehört.
  - **Jemandem unterschieben:** Man legt sie auf Grundstück oder Revier eines Mitspielers oder einer Bande und kann einen anonymen Hinweis geben. Dann hat der andere den Ärger. Kein sicherer Trick: Zeugen, Reifenspuren und die Verbindung zum Toten können auf den wahren Täter führen, dann trifft es ihn doppelt und der andere erfährt es. Eigene Leute können sie vorher finden und wegschaffen. Mitspieler werden nicht angekündigt.
  - Weiterhin keine Wunden, die Leiche ist ein eingewickeltes Bündel.
- **Ein Mitspieler ist die Polizei** (`wache.js`, zuletzt in Stufe 2, nur wenn in der Partie gewählt): eigene Rolle mit eigenem Menü statt Drogengeschäft. Sie spielt gegen alle.
  - **Mittel:** Budget und Stellen hängen von der Fahndung in der Stadt ab: Ist es ruhig, kürzt der Bürgermeister; bei Schüssen und Funden kommen Geld, Leute, später Militär.
  - **Handeln:** Streifen und zivile Wagen auf Viertel verteilen, Zeugen befragen, Informanten bezahlen, beschatten, Kontrollstellen, Durchsuchung mit genug Beweisen. Zivile Wagen sehen für andere wie normale Autos aus.
  - **Sieht nur, was die Polizei weiß:** Meldungen, Funde, Beobachtungen. Nie Lager, Kassen oder Karten der anderen. Beweise sammeln sich je Verdächtigem; zu frühe Durchsuchungen kosten Ansehen und Budget.
  - **Bestechung:** Einzelne Beamte können gekauft sein. Die Polizei merkt es nur an Hinweisen. Auch der Mitspieler selbst darf sich bestechen lassen, mit Risiko.
  - Verhaftete verlieren Zeit und Geld, nie die ganze Partie. Geht der Polizeispieler offline, übernimmt der Computer.

**Stufe 3: echte Städte.** Vorlagen für München, Paris, New York und weitere: erkennbarer Aufbau (Flüsse, Altstadt, Parks), eigene Bauweise, typische Orte, Wetter, Namen, Sprache auf Schildern und Banden. Stilisiert, keine echten Personen, Marken oder echten Gruppen. Man wählt die Stadt beim Anlegen des Raums.

**Stufe 4: die Welt.** Ein Globus, jede Stadt ein Raum mit bis zu 20 Spielern. Erst Kampf um die Stadt, dann Städte gegeneinander um das Land, dann Länder. Was wo wächst, hängt vom Land ab, darum braucht man Flugzeuge, Schiffe und Handelspartner. Mafias haben verschiedene Herkunft und Spielweise, ohne Klischees über Völker. Technisch: ein zusätzlicher Weltraum im Relay für Stadtstände, Handel und Kriege zwischen Räumen; Spieler in verschiedenen Städten sehen einander nicht direkt.

## Drei Waren: Daten

Die Hilfen stehen in `spiel/handel/waren.js`. Punkt 1 bis 4 sind gebaut, der Rest ist die Vorgabe und wird danach gebaut.

1. **Sorten:** `gras`, `schnee`, `lsd` (`SORTEN`, mit `name` und `platz` je Paket: 2 / 1 / 0,25). Ein unbekannter oder fehlender Wert heißt „egal welche“, nie Fehler.
2. **Behälter:** `ware`, `lagerWare` und `ladung` bleiben die **Gesamtzahl** und überall lesbar. Daneben steht nur, was nicht Schnee ist: `sorten`, `lagerSorten`, `ladungSorten` = `{ gras?, lsd? }`. Schnee ist der Rest. Gilt für `konto`, Figuren, Kofferraum, Häuser und Laster.
3. **Lesen:** `mischung(x, feld)` liefert `{ gras, schnee, lsd }`. `passen(x, platz, sorte, feld)` sagt, wie viele Pakete noch hineingehen.
4. **Bewegen:** nur mit `umladen(von, nach, n, { sorte, feld, nachFeld })`, oder `nehmen` und `geben`. Nie `a.ware -= n; b.ware += n`, das macht aus Gras Schnee. Verlieren darf man weiterhin mit `ware -= n`.
5. **Lager auf Bauplätzen:** `logistik.bestand` bleibt Map Platz -> Gesamtzahl, neu `logistik.sorten`: Map Platz -> `{ gras?, lsd? }`. `anliefern`, `entnehmen` und `ankunft` bekommen als letzten Wert eine Mischung oder Sorte und liefern weiter die Zahl; Aufträge haben wahlweise `sorte`.
6. **Befehle:** `sorte` ist überall wahlweise: `wareKaufen`, `einkaufen`, `wareGeben`, `lagern`, `entnehmen`, `hausLagern`, `preisSetzen`, `verkaufenAn`, Schritte `kaufen`, `bringen`, `holen`, `verkaufen`. Ohne `sorte`: beim Bewegen anteilig alles, beim Kaufen, was der Händler führt, beim Preis Schnee.
7. **Markt:** `markt.preise` und `markt.kunden` bleiben Schnee. Alle Sorten stehen in `markt.sorten`: `{ [sorte]: { preise: Map Viertel -> $, kunden: Map Viertel -> { ich } } }`, Schnee zeigt auf dieselben Maps. Ein Dealer verkauft, was er dabeihat; jede Sorte hat eigene Kundschaft.
8. **Herkunft:** Jeder Lieferant und jede Parzelle hat ein festes `sorte`. San Verde: Gras, Hochland, Boot und Flugzeug: Schnee. LSD kommt aus dem Gebäude `labor` in der Stadt (`BAUTEN.labor`) und braucht `konto.zutat` von einem seltenen Händler. Alles bleibt abstrakt, ohne Herstellung.
9. **Welt und Netz:** Schnee behält `markt:<Viertel>` und `vorrat:<Lieferant>`, andere Sorten bekommen `markt:<Viertel>:<sorte>`. Übergaben zwischen Spielern tragen wahlweise `sorten`; `sicht()` verrät sie nicht.
10. **Alte Spielstände:** ohne Nebenfeld ist alles Schnee. Eigene Felder in San Verde behalten `sorte: 'schnee'`, bis sie abgegeben werden.

## Rivalen, die mitspielen

Vipern und Krone (und bei nur 1 oder 2 Spielern noch die Gruppe `docks`) wirtschaften nach **festen, durchschaubaren Regeln**, ohne KI-Dienst: eigene Kasse, Einnahmen je Gebiet, Ziele nach Charakter. Vipern: aggressiv, sparen auf Waffen. Krone: reich, bauen, kaufen Anteile, bestechen. Docks: Transport, Überfälle auf Laster. Jeder hält eine Reserve, bietet mit, baut, kauft, greift schwache Nachbarn an und verschont starke.

**Bündnis gegen den Stärksten:** Wer mehr als 40 % der Macht (Gebiete, Vermögen, Leute) hat, gegen den tun sich die anderen zusammen: Waffenruhe untereinander, abgestimmte Angriffe, Hinweise an die Polizei. Man kann ein Bündnis mit Geld, Gebieten oder Verrat sprengen. Das gilt auch zwischen Mitspielern: Rivalen bieten den Schwächeren ein Bündnis an.

## Selbst fahren

Der Spieler hat von Anfang an ein altes eigenes Auto beim Versteck und fährt die ersten Lieferungen selbst. Erst mit Geld für Fahrer übernehmen das Laster (siehe Transport).

- Einsteigen und aussteigen in der Nähe (Taste E oder Knopf). Lenken wie beim Laufen (Richtung wählen, das Auto dreht mit Schwung dorthin), mit Tempo, Bremsweg, leichtem Rutschen, Kollision. Autos kaufen: `schrottkarre`, `limousine` (unauffällig), `sportwagen` (schnell), `lieferwagen` (viel Platz). Kofferraum für Ware, Bargeld und Waffen.
- **Verkehrsregeln:** Tempolimit je Straße, rote Ampeln, Sperrgebiete (Kaserne, Polizeihof, Fußgängerzone, Strand). Verstöße sind nur schlimm, wenn eine Streife es sieht. Polizeikontrolle: anhalten (Kofferraum wird mit einer Wahrscheinlichkeit geprüft), schmieren (bar) oder fliehen (Verfolgungsjagd, abhängen durch Sicht und Abstand, Fahndung steigt).
- **Schnellstraße** am Stadtrand entlang: schnell und kaum Ampeln, dafür Mautstelle mit häufigen Kontrollen. Nebenstraßen: langsam, wenig Polizei. Feldwege im Umland: sehr langsam, keine Polizei.

## Radarfallen und Zufallskontrollen

- **Radarfallen** sind unsichtbar: 5 bis 7 Stellen an Haupt- und Schnellstraßen, wechseln jeden Spieltag (aus Tag und Saat, für alle im Raum gleich). Wer dort zu schnell ist, wird geblitzt (kurzer Lichtblitz, Meldung). Wo man schon geblitzt wurde, markiert die Karte die Stelle für den Rest des Tages. Gekaufte Tipps oder Polizei-Gunst decken einige auf.
- **Vorladung:** Ein Blitzer bringt eine Vorladung mit Frist von 1 Spieltag. Auf der Wache (`polizei`) zahlt man das Bußgeld (Bankgeld, steigt mit Tempo und Wiederholung) oder schmiert (bar, kann schiefgehen). Wer mit Waffe, Ware oder viel Bargeld in die Wache geht, riskiert eine Durchsuchung, also vorher ablegen. Frist verpasst: Fahndung steigt, Streifen halten das Auto gezielt an.
- **Zufallskontrollen:** Jede Streife hat eine eigene, verborgene Laune (streng, gemütlich, bestechlich, müde), die täglich wechselt. Sieht sie das Auto oder einen Laster, würfelt sie einmal je Begegnung. Grundchance klein (etwa 5 %), mehr durch Tempo über dem Limit (stärkster Faktor), Fahndung, auffälliges Auto, Verdacht und offene Vorladung, weniger durch Ansehen und Gunst. Auch wer sich an alles hält, kann Pech haben, aber selten.
- **Sichtweite der Streifen** wird nicht angezeigt. Man sieht den Wagen selbst, wenn man in der Nähe ist oder eigene Leute dort stehen, nicht aber, wie weit er schaut. Die Ankündigung vor jeder Kontrolle (4 bis 6 s) bleibt.

Zuständig: Fallen, Vorladungen, eigenes Auto in `spiel/handel/fahren.js` (`radar`, `vorladungen: [{ id, bussgeld, frist }]`, Befehle `bussgeldZahlen {id}`, `bussgeldSchmieren {id}`); Laune der Streifen in `spiel/handel/logistik.js` (`streife.laune`, nur intern) mit gemeinsamer Funktion `kontrollChance({ tempo, limit, fahndung, auffaellig, verdacht, laune, ansehen, gunst, vorladung })`, die beide benutzen.

## Schüsse locken die Polizei an

Jeder Schuss ist Lärm an einem Ort: `imperium.laerm(x, y, staerke)` (Messer 0, Pistole 1, MP 2). Lärm sammelt sich je Viertel und klingt in etwa 60 s ab. Je mehr Lärm, desto wahrscheinlicher ruft jemand die Polizei: im Zentrum und in den Villen fast sicher, in Industrie und Hafen seltener, im Umland fast nie; nachts schläft die Stadt, da fällt es mehr auf als im Verkehr am Tag. Dann fährt ein sichtbarer Streifenwagen (aus `spiel/handel/logistik.js`) nach 8 bis 20 s zum Ort, bei viel Lärm mehrere. Es gibt keinen Hinweis: Man hört erst die Sirene, wenn der Wagen nah ist (etwa 4 s vorher). Wer einen Informanten im Viertel oder bei der Polizei hat, erfährt den Anruf sofort. Wer noch mit Waffe oder neben einem Bündel dort steht, wird verdächtigt. Gute Polizei-Gunst verzögert die Anfahrt.

## Nach einer Schießerei

Wer in einem Kampf umkommt, bleibt als **Bündel** (Plane, ohne Blut, keine Darstellung von Verletzungen) liegen: `{ id, x, y, karte, opfer, zeit, von }`. Findet es die Polizei oder ein Passant, gibt es Ermittlungen: Fahndung steigt, Ansehen sinkt, eigene Leute werden unruhig.

- Aufladen in den Kofferraum (`buendelLaden {id}`, dauert 4 s, man darf nicht gesehen werden), aus der Stadt fahren und im Umland (`wald`, `sumpf`, `klippen`: neue Orte am Kartenrand) verschwinden lassen (`buendelVergraben {}`, dauert 8 s). Eine Kontrolle mit Bündel im Kofferraum ist der gefährlichste Moment im Spiel. Mit genug Geld kann man es einen Läufer erledigen lassen (`aufraeumen {id, figur}`), der dabei Mitwisser wird: Seine Loyalität zählt danach doppelt.
- Bleibt ein abstrakter Spielzug: keine Methoden, keine Beschreibung. Es hat Folgen: Angehörige, Gerüchte und Gewissen kommen in den Ereignissen vor.

### Neue Dateien

```js
// spiel/geld/bank.js (ohne DOM)
export function bonitaet(lage) -> { wert: 0..100, gruende: [{ text, punkte }] }
export function kreditEntscheid(lage, { betrag, tage }, zufall) -> { zusage: bool, gegenangebot?: { betrag, tage, zins }, zins, rate, text }
export class Finanzen { constructor(imperium, stand = null); tick(dt); neuerTag(); befehl(typ, daten) -> {ok,text}|null; moeglich(id); stand(); kredite; beteiligungen; boni() -> { boot, flug, bau, laster, klub, ansehen } }
// spiel/leute/rivalen.js (ohne DOM)
export class Rivalen { constructor(imperium, stand = null); tick(dt); neuerTag(); gruppen: Map id -> { name, geld, macht, haltung: -100..100, plan }; buendnis: null|{ gegen, mitglieder, bis }; befehl(typ, daten) -> {ok,text}|null; moeglich(id); stand() }
// spiel/handel/fahren.js (ohne DOM)
export class Fahren { constructor(imperium, stand = null); tick(dt, { dx, dy }); auto: null|Fahrzeug; autos: Map id -> Fahrzeug (geparkt); buendel: Map; kontrolle: null|{ rest, grund }; befehl(typ, daten) -> {ok,text}|null; moeglich(id); stand() }
```

Befehle: `abheben, einzahlen, kreditAnfragen {betrag, tage}, kreditAnnehmen {id}, kreditTilgen {id, betrag}, kredithai {betrag}`; `buendnisSprengen {gruppe, art}, friedenAnbieten {gruppe, betrag}`; `einsteigen {auto}, aussteigen, autoKaufen {art}, kofferraum {geld, ware, waffe}, kontrolleHalten, kontrolleSchmieren, buendelLaden, buendelVergraben, aufraeumen`.

`spiel/stadt/welt.js` zusätzlich: Umland rund um die Stadt (`stadt` wird dafür etwa 110x84 Felder groß), Schnellstraße mit Mautstelle, Feldwege, Orte `bank, autohaus, wald, sumpf, klippen, maut`; Kanten im Straßennetz mit `{ art: 'schnell'|'haupt'|'neben'|'feld', limit }`, `ampeln: [{x, y, versatz}]`, `sperrgebiete: [{ x, y, b, h, grund }]`, `export function untergrund(karte, x, y)`. `szene.autos`, `szene.buendel`; sitzt der Spieler im Auto, zoomt die Kamera etwas heraus und die Figur wird nicht gezeichnet. Neue Bilder: `bankhaus` (5x4, Bankgebäude; `bank` ist die Sitzbank), `autohaus` (6x4), `mautstelle` (4x2), `ampel`, `buendel`, `schrottkarre, limousine, sportwagen` je `_s/_u/_o`. Neue Zieltypen: `kredit, beteiligung, gefahren, entkommen, aufgeraeumt, buendnis`.

## Hitze: was alles zusammenhält

Jedes Viertel hat eine **Hitze** (0..100), `imperium.hitze`: Map viertelId -> Zahl, geführt in `spiel/regeln/imperium.js`, geändert über `hitzePlus(viertelId, n, grund)`. `konto.fahndung` ist dein eigener Ruf bei der Polizei in der ganzen Stadt, die Hitze gehört dem Ort und trifft jeden, der dort arbeitet, auch Rivalen und Mitspieler (Sync über `gebietRaus/gebietRein` mit der ID `hitze:<viertel>`, höchstens alle 20 s).

| Hitze steigt durch | Hitze wirkt auf |
| --- | --- |
| Verkäufe (jeder Verkauf ein wenig, viele Dealer im selben Viertel überproportional) | Zahl der Streifen im Viertel (`spiel/handel/logistik.js`) |
| Schüsse, Kämpfe, gefundene Bündel | Chance bei Kontrollen von Auto und Laster (`kontrollChance({ ..., hitze })`) |
| Laster, Produktion, Verdacht auf Gebäude | Festnahme von Dealern, danach Razzia genau dort |
| Hinweise von Rivalen und Verrätern | Preis der Bestechung: Grundpreis x (1 + Hitze/50) |
| | Kundschaft: ab 60 trauen sich weniger Kunden auf die Straße |
| | Lohn: Dealer wollen Gefahrenzulage |
| | Mieten, Bauwert und Bonität sinken leicht |

Sie sinkt langsam von selbst, schneller durch Verkaufspause, Schule und Spielplatz, Ansehen oder Bestechung des Reviers: `revierSchmieren {viertel}` (bar) senkt die Hitze dort und wirkt einen Tag. Wer immer wieder dasselbe Revier schmiert, zahlt mehr, weil die Beamten gierig werden, und irgendwann packt einer aus.

**Stufen der Staatsmacht** je Viertel, `imperium.einsatzstufe(viertelId)` -> 0..4, aus der Hitze, mit Trägheit (hoch erst nach 45 s über der Schwelle, runter erst 10 Punkte darunter, höchstens eine Stufe auf einmal):

| Stufe | ab Hitze | Was passiert |
| --- | --- | --- |
| 0 Ruhig | 0 | normale Streifen |
| 1 Aufmerksam | 30 | mehr Streifen, auch zu Fuß |
| 2 Ablösung | 55 | Das Revier wird ausgetauscht: neue, strenge Beamte. Laufende Bestechung dieses Reviers verfällt, neue kostet doppelt und kann abgelehnt werden. Erst nach etwa 2 Tagen findet man heraus, wer von den Neuen käuflich ist |
| 3 Sonderkommando | 75 | Straßensperren (`strassensperre`) an 1 bis 2 Zufahrten, zivile Fahnder (sehen aus wie Passanten, verraten sich durch Verhalten), gezielte Razzien |
| 4 Militär | 92 | Soldaten und Militärlaster (`militaer_s/_u/_o`), Ausgangssperre nachts, jeder wird kontrolliert, niemand verkauft. Polizei-Gunst hilft nicht mehr, nur Gunst beim Militär (teuer) oder Politik verkürzt es |

**Keine Ankündigung.** Wer nicht bei Informanten zahlt, merkt es erst, wenn er es sieht. Das Militär bleibt, bis die Hitze wirklich gefallen ist (unter 60, sinkt unter Besatzung nur langsam, meist mehrere Spieltage), und kann auf Nachbarviertel übergreifen, wenn dort auch viel läuft. Keine Obergrenze für besetzte Viertel. Auswege bleiben immer: arbeiten, Börse, Umland, Ausland, sehr teure Gunst. Gegen Soldaten zu kämpfen ist möglich, aber fast aussichtslos. Rivalen im Viertel leiden genauso, man kann ihnen das Militär also auf den Hals hetzen. Zuständig: Stufen, Fußtruppen, Razzien in `spiel/regeln/imperium.js`; Fahrzeuge und Sperren in `spiel/handel/logistik.js`.

Daraus folgt das Spiel: Ein gutes Viertel wird heiß, je besser es läuft. Man verteilt den Verkauf, wechselt die Viertel, zahlt oder lenkt die Polizei auf Rivalen. Gründe nennt das Spiel nur für das, was der Spieler selbst sieht oder erfährt (siehe Informationen).

## Informationen muss man sich kaufen

Das Spiel ist hart, und **Wissen ist eine Ware**. Ohne Quellen sieht der Spieler nur, was er oder seine Leute gerade selbst sehen. Hitze, Einsatzstufe, Razzien, Radarfallen, Streifen, Pläne der Rivalen, Verräter in den eigenen Reihen: alles verborgen, bis es jemand erzählt. Die Karte zeigt nur Bekanntes, mit Alter („Stand: vor 2 Tagen“).

**Wen man bezahlt und wofür** (nur bar, im Gespräch, in der Nähe):

| Person | Was sie verkauft |
| --- | --- |
| Passanten, Händler, Wirte | Gerüchte aus ihrem Viertel. Oft wissen sie nichts, manchmal stimmt es nicht. Billig |
| Streifenpolizist | nächste Razzia, Radarfallen, Streifenplan, wegschauen bei einem Laster (`dienst`), Ware durch eine Sperre bringen |
| Kommissar | wer gegen dich aussagt, wann das Revier ausgetauscht wird, Akte verschwinden lassen. Teuer |
| Soldat, Offizier | wann und wo das Militär kommt, Durchfahrt für Laster, Lieferung im Militärflugzeug |
| Beamter im Rathaus | Bauplätze, Bußgelder, Versteigerungen früher erfahren |
| Leute der Rivalen | nächster Angriff, Lager, Kasse. Können Doppelspiel treiben |

- **Einmal fragen** (`fragen {figur, thema, betrag}`) oder **fest bezahlen** (`informant {figur, lohnProTag}`): Dann meldet er sich von selbst, wenn er etwas erfährt.
- Jede Person hat verborgene Werte: `wissen` (kommt sie überhaupt an etwas heran), `ehrlich`, `gier`, `mut`. Man lernt sie nur durch Erfahrung kennen. Mehr Geld hilft, macht aus einem Ahnungslosen aber keinen Zeugen. Manche erfinden etwas, statt zuzugeben, dass sie nichts wissen.
- Eine Information hat Quelle, Alter und Sicherheit in Worten („schwört es“, „hat es gehört“), nie als Prozentzahl. Zwei unabhängige Quellen mit derselben Aussage sind viel wert. Ob es stimmte, stellt sich heraus und verändert, wie man der Quelle traut.
- Informanten können auffliegen (dann sind sie weg oder arbeiten gegen dich), von anderen überboten werden oder auch über **dich** reden. Mitspieler können deine Leute bezahlen und du ihre.
- Bestechen ist riskant: Strenge lehnen ab, und einige melden es (Fahndung).

**Beziehung und verdeckte Gebote** gelten für alle, die man bezahlen kann: Polizei, Soldaten, Beamte, Radio, Passanten, Händler, Leute der Rivalen, eigene Leute.

- **Niemand sieht, was andere zahlen**, auch nicht, dass überhaupt jemand anderes zahlt. Man kann die Person fragen (`fragen` mit Thema `wer_zahlt`): Je nach Beziehung, Gier und Angst sagt sie es, verlangt Geld dafür, weicht aus oder lügt. Andere Informanten können es ebenfalls wissen.
- Jede Person hat zu jedem Spieler und jeder Bande eine **Beziehung** (0..100), `spitzel.beziehung(figurId, wer = 'ich')`. Sie wächst mit Zeit und gemeinsamen Geschäften, pünktlicher Zahlung, Hilfe und gehaltenen Versprechen, und sinkt durch Geiz, Drohungen, verspätete Zahlung, Gewalt in ihrem Umfeld. Wer sich lange kennt, vertraut sich.
- Bei konkurrierenden Zahlungen zählt nicht nur das Geld: **Gewicht = Betrag x (0,5 + Beziehung/100) x (Treue der Person)**. Ein alter Bekannter bleibt also bei kleinerem Betrag, ein Fremder läuft zum Höchstbietenden. Sehr treue Leute melden von selbst: „Mir hat jemand Geld geboten.“ Das ersetzt das reine Höchstgebot beim Radio (der Moderator ist nur wenig treu).
- Der Spieler sieht die Beziehung nur in Worten („kennt dich kaum“, „vertraut dir“) und nur, wie die Person sich gibt. Wer gekauft ist, spielt sie weiter vor. Anzeichen gibt es: ausweichende Antworten, Tipps, die nicht stimmen, plötzlich neuer Anzug.
- Personen mit fester Rolle (Kommissar, Reviere, Moderatoren, Offizier, Beamter) gibt es im Mehrspieler nur einmal für alle. Zahlungen an sie: Ereignis `schmiergeld`, Stand unter `sender:<id>` bzw. `person:<id>`.

**Radiosender:** Es gibt nur zwei, `welle` (Radio Welle, im `zentrum`, hört jeder) und `pirat` (Piratensender im `hafen`, hören weniger, weiß mehr über die Straße). Hören kann jeder kostenlos, aber die Meldungen sind allgemein und oft Unsinn.

- `senderBieten {sender, betrag}` (bar, vor Ort): Das höchste Gewicht gilt für einen Spieltag, danach wird neu geboten. Überbotenes Geld ist zum größten Teil weg (30 % zurück), denn der Moderator nimmt von allen.
- **Wer am meisten zahlt**, hört die richtigen Meldungen und bestimmt, was die anderen hören: falsche Razzien, falsche Sperren, falsche Ruhe, ein Gerücht über einen Mitspieler oder eine Bande (`senderMeldung {sender, art, viertel|gegen}`, höchstens 3 am Tag, aus festen Vorlagen, kein freier Text).
- Wer weniger gezahlt hat, bekommt **keinen Hinweis** darauf. Der Moderator bedankt sich bei jedem gleich freundlich. Merken kann man es nur daran, dass Meldungen nicht stimmen, oder durch einen Informanten beim Sender.
- Falsche Meldungen sehen in `wissen` genauso aus wie richtige (Quelle: Sender). Rivalen bieten ebenfalls mit und fallen auch auf falsche Meldungen herein.
- Mehrspieler: Gebote über `netzRaus/netzRein` (Ereignis `sender`), Stand über `gebietRaus/gebietRein` mit der ID `sender:<id>`. Gleichstand entscheidet der Name. Werte prüfen und begrenzen.

```js
// spiel/leute/spitzel.js (ohne DOM)
export class Spitzel {
  constructor(imperium, stand = null); tick(dt); neuerTag()
  wissen        // [{ id, thema: 'razzia'|'militaer'|'revier'|'radar'|'streifen'|'hitze'|'angriff'|'lager'|'verraeter'|'geschaeft', text, viertel?, figur?, ort?, wert?, quelle, sicherheit: 1..3, zeit, gilt, bestaetigt: null|true|false }]
  informanten   // Map figurId -> { rolle, viertel, lohnProTag, treffer, fehler }
  dienste       // [{ figur, art, rest }]   gekaufte Gefälligkeiten: wegschauen, durchfahrt, warnen, akte
  weiss(thema, bezug) -> null | Eintrag    // für Oberfläche und Karte
  befehl(typ, daten) -> {ok,text}|null; moeglich(id); stand()
}
```

Befehle: `fragen {figur, thema, betrag}`, `informant {figur, lohnProTag}`, `informantEntlassen {figur}`, `dienst {figur, art, ziel?}`. Zieltypen: `informanten`, `gefragt`, `sender`. Orte in `spiel/stadt/welt.js`: `radio` (Bild `radio`, 4x3) und `pirat` (Bild `piratensender`, 3x2, Schuppen mit Antenne).

Vorwarnung bei Kontrollen (4 bis 6 s) bleibt, denn da meldet sich der eigene Fahrer oder man sieht den Wagen selbst.

## Technik

Statische Seite auf GitHub Pages: ES-Module, kein Build, keine Abhängigkeiten, keine externen URLs (keine CDNs, Fonts, Tracker). Deutsch in Bezeichnern, Oberfläche und Kommentaren. Kommentare nur, wo der Code das Warum nicht zeigt. Muss auf einem Mittelklasse-Handy mit 60 fps laufen.

**Jeder Browser simuliert sein eigenes Imperium** (eigene Leute, Passanten, Räuber, Polizei). Andere Spieler sieht man über `netz.senden`. Treffer gegen fremde Figuren sind Ereignisse, über die der Besitzer der getroffenen Figur entscheidet.

| Datei | Inhalt | Zuständig |
| --- | --- | --- |
| `spiel/stadt/welt.js` | Karten, Viertel, Orte, Kollision, Wegfindung (ohne DOM) | Welt |
| `spiel/anzeige/buehne.js` | Zeichnen auf Canvas: Boden, Objekte, Figuren, Effekte, Kamera | Welt |
| `spiel/regeln/imperium.js`, `tests/imperium.test.js` | alle Spielregeln (ohne DOM, ohne Netz) | Regeln |
| `spiel/handel/logistik.js`, `tests/logistik.test.js` | Laster, Lager, Straßen, Streifenwagen | Logistik |
| `spiel/geld/bank.js`, `spiel/leute/rivalen.js` mit Tests | Kredite, Beteiligungen, Verhalten der Banden | Finanzen |
| `spiel/leute/spitzel.js` mit Test | Informanten, Gerüchte, Gefälligkeiten | Spitzel |
| `spiel/leute/kreise.js` mit Test | Vertrauen, Verrat, Verhör | Spitzel |
| `spiel/handel/markt.js` mit Test | Lieferanten, Preise, Kunden, Felder | Markt |
| `spiel/handel/fahren.js` mit Test | eigenes Auto, Verkehr, Kontrollen, Bündel | Fahren |
| `spiel/geld/boerse.js`, `spiel/geld/kasino.js`, `spiel/geld/geschaefte.js` | Kurse, Glücksspiel, Versteigerungen (ohne DOM), je mit Tests | Geldspiele |
| `spiel/geld/geldspiele.js`, `spiel/geld/geldspiele.css` | Bildschirme für Arbeit, Börse, Kasino, Versteigerung | Geldspiele |
| `spiel/leute/geschichten.js` | Namen, Sprüche, Aufträge, Zufallsereignisse (reine Daten) | Geschichten |
| `spiel/anzeige/oberflaeche.js`, `spiel/anzeige/stil.css`, `index.html` | HUD, Dialoge, Menüs, Startseite | Oberfläche |
| `kunst/bauten.py` -> `bilder/bauten.webp`, `bilder/bauten.json` | Gebäude, Natur, Requisiten, Fahrzeuge | Kulisse |
| `kunst/figuren.py` -> `bilder/figuren/*.webp`, `bilder/figuren.json`, `bilder/portraits/*.webp` | Figuren | Figuren |
| `spiel/start/spiel.js`, `spiel/start/start.js`, `spiel/start/netz.js`, `relay/` | Verbindung von allem, Mehrspieler | Leitung |

Koordinaten: Weltpixel, 1 Feld = 48 px, x nach rechts, y nach unten. Position einer Figur = ihre Füße. Zeit in Sekunden, `dt` höchstens 0,1.

### spiel/stadt/welt.js

```js
export const FELD = 48;
export const KARTEN = {
  stadt: {
    id: 'stadt', name: 'Puerto Blanco', breite: 80, hoehe: 60,   // in Feldern
    boden: ['...'],            // Zeilen, ein Zeichen je Feld, Legende in BODEN
    objekte: [{ bild: 'haus_a', x, y, solide: [x0, y0, b, h] }],  // x,y = Anker in Weltpixeln; solide relativ dazu oder null
    viertel: [{ id: 'hafen', name: 'Hafen', x, y, b, h, wohlstand: 1..3, rivale: 'vipern'|null }],  // Rechtecke in Weltpixeln, zusammen die ganze Karte
    orte: { versteck, kontakt, waffen, polizei, rathaus, kaserne, flugplatz, bootssteg, klub, laden, boerse, kasino },      // je { x, y, name }: begehbarer Punkt davor
  },
  plantage: { /* Dschungel im Ausland, kleiner: orte: flugplatz, labor, dorf, versteck, kaserne */ },
};
export function blockiert(karte, x, y, radius = 12)      // karte = ID
export function viertelBei(karte, x, y)                  // Viertel-Objekt
export function weg(karte, von, nach)                    // [{x,y},...] über begehbare Felder (A*, schnell genug für 60 Figuren), [] wenn unmöglich
export function zufallspunkt(karte, viertelId, zufall)   // begehbarer Punkt, bevorzugt Gehweg
export function freieSicht(karte, a, b)                  // für Schüsse
```

`stadt` hat 8 Viertel: `hafen, altstadt, markt, villen, industrie, strand, siedlung, zentrum`. Rivalen: `vipern` und `krone`.

### spiel/anzeige/buehne.js

```js
export class Buehne {
  constructor(canvas)
  async laden(fortschritt)                 // lädt Bilder; funktioniert auch, wenn einzelne fehlen (Platzhalter)
  zeichnen(szene, dt)                      // einmal pro Bild
  zuWelt(clientX, clientY) -> {x,y}        // Bildschirm -> Welt
  figurBei(clientX, clientY) -> id|null    // großzügige Trefferfläche für Finger
  ortBei(clientX, clientY) -> ortId|null
}
szene = { karte: 'stadt', kamera: {x,y}, figuren: [Figur], gebiete: Map, ziel: {x,y}|null, auswahl: id|null,
          effekte: [{ typ: 'schuss'|'treffer'|'geld'|'text'|'staub', x, y, zuX, zuY, text }],  // nur die neuen seit dem letzten Bild
          tageszeit: 0..1, ich: id, hinweise: [{x,y,text}] }
```

### Figur (gemeinsames Datenformat)

```js
{ id: 'n12', art: 'spieler|dealer|kaempfer|laeufer|arbeiter|passant|polizist|soldat|raeuber|rivale|haendler|kontakt|politiker|bote',
  aussehen: 'spieler_a', name: 'Rico', karte: 'stadt', x, y, richtung: 'unten'|'oben'|'links'|'rechts',
  animation: 'stehen'|'gehen'|'zielen'|'liegen', leben, maxLeben, waffe: 'keine'|'messer'|'pistole'|'mp',
  besitzer: null|'ich'|<Netz-ID>|'vipern'|'krone'|'polizei', feind: bool,
  werte: { verkauf, kampf, tempo, loyalitaet },   // 1..5, mit Nachkommastellen
  erfahrung, auftrag: { typ, ... }, ware, geld, lohn, stimmung: 0..100, spruch: ''|'...' }
```

`aussehen`: `spieler_a..d, dealer_a..c, kaempfer_a..c, laeufer_a, arbeiter_a, passant_a..p, polizist, soldat, raeuber, vipern, krone, haendler, kontakt, politiker`. Je etwa zur Hälfte Frauen und Männer, verschiedene Hautfarben ohne Klischee-Zuordnung.

### bilder/figuren.json

`{ "breite": 96, "hoehe": 144, "ankerX": 48, "ankerY": 128, "massstab": 2, "spalten": 11, "animationen": { "gehen": [0,8], "stehen": [8,1], "zielen": [9,1], "liegen": [10,1] }, "zeilen": ["unten","links","rechts","oben"], "aussehen": ["spieler_a", ...] }`

Bilder: `bilder/figuren/<aussehen>.webp`, Zeile = Richtung, Spalte = [erste, Anzahl]. Im Spiel in halber Größe gezeichnet, Figur etwa 58 px hoch. Portraits: `bilder/portraits/<aussehen>.webp`, 256x256, Brustbild.

### bilder/bauten.json

`{ "massstab": 0.5, "bilder": { "haus_a": { "x", "y", "w", "h", "ax", "ay", "felder": [4,3] } } }` = Ausschnitt in `bauten.webp`, Anker im Ausschnitt, Grundfläche in Feldern. Anker = Mitte der Vorderkante am Boden, Grundfläche reicht vom Anker nach oben (kleineres y).

Namen (Grundfläche): `haus_a, haus_b, haus_c` (4x3), `wohnblock_a, wohnblock_b` (5x4), `laden_a, laden_b` (4x3), `villa` (6x4), `klub` (5x4), `versteck` (4x3), `polizei` (6x4), `rathaus` (7x4), `kaserne` (6x4), `waffenladen` (4x3), `lagerhalle` (6x4), `fabrik` (6x4), `hangar` (6x4), `labor` (5x3), `huette_a, huette_b` (3x2), `kirche` (4x4), `kasino` (6x4, Leuchtreklame), `boerse` (6x4, Säulen), `eckladen` (4x3, Lebensmittel); `baum_a, baum_b, palme_a, palme_b, busch_a, busch_b, blumen, fels, kaktus`; `laterne, bank, muell, hydrant, zaun_h, zaun_v, kiste, kisten, fass, stand_a, stand_b, brunnen, schild, liegestuhl, telefonzelle, container_a, container_b, kran`; `auto_a, auto_b, auto_c` (seitlich), `auto_v` (von vorn), `polizeiauto, boot, frachter, flugzeug`; `koffer, paket, geld` (kleine Gegenstände).

### spiel/regeln/imperium.js

```js
export class Imperium {
  constructor({ name, stand = null, zufall = Math.random })
  tick(dt, { dx, dy })               // Bewegungswunsch des Spielers, je -1..1
  befehl(typ, daten) -> { ok, text } // text: kurze Meldung für den Spieler, auch bei Misserfolg
  moeglich(figurOderOrtId) -> [{ befehl, daten, text, preis?, gesperrt? }]   // was man hier gerade tun kann, für die Oberfläche
  ich                                // Figur des Spielers
  figuren                            // Map id -> Figur, eigene Welt
  gebiete                            // Map viertelId -> { besitzer: null|'ich'|'vipern'|'krone'|<Spielername>, einfluss: 0..100 }
  konto                              // { geld, ware, lagerGeld, lagerWare, fahndung: 0..100, ruf, tag, tageszeit: 0..1 }
  wege                               // { boot: 0..3, flugzeug: 0..3, naechste: Sekunden, menge }
  gunst                              // { polizei, militaer, politik }: Restsekunden bzw. Stufe
  auftraege                          // [{ id, titel, text, fortschritt: 0..1, fertig }]
  entscheidung                       // null oder { id, titel, text, bild, wahl: [{ text }] }, Spiel läuft weiter
  abholen() -> [{ typ, ... }]        // seit dem letzten Aufruf: { typ:'meldung', text, art:'gut'|'schlecht'|'info' } und Effekte für die Bühne ({typ:'schuss',...})
  stand() -> JSON-Objekt             // Spielstand, unter 90.000 Zeichen
  // Mehrspieler
  sicht() -> Objekt                  // für die anderen: eigene Figuren auf das Nötigste gekürzt, unter 3500 Zeichen bei 40 Figuren
  fremde                             // Map Netz-ID -> { name, klan, figuren: [Figur] }, von spiel/start/spiel.js gesetzt
  netzRaus() -> [{ name, daten }]    // Ereignisse für andere Spieler
  netzRein(name, daten, vonId)
  gebietRaus() -> [{ id, wert }]     // geänderte Gebiete zum Speichern
  gebietRein(id, wert)
}
```

Befehle (`befehl(typ, daten)`): `anheuern {figur, als}`, `entlassen {figur}`, `auftrag {figur, auftrag}`, `einsammeln {figur}`, `wareGeben {figur, menge}`, `waffeGeben {figur, waffe}`, `lohn {figur, annehmen}`, `wareKaufen {menge}`, `waffeKaufen {waffe}`, `lagern {geld, ware}`, `entnehmen {geld, ware}`, `wegAusbauen {art}`, `bestechen {ziel}`, `ueberfallen {ort}`, `schiessen {x, y}`, `reisen {karte}`, `entscheiden {wahl}`, `sagen {text}`, `botschaft {figur, an, text}`, `klan {name}` (gründen, beitreten, `null` verlassen), `drohen {an, betrag}`.

Aufträge: `{typ:'folgen'}`, `{typ:'warten'}`, `{typ:'verkaufen', viertel}`, `{typ:'bewachen', figur|x,y}`, `{typ:'runde', stationen:[figurId|'versteck'|'kontakt']}`, `{typ:'angreifen', viertel}`, `{typ:'produzieren'}`, `{typ:'bote', an, text}`.

**Geld schaltet alles frei, nicht der Ruf.** Es gibt keine Chefs über dir, kein Telefon und keine Freischaltung durch Ruf. Eigenen Leuten kann man von Anfang an überall Befehle geben (Liste oder Karte). Nur was man in die Hand drückt oder bekommt (Geld, Ware, Waffen) und Gespräche mit Fremden gehen nur in der Nähe (90 px). Einen Vorarbeiter kann man jederzeit bezahlen: Befehl `befoerdern {figur}` macht einen Läufer dazu, er plant seine Runde selbst.

### spiel/geld/boerse.js, spiel/geld/kasino.js, spiel/geld/geschaefte.js (ohne DOM)

```js
// spiel/geld/boerse.js: Kurse hängen nur von Zeit und Saat (Raumname) ab, so sehen alle im Raum dieselben Charts, ohne Netzverkehr
export const AKTIEN = [{ id, kuerzel, name, branche, risiko: 1..5 }];              // 6 erfundene Firmen
export function kurs(id, zeitMs, saat) -> Zahl > 0                                 // beliebige Zeit direkt berechenbar, schnell
export function kerzen(id, bisMs, anzahl, intervallMs, saat) -> [{ zeit, auf, hoch, tief, zu }]
export function nachricht(zeitMs, saat) -> null | { aktie, text }                  // Schlagzeilen, die zu Kurssprüngen passen, manchmal in die Irre führen
// spiel/geld/kasino.js
export function roulette(einsaetze, zufall) -> { zahl, farbe, auszahlung }         // einsaetze: [{ art, wert, betrag }]
export function automat(einsatz, zufall) -> { walzen: [..], auszahlung }
export function blackjackStart(einsatz, zufall) -> hand;  export function blackjackZug(hand, 'karte'|'halten'|'verdoppeln', zufall) -> hand   // hand als JSON, { ..., fertig, auszahlung }
// spiel/geld/geschaefte.js: welches Geschäft wann läuft, folgt nur aus Zeit und Saat
export function aktuellesGeschaeft(zeitMs, saat) -> null | { id, titel, text, art, werte, mindestgebot, endet }
```

`Imperium` bekommt zusätzlich `saat` im Konstruktor und `jetzt = () => Date.now()`, dazu:

- `depot`: `{ aktieId: { stueck, einstand, hebel } }`; Befehle `aktieKaufen {id, betrag, hebel}`, `aktieVerkaufen {id, anteil: 0..1}`. Kaufen und verkaufen geht nur an der Börse, die Kurse im Blick behalten überall. Kein Minus: Hebelpositionen werden vorher glattgestellt.
- `hand`: laufende Blackjack-Hand oder null; Befehl `wetten {spiel: 'roulette'|'automat'|'blackjack', einsatz, einsaetze, zug}` -> `{ ok, text, ergebnis }`, nur im Kasino, mit Tischlimit.
- `schicht`: null oder `{ rest, verdient }`; Befehle `arbeiten {}`, `trinkgeld {punkte}` (begrenzt), `schichtAbbrechen {}`. Während der Schicht kann man nicht laufen.
- `geschaeft`: null oder `{ ...aktuellesGeschaeft, hoechstgebot, hoechstbietender }`; Befehl `bieten {id, betrag}`. Gebote gehen im Mehrspieler über `netzRaus/netzRein` (Ereignis `gebot`); bezahlt wird erst beim Zuschlag.
- Gespielt wird nur mit Spielgeld aus dem Spiel. Verluste sind echt spürbar, keine Beinahe-Gewinn-Tricks, die Gewinnchancen stehen offen dabei.

`spiel/geld/geldspiele.js`: `export class Geldspiele { constructor(wurzel, { befehl }); oeffnen('laden'|'boerse'|'kasino'|'geschaeft', imperium, saat); aktualisieren(imperium); schliessen(); offen }`. `Oberflaeche.ortOeffnen` ruft für diese Orte den Rückruf `geldspiel(ort)` auf, statt einen eigenen Dialog zu zeigen.

### spiel/leute/geschichten.js

```js
export const NAMEN = { vor: [...], spitz: [...] };               // mindestens 80 / 60
export const SPRUECHE = { passant: [...], dealer: [...], ... };   // je Figurenart, dazu 'getroffen', 'bezahlt', 'gier', 'ueberfall', 'polizei'
export const AUFTRAEGE = [{ id, kapitel, titel, text, ziel: { typ, wert }, lohn: { geld, ruf }, danach }];
export const EREIGNISSE = [{ id, titel, text, bild, bedingung: { abRuf, abTag, mindLeute, viertel, abFahndung, abWeg }, gewicht,
                             wahl: [{ text, kosten, chance, gut: { text, wirkung }, schlecht: { text, wirkung } }] }];
export const wirkung = { geld, ware, ruf, fahndung, loyalitaet, einfluss, razzia: true, ueberfall: true, figur: 'kaempfer', verlierePerson: true }; // alle optional
```

Ziel-Typen: `leute, dealer, laeufer, geldVerdient, wareVerkauft, gebiete, weg (boot|flugzeug), bestochen, waffen, ueberfallen, reisen, produziert, kaempfe, ruf, tag, vermoegen, schichten, boerseGewinn, kasinoGewinn, geschaefte`.

## Regeln für alle, die mitbauen

- Nur die eigenen Dateien ändern, Schnittstellen genau einhalten. Fehlt etwas im Bauplan, die einfachste passende Lösung nehmen und im Abschlussbericht nennen.
- Nicht committen und nicht pushen, das macht die Leitung.
- Fremde Texte (Spielernamen, Nachrichten) sind nicht vertrauenswürdig: nur `textContent`, nie `innerHTML`. Netzdaten immer prüfen und begrenzen.
