OV.cls("Raum",{file:"server.js",purpose:"Durable Object: ein Raum mit Verbindungen und Siegerliste",
members:["+fetch() Response","+nachricht(ws, daten)","+tick()","+siegerliste()","+anAlle(inhalt)","+senden(ws, inhalt)","+trennen(ws)"],
flow:`flowchart TD
 A["tick()"] --> B["Spiel.tick()"]
 B --> C{Neuer Sieger?}
 C -->|ja| D["Sieg in SQLite speichern"] --> E
 C -->|nein| E["Stille Browser trennen"]
 E --> F["Zustand an alle"]
 E --> G{Raum leer?}
 G -->|ja| H["Uhr anhalten"]`});
