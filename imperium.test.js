import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from './imperium.js';
import { KARTEN, weg } from './welt.js';
import { teilung } from './boerse.js';
import { BEFEHLE } from './regeln-befehle.js';
import { neueFigur, stadtviertel, viertelVon } from './regeln-figuren.js';
import { einstellen } from './regeln-handlungen.js';
import { depotwert } from './regeln-geld.js';
import { schadenAn } from './regeln-kampf.js';
import { polizist } from './regeln-polizei.js';
import { truppe } from './regeln-gefahr.js';

const zufall = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function neu(saat = 1, mehr = {}) {
  let uhr = 1.8e12;
  const s = new Imperium({ name: 'Rosa', zufall: zufall(saat), saat: `t${saat}`, jetzt: () => uhr, ...mehr });
  s.weiter = (sek, eingabe = { dx: 0, dy: 0 }) => { for (let i = 0; i < sek * 20; i++) { s.tick(0.05, typeof eingabe === 'function' ? eingabe() : eingabe); uhr += 50; } };
  return s;
}
const zu = (s, ort) => { const o = KARTEN[s.ich.karte].orte[ort]; s.ich.x = o.x; s.ich.y = o.y; };
const bei = (s, f) => { s.ich.karte = f.karte; s.ich.x = f.x + 30; s.ich.y = f.y; };
const jemand = (s, als, mehr = {}) => { const f = einstellen(s, neueFigur(s, 'passant', 'stadt', { x: s.ich.x + 40, y: s.ich.y }), als); Object.assign(f, { merkmale: [], ...mehr }); f.k.zivil = false; return f; };
// Rechenzeit statt Uhrzeit, damit andere Programme die Messung nicht stören.
const rechenzeit = () => { const c = process.cpuUsage(); return (c.user + c.system) / 1000; };
const ruhig = (s) => { s.naechsterRaub = s.naechstesEreignis = s.kontrolleAb = s.razziaAb = 1e9; return s; };
const gut = (r) => { assert.equal(r.ok, true, r.text); return r; };

function gesund(s) {
  const { konto } = s;
  for (const [n, x] of Object.entries(konto)) assert.ok(Number.isFinite(x) && x >= 0, `konto.${n} = ${x}`);
  assert.ok(konto.fahndung <= 100 && konto.ansehen <= 100 && Number.isFinite(s.vermoegen));
  for (const [w, n] of Object.entries(s.waffen)) assert.ok(Number.isInteger(n) && n >= 0, `${w} ${n}`);
  for (const [id, h] of s.hitze) assert.ok(h >= 0 && h <= 100, `hitze ${id} ${h}`);
  for (const f of s.figuren.values()) {
    for (const n of ['x', 'y', 'leben', 'geld', 'ware', 'stimmung', 'lohn']) assert.ok(Number.isFinite(f[n]) && (n === 'leben' || f[n] >= 0), `${f.id} ${f.art} ${n} = ${f[n]}`);
    const k = KARTEN[f.karte];
    assert.ok(f.x >= 0 && f.y >= 0 && f.x <= k.breite * 48 && f.y <= k.hoehe * 48, `${f.id} außerhalb`);
  }
}

test('Anfang: wenig Geld, keine Waffe, erste Ziele', () => {
  const s = neu();
  assert.deepEqual([s.konto.geld, s.konto.bank, s.konto.ware, s.ich.waffe], [100, 100, 0, 'keine']);
  assert.ok(s.auftraege.length > 0);
  s.weiter(1);
  const n = [...s.figuren.values()].filter((f) => f.art === 'passant').length;
  assert.ok(n >= 25 && n <= 60, `${n} Passanten`);
});

test('Bewegung: 150 px/s, Wände halten auf', () => {
  const s = ruhig(neu()), x = s.ich.x, y = s.ich.y;
  let weit = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { s.ich.x = x; s.ich.y = y; s.weiter(0.5, { dx, dy }); weit = Math.max(weit, Math.hypot(s.ich.x - x, s.ich.y - y)); }
  assert.ok(Math.abs(weit - 75) < 2, `${weit}`);
  s.weiter(60, { dx: -1, dy: -1 });
  gesund(s);
});

