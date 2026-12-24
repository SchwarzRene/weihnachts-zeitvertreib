// node --test tests/waren.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALLE_SORTEN, geben, menge, mischung, mixText, nehmen, passen, sortenLaden, umladen } from '../spiel/handel/waren.js';

test('Alte Behälter: alles ist Schnee, die Gesamtzahl bleibt lesbar', () => {
  const x = { ware: 12 };
  assert.deepEqual(mischung(x), { gras: 0, schnee: 12, lsd: 0 });
  geben(x, { gras: 5, lsd: 3 });
  assert.deepEqual(x, { ware: 20, sorten: { gras: 5, lsd: 3 } });
  assert.equal(mixText(mischung(x)), '5 Gras, 12 Schnee, 3 LSD');
});

test('Umladen erfindet nichts, verliert nichts und tauscht keine Sorte', () => {
  for (let i = 1; i < 400; i++) {
    const a = { ware: 0 }, b = { lagerWare: i % 7 };
    geben(a, { gras: i % 13, schnee: (i * 7) % 17, lsd: (i * 3) % 11 });
    const vor = { ...mischung(a) }, n = (i * 5) % 40, sorte = [null, ...ALLE_SORTEN][i % 4], m = umladen(a, b, n, { sorte, nachFeld: 'lagerWare' });
    const nach = mischung(a), drueben = mischung(b, 'lagerWare');
    drueben.schnee -= i % 7;
    for (const s of ALLE_SORTEN) { assert.ok(Math.abs(nach[s] + drueben[s] - vor[s]) < 1e-3, `${i} ${s}`); assert.ok(nach[s] >= 0 && Number.isInteger(drueben[s])); }
    assert.equal(m, Math.min(n, sorte ? vor[sorte] : menge(vor)));
  }
});

test('Wer nur die Gesamtzahl kürzt, macht nichts kaputt', () => {
  const x = { ware: 10, sorten: { gras: 6, lsd: 2 } };
  x.ware -= 6;
  assert.ok(Math.abs(menge(mischung(x)) - 4) < 1e-9);
  assert.equal(mischung(x).schnee, 0);
  assert.equal(menge(nehmen(x, 99)), 4);
  assert.deepEqual(x, { ware: 0 });
});

test('Platz: Gras braucht viel, LSD fast keinen', () => {
  assert.deepEqual(ALLE_SORTEN.map((s) => passen({ ware: 0 }, 40, s)), [20, 40, 160]);
  assert.equal(passen({ ware: 10, sorten: { gras: 10 } }, 40), 20);
  assert.equal(passen({ ware: 100 }, 40, 'lsd'), 0);
});

test('Müll im Stand', () => {
  for (const roh of [null, 5, 'x', [], { gras: -4 }, { gras: NaN, lsd: 'a' }, { gras: 1e300 }, { __proto__: { gras: 9 } }]) {
    const x = { ware: 8 };
    sortenLaden(x, roh);
    assert.ok(Math.abs(menge(mischung(x)) - 8) < 1e-3 && x.ware === 8);
  }
});
