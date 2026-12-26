// Zeichnet die Welt als Pixelkunst: Boden in Kacheln, Objekte und Figuren nach Tiefe, Licht, Effekte, Kamera.
// Alles entsteht in Kunstpixeln (1 = 2 Weltpixel) auf einer kleinen Leinwand und wird ganzzahlig vergrößert; nur Schrift ist fein.
import { FELD, KARTEN, GEBAEUDE, untergrund, viertelBei, streuwert, rauschen, ampelPhase } from '../stadt/welt.js';
import { zeitspanne } from '../regeln/werte.js';

const KACHEL = 240, FEIN = 0.5;
const TAU = Math.PI * 2;
const klemme = (w, a, b) => Math.max(a, Math.min(b, w));
const mische = (a, b, t) => a + (b - a) * t;
const kunst = (w) => Math.round(w * FEIN);

// Aus kunst/palette.json
const PALETTE = {
  umriss: ['#1d1520', '#2f2230', '#46323a'],
  asphalt: ['#3a3740', '#4d4950', '#625d60', '#7a7370'],
  beton: ['#8c8279', '#a99c8c', '#c6b79f', '#e0d2b6'],
  erde: ['#5a3b2c', '#7d5438', '#a3734a', '#c79a64', '#e2bf86'],
  gras: ['#26392d', '#375237', '#527042', '#75904d', '#9dae5d', '#c4c376'],
  laub: ['#17302f', '#22503d', '#33714a', '#569552', '#8cb95a'],
  holz: ['#3d2423', '#5f382c', '#875338', '#b27a4b', '#d6a86c'],
  schindel: ['#2b2933', '#41404b', '#5a5a63', '#787879', '#4a332f', '#6b4a3e'],
  ziegel: ['#5a2226', '#86352c', '#b65236', '#d97c4a', '#efab6c'],
  wand: ['#f2e4c4', '#d9c49c', '#8fa088', '#6c7f70', '#7d97a3', '#5a7083', '#c9997f', '#a8705f', '#cfa655'],
  wasser: ['#173247', '#20536a', '#317c8a', '#5cabab', '#a4d8c4'],
  haut: ['#4a2a24', '#6e4030', '#95593d', '#bd7f56', '#dda878', '#f3cfa2'],
  stoff: ['#f3ead6', '#b9b2a8', '#6d6a75', '#2c3350', '#3e5788', '#6f92b8', '#7a2733', '#b63a3b', '#df6b52', '#2f5d50', '#6f8f55', '#5c3566', '#93588c', '#d9a441'],
  licht: ['#fff3c4', '#ffd977', '#ffac4a', '#ff5e6c', '#ff8ad0', '#5fe0d8'],
};
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const zahl32 = ([r, g, b]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
// Dieselben Farben als 32-Bit-Zahlen für den Bildspeicher
const F = Object.fromEntries(Object.entries(PALETTE).map(([n, l]) => [n, l.map((h) => zahl32(rgb(h)))]));

function leinwand(b, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function zufallsfolge(saat) {
  let i = 0;
  return () => streuwert(++i, saat, 91);
}

// ---------- Alles auf Raster und Palette bringen ----------

const palettenfarben = Object.values(PALETTE).flat().map(rgb), naechste = new Uint32Array(32768);
function palettenfarbe(r, g, b) {
  const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
  if (!naechste[k]) {
    let beste = 1e9, wahl = null;
    for (const f of palettenfarben) { const d = 3 * (r - f[0]) ** 2 + 5 * (g - f[1]) ** 2 + 2 * (b - f[2]) ** 2; if (d < beste) { beste = d; wahl = f; } }
    naechste[k] = zahl32(wahl);
  }
  return naechste[k];
}

// Bild beliebiger Auflösung auf b x h Kunstpixel bringen, harte Kanten, nur Palettenfarben
function verpixele(bild, x, y, w, h, b, hoch) {
  const c = leinwand(b, hoch), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(bild, x, y, w, h, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), p = new Uint32Array(d.data.buffer), q = d.data;
  for (let i = 0; i < p.length; i++) {
    const a = q[i * 4 + 3];
    // Durchscheinende Schatten bleiben eine Fläche, alles andere wird deckend
    p[i] = a < 40 ? 0 : a < 130 ? (F.umriss[0] & 0xffffff) | (89 << 24) : palettenfarbe(q[i * 4], q[i * 4 + 1], q[i * 4 + 2]);
  }
  g.putImageData(d, 0, 0);
  return c;
}

// Mit gewohnten Zeichenbefehlen in Weltpixeln malen und danach rastern
function gerastert(b, h, malen) {
  const c = leinwand(b * 2, h * 2), g = c.getContext('2d');
  g.scale(2, 2); g.lineJoin = g.lineCap = 'round';
  malen(g);
  return verpixele(c, 0, 0, c.width, c.height, b * FEIN, h * FEIN);
}

// Linie aus ganzen Kunstpixeln
function linie(g, x0, y0, x1, y1, dick = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), flach = Math.abs(x1 - x0) >= Math.abs(y1 - y0), o = dick >> 1;
  for (let i = 0; i <= n;) {
    const x = Math.round(mische(x0, x1, n ? i / n : 0)), y = Math.round(mische(y0, y1, n ? i / n : 0));
    let k = i;
    while (k < n && (flach ? Math.round(mische(y0, y1, (k + 1) / n)) === y : Math.round(mische(x0, x1, (k + 1) / n)) === x)) k++;
    const l = k - i + 1;
    if (flach) g.fillRect(x1 >= x0 ? x : x - l + 1, y - o, l, dick); else g.fillRect(x - o, y1 >= y0 ? y : y - l + 1, dick, l);
    i = k + 1;
  }
}

const formen = new Map();
// Ellipse in Kunstpixeln; dick = 0 füllt, phase lässt den Ring als laufende Striche erscheinen
// Wer auslädt, sieht aus wie ein Hafenarbeiter; dazu ein paar andere, damit nicht alle gleich sind
const TRAEGER = ['arbeiter_a', 'laeufer_a', 'arbeiter_a', 'dealer_b'], TRAGETEMPO = 125;
const punktAuf = (weg, s) => {
  for (let i = 1; i < weg.length; i++) {
    const [ax, ay] = weg[i - 1], [bx, by] = weg[i], l = Math.hypot(bx - ax, by - ay);
    if (s <= l || i === weg.length - 1) { const u = l ? klemme(s / l, 0, 1) : 1; return { x: ax + (bx - ax) * u, y: ay + (by - ay) * u, dx: bx - ax, dy: by - ay }; }
    s -= l;
  }
};
/** Motoryacht, von der Seite, Bug rechts. */
function yachtbild() {
  const b = 118, h = 56, c = leinwand(b, h), g = c.getContext('2d'), U = PALETTE.umriss[0];
  const r = (f, x, y, w, t) => { g.fillStyle = f; g.fillRect(x, y, w, t); };
  for (let i = 0; i < 17; i++) { const ein = Math.round(i * 0.35), bug = Math.round((16 - i) ** 1.25 * 0.62); r(U, 3 + ein, 34 + i, 80 + bug - ein, 1); r(i < 3 ? '#fffaf0' : i < 10 ? '#f2e9d8' : i < 13 ? '#c23b32' : '#22405a', 4 + ein, 34 + i, 78 + bug - ein, 1); }
  r('#d9c7a6', 6, 32, 92, 2); r(U, 3, 33, 1, 3); r(U, 5, 31, 96, 1);
  r(U, 22, 17, 56, 15); r('#fffaf0', 23, 18, 54, 13); r('#d8cfbd', 23, 28, 54, 3);
  for (let x = 27; x < 72; x += 9) { r('#1d3c52', x, 21, 7, 5); r('#5cabab', x, 21, 7, 1); r('#a4d8c4', x + 1, 22, 2, 1); }
  r(U, 32, 6, 32, 12); r('#fffaf0', 33, 7, 30, 10); r('#1d3c52', 50, 9, 12, 5); r('#5cabab', 50, 9, 12, 1); r('#d8cfbd', 33, 15, 30, 2);
  r(U, 40, 0, 2, 7); r('#c23b32', 42, 1, 6, 3); r(U, 28, 5, 40, 2); r('#e0a640', 29, 5, 38, 1);
  for (let x = 82; x < 106; x += 5) { r('#8a96a0', x, 26 + (x > 98 ? 1 : 0), 1, 6); } r('#b9c4cc', 80, 26, 24, 1);
  r(PALETTE.holz[3], 6, 29, 14, 3); r(PALETTE.holz[1], 8, 26, 5, 3);
  return c;
}
// Wo die Halle neben ihrem Steg steht, dort liegt sonst kein Boot
const STEGPLATZ = [['bootssteg', -134, -34], ['bootssteg_2', 134, 10], ['bootssteg_3', -134, -60]];
/** Kleine Lagerhalle auf Pfählen im Wasser. Ohne Halle: leere Plattform mit Schild. */
function hallenbild(halle) {
  const b = 84, h = 74, c = leinwand(b, h), g = c.getContext('2d'), U = PALETTE.umriss[0], H = PALETTE.holz, Z = PALETTE.ziegel, W = PALETTE.schindel;
  const r = (f, x, y, w, t) => { g.fillStyle = f; g.fillRect(x, y, w, t); };
  for (const x of [5, 24, 43, 62, 75]) { r(U, x - 1, 60, 6, 13); r(H[1], x, 60, 4, 12); r(H[2], x, 60, 1, 12); }   // Pfähle
  r(U, 0, 44, b, 19); r(H[3], 1, 45, b - 2, 13); r(H[1], 1, 58, b - 2, 4);
  for (let y = 48; y < 58; y += 3) r(H[2], 1, y, b - 2, 1);
  for (let i = 0; i < 12; i++) r(H[2], 4 + ((i * 23) % 76), 45 + (i % 4) * 3, 1, 3);
  if (!halle) {
    r(U, 39, 26, 5, 24); r(H[2], 40, 26, 3, 23);
    r(U, 25, 12, 34, 18); r('#f2e4c4', 26, 13, 32, 16); r('#d9c49c', 26, 27, 32, 2);
    r(U, 34, 20, 16, 7); r('#317c8a', 35, 21, 14, 5); r(U, 32, 17, 20, 4); r(Z[2], 33, 18, 18, 2); r(H[1], 40, 22, 4, 4);
    return c;
  }
  r(U, 7, 16, 70, 38); r('#7d97a3', 8, 17, 68, 36);                                  // Wellblechwand
  for (let x = 10; x < 76; x += 4) { r('#5a7083', x, 17, 1, 36); r('#a4bac2', x + 1, 17, 1, 36); }
  r('#46323a', 8, 24, 68, 2);
  r(U, 3, 4, 78, 21); r(Z[2], 4, 5, 76, 17); r(Z[1], 4, 19, 76, 4); r(Z[3], 4, 5, 76, 2);        // Dach
  for (let x = 7; x < 80; x += 5) { r(Z[1], x, 6, 1, 16); r(Z[3], x + 1, 7, 1, 12); }
  r(W[2], 58, 9, 9, 7); r(W[3], 59, 10, 7, 2);
  r(U, 24, 29, 36, 25); r(H[1], 25, 30, 34, 23); r(H[2], 26, 31, 15, 22); r(H[2], 43, 31, 15, 22);  // Tor
  for (const x of [26, 43]) for (let i = 0; i < 15; i++) r(H[3], x + i, 31 + Math.round(i * 1.4), 1, 2);
  r(U, 41, 30, 2, 23); r('#cfa655', 39, 42, 1, 3); r('#cfa655', 44, 42, 1, 3);
  r(U, 11, 31, 9, 8); r('#efc56a', 12, 32, 7, 6); r(U, 15, 32, 1, 6);                              // Fenster
  r(U, 64, 40, 12, 13); r(H[3], 65, 41, 10, 11); r(H[1], 65, 46, 10, 1); r(H[4], 65, 41, 10, 1);   // Kiste
  return c;
}

function ellipse(rx, ry, farbe, dick = 0, phase = -1) {
  const k = `${rx}|${ry}|${farbe}|${dick}|${phase}`;
  if (!formen.has(k)) {
    if (formen.size > 400) formen.clear();
    const c = leinwand(rx * 2 + 1, ry * 2 + 1), g = c.getContext('2d');
    g.fillStyle = farbe;
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      const drin = (a, b) => a > 0 && b > 0 && (x / (a + 0.3)) ** 2 + (y / (b + 0.3)) ** 2 <= 1;
      if (!drin(rx, ry) || (dick && drin(rx - dick, ry - dick))) continue;
      if (phase >= 0 && Math.floor(((Math.atan2(y / ry, x / rx) / TAU) * 32 + phase + 32)) % 4 < 1.5) continue;
      g.fillRect(x + rx, y + ry, 1, 1);
    }
    formen.set(k, c);
  }
  return formen.get(k);
}
const mittig = (g, c, x, y) => g.drawImage(c, x - (c.width >> 1), y - (c.height >> 1));

// ---------- Umrisse: aus Feldern werden weiche Linien ----------

// Geschlossene Ränder aller Zellen, für die drin(x, y) gilt; außerhalb der Karte zählt die nächste Zelle
function raender(B, H, zelle, drin) {
  const P = zelle < FELD ? 10 : 3, W = B + 2 * P, an = new Uint8Array(W * (H + 2 * P));
  for (let y = 1; y < H + 2 * P - 1; y++) for (let x = 1; x < W - 1; x++) an[y * W + x] = drin(klemme(x - P, 0, B - 1), klemme(y - P, 0, H - 1)) ? 1 : 0;
  // Je Ecke bis zu zwei abgehende Kanten, Richtung 0..3 = rechts, unten, links, oben
  const kanten = new Uint8Array(an.length), D = [1, W, -1, -W];
  for (let i = W; i < an.length - W; i++) {
    if (!an[i]) continue;
    if (!an[i - W]) kanten[i] |= 1;
    if (!an[i + 1]) kanten[i + 1] |= 2;
    if (!an[i + W]) kanten[i + 1 + W] |= 4;
    if (!an[i - 1]) kanten[i + W] |= 8;
  }
  const ringe = [];
  for (let s = 0; s < kanten.length; s++) {
    while (kanten[s]) {
      const ring = [];
      let i = s, r = [0, 1, 2, 3].find((k) => kanten[s] & (1 << k));
      do {
        // An Ecken, wo sich zwei Flächen nur berühren, rechts abbiegen: So bleiben die Ringe getrennt
        r = [r + 1, r, r + 3].map((k) => k & 3).find((k) => kanten[i] & (1 << k));
        if (r === undefined) break;
        kanten[i] &= ~(1 << r);
        ring.push([((i % W) - P) * zelle, (Math.floor(i / W) - P) * zelle]);
        i += D[r];
      } while (i !== s);
      ringe.push(ring);
    }
  }
  return ringe;
}

// Gleitender Mittelwert macht aus Treppen Kurven, das Rauschen macht sie unregelmäßig
function glaette(ring, unruhe) {
  const n = ring.length, w = Math.min(4, n >> 3);
  return ring.map((_, i) => {
    let x = 0, y = 0;
    for (let k = -w; k <= w; k++) { const p = ring[(i + k + n) % n]; x += p[0]; y += p[1]; }
    x /= 2 * w + 1; y /= 2 * w + 1;
    return [x + (rauschen(x / 26, y / 26, 31) - 0.5) * unruhe, y + (rauschen(x / 26, y / 26, 57) - 0.5) * unruhe];
  });
}

function pfadAus(ringe) {
  const p = new Path2D();
  for (const r of ringe) {
    r.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
  }
  return p;
}

// Leicht gerundete Ecken für gebaute Flächen
function eckigerPfad(ringe, radius) {
  const p = new Path2D();
  for (const roh of ringe) {
    const r = roh.filter((b, i) => { const a = roh.at(i - 1), c = roh[(i + 1) % roh.length]; return (a[0] - b[0]) * (c[1] - b[1]) !== (a[1] - b[1]) * (c[0] - b[0]); });
    r.forEach((b, i) => {
      const a = r.at(i - 1), c = r[(i + 1) % r.length];
      if (!i) p.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      p.arcTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2, radius);
      p.lineTo((b[0] + c[0]) / 2, (b[1] + c[1]) / 2);
    });
    p.closePath();
  }
  return p;
}

// ---------- Texturen: 128 x 128 Kunstpixel, nahtlos ----------

const T = 128, M = T - 1;
const korn = Uint8Array.from({ length: T * T }, (_, i) => Math.floor(streuwert(i % T, Math.floor(i / T), 17) * 256));

function textur(grund, malen) {
  const t = new Uint32Array(T * T).fill(grund), z = zufallsfolge(grund % 9973);
  malen((x, y, f) => { t[((Math.floor(y) & M) * T) + (Math.floor(x) & M)] = f; }, z, t);
  return t;
}

// Grasbüschel: kurze Halme, die unten zusammenlaufen
function bueschel(p, x, y, z, dunkel, hell, gross = 1) {
  const n = 2 + Math.floor(z() * 2 * gross) + gross;
  for (let i = 0; i < n; i++) {
    const hx = x + i * 2 - n + 1, l = 2 + Math.floor(z() * 2) + gross - 1, neigt = i < n / 2 ? -1 : 1;
    for (let k = 0; k < l; k++) p(hx + (k === l - 1 ? neigt : 0), y - k, k === l - 1 ? hell : dunkel);
  }
}

const wiese = (grund, dunkel, hell, n) => textur(grund, (p, z) => {
  for (let i = 0; i < n; i++) { const x = z() * T, y = z() * T; if (z() < 0.62) bueschel(p, x, y, z, dunkel, z() < 0.4 ? hell : dunkel); else for (let k = 0; k < 3; k++) p(x + k * 2 * z(), y - (k & 1), hell); }
});

// Steine als Zellen mit Fuge, Licht oben links
function zellstein(cw, ch, versatz, toene, fuge, licht) {
  const nx = Math.round(T / cw), ny = Math.round(T / ch);
  const mitte = (i, j) => { const a = ((i % nx) + nx) % nx, b = ((j % ny) + ny) % ny; return [((i + 0.5 + (j & 1 ? versatz : 0) + (streuwert(a, b, 21) - 0.5) * 0.34) * T) / nx, ((j + 0.5 + (streuwert(a, b, 22) - 0.5) * 0.34) * T) / ny, a, b]; };
  const zelle = (x, y) => {
    const cj = Math.floor((y * ny) / T), ci = Math.floor((x * nx) / T); let a = 1e9, b = 1e9, w = null;
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 2; i <= ci + 1; i++) {
      const m = mitte(i, j), d = Math.max(Math.abs(x + 0.5 - m[0]) / cw, Math.abs(y + 0.5 - m[1]) / ch) * 0.6 + Math.hypot((x + 0.5 - m[0]) / cw, (y + 0.5 - m[1]) / ch) * 0.4;
      if (d < a) { b = a; a = d; w = m; } else if (d < b) b = d;
    }
    return { fuge: b - a < 0.11, w };
  };
  return textur(fuge, (p) => {
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const c = zelle(x, y);
      if (c.fuge) continue;
      const n = streuwert(c.w[2], c.w[3], 23), oben = zelle(x, y - 1).fuge || zelle(x - 1, y).fuge;
      p(x, y, oben && n > 0.35 ? licht : toene[Math.floor(n * toene.length)]);
    }
  });
}

function baueTexturen() {
  const { gras: G, erde: E, beton: B, asphalt: A, laub: L, holz: H, wasser: W } = F;
  const t = {
    gras: [wiese(G[2], G[1], G[3], 130), wiese(G[3], G[2], G[4], 120), wiese(G[4], G[3], G[5], 120), wiese(G[5], G[4], E[4], 110)],
    wald: textur(G[1], (p, z) => { for (let i = 0; i < 170; i++) bueschel(p, z() * T, z() * T, z, z() < 0.5 ? G[0] : G[2], z() < 0.3 ? G[3] : G[2], 2); }),
    sumpf: textur(G[2], (p, z) => {
      for (let i = 0; i < 26; i++) { const x = z() * T, y = z() * T, r = 4 + z() * 7; for (let b = -r; b < r; b++) for (let a = -r * 1.6; a < r * 1.6; a++) if ((a / 1.6) ** 2 + b * b < r * r * (0.7 + z() * 0.3)) p(x + a, y + b, b < -r * 0.5 ? E[0] : E[1]); }
      for (let i = 0; i < 120; i++) bueschel(p, z() * T, z() * T, z, G[1], G[4], 2);
    }),
    sand: textur(E[4], (p, z) => {
      for (let i = 0; i < 42; i++) { const x = z() * T, y = z() * T, l = 6 + z() * 12; for (let k = 0; k < l; k++) { const b = Math.round(Math.sin((k / l) * Math.PI) * 2); p(x + k, y - b, E[3]); if (k > 2 && k < l - 2) p(x + k, y - b + 1, F.wand[0]); } }
      for (let i = 0; i < 120; i++) p(z() * T, z() * T, z() < 0.5 ? E[3] : F.wand[0]);
    }),
    erde: textur(E[3], (p, z) => {
      for (let i = 0; i < 34; i++) { const x = z() * T, y = z() * T, l = 3 + z() * 7; for (let k = 0; k < l; k++) { p(x + k, y, E[2]); if (k > 1 && k < l - 1) p(x + k, y + 1, E[2]); } }
      for (let i = 0; i < 60; i++) { const x = z() * T, y = z() * T; p(x, y, B[2]); p(x + 1, y, B[2]); p(x, y + 1, E[1]); p(x + 1, y + 1, E[1]); }
      for (let i = 0; i < 90; i++) p(z() * T, z() * T, E[4]);
    }),
    fels: zellstein(16, 13, 0.4, [B[1], B[0], B[1], F.schindel[3]], F.schindel[2], B[2]),
    pflaster: zellstein(9.14, 8, 0.5, [B[1], B[1], B[2], E[3], B[1], B[0]], F.schindel[5], B[2]),
    teich: textur(L[1], (p, z) => { for (let i = 0; i < 40; i++) { const x = z() * T, y = z() * T, l = 3 + z() * 6; for (let k = 0; k < l; k++) p(x + k, y, z() < 0.2 ? L[2] : L[0]); } }),
    becken: textur(W[3], (p, z) => { for (let i = 0; i < 90; i++) { const x = z() * T, y = z() * T; for (let k = 0; k < 4; k++) p(x + k, y - (k === 1 || k === 2 ? 1 : 0), W[4]); } }),
  };
  const belag = (grund, dunkel, hell) => textur(grund, (p, z) => { for (let i = 0; i < 260; i++) p(z() * T, z() * T, z() < 0.55 ? dunkel : hell); for (let i = 0; i < 7; i++) { const x = z() * T, y = z() * T, l = 5 + z() * 9; for (let k = 0; k < l; k++) p(x + k, y + Math.floor(z() * 2), dunkel); } });
  t.asphalt = [belag(A[3], A[2], B[0]), belag(A[3], A[2], B[0]), belag(A[2], A[1], A[3]), belag(A[1], A[0], A[2])];
  t.gehweg = belag(B[2], B[1], B[3]); t.beton = belag(B[1], B[0], B[2]);
  // Offenes Wasser: vier Bilder, in denen kurze Wellen wandern
  t.wasser = [0, 1, 2, 3].map((n) => {
    const c = leinwand(T, T), g = c.getContext('2d'), d = g.createImageData(T, T), z = zufallsfolge(77), p = new Uint32Array(d.data.buffer).fill(W[1]), setze = (x, y, f) => { p[(Math.floor(y) & M) * T + (Math.floor(x) & M)] = f; };
    for (let i = 0; i < 74; i++) {
      const x = z() * T + [0, 1, 2, 1][(n + i) & 3], y = z() * T, l = 4 + z() * 8, hell = i % 5 === 0;
      for (let k = 0; k < l; k++) { const auf = k > l * 0.3 && k < l * 0.7 ? 1 : 0; setze(x + k, y - auf, hell && ((n + i) & 3) < 2 && auf ? W[3] : W[2]); if (hell) setze(x + k, y - auf + 1, W[0]); }
    }
    g.putImageData(d, 0, 0);
    return c;
  });
  return t;
}

// Kleinkram als Pixelbildchen; jedes Zeichen ist eine Farbe
const KRAM = (() => {
  const farben = { d: F.gras[1], g: F.gras[2], h: F.gras[3], l: F.gras[4], w: F.stoff[0], y: F.licht[1], o: F.ziegel[3], r: F.stoff[7], v: F.stoff[12], s: F.beton[2], S: F.beton[0], k: F.umriss[2], b: F.erde[1], B: F.erde[0], R: F.haut[5], t: F.stoff[1] };
  const bild = (...z) => ({ b: z[0].length, h: z.length, p: z.flatMap((r, y) => [...r].map((c, x) => [x, y, farben[c]]).filter((q) => q[2])) });
  return {
    bueschel: [bild('..l..l.', 'h.h.h..', '.hghg.h', '..gggg.'), bild('.l...', 'h.l.h', '.ghg.', '..g..'), bild('l...l..', '.h.h..l', '.hghgh.', '..ggg..')],
    wald: [bild('..h...h', 'h.g.g.g', '.ggdgg.', '..dddd.'), bild('.h..h', 'gg.g.', '.dgdg', '..dd.')],
    blumen: ['w', 'y', 'o', 'v', 'r'].map((f) => bild(`.${f}....`, `${f}y${f}.${f}.`, `.${f}.${f}y${f}`, '.g..g.', '..gg..')),
    kiesel: [bild('.ss.', 'ssSS', '.SS.'), bild('ss.', 'SS.', '..s')],
    muschel: [bild('.R.', 'RwR', 'ooo'), bild('w.w', '.o.', 'w.w'), bild('.ww', 'wRR')],
    muell: [bild('ww.', 'wtt'), bild('.r', 'rt'), bild('yy', 'k.')],
    schilf: [bild('.b....', '.b..b.', '.h..b.', 'lh.lh.', '.hghg.', '..gg..'), bild('..b..', 'l.h.l', '.hhg.', '..g..')],
    rose: [bild('.hhh.', 'hllhh', 'hhRhg', '.ggg.'), bild('.hh.', 'hlhg', '.gg.')],
  };
})();
const ZIFFERN = { B: '110101110101110', U: '101101101101111', S: '111100111001111', 0: '111101101101111', 9: '111101111001111', 2: '111001111100111', 7: '111001010010010' };
const schriftpunkt = (text, x, y) => { const i = Math.floor(x / 4), c = ZIFFERN[text[i]]; return !!c && x >= 0 && x - i * 4 < 3 && y >= 0 && y < 5 && c[Math.floor(y) * 3 + Math.floor(x - i * 4)] === '1'; };

