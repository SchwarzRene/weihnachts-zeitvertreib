// Karten, Orte, Kollision, Wege für Leute und Straßen für Fahrzeuge. Ohne DOM, für alle Spieler gleich (fester Zufall).

export const FELD = 48;

export const BODEN = {
  g: { name: 'Gras', kosten: 1.5, grund: 'gras' },
  d: { name: 'Wald', kosten: 1.6, grund: 'wald' },
  m: { name: 'Sumpf', kosten: 1.9, grund: 'wald' },
  f: { name: 'Fels', kosten: 1.3, grund: 'platz' },
  w: { name: 'Wasser', kosten: Infinity, grund: 'wasser' },
  q: { name: 'Pool', kosten: Infinity, grund: 'wasser' },
  s: { name: 'Sand', kosten: 1.35, grund: 'sand' },
  e: { name: 'Erde', kosten: 1.05, grund: 'gras' },
  k: { name: 'Steinweg', kosten: 1, grund: 'gehweg' },
  t: { name: 'Platz', kosten: 1, grund: 'platz' },
  p: { name: 'Gehweg', kosten: 1, grund: 'gehweg' },
  b: { name: 'Beton', kosten: 1.1, grund: 'platz' },
  h: { name: 'Holzsteg', kosten: 1.1, grund: 'gehweg' },
  a: { name: 'Straße', kosten: 2.4, grund: 'neben' },
  r: { name: 'Landebahn', kosten: 1.3, grund: 'platz' },
};

// limit in Weltpixeln je Sekunde, Anzeige in km/h = limit / 5. spur = Abstand der Fahrspur von der Mitte
export const STRASSENARTEN = {
  schnell: { limit: 450, spur: 48 }, haupt: { limit: 250, spur: 36 }, neben: { limit: 150, spur: 36 }, feld: { limit: 100, spur: 22 },
};

// Grundfläche der Gebäude in Feldern
export const GEBAEUDE = {
  haus_a: [4, 3], haus_b: [4, 3], haus_c: [4, 3], wohnblock_a: [5, 4], wohnblock_b: [5, 4],
  laden_a: [4, 3], laden_b: [4, 3], eckladen: [4, 3], villa: [6, 4], klub: [5, 4], versteck: [4, 3], polizei: [6, 4],
  rathaus: [7, 4], boerse: [6, 4], kasino: [6, 4], bankhaus: [5, 4], hotel: [5, 4], schule: [5, 4], bahnhof: [6, 3], gueterbahnhof: [6, 4], autohaus: [6, 4], kaserne: [6, 4], waffenladen: [4, 3],
  radio: [4, 3], piratensender: [3, 2], lagerhalle: [6, 4], fabrik: [6, 4], hangar: [6, 4], labor: [5, 3], huette_a: [3, 2], huette_b: [3, 2], kirche: [4, 4],
  restaurant: [5, 3], diner: [5, 3], bar: [4, 3], kino: [6, 4],
  haus_d: [4, 3], haus_e: [4, 3], haus_f: [4, 3], haus_g: [4, 3], haus_h: [4, 3], haus_i: [4, 3], reihenhaus_a: [3, 3], reihenhaus_b: [3, 3], wohnblock_c: [5, 4], wohnblock_d: [5, 4],
  hochhaus_a: [4, 4], hochhaus_b: [4, 4], hochhaus_c: [4, 4], hochhaus_d: [4, 4], hochhaus_e: [4, 4], hochhaus_f: [5, 4], hochhaus_g: [4, 4], buero_b: [4, 3], parkhaus: [5, 3], villa_b: [6, 4], villa_c: [6, 4], eckladen_b: [4, 3], eckladen_c: [4, 3], polizeiposten: [3, 3], buero_a: [4, 3], werkstatt: [5, 3], tankstelle: [5, 3],
  leuchtturm: [3, 3], riesenrad: [6, 3], wasserturm: [3, 3], denkmal: [3, 3], stadion: [8, 6],
  klub_b: [5, 4], klub_c: [5, 4], bar_b: [4, 3], bar_c: [4, 3], restaurant_b: [5, 3], restaurant_c: [5, 3], diner_b: [5, 3],
};

// Stellfläche der übrigen Dinge in Pixeln, relativ zum Anker. Was fehlt, ist begehbar.
const STAMM = [-9, -13, 18, 13];
const WAGEN = [-54, -40, 108, 38];
const FEST = {
  baum_a: STAMM, baum_b: STAMM, palme_a: STAMM, palme_b: STAMM, kaktus: [-10, -12, 20, 12],
  busch_a: [-15, -14, 30, 13], busch_b: [-15, -14, 30, 13], fels: [-20, -20, 40, 20],
  laterne: [-6, -9, 12, 9], ampel: [-6, -9, 12, 9], bank: [-32, -18, 64, 17], muell: [-13, -16, 26, 16], hydrant: [-8, -10, 16, 10],
  zaun_h: [-24, -8, 48, 8], zaun_v: [-5, -48, 10, 48], kiste: [-20, -28, 40, 28],
  strommast: [-7, -10, 14, 10], palme_hoch: [-8, -11, 16, 11], briefkasten: [-6, -8, 12, 8], muelltonne: [-13, -16, 26, 16], einkaufswagen: [-16, -18, 32, 18],
  gartenstuhl: [-15, -18, 30, 18], sofa: [-38, -24, 76, 24], hantelbank: [-34, -22, 68, 22], zaun_brett: [-24, -8, 48, 8], zaun_draht: [-24, -7, 48, 7], zaun_stein: [-24, -9, 48, 9],
  baum_gross: [-13, -16, 26, 16], yucca: [-10, -12, 20, 12], agave: [-12, -12, 24, 12], kisten: [-38, -38, 76, 38],
  fass: [-14, -18, 28, 18], stand_a: [-46, -46, 92, 44], stand_b: [-46, -46, 92, 44], brunnen: [-66, -100, 132, 98],
  automat: [-20, -20, 40, 20], schild: [-8, -8, 16, 8], liegestuhl: [-16, -40, 32, 38], telefonzelle: [-20, -34, 40, 34],
  zeitungskasten: [-12, -14, 24, 14], haltestelle: [-44, -30, 88, 12], basketballkorb: [-8, -10, 16, 10], graffitiwand: [-70, -10, 140, 10], zaun_spiel: [-24, -8, 48, 8], zaun_spiel_v: [-5, -48, 10, 48],
  container_a: [-70, -48, 140, 48], container_b: [-70, -48, 140, 48], kran: [-60, -72, 120, 72],
  auto_a: WAGEN, auto_b: WAGEN, auto_c: WAGEN, polizeiauto: WAGEN, laster_s: [-74, -44, 148, 42], lieferwagen_s: [-58, -42, 116, 40], auto_v: [-22, -84, 44, 82], flugzeug: [-90, -60, 180, 56],
};
// Türen, die nicht in der Mitte liegen: Abstand vom Anker in Weltpixeln
const TUERLAGE = { bar_b: -22, bar_c: 52, restaurant_c: -82, diner_b: 20 };
const WOHNHAUS = /^(haus|reihenhaus|villa|huette|wohnblock|hochhaus(?!_[cdeg])|versteck)/;
const WOHNUNGEN = { haus_d: 4, haus_e: 4, haus_f: 4, haus_g: 4, haus_h: 4, haus_i: 4, reihenhaus_a: 3, reihenhaus_b: 3, villa_b: 3, villa_c: 3, wohnblock_c: 60, wohnblock_d: 60, hochhaus_a: 96, hochhaus_b: 96, hochhaus_c: 0, hochhaus_d: 0, hochhaus_e: 0, hochhaus_f: 60, hochhaus_g: 0,
  haus_a: 4, haus_b: 4, haus_c: 4, villa: 3, wohnblock_a: 84, wohnblock_b: 84, hotel: 24, huette_a: 2, huette_b: 2 };
const GASTHAUS = /^(klub|restaurant|bar|diner|kino|kirche)(_|$)/;
const NIEDRIG = new Set(['zeitungskasten', 'basketballkorb', 'zaun_spiel', 'zaun_spiel_v', 'strommast', 'palme_hoch', 'briefkasten', 'muelltonne', 'einkaufswagen', 'gartenstuhl', 'sofa', 'hantelbank', 'zaun_brett', 'zaun_draht', 'zaun_stein', 'baum_gross', 'yucca', 'agave', 'bank', 'busch_a', 'busch_b', 'liegestuhl', 'hydrant', 'zaun_h', 'zaun_v', 'muell', 'schild', 'laterne', 'ampel',
  'kiste', 'fass', 'brunnen', 'kaktus', 'baum_a', 'baum_b', 'palme_a', 'palme_b', 'bauplatz']);

export function stellflaeche(bild) {
  const g = GEBAEUDE[bild];
  return g ? hausflaeche(g) : FEST[bild] ?? null;
}
const hausflaeche = ([b, h]) => [-b * 24 + 3, -h * 48 + 6, b * 48 - 6, h * 48 - 8];

