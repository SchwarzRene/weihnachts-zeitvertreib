// Leute zurückziehen und genau so weitermachen lassen
import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';

function neu(stand = null) {
  let uhr = 1e12, z = 11;
  const s = new Imperium({ name: 'Rosa', saat: 'pause', stand, zufall: () => (z = (z * 16807) % 2147483647) / 2147483647, jetzt: () => uhr, wohnung: 'zuhause_1' });
  s.weiter = (n) => { for (let i = 0; i < n * 20; i++) { uhr += 50; s.tick(0.05, {}); } };
  s.einbruchAb = s.naechsterRaub = s.naechstesEreignis = s.razziaAb = 1e9; s.schutzBis = 1e9; s.rivalen.bahnraubAb = s.rivalen.ueberfallAb = s.rivalen.einfallAb = 1e9;
  return s;
}
function anheuern(s, als) {
  const f = [...s.figuren.values()].find((g) => g.art === 'passant' && g.karte === 'stadt' && !g.mannschaft && !g.k.zivil && !g.verletzt);
  f.x = s.ich.x + 30; f.y = s.ich.y; s.konto.geld = 1e5;
  for (let i = 0; i < 60 && f.besitzer !== 'ich'; i++) { s.befehl('anheuern', { figur: f.id, als }); s.weiter(0.2); }
  assert.equal(f.besitzer, 'ich');
  return f;
}
const nachbar = (s) => [...s.gebiete.keys()].map((id) => ({ id, p: s.punktIn(id) })).filter((x) => Math.hypot(x.p.x - s.heim.x, x.p.y - s.heim.y) > 1200).sort((a, b) => Math.hypot(a.p.x - s.heim.x, a.p.y - s.heim.y) - Math.hypot(b.p.x - s.heim.x, b.p.y - s.heim.y))[0];
const daheim = (s, f) => Math.hypot(f.x - s.heim.x, f.y - s.heim.y) < 260;

test('Alle zurückziehen und weiter wie vorher: jeder Auftrag bleibt Wort für Wort gleich', () => {
  const s = neu(), dealer = anheuern(s, 'dealer'), laeufer = anheuern(s, 'laeufer'), wache = anheuern(s, 'kaempfer'), leib = anheuern(s, 'kaempfer'), { id: v, p } = nachbar(s);
  const ok = (r) => assert.ok(r.ok, r.text);
  ok(s.befehl('auftrag', { figur: dealer.id, auftrag: { typ: 'verkaufen', viertel: v } })); dealer.x = p.x; dealer.y = p.y; dealer.ware = 15;
  ok(s.befehl('auftrag', { figur: laeufer.id, auftrag: { typ: 'liste', wiederholen: true, schritte: [{ handlung: 'holen', was: 'geld', alles: true, ziel: { figur: dealer.id } }, { handlung: 'bringen', was: 'geld', menge: 100, ziel: { ort: 'versteck' } }] } }));
  ok(s.befehl('auftrag', { figur: wache.id, auftrag: { typ: 'streife', viertel: v } }));
  ok(s.befehl('auftrag', { figur: leib.id, auftrag: { typ: 'folgen' } }));
  s.weiter(5);
  const vorher = [dealer, laeufer, wache].map((f) => JSON.stringify(f.auftrag));
  ok(s.befehl('zurueckziehen', { an: true }));
  assert.ok(dealer.pause && laeufer.pause && wache.pause && !leib.pause);
  s.weiter(150);
  for (const f of [dealer, laeufer, wache]) assert.ok(daheim(s, f), `${f.art} ${Math.round(f.x - s.heim.x)} ${Math.round(f.y - s.heim.y)}`);
  const ware = dealer.ware; s.weiter(60); assert.equal(dealer.ware, ware);        // niemand verkauft
  assert.deepEqual([dealer, laeufer, wache].map((f) => JSON.stringify(f.auftrag)), vorher);
  // Auch nach dem Laden noch zurückgezogen, mit derselben Arbeit
  const t = neu(JSON.parse(JSON.stringify(s.stand())));
  assert.equal(t.figuren.get(dealer.id).pause, true);
  assert.equal(t.figuren.get(dealer.id).auftrag.viertel, v);
  assert.equal(t.figuren.get(laeufer.id).auftrag.schritte.length, 2);
  ok(s.befehl('zurueckziehen', { an: false }));
  s.weiter(150);
  assert.ok(!daheim(s, dealer)); assert.ok(dealer.ware < ware, 'verkauft wieder');
  assert.equal(s.befehl('zurueckziehen', { an: false }).ok, false);
});

test('Einzeln, Manager mit Team, und ein neuer Auftrag beendet die Pause', () => {
  const s = neu(), dealer = anheuern(s, 'dealer'), m = anheuern(s, 'laeufer'), w = anheuern(s, 'laeufer'), { id: v } = nachbar(s);
  s.befehl('auftrag', { figur: dealer.id, auftrag: { typ: 'verkaufen', viertel: v } });
  assert.ok(s.befehl('zurueckziehen', { an: true, figur: dealer.id }).ok);
  assert.ok(dealer.pause && !m.pause);
  assert.ok(s.befehl('auftrag', { figur: dealer.id, auftrag: { typ: 'verkaufen', viertel: v } }).ok);
  assert.ok(!dealer.pause);
  m.vorarbeiter = true; m.auftrag = { typ: 'liste', art: 'vorarbeiter', schritte: [], wiederholen: true }; s.weiter(20);
  assert.ok(s.befehl('zurueckziehen', { an: true, figur: m.id }).ok);
  assert.ok(m.pause && dealer.pause && w.pause);
  const a = JSON.stringify(dealer.auftrag); s.weiter(60);
  assert.ok(dealer.pause && w.pause); assert.equal(JSON.stringify(dealer.auftrag), a);
  assert.ok(s.befehl('zurueckziehen', { an: false, figur: m.id }).ok);
  assert.ok(!m.pause && !dealer.pause && !w.pause);
});

test('Mannschaft: ohne Führer im Einsatz verkauft und verliert niemand etwas', () => {
  const s = neu(), f = anheuern(s, 'dealer'); s.konto.geld = 1e5; s.konto.lagerWare = 200;
  assert.ok(s.befehl('mannschaftGruenden', { figur: f.id, art: 'verkauf', ort: 'hafen' }).ok);
  for (let i = 0; i < 3; i++) s.befehl('mannschaftPlus', { figur: f.id });
  const m = [...s.bewohner.mannschaften.liste.values()].at(-1); m.ware = 100; m.quelle = 'versteck';
  s.weiter(5); assert.ok(s.befehl('zurueckziehen', { an: true, figur: f.id }).ok);
  s.hitze.set('hafen', 100); const { ware, n } = m; s.weiter(120);
  assert.equal(m.ware, ware); assert.equal(m.n, n);
  s.hitze.set('hafen', 0); s.befehl('zurueckziehen', { an: false }); s.weiter(240);
  assert.ok(m.ware !== ware || m.heute.verkauft + m.gestern.verkauft > 0);
});
