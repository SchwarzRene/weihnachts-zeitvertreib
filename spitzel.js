// Informanten, Gerüchte, Gefälligkeiten und Radiosender. Ohne DOM, gehört zu einem Imperium.
//
// Vom Imperium gebraucht (fehlt etwas davon, läuft es ohne weiter):
//   lesen:   name, saat, jetzt() [ms], zeit [s, muss vor `new Spitzel` stehen], ich, figuren, figur(id), fremde, konto { ansehen, tag, geld, lagerGeld },
//            vermoegen, hitze, einsatzstufe(viertel), gunst.polizei, gebiete, bauten
//            geplant: [{ typ: 'razzia'|'einsatz'|'militaer'|'revier'|'angriff', viertel, ziel?, wann, gruppe? }], wann = Zeitpunkt auf der Uhr `zeit`.
//              Razzien mindestens 60, besser 120 bis 240 s im Voraus, sonst kann niemand rechtzeitig warnen.
//            razzia { ziel, los, bis }, einsaetze [{ x, y, ab, anzahl }], fahren._fallen (alle Radarfallen) und fahren.radar (bekannte), logistik.fahrzeuge, rivalen.gruppen und rivalen.st.g[..].plan
//   rufen:   zahlen(betrag, 'bar'), gutschreiben(betrag, 'bar'), melden(text, art), fahndungPlus(n, grund), hitzePlus(viertel, n, grund),
//            zaehlen('gefragt'|'informanten'|'sender', 1), nahe(ort), rivalen.hoert({ sender, art, viertel, gegen }) [falsche Meldung im Radio]
//   Das Imperium ruft: tick, neuerTag, befehl, moeglich (Figuren und die Orte polizei, kaserne, rathaus, klub, radio, pirat), stand,
//            netzRaus/netzRein (Ereignisse 'sender', 'schmiergeld', 'spitzel'), gebietRaus/gebietRein (IDs 'sender:*', 'person:*'),
//            ereignis('verrat', { figur }), ereignis('blitzer', { x, y }), ereignis('gewalt', { viertel }), ereignis('hilfe', { figur }),
//            dienstAktiv('wegschauen'|'durchfahrt', { viertel, ziel }) -> Dienst oder null, dann dienstVerbraucht(dienst) -> bool, erst wenn wirklich kontrolliert würde: Das löst ihn ein.
//            frage(figur, thema, betrag, vonFigur) und zahlungErhalten(figur|ort, betrag, zweck, vonFigur) für geschickte Leute.
//            Figuren in `informanten` dürfen nicht wie Passanten aufgeräumt werden.
//
// Ob eine Aussage stimmt, steht nur in privaten Feldern (und im Spielstand), nie in `wissen`.
// Einträge haben außer den Feldern aus dem Bauplan: ja (tritt ein / nichts los), ab (wann, null = ungenau), firma (Aktie, wert 0 schlecht, 1 ruhig, 2 gut), gruppe (Bande oder Spieler), von (ID der Quelle).

import { KARTEN, viertelBei } from './welt.js';
import { NAMEN } from './geschichten.js';
import { AKTIEN, firmenname, schicksal } from './boerse.js';
import { ABSTAND, geschaeftImFenster } from './geschaefte.js';
import { wuerfel } from './bank.js';
import { ZUG } from './rivalen.js';
import { EIGENE, NAH, TAG, abstand, dollar, ganz, istObjekt, klemme, lebt, text as saubererText, wert, zahl } from './regeln-werte.js';

const TAG_MS = TAG * 1000, SENDETAKT = 45000, ZURUECK = 0.3, MELDUNGEN = 3;
const HOECHSTENS = { wissen: 40, personen: 40, informanten: 12, dienste: 6 };
const WO_FEST = { hafen: 'am Hafen', altstadt: 'in der Altstadt', markt: 'im Marktviertel', villen: 'auf dem Villenhügel', industrie: 'im Industrieviertel', strand: 'am Strand', siedlung: 'in der Siedlung', zentrum: 'im Zentrum', umland: 'im Umland',
  palmengrund: 'im Palmengrund', bucht: 'an der Yachtbucht', golf: 'auf dem Golfhügel', park: 'im Parkviertel', torres: 'in Las Torres', campus: 'an der Universität', nordend: 'im Nordend', flughafen: 'am Flughafen',
  ostend: 'im Ostend', barrio: 'im Barrio Esperanza', ostufer: 'am Ostufer', ostkai: 'am Ostkai' };
const WO = Object.fromEntries(KARTEN.stadt.viertel.map((v) => [v.id, WO_FEST[v.id] ?? `im Viertel ${v.name}`]));
const VIERTEL = Object.keys(WO).filter((v) => v !== 'umland');
const BANDEN = { vipern: 'die Vipern', krone: 'die Leute der Krone', docks: 'die Leute von den Docks' };
const STUNDE_MS = 3600000;
// Firmentipps: Auch Eingeweihte irren, und zwar alle gemeinsam. Je wilder das Papier, desto öfter.
const IRRTUM = { riese: 0.1, solide: 0.12, wechselhaft: 0.22, zock: 0.35 }, KENNT = 3, VERALTET = 0.2;
const FIRMEN = AKTIEN.map((a) => a.id);
const KOMMEND = ['razzia', 'militaer', 'revier', 'angriff'];

// kann: Chance, an ein Thema heranzukommen, bevor die Person selbst zählt. lokal: kennt vor allem das eigene Viertel.
const ROLLEN = {
  passant: { name: 'von der Straße', preis: 15, lohn: 25, gefahr: 0.4, lokal: true, dienste: { warnen: 30 },
    kann: { hitze: 0.6, streifen: 0.5, radar: 0.2, angriff: 0.15, razzia: 0.12, militaer: 0.05, geschaeft: 0.05 } },
  haendler: { name: 'aus dem Laden', preis: 25, lohn: 45, gefahr: 0.5, lokal: true, dienste: { warnen: 50 },
    kann: { hitze: 0.65, streifen: 0.5, radar: 0.25, angriff: 0.3, razzia: 0.18, geschaeft: 0.2 } },
  wirt: { name: 'hinter der Theke', preis: 40, lohn: 80, gefahr: 0.6, dienste: { warnen: 80 },
    kann: { angriff: 0.45, hitze: 0.5, verraeter: 0.3, geschaeft: 0.35, razzia: 0.25, lager: 0.25, firma: 0.35, wer_zahlt: 0.35 } },
  eigene: { name: 'von deinen Leuten', preis: 10, lohn: 25, gefahr: 0.3, lokal: true, dienste: { warnen: 20 },
    kann: { hitze: 0.7, streifen: 0.6, verraeter: 0.25, angriff: 0.2, razzia: 0.08 } },
  polizist: { name: 'von der Streife', preis: 120, lohn: 150, gefahr: 1.3, staat: true, dienste: { wegschauen: 250, durchfahrt: 400 },
    kann: { razzia: 0.65, radar: 0.8, streifen: 0.95, hitze: 0.85, revier: 0.5, militaer: 0.15, verraeter: 0.12 } },
  kommissar: { name: 'Kommissariat', preis: 600, lohn: 600, gefahr: 1.5, staat: true, dienste: { wegschauen: 1500, akte: 2500 },
    kann: { verraeter: 0.9, revier: 0.95, razzia: 0.95, militaer: 0.5, hitze: 1, wer_zahlt: 0.4 } },
  soldat: { name: 'aus der Kaserne', preis: 200, lohn: 250, gefahr: 1.2, staat: true, dienste: { durchfahrt: 500 },
    kann: { militaer: 0.7, streifen: 0.4, hitze: 0.5 } },
  offizier: { name: 'Offizierskasino', preis: 1200, lohn: 900, gefahr: 1.5, staat: true, dienste: { durchfahrt: 3000 },
    kann: { militaer: 1, hitze: 0.7, revier: 0.3 } },
  beamter: { name: 'Rathaus', preis: 250, lohn: 300, gefahr: 0.8, staat: true, dienste: {},
    kann: { geschaeft: 0.9, radar: 0.7, firma: 0.75, revier: 0.45, militaer: 0.3, wer_zahlt: 0.3 } },
  rivale: { name: 'von der Konkurrenz', preis: 180, lohn: 200, gefahr: 2.2, dienste: {},
    kann: { angriff: 0.85, lager: 0.85, verraeter: 0.4, firma: 0.25, wer_zahlt: 0.4 } },
  moderator: { name: 'vom Sender', preis: 80, lohn: 150, gefahr: 0.3, dienste: {}, kann: { hitze: 0.5, angriff: 0.3, geschaeft: 0.3, firma: 0.4 } },
  fremd: { name: 'arbeitet für jemand anderen', preis: 200, dienste: {}, kann: { lager: 1, angriff: 1 } },
};
const AUFPREIS = { razzia: 1.5, militaer: 1.5, verraeter: 1.5, angriff: 1.3, lager: 1.3, hitze: 0.7, wer_zahlt: 1.2, firma: 2.5 };
const FRAGE = {
  razzia: 'Nach der nächsten Razzia fragen', militaer: 'Nach dem Militär fragen', revier: 'Fragen, ob das Revier ausgetauscht wird', radar: 'Nach Radarfallen fragen',
  streifen: 'Nach Streifen fragen', hitze: 'Fragen, wie heiß es ist', angriff: 'Nach Angriffsplänen fragen', lager: 'Nach Lager und Kasse fragen',
  verraeter: 'Fragen, wer gegen dich redet', geschaeft: 'Nach dem nächsten Geschäft fragen', firma: 'Nach einem Börsentipp fragen', wer_zahlt: 'Fragen, wer sonst noch zahlt',
};
const DIENSTE = {
  wegschauen: { rest: 120, text: 'Einen halben Tag wegschauen lassen', ok: 'Ich hab heute was im Auge. In beiden.' },
  durchfahrt: { rest: 180, text: 'Durchfahrt an der Sperre kaufen', ok: 'Dein Wagen steht auf der Liste. Fahr langsam, wink nicht.' },
  warnen: { rest: TAG, text: 'Einen Tag lang warnen lassen', ok: 'Ich sitz eh den ganzen Tag am Fenster.' },
  akte: { rest: 60, text: 'Akte verschwinden lassen', ok: 'Im Keller ist es feucht. Papier leidet da sehr.' },
};

// Personen mit fester Rolle. Die ID ist zugleich die ID des gemeinsamen Stands im Mehrspieler.
const AEMTER = {
  'person:kommissar': { ort: 'polizei', rolle: 'kommissar' }, 'person:offizier': { ort: 'kaserne', rolle: 'offizier' }, 'person:beamter': { ort: 'rathaus', rolle: 'beamter' },
  'person:wirt': { ort: 'klub', rolle: 'wirt' }, 'sender:welle': { ort: 'radio', rolle: 'moderator', sender: 'Radio Welle' }, 'sender:pirat': { ort: 'pirat', rolle: 'moderator', sender: 'Piratensender' },
};
const SENDER = ['welle', 'pirat'], FUNKTHEMEN = { welle: ['razzia', 'streifen', 'hitze', 'militaer'], pirat: ['razzia', 'angriff', 'streifen', 'hitze', 'radar'] };
const MELDUNG = { razzia: 'Falsche Razzia melden', sperre: 'Falsche Sperre melden', ruhe: 'Falsche Ruhe melden', geruecht: 'Gerücht streuen' };

// --- Texte ---

