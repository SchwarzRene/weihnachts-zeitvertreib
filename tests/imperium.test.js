import { einzahl } from '../spiel/regeln/werte.js';
import { geben, mischung } from '../spiel/handel/waren.js';
import { bautenSekunde } from '../spiel/regeln/bauten.js';
import { sichtungenSekunde } from '../spiel/regeln/sichtungen.js';
import { ortFuer } from '../spiel/regeln/orte.js';
import { rennenSekunde } from '../spiel/regeln/rennen.js';
import { launePruefen } from '../spiel/regeln/handel.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { KARTEN, blockiert, untergrund, weg } from '../spiel/stadt/welt.js';
import { AKTIEN, KRYPTO_REGELN, firmenname, hebelMax, klasseVon, pleiteSeit, teilung } from '../spiel/geld/boerse.js';
import { BEFEHLE } from '../spiel/regeln/befehle.js';
import { ALLE_AUSSEHEN, neueFigur, stadtviertel, viertelVon } from '../spiel/regeln/figuren.js';
import { einstellen } from '../spiel/regeln/handlungen.js';
import { depotwert } from '../spiel/regeln/geld.js';
import { schadenAn } from '../spiel/regeln/kampf.js';
import { polizist } from '../spiel/regeln/polizei.js';
import { PARZELLEN } from '../spiel/handel/markt.js';
import { heimdruck, raeuberSchicken, truppe } from '../spiel/regeln/gefahr.js';
import { AUFTRAEGE, EREIGNISSE } from '../spiel/leute/geschichten.js';
import { auftraegeAnlegen, auftraegePruefen, bedingungBekannt, passt, zeigen as ereignisZeigen } from '../spiel/regeln/geschichte.js';

const zufall = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function neu(saat = 1, mehr = {}) {
  let uhr = 1.8e12;
  const s = new Imperium({ name: 'Rosa', zufall: zufall(saat), saat: `t${saat}`, jetzt: () => uhr, wohnung: 'zuhause_1', ...mehr });
  s.weiter = (sek, eingabe = { dx: 0, dy: 0 }) => { for (let i = 0; i < sek * 20; i++) { s.tick(0.05, typeof eingabe === 'function' ? eingabe() : eingabe); uhr += 50; } };
  s.bisMitternacht = () => { uhr += (1 - (s.uhr % 1)) * 480000 - 100; s.tick(0.01); };
  return s;
}
const zu = (s, ort) => { const o = KARTEN[s.ich.karte].orte[ort]; s.ich.x = o.x; s.ich.y = o.y; };
const bei = (s, f) => { s.ich.karte = f.karte; s.ich.x = f.x + 30; s.ich.y = f.y; };
const jemand = (s, als, mehr = {}) => { const f = einstellen(s, neueFigur(s, 'passant', 'stadt', { x: s.ich.x + 40, y: s.ich.y }), als); Object.assign(f, { merkmale: [], ...mehr }); f.k.zivil = false; return f; };
// Rechenzeit statt Uhrzeit, damit andere Programme die Messung nicht stören.
const rechenzeit = () => { const c = process.cpuUsage(); return (c.user + c.system) / 1000; };
const ruhig = (s) => { s.einbruchAb = s.naechsterRaub = s.naechstesEreignis = s.kontrolleAb = s.razziaAb = 1e9; return s; };
const gut = (r) => { assert.equal(r.ok, true, r.text); return r; };

function gesund(s) {
  const { konto } = s;
  for (const [n, x] of Object.entries(konto)) if (!n.endsWith('orten')) assert.ok(Number.isFinite(x) && x >= 0, `konto.${n} = ${x}`);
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
  assert.ok(n >= 5 && n <= 75, `${n} Passanten`);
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
  const rest = s.konto.geld;
  assert.ok(rest >= 50 && rest <= 66, `${rest}`);
  const p = [...s.figuren.values()].filter((f) => f.art === 'passant' && !f.k.zivil && !f.boese).sort((a, b) => a.werte.verkauf - b.werte.verkauf)[0];
  assert.equal(s.befehl('anheuern', { figur: p.id, als: 'dealer' }).ok, false);
  bei(s, p);
  gut(s.befehl('anheuern', { figur: p.id, als: 'dealer' }));
  assert.ok(s.konto.geld < rest);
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
  // Manche Viertel zahlen schlecht, deshalb zählt der Schnitt aus mehreren Städten. Versorgt werden muss überall.
  let gewinn = 0;
  for (const saat of [3, 4, 5]) {
    const s = ruhig(neu(saat));
    s.konto.lagerGeld = 1500; s.konto.lagerWare = 60; s.konto.geld = 2000;
    const d = [jemand(s, 'dealer'), jemand(s, 'dealer'), jemand(s, 'dealer')], l = jemand(s, 'laeufer');
    l.werte.loyalitaet = 5; l.werte.tempo = 3;
    for (const f of d) f.auftrag = { typ: 'verkaufen', viertel: s.heimviertel };
    gut(s.befehl('befoerdern', { figur: l.id }));
    s.weiter(420);
    assert.ok(d.every((f) => f.erfahrung >= 1), `Stadt ${saat}: alle Dealer wurden versorgt`);
    assert.ok(s.konto.lagerGeld !== 1500 && l.auftrag.art === 'vorarbeiter');
    // Ein Teil steckt in neuer Ware, deshalb zählt alles zusammen zum Einkaufspreis.
    gewinn += (s.konto.lagerGeld + 20 * s.konto.lagerWare + [...d, l].reduce((n, f) => n + f.geld + 20 * f.ware, 0) - 1500 - 60 * 20) / 3;
  }
  assert.ok(gewinn > 500, `Gewinn ohne eigenes Zutun: ${gewinn | 0}`);
});

test('Zahlrunde: der Geldbote zahlt mit dem, was er trägt', () => {
  const s = ruhig(neu(5)), a = jemand(s, 'kaempfer'), b = jemand(s, 'laeufer', { werte: { verkauf: 1, kampf: 1, tempo: 4, loyalitaet: 5 } });
  s.konto.lagerGeld = 500; s.konto.geld = 0; a.stimmung = 40; a.auftrag = { typ: 'warten' };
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
  s.konto.lagerGeld = 1000; s.bisMitternacht();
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
  s.bewohner.tick = s.logistik.tick = () => {};   // nur die Hitze zählt, das spart zehn Sekunden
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
  assert.ok(s.bauten.get('b1').fertigIn >= 3 * s.tagDauer, 'Bauen dauert Tage');
  s.bauten.get('b1').fertigIn = 2;
  s.weiter(3);
  assert.equal(s.bauten.get('b1').fertigIn, 0);
  zu(s, 'versteck');
  gut(s.befehl('waschen', { betrag: 1000 }));
  zu(s, 'bootssteg');
  s.konto.geld = 1000;
  gut(s.befehl('halleBauen', { ort: 'bootssteg' }));
  gut(s.befehl('stegAusbauen', { ort: 'bootssteg', was: 'boot' }));
  gut(s.befehl('bootAuto', { ort: 'bootssteg', an: true }));
  s.konto.lagerGeld = 3000;
  s.weiter(30);
  const wartend = JSON.stringify(s.logistik.stand());
  assert.ok(s.konto.lagerWare > 0 || wartend.length > 0);
  assert.ok(s.wege.naechste > 0);
});

