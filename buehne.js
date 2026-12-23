// Zeichnet die Welt auf ein Canvas: Boden in Kacheln, Objekte und Figuren nach Tiefe, Licht, Effekte, Kamera.
import { FELD, KARTEN, GEBAEUDE, bodenBei, untergrund, viertelBei, streuwert, rauschen, ampelPhase } from './welt.js';

const KACHEL = 480;
const TAU = Math.PI * 2;
const klemme = (w, a, b) => Math.max(a, Math.min(b, w));
const mische = (a, b, t) => a + (b - a) * t;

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

// ---------- Gemalte Muster, nahtlos kachelbar ----------

const MUSTER = 384, FEIN = 1.5;

function muster(malen, groesse = MUSTER) {
  const c = leinwand(groesse * FEIN, groesse * FEIN), g = c.getContext('2d');
  g.scale(FEIN, FEIN);
  // ueberall() wiederholt alles, was über den Rand ragt
  const ueberall = (x, y, r, tun) => {
    for (const ox of [-groesse, 0, groesse]) {
      for (const oy of [-groesse, 0, groesse]) {
        if (x + ox + r < 0 || x + ox - r > groesse || y + oy + r < 0 || y + oy - r > groesse) continue;
        g.save(); g.translate(x + ox, y + oy); tun(g); g.restore();
      }
    }
  };
  malen(g, ueberall, groesse);
  return c;
}

const fleck = (g, b, h) => { g.beginPath(); g.ellipse(0, 0, b, h, 0, 0, TAU); g.fill(); };

function tupfen(ueberall, G, z, anzahl, farben, klein, gross, alpha, platt = 0.6) {
  for (let i = 0; i < anzahl; i++) {
    const r = mische(klein, gross, z()), x = z() * G, y = z() * G, f = farben[Math.floor(z() * farben.length)], w = z() * TAU;
    ueberall(x, y, r * 1.2, (g) => { g.globalAlpha = alpha * (0.5 + z() * 0.5); g.fillStyle = f; g.rotate(w); fleck(g, r, r * platt); });
  }
}

function halme(g, z, n, breit, hoch, farben) {
  for (let i = 0; i < n; i++) {
    const x = (z() - 0.5) * breit, l = hoch * (0.6 + z() * 0.5), k = x * 0.5 + (z() - 0.5) * 3;
    g.fillStyle = farben[Math.floor(z() * farben.length)];
    g.beginPath(); g.moveTo(x - 1.1, 0); g.quadraticCurveTo(x - 0.4 + k * 0.3, -l * 0.6, x + k, -l); g.quadraticCurveTo(x + 1.2 + k * 0.3, -l * 0.5, x + 1.1, 0); g.fill();
  }
}

function grasmuster(grund, dunkel, hell, saat) {
  const z = zufallsfolge(saat);
  return muster((g, u, G) => {
    g.fillStyle = grund; g.fillRect(0, 0, G, G);
    tupfen(u, G, z, 90, [dunkel[0], hell[0]], 18, 52, 0.16, 0.7);
    tupfen(u, G, z, 260, [dunkel[0], dunkel[1], hell[0]], 3, 9, 0.22);
    for (let i = 0; i < 620; i++) {
      const s = z() < 0.5;
      u(z() * G, z() * G, 10, (c) => { c.globalAlpha = 0.34 + z() * 0.3; halme(c, z, 3, 7, 5.5, s ? dunkel : hell); });
    }
  });
}

function baueMuster() {
  const m = {};
  m.gras = grasmuster('#7fb950', ['#5f9c3d', '#4f8b37'], ['#9bd061', '#b2dd70'], 1);
  m.wald = grasmuster('#4f8f43', ['#366f35', '#2c5f30'], ['#69a94c', '#84bd55'], 2);
  let z = zufallsfolge(3);
  m.sumpf = muster((g, u, G) => {
    g.fillStyle = '#6d7f45'; g.fillRect(0, 0, G, G);
    tupfen(u, G, z, 70, ['#4c5f35', '#5b5a38', '#7f9350'], 16, 44, 0.3);
    tupfen(u, G, z, 200, ['#43542f', '#93a35c', '#5a4e33'], 3, 8, 0.3);
    for (let i = 0; i < 260; i++) u(z() * G, z() * G, 12, (c) => { c.globalAlpha = 0.5; halme(c, z, 3, 7, 8, ['#3f5a2c', '#9aa85a', '#5f7a37']); });
  });
  z = zufallsfolge(4);
  m.sand = muster((g, u, G) => {
    g.fillStyle = '#f0d9a0'; g.fillRect(0, 0, G, G);
    tupfen(u, G, z, 80, ['#e2c283', '#fbeabf'], 16, 46, 0.24, 0.5);
    g.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      const l = 14 + z() * 26;
      u(z() * G, z() * G, 44, (c) => {
        c.globalAlpha = 0.35; c.lineWidth = 1.6; c.strokeStyle = '#d5b272'; c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(0, -6, l, 0); c.stroke();
        c.strokeStyle = '#fff3d0'; c.beginPath(); c.moveTo(-l, 2); c.quadraticCurveTo(0, -4, l, 2); c.stroke();
      });
    }
    tupfen(u, G, z, 700, ['#c9a566', '#fff6dc', '#b8925a'], 0.5, 1.5, 0.6);
  });
  z = zufallsfolge(5);
  m.erde = muster((g, u, G) => {
    g.fillStyle = '#c39a63'; g.fillRect(0, 0, G, G);
    tupfen(u, G, z, 90, ['#a97e4b', '#d8b27a'], 14, 40, 0.28, 0.6);
    tupfen(u, G, z, 260, ['#94693b', '#e0bf8b'], 1.5, 5, 0.35);
    for (let i = 0; i < 90; i++) {
      const r = 1.6 + z() * 2.8, f = ['#b9a68a', '#a08a6c', '#d6c6aa'][Math.floor(z() * 3)];
      u(z() * G, z() * G, 6, (c) => { c.fillStyle = '#7a5530'; c.globalAlpha = 0.45; c.translate(0.8, 1.2); fleck(c, r, r * 0.75); c.translate(-0.8, -1.2); c.globalAlpha = 1; c.fillStyle = f; fleck(c, r, r * 0.75); c.fillStyle = '#fff'; c.globalAlpha = 0.35; c.translate(-r * 0.3, -r * 0.25); fleck(c, r * 0.4, r * 0.25); });
    }
  });
  z = zufallsfolge(6);
  m.fels = muster((g, u, G) => {
    g.fillStyle = '#a99c86'; g.fillRect(0, 0, G, G);
    tupfen(u, G, z, 80, ['#8a7d6b', '#c4b89f'], 12, 40, 0.4, 0.6);
    for (let i = 0; i < 46; i++) {
      const w = z() * TAU, l = 14 + z() * 26;
      u(z() * G, z() * G, 44, (c) => { c.rotate(w); c.strokeStyle = '#6f6455'; c.globalAlpha = 0.5; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-l, 0); c.lineTo(-l * 0.3, 4); c.lineTo(l * 0.4, -3); c.lineTo(l, 2); c.stroke(); c.translate(0, 1.8); c.strokeStyle = '#d9cfb9'; c.stroke(); });
    }
    tupfen(u, G, z, 120, ['#7f9c4c', '#6d8a42'], 2, 7, 0.35);
  });
  const asphalt = (saat, grund, dunkel, hell) => { const q = zufallsfolge(saat); return muster((g, u, G) => {
    g.fillStyle = grund; g.fillRect(0, 0, G, G);
    tupfen(u, G, q, 60, [dunkel, hell], 18, 56, 0.16, 0.5);
    tupfen(u, G, q, 1500, [dunkel, hell, '#8b8a90'], 0.5, 1.3, 0.4, 1);
  }); };
  m.asphalt0 = asphalt(7, '#827a70', '#6a6259', '#9a9184');
  m.asphalt = asphalt(8, '#66656e', '#54535d', '#7a7982');
  m.asphalt3 = asphalt(9, '#54555f', '#494a54', '#62636d');
  z = zufallsfolge(10);
  const platten = (grund, toene, fuge, P, versatz) => muster((g, u, G) => {
    g.fillStyle = fuge; g.fillRect(0, 0, G, G);
    const n = Math.round(G / P);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = i * P + (versatz && j % 2 ? P / 2 : 0), y = j * P, f = toene[Math.floor(z() * toene.length)];
        u(x + P / 2, y + P / 2, P * 0.75, (c) => {
          const b = P / 2 - 0.9;
          c.fillStyle = f; c.beginPath(); c.roundRect(-b, -b, 2 * b, 2 * b, 2.4); c.fill();
          c.globalAlpha = 0.35; c.strokeStyle = '#fff'; c.lineWidth = 1; c.beginPath(); c.moveTo(-b + 2, b - 3); c.lineTo(-b + 1, -b + 1); c.lineTo(b - 3, -b + 1); c.stroke();
          c.globalAlpha = 0.16; c.strokeStyle = '#4a3a28'; c.beginPath(); c.moveTo(b - 0.6, -b + 3); c.lineTo(b - 0.6, b - 0.6); c.lineTo(-b + 3, b - 0.6); c.stroke();
        });
      }
    }
    tupfen(u, G, z, 26, ['#6b5a45', '#fff4da'], 14, 40, 0.03, 0.6);
    tupfen(u, G, z, 200, ['#6b5a45'], 0.6, 1.4, 0.25);
  });
  m.gehweg = platten('#d8ccb4', ['#dccfb6', '#d3c5aa', '#e2d7c0', '#cfc2a9'], '#a89a80', 24, true);
  m.platz = platten('#e0b98c', ['#e3bd90', '#d9ac7c', '#e9cba2', '#d79f72', '#eed6b2'], '#a87a52', 32, false);
  z = zufallsfolge(11);
  m.beton = muster((g, u, G) => {
    g.fillStyle = '#bdb5a6'; g.fillRect(0, 0, G, G);
    tupfen(u, G, z, 80, ['#a59c8c', '#d0c9bb'], 16, 50, 0.25, 0.6);
    tupfen(u, G, z, 16, ['#6f665a', '#8a7a62'], 7, 20, 0.16, 0.7);
    tupfen(u, G, z, 700, ['#8d8475', '#e0dacd'], 0.5, 1.4, 0.4, 1);
    for (let i = 0; i < G; i += 96) {
      g.globalAlpha = 0.5; g.strokeStyle = '#8f8677'; g.lineWidth = 2; g.beginPath(); g.moveTo(i, 0); g.lineTo(i, G); g.moveTo(0, i); g.lineTo(G, i); g.stroke();
      g.strokeStyle = '#ddd6c8'; g.lineWidth = 1; g.beginPath(); g.moveTo(i + 1.6, 0); g.lineTo(i + 1.6, G); g.moveTo(0, i + 1.6); g.lineTo(G, i + 1.6); g.stroke();
    }
    g.globalAlpha = 1;
  });
  // Netz aus hellen Linien wie Licht auf flachem Wasser: Ränder zwischen Zellen
  z = zufallsfolge(12);
  const W = 256, wc = leinwand(W, W), wg = wc.getContext('2d'), bild = wg.createImageData(W, W), punkte = Array.from({ length: 34 }, () => [z() * W, z() * W]);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      let a = 1e9, b = 1e9;
      const vx = x + 7 * Math.sin((y / W) * TAU * 3), vy = y + 7 * Math.sin((x / W) * TAU * 2);
      for (const [px, py] of punkte) {
        let dx = Math.abs(vx - px) % W, dy = Math.abs(vy - py) % W;
        dx = Math.min(dx, W - dx); dy = Math.min(dy, W - dy) * 1.5;
        const d = dx * dx + dy * dy;
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      const rand = Math.sqrt(b) - Math.sqrt(a), i = (y * W + x) * 4;
      bild.data[i] = 214; bild.data[i + 1] = 252; bild.data[i + 2] = 246;
      bild.data[i + 3] = klemme(1 - rand / 5, 0, 1) ** 1.5 * 170;
    }
  }
  wg.putImageData(bild, 0, 0);
  m.wellen = wc;
  return m;
}

