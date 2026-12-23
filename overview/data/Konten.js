OV.cls("Konten",{file:"relay/relay.js",purpose:"Cloudflare Durable Object: alle Konten und Anmeldungen",
members:["+registrieren(daten, anschluss)","+anmelden(daten, anschluss)","+abmelden(daten)","+pruefen(token) name"],
flow:`flowchart TD
 A["anmelden()"] --> B{Zu viele Versuche?}
 B -->|ja| X["Fehler"]
 B -->|nein| C{Schlüssel passt?}
 C -->|nein| X
 C -->|ja| D["Token ausstellen, 90 Tage gültig"]
 E["Verbindung zu einem Raum"] --> F["pruefen(token)"]`});