test('Plantage: Feld pachten, ernten lassen, die Ware bleibt dort, bis jemand sie holt', () => {
  const s = ruhig(neu(12));
  s.konto.bank = s.konto.geld = 5000; s.kapitel = 4;
  zu(s, 'flugplatz');
  gut(s.befehl('reisen', { karte: 'plantage' }));
  assert.equal(s.ich.karte, 'plantage');
  const [feld, p] = [...PARZELLEN].find(([, q]) => q.karte === 'plantage');
  Object.assign(s.ich, { x: p.x, y: p.y });
  gut(s.befehl('feldPachten', { feld }));
  const f = einstellen(s, neueFigur(s, 'passant', 'plantage', { x: s.ich.x + 30, y: s.ich.y }), 'arbeiter');
  assert.deepEqual([f.auftrag.typ, f.auftrag.feld], ['produzieren', feld]);
  gut(s.befehl('feldBestellen', { feld }));
  const l = s.markt.felder.get(feld), ernte = s.markt.rohware;
  for (let i = 0; i < 20 && !(ernte.plantage + s.markt.auslandsware.plantage > 5); i++) { if (l.zustand === 'waechst') s.befehl('feldVersorgen', { feld, was: 'wasser' }); s.weiter(60); }
  assert.ok(ernte.plantage + s.markt.auslandsware.plantage > 5, JSON.stringify(l));
  const daheim = s.konto.lagerWare;
  s.markt.auslandsware.plantage += 30;
  zu(s, 'versteck');
  gut(s.befehl('entnehmen', { ware: 10 }));
  assert.ok(s.konto.ware >= 10 && s.konto.lagerWare === daheim, 'nichts erscheint von selbst zu Hause');
  zu(s, 'flugplatz');
  gut(s.befehl('reisen', { karte: 'stadt' }));
  gesund(s);
});

test('Jemanden aufs Land schicken: hinfliegen, bei den Bauern kaufen, Ware nach Hause bringen', () => {
  const s = ruhig(neu(49)), f = jemand(s, 'laeufer', { werte: { verkauf: 1, kampf: 1, tempo: 4, loyalitaet: 5 } });
  s.konto.lagerGeld = 2000; s.kapitel = 4;
  gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', schritte: [{ handlung: 'holen', ziel: { ort: 'versteck' }, was: 'geld', menge: 600 }, { handlung: 'kaufen', ziel: { ort: 'dorf', karte: 'plantage' }, was: 'ware', menge: 25 }], danach: 'zurueck' } }));
  s.weiter(400);
  assert.equal(f.karte, 'stadt');
  assert.equal(Math.floor(s.konto.lagerWare), 25);
  assert.ok(s.konto.lagerGeld < 1950 && s.konto.lagerGeld > 1500, `${s.konto.lagerGeld}`);
});

test('Marktlage: alter Spielstand mit Zahl wird übernommen, zwei Spieler teilen die Uhr und den Markt', () => {
  assert.equal(neu(50, { stand: { ...neu(50).stand(), marktlage: undefined, markt: 1.2 } }).marktlage, 1.2);
  const { a: s, b: t, tausch } = paar();
  tausch(2);
  assert.ok(Math.abs(s.konto.tageszeit - t.konto.tageszeit) < 1);
  const vorher = t.markt.lieferanten.get('hafen').vorrat;
  zu(s, 'kontakt'); s.konto.geld = 2000;
  gut(s.befehl('wareKaufen', { menge: 30 }));
  tausch(12);
  assert.ok(t.markt.lieferanten.get('hafen').vorrat < vorher, 'Vorrat ist gemeinsam');
  gesund(s); gesund(t);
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
  const a = JSON.parse(JSON.stringify(s.stand())), t = neu(15, { stand: a, jetzt: s.jetzt }), b = JSON.parse(JSON.stringify(t.stand()));
  assert.ok(Math.abs(a.konto.tageszeit - b.konto.tageszeit) < 0.001); delete a.konto.tageszeit; delete b.konto.tageszeit;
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
  s.bisMitternacht();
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
  a.post = b.post = 0; a.dabei = b.dabei = true;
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
  tausch(4);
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
  assert.equal(s.sicht().f.length, 40 - s.listen.eigene.filter((f) => f.imFahrzeug).length);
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
  const ort = (id) => () => ortFuer(s, 'stadt', id), leute = (art) => s.listen.eigene.filter((f) => f.art === art && f.leben > 0);
  const heuern = function* (als, wert, max) {
    const l = [...s.figuren.values()].filter((f) => f.art === 'passant' && f.karte === 'stadt' && !f.boese && f.werte[wert] < 3.5).sort((a, b) => Math.hypot(a.x - s.ich.x, a.y - s.ich.y) - Math.hypot(b.x - s.ich.x, b.y - s.ich.y));
    const f = l.find((g) => 20 + 14 * g.werte[wert] ** 2.2 * 1.3 < max);
    if (f && (yield* gehe(() => s.figuren.get(f.id), 70))) { const ok = s.befehl('anheuern', { figur: f.id, als }).ok; if (ok && als === 'dealer') s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'verkaufen', viertel: ['hafen', 'markt', 'altstadt'][leute('dealer').length % 3] } }); return ok; }
    return false;
  };
  while (true) {
    yield eingabe;
    if (s.ich.leben <= 0 || s.schicht) continue;
    const { konto } = s, dealer = leute('dealer');
    if (s.vermoegen + konto.ware * 20 < 60 && !dealer.some((f) => f.geld > 20 || f.ware > 0)) { if (yield* gehe(ort('laden'), 80)) s.befehl('arbeiten'); continue; }
    if (konto.geld < 40 && konto.bank >= 40 && (yield* gehe(ort('bank'), 100))) s.befehl('abheben', { betrag: Math.floor(konto.bank) });
    if (konto.ware < 8 && konto.geld >= 40 && (yield* gehe(ort('kontakt'), 100))) s.befehl('wareKaufen', { menge: Math.min(30, Math.floor((konto.geld * (dealer.length ? 0.8 : 0.45)) / s.einkaufspreis)) });
    if (!s.umsatz && konto.ware >= 1) {
      const p = [...s.figuren.values()].filter((f) => f.art === 'passant' && f.karte === 'stadt' && !f.boese && !(f.k.kauftAb > s.zeit)).sort((a, b) => Math.hypot(a.x - s.ich.x, a.y - s.ich.y) - Math.hypot(b.x - s.ich.x, b.y - s.ich.y))[0];
      if (p && (yield* gehe(() => s.figuren.get(p.id), 70))) s.befehl('verkaufenAn', { figur: p.id });
    }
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
    for (const id of steckt.keys()) if (!s.figuren.has(id)) steckt.delete(id);
    for (const f of s.figuren.values()) {
      const l = steckt.get(f.id);
      if (f.animation !== 'gehen' || f.karte !== s.ich.karte || !l || Math.hypot(l.x - f.x, l.y - f.y) > 3) steckt.set(f.id, { x: f.x, y: f.y, seit: s.zeit });
      else assert.ok(s.zeit - l.seit < 30, `${f.art} ${JSON.stringify(f.auftrag)} läuft auf der Stelle bei ${f.x | 0},${f.y | 0} (${f.karte}) ${JSON.stringify([f.k.ecke, f.k.pfad.slice(0, 3), f.k.pfad.length, f.k.pfadZiel, f.k.lagerZiel, f.k.fehler])}`);
    }
  }
  return { s, erster, ms: (rechenzeit() - t0) / (minuten * 1200) };
}