function wuerfel(saat) {
  return () => {
    saat = (saat + 0x6d2b79f5) | 0;
    let t = Math.imul(saat ^ (saat >>> 15), 1 | saat);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function streuwert(x, y, saat = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(saat, 144665);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Weiches Rauschen 0..1
export function rauschen(x, y, saat = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const u = x - x0, v = y - y0;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const oben = streuwert(x0, y0, saat) * (1 - a) + streuwert(x0 + 1, y0, saat) * a;
  const unten = streuwert(x0, y0 + 1, saat) * (1 - a) + streuwert(x0 + 1, y0 + 1, saat) * a;
  return oben * (1 - b) + unten * b;
}

const abstand = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const drinnen = (r, x, y) => x >= r.x && x < r.x + r.b && y >= r.y && y < r.y + r.h;
const auswahl = (liste, n) => liste[Math.min(liste.length - 1, Math.floor(n * liste.length))];

// Nächster Punkt auf der Strecke a-b, t = 0..1
function lot(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  const px = a.x + dx * t, py = a.y + dy * t;
  return { x: px, y: py, t, d: Math.hypot(px - x, py - y) };
}

const zeilen = (text) => text.trim().split('\n').map((z) => z.trim()).filter(Boolean);

// Quadrat des Abstands zur Strecke a-b, ohne Umwege für die Schleifen beim Bauen
function fern2(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1, u = (x - a.x) * dx + (y - a.y) * dy, t = u <= 0 ? 0 : u >= l ? 1 : u / l, ex = a.x + dx * t - x, ey = a.y + dy * t - y;
  return ex * ex + ey * ey;
}

// Alle Angaben in Feldern, gemessen ab (ox, oy), damit die Stadt samt Umland verschoben werden kann
class Bauplatz {
  constructor(id, name, breite, hoehe, grund, saat, ox = 0, oy = 0) {
    this.karte = {
      id, name, breite, hoehe, boden: [], objekte: [], viertel: [], orte: {}, bauplaetze: [], felder: [], gleis: [], schranken: [], startplaetze: [], leitungen: [], einfahrten: [], strassen: null, ampeln: [], sperrgebiete: [],
      linien: [], kreuzungen: [], fahrbahn: [], buchten: [],
    };
    this.feld = Array.from({ length: hoehe }, () => Array(breite).fill(grund));
    this.bahn = Array.from({ length: hoehe }, () => Array(breite).fill(null));
    this.unter = Array.from({ length: hoehe }, () => Array(breite).fill(null));
    this.zufall = wuerfel(saat);
    this.gebaeude = [];
    this.raster = new Map(); this.dran = {}; this.gitter = { haus: new Map(), ort: new Map() };
    this.ox = ox; this.oy = oy;
  }

  px(x) { return Math.round((x + this.ox) * FELD); }
  py(y) { return Math.round((y + this.oy) * FELD); }
  // Bodenart an Weltpixeln
  art(x, y) { return this.feld[Math.floor(y / FELD)]?.[Math.floor(x / FELD)] ?? ' '; }

  flaeche(art, drin, nur = null, [x0, y0, x1, y1] = [-1e3, -1e3, 1e3, 1e3]) {
    const { ox, oy, feld, unter } = this;
    for (let y = Math.max(0, Math.floor(y0 + oy)); y < Math.min(feld.length, y1 + oy + 1); y++) for (let x = Math.max(0, Math.floor(x0 + ox)); x < Math.min(feld[0].length, x1 + ox + 1); x++) {
      if ((!nur || nur.includes(feld[y][x])) && drin(x + 0.5 - ox, y + 0.5 - oy)) { feld[y][x] = art; unter[y][x] = null; }
    }
  }

  rechteck(art, x0, y0, x1, y1, nur) { this.flaeche(art, (x, y) => x > x0 && x < x1 && y > y0 && y < y1, nur, [x0, y0, x1, y1]); }
  ellipse(art, mx, my, rx, ry, nur) { this.flaeche(art, (x, y) => ((x - mx) / rx) ** 2 + ((y - my) / ry) ** 2 < 1, nur, [mx - rx, my - ry, mx + rx, my + ry]); }

  // Zeilen "Boden r x0,y0 x1,y1 [nur]" (Rechteck) oder "Boden e x,y rx,ry [nur]" (Ellipse)
  formen(text) {
    for (const z of zeilen(text)) {
      const [art, form, a, b, nur] = z.split(/\s+/), q = [...a.split(','), ...b.split(',')].map(Number);
      if (form === 'r') this.rechteck(art, ...q, nur); else this.ellipse(art, ...q, nur);
    }
  }

  // Catmull-Rom durch die Stützpunkte ("x,y x,y"), Ergebnis in Pixeln
  kurve(text) {
    const p = text.trim().split(/\s+/).map((e) => e.split(',').map(Number)), aus = [];
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b, c, d] = [p[i - 1] ?? p[i], p[i], p[i + 1], p[i + 2] ?? p[i + 1]];
      const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 2));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        const f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t
          + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
        aus.push({ x: this.px(f(0)), y: this.py(f(1)) });
      }
    }
    aus.push({ x: this.px(p.at(-1)[0]), y: this.py(p.at(-1)[1]) });
    return aus;
  }

  linie(art, breite, text, { nur = null, strasse = null, gehweg = 1 } = {}) {
    const punkte = this.kurve(text);
    const xs = punkte.map((q) => q.x), ys = punkte.map((q) => q.y);
    this.karte.linien.push({ art, breite, punkte, strasse, grenzen: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], gehweg: art === 'a' ? gehweg : 0 });
    const nahe = (r, tun) => {
      punkte.forEach((p, i) => {
        if (!i) return;
        const v = punkte[i - 1], R = r * FELD;
        for (let y = Math.max(0, Math.floor((Math.min(v.y, p.y) - R) / FELD)); y <= Math.min(this.feld.length - 1, Math.floor((Math.max(v.y, p.y) + R) / FELD)); y++) {
          for (let x = Math.max(0, Math.floor((Math.min(v.x, p.x) - R) / FELD)); x <= Math.min(this.feld[0].length - 1, Math.floor((Math.max(v.x, p.x) + R) / FELD)); x++) {
            if (fern2((x + 0.5) * FELD, (y + 0.5) * FELD, v, p) < R * R) tun(x, y);
          }
        }
      });
    };
    const male = (r, zeichen, erlaubt) => nahe(r, (x, y) => {
      if (erlaubt && !erlaubt.includes(this.feld[y][x])) return;
      // Was unter einem gemalten Weg lag, braucht die Bühne für die genaue Form am Rand
      const nass = this.feld[y][x] === 'w' || this.unter[y][x] === 'w';
      this.unter[y][x] = 'ekw'.includes(zeichen) ? this.unter[y][x] ?? this.feld[y][x] : nass ? 'w' : null;
      this.feld[y][x] = zeichen;
    });
    if (art === 'a' && gehweg) male(breite / 2 + gehweg, 'p', 'gdmfstekbw');
    male(breite / 2, art, nur ?? (art === 'a' || strasse ? null : 'gdmfseb'));
    if (strasse) nahe(breite / 2, (x, y) => { if (this.feld[y][x] === art && strasse !== 'feld' | !this.bahn[y][x]) this.bahn[y][x] = strasse; });
  }

  // Gleis: Schotterbett, das frei bleibt, und eine Schranke, wo es eine Straße kreuzt
  gleise(text) {
    this.linie('e', 1.6, text);
    const roh = this.kurve(text), gleis = [roh[0]];
    for (const q of roh) if (abstand(q, gleis.at(-1)) > 20) gleis.push(q);
    this.karte.gleis = gleis;
    for (const q of gleis) this.merke(q.x, q.y, [-36, -36, 72, 72]);
    for (const l of this.karte.linien) {
      if (!l.strasse) continue;
      let best = null;
      const g = l.grenzen, nah = gleis.filter((q) => q.x > g[0] - 20 && q.x < g[2] + 20 && q.y > g[1] - 20 && q.y < g[3] + 20);
      for (let i = 1; i < l.punkte.length; i++) for (const q of nah) {
        if (Math.abs(q.x - l.punkte[i].x) > 60 || Math.abs(q.y - l.punkte[i].y) > 60) continue;
        const t = lot(q.x, q.y, l.punkte[i - 1], l.punkte[i]);
        if (t.d < 14 && (!best || t.d < best.d)) best = { ...t, w: Math.atan2(l.punkte[i].y - l.punkte[i - 1].y, l.punkte[i].x - l.punkte[i - 1].x) };
      }
      if (best) this.karte.schranken.push({ x: Math.round(best.x), y: Math.round(best.y), winkel: best.w, breite: l.breite * FELD });
    }
  }

  merke(x, y, s) {
    const r = { x0: x + s[0], y0: y + s[1], x1: x + s[0] + s[2], y1: y + s[1] + s[3] };
    for (let j = Math.floor(r.y0 / 96); j <= Math.floor(r.y1 / 96); j++) {
      for (let i = Math.floor(r.x0 / 96); i <= Math.floor(r.x1 / 96); i++) {
        const k = i + j * 1000;
        if (!this.raster.has(k)) this.raster.set(k, []);
        this.raster.get(k).push(r);
      }
    }
  }

  // Weltpixel
  // Grobes Gitter: Häuser und Orte im Umkreis von gut 8 Feldern
  eintragen(art, o) {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = Math.floor(o.x / 400) + i + (Math.floor(o.y / 400) + j) * 1000, g = this.gitter[art];
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(o);
    }
  }
  nahe(art, x, y) { return this.gitter[art].get(Math.floor(x / 400) + Math.floor(y / 400) * 1000) ?? []; }
  haus(g) { this.gebaeude.push(g); this.eintragen('haus', g); return g; }
  ort(id, name, x, y) { this.karte.orte[id] = { x, y, name }; this.eintragen('ort', this.karte.orte[id]); }

  setze(bild, x, y, mehr = {}) {
    const solide = stellflaeche(bild);
    const o = { bild, x: Math.round(x), y: Math.round(y), solide, ...mehr };
    this.karte.objekte.push(o);
    this.merke(x, y, solide ?? [-8, -8, 16, 8]);
    if (GEBAEUDE[bild]) this.haus({ bild, x: o.x, y: o.y, t: o.x + (TUERLAGE[bild] ?? 0), b: GEBAEUDE[bild][0] * FELD, o });
    return o;
  }

  // "bild x,y x,y; bild x,y"
  liste(text, pruefen = false) {
    for (const eintrag of text.split(';')) {
      const [bild, ...orte] = eintrag.trim().split(/\s+/);
      for (const o of orte) {
        const [a, b] = o.split(',').map(Number), x = this.px(a), y = this.py(b);
        if (!pruefen || this.platzFrei(bild, x, y, 0)) this.setze(bild, x, y);
      }
    }
  }

  // Geldautomaten: je Viertel einer am Gehweg, möglichst neben dem Eckladen, nie vor einer Tür
  automaten(text) {
    text.split(' ').forEach((id, i) => {
      const v = this.karte.viertel.find((q) => q.id === id), laden = Object.entries(this.karte.orte).find(([n, o]) => /^(eckladen|laden)/.test(n) && drinnen(v, o.x, o.y))?.[1];
      const m = laden ?? { x: v.x + v.b / 2, y: v.y + v.h / 2 };
      const passt = (x, y) => drinnen(v, x, y) && 'pktgeb'.includes(this.art(x, y)) && 'pkt'.includes(this.art(x, y + 26)) && this.platzFrei('automat', x, y, 3) && this.platzFrei('muelltonne', x, y + 28, 2)
        && !this.gebaeude.some((g) => Math.abs(g.t - x) < 64 && Math.abs(g.y - y) < 90) && !Object.values(this.karte.orte).some((o) => Math.hypot(o.x - x, o.y - y) < 90);
      for (let w = 90; w < 1500; w += 12) for (let k = 0; k < 48; k++) {
        const x = Math.round(m.x + Math.cos(k / 48 * 6.2832) * w), y = Math.round(m.y + Math.sin(k / 48 * 6.2832) * w);
        if (!passt(x, y)) continue;
        this.setze('automat', x, y);
        return this.ort(i ? `automat_${i + 1}` : 'automat', `Geldautomat ${v.name}`, x, y + 24);
      }
      throw new Error(`Kein Platz für einen Geldautomaten: ${id}`);
    });
  }

  // Bauplätze: ringsum muss jemand vorbeikommen, deshalb größere Sperrfläche
  plaetze(text) {
    for (const e of text.trim().split(/\s+/)) {
      const [id, x, y, b = 5, h = 4] = e.split(',').map((w, i) => (i ? Number(w) : w));
      const px = this.px(x), py = this.py(y);
      this.karte.bauplaetze.push({ id, x: px, y: py, viertel: this.karte.viertel.find((v) => drinnen(v, px, py)).id, felder: [b, h] });
      const s = hausflaeche([b, h]);
      this.merke(px, py, [s[0] - 46, s[1] - 46, s[2] + 92, s[3] + 92]);
      this.haus({ bild: 'bauplatz', x: px, y: py, t: px, b: b * FELD });
    }
  }

  // Äcker sind begehbar, bleiben aber frei von Bäumen und Kram
  aecker(text, groesse) {
    for (const e of text.trim().split(/\s+/)) {
      const [id, x, y] = e.split(',').map((w, i) => (i ? Number(w) : w)), [b, h] = groesse, px = this.px(x), py = this.py(y);
      this.karte.felder.push({ id, x: px, y: py, viertel: this.karte.viertel.find((v) => drinnen(v, px, py - 1)).id, felder: groesse });
      this.merke(px, py, [-b * 24 - 14, -h * FELD - 14, b * FELD + 28, h * FELD + 28]);
    }
  }

  platzFrei(bild, x, y, luft = 6) {
    const { breite, hoehe } = this.karte;
    if (x < 6 || y < 10 || x > breite * FELD - 6 || y > hoehe * FELD - 2) return false;
    const s = stellflaeche(bild) ?? [-8, -8, 16, 8];
    const a = [x + s[0] - luft, y + s[1] - luft, x + s[0] + s[2] + luft, y + s[1] + s[3] + luft];
    if (stellflaeche(bild)) {
      for (const [i, j] of [[0, 1], [2, 1], [0, 3], [2, 3]]) if (this.bahn[Math.floor(a[j] / FELD)]?.[Math.floor(a[i] / FELD)]) return false;
    }
    for (let j = Math.floor(a[1] / 96); j <= Math.floor(a[3] / 96); j++) {
      for (let i = Math.floor(a[0] / 96); i <= Math.floor(a[2] / 96); i++) {
        for (const r of this.raster.get(i + j * 1000) ?? []) {
          if (a[0] < r.x1 && a[2] > r.x0 && a[1] < r.y1 && a[3] > r.y0) return false;
        }
      }
    }
    return !this.nahe('ort', x, y).some((o) => Math.hypot(o.x - x, o.y - y) < 66)
      && !this.nahe('haus', x, y).some((g) => (Math.abs(g.t - x) < 44 && y > g.y - 4 && y < g.y + 90) || (a[0] < g.t + 16 && a[2] > g.t - 16 && a[1] < g.y + 44 && a[3] > g.y + 2));
  }

  // Hohes direkt vor einer Fassade würde sie verdecken
  vorFassade(x, y) {
    return this.karte.felder.some((p) => Math.abs(p.x - x) < p.felder[0] * 24 + 30 && y > p.y - 10 && y < p.y + 84)
      || this.nahe('haus', x, y).some((g) => Math.abs(g.x - x) < g.b / 2 + 12 && y > g.y && y < g.y + 150);
  }
  verdecktOrt(x, y) { return this.nahe('ort', x, y).some((o) => Math.abs(o.x - x) < 70 && y > o.y && y < o.y + 150); }

  tuerwege(art = 'k') {
    for (const g of this.gebaeude) {
      if (g.bild === 'bauplatz') continue;
      const x = g.t / FELD - this.ox, y = g.y / FELD - this.oy;
      let n = 0;
      while (n < 5 && 'gdse'.includes(this.art(g.t, g.y + (0.3 + n) * FELD))) n++;
      if (n && n < 5) this.linie(art, 1.15, `${x},${y - 0.3} ${x + 0.12},${y + n / 2} ${x},${y + n + 0.4}`);
    }
  }

  // Wohngrundstücke: Weg zur Tür, Einfahrt mit Wagen, Zaun zum Gehweg, Briefkasten, Kram auf dem Rasen
  grundstuecke(passt, kram) {
    for (const g of this.gebaeude.filter((g) => g.bild !== 'bauplatz' && passt(g))) {
      const rasen = (x, y) => 'gd'.includes(this.art(x, y));
      // Neben der Tür messen, dort liegt schon der Weg
      let tief = 0;
      while (tief < 5 * FELD && rasen(g.x + 50, g.y + 12 + tief)) tief += 6;
      if (tief < 50 || !'pk'.includes(this.art(g.x + 50, g.y + 12 + tief))) continue;
      const rand = g.y + 12 + tief - 6, halb = g.b / 2, x0 = g.x - halb - 34, x1 = g.x + halb + 34;
      let auf = null;
      for (const seite of this.zufall() < 0.5 ? [1, -1] : [-1, 1]) {
        const x = g.x + seite * (halb + 40), frei = [];
        for (let y = g.y - 60; y < rand; y += 24) for (const k of [-34, 0, 34]) frei.push(rasen(x + k, y) && this.platzFrei('blumen', x + k, y, 1));
        if (frei.every(Boolean)) { auf = { x, seite }; break; }
      }
      if (auf) {
        const f = (q, o) => (q / FELD - o).toFixed(3);
        this.linie('k', 1.5, `${f(auf.x, this.ox)},${f(g.y - 40, this.oy)} ${f(auf.x, this.ox)},${f(rand + 10, this.oy)}`);
        this.karte.einfahrten.push({ x: Math.round(auf.x), y: Math.round(rand + 6) });
        if (this.zufall() < 0.75 && tief > 88) this.setze('auto_v', auf.x, g.y + 44); else this.merke(auf.x, g.y, [-36, -60, 72, tief + 80]);
      }
      if (this.zufall() < 0.85) {
        const zaun = auswahl(['zaun_brett', 'zaun_draht', 'zaun_stein', 'zaun_draht', 'zaun_brett'], this.zufall());
        for (let x = x0 + 24; x <= x1 - 20; x += 48) {
          if (Math.abs(x - g.x) < 54 || (auf && Math.abs(x - auf.x) < 62) || ![-20, 0, 20].every((k) => rasen(x + k, rand - 4))) continue;
          if (this.platzFrei(zaun, x, rand, -3)) this.setze(zaun, x, rand);
        }
      }
      if (this.platzFrei('briefkasten', g.x + 46, rand - 12, 0)) this.setze('briefkasten', g.x + 46, rand - 12);
      for (let n = 0, v = 0; n < 4 && v < 14; v++) {
        const bild = auswahl(kram, this.zufall()), x = x0 + 24 + this.zufall() * (x1 - x0 - 48), y = g.y + 26 + this.zufall() * Math.max(6, tief - 66);
        if (Math.abs(x - g.x) > 50 && this.platzFrei(bild, x, y, 12) && rasen(x, y)) { this.setze(bild, x, y); n++; }
      }
    }
  }

  // Reihen an der Straße entlang: ruft setze(x, y, weit) auf, das den Abstand zum nächsten Versuch nennt
  entlang(s, seite, ab, start, setze) {
    let weit = 0, naechster = start;
    for (let i = 1; i < s.punkte.length; i++) {
      const a = s.punkte[i - 1], b = s.punkte[i], l = abstand(a, b) || 1;
      weit += l / FELD;
      if (weit >= naechster) naechster = weit + setze(b.x - ((b.y - a.y) / l) * ab * seite, b.y + ((b.x - a.x) / l) * ab * seite);
    }
  }

  // Verdeckt etwas dieser Höhe hier eine Tür? Bei Bahnhöfen und Zuhause zählt die ganze Front
  vorEingang(x, y, hoch, halb = 8) {
    return this.nahe('haus', x, y).some((g) => {
      const front = /bahnhof|^versteck/.test(g.bild) ? g.b / 2 + 40 : /laden|sender/.test(g.bild) ? g.b / 2 + 30 : 46;
      return g.bild !== 'bauplatz' && Math.abs((front > 46 ? g.x : g.t) - x) < front + halb && y > g.y - 2 && y < g.y + hoch + 24;
    });
  }

  // Strommasten an einer Straßenseite; zwischen Nachbarn hängen Leitungen
  masten(strassen, schritt = 13) {
    for (const s of strassen) {
      let reihe = [];
      const fertig = () => { if (reihe.length > 1) this.karte.leitungen.push(reihe); reihe = []; };
      this.entlang(s, 1, (s.breite / 2 + 1) * FELD - 9, 1.6, (x, y) => {
        if (!'pgdb'.includes(this.art(x, y)) || !this.platzFrei('strommast', x, y, 4) || this.vorEingang(x, y, 166)) return 0.5;
        this.setze('strommast', x, y);
        if (reihe.length && abstand(reihe.at(-1), { x, y }) > 18 * FELD) fertig();
        reihe.push({ x: Math.round(x), y: Math.round(y) });
        return schritt;
      });
      fertig();
    }
  }

  palmenreihe(strassen, schritt = 6.2) {
    const { versteck } = this.karte.orte;
    // Der Stamm ist gut fünf Felder hoch und darf keine Fassade und keinen Eingang verdecken
    for (const s of strassen) for (const w of [1, -1]) this.entlang(s, w, (s.breite / 2 + 1) * FELD - 10, 1.8, (x, y) => {
      if (this.art(x, y) !== 'p' || !this.platzFrei('palme_hoch', x, y, 4) || abstand(versteck, { x, y }) < 420 || this.nahe('haus', x, y).some((g) => Math.abs(g.x - x) < g.b / 2 + 50 && y > g.y - 120 && y < g.y + 270)) return 0.6;
      this.setze('palme_hoch', x, y);
      return schritt;
    });
  }

  ampelnSetzen(kreuzungen) {
    kreuzungen.forEach((k, i) => {
      this.karte.ampeln.push({ x: Math.round(k.x), y: Math.round(k.y), versatz: (i * 5) % 16 });
      for (const [sx, sy] of [[1, -1], [-1, 1]]) {
        const x = k.x + sx * 100, y = k.y + sy * 100 + 6;
        if (this.platzFrei('ampel', x, y, 0)) this.setze('ampel', x, y, { ampel: i });
      }
    });
  }

  strassenmoebel({ autos = 0.5, laternen = 9.5, baeume = [null] }) {
    for (const s of this.karte.linien.filter((l) => l.art === 'a')) {
      const rand = (s.breite / 2) * FELD, eigene = this.karte.kreuzungen.filter((k) => k.x > s.grenzen[0] - 300 && k.x < s.grenzen[2] + 300 && k.y > s.grenzen[1] - 300 && k.y < s.grenzen[3] + 300);
      let weit = 0, naechsteLaterne = 3, naechsterBaum = Infinity, naechstesAuto = 4;
      for (let i = 1; i < s.punkte.length; i++) {
        const a = s.punkte[i - 1], b = s.punkte[i], l = abstand(a, b) || 1;
        const nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l;
        weit += l / FELD;
        const nah = Math.min(99, ...eigene.map((k) => abstand(k, b) / FELD));
        if (weit > naechsteLaterne) {
          // Immer gegenüber den Strommasten; ist kein Platz, gleich dahinter noch einmal
          const x = b.x - nx * (rand + 38), y = b.y - ny * (rand + 38);
          if (!'pgd'.includes(this.art(x, y)) || !this.platzFrei('laterne', x, y, 2) || this.vorEingang(x, y, 138)) { naechsteLaterne = weit + 0.8; continue; }
          this.setze('laterne', x, y);
          naechsteLaterne = weit + laternen * (s.gehweg ? 1 : 2);
          naechsterBaum = weit + laternen / 2;
        }
        if (s.gehweg && weit > naechsterBaum) {
          naechsterBaum = Infinity;
          for (const w of [1, -1]) {
            const x = b.x + nx * w * (rand + 40), y = b.y + ny * w * (rand + 40);
            const bild = auswahl(baeume, this.zufall());
            if (bild && nah > 3.4 && this.art(x, y) === 'p' && this.platzFrei(bild, x, y, 4) && !this.vorFassade(x, y) && !this.verdecktOrt(x, y)) this.setze(bild, x, y);
          }
        }
        if (s.gehweg && weit > naechstesAuto) {
          // Geparkt wird in Buchten neben der Fahrbahn, die Spuren bleiben für den Verkehr frei
          const quer = Math.abs(b.x - a.x) > Math.abs(b.y - a.y) * 4, laengs = Math.abs(b.y - a.y) > Math.abs(b.x - a.x) * 6;
          const w = this.zufall() < 0.5 ? 1 : -1;
          const bild = quer ? auswahl(['auto_a', 'auto_b', 'auto_c'], this.zufall()) : 'auto_v';
          const mx = b.x + nx * w * (rand + 22), my = b.y + ny * w * (rand + 22), x = mx, y = my + (quer ? 21 : 42);
          const daneben = [-1, 0, 1].every((k) => {
            const px = b.x + nx * w * (rand + 72) + (quer ? k * 48 : 0), py = b.y + ny * w * (rand + 72) + (quer ? 0 : k * 48);
            return 'gkteb'.includes(this.art(px, py)) && this.platzFrei('blumen', px, py, 8);
          });
          if ((quer || laengs) && nah > 4 && daneben && this.zufall() < autos && this.platzFrei(bild, x, y, 6)) {
            this.setze(bild, x, y);
            this.karte.buchten.push({ x: Math.round(mx), y: Math.round(my), quer });
          }
          naechstesAuto = weit + 2.8 + this.zufall() * 3;
        }
      }
    }
  }

  vorgaerten(wahl) {
    for (const g of this.gebaeude) {
      if (g.bild === 'bauplatz') continue;
      const w = wahl(g);
      for (const s of [-1, 1]) {
        for (const ab of [18, 52, 86]) {
          if (ab > g.b / 2 - 40) continue;
          const bild = auswahl(w, this.zufall());
          const x = g.x + s * (g.b / 2 - ab), y = g.y + 14 + this.zufall() * 5;
          if (bild && !'awqr'.includes(this.art(x, y)) && this.platzFrei(bild, x, y, 0)) this.setze(bild, x, y);
        }
      }
    }
  }

  // Deterministisches Streuen: regel(x, y, feld, n) nennt ein Bild oder null
  streue(schritt, abstandWeg, regel) {
    const { breite, hoehe } = this.karte, w = abstandWeg * FELD;
    for (let y = schritt / 2; y < hoehe; y += schritt) {
      for (let x = schritt / 2; x < breite; x += schritt) {
        const fx = x + (this.zufall() - 0.5) * schritt * 0.95, fy = y + (this.zufall() - 0.5) * schritt * 0.95;
        const px = fx * FELD, py = fy * FELD;
        const bild = regel(fx - this.ox, fy - this.oy, this.art(px, py), this.zufall());
        if (!bild) continue;
        const hoch = /^(baum|palme)/.test(bild);
        if (w && ('kpaehwtq'.includes(this.art(px + w, py)) || 'kpaehwtq'.includes(this.art(px - w, py)) || 'kpaehwtq'.includes(this.art(px, py + w)) || 'kpaehwtq'.includes(this.art(px, py - w)))) continue;
        if (hoch && (this.vorFassade(px, py) || this.verdecktOrt(px, py))) continue;
        if (this.platzFrei(bild, px, py, hoch ? 26 : stellflaeche(bild) ? 18 : 5)) this.setze(bild, px, py);
      }
    }
  }

  // Aus den Kurven wird ein Netz: Knoten an jeder Kreuzung und etwa alle zwei Felder dazwischen
  strassennetz() {
    const { karte } = this, wege = karte.linien.filter((l) => l.strasse), kreuz = [];
    wege.forEach((a, i) => wege.slice(i + 1).forEach((b) => {
      if (a.grenzen[0] > b.grenzen[2] + FELD || b.grenzen[0] > a.grenzen[2] + FELD || a.grenzen[1] > b.grenzen[3] + FELD || b.grenzen[1] > a.grenzen[3] + FELD) return;
      const treffer = [];
      for (const [u, v] of [[a, b], [b, a]]) {
        for (const p of u.punkte) {
          if (Math.min(...v.grenzen.map((g, i) => (i < 2 ? (i ? p.y : p.x) - g : g - (i > 2 ? p.y : p.x)))) < -FELD) continue;
          for (let j = 1; j < v.punkte.length; j++) {
            const weit = Math.max(Math.abs(v.punkte[j].x - p.x), Math.abs(v.punkte[j].y - p.y));
            if (weit > 80) { j += Math.floor((weit - 80) / 34); continue; }
            const l = lot(p.x, p.y, v.punkte[j - 1], v.punkte[j]);
            if (l.d < 0.6 * FELD) treffer.push(l);
          }
        }
      }
      treffer.sort((p, q) => p.d - q.d).forEach((t) => {
        const da = kreuz.find((k) => abstand(k, t) < 4 * FELD);
        if (da) { da.wege.add(a); da.wege.add(b); } else kreuz.push({ x: t.x, y: t.y, wege: new Set([a, b]) });
      });
    }));
    const knoten = kreuz.map((k, i) => ({ id: `k${i}`, x: Math.round(k.x), y: Math.round(k.y) })), kanten = [];
    const nach = new Map(knoten.map((k) => [k.id, k]));
    const innen = (p) => p.x >= 0 && p.y >= 0 && p.x <= karte.breite * FELD && p.y <= karte.hoehe * FELD;
    for (const w of wege) {
      const halt = [], nah = kreuz.map(() => ({ d: Infinity, s: 0 })), eigene = kreuz.map((k, j) => ({ k, n: nah[j] })).filter((e) => e.k.wege.has(w));
      let s = 0;
      w.punkte.forEach((p, i) => {
        if (i) {
          const v = w.punkte[i - 1], l = abstand(v, p);
          for (const { k, n } of eigene) if (Math.abs(k.x - p.x) < 100 && Math.abs(k.y - p.y) < 100) { const q = lot(k.x, k.y, v, p); if (q.d < n.d) { n.d = q.d; n.s = s + q.t * l; } }
          s += l;
        }
        halt.push({ s, p });
      });
      const fest = nah.map((n, j) => ({ ...n, id: `k${j}`, dabei: kreuz[j].wege.has(w) })).filter((n) => n.dabei && n.d < FELD);
      const reihe = fest.map((n) => ({ s: n.s, id: n.id }));
      let letzte = -Infinity;
      for (const { s: q, p } of halt) {
        if (!innen(p) || q - letzte < 1.9 * FELD || fest.some((n) => Math.abs(n.s - q) < 1.2 * FELD)) continue;
        letzte = q;
        const id = `s${knoten.length}`;
        const k = { id, x: Math.round(p.x), y: Math.round(p.y) };
        knoten.push(k); nach.set(id, k);
        reihe.push({ s: q, id });
      }
      reihe.sort((a, b) => a.s - b.s);
      for (let i = 1; i < reihe.length; i++) {
        const a = nach.get(reihe[i - 1].id), b = nach.get(reihe[i].id);
        const v = karte.viertel.find((q) => drinnen(q, (a.x + b.x) / 2, (a.y + b.y) / 2));
        kanten.push({ von: a.id, nach: b.id, viertel: v.id, art: w.strasse, limit: STRASSENARTEN[w.strasse].limit });
      }
    }
    karte.strassen = { knoten, kanten };
    // arme: Zwei Straßen, die nur ineinander übergehen, sind keine Kreuzung
    const arme = (k, w) => [w.punkte[0], w.punkte.at(-1)].reduce((n, e) => n - (abstand(e, k) < 1.5 * FELD ? 1 : 0), 2);
    karte.kreuzungen = kreuz.map((k) => ({ x: k.x, y: k.y, arten: [...k.wege].map((w) => w.strasse), arme: [...k.wege].reduce((n, w) => n + arme(k, w), 0) }));
  }

  fertig() {
    const hoehe = { palme_hoch: 255, baum_gross: 230, palme_a: 152, baum_b: 120, baum_a: 140, palme_b: 108, banane: 94, yucca: 62, kaktus: 78, busch_a: 40, busch_b: 42, laterne: 138 };
    this.karte.objekte = this.karte.objekte.filter((o) => !hoehe[o.bild] || !this.nahe('haus', o.x, o.y).some((g) => g.bild !== 'bauplatz' && Math.abs(g.t - o.x) < (/^busch|banane|palme_a|baum/.test(o.bild) ? 48 : 34) && o.y > g.y - 6 && o.y < g.y + hoehe[o.bild]));
    this.karte.boden = this.feld.map((z) => z.join(''));
    this.karte.unterlage = this.feld.map((z, y) => z.map((c, x) => this.unter[y][x] ?? c).join(''));
    this.karte.fahrbahn = this.bahn;
    this.karte.objekte.sort((a, b) => a.y - b.y || a.x - b.x);
    return this.karte;
  }

  // Bei Überschneidung gilt das zuerst genannte Viertel
  viertel(text) {
    for (const z of text.trim().split('\n')) {
      const [id, name, x, y, b, h, wohlstand, rivale] = z.trim().split('|');
      this.karte.viertel.push({ id, name, x: this.px(+x), y: this.py(+y), b: b * FELD, h: h * FELD, wohlstand: +wohlstand, rivale: rivale || null });
    }
  }

  orte(text) {
    for (const z of text.trim().split('\n')) {
      const [id, name, x, y] = z.trim().split('|');
      this.ort(id, name, this.px(+x), this.py(+y));
    }
  }

  // Liefert reihum die Häuser, die ein Viertel prägen; r bleibt ein Reihenhaus
  hausart(x, y) {
    const id = this.karte.viertel.find((v) => drinnen(v, this.px(x), this.py(y)))?.id, wahl = this.plan.charakter[id] ?? 'acgi';
    return () => wahl[(this.dran[id] = (this.dran[id] ?? -1) + 1) % wahl.length];
  }

  // Häuserzeile "y x0 x1 vorgarten | bild bild=ort #platz _": verteilt die Häuser zwischen x0 und x1 und rückt sie an die Straße oder den Weg davor.
  // a bis i Häuser, r Reihenhaus oder das Haus, das zum Viertel passt, V W X Villen, A B C D Wohnblöcke, T U Hochhäuser, x y Hütten, # Bauplatz, _ Lücke
  reihen(text) {
    const { karte } = this, weg = (x, y) => 'pkta'.includes(this.art(this.px(x), this.py(y)));
    for (const z of zeilen(text)) {
      const [masse, inhalt] = z.split('|'), [y0, x0, x1, vor] = masse.trim().split(/\s+/).map(Number);
      const art = this.hausart((x0 + x1) / 2, y0 - 1);
      const liste = inhalt.trim().split(/\s+/).map((w, i) => {
        const [roh, name] = w.split('='), kurz = roh === 'r' ? art() : roh, bild = KURZ[kurz] ?? (/^[a-i]$/.test(kurz) ? `haus_${kurz}` : kurz === 'r' ? (i % 2 ? 'reihenhaus_a' : 'reihenhaus_b') : kurz);
        const platz = bild[0] === '#', groesse = platz ? [5, 4] : kurz === '_' ? [2.5, 0] : GEBAEUDE[bild];
        if (!groesse) throw new Error(`Unbekanntes Haus ${kurz} in ${z}`);
        return { bild, name, platz, luecke: kurz === '_', b: groesse[0], h: groesse[1], dicht: kurz === 'r' };
      });
      let da = liste, plan = null;
      const streuung = liste.map(() => 0.4 + this.zufall() * 1.2);
      const versuch = (weite) => {
        const setzen = [];
        let x = x0;
        for (const [i, e] of da.entries()) {
          const vorher = da[i - 1];
          x += i ? (e.dicht && vorher.dicht ? 0 : (e.platz || vorher.platz ? 1.1 : 0.55) + weite * streuung[i]) : weite * streuung[0] * 0.5;
          if (e.luecke) { x += e.b; continue; }
          let y = null;
          for (; x + e.b <= x1 + 0.01; x += 0.25) if ((y = this.baugrund(x + e.b / 2, y0, e, vor, weg)) !== null) break;
          if (x + e.b > x1 + 0.01) return null;
          setzen.push({ ...e, x: x + e.b / 2, y });
          x += e.b;
        }
        return setzen;
      };
      // Passt nicht alles, fällt zuerst weg, was keinen Namen hat
      da = da.filter((e) => {
        if (e.luecke) return true;
        for (let x = x0; x + e.b <= x1; x += 0.25) if (this.baugrund(x + e.b / 2, y0, e, vor, weg) !== null) return true;
        if (e.name || e.platz) (karte.mangel ??= []).push(`${e.name ?? e.bild} zu groß in ${z}`);
        return false;
      });
      while (!plan && da.length) {
        const frei = x1 - x0 - da.reduce((n, e) => n + e.b, 0);
        for (let k = 1; !plan && k >= 0; k -= 0.12) plan = versuch(Math.max(0, frei / da.length - 0.8) * k);
        if (plan) break;
        const weg = da.findLast((e) => !e.name && !e.platz) ?? da.at(-1);
        if (weg.name || weg.platz) (karte.mangel ??= []).push(`${weg.name ?? weg.bild} in ${z}`);
        da = da.filter((e) => e !== weg);
      }
      plan ??= [];
      for (const e of plan) {
        const x = Math.round(e.x * 24) / 24, y = Math.round(e.y * 24) / 24;
        if (e.platz) this.plaetze(`${e.bild.slice(1)},${x},${y}`);
        else {
          this.setze(e.bild, this.px(x), this.py(y));
          const g = this.gebaeude.at(-1);
          if (/^zuhause/.test(e.name ?? '')) g.zuhause = e.name; else if (e.name) this.ort(e.name, this.plan.namen[e.name]?.[0] ?? e.name, g.t, g.y + 34);
        }
      }
    }
  }

  // Baulücken füllen: Haus, Reihenhaus oder Hütte, was gerade passt
  verdichte(text, viertel) {
    for (const z of zeilen(text)) {
      const [y0, x0, x1, vor] = z.split('|')[0].trim().split(/\s+/).map(Number);
      const hier = this.karte.viertel.find((v) => drinnen(v, this.px((x0 + x1) / 2), this.py(y0 - 1)));
      if (!viertel.includes(hier.id)) continue;
      const wahl = this.plan.charakter[hier.id] ?? 'acgi', haeuser = wahl.match(/[a-i]/g) ?? ['a'];
      const arten = ['haus', ...(wahl.includes('r') ? ['reihenhaus_a'] : []), 'huette_b'].map((b) => [b, ...(GEBAEUDE[b] ?? [4, 3])]);
      for (let x = x0; x < x1; x += 0.5) for (const [art, b, h] of arten) {
        if (x + b > x1 || this.zufall() < 0.3) continue;
        const y = this.baugrund(x + b / 2, y0, { b: b + 0.5, h, platz: false }, vor, (i, j) => 'pkta'.includes(this.art(this.px(i), this.py(j))));
        if (y === null || !'gd'.includes(this.art(this.px(x + b / 2), this.py(y - 1))) || !drinnen(hier, this.px(x + b / 2), this.py(y - h))) continue;
        this.setze(art === 'haus' ? `haus_${haeuser[Math.floor(this.zufall() * haeuser.length)]}` : art, this.px(Math.round((x + b / 2) * 24) / 24), this.py(Math.round(y * 24) / 24));
        x += b;
        break;
      }
    }
  }

  // Unterkante für ein Haus an dieser Stelle oder null, wenn hier keines stehen kann
  baugrund(x, y, { b, h, platz }, vor, weg) {
    let kante = Infinity;
    for (const dx of [-b * 0.4, 0, b * 0.4]) {
      let t = y;
      while (weg(x + dx, t) && t > y - 6) t -= 0.125;
      while (!weg(x + dx, t) && t < y + 9) t += 0.125;
      if (t >= y + 9) return null;
      kante = Math.min(kante, t);
    }
    const unten = kante - vor, rand = 0.35;
    for (let j = unten - h - 0.2; j <= unten; j += 0.5) for (let i = x - b / 2 - rand; i <= x + b / 2 + rand; i += 0.5) if (!'gdsbemt'.includes(this.art(this.px(i), this.py(j)))) return null;
    const s = hausflaeche([b, h]), px = this.px(x), py = this.py(unten), l = platz ? 40 : 4;
    for (let j = Math.floor((py + s[1] - l) / 96); j <= Math.floor((py + s[1] + s[3] + l) / 96); j++) for (let i = Math.floor((px + s[0] - l) / 96); i <= Math.floor((px + s[0] + s[2] + l) / 96); i++) {
      for (const r of this.raster.get(i + j * 1000) ?? []) if (px + s[0] - l < r.x1 && px + s[0] + s[2] + l > r.x0 && py + s[1] - l < r.y1 && py + s[1] + s[3] + l > r.y0) return null;
    }
    return unten;
  }

  // Bucht am Bordstein in der Nähe einer Haustür
  parkplatz(g) {
    let beste = null;
    for (const l of this.karte.linien) {
      if (l.art !== 'a' || !l.gehweg || g.x < l.grenzen[0] - 900 || g.x > l.grenzen[2] + 900 || g.y < l.grenzen[1] - 900 || g.y > l.grenzen[3] + 900) continue;
      for (let i = 1; i < l.punkte.length; i++) {
        const a = l.punkte[i - 1], b = l.punkte[i], d = Math.hypot(b.x - g.x, b.y - g.y - 100);
        if (d > 900) { i += Math.floor((d - 900) / 34); continue; }
        if (beste && d >= beste.d) continue;
        const n = abstand(a, b) || 1, nx = -(b.y - a.y) / n, ny = (b.x - a.x) / n, quer = Math.abs(ny) > 0.96;
        if (!quer && Math.abs(nx) < 0.98) continue;
        if (this.karte.kreuzungen.some((k) => abstand(k, b) < 230)) continue;
        for (const w of [1, -1]) {
          const x = b.x + nx * w * (l.breite * 24 + 22), y = b.y + ny * w * (l.breite * 24 + 22), weit = Math.hypot(x - g.x, y - g.y - 60);
          if (beste && weit >= beste.d) continue;
          if (this.art(x, y) === 'p' && this.platzFrei('blumen', x, y, quer ? 40 : 30) && !this.karte.buchten.some((q) => abstand(q, { x, y }) < 130)) beste = { d: weit, x: Math.round(x), y: Math.round(y), quer };
        }
      }
    }
    if (!beste) return null;
    this.karte.buchten.push({ x: beste.x, y: beste.y, quer: beste.quer });
    this.merke(beste.x, beste.y, beste.quer ? [-62, -26, 124, 52] : [-26, -50, 52, 100]);
    return { x: beste.x, y: beste.y };
  }

  // Zuhause der Spieler und Häuser, die man kaufen kann, je Viertel verteilt
  wohnungsmarkt() {
    const { karte } = this, je = new Map(), hoch = [];
    for (const g of this.gebaeude) {
      if (g.bild === 'bauplatz' || !WOHNHAUS.test(g.bild)) continue;
      const v = karte.viertel.find((q) => drinnen(q, g.x, g.y - 30))?.id;
      if (g.zuhause) { g.o.zuhause = g.zuhause; g.o.parkplatz = this.parkplatz(g); } else if (!/^(wohnblock|hochhaus|versteck)/.test(g.bild)) { if (!je.has(v)) je.set(v, []); je.get(v).push(g); } else if (WOHNUNGEN[g.bild]) hoch.push([v, g]);
    }
    // Wo keine kleinen Häuser stehen, gibt es eine Wohnung im Hochhaus
    for (const [v, g] of hoch) if (!je.has(v)) je.set(v, [g]);
    for (const [v, liste] of je) {
      const n = Math.min(liste.length, Math.max(1, Math.min(5, Math.round(liste.length * 0.42))));
      for (let i = 0, da = 0; i < liste.length && da < n; i++) {
        const g = liste[(i * 3 + Math.floor(i / Math.ceil(liste.length / 3))) % liste.length], p = !g.o.kaeuflich && this.parkplatz(g);
        if (!p) continue;
        da++;
        const klasse = /^villa/.test(g.bild) ? 'villa' : /^huette/.test(g.bild) ? 'huette' : /^(reihen|wohn|hoch)/.test(g.bild) || this.plan.innen.includes(v) ? 'stadthaus' : 'haus';
        Object.assign(g.o, { kaeuflich: true, klasse, parkplatz: p });
      }
    }
  }

  // Bushaltestellen an den Hauptstraßen, wo keine ist auch an Nebenstraßen
  haltestellen() {
    const { karte } = this, liste = (karte.haltestellen = []);
    for (const [art, weit] of [['haupt', 21], ['neben', 26]]) for (const l of karte.linien) {
      if (l.strasse !== art || l.art !== 'a') continue;
      for (let i = 5; i < l.punkte.length - 5; i += 2) {
        const p = l.punkte[i], q = l.punkte[i + 1], v = karte.viertel.find((e) => drinnen(e, p.x, p.y));
        if (v.id === 'umland' || liste.some((h) => abstand(h, p) < weit * FELD) || karte.kreuzungen.some((k) => abstand(k, p) < 290)) continue;
        const w = Math.atan2(q.y - p.y, q.x - p.x), ab = (l.breite / 2 + 0.55) * FELD, x = Math.round(p.x - Math.sin(w) * ab), y = Math.round(p.y + Math.cos(w) * ab);
        if (this.art(x, y) !== 'p' || !'a'.includes(this.art(p.x, p.y))) continue;
        const nah = this.nahe('ort', x, y).filter((o) => abstand(o, { x, y }) < 420).sort((a, b) => abstand(a, { x, y }) - abstand(b, { x, y }))[0];
        liste.push({ id: `halt_${liste.length + 1}`, name: nah ? nah.name : `${v.name} ${liste.filter((h) => h.viertel === v.id).length + 1}`, viertel: v.id, x, y, w, spur: { x: Math.round(p.x - Math.sin(w) * 48), y: Math.round(p.y + Math.cos(w) * 48) } });
        const quer = Math.abs(Math.sin(w)) < 0.3 ? 1 : 0, hx = x, hy = y + (Math.cos(w) > 0 ? 24 : -10);
        if (quer && this.platzFrei('haltestelle', hx + 66, hy, 2) && !this.vorEingang(hx + 66, hy, 90, 50)) this.setze('haltestelle', hx + 66, hy);
        this.merke(x, y, [-20, -20, 40, 40]);
      }
    }
  }

  // Geländer, wo eine Straße waagrecht über Wasser führt
  bruecken() {
    const { karte } = this;
    karte.bruecken = [];
    for (const l of [...karte.linien, { art: 'a', breite: 1.2, punkte: karte.gleis, gleis: true }]) {
      if (l.art !== 'a') continue;
      let teil = null;
      const zu = () => {
        if (!teil) return;
        const [a, b] = [Math.floor(teil.x0 / FELD), Math.floor(teil.x1 / FELD)], ab = (l.breite / 2 + (l.gehweg ? 1 : 0.2)) * FELD;
        const o = Math.round(teil.y - ab), u = Math.round(teil.y + ab);
        if (!l.gleis) karte.bruecken.push({ x: a * FELD, y: o, b: (b - a + 1) * FELD, h: u - o });
        for (let i = a; i <= b; i++) {
          karte.objekte.push({ bild: 'bruecke_h_oben', x: i * FELD + 24, y: o + FELD, solide: null, flach: true });
          karte.objekte.push({ bild: (i - a) % 4 === 2 ? 'bruecke_h_pfeiler' : 'bruecke_h_unten', x: i * FELD + 24, y: u, solide: null });
        }
        this.merke(teil.x0, o, [-20, -20, teil.x1 - teil.x0 + 40, u - o + 40]);
        teil = null;
      };
      for (const p of l.punkte) {
        if ((l.gleis ? this.feld : this.unter)[Math.floor(p.y / FELD)]?.[Math.floor(p.x / FELD)] !== 'w') { zu(); continue; }
        teil ??= { x0: p.x, x1: p.x, y: p.y };
        teil.x0 = Math.min(teil.x0, p.x); teil.x1 = Math.max(teil.x1, p.x);
      }
      zu();
    }
  }

  gesperrt(text) {
    for (const z of text.trim().split('\n')) {
      const [grund, x0, y0, x1, y1] = z.trim().split('|');
      this.karte.sperrgebiete.push({ x: this.px(+x0), y: this.py(+y0), b: (x1 - x0) * FELD, h: (y1 - y0) * FELD, grund });
    }
  }
}