// ---------- Ackerbau: Beet als Unterlage, darüber je Pflanzenreihe ein Streifen ----------

const reihen = (h) => { const n = Math.floor(h / 32); return Array.from({ length: n }, (_, i) => ((i + 0.72) * h) / n); };
const FELDZUSTAND = { brach: 'brach', leer: 'brach', bestellt: 'bestellt', gesaet: 'bestellt', waechst: 'waechst', 'wächst': 'waechst', reif: 'reif', verbrannt: 'verbrannt', abgebrannt: 'verbrannt' };

function halme(g, z, n, breit, hoch, farben) {
  g.lineWidth = 2;
  for (let i = 0; i < n; i++) { const x = (z() - 0.5) * breit; g.strokeStyle = farben[Math.floor(z() * farben.length)]; g.beginPath(); g.moveTo(x, 0); g.lineTo(x * 1.6, -hoch * (0.7 + z() * 0.5)); g.stroke(); }
}

function beetbild(b, h, art) {
  return gerastert(b + 16, h + 16, (g) => {
  const z = zufallsfolge(b * 7 + h + art.length);
  const tot = art === 'verbrannt', [rand, erde, dunkel, hell] = tot ? ['#4a3c33', '#3b3231', '#292324', '#5b504c'] : art === 'brach' ? ['#8d7044', '#a5824f', '#876639', '#bd9a63'] : ['#6d4a2b', '#82572f', '#5f3d21', '#a0713f'];
  g.translate(8, 8);
  // Ausgefranster Rand
  g.fillStyle = rand; g.beginPath();
  const n = 2 * Math.round((b + h) / 14);
  for (let i = 0; i < n; i++) {
    const u = (i / n) * 2 * (b + h), a = 2 + z() * 4;
    const [x, y] = u < b ? [u, -a] : u < b + h ? [b + a, u - b] : u < 2 * b + h ? [2 * b + h - u, h + a] : [-a, 2 * (b + h) - u];
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.closePath(); g.fill();
  g.fillStyle = erde; g.beginPath(); g.roundRect(1, 1, b - 2, h - 2, 9); g.fill(); g.save(); g.clip();
  for (const y of reihen(h)) {
    // Damm mit Licht oben und Furche darunter
    for (const [dy, dick, farbe, a] of [[11, 9, dunkel, 0.75], [0, 15, hell, 0.5], [-4, 5, '#fff0cc', tot ? 0.05 : 0.16]]) {
      g.globalAlpha = a; g.strokeStyle = farbe; g.lineWidth = dick; g.beginPath();
      for (let x = -8; x <= b + 8; x += 12) { const w = y + dy + (rauschen(x / 30, y + dy, 9) - 0.5) * 5; if (x < 0) g.moveTo(x, w); else g.lineTo(x, w); }
      g.stroke();
    }
  }
  for (let i = 0; i < (b * h) / 260; i++) { g.globalAlpha = 0.35; g.fillStyle = z() < 0.5 ? dunkel : hell; g.beginPath(); g.ellipse(z() * b, z() * h, 1 + z() * 2.4, 0.8 + z() * 1.4, 0, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
  if (tot) for (let i = 0; i < 26; i++) { g.globalAlpha = 0.3; g.fillStyle = i % 2 ? '#151214' : '#8b8380'; g.beginPath(); g.ellipse(z() * b, z() * h, 8 + z() * 22, 4 + z() * 9, 0, 0, TAU); g.fill(); }
  g.restore();
  });
}

// Stufe 0 Keimling … 4 reif, 5 Unkraut auf der Brache, 6 verkohlt
function pflanzenstreifen(b, stufe, saat) {
  const H = 52, z = zufallsfolge(900 + stufe * 31 + saat);
  return gerastert(b, H, (g) => {
  const abstand = [16, 18, 22, 25, 25, 34, 30][stufe], mass = [0.2, 0.42, 0.68, 0.95, 1, 0.4, 0.6][stufe];
  const anzahl = Math.floor((b - 32) / abstand);
  for (let i = 0; i <= anzahl; i++) {
    const x = 16 + (i * (b - 32)) / anzahl;
    if (stufe >= 5 && z() < 0.45) continue;
    const px = x + (z() - 0.5) * 5, py = H - 7 + (z() - 0.5) * 3, r = 15 * mass * (0.88 + z() * 0.24);
    if (stufe === 6) {
      g.strokeStyle = '#1d1819'; g.lineWidth = 2.4; g.lineCap = 'round';
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(px, py); g.lineTo(px + (z() - 0.5) * 16, py - 7 - z() * 11); g.stroke(); }
      continue;
    }
    g.fillStyle = 'rgba(38,24,12,.34)'; g.beginPath(); g.ellipse(px + r * 0.3, py + 1, r * 1.1, r * 0.36 + 1, 0, 0, TAU); g.fill();
    if (stufe === 0 || stufe === 5) { g.save(); g.translate(px, py); halme(g, z, stufe ? 7 : 4, stufe ? 13 : 7, stufe ? 11 : 6, stufe ? ['#7d9447', '#96a855', '#b0b864'] : ['#6fae45', '#94cb58', '#bfe67c']); g.restore(); continue; }
    // Busch aus Blättern: außen dunkel, zur Lichtseite links oben hell
    const farben = [['#2c6a34', '#3f8a3d', '#5cab48', '#86cc5c'], ['#286132', '#37803a', '#54a245', '#7dc455']][saat % 2];
    const blaetter = Math.round(12 + mass * 24);
    g.fillStyle = farben[0]; g.beginPath(); g.ellipse(px, py - r * 0.8, r * 0.92, r * 0.86, 0, 0, TAU); g.fill();
    for (let k = 0; k < blaetter; k++) {
      const t = k / blaetter, a = z() * TAU, w = Math.sqrt(z()) * (1 - t * 0.42);
      const bx = px + Math.cos(a) * r * w - t * r * 0.18, by = py - r * 0.86 + Math.sin(a) * r * 0.86 * w - t * r * 0.32;
      g.save(); g.translate(bx, by); g.rotate(a + (z() - 0.5));
      g.fillStyle = farben[Math.min(3, Math.floor(t * 3 + z() * 1.2))]; g.beginPath(); g.ellipse(0, 0, 4.6 * (0.6 + mass * 0.5), 2.4 * (0.6 + mass * 0.5), 0, 0, TAU); g.fill();
      g.restore();
    }
    // Reif erkennt man von Weitem an hellen Tupfen
    if (stufe === 4) for (let k = 0; k < 7; k++) {
      const a = z() * TAU, w = Math.sqrt(z()) * 0.8, bx = px + Math.cos(a) * r * w, by = py - r * 0.95 + Math.sin(a) * r * 0.75 * w;
      g.fillStyle = '#b8842a'; g.beginPath(); g.arc(bx + 0.4, by + 0.6, 2.3, 0, TAU); g.fill();
      g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(bx, by, 1.9, 0, TAU); g.fill();
    }
  }
  });
}


// Kleines Holzschild; ohne Farbe steht das Haus zum Verkauf
function haustafel(farbe) {
  const c = leinwand(21, 24), g = c.getContext('2d'), P = PALETTE, r = (f, x, y, b, h) => { g.fillStyle = f; g.fillRect(x, y, b, h); };
  r(P.umriss[0], 3, 1, 3, 23); r(P.holz[3], 4, 2, 1, 21);
  if (farbe) {
    r(P.umriss[0], 6, 2, 14, 10); r(farbe, 7, 3, 12, 8); r('rgba(255,255,255,.35)', 7, 3, 12, 2);
    for (const [x, y, b, h] of [[12, 5, 2, 1], [11, 6, 4, 1], [10, 7, 6, 1], [11, 8, 1, 2], [14, 8, 1, 2]]) r('#fff6e2', x, y, b, h);
  } else {
    r(P.umriss[0], 3, 2, 17, 13); r('#fff6e2', 4, 3, 15, 11); r(P.stoff[0], 4, 3, 15, 3);
    // Haus und Dollarzeichen
    for (const [x, y, b, h] of [[7, 7, 1, 1], [6, 8, 3, 1], [5, 9, 5, 1], [6, 10, 1, 3], [8, 10, 1, 3]]) r(P.umriss[1], x, y, b, h);
    for (const [x, y, b, h] of [[14, 7, 1, 7], [13, 8, 4, 1], [13, 9, 1, 1], [13, 10, 4, 1], [16, 11, 1, 1], [13, 12, 4, 1]]) r('#3f8a3d', x, y, b, h);
  }
  return c;
}

// ---------- Boden einer Karte ----------

const RAND = 16, N = KACHEL + 2 * RAND;
const A_GRAS = 1, A_WALD = 2, A_SUMPF = 3, A_FELS = 4, A_SAND = 5, A_ERDE = 6, A_WASSER = 7, A_TEICH = 8, A_WEG = 9, A_STEIN = 10, A_PLATZ = 11, A_BETON = 12, A_GEHWEG = 13, A_ASPHALT = 14, A_ROLLFELD = 15, A_BECKEN = 16, A_GLEIS = 17, A_BANKETT = 18, A_UFER = 19;
const gruen = (a) => a <= A_SUMPF;

// Geraden zusammenfassen und mitzählen, wie weit der Weg schon ist
function strecke(punkte) {
  const teile = [];
  let i = 0, weit = 0;
  while (i < punkte.length - 1) {
    const a = punkte[i];
    let j = i + 1;
    while (j + 1 < punkte.length) {
      const c = punkte[j + 1], l = Math.hypot(c.x - a.x, c.y - a.y) || 1;
      if (punkte.slice(i + 1, j + 1).some((q) => Math.abs((q.x - a.x) * (c.y - a.y) - (q.y - a.y) * (c.x - a.x)) / l > 1)) break;
      j++;
    }
    const b = punkte[j], l = Math.hypot(b.x - a.x, b.y - a.y) * FEIN;
    if (l > 0) teile.push({ x: a.x * FEIN, y: a.y * FEIN, dx: ((b.x - a.x) * FEIN) / l, dy: ((b.y - a.y) * FEIN) / l, l, ab: weit });
    weit += l; i = j;
  }
  return teile;
}

class Boden {
  constructor(karte, texturen) {
    this.karte = karte; this.t = texturen;
    const { breite: B, hoehe: H } = karte, art = (x, y) => karte.boden[y][x];
    const ringe = (zeichen) => raender(B, H, FELD, (x, y) => zeichen.includes(art(x, y)));
    // Feinraster: Wege und Flüsse nach ihrer wirklichen Kurve statt nach Feldern
    const Z = 3, z = FELD / Z, fein = Array.from({ length: H * Z }, (_, y) => Array.from({ length: B * Z }, (_, x) => karte.unterlage[Math.floor(y / Z)][Math.floor(x / Z)]));
    for (const l of karte.linien) {
      if (!'ekw'.includes(l.art)) continue;
      const r = (l.breite * FELD) / 2;
      l.punkte.forEach((b, i) => {
        if (!i) return;
        const a = l.punkte[i - 1], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8);
        for (let k = 0; k <= n; k++) {
          const px = mische(a.x, b.x, k / n), py = mische(a.y, b.y, k / n);
          for (let y = Math.max(0, Math.floor((py - r) / z)); y <= Math.min(H * Z - 1, (py + r) / z); y++) for (let x = Math.max(0, Math.floor((px - r) / z)); x <= Math.min(B * Z - 1, (px + r) / z); x++) {
            if (Math.hypot((x + 0.5) * z - px, (y + 0.5) * z - py) < r && !'aphqtbr'.includes(karte.boden[Math.floor(y / Z)][Math.floor(x / Z)])) fein[y][x] = l.art;
          }
        }
      });
    }
    const feinringe = (drin) => raender(B * Z, H * Z, z, (x, y) => drin(fein[y][x], x, y));
    const weich = (zeichen, unruhe = 13) => pfadAus(feinringe((c) => zeichen.includes(c)).map((r) => glaette(r, unruhe)));
    // Unter Kai und Steg geht das Wasser weiter, damit an den Kanten nichts hervorblitzt
    const umher = (x, y, w) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([i, j]) => art(klemme(x + i, 0, B - 1), klemme(y + j, 0, H - 1)) === w);
    const nass = (c, x, y) => 'wh'.includes(c) || ('br'.includes(c) && umher(Math.floor(x / Z), Math.floor(y / Z), 'w'));
    const gewaesser = feinringe(nass).map((r) => ({ gross: r.length >= 60, r: glaette(r, 13) }));
    this.pfad = {
      d: weich('d', 30), m: weich('m', 24), f: weich('f', 20), s: weich('swh'), e: weich('e'), k: weich('k', 4), t: eckigerPfad(ringe('t'), 10),
      b: eckigerPfad(raender(B, H, FELD, (x, y) => art(x, y) === 'b' || ('pa'.includes(art(x, y)) && umher(x, y, 'b'))), 2), r: eckigerPfad(ringe('r'), 1), h: eckigerPfad(ringe('h'), 1), q: eckigerPfad(ringe('q'), 12),
      w: pfadAus(gewaesser.map((g) => g.r)), teich: pfadAus(gewaesser.filter((g) => !g.gross).map((g) => g.r)),
    };
    this.linien = karte.linien.filter((l) => l.art === 'a').map((l) => ({ ...l, teile: strecke(l.punkte), halb: (l.breite * FELD * FEIN) / 2 }));
    this.gleis = karte.gleis.length > 1 ? { teile: strecke(karte.gleis), grenzen: [Math.min(...karte.gleis.map((q) => q.x)), Math.min(...karte.gleis.map((q) => q.y)), Math.max(...karte.gleis.map((q) => q.x)), Math.max(...karte.gleis.map((q) => q.y))], halb: 0 } : null;
    // Feldwege laufen über den Gehweg bis auf die Fahrbahn
    this.muendungen = [];
    for (const l of karte.linien) {
      if (l.strasse !== 'feld') continue;
      for (const ende of [l.punkte, [...l.punkte].reverse()]) {
        if (!karte.linien.some((s) => s.art === 'a' && s.punkte.some((q) => Math.hypot(q.x - ende[0].x, q.y - ende[0].y) < 60))) continue;
        this.muendungen.push({ x: ende[0].x, y: ende[0].y, teile: strecke(ende.slice(0, 9)), halb: (l.breite * FELD * FEIN) / 2 - 1 });
      }
    }
    this.zebra = this.uebergaenge();
    this.uebersicht = this.malUebersicht();
  }


  uebergaenge() {
    const liste = [];
    for (const k of this.karte.kreuzungen) {
      if (k.arme < 3 || k.arten.includes('feld') || k.arten.includes('schnell')) continue;
      for (const l of this.linien) {
        let weit = 0, vor = null;
        const nah = l.punkte.reduce((b, p, i) => (Math.hypot(p.x - k.x, p.y - k.y) < b.d ? { d: Math.hypot(p.x - k.x, p.y - k.y), i } : b), { d: 60, i: -1 });
        if (nah.i < 0) continue;
        for (const s of [1, -1]) {
          weit = 0; vor = { x: k.x, y: k.y };
          for (let i = nah.i + s; l.punkte[i]; i += s) {
            const p = l.punkte[i];
            weit += Math.hypot(p.x - vor.x, p.y - vor.y);
            if (weit > 104) { liste.push({ x: p.x, y: p.y, w: Math.atan2(p.y - vor.y, p.x - vor.x) }); break; }
            vor = p;
          }
        }
      }
    }
    return liste;
  }

  haltepunkte(viertel) {
    if (this.karte.haltestellen) return this.karte.haltestellen.filter((h) => h.viertel === viertel.id).map((h) => ({ ...h.spur, w: h.w }));
    this.halte ??= new Map();
    if (this.halte.has(viertel.id)) return this.halte.get(viertel.id);
    const liste = [];
    for (const l of this.linien) {
      if (l.strasse !== 'haupt') continue;
      for (let i = 4; i < l.punkte.length - 4; i += 3) {
        const p = l.punkte[i], q = l.punkte[i + 1];
        if (viertelBei(this.karte.id, p.x, p.y) !== viertel || liste.some((h) => Math.hypot(h.x - p.x, h.y - p.y) < 1100)) continue;
        if (this.karte.kreuzungen.some((k) => Math.hypot(k.x - p.x, k.y - p.y) < 290)) continue;
        const w = Math.atan2(q.y - p.y, q.x - p.x);
        liste.push({ linie: l, x: p.x - Math.sin(w) * 48, y: p.y + Math.cos(w) * 48, w });
      }
    }
    this.halte.set(viertel.id, liste);
    return liste;
  }

  malUebersicht() {
    const { karte, pfad } = this, m = 0.125, c = leinwand(karte.breite * FELD * m, karte.hoehe * FELD * m), g = c.getContext('2d'), P = PALETTE;
    g.scale(m, m);
    g.fillStyle = P.gras[4]; g.fillRect(0, 0, 1e5, 1e5);
    const farben = { d: P.gras[1], m: P.gras[2], f: P.beton[0], s: P.erde[4], w: P.wasser[1], e: P.erde[3], k: P.beton[2], t: P.beton[2], b: P.beton[1], r: P.asphalt[1], h: P.holz[3], q: P.wasser[3] };
    for (const [z, f] of Object.entries(farben)) { g.fillStyle = f; g.fill(pfad[z]); }
    g.lineCap = 'round'; g.lineJoin = 'round';
    const zug = (punkte) => { g.beginPath(); punkte.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.stroke(); };
    for (const [plus, f] of [[2, P.beton[2]], [0, P.asphalt[3]]]) for (const l of this.linien) { if (plus && !l.gehweg) continue; g.strokeStyle = f; g.lineWidth = (l.breite + plus) * FELD; zug(l.punkte); }
    if (this.gleis) { g.lineCap = 'butt'; g.strokeStyle = P.holz[1]; g.lineWidth = 40; zug(karte.gleis); g.strokeStyle = P.beton[2]; g.lineWidth = 24; g.setLineDash([40, 40]); zug(karte.gleis); }
    return c;
  }

  // Malt eine Kachel ab Kunstpixel (X, Y) in Etappen; liefert zuletzt das Bild und am Ufer zwei Bilder Schaum
  * male(X, Y, stufen) {
    const { karte, pfad, t } = this, K = KACHEL, x0 = X - RAND, y0 = Y - RAND, W = F.wasser;
    const c = (this.maske ??= leinwand(N, N)), h = (this.stift ??= c.getContext('2d', { willReadFrequently: true }));
    const art = new Uint8Array(N * N).fill(A_GRAS), da = new Set();
    for (let y = Math.floor((y0 * 2) / FELD); y <= Math.floor(((y0 + N) * 2) / FELD); y++) for (let x = Math.floor((x0 * 2) / FELD); x <= Math.floor(((x0 + N) * 2) / FELD); x++) da.add(karte.boden[klemme(y, 0, karte.hoehe - 1)][klemme(x, 0, karte.breite - 1)]);
    const artBei = (x, y) => karte.boden[klemme(Math.floor((y * 2) / FELD), 0, karte.hoehe - 1)][klemme(Math.floor((x * 2) / FELD), 0, karte.breite - 1)];
    const maske = (p) => {
      h.setTransform(1, 0, 0, 1, 0, 0); h.clearRect(0, 0, N, N); h.setTransform(FEIN, 0, 0, FEIN, -x0, -y0); h.fillStyle = '#000'; h.fill(p);
      return new Uint32Array(h.getImageData(0, 0, N, N).data.buffer);
    };
    // Ausgefranste Kanten: die Maske wird je Zweiergruppe leicht versetzt abgelesen
    const trage = (p, id, franse = 0) => {
      const m = maske(p);
      for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
        let j = i;
        if (franse) {
          const n = korn[(((y + y0) >> 1) & M) * T + (((x + x0) >> 1) & M)];
          j = klemme(y + ((n >> 4) % (2 * franse + 1)) - franse, 0, N - 1) * N + klemme(x + ((n & 15) % (2 * franse + 1)) - franse, 0, N - 1);
        }
        if (m[j] >>> 24 > 127) art[i] = typeof id === 'function' ? id(x + x0, y + y0) : id;
      }
      return m;
    };
    if (da.has('d')) trage(pfad.d, A_WALD, 2);
    if (da.has('m')) trage(pfad.m, A_SUMPF, 2);
    if (da.has('f')) trage(pfad.f, A_FELS, 1);
    const ufer = da.has('w') || da.has('h');
    if (da.has('s') || ufer) trage(pfad.s, A_SAND, 1);
    if (da.has('e')) trage(pfad.e, A_ERDE, 1);
    yield;
    let tiefe = null;
    if (ufer || ((da.has('b') || da.has('r')) && da.has('w'))) {
      const m = trage(pfad.w, A_WASSER), tm = maske(pfad.teich);
      // Abstand zum Ufer in zwei Durchgängen
      tiefe = new Float32Array(N * N);
      for (let i = 0; i < N * N; i++) { tiefe[i] = m[i] >>> 24 > 127 ? 99 : 0; if (tm[i] >>> 24 > 127) art[i] = A_TEICH; }
      for (let y = 1; y < N; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; tiefe[i] = Math.min(tiefe[i], tiefe[i - 1] + 1, tiefe[i - N] + 1, tiefe[i - N - 1] + 1.4, tiefe[i - N + 1] + 1.4); }
      for (let y = N - 2; y >= 0; y--) for (let x = N - 2; x > 0; x--) { const i = y * N + x; tiefe[i] = Math.min(tiefe[i], tiefe[i + 1] + 1, tiefe[i + N] + 1, tiefe[i + N + 1] + 1.4, tiefe[i + N - 1] + 1.4); }
      yield;
    }
    // Kopfsteine liegen nur in der Altstadt, sonst sind Wege aus Betonplatten
    const alt = karte.viertel.find((v) => v.id === 'altstadt') ?? (karte.id === 'stadt' ? null : { x: -1e6, y: -1e6, b: 1e7, h: 1e7 });
    if (da.has('k')) trage(pfad.k, (x, y) => (alt && x * 2 > alt.x && x * 2 < alt.x + alt.b && y * 2 > alt.y && y * 2 < alt.y + alt.h ? A_STEIN : A_WEG));
    if (da.has('t')) trage(pfad.t, A_PLATZ);
    if (da.has('b') || da.has('p') || da.has('a')) trage(pfad.b, A_BETON);

    // Straßen: Abstand zur Mitte und Weg entlang der Straße für jedes Pixel
    const quer = new Float32Array(N * N), laengs = new Float32Array(N * N), rand = new Float32Array(N * N).fill(99), zahl = new Uint8Array(N * N), marke = new Uint8Array(N * N), wer = new Uint8Array(N * N);
    const spanne = (l, breit, tun) => {
      for (const s of l.teile) {
        const ex = s.x + s.dx * s.l, ey = s.y + s.dy * s.l;
        const xa = Math.max(0, Math.floor(Math.min(s.x, ex) - breit - x0)), xb = Math.min(N - 1, Math.ceil(Math.max(s.x, ex) + breit - x0)), ya = Math.max(0, Math.floor(Math.min(s.y, ey) - breit - y0)), yb = Math.min(N - 1, Math.ceil(Math.max(s.y, ey) + breit - y0));
        for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
          const px = x + x0 + 0.5 - s.x, py = y + y0 + 0.5 - s.y, u = klemme(px * s.dx + py * s.dy, 0, s.l), ax = px - s.dx * u, ay = py - s.dy * u, d = Math.sqrt(ax * ax + ay * ay);
          if (d <= breit) tun(y * N + x, d, (s.dx * py - s.dy * px) < 0 ? -d : d, s.ab + u);
        }
      }
    };
    const nah = (g, r) => g[0] * FEIN - r < X + K && g[2] * FEIN + r > X && g[1] * FEIN - r < Y + K && g[3] * FEIN + r > Y;
    const nahe = this.linien.filter((l) => nah(l.grenzen, 90));
    for (const [n, l] of nahe.entries()) {
      spanne(l, l.halb + (l.gehweg ? 24 : 7), (i, d, q, u) => {
        if (d <= l.halb && marke[i] !== n + 1) { marke[i] = n + 1; zahl[i]++; }
        if (d - l.halb < rand[i]) { rand[i] = d - l.halb; quer[i] = q; laengs[i] = u; wer[i] = n; }
      });
      yield;
    }
    for (let i = 0; i < N * N; i++) if (rand[i] < 50) art[i] = rand[i] <= 0 ? A_ASPHALT : nahe[wer[i]].gehweg ? A_GEHWEG : A_BANKETT;
    for (const e of this.muendungen) if (nah([e.x, e.y, e.x, e.y], 90)) spanne(e, e.halb, (i) => { if (art[i] === A_GEHWEG) art[i] = A_ERDE; });
    // Parkbuchten schneiden in den Gehweg
    const buchten = karte.buchten.filter((b) => nah([b.x, b.y, b.x, b.y], 60));
    for (const b of buchten) {
      const [bw, bh] = b.quer ? [37, 13] : [13, 31];
      for (let y = Math.max(0, kunst(b.y) - bh - y0); y < Math.min(N, kunst(b.y) + bh - y0); y++) for (let x = Math.max(0, kunst(b.x) - bw - x0); x < Math.min(N, kunst(b.x) + bw - x0); x++) {
        const i = y * N + x;
        if (art[i] !== A_GEHWEG) continue;
        const dx = x + x0 - kunst(b.x) + bw, dy = y + y0 - kunst(b.y) + bh;
        art[i] = A_ASPHALT; rand[i] = Math.max(-9, -Math.min(dx, dy, 2 * bw - dx, 2 * bh - dy)) - 1; zahl[i] = 9;
      }
    }
    if (da.has('r')) trage(pfad.r, A_ROLLFELD);
    if (da.has('q')) trage(pfad.q, A_BECKEN);
    let gq = null, gl = null;
    if (this.gleis && nah(this.gleis.grenzen, 30)) {
      gq = new Float32Array(N * N).fill(99); gl = new Float32Array(N * N);
      spanne(this.gleis, 17, (i, d, q, u) => { if (d < Math.abs(gq[i])) { gq[i] = q; gl[i] = u; } });
      for (let i = 0; i < N * N; i++) if (Math.abs(gq[i]) < 15 + (korn[i % (T * T)] & 1)) { if (art[i] !== A_ASPHALT && art[i] !== A_GEHWEG && art[i] !== A_BANKETT) art[i] = A_GLEIS; }
    }
    yield;

    // Ausbaustufe je Viertel
    const bezirke = karte.viertel.filter((v) => v.x < (X + K) * 2 && v.x + v.b > X * 2 && v.y < (Y + K) * 2 && v.y + v.h > Y * 2).map((v) => ({ v, x0: v.x / 2, y0: v.y / 2, x1: (v.x + v.b) / 2, y1: (v.y + v.h) / 2, stufe: v.id === 'umland' ? 2 : klemme(Math.round(stufen?.get(v.id) ?? 1), 0, 3) }));
    const stufeBei = (x, y) => { for (const b of bezirke) if (x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1) return b.stufe; return 1; };
    const kreuzungen = karte.kreuzungen.filter((k) => k.arme > 2 && nah([k.x, k.y, k.x, k.y], 40));

    const daten = this.stift.createImageData(K, K), bild = new Uint32Array(daten.data.buffer);
    const { asphalt: A, beton: B, erde: E, gras: G, holz: H, schindel: S } = F;
    const trocken = karte.id === 'stadt' ? 0.1 : karte.id === 'hochland' ? -0.12 : -0.05;
    const schaum = tiefe && [new Uint32Array(K * K), new Uint32Array(K * K)];
    let nass = false;
    for (let y = 0; y < K; y++) {
      if (y && y % 60 === 0) yield;
      for (let x = 0; x < K; x++) {
        const i = (y + RAND) * N + x + RAND, wx = x + X, wy = y + Y, a = art[i], j = (wy & M) * T + (wx & M), n = korn[j];
        let f;
        if (gruen(a)) {
          if (a === A_WALD) f = t.wald[j];
          else if (a === A_SUMPF) f = t.sumpf[j];
          else {
            // Trockene und satte Flecken mit gezackter Grenze
            const w = rauschen(wx / 38, wy / 30, 71) * 0.7 + rauschen(wx / 11, wy / 9, 72) * 0.3 + trocken + (korn[((wy >> 1) & M) * T + ((wx >> 1) & M)] - 128) / 4200;
            f = t.gras[w < 0.34 ? 0 : w < 0.56 ? 1 : w < 0.78 ? 2 : 3][j];
          }
          // Überhängende Graskante, unten und rechts kräftiger
          if (!gruen(art[i + 1]) || !gruen(art[i - 1]) || !gruen(art[i + N]) || !gruen(art[i - N])) f = a === A_WALD ? G[0] : !gruen(art[i - N]) && n > 90 ? G[3] : G[1];
          else if (!gruen(art[i + 2 * N]) || !gruen(art[i + 2])) f = n > 110 ? G[2] : f;
          bild[y * K + x] = f;
          continue;
        }
        const schatten = gruen(art[i - N]) || gruen(art[i - 1]) || (gruen(art[i - 2 * N]) && n > 60);
        if (a === A_GEHWEG) {
          const r = rand[i], u = ((Math.floor(laengs[i]) % 24) + 24) % 24, st = stufeBei(wx, wy);
          if (r < 1) f = B[0]; else if (r < 3) f = st > 1 ? B[3] : n % 7 ? B[2] : B[1]; else if (r < 4) f = B[1];
          else {
            const platte = streuwert(Math.floor(laengs[i] / 24), wer[i] * 2 + (quer[i] < 0 ? 1 : 0), 5);
            f = t.gehweg[j];
            if (platte < 0.12 && n % 3 === 0) f = B[1]; else if (platte > 0.9 && n % 4) f = B[3];
            if (u === 0) f = n < 20 && st < 2 ? G[2] : B[1]; else if (u === 1 && n > 90) f = B[3];
          }
        } else if (a === A_ASPHALT) {
          const st = stufeBei(wx, wy), l = nahe[wer[i]], q = quer[i], u = laengs[i], teer = A[st === 3 ? 0 : 1];
          f = t.asphalt[st][j];
          // Reifenspuren leicht dunkler
          if (st < 3 && zahl[i] < 2 && n > 200 && Math.abs(Math.abs(q) % 18 - 9) < 3) f = A[st < 2 ? 2 : 1];
          if (rand[i] > -1) f = teer;
          else if (st < 3 && zahl[i] < 2) {
            const w = Math.round(rauschen(q / 7, u / 200, 41) * 3);
            if ((Math.floor(u + w) % 92) === 0 || (st < 2 && (Math.floor(u + w * 2 + 31) % 147) === 0 && Math.floor(u / 147) % 3)) f = teer;
            else if (st < 2 && Math.floor(q + rauschen(u / 13, 2, 42) * 3) === 9 && Math.floor(u / 92) % 3 === wer[i] % 3) f = teer;
          }
          if (kreuzungen.some((k) => Math.hypot(wx - k.x * FEIN, wy - k.y * FEIN) < 40) || zahl[i] > 1) { /* freie Kreuzung */ } else if (l.strasse === 'schnell') {
            const d = Math.abs(q);
            if (d >= 1 && d < 2.6) f = F.stoff[13]; else if (l.halb - d >= 3 && l.halb - d < 5) f = B[3]; else if (Math.abs(d - l.halb / 2) < 1 && u % 26 < 12) f = B[3];
          } else if (Math.abs(q) < 1 && u % 25 < 12 && (st > 1 || (st ? n > 60 : n > 170))) f = st === 3 ? F.stoff[13] : B[st > 1 ? 3 : 2];
        } else if (a === A_WEG || a === A_BETON) {
          const s = a === A_WEG ? 16 : 24, fx = wx % s === 0 || wy % s === 0;
          f = fx ? (a === A_WEG ? B[1] : B[0]) : (wx % s === 1 || wy % s === 1) && n > 120 ? (a === A_WEG ? B[3] : B[2]) : (a === A_WEG ? t.gehweg : t.beton)[j];
          if (a === A_BETON && !fx && rauschen(wx / 13, wy / 9, 44) > 0.83) f = n % 3 ? B[0] : f;
        } else if (a === A_PLATZ) {
          const innen = art[i + 7] === a && art[i - 7] === a && art[i + 7 * N] === a && art[i - 7 * N] === a, kx = Math.floor(wx / 12), ky = Math.floor(wy / 12), fuge = wx % 12 === 0 || wy % 12 === 0;
          f = !innen ? (fuge ? B[1] : B[3]) : fuge ? B[0] : (wx % 12 === 1 || wy % 12 === 1) && n > 100 ? B[3] : streuwert(kx, ky, 6) < 0.12 ? E[3] : streuwert(kx, ky, 6) < 0.3 ? B[3] : streuwert(kx, ky, 6) < 0.42 ? E[4] : B[2];
        } else if (a === A_STEIN) f = t.pflaster[j];
        else if (a === A_ERDE || a === A_BANKETT) f = t.erde[j];
        else if (a === A_SAND) f = t.sand[j];
        else if (a === A_FELS) f = t.fels[j];
        else if (a === A_ROLLFELD) f = wx % 48 === 0 || wy % 48 === 0 ? A[0] : t.asphalt[3][j];
        else if (a === A_BECKEN) {
          const rd = [[4, 0], [-4, 0], [0, 4], [0, -4]].some(([dx, dy]) => art[i + dx + dy * N] !== a);
          f = rd ? ((wx + wy) % 8 === 0 ? B[1] : F.stoff[0]) : art[i - 7 * N] !== a ? W[2] : t.becken[j];
        } else if (a === A_GLEIS) f = [E[2], B[0], B[1], S[3], B[0], S[2]][n % 6];
        else if (a === A_TEICH) f = tiefe[i] < 2 ? E[0] : tiefe[i] < 4 && n > 90 ? F.gras[2] : t.teich[j];
        else if (a === A_WASSER) {
          const d = tiefe[i] + (rauschen(wx / 9, wy / 9, 51) - 0.5) * 5;
          if (tiefe[i] < 1.2) f = E[2];
          else {
            nass = true;
            f = d < 6 ? (n < 24 ? W[4] : W[3]) : d < 13 ? (n < 18 ? W[3] : W[2]) : 0;
            const s = d + rauschen(wx / 5, wy / 5, 52) * 2;
            if (s > 2.4 && s < 4.2) schaum[0][y * K + x] = F.stoff[0]; else if (s > 5.4 && s < 6.6) schaum[1][y * K + x] = F.stoff[0]; if (s > 1 && s < 2 && n > 90) schaum[1][y * K + x] = W[4];
          }
        }
        if (schatten && a !== A_WASSER && a !== A_BECKEN) f = a === A_ERDE || a === A_SAND || a === A_BANKETT ? E[a === A_SAND ? 3 : 1] : a === A_STEIN ? S[4] : a === A_FELS ? S[2] : a === A_GLEIS ? S[2] : B[0];
        // Schienen, Schwellen und Bohlen am Übergang
        if (gq && Math.abs(gq[i]) < 15) {
          const d = Math.abs(gq[i]), aufStrasse = a !== A_GLEIS;
          if (aufStrasse) f = d > 13 ? A[0] : Math.floor(gq[i] + 40) % 5 === 0 ? H[0] : n < 30 ? H[2] : H[1];
          else if (d < 12.5 && gl[i] % 10 < 5) f = gl[i] % 10 < 1 ? H[2] : d > 11.5 || gl[i] % 10 > 4 ? H[0] : H[1];
          const s = Math.floor(gq[i]);
          if (s === 7 || s === -8) f = B[3]; else if (s === 6 || s === -9 || s === 8 || s === -7) f = s === 8 || s === -7 ? A[0] : S[3];
        }
        bild[y * K + x] = f;
      }
    }
    yield;

    const setze = (x, y, f) => { x = Math.floor(x) - X; y = Math.floor(y) - Y; if (x >= 0 && y >= 0 && x < K && y < K && f !== null) { bild[y * K + x] = f; if (schaum) schaum[0][y * K + x] = schaum[1][y * K + x] = 0; } };
    const lies = (x, y) => { x = Math.floor(x) - x0; y = Math.floor(y) - y0; return x >= 0 && y >= 0 && x < N && y < N ? art[y * N + x] : 0; };
    // Rechteck in gedrehten Koordinaten: farbe(u, v) nennt die Farbe oder null
    const gedreht = (mx, my, w, bu, bv, farbe) => {
      const cs = Math.cos(w), sn = Math.sin(w), r = Math.ceil(Math.hypot(bu, bv));
      for (let y = Math.max(Y, Math.floor(my) - r); y < Math.min(Y + K, my + r); y++) for (let x = Math.max(X, Math.floor(mx) - r); x < Math.min(X + K, mx + r); x++) {
        const px = x + 0.5 - mx, py = y + 0.5 - my, u = px * cs + py * sn, v = py * cs - px * sn;
        if (Math.abs(u) < bu && Math.abs(v) < bv) { const f = farbe(u, v, x, y); if (f !== null) setze(x, y, f); }
      }
    };
    for (const e of karte.einfahrten) {
      const ex = kunst(e.x), ey = kunst(e.y);
      if (!nah([e.x, e.y, e.x, e.y], 50)) continue;
      for (let y = 0; y < 27; y++) for (let x = -19 - (y >> 3); x <= 19 + (y >> 3); x++) if (lies(ex + x, ey + y) === A_GEHWEG) setze(ex + x, ey + y, Math.abs(x) === 19 + (y >> 3) ? B[0] : x === 0 || y === 12 ? B[1] : y > 22 ? B[2] : korn[((ey + y) & M) * T + ((ex + x) & M)] < 30 ? B[1] : B[3]);
    }
    for (const u of this.zebra) {
      const st = stufeBei(u.x / 2, u.y / 2);
      if (!nah([u.x, u.y, u.x, u.y], 60) || !st) continue;
      gedreht(u.x / 2, u.y / 2, u.w, 16, 35, (a, b, x, y) => (lies(x, y) !== A_ASPHALT || (st === 1 && korn[(y & M) * T + (x & M)] < 40) ? null : Math.abs(a) < 7.5 && ((b + 48) % 9) < 5 ? B[3] : a > 12 && a < 14.5 && b > 2 ? B[3] : null));
    }
    for (const b of bezirke) if (b.stufe === 3 && b.v.id !== 'umland') for (const p of this.haltepunkte(b.v)) {
      if (!nah([p.x, p.y, p.x, p.y], 60)) continue;
      const s = Math.abs(p.w) > 1.7 ? -1 : 1;
      gedreht(p.x / 2, p.y / 2, p.w, 35, 9, (u, v) => (Math.abs(u) > 33 || Math.abs(v) > 7 || schriftpunkt('BUS', (u * s + 11) / 2, (v * s + 5) / 2) ? F.stoff[13] : null));
    }
    // Gullydeckel und Flicken
    const streue = (abstand, saat, tun) => {
      for (let v = Math.floor(Y / abstand) - 1; v * abstand < Y + K + abstand; v++) for (let u = Math.floor(X / abstand) - 1; u * abstand < X + K + abstand; u++) tun(Math.floor((u + streuwert(u, v, saat + 1)) * abstand), Math.floor((v + streuwert(u, v, saat + 2)) * abstand), streuwert(u, v, saat), streuwert(u, v, saat + 3));
    };
    const stempel = (liste, x, y, n) => { const b = liste[Math.floor(n * 997) % liste.length]; for (const [dx, dy, f] of b.p) setze(x + dx - (b.b >> 1), y + dy - b.h, f); };
    streue(110, 350, (x, y, n, m) => {
      if (n > 0.7 || [[-9, -7], [9, -7], [-9, 7], [9, 7]].some(([a, b]) => lies(x + a, y + b) !== A_ASPHALT)) return;
      const st = stufeBei(x, y);
      if (n < 0.45) for (let b = -4; b <= 4; b++) for (let a = -5; a <= 5; a++) { const d = (a / 5.3) ** 2 + (b / 4.3) ** 2; if (d <= 1) setze(x + a, y + b, d > 0.62 ? A[0] : (a + 8) % 3 === 0 ? A[0] : A[2]); }
      else if (st < 2) { const w = 5 + Math.floor(m * 6); for (let b = -4; b <= 4; b++) for (let a = -w; a <= w; a++) if (lies(x + a, y + b) === A_ASPHALT) setze(x + a, y + b, Math.abs(a) === w || Math.abs(b) === 4 ? A[1] : A[2]); }
    });
    if (da.has('r') || da.has('b')) this.landebahn(setze);
    // Kleines: Büschel am Wegrand, Blumen, Kiesel, Müll am Bordstein
    streue(9, 400, (x, y, n, m) => {
      const a = lies(x, y);
      if (a === A_GRAS) {
        const w = rauschen(x / 45, y / 45, 77);
        if (n > 0.985 - Math.max(0, w - 0.55) * 0.3) stempel(KRAM.blumen, x, y, rauschen(x / 30, y / 30, 78) * 0.6 + m * 0.05); else if (n < 0.1) stempel(KRAM.bueschel, x, y, m); else if (n > 0.5 && n < 0.51) stempel(KRAM.kiesel, x, y, m);
      } else if (a === A_WALD || a === A_SUMPF) { if (n < 0.14) stempel(a === A_WALD ? KRAM.wald : KRAM.schilf, x, y, m); } else if (a === A_SAND) { if (n < 0.012) stempel(KRAM.muschel, x, y, m); else if (n > 0.99) stempel(KRAM.kiesel, x, y, m); } else if (a === A_ERDE) { if (n < 0.03) stempel(KRAM.kiesel, x, y, m); else if (n > 0.97) stempel(KRAM.bueschel, x, y, m); } else if (a === A_TEICH) { if (n < 0.12) stempel(KRAM.rose, x, y, m); else if (n > 0.6 && [[7, 0], [-7, 0], [0, 7], [0, -7]].some(([i, j]) => lies(x + i, y + j) !== A_TEICH)) stempel(KRAM.schilf, x, y, m); } else if (a === A_GEHWEG && n < 0.012 && stufeBei(x, y) < 2) stempel(KRAM.muell, x, y, m); else if (a === A_BETON && n < 0.008) stempel(KRAM.muell, x, y, m);
    });
    streue(6, 430, (x, y, n, m) => { if (n < 0.4 && gruen(lies(x, y)) && [[4, 0], [-4, 0], [0, 4]].some(([i, j]) => { const a = lies(x + i, y + j); return a && !gruen(a); })) stempel(lies(x, y) === A_WALD ? KRAM.wald : KRAM.bueschel, x, y + 2, m); });
    if (da.has('w')) for (const [zeichen, oben] of [['b', B[0]], ['r', S[2]]]) this.mauer(setze, X, Y, zeichen, oben);
    if (da.has('h')) this.steg(setze, X, Y);
    const c1 = leinwand(K, K); c1.getContext('2d').putImageData(daten, 0, 0);
    const wellen = nass ? schaum.map((s) => { const w = leinwand(K, K), wg = w.getContext('2d'), d = wg.createImageData(K, K); new Uint32Array(d.data.buffer).set(s); wg.putImageData(d, 0, 0); return w; }) : null;
    return { bild: c1, schaum: wellen, nass: nass || da.has('w') };
  }

  // Kaimauer unter Beton und Rollfeld, wo das Wasser anfängt
  mauer(setze, X, Y, zeichen, oben) {
    const { boden } = this.karte, W = F.wasser;
    for (let y = Math.floor((Y * 2) / FELD) - 1; y * 24 < Y + KACHEL; y++) for (let x = Math.floor((X * 2) / FELD); x * 24 < X + KACHEL; x++) {
      if (!boden[y] || !zeichen.includes(boden[y][x] ?? '-') || boden[y + 1]?.[x] !== 'w') continue;
      for (let v = 0; v < 15; v++) for (let u = 0; u < 24; u++) {
        const px = x * 24 + u, py = (y + 1) * 24 + v, r = v >> 2;
        setze(px, py, v < 1 ? F.beton[3] : v > 13 ? W[0] : v > 11 ? (korn[(py & M) * T + (px & M)] > 90 ? W[4] : W[2]) : v > 9 ? F.laub[1] : v % 4 === 0 || (px + (r & 1) * 6) % 12 === 0 ? F.schindel[2] : v % 4 === 1 ? F.beton[1] : oben);
      }
    }
  }

  landebahn(setze) {
    const b = this.karte.boden;
    for (let y = 0; y < b.length; y++) if (b[y].includes('r') && !b[y - 1]?.includes('r')) this.eineBahn(setze, y);
  }

  eineBahn(setze, y0) {
    const b = this.karte.boden, x0 = b[y0].indexOf('r'), x1 = b[y0].lastIndexOf('r') + 1;
    let zeilen = 1;
    while (b[y0 + zeilen]?.includes('r')) zeilen++;
    const h = zeilen * 24, x = x0 * 24, y = y0 * 24, l = (x1 - x0) * 24, weiss = F.beton[3];
    const flaeche = (px, py, bb, hh) => { for (let v = 0; v < hh; v++) for (let u = 0; u < bb; u++) if (korn[((py + v) & M) * T + ((px + u) & M)] > 25) setze(px + u, py + v, weiss); };
    flaeche(x + 4, y + 3, l - 8, 2); flaeche(x + 4, y + h - 5, l - 8, 2);
    for (let i = 95; i < l - 95; i += 44) flaeche(x + i, y + (h >> 1) - 1, 24, 3);
    for (const s of [0, 1]) for (let i = 0; i < 6; i++) flaeche(x + (s ? l - 50 : 14), y + 11 + Math.round(i * ((h - 26) / 5)), 36, 4);
    // Vorfeld: Rollgasse und je Flugzeug eine Standlinie
    const gelb = F.licht[1], strich = (px, py, bb, hh) => { for (let v = 0; v < hh; v++) for (let u = 0; u < bb; u++) if (korn[((py + v) & M) * T + ((px + u) & M)] > 40) setze(px + u, py + v, gelb); };
    for (const o of this.karte.objekte) {
      if (o.bild !== 'flugzeug' || b[Math.floor(o.y / FELD) - 1]?.[Math.floor(o.x / FELD)] !== 'b') continue;
      const px = o.x >> 1, py = o.y >> 1, gasse = y + h + 14;
      if (py < gasse || py > gasse + 400) continue;
      strich(px - 1, gasse, 2, py - gasse + 14); strich(px - 74, py + 14, 149, 2);
      for (const s of [-74, 73]) for (let i = 0; i < 5; i++) strich(px + s, py + 12 - i * 14, 2, 8);
      for (let i = -120; i < 120; i += 16) strich(px + i, gasse, 10, 2);
    }
    // Zahlen liegen quer zur Bahn
    for (const [px, text, s] of [[x + 66, '09', 1], [x + l - 66, '27', -1]]) for (let v = 0; v < 28; v++) for (let u = 0; u < 20; u++) if (schriftpunkt(text, v / 4, u / 4)) setze(px - s * (u - 10), y + (h >> 1) + s * (v - 14), weiss);
  }

  steg(setze, X, Y) {
    const { boden } = this.karte, art = (x, y) => boden[y]?.[x], H = F.holz;
    for (let y = Math.floor((Y * 2) / FELD) - 1; y * 24 <= Y + KACHEL; y++) for (let x = Math.floor((X * 2) / FELD) - 1; x * 24 <= X + KACHEL; x++) {
      if (art(x, y) !== 'h') continue;
      const weit = (dx, dy) => { let n = 0; for (const s of [1, -1]) for (let i = 1; i < 6 && art(x + dx * i * s, y + dy * i * s) === 'h'; i++) n++; return n; }, quer = weit(1, 0) > weit(0, 1), px = x * 24, py = y * 24;
      for (let v = 0; v < 24; v++) for (let u = 0; u < 24; u++) {
        const s = quer ? u : v, w = quer ? py + v : px + u, brett = Math.floor(s / 6), n = streuwert((quer ? x : y) * 4 + brett, 0, 61);
        const kante = quer ? (v === 0 && art(x, y - 1) !== 'h') || (v === 23 && art(x, y + 1) !== 'h') : (u === 0 && art(x - 1, y) !== 'h') || (u === 23 && art(x + 1, y) !== 'h');
        setze(px + u, py + v, kante ? H[0] : s % 6 === 0 ? H[1] : s % 6 === 1 ? H[4] : s % 6 === 3 && (w + Math.floor(n * 20)) % 24 < 2 ? H[1] : n < 0.25 ? H[2] : (w + Math.floor(n * 40)) % 17 < 3 && s % 6 === 4 ? H[2] : H[3]);
      }
      if (art(x, y + 1) === 'w') for (let u = 0; u < 24; u++) for (let v = 0; v < 7; v++) setze(px + u, py + 24 + v, v < 3 ? H[1] : v === 3 ? H[0] : F.wasser[0]);
      if ((x + y) % 2) continue;
      for (const [d, dx] of [[-1, 0], [1, 24]]) if (art(x + d, y) === 'w') for (let v = 0; v < 13; v++) for (let u = -3; u < 3; u++) setze(px + dx + u, py + 5 + v, v < 2 ? H[4] : u === -3 || u === 2 || v === 12 ? H[0] : u < 0 ? H[2] : H[1]);
    }
  }
}


