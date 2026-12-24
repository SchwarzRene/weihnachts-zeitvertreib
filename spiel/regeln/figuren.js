// Figuren erzeugen und bewegen.
import { querungen } from '../stadt/fussweg.js';
import { heim } from './orte.js';
import { meinTempo } from './rennen.js';
import { KARTEN, blockiert, viertelBei, weg, zufallspunkt, freieSicht, strassenpunkt, untergrund } from '../stadt/welt.js';
import { NAMEN, SPRUECHE } from '../leute/geschichten.js';
import { EIGENE, TEMPO_ICH, WAFFEN, abstand, klemme, lebt, nah, rund } from './werte.js';

const AUSSEHEN = {
  dealer: ['dealer_a', 'dealer_b', 'dealer_c'], kaempfer: ['kaempfer_a', 'kaempfer_b', 'kaempfer_c'], laeufer: ['laeufer_a'], arbeiter: ['arbeiter_a'],
  passant: ['passant_a', 'passant_b', 'passant_c', 'passant_d', 'passant_e', 'passant_f', 'passant_g', 'passant_h', 'passant_i', 'passant_j', 'passant_k', 'passant_l', 'passant_m', 'passant_n', 'passant_o', 'passant_p'], polizist: ['polizist'], soldat: ['soldat'],
  raeuber: ['raeuber'], haendler: ['haendler'], kontakt: ['kontakt'], politiker: ['politiker'],
};
// Der Platz in dieser Liste geht über das Netz: Neues kommt immer ans Ende.
const NEUER = (a) => /^passant_[i-p]$/.test(a), feste = [...new Set(Object.values(AUSSEHEN).flat())];
/** Festes Aussehen oder ein Code aus dem Baukasten (baukasten.js). */
export const aussehenPruefen = (a) => (typeof a === 'string' && (ALLE_AUSSEHEN.includes(a) || /^b:[0-9A-Za-z]{12}$/.test(a)) ? a : 'passant_a');
export const ALLE_AUSSEHEN = ['spieler_a', 'spieler_b', 'spieler_c', 'spieler_d', ...feste.filter((a) => !NEUER(a)), 'vipern', 'krone', ...feste.filter(NEUER)];
export const MERKMALE = ['gierig', 'treu', 'feige', 'mutig', 'verraeter'];
export const WERTE = ['verkauf', 'kampf', 'tempo', 'loyalitaet'];

export const waehle = (s, liste) => liste[Math.min(liste.length - 1, Math.floor(s.zufall() * liste.length))];

/** Alles, was nur die Regeln brauchen und weder gespeichert noch gezeigt wird. */
export const neuerKopf = (s) => ({ pfad: [], pfadZiel: null, pfadZeit: 0, denken: s.zeit + s.zufall() * 0.4, feuer: 0, gegner: null, ruhe: 0, spruchBis: 0, fehler: 0, treffer: -99, ziel: null });

export function neueFigur(s, art, karte, ort, mehr = {}) {
  const punkt = freierPunkt(karte, ort.x, ort.y);
  const f = {
    id: `n${++s.nummer}`, art, aussehen: waehle(s, AUSSEHEN[art] ?? ['raeuber']), name: waehle(s, NAMEN.vor), karte, x: punkt.x, y: punkt.y,
    richtung: 'unten', animation: 'stehen', leben: 100, maxLeben: 100, waffe: 'keine', besitzer: null, feind: false,
    werte: { verkauf: 1, kampf: 1.5, tempo: 2.5, loyalitaet: 3 }, erfahrung: 0, auftrag: { typ: 'warten' }, ware: 0, geld: 0, lohn: 0, stimmung: 60, spruch: '', merkmale: [],
    ...mehr,
  };
  // Laut geschichten.js wechseln sich in NAMEN.vor Männer und Frauen ab, passant_a/c/e/g/j/l/n/p sind Frauen.
  if (art === 'passant') f.name = NAMEN.vor[Math.floor(s.zufall() * Math.floor(NAMEN.vor.length / 2)) * 2 + ('acegjlnp'.includes(f.aussehen.at(-1)) ? 1 : 0)];
  f.k = neuerKopf(s);
  s.figuren.set(f.id, f);
  return f;
}

export function alsBeruf(s, f, beruf) {
  f.art = beruf;
  if (!f.aussehen?.startsWith('b:')) f.aussehen = waehle(s, AUSSEHEN[beruf]);
  f.besitzer = 'ich';
  f.feind = false;
  f.stimmung = 65;
  f.maxLeben = f.leben = Math.round(80 + f.werte.kampf * (beruf === 'kaempfer' ? 20 : 10));
  f.k = neuerKopf(s);
  f.k.lohnAb = s.zeit + s.tagDauer * 0.8;
}