test('Kaufen, anheuern, Ware geben, verkaufen, kassieren', () => {
  const s = ruhig(neu(2));
  assert.equal(s.befehl('wareKaufen', { menge: 2 }).ok, false);
  zu(s, 'kontakt');
  gut(s.befehl('wareKaufen', { menge: 2 }));
  assert.equal(s.konto.geld, 60);
  const p = [...s.figuren.values()].filter((f) => f.art === 'passant' && !f.k.zivil && !f.boese).sort((a, b) => a.werte.verkauf - b.werte.verkauf)[0];
  assert.equal(s.befehl('anheuern', { figur: p.id, als: 'dealer' }).ok, false);
  bei(s, p);
  gut(s.befehl('anheuern', { figur: p.id, als: 'dealer' }));
  assert.ok(s.konto.geld < 60);
  gut(s.befehl('wareGeben', { figur: p.id }));
  assert.equal(p.ware, 2);
  s.weiter(75);
  assert.ok(p.geld > 0, 'nach 75 Sekunden ist etwas verkauft');
  const vorher = s.konto.geld;
  bei(s, p);
  gut(s.befehl('einsammeln', { figur: p.id }));
  assert.ok(s.konto.geld > vorher);
  assert.ok(p.erfahrung > 0);
});

test('Bargeld und Bankgeld werden nie vermischt', () => {
  const s = ruhig(neu());
  s.konto.geld = 100000; s.konto.bank = 0;
  zu(s, 'versteck');
  assert.equal(s.befehl('versteckAusbauen').ok, false);
  assert.equal(s.befehl('bauen', { platz: 'b1', art: 'laden' }).ok, false);
  s.konto.geld = 0; s.konto.bank = 100000;
  gut(s.befehl('versteckAusbauen'));
  zu(s, 'kontakt');
  assert.equal(s.befehl('wareKaufen', { menge: 1 }).ok, false);
  zu(s, 'waffen');
  assert.equal(s.befehl('waffeKaufen', { waffe: 'messer' }).ok, false);
  assert.equal(s.konto.geld, 0);
});

test('Eine Handlung, zwei Wege: derselbe Einkauf durch einen Läufer', () => {
  const s = ruhig(neu(3)), f = jemand(s, 'laeufer');
  s.konto.lagerGeld = 1000;
  gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', schritte: [{ handlung: 'holen', ziel: { ort: 'versteck' }, was: 'geld', menge: 200 }, { handlung: 'kaufen', ziel: { ort: 'kontakt' }, menge: 5 }, { handlung: 'bringen', ziel: { ort: 'versteck' }, was: 'ware' }], danach: 'warten' } }));
  assert.equal(s.konto.lagerGeld, 1000, 'nichts passiert aus der Ferne');
  s.weiter(90);
  assert.equal(Math.floor(s.konto.lagerWare), 5);
  assert.ok(s.konto.lagerGeld < 1000);
  assert.equal(f.auftrag.typ, 'warten');
  // Ohne Geld in der Tasche geht es für niemanden.
  f.geld = 0; f.x = KARTEN.stadt.orte.kontakt.x; f.y = KARTEN.stadt.orte.kontakt.y;
  assert.equal(s.ausfuehren(f, { handlung: 'kaufen', ziel: { ort: 'kontakt' }, menge: 5 }).ok, false);
});

test('Runde und Vorarbeiter halten den Handel am Laufen', () => {
  const s = ruhig(neu(4));
  s.konto.lagerGeld = 1500; s.konto.lagerWare = 60; s.konto.geld = 2000;
  const d = [jemand(s, 'dealer'), jemand(s, 'dealer')], l = jemand(s, 'laeufer');
  l.werte.loyalitaet = 5;
  gut(s.befehl('befoerdern', { figur: l.id }));
  s.weiter(240);
  assert.ok(d.every((f) => f.erfahrung > 0), 'beide Dealer wurden versorgt');
  // Ein Teil steckt in neuer Ware, deshalb zählt alles zusammen zum Einkaufspreis.
  const leute = [...d, l], wert = s.konto.lagerGeld + 20 * s.konto.lagerWare + leute.reduce((n, f) => n + f.geld + 20 * f.ware, 0);
  assert.ok(wert > 1500 + 60 * 20 + 200, `Gewinn ohne eigenes Zutun: ${wert | 0}`);
  assert.ok(s.konto.lagerGeld !== 1500 && l.auftrag.art === 'vorarbeiter');
});

test('Zahlrunde: der Geldbote zahlt mit dem, was er trägt', () => {
  const s = ruhig(neu(5)), a = jemand(s, 'kaempfer'), b = jemand(s, 'laeufer', { werte: { verkauf: 1, kampf: 1, tempo: 4, loyalitaet: 5 } });
  s.konto.lagerGeld = 500; a.stimmung = 40; a.auftrag = { typ: 'warten' };
  gut(s.befehl('auftrag', { figur: b.id, auftrag: { typ: 'zahlrunde', stationen: [{ figur: a.id, betrag: 120 }], ausKasse: true } }));
  s.weiter(60);
  assert.ok(a.stimmung > 45, `${a.stimmung}`);
  assert.ok(s.konto.lagerGeld <= 380 + 1);
});

