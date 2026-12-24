// Zu Fuß durch den Verkehr: gerade oder am Zebrastreifen über die Straße, am Bordstein warten, um stehende Autos herum.
// Ohne DOM. Gebraucht werden vom Imperium nur logistik.fahrzeuge, logistik.faehrtHier (wenn es das gibt) und fahren.autos.
// Am Zebrastreifen steht figur.k.quert auf true, solange jemand warten oder hinüber will. Nur dann halten Autos für Leute am Bordstein.

import { FELD, KARTEN, blockiert } from './welt.js';
import { schaue } from '../regeln/figuren.js';

const STADT = KARTEN.stadt, { fahrbahn } = STADT;
const SEHWEITE = 1000, RAND = 13;                 // so weit schaut man die Straße hinunter, so viel Platz bleibt zum Blech
const LANG = { bus: 52, laster: 46, lkw: 46 };    // halbe Länge, sonst wie ein Personenwagen
const strasse = (x, y) => Boolean(fahrbahn[Math.floor(y / FELD)]?.[Math.floor(x / FELD)]);
const weite = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const aufStrasse = (p) => strasse(p.x, p.y);

/** Vom Punkt p in Richtung (ux, uy) über die Straße bis auf den Gehweg gegenüber. */
function hinueber(p, ux, uy, hoechstens = 300) {
  let drauf = false;
  for (let r = 6; r <= hoechstens; r += 6) {
    const x = p.x + ux * r, y = p.y + uy * r;
    if (strasse(x, y)) drauf = true;
    else if (drauf) { const q = { x: x + ux * 8, y: y + uy * 8 }; return strasse(q.x, q.y) || blockiert('stadt', q.x, q.y, 12) ? null : { ...q, weit: r }; } else if (r > 48) return null;
  }
  return null;
}

function gehweg(a, b) {
  const n = Math.ceil(weite(a, b) / 16);
  for (let i = 0; i <= n; i++) { const x = a.x + ((b.x - a.x) * i) / (n || 1), y = a.y + ((b.y - a.y) * i) / (n || 1); if (strasse(x, y) || blockiert('stadt', x, y, 12)) return false; }
  return true;
}

/** Dieselben Zebrastreifen, die buehne.js malt, als Paar von Bordsteinen. */
export const ZEBRA = [];
for (const k of STADT.kreuzungen) {
  if (k.arme < 3 || k.arten.includes('feld') || k.arten.includes('schnell')) continue;
  for (const l of STADT.linien) {
    if (l.art !== 'a') continue;
    let nr = -1, d = 60;
    l.punkte.forEach((p, i) => { const w = weite(p, k); if (w < d) { d = w; nr = i; } });
    if (nr < 0) continue;
    for (const s of [1, -1]) {
      let weit = 0, vor = k;
      for (let i = nr + s; l.punkte[i]; i += s) {
        const p = l.punkte[i], w = weite(p, vor);
        weit += w;
        if (weit > 104) {
          const ux = -(p.y - vor.y) / w, uy = (p.x - vor.x) / w, a = hinueber(p, ux, uy, 180), b = hinueber(p, -ux, -uy, 180);
          if (a && b) ZEBRA.push({ x: p.x, y: p.y, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } });
          break;
        }
        vor = p;
      }
    }
  }
}

const RICHTUNGEN = Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)]);
function kuerzeste(p) {
  let beste = null;
  for (const [ux, uy] of RICHTUNGEN) { const q = hinueber(p, ux, uy, beste ? beste.weit : 300); if (q && (!beste || q.weit < beste.weit)) beste = q; }
  return beste;
}

