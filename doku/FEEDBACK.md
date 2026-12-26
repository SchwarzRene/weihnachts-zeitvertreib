# Rückmeldungen der ersten Tester

Geht allem Neuen vor. `[ ]` offen, `[x]` fertig und im Browser geprüft. Dahinter steht, wem die Dateien gehören.

## Runde 1: Ärger und Fehler

**Straße und Leute** (bewohner.js, logistik.js, fahren.js)
- [x] Leute laufen über Straßen vor Autos und durch Autos hindurch. Sie nehmen Zebrastreifen oder schauen, warten auf Lücken und gehen um Autos herum. Fremde Autos bremsen für Leute.
- [x] Wer angetippt wird und in der Nähe ist, bleibt stehen, dreht sich her und redet, bis das Fenster zu ist.
- [x] Schüsse werden in der großen Stadt gehört, Leute fliehen, jemand ruft die Polizei.

**Aufträge** (regeln/)
- [x] Geschickte Läufer gehen erst zu mir nach Hause und dann ans Ziel. Sie gehen direkt.
- [x] Nach einem Einkauf bringt der Läufer die Ware nach Hause ins Lager, wenn nichts anderes gesagt ist.
- [x] Arbeiten im Eckladen Esperanza geht nicht (man steht davor und muss nichts tun).
- [x] Prämie für „Geld plus Ware“: Liste wird immer länger.
- [x] Schnee anbieten: immer man selbst, keine Nachfrage „ich oder Dealer“.
- [x] Polizei in der Nähe greift ein, wenn auf mich geschossen wird. Mit viel Ware neben einem Polizisten droht eine Kontrolle.
- [x] Vipern und Krone reagieren, wenn sie mich in ihrem Gebiet verkaufen sehen: erst Warnung, dann Folgen.
- [x] Alles etwas langsamer und am Anfang schwerer: Verkauf ist nicht so leicht, Kunden nehmen weniger, Miete hat einen festen Termin.

**Menü** (oberflaeche.js)
- [x] Karte auf dem Handy ganz im Bild und richtig bedienbar.
- [x] Bar, Bank und Vermögen immer oben links. Ware immer oben rechts, auch „0 g“.
- [x] Mengen mit Schieberegler: Geld mitnehmen, Ware mitnehmen, kaufen (mit Preis für die gewählte Menge).
- [x] Eigenes Zuhause auf jeder Karte, das der anderen klar anders oder gar nicht.
- [x] Minikarte: kleine Gesichter der eigenen Leute statt roter Punkte.
- [x] Bei einer Person sieht man Geld und Ware, die sie dabeihat.
- [x] Leute übersichtlich nach Aufgabe: Läufer, Dealer, Beschützer, Arbeiter.
- [x] Lager zu Hause auf einen Blick.
- [x] Fällige Dinge am Rand („Miete in 2 Tagen“), antippen und bezahlen.
- [x] Absage beim Anheuern: kein Text, die Person schüttelt den Kopf und das Fenster geht zu. Überall weniger Text.
- [x] Kurze Anleitung im Startmenü. Bank und „Wie wehre ich mich?“ müssen verständlich sein.
- [x] Nachrichten an Freunde kommen an (prüfen mit zwei Spielern).
- [x] Hinweis, wenn es eine neue Version gibt, mit Knopf zum Neuladen.

**Einheiten:** 1 Paket = 100 g. Angezeigt wird nur in g und kg („300 g“, „1,2 kg“). Innen bleibt `ware` eine ganze Zahl von Paketen. Höchstens 2 kg auf einmal. Kontakte auf der Straße haben wenig Vorrat je Tag, wer mehr will, braucht eigene Wege.

**Pause:** Alleine steht die Zeit, wenn man nicht spielt. Im Raum steht sie, wenn alle weg sind. `jetzt()` liefert die Raumzeit (echte Zeit minus Pausen); alles, auch Börse und Banden, hängt nur daran. Ohne Änderung am Relay: Wer spielt, schreibt etwa alle 30 s `reich:takt`; wer in einen leeren Raum kommt, setzt dort fort.

