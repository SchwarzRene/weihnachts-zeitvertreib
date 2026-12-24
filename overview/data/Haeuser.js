OV.cls("Haeuser",{file:"spiel/stadt/haeuser.js",purpose:"Eigenes Zuhause, Häuser kaufen und verkaufen, Umzug",
members:["+liste Map","+preis(id)","+meine(id)","+eigene()","+kaufen(d, test)","+verkaufen(d, test)","+nutzen(d, test)","+stand()"],
flow:`flowchart TD
 A["kaufen()"] --> B{"Steht es zum Verkauf und bist du dort?"}
 B -->|nein| C["Absage mit Grund"]
 B -->|ja| D{"Reicht das Geld?"}
 D -->|nein| C
 D -->|ja| E["zahlen, Haus kommt in die Liste"]
 E --> F["nutzen(): vermieten, Leute, Lager"]
 E --> G["verkaufen(): erst ausräumen"]`});
