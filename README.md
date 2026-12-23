# Unser Spiel

Ein kleines Multiplayer-Spiel für den Browser, an dem alle mitbauen können.

**Spielen:** https://schwarzrene.github.io/weihnachts-zeitvertreib/
Wer denselben Link mit `?raum=...` öffnet, landet im selben Raum (Knopf „Freunde einladen“).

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
| `netz.js` | Klasse `Netz`: Verbindung zu den anderen, fertig zum Benutzen |
| `index.html` | die Seite drumherum |
| `relay/` | der Cloudflare-Teil, muss normalerweise nie geändert werden |

## Daten senden und speichern

```js
netz.senden({ x: 5, y: 2 });            // mein Zustand, geht an alle
netz.mitspieler;                        // Map: ID -> Zustand der anderen

netz.rufen('hupen', { laut: true });    // einmaliges Ereignis an alle anderen
netz.beiEreignis = (name, daten, id) => { /* ... */ };

netz.speichern('block:3,4', 'rot');     // für alle im Raum, bleibt gespeichert; null löscht
netz.welt.get('block:3,4');
```

Gut zu wissen:

- `senden` darf in jedem Bild aufgerufen werden, verschickt wird höchstens 15-mal pro Sekunde.
- `speichern` nur bei echten Änderungen aufrufen, nicht in jedem Bild. Mehr als 60 Nachrichten pro Sekunde trennen die Verbindung.
- Das Relay glaubt jedem Browser alles. Hier also nichts Geheimes verschicken oder speichern.

## Relay (nur für den Besitzer des Cloudflare-Accounts)

Änderungen in `relay/` werden absichtlich nicht automatisch veröffentlicht, so kann kein Push den Cloudflare-Account verändern. Testen und veröffentlichen:

```bash
cd relay
npm install
npm test
npx wrangler deploy
```
