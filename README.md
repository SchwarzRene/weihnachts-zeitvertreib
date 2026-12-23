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

## Welchen Befehl nehme ich?

| Ich möchte … | Befehl | Grenze |
| --- | --- | --- |
| ständig zeigen, wo ich bin | `senden` | ca. 4 KB |
| einmal etwas mitteilen, z. B. einen Treffer | `rufen` | ca. 4 KB |
| etwas Kleines dauerhaft für alle ändern, z. B. einen Block | `speichern` | ca. 4 KB |
| etwas Großes speichern, z. B. eine Karte | `ablegen` und `holen` | ca. 100 KB pro Eintrag |

Kleine Nachrichten gehen sofort an alle im Raum. Große Einträge bekommt nur, wer sie mit `holen` abholt, sonst würde das Spiel ruckeln.

### Eigene Daten verschicken, z. B. Material

Man kann alles verschicken, was in JSON passt: Zahlen, Texte, Listen, Objekte. Am Relay muss dafür nichts geändert werden. In `spieler.js`:

1. im `constructor` einen Startwert setzen: `this.material = 'holz';`
2. in `daten()` mitschicken: `material: this.material`
3. in `folgen()` bei den anderen übernehmen: `this.material = daten.material;`

### Eine Karte übertragen

```js
// Wer die Karte hat, legt sie ab und sagt den anderen Bescheid
netz.ablegen('karte:1', meineKarte);
netz.rufen('neueKarte', 'karte:1');

// Alle anderen holen sie ab
netz.beiEreignis = async (name, daten) => {
  if (name === 'neueKarte') karte = await netz.holen(daten);
};
```

Wer erst später beitritt, hat den Ruf verpasst. Deshalb die Karte auch beim Start holen, in `netz.beiBereit`. Gibt es sie noch nicht, liefert `holen` den Wert `null`.

**Größer als 100 KB?** In Stücke aufteilen, z. B. `karte:0,0`, `karte:0,1` und so weiter. Dann muss auch jeder nur die Stücke in seiner Nähe laden.

**Karten, die sich nie ändern,** einfach als Datei ins Repository legen und mit `await (await fetch('karte.json')).json()` laden. Dafür gelten die Grenzen nicht.

## Relay (nur für den Besitzer des Cloudflare-Accounts)

Änderungen in `relay/` werden absichtlich nicht automatisch veröffentlicht, so kann kein Push den Cloudflare-Account verändern. Testen und veröffentlichen:

```bash
cd relay
npm install
npm test
npx wrangler deploy
```
