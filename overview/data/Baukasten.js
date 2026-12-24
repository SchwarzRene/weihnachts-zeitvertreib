OV.cls("Baukasten",{file:"spiel/leute/baukasten.js",purpose:"Macht aus einem kurzen Code das Aussehen einer Person. Keine Klasse",
members:["+TEILE", "+gueltigerCode(code)", "+geschlecht(code)", "+zufallsAussehen(zufall, wunsch)", "+laden()", "+figurBild(code)", "+portraitBild(code)"],
flow:`flowchart TD
 A["zufallsAussehen()"] --> B["Code: b: und 12 Zeichen"]
 B --> C["übers Netz geht nur der Code"]
 C --> D{"Formen schon geladen?"}
 D -->|nein| E["baukasten.json laden"] --> D
 D -->|ja| F["Lagen übereinander: Körper, Kleidung, Haare, Hut"]
 F --> G["figurBild(): Laufbogen"]
 F --> H["portraitBild(): Gesicht im Menü"]`});
