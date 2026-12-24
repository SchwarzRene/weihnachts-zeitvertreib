OV.cls("Buehne",{file:"spiel/anzeige/buehne.js",purpose:"Zeichnet die Welt als Pixelbild",
members:["+laden(fortschritt)", "+zeichnen(szene, dt)", "+zuWelt(cx, cy)", "+figurBei(cx, cy)", "+fahrzeugBei(cx, cy)", "+ortBei(cx, cy)", "-malKacheln()", "-malDinge()", "-malFigur()", "-beleuchte()"],
flow:`flowchart TD
 A["zeichnen(szene, dt)"] --> B["Kamera nachführen"]
 B --> C["Boden und Viertel"]
 C --> D["Häuser, Dinge und Figuren, hinten zuerst"]
 D --> E["Effekte"] --> F["Tageslicht, Lampen, Fenster"]
 F --> G["kleines Bild scharf vergrößern"]
 G --> H["Namen und Schilder darüber"]`});
