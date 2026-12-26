// Neue Partie: Lage, Schwierigkeit, Dauer, Rangliste
import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { LAGEN, SCHWEREN, wahlPruefen } from '../spiel/regeln/partie.js';

const START = 1.9e12;
function neu(partie = null, mehr = {}) {
  let uhr = mehr.ab ?? START, z = 5;
  const s = new Imperium({ name: 'Rosa', saat: 'partie', wohnung: 'zuhause_1', zufall: () => (z = (z * 16807) % 2147483647) / 2147483647, jetzt: () => uhr, partie, ...mehr });
  s.weiter = (n) => { for (let i = 0; i < n * 20; i++) { uhr += 50; s.tick(0.05, {}); } };
  s.springen = (ms) => { uhr += ms; };
  return s;
}
const partie = (x) => ({ start: START, ...x }), kopie = (x) => JSON.parse(JSON.stringify(x));

test('Ohne Angaben ist alles wie bisher', () => {
  const a = neu(), b = neu(partie({ lage: 'normal', schwere: 'normal' }));
  assert.equal(a.konto.geld, 100); assert.equal(b.konto.geld, 100);
  assert.equal(a.miete.betrag, 120);
  assert.deepEqual([...a.markt.preise], [...b.markt.preise]);
  assert.deepEqual(wahlPruefen({ lage: '__proto__', schwere: 'constructor', dauer: 3, x: 1 }), {});
});

test('Jede Lage läuft, und die Unterschiede kommen an', () => {
  const n = neu(partie({ lage: 'normal' })), summe = (s) => [...s.markt.preise.values()].reduce((a, b) => a + b, 0);
  for (const lage of Object.keys(LAGEN)) for (const schwere of Object.keys(SCHWEREN)) { const s = neu(partie({ lage, schwere })); s.weiter(3); assert.ok(s.konto.geld >= 50, lage); assert.ok([...s.markt.preise.values()].every((p) => p > 0)); }
  const k = neu(partie({ lage: 'knapp' }));
  assert.ok(k.einkaufspreis > n.einkaufspreis * 1.2);
  assert.ok(summe(k) > summe(n) * 1.1, `${summe(k)} ${summe(n)}`);
  assert.equal(neu(partie({ lage: 'boom' })).miete.betrag, 240);
  const st = neu(partie({ lage: 'streng', schwere: 'schwer' })); st.hitze.set('hafen', 0); n.hitze.set('hafen', 0); st.hitzePlus('hafen', 10); n.hitzePlus('hafen', 10);
  assert.ok(st.hitze.get('hafen') > n.hitze.get('hafen') * 1.8);
  const w = neu(partie({ lage: 'krieg' })); w.weiter(5); assert.ok([...w.wut.values()].every((x) => x === 42));
  assert.equal(neu(partie({ schwere: 'leicht' })).konto.geld, 400);
});

test('Alle im Raum haben dieselbe Partie, und sie übersteht das Speichern', () => {
  const a = neu({ lage: 'boom', schwere: 'schwer', dauer: 2 }), e = a.gebietRaus().find((x) => x.id === 'partie');
  assert.deepEqual(e.wert, { start: START, lage: 'boom', schwere: 'schwer', dauer: 2 });
  const b = neu(null, { name: 'Ben', ab: START + 1000 }); b.gebietRein('partie', kopie(e.wert));
  assert.equal(b.partie.lage, 'boom'); assert.equal(b.lage.miete, 2);
  const c = neu(null, { stand: kopie(a.stand()) });
  assert.equal(c.partie.dauer, 2); assert.equal(c.lage.verkauf, a.lage.verkauf);
  // Wer nach drei Tagen kommt, hat etwas mehr dabei
  assert.equal(neu(partie({ lage: 'normal' }), { ab: START + 3 * 480000 }).konto.geld, 325);
});

test('Am Ende einmal abrechnen, mit allen Ergebnissen', () => {
  const s = neu(partie({ dauer: 2 })); s.weiter(2); s.abholen();
  assert.ok(!s.partie.vorbei && s.partie.rest > 0);
  s.springen(2 * 3600000 - 31 * 60000); s.weiter(2); s.springen(60000); s.weiter(2);
  assert.ok(s.abholen().some((m) => /Noch 30 Minuten/.test(m.text)));
  s.springen(30 * 60000); s.weiter(2);
  assert.ok(s.partieVorbei && s.partieZeigen);
  const raus = s.gebietRaus().filter((x) => x.id.startsWith('rang:')); assert.equal(raus.length, 1);
  s.gebietRein('rang:Ben', { v: 1e9, r: 3, u: 5 }); s.gebietRein('rang:Eva', { v: 'x', r: -1 }); s.gebietRein('rang:Mia', null);
  assert.equal(s.rangliste.length, 3); assert.match(s.rangliste[0].name, /ben/i); assert.ok(s.rangliste.some((x) => x.ich));
  s.weiter(2); assert.equal(s.gebietRaus().filter((x) => x.id.startsWith('rang:')).length, 0);
  const t = neu(null, { stand: kopie(s.stand()), ab: START + 3 * 3600000 }); t.weiter(2);
  assert.ok(t.partieVorbei && !t.partieZeigen);
});
