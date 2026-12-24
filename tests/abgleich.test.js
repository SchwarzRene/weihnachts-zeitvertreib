import test from 'node:test';
import assert from 'node:assert/strict';
import { gemeinsam, zielLesen } from '../werkzeug/abgleich.mjs';

test('Ziel lesen', () => {
  const z = zielLesen('# Ziel\n\nWer: Mia\nBaut: Neue Klubs\nStand: halb fertig\n\nDateien:\n- spiel/stadt/wirte.js\n- `bilder/`\n\nNotizen\n- egal\n');
  assert.deepEqual(z, { wer: 'Mia', baut: 'Neue Klubs', stand: 'halb fertig', dateien: ['spiel/stadt/wirte.js', 'bilder/'] });
  assert.deepEqual(zielLesen('').dateien, []);
  assert.equal(zielLesen('Wer:\nBaut: Autos\n').wer, '');
});

test('Überschneidung findet Dateien und Ordner', () => {
  assert.deepEqual(gemeinsam(['spiel/geld/', 'README.md'], ['spiel/geld/bank.js', 'README.md', 'index.html']), ['README.md', 'spiel/geld/bank.js']);
  assert.deepEqual(gemeinsam(['spiel/geld/bank.js'], ['spiel/geldspiele.js']), []);
});
