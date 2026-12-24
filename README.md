# Schneekönig

Ein Spiel im Browser über einen normalen Menschen, der ins falsche Geschäft gerät. Puerto Blanco, Sommer 1984: Die Miete ist offen, du hast 200 Dollar und ein altes Auto. Ob du im Laden arbeitest, an der Börse zockst oder ein Imperium aufbaust, entscheidest du. Stadt, Leute und Banden sind erfunden.

**Spielen:** https://schwarzrene.github.io/weihnachts-zeitvertreib/

Du kannst alleine spielen oder mit bis zu 20 Leuten in derselben Stadt.

## So wird gespielt

1. Namen eingeben. Ein Passwort gibt es nicht.
2. **Alleine spielen** oder **Mit Freunden spielen** wählen. Bei Freunden entsteht ein eigener Raum. Den Link dazu kopiert der Knopf „Freunde einladen“.
3. Geld verdienen, Leute anheuern, Aufgaben abgeben. Das Menü „Ziele“ zeigt, was als Nächstes ansteht.

| Eingabe | Wirkung |
| --- | --- |
| W A S D oder Pfeiltasten | laufen und lenken |
| Klick auf den Boden | dorthin laufen |
| Klick auf Person, Haus oder Auto | zeigt, was dort geht |
| E | ins nächste Auto einsteigen oder aussteigen |
| Umschalttaste (Shift) im Auto | schneller als erlaubt fahren |
| Rechtsklick | dorthin schießen, wenn du eine Waffe hast |
| 1 bis 8 und T | Menüs öffnen, die schon freigeschaltet sind |
| Esc | zurück |

Auf dem Handy lenkst du mit dem Kreis unten links. Alles andere geht mit Antippen.

Ein Spieltag dauert 8 Minuten. Es gibt Tag und Nacht, und im selben Raum ist für alle gleichzeitig Nacht.

## Mitbauen

Ihr braucht nur ein GitHub-Konto mit Schreibrecht. Einen Zugang zu Cloudflare braucht ihr nicht.

**Direkt auf GitHub:** Datei öffnen, auf den Stift klicken, ändern, „Commit changes“. Alles, was im Zweig `main` landet, stellt GitHub von selbst online. Das dauert etwa eine Minute. Danach die Seite neu laden, notfalls mit Strg+F5.

**Auf dem eigenen Computer** könnt ihr vorher ausprobieren:

```bash
git clone https://github.com/SchwarzRene/weihnachts-zeitvertreib.git
cd weihnachts-zeitvertreib
python3 -m http.server 8000
```

Dann http://localhost:8000 öffnen. Nach jeder Änderung die Seite neu laden. Es gibt nichts zu installieren und nichts zu übersetzen: Der Browser lädt die Dateien so, wie sie sind.

**Nehmt zum Testen einen anderen Namen und einen eigenen Raum.** Auch das Spiel auf eurem Computer speichert im echten Speicher. Wer mit seinem normalen Namen testet, kann den eigenen Spielstand verändern.

- Alleine testen: Name `test-anna`, „Alleine spielen“.
- Zu zweit testen: http://localhost:8000/?raum=test-anna in zwei Fenstern öffnen und zwei verschiedene Namen eingeben.
- Ganz von vorne anfangen: anderen Namen oder anderen Raum nehmen.

## Welche Datei macht was?

### Start und Bild

| Datei | Inhalt |
| --- | --- |
| `index.html` | die Seite mit Startbild und Eingabefeld |
| `spiel/start/start.js` | Name eingeben, Spielart wählen, Spiel starten |
| `spiel/start/spiel.js` | Klasse `Spiel`: verbindet Regeln, Zeichnen, Menüs und Netz, liest Tasten und Maus |
| `spiel/anzeige/buehne.js` | Klasse `Buehne`: zeichnet die Welt als Pixelbild, mit Licht und Kamera |
| `spiel/anzeige/oberflaeche.js` | Klasse `Oberflaeche`: Anzeigen, Menüs, Karte, Steuerkreis |
| `spiel/geld/geldspiele.js` | Klasse `Geldspiele`: Bildschirme für Laden, Börse, Kasino, Versteigerung und Bank |
| `spiel/anzeige/stil.css` | Aussehen von Startseite und Menüs |
| `spiel/geld/geldspiele.css` | Aussehen der Bildschirme aus `spiel/geld/geldspiele.js` |
| `spiel/leute/baukasten.js` | setzt aus einem kurzen Code das Aussehen einer Person zusammen |