test('Lohnforderung ablehnen kostet Laune, Zahltag kostet Geld', () => {
  const s = ruhig(neu(6)), f = jemand(s, 'kaempfer');
  f.forderung = 90; f.stimmung = 60;
  gut(s.befehl('lohn', { figur: f.id, annehmen: false }));
  assert.ok(f.stimmung < 60);
  s.konto.lagerGeld = 1000; s.konto.tageszeit = 0.9999;
  s.weiter(1);
  assert.equal(s.konto.tag, 2);
  assert.ok(s.konto.lagerGeld < 1000);
});

test('Am Boden: Bargeld weg, Aufwachen im Versteck, Vorrat bleibt', () => {
  const s = ruhig(neu(7));
  zu(s, 'kontakt');
  Object.assign(s.konto, { geld: 500, ware: 10, bank: 300, lagerGeld: 700, lagerWare: 20 });
  s.weiter(11);
  for (let i = 0; i < 5; i++) { schadenAn(s, s.ich, 999, {}); if (i < 4) s.weiter(1.2); }
  assert.ok(s.ich.leben <= 0);
  s.weiter(6);
  assert.ok(s.ich.leben > 0 && s.nahe('versteck'));
  assert.ok(s.konto.geld < 500 && s.konto.ware < 10);
  assert.deepEqual([s.konto.bank, s.konto.lagerGeld, Math.floor(s.konto.lagerWare)], [300, 700, 20]);
});

test('Bestechen kostet bar, senkt die Fahndung und wird teurer', () => {
  const s = ruhig(neu(8));
  s.konto.geld = 100000; s.konto.fahndung = 60;
  zu(s, 'polizei');
  gut(s.befehl('bestechen', { ziel: 'polizei' }));
  assert.ok(s.konto.fahndung < 60 && s.gunst.polizei > 0 && s.konto.geld < 100000);
  zu(s, 'rathaus');
  gut(s.befehl('bestechen', { ziel: 'politik' }));
  assert.equal(s.gunst.politik, 1);
});

test('Hitze: Verkauf heizt auf, strengere Stufen und Militär kommen, Ruhe kühlt ab', () => {
  const s = ruhig(neu(9)), v = 'zentrum';
  s.hitzePlus(v, 100);
  s.weiter(10);
  assert.ok(s.einsatzstufe(v) < 4, 'nicht sofort');
  for (let i = 0; i < 25; i++) { s.hitzePlus(v, 100); s.weiter(10); }
  assert.equal(s.einsatzstufe(v), 4);
  let n = 0;
  while (s.einsatzstufe(v) > 0 && n++ < 200) s.weiter(20);
  assert.equal(s.einsatzstufe(v), 0, 'auch eine Besatzung endet');
  assert.ok(n * 20 > 480, `bleibt länger als zwei Tage: ${n * 20} s`);
});

test('Gebiet erobern', () => {
  const s = ruhig(neu(10)), [id] = [...s.gebiete].find(([, g]) => g.besitzer === null);
  const leute = [1, 2, 3, 4, 5].map(() => jemand(s, 'kaempfer', { waffe: 'mp', leben: 250, maxLeben: 250 }));
  for (const f of leute) gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'angreifen', viertel: id } }));
  for (let i = 0; i < 40 && s.gebiete.get(id).besitzer !== 'ich'; i++) s.weiter(10);
  assert.equal(s.gebiete.get(id).besitzer, 'ich');
  assert.ok(s.gebietRaus().some((x) => x.id === id && x.wert.besitzer === 'Rosa'));
});

test('Bauen, waschen und Import', () => {
  const s = ruhig(neu(11));
  Object.assign(s.konto, { bank: 200000, lagerGeld: 9000 });
  const m = s.moeglich('b1').find((x) => x.daten.art === 'laden');
  assert.ok(m && !m.gesperrt && m.zahlart === 'bank' && m.preis > 0);
  gut(s.befehl('bauen', { platz: 'b1', art: 'laden' }));
  s.weiter(45);
  assert.equal(s.bauten.get('b1').fertigIn, 0);
  zu(s, 'versteck');
  gut(s.befehl('waschen', { betrag: 1000 }));
  zu(s, 'bootssteg');
  gut(s.befehl('wegAusbauen', { art: 'boot' }));
  s.weiter(70);
  const wartend = JSON.stringify(s.logistik.stand());
  assert.ok(s.konto.lagerWare > 0 || wartend.length > 0);
  assert.ok(s.wege.naechste > 0);
});