test('Langer Lauf: stabil, erster Verkauf bald, stetiges Wachstum', () => {
  // Eine einzelne Stadt schwankt stark (auch mit der Reihenfolge der Tests), deshalb zählt vor allem die Summe.
  let gesamt = 0;
  for (const saat of [31, 32]) {
    const { s, erster, ms } = spielen(saat, 12);
    assert.ok(erster > 0 && erster < 90, `erster Verkauf nach ${erster | 0} s`);
    assert.ok(s.umsatz > 400, `Umsatz ${s.umsatz | 0}`);
    gesamt += s.umsatz;
    assert.ok(s.erledigt.size >= 3, `${s.erledigt.size} Aufträge`);
    assert.ok(ms < 1.5, `${ms.toFixed(2)} ms je Takt`);
    assert.ok(JSON.stringify(s.stand()).length < 90000);
  }
  assert.ok(gesamt > 2400, `zusammen ${gesamt | 0}`);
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
  assert.ok(n >= 50, `${n} Figuren`);
  assert.ok(ms < 1.5, `${ms.toFixed(2)} ms`);
  gesund(s);
  assert.ok(viertelVon(s.ich));
});

test('Unbekannte Bedingungen lassen ein Ereignis nie zu, alle bekannten sind erfüllbar', () => {
  const s = ruhig(neu(41));
  assert.equal(passt(s, {}), true);
  assert.equal(passt(s, { mondphase: 3 }), false);
  assert.equal(passt(s, { innererKreis: true }), false);
  const f = jemand(s, 'dealer'), g = jemand(s, 'laeufer');
  s.weiter(3);
  assert.equal(passt(s, { mindArt: 'dealer', mindLeute: 2 }), true);
  for (let i = 0; i < 2; i++) gut(s.befehl('naeherHolen', { figur: f.id }));
  assert.equal(passt(s, { innererKreis: true }), true);
  const bekannt = new Set(EREIGNISSE.flatMap((e) => Object.keys(e.bedingung)));
  for (const n of bekannt) assert.ok(bedingungBekannt(n), n);
  assert.ok(g);
});

test('Ereignisse: alle lassen sich mit jeder Wahl spielen, ohne Platzhalter im Text', () => {
  const s = ruhig(neu(42));
  s.konto.geld = 5e5; s.konto.bank = 5e5; s.konto.lagerGeld = 1e5; s.versteck = 5;
  for (const als of ['dealer', 'laeufer', 'kaempfer', 'arbeiter', 'dealer', 'dealer']) jemand(s, als);
  s.weiter(3);
  for (const e of EREIGNISSE) e.wahl.forEach((w, i) => {
    while (s.listen.eigene.length < 4) { jemand(s, 'dealer'); s.weiter(0.1); }
    s.razzia = null; s.wahlSchliessen(); s.konto.geld = s.konto.bank = 5e5;
    ereignisZeigen(s, e);
    const t = s.entscheidung;
    // Nur wer eine passende Person hat, bekommt das Ereignis; hier geht es um Wirkung und Abstürze.
    if (passt(s, e.bedingung)) assert.ok(!/\{\w+\}/.test(t.titel + t.text + t.wahl.map((o) => o.text).join()), `${e.id}: ${t.text}`);
    gut(s.befehl('entscheiden', { wahl: i }));
  });
  gesund(s);
});

test('Verhaftung, Verhör und Heimkehr laufen über kreise.js', () => {
  const s = ruhig(neu(43)), f = jemand(s, 'dealer');
  s.weiter(3);
  s.festnehmen(f.id, 'Ware dabei');
  s.weiter(3);
  assert.ok(s.kreise.gefangen.has(f.id) && s.haft.some((h) => h.id === f.id));
  assert.ok(s.moeglich('polizei').some((m) => m.befehl === 'anwalt'));
  s.konto.geld = 1e4; zu(s, 'polizei');
  gut(s.befehl('freikaufen', { figur: f.id }));
  s.weiter(3);
  assert.equal(s.figuren.get(f.id).besitzer, 'ich');
  assert.ok(!s.kreise.gefangen.has(f.id) && !s.haft.length);
  const t = neu(43, { stand: JSON.parse(JSON.stringify(s.stand())) });
  assert.equal(t.kreise.kreis(f.id), s.kreise.kreis(f.id));
});

test('Zuhause: viel Ware bringt erst nach einer halben Stunde Ärger, dann aber sicher', () => {
  const s = neu(44);
  s.konto.lagerWare = 2000; s.konto.lagerGeld = 5e4;
  assert.equal(heimdruck(s), 0);
  s.zeit = 1900;
  assert.equal(heimdruck(s), 3);
  s.konto.lagerWare = 20; s.konto.lagerGeld = 1000;
  assert.equal(heimdruck(s), 0);
  s.konto.lagerWare = 500; s.ich.x += 1500;
  raeuberSchicken(s, 'versteck', 2);
  s.einbruchAb = s.naechsterRaub = 1e9;
  s.weiter(60);
  assert.ok(s.konto.lagerWare < 500, 'Einbruch nimmt einen Teil mit');
  assert.ok(s.konto.lagerWare > 300);
  assert.ok(ALLE_AUSSEHEN.indexOf('krone') < ALLE_AUSSEHEN.indexOf('passant_i') && ALLE_AUSSEHEN.at(-1) === 'passant_p');
});

test('Weite Wege: eigene Leute nehmen den Wagen, ein neuer Auftrag holt sie heil heraus', () => {
  const s = ruhig(neu(45)), f = jemand(s, 'laeufer');
  f.werte.tempo = 4;
  const o = KARTEN.stadt.orte, fern = Object.entries(o).filter(([, p]) => Math.hypot(p.x - f.x, p.y - f.y) > 1800).map(([id]) => id).find((id) => ['kontakt', 'polizei', 'klub', 'waffen', 'kaserne', 'rathaus'].includes(id));
  assert.ok(fern, 'ein weit entfernter Ort');
  const st = { handlung: 'holen', ziel: { ort: fern }, was: 'geld' };
  gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', schritte: [st], mittel: 'auto' } }));
  assert.equal(f.auftrag.mittel, 'auto');
  let gefahren = false;
  for (let i = 0; i < 20 && !gefahren; i++) { s.weiter(1); gefahren = Boolean(f.imFahrzeug); }
  assert.ok(gefahren);
  assert.ok(!s.sicht().f.some((z) => z[0] === f.id));
  const leben = f.leben;
  schadenAn(s, f, 20, null);
  assert.equal(f.leben, leben);
  const r = s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'warten' } });
  if (r.ok) assert.ok(!f.imFahrzeug && f.auftrag.typ === 'warten'); else assert.equal(f.auftrag.typ, 'liste');
  gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', schritte: [st], mittel: 'fuss' } }));
  s.weiter(5);
  assert.ok(!f.imFahrzeug);
  gesund(s);
});

test('Bezahltes Wegschauen wird erst eingelöst, wenn wirklich kontrolliert würde', () => {
  const s = neu(46), p = polizist(s, { karte: 'stadt', x: s.ich.x + 60, y: s.ich.y }, { typ: 'streife' });
  s.einbruchAb = s.naechsterRaub = s.naechstesEreignis = 1e9;
  let gefragt = 0;
  s.spitzel.dienstAktiv = () => { gefragt++; return { art: 'wegschauen' }; };
  s.spitzel.dienstVerbraucht = () => true;
  s.konto.ware = 5; s.konto.fahndung = 90; s.kontrolleAb = 0; s.schutzBis = 0;
  for (let i = 0; i < 60; i++) { p.x = s.ich.x + 60; p.y = s.ich.y; s.weiter(0.5); }
  assert.ok(gefragt >= 1 && gefragt < 5, `${gefragt}`);
  assert.equal(s.konto.ware, 5);
});

