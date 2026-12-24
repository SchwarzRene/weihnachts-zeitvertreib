OV.cls("Spiel",{file:"spiel/start/spiel.js",purpose:"Verbindet Regeln, Zeichnen, Menüs und Netz und liest Tasten und Maus",
members:["+starten(bereit)", "+speichern()", "+bild(jetzt)", "+szene()", "+mitspielerAnwenden()", "+wertAnwenden(name, wert)", "+gebieteTeilen()", "+tippen(x, y)", "+auto()", "+eingabeVerbinden()"],
flow:`flowchart TD
 A["starten(): Bilder und Spielstand laden"] --> B["bild(): läuft in jedem Bild"]
 B --> C["Mitspieler übernehmen"] --> D["imperium.tick()"]
 D --> E["Meldungen an die Oberfläche"]
 E --> F["Rufe und eigene Sicht ans Netz"]
 F --> G["buehne.zeichnen(szene)"] --> B
 T["jede Sekunde"] --> U["gebieteTeilen(): Viertel für alle speichern"]
 V["alle 20 s und beim Verlassen"] --> W["speichern(): eigenen Stand ablegen"]`});
