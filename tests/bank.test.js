import test from 'node:test';
import assert from 'node:assert/strict';
import { AKTIEN, firmenname, grundkurs, marktwert, pleiteSeit, teilung } from '../spiel/geld/boerse.js';
import { FIRMEN, Finanzen, firmenwert, bonitaet, kreditEntscheid, kreditrahmen, tagesrate, uebernahmepreis, wuerfel } from '../spiel/geld/bank.js';

function welt({ name = 'Anna', saat = 's', bank = 1000, geld = 0, stand = null } = {}) {
  const w = {
    name, saat, zeit: 1.7e12, konto: { geld, lagerGeld: 0, bank, ansehen: 10, fahndung: 0, tag: 1 }, bauten: new Map(), sauberVerdient: [], fremde: new Map(),
    texte: [], truppen: [], geteilt: [], gerufen: [],
    jetzt() { return this.zeit; },
    zahlen(b, art = 'bar') { const t = art === 'bank' ? 'bank' : 'geld'; if (this.konto[t] < b) return false; this.konto[t] -= b; return true; },
    gutschreiben(b, art = 'bar') { this.konto[art === 'bank' ? 'bank' : 'geld'] += b; },
    bauwert(p) { return this.bauten.get(p)?.preis ?? 0; },
    get vermoegen() { return this.konto.bank + this.konto.geld + this.konto.lagerGeld + [...this.bauten.values()].reduce((s, b) => s + b.preis, 0); },
    melden(t) { this.texte.push(t); }, truppe(...a) { this.truppen.push(a); return a[2]; }, fahndungPlus(n) { this.konto.fahndung += n; },
    teilen(id, wert) { this.geteilt.push({ id, wert: JSON.parse(JSON.stringify(wert)) }); }, rufen(n, d) { this.gerufen.push([n, d]); },
    tag(n = 1) { for (let i = 0; i < n; i++) { this.konto.tag++; this.zeit += 240000; this.finanzen.neuerTag(); } },
  };
  w.finanzen = new Finanzen(w, stand);
  return w;
}
const reich = { bank: 20000, einnahmen: 5000, gebaeude: 60000, ansehen: 50, puenktlich: 15 };
function leihen(w, betrag, tage = 10) {
  w.sauberVerdient = [5000, 5000, 5000];
  const r = w.finanzen.befehl('kreditAnfragen', { betrag, tage });
  return r.ok ? w.finanzen.befehl('kreditAnnehmen', { id: r.angebot.id }) : r;
}

test('Firmen und Aktien passen zusammen, Größe nach Klasse', () => {
  assert.deepEqual(Object.keys(FIRMEN).sort(), AKTIEN.map(a => a.id).sort());
  const groesse = { riese: [50e6, 100e6], solide: [2e6, 8.5e6], wechselhaft: [3e5, 1.5e6], zock: [4e4, 2e5] };
  for (const a of AKTIEN) {
    const w = FIRMEN[a.id].stuecke * grundkurs(a.id), [von, bis] = groesse[a.klasse];
    assert.ok(w >= von && w <= bis, `${a.id}: ${w}`);
  }
});

test('Bonität: begründet, begrenzt, geliehenes Geld zählt nicht', () => {
  const neu = bonitaet({ bank: 100 }), gut = bonitaet(reich);
  assert.ok(neu.wert < 35 && gut.wert > 75);
  assert.equal(gut.wert, Math.min(100, gut.gruende.reduce((s, g) => s + g.punkte, 0)));
  assert.ok(bonitaet({ ...reich, fahndung: 80 }).wert < gut.wert && bonitaet({ ...reich, verpasst: 3 }).wert < gut.wert);
  assert.ok(kreditrahmen({ ...reich, bank: 30000, schulden: 10000 }) < kreditrahmen(reich));
  for (const x of [null, undefined, 7, {}, { bank: NaN, einnahmen: 'x', gebaeude: -5, fahndung: Infinity }]) { const b = bonitaet(x); assert.ok(b.wert >= 0 && b.wert <= 100); }
});