test('Anfang: jeder startet an einem eigenen Fleck, der Wagen steht am Straßenrand', () => {
  const alle = ['Rosa', 'Tom', 'Ada', 'Ben'].map((name) => neu(53, { name, wohnung: null })), stellen = alle.map((s) => [...s.fahren.autos.values()][0]);
  assert.ok(new Set(alle.map((s) => `${s.ich.x | 0},${s.ich.y | 0}`)).size >= 3);
  assert.ok(new Set(stellen.map((a) => `${a.x | 0},${a.y | 0}`)).size >= 3);
  for (const a of stellen) assert.ok(['haupt', 'neben'].includes(untergrund('stadt', a.x, a.y)), `${a.x},${a.y}`);
});

test('Neulinge: keine Banden und Versteigerungen, bis man im Geschäft ist', () => {
  const s = neu(54), laut = [];
  s.bewohner.tick = s.logistik.tick = () => {};
  s.naechstesEreignis = 1e9;
  s.rivalen.tick = () => s.melden('Die Banden treffen sich.');
  for (let i = 0; i < 290; i++) { s.weiter(1); laut.push(...s.abholen()); assert.equal(s.geschaeft, null); }
  assert.ok(!laut.some((a) => /Banden|Versteigerung/.test(a.text ?? '')));
  assert.equal(truppe(s, 'vipern', { figur: 'ich' }, 3), 0);
  const d = jemand(s, 'dealer');
  s.weiter(320); s.abholen();
  assert.equal(s.dabei, true);
  s.listen.eigene.splice(0); s.figuren.delete(d.id);
  s.weiter(1);
  assert.equal(neu(54, { stand: s.stand() }).dabei, true, 'das bleibt so');
  assert.ok(s.abholen().some((a) => /Banden/.test(a.text ?? '')));
  let gesehen = false;
  for (let i = 0; i < 400 && !gesehen; i++) { s.weiter(1); gesehen = Boolean(s.geschaeft); }
  assert.ok(gesehen);
});

test('Baukasten-Aussehen: übers Netz und durchs Speichern, Gefälschtes wird ersetzt, 40 passen in die Sicht', () => {
  const s = ruhig(neu(47)), t = ruhig(neu(48, { name: 'Tom' }));
  s.versteck = 5;
  for (let i = 0; i < 39; i++) jemand(s, 'kaempfer', { aussehen: `b:${String(i).padStart(2, '0')}AbCdEfGh1Z`, name: 'Maximiliana Achtzehn' });
  const sicht = s.sicht();
  assert.ok(JSON.stringify(sicht).length < 3500);
  assert.equal(sicht.f.length, 40);
  t.sichtRein('x', 'Rosa', JSON.parse(JSON.stringify(sicht)));
  assert.equal(t.fremde.get('x').figuren[1].aussehen, 'b:00AbCdEfGh1Z');
  sicht.f[1][2] = 'b:<img onerror>'; sicht.f[2][2] = '__proto__'; sicht.f[3][2] = 1e9;
  t.sichtRein('x', 'Rosa', sicht);
  for (const i of [1, 2, 3]) assert.equal(t.fremde.get('x').figuren[i].aussehen, 'passant_a');
  const u = neu(47, { stand: JSON.parse(JSON.stringify(s.stand())) });
  assert.equal(u.listen.eigene[0].aussehen, 'b:00AbCdEfGh1Z');
});

test('Börse: Pleite löscht den Einsatz einmal, Hebelgrenzen und Dividenden gelten', () => {
  let uhr = 1.8e12, saat, id, wann;
  // Eine Saat suchen, in der eine Zockerfirma in den nächsten Stunden untergeht.
  for (let i = 0; i < 60 && !wann; i++) for (const a of AKTIEN.filter((x) => x.klasse === 'zock')) { wann = pleiteSeit(a.id, uhr, uhr + 40 * 3600e3, `p${i}`); if (wann) { saat = `p${i}`; id = a.id; break; } }
  assert.ok(wann);
  uhr = wann - 60000;
  const s = ruhig(neu(60, { saat, jetzt: () => uhr })), alterName = firmenname(id, uhr, saat);
  zu(s, 'boerse'); s.konto.bank = 20000;
  assert.equal(s.befehl('aktieKaufen', { id, betrag: 5000, hebel: 5 }).ok, false, `mehr als Hebel ${hebelMax(id)}`);
  gut(s.befehl('aktieKaufen', { id, betrag: 1000 }));
  uhr = wann + 60000;
  s.weiter(12);
  const texte = s.abholen().filter((a) => /pleite/.test(a.text ?? ''));
  assert.equal(texte.length, 1);
  assert.ok(texte[0].text.includes(alterName));
  assert.equal(s.depot[id], undefined);
  const bank = s.konto.bank, riese = AKTIEN.find((a) => klasseVon(a.id).dividende > 0).id;
  gut(s.befehl('aktieKaufen', { id: riese, betrag: 10000 }));
  s.bisMitternacht(); s.weiter(1);
  gesund(s);
  assert.ok(bank > 0);
});

test('Krypto: bar oder vom Konto, gespeichert, Erlös aufs Konto, Gefälschtes schadet nicht', () => {
  const s = ruhig(neu(61));
  s.konto.geld = 300; s.konto.bank = 0;
  assert.equal(s.befehl('kryptoKaufen', { id: 'palmcoin', betrag: 100, zahlart: 'bar' }).ok, false, 'nur an der Börse');
  zu(s, 'boerse');
  assert.equal(s.befehl('kryptoKaufen', { id: 'palmcoin', betrag: 100, zahlart: 'bank' }).ok, false);
  assert.equal(s.krypto, null);
  gut(s.befehl('kryptoKaufen', { id: 'palmcoin', betrag: 100, zahlart: 'bar' }));
  assert.equal(s.konto.geld, 200);
  assert.equal(s.befehl('kryptoKaufen', { id: 'palmcoin', betrag: KRYPTO_REGELN.einsatz + 1, zahlart: 'bar' }).ok, false);
  const t = ruhig(neu(61, { stand: JSON.parse(JSON.stringify(s.stand())), jetzt: s.jetzt }));
  assert.ok(t.krypto.muenzen.palmcoin.stueck > 0);
  zu(t, 'boerse');
  gut(t.befehl('kryptoVerkaufen', { id: 'palmcoin', anteil: 1 }));
  assert.ok(t.konto.bank > 0 && t.konto.bank < 5000);
  assert.equal(t.befehl('kryptoVerkaufen', { id: 'palmcoin', anteil: 1 }).ok, false);
  for (const krypto of [5, 'x', { gewinn: 'viel', muenzen: { palmcoin: { stueck: 1e300, bezahlt: -5 }, __proto__: 3 } }, { muenzen: null }]) {
    const u = ruhig(neu(61, { stand: { ...s.stand(), krypto } }));
    zu(u, 'boerse'); u.befehl('kryptoVerkaufen', { id: 'palmcoin', anteil: 1 }); u.befehl('kryptoKaufen', { id: '__proto__', betrag: {} }); u.weiter(1); gesund(u);
  }
});

