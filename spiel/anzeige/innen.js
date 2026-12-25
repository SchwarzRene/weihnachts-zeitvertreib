// Innenansicht von Häusern und Lokalen: ein gemaltes Zimmer, 240 mal 100 Bildpunkte, ohne Bilddateien.
// Reine Anzeige. Wer drin steht, kommt von außen herein, die Regeln wissen nichts davon.

import { figurBild } from '../leute/baukasten.js';

const B = 240, H = 100, WAND = 54;                    // Breite, Höhe, Unterkante der Wand
const FB = 24, FH = 40;                               // ein Bild der Figuren
const HOLZ = ['#8a5a34', '#6f4526', '#a8733f'], TINTE = '#2b1a10';

/** Welches Zimmer zu welchem Ort gehört. Wo nichts steht, gibt es keine Innenansicht. */
export const ZIMMER = {
  huette: { wand: '#9c8f74', leiste: '#6d5f48', boden: '#8b6b48', muster: 'dielen' },
  haus: { wand: '#d8b98a', leiste: '#8a5a34', boden: '#a8733f', muster: 'dielen' },
  stadthaus: { wand: '#a9b795', leiste: '#5c4a30', boden: '#8a5a34', muster: 'dielen' },
  wohnblock: { wand: '#c9b8a4', leiste: '#7d6a55', boden: '#b09a78', muster: 'fliesen' },
  villa: { wand: '#e6d2c0', leiste: '#c49a4a', boden: '#e9e2d2', muster: 'fliesen' },
  bar: { wand: '#5a3328', leiste: '#3a2018', boden: '#6f4526', muster: 'dielen' },
  klub: { wand: '#33204a', leiste: '#e0489a', boden: '#241a38', muster: 'licht' },
  diner: { wand: '#e9dcc0', leiste: '#c8391f', boden: '#efe8d8', muster: 'schach' },
  restaurant: { wand: '#7a2f2a', leiste: '#c49a4a', boden: '#7b4c2b', muster: 'dielen' },
  laden: { wand: '#cfd3a0', leiste: '#6d7a4a', boden: '#d5c9b2', muster: 'fliesen' },
  kino: { wand: '#3a1c24', leiste: '#c49a4a', boden: '#5a2430', muster: 'glatt' },
  kirche: { wand: '#d9d2c2', leiste: '#9a8f78', boden: '#b8ab92', muster: 'fliesen' },
  kasino: { wand: '#1f4a3c', leiste: '#c49a4a', boden: '#7a1f2a', muster: 'raute' },
  bank: { wand: '#d9cdb0', leiste: '#8a7446', boden: '#cfc6b4', muster: 'schach' },
};
export const zimmerZu = (art) => (art === 'eckladen' ? 'laden' : Object.hasOwn(ZIMMER, art ?? '') ? art : null);

/**
 * Malt das Zimmer. `lage`: { art, nacht, voll (0 bis 1), ware (Pakete), geld, leute: ['aussehen', …] }
 * Gäste stehen immer an denselben Stellen, damit beim Neumalen nichts springt.
 */