function baueKleinkram() {
  const machen = (b, h, n, malen) => Array.from({ length: n }, (_, i) => {
    const c = leinwand(b * 2, h * 2), g = c.getContext('2d');
    g.scale(2, 2);
    malen(g, zufallsfolge(500 + i * 7 + b * 31), i);
    return { c, b, h };
  });
  const stein = machen(24, 22, 20, (g, z, i) => {
    const farbe = ['#cbbfa8', '#b9ad98', '#d8ccb5', '#aca18e', '#c2b094', '#bfb8ab'][i % 6];
    const n = 8, r = Array.from({ length: n }, () => 0.86 + z() * 0.2), w = z();
    const form = (dx, dy, s) => {
      g.beginPath();
      for (let k = 0; k <= n; k++) {
        const p = (q) => { const a = ((q + w) / n) * TAU; return [12 + dx + Math.cos(a) * 9 * r[q % n] * s, 11 + dy + Math.sin(a) * 7.6 * r[q % n] * s]; };
        const a = p(k), b = p(k + 1), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (k) g.quadraticCurveTo(a[0], a[1], m[0], m[1]); else g.moveTo(m[0], m[1]);
      }
    };
    g.fillStyle = 'rgba(62,46,28,.55)'; form(0.8, 1.9, 1.02); g.fill();
    g.fillStyle = farbe; form(0, 0, 1); g.fill();
    g.save(); g.clip();
    g.fillStyle = 'rgba(80,62,40,.28)'; g.beginPath(); g.ellipse(13.5, 18, 11, 5, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,250,234,.5)'; g.beginPath(); g.ellipse(9.5, 6.6, 6, 2.8, -0.3, 0, TAU); g.fill();
    for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(90,72,50,.25)'; g.fillRect(4 + z() * 16, 5 + z() * 12, 1, 1); }
    g.restore();
  });
  const gruen = ['#4f8f36', '#6fae45', '#94cb58', '#b4de6e'], wald = ['#2d6431', '#417f39', '#5f9f44', '#7fb950'];
  const bueschel = machen(18, 14, 10, (g, z) => { g.translate(9, 13); g.fillStyle = 'rgba(40,70,25,.25)'; fleck(g, 7, 2); halme(g, z, 7, 11, 9, gruen); });
  const waldbueschel = machen(20, 18, 10, (g, z) => { g.translate(10, 16); g.fillStyle = 'rgba(20,45,20,.3)'; fleck(g, 8, 2.4); halme(g, z, 8, 13, 12, wald); });
  const bluemchen = machen(16, 14, 12, (g, z, i) => {
    const f = ['#ffffff', '#ffd84d', '#ff8fb8', '#c79bff', '#ff7a59', '#8ed3ff'][i % 6];
    g.translate(8, 12); halme(g, z, 4, 8, 6, gruen);
    for (let k = 0; k < 3; k++) {
      const x = (z() - 0.5) * 10, y = -3 - z() * 5;
      g.fillStyle = f;
      for (let b = 0; b < 5; b++) { g.beginPath(); g.arc(x + Math.cos((b / 5) * TAU) * 1.5, y + Math.sin((b / 5) * TAU) * 1.3, 1.15, 0, TAU); g.fill(); }
      g.fillStyle = f === '#ffd84d' ? '#c9781f' : '#ffe27a'; g.beginPath(); g.arc(x, y, 0.95, 0, TAU); g.fill();
    }
  });
  const kiesel = machen(14, 10, 6, (g, z) => {
    for (let k = 0; k < 3; k++) {
      const x = 3 + z() * 8, y = 3 + z() * 4, r = 1.3 + z() * 1.8;
      g.save(); g.translate(x, y); g.fillStyle = 'rgba(60,45,25,.4)'; g.translate(0.6, 0.9); fleck(g, r, r * 0.75); g.translate(-0.6, -0.9);
      g.fillStyle = ['#c9bda6', '#a99c86', '#e1d7c3'][k]; fleck(g, r, r * 0.75); g.restore();
    }
  });
  const muschel = machen(12, 12, 6, (g, z, i) => {
    g.translate(6, 7); g.rotate(z() * TAU);
    if (i % 3 === 0) { g.fillStyle = '#ff8a5c'; g.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 1.8 : 4.6, a = (k / 10) * TAU; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); } else {
      g.fillStyle = i % 3 === 1 ? '#fff3e6' : '#ffc9c9'; g.beginPath(); g.arc(0, 1, 3.6, Math.PI, 0); g.lineTo(0, 3.4); g.fill();
      g.strokeStyle = 'rgba(150,90,80,.4)'; g.lineWidth = 0.6; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(0, 3); g.lineTo(k * 1.4, -1.6); g.stroke(); }
    }
  });
  const seerose = machen(26, 18, 4, (g, z, i) => {
    g.translate(13, 9); g.fillStyle = 'rgba(10,50,50,.3)'; g.translate(1, 2); fleck(g, 9, 6); g.translate(-1, -2);
    g.fillStyle = ['#4f9a45', '#68b24d'][i % 2]; g.beginPath(); g.moveTo(0, 0); g.ellipse(0, 0, 9, 6, 0, 0.4 + z(), 6 + z() * 0.3); g.fill();
    if (i > 1) { g.fillStyle = '#ff9ecb'; for (let k = 0; k < 6; k++) { g.save(); g.translate(1, -1); g.rotate((k / 6) * TAU); g.translate(2.4, 0); fleck(g, 2.2, 1.2); g.restore(); } g.fillStyle = '#ffe27a'; g.translate(1, -1); fleck(g, 1.2, 1); }
  });
  return { stein, bueschel, waldbueschel, bluemchen, kiesel, muschel, seerose };
}

// ---------- Ackerbau: Beet als Unterlage, darüber je Pflanzenreihe ein Streifen ----------

const reihen = (h) => { const n = Math.floor(h / 32); return Array.from({ length: n }, (_, i) => ((i + 0.72) * h) / n); };
const FELDZUSTAND = { brach: 'brach', leer: 'brach', bestellt: 'bestellt', gesaet: 'bestellt', waechst: 'waechst', 'wächst': 'waechst', reif: 'reif', verbrannt: 'verbrannt', abgebrannt: 'verbrannt' };

function beetbild(b, h, art) {
  const c = leinwand((b + 16) * 2, (h + 16) * 2), g = c.getContext('2d'), z = zufallsfolge(b * 7 + h + art.length);
  const tot = art === 'verbrannt', [rand, erde, dunkel, hell] = tot ? ['#4a3c33', '#3b3231', '#292324', '#5b504c'] : art === 'brach' ? ['#8d7044', '#a5824f', '#876639', '#bd9a63'] : ['#6d4a2b', '#82572f', '#5f3d21', '#a0713f'];
  g.scale(2, 2); g.translate(8, 8);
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
  return c;
}

// Stufe 0 Keimling … 4 reif, 5 Unkraut auf der Brache, 6 verkohlt
function pflanzenstreifen(b, stufe, saat) {
  const H = 52, c = leinwand(b * 2, H * 2), g = c.getContext('2d'), z = zufallsfolge(900 + stufe * 31 + saat);
  g.scale(2, 2);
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
  return c;
}

function lichtkegel(farbe, weich = 0.5) {
  const c = leinwand(128, 128), g = c.getContext('2d'), v = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  v.addColorStop(0, `rgba(${farbe},1)`); v.addColorStop(weich * 0.5, `rgba(${farbe},.62)`); v.addColorStop(weich + 0.2, `rgba(${farbe},.2)`); v.addColorStop(1, `rgba(${farbe},0)`);
  g.fillStyle = v; g.fillRect(0, 0, 128, 128);
  return c;
}

// ---------- Boden einer Karte ----------

const STUFEN = [
  { muster: 'asphalt0', bord: '#b5a689', strich: 0 },
  { muster: 'asphalt', bord: '#cfc6b3', strich: 0.45 },
  { muster: 'asphalt', bord: '#ddd5c4', strich: 0.9 },
  { muster: 'asphalt3', bord: '#efe9dc', strich: 1 },
];

