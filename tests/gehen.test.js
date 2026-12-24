import test from 'node:test';
import assert from 'node:assert/strict';
import { ichBewegen } from '../spiel/regeln/figuren.js';
import { blockiert, weg, zufallspunkt } from '../spiel/stadt/welt.js';

const wuerfel = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const person = (x, y) => ({ zeit: 0, konto: { ware: 0 }, ich: { karte: 'stadt', x, y, k: {}, werte: {}, leben: 100, maxLeben: 100 } });

test('Automatisch laufen kommt immer an, auch vorbei an Laternen', () => {
  const zufall = wuerfel(7); let fest = 0;
  for (let n = 0; n < 120; n++) {
    const a = zufallspunkt('stadt', null, zufall), s = person(a.x, a.y), { ich } = s;
    const route = weg('stadt', ich, { x: a.x + (zufall() - 0.5) * 1800, y: a.y + (zufall() - 0.5) * 1800 }), dt = n % 2 ? 1 / 60 : 1 / 20;
    let still = 0;
    for (let i = 0; i < 6000 && route.length && still < 40; i++) {
      while (route.length && Math.hypot(route[0].x - ich.x, route[0].y - ich.y) < 3) route.shift();
      if (!route.length) break;
      const { x, y } = ich, dx = route[0].x - x, dy = route[0].y - y, l = Math.hypot(dx, dy), t = Math.min(1, l / 8);
      ichBewegen(s, dt, dx / l * t, dy / l * t);
      still = Math.hypot(ich.x - x, ich.y - y) < 0.05 ? still + 1 : 0;
    }
    if (route.length) fest++;
  }
  assert.equal(fest, 0);
});

test('Von Hand gegen einen Pfosten: man rutscht vorbei, aber nie in etwas hinein', () => {
  const zufall = wuerfel(3); let wand = 0;
  for (let n = 0; n < 200; n++) {
    const a = zufallspunkt('stadt', null, zufall), s = person(a.x, a.y), w = zufall() * 7;
    for (let i = 0; i < 200; i++) ichBewegen(s, 1 / 30, Math.cos(w), Math.sin(w));
    if (blockiert('stadt', s.ich.x, s.ich.y, 10)) wand++;
  }
  assert.equal(wand, 0);
});