export const entfernen = (s, f) => s.figuren.delete(f.id);

export function sprich(s, f, art, dauer = 3) {
  const liste = SPRUECHE[art];
  if (!Array.isArray(liste) || !liste.length) return;
  f.spruch = waehle(s, liste);
  f.k.spruchBis = s.zeit + dauer;
}

export function freierPunkt(karte, x, y) {
  const k = KARTEN[karte], b = k.breite * 48 - 14, h = k.hoehe * 48 - 14;
  x = klemme(x, 14, b);
  y = klemme(y, 14, h);
  if (!blockiert(karte, x, y)) return { x, y };
  for (let r = 24; r < 1500; r += 24) {
    for (let i = 0; i < 12; i++) {
      const p = { x: x + Math.sin(i * 0.5236) * r, y: y + Math.cos(i * 0.5236) * r };
      if (p.x > 14 && p.y > 14 && p.x < b && p.y < h && !blockiert(karte, p.x, p.y)) return p;
    }
  }
  return { x: k.orte.versteck.x, y: k.orte.versteck.y };
}

/** Die acht bewohnten Viertel; das Umland zählt nicht als Gebiet. */
export const stadtviertel = KARTEN.stadt.viertel.filter((v) => v.id !== 'umland');
export const zumBummeln = (karte) => (karte === 'stadt' ? stadtviertel : KARTEN[karte].viertel);
export const ort = (karte, id) => (Object.hasOwn(KARTEN[karte].orte, id) ? KARTEN[karte].orte[id] : undefined);
export const viertelVon = (f) => viertelBei(f.karte, f.x, f.y)?.id ?? '';
export const viertelDaten = (id) => KARTEN.stadt.viertel.find((v) => v.id === id);
export const viertelName = (id) => viertelDaten(id)?.name ?? id;
export const punktIn = (s, karte, viertel) => zufallspunkt(karte, viertel, s.zufall);
/** Begehbarer Punkt vor einem Bauplatz. */
export function vorPlatz(id) {
  const p = KARTEN.stadt.bauplaetze.find((q) => q.id === id);
  return p ? freierPunkt('stadt', p.x, p.y + 24) : null;
}

function geradeFrei(karte, a, b) {
  const n = Math.ceil(abstand(a, b) / 14);
  for (let i = 1; i <= n; i++) if (blockiert(karte, a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n)) return false;
  return true;
}

export function schaue(f, dx, dy) {
  f.richtung = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'links' : 'rechts') : dy < 0 ? 'oben' : 'unten';
}

/** Wer flieht, kämpft, jagt oder dem Spieler folgt, schaut nicht nach Autos. */
const eilig = (s, f, tempo) => f.k.flieht > s.zeit || Boolean(f.k.gegner || f.k.hilft) || ['folgen', 'angriff', 'angreifen', 'abzug', 'verfolgen'].includes(f.auftrag?.typ) || tempo > 175 || s.polizeiAlarm > s.zeit && ['polizist', 'soldat'].includes(f.art);

/** Wird gerade angesprochen: bleibt stehen und schaut her. Wer kämpft, flieht oder Angst hat, hört nicht zu. */
export function imGespraech(s, f) {
  const { k } = f;
  if (!(k.gespraechBis > s.zeit) || !nah(f, s.ich, 260) || k.flieht > s.zeit || k.panikBis > s.zeit || k.angstBis > s.zeit || k.gegner || k.hilft || k.jagd > s.zeit || ['angriff', 'angreifen', 'abzug'].includes(f.auftrag?.typ)) return false;
  schaue(f, s.ich.x - f.x, s.ich.y - f.y);
  f.animation = 'stehen';
  return true;
}