const KURZ = { V: 'villa', W: 'villa_b', X: 'villa_c', A: 'wohnblock_a', B: 'wohnblock_b', C: 'wohnblock_c', D: 'wohnblock_d', T: 'hochhaus_a', U: 'hochhaus_b', E: 'hochhaus_e', F: 'hochhaus_f', x: 'huette_a', y: 'huette_b', p: 'polizeiposten', G: 'buero_a', H: 'buero_b' };

// Eine Stadt als reine Daten. Alle Maße in Feldern, (0,0) ist die Ecke der Altstadtseite, das Meer liegt im Süden.
const PUERTO_BLANCO = {
  id: 'stadt', name: 'Puerto Blanco', breite: 232, hoehe: 190, ox: 72, oy: 104, saat: 1984,
  // id|Name|x|y|Breite|Höhe|Wohlstand|Bande. Die Grenzen liegen neben den Straßen, damit jede Straße ganz zu einem Viertel gehört
  viertel: `villen|Villenhügel|0|0|44.5|23.2|3|krone
    siedlung|Siedlung|44.5|0|48.9|23.2|1|
    altstadt|Altstadt|0|23.2|31.2|27.8|2|
    zentrum|Zentrum|31.2|23.2|31|27.8|3|
    markt|Marktviertel|62.2|23.2|31.2|21|2|vipern
    strand|Strand|0|51|31.2|35|3|krone
    hafen|Hafen|31.2|51|31|35|1|
    industrie|Industrie|62.2|44.2|31.2|41.8|1|vipern
    palmengrund|Palmengrund|-58|0|58|39|2|
    bucht|Yachtbucht|-58|39|58|47|3|krone
    golf|Golfhügel|-58|-44|51|44|3|krone
    park|Parkviertel|-7|-33|47|33|2|
    torres|Las Torres|40|-33|53.4|33|1|vipern
    campus|Universität|-7|-77|67|44|2|
    nordend|Nordend|-58|-93|51|49|1|vipern
    flughafen|Flughafen|92|-88|58|44|1|
    ostend|Ostend|93.4|-44|56.6|30|2|
    barrio|Barrio Esperanza|93.4|-14|56.6|37|1|vipern
    ostufer|Ostufer|93.4|23|56.6|29|2|krone
    ostkai|Ostkai|93.4|52|56.6|34|1|
    umland|Umland|-72|-104|232|190|1|`,
  // Welche Häuser ein Viertel prägen: Reihenhäuser stehen nur im Nordend, am Campus und am Ostufer
  charakter: { siedlung: 'dahi', altstadt: 'ecbg', palmengrund: 'aigch', bucht: 'hed', golf: 'dh', park: 'cegi', torres: 'BgAc', campus: 'rrbrrr', nordend: 'rrrfrr', ostend: 'bdhfi', barrio: 'xyxyg', ostufer: 'rrrerr', ostkai: 'xy' },
  automaten: 'siedlung palmengrund strand industrie park nordend torres campus barrio ostkai',
  innen: ['zentrum', 'altstadt', 'markt', 'ostufer', 'park', 'campus', 'hafen'],
  // Ort: Name und bei Lokalen die Klasse
  namen: {
    klub: ['', 'mittel'], klub_2: ['', 'mittel'], klub_3: ['', 'einfach'], klub_4: ['', 'nobel'], bar: ['', 'einfach'], bar_2: ['', 'mittel'], bar_3: ['Tres Reyes', 'mittel'], bar_4: ['', 'einfach'], bar_5: ['', 'einfach'],
    restaurant: ['', 'mittel'], restaurant_2: ['', 'nobel'], restaurant_3: ['', 'mittel'], restaurant_4: ['', 'einfach'], diner: ['', 'einfach'], diner_2: ['', 'einfach'], diner_3: ['', 'einfach'],
    restaurant_5: ['El Pescador', 'mittel'], restaurant_6: ['Club Náutico', 'nobel'], restaurant_7: ['Trattoria Vesuvio', 'mittel'], restaurant_8: ['Zum Goldenen Drachen', 'mittel'], restaurant_9: ['La Cocina', 'einfach'],
    klub_5: ['Studio Azul', 'nobel'], klub_6: ['Las Luces', 'mittel'], klub_7: ['Velvet Room', 'nobel'], klub_8: ['Purple Haze', 'einfach'],
    bar_6: ['Ankerbar', 'mittel'], bar_7: ['Zur Letzten Runde', 'einfach'], bar_8: ['Blue Note', 'mittel'], bar_9: ['El Toro', 'einfach'], bar_10: ['Hafenschänke', 'einfach'], bar_11: ['Studentenkeller', 'einfach'],
    diner_4: ['Campus Diner', 'einfach'], diner_5: ['Blockgrill', 'einfach'], diner_6: ['Terminal Snack', 'einfach'],
    eckladen_3: ['Eckladen Palmengrund'], eckladen_4: ['Eckladen an der Bucht'], eckladen_5: ['Eckladen am Park'], eckladen_6: ['Eckladen Las Torres'], eckladen_7: ['Eckladen Nordend'], eckladen_8: ['Eckladen Ostend'], eckladen_9: ['Eckladen Esperanza'], eckladen_10: ['Eckladen Ostufer'], eckladen_11: ['Eckladen Ostkai'], eckladen_12: ['Campusladen'],
    wache_2: ['Polizeiposten Palmengrund'], wache_3: ['Polizeiposten Las Torres'], wache_4: ['Polizeiposten Nordend'], wache_5: ['Polizeiposten Ostufer'], wache_6: ['Flughafenwache'],
    autohaus: ['Autohaus Reyes'], waffen_2: ['Jagd und Angeln'], universitaet: ['Universität'], bahnhof_2: ['Ostbahnhof'], terminal: ['Terminal'], stadion: ['Stadion Las Torres'], leuchtturm: ['Leuchtturm'], riesenrad: ['Riesenrad'], wasserturm: ['Wasserturm'], wasserturm_2: ['Alter Wasserturm'], denkmal: ['Gründerdenkmal'],
    tankstelle: ['Tankstelle West'], tankstelle_2: ['Tankstelle Ost'], werkstatt: ['Werkstatt Nordend'], werkstatt_2: ['Werkstatt Esperanza'], schule: ['Schule Siedlung'], schule_2: ['Schule Palmengrund'], schule_3: ['Schule Ostend'], kirche_2: ['Kapelle Esperanza'], hotel_2: ['Airport Hotel'],
  },
  orte: `versteck|Dein Zuhause|47|16
    laden|Eckladen|52.3|17.85
    eckladen_2|Eckladen Altstadt|12.4|39.5
    kontakt|Kontakt am Hafen|50.4|64.1
    kontakt_2|Kontakt am Brunnen|21.8|33.6
    kontakt_3|Kontakt unter den Palmen|-43.8|33.6
    kontakt_4|Kontakt am Yachtsteg|-13|62.4
    kontakt_5|Kontakt im Stadtpark|12|-24.6
    kontakt_6|Kontakt im Hinterhof|66|-9.6
    kontakt_7|Kontakt am Kiosk|-45|-66.6
    kontakt_8|Kontakt im Ostend|112|-18.6
    kontakt_9|Kontakt am Bolzplatz|118.4|10.6
    kontakt_10|Kontakt am Ostkai|116|72.6
    waffen|Waffenladen|80.4|28.2
    polizei|Polizeiwache|35|28.4
    rathaus|Rathaus|43.2|28.2
    boerse|Börse|52.6|28.3
    bank|Banco del Sol|55|39.15
    radio|Radio Puerto Blanco|40.1|39.1
    pirat|Piratensender|41.2|54.65
    kasino|Kasino Miramar|23.8|56.75
    kaserne|Kaserne|62.9|66.7
    flugplatz|Flugplatz|74.6|66.6
    bootssteg|Bootssteg|37|69
    bootssteg_2|Yachthafen|-30|67
    bootssteg_3|Pier Ost|124|77
    klub|Klub Flamingo|10.4|56.3
    restaurant|Restaurant La Perla|17.6|39.6
    bar|Bar El Faro|25|48.6
    diner|Rosie's Diner|80.2|39.4
    kino|Kino Odeon|57.2|48.7
    kirche|Kirche San Marco|14.5|28.2
    strand|Strand|11.6|65.6
    klub_2|Neon Palace|50.8|48.7
    klub_3|Kellerklub Ankerkette|50.6|56.9
    klub_4|Club Oro|2.6|5.1
    bar_2|Bar Central|43.94|39.2
    bar_4|Zum Feierabend|74.14|17.6
    bar_5|Tiki Kahuna|65.08|39.3
    restaurant_2|Villa Real|33.69|17.6
    restaurant_3|Casa Adela|19.7|48.6
    restaurant_4|Mercado del Mar|75.2|39.1
    diner_2|Sunny Side Diner|65.6|5.3
    diner_3|Rollfeld-Imbiss|86.82|65.1
    bahnhof|Bahnhof Central|39.4|48.45
    gueterbahnhof|Güterbahnhof|69.9|48.45
    leuchtturm|Leuchtturm|-52|66.7
    riesenrad|Riesenrad|-6.4|66.7
    maut|Mautstelle|-64|2
    wald|Tiefer Wald|20.8|-82.4
    sumpf|Sumpf|50.4|-83
    klippen|Klippen|-64.7|71
    huegel|Funkhügel|80|-66`,
  // Küste: x0,x1,y,Welle
  kueste: '-80,-57,79,1.2 -57,-47,68.6,1 -47,-12,64.6,0 -12,0,68.6,.9 0,31,68.6,1 31,60,65,0 60,87,74.3,0 87,102,76,.7 102,148,74.4,0 148,170,79,1.3',
  fluss: [[7, '61,-107 60,-98 60.4,-90 58,-78 64,-62 76,-50 88,-40 94,-28 95.4,-16 94.8,-4 94,8 94.4,20 95.6,34 95,46 94.4,58 95,68 97,80'], [9, '94.4,58 94.8,66 96,74 98,86']],
  boden: `m e 46.6,-84.6 8.6,6.4
    s r 0,62.4 31.5,80
    s r -58,63 -47,80
    s r -12,62.6 0,80
    f r -72,60 -57,86
    f r 148,66 160,86
    b r 31,50 60,65
    b r 60,43 88,75
    g r 39.6,51 42.6,53.6
    b r -47,57.6 -12,65
    b r 102,57 148,75
    b r 98,-82 150,-60`,
  wasser: `w e 13,-15.6 8,4.6
    w e 8,-88 8,3.4
    w e 43,-86 1.6,1.1
    w e 47.4,-88 1.8,1.1
    w e 44.6,-81.4 1.4,.9
    w e -46,-14 3,1.6
    w e -38,-7.6 2.2,1.3
    s e -50,-9.4 1.8,1
    s e -41.6,-18.6 1.6,.9
    s e -36.6,-13 1.4,.8
    e e 48,12.4 3,1.1`,
  // Art Breite [* Palmenallee] | Kurve
  strassen: `schnell 4 | -76,46.4 -69,40 -65,30 -64.2,20 -64,4 -64.6,-12 -64,-40 -65,-70 -60,-88 -46,-95 -10,-97 24,-96.6 40,-96 48,-96 56,-96 64,-96 72,-96 86,-95.6 134,-97 148,-91 153.6,-74 154,-40 153.4,0 154,20 156,34 164,44
    haupt 3.4 * | -64.2,20 -50,18.6 -32,20.6 -14,21.2 3,20.4 14,20.4 29,20.7 42,20.6 56,20.4 70,20.7 85.2,20.4 90,20.4 94,20.4 98,20.4 102,20.4 112,21.4 124,20.4 140,19.4 154,20
    haupt 3 | -55,43 -46,43 -30,41.4 -12,41.8 3.2,41.6 15,41.9 29,41.6 45,41.5 59,41.7 73,41.5 85,41.6
    haupt 3 | 102,40.6 113,40.6 124,40.7 138,40.6 146.6,40.6
    haupt 3 | 29,20.7 28.4,30 29,41.6 29.4,53 29.8,59.3
    haupt 3 * | 59.4,20.4 59.6,30 59.4,41.7
    haupt 3 | 45,41.5 45.4,53 45.2,59.2
    haupt 3 * | 14,59.3 30,59.3 45,59.2 60,59.1 76,59.4
    haupt 3 | 85.2,54.6 88,55 91,55 95,55 99,55 103,55 113,56.2 124,56 138,55.4 147,54.6
    haupt 3.4 | 42,20.6 41.8,14 42,8.1 42.4,0 42.2,-14 40.6,-29 38,-46.4 33,-62 31,-69 30,-80 30,-96.4
    haupt 3 | -30,41.4 -31,31 -32,20.6 -32.6,8 -30.4,-8 -31,-27.4 -34,-46 -32.6,-57 -33,-67.4 -33,-77.2 -33,-87 -31,-96
    haupt 3 | 124,67.4 124.2,56 124,40.7 124,20.4 126,5.6 122,-9.6 120.6,-25.4 121,-38 119,-56.6
    haupt 3 | -64,-27.4 -48,-28 -31,-27.4 -14,-29.6 4,-31 22,-31.2 40.6,-29 56,-27 72,-25 84,-24 89,-24 93,-24 97,-24 101,-24 120.6,-25.4 138,-25 154,-24
    haupt 3 * | 3.4,53 -10,53.4 -20,54.8 -29,55 -42,54.8 -54,53
    neben 3 | 3,20.4 2.8,14 5,9.8 12,8.1 28,8.5 42,8.1 58,8.5 74,8.2 82.6,9.4 85.4,13 85.2,20.4
    neben 3 | 3,20.4 2.6,30 3.2,41.6
    neben 3 | 85.2,20.4 85.6,30 85,41.6
    neben 3 * | 3.2,41.6 3.4,53 6.6,58.2 14,59.3
    neben 3 | 76,59.4 82.6,58.4 85.2,54.6 85,41.6
    neben 3 | 68.6,59.2 68.3,64 69.4,67.6 72.4,69 77.4,69 80.6,67 81,64 80.6,58.8
    neben 2.6 | -53,18.8 -54.6,12 -50,7.4 -40,6.6 -32.6,8 -20,8.8 -9,8 -3,10 2.8,14
    neben 2.6 | -53,18.8 -55,30 -55,43 -54,53
    neben 3 | -30,41.4 -29,48 -29,55
    neben 3 * | -31,-10.6 -20,-10 -10,-7 2,-4.6 14,-4.4 28,-4.6 42.4,-4.4 58,-4.8 72,-3.2 80.4,-3.4 83.2,-7 83.4,-13.6 84,-24
    neben 2.6 | 41.6,-16.4 52,-16.6 62,-15 74,-13.6 83.4,-13.6
    neben 2.6 | 61,-26.4 62,-15 61,-4.6
    neben 2.6 | 27.4,-31 26.6,-18 28,-4.6
    neben 3 | -31.4,-39 -20,-41 -12.6,-38.6 -9.6,-34.6 -9,-30.2
    neben 3 | -34,-46 -20,-46.6 -2,-47.6 18,-47 38,-46.4 50,-45 55.6,-39 56,-27
    neben 2.6 | -55,-46 -44,-46.6 -34,-46
    neben 2.6 | -55,-46 -55.6,-57 -56,-67 -56,-77.4 -54,-86.8 -44,-87.4 -33,-87 -20,-87.4 -11,-86 -9,-77 -9.4,-67 -10,-57 -13,-46.8
    neben 2.6 | -55.6,-57 -44,-57.8 -32.6,-57 -20,-57.4 -10,-57
    neben 2.6 | -56,-67 -44,-66.8 -33,-67.4 -20,-67.6 -9.4,-67
    neben 2.6 | -56,-77.4 -44,-77.6 -33,-77.2 -20,-77 -9,-77
    neben 3 | 154,-57 140,-56 119,-56.6 108,-56.4 101.6,-51 101,-38 101,-24 102.6,-8 102.4,6 102,20.4 102,31.8 102,40.6 103,55 103.6,63 107,67.2 124,67.4 140,67.4 145.6,64 147,54.6 146.6,40.6 146,31.6 146,19.4 146.4,5 146,-10 145,-25 146,-38 144,-47 140,-56
    neben 3 | 101,-37 110,-38.6 121,-38 134,-36.6 146,-38
    neben 3 | 102.6,-9.4 112,-9.4 122,-9.6 134,-11.4 146,-10
    neben 2.6 | 102.4,5 112,5 126,5.6 136,4 146.4,4.6
    neben 3 * | 102,31.8 112,31.8 124,31.8 136,31.6 146,31.6
    neben 2.6 | -10,-57 0,-57.6 14,-58.6 26,-58.4 34.2,-58
    neben 2.6 | -9.4,-67 4,-68 18,-68.8 31,-69
    feld 2 | 30,-84 24,-80.4 14,-80 2,-82 -11,-86
    feld 2 | 31.2,-68 40,-68.4 50,-70.4 54,-77 51,-86 48,-96
    feld 2 | 101,-46 92,-51 82,-58 76,-68 80,-80 84,-95.6
    feld 2 | -54,53 -60,57 -63,64 -64.6,70
    feld 2 | 145.6,64 152,65 156,70 152.6,75`,
  gleis: '57,62.6 50,62.6 40,62.6 36.4,62.2 33.9,60.6 33.2,57.6 33.2,54.6 33.9,51.6 36.4,49.9 40,49.6 60,49.6 80,49.6 100,49.6 130,49.6 162,49.6',
  // Plätze, Höfe, Stege und Becken über den Straßen
  plaetze: `r r 60,71 87,74
    r r 97,-80 150,-76
    b r 104,-76 148,-59.5 g
    t e 15.4,31.4 5.8,3 gek
    t r 32.4,28 56,33 g
    t r 50,34 57,35 g
    t e -44,31.4 4.4,2.6 g
    t r -47,62.4 -12,64.6 b
    b r 31,22 58.4,49 g
    b r 54.4,10 63,19.4 g
    b r 61,22 79,28 g
    b r 21.8,33.6 27.4,40 g
    b r 57,0 62,7 g
    t e 3,-24.4 3.4,2 g
    t r 6,-41.6 29,-37 g
    b r 115.4,8 121.4,12 g
    b r 65,-11.4 70,-8 g
    h r 11,67 13,74
    h r 36,65 38,71
    h r 52,65 54,72
    h r -43,64 -41,71
    h r -31,64 -29,73
    h r -19,64 -17,71
    h r -31,70 -23,72
    h r 109,74 111,80
    h r 123,74 125,81
    h r 137,74 139,80
    h r 11,-11.6 13,-9.6
    t r 12,0 15,5 gd
    t r 28,0 31,5 gd
    t r 36,0 39,5 gd
    t r 21,13 24,17 gd
    q r 13,1 14,4
    q r 29,1 30,4
    q r 37,1 38,4
    q r 22,14 23,16
    t r -57.6,-40.4 -53.4,-36.6 gd
    q r -56.6,-39.4 -54.4,-37.6`,
  wege: `k 1.5 | 10.6,22.6 10.5,27 12,30
    k 1.5 | 18.4,22.6 18.2,27 17.6,30
    k 1.5 | 20,32 22.4,29.4 26.2,28.8
    k 1.5 | 10,32 6.5,29.4 5,29.2
    k 1.5 | 14.9,34 14.8,37 14.8,40
    k 1.5 | 61.6,30.6 63,30.8
    k 1.5 | 66.1,22.6 66.1,25 66,29
    k 1.5 | 65.9,33 65.9,36 65.9,39.6
    k 1.5 | 72.3,33 72.2,36 72.2,39.6
    k 1.5 | 78,31 80,31.6 83.4,31.2
    k 1.5 | 7.6,61.2 9.4,63.6 11.6,64.4
    k 1.5 | 12.2,64 12,66 12,67
    k 1.6 | 5.6,51 12,50.9 20,51 27,50.9
    k 1.5 | 88.6,22.4 89,30 90.4,38 90,46.6
    k 1.5 | -53,31 -44,31.4 -33,31.2
    k 1.5 | -29,31.2 -18,31.8 -8,31.4 0.6,31
    k 1.5 | -44,33 -44.4,37 -44,41
    k 1.5 | -14,23 -13.6,31 -14.4,40
    k 1.6 | -4,-24.4 2,-24.4 12,-22.6 20,-22 23,-15.6 20.6,-9.6 12,-8.4 4,-9.4 2.4,-15 3,-22.6
    k 1.5 | 3,-24 3.4,-27 3,-29
    k 1.5 | 21.6,-19 25,-18.6
    k 1.5 | 12,-6.4 12,-9.6
    k 1.5 | 17,-45 17.4,-41
    k 1.5 | 17.4,-37.6 17,-33
    k 1.5 | 29.4,-15 34,-14.6 39.6,-14.8
    k 1.4 | -29,-22 -24,-21 -16,-21.6 -8,-20.6 -5,-22 -3.6,-24.2
    k 1.3 | -56.6,-16 -53,-13 -46,-17.6 -42,-14.6 -40.6,-9.6 -44,-5.8 -52,-5.4 -56,-9 -56.6,-16
    k 1 | 38,-56.5 56,-56.5
    k 1 | 104,-47.5 118,-47.5
    k 1 | 122.5,-47.5 141,-47.5
    k 1 | 103,-18.5 121,-18.5
    k 1 | 126,-18.5 143.6,-18.5
    k 1 | 104.4,-3.5 112,-3.5 122,-3.5
    k 1 | -28.8,-3.5 -11,-3.5
    k 1 | 126.6,-4.5 145,-4.5
    k 1 | 104.4,12.5 111,12.5 122,12.5
    k 1 | 127,12.5 136,12.5 144.4,12.5
    k 1 | 104.6,48.5 112,48.5 121.6,48.5
    k 1 | 126.4,48.5 136,48.5 145,48.5
    k 1.5 | 134,-23 133.6,-17 134,-11
    e 1.6 | 19,-80 21,-83 20,-85.4
    e 1.3 | 52.4,-82.6 49.6,-83.2
    e 1.6 | -64.6,70 -65,73
    e 1.6 | 76,-67 79,-66 82,-64.6
    e 1.3 | 2,-82 2.4,-84`,
  // Die gewachsene Mitte ist von Hand gesetzt
  bauplaetze: `b1,18,5 b2,26.6,17.3 b4,67,17.4 b5,21.6,27.6 b8,63.55,48
    b11,16.6,56.2 b12,27.6,66.8 b13,37.2,56.2 b14,21.6,66.6 b15,69.6,56.2 b16,76.4,56.2 b_flug,76.4,5,14,5`,
  haeuser: `villa 9,3.4 25,3.4 33.4,3.4 10,15.6 18.4,15.6; klub_b 2.6,4.4; restaurant_c 35.4,16.9; hochhaus_c 33.6,38.6; hochhaus_b 49.7,38.6; hochhaus_d 33.4,47.7 75.2,27.6; hochhaus_e 23.9,38.6; hochhaus_g 56.7,17.5; hochhaus_a 60.9,17.5; hochhaus_f 69.1,27.6; parkhaus 69.4,38.5;
    schule 47.6,4.2; bar_b 74.6,16.9; diner 65.6,4.6; haus_a 7.9,27.4; haus_g 7.8,38.4; haus_c 7.8,34 77.6,47.6; bar_c 64,38.6; bar_b 44.4,38.5;  klub 50.8,48; klub_c 50.6,56.2; restaurant_b 75.2,38.4; diner_b 86.4,64.4; wohnblock_a 53.4,3.6; wohnblock_c 80.4,16.2; diner 80.2,38.6; 
    versteck 47,15.3; eckladen 52.3,17.2; kirche 14.5,27.5; laden_a 12.4,38.8; hochhaus_c 64.1,27.6; hochhaus_b 59.4,5.2; radio 40.1,38.4; piratensender 41.2,54; restaurant 17.6,38.8;
    rathaus 43.2,27.5; polizei 35,27.7; boerse 52.6,27.6; bankhaus 55,38.5; waffenladen 80.4,27.5; klub 10.4,55.6; kasino 23.8,56.1;
    huette_a 55.2,55.8; huette_b 58.8,56; fabrik 63.4,56.2; kaserne 62.9,66; hangar 74.6,65.9;
    bahnhof 39.4,48; kino 57.2,48; gueterbahnhof 69.9,48;
    haus_a 7.8,47.9; wohnblock_b 13.6,47.9; restaurant 19.7,47.9; bar 25,47.9; hotel 4.6,67; huette_b 15.6,66; huette_a 9.2,66.4;
    huette_a -55.4,60.8 -5.6,60.6 8,-82.4 37,-70; huette_b -1.4,61.2 -51.4,61.2 -9.6,61; leuchtturm -52,66; riesenrad -6.4,66`,
  zuhause: 'zuhause_1 47,15.3 zuhause_2 7.9,27.4 zuhause_3 13.6,47.9 zuhause_4 53.4,3.6 zuhause_5 55.2,55.8 zuhause_6 15.6,66',
  // Die übrigen Viertel in Zeilen: y x0 x1 Vorgarten | Häuser
  zeilen: `2.6 -54 -34 1.6 | d V #b17 f
    2.6 -31 1 1.6 | g #b18 c h i=zuhause_7 e a
    15 -53 -34 1.4 | c schule=schule_2 #b3 r
    15 -31 1 1.4 | tankstelle=tankstelle f #b19 b d=zuhause_8 g
    28.6 -54 -33 .7 | e r r wasserturm=wasserturm b r
    27.8 -30 -14 .6 | #b20 r r r
    28.4 -13 1 .7 | r #b7 r
    38 -54 -33 1 | h eckladen_b=eckladen_3 _ d a
    38 -30 -14 1.2 | p=wache_2 b #b21
    38 -13 1 1.2 | r r i r
    50 -54 -31 1.2 | X #b22 e=zuhause_10 r r
    50 -28 2 1.2 | eckladen_c=eckladen_4 #b23 W A=zuhause_9 r r
    60.6 -47 -12 .4 | restaurant_b=restaurant_6 bar_c=bar_6 #b24 klub_b=klub_5 restaurant=restaurant_5 r
    -32.6 -57.4 -35 1.4 | V W X
    -32.4 -29 -10 1.4 | X #b25 a
    -14 -29 -4 1.4 | W V #b26 h
    -4.4 -28.4 -11 .3 | b c r
    -44 -30 -13 1.2 | V X d
    -34.6 -9 37 1.4 | A kirche G=universitaet schule C=zuhause_11 #b30 d
    -34 41 54.6 1.4 | diner=diner_4 #b27
    -51 -10 34 1.4 | D bar_b=bar_11 #b28 B G eckladen=eckladen_12 klub_c=klub_8 #b29 a
    -50.4 40 54 1.4 | f #b46 h
    -57 38 56 .3 | r r r r r
    -62 -8 34 1 | r r r #b35 a h r r r d r r
    -72 -8 31 1 | #b44 r r #b6 b r r #b51 r
    -8.6 -4 2 1.2 | g
    -9.2 28 41 1.2 | eckladen=eckladen_5 r r
    -18 28 41 .6 | denkmal=denkmal D
    -25 28 41 .8 | r r r
    -25.4 -4 1 1 | c
    -20.6 42 61 .8 | E #b31 bar=bar_3 
    -18 63 83 .8 | autohaus=autohaus F T=zuhause_12
    -8.6 42 60 .8 | H eckladen_b=eckladen_6 T
    -7 71 82 .7 | p=wache_3 A
    -30.4 61 89 1 | stadion=stadion #b32 diner=diner_5 D=zuhause_13 U
    -50.4 -55 -34 .6 | f #b33 r r g
    -50.4 -32 -12 .6 | a #b34 r r r
    -61 -56 -34 1 | r r r eckladen=eckladen_7 y x
    -61 -31 -10 1 | b r r x r
    -70 -56 -34 1 | y=zuhause_14 werkstatt=werkstatt #b10 r r
    -70 -32 -10 1 | p=wache_4 bar=bar_7 r r r y
    -80.6 -56 -34 .5 | wasserturm=wasserturm_2 r r r #b36
    -80 -32 -10 1 | i=zuhause_15 r r #b37 x
    -90.4 -47 -34 1 | x y a x
    -90.4 -32 -10 1 | c x y b x
    -61 104 118 1.2 | bahnhof=terminal p=wache_6 y
    -61 121 144 1.2 | hangar hangar diner=diner_6
    -42 103 119 .9 | hotel=hotel_2 #b38 r
    -48.6 104 118 .3 | c r r r
    -48.6 122 140 .3 | r r r r r
    -42 122 144 1.4 | huette_a=zuhause_16 lagerhalle #b39 r r
    -30 103 119 1.3 | tankstelle=tankstelle_2 b=zuhause_17 r r
    -29.6 122 144 1.3 | h #b40 schule=schule_3 e
    -14.4 103 121 1.3 | g #b41 eckladen_c=eckladen_8 r
    -19.4 103 122 .3 | r r r r r
    -19.4 125 145 .3 | r r x r r
    -14.4 124 144 1.3 | a=zuhause_18 r r r
    -4.4 104 123 .3 | x y x y x
    1.6 104 124 .8 | werkstatt=werkstatt_2 y=zuhause_19 r #b9
    1.4 127 145 1 | #b42 kirche=kirche_2 r x
    -5.2 126 145 .3 | r y r x r
    11.8 104 115 .3 | eckladen=eckladen_9 r
    11.8 127 145 .3 | r r r x y
    17 104 122 .7 | bar=bar_9 #b43 D=zuhause_20 y
    17 126 145 .4 | f waffenladen=waffen_2 r r r
    27.6 104 122 .5 | klub_b=klub_6 restaurant_c=restaurant_7 G r
    27.6 126 145 .5 | bar_b=bar_8 #b45 klub=klub_7 r
    38 104 122 .4 | eckladen_b=eckladen_10 restaurant=restaurant_8 h=zuhause_21 r
    38 126 145 .4 | r r p=wache_5 r r
    47.4 104 122 .3 | bahnhof=bahnhof_2 r #b47 r
    47.4 126 146 .3 | restaurant_b=restaurant_9 #b48 r r
    52.4 103 122 .3 | x y x y x y
    52.4 126 146 .3 | y x y x y
    63.6 106 122 1 | x=zuhause_22 #b49 y
    63.6 126 145 1 | #b50 bar=bar_10 eckladen_c=eckladen_11 x x`,
  // Hier werden Baulücken mit Häusern gefüllt, ebenso in den Zeilen der dichten Viertel
  dicht: ['nordend', 'palmengrund', 'ostend', 'barrio', 'torres', 'park', 'campus', 'siedlung', 'altstadt', 'ostufer'],
  luecken: `15.4 45 84 1.6
    4.4 45 84 1.6
    38.4 4 28 .7
    47.6 4 28 .7
    27.6 4 28 .7
    33 4 28 .7`,
  // Bilder an festen Stellen, wenn dort noch frei ist
  dinge: `brunnen 15.4,32.8 44.6,32.2 3,-24; frachter 45,71.8 26.5,77.4 47,77.6 117,79.4 131,80; boot 34.4,70 39.6,68 50.4,70 14.6,72 27,73.6 -39,67 -35,68.4 -27,69 -26,74 -21.4,67.6 -14.6,68 -45.4,69 -34,71.6 15,-14; flugzeug 84,70.6 109,-68 122,-68 135,-68; laster_s 102,-61.6 115.6,-68.4; lieferwagen_s 128.4,-68.4 141.6,-68.4; container_a 145,-66 145,-64.4; container_b 145,-62.8;
    kran 42.4,64 57.6,64.2 113.6,72.6 129,72.6; container_a 34.2,64.7 47.2,64.7 59.4,64.6 81.6,46 81.6,47.6 63.9,47.8 79.2,63.6 105.6,72 105.6,73.6 118.6,72.4 133.4,71.4 133.4,73 143,72.6; container_b 40.6,64.7 44,64.7 56.2,64.7 81.6,53.4 81.6,54.8 73,63.6 119,70.6 133.6,69.9 141,71 108.6,59.8 131,59.6;
    polizeiauto 33.4,29.7 36.8,29.7; telefonzelle 26.2,26 56.6,28 62.1,34.8 45,18 7.4,62 -40,33.4 110,34.4; schild 32.4,52 62.2,52 9,62.4 62.6,35.6 -62,16;
    bank 12.4,34 18.6,34 11.4,30.4 19,30.6 39.8,32.2 39.6,30 49.4,32.2 47,30 54.4,32.2 34,32.2 9.4,63 17.6,63.4 22,13.2 35,13 -46.6,32.4 -41.4,32.4 -38,64 -34,64 -24,64 -15.6,64 0.4,-23.4 6,-23.6 15,-21 22,-20 8,-39 13,-38 22,-38 27,-39;
    stand_a 64,30.4 69,30.4 75.6,30.6 66.4,33 8,65 15.4,65.8 -8,65 10,-37.6; stand_b 66.4,30.3 72.4,30.3 63.8,33 70.4,33.2 75.6,33.4 18.4,65.4 -3,65.4 25,-37.6;
    kisten 33,52.4 42.4,63 48.6,53.2 60.6,62.6 70.8,52.6 58.8,53 77.8,33.2 62.8,34.4 72.2,62.4 103.4,70.4 127,72.6 138,72 145,70; kiste 38.6,63.2 52.2,63.4 54.6,64.4 40.6,53.4 66,33.9 69.2,31.8 77.6,29.8 36.6,67 53.5,68 67.4,54 77,62.6 123.4,77 110,76;
    fass 43.2,62.8 43.8,63.2 49.4,53.6 61.6,52 62,52.6 61.5,53.2 66.4,62.6 76.4,62 76.9,62.3 72.8,53 73.2,53.6 37.6,70.4 52.4,71.4 121,72.6 121.6,73 136,70.4;
    muell 45.2,5.6 50.4,5.4 49.4,17.4 55,17.6 62,17.6 66.6,17.8 72.5,17.8 26,38.8 50.4,38.9 37.4,38.8 78,38.8 61.8,38.9 62,28 31.4,28.8;
    hydrant 32.2,23 62.6,50.9 13,17.8 62.3,39 45,10.8; kaktus 31.8,17.8 23.6,17.8 6.6,30.4 88.4,25;
    basketballkorb 65.6,-10.6 69.6,-10.6 116,9.8 120.8,9.8; graffitiwand 67.6,-11.4 118.4,8.9 72,53;
    zeitungskasten 42,39.6 55.6,39.4 13.4,51.8 78.8,39.8;
    baum_a 33.4,34.4 36.2,34.4 39.6,34.8 41.4,34.6 45,34.2 52,34.4 55,34.2 9.8,29.6 21.4,34.6 25.4,35; palme_a 38,31.4 50.6,31 55.4,30 33.4,30.4 10.2,34.6 20.8,30.2 48.6,34.6 -47,30.4 -41,30.4;
    palme_b 19,66.8 22,68.6 28.6,66 3,65.6 6.4,66.6 14.6,67.4 1,64 29,63.6 27.9,63 -44,64 -36,64 -26,64 -21,64;
    fels -70,68 -61,66 -60,70 -69,75 -62,76 -58,77.4 150,70 158,70 154,77 149,77`,
  laternen: '33,64.9 43.6,64.9 51.6,64.9 11.2,69 36.2,68 52.2,68 11.6,34.5 13,30.2 41.2,32.4 36,32.4 65,31.4 77,31.6 13,65 21,56.9 7.8,56.2 61,67.4 77.6,66.4 55.4,18.2 -61.6,4 -40,31 -30.4,66 -30.4,71 -40,63 -28,63 -20,63 6,-25.6 2,-20 21,-24 24,-13 9,-7.4 9,-40.4 19,-37.4 26,-40.4 110.6,76 124.6,76 138.4,76 113,70.6 129,70.6 67.4,-8.6 119.4,12',
  // Rechtecke ohne Bäume und Gerümpel: Innenstadt, Golfplatz und Flugfeld
  baumfrei: [[31, 22, 79, 34], [31, 34, 58.4, 49], [54, 10, 63, 19.4], [21.8, 33.6, 27.4, 40], [-57, -25, -34.6, -3.4], [95, -86, 150, -60]],
  gesperrt: `Militärgelände|59.9|62|65.9|68
    Polizeihof|32|23.6|38|30
    Fußgängerzone|38|28|56|33
    Kirchplatz|9.8|28.6|21|34.4
    Marktplatz|62.4|28.4|78.6|33.8
    Strand|0|63.5|30|69
    Yachthafen|-46|61.4|-13|73
    Stadtpark|-3|-27|24.4|-7
    Rollfeld|60|71.5|87|74.5
    Startbahn|97|-80|150|-76`,
};