/** Die beste Stelle, um von e nach x auf die andere Seite zu kommen. Ein Zebrastreifen ist bis zu 240 Pixel Umweg wert. */
function stelle(e, x, schraeg) {
  let beste = null, kosten = Infinity;
  const nimm = (weg, preis) => { if (preis < kosten) { kosten = preis; beste = weg; } };
  const p = kuerzeste(e);
  if (p && schraeg <= p.weit * 1.15 + 10) nimm([e, x], schraeg);
  if (p && gehweg(p, x)) nimm([e, p, x], p.weit + weite(p, x));
  const q = kuerzeste(x);
  if (q && gehweg(e, q)) nimm([e, q, x], q.weit + weite(q, e));
  const nah = ZEBRA.filter((z) => Math.abs(z.x - e.x) < 420 && Math.abs(z.y - e.y) < 420), drueben = [];
  for (const z of nah) {
    const [a, b] = weite(z.a, e) < weite(z.b, e) ? [z.a, z.b] : [z.b, z.a], bis = weite(e, a) + weite(a, b) - 240;
    if (bis + weite(b, x) >= kosten || !gehweg(e, a)) continue;
    if (gehweg(b, x)) nimm([e, a, b, x], bis + weite(b, x)); else drueben.push([z, a, b, bis]);
  }
  // Schräg gegenüber an der Kreuzung: zwei Zebrastreifen nacheinander
  for (const [z, a, b, bis] of drueben) for (const y of nah) {
    if (y === z) continue;
    const [c, d] = weite(y.a, b) < weite(y.b, b) ? [y.a, y.b] : [y.b, y.a], preis = bis + weite(b, c) + weite(c, d) + weite(d, x) - 160;
    if (preis < kosten && gehweg(b, c) && gehweg(d, x)) nimm([e, a, b, c, d, x], preis);
  }
  return beste;
}

/** Stehplätze liegen nicht auf der Fahrbahn: sonst der nächste Fleck am Rand. */
export function vomAsphalt(p) {
  if (!strasse(p.x, p.y)) return p;
  for (let r = 24; r <= 192; r += 24) for (const [ux, uy] of RICHTUNGEN) { const x = p.x + ux * r, y = p.y + uy * r; if (!strasse(x, y) && !strasse(x + ux * 10, y + uy * 10) && !blockiert('stadt', x, y, 12)) return { ...p, x: x + ux * 6, y: y + uy * 6 }; }
  return p;
}

/** Ersetzt lange, schräge Stücke auf der Fahrbahn durch eine kurze Querung. */
export function querungen(von, pfad) {
  if (von.k?.plantSelbst) return pfad;   // Bewohner.laufen ruft das nach dem Versetzen der Wegpunkte selbst auf
  // Wer schon auf der Fahrbahn steht (nach einer Flucht) und sie entlanglaufen würde, geht erst an den Rand und plant dort neu
  if (strasse(von.x, von.y)) {
    let weit = 0, v = von;
    for (const p of pfad) { const n = Math.ceil(weite(v, p) / 12) || 1; let i = 1; for (; i <= n && strasse(v.x + ((p.x - v.x) * i) / n, v.y + ((p.y - v.y) * i) / n); i++) weit += 12; if (i <= n) break; v = p; }
    const rand = weit > 170 ? vomAsphalt(von) : von;
    if (rand !== von) return [{ x: rand.x, y: rand.y }];
  }
  const raus = [];
  let vor = von, e = null, weit = 0, halt = null;
  for (const p of pfad) {
    const l = weite(vor, p), n = Math.max(1, Math.ceil(l / 12));
    let zuletzt = vor;
    for (let i = 0; i <= n; i++) {
      const q = { x: vor.x + ((p.x - vor.x) * i) / n, y: vor.y + ((p.y - vor.y) * i) / n };
      if (strasse(q.x, q.y)) { if (!e && !strasse(zuletzt.x, zuletzt.y)) { e = zuletzt; weit = 0; halt = raus.length; } if (e) weit += l / n; }
      else if (e) {
        const neu = weit > 24 && stelle(e, q, weit);
        if (neu) { raus.length = halt; raus.push(...neu.map((s) => ({ x: s.x, y: s.y }))); }
        e = null;
      }
      zuletzt = q;
    }
    raus.push({ x: p.x, y: p.y });
    vor = p;
  }
  return raus;
}

/** Was gerade auf der Straße fährt und steht. Einmal je Takt auffrischen, dann für alle Fußgänger fragen. */
export class Verkehr {
  autos = [];
  #n = 0;