test('Kreditentscheid: Zusage, Gegenangebot, Ablehnung mit Rat', () => {
  assert.equal(kreditEntscheid(reich, { betrag: 5000, tage: 10 }, () => 0.5).zusage, true);
  const gegen = kreditEntscheid(reich, { betrag: 90000, tage: 10 }, () => 0.5);
  assert.ok(!gegen.zusage && gegen.gegenangebot.betrag < 90000 && gegen.gegenangebot.zins > 0);
  let nein = 0, ja = 0;
  for (let i = 0; i < 500; i++) {
    const lage = { bank: wuerfel(`a${i}`) * 5000, einnahmen: wuerfel(`b${i}`) * 500, fahndung: wuerfel(`c${i}`) * 100, verpasst: i % 3, schulden: i % 4 * 500, rueckstand: i % 11 === 0 };
    let n = 0;
    const e = kreditEntscheid(lage, { betrag: 50 + i % 40 * 25, tage: 5 }, () => wuerfel(`z${i}${n++}`));
    if (e.zusage) ja++;
    else if (!e.gegenangebot) { nein++; assert.match(e.text, /hilft: .{8,}/); }
    if (e.zusage || e.gegenangebot) assert.ok(e.rate * (e.gegenangebot?.tage ?? 5) > (e.gegenangebot?.betrag ?? 50 + i % 40 * 25), 'Zinsen fehlen');
  }
  assert.ok(ja > 10 && nein > 50);
});

test('Nochmal fragen würfelt am selben Tag nicht neu', () => {
  const w = welt({ bank: 900 });
  const a = w.finanzen.befehl('kreditAnfragen', { betrag: 300, tage: 5 }), b = w.finanzen.befehl('kreditAnfragen', { betrag: 300, tage: 5 });
  assert.equal(a.text, b.text);
  w.finanzen.befehl('kreditAnfragen', { betrag: 300 });
  assert.match(w.finanzen.befehl('kreditAnfragen', { betrag: 300 }).text, /dreimal/);
});

test('Kredit wird in der vereinbarten Zeit abgezahlt', () => {
  const w = welt({ bank: 5000 });
  assert.ok(leihen(w, 1000).ok);
  const { rate } = w.finanzen.kredite[0];
  w.tag(10);
  assert.equal(w.finanzen.kredite.length, 0);
  assert.ok(5000 - w.konto.bank > 200 && 5000 - w.konto.bank < 1200);
  assert.ok(Math.abs(rate - tagesrate(1000, 10, 0.1)) < 40);
  assert.equal(w.finanzen.puenktlich, 10);
});

test('Dreimal nicht gezahlt: Gebäude wird gepfändet, der Überschuss kommt zurück', () => {
  const w = welt({ bank: 5000 });
  w.bauten.set('b1', { besitzer: 'ich', preis: 3000 });
  w.bauten.set('b2', { besitzer: 'ich', preis: 30000 });
  assert.ok(leihen(w, 1500).ok);
  w.konto.bank = 0;
  w.tag(2);
  assert.equal(w.bauten.size, 2);
  assert.ok(w.finanzen.verpasst >= 1);
  w.tag();
  assert.deepEqual([...w.bauten.keys()], ['b2']);
  assert.ok(w.finanzen.schulden < 100 && w.konto.bank >= 0);
});

test('Leihen, abheben und verschwinden lohnt sich nicht', () => {
  const w = welt({ bank: 2000 });
  assert.ok(leihen(w, 1500).ok);
  assert.ok(w.finanzen.abhebbar <= 2000);
  assert.equal(w.finanzen.befehl('abheben', { betrag: 3000 }).ok, false);
  assert.ok(w.finanzen.befehl('abheben', { betrag: w.finanzen.abhebbar }).ok);
  w.tag(12);
  assert.equal(w.konto.bank, 0);
  assert.ok(w.finanzen.befehl('kreditAnfragen', { betrag: 500 }).ok === false);
  assert.ok(w.konto.geld + w.konto.bank <= 2000);
});

