import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NAMEN, SPRUECHE, FIGUREN, KAPITEL, AUFTRAEGE, AUFTRAG_VORLAGEN, ERINNERUNGEN, EREIGNISSE,
  betrag, einsetzen, auftragAusVorlage,
} from '../spiel/leute/geschichten.js';

const AUSSEHEN = new Set([
  'spieler_a', 'spieler_b', 'spieler_c', 'spieler_d', 'dealer_a', 'dealer_b', 'dealer_c',
  'kaempfer_a', 'kaempfer_b', 'kaempfer_c', 'laeufer_a', 'arbeiter_a',
  ...'abcdefgh'.split('').map((b) => `passant_${b}`),
  'polizist', 'soldat', 'raeuber', 'vipern', 'krone', 'haendler', 'kontakt', 'politiker',
]);
const ARTEN = ['spieler', 'dealer', 'kaempfer', 'laeufer', 'arbeiter', 'passant', 'polizist', 'soldat', 'raeuber',
  'rivale', 'haendler', 'kontakt', 'politiker', 'bote'];
const LAGEN = ['getroffen', 'bezahlt', 'gier', 'ueberfall', 'polizei', 'angeheuert', 'entlassen', 'festnahme', 'sieg',
  'warten', 'laden', 'boerse', 'kasino', 'versteigerung', 'fahrer', 'kontrolle', 'bank', 'fahren', 'buendnis', 'militaer',
  'kunde', 'unfall', 'ernte', 'verhoer'];
const VIERTEL = ['hafen', 'altstadt', 'markt', 'villen', 'industrie', 'strand', 'siedlung', 'zentrum'];
const BAUTEN = ['wohnhaus', 'laden', 'hotel', 'spielplatz', 'schule', 'lager', 'landebahn'];
const WER = ['polizei', 'militaer', 'politik'];
const LEUTE = ['dealer', 'kaempfer', 'laeufer', 'arbeiter'];

const BESTAND = ['vermoegen', 'leute', 'dealer', 'laeufer', 'kaempfer', 'gebiete', 'weg', 'gebaut', 'lager', 'landebahn',
  'laster', 'strassen', 'beteiligung', 'informanten', 'kunden', 'felder', 'ansehen', 'ruf'];
const ZAEHLER = ['geldVerdient', 'wareVerkauft', 'gekauft', 'eingetrieben', 'runden', 'schichten', 'boerseGewinn',
  'kasinoGewinn', 'geschaefte', 'gewaschen', 'kredit', 'geliefert', 'umgeleitet', 'gefahren', 'entkommen', 'gefragt',
  'geerntet', 'grosshandel', 'aufgeraeumt', 'buendnis', 'bestochen', 'waffen', 'ueberfallen', 'reisen', 'produziert', 'kaempfe', 'tag'];
const ZUSATZ = {
  rivale: ['vipern', 'krone'], weg: ['boot', 'flugzeug'], art: BAUTEN, wer: WER, ort: ['polizei'], karte: ['stadt', 'plantage'],
};

const istZahl = (v) => typeof v === 'number' && Number.isFinite(v);
const istWahr = (v) => v === true;
const istBetrag = (v) => istZahl(v) || (v !== null && typeof v === 'object'
  && Object.keys(v).every((k) => ['anteil', 'min', 'max'].includes(k))
  && istZahl(v.anteil) && v.anteil !== 0 && Math.abs(v.anteil) <= 0.5
  && istZahl(v.min) && v.min >= 0 && (v.max === undefined || v.max > v.min));
const einesVon = (liste) => (v) => liste.includes(v);
const zwischen = (a, b) => (v) => istZahl(v) && v >= a && v <= b;