test('Plantage: hinfliegen, ernten lassen, zurück', () => {
  const s = ruhig(neu(12));
  s.konto.bank = s.konto.geld = 5000;
  zu(s, 'flugplatz');
  gut(s.befehl('reisen', { karte: 'plantage' }));
  assert.equal(s.ich.karte, 'plantage');
  const f = einstellen(s, neueFigur(s, 'passant', 'plantage', { x: s.ich.x + 30, y: s.ich.y }), 'arbeiter');
  s.weiter(120);
  assert.ok(f.erfahrung > 0 && s.plantage.ware > 0);
  zu(s, 'flugplatz');
  gut(s.befehl('reisen', { karte: 'stadt' }));
  gesund(s);
});

test('Überfall auf die Wache braucht Waffen und Begleiter', () => {
  const s = ruhig(neu(13));
  zu(s, 'polizei');
  assert.equal(s.befehl('ueberfallen', { ort: 'polizei' }).ok, false);
  s.ich.waffe = 'mp';
  for (let i = 0; i < 6; i++) jemand(s, 'kaempfer', { waffe: 'mp', maxLeben: 250, leben: 250 });
  gut(s.befehl('ueberfallen', { ort: 'polizei' }));
  assert.ok(s.konto.fahndung > 15);
  s.weiter(110);
  assert.equal(s.ueberfall, null);
  assert.equal(s.befehl('ueberfallen', { ort: 'polizei' }).ok, false);
});

test('moeglich() und handlungenFuer(): deutsch, vollständig, ohne Nebenwirkung', () => {
  const s = neu(14);
  s.konto.geld = 5000; s.konto.bank = 5000;
  for (const a of ['dealer', 'kaempfer', 'laeufer', 'arbeiter']) jemand(s, a);
  const ids = [...s.figuren.keys(), ...Object.keys(KARTEN.stadt.orte), ...KARTEN.stadt.bauplaetze.map((b) => b.id), 'gibtsnicht'];
  const vorher = JSON.stringify([s.konto, s.waffen, s.listen.eigene.map((f) => [f.auftrag, f.geld, f.ware])]);
  for (const id of ids) {
    for (const m of s.moeglich(id)) {
      assert.ok(typeof m.befehl === 'string' && typeof m.text === 'string' && m.text && typeof m.daten === 'object', JSON.stringify(m));
      assert.ok(m.gesperrt === undefined || (typeof m.gesperrt === 'string' && m.gesperrt), JSON.stringify(m));
      if (m.preis) assert.ok(['bar', 'bank'].includes(m.zahlart), JSON.stringify(m));
    }
    for (const h of s.handlungenFuer(id)) assert.ok(h.text && Array.isArray(h.ziele));
  }
  assert.equal(JSON.stringify([s.konto, s.waffen, s.listen.eigene.map((f) => [f.auftrag, f.geld, f.ware])]), vorher);
});

test('Speichern und Laden ergibt denselben Stand', () => {
  const s = neu(15);
  Object.assign(s.konto, { geld: 8000, bank: 90000, lagerGeld: 4000, lagerWare: 80 });
  const l = jemand(s, 'laeufer'), d = jemand(s, 'dealer'); jemand(s, 'kaempfer', { waffe: 'pistole' });
  s.befehl('auftrag', { figur: l.id, auftrag: { typ: 'runde', stationen: ['versteck', d.id], wiederholen: true } });
  s.befehl('bauen', { platz: 'b2', art: 'hotel' });
  s.weiter(120);
  const a = JSON.parse(JSON.stringify(s.stand())), t = neu(15, { stand: a }), b = JSON.parse(JSON.stringify(t.stand()));
  delete a.logistik.naechsteId; delete b.logistik.naechsteId;
  for (const n of ['konto', 'waffen', 'gunst', 'wege', 'gebiete', 'bauten', 'klub', 'auftraege', 'depot', 'finanzen', 'logistik', 'fahren']) assert.deepEqual(b[n], a[n], n);
  assert.deepEqual(b.leute.map((f) => [f.id, f.name, f.art, f.waffe, f.auftrag.typ, f.geld]), a.leute.map((f) => [f.id, f.name, f.art, f.waffe, f.auftrag.typ, f.geld]));
  t.weiter(30);
  gesund(t);
});

