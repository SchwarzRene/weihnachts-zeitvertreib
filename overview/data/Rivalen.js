OV.cls("Rivalen",{file:"spiel/leute/rivalen.js",purpose:"Die Banden Vipern, Krone und Docks mit eigener Kasse",
members:["+rangliste()", "+tick(dt)", "-weiter(still)", "-wirken(e)", "+hoert(meldung)", "+abkaufen(gruppe, firma, anteil, betrag)", "+befehl(typ, daten)", "+moeglich(id)", "+gebietRein(id, wert)", "+stand()"],
flow:`flowchart TD
 A["tick()"] --> B{"10 Sekunden um?"}
 B -->|nein| A
 B -->|ja| C["Lage holen: Viertel, Gebäude, Geld"]
 C --> D["schritt(): alle Banden machen ihren Zug"]
 D --> E["wirken(): Angriff, Raub, Bau, Gebiet"]
 E --> F["Stand ab und zu mit dem Raum abgleichen"] --> A`});