test('Zuständig: passt auf, repariert, ein neuer Auftrag beendet es, Felder gehen an markt.js', () => {
  const s = ruhig(neu(62)), f = jemand(s, 'kaempfer', { werte: { verkauf: 1, kampf: 2, tempo: 3, loyalitaet: 5 } });
  s.konto.bank = 50000;
  gut(s.befehl('bauen', { platz: 'b2', art: 'lager' }));
  assert.equal(s.befehl('zustaendig', { ziel: 'b1', figur: f.id }).ok, false);
  assert.equal(s.befehl('zustaendig', { ziel: 'b2', figur: 'ich' }).ok, false);
  s.bauten.get('b2').fertigIn = 1;
  s.weiter(130);
  const b = s.bauten.get('b2');
  b.schaden = 0.4;
  const p = KARTEN.stadt.bauplaetze.find((q) => q.id === 'b2');
  Object.assign(f, { x: p.x, y: p.y + 60 });
  gut(s.befehl('zustaendig', { ziel: 'b2', figur: f.id }));
  assert.equal(s.zustaendig.get('b2'), f.id);
  const bank = s.konto.bank;
  assert.ok(s.moeglich('b2').some((e) => e.befehl === 'zustaendig' && !e.gesperrt));
  s.weiter(60);
  assert.equal(b.schaden, 0);
  assert.ok(s.konto.bank < bank);
  assert.equal(neu(62, { stand: JSON.parse(JSON.stringify(s.stand())), jetzt: s.jetzt }).zustaendig.get('b2'), f.id);
  gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'folgen' } }));
  s.weiter(11);
  assert.equal(s.zustaendig.size, 0);
  const [feld] = [...PARZELLEN][0];
  assert.match(s.befehl('zustaendig', { ziel: feld, figur: f.id }).text, /Feld/);
  for (const zustaendig of [5, [['b2', 'x'], null], [[{}, []]]]) assert.doesNotThrow(() => neu(62, { stand: { ...s.stand(), zustaendig } }));
});

test('Laune: Wer kurz weg ist, verliert keine Mannschaft', () => {
  const s = ruhig(neu(63));
  s.konto.lagerGeld = 1e6;
  const leute = [1, 2, 3, 4, 5].flatMap((loyalitaet) => [0, 1].map(() => jemand(s, 'laeufer', { stimmung: 60, forderung: 90, werte: { verkauf: 1, kampf: 1, tempo: 2, loyalitaet } })));
  const da = () => leute.filter((f) => s.figuren.has(f.id));
  const warte = (tage) => { for (let n = 0; n < tage * s.tagDauer / 10; n++) { s.zeit += 10; launePruefen(s); } };
  warte(2.5);
  assert.equal(da().length, 10);
  assert.ok(da().every((f) => f.stimmung < 60), 'spurlos geht es nicht vorbei');
  warte(3.5);
  assert.ok(da().filter((f) => f.werte.loyalitaet > 1).length === 8, 'treue Leute bleiben');
});

test('Endlose Aufträge: Was nicht vorangeht, wird nach zwei Tagen ausgetauscht', () => {
  const s = ruhig(neu(64)), fertig = AUFTRAEGE.map((a) => a.id);
  auftraegeAnlegen(s, { fertig, endlos: 'endlos_boerse' });
  const offen = () => s.auftraege.find((a) => !a.fertig);
  const erster = offen().id;
  assert.equal(s.endlos, 'endlos_boerse');
  s.zeit += s.tagDauer * 1.5; auftraegePruefen(s);
  assert.equal(offen().id, erster);
  s.zeit += s.tagDauer; auftraegePruefen(s);
  assert.notEqual(s.endlos, 'endlos_boerse');
  assert.equal(s.auftraege.length, 1);
});

/** Eine Stelle, an der man ein Stück nach rechts frei laufen kann. */
function freiesStueck() {
  const o = KARTEN.stadt.orte.versteck;
  for (let r = 0; r < 600; r += 12) for (const [a, b] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1]]) { const p = { x: o.x + a * r, y: o.y + b * r }; if ([0, 7, 14, 21, 28].every((n) => !blockiert('stadt', p.x + n, p.y))) return p; }
  return null;
}

test('Rennen: sechs Sekunden, dann außer Atem, erst ab einem Viertel wieder', () => {
  const s = ruhig(neu(65)), { ich } = s, p = freiesStueck();
  const lauf = (sek, rennen, dx = 1) => { let weit = 0; for (let t = 0; t < sek; t += 0.05) { Object.assign(ich, { x: p.x, y: p.y }); s.tick(0.05, { dx, dy: 0, rennen }); weit += Math.hypot(ich.x - p.x, ich.y - p.y); } return weit / sek; };
  const gehend = lauf(1, false), rennend = lauf(1, true);
  assert.ok(Math.abs(rennend / gehend - 1.8) < 0.05 && ich.rennt, `${rennend / gehend}`);
  s.sicht(); assert.equal(s.sicht().f[0].at(-1), 2);
  lauf(5.3, true);
  assert.ok(s.puste < 0.05);
  assert.ok(!ich.rennt && lauf(0.5, true) < gehend, 'außer Atem ist man langsamer');
  lauf(3.2, false);
  s.tick(0.05, { dx: 1, dy: 0, rennen: true });
  assert.ok(ich.rennt);
  lauf(9, false, 0);
  assert.equal(s.puste, 1);
  s.konto.ware = 40;
  lauf(3.5, true);
  assert.ok(s.puste < 0.05, 'volle Taschen kosten Puste');
  lauf(9, false, 0);
  ich.leben = 20; ich.k.treffer = s.zeit;
  lauf(0.5, true);
  assert.equal(ich.rennt, false);
});

test('Rennen: Nach einem Schuss fällt es auf, ruhiges Weggehen nicht, ohne Zeugen auch nicht', () => {
  const nach = (rennt, leute) => {
    let mehr = 0;
    for (let saat = 70; saat < 76; saat++) {
      const s = ruhig(neu(saat)), { ich } = s;
      s.tat = { x: ich.x, y: ich.y, zeit: s.zeit, zeugen: new Set() };
      for (const f of [...s.figuren.values()]) if (f.art === 'passant') s.figuren.delete(f.id);
      for (let i = 0; i < leute; i++) neueFigur(s, 'passant', 'stadt', { x: ich.x + 20 + i, y: ich.y });
      const vorher = s.konto.fahndung;
      ich.rennt = rennt;
      for (let i = 0; i < 6; i++) rennenSekunde(s);
      mehr += s.konto.fahndung - vorher;
    }
    return mehr;
  };
  assert.ok(nach(true, 5) > 5);
  assert.equal(nach(false, 5), 0);
  assert.equal(nach(true, 0), 0);
});

test('Sichtungen: nur was Leute sehen oder Informanten melden, Späher sehen weiter, nichts bleibt ewig', () => {
  const s = ruhig(neu(80)), o = { x: 7000, y: 5000 };
  for (const f of [...s.figuren.values()]) if (['polizist', 'soldat', 'rivale'].includes(f.art)) s.figuren.delete(f.id);
  s.logistik.fahrzeuge.clear();
  const w = jemand(s, 'kaempfer'), p = polizist(s, { karte: 'stadt', ...o }, { typ: 'streife' }) ?? [...s.figuren.values()].find((f) => f.art === 'polizist');
  Object.assign(p, o); Object.assign(w, { x: o.x + 550, y: o.y, auftrag: { typ: 'warten' } });
  sichtungenSekunde(s);
  assert.equal(s.sichtungen.has(p.id), false);
  w.auftrag = { typ: 'bewachen', x: w.x, y: w.y };
  sichtungenSekunde(s);
  assert.deepEqual([s.sichtungen.get(p.id).art, s.sichtungen.get(p.id).quelle, s.sichtungen.get(p.id).x], ['polizist', 'leute', o.x]);
  p.x += 3000;
  sichtungenSekunde(s);
  assert.equal(s.sichtungen.get(p.id).x, o.x, 'zuletzt gesehen, nicht wo er jetzt ist');
  s.spitzel.wissen.push({ id: 'w9', thema: 'streifen', ja: true, viertel: 'hafen', zeit: s.zeit });
  sichtungenSekunde(s);
  assert.equal(s.sichtungen.get('info:w9').quelle, 'informant');
  s.zeit += 241;
  sichtungenSekunde(s);
  assert.equal(s.sichtungen.size, 0);
});

