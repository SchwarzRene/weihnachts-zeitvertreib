# Unser Spiel

Ein kleines Multiplayer-Spiel für den Browser, an dem alle mitbauen können.

**Spielen:** https://schwarzrene.github.io/weihnachts-zeitvertreib/
Namen eingeben und loslegen. Wer denselben Link mit `?raum=...` öffnet, kann demselben Raum beitreten (Knopf „Freunde einladen“).

## Mitbauen

Nach jedem Push auf `main` aktualisiert GitHub das Spiel von selbst, das dauert etwa eine Minute. Danach die Seite neu laden, notfalls mit Strg+F5. Ein Cloudflare-Zugang ist nicht nötig.

Am schnellsten geht es direkt auf GitHub: Datei öffnen, auf den Stift klicken, ändern, „Commit changes“.

Auf dem eigenen Computer:

```bash
git clone https://github.com/SchwarzRene/weihnachts-zeitvertreib.git
cd weihnachts-zeitvertreib
python3 -m http.server 8000
```

Dann http://localhost:8000 öffnen. Zum Testen denselben Link in zwei Fenstern öffnen. (Doppelklick auf `index.html` reicht nicht, es muss ein kleiner Webserver laufen.)

| Datei | Inhalt |
| --- | --- |
| `spiel.js` | Klasse `Spiel`: Spielregeln, Steuerung, Zeichnen. **Hier fangt ihr an.** |
| `spieler.js` | Klasse `Spieler`: Aussehen, Tempo und was über eine Figur verschickt wird |
| `start.js` | Name eingeben und Spiel starten |
| `netz.js` | Klasse `Netz`: Verbindung zu den anderen, fertig zum Benutzen |
| `index.html` | die Seite drumherum |
| `relay/` | der Cloudflare-Teil, muss normalerweise nie geändert werden |

## Alleine oder zusammen

Man gibt nur einen Namen ein, ohne Passwort. Danach gibt es zwei Möglichkeiten, die beide dieselbe Klasse benutzen:

```js
new Netz('anna');               // alleine: der Spielstand, der zu diesem Namen gehört
new Netz('anna', 'mein-raum');  // zusammen: alle im selben Raum
```

Wird es ein reines Singleplayer- oder Multiplayer-Spiel, einfach den anderen Knopf in `index.html` entfernen.

## Spezifikation

„Spiel“ heißt hier: ein gemeinsamer Raum oder der Spielstand eines einzelnen Spielers.

| Was | Grenze |
| --- | --- |
| Spieler gleichzeitig in einem Raum | 20 |
| Speicher pro Spiel | 200 MB |
| Speicher für alle Spiele zusammen | 5 GB (kostenloses Cloudflare-Kontingent) |
| Größe einer Nachricht (`senden`, `rufen`, `speichern`) | 4096 Zeichen, also etwa 4 KB |
| Größe eines Eintrags mit `ablegen` | 100.000 Zeichen, also etwa 100 KB |
| Einträge mit `speichern` pro Spiel | 20.000 |
| Einträge mit `ablegen` pro Spiel | beliebig viele, bis der Speicher voll ist |
| Positionen verschicken | automatisch höchstens 10-mal pro Sekunde |
| Nachrichten pro Spieler | 60 pro Sekunde, darüber wird die Verbindung getrennt |
| Spielername | 1 bis 12 Buchstaben oder Zahlen, auch `-` und `_`; groß und klein ist egal |
| Raumname | 1 bis 30 Zeichen: `a-z`, `0-9`, `-` |

**Spielzeit pro Tag** (grob geschätzt, kostenloses Kontingent für alle zusammen, neu ab 0 Uhr UTC):

| Spieler, die sich im selben Raum ständig bewegen | Spielzeit |
| --- | --- |
| alleine | praktisch unbegrenzt |
| 4 | etwa 14 Stunden |
| 20 | knapp 3 Stunden |

**Bilder und Töne** gehören als Dateien ins Repository, nicht in Nachrichten. Verschickt wird nur der Dateiname.

**Keine Passwörter:** Wer denselben Namen eingibt, bekommt denselben Spielstand. Also nichts Geheimes speichern. Das Relay prüft auch nicht, ob jemand mogelt.

## Daten senden und speichern

```js
netz.name;                              // mein Name
netz.namen;                             // Map: ID -> Name der anderen im Raum

netz.senden({ x: 5, y: 2 });            // mein Zustand, geht an alle
netz.mitspieler;                        // Map: ID -> Zustand der anderen

netz.rufen('hupen', { laut: true });    // einmaliges Ereignis an alle anderen
netz.beiEreignis = (name, daten, id) => { /* ... */ };

netz.speichern('block:3,4', 'rot');     // für alle im Raum, bleibt gespeichert; null löscht
netz.welt.get('block:3,4');             // beim Beitreten automatisch geladen

netz.ablegen('karte:1', { /* ... */ }); // für Großes, wird erst auf Abruf geladen
await netz.holen('karte:1');
```

Gut zu wissen:

- `senden` darf in jedem Bild aufgerufen werden, verschickt wird höchstens 10-mal pro Sekunde.
- `speichern` nur bei echten Änderungen aufrufen, nicht in jedem Bild.

## Relay (nur für den Besitzer des Cloudflare-Accounts)

Änderungen in `relay/` werden absichtlich nicht automatisch veröffentlicht, so kann kein Push den Cloudflare-Account verändern. Testen und veröffentlichen:

```bash
cd relay
npm install
npm test
npx wrangler deploy
```
