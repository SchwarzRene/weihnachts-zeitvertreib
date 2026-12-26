import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { bautenSekunde } from '../spiel/regeln/bauten.js';
import { neueFigur, vorPlatz } from '../spiel/regeln/figuren.js';
import { heimdruck, wachenAn } from '../spiel/regeln/gefahr.js';
import { heimBeute } from '../spiel/regeln/geldlager.js';
import { KARTEN, untergrund } from '../spiel/stadt/welt.js';

const zufall = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function neu(stand, saat = 1) {
  let uhr = 1.8e12;
  const s = new Imperium({ name: 'Rosa', saat: `g${saat}`, zufall: zufall(saat), jetzt: () => uhr, wohnung: 'zuhause_1', ...(stand && { stand }) });
  s.naechsterRaub = s.naechstesEreignis = s.kontrolleAb = s.razziaAb = 1e9;
  s.meldungen = [];
  const melden = s.melden.bind(s);
  s.melden = (t, a) => { s.meldungen.push(t); melden(t, a); };
  s.weiter = (sek) => { for (let i = 0; i < sek * 10; i++) { s.tick(0.1, {}); uhr += 100; } };
  return s;
}
const gut = (r) => { assert.equal(r.ok, true, r.text); return r; };
const lager = (s, id = 'b1') => s.bauten.set(id, { art: 'lager', stufe: 1, besitzer: 'ich', schaden: 0, fertigIn: 0 });
const kopie = (s) => JSON.parse(JSON.stringify(s.stand()));
const person = (s, art = 'dealer') => neueFigur(s, art, 'stadt', { x: s.heim.x + 60, y: s.heim.y + 60 }, { besitzer: 'ich', lohn: 25, stimmung: 80 });

test('Geld verstecken: hingehen, begrenzt, zählt zum Vermögen, bleibt im Spielstand, Verkauf bringt es heim', () => {
  const s = neu(); lager(s); s.einbruchAb = 1e9;
  s.konto.geld = 30000;
  assert.equal(s.befehl('geldLagern', { platz: 'b1', menge: 100 }).ok, false, 'zu weit weg');
  assert.equal(s.befehl('geldLagern', { platz: '__proto__', menge: 100 }).ok, false);
  Object.assign(s.ich, vorPlatz('b1'));
  const vorher = s.buch.summe();
  gut(s.befehl('geldLagern', { platz: 'b1', menge: 30000 }));
  assert.deepEqual([s.konto.geld, s.geldlager.b1], [5000, 25000]);
  assert.equal(s.buch.summe(), vorher);
  assert.equal(neu(kopie(s)).geldlager.b1, 25000);
  gut(s.befehl('geldAbholen', { platz: 'b1', menge: 1000 }));
  assert.deepEqual([s.konto.geld, s.geldlager.b1], [6000, 24000]);
  s.bauten.delete('b1');
  s.weiter(1.5);
  assert.deepEqual([s.geldlager.b1, s.konto.lagerGeld >= 24000], [undefined, true]);
});

test('Mannschaft bringt ihr Geld ins Lager; wer führt, braucht zu Hause kein Bett', () => {
  const s = neu(); lager(s); s.einbruchAb = 1e9;
  s.konto.geld = 5000; s.konto.lagerWare = 400; s.konto.lagerGeld = 1000;
  const f = person(s);
  s.weiter(1);
  assert.equal(s.bewohnt, 1);
  gut(s.befehl('mannschaftGruenden', { figur: f.id, art: 'verkauf', ort: 'hafen' }));
  for (let i = 0; i < 4; i++) gut(s.befehl('mannschaftPlus', { figur: f.id }));
  s.weiter(1);
  assert.equal(s.bewohnt, 0);
  gut(s.befehl('mannschaftQuelle', { figur: f.id, ort: 'versteck' }));
  assert.equal(s.befehl('mannschaftKasse', { figur: f.id, ort: 'b2' }).ok, false);
  gut(s.befehl('mannschaftKasse', { figur: f.id, ort: 'b1' }));
  const zuHause = s.konto.lagerGeld;
  s.umsatz = 20000; s.weiter(200);
  assert.ok(s.geldlager.b1 > 0);
  assert.ok(s.konto.lagerGeld <= zuHause);
  assert.equal([...neu(kopie(s)).bewohner.mannschaften.liste.values()][0].kasse, 'b1');
});