test('Kredithai: sofort bar, dann Schläger, dann das Versteck', () => {
  const w = welt({ bank: 100 });
  const f = w.finanzen;
  assert.ok(f.befehl('kredithai', { betrag: 300 }).ok);
  assert.equal(w.konto.geld, 300);
  assert.equal(f.befehl('kredithai', { betrag: 100 }).ok, false);
  w.konto.lagerGeld = 5000;
  w.tag(3);
  assert.equal(w.truppen.length, 0);
  w.tag(1);
  assert.equal(w.truppen[0][0], 'hai');
  assert.ok(w.truppen[0][3].forderung > 300);
  f.eingetrieben(50);
  w.tag(3);
  assert.equal(f.kredite.length, 0);
  assert.ok(w.konto.lagerGeld < 5000 - 400 && w.konto.lagerGeld > 3500);
});

test('Einzahlen: bis 500 $ unauffällig, darüber Fahndung, mit Obergrenze', () => {
  const w = welt({ bank: 0, geld: 9000 });
  assert.ok(w.finanzen.befehl('einzahlen', { betrag: 500 }).ok);
  assert.equal(w.konto.fahndung, 0);
  assert.ok(w.finanzen.befehl('einzahlen', { betrag: 1500 }).ok);
  assert.ok(w.konto.fahndung >= 8);
  assert.equal(w.finanzen.befehl('einzahlen', { betrag: 4000 }).ok, false);
});

// Kauft über mehrere Tage, ohne dass die Uhr am Markt weiterläuft
function aufkaufen(w, id, anteil) {
  for (let rest = anteil; rest > 0; rest -= 5) { w.finanzen.gekauft = {}; assert.ok(w.finanzen.befehl('anteilKaufen', { id, anteil: Math.min(5, rest) }).ok); }
}
const TAGMS = 86400000;
function naechstePleite(id, saat, ab) {
  let t = ab; while (!pleiteSeit(id, t, t + 3600000, saat)) t += 3600000;
  return pleiteSeit(id, t, t + 3600000, saat);
}

test('Anteile: Preis steigt mit der Knappheit, höchstens 5 % am Tag, Hin und Her kostet, Mehrheit bringt Bonus', () => {
  assert.ok(uebernahmepreis(1000, 60, 10) > uebernahmepreis(1000, 0, 10));
  assert.ok(Math.abs(uebernahmepreis(1e6, 51, 1) / 1e4 - 1.5) < 0.01);
  const w = welt({ bank: 1e8 }), f = w.finanzen;
  assert.ok(f.befehl('anteilKaufen', { id: 'reederei', anteil: 4 }).ok);
  assert.equal(f.befehl('anteilKaufen', { id: 'reederei', anteil: 2 }).ok, false);
  assert.ok(f.befehl('anteilKaufen', { id: 'brauerei', anteil: 5 }).ok);
  assert.equal(new Finanzen(w, f.stand()).heuteNoch('reederei'), 1);
  aufkaufen(w, 'reederei', 47);
  assert.equal(f.boni().boot, 0.75);
  const vor = w.konto.bank;
  f.neuerTag();
  assert.ok(w.konto.bank > vor);
  assert.ok(f.befehl('anteilVerkaufen', { id: 'reederei', anteil: 51 }).ok);
  assert.equal(f.boni().boot, 1);
});

test('Preis folgt dem Markt, Splits ändern den Firmenwert nicht', () => {
  let splits = 0;
  for (let i = 0; i < 4000 && splits < 5; i++) {
    const t = 1.7e12 + i * 7200000;
    if (teilung('mine', t, t + 7200000, 'm') === 1 || pleiteSeit('mine', t, t + 7200000, 'm')) continue;
    let s = t; while (teilung('mine', s, s + 1000, 'm') === 1) s += 1000;
    splits++;
    assert.ok(Math.abs(firmenwert('mine', s + 1000, 'm') / firmenwert('mine', s, 'm') - 1) < 0.2);
  }
  assert.ok(splits > 0);
  assert.ok(new Set(Array.from({ length: 9 }, (_, i) => Math.round(firmenwert('zeitung', 1.7e12 + i * TAGMS, 'm')))).size > 5);
});

test('Bank besitzen: bessere Kredite, mehr einzahlen', () => {
  const w = welt({ bank: 2e8, geld: 9000 }), f = w.finanzen;
  assert.ok(kreditrahmen({ ...reich, bankier: true }) > kreditrahmen(reich) * 1.3);
  aufkaufen(w, 'bank', 51);
  assert.equal(f.boni().bank, 1.5);
  assert.ok(f.befehl('einzahlen', { betrag: 2000 }).ok);
  assert.equal(w.konto.fahndung, 0);
});

