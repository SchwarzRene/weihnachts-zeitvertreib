OV.cls("Wirte",{file:"spiel/stadt/wirte.js",purpose:"Klub, Bar und Restaurant als Abnehmer, gehört zu Bewohner",
members:["+lokale Map", "+sekunde()", "+gesperrt(ort) bool", "+meidet(ort, keim) bool", "+hoechstpreis(l)", "+befehl(typ, daten)", "+moeglich(id)", "+zustand(id)", "+stand()"],
flow:`flowchart TD
 A["Ware geliefert"] --> B{"Offen und Gäste da?"}
 B -->|nein| A
 B -->|ja| C["Wirt verkauft an seine Gäste"]
 C --> D["dein Anteil sammelt sich"]
 C --> E{"Zu viel für den Abend?"}
 E -->|ja| F["Razzia möglich: Ware und Geld weg, Lokal zu"]
 E -->|nein| G["alles ruhig"]`});
