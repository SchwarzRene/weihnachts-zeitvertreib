OV.cls("Spiel",{file:"spiel.js",purpose:"Das eigentliche Spiel: Regeln, Steuerung, Zeichnen",
members:["+bild(jetzt)","+mitspielerAktualisieren(dt)","+blockUmschalten(x, y)","+platzSpeichern()","+zeichnen()","+richtung()","+eingabeVerbinden()"],
flow:`flowchart TD
 A["bild()"] --> B["Eigene Figur bewegen"]
 B --> C["Netz.senden()"]
 C --> D["Mitspieler gleiten lassen"]
 D --> E["zeichnen()"] --> A
 F["Klick"] --> G["blockUmschalten()"] --> H["Netz.speichern()"]`});