class Boden {
  constructor(karte, muster, klein) {
    this.karte = karte; this.klein = klein;
    this.gemalt = muster;
    const { breite: B, hoehe: H } = karte, art = (x, y) => karte.boden[y][x];
    const ringe = (zeichen) => raender(B, H, FELD, (x, y) => zeichen.includes(art(x, y)));
    // Feinraster: Wege und Flüsse nach ihrer wirklichen Kurve statt nach Feldern
    const F = 3, z = FELD / F, fein = Array.from({ length: H * F }, (_, y) => Array.from({ length: B * F }, (_, x) => karte.unterlage[Math.floor(y / F)][Math.floor(x / F)]));
    for (const l of karte.linien) {
      if (!'ekw'.includes(l.art)) continue;
      const r = (l.breite * FELD) / 2;
      l.punkte.forEach((b, i) => {
        if (!i) return;
        const a = l.punkte[i - 1], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8);
        for (let k = 0; k <= n; k++) {
          const px = mische(a.x, b.x, k / n), py = mische(a.y, b.y, k / n);
          for (let y = Math.max(0, Math.floor((py - r) / z)); y <= Math.min(H * F - 1, (py + r) / z); y++) for (let x = Math.max(0, Math.floor((px - r) / z)); x <= Math.min(B * F - 1, (px + r) / z); x++) {
            if (Math.hypot((x + 0.5) * z - px, (y + 0.5) * z - py) < r && !'aphqtbr'.includes(karte.boden[Math.floor(y / F)][Math.floor(x / F)])) fein[y][x] = l.art;
          }
        }
      });
    }
    const feinringe = (drin) => raender(B * F, H * F, z, (x, y) => drin(fein[y][x], x, y));
    const weich = (zeichen, unruhe = 13) => pfadAus(feinringe((c) => zeichen.includes(c)).map((r) => glaette(r, unruhe)));
    // Unter Kai und Steg geht das Wasser weiter, damit an den Kanten nichts hervorblitzt
    const nebenan = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([i, j]) => art(klemme(x + i, 0, B - 1), klemme(y + j, 0, H - 1)) === 'w');
    const nass = (c, x, y) => 'wh'.includes(c) || ('br'.includes(c) && nebenan(Math.floor(x / F), Math.floor(y / F)));
    const betoniert = (x, y) => art(x, y) === 'b' || ('pa'.includes(art(x, y)) && [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([i, j]) => art(klemme(x + i, 0, B - 1), klemme(y + j, 0, H - 1)) === 'b'));
    this.pfad = {
      d: weich('d', 30), m: weich('m', 24), f: weich('f', 20), s: weich('swh'), e: weich('e'), k: weich('k', 7), t: eckigerPfad(ringe('t'), 16),
      b: eckigerPfad(raender(B, H, FELD, betoniert), 6), r: eckigerPfad(ringe('r'), 3), h: eckigerPfad(ringe('h'), 2), q: eckigerPfad(ringe('q'), 14),
      w: pfadAus(feinringe(nass).map((r) => glaette(r, 13))),
    };
    this.tuempel = feinringe(nass).filter((r) => r.length < 60).map((r) => glaette(r, 13));
    this.pfad.tuempel = pfadAus(this.tuempel);
    this.ufer = feinringe((c) => 'wh'.includes(c)).map((r) => glaette(r, 13)).flatMap((r) => this.uferstuecke(r));
    this.hat = new Set(karte.boden.join(''));
    this.linien = karte.linien.filter((l) => l.art === 'a').map((l) => ({
      ...l, pfad: (() => { const p = new Path2D(); l.punkte.forEach((q, i) => (i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y))); return p; })(),
    }));
    // Feldwege laufen über den Gehweg bis auf die Fahrbahn
    this.muendungen = [];
    for (const l of karte.linien) {
      if (l.strasse !== 'feld') continue;
      for (const ende of [l.punkte, [...l.punkte].reverse()]) {
        if (!karte.linien.some((s) => s.art === 'a' && s.punkte.some((q) => Math.hypot(q.x - ende[0].x, q.y - ende[0].y) < 60))) continue;
        const p = new Path2D();
        ende.slice(0, 9).forEach((q, i) => (i ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y)));
        this.muendungen.push({ x: ende[0].x, y: ende[0].y, pfad: p, breite: l.breite, gehweg: 0 });
      }
    }
    this.zebra = this.uebergaenge();
    this.uebersicht = this.malUebersicht();
  }

  // Uferpunkte mit Richtung zum Wasser, in Stücken, damit nur Sichtbares gezeichnet wird
  uferstuecke(ring) {
    const { karte } = this, stuecke = [];
    let jetzt = [];
    const ende = () => { if (jetzt.length > 2) stuecke.push({ p: jetzt, klein: ring.length < 60, x: jetzt[jetzt.length >> 1][0], y: jetzt[jetzt.length >> 1][1] }); jetzt = []; };
    for (let i = 0; i <= ring.length; i++) {
      const a = ring[i % ring.length], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      const land = bodenBei(karte.id, a[0] - nx * 20, a[1] - ny * 20), hier = bodenBei(karte.id, a[0] + nx * 14, a[1] + ny * 14);
      if (!land || land === 'h' || hier === 'h' || 'wbr'.includes(land)) { ende(); continue; }
      jetzt.push([a[0], a[1], nx, ny]);
      if (jetzt.length > 40) { const l2 = jetzt.at(-1); ende(); jetzt.push(l2); }
    }
    ende();
    return stuecke;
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

  malUebersicht() {
    const { karte, pfad } = this, m = 0.125, c = leinwand(karte.breite * FELD * m, karte.hoehe * FELD * m), g = c.getContext('2d');
    g.scale(m, m);
    g.fillStyle = '#7fb950'; g.fillRect(0, 0, 1e5, 1e5);
    const farben = { d: '#55954a', m: '#6d7f45', f: '#a99c86', s: '#f0d9a0', w: '#2ba3ab', e: '#c39a63', k: '#c2b49a', t: '#e0b98c', b: '#bdb5a6', r: '#66656e', h: '#b07a45', q: '#5fd6dc' };
    for (const [z, f] of Object.entries(farben)) { g.fillStyle = f; g.fill(pfad[z]); }
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [plus, f] of [[2, '#dccfb6'], [0, '#6b6a73']]) for (const l of this.linien) { if (plus && !l.gehweg) continue; g.strokeStyle = f; g.lineWidth = (l.breite + plus) * FELD; g.stroke(l.pfad); }
    return c;
  }

  // Malt eine Kachel in Etappen; nach jedem yield darf ein Bild dazwischen
  * male(ziel, X, Y, massstab, stufen) {
    const { karte, pfad, klein } = this, K = KACHEL, g = ziel.getContext('2d');
    const muster = {};
    const stoff = (name) => (muster[name] ??= (() => { const p = g.createPattern(this.gemalt[name], 'repeat'); p.setTransform(new DOMMatrix([1 / FEIN, 0, 0, 1 / FEIN, 0, 0])); return p; })());
    const feld = [];
    for (let y = Math.floor(Y / FELD) - 1; y <= Math.ceil((Y + K) / FELD); y++) for (let x = Math.floor(X / FELD) - 1; x <= Math.ceil((X + K) / FELD); x++) feld.push(karte.boden[klemme(y, 0, karte.hoehe - 1)][klemme(x, 0, karte.breite - 1)]);
    const da = new Set(feld);
    const grundstellung = () => { g.setTransform(massstab, 0, 0, massstab, -X * massstab, -Y * massstab); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]); };
    grundstellung();
    const maske = (p, nr) => {
      const R = 4, n = K / R + 16, c = (this.maskenflaeche ??= leinwand(n, n)), h = (this.maskenstift ??= c.getContext('2d', { willReadFrequently: true }));
      h.setTransform(1, 0, 0, 1, 0, 0); h.clearRect(0, 0, n, n);
      h.setTransform(1 / R, 0, 0, 1 / R, 8 - X / R, 8 - Y / R); h.fillStyle = '#000'; h.fill(p);
      const d = h.getImageData(0, 0, n, n).data;
      return (x, y) => { const i = Math.round((x - X) / R + 8), j = Math.round((y - Y) / R + 8); return i >= 0 && j >= 0 && i < n && j < n && d[(j * n + i) * 4 + 3] > 127; };
    };
    // Leere Zwischenschicht in Weltkoordinaten
    const schicht = () => {
      const c = (this.schicht ??= leinwand(1, 1));
      if (c.width !== ziel.width) { c.width = ziel.width; c.height = ziel.height; }
      const h = c.getContext('2d');
      h.setTransform(1, 0, 0, 1, 0, 0); h.globalCompositeOperation = 'source-over'; h.globalAlpha = 1; h.clearRect(0, 0, c.width, c.height);
      h.setTransform(massstab, 0, 0, massstab, -X * massstab, -Y * massstab); h.fillStyle = '#000';
      return h;
    };
    // Muster mit ausgefranstem, weichem Rand auftragen
    const weich = (p, stoffname, rand, saum) => {
      const h = schicht(), c = this.schicht;
      const kl = (this.schichtklein ??= leinwand(76, 76)), q = kl.getContext('2d');
      const s = 60 / K;
      q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, 76, 76); q.setTransform(s, 0, 0, s, 8 - X * s, 8 - Y * s); q.fillStyle = '#000'; q.fill(p);
      h.imageSmoothingQuality = 'high';
      if (rand) h.drawImage(kl, 8, 8, 60, 60, X, Y, K, K); else h.fill(p);
      h.globalCompositeOperation = 'source-in'; h.fillStyle = stoff(stoffname); h.fillRect(X, Y, K, K);
      if (saum) { h.globalCompositeOperation = 'source-atop'; h.strokeStyle = saum; h.lineWidth = 16; h.globalAlpha = 0.35; h.stroke(p); h.lineWidth = 7; h.stroke(p); }
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); grundstellung();
    };
    const streue = (abstand, saat, tun) => {
      for (let j = Math.floor(Y / abstand) - 1; j * abstand < Y + K + abstand; j++) {
        for (let i = Math.floor(X / abstand) - 1; i * abstand < X + K + abstand; i++) {
          const n = streuwert(i, j, saat);
          tun((i + streuwert(i, j, saat + 1)) * abstand, (j + streuwert(i, j, saat + 2)) * abstand, n, streuwert(i, j, saat + 3));
        }
      }
    };
    const stempel = (liste, x, y, n, s = 1) => { const b = liste[Math.floor(n * 997) % liste.length]; g.drawImage(b.c, x - (b.b * s) / 2, y - b.h * s, b.b * s, b.h * s); };
    const artBei = (x, y) => karte.boden[klemme(Math.floor(y / FELD), 0, karte.hoehe - 1)][klemme(Math.floor(x / FELD), 0, karte.breite - 1)];

    // 1. Wiese mit großflächigen Farbwechseln
    g.fillStyle = stoff('gras'); g.fillRect(X, Y, K, K);
    if (da.has('d')) weich(pfad.d, 'wald', true);
    if (da.has('m')) weich(pfad.m, 'sumpf', true);
    for (const [saat, weite, hell, dunkel] of [[71, 260, '#d6ea74', '#2f7a45'], [72, 110, '#e8e07a', '#3d8a3f']]) {
      const n = Math.ceil(K / 40) + 2, c = leinwand(n, n), h = c.getContext('2d');
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const w = rauschen((X + (i - 0.5) * 40) / weite, (Y + (j - 0.5) * 40) / weite, saat) - 0.5;
        h.globalAlpha = Math.min(0.34, Math.abs(w) * 0.8); h.fillStyle = w > 0 ? hell : dunkel; h.fillRect(i, j, 1, 1);
      }
      g.drawImage(c, X - 40, Y - 40, n * 40, n * 40);
    }
    yield;
    // Trockene, erdige Stellen in der Wiese
    streue(150, 200, (x, y, n, m) => {
      if (n > 0.3 || artBei(x, y) !== 'g') return;
      for (let i = 0; i < 16; i++) {
        const a = streuwert(i, x | 0, 5) * TAU, r = streuwert(i, y | 0, 6) * (16 + m * 26);
        g.globalAlpha = 0.16; g.fillStyle = '#b9945c'; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 1.4, y + Math.sin(a) * r * 0.8, 9 + m * 8, 5 + m * 5, 0, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
    });
    if (da.has('f')) weich(pfad.f, 'fels', true, '#5d5344');
    if (da.has('s') || da.has('w')) {
      g.globalAlpha = 0.25; g.strokeStyle = '#4c7a30'; g.lineWidth = 12; g.stroke(pfad.s); g.globalAlpha = 1;
      weich(pfad.s, 'sand', false, '#c79a56');
    }
    if (da.has('e')) weich(pfad.e, 'erde', true, '#8f6636');
    yield;

    // 2. Wasser: Loch in der Kachel, darunter liegt das bewegte Muster
    if (da.has('w') || da.has('h')) {
      g.globalAlpha = 0.5; g.strokeStyle = '#b98f52'; g.lineWidth = 34; g.stroke(pfad.w);
      g.globalAlpha = 0.45; g.strokeStyle = '#8f6c3c'; g.lineWidth = 12; g.stroke(pfad.w);
      g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; g.fill(pfad.w); g.globalCompositeOperation = 'source-over';
      g.save(); g.clip(pfad.w);
      g.fillStyle = 'rgba(16,112,140,.5)'; g.fillRect(X, Y, K, K);
      for (const [b, a, f] of [[250, 0.2, '#25a8ae'], [170, 0.26, '#37bdb8'], [100, 0.3, '#5fd6c6'], [50, 0.42, '#a5ecd6'], [20, 0.5, '#e6f3cf']]) { g.globalAlpha = a; g.strokeStyle = f; g.lineWidth = b; g.stroke(pfad.w); }
      g.restore();
      // Tümpel sind trüb und von Schilf gesäumt, kein Badewasser
      g.save(); g.clip(pfad.tuempel);
      g.globalAlpha = 0.82; g.fillStyle = '#3f5b45'; g.fill(pfad.tuempel);
      for (const [b, a, f] of [[60, 0.35, '#5a7448'], [26, 0.45, '#7a8a50'], [8, 0.5, '#4d4a2c']]) { g.globalAlpha = a; g.strokeStyle = f; g.lineWidth = b; g.stroke(pfad.tuempel); }
      g.restore(); g.globalAlpha = 1;
      for (const ring of this.tuempel) ring.forEach(([x, y], i) => {
        const n = streuwert(x | 0, y | 0, 63);
        if (n < 0.55 && x > X - 40 && x < X + K + 40 && y > Y - 40 && y < Y + K + 60) stempel(klein.waldbueschel, x, y + 7, streuwert(i, x | 0), 1 + n);
      });
      if (da.has('m')) streue(46, 230, (x, y, n, m) => { if (n < 0.35 && artBei(x, y) === 'w') stempel(klein.seerose, x, y, m); });
      yield;
    }

    // 3. Pflaster aus einzelnen Steinen
    if (da.has('k')) {
      g.save(); g.globalAlpha = 0.5; g.strokeStyle = '#5b7a35'; g.lineWidth = 9; g.stroke(pfad.k); g.restore();
      weich(pfad.k, 'erde', false, '#6e4f2c');
      const drin = maske(pfad.k);
      for (let j = Math.floor(Y / 14.5) - 1; j * 14.5 < Y + K + 20; j++) {
        for (let i = Math.floor(X / 18) - 1; i * 18 < X + K + 20; i++) {
          const x = (i + (j & 1 ? 0.5 : 0)) * 18 + (streuwert(i, j, 11) - 0.5) * 4, y = j * 14.5 + (streuwert(i, j, 12) - 0.5) * 3.4, n = streuwert(i, j, 13);
          if (!drin(x, y) || 'ap'.includes(artBei(x, y))) continue;
          const b = klein.stein[Math.floor(n * 20)], s = 0.94 + streuwert(i, j, 14) * 0.2;
          g.drawImage(b.c, x - 12 * s, y - 11 * s, 24 * s, 22 * s);
        }
      }
      yield;
    }
    if (da.has('t')) {
      g.save(); g.globalAlpha = 0.4; g.strokeStyle = '#3f5a25'; g.lineWidth = 12; g.translate(0, 2); g.stroke(pfad.t); g.restore();
      g.fillStyle = stoff('platz'); g.fill(pfad.t);
      g.save(); g.clip(pfad.t); g.strokeStyle = '#b98a5e'; g.lineWidth = 22; g.stroke(pfad.t); g.strokeStyle = '#f3e3c6'; g.lineWidth = 17; g.stroke(pfad.t); g.strokeStyle = '#b98a5e'; g.lineWidth = 2; g.setLineDash([2, 20]); g.lineCap = 'butt'; g.lineWidth = 17; g.stroke(pfad.t); g.restore();
    }
    // Am Wasser bekommen Kai und Rollfeld eine Mauer
    const mauer = (zeichen, hoehe, oben, unten) => {
      for (let y = Math.floor(Y / FELD) - 1; y * FELD < Y + K; y++) for (let x = Math.floor(X / FELD); x * FELD < X + K; x++) {
        if (!karte.boden[y] || !zeichen.includes(karte.boden[y][x]) || karte.boden[y + 1]?.[x] !== 'w') continue;
        const px = x * FELD, py = (y + 1) * FELD;
        g.fillStyle = 'rgba(8,60,80,.35)'; g.fillRect(px, py, FELD, hoehe + 9);
        g.fillStyle = unten; g.fillRect(px, py, FELD, hoehe);
        for (let r = 0; r * 8 < hoehe; r++) for (let i = 0; i < 3; i++) {
          const n = streuwert(x * 3 + i, y + r, 41); g.fillStyle = n < 0.5 ? oben : '#a4967f'; g.globalAlpha = 0.5 + n * 0.4;
          g.beginPath(); g.roundRect(px + i * 16 + (r % 2 ? 0 : 6) - 5, py + r * 8 + 1, 14.5, 6.6, 1.6); g.fill();
        }
        g.globalAlpha = 0.55; g.fillStyle = '#3c6a3c'; g.fillRect(px, py + hoehe - 3, FELD, 3); g.globalAlpha = 0.8; g.fillStyle = '#eafcf2'; g.fillRect(px, py + hoehe, FELD, 1.8); g.globalAlpha = 1;
      }
    };
    if (da.has('b') || da.has('p')) {
      if (da.has('w')) mauer('b', 20, '#8b7d68', '#665a4a');
      g.save(); g.globalAlpha = 0.3; g.strokeStyle = '#4a4433'; g.lineWidth = 7; g.stroke(pfad.b); g.restore();
      g.fillStyle = stoff('beton'); g.fill(pfad.b);
      g.save(); g.clip(pfad.b); g.strokeStyle = '#e4ddcf'; g.lineWidth = 9; g.stroke(pfad.b); g.strokeStyle = 'rgba(90,78,60,.5)'; g.lineWidth = 11; g.setLineDash([1.5, 46.5]); g.lineCap = 'butt'; g.stroke(pfad.b); g.restore();
      streue(120, 260, (x, y, n, m) => {
        if (artBei(x, y) !== 'b' || n > 0.6) return;
        if (n < 0.24) { g.globalAlpha = 0.16; g.fillStyle = '#4a3c2e'; g.beginPath(); g.ellipse(x, y, 12 + m * 20, 7 + m * 9, m * 3, 0, TAU); g.fill(); } else this.risse(g, x, y, m, '#80766a');
        g.globalAlpha = 1;
      });
    }
    yield;

    // 4. Straßen: Gehweg, Bordstein, Fahrbahn je Ausbaustufe
    const nahe = this.linien.filter((l) => l.grenzen[0] - 170 < X + K && l.grenzen[2] + 170 > X && l.grenzen[1] - 170 < Y + K && l.grenzen[3] + 170 > Y);
    if (nahe.length) {
      const ziehe = (stil, breite, nur) => { g.strokeStyle = stil; for (const l of nahe) { if (nur && !nur(l)) continue; g.lineWidth = l.breite * FELD + breite(l); g.stroke(l.pfad); } };
      // Muster direkt als Strichfarbe lässt Chrome bei breiten Strichen manchmal weg, deshalb über eine Zwischenschicht
      const pflastere = (stoffname, breite, nur, linien = nahe) => {
        const h = schicht();
        h.lineCap = 'round'; h.lineJoin = 'round'; h.strokeStyle = '#000';
        for (const l of linien) { if (nur && !nur(l)) continue; h.lineWidth = l.breite * FELD + breite; h.stroke(l.pfad); }
        h.globalCompositeOperation = 'source-in'; h.fillStyle = stoff(stoffname); h.fillRect(X, Y, K, K);
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.schicht, 0, 0); g.restore();
      };
      const weg = (l) => l.gehweg, G = 2 * FELD;
      g.globalAlpha = 0.28; ziehe('#33451c', () => G + 14, weg); g.globalAlpha = 1;
      ziehe('#9a8b70', () => G + 5, weg); pflastere('gehweg', G, weg);
      g.globalAlpha = 0.6; ziehe('#a48a5e', () => 30, (l) => !l.gehweg); g.globalAlpha = 1; pflastere('erde', 20, (l) => !l.gehweg);
      if (this.muendungen.length) pflastere('erde', -4, null, this.muendungen.filter((e) => Math.abs(e.x - X - K / 2) < 500 && Math.abs(e.y - Y - K / 2) < 500));
      for (const b of karte.buchten) {
        if (b.x < X - 120 || b.x > X + K + 120 || b.y < Y - 120 || b.y > Y + K + 120) continue;
        const [w, h] = b.quer ? [150, 52] : [52, 124];
        g.fillStyle = '#c9bfab'; g.beginPath(); g.roundRect(b.x - w / 2 - 3, b.y - h / 2 - 3, w + 6, h + 6, 9); g.fill();
        g.fillStyle = stoff('asphalt'); g.beginPath(); g.roundRect(b.x - w / 2, b.y - h / 2, w, h, 7); g.fill();
      }
      yield;
      const bezirke = [...karte.viertel].reverse().filter((v) => v.x < X + K && v.x + v.b > X && v.y < Y + K && v.y + v.h > Y);
      for (const v of bezirke) {
        const st = v.id === 'umland' ? 2 : klemme(Math.round(stufen?.get(v.id) ?? 1), 0, 3), s = STUFEN[st];
        g.save(); g.beginPath(); g.rect(v.x, v.y, v.b, v.h); g.clip();
        ziehe('rgba(70,58,42,.45)', () => 13, weg); ziehe(s.bord, () => 10, weg); ziehe('rgba(38,34,38,.55)', () => 2.5);
        pflastere(s.muster, 0);
        g.globalAlpha = 0.1; ziehe('#000', (l) => -l.breite * FELD + 12); g.globalAlpha = 1;
        if (st === 0) { g.globalAlpha = 0.4; g.setLineDash([26, 60, 50, 90]); for (const w of [-8, -14]) ziehe('#a88f67', () => w); g.setLineDash([]); g.globalAlpha = 1; pflastere(s.muster, -24); }
        if (s.strich) {
          g.lineCap = 'butt';
          for (const l of nahe) {
            g.globalAlpha = s.strich;
            if (l.strasse === 'schnell') {
              g.strokeStyle = '#ffd23f'; g.lineWidth = 9; g.stroke(l.pfad); g.strokeStyle = '#5b5a63'; g.lineWidth = 3; g.stroke(l.pfad);
              g.strokeStyle = '#f7f2e6'; g.lineWidth = l.breite * FELD - 12; g.stroke(l.pfad); g.globalAlpha = 1; pflastere(s.muster, -18, (e) => e === l);
              g.globalAlpha = s.strich; g.strokeStyle = '#ffd23f'; g.lineWidth = 8; g.stroke(l.pfad); g.strokeStyle = '#5b5a63'; g.lineWidth = 3; g.stroke(l.pfad);
            } else { g.strokeStyle = st === 3 ? '#ffd23f' : '#f4ecd8'; g.lineWidth = 4; g.setLineDash([24, 26]); g.stroke(l.pfad); g.setLineDash([]); }
          }
          g.lineCap = 'round'; g.globalAlpha = 1;
        }
        g.fillStyle = stoff(s.muster);
        for (const k of karte.kreuzungen) if (!k.arten.every((a) => a === 'feld') && k.arme > 2 && Math.abs(k.x - X - K / 2) < 420 && Math.abs(k.y - Y - K / 2) < 420) { g.beginPath(); g.arc(k.x, k.y, k.arten.includes('feld') ? 50 : 74, 0, TAU); g.fill(); }
        if (s.strich) {
          for (const u of this.zebra) {
            if (Math.abs(u.x - X - K / 2) > 340 || Math.abs(u.y - Y - K / 2) > 340) continue;
            g.save(); g.translate(u.x, u.y); g.rotate(u.w); g.globalAlpha = s.strich; g.fillStyle = '#f7f0df';
            for (let i = -3; i <= 3; i++) { g.beginPath(); g.roundRect(-15, i * 19 - 5.5, 30, 11, 1.5); g.fill(); }
            g.fillRect(24, 4, 5, 62);
            g.restore();
          }
        }
        // Alter: Risse, Flicken, Schlaglöcher
        const alt = [0.95, 0.55, 0.16, 0][st];
        streue(76, 300, (x, y, n, m) => {
          if (n > alt || artBei(x, y) !== 'a') return;
          if (st === 0 && n < 0.3) {
            g.fillStyle = 'rgba(66,54,42,.75)'; g.beginPath(); g.ellipse(x, y, 7 + m * 13, 4 + m * 7, m, 0, TAU); g.fill();
            g.fillStyle = '#8d7350'; g.beginPath(); g.ellipse(x, y + 1.6, 5 + m * 11, 2.6 + m * 5.4, m, 0, TAU); g.fill();
          } else if (n < 0.06 + (st ? 0 : 0.3)) {
            if ([[-34, -20], [44, -20], [-34, 30], [44, 30]].some(([i, j]) => artBei(x + i, y + j) !== 'a')) return;
            g.save(); g.translate(x, y); g.rotate((m - 0.5) * 0.3); g.globalAlpha = 0.5; g.fillStyle = st ? '#55545d' : '#6a635b'; g.beginPath(); g.roundRect(-17, -10, 30 + m * 20, 18 + m * 9, 3); g.fill(); g.strokeStyle = '#3f3e46'; g.lineWidth = 1.2; g.stroke(); g.restore();
          } else this.risse(g, x, y, m, st ? '#43424a' : '#5a5148');
        });
        if (st === 0) streue(58, 330, (x, y, n, m) => { if (n < 0.4 && artBei(x, y) === 'a' && [[80, 0], [-80, 0], [0, 80], [0, -80]].some(([i, j]) => artBei(x + i, y + j) === 'p')) stempel(klein.bueschel, x, y, m, 0.8); });
        if (st === 3) this.haltestellen(g, v, nahe);
        g.restore();
      }
      // Gullydeckel
      streue(240, 350, (x, y, n) => {
        if (n > 0.6 || artBei(x, y) !== 'a') return;
        g.fillStyle = '#3f3e46'; g.beginPath(); g.ellipse(x, y, 9.5, 8, 0, 0, TAU); g.fill(); g.fillStyle = '#77757c'; g.beginPath(); g.ellipse(x, y - 0.6, 7.8, 6.3, 0, 0, TAU); g.fill();
        g.strokeStyle = '#4c4b53'; g.lineWidth = 1.2; for (let i = -4; i <= 4; i += 4) { g.beginPath(); g.moveTo(x - 5, y + i); g.lineTo(x + 5, y + i); g.stroke(); }
      });
      yield;
    }

    if (da.has('r')) {
      if (da.has('w')) mauer('r', 20, '#8b7d68', '#665a4a');
      g.fillStyle = stoff('asphalt3'); g.fill(pfad.r);
      this.landebahn(g);
    }
    if (da.has('h')) this.steg(g, X, Y);
    if (da.has('q')) {
      g.save(); g.globalAlpha = 0.35; g.strokeStyle = '#5e4a35'; g.lineWidth = 12; g.stroke(pfad.q); g.restore();
      g.strokeStyle = '#fffaf0'; g.lineWidth = 11; g.stroke(pfad.q);
      g.globalCompositeOperation = 'destination-out'; g.fill(pfad.q); g.globalCompositeOperation = 'source-over';
      g.save(); g.clip(pfad.q); g.fillStyle = 'rgba(70,214,226,.72)'; g.fillRect(X, Y, K, K);
      g.translate(0, 5); g.globalAlpha = 0.35; g.strokeStyle = '#0c7c96'; g.lineWidth = 12; g.stroke(pfad.q); g.restore();
    }
    yield;

    // 5. Kleines auf der Wiese; am Wegrand wachsen Halme über die Kante
    const kante = (x, y, w) => { const a = artBei(x, y); return a === 'g' || a === 'd' ? [[w, 0], [-w, 0], [0, w], [0, -w]].some(([i, j]) => 'kpetsbf'.includes(artBei(x + i, y + j))) : false; };
    streue(15, 400, (x, y, n, m) => {
      const a = artBei(x, y);
      if (a === 'd') { if (n < 0.2) stempel(klein.waldbueschel, x, y, m); return; }
      if (a === 'm') { if (n < 0.2) stempel(klein.waldbueschel, x, y, m, 1.1); return; }
      if (a === 's') { if (n < 0.012) stempel(klein.muschel, x, y, m); else if (n > 0.985) stempel(klein.kiesel, x, y, m); return; }
      if (a === 'e') { if (n < 0.03) stempel(klein.kiesel, x, y, m); return; }
      if (a !== 'g') return;
      const wiese = rauschen(x / 90, y / 90, 77);
      if (n < 0.1 + (wiese > 0.55 ? 0.12 : 0)) stempel(klein.bueschel, x, y, m);
      else if (n > 0.965 - Math.max(0, wiese - 0.55) * 0.35) stempel(klein.bluemchen, x, y, rauschen(x / 60, y / 60, 78) * 0.5 + m * 0.1);
      else if (n > 0.5 && n < 0.507) stempel(klein.kiesel, x, y, m);
    });
    yield;
    const dicht = maske(pfad.k), erde = maske(pfad.e), sand = maske(pfad.s);
    streue(9, 430, (x, y, n, m) => {
      const a = artBei(x, y);
      if (n < 0.55 && kante(x, y, 11) && !dicht(x, y) && !erde(x, y) && !sand(x, y)) stempel(a === 'd' ? klein.waldbueschel : klein.bueschel, x, y + 2, m, 0.6 + n * 0.5);
      else if (n < 0.5 && 'gdkes'.includes(a)) {
        const hier = dicht(x, y) || erde(x, y);
        if (!hier && (dicht(x + 7, y) || dicht(x - 7, y) || dicht(x, y + 7) || dicht(x, y - 7) || erde(x + 7, y) || erde(x - 7, y) || erde(x, y + 7) || erde(x, y - 7))) stempel(a === 'd' ? klein.waldbueschel : klein.bueschel, x, y + 3, m, 0.6 + n * 0.5);
      }
    });
  }

  risse(g, x, y, n, farbe) {
    g.save(); g.translate(x, y); g.rotate(n * TAU); g.strokeStyle = farbe; g.lineWidth = 1.4; g.globalAlpha = 0.75; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-20, 0); g.lineTo(-9, 4 * n); g.lineTo(-2, -3); g.lineTo(9, 3); g.lineTo(19, -4 * n); g.moveTo(-2, -3); g.lineTo(2, -13); g.moveTo(9, 3); g.lineTo(11, 12); g.stroke();
    g.restore();
  }

  haltestellen(g, viertel, linien) {
    for (const h of this.haltepunkte(viertel)) {
      if (!linien.includes(h.linie)) continue;
      g.save(); g.translate(h.x, h.y); g.rotate(h.w); g.strokeStyle = '#ffd23f'; g.lineWidth = 3.5; g.lineJoin = 'miter';
      g.beginPath(); for (let i = 0; i <= 8; i++) g.lineTo(-64 + i * 16, i % 2 ? -9 : 9); g.stroke(); g.strokeRect(-68, -16, 136, 32);
      g.fillStyle = '#fff7e0'; g.font = '900 24px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (Math.abs(h.w) > 1.7) g.rotate(Math.PI);
      g.fillStyle = '#54555f'; g.fillRect(-32, -13, 64, 26); g.fillStyle = '#ffe9a8'; g.fillText('BUS', 0, 1);
      g.restore();
    }
  }

  haltepunkte(viertel) {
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

  landebahn(g) {
    const b = this.karte.boden, y0 = b.findIndex((z) => z.includes('r')), x0 = b[y0].indexOf('r'), x1 = b[y0].lastIndexOf('r') + 1;
    const h = b.filter((z) => z.includes('r')).length * FELD, x = x0 * FELD, y = y0 * FELD, l = (x1 - x0) * FELD;
    g.save(); g.fillStyle = '#f5f0e2'; g.globalAlpha = 0.9;
    g.fillRect(x + 8, y + 7, l - 16, 4); g.fillRect(x + 8, y + h - 11, l - 16, 4);
    for (let i = 190; i < l - 190; i += 88) g.fillRect(x + i, y + h / 2 - 3, 48, 6);
    for (const s of [0, 1]) for (let i = 0; i < 6; i++) g.fillRect(x + (s ? l - 100 : 28), y + 22 + i * ((h - 50) / 5), 72, 8);
    g.font = '900 46px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [px, t, w] of [[150, '09', Math.PI / 2], [l - 150, '27', -Math.PI / 2]]) { g.save(); g.translate(x + px, y + h / 2); g.rotate(w); g.fillText(t, 0, 0); g.restore(); }
    g.globalAlpha = 0.25; g.strokeStyle = '#1f1f24'; g.lineWidth = 5; g.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const px = x + 130 + streuwert(i, 1, 8) * 260, py = y + 30 + streuwert(i, 2, 8) * (h - 60); g.beginPath(); g.moveTo(px, py); g.lineTo(px + 70 + streuwert(i, 3, 8) * 90, py + 2); g.stroke(); }
    g.restore();
  }

  steg(g, X, Y) {
    const { boden } = this.karte, art = (x, y) => boden[y]?.[x];
    const x0 = Math.floor(X / FELD) - 1, x1 = Math.ceil((X + KACHEL) / FELD), y0 = Math.floor(Y / FELD) - 1, y1 = Math.ceil((Y + KACHEL) / FELD);
    const jedes = (tun) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (art(x, y) === 'h') tun(x, y, x * FELD, y * FELD); };
    jedes((x, y, px, py) => { g.fillStyle = 'rgba(6,50,66,.4)'; g.fillRect(px + 8, py + 10, FELD, FELD + (art(x, y + 1) === 'h' ? 0 : 8)); });
    // Bretter quer zur Laufrichtung
    jedes((x, y, px, py) => {
      const breit = (d) => { let n = 0; for (let i = 1; i < 6; i++) { if (art(x + (d ? i : 0), y + (d ? 0 : i)) === 'h') n++; else break; } for (let i = 1; i < 6; i++) { if (art(x - (d ? i : 0), y - (d ? 0 : i)) === 'h') n++; else break; } return n; };
      const quer = breit(true) > breit(false);
      if (art(x, y + 1) !== 'h' && 'w'.includes(art(x, y + 1) ?? '')) { g.fillStyle = '#5f3d20'; g.fillRect(px, py + FELD - 1, FELD, 8); }
      for (let i = 0; i < 4; i++) {
        const n = streuwert(quer ? x * 4 + i : x >> 1, quer ? y >> 1 : y * 4 + i, 61);
        g.fillStyle = ['#c08b52', '#b57f47', '#cb9a62', '#a97340'][Math.floor(n * 4)];
        const r = quer ? [px + i * 12 + 0.6, py, 10.8, FELD] : [px, py + i * 12 + 0.6, FELD, 10.8];
        g.fillRect(...r);
        g.fillStyle = 'rgba(255,232,190,.35)'; g.fillRect(r[0], r[1], quer ? 1.6 : FELD, quer ? FELD : 1.6);
        g.fillStyle = 'rgba(70,40,15,.3)'; g.fillRect(quer ? r[0] + 5 + n * 3 : r[0] + n * 20, quer ? r[1] + n * 20 : r[1] + 5 + n * 2, quer ? 1 : 16, quer ? 16 : 1);
        g.fillStyle = '#5a3a1e'; for (const e of [5, 41]) g.fillRect(quer ? r[0] + 4.6 : px + e, quer ? py + e : r[1] + 4.6, 1.8, 1.8);
      }
      g.fillStyle = '#7a4f29';
      if (art(x - 1, y) !== 'h' && !quer) g.fillRect(px, py, 4, FELD);
      if (art(x + 1, y) !== 'h' && !quer) g.fillRect(px + FELD - 4, py, 4, FELD);
      if (art(x, y - 1) !== 'h' && quer) g.fillRect(px, py, FELD, 4);
      if (art(x, y + 1) !== 'h' && quer) g.fillRect(px, py + FELD - 4, FELD, 4);
    });
    jedes((x, y, px, py) => {
      if ((x + y) % 2) return;
      for (const [d, dx] of [[-1, 0], [1, FELD]]) {
        if (art(x + d, y) !== 'w') continue;
        g.fillStyle = 'rgba(6,50,66,.4)'; g.beginPath(); g.ellipse(px + dx + 5, py + 31, 7, 4, 0, 0, TAU); g.fill();
        g.fillStyle = '#6b4525'; g.fillRect(px + dx - 5, py + 12, 10, 18); g.beginPath(); g.ellipse(px + dx, py + 30, 5, 2.6, 0, 0, TAU); g.fill();
        g.fillStyle = '#b98a55'; g.beginPath(); g.ellipse(px + dx, py + 12, 5, 3, 0, 0, TAU); g.fill();
      }
    });
  }
}

