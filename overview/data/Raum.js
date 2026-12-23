OV.cls("Raum",{file:"relay/relay.js",purpose:"Cloudflare Durable Object: leitet weiter und speichert",
members:["+fetch() Response","+webSocketMessage(ws, text)","+webSocketClose(ws)","-zuSchnell(ws) bool","-schreiben(ws, tabelle, eintrag) bool","-aufraeumen()","-anAndere(ich, inhalt)"],
flow:`flowchart TD
 A["Nachricht"] --> B{Gültig und nicht zu schnell?}
 B -->|nein| X["verwerfen oder trennen"]
 B -->|zustand| C["merken und weiterleiten"]
 B -->|ereignis| D["weiterleiten"]
 B -->|speichern| E["in SQLite sichern und weiterleiten"]`});