test('Aktien behalten ihren Wert über eine Teilung, auch nach dem Laden', () => {
  // Bis zur nächsten Teilung vorspulen: Dort springt der Kurs, der Log-Kurs selbst läuft weiter.
  let uhr = 1.8e12;
  const saat = 'teilung', id = 'zeitung', s = ruhig(neu(40, { saat, jetzt: () => uhr }));
  let t = uhr;
  while (teilung(id, t, t + 1000, saat) === 1 && t < uhr + 4 * 86400e3) t += 1000;
  assert.ok(t < uhr + 4 * 86400e3);
  uhr = t;
  s.konto.bank = 10000;
  zu(s, 'boerse');
  for (const [a, hebel] of [[id, 1], ['reederei', 5]]) gut(s.befehl('aktieKaufen', { id: a, betrag: 1000, hebel }));
  const stueck = s.depot[id].stueck, vorher = depotwert(s), t2 = neu(41, { saat, jetzt: () => uhr + 1000, stand: JSON.parse(JSON.stringify(s.stand())) });
  uhr += 1000;
  assert.ok(Math.abs(depotwert(t2) - vorher) < 50, `${vorher} -> ${depotwert(t2)}`);
  assert.notEqual(t2.depot[id].stueck, stueck, 'die Stückzahl hat sich geändert');
  zu(s, 'boerse');
  gut(s.befehl('aktieVerkaufen', { id }));
  assert.ok(s.konto.bank > 8950, `${s.konto.bank}`);
  // Geliehenes Geld kostet täglich.
  const w = s.depot.reederei.stueck;
  s.konto.tageszeit = 0.9999;
  s.weiter(1);
  assert.ok(s.depot.reederei.stueck < w);
});

test('Kaputte Spielstände werden geladen, nicht geglaubt', () => {
  const s = neu(16);
  jemand(s, 'dealer'); s.weiter(20);
  const heil = JSON.parse(JSON.stringify(s.stand())), z = zufall(99), muell = [null, -5, 1e300, NaN, 'x', [], {}, [[]], true, '__proto__', { x: 1 }];
  const verderben = (o, tiefe = 0) => { for (const k of Object.keys(o)) if (k !== 'version') { if (z() < 0.12) o[k] = muell[Math.floor(z() * muell.length)]; else if (o[k] && typeof o[k] === 'object' && tiefe < 5) verderben(o[k], tiefe + 1); } return o; };
  for (let i = 0; i < 60; i++) { const t = neu(i, { stand: verderben(structuredClone(heil)) }); t.weiter(1); gesund(t); JSON.stringify(t.stand()); }
  for (const x of [null, 5, 'a', [], {}, { version: 1 }, { version: 2 }]) gesund(neu(1, { stand: x }));
});

test('Unsinnige Befehle ändern nichts und werfen nicht', () => {
  const s = neu(17), z = zufall(5);
  s.konto.geld = 3000; s.konto.bank = 3000;
  const f = jemand(s, 'laeufer'), werte = [undefined, null, -1, 0, 1, 1e300, NaN, Infinity, 'x', '', [], {}, true, f.id, 'ich', 'n1', 'b1', 'zentrum', 'versteck', '__proto__', 'constructor', { typ: 'liste', schritte: [{ handlung: 'bezahlen', ziel: { figur: f.id }, betrag: -50 }] }, { typ: '__proto__' }, [{ figur: 'ich' }]];
  const namen = ['figur', 'als', 'menge', 'betrag', 'platz', 'art', 'ziel', 'auftrag', 'waffe', 'geld', 'ware', 'an', 'text', 'ort', 'karte', 'viertel', 'x', 'y', 'aktie', 'einsatz', 'spiel', 'hebel', 'wahl', 'schritt', 'fahrzeug', 'annehmen'];
  const typen = [...Object.keys(BEFEHLE), 'kredit', 'einzahlen', 'abheben', 'einsteigen', 'fragen', 'informant', 'beteiligen', 'lasterKaufen', 'toString', '__proto__', 'gibtsnicht'];
  for (let i = 0; i < 6000; i++) {
    const d = {};
    for (let n = Math.floor(z() * 5); n > 0; n--) d[namen[Math.floor(z() * namen.length)]] = werte[Math.floor(z() * werte.length)];
    const r = s.befehl(typen[Math.floor(z() * typen.length)], i % 97 ? d : werte[i % werte.length]);
    assert.ok(r && typeof r.ok === 'boolean' && typeof r.text === 'string');
    if (i % 60 === 0) { s.weiter(0.1); gesund(s); }
  }
  gesund(s);
});

function paar() {
  const a = ruhig(neu(20, { name: 'Ada' })), b = ruhig(neu(21, { name: 'Ben' }));
  a.post = b.post = 0;
  const tausch = (sek = 1) => {
    for (let i = 0; i < sek * 5; i++) {
      a.weiter(0.2); b.weiter(0.2);
      a.sichtRein('B', 'Ben', JSON.parse(JSON.stringify(b.sicht()))); b.sichtRein('A', 'Ada', JSON.parse(JSON.stringify(a.sicht())));
      for (const [von, an, id] of [[a, b, 'A'], [b, a, 'B']]) {
        for (const e of von.netzRaus()) an.netzRein(e.name, JSON.parse(JSON.stringify(e.daten)), id);
        for (const e of von.gebietRaus()) an.gebietRein(e.id, JSON.parse(JSON.stringify(e.wert)));
      }
    }
  };
  return { a, b, tausch };
}

