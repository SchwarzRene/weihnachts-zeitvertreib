OV.cls("Geschichten",{file:"spiel/leute/geschichten.js",purpose:"Alle Texte: Namen, Sprüche, Aufträge, Ereignisse. Keine Klasse, nur Daten",
members:["+FIGUREN", "+NAMEN", "+SPRUECHE", "+KAPITEL", "+AUFTRAEGE", "+AUFTRAG_VORLAGEN", "+EREIGNISSE", "+ERINNERUNGEN", "+betrag(wert, topf)", "+einsetzen(text, werte)"],
flow:`flowchart TD
 A["spiel/regeln/geschichte.js: Zeit für ein Ereignis"] --> B["Bedingungen prüfen"]
 B --> C["nach Gewicht auslosen"]
 C --> D["Spieler wählt eine Antwort"]
 D --> E{"chance"}
 E -->|geschafft oder ohne chance| F["gut: Text und Wirkung"]
 E -->|nicht geschafft| G["schlecht: Text und Wirkung"]
 F --> H["folge: Ereignis an einem späteren Tag"]
 G --> H`});