test('Pleite: Anteile und Bonus weg, auch nach dem Laden; fremde alte Anteile zählen nicht mehr', () => {
  const pleite = naechstePleite('zeitung', 'p', 1.7e12), w = welt({ saat: 'p', bank: 1e8 }), f = w.finanzen;
  w.zeit = pleite - 60000;
  aufkaufen(w, 'zeitung', 51);
  f.gebietRein('anteile:Ben', { t: w.zeit, a: { zeitung: [30, w.zeit] } });
  const spaet = welt({ saat: 'p', stand: f.stand() });
  assert.equal(f.frei('zeitung'), 19);
  for (const x of [w, spaet]) {
    x.zeit = pleite + 5000;
    x.finanzen.tick(3);
    assert.equal(x.finanzen.anteil('zeitung'), 0);
    assert.equal(x.finanzen.boni().ansehen, 0);
    assert.ok(x.texte.some(t => t.includes('wertlos') && t.includes(firmenname('zeitung', pleite - 1000, 'p'))));
  }
  assert.equal(f.frei('zeitung'), 100);
  assert.notEqual(firmenname('zeitung', pleite - 1000, 'p'), firmenname('zeitung', pleite, 'p'));
});

test('Firma retten: nur in Not, nur mit Mehrheit, wirkt meistens, sonst kommt die Hälfte zurück', () => {
  let geklappt = 0, faelle = 0, abgelehnt = 0;
  for (let i = 0; i < 60; i++) {
    const saat = `r${i}`, pleite = naechstePleite('funk', saat, 1.7e12), w = welt({ saat, bank: 1e8 }), f = w.finanzen;
    w.zeit = pleite - 5000;
    aufkaufen(w, 'funk', 50);
    assert.equal(f.befehl('firmaRetten', { id: 'funk', betrag: 1e6 }).ok, false);
    aufkaufen(w, 'funk', 1);
    const bank = w.konto.bank;
    if (!f.befehl('firmaRetten', { id: 'funk', betrag: 1e6 }).ok) { abgelehnt++; continue; }
    assert.equal(bank - w.konto.bank, f.rettungsBedarf('funk'));
    faelle++;
    w.zeit = pleite + 1000; f.tick(3);
    if (f.anteil('funk') === 51) geklappt++;
    assert.deepEqual(f.rettungen, {});
  }
  assert.ok(faelle > 30 && geklappt / faelle > 0.75 && geklappt < faelle, `${geklappt} von ${faelle}, abgelehnt ${abgelehnt}`);
  const w = welt({ bank: 0 });
  w.finanzen.beteiligungen = { bank: { anteil: 60, bezahlt: 1, seit: w.zeit, stand: w.zeit } };
  w.finanzen.rettungen = { bank: { betrag: 1000, bis: w.zeit + 1000 } };
  w.zeit += 2000; w.finanzen.tick(3);
  assert.equal(w.konto.bank, 500);
});

test('Zwei Spieler: Anteile bleiben zusammen bei 100 %, feindliche Übernahme zahlt den anderen aus', () => {
  const a = welt({ name: 'Anna', bank: 1e8 }), b = welt({ name: 'Ben', bank: 1e8 });
  const post = () => { for (const [von, an] of [[a, b], [b, a]]) {
    for (const g of von.geteilt.splice(0)) assert.ok(an.finanzen.gebietRein(g.id, g.wert));
    for (const [n, d] of von.gerufen.splice(0)) assert.ok(an.finanzen.netzRein(n, d, 'x'));
  } };
  aufkaufen(a, 'brauerei', 60);
  b.zeit += 500;
  aufkaufen(b, 'brauerei', 55);
  post();
  for (let i = 0; i < 30; i++) { a.finanzen.tick(0.1); b.finanzen.tick(0.1); }
  post();
  assert.equal(a.finanzen.anteil('brauerei'), 60);
  assert.equal(b.finanzen.anteil('brauerei'), 40);
  assert.equal(a.finanzen.frei('brauerei'), 0);
  const vorher = b.konto.bank;
  a.zeit += 60000; b.zeit = a.zeit; a.finanzen.gekauft = {};
  assert.ok(a.finanzen.befehl('anteilAbkaufen', { id: 'brauerei', von: 'Ben', anteil: 5 }).ok);
  post(); post();
  assert.equal(a.finanzen.anteil('brauerei'), 65);
  assert.equal(b.finanzen.anteil('brauerei'), 35);
  assert.ok(b.konto.bank > vorher);
  // Ohne Antwort kommt das Geld zurück
  a.finanzen.gekauft = {};
  const geld = a.konto.bank;
  a.finanzen.befehl('anteilAbkaufen', { id: 'brauerei', von: 'Ben', anteil: 5 });
  for (let i = 0; i < 210; i++) a.finanzen.tick(0.1);
  assert.equal(a.konto.bank, geld);
});