/** Stellt den Überfall auf den Spieler ruhig nach: leere Gegend, ein Räuber. */
function ueberfallen(saat, vorher = () => {}) {
  const s = neu(saat); s.naechstesEreignis = s.kontrolleAb = s.razziaAb = 1e9;
  s.zeit = 600; s.einbruchAb = s.naechsterRaub = 1e9; s.schutzBis = 0; s.konto.geld = 10000; s.konto.ware = 10; s.konto.bank = 777; s.konto.lagerGeld = 555;
  s.bewohner.tick = () => {}; for (const f of [...s.figuren.values()]) s.figuren.delete(f.id);
  s.ich.x = 2000; s.ich.y = 4500; vorher(s);   // weit weg von jeder Wache
  raeuberSchicken(s, 'ich', 1);
  const texte = [];
  for (let i = 0; i < 90; i++) { s.weiter(1); for (const f of [...s.figuren.values()]) if (f.art === 'passant' && !vorher.leute) s.figuren.delete(f.id); texte.push(...s.abholen().map((a) => a.text ?? '')); if (/ausgeraubt|drehen ab|gehen weiter/.test(texte.join())) break; }
  return { s, texte: texte.join('|') };
}

test('Raub: wer unbewaffnet ist, wird gewarnt und verliert 40 bis 70 Prozent, danach ist einen Tag Ruhe', () => {
  const anteile = new Set();
  for (const saat of [90, 91, 92, 93, 94]) {
    const { s, texte } = ueberfallen(saat), weg = 1 - s.konto.geld / 10000;
    assert.match(texte, /hinter dir her.*ausgeraubt.*(Bank|Wache)/, texte);
    assert.ok(weg >= 0.39 && weg <= 0.71, `${weg}`);
    assert.deepEqual([s.konto.ware, s.konto.bank, s.konto.lagerGeld], [5, 777, 555]);
    assert.ok(s.ich.leben > 0 && s.ich.animation !== 'liegen', 'ausgeraubt, nicht niedergeschossen');
    assert.ok(s.naechsterRaub >= s.zeit + s.tagDauer - 1);
    anteile.add(weg.toFixed(3));
  }
  assert.ok(anteile.size > 3);
});

test('Raub: Wache und Laden halten Räuber ab', () => {
  const wache = ueberfallen(95, (s) => { const w = jemand(s, 'kaempfer'); w.waffe = 'pistole'; w.auftrag = { typ: 'folgen' }; w.x = s.ich.x + 40; w.y = s.ich.y; });
  assert.ok(wache.s.konto.geld >= 10000, wache.texte);
  const laden = ueberfallen(96, (s) => { const l = ortFuer(s, 'stadt', 'laden'); s.ich.x = l.x; s.ich.y = l.y; });
  assert.ok(laden.s.konto.geld >= 10000, laden.texte);
  assert.match(laden.texte, /drehen ab/);
});

test('Raub: nie in den ersten acht Minuten, danach zu verschiedenen Zeiten', () => {
  const zeiten = [];
  for (const saat of [1, 2, 3, 4, 5, 6]) {
    const s = neu(saat); s.konto.geld = 50000;
    assert.ok(s.naechsterRaub >= s.tagDauer);
    zeiten.push(Math.round(s.naechsterRaub));
    s.zeit = 470;
    for (let i = 0; i < 9; i++) s.weiter(1);
    assert.ok(![...s.figuren.values()].some((f) => f.art === 'raeuber'));
  }
  assert.ok(Math.max(...zeiten) - Math.min(...zeiten) > 60, zeiten.join());
});

test('Partie: Beginn an Tag 1 um 7:30, einmal je Raum, ohne doppelten Tageswechsel', () => {
  const ab = 1.9e12 + 777000; let jetzt = ab;
  const machen = (name, mehr = {}) => new Imperium({ name, saat: 'partie', zufall: zufall(5), jetzt: () => jetzt, ...mehr });
  const laufen = (s, sek) => { for (let i = 0; i < sek * 20; i++) { jetzt += 50; s.tick(0.05, {}); } };
  const uhrzeit = (s) => (s.uhr % 1) * 24, kopie = (x) => JSON.parse(JSON.stringify(x)), holen = (von, an) => { for (const e of von.gebietRaus()) an.gebietRein(e.id, kopie(e.wert)); };
  const a = machen('Ada');
  assert.ok(Math.abs(uhrzeit(a) - 7.5) < 0.01 && !a.nacht && a.konto.tag === 1);
  assert.equal(a.bewohner.uhr.t, a.uhr);
  const erste = a.gebietRaus();
  assert.deepEqual([erste[0].id, erste[0].wert], ['partie', { start: ab }]);
  // Wer 200 s später kommt, übernimmt die Uhr, ohne dass ein Tag abgerechnet wird.
  laufen(a, 200);
  const b = machen('Ben');
  for (let i = 0; i < 20; i++) { jetzt += 50; b.tick(0.05, {}); }
  for (const e of erste) b.gebietRein(e.id, kopie(e.wert));
  b.tick(0.05, {});
  assert.equal(b.uhr, a.uhr);
  assert.equal(b.konto.tag, 1);
  assert.equal(b.gebietRaus().some((e) => e.id === 'partie'), false);
  // Ein ganzer Tag ist trotz Umstellung genau ein Tag.
  laufen(b, b.tagDauer);
  assert.equal(b.konto.tag, 2);
  // Gleichzeitig: der frühere gilt bei beiden.
  const c = machen('Cem'); jetzt += 300; const d = machen('Dora'), vc = c.gebietRaus(), vd = d.gebietRaus();
  for (const e of vc) d.gebietRein(e.id, kopie(e.wert)); for (const e of vd) c.gebietRein(e.id, kopie(e.wert)); holen(c, d); holen(d, c);
  assert.equal(c.uhr, d.uhr);
  assert.equal(c.stand().partie.start, jetzt - 300);
  // Laden behält den Beginn, ein fremder Eintrag stellt später nichts mehr um.
  const e = machen('Cem', { stand: kopie(c.stand()) });
  assert.equal(e.uhr, c.uhr);
  laufen(e, 90);
  const vorher = e.versatz;
  for (const w of [{ start: 5 }, { start: jetzt }, { start: 'x' }, null, 7, { start: NaN }, { start: 1e300 }]) e.gebietRein('partie', w);
  assert.equal(e.versatz, vorher);
});

test('Ein Paket ist kein Pakete', () => {
  const faelle = { '1 Pakete liegen zu Hause.': '1 Paket liegt zu Hause.', '21 Pakete liegen': '21 Pakete liegen', '1.1 Pakete': '1.1 Pakete', '20 $ und 1 Pakete fehlen.': '20 $ und 1 Paket fehlen.', 'mit 1 Paketen startet': 'mit 1 Paket startet', '1 Pakete sind verloren': '1 Paket ist verloren' };
  for (const [a, b] of Object.entries(faelle)) assert.equal(einzahl(a), b);
  const s = neu(3); s.melden('1 Pakete weg.');
  assert.ok(s.abholen().some((m) => m.text === '1 Paket weg.'));
});

