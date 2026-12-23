OV.cls("Client",{file:"public/client.js",purpose:"Browser-Modul: zeichnet den Zustand und schickt Eingaben",
members:["+verbinden()","+punkteZeigen()","+ansicht()","+zeichnen(jetzt)"],
flow:`flowchart TD
 A["Name eingeben"] --> B["verbinden()"]
 B --> C{Nachricht}
 C -->|willkommen| D["Karte und eigene ID merken"]
 C -->|zustand| E["Punkte zeigen, zeichnen()"]
 C -->|siege| F["Siegerliste zeigen"]
 C -->|voll| A
 B -->|Verbindung weg| G["1 Sekunde warten"] --> B`});
