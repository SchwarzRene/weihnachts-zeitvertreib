OV.cls("Mannschaften",{file:"spiel/leute/mannschaften.js",purpose:"Ein Vorarbeiter führt bis zu 25 Leute, gehört zu Bewohner",
members:["+liste Map", "+gesichter Map", "+personen", "+schutz(viertel) 0 bis 1", "+haende(karte)", "+tick(dt)", "+befehl(typ, daten)", "+moeglich(id)", "+zustand(id)", "+stand()"],
flow:`flowchart TD
 A["Vorarbeiter gründet eine Gruppe"] --> B{Aufgabe}
 B -->|Verkauf| C["holt Ware von zu Hause und verkauft im Viertel"]
 B -->|Wache| D["schützt ein Viertel"]
 B -->|Feld| E["arbeitet auf den Feldern"]
 C --> F["bringt das Geld heim"]
 F --> G["neuer Tag: Lohn für alle"]
 D --> G
 E --> G`});
