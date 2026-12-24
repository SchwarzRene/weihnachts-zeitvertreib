OV.cls("Bewohner",{file:"spiel/stadt/bewohner.js",purpose:"Tausend Einwohner mit Tagesablauf, für alle im Raum gleich",
members:["+wirte Wirte", "+mannschaften Mannschaften", "+person(wen)", "+anzahl(ziel, ms)", "+gaeste(ort, ms)", "+nahe(x, y, r)", "+hoeren(x, y, laut)", "+eingestellt(figur, preis)", "+anzeige(bild)", "+tick(dt)", "+befehl(typ, daten)"],
flow:`flowchart TD
 A["Uhr des Raums"] --> B["Plan je Person: daheim, Arbeit, Lokal"]
 B --> C["zählen, wer wo ist"]
 C --> D["Gäste für Wirte, Kunden für den Markt"]
 B --> E{"In der Nähe des Bildschirms?"}
 E -->|ja| F["wird zu einer Figur"]
 E -->|nein| G["bleibt nur eine Rechnung"]
 H["Schuss fällt"] --> I["hoeren(): wer hat es gehört und gesehen?"]`});