export function innenMalen(canvas, lage, fertig = () => {}) {
  const z = ZIMMER[lage.art], c = canvas.getContext('2d');
  if (!z) return;
  if (canvas.width !== B) { canvas.width = B; canvas.height = H; }
  c.imageSmoothingEnabled = false;
  const k = (x, y, b, h, f) => { c.fillStyle = f; c.fillRect(x, y, b, h); };
  /** Kasten mit dunklem Rand und hellerer Oberkante */
  const m = (x, y, b, h, f, oben) => { k(x, y, b, h, TINTE); k(x + 1, y + 1, b - 2, h - 2, f); if (oben) k(x + 1, y + 1, b - 2, 2, oben); };
  k(0, 0, B, WAND, z.wand);
  k(0, 0, B, 3, 'rgba(0,0,0,.25)');
  boden(k, z);
  k(0, WAND - 4, B, 4, z.leiste); k(0, WAND, B, 1, TINTE);
  const plaetze = (MOEBEL[lage.art] ?? MOEBEL.wohnen)(k, m, lage) ?? [];
  const leute = (lage.leute ?? []).slice(0, plaetze.length);
  // Hinten zuerst, damit sich die Leute richtig verdecken
  leute.map((aussehen, i) => ({ aussehen, p: plaetze[i] })).sort((a, b) => a.p[1] - b.p[1]).forEach(({ aussehen, p: [x, y, blick = 0, theke = H] }) => {
    const bild = figur(aussehen, fertig);
    if (!bild) return;
    // Hinter einer Theke sieht man nur, was über sie hinausragt
    const hoch = Math.min(FH, theke - y + 37);
    if (hoch === FH) k(x - 6, y - 1, 12, 3, 'rgba(0,0,0,.28)');
    c.drawImage(bild, 6 * FB, blick * FH, FB, hoch, x - 12, y - 37, FB, hoch);
  });
  if (lage.nacht && !['klub', 'bar', 'kino'].includes(lage.art)) k(0, 0, B, H, 'rgba(24,20,60,.22)');
}

const bilder = new Map();
function figur(aussehen, fertig) {
  const a = String(aussehen ?? ''), da = bilder.get(a);
  if (da) { if (!da.fertig) da.warten?.add(fertig); return da.fertig ? da.bild : null; }
  if (bilder.size > 120) bilder.clear();
  const e = { bild: null, fertig: false, warten: new Set([fertig]) };
  bilder.set(a, e);
  if (a.startsWith('b:')) {
    try { e.bild = figurBild(a); e.fertig = !!e.bild; } catch { /* ungültiger Code: die Person fehlt im Bild */ }
    return e.fertig ? e.bild : null;
  }
  if (!/^[a-z_]+$/.test(a)) return null;
  e.bild = new Image();
  e.bild.onload = () => { e.fertig = true; for (const los of e.warten) los(); e.warten = null; };
  e.bild.src = `bilder/figuren/${a}.webp`;
  return null;
}

function boden(k, { boden: f, muster }) {
  k(0, WAND, B, H - WAND, f);
  const dunkel = 'rgba(0,0,0,.14)', hell = 'rgba(255,255,255,.16)';
  if (muster === 'dielen') for (let y = WAND + 8, r = 0; y < H; y += 9, r++) { k(0, y, B, 1, dunkel); for (let x = (r * 37) % 60; x < B; x += 60) k(x, y - 8, 1, 8, dunkel); }
  if (muster === 'fliesen') { for (let y = WAND + 11; y < H; y += 12) k(0, y, B, 1, dunkel); for (let x = 15; x < B; x += 16) k(x, WAND, 1, H - WAND, dunkel); }
  if (muster === 'schach') for (let y = 0; y < 5; y++) for (let x = 0; x < 20; x++) if ((x + y) % 2) k(x * 12, WAND + y * 10, 12, 10, 'rgba(60,40,30,.32)');
  if (muster === 'raute') for (let y = 0; y < 5; y++) for (let x = 0; x < 20; x++) if ((x + y) % 2) { k(x * 12 + 4, WAND + y * 10 + 3, 4, 4, '#c49a4a'); k(x * 12 + 5, WAND + y * 10 + 2, 2, 6, '#c49a4a'); }
  if (muster === 'licht') for (let y = 0; y < 4; y++) for (let x = 0; x < 10; x++) { k(60 + x * 12, WAND + 4 + y * 10, 11, 9, ['#e0489a', '#3fc1c9', '#6a3fb0', '#ffc443'][(x * 3 + y * 5) % 4]); k(60 + x * 12, WAND + 4 + y * 10, 11, 2, hell); }
}

// ---------- Möbel ----------

