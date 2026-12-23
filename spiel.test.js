import test from 'node:test';
import assert from 'node:assert/strict';
import karte from './karte.js';
import standard from './einstellungen.js';
import { Spiel } from './spiel.js';

const FLUR = '#######\n#S...S#\n#######';
const regeln = { ...standard, leben: 2, punkteZumSieg: 1, schutzNachStart: 0, maxSpieler: 2 };
const laufen = (spiel, sekunden) => { for (let t = 0; t < sekunden; t += 1 / 30) spiel.tick(1 / 30); };

test('die echte Karte ist gültig', () => { new Spiel(karte); });

test('kaputte Karten werden abgelehnt', () => {
  assert.throws(() => new Spiel('###\n#S'), /gleich lang/);
  assert.throws(() => new Spiel('###\n#.#\n###'), /Startpunkt/);
});

test('Wände halten Spieler auf', () => {
  const spiel = new Spiel(FLUR, regeln);
  const id = spiel.beitreten('A');
  spiel.eingabe(id, { x: 1, y: 0, winkel: 0, wirft: false });
  laufen(spiel, 3);
  const { x } = spiel.spieler.get(id);
  assert.ok(x > 210 && x <= 240 - 14, `x = ${x}`);
});

test('Treffer kosten Leben, geben Punkte, und danach beginnt eine neue Runde', () => {
  const spiel = new Spiel(FLUR, regeln);
  const a = spiel.beitreten('A'), b = spiel.beitreten('B');
  spiel.eingabe(a, { x: 0, y: 0, winkel: 0, wirft: true });
  laufen(spiel, 0.35);
  assert.equal(spiel.spieler.get(b).leben, 1);
  laufen(spiel, 0.5);
  assert.equal(spiel.sieger, 'A');
  spiel.eingabe(a, { x: 0, y: 0, winkel: 0, wirft: false });
  laufen(spiel, regeln.siegerPause + 0.1);
  assert.equal(spiel.sieger, null);
  assert.equal(spiel.spieler.get(a).punkte, 0);
});

test('volles Spiel und unsinnige Eingaben', () => {
  const spiel = new Spiel(FLUR, regeln);
  const a = spiel.beitreten('  ');
  spiel.beitreten('B');
  assert.equal(spiel.spieler.get(a).name, 'Wichtel');
  assert.equal(spiel.beitreten('C'), null);
  spiel.eingabe(a, { x: 'viel', y: null });
  spiel.eingabe(99, { x: 1, y: 1, winkel: 0 });
  spiel.eingabe(a, { x: 1000, y: 0, winkel: 0 });
  assert.equal(spiel.spieler.get(a).eingabe.x, 1);
});