function baueStadt(plan) {
  const { ox, oy } = plan, p = new Bauplatz(plan.id, plan.name, plan.breite, plan.hoehe, 'g', plan.saat, ox, oy);
  p.plan = plan;
  p.viertel(plan.viertel);
  p.orte(plan.orte);
  const bezirke = p.karte.viertel.filter((v) => v.id !== 'umland').map((v) => [v.x / FELD - ox, v.y / FELD - oy, (v.x + v.b) / FELD - ox, (v.y + v.h) / FELD - oy]);
  const drin = new Uint8Array(plan.breite * plan.hoehe);
  for (const [x0, y0, x1, y1] of bezirke) for (let y = Math.max(0, Math.round(y0 + oy)); y < Math.min(plan.hoehe, y1 + oy); y++) for (let x = Math.round(x0 + ox); x < x1 + ox; x++) drin[y * plan.breite + x] = 1;
  const draussen = (x, y) => !drin[Math.floor(y + oy) * plan.breite + Math.floor(x + ox)];
  const ufer = plan.kueste.split(' ').map((k) => k.split(',').map(Number));
  const kueste = (x) => { const [, , y, welle] = ufer.find((k) => x < k[1]) ?? ufer.at(-1); return y + Math.sin(x / 3.6) * welle; };

  p.flaeche('d', (x, y) => draussen(x, y) && rauschen(x / 6, y / 6, 21) + (y < -62 ? 0.3 : 0.05) > 0.42);
  p.formen(plan.boden);
  for (const [b, kurve] of plan.fluss) p.linie('w', b, kurve, { nur: 'gdmfsebw' });
  p.flaeche('w', (x, y) => y > kueste(x));
  p.formen(plan.wasser);

  const strassen = [], alleen = [];
  for (const z of zeilen(plan.strassen)) {
    const [kopf, kurve] = z.split(' | '), [art, breite, palmen] = kopf.split(' ');
    p.linie(art === 'feld' ? 'e' : 'a', +breite, kurve, { strasse: art, gehweg: art === 'schnell' ? 0 : 1 });
    if (art === 'feld' || art === 'schnell') continue;
    strassen.push(p.karte.linien.at(-1));
    if (palmen) alleen.push(strassen.at(-1));
  }
  p.gleise(plan.gleis);
  p.strassennetz();
  p.bruecken();
  p.ampelnSetzen(p.karte.kreuzungen.filter((k) => k.arme > 2 && (k.arten.filter((a) => a === 'haupt').length > 1 || (k.arten.includes('haupt') && k.arten.length > 2)) && !k.arten.includes('feld') && !k.arten.includes('schnell')));
  p.formen(plan.plaetze);
  p.flaeche('k', (x, y) => x > 62.4 && x < 78.6 && y > 28 && y < 33.4 + Math.sin(x) * 0.6, 'g');
  for (const z of zeilen(plan.wege)) { const [kopf, kurve] = z.split(' | '), [art, breite] = kopf.split(' '); p.linie(art, +breite, kurve); }

  p.plaetze(plan.bauplaetze);
  p.liste(plan.haeuser);
  const heime = plan.zuhause.split(' ');
  for (let i = 0; i < heime.length; i += 2) { const [x, y] = heime[i + 1].split(',').map(Number); p.gebaeude.find((g) => g.x === p.px(x) && g.y === p.py(y)).zuhause = heime[i]; }
  p.reihen(plan.zeilen);
  p.verdichte(plan.zeilen, plan.dicht);
  p.verdichte(plan.luecken, plan.dicht);
  p.tuerwege();
  for (const g of p.gebaeude) if (GASTHAUS.test(g.bild)) p.merke(g.x, g.y, [-g.b / 2, 0, g.b, 62]);
  const { maut } = p.karte.orte;
  p.setze('mautstelle', maut.x, maut.y - 24);
  p.rechteck('b', 34, 50, 62, 57, 'gk');
  p.wohnungsmarkt();
  p.haltestellen();
  const wohnen = (g) => /^haus|^huette|versteck/.test(g.bild), reich = (g) => /^villa/.test(g.bild);
  p.grundstuecke(wohnen, ['muelltonne', 'gartenstuhl', 'sofa', 'banane', 'yucca', 'kaktus', 'busch_a', 'hantelbank', 'busch_b', 'agave', 'einkaufswagen', 'banane']);
  p.grundstuecke(reich, ['busch_a', 'busch_b', 'yucca', 'banane', 'agave', 'gartenstuhl']);
  p.masten(strassen.filter((l) => l.punkte.length > 14));
  p.liste(plan.dinge, true);
  p.liste(`laterne ${plan.laternen}`, true);
  p.palmenreihe(alleen);
  p.strassenmoebel({ autos: 0.75, baeume: ['palme_b', null, null, null] });
  const arm = ['muelltonne', 'busch_a', 'yucca', 'banane', null, null], gruen = ['busch_a', 'busch_b', 'yucca', 'agave', 'blumen', null];
  const wohlstand = (g) => p.karte.viertel.find((v) => drinnen(v, g.x, g.y))?.wohlstand ?? 1;
  p.vorgaerten((g) => (/lager|fabrik|hangar|kaserne|autohaus|werkstatt|tankstelle/.test(g.bild) ? ['fass', 'kiste', null, null] : wohlstand(g) < 2 ? arm : p.art(g.x, g.y + 20) === 'k' ? ['busch_b', 'blumen'] : gruen));

  // Strandleben in lockeren Reihen
  p.streue(1.6, 0, (x, y, f, n) => (f === 's' && x > -56 && y < kueste(x) - 1.2 && y > 65 && n < 0.6 ? 'liegestuhl' : null));
  p.streue(1.5, 0.35, (x, y, f, n) => (f === 's' && y > 60 && y < kueste(x) - 0.5 ? (n < 0.3 ? auswahl(['palme_a', 'palme_b'], n / 0.3) : n > 0.93 ? 'fels' : null) : null));
  // Umland: dichter Wald, im Sumpf spärlicher
  p.streue(1.15, 0.75, (x, y, f, n) => {
    if (f === 'm') return n < 0.07 ? auswahl(['baum_b', 'palme_b'], n / 0.07) : null;
    if (f !== 'd') return null;
    const dichte = 0.42 + 0.7 * Math.max(0, rauschen(x / 4, y / 4, 8) - 0.3);
    return n > dichte ? null : auswahl(['baum_a', 'baum_b', 'baum_b', 'baum_a', 'palme_a'], n / dichte);
  });
  const kahl = (x, y) => plan.baumfrei.some(([x0, y0, x1, y1]) => x > x0 && x < x1 && y > y0 && y < y1);
  // Bäume in Gruppen
  p.streue(1.3, 0.5, (x, y, f, n) => {
    if (f !== 'g' || (kahl(x, y) && n > 0.012)) return null;
    const dichte = (draussen(x, y) ? 0.12 : 0.2) + 0.85 * Math.max(0, rauschen(x / 5, y / 5, 3) - 0.28);
    if (n > dichte) return null;
    return auswahl(y > 41 || (x < 42 && y < 20 && y > -33) ? ['palme_a', 'baum_a', 'palme_hoch', 'baum_gross', 'palme_b'] : ['baum_a', 'baum_gross', 'palme_hoch', 'baum_b', 'palme_a'], n / dichte);
  });
  p.streue(0.92, 0.3, (x, y, f, n) => {
    if (f === 's' || f === 'f') return n < 0.03 ? 'fels' : n > 0.965 ? 'busch_b' : null;
    if (f === 'b') return kahl(x, y) ? null : n < 0.02 ? 'fass' : n > 0.985 ? 'kiste' : null;
    if (f === 'm') return n < 0.3 ? 'busch_b' : n > 0.95 ? 'blumen' : null;
    if (f === 'd') return n < 0.22 ? auswahl(['busch_a', 'busch_b'], n / 0.22) : n > 0.97 ? 'fels' : n > 0.86 ? 'blumen' : null;
    if (f !== 'g') return null;
    const bunt = rauschen(x / 3, y / 3, 9);
    if (n < 0.02 + bunt * 0.09) return 'blumen';
    if (n > (kahl(x, y) ? 0.97 : 0.74)) return n > 0.985 ? 'fels' : auswahl(['busch_a', 'busch_b', 'yucca', 'busch_a', 'banane', 'agave'], (n - 0.74) / 0.245);
    return null;
  });
  p.automaten(plan.automaten);
  p.gesperrt(plan.gesperrt);
  p.karte.klassen = Object.fromEntries(Object.entries(plan.namen).filter(([, n]) => n[1]).map(([id, n]) => [id, n[1]]));
  return p.fertig();
}

