OV.cls("Netz",{file:"spiel/start/netz.js",purpose:"Verbindung zu den Mitspielern im selben Raum",
members:["+namen Map", "+mitspieler Map", "+welt Map", "+senden(zustand)", "+rufen(name, daten)", "+speichern(name, wert) bool", "+ablegen(name, wert) bool", "+holen(name) Promise", "-verbinden()", "-empfangen(n)"],
flow:`flowchart TD
 A["verbinden()"] --> B{Nachricht}
 B -->|"zustand, da, weg"| C["mitspieler und namen anpassen"]
 B -->|welt| D["welt anpassen, beiWert()"]
 B -->|ereignis| E["beiEreignis()"]
 B -->|geholt| H["holen() ist fertig"]
 B -->|bereit| F["beiBereit()"]
 A -->|Verbindung weg| G["2 s warten, bei vollem Raum 10 s"] --> A
 S["senden()"] --> T["höchstens 5-mal pro Sekunde, nur wenn sich etwas geändert hat"]`});
