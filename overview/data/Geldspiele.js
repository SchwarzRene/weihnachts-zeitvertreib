OV.cls("Geldspiele",{file:"spiel/geld/geldspiele.js",purpose:"Bildschirme für Laden, Börse, Kasino, Versteigerung und Bank",
members:["+offen bool", "+oeffnen(ort, imperium, saat) bool", "+aktualisieren(imperium)", "+schliessen()", "-kontoZeigen()", "-melde(text)"],
flow:`flowchart TD
 A["oeffnen(ort)"] --> B["passenden Bildschirm bauen"]
 B --> C["10-mal pro Sekunde: takt()"] --> C
 C --> D["Spieler drückt einen Knopf"]
 D --> E["Befehl ans Imperium"]
 E --> F["Ergebnis und Konto zeigen"] --> C
 C -->|Gehen oder Esc| G["schliessen()"]`});