function bauePlantage() {
  const p = new Bauplatz('plantage', 'San Verde', 64, 46, 'd', 77);
  p.viertel(`landebahn|Landebahn|0|18|23|28|1|
    lager|Dschungellager|0|0|23|18|1|
    labor|Oberlauf|23|0|41|16|1|vipern
    dorf|Dorf am Fluss|23|16|41|30|1|`);
  p.orte(`flugplatz|Landebahn|7.2|25.9
    labor|Labor|33|9.8
    dorf|Dorfplatz|34|24.4
    versteck|Unterschlupf|13|11.8
    kaserne|Militärposten|37.6|16.6`);
  p.linie('w', 3.2, '28.5,-1 26.5,4 27.6,9 24.4,13 23.6,18 26,22 24.6,27 26.6,31 25.4,36 27,41 25.6,47', { nur: 'd' });
  p.ellipse('w', 5, 4.6, 3.2, 1.9);
  p.rechteck('e', 2.5, 26.5, 21, 29.5);
  p.ellipse('e', 34, 24.8, 5, 3);
  p.ellipse('e', 13, 12.6, 4, 1.9);
  p.ellipse('e', 33, 10.6, 4.2, 1.8);
  p.ellipse('e', 37.6, 17.2, 3.6, 1.3);
  const piste = { strasse: 'feld' };
  p.linie('e', 2, '11,27.6 12.4,21 11.4,17 13,13', piste);
  p.linie('e', 2, '13,13 16,12.8 20,14.6 23,15 28,15 31.6,13 33,11', piste);
  p.linie('e', 2, '11,27.6 20,27.6 23,24.4 27,24 31,24.6 34,24.6', piste);
  p.linie('e', 2, '34,24.6 34.2,20 36.4,17.4', piste);
  p.linie('e', 2, '33,11 33.2,14 33.8,17.2 36.4,17.4', piste);
  p.linie('e', 2, '34,24.6 37,25.4 42,25.4 45,23 49,22.2 53.3,22.2', piste);
  p.linie('e', 2, '53.3,2.6 53.3,12 53.3,22.2 53.3,29 50.6,34 44,35.7 34,35.7 25,35.7 14,35.8 10.4,33.4 11,27.6', piste);
  p.linie('e', 1.3, '10,12.6 6.4,10.6 5,7');
  p.linie('e', 1.3, '34,27.4 36,30 41,31');
  p.linie('e', 1.2, '18.6,14 18.4,8 20,4.6');
  p.rechteck('h', 22, 14, 27, 16, 'wde');
  p.rechteck('h', 22, 23, 28, 26, 'wde');
  p.rechteck('h', 5, 6, 6, 8);
  p.rechteck('h', 22, 34, 29, 37, 'wde');
  p.strassennetz();
  p.aecker('f1,49,8 f2,57.6,8 f3,49,14.6 f4,57.6,14.6 f5,49,21 f6,57.6,21 f7,49,27.6 f8,57.6,27.6 f9,8,41.6 f10,17,41.6', [6, 4]);
  p.liste(`hangar 7.2,25.2; versteck 13,11.1; labor 33,9.1; kaserne 37.6,15.9;
    huette_a 30.4,21.6 39.8,24.2 18.4,23.6; huette_b 40,20.6 30.8,28.6 39.6,29.4 8.6,11.2 38.4,32.4 20.6,7.6;
    flugzeug 16.4,30.3; stand_a 31.4,27; stand_b 33.6,27.2; brunnen 34.4,29; boot 25.4,20 6.6,5.4 25.6,29;
    kisten 13.6,25.6 36.4,9 16.6,11.6 38.8,18.2; kiste 15.2,25.9 29.8,10.4 10.6,12.4 37.6,23.4; fass 4,25.6 4.6,25.9 17,25.6 29.6,9.2 29.4,9.8 10.2,11.2 40.8,16.6 41.2,17.2;
    laterne 13.8,26.2 19.6,26.3 4,29.8 9,30 18,30 15.4,14.4 30.4,11.6 31.6,22.8 37.2,24.6 32.6,18.4 28.2,25.4 27.4,13.6;
    auto_v 42,18; bank 32,28; schild 19.6,31 28.8,22.6; fels 23.6,17.2 27.8,20 22.6,29`);
  for (let x = 38; x < 41; x++) p.setze('zaun_h', (x + 0.5) * FELD, 19 * FELD);
  p.vorgaerten((g) => (/huette/.test(g.bild) ? ['blumen', 'busch_a', 'fass', null] : ['fass', 'kiste', 'busch_b', null]));
  p.streue(1.12, 0.65, (x, y, f, n) => {
    if (f !== 'd') return null;
    const rand = x < 2 || x > 62 || y < 2 || y > 44.4;
    const dichte = rand ? 0.95 : 0.3 + 0.75 * Math.max(0, rauschen(x / 4, y / 4, 5) - 0.25);
    return n > dichte ? null : auswahl(['palme_a', 'baum_a', 'baum_b', 'palme_b', 'baum_b'], n / dichte);
  });
  p.streue(0.85, 0.2, (x, y, f, n) => (f !== 'd' ? null : n < 0.3 ? auswahl(['busch_a', 'busch_b'], n / 0.3) : n < 0.44 ? 'blumen' : n > 0.97 ? 'fels' : null));
  return p.fertig();
}