/** Ein Schritt Richtung Ziel. true = angekommen. `verkehr`: auf Autos achten; Bewohner regeln das selbst. */
export function gehen(s, f, dt, ziel, tempo, genau = 14, verkehr = f.art !== 'passant') {
  const { k } = f, ruhig = verkehr && f.karte === 'stadt' && !eilig(s, f, tempo);
  if (imGespraech(s, f)) return false;
  if (abstand(f, ziel) <= genau) { k.pfad.length = 0; k.pfadZiel = null; f.animation = 'stehen'; return true; }
  if (s.zeit >= k.pfadZeit && (!k.pfad.length || !k.pfadZiel || abstand(k.pfadZiel, ziel) > 30)) {
    let neu = null;
    if (abstand(f, ziel) < 200 && geradeFrei(f.karte, f, ziel)) neu = [{ x: ziel.x, y: ziel.y }];
    else if (s.wegBudget > 0) {
      s.wegBudget--;
      neu = weg(f.karte, f, ziel).map((p) => ({ x: p.x, y: p.y }));
      if (neu.length > 1 && geradeFrei(f.karte, f, neu[1])) neu.shift();
      if (!neu.length && ++k.fehler > 2) {
        // Eingeklemmt oder Ziel unerreichbar: auf freien Boden setzen, damit niemand für immer hängt.
        const p = k.fehler > 5 ? heim(s, f.karte) : freierPunkt(f.karte, f.x + (s.zufall() - 0.5) * 96, f.y + (s.zufall() - 0.5) * 96);
        f.x = p.x; f.y = p.y;
        if (k.fehler > 5) { k.fehler = 0; return true; }
      }
    }
    if (neu) {
      k.pfadZeit = s.zeit + 0.5 + s.zufall() * 0.3;
      if (neu.length) { k.pfad = ruhig ? querungen(f, neu) : neu; k.pfadZiel = { x: ziel.x, y: ziel.y }; k.fehler = 0; }
    }
  }
  if (verkehr && f.karte === 'stadt' && k.pfad.length && s.bewohner?.verkehr.warten(f, s.zeit, tempo, !ruhig)) { f.animation = 'stehen'; return false; }
  let rest = tempo * dt;
  const geht = k.pfad.length > 0;
  while (rest > 0 && k.pfad.length) {
    const p = k.pfad[0], dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy);
    if (d > 0.5) schaue(f, dx, dy);
    if (d <= rest) { f.x = p.x; f.y = p.y; rest -= d; k.pfad.shift(); } else { f.x += (dx / d) * rest; f.y += (dy / d) * rest; rest = 0; }
  }
  f.animation = geht ? 'gehen' : 'stehen';
  return false;
}

/** Auf dem Luftweg in ein anderes Land: true, sobald die Person dort ist. */
export function nachKarte(s, f, dt, karte) {
  if (f.karte === karte) return true;
  if (!hinkommen(s, f, dt, ort(f.karte, 'flugplatz'), tempoVon(f), 50)) return false;
  const p = freierPunkt(karte, ort(karte, 'flugplatz').x + (s.zufall() - 0.5) * 60, ort(karte, 'flugplatz').y + 30);
  Object.assign(f, { karte, x: p.x, y: p.y });
  f.k.pfad.length = 0; f.k.ziel = null; f.k.platz = undefined; f.k.arbeit = null;
  if (f.k.seit !== undefined) f.k.seit = s.zeit;
  return true;
}

export const tempoVon = (f) => 95 + f.werte.tempo * 14;

const SCHMAL = 10; // halbe Breite der eigenen Figur beim Gehen

export function ichBewegen(s, dt, dx, dy, will = false) {
  const { ich } = s;
  const l = Math.hypot(dx, dy);
  if (l < 0.05) { if (s.zeit > (ich.k.zieltBis ?? 0)) ich.animation = 'stehen'; return; }
  const weite = meinTempo(s, TEMPO_ICH, dt, will && l > 0.5) * Math.min(1, l) * dt;
  const nx = ich.x + (dx / l) * weite, ny = ich.y + (dy / l) * weite;
  // Erst schräg, sonst die Achsen einzeln: So rutscht man an Wänden entlang und bleibt an Ecken nicht hängen.
  // Etwas schmaler als die Wegsuche (12), damit man auf einem geplanten Weg nie an einer Ecke hängen bleibt
  const zu = (x, y) => blockiert(ich.karte, x, y, SCHMAL);
  if (!zu(nx, ny)) { ich.x = nx; ich.y = ny; } else {
    const { x: vx, y: vy } = ich;
    if (!zu(nx, ich.y)) ich.x = nx;
    if (!zu(ich.x, ny)) ich.y = ny;
    // Vor einer Laterne oder einem Pfosten: seitlich vorbeirutschen, wenn dort frei ist
    if (Math.hypot(ich.x - vx, ich.y - vy) < weite * 0.3) {
      const n = Math.hypot(nx - vx, ny - vy) || 1, qx = -(ny - vy) / n, qy = (nx - vx) / n, vor = 10;
      for (const w of [6, -6, 14, -14, 22, -22]) {
        const sx = vx + qx * Math.sign(w) * weite, sy = vy + qy * Math.sign(w) * weite;
        if (!zu(vx + qx * w, vy + qy * w) && !zu(vx + qx * w + (nx - vx) / n * vor, vy + qy * w + (ny - vy) / n * vor) && !zu(sx, sy)) { ich.x = sx; ich.y = sy; break; }
      }
    }
  }
  schaue(ich, dx, dy);
  ich.animation = 'gehen';
}