const KERN = {
  razzia: {
    ja: ['{wo} gibt es {zeit} eine Razzia.', '{zeit} treten sie {wo} ein paar Türen ein.', 'Auf der Wache packen sie Rammböcke ein. {wo}, {zeit}.', 'Die haben {wo} was vor, {zeit}. Mit Helmen.', '{zeit} wird {wo} aufgeräumt, und zwar nicht von der Müllabfuhr.', 'Räum {wo} auf. {zeit} kommt Besuch mit Dienstmarke.', 'Der Durchsuchungsbefehl ist unterschrieben. Los geht es {zeit}, {wo}.'],
    nein: ['Eine Razzia {wo}? Heute nicht.', '{wo} ist nichts geplant.', 'Keine Razzia {wo}. Die haben Betriebsausflug.', 'Die Rammböcke bleiben im Keller, zumindest {wo}.', '{wo} kannst du heute ruhig schlafen.', 'Von einer Razzia {wo} steht nirgends etwas.'],
  },
  militaer: {
    ja: ['Das Militär rückt {zeit} an. {wo}.', '{wo} stehen {zeit} Soldaten an jeder Ecke.', 'In der Kaserne tanken sie die Laster voll. {wo} geht es {zeit} los.', '{zeit} wird es {wo} olivgrün.', 'Die Generalin hat genug. {zeit} marschieren sie {wo} ein.'],
    nein: ['Das Militär bleibt in der Kaserne, {wo} kommt keiner.', 'Soldaten {wo}? Die spielen Karten.', 'Es gibt keinen Marschbefehl, jedenfalls nicht {wo}.', '{wo} kommt so schnell keine Kolonne.', 'Die Laster stehen auf Klötzen. {wo} passiert nichts.'],
  },
  revier: {
    ja: ['Das Revier {wo} wird ausgetauscht, {zeit}. Die Neuen lachen nie.', '{zeit} kommen {wo} neue Beamte. Strenge.', 'Die alten Kollegen {wo} packen schon ihre Kaffeetassen ein. {zeit} ist Schluss.', '{wo} gibt es {zeit} eine Ablösung. Dein Umschlag kennt die Neuen nicht.', 'Versetzung für alle {wo}, {zeit}. Steht am Schwarzen Brett.'],
    nein: ['{wo} bleibt das Revier, wie es ist.', 'Eine Ablösung {wo} ist kein Thema.', 'Die Beamten {wo} sitzen fest im Sessel.', '{wo} wird niemand versetzt, die haben gerade neue Stühle bekommen.', 'Kein Austausch {wo}. Zu viel Papierkram.'],
  },
  angriff: {
    ja: ['{gruppe} wollen {zeit} zuschlagen, {wo}.', '{zeit} knallt es {wo}. {gruppe} stecken dahinter.', '{gruppe} zählen Patronen. Es geht um das Gebiet {wo}, {zeit}.', 'Stell Leute auf, {wo}. {gruppe} kommen {zeit}.', '{gruppe} haben sich {wo} schon umgesehen. {zeit} kommen sie wieder, dann mit mehr Leuten.', '{wo} wird {zeit} umverteilt, sagen {gruppe}.'],
    nein: ['{wo} plant gerade keiner etwas.', 'Die Banden halten still, {wo} sowieso.', 'Kein Angriff {wo}. Die lecken noch ihre Wunden.', '{wo} bleibt es ruhig, die haben eigene Sorgen.', 'Niemand interessiert sich gerade für dich {wo}. Sei nicht beleidigt.'],
  },
  radar: {
    ja: ['{wo} steht heute ein Blitzer. Ich zeig dir die Stelle auf der Karte.', 'Fahr {wo} langsam, da steht ein grauer Kasten im Busch.', '{wo} blitzen sie heute. Genau hier.', 'Heute lauern sie {wo}. Lächeln oder bremsen.', 'Der Kollege mit dem Radar sitzt {wo}. Er hat Kuchen dabei, das dauert.', 'Siehst du die Stelle? {wo}, gleich hinter dem Schild. Da blitzt es.'],
    nein: ['{wo} blitzt heute keiner.', 'Kein Radar {wo}. Der Apparat ist in Reparatur.', '{wo} kannst du Gas geben, wenn du musst.', 'Die Radarleute sind heute nicht {wo}.'],
  },
  streifen: {
    ja: ['{wo} fahren gerade {zahl} Streifen herum.', 'Ich hab {wo} {zahl} Streifen gezählt.', '{zahl} Streifen {wo}, wenn ich richtig gezählt habe.', '{wo}? {zahl} Streifen, Stand vorhin.', '{zahl} Streifen drehen {wo} ihre Runden.'],
    nein: ['{wo} fährt gerade keine einzige Streife.', 'Keine Streife {wo}. Vermutlich Schichtwechsel.', '{wo} hab ich seit Stunden keinen Beamten gesehen.', 'Polizei {wo}? Fehlanzeige.'],
  },
  hitze: {
    0: ['{wo} ist es ruhig. Fast langweilig.', '{wo} kräht kein Hahn nach dir.', 'Die Beamten {wo} füttern Tauben.', '{wo} ist tote Hose, polizeilich gesehen.'],
    1: ['{wo} schauen sie genauer hin als sonst.', '{wo} ist es lauwarm. Man fragt schon mal nach.', 'Ein bisschen mehr Polizei als früher, {wo}. Noch höflich.', '{wo} notieren sie sich neuerdings Kennzeichen.'],
    2: ['{wo} ist es heiß. Die Neuen verstehen keinen Spaß.', '{wo} würde ich gerade nichts Dummes machen.', 'Die Leute {wo} reden nur noch von der Polizei.', '{wo} wird jeder zweimal angeschaut.'],
    3: ['{wo} brennt die Luft. Sperren, Zivile, alles.', '{wo} ist jeder zweite Passant ein Beamter. Der erste vermutlich auch.', 'Lass dich {wo} nicht blicken, die suchen Streit mit Stempel.', '{wo} geht fast nichts mehr. Sonderkommando.'],
    4: ['{wo} ist Ausnahmezustand.', '{wo} zählen Soldaten die Brötchen.', '{wo} geht gar nichts mehr. Olivgrün, so weit man schaut.'],
  },
  lager: {
    ja: ['{gruppe} haben ihr Lager {wo}. In der Kasse liegen rund {geld}.', 'Schau dir das Haus {wo} an, das gehört {gruppeDat}. Etwa {geld} haben sie flüssig.', '{gruppe} sitzen {wo}, genau dort. Flüssig sind sie mit {geld}, ungefähr.', 'Das Zeug von {gruppeDat} liegt {wo}. Kasse: {geld}, plus Kleingeld.'],
    nein: ['Ein eigenes Haus haben {gruppe} nicht. In der Kasse sind rund {geld}.', '{gruppe} schleppen alles mit sich herum. Etwa {geld}.', '{gruppe} haben um die {geld}. Ein Lager kenne ich nicht.'],
  },
  verraeter: {
    ja: ['Pass auf {name} auf. Da redet jemand zu viel.', '{name} steht auf zwei Gehaltslisten.', 'Frag mal {name}, woher das viele Kleingeld kommt.', '{name} trifft sich mit Leuten, die du nicht magst.', 'Ich würde {name} nichts Wichtiges mehr erzählen.', 'Der Name, den du suchst, ist {name}.'],
    nein: ['Deine Leute halten dicht, soweit ich weiß.', 'Von deinen Leuten redet keiner.', 'Kein Verräter bei dir. Nur Faulpelze.', 'Gegen dich sagt keiner aus. Noch.', 'Deine Truppe ist sauber. Also, in dem Sinn.'],
  },
  geschaeft: {
    ja: ['{zeit} kommt etwas unter den Hammer: „{titel}“.', 'Halt Geld bereit. „{titel}“, {zeit}.', 'Es wird bald geboten: „{titel}“, {zeit}. Von mir hast du das nicht.', '„{titel}“ heißt die Sache, los geht es {zeit}.'],
  },
  firma: {
    0: ['Bei {name} stimmt etwas nicht. Die Zahlen werden nur noch bei geschlossener Tür gelesen.', '{name}? Der Buchhalter kauft Koffer.', 'Wer Papiere von {name} hat, sollte sie nicht vererben wollen.', 'Bei {name} zahlen sie die Rechnungen neuerdings mit Entschuldigungen.', 'Der Direktor von {name} verkauft sein eigenes Paket. Leise.'],
    1: ['Bei {name} passiert gerade gar nichts.', '{name}? Da schläft sogar der Pförtner.', 'Von {name} gibt es nichts Neues, und das bleibt erst mal so.', 'Bei {name} läuft alles wie immer.'],
    2: ['Bei {name} steht etwas Großes an. Der Direktor pfeift im Aufzug.', '{name} bekommt einen Vertrag, von dem noch keiner weiß.', 'Die Leute von {name} kaufen ihre eigenen Papiere. Frag dich, warum.', 'Bei {name} haben sie schon den Schaumwein kaltgestellt.', 'Ich würde mir {name} ansehen, bevor es alle tun.'],
  },
  wer_zahlt: {
    ja: ['Da zahlt noch jemand, ja: {gruppe}.', '{gruppe}. Mehr sag ich nicht.', 'Frag {gruppe}, die Umschläge kennen sich inzwischen.', 'Da kommen Umschläge von {gruppeDat}.', 'Ja, {gruppe} haben sich gemeldet. Mit Bargeld.'],
    nein: ['Sonst zahlt da keiner.', 'Nur du. Ehrenwort.', 'Andere Umschläge? Hab ich keine gesehen.', 'Da ist niemand sonst, leider.', 'Du bist der einzige Sponsor.'],
  },
};
const ANFANG = {
  passant: ['Also:', 'Von mir haben Sie das nicht:', 'Meine Nachbarin sagt:', 'Pst.', 'Hm, warten Sie.', 'Ich will ja nichts sagen, aber:', 'Beim Bäcker hieß es:', ''],
  haendler: ['Kundschaft redet.', 'Zwischen zwei Tomaten gehört:', 'Kaufen Sie was, dann sieht es normal aus.', 'Unter uns:', 'Heute im Angebot:', ''],
  wirt: ['Nach dem dritten Glas reden alle.', 'An Tisch vier hieß es:', 'Trink aus und hör zu.', 'Ich poliere nur Gläser, aber:', 'Der Barhocker hat Ohren.', ''],
  eigene: ['Chefsache.', 'Hab mich umgehört.', 'Du wolltest es wissen:', 'Unter uns zwei:', 'Kurz und knapp:', ''],
  polizist: ['Ich hab nichts gesagt.', 'Dienstlich weiß ich davon nichts.', 'Tu so, als würde ich dir den Weg erklären.', 'Steht im Dienstplan:', 'Schau nicht so auffällig.', ''],
  kommissar: ['Dieses Gespräch findet nicht statt.', 'Ich lese Ihnen nichts vor, ich denke nur laut.', 'Machen Sie die Tür zu.', 'Rein hypothetisch:', 'Die Akte sagt:', ''],
  soldat: ['Befehl ist Befehl, aber:', 'In der Kantine erzählt man:', 'Rühren. Zuhören.', 'Wache schieben macht gesprächig.', ''],
  offizier: ['Lageeinschätzung:', 'Wir haben uns nie getroffen.', 'Auf der Karte im Kasino steht:', 'Nehmen Sie Haltung an.', ''],
  beamter: ['Der Vorgang ist noch nicht öffentlich.', 'Laut Formular 7b:', 'Ich habe Mittagspause, also privat:', 'Der Stempel war noch feucht:', ''],
  rivale: ['Wenn das rauskommt, bin ich Fischfutter.', 'Leise.', 'Ich mag meinen Boss eh nicht.', 'Nicht hier. Na gut, hier.', 'Du hast mich nie gesehen.', ''],
  moderator: ['Nicht auf Sendung:', 'Das Mikro ist aus. Glaub ich.', 'Exklusiv, wie alles bei uns:', ''],
  fremd: ['Schnell, bevor einer schaut.', 'Mein Boss bringt mich um.', 'Dafür krieg ich aber wirklich Ärger.', ''],
};
const SCHLUSS = {
  1: ['Hab ich gehört.', 'Sagt man jedenfalls.', 'Ohne Gewähr.', 'So erzählt es mein Schwager.', 'Kann auch anders sein.', 'Ich war nicht dabei.'],
  2: ['Da bin ich ziemlich sicher.', 'Das kommt aus guter Quelle.', 'Würde ich drauf wetten. Kleines Geld.', 'Hab zweimal nachgefragt.', 'Das passt zu allem, was ich sonst höre.'],
  3: ['Ich schwöre es.', 'Mit eigenen Augen gesehen.', 'Darauf kannst du dich verlassen.', 'Dafür leg ich die Hand ins Feuer.', 'Hundertprozentig.'],
};
// Wer gern erfindet, trägt auch gern dick auf. Ehrliche tun es seltener, aber sie tun es.
const DICK = ['Beim Leben meiner Mutter. Beider Mütter.', 'Hab ich dich je belogen? Eben. Wir kennen uns ja kaum.', 'Das weiß sonst wirklich niemand auf der Welt.', 'Schreib dir das auf, das ist Gold.', 'Ich lüge nie, frag jeden. Außer meine Frau.', 'Das wäre eigentlich das Doppelte wert.'];
const NICHTS = {
  passant: ['Keine Ahnung. Ich wohne hier nur.', 'Tut mir leid, ich schaue nur Fernsehen.', 'Davon weiß ich nichts, ehrlich.', 'Da fragen Sie die Falsche. Oder den Falschen.', 'Ich kenne nicht mal meine Nachbarn.', 'Nö. Aber die Busse sind unpünktlich, falls das hilft.'],
  haendler: ['Ich verkaufe Obst, keine Geheimnisse.', 'Hab nichts gehört. Melonen vielleicht?', 'Heute war nur die Steuer da, und die redet nicht.', 'Nichts. Bei mir wird nur über Preise geschimpft.'],
  wirt: ['Heute waren alle nüchtern. Grauenhaft.', 'Nichts gehört. Die Musik war zu laut.', 'Da weiß mein Tresen auch nichts.', 'Alle reden, keiner sagt was.'],
  eigene: ['Hab nichts gehört, tut mir leid.', 'Keine Ahnung, ehrlich. Ich mach nur meine Arbeit.', 'Weiß ich nicht. Soll ich was erfinden?', 'Da müsste ich raten, und das willst du nicht.'],
  polizist: ['Mir sagt auch keiner was. Ich regle den Verkehr.', 'Steht nicht auf meinem Zettel.', 'Da müsste ich fragen, und dann fragen die mich.', 'Keine Ahnung, ich war krankgeschrieben.'],
  kommissar: ['Darüber liegt mir nichts vor. Ja, auch mich ärgert das.', 'Die Akte ist gerade unterwegs.', 'Nicht meine Abteilung.'],
  soldat: ['Uns sagt man zuletzt Bescheid.', 'Keine Ahnung. Ich schäle Kartoffeln.', 'Geheim. Also so geheim, dass ich es nicht weiß.'],
  offizier: ['Dazu habe ich keine Meldung.', 'Der Generalstab schweigt, und zwar auch mir gegenüber.', 'Kein Befund.'],
  beamter: ['Der Antrag liegt noch oben.', 'Dafür ist Zimmer 214 zuständig. Zimmer 214 ist leer.', 'Kein Vorgang bekannt.'],
  rivale: ['Mir erzählen die nichts. Ich trage nur Kisten.', 'Keine Ahnung, der Boss flüstert neuerdings.', 'Weiß ich nicht. Will ich auch nicht wissen.'],
  moderator: ['Dazu haben wir nur Musik.', 'Meine Quelle ist im Urlaub.', 'Nichts. Aber ich könnte ein Lied spielen.'],
};
const AUSWEICHEN = ['Schwer zu sagen. Schönes Wetter heute, oder?', 'Frag mich das ein andermal.', 'Ach, das. Darüber redet man besser nicht.', 'Da ist gerade alles im Fluss.', 'Ich muss los, meine Katze.', 'Kommt drauf an. Worauf, weiß ich noch nicht.', 'Wieso fragst du ausgerechnet mich?'];
const ZUWENIG = ['Dafür mach ich nicht mal das Fenster auf.', 'Das reicht für ein Kopfschütteln.', 'Leg was drauf, dann fällt mir vielleicht was ein.', 'Für das Geld weiß ich nichts.', 'Mein Gedächtnis ist teurer.', 'Ist das die Anzahlung?'];
const ABLEHNUNG = ['Stecken Sie das weg, bevor ich es sehe.', 'Ich nehme nichts. Nicht mal Rabatt.', 'Falsche Uniform, falscher Mensch.', 'Weitergehen.', 'Ich hab eine Pension, die ich mag.'];
const ANZEIGE = ['Das kommt in den Bericht. Mit Ihrem Namen.', 'Bestechung also. Ich schreibe langsam, buchstabieren Sie bitte.', 'Interessant. Das wird die Kollegen freuen.'];
const ANGEBOT = ['Mir hat jemand Geld geboten. Ich hab abgelehnt, nur damit du es weißt.', 'Da war einer mit einem Umschlag. Ich hab ihm die Tür gezeigt.', 'Jemand wollte mich kaufen. Ich dachte, das interessiert dich.'];
const ZEICHEN = ['trägt einen neuen Anzug', 'hat plötzlich eine teure Uhr', 'schaut dauernd über die Schulter', 'redet schneller als sonst', 'zahlt neuerdings für alle', 'lacht heute über jeden Witz', 'hat neue Schuhe und schaut nicht auf deine'];
const MODERATOR = ['Du bist mein Lieblingshörer. Das sag ich nicht jedem.', 'Wunderbar. Wir bleiben auf derselben Wellenlänge.', 'Großzügig wie immer. Du hörst von uns.', 'Danke, der Sender lebt von Freunden wie dir.'];
const FUNK = {
  welle: ['Und nun das Wetter: heiß, mit Aussicht auf heiß.', 'Der Bürgermeister weist alle Vorwürfe zurück, auch die, die noch keiner erhoben hat.', 'Stau im Zentrum. Ursache ist das Zentrum.', 'Ein entlaufener Papagei beleidigt Passanten. Hinweise bitte höflich.', 'Hörer berichten von verdächtigen Lastern. Andere Hörer fahren sie.', 'Die Polizei bittet um Mithilfe, sagt aber nicht, wobei.', 'Experten rechnen mit steigenden oder fallenden Kursen.', 'Heute vor zehn Jahren ist auch nichts passiert.'],
  pirat: ['Hier ist euer Sender ohne Genehmigung, dafür mit Meinung.', 'Gruß an die Streife, die uns seit drei Tagen sucht. Kalt, ganz kalt.', 'Man hört Dinge. Man sagt nur nicht welche.', 'Der Generator hustet, also kurz: Passt auf euch auf.', 'Wer am Kai einen linken Schuh vermisst, bitte melden.', 'Die nächste Platte widmen wir jemandem, der weiß, warum.', 'Auf der Straße wird viel geredet. Hier auch.'],
};
const FUNKANFANG = { welle: ['Eilmeldung:', 'Wie wir erfahren:', 'Soeben erreicht uns:', 'Aus Kreisen der Behörden:', 'Kurz unterbrochen für eine Nachricht:'], pirat: ['Von der Straße:', 'Ohren auf:', 'Das bringt die Welle natürlich nicht:', 'Ein Vogel hat gezwitschert:', 'Frisch vom Kai:'] };

// --- Helfer ---

const liste = (x) => (x && typeof x[Symbol.iterator] === 'function' && typeof x !== 'string' ? [...(x instanceof Map ? x.values() : x)] : []);
const nimm = (l, z) => l[Math.min(l.length - 1, Math.floor(z() * l.length))];
const gross = (t) => t.replace(/(^|[.!?:]\s+)([a-zäöü])/g, (_, a, b) => a + b.toUpperCase());
const klasse = (h) => (h >= 92 ? 4 : h >= 75 ? 3 : h >= 55 ? 2 : h >= 30 ? 1 : 0);
const nein = (text) => ({ ok: false, text });
const sagt = (name, text) => `${name}: „${text.replaceAll('„', '‚').replaceAll('“', '‘')}“`;
const folge = (text) => { let i = 0; return () => wuerfel(`${text}|${i++}`); };
const schoen = (n) => { const s = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1); return Math.round(n / s) * s; };
const kurzeId = (x) => (typeof x === 'string' && x.length > 0 && x.length <= 40 ? x : null);
const viertelOk = (v) => (typeof v === 'string' && Object.hasOwn(WO, v) ? v : undefined);
const themaOk = (t) => (typeof t === 'string' && Object.hasOwn(FRAGE, t) ? t : null);
const punkt = (o) => (istObjekt(o) && Number.isFinite(o.x) && Number.isFinite(o.y) ? { x: Math.round(o.x), y: Math.round(o.y) } : undefined);

function zeitwort(ab, jetzt) {
  if (ab === null) return 'demnächst';
  const stunden = Math.round((ab - jetzt) / (TAG / 24));
  if (stunden < 2) return 'jeden Moment';
  if (stunden < 24) return `in etwa ${stunden} Stunden`;
  return stunden < 36 ? 'morgen um diese Zeit' : 'übermorgen';
}

