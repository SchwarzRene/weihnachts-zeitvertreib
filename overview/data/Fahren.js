OV.cls("Fahren",{file:"spiel/handel/fahren.js",purpose:"Eigenes Auto, Verkehrsregeln, Kontrollen, Verfolgung, Radarfallen",
members:["+auto", "+autos Map", "+kontrolle", "+verfolgung", "+tick(dt, eingabe)", "+verlassen()", "+buendelNeu(b)", "+befehl(typ, daten)", "+moeglich(id)", "+stand()"],
flow:`flowchart TD
 A["tick(dt, eingabe)"] --> B{"Sitzt du im Auto?"}
 B -->|ja| C["lenken, Tempo, Hindernisse"]
 C --> D["Regeln prüfen: Tempo, Ampel, Radar"]
 D --> E{"Streife hat es gesehen?"}
 B -->|nein| G["geparkte Autos und Fristen"]
 E -->|nein| G
 E -->|ja| F["Kontrolle"]
 F -->|anhalten| H["Strafe oder Durchsuchung"]
 F -->|abhauen| I["Verfolgung"]`});