test('Von allein waschen: der eingestellte Betrag bleibt zu Hause, abschalten geht', () => {
  const s = neu();
  s.bauten.set('b1', { art: 'hotel', stufe: 3, besitzer: 'ich', schaden: 0, fertigIn: 0 });
  s.konto.lagerGeld = 9000;
  for (let i = 0; i < 100; i++) bautenSekunde(s);
  assert.equal(s.konto.lagerGeld, 9000, 'ohne Auftrag wäscht niemand');
  gut(s.befehl('kasseEinstellen', { waschen: true, bleibt: 7000 }));
  assert.deepEqual(neu(kopie(s)).kasse, { waschen: true, bleibt: 7000 });
  const alt = kopie(s); alt.kasse = { waschen: true, bleibt: 3000 };
  assert.equal(neu(alt).kasse.waschen, false, 'die alte Vorgabe zählt nicht');
  for (let i = 0; i < 480; i++) bautenSekunde(s);
  assert.equal(Math.round(s.konto.lagerGeld), 7000);
  gut(s.befehl('kasseEinstellen', { waschen: false }));
  s.konto.lagerGeld = 20000; s.gewaschenHeute = 0;
  for (let i = 0; i < 100; i++) bautenSekunde(s);
  assert.equal(s.konto.lagerGeld, 20000);
  assert.deepEqual(neu(kopie(s)).kasse, { waschen: false, bleibt: 7000 });
});

test('Einbruch: ohne Wachen wird mitgenommen, mit Beschützern meistens nicht', () => {
  const lauf = (wachen) => {
    let geklaut = 0, vertrieben = 0;
    for (let saat = 1; saat <= 3; saat++) {
      const s = neu(null, saat);
      s.ich.karte = 'plantage'; s.konto.geld = 2000;
      if (wachen) {
        const f = person(s, 'kaempfer'); s.weiter(0.5);
        gut(s.befehl('mannschaftGruenden', { figur: f.id, art: 'wache', ort: 'hafen' }));
        for (let i = 0; i < 4; i++) gut(s.befehl('mannschaftPlus', { figur: f.id }));
        gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'bewachen', x: s.heim.x, y: s.heim.y } }));
        assert.ok(wachenAn(s, { ...s.heim, karte: 'stadt' }) >= 3);
      }
      for (let n = 0; n < 3; n++) { s.konto.lagerGeld = 8000; s.einbruchAb = 0; s.weiter(100); s.einbruchAb = 1e9; }
      geklaut += s.meldungen.filter((t) => /eingebrochen/.test(t)).length; vertrieben += s.meldungen.filter((t) => /vertrieben/.test(t)).length;
    }
    return [geklaut, vertrieben];
  };
  const [ohne] = lauf(false), [mit] = lauf(true);
  assert.ok(ohne >= 6, `${ohne}`);
  assert.ok(mit <= 2, `${mit}`);
});

test('Boot holt von allein nach, bis genug da ist; Läufer bringt Geld in die Halle', () => {
  const s = neu(); s.einbruchAb = 1e9;
  s.wege.hallen = ['bootssteg'];
  s.konto.lagerGeld = 5000;
  gut(s.befehl('bootAuto', { ort: 'bootssteg', menge: 100 }));
  s.weiter(130);
  assert.equal(s.logistik.vorrat('bootssteg'), 100);
  assert.ok(s.konto.lagerGeld < 4400 && s.konto.lagerGeld > 4200);
  s.weiter(120);
  assert.equal(s.logistik.vorrat('bootssteg'), 100, 'mehr nicht');
  gut(s.befehl('bootAuto', { ort: 'bootssteg', an: false }));
  assert.equal(neu(kopie(s)).wege.auto.bootssteg, undefined);
  const f = person(s, 'laeufer'); f.geld = 400; Object.assign(f, KARTEN.stadt.orte.bootssteg);
  s.weiter(0.5);
  gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', schritte: [{ handlung: 'bringen', was: 'geld', ziel: { ort: 'bootssteg' } }] } }));
  s.weiter(20);
  assert.equal(s.geldlager.bootssteg, 400);
});

test('Zu lange im Bandenviertel: erst eine Warnung, dann kommen sie', () => {
  const s = neu(); s.einbruchAb = 1e9; s.dabei = true; s.zeit = 2000; s.schutzBis = 0;
  const [v] = [...s.gebiete].find(([, g]) => s.istBande(g.besitzer)), trupps = [], alt = s.truppe.bind(s);
  s.truppe = (...x) => { trupps.push(x[1].figur); return alt(...x); };
  const p = s.punktIn(v);
  for (let i = 0; i < 200 && !trupps.includes('ich'); i++) { Object.assign(s.ich, { x: p.x, y: p.y, leben: 100 }); s.weiter(1); }
  assert.ok(trupps.includes('ich'));
  assert.ok(s.meldungen.some((t) => /Bleib nicht zu lange/.test(t)));
});

