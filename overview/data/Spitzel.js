OV.cls("Spitzel",{file:"spiel/leute/spitzel.js",purpose:"Informanten, Gerüchte, Gefälligkeiten und Radio",
members:["+informanten Map", "+wissen", "+radio", "+tick(dt)", "+neuerTag()", "+beziehung(id, wer)", "+weiss(thema, bezug)", "+zutragen(id, optionen)", "+frage(figur, thema, betrag, von)", "+befehl(typ, daten)", "+stand()"],
flow:`flowchart TD
 A["alle 10 s: umhören"] --> B["Was ist geplant? Razzia, Angriff, Kontrolle"]
 B --> C{"Erfährt ein Informant davon?"}
 C -->|nein| D["du erfährst nichts"]
 C -->|ja| E["Nachricht, kann ungenau oder falsch sein"]
 E --> F["wissen: steht im Menü Gehört"]
 G["neuerTag()"] --> H{"Lohn bezahlt?"}
 H -->|ja| I["Beziehung wird besser"]
 H -->|zweimal nicht| J["Informant ist weg"]`});
