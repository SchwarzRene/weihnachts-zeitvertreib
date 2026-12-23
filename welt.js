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
  rathaus: [7, 4], boerse: [6, 4], kasino: [6, 4], bankhaus: [5, 4], autohaus: [6, 4], kaserne: [6, 4], waffenladen: [4, 3],
  radio: [4, 3], piratensender: [3, 2], lagerhalle: [6, 4], fabrik: [6, 4], hangar: [6, 4], labor: [5, 3], huette_a: [3, 2], huette_b: [3, 2], kirche: [4, 4],
};

// Stellfläche der übrigen Dinge in Pixeln, relativ zum Anker. Was fehlt, ist begehbar.
const STAMM = [-9, -13, 18, 13];
const WAGEN = [-54, -40, 108, 38];
const FEST = {
  baum_a: STAMM, baum_b: STAMM, palme_a: STAMM, palme_b: STAMM, kaktus: [-10, -12, 20, 12],
  busch_a: [-15, -14, 30, 13], busch_b: [-15, -14, 30, 13], fels: [-20, -20, 40, 20],
  laterne: [-6, -9, 12, 9], ampel: [-6, -9, 12, 9], bank: [-32, -18, 64, 17], muell: [-13, -16, 26, 16], hydrant: [-8, -10, 16, 10],
  zaun_h: [-24, -8, 48, 8], zaun_v: [-5, -48, 10, 48], kiste: [-20, -28, 40, 28], kisten: [-38, -38, 76, 38],
  fass: [-14, -18, 28, 18], stand_a: [-46, -46, 92, 44], stand_b: [-46, -46, 92, 44], brunnen: [-66, -100, 132, 98],
  schild: [-8, -8, 16, 8], liegestuhl: [-16, -40, 32, 38], telefonzelle: [-20, -34, 40, 34],
  container_a: [-70, -48, 140, 48], container_b: [-70, -48, 140, 48], kran: [-60, -72, 120, 72],
  auto_a: WAGEN, auto_b: WAGEN, auto_c: WAGEN, polizeiauto: WAGEN, auto_v: [-22, -84, 44, 82], flugzeug: [-90, -60, 180, 56],
};
const NIEDRIG = new Set(['bank', 'busch_a', 'busch_b', 'liegestuhl', 'hydrant', 'zaun_h', 'zaun_v', 'muell', 'schild', 'laterne', 'ampel',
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

// Alle Angaben in Feldern, gemessen ab (ox, oy), damit die Stadt samt Umland verschoben werden kann
class Bauplatz {
  constructor(id, name, breite, hoehe, grund, saat, ox = 0, oy = 0) {
    this.karte = {
      id, name, breite, hoehe, boden: [], objekte: [], viertel: [], orte: {}, bauplaetze: [], felder: [], strassen: null, ampeln: [], sperrgebiete: [],
      linien: [], kreuzungen: [], fahrbahn: [], buchten: [],
    };
    this.feld = Array.from({ length: hoehe }, () => Array(breite).fill(grund));
    this.bahn = Array.from({ length: hoehe }, () => Array(breite).fill(null));
    this.unter = Array.from({ length: hoehe }, () => Array(breite).fill(null));
    this.zufall = wuerfel(saat);
    this.gebaeude = [];
    this.raster = new Map();
    this.ox = ox; this.oy = oy;
  }

  px(x) { return Math.round((x + this.ox) * FELD); }
  py(y) { return Math.round((y + this.oy) * FELD); }
  // Bodenart an Weltpixeln
  art(x, y) { return this.feld[Math.floor(y / FELD)]?.[Math.floor(x / FELD)] ?? ' '; }

  flaeche(art, drin, nur = null) {
    this.feld.forEach((zeile, y) => zeile.forEach((alt, x) => {
      if ((!nur || nur.includes(alt)) && drin(x + 0.5 - this.ox, y + 0.5 - this.oy)) { zeile[x] = art; this.unter[y][x] = null; }
    }));
  }

  rechteck(art, x0, y0, x1, y1, nur) { this.flaeche(art, (x, y) => x > x0 && x < x1 && y > y0 && y < y1, nur); }
  ellipse(art, mx, my, rx, ry, nur) { this.flaeche(art, (x, y) => ((x - mx) / rx) ** 2 + ((y - my) / ry) ** 2 < 1, nur); }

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
            if (lot((x + 0.5) * FELD, (y + 0.5) * FELD, v, p).d < R) tun(x, y);
          }
        }
      });
    };
    const male = (r, zeichen, erlaubt) => nahe(r, (x, y) => {
      if (erlaubt && !erlaubt.includes(this.feld[y][x])) return;
      // Was unter einem gemalten Weg lag, braucht die Bühne für die genaue Form am Rand
      this.unter[y][x] = 'ekw'.includes(zeichen) ? this.unter[y][x] ?? this.feld[y][x] : null;
      this.feld[y][x] = zeichen;
    });
    if (art === 'a' && gehweg) male(breite / 2 + gehweg, 'p', 'gdmfstekb');
    male(breite / 2, art, nur ?? (art === 'a' || strasse ? null : 'gdmfseb'));
    if (strasse) nahe(breite / 2, (x, y) => { if (this.feld[y][x] === art && strasse !== 'feld' | !this.bahn[y][x]) this.bahn[y][x] = strasse; });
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
  setze(bild, x, y, mehr = {}) {
    const solide = stellflaeche(bild);
    const o = { bild, x: Math.round(x), y: Math.round(y), solide, ...mehr };
    this.karte.objekte.push(o);
    this.merke(x, y, solide ?? [-8, -8, 16, 8]);
    if (GEBAEUDE[bild]) this.gebaeude.push({ bild, x: o.x, y: o.y, b: GEBAEUDE[bild][0] * FELD });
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

  // Bauplätze: ringsum muss jemand vorbeikommen, deshalb größere Sperrfläche
  plaetze(text) {
    for (const e of text.trim().split(/\s+/)) {
      const [id, x, y, b = 5, h = 4] = e.split(',').map((w, i) => (i ? Number(w) : w));
      const px = this.px(x), py = this.py(y);
      this.karte.bauplaetze.push({ id, x: px, y: py, viertel: this.karte.viertel.find((v) => drinnen(v, px, py)).id, felder: [b, h] });
      const s = hausflaeche([b, h]);
      this.merke(px, py, [s[0] - 46, s[1] - 46, s[2] + 92, s[3] + 92]);
      this.gebaeude.push({ bild: 'bauplatz', x: px, y: py, b: b * FELD });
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
    const { breite, hoehe, orte } = this.karte;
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
    return !Object.values(orte).some((o) => Math.hypot(o.x - x, o.y - y) < 66)
      && !this.gebaeude.some((g) => Math.abs(g.x - x) < 44 && y > g.y - 4 && y < g.y + 90);
  }

  // Hohes direkt vor einer Fassade würde sie verdecken
  vorFassade(x, y) {
    return this.karte.felder.some((p) => Math.abs(p.x - x) < p.felder[0] * 24 + 30 && y > p.y - 10 && y < p.y + 84)
      || this.gebaeude.some((g) => Math.abs(g.x - x) < g.b / 2 + 12 && y > g.y && y < g.y + 150);
  }
  verdecktOrt(x, y) { return Object.values(this.karte.orte).some((o) => Math.abs(o.x - x) < 70 && y > o.y && y < o.y + 150); }

  tuerwege(art = 'k') {
    for (const g of this.gebaeude) {
      if (g.bild === 'bauplatz') continue;
      const x = g.x / FELD - this.ox, y = g.y / FELD - this.oy;
      let n = 0;
      while (n < 5 && 'gdse'.includes(this.art(g.x, g.y + (0.3 + n) * FELD))) n++;
      if (n && n < 5) this.linie(art, 1.15, `${x},${y - 0.3} ${x + 0.12},${y + n / 2} ${x},${y + n + 0.4}`);
    }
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

  strassenmoebel({ autos = 0.5, laternen = 3.6, baeume = [null] }) {
    for (const s of this.karte.linien.filter((l) => l.art === 'a')) {
      const rand = (s.breite / 2) * FELD;
      let weit = 0, seite = 1, naechsteLaterne = 3, naechsterBaum = Infinity, naechstesAuto = 4;
      for (let i = 1; i < s.punkte.length; i++) {
        const a = s.punkte[i - 1], b = s.punkte[i], l = abstand(a, b) || 1;
        const nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l;
        weit += l / FELD;
        const nah = Math.min(99, ...this.karte.kreuzungen.map((k) => abstand(k, b) / FELD));
        if (weit > naechsteLaterne) {
          seite = -seite;
          const x = b.x + nx * seite * (rand + 38), y = b.y + ny * seite * (rand + 38);
          if ('pgd'.includes(this.art(x, y)) && this.platzFrei('laterne', x, y, 2)) this.setze('laterne', x, y);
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
        if (w && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => 'kpaehwtq'.includes(this.art(px + i * w, py + j * w)))) continue;
        if (hoch && (this.vorFassade(px, py) || this.verdecktOrt(px, py))) continue;
        if (this.platzFrei(bild, px, py, hoch ? 26 : stellflaeche(bild) ? 18 : 5)) this.setze(bild, px, py);
      }
    }
  }

  // Aus den Kurven wird ein Netz: Knoten an jeder Kreuzung und etwa alle zwei Felder dazwischen
  strassennetz() {
    const { karte } = this, wege = karte.linien.filter((l) => l.strasse), kreuz = [];
    wege.forEach((a, i) => wege.slice(i + 1).forEach((b) => {
      const treffer = [];
      for (const [u, v] of [[a, b], [b, a]]) {
        for (const p of u.punkte) {
          if (Math.min(...v.grenzen.map((g, i) => (i < 2 ? (i ? p.y : p.x) - g : g - (i > 2 ? p.y : p.x)))) < -FELD) continue;
          for (let j = 1; j < v.punkte.length; j++) {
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
    const innen = (p) => p.x >= 0 && p.y >= 0 && p.x <= karte.breite * FELD && p.y <= karte.hoehe * FELD;
    for (const w of wege) {
      const halt = [], nah = kreuz.map(() => ({ d: Infinity, s: 0 }));
      let s = 0;
      w.punkte.forEach((p, i) => {
        if (i) {
          const v = w.punkte[i - 1], l = abstand(v, p);
          kreuz.forEach((k, j) => { const q = lot(k.x, k.y, v, p); if (q.d < nah[j].d) nah[j] = { d: q.d, s: s + q.t * l }; });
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
        knoten.push({ id, x: Math.round(p.x), y: Math.round(p.y) });
        reihe.push({ s: q, id });
      }
      reihe.sort((a, b) => a.s - b.s);
      for (let i = 1; i < reihe.length; i++) {
        const a = knoten.find((k) => k.id === reihe[i - 1].id), b = knoten.find((k) => k.id === reihe[i].id);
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
      this.karte.orte[id] = { x: this.px(+x), y: this.py(+y), name };
    }
  }

  gesperrt(text) {
    for (const z of text.trim().split('\n')) {
      const [grund, x0, y0, x1, y1] = z.trim().split('|');
      this.karte.sperrgebiete.push({ x: this.px(+x0), y: this.py(+y0), b: (x1 - x0) * FELD, h: (y1 - y0) * FELD, grund });
    }
  }
}

function baueStadt() {
  // Die Innenstadt liegt bei 0..88 x 0..68, rundherum Umland, im Süden das Meer
  const p = new Bauplatz('stadt', 'Puerto Blanco', 116, 88, 'g', 1984, 15, 16);
  // Die Grenzen liegen neben den Straßen, damit jede Straße ganz zu einem Viertel gehört
  p.viertel(`villen|Villenhügel|0|0|44.5|23.2|3|krone
    siedlung|Siedlung|44.5|0|43.5|23.2|1|
    altstadt|Altstadt|0|23.2|31.2|21|2|
    zentrum|Zentrum|31.2|23.2|31|21|3|
    markt|Marktviertel|62.2|23.2|25.8|21|2|vipern
    strand|Strand|0|44.2|32.4|27.8|3|krone
    hafen|Hafen|32.4|44.2|27.6|27.8|1|
    industrie|Industrie|60|44.2|28|27.8|1|vipern
    umland|Umland|-15|-16|116|88|1|`);
  p.orte(`versteck|Dein Versteck|47|17.75
    laden|Eckladen|52.5|17.85
    kontakt|Kontakt am Hafen|50.4|56
    waffen|Waffenladen|80.4|28.2
    polizei|Polizeiwache|35|28.4
    rathaus|Rathaus|43.2|28.2
    boerse|Börse|52.6|28.3
    bank|Banco del Sol|53.4|39.15
    radio|Radio Puerto Blanco|40.1|39.1
    pirat|Piratensender|40.6|47.65
    kasino|Kasino Miramar|23.8|49.75
    autohaus|Autohaus Reyes|56.8|50
    kaserne|Kaserne|62.9|59.7
    flugplatz|Flugplatz|74.6|59.6
    bootssteg|Bootssteg|37|62
    klub|Klub Flamingo|10.4|49.3
    maut|Mautstelle|-9.5|30.5
    wald|Tiefer Wald|10|-5.2
    sumpf|Sumpf|-5.6|33
    klippen|Klippen|92|58.6`);

  // Küste: Sand, dann Meer
  const kueste = (x) => (x < 31 ? 61.8 + Math.sin(x / 3.6) * 1.1 - Math.max(0, x - 27) * 0.5 : x < 60 ? 58 : x < 87 ? 67.3 : 61 + Math.sin(x / 1.7) * 0.8);
  const draussen = (x, y) => x < -0.5 || x > 88.5 || y < -0.3;
  p.flaeche('d', (x, y) => draussen(x, y) && rauschen(x / 6, y / 6, 21) + (y < 0 ? 0.28 : 0) > 0.42);
  p.flaeche('m', (x, y) => x < -1 && x > -8 && y > 23.5 && y < 39.5 + Math.sin(x) && rauschen(x / 3, y / 3, 4) > 0.22);
  p.flaeche('f', (x, y) => x > 87.5 && y > 54.5 + Math.sin(x / 2) && y < 63);
  p.flaeche('s', (x, y) => x < 31.5 && y > 55.4 + Math.sin(x / 4.5 + 1) * 0.6);
  p.rechteck('b', 31, 43, 60, 58);
  p.rechteck('b', 60, 43, 84, 64);
  p.rechteck('g', 39, 43, 42.4, 46.4);
  p.flaeche('w', (x, y) => y > kueste(x));
  for (const e of [[-6.2, 26, 0.9, 1.6], [-6.2, 37.4, 0.9, 1.7], [-1.9, 29.6, 1, 1.5], [-2, 36, 0.9, 1.3]]) p.ellipse('w', ...e);
  p.ellipse('e', 64, 12.7, 6, 1.3);
  p.ellipse('e', 48, 12.4, 3, 1.1);

  // Ringstraße außen, dazwischen Querverbindungen: Zu jedem Punkt führen mehrere Wege
  const strasse = (art, ...kurven) => kurven.forEach((k) => p.linie('a', art === 'schnell' ? 4 : 3, k, { strasse: art, gehweg: art === 'schnell' ? 0 : 1 }));
  p.linie('e', 2, '42.2,-4.4 30,-5 18,-3.4 6,-4.4 -2,0 -4.4,8 -4.2,20.4', { strasse: 'feld' });
  p.linie('e', 2, '42.2,-4.4 56,-3.4 72,-5.2 85,-3.6 91,4 90.4,20.4', { strasse: 'feld' });
  p.linie('e', 2, '-4.2,20.4 -4.6,30 -3.6,41.6', { strasse: 'feld' });
  p.linie('e', 2, '90.4,20.4 91.4,30 90.4,41.6 92,50 91.4,57', { strasse: 'feld' });
  p.linie('e', 2, '-3.6,41.6 -4.4,50 -1.6,56.4', { strasse: 'feld' });
  strasse('schnell', '-16,52 -11,47.4 -9.5,41.6 -9.5,30 -9.6,12 -8.2,-3 -1,-9.4 20,-10.4 42.2,-9.8 70,-10.6 87,-9 95.4,-1 96.6,14 96.4,41.6 98,50 103,54');
  strasse('neben', '3,20.4 2.8,14 5,9.8 12,8.1 28,8.5 42,8.1 58,8.5 74,8.2 82.6,9.4 85.4,13 85.2,20.4', '3,20.4 2.6,30 3.2,41.6', '85.2,20.4 85.6,30 85,41.6',
    '42,20.6 41.8,14 42,8.1 42.4,0 42.2,-9.8', '3.2,41.6 3.4,47 6.6,51.2 14,52.3', '76,52.4 82.6,51.4 85.2,47.6 85,41.6',
    '68.6,52.2 68.3,57 69.4,60.6 72.4,62 77.4,62 80.6,60 81,57 80.6,51.8');
  strasse('haupt', '-9.6,20.4 3,20.4 14,20.4 29,20.7 42,20.6 56,20.4 70,20.7 85.2,20.4 96.6,20.4', '-9.5,41.6 3.2,41.6 15,41.9 29,41.6 45,41.5 59,41.7 73,41.5 85,41.6 96.4,41.6',
    '29,20.7 28.4,30 29,41.6 29.4,46 29.8,52.3', '59.4,20.4 59.6,30 59.4,41.7', '45,41.5 45.4,46 45.2,52.2', '14,52.3 30,52.3 45,52.2 60,52.1 76,52.4');
  p.rechteck('r', 60, 64, 87, 67);
  p.strassennetz();
  p.ampelnSetzen(p.karte.kreuzungen.filter((k) => k.arme > 2 && k.arten.filter((a) => a === 'haupt').length > 1 || (k.arten.includes('haupt') && k.arten.length > 2 && !k.arten.includes('feld'))));

  p.ellipse('t', 15.4, 31.4, 5.8, 3, 'gek');
  p.rechteck('t', 32.4, 28, 56, 33, 'g');
  p.flaeche('k', (x, y) => x > 62.4 && x < 78.6 && y > 28 && y < 33.4 + Math.sin(x) * 0.6, 'g');
  for (const w of ['10.6,22.6 10.5,27 12,30', '18.4,22.6 18.2,27 17.6,30', '20,32 22.4,29.4 26.2,28.8', '10,32 6.5,29.4 5,29.2', '14.9,34 14.8,37 14.8,40',
    '39.2,22.6 39,25 39.2,28.6', '48.2,22.6 48.1,25 48.2,28.6', '37.4,32 37.4,36 37.3,39.8', '43,32 43,36 42.9,39.6', '50,32 50,36 49.9,39.8', '32.8,30.4 30.6,30.4', '55.6,30.4 57.4,30',
    '61.6,30.6 63,30.8', '66.1,22.6 66.1,25 66,29', '65.9,33 65.9,36 65.9,39.6', '73.2,33 72.9,36 73,39.6', '78,31 80,31.6 83.4,31.2',
    '7.6,54.2 10,56.6 16,57.2 19.6,56.6 20.2,54.4', '12.2,57 12,59 12,60', '38.6,12.6 32,11.6 24,12 15,11.6 7.6,12.8', '14.3,18 14.2,14.6 15,11.6', '30.8,18.4 30.6,15 30,11.6']) p.linie('k', 1.5, w);
  p.linie('e', 1.4, '44.6,12.6 52,12.2 58,12.4 66,12.6 74,12.3 82.6,13.4');
  p.linie('e', 1.2, '50,18 50,15 49.6,12.4'); p.linie('e', 1.2, '61.7,18 61.6,15 62,12.4'); p.linie('e', 1.2, '72.6,18 72.6,15 72,12.4');
  p.linie('e', 1.3, '10,-4 10,-6 6.6,-6.8'); p.linie('e', 1.3, '-4.4,33 -6.2,33.2'); p.linie('e', 1.6, '91.4,56 92,58.4 90,59.4');

  p.rechteck('h', 11, 60, 13, 67);
  p.rechteck('h', 36, 58, 38, 64);
  p.rechteck('h', 52, 58, 54, 65);
  for (const [x0, y0, x1, y1] of [[13, 1, 14, 4], [29, 1, 30, 4], [37, 1, 38, 4], [22, 14, 23, 16]]) {
    p.rechteck('t', x0 - 1, y0 - 1, x1 + 1, y1 + 1, 'gd');
    p.rechteck('q', x0, y0, x1, y1);
  }

  p.plaetze(`b1,18,5 b2,26.6,17.3 b3,59.4,5.2 b4,58.4,17.2 b5,21.6,27.6 b6,23.2,38.4 b7,34.4,38.4 b8,46.4,38.2
    b9,75.2,27.6 b10,69.4,38.4 b11,16.6,49.2 b12,25,59.8 b13,36.2,49.2 b14,50.6,49.2 b15,69.6,49.2 b16,76.4,49.2 b_flug,76.4,5,14,5`);
  p.liste(`villa 9,4.9 25,5 33.4,4.9 10,17 18.4,17.3 35.2,17.6;
    haus_a 47.6,5.1 75.2,17.4 7.9,27.4; haus_b 64.2,17.4 80.2,38.6 7.8,38.4; haus_c 65,5.2 80,17.4 7.8,34; haus_c 64,38.6 23.6,33.1; wohnblock_a 53.4,5.1; wohnblock_b 69.6,17.5;
    versteck 47,17.1; eckladen 52.5,17.2; kirche 14.5,27.5; laden_a 12.4,38.8 64.2,27.5; radio 40.1,38.4; piratensender 40.6,47; laden_b 17.4,38.9 68.9,27.5 75.6,38.4;
    rathaus 43.2,27.5; polizei 35,27.7; boerse 52.6,27.6; bankhaus 53.4,38.5; waffenladen 80.4,27.5; klub 10.4,48.6; kasino 23.8,49.1;
    autohaus 56.8,49.3; fabrik 63.4,49.2; kaserne 62.9,59; hangar 74.6,58.9`);
  p.tuerwege();
  p.liste('mautstelle -9.5,30');

  p.liste(`brunnen 15.4,32.8 44.6,32.2; frachter 45,64.8; boot 34.4,63 39.6,61 50.4,63 14.6,65 27,66.6; flugzeug 84,63.6;
    kran 41.2,57.7 57,57.7; container_a 33.8,55.8 40.9,49.3 47.4,56 47.6,57.5 58.4,55.8 73,56.6; container_b 33.9,57.3 40.5,44.7 78,46.4;
    polizeiauto 33.4,29.7 36.8,29.7; telefonzelle 26.2,26 56.6,28 62.1,34.8 45,18 7.4,55; schild 32.4,45 62.2,45 9,55.4 62.6,35.6 -8.2,20.8;
    bank 12.4,34 18.6,34 11.4,30.4 19,30.6 39.8,32.2 39.6,30 49.4,32.2 47,30 54.4,32.2 34,32.2 9.4,56 17.6,56.4 22,13.2 35,13;
    stand_a 64,30.4 69,30.4 75.6,30.6 66.4,33 8,58 15.4,58.8; stand_b 66.4,30.3 72.4,30.3 63.8,33 70.4,33.2 75.6,33.4 18.4,58.4;
    kisten 33,45.4 42.4,56 48.6,46.2 60.6,55.6 70.8,45.6 58.8,46 77.8,33.2 62.8,34.4 72.2,55.4; kiste 38.6,56.2 52.2,56.4 54.6,57.4 40.6,46.4 66,33.9 69.2,31.8 77.6,29.8 36.6,60 53.5,61 67.4,47 77,55.6;
    fass 43.2,55.8 43.8,56.2 49.4,46.6 61.6,45 62,45.6 61.5,46.2 66.4,55.6 76.4,55 76.9,55.3 72.8,46 73.2,46.6 37.6,63.4 52.4,64.4;
    muell 45.2,5.6 50.4,5.4 49.4,17.4 55,17.6 62,17.6 66.6,17.8 72.5,17.8 26,38.8 50.4,38.9 37.4,38.8 78,38.8 61.8,38.9 62,28 31.4,28.8;
    hydrant 32.2,23 62.6,43.9 13,17.8 62.3,39 45,10.8; kaktus 31.8,17.8 23.6,17.8 6.6,30.4 88.8,25 94,33 93.6,24 88.6,36;
    baum_a 33.4,34.4 36.2,34.4 39.6,34.8 41.4,34.6 45,34.2 52,34.4 55,34.2 9.8,29.6 21.4,34.6 25.4,35; palme_a 38,31.4 50.6,31 55.4,30 33.4,30.4 10.2,34.6 20.8,30.2 48.6,34.6;
    palme_b 19.6,59.6 22,61.6 28.6,59 3,58.6 6.4,59.6 14.6,60.4 1,57 29,56.6 27.9,56;
    fels 89,60 90.6,60.3 93.6,59.8 95,60.6 97,60 99,60.4 88.4,57 94.6,57.4`, true);
  p.liste('laterne 33,57.9 38.8,57.9 43.6,57.9 48,57.9 51.6,57.9 60,57.9 11.2,62 12.9,65.8 36.2,61 37.9,63.8 52.2,61 53.9,64.8 11.6,34.5 19.2,34.5 13,30.2 17.8,30.2 41.2,32.4 48,32.4 36,32.4 52.4,32.4 65,31.4 71,31.4 77,31.6 8.4,56.4 13,58 18.8,57.6 21,49.9 26.6,49.9 7.8,49.2 13,49.2 61,60.4 71.4,59.4 77.6,59.4 44.8,17.9 55.4,18.2 -7,28.4 -12,32', true);

  // Zäune um die Villengärten
  for (const [x0, x1, y] of [[5.6, 6, 5.1], [21, 21.4, 5.2], [36.6, 38, 5.1], [5.6, 7, 17.2], [21.6, 23.6, 17.5], [31.6, 32, 17.7], [38.4, 39, 17.6]]) {
    for (let x = x0 + 0.5; x <= x1 + 0.5; x++) if (p.platzFrei('zaun_h', p.px(x), p.py(y), -4) && !'kpa'.includes(p.art(p.px(x), p.py(y - 0.1)))) p.setze('zaun_h', p.px(x), p.py(y));
  }

  p.strassenmoebel({ autos: 0.75, baeume: ['palme_a', 'palme_b', 'baum_a', null, null] });
  const arm = ['muell', 'fass', 'kiste', 'busch_a', 'blumen', null, null], gruen = ['busch_a', 'busch_b', 'blumen', 'blumen', 'blumen'];
  p.vorgaerten((g) => {
    const x = g.x / FELD - 15, y = g.y / FELD - 16;
    if (/lager|fabrik|hangar|kaserne|autohaus/.test(g.bild)) return ['fass', 'kiste', null, null];
    if (x > 42 && y < 20) return arm;
    return y > 41 ? ['busch_b', 'blumen'] : gruen;
  });

  // Strandleben in lockeren Reihen
  p.streue(1.6, 0, (x, y, f, n) => (f === 's' && x > 0 && y < kueste(x) - 1.2 && y > 58.4 && n < 0.6 ? 'liegestuhl' : null));
  p.streue(1.5, 0.35, (x, y, f, n) => (f === 's' && y < kueste(x) - 0.5 ? (n < 0.3 ? auswahl(['palme_a', 'palme_b'], n / 0.3) : n > 0.93 ? 'fels' : null) : null));
  // Umland: dichter Wald, im Sumpf spärlicher
  p.streue(1.15, 0.75, (x, y, f, n) => {
    if (f === 'm') return n < 0.16 ? auswahl(['baum_b', 'palme_b'], n / 0.16) : null;
    if (f !== 'd') return null;
    const dichte = 0.42 + 0.7 * Math.max(0, rauschen(x / 4, y / 4, 8) - 0.3);
    return n > dichte ? null : auswahl(['baum_a', 'baum_b', 'baum_b', 'baum_a', 'palme_a'], n / dichte);
  });
  // Bäume in Gruppen, am Kartenrand dichter
  p.streue(1.3, 0.5, (x, y, f, n) => {
    if (f !== 'g') return null;
    const dichte = (draussen(x, y) ? 0.12 : 0.2) + 0.85 * Math.max(0, rauschen(x / 5, y / 5, 3) - 0.28);
    if (n > dichte) return null;
    return auswahl(y > 41 || (x < 42 && y < 20) ? ['palme_a', 'baum_a', 'palme_b', 'baum_b'] : ['baum_a', 'baum_b', 'baum_a', 'baum_b', 'palme_a'], n / dichte);
  });
  p.streue(0.92, 0.3, (x, y, f, n) => {
    if (f === 's' || f === 'f') return n < 0.03 ? 'fels' : n > 0.965 ? 'busch_b' : null;
    if (f === 'b') return n < 0.02 ? 'fass' : n > 0.985 ? 'kiste' : null;
    if (f === 'm') return n < 0.3 ? 'busch_b' : n > 0.95 ? 'blumen' : null;
    if (f === 'd') return n < 0.22 ? auswahl(['busch_a', 'busch_b'], n / 0.22) : n > 0.97 ? 'fels' : n > 0.86 ? 'blumen' : null;
    if (f !== 'g') return null;
    const bunt = rauschen(x / 3, y / 3, 9);
    if (n < 0.08 + bunt * 0.26) return 'blumen';
    if (n > 0.82) return n > 0.985 ? 'fels' : auswahl(['busch_a', 'busch_b'], (n - 0.82) / 0.165);
    return null;
  });
  p.gesperrt(`Militärgelände|59.9|55|65.9|61
    Polizeihof|32|23.6|38|30
    Fußgängerzone|38|28|56|33
    Kirchplatz|9.8|28.6|21|34.4
    Marktplatz|62.4|28.4|78.6|33.8
    Strand|0|56.5|30|62
    Rollfeld|60|64.5|87|67.5`);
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
    laterne 13.8,26.2 19.6,26.3 4,29.8 9,30 18,30 15.4,14.4 30.4,11.6 31.6,22.8 37.2,24.6 32.6,18.4 22.2,16.3 28.2,25.4 27.4,13.6;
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
    labor|Berglabor|52.5|9.8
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
  p.linie('e', 2, '46.75,20.6 46.2,15.6 47.4,11.8 52.6,10.9', piste);
  p.linie('e', 1.3, '40.4,16.4 40.4,20'); p.linie('e', 1.2, '19.5,27.6 14.4,27.4');
  p.rechteck('h', 26, 19, 33, 22, 'wgdef');
  p.rechteck('h', 24, 37, 31, 40, 'wgdef');
  p.strassennetz();
  p.aecker('h1,7.5,9.4 h2,19,9.4 h3,7.5,16.8 h4,19,16.8 h5,41,32.4 h6,52.5,32.4 h7,41,40 h8,52.5,40', [8, 5]);
  p.liste(`hangar 8,34.6; versteck 19.5,26.6; labor 52.5,9;
    huette_a 37,12.6 36.4,17.8 50.6,18.6; huette_b 42.4,12.4 54.6,17.6;
    flugzeug 8.4,41.6; brunnen 40.4,14.8; stand_a 43.4,16.4; boot 27.4,33.6;
    kisten 12,34.4 55.8,10.2; kiste 22.2,27.4 49.4,9.4; fass 4.4,35 55.8,8.8 22.4,26.4 38.8,18; bank 38.6,18.4;
    laterne 11.6,35.4 4,40 12,40 20,40 38,16 43,18.6 49.8,11.8 33.6,18.8 25.4,22.6 17,28; schild 15.2,23 45.2,18.8`);
  p.vorgaerten((g) => (/huette/.test(g.bild) ? ['blumen', 'busch_a', null] : ['fass', 'busch_b', null]));
  p.streue(1.2, 0.6, (x, y, f, n) => {
    if (f === 'f') return n < 0.4 ? 'fels' : n > 0.93 ? 'baum_b' : null;
    const rand = x < 2 || x > 57 || y < 3 || y > 44, dichte = rand ? 0.9 : f === 'd' ? 0.72 : f === 'g' ? 0.1 : 0;
    return n < dichte ? auswahl(['baum_b', 'baum_a', 'baum_b', 'baum_a', 'palme_b'], n / dichte) : null;
  });
  p.streue(0.9, 0.2, (x, y, f, n) => (!'gd'.includes(f) ? null : n < 0.2 ? auswahl(['busch_a', 'busch_b'], n / 0.2) : n < 0.36 ? 'blumen' : n > 0.975 ? 'fels' : null));
  return p.fertig();
}

export const KARTEN = { stadt: baueStadt(), plantage: bauePlantage(), hochland: baueHochland() };

// ---------- Kollision ----------

const kollision = new Map();

function daten(id) {
  if (kollision.has(id)) return kollision.get(id);
  const karte = KARTEN[id];
  if (!karte) throw new Error(`Unbekannte Karte: ${id}`);
  const felder = Array.from({ length: karte.breite * karte.hoehe }, () => null);
  for (const o of [...karte.objekte, ...karte.bauplaetze.map((p) => ({ ...p, solide: hausflaeche(p.felder), bild: 'bauplatz' }))]) {
    if (!o.solide) continue;
    const [sx, sy, b, h] = o.solide;
    const r = { x0: o.x + sx, y0: o.y + sy, x1: o.x + sx + b, y1: o.y + sy + h, hoch: !NIEDRIG.has(o.bild) };
    for (let j = Math.max(0, Math.floor(r.y0 / FELD)); j <= Math.min(karte.hoehe - 1, Math.floor(r.y1 / FELD)); j++) {
      for (let i = Math.max(0, Math.floor(r.x0 / FELD)); i <= Math.min(karte.breite - 1, Math.floor(r.x1 / FELD)); i++) {
        (felder[j * karte.breite + i] ??= []).push(r);
      }
    }
  }
  const nass = Uint8Array.from(karte.boden.join(''), (z) => (z === 'w' || z === 'q' ? 1 : 0));
  const d = { karte, felder, nass, netz: null, strassen: null, speicher: new Map() };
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
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      frei[y * b + x] = blockiert(id, (x + 0.5) * Z, (y + 0.5) * Z, 12) ? 0 : 1;
      kosten[y * b + x] = BODEN[d.karte.boden[y >> 1][x >> 1]].kosten;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      const i = y * b + x;
      if (!frei[i]) continue;
      RICHTUNG.forEach(([dx, dy], r) => {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= b || ny >= h || !frei[ny * b + nx]) return;
        if (r > 3 && !(frei[y * b + nx] && frei[ny * b + x])) return;
        // Schmale Ecken zwischen zwei freien Zellen aussortieren
        if (!blockiert(id, (x + 0.5 + dx / 2) * Z, (y + 0.5 + dy / 2) * Z, 12)) kanten[i] |= 1 << r;
      });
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
    b, h, frei, kosten, kanten, insel, versatz, haupt: groesse.indexOf(Math.max(...groesse)), lauf: 0, punkte: new Map(),
    g: new Float32Array(n), vor: new Int32Array(n), runde: new Uint32Array(n), zu: new Uint32Array(n),
  };
  return d.netz;
}

function zelleBei(m, x, y) {
  const cx = Math.max(0, Math.min(m.b - 1, Math.floor(x / Z))), cy = Math.max(0, Math.min(m.h - 1, Math.floor(y / Z)));
  const gut = (i) => m.frei[i] && m.insel[i] === m.haupt;
  if (gut(cy * m.b + cx)) return cy * m.b + cx;
  for (let r = 1; r < 40; r++) {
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
  // Leicht überschätzt: spart viele Zellen, der Weg bleibt praktisch gleich gut
  const rest = (i) => {
    const dx = Math.abs((i % m.b) - zx), dy = Math.abs(((i / m.b) | 0) - zy);
    return (dx + dy - 0.586 * Math.min(dx, dy)) * 1.12;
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

  const schluessel = start * 65536 + ziel;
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
  if (!m.punkte.has(viertelId)) {
    const gehweg = [], sonst = [];
    for (let i = 0; i < m.frei.length; i++) {
      if (!m.frei[i] || m.insel[i] !== m.haupt) continue;
      const { x, y } = mitte(m, i);
      if (viertelId && viertelBei(karte, x, y).id !== viertelId) continue;
      const art = bodenBei(karte, x, y);
      if ('pktehs'.includes(art)) gehweg.push(i); else if (art !== 'a') sonst.push(i);
    }
    m.punkte.set(viertelId, { gehweg, sonst });
  }
  const { gehweg, sonst } = m.punkte.get(viertelId);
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
  return (d.strassen = { knoten, nachbarn, kanten: liste });
}

// Nächste Stelle auf der Straßenmitte: { x, y, d, art, limit, viertel }
export function strassenpunkt(karte, x, y) {
  const s = strassen(karte);
  let beste = null;
  for (const k of s.kanten) {
    const l = lot(x, y, s.knoten[k.a], s.knoten[k.b]);
    if (!beste || l.d < beste.d) beste = { ...l, ...k };
  }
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
  const kosten = new Float64Array(s.knoten.length).fill(Infinity), vor = [], offen = new Set();
  for (const i of [von.a, von.b]) {
    const f = faktor(von, s.knoten[i]);
    if (f < Infinity) { kosten[i] = dauer(abstand(von, s.knoten[i]), von.art) * f; offen.add(i); }
  }
  while (offen.size) {
    let i = -1;
    for (const k of offen) if (i < 0 || kosten[k] < kosten[i]) i = k;
    offen.delete(i);
    for (const { zu, l, art } of s.nachbarn[i]) {
      const c = kosten[i] + dauer(l, art) * faktor(s.knoten[i], s.knoten[zu]);
      if (c < kosten[zu]) { kosten[zu] = c; vor[zu] = { i, art }; offen.add(zu); }
    }
  }
  const direkt = von.a === nach.a && von.b === nach.b;
  let ende = -1, beste = direkt ? dauer(abstand(von, nach), von.art) * faktor(von, nach) : Infinity;
  for (const i of [nach.a, nach.b]) {
    const c = kosten[i] + dauer(abstand(s.knoten[i], nach), nach.art) * faktor(s.knoten[i], nach);
    if (c < beste) { beste = c; ende = i; }
  }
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