// Neblige grüne Berge: Terrassen im Westen, Dorf am Hang, Täler im Südosten
function baueHochland() {
  const p = new Bauplatz('hochland', 'Alto Bruma', 60, 46, 'g', 4242);
  p.viertel(`terrassen|Terrassen|0|0|28|26|1|
    bergpiste|Bergpiste|0|26|28|20|1|
    bergdorf|Bergdorf|28|0|32|24|1|
    nebeltal|Nebeltal|28|24|32|22|1|krone`);
  p.orte(`flugplatz|Bergpiste|8|35.3
    labor|Berglabor|52.5|10
    dorf|Alto Bruma|40.4|16.6
    versteck|Berghütte|19.5|27.3`);
  p.flaeche('d', (x, y) => rauschen(x / 7, y / 7, 61) > 0.5);
  // Felsrücken am Nordrand und zwischen den Tälern
  p.flaeche('f', (x, y) => y < 1.6 + rauschen(x / 4, 0, 7) * 1.6 || x > 58 + rauschen(y / 3, 1, 8) * 2 || (x > 32 && x < 58 && Math.abs(y - 24.6 - Math.sin(x / 5) * 0.7) < 0.9 && Math.abs(x - 46.75) > 2.4));
  p.linie('w', 2.8, '34,-1 32,6 33,12 29.4,18 30,25 27,31 28,38 25,47', { nur: 'gdf' });
  p.ellipse('e', 40.4, 16.4, 4, 2.2);
  p.ellipse('e', 52.4, 10.4, 3.6, 1.6);
  p.ellipse('e', 19.5, 27.8, 3, 1.4);
  p.rechteck('e', 3, 36, 21, 39);
  const piste = { strasse: 'feld' };
  p.linie('e', 2, '13.25,3.6 13.25,12 13.25,20 14.4,25 13.6,31 14,37.5', piste);
  p.linie('e', 2, '13.25,20 20,20.2 26,20.5 33,20.5 40,20.2 46.75,20.6', piste);
  p.linie('e', 2, '46.75,20.6 46.75,30 46.75,42', piste);
  p.linie('e', 2, '14,37.5 20,37.5 24,38.6 31,39 35,41.4 40,42.2 46.75,42', piste);
  p.linie('e', 2, '46.75,20.6 46.2,15.6 47.4,11.8 52.6,11.6', piste);
  p.linie('e', 1.3, '40.4,16.4 40.4,20'); p.linie('e', 1.2, '19.5,27.6 14.4,27.4');
  p.rechteck('h', 26, 19, 33, 22, 'wgdef');
  p.rechteck('h', 24, 37, 31, 40, 'wgdef');
  p.strassennetz();
  p.aecker('h1,7.5,9.4 h2,19,9.4 h3,7.5,16.8 h4,19,16.8 h5,41,32.4 h6,52.5,32.4 h7,41,40 h8,52.5,40', [8, 5]);
  p.liste(`hangar 8,34.6; versteck 19.5,26.6; labor 52.5,9;
    huette_a 37,12.6 36.4,17.8 50.6,18.6; huette_b 42.4,12.4 54.6,17.6;
    flugzeug 8.4,41.6; brunnen 40.4,14.8; stand_a 43.4,16.4; boot 27.4,33.6;
    kisten 12,34.4 56.8,9.4; kiste 22.2,27.4 49,8.4; fass 4.4,35 55.8,8.8 22.4,26.4 38.8,18; bank 38.6,18.4;
    laterne 11.6,35.4 4,40 12,40 20,40 38,16 43,18.6 48.2,9.8 33.6,18.8 25.4,22.6 17,28; schild 15.2,23 45.2,18.8`);
  p.vorgaerten((g) => (/huette/.test(g.bild) ? ['blumen', 'busch_a', null] : ['fass', 'busch_b', null]));
  p.streue(1.2, 0.6, (x, y, f, n) => {
    if (f === 'f') return n < 0.4 ? 'fels' : n > 0.93 ? 'baum_b' : null;
    const rand = x < 2 || x > 57 || y < 3 || y > 44, dichte = rand ? 0.9 : f === 'd' ? 0.72 : f === 'g' ? 0.1 : 0;
    return n < dichte ? auswahl(['baum_b', 'baum_a', 'baum_b', 'baum_a', 'palme_b'], n / dichte) : null;
  });
  p.streue(0.9, 0.2, (x, y, f, n) => (!'gd'.includes(f) ? null : n < 0.2 ? auswahl(['busch_a', 'busch_b'], n / 0.2) : n < 0.36 ? 'blumen' : n > 0.975 ? 'fels' : null));
  return p.fertig();
}

