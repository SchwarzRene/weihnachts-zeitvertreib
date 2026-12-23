OV.cls("Spiel",{file:"spiel.js",purpose:"Spielregeln ohne Netzwerk und Browser",
members:["+beitreten(name) id","+verlassen(id)","+eingabe(id, daten)","+tick(dt)","+zustand()","-starten(s)","-neueRunde()","-bewegen(s, dt)","-fliegen(b, dt) bool","-treffen(opfer, werfer)","-blockiert(x, y, r) bool"],
flow:`flowchart TD
 A["tick(dt)"] --> B{Sieger steht fest?}
 B -->|ja| C["Pause, dann neueRunde()"]
 B -->|nein| D["Spieler bewegen, Bälle werfen"]
 D --> E["Bälle fliegen lassen"]
 E --> F{Spieler getroffen?}
 F -->|ja| G["Leben weg, evtl. Punkt für den Werfer"]
 F -->|nein| H["Weiter bis Wand oder Reichweite"]`});
