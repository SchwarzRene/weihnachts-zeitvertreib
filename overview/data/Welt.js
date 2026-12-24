OV.cls("Welt",{file:"spiel/stadt/welt.js",purpose:"Karten, Orte, Hindernisse, Wege und Straßen. Keine Klasse, für alle Spieler gleich",
members:["+KARTEN", "+GEBAEUDE", "+blockiert(karte, x, y) bool", "+untergrund(karte, x, y)", "+viertelBei(karte, x, y)", "+weg(karte, von, nach)", "+strassenweg(karte, von, nach)", "+freieSicht(karte, a, b) bool", "+zufallspunkt(karte, viertel)"],
flow:`flowchart TD
 A["Datei wird geladen"] --> B["Karten stadt, plantage, hochland bauen"]
 B --> C["Boden und Straßen"] --> D["Häuser, dann Kleinkram auf freie Plätze"]
 D --> E["KARTEN ist fertig"]
 E --> F["weg(): Weg zu Fuß"]
 E --> G["strassenweg(): Weg für Fahrzeuge"]
 E --> H["blockiert(): steht dort etwas?"]`});
