OV.cls("Imperium",{file:"spiel/regeln/imperium.js",purpose:"Das ganze Spiel eines Spielers, ohne Anzeige und ohne Netz",
members:["+konto", "+figuren Map", "+gebiete Map", "+bauten Map", "+tick(dt, eingabe)", "+befehl(typ, daten)", "+moeglich(id)", "+zahlen(betrag, art) bool", "+melden(text, art)", "+netzRein(name, daten, vonId)", "+sicht()", "+stand()"],
flow:`flowchart TD
 A["tick(dt, eingabe)"] --> B{"Neuer Spieltag?"}
 B -->|ja| C["Löhne zahlen, neuerTag() bei den Bereichen"] --> D
 B -->|nein| D["Fahren und eigene Figur bewegen"]
 D --> E["tick() der Bereiche: Logistik, Markt, Finanzen, Rivalen, Spitzel, Kreise, Bewohner"]
 E --> F["jede Figur handelt"]
 F --> G["Sekundenaufgaben, auf zehn Abschnitte verteilt"]
 H["befehl() und moeglich()"] --> I["spiel/regeln/befehle.js"]
 S["stand()"] --> T["alles für den Spielstand einsammeln"]`});