**Spielstände:** Bestehende Räume und Spielstände dürfen nie verloren gehen. Jede Änderung am Format braucht einen Test mit einem Stand der vorigen Version (`tests/staende/`).

## Runde 2: Größeres

- **Treffer mit Folgen: gestrichen.** Der Nutzer will Herzen und Kampf so lassen, wie sie sind (24.12.).
- [x] **Schießen mit der Leertaste** statt Rechtsklick: man zielt selbst mit der Maus, Schüsse streuen. Auf dem Handy roter Knopf zum Ziehen, sichtbar sobald man eine Waffe trägt.
- [x] **Taten an beliebigen Leuten und ihre Folgen** (tat.js, fahren.js):
  - Man kann jede erwachsene Person angreifen, mit Schuss oder Messer. Nie von selbst: nur, wer wirklich im Ziel ist. Auch danebengegangene Kugeln treffen, wer dahintersteht.
  - **Schuss:** laut. Alle hören es, die Straße leert sich, fast immer ruft jemand an, die Polizei kommt.
  - **Messer:** leise. Gerufen wird nur, wenn jemand es **sieht** (Blickrichtung, Entfernung, Wände, Nacht, Laternen, Fenster). Ohne Zeugen passiert erst einmal nichts.
  - Zeugen erkennen einen je nach Nähe, Licht und Bekanntheit. Sie brauchen ein paar Sekunden bis zum Anruf. Man kann weglaufen, ihnen Geld geben oder drohen.
  - Die Leiche bleibt als eingewickeltes Bündel liegen. Man kann sie **tragen** (langsam, auffällig, ohne Waffe in der Hand), in den Kofferraum legen und an **jeder** erreichbaren Stelle ablegen, vergraben oder ins Wasser werfen.
  - Ob sie gefunden wird, hängt vom Ort ab: wie viele Leute vorbeikommen, wie gut versteckt, Hitze im Viertel. Im Park meldet es bald jemand, im Wald vielleicht nie. Liegt sie bei einem Mitspieler, fällt der Verdacht zuerst auf ihn.
  - Wer fehlt, wird vermisst: Familie sucht, fragt herum, geht zur Polizei. Die Person bleibt tot, für alle im Raum und nach dem Laden.
  - Keine Wunden, kein Blut, keine Belohnung für die Tat. Kinder gibt es im Spiel nicht.
- [x] **Abläufe bauen:** Auf der bildschirmfüllenden Karte Orte antippen, je Ort eine Handlung wählen, das ergibt eine Kette, die man wiederholen kann (Haus: Geld holen, Kontakt: kaufen, Dealer: 500 g bringen, von vorn). Frühere Abläufe stehen zum Wiederverwenden bereit. Zu finden bei der Person unter „Losschicken“, „Ablauf auf der Karte bauen“. Vor dem Losschicken prüft man die Mengen.
- [x] **Warteschlange:** Bei jeder Person sieht man, was sie tut und als Nächstes tun wird, kann streichen und anhängen.
- [x] **Auto:** weicher fahren, Zusammenstöße mit Gewicht, wer jemanden überfährt, hat einen Toten und Zeugen. Tank, der Geld kostet, und Tankstellen.
- [x] **Häuser betreten:** Innenansicht mit Zuhause, Laden, Klub, Bar, Diner, Restaurant, Kino, Kirche, Kasino, Bank. Wer vor der Tür steht und den Ort öffnet, sieht hinein: Wirt, Gäste nach echtem Andrang, zu Hause eigene Leute, Geld und Kisten. Gemalt in `spiel/anzeige/innen.js`, darin herumlaufen kann man nicht.

## Schnittstellen (Regeln und Menü)