export class Spitzel {
  #echt = new Map();        // Eintrag -> { wahr, pruefenAb }
  #personen = new Map();    // figurId -> { name, rolle, viertel, b: { wer: Beziehung }, treffer, fehler, gefragt, tage: { thema: Tag }, forderung, nimmtNichts }
  #toepfe = new Map();      // figurId -> Map wer -> { betrag, bez, bis [ms] }; 'ich', Bande oder 's:<Spielername>'
  #gemeldet = new Set();
  #trend = new Map();
  #vorfaelle = [];
  #stufen = new Map();
  #haelt = new WeakMap();
  #falsch = [];             // untergeschobene Meldungen anderer: { sender, art, viertel, gegen, bis }
  #bote = null;             // eigene Figur, die gerade im Auftrag fragt oder zahlt: { figur, zahlen, zurueck }
  #unterwegs = [];          // Antworten, die erst mit dem Boten ankommen: { e, bote, bis }
  #offen = new Map();       // Fragen an fremde Leute, warten auf Antwort
  #zugaenge = new Map();    // Begrenzung für Ereignisse aus dem Netz
  #raus = [];
  #geaendert = new Set();

  constructor(imperium, stand = null) {
    this.imperium = imperium;
    this.wissen = [];
    this.informanten = new Map();
    this.dienste = [];
    this.radio = [];        // letzte allgemeine Sendungen für alle: { sender, text, zeit }
    this.uhr = 0;
    this.takte = { schnell: 0, langsam: 0 };
    const s = istObjekt(stand) ? stand : {}, jetzt = this.zeit;
    this.geheim = ganz(s.geheim, 0, 1e9, Math.floor(this.zufall() * 1e9));
    this.nummer = ganz(s.nummer, 0, 1e9);
    this.tag = ganz(s.tag, 0, 1e6);
    this.gezahlt = {};      // Sender -> bezahltes Geld, von dem am Ende ein Teil zurückkommt
    this.gesendet = {};     // Sender -> eigene Meldungen heute
    this.slot = {};
    for (const n of SENDER) {
      this.gezahlt[n] = ganz(s.gezahlt?.[n], 0, 1e7);
      this.gesendet[n] = ganz(s.gesendet?.[n], 0, MELDUNGEN);
    }
    for (const p of liste(s.personen).slice(0, HOECHSTENS.personen)) {
      if (!istObjekt(p) || !kurzeId(p.id) || !wert(ROLLEN, p.r)) continue;
      const b = {}, tage = {};
      if (istObjekt(p.b)) for (const [k, v] of Object.entries(p.b).slice(0, 6)) if (k === 'ich' || Object.hasOwn(BANDEN, k)) b[k] = zahl(v, 0, 100, 10);
      if (istObjekt(p.g)) for (const [k, v] of Object.entries(p.g).slice(0, 12)) if (themaOk(k)) tage[k] = ganz(v, 0, 1e6);
      this.#personen.set(p.id, { name: saubererText(p.n, 30) || 'Jemand', rolle: p.r, viertel: viertelOk(p.v), b, tage, treffer: ganz(p.t, 0, 9999), fehler: ganz(p.f, 0, 9999), gefragt: ganz(p.a, 0, 9999), forderung: zahl(p.fo, 0, 100, 0), nimmtNichts: p.x === true });
    }
    for (const i of liste(s.informanten).slice(0, HOECHSTENS.informanten)) {
      const p = istObjekt(i) ? this.#personen.get(i.id) : null;
      if (p) this.informanten.set(i.id, { rolle: p.rolle, viertel: p.viertel, lohnProTag: ganz(i.l, 1, 1e6), treffer: p.treffer, fehler: p.fehler, name: p.name, seit: ganz(i.s, 0, 1e6), berichte: ganz(i.b, 0, 99), versaeumt: ganz(i.v, 0, 5), versetzt: i.x === true, guthaben: Number.isFinite(i.g) ? klemme(Math.round(i.g), -1e7, 1e7) : 0 });
    }
    for (const t of liste(s.toepfe).slice(0, 200)) {
      if (!Array.isArray(t) || !kurzeId(t[0]) || !(t[1] === 'ich' || wert(BANDEN, t[1]))) continue;
      this.#topf(t[0]).set(t[1], { betrag: zahl(t[2], 0, 1e7), bez: zahl(t[3], 0, 100), bis: Math.min(this.ms + 10 * TAG_MS, zahl(t[4], 0, 1e15)) });
    }
    for (const d of liste(s.dienste).slice(0, HOECHSTENS.dienste)) {
      if (!istObjekt(d) || !wert(DIENSTE, d.art) || !kurzeId(d.figur)) continue;
      const dienst = { figur: d.figur, name: saubererText(d.name, 30), art: d.art, rest: zahl(d.rest, 0, DIENSTE[d.art].rest), viertel: viertelOk(d.viertel), ziel: kurzeId(d.ziel) ?? undefined };
      this.dienste.push(dienst);
      this.#haelt.set(dienst, d.h === true);
    }
    for (const w of liste(s.wissen).slice(0, HOECHSTENS.wissen)) {
      if (!istObjekt(w) || !themaOk(w.thema) || !saubererText(w.text, 260)) continue;
      const e = { id: `w${++this.nummer}`, thema: w.thema, text: saubererText(w.text, 260), firma: FIRMEN.includes(w.firma) ? w.firma : undefined, viertel: viertelOk(w.viertel), figur: kurzeId(w.figur) ?? undefined, ort: punkt(w.ort), wert: Number.isFinite(w.wert) ? klemme(w.wert, 0, 1e12) : undefined,
        ja: w.ja === true, ab: Number.isFinite(w.ab) ? jetzt + klemme(w.ab, -1e6, 1e6) : null, gruppe: saubererText(w.gruppe, 24) || undefined, quelle: saubererText(w.quelle, 60) || 'Jemand', von: kurzeId(w.von) ?? '', sicherheit: ganz(w.sicherheit, 1, 3),
        zeit: jetzt - zahl(w.alter, 0, 1e6), gilt: jetzt + zahl(w.gilt, -1e6, 1e6, 0), bestaetigt: typeof w.bestaetigt === 'boolean' ? w.bestaetigt : null };
      this.wissen.push(e);
      this.#echt.set(e, { wahr: w.e === true, pruefenAb: jetzt + zahl(w.p, 0, TAG, 0), bis: zahl(w.m, 0, 1e15, 0) });
    }
  }

  // --- Kleine Zugriffe, alle verkraften ein halbfertiges Imperium ---

  zufall = () => { const z = this.imperium.zufall?.(); return typeof z === 'number' && z >= 0 && z < 1 ? z : Math.random(); };
  get zeit() { return Number.isFinite(this.imperium.zeit) ? this.imperium.zeit : this.uhr; }
  get ms() { const t = this.imperium.jetzt?.(); return Number.isFinite(t) ? t : this.zeit * 1000; }
  get gruppen() { const g = this.imperium.rivalen?.gruppen; return g instanceof Map && g.size ? [...g.keys()].filter((k) => Object.hasOwn(BANDEN, k)) : ['vipern', 'krone']; }
  #hitze(v) { return zahl(this.imperium.hitze?.get?.(v), 0, 100); }
  #stufe(v) { return ganz(this.imperium.einsatzstufe?.(v), 0, 4, klasse(this.#hitze(v))); }
  #figur(id) { return this.imperium.figur?.(id) ?? this.imperium.figuren?.get?.(id) ?? null; }
  #viertelVon(f) { return f && (f.karte ?? 'stadt') === 'stadt' ? viertelBei('stadt', f.x, f.y)?.id : undefined; }
  #melden(text, art = 'info') { this.imperium.melden?.(text, art); }
  #zahlen(n) { return this.#bote ? this.#bote.zahlen(n) : this.imperium.zahlen?.(n, 'bar') === true; }
  #zurueckgeben(n) { if (this.#bote) this.#bote.zurueck(n); else this.imperium.gutschreiben?.(n, 'bar'); }
  #nahe(ort) {
    if (this.#bote) return abstand(KARTEN.stadt.orte[ort], this.#bote.figur) <= NAH * 1.5;
    if (this.imperium.nahe) return this.imperium.nahe(ort);
    const o = KARTEN.stadt.orte[ort], { ich } = this.imperium;
    return !o || !ich || abstand(o, ich) <= NAH * 1.5;
  }
  #gruppenname(g) { return BANDEN[g] ?? g; }
  #eigeneLeute() { return liste(this.imperium.figuren).filter((f) => f.besitzer === 'ich' && EIGENE.includes(f.art) && lebt(f)); }
  #verraeter() { return this.#eigeneLeute().filter((f) => f.merkmale?.includes('verraeter') || this.#undicht(f.id)); }
  /** Eigene Leute, die laut kreise.js für andere arbeiten. */
  #undicht(id) { return this.imperium.kreise?.undicht?.(id) === true; }

  // --- Personen: Rolle, verborgene Eigenschaften, Beziehung ---

  #rolle(id) {
    if (typeof id !== 'string') return null;
    const amt = wert(AEMTER, id);
    if (amt) return amt.rolle;
    const f = this.#figur(id);
    if (!f) return this.#fremdeFigur(id) ? 'fremd' : this.#personen.get(id)?.rolle ?? null;
    if (f === this.imperium.ich || !lebt(f)) return null;
    if (f.besitzer === 'ich') return 'eigene';
    return { passant: 'passant', haendler: 'haendler', kontakt: 'haendler', polizist: 'polizist', soldat: 'soldat', politiker: 'beamter', rivale: 'rivale' }[f.art] ?? (this.#fremdeFigur(id) ? 'fremd' : null);
  }