// ---------- Platzhalter für fehlende Bilder (in Weltpixeln gemalt, danach gerastert) ----------

const HAUSFARBEN = [['#d9c49c', '#5a5a63'], ['#8fa088', '#4a332f'], ['#c9997f', '#41404b'], ['#7d97a3', '#6b4a3e'], ['#f2e4c4', '#b65236'], ['#cfa655', '#5a5a63']];

function platzhalter(name) {
  const h0 = Math.abs([...name].reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 7));
  const bild = (b, h, ax, ay, malen, flach) => {
    const c = leinwand(b * 2, h * 2), g = c.getContext('2d');
    g.scale(2, 2); g.lineJoin = 'round';
    malen(g);
    return { bild: c, x: 0, y: 0, w: c.width, h: c.height, ax: ax * 2, ay: ay * 2, s: 2, flach, ersatz: true };
  };
  const kasten = (g, x, y, b, h, f, r = 3) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, b, h, r); g.fill(); g.strokeStyle = 'rgba(60,35,25,.35)'; g.lineWidth = 1.5; g.stroke(); };
  const gross = { ...GEBAEUDE, hotel: [5, 4], schule: [5, 4], spielplatz: [5, 3], bauplatz: [5, 4], baustelle: [5, 4], landebahn: [14, 5], mautstelle: [4, 2], strassensperre: [2, 1] }[name];
  if (gross && ['bauplatz', 'baustelle', 'spielplatz', 'landebahn'].includes(name)) {
    const [b, h] = gross.map((n) => n * FELD);
    return bild(b, h + 30, b / 2, h + 24, (g) => {
      kasten(g, 2, 26, b - 4, h - 4, name === 'landebahn' ? '#5d5d66' : name === 'spielplatz' ? '#e8c987' : '#c9a36b', 8);
      if (name === 'landebahn') { g.fillStyle = '#f5f0e2'; for (let i = 60; i < b - 60; i += 70) g.fillRect(i, 26 + h / 2, 40, 5); return; }
      if (name === 'spielplatz') { kasten(g, 40, 70, 60, 50, '#e8493f'); kasten(g, 130, 90, 80, 14, '#3f8fb5'); return; }
      for (let x = 4; x < b; x += 18) { kasten(g, x, 8, 12, 24, '#d7a765', 2); kasten(g, x, h - 4, 12, 26, '#e0b36f', 2); }
      if (name === 'baustelle') { for (let y = 60; y < h - 20; y += 34) kasten(g, 40, y, b - 80, 10, '#e2762f'); for (const x of [40, b / 2, b - 50]) kasten(g, x, 34, 9, h - 44, '#9a8f80'); } else { kasten(g, b / 2 - 36, h - 38, 72, 32, '#fff3d6', 4); g.fillStyle = '#8c4a2f'; g.font = '800 13px system-ui'; g.textAlign = 'center'; g.fillText('BAUPLATZ', b / 2, h - 17); }
    }, name === 'landebahn');
  }
  if (gross) {
    const [wand, dach] = HAUSFARBEN[h0 % HAUSFARBEN.length], b = gross[0] * FELD, t = gross[1] * FELD, H = gross[1] > 3 ? 120 : 84, auf = t * 0.86;
    return bild(b + 60, H + auf + 14, b / 2 + 10, H + auf + 4, (g) => {
      g.translate(10, 0);
      g.fillStyle = 'rgba(30,45,25,.28)'; g.beginPath(); g.moveTo(b - 6, H + auf); g.lineTo(b + 44, auf + H * 0.5); g.lineTo(b + 44, 40); g.lineTo(b - 6, 20); g.fill();
      kasten(g, 4, auf, b - 8, H, wand); kasten(g, -4, 4, b + 8, auf + 4, dach, 6);
      g.strokeStyle = 'rgba(80,25,15,.25)'; g.lineWidth = 2; for (let y = 18; y < auf; y += 13) { g.beginPath(); g.moveTo(0, y); g.lineTo(b, y); g.stroke(); }
      for (let x = 26; x < b - 40; x += 46) for (let y = auf + 16; y < auf + H - 40; y += 40) kasten(g, x, y, 24, 24, '#4d7fa3');
      kasten(g, b / 2 - 13, auf + H - 40, 26, 40, '#7a4a2c');
      g.fillStyle = '#fff6e0'; g.strokeStyle = '#4b2c20'; g.lineWidth = 4; g.font = '800 15px system-ui'; g.textAlign = 'center'; g.strokeText(name, b / 2, auf + 13); g.fillText(name, b / 2, auf + 13);
    });
  }
  const schatten = (g, x, y, r) => { g.fillStyle = 'rgba(29,21,32,.4)'; g.beginPath(); g.ellipse(x + r * 0.35, y - 1, r, r * 0.42, 0, 0, TAU); g.fill(); };
  if (/^baum|^busch/.test(name)) {
    const baum = name.startsWith('baum'), r = baum ? 38 : 17, z = zufallsfolge(h0 % 99);
    return bild(110, 130, 48, 122, (g) => {
      schatten(g, 48, 122, r);
      if (baum) kasten(g, 42, 84, 12, 38, '#7a5230');
      const my = baum ? 56 : 106;
      for (const [f, s, d] of [['#22503d', 1, 6], ['#33714a', 0.86, 0], ['#569552', 0.62, -8]]) for (let i = 0; i < 7; i++) { const a = z() * TAU; g.fillStyle = f; g.beginPath(); g.arc(48 + Math.cos(a) * r * 0.5 * s - (d < 0 ? 5 : 0), my + d + Math.sin(a) * r * 0.42 * s, r * 0.56 * s, 0, TAU); g.fill(); }
    });
  }
  if (/^palme/.test(name)) {
    return bild(120, 140, 56, 132, (g) => {
      schatten(g, 56, 132, 24);
      g.strokeStyle = '#a67a48'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(56, 128); g.quadraticCurveTo(64, 90, 58, 46); g.stroke();
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; g.strokeStyle = i % 2 ? '#3f9a45' : '#6cbc4e'; g.lineWidth = 9; g.beginPath(); g.moveTo(58, 44); g.quadraticCurveTo(58 + Math.cos(a) * 30, 30 + Math.sin(a) * 18, 58 + Math.cos(a) * 46, 50 + Math.sin(a) * 26); g.stroke(); }
    });
  }
  const ansicht = name.match(/_(s|u|o)$/)?.[1] ?? (/^auto_[abc]$|^polizeiauto$/.test(name) ? 's' : name === 'auto_v' ? 'u' : null);
  if (ansicht && /auto|limousine|karre|sportwagen|laster|lieferwagen|bus/.test(name)) {
    const lang = /bus|laster/.test(name) ? 150 : 108, f = /polizei/.test(name) ? '#f3f5f8' : ['#d8503f', '#3f7fc0', '#e8b13a', '#4aa37a'][h0 % 4], hoch = /bus|laster|liefer/.test(name) ? 64 : 42;
    if (ansicht === 's') return bild(lang + 16, hoch + 26, lang / 2 + 8, hoch + 16, (g) => {
      g.fillStyle = 'rgba(20,20,25,.3)'; g.beginPath(); g.ellipse(lang / 2 + 10, hoch + 12, lang / 2, 9, 0, 0, TAU); g.fill();
      kasten(g, 8, hoch - 16, lang, 28, f, 9); kasten(g, hoch > 50 ? 12 : 28, 6, hoch > 50 ? lang - 22 : lang - 54, hoch - 18, f, 9); kasten(g, lang - (hoch > 50 ? 38 : 58), 12, 30, 18, '#274b63', 4);
      for (const x of [30, lang - 16]) { g.fillStyle = '#25232b'; g.beginPath(); g.arc(x, hoch + 10, 10, 0, TAU); g.fill(); g.fillStyle = '#b9b6bd'; g.beginPath(); g.arc(x, hoch + 10, 4, 0, TAU); g.fill(); }
    });
    return bild(64, lang * 0.8 + 24, 32, lang * 0.8 + 16, (g) => {
      const l = lang * 0.8; g.fillStyle = 'rgba(20,20,25,.3)'; g.beginPath(); g.roundRect(12, 12, 50, l + 6, 10); g.fill();
      kasten(g, 7, 6, 50, l + 6, f, 11); kasten(g, 12, ansicht === 'u' ? l * 0.48 : l * 0.3, 40, 17, '#274b63', 5);
      for (const x of [11, 43]) kasten(g, x, l + 2, 10, 6, ansicht === 'u' ? '#fff2b0' : '#d6382e', 2);
    });
  }
  if (name === 'laterne' || name === 'ampel') return bild(40, 96, 20, 90, (g) => {
    schatten(g, 20, 90, 8); g.fillStyle = '#39424a'; g.fillRect(18, 24, 4, 66);
    if (name === 'ampel') { kasten(g, 11, 4, 18, 42, '#2b3036', 5); } else { kasten(g, 11, 8, 18, 18, '#ffe9a6', 6); }
  });
  if (name === 'buendel') return bild(70, 40, 35, 32, (g) => { schatten(g, 33, 30, 28); kasten(g, 5, 10, 58, 20, '#4f7d97', 10); g.strokeStyle = '#d8c08a'; g.lineWidth = 3; for (const x of [20, 46]) { g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 30); g.stroke(); } });
  if (name === 'automat') return bild(48, 78, 24, 72, (g) => {
    schatten(g, 24, 72, 22); kasten(g, 5, 6, 38, 66, '#e0d2b6', 3);
    const f = (farbe, x, y, b, h) => { g.fillStyle = farbe; g.fillRect(x, y, b, h); };
    f('#1c5c74', 7, 8, 34, 14); f('#ffd24a', 21, 10, 6, 10); f('#ffd24a', 18, 12, 12, 2); f('#ffd24a', 18, 16, 12, 2);
    f('#1d1520', 10, 26, 28, 18); f('#6fd0a8', 12, 28, 24, 14); f('#2f6a55', 14, 31, 16, 2); f('#2f6a55', 14, 36, 12, 2);
    f('#7a7370', 10, 48, 16, 12); for (const y of [50, 54]) for (const x of [12, 16, 20]) f('#fff2d2', x, y, 3, 3);
    f('#1d1520', 29, 50, 9, 3); f('#1d1520', 10, 63, 28, 4); f('#75904d', 14, 62, 20, 3);
  });
  const mass = { frachter: [430, 120], boot: [120, 60], flugzeug: [220, 110], kran: [130, 230], brunnen: [140, 130], container_a: [144, 78], container_b: [144, 78], stand_a: [100, 96], stand_b: [100, 96], kisten: [80, 66], kiste: [42, 44], bank: [66, 34], liegestuhl: [36, 50], telefonzelle: [42, 82], schild: [34, 48], zaun_h: [50, 30], zaun_v: [12, 66], fels: [48, 36], blumen: [40, 26], muell: [28, 34], hydrant: [18, 28], fass: [30, 40], briefkasten: [16, 40], muelltonne: [30, 40], einkaufswagen: [36, 34], gartenstuhl: [32, 36], sofa: [78, 44], hantelbank: [70, 34], kaktus: [28, 48] }[name] ?? [28, 24];
  const f = { fels: '#a59d90', blumen: '#e8658f', kaktus: '#4d9a55', container_a: '#c8553d', container_b: '#3d7fa8', brunnen: '#cfc4ae', frachter: '#3d5a7a', boot: '#f3ead8', flugzeug: '#eef1f4', liegestuhl: '#f0f0e6', telefonzelle: '#d6382e', hydrant: '#d6382e', muell: '#5c7f6b', briefkasten: '#f3ead6', muelltonne: '#41404b', einkaufswagen: '#b9b2a8', gartenstuhl: '#e0d2b6', sofa: '#a8705f', hantelbank: '#5a5a63', kran: '#e8b13a' }[name] ?? '#b9824a';
  return bild(mass[0] + 12, mass[1] + 12, mass[0] / 2 + 6, mass[1] + 5, (g) => {
    schatten(g, mass[0] / 2 + 6, mass[1] + 5, mass[0] * 0.5);
    if (name === 'blumen') { for (let i = 0; i < 9; i++) { g.fillStyle = ['#ff6f91', '#ffd23f', '#fff', '#b58bff'][i % 4]; g.beginPath(); g.arc(8 + streuwert(i, 1) * 36, 10 + streuwert(i, 2) * 18, 4, 0, TAU); g.fill(); } return; }
    if (name === 'kran') { for (const x of [16, 110]) kasten(g, x, 60, 12, 170, f); kasten(g, 4, 40, 130, 18, f); kasten(g, 60, 4, 12, 40, f); return; }
    kasten(g, 6, 5, mass[0], mass[1], f, Math.min(10, mass[1] / 4)); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(9, 8, mass[0] - 6, mass[1] * 0.3);
  });
}