// 15 Spieltage = 60 Minuten. Häuser bringen 350 $ am Tag für 1.500 $, gehen aber manchmal kaputt.
function leben(saat, weg, ausfall) {
  const w = welt({ saat, bank: 1500 }), f = w.finanzen;
  let nr = 0;
  for (let t = 1; t <= 15; t++) {
    let ein = 200;
    for (const [id, b] of w.bauten) {
      if (b.aus) { b.aus = 0; continue; }
      if (wuerfel(`${saat}${id}${t}`) < ausfall) { b.aus = 1; w.konto.bank -= Math.min(w.konto.bank, 450); } else ein += 350;
    }
    w.konto.bank += ein;
    w.sauberVerdient = [...w.sauberVerdient, ein].slice(-5);
    w.tag();
    if (weg.startsWith('kredit')) for (const betrag of [20000, 5000, 1000]) {
      const r = f.befehl('kreditAnfragen', { betrag, tage: 10 });
      if (r.ok) { f.befehl('kreditAnnehmen', { id: r.angebot.id }); break; }
    }
    if (/bauen/i.test(weg)) while (w.konto.bank >= 1500 && w.bauten.size < 16) { w.konto.bank -= 1500; w.bauten.set(`b${nr++}`, { besitzer: 'ich', preis: 1500 }); }
    if (weg === 'kreditAnteile') for (let p = 5; p; p--) f.befehl('anteilKaufen', { id: 'brauerei', anteil: p });
    assert.ok(w.konto.bank >= 0 && Number.isFinite(f.schulden));
  }
  return w.vermoegen - f.schulden + Object.entries(f.beteiligungen).reduce((s, [id, b]) => s + f.verkaufswert(id, b.anteil), 0);
}
test('Leihen und anlegen ist ein Risiko, keine Geldmaschine', () => {
  const lauf = (weg, ausfall) => Array.from({ length: 120 }, (_, i) => leben(`s${i}`, weg, ausfall)).sort((a, b) => a - b);
  const mitte = l => l[60];
  const eigen = lauf('bauen', 0.12), kredit = lauf('kreditBauen', 0.12), schlecht = lauf('kreditBauen', 0.25), schlechtEigen = lauf('bauen', 0.25);
  assert.ok(mitte(kredit) < mitte(eigen) * 1.35, 'Kredit hebelt zu stark');
  assert.ok(mitte(kredit) > mitte(eigen) * 0.8, 'Kredit lohnt sich nie');
  assert.ok(schlecht[12] < schlechtEigen[12], 'Pech muss mit Kredit teurer sein');
  assert.ok(mitte(lauf('kreditAnteile', 0)) < mitte(lauf('nichts', 0)) * 1.1, 'Anteile auf Pump sind geschenktes Geld');
});

test('Speichern und Laden', () => {
  const w = welt({ bank: 1e8 });
  leihen(w, 2000);
  w.finanzen.befehl('kredithai', { betrag: 200 });
  w.finanzen.befehl('anteilKaufen', { id: 'bank', anteil: 5 });
  w.tag(2);
  const stand = JSON.parse(JSON.stringify(w.finanzen.stand())), neu = welt({ stand });
  assert.equal(neu.finanzen.schulden, w.finanzen.schulden);
  assert.equal(neu.finanzen.kredite.length, 2);
  assert.equal(neu.finanzen.anteil('bank'), 5);
  assert.equal(new Set(neu.finanzen.kredite.map(k => k.id)).size, 2);
});