- `moeglich(...)`-Einträge mit Menge tragen `regler: { feld: 'menge'|'betrag', min, max, schritt, vorgabe, einheit: 'g'|'$', stueckpreis?, grund? }`. `grund` sagt kurz, warum bei `max` Schluss ist.
- `imperium.ablauf(figurId)` -> `{ jetzt: { text, ort } | null, schlange: [{ id, text, ort, tun, was, menge }], schleife: bool, zuletzt: [{ text, schritte }] }`. `zuletzt` hat höchstens 5 Einträge ohne Doppelte.
- `imperium.schritteBei(figurId, ziel)` -> Liste möglicher Handlungen dort, `ziel` = `{ ort } | { platz } | { figur } | { haus }`, Einträge wie `moeglich`.
- Befehle: `ablaufSetzen { figur, schritte, schleife }`, `ablaufAnhaengen { figur, schritt }`, `ablaufStreichen { figur, id }`. `schritt = { ziel, tun: 'holen'|'bringen'|'kaufen'|'bezahlen'|'bewachen'|'warten', was?: 'geld'|'ware', sorte?, menge? }`.
- `imperium.faellig()` -> `[{ id, titel, betrag, inTagen, befehl, daten, ort? }]`, dringendstes zuerst.
- Befehle `ansprechen { figur }` (Person bleibt stehen und schaut her, höchstens 30 s, wird vom offenen Fenster alle 10 s erneuert) und `gespraechEnde { figur }`.
- Antwort von `anheuern` bei Absage: `{ ok: false, absage: true, text }`. Das Menü schließt und zeigt nur die Geste.
- `imperium.zeitFaktor`: ein Wert für das Tempo, Grundlage für das spätere Menü vor dem Spiel.

## Später

- **Läden als Werbefläche:** Lokale sind Daten (`karte.lokale`: Name, Bild, Schild). Echte Cafés oder Klubs könnten darüber einen Platz im Spiel bekommen. Nur mit Vertrag und Erlaubnis für Name und Logo. Firmen achten auf ihr Umfeld; Orte ohne Bezug zum Geschäft (Café, Tankstelle, Kleidung) eignen sich am ehesten.

## Runde 3 (Heiligabend, beim Spielen mit Freunden)

**Fehler**
- [x] „Neue Version“ erscheint ständig ohne neue Version.
- [x] Rennen abschalten (vielleicht später wieder).
- [x] Yachthafen: Es stehen immer Leute davor, man trifft nie das Ortsschild. Schilder gehen vor Leuten.
- [x] Automatisch laufen bricht an Laternen und Ähnlichem ab. Hindernisse umgehen.
- [x] Angreifen sagt „Du brauchst eine Waffe“, obwohl man eine Pistole in der Hand hat.
- [x] Zu Hause lässt sich die Waffe nicht ablegen oder nehmen.
- [x] War ein Dealer auf der Wache, heißt er danach „Polizeiwache“.
- [x] Vorladungen: deutlich mehr Zeit.
- [x] Ware mit einem Läufer zu einem Restaurant schicken geht nicht.

**Aufträge**
- [x] Vor dem Losschicken sieht man, was es kostet und ob es reicht („2 kg für etwa 3.400 $, du hast 2.100 $“).
- [x] Schritt **Warten**: feste Zeit oder „bis der Dealer verkauft hat“.
- [x] **Alle X Stunden** wiederholen.
- [x] **Alles holen**, was da ist. Ist nichts da, einfach weiter zum nächsten Schritt.
- [x] Ziel wählen: zwei Knöpfe, **Karte** und **Personen**. Personen nach Dealer, Läufer, Beschützer, Mannschaft sortiert, mit Namen, Bild und Bestand.
- [x] Person auf der Karte antippen: Knopf „Hingehen“.

**Lieferungen und Lager**
- [x] Im Hafen legen wirklich Boote an, laden aus und fahren ab. Am Flughafen Flugzeuge, am Bahnsteig der Zug.
- [x] Man versteht, wohin geliefert wird: in eine kleine Lagerhalle am Hafen (Flugplatz, Bahnhof ebenso). Von dort holt man selbst oder schickt jemanden.
- [x] Zu Hause ist nur begrenzt Platz. Mehr gibt es in Lagerhallen und Ausbauten.

