OV.cls("Spieler",{file:"spieler.js",purpose:"Eine Figur: du selbst oder ein Mitspieler",
members:["+laufen(dx, dy, dt, breite, hoehe)","+folgen(daten, dt)","+daten()","+zeichnen(ctx)"],
flow:`flowchart TD
 A{Wer?} -->|ich| B["laufen()"] --> C["daten() verschicken"]
 A -->|Mitspieler| D["folgen()"]
 C --> E["zeichnen()"]
 D --> E`});