  auffrischen(imperium) {
    this.imperium = imperium; this.#n = 0;
    for (const f of imperium.logistik?.fahrzeuge?.values?.() ?? []) { const l = Math.hypot(f.hx, f.hy) || 1; this.#merken(f, f.hx / l, f.hy / l, f.tempo, f.art); }
    for (const a of imperium.fahren?.autos?.values?.() ?? []) if (a.karte === 'stadt') {
      const v = Math.hypot(a.vx, a.vy);
      if (v > 12) this.#merken(a, a.vx / v, a.vy / v, v, a.art); else this.#merken(a, Math.cos(a.winkel), Math.sin(a.winkel), 0, a.art);
    }
    this.autos.length = this.#n;
  }
  #merken(p, ux, uy, tempo, art) {
    if (!Number.isFinite(p.x + p.y + ux + uy)) return;
    const c = this.autos[this.#n++] ??= {};
    c.x = p.x; c.y = p.y; c.ux = ux; c.uy = uy; c.v = Number.isFinite(tempo) ? Math.abs(tempo) : 0; c.l = LANG[art] ?? 32; c.b = 17;
  }

  /** Reicht die Lücke, um mit `tempo` von p nach q zu kommen? Mit `knapp` zählt nur, wer einen wirklich träfe. */
  frei(p, q, tempo, knapp = false) {
    const l = weite(p, q) || 1, ux = (q.x - p.x) / l, uy = (q.y - p.y) / l, dauer = l / tempo;
    for (const c of this.autos) {
      const rx = c.x - p.x, ry = c.y - p.y;
      if (c.v < 12 || rx > SEHWEITE || rx < -SEHWEITE || ry > SEHWEITE || ry < -SEHWEITE) continue;
      const bis = dauer + (knapp ? 0 : 0.8);
      for (let t = 0; t <= bis; t += 0.15) {
        const x = rx + c.ux * c.v * t, y = ry + c.uy * c.v * t, laengs = x * ux + y * uy, quer = Math.abs(y * ux - x * uy);
        if (quer < c.l + 16 && laengs > -c.b - 10 && laengs < l + c.b && (!knapp || Math.abs(laengs - Math.min(l, tempo * t)) < 46)) return false;
      }
    }
    const { logistik } = this.imperium ?? {};
    return knapp || !logistik?.faehrtHier || ![0.25, 0.75].some((a) => logistik.faehrtHier(p.x + (q.x - p.x) * a, p.y + (q.y - p.y) * a, dauer + 0.8));
  }

  /** Steckt der Punkt in einem Auto? */
  auto(x, y, rand = 0, nurStehend = false) {
    for (const c of this.autos) {
      const rx = x - c.x, ry = y - c.y;
      if (rx > 80 || rx < -80 || ry > 80 || ry < -80 || (nurStehend && c.v > 25)) continue;
      if (Math.abs(rx * c.ux + ry * c.uy) < c.l + rand && Math.abs(ry * c.ux - rx * c.uy) < c.b + rand) return c;
    }
    return null;
  }

  /** Weg um das stehende Auto c: eine oder zwei Ecken, sonst null. */
  #herum(f, c, ziel) {
    const a = c.l + RAND + 5, b = c.b + RAND + 5;
    const ecken = [[a, b], [-a, b], [-a, -b], [a, -b]].map(([u, w]) => ({ x: c.x + c.ux * u - c.uy * w, y: c.y + c.uy * u + c.ux * w }));
    const geht = (p, q) => {
      const n = Math.ceil(weite(p, q) / 10);
      for (let i = 1; i <= n; i++) {
        const x = p.x + ((q.x - p.x) * i) / n, y = p.y + ((q.y - p.y) * i) / n, rx = x - c.x, ry = y - c.y;
        if (blockiert('stadt', x, y, 12) || (Math.abs(rx * c.ux + ry * c.uy) < c.l + 8 && Math.abs(ry * c.ux - rx * c.uy) < c.b + 8)) return false;
      }
      return true;
    };
    let beste = null, kurz = Infinity;
    for (let i = 0; i < 4; i++) for (const j of [i, (i + 1) % 4, (i + 3) % 4]) {
      const d = weite(f, ecken[i]) + weite(ecken[i], ecken[j]) + weite(ecken[j], ziel);
      if (d < kurz && geht(f, ecken[i]) && (i === j || geht(ecken[i], ecken[j])) && geht(ecken[j], ziel)) { kurz = d; beste = i === j ? [ecken[i]] : [ecken[i], ecken[j]]; }
    }
    return beste;
  }