**Mannschaften**
- [x] Wer eine Mannschaft führt, ist kein Dealer mehr, sondern „Führt Mannschaft“.
- [x] Die Mannschaft wächst um eine Person, nicht in 5er-Schritten. Jedes Mitglied läuft sichtbar im Viertel herum.
- [x] Rufen: Er kommt mit seinen Leuten.
- [x] Man legt fest, woher die Mannschaft ihre Ware holt (Lager, Hafenhalle, Zuhause). Ohne Quelle keine Ware.
- [x] Leute umbenennen und mit einem kurzen Vermerk versehen.
- [x] Beschützer: im Menü sehen, auf wen sie aufpassen. Streife in einem Viertel.
- [x] Polizisten bezahlen, damit sie einen beschützen.

### Schnittstellen Runde 3

- **Auftrag** (bestehendes Format, `schritte`): neuer Schritt `{ handlung: 'warten', stunden: 0.5..24 }` oder `{ handlung: 'warten', bis: 'verkauft', ziel: { figur }, stunden: Höchstdauer }`. Schritt `holen` nimmt `alles: true` statt `menge`. Der Auftrag nimmt `alle: Stunden` (0 = ohne Pause), gerechnet von Start zu Start. Stunden sind Spielstunden (1 h = `TAG / 24`).
- `imperium.auftragKosten(figurId, auftrag)` -> `{ summe, hat, reicht, posten: [{ text, menge, preis }] }`. Ändert nichts.
- `imperium.faellig()`, `ansprechen`, `gespraechEnde` wie oben beschrieben.
- **Hallen:** `logistik.hallen` -> `Map(id -> { id, art: 'hafen'|'flugplatz'|'bahnhof', name, x, y, ware, sorten, platz })`. Als Ort in Aufträgen benutzbar wie ein Lager (`ziel: { ort: id }`). `logistik.ankuenfte` -> `[{ id, art: 'boot'|'flugzeug'|'zug', phase: 'kommt'|'laedt'|'faehrt', x, y, winkel, menge, rest }]` zum Zeichnen.
- `imperium.heimPlatz()` -> `{ belegt, platz }` in Raumeinheiten. Alte Stände mit mehr Ware behalten sie, es geht nur nichts mehr hinein.
- **Mannschaft:** `figur.rolle` kennt `'fuehrer'`. Befehle `mannschaftPlus { figur }`, `mannschaftMinus { figur }`, `mannschaftRufen { figur }`, `mannschaftHeim { figur }`, `mannschaftQuelle { figur, ort }`. Sichtbare Mitglieder sind Figuren mit `k.fuehrer = figurId`. Pro Führer höchstens 12 sichtbar in der Nähe des Spielers, weit weg wird nur gerechnet.
- `umbenennen { figur, name, vermerk }` (Name höchstens 24, Vermerk 30 Zeichen; `figur.vermerk`).
- **Beschützer:** `figur.beschuetzt` -> Figur-ID, `'ich'` oder `{ viertel }`. Auftrag `streife { viertel }`.
- `polizeiSchutz { figur, tage }`: Ein Polizist begleitet einen. Kostet viel, kann auffliegen.