const fenster = (k, m, x, nacht, b = 26) => { m(x, 10, b, 24, nacht ? '#26324c' : '#9fd0dc'); k(x + b / 2, 11, 1, 22, TINTE); k(x + 1, 21, b - 2, 1, TINTE); if (!nacht) k(x + 3, 13, 5, 2, '#fff'); };
const lampe = (k, x, f = '#ffc443') => { k(x, 0, 1, 7, TINTE); k(x - 4, 7, 9, 4, TINTE); k(x - 3, 8, 7, 2, f); k(x - 7, 11, 15, 3, 'rgba(255,220,130,.25)'); };
const tisch = (k, m, x, y, b, tuch) => { k(x + 2, y + 8, 2, 8, TINTE); k(x + b - 4, y + 8, 2, 8, TINTE); m(x, y, b, 9, tuch ?? HOLZ[0], tuch ? '#fff' : HOLZ[2]); };
const hocker = (k, x, y, f) => { k(x + 3, y + 3, 2, 8, TINTE); k(x, y, 8, 4, TINTE); k(x + 1, y + 1, 6, 2, f); };
const flaschen = (k, x, y, n) => { for (let i = 0; i < n; i++) { const f = ['#4f7a4a', '#a8522c', '#c49a4a', '#3f6f8a', '#d9cdb0'][(i * 7) % 5]; k(x + i * 5, y - 7, 3, 7, f); k(x + i * 5 + 1, y - 9, 1, 2, f); } };
const pflanze = (k, x, y) => { k(x, y - 8, 10, 8, '#a8522c'); k(x + 1, y - 9, 8, 2, TINTE); for (const [a, b] of [[-3, -20], [3, -25], [9, -19], [0, -15], [6, -15]]) k(x + a, y + b, 5, 11, a % 2 ? '#4f7a4a' : '#6b9a5a'); };
const theke = (k, m, x, b, f, platte) => { m(x, 40, b, 24, f); k(x - 2, 38, b + 4, 4, TINTE); k(x - 1, 39, b + 2, 2, platte); for (let i = x + 12; i < x + b - 4; i += 16) k(i, 45, 1, 16, 'rgba(0,0,0,.25)'); };

function wohnen(k, m, { art, nacht, ware = 0, geld = 0 }) {
  const reich = art === 'villa', arm = art === 'huette';
  fenster(k, m, 22, nacht); fenster(k, m, reich ? 146 : 150, nacht, reich ? 40 : 26); lampe(k, 120, reich ? '#fff2d2' : '#ffc443');
  if (reich) for (const x of [66, 170, 204]) if (x !== 170) { m(x, 9, 20, 16, '#c49a4a'); k(x + 3, 12, 14, 10, x > 100 ? '#3f6f8a' : '#7a2f2a'); }
  if (!reich && !arm) { m(64, 11, 16, 13, HOLZ[0]); k(66, 13, 12, 9, '#a3b380'); }
  if (arm) { k(70, 8, 1, 14, '#6d5f48'); k(71, 21, 7, 1, '#6d5f48'); k(196, 16, 9, 1, '#6d5f48'); }
  // Teppich, Sofa, Fernseher
  k(80, 72, 80, 18, reich ? '#7a1f2a' : arm ? '#7d6a55' : '#1c5c74'); k(83, 74, 74, 14, reich ? '#a8522c' : arm ? '#8b7a62' : '#2f7a90');
  const sofa = reich ? '#d9cdb0' : arm ? '#6d5f48' : '#a8522c';
  m(20, 38, 50, 14, sofa, 'rgba(255,255,255,.25)'); m(20, 50, 50, 10, sofa); m(15, 44, 8, 18, sofa); m(67, 44, 8, 18, sofa); k(45, 51, 1, 8, TINTE);
  m(100, 42, 40, 14, HOLZ[0], HOLZ[2]); m(108, 25, 24, 18, '#3a2c22'); k(111, 28, 15, 11, nacht ? '#9fd0dc' : '#4a5a5a'); k(128, 29, 2, 2, '#ffc443'); k(112, 20, 1, 5, TINTE); k(124, 19, 1, 6, TINTE);
  if (!arm) pflanze(k, 84, 57);
  // Was wirklich hier liegt: Kisten für Ware, Bündel für Geld
  const kisten = ware < 1 ? 0 : Math.min(9, 1 + Math.floor(Math.log2(ware)));
  for (let i = 0; i < kisten; i++) { const reihe = i < 4 ? 0 : i < 7 ? 1 : 2, x = 182 + (i - [0, 4, 7][reihe]) * 14 + reihe * 7, y = 55 - reihe * 11; m(x, y, 14, 12, '#c49a66', '#dcb884'); k(x + 6, y + 1, 2, 10, '#8a5a34'); }
  const buendel = geld < 50 ? 0 : Math.min(12, Math.floor(Math.log2(geld / 25)));
  tisch(k, m, 98, 64, 44);
  for (let i = 0; i < buendel; i++) { const x = 101 + (i % 6) * 6, y = 63 - Math.floor(i / 6) * 3; k(x, y - 1, 6, 4, TINTE); k(x, y, 5, 2, '#6b9a5a'); k(x + 2, y, 1, 2, '#efe8d8'); }
  return [[82, 82, 0], [162, 80, 1], [40, 92, 0], [118, 96, 3], [200, 92, 1], [16, 84, 2], [222, 86, 1]];
}

