OV.main({title:"Unser Spiel",
classes:["Spiel","Spieler","Netz","Raum"],
relations:`Spiel --> Spieler : zeichnet und bewegt
Spiel --> Netz : sendet und speichert
Netz --> Raum : WebSocket`,
flow:`flowchart TD
 A["Link mit ?raum=abc öffnen"] --> B["Netz verbindet sich mit dem Raum"]
 B --> C["Raum schickt Mitspieler und Welt"]
 C --> D["Spiel läuft: eigene Figur bewegen"]
 D --> E["Netz schickt den Zustand 15x pro Sekunde"]
 E --> F["Raum leitet an alle anderen weiter"]
 F --> G["Andere Browser zeichnen die Figur"]
 D --> H["Block gesetzt: Raum speichert und verteilt"]`});
