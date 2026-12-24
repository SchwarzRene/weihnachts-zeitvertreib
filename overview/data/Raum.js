OV.cls("Raum",{file:"relay/relay.js",purpose:"Ein Raum bei Cloudflare: gibt Nachrichten weiter und speichert, kennt keine Spielregeln",
members:["+fetch(req)", "+webSocketMessage(ws, text)", "+schreiben(ws, tabelle, eintrag)", "+webSocketClose(ws)", "+zuSchnell(ws) bool", "+aufraeumen()", "+anAndere(ich, inhalt)"],
flow:`flowchart TD
 A["Spieler verbindet sich"] --> B{"Schon 20 da?"}
 B -->|ja| C["Raum ist voll"]
 B -->|nein| D["Mitspieler und Welt schicken"]
 D --> E{Nachricht}
 E -->|"über 60 pro Sekunde"| X["Verbindung trennen"]
 E -->|"über 4.096 Zeichen, außer ablegen"| Y["Fehler melden"]
 E -->|"zustand, ereignis"| F["an alle anderen"]
 E -->|speichern| G["speichern und verteilen"]
 E -->|ablegen| H["nur speichern"]
 E -->|holen| I["Wert zurückschicken"]`});
