<h1 align="center">Schneekönig</h1>

<p align="center"><a href="https://schwarzrene.github.io/weihnachts-zeitvertreib/"><img src="doku/bilder/titel.webp" alt="Startbild von Schneekönig: eine Straße mit Palmen im Sonnenuntergang" width="100%"></a></p>

<p align="center"><b><a href="https://schwarzrene.github.io/weihnachts-zeitvertreib/">Jetzt im Browser spielen</a></b><br>alleine oder mit bis zu 20 Leuten in derselben Stadt</p>

Puerto Blanco, Sommer 1984. Du hast 200 Dollar und ein altes Auto. Der Rest liegt an dir.

<img src="doku/bilder/zuhause.webp" alt="Rosa steht morgens vor ihrem Haus, daneben ihr altes Auto" width="100%">

Hier fängst du an: morgens vor deiner Haustür.

<table>
<tr>
<td width="50%"><img src="doku/bilder/innenstadt.webp" alt="Innenstadt mit Hochhäusern und Marktständen"><br>Mittags ist in der Innenstadt viel los.</td>
<td width="50%"><img src="doku/bilder/klub.webp" alt="Schlange vor einem Klub mit Neonlicht"><br>Nachts stehen sie vor dem Klub Schlange.</td>
</tr>
<tr>
<td><img src="doku/bilder/hauskauf.webp" alt="Ein Haus mit Verkaufsschild und Kaufmenü"><br>Mit genug Geld kaufst du dir ein Haus.</td>
<td><img src="doku/bilder/fahren.webp" alt="Das eigene Auto fährt abends durch das Industrieviertel"><br>Im Auto gelten Tempolimits. Meistens.</td>
</tr>
<tr>
<td><img src="doku/bilder/zu-zweit.webp" alt="Rosa und Milo stehen zusammen vor dem Rathaus"><br>Rosa und Milo treffen sich vor dem Rathaus.</td>
<td><img src="doku/bilder/boerse.webp" alt="Die Börse mit Kursen und Kaufknopf"><br>An der Börse geht es rauf oder runter.</td>
</tr>
</table>

## Die Stadt

<img src="doku/bilder/stadtplan.webp" alt="Karte der ganzen Stadt mit Fluss, Hafen, Flughafen und Hochhäusern" width="100%">

Das ist ganz Puerto Blanco, vom Flughafen bis zum Hafen.

## Auch auf dem Handy

<table>
<tr>
<td width="50%"><img src="doku/bilder/handy.webp" alt="Das Spiel auf dem Handy"><br>Mit dem Kreis läufst du, der Rest geht mit Antippen.</td>
<td width="50%"><img src="doku/bilder/handy-karte.webp" alt="Die Karte auf dem Handy"><br>Auf der Karte findest du Läden, Lokale und Leute.</td>
</tr>
</table>

## Steuerung

| Taste | Wirkung |
| --- | --- |
| W A S D oder Pfeile | laufen und fahren |
| Shift | rennen, im Auto Vollgas |
| Klick | hinlaufen, oder Person, Haus und Auto öffnen |
| E | ein- und aussteigen |
| Maus und Leertaste | zielen und schießen, wenn du eine Waffe hast (Handy: roten Knopf zum Ziel ziehen, loslassen) |
| 1 bis 8, T | Menüs |
| Esc | zurück |

## Mitbauen

```bash
git clone https://github.com/SchwarzRene/weihnachts-zeitvertreib.git
cd weihnachts-zeitvertreib
python3 -m http.server 8000
```

Dann http://localhost:8000 öffnen und **mit einem anderen Namen** testen, sonst änderst du deinen echten Spielstand. Oder direkt auf GitHub bearbeiten: Was in `main` landet, ist nach etwa einer Minute online.

- **[Zu mehreren mit Claude](doku/MITBAUEN.md#zu-mehreren-mit-claude)**: jeder auf seinem Zweig, Claude warnt bei Überschneidungen
- **[Anleitung mit Beispielen](doku/MITBAUEN.md)**: Ereignisse, Preise, Bilder, Mehrspieler
- **[Technik](doku/TECHNIK.md)**: alle Dateien, Speichern, Grenzen

```text
weihnachts-zeitvertreib
├── index.html      die Startseite
├── spiel
│   ├── start       Start, Tasten und Verbindung
│   ├── regeln      was im Spiel erlaubt ist, alle Zahlen
│   ├── stadt       Karte, Häuser, Bewohner, Lokale
│   ├── leute       Texte, Banden, Spitzel, Aussehen
│   ├── geld        Bank, Börse, Kasino
│   ├── handel      Ware, Laster, Autos
│   └── anzeige     Zeichnen und Menüs
├── bilder          fertige Pixelbilder
├── kunst           Programme, die sie zeichnen
├── tests           prüfen, ob noch alles geht
├── ziele           wer gerade was baut
├── werkzeug        Abgleich mit den anderen
├── relay           verbindet die Spieler
├── overview        Übersicht zum Anklicken
└── doku            Anleitungen
```
