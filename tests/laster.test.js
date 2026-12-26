// Laster: Ziel geben, feste Route, Zuhause als Halt
import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';

function neu(stand = null) {
  let uhr = 1.9e12, z = 11;
  const s = new Imperium({ name: 'Rosa', saat: 'laster', stand, zufall: () => (z = (z * 16807) % 2147483647) / 2147483647, jetzt: () => uhr, wohnung: 'zuhause_1' });
  s.weiter = (n, bis = () => false) => { for (let i = 0; i < n * 20 && !bis(); i++) { uhr += 50; if (i % 20 === 0) for (const f of [...s.logistik.fahrzeuge.values()]) if (['streife', 'militaer'].includes(f.art)) s.logistik.fahrzeuge.delete(f.id); s.tick(0.05, {}); } };
  s.einbruchAb = s.naechsterRaub = s.naechstesEreignis = s.razziaAb = 1e9; s.schutzBis = 1e9; s.logistik.ueberfallAb = s.logistik.bahnraubAb = 1e9;
  return s;
}
function mitLaster() {
  const s = neu(), platz = 'b8';
  s.bauten.set(platz, { art: 'lager', stufe: 1, besitzer: 'ich', schaden: 0, fertigIn: 0 }); s.konto.bank = 1e5;
  const r = s.befehl('lasterKaufen', { stufe: 1 }); assert.ok(r.ok, r.text);
  return { s, platz, f: s.logistik.fahrzeuge.get(r.fahrzeug) };
}
const ok = (r) => assert.ok(r.ok, r.text);

test('Von zu Hause ins Lager und zurück, nichts geht verloren', () => {
  const { s, platz, f } = mitLaster(); s.konto.lagerWare = 25;
  ok(s.befehl('fahren', { fahrzeug: f.id, von: 'zuhause', nach: platz }));
  s.weiter(300, () => s.logistik.vorrat(platz) >= 25);
  assert.equal(s.logistik.vorrat(platz), 25); assert.equal(s.konto.lagerWare, 0);
  s.weiter(5); assert.equal(f.auftrag, null);
  ok(s.befehl('fahren', { fahrzeug: f.id, von: platz, nach: 'zuhause' }));
  s.weiter(5); assert.ok(s.logistik.fortschritt(f.id).anteil >= 0);
  s.weiter(300, () => s.konto.lagerWare >= 25);
  assert.equal(s.konto.lagerWare, 25);
});

test('Feste Route: wartet auf Ware, holt sie von allein und übersteht das Speichern', () => {
  const { s, platz, f } = mitLaster();
  assert.equal(s.befehl('fahren', { fahrzeug: f.id, von: platz, nach: platz, immer: true }).ok, false);
  ok(s.befehl('fahren', { fahrzeug: f.id, von: 'gueterbahnhof', nach: platz, immer: true }));
  s.weiter(20); assert.equal(s.logistik.vorrat(platz), 0);
  const t = neu(JSON.parse(JSON.stringify(s.stand()))), g = t.logistik.fahrzeuge.get(f.id);
  assert.deepEqual([g.pendelt.von, g.pendelt.nach], ['gueterbahnhof', platz]);
  s.logistik.ankunft('gueterbahnhof', 60);
  s.weiter(600, () => s.logistik.vorrat(platz) >= 60);
  assert.equal(s.logistik.vorrat(platz), 60, 'zwei Fahrten, ohne etwas zu sagen');
  ok(s.befehl('routeBeenden', { fahrzeug: f.id })); assert.equal(f.pendelt, null);
  assert.equal(s.befehl('routeBeenden', { fahrzeug: f.id }).ok, false);
  // Verschwindet das Ziel, meldet sich der Fahrer
  ok(s.befehl('fahren', { fahrzeug: f.id, von: 'gueterbahnhof', nach: platz, immer: true }));
  s.weiter(200, () => f.zustand === 'wartet'); s.bauten.delete(platz); s.weiter(3); assert.equal(f.pendelt, null);
});

test('Halte: Zuhause und Lager stehen immer zur Wahl', () => {
  const { s, platz } = mitLaster(), h = s.logistik.halte();
  for (const id of ['zuhause', platz]) assert.ok(h.some((x) => x.id === id && x.quelle && x.ziel && x.frei > 0), id);
});
