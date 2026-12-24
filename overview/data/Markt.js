OV.cls("Markt",{file:"spiel/handel/markt.js",purpose:"Lieferanten, Preise, Kunden, Großhandel und eigene Felder",
members:["+lieferanten Map", "+preise Map", "+felder Map", "+einkauf(id, menge)", "+absatz(viertel, dealer, dt)", "+tick(dt)", "+neuerTag()", "+befehl(typ, daten)", "+gebietRaus()", "+gebietRein(id, wert)", "+stand()"],
flow:`flowchart TD
 A["einkauf(): Preis steigt, wenn der Vorrat sinkt"] --> B["Ware bei den Dealern"]
 B --> C["absatz(): Dealer verkauft im Viertel"]
 C --> D["Kunden vergleichen Preis, Güte und Sicherheit"]
 D -->|zufrieden| E["mehr Stammkunden"]
 D -->|zu teuer oder leer| F["Kunden gehen zur Konkurrenz"]
 G["Feld bestellen"] --> H["wächst"] --> I["ernten"]
 I --> J["wird zu eigener Ware"] --> B`});