### Texte, Zahlen und Karte

| Datei | Inhalt |
| --- | --- |
| `spiel/leute/geschichten.js` | Namen, Sprüche, Aufträge, Zufallsereignisse. **Der beste Einstieg.** |
| `spiel/regeln/werte.js` | Preise und andere Zahlen zum Einstellen, dazu kleine Helfer |
| `spiel/stadt/welt.js` | Karten, Orte, Straßen, Hindernisse und Wege |

### Regeln

| Datei | Inhalt |
| --- | --- |
| `spiel/regeln/imperium.js` | Klasse `Imperium`: das ganze Spiel eines Spielers, ruft alle anderen Regeln auf |
| `spiel/regeln/befehle.js` | alle Befehle und was man wo gerade tun kann |
| `spiel/regeln/handlungen.js` | Handlungen, die du selbst tust oder jemandem aufträgst |
| `spiel/regeln/figuren.js` | Figuren erzeugen und bewegen |
| `spiel/regeln/passanten.js` | normale Leute auf der Straße |
| `spiel/regeln/handel.js` | Verkauf, Lieferungen von außen, Löhne, Stimmung |
| `spiel/regeln/geld.js` | Arbeiten, Börse, Kasino, Versteigerungen |
| `spiel/regeln/bauten.js` | Gebäude, sauberes Geld, Ansehen |
| `spiel/regeln/gebiete.js` | Viertel gewinnen und verlieren |
| `spiel/regeln/kampf.js` | Straßenkämpfe, Treffer, Beute |
| `spiel/regeln/gefahr.js` | Räuber, Bandenwachen, Angriffe |
| `spiel/regeln/polizei.js` | Aufmerksamkeit je Viertel, Streifen, Razzien, Militär |
| `spiel/regeln/zustaendig.js` | wer sich um ein Haus kümmert: aufpassen, reparieren, Ware abholen lassen |
| `spiel/regeln/geschichte.js` | wertet Aufträge, Ereignisse und Entscheidungen aus |
| `spiel/regeln/netz.js` | was andere Spieler sehen, und Prüfung von allem, was von ihnen kommt |

### Eigene Bereiche

| Datei | Inhalt |
| --- | --- |
| `spiel/geld/bank.js` | Klasse `Finanzen`: Bank, Kredithai, Anteile an Firmen |
| `spiel/geld/boerse.js` | Firmen, Kurse, Nachrichten, Kryptogeld |
| `spiel/geld/kasino.js` | Regeln für Roulette, Blackjack und Automat |
| `spiel/geld/geschaefte.js` | alle 3 Minuten ein Geschäft zum Ersteigern |
| `spiel/handel/markt.js` | Klasse `Markt`: Lieferanten, Preise, Kunden, eigene Felder |
| `spiel/leute/rivalen.js` | Klasse `Rivalen`: die Banden Vipern, Krone und Docks |
| `spiel/handel/logistik.js` | Klasse `Logistik`: Laster, Lager, Straßen, Streifenwagen, Sperren |
| `spiel/handel/fahren.js` | Klasse `Fahren`: eigenes Auto, Verkehrsregeln, Kontrollen, Verfolgung |
| `spiel/leute/spitzel.js` | Klasse `Spitzel`: Informanten, Gerüchte, Radio |
| `spiel/leute/kreise.js` | Klasse `Kreise`: wem du vertraust, Verrat, Verhör |
| `spiel/leute/leumund.js` | dein Ruf bei den Leuten und wer sich mit wem versteht, gehört zu `spiel/leute/kreise.js` |
| `spiel/stadt/bewohner.js` | Klasse `Bewohner`: tausend Einwohner mit Tagesablauf |
| `spiel/stadt/wirte.js` | Klasse `Wirte`: Klub, Bar und Restaurant als Abnehmer, gehört zu `spiel/stadt/bewohner.js` |
| `spiel/leute/mannschaften.js` | Klasse `Mannschaften`: Gruppen bis 25 Leute, gehört zu `spiel/stadt/bewohner.js` |