const WIRKUNG = {
  geld: istBetrag, bank: istBetrag, ware: istBetrag,
  ruf: zwischen(-20, 20), fahndung: zwischen(-30, 30), ansehen: zwischen(-15, 15), loyalitaet: zwischen(-1, 1),
  stimmung: zwischen(-20, 20), einfluss: zwischen(-20, 20), hitze: zwischen(-20, 20), verdacht: zwischen(-30, 30),
  bonitaet: zwischen(-15, 15), gunst: einesVon(WER), figur: einesVon(LEUTE),
  furcht: zwischen(-10, 10), fairness: zwischen(-10, 10), wort: zwischen(-10, 10), kunden: zwischen(-10, 10),
  dorf: zwischen(-20, 20), rohware: istBetrag, feldSchaden: istWahr, figurIstPerson: istWahr,
  schaden: istWahr, razzia: istWahr, ueberfall: istWahr, informantWeg: istWahr, verlierePerson: istWahr,
};
const auftragsIds = new Set(AUFTRAEGE.map((a) => a.id));
const BEDINGUNG = {
  abTag: istZahl, mindLeute: istZahl, abFahndung: zwischen(0, 100), abAnsehen: zwischen(0, 100), abRuf: istZahl,
  abVermoegen: istZahl, bisVermoegen: istZahl, viertel: einesVon(VIERTEL), abWeg: einesVon(['boot', 'flugzeug']),
  mindArt: einesVon(LEUTE), gebaut: einesVon([...BAUTEN, 'egal']), mindLaster: istZahl, mindTote: istZahl,
  mindInformanten: istZahl, abEinsatz: zwischen(1, 4), schulden: istWahr, beteiligt: istWahr,
  vorAuftrag: (v) => auftragsIds.has(v), mindFelder: istZahl, verhaeltnis: einesVon(['freunde', 'paar', 'rivalen']),
  innererKreis: istWahr, gefangen: istWahr, zurueckAusHaft: istWahr,
  erinnerung: (v) => Object.keys(v).sort().join() === 'art,nachTagen' && Object.hasOwn(ERINNERUNGEN, v.art) && v.nachTagen >= 1,
};