// ---------- Hilfen fürs Zeichnen ----------

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const EIGEN = '#ffd24a', FEIND = '#ff4d43';
function gruppenfarbe(besitzer) {
  if (!besitzer) return null;
  const fest = { ich: EIGEN, vipern: '#3fcf6e', krone: '#b57bff', polizei: '#4f8dff' }[besitzer];
  return fest ?? `hsl(${(Math.abs([...String(besitzer)].reduce((s, c) => (s * 33 + c.charCodeAt(0)) | 0, 5)) % 300) + 160} 80% 62%)`;
}

const ZEICHEN = {
  versteck: ['#5b8c5a', (g) => { g.moveTo(-8, 0); g.lineTo(0, -8); g.lineTo(8, 0); g.moveTo(-5.5, -1); g.lineTo(-5.5, 7); g.lineTo(5.5, 7); g.lineTo(5.5, -1); }],
  kontakt: ['#3d9ad1', (g) => { for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; g.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); g.lineTo(-Math.cos(a) * 8, -Math.sin(a) * 8); } }],
  waffen: ['#8a4b3c', (g) => { g.moveTo(-8, -3); g.lineTo(8, -3); g.moveTo(-5, -3); g.lineTo(-7, 6); g.moveTo(-1, -3); g.lineTo(-2, 2); g.lineTo(-5, 2); }],
  polizei: ['#3667c9', (g) => { g.moveTo(0, -8); g.lineTo(7, -5); g.quadraticCurveTo(7, 5, 0, 8); g.quadraticCurveTo(-7, 5, -7, -5); g.closePath(); }],
  geld: ['#2e9e67', (g) => { g.moveTo(5, -5); g.quadraticCurveTo(0, -8, -4, -5); g.quadraticCurveTo(-6, -1, 0, 0); g.quadraticCurveTo(6, 1, 4, 5); g.quadraticCurveTo(0, 8, -5, 5); g.moveTo(0, -9); g.lineTo(0, 9); }],
  stern: ['#c98a1e', (g) => { for (let i = 0; i <= 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 3.6 : 8; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } }],
  boerse: ['#2f7f8f', (g) => { g.moveTo(-8, 5); g.lineTo(-3, -1); g.lineTo(1, 3); g.lineTo(8, -6); g.moveTo(3, -6); g.lineTo(8, -6); g.lineTo(8, -1); }],
  kasino: ['#c43a6b', (g) => { g.moveTo(0, -8); g.lineTo(7, 0); g.lineTo(0, 8); g.lineTo(-7, 0); g.closePath(); }],
  flugplatz: ['#5d7fb8', (g) => { g.moveTo(0, -8); g.lineTo(0, 7); g.moveTo(-8, 1); g.lineTo(0, -3); g.lineTo(8, 1); g.moveTo(-3, 7); g.lineTo(3, 7); }],
  boot: ['#2d8fa5', (g) => { g.moveTo(-8, 2); g.lineTo(8, 2); g.lineTo(5, 7); g.lineTo(-5, 7); g.closePath(); g.moveTo(0, 2); g.lineTo(0, -8); g.lineTo(6, -1); g.lineTo(0, -1); }],
  klub: ['#a33fc4', (g) => { g.moveTo(-3, 6); g.lineTo(-3, -6); g.lineTo(6, -8); g.lineTo(6, 4); g.moveTo(-3, 6); g.arc(-5.5, 6, 2.5, 0, TAU); g.moveTo(6, 4); g.arc(3.5, 4, 2.5, 0, TAU); }],
  auto: ['#d06a2c', (g) => { g.moveTo(-8, 4); g.lineTo(-8, 0); g.lineTo(-4, -5); g.lineTo(4, -5); g.lineTo(8, 0); g.lineTo(8, 4); g.closePath(); g.moveTo(-6.5, 6); g.arc(-5, 5, 1.6, 0, TAU); g.moveTo(6.6, 6); g.arc(5, 5, 1.6, 0, TAU); }],
  natur: ['#3f8248', (g) => { g.moveTo(0, -8); g.lineTo(6, 2); g.lineTo(-6, 2); g.closePath(); g.moveTo(0, 2); g.lineTo(0, 8); }],
  funk: ['#7a5bd0', (g) => { g.moveTo(0, 8); g.lineTo(0, -2); g.moveTo(3, -5); g.arc(0, -3, 3, -0.6, 0.6); g.moveTo(6, -7); g.arc(0, -3, 7, -0.6, 0.6); g.moveTo(-6, 1); g.arc(0, -3, 7, Math.PI - 0.6, Math.PI + 0.6); }],
  essen: ['#b65236', (g) => { g.moveTo(-4, -8); g.lineTo(-4, 8); g.moveTo(-7, -8); g.lineTo(-7, -3); g.lineTo(-1, -3); g.lineTo(-1, -8); g.moveTo(5, 8); g.lineTo(5, -8); g.quadraticCurveTo(9, -4, 5, 1); }],
  glas: ['#93588c', (g) => { g.moveTo(-7, -7); g.lineTo(7, -7); g.lineTo(0, 1); g.closePath(); g.moveTo(0, 1); g.lineTo(0, 7); g.moveTo(-4, 7); g.lineTo(4, 7); }],
  kreuz: ['#6d6a75', (g) => { g.moveTo(0, -8); g.lineTo(0, 8); g.moveTo(-5, -3); g.lineTo(5, -3); }],
  film: ['#5c3566', (g) => { g.rect(-8, -5, 11, 10); g.moveTo(3, -1); g.lineTo(8, -5); g.lineTo(8, 5); g.lineTo(3, 1); }],
  zug: ['#3e5788', (g) => { g.roundRect(-6, -8, 12, 12, 2); g.moveTo(-6, -2); g.lineTo(6, -2); g.moveTo(-4, 4); g.lineTo(-7, 8); g.moveTo(4, 4); g.lineTo(7, 8); }],
  labor: ['#4f9d8d', (g) => { g.moveTo(-2, -8); g.lineTo(-2, -2); g.lineTo(-7, 7); g.lineTo(7, 7); g.lineTo(2, -2); g.lineTo(2, -8); g.moveTo(-4, -8); g.lineTo(4, -8); }],
};
const ORTSZEICHEN = { automat: 'geld', eckladen: 'geld', wache: 'polizei', terminal: 'flugplatz', hotel: 'stern', werkstatt: 'auto', tankstelle: 'auto', huegel: 'funk', universitaet: 'stern', schule: 'stern', restaurant: 'essen', diner: 'essen', bar: 'glas', kirche: 'kreuz', kino: 'film', strand: 'natur', bahnhof: 'zug', gueterbahnhof: 'zug', pirat: 'funk', rathaus: 'stern', kaserne: 'stern', bank: 'geld', laden: 'geld', autohaus: 'auto', maut: 'auto', bootssteg: 'boot', wald: 'natur', sumpf: 'natur', klippen: 'natur', radio: 'funk', dorf: 'versteck' };

const ERSATZBILD = { hochhaus_c: 'hochhaus_a', hochhaus_d: 'hochhaus_b', hochhaus_e: 'hochhaus_b', hochhaus_f: 'hochhaus_a', hochhaus_g: 'hochhaus_b', buero_b: 'buero_a', parkhaus: 'lagerhalle' };
const BAUBILDER = { wohnhaus: ['haus_a', 'haus_b'], laden: ['laden_a', 'laden_b'], lager: ['lagerhalle'] };
const NEON = { klub: [PALETTE.licht[4], PALETTE.licht[5]], kasino: [PALETTE.licht[2], PALETTE.licht[3]], hotel: [PALETTE.licht[1], PALETTE.licht[5]] };
const WOHNHAUS = /^(haus_|reihenhaus|hochhaus(?!_[cdeg])|wohnblock|villa|versteck|huette|wohnhaus)/;
const werteListe = (m) => (!m ? [] : Array.isArray(m) ? m : m.values ? [...m.values()] : Object.values(m));