### Verbindung, Bilder und der Rest

| Datei | Inhalt |
| --- | --- |
| `spiel/start/netz.js` | Klasse `Netz`: Verbindung zu den anderen, fertig zum Benutzen |
| `relay/` | die Vermittlung bei Cloudflare, müsst ihr nicht ändern |
| `bilder/` | die fertigen Bilder, dazu JSON-Dateien mit Größen und Positionen |
| `kunst/bauten.py` | zeichnet Häuser, Pflanzen, Kleinkram und Fahrzeuge |
| `kunst/figuren.py` | zeichnet Leute und ihre Portraits |
| `kunst/palette.json` | alle erlaubten Farben |
| `*.test.js` | Tests, je einer für die Datei mit demselben Namen |
| `overview/` | Übersicht zum Anklicken: Klassen und Abläufe, einfach `overview/index.html` öffnen |
| `doku/BAUPLAN.md` | Ideen und Absprachen. Nicht alles darin ist schon gebaut. |

## Rezepte

Alle Beispiele könnt ihr so übernehmen. Danach immer den passenden Test laufen lassen (siehe [Tests](#tests)).

### Ein Ereignis hinzufügen

In `spiel/leute/geschichten.js` die Zeile `export const EREIGNISSE = [` suchen und direkt darunter einfügen:

```js
  {
    id: 'nachbar_katze', titel: 'Katze auf dem Dach', bild: 'passant_h', gewicht: 4, einmal: true, bedingung: { abTag: 2 },
    text: 'Die Katze vom Nachbarn sitzt auf deinem Dach und schreit seit Stunden. Der Nachbar steht unten und hält eine leere Dose Thunfisch hoch.',
    wahl: [
      { text: 'Selbst hinaufklettern', chance: 0.7,
        gut: { text: 'Die Katze kratzt, der Nachbar klatscht. Die halbe Straße hat zugesehen.', wirkung: { ansehen: 3 } },
        schlecht: { text: 'Die Katze springt allein herunter. Du brauchst eine Leiter.', wirkung: { ansehen: -1 } } },
      { text: 'Die Feuerwehr bezahlen', kosten: 50, gut: { text: 'Drei Mann, ein Wagen, eine beleidigte Katze.', wirkung: { ansehen: 2 } } },
    ],
  },
```

- `id` darf es nur einmal geben, `titel` auch.
- `bild` ist ein Portrait aus `bilder/portraits/`, ohne `.webp`. Der Test kennt davon `passant_a` bis `passant_h` und die Hauptfiguren.
- `gewicht` von 1 bis 10: je höher, desto öfter kommt es dran.
- `chance: 0.7` heißt: In 7 von 10 Fällen passiert `gut`, sonst `schlecht`. Ohne `chance` gibt es nur `gut`.
- Zwei oder drei Antworten. Mindestens eine davon ohne `kosten`.
- Welche Bedingungen und Wirkungen es gibt, steht ganz oben in `spiel/leute/geschichten.js` unter Punkt 6.

Zum Ausprobieren `gewicht` kurz auf `100000` stellen und `bedingung: {}` schreiben. In einem neuen Spiel kommt das erste Ereignis nach gut einer Minute. Danach beides zurückstellen.

### Einen Auftrag hinzufügen

In `spiel/leute/geschichten.js` direkt unter `export const AUFTRAEGE = [` einfügen:

```js
  {
    id: 'zweites_standbein', kapitel: 1, titel: 'Noch drei Schichten', sprecher: 'hedda', neben: true,
    text: 'Du kommst pünktlich, das ist hier schon fast verdächtig. Mach noch drei Schichten, dann lege ich etwas drauf.',
    abschluss: 'Drei Schichten, keine Dose zerbeult. Hier, das ist für dich.',
    ziel: { typ: 'schichten', wert: 3 }, lohn: { geld: 60, ruf: 1 }, danach: 'erste_schicht',
  },
```

- `danach` ist die `id` des Auftrags, der **vorher** fertig sein muss. `null` heißt: sofort.
- `neben: true` heißt freiwillig. Die Hauptgeschichte darf nie an einem freiwilligen Auftrag hängen.
- `sprecher` ist ein Name aus `FIGUREN` in derselben Datei, oder `null` für eigene Gedanken.
- Alle Zieltypen stehen oben in der Datei unter Punkt 4.

### Einen Preis oder eine Zahl ändern

In `spiel/regeln/werte.js` steht zum Beispiel:

```js
  pistole: { name: 'Pistole', reichweite: 230, schaden: 17, pause: 0.95, preis: 350, staerke: 2, laerm: 1 },
```

Aus `preis: 350` wird `preis: 300`, fertig. Weitere Stellen in derselben Datei:

| Name | Bedeutung |
| --- | --- |
| `START` | Geld am Anfang, bar und auf der Bank |
| `TAG` | Länge eines Spieltags in Sekunden |
| `WAFFEN` | Waffen: Preis, Reichweite, Schaden |
| `BAUTEN` | Gebäude: Preis, Bauzeit, Einnahme pro Tag |
| `VERSTECK` | Ausbau von Zuhause: Preis und Platz für Leute |
| `SCHICHT` | Arbeit im Laden: Dauer, Lohn, Trinkgeld |

Was die Ware im Einkauf kostet, steht in `spiel/handel/markt.js` unter `LIEFERANTEN`.

Im selben Raum sollten alle dieselbe Fassung haben. Nach einer Änderung laden also alle die Seite neu.

### Eine Firma an die Börse bringen

Eine neue Firma braucht fünf Einträge mit derselben `id`. Vier davon in `spiel/geld/boerse.js`:

```js
// 1. in AKTIEN, am Ende der Liste
  { id: 'eis', kuerzel: 'EIS', name: 'Eisfabrik Polo Sur', branche: 'Eisfabrik', risiko: 2, klasse: 'solide' },

// 2. in NACHFOLGER: So heißt die Firma nach einer Pleite
  eis: ['Eisfabrik Pingüino', 'Eisfabrik Tres Bolas'],

// 3. in EIGENART: Startkurs und wie wild der Kurs springt
  eis: { grund: 35, schwankung: 0.008, sprung: 0.4, haeufig: 0.3, spanne: 0.0015 },

// 4. in TEXTE: Schlagzeilen, {n} wird zum Firmennamen
  eis: {
    hoch: ['Hitzewelle: {n} kommt mit dem Rühren nicht nach'],
    runter: ['Stromausfall: {n} verkauft jetzt Suppe'],
    vor: ['{n} stellt morgen eine neue Sorte vor'],
  },
```

Und einer in `spiel/geld/bank.js`:

```js
// 5. in FIRMEN: Zahl der Anteile und der Vorteil für den Besitzer
  eis: { stuecke: 60000, boni: { ansehen: 1 }, bonusText: 'Freies Eis am Sonntag: jeden Tag 1 Ansehen' },
```

`klasse` ist `riese`, `solide`, `wechselhaft` oder `zock`, von ruhig bis wild. Danach die Tests `bank`, `geldspiele`, `rivalen` und `spitzel` laufen lassen.

### Ein Bild zeichnen oder ersetzen

Alle Bilder sind Pixelkunst. Ein Bildpunkt ist im Spiel zwei Punkte groß.

| Was | Größe |
| --- | --- |
| ein Feld auf der Karte | 24 × 24 Pixel |
| eine Figur | 24 × 40 Pixel, die Füße stehen bei x = 12, y = 37 |
| Bogen einer Figur in `bilder/figuren/` | 216 × 160 Pixel: 9 Spalten, 4 Zeilen |
| Portrait in `bilder/portraits/` | 64 × 64 Pixel |

Der Bogen hat die Zeilen „nach unten, links, rechts, oben“. Die Spalten 1 bis 6 sind Gehen, 7 ist Stehen, 8 ist Zielen, 9 ist Liegen.

**Farben** kommen nur aus `kunst/palette.json`. Licht kommt von links oben. Der Umriss ist dunkel, aber nie ganz schwarz.

#### Weg 1: mit Python

Einmal installieren:

```bash
pip install pillow numpy
```

In `kunst/bauten.py` ist jedes Bild eine Funktion. Ein kleiner Eimer, eingefügt direkt über `@sprite(1, 1)` von `def busch_a():`:

```python
@sprite(1, 1)
def eimer():
    b = B(16, 16, 8, 14)
    b.r(4, 5, 8, 9, "w4")
    b.r(4, 5, 2, 9, "t0")
    b.r(10, 5, 2, 9, "w5")
    b.r(4, 4, 8, 1, "t1")
    b.umriss("u0")
    return b
```

- `@sprite(1, 1)`: Das Ding belegt ein Feld.
- `B(16, 16, 8, 14)`: Zeichenfläche 16 × 16. Bei x = 8, y = 14 berührt es den Boden.
- `b.r(x, y, breite, hoehe, farbe)`: ein gefülltes Rechteck.
- `"w4"` ist eine Farbe: Reihe `wand`, Stufe 4, gezählt ab 0. Die Buchstaben stehen am Anfang der Datei unter `KUERZEL`.

Erst anschauen, dann alle Bilder neu packen:

```bash
python3 kunst/bauten.py --bogen probe.png 4 eimer sofa
python3 kunst/bauten.py
```

Der erste Befehl malt `probe.png` in vierfacher Größe. Diese Datei bitte nicht hochladen. Der zweite schreibt `bilder/bauten.webp` und `bilder/bauten.json`.

Damit der Eimer in der Stadt steht, kommt er in `spiel/stadt/welt.js` in die Liste `dinge` der Stadt. Sie fängt so an:

```js
  dinge: `brunnen 15.4,32.8
```

Daraus wird:

```js
  dinge: `eimer 45,17.2; brunnen 15.4,32.8
```

Der Rest der Zeile bleibt stehen. Die Zahlen sind Felder: erst nach rechts, dann nach unten. Hinter einem Namen dürfen mehrere Orte stehen, mit Leerzeichen getrennt. Ist an der Stelle schon etwas, lässt das Spiel den Eimer weg.

#### Weg 2: von Hand im Malprogramm

Jedes Programm für Pixelkunst geht, wenn es durchsichtigen Hintergrund kann.

**Eine Figur:** `bilder/figuren/passant_a.webp` öffnen, übermalen, die Größe nicht ändern. Das Programm kann kein WebP? Dann vorher und nachher umwandeln:

```bash
python3 -c "from PIL import Image; Image.open('bilder/figuren/passant_a.webp').save('passant_a.png')"
python3 -c "from PIL import Image; Image.open('passant_a.png').save('bilder/figuren/passant_a.webp', lossless=True, exact=True)"
```

`lossless=True` ist wichtig, sonst werden die Pixel matschig. Zum Bogen gehört das Portrait mit demselben Namen in `bilder/portraits/`.

**Ein Haus oder Ding:** als eigene Datei nach `bilder/` legen, zum Beispiel `bilder/eimer.png`. Dann in `bilder/bauten.json` unter `"bilder"` eintragen, wo es steht:

```json
    "eimer": {"x": 0, "y": 0, "w": 16, "h": 16, "ax": 8, "ay": 14, "felder": [1, 1], "datei": "eimer.png"},
```

`w` und `h` sind die Bildgröße, `ax` und `ay` der Punkt am Boden. Gibt es den Namen schon, wird das alte Bild ersetzt. Bei Gebäuden, die man selbst bauen kann (`haus_a`, `laden_a`, `hotel`, `spielplatz`, `schule`, `lagerhalle`, `landebahn`), nehmt lieber Weg 1: Das Baumenü beachtet `datei` nicht.

**Achtung:** `kunst/bauten.py` und `kunst/figuren.py` überschreiben, was ihr von Hand geändert habt. Wer von Hand malt, sagt den anderen Bescheid.

### Ein Aussehen ändern oder hinzufügen

**Ändern** ist leicht. In `kunst/figuren.py` hat jede Figur eine Zeile unter `FIGUREN`. Bei `"passant_a"` steht zum Beispiel `ober=("kleid", "gelb")`. Mit `"tuerkis"` statt `"gelb"` wird das Kleid türkis. Die Farbnamen stehen weiter oben unter `M`. Dann:

```bash
python3 kunst/figuren.py passant_a
```

**Hinzufügen** braucht vier Schritte:

1. In `kunst/figuren.py` unter `FIGUREN`, vor der Zeile mit `"polizist"`:

   ```python
       "passant_q": dict(haut=3, haare=("kurz", "braun"), brille="sonne", ober=("hemd", "tuerkis", "weiss"), aermel="kurz", hose="sand", schuh="leder", ort="palmen"),
   ```

2. `python3 kunst/figuren.py passant_q` ausführen. Das malt Bogen und Portrait und trägt den Namen in `bilder/figuren.json` ein.
3. In `spiel/regeln/figuren.js` unter `AUSSEHEN` bei `passant` den Namen `'passant_q'` ans Ende setzen. Direkt darunter in `NEUER` aus `[i-p]` ein `[i-q]` machen. So bleibt die Reihenfolge der alten Namen gleich. Das ist wichtig, denn übers Netz geht nur die Nummer in der Liste.
4. In `tests/imperium.test.js` prüft ein Test, dass `'passant_p'` der letzte Name ist. Dort `'passant_q'` eintragen.

Bei einer Frau kommt `frau=1` in die Zeile, ein `q` in den Text `'acegjlnp'` in `spiel/regeln/figuren.js` und der Name in `FESTE_FRAUEN` in `spiel/leute/baukasten.js`. Dann passen auch die Vornamen.

### Eigene Daten zwischen Spielern schicken

Man kann alles verschicken, was in JSON passt: Zahlen, Texte, Listen, Objekte. Am Relay muss dafür nichts geändert werden.

Beispiel: Mit H hupen, und alle anderen lesen es. Beides in `spiel/start/spiel.js`.

**Senden**, unter der Zeile mit `'KeyE'`:

```js
      if (e.code === 'KeyH' && !e.repeat) this.netz.rufen('hupen', {});
```

**Empfangen**, statt der Zeile, die mit `this.netz.beiEreignis =` anfängt:

```js
    this.netz.beiEreignis = (name, daten, id) => {
      if (name === 'hupen') this.oberflaeche.meldung({ text: `${this.netz.namen.get(id)} hupt.` });
      else this.imperium.netzRein(name, daten, id);
    };
```

Die Zeile mit `else` muss bleiben, sonst kommen Treffer, Gebote und Nachrichten nicht mehr an.

**Welchen Befehl nehme ich?**

| Ich möchte … | Befehl | Grenze |
| --- | --- | --- |
| ständig zeigen, wo ich bin | `senden` | 4.096 Zeichen |
| einmal etwas mitteilen | `rufen` | 4.096 Zeichen |
| etwas Kleines dauerhaft für alle speichern | `speichern` | 4.096 Zeichen |
| etwas Großes speichern | `ablegen` und `holen` | 100.000 Zeichen |

```js
netz.name;                                // mein Name
netz.namen;                               // Map: ID -> Name der anderen im Raum
netz.mitspieler;                          // Map: ID -> letzter Zustand der anderen

netz.rufen('hupen', { laut: true });      // geht einmal an alle anderen

netz.speichern('zettel:hafen', 'Hallo');  // bleibt im Raum gespeichert; null löscht
netz.welt.get('zettel:hafen');            // ist beim Beitreten schon geladen

netz.ablegen('karte:1', { /* ... */ });   // für Großes, die anderen erfahren davon nichts
await netz.holen('karte:1');              // null, wenn es nichts gibt
```

- `senden` benutzt das Spiel schon: In jedem Bild geht `imperium.sicht()` hinein. Was ständig sichtbar sein soll, kommt deshalb in die Funktion `sicht` in `spiel/regeln/netz.js`, und das Lesen in `sichtRein` daneben.
- `speichern` nur bei echten Änderungen aufrufen, nie in jedem Bild.
- Eigene Einträge nicht mit `reich:` anfangen lassen. Diese Namen gehören dem Spiel.
- Wer später beitritt, hat einen Ruf verpasst. Was bleiben soll, muss man speichern.
- Daten von anderen können Unsinn sein. Vor dem Benutzen prüfen, wie es `spiel/regeln/netz.js` vormacht.
- Bilder und Töne gehören als Dateien ins Repository, nicht in Nachrichten.

## Speichern und Räume

Das Relay ist ein kleines Programm bei Cloudflare. Es reicht Nachrichten weiter und speichert Daten. Spielregeln kennt es keine, die laufen alle im Browser.

- **Alleine:** Zu jedem Namen gehört ein Spielstand.
- **Mit Freunden:** Jeder Link mit `?raum=...` ist eine eigene Stadt. Jeder Name hat in jedem Raum einen eigenen Spielstand. Alleine und im Raum fängt man also getrennt an.
- **Gemeinsam im Raum** sind zum Beispiel Viertel, Gebäude, Felder und Vorräte der Lieferanten.
- **Gespeichert** wird alle 20 Sekunden und beim Verlassen der Seite.
- **Ohne Verbindung** startet das Spiel nicht. So kann kein leerer Anfang den alten Stand überschreiben.
- **Namen** haben 1 bis 12 Buchstaben oder Zahlen, auch `-` und `_`. Groß und klein ist egal.
- **Raumnamen** haben 1 bis 30 Zeichen aus `a-z`, `0-9` und `-`.
- **Derselbe Name zweimal im selben Raum** geht schief: Beide überschreiben sich den Spielstand.
- **Keine Passwörter:** Wer deinen Namen eingibt, bekommt deinen Spielstand. Also nichts Geheimes speichern. Das Relay prüft auch nicht, ob jemand mogelt.

## Grenzen des Relays

| Was | Grenze |
| --- | --- |
| Spieler gleichzeitig in einem Raum | 20 |
| Größe einer Nachricht (`senden`, `rufen`, `speichern`) | 4.096 Zeichen |
| Größe eines Eintrags mit `ablegen` | 100.000 Zeichen |
| Länge des Namens eines Eintrags | 100 Zeichen |
| Nachrichten pro Spieler | 60 pro Sekunde, darüber wird die Verbindung getrennt |
| Positionen | höchstens 5-mal pro Sekunde, das macht `spiel/start/netz.js` von selbst |
| Einträge mit `speichern` pro Raum | 20.000 |
| Speicher pro Raum | 200 MB |
| Speicher für alle Räume zusammen | 5 GB (kostenloses Angebot von Cloudflare) |

Bei den Zeichen zählt die ganze Nachricht mit, also auch Name und Klammern. Eine zu lange Nachricht kommt nicht an, oben steht dann „Eine Nachricht war zu lang.“ Ist ein Eintrag mit `ablegen` zu groß, wird er **ohne Meldung** verworfen.

**Spielzeit pro Tag:** Das kostenlose Angebot gilt für alle Räume zusammen und beginnt jeden Tag um 0 Uhr Weltzeit (UTC) neu. Grob gerechnet, wenn sich alle ständig bewegen:

| Spieler im selben Raum | Spielzeit |
| --- | --- |
| alleine | praktisch unbegrenzt, Positionen werden dann gar nicht verschickt |
| 4 | den ganzen Tag |
| 20 | gut 5 Stunden |

## Tests

Tests prüfen, ob noch alles zusammenpasst. Ihr braucht dafür [Node.js](https://nodejs.org), Version 22 oder neuer. Zu installieren ist sonst nichts.

```bash
node --test tests/geschichten.test.js
```

Unten muss `fail 0` stehen. Sonst sagt die Meldung darüber, was fehlt, zum Beispiel ein doppelter Titel oder ein zu langer Text.

| Geändert | Test |
| --- | --- |
| `spiel/leute/geschichten.js` | `tests/geschichten.test.js` |
| `regeln-*.js`, `spiel/regeln/imperium.js` | `tests/imperium.test.js` |
| `spiel/geld/boerse.js`, `spiel/geld/bank.js` | `tests/bank.test.js`, `tests/geldspiele.test.js`, `tests/rivalen.test.js`, `tests/spitzel.test.js` |
| `spiel/stadt/welt.js` | `tests/welt.test.js` |
| andere Datei | der Test mit demselben Namen, wenn es ihn gibt |

Alle auf einmal, das dauert ein bis zwei Minuten:

```bash
node --test *.test.js
```

## Häufige Fehler

| Was passiert | Woran es liegt |
| --- | --- |
| Die Seite bleibt beim Startbild oder reagiert nicht | Tippfehler im Code. Mit F12 die Konsole öffnen, dort stehen Datei und Zeile. |
| Doppelklick auf `index.html` geht nicht | Es muss der kleine Webserver laufen, siehe [Mitbauen](#mitbauen). |
| Meine Änderung ist nicht zu sehen | Alte Fassung im Browser. Strg+F5 drücken. Online eine Minute warten. |
| „Verbindung verloren, neuer Versuch …“ hört nicht auf | Kein Internet, oder die Seite läuft unter einer fremden Adresse. Das Relay erlaubt nur die Spielseite, `localhost` und `127.0.0.1`. Das Handy im WLAN über die Adresse des Computers geht nicht. |
| „Raum ist voll“ | Es sind schon 20 Leute drin. |
| Neues Ereignis kommt nie | `bedingung` passt nicht oder ist falsch geschrieben. Unbekannte Bedingungen sperren das Ereignis. |
| `SyntaxError` nach dem Einfügen | Meist fehlt ein Komma nach der letzten `}` oder ein Anführungszeichen. |
| Bild fehlt oder zeigt einen Platzhalter | Dateiname falsch. Groß und klein zählt, Umlaute vermeiden. |
| Eine Person sieht bei anderen falsch aus | Neues Aussehen nicht am Ende der Liste, oder jemand hat noch die alte Fassung offen. |

## Relay (nur für den Besitzer des Cloudflare-Kontos)

Änderungen in `relay/` werden absichtlich nicht automatisch veröffentlicht. So kann niemand mit einem Commit das Cloudflare-Konto verändern. Testen und veröffentlichen:

```bash
cd relay
npm install
npm test
npx wrangler deploy
```

Zum Ausprobieren startet `npm start` ein Relay auf dem eigenen Computer. Das Spiel benutzt es mit http://localhost:8000/?relay=ws://localhost:8787, dann landet auch nichts im echten Speicher. Das kann jeder machen, ein Cloudflare-Zugang ist dafür nicht nötig.
