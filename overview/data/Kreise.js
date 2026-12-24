OV.cls("Kreise",{file:"spiel/leute/kreise.js, spiel/leute/leumund.js",purpose:"Vier Kreise des Vertrauens, Verrat, Verhör und dein Ruf",
members:["+gefangen Map", "+kreis(id) 1 bis 4", "+eindruck(id)", "+kennt(id)", "+verhaeltnis(a, b)", "+erinnern(art, daten)", "+festgenommen(figur, bei)", "+tick(dt)", "+neuerTag()", "+befehl(typ, daten)", "+stand()"],
flow:`flowchart TD
 A["Person arbeitet für dich"] --> B["sie sieht Orte und Leute und merkt sie sich"]
 B --> C["neuerTag(): Gründe für Verrat prüfen"]
 C -->|treu| B
 C -->|redet| D["andere erfahren, was sie weiß"]
 E["festgenommen()"] --> F["Verhör in Abschnitten"]
 F -->|schweigt| G["kommt später zurück"]
 F -->|redet| D
 H["Anwalt, Freikauf, Befreiung"] --> F`});