  #fremdeFigur(id) {
    const fremde = this.imperium.fremde;
    if (!(fremde instanceof Map)) return null;
    for (const [netzId, s] of fremde) { const f = liste(s?.figuren).find((g) => g?.id === id && EIGENE.includes(g.art)); if (f) return { netzId, spieler: s.name, figur: f }; }
    return null;
  }

  #eigenschaften(id) {
    const wurzel = Object.hasOwn(AEMTER, id) ? `amt|${this.imperium.saat ?? ''}` : this.geheim, w = (n) => wuerfel(`${wurzel}|${id}|${n}`);
    const e = { wissen: w('wissen'), ehrlich: 0.15 + 0.85 * w('ehrlich') ** 0.8, gier: w('gier'), mut: w('mut'), treue: w('treue') };
    const merkmale = this.#figur(id)?.merkmale ?? [];
    if (merkmale.includes('gierig')) e.gier = 0.7 + 0.3 * e.gier;
    if (merkmale.includes('treu')) { e.treue = 0.7 + 0.3 * e.treue; e.ehrlich = Math.max(0.6, e.ehrlich); }
    if (merkmale.includes('feige')) e.mut *= 0.35;
    if (merkmale.includes('mutig')) e.mut = 0.65 + 0.35 * e.mut;
    if (merkmale.includes('verraeter')) { e.treue *= 0.25; e.ehrlich *= 0.5; }
    if (Object.hasOwn(AEMTER, id)) { e.wissen = 0.55 + 0.45 * e.wissen; e.gier = Math.max(0.4, e.gier); }
    if (AEMTER[id]?.sender) e.treue = 0.15;
    return e;
  }

  #person(id, rolle = this.#rolle(id)) {
    let p = this.#personen.get(id);
    if (!p) {
      const f = this.#figur(id), amt = wert(AEMTER, id);
      const name = f?.name ?? (amt ? nimm(NAMEN.vor, () => wuerfel(`${this.imperium.saat ?? ''}|${id}|name`)) : 'Jemand');
      p = { name: saubererText(name, 30) || 'Jemand', rolle, viertel: undefined, b: {}, tage: {}, treffer: 0, fehler: 0, gefragt: 0, forderung: 0, nimmtNichts: false };
      this.#personen.set(id, p);
      for (const alt of this.#personen.keys()) {
        if (this.#personen.size <= HOECHSTENS.personen) break;
        if (alt !== id && !this.informanten.has(alt) && !this.dienste.some((d) => d.figur === alt)) { this.#personen.delete(alt); this.#toepfe.delete(alt); }
      }
    }
    p.rolle = rolle ?? p.rolle;
    p.viertel = Object.hasOwn(AEMTER, id) ? this.#viertelVon(KARTEN.stadt.orte[AEMTER[id].ort]) : this.#viertelVon(this.#figur(id)) ?? p.viertel;
    return p;
  }

  /** 0..100. Für die Oberfläche nur in Worten, siehe eindruck(). */
  beziehung(id, wer = 'ich') {
    const gemerkt = this.#personen.get(id)?.b[wer] ?? this.#toepfe.get(id)?.get(wer)?.bez ?? this.#toepfe.get(id)?.get(`s:${wer}`)?.bez;
    if (gemerkt !== undefined) return gemerkt;
    const start = wuerfel(`${this.geheim}|${id}|bez|${wer}`);
    if (wer === 'ich') return Math.round(5 + 12 * start + zahl(this.imperium.konto?.ansehen, 0, 100) * 0.12 + (this.#rolle(id) === 'eigene' ? 20 : 0));
    return Math.round(5 + 45 * start);
  }

  #beziehungPlus(id, n) { const p = this.#person(id); p.b.ich = klemme(Math.round((this.beziehung(id) + n) * 10) / 10, 0, 100); }

  /** Was man der Person ansieht. Gekaufte spielen die alte Beziehung weiter vor. */
  eindruck(id) {
    const rolle = this.#rolle(id);
    if (!rolle) return null;
    const p = this.#personen.get(id), b = this.beziehung(id), gekauft = this.#gekauft(id);
    const auffaellig = p && wuerfel(`${this.geheim}|${id}|zeichen|${this.tag}`) < (gekauft ? 0.5 : 0.12);
    return {
      name: p?.name ?? saubererText(this.#figur(id)?.name, 30), rolle: ROLLEN[rolle].name,
      beziehung: b < 15 ? 'kennt dich kaum' : b < 35 ? 'hat dich schon mal gesehen' : b < 60 ? 'grüßt dich' : b < 85 ? 'vertraut dir' : 'würde für dich lügen',
      zeichen: auffaellig ? nimm(ZEICHEN, () => wuerfel(`${this.geheim}|${id}|was|${this.tag}`)) : '',
      gefragt: p?.gefragt ?? 0, treffer: p?.treffer ?? 0, fehler: p?.fehler ?? 0,
    };
  }

  // --- Verdeckte Gebote ---

  #topf(id) { let t = this.#toepfe.get(id); if (!t) this.#toepfe.set(id, t = new Map()); return t; }

  /** Gewicht = Betrag x (0,5 + Beziehung/100) x Treue; Treue zählt umso mehr, je besser man sich kennt. */
  #gewicht(id, { betrag, bez }) { return betrag * (0.5 + bez / 100) * (1 + 2 * this.#eigenschaften(id).treue * (bez / 100)); }

  #gebote(id) {
    const jetzt = this.ms, amt = wert(AEMTER, id), aus = [];
    for (const [wer, g] of this.#toepfe.get(id) ?? []) if (g.bis > jetzt) aus.push({ wer, ...g });
    if (amt) {
      // Banden bieten bei gemeinsamen Personen aus Zeit und Saat, damit alle im Raum dasselbe sehen.
      const fenster = Math.floor(jetzt / (2 * TAG_MS)), solo = !(this.imperium.fremde?.size > 0) && !aus.some((g) => g.wer.startsWith('s:'));
      const mal = solo ? 1 + Math.min(12, zahl(this.imperium.vermoegen, 0, 1e12) / 40000) : 1;
      for (const b of ['vipern', 'krone']) {
        const w = (n) => wuerfel(`${this.imperium.saat ?? ''}|${id}|${b}|${fenster}|${n}`);
        if (w('da') < (amt.sender ? 0.6 : 0.2)) aus.push({ wer: b, betrag: Math.round(ROLLEN[amt.rolle].lohn * (0.4 + 1.8 * w('betrag') ** 2) * mal), bez: 10 + 35 * w('bez'), bis: jetzt + 1 });
      }
    }
    return aus;
  }

  /** Wer die Person gerade in der Tasche hat. Bei Gleichstand entscheidet der Name. */
  #chef(id) {
    let bester = null;
    for (const g of this.#gebote(id)) {
      const gewicht = this.#gewicht(id, g), name = g.wer === 'ich' ? String(this.imperium.name ?? '') : g.wer.replace(/^s:/, '');
      if (!bester || gewicht > bester.gewicht || (gewicht === bester.gewicht && name < bester.name)) bester = { wer: g.wer, gewicht, name };
    }
    return bester?.wer ?? null;
  }

  #gekauft(id) { const c = this.#chef(id); return c !== null && c !== 'ich'; }

  /** Eigene Zahlung merken und bei gemeinsamen Personen den anderen Geräten mitteilen. */
  #bieten(id, betrag, tage = 1) {
    const topf = this.#topf(id), alt = topf.get('ich'), jetzt = this.ms;
    const rest = alt && alt.bis > jetzt ? alt.betrag * (alt.bis - jetzt) / (tage * TAG_MS) : 0;
    const g = { betrag: Math.round(betrag + Math.min(rest, alt?.betrag ?? 0)), bez: Math.round(this.beziehung(id)), bis: jetzt + tage * TAG_MS };
    topf.set('ich', g);
    if (!Object.hasOwn(AEMTER, id)) return;
    this.#geaendert.add(id);
    const name = AEMTER[id].sender ? 'sender' : 'schmiergeld';
    this.#senden(name, { was: 'gebot', id, betrag: g.betrag, bez: g.bez, bis: g.bis });
  }

  #senden(name, daten) { if (this.#raus.length < 40) this.#raus.push({ name, daten }); }

  // --- Was wirklich stimmt ---

  #kommendes() {
    const jetzt = this.zeit, aus = [], i = this.imperium;
    const dazu = (thema, viertel, ab, gruppe, fest = true) => {
      if (!viertelOk(viertel) || aus.some((e) => e.thema === thema && e.viertel === viertel && Math.abs(e.ab - ab) < 60)) return;
      aus.push({ thema, viertel, ab, gruppe, key: `${thema}|${viertel}|${Math.floor(fest ? ab / 30 : jetzt / 480)}` });
    };
    for (const g of this.#geplant()) {
      if (!istObjekt(g) || !KOMMEND.includes(g.typ) || !Number.isFinite(g.wann) || g.wann < jetzt) continue;
      dazu(g.typ, g.viertel ?? this.#viertelVonZiel(g.ziel), g.wann, g.typ === 'angriff' ? g.gruppe ?? g.von ?? 'vipern' : undefined);
    }
    if (i.razzia && !i.razzia.bis && i.razzia.los >= jetzt) dazu('razzia', i.razzia.viertel ?? this.#viertelVonZiel(i.razzia.ziel), i.razzia.los);
    // Die Pläne der Banden stehen offen nur im inneren Stand von rivalen.js, `gruppen` zeigt bloß Bekanntes.
    const st = i.rivalen?.st;
    for (const [name, g] of istObjekt(st?.g) ? Object.entries(st.g) : []) if (g?.plan?.typ === 'angriff') dazu('angriff', g.plan.viertel, jetzt + Math.max(1, zahl(g.plan.ab - st.zug, 0, 100, 1)) * ZUG, name);
    for (const f of liste(i.figuren)) if (f.art === 'rivale' && f.auftrag?.typ === 'angriff' && f.auftrag.viertel && lebt(f)) dazu('angriff', f.auftrag.viertel, jetzt + 15, f.besitzer);
    for (const v of VIERTEL) {
      const h = this.#hitze(v), stufe = this.#stufe(v), t = this.#trend.get(v)?.steigung ?? 0;
      for (const [thema, schwelle, ziel] of [['revier', 55, 2], ['militaer', 92, 4]]) {
        if (stufe >= ziel) continue;
        if (h >= schwelle) dazu(thema, v, jetzt + 45 * (ziel - stufe), undefined, false);
        else if (t > 0.005 && (schwelle - h) / t < TAG) dazu(thema, v, jetzt + (schwelle - h) / t + 45, undefined, false);
      }
    }
    return aus;
  }

  /** Ein Viertel fürs Gerede: meistens eins, das den Spieler angeht (Zuhause, eigene Gebiete, wo er steht), sonst irgendeins der großen Stadt. */
  #irgendwo(z) {
    const i = this.imperium, nah = [i.rivalen?.heim?.() ?? this.#viertelVon(KARTEN.stadt.orte.versteck), this.#viertelVon(i.ich), ...[...(i.gebiete ?? [])].filter(([, g]) => g?.besitzer === 'ich').map(([v]) => v)].filter((v) => VIERTEL.includes(v));
    return nimm(nah.length && z() < 0.6 ? [...new Set(nah)] : VIERTEL, z);
  }

  #geplant() { const g = this.imperium.geplant; return liste(typeof g === 'function' ? g.call(this.imperium) : g); }

  /** Militär steht schon da oder das Revier ist schon ausgetauscht. */
  #schonDa(thema, v) { return (thema === 'militaer' && this.#stufe(v) >= 4) || (thema === 'revier' && this.#stufe(v) >= 2); }

  #viertelVonZiel(ziel) {
    if (viertelOk(ziel)) return ziel;
    const platz = KARTEN.stadt.bauplaetze.find((b) => b.id === ziel);
    return platz?.viertel ?? this.#viertelVon(wert(KARTEN.stadt.orte, ziel) ?? this.#figur(ziel) ?? KARTEN.stadt.orte.versteck);
  }

  #streifen(v) {
    const da = (f) => this.#viertelVon(f) === v;
    return liste(this.imperium.logistik?.fahrzeuge).filter((f) => f?.art === 'streife' && da(f)).length
      + liste(this.imperium.figuren).filter((f) => (f.art === 'polizist' || f.art === 'soldat') && lebt(f) && da(f)).length;
  }

  /** `radar` zeigt nur bekannte Fallen, `_fallen` alle von heute. */
  #radar() { return liste(this.imperium.fahren?._fallen ?? this.imperium.fahren?.radar).filter((r) => punkt(r)); }
  #haeuser(gruppe) { return KARTEN.stadt.bauplaetze.filter((b) => this.imperium.bauten?.get?.(b.id)?.besitzer === gruppe); }
  #kasse(gruppe) { return zahl(this.imperium.rivalen?.gruppen?.get?.(gruppe)?.geld, 0, 1e12); }
  #naechstesGeschaeft(weiter = 0) {
    if (typeof this.imperium.jetzt !== 'function') return null;
    const jetzt = this.ms;
    let nr = Math.floor(jetzt / ABSTAND), g = geschaeftImFenster(nr, this.imperium.saat);
    if (g.beginnt <= jetzt) g = geschaeftImFenster(++nr, this.imperium.saat);
    return weiter ? geschaeftImFenster(nr + weiter, this.imperium.saat) : g;
  }

  /** Was mit einer Firma wirklich geschieht: wert 0 schlecht, 1 ruhig, 2 gut. Verlässt diese Klasse nie, nur als Satz einer Person. */
  #firmenlage(id, ms = this.ms) {
    const s = schicksal(id, ms, this.imperium.saat), wert = s.beginnt - ms > STUNDE_MS ? 1 : { pleite: 0, krise: 0, aufschwung: 2, hoehenflug: 2 }[s.art] ?? 1;
    return { firma: id, wert, von: s.beginnt, bis: wert === 1 ? ms + 1.5 * STUNDE_MS : s.endet };
  }
  #kennt(wer) { return [...FIRMEN].sort((a, b) => wuerfel(`${this.geheim}|${wer}|kennt|${a}`) - wuerfel(`${this.geheim}|${wer}|kennt|${b}`)).slice(0, KENNT); }
  #firmentipp(firma, wert) { return this.#aussage('firma', { firma, wert, ja: wert !== 1, name: firmenname(firma, this.ms, this.imperium.saat) }); }

  #stimmt(a) {
    const jetzt = this.zeit;
    switch (a.thema) {
      case 'hitze': return klasse(this.#hitze(a.viertel)) === a.wert;
      case 'streifen': return Math.abs(this.#streifen(a.viertel) - a.wert) <= (a.wert === 0 ? 0 : 1);
      case 'radar': return a.ja ? this.#radar().some((r) => abstand(r, a.ort) < 150) : !this.#radar().some((r) => this.#viertelVon(r) === a.viertel);
      case 'lager': {
        if (a.ort) return this.#haeuser(a.gruppe).some((b) => abstand(b, a.ort) < 60);
        const kasse = this.#kasse(a.gruppe);
        return !this.#haeuser(a.gruppe).length && Math.abs(kasse - a.wert) <= Math.max(100, kasse * 0.4);
      }
      case 'verraeter': return a.ja ? this.#verraeter().some((f) => f.id === a.figur) : !this.#verraeter().length;
      case 'geschaeft': { const g = this.#naechstesGeschaeft(); return Boolean(g) && g.titel === a.titel && Math.abs(jetzt + (g.beginnt - this.ms) / 1000 - (a.ab ?? jetzt)) < 90; }
      case 'firma': return this.#firmenlage(a.firma).wert === a.wert;
      case 'wer_zahlt': { const andere = this.#gebote(a.figur).filter((g) => g.wer !== 'ich').map((g) => g.wer.replace(/^s:/, '')); return a.ja ? andere.includes(a.gruppe) : !andere.length; }
      default: {
        if (this.#schonDa(a.thema, a.viertel)) return a.ja;
        const e = this.#kommendes().filter((k) => k.thema === a.thema && k.viertel === a.viertel);
        return a.ja ? e.some((k) => (a.ab === null || Math.abs(k.ab - a.ab) <= 75) && (!a.gruppe || k.gruppe === a.gruppe)) : !e.some((k) => k.ab <= a.gilt);
      }
    }
  }

  // --- Aussagen: Wahrheit und Erfindung kommen aus denselben Formen ---

  #aussage(thema, felder) {
    const jetzt = this.zeit, a = { thema, ja: true, ab: null, ...felder };
    a.gilt = jetzt + ({ streifen: 120, lager: 3 * TAG, verraeter: 4 * TAG, wer_zahlt: 2 * TAG, firma: 5400 }[thema] ?? TAG);
    if (KOMMEND.includes(thema) && a.ja) a.gilt = (a.ab ?? jetzt + TAG) + 80;
    if (thema === 'geschaeft') a.gilt = (a.ab ?? jetzt + 180) + 90;
    return a;
  }

  #ungefaehr(ab, z) { const jetzt = this.zeit; return z() < 0.2 ? null : Math.max(jetzt, Math.round(jetzt + (ab - jetzt) * (0.85 + 0.3 * z()))); }

  #wahrheit(thema, viertel, z, ziel) {
    const jetzt = this.zeit;
    switch (thema) {
      case 'hitze': return this.#aussage(thema, { viertel, wert: klasse(this.#hitze(viertel)) });
      case 'streifen': { const n = this.#streifen(viertel); return this.#aussage(thema, { viertel, wert: n, ja: n > 0 }); }
      case 'radar': {
        const alle = this.#radar();
        if (!alle.length) return this.#aussage(thema, { viertel, ja: false });
        const hier = alle.filter((r) => this.#viertelVon(r) === viertel), r = nimm(hier.length ? hier : alle, z);
        return this.#aussage(thema, { viertel: this.#viertelVon(r) ?? viertel, ort: punkt(r) });
      }
      case 'lager': {
        const gruppe = nimm(this.gruppen, z), haus = this.#haeuser(gruppe), geld = schoen(this.#kasse(gruppe) * (0.8 + 0.4 * z()));
        if (!haus.length) return this.#aussage(thema, { gruppe, wert: geld, ja: false });
        const b = nimm(haus, z);
        return this.#aussage(thema, { gruppe, wert: geld, viertel: b.viertel, ort: punkt(b) });
      }
      case 'verraeter': { const v = this.#verraeter(); const f = v.length ? nimm(v, z) : null; return this.#aussage(thema, f ? { figur: f.id, name: f.name } : { ja: false }); }
      case 'geschaeft': { const g = this.#naechstesGeschaeft(); return g ? this.#aussage(thema, { titel: g.titel, ab: Math.round(jetzt + (g.beginnt - this.ms) / 1000) }) : null; }
      case 'firma': {
        // Jeder hört in den Firmen, die er kennt, früher oder später davon. Manches ist beim Erzählen schon vorbei.
        const ms = this.ms - (z() < VERALTET ? (0.75 + 1.25 * z()) * STUNDE_MS : 0), kennt = this.#kennt(ziel);
        const l = kennt.map((f) => this.#firmenlage(f, ms)).filter((s) => s.wert !== 1 && ms >= s.von + (s.bis - s.von) * (0.9 * wuerfel(`${this.geheim}|${ziel}|hoert|${s.firma}|${s.von}`) - 0.3));
        if (!l.length) return this.#firmentipp(nimm(kennt, z), 1);
        const s = nimm(l, z), irrt = wuerfel(`${this.imperium.saat ?? ''}|irrt|${s.firma}|${s.von}`) < IRRTUM[AKTIEN.find((a) => a.id === s.firma).klasse];
        return this.#firmentipp(s.firma, irrt ? 2 - s.wert : s.wert);
      }
      case 'wer_zahlt': { const g = this.#gebote(ziel).filter((x) => x.wer !== 'ich').sort((a, b) => b.betrag - a.betrag)[0]; return this.#aussage(thema, { figur: ziel, ...(g ? { gruppe: g.wer.replace(/^s:/, '') } : { ja: false }) }); }
      default: {
        if (this.#schonDa(thema, viertel)) return this.#aussage(thema, { viertel, ab: jetzt });
        const alle = this.#kommendes().filter((e) => e.thema === thema).sort((a, b) => a.ab - b.ab), e = alle.find((k) => k.viertel === viertel) ?? alle[0];
        return this.#aussage(thema, e ? { viertel: e.viertel, ab: this.#ungefaehr(e.ab, z), gruppe: e.gruppe } : { viertel, ja: false });
      }
    }
  }

  #erfinden(thema, viertel, z, ziel) {
    const jetzt = this.zeit;
    switch (thema) {
      case 'hitze': return this.#aussage(thema, { viertel, wert: nimm([0, 0, 1, 1, 2, 2, 3], z) });
      case 'streifen': { const n = nimm([0, 1, 1, 2, 2, 3, 4, 5], z); return this.#aussage(thema, { viertel, wert: n, ja: n > 0 }); }
      case 'radar': {
        if (z() < 0.15) return this.#aussage(thema, { viertel, ja: false });
        const kanten = liste(KARTEN.stadt.strassen?.kanten).filter((k) => k.art === 'haupt' || k.art === 'schnell'), hier = kanten.filter((k) => k.viertel === viertel);
        const k = nimm(hier.length ? hier : kanten, z), knoten = (id) => liste(KARTEN.stadt.strassen?.knoten).find((n) => n.id === id);
        const a = knoten(k?.von), b = knoten(k?.nach), t = 0.2 + 0.6 * z();
        if (!a || !b) return this.#aussage(thema, { viertel, ja: false });
        const ort = punkt({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
        return this.#aussage(thema, { viertel: this.#viertelVon(ort) ?? viertel, ort });
      }
      case 'lager': {
        const gruppe = nimm(this.gruppen, z), wertGeld = schoen(Math.max(300, this.#kasse(gruppe)) * (0.3 + 2.2 * z()));
        if (z() < 0.3) return this.#aussage(thema, { gruppe, wert: wertGeld, ja: false });
        const b = nimm(KARTEN.stadt.bauplaetze, z);
        return this.#aussage(thema, { gruppe, wert: wertGeld, viertel: b.viertel, ort: punkt(b) });
      }
      case 'verraeter': { const l = this.#eigeneLeute(); const f = l.length && z() < 0.65 ? nimm(l, z) : null; return this.#aussage(thema, f ? { figur: f.id, name: f.name } : { ja: false }); }
      case 'geschaeft': { const g = this.#naechstesGeschaeft(2 + Math.floor(z() * 20)); return g ? this.#aussage(thema, { titel: g.titel, ab: Math.round(jetzt + 20 + z() * 160) }) : null; }
      case 'firma': return this.#firmentipp(nimm(this.#kennt(ziel), z), nimm([0, 1, 1, 1, 2], z));
      case 'wer_zahlt': return this.#aussage(thema, { figur: ziel, ...(z() < 0.35 ? { gruppe: nimm(this.gruppen, z) } : { ja: false }) });
      default:
        if (z() < 0.4) return this.#aussage(thema, { viertel, ja: false });
        return this.#aussage(thema, { viertel, ab: this.#ungefaehr(jetzt + 40 + z() * 240, z), gruppe: thema === 'angriff' ? nimm(this.gruppen, z) : undefined });
    }
  }

  #luege(thema, viertel, z, ziel) {
    for (let i = thema === 'firma' ? 10 : 0; i < 12; i++) { const a = this.#erfinden(thema, viertel, z, ziel); if (a && !this.#stimmt(a)) return a; }
    return null;
  }

  #kern(a, z) {
    const formen = KERN[a.thema], vorlage = nimm(a.thema === 'hitze' || a.thema === 'firma' ? formen[a.wert] : a.ja ? formen.ja : formen.nein ?? formen.ja, z);
    const gruppe = this.#gruppenname(a.gruppe ?? ''), spieler = a.gruppe && !Object.hasOwn(BANDEN, a.gruppe);
    const werte = { wo: WO[a.viertel] ?? 'hier', zeit: zeitwort(a.ab, this.zeit), zahl: a.wert === 1 ? 'eine' : a.wert, geld: dollar(a.wert ?? 0), name: a.name, titel: a.titel,
      gruppe: spieler ? `die Leute von ${gruppe}` : gruppe, gruppeDat: spieler ? `den Leuten von ${gruppe}` : gruppe.replace(/^die Leute/, 'den Leuten').replace(/^die /, 'den ') };
    return gross(vorlage.replace(/\{(\w+)\}/g, (_, n) => werte[n] ?? '').replace('eine Streifen', 'eine Streife').replace(/fahren gerade eine Streife/, 'fährt gerade eine Streife').replace(/^eine Streife drehen (.*) ihre Runden/, 'eine Streife dreht $1 ihre Runden'));
  }

  #eintragen(a, von, quelle, sicherheit, text, z = this.zufall) {
    const jetzt = this.zeit, wahr = this.#stimmt(a);
    const e = { id: `w${++this.nummer}`, thema: a.thema, text, firma: a.firma, viertel: a.viertel, figur: a.figur, ort: a.ort, wert: a.wert, ja: a.ja, ab: a.ab, gruppe: a.gruppe, quelle, von, sicherheit, zeit: jetzt, gilt: a.gilt, bestaetigt: null };
    this.#echt.set(e, { wahr, pruefenAb: jetzt + (a.thema === 'hitze' ? 60 + 120 * z() : a.thema === 'streifen' ? 15 + 30 * z() : 0), bis: a.thema === 'firma' ? this.#firmenlage(a.firma).bis : 0 });
    this.wissen.push(e);
    while (this.wissen.length > HOECHSTENS.wissen) this.#echt.delete(this.wissen.shift());
    return e;
  }

  /** Was eine Person zu einem Thema von sich gibt: { a, sicherheit } oder { satz } ohne verwertbaren Inhalt. */
  #antwort(id, p, thema, { viertel, mehr = 0, ziel } = {}) {
    // Zu Firmen bleibt jeder zwei Stunden bei seiner Geschichte, sonst ließe sich die Wahrheit durch Nachfragen auszählen.
    if (thema === 'firma') ziel = id;
    const z = thema === 'firma' ? folge(`${this.geheim}|firma|${id}|${Math.floor(this.ms / (2 * STUNDE_MS))}`) : this.zufall, r = ROLLEN[p.rolle], e = this.#eigenschaften(id), bez = this.beziehung(id), ehrlich = klemme(e.ehrlich + (bez - 30) / 250, 0.05, 0.98);
    const v = viertelOk(viertel) ?? p.viertel ?? this.#irgendwo(z);
    const lautstark = () => (z() < 0.35 + 0.4 * e.mut ? 3 : z() < 0.6 ? 2 : 1);
    if (this.#undicht(id) ? z() < 0.7 : this.#gekauft(id) && z() < 0.8 - 0.55 * e.treue * (bez / 100)) {
      const a = z() < 0.35 ? null : this.#luege(thema, v, z, ziel);
      return a ? { a, sicherheit: lautstark(), dick: 0.3 } : { satz: nimm(AUSWEICHEN, z) };
    }
    const selbst = thema === 'verraeter' && this.#figur(id)?.besitzer === 'ich' && (this.#figur(id)?.merkmale?.includes('verraeter') || this.#undicht(id));
    if (selbst) { const andere = this.#eigeneLeute().filter((f) => f.id !== id); return { a: this.#aussage(thema, andere.length && z() < 0.6 ? { figur: nimm(andere, z).id } : { ja: false }), sicherheit: 3, dick: 0.4 }; }
    let kann = (thema === 'wer_zahlt' && ziel === id ? 1 : (r.kann[thema] ?? 0) * (0.35 + 0.9 * e.wissen) * (1 + 0.15 * mehr));
    if (r.lokal && v !== p.viertel) kann *= 0.4;
    const weiss = z() < Math.min(0.97, kann);
    if (weiss && z() < 0.5 + 0.5 * ehrlich) return { a: this.#wahrheit(thema, v, z, ziel), sicherheit: z() < 0.2 ? 1 : z() < 0.35 + 0.35 * e.mut ? 3 : 2, dick: 0.08 };
    // Gerüchte machen die Runde: Leute aus einem Viertel erzählen am selben Tag denselben Unsinn.
    if (!weiss && r.lokal && z() < 0.25) return { a: this.#erfinden(thema, v, folge(`${this.geheim}|geruecht|${v}|${thema}|${this.tag}`), ziel), sicherheit: z() < 0.7 ? 1 : 2, dick: 0.05 };
    if (z() < ehrlich) return { satz: nimm(NICHTS[p.rolle] ?? NICHTS.passant, z), ehrlich: e.ehrlich > 0.75 };
    return { a: this.#erfinden(thema, v, z, ziel), sicherheit: lautstark(), dick: 0.4 };
  }

  #satz(p, { a, sicherheit, dick = 0 }) {
    const z = this.zufall;
    if (a.figur && a.thema === 'verraeter') a.name ??= this.#figur(a.figur)?.name;
    return [nimm(ANFANG[p.rolle], z), this.#kern(a, z), z() < dick ? nimm(DICK, z) : nimm(SCHLUSS[sicherheit], z)].filter(Boolean).join(' ');
  }

  #quellenname(id, p) { return Object.hasOwn(AEMTER, id) && AEMTER[id].sender ? `${p.name} (${AEMTER[id].sender})` : `${p.name} (${ROLLEN[p.rolle].name})`; }

  #berichten(id, p, antwort) {
    if (!antwort.a) return null;
    const text = this.#satz(p, antwort), e = this.#eintragen(antwort.a, id, this.#quellenname(id, p), antwort.sicherheit, text);
    this.#melden(sagt(p.name, text), 'info');
    return e;
  }

  // --- Ablauf ---

  tick(dt) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    this.uhr += dt;
    for (const d of this.dienste) { d.rest -= dt; if (d.rest <= 0) this.#dienstEnde(d); }
    if (this.dienste.some((d) => d.rest <= 0)) this.dienste = this.dienste.filter((d) => d.rest > 0);
    if ((this.takte.schnell += dt) >= 2) { this.takte.schnell = 0; this.#beobachten(); this.#ankommen(); this.#notrufe(); this.#funken(); this.#zuSpaet(); }
    if ((this.takte.langsam += dt) >= 10) { this.#trendMessen(this.takte.langsam); this.takte.langsam = 0; this.#umhoeren(); }
  }

  #trendMessen(dt) {
    for (const v of VIERTEL) {
      const h = this.#hitze(v), t = this.#trend.get(v);
      this.#trend.set(v, { h, steigung: t ? t.steigung * 0.85 + ((h - t.h) / dt) * 0.15 : 0 });
    }
  }

  /** Informanten und bezahlte Warner melden sich von selbst. */
  #umhoeren() {
    const kommt = this.#kommendes(), jetzt = this.zeit;
    const ohren = [...this.informanten.entries()].map(([id, i]) => ({ id, i, p: this.#person(id, i.rolle) }));
    for (const d of this.dienste) if (d.art === 'warnen' && !this.informanten.has(d.figur)) ohren.push({ id: d.figur, warner: this.#haelt.get(d), p: this.#person(d.figur) });
    for (const { id, i, p, warner } of ohren) {
      const r = ROLLEN[p.rolle], e = this.#eigenschaften(id), z = this.zufall;
      for (const k of kommt) {
        const key = `${id}|${k.key}`;
        if (this.#gemeldet.has(key)) continue;
        let chance = Math.min(0.97, (r.kann[k.thema] ?? 0) * (0.35 + 0.9 * e.wissen) * 1.3);
        if (r.lokal && k.viertel !== p.viertel) chance *= 0.2;
        if (warner !== undefined) chance = warner && k.viertel === p.viertel && (k.thema === 'razzia' || k.thema === 'angriff') ? 0.75 : 0;
        if (wuerfel(`${this.geheim}|${key}|weiss`) >= chance || k.ab - jetzt > 60 + 180 * wuerfel(`${this.geheim}|${key}|wann`)) continue;
        this.#gemeldet.add(key);
        if (i) i.berichte++;
        if (this.#gekauft(id) && z() < 0.85) {
          const a = z() < 0.5 ? null : this.#luege(k.thema, k.viertel, z);
          if (a) this.#berichten(id, p, { a, sicherheit: 3 });
          continue;
        }
        this.#berichten(id, p, { a: this.#aussage(k.thema, { viertel: k.viertel, ab: this.#ungefaehr(k.ab, z), gruppe: k.gruppe }), sicherheit: z() < 0.4 ? 3 : 2, dick: 0.08 });
      }
      // Einmal am Tag etwas aus dem Alltag, damit der Lohn verdient aussieht.
      const key = `${id}|tag|${this.tag}`;
      if (i && !this.#gemeldet.has(key) && (this.uhr % TAG) / TAG > wuerfel(`${key}|${this.geheim}`) * 0.8) {
        this.#gemeldet.add(key);
        const themen = Object.keys(r.kann).filter((t) => t !== 'wer_zahlt');
        let rest = z() * themen.reduce((s, t) => s + r.kann[t], 0);
        const thema = themen.find((t) => (rest -= r.kann[t]) <= 0) ?? themen[0];
        this.#berichten(id, p, this.#antwort(id, p, thema));
      }
    }
    if (this.#gemeldet.size > 400) this.#gemeldet = new Set([...this.#gemeldet].slice(-200));
  }

  #notrufe() {
    const rufe = [...liste(this.imperium.einsaetze), ...this.#geplant().filter((g) => g?.typ === 'notruf' || g?.typ === 'einsatz').map((g) => ({ viertel: g.viertel, ab: g.wann, anzahl: g.anzahl }))];
    for (const e of rufe) {
      const viertel = viertelOk(e?.viertel) ?? this.#viertelVon(e), key = `ruf|${viertel}|${Math.round(zahl(e?.ab, 0, 1e12) / 20)}`;
      if (!viertel || this.#gemeldet.has(key)) continue;
      this.#gemeldet.add(key);
      for (const [id, i] of this.informanten) {
        if ((i.rolle !== 'polizist' && i.viertel !== viertel) || this.#gekauft(id)) continue;
        const p = this.#person(id, i.rolle), text = `Gerade kam ein Anruf rein, ${WO[viertel]}. Die Streife fährt los.`;
        this.#eintragen(this.#aussage('streifen', { viertel, wert: 1 + ganz(e.anzahl, 1, 4) }), id, this.#quellenname(id, p), 3, text);
        this.#melden(sagt(p.name, text), 'schlecht');
        break;
      }
    }
  }

  /** Vergleicht Aussagen mit dem, was der Spieler selbst mitbekommt. */
  #beobachten() {
    const i = this.imperium, jetzt = this.zeit, ich = this.#viertelVon(i.ich), sichtbar = new Set(this.#eigeneLeute().map((f) => this.#viertelVon(f)));
    if (ich) sichtbar.add(ich);
    if (i.razzia?.bis && this.razziaBis !== i.razzia.bis) { this.razziaBis = i.razzia.bis; this.#vorfall('razzia', i.razzia.viertel ?? this.#viertelVonZiel(i.razzia.ziel)); }
    for (const f of liste(i.figuren)) if (f.art === 'rivale' && f.auftrag?.typ === 'angriff' && f.auftrag.viertel && this.#viertelVon(f) === f.auftrag.viertel) this.#vorfall('angriff', f.auftrag.viertel, f.besitzer);
    for (const v of VIERTEL) {
      const neu = this.#stufe(v), alt = this.#stufen.get(v) ?? neu;
      if (alt < 4 && neu >= 4) this.#vorfall('militaer', v);
      if (alt < 2 && neu >= 2) { this.#vorfall('revier', v); this.#abloesung(v); }
      this.#stufen.set(v, neu);
    }
    for (const r of i.fahren?._fallen ? liste(i.fahren.radar) : []) if (punkt(r)) this.ereignis('blitzer', r);
    for (const e of this.wissen) {
      if (e.bestaetigt !== null) continue;
      const { wahr, pruefenAb, bis } = this.#echt.get(e), nahDran = (weite) => e.ort && i.ich && ich && abstand(i.ich, e.ort) < weite;
      if (KOMMEND.includes(e.thema)) {
        const merktMan = e.thema === 'razzia' || sichtbar.has(e.viertel) || (e.thema === 'angriff' && i.gebiete?.get?.(e.viertel)?.besitzer === 'ich');
        const da = this.#schonDa(e.thema, e.viertel) || this.#vorfaelle.some((f) => f.thema === e.thema && f.viertel === e.viertel && f.zeit >= e.zeit && f.zeit <= e.gilt && (!e.ja || !e.gruppe || !f.gruppe || f.gruppe === e.gruppe));
        if (da && merktMan) this.#klaeren(e, e.ja);
        else if (jetzt > e.gilt && jetzt < e.gilt + 6 && merktMan && !(i.gunst?.polizei > 0 && e.thema === 'razzia')) this.#klaeren(e, !e.ja);
      } else if (e.thema === 'hitze' || e.thema === 'streifen') {
        if (ich === e.viertel && jetzt >= pruefenAb && jetzt <= e.gilt) this.#klaeren(e, wahr);
      } else if (e.thema === 'radar') {
        if (e.ja && jetzt <= e.gilt && nahDran(110)) this.#klaeren(e, wahr);
      } else if (e.thema === 'lager') {
        if (jetzt <= e.gilt && nahDran(220)) this.#klaeren(e, wahr);
      } else if (e.thema === 'geschaeft') {
        if (jetzt > (e.ab ?? e.gilt - 60)) this.#klaeren(e, wahr);
      } else if (e.thema === 'firma') {
        if (this.ms > bis) this.#klaeren(e, wahr);      // Die Geschichte ist zu Ende, der Kurs hat sie allen erzählt
      }
    }
    this.#vorfaelle = this.#vorfaelle.filter((f) => jetzt - f.zeit < 2 * TAG).slice(-40);
  }

  #vorfall(thema, viertel, gruppe) {
    const letzter = this.#vorfaelle.findLast((f) => f.thema === thema && f.viertel === viertel && f.gruppe === gruppe);
    if (letzter && this.zeit - letzter.zeit < 60) return;
    this.#vorfaelle.push({ thema, viertel, gruppe, zeit: this.zeit });
  }

  #klaeren(e, wahr) {
    e.bestaetigt = wahr;
    const p = this.#personen.get(e.von), i = this.informanten.get(e.von);
    // „Es passiert nichts“ stimmt fast immer und zählt deshalb nicht als Treffer.
    if (wahr && !e.ja && KOMMEND.includes(e.thema)) return;
    for (const x of [p, i]) if (x) { if (wahr) x.treffer++; else x.fehler++; }
    if (i) this.#melden(wahr ? `Was ${i.name} erzählt hat, stimmte.` : `Was ${i.name} erzählt hat, stimmte nicht.`, wahr ? 'gut' : 'schlecht');
  }

  /** Neue Beamte im Viertel: Wer dort auf der Liste stand, ist versetzt. */
  #abloesung(v) {
    for (const [id, i] of this.informanten) if (i.rolle === 'polizist' && i.viertel === v) i.versetzt = true;
    for (const d of this.dienste) if (d.viertel === v && (d.art === 'wegschauen' || d.art === 'durchfahrt') && this.#personen.get(d.figur)?.rolle === 'polizist') this.#haelt.set(d, false);
  }

  /** Von außen gemeldet: was die Regeln wissen und der Spieler gerade erlebt. */
  ereignis(typ, daten = {}) {
    if (!istObjekt(daten)) return;
    if (typ === 'verrat') {
      for (const e of this.wissen) if (e.bestaetigt === null && e.thema === 'verraeter' && (e.ja ? e.figur === daten.figur : true)) this.#klaeren(e, e.ja);
    } else if (typ === 'blitzer' && punkt(daten)) {
      const v = this.#viertelVon(daten);
      for (const e of this.wissen) if (e.bestaetigt === null && e.thema === 'radar' && this.zeit <= e.gilt && (e.ja ? abstand(e.ort, daten) < 200 : e.viertel === v)) this.#klaeren(e, e.ja);
    } else if (typ === 'gewalt' && viertelOk(daten.viertel)) {
      for (const [id, p] of this.#personen) if (p.viertel === daten.viertel) this.#beziehungPlus(id, -2 - 3 * (1 - this.#eigenschaften(id).mut));
    } else if (typ === 'hilfe' && this.#rolle(daten.figur)) this.#beziehungPlus(daten.figur, 10);
    else if (KOMMEND.includes(typ) && viertelOk(daten.viertel)) this.#vorfall(typ, daten.viertel, wert(BANDEN, daten.gruppe) ? daten.gruppe : undefined);
  }

  neuerTag() {
    this.tag++;
    const z = this.zufall, jetzt = this.zeit;
    for (const n of SENDER) this.gesendet[n] = 0;
    for (const e of this.wissen) if (e.thema === 'radar') e.gilt = Math.min(e.gilt, jetzt);
    this.wissen = this.wissen.filter((e) => jetzt - e.zeit < 4 * TAG || (e.thema === 'firma' && e.bestaetigt === null) || (this.#echt.delete(e), false));
    for (const [id, i] of [...this.informanten]) {
      const p = this.#person(id, i.rolle), e = this.#eigenschaften(id);
      if (i.versetzt || (!Object.hasOwn(AEMTER, id) && this.#figur(id) && !lebt(this.#figur(id)))) { this.#verlieren(id, `${i.name} meldet sich nicht mehr.`); continue; }
      if (i.guthaben < 0) {
        this.#beziehungPlus(id, -15);
        if (++i.versaeumt >= 2) { this.#verlieren(id, `${i.name} hat zweimal kein Geld gesehen und redet jetzt mit anderen.`); continue; }
      } else this.#beziehungPlus(id, 2.5);
      i.guthaben -= i.lohnProTag;
      if (i.guthaben >= 0) this.#lohnGebot(id, i);
      else this.#melden(`${i.name} wartet auf ${dollar(-i.guthaben)}. Bar und persönlich.`, 'info');
      // Auffliegen: weg, oder die andere Seite hat jetzt mehr in der Hand als Geld.
      const risiko = (0.008 + 0.006 * Math.min(6, i.berichte)) * ROLLEN[i.rolle].gefahr * (1.4 - 0.8 * e.mut);
      i.berichte = Math.floor(i.berichte / 2);
      const bande = nimm(this.gruppen, z);
      if (z() < risiko) {
        if (z() < 0.55) { this.#verlieren(id, `${i.name} ist aufgeflogen und verschwunden.`); continue; }
        this.#topf(id).set(bande, { betrag: i.lohnProTag * 12, bez: 60, bis: this.ms + 6 * TAG_MS });
      } else if (z() < 0.05 + 0.09 * e.gier) {
        const gebot = { betrag: Math.round(i.lohnProTag * (0.6 + 1.8 * z())), bez: this.beziehung(id, bande), bis: this.ms + 3 * TAG_MS };
        const meins = this.#topf(id).get('ich'), bleibt = Boolean(meins) && this.#gewicht(id, gebot) <= this.#gewicht(id, meins);
        this.#topf(id).set(bande, gebot);
        if (bleibt && z() < 0.25 + 0.75 * e.treue) this.#melden(sagt(i.name, nimm(ANGEBOT, z)), 'info');
      }
      if (this.#gekauft(id) && z() < 0.35) { this.imperium.fahndungPlus?.(3, 'Hinweise'); if (i.viertel) this.imperium.hitzePlus?.(i.viertel, 4, 'Hinweise'); }
    }
  }

  #verlieren(id, text) {
    const i = this.informanten.get(id);
    this.informanten.delete(id);
    this.#toepfe.get(id)?.delete('ich');
    for (const e of this.wissen) if (e.thema === 'wer_zahlt' && e.figur === id && e.bestaetigt === null) this.#klaeren(e, this.#echt.get(e).wahr);
    if (i && text) this.#melden(text, 'schlecht');
  }

  #dienstEnde(d) {
    if (d.art !== 'akte') return;
    // Wer nicht geliefert hat, sagt es nicht dazu.
    if (this.#haelt.get(d)) this.imperium.fahndungPlus?.(-30, 'Akte');
    this.#melden(`${d.name} sagt, die Akte sei erledigt.`, 'info');
  }

  /** Hat jemand für diese Stelle etwas versprochen? Liefert den Dienst oder null. Ob das Versprechen gilt, zeigt erst dienstVerbraucht(dienst). */
  dienstAktiv(art, { viertel, ziel } = {}) {
    return this.dienste.find((d) => d.art === art && d.rest > 0 && (!d.ziel || d.ziel === ziel || d.ziel === viertel)) ?? null;
  }

  /** Für logistik.js und fahren.js: löst die Gefälligkeit ein. false = er hat das Geld genommen und schaut trotzdem hin. */
  dienstVerbraucht(d) { if (!this.dienste.includes(d)) return false; d.rest = 0; return this.#haelt.get(d) === true; }

  weiss(thema, bezug) {
    const jetzt = this.zeit, bleibt = ['hitze', 'streifen', 'lager', 'verraeter', 'wer_zahlt'].includes(thema);
    const passt = (e) => bezug === undefined || bezug === null || e.viertel === bezug || e.figur === bezug || e.firma === bezug || e.gruppe === bezug || (istObjekt(bezug) && e.ort && abstand(e.ort, bezug) < 150);
    return this.wissen.findLast((e) => e.thema === thema && e.bestaetigt !== false && (bleibt || jetzt <= e.gilt) && passt(e)) ?? null;
  }

  /** Andere Aussagen zur selben Sache. unabhaengig: Leute verschiedener Art oder aus verschiedenen Vierteln. */
  vergleich(id) {
    const e = this.wissen.find((w) => w.id === id), aus = { dafuer: [], dagegen: [] };
    if (!e) return aus;
    const art = (von) => { const p = this.#personen.get(von); return `${p?.rolle ?? von}|${ROLLEN[p?.rolle]?.lokal ? p.viertel : von}`; };
    for (const w of this.wissen) {
      if (w === e || w.thema !== e.thema || w.von === e.von || w.gilt < this.zeit || Math.abs(w.zeit - e.zeit) > 2 * TAG) continue;
      let gleich;
      if (e.thema === 'lager') { if (w.gruppe !== e.gruppe) continue; gleich = w.ort && e.ort ? abstand(w.ort, e.ort) < 60 : !w.ort && !e.ort; }
      else if (e.thema === 'radar') { if (w.viertel !== e.viertel) continue; gleich = w.ja === e.ja && (!w.ort || abstand(w.ort, e.ort) < 150); if (!gleich && w.ja && e.ja) continue; }
      else if (e.thema === 'firma') { if (w.firma !== e.firma) continue; gleich = w.wert === e.wert; }
      else if (e.thema === 'verraeter' || e.thema === 'geschaeft') gleich = w.ja === e.ja && w.figur === e.figur && Math.abs((w.ab ?? 0) - (e.ab ?? 0)) < 60;
      else {
        if (w.viertel !== e.viertel || w.figur !== e.figur) continue;
        gleich = e.thema === 'hitze' ? w.wert === e.wert : e.thema === 'streifen' ? Math.abs(w.wert - e.wert) <= 1 : w.ja === e.ja && (w.ab === null || e.ab === null || Math.abs(w.ab - e.ab) < 90) && w.gruppe === e.gruppe;
      }
      (gleich ? aus.dafuer : aus.dagegen).push({ quelle: w.quelle, unabhaengig: art(w.von) !== art(e.von) });
    }
    return aus;
  }

  /** Von kreise.js: Ein eigener Mann bringt etwas mit, wahr (Doppelspiel für dich) oder untergeschoben. */
  zutragen(id, { falsch = false, gruppe } = {}) {
    if (this.#rolle(id) !== 'eigene') return false;
    const z = this.zufall, p = this.#person(id), thema = gruppe === 'polizei' || (!gruppe && z() < 0.5) ? 'razzia' : 'angriff', v = this.#irgendwo(z);
    const a = falsch ? this.#luege(thema, v, z) : this.#wahrheit(thema, v, z);
    return Boolean(a && this.#berichten(id, p, { a, sicherheit: 2 }));
  }

  /** Von kreise.js: Jemand hat verraten, wen du bezahlst. Weg, oder ab jetzt in der Hand der anderen. */
  verpfiffen(id, an) {
    const i = this.informanten.get(id);
    if (!i) return;
    const bande = Object.hasOwn(BANDEN, an) ? an : nimm(this.gruppen, this.zufall);
    if (this.zufall() < 0.5) this.#verlieren(id, `${i.name} ist aufgeflogen und verschwunden.`);
    else this.#topf(id).set(bande, { betrag: i.lohnProTag * 12, bez: 60, bis: this.ms + 6 * TAG_MS });
  }

  // --- Radio ---

  #funken() {
    const jetzt = this.ms, slot = Math.floor(jetzt / SENDETAKT);
    for (const n of SENDER) {
      const id = `sender:${n}`, eigenes = this.#toepfe.get(id)?.get('ich');
      if (this.gezahlt[n] && !(eigenes?.bis > jetzt)) {
        // Jeder bekommt denselben Anteil zurück, sonst verriete die Rückzahlung, wer verloren hat.
        this.imperium.gutschreiben?.(Math.round(this.gezahlt[n] * ZURUECK), 'bar');
        this.gezahlt[n] = 0;
        this.#melden(`${AEMTER[id].sender}: Der Tag ist um. Für neue Freundschaft wird neu gezahlt, ein kleiner Rest kommt zurück.`, 'info');
      }
      if (this.slot[n] === undefined) this.slot[n] = slot;
      if (this.slot[n] === slot) continue;
      this.slot[n] = slot;
      this.#sendung(n, slot, eigenes?.bis > jetzt);
    }
    this.#falsch = this.#falsch.filter((f) => f.bis > jetzt);
  }

  #sendung(n, slot, bezahlt) {
    const id = `sender:${n}`, z = this.zufall, saat = folge(`${this.imperium.saat ?? ''}|funk|${n}|${slot}`);
    this.radio.push({ sender: n, text: nimm(FUNK[n], saat), zeit: this.zeit });
    if (this.radio.length > 8) this.radio.shift();
    if (n === 'pirat' && !bezahlt && this.#viertelVon(this.imperium.ich) !== 'hafen') return;
    let a = null;
    if (bezahlt && this.#chef(id) === 'ich') {
      const neu = this.#kommendes().find((k) => FUNKTHEMEN[n].includes(k.thema) && !this.#gemeldet.has(`${id}|${k.key}`));
      if (neu) { this.#gemeldet.add(`${id}|${neu.key}`); a = this.#aussage(neu.thema, { viertel: neu.viertel, ab: this.#ungefaehr(neu.ab, z), gruppe: neu.gruppe }); } else a = this.#wahrheit(nimm(FUNKTHEMEN[n], z), this.#irgendwo(z), z);
    } else {
      const f = this.#falsch.find((x) => x.sender === n && !x.gehoert);
      if (f) { f.gehoert = true; a = this.#untergeschoben(f, folge(`${f.art}|${f.viertel}|${f.gegen}|${Math.round(f.bis / 1000)}`)); }
      else if (z() < (bezahlt ? 0.9 : 0.35)) {
        // Die Banden schieben genauso falsche Meldungen unter wie Spieler.
        const thema = nimm(FUNKTHEMEN[n], z), v = this.#irgendwo(z);
        a = z() < (bezahlt ? 0.65 : 0.5) ? this.#luege(thema, v, z) : this.#wahrheit(thema, v, z);
      }
    }
    if (!a) return;
    const text = `${nimm(FUNKANFANG[n], z)} ${this.#kern(a, z)}`;
    this.#eintragen(a, id, AEMTER[id].sender, bezahlt ? 2 : 1, text);
    if (bezahlt) this.#melden(`${AEMTER[id].sender}: ${text}`, 'info');
  }

  #untergeschoben({ art, viertel, gegen }, z) {
    if (art === 'sperre') return this.#aussage('streifen', { viertel, wert: 3 + Math.floor(z() * 3) });
    if (art === 'ruhe') return this.#aussage('hitze', { viertel, wert: 0 });
    return this.#aussage(art === 'razzia' ? 'razzia' : 'angriff', { viertel: viertel ?? this.#irgendwo(z), ab: this.#ungefaehr(this.zeit + 60 + z() * 180, z), gruppe: art === 'geruecht' ? gegen : undefined });
  }

  #senderBieten(d) {
    const n = SENDER.includes(d.sender) ? d.sender : null, betrag = ganz(d.betrag, 0, 1e6, 0), id = `sender:${n}`;
    if (!n) return nein('Diesen Sender gibt es nicht.');
    if (!this.#nahe(AEMTER[id].ort)) return nein('Umschläge gehen nicht durch den Äther. Geh hin.');
    if (betrag < 50) return nein('Unter 50 $ bekommst du nur ein Autogramm.');
    if (!this.#zahlen(betrag)) return nein('So viel Bargeld hast du nicht dabei.');
    const p = this.#person(id);
    this.#bieten(id, betrag);
    this.gezahlt[n] += betrag;
    if (p.letzter !== this.tag) this.#beziehungPlus(id, 2);
    p.letzter = this.tag;
    this.imperium.zaehlen?.('sender', 1);
    return { ok: true, text: sagt(p.name, nimm(MODERATOR, this.zufall)) };
  }

  #senderMeldung(d) {
    const n = SENDER.includes(d.sender) ? d.sender : null, id = `sender:${n}`, art = wert(MELDUNG, d.art) ? d.art : null;
    if (!n || !art) return nein('Das sendet hier niemand.');
    if (!(this.#toepfe.get(id)?.get('ich')?.bis > this.ms)) return nein('Ohne Umschlag kein Sendeplatz.');
    if (!this.#nahe(AEMTER[id].ort)) return nein('Dafür musst du beim Sender sein.');
    if (this.gesendet[n] >= MELDUNGEN) return nein('Mehr als drei Gefallen am Tag fallen auf.');
    const viertel = viertelOk(d.viertel), gegen = art === 'geruecht' ? this.#zielname(d.gegen) : undefined;
    if (art === 'geruecht' ? !gegen : !viertel) return nein(art === 'geruecht' ? 'Über wen denn?' : 'In welchem Viertel?');
    this.gesendet[n]++;
    // Wer überboten ist, bekommt dieselbe Antwort, nur passiert nichts.
    if (this.#chef(id) === 'ich') {
      this.#senden('sender', { was: 'meldung', id, art, viertel, gegen });
      this.imperium.rivalen?.hoert?.({ sender: n, art, viertel, gegen });
    }
    return { ok: true, text: sagt(this.#person(id).name, nimm(['Geht gleich raus. Mit Trommelwirbel.', 'Klingt fast wahr. Gefällt mir.', 'Zwischen Wetter und Werbung, wie immer.'], this.zufall)) };
  }

  #zielname(x) {
    const name = saubererText(x, 24);
    return Object.hasOwn(BANDEN, name) ? name : liste(this.imperium.fremde).some((s) => s?.name === name) || name === this.imperium.name ? name || undefined : undefined;
  }

  // --- Befehle ---

  befehl(typ, daten) {
    const d = istObjekt(daten) ? daten : {};
    switch (typ) {
      case 'fragen': return this.#fragen(d);
      case 'informant': return this.#anwerben(d);
      case 'informantBezahlen': return this.#lohnen(d);
      case 'informantEntlassen': return this.#entlassen(d);
      case 'dienst': return this.#dienst(d);
      case 'senderBieten': return this.#senderBieten(d);
      case 'senderMeldung': return this.#senderMeldung(d);
      default: return null;
    }
  }

  /** null = man kann reden, sonst der Grund, warum nicht. */
  #hindernis(id, rolle) {
    if (!rolle) return 'Mit dem kann man nicht reden.';
    if (Object.hasOwn(AEMTER, id)) return this.#nahe(AEMTER[id].ort) ? null : 'Dafür musst du hingehen.';
    const f = this.#figur(id) ?? this.#fremdeFigur(id)?.figur, ich = this.#bote?.figur ?? this.imperium.ich;
    if (!f) return 'Die Person ist gerade nicht hier.';
    if (ich && ((ich.karte ?? 'stadt') !== (f.karte ?? 'stadt') || abstand(ich, f) > NAH)) return 'Dafür musst du näher ran.';
    return f.k?.gegner ? 'Jetzt ist kein guter Moment.' : null;
  }

  #grundpreis(rolle, thema) { return Math.round(ROLLEN[rolle].preis * (AUFPREIS[thema] ?? 1) / 5) * 5; }

  /** Was die Person wirklich verlangt, als Vielfaches des üblichen Preises. */
  #forderung(id, p) {
    const e = this.#eigenschaften(id), staat = ROLLEN[p.rolle].staat;
    return (0.6 + 0.8 * e.gier) * (1 - this.beziehung(id) * 0.003) * (staat ? (1 + this.#hitze(p.viertel) / 50) * (1 - zahl(this.imperium.konto?.ansehen, 0, 100) / 400) * (this.#stufe(p.viertel) >= 2 ? 2 : 1) : 1);
  }

  #vielfaches(p) { return p?.forderung ? Math.max(1, p.forderung) : 1; }

  /** Strenge Beamte nehmen nichts, manche schreiben es auf. */
  #abgelehnt(id, p) {
    if (!ROLLEN[p.rolle].staat || this.informanten.has(id)) return null;
    const e = this.#eigenschaften(id), z = this.zufall;
    if (e.gier >= 0.3 + (this.#stufe(p.viertel) >= 2 && p.rolle === 'polizist' ? 0.25 : 0) - this.beziehung(id) * 0.003) return null;
    const erstesMal = !p.nimmtNichts;
    p.nimmtNichts = true;
    if (erstesMal && z() < 0.15 + 0.6 * e.ehrlich * e.mut) {
      this.imperium.fahndungPlus?.(5, 'Bestechungsversuch');
      if (p.viertel) this.imperium.hitzePlus?.(p.viertel, 2, 'Bestechungsversuch');
      return nein(sagt(p.name, nimm(ANZEIGE, z)));
    }
    return nein(sagt(p.name, nimm(ABLEHNUNG, z)));
  }

  #zuWenig(id, p, geboten, verlangt, ueblich) {
    p.forderung = Math.ceil(verlangt / ueblich * 20) / 20;
    this.#beziehungPlus(id, geboten < verlangt * 0.3 ? -4 : -1);
    return nein(`${sagt(p.name, nimm(ZUWENIG, this.zufall))} Unter ${dollar(Math.ceil(p.forderung * ueblich))} geht nichts.`);
  }

  #fragen(d) {
    const id = kurzeId(d.figur), rolle = this.#rolle(id), thema = themaOk(d.thema), hindernis = this.#hindernis(id, rolle);
    if (hindernis) return nein(hindernis);
    const ziel = thema === 'wer_zahlt' ? kurzeId(d.ziel) ?? id : undefined;
    if (!thema || !(ROLLEN[rolle].kann[thema] || (thema === 'wer_zahlt' && ziel === id && rolle !== 'fremd'))) return nein('Danach muss man andere fragen.');
    if (ziel && ziel !== id && !this.#rolle(ziel)) return nein('Wer soll das sein?');
    const betrag = ganz(d.betrag, 0, 1e6, 0);
    if (betrag < 1) return nein('Umsonst redet hier keiner.');
    if (rolle === 'fremd' && this.#bote) return nein('Das musst du selbst machen, dein Bote ist dort bekannt.');
    if (rolle === 'fremd') return this.#fremdeFragen(id, thema, betrag);
    const p = this.#person(id, rolle);
    if (p.tage[thema] === this.tag) return nein(sagt(p.name, 'Das hast du mich heute schon gefragt. Mehr wird es nicht.'));
    const abgelehnt = this.#abgelehnt(id, p);
    if (abgelehnt) return abgelehnt;
    const ueblich = this.#grundpreis(rolle, thema), verlangt = ueblich * this.#forderung(id, p);
    if (betrag < verlangt) return this.#zuWenig(id, p, betrag, verlangt, ueblich);
    if (!this.#zahlen(betrag)) return nein('So viel Bargeld hast du nicht dabei.');
    const mehr = Math.min(1, betrag / verlangt - 1), erste = !Object.values(p.tage).includes(this.tag);
    p.tage[thema] = this.tag;
    p.gefragt++;
    this.imperium.zaehlen?.('gefragt', 1);
    const antwort = thema === 'wer_zahlt' && ziel === id ? this.#werZahlt(id, p, mehr) : this.#antwort(id, p, thema, { viertel: d.viertel, mehr, ziel });
    if (erste) this.#beziehungPlus(id, 2 + 2 * mehr);
    if (Object.hasOwn(AEMTER, id) && !this.informanten.has(id) && !AEMTER[id].sender) this.#bieten(id, betrag, 0.5);
    let text;
    if (antwort.a) {
      text = this.#satz(p, antwort);
      const e = this.#eintragen(antwort.a, id, this.#quellenname(id, p), antwort.sicherheit, text);
      if (this.#bote && this.imperium.ich && abstand(this.#bote.figur, this.imperium.ich) > 250) {
        this.wissen.splice(this.wissen.indexOf(e), 1);
        this.#unterwegs.push({ e, bote: this.#bote.figur.id, name: p.name });
        return { ok: true, text: `${p.name} hat geredet. Ich erzähl es dir, wenn ich zurück bin.` };
      }
    } else {
      text = antwort.satz;
      if (antwort.ehrlich) { this.#zurueckgeben(Math.floor(betrag / 2)); text += ' Hier, die Hälfte zurück.'; }
    }
    const { zeichen } = this.eindruck(id);
    return { ok: true, text: `${sagt(p.name, text)}${zeichen ? ` (${p.name} ${zeichen}.)` : ''}` };
  }

  /** Die Person selbst fragen, wer sie sonst noch bezahlt: sagen, ausweichen oder lügen. */
  #werZahlt(id, p, mehr) {
    const z = this.zufall, e = this.#eigenschaften(id), offen = this.beziehung(id) / 100 * 0.7 + e.treue * 0.3 + mehr * 0.25 * e.gier - (1 - e.mut) * 0.2;
    if (!this.#gebote(id).some((g) => g.wer !== 'ich')) return z() < 0.12 * e.gier ? { a: this.#erfinden('wer_zahlt', p.viertel, z, id), sicherheit: 2 } : { a: this.#wahrheit('wer_zahlt', p.viertel, z, id), sicherheit: z() < 0.5 ? 3 : 2 };
    if (z() < offen) return { a: this.#wahrheit('wer_zahlt', p.viertel, z, id), sicherheit: z() < 0.5 ? 3 : 2 };
    return z() < 0.45 ? { satz: nimm(AUSWEICHEN, z) } : { a: this.#aussage('wer_zahlt', { figur: id, ja: false }), sicherheit: z() < 0.6 ? 3 : 2 };
  }

  /** Eine eigene Figur fragt im Auftrag, bezahlt aus ihrem Koffer und bringt die Antwort mit zurück. */
  frage(figur, thema, betrag, von) { return this.#alsBote(von, null, () => this.#fragen({ figur, thema, betrag })); }

  /** Geld ist übergeben, abgebucht hat der Aufrufer. Antwort als Text oder null, wenn die Person ablehnt. */
  zahlungErhalten(wer, betrag, zweck, von) {
    const id = Object.keys(AEMTER).find((a) => a === wer || AEMTER[a].ort === wer) ?? wer;
    const a = this.#alsBote(von, () => true, () => {
      if (AEMTER[id]?.sender) return this.#senderBieten({ sender: id.slice(7), betrag });
      if (zweck === 'informant') return this.informanten.has(id) ? this.#lohnen({ figur: id, betrag }) : this.#anwerben({ figur: id, lohnProTag: betrag });
      return this.#zustecken(id, betrag);
    });
    return a.ok ? a.text : null;
  }

  #alsBote(von, zahlen, tun) {
    const f = this.#figur(von), ich = this.imperium.ich;
    if (f && f !== ich) this.#bote = { figur: f, zahlen: zahlen ?? ((n) => { if (!(f.geld >= n)) return false; f.geld -= n; return true; }), zurueck: (n) => { f.geld = zahl(f.geld, 0, 1e12) + n; } };
    else if (zahlen) this.#bote = { figur: ich ?? { x: 0, y: 0 }, zahlen, zurueck: (n) => this.imperium.gutschreiben?.(n, 'bar') };
    try { return tun(); } finally { this.#bote = null; }
  }

  #ankommen() {
    this.#unterwegs = this.#unterwegs.filter((u) => {
      const f = this.#figur(u.bote), { ich } = this.imperium;
      if (!f || !lebt(f)) return false;       // Mit dem Boten ist auch die Antwort weg.
      if ((f.karte ?? 'stadt') !== (ich?.karte ?? 'stadt') || (abstand(f, ich) > 250 && abstand(f, KARTEN.stadt.orte.versteck) > 200)) return true;
      this.wissen.push(u.e);
      if (this.wissen.length > HOECHSTENS.wissen) this.#echt.delete(this.wissen.shift());
      this.#melden(`${f.name} richtet aus: ${sagt(u.name, u.e.text)}`, 'info');
      return false;
    }).slice(-20);
  }

  /** Geld ohne Gegenleistung: pflegt die Beziehung und zählt als Gebot. */
  #zustecken(id, roh) {
    const rolle = this.#rolle(id), hindernis = this.#hindernis(id, rolle), betrag = ganz(roh, 0, 1e6, 0);
    if (hindernis || betrag < 1 || rolle === 'fremd') return nein(hindernis ?? 'Das wird abgelehnt.');
    const p = this.#person(id, rolle), abgelehnt = this.#abgelehnt(id, p);
    if (abgelehnt) return abgelehnt;
    const ueblich = ROLLEN[rolle].lohn;
    if (betrag < ueblich * 0.3) return this.#zuWenig(id, p, betrag, ueblich * this.#forderung(id, p), ueblich);
    if (!this.#zahlen(betrag)) return nein('So viel Bargeld hast du nicht dabei.');
    if (p.letzter !== this.tag) this.#beziehungPlus(id, Math.min(6, 2 + 2 * betrag / ueblich));
    p.letzter = this.tag;
    this.#bieten(id, betrag);
    return { ok: true, text: sagt(p.name, nimm(['Wofür auch immer das ist: danke.', 'Ich hab nichts gesehen. Außer dem Umschlag.', 'Du hast was gut bei mir. Ein bisschen.'], this.zufall)) };
  }

  /** Lohn gibt es nur von Hand zu Hand, höchstens zehn Tage im Voraus. */
  #lohnen(d) {
    const id = kurzeId(d.figur), i = this.informanten.get(id), hindernis = this.#hindernis(id, this.#rolle(id)), betrag = ganz(d.betrag, 0, 1e7, 0);
    if (!i) return nein('Den bezahlst du gar nicht.');
    if (hindernis) return nein(hindernis);
    if (betrag < 1) return nein('Der Umschlag ist leer.');
    if (i.guthaben + betrag > i.lohnProTag * 10) return nein(sagt(i.name, 'So weit im Voraus plane ich nicht mal meinen Urlaub.'));
    if (!this.#zahlen(betrag)) return nein('So viel Bargeld hast du nicht dabei.');
    i.guthaben += betrag;
    if (i.guthaben >= 0) { i.versaeumt = 0; this.#beziehungPlus(id, 1.5); }
    if (i.guthaben >= 0) this.#lohnGebot(id, i);
    return { ok: true, text: sagt(i.name, i.guthaben < 0 ? 'Ein Anfang. Der Rest fehlt noch.' : nimm(['Pünktlich. Das merk ich mir.', 'Stimmt so? Stimmt so.', 'Ich zähl nicht nach. Doch, ich zähl nach.'], this.zufall)) };
  }

  /** Solange der Lohn stimmt, zählt er als Gebot. */
  #lohnGebot(id, i) { this.#topf(id).delete('ich'); this.#bieten(id, i.lohnProTag, 1.2); }

  #anwerben(d) {
    const id = kurzeId(d.figur), rolle = this.#rolle(id), hindernis = this.#hindernis(id, rolle), lohn = ganz(d.lohnProTag, 0, 1e6, 0);
    if (hindernis) return nein(hindernis);
    if (!ROLLEN[rolle].lohn) return nein('Das geht nur mit einzelnen Fragen.');
    if (lohn < 1) return nein('Fürs Zuhören will jeder Geld.');
    const p = this.#person(id, rolle), alt = this.informanten.get(id);
    // Wer den gleichen Betrag noch einmal bringt (auch ein Bote), zahlt den Lohn.
    if (alt && lohn <= alt.lohnProTag) return this.#lohnen({ figur: id, betrag: lohn });
    if (!alt && this.informanten.size >= HOECHSTENS.informanten) return nein('So viele Umschläge kann sich keiner merken.');
    const abgelehnt = this.#abgelehnt(id, p);
    if (abgelehnt) return abgelehnt;
    const ueblich = ROLLEN[rolle].lohn, verlangt = ueblich * this.#forderung(id, p);
    if (lohn < verlangt) return this.#zuWenig(id, p, lohn, verlangt, ueblich);
    const sofort = alt ? Math.max(0, lohn - alt.lohnProTag) : lohn;
    if (sofort > 0 && !this.#zahlen(sofort)) return nein('Der erste Lohn ist sofort fällig, und zwar bar.');
    if (alt) alt.lohnProTag = lohn;
    else {
      this.informanten.set(id, { rolle, viertel: p.viertel, lohnProTag: lohn, treffer: p.treffer, fehler: p.fehler, name: p.name, seit: this.tag, berichte: 0, versaeumt: 0, guthaben: 0 });
      this.imperium.zaehlen?.('informanten', 1);
    }
    this.#beziehungPlus(id, 3);
    this.#toepfe.get(id)?.delete('ich');
    this.#bieten(id, lohn, 1.2);
    return { ok: true, text: sagt(p.name, alt ? 'Das hört man gern. Ich bleib dran.' : nimm(['Einverstanden. Ich melde mich, wenn was ist.', 'Gut. Wir kennen uns ab jetzt nicht.', 'Ab heute hab ich Ohren. Zwei Stück.'], this.zufall)) };
  }

  #entlassen(d) {
    const i = this.informanten.get(kurzeId(d.figur));
    if (!i) return nein('Den bezahlst du gar nicht.');
    const e = this.#eigenschaften(d.figur);
    this.#beziehungPlus(d.figur, -8);
    this.#verlieren(d.figur, '');
    if (e.ehrlich < 0.45 && this.zufall() < 0.3) this.imperium.fahndungPlus?.(3, 'Gerede');
    return { ok: true, text: `${i.name} bekommt kein Geld mehr von dir.` };
  }

  #dienst(d) {
    const id = kurzeId(d.figur), rolle = this.#rolle(id), hindernis = this.#hindernis(id, rolle), art = wert(DIENSTE, d.art) ? d.art : null;
    if (hindernis) return nein(hindernis);
    const ueblich = art && wert(ROLLEN[rolle].dienste, art);
    if (!ueblich) return nein('Dafür ist das die falsche Person.');
    if (this.dienste.some((x) => x.figur === id && x.art === art)) return nein('Das ist schon abgemacht.');
    if (this.dienste.length >= HOECHSTENS.dienste) return nein('Zu viele Absprachen auf einmal.');
    const p = this.#person(id, rolle);
    if ((art === 'wegschauen' || art === 'durchfahrt') && ['polizist', 'kommissar'].includes(rolle) && this.#stufe(p.viertel) >= 4) return nein(sagt(p.name, 'Hier hat gerade das Militär das Sagen. Ich darf nicht mal parken.'));
    const abgelehnt = this.#abgelehnt(id, p);
    if (abgelehnt) return abgelehnt;
    const preis = Math.round(ueblich * this.#vielfaches(p)), verlangt = ueblich * this.#forderung(id, p);
    if (preis < verlangt) return this.#zuWenig(id, p, preis, verlangt, ueblich);
    if (!this.#zahlen(preis)) return nein('So viel Bargeld hast du nicht dabei.');
    const e = this.#eigenschaften(id), haelt = this.zufall() < (this.#gekauft(id) ? 0.15 : klemme(0.5 + 0.45 * e.ehrlich + this.beziehung(id) / 400, 0, 0.98));
    const dienst = { figur: id, name: p.name, art, rest: DIENSTE[art].rest, viertel: p.viertel, ziel: kurzeId(d.ziel) ?? (rolle === 'kommissar' || rolle === 'offizier' || rolle === 'soldat' ? undefined : p.viertel) };
    this.dienste.push(dienst);
    this.#haelt.set(dienst, haelt);
    this.#beziehungPlus(id, 3);
    if (Object.hasOwn(AEMTER, id)) this.#bieten(id, preis, 0.5);
    return { ok: true, text: sagt(p.name, DIENSTE[art].ok) };
  }

  moeglich(id) {
    const amt = Object.keys(AEMTER).find((a) => AEMTER[a].ort === id || a === id);
    const figur = amt ?? id, rolle = this.#rolle(figur), aus = [];
    if (!rolle) return aus;
    const p = this.#personen.get(figur), r = ROLLEN[rolle], hindernis = this.#hindernis(figur, rolle), bar = zahl(this.imperium.konto?.geld, 0, 1e12, 1e12), mal = this.#vielfaches(p);
    const dazu = (befehl, daten, text, preis, grund) => {
      const sperre = grund || (preis > bar ? 'Zu wenig Bargeld' : null);
      aus.push({ befehl, daten, text, ...(preis && { preis, zahlart: 'bar' }), ...(sperre && { gesperrt: sperre }) });
    };
    const grund = hindernis ?? (p?.nimmtNichts && !this.informanten.has(figur) ? 'Nimmt nichts an' : null);
    if (AEMTER[amt]?.sender) {
      const n = amt.slice(7), bezahlt = this.#toepfe.get(amt)?.get('ich')?.bis > this.ms;
      for (const betrag of [100, 500, 2500]) dazu('senderBieten', { sender: n, betrag }, `${AEMTER[amt].sender} etwas zustecken`, betrag, hindernis);
      if (bezahlt) for (const [art, text] of Object.entries(MELDUNG)) dazu('senderMeldung', { sender: n, art }, text, 0, hindernis ?? (this.gesendet[n] >= MELDUNGEN ? 'Heute schon drei Meldungen' : null));
    }
    const themen = Object.keys(r.kann).filter((t) => t !== 'wer_zahlt').sort((a, b) => r.kann[b] - r.kann[a]).slice(0, 7);
    if (rolle !== 'fremd') themen.push('wer_zahlt');
    for (const thema of themen) {
      const preis = Math.ceil(this.#grundpreis(rolle, thema) * mal);
      dazu('fragen', { figur, thema, betrag: preis }, FRAGE[thema], preis, grund ?? (p?.tage[thema] === this.tag ? 'Heute schon gefragt' : null));
    }
    if (r.kann.wer_zahlt) for (const [ziel, i] of [...this.informanten].filter(([z]) => z !== figur).slice(0, 3)) {
      const preis = Math.ceil(this.#grundpreis(rolle, 'wer_zahlt') * mal);
      dazu('fragen', { figur, thema: 'wer_zahlt', betrag: preis, ziel }, `Fragen, wer ${i.name} noch bezahlt`, preis, grund ?? (p?.tage.wer_zahlt === this.tag ? 'Heute schon gefragt' : null));
    }
    const i = this.informanten.get(figur);
    if (i) {
      const offen = Math.max(0, -i.guthaben) || i.lohnProTag, voraus = i.lohnProTag * 5;
      dazu('informantBezahlen', { figur, betrag: offen }, i.guthaben < 0 ? 'Ausstehenden Lohn zahlen' : 'Einen Tag im Voraus zahlen', offen, grund);
      dazu('informantBezahlen', { figur, betrag: voraus }, 'Fünf Tage im Voraus zahlen', voraus, grund ?? (i.guthaben + voraus > i.lohnProTag * 10 ? 'Zu weit im Voraus' : null));
    }
    if (i) dazu('informantEntlassen', { figur }, `Nicht mehr bezahlen (${dollar(i.lohnProTag)} am Tag)`);
    if (r.lohn) { const lohn = i ? Math.ceil(i.lohnProTag * 1.5) : Math.ceil(r.lohn * mal); dazu('informant', { figur, lohnProTag: lohn }, i ? `Lohn erhöhen auf ${dollar(lohn)} am Tag` : 'Fest bezahlen, Lohn pro Tag', i ? lohn - i.lohnProTag : lohn, grund); }
    for (const [art, preis] of Object.entries(r.dienste)) dazu('dienst', { figur, art }, DIENSTE[art].text, Math.round(preis * mal), grund ?? (this.dienste.some((x) => x.figur === figur && x.art === art) ? 'Schon abgemacht' : null));
    return aus;
  }

  // --- Mehrspieler ---

  /** Leute anderer Spieler antworten auf deren Gerät, denn nur dort kennt man die Wahrheit. */
  #fremdeFragen(id, thema, betrag) {
    const f = this.#fremdeFigur(id);
    if (betrag < ROLLEN.fremd.preis) return nein('Dafür riskiert hier keiner seinen Kopf.');
    if (this.#offen.size >= 3) return nein('Eins nach dem anderen.');
    if (!this.#zahlen(betrag)) return nein('So viel Bargeld hast du nicht dabei.');
    const nr = `${this.geheim}-${++this.nummer}`;
    this.#offen.set(nr, { thema, betrag, spieler: f.spieler, netzId: f.netzId, id, name: saubererText(f.figur.name, 30) || 'Jemand', bis: this.zeit + 15 });
    this.#senden('spitzel', { was: 'frage', an: f.spieler, nr, figur: id, thema, betrag });
    this.imperium.zaehlen?.('gefragt', 1);
    return { ok: true, text: 'Der Umschlag wechselt den Besitzer. Warte einen Moment.' };
  }

  #zuSpaet() {
    for (const [nr, o] of this.#offen) if (this.zeit > o.bis) { this.#offen.delete(nr); this.imperium.gutschreiben?.(o.betrag, 'bar'); this.#melden(`${o.name} gibt dir das Geld zurück und schweigt.`, 'info'); }
  }

  netzRaus() { const r = this.#raus; this.#raus = []; return r; }

  netzRein(name, daten, vonId) {
    if (!['sender', 'schmiergeld', 'spitzel'].includes(name)) return false;
    const absender = saubererText(this.imperium.fremde?.get?.(vonId)?.name, 24);
    if (!istObjekt(daten) || !absender || absender === this.imperium.name || !this.#durchlassen(absender)) return true;
    if (name === 'spitzel') { this.#fremdesGespraech(daten, absender, vonId); return true; }
    const amt = wert(AEMTER, daten.id);
    if (!amt || Boolean(amt.sender) !== (name === 'sender')) return true;
    if (daten.was === 'gebot') this.#fremdesGebot(daten.id, absender, daten);
    else if (daten.was === 'meldung' && amt.sender && wert(MELDUNG, daten.art) && this.#chef(daten.id) === `s:${absender}`) {
      const n = daten.id.slice(7), viertel = viertelOk(daten.viertel), gegen = this.#zielname(daten.gegen), heute = this.#falsch.filter((f) => f.von === absender && f.sender === n).length;
      if (heute >= MELDUNGEN || (daten.art === 'geruecht' ? !gegen : !viertel)) return true;
      this.#falsch.push({ sender: n, art: daten.art, viertel, gegen, von: absender, bis: this.ms + TAG_MS });
      this.imperium.rivalen?.hoert?.({ sender: n, art: daten.art, viertel, gegen });
    }
    return true;
  }

  /** Höchstens 20 Ereignisse je Minute und Absender. */
  #durchlassen(absender) {
    const minute = Math.floor(this.ms / 60000), z = this.#zugaenge.get(absender);
    if (this.#zugaenge.size > 50) this.#zugaenge.clear();
    if (z?.minute !== minute) { this.#zugaenge.set(absender, { minute, n: 1 }); return true; }
    return ++z.n <= 20;
  }

  #fremdesGebot(id, name, roh) {
    const jetzt = this.ms, bis = Math.min(zahl(roh.bis, 0, 1e15, 0), jetzt + 1.5 * TAG_MS), topf = this.#topf(id), key = `s:${name}`;
    if (bis <= jetzt || (!topf.has(key) && topf.size >= 30)) return;
    if (topf.get(key)?.bis > bis) return;
    topf.set(key, { betrag: zahl(roh.betrag, 0, 1e6, 0), bez: zahl(roh.bez, 0, 100, 0), bis });
  }

  #fremdesGespraech(d, absender, vonId) {
    const nr = kurzeId(d.nr), thema = themaOk(d.thema);
    if (d.an !== this.imperium.name || !nr) return;
    if (d.was === 'frage') {
      const f = this.#figur(d.figur), z = this.zufall;
      if (!f || f.besitzer !== 'ich' || !EIGENE.includes(f.art) || !(thema === 'lager' || thema === 'angriff')) return;
      const e = this.#eigenschaften(f.id), treu = klemme(zahl(f.werte?.loyalitaet, 1, 5, 3) / 5 * 0.6 + e.treue * 0.4, 0, 1), lockt = Math.min(0.5, Math.log10(1 + zahl(d.betrag, 0, 1e6, 0) / 200) * 0.35);
      if (treu > 0.7 && z() < treu) this.#melden(sagt(f.name, nimm(ANGEBOT, z)), 'info');
      if (z() < treu - lockt) { this.#senden('spitzel', { was: 'antwort', an: absender, nr, ok: false }); return; }
      const lager = [...(this.imperium.bauten?.entries?.() ?? [])].filter(([, b]) => b?.besitzer === 'ich' && b.art === 'lager').map(([platz]) => platz), a = f.auftrag;
      this.#senden('spitzel', { was: 'antwort', an: absender, nr, ok: true, viertel: thema === 'angriff' ? (a?.typ === 'angreifen' ? a.viertel : null) : null, platz: thema === 'lager' && lager.length ? nimm(lager, z) : null,
        geld: thema === 'lager' ? schoen((zahl(this.imperium.konto?.geld, 0, 1e12) + zahl(this.imperium.konto?.lagerGeld, 0, 1e12)) * (0.7 + 0.6 * z())) : 0 });
    } else if (d.was === 'antwort') {
      const o = this.#offen.get(nr);
      if (!o || o.netzId !== vonId || o.spieler !== absender) return;
      this.#offen.delete(nr);
      if (d.ok !== true) { this.imperium.gutschreiben?.(o.betrag, 'bar'); this.#melden(sagt(o.name, 'Behalt dein Geld. Ich hab schon einen Boss.'), 'schlecht'); return; }
      const platz = KARTEN.stadt.bauplaetze.find((b) => b.id === d.platz), viertel = viertelOk(d.viertel);
      const a = o.thema === 'lager' ? this.#aussage('lager', { gruppe: absender, wert: zahl(d.geld, 0, 1e12, 0), ja: Boolean(platz), ...(platz && { viertel: platz.viertel, ort: punkt(platz) }) })
        : viertel ? this.#aussage('angriff', { gruppe: absender, viertel }) : null;
      if (!a) { this.#melden(sagt(o.name, 'Im Moment ist nichts geplant, soweit ich weiß.'), 'info'); return; }
      const p = { rolle: 'fremd', name: o.name }, antwort = { a, sicherheit: 2 }, text = this.#satz(p, antwort), e = this.#eintragen(a, o.id, `${o.name} (arbeitet für ${absender})`, 2, text);
      this.#echt.get(e).wahr = true;
      this.#melden(sagt(o.name, text), 'info');
    }
  }

  gebietRaus() {
    const jetzt = this.ms, aus = [];
    for (const id of this.#geaendert) {
      const g = {};
      for (const [wer, x] of this.#toepfe.get(id) ?? []) if (x.bis > jetzt && (wer === 'ich' || wer.startsWith('s:'))) g[wer === 'ich' ? String(this.imperium.name ?? '') : wer.slice(2)] = [x.betrag, x.bez, x.bis];
      aus.push({ id, wert: Object.keys(g).length ? { g } : null });
    }
    this.#geaendert.clear();
    return aus;
  }

  gebietRein(id, stand) {
    if (!Object.hasOwn(AEMTER, id)) return false;
    const g = istObjekt(stand) && istObjekt(stand.g) ? stand.g : {}, ich = String(this.imperium.name ?? '');
    for (const [roh, x] of Object.entries(g).slice(0, 25)) {
      const name = saubererText(roh, 24);
      if (name && name !== ich && Array.isArray(x)) this.#fremdesGebot(id, name, { betrag: x[0], bez: x[1], bis: x[2] });
    }
    // Zwei schrieben gleichzeitig und mein Gebot ging dabei verloren: noch einmal schreiben.
    const meins = this.#toepfe.get(id)?.get('ich');
    if (meins?.bis > this.ms && !(Array.isArray(g[ich]) && g[ich][2] >= meins.bis)) this.#geaendert.add(id);
    return true;
  }

  // --- Spielstand ---

  stand() {
    const jetzt = this.zeit, rund = (x) => Math.round(x), topf = [];
    for (const [id, t] of this.#toepfe) for (const [wer, g] of t) if (g.bis > this.ms && !wer.startsWith('s:')) topf.push([id, wer, g.betrag, rund(g.bez), g.bis]);
    const wichtig = new Set([...this.informanten.keys(), ...this.dienste.map((d) => d.figur)]);
    const personen = [...this.#personen].sort((a, b) => wichtig.has(b[0]) - wichtig.has(a[0]));
    const s = {
      geheim: this.geheim, nummer: this.nummer, tag: this.tag, gezahlt: this.gezahlt, gesendet: this.gesendet,
      personen: personen.slice(0, 26).map(([id, p]) => ({ id, n: p.name, r: p.rolle, v: p.viertel, b: p.b, g: Object.fromEntries(Object.entries(p.tage).filter(([, t]) => t === this.tag)), t: p.treffer || undefined, f: p.fehler || undefined, a: p.gefragt || undefined, fo: p.forderung || undefined, x: p.nimmtNichts || undefined })),
      informanten: [...this.informanten].map(([id, i]) => ({ id, l: i.lohnProTag, s: i.seit, b: i.berichte, v: i.versaeumt, x: i.versetzt || undefined, g: i.guthaben })),
      toepfe: topf.slice(-30),
      dienste: this.dienste.map((d) => ({ ...d, rest: rund(d.rest), h: this.#haelt.get(d) })),
      wissen: this.wissen.slice(-22).map((e) => {
        const { wahr, pruefenAb, bis } = this.#echt.get(e), { id, zeit, gilt, ab, ...rest } = e;
        return { ...rest, bestaetigt: e.bestaetigt ?? undefined, ab: ab === null ? undefined : rund(ab - jetzt), alter: rund(jetzt - zeit), gilt: rund(gilt - jetzt), e: wahr || undefined, p: pruefenAb > jetzt ? rund(pruefenAb - jetzt) : undefined, m: bis || undefined };
      }),
    };
    while (JSON.stringify(s).length > 11500 && (s.wissen.length || s.personen.length > s.informanten.length)) { if (s.wissen.length > 8 || s.personen.length <= s.informanten.length) s.wissen.shift(); else s.personen.pop(); }
    return s;
  }
}
