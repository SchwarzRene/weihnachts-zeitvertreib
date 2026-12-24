OV.cls("Finanzen",{file:"spiel/geld/bank.js",purpose:"Bank, Kredithai und Anteile an Firmen",
members:["+kredite", "+beteiligungen", "+tick(dt)", "+neuerTag()", "+firma(id)", "+anteil(id)", "+boni()", "+eingetrieben(betrag)", "+befehl(typ, daten)", "+moeglich(id)", "+stand()"],
flow:`flowchart TD
 A["neuerTag()"] --> B["Pleiten prüfen"] --> C["Gewinnanteile auszahlen"]
 C --> D{"Kredit offen?"}
 D -->|Bank| E["Rate abbuchen, sonst pfänden"]
 D -->|Kredithai| F["Zinsen, sonst schickt er Leute"]
 D -->|nein| G["fertig"]
 H["Anteil gekauft"] --> I["Anteile mit dem Raum teilen"]
 I --> J["ab 51 %: Firma gehört dir, Vorteil gilt"]`});
