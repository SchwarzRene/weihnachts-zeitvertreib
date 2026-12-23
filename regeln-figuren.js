// Figuren erzeugen und bewegen.
import { KARTEN, blockiert, viertelBei, weg, zufallspunkt, freieSicht } from './welt.js';
import { NAMEN, SPRUECHE } from './geschichten.js';
import { EIGENE, TEMPO_ICH, WAFFEN, abstand, klemme, lebt, nah, rund } from './regeln-werte.js';

const AUSSEHEN = {
  dealer: ['dealer_a', 'dealer_b', 'dealer_c'], kaempfer: ['kaempfer_a', 'kaempfer_b', 'kaempfer_c'], laeufer: ['laeufer_a'], arbeiter: ['arbeiter_a'],
  passant: ['passant_a', 'passant_b', 'passant_c', 'passant_d', 'passant_e', 'passant_f', 'passant_g', 'passant_h'], polizist: ['polizist'], soldat: ['soldat'],
  raeuber: ['raeuber'], haendler: ['haendler'], kontakt: ['kontakt'], politiker: ['politiker'],
};
export const ALLE_AUSSEHEN = ['spieler_a', 'spieler_b', 'spieler_c', 'spieler_d', ...new Set(Object.values(AUSSEHEN).flat()), 'vipern', 'krone'];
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
  // Laut geschichten.js wechseln sich in NAMEN.vor Männer und Frauen ab, passant_a/c/e/g sind Frauen.
  if (art === 'passant') f.name = NAMEN.vor[Math.floor(s.zufall() * Math.floor(NAMEN.vor.length / 2)) * 2 + ('aceg'.includes(f.aussehen.at(-1)) ? 1 : 0)];
  f.k = neuerKopf(s);
  s.figuren.set(f.id, f);
  return f;
}

export function alsBeruf(s, f, beruf) {
  f.art = beruf;
  f.aussehen = waehle(s, AUSSEHEN[beruf]);
  f.besitzer = 'ich';
  f.feind = false;
  f.stimmung = 65;
  f.maxLeben = f.leben = Math.round(80 + f.werte.kampf * (beruf === 'kaempfer' ? 20 : 10));
  f.k = neuerKopf(s);
  f.k.lohnAb = s.zeit + 200;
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

/** Ein Schritt Richtung Ziel. true = angekommen. */
export function gehen(s, f, dt, ziel, tempo, genau = 14) {
  const { k } = f;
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
        const p = k.fehler > 5 ? KARTEN[f.karte].orte.versteck : freierPunkt(f.karte, f.x + (s.zufall() - 0.5) * 96, f.y + (s.zufall() - 0.5) * 96);
        f.x = p.x; f.y = p.y;
        if (k.fehler > 5) { k.fehler = 0; return true; }
      }
    }
    if (neu) {
      k.pfadZeit = s.zeit + 0.5 + s.zufall() * 0.3;
      if (neu.length) { k.pfad = neu; k.pfadZiel = { x: ziel.x, y: ziel.y }; k.fehler = 0; }
    }
  }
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

export const tempoVon = (f) => 95 + f.werte.tempo * 14;

export function ichBewegen(s, dt, dx, dy) {
  const { ich } = s;
  const l = Math.hypot(dx, dy);
  if (l < 0.05) { if (s.zeit > (ich.k.zieltBis ?? 0)) ich.animation = 'stehen'; return; }
  const weite = TEMPO_ICH * Math.min(1, l) * dt;
  const nx = ich.x + (dx / l) * weite, ny = ich.y + (dy / l) * weite;
  // Erst schräg, sonst die Achsen einzeln: So rutscht man an Wänden entlang und bleibt an Ecken nicht hängen.
  if (!blockiert(ich.karte, nx, ny)) { ich.x = nx; ich.y = ny; } else {
    if (!blockiert(ich.karte, nx, ich.y)) ich.x = nx;
    if (!blockiert(ich.karte, ich.x, ny)) ich.y = ny;
  }
  schaue(ich, dx, dy);
  ich.animation = 'gehen';
}

export const mitBeruf = (s, art) => s.listen.eigene.filter((f) => f.art === art);

export const sieht = (a, b, weite) => nah(a, b, weite) && freieSicht(a.karte, a, b);
export const kraft = (f) => (lebt(f) ? f.werte.kampf + WAFFEN[f.waffe].staerke * 2 : 0);
export const hat = (f, merkmal) => f.merkmale?.includes(merkmal) ?? false;
export const istEigen = (f) => Boolean(f) && f.besitzer === 'ich' && EIGENE.includes(f.art);
export const imWagen = (f) => f.auftrag.typ === 'mitfahren';