### Nachtrag 25. Dezember
- [x] Karte auf kleinen Handys: Laufkreis lag über dem Knopf „Karte“, Reiter abgeschnitten, Fenster im Querformat unten abgeschnitten.
- [x] **Vom Selbermachen zum Manager:** Am Anfang schickt man jeden selbst (Läufer holt Ware, bringt sie zum Dealer, der verkauft, ein anderer holt das Geld). Später stellt man einen **Manager** ein (der bisherige „Vorarbeiter“), der das von allein erledigt: einkaufen, verteilen, Geld einsammeln, nach Hause oder ins Lager bringen. Man sagt ihm nur, welche Leute, woher die Ware, wie viel Geld er ausgeben darf und wohin das Geld soll.
- [x] **Selbst angreifen:** Bei jeder Person steht „… angreifen“, auch bei eigenen Leuten. Das Opfer braucht keine Waffe. Zeugen, Leiche und Folgen wie bei allen Taten; stirbt jemand von den eigenen Leuten, sinkt die Stimmung der anderen.
- [x] **Entlassen** steht direkt im Kopf bei der Person, mit einer Nachfrage.
- [x] **Hafenhalle bauen:** Am Bootssteg baut man erst eine eigene Halle, dann können Boote anlegen. Sie steht sichtbar links neben dem Steg. Wer schon ein Boot oder Ware dort hat, hat sie bereits.
- [x] Großhandel zeigte im Knopf den halben Preis.
- [x] **Hallen an allen Stegen:** Auch am Yachthafen und am Pier Ost kann man eine Halle bauen. Bei mehreren wählt man, wo die eigenen Boote anlegen.
- [x] **Angreifen** bei eigenen Leuten nicht mehr vorne, sondern unter „Mehr“.
- [x] **Entladen sieht man:** Boot, Yacht, Flugzeug und Güterzug legen an, Träger bringen Kisten zu Fuß in die Halle. Ein Schild zeigt Menge und Fortschritt.
- [x] **Dein Geld:** Tippen auf Bar, Bank oder Vermögen zeigt Einnahmen und Ausgaben nach Art und Person, heute, gestern und fünf Tage.
- [x] **Ringe je Gruppe:** Jede Mannschaft und jedes Team eines Managers hat eine eigene Ringfarbe. Wer führt, hat einen doppelten Ring. Derselbe Farbpunkt steht in den Listen (`figur.ring`, `figur.fuehrt`, `figur.chef`).
- [x] **Höchstens fünf Leute** je Führer und je Manager. Größere Gruppen aus alten Spielständen bleiben, wachsen aber nicht mehr.
- [x] **Wachen gehen Streife:** ganze Gruppen und einzelne Wachen gehen eine Runde um das, was sie beschützen.
- [x] **Waffen für Gruppen:** im Fenster der Mannschaft, aus dem eigenen Vorrat (`mannschaftWaffe { figur, waffe }`). Wer geht, gibt sie zurück.
- [x] **Reagieren:** Wachen und Bewaffnete laufen zu Schüssen in der Nähe und sehen nach. Wird jemand aus der Gruppe angegriffen, schlagen alle zurück. Unbewaffnete Verkäufer bringen sich in Sicherheit.
- [x] **Ware holen** kann eine Mannschaft nur zu Hause und in Hallen, die man selbst gebaut hat. Flugplatz und Güterbahnhof stehen erst in der Auswahl, wenn dort Ware liegt oder ein eigenes Flugzeug landet.
- [x] **Am Steg bestellen:** An jeder eigenen Halle am Wasser bestellt man 2 bis 20 kg für 14 $ je 100 g (`bootBestellen { ort, menge }`). Das eigene Boot liegt am Steg, fährt los, kommt nach rund 50 Sekunden zurück, und Träger laden die Ware in die Halle.
- [x] **Boot billiger als im Dorf:** 6,50 $ je 100 g, mit jeder Stufe weniger (`BOOTSPREISE` in `spiel/handel/hallen.js`).
- [x] **Halle und Boot ausbauen:** vier Stufen je Steg (`stegAusbauen { ort, was: 'halle'|'boot' }`), erst die Halle, dann das Boot. Der Hafen fasst mehr als der Yachthafen.
- [x] **Die Fahrt dauert** eine bis fünf Minuten, je nach Menge.
- [x] **Höchstens 2 kg auf einmal tragen:** Wer mehr holen soll, läuft hin und her, bis alles da ist. Kommt der Bus nicht, geht man nach gut einer Minute zu Fuß.
- [x] **Manager-Fenster und Warteschlange:** einstellen, wen er führt, woher er Ware holt und was er ausgeben darf; bei jeder Person sehen und streichen, was sie noch vorhat.
- [x] **Fremdes Viertel ist nicht mehr leicht:** Banden (auch die Docks) warnen einmal, verlangen dann einen Anteil und greifen danach jeden an, der weiter verkauft, dich und deine Dealer. Auch nachts, da sehen sie nur halb so weit (`verkaufGesehen`, `losschlagen` in `spiel/leute/rivalen.js`).
- [x] **Einfälle:** Etwa einmal am Spieltag kommt eine Bande in ein Viertel von dir (`einfall`), wütende öfter. Frieden schützt davor.
- [x] **Fremde Dealer erkennen:** „Dealer von …“ über dem Kopf, im eigenen Viertel rot mit Meldung und angreifbar (`f.stoert` in `spiel/regeln/sichtungen.js`).
- [x] **Manager bleibt nach der Haft Manager.** Vorher stand danach alles still.
- [x] **Wachen und fremde Dealer:** Bei jeder Wache und jeder Wachmannschaft gibt es den Schalter „Fremde Dealer angreifen“ (am Anfang aus). Ist er an, gehen sie in eigenen Vierteln von allein auf Dealer anderer Spieler los. Klanfreunde bleiben verschont.
- [x] **Wache bezahlen gegen fremde Dealer:** Auf der Polizeiwache „Fremde Dealer holen lassen“. Einen Spieltag lang nimmt die Polizei Dealer anderer Spieler in eigenen Vierteln fest, verjagt einfallende Banden und schont eigene Leute. Der andere kann sich mit eigenem Geld bei der Wache schützen oder Kaution zahlen (`spiel/regeln/jagd.js`).
- [x] **Leute zurückziehen:** Unter „Leute“ ein Knopf für alle, dazu einer bei jeder Person, jedem Manager (ganzes Team) und jeder Mannschaft. Alle gehen nach Hause, der Auftrag bleibt unberührt. „Weiter wie vorher“ setzt genau dort fort. Begleiter, Arbeiter in Labor und Feld und Verreiste bleiben (`spiel/regeln/pause.js`, `f.pause`).
- [x] **Laster verständlich:** Eigenes Fenster für jeden Laster mit kleiner Karte, „1. Hier laden“, „2. Dorthin bringen“, einmal oder immer wieder (`f.pendelt`, `#pendelTakt` in `spiel/handel/logistik.js`). Zuhause ist jetzt auch ein Halt (`zuhause`). Im Lager steht „x von y kg“ und darunter, wie Ware hineinkommt. In jeder Halle steht „Mit dem Laster abholen“.
- [x] **Laden verständlich:** Laden und Hotel zeigen zuerst, was sie am Tag verdienen und waschen, mit Knopf zum Waschen. Das Verstecken von Ware ist zugeklappt darunter (`geschaeftTeil`).
- [x] **Geldautomaten:** In jedem zweiten Viertel einer (`automaten` in `spiel/stadt/welt.js`), 500 $ je Automat und Spieltag. Auch Leute können dort oder bei der Bank Geld holen und nach Hause bringen.
- [x] **Wache greift ein:** Wer vor einer Wache angreift, wird festgenommen, auch eigene Leute, die dort jemanden angreifen (`wacheGreiftEin`, `wacheJagtMich` in `spiel/regeln/polizei.js`). Notwehr ist erlaubt.
- [x] **Bauen dauert Tage:** Lager 3, Laden 5, Wohnhaus 7, Hotel 10 Spieltage (`tage` in `BAUTEN`, `spiel/regeln/werte.js`). Ein Umbau dauert halb so lang, das Haus läuft dabei weiter.
- [x] **Bargeld behalten:** Von allein gewaschen wird nur, wenn man es einschaltet. Zu Hause passen am Anfang 10.000 $ ins Versteck, mit jedem Ausbau mehr. Was darüber liegt, liegt offen herum.
- [x] **Geld vergraben:** Auf Gras, Sand oder im Wald (`geldVergraben` in `spiel/regeln/geldlager.js`). Nur wer dabei gesehen wird, verliert es.
- [x] **Zuhause wird überfallen:** Etwa einmal am Tag kommen Einbrecher dorthin, wo viel liegt und niemand aufpasst (`einbruchSekunde` in `spiel/regeln/gefahr.js`). Beschützer vertreiben sie meistens. Wer lange zu Fuß in einem Bandenviertel steht, wird angegriffen (`erwischt` in `spiel/leute/rivalen.js`).
- [x] **Geld immer wieder auf 1.500 $:** Das war die Wäsche von allein. Wie viel zu Hause bleibt, stellt man jetzt ein oder schaltet sie ab (`kasseEinstellen`).
- [x] **Geld im Lager:** Lager, Läden, Hotels, Hallen am Steg und Häuser als Versteck nehmen Bargeld auf, Mannschaften bringen es auf Wunsch dorthin (`spiel/regeln/geldlager.js`).
- [x] **Platz zu Hause:** Mannschaften und wer sie führt brauchen kein Bett (`bewohnt` in `spiel/regeln/imperium.js`).
- [x] **Boot:** Erst kaufen, dann einstellen, ob es von allein holt (`bootAuto`). Kleinere Boote tragen weniger. Die alte Dauerlieferung mit dem Boot ist darin aufgegangen.
- [x] **Fahrzeuge:** Unter Besitz stehen Laster, Boote und Flugzeuge zusammen.
- [x] **Menü der Mannschaft:** Große Knöpfe wie beim Losschicken, auch „Mich beschützen“ und „Mein Zuhause“ (`truppMenue` in `spiel/anzeige/oberflaeche.js`).
- [x] **Träger der Mannschaft:** Eine Person läuft wirklich zum Lager, trägt höchstens 2 kg und fehlt so lange an der Ecke. Ist das Lager weit weg, geht der Mannschaft die Ware aus (`#holen` in `spiel/leute/mannschaften.js`).
- [x] **Warum verdienen sie so wenig?** Das Fenster der Mannschaft nennt den Grund: zu teuer, Weg zu weit, zu viel Polizei, noch keine Kunden (`rat` in `spiel/handel/markt.js`). Der Preis lässt sich dort ändern oder den Dealern überlassen (`preisSetzen { auto }`). Einnahmen von heute und gestern überstehen das Neuladen.
- [x] **Läufer im Kreis:** Was die Läden nicht brauchen, kommt zurück in das Lager, aus dem es kam, dann beginnt die Runde von vorn (`quelleDerListe` in `spiel/regeln/handlungen.js`).
- [x] **Viertel und Angriffe:** Die Karte zeigt bei jedem Viertel, wem es gehört. Mannschaften bringen Einfluss, werden von Banden bemerkt und angegriffen.
- [x] **Gebäude und Dealen im Gleichgewicht:** Wohnhaus, Laden und Hotel bringen nur noch 30 % (`BAUTEN` in `spiel/regeln/werte.js`).
- [x] **Zu viel Ware, zu wenig Absatz:** Lokale nehmen gut das Doppelte (`ARTEN` in `spiel/stadt/wirte.js`). Je größer das Geschäft, desto mehr kaufen die Kunden, bis zum Doppelten (`#bekannt` in `spiel/handel/markt.js`). Am eigenen Steg holt ein Großabnehmer den Überschuss, auf Wunsch jeden Morgen (`stegVerkaufen`, `stegAbgabe`, `GROSS` in `spiel/handel/hallen.js`).
- [x] **Waffen einmal zuweisen:** Eine Mannschaft von Beschützern behält ihre Waffe. Neue Leute und alle, denen noch eine fehlt, nehmen sich von allein eine aus dem Vorrat (`#ordnen` in `spiel/leute/mannschaften.js`, `truppWaffen`).
- [x] **Mannschaften verdienten zu wenig:** Fünf Verkäufer teilten sich einen Platz und verkauften etwa so viel wie ein Dealer. Jetzt hat jeder seine eigene Ecke (`#arbeiten` in `spiel/leute/mannschaften.js`).
- [x] **Wache für die Laster bezahlen:** „Laster durchwinken lassen“ an jeder Wache. Streifen halten Laster dann viel seltener an, auch Sperren winken oft durch. Beim ersten Mal selbst, danach bringt auf Wunsch jeden Tag jemand das Geld (`lasterBezahlen` in `spiel/regeln/jagd.js`).
- [x] **Dealer ohne Waffen, Beschützer als Begleitung:** Waffen gibt es nur für Mannschaften von Beschützern. Sie begleiten auf Wunsch eine Mannschaft von Dealern, einer geht mit zur Ware (`mannschaftBegleiten`, `mit` in `spiel/leute/mannschaften.js`).
- [x] **Angreifer rennen nicht endlos:** Räuber und Banden müssen nach einem Sprint lange verschnaufen (`AB_FREMD` in `spiel/regeln/rennen.js`).