// ---------- Platzhalter für fehlende Bilder ----------

const HAUSFARBEN = [['#f2c1a0', '#c9573d'], ['#a9d8cf', '#c96a43'], ['#f4dc9a', '#b9503d'], ['#e7a7b4', '#8c5a4a'], ['#b9cfe8', '#c46140'], ['#f0e6d2', '#b5533b']];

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
  const schatten = (g, x, y, r) => { g.fillStyle = 'rgba(25,45,20,.28)'; g.beginPath(); g.ellipse(x + r * 0.35, y - 1, r, r * 0.42, 0, 0, TAU); g.fill(); };
  if (/^baum|^busch/.test(name)) {
    const baum = name.startsWith('baum'), r = baum ? 38 : 17, z = zufallsfolge(h0 % 99);
    return bild(110, 130, 48, 122, (g) => {
      schatten(g, 48, 122, r);
      if (baum) kasten(g, 42, 84, 12, 38, '#7a5230');
      const my = baum ? 56 : 106;
      for (const [f, s, d] of [['#2f7038', 1, 6], ['#458f3e', 0.86, 0], ['#6fb24b', 0.62, -8]]) for (let i = 0; i < 7; i++) { const a = z() * TAU; g.fillStyle = f; g.beginPath(); g.arc(48 + Math.cos(a) * r * 0.5 * s - (d < 0 ? 5 : 0), my + d + Math.sin(a) * r * 0.42 * s, r * 0.56 * s, 0, TAU); g.fill(); }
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
  const mass = { frachter: [430, 120], boot: [120, 60], flugzeug: [220, 110], kran: [130, 230], brunnen: [140, 130], container_a: [144, 78], container_b: [144, 78], stand_a: [100, 96], stand_b: [100, 96], kisten: [80, 66], kiste: [42, 44], bank: [66, 34], liegestuhl: [36, 50], telefonzelle: [42, 82], schild: [34, 48], zaun_h: [50, 30], zaun_v: [12, 66], fels: [48, 36], blumen: [40, 26], muell: [28, 34], hydrant: [18, 28], fass: [30, 40], kaktus: [28, 48] }[name] ?? [28, 24];
  const f = { fels: '#a59d90', blumen: '#e8658f', kaktus: '#4d9a55', container_a: '#c8553d', container_b: '#3d7fa8', brunnen: '#cfc4ae', frachter: '#3d5a7a', boot: '#f3ead8', flugzeug: '#eef1f4', liegestuhl: '#f0f0e6', telefonzelle: '#d6382e', hydrant: '#d6382e', muell: '#5c7f6b', kran: '#e8b13a' }[name] ?? '#b9824a';
  return bild(mass[0] + 12, mass[1] + 12, mass[0] / 2 + 6, mass[1] + 5, (g) => {
    schatten(g, mass[0] / 2 + 6, mass[1] + 5, mass[0] * 0.5);
    if (name === 'blumen') { for (let i = 0; i < 9; i++) { g.fillStyle = ['#ff6f91', '#ffd23f', '#fff', '#b58bff'][i % 4]; g.beginPath(); g.arc(8 + streuwert(i, 1) * 36, 10 + streuwert(i, 2) * 18, 4, 0, TAU); g.fill(); } return; }
    if (name === 'kran') { for (const x of [16, 110]) kasten(g, x, 60, 12, 170, f); kasten(g, 4, 40, 130, 18, f); kasten(g, 60, 4, 12, 40, f); return; }
    kasten(g, 6, 5, mass[0], mass[1], f, Math.min(10, mass[1] / 4)); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(9, 8, mass[0] - 6, mass[1] * 0.3);
  });
}

// ---------- Hilfen fürs Zeichnen ----------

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
  labor: ['#4f9d8d', (g) => { g.moveTo(-2, -8); g.lineTo(-2, -2); g.lineTo(-7, 7); g.lineTo(7, 7); g.lineTo(2, -2); g.lineTo(2, -8); g.moveTo(-4, -8); g.lineTo(4, -8); }],
};
const ORTSZEICHEN = { rathaus: 'stern', kaserne: 'stern', bank: 'geld', laden: 'geld', autohaus: 'auto', maut: 'auto', bootssteg: 'boot', wald: 'natur', sumpf: 'natur', klippen: 'natur', radio: 'funk', dorf: 'versteck' };

const BAUBILDER = { wohnhaus: ['haus_a', 'haus_b'], laden: ['laden_a', 'laden_b'], lager: ['lagerhalle'] };
const NEON = { klub: ['255,70,180', '60,220,255'], kasino: ['255,190,60', '255,60,120'], hotel: ['255,205,120', '120,200,255'] };
const werteListe = (m) => (!m ? [] : Array.isArray(m) ? m : m.values ? [...m.values()] : Object.values(m));

export class Buehne {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false });
    this.kamera = { x: 0, y: 0, karte: null };
    this.zoomFaktor = 1;
    this.fahrzoom = 1;
    this.blick = { x: 0, y: 0 };
    this.zeit = 0;
    this.sprites = new Map(); this.ersatz = new Map(); this.figurenbilder = new Map();
    this.boeden = new Map(); this.kacheln = new Map(); this.welten = new Map();
    this.gang = new Map(); this.schilder = new Map(); this.verblasst = new Map();
    this.effekte = []; this.spuren = []; this.dinge = [];
    this.viertelname = { id: null, seit: 9 };
    this.szene = null;
  }

  // Bilder laden; Fehlendes wird durch Platzhalter ersetzt. Erneuter Aufruf holt Nachgeliefertes.
  async laden(fortschritt = () => {}) {
    const adresse = (p) => new URL(p, import.meta.url).href;
    const json = async (p) => { try { const a = await fetch(adresse(p)); return a.ok ? await a.json() : null; } catch { return null; } };
    const bild = (p) => new Promise((ok) => { const b = new Image(); b.onload = () => (b.decode ? b.decode().then(() => ok(b), () => ok(b)) : ok(b)); b.onerror = () => ok(null); b.src = adresse(p); });
    const [bauten, figuren] = await Promise.all([json('bilder/bauten.json'), json('bilder/figuren.json')]);
    const namen = figuren?.aussehen ?? [], gesamt = namen.length + 2;
    let fertig = 0;
    const schritt = () => fortschritt(Math.min(1, ++fertig / gesamt));
    // Passt nicht alles in einen Atlas, nennt der Eintrag seine `datei`
    const blaetter = new Map();
    const blatt = (n) => blaetter.get(n) ?? blaetter.set(n, bild(`bilder/${n}`)).get(n);
    const atlas = Promise.all(Object.entries(bauten?.bilder ?? {}).map(async ([n, e]) => {
      const b = await blatt(e.datei ?? 'bauten.webp');
      if (b) this.sprites.set(n, { bild: b, ...e, s: bauten.massstab ?? 2, flach: n === 'landebahn' });
    })).then(schritt);
    this.bogen = figuren ?? { breite: 96, hoehe: 144, ankerX: 48, ankerY: 128, massstab: 2, animationen: { gehen: [0, 8], stehen: [8, 1], zielen: [9, 1], liegen: [10, 1] }, zeilen: ['unten', 'links', 'rechts', 'oben'] };
    await Promise.all([atlas, ...namen.map((n) => bild(`bilder/figuren/${n}.webp`).then((b) => { schritt(); if (b) this.figurenbilder.set(n, b); }))]);
    if (!this.gemalt) {
      this.gemalt = baueMuster();
      await new Promise((ok) => setTimeout(ok));
      this.klein = baueKleinkram();
      this.licht = { warm: lichtkegel('255,214,140'), weiss: lichtkegel('255,246,220'), rot: lichtkegel('255,60,50'), blau: lichtkegel('70,130,255'), gruen: lichtkegel('80,255,140') };
      for (const [n, f] of Object.entries(NEON)) f.forEach((c, i) => { this.licht[n + i] = lichtkegel(c); });
      this.licht.kegel = this.scheinwerfer();
    }
    this.welten.clear(); // Sprites können sich geändert haben
    this.boden('stadt');
    schritt();
  }

  scheinwerfer() {
    const c = leinwand(220, 130), g = c.getContext('2d');
    for (let i = 0; i < 26; i++) { const t = i / 26; g.globalAlpha = 0.055 * (1 - t * 0.6); g.fillStyle = '#fff0c4'; g.beginPath(); g.moveTo(0, 60); g.lineTo(210 - t * 60, 10 + t * 34); g.quadraticCurveTo(222 - t * 60, 65, 210 - t * 60, 120 - t * 34); g.lineTo(0, 70); g.fill(); }
    return c;
  }

  boden(id) {
    if (!this.boeden.has(id)) this.boeden.set(id, new Boden(KARTEN[id], this.gemalt, this.klein));
    return this.boeden.get(id);
  }

  // Kleines Bild der ganzen Karte (1/8 Größe), z. B. für die Übersichtskarte
  uebersicht(id) { return this.boden(id).uebersicht; }

  sprite(name) {
    const s = this.sprites.get(name);
    if (s) return s;
    if (!this.ersatz.has(name)) this.ersatz.set(name, platzhalter(name));
    return this.ersatz.get(name);
  }

  // Feste Dinge einer Karte mit allem, was je Bild gebraucht wird
  welt(id) {
    if (this.welten.has(id)) return this.welten.get(id);
    const karte = KARTEN[id];
    const dinge = karte.objekte.map((o) => {
      const s = this.sprite(o.bild), f = 1 / s.s;
      return {
        ...o, s, x0: o.x - s.ax * f, y0: o.y - s.ay * f, b: s.w * f, h: s.h * f, haus: GEBAEUDE[o.bild], sicht: 1,
        baum: /^(baum|palme)/.test(o.bild), wiege: /^(baum|palme|busch|blumen)/.test(o.bild) ? streuwert(o.x, o.y, 3) * TAU : 0, saat: streuwert(o.x, o.y, 5),
      };
    });
    const tuer = {};
    for (const [n, o] of Object.entries(karte.orte)) tuer[n] = dinge.find((d) => d.haus && Math.abs(d.x - o.x) < 60 && o.y - d.y > -20 && o.y - d.y < 60) ?? null;
    const w = { dinge, tuer, groesste: Math.max(...dinge.map((d) => d.h)) };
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
    return [...karte.bauplaetze, ...karte.felder].find((b) => Math.abs(p.x - b.x) < b.felder[0] * 24 && p.y < b.y + 12 && p.y > b.y - b.felder[1] * FELD)?.id ?? null;
  }

  markenort(w, id, o) {
    const t = w.tuer[id];
    return t ? { x: t.x, y: t.y - 96 } : { x: o.x, y: o.y - 62 };
  }

  // ---------- Ein Bild ----------

  zeichnen(szene, dt) {
    if (!this.gemalt || !KARTEN[szene.karte]) return;
    dt = klemme(dt || 0, 0, 0.1);
    this.zeit += dt; this.szene = szene; this.dt = dt;
    const { g, canvas } = this;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1), B = canvas.clientWidth || canvas.width, H = canvas.clientHeight || canvas.height;
    if (canvas.width !== Math.round(B * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(B * dpr); canvas.height = Math.round(H * dpr); }
    this.handy = Math.min(B, H) < 520;

    this.dpr = dpr;
    this.fuehreKamera(szene, B, H, dt);
    const m = this.zoom * dpr;
    // Auf ganze Gerätepixel runden, sonst flimmern Kachelkanten
    this.links = Math.round(this.links * m) / m; this.oben = Math.round(this.oben * m) / m;
    this.m = m; this.B = B; this.H = H;
    this.rechts = this.links + B / this.zoom; this.unten = this.oben + H / this.zoom;
    const grund = () => g.setTransform(m, 0, 0, m, -this.links * m, -this.oben * m);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = true;

    if (this.wasserInSicht(szene.karte)) this.wasser(g, m);
    grund();
    this.malKacheln(g, szene, m);
    grund();
    this.schaum(g);
    this.gebiete(g, szene);
    this.sammleSpuren(szene);
    this.malSpuren(g);
    this.ringe(g, szene);
    this.malDinge(g, szene, grund);
    grund();
    this.neueEffekte(szene);
    this.malEffekte(g, dt);
    if (szene.karte === 'hochland') this.nebel(g);
    this.beleuchte(g, szene, grund);
    grund();
    this.leuchtendes(g, szene);
    this.beschrifte(g, szene, grund);
  }

  fuehreKamera(szene, B, H, dt) {
    const karte = KARTEN[szene.karte], k = this.kamera, fahrt = szene.auto ?? null;
    const grundzoom = klemme(Math.min(B / (9 * FELD), H / (14.5 * FELD)), 0.72, 1.7) * this.zoomFaktor;
    this.fahrzoom += ((fahrt ? 0.8 : 1) - this.fahrzoom) * (1 - Math.exp(-dt * 2.2));
    if (!fahrt && Math.abs(this.fahrzoom - 1) < 0.004) this.fahrzoom = 1;
    this.zoom = Math.max(grundzoom * this.fahrzoom, B / (karte.breite * FELD), H / (karte.hoehe * FELD));
    if (this.fahrzoom === 1) this.zoom = Math.ceil(this.zoom * this.dpr * FELD) / FELD / this.dpr;
    const voraus = fahrt ? klemme((fahrt.tempo ?? 0) * 0.42, -60, 190) : 0;
    this.blick.x += ((fahrt ? Math.cos(fahrt.winkel ?? 0) * voraus : 0) - this.blick.x) * (1 - Math.exp(-dt * 2));
    this.blick.y += ((fahrt ? Math.sin(fahrt.winkel ?? 0) * voraus : 0) - this.blick.y) * (1 - Math.exp(-dt * 2));
    const zx = szene.kamera?.x ?? 0, zy = (szene.kamera?.y ?? 0) - (fahrt ? 0 : 24);
    if (k.karte !== szene.karte || Math.hypot(k.x - zx, k.y - zy) > 900) { k.x = zx; k.y = zy; k.karte = szene.karte; this.effekte.length = 0; this.spuren.length = 0; this.gang.clear(); }
    const f = 1 - Math.exp(-dt * (fahrt ? 12 : 7));
    k.x += (zx - k.x) * f; k.y += (zy - k.y) * f;
    const b = B / this.zoom, h = H / this.zoom;
    this.links = klemme(k.x + this.blick.x - b / 2, 0, karte.breite * FELD - b);
    this.oben = klemme(k.y + this.blick.y - h / 2, 0, karte.hoehe * FELD - h);
  }

  wasserInSicht(id) {
    const { boden, breite, hoehe } = KARTEN[id];
    for (let y = Math.max(0, Math.floor(this.oben / FELD) - 1); y <= Math.min(hoehe - 1, this.unten / FELD + 1); y++) {
      for (let x = Math.max(0, Math.floor(this.links / FELD) - 1); x <= Math.min(breite - 1, this.rechts / FELD + 1); x++) if ('whq'.includes(boden[y][x])) return true;
    }
    return false;
  }

  wasser(g, m) {
    const { canvas, zeit: t } = this;
    g.fillStyle = '#1f97a8'; g.fillRect(0, 0, canvas.width, canvas.height);
    this.wellen ??= g.createPattern(this.gemalt.wellen, 'repeat');
    for (const [s, vx, vy, a] of [[1.25, 9, 5, 0.42], [0.8, -7, 8, 0.24]]) {
      const w = m * s, u = 256 * s;
      this.wellen.setTransform(new DOMMatrix([w, 0, 0, w, -((this.links + t * vx) % u) * m, -((this.oben + t * vy + Math.sin(t * 0.7) * 3) % u) * m]));
      g.globalAlpha = a; g.fillStyle = this.wellen; g.fillRect(0, 0, canvas.width, canvas.height);
    }
    g.globalAlpha = 1;
  }

  // ---------- Bodenkacheln: bei Bedarf in kleinen Schritten malen, Altes verwerfen ----------

  malKacheln(g, szene, m) {
    const karte = KARTEN[szene.karte], boden = this.boden(szene.karte);
    // Genau im Bildschirmmaßstab gemalt müssen Kacheln nicht umgerechnet werden: schärfer und schneller
    const wunsch = klemme(m, 0.75, this.handy ? 1.5 : 2);
    if (!this.kachelmass || (Math.abs(wunsch - this.kachelmass) > 0.004 && this.fahrzoom === 1)) { this.kachelmass = wunsch; this.kacheln.clear(); this.arbeit = null; }
    const stufenschluessel = (x, y) => karte.viertel.filter((v) => v.x < x + KACHEL && v.x + v.b > x && v.y < y + KACHEL && v.y + v.h > y).map((v) => szene.strassen?.get?.(v.id) ?? 1).join('');
    const i0 = Math.floor(this.links / KACHEL), i1 = Math.floor((this.rechts - 0.01) / KACHEL), j0 = Math.floor(this.oben / KACHEL), j1 = Math.floor((this.unten - 0.01) / KACHEL);
    const imax = Math.ceil((karte.breite * FELD) / KACHEL) - 1, jmax = Math.ceil((karte.hoehe * FELD) / KACHEL) - 1;
    const offen = [];
    this.bildnr = (this.bildnr ?? 0) + 1;
    const mx = (this.links + this.rechts) / 2 / KACHEL - 0.5, my = (this.oben + this.unten) / 2 / KACHEL - 0.5;
    let fehlt = false;
    for (let j = Math.max(0, j0 - 1); j <= Math.min(jmax, j1 + 1); j++) {
      for (let i = Math.max(0, i0 - 1); i <= Math.min(imax, i1 + 1); i++) {
        const sichtbar = i >= i0 && i <= i1 && j >= j0 && j <= j1, schluessel = `${szene.karte}:${i}:${j}`, X = i * KACHEL, Y = j * KACHEL;
        const k = this.kacheln.get(schluessel), stand = stufenschluessel(X, Y);
        if (k) k.zuletzt = this.bildnr;
        if (!k || k.stand !== stand) { offen.push({ schluessel, X, Y, stand, wert: Math.hypot(i - mx, j - my) + (sichtbar ? 0 : 50) + (k ? 20 : 0) }); if (sichtbar && !k) fehlt = true; }
        if (!sichtbar) continue;
        if (k) g.drawImage(k.bild, X, Y, KACHEL, KACHEL);
        else { const u = boden.uebersicht; g.drawImage(u, X / 8, Y / 8, KACHEL / 8, KACHEL / 8, X, Y, KACHEL, KACHEL); }
      }
    }
    if (this.arbeit && !offen.some((o) => o.schluessel === this.arbeit.schluessel && o.stand === this.arbeit.stand)) this.arbeit = null;
    const frist = performance.now() + (fehlt ? 14 : 2.5);
    while (offen.length || this.arbeit) {
      if (!this.arbeit) {
        offen.sort((a, b) => a.wert - b.wert);
        const a = offen[0], groesse = Math.round(KACHEL * this.kachelmass);
        const bild = this.freieLeinwand?.width === groesse ? this.freieLeinwand : leinwand(groesse, groesse);
        this.freieLeinwand = null;
        bild.getContext('2d').setTransform(1, 0, 0, 1, 0, 0); bild.getContext('2d').clearRect(0, 0, groesse, groesse);
        this.arbeit = { ...a, bild, lauf: boden.male(bild, a.X, a.Y, this.kachelmass, szene.strassen) };
      }
      if (this.arbeit.lauf.next().done) {
        const { schluessel, stand, bild } = this.arbeit;
        this.kacheln.set(schluessel, { bild, stand, zuletzt: this.bildnr });
        offen.splice(offen.findIndex((o) => o.schluessel === schluessel), 1);
        this.arbeit = null;
        this.raeumeAuf();
      }
      if (performance.now() > frist) break;
    }
  }

  raeumeAuf() {
    const je = (KACHEL * this.kachelmass) ** 2 * 4, platz = Math.max(6, Math.floor((this.handy ? 56e6 : 170e6) / je));
    while (this.kacheln.size > platz) {
      let alt = null;
      for (const [k, v] of this.kacheln) if (!alt || v.zuletzt < alt[1].zuletzt) alt = [k, v];
      if (alt[1].zuletzt === this.bildnr) break;
      this.kacheln.delete(alt[0]); this.freieLeinwand = alt[1].bild;
    }
  }

  sichtbar(x, y, rand = 60) { return x > this.links - rand && x < this.rechts + rand && y > this.oben - rand && y < this.unten + rand; }

  schaum(g) {
    const t = this.zeit;
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#fff';
    for (const s of this.boden(this.szene.karte).ufer) {
      if (!this.sichtbar(s.x, s.y, 380)) continue;
      for (const [phase, breit] of s.klein ? [[0, 2]] : [[0, 3.2], [0.5, 2.2]]) {
        const u = (t * 0.16 + phase) % 1, weit = (s.klein ? 9 : 22) * (1 - u) - 1;
        g.globalAlpha = Math.sin(u * Math.PI) * (s.klein ? 0.2 : 0.75); g.lineWidth = breit;
        g.beginPath();
        s.p.forEach(([x, y, nx, ny], i) => {
          const w = weit + Math.sin(x * 0.05 + y * 0.043 + t * 1.3) * 3.2;
          if (i) g.lineTo(x + nx * w, y + ny * w); else g.moveTo(x + nx * w, y + ny * w);
        });
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }

  gebiete(g, szene) {
    for (const v of KARTEN[szene.karte].viertel) {
      const farbe = gruppenfarbe(szene.gebiete?.get?.(v.id)?.besitzer);
      if (!farbe || v.id === 'umland' || v.x > this.rechts || v.x + v.b < this.links || v.y > this.unten || v.y + v.h < this.oben) continue;
      g.strokeStyle = farbe;
      for (const [b, a] of [[44, 0.07], [26, 0.1], [12, 0.14], [4, 0.5]]) { g.globalAlpha = a; g.lineWidth = b; g.strokeRect(v.x + b / 2, v.y + b / 2, v.b - b, v.h - b); }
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
      if (a.rutscht || (a.bremst && Math.abs(a.tempo) > 90) || weich) rad.forEach((r, i) => this.spuren.push({ a: vorher[i], b: r, alter: 0, farbe: weich ? '#6b4f2c' : '#1d1c22', stark: a.rutscht ? 0.5 : weich ? 0.16 : 0.32 }));
      if (this.spuren.length > 420) this.spuren.splice(0, this.spuren.length - 420);
      if ((weich || a.rutscht) && Math.random() < this.dt * (weich ? 16 : 26) && this.effekte.length < 90) this.effekte.push({ typ: 'staub', x: rad[0].x, y: rad[0].y, alter: 0, dauer: 0.8, farbe: weich ? '#d9bd8a' : '#e6e3e0', saat: Math.random() });
    }
  }

  malSpuren(g) {
    g.lineCap = 'round'; g.lineWidth = 6;
    for (const s of this.spuren) {
      s.alter += this.dt;
      if (!this.sichtbar(s.a.x, s.a.y)) continue;
      g.globalAlpha = s.stark * klemme(1 - s.alter / 14, 0, 1); g.strokeStyle = s.farbe;
      g.beginPath(); g.moveTo(s.a.x, s.a.y); g.lineTo(s.b.x, s.b.y); g.stroke();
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
      this.leute.push({ f, s, x: s.x, y: s.y, fremd, ring: f.feind ? FEIND : f.besitzer === 'ich' ? EIGEN : fremd ? '#58b7ff' : null });
    }
    if (this.bildnr % 200 === 0) for (const [id, s] of this.gang) if (s.bild < this.bildnr - 200) this.gang.delete(id);
    for (const { f, x, y, ring } of this.leute) {
      if (f.animation !== 'liegen') { g.globalAlpha = 0.3; g.fillStyle = '#16240f'; g.beginPath(); g.ellipse(x + 3, y - 1, 15, 6.4, 0, 0, TAU); g.fill(); }
      if (ring) {
        g.globalAlpha = 0.2; g.fillStyle = ring; g.beginPath(); g.ellipse(x, y - 1, 19, 9, 0, 0, TAU); g.fill();
        g.globalAlpha = f.id === szene.ich ? 1 : 0.85; g.strokeStyle = ring; g.lineWidth = f.id === szene.ich ? 3 : 2.2; g.stroke();
      }
      if (f.id === szene.auswahl) {
        g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 2.6; g.setLineDash([9, 6]); g.lineDashOffset = -this.zeit * 22;
        g.beginPath(); g.ellipse(x, y - 1, 25, 12.5, 0, 0, TAU); g.stroke(); g.setLineDash([]);
      }
    }
    g.globalAlpha = 1;
  }

  malFigur(g, { f, s, x, y }) {
    const b = this.bogen, bild = this.figurenbilder.get(f.aussehen);
    const laeuft = f.animation === 'gehen' && s.ruhe < 0.25;
    const name = f.animation === 'gehen' && !laeuft ? 'stehen' : f.animation, [erste, anzahl] = b.animationen[name] ?? b.animationen.stehen;
    // Ein voller Doppelschritt je 54 px, so rutschen die Füße nicht
    const spalte = erste + (anzahl > 1 ? Math.floor((s.weg / 54) * anzahl) % anzahl : 0), zeile = Math.max(0, b.zeilen.indexOf(f.richtung));
    const m = 1 / b.massstab, atem = name === 'stehen' ? Math.sin(this.zeit * 2.2 + s.weg) * 0.5 : 0;
    if (bild) g.drawImage(bild, spalte * b.breite, zeile * b.hoehe, b.breite, b.hoehe, x - b.ankerX * m, y - b.ankerY * m - atem, b.breite * m, b.hoehe * m + atem);
    else this.ersatzfigur(g, f, x, y, s, laeuft);
    if (f.waffe && f.waffe !== 'keine' && (f.besitzer === 'ich' || f.feind || f.id === this.szene.auswahl) && f.animation !== 'liegen') {
      const w = this.waffenbild(f.waffe); g.drawImage(w, x + 11, y - 34, w.width / 3, w.height / 3);
    }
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

  ersatzfigur(g, f, x, y, s, laeuft) {
    const h = Math.abs([...String(f.aussehen)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 3)), farbe = `hsl(${h % 360} 55% 52%)`, w = laeuft ? Math.sin((s.weg / 54) * TAU) * 5 : 0;
    if (f.animation === 'liegen') { g.fillStyle = farbe; g.beginPath(); g.ellipse(x, y - 8, 24, 9, 0, 0, TAU); g.fill(); return; }
    g.strokeStyle = '#3b3340'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 4, y - 18); g.lineTo(x - 4 + w, y - 3); g.moveTo(x + 4, y - 18); g.lineTo(x + 4 - w, y - 3); g.stroke();
    g.fillStyle = farbe; g.beginPath(); g.roundRect(x - 11, y - 40, 22, 25, 8); g.fill();
    g.fillStyle = ['#8d5a3b', '#c98f66', '#f0c6a0', '#5f3b27'][h % 4]; g.beginPath(); g.arc(x, y - 48, 9.5, 0, TAU); g.fill();
    g.fillStyle = '#2b2026'; g.beginPath(); g.arc(x, y - 51, 9.5, Math.PI, 0); g.fill();
  }

  // ---------- Dinge nach Tiefe ----------

  malDinge(g, szene, grund) {
    const w = this.welt(szene.karte), { dinge } = w, liste = [];
    // Alle festen Dinge sind nach y sortiert: Anfang per Halbierung suchen
    let a = 0, b = dinge.length;
    while (a < b) { const m = (a + b) >> 1; if (dinge[m].y < this.oben - 4) a = m + 1; else b = m; }
    for (let i = a; i < dinge.length && dinge[i].y < this.unten + w.groesste; i++) {
      const d = dinge[i];
      if (d.x0 < this.rechts && d.x0 + d.b > this.links && d.y0 < this.unten) liste.push(d);
    }
    const beweglich = [];
    for (const p of KARTEN[szene.karte].bauplaetze) this.bauplatz(g, szene, p, beweglich);
    for (const p of KARTEN[szene.karte].felder) this.acker(g, szene, p, beweglich);
    for (const l of this.leute) beweglich.push({ y: l.y, leute: l });
    for (const f of werteListe(szene.fahrzeuge)) if (this.sichtbar(f.x, f.y, 180)) beweglich.push(this.wagen(f, true));
    for (const f of werteListe(szene.autos)) if (f.id !== szene.auto?.id && this.sichtbar(f.x, f.y, 140)) beweglich.push(this.wagen(f, false));
    if (szene.auto) beweglich.push(this.wagen(szene.auto, false));
    for (const s of werteListe(szene.sperren)) if (this.sichtbar(s.x, s.y, 140)) beweglich.push({ y: s.y, s: this.sprite('strassensperre'), x: s.x });
    for (const p of werteListe(szene.buendel)) if ((!p.karte || p.karte === szene.karte) && this.sichtbar(p.x, p.y)) beweglich.push({ y: p.y, s: this.sprite('buendel'), x: p.x });
    beweglich.sort((p, q) => p.y - q.y);
    this.sichtdinge = liste; this.wagenliste = beweglich.filter((d) => d.wagen);

    const ich = szene.auto ?? this.leute.find((l) => l.f.id === szene.ich);
    let k = 0;
    for (const d of liste) {
      while (k < beweglich.length && beweglich[k].y < d.y) this.malBeweglich(g, beweglich[k++], grund);
      if (d.h > 66) {
        const halb = d.haus ? d.haus[0] * 24 : d.b * 0.36, verdeckt = ich && d.y > ich.y + 2 && Math.abs(ich.x - (d.haus ? d.x : d.x0 + d.b * 0.46)) < halb && ich.y - 34 > d.y0 - (d.haus ? 0 : 10) && ich.y > d.y0 + 12;
        const ziel = verdeckt ? 0.36 : 1;
        if (d.sicht !== ziel) { d.sicht += (ziel - d.sicht) * (1 - Math.exp(-this.dt * 10)); if (Math.abs(d.sicht - ziel) < 0.02) d.sicht = ziel; }
        g.globalAlpha = d.sicht;
      }
      const s = d.s;
      if (d.wiege && d.b > 24) {
        // Leichtes Wiegen im Wind um den Fußpunkt
        const n = Math.sin(this.zeit * 1.1 + d.wiege + d.x * 0.01) * (d.baum ? 0.014 : 0.03);
        g.transform(1, 0, n, 1, -n * d.y, 0);
        g.drawImage(s.bild, s.x, s.y, s.w, s.h, d.x0, d.y0, d.b, d.h);
        g.transform(1, 0, -n, 1, n * d.y, 0);
      } else if (d.bild === 'boot' || d.bild === 'frachter') {
        g.drawImage(s.bild, s.x, s.y, s.w, s.h, d.x0, d.y0 + Math.sin(this.zeit * 1.2 + d.x) * (d.bild === 'boot' ? 2.2 : 1), d.b, d.h);
      } else g.drawImage(s.bild, s.x, s.y, s.w, s.h, d.x0, d.y0, d.b, d.h);
      if (g.globalAlpha !== 1) g.globalAlpha = 1;
    }
    while (k < beweglich.length) this.malBeweglich(g, beweglich[k++], grund);
  }

  gemerkt(schluessel, bauen) {
    this.ackerbilder ??= new Map();
    if (!this.ackerbilder.has(schluessel)) this.ackerbilder.set(schluessel, bauen());
    return this.ackerbilder.get(schluessel);
  }

  acker(g, szene, p, liste) {
    const [b, h] = p.felder.map((f) => f * FELD), x0 = p.x - b / 2, y0 = p.y - h;
    if (x0 > this.rechts + 60 || x0 + b < this.links - 60 || y0 > this.unten + 60 || p.y < this.oben - 90) return;
    const f = szene.felder?.get?.(p.id), zustand = FELDZUSTAND[f?.zustand] ?? 'brach', reife = klemme(f?.reife ?? 0, 0, 1), aus = f?.ausbau ?? {};
    const boden = zustand === 'brach' || zustand === 'verbrannt' ? zustand : 'bestellt';
    g.drawImage(this.gemerkt(`${boden}${b}x${h}`, () => beetbild(b, h, boden)), x0 - 8, y0 - 8, b + 16, h + 16);
    if (aus.bewaesserung && zustand !== 'verbrannt') {
      g.lineCap = 'round';
      for (const [dick, farbe] of [[6, '#5b4a37'], [3.4, '#5cc4d8']]) { g.strokeStyle = farbe; g.lineWidth = dick; g.beginPath(); g.moveTo(x0 + 7, y0 + 6); g.lineTo(x0 + 7, p.y - 7); g.lineTo(x0 + b - 8, p.y - 7); g.stroke(); }
    }
    const stufe = zustand === 'brach' ? 5 : zustand === 'verbrannt' ? 6 : zustand === 'bestellt' ? 0 : zustand === 'reif' ? 4 : reife < 0.34 ? 1 : reife < 0.67 ? 2 : 3;
    let nr = 0;
    for (const dy of reihen(h)) {
      const saat = nr++ % 3, y = y0 + dy;
      liste.push({ y: y + 2, reihe: this.gemerkt(`${stufe}:${b}:${saat}`, () => pflanzenstreifen(b, stufe, saat)), x0, b, wind: stufe < 6 ? nr : 0 });
    }
    if (aus.tarnung) for (let i = 0; i < 5; i++) { const s = this.sprite(i % 2 ? 'baum_b' : 'baum_a'); liste.push({ y: y0 + h * (0.24 + 0.36 * (i % 3)), s, x: x0 + b * (0.1 + i * 0.2) }); }
    if (aus.waechter) liste.push({ y: y0 + 6, hochsitz: true, x: x0 + b - 22 });
    if (f?.besitzer) liste.push({ y: p.y + 6, fahne: gruppenfarbe(f.besitzer) ?? '#fff', x: x0 + 2 });
    if (zustand === 'reif' && f.besitzer === 'ich') liste.push({ y: p.y + 7, korb: true, x: p.x });
  }

  malAcker(g, d) {
    if (d.reihe) {
      const n = d.wind ? Math.sin(this.zeit * 1.3 + d.wind * 0.9 + d.x0) * 0.03 : 0;
      g.transform(1, 0, n, 1, -n * d.y, 0); g.drawImage(d.reihe, d.x0, d.y - 47, d.b, 52); g.transform(1, 0, -n, 1, n * d.y, 0);
      return;
    }
    const { x, y } = d;
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (d.fahne) {
      const n = Math.sin(this.zeit * 4 + x) * 3;
      g.strokeStyle = '#4b3a30'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 66); g.stroke();
      g.fillStyle = d.fahne; g.strokeStyle = 'rgba(50,30,20,.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y - 65); g.quadraticCurveTo(x + 14, y - 65 + n, x + 28, y - 62 + n); g.lineTo(x + 28, y - 46 + n); g.quadraticCurveTo(x + 14, y - 46 + n, x, y - 47); g.closePath(); g.fill(); g.stroke();
    } else if (d.hochsitz) {
      g.strokeStyle = '#6a4a2c'; g.lineWidth = 4;
      for (const [a, b] of [[-15, -11], [15, 11]]) { g.beginPath(); g.moveTo(x + a, y); g.lineTo(x + b, y - 58); g.stroke(); }
      g.lineWidth = 2.4; g.beginPath(); g.moveTo(x - 14, y - 12); g.lineTo(x + 12, y - 44); g.moveTo(x + 14, y - 12); g.lineTo(x - 12, y - 44); g.stroke();
      g.fillStyle = '#93683d'; g.strokeStyle = '#573a20'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x - 17, y - 76, 34, 20, 2); g.fill(); g.stroke();
      g.fillStyle = '#3b2a1c'; g.fillRect(x - 12, y - 84, 24, 9);
      g.fillStyle = '#d9b45e'; g.beginPath(); g.moveTo(x - 23, y - 84); g.lineTo(x, y - 102); g.lineTo(x + 23, y - 84); g.closePath(); g.fill(); g.stroke();
    } else if (d.korb) {
      const h = Math.abs(Math.sin(this.zeit * 2.6)) * 5;
      g.fillStyle = 'rgba(28,24,34,.82)'; g.strokeStyle = '#ffd24a'; g.lineWidth = 2; g.beginPath(); g.arc(x, y - 66 - h, 15, 0, TAU); g.fill(); g.stroke();
      g.strokeStyle = '#ffe9b8'; g.lineWidth = 2; g.beginPath(); g.arc(x, y - 66 - h, 7, Math.PI, 0); g.stroke();
      g.fillStyle = '#d69a4c'; g.beginPath(); g.moveTo(x - 9, y - 67 - h); g.lineTo(x + 9, y - 67 - h); g.lineTo(x + 6, y - 58 - h); g.lineTo(x - 6, y - 58 - h); g.closePath(); g.fill();
    }
  }

  // Dunst zieht in zwei Lagen über das Hochland
  nebel(g) {
    this.nebelbild ??= lichtkegel('236,246,244', 0.35);
    const w = 900, t = this.zeit;
    for (const [lage, tempo, a] of [[0, 9, 0.5], [1, -6, 0.38]]) {
      const dx = t * tempo;
      for (let j = Math.floor(this.oben / 420) - 1; j <= this.unten / 420 + 1; j++) for (let i = Math.floor((this.links - dx) / 620) - 1; i <= (this.rechts - dx) / 620 + 1; i++) {
        const n = streuwert(i, j, 81 + lage);
        if (n < 0.45) continue;
        g.globalAlpha = a * n * (1 - this.nacht * 0.6);
        g.drawImage(this.nebelbild, i * 620 + dx + n * 200 - w / 2, j * 420 + n * 160 - 190, w, 380);
      }
    }
    g.globalAlpha = 1;
  }

  bauplatz(g, szene, p, liste) {
    const [fb, fh] = p.felder;
    if (p.x + fb * 40 < this.links || p.x - fb * 40 > this.rechts || p.y < this.oben - 20 || p.y - fh * FELD - 220 > this.unten) return;
    const bau = szene.bauten?.get?.(p.id);
    let name = 'bauplatz', groesse = 1;
    if (bau?.art) {
      if (bau.fertigIn > 0) name = 'baustelle';
      else {
        const wahl = BAUBILDER[bau.art] ?? [bau.art];
        name = wahl[(Number(p.id.slice(1)) || 0) % wahl.length];
        groesse = 0.94 + klemme(bau.stufe ?? 1, 1, 3) * 0.05;
      }
    }
    const s = this.sprite(name), feld = s.felder ?? GEBAEUDE[name] ?? [5, 4];
    if (name === 'bauplatz' || name === 'baustelle' || name === 'landebahn') groesse = Math.min(3, fb / feld[0]);
    else groesse *= Math.min(1, fb / feld[0]);
    const e = { y: p.y, x: p.x, s, groesse, hoehe: name === 'bauplatz' && fb > 6 ? Math.min(groesse, fh / feld[1]) : groesse, platz: p, bau };
    if (s.flach) { this.malSprite(g, s, p.x, p.y, groesse); e.nurSchild = true; }
    liste.push(e);
  }

  malSprite(g, s, x, y, gr = 1, hoch = gr) { const f = gr / s.s, h = hoch / s.s; g.drawImage(s.bild, s.x, s.y, s.w, s.h, x - s.ax * f, y - s.ay * h, s.w * f, s.h * h); }

  // Ansicht nach Fahrtrichtung, der Rest wird sanft gedreht
  wagen(f, vomNetz) {
    let w = f.winkel;
    if (w === undefined) {
      this.lenkung ??= new Map();
      const z = { rechts: 0, unten: Math.PI / 2, links: Math.PI, oben: -Math.PI / 2 }[f.richtung] ?? 0, v = this.lenkung.get(f.id);
      let ziel = z;
      if (v && Math.hypot(f.x - v.x, f.y - v.y) > 0.4) ziel = Math.atan2(f.y - v.y, f.x - v.x); else if (v) ziel = v.ziel;
      const d = v ? Math.atan2(Math.sin(ziel - v.w), Math.cos(ziel - v.w)) : 0;
      w = v ? v.w + d * (1 - Math.exp(-this.dt * 9)) : ziel;
      this.lenkung.set(f.id, { x: f.x, y: f.y, w, ziel });
      if (this.lenkung.size > 200) this.lenkung.clear();
    }
    w = Math.atan2(Math.sin(w), Math.cos(w));
    const seite = Math.abs(Math.cos(w)) > 0.66, links = Math.cos(w) < 0;
    const art = { streife: 'polizeiauto', polizei: 'polizeiauto' }[f.art] ?? f.art ?? 'auto';
    const s = this.sprite(`${art}_${seite ? 's' : Math.sin(w) > 0 ? 'u' : 'o'}`);
    const rest = seite ? (links ? Math.atan2(Math.sin(w - Math.PI), Math.cos(w - Math.PI)) : w) : Math.sin(w) > 0 ? w - Math.PI / 2 : w + Math.PI / 2;
    const tief = seite ? 20 : ((s.felder?.[1] ?? 2) * FELD) / 2;
    return { y: f.y + tief * 0.8, x: f.x, s, wagen: f, w, seite, links, rest: rest * 0.62, tief, polizei: art === 'polizeiauto' };
  }

  malBeweglich(g, d) {
    if (d.reihe || d.fahne || d.hochsitz || d.korb) return this.malAcker(g, d);
    if (d.leute) { this.malFigur(g, d.leute); return; }
    if (d.wagen) {
      const f = d.wagen, ruckeln = Math.abs(f.tempo ?? 60) > 10 ? Math.sin(this.zeit * 26 + d.x * 0.1) * 0.35 : 0;
      g.save(); g.translate(d.x, f.y); g.rotate(d.rest); if (d.seite && d.links) g.scale(-1, 1);
      if (f.id === this.szene.auswahl) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.setLineDash([10, 7]); g.lineDashOffset = -this.zeit * 22; g.beginPath(); g.ellipse(0, 0, d.seite ? 66 : 38, d.seite ? 30 : 52, 0, 0, TAU); g.stroke(); g.setLineDash([]); }
      this.malSprite(g, d.s, 0, d.tief + ruckeln);
      g.restore();
      return;
    }
    if (!d.nurSchild) this.malSprite(g, d.s, d.x, d.y, d.groesse, d.hoehe);
    if (d.platz && d.bau) this.bauzustand(g, d);
  }

  bauzustand(g, { platz: p, bau, s, groesse }) {
    const oben = p.y - (s.flach ? 60 : (s.ay / s.s) * groesse), farbe = gruppenfarbe(bau.besitzer) ?? '#fff';
    if (!(bau.fertigIn > 0)) {
      // Wimpelstange: ein Wimpel je Stufe
      const x = p.x + p.felder[0] * 24 - 14, y = p.y - 4;
      g.strokeStyle = '#4b3a30'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 84); g.stroke();
      for (let i = 0; i < klemme(bau.stufe ?? 1, 1, 3); i++) {
        const fy = y - 82 + i * 19, n = Math.sin(this.zeit * 4 + i + p.x) * 3;
        g.fillStyle = farbe; g.strokeStyle = 'rgba(50,30,20,.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, fy); g.quadraticCurveTo(x + 13, fy + n, x + 26, fy + 8 + n); g.quadraticCurveTo(x + 13, fy + 10 + n, x, fy + 16); g.closePath(); g.fill(); g.stroke();
      }
    }
    const schaden = klemme(bau.schaden ?? 0, 0, 1);
    if (schaden > 0.05) {
      for (let i = 0; i < 3 + schaden * 5; i++) {
        const u = (this.zeit * 0.3 + streuwert(i, p.x)) % 1, x = p.x + (streuwert(i, p.y) - 0.5) * p.felder[0] * 34 + Math.sin(u * 6 + i) * 8;
        g.globalAlpha = (1 - u) * 0.5 * (0.4 + schaden); g.fillStyle = i % 3 ? '#4b474c' : '#736d70'; g.beginPath(); g.arc(x, mische(p.y - 70, oben - 40, u), 9 + u * 20, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
    }
  }

  // ---------- Effekte ----------

  neueEffekte(szene) {
    const dauer = { schuss: 0.13, treffer: 0.45, geld: 1.5, text: 1.7, staub: 0.7, blitz: 0.35 };
    for (const e of szene.effekte ?? []) if (dauer[e.typ]) this.effekte.push({ ...e, alter: 0, dauer: dauer[e.typ], saat: Math.random() });
    if (this.effekte.length > 160) this.effekte.splice(0, this.effekte.length - 160);
  }

  malEffekte(g, dt) {
    for (const e of this.effekte) {
      e.alter += dt;
      const u = klemme(e.alter / e.dauer, 0, 1);
      if (e.typ === 'staub') {
        for (let i = 0; i < 4; i++) { const a = (streuwert(i, e.saat * 999) - 0.5) * 3; g.globalAlpha = (1 - u) * 0.4; g.fillStyle = e.farbe ?? '#e2cba0'; g.beginPath(); g.arc(e.x + a * 9 * (1 + u), e.y - 4 - u * 12 - i * 3, 4 + u * 11, 0, TAU); g.fill(); }
      } else if (e.typ === 'treffer') {
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + e.saat * 6, r = 6 + u * 24; g.globalAlpha = 1 - u; g.fillStyle = i % 2 ? '#fff3cf' : '#ffb84a'; g.beginPath(); g.arc(e.x + Math.cos(a) * r, e.y - 32 + Math.sin(a) * r * 0.8, 4.5 * (1 - u) + 1, 0, TAU); g.fill(); }
      }
    }
    g.globalAlpha = 1;
    this.effekte = this.effekte.filter((e) => e.alter < e.dauer);
  }

  // ---------- Licht ----------

  beleuchte(g, szene, grund) {
    const t = (((szene.tageszeit ?? 0.5) % 1) + 1) % 1, B = this.canvas.width, H = this.canvas.height;
    // 0 = Mitternacht, 0.5 = Mittag
    const nacht = klemme((Math.cos(t * TAU) + 0.12) / 0.62, 0, 1), rot = Math.exp(-(((t - 0.77) / 0.045) ** 2)) + 0.75 * Math.exp(-(((t - 0.235) / 0.04) ** 2));
    this.nacht = nacht;
    if (nacht < 0.02 && rot < 0.02) return;
    const R = this.m > 1.4 ? 6 : 4, c = (this.lichtkarte ??= leinwand(1, 1)), b = Math.ceil(B / R), h = Math.ceil(H / R);
    if (c.width !== b || c.height !== h) { c.width = b; c.height = h; }
    const l = c.getContext('2d');
    l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'source-over'; l.globalAlpha = 1;
    const ton = [0, 1, 2].map((i) => Math.round(255 * mische(1, [0.3, 0.37, 0.66][i], nacht) * mische(1, [1.04, 0.86, 0.74][i], Math.min(1, rot) * (1 - nacht * 0.5))));
    l.fillStyle = `rgb(${ton.map((n) => Math.min(255, n))})`; l.fillRect(0, 0, b, h);
    this.lampen = [];
    if (nacht > 0.05) {
      l.setTransform(this.m / R, 0, 0, this.m / R, (-this.links * this.m) / R, (-this.oben * this.m) / R);
      l.globalCompositeOperation = 'lighter';
      const schein = (art, x, y, r, a, platt = 0.72) => {
        if (!this.sichtbar(x, y, r)) return;
        l.globalAlpha = a * nacht; l.drawImage(this.licht[art], x - r, y - r * platt, 2 * r, 2 * r * platt);
      };
      this.lichtquellen(szene, schein);
      for (const d of this.wagenliste) {
        if (d.wagen.zustand === 'wartet' && !d.wagen.fahrer) continue;
        l.save(); l.translate(d.x, d.wagen.y); l.rotate(d.w); l.globalAlpha = 0.85 * nacht; l.drawImage(this.licht.kegel, 40, -65); l.restore();
        schein('weiss', d.x, d.wagen.y, 70, 0.3);
      }
      l.globalAlpha = 1;
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.drawImage(c, 0, 0, b * R, h * R); g.globalCompositeOperation = 'source-over';
    if (rot > 0.03) { g.globalAlpha = 0.1 * Math.min(1, rot); g.fillStyle = '#ff9a4d'; g.fillRect(0, 0, B, H); g.globalAlpha = 1; }
    grund();
    if (nacht > 0.05) this.schimmer(g, nacht);
  }

  lichtquellen(szene, schein) {
    const t = this.zeit;
    const haus = (name, x, y, breit, saat) => {
      const n = NEON[name];
      if (n) {
        const p = 0.75 + 0.25 * Math.sin(t * 2.4), q = 0.75 + 0.25 * Math.sin(t * 2.4 + 2.4);
        schein(name + 0, x - breit * 0.28, y - 10, 210, 0.8 * p); schein(name + 1, x + breit * 0.28, y - 10, 210, 0.8 * q); schein(name + 0, x, y - 90, 170, 0.65); schein('warm', x, y + 20, 120, 0.7);
        this.lampen.push([name + 0, x - breit * 0.3, y - 80, 70, 0.3 * p], [name + 1, x + breit * 0.3, y - 80, 70, 0.3 * q]);
        return;
      }
      schein('warm', x, y + 8, 92, 0.75);
      for (let i = 0; i < 3; i++) {
        if (streuwert(i, saat * 1e4) < 0.35) continue;
        const wx = x + (streuwert(i, saat * 1e4, 2) - 0.5) * breit * 0.74, wy = y - 34 - streuwert(i, saat * 1e4, 3) * 40;
        schein('warm', wx, wy, 44, 0.9, 1); this.lampen.push(['warm', wx, wy, 20, 0.4]);
      }
    };
    for (const d of this.sichtdinge) {
      if (d.bild === 'laterne') { schein('warm', d.x, d.y - 4, 128, 0.95); this.lampen.push(['warm', d.x, d.y0 + 14, 26, 0.85]); }
      else if (d.haus) haus(d.bild, d.x, d.y, d.haus[0] * FELD, d.saat);
      else if (d.bild === 'brunnen') schein('weiss', d.x, d.y - 40, 90, 0.4);
      else if (/^stand|telefonzelle/.test(d.bild)) schein('warm', d.x, d.y - 14, 60, 0.6);
      else if (d.bild === 'mautstelle') schein('weiss', d.x, d.y, 190, 0.9);
    }
    for (const p of KARTEN[szene.karte].bauplaetze) {
      const b = szene.bauten?.get?.(p.id);
      if (b && !(b.fertigIn > 0) && !(b.schaden > 0.6)) haus(b.art, p.x, p.y, 210, streuwert(p.x, p.y));
    }
    const ich = this.leute.find((l) => l.f.id === szene.ich);
    if (ich) schein('weiss', ich.x, ich.y - 20, 96, 0.34);
  }

  // Die Lampen selbst glühen über dem abgedunkelten Bild
  schimmer(g, nacht) {
    g.globalCompositeOperation = 'lighter';
    for (const [art, x, y, r, a] of this.lampen) { g.globalAlpha = a * nacht; g.drawImage(this.licht[art], x - r, y - r, 2 * r, 2 * r); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  // Alles, was auch bei Nacht hell bleibt: Ampeln, Blaulicht, Mündungsfeuer
  leuchtendes(g, szene) {
    const karte = KARTEN[szene.karte], jetzt = Date.now() / 1000, farbe = { rot: '#ff4b3e', gelb: '#ffc93c', gruen: '#4be07a' };
    for (const d of this.sichtdinge) {
      if (d.ampel === undefined) continue;
      const p = ampelPhase(karte.ampeln[d.ampel], jetzt), s = d.s;
      // Ein Kasten zeigt beide Richtungen: links quer, rechts längs
      const oben = d.y0 + d.h * (s.ersatz ? 0.1 : 0.12);
      for (const [dx, art] of [[-5, 'waagrecht'], [5, 'senkrecht']]) {
        const y = oben + { rot: 0, gelb: 9, gruen: 18 }[p[art]];
        g.fillStyle = farbe[p[art]]; g.beginPath(); g.arc(d.x + dx, y, 3.6, 0, TAU); g.fill();
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35 + 0.4 * this.nacht; g.drawImage(this.licht[{ rot: 'rot', gelb: 'warm', gruen: 'gruen' }[p[art]]], d.x + dx - 13, y - 13, 26, 26); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      }
    }
    for (const d of this.wagenliste) {
      if (!d.polizei) continue;
      const an = Math.floor(this.zeit * 5) % 2, stark = d.wagen.zustand && d.wagen.zustand !== 'faehrt' ? 1 : 0.55;
      g.globalCompositeOperation = 'lighter';
      for (const [k, art] of [[-1, 'blau'], [1, 'rot']]) { const r = (an === (k > 0 ? 1 : 0) ? 46 : 16) * (0.7 + stark * 0.5); g.globalAlpha = stark; g.drawImage(this.licht[art], d.x + k * 9 - r, d.wagen.y - 30 - r, 2 * r, 2 * r); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    for (const e of this.effekte) {
      if (e.typ !== 'schuss' || !Number.isFinite(e.zuX)) continue;
      const u = e.alter / e.dauer, dx = e.zuX - e.x, dy = e.zuY - e.y, l = Math.hypot(dx, dy) || 1, sx = e.x + (dx / l) * 20, sy = e.y - 30 + (dy / l) * 14;
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      const a = u * 0.6, b = Math.min(1, u + 0.5);
      for (const [breit, f, al] of [[7, '#ff9b3d', 0.35], [2.4, '#fff6cf', 1]]) { g.globalAlpha = al * (1 - u); g.lineWidth = breit; g.strokeStyle = f; g.beginPath(); g.moveTo(mische(sx, e.zuX, a), mische(sy, e.zuY - 28, a)); g.lineTo(mische(sx, e.zuX, b), mische(sy, e.zuY - 28, b)); g.stroke(); }
      const r = 34 * (1 - u); g.globalAlpha = 1; g.drawImage(this.licht.weiss, sx - r, sy - r, 2 * r, 2 * r); g.drawImage(this.licht.warm, sx - r * 2, sy - r * 2, 4 * r, 4 * r);
      g.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = 1;
  }

  // ---------- Schrift und Zeichen ----------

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
      const [farbe, malen] = ZEICHEN[ORTSZEICHEN[id] ?? id] ?? ZEICHEN.stern, c = leinwand(80, 96), g = c.getContext('2d');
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

    for (const d of KARTEN[szene.karte].bauplaetze) {
      const bau = szene.bauten?.get?.(d.id);
      if (bau?.fertigIn > 0 && this.sichtbar(d.x, d.y - 60)) this.stelle(g, this.schild(`noch ${Math.ceil(bau.fertigIn)} s`, { art: 'tafel', farbe: '#ffb648', groesse: 13 }), X(d.x), Y(d.y - 70), gr);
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
      if (f.name && (gewaehlt || l.fremd || (f.feind && verletzt) || (selbst && l.s.ruhe > 4))) { this.stelle(g, this.schild(f.name, { farbe: f.feind ? '#ffb0a6' : l.fremd ? '#bfe4ff' : f.besitzer === 'ich' ? '#ffe9a8' : '#fff', groesse: 13 }), x, y); y -= 16; }
      if (f.spruch) this.stelle(g, this.schild(f.spruch, { art: 'blase', groesse: 13 }), x, y - 1);
    }

    for (const h of szene.hinweise ?? []) if (this.sichtbar(h.x, h.y)) this.stelle(g, this.schild(h.text, { art: 'tafel', farbe: '#ffd24a', groesse: 13 }), X(h.x), Y(h.y - 74) + Math.sin(this.zeit * 3) * 3);

    if (szene.ziel) this.zielpfeil(g, X(szene.ziel.x), Y(szene.ziel.y), B, H);

    let blitz = 0;
    for (const e of this.effekte) {
      const u = e.alter / e.dauer;
      if (e.typ === 'geld' || e.typ === 'text') {
        g.globalAlpha = klemme((1 - u) * 2.2, 0, 1);
        this.stelle(g, this.schild(e.text ?? '$', { farbe: e.typ === 'text' ? '#fff' : String(e.text).startsWith('-') ? '#ff9c8a' : '#9dff8f', groesse: 17 }), X(e.x), Y(e.y - 60) - (1 - (1 - u) ** 2) * 38, 1 + Math.max(0, 0.12 - u) * 3);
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