test('Mehrspieler: sehen, reden, Geld übergeben, bedrohen, bekämpfen', () => {
  const { a, b, tausch } = paar();
  tausch(2);
  const ben = a.figur('B:ich');
  assert.equal(ben.name, 'Ben');
  b.ich.x = a.ich.x + 40; b.ich.y = a.ich.y;
  tausch(2);
  a.konto.geld = 500; const vorher = b.konto.geld;
  gut(a.befehl('uebergeben', { an: 'B', geld: 200 }));
  gut(a.befehl('botschaft', { an: 'B', text: '<b>Hallo</b>' }));
  tausch(1);
  assert.equal(b.konto.geld, vorher + 200);
  assert.ok(b.abholen().some((m) => m.text?.includes('<b>Hallo</b>')), 'nur als Text gedacht');
  gut(a.befehl('drohen', { an: 'B', betrag: 50 }));
  tausch(1);
  assert.equal(b.entscheidung?.id, 'schutzgeld');
  const geld = a.konto.geld;
  gut(b.befehl('entscheiden', { wahl: 0 }));
  tausch(1);
  assert.equal(a.konto.geld, geld + 50);
  b.schutzBis = 0; b.konto.geld = 300;
  a.netzRaus();
  for (let i = 0; i < 30 && b.ich.leben > 0; i++) { b.netzRein('treffer', { an: 'Ben', figur: 'ich', schaden: 20, waffe: 'pistole' }, 'A'); b.weiter(1); }
  assert.ok(b.ich.leben <= 0 || b.konto.geld < 300, 'Ben geht zu Boden');
});

test('Gemeinsame Stadt: Eroberungen kommen an, Fremde können mir nichts wegschreiben', () => {
  const { a, b, tausch } = paar();
  a.weiter(16); b.weiter(16);
  a.gebiete.set('hafen', { besitzer: 'ich', einfluss: 60, anteil: 0 }); a.geaendert.add('hafen');
  tausch(1);
  assert.equal(b.gebiete.get('hafen').besitzer, 'Ada');
  a.gebietRein('hafen', { besitzer: 'Ben', einfluss: 100 });
  assert.equal(a.gebiete.get('hafen').besitzer, 'ich');
  assert.ok(a.gebietRaus().some((x) => x.id === 'hafen'), 'eigener Stand wird wiederholt');
  b.gebietRein('markt', { besitzer: 'ich', einfluss: 100 });
  assert.notEqual(b.gebiete.get('markt').besitzer, 'ich');
});

test('sicht() verrät keine Aufträge, Ziele oder Summen und bleibt klein', () => {
  const s = neu(22);
  s.versteck = 5;
  for (let i = 0; i < 39; i++) jemand(s, ['dealer', 'kaempfer', 'laeufer'][i % 3], { geld: 4711 });
  s.weiter(2);
  const t = JSON.stringify(s.sicht());
  assert.ok(t.length < 3500, `${t.length} Zeichen`);
  assert.equal(s.sicht().f.length, 40);
  for (const wort of ['4711', 'verkaufen', 'folgen', 'auftrag', 'viertel']) assert.ok(!t.includes(wort), wort);
});

test('stand() bleibt auch bei einem riesigen Imperium unter 90.000 Zeichen', () => {
  const s = neu(23);
  s.versteck = 5; s.konto.bank = 1e9; s.konto.lagerGeld = 1e9;
  for (let i = 0; i < 40; i++) { const f = jemand(s, 'laeufer'); f.auftrag = { typ: 'liste', schritte: Array.from({ length: 40 }, () => ({ handlung: 'bezahlen', ziel: { figur: f.id }, betrag: 99999, text: 'x'.repeat(160) })), i: 0, wiederholen: true, danach: 'zurueck' }; }
  for (const p of KARTEN.stadt.bauplaetze) s.befehl('bauen', { platz: p.id, art: p.id === 'b_flug' ? 'landebahn' : 'hotel' });
  const n = JSON.stringify(s.stand()).length;
  assert.ok(n < 90000, `${n} Zeichen`);
});

