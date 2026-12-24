# Rückmeldungen der ersten Tester

Geht allem Neuen vor. `[ ]` offen, `[x]` fertig und im Browser geprüft. Dahinter steht, wem die Dateien gehören.

## Runde 1: Ärger und Fehler

**Straße und Leute** (bewohner.js, logistik.js, fahren.js)
- [ ] Leute laufen über Straßen vor Autos und durch Autos hindurch. Sie nehmen Zebrastreifen oder schauen, warten auf Lücken und gehen um Autos herum. Fremde Autos bremsen für Leute.
- [ ] Wer angetippt wird und in der Nähe ist, bleibt stehen, dreht sich her und redet, bis das Fenster zu ist.
- [ ] Schüsse werden in der großen Stadt gehört, Leute fliehen, jemand ruft die Polizei.

**Aufträge** (regeln/)
- [ ] Geschickte Läufer gehen erst zu mir nach Hause und dann ans Ziel. Sie gehen direkt.
- [ ] Nach einem Einkauf bringt der Läufer die Ware nach Hause ins Lager, wenn nichts anderes gesagt ist.
- [ ] Arbeiten im Eckladen Esperanza geht nicht (man steht davor und muss nichts tun).
- [ ] Prämie für „Geld plus Ware“: Liste wird immer länger.
- [ ] Schnee anbieten: immer man selbst, keine Nachfrage „ich oder Dealer“.
- [ ] Polizei in der Nähe greift ein, wenn auf mich geschossen wird. Mit viel Ware neben einem Polizisten droht eine Kontrolle.
- [ ] Vipern und Krone reagieren, wenn sie mich in ihrem Gebiet verkaufen sehen: erst Warnung, dann Folgen.
- [ ] Alles etwas langsamer und am Anfang schwerer: Verkauf ist nicht so leicht, Kunden nehmen weniger, Miete hat einen festen Termin.

**Menü** (oberflaeche.js)
- [ ] Karte auf dem Handy ganz im Bild und richtig bedienbar.
- [ ] Bar, Bank und Vermögen immer oben links. Ware immer oben rechts, auch „0 g“.
- [ ] Mengen mit Schieberegler: Geld mitnehmen, Ware mitnehmen, kaufen (mit Preis für die gewählte Menge).
- [ ] Eigenes Zuhause auf jeder Karte, das der anderen klar anders oder gar nicht.
- [ ] Minikarte: kleine Gesichter der eigenen Leute statt roter Punkte.
- [ ] Bei einer Person sieht man Geld und Ware, die sie dabeihat.
- [ ] Leute übersichtlich nach Aufgabe: Läufer, Dealer, Beschützer, Arbeiter.
- [ ] Lager zu Hause auf einen Blick.
- [ ] Fällige Dinge am Rand („Miete in 2 Tagen“), antippen und bezahlen.
- [ ] Absage beim Anheuern: kein Text, die Person schüttelt den Kopf und das Fenster geht zu. Überall weniger Text.
- [ ] Kurze Anleitung im Startmenü. Bank und „Wie wehre ich mich?“ müssen verständlich sein.
- [ ] Nachrichten an Freunde kommen an (prüfen mit zwei Spielern).
- [ ] Hinweis, wenn es eine neue Version gibt, mit Knopf zum Neuladen.

**Einheiten:** 1 Paket = 100 g. Angezeigt wird nur in g und kg („300 g“, „1,2 kg“). Innen bleibt `ware` eine ganze Zahl von Paketen. Höchstens 2 kg auf einmal. Kontakte auf der Straße haben wenig Vorrat je Tag, wer mehr will, braucht eigene Wege.

**Pause:** Alleine steht die Zeit, wenn man nicht spielt. Im Raum steht sie, wenn alle weg sind. `jetzt()` liefert die Raumzeit (echte Zeit minus Pausen); alles, auch Börse und Banden, hängt nur daran. Ohne Änderung am Relay: Wer spielt, schreibt etwa alle 30 s `reich:takt`; wer in einen leeren Raum kommt, setzt dort fort.

**Spielstände:** Bestehende Räume und Spielstände dürfen nie verloren gehen. Jede Änderung am Format braucht einen Test mit einem Stand der vorigen Version (`tests/staende/`).

## Runde 2: Größeres

- [ ] **Treffer mit Folgen:** keine Herzen. Ein Treffer wirft um. Dann kommt es auf Hilfe an: Krankenwagen oder eigene Leute rechtzeitig = Krankenhaus (Zeit, Rechnung, Fragen der Polizei, Tascheninhalt weg). Kommt niemand oder war es ein schlimmer Treffer, stirbt die Figur, und jemand aus der Familie macht weiter: Häuser und Bank bleiben zum Teil, Leute zweifeln, Ruf sinkt. Für alle anderen Figuren gilt dasselbe, sie bleiben tot. Schießereien sind selten, vorher gibt es Drohung und Auswege. Keine Darstellung von Wunden.
- [ ] **Abläufe bauen:** Auf der bildschirmfüllenden Karte Orte antippen, je Ort eine Handlung wählen, das ergibt eine Kette, die man wiederholen kann (Haus: Geld holen, Kontakt: kaufen, Dealer: 500 g bringen, von vorn). Frühere Abläufe stehen zum Wiederverwenden bereit.
- [ ] **Warteschlange:** Bei jeder Person sieht man, was sie tut und als Nächstes tun wird, kann streichen und anhängen.
- [ ] **Auto:** weicher fahren, Zusammenstöße mit Gewicht, wer jemanden überfährt, hat einen Toten und Zeugen. Tank, der Geld kostet, und Tankstellen.
- [ ] **Häuser betreten:** Innenansicht mit Zuhause, Laden, Klub, Bar.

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