const ausgaenge = (e) => e.wahl.flatMap((w) => [w.gut, w.schlecht].filter(Boolean));
const eindeutig = (liste, was) => {
  const doppelt = liste.filter((x, i) => liste.indexOf(x) !== i);
  assert.deepEqual(doppelt, [], `${was} doppelt`);
};
const pruefeText = (text, min, max, wo) => {
  assert.equal(typeof text, 'string', wo);
  assert.ok(text.length >= min && text.length <= max, `${wo}: ${text.length} Zeichen, erlaubt ${min} bis ${max}`);
  assert.equal(text, text.trim(), wo);
  assert.doesNotMatch(text, / {2}|"|–|\.\.\./, `${wo}: Zeichensetzung`);
  assert.equal((text.match(/„/g) ?? []).length, (text.match(/“/g) ?? []).length, `${wo}: Anführungszeichen`);
};
const pruefeZiel = (ziel, typen, wo) => {
  assert.ok(typen.includes(ziel.typ), `${wo}: Zieltyp ${ziel.typ}`);
  for (const [k, v] of Object.entries(ziel)) {
    if (k === 'typ' || k === 'wert') continue;
    assert.ok(ZUSATZ[k]?.includes(v), `${wo}: Zusatz ${k}=${v}`);
  }
  if (ziel.typ === 'weg') assert.ok(ziel.weg, `${wo}: weg fehlt`);
};

test('Namen: genug und eindeutig', () => {
  assert.ok(NAMEN.vor.length >= 80);
  assert.ok(NAMEN.spitz.length >= 60);
  eindeutig(NAMEN.vor, 'Vorname');
  eindeutig(NAMEN.spitz, 'Spitzname');
  const feste = Object.values(FIGUREN).map((f) => f.name);
  assert.deepEqual(NAMEN.vor.filter((n) => feste.includes(n)), []);
});

test('Sprüche: alle Gruppen, genug, kurz, eindeutig', () => {
  for (const art of ARTEN) assert.ok(SPRUECHE[art]?.length >= 15, art);
  for (const lage of LAGEN) assert.ok(SPRUECHE[lage]?.length >= 10, lage);
  assert.deepEqual(Object.keys(SPRUECHE).sort(), [...ARTEN, ...LAGEN].sort());
  for (const [k, liste] of Object.entries(SPRUECHE)) for (const s of liste) pruefeText(s, 3, 60, `${k}: ${s}`);
  eindeutig(Object.values(SPRUECHE).flat(), 'Spruch');
});

test('Figuren haben gültiges Aussehen', () => {
  for (const [id, f] of Object.entries(FIGUREN)) {
    assert.ok(AUSSEHEN.has(f.aussehen), id);
    pruefeText(f.name, 2, 30, id);
    pruefeText(f.rolle, 3, 60, id);
  }
});

test('Aufträge: Aufbau und Verweise', () => {
  assert.ok(AUFTRAEGE.length >= 35);
  eindeutig(AUFTRAEGE.map((a) => a.id), 'Auftrag');
  eindeutig(AUFTRAEGE.map((a) => a.titel), 'Auftragstitel');
  assert.deepEqual(KAPITEL.map((k) => k.nr), [1, 2, 3, 4, 5]);
  for (const k of KAPITEL) pruefeText(k.text, 40, 260, `Kapitel ${k.nr}`);
  for (const a of AUFTRAEGE) {
    assert.ok(a.kapitel >= 1 && a.kapitel <= 5, a.id);
    pruefeText(a.titel, 3, 40, a.id);
    pruefeText(a.text, 40, 280, `${a.id}.text`);
    pruefeText(a.abschluss, 20, 220, `${a.id}.abschluss`);
    assert.ok(a.sprecher === null || a.sprecher in FIGUREN, `${a.id}: ${a.sprecher}`);
    pruefeZiel(a.ziel, [...BESTAND, ...ZAEHLER], a.id);
    assert.ok(Number.isInteger(a.ziel.wert) && a.ziel.wert > 0, a.id);
    assert.ok(a.lohn.geld >= 0 && a.lohn.ruf >= 0, a.id);
    assert.ok(a.danach === null || auftragsIds.has(a.danach), `${a.id}: danach ${a.danach}`);
    if (a.ausloeser) assert.ok(['buendel', 'buendnis'].includes(a.ausloeser) && a.neben, a.id);
  }
});

test('Aufträge: alle erreichbar, Kapitel laufen nie rückwärts, Hauptlinie hängt an keinem Nebenauftrag', () => {
  const nach = new Map(AUFTRAEGE.map((a) => [a.id, a]));
  for (const a of AUFTRAEGE) {
    const gesehen = new Set();
    for (let x = a; x; x = nach.get(x.danach)) {
      assert.ok(!gesehen.has(x.id), `Kreis bei ${a.id}`);
      gesehen.add(x.id);
      const vor = nach.get(x.danach);
      if (!vor) continue;
      assert.ok(vor.kapitel <= x.kapitel, x.id);
      if (!x.neben) assert.ok(!vor.neben, `${x.id} hängt an Nebenauftrag ${vor.id}`);
    }
  }
  assert.ok(AUFTRAEGE.some((a) => a.danach === null && !a.neben));
});

test('Vorlagen: endlose Aufträge sind gültig und wachsen', () => {
  assert.ok(AUFTRAG_VORLAGEN.length >= 8);
  eindeutig(AUFTRAG_VORLAGEN.map((v) => v.id), 'Vorlage');
  for (const v of AUFTRAG_VORLAGEN) {
    assert.ok(v.text.includes('{n}'), v.id);
    assert.ok(v.wachstum > 1 && v.lohnWachstum > 1, v.id);
    pruefeZiel(v.ziel, ZAEHLER, v.id);
    let vorher = 0;
    for (const stufe of [0, 1, 5, 20]) {
      const a = auftragAusVorlage(v, stufe);
      assert.ok(Number.isInteger(a.ziel.wert) && a.ziel.wert >= Math.max(1, vorher), `${v.id} Stufe ${stufe}`);
      vorher = a.ziel.wert;
      assert.doesNotMatch(a.text, /[{}]/);
      pruefeText(a.text, 40, 280, v.id);
      pruefeText(a.abschluss, 20, 220, v.id);
    }
  }
});

test('Ereignisse: Aufbau, Bedingungen, Wirkungen', () => {
  assert.ok(EREIGNISSE.length >= 60);
  eindeutig(EREIGNISSE.map((e) => e.id), 'Ereignis');
  eindeutig(EREIGNISSE.map((e) => e.titel), 'Ereignistitel');
  for (const e of EREIGNISSE) {
    pruefeText(e.titel, 3, 40, e.id);
    pruefeText(e.text, 40, 340, `${e.id}.text`);
    assert.ok(AUSSEHEN.has(e.bild), `${e.id}: ${e.bild}`);
    if (e.nurFolge) assert.equal(e.gewicht, 0, e.id);
    else assert.ok(e.gewicht > 0 && e.gewicht <= 10, e.id);
    for (const [k, v] of Object.entries(e.bedingung)) assert.ok(BEDINGUNG[k]?.(v), `${e.id}: Bedingung ${k}`);
    const { abVermoegen = 0, bisVermoegen = Infinity } = e.bedingung;
    assert.ok(abVermoegen < bisVermoegen, e.id);

    assert.ok(e.wahl.length >= 2 && e.wahl.length <= 3, e.id);
    for (const w of e.wahl) {
      const wo = `${e.id}: ${w.text}`;
      pruefeText(w.text, 3, 60, wo);
      if (w.kosten !== undefined) assert.ok(istBetrag(w.kosten) && betrag(w.kosten, 1000) > 0, wo);
      assert.ok(w.zahlart === undefined || (w.zahlart === 'bank' && w.kosten), wo);
      if (w.chance === undefined) assert.equal(w.schlecht, undefined, wo);
      else assert.ok(w.chance > 0 && w.chance < 1 && w.schlecht, wo);
      assert.ok(w.gut, wo);
    }
    for (const a of ausgaenge(e)) {
      pruefeText(a.text, 5, 280, `${e.id}.ausgang`);
      for (const [k, v] of Object.entries(a.wirkung)) assert.ok(WIRKUNG[k]?.(v), `${e.id}: Wirkung ${k}`);
    }
  }
});

test('Ereignisse: immer eine Wahl ohne Kosten', () => {
  for (const e of EREIGNISSE) assert.ok(e.wahl.some((w) => w.kosten === undefined), e.id);
});

test('Ereignisse: Platzhalter nur, wenn die Bedingung sie festlegt', () => {
  for (const e of EREIGNISSE) {
    const texte = [e.titel, e.text, ...e.wahl.map((w) => w.text), ...ausgaenge(e).map((a) => a.text)].join(' ');
    const platzhalter = new Set(texte.match(/\{\w+\}/g) ?? []);
    const { bedingung: b } = e;
    const eigene = b.mindLeute >= 1 || b.mindArt || b.verhaeltnis || b.innererKreis || b.gefangen || b.zurueckAusHaft;
    const erlaubt = { '{person}': eigene || b.erinnerung, '{zweite}': b.verhaeltnis, '{damals}': b.erinnerung };
    for (const p of platzhalter) assert.ok(erlaubt[p], `${e.id}: ${p}`);
    if (b.erinnerung) assert.ok(platzhalter.has('{damals}'), e.id);
    if (b.verhaeltnis) assert.ok(platzhalter.has('{zweite}'), e.id);
    for (const a of ausgaenge(e)) {
      if (a.wirkung.verlierePerson) assert.ok(eigene && !b.erinnerung, e.id);
      if (a.wirkung.figurIstPerson) assert.ok(a.wirkung.figur && b.erinnerung, e.id);
      if (a.wirkung.feldSchaden || a.wirkung.dorf || a.wirkung.rohware) assert.ok(b.mindFelder >= 1, e.id);
    }
    if (ausgaenge(e).some((a) => a.wirkung.schaden)) assert.ok(e.bedingung.gebaut, e.id);
  }
});

test('Ereignisse: Folgen zeigen auf nurFolge-Ereignisse, keine verwaisten, keine Kreise', () => {
  const nach = new Map(EREIGNISSE.map((e) => [e.id, e]));
  const folgen = (e) => ausgaenge(e).filter((a) => a.folge).map((a) => a.folge);
  const erreicht = new Set();
  for (const e of EREIGNISSE) {
    for (const f of folgen(e)) {
      assert.ok(nach.get(f.id)?.nurFolge, `${e.id} -> ${f.id}`);
      assert.ok(Number.isInteger(f.nachTagen) && f.nachTagen >= 1, e.id);
      erreicht.add(f.id);
    }
  }
  const nurFolge = EREIGNISSE.filter((e) => e.nurFolge).map((e) => e.id);
  assert.deepEqual(nurFolge.filter((id) => !erreicht.has(id)), []);
  assert.ok(EREIGNISSE.filter((e) => !e.nurFolge && folgen(e).length).length >= 8);
  const tiefe = (e, weg = []) => {
    assert.ok(!weg.includes(e.id), `Kreis: ${weg}`);
    for (const f of folgen(e)) tiefe(nach.get(f.id), [...weg, e.id]);
  };
  EREIGNISSE.forEach((e) => tiefe(e));
});

test('Ereignisse: in jeder Phase genug Auswahl', () => {
  const moeglich = (vermoegen) => EREIGNISSE.filter((e) => !e.nurFolge
    && (e.bedingung.abVermoegen ?? 0) <= vermoegen && (e.bedingung.bisVermoegen ?? Infinity) >= vermoegen);
  for (const v of [500, 5000, 50000, 500000]) assert.ok(moeglich(v).length >= 12, `${v}: ${moeglich(v).length}`);
  const allein = moeglich(500).filter((e) => Object.keys(e.bedingung).every((k) => ['abVermoegen', 'bisVermoegen', 'abTag', 'viertel'].includes(k)));
  assert.ok(allein.length >= 8, `ohne Leute: ${allein.length}`);
});

test('Erinnerungen: jede Art hat kurze Nebensätze und kommt in einem Ereignis vor', () => {
  const benutzt = new Set(EREIGNISSE.map((e) => e.bedingung.erinnerung?.art).filter(Boolean));
  assert.deepEqual([...benutzt].sort(), Object.keys(ERINNERUNGEN).sort());
  for (const [art, saetze] of Object.entries(ERINNERUNGEN)) {
    assert.ok(saetze.length >= 3, art);
    for (const satz of saetze) {
      pruefeText(satz, 10, 70, art);
      assert.match(satz, /^als .*[^.!?]$/, art);
    }
  }
  assert.ok(EREIGNISSE.filter((e) => e.bedingung.erinnerung).length >= 15);
  // {damals} steht nie in wörtlicher Rede
  for (const e of EREIGNISSE) assert.doesNotMatch(e.text, /„[^“]*\{damals\}/, e.id);
});

test('Anfang: Zuhause statt Versteck, frühe Ereignisse enden, sobald man groß ist', () => {
  const alles = JSON.stringify([SPRUECHE, KAPITEL, AUFTRAEGE, AUFTRAG_VORLAGEN, EREIGNISSE]);
  assert.doesNotMatch(alles, /\bVersteck/);
  assert.equal(AUFTRAEGE.filter((a) => !a.danach && !a.ausloeser).length, 6);
  for (const id of ['nachbar_leiter', 'vermieter_treppe', 'hedda_vorschuss', 'werft_kollege', 'mutter_backt', 'ines_nachtdienst', 'hedda_schluessel', 'onkel_fragt', 'zwei_termine', 'auto_vor_der_tuer']) {
    const { bedingung } = EREIGNISSE.find((e) => e.id === id);
    assert.ok(bedingung.bisVermoegen <= 30000, id);
  }
});

test('Hilfsfunktionen', () => {
  assert.equal(betrag(40, 9999), 40);
  assert.equal(betrag(undefined, 100), 0);
  assert.equal(betrag({ anteil: 0.1, min: 50 }, 100), 50);
  assert.equal(betrag({ anteil: 0.1, min: 50 }, 1000), 100);
  assert.equal(betrag({ anteil: -0.1, min: 50 }, 1000), -100);
  assert.equal(betrag({ anteil: -0.1, min: 50, max: 70 }, 1000), -70);
  assert.equal(einsetzen('{person} und {n}', { person: 'Rico' }), 'Rico und {n}');
});
