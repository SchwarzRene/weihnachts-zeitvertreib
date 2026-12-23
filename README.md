# Schneeballschlacht

Ein weihnachtliches Multiplayer-Spiel für den Browser, für 2 bis 8 Spieler pro Raum. Wer zuerst 10 Gegner ausschaltet, gewinnt die Runde.

- **Computer:** laufen mit WASD oder Pfeiltasten, zielen und werfen mit der Maus
- **Handy:** links ziehen zum Laufen, rechts ziehen zum Werfen
- **Freunde einladen:** Knopf oben rechts. Wer denselben Link öffnet, landet im selben Raum.

## Auf dem eigenen Computer starten

Du brauchst [Node.js](https://nodejs.org) ab Version 22.19.

```bash
git clone https://github.com/SchwarzRene/weihnachts-zeitvertreib.git
cd weihnachts-zeitvertreib
npm install
npm start
```

Dann http://localhost:8787 öffnen, zum Ausprobieren in zwei Fenstern mit demselben Link. Änderungen am Code werden automatisch übernommen, die Seite danach neu laden. Einen Cloudflare-Account braucht man dafür nicht.

## Wo ändere ich was?

| Ich möchte … | Datei |
| --- | --- |
| Tempo, Leben, Punkte zum Sieg ändern | `einstellungen.js` |
| die Karte umbauen | `karte.js` |
| neue Spielregeln einbauen | `spiel.js` |
| das Aussehen oder die Steuerung ändern | `public/client.js`, `public/index.html` |
| Räume, Verbindungen, Siegerliste ändern | `server.js` |

Einen Überblick mit Diagrammen gibt es in `overview/index.html` (lokal im Browser öffnen).

## Zusammen daran arbeiten

1. Eigenen Branch anlegen: `git switch -c meine-idee`
2. Ändern, ausprobieren und `npm test` laufen lassen
3. `git add -A`, `git commit -m "Was ich geändert habe"`, `git push -u origin meine-idee`
4. Auf GitHub einen Pull Request öffnen

## Online

Das Spiel läuft als Cloudflare Worker. Jeder Raum ist ein Durable Object und speichert seine Siegerliste selbst.
Jeder Push auf `main` wird automatisch gebaut und veröffentlicht. Von Hand geht es mit `npm run deploy` (mit Zugang zum Cloudflare-Account).
