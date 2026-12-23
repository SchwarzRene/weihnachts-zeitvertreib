OV.cls("Konto",{file:"konto.js",purpose:"Anmelden im Browser, merkt sich die Anmeldung",
members:["+name","+angemeldet bool","+registrieren(name, passwort)","+anmelden(name, passwort)","+abmelden()"],
flow:`flowchart TD
 A["Name und Passwort"] --> B["Schlüssel im Browser berechnen"]
 B --> C["an das Relay schicken"]
 C --> D{Richtig?}
 D -->|ja| E["Token merken"]
 D -->|nein| F["Fehler anzeigen"]`});
