import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { TEILE, zufallsAussehen, gueltigerCode, geschlecht, laden, figurBild, figurPixel, portraitPixel } from '../spiel/leute/baukasten.js';

const lies = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const zufall = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
const daten = lies('bilder/baukasten/baukasten.json'), wuensche = ['reich', 'arm', 'nacht', 'arbeit', 'handwerk', 'strand', 'alt'];

assert.equal(figurPixel('b:000000000000'), null, 'ohne Formen kein Bild, aber auch kein Fehler');
await laden(daten);

// Alle Teile, die ein Code nennen kann, gibt es auch
for (const k of TEILE.koerper) {
  for (const n of TEILE.oben) if (k === 'w' || !/kleid/.test(n)) assert.ok(daten.teile[`s/oben/${k}/${n}`] && daten.teile[`p/oben/${k}/${n}`], `${k} ${n}`);
  for (const n of TEILE.unten) if (k === 'w' || !/rock/.test(n)) assert.ok(daten.teile[`s/unten/${k}/${n}`], `${k} ${n}`);
}
for (const [feld, pfade] of [['haar', ['haar/X/0', 'haar/X/1']], ['hut', ['hut/X']], ['bart', ['bart/X']], ['brille', ['brille/X']]]) for (const n of TEILE[feld]) if (n !== '-') for (const p of pfade) assert.ok(daten.teile[`s/${p.replace('X', n)}`] && daten.teile[`p/${p.replace('X', n)}`], p + n);

// Gleicher Zufall, gleiche Person; Codes sind gültig und die Geschlechter ungefähr gleich verteilt
assert.equal(zufallsAussehen(zufall(7)), zufallsAussehen(zufall(7)));
const z = zufall(1), codes = Array.from({ length: 6000 }, (_, i) => zufallsAussehen(z, i % 2 ? { [wuensche[i % 7]]: true } : undefined));
for (const c of codes) assert.match(c, /^b:[0-9A-Za-z]{12}$/);
const frauen = codes.filter((c) => geschlecht(c) === 'w').length;
assert.ok(frauen > 2700 && frauen < 3300, `Frauen: ${frauen}`);
assert.equal(geschlecht(zufallsAussehen(z, { geschlecht: 'w', strand: true })), 'w');
assert.equal(geschlecht(zufallsAussehen(z, { geschlecht: 'm' })), 'm');
for (const weiblich of [true, false]) for (let i = 0; i < 20; i++) assert.equal(geschlecht(zufallsAussehen(z, { weiblich })), weiblich ? 'w' : 'm');
assert.deepEqual([geschlecht('spieler_a'), geschlecht('spieler_b')], ['m', 'w']);

// Fremde Codes: nie ein Fehler, immer dasselbe Ergebnis
for (const c of ['', 'b:', 'b:zzzzzzzzzzzz', 'b:__proto__xxxx', 'b:<img src=x>', 'x'.repeat(1e5), null, undefined, 5, {}, [], Symbol.iterator]) {
  assert.match(gueltigerCode(c), /^b:[0-9A-Za-z]{12}$/);
  assert.equal(gueltigerCode(c), gueltigerCode(c));
  geschlecht(c);
  assert.equal(figurPixel(c).pixel.length, 216 * 160 * 4);
  assert.equal(portraitPixel(c).pixel.length, 64 * 64 * 4);
}
const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
for (let i = 0; i < 500; i++) { const c = `b:${Array.from({ length: 12 }, () => A[Math.floor(z() * 62)]).join('')}`; figurPixel(c); portraitPixel(c); }

// Nur Farben der Palette, Deckkraft nur voll oder Schattenwert, alle Laufbögen verschieden
const erlaubt = new Set(Object.values(lies('kunst/palette.json')).flat().filter((f) => /^#[0-9a-f]{6}$/i.test(f)).map((f) => { const n = parseInt(f.slice(1), 16); return ((n & 255) << 16) | (n & 0xff00) | (n >> 16); }));
const fremdeFarben = (pixel) => [...new Set(new Uint32Array(pixel.buffer))].filter((v) => v && (!erlaubt.has(v & 0xffffff) || (v >>> 24 !== 255 && v >>> 24 !== 89)));
const bilder = new Set();
let dauer = 0;
for (const c of codes) {
  const t = performance.now(), f = figurPixel(c);
  dauer += performance.now() - t;
  bilder.add(createHash('sha1').update(f.pixel).digest('hex'));
  if (bilder.size % 20 === 0) for (const p of [f, portraitPixel(c)]) assert.deepEqual(fremdeFarben(p.pixel), [], c);
}
assert.ok(bilder.size > 5000, `verschiedene Laufbögen: ${bilder.size}`);
assert.ok(dauer / codes.length < 8, `Zeit je Laufbogen: ${dauer / codes.length} ms`);
assert.equal(typeof figurBild, 'function');
console.log(`Baukasten: ${bilder.size} verschiedene von ${codes.length}, ${(dauer / codes.length).toFixed(2)} ms je Laufbogen`);
