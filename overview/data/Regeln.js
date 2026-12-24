OV.cls("Regeln",{file:"spiel/regeln/",purpose:"Funktionen nach Themen, keine Klasse. Das Imperium ruft sie auf",
members:["werte: Preise und Zahlen", "befehle: was man tun kann", "handlungen: selbst oder schicken", "figuren: erzeugen und bewegen", "passanten: normale Leute", "handel: Verkauf und Löhne", "geld: Arbeit, Börse, Kasino", "bauten: Gebäude und Ansehen", "gebiete: Viertel", "kampf, gefahr, polizei", "geschichte: Aufträge und Ereignisse", "rennen: Puste und Auffallen", "orte, sichtungen, zustaendig", "netz: Mehrspieler"],
flow:`flowchart TD
 A["imperium.befehl(typ, daten)"] --> B{"In spiel/regeln/befehle.js bekannt?"}
 B -->|ja| C["prüfen: nah genug, genug Geld?"]
 B -->|nein| D["Fahren, Logistik, Markt, Finanzen, Rivalen, Spitzel, Kreise, Bewohner fragen"]
 C -->|nein| E["ok: false mit Grund"]
 C -->|ja| F["ausführen und Geld buchen"]
 D -->|einer kennt ihn| F
 D -->|keiner| E
 F --> G["ok: true mit Text"]`});