export const KARTEN = { stadt: baueStadt(PUERTO_BLANCO), plantage: bauePlantage(), hochland: baueHochland() };

// Wohnungen je Haus, zusammen genug für tausend Einwohner

// ---------- Kollision ----------

const kollision = new Map();

function daten(id) {
  if (kollision.has(id)) return kollision.get(id);
  const karte = KARTEN[id];
  if (!karte) throw new Error(`Unbekannte Karte: ${id}`);
  const felder = Array.from({ length: karte.breite * karte.hoehe }, () => null), rechtecke = [];
  for (const o of [...karte.objekte, ...karte.bauplaetze.map((p) => ({ ...p, solide: hausflaeche(p.felder), bild: 'bauplatz' }))]) {
    if (!o.solide) continue;
    const [sx, sy, b, h] = o.solide;
    const r = { x0: o.x + sx, y0: o.y + sy, x1: o.x + sx + b, y1: o.y + sy + h, hoch: !NIEDRIG.has(o.bild) };
    rechtecke.push(r);
    for (let j = Math.max(0, Math.floor(r.y0 / FELD)); j <= Math.min(karte.hoehe - 1, Math.floor(r.y1 / FELD)); j++) {
      for (let i = Math.max(0, Math.floor(r.x0 / FELD)); i <= Math.min(karte.breite - 1, Math.floor(r.x1 / FELD)); i++) {
        (felder[j * karte.breite + i] ??= []).push(r);
      }
    }
  }
  const nass = Uint8Array.from(karte.boden.join(''), (z) => (z === 'w' || z === 'q' ? 1 : 0));
  const d = { karte, felder, rechtecke, nass, netz: null, strassen: null, speicher: new Map() };
  kollision.set(id, d);
  return d;
}

export function blockiert(karte, x, y, radius = 12) {
  const { karte: k, felder, nass } = daten(karte);
  if (!(x >= radius && y >= radius && x <= k.breite * FELD - radius && y <= k.hoehe * FELD - radius)) return true;
  const x0 = Math.floor((x - radius) / FELD), x1 = Math.min(k.breite - 1, Math.floor((x + radius) / FELD));
  const y0 = Math.floor((y - radius) / FELD), y1 = Math.min(k.hoehe - 1, Math.floor((y + radius) / FELD));
  for (let j = y0; j <= y1; j++) {
    for (let i = x0; i <= x1; i++) {
      const f = j * k.breite + i;
      if (nass[f]) {
        const dx = Math.max(i * FELD - x, 0, x - (i + 1) * FELD), dy = Math.max(j * FELD - y, 0, y - (j + 1) * FELD);
        if (dx * dx + dy * dy < radius * radius) return true;
      }
      const liste = felder[f];
      if (!liste) continue;
      for (const r of liste) {
        const dx = Math.max(r.x0 - x, 0, x - r.x1), dy = Math.max(r.y0 - y, 0, y - r.y1);
        if (dx * dx + dy * dy < radius * radius) return true;
      }
    }
  }
  return false;
}

export function bodenBei(karte, x, y) {
  return KARTEN[karte].boden[Math.floor(y / FELD)]?.[Math.floor(x / FELD)] ?? null;
}

// 'schnell'|'haupt'|'neben'|'feld' auf Straßen, sonst 'gehweg'|'platz'|'gras'|'sand'|'wald'|'wasser'
export function untergrund(karte, x, y) {
  const art = bodenBei(karte, x, y);
  if (!art) return 'wasser';
  return KARTEN[karte].fahrbahn[Math.floor(y / FELD)][Math.floor(x / FELD)] ?? BODEN[art].grund;
}

// Jeder Spieler beginnt an einem eigenen Fleck beim Versteck, aus der Kennung berechnet oder per Nummer
export function startpunkt(karte, wer = 0) {
  const p = plaetzeAmVersteck(karte), n = typeof wer === 'number' ? wer : [...String(wer)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
  return { ...p[n % p.length] };
}

function plaetzeAmVersteck(id) {
  const karte = KARTEN[id], o = karte.orte.versteck;
  if (!karte.startplaetze.length) {
    const alle = [];
    for (let y = -4; y <= 5; y++) for (let x = -7; x <= 7; x++) {
      const p = { x: o.x + x * 52 + (y & 1) * 26, y: o.y + y * 44 };
      if (blockiert(id, p.x, p.y) || daten(id).karte.fahrbahn[Math.floor(p.y / FELD)]?.[Math.floor(p.x / FELD)] || !freieSicht(id, o, p) || Object.values(karte.orte).some((q) => q !== o && abstand(q, p) < 60)) continue;
      alle.push(p);
    }
    karte.startplaetze = alle.sort((a, b) => abstand(a, o) - abstand(b, o)).slice(0, 20);
  }
  return karte.startplaetze;
}

export function ampelPhase(ampel, zeitSek) {
  const t = (((zeitSek + (ampel?.versatz ?? 0)) % 16) + 16) % 16;
  return { waagrecht: t < 6 ? 'gruen' : t < 8 ? 'gelb' : 'rot', senkrecht: t < 8 ? 'rot' : t < 14 ? 'gruen' : 'gelb' };
}

export function viertelBei(karte, x, y) {
  const { viertel, breite, hoehe } = KARTEN[karte];
  const px = Math.max(0, Math.min(breite * FELD - 1, x || 0)), py = Math.max(0, Math.min(hoehe * FELD - 1, y || 0));
  return viertel.find((v) => drinnen(v, px, py));
}

export function freieSicht(karte, a, b) {
  const { karte: k, felder } = daten(karte);
  const n = Math.max(1, Math.ceil(abstand(a, b) / 10));
  for (let i = 0; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n, y = a.y + ((b.y - a.y) * i) / n;
    const liste = felder[Math.floor(y / FELD) * k.breite + Math.floor(x / FELD)];
    if (liste?.some((r) => r.hoch && x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1)) return false;
  }
  return true;
}

// ---------- Wegfindung zu Fuß, auf halben Feldern ----------

const Z = FELD / 2;
const RICHTUNG = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function netz(id) {
  const d = daten(id);
  if (d.netz) return d.netz;
  const b = d.karte.breite * 2, h = d.karte.hoehe * 2, n = b * h;
  const frei = new Uint8Array(n), kosten = new Float32Array(n), kanten = new Uint8Array(n), insel = new Int32Array(n).fill(-1);
  // Alle Hindernisse einmal auf ein Punktraster im halben Zellabstand drucken: Zellmitten und Mitten zwischen Nachbarn
  const B = b * 2 + 1, H = h * 2 + 1, P = Z / 2, R = 12, zu = new Uint8Array(B * H);
  const drucke = (x0, y0, x1, y1) => {
    for (let j = Math.max(0, Math.ceil((y0 - R) / P)); j <= Math.min(H - 1, (y1 + R) / P); j++) {
      const dy = Math.max(y0 - j * P, 0, j * P - y1);
      for (let i = Math.max(0, Math.ceil((x0 - R) / P)); i <= Math.min(B - 1, (x1 + R) / P); i++) {
        const dx = Math.max(x0 - i * P, 0, i * P - x1);
        if (dx * dx + dy * dy < R * R) zu[j * B + i] = 1;
      }
    }
  };
  for (const r of d.rechtecke) drucke(r.x0, r.y0, r.x1, r.y1);
  for (let y = 0; y < d.karte.hoehe; y++) for (let x = 0; x < d.karte.breite; x++) {
    if (!d.nass[y * d.karte.breite + x]) continue;
    const x0 = x;
    while (x + 1 < d.karte.breite && d.nass[y * d.karte.breite + x + 1]) x++;
    drucke(x0 * FELD, y * FELD, (x + 1) * FELD, (y + 1) * FELD);
  }
  for (let i = 0; i < B; i++) zu[i] = zu[(H - 1) * B + i] = 1;
  for (let j = 0; j < H; j++) zu[j * B] = zu[j * B + B - 1] = 1;
  for (let y = 0; y < h; y++) {
    const boden = d.karte.boden[y >> 1];
    for (let x = 0; x < b; x++) {
      const p = (y * 2 + 1) * B + x * 2 + 1;
      frei[y * b + x] = zu[p] ? 0 : 1;
      kosten[y * b + x] = BODEN[boden[x >> 1]].kosten;
    }
  }
  const diagonal = [0, 0, 0, 0, 0, 0, 0, 0].map((_, r) => r > 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) {
    const i = y * b + x, p = (y * 2 + 1) * B + x * 2 + 1;
    if (!frei[i]) continue;
    for (let r = 0; r < 8; r++) {
      const dx = RICHTUNG[r][0], dy = RICHTUNG[r][1], nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= b || ny >= h || !frei[ny * b + nx] || zu[p + dy * B + dx]) continue;
      if (diagonal[r] && !(frei[y * b + nx] && frei[ny * b + x])) continue;
      kanten[i] |= 1 << r;
    }
  }
  const versatz = RICHTUNG.map(([dx, dy]) => dy * b + dx);
  const groesse = [];
  for (let s = 0; s < n; s++) {
    if (!frei[s] || insel[s] >= 0) continue;
    const stapel = [s], nr = groesse.length;
    insel[s] = nr;
    let anzahl = 0;
    while (stapel.length) {
      const i = stapel.pop();
      anzahl++;
      for (let r = 0; r < 8; r++) {
        const j = i + versatz[r];
        if (kanten[i] & (1 << r) && insel[j] < 0) { insel[j] = nr; stapel.push(j); }
      }
    }
    groesse.push(anzahl);
  }
  d.netz = {
    b, h, frei, kosten, kanten, insel, versatz, haupt: groesse.indexOf(Math.max(...groesse)), lauf: 0, punkte: null, marken: [],
    g: new Float32Array(n), vor: new Int32Array(n), runde: new Uint32Array(n), zu: new Uint32Array(n),
  };
  return d.netz;
}

// Kosten von einer Zelle zu allen anderen, mit Eimern statt Haufen
function kostenAb(m, start) {
  const g = new Float32Array(m.frei.length).fill(Infinity), eimer = Array.from({ length: 16 }, () => []);
  g[start] = 0; eimer[0].push(start);
  for (let e = 0, leer = 0; leer < 16; e++) {
    const l = eimer[e & 15];
    leer = l.length ? 0 : leer + 1;
    for (let n = 0; n < l.length; n++) {
      const i = l[n], gi = g[i];
      if (gi < e * 0.25 - 0.01) continue;
      for (let r = 0; r < 8; r++) {
        if (!(m.kanten[i] & (1 << r))) continue;
        const j = i + m.versatz[r], c = gi + (r > 3 ? 1.414 : 1) * (m.kosten[i] + m.kosten[j]) * 0.5;
        if (c < g[j] - 1e-4) { g[j] = c; eimer[Math.floor(c * 4) & 15].push(j); }
      }
    }
    l.length = 0;
  }
  return g;
}

// Landmarken am Rand: Der Unterschied ihrer Entfernungen sagt gut voraus, wie weit es noch ist. Eine je Aufruf, damit nichts hakt
function landmarke(m) {
  const [u, v] = [[0.04, 0.5], [0.96, 0.5], [0.5, 0.04], [0.5, 0.78], [0.1, 0.1], [0.9, 0.9], [0.9, 0.1], [0.1, 0.8]][m.marken.length];
  m.marken.push(kostenAb(m, zelleBei(m, u * m.b * Z, v * m.h * Z)));
}

function zelleBei(m, x, y) {
  const cx = Math.max(0, Math.min(m.b - 1, Math.floor(x / Z))), cy = Math.max(0, Math.min(m.h - 1, Math.floor(y / Z)));
  const gut = (i) => m.frei[i] && m.insel[i] === m.haupt;
  if (gut(cy * m.b + cx)) return cy * m.b + cx;
  for (let r = 1; r < 70; r++) {
    let beste = -1, weite = Infinity;
    for (let j = -r; j <= r; j++) {
      for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const nx = cx + i, ny = cy + j;
        if (nx < 0 || ny < 0 || nx >= m.b || ny >= m.h || !gut(ny * m.b + nx)) continue;
        const w = ((nx + 0.5) * Z - x) ** 2 + ((ny + 0.5) * Z - y) ** 2;
        if (w < weite) { weite = w; beste = ny * m.b + nx; }
      }
    }
    if (beste >= 0) return beste;
  }
  return -1;
}