export class Buehne {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false });
    this.klein = leinwand(1, 1); this.k = this.klein.getContext('2d', { alpha: false });
    this.kamera = { x: 0, y: 0, karte: null };
    this.versatz = { x: 0, y: 0 };
    this.zoomFaktor = 1;
    this.ausschnitt = [28, 18]; // höchstens so viele Felder an der langen und an der kurzen Seite
    this.blick = { x: 0, y: 0 };
    this.zeit = 0;
    this.sprites = new Map(); this.ersatz = new Map(); this.figurenbilder = new Map();
    this.boeden = new Map(); this.kacheln = new Map(); this.welten = new Map();
    this.gang = new Map(); this.schilder = new Map(); this.bilder = new Map();
    this.effekte = []; this.spuren = [];
    this.viertelname = { id: null, seit: 9 };
    this.szene = null;
  }

  // Bilder laden; Fehlendes wird durch Platzhalter ersetzt. Erneuter Aufruf holt Nachgeliefertes.
  async laden(fortschritt = () => {}) {
    const adresse = (p) => new URL(`../../${p}`, import.meta.url).href;
    const json = async (p) => { try { const a = await fetch(adresse(p)); return a.ok ? await a.json() : null; } catch { return null; } };
    const bild = (p) => new Promise((ok) => { const b = new Image(); b.onload = () => (b.decode ? b.decode().then(() => ok(b), () => ok(b)) : ok(b)); b.onerror = () => ok(null); b.src = adresse(p); });
    const [bauten, figuren] = await Promise.all([json('bilder/bauten.json'), json('bilder/figuren.json')]);
    this.baukasten ??= (await import('../leute/baukasten.js').catch(() => null))?.figurBild ?? null;
    const namen = figuren?.aussehen ?? [], gesamt = namen.length + 2;
    let fertig = 0;
    const schritt = () => fortschritt(Math.min(1, ++fertig / gesamt));
    // Passt nicht alles in einen Atlas, nennt der Eintrag seine `datei`
    const blaetter = new Map();
    const blatt = (n) => blaetter.get(n) ?? blaetter.set(n, bild(`bilder/${n}`)).get(n);
    const atlas = Promise.all(Object.entries(bauten?.bilder ?? {}).map(async ([n, e]) => {
      const b = await blatt(e.datei ?? 'bauten.webp');
      if (b) this.sprites.set(n, this.gerastet({ bild: b, ...e, s: bauten.massstab ?? 2 }, n));
    })).then(schritt);
    const b = figuren ?? { breite: 24, hoehe: 40, ankerX: 12, ankerY: 37, massstab: 0.5, spalten: 9, animationen: { gehen: [0, 6], stehen: [6, 1], zielen: [7, 1], liegen: [8, 1] }, zeilen: ['unten', 'links', 'rechts', 'oben'] };
    const f = FEIN / b.massstab;
    this.bogen = { ...b, breite: Math.round(b.breite * f), hoehe: Math.round(b.hoehe * f), ankerX: Math.round(b.ankerX * f), ankerY: Math.round(b.ankerY * f) };
    await Promise.all([atlas, ...namen.map(async (n) => {
      const q = await bild(`bilder/figuren/${n}.webp`);
      if (q) this.figurenbilder.set(n, f === 1 ? q : verpixele(q, 0, 0, q.width, q.height, Math.round(q.width / b.breite) * this.bogen.breite, Math.round(q.height / b.hoehe) * this.bogen.hoehe));
      schritt();
    })]);
    this.texturen ??= baueTexturen();
    this.welten.clear(); // Sprites können sich geändert haben
    this.boden('stadt');
    schritt();
  }

  // Bilder in anderer Auflösung auf Kunstpixel bringen; Maße danach immer in Kunstpixeln
  gerastet(e, name) {
    const f = FEIN / e.s, w = Math.round(e.w * f), h = Math.round(e.h * f);
    const s = f === 1 ? { ...e } : { ...e, bild: verpixele(e.bild, e.x, e.y, e.w, e.h, w, h), x: 0, y: 0, w, h, ax: Math.round(e.ax * f), ay: Math.round(e.ay * f), licht: undefined };
    s.flach = e.flach || name === 'landebahn';
    return s;
  }

  boden(id) {
    if (!this.boeden.has(id)) this.boeden.set(id, new Boden(KARTEN[id], this.texturen));
    return this.boeden.get(id);
  }

  // Kleines Bild der ganzen Karte (1/8 Größe), z. B. für die Übersichtskarte
  uebersicht(id) { return this.boden(id).uebersicht; }

  // Spielarten der Lokale (klub_b …) zeigen das Grundbild, solange ihr eigenes fehlt
  bildname(name) { return this.sprites.has(name) ? name : ERSATZBILD[name] ?? name.replace(/^(klub|bar|restaurant|diner)_\w$/, '$1'); }

  sprite(name) {
    const s = this.sprites.get(name) ?? this.sprites.get(this.bildname(name));
    if (s) return s;
    if (!this.ersatz.has(name)) this.ersatz.set(name, this.gerastet(platzhalter(name), name));
    return this.ersatz.get(name);
  }

  // Selbst gezeichnete Bildchen nur einmal bauen
  gemerkt(schluessel, bauen) {
    if (!this.bilder.has(schluessel)) this.bilder.set(schluessel, bauen());
    return this.bilder.get(schluessel);
  }

  // Feste Dinge einer Karte mit allem, was je Bild gebraucht wird; x0, y0, b, h in Kunstpixeln
  welt(id) {
    if (this.welten.has(id)) return this.welten.get(id);
    const karte = KARTEN[id];
    const dinge = karte.objekte.map((o) => {
      const s = this.sprite(o.bild);
      return {
        ...o, s, x0: kunst(o.x) - s.ax, y0: kunst(o.y) - s.ay, b: s.w, h: s.h, haus: GEBAEUDE[o.bild], sicht: 1,
        baum: /^(baum|palme)/.test(o.bild), wiege: /^(baum|palme|busch|banane)/.test(o.bild) ? streuwert(o.x, o.y, 3) * TAU : 0, saat: streuwert(o.x, o.y, 5),
      };
    });
    const tuer = {}, jeTuer = new Map(dinge.filter((d) => d.tuer).map((d) => [d.tuer, d]));
    for (const [n, o] of Object.entries(karte.orte)) {
      const t = (karte.tueren ?? []).find((q) => Math.abs(q.x - o.x) < 60 && Math.abs(q.y - o.y) < 60);
      tuer[n] = (t && jeTuer.get(t.id)) ?? null;
    }
    // Häuser, die man antippen kann: zu verkaufen, gekauft oder ein Zuhause
    const wohnen = (karte.tueren ?? []).filter((t) => t.wohnungen).map((t) => ({ t, d: jeTuer.get(t.id) }));
    const w = { dinge, flach: dinge.filter((d) => d.flach), tuer, wohnen, groesste: Math.max(...dinge.map((d) => d.h)) * 2 };
    this.welten.set(id, w);
    return w;
  }

  // ---------- Umrechnung und Treffer ----------

  zuWelt(cx, cy) {
    const r = this.canvas.getBoundingClientRect(), z = this.zoom ?? 1;
    return { x: (cx - r.left) / z + this.links, y: (cy - r.top) / z + this.oben };
  }

  figurBei(cx, cy) {
    const p = this.zuWelt(cx, cy), luft = Math.max(16, 22 / (this.zoom ?? 1));
    let beste = null, weite = Infinity;
    for (const f of this.szene?.figuren ?? []) {
      if (f.id === this.szene.ich || (f.karte && f.karte !== this.szene.karte)) continue;
      const o = this.gang.get(f.id) ?? f, dx = Math.max(0, Math.abs(p.x - o.x) - 14), dy = Math.max(0, o.y - 60 - p.y, p.y - o.y - 6), d = Math.hypot(dx, dy);
      if (d < luft && d < weite) { weite = d; beste = f.id; }
      else if (d === 0 && weite === 0 && o.y > (this.gang.get(beste)?.y ?? 0)) beste = f.id;
    }
    return beste;
  }

  fahrzeugBei(cx, cy) {
    const p = this.zuWelt(cx, cy), luft = Math.max(34, 26 / (this.zoom ?? 1)) + 14;
    let beste = null, weite = luft;
    for (const f of [...werteListe(this.szene?.fahrzeuge), ...werteListe(this.szene?.autos)]) {
      const d = Math.hypot((p.x - f.x) * 0.75, p.y - (f.y - 8));
      if (d < weite) { weite = d; beste = f.id; }
    }
    return beste;
  }

  buendelBei(cx, cy) {
    const p = this.zuWelt(cx, cy), luft = Math.max(34, 26 / (this.zoom ?? 1));
    return werteListe(this.szene?.buendel).find((b) => (!b.karte || b.karte === this.szene.karte) && Math.hypot(p.x - b.x, p.y - (b.y - 10)) < luft)?.id ?? null;
  }

  ortBei(cx, cy) {
    if (!this.szene) return null;
    const p = this.zuWelt(cx, cy), karte = KARTEN[this.szene.karte], w = this.welt(this.szene.karte), luft = Math.max(26, 26 / this.zoom);
    for (const [id, o] of Object.entries(karte.orte)) {
      const m = this.markenort(w, id, o);
      if (Math.hypot(p.x - m.x, p.y - m.y) < luft || Math.hypot(p.x - o.x, p.y - o.y) < luft) return id;
    }
    for (const [id, o] of Object.entries(karte.orte)) {
      const t = w.tuer[id];
      if (t && Math.abs(p.x - t.x) < t.haus[0] * 24 && p.y < t.y + 10 && p.y > t.y - t.haus[1] * FELD) return id;
    }
    for (const { t, d } of w.wohnen) {
      if ((t.kaeuflich || t.zuhause || this.szene.haeuser?.has?.(t.id)) && ((Math.abs(p.x - d.x) < d.haus[0] * 24 && p.y < d.y + 14 && p.y > d.y - d.haus[1] * FELD) || Math.hypot(p.x - t.x, p.y - t.y) < luft)) return t.id;
    }
    return [...karte.bauplaetze, ...karte.felder].find((b) => Math.abs(p.x - b.x) < b.felder[0] * 24 && p.y < b.y + 12 && p.y > b.y - b.felder[1] * FELD)?.id ?? null;
  }

  /** Trifft der Finger das Schild eines Ortes? Es geht vor Leuten und Autos, die davorstehen. */
  schildBei(cx, cy) {
    if (!this.szene) return null;
    const p = this.zuWelt(cx, cy), w = this.welt(this.szene.karte), luft = Math.max(20, 22 / this.zoom);
    for (const [id, o] of Object.entries(KARTEN[this.szene.karte].orte)) { const m = this.markenort(w, id, o); if (Math.hypot(p.x - m.x, p.y - m.y) < luft) return id; }
    return null;
  }

  markenort(w, id, o) {
    const t = w.tuer[id];
    return t ? { x: t.x, y: t.y - 96 } : { x: o.x, y: o.y - (id.startsWith('automat') ? 100 : 62) };
  }

  // ---------- Ein Bild ----------

  zeichnen(szene, dt) {
    if (!this.texturen || !KARTEN[szene.karte]) return;
    // Eigene Autos und die Kamera folgen der geglätteten Lage, nicht den festen Rechenschritten
    const glatt = (a) => (a?.anzeige ? { ...a, ...a.anzeige } : a), auto = glatt(szene.auto);
    szene = { ...szene, auto, kamera: szene.auto && szene.kamera === szene.auto ? auto : szene.kamera, autos: szene.autos && werteListe(szene.autos).map(glatt) };
    dt = klemme(dt || 0, 0, 0.1);
    this.zeit += dt; this.szene = szene; this.dt = dt;
    const { g, canvas, k } = this;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1), B = canvas.clientWidth || canvas.width, H = canvas.clientHeight || canvas.height;
    this.handy = Math.min(B, H) < 520;
    this.dpr = dpr; this.B = B; this.H = H;
    this.spare();
    this.fuehreKamera(szene, dt);
    this.bildnr = (this.bildnr ?? 0) + 1; this.neueBoegen = 0;

    k.setTransform(1, 0, 0, 1, 0, 0); k.globalAlpha = 1; k.globalCompositeOperation = 'source-over'; k.imageSmoothingEnabled = false;
    k.setTransform(1, 0, 0, 1, -this.ox, -this.oy);
    this.malKacheln(k, szene);
    this.gebiete(k, szene);
    this.sammleSpuren(szene);
    this.malSpuren(k);
    this.ringe(k, szene);
    this.malDinge(k, szene);
    this.leitungen(k, szene.karte);
    this.neueEffekte(szene);
    this.malEffekte(k, dt);
    if (szene.karte === 'hochland') this.nebel(k);
    this.beleuchte(k, szene);
    this.leuchtendes(k, szene);

    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = false;
    g.drawImage(this.klein, 0, 0, this.kb * this.mal, this.kh * this.mal);
    g.imageSmoothingEnabled = true;
    this.beschrifte(g, szene);
  }

  // Stufe 1 (kleiner Schirm): weniger Lichter, grobe Lichtkarte. Stufe 2 (gemessen langsam): dazu weniger Bildpunkte.
  // Es geht nur aufwärts, sonst springt das Bild hin und her.
  spare() {
    const jetzt = performance.now(), dauer = jetzt - (this.letztesBild ?? jetzt);
    this.letztesBild = jetzt;
    this.sparsam = Math.max(this.sparsam ?? 0, this.handy ? 1 : 0);
    if (this.sparsam > 1 || dauer <= 0 || dauer > 250 || this.bodenFehlt) return;
    this.zeiten = this.zeiten ?? { n: 0, summe: 0 };
    this.zeiten.summe += dauer;
    if (++this.zeiten.n < 90) return;
    if (this.zeiten.summe / this.zeiten.n > 24) this.sparsam++;
    this.zeiten = null;
  }

  // Ganze Kunstpixel, ganzzahlig vergrößert. Kamera und Spielfigur runden gleich, deshalb zittert die Figur nicht
  fuehreKamera(szene, dt) {
    const karte = KARTEN[szene.karte], k = this.kamera, v = this.versatz, fahrt = szene.auto ?? null, cb = Math.round(this.B * this.dpr), ch = Math.round(this.H * this.dpr);
    const zufuss = Math.max(1, Math.round(Math.floor(Math.min(cb / 230, ch / 276)) * this.zoomFaktor));
    // Überall sieht man etwa gleich viel, am Steuer ein Viertel mehr; größere Fenster vergrößern das Bild
    const [lang, kurz] = this.ausschnitt.map((n) => n * 24 * (fahrt ? 1.25 : 1));
    this.mal = Math.max(1, fahrt ? Math.round(zufuss * 0.7) : zufuss, Math.ceil(Math.max(cb, ch) / lang - 0.04), Math.ceil(Math.min(cb, ch) / kurz - 0.04), Math.ceil(cb / (karte.breite * 24)), Math.ceil(ch / (karte.hoehe * 24)));
    this.zoom = (this.mal * FEIN) / this.dpr;
    if (this.sparsam > 1) { const voll = this.mal; this.mal = Math.max(1, Math.round(voll * 0.6)); this.dpr *= this.mal / voll; }
    const breit = Math.round(this.B * this.dpr), hoch = Math.round(this.H * this.dpr);
    if (this.canvas.width !== breit || this.canvas.height !== hoch) { this.canvas.width = breit; this.canvas.height = hoch; }
    this.kb = Math.ceil(breit / this.mal); this.kh = Math.ceil(hoch / this.mal);
    if (this.klein.width !== this.kb || this.klein.height !== this.kh) { this.klein.width = this.kb; this.klein.height = this.kh; }
    const zx = szene.kamera?.x ?? 0, zy = szene.kamera?.y ?? 0, voraus = fahrt ? klemme((fahrt.tempo ?? 0) * 0.42, -60, 190) : 0, traege = 1 - Math.exp(-dt * 2);
    this.blick.x += ((fahrt ? Math.cos(fahrt.winkel ?? 0) * voraus : 0) - this.blick.x) * traege;
    this.blick.y += ((fahrt ? Math.sin(fahrt.winkel ?? 0) * voraus : -24) - this.blick.y) * traege;
    if (k.karte !== szene.karte || Math.hypot(k.x - zx, k.y - zy) > 900) { k.x = zx; k.y = zy; k.karte = szene.karte; v.x = 0; v.y = -12; this.blick.x = 0; this.blick.y = -24; this.effekte.length = 0; this.spuren.length = 0; this.gang.clear(); }
    const f = 1 - Math.exp(-dt * (fahrt ? 12 : 7));
    k.x += (zx - k.x) * f; k.y += (zy - k.y) * f;
    for (const [a, z] of [['x', zx], ['y', zy]]) { const soll = (k[a] - z + this.blick[a]) * FEIN; if (Math.abs(soll - v[a]) > 0.8) v[a] = Math.round(soll); }
    this.ox = klemme(kunst(zx) + v.x - (this.kb >> 1), 0, karte.breite * 24 - this.kb);
    this.oy = klemme(kunst(zy) + v.y - (this.kh >> 1), 0, karte.hoehe * 24 - this.kh);
    this.links = this.ox * 2; this.oben = this.oy * 2; this.rechts = (this.ox + this.kb) * 2; this.unten = (this.oy + this.kh) * 2;
  }

  // ---------- Bodenkacheln: bei Bedarf in kleinen Schritten malen ----------

  malKacheln(g, szene) {
    const karte = KARTEN[szene.karte], boden = this.boden(szene.karte), K = KACHEL, W = K * 2;
    const stufenschluessel = (x, y) => karte.viertel.filter((v) => v.x < x + W && v.x + v.b > x && v.y < y + W && v.y + v.h > y).map((v) => szene.strassen?.get?.(v.id) ?? 1).join('');
    const i0 = Math.floor(this.ox / K), i1 = Math.floor((this.ox + this.kb - 1) / K), j0 = Math.floor(this.oy / K), j1 = Math.floor((this.oy + this.kh - 1) / K);
    const imax = Math.ceil((karte.breite * 24) / K) - 1, jmax = Math.ceil((karte.hoehe * 24) / K) - 1;
    const offen = [], mx = (this.ox + this.kb / 2) / K - 0.5, my = (this.oy + this.kh / 2) / K - 0.5, welle = Math.floor(this.zeit * 1.6) & 1;
    let fehlt = false;
    for (let j = Math.max(0, j0 - 1); j <= Math.min(jmax, j1 + 1); j++) {
      for (let i = Math.max(0, i0 - 1); i <= Math.min(imax, i1 + 1); i++) {
        const sichtbar = i >= i0 && i <= i1 && j >= j0 && j <= j1, schluessel = `${szene.karte}:${i}:${j}`, X = i * K, Y = j * K;
        const k = this.kacheln.get(schluessel), stand = stufenschluessel(X * 2, Y * 2);
        if (k) k.zuletzt = this.bildnr;
        if (!k || k.stand !== stand) { offen.push({ schluessel, X, Y, stand, wert: Math.hypot(i - mx, j - my) + (sichtbar ? 0 : 50) + (k ? 20 : 0) }); if (sichtbar && !k) fehlt = true; }
        if (!sichtbar) continue;
        if (!k) { g.drawImage(boden.uebersicht, X / 4, Y / 4, K / 4, K / 4, X, Y, K, K); continue; }
        if (k.nass) { this.wellen ??= this.texturen.wasser.map((c) => this.k.createPattern(c, 'repeat')); g.fillStyle = this.wellen[Math.floor(this.zeit * 3) & 3]; g.fillRect(X, Y, K, K); }
        g.drawImage(k.bild, X, Y);
        if (k.schaum) g.drawImage(k.schaum[welle], X, Y);
      }
    }
    if (this.arbeit && !offen.some((o) => o.schluessel === this.arbeit.schluessel && o.stand === this.arbeit.stand)) this.arbeit = null;
    this.bodenFehlt = fehlt;
    const frist = performance.now() + (fehlt ? 12 : this.sparsam ? 1 : 2);
    while (offen.length || this.arbeit) {
      if (!this.arbeit) {
        offen.sort((a, b) => a.wert - b.wert);
        this.arbeit = { ...offen[0], lauf: boden.male(offen[0].X, offen[0].Y, szene.strassen) };
      }
      const s = this.arbeit.lauf.next();
      if (s.done) {
        const { schluessel, stand } = this.arbeit;
        this.kacheln.set(schluessel, { ...s.value, stand, zuletzt: this.bildnr });
        offen.splice(offen.findIndex((o) => o.schluessel === schluessel), 1);
        this.arbeit = null;
        this.raeumeKacheln();
      }
      if (performance.now() > frist) break;
    }
  }

  // Höchstens 48 MB Bodenbilder (Handy 28), am Ufer zählt der Schaum mit; was am längsten nicht zu sehen war, geht zuerst
  raeumeKacheln() {
    const kosten = (k) => (k.schaum ? 3 : 1) * KACHEL * KACHEL * 4, grenze = (this.handy ? 28 : 48) * 1048576;
    let summe = 0;
    for (const k of this.kacheln.values()) summe += kosten(k);
    if (summe <= grenze) return;
    for (const [n, k] of [...this.kacheln].sort((a, b) => a[1].zuletzt - b[1].zuletzt)) {
      if (summe <= grenze * 0.9 || k.zuletzt >= this.bildnr - 1) break;
      summe -= kosten(k);
      for (const c of [k.bild, ...(k.schaum ?? [])]) if (c) { c.width = 0; c.height = 0; }
      this.kacheln.delete(n);
    }
  }

  sichtbar(x, y, rand = 60) { return x > this.links - rand && x < this.rechts + rand && y > this.oben - rand && y < this.unten + rand; }

  // Grenzen nur, wo gerade gestritten wird, als feine Strichlinie
  gebiete(g, szene) {
    for (const v of KARTEN[szene.karte].viertel) {
      const gebiet = szene.gebiete?.get?.(v.id), farbe = gruppenfarbe(gebiet?.besitzer), streit = gebiet?.besitzer === 'ich' ? gebiet.einfluss < 25 : (gebiet?.anteil ?? 0) >= 8;
      if (!farbe || !(streit || szene.grenzen) || v.id === 'umland' || v.x > this.rechts || v.x + v.b < this.links || v.y > this.unten || v.y + v.h < this.oben) continue;
      const x = kunst(v.x), y = kunst(v.y), b = kunst(v.b), h = kunst(v.h);
      // Zwei Nachbarn haben dieselbe Linie: jeder zeichnet knapp innen, dunkler Fuß macht sie auf hellem Pflaster lesbar
      for (const [ton, a, n] of [[PALETTE.umriss[0], 0.35, 1], [farbe, 0.8, 0]]) {
        g.fillStyle = ton; g.globalAlpha = a;
        for (let i = 0; i < b; i += 14) { g.fillRect(x + i + n, y + 1 + n, 7, 2); g.fillRect(x + i + n, y + h - 3 + n, 7, 2); }
        for (let i = 0; i < h; i += 14) { g.fillRect(x + 1 + n, y + i + n, 2, 7); g.fillRect(x + b - 3 + n, y + i + n, 2, 7); }
      }
    }
    g.globalAlpha = 1;
  }

  // ---------- Reifenspuren und Staub ----------

  sammleSpuren(szene) {
    const autos = [...werteListe(szene.autos), ...(szene.auto ? [szene.auto] : [])];
    this.reifen ??= new Map();
    for (const a of autos) {
      const w = a.winkel ?? 0, vorher = this.reifen.get(a.id), c = Math.cos(w), s = Math.sin(w);
      const rad = [-1, 1].map((k) => ({ x: a.x - c * 26 - s * 13 * k, y: a.y - s * 26 + c * 13 * k }));
      this.reifen.set(a.id, rad);
      if (!vorher || !(Math.abs(a.tempo) > 20) || Math.hypot(rad[0].x - vorher[0].x, rad[0].y - vorher[0].y) > 80) continue;
      const u = untergrund(szene.karte, a.x, a.y), weich = !['schnell', 'haupt', 'neben', 'gehweg', 'platz'].includes(u);
      if (a.rutscht || (a.bremst && Math.abs(a.tempo) > 90) || weich) rad.forEach((r, i) => this.spuren.push({ a: vorher[i], b: r, alter: 0, farbe: weich ? '#7d5438' : '#2f2230', stark: a.rutscht ? 0.5 : weich ? 0.16 : 0.32 }));
      if (this.spuren.length > 420) this.spuren.splice(0, this.spuren.length - 420);
      if ((weich || a.rutscht) && Math.random() < this.dt * (weich ? 16 : 26) && this.effekte.length < 90) this.effekte.push({ typ: 'staub', x: rad[0].x, y: rad[0].y, alter: 0, dauer: 0.8, farbe: weich ? '#c79a64' : '#b9b2a8', saat: Math.random() });
    }
  }

  malSpuren(g) {
    for (const s of this.spuren) {
      s.alter += this.dt;
      if (s.alter > 14 || !this.sichtbar(s.a.x, s.a.y)) continue;
      g.globalAlpha = s.stark * (s.alter < 7 ? 1 : 0.5); g.fillStyle = s.farbe;
      linie(g, s.a.x * FEIN, s.a.y * FEIN, s.b.x * FEIN, s.b.y * FEIN, 2);
    }
    while (this.spuren[0]?.alter > 14) this.spuren.shift();
    g.globalAlpha = 1;
  }

  // ---------- Figuren ----------

  // Gezeigte Position und Schrittphase; ruckelnde Netzpositionen werden geglättet
  schritt(f) {
    let s = this.gang.get(f.id);
    if (!s) { s = { x: f.x, y: f.y, weg: streuwert(f.x | 0, f.y | 0) * 50, ruhe: 1 }; this.gang.set(f.id, s); }
    s.bild = this.bildnr;
    const fremd = f.besitzer && !['ich', 'vipern', 'krone', 'polizei'].includes(f.besitzer), weit = Math.hypot(f.x - s.x, f.y - s.y);
    const k = fremd && weit < 260 ? 1 - Math.exp(-this.dt * 9) : 1, dx = (f.x - s.x) * k, dy = (f.y - s.y) * k, l = Math.hypot(dx, dy);
    s.x += dx; s.y += dy;
    if (l < 120) s.weg += l;
    s.ruhe = l > 0.05 ? 0 : s.ruhe + this.dt;
    return s;
  }

  ringe(g, szene) {
    this.leute = [];
    for (const f of szene.figuren ?? []) {
      if (f.karte && f.karte !== szene.karte) continue;
      if (f.id === szene.ich && szene.auto) continue;
      const s = this.schritt(f);
      if (!this.sichtbar(s.x, s.y, 90)) continue;
      const fremd = f.besitzer && !['ich', 'vipern', 'krone', 'polizei'].includes(f.besitzer);
      this.leute.push({ f, s, x: s.x, y: s.y, fremd, ring: f.feind || f.stoert ? FEIND : fremd && f.art === 'dealer' ? '#ff9a3c' : f.ring && !fremd ? f.ring : f.besitzer === 'ich' ? EIGEN : fremd ? '#6f92b8' : null });
    }
    if (this.bildnr % 200 === 0) for (const [id, s] of this.gang) if (s.bild < this.bildnr - 200) this.gang.delete(id);
    for (const { f, x, y, ring } of this.leute) {
      const px = kunst(x), py = kunst(y);
      if (f.animation !== 'liegen') { g.globalAlpha = 0.35; mittig(g, ellipse(8, 3, PALETTE.umriss[0]), px + 1, py); }
      if (ring) { if (!this.sparsam) { g.globalAlpha = 0.25; mittig(g, ellipse(9, 4, ring), px, py); } g.globalAlpha = 1; mittig(g, ellipse(10, 5, ring, 1), px, py); if (f.fuehrt) mittig(g, ellipse(13, 7, ring, 1), px, py); }
      g.globalAlpha = 1;
      if (f.id === szene.auswahl) mittig(g, ellipse(13, 7, '#f3ead6', 1, Math.floor(this.zeit * 8) % 4), px, py);
    }
  }

  malFigur(g, { f, s, x, y }) {
    const b = this.bogen, laeuft = f.animation === 'gehen' && s.ruhe < 0.25, bild = this.figurenbogen(f.aussehen);
    const name = f.animation === 'gehen' && !laeuft ? 'stehen' : f.animation, [erste, anzahl] = b.animationen[name] ?? b.animationen.stehen;
    // Ein voller Doppelschritt je 54 px, so rutschen die Füße nicht
    const spalte = erste + (anzahl > 1 ? Math.floor((s.weg / 54) * anzahl) % anzahl : 0), zeile = Math.max(0, b.zeilen.indexOf(f.richtung));
    const traegt = this.szene.traegt && f.id === this.szene.ich, hinten = f.richtung === 'oben';
    if (traegt && hinten) this.malLast(g, kunst(x), kunst(y));
    g.drawImage(bild, spalte * b.breite, zeile * b.hoehe, b.breite, b.hoehe, kunst(x) - b.ankerX, kunst(y) - b.ankerY, b.breite, b.hoehe);
    if (traegt && !hinten) this.malLast(g, kunst(x) + ({ rechts: 4, links: -4 }[f.richtung] ?? 0), kunst(y));
  }

  // Feste Aussehen aus Dateien, Codes mit 'b:' aus dem Baukasten; je Bild höchstens drei neue Bögen, der Rest wartet
  figurenbogen(aussehen) {
    const fertig = this.figurenbilder.get(aussehen);
    if (fertig) return fertig;
    if (typeof aussehen === 'string' && aussehen.startsWith('b:') && this.baukasten) {
      if (this.neueBoegen < 3) {
        this.neueBoegen++;
        let b = null;
        try { b = this.baukasten(aussehen); } catch { /* ungültiger Code: Ersatzfigur */ }
        if (b) {
          if (this.figurenbilder.size > 400) for (const k of this.figurenbilder.keys()) if (k.startsWith('b:')) { this.figurenbilder.delete(k); break; }
          this.figurenbilder.set(aussehen, b);
          return b;
        }
      }
      return this.ersatzfigur('b:');
    }
    return this.ersatzfigur(aussehen);
  }

  // Bogen aus einfachen Pixelleuten, falls ein Aussehen fehlt
  ersatzfigur(aussehen) {
    return this.gemerkt(`figur:${aussehen}`, () => {
      const b = this.bogen, spalten = Math.max(...Object.values(b.animationen).map(([a, n]) => a + n)), c = leinwand(spalten * b.breite, 4 * b.hoehe), g = c.getContext('2d');
      const h = Math.abs([...String(aussehen)].reduce((a, z) => (a * 31 + z.charCodeAt(0)) | 0, 3)), P = PALETTE, haut = P.haut[1 + (h % 5)], stoff = P.stoff[4 + (h % 10)], [geh, n] = b.animationen.gehen, liegt = b.animationen.liegen[0];
      for (let z = 0; z < 4; z++) for (let s = 0; s < spalten; s++) {
        const x = s * b.breite + b.ankerX, y = z * b.hoehe + b.ankerY, w = s >= geh && s < geh + n ? Math.round(Math.sin(((s - geh) / n) * TAU) * 2) : 0;
        const r = (f, dx, dy, bb, hh) => { g.fillStyle = f; g.fillRect(x + dx, y + dy, bb, hh); };
        if (s === liegt) { r(P.umriss[0], -12, -8, 23, 8); r(stoff, -5, -7, 9, 6); r(haut, -11, -7, 6, 6); r(P.stoff[3], 4, -6, 6, 5); continue; }
        r(P.umriss[0], -6, -29, 12, 29); r(P.stoff[3], -4, -9, 3, 8 - Math.max(0, w)); r(P.stoff[3], 1, -9, 3, 8 + Math.min(0, w)); r(stoff, -5, -18, 10, 9); r(haut, -4, -27, 8, 8); r(P.umriss[2], -5, -29, 10, z === 3 ? 9 : 4);
      }
      return c;
    });
  }

  // Eingewickeltes Bündel quer vor der Brust
  malLast(g, x, y) {
    const l = x - 11, o = y - 19;
    g.fillStyle = '#22303c'; g.fillRect(l + 1, o, 20, 9); g.fillRect(l, o + 1, 22, 7);
    g.fillStyle = '#4f7d97'; g.fillRect(l + 1, o + 1, 20, 7);
    g.fillStyle = '#76a3b8'; g.fillRect(l + 2, o + 1, 18, 2);
    g.fillStyle = '#d8c08a'; g.fillRect(l + 5, o, 2, 9); g.fillRect(l + 15, o, 2, 9);
  }

  // Zeuge: Telefon im Ring, der sich bis zum Anruf füllt. Wer Schweigegeld will, bekommt ein Geldzeichen.
  zeugenzeichen(g, x, y, z) {
    const geld = z.zustand === 'fordert', r = geld ? 11 : 15;
    g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = geld ? '#2f8a55' : '#fff4d8'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#2b1a10'; g.stroke();
    if (geld) { g.fillStyle = '#fff'; g.font = '800 15px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 0, 1); g.restore(); return; }
    g.beginPath(); g.arc(0, 0, r + 3, -Math.PI / 2, -Math.PI / 2 + TAU * klemme(1 - z.rest / (z.dauer || 1), 0.02, 1)); g.lineWidth = 5; g.strokeStyle = '#d6382e'; g.stroke();
    g.rotate(-0.7 + (z.rest < z.dauer * 0.35 ? Math.sin(this.zeit * 30) * 0.12 : 0)); g.fillStyle = '#2b1a10'; g.beginPath(); g.roundRect(-9, -5, 18, 5, 2.5); g.roundRect(-9, -4, 6, 8, 2); g.roundRect(3, -4, 6, 8, 2); g.fill();
    g.restore();
  }

  waffenbild(art) {
    this.waffen ??= new Map();
    if (!this.waffen.has(art)) {
      const c = leinwand(54, 54), g = c.getContext('2d');
      g.scale(3, 3); g.fillStyle = 'rgba(28,24,34,.82)'; g.beginPath(); g.arc(9, 9, 8.4, 0, TAU); g.fill(); g.strokeStyle = '#ffe9b8'; g.lineWidth = 1; g.stroke();
      g.strokeStyle = g.fillStyle = '#fff4d8'; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 2; g.beginPath();
      if (art === 'messer') { g.moveTo(5, 13); g.lineTo(7.4, 10.6); g.stroke(); g.beginPath(); g.moveTo(7, 9.4); g.lineTo(13.6, 4); g.lineTo(9, 11.2); g.fill(); } else if (art === 'mp') { g.moveTo(3.6, 8); g.lineTo(14.4, 8); g.moveTo(6, 8.6); g.lineTo(5, 12.6); g.moveTo(9.6, 8.6); g.lineTo(9, 13.4); g.stroke(); } else { g.moveTo(5, 7.4); g.lineTo(13.4, 7.4); g.moveTo(6, 8); g.lineTo(5.2, 12.4); g.stroke(); }
      this.waffen.set(art, c);
    }
    return this.waffen.get(art);
  }

  // ---------- Dinge nach Tiefe ----------

  malDinge(g, szene) {
    const w = this.welt(szene.karte), { dinge } = w, liste = [], karte = KARTEN[szene.karte];
    // Alle festen Dinge sind nach y sortiert: Anfang per Halbierung suchen
    let a = 0, b = dinge.length;
    while (a < b) { const m = (a + b) >> 1; if (dinge[m].y < this.oben - 40) a = m + 1; else b = m; }
    for (let i = a; i < dinge.length && dinge[i].y < this.unten + w.groesste; i++) {
      const d = dinge[i];
      if (d.x0 < this.ox + this.kb && d.x0 + d.b > this.ox && d.y0 < this.oy + this.kh && d.y0 + d.h > this.oy && !d.flach) liste.push(d);
    }
    for (const d of w.flach) if (d.x0 < this.ox + this.kb && d.x0 + d.b > this.ox && d.y0 < this.oy + this.kh && d.y0 + d.h > this.oy) this.malSprite(g, d.s, d.x, d.y);
    const beweglich = [];
    this.haustafeln(szene, w, beweglich);
    if (szene.karte === 'stadt') this.steghallen(szene, beweglich);
    for (const p of karte.bauplaetze) this.bauplatz(g, szene, p, beweglich);
    for (const p of karte.felder) this.acker(g, szene, p, beweglich);
    for (const l of this.leute) beweglich.push({ y: l.y, leute: l });
    for (const f of werteListe(szene.fahrzeuge)) if (this.sichtbar(f.x, f.y, 180)) beweglich.push(this.wagen(f));
    for (const f of werteListe(szene.autos)) if (f.id !== szene.auto?.id && this.sichtbar(f.x, f.y, 140)) beweglich.push(this.wagen(f));
    if (szene.auto) beweglich.push(this.wagen(szene.auto));
    if (szene.zug && karte.gleis.length) [szene.zug, ...(szene.zug.wagen ?? [])].forEach((z, i) => { if (this.sichtbar(z.x, z.y, 260)) beweglich.push(this.wagen({ id: `zug${i}`, zug: true, x: z.x, y: z.y, winkel: z.winkel, art: i ? z.art ?? 'gueterwagen' : 'lok' })); });
    for (const a of werteListe(szene.ankuenfte)) if (a.art !== 'zug' && this.sichtbar(a.x, a.y, 320)) { const hoch = this.flughoehe(a); beweglich.push({ y: hoch > 6 ? 1e9 : a.y + 24, ankunft: a, hoch }); }
    for (const a of werteListe(szene.ankuenfte)) if (this.sichtbar(a.x, a.y, 700)) this.ausladen(a, szene, beweglich);
    this.schranken(beweglich, szene);
    for (const u of werteListe(szene.unfaelle)) if (this.sichtbar(u.x, u.y, 140)) beweglich.push({ y: u.y + 30, unfall: u });
    for (const s of werteListe(szene.sperren)) if (this.sichtbar(s.x, s.y, 140)) beweglich.push({ y: s.y, s: this.sprite('strassensperre'), x: s.x });
    for (const p of werteListe(szene.buendel)) if ((!p.karte || p.karte === szene.karte) && this.sichtbar(p.x, p.y)) beweglich.push({ y: p.y, s: this.sprite('buendel'), x: p.x });
    beweglich.sort((p, q) => p.y - q.y);
    this.sichtdinge = liste; this.wagenliste = beweglich.filter((d) => d.wagen);
    this.haeuser = [];
    for (const d of liste) if (d.haus) this.haeuser.push({ s: d.s, d, y: d.y, x0: d.x0, x1: d.x0 + d.b, y0: d.y0, y1: d.y0 + d.h });
    for (const d of beweglich) if (d.bau?.art) this.haeuser.push({ s: d.s, d: { sicht: 1 }, y: d.y, x0: kunst(d.x) - d.s.ax, x1: kunst(d.x) - d.s.ax + d.s.w, y0: kunst(d.y) - d.s.ay, y1: kunst(d.y) });

    const ich = szene.auto ?? this.leute.find((l) => l.f.id === szene.ich), ix = ich && kunst(ich.x), iy = ich && kunst(ich.y);
    // Hohe Häuser werden auch durchsichtig, wenn eigene Leute, das Ziel oder der Weg des Spielers dahinter liegen
    const wichtig = this.leute.filter((l) => l.f.besitzer === 'ich' || l.f.id === szene.ich).map((l) => [kunst(l.x), kunst(l.y), l.f.id === szene.ich ? 40 : 0]);
    if (szene.auto) wichtig.push([ix, iy, 60]);
    if (szene.ziel) wichtig.push([kunst(szene.ziel.x), kunst(szene.ziel.y), 0]);
    const hinter = (d) => wichtig.some(([x, y, rand]) => x > d.x0 - rand && x < d.x0 + d.b + rand && y > d.y0 + 6 && y - rand < d.y0 + d.h - 100 && y * 2 < d.y - 40);
    // Rund um den Spieler (etwa ein Viertel des Bildes) sind Baumkronen durchscheinend, zum Rand hin wieder dicht
    const weit = Math.sqrt((this.kb * this.kh * 0.25) / Math.PI);
    const licht = (d) => 0.42 + 0.58 * klemme((Math.hypot(d.x0 + d.b / 2 - ix, d.y0 + d.h * 0.4 - iy + 17) / weit - 0.75) / 0.35, 0, 1);
    let k = 0;
    for (const d of liste) {
      while (k < beweglich.length && beweglich[k].y < d.y) this.malBeweglich(g, beweglich[k++]);
      const { s } = d;
      if (d.h > 33) {
        const schmal = d.b < 42 && !d.baum, halb = d.haus ? d.haus[0] * 12 : schmal ? 17 : d.b * 0.36, verdeckt = ich && d.y > ich.y + 2 && Math.abs(ix - (d.haus || schmal ? kunst(d.x) : d.x0 + d.b * 0.46)) < halb && iy - 17 > d.y0 - (d.haus ? 0 : 5) && iy > d.y0 + 6;
        const ziel = verdeckt ? 0.36 : d.baum && ich ? licht(d) : d.haus && d.h > 170 && hinter(d) ? 0.45 : 1;
        if (d.sicht !== ziel) { d.sicht += (ziel - d.sicht) * (1 - Math.exp(-this.dt * 10)); if (Math.abs(d.sicht - ziel) < 0.02) d.sicht = ziel; }
        g.globalAlpha = d.sicht;
      }
      // Wind verschiebt die obere Hälfte um ein ganzes Pixel
      const wind = d.wiege && Math.sin(this.zeit * 1.1 + d.wiege + d.x * 0.01) > 0.55 ? 1 : 0;
      if (wind) {
        const oben = Math.round(s.h * 0.55);
        g.drawImage(s.bild, s.x, s.y, s.w, oben, d.x0 + 1, d.y0, s.w, oben);
        g.drawImage(s.bild, s.x, s.y + oben, s.w, s.h - oben, d.x0, d.y0 + oben, s.w, s.h - oben);
      } else g.drawImage(s.bild, s.x, s.y, s.w, s.h, d.x0, d.y0 + (d.bild === 'boot' && Math.sin(this.zeit * 1.4 + d.x) > 0 ? 1 : 0), s.w, s.h);
      if (g.globalAlpha !== 1) g.globalAlpha = 1;
    }
    while (k < beweglich.length) this.malBeweglich(g, beweglich[k++]);
  }

  // Schild im Vorgarten: „zu verkaufen“ oder die Farbe des Besitzers
  haustafeln(szene, w, liste) {
    for (const { t, d } of w.wohnen) {
      if (!this.sichtbar(t.x, t.y, 90)) continue;
      const da = szene.haeuser?.get?.(t.id);
      if (!da && !t.kaeuflich) continue;
      const ton = da ? gruppenfarbe(da.besitzer) ?? '#6f92b8' : null, bild = this.gemerkt(`tafel:${ton ?? 'frei'}`, () => haustafel(ton));
      liste.push({ y: t.y + 5, bild, x0: kunst(t.x + (d.x > t.x + 20 ? 44 : -44)) - 10, y0: kunst(t.y + 5) - 23 });
    }
  }

  malSprite(g, s, x, y) { g.drawImage(s.bild, s.x, s.y, s.w, s.h, kunst(x) - s.ax, kunst(y) - s.ay, s.w, s.h); }

  malBeweglich(g, d) {
    if (d.reihe || d.bild) {
      const wind = d.wind && Math.sin(this.zeit * 1.3 + d.wind * 0.9 + d.x0) > 0.4 ? 1 : 0;
      g.drawImage(d.bild ?? d.reihe, d.x0 + wind, d.y0);
    } else if (d.leute) this.malFigur(g, d.leute);
    else if (d.schranke !== undefined) this.malSchranke(g, d);
    else if (d.unfall) this.malUnfall(g, d.unfall);
    else if (d.traeger) this.malTraeger(g, d);
    else if (d.ankunft) this.malAnkunft(g, d.ankunft, d.hoch);
    else if (d.wagen) this.malWagen(g, d);
    else {
      if (!d.nurSchild) for (let i = 0; i < (d.reihen ?? 1); i++) this.malSprite(g, d.s, d.x + (i - ((d.reihen ?? 1) - 1) / 2) * (d.schritt ?? 0), d.y);
      if (d.platz && d.bau) this.bauzustand(g, d);
    }
  }

  // ---------- Ankunft von Booten und Flugzeugen ----------

  /** Höhe über dem Boden in Kunstpixeln: sinkt beim Anflug, bleibt beim Ausladen null, steigt nach dem Anrollen. */
  /** Vom Schiff, Flugzeug oder Waggon zu Fuß bis ans Hallentor: [[x, y], …] */
  ladeweg(a, szene) {
    const o = KARTEN.stadt.orte;
    if (a.art === 'flugzeug') return [[a.x - 34, a.y - 26], [o.flugplatz.x + 40, o.flugplatz.y + 60], [o.flugplatz.x, o.flugplatz.y + 4]];
    if (a.art === 'zug') {
      const w = (szene.zug?.wagen ?? []).filter((z) => (z.art ?? 'gueterwagen') === 'gueterwagen').sort((p, q) => Math.abs(p.x - o.gueterbahnhof.x) - Math.abs(q.x - o.gueterbahnhof.x))[0];
      return w ? [[w.x, w.y - 26], [o.gueterbahnhof.x + 40, o.gueterbahnhof.y + 26], [o.gueterbahnhof.x + 40, o.gueterbahnhof.y - 6]] : null;
    }
    const steg = STEGPLATZ.find(([id]) => Math.abs(o[id].x - a.x) < 60 && a.y > o[id].y);
    if (!steg) return null;
    const [id, dx, dy] = steg, { x, y } = o[id];
    return szene.hallen?.includes(id) ? [[x + 6, a.y - 18], [x + 6, y + dy + 2], [x + dx, y + dy + 2]] : [[x + 6, a.y - 18], [x + 6, y - 60]];
  }

  /** Solange entladen wird: Träger gehen mit Kisten zur Halle und mit leeren Händen zurück. Wer fremd anlegt, vertritt sich nur die Beine. */
  ausladen(a, szene, liste) {
    if (a.phase !== 'laedt') { this.liegezeit?.delete(a.id); return; }
    this.liegezeit ??= new Map();
    if (!this.liegezeit.has(a.id)) this.liegezeit.set(a.id, a.dauer || a.rest || 1);
    const dauer = this.liegezeit.get(a.id), t = dauer - a.rest, weg = this.ladeweg(a, szene);
    if (!weg) return;
    const lang = weg.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - weg[i][0], p[1] - weg[i][1]), 0), hin = lang / TRAGETEMPO, runde = hin * 2 + 1.1, eigen = a.menge > 0;
    // Wer keine ganze Runde mehr schafft, geht nicht noch einmal los
    const n = eigen ? klemme(Math.ceil(a.menge / 25) + 1, 2, 4) : 1;
    for (let i = 0; i < n; i++) {
      const s = t - 0.8 - i * 1.25;
      if (s < 0) continue;
      const u = s % runde;
      if (s - u + runde > dauer - 0.8 - i * 1.25) continue;
      const vor = u < hin + 0.5, strecke = vor ? Math.min(lang, u * TRAGETEMPO) : Math.max(0, lang - (u - hin - 0.5) * TRAGETEMPO), p = punktAuf(weg, strecke), z = vor ? 1 : -1, dx = p.dx * z, dy = p.dy * z;
      const steht = vor ? strecke >= lang : strecke <= 0, richtung = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'rechts' : 'links') : dy > 0 ? 'unten' : 'oben';
      if (this.sichtbar(p.x, p.y)) liste.push({ y: p.y + (a.art === 'zug' ? 30 : 0), x: p.x, traeger: { x: p.x, y: p.y, richtung, weg: strecke, steht, last: eigen && vor, aussehen: TRAEGER[(i + a.id.length) % TRAEGER.length] } });
    }
  }

  malTraeger(g, { traeger: p }) {
    const b = this.bogen, bild = this.figurenbogen(p.aussehen), [erste, anzahl] = b.animationen[p.steht ? 'stehen' : 'gehen'], spalte = erste + (anzahl > 1 ? Math.floor((p.weg / 54) * anzahl) % anzahl : 0);
    const x = kunst(p.x), y = kunst(p.y), k = this.sprite('kiste'), kiste = () => g.drawImage(k.bild, k.x, k.y, k.w, k.h, x + ({ rechts: 6, links: -6 }[p.richtung] ?? 0) - Math.round(k.w * 0.3), y - 24, Math.round(k.w * 0.6), Math.round(k.h * 0.6));
    g.globalAlpha = 0.35; mittig(g, ellipse(8, 3, PALETTE.umriss[0]), x + 1, y); g.globalAlpha = 1;
    if (p.last && p.richtung === 'oben') kiste();
    g.drawImage(bild, spalte * b.breite, Math.max(0, b.zeilen.indexOf(p.richtung)) * b.hoehe, b.breite, b.hoehe, x - b.ankerX, y - b.ankerY, b.breite, b.hoehe);
    if (p.last && p.richtung !== 'oben') kiste();
  }

  /** Über allem, was für einen selbst kommt oder ablädt: wie viel, und wie weit es ist. */
  ladetafeln(g, szene, X, Y) {
    for (const a of werteListe(szene.ankuenfte)) {
      if (!(a.menge > 0 && a.phase !== 'faehrt') && !(a.holt > 0) || !this.sichtbar(a.x, a.y, 40)) continue;
      const kg = (n) => (n < 10 ? `${Math.ceil(n) * 100} g` : `${(Math.ceil(n) / 10).toLocaleString('de-DE')} kg`), name = { boot: 'Dein Boot', flugzeug: 'Dein Flugzeug', zug: 'Dein Güterzug' }[a.art] ?? 'Lieferung';
      const dauer = this.liegezeit?.get(a.id) ?? a.rest, u = a.phase === 'laedt' ? klemme(1 - a.rest / (dauer || 1), 0, 1) : 0, s = this.schild(a.holt > 0 ? `${name} holt ${kg(a.holt)}` : a.phase === 'laedt' ? `${name} lädt ab: ${kg(a.menge)}` : `${name} kommt: ${kg(a.menge)}`, { art: 'tafel', farbe: '#e0a640', groesse: 13 });
      const x = X(a.art === 'zug' && a.phase === 'laedt' ? KARTEN.stadt.orte.gueterbahnhof.x : a.x), y = Y(a.y) + (a.art === 'boot' ? 74 : a.art === 'zug' ? 60 : 130) * this.zoom;
      this.stelle(g, s, x, y);
      if (a.phase === 'laedt') { g.fillStyle = 'rgba(38,27,38,.86)'; g.fillRect(x - 46, y + 2, 92, 8); g.fillStyle = '#7fc46b'; g.fillRect(x - 44, y + 4, 88 * u, 4); }
    }
  }

  flughoehe(a) {
    if (a.art !== 'flugzeug' || a.phase === 'laedt') return 0;
    this.phasen ??= new Map();
    let p = this.phasen.get(a.id);
    if (!p || p.phase !== a.phase) { if (this.phasen.size > 40) this.phasen.clear(); this.phasen.set(a.id, p = { phase: a.phase, dauer: a.rest || 1 }); }
    const rest = klemme(a.rest / (a.dauer || p.dauer || 1), 0, 1), u = a.phase === 'kommt' ? klemme((rest - 0.3) / 0.7, 0, 1) : klemme((0.6 - rest) / 0.6, 0, 1);
    return Math.round(150 * u * u);
  }

  // Das Bild trägt seinen Schatten schon in sich. Im Flug lösen sich beide voneinander.
  flugbilder() {
    return this.gemerkt('flugbilder', () => {
      const s = this.sprite('flugzeug'), rumpf = leinwand(s.w, s.h), schatten = leinwand(s.w, s.h), r = rumpf.getContext('2d'), d = schatten.getContext('2d');
      r.drawImage(s.bild, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h);
      const p = r.getImageData(0, 0, s.w, s.h);
      for (let i = 3; i < p.data.length; i += 4) if (p.data[i] < 230) p.data[i] = 0;
      r.putImageData(p, 0, 0);
      d.drawImage(rumpf, 0, 0); d.globalCompositeOperation = 'source-in'; d.fillStyle = PALETTE.umriss[0]; d.fillRect(0, 0, s.w, s.h);
      return { rumpf, schatten };
    });
  }

  malAnkunft(g, a, hoch) {
    const luft = a.art === 'flugzeug', s = this.sprite(luft ? 'flugzeug' : 'boot'), faehrt = a.phase !== 'laedt' && a.phase !== 'liegt', w = a.winkel ?? 0, c = Math.cos(w), sn = Math.sin(w), links = c < -0.01;
    const px = kunst(a.x), py = kunst(a.y), wiegt = !luft && Math.sin(this.zeit * 1.6 + a.x) > 0 ? 1 : 0;
    const mal = (bild, sx, sy, x, y) => { g.save(); g.translate(x, y); if (links) g.scale(-1, 1); g.drawImage(bild, sx, sy, s.w, s.h, -Math.round(s.w / 2), -Math.round(s.h / 2), s.w, s.h); g.restore(); };
    if (luft) {
      const { rumpf, schatten } = this.flugbilder();
      g.globalAlpha = hoch > 80 ? 0.16 : 0.28; mal(schatten, 0, 0, px + 7 + Math.round(hoch * 0.35), py + 6 + Math.round(hoch * 0.25)); g.globalAlpha = 1;
      // Staub an den Rädern kurz nach dem Aufsetzen und beim Anrollen
      if (faehrt && hoch < 3) for (let i = 0; i < 5; i++) { const u = (this.zeit * 1.8 + i / 5) % 1; g.globalAlpha = 0.55 * (1 - u); mittig(g, ellipse(3 + Math.round(u * 7), 2 + Math.round(u * 4), '#cfc8bc'), px - Math.round(c * (24 + u * 46)), py + 12 + (i % 2) * 7 - Math.round(u * 5)); }
      g.globalAlpha = 1; mal(rumpf, 0, 0, px, py - hoch);
      if (faehrt && Math.floor(this.zeit * 24) % 2) { g.fillStyle = 'rgba(255,248,224,.75)'; for (const y of [-41, 13]) g.fillRect(px + (links ? -33 : 32), py - hoch + y, 1, 25); }
    } else {
      if (faehrt) for (let i = 0; i < 9; i++) { const u = (this.zeit * 1.1 + i / 9) % 1, quer = (i % 2 ? 1 : -1) * (2 + u * 11), x = px - c * (30 + u * 62) - sn * quer, y = py + 11 - sn * (30 + u * 62) + c * quer * 0.6; g.globalAlpha = 0.85 * (1 - u); g.fillStyle = '#f2fbf4'; g.fillRect(Math.round(x), Math.round(y), 3 + Math.round((1 - u) * 7), 2); }
      g.globalAlpha = 1;
      // Festgemacht: Brett zum Steg und zwei Leinen
      if (!faehrt) {
        for (const l of [-26, 28]) { g.fillStyle = '#e8d8ae'; for (let i = 0; i < 12; i++) g.fillRect(px + 3 + Math.round((l - 6) * (1 - i / 12)) + (l > 0 ? 6 : 0), py - 8 - i * 2 + Math.round(Math.sin((i / 12) * Math.PI) * 4), 1, 2); }
        g.fillStyle = PALETTE.umriss[0]; g.fillRect(px - 3, py - 32, 12, 26); g.fillStyle = PALETTE.holz[3]; g.fillRect(px - 2, py - 32, 10, 25); g.fillStyle = PALETTE.holz[2]; for (let i = 0; i < 6; i++) g.fillRect(px - 2, py - 30 + i * 4, 10, 1);
      }
      // Im Yachthafen und mit viel Ware kommt eine Yacht statt des kleinen Boots
      if (a.id === 'boot_yacht' || a.menge >= 80) { const y = (this.yacht ??= yachtbild()); g.save(); g.translate(px, py + wiegt); if (links) g.scale(-1, 1); g.drawImage(y, -y.width >> 1, 17 - y.height); g.restore(); }
      else mal(s.bild, s.x, s.y, px, py + wiegt);
      if (faehrt) for (let i = 0; i < 3; i++) { const u = (this.zeit * 0.9 + i / 3) % 1; g.globalAlpha = 0.4 * (1 - u); mittig(g, ellipse(2 + Math.round(u * 4), 2 + Math.round(u * 3), '#8d8a88'), px - (links ? -36 : 36) - Math.round(c * u * 16), py - 8 - Math.round(u * 14)); }
      g.globalAlpha = 1;
    }
  }

  // Ansicht nach Fahrtrichtung; schräge Bilder (_su, _so) werden genommen, sobald es sie gibt
  wagen(f) {
    let w = f.winkel;
    if (w === undefined) {
      this.lenkung ??= new Map();
      const v = this.lenkung.get(f.id);
      w = v && Math.hypot(f.x - v.x, f.y - v.y) > 0.4 ? Math.atan2(f.y - v.y, f.x - v.x) : v?.w ?? { rechts: 0, unten: Math.PI / 2, links: Math.PI, oben: -Math.PI / 2 }[f.richtung] ?? 0;
      if (this.lenkung.size > 200) this.lenkung.clear();
      this.lenkung.set(f.id, { x: f.x, y: f.y, w });
    }
    const c = Math.cos(w), s = Math.sin(w), art = { streife: 'polizeiauto', polizei: 'polizeiauto' }[f.art] ?? f.art ?? 'auto';
    const schraeg = Math.abs(c) > 0.38 && Math.abs(s) > 0.38 && this.sprites.has(`${art}_${s > 0 ? 'su' : 'so'}`), seite = schraeg || Math.abs(c) > 0.7;
    const name = `${art}_${schraeg ? (s > 0 ? 'su' : 'so') : seite ? 's' : s > 0 ? 'u' : 'o'}`, bild = this.sprite(name);
    const tief = seite ? 20 : ((bild.felder?.[1] ?? (f.zug ? 4 : 2)) * FELD) / 2;
    return { y: f.y + tief * 0.8, x: f.x, s: bild, lichtname: Math.abs(f.tempo ?? 60) > 1 && `${name}_licht`, wagen: f, w, links: seite && c < 0, seite, tief, polizei: art === 'polizeiauto' };
  }

  malWagen(g, { wagen: f, s, x, links, seite, tief, nurLicht }) {
    if (f.id === this.szene.auswahl && !nurLicht) mittig(g, ellipse(seite ? 33 : 19, seite ? 15 : 26, '#f3ead6', 1, Math.floor(this.zeit * 8) % 4), kunst(x), kunst(f.y));
    const px = kunst(x), py = kunst(f.y + tief) - (Math.abs(f.tempo ?? 60) > 10 && !f.zug && Math.sin(this.zeit * 17 + x * 0.1) > 0.8 ? 1 : 0);
    if (!links) { g.drawImage(s.bild, s.x, s.y, s.w, s.h, px - s.ax, py - s.ay, s.w, s.h); return; }
    g.save(); g.translate(px, 0); g.scale(-1, 1); g.drawImage(s.bild, s.x, s.y, s.w, s.h, -s.ax, py - s.ay, s.w, s.h); g.restore();
  }

  // Rauch, Scherben und Warndreiecke; das Fahrzeug selbst steht schon da
  malUnfall(g, u) {
    const x = kunst(u.x), y = kunst(u.y), P = PALETTE;
    for (let i = 0; i < 16; i++) { g.fillStyle = [P.wasser[4], P.asphalt[0], P.stoff[1]][i % 3]; g.fillRect(x + Math.round((streuwert(i, u.x | 0, 1) - 0.5) * 56), y + 8 + Math.round((streuwert(i, u.y | 0, 2) - 0.5) * 26), 1 + (i % 2), 1); }
    const d = this.gemerkt('warndreieck', () => { const c = leinwand(11, 11), q = c.getContext('2d'); for (let r = 0; r < 10; r++) { const b = 1 + (r >> 1); q.fillStyle = P.stoff[7]; q.fillRect(5 - b + 1, r, 2 * b - 1, 1); if (r > 3 && r < 8) { q.fillStyle = P.stoff[0]; q.fillRect(6 - b + 1, r, Math.max(1, 2 * b - 3), 1); } } q.fillStyle = P.umriss[0]; q.fillRect(0, 10, 11, 1); return c; });
    for (const s of [-1, 1]) g.drawImage(d, x + s * 44 - 5, y + 2);
    if (u.phase === 'fertig') return;
    for (let i = 0; i < 5; i++) { const t = (this.zeit * 0.35 + i / 5) % 1, r = 3 + Math.round(t * 7); g.globalAlpha = t < 0.6 ? 0.8 : 0.4; mittig(g, ellipse(r, r, P.schindel[i & 1 ? 2 : 1]), x + 10 + Math.round(Math.sin(t * 5 + i) * 4 + t * 8), y - 12 - Math.round(t * 34)); }
    g.globalAlpha = 1;
  }

  // ---------- Bahnübergang und Leitungen ----------

  schranken(liste, szene) {
    this.balken ??= new Map();
    for (const q of KARTEN[szene.karte].schranken) {
      if (!this.sichtbar(q.x, q.y, 260)) continue;
      const nah = (p, r) => Math.hypot(p.x - q.x, p.y - q.y) < r, z = szene.zug;
      const zu = szene.schranken ? werteListe(szene.schranken).some((p) => p.zu && nah(p, 60)) : !!z && [z, ...(z.wagen ?? [])].some((w) => nah(w, 420));
      const id = q.x + q.y, w = this.balken.get(id) ?? (zu ? 1 : 0), neu = klemme(w + (zu ? 1 : -1) * this.dt * 0.8, 0, 1);
      this.balken.set(id, neu);
      // Je Fahrtrichtung ein Pfosten am Rand, der Balken reicht über die eigene Spur
      const lx = Math.cos(q.winkel), ly = Math.sin(q.winkel);
      for (const s of [1, -1]) {
        const ab = q.breite / 2 + 14, x = q.x - (lx * 58 + ly * ab) * s, y = q.y - (ly * 58 - lx * ab) * s;
        liste.push({ y: y + 1, schranke: neu, zu, x, dx: ly * s, dy: -lx * s, lang: q.breite / 2 + 6 });
      }
    }
  }

  malSchranke(g, d) {
    this.malSprite(g, this.sprite('schranke'), d.x, d.y);
    const w = (1 - d.schranke) * 1.35, l = d.lang * FEIN, n = Math.round(l), x = kunst(d.x), y = kunst(d.y) - 13;
    for (let i = 0; i <= n; i++) { const px = Math.round(x + d.dx * i * Math.cos(w)), py = Math.round(y + d.dy * i * Math.cos(w) - i * Math.sin(w)); g.fillStyle = i % 10 < 5 ? PALETTE.stoff[7] : PALETTE.stoff[0]; g.fillRect(px, py, 2, 2); g.fillStyle = PALETTE.umriss[0]; g.fillRect(px, py + 2, 2, 1); }
    if (d.zu) { g.fillStyle = Math.sin(this.zeit * 7) > 0 ? PALETTE.licht[3] : PALETTE.stoff[6]; g.fillRect(x - 3, y - 5, 3, 3); g.fillStyle = Math.sin(this.zeit * 7) > 0 ? PALETTE.stoff[6] : PALETTE.licht[3]; g.fillRect(x + 2, y - 5, 3, 3); }
  }

  // Durchhängende Leitungen zwischen den Masten, als ein Pfad je Reihe
  leitungen(g, id) {
    const reihen = this.gemerkt(`leitungen:${id}`, () => KARTEN[id].leitungen.flatMap((r) => r.slice(1).map((b, i) => {
      const a = r[i], p = new Path2D(), stift = { fillRect: (x, y, bb, h) => p.rect(x, y, bb, h) }, weit = Math.hypot(b.x - a.x, b.y - a.y);
      for (const dx of [-20, 1, 22]) {
        let vor = null;
        for (let k = 0; k <= 8; k++) { const u = k / 8, q = [(mische(a.x, b.x, u) + dx) * FEIN, (mische(a.y, b.y, u) - 148 + (dx === 1 ? -3 : 0) + (12 + weit * 0.06) * 4 * u * (1 - u)) * FEIN]; if (vor) linie(stift, ...vor, ...q); vor = q; }
      }
      return { p, x0: Math.min(a.x, b.x) - 30, x1: Math.max(a.x, b.x) + 30, y0: Math.min(a.y, b.y) - 170, y1: Math.max(a.y, b.y) };
    })));
    g.fillStyle = PALETTE.umriss[1];
    for (const l of reihen) if (l.x1 > this.links && l.x0 < this.rechts && l.y1 > this.oben && l.y0 < this.unten) g.fill(l.p);
  }

  // ---------- Felder und Bauplätze ----------

  acker(g, szene, p, liste) {
    const [b, h] = p.felder.map((f) => f * FELD), x0 = p.x - b / 2, y0 = p.y - h;
    if (x0 > this.rechts + 60 || x0 + b < this.links - 60 || y0 > this.unten + 60 || p.y < this.oben - 90) return;
    const f = szene.felder?.get?.(p.id), zustand = FELDZUSTAND[f?.zustand] ?? 'brach', reife = klemme(f?.reife ?? 0, 0, 1), aus = f?.ausbau ?? {}, boden = zustand === 'brach' || zustand === 'verbrannt' ? zustand : 'bestellt';
    g.drawImage(this.gemerkt(`${boden}${b}x${h}`, () => beetbild(b, h, boden)), kunst(x0 - 8), kunst(y0 - 8));
    if (aus.bewaesserung && zustand !== 'verbrannt') for (const [dick, farbe] of [[3, PALETTE.umriss[2]], [1, PALETTE.wasser[3]]]) { g.fillStyle = farbe; linie(g, kunst(x0 + 7), kunst(y0 + 6), kunst(x0 + 7), kunst(p.y - 7), dick); linie(g, kunst(x0 + 7), kunst(p.y - 7), kunst(x0 + b - 8), kunst(p.y - 7), dick); }
    const stufe = zustand === 'brach' ? 5 : zustand === 'verbrannt' ? 6 : zustand === 'bestellt' ? 0 : zustand === 'reif' ? 4 : reife < 0.34 ? 1 : reife < 0.67 ? 2 : 3;
    let nr = 0;
    for (const dy of reihen(h)) {
      const saat = nr++ % 3, y = y0 + dy;
      liste.push({ y: y + 2, reihe: this.gemerkt(`${stufe}:${b}:${saat}`, () => pflanzenstreifen(b, stufe, saat)), x0: kunst(x0), y0: kunst(y - 47), wind: stufe < 6 ? nr : 0 });
    }
    const dazu = (y, bild, x, hoch) => liste.push({ y, bild, x0: kunst(x) - (bild.width >> 1), y0: kunst(y) - hoch });
    if (aus.tarnung) for (let i = 0; i < 5; i++) liste.push({ y: y0 + h * (0.24 + 0.36 * (i % 3)), s: this.sprite(i % 2 ? 'baum_b' : 'baum_a'), x: x0 + b * (0.1 + i * 0.2) });
    if (aus.waechter) dazu(y0 + 6, this.hochsitz(), x0 + b - 22, 52);
    if (f?.besitzer) dazu(p.y + 6, this.fahne(gruppenfarbe(f.besitzer) ?? '#f3ead6'), x0 + 14, 34);
    if (zustand === 'reif' && f.besitzer === 'ich') dazu(p.y + 7, this.korb(), p.x, 40 + Math.round(Math.abs(Math.sin(this.zeit * 2.6)) * 3));
  }

  fahne(farbe) {
    const n = Math.floor(this.zeit * 3) & 1;
    return this.gemerkt(`fahne${farbe}${n}`, () => { const c = leinwand(18, 34), g = c.getContext('2d'); g.fillStyle = PALETTE.umriss[0]; g.fillRect(1, 0, 3, 34); g.fillRect(3, 0, 14, 11); g.fillStyle = PALETTE.holz[3]; g.fillRect(2, 1, 1, 32); g.fillStyle = farbe; g.fillRect(4, 1, 6, 8); g.fillRect(10, 1 + n, 6, 8); return c; });
  }

  hochsitz() {
    return this.gemerkt('hochsitz', () => gerastert(56, 106, (g) => {
      const x = 28, y = 104;
      g.strokeStyle = '#5f382c'; g.lineWidth = 5; for (const [a, b] of [[-15, -11], [15, 11]]) { g.beginPath(); g.moveTo(x + a, y); g.lineTo(x + b, y - 58); g.stroke(); }
      g.lineWidth = 3; g.beginPath(); g.moveTo(x - 14, y - 12); g.lineTo(x + 12, y - 44); g.moveTo(x + 14, y - 12); g.lineTo(x - 12, y - 44); g.stroke();
      g.strokeStyle = '#3d2423'; g.fillStyle = '#875338'; g.beginPath(); g.rect(x - 17, y - 76, 34, 20); g.fill(); g.stroke(); g.fillStyle = '#1d1520'; g.fillRect(x - 12, y - 84, 24, 9);
      g.fillStyle = '#c79a64'; g.beginPath(); g.moveTo(x - 23, y - 84); g.lineTo(x, y - 101); g.lineTo(x + 23, y - 84); g.closePath(); g.fill(); g.stroke();
    }));
  }

  korb() {
    return this.gemerkt('korb', () => { const c = leinwand(17, 17), g = c.getContext('2d'), P = PALETTE; mittig(g, ellipse(8, 8, P.umriss[0]), 8, 8); mittig(g, ellipse(8, 8, EIGEN, 1), 8, 8); mittig(g, ellipse(4, 4, P.holz[4], 1), 8, 7); g.fillStyle = P.holz[3]; g.fillRect(4, 8, 9, 4); g.fillStyle = P.holz[1]; for (const x of [5, 7, 9, 11]) g.fillRect(x, 9, 1, 3); return c; });
  }

  /** Neben jedem Steg: die eigene Halle auf Pfählen oder, solange keine steht, nur die Plattform mit Schild. */
  steghallen(szene, liste) {
    this.hallenbilder ??= [hallenbild(false), hallenbild(true)];
    for (const [id, dx, dy] of STEGPLATZ) {
      const o = KARTEN.stadt.orte[id], x = o.x + dx, y = o.y + dy, s = this.hallenbilder[szene.hallen?.includes(id) ? 1 : 0];
      if (this.sichtbar(x, y, 260)) liste.push({ y, x, bild: s, x0: kunst(x) - (s.width >> 1), y0: kunst(y) - s.height + 10 });
    }
  }

  bauplatz(g, szene, p, liste) {
    const [fb, fh] = p.felder;
    if (p.x + fb * 40 < this.links || p.x - fb * 40 > this.rechts || p.y < this.oben - 20 || p.y - fh * FELD - 220 > this.unten) return;
    const bau = szene.bauten?.get?.(p.id);
    let name = 'bauplatz';
    if (bau?.art) {
      const wahl = BAUBILDER[bau.art] ?? [bau.art];
      name = bau.fertigIn > 0 ? 'baustelle' : wahl[(Number(p.id.slice(1)) || 0) % wahl.length];
    }
    const s = this.sprite(name), feld = s.felder ?? GEBAEUDE[name] ?? [5, 4];
    const e = { y: p.y, x: p.x, s, platz: p, bau, reihen: name === 'bauplatz' || name === 'baustelle' ? Math.max(1, Math.floor(fb / feld[0])) : 1, schritt: feld[0] * FELD };
    if (s.flach) { this.malSprite(g, s, p.x, p.y); e.nurSchild = true; }
    liste.push(e);
  }

  bauzustand(g, { platz: p, bau, s }) {
    if (!(bau.fertigIn > 0)) {
      // Eine Fahne je Stufe
      const x = kunst(p.x + p.felder[0] * 24 - 14), y = kunst(p.y - 4), f = this.fahne(gruppenfarbe(bau.besitzer) ?? '#f3ead6');
      for (let i = klemme(bau.stufe ?? 1, 1, 3) - 1; i >= 0; i--) g.drawImage(f, x - i * 9, y - 34 - i * 4);
    }
    const schaden = klemme(bau.schaden ?? 0, 0, 1), oben = s.flach ? 30 : s.ay;
    if (schaden > 0.05) for (let i = 0; i < 3 + schaden * 5; i++) {
      const u = (this.zeit * 0.3 + streuwert(i, p.x)) % 1, x = kunst(p.x + (streuwert(i, p.y) - 0.5) * p.felder[0] * 34 + Math.sin(u * 6 + i) * 8), r = 4 + Math.round(u * 9);
      g.globalAlpha = u < 0.6 ? 0.75 : 0.35; mittig(g, ellipse(r, r, PALETTE.schindel[i % 3 ? 1 : 2]), x, kunst(p.y - 70) - Math.round(u * (oben - 15)));
    }
    g.globalAlpha = 1;
  }

  // Dunst in zwei harten Stufen zieht über das Hochland
  nebel(g) {
    const bild = this.gemerkt('nebel', () => {
      const c = leinwand(480, 320), q = c.getContext('2d'), d = q.createImageData(480, 320), p = new Uint32Array(d.data.buffer), naht = (x, n) => Math.min(1, Math.min(x, n - x) / 60), ton = F.stoff[0] & 0xffffff;
      for (let y = 0; y < 320; y++) for (let x = 0; x < 480; x++) { const w = (rauschen(x / 74, y / 24, 81) * 0.7 + rauschen(x / 19, y / 8, 82) * 0.3) * Math.min(naht(x, 480), naht(y, 320)); p[y * 480 + x] = w > 0.6 ? ton | (84 << 24) : w > 0.5 ? ton | (44 << 24) : 0; }
      q.putImageData(d, 0, 0);
      return c;
    });
    for (const [tempo, versatz] of [[5, 0], [-3, 170]]) {
      const dx = Math.floor(this.zeit * tempo) + versatz;
      for (let j = Math.floor((this.oy - versatz) / 320); j * 320 + versatz < this.oy + this.kh; j++) for (let i = Math.floor((this.ox - dx) / 480); i * 480 + dx < this.ox + this.kb; i++) g.drawImage(bild, i * 480 + dx, j * 320 + versatz);
    }
  }

  // ---------- Effekte ----------

  neueEffekte(szene) {
    const dauer = { schuss: 0.13, treffer: 0.45, geld: 1.5, text: 1.7, staub: 0.7, blitz: 0.35, hupe: 1.1 };
    for (const e of szene.effekte ?? []) if (dauer[e.typ]) this.effekte.push({ ...e, alter: 0, dauer: dauer[e.typ], saat: Math.random() });
    if (this.effekte.length > 160) this.effekte.splice(0, this.effekte.length - 160);
  }

  malEffekte(g, dt) {
    for (const e of this.effekte) {
      e.alter += dt;
      const u = klemme(e.alter / e.dauer, 0, 1), x = kunst(e.x), y = kunst(e.y);
      if (e.typ === 'staub') {
        for (let i = 0; i < 4; i++) { const a = (streuwert(i, e.saat * 999) - 0.5) * 3, r = Math.max(1, Math.round(4 * Math.sin((0.2 + u * 0.8) * Math.PI) + 1)); g.globalAlpha = u < 0.5 ? 0.8 : 0.45; mittig(g, ellipse(r, r, e.farbe ?? PALETTE.erde[4]), x + Math.round(a * 5 * (1 + u)), y - 2 - Math.round(u * 6 + i * 1.5)); }
      } else if (e.typ === 'treffer') {
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + e.saat * 6, r = 3 + u * 12, n = u < 0.4 ? 3 : u < 0.75 ? 2 : 1; g.globalAlpha = 1; g.fillStyle = PALETTE.licht[i % 2 ? 0 : 2]; g.fillRect(x + Math.round(Math.cos(a) * r), y - 16 + Math.round(Math.sin(a) * r * 0.8), n, n); }
      }
    }
    g.globalAlpha = 1;
    this.effekte = this.effekte.filter((e) => e.alter < e.dauer);
  }

  // ---------- Licht ----------

  // Gestufter Lichtfleck: drei harte Ringe
  lichtfleck(farbe, r, platt = 0.72) {
    return this.gemerkt(`licht${farbe}|${r}|${platt}`, () => {
      const ry = Math.max(1, Math.round(r * platt)), c = leinwand(2 * r + 1, 2 * ry + 1), g = c.getContext('2d');
      g.fillStyle = farbe; g.fillRect(0, 0, 1, 1);
      const [fr, fg, fb] = g.getImageData(0, 0, 1, 1).data, bild = g.createImageData(c.width, c.height), p = new Uint32Array(bild.data.buffer), ton = fr | (fg << 8) | (fb << 16), n = 7;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        const d = ((x - r) / (r + 0.5)) ** 2 + ((y - ry) / (ry + 0.5)) ** 2;
        if (d >= 1) continue;
        const stufe = Math.min(n, Math.floor((1 - d) ** 1.35 * n + (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16));
        p[y * c.width + x] = (ton | (Math.round((stufe / n) * 205) << 24)) >>> 0;
      }
      g.putImageData(bild, 0, 0);
      return c;
    });
  }

  // Zusammenhängende helle Pixel sind ein Fenster; davon bleibt der gewünschte Anteil an
  fensterbild(name, s, anteil, saat) {
    const stufe = Math.ceil(anteil * 5);
    return this.gemerkt(`fenster:${name}:${stufe}:${stufe < 5 ? Math.floor(saat * 4) : 0}`, () => {
      const c = leinwand(s.w, s.h), g = c.getContext('2d'); g.drawImage(s.bild, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h);
      if (stufe === 5) return c;
      const d = g.getImageData(0, 0, s.w, s.h), p = new Uint32Array(d.data.buffer), war = new Uint8Array(p.length);
      let nr = 0;
      for (let i = 0; i < p.length; i++) {
        if (war[i] || !(p[i] >>> 24)) continue;
        const aus = streuwert(nr++, Math.floor(saat * 4), 9) > stufe / 5, offen = [i]; war[i] = 1;
        while (offen.length) { const j = offen.pop(); for (const k of [1, -1, 2, -2, s.w, -s.w, 2 * s.w, -2 * s.w]) if (p[j + k] >>> 24 && !war[j + k]) { war[j + k] = 1; offen.push(j + k); } if (aus) p[j] = 0; }
      }
      g.putImageData(d, 0, 0);
      return c;
    });
  }

  scheinwerfer(w) {
    const n = ((Math.round((w / TAU) * 24) % 24) + 24) % 24;
    return this.gemerkt(`kegel${n}`, () => {
      const c = leinwand(221, 221), g = c.getContext('2d'), a = (n / 24) * TAU;
      g.fillStyle = PALETTE.licht[0];
      for (let y = -110; y <= 110; y++) for (let x = -110; x <= 110; x++) {
        const u = x * Math.cos(a) + y * Math.sin(a), v = Math.abs(y * Math.cos(a) - x * Math.sin(a));
        const breit = 6 + (u - 20) * 0.36;
        if (u < 20 || v > breit || u > 108) continue;
        // Nach vorn und zum Rand hin schwächer, gerastert wie die Laternen
        const stufe = Math.floor(Math.min(1, 1.5 * (1 - (v / breit) ** 2)) * (1 - ((u - 20) / 88) ** 1.6) * 6 + (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16);
        if (stufe) { g.globalAlpha = stufe * 0.15; g.fillRect(x + 110, y + 110, 1, 1); }
      }
      return c;
    });
  }

  beleuchte(g, szene) {
    const t = (((szene.tageszeit ?? 0.5) % 1) + 1) % 1;
    // 0 = Mitternacht, 0.5 = Mittag; auch der Tag hat goldenes, tiefes Licht
    const nacht = klemme((Math.cos(t * TAU) + 0.12) / 0.62, 0, 1), rot = Math.min(1, Math.exp(-(((t - 0.77) / 0.045) ** 2)) + 0.75 * Math.exp(-(((t - 0.235) / 0.04) ** 2)));
    this.nacht = nacht;
    const ton = [0, 1, 2].map((i) => Math.min(255, Math.round(255 * mische([1, 0.955, 0.86][i], [0.27, 0.32, 0.56][i], nacht) * mische(1, [1.06, 0.84, 0.76][i], rot * (1 - nacht * 0.5))))), farbton = `rgb(${ton})`;
    this.lampen = [];
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (nacht <= 0.05) { g.globalCompositeOperation = 'multiply'; g.fillStyle = farbton; g.fillRect(0, 0, this.kb, this.kh); g.globalCompositeOperation = 'source-over'; } else {
      // Grobe Karte: ein Lichtpixel sind zwei Kunstpixel, fest an der Welt ausgerichtet
      const q = this.sparsam ? 2 : 1, x0 = Math.floor(this.ox / q), y0 = Math.floor(this.oy / q), b = Math.ceil(this.kb / q) + 1, h = Math.ceil(this.kh / q) + 1;
      const c = (this.lichtkarte ??= leinwand(1, 1));
      if (c.width !== b || c.height !== h) { c.width = b; c.height = h; }
      const l = c.getContext('2d'), welt = () => l.setTransform(1 / q, 0, 0, 1 / q, -x0, -y0);
      l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'source-over'; l.globalAlpha = 1; l.imageSmoothingEnabled = false;
      l.fillStyle = farbton; l.fillRect(0, 0, b, h);
      l.globalCompositeOperation = 'lighten';
      const schein = (farbe, x, y, r, a = 1, platt = 0.72) => {
        if (!this.sichtbar(x, y, r * 2)) return;
        l.setTransform(1, 0, 0, 1, -x0, -y0); l.globalAlpha = a * nacht;
        mittig(l, this.lichtfleck(farbe, Math.round((r * FEIN) / q), platt), Math.round(kunst(x) / q), Math.round(kunst(y) / q));
      };
      this.strassenlicht(szene, schein);
      for (const d of this.wagenliste) {
        const f = d.wagen;
        if ((f.zug && f.id !== 'zug0') || (f.zustand === 'wartet' && !f.fahrer)) continue;
        welt(); l.globalAlpha = nacht; mittig(l, this.scheinwerfer(d.w), kunst(d.x), kunst(f.y));
        if (!this.sparsam) schein(PALETTE.licht[0], d.x, f.y, 64, 0.45);
      }
      this.daecher(l, welt, farbton);
      this.hauslicht(szene, schein);
      l.globalAlpha = 1;
      g.imageSmoothingEnabled = false; g.globalCompositeOperation = 'multiply'; g.drawImage(c, x0 * q - this.ox, y0 * q - this.oy, b * q, h * q); g.globalCompositeOperation = 'source-over';
    }
    g.setTransform(1, 0, 0, 1, -this.ox, -this.oy);
    if (nacht > 0.3) {
      for (const e of this.lampen) this.malLampe(g, e);
      g.globalAlpha = 1;
      for (const d of this.wagenliste) { const s = d.lichtname && this.sprites.get(d.lichtname); if (s) this.malWagen(g, { ...d, s, nurLicht: true }); }
    }
  }

  // Leuchtende Pixel liegen als zweites Bild `<name>_licht` bereit; `anteil` sagt, wie viele Fenster hell sind
  // Erleuchtete Fenster; ein höheres Haus davor deckt sie ab
  malLampe(g, [bild, x, y, tief, sicht]) {
    const davor = this.haeuser.filter((h) => h.y > tief + 4 && x < h.x1 && x + bild.width > h.x0 && y < h.y1 && y + bild.height > h.y0 && !h.s.ersatz && h.d.sicht > 0.5);
    g.globalAlpha = sicht;
    if (!davor.length) { g.drawImage(bild, x, y); return; }
    const c = (this.lampenbild ??= leinwand(16, 16)), l = c.getContext('2d');
    if (c.width < bild.width || c.height < bild.height) { c.width = Math.max(c.width, bild.width); c.height = Math.max(c.height, bild.height); }
    l.globalCompositeOperation = 'copy'; l.drawImage(bild, 0, 0); l.globalCompositeOperation = 'destination-out';
    for (const { s, x0, y0 } of davor) l.drawImage(s.bild, s.x, s.y, s.w, s.h, x0 - x, y0 - y, s.w, s.h);
    g.drawImage(c, 0, 0, bild.width, bild.height, x, y, bild.width, bild.height);
  }

  leuchten(name, x, y, anteil = 1, saat = 0, sicht = 1) {
    name = this.bildname(name);
    const s = this.sprites.get(`${name}_licht`);
    if (s && anteil > 0) this.lampen.push([this.fensterbild(name, s, anteil, saat), kunst(x) - s.ax, kunst(y) - s.ay, y, sicht]);
  }

  // Dächer und obere Stockwerke bleiben dunkel, auch wenn eine Laterne dahinter steht
  daecher(l, welt, farbton) {
    welt(); l.globalCompositeOperation = 'source-over'; this.dachbilder ??= new Map();
    for (const { s, d, x0, y0 } of this.haeuser) {
      const hoch = s.ay - 46;
      if (hoch < 8 || s.ersatz) continue;
      let c = this.dachbilder.get(s);
      if (!c) { c = leinwand(s.w, hoch); c.getContext('2d').drawImage(s.bild, s.x, s.y, s.w, hoch, 0, 0, s.w, hoch); this.dachbilder.set(s, c); }
      if (c.ton !== farbton) { const p = c.getContext('2d'); p.globalCompositeOperation = 'source-in'; p.fillStyle = farbton; p.fillRect(0, 0, s.w, hoch); c.ton = farbton; }
      l.globalAlpha = d.sicht; l.drawImage(c, x0, y0);
    }
    l.globalAlpha = 1; l.globalCompositeOperation = 'lighten';
  }

  strassenlicht(szene, schein) {
    const L = PALETTE.licht;
    for (const d of this.sichtdinge) {
      if (d.haus) continue;
      if (d.bild === 'laterne') {
        if (this.hinterHaus(kunst(d.x), d.y0 + 7, d.y)) continue;
        if (!this.hinterHaus(kunst(d.x), kunst(d.y) - 2, d.y)) schein(L[1], d.x + 34, d.y - 4, 104);
        this.leuchten(d.bild, d.x, d.y);
      } else if (d.bild === 'mautstelle') schein(L[0], d.x, d.y, 170, 0.9);
      else if (/^stand|telefonzelle/.test(d.bild)) { if (!this.sparsam) schein(L[1], d.x, d.y - 14, 60, 0.7); this.leuchten(d.bild, d.x, d.y); }
      else if (d.bild === 'brunnen') { if (!this.sparsam) schein(L[0], d.x, d.y - 40, 90, 0.5); }
      else this.leuchten(d.bild, d.x, d.y);
    }
    const ich = this.leute.find((l) => l.f.id === szene.ich);
    if (ich) schein(L[0], ich.x, ich.y - 10, 76, 0.4);
  }

  hauslicht(szene, schein) {
    const L = PALETTE.licht, an = Math.floor(this.zeit * 1.5) & 1;
    const haus = (name, x, y, breit, saat, id, sicht = 1) => {
      const betrieb = !WOHNHAUS.test(name), an_ = szene.fenster?.get?.(id), anteil = klemme(an_ === undefined ? (betrieb ? 1 : this.nacht > 0.95 ? 0.35 : 0.7) : Number(an_), 0, 1);
      if (!anteil) return;
      const n = NEON[name.replace(/^klub_\w$/, 'klub')];
      if (n) { schein(n[an], x - breit * 0.3, y + 10, 130, 0.8); schein(n[1 - an], x + breit * 0.3, y + 10, 130, 0.8); if (!this.sparsam) schein(L[1], x, y + 20, 80, 0.7); } else { schein(L[1], x, y + 10, 84, 0.9); if (!this.sparsam && anteil > 0.3 && streuwert(3, saat * 1e4) > 0.4) schein(L[1], x + (saat - 0.5) * breit * 0.6, y - 44, 60, 0.7, 0.9); }
      this.leuchten(name, x, y, anteil, saat, sicht);
    };
    for (const d of this.sichtdinge) if (d.haus && d.bild !== 'mautstelle') haus(d.bild, d.x, d.y, d.haus[0] * FELD, d.saat, d.tuer, d.sicht);
    for (const p of KARTEN[szene.karte].bauplaetze) {
      const b = szene.bauten?.get?.(p.id);
      if (b?.art && !(b.fertigIn > 0) && !(b.schaden > 0.6) && this.sichtbar(p.x, p.y, 300)) { const wahl = BAUBILDER[b.art] ?? [b.art]; haus(wahl[(Number(p.id.slice(1)) || 0) % wahl.length], p.x, p.y, 210, streuwert(p.x, p.y), p.id); }
    }
  }

  // Steht ein Haus davor? (Punkt in Kunstpixeln, y der Standfläche in Weltpixeln)
  hinterHaus(px, py, y) {
    return this.haeuser.some((h) => h.y > y && px > h.x0 + 8 && px < h.x1 - 8 && py > h.y0 && py < h.y1);
  }

  // Alles, was auch bei Nacht hell bleibt: Ampeln, Blaulicht, Mündungsfeuer
  leuchtendes(g, szene) {
    const karte = KARTEN[szene.karte], jetzt = Date.now() / 1000, P = PALETTE, farbe = { rot: P.licht[3], gelb: P.licht[1], gruen: P.licht[5] };
    for (const d of this.sichtdinge) {
      const oben = d.y0 + Math.round(d.h * 0.1);
      if (d.ampel === undefined || this.hinterHaus(kunst(d.x), oben + 4, d.y)) continue;
      const p = ampelPhase(karte.ampeln[d.ampel], jetzt);
      // Ein Kasten zeigt beide Richtungen: links quer, rechts längs
      for (const [dx, art] of [[-4, 'waagrecht'], [1, 'senkrecht']]) { g.fillStyle = farbe[p[art]]; g.fillRect(kunst(d.x) + dx, oben + { rot: 0, gelb: 5, gruen: 10 }[p[art]], 3, 3); }
    }
    for (const d of this.wagenliste) {
      if (!d.polizei) continue;
      const an = Math.floor(this.zeit * 5) % 2, ruhig = !d.wagen.zustand || d.wagen.zustand === 'faehrt';
      for (const [k, f] of [[-1, P.stoff[5]], [1, P.licht[3]]]) {
        const x = kunst(d.x) + k * 4, y = kunst(d.wagen.y) - 15;
        if (an === (k > 0 ? 1 : 0)) { g.globalAlpha = ruhig ? 0.35 : 0.7; mittig(g, this.lichtfleck(f, 18, 1), x, y); g.globalAlpha = 1; }
        g.fillStyle = f; g.fillRect(x - 2, y - 1, 4, 2);
      }
    }
    for (const e of this.effekte) {
      if (e.typ !== 'schuss' || !Number.isFinite(e.zuX)) continue;
      const u = e.alter / e.dauer, dx = e.zuX - e.x, dy = e.zuY - e.y, l = Math.hypot(dx, dy) || 1, sx = (e.x + (dx / l) * 20) * FEIN, sy = (e.y - 30 + (dy / l) * 14) * FEIN, zx = e.zuX * FEIN, zy = (e.zuY - 28) * FEIN, a = u * 0.6, b = Math.min(1, u + 0.5);
      g.fillStyle = P.licht[1]; linie(g, mische(sx, zx, a), mische(sy, zy, a), mische(sx, zx, b), mische(sy, zy, b), 1);
      if (u < 0.6) { const r = u < 0.3 ? 6 : 3; mittig(g, ellipse(r, r, P.licht[2]), Math.round(sx), Math.round(sy)); mittig(g, ellipse(r >> 1, r >> 1, P.licht[0]), Math.round(sx), Math.round(sy)); }
    }
  }

  // ---------- Schrift und Zeichen, in voller Auflösung ----------

  // Fertig gezeichnete Beschriftung aus dem Zwischenspeicher (in doppelter Auflösung)
  schild(text, { farbe = '#fff', groesse = 13, art = 'text' } = {}) {
    const schluessel = `${art}|${farbe}|${groesse}|${text}`;
    let s = this.schilder.get(schluessel);
    if (s) return s;
    if (this.schilder.size > 220) this.schilder.clear();
    const mess = this.g, schrift = `${art === 'blase' ? 600 : 800} ${groesse}px "Trebuchet MS", system-ui, sans-serif`;
    mess.save(); mess.font = schrift;
    let zeilen = [String(text)];
    if (art === 'blase') {
      zeilen = [''];
      for (const wort of String(text).slice(0, 110).split(/\s+/)) {
        const w = wort.length > 20 ? `${wort.slice(0, 19)}…` : wort, neu = zeilen.at(-1) ? `${zeilen.at(-1)} ${w}` : w;
        if (mess.measureText(neu).width > 168 && zeilen.at(-1)) zeilen.push(w); else zeilen[zeilen.length - 1] = neu;
      }
      if (zeilen.length > 4) { zeilen.length = 4; zeilen[3] += '…'; }
    } else if (zeilen[0].length > 42) zeilen[0] = `${zeilen[0].slice(0, 41)}…`;
    const b = Math.max(...zeilen.map((z) => mess.measureText(z).width)) + (art === 'text' ? 8 : 20), zh = groesse * 1.28, h = zeilen.length * zh + (art === 'blase' ? 22 : art === 'tafel' ? 10 : 6);
    mess.restore();
    const c = leinwand(b * 2, h * 2), g = c.getContext('2d');
    g.scale(2, 2); g.font = schrift; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (art === 'blase') {
      g.beginPath(); g.roundRect(1.5, 1.5, b - 3, h - 11, 10); g.fillStyle = '#fffaf0'; g.fill(); g.strokeStyle = '#4a3428'; g.lineWidth = 1.8; g.stroke();
      g.beginPath(); g.moveTo(b / 2 - 7, h - 10.5); g.lineTo(b / 2 - 1, h - 2); g.lineTo(b / 2 + 6, h - 10.5); g.fill(); g.beginPath(); g.moveTo(b / 2 - 7, h - 9.6); g.lineTo(b / 2 - 1, h - 2); g.lineTo(b / 2 + 6, h - 9.6); g.stroke();
      g.fillStyle = '#33241c'; zeilen.forEach((z, i) => g.fillText(z, b / 2, 7 + zh * (i + 0.5)));
    } else if (art === 'tafel') {
      g.beginPath(); g.roundRect(1, 1, b - 2, h - 2, 8); g.fillStyle = 'rgba(38,27,38,.86)'; g.fill(); g.strokeStyle = farbe; g.lineWidth = 1.6; g.stroke(); g.fillStyle = '#fff6e2'; g.fillText(zeilen[0], b / 2, h / 2 + 0.5);
    } else { g.strokeStyle = 'rgba(38,24,28,.92)'; g.lineWidth = groesse * 0.28; g.strokeText(zeilen[0], b / 2, h / 2); g.fillStyle = farbe; g.fillText(zeilen[0], b / 2, h / 2); }
    s = { c, b, h };
    this.schilder.set(schluessel, s);
    return s;
  }

  // Mittig über (x, y) in CSS-Pixeln
  stelle(g, s, x, y, gr = 1) { g.drawImage(s.c, x - (s.b * gr) / 2, y - s.h * gr, s.b * gr, s.h * gr); }

  marke(id) {
    this.marken ??= new Map();
    if (!this.marken.has(id)) {
      const [farbe, malen] = ZEICHEN[ORTSZEICHEN[id.replace(/_\d+$/, '')] ?? id.replace(/_\d+$/, '')] ?? ZEICHEN.stern, c = leinwand(80, 96), g = c.getContext('2d');
      g.scale(2, 2); g.translate(20, 19);
      const form = () => { g.beginPath(); g.arc(0, 0, 15, Math.PI * 0.72, Math.PI * 0.28); g.lineTo(0, 24); g.closePath(); };
      g.save(); g.translate(0, 1.6); g.fillStyle = 'rgba(30,20,20,.35)'; form(); g.fill(); g.restore();
      form(); g.fillStyle = '#fff8e8'; g.fill(); g.beginPath(); g.arc(0, 0, 12.4, 0, TAU); g.fillStyle = farbe; g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 2.1; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); malen(g); g.stroke();
      this.marken.set(id, c);
    }
    return this.marken.get(id);
  }

  beschrifte(g, szene) {
    const { zoom: z, dpr, B, H } = this, karte = KARTEN[szene.karte], w = this.welt(szene.karte);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1;
    const X = (x) => (x - this.links) * z, Y = (y) => (y - this.oben) * z, gr = klemme(z, 0.85, 1.15);

    const ich = szene.auto ?? this.leute.find((l) => l.f.id === szene.ich);
    for (const [id, o] of Object.entries(karte.orte)) {
      const m = this.markenort(w, id, o);
      if (!this.sichtbar(m.x, m.y, 40)) continue;
      const nah = ich ? Math.hypot(ich.x - o.x, ich.y - o.y) : 999, y = Y(m.y) + Math.sin(this.zeit * 2 + o.x) * 2.5, s = nah < 90 ? 1.18 : 0.92;
      g.globalAlpha = nah < 90 ? 1 : 0.9; g.drawImage(this.marke(id), X(m.x) - 20 * s, y - 24 * s, 40 * s, 48 * s); g.globalAlpha = 1;
      if (nah < 230) this.stelle(g, this.schild(o.name, { groesse: 13 }), X(m.x), y - 22 * s, 1);
    }

    if (szene.karte === 'stadt') this.ladetafeln(g, szene, X, Y);
    for (const { t, d } of w.wohnen) {
      const da = szene.haeuser?.get?.(t.id);
      if (!da || !this.sichtbar(d.x, t.y - 96, 60)) continue;
      const weit = ich ? Math.hypot(ich.x - t.x, ich.y - t.y) : 999;
      if (da.zuhause && da.besitzer === 'ich') g.drawImage(this.marke('versteck'), X(t.x) - 18, Y(t.y - 112) - 22, 36, 44);
      if (weit < 230 && da.name) this.stelle(g, this.schild(da.besitzer === 'ich' ? da.name : `${da.zuhause ? 'Zuhause' : 'Haus'} von ${da.name}`, { groesse: 12, farbe: gruppenfarbe(da.besitzer) ?? '#bfe4ff' }), X(t.x), Y(t.y - 112) - 22);
    }

    for (const d of KARTEN[szene.karte].bauplaetze) {
      const bau = szene.bauten?.get?.(d.id);
      if (bau?.fertigIn > 0 && this.sichtbar(d.x, d.y - 60)) this.stelle(g, this.schild(`noch ${zeitspanne(bau.fertigIn).replace('Tagen', 'Tage')}`, { art: 'tafel', farbe: '#ffb648', groesse: 13 }), X(d.x), Y(d.y - 70), gr);
    }

    for (const d of this.wagenliste) {
      const f = d.wagen, x = X(d.x), y = Y(f.y - 62);
      if (f.warnung !== null && f.warnung !== undefined) {
        const p = 1 + Math.sin(this.zeit * 9) * 0.12;
        g.save(); g.translate(x, y - 14); g.scale(p, p); g.fillStyle = '#ffcf33'; g.strokeStyle = '#3a2418'; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, -16); g.lineTo(17, 13); g.lineTo(-17, 13); g.closePath(); g.stroke(); g.fill();
        g.fillStyle = '#3a2418'; g.font = '900 20px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 0, 3); g.restore();
        if (f.warnung > 0) this.stelle(g, this.schild(`${Math.ceil(f.warnung)} s`, { groesse: 12, farbe: '#ffe08a' }), x, y - 32);
      } else if (f.besitzer === 'ich' && f.ladung > 0) this.stelle(g, this.schild(String(Math.round(f.ladung)), { art: 'tafel', farbe: EIGEN, groesse: 11 }), x, y + 8);
    }

    for (const l of this.leute) {
      const { f } = l, x = X(l.x), kopf = Y(l.y - 66), selbst = f.id === szene.ich, gewaehlt = f.id === szene.auswahl, verletzt = f.maxLeben > 0 && f.leben < f.maxLeben - 0.01;
      let y = kopf;
      if (f.animation === 'liegen') continue;
      if ((verletzt || gewaehlt) && f.maxLeben > 0) {
        const b = 38, a = klemme(f.leben / f.maxLeben, 0, 1);
        g.fillStyle = 'rgba(30,20,24,.8)'; g.beginPath(); g.roundRect(x - b / 2 - 1.5, y - 7, b + 3, 7, 3.5); g.fill();
        if (a > 0) { g.fillStyle = f.feind ? FEIND : a > 0.5 ? '#6fdc6a' : a > 0.25 ? '#ffc93c' : '#ff6a4d'; g.beginPath(); g.roundRect(x - b / 2, y - 5.5, Math.max(4, b * a), 4, 2); g.fill(); }
        y -= 8;
      }
      if (f.name && (gewaehlt || l.fremd || (f.feind && verletzt) || (selbst && l.s.ruhe > 4))) { this.stelle(g, this.schild(l.fremd && f.netz && f.art === 'dealer' ? `${f.stoert ? '! ' : ''}Dealer von ${szene.namen?.get(f.netz)?.name ?? 'jemandem'}` : f.name, { farbe: f.feind || f.stoert ? '#ffb0a6' : l.fremd ? '#bfe4ff' : f.besitzer === 'ich' ? '#ffe9a8' : '#fff', groesse: 13 }), x, y); y -= 16; }
      if (f.waffe && f.waffe !== 'keine' && !(selbst && szene.traegt) && (f.besitzer === 'ich' || f.feind || gewaehlt)) g.drawImage(this.waffenbild(f.waffe), x + 11 * gr, Y(l.y - 34), 18 * gr, 18 * gr);
      if (f.spruch) this.stelle(g, this.schild(f.spruch, { art: 'blase', groesse: 13 }), x, y - 1);
    }

    for (const h of szene.hinweise ?? []) if (this.sichtbar(h.x, h.y)) this.stelle(g, this.schild(h.text, { art: 'tafel', farbe: '#ffd24a', groesse: 13 }), X(h.x), Y(h.y - 74) + Math.sin(this.zeit * 3) * 3);

    for (const z of szene.zeugen ?? []) if (this.sichtbar(z.x, z.y, 60)) { const l = z.figur && this.leute.find((p) => p.f.id === z.figur); if (l || !z.figur) this.zeugenzeichen(g, X((l || z).x) + (l?.f.spruch ? 34 : 0), l ? Y(l.y - 66) - 18 : Y(z.y), z); }

    this.blaulicht(g, szene, B, H);
    if (szene.ziel) this.zielpfeil(g, X(szene.ziel.x), Y(szene.ziel.y), B, H);

    let blitz = 0;
    for (const e of this.effekte) {
      const u = e.alter / e.dauer;
      if (e.typ === 'geld' || e.typ === 'text') {
        g.globalAlpha = klemme((1 - u) * 2.2, 0, 1);
        this.stelle(g, this.schild(e.text ?? '$', { farbe: e.typ === 'text' ? '#fff' : String(e.text).startsWith('-') ? '#ff9c8a' : '#9dff8f', groesse: 17 }), X(e.x), Y(e.y - 60) - (1 - (1 - u) ** 2) * 38, 1 + Math.max(0, 0.12 - u) * 3);
      } else if (e.typ === 'hupe') {
        g.globalAlpha = klemme((1 - u) * 4, 0, 1);
        this.stelle(g, this.schild('Tut!', { art: 'blase', groesse: 13 }), X(e.x), Y(e.y - 46));
      } else if (e.typ === 'blitz') blitz = Math.max(blitz, (1 - u) * 0.6);
    }
    if (blitz > 0) { g.globalAlpha = Math.min(1, blitz); g.fillStyle = '#fff'; g.fillRect(0, 0, B, H); }
    g.globalAlpha = 1;

    const v = viertelBei(szene.karte, szene.kamera?.x, szene.kamera?.y), n = this.viertelname;
    if (v && v.id !== n.id) { n.id = v.id; n.seit = 0; n.v = v; } else n.seit += this.dt;
    if (n.v && n.seit < 3.2) {
      g.globalAlpha = klemme(n.seit / 0.5, 0, 1) * klemme((3.2 - n.seit) / 0.8, 0, 1);
      const besitzer = szene.gebiete?.get?.(n.v.id)?.besitzer;
      this.stelle(g, this.schild(n.v.name, { groesse: this.handy ? 25 : 34, farbe: gruppenfarbe(besitzer) ?? '#fff3d6' }), B / 2, H * 0.24 - (1 - klemme(n.seit / 0.5, 0, 1)) * -10);
      g.globalAlpha = 1;
    }
  }

  // Streife mit Sirene außerhalb des Bildes: nur ein schwacher Schein am Rand in ihrer ungefähren Richtung
  blaulicht(g, szene, B, H) {
    const mx = (this.links + this.rechts) / 2, my = (this.oben + this.unten) / 2;
    for (const f of [...werteListe(szene.fahrzeuge), ...werteListe(szene.autos)]) {
      if (!/^(streife|polizei|polizeiauto)$/.test(f.art ?? '') || this.sichtbar(f.x, f.y, 0)) continue;
      const sirene = f.sirene ?? !!(f.jagt || f.einsatz), weit = Math.hypot(f.x - mx, f.y - my);
      if (!sirene || weit > 1900) continue;
      // Grob: die Richtung wird auf Achtel gerundet
      const w = Math.round(Math.atan2(f.y - my, f.x - mx) / (Math.PI / 4)) * (Math.PI / 4), c = Math.cos(w), s = Math.sin(w), t = Math.min(B / 2 / Math.max(1e-6, Math.abs(c)), H / 2 / Math.max(1e-6, Math.abs(s)));
      const x = B / 2 + c * t, y = H / 2 + s * t, r = Math.min(B, H) * 0.34, q = g.createRadialGradient(x, y, 0, x, y, r), an = Math.floor(this.zeit * 3) & 1;
      q.addColorStop(0, an ? 'rgba(74,120,255,.42)' : 'rgba(255,70,80,.36)'); q.addColorStop(1, an ? 'rgba(74,120,255,0)' : 'rgba(255,70,80,0)');
      g.globalAlpha = klemme(1.25 - weit / 1900, 0.25, 0.9); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
    }
  }

  zielpfeil(g, x, y, B, H) {
    const rand = 46, da = x > rand * 0.5 && x < B - rand * 0.5 && y > rand && y < H - rand * 0.5, n = Math.sin(this.zeit * 5) * 5;
    g.save(); g.lineJoin = 'round'; g.strokeStyle = '#4a2b12'; g.lineWidth = 3; g.fillStyle = '#ffd24a';
    if (da) {
      const u = (this.zeit * 0.9) % 1;
      g.save(); g.globalAlpha = 1 - u; g.strokeStyle = '#ffd24a'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, 10 + u * 24, 5 + u * 12, 0, 0, TAU); g.stroke(); g.restore();
      g.translate(x, y - 14 - Math.abs(n) * 1.6);
    } else {
      const a = Math.atan2(y - H / 2, x - B / 2), t = Math.min((B / 2 - rand) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - rand) / Math.abs(Math.sin(a) || 1e-6));
      g.translate(B / 2 + Math.cos(a) * (t + n), H / 2 + Math.sin(a) * (t + n)); g.rotate(a - Math.PI / 2);
    }
    g.beginPath(); g.moveTo(0, 0); g.lineTo(13, -15); g.lineTo(5.5, -15); g.lineTo(5.5, -30); g.lineTo(-5.5, -30); g.lineTo(-5.5, -15); g.lineTo(-13, -15); g.closePath(); g.stroke(); g.fill();
    g.restore();
  }
}
