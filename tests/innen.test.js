// Innenansicht: jedes Zimmer lässt sich malen, niemand steht außerhalb des Bildes
import test from 'node:test';
import assert from 'node:assert/strict';
import { ZIMMER, innenMalen, zimmerZu } from '../spiel/anzeige/innen.js';

test('Jedes Zimmer malt ohne Fehler, auch leer, nachts und mit sehr viel Ware', () => {
  for (const art of Object.keys(ZIMMER)) for (const lage of [{}, { nacht: true, ware: 1e6, geld: 1e9 }, { ware: undefined, geld: -5, leute: ['b:kaputt', null, '../boese'] }]) {
    let n = 0;
    const c = { fillRect: (...z) => { n++; assert.ok(z.every(Number.isFinite), `${art}: ${z}`); }, drawImage() {} };
    innenMalen({ width: 0, height: 0, getContext: () => c }, { art, ...lage });
    assert.ok(n > 20, art);
  }
});

test('Lokale mit Nummer und Orte ohne Zimmer', () => {
  assert.equal(zimmerZu('eckladen'), 'laden');
  assert.equal(zimmerZu('bar'), 'bar');
  assert.equal(zimmerZu('sumpf'), null);
  assert.equal(zimmerZu('toString'), null);
  assert.equal(zimmerZu(undefined), null);
});
