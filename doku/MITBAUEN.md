# Mitbauen

So ändert ihr etwas am Spiel, mit Beispielen zum Abschreiben. Zurück zur [Startseite](../README.md). Welche Datei was macht, steht in [TECHNIK.md](TECHNIK.md).

**Ich möchte …**

- [ein Ereignis hinzufügen](#ein-ereignis-hinzufügen)
- [einen Auftrag hinzufügen](#einen-auftrag-hinzufügen)
- [einen Preis oder eine Zahl ändern](#einen-preis-oder-eine-zahl-ändern)
- [eine Firma an die Börse bringen](#eine-firma-an-die-börse-bringen)
- [ein Bild zeichnen oder ersetzen](#ein-bild-zeichnen-oder-ersetzen)
- [ein Aussehen ändern oder hinzufügen](#ein-aussehen-ändern-oder-hinzufügen)
- [eigene Daten zwischen Spielern schicken](#eigene-daten-zwischen-spielern-schicken)
- [zu mehreren gleichzeitig bauen](#zu-mehreren-mit-claude)
- [prüfen, ob noch alles geht](#tests)
- [einen Fehler finden](#häufige-fehler)

## So geht es los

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

## Zu mehreren mit Claude

Jeder baut mit seinem eigenen Claude auf einem **eigenen Zweig**. Sagt ihm am Anfang einfach:

> Ich bin Mia. Ich möchte neue Klubs bauen.

Claude liest dann `CLAUDE.md` und macht den Rest: Zweig `mia` anlegen, euer Ziel in `ziele/mia.md` schreiben und nachsehen, woran die anderen arbeiten. Kommt ihr euch in die Quere, sagt Claude es euch, **bevor** etwas kaputtgeht. Seid ihr fertig, sagt „Stell es online“.

Selbst nachsehen:

```bash
node werkzeug/abgleich.mjs
```

## Rezepte

Alle Befehle gelten im Hauptordner, dort, wo `index.html` liegt.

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

`klasse` ist `riese`, `solide`, `wechselhaft` oder `zock`, von ruhig bis wild. Danach die Tests `bank`, `geldspiele`, `rivalen` und `spitzel` aus `tests/` laufen lassen.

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

## Tests

Tests prüfen, ob noch alles zusammenpasst. Ihr braucht dafür [Node.js](https://nodejs.org), Version 22 oder neuer. Zu installieren ist sonst nichts.

```bash
node --test tests/geschichten.test.js
```

Unten muss `fail 0` stehen. Sonst sagt die Meldung darüber, was fehlt, zum Beispiel ein doppelter Titel oder ein zu langer Text.

| Geändert | Test |
| --- | --- |
| `spiel/leute/geschichten.js` | `tests/geschichten.test.js` |
| alles in `spiel/regeln/` | `tests/imperium.test.js` |
| `spiel/geld/boerse.js`, `spiel/geld/bank.js` | `tests/bank.test.js`, `tests/geldspiele.test.js`, `tests/rivalen.test.js`, `tests/spitzel.test.js` |
| `spiel/stadt/welt.js` | `tests/welt.test.js` und `tests/bewohner.test.js` |
| andere Datei | der Test mit demselben Namen, wenn es ihn gibt |

Alle auf einmal, das dauert ein bis zwei Minuten:

```bash
node --test tests/*.test.js
```

## Häufige Fehler

| Was passiert | Woran es liegt |
| --- | --- |
| Die Seite bleibt beim Startbild oder reagiert nicht | Tippfehler im Code. Mit F12 die Konsole öffnen, dort stehen Datei und Zeile. |
| Doppelklick auf `index.html` geht nicht | Es muss der kleine Webserver laufen, siehe [So geht es los](#so-geht-es-los). |
| Meine Änderung ist nicht zu sehen | Alte Fassung im Browser. Strg+F5 drücken. Online eine Minute warten. |
| „Verbindung verloren, neuer Versuch …“ hört nicht auf | Kein Internet, oder die Seite läuft unter einer fremden Adresse. Das Relay erlaubt nur die Spielseite, `localhost` und `127.0.0.1`. Das Handy im WLAN über die Adresse des Computers geht nicht. |
| „Raum ist voll“ | Es sind schon 20 Leute drin. |
| Neues Ereignis kommt nie | `bedingung` passt nicht oder ist falsch geschrieben. Unbekannte Bedingungen sperren das Ereignis. |
| `SyntaxError` nach dem Einfügen | Meist fehlt ein Komma nach der letzten `}` oder ein Anführungszeichen. |
| Bild fehlt oder zeigt einen Platzhalter | Dateiname falsch. Groß und klein zählt, Umlaute vermeiden. |
| Eine Person sieht bei anderen falsch aus | Neues Aussehen nicht am Ende der Liste, oder jemand hat noch die alte Fassung offen. |
