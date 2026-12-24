# Technik

Welche Datei was macht, wie gespeichert wird und wo die Grenzen liegen. Zurück zur [Startseite](../README.md). Anleitungen zum Ändern stehen in [MITBAUEN.md](MITBAUEN.md).

- [Welche Datei macht was?](#welche-datei-macht-was)
- [Speichern und Räume](#speichern-und-räume)
- [Grenzen des Relays](#grenzen-des-relays)
- [Relay veröffentlichen](#relay-nur-für-den-besitzer-des-cloudflare-kontos)

Klassen und Abläufe zum Anklicken: `overview/index.html` auf dem eigenen Computer öffnen.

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
| `spiel/regeln/rennen.js` | Puste beim Rennen, und wie es auf andere wirkt |
| `spiel/regeln/orte.js` | den nächsten Laden, Kontakt oder Waffenladen finden |
| `spiel/regeln/sichtungen.js` | was die Karte von Polizei, Rivalen und Mitspielern zeigen darf |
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
| `spiel/handel/waren.js` | Gras, Schnee und LSD zusammen in einem Behälter, wird noch eingebaut |
| `spiel/leute/rivalen.js` | Klasse `Rivalen`: die Banden Vipern, Krone und Docks |
| `spiel/handel/logistik.js` | Klasse `Logistik`: Laster, Lager, Straßen, Streifenwagen, Sperren |
| `spiel/handel/fahren.js` | Klasse `Fahren`: eigenes Auto, Verkehrsregeln, Kontrollen, Verfolgung |
| `spiel/leute/spitzel.js` | Klasse `Spitzel`: Informanten, Gerüchte, Radio |
| `spiel/leute/kreise.js` | Klasse `Kreise`: wem du vertraust, Verrat, Verhör |
| `spiel/leute/leumund.js` | dein Ruf bei den Leuten und wer sich mit wem versteht, gehört zu `spiel/leute/kreise.js` |
| `spiel/stadt/haeuser.js` | Klasse `Haeuser`: eigenes Zuhause, Häuser kaufen, Umzug |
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
| `tests/` | Tests, meist einer je großer Datei |
| `overview/` | Übersicht zum Anklicken: Klassen und Abläufe, einfach `overview/index.html` öffnen |
| `doku/MITBAUEN.md` | Anleitung mit Beispielen |
| `doku/bilder/` | die Bilder der Startseite |
| `doku/BAUPLAN.md` | Ideen und Absprachen. Nicht alles darin ist schon gebaut. |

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

## Relay (nur für den Besitzer des Cloudflare-Kontos)

Änderungen in `relay/` werden absichtlich nicht automatisch veröffentlicht. So kann niemand mit einem Commit das Cloudflare-Konto verändern. Testen und veröffentlichen:

```bash
cd relay
npm install
npm test
npx wrangler deploy
```

Zum Ausprobieren startet `npm start` ein Relay auf dem eigenen Computer. Das Spiel benutzt es mit http://localhost:8000/?relay=ws://localhost:8787, dann landet auch nichts im echten Speicher. Das kann jeder machen, ein Cloudflare-Zugang ist dafür nicht nötig.
