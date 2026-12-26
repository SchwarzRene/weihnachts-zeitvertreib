// Geldautomaten und die Wache, die bei Schüssen vor der Tür eingreift
import test from 'node:test';
import assert from 'node:assert/strict';
import { KARTEN } from '../spiel/stadt/welt.js';
import { Imperium } from '../spiel/regeln/imperium.js';
import { neueFigur } from '../spiel/regeln/figuren.js';
import { rivale } from '../spiel/regeln/gefahr.js';
import { rennen, atmen } from '../spiel/regeln/rennen.js';

function neu(stand = null) {
  let uhr = 1.9e12, z = 5;
  const s = new Imperium({ name: 'Rosa', saat: 'automat', stand, zufall: () => (z = (z * 16807) % 2147483647) / 2147483647, jetzt: () => uhr, wohnung: 'zuhause_1' });
  s.weiter = (n, bis = () => false) => { for (let i = 0; i < n * 20 && !bis(); i++) { uhr += 50; s.tick(0.05, {}); } };
  s.einbruchAb = s.naechsterRaub = s.naechstesEreignis = s.razziaAb = s.kontrolleAb = 1e9;
  return s;
}
const orte = KARTEN.stadt.orte, automaten = Object.keys(orte).filter((id) => /^automat/.test(id));
const texte = (s) => s.abholen().map((m) => m.text ?? '').join('|');

test('Automat: höchstens 500 $ am Tag, jeder für sich, übersteht das Speichern', () => {
  const s = neu(), [a, b] = automaten; s.konto.bank = 5000; s.konto.geld = 0;
  assert.equal(automaten.length, 10);
  assert.equal(s.befehl('automat', { ort: a, betrag: 100 }).ok, false, 'zu weit weg');
  Object.assign(s.ich, orte[a], { name: s.ich.name });
  assert.ok(s.moeglich(a).some((x) => x.befehl === 'automat' && !x.gesperrt && x.regler.max === 500));
  for (const n of [-5, NaN, 'x', null, 0]) assert.equal(s.befehl('automat', { ort: a, betrag: n }).ok, false);
  assert.equal(s.befehl('automat', { ort: 'automat_99', betrag: 5 }).ok, false);
  assert.ok(s.befehl('automat', { ort: a, betrag: 300 }).ok); assert.ok(s.befehl('automat', { ort: a, betrag: 9999 }).ok);
  assert.deepEqual([s.konto.geld, s.konto.bank], [500, 4500]);
  assert.equal(s.befehl('automat', { ort: a, betrag: 1 }).ok, false);
  const t = neu(JSON.parse(JSON.stringify(s.stand())));
  assert.deepEqual([t.finanzen.automatFrei(a), t.finanzen.automatFrei(b)], [0, 500]);
  s.finanzen.neuerTag(); assert.equal(s.finanzen.automatFrei(a), 500);
});

test('Leute holen Geld vom Automaten und von der Bank und bringen es nach Hause', () => {
  for (const [ort, menge, soll] of [[automaten[0], 5000, 500], ['bank', 1200, 1200]]) {
    const s = neu(); s.konto.bank = 5000; s.konto.lagerGeld = 0;
    const f = neueFigur(s, 'laeufer', 'stadt', { x: orte[ort].x + 60, y: orte[ort].y }, { besitzer: 'ich', stimmung: 90, merkmale: ['treu'] });
    const r = s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', schritte: [{ handlung: 'holen', ziel: { ort }, was: 'geld', menge }], danach: 'zurueck' } });
    assert.ok(r.ok, r.text);
    s.weiter(300, () => s.konto.lagerGeld >= soll);
    assert.equal(s.konto.lagerGeld, soll, ort); assert.ok(s.konto.bank <= 5000 - soll + 1);
  }
});

test('Wer vor der Wache angreift, wird festgenommen', () => {
  const s = neu(), w = orte.polizei; s.schutzBis = 0; s.konto.geld = 500;
  Object.assign(s.ich, { x: w.x + 150, y: w.y + 40 }); s.ich.leben = s.ich.maxLeben = 1000;
  const g = rivale(s, 'vipern', { x: w.x + 260, y: w.y + 40 }, { typ: 'angriff', figur: 'ich' }); g.waffe = 'pistole'; g.k.gegner = 'ich';
  s.weiter(25, () => !s.figuren.has(g.id));
  assert.ok(!s.figuren.has(g.id)); assert.match(texte(s), /stürmen Beamte.*nimmt einen der Angreifer fest/);
});

test('Wer selbst vor der Wache schießt, wird gejagt, wer sich wehrt nicht', () => {
  for (const wehrt of [false, true]) {
    const s = neu(), w = orte.polizei; s.schutzBis = 0; s.waffen.pistole = 0; s.ich.waffe = 'pistole'; s.ich.leben = s.ich.maxLeben = 1000;
    Object.assign(s.ich, { x: w.x + 100, y: w.y + 40 }); s.weiter(1); texte(s);
    if (wehrt) rivale(s, 'vipern', { x: w.x + 200, y: w.y + 40 }, { typ: 'angriff', figur: 'ich' });
    s.befehl('schiessen', { dx: 1, dy: 0 }); s.weiter(1);
    assert.equal(/direkt vor der Wache/.test(texte(s)), !wehrt);
  }
});

test('Angreifer können nicht dauernd rennen', () => {
  const s = neu(), g = rivale(s, 'vipern', { x: 5000, y: 5000 }, { typ: 'angriff', figur: 'ich' }); let schnell = 0, n = 0;
  g.animation = 'gehen';
  for (let t = 0; t < 60; t += 0.05, n++) { atmen(g, 0.05); if (rennen(g, 120, 0.05) > 150) schnell++; }
  assert.ok(schnell / n < 0.5 && schnell / n > 0.15, `${schnell / n}`);
});
