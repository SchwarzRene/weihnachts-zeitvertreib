import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';

const neu = (waffe) => { const s = new Imperium({ name: 'T', zufall: () => 0.5 }); s.konto.geld = 5000; s.ich.waffe = waffe; for (let i = 0; i < 20; i++) s.tick(0.05, { dx: 0, dy: 0 }); return s; };
const passant = (s) => { const f = [...s.figuren.values()].find((g) => g.art === 'passant' && g.karte === 'stadt' && !g.k.zivil && !g.mannschaft); hin(s, f); return f; };
const hin = (s, f) => { f.x = s.ich.x + 25; f.y = s.ich.y; };
const dealer = (s) => { for (let i = 0; i < 30; i++) { const f = passant(s); if (s.befehl('anheuern', { figur: f.id, als: 'dealer' }).ok) return s.figur(f.id); s.figuren.delete(f.id); } throw new Error('niemand'); };
const knopf = (s, f) => s.moeglich(f.id).find((x) => x.befehl === 'angreifen' && x.daten.figur === f.id);

for (const waffe of ['messer', 'pistole']) {
  test(`Beliebige Leute und eigene Dealer: Knopf „angreifen“ mit ${waffe}, das Opfer braucht keine Waffe`, () => {
    const s = neu(waffe), p = passant(s);
    assert.ok(knopf(s, p) && !knopf(s, p).gesperrt);
    assert.ok(s.befehl('angreifen', { figur: p.id }).ok);
    assert.ok(!s.figuren.has(p.id) || s.figur(p.id).verletzt);

    const t = neu(waffe), d = dealer(t);
    hin(t, d); d.geld = 300; d.ware = 4;
    const geld = t.konto.geld, ware = t.konto.ware;
    assert.equal(d.waffe, 'keine');
    assert.ok(!knopf(t, d).gesperrt, knopf(t, d).gesperrt);
    assert.ok(t.befehl('angreifen', { figur: d.id }).ok);
    assert.equal(t.figuren.has(d.id), false);
    assert.equal(t.fahren.buendel.size, 1);
    assert.equal(t.konto.geld, geld + 300); assert.equal(t.konto.ware, ware + 4);
    for (let i = 0; i < 100; i++) t.tick(0.05, { dx: 0, dy: 0 });
    assert.equal(new Imperium({ name: 'T', stand: JSON.parse(JSON.stringify(t.stand())) }).figuren.has(d.id), false);
  });
}

test('Ohne Waffe schlägt man zu, ein Führer hinterlässt seine Mannschaft ohne Absturz', () => {
  const s = neu('keine'), d = dealer(s); hin(s, d);
  const vorher = d.stimmung;
  assert.ok(s.befehl('angreifen', { figur: d.id }).ok);
  assert.ok(s.figuren.has(d.id) && d.stimmung < vorher);
  s.ich.waffe = 'messer'; s.ich.k.feuer = 0; hin(s, d);
  s.konto.geld = 9000;
  assert.ok(s.befehl('mannschaftGruenden', s.moeglich(d.id).find((x) => x.befehl === 'mannschaftGruenden').daten).ok);
  assert.ok(s.befehl('angreifen', { figur: d.id }).ok);
  assert.equal(s.figuren.has(d.id), false);
  for (let i = 0; i < 200; i++) s.tick(0.05, { dx: 0, dy: 0 });
});

test('Wer mitkommt, wird im Kampf nicht aus Versehen getroffen', () => {
  const s = neu('pistole'), d = dealer(s); hin(s, d);
  d.auftrag = { typ: 'folgen' };
  s.abdruecken ? s.abdruecken(1, 0) : s.befehl('schiessen', { x: s.ich.x + 200, y: s.ich.y });
  assert.ok(s.figuren.has(d.id));
});