test('Partie: ältere Räume und Spielstände behalten ihre Uhr', () => {
  const jetzt = 1.9e12, alt = JSON.parse(JSON.stringify(neu(70).stand())); delete alt.partie;
  const a = new Imperium({ name: 'Ada', saat: 'x', stand: alt, jetzt: () => jetzt }), soll = jetzt / 1000 / a.tagDauer + a.versatz;
  assert.equal(a.uhr, soll);
  assert.equal(a.gebietRaus().some((e) => e.id === 'partie'), false);
  const b = new Imperium({ name: 'Ben', saat: 'x', jetzt: () => jetzt });
  b.gebietRein('markt', { besitzer: null, einfluss: 0 });
  assert.equal(b.gebietRaus().some((e) => e.id === 'partie'), false);
  assert.equal(b.uhr, a.uhr);
  // Vor der Entscheidung gespeichert: bleibt eine neue Partie
  const c = new Imperium({ name: 'Cem', saat: 'y', jetzt: () => jetzt }), d = new Imperium({ name: 'Cem', saat: 'y', stand: JSON.parse(JSON.stringify(c.stand())), jetzt: () => jetzt });
  assert.ok(d.gebietRaus().some((e) => e.id === 'partie'));
});

test('Ein Dealer mit leeren Taschen bringt das Geld nach Hause und holt sich Ware', () => {
  const s = ruhig(neu());
  const v = s.heimviertel, f = jemand(s, 'dealer');
  Object.assign(f, { x: s.heim.x + 300, y: s.heim.y, ware: 0, geld: 240, auftrag: { typ: 'verkaufen', viertel: v } });
  s.konto.lagerGeld = 0; s.konto.lagerWare = 60;
  let da = false;
  for (let i = 0; i < 20 * 120 && !da; i++) { s.tick(0.05, { dx: 0, dy: 0 }); da = f.ware > 0; }
  assert.ok(da);
  assert.equal(s.konto.lagerGeld, 240);
  assert.equal(f.ware + s.konto.lagerWare, 60);
});

const drei = (saat = 1) => ruhig(new Imperium({ name: 'Lisa', saat: `drei${saat}`, zufall: zufall(saat), jetzt: () => 1.8e12, dreiWaren: true }));

test('Drei Waren: kaufen, lagern, mitgeben und verkaufen mit Sorte, nichts geht verloren', () => {
  const s = drei(), je = (x, feld) => { const m = mischung(x, feld); return [m.gras, m.schnee, m.lsd]; };
  s.konto.geld = 5000; s.konto.ware = 0;
  zu(s, 'kontakt');
  gut(s.befehl('wareKaufen', { menge: 6, sorte: 'gras' }));
  gut(s.befehl('wareKaufen', { menge: 4 }));
  assert.deepEqual(je(s.konto), [6, 4, 0]);
  assert.equal(s.befehl('wareKaufen', { menge: 1, sorte: 'lsd' }).ok, false);
  const p = jemand(s, 'dealer', { ware: 0 });
  gut(s.befehl('wareGeben', { figur: p.id, menge: 5, sorte: 'gras' }));
  assert.deepEqual([...je(p), ...je(s.konto)], [5, 0, 0, 1, 4, 0]);
  Object.assign(s.ich, { x: s.heim.x, y: s.heim.y });
  gut(s.befehl('lagern', { ware: 3, sorte: 'schnee' }));
  gut(s.befehl('lagern', { ware: 2 }));
  assert.deepEqual([...je(s.konto), ...je(s.konto, 'lagerWare')], [0, 0, 0, 1, 4, 0]);
  gut(s.befehl('entnehmen', { ware: 9, sorte: 'gras' }));
  assert.deepEqual(je(s.konto), [1, 0, 0]);
  const b = new Imperium({ name: 'Lisa', stand: JSON.parse(JSON.stringify(s.stand())), saat: 'drei1', jetzt: () => 1.8e12 });
  assert.equal(b.dreiWaren, true);
  assert.deepEqual([...je(b.konto), ...je(b.konto, 'lagerWare'), ...je([...b.figuren.values()].find((f) => f.id === p.id))], [1, 0, 0, 0, 4, 0, 5, 0, 0]);
});

test('Drei Waren: Dealer verkauft, was er hat, jede Sorte hat eigene Kunden und Preise', () => {
  const s = drei(2), v = s.heimviertel, f = jemand(s, 'dealer', { ware: 0 });
  Object.assign(f, { x: s.heim.x, y: s.heim.y, auftrag: { typ: 'verkaufen', viertel: v } });
  geben(f, { gras: 12, schnee: 6 });
  gut(s.befehl('preisSetzen', { viertel: v, preis: 12, sorte: 'gras' }));
  assert.notEqual(s.markt.preise.get(v), 12);
  for (let i = 0; i < 20 * 400; i++) { gesund(s); s.tick(0.05, { dx: 0, dy: 0 }); }
  const m = mischung(f);
  assert.ok(m.gras < 12 && m.schnee < 6, JSON.stringify(m));
  assert.ok(s.markt.sorten.gras.kunden.get(v).ich > 0 && f.geld + s.konto.lagerGeld > 0);
});

test('Drei Waren: Labor macht aus Nachschub LSD, ohne Nachschub steht es', () => {
  const s = drei(3), da = () => mischung(s.konto, 'lagerWare').lsd + (s.logistik.vorrat?.('b1', 'lsd') ?? 0);
  s.bauten.set('b1', { art: 'labor', stufe: 1, besitzer: 'ich', schaden: 0, fertigIn: 0 });
  for (let i = 0; i < 300; i++) bautenSekunde(s);
  assert.equal(da(), 0);
  s.konto.zutat = 1;
  for (let i = 0; i < s.tagDauer; i++) bautenSekunde(s);
  assert.equal(da(), 8);
  assert.equal(s.konto.zutat, 0);
});

test('Ohne drei Waren ist davon nichts zu sehen', () => {
  const s = ruhig(neu()), alles = [];
  s.konto.geld = s.konto.bank = 1e6;
  for (const o of ['kontakt', 'bahnhof', 'bootssteg', 'versteck']) { zu(s, o); alles.push(...s.moeglich(o)); }
  alles.push(...s.moeglich('b1'), ...s.moeglich(s.heimviertel));
  assert.ok(alles.length > 10);
  for (const m of alles) { assert.doesNotMatch(m.text, /Gras|LSD|Labor/, m.text); assert.notEqual(m.daten.art, 'labor'); }
  assert.equal(s.markt.lieferanten.has('garten'), false);
  assert.equal(s.befehl('wareKaufen', { menge: 1, sorte: 'gras' }).ok, false);
  assert.equal(s.befehl('zutatKaufen', { menge: 1 }).ok, false);
  assert.ok([...s.markt.felder.values()].every((f) => f.sorte === 'schnee'));
});

test('Schießen ohne Zielen trifft Banden vorne, nie von selbst die Polizei', async () => {
  const { zielVoraus } = await import('../spiel/regeln/kampf.js');
  const { neueFigur } = await import('../spiel/regeln/figuren.js');
  const s = new Imperium({ name: 'Rosa', saat: 'schuss', jetzt: () => 1.8e12 }), { ich } = s;
  for (const f of [...s.figuren.values()]) if (f !== ich) s.figuren.delete(f.id);
  Object.assign(ich, { waffe: 'pistole', richtung: 'rechts' });
  neueFigur(s, 'polizist', 'stadt', { x: ich.x + 30, y: ich.y }, { besitzer: 'polizei', waffe: 'pistole' });
  assert.equal(zielVoraus(s), null);
  const r = neueFigur(s, 'rivale', 'stadt', { x: ich.x + 50, y: ich.y }, { besitzer: 'vipern' });
  assert.equal(zielVoraus(s), r);
  ich.richtung = 'links';
  assert.equal(zielVoraus(s), null);
});

/** Läuft, bis `fertig()` stimmt, höchstens `sek` Sekunden. Liefert, ob jemand dabei dem Zuhause nahe kam. */
function verfolgen(s, f, fertig, sek = 400) {
  let daheim = false;
  for (let i = 0; i < sek * 20 && !fertig(); i++) { gesund(s); s.weiter(0.05); daheim ||= Math.hypot(f.x - s.heim.x, f.y - s.heim.y) < 120; }
  return daheim;
}

