OV.cls("Logistik",{file:"spiel/handel/logistik.js",purpose:"Laster, Lager, Straßen, Streifenwagen, Sperren, Bus und Zug",
members:["+fahrzeuge Map", "+bestand Map", "+sperren", "+tick(dt)", "+einlagern(platz, menge)", "+entnehmen(platz, menge)", "+ankunft(ort, menge)", "+reise(figur, ziel, mittel)", "+befehl(typ, daten)", "+moeglich(id)", "+stand()"],
flow:`flowchart TD
 A["Laster lädt"] --> B["fährt auf der Straße zum Ziel"]
 B --> C{"Sperre oder Kontrolle?"}
 C -->|nein| D["Ankunft"]
 C -->|ja| E["warten, durchkommen oder fliehen"]
 E -->|geschafft| D
 E -->|erwischt| F["Ware oder Laster weg"]
 D --> G{"Platz im Lager?"}
 G -->|ja| H["abladen"]
 G -->|nein| I["warten oder anderes Lager"]`});