const MOEBEL = {
  wohnen,
  bar(k, m) {
    m(112, 6, 116, 30, '#3a2018'); k(114, 20, 112, 2, HOLZ[2]); k(114, 33, 112, 2, HOLZ[2]); flaschen(k, 117, 20, 22); flaschen(k, 119, 33, 21);
    m(20, 12, 44, 14, '#241a38'); k(24, 16, 30, 2, '#ff6a8a'); k(28, 20, 28, 2, '#ffc443');
    lampe(k, 85); theke(k, m, 104, 130, HOLZ[0], HOLZ[2]);
    for (const x of [112, 138, 164, 190, 216]) hocker(k, x, 66, '#c8391f');
    tisch(k, m, 26, 62, 34); k(32, 57, 3, 6, '#ffc443'); k(32, 56, 3, 1, '#fff'); k(48, 57, 3, 6, '#ffc443');
    return [[160, 54, 0, 38], [118, 84, 3], [20, 82, 2], [170, 84, 3], [70, 80, 1], [196, 86, 3], [46, 97, 3], [94, 92, 0], [144, 88, 3], [224, 94, 1]];
  },
  klub(k, m) {
    for (const [x, f] of [[40, '#e0489a'], [80, '#3fc1c9'], [160, '#ffc443'], [200, '#e0489a']]) { k(x, 0, 3, 5, '#8a7ab0'); for (let y = 5; y < WAND; y += 2) { const b = 3 + (y - 5) / 2.4; kBlass(k, x + 1 - b / 2, y, b, f); } }
    k(119, 0, 1, 8, '#8a7ab0'); for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (Math.hypot(x - 2, y - 2) < 2.6) k(112 + x * 3, 8 + y * 3, 3, 3, (x + y) % 2 ? '#fff' : '#9fb0d8');
    m(96, 36, 48, 20, '#4a3070', '#e0489a'); for (const x of [102, 124]) { m(x, 31, 14, 6, '#1a1228'); k(x + 5, 33, 4, 2, '#d9cdb0'); }
    for (const x of [6, 206]) { m(x, 26, 28, 36, '#1a1228'); for (const y of [30, 46]) { k(x + 8, y, 12, 12, '#4a3a66'); k(x + 11, y + 3, 6, 6, '#1a1228'); } }
    return [[120, 54, 0, 36], [78, 82, 2], [104, 88, 0], [150, 84, 1], [174, 92, 1], [128, 97, 3], [60, 95, 2], [190, 80, 1], [46, 80, 2], [220, 94, 1], [22, 92, 2]];
  },
  diner(k, m, { nacht }) {
    fenster(k, m, 14, nacht, 44); m(150, 8, 74, 20, '#fffaf0'); for (const y of [13, 18, 23]) { k(155, y, 28, 1, TINTE); k(190, y, 28, 1, '#c8391f'); }
    k(70, 12, 60, 3, '#ff6a8a'); k(76, 17, 48, 2, '#3fc1c9'); theke(k, m, 110, 124, '#c8391f', '#efe8d8'); m(116, 30, 14, 9, '#b8b0a4', '#fff'); k(140, 33, 8, 5, '#fff'); k(141, 31, 6, 2, '#a8522c');
    for (const x of [122, 150, 178, 206]) hocker(k, x, 66, '#3fa0a8');
    for (const x of [10, 62]) m(x, 40, 10, 28, '#c8391f', '#ff8a6a'); tisch(k, m, 24, 56, 34, '#efe8d8'); k(32, 53, 4, 4, '#8a5a34');
    return [[170, 54, 0, 38], [18, 78, 2], [128, 84, 3], [184, 84, 3], [70, 78, 1], [96, 92, 0], [212, 86, 3], [40, 95, 3], [150, 94, 1]];
  },
  restaurant(k, m, { nacht }) {
    fenster(k, m, 104, nacht, 32); k(100, 8, 6, 30, '#c49a4a'); k(134, 8, 6, 30, '#c49a4a'); for (const x of [30, 74, 166, 210]) lampe(k, x, '#fff2d2');
    for (const x of [46, 184]) { m(x, 14, 18, 16, '#c49a4a'); k(x + 3, 17, 12, 10, '#3f6f8a'); k(x + 3, 23, 12, 4, '#a3b380'); }
    for (const [x, y] of [[20, 58], [102, 62], [184, 58]]) { tisch(k, m, x, y, 38, '#fffaf0'); k(x + 18, y - 6, 2, 7, '#fff'); k(x + 18, y - 8, 2, 2, '#ffc443'); k(x + 6, y + 3, 5, 2, '#c9c0b0'); k(x + 27, y + 3, 5, 2, '#c9c0b0'); }
    return [[88, 58, 0], [14, 80, 2], [64, 80, 1], [98, 86, 2], [148, 86, 1], [178, 80, 2], [228, 80, 1], [120, 97, 3], [40, 96, 3]];
  },
  laden(k, m) {
    for (const x of [8, 62, 176]) { m(x, 8, 50, 46, HOLZ[1]); for (const y of [20, 34, 48]) { k(x + 2, y, 46, 2, HOLZ[2]); for (let i = 0; i < 8; i++) k(x + 4 + i * 5.5 | 0, y - 8 + (i % 3), 4, 8 - (i % 3), ['#c8391f', '#ffc443', '#3f6f8a', '#4f7a4a', '#efe8d8'][(i * 3 + y + x) % 5]); } }
    m(120, 8, 48, 14, '#fffaf0'); k(126, 13, 36, 3, '#c8391f'); theke(k, m, 118, 52, '#d5c9b2', HOLZ[2]); m(150, 28, 16, 11, '#6d6a66', '#b8b0a4'); k(153, 31, 8, 3, '#a3e0a0');
    m(18, 74, 26, 12, HOLZ[0], HOLZ[2]); for (let i = 0; i < 5; i++) k(21 + i * 4, 71, 4, 4, i % 2 ? '#c8391f' : '#e08a2c');
    return [[136, 54, 0, 38], [146, 84, 3], [70, 78, 3], [196, 78, 3], [100, 92, 2], [56, 94, 1], [220, 92, 1]];
  },
  kino(k, m) {
    m(40, 4, 160, 44, '#c49a4a'); k(44, 7, 152, 38, '#d9e6ea'); k(44, 32, 152, 13, '#8aa6b4'); k(150, 12, 12, 12, '#fffaf0'); k(70, 24, 22, 10, '#5a707c'); k(76, 18, 10, 7, '#5a707c'); k(16, 0, 18, 50, '#7a1f2a'); k(206, 0, 18, 50, '#7a1f2a');
    for (const [y, x0] of [[62, 16], [80, 6]]) for (let x = x0; x < 230; x += 22) { m(x, y, 18, 14, '#a8322a', '#d05a4a'); }
    return [[47, 72, 3], [113, 72, 3], [179, 72, 3], [81, 90, 3], [147, 90, 3], [213, 90, 3], [37, 90, 3], [91, 72, 3]];
  },
  kirche(k, m) {
    for (const x of [30, 190]) { m(x, 6, 20, 40, '#5a7a9a'); for (let y = 8; y < 44; y += 6) for (let i = 0; i < 3; i++) k(x + 2 + i * 6, y, 5, 5, ['#c8391f', '#ffc443', '#3f6f8a', '#6b9a5a'][(i + y) % 4]); }
    k(117, 8, 5, 30, HOLZ[0]); k(108, 16, 23, 5, HOLZ[0]); m(94, 42, 52, 18, '#fffaf0', '#fff'); for (const x of [98, 138]) { k(x, 34, 3, 8, '#fff'); k(x, 31, 3, 3, '#ffc443'); }
    k(110, 60, 20, 40, '#a8322a');
    for (const y of [70, 86]) for (const x of [14, 138]) m(x, y, 88, 9, HOLZ[0], HOLZ[2]);
    return [[120, 66, 0], [40, 84, 3], [180, 84, 3], [70, 98, 3], [160, 98, 3], [210, 98, 3], [22, 98, 3]];
  },
  kasino(k, m) {
    for (const x of [8, 32, 56]) { m(x, 14, 20, 40, '#c8391f', '#ffc443'); k(x + 3, 22, 14, 9, '#fffaf0'); for (let i = 0; i < 3; i++) k(x + 5 + i * 4, 25, 3, 3, ['#c8391f', '#ffc443', '#4f7a4a'][(i + x) % 3]); }
    for (const x of [110, 200]) lampe(k, x, '#fff2d2'); m(130, 10, 50, 14, '#2b1a10'); k(135, 14, 40, 2, '#ffc443'); k(141, 18, 28, 2, '#ff6a8a');
    m(98, 60, 62, 20, '#8a5a34'); k(101, 62, 56, 14, '#2f7a4a'); for (const [x, f] of [[106, '#fff'], [118, '#c8391f'], [130, '#fff'], [146, '#ffc443']]) k(x, 66, 6, 4, f);
    m(184, 56, 44, 20, '#8a5a34'); k(187, 58, 38, 14, '#2f7a4a'); for (let i = 0; i < 5; i++) k(192 + i * 6, 62, 4, 6, i % 2 ? '#c8391f' : '#fff');
    return [[128, 74, 0, 60], [22, 78, 3], [206, 70, 0, 56], [92, 84, 2], [168, 84, 1], [66, 80, 3], [120, 98, 3], [206, 95, 3], [146, 97, 3]];
  },
  bank(k, m) {
    for (const x of [6, 78, 154, 226]) { m(x, 4, 10, 50, '#efe8d8', '#fff'); }
    m(98, 8, 44, 40, '#8a9094', '#c9d0d4'); m(110, 17, 20, 20, '#6d7478'); k(119, 14, 2, 26, TINTE); k(107, 26, 26, 2, TINTE); k(118, 25, 4, 4, '#ffc443');
    for (const x of [22, 170]) { theke(k, m, x, 50, HOLZ[0], '#efe8d8'); for (let i = 0; i < 50; i += 6) k(x + i, 18, 1, 20, '#8a7446'); k(x - 1, 17, 52, 2, '#8a7446'); }
    return [[46, 54, 0, 38], [52, 86, 3], [194, 54, 0, 38], [190, 86, 3], [104, 90, 2], [140, 84, 1]];
  },
};
for (const a of ['huette', 'haus', 'stadthaus', 'wohnblock', 'villa']) MOEBEL[a] = wohnen;

function kBlass(k, x, y, b, f) { k(Math.round(x), y, Math.round(b), 2, `${f}55`); }
