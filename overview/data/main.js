OV.main({title:"Schneekönig",
classes:["Spiel", "Netz", "Raum", "Imperium", "Regeln", "Geschichten", "Buehne", "Welt", "Haeuser", "Oberflaeche", "Geldspiele", "Finanzen", "Rivalen", "Logistik", "Fahren", "Spitzel", "Kreise", "Markt", "Bewohner", "Wirte", "Mannschaften", "Baukasten"],
relations:`Spiel --> Netz : sendet und speichert
Netz --> Raum : WebSocket
Spiel --> Imperium : tick und Befehle
Spiel --> Buehne : zeichnet
Spiel --> Oberflaeche : Menüs
Spiel --> Geldspiele : öffnet
Buehne --> Welt : liest Karte
Buehne --> Baukasten : Figuren
Oberflaeche --> Baukasten : Portraits
Imperium --> Regeln : ruft auf
Regeln --> Geschichten : Texte
Regeln --> Welt : Orte und Wege
Imperium *-- Fahren
Imperium *-- Logistik
Imperium *-- Markt
Imperium *-- Finanzen
Imperium *-- Rivalen
Imperium *-- Spitzel
Imperium *-- Kreise
Imperium *-- Bewohner
Imperium *-- Haeuser
Haeuser --> Welt : Haustüren
Bewohner *-- Wirte
Bewohner *-- Mannschaften`,
flow:`flowchart TD
 S["Name eingeben"] --> A{"Alleine?"}
 A -->|ja| P["Speicher zu diesem Namen"] --> B
 A -->|nein| R["Raum aus dem Link"] --> B["Netz verbindet sich"]
 B --> C["eigenen Spielstand holen, Bilder laden"]
 C --> D["Spiel läuft: in jedem Bild einmal rundherum"]
 D --> E["Tasten und Antippen lesen"]
 E --> F["Imperium rechnet weiter"]
 F --> G["Bühne zeichnet, Oberfläche zeigt Menüs"]
 G --> D
 F --> H["Netz schickt, was man sehen kann, höchstens 5-mal pro Sekunde"]
 H --> I["Raum gibt es an alle anderen weiter"]
 F --> J["Viertel und Gebäude: Raum speichert für alle"]
 F --> K["alle 20 s: eigener Spielstand wird abgelegt"]`});
