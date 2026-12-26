import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { neueFigur } from '../spiel/regeln/figuren.js';
import { einstellen } from '../spiel/regeln/handlungen.js';

function neu(stand = null) {
  let uhr = 1.8e12;
  const s = new Imperium({ name: 'Rosa', saat: 'ws', stand, jetzt: () => uhr, wohnung: 'zuhause_1' });
  s.weiter = (sek) => { for (let i = 0; i < sek * 10; i++) { s.tick(0.1); uhr += 100; s.abholen(); } };
  s.einbruchAb = s.naechsterRaub = s.naechstesEreignis = s.kontrolleAb = s.razziaAb = 1e9;
  return s;
}
const jemand = (s, als) => { const f = einstellen(s, neueFigur(s, 'passant', 'stadt', { x: s.heim.x + 40, y: s.heim.y }), als); Object.assign(f, { merkmale: [] }); f.k.zivil = false; return f; };
const gut = (r) => { assert.ok(r.ok, r.text); return r; };
const geld = (menge) => ({ handlung: 'holen', ziel: { ort: 'versteck' }, was: 'geld', menge });

test('Anhängen und Streichen: Verkaufen läuft danach weiter, alles übersteht das Laden', () => {
  const s = neu(), f = jemand(s, 'dealer');
  s.konto.lagerGeld = 500;
  gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'verkaufen', viertel: s.heimviertel } }));
  assert.deepEqual(s.warteschlange(f.id).map((e) => e.nr), ['jetzt']);
  gut(s.befehl('anhaengen', { figur: f.id, schritt: geld(10) }));
  gut(s.befehl('anhaengen', { figur: f.id, schritt: geld(20) }));
  gut(s.befehl('anhaengen', { figur: f.id, schritt: geld(30) }));
  let l = s.warteschlange(f.id);
  assert.deepEqual(l.map((e) => e.nr), [0, 1, 2, 'danach']);
  assert.ok(l[0].laeuft && /holt Geld/.test(l[0].text) && /verkauft/.test(l[3].text), JSON.stringify(l));
  gut(s.befehl('streichen', { figur: f.id, nr: 1 }));
  assert.deepEqual(f.auftrag.schritte.map((x) => x.menge), [10, 30]);
  const t = neu(JSON.parse(JSON.stringify(s.stand())));
  assert.deepEqual(t.warteschlange(f.id).map((e) => e.nr), [0, 1, 'danach']);
  t.weiter(40);
  assert.equal(t.figuren.get(f.id).auftrag.typ, 'verkaufen');
});

test('Streichen: laufender Schritt, Dauerauftrag und Unsinn', () => {
  const s = neu(), f = jemand(s, 'laeufer');
  assert.deepEqual(s.warteschlange(f.id), []);
  assert.ok(!s.befehl('streichen', { figur: f.id, nr: 0 }).ok);
  assert.ok(!s.befehl('anhaengen', { figur: f.id, schritt: { handlung: 'zaubern' } }).ok);
  gut(s.befehl('anhaengen', { figur: f.id, schritt: geld(10) }));
  gut(s.befehl('anhaengen', { figur: f.id, schritt: geld(20) }));
  gut(s.befehl('streichen', { figur: f.id, nr: 0 }));
  assert.equal(s.warteschlange(f.id)[0].nr, 0);
  assert.equal(f.auftrag.schritte[0].menge, 20);
  for (let i = 0; i < 11; i++) gut(s.befehl('anhaengen', { figur: f.id, schritt: geld(1) }));
  assert.ok(!s.befehl('anhaengen', { figur: f.id, schritt: geld(1) }).ok);
  gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'folgen' } }));
  gut(s.befehl('streichen', { figur: f.id, nr: 'jetzt' }));
  assert.equal(f.auftrag.typ, 'warten');
});