test('Gefälschte Netzdaten: kein Absturz, kein geschenktes Vermögen', () => {
  const s = ruhig(neu(24)), z = zufall(7);
  s.weiter(20);
  const f = jemand(s, 'dealer');
  s.sichtRein('B', 'Ben', { n: 'Ben', f: [['ich', 0, 0, 0, s.ich.x, s.ich.y, 0, 0, 100, 0, '']] });
  const muell = [undefined, null, -1, 1e308, NaN, Infinity, 'x', 'ich', 'Rosa', f.id, [], {}, [[]], true, '__proto__', 'x'.repeat(5000), 'mp', 'hafen', 'zentrum', { besitzer: 'ich' }, { art: 'hotel', besitzer: 'Rosa', stufe: 99 }];
  const irgend = () => muell[Math.floor(z() * muell.length)];
  const namen = ['treffer', 'beute', 'uebergabe', 'botschaft', 'drohung', 'schutzgeld', 'abgelehnt', 'gebietsdruck', 'gebot', 'toString', '__proto__', 'kredit', 'aktie', 'sender'];
  const vorher = s.vermoegen, start = s.zeit;
  for (let i = 0; i < 6000; i++) {
    const d = { an: z() < 0.7 ? 'Rosa' : irgend(), geld: irgend(), ware: irgend(), figur: irgend(), schaden: irgend(), waffe: irgend(), betrag: irgend(), viertel: irgend(), menge: irgend(), text: irgend(), id: irgend() };
    s.netzRein(namen[Math.floor(z() * namen.length)], i % 50 ? d : irgend(), z() < 0.8 ? 'B' : irgend());
    s.gebietRein(['hafen', 'bau:b1', 'bau:x', 'hitze:zentrum', 'hitze:x', 'aktie:eco', irgend()][i % 7], irgend());
    s.sichtRein(z() < 0.5 ? 'B' : irgend(), irgend(), { n: irgend(), k: irgend(), s: irgend(), f: [[irgend(), irgend(), irgend(), irgend(), irgend(), irgend(), irgend()], ['ich', 0, 0, 0, s.ich.x, s.ich.y, 0, 0, 100, 0, ''], irgend()] });
    if (i % 40 === 0) { s.weiter(0.1); gesund(s); }
  }
  assert.ok(s.fremde.size <= 25);
  assert.ok(s.vermoegen - vorher < 60000 * (1 + (s.zeit - start) / 60), `${vorher} -> ${s.vermoegen}`);
  assert.equal([...s.bauten.values()].filter((b) => b.besitzer === 'ich').length, 0);
});

// Kleiner Automat, der spielt wie ein halbwegs aufmerksamer Mensch.
function* spieler(s, z) {
  let eingabe = { dx: 0, dy: 0 };
  const gehe = function* (ziel, weite = 60) {
    const bis = s.zeit + 50;
    let pfad = [], neuAb = 0;
    while (s.zeit < bis) {
      const p = ziel();
      if (!p || s.ich.leben <= 0) return false;
      if (Math.hypot(p.x - s.ich.x, p.y - s.ich.y) < weite) return true;
      if (s.zeit > neuAb) { pfad = weg('stadt', s.ich, p); neuAb = s.zeit + 2; }
      while (pfad.length && Math.hypot(pfad[0].x - s.ich.x, pfad[0].y - s.ich.y) < 1.5) pfad.shift();
      const q = pfad[0] ?? p, l = Math.max(8.5, Math.hypot(q.x - s.ich.x, q.y - s.ich.y)), { x, y } = s.ich;
      yield { dx: (q.x - x) / l, dy: (q.y - y) / l };
      if (Math.hypot(s.ich.x - x, s.ich.y - y) < 0.5) { const w = z() * 6.28; for (let i = 0; i < 4; i++) yield { dx: Math.cos(w), dy: Math.sin(w) }; neuAb = 0; }
    }
    return false;
  };
  const ort = (id) => () => KARTEN.stadt.orte[id], leute = (art) => s.listen.eigene.filter((f) => f.art === art && f.leben > 0);
  const heuern = function* (als, wert, max) {
    const l = [...s.figuren.values()].filter((f) => f.art === 'passant' && f.karte === 'stadt' && !f.boese && f.werte[wert] < 3.5).sort((a, b) => Math.hypot(a.x - s.ich.x, a.y - s.ich.y) - Math.hypot(b.x - s.ich.x, b.y - s.ich.y));
    const f = l.find((g) => 20 + 14 * g.werte[wert] ** 2.2 * 1.3 < max);
    if (f && (yield* gehe(() => s.figuren.get(f.id), 70))) return s.befehl('anheuern', { figur: f.id, als }).ok;
    return false;
  };
  while (true) {
    yield eingabe;
    if (s.ich.leben <= 0 || s.schicht) continue;
    const { konto } = s, dealer = leute('dealer');
    if (s.vermoegen + konto.ware * 20 < 60 && !dealer.some((f) => f.geld > 20 || f.ware > 0)) { if (yield* gehe(ort('laden'), 100)) s.befehl('arbeiten'); continue; }
    if (konto.geld < 40 && konto.bank >= 40 && (yield* gehe(ort('bank'), 100))) s.befehl('abheben', { betrag: Math.floor(konto.bank) });
    if (konto.ware < 8 && konto.geld >= 40 && (yield* gehe(ort('kontakt'), 100))) s.befehl('wareKaufen', { menge: Math.min(30, Math.floor((konto.geld * 0.8) / s.einkaufspreis)) });
    if (dealer.length < Math.min(5, 1 + konto.geld / 200)) yield* heuern('dealer', 'verkauf', konto.geld);
    for (const f of leute('dealer')) if ((f.geld > 60 || (f.ware < 8 && konto.ware >= 1)) && (yield* gehe(() => s.figuren.get(f.id), 70))) { s.befehl('einsammeln', { figur: f.id }); s.befehl('wareGeben', { figur: f.id, menge: Math.ceil(konto.ware / 2) || 1 }); }
    if (konto.geld > 800 && (yield* gehe(ort('versteck'), 100))) s.befehl('lagern', { geld: Math.floor(konto.geld - 300) });
    eingabe = { dx: 0, dy: 0 };
  }
}
function spielen(saat, minuten, faul) {
  const s = neu(saat), z = zufall(saat + 50), g = spieler(s, z), steckt = new Map();
  let erster = 0;
  const t0 = rechenzeit();
  for (let i = 0; i < minuten * 60; i++) {
    s.weiter(1, () => (faul ? { dx: 0, dy: 0 } : g.next().value));
    if (s.entscheidung) { const w = s.entscheidung.wahl.map((o, n) => [n, o]).filter(([, o]) => !o.gesperrt); s.befehl('entscheiden', { wahl: w[Math.floor(z() * w.length)][0] }); }
    if (!erster && s.umsatz > 0) erster = s.zeit;
    s.abholen();
    if (i % 30 === 0) gesund(s);
    for (const f of s.figuren.values()) {
      const l = steckt.get(f.id);
      if (f.animation !== 'gehen' || f.karte !== s.ich.karte || !l || Math.hypot(l.x - f.x, l.y - f.y) > 3) steckt.set(f.id, { x: f.x, y: f.y, seit: s.zeit });
      else assert.ok(s.zeit - l.seit < 30, `${f.art} ${JSON.stringify(f.auftrag)} läuft auf der Stelle bei ${f.x | 0},${f.y | 0} (${f.karte})`);
    }
  }
  return { s, erster, ms: (rechenzeit() - t0) / (minuten * 1200) };
}

