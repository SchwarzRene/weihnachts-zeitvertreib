// Die Wache bezahlen, damit sie meine Laster durchwinkt: erst selbst, dann bringt jemand das Geld
import test from 'node:test';
import assert from 'node:assert/strict';
import { KARTEN } from '../spiel/stadt/welt.js';
import { Imperium } from '../spiel/regeln/imperium.js';
import { neueFigur } from '../spiel/regeln/figuren.js';

const { orte } = KARTEN.stadt;
function neu(stand = null) {
  let uhr = 1.9e12, z = 11;
  const s = new Imperium({ name: 'Rosa', saat: 'laster', stand, zufall: () => (z = (z * 16807) % 2147483647) / 2147483647, jetzt: () => uhr, wohnung: 'zuhause_1' });
  s.weiter = (n, bis = () => false) => { for (let i = 0; i < n * 10 && !bis(); i++) { uhr += 100; s.tick(0.1, {}); } };
  s.einbruchAb = s.naechsterRaub = s.naechstesEreignis = s.razziaAb = s.kontrolleAb = 1e9;
  s.konto.geld = 1e4; s.konto.bank = 1e5; s.konto.lagerGeld = 1e4;
  s.bauten.set('b8', { art: 'lager', stufe: 1, besitzer: 'ich', schaden: 0, fertigIn: 0 });
  return s;
}
const mitLaster = (s) => { const r = s.logistik.befehl('lasterKaufen', { stufe: 1 }); assert.ok(r.ok, r.text); return [...s.logistik.fahrzeuge.values()].find((f) => f.besitzer === 'ich'); };
const bote = (s) => neueFigur(s, 'laeufer', 'stadt', { x: s.heim.x + 40, y: s.heim.y }, { besitzer: 'ich', stimmung: 95, merkmale: ['treu'] });
const knopf = (s, ort) => s.moeglich(ort).find((a) => a.befehl === 'lasterSchutz');

test('Erst selbst zur Wache, an jeder Wache; danach auch Leute', () => {
  const s = neu(); bote(s); s.weiter(1);
  assert.equal(knopf(s, 'polizei'), undefined, 'ohne Laster kein Knopf');
  const f = mitLaster(s); f.ladung = 20;
  assert.match(s.befehl('lasterSchutz', {}).text, /./); assert.equal(s.gunst.laster, 0, 'zu weit weg');
  for (const w of Object.keys(orte).filter((id) => /^(polizei|wache_\d)/.test(id))) { Object.assign(s.ich, { x: orte[w].x, y: orte[w].y }); assert.ok(knopf(s, w) && !knopf(s, w).gesperrt, w); }
  assert.equal(knopf(s, 'polizei').schickbar, false);
  const vorher = s.logistik.risikoFuer(f), geld = s.konto.geld, r = s.befehl('lasterSchutz', {});
  assert.ok(r.ok, r.text); assert.match(r.text, /jemanden mit dem Geld schicken/); assert.equal(s.konto.geld, geld - r.preis);
  assert.ok(s.logistik.risikoFuer(f) < vorher * 0.3, `${vorher} -> ${s.logistik.risikoFuer(f)}`);
  assert.equal(knopf(s, 'polizei').schickbar, true);
  assert.match(s.befehl('lasterSchutz', {}).text, /schon bezahlt/); assert.equal(s.konto.geld, geld - r.preis);
  const t = neu(JSON.parse(JSON.stringify(s.stand())));
  assert.ok(t.gunst.lasterKennt === 1 && Math.abs(t.gunst.laster - s.gunst.laster) < 2);
});

test('Läufer bringt jeden Tag das Geld, ohne Lücke und ohne steigenden Preis', () => {
  const s = neu(), f = bote(s); mitLaster(s);
  const auftrag = { typ: 'liste', schritte: [{ handlung: 'bezahlen', was: 'laster', ziel: { ort: 'polizei' } }], wiederholen: true, alle: 24, danach: 'zurueck', ausKasse: true };
  assert.ok(s.befehl('auftrag', { figur: f.id, auftrag }).ok);
  s.weiter(170); assert.equal(s.gunst.laster, 0, 'die Wache kennt ihn noch nicht');
  s.gunst.lasterKennt = 1; f.auftrag.pauseBis = 0; f.auftrag.i = 0; delete f.auftrag.start;
  s.weiter(170, () => s.gunst.laster > 0); assert.ok(s.gunst.laster > 400);
  const preis = s.preisFuer(auftrag.schritte[0]); let luecke = 0;
  for (let i = 0; i < 1000; i++) { s.weiter(1); if (!(s.gunst.laster > 0)) luecke++; }
  assert.ok(luecke < 60, `${luecke} s ohne Schutz`);
  assert.ok(s.figuren.has(f.id)); assert.ok(Math.abs(s.preisFuer(auftrag.schritte[0]) - preis) <= 30);
});

test('Läufer nimmt für den Wachleiter genug Geld mit, auch wenn die Liste einen anderen Betrag nennt', () => {
  const s = neu(), f = bote(s);
  s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', schritte: [{ handlung: 'bezahlen', betrag: 100, ziel: { ort: 'polizei' } }], danach: 'zurueck', ausKasse: true } });
  s.weiter(200, () => s.gunst.polizei > 0); assert.ok(s.gunst.polizei > 0);
});