export const mitBeruf = (s, art) => s.listen.eigene.filter((f) => f.art === art);

export const sieht = (a, b, weite) => nah(a, b, weite) && freieSicht(a.karte, a, b);
export const kraft = (f) => (lebt(f) ? f.werte.kampf + WAFFEN[f.waffe].staerke * 2 : 0);
export const hat = (f, merkmal) => f.merkmale?.includes(merkmal) ?? false;
export const istEigen = (f) => Boolean(f) && f.besitzer === 'ich' && EIGENE.includes(f.art);
/** Sitzt in einem Laster, Wagen, Bus oder Zug: nicht zeichnen, nicht bewegen, nicht treffen. */
export const imWagen = (f) => f.auftrag.typ === 'mitfahren' || Boolean(f.imFahrzeug);

/** Wartet auf Bus oder Zug oder sitzt schon darin. Sonst geht die Person selbst. */
function reist(s, f, ziel, mittel) {
  const { k } = f;
  if (f.imFahrzeug) { f.animation = 'stehen'; return true; }
  if (k.reise) {
    if (s.logistik.reisen.get(k.reise)?.zustand === 'wartet') {
      f.animation = 'stehen';
      if (s.zeit < (k.wartetBis ??= s.zeit + 70)) return true;
      // Der Bus kommt nicht: dann eben zu Fuß
      s.logistik.reiseAbbrechen(f.id);
      k.reise = null; k.wartetBis = undefined; k.reiseAb = s.zeit + 90;
      if (k.seit !== undefined) k.seit = s.zeit;
      return false;
    }
    k.reise = null; k.wartetBis = undefined; k.reiseAb = s.zeit + 8;
    if (k.seit !== undefined) k.seit = s.zeit;
    return false;
  }
  if (f.karte !== 'stadt' || mittel === 'fuss' || s.zeit < (k.reiseAb ?? 0) || k.flieht > s.zeit || abstand(f, ziel) < 1200) return false;
  k.reiseAb = s.zeit + 15;
  k.reise = s.logistik.reise(f, { x: ziel.x, y: ziel.y }, mittel ?? 'egal')?.id ?? null;
  if (!k.reise) return false;
  k.pfad.length = 0; k.amPlatz = false; k.wartetBis = undefined;
  return true;
}
/** Wie gehen(), nimmt für weite Wege aber ein Verkehrsmittel. */
export const hinkommen = (s, f, dt, ziel, tempo, genau, mittel) => !reist(s, f, ziel, mittel) && gehen(s, f, dt, ziel, tempo, genau);

/** Der erste eigene Wagen steht am Straßenrand vor der Tür, je Spieler an einer anderen Stelle. */
export function amBordstein(s) {
  const auto = s.fahren.autos?.values().next().value, tuer = heim(s), m = strassenpunkt('stadt', tuer.x, tuer.y);
  const a = m && KARTEN.stadt.strassen.knoten[m.a], b = m && KARTEN.stadt.strassen.knoten[m.b], l = m && abstand(a, b);
  if (!auto || !l) return;
  const ex = (b.x - a.x) / l, ey = (b.y - a.y) / l, seite = Math.sign((tuer.y - m.y) * ex - (tuer.x - m.x) * ey) || 1, start = [...s.name].reduce((n, c) => n + c.charCodeAt(0), 0);
  const bei = (t, q) => ({ x: m.x + ex * t - ey * q * seite, y: m.y + ey * t + ex * q * seite });
  const frei = [];
  for (let t = -360; t <= 360; t += 60) {
    for (let q = 20; q <= 120; q += 4) {
      const p = bei(t, q), rand = bei(t, q + 24);
      if (untergrund('stadt', rand.x, rand.y) !== 'gehweg' || untergrund('stadt', p.x, p.y) !== m.art || blockiert('stadt', p.x, p.y, 24)) continue;
      frei.push(p);
      break;
    }
  }
  if (frei.length) Object.assign(auto, frei[start % frei.length], { winkel: Math.atan2(ey, ex) });
}