  /** Vor jedem Schritt: true = diesen Takt stehen bleiben. In Panik rennt man, ohne zu schauen. */
  warten(f, zeit, tempo, panik = false) {
    // laufen und gehen fragen im selben Takt beide: Es gilt die erste Antwort
    const { k } = f;
    if (k.gefragt !== zeit) { k.gefragt = zeit; k.wartet = this.#warten(f, zeit, tempo, panik); }
    return k.wartet;
  }
  #warten(f, zeit, tempo, panik) {
    const { k } = f, p = k.pfad[0];
    if (!p) { k.quert = false; k.bordstein = 0; return false; }
    const d = weite(f, p), ux = d ? (p.x - f.x) / d : 0, uy = d ? (p.y - f.y) / d : 0;
    // Stehendes Auto im Weg
    if (!(k.umAb > zeit)) for (const r of [14, 34]) {
      const c = r - 20 < d && this.auto(f.x + ux * Math.min(r, d), f.y + uy * Math.min(r, d), RAND - 5, true);
      if (!c) continue;
      k.umAb = zeit + 0.4;
      while (k.pfad.length > 1 && this.auto(k.pfad[0].x, k.pfad[0].y, RAND, true) === c) k.pfad.shift();
      const um = this.#herum(f, c, k.pfad[0]);
      if (um) k.pfad.unshift(...um);
      break;
    }
    if (panik) { k.bordstein = 0; k.quert = false; return false; }
    if (strasse(f.x, f.y)) {
      // Mitten auf der Straße nur stehen bleiben, wenn der nächste Schritt vor ein Auto führt und dieser Fleck sicher ist
      k.bordstein = 0;
      if (this.frei(f, { x: f.x + ux * 34, y: f.y + uy * 34 }, tempo, true) || !this.frei(f, { x: f.x + ux, y: f.y + uy }, 1.2, true)) { k.stockt = 0; return false; }
      k.stockt ||= zeit;
      return zeit - k.stockt < 5;
    }
    if (!strasse(f.x + ux * 13, f.y + uy * 13)) { k.bordstein = 0; k.quert = false; return false; }
    // Am Bordstein: stehen, schauen, Lücke abwarten
    if (!k.bordstein) { k.bordstein = zeit; k.quert = ZEBRA.some((z) => Math.abs(z.x - f.x) < 150 && Math.abs(z.y - f.y) < 150 && (weite(z.a, f) < 45 || weite(z.b, f) < 45)); }
    const seit = zeit - k.bordstein;
    schaue(f, seit % 1 < 0.5 ? -uy : uy, seit % 1 < 0.5 ? ux : -ux);
    if (seit < 0.5 || k.schautAb > zeit) return true;
    k.schautAb = zeit + 0.2;
    let von = f, ende = null;
    for (const q of k.pfad) {
      const l = weite(von, q), n = Math.ceil(l / 12);
      for (let i = 1; i <= n && !ende; i++) { const x = von.x + ((q.x - von.x) * i) / n, y = von.y + ((q.y - von.y) * i) / n; if (weite(f, { x, y }) > 14 && !strasse(x, y)) ende = { x, y }; }
      if (ende) break;
      von = q;
    }
    return !this.frei(f, ende ?? k.pfad.at(-1), tempo, seit > 14);
  }

  /** Nach dem Schritt: Niemand steht in einem stehenden Auto. */
  heraus(f) {
    const c = this.auto(f.x, f.y, 6, true);
    if (!c) return;
    const rx = f.x - c.x, ry = f.y - c.y, a = rx * c.ux + ry * c.uy, b = ry * c.ux - rx * c.uy, sa = a < 0 ? -1 : 1, sb = b < 0 ? -1 : 1, A = c.l + 7, B = c.b + 7;
    const wahl = [[a, sb * B], [sa * A, b], [a, -sb * B], [-sa * A, b]].map(([u, w]) => ({ x: c.x + c.ux * u - c.uy * w, y: c.y + c.uy * u + c.ux * w }));
    const p = wahl.sort((m, n) => weite(m, f) - weite(n, f)).find((q) => !blockiert('stadt', q.x, q.y, 11));
    if (p) { f.x = p.x; f.y = p.y; }
  }
}
