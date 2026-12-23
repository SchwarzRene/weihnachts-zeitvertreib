OV.main({title:"Unser Spiel",
classes:["Konto","Spiel","Spieler","Netz","Konten","Raum"],
relations:`Spiel --> Spieler : zeichnet und bewegt
Spiel --> Netz : sendet und speichert
Netz --> Konto : Anmeldung
Konto --> Konten : HTTPS
Netz --> Raum : WebSocket`,
flow:`flowchart TD
 S["Anmelden"] --> A{Alleine?}
 A -->|ja| P["privater Raum des Kontos"] --> B
 A -->|nein| R["Raum aus dem Link"] --> B["Netz verbindet sich"]
 B --> C["Raum schickt Mitspieler und Welt"]
 C --> D["Spiel läuft: eigene Figur bewegen"]
 D --> E["Netz schickt den Zustand 10x pro Sekunde"]
 E --> F["Raum leitet an alle anderen weiter"]
 F --> G["Andere Browser zeichnen die Figur"]
 D --> H["Block gesetzt: Raum speichert und verteilt"]`});