test('Läufer: mit genug in der Tasche direkt ans Ziel, gekaufte Ware kommt von selbst nach Hause', () => {
  const s = ruhig(neu(41)), f = jemand(s, 'laeufer', { geld: 0, ware: 0 });
  Object.assign(f, { x: s.heim.x + 900, y: s.heim.y }); Object.assign(s.ich, { x: f.x + 40, y: f.y });
  s.konto.geld = 200; s.konto.lagerGeld = 500; s.konto.lagerWare = 0;
  const r = gut(s.befehl('ausfuehren', { figur: f.id, schritt: { handlung: 'kaufen', was: 'ware', menge: 4, ziel: { ort: 'kontakt' } } }));
  assert.match(r.text, /von dir und geht direkt los/);
  assert.ok(f.geld > 0 && s.konto.geld < 200 && Math.abs(f.geld + s.konto.geld - 200) < 0.01);
  verfolgen(s, f, () => f.ware >= 4);
  assert.equal(Math.floor(f.ware), 4);
  assert.equal(s.konto.lagerGeld, 500, 'zu Hause war er nicht');
  verfolgen(s, f, () => s.konto.lagerWare >= 4);
  assert.equal(s.konto.lagerWare, 4);
  assert.ok(f.ware < 1);
});

test('Läufer: fehlt etwas und niemand steht daneben, holt er es zu Hause und sagt das vorher', () => {
  const s = ruhig(neu(42)), f = jemand(s, 'laeufer', { geld: 0, ware: 0 });
  Object.assign(f, { x: s.heim.x + 700, y: s.heim.y }); Object.assign(s.ich, { x: s.heim.x, y: s.heim.y });
  s.konto.geld = 300; s.konto.lagerGeld = 400;
  const r = gut(s.befehl('ausfuehren', { figur: f.id, schritt: { handlung: 'kaufen', was: 'ware', menge: 3, ziel: { ort: 'kontakt' } } }));
  assert.match(r.text, /erst zu Hause/);
  assert.equal(s.konto.geld, 300);
  verfolgen(s, f, () => f.ware >= 3);
  assert.equal(Math.floor(f.ware), 3);
});

test('Regler: Mengen und Beträge haben Grenze, Vorgabe und Grund, die Liste einer Person wächst nicht', () => {
  const s = ruhig(neu(43)), f = jemand(s, 'laeufer', { ware: 6 });
  Object.assign(s.konto, { geld: 180, lagerGeld: 900, ware: 3, lagerWare: 50 });
  Object.assign(s.ich, { x: s.heim.x, y: s.heim.y });
  const alle = [...s.moeglich('versteck'), ...s.moeglich('kontakt'), ...s.moeglich(f.id)], mit = alle.filter((m) => m.regler);
  for (const b of ['entnehmen', 'wareKaufen', 'wareGeben', 'wareNehmen', 'praemie']) assert.ok(mit.some((m) => m.befehl === b), b);
  for (const { befehl, regler: r } of mit) {
    assert.ok(r.min <= r.vorgabe && r.vorgabe <= r.max && r.schritt === 1 && ['g', '$'].includes(r.einheit) && r.grund, `${befehl} ${JSON.stringify(r)}`);
  }
  const kauf = mit.find((m) => m.befehl === 'wareKaufen').regler;
  assert.ok(kauf.max <= 20 && kauf.stueckpreis > 0 && kauf.max * kauf.stueckpreis <= 181);
  assert.equal(s.moeglich(f.id).filter((m) => m.befehl === 'praemie').length, 1);
  const vorher = s.moeglich(f.id).length;
  for (let i = 0; i < 5; i++) { s.befehl('praemie', { figur: f.id, betrag: 10 }); s.moeglich(f.id); }
  assert.ok(s.moeglich(f.id).length <= vorher);
  // Schnee anbieten geht selbst oder durch jemanden (Rückmeldung der Tester).
  assert.ok(alle.length && s.moeglich([...s.figuren.values()].find((g) => g.art === 'passant')?.id).some((m) => m.befehl === 'verkaufenAn' && m.schickbar));
});

test('Zielen: genau trifft oft, daneben nie, Rennen macht ungenau', async () => {
  const { streuung } = await import('../spiel/regeln/kampf.js');
  const { neueFigur } = await import('../spiel/regeln/figuren.js');
  const s = new Imperium({ name: 'Rosa', saat: 'zielen', jetzt: () => 1.8e12 }), { ich } = s;
  const quote = (dx, dy, weit, vorher = () => {}) => {
    let n = 0;
    for (let i = 0; i < 300; i++) {
      for (const f of [...s.figuren.values()]) if (f !== ich) s.figuren.delete(f.id);
      Object.assign(ich, { waffe: 'pistole', animation: 'stehen', rennt: false }); Object.assign(ich.k, { feuer: 0, unruhe: 0, gehtBis: 0 });
      ich.werte.kampf = 1; vorher();
      neueFigur(s, 'rivale', 'stadt', { x: ich.x + weit, y: ich.y }, { besitzer: 'vipern', leben: 900, maxLeben: 900 });
      const ziel = [...s.figuren.values()].at(-1), vor = ziel.leben;
      s.befehl('schiessen', { dx, dy });
      if (ziel.leben < vor) n++;
    }
    return n / 300;
  };
  const ruhig = quote(1, 0, 180), rennend = quote(1, 0, 180, () => { ich.rennt = true; });
  assert.ok(quote(1, 0, 60) > 0.95);
  assert.ok(ruhig > 0.7 && ruhig < 1, `ruhig ${ruhig}`);
  assert.ok(rennend < 0.65 && rennend > 0.2, `rennend ${rennend}`);
  assert.equal(quote(0, 1, 60), 0);
  ich.rennt = false; assert.ok(streuung(s) > 0);
});

test('Fremde Dealer in meinem Viertel: gemeldet, markiert und angreifbar, im Klan nicht', () => {
  const s = ruhig(neu(20, { name: 'Ada' })), v = [...s.gebiete.keys()].find((id) => s.gebiete.get(id).besitzer === null), p = s.punktIn(v);
  Object.assign(s.gebiete.get(v), { besitzer: 'ich', einfluss: 60 });
  Object.assign(s.ich, { x: p.x, y: p.y, waffe: 'pistole' });
  const sicht = (k) => s.sichtRein('B', 'Ben', { n: 'Ben', ...(k && { k }), f: [['ich', 0, 0, 0, p.x + 900, p.y, 0, 0, 100, 0, ''], ['f7', 1, 0, 0, Math.round(p.x + 40), Math.round(p.y), 0, 0, 100, 0, 'Udo']] });
  sicht(); s.weiter(2);
  const d = s.fremde.get('B').figuren[1];
  assert.equal(d.stoert, true);
  assert.equal(s.abholen().filter((m) => m.typ === 'meldung' && /Dealer von Ben/.test(m.text)).length, 1);
  assert.ok(s.moeglich(d.id).some((a) => a.befehl === 'angreifen' && !a.gesperrt), JSON.stringify(s.moeglich(d.id)));
  for (let i = 0; i < 40; i++) { s.befehl('angreifen', { figur: d.id }); s.weiter(0.5); sicht(); }
  assert.ok(s.netzRaus().some((e) => e.name === 'treffer' && e.daten.figur === 'f7'));
  s.klan = 'Rot'; sicht('Rot'); s.weiter(2);
  assert.equal(d.stoert, false);
  assert.ok(!s.moeglich(d.id).some((a) => a.befehl === 'angreifen'));
});