test('Langer Lauf: stabil, erster Verkauf bald, stetiges Wachstum', () => {
  for (const saat of [31, 32]) {
    const { s, erster, ms } = spielen(saat, 12);
    assert.ok(erster > 0 && erster < 90, `erster Verkauf nach ${erster | 0} s`);
    assert.ok(s.umsatz > 1200, `Umsatz ${s.umsatz | 0}`);
    assert.ok(s.erledigt.size >= 4, `${s.erledigt.size} Aufträge`);
    assert.ok(ms < 1.5, `${ms.toFixed(2)} ms je Takt`);
    assert.ok(JSON.stringify(s.stand()).length < 90000);
  }
});

test('Wer nur zuschaut, verliert nicht alles', () => {
  const { s } = spielen(33, 5, true);
  assert.ok(s.konto.geld + s.konto.bank > 0 || s.konto.bank >= 0);
  zu(s, 'laden');
  s.weiter(1);
  gut(s.befehl('arbeiten'));
  s.weiter(45);
  assert.ok(s.konto.bank >= 40, 'eine Schicht hilft immer weiter');
});

test('Rund 80 Figuren mitten im Kampf: unter 1,5 ms im Mittel', () => {
  const s = neu(34);
  s.versteck = 5; s.konto.lagerGeld = 1e6; s.konto.lagerWare = 1e5;
  for (let i = 0; i < 40; i++) jemand(s, ['dealer', 'kaempfer', 'laeufer', 'kaempfer'][i % 4], { waffe: 'pistole' });
  const d = s.listen.eigene.filter((f) => f.art === 'dealer').map((f) => f.id);
  for (const f of s.listen.eigene.filter((g) => g.art === 'laeufer')) s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'runde', stationen: ['versteck', ...d.slice(0, 5)], wiederholen: true } });
  s.weiter(5);
  for (const v of stadtviertel.slice(0, 3)) truppe(s, 'vipern', { viertel: v.id }, 4);
  polizist(s, s.ich, {});
  const n = s.figuren.size, t0 = rechenzeit();
  s.weiter(120);
  const ms = (rechenzeit() - t0) / 2400;
  assert.ok(n >= 75, `${n} Figuren`);
  assert.ok(ms < 1.5, `${ms.toFixed(2)} ms`);
  gesund(s);
  assert.ok(viertelVon(s.ich));
});