const haufen = { k: new Float32Array(1 << 18), v: new Int32Array(1 << 18), n: 0 };
function hinein(k, v) {
  let i = haufen.n++;
  while (i > 0) {
    const e = (i - 1) >> 1;
    if (haufen.k[e] <= k) break;
    haufen.k[i] = haufen.k[e]; haufen.v[i] = haufen.v[e]; i = e;
  }
  haufen.k[i] = k; haufen.v[i] = v;
}
function heraus() {
  const oben = haufen.v[0], n = --haufen.n, k = haufen.k[n], v = haufen.v[n];
  let i = 0;
  for (;;) {
    let c = 2 * i + 1;
    if (c >= n) break;
    if (c + 1 < n && haufen.k[c + 1] < haufen.k[c]) c++;
    if (haufen.k[c] >= k) break;
    haufen.k[i] = haufen.k[c]; haufen.v[i] = haufen.v[c]; i = c;
  }
  haufen.k[i] = k; haufen.v[i] = v;
  return oben;
}

function suche(m, start, ziel) {
  const lauf = ++m.lauf, zx = ziel % m.b, zy = (ziel / m.b) | 0;
  if (m.marken.length < 8 && m.frei.length > 6e4) landmarke(m);
  const { marken } = m, amZiel = marken.map((k) => k[ziel]);
  // Leicht überschätzt: spart viele Zellen, der Weg bleibt praktisch gleich gut
  const rest = (i) => {
    const dx = Math.abs((i % m.b) - zx), dy = Math.abs(((i / m.b) | 0) - zy);
    let h = dx + dy - 0.586 * Math.min(dx, dy);
    for (let k = 0; k < marken.length; k++) { const u = Math.abs(marken[k][i] - amZiel[k]); if (u > h) h = u; }
    return h * 1.12;
  };
  haufen.n = 0;
  m.g[start] = 0; m.vor[start] = -1; m.runde[start] = lauf;
  hinein(rest(start), start);
  while (haufen.n) {
    const i = heraus();
    if (i === ziel) break;
    if (m.zu[i] === lauf) continue;
    m.zu[i] = lauf;
    for (let r = 0; r < 8; r++) {
      if (!(m.kanten[i] & (1 << r))) continue;
      const j = i + m.versatz[r];
      if (m.zu[j] === lauf) continue;
      const g = m.g[i] + (r > 3 ? 1.414 : 1) * (m.kosten[i] + m.kosten[j]) * 0.5;
      if (m.runde[j] !== lauf || g < m.g[j]) { m.g[j] = g; m.vor[j] = i; m.runde[j] = lauf; hinein(g + rest(j), j); }
    }
  }
  const zellen = [];
  for (let i = ziel; i >= 0; i = m.vor[i]) zellen.push(i);
  return zellen.reverse();
}

// Kosten der geraden Strecke in Zellen, Infinity wenn etwas im Weg ist
function gerade(id, m, a, b) {
  const l = abstand(a, b), n = Math.max(1, Math.ceil(l / 9));
  let summe = 0;
  for (let i = 0; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n, y = a.y + ((b.y - a.y) * i) / n;
    if (blockiert(id, x, y, 11.9)) return Infinity;
    summe += m.kosten[Math.floor(y / Z) * m.b + Math.floor(x / Z)];
  }
  return ((summe / (n + 1)) * l) / Z;
}

const mitte = (m, i) => ({ x: ((i % m.b) + 0.5) * Z, y: (((i / m.b) | 0) + 0.5) * Z });

export function weg(karte, von, nach) {
  if (![von?.x, von?.y, nach?.x, nach?.y].every(Number.isFinite)) return [];
  const d = daten(karte), m = netz(karte);
  const start = zelleBei(m, von.x, von.y), ziel = zelleBei(m, nach.x, nach.y);
  if (start < 0 || ziel < 0) return [];
  // Liegt das Ziel in einer Wand oder jenseits davon, endet der Weg an der nächsten freien Stelle
  const ende = blockiert(karte, nach.x, nach.y) || gerade(karte, m, mitte(m, ziel), nach) === Infinity ? mitte(m, ziel) : { x: nach.x, y: nach.y };

  const schluessel = start * 1048576 + ziel;
  let punkte = d.speicher.get(schluessel);
  if (!punkte) {
    const zellen = suche(m, start, ziel), p = zellen.map((i) => mitte(m, i));
    punkte = [p[0]];
    // Straffen: so weit wie möglich geradeaus, solange es nicht über teureren Boden führt
    for (let i = 0; i < p.length - 1;) {
      let weiter = i + 1;
      for (let schritt = 2; i + schritt < p.length && schritt <= 48; schritt += schritt < 8 ? 1 : 4) {
        const k = i + schritt;
        if (gerade(karte, m, p[i], p[k]) <= (m.g[zellen[k]] - m.g[zellen[i]]) * 1.04 + 0.1) weiter = k;
      }
      punkte.push(p[weiter]);
      i = weiter;
    }
    if (d.speicher.size > 600) d.speicher.delete(d.speicher.keys().next().value);
    d.speicher.set(schluessel, punkte);
  }
  const ergebnis = punkte.slice(1, -1).map((p) => ({ ...p }));
  if (gerade(karte, m, von, ergebnis[0] ?? ende) === Infinity) ergebnis.unshift({ ...punkte[0] });
  if (ergebnis.length && gerade(karte, m, ergebnis.at(-1), ende) === Infinity) ergebnis.push({ ...punkte.at(-1) });
  ergebnis.push(ende);
  return ergebnis;
}

export function zufallspunkt(karte, viertelId = null, zufall = Math.random) {
  const m = netz(karte);
  if (!m.punkte) {
    m.punkte = new Map([[null, { gehweg: [], sonst: [] }]]);
    const { viertel, boden } = KARTEN[karte];
    for (const v of viertel) m.punkte.set(v.id, { gehweg: [], sonst: [] });
    for (let y = 0; y < m.h; y++) {
      const py = (y + 0.5) * Z, zeile = viertel.filter((v) => py >= v.y && py < v.y + v.h);
      for (let x = 0; x < m.b; x++) {
        const i = y * m.b + x, art = boden[y >> 1][x >> 1];
        if (!m.frei[i] || m.insel[i] !== m.haupt || art === 'a') continue;
        const px = (x + 0.5) * Z, wo = 'pktehs'.includes(art) ? 'gehweg' : 'sonst';
        m.punkte.get(null)[wo].push(i);
        for (const v of zeile) if (px >= v.x && px < v.x + v.b) { m.punkte.get(v.id)[wo].push(i); break; }
      }
    }
  }
  const { gehweg, sonst } = m.punkte.get(viertelId || null) ?? m.punkte.get(null);
  const liste = gehweg.length && (zufall() < 0.88 || !sonst.length) ? gehweg : sonst;
  if (!liste.length) return zufallspunkt(karte, null, zufall);
  return mitte(m, liste[Math.min(liste.length - 1, Math.floor(zufall() * liste.length))]);
}

// ---------- Straßennetz für Fahrzeuge ----------

function strassen(karte) {
  const d = daten(karte);
  if (d.strassen) return d.strassen;
  const { knoten, kanten } = d.karte.strassen;
  const nr = new Map(knoten.map((k, i) => [k.id, i])), nachbarn = knoten.map(() => []);
  const liste = kanten.map(({ von, nach, viertel, art, limit }) => {
    const a = nr.get(von), b = nr.get(nach), l = abstand(knoten[a], knoten[b]);
    nachbarn[a].push({ zu: b, l, art }); nachbarn[b].push({ zu: a, l, art });
    return { a, b, viertel, art, limit };
  });
  // Kanten je Gitterfeld von 400 px, für den nächsten Straßenpunkt
  const gitter = new Map();
  for (const k of liste) {
    const a = knoten[k.a], b = knoten[k.b];
    for (let j = Math.floor(Math.min(a.y, b.y) / 400); j <= Math.floor(Math.max(a.y, b.y) / 400); j++) for (let i = Math.floor(Math.min(a.x, b.x) / 400); i <= Math.floor(Math.max(a.x, b.x) / 400); i++) {
      const n = i + j * 1000;
      if (!gitter.has(n)) gitter.set(n, []);
      gitter.get(n).push(k);
    }
  }
  return (d.strassen = { knoten, nachbarn, kanten: liste, gitter });
}

// Nächste Stelle auf der Straßenmitte: { x, y, d, art, limit, viertel }
export function strassenpunkt(karte, x, y) {
  const s = strassen(karte);
  let beste = null;
  const pruefe = (kanten) => {
    for (const k of kanten) {
      const l = lot(x, y, s.knoten[k.a], s.knoten[k.b]);
      if (!beste || l.d < beste.d) beste = { ...l, ...k };
    }
  };
  const mx = Math.floor(x / 400), my = Math.floor(y / 400);
  for (let r = 0; r < 12; r++) {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r) pruefe(s.gitter.get(mx + i + (my + j) * 1000) ?? []);
    if (beste && beste.d <= r * 400) return beste;
  }
  beste = null;
  pruefe(s.kanten);
  return beste;
}

const dauer = (l, art) => (l * 250) / STRASSENARTEN[art].limit;

function teilstrecke(s, von, nach, zonen) {
  // Zonen, in denen man startet oder ankommt, sind nur teuer statt gesperrt
  const faktor = (p, q) => {
    let f = 1;
    for (const z of zonen) {
      if (lot(z.x, z.y, p, q).d < z.radius) {
        if (abstand(z, von) >= z.radius && abstand(z, nach) >= z.radius) return Infinity;
        f = 8;
      }
    }
    return f;
  };
  const kosten = new Float64Array(s.knoten.length).fill(Infinity), vor = [], ziele = [nach.a, nach.b];
  const direkt = von.a === nach.a && von.b === nach.b;
  let ende = -1, beste = direkt ? dauer(abstand(von, nach), von.art) * faktor(von, nach) : Infinity;
  const schluss = ziele.map((i) => dauer(abstand(s.knoten[i], nach), nach.art) * faktor(s.knoten[i], nach));
  haufen.n = 0;
  for (const i of [von.a, von.b]) {
    const f = faktor(von, s.knoten[i]);
    if (f < Infinity) { kosten[i] = dauer(abstand(von, s.knoten[i]), von.art) * f; hinein(kosten[i], i); }
  }
  // Fertig, sobald alles Offene schon weiter weg ist als der beste Weg zum Ziel
  while (haufen.n) {
    const k = haufen.k[0], i = heraus();
    if (k > Math.fround(kosten[i])) continue;
    if (k * 0.999999 > Math.min(beste, kosten[ziele[0]] + schluss[0], kosten[ziele[1]] + schluss[1])) break;
    for (const { zu, l, art } of s.nachbarn[i]) {
      const c = kosten[i] + dauer(l, art) * (zonen.length ? faktor(s.knoten[i], s.knoten[zu]) : 1);
      if (c < kosten[zu]) { kosten[zu] = c; vor[zu] = { i, art }; hinein(c, zu); }
    }
  }
  ziele.forEach((i, j) => { const c = kosten[i] + schluss[j]; if (c < beste) { beste = c; ende = i; } });
  if (beste === Infinity) return null;
  // art gehört jeweils zum Stück, das zu diesem Punkt hinführt
  const weg = [{ x: nach.x, y: nach.y, art: nach.art }];
  for (let i = ende; i >= 0; i = vor[i]?.i ?? -1) weg.unshift({ x: s.knoten[i].x, y: s.knoten[i].y, art: vor[i]?.art ?? von.art });
  weg.unshift({ x: von.x, y: von.y, art: von.art });
  return weg;
}

// Schnellste Route auf der rechten Fahrspur. von, nach und ueber werden auf die nächste Straße gezogen.
// meiden: [{ x, y, radius = 200 }]
export function strassenweg(karte, von, nach, { ueber = [], meiden = [] } = {}) {
  const halte = [von, ...ueber, nach];
  if (!halte.every((h) => Number.isFinite(h?.x) && Number.isFinite(h?.y))) return [];
  const s = strassen(karte), p = halte.map((h) => strassenpunkt(karte, h.x, h.y));
  const zonen = meiden.map((m) => ({ x: m.x, y: m.y, radius: m.radius ?? 200 }));
  const roh = [];
  for (let i = 1; i < p.length; i++) {
    const teil = teilstrecke(s, p[i - 1], p[i], zonen);
    if (!teil) return [];
    roh.push(...teil);
  }
  const linie = [];
  for (const q of roh) if (!linie.length || abstand(q, linie.at(-1)) > 6) linie.push(q);
  if (linie.length < 2) return linie.map(({ x, y }) => ({ x, y }));
  // Normale nach rechts, dazu der Spurabstand des jeweiligen Stücks
  const stueck = linie.slice(1).map((q, i) => {
    const v = linie[i], l = abstand(v, q);
    return { x: -(q.y - v.y) / l, y: (q.x - v.x) / l, spur: STRASSENARTEN[q.art].spur };
  });
  const ergebnis = [], { breite, hoehe } = KARTEN[karte];
  const rand = (w, felder) => Math.round(Math.max(20, Math.min(felder * FELD - 20, w)));
  linie.forEach((q, i) => {
    const a = stueck[i - 1] ?? stueck[i], b = stueck[i] ?? a, cos = a.x * b.x + a.y * b.y, kreuz = a.x * b.y - a.y * b.x;
    const punkt = (x, y) => ergebnis.push({ x: rand(q.x + x, breite), y: rand(q.y + y, hoehe) });
    if (cos < -0.7) { punkt(a.x * a.spur, a.y * a.spur); punkt(b.x * b.spur, b.y * b.spur); } // Wende
    else if (Math.abs(kreuz) > 0.35) punkt((a.spur * b.y - b.spur * a.y) / kreuz, (b.spur * a.x - a.spur * b.x) / kreuz);
    else { const m = (a.spur + b.spur) / 2 / (1 + cos); punkt((a.x + b.x) * m, (a.y + b.y) * m); }
  });
  return ergebnis;
}

// Haustüren aller Gebäude (x, y begehbar) und Plätze für Gäste vor den Lokalen, Türnahe zuerst
for (const [id, karte] of Object.entries(KARTEN)) {
  karte.tueren = [];
  karte.zuhause = [];
  const frei = (x, y) => !blockiert(id, x, y, 11);
  for (const o of karte.objekte) {
    if (!GEBAEUDE[o.bild]) continue;
    const x = o.x + (TUERLAGE[o.bild] ?? 0);
    let y = o.y + 16;
    while (y < o.y + 70 && blockiert(id, x, y, 13)) y += 6;
    o.tuer = `t${karte.tueren.length + 1}`;
    const t = { id: o.tuer, x, y, bild: o.bild, viertel: viertelBei(id, o.x, o.y - 20)?.id ?? null, wohnungen: WOHNUNGEN[o.bild] ?? 0 };
    if (o.kaeuflich) Object.assign(t, { kaeuflich: true, klasse: o.klasse, parkplatz: o.parkplatz });
    if (o.zuhause) { t.zuhause = o.zuhause; karte.zuhause.push({ id: o.zuhause, viertel: t.viertel, x, y, bild: o.bild, tuer: t.id, parkplatz: o.parkplatz }); }
    karte.tueren.push(t);
  }
  karte.zuhause.sort((a, b) => a.id.slice(8) - b.id.slice(8));
  karte.gaesteplaetze = {};
  karte.lokale = [];
  for (const [ort, o] of Object.entries(karte.orte)) {
    const art = ort.replace(/_\d+$/, '');
    if (!GASTHAUS.test(ort)) continue;
    const t = karte.tueren.find((q) => q.bild.startsWith(art) && Math.abs(q.x - o.x) < 20 && Math.abs(q.y - o.y) < 60), b = GEBAEUDE[t.bild][0] * 24, mitte = t.x - (TUERLAGE[t.bild] ?? 0), plaetze = [];
    if (karte.klassen?.[ort]) karte.lokale.push({ id: ort, art, name: o.name, viertel: t.viertel, x: o.x, y: o.y, klasse: karte.klassen[ort], bild: t.bild, tuer: t.id });
    for (const dy of [22, 48]) for (const s of [-1, 1]) for (let dx = 6; dx < b + 30; dx += 26) {
      const p = { x: Math.round(mitte + s * dx), y: Math.round(t.y - 16 + dy) };
      if (Math.abs(p.x - t.x) > 38 && frei(p.x, p.y)) plaetze.push({ ...p, reihe: dy > 30 ? 2 : s < 0 ? 0 : 1 });
    }
    karte.gaesteplaetze[ort] = plaetze.sort((p, q) => p.reihe - q.reihe || Math.abs(p.x - t.x) - Math.abs(q.x - t.x)).map(({ x, y }) => ({ x, y }));
  }
  if (karte.orte.strand) {
    const plaetze = [];
    for (let y = 0; y < karte.hoehe; y++) for (let x = 0; x < karte.breite; x++) {
      if (karte.boden[y][x] !== 's') continue;
      const p = { x: Math.round((x + 0.2 + streuwert(x, y, 201) * 0.6) * FELD), y: Math.round((y + 0.2 + streuwert(x, y, 202) * 0.6) * FELD) };
      if (Math.hypot(p.x - karte.orte.strand.x, p.y - karte.orte.strand.y) < 620 && streuwert(x, y, 203) < 0.6 && frei(p.x, p.y)) plaetze.push(p);
    }
    karte.gaesteplaetze.strand = plaetze;
  }
}
