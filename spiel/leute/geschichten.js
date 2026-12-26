/*
 * geschichten.js: Namen, Sprüche, Aufträge, Zufallsereignisse.
 * Reine Daten, kein DOM, kein Netz, keine Abhängigkeiten. Dazu drei kleine reine Hilfsfunktionen:
 * betrag(), einsetzen(), auftragAusVorlage().
 *
 * FÜR DIE REGELN (imperium.js und Nachbarn): Alles, was über den BAUPLAN hinausgeht, steht hier.
 *
 * 0. Ort `versteck`: In sichtbaren Texten heißt er in der Stadt „Zuhause“ (das Haus der Familie, die Mutter wohnt
 *    dort), im Ausland „Unterschlupf“. „Versteck“ steht nur noch in Kommentaren und meint diesen Ort.
 *
 * 1. FIGUREN (neu)
 *    Wiederkehrende Personen: { name, rolle, aussehen }. `sprecher` in Aufträgen ist ein Schlüssel daraus,
 *    das Bild ist bilder/portraits/<aussehen>.webp.
 *    Die Texte richten sich nach kunst/figuren.py: polizist, vipern, politiker, raeuber, haendler und passant_a/c/e/g
 *    sind Frauen, kontakt, krone, soldat und passant_b/d/f/h sind Männer. Bitte dort nicht vertauschen.
 *    NAMEN.vor wechselt streng ab: gerader Index Mann, ungerader Index Frau.
 *
 * 2. SPRUECHE
 *    Ein Schlüssel je Figurenart, dazu
 *    Situationen: getroffen, bezahlt, gier (will mehr Lohn), ueberfall (Täter ruft), polizei (jemand sieht Polizei),
 *      angeheuert, entlassen, festnahme (wird verhaftet), sieg (Kampf gewonnen), warten (Auftrag 'warten'),
 *      kontrolle (Beamte halten ein Fahrzeug an), fahren (eigene Gedanken am Steuer), fahrer (Fahrer eines Lasters),
 *      kunde (Kundschaft beim Dealer), unfall (nach einem Unfall), ernte (Leute auf dem Feld), verhoer (in Haft),
 *      buendnis (Rivalen, die sich gegen den Stärksten verbünden), militaer (Bewohner und Soldaten im besetzten Viertel)
 *    Orte: laden (Kundschaft während der Schicht), boerse, kasino, versteigerung (Mitbieter), bank (Beraterin, Berater)
 *    Höchstens 60 Zeichen.
 *
 * 3. KAPITEL (neu): [{ nr, titel, text }], text als Einblendung, sobald der erste Auftrag des Kapitels beginnt.
 *
 * 4. AUFTRAEGE: { id, kapitel, titel, sprecher, text, abschluss, ziel, lohn: { geld, ruf }, danach, neben?, ausloeser? }
 *    danach    = ID des VORHERIGEN Auftrags. Der Auftrag beginnt, sobald dieser fertig ist. null = sofort.
 *                Mehrere Aufträge dürfen gleichzeitig laufen (Kapitel 1 beginnt mit sechs davon).
 *    ausloeser = (selten) zusätzliche Bedingung: Auftrag beginnt erst, wenn `danach` fertig ist UND das eintritt:
 *                'buendel'  = nach einem Kampf des Spielers liegt ein Bündel auf der Karte
 *                'buendnis' = die Rivalen haben sich gegen den Spieler verbündet
 *    sprecher  = Schlüssel aus FIGUREN, die Person spricht den Spieler direkt an. null = eigener Gedanke,
 *                dann das Portrait des Spielers zeigen.
 *    neben     = true: freiwilliger Nebenweg. Die Hauptlinie hängt nie an einem Nebenauftrag.
 *    abschluss = Text, wenn es geschafft ist (gleicher Sprecher).
 *    lohn.geld = Bargeld. Aufträge sind keine Befehle, der Lohn ist ein glücklicher Umstand, kein Gehalt.
 *    ziel      = { typ, wert, ...Zusatz }. Fortschritt = min(1, Stand / wert).
 *
 *    Bestand (aktueller Wert, darf beim Start schon erfüllt sein):
 *      vermoegen  Bargeld + Versteck + Bank + Depotwert + Baukosten der eigenen Gebäude, ohne Schulden abzuziehen
 *      leute, dealer, laeufer, kaempfer (neu)   eigene Leute, gesamt oder dieser Art
 *      gebiete    eigene Viertel. Zusatz rivale: 'vipern'|'krone' = nur Viertel, die laut welt.js dieser Bande
 *                 gehörten. Gibt es davon weniger als `wert`, reichen alle.
 *      weg        Ausbaustufe von Zusatz weg: 'boot'|'flugzeug'
 *      gebaut     eigene fertige Gebäude. Zusatz art: 'wohnhaus'|'laden'|'hotel'|'spielplatz'|'schule'
 *      lager      eigene fertige Lager        landebahn  1, wenn die eigene Landebahn fertig ist
 *      laster     eigene Fahrzeuge für Transporte (alle Stufen)
 *      strassen   Summe der Straßenstufen aller Viertel
 *      beteiligung  Firmen, an denen man mindestens 10 % hält (Zusatz anteil: 51 = Mehrheit)
 *      informanten  fest bezahlte Informanten
 *      kunden     eigene Stammkunden, Summe aller Viertel
 *      felder     eigene Felder, gekauft oder gepachtet, alle Karten
 *      ansehen, ruf   der Wert aus konto
 *    Zähler (ab Beginn des Auftrags, fängt bei 0 an):
 *      geldVerdient   eingenommenes Geld aus Schneeverkauf
 *      wareVerkauft   Einheiten
 *      gekauft (neu)  Einheiten, beim Kontakt gekauft
 *      eingetrieben (neu)  Geld, das der Spieler persönlich bei Dealern eingesammelt hat
 *      runden (neu)   vollständige Runden von Läufern
 *      schichten      beendete Schichten im Laden
 *      boerseGewinn, kasinoGewinn   Reingewinn: Verluste ziehen ab, der Stand fällt aber nie unter 0
 *      geschaefte     gewonnene Versteigerungen
 *      gewaschen      gewaschenes Geld (vor Abzug)
 *      kredit         bei der Bank aufgenommene Kredite (nicht beim Kredithai)
 *      geliefert      Einheiten, die per Laster in einem eigenen Gebäude angekommen sind
 *      umgeleitet     Laster, die nach einer Umleitung heil angekommen sind
 *      gefahren       selbst am Steuer zurückgelegte Strecke in Feldern (1 Feld = 48 px)
 *      entkommen      abgehängte Verfolgungen (eigenes Auto oder Laster)
 *      gefragt        bezahlte Fragen (egal, ob die Antwort etwas taugt)
 *      aufgeraeumt    verschwundene Bündel (selbst oder durch Leute)
 *      buendnis       gesprengte Bündnisse, die gegen den Spieler gerichtet waren (auch wenn sie von selbst zerfallen)
 *      bestochen      Bestechungen. Zusatz wer: 'polizei'|'militaer'|'politik'
 *      waffen         gekaufte oder erbeutete Waffen
 *      ueberfallen    gelungene Überfälle. Zusatz ort: Orts-ID, z. B. 'polizei'
 *      reisen         Ankünfte. Zusatz karte: 'plantage'
 *      produziert     Einheiten. Zusatz karte: 'plantage' = nur dort, sonst zählt auch die Stadt
 *      geerntet       Einheiten Rohware, die vom Feld hereingeholt wurden
 *      grosshandel    Einheiten, die im Großen verkauft wurden
 *      kaempfe        gewonnene Kämpfe
 *      tag            Tageswechsel seit Beginn (1 = einmal Mitternacht erleben)
 *
 * 5. AUFTRAG_VORLAGEN (neu): endlose Aufträge nach dem letzten Kapitel.
 *    { id, titel, text (mit {n}), abschluss, sprecher, ziel: { typ, ...Zusatz }, basis, wachstum, rundung,
 *      hoechstens?, lohn: { geld, ruf }, lohnWachstum }
 *    auftragAusVorlage(vorlage, stufe) liefert einen fertigen Auftrag im Format von AUFTRAEGE.
 *    stufe = wie oft diese Vorlage schon geschafft wurde (0, 1, 2 ...).
 *      n = basis * wachstum^stufe, auf Vielfache von `rundung` gerundet, höchstens `hoechstens`
 *      Geld = lohn.geld * lohnWachstum^stufe, Ruf bleibt gleich.
 *    Nur Zähler-Ziele, also immer schaffbar. Zufällig wählen, nicht zweimal dieselbe hintereinander.
 *
 * 6. EREIGNISSE: { id, titel, text, bild, bedingung, gewicht, einmal?, nurFolge?, wahl }
 *    bedingung (alle Angaben müssen zutreffen, {} = immer):
 *      abTag, mindLeute, abFahndung, abAnsehen, abRuf   Mindestwerte
 *      abVermoegen, bisVermoegen (neu)   Vermögen wie beim Ziel `vermoegen`, Grenzen eingeschlossen
 *      viertel           Spieler steht gerade in diesem Viertel der Karte 'stadt'
 *      abWeg             'boot'|'flugzeug': dieser Weg hat mindestens Stufe 1
 *      mindArt (neu)     'dealer'|'kaempfer'|'laeufer'|'arbeiter': mindestens eine eigene Person dieser Art
 *      gebaut (neu)      Gebäudeart ('wohnhaus', 'laden', 'hotel', 'spielplatz', 'schule', 'lager', 'landebahn')
 *                        oder 'egal': mindestens ein eigenes fertiges Gebäude davon
 *      mindLaster (neu)  so viele eigene Laster mindestens
 *      mindTote (neu)    so viele Menschen sind bisher in Kämpfen des Spielers umgekommen (bitte mitzählen)
 *      mindInformanten (neu)   so viele fest bezahlte Informanten mindestens
 *      abEinsatz (neu)   Einsatzstufe 0..4 in dem Viertel, in dem der Spieler gerade steht, mindestens
 *      schulden (neu)    true: mindestens ein offener Kredit bei der Bank
 *      beteiligt (neu)   true: hält mindestens 10 % an einer Firma
 *      vorAuftrag (neu)  Auftrags-ID: nur solange dieser Auftrag nicht abgeschlossen ist
 *      mindFelder (neu)  so viele eigene Felder mindestens
 *      verhaeltnis (neu) 'freunde'|'paar'|'rivalen': {person} und {zweite} sind zwei eigene Leute mit diesem Verhältnis
 *      innererKreis (neu)  true: {person} ist jemand aus Kreis 1 oder 2
 *      gefangen (neu)    true: {person} ist gerade festgehalten (Polizei oder Bande)
 *      zurueckAusHaft (neu)  true: {person} ist seit höchstens 3 Tagen wieder frei. Bitte NICHT davon abhängig machen,
 *                        ob geredet wurde: Das Ereignis verrät es absichtlich nicht.
 *      erinnerung (neu)  { art, nachTagen }: Es gibt eine Erinnerung dieser Art, die mindestens so alt ist.
 *                        {person} = Name aus der Erinnerung, {damals} = ein Satz aus ERINNERUNGEN[art].
 *                        Danach ist die Erinnerung verbraucht (dieselbe nicht noch einmal benutzen).
 *    ACHTUNG: Kennt der Code eine Bedingung nicht, darf das Ereignis NICHT kommen, sonst stehen Platzhalter im Text.
 *    gewicht    Anteil bei der Auslosung unter allen passenden. nurFolge-Ereignisse nie auslosen (gewicht 0).
 *    einmal     (neu) kommt pro Spielstand nur einmal. Die anderen bitte frühestens nach 4 Tagen wieder.
 *    nurFolge   (neu) kommt nur, wenn ein Ausgang es mit `folge` angestoßen hat.
 *    bildVonPerson (neu) true: Portrait von {person} zeigen, falls ihr Aussehen bekannt ist, sonst `bild`.
 *    {person}   im Text = Name einer eigenen Person. Kommt nur vor, wenn eine Bedingung sie festlegt.
 *               Vorrang: erinnerung, verhaeltnis, innererKreis, gefangen, zurueckAusHaft, dann mindArt, sonst irgendeine
 *               aus den eigenen Leuten. Dieselbe Person gilt für das ganze
 *               Ereignis und für verlierePerson. Einsetzen mit einsetzen(text, { person }).
 *    wahl       [{ text, kosten?, zahlart?, chance?, gut: { text, wirkung, folge? }, schlecht?: { ... } }]
 *      kosten   zahlt man beim Wählen, egal wie es ausgeht. Reicht es nicht, ist die Wahl gesperrt.
 *               Jedes Ereignis hat mindestens eine Wahl ohne Kosten.
 *      zahlart  (neu) 'bank' = vom Bankkonto. Fehlt sie: Bargeld (erst dabei, dann Versteck).
 *      chance   0..1 für `gut`. Fehlt sie, tritt immer `gut` ein, und `schlecht` fehlt.
 *      folge    (neu) { id, nachTagen }: dieses Ereignis kommt nach so vielen Tagen, ohne Auslosung.
 *               Passt seine bedingung dann nicht, entfällt es. Muss im Spielstand gemerkt werden.
 *
 *    Beträge (kosten, wirkung.geld, wirkung.bank, wirkung.ware) sind eine Zahl oder { anteil, min, max? }:
 *      Anteil am jeweiligen Topf (geld und kosten: Bargeld dabei + Versteck, bank und kosten mit zahlart 'bank':
 *      Bankkonto, ware: gesamte Ware), mindestens min, höchstens max.
 *      Das Vorzeichen steht am Anteil: { anteil: -0.1, min: 50 } = verliert 10 %, mindestens 50.
 *      betrag(wert, topf) rechnet das aus. Kein Topf rutscht unter 0, ein Rest verfällt.
 *
 *    wirkung (alles optional):
 *      geld, bank, ware  siehe oben
 *      ruf, fahndung, ansehen   Punkte dazu oder weg
 *      loyalitaet        dazu oder weg bei ALLEN eigenen Leuten (Skala 1..5, übliche Werte 0.1 bis 0.6)
 *      stimmung (neu)    dazu oder weg bei allen eigenen Leuten (Skala 0..100)
 *      einfluss          Punkte in bedingung.viertel, sonst in dem Viertel, in dem der Spieler steht
 *      hitze (neu)       Punkte im selben Viertel wie `einfluss`. Bitte NICHT anzeigen, der Wert ist verborgen
 *      verdacht (neu)    Punkte bei dem eigenen Lager mit dem höchsten Verdacht (ohne Lager: nichts), auch verborgen
 *      bonitaet (neu)    Punkte bei der Bank
 *      gunst (neu)       'polizei'|'militaer'|'politik': wirkt wie eine erfolgreiche Bestechung
 *      furcht, fairness, wort (neu)   Punkte im Leumund
 *      kunden (neu)      Prozent mehr oder weniger Stammkunden, im selben Viertel wie `einfluss`
 *      dorf (neu)        Punkte im Verhältnis zum Dorf (Skala 0..100)
 *      rohware (neu)     wie ware, bezogen auf die gesamte Rohware
 *      feldSchaden: true (neu)   ein eigenes Feld verliert seine Ernte
 *      figurIstPerson: true (neu)   zusammen mit figur: Die neue Person ist {person} (Name, Aussehen)
 *      schaden: true (neu)   ein eigenes Gebäude wird schwer beschädigt (Art aus bedingung.gebaut, sonst zufällig)
 *      razzia: true      Razzia beginnt
 *      ueberfall: true   Räuber greifen den Spieler an
 *      figur             eine Person dieser Art schließt sich kostenlos an
 *      informantWeg: true (neu)   ein zufälliger fester Informant ist weg
 *      verlierePerson: true   {person} (sonst eine zufällige eigene Person) ist weg
 *
 * 7. ERINNERUNGEN (neu): { art: [Nebensatz, ...] } für {damals}. Wer {person} jeweils ist:
 *      zeuge         hat etwas gesehen                    entlassen    wurde weggeschickt
 *      betrogen      hat durch dich Geld verloren         geholfen     dem hast du geholfen
 *      verraten      hat dich verraten. Erst merken, wenn der Spieler es sicher weiß
 *      umgekommen    jemand aus der Familie, nie der tote Mensch selbst (so liefert es erinnerungFuer() in leumund.js)
 *      brand         ein Haus hat gebrannt, {person} wird nicht benutzt
 *      versprechen   dem hast du etwas versprochen
 *    Die Arten heißen wie in leumund.js. Dessen eigene {damals}-Sätze (mit Ort und Name) passen ebenfalls in alle Texte.
 */

export function betrag(wert, topf) {
  if (typeof wert === 'number') return Math.round(wert);
  if (!wert) return 0;
  const { anteil, min = 0, max = Infinity } = wert;
  const menge = Math.min(max, Math.max(min, Math.abs(anteil) * topf));
  return Math.sign(anteil) * Math.round(menge);
}

export function einsetzen(text, werte) {
  return text.replace(/\{(\w+)\}/g, (ganz, name) => (Object.hasOwn(werte, name) ? String(werte[name]) : ganz));
}

export function auftragAusVorlage(vorlage, stufe) {
  const { rundung, hoechstens = Infinity } = vorlage;
  const roh = vorlage.basis * vorlage.wachstum ** stufe;
  const n = Math.min(hoechstens, Math.max(rundung, Math.round(roh / rundung) * rundung));
  const geld = Math.round((vorlage.lohn.geld * vorlage.lohnWachstum ** stufe) / 50) * 50;
  return {
    id: `${vorlage.id}_${stufe}`,
    kapitel: 6,
    titel: vorlage.titel,
    sprecher: vorlage.sprecher,
    text: einsetzen(vorlage.text, { n: n.toLocaleString('de-DE') }),
    abschluss: vorlage.abschluss,
    ziel: { ...vorlage.ziel, wert: n },
    lohn: { geld, ruf: vorlage.lohn.ruf },
    danach: null,
  };
}

export const FIGUREN = {
  ebbe: { name: 'Ebbe', rolle: 'Verkauft am Hafen an alle, die zahlen', aussehen: 'kontakt' },
  nando: { name: 'Nando', rolle: 'Freund seit dem Sandkasten', aussehen: 'passant_b' },
  timo: { name: 'Timo', rolle: 'Nandos kleiner Bruder, 22', aussehen: 'passant_d' },
  mutter: { name: 'Mama', rolle: 'Stellt die falschen Fragen, also die richtigen', aussehen: 'passant_c' },
  hedda: { name: 'Hedda', rolle: 'Ihr gehört der Laden an der Ecke', aussehen: 'passant_g' },
  vesna: { name: 'Vesna Kroll', rolle: 'Chefin der Vipern', aussehen: 'vipern' },
  prinz: { name: 'Ottokar Prinz', rolle: 'Kopf der Krone', aussehen: 'krone' },
  flut: { name: 'Flut', rolle: 'Spricht für die Docks. Nicht verwandt mit Ebbe', aussehen: 'kaempfer_c' },
  tamm: { name: 'Kommissarin Tamm', rolle: 'Hüterin des Gesetzes, gegen Aufpreis', aussehen: 'polizist' },
  weidenfels: { name: 'Carlotta Weidenfels', rolle: 'Stadträtin mit Zukunft', aussehen: 'politiker' },
};

export const NAMEN = {
  vor: [
    'Rico', 'Marisol', 'Joaquín', 'Hanne', 'Tariq', 'Ludmila', 'Bruno', 'Yara', 'Emeka', 'Greta',
    'Paolo', 'Ximena', 'Sören', 'Leila', 'Dragan', 'Amara', 'Félix', 'Ingrid', 'Kofi', 'Rosalie',
    'Matteo', 'Svetlana', 'Diego', 'Noor', 'Holger', 'Camila', 'Idris', 'Beate', 'Luca', 'Aylin',
    'Anselm', 'Pilar', 'Jamal', 'Frieda', 'Goran', 'Esperanza', 'Nils', 'Zainab', 'Ramón', 'Helga',
    'Viktor', 'Imani', 'Casimir', 'Lupe', 'Emre', 'Dorothea', 'Mateus', 'Farida', 'Ulf', 'Consuelo',
    'Anton', 'Mei', 'Rashid', 'Gesine', 'Tomás', 'Olga', 'Kwame', 'Valentina', 'Jörn', 'Samira',
    'Eduardo', 'Wanda', 'Hassan', 'Birte', 'Silvio', 'Nadia', 'Kenji', 'Marlene', 'Oumar', 'Teresa',
    'Pavel', 'Jacinta', 'Raúl', 'Elif', 'Gustav', 'Adaeze', 'Milo', 'Soledad', 'Arturo', 'Ruth',
    'Levent', 'Irma', 'Chidi', 'Paloma', 'Henning', 'Zoe', 'Salvador', 'Agnes', 'Minh', 'Luz',
  ],
  spitz: [
    'Kassenbon', 'Halbe Portion', 'Der Buchhalter', 'Zahnlücke', 'Drei Finger', 'Sonntag', 'Kalter Kaffee', 'Beileid',
    'Die Quittung', 'Pfandflasche', 'Ohne Grund', 'Der Zweite', 'Nachtisch', 'Feierabend', 'Eiszeit', 'Klappstuhl',
    'Stille Post', 'Die Tante', 'Hintertür', 'Doppelknoten', 'Regenschirm', 'Letzte Mahnung', 'Rückwärtsgang', 'Bügelfalte',
    'Mitternacht', 'Der Pfarrer', 'Schlüsselbund', 'Kein Kommentar', 'Rasierklinge', 'Backpfeife', 'Kleingeld', 'Der Stuhl',
    'Morgen Vielleicht', 'Schublade', 'Betonschuh', 'Sardine', 'Der Notar', 'Grabstein', 'Lange Leitung', 'Wackelkontakt',
    'Goldkante', 'Der Hausmeister', 'Nebelhorn', 'Zweite Reihe', 'Blinder Passagier', 'Salzstange', 'Die Witwe', 'Handbremse',
    'Kurzschluss', 'Unschuld', 'Der Zahnarzt', 'Trauerweide', 'Drahtseil', 'Flurfunk', 'Hartgeld', 'Der Uhrmacher',
    'Sperrstunde', 'Nussknacker', 'Kaltfront', 'Die Rechnung', 'Bordstein', 'Schweigen', 'Vorhang', 'Letzte Bahn',
  ],
};

export const SPRUECHE = {
  spieler: [
    'Rein geschäftlich.', 'Wir kennen uns nicht. Klar?', 'Ich hab einen Plan. Fast.', 'Früher hab ich Zeitungen ausgetragen.',
    'Mama denkt, ich bin im Import.', 'Zählen kann ich. Vertrauen übe ich noch.', 'Nur noch das eine Ding.', 'Wer hat hier das Sagen? Eben.',
    'Ich schlafe, wenn die Stadt schläft. Also nie.', 'Geld ist da. Ruhe nicht.', 'Hier hab ich mal Fußball gespielt.', 'Das klären wir. So oder so.',
    'Ich war nie hier.', 'Drei Häuser weiter bin ich aufgewachsen.', 'Schöner Abend. Verdächtig schön.', 'Irgendwer schaut immer.',
  ],
  dealer: [
    'Heute läuft’s. Frag nicht, wie.', 'Ich verkaufe. Beratung kostet extra.', 'Die Ecke hier gehört mir. Also dir.', 'Mir tun die Füße weh. Mein Kapital.',
    'Nachschub wäre schön. Gestern schon.', 'Der da drüben glotzt seit einer Stunde.', 'Stammkunden. Traurig, aber pünktlich.', 'Kleingeld nehm ich nicht mehr.',
    'Ich kenne hier jeden Hund mit Namen.', 'Die Kasse stimmt. Meistens.', 'Einer hat mit Münzen bezahlt. Alles Münzen.', 'Bei Regen kauft keiner. Bei Sonne alle.',
    'Meine Schwester glaubt, ich verkaufe Uhren.', 'Hast du kurz? Wegen meinem Anteil.', 'Zwei Stunden still. Das mag ich nicht.', 'Einer meiner Kunden kommt nicht mehr. Komisch.',
  ],
  kaempfer: [
    'Sag wer. Den Rest mach ich.', 'Ich steh hier nur. Beruflich.', 'Reden ist nicht meine Abteilung.', 'Meine Knie melden Ärger an.',
    'Der guckt. Soll ich zurückgucken?', 'Türen gehen auch ohne Klinke auf.', 'Ich zähle keine Treffer. Nur Feierabende.', 'Früher Boxring. Heute Bürgersteig.',
    'Bleib hinter mir. Weiter hinter mir.', 'Angst hab ich. Ich zeig sie nur keinem.', 'Meine Tochter malt mich immer lächelnd.', 'Zwei gegen einen? Arme zwei.',
    'Erst fragen, dann hauen. Hab ich gelernt.', 'Ruhig heute. Ich hasse ruhig.', 'Der Letzte hat auch gelacht.', 'Ich will hundert werden. Schlechter Job dafür.',
  ],
  laeufer: [
    'Links, rechts, Gasse, fertig.', 'Ich kenn eine Abkürzung.', 'Schuhe durch. Dritte diesen Monat.', 'Nie rennen. Wer rennt, hat was dabei.',
    'Die Tasche? Schulbücher.', 'Runde läuft. Ich auch.', 'Unterwegs nur zweimal gestorben. Vor Angst.', 'Hinter mir ist einer. Oder mein Schatten.',
    'Drei Stationen noch, dann Suppe.', 'Ich merk mir alles. Leider.', 'Mit Begleitung liefe ich ruhiger.', 'Der Bus wäre schneller. Aber der Fahrer redet.',
    'Mein Rekord: Hafen bis Zentrum ohne Ampel.', 'Wer trägt, wird gejagt. So ist das.', 'Pünktlich. Schreib das irgendwo auf.', 'Mein Rücken kündigt vor mir.',
  ],
  arbeiter: [
    'Schicht ist Schicht.', 'Ich frag nicht, was in den Kisten ist.', 'Hände voll, Kopf leer. So geht’s.', 'Pause war gestern.',
    'Wird die Hitze eigentlich mitbezahlt?', 'Mein Bruder ist Lehrer. Der schläft nachts.', 'Früher hab ich Mais angebaut.', 'Noch acht Kisten. Dann noch acht.',
    'Wenn einer kommt, bin ich der Gärtner.', 'Hier ist es zu laut zum Denken. Gut so.', 'Ich schick alles nach Hause. Fast alles.', 'Hier rostet sogar das Obst.',
    'Rücken, Knie, Lohn. Was tut mehr weh?', 'Zu Hause sag ich, ich packe Bananen.', 'Einmal ans Meer. Nur gucken.', 'Du zahlst pünktlich. Das ist verdächtig.',
  ],
  passant: [
    'Schöner Tag. Bis eben.', 'Ich hab nichts gesehen. Gar nichts.', 'Hier war mal eine Bäckerei.', 'Die Mieten! Das ist das Verbrechen.',
    'Kennen wir uns? Dann lieber nicht.', 'Mein Bus kommt seit 1979 nicht.', 'Früher haben hier Kinder gespielt.', 'Entschuldigung, ist das Ihre Kugel?',
    'Ich führ nur die Leine aus. Der Hund ist tot.', 'Alle fahren neue Autos. Keiner arbeitet.', 'Meine Nachbarin zählt die Schüsse. Zum Einschlafen.', 'Wenn das der alte Bürgermeister sähe! Der sitzt.',
    'Haben Sie Feuer? Nein, nicht so eins.', 'Mein Sohn war auch mal so freundlich.', 'Drei Uhr, vierzig Grad. Selbst schuld.', 'Fisch? Heute nicht. Der riecht nach Ärger.',
    'Das Meer ist umsonst. Noch.', 'Ihr Gesicht kenn ich. Aus der Zeitung?',
  ],
  polizist: [
    'Weitergehen. Oder stehen bleiben. Ausweis.', 'Ich merke mir Gesichter.', 'Was ist in der Tasche? Lügen Sie langsam.', 'Schöne Schuhe. Wovon bezahlt?',
    'Noch zwei Jahre bis zur Pension.', 'Das Funkgerät geht. Das Auto nicht.', 'Ich schreibe das auf. Alles.', 'Hände, wo ich sie zählen kann.',
    'Bei uns verschwindet nur, was wertvoll ist.', 'Sie schwitzen. Ich auch. Aber ich darf.', 'Ordnung muss sein. Mittwochs besonders.', 'Die Kommissarin will Sie sprechen. Privat.',
    'Letzte Woche stand hier noch ein Zeuge.', 'Ich hab Familie. Machen Sie’s mir leicht.', 'Nichts los? Dann schau ich genauer hin.',
  ],
  soldat: [
    'Sperrgebiet. Steht auf dem Schild.', 'Befehl ist Befehl. Preis ist Preis.', 'Der Oberst schläft. Kommen Sie später.', 'Ich bewache das hier. Was es ist? Geheim.',
    'Drei Monate kein Sold. Aber neue Stiefel.', 'Papiere. Oder etwas in Papier.', 'Das Tor klemmt. Für manche nicht.', 'Nachts hört man hier alles zweimal.',
    'Ich hab das Flugzeug nicht gesehen. Welches?', 'Stillgestanden! Moment, das galt mir.', 'Hier wächst nur, was der Oberst erlaubt.', 'Einen Schritt weiter wird es Papierkram.',
    'Meine Mutter wollte einen Koch.', 'Links, zwo, drei. Rechts ist Urlaub.', 'Wer nachts landet, zahlt nachts.',
  ],
  raeuber: [
    'Du siehst schwer beladen aus.', 'Ich nehm dir nur was ab. Service.', 'Dunkle Gasse, volle Tasche. Mutig.', 'Nichts Persönliches. Doch, ein bisschen.',
    'Kein Job, keine Geduld. Tasche her.', 'Ich seh dich schon die ganze Straße lang.', 'Geld wiegt. Ich helfe tragen.', 'Dein Aufpasser? Ich seh keinen.',
    'Bleib locker, dann bleibst du ganz.', 'Ich hab heute noch nichts gegessen.', 'Schrei ruhig. Hier schreit jeder.', 'Die Uhr auch. Die geht eh falsch.',
    'Mein Messer ist neu. Mein Mut nicht.', 'Hier wohnt keiner, der dir hilft.', 'Gestern hatte einer mehr dabei.',
  ],
  rivale: [
    'Falsche Straße. Falscher Tag.', 'Grüß deine Leute. Solange du welche hast.', 'Das Viertel hat schon einen Namen.', 'Du verkaufst hier? Wie niedlich.',
    'Ich zähl bis drei. Zwei hab ich schon.', 'Hübsche Ecke. Wär schade drum.', 'Wir reden nicht. Das war schon viel.', 'Hier endet dein Stadtplan.',
    'Wir wissen, wo du wohnst. Nette Gardinen.', 'Lauf. Ich geb dir eine Ampel Vorsprung.', 'Neue Farbe an der Wand. Unsere.', 'Kleine Fische schwimmen woanders.',
    'Ich hab vor dir schon Bessere begrüßt.', 'Dein Dealer hat geweint. Ich sag’s nur.', 'Bald steht hier wieder jemand von uns.',
  ],
  haendler: [
    'Nur gucken kostet auch.', 'Seriennummer? Welche Seriennummer?', 'Garantie bis zur Tür.', 'Jagdsaison ist hier das ganze Jahr.',
    'Bar. Alles andere ist Philosophie.', 'Für dich? Der gleiche Preis wie für alle.', 'Das Stück hatte nur einen Vorbesitzer. Kurz.', 'Ich verkaufe an beide Seiten. Fair ist fair.',
    'Die Klingel vorne ist Absicht.', 'Umtausch nur bei Überleben.', 'Wer billig kauft, kauft einmal.', 'Ich frag nicht, wofür. Sag’s bitte auch nicht.',
    'Quittung? Der war gut.', 'Kein Geld, kein Knall.', 'Das Schaufenster ist aus Panzerglas. Warum wohl.',
  ],
  kontakt: [
    'Leise. Das Wasser trägt Stimmen.', 'Geld da, Ware da. Einfacher wird’s nicht.', 'Ich verkaufe jedem. Auch dem, der dich hasst.', 'Zähl zu Hause. Hier wird nur genickt.',
    'Mein Preis steigt mit dem Mond.', 'Das Boot mit dem Loch? Das ist Tarnung.', 'Ich mag dich. Kostet trotzdem.', 'Ein Zöllner hustet, und ich bin weg.',
    'Kaffee gibt’s nebenan. Hier gibt’s Preise.', 'Drei vor dir wollten auch groß werden.', 'Anschreiben? Ich kann gar nicht schreiben.', 'Die Möwen gehören zu mir.',
    'Heute kommt nichts mehr. Außer Regen.', 'Wer hier rennt, fällt ins Becken.', 'Vertrauen ist, wenn ich nicht nachzähle. Ich zähle.',
  ],
  politiker: [
    'Offiziell kenne ich Sie nicht.', 'Eine Spende? Für den guten Zweck. Mich.', 'Sicherheit ist mein Thema. Meine vor allem.', 'Reden wir im Auto. Mit Radio.',
    'Diese Stadt braucht Visionen. Und Umschläge.', 'Erst dagegen, dann dafür. Das nennt man Erfahrung.', 'Bitte nicht vor der Kamera winken.', 'Mein Wahlkampf kostet. Ihr Glück auch.',
    'Transparenz? Dafür haben wir Vorhänge.', 'Der Ausschuss tagt. Der Ausschuss bin ich.', 'Lächeln. Da drüben steht die Presse.', 'Ich vergesse nie, wer mir half. Nur den Namen.',
    'Das Bauland am Strand? Reiner Zufall.', 'Nach der Wahl ist vor der Rechnung.', 'Ich verspreche es. Also vielleicht.',
  ],
  bote: [
    'Ich sag nur, was man mir sagt.', 'Nicht schießen. Ich bin nur der Brief.', 'Der Weg war lang. Die Nachricht ist kurz.', 'Ich hab’s auswendig. Bis auf das Ende.',
    'Von wem? Das kommt am Schluss.', 'Antwort gleich, oder soll ich zittern?', 'Letztes Mal gab’s Trinkgeld. Und eine Beule.', 'Den Rest zitiere ich lieber nicht.',
    'Weiße Fahne hatte ich keine. Nur das Taschentuch.', 'Es ist wichtig. Sonst wär ich nicht gerannt.', 'Ich geh jetzt ganz langsam rückwärts.', 'Ist nicht von mir. Bitte merken.',
    'Zwei Straßen weiter wurde ich fast Nachruf.', 'Schönen Gruß. Der war nicht ernst gemeint.', 'Ich nehm auch Antworten mit. Kurze.',
  ],

  getroffen: [
    'Das war mein gutes Hemd!', 'Au. Ernsthaft jetzt?', 'Hilfe! Irgendwer!', 'Ich merk nichts. Das ist schlecht, oder?', 'Sagt zu Hause … nein, sagt nichts.',
    'So war das nicht ausgemacht!', 'Ich muss mich kurz setzen.', 'Der hat wirklich geschossen!', 'Lass mich hier nicht liegen!', 'Ich wollte morgen aufhören.', 'Weg hier, weg, weg!',
  ],
  bezahlt: [
    'Stimmt so. Hab trotzdem gezählt.', 'Damit ist die Miete drin.', 'Bar und pünktlich. So was gibt’s noch.', 'Meine Mutter grüßt dich ab jetzt.', 'Das Geld riecht nach Fisch. Egal.',
    'Danke. Ich hab nie danke gesagt, klar?', 'Dafür halte ich den Mund.', 'Endlich neue Schuhe.', 'Nächste Woche wieder?', 'Mehr, als mein Vater im Monat hatte.', 'Schon ausgegeben. Im Kopf.',
  ],
  gier: [
    'Ich hab nachgedacht. Über Geld.', 'Die Vipern zahlen besser. Sagt man.', 'Ich trag das Risiko. Du die Uhr.', 'Alles wird teurer. Ich auch.', 'Wir müssen über Zahlen reden.',
    'Deine Schuhe sind neu. Mein Lohn ist alt.', 'Mein Schwager verdient mehr. Als Bademeister.', 'Ohne mich steht die Ecke leer.', 'Mehr Lohn, oder ich werde vergesslich.', 'Ich bin besser geworden. Merkst du’s?', 'Loyal bin ich. Aber nicht umsonst.',
  ],
  ueberfall: [
    'Tasche her, Hände hoch!', 'Keiner spielt hier den Helden!', 'Schnell! Ich bin nervöser als du!', 'Alles auf den Boden. Auch du!', 'Das ist ein Überfall. Falls es nicht auffällt.',
    'Augen runter, Geld raus!', 'Ich sag’s nur einmal!', 'Taschen leer! Alle!', 'Wer sich rührt, bereut es!', 'Du zahlst heute für alle!',
  ],
  polizei: [
    'Blaulicht! Lauf!', 'Polizei! Ich war die ganze Zeit hier!', 'Weg mit dem Zeug!', 'Ruhig gehen. Ruhig. Und jetzt rennen!', 'Zwei Wagen, vorne und hinten!',
    'Wer hat geredet? Wer?', 'Einfach lächeln. Nicht so!', 'Hintertür, schnell!', 'Die sind heute nicht zum Kaffee hier.', 'Trennen! Jeder woandershin!',
  ],
  angeheuert: [
    'Gut. Ab heute kenne ich dich.', 'Mal was anderes als Kellnern.', 'Wann geht’s los? Hoffentlich nach dem Essen.', 'Ich bin dabei. Bis ich’s nicht mehr bin.', 'Du zahlst, ich nicke.',
    'Hand drauf. Papier brennt zu leicht.', 'Sag meiner Mutter, es ist ein Büro.', 'Darauf hab ich gewartet. Glaub ich.', 'Ich enttäusche dich nicht. Nicht sofort.', 'Neue Arbeit, alte Straße. Passt.',
  ],
  entlassen: [
    'Wie, einfach so?', 'Das merk ich mir.', 'So viel Risiko, und dann ein Händedruck.', 'Ich weiß, wo alles liegt. Nur so.', 'Gut. Ich wollte eh ans Meer.',
    'Du merkst erst morgen, was fehlt.', 'Meine Miete dankt dir herzlich.', 'Dann eben zu den anderen.', 'Ehrlich? Ich bin erleichtert.', 'Den Schlüssel behalte ich. Als Andenken.',
  ],
  festnahme: [
    'Ich sage nichts. Noch nichts.', 'Ruf den Anwalt! Den guten!', 'Das sind nicht meine Hosen!', 'Zu eng, die Dinger!', 'Kümmert euch um meinen Hund!',
    'Ich wollte nur Milch holen!', 'Einer von uns hat geredet!', 'Meine Tochter darf das nicht sehen.', 'Wie lange? Wie lange denn?', 'Du holst mich raus, ja? Ja?',
  ],
  sieg: [
    'Und bleibt weg!', 'Das ging schneller als Frühstück.', 'Noch jemand? Nein? Schön.', 'Alle da? Zählt noch mal.', 'Die Straße gehört heute uns.',
    'Ich zittere erst nachher.', 'Gewonnen. Fühlt sich komisch an.', 'Fegt mal einer die Scherben weg?', 'Sagt euren Leuten einen Gruß!', 'Glück. Aber sagt’s keinem.',
  ],
  warten: [
    'Ich steh hier. Ich steh hier gern.', 'Drei Möwen. Vorhin waren es vier.', 'Kommt da noch was?', 'Ich zähle Autos. Siebzehn.', 'Warten kann ich. Das ist mein Talent.',
    'Wird das Stehen auch bezahlt?', 'Wenn ich Wurzeln schlage, gieß mich.', 'Alles ruhig. Zu ruhig zum Rauchen.', 'Den Schatten hier geb ich nicht mehr her.', 'Sag einfach, wann.',
  ],

  laden: [
    'Haben Sie das auch in frisch?', 'Drei Eier. Einzeln eingepackt, bitte.', 'Anschreiben, wie immer. Bis Freitag.', 'Früher hat hier jemand gelächelt.', 'Ich zahl klein. Moment. Siebzehn, achtzehn …',
    'Sie sehen müde aus. Zweiter Job?', 'Die Milch ist sauer. Ich auch.', 'Stimmt so. Die zwei Cent sind für Sie.', 'Ist der Fisch von heute? Und ehrlich?', 'Nur Zigaretten. Und ein offenes Ohr.',
    'Schön, dass mal jemand richtig arbeitet.',
  ],
  boerse: [
    'Kaufen! Nein, halt! Doch, kaufen!', 'Das ist keine Krise. Das ist Rabatt.', 'Ich fühle den Markt. Er fühlt mich nicht.', 'Gestern Villa, heute Sofa beim Bruder.', 'Die Kurve lügt nie. Sie verschweigt nur.',
    'Hätte ich einen Tipp, stünde ich nicht hier.', 'Wer schreit, hat schon verloren.', 'Heiße Aktie. Frag nicht, woher ich’s weiß.', 'Ich verkaufe erst, wenn’s wehtut. Also jetzt.',
    'Auf der Straße heißt das Betrug. Hier Fantasie.', 'Der Kurs erholt sich. Ich mich nicht.',
  ],
  kasino: [
    'Das Haus gewinnt. Dem Haus geht’s gut.', 'Noch eine Runde, dann geh ich. Seit Dienstag.', 'Die Uhr? Hier hängt keine.', 'Rot kam fünfmal. Das heißt gar nichts.', 'Ich hab ein System. Ich hatte ein Auto.',
    'Nichts geht mehr. Bei mir auch nicht.', 'Verluste erzählt hier keiner. Hör genau hin.', 'Das war die Miete. Die von nächstem Monat.', 'Der Kaffee ist gratis. Rechnen Sie mal nach.', 'Gewonnen? Dann schnell raus mit Ihnen.',
    'Meine Frau glaubt, ich bin angeln.',
  ],
  versteigerung: [
    'Ich biete mehr. Ich biete immer mehr.', 'Zum Ersten, zum Zweiten, zum Arzt.', 'Wer bietet da? Merkt euch das Gesicht.', 'Das ist zu viel. Ich nehm’s trotzdem.', 'Der hat gar nicht so viel. Oder?',
    'Nicht am Kopf kratzen. Das kostet hier.', 'Mein letztes Gebot. Mein vorletztes.', 'Lass ihn gewinnen. Dann ist er pleite.', 'Bar, sofort, keine Fragen.', 'Überboten? Man sieht sich draußen.',
  ],
  fahrer: [
    'Bananen. Falls einer fragt: Bananen.', 'Der dritte Gang ist nur Dekoration.', 'Zweimal rechts, dann beten, dann links.', 'Ich fahr nur. Was hinten ist, ist hinten.', 'Der Blinker geht nicht. Hupe auch nicht.',
    'Mein Rückspiegel ist heute sehr blau.', 'Mit der Ladung brems ich wie ein Schiff.', 'Umweg? Umwege sind mein Zuhause.', 'Heute schon dreimal dieselbe Streife.', 'Das Klappern gehört so. Glaub ich.',
    'Im Eiswagen wollen alle Eis. Ich hab keins.',
  ],
  kontrolle: [
    'Motor aus. Musik auch.', 'Papiere. Und bitte ohne Geschichte.', 'Was klappert da hinten?', 'Bananen? Ich liebe Bananen. Aufmachen.', 'Sie sind heute schon viermal hier lang.',
    'Der Kofferraum klemmt? Komisch. Meiner nie.', 'Schwitzen Sie immer so beim Parken?', 'Eiswagen im Regen. Erklären Sie mir das.', 'Fahren Sie weiter. Langsam. Ich zähle mit.', 'Rücklicht defekt. Oder gleich defekt.',
    'Fracht: „Diverses“. Aha.',
  ],
  bank: [
    'Kredit? Dafür müssten Sie ihn nicht brauchen.', 'Wovon leben Sie, wenn ich fragen darf?', 'Bitte nicht auf den Kugelschreiber beißen.', 'Bar? So viel? Wie altmodisch.', 'Ich lehne ab. Aber sehr freundlich.',
    'Unterschreiben Sie hier. Und hier. Und hier.', 'Das Kleingedruckte ist klein, weil es böse ist.', 'Ihre Zahlen sind ordentlich. Zu ordentlich.', 'Heute sage ich nein. Morgen ist mein Chef da.', 'Sicherheiten? Ihr Lächeln zählt leider nicht.',
    'Der Tresor ist sicher. Fragen Sie nicht, warum.',
  ],
  fahren: [
    'Bremsen. Wo war noch mal die Bremse?', 'Das Auto hat mehr Rost als Lack.', 'Ruhig. Nur jemand, der nach Hause fährt.', 'Rot. Natürlich ist es rot.', 'Der hinter mir ist schon lange hinter mir.',
    'Radio geht. Heizung auch. Leider beides immer.', 'Papa hat mir das Fahren beigebracht. Schlecht.', 'Tank halb voll, Nerven halb leer.', 'Langsam ist auch eine Tarnung.', 'Da vorne steht wer. Bitte nur ein Schild.',
    'Nachts sieht die Stadt fast ehrlich aus.',
  ],
  buendnis: [
    'Wir mögen uns nicht. Dich mögen wir weniger.', 'Allein war’s teuer. Zu dritt wird’s billig.', 'Waffenruhe. Bis du weg bist.', 'Heute teilen wir uns sogar das Funkgerät.', 'Schau, wen du zusammengebracht hast.',
    'Oben ist es einsam. Wir kommen dich besuchen.', 'Danach streiten wir uns wieder. Versprochen.', 'Wir haben abgestimmt. Du hast verloren.', 'Nimm’s als Kompliment. Kurz.', 'Drei Banden, ein Thema: du.',
  ],
  militaer: [
    'Ausgangssperre. Die Katze darf raus.', 'Der Panzer parkt auf meinem Basilikum.', 'Papiere. Schon wieder. Immer noch dieselben.', 'Seit gestern hört man hier keine Kinder mehr.', 'Der Soldat da drüben ist höchstens neunzehn.',
    'Meine Schwester wohnt gegenüber. Zwei Sperren weit.', 'Das Brot kommt nicht mehr durch.', 'Irgendwer hat uns die eingebrockt.', 'Weitergehen. Bitte. Ich will auch nach Hause.', 'Um acht ist Schluss. Mit allem.',
    'Früher hatten wir hier nur Dealer.',
  ],
  kunde: [
    'Bei den anderen ist es billiger. Sag ich nur.', 'Gestern war hier keiner. Ich war zweimal da.', 'Letztes Mal. Diesmal wirklich.', 'Ich kauf hier nur, weil du nicht fragst.', 'Schon wieder teurer? Das Leben auch.',
    'Meine Kollegen denken, ich geh spazieren.', 'War das schon immer so wenig?', 'Nachbarn müssen das nicht wissen. Klar?', 'Ich hab die Uhr verkauft. Wie spät ist es?', 'Drüben haben sie ein Lächeln dazugegeben.',
    'Bis morgen. Ich meine: bis nie.',
  ],
  unfall: [
    'Der Baum stand gestern noch nicht da!', 'Mir geht’s gut. Dem Auto weniger.', 'Nicht in den Kofferraum schauen. Bitte.', 'Ich hab nur kurz geblinzelt. Seit Dienstag.', 'Muss die Polizei kommen? Muss sie wirklich?',
    'Hupt ruhig. Davon wird’s auch nicht ganz.', 'Die Bremse hat Nein gesagt.', 'Alle stehen da und schauen. Danke auch.', 'Wer hat hier Vorfahrt? Jetzt keiner mehr.', 'Ich ruf an. Oder ich lauf weg. Moment.',
    'Der Wagen gehört einem Freund. Einem Ex-Freund.',
  ],
  ernte: [
    'Regen kommt. Meine Knie wissen es schon.', 'Das Feld gehört dir. Der Rücken mir.', 'Wasser! Nicht für mich. Fürs Feld.', 'Oben kreist was. Hüte auf, Köpfe runter.', 'Mein Großvater hat hier Bohnen gezogen.',
    'Der Verwalter zählt laut. Aber nie bis zum Ende.', 'Eine Reihe noch. Das sag ich seit acht Reihen.', 'Abends ist es schön hier. Wenn man wegschaut.', 'Vögel sind weg. Das heißt nie was Gutes.', 'Die Erde fragt nicht, wem sie gehört.',
    'Satt macht das Zeug keinen.',
  ],
  verhoer: [
    'Ich hab einen Namen. Meinen. Reicht der?', 'Kann ich ein Glas Wasser haben?', 'Welche Nacht? Es gibt so viele.', 'Ich möchte telefonieren. Mit irgendwem.', 'Das Licht. Muss das so hell sein?',
    'Den kenn ich nicht. Den auch nicht. Schönes Foto.', 'Wie spät ist es? Sagt mir das wenigstens.', 'Ich bin nur zufällig ich.', 'Zu Hause wartet jemand mit dem Essen.', 'Draußen warten Leute auf mich. Hoffe ich.',
    'Schreiben Sie: schweigt. Mit g am Ende.',
  ],
};

export const KAPITEL = [
  { nr: 1, titel: 'Normale Leute', text: 'Puerto Blanco, Sommer 1984. Die Werft hat zu, die Miete ist offen. Hundert Dollar hast du in der Tasche, hundert auf der Bank. Du hast nie etwas gestohlen, nicht einmal Kaugummi. Es muss nur bis zum Monatsende reichen.' },
  { nr: 2, titel: 'Eigene Leute', text: 'Die Miete ist gedeckt. Du könntest jetzt aufhören, genau so war es gedacht. Aber der nächste Monat kommt bestimmt, und du weißt jetzt, wie es geht. Nur noch, bis etwas übrig ist.' },
  { nr: 3, titel: 'Größeres Wasser', text: 'Die Stadt kennt deinen Namen. Das ist gut fürs Geschäft und schlecht für den Schlaf. Und du bist nicht der Einzige hier, der größer werden will.' },
  { nr: 4, titel: 'Teure Freunde', text: 'Kleine Fische zahlen Strafe. Große Fische zahlen Wahlkampf. Du lernst die Leute kennen, die nie in der Zeitung stehen, weil sie ihnen gehört.' },
  { nr: 5, titel: 'Schneekönig', text: 'Von oben sieht Puerto Blanco klein aus. Man erkennt die Häuser, aber nicht mehr, wer darin wohnt. Und wer fehlt.' },
];

export const AUFTRAEGE = [
  // Kapitel 1: ein normaler Mensch, dem die Miete fehlt. Sechs Aufträge laufen gleichzeitig, die Hauptlinie
  // fragt nur nach dem Ergebnis. Wer nie Schnee anfasst, muss sich in den Haupttexten genauso wiederfinden.
  {
    id: 'startgeld', kapitel: 1, titel: 'Es fehlt überall ein bisschen', sprecher: null,
    text: 'Zwei Monate Miete sind offen, und auf dem Kühlschrank kleben Mahnungen unter dem Magneten mit der Sonne. Du hast 200 Dollar. Deiner Mutter hast du gesagt, es sei alles geregelt. Bring es auf 500, dann ist es nur noch halb gelogen.',
    abschluss: 'Fünfhundert. Du legst sie auf den Küchentisch und schaust sie an. Dann räumst du sie weg, bevor jemand fragt, warum du nicht froh aussiehst.',
    ziel: { typ: 'vermoegen', wert: 500 }, lohn: { geld: 0, ruf: 5 }, danach: null,
  },
  {
    id: 'erste_schicht', kapitel: 1, titel: 'Kasse, Kisten, Kundschaft', sprecher: 'hedda', neben: true,
    text: 'Das mit der Werft hab ich gehört. Als du klein warst, hast du bei mir Kaugummi gekauft und das Wechselgeld nachgezählt. So jemanden brauch ich. Zwei Schichten, dann sehen wir weiter. Reich wirst du hier nicht, aber müde.',
    abschluss: 'Die Kasse stimmt auf den Cent. Hier, ein Extra, und nimm deiner Mutter die Tomaten mit. Du hast hier einen Platz, solange du ihn willst.',
    ziel: { typ: 'schichten', wert: 2 }, lohn: { geld: 40, ruf: 1 }, danach: null,
  },
  {
    id: 'erste_fahrt', kapitel: 1, titel: 'Vaters Auto', sprecher: null, neben: true,
    text: 'Vor eurem Haus steht das alte Auto deines Vaters, zwischen den Blumen und der Mülltonne. Es springt an, wenn man es höflich bittet. Dreh eine Runde, wie früher sonntags. Achte auf Ampeln, Tempo und alles mit Blaulicht. Einen Strafzettel könnt ihr euch nicht leisten.',
    abschluss: 'Im Handschuhfach lagen eine Sonnenbrille und ein Bonbon von 1979. Der Auspuff liegt jetzt am Markt. Deine Mutter hat den Motor gehört und kurz geglaubt, er sei zurück.',
    ziel: { typ: 'gefahren', wert: 200 }, lohn: { geld: 30, ruf: 2 }, danach: null,
  },
  {
    id: 'erste_aktie', kapitel: 1, titel: 'Nando kennt sich aus', sprecher: 'nando', neben: true,
    text: 'Vergiss die Werft! An der Börse brüllen sie Zahlen, und manche gehen reicher raus. Ich hab schon hundert Dollar gemacht. Dann neunzig verloren. Wir zwei, wie früher mit dem Limonadenstand. 60 Dollar Gewinn, und ich lad dich ein.',
    abschluss: 'Du hast verkauft, als es oben war? Einfach so? Ich halte immer, bis es wieder unten ist. Aus Treue.',
    ziel: { typ: 'boerseGewinn', wert: 60 }, lohn: { geld: 30, ruf: 2 }, danach: null,
  },
  {
    id: 'erster_einsatz', kapitel: 1, titel: 'Sehr dicke Teppiche', sprecher: null, neben: true,
    text: 'Bis jetzt kanntest du das Kasino nur von außen, vom Bus. Drinnen gibt es keine Fenster und keine Uhren, dafür sehr dicke Teppiche. Irgendwer bezahlt die. Mit 100 Dollar plus wäre der Strom gesichert. Mit 100 minus sitzt ihr im Dunkeln.',
    abschluss: 'Du bist im Plus. Der Mann an der Tür sagt „Bis bald“ und meint es genau so. Zu Hause sagst du, du hättest Überstunden gemacht.',
    ziel: { typ: 'kasinoGewinn', wert: 100 }, lohn: { geld: 0, ruf: 2 }, danach: null,
  },
  {
    id: 'erste_ware', kapitel: 1, titel: 'Nur dieses eine Mal', sprecher: 'ebbe', neben: true,
    text: 'Du bist zweimal vorbeigelaufen und schaust auf deine Schuhe. Also Geldsorgen. Ich verkaufe Schnee an jeden, der zahlt. Ich berate nicht und schreibe nicht an. Fünf Einheiten. „Nur dieses eine Mal“, das sagen sie alle. Du kannst auch heimgehen.',
    abschluss: 'Bitte sehr. Halt die Tüte nicht so, als würde sie beißen. Und wegen dem einen Mal: Ich bin morgen auch da.',
    ziel: { typ: 'gekauft', wert: 5 }, lohn: { geld: 0, ruf: 3 }, danach: null,
  },
  {
    id: 'erster_dealer', kapitel: 1, titel: 'Jemand anders', sprecher: null, neben: true,
    text: 'Die Tüte liegt unter deinem Bett, und du liegst wach darüber. Du kennst hier jeden, und jeder kennt deine Mutter. Jemand anders müsste verkaufen. Sprich Leute auf der Straße an, schau auf die Sterne bei Verkauf und stell einen Dealer ein.',
    abschluss: 'Ihr habt euch die Hand gegeben wie bei einem Autokauf. Du sagst dir, dass du ja selbst nichts tust. Es klingt schon fast richtig.',
    ziel: { typ: 'dealer', wert: 1 }, lohn: { geld: 40, ruf: 3 }, danach: 'erste_ware',
  },
  {
    id: 'erster_verkauf', kapitel: 1, titel: 'Zehn, dann ist Schluss', sprecher: null, neben: true,
    text: 'Zehn Einheiten, dann ist der Rückstand kleiner und du hörst auf. Gib deinem Dealer die Ware und ein Viertel dazu. Wo die Leute mehr haben, zahlen sie mehr und rufen schneller die Polizei. Such eins, in dem dich keiner grüßt.',
    abschluss: 'Zehn weg, niemand verhaftet. Es ging schneller als eine Schicht bei Hedda. Wer sie gekauft hat, hast du nicht gefragt. Und vom Aufhören hast du auch nichts gesagt.',
    ziel: { typ: 'wareVerkauft', wert: 10 }, lohn: { geld: 50, ruf: 5 }, danach: 'erster_dealer',
  },
  {
    id: 'erste_schulden', kapitel: 1, titel: 'Freundlich nachfragen', sprecher: null, neben: true,
    text: 'Dein Geld steckt in einer fremden Hose. Du hasst es, Leute um Geld zu bitten, sogar um dein eigenes. Geh trotzdem hin und treib 150 Dollar ein. Bring sie danach nach Hause, sonst findet sie jemand anders.',
    abschluss: 'Du hast vor dem Spiegel geübt, wie man streng schaut. Es hat gewirkt. Auf dem Heimweg hast du vergessen, damit aufzuhören.',
    ziel: { typ: 'eingetrieben', wert: 150 }, lohn: { geld: 50, ruf: 5 }, danach: 'erster_verkauf',
  },
  {
    id: 'mamas_miete', kapitel: 1, titel: 'Mamas Miete', sprecher: 'mutter',
    text: 'Der Vermieter war da, als du weg warst. Du hast gesagt, es sei geregelt. Ich hab ihm Kaffee gemacht und so getan, als wüsste ich davon. Es sind tausend, mit allem. Ich könnte wieder putzen gehen. Sag es mir einfach, wenn es nicht geht.',
    abschluss: 'Tausend? Vom Laden? Da muss Hedda ja viele Tomaten verkaufen. Nein, sag nichts. Ich freue mich jetzt. Fragen kann ich morgen noch.',
    ziel: { typ: 'vermoegen', wert: 1000 }, lohn: { geld: 0, ruf: 5 }, danach: 'startgeld',
  },
  {
    id: 'erste_nacht', kapitel: 1, titel: 'Eine ruhige Nacht', sprecher: null,
    text: 'Früher hast du nicht einmal abgeschlossen, es gab ja nichts zu holen. Jetzt gehst du anders durch dunkle Straßen. Bring alles nach Hause, was du bei dir hast, und sorg dafür, dass du den Morgen erlebst. Leise auf der Treppe, die dritte Stufe knarrt.',
    abschluss: 'Morgen. Die Miete ist gedeckt, es riecht nach Kaffee. Auf eurer Veranda schläft Nando, in einem neuen Anzug und ohne Schuhe. Gute Nacht am Spieltisch, sagt er. Am Anfang jedenfalls.',
    ziel: { typ: 'tag', wert: 1 }, lohn: { geld: 50, ruf: 5 }, danach: 'mamas_miete',
  },

  // Kapitel 2
  {
    id: 'erste_waffe', kapitel: 2, titel: 'Im Schuhkarton', sprecher: null,
    text: 'Seit es etwas zu holen gibt, schauen dir Leute auf die Taschen. Weglaufen kannst du, zahlen auch. Im Waffenladen gibt es eine dritte Möglichkeit, gegen Bargeld und ohne Umtausch. Du willst sie nur haben. Nicht benutzen. Nur haben.',
    abschluss: 'Sie liegt im Schuhkarton, ganz hinten im Schrank. Mit Nando hast du früher Stöcke genommen und „Peng“ gerufen. Danach sind alle wieder aufgestanden.',
    ziel: { typ: 'waffen', wert: 1 }, lohn: { geld: 80, ruf: 5 }, danach: 'erste_nacht',
  },
  {
    id: 'erster_kaempfer', kapitel: 2, titel: 'Ein Kollege', sprecher: null,
    text: 'Gestern haben sie am Kai jemanden ausgenommen, der weniger dabeihatte als du. Hol dir Begleitung, die kämpfen kann. Schau auf die Sterne, nicht auf die Oberarme. Deiner Mutter stellst du sie als „Kollegen“ vor.',
    abschluss: 'Zum Essen gab es Nachschlag für den „Kollegen“. Auf der Straße wechseln die Leute jetzt die Seite. Das wolltest du. Es war nur auch deine alte Lehrerin dabei.',
    ziel: { typ: 'kaempfer', wert: 1 }, lohn: { geld: 100, ruf: 5 }, danach: 'erste_waffe',
  },
  {
    id: 'erster_kampf', kapitel: 2, titel: 'Wer zuerst zuckt', sprecher: null,
    text: 'Volle Tasche, freundliches Gesicht: Irgendwer versucht es bald. In der Schule bist du Prügeleien immer ausgewichen. Diesmal gewinn. Und bleib danach nicht stehen. Schüsse hört man weit, und Telefone gibt es überall.',
    abschluss: 'Bis zum Abend gibt es drei Versionen. In einer hattest du ein Schwert. Zu Hause gibt es nur eine: Du bist gegen eine Tür gelaufen.',
    ziel: { typ: 'kaempfe', wert: 1 }, lohn: { geld: 150, ruf: 10 }, danach: 'erster_kaempfer',
  },
  {
    id: 'das_buendel', kapitel: 2, titel: 'Was liegen bleibt', sprecher: null, neben: true, ausloeser: 'buendel',
    text: 'Einer ist nicht mehr aufgestanden. Vorhin hat er noch geredet. Du kannst gehen und hoffen, oder du sorgst dafür, dass ihn niemand findet. Beides wirst du nicht los.',
    abschluss: 'Es ist erledigt. So nennst du es jedenfalls. In seiner Jacke steckte ein Einkaufszettel: Brot, Milch, Kerzen. Du fragst dich, wer heute Geburtstag hat.',
    ziel: { typ: 'aufgeraeumt', wert: 1 }, lohn: { geld: 0, ruf: 0 }, danach: 'erste_nacht',
  },
  {
    id: 'erstes_geschaeft', kapitel: 2, titel: 'Zum Ersten, zum Zweiten', sprecher: 'nando', neben: true,
    text: 'Alle paar Minuten verkauft in dieser Stadt jemand etwas, das er schnell loswerden muss. Wer am meisten bietet, kriegt es. Ich hab letzte Woche eine Lieferung geholt, direkt vor der Nase der Vipern. Hol dir auch eine. Falls du mehr hast als ich.',
    abschluss: 'Zuschlag für dich! Ich hätte ja mitgeboten, aber ich bin gerade klamm. Nur ganz kurz. Kennst du zufällig jemanden mit fünfzig Dollar?',
    ziel: { typ: 'geschaefte', wert: 1 }, lohn: { geld: 150, ruf: 10 }, danach: 'erste_waffe',
  },
  {
    id: 'erste_fragen', kapitel: 2, titel: 'Ohren kosten extra', sprecher: null, neben: true,
    text: 'Du weißt, was du siehst, und das ist nicht viel. Andere stehen den ganzen Tag an der Ecke, hinter der Theke oder am Fenster. Steck ihnen etwas zu und frag. Drei Leute, drei Antworten. Vielleicht stimmt eine.',
    abschluss: 'Einer wusste etwas, einer hat etwas erfunden, einer wollte nur reden. Jetzt musst du herausfinden, wer wer war.',
    ziel: { typ: 'gefragt', wert: 3 }, lohn: { geld: 50, ruf: 5 }, danach: 'erste_waffe',
  },
  {
    id: 'erster_laeufer', kapitel: 2, titel: 'Nandos Bruder', sprecher: 'nando',
    text: 'Du rennst dir die Sohlen ab. Nimm dir jemanden zum Laufen, der kassiert und verteilt. Timo wird dich fragen. Er ist 22 und hält sich für unsterblich. Er ist mein kleiner Bruder. Nimm jemand anderen. Bitte.',
    abschluss: 'Danke, dass es nicht Timo ist. Er redet seit gestern nicht mit mir. Halte ich aus.',
    ziel: { typ: 'laeufer', wert: 1 }, lohn: { geld: 100, ruf: 5 }, danach: 'erster_kampf',
  },
  {
    id: 'erste_runde', kapitel: 2, titel: 'Einmal um den Block', sprecher: null,
    text: 'Ein Läufer ohne Route ist ein Spaziergänger mit deinem Geld. Leg eine Runde fest: von zu Hause zum Dealer und zurück. Zwei volle Runden, und am Ende sollen Mensch und Tasche noch da sein.',
    abschluss: 'Du hast gerade Geld verdient, während du woanders warst. Merk dir das Gefühl. Dafür tun Leute schlimme Dinge.',
    ziel: { typ: 'runden', wert: 2 }, lohn: { geld: 200, ruf: 10 }, danach: 'erster_laeufer',
  },
  {
    id: 'erstes_schmiergeld', kapitel: 2, titel: 'Die Kommissarin trinkt schwarz', sprecher: 'tamm',
    text: 'Tamm, Kriminalpolizei. Setzen Sie sich, Sie stehen so schuldig. Ich habe Ihre Akte gelesen. Dünn. Akten können dünn bleiben, das ist eine Frage der Pflege. Mein Büro ist in der Wache, falls Sie etwas pflegen möchten.',
    abschluss: 'Welche Akte? Wir hatten hier einen kleinen Wasserschaden. Sehr klein. Genau eine Schublade.',
    ziel: { typ: 'bestochen', wer: 'polizei', wert: 1 }, lohn: { geld: 150, ruf: 10 }, danach: 'erste_runde',
  },
  {
    id: 'erster_kredit', kapitel: 2, titel: 'Bitte Platz nehmen', sprecher: null, neben: true,
    text: 'Reiche Leute benutzen fremdes Geld, das hast du an der Börse aufgeschnappt. Die Bank verleiht welches, wenn ihr dein Gesicht gefällt und dein Kontostand. Hol dir einen Kredit. Und lies die Zeile mit den Raten zweimal.',
    abschluss: 'Zum ersten Mal hast du Geld, das dir nicht gehört, und es ist völlig legal. Der Berater hat dir die Hand gegeben und danach nach seiner Uhr gesehen.',
    ziel: { typ: 'kredit', wert: 1 }, lohn: { geld: 0, ruf: 5 }, danach: 'erste_runde',
  },
  {
    id: 'erster_laden', kapitel: 2, titel: 'Eine Tür mit Klingel', sprecher: 'mutter',
    text: 'Die Nachbarin fragt, was du beruflich machst. Ich habe „Geschäfte“ gesagt, und sie hat genickt, als wäre jemand gestorben. Bau doch einen Laden. Einen richtigen, mit Klingel. Dann kann ich hingehen und etwas kaufen.',
    abschluss: 'Ich war heute da. Ich habe Seife gekauft. Die Frau an der Kasse wusste nicht, wer ich bin. Das war schön.',
    ziel: { typ: 'gebaut', art: 'laden', wert: 1 }, lohn: { geld: 200, ruf: 10 }, danach: 'erstes_schmiergeld',
  },
  {
    id: 'erste_waesche', kapitel: 2, titel: 'Geld, das man zeigen darf', sprecher: null,
    text: 'Zu Hause liegen Scheine in jeder Schublade, die du niemandem erklären kannst, am wenigsten deiner Mutter. Ein Laden macht aus heißem Geld sauberes, und ein Teil bleibt dabei hängen. Wasch 1.000 Dollar, das geht bei dir zu Hause. Nicht drängeln, das fällt auf.',
    abschluss: 'Auf dem Kontoauszug sieht es aus wie Arbeit. Du ertappst dich dabei, wie du es selbst glaubst.',
    ziel: { typ: 'gewaschen', wert: 1000 }, lohn: { geld: 200, ruf: 10 }, danach: 'erster_laden',
  },
  {
    id: 'erstes_viertel', kapitel: 2, titel: 'Unsere Straße', sprecher: null,
    text: 'Solange du überall ein bisschen bist, bist du nirgends. Nimm dir ein Viertel. Stell Dealer hin, stell Kämpfer dazu, zeig dich, bis die Leute dich zuerst grüßen.',
    abschluss: 'Die Bäckerin will heute kein Geld von dir. Halt das nicht für Zuneigung.',
    ziel: { typ: 'gebiete', wert: 1 }, lohn: { geld: 300, ruf: 20 }, danach: 'erste_waesche',
  },

  // Kapitel 3
  {
    id: 'erste_stammkunden', kapitel: 3, titel: 'Wer wiederkommt', sprecher: null, neben: true,
    text: 'Laufkundschaft läuft weg, das sagt schon der Name. Du willst Leute, die wiederkommen. Dafür muss Ware da sein, der Preis muss stimmen, und niemand darf neben ihnen erschossen werden. Bring es auf 40 Stammkunden.',
    abschluss: 'Vierzig Leute, die jeden Tag an dich denken. Du merkst dir ihre Gesichter lieber nicht. Eins davon wohnt zwei Häuser neben euch.',
    ziel: { typ: 'kunden', wert: 40 }, lohn: { geld: 500, ruf: 15 }, danach: 'erstes_viertel',
  },
  {
    id: 'erstes_boot', kapitel: 3, titel: 'Eigener Kiel', sprecher: 'ebbe',
    text: 'Du kaufst bei mir kleine Mengen zu großen Preisen. Mir ist das recht. Aber du starrst seit einer Woche auf die Boote. Kauf dir eins, dann holst du dir deine Ware selbst. Ich verliere dich ungern. Also deinen Umsatz.',
    abschluss: 'Es schwimmt, das konnte man vom letzten nicht sagen. Taufe es nicht auf den Namen deiner Mutter. Das bringt Fragen.',
    ziel: { typ: 'weg', weg: 'boot', wert: 1 }, lohn: { geld: 400, ruf: 15 }, danach: 'erstes_viertel',
  },
  {
    id: 'erster_laster', kapitel: 3, titel: 'Etwas mit Ladefläche', sprecher: null,
    text: 'Eine ganze Bootsladung trägt niemand mehr im Rucksack nach Hause. Kauf einen Lieferwagen, am besten einen, den man sofort wieder vergisst.',
    abschluss: 'An der Seite steht noch „Blumen Rossi, immer frisch“. Du lässt es dran. Zweimal am Tag will jemand Tulpen.',
    ziel: { typ: 'laster', wert: 1 }, lohn: { geld: 300, ruf: 10 }, danach: 'erstes_boot',
  },
  {
    id: 'erstes_lager', kapitel: 3, titel: 'Vier Wände ohne Fenster', sprecher: null,
    text: 'Euer Haus platzt. Im Schrank ist kein Platz mehr für Kleidung, und deine Mutter schläft eine Wand weiter. Bau ein Lager, dann klingelt der Ärger nicht bei ihr. Und denk daran: Wo viele Laster hinfahren, fährt irgendwann auch jemand mit Blaulicht hin.',
    abschluss: 'Viel Platz, ein dickes Schloss, ein Nachtwächter mit Kreuzworträtsel. Er sucht ein Wort für „fremdes Eigentum“ mit fünf Buchstaben.',
    ziel: { typ: 'lager', wert: 1 }, lohn: { geld: 500, ruf: 10 }, danach: 'erster_laster',
  },
  {
    id: 'erste_lieferung', kapitel: 3, titel: 'Blumen Rossi liefert', sprecher: null,
    text: 'Kai, Laster, Lager: So sollte es laufen, und zwar ohne dich am Steuer. Bring 100 Einheiten heil an. Schick die Wagen nicht im Konvoi, das hier ist keine Parade.',
    abschluss: 'Hundert. Kein Kratzer, keine Kontrolle. Der Nachtwächter hat das Wort gefunden: „Beute“. Er schaut dich dabei nicht an.',
    ziel: { typ: 'geliefert', wert: 100 }, lohn: { geld: 600, ruf: 15 }, danach: 'erstes_lager',
  },
  {
    id: 'blaulicht', kapitel: 3, titel: 'Blau im Rückspiegel', sprecher: null, neben: true,
    text: 'Eines Tages winkt dich jemand mit der Kelle raus, und dein Fuß entscheidet schneller als du. Häng eine Verfolgung ab. Enge Straßen helfen, Hupen nicht.',
    abschluss: 'Weg sind sie. Deine Hände zittern noch eine Stunde. Am nächsten Tag steht in der Zeitung, ein Obststand sei „aus ungeklärter Ursache“ umgezogen.',
    ziel: { typ: 'entkommen', wert: 1 }, lohn: { geld: 300, ruf: 15 }, danach: 'erster_laster',
  },
  {
    id: 'erster_informant', kapitel: 3, titel: 'Jemand, der zurückruft', sprecher: null, neben: true,
    text: 'Bis jetzt fragst du, wenn es brennt. Besser wäre jemand, der sich meldet, bevor es brennt. Bezahl eine Quelle fest, jeden Tag, auch an den langweiligen. Such dir jemanden, der Angst hat. Aber nicht zu viel.',
    abschluss: 'Du hast jetzt Augen an einer Stelle, an der du nie stehst. Denk daran: Wer dir alles erzählt, kann auch anderen alles erzählen.',
    ziel: { typ: 'informanten', wert: 1 }, lohn: { geld: 200, ruf: 10 }, danach: 'erstes_boot',
  },
  {
    id: 'nandos_glueck', kapitel: 3, titel: 'Nandos neues Auto', sprecher: 'nando',
    text: 'Gefällt er dir? Bar bezahlt! Fünf Nächte Kasino, und ich hab in einer Woche mehr gemacht als du im ganzen Sommer. Zehntausend! Und du immer mit deinen Listen. Wann hast du die zehntausend voll? Ich warte auf dich. Aber nicht ewig.',
    abschluss: 'Zehntausend, Respekt. Der Wagen? Den hab ich, äh, verliehen. Ans Kasino. Nur bis Dienstag.',
    ziel: { typ: 'vermoegen', wert: 10000 }, lohn: { geld: 0, ruf: 15 }, danach: 'erste_lieferung',
  },
  {
    id: 'timo', kapitel: 3, titel: 'Zimmer 14', sprecher: 'nando',
    text: 'Timo liegt in der Klinik. Zimmer 14. Er lag zwei Stunden in einer Seitenstraße, und alle sind vorbeigegangen. Es war Schnee. Vielleicht von einer deiner Ecken, vielleicht nicht. Sag nichts. Ich will es nicht wissen. Lass nur diesen Tag vorbeigehen.',
    abschluss: 'Er ist wach. Er hat gefragt, ob ich böse auf ihn bin. Auf ihn. Ich geh jetzt spielen, da muss ich nicht denken. Mach ruhig weiter. Machst du ja sowieso.',
    ziel: { typ: 'tag', wert: 1 }, lohn: { geld: 0, ruf: 0 }, danach: 'nandos_glueck',
  },
  {
    id: 'spielplatz', kapitel: 3, titel: 'Zwei Schaukeln', sprecher: null, neben: true,
    text: 'Seit Zimmer 14 gehst du Umwege. Auf einem davon liegt ein leeres Grundstück, auf dem früher eine Schaukel stand. Du könntest einen Spielplatz bauen. Du weißt selbst nicht, ob für die Leute oder für dich.',
    abschluss: 'Zwei Schaukeln, eine Rutsche, eine Bank. Eine Frau bedankt sich bei dir. Du sagst „gern geschehen“ und schaust dabei auf die Rutsche.',
    ziel: { typ: 'gebaut', art: 'spielplatz', wert: 1 }, lohn: { geld: 0, ruf: 10 }, danach: 'timo',
  },
  {
    id: 'guter_name', kapitel: 3, titel: 'Ein guter Name', sprecher: null, neben: true,
    text: 'Die Leute reden über dich, je nach Straße sehr verschieden. Ansehen lässt sich bauen, und wer beliebt ist, wird seltener verraten. Bring es auf 25. Und lass vor dem Spielplatz bitte niemanden schießen.',
    abschluss: 'Jemand hat dir Tomaten vor die Tür gestellt. Kein Zettel, keine Drohung, nur Tomaten. Du suchst trotzdem nach dem Zettel.',
    ziel: { typ: 'ansehen', wert: 25 }, lohn: { geld: 0, ruf: 15 }, danach: 'spielplatz',
  },
  {
    id: 'vipern_gruss', kapitel: 3, titel: 'Blumen von Vesna', sprecher: 'vesna',
    text: 'Du hast einen hübschen kleinen Laden, Schatz. Ich habe dir Blumen geschickt. Weiße, die nimmt man für beides. Verkauf woanders, oder ich schicke drei Leute mit der Vase hinterher.',
    abschluss: 'Alle drei zurück, alle drei humpeln. Die Vase hätte ich trotzdem gern wieder. Sie war von meiner Großmutter.',
    ziel: { typ: 'kaempfe', wert: 3 }, lohn: { geld: 700, ruf: 20 }, danach: 'timo',
  },
  {
    id: 'vipern_ueberbieten', kapitel: 3, titel: 'Der Preis ist persönlich', sprecher: 'vesna', neben: true,
    text: 'Ich habe letzten Monat elf Versteigerungen gewonnen. Weißt du, warum? Weil alle anderen aufhören, wenn es wehtut. Schnapp mir zwei Geschäfte weg, Schatz. Dann weiß ich, dass du auch nicht aufhören kannst.',
    abschluss: 'Zweimal überboten. Ich habe mir das eingerahmt. Kauf nicht zu viel, Schatz. So hat mein Vorgänger verloren.',
    ziel: { typ: 'geschaefte', wert: 2 }, lohn: { geld: 800, ruf: 20 }, danach: 'vipern_gruss',
  },
  {
    id: 'vipern_viertel', kapitel: 3, titel: 'Ins Nest', sprecher: null,
    text: 'Vesna hat zwei Schwächen: Sie unterschätzt Leute, und sie zahlt schlecht. Nimm den Vipern ein Viertel ab. Erst Kämpfer, dann sofort Dealer, sonst gehört es ihnen morgen wieder.',
    abschluss: 'Die Schlangen an den Wänden sind überstrichen. Wenn die Sonne schräg steht, sieht man sie noch.',
    ziel: { typ: 'gebiete', rivale: 'vipern', wert: 1 }, lohn: { geld: 1000, ruf: 25 }, danach: 'vipern_gruss',
  },
  {
    id: 'groesseres_boot', kapitel: 3, titel: 'Kein Platz mehr an Deck', sprecher: null, neben: true,
    text: 'Dein Boot liegt so tief, dass die Fische einsteigen. Bau den Seeweg aus. Mehr Platz, mehr Motor, weniger Beten.',
    abschluss: 'Jetzt überholst du den Zoll. Nicht winken dabei. Der Letzte hat gewunken.',
    ziel: { typ: 'weg', weg: 'boot', wert: 2 }, lohn: { geld: 1000, ruf: 20 }, danach: 'vipern_viertel',
  },
  {
    id: 'drei_viertel', kapitel: 3, titel: 'Vesna zählt nach', sprecher: 'vesna',
    text: 'Ich habe früher auf dem Markt Tomaten verkauft. Dann kamen Männer und wollten Standgeld. Heute bin ich die Männer. Du auch bald, Schatz. Drei Viertel, und du merkst keinen Unterschied mehr.',
    abschluss: 'Na siehst du. Ich koche mir jetzt einen Tee und überlege, ob ich noch Lust habe. Nimm es nicht persönlich. Nimm es als Warnung.',
    ziel: { typ: 'gebiete', wert: 3 }, lohn: { geld: 1500, ruf: 25 }, danach: 'vipern_viertel',
  },

  // Kapitel 4
  {
    id: 'umwege', kapitel: 4, titel: 'Umwege erhöhen die Ortskenntnis', sprecher: null, neben: true,
    text: 'Deine Wagen fahren immer dieselbe Straße. Früher oder später fällt das jemandem auf, der eine Kelle besitzt. Schick zwei Laster unterwegs woandershin, bevor es eng wird. Ankommen müssen sie trotzdem.',
    abschluss: 'Zweimal vorbeigelotst. Der Fahrer sagt, er habe Ecken der Stadt gesehen, die er gar nicht sehen wollte.',
    ziel: { typ: 'umgeleitet', wert: 2 }, lohn: { geld: 1000, ruf: 15 }, danach: 'drei_viertel',
  },
  {
    id: 'aufruesten', kapitel: 4, titel: 'Unter den Kartoffeln', sprecher: 'nando',
    text: 'Weißt du, was in der Wache alles liegt? Das halbe Lager der Stadt, hübsch beschriftet. Eine Tür, vier müde Beamte. Ich sag ja nur. Du müsstest halt vorher einkaufen: drei Waffen, mindestens. Und du müsstest verrückt sein.',
    abschluss: 'Ich hab sie unter die Kartoffeln gelegt. Timo hat gefragt, wer so viele Kartoffeln isst. Er ist wieder zu Hause. Er zittert noch.',
    ziel: { typ: 'waffen', wert: 3 }, lohn: { geld: 1000, ruf: 10 }, danach: 'drei_viertel',
  },
  {
    id: 'die_wache', kapitel: 4, titel: 'Fundbüro', sprecher: null,
    text: 'Die Polizeiwache überfallen. Laut ausgesprochen klingt es noch dümmer. Nimm deine besten Leute mit, geh schnell rein und noch schneller raus. Danach suchen sie dich. Alle.',
    abschluss: 'Der Wachhabende sagt aus, es seien vierzig Mann gewesen. Du lässt ihm das. Er muss da morgen wieder hin.',
    ziel: { typ: 'ueberfallen', ort: 'polizei', wert: 1 }, lohn: { geld: 2500, ruf: 40 }, danach: 'aufruesten',
  },
  {
    id: 'stadtraetin', kapitel: 4, titel: 'Eine Spende für die Zukunft', sprecher: 'weidenfels',
    text: 'Der Polizeichef ist außer sich, die Presse auch. Ich könnte beide beruhigen. Leider ist mein Wahlkampf unterfinanziert, und das macht mich so unkonzentriert. Man findet mich im Rathaus. Zweite Tür, kein Schild.',
    abschluss: 'Wie großzügig. Es war übrigens ein Gasleck. Ein bewaffnetes Gasleck, aber ein Gasleck.',
    ziel: { typ: 'bestochen', wer: 'politik', wert: 1 }, lohn: { geld: 1500, ruf: 30 }, danach: 'die_wache',
  },
  {
    id: 'glatte_strassen', kapitel: 4, titel: 'Löcher im Haushalt', sprecher: 'weidenfels', neben: true,
    text: 'Die Straßen dieser Stadt sind eine Schande, und die Kasse ist leer, fragen Sie nicht, warum. Ein privater Gönner könnte sie ausbauen. Die Bürger bekämen Busse. Und Ihre Blumen kämen schneller an.',
    abschluss: 'Man fährt wie auf Butter. Der Busfahrer hat vor Rührung die Haltestelle verpasst.',
    ziel: { typ: 'strassen', wert: 3 }, lohn: { geld: 1000, ruf: 25 }, danach: 'stadtraetin',
  },
  {
    id: 'erstes_hotel', kapitel: 4, titel: 'Meerblick', sprecher: 'weidenfels',
    text: 'Unter uns: Leute mit Läden werden geprüft, Leute mit Hotels werden eingeladen. Die Stadt hätte gern ein Haus mit Dachterrasse. Ich hätte gern einen festen Tisch darauf. Und Sie hätten ein Konto, das niemanden mehr wundert.',
    abschluss: 'Entzückend. Der Koch ist begabt, der Pianist ist traurig, die Gäste zahlen bar. Reservieren Sie mir den Tisch am Geländer.',
    ziel: { typ: 'gebaut', art: 'hotel', wert: 1 }, lohn: { geld: 2000, ruf: 30 }, danach: 'stadtraetin',
  },
  {
    id: 'erste_beteiligung', kapitel: 4, titel: 'Ein Stuhl am langen Tisch', sprecher: 'prinz', neben: true,
    text: 'Sie kaufen Straßenecken. Reizend. Meine Familie kauft Firmen, da kommt das Geld von selbst und trägt eine Krawatte. Zehn Prozent an irgendetwas, und man gibt Ihnen einen Stuhl. Vorausgesetzt, Sie können still sitzen.',
    abschluss: 'Willkommen am langen Tisch. Der Kaffee ist dünn, die Lügen sind dicker als auf der Straße. Sie werden sich zu Hause fühlen.',
    ziel: { typ: 'beteiligung', wert: 1 }, lohn: { geld: 1000, ruf: 25 }, danach: 'erstes_hotel',
  },
  {
    id: 'erstes_flugzeug', kapitel: 4, titel: 'Über den Wolken ist kein Zoll', sprecher: 'ebbe',
    text: 'Ein Boot sieht man vom Leuchtturm aus. Ein kleines Flugzeug sieht keiner, der vorher ein Kuvert bekommen hat. Auf dem Flugplatz ist eine Maschine zu haben, der Pilot gleich mit. Er trinkt nur Wasser. In der Branche ist das selten.',
    abschluss: 'Du hast ein Flugzeug. Als du das erste Mal bei mir standest, hattest du ein Loch im Schuh.',
    ziel: { typ: 'weg', weg: 'flugzeug', wert: 1 }, lohn: { geld: 2000, ruf: 30 }, danach: 'erstes_hotel',
  },
  {
    id: 'in_den_dschungel', kapitel: 4, titel: 'Hinter dem Regen', sprecher: null,
    text: 'Dort, wo die Straße aufhört, fängt der Schnee an. Flieg hin und schau es dir an. Du hast lange genug bezahlt, ohne zu wissen, wofür.',
    abschluss: 'Es ist heiß und nass, und alle lächeln. Eine alte Frau im Dorf lächelt nicht. Sie fragt, wie lange du diesmal bleibst. „Diesmal?“, sagst du. „Es kommt immer einer“, sagt sie.',
    ziel: { typ: 'reisen', karte: 'plantage', wert: 1 }, lohn: { geld: 1500, ruf: 20 }, danach: 'erstes_flugzeug',
  },
  {
    id: 'erstes_feld', kapitel: 4, titel: 'Ein Stück Hang', sprecher: null, neben: true,
    text: 'Bisher hast du bei anderen bestellt und genommen, was übrig war. Hier drüben kann man den Anfang kaufen: ein Feld, etwas Wasser, viel Himmel. Der Bauer nimmt deine Hand und schaut dabei auf seine eigene.',
    abschluss: 'Das Feld gehört dir. Der Bauer fragt, ob er abends noch auf der Mauer sitzen darf. Von dort hat sein Vater immer das Wetter gelesen.',
    ziel: { typ: 'felder', wert: 1 }, lohn: { geld: 1000, ruf: 20 }, danach: 'in_den_dschungel',
  },
  {
    id: 'erste_feldernte', kapitel: 4, titel: 'Wasser, Hände, Wachen', sprecher: null, neben: true,
    text: 'Ein Feld will drei Dinge: Wasser, Leute und jemanden, der aufpasst. Fehlt eins, merkst du es erst bei der Ernte. Hol 100 Einheiten Rohware vom Feld. Und schau ab und zu nach oben, da schaut manchmal jemand zurück.',
    abschluss: 'Hundert, eigenhändig von anderen geerntet. Am Abend sitzen alle auf der Mauer, und einer singt etwas über Bohnen.',
    ziel: { typ: 'geerntet', wert: 100 }, lohn: { geld: 1500, ruf: 20 }, danach: 'erstes_feld',
  },
  {
    id: 'eigene_ernte', kapitel: 4, titel: 'Eigene Ernte', sprecher: null,
    text: 'Wer kauft, zahlt den Preis. Wer produziert, macht ihn. Stell drüben Arbeiter an und bring 60 Einheiten zusammen. Ebbe wird es überleben. Ebbe überlebt alles.',
    abschluss: 'Sechzig. Im Dorf wird weniger Mais angebaut, dafür stehen jetzt zwei Fernseher auf der Veranda. Satt macht nur eins von beidem.',
    ziel: { typ: 'produziert', karte: 'plantage', wert: 60 }, lohn: { geld: 2500, ruf: 30 }, danach: 'in_den_dschungel',
  },
  {
    id: 'der_oberst', kapitel: 4, titel: 'Der Oberst sammelt Uhren', sprecher: 'weidenfels',
    text: 'Der Oberst mag keine fremden Flugzeuge. Aus Prinzip. Er hat viele Prinzipien, sie stehen alle auf einer Preisliste. Die Liste hängt in der Kaserne. Nehmen Sie Bargeld mit, er ist ein altmodischer Mann.',
    abschluss: 'Er war sehr angetan. Ihr Flugzeug ist jetzt offiziell ein Wetterballon.',
    ziel: { typ: 'bestochen', wer: 'militaer', wert: 1 }, lohn: { geld: 2000, ruf: 30 }, danach: 'eigene_ernte',
  },
  {
    id: 'krone_viertel', kapitel: 4, titel: 'Ein Zacken aus der Krone', sprecher: 'prinz',
    text: 'Gestatten, Prinz. Ich heiße wirklich so. Meine Familie macht das seit drei Generationen, wir haben ein Wappen. Sie haben eine Sporttasche. Betreten Sie meine Viertel, und wir lernen uns von einer anderen Seite kennen.',
    abschluss: 'Sie haben meinen Leuten den Teppich weggezogen, und es war ein sehr guter Teppich. Das bekommen Sie zurück. Mit Zinsen.',
    ziel: { typ: 'gebiete', rivale: 'krone', wert: 1 }, lohn: { geld: 3500, ruf: 40 }, danach: 'der_oberst',
  },

  // Kapitel 5
  {
    id: 'leerer_stuhl', kapitel: 5, titel: 'Der leere Stuhl', sprecher: 'mutter',
    text: 'Timo ist gestern Nacht gestorben. Diesmal ist er nicht mehr aufgewacht. Ich habe ihn als Baby auf dem Arm gehabt. Komm zur Beerdigung oder komm nicht. Aber schick keinen Kranz. Bitte keinen großen Kranz.',
    abschluss: 'Du hast ganz hinten gestanden. Nando hat dich gesehen. Er hat nichts gesagt. Das macht mir mehr Angst, als wenn er geschrien hätte.',
    ziel: { typ: 'tag', wert: 1 }, lohn: { geld: 0, ruf: 0 }, danach: 'krone_viertel',
  },
  {
    id: 'die_schule', kapitel: 5, titel: 'Eine Tafel aus Messing', sprecher: null, neben: true,
    text: 'Eine Schule. Neun Klassenzimmer, ein Dach, das dicht ist, und keine Ecke von dir im Umkreis. Es macht nichts wieder gut, das weißt du. Aber es wäre immerhin eine Schule.',
    abschluss: 'Die Schulleiterin fragt, welcher Name auf die Tafel soll. Du sagst: Timo. Sie fragt, wer das war. Du sagst, ein Freund. Das ist fast wahr.',
    ziel: { typ: 'gebaut', art: 'schule', wert: 1 }, lohn: { geld: 0, ruf: 30 }, danach: 'leerer_stuhl',
  },
  {
    id: 'von_allein', kapitel: 5, titel: 'Von allein', sprecher: null,
    text: 'Nando kommt nicht mehr vorbei, und du machst wieder alles selbst. So geht man kaputt. Hol dir drei Läufer und bezahl einen davon als Manager, dann plant er seine Runde ohne dich.',
    abschluss: 'Alles läuft jetzt auch, wenn du schläfst. Wenn du schläfst.',
    ziel: { typ: 'laeufer', wert: 3 }, lohn: { geld: 3000, ruf: 30 }, danach: 'leerer_stuhl',
  },
  {
    id: 'der_verrat', kapitel: 5, titel: 'Jemand kennt die Route', sprecher: null,
    text: 'Zum dritten Mal standen fremde Leute genau dort, wo dein Geld vorbeikam. Das ist kein Pech mehr. Jemand hat ihnen gesagt, wann deine Läufer gehen und welche Tür bei dir klemmt. Halt stand, dann erfährst du vielleicht, wer.',
    abschluss: 'Der Letzte, der noch reden kann, redet: Es war Nando. Geld wollte er keins dafür. Du hattest gehofft, es wäre wegen Geld gewesen.',
    ziel: { typ: 'kaempfe', wert: 5 }, lohn: { geld: 4000, ruf: 40 }, danach: 'von_allein',
  },
  {
    id: 'viele_ohren', kapitel: 5, titel: 'Die Stadt hat Ohren', sprecher: 'tamm', neben: true,
    text: 'Ihr Freund hat Sie überrascht. Mich hat überrascht, dass Sie das überrascht hat. Leute wie Sie halten sich drei Quellen, die einander nicht kennen. Meine Preise haben Sie ja. Die der anderen müssen Sie selbst herausfinden.',
    abschluss: 'Drei Quellen. Jetzt wissen Sie fast so viel über diese Stadt wie ich. Schlafen Sie noch gut? Ich auch nicht.',
    ziel: { typ: 'informanten', wert: 3 }, lohn: { geld: 2000, ruf: 25 }, danach: 'der_verrat',
  },
  {
    id: 'gegen_alle', kapitel: 5, titel: 'Drei Banden, ein Thema', sprecher: 'flut', neben: true, ausloeser: 'buendnis',
    text: 'Flut. Docks. Kurz: Die anderen haben sich zusammengetan, gegen dich. Nicht schön, aber du bist zu groß geworden. Bündnisse gehen kaputt. An Geld, an Neid, an Prügel. Such dir was aus.',
    abschluss: 'Kaputt. War abzusehen. Die Krone wollte Protokoll führen.',
    ziel: { typ: 'buendnis', wert: 1 }, lohn: { geld: 5000, ruf: 50 }, danach: 'drei_viertel',
  },
  {
    id: 'vier_felder', kapitel: 5, titel: 'Vom Tal bis zum Kamm', sprecher: 'ebbe', neben: true,
    text: 'Ich hör, du hast jetzt Land. Früher warst du mein kleinster Kunde. Bei vier Feldern bist du mein größtes Problem, dann ruft mich nämlich keiner mehr an. Mach ruhig. Ich wollte schon immer wissen, wie sich Ruhe anhört.',
    abschluss: 'Vier. Gestern hat mein Telefon den ganzen Tag nicht geklingelt. Ich hab abgehoben, ob es noch geht. Es geht noch.',
    ziel: { typ: 'felder', wert: 4 }, lohn: { geld: 5000, ruf: 40 }, danach: 'erste_feldernte',
  },
  {
    id: 'viele_kunden', kapitel: 5, titel: 'Eine kleine Stadt für sich', sprecher: 'tamm', neben: true,
    text: 'Ich habe nachgerechnet, rein dienstlich. Wenn Sie 200 Stammkunden haben, kaufen bei Ihnen mehr Leute, als sonntags in die Kirche gehen. Der Pfarrer hat bessere Musik, Sie haben die besseren Öffnungszeiten.',
    abschluss: 'Zweihundert. Der Pfarrer hat mich gefragt, wo seine Leute bleiben. Ich habe gesagt, es liege am Wetter.',
    ziel: { typ: 'kunden', wert: 200 }, lohn: { geld: 5000, ruf: 40 }, danach: 'krone_viertel',
  },
  {
    id: 'erster_grosshandel', kapitel: 5, titel: 'Die andere Seite des Tisches', sprecher: 'flut', neben: true,
    text: 'Flut. Docks. Uns fehlt Ware. Du hast zu viel. Verkauf im Großen, dann sind wir quitt mit dem Markt. 200 Einheiten, an wen, ist mir egal. Aber merk dir: Wer von dir lebt, hasst dich irgendwann.',
    abschluss: 'Geliefert. Ordentlich. Früher hast du am Kai gestanden und auf Ebbe gewartet. Jetzt warten Leute auf dich.',
    ziel: { typ: 'grosshandel', wert: 200 }, lohn: { geld: 4000, ruf: 35 }, danach: 'krone_viertel',
  },
  {
    id: 'sechs_viertel', kapitel: 5, titel: 'Tee mit dem Prinzen', sprecher: 'prinz',
    text: 'Ihr Freund hat an meinem Kamin gesessen und geweint. Ich habe ihm Tee gegeben. Reden wir also nicht darüber, wer hier der Böse ist. Sechs Viertel, dann haben Sie mehr als ich. Holen Sie sie sich, wenn Sie können.',
    abschluss: 'Meine Leute grüßen Sie jetzt zuerst. Drei Generationen, ein Wappen, und dann kommt jemand mit einer Sporttasche.',
    ziel: { typ: 'gebiete', wert: 6 }, lohn: { geld: 6000, ruf: 50 }, danach: 'der_verrat',
  },
  {
    id: 'saubere_weste', kapitel: 5, titel: 'Saubere Weste', sprecher: 'weidenfels',
    text: 'Ich werde Bürgermeisterin. Das steht so gut wie fest, ich habe die Stimmen schon gesehen. Meine Freunde sollten dann vorzeigbar sein. Bringen Sie 25.000 Dollar auf die helle Seite, bevor jemand mit Taschenrechner kommt.',
    abschluss: 'Tadellos. Laut Unterlagen haben Sie sehr viele Zimmer vermietet. Einige davon gibt es sogar.',
    ziel: { typ: 'gewaschen', wert: 25000 }, lohn: { geld: 5000, ruf: 40 }, danach: 'sechs_viertel',
  },
  {
    id: 'eigene_landebahn', kapitel: 5, titel: 'Wo früher Schafe standen', sprecher: null, neben: true,
    text: 'Am Stadtrand liegt ein Feld, lang, flach und langweilig. Genau richtig. Bau eine eigene Landebahn, dann stellt am Flugplatz niemand mehr Fragen. Halt den Oberst bei Laune, sonst kommt oben jemand dazwischen.',
    abschluss: 'Die erste Maschine setzt auf. Ein Schäfer sieht zu, nimmt den Hut ab und geht. Du weißt nicht, ob das Respekt war oder ein Abschied.',
    ziel: { typ: 'landebahn', wert: 1 }, lohn: { geld: 6000, ruf: 40 }, danach: 'sechs_viertel',
  },
  {
    id: 'ganze_stadt', kapitel: 5, titel: 'Alles', sprecher: 'ebbe',
    text: 'Acht Viertel hat Puerto Blanco. Ich hab viele kommen sehen, die eins wollten, und zwei, die alle wollten. Einer davon verkauft heute Eis. Der andere nicht. Mich geht das nichts an, ich hab dir nur immer die Ware verkauft.',
    abschluss: 'Das war’s. Die ganze Stadt. Ich gehe übrigens in Rente. Du hast mich nie gefragt, wie ich wirklich heiße.',
    ziel: { typ: 'gebiete', wert: 8 }, lohn: { geld: 15000, ruf: 100 }, danach: 'saubere_weste',
  },
  {
    id: 'stille_danach', kapitel: 5, titel: 'Die Stille danach', sprecher: 'nando',
    text: 'Ich schreibe dir, weil ich dich nicht sehen kann. Ich bin im Norden und schweiße wieder. Den Verrat bereue ich, aber nicht jeden Tag. Schau dir morgen früh die Stadt an, nur eine Minute. Und sag mir dann, dass es das wert war.',
    abschluss: 'PS: Du musst nicht antworten. Der Garten hier ist klein, aber es wächst was. Ich spiele nicht mehr. Seit 41 Tagen. Ich zähle jetzt so was.',
    ziel: { typ: 'tag', wert: 1 }, lohn: { geld: 0, ruf: 50 }, danach: 'ganze_stadt',
  },
];

export const AUFTRAG_VORLAGEN = [
  {
    id: 'endlos_verkauf', titel: 'Festwoche', sprecher: 'weidenfels', ziel: { typ: 'wareVerkauft' },
    text: 'Die Hotels sind voll, und die Gäste haben Langeweile. Wer jetzt {n} Einheiten unter die Leute bringt, hat ausgesorgt. Von mir haben Sie das natürlich nicht.',
    abschluss: 'Rekordbesuch, Rekordumsatz, Rekord in der Notaufnahme. Zwei davon erwähne ich in meiner Rede.',
    basis: 150, wachstum: 1.3, rundung: 10, lohn: { geld: 3000, ruf: 15 }, lohnWachstum: 1.3,
  },
  {
    id: 'endlos_umsatz', titel: 'Wetten, dass nicht?', sprecher: 'ebbe', ziel: { typ: 'geldVerdient' },
    text: 'Ja, ich bin in Rente. Nein, ich kann es nicht lassen. Ich wette mit einem Angler, dass du keine {n} Dollar mehr einnimmst. Lass mich ruhig verlieren.',
    abschluss: 'Der Angler hat jetzt mein Ruder. Hier, dein Anteil an seiner Schadenfreude.',
    basis: 20000, wachstum: 1.35, rundung: 1000, lohn: { geld: 4000, ruf: 15 }, lohnWachstum: 1.3,
  },
  {
    id: 'endlos_kampf', titel: 'Neue Gesichter, alte Ideen', sprecher: 'tamm', ziel: { typ: 'kaempfe' },
    text: 'Am Bahnhof steigen jede Woche Leute aus, die Ihren Platz wollen. Nach {n} verlorenen Kämpfen kaufen sie erfahrungsgemäß eine Rückfahrkarte. Reine Statistik.',
    abschluss: 'Der Fahrkartenschalter meldet lange Schlangen. Ich nenne das Prävention.',
    basis: 6, wachstum: 1.2, rundung: 1, hoechstens: 40, lohn: { geld: 3500, ruf: 20 }, lohnWachstum: 1.25,
  },
  {
    id: 'endlos_ernte', titel: 'Regenzeit', sprecher: null, ziel: { typ: 'produziert' },
    text: 'Drüben kommt der große Regen, danach ist die Piste Suppe. Bring vorher {n} Einheiten zusammen. Und bezahl das Dorf, bevor du dich bezahlst.',
    abschluss: 'Alles im Trockenen. Das Dorf hat jetzt eine Brücke. Sie haben sie nicht nach dir benannt.',
    basis: 120, wachstum: 1.3, rundung: 10, lohn: { geld: 3500, ruf: 15 }, lohnWachstum: 1.3,
  },
  {
    id: 'endlos_runden', titel: 'Wie ein Uhrwerk', sprecher: null, ziel: { typ: 'runden' },
    text: 'Imperien gehen selten an Kugeln kaputt und oft an Verspätung. Lass deine Läufer {n} volle Runden schaffen.',
    abschluss: 'Alle pünktlich. Einer hat sich sogar für zwei Minuten entschuldigt. Du fragst dich, was er über dich gehört hat.',
    basis: 12, wachstum: 1.25, rundung: 1, hoechstens: 80, lohn: { geld: 2500, ruf: 12 }, lohnWachstum: 1.25,
  },
  {
    id: 'endlos_lieferung', titel: 'Blumen für die ganze Stadt', sprecher: null, ziel: { typ: 'geliefert' },
    text: 'Blumen Rossi hat inzwischen einen guten Namen und keinen einzigen Gärtner. Bring {n} Einheiten heil in deine Lager.',
    abschluss: 'Alles angekommen. Die Handelskammer möchte Blumen Rossi auszeichnen. Du sagst wegen Heuschnupfen ab.',
    basis: 300, wachstum: 1.3, rundung: 50, lohn: { geld: 3500, ruf: 15 }, lohnWachstum: 1.3,
  },
  {
    id: 'endlos_schmieren', titel: 'Pflege der Freundschaft', sprecher: 'weidenfels', ziel: { typ: 'bestochen' },
    text: 'Es gab Neuwahlen, Beförderungen und eine Scheidung. Lauter neue Leute, die Sie noch nicht mögen. Mit {n} Umschlägen wäre das Eis gebrochen.',
    abschluss: 'Man grüßt Sie wieder auf dem Flur. Der eine oder andere sogar mit Ihrem richtigen Namen.',
    basis: 3, wachstum: 1.15, rundung: 1, hoechstens: 10, lohn: { geld: 3000, ruf: 15 }, lohnWachstum: 1.3,
  },
  {
    id: 'endlos_schulden', titel: 'Persönlich vorbeischauen', sprecher: 'mutter', ziel: { typ: 'eingetrieben' },
    text: 'Früher bist du zu den Leuten hingegangen, jetzt schickst du immer jemanden. Hol dir {n} Dollar selbst ab. Dann siehst du wenigstens, von wem sie kommen.',
    abschluss: 'Und, hast du sie dir angeschaut? Gut. Vergiss sie nicht gleich wieder.',
    basis: 4000, wachstum: 1.3, rundung: 500, lohn: { geld: 2000, ruf: 12 }, lohnWachstum: 1.3,
  },
  {
    id: 'endlos_ueberfall', titel: 'Eigentum ist relativ', sprecher: 'vesna', ziel: { typ: 'ueberfallen' },
    text: 'Ich hab wieder einen Marktstand, Schatz. Tomaten. Ehrliche Arbeit, furchtbar langweilig. Gib mir was zu lesen: {n} Überfälle, und ich kauf sogar die Zeitung.',
    abschluss: 'Seite eins. Ich habe es ausgeschnitten und den Rest zum Einwickeln genommen.',
    basis: 2, wachstum: 1.2, rundung: 1, hoechstens: 8, lohn: { geld: 4500, ruf: 20 }, lohnWachstum: 1.3,
  },
  {
    id: 'endlos_geschaefte', titel: 'Der längere Atem', sprecher: 'prinz', ziel: { typ: 'geschaefte' },
    text: 'Ich spiele jetzt Schach gegen mich selbst und verliere. Bei Versteigerungen sehe ich nur noch zu. Gewinnen Sie {n} davon, und zwar so, dass es den anderen wehtut. Ein alter Mann braucht Unterhaltung.',
    abschluss: 'Vorzüglich. Der Herr mit dem Hut hat geweint. Ich musste an meine besten Jahre denken.',
    basis: 3, wachstum: 1.15, rundung: 1, hoechstens: 10, lohn: { geld: 3000, ruf: 15 }, lohnWachstum: 1.3,
  },
  {
    id: 'endlos_waesche', titel: 'Großer Waschtag', sprecher: 'weidenfels', ziel: { typ: 'gewaschen' },
    text: 'Das Finanzamt hat einen neuen Leiter. Er ist jung, er ist fleißig, es ist furchtbar. Bringen Sie {n} Dollar auf die helle Seite, solange er noch seinen Stuhl einstellt.',
    abschluss: 'Er hat Ihre Bücher gelobt. Er hat gesagt, sie läsen sich wie ein Roman. Ich habe das Thema gewechselt.',
    basis: 15000, wachstum: 1.3, rundung: 1000, lohn: { geld: 3000, ruf: 12 }, lohnWachstum: 1.3,
  },
  {
    id: 'endlos_boerse', titel: 'Gute Schuhe', sprecher: null, ziel: { typ: 'boerseGewinn' },
    text: 'An der Börse erkennt man dich inzwischen an den Schuhen. Mach {n} Dollar Gewinn, ganz ohne Gasse, Waffe und Alibi. Nur mit Nerven.',
    abschluss: 'Alles legal. Du suchst beim Rausgehen trotzdem nach dem Hinterausgang.',
    basis: 3000, wachstum: 1.3, rundung: 100, lohn: { geld: 1500, ruf: 10 }, lohnWachstum: 1.3,
  },
  {
    id: 'endlos_ruhe', titel: 'Sonntagsessen', sprecher: 'mutter', ziel: { typ: 'tag' },
    text: 'Komm am Sonntag zum Essen. Halt einfach {n} Tage durch, ohne dass ich deinen Namen im Radio höre. Mehr wünsche ich mir gar nicht.',
    abschluss: 'Du hast zwei Teller gegessen und nur dreimal aus dem Fenster geschaut. Das ist ein Anfang.',
    basis: 2, wachstum: 1.15, rundung: 1, hoechstens: 7, lohn: { geld: 1000, ruf: 10 }, lohnWachstum: 1.2,
  },
  {
    id: 'endlos_feldernte', titel: 'Alles muss runter', sprecher: null, ziel: { typ: 'geerntet' },
    text: 'Die Felder stehen voll, und am Horizont sammelt sich etwas, das Regen sein kann oder das Militär. Hol {n} Einheiten Rohware herein, bevor es sich entscheidet.',
    abschluss: 'Alles drin. Es war dann doch nur Regen. Die Arbeiter stehen darin, das Gesicht nach oben, und keiner geht hinein.',
    basis: 250, wachstum: 1.3, rundung: 10, lohn: { geld: 3500, ruf: 15 }, lohnWachstum: 1.3,
  },
  {
    id: 'endlos_grosshandel', titel: 'Lieferant der Lieferanten', sprecher: 'flut', ziel: { typ: 'grosshandel' },
    text: 'Flut. Die Kleinen sitzen auf dem Trockenen. {n} Einheiten im Großen, dann haben alle zu tun und keiner Zeit für Dummheiten. Rechne selbst.',
    abschluss: 'Alle zu tun. Keine Dummheiten. Fast keine.',
    basis: 300, wachstum: 1.3, rundung: 50, lohn: { geld: 4000, ruf: 15 }, lohnWachstum: 1.3,
  },
];

/*
 * Kurze Nebensätze für {damals}, je Art der Erinnerung. Einen zufällig wählen. Sie stehen im Ereignis immer
 * zwischen Kommas oder am Satzende und nie in wörtlicher Rede.
 */
export const ERINNERUNGEN = {
  zeuge: ['als es an der Ecke geknallt hat', 'als du dachtest, die Straße sei leer', 'als oben im Fenster noch Licht brannte'],
  entlassen: ['als du gesagt hast, es gebe keine Arbeit mehr', 'als du den Schlüssel zurückverlangt hast', 'als der Abschied nur ein Nicken war'],
  betrogen: ['als du beim Teilen falsch gezählt hast', 'als die Rechnung nicht stimmte und du es wusstest', 'als du das Geld genommen und dich nicht mehr gemeldet hast'],
  geholfen: ['als du stehen geblieben bist und alle anderen weitergingen', 'als du geholfen hast, ohne nach dem Grund zu fragen', 'als du einmal nicht weggesehen hast'],
  verraten: ['als Fremde auf einmal alles über dich wussten', 'als dein Vertrauen plötzlich einen Preis hatte', 'als jemand geredet hat, der bei dir am Tisch saß'],
  umgekommen: ['als am Abend ein Stuhl frei blieb', 'als niemand mehr etwas sagen wollte', 'als alle noch dachten, es dauere nur eine Nacht'],
  brand: ['als der Himmel über den Dächern rot war', 'als die halbe Straße mit Eimern dastand', 'als es drei Tage lang nach Rauch roch'],
  versprechen: ['als du die Hand darauf gegeben hast', 'als du „versprochen“ gesagt hast, so nebenbei', 'als du dein Wort gegeben hast, weil es gerade gut klang'],
};

export const EREIGNISSE = [
  // ---------- Anfang: wenig Geld, viele Türen ----------
  {
    id: 'verlorene_boerse', titel: 'Fundsache', bild: 'passant_a', gewicht: 4, einmal: true, bedingung: { bisVermoegen: 3000 },
    text: 'Vor dir auf dem Pflaster liegt eine Geldbörse. Dick. Drinnen: ein Wochenlohn, ein Foto von zwei Kindern und eine Adresse um die Ecke.',
    wahl: [
      { text: 'Zurückbringen', gut: { text: 'Die Frau weint, dann kocht sie Kaffee. Bis zum Abend weiß die ganze Straße, dass du in Ordnung bist.', wirkung: { ansehen: 4, ruf: 2 } } },
      { text: 'Geld nehmen, Börse in den Briefkasten', gut: { text: 'Hundertzwanzig Dollar. Das Foto hast du zurückgesteckt. Es hat dich trotzdem angesehen.', wirkung: { geld: 120, ansehen: -1 } } },
    ],
  },
  {
    id: 'hedda_ahnt', titel: 'Hedda räumt Dosen', bild: 'passant_g', gewicht: 4, einmal: true, bedingung: { abTag: 2, bisVermoegen: 8000 },
    text: 'Hedda vom Laden stapelt Dosen, ohne dich anzusehen. „Du kommst müde, du gehst nervös, und du hast neue Schuhe. Ich bin alt, nicht blind. Was machst du nachts?“',
    wahl: [
      { text: 'Die Wahrheit sagen', chance: 0.6,
        gut: { text: 'Sie stellt die Dose ab. „Dann pass auf dich auf. Und nie in meinem Laden.“ Mehr sagt sie nicht. Sie hat dir die Hand gedrückt.', wirkung: { ansehen: 3 }, folge: { id: 'hedda_bitte', nachTagen: 3 } },
        schlecht: { text: '„Mein Sohn hat das auch gemacht“, sagt sie. Es gibt kein Foto von ihm im Laden. Das fällt dir erst jetzt auf.', wirkung: { ansehen: -2 }, folge: { id: 'hedda_anzeige', nachTagen: 2 } } },
      { text: '„Ich trage Zeitungen aus.“', chance: 0.4,
        gut: { text: 'Sie nickt. Sie glaubt dir kein Wort, aber sie mag, dass du dir Mühe gibst.', wirkung: {} },
        schlecht: { text: '„Welche denn?“, fragt sie. Dir fällt keine ein. In der ganzen Stadt gibt es zwei.', wirkung: { ansehen: -3 }, folge: { id: 'hedda_anzeige', nachTagen: 3 } } },
      { text: 'Umschlag unter die Kasse schieben', kosten: 100, gut: { text: 'Am nächsten Tag liegt der Umschlag in deinem Briefkasten. Ungeöffnet. Daneben ein Glas Marmelade.', wirkung: { geld: 100, ansehen: 1 } } },
    ],
  },
  {
    id: 'hedda_bitte', titel: 'Heddas Rechnung', bild: 'passant_g', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Hedda sitzt vor einem Stapel Mahnungen. „Du weißt, ich will dein Geld nicht. Aber der Laden macht Freitag zu, wenn nichts passiert.“ Es fällt ihr sichtlich schwer.',
    wahl: [
      { text: 'Schulden bezahlen', kosten: { anteil: 0.15, min: 150, max: 1500 }, gut: { text: 'Sie schreibt dir einen Schuldschein, mit Zinsen, in Schönschrift. Du weißt jetzt schon, dass sie ihn abstottert.', wirkung: { ansehen: 8, ruf: 3 } } },
      { text: 'Den Laden als Lager benutzen dürfen', chance: 0.5,
        gut: { text: 'Sie nickt, ohne aufzusehen. Hinter den Dosen ist jetzt Platz für dich. Sie singt nicht mehr beim Einräumen.', wirkung: { ware: 10, geld: 150, ansehen: -3 } },
        schlecht: { text: '„Raus“, sagt Hedda. Sie wird nicht laut. Das ist schlimmer.', wirkung: { ansehen: -5 } } },
      { text: 'Nichts tun', gut: { text: 'Am Samstag hängt ein Schild in der Tür: „Danke für 31 Jahre“. Am Montag hat sie doch wieder geöffnet. Ihre Schwester hat verkauft, was sie hatte.', wirkung: { ansehen: -3 } } },
    ],
  },
  {
    id: 'hedda_anzeige', titel: 'Zwei Beamte und eine Dose Erbsen', bild: 'polizist', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Zwei Beamte stehen vor deiner Tür. Jemand hat sich „Sorgen gemacht“. Der jüngere hat eine Tüte aus Heddas Laden in der Hand.',
    wahl: [
      { text: 'Höflich bleiben und Kaffee anbieten', chance: 0.6,
        gut: { text: 'Sie trinken zwei Tassen und loben die Tapete. Im Protokoll steht „keine Auffälligkeiten“.', wirkung: { fahndung: 3 } },
        schlecht: { text: 'Der ältere findet die Tapete sehr interessant. Besonders die Stelle, die locker ist.', wirkung: { fahndung: 10, ware: { anteil: -0.3, min: 2 } } } },
      { text: 'Scheine in die Tüte legen', kosten: { anteil: 0.1, min: 80, max: 800 }, gut: { text: '„Die Erbsen sind ja ganz schön teuer geworden“, sagt der jüngere. Sie gehen.', wirkung: { fahndung: -3 } } },
    ],
  },
  {
    id: 'jojo_reich', titel: 'Jojo ist schneller', bild: 'passant_h', gewicht: 4, einmal: true, bedingung: { abTag: 2, bisVermoegen: 15000 },
    text: 'Jojo hat in der Schule von dir abgeschrieben. Jetzt hält er neben dir, neues Auto, Sonnenbrille um zehn Uhr abends. „Börse, Kasino, alles! Steig ein, leg was dazu, ich verdopple es dir. Bis Mittwoch.“',
    wahl: [
      { text: 'Geld mitgeben', kosten: { anteil: 0.2, min: 80, max: 4000 }, chance: 0.4,
        gut: { text: 'Mittwoch. Jojo wirft dir ein Bündel zu und lacht zu laut. Du zählst nach. Es stimmt, und das macht dir mehr Sorgen, als wenn es fehlen würde.', wirkung: { geld: { anteil: 0.45, min: 160, max: 8000 } }, folge: { id: 'jojo_schulden', nachTagen: 4 } },
        schlecht: { text: 'Mittwoch kommt. Jojo nicht.', wirkung: {}, folge: { id: 'jojo_schulden', nachTagen: 2 } } },
      { text: 'Ablehnen und ihm Glück wünschen', gut: { text: '„Du warst schon immer vorsichtig“, sagt er. Es klingt wie eine Krankheit. Du siehst den Rücklichtern länger nach, als du wolltest.', wirkung: {}, folge: { id: 'jojo_schulden', nachTagen: 5 } } },
    ],
  },
  {
    id: 'jojo_schulden', titel: 'Jojo ohne Auto', bild: 'passant_h', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Jojo steht im Hauseingang, die Sonnenbrille hat nur noch ein Glas. „Ich schulde Leuten Geld. Den Leuten, bei denen man nicht im Rückstand ist. Bis heute Nacht.“',
    wahl: [
      { text: 'Seine Schulden zahlen', kosten: { anteil: 0.25, min: 200, max: 6000 }, gut: { text: 'Er umarmt dich, bis es unangenehm wird. „Das vergesse ich dir nie.“ Du denkst: Doch.', wirkung: { ansehen: 2 }, folge: { id: 'jojo_dank', nachTagen: 5 } } },
      { text: 'Ihn bei dir verstecken', chance: 0.5,
        gut: { text: 'Drei Tage schläft er auf deinem Boden und isst deinen Käse. Dann haben die Leute einen anderen gefunden, der ihnen Geld schuldet.', wirkung: { ruf: 3 }, folge: { id: 'jojo_dank', nachTagen: 6 } },
        schlecht: { text: 'Sie treten die Tür nachts um drei ein. Es ist deine Tür.', wirkung: { ueberfall: true, geld: { anteil: -0.1, min: 50 } } } },
      { text: '„Ich kann dir nicht helfen.“', gut: { text: 'Er nickt lange. Dann nimmt er die Brille ab und schaut dich an, als wollte er sich dein Gesicht merken.', wirkung: {}, folge: { id: 'jojo_zorn', nachTagen: 4 } } },
    ],
  },
  {
    id: 'jojo_dank', titel: 'Ein Brief von Jojo', bild: 'passant_h', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Jojo arbeitet jetzt auf der Fähre. Er schickt dir einen Umschlag und schreibt: „Erste Rate. Ich war seit Wochen in keinem Kasino. Ich gehe sogar Umwege.“ Das Geld ist in kleinen Scheinen.',
    wahl: [
      { text: 'Annehmen', gut: { text: 'Du steckst es ein. Er braucht das Gefühl, dass es etwas wert ist.', wirkung: { geld: { anteil: 0.05, min: 120, max: 1500 } } } },
      { text: 'Zurückschicken, mit Gruß', gut: { text: 'Eine Woche später erzählt die halbe Fähre, dass du jemand bist, der keine Rechnung schreibt.', wirkung: { ansehen: 5, ruf: 4 } } },
    ],
  },
  {
    id: 'jojo_zorn', titel: 'Alte Freunde wissen alles', bild: 'passant_h', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Zu Hause war jemand an deinem Geld, ganz ohne Kratzer an der Tür. Jemand wusste, dass der Schlüssel unter dem dritten Stein liegt. Das wussten nur du und Jojo. Ihr wart neun, als ihr den Stein ausgesucht habt.',
    wahl: [
      { text: 'Ihn suchen lassen', chance: 0.5,
        gut: { text: 'Sie finden ihn am Bahnhof. Er gibt zurück, was er noch hat. Keiner von euch sagt etwas über den Stein.', wirkung: { geld: { anteil: -0.05, min: 40 }, ruf: 5 } },
        schlecht: { text: 'Er ist weg. Das Geld auch. Jetzt weiß jeder, dass man dich bestehlen kann.', wirkung: { geld: { anteil: -0.2, min: 100 }, ruf: -4 } } },
      { text: 'Es gut sein lassen', gut: { text: 'Du wechselst das Schloss. Den Stein wirfst du ins Meer.', wirkung: { geld: { anteil: -0.15, min: 80 } } } },
    ],
  },
  {
    id: 'insider_tipp', titel: 'Der Mann mit der Zeitung', bild: 'passant_f', gewicht: 3, bedingung: { abVermoegen: 300 },
    text: 'Ein Mann im Regenmantel setzt sich neben dich. Es regnet nicht. „Ich putze in einer Vorstandsetage“, sagt er. „Die reden, als wäre ich eine Pflanze. Morgen steigt etwas. Zahl den Eintritt, dann weißt du, was.“',
    wahl: [
      { text: 'Tipp kaufen und einsteigen', kosten: { anteil: 0.15, min: 60, max: 10000 }, zahlart: 'bank', chance: 0.42,
        gut: { text: 'Der Kurs hüpft wie versprochen. Du verkaufst, bevor du anfängst, dich für klug zu halten.', wirkung: { bank: { anteil: 0.35, min: 130, max: 22000 } } },
        schlecht: { text: 'Der Kurs fällt durch den Boden. Der Mann putzt nirgends. Er sitzt jetzt neben jemand anderem.', wirkung: {} } },
      { text: 'Fragen, warum er selbst noch putzt', gut: { text: 'Er denkt nach. Dann steht er auf und geht. Der Regenmantel hat ein Loch.', wirkung: {} } },
      { text: 'Der Börsenaufsicht melden', chance: 0.5,
        gut: { text: 'Die Aufsicht bedankt sich mit einem Schreiben, auf dem dein Name richtig geschrieben ist. Der Bank gefällt das.', wirkung: { bonitaet: 6, fahndung: -2 } },
        schlecht: { text: 'Die Aufsicht hätte da ein paar Fragen. An dich.', wirkung: { fahndung: 5 } } },
    ],
  },
  {
    id: 'kasino_kredit', titel: 'Auf Kosten des Hauses', bild: 'haendler', gewicht: 3, einmal: true, bedingung: { abTag: 2, bisVermoegen: 6000 },
    text: 'Jemand vom Kasino hält dir ein Tablett mit Jetons hin. „Eine Aufmerksamkeit. Zahlen Sie es zurück, wann es Ihnen passt.“ Das Lächeln hat viele Zähne und keine Wärme.',
    wahl: [
      { text: 'Annehmen und einlösen', gut: { text: 'Dreihundert Dollar, einfach so. Unterschrieben hast du irgendwas mit „spätestens“.', wirkung: { bank: 300 }, folge: { id: 'kasino_eintreiber', nachTagen: 3 } } },
      { text: 'Alles auf Rot', chance: 0.47,
        gut: { text: 'Rot. Du gibst dem Haus seine Jetons zurück und behältst den Rest. Man bittet dich sehr herzlich, noch zu bleiben.', wirkung: { bank: 300 } },
        schlecht: { text: 'Schwarz. Das Tablett ist leer, das Lächeln ist noch da.', wirkung: {}, folge: { id: 'kasino_eintreiber', nachTagen: 3 } } },
      { text: 'Dankend ablehnen', gut: { text: '„Vernünftig“, sagt die Garderobenfrau leise. Sie hat schon viele Mäntel behalten müssen.', wirkung: {} } },
    ],
  },
  {
    id: 'kasino_eintreiber', titel: 'Wann es Ihnen passt', bild: 'raeuber', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Es passt jetzt. Das jedenfalls finden die zwei, die auf deinem Sofa sitzen. Aus den dreihundert Dollar sind fünfhundert geworden. „Teppiche sind teuer“, sagt einer.',
    wahl: [
      { text: 'Zahlen', kosten: 500, gut: { text: 'Sie quittieren und wünschen einen angenehmen Abend. Einer rückt noch das Kissen gerade.', wirkung: {} } },
      { text: 'Auf später vertrösten', chance: 0.4,
        gut: { text: '„Später kostet extra“, sagen sie, nehmen, was in der Schublade liegt, und gehen.', wirkung: { geld: { anteil: -0.2, min: 100 } } },
        schlecht: { text: 'Später war das falsche Wort.', wirkung: { ueberfall: true } } },
      { text: 'Rauswerfen', chance: 0.35,
        gut: { text: 'Sie fallen die Treppe hinunter, sehr zu ihrer Überraschung. Das Kasino schreibt dich ab. Unter „Verluste, sonstige“.', wirkung: { ruf: 8 } },
        schlecht: { text: 'Du fällst die Treppe hinunter. Oben zählt jemand dein Geld.', wirkung: { geld: { anteil: -0.4, min: 200 }, ruf: -3 } } },
    ],
  },
  {
    id: 'koffer_kai', titel: 'Herrenloses Gepäck', bild: 'kontakt', gewicht: 4, einmal: true, bedingung: { viertel: 'hafen' },
    text: 'Zwischen zwei Containern steht ein Koffer. Braun, schwer, abgeschlossen. Weit und breit niemand, nur eine Möwe, und die schaut betont weg.',
    wahl: [
      { text: 'Mitnehmen', chance: 0.6,
        gut: { text: 'Unter gefalteten Hemden liegt Geld. Die Hemden haben eingestickte Initialen. Du liest sie lieber nicht.', wirkung: { geld: { anteil: 0.2, min: 250, max: 5000 } }, folge: { id: 'koffer_besitzer', nachTagen: 4 } },
        schlecht: { text: 'Zwölf Bibeln und ein Wecker. Er klingelt nachts um vier. Du findest ihn drei Nächte lang nicht.', wirkung: { stimmung: -2 } } },
      { text: 'Stehen lassen', gut: { text: 'Als du dich umdrehst, ist der Koffer weg. Die Möwe auch.', wirkung: {} } },
    ],
  },
  {
    id: 'koffer_besitzer', titel: 'Initialen', bild: 'passant_b', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Ein höflicher älterer Herr fragt im Viertel nach einem braunen Koffer. Es gehe ihm nicht ums Geld. Es gehe um die Hemden, die habe seine Frau noch bestickt.',
    wahl: [
      { text: 'Koffer und Geld zurückgeben', kosten: { anteil: 0.2, min: 250, max: 5000 }, gut: { text: 'Er streicht über die Hemden. Dann gibt er dir eine Karte ohne Namen. „Falls Sie einmal jemanden brauchen.“ Am Abend steht jemand vor deiner Tür.', wirkung: { figur: 'kaempfer', ruf: 5 } } },
      { text: 'Nur die Hemden zurückgeben', gut: { text: '„Mehr wollte ich nicht“, sagt er. Seine Begleiter sehen das anders, aber er winkt ab.', wirkung: { ansehen: 3 } } },
      { text: 'Nie gesehen, tut mir leid', chance: 0.5,
        gut: { text: 'Er bedankt sich und geht weiter von Tür zu Tür. Du hörst ihn noch lange klopfen.', wirkung: {} },
        schlecht: { text: '„Schade“, sagt er. Seine Begleiter ziehen die Jacken aus und legen sie ordentlich über das Geländer.', wirkung: { ueberfall: true } } },
    ],
  },
  {
    id: 'strassenhund', titel: 'Drei Beine, viel Meinung', bild: 'laeufer_a', gewicht: 4, einmal: true, bedingung: { bisVermoegen: 20000 },
    text: 'Seit zwei Tagen läuft dir ein Hund nach. Er hat drei Beine und den Blick eines Buchhalters. Er bellt genau die Leute an, die du auch nicht magst.',
    wahl: [
      { text: 'Behalten und füttern', kosten: 30, gut: { text: 'Er schläft vor deiner Tür und schnarcht wie ein Schiffsmotor. Du nennst ihn Inkasso.', wirkung: { stimmung: 4 }, folge: { id: 'hund_bellt', nachTagen: 4 } } },
      { text: 'Verscheuchen', gut: { text: 'Er geht drei Schritte, setzt sich und sieht dich an. Du gehst dann eben selbst.', wirkung: {} } },
    ],
  },
  {
    id: 'hund_bellt', titel: 'Inkasso schlägt an', bild: 'raeuber', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Drei Uhr nachts. Inkasso bellt die Tür an. Draußen flüstert jemand: „Du hast gesagt, da ist kein Hund.“',
    wahl: [
      { text: 'Tür aufreißen', chance: 0.65,
        gut: { text: 'Sie rennen und verlieren unterwegs eine Tasche mit dem Ertrag des Abends. Inkasso bekommt Wurst.', wirkung: { geld: { anteil: 0.05, min: 100, max: 1000 }, ruf: 3 } },
        schlecht: { text: 'Es sind mehr, als es klang.', wirkung: { ueberfall: true } } },
      { text: 'Licht an und laut telefonieren', gut: { text: '„Ja, zwei Mann, bewaffnet, ich halte sie auf!“, rufst du in den Hörer. Das Telefon ist abgestellt. Es wirkt trotzdem.', wirkung: {} } },
    ],
  },
  {
    id: 'falsche_polizei', titel: 'Dienstmarke aus Blech', bild: 'polizist', gewicht: 3, bedingung: { bisVermoegen: 25000 },
    text: '„Polizei, Taschenkontrolle!“ Die Beamtin trägt Turnschuhe, und auf der Marke steht „Sheriff“. Sie schwitzt mehr als du.',
    wahl: [
      { text: 'Mitspielen und zahlen', kosten: 40, gut: { text: 'Sie salutiert mit der falschen Hand. Billiger wirst du heute niemanden bestechen.', wirkung: {} } },
      { text: 'Nach der Dienstnummer fragen', chance: 0.7,
        gut: { text: '„Sieben“, sagt sie. Dann läuft sie weg. Die Mütze bleibt da. Sie steht dir.', wirkung: { ruf: 2 } },
        schlecht: { text: 'Sie war echt. Neu, arm und jetzt sehr beleidigt.', wirkung: { fahndung: 6 } } },
      { text: 'Ihr einen Job anbieten', chance: 0.5,
        gut: { text: '„Wird das bezahlt?“, fragt sie. Du kannst sie direkt mitnehmen.', wirkung: { figur: 'laeufer' } },
        schlecht: { text: 'Sie überlegt, greift nach deiner Tasche und rennt. Die Turnschuhe waren also Absicht.', wirkung: { geld: -60 } } },
    ],
  },
  {
    id: 'alte_lehrerin', titel: 'Setzen, bitte', bild: 'passant_e', gewicht: 2, einmal: true, bedingung: { abTag: 3 },
    text: 'Deine alte Mathelehrerin erkennt dich sofort. „Du warst gut im Kopfrechnen. Was ist daraus geworden?“ Sie sieht die Tasche, dann dich. Sie rechnet auch noch schnell.',
    wahl: [
      { text: 'Lügen: Buchhaltung', gut: { text: '„Das freut mich“, sagt sie. Sie dreht sich nach ein paar Metern noch einmal um. Du nicht.', wirkung: { ansehen: 1, stimmung: -1 } } },
      { text: 'Ihr etwas für die Schulbücherei geben', kosten: { anteil: 0.05, min: 50, max: 1000 }, gut: { text: 'Sie zählt es, schreibt eine Quittung und sagt: „Auf den Cent genau hättest du früher hinzugefügt, woher es kommt.“', wirkung: { ansehen: 4 } } },
      { text: 'Wortlos weitergehen', gut: { text: 'Hinter dir sagt sie leise deinen Namen, so wie damals beim Aufrufen.', wirkung: { ansehen: -1 } } },
    ],
  },
  {
    id: 'die_moewe', titel: 'Luftraub', bild: 'passant_c', gewicht: 2, einmal: true, bedingung: { viertel: 'strand' },
    text: 'Du legst den Umschlag kurz auf die Mauer, um dir die Schuhe zu binden. Eine Möwe hält ihn für ein Fischbrötchen. Sie ist sehr überzeugt davon.',
    wahl: [
      { text: 'Hinterherrennen', chance: 0.5,
        gut: { text: 'Nach dreihundert Metern Strand lässt sie los. Das Geld ist nass, und eine Familie applaudiert.', wirkung: { ruf: -1, ansehen: 1 } },
        schlecht: { text: 'Sie fliegt aufs Meer. Du stehst bis zum Bauch im Wasser und verhandelst mit einem Vogel.', wirkung: { geld: -60, ruf: -2 } } },
      { text: 'Ein echtes Fischbrötchen anbieten', kosten: 5, gut: { text: 'Sie prüft beide Angebote und nimmt den Fisch. Der ehrlichste Handel der Woche.', wirkung: {} } },
    ],
  },
  {
    id: 'das_system', titel: 'Ein Mann, ein System', bild: 'passant_d', gewicht: 2, bedingung: { bisVermoegen: 30000 },
    text: 'Vor dem Kasino hält dich ein Mann am Ärmel fest. In seinem Heft stehen tausende Zahlen. „Es kann nicht verlieren. Mir fehlt nur der Einsatz. Einmal noch.“ Seine Schuhe haben keine Sohlen mehr.',
    wahl: [
      { text: 'Einsatz geben', kosten: { anteil: 0.05, min: 50, max: 1500 }, chance: 0.2,
        gut: { text: 'Er kommt mit einem Bündel zurück und gibt dir die Hälfte. Dann dreht er um und geht wieder hinein. Du siehst ihm nach, bis die Tür zufällt.', wirkung: { geld: { anteil: 0.12, min: 120, max: 3500 } } },
        schlecht: { text: 'Nach acht Minuten steht er wieder draußen. „Fast“, sagt er. Das Heft hat eine neue Zeile.', wirkung: {} } },
      { text: 'Ihm ein Essen kaufen', kosten: 15, gut: { text: 'Er isst zwei Portionen und redet eine Stunde nicht über Zahlen. Dann fragt er, wie spät es ist.', wirkung: { ansehen: 2 } } },
      { text: 'Weitergehen', gut: { text: '„Morgen vielleicht“, ruft er dir nach. Zu dir oder zu sich.', wirkung: {} } },
    ],
  },
  {
    id: 'reifenpanne', titel: 'Vorne rechts, Luft raus', bild: 'polizist', gewicht: 3, bedingung: { abVermoegen: 500 },
    text: 'Dein Reifen ist platt. Das Ersatzrad liegt im Kofferraum, ganz unten, unter allem, was niemand sehen soll. Neben dir hält eine Streifenpolizistin. „Brauchen Sie Hilfe?“ Sie krempelt schon die Ärmel hoch.',
    wahl: [
      { text: '„Danke, mein Bruder kommt gleich.“', chance: 0.6,
        gut: { text: 'Sie nickt und fährt. Du wartest eine Stunde auf einen Bruder, den du nicht hast, falls sie noch mal vorbeischaut.', wirkung: {} },
        schlecht: { text: '„Dann warte ich mit Ihnen.“ Sie bleibt. Nach vierzig Minuten fragt sie, was da so riecht.', wirkung: { fahndung: 8, ware: { anteil: -0.2, min: 2 } } } },
      { text: 'Auf der Felge weiterfahren', gut: { text: 'Funken bis zur nächsten Kreuzung. Das Auto klingt wie ein Orchester im Aufzug. Die Werkstatt lacht, dann rechnet sie ab.', wirkung: { geld: -90, fahndung: 2 } } },
      { text: 'Kofferraum auf, alles auf eine Karte', chance: 0.25,
        gut: { text: 'Sie schaut hinein, sieht eine Decke und zieht am Rad. Die Decke bleibt liegen. Sie wünscht gute Fahrt. Du setzt dich erst mal auf den Bordstein.', wirkung: { ruf: 4 } },
        schlecht: { text: 'Sie hebt die Decke an. „Ach“, sagt sie. Dann sagt sie lange nichts.', wirkung: { fahndung: 20, ware: { anteil: -0.5, min: 5 } } } },
    ],
  },
  {
    id: 'huetchenspiel', titel: 'Unter welchem Becher?', bild: 'haendler', gewicht: 3, bedingung: { viertel: 'markt', bisVermoegen: 50000 },
    text: 'Drei Becher, eine Kugel, flinke Hände. Drumherum stehen fünf Leute, die alle gewinnen und alle dieselben Schuhe tragen.',
    wahl: [
      { text: 'Mitspielen', kosten: 50, chance: 0.15,
        gut: { text: 'Du zeigst auf den Ärmel statt auf den Becher. Stille. Dann wirst du ausbezahlt und gebeten zu gehen.', wirkung: { geld: 150, ruf: 2 } },
        schlecht: { text: 'Leer. Die fünf Leute schütteln gleichzeitig den Kopf.', wirkung: {} } },
      { text: 'Fragen, ob jemand Arbeit sucht', chance: 0.5,
        gut: { text: 'Die flinken Hände haben genug vom Stehen. Verkaufen, sagt sie, sei auch nur ein Becherspiel.', wirkung: { figur: 'dealer' } },
        schlecht: { text: '„Wir haben schon Arbeit“, sagen alle fünf.', wirkung: {} } },
      { text: 'Zuschauen und lernen', gut: { text: 'Eine halbe Stunde, zwölf Verlierer. Alle gehen mit dem Gefühl, knapp daneben gelegen zu haben. Knapp war keiner.', wirkung: {} } },
    ],
  },

  // ---------- Leute: wer für dich arbeitet und was das mit ihnen macht ----------
  {
    id: 'kasse_stimmt_nicht', titel: 'Es fehlt etwas', bild: 'dealer_a', gewicht: 5, bedingung: { mindArt: 'dealer' },
    text: 'Bei {person} fehlt Geld. Nicht viel, aber jede Woche ein bisschen mehr. {person} schaut auf den Boden, bevor du überhaupt fragst.',
    wahl: [
      { text: 'Zuhören', chance: 0.7,
        gut: { text: 'Die Mutter braucht eine Pflegerin. {person} wollte es zurücklegen, wirklich. Am nächsten Tag stimmt die Kasse, sogar mit Trinkgeld.', wirkung: { loyalitaet: 0.3, geld: { anteil: -0.02, min: 20, max: 500 } } },
        schlecht: { text: 'Eine lange Geschichte mit einer kranken Tante. Du kennst die Tante. Sie tanzt.', wirkung: { geld: { anteil: -0.05, min: 40, max: 1500 }, ruf: -2 } } },
      { text: 'Vor allen anderen laut werden', gut: { text: 'Das Geld ist am Abend da. Alle haben verstanden. Seitdem hören die Gespräche auf, wenn du den Raum betrittst.', wirkung: { geld: { anteil: 0.03, min: 60, max: 1000 }, loyalitaet: -0.3, ruf: 3 } } },
      { text: 'Rauswerfen', gut: { text: '{person} legt den Schlüssel hin und geht. Kein Wort. Draußen regnet es zum ersten Mal seit Wochen.', wirkung: { verlierePerson: true, loyalitaet: -0.1 } } },
    ],
  },
  {
    id: 'kranke_mutter', titel: 'Zwei Tage frei', bild: 'laeufer_a', gewicht: 4, bedingung: { mindLeute: 1 },
    text: '{person} braucht Geld und zwei freie Tage. Eine Operation in der Hauptstadt, für die Mutter. „Ich hab noch nie gefragt“, sagt {person}. Das stimmt.',
    wahl: [
      { text: 'Geld geben, Zeit geben', kosten: { anteil: 0.08, min: 80, max: 2500 }, gut: { text: 'Drei Tage später ist {person} zurück, mit einem Kuchen, der die Reise nicht gut überstanden hat. Alle essen davon.', wirkung: { loyalitaet: 0.5, stimmung: 8 } } },
      { text: 'Nur die Zeit geben', gut: { text: '{person} nickt und fährt. Das Geld kommt am Ende von jemand anderem. Von wem, sagt dir keiner.', wirkung: { loyalitaet: -0.1 } } },
      { text: 'Ablehnen, es ist viel los', gut: { text: '{person} arbeitet weiter, pünktlich und genau. Lächeln siehst du dieses Gesicht nicht mehr.', wirkung: { loyalitaet: -0.5, stimmung: -8 } } },
    ],
  },
  {
    id: 'aussteigen', titel: 'Ein Kind ist unterwegs', bild: 'kaempfer_a', gewicht: 3, bedingung: { mindLeute: 3, abTag: 5 },
    text: '{person} dreht die Mütze in den Händen. „Wir kriegen ein Kind. Ich will nicht, dass es mal fragt, was ich mache.“ Pause. „Lässt du mich gehen?“',
    wahl: [
      { text: 'Gehen lassen, mit Startgeld', kosten: { anteil: 0.06, min: 100, max: 3000 }, gut: { text: '{person} macht eine Fahrradwerkstatt auf. Du bekommst eine Karte zur Geburt. Du stellst sie auf den Tisch, dann in die Schublade, dann wieder auf den Tisch.', wirkung: { verlierePerson: true, loyalitaet: 0.4, ansehen: 5 } } },
      { text: 'Gehen lassen', gut: { text: 'Ihr gebt euch die Hand. „Ich hab nichts gesehen“, sagt {person}. „Die ganzen Jahre nicht.“', wirkung: { verlierePerson: true, loyalitaet: 0.1 } } },
      { text: '„Hier geht man nicht einfach.“', gut: { text: '{person} bleibt. Die anderen haben zugehört. Jeder rechnet jetzt nach, wie lange er selbst noch bleiben muss.', wirkung: { loyalitaet: -0.6, stimmung: -12, ruf: 3 } } },
    ],
  },
  {
    id: 'abwerbung', titel: 'Ein besseres Angebot', bild: 'vipern', gewicht: 4, bedingung: { mindLeute: 2, abVermoegen: 2000 },
    text: '{person} erzählt es dir selbst: Die Vipern bieten das Doppelte. „Ich hab gesagt, ich überleg’s mir. Ich überleg’s mir jetzt. Bei dir.“',
    wahl: [
      { text: 'Drauflegen', kosten: { anteil: 0.07, min: 80, max: 3000 }, gut: { text: '„Geht doch“, sagt {person}. Bis zum Abend haben noch zwei andere ein Angebot der Vipern. Angeblich.', wirkung: { loyalitaet: 0.2 } } },
      { text: 'An die gemeinsame Zeit erinnern', chance: 0.5,
        gut: { text: '{person} schnaubt, lacht und bleibt. „Du bist geizig, aber du merkst dir Geburtstage.“', wirkung: { loyalitaet: 0.3 } },
        schlecht: { text: '„Von gemeinsamer Zeit kann ich nichts kaufen.“ Am Morgen ist der Platz leer.', wirkung: { verlierePerson: true } } },
      { text: 'Gute Reise wünschen', gut: { text: '{person} geht. Eine Woche später kommt eine Postkarte: „Die zahlen doppelt, aber nie.“', wirkung: { verlierePerson: true, loyalitaet: 0.1 } } },
    ],
  },
  {
    id: 'spitzel_verdacht', titel: 'Einer von uns', bild: 'passant_f', gewicht: 4, einmal: true, bedingung: { mindLeute: 4, abFahndung: 20 },
    text: 'Zweimal war die Polizei vor euch da. Alle reden, alle flüstern, und alle schauen auf {person}. Beweise gibt es keine. Nur einen Anruf, den keiner erklären will.',
    wahl: [
      { text: '{person} wegschicken', chance: 0.45,
        gut: { text: 'Danach ist Ruhe. Kein Blaulicht mehr vor der Zeit. Du hattest recht und fühlst dich trotzdem nicht so.', wirkung: { verlierePerson: true, fahndung: -10 } },
        schlecht: { text: '{person} geht, ohne sich umzudrehen. Der Rest atmet auf. Einer davon etwas zu laut.', wirkung: { verlierePerson: true }, folge: { id: 'spitzel_falsch', nachTagen: 3 } } },
      { text: 'Eine falsche Fährte legen', chance: 0.55,
        gut: { text: 'Du erzählst jedem eine andere Adresse. Die Polizei fährt zu einer davon. Der, dem du sie erzählt hast, ist schon weg, als du zurückkommst.', wirkung: { fahndung: -8, ruf: 5 } },
        schlecht: { text: 'Alle merken, dass du sie prüfst. Auch die, die nie etwas getan haben.', wirkung: { loyalitaet: -0.4 } } },
      { text: 'Nichts tun', gut: { text: 'Du sagst, das sei Zufall. Keiner widerspricht. Keiner redet mehr beim Essen.', wirkung: { stimmung: -8, fahndung: 6 } } },
    ],
  },
  {
    id: 'spitzel_falsch', titel: 'Falsch gelegen', bild: 'passant_c', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Eine Frau wartet vor deiner Tür. „Sie haben meine bessere Hälfte vor die Tür gesetzt. Eine Stunde später kam die Polizei. Da wird bis heute geschwiegen, wissen Sie das? Für Sie.“ Der Anruf damals ging an sie. Hochzeitstag.',
    wahl: [
      { text: 'Anwalt bezahlen', kosten: { anteil: 0.12, min: 200, max: 6000 }, gut: { text: 'Nach zwei Wochen geht die Zellentür auf. Gegrüßt wirst du nicht mehr. Aber deine Leute haben gesehen, dass du bezahlt hast.', wirkung: { loyalitaet: 0.4, ansehen: 3 } } },
      { text: 'Dich entschuldigen', gut: { text: 'Sie hört es sich an. „Das wird drinnen sicher eine große Hilfe sein“, sagt sie und geht.', wirkung: { stimmung: -5, ansehen: -2 } } },
      { text: 'Tür schließen', gut: { text: 'Sie bleibt noch eine Stunde stehen. Du weißt es, weil du eine Stunde lang durch den Spion schaust.', wirkung: { loyalitaet: -0.5, ansehen: -4 } } },
    ],
  },
  {
    id: 'zwei_streiten', titel: 'Es geht um einen Stuhl', bild: 'kaempfer_b', gewicht: 3, bedingung: { mindLeute: 3 },
    text: 'Zwei deiner Leute schreien sich an, {person} mittendrin. Es geht um einen Stuhl. Natürlich geht es nicht um den Stuhl.',
    wahl: [
      { text: 'Beide an einen Tisch setzen', chance: 0.7,
        gut: { text: 'Nach zwei Stunden ist es raus: Einer hat den anderen im Kampf allein gelassen. Jetzt ist es gesagt. Der Stuhl wird gemeinsam verbrannt.', wirkung: { loyalitaet: 0.3, stimmung: 5 } },
        schlecht: { text: 'Jetzt gibt es zwei kaputte Stühle.', wirkung: { stimmung: -6 } } },
      { text: 'Partei für {person} ergreifen', gut: { text: '{person} grinst. Der andere setzt sich ab jetzt immer mit dem Rücken zur Wand.', wirkung: { loyalitaet: -0.2 } } },
      { text: 'Den Stuhl kaufen und selbst drauf sitzen', kosten: 20, gut: { text: 'Alle schweigen, dann lacht einer. Der Stuhl ist übrigens sehr unbequem.', wirkung: { stimmung: 6 } } },
    ],
  },
  {
    id: 'geburtstag', titel: 'Kerzen, keine Zeugen', bild: 'arbeiter_a', gewicht: 3, bedingung: { mindLeute: 2 },
    text: '{person} hat heute Geburtstag und erwähnt es zum vierten Mal ganz nebenbei.',
    wahl: [
      { text: 'Ein Fest geben', kosten: { anteil: 0.04, min: 60, max: 1500 }, gut: { text: 'Es wird gesungen, schief und laut. Für einen Abend sieht ihr aus wie Leute, die sich zufällig mögen.', wirkung: { stimmung: 12, loyalitaet: 0.2 } } },
      { text: 'Gratulieren und weiterarbeiten', gut: { text: '„Du hast dran gedacht“, sagt {person}. Hast du nicht. Aber gut.', wirkung: { stimmung: 2 } } },
      { text: 'So tun, als hättest du nichts gehört', gut: { text: '{person} pustet am Abend ein Streichholz aus. Allein, aber gut sichtbar.', wirkung: { stimmung: -6 } } },
    ],
  },
  {
    id: 'kunde_bricht_zusammen', titel: 'An deiner Ecke', bild: 'passant_d', gewicht: 4, einmal: true, bedingung: { mindArt: 'dealer', abTag: 4 },
    text: 'Ein Mann liegt auf dem Gehweg, genau dort, wo {person} verkauft. Er atmet flach. {person} flüstert: „Der war gestern auch schon da. Wenn wir anrufen, wissen sie, wo wir stehen.“',
    wahl: [
      { text: 'Krankenwagen rufen und bleiben', gut: { text: 'Du hältst seine Hand, bis die Sanitäter kommen. Die Polizei kommt gleich mit und schreibt deinen Namen auf. Der Mann überlebt.', wirkung: { fahndung: 10, hitze: 10, ansehen: 6 }, folge: { id: 'kunde_kommt_zurueck', nachTagen: 5 } } },
      { text: 'Anonym anrufen und verschwinden', gut: { text: 'Von der anderen Straßenseite siehst du das Blaulicht. Du siehst auch, dass sie lange brauchen.', wirkung: { fahndung: 3, hitze: 6 }, folge: { id: 'schwester_fragt', nachTagen: 4 } } },
      { text: 'Weitergehen', gut: { text: 'Du gehst. {person} kommt am nächsten Tag nicht zur Arbeit, am übernächsten schon. Ihr redet nicht darüber.', wirkung: { loyalitaet: -0.4, stimmung: -10 }, folge: { id: 'schwester_fragt', nachTagen: 3 } } },
    ],
  },
  {
    id: 'kunde_kommt_zurueck', titel: 'Der Mann vom Gehweg', bild: 'passant_d', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Er steht vor dir, rasiert, in einem zu großen Hemd. „Sie sind geblieben“, sagt er. Dann, leiser: „Haben Sie zufällig was da?“ Er meint es ernst. Er hasst sich dafür, das sieht man.',
    wahl: [
      { text: 'Ihm eine Klinik bezahlen', kosten: { anteil: 0.06, min: 120, max: 2500 }, chance: 0.6,
        gut: { text: 'Er bleibt acht Wochen dort. Danach schickt er ein Foto von einem Garten. Auf der Rückseite steht nur: „Tag 60“.', wirkung: { ansehen: 6 } },
        schlecht: { text: 'Er haut nach drei Tagen ab. Die Klinik schickt dir seinen Koffer. Du weißt nicht, wohin damit.', wirkung: { stimmung: -4 } } },
      { text: '„Nein. Nicht von mir.“', gut: { text: 'Er nickt erleichtert und geht um die Ecke. Du weißt, wer dort steht. Du hast ihn eingestellt.', wirkung: { ansehen: 1 } } },
      { text: 'Ihm etwas verkaufen', gut: { text: 'Er zahlt passend. Du steckst das Geld in eine andere Tasche als sonst. Es hilft nicht.', wirkung: { geld: 40, ansehen: -6, stimmung: -5 } } },
    ],
  },
  {
    id: 'schwester_fragt', titel: 'Eine Frau mit einem Foto', bild: 'passant_e', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Eine Frau klebt Zettel an Laternen: Wer war dabei, als mein Bruder starb? Sie hält dir das Foto hin. Es ist der Mann vom Gehweg. Er lacht darauf.',
    wahl: [
      { text: 'Sagen, dass du dort warst', gut: { text: 'Sie schlägt dich nicht. Sie fragt nur, ob er etwas gesagt hat. Du erfindest einen Satz. Sie weiß es und bedankt sich trotzdem.', wirkung: { fahndung: 8, ansehen: 2 } } },
      { text: 'Die Beerdigung bezahlen, ohne Namen', kosten: { anteil: 0.05, min: 100, max: 2000 }, gut: { text: 'Sie legt den Umschlag ungeöffnet auf die Polizeiwache. Jemand dort öffnet ihn dann doch.', wirkung: { fahndung: 3 } } },
      { text: 'Den Kopf schütteln', gut: { text: 'Am nächsten Morgen hängt ein Zettel an deiner Tür. Sie hängt überall welche auf. Bestimmt ist es das.', wirkung: { ansehen: -4, stimmung: -4 } } },
    ],
  },
  {
    id: 'vater_bittet', titel: 'Ein Vater im guten Anzug', bild: 'passant_h', gewicht: 3, einmal: true, bedingung: { mindArt: 'dealer', abVermoegen: 3000 },
    text: 'Ein Mann im Sonntagsanzug wartet auf dich. Seine Tochter ist fünfundzwanzig und kauft bei deinen Leuten. „Ich weiß, sie kriegt es auch woanders. Ich bitte Sie trotzdem.“ Er zieht den Hut dabei.',
    wahl: [
      { text: 'Deinen Leuten verbieten, ihr zu verkaufen', gut: { text: 'Deine Leute murren, die anderen Kunden fragen, wer als Nächstes gestrichen wird. Einen Monat später grüßt der Mann dich in der Kirche.', wirkung: { ansehen: 5, geld: { anteil: -0.03, min: 40, max: 800 } } } },
      { text: 'Versprechen und nichts tun', gut: { text: 'Er schüttelt dir beide Hände. Du merkst erst abends, dass du sie gewaschen hast. Zweimal.', wirkung: { stimmung: -4 } } },
      { text: '„Sie ist erwachsen.“', gut: { text: '„Ja“, sagt er. „Das war Ihre Mutter auch, als sie sich Sorgen gemacht hat.“ Er setzt den Hut wieder auf.', wirkung: { ansehen: -4, ruf: 1 } } },
    ],
  },
  {
    id: 'mutter_findet_geld', titel: 'Mama hat aufgeräumt', bild: 'passant_c', gewicht: 4, einmal: true, bedingung: { abVermoegen: 4000 },
    text: 'Deine Mutter hat geputzt, diesmal auch dein Zimmer. Auf dem Küchentisch liegen drei Bündel Scheine, ordentlich gestapelt, daneben ein Teller Suppe. „Ich habe unter dem Bett gewischt“, sagt sie. „Setz dich.“',
    wahl: [
      { text: 'Alles erzählen', gut: { text: 'Sie hört zu und fragt nur einmal nach: „Ist jemand gestorben?“ Du antwortest. Die Suppe wird kalt. Am Sonntag deckt sie trotzdem für dich.', wirkung: { stimmung: 3, ansehen: 2 } } },
      { text: 'Ihr das Geld schenken', kosten: { anteil: 0.1, min: 300, max: 5000 }, gut: { text: 'Sie schiebt es zurück. Zwei Wochen später hat die Kirche ein neues Dach. Der Pfarrer nennt keinen Namen und schaut dich dabei an.', wirkung: { ansehen: 6 } } },
      { text: 'Vom Lottogewinn erzählen', gut: { text: '„Welche Zahlen?“, fragt sie. Du sagst sechs Zahlen. Sie spielt sie jetzt jede Woche.', wirkung: { stimmung: -3 } } },
    ],
  },
  {
    id: 'schlaflos', titel: 'Seit jener Nacht', bild: 'laeufer_a', gewicht: 5, bedingung: { mindLeute: 1, mindTote: 1 },
    text: '{person} hat dunkle Ringe unter den Augen und zählt beim Reden die Fliesen. „Ich seh ihn, wenn ich die Augen zumache. Er hatte so ein kariertes Hemd. Warum weiß ich das noch?“',
    wahl: [
      { text: 'Dich dazusetzen und zuhören', chance: 0.7,
        gut: { text: 'Ihr sitzt bis zum Morgen da. Du erzählst, dass du auch nicht schläfst. Es wird davon nicht besser, aber leiser.', wirkung: { loyalitaet: 0.4, stimmung: 4 } },
        schlecht: { text: 'Mitten im Satz steht {person} auf. „Du redest darüber wie über eine Rechnung.“ Dann ist der Platz leer. Für immer.', wirkung: { verlierePerson: true, fahndung: 6 } } },
      { text: 'Eine Woche am Meer bezahlen', kosten: { anteil: 0.05, min: 100, max: 1500 }, gut: { text: '{person} kommt braun gebrannt zurück und schläft wieder. Meistens.', wirkung: { loyalitaet: 0.2, stimmung: 5 } } },
      { text: '„Reiß dich zusammen.“', gut: { text: '{person} reißt sich zusammen. Man hört es fast. Irgendwann reißt so etwas auch.', wirkung: { loyalitaet: -0.5, stimmung: -8 } } },
    ],
  },
  {
    id: 'bruder_sucht', titel: 'Ein Bruder sucht', bild: 'passant_b', gewicht: 6, einmal: true, bedingung: { mindTote: 1 },
    text: 'Ein junger Mann geht von Tür zu Tür. „Mein Bruder ist seit Tagen weg. Er lässt sonst nie den Herd an.“ Er hält dir ein Bild hin. Du erkennst das Hemd.',
    wahl: [
      { text: '„Tut mir leid. Nie gesehen.“', gut: { text: 'Er bedankt sich. Das ist das Schlimmste daran: dass er sich bedankt.', wirkung: { stimmung: -5 }, folge: { id: 'bruder_weiss', nachTagen: 5 } } },
      { text: 'Sagen, dass er nicht mehr suchen muss', gut: { text: 'Er versteht es, bevor du fertig bist. Er fragt nicht, wer. Er fragt, wo. Du sagst, das könntest du nicht sagen. Er setzt sich mitten auf den Gehweg.', wirkung: { fahndung: 14, ansehen: -4 }, folge: { id: 'bruder_weiss', nachTagen: 4 } } },
      { text: 'Der Familie anonym Geld schicken', kosten: { anteil: 0.1, min: 200, max: 5000 }, gut: { text: 'Am nächsten Tag klebt er neue Zettel. Größere, in Farbe. Er hat das Geld dafür genommen, weiterzusuchen.', wirkung: { fahndung: 4 }, folge: { id: 'bruder_weiss', nachTagen: 6 } } },
    ],
  },
  {
    id: 'bruder_weiss', titel: 'Der Bruder kommt wieder', bild: 'passant_b', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Diesmal klopft er nicht. Er steht einfach da, unbewaffnet, und zittert. „Alle in der Straße wissen es. Ich will nur, dass es mir einer ins Gesicht sagt.“',
    wahl: [
      { text: 'Es ihm ins Gesicht sagen', chance: 0.6,
        gut: { text: 'Er hört zu. Er geht. Bei der Polizei sagt er nichts. Am Abend zündet jemand gegenüber eine Kerze an, und die brennt jetzt jede Nacht.', wirkung: { ansehen: -3, stimmung: -4, ruf: 2 } },
        schlecht: { text: 'Er hört zu, nickt und geht auf direktem Weg zur Wache. Du hättest an seiner Stelle dasselbe getan.', wirkung: { fahndung: 22 } } },
      { text: 'Ihn wegbringen lassen, nur weg', gut: { text: 'Deine Leute setzen ihn in den Nachtbus. Einer kommt zurück und sagt: „Er hat im Bus geweint. Muss ich das noch mal machen?“', wirkung: { loyalitaet: -0.3, ansehen: -5 } } },
      { text: 'Schweigen', gut: { text: 'Ihr steht eine Weile so da. „Danke“, sagt er dann. „Das war auch eine Antwort.“', wirkung: { fahndung: 10, stimmung: -6 } } },
    ],
  },
  {
    id: 'die_zeugin', titel: 'Kiosk gegenüber', bild: 'passant_e', gewicht: 5, einmal: true, bedingung: { mindTote: 1 },
    text: 'Die Frau vom Kiosk hat in jener Nacht noch Zeitungen gebündelt. Sie hat alles gesehen. Sie hat es niemandem gesagt. Aber sie gibt dir das Wechselgeld mit zitternder Hand.',
    wahl: [
      { text: 'Ihr Geld anbieten', kosten: { anteil: 0.08, min: 150, max: 4000 }, chance: 0.6,
        gut: { text: 'Sie nimmt es und macht den Kiosk zu. „Umgezogen“, steht am Rollladen. Du weißt nicht, ob du sie gerettet oder vertrieben hast.', wirkung: { fahndung: -4, ansehen: -2 } },
        schlecht: { text: 'Sie legt das Geld auf den Tresen zurück. „Dafür wollte ich nie bezahlt werden.“ Jetzt redet sie doch.', wirkung: { fahndung: 15 }, folge: { id: 'zeugin_vor_gericht', nachTagen: 4 } } },
      { text: 'Ihr drohen', gut: { text: 'Sie nickt sehr schnell. Du kaufst noch eine Zeitung, weil du nicht weißt, wie man so ein Gespräch beendet. Abends hasst du die Zeitung.', wirkung: { ansehen: -6, stimmung: -5 }, folge: { id: 'zeugin_vor_gericht', nachTagen: 6 } } },
      { text: 'Sie in Ruhe lassen', chance: 0.5,
        gut: { text: 'Ihr sprecht nie darüber. Sie hebt dir jeden Morgen die Zeitung auf. Mit der Titelseite nach unten.', wirkung: { ansehen: 1 } },
        schlecht: { text: 'Nach einer Woche hält sie es nicht mehr aus.', wirkung: { fahndung: 8 }, folge: { id: 'zeugin_vor_gericht', nachTagen: 3 } } },
    ],
  },
  {
    id: 'zeugin_vor_gericht', titel: 'Saal 3, neun Uhr', bild: 'passant_e', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Die Frau vom Kiosk soll aussagen. Deine Leute schlagen vor, „mit ihr zu reden“. Sie sagen es mit einer Betonung, die dir nicht gefällt.',
    wahl: [
      { text: 'Sie aussagen lassen', chance: 0.4,
        gut: { text: 'Sie sagt, es sei dunkel gewesen. Sie sieht dich dabei nicht an. Du wirst nie erfahren, warum.', wirkung: { fahndung: -5 } },
        schlecht: { text: 'Sie spricht leise und genau. Sie vergisst nichts, nicht einmal das karierte Hemd.', wirkung: { fahndung: 25, ansehen: -5 } } },
      { text: 'Den besten Anwalt der Stadt bezahlen', kosten: { anteil: 0.15, min: 400, max: 15000 }, gut: { text: 'Er zerpflückt sie in zwanzig Minuten. Sehr höflich. Sie weint, der Saal schweigt, und du bist frei. So heißt das jedenfalls.', wirkung: { fahndung: -8, ansehen: -6 } } },
      { text: 'Für ein paar Tage untertauchen', gut: { text: 'Du sitzt in einem Zimmer mit Fischtapete und wartest. Draußen läuft dein Geschäft ohne dich. Schlechter, aber es läuft.', wirkung: { geld: { anteil: -0.08, min: 150, max: 8000 }, fahndung: 6 } } },
    ],
  },
  {
    id: 'geruechte', titel: 'Sie reden im Waschsalon', bild: 'passant_g', gewicht: 4, bedingung: { mindTote: 2 },
    text: 'Im Waschsalon wird es still, als du hereinkommst. Eine Frau zieht ihre nasse Wäsche aus der Maschine und geht. Es sind noch zwanzig Minuten auf der Uhr.',
    wahl: [
      { text: 'Bleiben und deine Wäsche waschen', gut: { text: 'Zwanzig Minuten Stille, nur Trommeln. Danach wissen alle, dass du auch nur Socken hast. Manchen hilft das. Dir nicht.', wirkung: { ansehen: 1, stimmung: -2 } } },
      { text: 'Allen die Maschine bezahlen', kosten: 40, gut: { text: 'Niemand sagt danke, niemand sagt nein. Die Münzen werden von der Maschine genommen, nicht aus deiner Hand.', wirkung: { ansehen: 2 } } },
      { text: 'Fragen, was es zu tuscheln gibt', gut: { text: '„Nichts“, sagen fünf Leute gleichzeitig. So klingt Angst, wenn sie gut geübt ist.', wirkung: { ruf: 4, ansehen: -4 } } },
    ],
  },
  {
    id: 'kaution', titel: 'Ein Anruf aus der Zelle', bild: 'polizist', gewicht: 4, bedingung: { mindLeute: 2, abFahndung: 15 },
    text: '{person} sitzt auf der Wache. „Sie sagen, ich kann gehen, wenn jemand zahlt. Oder wenn ich was erzähle.“ Pause. „Ich erzähle nichts. Glaube ich.“',
    wahl: [
      { text: 'Kaution zahlen', kosten: { anteil: 0.1, min: 150, max: 5000 }, gut: { text: '{person} kommt mit einer Plastiktüte und ohne Schnürsenkel heraus. „Ich hab gewusst, dass du kommst.“ Gewusst wohl nicht. Aber gehofft.', wirkung: { loyalitaet: 0.4 } } },
      { text: 'Auf das Schweigen vertrauen', chance: 0.55,
        gut: { text: 'Nach drei Tagen lassen sie {person} laufen. Kein Wort ist gefallen. Auch zu dir nicht, eine ganze Weile.', wirkung: { loyalitaet: -0.2, ruf: 3 } },
        schlecht: { text: 'Drei Tage sind lang. Am vierten steht die Polizei in deinem Hinterhof und weiß, wo sie graben muss.', wirkung: { verlierePerson: true, razzia: true, fahndung: 8 } } },
    ],
  },
  {
    id: 'entfuehrt', titel: 'Ein Schuh in einer Schachtel', bild: 'krone', gewicht: 2, bedingung: { mindLeute: 5, abVermoegen: 15000 },
    text: 'Ein Bote bringt eine Schachtel. Drinnen liegt ein Schuh von {person}, daneben eine Zahl auf teurem Papier. Alle im Raum schauen auf dich, nicht auf den Schuh.',
    wahl: [
      { text: 'Lösegeld zahlen', kosten: { anteil: 0.15, min: 800, max: 25000 }, gut: { text: '{person} humpelt nach Hause, auf einem Schuh. Niemand sagt etwas. Aber an diesem Abend geht keiner früh.', wirkung: { loyalitaet: 0.7, stimmung: 8 } } },
      { text: 'Befreien', chance: 0.45,
        gut: { text: 'Ein Keller, zwei Wachen, eine kaputte Lampe. Ihr holt {person} raus und den zweiten Schuh auch.', wirkung: { loyalitaet: 0.6, ruf: 15 } },
        schlecht: { text: 'Der Keller ist leer, als ihr kommt. Auf dem Boden liegt der zweite Schuh.', wirkung: { verlierePerson: true, stimmung: -12 } } },
      { text: 'Nicht reagieren', gut: { text: '„Wir verhandeln nicht“, sagst du. Es klingt stark. Am Abend packen zwei Leute leise ihre Sachen um, näher an die Tür.', wirkung: { verlierePerson: true, loyalitaet: -0.7, ruf: 3 } } },
    ],
  },

  // ---------- Sauberes Geld, Häuser, Ansehen ----------
  {
    id: 'steuerpruefer', titel: 'Herr Quast prüft', bild: 'passant_f', gewicht: 4, bedingung: { gebaut: 'laden', abVermoegen: 4000 },
    text: 'Herr Quast vom Finanzamt hat einen eigenen Bleistift mitgebracht. „Laut Ihren Büchern haben Sie am Dienstag vierhundert Stück Seife verkauft. An wen?“',
    wahl: [
      { text: '„Es war ein schmutziger Dienstag.“', chance: 0.45,
        gut: { text: 'Er schreibt es auf. Wörtlich. Dann kauft er selbst ein Stück und verlangt eine Quittung.', wirkung: { bonitaet: 3 } },
        schlecht: { text: 'Er spitzt den Bleistift. Es dauert vier Stunden, und am Ende steht eine Zahl mit Komma.', wirkung: { bank: { anteil: -0.12, min: 200, max: 20000 }, fahndung: 6 } } },
      { text: 'Freiwillig nachzahlen', kosten: { anteil: 0.08, min: 150, max: 12000 }, zahlart: 'bank', gut: { text: 'Er bedankt sich und ist gerührt. Das hat noch nie jemand getan. Genau das kommt ihm auf dem Heimweg komisch vor.', wirkung: { fahndung: 2, bonitaet: 5 } } },
      { text: 'Einen Umschlag danebenlegen', kosten: { anteil: 0.06, min: 100, max: 8000 }, chance: 0.35,
        gut: { text: 'Er misst den Umschlag mit dem Lineal, steckt ihn ein und findet plötzlich alles schlüssig.', wirkung: { fahndung: -4 } },
        schlecht: { text: 'Er trägt den Umschlag ein. Unter „Sonstige Einnahmen, erklärungsbedürftig“.', wirkung: { fahndung: 14 } } },
    ],
  },
  {
    id: 'schulleiterin', titel: 'Frau Direktorin nimmt kein Bargeld', bild: 'passant_g', gewicht: 4, einmal: true, bedingung: { abVermoegen: 6000 },
    text: 'Das Dach der alten Schule ist undicht, im Musikraum stehen Eimer. Du bietest der Direktorin an, es zu bezahlen. Sie sieht dich über ihre Brille an. „Zwei aus meiner letzten Klasse arbeiten für Sie. Einmal Klavier, einmal Geige.“',
    wahl: [
      { text: 'Offiziell spenden, mit deinem Namen', kosten: { anteil: 0.1, min: 500, max: 15000 }, zahlart: 'bank', chance: 0.6,
        gut: { text: 'Sie nimmt an und lässt dich unterschreiben. „Ich nehme es fürs Dach. Nicht für Sie.“ Die Eimer sind weg.', wirkung: { ansehen: 10 }, folge: { id: 'geige', nachTagen: 5 } },
        schlecht: { text: 'Der Elternrat lehnt ab, einstimmig. Dein Geld kommt zurück, mit einem sehr höflichen Brief.', wirkung: { bank: { anteil: 0.11, min: 500, max: 15000 }, ansehen: -2 } } },
      { text: 'Fragen, wer Geige gespielt hat', gut: { text: 'Sie sagt einen Namen. Du kennst ihn. An einer deiner Ecken wird immer gepfiffen, und du hast dich schon gefragt, warum das so sauber klingt.', wirkung: { ansehen: 2 }, folge: { id: 'geige', nachTagen: 4 } } },
      { text: 'Gehen', gut: { text: 'Im Flur tropft es im Takt.', wirkung: {} } },
    ],
  },
  {
    id: 'geige', titel: 'Eine geliehene Geige', bild: 'dealer_b', gewicht: 0, nurFolge: true, bedingung: { mindArt: 'dealer' },
    text: 'Du hörst {person} im Hinterhof spielen. Auf einer alten Geige, mit kalten Fingern, viel zu gut für diesen Hof. „Die Musikschule nimmt auch Ältere“, sagt {person}. „Ist nur so ein Satz.“',
    wahl: [
      { text: 'Die Musikschule bezahlen', kosten: { anteil: 0.06, min: 150, max: 3000 }, gut: { text: '{person} geht. Im Winter liegt eine Konzertkarte in deiner Post. Reihe eins. Du setzt dich lieber in die letzte.', wirkung: { verlierePerson: true, ansehen: 7, loyalitaet: 0.3 } } },
      { text: '„Spiel nach der Arbeit.“', gut: { text: '{person} nickt. Man hört die Geige noch zwei Wochen. Dann nicht mehr.', wirkung: { stimmung: -5 } } },
    ],
  },
  {
    id: 'nachbarn_helfen', titel: 'Drei Mal klopfen', bild: 'passant_e', gewicht: 4, bedingung: { abAnsehen: 35, abFahndung: 15 },
    text: 'Es klopft dreimal. Die Nachbarin von unten steht da, im Morgenmantel. „Zwei Herren haben nach Ihnen gefragt. Mit glänzenden Schuhen. Ich hab gesagt, Sie seien Klavierlehrer. Können Sie Klavier?“',
    wahl: [
      { text: 'Alles schnell woandershin bringen', gut: { text: 'Als sie klingeln, ist die Wohnung leer und sehr sauber. „Und das Klavier?“, fragt einer. „Beim Stimmen“, ruft es von unten.', wirkung: { fahndung: -6 } } },
      { text: 'Der Nachbarin die Miete zahlen', kosten: { anteil: 0.03, min: 80, max: 1000 }, gut: { text: 'Sie will es nicht. Dann nimmt sie es. „Aber nur, weil mein Boiler kaputt ist.“', wirkung: { ansehen: 4, fahndung: -4 } } },
      { text: 'Wirklich Klavier lernen', kosten: { anteil: 0.02, min: 60, max: 600 }, chance: 0.5,
        gut: { text: 'Du kannst jetzt ein halbes Lied. Es reicht. Beamte erkennen den Unterschied nicht, Nachbarn leider schon.', wirkung: { fahndung: -5, stimmung: 3 } },
        schlecht: { text: 'Nach dem dritten Abend bittet dich das ganze Haus, lieber wieder kriminell zu sein.', wirkung: { ansehen: -1 } } },
    ],
  },
  {
    id: 'hotelgast', titel: 'Zimmer 23, Meerseite', bild: 'krone', gewicht: 4, einmal: true, bedingung: { gebaut: 'hotel', vorAuftrag: 'ganze_stadt' },
    text: 'Der Portier ruft dich an. In Zimmer 23 wohnt seit drei Tagen jemand von der Krone. Zahlt bar, gibt gutes Trinkgeld und zeichnet beim Frühstück Grundrisse auf Servietten.',
    wahl: [
      { text: 'Dich zu ihm an den Tisch setzen', chance: 0.6,
        gut: { text: 'Ihr redet über das Wetter und den Kaffee. Dann schiebt er dir die Serviette hin. „Ich bin müde“, sagt er. „Und Ihre Betten sind besser.“', wirkung: { figur: 'kaempfer', ruf: 6 } },
        schlecht: { text: 'Er isst in Ruhe auf, tupft sich den Mund ab und reist ab. Die Servietten nimmt er mit.', wirkung: { ueberfall: true } } },
      { text: 'Ihm falsche Grundrisse unterschieben', chance: 0.55,
        gut: { text: 'Eine Woche später brechen drei Leute der Krone mit viel Aufwand in deine Wäscherei ein.', wirkung: { ruf: 10, stimmung: 6 } },
        schlecht: { text: 'Er lacht so laut, dass der Pianist aufhört. „Die Treppe geht ins Meer?“', wirkung: { ruf: -5 } } },
      { text: 'Die Rechnung verdoppeln', gut: { text: 'Er zahlt, ohne hinzusehen. In die Spalte „Bemerkungen“ schreibt er: „Seife zu klein.“', wirkung: { bank: { anteil: 0.02, min: 150, max: 1500 } } } },
    ],
  },
  {
    id: 'journalistin', titel: 'Frau Marín schreibt mit', bild: 'passant_a', gewicht: 4, einmal: true, bedingung: { gebaut: 'egal', abVermoegen: 8000 },
    text: 'Frau Marín vom Stadtblatt hat genau eine Frage: „Vor einem Jahr hatten Sie kein Fahrrad. Jetzt haben Sie Häuser. Wie macht man das?“ Der Stift schwebt.',
    wahl: [
      { text: 'Ein charmantes Interview geben', chance: 0.5,
        gut: { text: 'Die Überschrift lautet „Vom Hafen nach oben“. Deine Mutter kauft neun Exemplare.', wirkung: { ansehen: 7, bonitaet: 4 }, folge: { id: 'artikel_zwei', nachTagen: 6 } },
        schlecht: { text: 'Die Überschrift lautet „Fleiß, sagt er“. Die Anführungszeichen sind sehr groß.', wirkung: { fahndung: 8, ansehen: -3 }, folge: { id: 'artikel_zwei', nachTagen: 4 } } },
      { text: 'Beim Verleger eine Anzeige kaufen', kosten: { anteil: 0.08, min: 400, max: 10000 }, zahlart: 'bank', gut: { text: 'Ganzseitig, für deinen Laden. Frau Marín berichtet ab sofort über Gartenbau. Sie schickt dir den ersten Artikel. Er handelt von Wurzeln.', wirkung: { ansehen: 2 }, folge: { id: 'artikel_zwei', nachTagen: 7 } } },
      { text: 'Kein Kommentar', gut: { text: '„Danke“, sagt sie und schreibt ziemlich lange. Dafür, dass du nichts gesagt hast.', wirkung: { fahndung: 4 } } },
    ],
  },
  {
    id: 'artikel_zwei', titel: 'Teil zwei', bild: 'passant_a', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Frau Marín legt dir einen Entwurf auf den Tisch. Es stimmt alles, sogar die Hausnummern. „Ich zeige das jedem vorher. Aus Höflichkeit.“ Sie trägt denselben Mantel wie beim ersten Mal. Reich wird man so nicht.',
    wahl: [
      { text: 'Lesen und zurückgeben', gut: { text: 'Er erscheint am Sonntag. Die Leute lesen ihn beim Bäcker und verstummen, wenn du reinkommst. Bei Frau Marín bleibt das Licht an. Sie hat keine Angst mehr, sagt sie. Du schon.', wirkung: { fahndung: 18, ansehen: -8 } } },
      { text: 'Ihr einen Tausch anbieten: eine größere Geschichte', chance: 0.5,
        gut: { text: 'Du erzählst ihr, was du über das Rathaus weißt. Sie streicht deinen Namen und schreibt drei andere hin. Einer davon grüßt dich nie wieder.', wirkung: { ansehen: 3, fahndung: -5 } },
        schlecht: { text: 'Sie nimmt beide Geschichten.', wirkung: { fahndung: 22, ansehen: -6 } } },
      { text: 'Die ganze Auflage aufkaufen', kosten: { anteil: 0.12, min: 800, max: 30000 }, gut: { text: 'Neuntausend Zeitungen, ein Keller voll. Am Montag druckt sie nach. Beim zweiten Mal steht im Artikel auch, wer die erste Auflage gekauft hat. Aber da haben die meisten schon zum Sport geblättert.', wirkung: { fahndung: 6, ansehen: -3 } } },
    ],
  },
  {
    id: 'brand', titel: 'Rauch über der Straße', bild: 'vipern', gewicht: 4, bedingung: { gebaut: 'egal', abVermoegen: 8000, vorAuftrag: 'ganze_stadt' },
    text: 'Eins deiner Häuser brennt. An der Wand daneben ist frische Farbe: eine Schlange. Die Leute aus der Straße stehen schon mit Eimern in einer Reihe. Keiner hat sie gebeten.',
    wahl: [
      { text: 'Dich in die Reihe stellen', gut: { text: 'Bis zum Morgen gehen Eimer durch deine Hände. Das Dach ist hin, die Straße steht noch. Jemand reicht dir ein Butterbrot, als wärst du von hier. Bist du ja.', wirkung: { schaden: true, ansehen: 8 } } },
      { text: 'Sofort zurückschlagen', chance: 0.5,
        gut: { text: 'Ihr trefft sie beim Feiern. Danach feiert dort niemand mehr.', wirkung: { schaden: true, ruf: 12, einfluss: 5, fahndung: 6 } },
        schlecht: { text: 'Sie haben damit gerechnet. Das Feuer war nur die Einladung.', wirkung: { schaden: true, ueberfall: true, stimmung: -6 } } },
      { text: 'Die Berufsfeuerwehr anfeuern, in bar', kosten: { anteil: 0.06, min: 300, max: 6000 }, chance: 0.75,
        gut: { text: 'Für das doppelte Geld kommen sie in der halben Zeit. Nur die Gardinen sind hin.', wirkung: { ansehen: 1 } },
        schlecht: { text: 'Sie kommen schnell. Leider zur falschen Adresse.', wirkung: { schaden: true } } },
    ],
  },
  {
    id: 'mieter', titel: 'Dritter Stock links', bild: 'passant_f', gewicht: 5, bedingung: { gebaut: 'wohnhaus' },
    text: 'Ein Mieter kann nicht zahlen, den zweiten Monat. Er war auf der Werft, fünf Reihen hinter dir. Auf seinem Küchentisch liegt eine zerlegte Uhr. „Ich repariere jetzt Uhren“, sagt er. „Es bringt nur keiner welche.“',
    wahl: [
      { text: 'Die Miete erlassen', gut: { text: 'Er sagt nichts und bringt dich bis zur Tür. Am nächsten Tag geht die Uhr im Treppenhaus wieder. Zum ersten Mal, seit das Haus steht.', wirkung: { ansehen: 5 }, folge: { id: 'mieter_dank', nachTagen: 5 } } },
      { text: 'Miete gegen Augen: Er sitzt am Fenster', gut: { text: 'Er versteht sofort. Er schreibt dir auf, wer kommt und geht, in Uhrmacherschrift. Seine Frau grüßt dich seitdem nicht mehr.', wirkung: { ansehen: -2, fahndung: -3 } } },
      { text: 'Rauswerfen', gut: { text: 'Zwei Koffer, ein Karton voller Zahnräder. Dein Vermieter von früher hat es genauso gemacht. Der hat aber wenigstens weggeschaut.', wirkung: { bank: 120, ansehen: -7, stimmung: -4 } } },
    ],
  },
  {
    id: 'mieter_dank', titel: 'Eine Uhr, die geht', bild: 'passant_f', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Der Uhrmacher aus dem dritten Stock bringt dir eine Taschenuhr. Selbst gebaut, aus vier kaputten. Und die Miete, alle drei Monate. „Der Oberst sammelt“, sagt er. „Er zahlt gut.“',
    wahl: [
      { text: 'Die Uhr behalten', gut: { text: 'Sie geht zwei Minuten vor. Du stellst sie nie nach.', wirkung: { bank: 360, stimmung: 5 } } },
      { text: 'Bitten, beim Oberst ein gutes Wort einzulegen', chance: 0.6,
        gut: { text: 'Zwischen zwei Uhren fällt dein Name, freundlich. Beim Militär ist das eine Währung.', wirkung: { gunst: 'militaer' } },
        schlecht: { text: 'Der Oberst mag keine Leute, die über Uhrmacher grüßen lassen. Der Uhrmacher verliert den Kunden.', wirkung: { ansehen: -3 } } },
    ],
  },
  {
    id: 'spielplatz_dealer', titel: 'Fünfzig Meter', bild: 'dealer_c', gewicht: 4, bedingung: { gebaut: 'spielplatz', mindArt: 'dealer' },
    text: '{person} steht gegenüber von deinem eigenen Spielplatz. „Da sitzen abends viele auf den Bänken, das läuft wie von selbst.“ Auf der Tafel am Eingang steht dein Name.',
    wahl: [
      { text: '{person} sofort versetzen', gut: { text: '{person} zuckt mit den Schultern und geht. Du bleibst noch kurz stehen und liest deinen Namen, bis er komisch aussieht.', wirkung: { ansehen: 3, geld: { anteil: -0.02, min: 30, max: 500 } } } },
      { text: 'Nur nach Einbruch der Dunkelheit', chance: 0.35,
        gut: { text: 'Es fällt keinem auf. Das macht es nicht besser, nur leiser.', wirkung: { geld: { anteil: 0.06, min: 100, max: 2500 }, stimmung: -3 } },
        schlecht: { text: 'Am Morgen haben Eltern die Tafel abgeschraubt und vor deine Tür gelegt. Mit der Schrift nach oben.', wirkung: { ansehen: -15, hitze: 12 } } },
    ],
  },
  {
    id: 'bauaufsicht', titel: 'Eine Treppe zu viel', bild: 'passant_f', gewicht: 3, bedingung: { gebaut: 'egal' },
    text: 'Die Bauaufsicht bemängelt dein Gebäude. Es hat eine Treppe zu viel oder eine Genehmigung zu wenig, je nachdem, von welcher Seite man schaut. „Von Ihrer Seite wäre es günstiger“, sagt der Herr mit dem Zollstock.',
    wahl: [
      { text: 'Die Strafe zahlen, ganz offiziell', kosten: { anteil: 0.06, min: 200, max: 8000 }, zahlart: 'bank', gut: { text: 'Mit Stempel, Quittung und Durchschlag. Du hängst sie gerahmt ins Büro.', wirkung: { bonitaet: 3 } } },
      { text: 'Von seiner günstigeren Seite schauen', kosten: { anteil: 0.03, min: 100, max: 3000 }, chance: 0.75,
        gut: { text: 'Von dort aus gibt es gar keine Treppe.', wirkung: {} },
        schlecht: { text: 'Sein Nachfolger schaut wieder von der anderen Seite. Er fängt nächste Woche an.', wirkung: { bank: { anteil: -0.05, min: 150, max: 6000 } } } },
      { text: 'Widerspruch einlegen', chance: 0.4,
        gut: { text: 'Die Akte geht im Rathaus verloren. Das passiert dort allen Akten, diesmal hat es dir geholfen.', wirkung: {} },
        schlecht: { text: 'Eine Kommission kommt. Sie findet noch zwei Treppen.', wirkung: { bank: { anteil: -0.1, min: 300, max: 12000 } } } },
    ],
  },
  {
    id: 'nachbarschaftsfest', titel: 'Lampions und lange Tische', bild: 'passant_c', gewicht: 3, bedingung: { abVermoegen: 2000 },
    text: 'Die Straße will ein Fest feiern, aber die Kasse gibt nur Limonade her. Man fragt dich, sehr vorsichtig, ob du etwas beitragen möchtest. Niemand fragt, woher es käme.',
    wahl: [
      { text: 'Alles bezahlen, ohne Rede', kosten: { anteil: 0.06, min: 150, max: 4000 }, gut: { text: 'Musik bis vier. Ein alter Mann tanzt mit einem Stuhl. Am nächsten Morgen fegen sie sogar vor deiner Tür.', wirkung: { ansehen: 9, einfluss: 5 } } },
      { text: 'Bezahlen und eine Rede halten', kosten: { anteil: 0.06, min: 150, max: 4000 }, gut: { text: 'Alle klatschen genau so lange, wie man klatschen muss.', wirkung: { ansehen: 4, ruf: 6 } } },
      { text: 'Limonade reicht doch', gut: { text: 'Es wird ein schönes Fest. Man hört es bis zu dir. Eingeladen warst du auch, sagt man. Theoretisch.', wirkung: { ansehen: -1 } } },
    ],
  },
  {
    id: 'pfarrer', titel: 'Der Klingelbeutel', bild: 'passant_h', gewicht: 3, einmal: true, bedingung: { viertel: 'altstadt', abVermoegen: 2500 },
    text: 'Der Pfarrer zählt die Kollekte. „Hundert-Dollar-Scheine“, sagt er. „Früher waren es Knöpfe. Ich habe diese Woche vier Leute beerdigt, keiner über dreißig. Und das Dach ist dicht. Verstehen Sie mein Problem?“',
    wahl: [
      { text: 'Weiter spenden', kosten: { anteil: 0.05, min: 100, max: 5000 }, gut: { text: 'Er nimmt es. „Gott fragt nicht nach der Herkunft“, sagt er. „Aber ich merke, dass ich angefangen habe, für ihn zu antworten.“', wirkung: { ansehen: 5 } } },
      { text: 'Fragen, wie die vier hießen', gut: { text: 'Er sagt dir die Namen. Langsam. Einen kennst du. Du bleibst länger sitzen, als du vorhattest.', wirkung: { ansehen: 2, stimmung: -3 } } },
      { text: '„Das ist nicht mein Problem.“', gut: { text: '„Nein“, sagt er. „Noch ist es ihres.“ Er zeigt nach draußen, auf die Bänke mit den schwarzen Tüchern.', wirkung: { ansehen: -3 } } },
    ],
  },

  // ---------- Bank, Firmen, Schulden ----------
  {
    id: 'berater_schlechter_tag', titel: 'Herr Lindner hat einen schlechten Tag', bild: 'passant_h', gewicht: 4, bedingung: { schulden: true },
    text: 'Dein Bankberater starrt auf deinen Vertrag, ohne ihn zu lesen. „Meine Frau hat heute Morgen die Kaffeemaschine mitgenommen“, sagt er. „Und den Rest. Ich müsste Ihnen jetzt eigentlich die Zinsen erhöhen.“',
    wahl: [
      { text: 'Mit ihm Kaffee trinken gehen', chance: 0.75,
        gut: { text: 'Er redet zwei Stunden, du nickst zwei Stunden. Zurück im Büro stempelt er etwas ab, das gut für dich ist.', wirkung: { bonitaet: 8 } },
        schlecht: { text: 'Er redet zwei Stunden, geht zurück und kündigt. Seine Vertretung ist glücklich verheiratet und sehr streng.', wirkung: { bonitaet: -4 } } },
      { text: 'Ihm eine Kaffeemaschine schicken', kosten: 90, gut: { text: 'Auf der Karte steht „Kopf hoch“. Er meldet das Geschenk ordnungsgemäß an und weint ein bisschen.', wirkung: { bonitaet: 5 } } },
      { text: '„Können wir zu den Zinsen kommen?“', gut: { text: 'Können wir. Sie steigen.', wirkung: { bonitaet: -6, bank: { anteil: -0.03, min: 40, max: 2000 } } } },
    ],
  },
  {
    id: 'bank_uebernahme', titel: 'Der Vertrag ist umgezogen', bild: 'krone', gewicht: 2, einmal: true, bedingung: { schulden: true, abVermoegen: 10000 },
    text: 'Die Bank hat deinen Kredit verkauft. An jemanden, der eine Krone im Briefkopf hat. „Eine reine Formalität“, schreibt er. „Wir hätten es allerdings gern bis Freitag.“',
    wahl: [
      { text: 'Alles auf einmal ablösen', kosten: { anteil: 0.25, min: 500, max: 30000 }, zahlart: 'bank', gut: { text: 'Bis Donnerstag. Die Quittung kommt mit Wachssiegel. Du kratzt es ab und wirfst es ins Hafenbecken.', wirkung: { bonitaet: 10, ruf: 5 } } },
      { text: 'Das Kleingedruckte lesen', chance: 0.45,
        gut: { text: 'Seite elf, Fußnote vier: Verkauf nur mit deiner Zustimmung. Der Brief aus dem Hause Prinz an die Bank soll sehr laut gewesen sein.', wirkung: { bonitaet: 4, stimmung: 4 } },
        schlecht: { text: 'Seite elf, Fußnote vier: Du hast längst zugestimmt. Mit dem Kugelschreiber, auf den du gebissen hast.', wirkung: { bank: { anteil: -0.15, min: 300, max: 15000 } } } },
      { text: 'Freitag verstreichen lassen', gut: { text: 'Am Samstag parken zwei Wagen vor deinem Haus. Sie steigen nicht aus. Sie parken nur, den ganzen Tag.', wirkung: { stimmung: -8, ueberfall: true } } },
    ],
  },
  {
    id: 'kredithai', titel: 'Besuch mit Taschenrechner', bild: 'raeuber', gewicht: 3, bedingung: { bisVermoegen: 40000, abTag: 3 },
    text: 'Vor eurem Haus wartet jemand mit Goldzahn und Taschenrechner. „Du brauchst Geld. Alle brauchen Geld. Ich geb dir welches, sofort, bar. In drei Tagen will ich ein bisschen mehr zurück.“ Sie tippt „ein bisschen“ ein. Es passt kaum auf die Anzeige.',
    wahl: [
      { text: 'Nehmen', gut: { text: 'Das Bündel ist warm, als hätte sie es lange in der Hand gehalten. Sie merkt sich deine Tür. Sie sagt das auch so.', wirkung: { geld: 800 }, folge: { id: 'kredithai_zurueck', nachTagen: 3 } } },
      { text: 'Ablehnen', gut: { text: '„Klug“, sagt sie und tippt weiter. „Ich komm wieder, wenn du dümmer bist.“', wirkung: {} } },
      { text: 'Fragen, wer ihr Geld geliehen hat', chance: 0.5,
        gut: { text: 'Ihr Gesicht fällt zusammen. „Mein Schwager“, sagt sie. Du bekommst eine Zigarette und ihre halbe Lebensgeschichte.', wirkung: { ruf: 2 } },
        schlecht: { text: 'Sie hört auf zu tippen. „Das“, sagt sie, „war unhöflich.“', wirkung: { ueberfall: true } } },
    ],
  },
  {
    id: 'kredithai_zurueck', titel: 'Tag drei', bild: 'raeuber', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Goldzahn und Taschenrechner, diesmal mit zwei Freunden. „Achthundert plus ein bisschen macht zwölfhundert.“ Einer der Freunde hebt dein Radio hoch, als wollte er schätzen, was es wiegt.',
    wahl: [
      { text: 'Zwölfhundert zahlen', kosten: 1200, gut: { text: 'Sie zählt zweimal und gibt dir zehn zurück. „Für die Treue.“ Das Radio stellen sie wieder hin. Ungefähr da, wo es stand.', wirkung: { geld: 10 } } },
      { text: 'Um eine Woche bitten', chance: 0.5,
        gut: { text: '„Eine Woche.“ Sie nehmen das Radio mit, als Anzahlung. Und den Tisch, auf dem es stand. Danach hörst du nie wieder von ihnen. Du bist nicht ihr größtes Problem.', wirkung: { geld: { anteil: -0.25, min: 200 } } },
        schlecht: { text: '„Eine Woche“, wiederholt sie für ihre Freunde. Alle lachen. Dann krempeln sie die Ärmel hoch.', wirkung: { ueberfall: true, geld: { anteil: -0.4, min: 400 } } } },
    ],
  },
  {
    id: 'feindliche_uebernahme', titel: 'Tagesordnungspunkt vier', bild: 'krone', gewicht: 4, bedingung: { beteiligt: true },
    text: 'Hauptversammlung. Punkt eins bis drei: Kaffee. Punkt vier: Jemand kauft heimlich Anteile deiner Firma und will die alten Teilhaber hinausdrängen. Also dich. Er sitzt zwei Stühle weiter und rührt in seiner Tasse.',
    wahl: [
      { text: 'Gegenhalten und zukaufen', kosten: { anteil: 0.2, min: 1500, max: 60000 }, zahlart: 'bank', chance: 0.65,
        gut: { text: 'Bis zum Mittag gehört dir so viel, dass er seinen Stuhl räumen muss. Der Kaffee schmeckt sofort besser.', wirkung: { bank: { anteil: 0.35, min: 2100, max: 90000 }, ruf: 8 } },
        schlecht: { text: 'Er bietet einfach mehr. Du hast jetzt sehr teures Papier und keinen Parkplatz mehr.', wirkung: { bank: { anteil: 0.12, min: 800, max: 35000 } } } },
      { text: 'Den Vorstand zum Essen einladen', kosten: { anteil: 0.03, min: 200, max: 4000 }, chance: 0.55,
        gut: { text: 'Beim Nachtisch entdecken sie ihre Treue zu dir. Sie hält mindestens bis zum nächsten Nachtisch.', wirkung: { bonitaet: 4 } },
        schlecht: { text: 'Sie essen viel und stimmen gegen dich. Einer nimmt die Reste mit.', wirkung: { bank: { anteil: -0.06, min: 300, max: 12000 } } } },
      { text: 'Stillhalten und Dividende kassieren', gut: { text: 'Er gewinnt. Du bekommst einen Scheck, einen Händedruck und einen schlechteren Stuhl.', wirkung: { bank: { anteil: 0.03, min: 200, max: 5000 }, ruf: -3 } } },
    ],
  },
  {
    id: 'streik_firma', titel: 'Das Tor bleibt zu', bild: 'arbeiter_a', gewicht: 3, bedingung: { beteiligt: true },
    text: 'In der Firma, von der dir ein Stück gehört, wird gestreikt. Die Leute stehen am Tor, einige kennst du noch von der Werft. „Du hast mal neben mir gefrühstückt“, ruft einer. „Weißt du noch, was ein Brot kostet?“',
    wahl: [
      { text: 'Für die Lohnerhöhung stimmen', kosten: { anteil: 0.06, min: 300, max: 12000 }, zahlart: 'bank', gut: { text: 'Die anderen Teilhaber schauen dich an wie einen Hund auf dem Sofa. Am Tor gibt dir einer die Hälfte seines Brots.', wirkung: { ansehen: 10, stimmung: 5 } } },
      { text: 'Streikbrecher anfahren lassen', chance: 0.5,
        gut: { text: 'Am Abend läuft alles wieder. Die Leute am Tor gehen einzeln nach Hause, damit keiner den anderen ansehen muss.', wirkung: { bank: { anteil: 0.05, min: 300, max: 9000 }, ansehen: -10 } },
        schlecht: { text: 'Der Bus kommt nur bis zur Kreuzung. Danach fehlen ihm die Reifen.', wirkung: { bank: { anteil: -0.05, min: 300, max: 9000 }, ansehen: -10 } } },
      { text: 'Mit am Tor stehen bleiben und reden', chance: 0.6,
        gut: { text: 'Es dauert die halbe Nacht. Am Ende gibt es weniger als gefordert und mehr als geboten. Alle sind gleich unzufrieden. Das nennt man Einigung.', wirkung: { ansehen: 6 } },
        schlecht: { text: '„Schöne Schuhe“, sagt einer. Danach hört dir niemand mehr zu.', wirkung: { ansehen: -3 } } },
    ],
  },
  {
    id: 'crash', titel: 'Alle rennen in dieselbe Richtung', bild: 'passant_b', gewicht: 2, bedingung: { abVermoegen: 5000 },
    text: 'Vor der Börse stehen die Leute bis auf die Straße. Jemand hat ein Gerücht gehört, jemand anders hat es lauter weitererzählt. Ein Mann im teuren Mantel bietet dir seine Papiere an, für ein Drittel. Seine Hände zittern.',
    wahl: [
      { text: 'Kaufen, solange er zittert', kosten: { anteil: 0.15, min: 400, max: 25000 }, zahlart: 'bank', chance: 0.55,
        gut: { text: 'Das Gerücht war nur ein Gerücht. Am Freitag sind die Papiere wieder etwas wert. Den Mann im Mantel siehst du später im Laden. Er kauft einzelne Eier.', wirkung: { bank: { anteil: 0.28, min: 750, max: 45000 } } },
        schlecht: { text: 'Das Gerücht stimmte. Du besitzt jetzt sehr dekoratives Papier.', wirkung: {} } },
      { text: 'Ihm raten, eine Nacht zu schlafen', gut: { text: 'Er schaut dich an, als hättest du ihm Schwimmflügel angeboten. Zwei Wochen später bekommst du eine Kiste Wein. Auf der Karte steht: „Ich habe geschlafen.“', wirkung: { ansehen: 3, bonitaet: 3 } } },
      { text: 'Weitergehen', gut: { text: 'Hinter dir wird geschrien. Dann gelacht. Dann wieder geschrien.', wirkung: {} } },
    ],
  },
  {
    id: 'ueberboten', titel: 'Einen Dollar mehr', bild: 'vipern', gewicht: 4, bedingung: { abVermoegen: 1500, vorAuftrag: 'ganze_stadt' },
    text: 'Eine Lieferung, die du schon fast sicher hattest, geht an die Vipern. Für genau einen Dollar mehr. Jemand hat ihnen dein Gebot verraten, oder sie können rechnen. Ihr Fahrer winkt dir zu.',
    wahl: [
      { text: 'Ihnen die Hälfte abkaufen', kosten: { anteil: 0.1, min: 200, max: 6000 }, gut: { text: 'Mit Aufschlag, versteht sich. „Einen Dollar“, sagt der Fahrer und lacht, bis er husten muss.', wirkung: { ware: { anteil: 0.15, min: 15, max: 150 } } } },
      { text: 'Die Lieferung unterwegs abfangen', chance: 0.45,
        gut: { text: 'Eine Umleitung, ein querstehender Karren, vier kräftige Leute. Du legst einen Dollar auf den Fahrersitz.', wirkung: { ware: { anteil: 0.25, min: 25, max: 250 }, ruf: 8, hitze: 6 } },
        schlecht: { text: 'Im Laster sitzen acht Vipern und keine einzige Kiste.', wirkung: { ueberfall: true, ruf: -3 } } },
      { text: 'Freundlich zurückwinken', gut: { text: 'Beim nächsten Mal bietest du früh, laut und viel zu viel. Dann hörst du auf. Die Vipern zahlen. Du winkst.', wirkung: { ruf: 3 } } },
    ],
  },

  // ---------- Rivalen ----------
  {
    id: 'waffenruhe', titel: 'Weiße Fahne, schwarze Handschuhe', bild: 'vipern', gewicht: 4, einmal: true, bedingung: { abVermoegen: 8000, mindArt: 'kaempfer', vorAuftrag: 'drei_viertel' },
    text: 'Vesna Kroll bietet dir eine Waffenruhe an. Zwei Wochen, keine Schüsse, keine Brände. Dafür will sie nur eine Kleinigkeit: Deine Leute sollen Donnerstagnacht nicht am Hafen sein. „Frag nicht, Schatz. Dann musst du nicht lügen.“',
    wahl: [
      { text: 'Annehmen und nicht fragen', gut: { text: 'Es ist ruhig. Wunderbar ruhig. Am Freitag fehlt am Hafen eine Lagerhalle, und die Familie, die darüber wohnte, steht mit Decken auf der Straße.', wirkung: { stimmung: 5, ansehen: -6 }, folge: { id: 'waffenruhe_ende', nachTagen: 4 } } },
      { text: 'Annehmen und Donnerstag nachsehen', chance: 0.5,
        gut: { text: 'Vier Leute mit Kanistern. Als sie dich sehen, stellen sie sie wieder ab. In den Fenstern darüber geht Licht an. Keiner dort weiß, was beinahe passiert wäre. Fast keiner.', wirkung: { ansehen: 8, ruf: 6 }, folge: { id: 'waffenruhe_ende', nachTagen: 2 } },
        schlecht: { text: 'Du kommst zehn Minuten zu spät und stehst als Einziger im Feuerschein.', wirkung: { fahndung: 14, ansehen: -4 }, folge: { id: 'waffenruhe_ende', nachTagen: 2 } } },
      { text: 'Ablehnen', gut: { text: '„Schade“, sagt Vesna. „Ich hätte mich so gern einmal gelangweilt.“', wirkung: { ruf: 4 } } },
    ],
  },
  {
    id: 'waffenruhe_ende', titel: 'Vesna schickt Kuchen', bild: 'vipern', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Ein Kuchen, Zitrone, mit Schleife. Dabei ein Zettel: „Waffenruhe vorbei, Schatz. Ich wollte es dir süß sagen.“ Deine Leute schauen den Kuchen an wie eine Bombe.',
    wahl: [
      { text: 'Ein Stück essen', chance: 0.8,
        gut: { text: 'Er ist hervorragend. Alle sehen dir beim Kauen zu und beschließen, dass du entweder mutig oder verrückt bist. Beides nützt.', wirkung: { stimmung: 8, ruf: 5 } },
        schlecht: { text: 'Salz. Ein ganzes Pfund Salz. Du isst ihn trotzdem auf, weil alle zusehen.', wirkung: { stimmung: 6, ruf: 3 } } },
      { text: 'Alle in Alarmbereitschaft', gut: { text: 'Sie kommen um Mitternacht, ihr wartet seit neun. Der Kuchen steht dazwischen und überlebt.', wirkung: { ueberfall: true, loyalitaet: 0.2 } } },
      { text: 'Einen Kuchen zurückschicken', kosten: 25, gut: { text: 'Apfel, mit deiner Visitenkarte darin. Eine Woche lang passiert nichts. Vielleicht kaut sie noch.', wirkung: { ruf: 3 } } },
    ],
  },
  {
    id: 'prinz_dinner', titel: 'Vier Gabeln', bild: 'krone', gewicht: 3, einmal: true, bedingung: { abVermoegen: 20000, vorAuftrag: 'sechs_viertel' },
    text: 'Ottokar Prinz lädt zum Abendessen. Vier Gabeln, drei Gläser, ein Butler, der dich nicht ansieht. „Meine Kinder wollen das Geschäft nicht“, sagt er beim Fisch. „Eins ist Zahnärztin. Können Sie sich das vorstellen? Sie macht den Leuten den Mund auf.“',
    wahl: [
      { text: 'Ehrlich reden', gut: { text: 'Ihr redet über Väter. Zum Abschied sagt er: „Schade, dass ich Sie ruinieren muss.“ Er meint beides.', wirkung: { ruf: 6 }, folge: { id: 'prinz_rechnung', nachTagen: 5 } } },
      { text: 'Einen Anteil an seinem Geschäft vorschlagen', kosten: { anteil: 0.12, min: 1500, max: 40000 }, chance: 0.5,
        gut: { text: 'Er lässt den Notar kommen, um elf Uhr nachts. Der trägt einen Schlafanzug unter dem Jackett.', wirkung: { bank: { anteil: 0.2, min: 2600, max: 70000 }, ruf: 8 } },
        schlecht: { text: 'Er steckt das Geld ein und nennt es Eintritt.', wirkung: { ruf: -4 }, folge: { id: 'prinz_rechnung', nachTagen: 4 } } },
      { text: 'Eine Gabel mitgehen lassen', gut: { text: 'Silber, mit Wappen. Du öffnest damit Dosen. Es ist ein sehr gutes Gefühl.', wirkung: { stimmung: 5, ruf: 3 }, folge: { id: 'prinz_rechnung', nachTagen: 3 } } },
    ],
  },
  {
    id: 'prinz_rechnung', titel: 'Betreff: Fisch', bild: 'krone', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Ein Kuvert mit Wappen. Es ist eine Rechnung für das Abendessen: Fisch, Wein, Butler, „Zeit eines alten Mannes“. Und darunter, in kleiner Schrift: „Eine Gabel, falls zutreffend.“',
    wahl: [
      { text: 'Bezahlen, mit Trinkgeld', kosten: { anteil: 0.04, min: 300, max: 5000 }, gut: { text: 'Er schickt eine Quittung und eine fünfte Gabel. „Für den Nachtisch.“ Eine Weile lassen dich seine Leute in Ruhe.', wirkung: { ruf: 4, stimmung: 3 } } },
      { text: 'Eine Gegenrechnung schicken', chance: 0.5,
        gut: { text: 'Posten eins: „Zuhören, drei Stunden“. Man sagt, er habe gelacht, zum ersten Mal seit der Zahnärztin.', wirkung: { ruf: 7 } },
        schlecht: { text: 'Der Butler hat sie zuerst gelesen. Der Butler hat keinen Humor. Aber Freunde.', wirkung: { ueberfall: true } } },
      { text: 'Ins Altpapier', gut: { text: 'Am nächsten Tag kommt eine Mahnung. Sie steckt in einem Pflasterstein. Der Pflasterstein steckt in deinem Fenster.', wirkung: { geld: -120, stimmung: -3 } } },
    ],
  },
  {
    id: 'docks_kran', titel: 'Der Kran klemmt', bild: 'kaempfer_c', gewicht: 4, bedingung: { abWeg: 'boot' },
    text: 'Dein Boot liegt am Kai, voll beladen, und der Kran steht still. Flut von den Docks lehnt daneben. „Klemmt. Oder du zahlst. Dann klemmt er nicht.“ Das war für Flut schon eine Rede.',
    wahl: [
      { text: 'Zahlen', kosten: { anteil: 0.05, min: 120, max: 4000 }, gut: { text: 'Flut nickt. Der Kran bewegt sich. Er hat die ganze Zeit nur auf dieses Nicken gewartet.', wirkung: {} } },
      { text: 'Von Hand ausladen', chance: 0.6,
        gut: { text: 'Neun Stunden, jeder Rücken kaputt, alles an Land. Flut schaut die ganze Zeit zu und bringt am Ende Wasser. „Stur“, sagt Flut. Es klingt anerkennend.', wirkung: { stimmung: -4, ruf: 6 } },
        schlecht: { text: 'Bei Sonnenaufgang ist erst die Hälfte draußen, und der Zoll frühstückt schon am Kai.', wirkung: { ware: { anteil: -0.3, min: 10 }, hitze: 8 } } },
      { text: 'Fragen, was die Docks wirklich wollen', gut: { text: '„Eine Krankenkasse“, sagt Flut. Stille. „Letzten Winter sind zwei erfroren.“ Dann klemmt der Kran eben noch eine Stunde, und ihr redet.', wirkung: { ansehen: 4, ware: { anteil: -0.05, min: 2 } } } },
    ],
  },
  {
    id: 'doppelgaenger', titel: 'Ein zweites Du', bild: 'dealer_c', gewicht: 3, bedingung: { abVermoegen: 6000 },
    text: 'Jemand verkauft im Nachbarviertel „im Auftrag“ von dir. Schlechte Ware, freche Preise, und er trägt sogar deine Jacke. Zwei Kunden liegen mit Magenkrämpfen im Bett. Sie schimpfen auf dich.',
    wahl: [
      { text: 'Ihn aufsuchen und die Jacke verlangen', chance: 0.65,
        gut: { text: 'Er ist zwei Köpfe kleiner als du und bekommt vor Schreck Schluckauf. Die Jacke steht ihm nicht. Du nimmst auch seine Kasse.', wirkung: { geld: { anteil: 0.05, min: 120, max: 2500 }, ruf: 6 } },
        schlecht: { text: 'Er hat auch deine Leibwächter nachgemacht. Größer.', wirkung: { ueberfall: true } } },
      { text: 'Ihn einstellen', kosten: { anteil: 0.03, min: 100, max: 1500 }, chance: 0.6,
        gut: { text: 'Wer mit so wenig so weit kommt, hat Talent. Er fragt, ob er die Jacke behalten darf.', wirkung: { figur: 'dealer' } },
        schlecht: { text: 'Er nimmt den Vorschuss und ist weg. Jetzt verkauft er im Auftrag von jemand anderem.', wirkung: { ruf: -3 } } },
      { text: 'Den Kranken den Arzt bezahlen', kosten: { anteil: 0.03, min: 80, max: 1500 }, gut: { text: 'Sie wissen jetzt, dass du es nicht warst. Und dass du trotzdem gekommen bist.', wirkung: { ansehen: 5 } } },
    ],
  },
  {
    id: 'schutzgeld', titel: 'Der Bäcker fragt', bild: 'passant_f', gewicht: 4, bedingung: { mindArt: 'kaempfer', abVermoegen: 3000 },
    text: 'Der Bäcker will dich bezahlen, damit nachts niemand seine Scheiben einwirft. Bis jetzt hat niemand seine Scheiben eingeworfen. „Eben“, sagt er. „Bis jetzt.“ Er hat schon einen Umschlag vorbereitet, mit Mehl an den Fingern.',
    wahl: [
      { text: 'Den Umschlag nehmen', gut: { text: 'Bis Monatsende kommen auch der Metzger und die Schneiderin. Alle lächeln. Du erkennst das Lächeln. So hat deine Mutter den Vermieter angesehen.', wirkung: { geld: { anteil: 0.06, min: 150, max: 4000 }, ansehen: -6, einfluss: 6 } } },
      { text: 'Umsonst aufpassen', gut: { text: 'Er versteht es nicht. Dann versteht er es und wird rot. Seitdem liegt morgens eine Tüte an deiner Klinke, noch warm.', wirkung: { ansehen: 7, einfluss: 4 } } },
      { text: 'Fragen, vor wem er Angst hat', gut: { text: 'Er schaut auf seine Schuhe. „Vor Ihnen“, sagt er. Du kaufst zwei Brötchen und gibst viel zu viel Trinkgeld.', wirkung: { geld: -10, ansehen: 1, stimmung: -2 } } },
    ],
  },

  // ---------- Transport: Kai, Laster, Landebahn ----------
  {
    id: 'fahrer_redet', titel: 'Der Fahrer erzählt gern', bild: 'arbeiter_a', gewicht: 5, bedingung: { mindLaster: 1 },
    text: 'Dein Fahrer ist zuverlässig, pünktlich und kann den Mund nicht halten. In der Kantine am Kai kennt man seine Route besser als die der Fähre. Er erzählt sie mit Handbewegungen.',
    wahl: [
      { text: 'Ihn zum Reden ermutigen, mit falscher Route', chance: 0.65,
        gut: { text: 'Jetzt erzählt er allen von einer Straße, die du nie benutzt. Dort stehen neuerdings erstaunlich viele Leute herum und warten.', wirkung: { verdacht: -12, stimmung: 3 } },
        schlecht: { text: 'Er vergisst, dass die Route falsch ist, und fährt sie.', wirkung: { ware: { anteil: -0.15, min: 10, max: 300 } } } },
      { text: 'Ihm Schweigegeld zahlen', kosten: { anteil: 0.02, min: 60, max: 800 }, gut: { text: 'Er schweigt jetzt sehr auffällig. In der Kantine fragt man ihn, ob jemand gestorben sei.', wirkung: { verdacht: -5 } } },
      { text: 'Laut werden', gut: { text: 'Er hört auf zu erzählen. Auch dir. Dass die Bremsen quietschen, erfährst du von den Bremsen.', wirkung: { stimmung: -5, geld: -100 } } },
    ],
  },
  {
    id: 'eiswagen', titel: 'Zweimal Erdbeere, bitte', bild: 'passant_c', gewicht: 5, bedingung: { mindLaster: 1 },
    text: 'Dein Fahrer meldet sich verzweifelt vom Markt. Er hat den als Eiswagen getarnten Lieferwagen kurz abgestellt. Jetzt stehen zwanzig Eltern in der Schlange, und eine Mutter klopft mit einer Münze ans Fenster. „Er bimmelt sogar!“, ruft sie.',
    wahl: [
      { text: 'Schnell echtes Eis kaufen', kosten: 80, gut: { text: 'Der Fahrer verkauft zwei Stunden lang Erdbeere und Vanille. Er macht Gewinn. Er fragt, ob man das öfter machen könnte. Er meint es ernst.', wirkung: { geld: 130, ansehen: 5, verdacht: -8 } } },
      { text: 'Wegfahren, bimmelnd', chance: 0.6,
        gut: { text: 'Die Schlange läuft noch zwei Straßen hinterher. In der Zeitung steht ein Leserbrief über die Unsitten im Speiseeisgewerbe.', wirkung: { ansehen: -2 } },
        schlecht: { text: 'Ein Vater notiert das Kennzeichen, wegen Verbrauchertäuschung. Der Beamte am Telefon wird auf einmal sehr wach.', wirkung: { verdacht: 15, hitze: 8 } } },
      { text: 'Schild raushängen: „Kühlung defekt“', gut: { text: 'Alle seufzen. Nur ein Rentner bleibt stehen und will helfen. Er war Kältetechniker. Er war einer der besten. Es dauert, bis er geht.', wirkung: { verdacht: 5 } } },
    ],
  },
  {
    id: 'zoellner', titel: 'Ein Mann vom Zoll, privat', bild: 'passant_f', gewicht: 4, bedingung: { abWeg: 'boot' },
    text: 'Der Zollbeamte trägt heute keine Uniform. „Ich zähle dreihundert Kisten am Tag“, sagt er. „Manchmal verzähle ich mich. Meine Tochter heiratet im Mai, und ich könnte mich öfter verzählen.“',
    wahl: [
      { text: 'Die Hochzeit bezahlen', kosten: { anteil: 0.08, min: 300, max: 8000 }, chance: 0.75,
        gut: { text: 'Er verzählt sich großartig. Du bekommst sogar eine Einladung. Tisch neun, neben dem Onkel aus der Buchprüfung.', wirkung: { ware: { anteil: 0.15, min: 20, max: 200 }, fahndung: -4 } },
        schlecht: { text: 'Die Hochzeit fällt aus. Er zählt aus Kummer jede Kiste zweimal.', wirkung: { ware: { anteil: -0.1, min: 5, max: 150 } } } },
      { text: 'Ablehnen, er riecht nach Falle', chance: 0.6,
        gut: { text: 'Hinter der Ecke packen zwei Herren enttäuscht ein Tonbandgerät ein.', wirkung: { ruf: 3 } },
        schlecht: { text: 'Es war keine Falle. Es war ein Vater. Ab jetzt ist er sehr genau.', wirkung: { ware: { anteil: -0.1, min: 5, max: 150 } } } },
    ],
  },
  {
    id: 'wachtmeisterin_route', titel: 'Wachtmeisterin Ferrer ist pünktlich', bild: 'polizist', gewicht: 4, einmal: true, bedingung: { mindLaster: 1, abVermoegen: 4000 },
    text: 'Wachtmeisterin Ferrer fährt seit neunzehn Jahren Streife und schwört auf feste Zeiten. Ihre Kaffeepause ist eine Institution. Wenn man ihr zwei Tage lang folgen würde, unauffällig, hätte man ihr halbes Leben im Notizbuch.',
    wahl: [
      { text: 'Ihr zwei Tage lang folgen lassen', kosten: { anteil: 0.02, min: 80, max: 800 }, chance: 0.65,
        gut: { text: 'Ein Heft voller Uhrzeiten. Sie hält jeden Tag am Friedhof, elf Minuten lang. Deine Laster fahren jetzt in diesen elf Minuten. Du fühlst dich nicht großartig dabei.', wirkung: { verdacht: -18 } },
        schlecht: { text: 'Am zweiten Tag klopft sie an die Scheibe. „Sie stehen immer im Schatten. Das ist gut für den Lack. Ausweis, bitte.“', wirkung: { fahndung: 8 } } },
      { text: 'Dich im Café neben sie setzen', gut: { text: 'Schwarz, zwei Stück Zucker. Sie erzählt von ihrem Mann. Er liegt auf dem Friedhof am Osttor. Du fragst nicht mehr nach Uhrzeiten. Sie nennt sie dir von selbst.', wirkung: { verdacht: -10, stimmung: -2 } } },
      { text: 'Sie in Ruhe lassen', gut: { text: 'Eine Frau, eine Route, ein Kaffee. Irgendwer in dieser Stadt sollte wohl ehrlich bleiben.', wirkung: { ansehen: 1 } } },
    ],
  },
  {
    id: 'lager_verpfiffen', titel: 'Anonymer Hinweis, schöne Handschrift', bild: 'vipern', gewicht: 4, einmal: true, bedingung: { gebaut: 'lager', vorAuftrag: 'ganze_stadt' },
    text: 'Jemand auf der Wache steckt deinen Leuten einen Brief zu und will dafür Geld. Darin steht die Adresse deines Lagers, an die Polizei gerichtet, in sehr schöner Handschrift. Noch hat ihn niemand gelesen, sagt er. Dafür kennt er den Inhalt erstaunlich gut.',
    wahl: [
      { text: 'Den Brief kaufen', kosten: { anteil: 0.07, min: 250, max: 7000 }, chance: 0.7,
        gut: { text: 'Du verbrennst ihn im Aschenbecher. Die Handschrift kennst du. Sie stand schon auf einer Karte mit weißen Blumen.', wirkung: { verdacht: -10 } },
        schlecht: { text: 'Verbrannt hast du Seite eins. Seite zwei war schon unterwegs.', wirkung: { verdacht: 25, hitze: 10 } } },
      { text: 'Das Lager über Nacht räumen', kosten: { anteil: 0.03, min: 100, max: 2000 }, gut: { text: 'Als sie kommen, finden sie vier Wände, einen Nachtwächter und ein fast fertiges Kreuzworträtsel. Einer der Beamten weiß sieben senkrecht.', wirkung: { verdacht: -25, stimmung: -3 } } },
      { text: 'Für einen Bluff halten', chance: 0.4,
        gut: { text: 'Es kommt niemand. Der Mann von der Wache trägt tags darauf trotzdem neue Schuhe. Von wem auch immer.', wirkung: {} },
        schlecht: { text: 'Es war kein Bluff.', wirkung: { razzia: true, verdacht: 20 } } },
    ],
  },
  {
    id: 'strassenbauer', titel: 'Asphalt nur gegen bar', bild: 'arbeiter_a', gewicht: 3, bedingung: { abVermoegen: 6000 },
    text: 'Der Chef der Straßenbaukolonne wischt sich die Stirn. „Offiziell wird die Straße im Herbst fertig. Für Bargeld ist sie Dienstag fertig. Für noch mehr Bargeld bleibt eine andere noch bis Weihnachten kaputt.“ Er zeigt auf die, die zu den Vipern führt.',
    wahl: [
      { text: 'Für Dienstag zahlen', kosten: { anteil: 0.05, min: 200, max: 5000 }, gut: { text: 'Dienstag, sieben Uhr, glatt wie ein Tisch. Die Leute stellen Stühle raus und schauen dem Asphalt beim Trocknen zu.', wirkung: { ansehen: 6, einfluss: 4 } } },
      { text: 'Für beides zahlen', kosten: { anteil: 0.09, min: 400, max: 9000 }, gut: { text: 'Die Vipern brauchen jetzt einen Umweg von einer halben Stunde. Der Krankenwagen allerdings auch.', wirkung: { ruf: 6, einfluss: 6, ansehen: -3 } } },
      { text: 'Auf den Herbst warten', gut: { text: 'Er zuckt mit den Schultern. „Welcher Herbst, hab ich nicht gesagt.“', wirkung: {} } },
    ],
  },
  {
    id: 'busfahrer', titel: 'Linie 4 sieht alles', bild: 'passant_h', gewicht: 4, einmal: true, bedingung: { abVermoegen: 3000 },
    text: 'Der Fahrer der Linie 4 kommt vierzehnmal am Tag an jeder Ecke vorbei. „Ich sitze hoch, ich fahre langsam, und mich sieht keiner an“, sagt er. „Ich könnte hupen. Einmal kurz für Streife, zweimal für Kelle. Ich mache das aber nicht für Dank.“',
    wahl: [
      { text: 'Ihn bezahlen', kosten: { anteil: 0.04, min: 120, max: 2500 }, chance: 0.7,
        gut: { text: 'Die Stadt wundert sich, warum die Linie 4 so viel hupt. Deine Fahrer wundern sich nicht.', wirkung: { verdacht: -12, fahndung: -3 }, folge: { id: 'busfahrer_hupt', nachTagen: 5 } },
        schlecht: { text: 'Er hupt bei allem. Bei Streifen, bei Hunden, bei seiner Schwägerin. Nach zwei Tagen hört keiner mehr hin.', wirkung: {} } },
      { text: 'Ihm nur ein Trinkgeld geben', kosten: 20, gut: { text: '„Für zwanzig hupe ich an Ihrem Geburtstag“, sagt er und schließt die Tür.', wirkung: {} } },
      { text: 'Lieber keinen mehr hineinziehen', gut: { text: '„Schade“, sagt er. „Es ist eine sehr langweilige Strecke.“ Er fährt weiter. Ohne dich, und das ist wohl sein Glück.', wirkung: { ansehen: 1 } } },
    ],
  },
  {
    id: 'busfahrer_hupt', titel: 'Einmal kurz, dann nichts', bild: 'passant_h', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Die Linie 4 fährt heute mit einem anderen Fahrer. Der alte sitzt zu Hause, suspendiert, wegen „unsachgemäßer Benutzung der Signalanlage“. Achtundzwanzig Dienstjahre. Seine Mütze liegt auf dem Fernseher.',
    wahl: [
      { text: 'Ihm bis zur Rente das Gehalt zahlen', kosten: { anteil: 0.09, min: 400, max: 8000 }, gut: { text: 'Er nimmt es an und schweigt auf der Wache wie ein Grab. Abends steht er an der Haltestelle und schaut, ob die Vier pünktlich ist.', wirkung: { ansehen: 4, loyalitaet: 0.2 } } },
      { text: 'Ihm Arbeit geben, als Fahrer', gut: { text: 'Er fährt deinen Lieferwagen wie einen Bus, hält an jeder Haltestelle und öffnet die Tür. Er kann nicht anders.', wirkung: { figur: 'laeufer' } } },
      { text: 'Dich nicht blicken lassen', gut: { text: 'Er wartet eine Woche auf dich. Dann geht er zur Wache und erklärt ihnen, was einmal kurz bedeutet. Und was zweimal.', wirkung: { fahndung: 10, verdacht: 12 } } },
    ],
  },
  {
    id: 'pilot_angst', titel: 'Kalte Füße in 3000 Metern', bild: 'passant_b', gewicht: 4, bedingung: { abWeg: 'flugzeug' },
    text: 'Dein Pilot sitzt im Hangar und trinkt Wasser. Viel Wasser. „Letzte Nacht ist neben mir etwas vorbeigeflogen. Schneller als ich. Ich habe zwei Söhne an der Uni und ein Leben.“ Die Maschine ist beladen.',
    wahl: [
      { text: 'Gefahrenzulage', kosten: { anteil: 0.07, min: 400, max: 10000 }, gut: { text: 'Er zählt, seufzt und steigt ein. „Wenn ich abstürze, wollen die beiden bestimmt auch noch promovieren.“', wirkung: { ware: { anteil: 0.1, min: 20, max: 200 } } } },
      { text: 'Heute bleibt das Flugzeug stehen', gut: { text: 'Am Morgen hörst du, dass auf der Strecke jemand anders vom Himmel geholt wurde. Der Pilot sagt nichts. Er spült nur sein Glas sehr lange.', wirkung: { ware: { anteil: -0.05, min: 5, max: 100 }, loyalitaet: 0.4 } } },
      { text: 'Einen anderen Piloten suchen', chance: 0.5,
        gut: { text: 'Die Neue war früher beim Zirkus. Sie landet auf zwei Rädern und verbeugt sich.', wirkung: { ware: { anteil: 0.12, min: 25, max: 250 }, ruf: 3 } },
        schlecht: { text: 'Der Neue fliegt los und kommt nie an. Die Maschine findest du wieder. Nur ohne Ladung, ohne Radio und ohne Piloten.', wirkung: { ware: { anteil: -0.25, min: 30, max: 600 } } } },
    ],
  },
  {
    id: 'sturm', titel: 'Windstärke neun', bild: 'kontakt', gewicht: 4, bedingung: { abWeg: 'boot' },
    text: 'Dein Boot ist draußen, der Sturm auch. Am Funk rauscht es, dann eine Stimme: „Wir können die Ladung halten oder den Motor kühlen. Beides geht nicht!“',
    wahl: [
      { text: '„Werft alles über Bord!“', gut: { text: 'Sie kommen im Morgengrauen an, nass, leer und vollzählig. Einer küsst den Kai. Dann entschuldigt er sich beim Kai.', wirkung: { ware: { anteil: -0.25, min: 15, max: 500 }, loyalitaet: 0.6, stimmung: 8 } } },
      { text: '„Haltet durch!“', chance: 0.5,
        gut: { text: 'Sie halten durch. Die Ladung ist da, alle sind da. Aber der Kapitän legt dir den Schlüssel hin und sagt: „So etwas fragst du mich nie wieder.“', wirkung: { ruf: 5, loyalitaet: -0.2 } },
        schlecht: { text: 'Am Morgen treibt nur das Boot herein. Zwei Familien stehen schon am Kai. Keiner hat sie gerufen.', wirkung: { ware: { anteil: -0.4, min: 30, max: 900 }, loyalitaet: -0.6, stimmung: -15, ansehen: -8 } } },
    ],
  },
  {
    id: 'blinder_passagier', titel: 'Zwischen den Kisten', bild: 'passant_a', gewicht: 3, einmal: true, bedingung: { abWeg: 'boot' },
    text: 'In deiner Ladung sitzt eine Frau mit einer Reisetasche. Sie hat vier Tage nichts gegessen und trotzdem keine Kiste geöffnet. „Ich will nur arbeiten“, sagt sie. „Ich habe nichts gesehen. Es war ja dunkel.“',
    wahl: [
      { text: 'Ihr Papiere und ein Zimmer besorgen', kosten: { anteil: 0.03, min: 100, max: 1500 }, gut: { text: 'Drei Wochen später näht sie am Markt Hosen um. Deine sind jetzt alle gleich lang. Sie nimmt kein Geld dafür.', wirkung: { ansehen: 6 } } },
      { text: 'Ihr Arbeit bei dir geben', gut: { text: 'Sie fängt noch am selben Tag an. Sie fragt nie, was in den Kisten ist. Vier Tage sind lang, sagt sie einmal. Mehr sagt sie nicht.', wirkung: { figur: 'arbeiter' } } },
      { text: 'Sie am Kai absetzen und vergessen', gut: { text: 'Sie nickt, nimmt die Tasche und geht in die falsche Richtung. Du siehst es und rufst nichts.', wirkung: { stimmung: -4 } } },
    ],
  },
  {
    id: 'maut', titel: 'Ein Häuschen mit Schranke', bild: 'passant_g', gewicht: 3, bedingung: { mindLaster: 1 },
    text: 'Die Frau im Mauthäuschen hat dir den Beleg zurückgegeben, mit einer Bleistiftnotiz: „Ihr Blumenwagen war heute viermal hier. Ich mag Blumen. Meine Schicht endet um acht.“',
    wahl: [
      { text: 'Ihr einen Umschlag bringen', kosten: { anteil: 0.03, min: 80, max: 1500 }, chance: 0.75,
        gut: { text: 'Ab jetzt hustet die Schranke höchstens noch. Im Fahrtenbuch sind deine Wagen jeden Tag ein anderer.', wirkung: { verdacht: -14 } },
        schlecht: { text: 'Sie wollte wirklich Blumen. Sie hat gerade ihren Mann verlassen und fand das einen Anfang. Den Umschlag meldet sie.', wirkung: { fahndung: 8, verdacht: 8 } } },
      { text: 'Ihr Blumen bringen', kosten: 15, gut: { text: 'Sie wird rot, dann lacht sie. Blumen Rossi hat jetzt eine Stammkundin. Und du musst jeden Freitag echte Tulpen auftreiben.', wirkung: { verdacht: -7, ansehen: 2 } } },
      { text: 'Die Route wechseln', gut: { text: 'Zwei Stunden länger, dafür kennt euch dort keiner. Noch nicht.', wirkung: { verdacht: -4, geld: -60 } } },
    ],
  },

  // ---------- Quellen, Polizei, Militär ----------
  {
    id: 'informant_will_raus', titel: 'Nicht mehr', bild: 'passant_f', gewicht: 6, bedingung: { mindInformanten: 1 },
    text: 'Einer deiner Informanten wartet nicht wie sonst am Brunnen, sondern dahinter. „Mein Kollege hat mich gestern gefragt, warum ich neuerdings Fleisch kaufe. Ich will raus. Ich hab dir nie etwas Falsches gesagt.“',
    wahl: [
      { text: 'Ihn gehen lassen, mit Abschiedsgeld', kosten: { anteil: 0.05, min: 120, max: 3000 }, gut: { text: 'Er zieht zu seiner Schwester ans Ende der Buslinie. Dort weiß er nichts mehr, und es steht ihm gut.', wirkung: { informantWeg: true, ansehen: 3 } } },
      { text: 'Einen letzten Gefallen verlangen', chance: 0.45,
        gut: { text: 'Er bringt dir eine Mappe, noch warm vom Kopierer, und verschwindet. In der Mappe fehlt jetzt eine Seite über dich.', wirkung: { informantWeg: true, fahndung: -12 } },
        schlecht: { text: 'Sie erwischen ihn am Aktenschrank. Er hat noch die Kollegen gegrüßt. Sein Schreibtisch wird am selben Tag leer geräumt.', wirkung: { informantWeg: true, fahndung: 12, stimmung: -4 } } },
      { text: 'Ihn überreden zu bleiben', chance: 0.5,
        gut: { text: 'Er bleibt. Er kauft wieder Linsen statt Fleisch und schaut sich öfter um, als es gut für ihn ist.', wirkung: {} },
        schlecht: { text: 'Er nickt. Am nächsten Tag steht am Brunnen jemand anders. Er trägt die Jacke deines Informanten.', wirkung: { informantWeg: true, fahndung: 10 } } },
    ],
  },
  {
    id: 'tipp_doppelt', titel: 'Zweimal derselbe Tipp', bild: 'polizist', gewicht: 5, bedingung: { mindInformanten: 1, abVermoegen: 3000, vorAuftrag: 'ganze_stadt' },
    text: 'Die Beamtin, die du bezahlst, isst in einem Lokal zu Abend. Gegenüber sitzt eine Viper und schiebt ihr ein Kuvert hin. Sie benutzt für beide Kuverts dieselbe Jackentasche. Das kränkt dich mehr, als es sollte.',
    wahl: [
      { text: 'Mehr zahlen, dafür nur für dich', kosten: { anteil: 0.06, min: 200, max: 6000 }, chance: 0.6,
        gut: { text: '„Exklusiv“, sagt sie und kostet das Wort. Es hält, solange dein Kuvert das dickere ist.', wirkung: { fahndung: -5 } },
        schlecht: { text: '„Exklusiv“, sagt sie. Am nächsten Tag sagt sie es zu den Vipern.', wirkung: {} } },
      { text: 'Ihr etwas Falsches erzählen', chance: 0.55,
        gut: { text: 'Sie verkauft es noch am selben Abend. Die Vipern bewachen jetzt drei Nächte lang einen leeren Schuppen. Es regnet jede davon.', wirkung: { ruf: 7, einfluss: 4 } },
        schlecht: { text: 'Sie verkauft es weiter und erwähnt auch, von wem es kommt.', wirkung: { ueberfall: true } } },
      { text: 'Dich von ihr trennen', gut: { text: 'Sie nimmt es sportlich. „Ich war immer ehrlich“, sagt sie. „Zu jedem, der bezahlt hat.“', wirkung: { informantWeg: true } } },
    ],
  },
  {
    id: 'frau_am_fenster', titel: 'Kissen auf dem Fensterbrett', bild: 'passant_g', gewicht: 4, einmal: true, bedingung: { abTag: 3 },
    text: 'Frau Olmo ist einundachtzig und sitzt seit elf Jahren am selben Fenster, die Ellbogen auf einem Kissen. „Ich weiß, wann Sie heimkommen“, ruft sie herunter. „Ich weiß von allen, wann sie heimkommen. Nur bei meinem Enkel weiß ich es nicht. Der schreibt nicht.“',
    wahl: [
      { text: 'Hochgehen und Tee trinken', gut: { text: 'Drei Tassen, neunzehn Nachbarn, acht Affären. Sie erzählt gern, wenn jemand sitzt statt zu bezahlen. Seitdem winkt sie, bevor du um die Ecke kommst.', wirkung: { ansehen: 4 }, folge: { id: 'frau_olmo_schweigt', nachTagen: 6 } } },
      { text: 'Ihr Geld fürs Aufpassen geben', kosten: 50, gut: { text: 'Sie legt es unter die Zuckerdose, zu dem Geld, das ihr die Kommissarin gegeben hat. Und die Frau mit der Schlangenbrosche. „Alle so nett“, sagt sie.', wirkung: { ruf: 1 } } },
      { text: 'Den Enkel suchen lassen', kosten: { anteil: 0.02, min: 60, max: 600 }, chance: 0.6,
        gut: { text: 'Er arbeitet zwei Städte weiter und hat sich geschämt. Am Sonntag sitzen zwei am Fenster.', wirkung: { ansehen: 7, stimmung: 3 } },
        schlecht: { text: 'Man findet ihn. Er stand an einer Ecke, nicht an deiner, aber an so einer. Du sagst ihr, er sei auf See. Sie streicht das Kissen glatt.', wirkung: { stimmung: -6 } } },
    ],
  },
  {
    id: 'frau_olmo_schweigt', titel: 'Frau Olmo hat Besuch', bild: 'passant_g', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Zwei Ermittler sitzen bei Frau Olmo auf dem Sofa und trinken ihren Tee. Du stehst im Treppenhaus. „Den kenne ich“, hörst du sie sagen. Dann eine lange Pause. Eine Tasse klirrt.',
    wahl: [
      { text: 'Stehen bleiben und zuhören', chance: 0.75,
        gut: { text: '„Der trägt mir die Kohlen hoch. Mehr weiß ich nicht. Meine Augen, wissen Sie.“ Du trägst ab jetzt tatsächlich die Kohlen hoch.', wirkung: { fahndung: -8, ansehen: 3 } },
        schlecht: { text: '„Er war freundlich“, sagt sie. „Das sind sie am Anfang immer.“ Dann nennt sie Uhrzeiten. Elf Jahre Übung.', wirkung: { fahndung: 14 } } },
      { text: 'Leise verschwinden', gut: { text: 'Am nächsten Tag ist das Fenster zu. Am übernächsten auch. Dann ist sie wieder da, aber sie winkt nicht mehr. Sie hat dich im Spiegel gesehen.', wirkung: { ansehen: -2 } } },
    ],
  },
  {
    id: 'falscher_tipp', titel: 'Zelle neun', bild: 'passant_b', gewicht: 5, einmal: true, bedingung: { mindInformanten: 1, mindLeute: 3 },
    text: 'Deine Quelle war sich sicher: Der Obsthändler redet mit der Polizei. Deine Leute haben dafür gesorgt, dass die Polizei bei ihm etwas findet. Jetzt sitzt er für fünf Jahre. Und die Quelle sagt: „Ich hab da wohl zwei Namen verwechselt.“',
    wahl: [
      { text: 'Den Schwindel aufdecken lassen', kosten: { anteil: 0.1, min: 400, max: 12000 }, gut: { text: 'Ein Beamter erinnert sich gegen Geld plötzlich an die Wahrheit. Der Obsthändler kommt nach vier Monaten heim. Sein Stand gehört inzwischen jemand anderem.', wirkung: { fahndung: 6, ansehen: 4 }, folge: { id: 'obsthaendler', nachTagen: 4 } } },
      { text: 'Seiner Frau jeden Monat Geld bringen', kosten: { anteil: 0.05, min: 150, max: 3000 }, gut: { text: 'Sie fragt, wer du bist. Du sagst, ein Kunde. „Er hat immer von seinen Kunden erzählt“, sagt sie. Es sei das Schönste an der Arbeit gewesen.', wirkung: { stimmung: -4 }, folge: { id: 'obsthaendler', nachTagen: 6 } } },
      { text: 'Die Quelle rauswerfen und schweigen', gut: { text: 'Einer weniger, der sich irrt. Am Markt ist eine Lücke zwischen zwei Ständen. Die Leute gehen drum herum, als stünde da noch etwas.', wirkung: { informantWeg: true, ansehen: -5 } } },
    ],
  },
  {
    id: 'obsthaendler', titel: 'Pfirsiche', bild: 'passant_b', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Der Obsthändler steht vor dir, schmaler als früher. Er weiß es. Im Gefängnis erfährt man alles, sagt er. Er hat eine Tüte dabei. „Pfirsiche. Ich wollte sehen, ob Sie sich trauen, einen zu essen.“',
    wahl: [
      { text: 'Einen essen', gut: { text: 'Er schmeckt nach Pfirsich, sonst nichts. „Ich bin kein Mensch wie Sie“, sagt er. „Das wollte ich nur einmal gesagt haben.“ Er lässt dir die Tüte da.', wirkung: { stimmung: -5, ansehen: 1 } } },
      { text: 'Ihm einen neuen Stand kaufen', kosten: { anteil: 0.06, min: 250, max: 5000 }, chance: 0.5,
        gut: { text: 'Er nimmt den Stand, nicht deine Hand. Bei ihm zahlst du jetzt immer den Touristenpreis. Du zahlst ihn gern.', wirkung: { ansehen: 7 } },
        schlecht: { text: 'Er lässt den Stand stehen, so wie er ist, leer, mitten auf dem Markt. Jeder weiß, von wem er ist.', wirkung: { ansehen: -4 } } },
      { text: 'Ihn wegschicken', gut: { text: 'Er stellt die Tüte auf deine Schwelle. Nach einer Woche riecht der ganze Flur danach.', wirkung: { ansehen: -3, stimmung: -3 } } },
    ],
  },
  {
    id: 'neue_revierchefin', titel: 'Hauptkommissarin Brandt lüftet', bild: 'polizist', gewicht: 7, einmal: true, bedingung: { abEinsatz: 1, abTag: 5 },
    text: 'Das Revier hat eine neue Leitung. Hauptkommissarin Brandt hat am ersten Tag alle Fenster aufgemacht und am zweiten alle Schubladen. In dreien lagen Umschläge. Sie hat sie auf dem Hof verbrannt, und die halbe Straße hat zugesehen. Einer sah aus wie deiner.',
    wahl: [
      { text: 'Ihr trotzdem ein Angebot machen', kosten: { anteil: 0.08, min: 300, max: 10000 }, chance: 0.12,
        gut: { text: 'Sie schaut das Geld lange an. Ihr Bruder braucht ein neues Herz, sagt sie dann. Sie weint, als sie es nimmt. Du hättest nicht gedacht, dass du dir ein Nein wünschen könntest.', wirkung: { gunst: 'polizei', stimmung: -3 } },
        schlecht: { text: 'Sie zündet es mit demselben Feuerzeug an. „Das war Bestechung“, sagt sie zur Asche und schreibt deinen Namen auf.', wirkung: { fahndung: 18, hitze: 10 } } },
      { text: 'Eine Weile den Kopf einziehen', gut: { text: 'Deine Leute spielen Karten, die Straße ist sauber, die Kasse leer. Brandt geht jeden Abend dieselbe Runde und grüßt niemanden.', wirkung: { hitze: -12, geld: { anteil: -0.05, min: 100, max: 4000 } } } },
      { text: 'Im Rathaus um ihre Versetzung bitten', kosten: { anteil: 0.12, min: 800, max: 20000 }, chance: 0.6,
        gut: { text: 'Sie wird befördert, in ein Büro ohne Fenster. Ihren Schreibtisch hinterlässt sie leer. Nur unter der Lampe klemmt eine Liste, für die Nächste, die hier lüften will.', wirkung: { fahndung: -10, ansehen: -4 } },
        schlecht: { text: 'Die Presse nennt sie „die Unbestechliche“. Jetzt kann sie keiner mehr versetzen.', wirkung: { hitze: 10, ansehen: -4 } } },
    ],
  },
  {
    id: 'soldaten_im_viertel', titel: 'Stiefel vor der Bäckerei', bild: 'soldat', gewicht: 9, bedingung: { abEinsatz: 4 },
    text: 'Seit die Soldaten da sind, macht die Bäckerei um zwölf zu, und um acht geht im ganzen Viertel das Licht aus. Eine Hebamme wurde gestern zwei Stunden an der Sperre festgehalten. Alle wissen, wem sie das verdanken. Einige schauen dich dabei an.',
    wahl: [
      { text: 'Essen und Medikamente durchbringen lassen', kosten: { anteil: 0.07, min: 300, max: 8000 }, gut: { text: 'Säcke mit Mehl, Kartons mit Verbandszeug. Du lässt deinen Namen weg. Sie erraten ihn trotzdem. Manche nehmen das Mehl. Manche lassen es stehen.', wirkung: { ansehen: 9 } } },
      { text: 'Alle Geschäfte hier einstellen', gut: { text: 'Du ziehst deine Leute ab. Es wird nicht gleich besser. Aber abends sitzt wieder jemand auf einer Treppe, zehn Minuten lang, bevor das Licht ausgeht.', wirkung: { hitze: -15, einfluss: -8, ansehen: 4 } } },
      { text: 'Ihnen sagen, die Krone sei schuld', chance: 0.5,
        gut: { text: 'Es verfängt. Man spuckt jetzt vor fremde Türen. Ein alter Mann hört dir zu, nickt und spuckt vor deine.', wirkung: { ruf: 4, einfluss: 4 } },
        schlecht: { text: 'Niemand widerspricht. Sie sehen dich nur an, eine ganze Schlange vor dem Brot. Es ist sehr still.', wirkung: { ansehen: -9 } } },
    ],
  },
  {
    id: 'junger_soldat', titel: 'Der Gefreite am Tor', bild: 'soldat', gewicht: 6, einmal: true, bedingung: { abEinsatz: 4 },
    text: 'Der Soldat an der Sperre ist zwanzig und kommt aus einem Dorf ohne Straße. „Sie haben uns gesagt, hier wohnen nur Verbrecher“, sagt er. „Gestern hat mir eine Frau Suppe gebracht.“ Er hält sein Gewehr, als gehörte es jemand anderem.',
    wahl: [
      { text: 'Ihm Geld für freie Durchfahrt geben', kosten: { anteil: 0.05, min: 200, max: 5000 }, chance: 0.55,
        gut: { text: 'Er steckt es in den Stiefel und schaut in den Himmel, bis du durch bist. Er schickt alles nach Hause. Für die Straße, sagt er.', wirkung: { ware: { anteil: 0.08, min: 15, max: 150 } } },
        schlecht: { text: 'Sein Feldwebel hat zugesehen. Am nächsten Tag steht ein anderer da. Der hier ist älter und mag keine Suppe.', wirkung: { fahndung: 10, hitze: 5 } } },
      { text: 'Mit ihm reden', gut: { text: 'Er zeigt dir ein Foto von einer Kuh. Sie heißt Gloria. Zwei Tage später wird er verlegt. Niemand sagt, wohin.', wirkung: { stimmung: -2, ansehen: 1 } } },
      { text: 'Umdrehen', gut: { text: 'Er hebt kurz die Hand. Es sieht aus wie ein Gruß. Vielleicht war es auch ein Befehl.', wirkung: {} } },
    ],
  },
  {
    id: 'akte_verkaeuflich', titel: 'Tamm räumt auf', bild: 'polizist', gewicht: 4, bedingung: { abFahndung: 35, abVermoegen: 4000 },
    text: 'Kommissarin Tamm bestellt dich in ein Café, in dem alle Uhren falsch gehen. Auf dem Tisch liegt deine Akte. Sie ist dick geworden. „Papier brennt gut“, sagt sie. „Aber der Ofen will gefüttert werden. Und ich gehe in zwei Jahren in Pension.“',
    wahl: [
      { text: 'Den Ofen füttern', kosten: { anteil: 0.15, min: 500, max: 25000 }, gut: { text: 'Es raucht, es knistert. Sie legt die Büroklammer obenauf, aus Sentimentalität. Du fragst nicht, ob es die einzige Akte war. Das hättest du tun sollen.', wirkung: { fahndung: -30 }, folge: { id: 'tamm_kopie', nachTagen: 6 } } },
      { text: 'Handeln', chance: 0.5,
        gut: { text: 'Für ein Drittel verbrennt sie die ersten vierzig Seiten. „Der Rest liest sich ohne Anfang sowieso schlecht.“', wirkung: { fahndung: -15, geld: { anteil: -0.05, min: 180, max: 8000 } } },
        schlecht: { text: 'Sie zieht die Akte zurück und bestellt ein zweites Stück Torte. Auf deine Rechnung.', wirkung: { fahndung: 6, geld: -15 } } },
      { text: 'Aufstehen und gehen', gut: { text: '„Wie Sie meinen“, ruft sie dir nach. „Ich lese abends sehr gern.“', wirkung: { fahndung: 4 } } },
    ],
  },
  {
    id: 'tamm_kopie', titel: 'Durchschlag', bild: 'polizist', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Es gibt eine Kopie. Natürlich gibt es eine Kopie. Tamm ist es sehr unangenehm, sagt sie, aber der Kollege aus dem Archiv habe eine kranke Katze. Eine ausgesprochen teure Katze.',
    wahl: [
      { text: 'Die Katze gesund zahlen', kosten: { anteil: 0.08, min: 300, max: 12000 }, gut: { text: 'Die Kopie kommt per Post, mit Pfotenabdruck. Du verbrennst sie selbst. Man lernt.', wirkung: { fahndung: -6 } } },
      { text: 'Tamm an ihre Pension erinnern', chance: 0.55,
        gut: { text: 'Du nennst ihr drei Daten und drei Summen, aus dem Kopf. Sie wird blass. Der Katze geht es am selben Abend besser.', wirkung: { ruf: 6, fahndung: -4 } },
        schlecht: { text: 'Sie hört höflich zu. „Drohungen protokolliere ich gesondert“, sagt sie.', wirkung: { fahndung: 20 } } },
      { text: 'Nichts zahlen', gut: { text: 'Die Kopie landet dort, wo sie hingehört. Zum ersten Mal in Tamms Laufbahn.', wirkung: { fahndung: 16 } } },
    ],
  },
  {
    id: 'weidenfels_gefallen', titel: 'Ein winziger Gefallen', bild: 'politiker', gewicht: 3, einmal: true, bedingung: { abVermoegen: 15000 },
    text: 'Stadträtin Weidenfels hätte gern, dass ihr Gegenkandidat sein Interesse an der Politik verliert. „Er ist Lehrer. Beliebt. Ehrlich. Es ist zum Verzweifeln.“ Sie rückt ihre Perlen zurecht. „Ihnen fällt doch immer etwas ein.“',
    wahl: [
      { text: 'Ihren Wahlkampf bezahlen, sonst nichts', kosten: { anteil: 0.1, min: 1000, max: 25000 }, gut: { text: 'Ihr Gesicht hängt an jeder Laterne. Der Lehrer hat drei selbst gemalte Plakate. Sie gewinnt knapp, und sie weiß, bei wem sie sich bedanken muss.', wirkung: { gunst: 'politik' }, folge: { id: 'weidenfels_skandal', nachTagen: 7 } } },
      { text: 'Den Lehrer einschüchtern', chance: 0.6,
        gut: { text: 'Er zieht zurück, „aus familiären Gründen“. Seine Schüler stehen am nächsten Morgen schweigend vor dem Rathaus. Frau Weidenfels lässt die Vorhänge zuziehen.', wirkung: { gunst: 'politik', ansehen: -12 }, folge: { id: 'weidenfels_skandal', nachTagen: 5 } },
        schlecht: { text: 'Er geht mit den Drohbriefen zur Zeitung und liest sie im Radio vor. Er hat eine sehr angenehme Stimme.', wirkung: { fahndung: 14, ansehen: -10 } } },
      { text: 'Ablehnen', gut: { text: '„Schade“, sagt sie. „Ich hielt Sie für ehrgeizig.“ Der Lehrer verliert trotzdem. Ehrlich und beliebt reicht hier nicht.', wirkung: { ansehen: 2 } } },
    ],
  },
  {
    id: 'weidenfels_skandal', titel: 'Perlen und Quittungen', bild: 'politiker', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Ein Untersuchungsausschuss interessiert sich für die Wahlkampfkasse von Frau Weidenfels. Sie ruft dich nachts an. „Man wird mich fragen, von wem das Geld war. Ich habe leider ein sehr gutes Gedächtnis. Außer, ich bin entspannt.“',
    wahl: [
      { text: 'Für ihre Entspannung sorgen', kosten: { anteil: 0.12, min: 1000, max: 30000 }, gut: { text: 'Sie erinnert sich vor dem Ausschuss an nichts, nicht einmal an die Wahl. Es ist der Auftritt ihres Lebens.', wirkung: { gunst: 'politik' } } },
      { text: 'Vor ihr aussagen', chance: 0.4,
        gut: { text: 'Du warst schneller. Sie tritt zurück, „um mehr Zeit mit den Perlen zu verbringen“, schreibt das Stadtblatt. Drei Monate später ist sie wieder da.', wirkung: { fahndung: -10, ansehen: 5, ruf: -5 } },
        schlecht: { text: 'Dein Wort gegen ihres. Sie trägt Weiß, du trägst Schweiß.', wirkung: { fahndung: 18 } } },
      { text: 'Auflegen', gut: { text: 'Sie nennt vor dem Ausschuss deinen Namen. Sie buchstabiert ihn sogar.', wirkung: { fahndung: 15, ansehen: -3 } } },
    ],
  },

  // ---------- Hinter dem Regen ----------
  {
    id: 'dorfaelteste', titel: 'Der Brunnen', bild: 'passant_g', gewicht: 5, einmal: true, bedingung: { abWeg: 'flugzeug', mindArt: 'arbeiter' },
    text: 'Aus dem Dorf neben der Plantage kommt eine Nachricht. Das Wasser im Brunnen schmeckt seit Wochen nach Metall. Die Alte, die nie lächelt, hat dir eine Flasche davon geschickt. Kein Brief, nur die Flasche.',
    wahl: [
      { text: 'Einen neuen Brunnen bohren lassen', kosten: { anteil: 0.08, min: 500, max: 12000 }, gut: { text: 'Klares Wasser, vierzig Meter tief. Die Alte trinkt den ersten Becher und schaut dich dabei an. Sie lächelt immer noch nicht. Aber sie schüttet auch nichts weg.', wirkung: { ansehen: 8, loyalitaet: 0.3 } } },
      { text: 'Weiter oben arbeiten lassen, weg vom Fluss', gut: { text: 'Es dauert länger und bringt weniger. Im Dorf kocht man das Wasser jetzt nur noch zur Sicherheit.', wirkung: { ware: { anteil: -0.1, min: 10, max: 300 }, ansehen: 4 } } },
      { text: 'Die Flasche wegstellen', gut: { text: 'Sie steht auf deinem Fensterbrett. Nach ein paar Tagen setzt sich unten etwas ab. Du stellst sie in den Schrank.', wirkung: { loyalitaet: -0.4, stimmung: -8 } } },
    ],
  },
  {
    id: 'arbeiter_streik', titel: 'Niemand steht auf', bild: 'arbeiter_a', gewicht: 4, bedingung: { mindArt: 'arbeiter' },
    text: 'Deine Arbeiter sitzen im Schatten und stehen nicht auf. {person} spricht für alle: „Drei Dinge. Mehr Lohn, ein Arzt, und keiner schießt mehr über unsere Köpfe, um uns zu wecken.“',
    wahl: [
      { text: 'Alle drei Dinge', kosten: { anteil: 0.08, min: 250, max: 9000 }, gut: { text: 'Am Nachmittag wird gearbeitet und sogar gesungen. Der Arzt ist jung und fragt, was hier eigentlich angebaut wird. Man sagt ihm: Bananen.', wirkung: { loyalitaet: 0.6, stimmung: 12 } } },
      { text: 'Nur mehr Lohn', kosten: { anteil: 0.04, min: 120, max: 4000 }, gut: { text: 'Sie beraten sich und stehen langsam auf. {person} bleibt am längsten sitzen und sieht dich an, bis du wegschaust.', wirkung: { loyalitaet: 0.1, stimmung: 2 } } },
      { text: 'Aussitzen', chance: 0.4,
        gut: { text: 'Nach zwei Tagen haben sie Hunger und fangen wieder an. So einfach ist das. So schlimm ist das.', wirkung: { loyalitaet: -0.4, ware: { anteil: -0.05, min: 5, max: 150 } } },
        schlecht: { text: 'Am dritten Morgen ist der Schatten leer. {person} hat die Werkzeuge ordentlich in eine Reihe gelegt.', wirkung: { verlierePerson: true, loyalitaet: -0.4, ware: { anteil: -0.15, min: 15, max: 500 } } } },
    ],
  },
  {
    id: 'oberst_geburtstag', titel: 'Der Oberst wird sechzig', bild: 'soldat', gewicht: 3, bedingung: { abWeg: 'flugzeug', abVermoegen: 15000 },
    text: 'Der Oberst feiert Geburtstag und hat Einladungen verschickt. Mit Wunschzettel. Punkt eins ist eine goldene Uhr, Punkt zwei bis neun auch.',
    wahl: [
      { text: 'Punkt eins erfüllen', kosten: { anteil: 0.08, min: 800, max: 15000 }, gut: { text: 'Er legt sie an, neben die beiden anderen. „Drei Zeitzonen“, sagt er. Alle drei gehen gleich.', wirkung: { gunst: 'militaer' } } },
      { text: 'Etwas Persönliches schenken', kosten: 40, chance: 0.45,
        gut: { text: 'Einen selbst gebackenen Kuchen. Er ist den Tränen nahe. Niemand hat ihm je etwas geschenkt, das man nicht weiterverkaufen kann.', wirkung: { gunst: 'militaer', ruf: 4 } },
        schlecht: { text: 'Er sucht im Kuchen eine halbe Stunde lang nach der Uhr.', wirkung: { ruf: -3, fahndung: 4 } } },
      { text: 'Absagen, wegen Krankheit', gut: { text: 'Er schickt einen Militärarzt vorbei. Der findet dich kerngesund und trägt das ein.', wirkung: { fahndung: 5 } } },
    ],
  },

  // ---------- Oben: was Erfolg kostet ----------
  {
    id: 'eisverkaeufer', titel: 'Der alte König', bild: 'passant_f', gewicht: 3, einmal: true, bedingung: { abVermoegen: 30000, viertel: 'strand' },
    text: 'Der Eisverkäufer am Strand gibt dir eine Kugel zu viel. „Vor zwanzig Jahren hat mir das alles gehört“, sagt er. „Bis da drüben. Ich hatte vierzig Leute, und keiner davon war auf der Beerdigung meiner Frau.“ Er wischt den Tresen. „Zitrone ist heute gut.“',
    wahl: [
      { text: 'Fragen, wie er rausgekommen ist', gut: { text: '„Ich hab alles verloren“, sagt er. „Das ist der einzige Ausgang. Man kann höchstens aussuchen, wie schnell.“', wirkung: { stimmung: -2, ruf: 2 } } },
      { text: 'Fragen, was er anders machen würde', gut: { text: 'Er überlegt, während drei Kugeln schmelzen. „Früher heimgehen“, sagt er. Am Abend isst du zum ersten Mal seit Wochen wieder mit deiner Mutter.', wirkung: { loyalitaet: 0.2, stimmung: 3 } } },
      { text: 'Ihm die Bude abkaufen wollen', gut: { text: 'Er lacht so sehr, dass er sich setzen muss. „Siehst du“, sagt er. „So fängt es an.“', wirkung: { ansehen: 1 } } },
    ],
  },
  {
    id: 'der_film', titel: 'Nach einer wahren Begebenheit', bild: 'passant_a', gewicht: 2, einmal: true, bedingung: { abVermoegen: 40000 },
    text: 'Eine Filmproduzentin möchte dein Leben verfilmen. „Aufstieg, Fall, das volle Programm.“ „Welcher Fall?“, fragst du. Sie blättert im Drehbuch. „Seite neunzig“, sagt sie freundlich.',
    wahl: [
      { text: 'Zusagen und mitreden', chance: 0.5,
        gut: { text: 'Im Film bist du größer, lustiger und unschuldig. Die Stadt pfeift wochenlang die Titelmelodie.', wirkung: { bank: { anteil: 0.03, min: 1000, max: 15000 }, ansehen: 6, ruf: 8 } },
        schlecht: { text: 'Die Staatsanwaltschaft sieht den Film dreimal. Sie macht sich Notizen, besonders im zweiten Akt.', wirkung: { fahndung: 16, ruf: 8 } } },
      { text: 'Seite neunzig streichen lassen', kosten: { anteil: 0.03, min: 800, max: 10000 }, gut: { text: 'Jetzt hört der Film mitten im Satz auf. Die Kritik nennt das mutig.', wirkung: { ruf: 4 } } },
      { text: 'Ablehnen', gut: { text: '„Dann nehmen wir den Prinz“, sagt sie. Du ärgerst dich zwei Tage lang. Das sagt mehr über dich als der Film.', wirkung: {} } },
    ],
  },
  {
    id: 'strassenname', titel: 'Eine Straße mit deinem Namen', bild: 'politiker', gewicht: 2, einmal: true, bedingung: { abVermoegen: 60000, abAnsehen: 45 },
    text: 'Die Stadt will eine Straße nach dir benennen. Zur Auswahl steht die, in der du aufgewachsen bist. Dort wohnt noch die Mutter von einem, der für dich gelaufen ist. Er läuft nicht mehr.',
    wahl: [
      { text: 'Annehmen', gut: { text: 'Band, Schere, Applaus. In der zweiten Reihe steht die Mutter und klatscht nicht. Auf ihrer Post steht ab morgen dein Name.', wirkung: { ansehen: 5, ruf: 12, stimmung: -4 } } },
      { text: 'Vorschlagen, sie nach ihrem Sohn zu benennen', gut: { text: 'Im Ausschuss fragt man, wer das gewesen sei. Du erzählst es ihnen. Danach stimmt keiner dagegen. Sie putzt das Schild jeden Samstag.', wirkung: { ansehen: 10, loyalitaet: 0.4 } } },
      { text: 'Ablehnen', gut: { text: 'Sie heißt jetzt Tulpenweg. Blumen Rossi bekommt Glückwünsche.', wirkung: { ansehen: 1 } } },
    ],
  },
  {
    id: 'altes_foto', titel: 'Sommer 1971', bild: 'passant_c', gewicht: 3, einmal: true, bedingung: { abVermoegen: 25000, abTag: 10 },
    text: 'Beim Umräumen fällt dir ein Foto in die Hände. Fünf aus der Straße, sonnenverbrannt, ein Ball. Du zählst nach. Einer schweißt, einer sitzt, einer ist weggezogen, einer liegt auf dem Hügel. Und einer hält das Foto.',
    wahl: [
      { text: 'Den, der sitzt, besuchen', gut: { text: 'Eine Glasscheibe, zwei Hörer. Ihr redet vierzig Minuten über Fußball. „Komm nicht wieder“, sagt er am Ende. „Das war zu schön.“', wirkung: { fahndung: 2, stimmung: 4 } } },
      { text: 'Der Familie auf dem Hügel Blumen bringen', kosten: 30, gut: { text: 'Echte, nicht von Rossi. Am Grab liegen schon frische. Jemand kommt also noch. Du bist erleichtert und beschämt, in dieser Reihenfolge.', wirkung: { ansehen: 3 } } },
      { text: 'Das Foto zurücklegen', gut: { text: 'Mit der Bildseite nach unten. Du weißt genau, in welcher Schublade.', wirkung: { stimmung: -3 } } },
    ],
  },
  {
    id: 'attentat', titel: 'Der Stuhl am Fenster', bild: 'kaempfer_a', gewicht: 3, bedingung: { abVermoegen: 35000, mindArt: 'kaempfer' },
    text: 'Du stehst auf, um Salz zu holen. Hinter dir zerspringt das Fenster, und im Polster deines Stuhls ist ein Loch. {person} hat dich zu Boden gerissen und zittert am ganzen Körper. Die Suppe hätte wirklich Salz gebraucht.',
    wahl: [
      { text: '{person} danken, richtig', kosten: { anteil: 0.05, min: 300, max: 8000 }, gut: { text: '„War Reflex“, sagt {person}. Ihr sitzt lange auf dem Küchenboden, zwischen den Scherben, und keiner will zuerst aufstehen.', wirkung: { loyalitaet: 0.5, stimmung: 5 } } },
      { text: 'Den Schützen jagen', chance: 0.45,
        gut: { text: 'Auf dem Dach gegenüber kauert ein Mann, der aussieht, als hätte er so etwas noch nie gemacht. Er wirft die Waffe weg und hebt die Hände. Du lässt ihn laufen. Er läuft sehr schnell.', wirkung: { ruf: 8, ansehen: 3 } },
        schlecht: { text: 'Auf dem Dach liegen nur Zigaretten. Vierzehn Stück. Er hat lange gewartet.', wirkung: { stimmung: -6, fahndung: 3 } } },
      { text: 'Nie wieder am Fenster sitzen', gut: { text: 'Du isst jetzt im Flur, zwischen zwei Mänteln. Es ist das Haus mit dem besten Meerblick der Stadt.', wirkung: { stimmung: -4 } } },
    ],
  },
  {
    id: 'witwen', titel: 'Fünf Frauen auf der Treppe', bild: 'passant_e', gewicht: 4, einmal: true, bedingung: { abVermoegen: 25000, mindTote: 3 },
    text: 'Fünf Frauen sitzen auf der Treppe vor deinem Haus. Sie haben Stühle dabei, Strickzeug und Fotos. Sie rufen nichts, sie wollen nichts. Eine sagt: „Wir sitzen nur. Damit Sie wissen, wer fehlt.“',
    wahl: [
      { text: 'Dich zu ihnen setzen', gut: { text: 'Man macht dir Platz, ohne dich anzusehen. Jede sagt einen Namen und eine Sache: konnte pfeifen, mochte keinen Regen, hat nie die Tür zugemacht. Es dauert bis zum Abend.', wirkung: { ansehen: 6, stimmung: -6, fahndung: 3 } } },
      { text: 'Einen Fonds für die Familien gründen', kosten: { anteil: 0.12, min: 1500, max: 40000 }, zahlart: 'bank', gut: { text: 'Vier nehmen es, der Kinder wegen. Die fünfte strickt weiter. „Ich nehme nichts“, sagt sie. „Aber ich komme morgen wieder.“', wirkung: { ansehen: 9 } } },
      { text: 'Den Hintereingang benutzen', gut: { text: 'Sie sitzen neun Tage dort. Du kennst jetzt jede Stufe der Hintertreppe. Am zehnten Tag liegt auf der Vordertreppe ein Schal, fertig gestrickt. In deiner Größe.', wirkung: { ansehen: -7, stimmung: -5 } } },
    ],
  },
  {
    id: 'aufhoeren', titel: 'Ein Haus im Norden', bild: 'passant_h', gewicht: 2, einmal: true, bedingung: { abVermoegen: 80000 },
    text: 'Ein Makler zeigt dir Bilder: ein Haus am See, kein Nachbar, ein Steg. „Neuer Name inklusive. Sie müssten nur alles stehen und liegen lassen.“ Du hältst das Bild vom Steg länger als die anderen.',
    wahl: [
      { text: 'Das Haus kaufen, für später', kosten: { anteil: 0.15, min: 8000, max: 80000 }, zahlart: 'bank', gut: { text: 'Der Schlüssel hängt jetzt neben der Tür. Alle, die ihn sehen, fragen, wofür der ist. „Für später“, sagst du. Er setzt Staub an.', wirkung: { loyalitaet: -0.1, stimmung: 6, ansehen: 2 } } },
      { text: 'Ablehnen', gut: { text: '„Das sagen alle“, meint der Makler und klappt die Mappe zu. „Es kommen auch alle wieder. Meistens rufen dann die Anwälte an.“', wirkung: { ruf: 4 } } },
      { text: 'Deiner Mutter das Bild zeigen', gut: { text: 'Sie setzt die Brille auf. „Schön“, sagt sie. „Würdest du da hinziehen?“ Du sagst ja. Sie nimmt die Brille wieder ab. „Früher konntest du besser lügen.“', wirkung: { stimmung: -2, ansehen: 1 } } },
    ],
  },

  // ---------- Gedächtnis: Was du getan hast, kommt wieder ----------
  {
    id: 'zeuge_in_uniform', titel: 'Neue Uniform, altes Gesicht', bild: 'polizist', bildVonPerson: true, gewicht: 8, bedingung: { erinnerung: { art: 'zeuge', nachTagen: 5 } },
    text: 'Die Uniform ist so neu, dass sie noch knistert. Darin steckt {person}. Ihr habt euch schon einmal gesehen, {damals}. „Man hat mich beim Einstellungsgespräch gefragt, warum ich zur Polizei will“, sagt {person}. „Ich hab von Ihnen erzählt. Ohne Namen.“',
    wahl: [
      { text: 'Fragen, warum ohne Namen', chance: 0.6,
        gut: { text: '„Weil ich Angst hatte. Ich wollte nie wieder welche haben.“ {person} rückt die Mütze gerade. „Klappt noch nicht ganz.“ Dann geht jeder in seine Richtung.', wirkung: { stimmung: -2, wort: 2 } },
        schlecht: { text: '„Den Namen hebe ich mir auf“, sagt {person}. „Für den Tag, an dem mir jemand zuhört.“', wirkung: { fahndung: 10 } } },
      { text: 'Geld anbieten', kosten: { anteil: 0.08, min: 200, max: 6000 }, chance: 0.3,
        gut: { text: 'Die Hand zuckt, dann nimmt sie. Die Uniform knistert dabei. Du hast gerade etwas kaputt gemacht, das noch ganz neu war.', wirkung: { fahndung: -8, furcht: 3 } },
        schlecht: { text: '{person} sieht das Geld an, dann dich. „Danke“, sagt {person}. „Ich hatte gestern überlegt, ob ich hier richtig bin.“', wirkung: { fahndung: 14 } } },
      { text: 'Grüßen und weitergehen', gut: { text: 'Hinter dir klickt ein Kugelschreiber. Vielleicht nur so.', wirkung: { fahndung: 3 } } },
    ],
  },
  {
    id: 'zeuge_umweg', titel: 'Die andere Straßenseite', bild: 'passant_f', bildVonPerson: true, gewicht: 6, bedingung: { erinnerung: { art: 'zeuge', nachTagen: 3 } },
    text: 'Seit damals, {damals}, wechselt {person} die Straßenseite, wenn du kommst. Heute ist drüben Baustelle. Ihr steht euch gegenüber, auf einem Brett über einer Grube, und einer muss zurück.',
    wahl: [
      { text: 'Zurückgehen und Platz machen', gut: { text: '{person} geht vorbei, so schnell es das Brett erlaubt. Am anderen Ende kommt ein sehr leises „Danke“. Am nächsten Tag seht ihr euch auf derselben Seite.', wirkung: { ansehen: 3, fairness: 3 } } },
      { text: '„Sie müssen keine Angst haben.“', gut: { text: '„Doch“, sagt {person}. Mehr nicht. Es klingt nicht einmal böse. Es klingt wie eine Uhrzeit.', wirkung: { stimmung: -3 } } },
      { text: 'Stehen bleiben, bis {person} umdreht', gut: { text: '{person} dreht um. Zwei Bauarbeiter haben zugesehen und schaufeln jetzt sehr gründlich.', wirkung: { furcht: 4, ansehen: -4 } } },
    ],
  },
  {
    id: 'entlassen_kneipe', titel: 'Eigene Theke', bild: 'passant_h', bildVonPerson: true, gewicht: 6, bedingung: { erinnerung: { art: 'entlassen', nachTagen: 6 } },
    text: 'Über der Tür hängt ein frisch gemaltes Schild, drinnen riecht es nach Farbe. Hinter der Theke steht {person}. Zuletzt habt ihr euch gesehen, {damals}. „Das Beste, was mir passiert ist“, sagt {person} und stellt dir ein Glas hin. „Wütend bin ich trotzdem. Meistens vormittags.“',
    wahl: [
      { text: 'Eine Runde für alle', kosten: { anteil: 0.02, min: 50, max: 800 }, gut: { text: 'Es sind nur sechs Gäste, aber sie singen wie sechzig. {person} schreibt dir trotzdem einen Bierdeckel. „Hier bist du Kundschaft“, steht darauf.', wirkung: { ansehen: 3, fairness: 3 } } },
      { text: 'Dich entschuldigen', gut: { text: '{person} poliert ein Glas, das längst sauber ist. „Das hat noch keiner gemacht, bei dem ich gegangen bin.“ Das zweite Glas geht aufs Haus.', wirkung: { fairness: 5, stimmung: 3 } } },
      { text: 'Vorschlagen, dass die Kneipe Schutz braucht', gut: { text: 'Das Lächeln geht aus wie eine Lampe. Der Umschlag kommt pünktlich, jeden Monat. Das Schild über der Tür wird nie wieder gestrichen.', wirkung: { geld: { anteil: 0.04, min: 120, max: 2000 }, furcht: 5, fairness: -6, ansehen: -4 } } },
    ],
  },
  {
    id: 'entlassen_zurueck', titel: 'Noch einmal von vorn', bild: 'laeufer_a', bildVonPerson: true, gewicht: 6, bedingung: { erinnerung: { art: 'entlassen', nachTagen: 4 } },
    text: '{person} wartet im Regen vor deiner Tür, ohne zu klopfen. Seit damals, {damals}, gab es drei Jobs und keine Wohnung. „Ich frag nicht nach dem alten Lohn“, sagt {person}. „Ich frag nur, ob du dich noch an meinen Namen erinnerst.“',
    wahl: [
      { text: 'Hereinbitten und wieder einstellen', chance: 0.75,
        gut: { text: 'Du sagst den Namen. {person} zieht die nassen Schuhe aus und fragt, wo der Besen steht. Er steht noch am selben Platz.', wirkung: { figur: 'laeufer', figurIstPerson: true, fairness: 4 } },
        schlecht: { text: '{person} bleibt eine Woche und ist dann weg, mit der Portokasse. Auf dem Tisch liegt ein Zettel: „Jetzt sind wir quitt.“', wirkung: { geld: { anteil: -0.06, min: 60, max: 2000 } } } },
      { text: 'Geld für ein Zimmer geben', kosten: { anteil: 0.03, min: 60, max: 600 }, gut: { text: '{person} zählt es nicht. Im Frühling siehst du an der Fähre jemanden winken und winkst zurück, bevor du weißt, wem.', wirkung: { fairness: 4, ansehen: 2 } } },
      { text: 'Durch die Tür sagen, dass keiner da ist', gut: { text: '„Gut“, sagt {person} draußen. „Dann sag keinem schöne Grüße.“', wirkung: { fairness: -4, stimmung: -3 } } },
    ],
  },
  {
    id: 'betrogen_schalter', titel: 'Schalter drei', bild: 'passant_a', bildVonPerson: true, gewicht: 6, bedingung: { erinnerung: { art: 'betrogen', nachTagen: 5 } },
    text: 'Am Bankschalter sitzt {person} und stempelt deine Papiere. Langsam. Beide wisst ihr noch, wie es war, {damals}. „Hier fehlt eine Unterschrift“, sagt {person}. „Und hier. Und dann fehlt noch das, was mir gehört.“',
    wahl: [
      { text: 'Alles zurückzahlen, mit Aufschlag', kosten: { anteil: 0.08, min: 150, max: 5000 }, zahlart: 'bank', gut: { text: 'Der Stempel fällt wie ein Hammer. „Erledigt“, sagt {person}. Draußen merkst du, dass man dir sogar die Gebühr erlassen hat.', wirkung: { bonitaet: 8, wort: 5, fairness: 3 } } },
      { text: 'So tun, als wäre es eine Verwechslung', gut: { text: '„Natürlich“, sagt {person} und lächelt. Deine nächsten Papiere gehen leider verloren. Die übernächsten auch.', wirkung: { bonitaet: -8, wort: -4 } } },
      { text: 'Mit der Filialleitung drohen', chance: 0.4,
        gut: { text: 'Die Filialleitung kommt, hört zu und entschuldigt sich bei dir. {person} stempelt weiter, mit einem Gesicht wie eine verschlossene Tür.', wirkung: { furcht: 3, fairness: -4 } },
        schlecht: { text: '„Gern“, sagt {person} und steht auf. „Die Filialleitung bin ich.“', wirkung: { bonitaet: -12 } } },
    ],
  },
  {
    id: 'betrogen_plan', titel: 'Ein gutes Geschäft, zu gut', bild: 'haendler', bildVonPerson: true, gewicht: 6, bedingung: { erinnerung: { art: 'betrogen', nachTagen: 4 } },
    text: '{person} bietet dir Ware an, halber Preis, sofort. Dabei seid ihr nicht im Guten auseinandergegangen, {damals}. „Geschäft ist Geschäft“, sagt {person} und schaut kurz zur Uhr.',
    wahl: [
      { text: 'Kaufen', kosten: { anteil: 0.1, min: 150, max: 5000 }, chance: 0.4,
        gut: { text: 'Alles da, alles in Ordnung. „Ich wollte wissen, ob du dich traust“, sagt {person}. „Und du wolltest wissen, ob ich so bin wie du.“', wirkung: { ware: { anteil: 0.2, min: 20, max: 200 }, wort: 3 } },
        schlecht: { text: 'In den Kisten liegen Steine, sauber in Zeitungspapier gewickelt. In jeder Zeitung ist dieselbe Seite aufgeschlagen: das Datum von damals.', wirkung: { stimmung: 2, ruf: -3 } } },
      { text: 'Stattdessen die alte Schuld begleichen', kosten: { anteil: 0.06, min: 100, max: 3000 }, gut: { text: '{person} steckt das Geld ein und schiebt mit dem Fuß die Kisten weg. „Die hättest du nicht haben wollen“, sagt {person}.', wirkung: { wort: 6, fairness: 3 } } },
      { text: 'Ablehnen', gut: { text: '„Schade“, sagt {person}. „Du hast also dazugelernt.“ Die Kisten klappern beim Wegtragen. Schnee klappert nicht.', wirkung: {} } },
    ],
  },
  {
    id: 'geholfen_hintertuer', titel: 'Hier entlang', bild: 'passant_c', bildVonPerson: true, gewicht: 7, bedingung: { erinnerung: { art: 'geholfen', nachTagen: 3 }, abFahndung: 10 },
    text: 'Zwei Streifen, eine Sackgasse, und du mittendrin. Da geht eine Kellertür auf, und {person} winkt. Du kennst das Gesicht von damals, {damals}. „Ich frag nichts“, sagt {person}. „Sie haben auch nicht gefragt.“',
    wahl: [
      { text: 'Hineingehen', gut: { text: 'Du sitzt zwei Stunden zwischen Einmachgläsern und hörst oben Stiefel. „Nur ich und die Birnen“, sagt {person} zu jemandem. Dann ist es still.', wirkung: { fahndung: -8, stimmung: 3 } } },
      { text: 'Ablehnen, um niemanden hineinzuziehen', chance: 0.55,
        gut: { text: 'Du kletterst über die Mauer und reißt dir die Hose auf. Hinter dir geht die Kellertür leise zu. So ist es besser, für beide.', wirkung: { fairness: 5, geld: -30 } },
        schlecht: { text: 'Die Mauer ist höher, als sie aussah. Oben wartet schon jemand mit Taschenlampe. {person} hat nie eine Tür geöffnet, sagst du später. Dreimal.', wirkung: { fahndung: 8, fairness: 6, ansehen: 3 } } },
    ],
  },
  {
    id: 'geholfen_lohn', titel: 'Ein Korb mit einem Tuch darüber', bild: 'passant_g', bildVonPerson: true, gewicht: 5, bedingung: { erinnerung: { art: 'geholfen', nachTagen: 4 } },
    text: '{person} stellt einen Korb auf deine Schwelle. Eier, Brot, ein Glas Honig. Es ist der Dank für damals, {damals}. „Meine Familie wollte wissen, wer das war“, sagt {person}. „Ich hab gesagt: ein guter Mensch. Stimmt doch?“',
    wahl: [
      { text: '„Ja.“', gut: { text: '{person} nickt zufrieden und geht. Du isst den Honig drei Tage lang nicht. Dann doch. Er ist sehr gut, und das macht es nicht leichter.', wirkung: { ansehen: 4, stimmung: 2 } } },
      { text: '„An dem Tag schon.“', gut: { text: '{person} denkt nach. „Mehr als einen Tag am Stück schafft wohl keiner“, sagt {person}. Seitdem steht jeden Monat ein Korb da.', wirkung: { ansehen: 3, fairness: 4, stimmung: 3 } } },
      { text: 'Den Korb zurückgeben', gut: { text: '{person} nimmt ihn langsam wieder hoch. Du hast es gut gemeint. An dem Rücken, der sich entfernt, sieht man das nicht.', wirkung: { ansehen: -2 } } },
    ],
  },
  {
    id: 'geholfen_noch_einmal', titel: 'Zum zweiten Mal', bild: 'passant_d', bildVonPerson: true, gewicht: 5, bedingung: { erinnerung: { art: 'geholfen', nachTagen: 5 } },
    text: '{person} braucht wieder Hilfe. Dieselbe Hilfe wie damals, {damals}. Derselbe Blick, derselbe Satz: „Nur dieses eine Mal.“ Du bist nicht sicher, ob du ein Mensch bist oder ein Automat.',
    wahl: [
      { text: 'Noch einmal helfen', kosten: { anteil: 0.04, min: 80, max: 1200 }, chance: 0.5,
        gut: { text: 'Diesmal hält es. Ein halbes Jahr später bezahlt {person} dir ein Bier und zeigt dabei die ganze Zeit auf den Ehering.', wirkung: { fairness: 5, ansehen: 3 } },
        schlecht: { text: 'Du siehst {person} am selben Abend am Spieltisch. {person} sieht dich auch. Einer von euch schaut weg, und es bist du.', wirkung: { fairness: 2, stimmung: -3 } } },
      { text: 'Arbeit statt Geld anbieten', chance: 0.6,
        gut: { text: '{person} schluckt, nickt und kommt am Montag. Pünktlich. Du hattest gewettet, dass nicht. Gegen dich selbst.', wirkung: { figur: 'arbeiter', figurIstPerson: true, fairness: 3 } },
        schlecht: { text: '„Arbeit?“, fragt {person}, als hättest du etwas Unanständiges gesagt.', wirkung: {} } },
      { text: '„Einmal war einmal.“', gut: { text: '{person} hebt die Hände. „Versuchen darf man’s.“ An der Ecke versucht es {person} schon beim Nächsten.', wirkung: { fairness: -1 } } },
    ],
  },
  {
    id: 'verraten_brief', titel: 'Ohne Absender', bild: 'laeufer_a', bildVonPerson: true, gewicht: 6, bedingung: { erinnerung: { art: 'verraten', nachTagen: 5 } },
    text: 'Ein Brief von {person}. Vier Seiten, drei davon durchgestrichen. Übrig ist ein Absatz über damals, {damals}. „Du hast nie gefragt, warum. Ich hätte es dir gesagt. Ich hatte sogar gehofft, dass du fragst.“ Unten steht eine Adresse.',
    wahl: [
      { text: 'Hinfahren und fragen', gut: { text: 'Ihr sitzt auf einer Treppe. Der Grund ist klein und traurig und hat mit einer Miete zu tun. Du hättest sie an einem Nachmittag verdient. Du verzeihst nicht. Aber du verstehst es, und das ist lästiger.', wirkung: { stimmung: 2, fairness: 4 } } },
      { text: 'Die Adresse deinen Leuten geben', gut: { text: 'Sie kommen spät zurück und reden über Fußball. Du fragst nicht. Den Brief findest du beim Umzug wieder, die drei durchgestrichenen Seiten kann man gegen das Licht lesen.', wirkung: { furcht: 6, fairness: -5, stimmung: -5 } } },
      { text: 'Verbrennen', gut: { text: 'Die Adresse brennt zuletzt. Du kannst sie trotzdem auswendig.', wirkung: {} } },
    ],
  },
  {
    id: 'verraten_krank', titel: 'Besuchszeit bis acht', bild: 'passant_f', bildVonPerson: true, gewicht: 5, bedingung: { erinnerung: { art: 'verraten', nachTagen: 7 } },
    text: 'Die Klinik ruft an. {person} liegt dort, und auf dem Formular steht bei „Angehörige“ dein Name. Ausgerechnet. Nach allem, was war, {damals}.',
    wahl: [
      { text: 'Hingehen', gut: { text: '„Ich wusste keinen anderen“, sagt {person}. Ihr spielt Karten, bis die Schwester das Licht ausmacht. {person} schummelt. Du sagst nichts, diesmal ist es ja nur Karten.', wirkung: { stimmung: 4, fairness: 5 } } },
      { text: 'Die Rechnung zahlen, nicht hingehen', kosten: { anteil: 0.05, min: 120, max: 3000 }, zahlart: 'bank', gut: { text: 'Man fragt dich am Telefon, was man ausrichten soll. Dir fällt lange nichts ein. „Gute Besserung“, sagst du dann, wie auf einer Karte.', wirkung: { fairness: 3 } } },
      { text: 'Sagen, man habe sich verwählt', gut: { text: '„Entschuldigen Sie“, sagt die Stimme. „Wir versuchen es weiter.“ Unter deinem Namen steht dort keine zweite Nummer.', wirkung: { stimmung: -5 } } },
    ],
  },
  {
    id: 'umgekommen_teller', titel: 'Ein Teller zu viel', bild: 'passant_e', gewicht: 7, bedingung: { erinnerung: { art: 'umgekommen', nachTagen: 5 } },
    text: 'Im Lokal am Markt deckt die Wirtin einen Tisch für einen Gast, der nicht kommt. Es wäre heute ein Geburtstag. {person} hat die ganze Familie eingeladen, zum ersten Mal seit damals, {damals}. Du weißt mehr darüber als alle hier. „Setzen Sie sich doch dazu“, sagt die Wirtin.',
    wahl: [
      { text: 'Dich hinsetzen und zuhören', gut: { text: '{person} erzählt von früher: von der schlechten Singstimme, vom guten Eintopf. Alle lachen, du auch, und dann merkst du, worüber. Du isst auf. Alles andere wäre aufgefallen.', wirkung: { stimmung: -6, ansehen: 2 } } },
      { text: 'Sagen, was du weißt', chance: 0.5,
        gut: { text: 'Keiner schreit. Die Wirtin nimmt den Teller weg, wäscht ihn ab und stellt ihn in den Schrank. „Jetzt weiß ich wenigstens, wie viele ich decken muss“, sagt sie.', wirkung: { stimmung: -3, wort: 5, fahndung: 6 } },
        schlecht: { text: 'Es wird so leise, dass man die Straßenbahn hört. Es gibt hier keine Straßenbahn. Jemand hat draußen schon das Auto der Polizei gehört.', wirkung: { fahndung: 18, ansehen: -4 } } },
      { text: 'Die Rechnung für alle zahlen und gehen', kosten: { anteil: 0.03, min: 80, max: 800 }, gut: { text: 'Man fragt sich, wer das war. Jemand sagt, bestimmt ein alter Freund. So wird es jetzt erzählt, und du kannst es nie wieder richtigstellen.', wirkung: { stimmung: -4 } } },
    ],
  },
  {
    id: 'umgekommen_name', titel: 'Der Name auf der Liste', bild: 'passant_b', gewicht: 5, bedingung: { erinnerung: { art: 'umgekommen', nachTagen: 4 }, mindLeute: 2 },
    text: 'Ein junger Mann will bei dir anfangen. Stark, höflich, gute Augen. „{person} und ich sind verwandt“, sagt er, und da kennst du den Nachnamen. Er weiß offenbar nicht, vor wem er steht. Er weiß nicht, wo du warst, {damals}.',
    wahl: [
      { text: 'Einstellen und schweigen', gut: { text: 'Er ist gut. Er ist der Beste, den du seit Langem hattest. Jedes Mal, wenn er „danke“ sagt, zählst du innerlich bis zehn.', wirkung: { figur: 'kaempfer', stimmung: -3 } } },
      { text: 'Ihm eine Stelle woanders besorgen', kosten: { anteil: 0.03, min: 80, max: 1000 }, gut: { text: 'Eine Werkstatt, zwei Städte weiter, ehrlich und langweilig. „Warum tun Sie das für mich?“, fragt er. „Ich kannte mal jemanden, der so hieß“, sagst du.', wirkung: { fairness: 5 } } },
      { text: 'Es ihm sagen', chance: 0.55,
        gut: { text: 'Er steht lange da. „Danke, dass ich es nicht nach einem Jahr erfahren habe“, sagt er. Er gibt dir nicht die Hand. Aber er macht die Tür leise zu.', wirkung: { wort: 6, stimmung: -2 } },
        schlecht: { text: 'Er steht lange da. Dann sagt er: „Ich komme wieder.“ Er sagt es sehr höflich.', wirkung: { ueberfall: true, wort: 3 } } },
    ],
  },
  {
    id: 'brand_wiederaufbau', titel: 'Neue Balken', bild: 'arbeiter_a', gewicht: 6, bedingung: { erinnerung: { art: 'brand', nachTagen: 4 } },
    text: 'Wo es gebrannt hat, wird wieder gebaut. Von Nachbarn, nach Feierabend, mit krummen Nägeln. Es fehlt nur noch das Dach. Alle erinnern sich, wo du warst, {damals}. Sie hören kurz auf zu hämmern, als du kommst.',
    wahl: [
      { text: 'Die Jacke ausziehen und mitbauen', gut: { text: 'Du triffst öfter den Daumen als den Nagel. Gegen Abend zeigt dir jemand, wie man den Hammer hält. Unter dem First haben alle ihre Namen eingeritzt. Einer hat deinen dazugeschrieben, mit Fragezeichen.', wirkung: { ansehen: 7, stimmung: 4, fairness: 4 } } },
      { text: 'Das Dach bezahlen', kosten: { anteil: 0.05, min: 150, max: 4000 }, gut: { text: 'Es ist dicht, bevor der Regen kommt. Man bedankt sich im Chor. Gehämmert wird erst wieder, als du weg bist.', wirkung: { ansehen: 6 } } },
      { text: 'Vorbeifahren', gut: { text: 'Im Rückspiegel fangen sie wieder an. Ohne dich im Takt.', wirkung: { ansehen: -2 } } },
    ],
  },
  {
    id: 'versprechen_faellig', titel: 'Du hast es gesagt', bild: 'passant_h', bildVonPerson: true, gewicht: 8, bedingung: { erinnerung: { art: 'versprechen', nachTagen: 3 } },
    text: '{person} steht da, frisch gekämmt, und wartet auf das, was abgemacht war, {damals}. Du hattest es vergessen. {person} nicht. {person} hat es schon allen erzählt.',
    wahl: [
      { text: 'Halten, auch wenn es wehtut', kosten: { anteil: 0.08, min: 150, max: 5000 }, gut: { text: '{person} strahlt. „Siehst du“, sagt {person} zu jemandem hinter der Ecke, der offenbar dagegen gewettet hat.', wirkung: { wort: 9, ansehen: 3 } } },
      { text: 'Um Aufschub bitten', chance: 0.5,
        gut: { text: '„Nächste Woche“, sagt {person} und schreibt es sich auf die Hand. Mit Uhrzeit. Du zahlst nächste Woche, mit Uhrzeit.', wirkung: { wort: 1, geld: { anteil: -0.05, min: 100, max: 3000 } } },
        schlecht: { text: '„Natürlich“, sagt {person} und kämmt sich die Haare wieder durcheinander.', wirkung: { wort: -5 } } },
      { text: '„Das habe ich nie gesagt.“', gut: { text: '{person} nickt mehrmals. Am Abend kennt man in drei Vierteln den Unterschied zwischen dem, was du sagst, und dem, was du meinst.', wirkung: { wort: -10, ansehen: -3 } } },
    ],
  },
  {
    id: 'versprechen_gegenwert', titel: 'Handschlag', bild: 'haendler', bildVonPerson: true, gewicht: 5, bedingung: { erinnerung: { art: 'versprechen', nachTagen: 6 } },
    text: '{person} hat ein Angebot von der Konkurrenz auf dem Tisch, schriftlich und besser als deins. „Aber wir beide hatten einen Handschlag“, sagt {person}. Du erinnerst dich, wie das war, {damals}. „Gilt der noch? Dann werfe ich das hier weg.“',
    wahl: [
      { text: '„Der gilt.“', gut: { text: '{person} zerreißt das Papier in vier Teile. Du musst nun ein wenig mehr zahlen als geplant und bekommst dafür etwas, das es an der Börse nicht gibt.', wirkung: { wort: 7, geld: { anteil: -0.03, min: 60, max: 1500 }, ware: { anteil: 0.08, min: 10, max: 120 } } } },
      { text: 'Nachverhandeln', chance: 0.45,
        gut: { text: 'Ihr einigt euch in der Mitte. {person} zerreißt das Papier nicht, sondern faltet es zusammen. Man weiß ja nie.', wirkung: { ware: { anteil: 0.1, min: 15, max: 150 }, wort: -2 } },
        schlecht: { text: '„Ach so“, sagt {person}, nimmt das Papier und unterschreibt. Mit deinem Kugelschreiber.', wirkung: { wort: -6 } } },
    ],
  },

  // ---------- Bande: Freunde, Paare, Rivalen, der innere Kreis ----------
  {
    id: 'freunde_ausrede', titel: 'Eine Geschichte, zwei Fassungen', bild: 'dealer_a', gewicht: 5, bedingung: { verhaeltnis: 'freunde' },
    text: '{person} hat eine Schicht geschwänzt. {zweite} sagt, es war der Zahnarzt. {person} sagt, es war eine Beerdigung. Dann schauen sich beide an, und man kann zusehen, wie sie eine Beerdigung beim Zahnarzt erfinden.',
    wahl: [
      { text: 'Lachen und es durchgehen lassen', gut: { text: '„Er hatte ein so schönes Lächeln“, sagt {zweite} mit gesenktem Kopf. Danach arbeiten beide drei Tage lang für vier.', wirkung: { stimmung: 5, fairness: 2 } } },
      { text: 'Nach dem Namen des Zahnarztes fragen', gut: { text: 'Es kommen zwei Namen, gleichzeitig. In Wahrheit war es ein Nachmittag am Strand. Ihr einigt euch auf Überstunden und Sand im Lager.', wirkung: { stimmung: 2, geld: 40 } } },
      { text: 'Beiden den Tag vom Lohn abziehen', gut: { text: 'Beide zahlen, ohne zu murren, und teilen sich mittags ein Brot. So laut hat noch nie jemand vor dir ein Brot geteilt.', wirkung: { geld: 60, stimmung: -5, loyalitaet: -0.1 } } },
    ],
  },
  {
    id: 'freunde_gehen', titel: 'Zu zweit oder gar nicht', bild: 'kaempfer_a', gewicht: 3, bedingung: { verhaeltnis: 'freunde', mindLeute: 5, abTag: 6 },
    text: '{zweite} will aufhören, und {person} kommt gleich mit. „Wir haben zusammen angefangen“, sagt {person}. „Ich weiß gar nicht, wie man allein zur Arbeit geht.“',
    wahl: [
      { text: 'Beiden einen Anteil anbieten', kosten: { anteil: 0.08, min: 200, max: 5000 }, chance: 0.7,
        gut: { text: 'Sie ziehen sich zur Beratung zurück, also zwei Schritte weiter. Dann nicken beide. Gleichzeitig, natürlich.', wirkung: { loyalitaet: 0.3, stimmung: 5 } },
        schlecht: { text: '{zweite} bleibt des Geldes wegen. {person} hat das nicht erwartet und geht allein. Es ist kein schöner Abschied.', wirkung: { verlierePerson: true, stimmung: -6 } } },
      { text: '{person} gehen lassen, {zweite} zum Bleiben überreden', chance: 0.4,
        gut: { text: '{zweite} bleibt und sitzt mittags neben einem leeren Platz. Einmal in der Woche kommt eine Karte. Sie wird am Tisch laut vorgelesen.', wirkung: { verlierePerson: true, stimmung: -2 } },
        schlecht: { text: '„Du hast nicht zugehört“, sagt {zweite}. Von {person} ist da schon nur noch der Schlüssel übrig. {zweite} arbeitet weiter und spricht mit dir nur noch in Zahlen.', wirkung: { verlierePerson: true, loyalitaet: -0.3 } } },
      { text: 'Um eine Woche Bedenkzeit bitten', gut: { text: 'Aus der Woche werden zwei, dann redet keiner mehr davon. Nur beim Feierabend schauen sie manchmal zum Bahnhof.', wirkung: { stimmung: -3 } } },
    ],
  },
  {
    id: 'paar_hochzeit', titel: 'Reis und Alibis', bild: 'passant_c', gewicht: 6, einmal: true, bedingung: { verhaeltnis: 'paar' },
    text: '{person} und {zweite} heiraten. Am Samstag, im Garten der Tante. Du sollst eine Rede halten. „Aber bitte nichts über die Arbeit“, sagt {zweite}. Das streicht deinen Entwurf auf zwei Sätze zusammen.',
    wahl: [
      { text: 'Das Fest bezahlen und reden', kosten: { anteil: 0.06, min: 150, max: 4000 }, gut: { text: 'Du sagst zwei Sätze und meinst sie. Die Tante weint, die halbe Bande weint, und ein Musiker spielt etwas Schnelles, bevor es jemand merkt.', wirkung: { loyalitaet: 0.4, stimmung: 14 } } },
      { text: 'Hingehen und hinten sitzen', gut: { text: 'Beim Tanzen nimmt dich die Tante an der Hand. Sie fragt, was du beruflich machst. „Personal“, sagst du. Das ist nicht einmal gelogen.', wirkung: { stimmung: 8, loyalitaet: 0.1 } } },
      { text: 'Beide am Samstag einteilen', gut: { text: 'Sie heiraten am Dienstag, in der Mittagspause. Es gibt kein Foto, auf dem jemand in die Kamera schaut.', wirkung: { loyalitaet: -0.5, stimmung: -12, fairness: -5 } } },
    ],
  },
  {
    id: 'paar_nachtschicht', titel: 'Eine Bitte unter vier Augen', bild: 'laeufer_a', gewicht: 5, bedingung: { verhaeltnis: 'paar' },
    text: '{person} fängt dich allein ab. „Schick {zweite} nicht mehr nachts raus. Frag mich nicht, ob ich darum bitten darf. Und sag nicht, dass ich gefragt habe.“',
    wahl: [
      { text: 'Zusagen', gut: { text: 'Nach drei Tagen steht {zweite} vor dir: „Traust du mir die Nächte nicht mehr zu?“ Du sagst, es liege am Dienstplan. Es glaubt dir keiner, aber beide schlafen.', wirkung: { loyalitaet: 0.2, geld: { anteil: -0.02, min: 30, max: 500 } } } },
      { text: 'Vorschlagen, dass {person} die Nächte übernimmt', gut: { text: '„Ja“, sagt {person}, noch bevor du fertig bist. Jetzt fängt dich am nächsten Abend {zweite} allein ab. Mit derselben Bitte.', wirkung: { loyalitaet: 0.2, stimmung: -2 } } },
      { text: '„Wer nachts nicht kann, kann auch tags nicht.“', gut: { text: '{person} nickt. Seitdem brennt in einem Fenster Licht, bis die Nachtschicht zurück ist. Man sieht es von deinem Bett aus.', wirkung: { loyalitaet: -0.3, stimmung: -5, furcht: 2 } } },
    ],
  },
  {
    id: 'rivalen_kreide', titel: 'Ein Strich durchs Lager', bild: 'arbeiter_a', gewicht: 5, bedingung: { verhaeltnis: 'rivalen' },
    text: '{person} hat mit Kreide einen Strich durch den Raum gezogen. Links {person}, rechts {zweite}. Die Kaffeemaschine steht genau auf dem Strich. Seit zwei Tagen trinkt keiner Kaffee, und das merkt man inzwischen allen an.',
    wahl: [
      { text: 'Die beiden zusammen Kisten zählen lassen', chance: 0.45,
        gut: { text: 'Bei Kiste vierzig verzählen sich beide und fangen gemeinsam von vorn an. Am Abend ist der Strich verwischt. Es war angeblich der Besen.', wirkung: { stimmung: 7 } },
        schlecht: { text: 'Es gibt zwei Ergebnisse, vier umgeworfene Kisten und eine dicke Lippe. Der Strich ist jetzt doppelt.', wirkung: { stimmung: -6, ware: { anteil: -0.02, min: 2, max: 40 } } } },
      { text: 'Eine zweite Kaffeemaschine kaufen', kosten: 60, gut: { text: 'Der Frieden kostet sechzig Dollar. Beide behaupten, der eigene Kaffee sei besser. Er kommt aus derselben Dose.', wirkung: { stimmung: 5 } } },
      { text: 'Die Kaffeemaschine wegnehmen', gut: { text: 'Zum ersten Mal sind sich {person} und {zweite} einig. Über dich.', wirkung: { stimmung: -5, furcht: 1 } } },
    ],
  },
  {
    id: 'rivalen_vorwurf', titel: 'Ich sag ja nur', bild: 'dealer_c', gewicht: 5, bedingung: { verhaeltnis: 'rivalen', mindLeute: 3 },
    text: '{person} schließt die Tür hinter sich. „Ich sag ja nur. Aber {zweite} telefoniert ziemlich viel. Und immer leise.“ Beweise? „Ich hab ein Gefühl.“ Das Gefühl der beiden füreinander kennst du allerdings schon länger.',
    wahl: [
      { text: 'Beide an einen Tisch holen', chance: 0.6,
        gut: { text: '{zweite} hört sich alles an und wählt dann vor allen die Nummer. Es meldet sich eine Oma. Sie ist schwerhörig, eigentlich müsste man bei ihr laut sprechen. Das sagt aber keiner mehr.', wirkung: { stimmung: 3, fairness: 4 } },
        schlecht: { text: 'Sie schreien sich an, bis die Nachbarn klopfen. Was mit den Anrufen war, weißt du danach immer noch nicht.', wirkung: { stimmung: -7 } } },
      { text: '{person} zurechtweisen', gut: { text: '„Gut“, sagt {person}. „Dann sag ich beim nächsten Mal nichts.“ Du hoffst, dass es kein nächstes Mal gibt. Wissen kannst du es nicht.', wirkung: { loyalitaet: -0.1, fairness: 2 } } },
      { text: 'Dir nichts anmerken lassen und warten', gut: { text: 'Du achtest jetzt auf jedes Telefonat von {zweite}. Und auf jeden Blick von {person}. Zum Arbeiten kommst du kaum.', wirkung: { stimmung: -2 } } },
    ],
  },
  {
    id: 'gefangen_familie', titel: 'Zwei Stühle im Flur', bild: 'passant_e', gewicht: 9, bedingung: { gefangen: true },
    text: 'Vor deiner Tür sitzt die Familie von {person}, seit sechs Uhr früh. Sie haben Wäsche dabei, gebügelt, für den Fall, dass man sie irgendwo abgeben darf. „Sie wissen doch immer alles“, sagt die Älteste. „Wissen Sie, wie es geht?“ Du weißt es nicht.',
    wahl: [
      { text: 'Hereinbitten und für sie sorgen', kosten: { anteil: 0.05, min: 120, max: 3000 }, gut: { text: 'Sie nehmen das Geld für die Miete und lassen die Wäsche da. Du legst sie in den Schrank, ganz nach oben, damit sie glatt bleibt.', wirkung: { loyalitaet: 0.4, fairness: 5 } } },
      { text: 'Versprechen, dass alles gut wird', gut: { text: 'Sie glauben dir sofort. Das ist fast nicht auszuhalten. Alle deine Leute haben es gehört und schauen jetzt, was daraus wird.', wirkung: { stimmung: 3, wort: -2 } } },
      { text: 'Ausrichten lassen, du seist nicht da', gut: { text: 'Sie bleiben bis mittags und stellen die Stühle zurück, wo sie standen. Deine Leute haben ihnen Kaffee gebracht. Dir bringt heute keiner welchen.', wirkung: { loyalitaet: -0.5, stimmung: -8, fairness: -6 } } },
    ],
  },
  {
    id: 'zurueck_anders', titel: 'Wieder da', bild: 'kaempfer_a', gewicht: 9, bedingung: { zurueckAusHaft: true },
    text: '{person} ist wieder da. Dünner, leiser, und setzt sich nicht mehr mit dem Rücken zur Tür. „War nichts“, sagt {person}. „Ein paar Fragen.“ Beim Essen fällt ein Löffel, und {person} steht schon, bevor er liegt.',
    wahl: [
      { text: 'Fragen, was sie wissen wollten', gut: { text: '„Alles“, sagt {person}. Und nach einer Weile: „Du willst eigentlich wissen, was ich gesagt habe.“ Darauf antwortest du nicht. Darauf bekommst du auch keine Antwort.', wirkung: { loyalitaet: -0.1, stimmung: -4 } } },
      { text: 'Nicht fragen, nur Suppe nachschenken', gut: { text: '{person} isst drei Teller. Später hörst du im Hof jemanden auf und ab gehen, die halbe Nacht. Du könntest hinuntergehen. Du weißt nur nicht, zu wem.', wirkung: { loyalitaet: 0.2, stimmung: 2 } } },
      { text: 'Zwei Wochen Erholung bezahlen', kosten: { anteil: 0.04, min: 100, max: 2000 }, gut: { text: '„Danke“, sagt {person}. „Ist das für mich? Oder damit ich weg bin?“ Du sagst, für dich. Ihr merkt beide, dass das kein klarer Satz war.', wirkung: { loyalitaet: 0.2 } } },
    ],
  },
  {
    id: 'zurueck_anerkennung', titel: 'Vier Nächte', bild: 'laeufer_a', gewicht: 7, bedingung: { zurueckAusHaft: true, mindLeute: 3 },
    text: 'Seit der Rückkehr erzählt {person} jedem von den Nächten in der Zelle. Kein Wort habe man herausbekommen, kein einziges. Die anderen klopfen {person} auf die Schulter. Alle schauen zu dir, ob du auch klopfst.',
    wahl: [
      { text: 'Vor allen anstoßen', kosten: { anteil: 0.04, min: 100, max: 2500 }, gut: { text: '{person} trinkt aus und wird rot. Ob vor Stolz oder vor etwas anderem, lässt sich bei diesem Licht nicht sagen. Der Rest der Bande hat verstanden, dass sich Schweigen lohnt.', wirkung: { loyalitaet: 0.4, stimmung: 7 } } },
      { text: 'Leise danken, unter vier Augen', gut: { text: '„Schon gut“, sagt {person} und schaut auf deine Schuhe. „Du hättest dasselbe getan.“ Es klingt ein bisschen wie eine Frage.', wirkung: { loyalitaet: 0.2, fairness: 2 } } },
      { text: 'Fragen, warum man dann so schnell freikam', gut: { text: 'Es wird still. „Vier Nächte“, sagt {person}. „Schnell.“ Keiner klopft mehr irgendwem auf die Schulter.', wirkung: { loyalitaet: -0.5, stimmung: -9, furcht: 3 } } },
    ],
  },
  {
    id: 'nicht_zurueck_mantel', titel: 'Ein Mantel am Haken', bild: 'passant_c', gewicht: 9, bedingung: { erinnerung: { art: 'umgekommen', nachTagen: 2 } },
    text: 'Am Haken im Flur hängt noch ein Mantel. Seit damals, {damals}, hat ihn niemand angefasst. Heute steht {person} davor und möchte ihn abholen, für die Familie. „Man sagt mir nicht, wie es war“, sagt {person}. „Nur, dass ich jetzt die Miete allein zahle.“',
    wahl: [
      { text: 'Die Familie dauerhaft versorgen', kosten: { anteil: 0.12, min: 400, max: 12000 }, gut: { text: '{person} nimmt es an, mit geradem Rücken. Der Mantel bleibt hängen. „Dann vergessen Sie es nicht“, sagt {person}. Abends geht jeder deiner Leute einmal daran vorbei.', wirkung: { loyalitaet: 0.6, fairness: 8 } } },
      { text: 'Den Mantel geben und dabeistehen', gut: { text: 'In der Tasche ist noch ein Busfahrschein, hin und zurück. {person} steckt ihn wieder hinein. Du suchst einen Satz, und {person} wartet höflich, bis du es aufgibst.', wirkung: { stimmung: -5, loyalitaet: -0.1 } } },
      { text: 'Sagen, dass jeder wusste, worauf er sich einlässt', gut: { text: '„Nein“, sagt {person}. „Das wussten nur Sie.“ Am nächsten Morgen fehlen am Haken noch zwei andere Mäntel. Die Leute kommen wieder. Aber sie hängen nichts mehr auf.', wirkung: { loyalitaet: -0.7, stimmung: -12, fairness: -8 } } },
    ],
  },
  {
    id: 'innerer_kreis_wissen', titel: 'Zu viel im Kopf', bild: 'kaempfer_b', gewicht: 5, bedingung: { innererKreis: true, abTag: 6 },
    text: '{person} hat schlecht geschlafen. „Ich kenne jede Tür, jede Zahl, jeden Namen. Früher war ich stolz darauf. Jetzt denke ich beim Zähneputzen, was wäre, wenn mich einer fragt. Richtig fragt.“',
    wahl: [
      { text: 'Alle Schlösser und Zahlen ändern', kosten: { anteil: 0.03, min: 100, max: 2000 }, gut: { text: '„Danke“, sagt {person} und meint es. {person} sieht erleichtert aus und ein wenig kleiner. Man gibt nicht nur Sorgen ab, wenn man Schlüssel abgibt.', wirkung: { loyalitaet: 0.2, stimmung: 3 } } },
      { text: '„Ich vertraue dir.“', gut: { text: '„Ich weiß“, sagt {person}. „Das ist ja das Schwere daran.“ Ihr wollt über etwas anderes reden, und keinem fällt etwas ein.', wirkung: { loyalitaet: 0.3, stimmung: -1 } } },
      { text: 'Fragen, ob schon jemand gefragt hat', gut: { text: '{person} sieht dich lange an. „Nein“, sagt {person}. Es ist ein ganz normales Nein. Du drehst es trotzdem den ganzen Abend hin und her.', wirkung: { loyalitaet: -0.3, stimmung: -3 } } },
    ],
  },

  // ---------- Felder, Dorf, Lieferanten, Preise ----------
  {
    id: 'wasser_nachbar', titel: 'Der Bach gehört niemandem', bild: 'passant_h', gewicht: 6, bedingung: { mindFelder: 1 },
    text: 'Dein Feld trinkt den Bach leer, bevor er beim Nachbarn ankommt. Der steht nun vor dir, mit einem Eimer, in dem ein Fisch liegt. „Der hat gestern noch gewohnt, wo jetzt Kies ist“, sagt er. „Sie haben Papiere fürs Land. Für den Bach auch?“',
    wahl: [
      { text: 'Das Wasser teilen', gut: { text: 'Montag, Mittwoch, Freitag du, den Rest er. Deine Reihen stehen etwas niedriger. Dafür stellt er abends eine Lampe ans Ufer, wenn unten auf dem Weg jemand kommt, den er nicht kennt.', wirkung: { rohware: { anteil: -0.05, min: 5, max: 100 }, dorf: 8, fairness: 3 } } },
      { text: 'Ihm einen Brunnen graben lassen', kosten: { anteil: 0.06, min: 250, max: 5000 }, gut: { text: 'Elf Meter tief, dann Jubel. Den Fisch setzt er feierlich hinein. Der Fisch wirkt überrascht.', wirkung: { dorf: 10, ansehen: 2 } } },
      { text: 'Auf die Papiere verweisen', gut: { text: 'Er kann nicht lesen, nickt aber. In der Woche darauf liegt der Bach auf einmal trocken, auch bei dir. Weiter oben wohnt sein Bruder.', wirkung: { rohware: { anteil: -0.12, min: 10, max: 250 }, dorf: -8 } } },
    ],
  },
  {
    id: 'zwei_herren', titel: 'Von beiden Seiten', bild: 'passant_f', gewicht: 5, bedingung: { mindFelder: 1 },
    text: 'Ein Bauer legt zwei gleiche Umschläge auf den Tisch. „Der ist von Ihnen, damit ich schweige. Der ist vom Militär, damit ich rede. Ich habe beide genommen, ich habe fünf Leute am Tisch. Aber nachts liege ich dazwischen wie die Wurst im Brot.“',
    wahl: [
      { text: 'Den zweiten Umschlag ersetzen', kosten: { anteil: 0.06, min: 200, max: 5000 }, chance: 0.75,
        gut: { text: 'Er gibt den anderen zurück und erzählt den Soldaten von einem verdächtigen Feld, sehr weit im Osten. Dort steht seit Jahren nur ein Esel.', wirkung: { dorf: 6 } },
        schlecht: { text: 'Er nimmt auch deinen zweiten. Jetzt hat er drei und schläft gar nicht mehr.', wirkung: { dorf: -2 } } },
      { text: 'Ihn bitten, den Soldaten Unsinn zu erzählen', chance: 0.5,
        gut: { text: 'Er lügt schlecht, aber lange. Nach drei Stunden wissen sie alles über Hühner. Sie zahlen trotzdem.', wirkung: { dorf: 4, stimmung: 3 } },
        schlecht: { text: 'Er verhaspelt sich beim zweiten Huhn. Am nächsten Tag stehen auf dem Weg frische Reifenspuren, breite.', wirkung: { feldSchaden: true, dorf: -6 } } },
      { text: 'Ihm sagen, er solle sich entscheiden', gut: { text: '„Das hat mein Vater auch gesagt“, sagt er. „Zu beiden Seiten. Er liegt unter dem Birnbaum.“ Er steckt beide Umschläge wieder ein.', wirkung: { dorf: -4, furcht: 2 } } },
    ],
  },
  {
    id: 'flugzeug_kreist', titel: 'Es kreist', bild: 'soldat', gewicht: 5, bedingung: { mindFelder: 1 },
    text: 'Vom Feld kommt ein Funkspruch: Seit einer Stunde zieht ein kleines Flugzeug Kreise, jedes Mal etwas tiefer. Die Arbeiter liegen zwischen den Reihen. „Sollen wir bleiben oder rennen?“, fragt jemand. Im Hintergrund brummt es.',
    wahl: [
      { text: '„Rennt. Lasst alles liegen.“', gut: { text: 'Alle kommen an, zerkratzt und atemlos. Vom Feld fehlt ein Streifen, von den Leuten fehlt keiner. Einer fragt, ob der Tag bezahlt wird. Du zahlst ihn doppelt.', wirkung: { rohware: { anteil: -0.2, min: 15, max: 400 }, loyalitaet: 0.4, dorf: 5 } } },
      { text: '„Hüte auf und weiter, wie Bohnenbauern.“', chance: 0.55,
        gut: { text: 'Einer winkt sogar nach oben. Das Flugzeug wackelt mit den Flügeln und dreht ab. Ob das ein Gruß war, wird noch wochenlang diskutiert.', wirkung: { stimmung: 5, ruf: 3 } },
        schlecht: { text: 'Bohnenbauern haben keine Wachtürme. Zwei Stunden später brennt der Hang. Alle konnten weg. Diesmal, sagt jemand am Funk, und dann nichts mehr.', wirkung: { feldSchaden: true, loyalitaet: -0.4, dorf: -5 } } },
      { text: 'In der Kaserne anrufen und zahlen', kosten: { anteil: 0.1, min: 500, max: 12000 }, chance: 0.7,
        gut: { text: 'Man habe sich verflogen, heißt es. Der Pilot entschuldigt sich über Funk bei den Bohnen.', wirkung: {} },
        schlecht: { text: 'Man nimmt das Geld und sagt, der Pilot sei leider nicht zu erreichen. Man hört ihn dabei im Hintergrund.', wirkung: { feldSchaden: true } } },
    ],
  },
  {
    id: 'verwalter_buch', titel: 'Das Buch mit den Fettflecken', bild: 'arbeiter_a', gewicht: 4, bedingung: { mindFelder: 2 },
    text: 'Der Verwalter bringt dir das Feldbuch. Die Zahlen sind sehr rund. Er hat neue Zähne, seine Frau hat neue Vorhänge, und das Feld hat angeblich Käfer gehabt. „Sehr hungrige Käfer“, sagt er.',
    wahl: [
      { text: 'Fragen, ob Käfer Vorhänge mögen', chance: 0.6,
        gut: { text: 'Er lacht, dann nicht mehr. Am nächsten Tag stehen sieben Säcke vor dem Schuppen, die man „hinter den anderen“ gefunden hat. Die Vorhänge darf er behalten.', wirkung: { rohware: { anteil: 0.1, min: 20, max: 250 }, fairness: 2 } },
        schlecht: { text: 'Er zeigt dir ein Glas voller Käfer. Echte. Du entschuldigst dich. Er nimmt es an, aber sein Buch zeigt er dir seitdem mit spitzen Fingern.', wirkung: { stimmung: -3, fairness: 1 } } },
      { text: 'Ihm mehr Lohn geben', kosten: { anteil: 0.04, min: 120, max: 2500 }, gut: { text: 'Die Käfer verschwinden über Nacht. Es war offenbar eine Art, die man mit Geld vertreiben kann.', wirkung: { rohware: { anteil: 0.06, min: 12, max: 150 }, loyalitaet: 0.1 } } },
      { text: 'Das Buch schließen und nichts sagen', gut: { text: 'Er ist schon an der Tür, da dreht er sich um. „Ist noch was?“, fragt er. „Nein“, sagst du. Er schläft jetzt schlechter als du.', wirkung: { furcht: 2 } } },
    ],
  },
  {
    id: 'dorf_krankenstation', titel: 'Eine Liege und ein Stempel', bild: 'passant_a', gewicht: 5, einmal: true, bedingung: { mindFelder: 1 },
    text: 'Die Ärztin im Dorf arbeitet in einem ehemaligen Hühnerstall. Sie hat eine Liege, einen Stempel und dreihundert Patienten. „Die Hälfte hat Rücken von Ihren Feldern“, sagt sie. „Die andere Hälfte hat Angst vor Ihren Feldern. Gegen Rücken kann ich etwas tun.“',
    wahl: [
      { text: 'Eine richtige Station bauen', kosten: { anteil: 0.12, min: 800, max: 15000 }, gut: { text: 'Weiße Wände, vier Betten, ein Kühlschrank, der summt. Die Hühner haben protestiert. Über den Eingang will die Ärztin kein Schild. „Alle wissen, von wem es ist“, sagt sie. „Das reicht mir. Eigentlich ist es mir schon zu viel.“', wirkung: { dorf: 18, ansehen: 5, fairness: 4 } } },
      { text: 'Weniger schwere Schichten anordnen', gut: { text: 'Die Säcke werden kleiner, die Pausen länger. Der Verwalter rechnet dir vor, was das kostet. Die Ärztin rechnet dir vor, was es spart. Beide haben recht.', wirkung: { rohware: { anteil: -0.08, min: 8, max: 150 }, dorf: 9, loyalitaet: 0.3 } } },
      { text: 'Ihr einen größeren Stempel schenken', kosten: 20, gut: { text: 'Sie sieht ihn an, dann dich. Sie benutzt ihn. Auf jedem Krankenschein des Dorfes steht jetzt sehr groß der Name deines Feldes.', wirkung: { dorf: -7 } } },
    ],
  },
  {
    id: 'lieferant_leer', titel: 'Der Schuppen ist leer', bild: 'kontakt', gewicht: 4, bedingung: { abVermoegen: 1500, vorAuftrag: 'ganze_stadt' },
    text: 'Ebbe fegt einen leeren Schuppen aus. „Alles weg. Um sieben kam jemand, hat jeden Preis bezahlt und nicht einmal gezählt.“ Er stellt den Besen weg. „Zwei Kisten hab ich hinter der Tür vergessen. Rein zufällig. Vergessen ist teurer.“',
    wahl: [
      { text: 'Die vergessenen Kisten kaufen', kosten: { anteil: 0.1, min: 180, max: 5000 }, gut: { text: '„Welche Kisten?“, fragt er, als sie auf deinem Wagen stehen. Er fegt schon wieder.', wirkung: { ware: { anteil: 0.12, min: 14, max: 130 } } } },
      { text: 'Für nächstes Mal eine Anzahlung dalassen', kosten: { anteil: 0.05, min: 90, max: 2500 }, chance: 0.75,
        gut: { text: 'Beim nächsten Mal steht deine Ware in der Ecke, mit einem Tuch darüber und einem Zettel: „Nicht deins.“ Gemeint sind alle anderen.', wirkung: { ware: { anteil: 0.08, min: 12, max: 100 }, wort: 3 } },
        schlecht: { text: 'Beim nächsten Mal ist der Schuppen wieder leer. Er gibt dir die Hälfte zurück. Die andere Hälfte sei „Lagerung“ gewesen. Von was, sagt er nicht.', wirkung: { geld: { anteil: 0.025, min: 45, max: 1200 } } } },
      { text: 'Mit leeren Händen gehen', gut: { text: 'Deine Dealer erzählen den Kunden, es gebe Inventur. Zwei glauben es.', wirkung: { kunden: -6 } } },
    ],
  },
  {
    id: 'kunden_bleiben_weg', titel: 'Drei Leute weniger', bild: 'dealer_b', gewicht: 5, bedingung: { mindArt: 'dealer', abVermoegen: 1500 },
    text: '{person} zählt an den Fingern ab, wer heute nicht gekommen ist. Der mit dem Hut, die mit dem Fahrrad, der Pünktliche. „Der Pünktliche!“, sagt {person}. „Entweder ist er tot, oder es gibt woanders etwas Besseres. Ich weiß nicht, was mir lieber ist.“',
    wahl: [
      { text: 'Eine Woche lang billiger verkaufen', kosten: { anteil: 0.05, min: 100, max: 3000 }, gut: { text: 'Der Pünktliche kommt wieder, auf die Minute. Der mit dem Hut bringt noch zwei Hüte mit. {person} braucht wieder beide Hände zum Zählen.', wirkung: { kunden: 8, hitze: 3 } } },
      { text: 'Den Pünktlichen zu Hause besuchen', gut: { text: 'Er öffnet im Bademantel. Seit neun Tagen nimmt er nichts mehr. Er sagt es sehr leise, als könnte man es verscheuchen. Du könntest jetzt alles Mögliche sagen. Du sagst: „Gut“, und gehst.', wirkung: { kunden: -2, stimmung: 3, fairness: 4 } } },
      { text: 'Abwarten', gut: { text: 'Am Freitag fehlen fünf. {person} zählt jetzt lieber die, die noch kommen. Es geht schneller.', wirkung: { kunden: -7 } } },
    ],
  },
  {
    id: 'preiskrieg', titel: 'Kampfpreise', bild: 'vipern', gewicht: 5, bedingung: { mindArt: 'dealer', abVermoegen: 6000, vorAuftrag: 'ganze_stadt' },
    text: 'Gegenüber von {person} steht seit heute früh eine Viper mit einem Pappschild. Darauf steht dein Preis, durchgestrichen, darunter ein kleinerer. Mit einem Smiley. Die Schlange ist lang, und ausnahmsweise ist damit die Kundschaft gemeint.',
    wahl: [
      { text: 'Noch billiger werden', kosten: { anteil: 0.08, min: 250, max: 6000 }, chance: 0.6,
        gut: { text: 'Drei Tage lang streicht jeder den Preis des anderen durch, bis die Pappe voll ist. Dann packt die Viper ein. Gewonnen haben die Kunden. Und du, ein bisschen.', wirkung: { kunden: 9, hitze: 6, ruf: 5 } },
        schlecht: { text: 'Die Viper hat mehr Pappe, als du Geld hast. Am Ende verschenkt ihr beide beinahe die Ware, und vor der Klinik wird die Schlange auch länger.', wirkung: { hitze: 10, ansehen: -5 } } },
      { text: 'Besser sein statt billiger', chance: 0.55,
        gut: { text: '{person} grüßt mit Namen, ist immer da und hat immer genug. Nach einer Woche steht die Viper allein neben ihrem Smiley.', wirkung: { kunden: 6, wort: 3 } },
        schlecht: { text: 'Die Kunden loben dich sehr. Von drüben aus.', wirkung: { kunden: -6 } } },
      { text: 'Einen Waffenstillstand der Preise vorschlagen', chance: 0.5,
        gut: { text: 'Ihr trefft euch in einer Eisdiele und einigt euch bei drei Kugeln. Die Eisdiele hat an dem Tag übrigens auch die Preise erhöht.', wirkung: { ruf: 3, geld: { anteil: 0.03, min: 80, max: 1500 } } },
        schlecht: { text: '„Gern, Schatz“, lässt Vesna ausrichten. Am nächsten Tag hat das Pappschild Beleuchtung.', wirkung: { kunden: -6 } } },
    ],
  },
  {
    id: 'grosskunde_abhaengig', titel: 'Wenn du hustest', bild: 'dealer_c', gewicht: 4, einmal: true, bedingung: { mindFelder: 2, abVermoegen: 20000 },
    text: 'Eine kleine Bande aus dem Norden kauft nur noch bei dir. Ihr Sprecher dreht die Mütze in den Händen. „Wenn Sie die Preise erhöhen, sind wir weg vom Fenster. Wir wollten nur fragen, ob Sie das wissen.“ Du kennst den Satz. Du hast ihn selbst einmal am Hafen gesagt.',
    wahl: [
      { text: 'Einen festen Preis zusagen', gut: { text: 'Er schreibt ihn sich auf und unterstreicht ihn zweimal. Sie bleiben klein, treu und pünktlich. An Feiertagen kommt ein Käse.', wirkung: { wort: 7, geld: { anteil: 0.03, min: 300, max: 3000 } } } },
      { text: 'Die Preise erhöhen', chance: 0.6,
        gut: { text: 'Sie zahlen. Man sieht, was es sie kostet: erst das Auto, dann die zweite Jacke. Reich wird man genau so.', wirkung: { geld: { anteil: 0.08, min: 800, max: 9000 }, fairness: -6, furcht: 3 } },
        schlecht: { text: 'Sie zahlen einmal. Beim zweiten Mal kommen sie nachts und nehmen die Ware ohne Preis.', wirkung: { ueberfall: true, ware: { anteil: -0.1, min: 20, max: 300 } } } },
      { text: 'Ihnen anbieten, für dich zu arbeiten', chance: 0.5,
        gut: { text: 'Er setzt die Mütze auf, zum ersten Mal. „Dann hätten wir ja auch Urlaub“, sagt er staunend.', wirkung: { figur: 'dealer', ruf: 5 } },
        schlecht: { text: '„Wir sind lieber arm und unsere eigenen Idioten“, sagt er. Du bist fast ein bisschen neidisch.', wirkung: { stimmung: 1 } } },
    ],
  },

  // ---------- Vom normalen Leben zum Boss: normal, Nebenverdienst, Doppelleben, Boss ----------
  {
    id: 'nachbar_leiter', titel: 'Drei Sprossen zu kurz', bild: 'passant_f', gewicht: 7, einmal: true, bedingung: { bisVermoegen: 900 },
    text: 'Herr Brose von nebenan steht vor seiner Dachrinne und kommt nicht heran. Er ist 74 und hat eine Leiter von 1950. „Du bist doch gelernt“, sagt er. „Zahlen kann ich in Pflaumen.“',
    wahl: [
      { text: 'Die Rinne reparieren', gut: { text: 'Eine Stunde, zwei Schrauben, ein Vogelnest, das du umsetzt statt wegwirfst. „Auf dich kann man sich verlassen“, sagt Herr Brose. Du isst Pflaumen, bis dir schlecht ist. Es ist ein guter Tag.', wirkung: { ansehen: 4, fairness: 3 } } },
      { text: 'Ihn nach zwanzig Dollar fragen', gut: { text: 'Er holt sie aus einer Keksdose, in Münzen. Du reparierst die Rinne besonders gründlich. Leichter wird die Hosentasche davon nicht.', wirkung: { geld: 20, ansehen: 1 } } },
      { text: 'Sagen, dass du losmusst', gut: { text: '„Natürlich“, sagt er. „Die Jugend hat es eilig.“ Als es das nächste Mal regnet, hörst du es nebenan tropfen. In einen Eimer, dann in zwei.', wirkung: { ansehen: -1 } } },
    ],
  },
  {
    id: 'vermieter_treppe', titel: 'Er misst schon mal aus', bild: 'passant_h', gewicht: 7, einmal: true, bedingung: { bisVermoegen: 900, vorAuftrag: 'mamas_miete' },
    text: 'Der Vermieter geht mit einem Maßband durch euren Vorgarten. „Nur für den Fall“, sagt er und misst die Veranda. „Es gibt Interessenten.“ Hinter dem Vorhang bewegt sich etwas. Deine Mutter hört zu.',
    wahl: [
      { text: 'Ihm eine Anzahlung geben', kosten: 60, gut: { text: 'Er steckt das Maßband ein und schreibt eine Quittung. Deine Mutter winkt vom Fenster, als wäre er ein Gast gewesen.', wirkung: { wort: 4 } } },
      { text: 'Um zwei Wochen bitten', chance: 0.6,
        gut: { text: '„Zwei Wochen“, sagt er. „Weil Ihr Vater mir mal den Wagen geschoben hat.“ Es ist das erste Mal seit Jahren, dass dir dein Vater geholfen hat.', wirkung: { wort: 1 } },
        schlecht: { text: '„Zwei Wochen hat Ihre Mutter gestern auch gesagt“, antwortet er. Davon hatte sie dir nichts erzählt. Ihr lügt euch offenbar gegenseitig gesund.', wirkung: { ansehen: -1 } } },
      { text: 'Das Maßband festhalten', gut: { text: 'Er zieht, du ziehst. Dann schnappt es zurück und trifft seinen Daumen. Er geht. Du bist erstaunt, wie gut sich das angefühlt hat.', wirkung: { furcht: 2, ansehen: -1 } } },
    ],
  },
  {
    id: 'hedda_vorschuss', titel: 'Hedda sieht Kleingeld', bild: 'passant_g', gewicht: 6, einmal: true, bedingung: { bisVermoegen: 900, vorAuftrag: 'mamas_miete' },
    text: 'Du zählst an Heddas Kasse Münzen für ein Brot und legst dann die Butter zurück. Hedda sieht es und schaut schnell weg. Als du gehst, hält sie dir einen Umschlag hin. „Vorschuss“, sagt sie. „Hab ich falsch gebucht. Muss weg.“',
    wahl: [
      { text: 'Annehmen und dich bedanken', gut: { text: 'Achtzig Dollar und die Butter. Sie hat noch nie im Leben etwas falsch gebucht. Du nimmst dir vor, sie nie zu enttäuschen. Man nimmt sich so einiges vor.', wirkung: { geld: 80, wort: 1 } } },
      { text: 'Ablehnen', gut: { text: '„Stolz schmeckt trocken“, sagt Hedda. Zu Hause findest du die Butter in der Tüte.', wirkung: { ansehen: 2, fairness: 2 } } },
      { text: 'Annehmen und zu Hause von einer Prämie erzählen', gut: { text: 'Deine Mutter ist so stolz, dass sie die Nachbarin anruft. Es ist eine sehr kleine Lüge. Sie passt noch bequem in einen Umschlag.', wirkung: { geld: 80, wort: -2 } } },
    ],
  },
  {
    id: 'werft_kollege', titel: 'Ein Platz ist noch frei', bild: 'arbeiter_a', gewicht: 6, einmal: true, bedingung: { bisVermoegen: 1200 },
    text: 'Bruno von der Werft hat sein halbes Leben aufs Autodach geschnallt. Im Norden suchen sie Leute, sagt er. Ehrliche Arbeit, Nebel, eine Kantine. „Ein Platz ist noch frei. Ich fahr in einer Stunde. Oder wirst du hier noch was?“',
    wahl: [
      { text: '„Ich kann meine Mutter nicht allein lassen.“', gut: { text: 'Bruno nickt, das versteht jeder. Es stimmt sogar. Du schaust dem Wagen nach, bis die Matratze auf dem Dach nur noch ein Punkt ist.', wirkung: { ansehen: 2 }, folge: { id: 'werft_postkarte', nachTagen: 9 } } },
      { text: '„Ich hab hier etwas in Aussicht.“', gut: { text: '„Was denn?“, fragt er. „Handel“, sagst du. Bruno sieht dich länger an, als dir lieb ist. Dann hupt er zweimal und fährt.', wirkung: { ruf: 1 }, folge: { id: 'werft_postkarte', nachTagen: 9 } } },
    ],
  },
  {
    id: 'werft_postkarte', titel: 'Grüße aus dem Nebel', bild: 'arbeiter_a', gewicht: 0, nurFolge: true, bedingung: {},
    text: 'Eine Postkarte von Bruno. Darauf ist Nebel, vielleicht auch ein Schiff. „Arbeit hart, Essen schlecht, schlafe wie ein Stein. Der Platz neben mir an der Drehbank ist frei. Wie läuft dein Handel?“',
    wahl: [
      { text: 'Schreiben, dass alles bestens läuft', gut: { text: 'Du brauchst drei Karten, bis es sich nicht mehr nach einer Zeugenaussage liest. Beim Satz mit dem Schlafen hörst du auf.', wirkung: { wort: -1 } } },
      { text: 'Ihm Geld für die Kinder schicken', kosten: { anteil: 0.03, min: 50, max: 800 }, gut: { text: 'Er schickt es zurück, mit zwei Wörtern: „Woher denn?“ Dazu ein Foto. Alle vier Kinder blinzeln.', wirkung: { geld: { anteil: 0.03, min: 50, max: 800 }, fairness: 2 } } },
      { text: 'Die Karte an den Kühlschrank hängen', gut: { text: 'Da, wo früher die Mahnungen hingen. Deine Mutter fragt, ob es dort schön ist. „Neblig“, sagst du. Sie lässt die Karte hängen.', wirkung: { ansehen: 1 } } },
    ],
  },
  {
    id: 'mutter_backt', titel: 'Mama will backen', bild: 'passant_c', gewicht: 7, einmal: true, bedingung: { mindArt: 'dealer', bisVermoegen: 5000 },
    text: 'Deine Mutter steht in der Küche, vor sich eine Schüssel, vier Eier und die Tüte, die unter deinem Bett lag. „Du hast Mehl gekauft!“, sagt sie gerührt. Sie sucht schon den Messbecher. Du hast ungefähr vier Sekunden.',
    wahl: [
      { text: '„Das ist Gips. Für die Wand.“', chance: 0.6,
        gut: { text: 'Sie stellt die Tüte weg wie eine schlafende Katze. Dann zeigt sie dir die Wand. Und die andere Wand. Du verbringst den Sonntag mit echtem Gips.', wirkung: { wort: -1 } },
        schlecht: { text: '„Gips“, sagt sie und schaut lange auf die Tüte. Dann stellt sie die Eier zurück in den Kühlschrank, eins nach dem anderen. Kuchen gibt es keinen. Fragen auch nicht.', wirkung: { ansehen: -2, wort: -3 } } },
      { text: 'Die Schüssel umstoßen', gut: { text: 'Eier auf dem Boden, Tüte unterm Arm, schlechtes Gewissen überall. „So warst du früher nicht“, sagt sie. Sie meint: so ungeschickt. Hoffst du.', wirkung: { ware: { anteil: -0.1, min: 1, max: 5 } } } },
      { text: 'Echtes Mehl holen und mitbacken', kosten: 5, gut: { text: '„Das alte ist verdorben“, sagst du, und das ist fast wahr. Der Kuchen wird gut. Am Abend suchst du einen besseren Platz für die Tüte und merkst, dass es in diesem Haus keinen gibt.', wirkung: { ansehen: 1 } } },
    ],
  },
  {
    id: 'ines_nachtdienst', titel: 'Ines hat Nachtdienst', bild: 'passant_a', gewicht: 6, einmal: true, bedingung: { mindArt: 'dealer', bisVermoegen: 8000 },
    text: 'Ines saß in der Schule neben dir. Heute ist sie Pflegerin in der Klinik und trinkt ihren Kaffee im Stehen. „Dreimal Schnee diese Woche. Einer war so alt wie wir.“ Sie reibt sich die Augen. „Wer verkauft so was? Das muss doch jemand sein, der hier wohnt.“',
    wahl: [
      { text: '„Keine Ahnung.“', gut: { text: '„Du warst schon immer zu gut für diese Stadt“, sagt sie und drückt dir den Arm. Du spürst die Stelle noch am Abend.', wirkung: { wort: -2 } } },
      { text: 'Für die Klinik spenden', kosten: { anteil: 0.1, min: 60, max: 800 }, gut: { text: 'Sie umarmt dich. Von dem Geld kaufen sie zwei Betten. Du rechnest nicht aus, wie schnell sie belegt sind. Du rechnest es dann doch aus.', wirkung: { ansehen: 4 } } },
      { text: 'Schweigen', gut: { text: 'Sie wartet, dann schaut sie auf deine neue Uhr. Dann in ihren Kaffee. „Ich muss wieder“, sagt sie. Bei der Verabschiedung fehlt der Satz „Bis bald“.', wirkung: { ansehen: -3, fairness: 1 } } },
    ],
  },
  {
    id: 'hedda_schluessel', titel: 'Der Schlüssel zum Laden', bild: 'passant_g', gewicht: 5, einmal: true, bedingung: { abVermoegen: 1000, bisVermoegen: 7000, mindLeute: 1 },
    text: 'Hedda muss für drei Tage in die Klinik, die Hüfte. Sie legt dir den Ladenschlüssel hin. „Du sperrst auf, du sperrst zu, du gießt den Farn.“ Hinter dem Laden ist ein trockener Raum mit einer dicken Tür. Du hasst dich dafür, dass dir das auffällt.',
    wahl: [
      { text: 'Aufsperren, zusperren, Farn gießen', gut: { text: 'Am vierten Tag zählt Hedda die Kasse und dann den Farn. „Er hat ein Blatt mehr“, sagt sie. Es ist das ehrlichste Geld, das du diesen Monat gesehen hast.', wirkung: { geld: 60, wort: 5, ansehen: 3 } } },
      { text: 'Den Raum drei Tage lang nutzen', chance: 0.6,
        gut: { text: 'Drei gute Nächte, dann ist alles weg und gefegt. Hedda schnuppert. „Du hast geputzt?“ Sie freut sich so, dass du ihr Trinkgeld nicht annehmen kannst. Du nimmst es dann an.', wirkung: { geld: { anteil: 0.15, min: 150, max: 700 }, wort: -4 } },
        schlecht: { text: 'Hedda kommt einen Tag früher heim, auf Krücken. Sie steht in der Tür, sieht die Kisten und sagt nur: „Der Farn ist trocken.“', wirkung: { wort: -7, ansehen: -4 } } },
      { text: 'Ablehnen, ohne den Grund zu sagen', gut: { text: 'Sie zieht den Schlüssel langsam zurück. Der Laden bleibt drei Tage zu. Du hast sie beschützt, und sie wird es nie erfahren.', wirkung: { fairness: 4, ansehen: -1 } } },
    ],
  },
  {
    id: 'onkel_fragt', titel: 'Import, Export', bild: 'passant_e', gewicht: 5, einmal: true, bedingung: { abVermoegen: 2000, bisVermoegen: 15000, mindLeute: 1 },
    text: 'Sonntagsessen, elf Verwandte, ein Huhn. „Und was machst du jetzt so?“, fragt Tante Lida über den Tisch. Alle hören auf zu kauen. „Import“, sagt deine Mutter schnell. „Und was importierst du?“, fragt die Tante.',
    wahl: [
      { text: '„Blumen.“', gut: { text: 'Am nächsten Tag bestellt sie vierzig Rosen für ihr Vereinsfest. Zum Familienpreis. Du stehst um fünf Uhr früh auf dem Blumenmarkt und bezahlst deine eigene Lüge, das Stück zu einem Dollar.', wirkung: { geld: -40, ansehen: 3 } } },
      { text: 'Allen ein Geschenk mitgebracht haben', kosten: { anteil: 0.06, min: 120, max: 1200 }, gut: { text: 'Uhren, Parfüm, ein Radio. Danach fragt niemand mehr, was du importierst. Nur deine Mutter packt ihres nicht aus.', wirkung: { ansehen: 3, wort: -2 } } },
      { text: '„Dinge, die man nicht braucht.“', gut: { text: 'Alle lachen, am lautesten die Tante. Deine Mutter steht auf und holt Salz. Es steht schon Salz auf dem Tisch.', wirkung: { wort: 2 } } },
    ],
  },
  {
    id: 'zwei_termine', titel: 'Donnerstag, vier Uhr', bild: 'passant_c', gewicht: 5, einmal: true, bedingung: { abVermoegen: 2000, bisVermoegen: 20000, mindLeute: 2 },
    text: 'Donnerstag um vier muss deine Mutter zum Herzarzt. Du hast versprochen, sie zu fahren. Donnerstag um vier kommt auch jemand mit Ware, der nur einmal kommt. Sie hat sich schon überlegt, welche Bluse sie anzieht.',
    wahl: [
      { text: 'Deine Mutter fahren', gut: { text: 'Das Herz ist in Ordnung, sagt der Arzt, sie solle sich weniger sorgen. Sie sieht dich dabei an. Die Ware bekommt ein anderer. Danach esst ihr Eis, und du hast es einmal nicht eilig.', wirkung: { wort: 6, fairness: 2, ruf: -2 } } },
      { text: 'Jemanden schicken, der sie fährt', chance: 0.6,
        gut: { text: 'Dein Fahrer trägt ihr die Tasche und liest im Wartezimmer aus der Illustrierten vor. „Ein reizender Kollege“, sagt sie. „Er hat eine Pistole im Gürtel.“ Sie sagt es, als ginge es um das Wetter.', wirkung: { ware: 25, wort: -3 } },
        schlecht: { text: 'Dein Fahrer findet die Praxis nicht. Sie fährt mit dem Bus, allein, in der guten Bluse. Am Abend sagt sie, es sei überhaupt kein Problem gewesen. Dreimal.', wirkung: { ware: 25, wort: -7 } } },
      { text: 'Den Termin absagen', gut: { text: '„Nächsten Monat ist auch gut“, sagt sie und hängt die Bluse zurück. Das Geschäft dauert sieben Minuten. Du hättest beides geschafft, wenn du gefragt hättest.', wirkung: { ware: 30, wort: -8 } } },
    ],
  },
  {
    id: 'auto_vor_der_tuer', titel: 'Zwei Männer und ein Thermobecher', bild: 'passant_c', gewicht: 5, einmal: true, bedingung: { abVermoegen: 5000, bisVermoegen: 30000 },
    text: 'Den dritten Abend steht ein fremdes Auto gegenüber von eurem Haus. Zwei Männer, die nicht aussteigen. „Die Armen“, sagt deine Mutter. „Ich hab ihnen Kaffee gebracht. Sie wollten wissen, wann du heimkommst.“ In deinem Schrank liegt nicht nur Kleidung.',
    wahl: [
      { text: 'Noch heute Nacht alles aus dem Haus schaffen', kosten: { anteil: 0.05, min: 150, max: 1500 }, gut: { text: 'Hinten raus, durch Herrn Broses Pflaumen. Am Morgen ist das Auto weg. Wer das war, erfährst du nicht. Deine Mutter hätte gern den Becher zurück.', wirkung: { fahndung: -3 } } },
      { text: 'Hinübergehen und fragen, was sie wollen', chance: 0.5,
        gut: { text: '„Wir warten auf einen Klempner“, sagt der eine. Beide schauen geradeaus. Am nächsten Abend stehen sie nicht mehr da. Vielleicht kam der Klempner.', wirkung: { furcht: 2 } },
        schlecht: { text: 'Der eine schreibt deinen Namen auf, bevor du ihn gesagt hast. „Grüßen Sie Ihre Mutter“, sagt er. „Guter Kaffee.“', wirkung: { fahndung: 8 } } },
      { text: 'Die Vorhänge zuziehen', gut: { text: 'Deine Mutter zieht sie wieder auf, wegen der Blumen. So geht das den ganzen Abend. Irgendwann fragt sie: „Muss ich mich fürchten?“ Du sagst zu schnell nein.', wirkung: { fahndung: 3, ansehen: -1 } } },
    ],
  },
  {
    id: 'mutter_klopft', titel: 'Sie klopft an', bild: 'passant_c', gewicht: 6, einmal: true, bedingung: { abVermoegen: 15000, mindLeute: 3, vorAuftrag: 'leerer_stuhl' },
    text: 'Deine Mutter klopft an deine Zimmertür. Das hat sie noch nie getan, sie kam immer einfach herein. „Störe ich?“, fragt sie. Im Flur steht einer deiner Leute, und sie hat gewartet, bis er ihr zunickt. In ihrem eigenen Haus.',
    wahl: [
      { text: 'Alle aus dem Haus schicken', gut: { text: 'Ihr sitzt in der Küche, nur zu zweit. Sie erzählt von den Blumen, du von nichts. Am nächsten Morgen stehen deine Leute auf der anderen Straßenseite. Geklopft hat sie trotzdem wieder.', wirkung: { stimmung: -2, fairness: 4 } } },
      { text: 'Ihr ein schöneres Haus versprechen', gut: { text: '„Mit wem soll ich da reden?“, fragt sie. Sie streicht über den Türrahmen, in dem Kerben sind, jede mit einer Jahreszahl. Bei zwölf warst du so groß wie die Klinke.', wirkung: { wort: -2 } } },
      { text: '„Gerade ist es schlecht.“', gut: { text: 'Sie stellt einen Teller vor die Tür. Als du aufmachst, ist er kalt, und der Posten im Flur sagt, sie habe noch eine Weile dagestanden.', wirkung: { stimmung: -4, furcht: 2 } } },
    ],
  },
  {
    id: 'nachbar_verbeugt', titel: 'Die Leiter ist zurück', bild: 'passant_f', gewicht: 5, einmal: true, bedingung: { abVermoegen: 20000, mindArt: 'kaempfer' },
    text: 'Herr Brose steht am Zaun, mit frischem Hemd und einer Kiste Pflaumen. „Für Sie“, sagt er. Früher hat er dich geduzt. Seine Dachrinne hängt wieder schief. Er sagt, sie hänge überhaupt nicht schief. Er sieht dabei auf deine Begleitung.',
    wahl: [
      { text: 'Die Leiter holen und selbst hinaufsteigen', gut: { text: 'Er hält die Leiter, sehr fest und sehr blass. Als du unten bist, sagt er: „Auf dich kann man sich …“ Dann erschrickt er. „Auf Sie“, sagt er. „Verzeihung.“', wirkung: { ansehen: 5, fairness: 4 } } },
      { text: 'Ihm eine neue Rinne spendieren', kosten: { anteil: 0.02, min: 200, max: 1500 }, gut: { text: 'Drei Handwerker, Kupfer, ein Nachmittag. Es ist die schönste Rinne der Siedlung. Er bedankt sich viermal und lässt seitdem abends das Licht aus, wenn du heimkommst.', wirkung: { ansehen: 3, furcht: 2 } } },
      { text: 'Die Pflaumen nehmen und weitergehen', gut: { text: 'Sie schmecken wie früher. Das ist das Schlimme daran. Hinter dir hörst du, wie er zweimal abschließt.', wirkung: { furcht: 3, ansehen: -2 } } },
    ],
  },
];
