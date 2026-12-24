OV.cls("Oberflaeche",{file:"spiel/anzeige/oberflaeche.js",purpose:"Alles über dem Spielfeld: Anzeigen, Menüs, Karte, Steuerkreis",
members:["+aktualisieren(imperium, netzInfo)", "+meldung(m)", "+figurOeffnen(id)", "+ortOeffnen(id)", "+schliessen()", "+richtung()", "-malen()", "-ausfuehren(a)", "-planen(auftrag)", "-tun(typ, daten)"],
flow:`flowchart TD
 A["Person oder Haus antippen"] --> B["moeglich() fragen: Was geht hier?"]
 B --> C["Menü mit Knöpfen"]
 C --> D{"Selbst oder schicken?"}
 D -->|selbst| E["ausfuehren(): Menge fragen, wenn nötig"]
 D -->|schicken| F["planen(): Person, Handlung, Ziel"]
 E --> G["Befehl ans Imperium"]
 F --> G
 G --> H["Antwort zeigen"]
 I["5-mal pro Sekunde: aktualisieren()"] --> J["malen(): nur Unterschiede ändern"]`});
