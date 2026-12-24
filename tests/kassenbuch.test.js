import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { BEFEHLE } from '../spiel/regeln/befehle.js';
import { artVon } from '../spiel/geld/kassenbuch.js';
import { KARTEN } from '../spiel/stadt/welt.js';

const neu = (stand = null) => { let uhr = 1e12; const s = new Imperium({ name: 'Rosa', saat: 'kb', stand, jetzt: () => uhr, wohnung: 'zuhause_1' }); s.weiter = (n) => { for (let i = 0; i < n * 20; i++) { uhr += 50; s.tick(0.05, {}); } }; return s; };

test('Einnahmen und Ausgaben landen unter der richtigen Art, Umräumen zählt nicht', () => {
  const s = neu(); s.weiter(1);
  s.konto.geld = 3000; s.konto.bank = 3000; s.weiter(1);
  const vorher = s.buch.bericht('heute');
  Object.assign(s.ich, KARTEN.stadt.orte.bootssteg);
  assert.ok(s.befehl('halleBauen', { ort: 'bootssteg' }).ok);
  assert.ok(s.befehl('einkaufen', { lieferant: 'gross', menge: 20 }).ok);
  s.ich.x = s.heim.x; s.ich.y = s.heim.y;
  assert.ok(s.befehl('lagern', { geld: 500 }).ok);
  const r = s.buch.bericht('heute'), aus = Object.fromEntries(r.aus.map((z) => [z[0], z[2]]));
  assert.equal(aus.bauen, 800);
  assert.ok(aus.ware > 300 && aus.ware < 420);
  assert.equal(Math.round(r.ausSumme - vorher.ausSumme), Math.round(800 + aus.ware));
  assert.equal(r.einSumme, vorher.einSumme);
});

test('Dealer verkauft: Einnahme mit Namen; Rechnung geht über einen Tag genau auf und wird gespeichert', () => {
  const s = neu(); s.weiter(1);
  s.konto.geld = 5000;
  const f = [...s.figuren.values()].find((g) => g.art === 'passant' && g.karte === 'stadt' && !g.mannschaft && !g.k.zivil);
  s.ich.x = f.x; s.ich.y = f.y;
  for (let i = 0; i < 40 && !s.befehl('anheuern', { figur: f.id, als: 'dealer' }).ok; i++);
  assert.equal(f.besitzer, 'ich');
  f.ware = 30; f.werte.verkauf = 5;
  s.weiter(2);
  const a = s.buch.summe(), vor = s.buch.bericht('alle');
  s.weiter(200);
  const nach = s.buch.bericht('alle'), leute = nach.ein.find((z) => z[0] === 'leute');
  assert.ok(leute && leute[3][0][0] === f.name, 'Dealer steht mit Namen da');
  const d = (nach.einSumme - nach.ausSumme) - (vor.einSumme - vor.ausSumme);
  assert.ok(Math.abs(s.buch.summe() - a - d) < 2, `Summe stimmt: ${s.buch.summe() - a} gegen ${d}`);
  const b = neu(JSON.parse(JSON.stringify(s.stand())));
  assert.ok(Math.abs(b.buch.bericht('alle').einSumme - nach.einSumme) < 2);
  b.weiter(1);
  assert.ok(Math.abs(b.buch.bericht('alle').ausSumme - nach.ausSumme) < 5, 'nach dem Laden taucht nichts Falsches auf');
});

test('Neuer Tag: gestern bleibt sichtbar, höchstens fünf Tage; kaputter Stand schadet nicht', () => {
  const s = neu();
  for (let i = 0; i < 8; i++) { s.buch.buchen('arbeit', 10); s.konto.tag++; s.buch.neuerTag(); }
  assert.equal(s.buch.bericht('gestern').einSumme, 10);
  assert.equal(s.buch.bericht('heute').einSumme, 0);
  assert.equal(s.buch.bericht('alle').tage, 5);
  for (const buch of [7, { tage: 'x' }, { tage: [null, { tag: 'a', ein: { arbeit: -5, quatsch: 3 }, wer: { leute: 4 } }] }]) assert.equal(neu({ ...JSON.parse(JSON.stringify(s.stand())), buch }).buch.bericht('alle').einSumme, 0);
  assert.equal(artVon('kofferraum'), null);
  const frei = Object.keys(BEFEHLE).filter((b) => artVon(b) === 'sonst');
  assert.ok(!frei.some((b) => /kauf|bau|lohn|wett/i.test(b)), frei.join());
});
