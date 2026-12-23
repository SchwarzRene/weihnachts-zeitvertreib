OV.main({title:"Schneeballschlacht",
classes:["Client","Raum","Spiel"],
relations:`Client --> Raum : WebSocket
Raum --> Spiel : steuert`,
flow:`flowchart TD
 A["Link mit ?raum=abc öffnen"] --> B["Client verbindet sich mit /ws/abc"]
 B --> C["Raum nimmt Spieler auf"]
 C --> D["30x pro Sekunde: Spiel.tick()"]
 D --> E["Zustand an alle Clients"]
 E --> F["Client zeichnet und schickt Eingaben"]
 F --> D
 D --> G{Sieger?}
 G -->|ja| H["Sieg speichern, neue Runde"]
 H --> D`});