test('Umbauen dauert Tage, das Haus läuft auf der alten Stufe weiter, auch nach dem Laden', () => {
  let s = neu(); lager(s); s.einbruchAb = 1e9; s.konto.bank = 1e6;
  gut(s.befehl('ausbauen', { platz: 'b1' }));
  assert.equal(s.bauten.get('b1').stufe, 1);
  assert.ok(s.bauten.get('b1').umbau >= s.tagDauer);
  assert.equal(s.befehl('ausbauen', { platz: 'b1' }).ok, false);
  gut(s.befehl('bauen', { platz: 'b2', art: 'wohnhaus' }));
  s = neu(kopie(s));
  assert.equal(s.bauten.get('b2').fertigIn, 7 * s.tagDauer);
  s.bauten.get('b1').umbau = 2; s.weiter(3);
  assert.deepEqual([s.bauten.get('b1').stufe, s.bauten.get('b1').umbau], [2, undefined]);
});

test('Zu Hause: Platz wächst mit dem Ausbau, was offen liegt, ist zuerst weg', () => {
  const s = neu(); s.zeit = 4000; s.konto.lagerWare = 0;
  s.konto.lagerGeld = 10000;
  assert.deepEqual([s.geldPlatz, s.geldOffen, heimdruck(s)], [10000, 0, 0]);
  s.konto.lagerGeld = 30000;
  assert.equal(s.geldOffen, 20000);
  assert.ok(heimdruck(s) > 0);
  assert.equal(heimBeute(s, 0.15, 0.6), 13500);
  assert.equal(s.konto.lagerGeld, 16500);
  s.versteck = 2;
  assert.equal(s.geldOffen, 0);
});

test('Geld vergraben: nur im Weichen, zählt mit, bleibt im Spielstand, Zeugen holen es sich', () => {
  let s = neu(); s.einbruchAb = 1e9; s.konto.geld = 9000;
  const { punkte } = (() => { const l = [], k = KARTEN.stadt; for (let y = 200; y < k.hoehe * 48 - 200 && l.length < 3; y += 400) for (let x = 200; x < k.breite * 48 - 200 && l.length < 3; x += 400) if (untergrund('stadt', x, y) === 'gras') l.push({ x, y }); return { punkte: l }; })();
  assert.equal(punkte.length, 3);
  Object.assign(s.ich, KARTEN.stadt.orte.polizei);
  assert.equal(s.befehl('geldVergraben', { menge: 1000 }).ok, false, 'Pflaster');
  for (const f of [...s.figuren.values()]) if (f !== s.ich) s.figuren.delete(f.id);
  Object.assign(s.ich, punkte[0]);
  const vorher = s.buch.summe();
  gut(s.befehl('geldVergraben', { menge: 4000 }));
  assert.equal(s.befehl('geldVergraben', { menge: 1000 }).ok, false, 'dieselbe Stelle');
  assert.equal(s.buch.summe(), vorher);
  assert.equal(s.loecher[0].weg, undefined);
  Object.assign(s.ich, punkte[1]);
  neueFigur(s, 'passant', 'stadt', { x: s.ich.x + 50, y: s.ich.y });
  assert.match(gut(s.befehl('geldVergraben', { menge: 2000 })).text, /zugesehen/);
  s = neu(kopie(s)); s.einbruchAb = 1e9;
  assert.deepEqual(s.loecher.map((l) => l.geld), [4000, 2000]);
  s.loecher[1].weg = s.zeit + 1; s.weiter(3);
  assert.deepEqual(s.loecher.map((l) => l.geld), [4000]);
  assert.ok(s.meldungen.some((t) => /ausgegraben/.test(t)));
  assert.equal(s.befehl('geldAbholen', { platz: 'loch1' }).ok, false, 'zu weit weg');
  Object.assign(s.ich, { x: s.loecher[0].x, y: s.loecher[0].y });
  assert.ok(s.moeglich('loch1').some((a) => a.befehl === 'geldAbholen' && !a.gesperrt));
  gut(s.befehl('geldAbholen', { platz: 'loch1' }));
  assert.deepEqual([s.konto.geld, s.loecher.length], [7000, 0]);
});
