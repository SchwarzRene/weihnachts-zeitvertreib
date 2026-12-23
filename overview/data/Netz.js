OV.cls("Netz",{file:"netz.js",purpose:"Verbindung zu den Mitspielern im selben Raum",
members:["+mitspieler Map","+welt Map","+senden(zustand)","+rufen(name, daten)","+speichern(name, wert) bool","+ablegen(name, wert) bool","+holen(name) Promise","+namen Map","-verbinden()","-empfangen(n)"],
flow:`flowchart TD
 A["verbinden()"] --> B{Nachricht}
 B -->|zustand, weg| C["mitspieler anpassen"]
 B -->|welt| D["welt anpassen"]
 B -->|ereignis| E["beiEreignis()"]
 B -->|bereit| F["beiBereit()"]
 A -->|Verbindung weg| G["kurz warten"] --> A`});