test('Unsinn schadet nicht', () => {
  const muell = [null, undefined, 0, -5, NaN, Infinity, 1e300, '', 'x', '__proto__', 'constructor', [], {}, { id: '__proto__' }, { betrag: 'viel' }, { betrag: -100 }, { betrag: NaN, id: null }, { betrag: 1e300, tage: -3 },
    { id: 'reederei', anteil: -5 }, { id: 'reederei', anteil: 1e9 }, { id: 'constructor', anteil: 3 }, { id: 'k11', betrag: -1 }];
  const w = welt({ bank: 500, geld: 500 }), f = w.finanzen;
  f.befehl('kredithai', { betrag: 100 });
  for (const typ of ['abheben', 'einzahlen', 'kreditAnfragen', 'kreditAnnehmen', 'kreditTilgen', 'kredithai', 'anteilKaufen', 'anteilVerkaufen', 'anteilAbkaufen', 'firmaRetten']) for (const d of muell) {
    const r = f.befehl(typ, d);
    assert.equal(typeof r.text, 'string');
  }
  for (const m of muell) {
    assert.equal(f.befehl(m, {}), null);
    assert.ok(Array.isArray(f.moeglich(m)));
    f.gebietRein(m, m); f.gebietRein('anteile:Ben', m); f.gebietRein('anteile:Ben', { t: m, a: { reederei: m, brauerei: [m, m] } });
    f.netzRein(m, m, m); f.netzRein('abkauf', { an: 'Anna', nr: 'q', id: m, anteil: m, betrag: m }, m); f.netzRein('abkaufAntwort', { an: 'Anna', nr: 'q', ok: m }, m);
    f.eingetrieben(m); f.tick(m);
    new Finanzen(w, m); new Finanzen(w, { kredite: m, angebote: [m], beteiligungen: { reederei: m }, nummer: m, reserviert: typeof m === 'number' ? NaN : m });
  }
  w.tag(3);
  for (const id of ['bank', 'klub', 'boerse']) for (const m of f.moeglich(id)) assert.ok(typeof m.text === 'string' && m.befehl);
  for (const n of ['bank', 'geld', 'lagerGeld']) assert.ok(w.konto[n] >= 0 && Number.isFinite(w.konto[n]), n);
  assert.ok(w.konto.bank + w.konto.geld + w.konto.lagerGeld <= 1100);
});

test('Mit dem echten Imperium: Kredit, Anteile und Pfändung', async () => {
  const { Imperium } = await import('../spiel/regeln/imperium.js');
  const { KARTEN } = await import('../spiel/stadt/welt.js');
  const i = new Imperium({ name: 'Anna', saat: 'q', zufall: () => 0.5, jetzt: () => 1.7e12 }), hin = ort => Object.assign(i.ich, { x: KARTEN.stadt.orte[ort].x, y: KARTEN.stadt.orte[ort].y });
  i.konto.bank = 90000;
  hin('hafen' in KARTEN.stadt.orte ? 'hafen' : 'klub');
  assert.equal(i.befehl('kreditAnfragen', { betrag: 500, tage: 5 }).ok, false);
  hin('bank');
  const { angebot } = i.befehl('kreditAnfragen', { betrag: 500, tage: 5 });
  assert.ok(i.befehl('kreditAnnehmen', { id: angebot.id }).ok);
  assert.ok(i.moeglich('bank').some(m => m.befehl === 'kreditTilgen'));
  hin('boerse');
  assert.ok(i.befehl('anteilKaufen', { id: 'zeitung', anteil: 5 }).ok);
  const platz = KARTEN.stadt.bauplaetze.find(p => p.id !== 'b_flug').id;
  i.bauten.set(platz, { art: 'wohnhaus', stufe: 1, besitzer: 'ich', schaden: 0, fertigIn: 0 });
  i.konto.bank = 0;
  i.finanzen.beteiligungen = {};
  for (let k = 0; k < 3; k++) i.finanzen.neuerTag();
  assert.ok(!i.bauten.has(platz) && i.finanzen.schulden < 1);
});
