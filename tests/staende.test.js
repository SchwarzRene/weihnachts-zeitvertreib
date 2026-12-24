// node --test tests/staende.test.js
// Stände aus früheren Versionen: Sie müssen sich immer laden lassen, ohne dass etwas verloren geht.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Imperium } from '../spiel/regeln/imperium.js';

const ORDNER = new URL('./staende/', import.meta.url);
for (const datei of readdirSync(ORDNER).filter((d) => d.endsWith('.json'))) {
  test(`Alter Stand ${datei}: alles ist noch da, und das Spiel läuft weiter`, () => {
    const alt = JSON.parse(readFileSync(new URL(datei, ORDNER))), vor = alt.stand, kopie = JSON.stringify(vor);
    let uhr = alt.ms + 5000;
    const s = new Imperium({ name: alt.name, saat: alt.saat, stand: vor, jetzt: () => uhr });
    for (const [id, wert] of Object.entries(alt.welt ?? {})) s.gebietRein(id, wert);
    assert.equal(JSON.stringify(vor), kopie, 'der alte Stand bleibt unangetastet');
    for (const n of ['geld', 'bank', 'lagerGeld', 'ware', 'lagerWare', 'ruf', 'tag', 'ansehen']) assert.ok(Math.abs(s.konto[n] - vor.konto[n]) < 0.01, `${n}: ${s.konto[n]} statt ${vor.konto[n]}`);
    assert.equal(s.versteck, vor.versteck);
    assert.equal(s.wohnen.wohnt, vor.haeuser.wohnt);
    assert.deepEqual(s.waffen, vor.waffen);
    assert.deepEqual([...s.bauten].filter(([, b]) => b.besitzer === 'ich').map(([id]) => id), Object.entries(vor.bauten).filter(([, b]) => b.besitzer === 'ich').map(([id]) => id));
    for (const f of vor.leute) {
      const g = s.figuren.get(f.id);
      assert.ok(g && g.besitzer === 'ich' && g.name === f.name && g.art === f.art, f.name);
      assert.deepEqual([g.ware, Math.round(g.geld), g.erfahrung, g.waffe], [f.ware, Math.round(f.geld), f.erfahrung, f.waffe], f.name);
    }
    for (const [v, p] of Object.entries(vor.markt.preise)) assert.equal(s.markt.preise.get(v), p, v);
    const stunde = s.uhr;
    for (let i = 0; i < 20 * 60; i++) { s.tick(0.05, { dx: 0, dy: 0 }); uhr += 50; s.abholen(); if (i % 20 === 0) s.gebietRaus(); }
    assert.ok(s.uhr > stunde && s.uhr - stunde < 0.5);
    const neu = JSON.parse(JSON.stringify(s.stand()));
    const b = new Imperium({ name: alt.name, saat: alt.saat, stand: neu, jetzt: () => uhr });
    assert.equal(b.listen.eigene.length, s.listen.eigene.length);
    assert.ok(Math.abs(b.konto.bank - s.konto.bank) < 0.01 && Math.abs(b.konto.lagerGeld - s.konto.lagerGeld) < 0.01);
  });
}
