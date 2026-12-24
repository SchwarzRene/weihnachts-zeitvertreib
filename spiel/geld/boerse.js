// Kurse und Schicksale der Firmen aus Zeit und Saat, ohne Verlauf im Speicher. Für alle im Raum gleich.
//
// Marktwert einer Firma = Alltag x Schicksal.
// Alltag: Der Log-Kurs ist eine Brownsche Bewegung W(θ) abzüglich der halben Varianz, per Mittelpunktverschiebung
//   an jeder Stelle direkt berechenbar. θ(t) ist eine verbogene Uhr: Bei einer Nachricht springt sie vor, danach
//   läuft sie schneller (Nachbeben). Über die Richtung verrät das nichts.
// Schicksal: Je Abschnitt (4 h, bei Zockerpapieren 2 h) steht verdeckt fest, ob eine Geschichte läuft und wie sie
//   ausgeht: Pleite, Krise, ruhig, Aufschwung, Höhenflug. Der Markt sieht davon nur ein verrauschtes Signal, der Kurs ist
//   immer der Mittelwert aller Ausgänge nach dem, was bisher zu sehen war. Deshalb ist der Erwartungswert in jedem
//   Moment null, und Kursverlauf und Schlagzeilen verraten nichts, was nicht schon im Kurs steckt. Mal sickert viel
//   durch, mal nichts, dann kommt das Ende plötzlich.
// Gerüchte beschreiben nur, was der Kurs schon getan hat, und deuten es manchmal falsch.
// Alle 180 Tage (EPOCHE) beginnt jede Firma wieder beim Grundwert, damit die Rechnung kurz bleibt.
//
// Pflicht für jeden, der Aktienpositionen hält (regeln/geld.js):
//   1. Vor jedem Bewerten, Kaufen und Verkaufen: nachfuehren(position, id, jetztMs, saat).
//      Passt stueck und einstand an Aktiensplits an und merkt sich position.stand (speichern und laden).
//   2. Ist danach position.pleite gesetzt (Zeit in ms), ist die Firma untergegangen und stueck ist 0, auch mit Hebel gibt
//      es nichts zurück: Position löschen, position.bezahlt als Verlust zählen, einmal melden. Der alte Name ist
//      firmenname(id, position.pleite - 1000, saat). In depotSekunde auch für Positionen OHNE Hebel prüfen und in
//      aktieKaufen vor dem Zukauf, sonst erbt der Kauf bei der Nachfolgerin die alte Position.
//   3. Je Spieltag: hebelgebuehr(position, 1) vom Wert abziehen und dividende(position, id, jetztMs, saat) auf die Bank.
//   4. In aktieKaufen: hebel > hebelMax(id) ablehnen.
//   5. In Texten firmenname(id, jetztMs, saat) statt AKTIEN[].name: Der Name wechselt mit jeder Nachfolgerin.
// Krypto (regeln/geld.js bewegt nur das Geld, der Zustand gehört in den Spielstand, Anfang null):
//   kryptoKaufen { id, betrag, zahlart }: e = kryptoKauf(zustand, id, betrag, jetztMs, saat); bei e.ok e.betrag abbuchen
//     (bar oder Bank; reicht das Geld nicht, den alten Zustand behalten) und zustand = e.zustand.
//   kryptoVerkaufen { id, anteil }: e = kryptoVerkauf(zustand, id, anteil, jetztMs, saat); bei e.ok zustand = e.zustand,
//     e.betrag auf die Bank. Die Oberfläche liest imperium.krypto als Zustand.
// Wer eine Firma als Ganzes bewertet (bank.js), nimmt marktwert(), das kennt keine Splits, und pleiteSeit().
// schicksal() verrät die Zukunft. Nur für spitzel.js, nie für die Oberfläche.

import { TAG } from '../regeln/werte.js';

export const KLASSEN = {
  riese: { wort: 'sicher', hebel: 10, dividende: 0.0045 },
  solide: { wort: 'solide', hebel: 5, dividende: 0 },
  wechselhaft: { wort: 'wechselhaft', hebel: 2, dividende: 0 },
  zock: { wort: 'Zockerpapier', hebel: 1, dividende: 0 },
};
// Name und Kürzel gelten für die erste Firma. Nach einer Pleite wechselt der Name, siehe firmenname()
export const AKTIEN = [
  { id: 'bank', kuerzel: 'BDP', name: 'Banco del Puerto', branche: 'Bank', risiko: 1, klasse: 'riese' },
  { id: 'strom', kuerzel: 'LUZ', name: 'Luz y Agua', branche: 'Strom und Wasser', risiko: 1, klasse: 'riese' },
  { id: 'reederei', kuerzel: 'CDM', name: 'Reederei Castell del Mar', branche: 'Reederei', risiko: 2, klasse: 'solide' },
  { id: 'brauerei', kuerzel: 'SOL', name: 'Brauerei Sol y Sal', branche: 'Brauerei', risiko: 2, klasse: 'solide' },
  { id: 'spedition', kuerzel: 'TRB', name: 'Spedition Tres Burros', branche: 'Spedition', risiko: 2, klasse: 'solide' },
  { id: 'baufirma', kuerzel: 'KAL', name: 'Kaliche Bau', branche: 'Baufirma', risiko: 3, klasse: 'wechselhaft' },
  { id: 'fluglinie', kuerzel: 'AQL', name: 'Aquila Fluglinie', branche: 'Fluglinie', risiko: 4, klasse: 'wechselhaft' },
  { id: 'zeitung', kuerzel: 'ECO', name: 'El Eco de Blanco', branche: 'Zeitung', risiko: 4, klasse: 'wechselhaft' },
  { id: 'mine', kuerzel: 'ORO', name: 'Mina Ojo de Oro', branche: 'Goldmine', risiko: 5, klasse: 'zock' },
  { id: 'funk', kuerzel: 'FKX', name: 'Funk und Fax Pronto', branche: 'Technik', risiko: 5, klasse: 'zock' },
];
const NACHFOLGER = {
  bank: ['Banco Nuevo del Puerto', 'Banco de la Bahía'], strom: ['Kraftwerk Blanco', 'Energía del Sur'],
  reederei: ['Reederei Marea Alta', 'Reederei Tres Mástiles', 'Reederei Buen Viento'],
  brauerei: ['Brauerei Palma Fría', 'Brauerei La Espuma', 'Brauerei Dos Corchos'],
  spedition: ['Spedition Cuatro Burros', 'Spedition Rueda Libre', 'Spedition El Atajo'],
  baufirma: ['Solidez Bau', 'Torre Recta Bau', 'Mortero Bau', 'Cimiento Bau', 'Andamio Bau'],
  fluglinie: ['Gaviota Fluglinie', 'Nube Siete Fluglinie', 'Colibrí Fluglinie', 'Albatros Fluglinie', 'Cometa Fluglinie'],
  zeitung: ['La Voz de Blanco', 'El Faro de Blanco', 'La Gaceta de Blanco', 'El Tintero de Blanco', 'La Hora de Blanco'],
  mine: ['Mina La Esperanza', 'Mina Doña Suerte', 'Mina El Último Metro', 'Mina Casi Oro', 'Mina Tres Pepitas', 'Mina Hoyo Hondo', 'Mina Buena Fe'],
  funk: ['Piepser Mundial', 'Telefax del Futuro', 'Antena Uno', 'Computer Caribe', 'Videofon Blanco', 'Satelit Pronto', 'Kabel Total'],
};

// grund = Kurs beim Grundwert, schwankung = Standardabweichung je Wurzel-Stunde, sprung = Anteil der Unruhe in Nachrichten
const EIGENART = {
  bank: { grund: 160, schwankung: 0.002, sprung: 0.25, haeufig: 0.2, spanne: 0.0005 },
  strom: { grund: 92, schwankung: 0.0025, sprung: 0.25, haeufig: 0.2, spanne: 0.0005 },
  reederei: { grund: 84, schwankung: 0.006, sprung: 0.35, haeufig: 0.3, spanne: 0.001 },
  brauerei: { grund: 41, schwankung: 0.008, sprung: 0.4, haeufig: 0.3, spanne: 0.0015 },
  spedition: { grund: 126, schwankung: 0.010, sprung: 0.45, haeufig: 0.35, spanne: 0.0015 },
  baufirma: { grund: 58, schwankung: 0.035, sprung: 0.6, haeufig: 0.45, spanne: 0.0025 },
  fluglinie: { grund: 23, schwankung: 0.05, sprung: 0.6, haeufig: 0.45, spanne: 0.004 },
  zeitung: { grund: 3.2, schwankung: 0.06, sprung: 0.6, haeufig: 0.45, spanne: 0.006 },
  mine: { grund: 1.2, schwankung: 0.12, sprung: 0.6, haeufig: 0.35, spanne: 0.01 },
  funk: { grund: 2.4, schwankung: 0.15, sprung: 0.6, haeufig: 0.35, spanne: 0.01 },
};
// Geschichten je Klasse: Chance, dass eine beginnt; dann Pleite, Gewicht der Höhenflüge, Aufschwung. Die Krise ergibt sich.
// tief und hoch sind die Faktoren bei Krise und Aufschwung.
const LOSE = {
  riese: { beginn: 0.08, pleite: 0.0001, flug: 0, auf: 0.3, tief: 0.95, hoch: 1.05 },
  solide: { beginn: 0.15, pleite: 0.0005, flug: 0, auf: 0.25, tief: 0.85, hoch: 1.18 },
  wechselhaft: { beginn: 0.5, pleite: 0.045, flug: 0.03, auf: 0.25, tief: 0.55, hoch: 1.75 },
  zock: { beginn: 0.75, pleite: 0.24, flug: 0.45, auf: 0.08, tief: 0.4, hoch: 2.2 },
};
const ARTEN = ['pleite', 'krise', 'ruhig', 'aufschwung', 'hoehenflug'], SIGNAL = [-1, -0.5, 0, 0.5, 1];
export const NEUSTART = 0.5;                     // Marktwert einer Nachfolgerin, 1 = Grundwert

export const TAKT = 1000;                 // ein Kurs je Sekunde
const FENSTER = 1800;                     // Sekunden, höchstens eine Nachricht je Firma und Fenster
const SPRUNGDAUER = 6, EPOCHE = 180 * 86400;
const FEIN = 14;                          // Ebenen des Rauschens im Signal

function mische(h) {
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}
const streu = (s, a, b) => mische(mische(mische(s ^ Math.imul(a, 0x9e3779b1)) + (b | 0)) ^ Math.floor(b / 4294967296));
const anteil = (s, a, b) => (streu(s, a, b) + 0.5) / 4294967296;
const glocke = (s, a, b) => Math.sqrt(-2 * Math.log(anteil(s, a, b))) * Math.cos(2 * Math.PI * anteil(s, a + 101, b));

function textStreu(t) {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return mische(h);
}

const reihen = new Map();
function reihe(id, saat) {
  const name = `${id}|${saat ?? ''}`;
  let r = reihen.get(name);
  if (r) return r;
  if (!Object.hasOwn(EIGENART, id)) throw new Error(`Unbekannte Aktie: ${id}`);
  if (reihen.size > 200) reihen.clear();
  const s = textStreu(name), aktie = AKTIEN.find(a => a.id === id), spitze = (aktie.klasse === 'zock' ? 4 : 8) * FENSTER;
  r = { s, aktie, art: EIGENART[id], lose: LOSE[aktie.klasse], spitze, versatz: 900 * Math.floor(anteil(s, 900, 0) * spitze / 900), fensterNr: NaN, fenster: null, kerzen: new Map(),
    epochen: new Map(), akte: null, alltag: baum(16), rauschen: baum(FEIN) };
  reihen.set(name, r);
  return r;
}

// Brownsche Bewegung von 0 nach ende, stelle 0..1. Der zuletzt gegangene Pfad im Baum bleibt gemerkt.
const baum = ebenen => ({ ebenen, index: new Float64Array(ebenen + 1).fill(NaN), links: new Float64Array(ebenen + 1), rechts: new Float64Array(ebenen + 1) });
function bewegung(b, s, salz, nr, stelle, varianz, ende) {
  const { ebenen, index, links, rechts } = b, blatt = nr * 2 ** ebenen + Math.min(2 ** ebenen - 1, Math.floor(stelle * 2 ** ebenen));
  if (index[0] !== nr) { index.fill(NaN); index[0] = nr; links[0] = 0; rechts[0] = ende; }
  for (let e = 1; e <= ebenen; e++) {
    const i = Math.floor(blatt / 2 ** (ebenen - e));
    if (index[e] === i) continue;
    const l = links[e - 1], r = rechts[e - 1];
    const mitte = (l + r) / 2 + Math.sqrt(varianz / 2 ** (e - 1)) / 2 * glocke(s, salz + e, Math.floor(i / 2));
    index[e] = i;
    if (i % 2) { links[e] = mitte; rechts[e] = r; } else { links[e] = l; rechts[e] = mitte; }
    if (e < ebenen) index[e + 1] = NaN;
  }
  return links[ebenen];
}

function fenster(r, nr) {
  if (r.fensterNr === nr) return r.fenster;
  const { sprung, haeufig } = r.art;
  const ereignis = anteil(r.s, 901, nr) < haeufig;
  r.fensterNr = nr;
  r.fenster = {
    ereignis,
    beginn: 120 + anteil(r.s, 902, nr) * (FENSTER - 600),
    masse: ereignis ? sprung * (0.55 + 0.6 * anteil(r.s, 903, nr)) : 0,
    beben: ereignis ? 0.55 : 0.35,
    dauer: 60 + 240 * anteil(r.s, 904, nr),
  };
  return r.fenster;
}

function uhr(r, sekunde) {
  const t = sekunde + r.versatz, nr = Math.floor(t / FENSTER), u = t - nr * FENSTER, f = fenster(r, nr);
  const sprung = Math.min(1, Math.max(0, (u - f.beginn) / SPRUNGDAUER));
  const v = Math.max(0, u - f.beginn);
  const beben = (1 - Math.exp(-v / f.dauer)) / (1 - Math.exp(-(FENSTER - f.beginn) / f.dauer));
  return FENSTER * (nr + f.masse * sprung + (1 - f.masse) * ((1 - f.beben) * u / FENSTER + f.beben * beben));
}

// Alltag im Abschnitt nr, theta Sekunden nach dessen Anfang. Beginnt bei 1
function alltag(r, nr, theta) {
  const v = r.art.schwankung / 60, ende = Math.sqrt(r.spitze) * glocke(r.s, 0, nr);
  return Math.exp(v * (theta >= r.spitze ? ende : bewegung(r.alltag, r.s, 0, nr, theta / r.spitze, r.spitze, ende)) - v * v / 2 * theta);
}

// Chancen und Faktoren der fünf Ausgänge. Der Mittelwert der Faktoren ist immer genau 1.
function ausgaenge(l, wert, flugFaktor) {
  if (wert < 0.08) return { p: [0.6, 0, 0, 0.4, 0], x: [0, 1, 1, 2.5, flugFaktor] };
  let { pleite, flug, auf } = l, krise = 0.12;
  if (wert > 4) { flug = 0; auf = (pleite + krise * (1 - l.tief)) / (l.hoch - 1); }
  else {
    if (wert < 0.3) pleite = Math.min(pleite * 1.8, flug + auf * (l.hoch - 1));
    krise = (flug + auf * (l.hoch - 1) - pleite) / (1 - l.tief);
  }
  const hoehe = flug / (flugFaktor - 1);
  return { p: [pleite, krise, 1 - pleite - krise - auf - hoehe, auf, hoehe], x: [0, l.tief, 1, l.hoch, flugFaktor] };
}

// Akte eines Abschnitts: Marktwert am Anfang und Ende (1 = Grundwert), Aktienzahl, Split zu Beginn, laufende Geschichte
function neueAkte(r, nr, vorher) {
  const w = a => anteil(r.s, a, nr), wert = vorher?.ende ?? 1, stand = wert / (vorher?.aktien ?? 1);
  const split = stand > 4 ? 1 / Math.round(stand) : stand < 0.2 ? Math.max(2, Math.round(0.6 / stand)) : 1;
  const a = { nr, wert, aktien: (vorher?.aktien ?? 1) / split, split, firma: vorher?.nachFirma ?? 0, g: null };
  const voll = alltag(r, nr, r.spitze);
  a.nachFirma = a.firma; a.nachAktien = a.aktien; a.ende = wert * voll;
  if (w(920) < (wert < 0.08 ? 1 : r.lose.beginn)) {
    const dauer = Math.round(r.spitze * (0.17 + 0.58 * w(922) ** 1.5)), beginn = 30 + Math.floor(w(923) * (r.spitze - dauer - 60));
    const { p, x } = ausgaenge(r.lose, wert, 5 * 4 ** (w(924) ** 3)), u = w(921);
    let i = 0, summe = p[0];
    while (u >= summe && i < 4) summe += p[++i];
    a.g = { art: i, p, x, beginn, dauer, schluss: beginn + dauer, sichtbar: 0.12 + 0.85 * w(925), staerke: 1.4 + 1.6 * w(926), nachher: 1 };
    a.ende *= x[i];
    if (i === 0) {
      a.g.nachher = alltag(r, nr, uhr(r, nr * r.spitze - r.versatz + a.g.schluss) - nr * r.spitze);
      a.ende = NEUSTART * voll / a.g.nachher; a.nachFirma = a.firma + 1; a.nachAktien = 1;
    }
  }
  return a;
}
function akte(r, nr) {
  if (r.akte?.nr === nr) return r.akte;
  const laenge = EPOCHE / r.spitze, e = Math.floor(nr / laenge);
  let liste = r.epochen.get(e);
  if (!liste) { if (r.epochen.size > 3) r.epochen.clear(); r.epochen.set(e, liste = []); }
  while (liste.length <= nr - e * laenge) {
    const v = liste.at(-1);
    liste.push(neueAkte(r, e * laenge + liste.length, v && { ende: v.ende, aktien: v.nachAktien, nachFirma: v.nachFirma }));
  }
  return r.akte = liste[nr - e * laenge];
}
const abschnitt = (r, sekunde) => Math.floor((sekunde + r.versatz) / r.spitze);

// Was der Markt nach dem bisherigen Signal im Mittel erwartet, t Sekunden nach Beginn der Geschichte
function erwartung(r, nr, g, t) {
  if (t <= 0) return 1;
  if (t >= g.dauer) return g.x[g.art];
  const offen = g.dauer - 8, u = t < offen ? g.sichtbar * t / offen : g.sichtbar + (1 - g.sichtbar) * (t - offen) / 8;
  const signal = g.staerke * SIGNAL[g.art] * u + bewegung(r.rauschen, r.s, 940, nr, u, 1, 0);
  let oben = 0, unten = 0;
  const log = SIGNAL.map(h => (g.staerke * h * signal - (g.staerke * h) ** 2 * u / 2) / (1 - u)), best = Math.max(...log);
  for (let i = 0; i < 5; i++) { const w = g.p[i] * Math.exp(log[i] - best); oben += w * g.x[i]; unten += w; }
  return oben / unten;
}

// Marktwert, 1 = Grundwert
function wertInSekunde(r, sekunde) {
  const nr = abschnitt(r, sekunde), a = akte(r, nr), g = a.g, m = alltag(r, nr, uhr(r, sekunde) - nr * r.spitze);
  if (!g) return a.wert * m;
  const t = sekunde + r.versatz - nr * r.spitze;
  if (g.art === 0 && t >= g.schluss) return NEUSTART * m / g.nachher;
  return Math.max(1e-7, a.wert * m * erwartung(r, nr, g, t - g.beginn));
}
function kursInSekunde(r, sekunde) {
  const w = wertInSekunde(r, sekunde), a = r.akte, tot = a.g?.art === 0 && sekunde + r.versatz - a.nr * r.spitze >= a.g.schluss;
  return r.art.grund * w / (tot ? 1 : a.aktien);
}
const sekundeVon = zeitMs => Math.floor(zeitMs / TAKT);

export function kurs(id, zeitMs, saat) { return kursInSekunde(reihe(id, saat), sekundeVon(zeitMs)); }
// Wert aller Aktien im Vergleich zum Grundkurs, ohne Sprünge durch Splits: ein Grundkurs-Vielfaches in $
export function marktwert(id, zeitMs, saat) { const r = reihe(id, saat); return r.art.grund * wertInSekunde(r, sekundeVon(zeitMs)); }
export const grundkurs = id => EIGENART[id].grund;
export const klasseVon = id => KLASSEN[AKTIEN.find(a => a.id === id).klasse];
export const hebelMax = id => klasseVon(id).hebel;

const pleiteIn = (r, a) => a.g?.art === 0 ? a.nr * r.spitze - r.versatz + a.g.schluss : null;
// Zeit (ms) der letzten Pleite nach vonMs bis einschließlich bisMs, sonst null
export function pleiteSeit(id, vonMs, bisMs, saat) {
  const r = reihe(id, saat), von = Math.max(sekundeVon(vonMs), sekundeVon(bisMs) - EPOCHE), bis = sekundeVon(bisMs);
  for (let nr = abschnitt(r, bis); nr >= abschnitt(r, von); nr--) {
    const p = pleiteIn(r, akte(r, nr));
    if (p !== null && p <= bis && p > von) return p * TAKT;
  }
  return null;
}

// Kurse von vonMs mal diesem Faktor passen zu Aktien von bisMs. 1 = kein Split dazwischen
export function teilung(id, vonMs, bisMs, saat) {
  const r = reihe(id, saat), bis = abschnitt(r, sekundeVon(bisMs)), laenge = EPOCHE / r.spitze;
  let f = 1;
  for (let nr = Math.max(abschnitt(r, sekundeVon(vonMs)), bis - laenge) + 1; nr <= bis; nr++) {
    // Neue Epoche: Der Kurs beginnt neu, der Wert der Position bleibt gleich
    if (nr % laenge === 0) { const v = akte(r, nr - 1); f *= v.nachAktien / v.ende; } else f *= akte(r, nr).split;
  }
  return f;
}

// Passt eine Position an Splits und Pleiten seit dem letzten Aufruf an, siehe Pflicht oben
export function nachfuehren(position, id, jetztMs, saat) {
  const stand = position.stand ?? jetztMs, pleite = position.pleite ?? pleiteSeit(id, stand, jetztMs, saat);
  if (pleite) { position.pleite = pleite; position.stueck = 0; }
  else { const f = teilung(id, stand, jetztMs, saat); position.stueck /= f; position.einstand *= f; }
  position.stand = jetztMs;
  return position;
}

function namen(r, zeitMs) {
  const s = sekundeVon(zeitMs), a = akte(r, abschnitt(r, s)), p = pleiteIn(r, a), i = p !== null && s >= p ? a.nachFirma : a.firma;
  const liste = NACHFOLGER[r.aktie.id];
  return i ? liste[(i - 1) % liste.length] : r.aktie.name;
}
export function firmenname(id, zeitMs, saat) {
  const r = reihe(id, saat);
  return Number.isFinite(zeitMs) ? namen(r, zeitMs) : r.aktie.name;
}

// NUR FÜR SPITZEL: die laufende oder nächste Geschichte bis zum Ende des nächsten Abschnitts, sonst art 'ruhig'.
// { art: 'pleite'|'krise'|'ruhig'|'aufschwung'|'hoehenflug', beginnt, endet (ms), faktor: Marktwert danach im Vergleich zu vorher }
export function schicksal(id, zeitMs, saat) {
  const r = reihe(id, saat), s = sekundeVon(zeitMs), nr = abschnitt(r, s);
  for (const n of [nr, nr + 1]) {
    const { g } = akte(r, n), anfang = n * r.spitze - r.versatz;
    if (g && anfang + g.schluss > s) return { art: ARTEN[g.art], beginnt: (anfang + g.beginn) * TAKT, endet: (anfang + g.schluss) * TAKT, faktor: g.x[g.art] };
  }
  return { art: 'ruhig', beginnt: zeitMs, endet: ((nr + 2) * r.spitze - r.versatz) * TAKT, faktor: 1 };
}

// Kosten in $ für das geliehene Geld einer Hebelposition { stueck, einstand, hebel } über tage Spieltage
export const HEBELZINS = 0.015 * TAG / 3600;    // 1,5 % je echter Stunde
export function hebelgebuehr(position, tage = 1) {
  return position.stueck * position.einstand * (1 - 1 / (position.hebel ?? 1)) * HEBELZINS * tage;
}
// Riesen zahlen je Spieltag eine kleine Dividende auf den eigenen Einsatz, 0,45 % je echter Stunde und damit weniger als der Hebelzins
export function dividende(position, id, zeitMs, saat, tage = 1) {
  return position.stueck * kurs(id, zeitMs, saat) / (position.hebel ?? 1) * klasseVon(id).dividende * TAG / 3600 * tage;
}

// Gebühr je Kauf und je Verkauf: Käufer zahlen kurs * (1 + spanne), Verkäufer bekommen kurs * (1 - spanne)
export function spanne(id) { return EIGENART[id].spanne; }

function kerzeNr(r, k, breite, jetzt) {
  const name = `${breite}:${k}`;
  let kerze = r.kerzen.get(name);
  if (kerze) return kerze;
  const von = k * breite, bis = Math.min(jetzt, von + breite - 1);
  const auf = kursInSekunde(r, von);
  let hoch = auf, tief = auf, zu = auf, weg = 0;
  for (let s = von + 1; s <= bis; s++) {
    const p = kursInSekunde(r, s);
    weg += Math.abs(p - zu); zu = p;
    if (p > hoch) hoch = p; else if (p < tief) tief = p;
  }
  const umsatz = Math.round((bis - von + 1) * 40 * (0.6 + 0.8 * anteil(r.s, 905, k)) + Math.min(6000 * breite / 60, weg / auf / r.art.schwankung * 9000));
  kerze = { zeit: von * TAKT, auf, hoch, tief, zu, umsatz };
  if (bis === von + breite - 1) {
    if (r.kerzen.size > 3000) r.kerzen.clear();
    r.kerzen.set(name, kerze);
  }
  return kerze;
}
const kerzenbreite = intervallMs => Math.max(1, Math.round(intervallMs / TAKT));

// Kerzen vor einer Zusammenlegung werden auf heutige Aktien umgerechnet, sonst hätte der Chart eine Stufe
export function kerzen(id, bisMs, anzahl, intervallMs, saat) {
  const r = reihe(id, saat), jetzt = Math.floor(bisMs / TAKT), breite = kerzenbreite(intervallMs), letzte = Math.floor(jetzt / breite);
  return Array.from({ length: anzahl }, (_, i) => {
    const k = kerzeNr(r, letzte - anzahl + 1 + i, breite, jetzt), f = teilung(id, k.zeit, bisMs, saat);
    return { ...k, auf: k.auf * f, hoch: k.hoch * f, tief: k.tief * f, zu: k.zu * f };
  });
}

// Rechnet geschlossene Kerzen von neu nach alt aus, höchstens fristMs lang. Gibt zurück, wie viele der jüngsten bereitliegen.
export function kerzenVorrat(id, bisMs, anzahl, intervallMs, saat, fristMs = 4) {
  const r = reihe(id, saat), jetzt = Math.floor(bisMs / TAKT), breite = kerzenbreite(intervallMs), letzte = Math.floor(jetzt / breite), t0 = performance.now();
  let n = 1, neu = 0;
  for (; n < anzahl; n++) {
    if (r.kerzen.has(`${breite}:${letzte - n}`)) continue;
    if (neu++ && performance.now() - t0 > fristMs) break;
    kerzeNr(r, letzte - n, breite, jetzt);
  }
  return n;
}

const TEXTE = {
  bank: {
    hoch: ['{n} zählt nach und findet mehr als gedacht', '{n} eröffnet Schalter mit Meerblick', '{n} verleiht wieder Geld, auch an Leute mit Hut'],
    runter: ['{n} schreibt faule Kredite ab', 'Tresor klemmt, {n} vertröstet Kundschaft', '{n} verlegt Kontoauszüge eines ganzen Viertels'],
    vor: ['{n} legt heute Zahlen vor'],
  },
  strom: {
    hoch: ['Hitzewelle: Ganz Blanco kühlt, {n} verdient', '{n} schließt drei Dörfer ans Netz an', '{n} findet verlorene Wasserleitung'],
    runter: ['Stromausfall: {n} sucht den Schalter', '{n} pumpt Wasser in den falschen Stadtteil', 'Leguan legt Umspannwerk von {n} lahm'],
    vor: ['Stadtrat berät über Tarife von {n}'],
  },
  reederei: {
    hoch: ['{n} sichert sich Hafenvertrag bis 1999', '{n} meldet volle Frachträume', '{n} findet vermissten Frachter. Er lag im Nachbarhafen'],
    runter: ['Frachter läuft auf Sandbank, {n} sucht den Kapitän', 'Hafenarbeiter streiken, bei {n} steht alles still', 'Zoll öffnet 40 Container von {n}. In 39 war wirklich Kaffee'],
    vor: ['{n} lädt kurzfristig zur Pressekonferenz'],
  },
  brauerei: {
    hoch: ['Hitzewelle: {n} kommt mit dem Brauen nicht nach', '{n} wird Hauptsponsor der Regatta', 'Neue Limonade von {n} schlägt ein'],
    runter: ['{n} ruft 80.000 Flaschen zurück', 'Regenwoche: Strandbars bestellen bei {n} ab', 'Braumeister kündigt bei {n} und nimmt die Hefe mit'],
    vor: ['{n} legt heute Zahlen vor'],
  },
  spedition: {
    hoch: ['{n} liefert jetzt über Nacht, sogar pünktlich', 'Großmarkt unterschreibt bei {n}', '{n} kauft zwölf neue Laster, alle mit Bremsen'],
    runter: ['{n} sucht 14 Laster. Die Fahrer auch', 'Spritpreis steigt, {n} bleibt stehen', 'Brücke gesperrt, {n} fährt Umwege'],
    vor: ['{n} legt heute Zahlen vor'],
  },
  baufirma: {
    hoch: ['{n} baut das neue Stadion', 'Rathaus vergibt Uferstraße an {n}', '{n} wird erstmals vor Termin fertig'],
    runter: ['Neubau von {n} steht schief', 'Baustopp: Bei {n} fehlt der Zement, nicht die Rechnung', 'Buchprüfer ziehen bei {n} ein und nicht mehr aus'],
    vor: ['Stadtrat entscheidet heute über Auftrag an {n}'],
  },
  fluglinie: {
    hoch: ['{n} bekommt Nachtflugerlaubnis', '{n} verdoppelt Flotte auf vier Maschinen', '{n} fliegt jetzt auch bei Nebel. Meistens'],
    runter: ['Maschine von {n} landet auf Golfplatz', 'Luftaufsicht legt halbe Flotte von {n} still', 'Chef von {n} verreist, Rückflug nicht gebucht'],
    vor: ['Luftaufsicht prüft {n}, Ergebnis heute erwartet'],
  },
  zeitung: {
    hoch: ['{n} bringt Skandal exklusiv, Auflage verdoppelt', 'Geheimnisvoller Käufer sammelt Anteile an {n}', '{n} druckt jetzt in Farbe. In einer'],
    runter: ['{n} verliert Klage und Schreibmaschinen', 'Druckerei von {n} steht unter Wasser', '{n} verwechselt Bürgermeister mit Todesanzeige'],
    vor: ['Gerüchte um Verkauf von {n}'],
  },
  mine: {
    hoch: ['{n} zeigt glänzenden Stein. Geologe nickt', 'Neuer Stollen: {n} gräbt jetzt in die richtige Richtung', 'Esel von {n} hustet Goldstaub'],
    runter: ['Gold von {n} rostet', '{n} stößt auf Wasser, dann auf den Nachbarn', 'Geologe von {n} war früher Zauberer'],
    vor: ['{n} lädt zur Besichtigung, Helme mitbringen'],
  },
  funk: {
    hoch: ['{n} zeigt Telefon ohne Kabel. Es klingelt', '{n} verkauft Faxgerät an das Rathaus. Zwei', 'Investoren verstehen {n} nicht und kaufen'],
    runter: ['Tragbares Telefon von {n} wiegt elf Kilo', 'Vorführung bei {n}: Rauch, dann Applaus, dann Rauch', '{n} erfindet Gerät, das es schon gibt'],
    vor: ['{n} kündigt Erfindung an, Einzelheiten geheim'],
  },
};
const NEBENBEI = ['Bericht über {n} wird ohne Folgen dementiert', 'Händler rätseln über Meldung zu {n}'];
const GERUECHT = {
  runter: ['Gerücht: {n} zahlt Löhne in Gutscheinen', 'Am Hafen heißt es, bei {n} werden nachts Akten verbrannt', 'Gerücht: Gläubiger warten vor der Tür von {n}', 'Vorstand von {n} soll sich nach Inseln ohne Auslieferung erkundigt haben'],
  hoch: ['Gerücht: Großer Unbekannter kauft sich bei {n} ein', 'Am Hafen heißt es, {n} habe etwas Großes gefunden', 'Gerücht: Bei {n} knallen schon mittags die Korken', 'Die Putzkolonne von {n} kauft eigene Aktien'],
  offen: ['Bei {n} brennt nachts noch Licht. Niemand sagt, warum', 'Sondersitzung bei {n}, Kaffee wird nachbestellt'],
};
const AUSGANG = {
  pleite: ['{n} ist pleite. Aktien wertlos', 'Aus für {n}: Kasse leer, Chef weg, Tür offen', '{n} macht zu. Gläubiger teilen sich die Büropflanzen'],
  krise: ['Schlechte Zahlen bestätigt: {n} schrumpft', '{n} entlässt die Hälfte und den Hund', '{n} überlebt knapp, verkauft das Firmenauto'],
  ruhig: ['Entwarnung bei {n}: Es war nichts', 'Viel Lärm um {n}, wenig dahinter'],
  aufschwung: ['Großauftrag bestätigt: {n} legt kräftig zu', '{n} überrascht alle, auch sich selbst'],
  hoehenflug: ['Sensation: {n} geht durch die Decke', 'Ganz Blanco will Aktien von {n}'],
};
const VORLAUF = 75;

function meldungenVon(r, nr) {
  const f = fenster(r, nr);
  if (!f.ereignis) return [];
  const start = nr * FENSTER - r.versatz + Math.ceil(f.beginn), ende = start + SPRUNGDAUER + 1, id = r.aktie.id;
  if (pleiteIn(r, akte(r, abschnitt(r, start))) === null || Math.abs(pleiteIn(r, r.akte) - start) > 120) {
    const wandel = Math.log(kursInSekunde(r, ende) / kursInSekunde(r, start - 1));
    const wahl = (liste, a) => liste[streu(r.s, a, nr) % liste.length].replace('{n}', namen(r, start * TAKT));
    const irre = anteil(r.s, 906, nr) < 0.15, klein = Math.abs(wandel) < r.art.schwankung * 0.12;
    const texte = TEXTE[id], hoch = (wandel > 0) !== irre;
    const liste = [{ zeit: ende * TAKT, aktie: id, text: klein ? wahl(NEBENBEI, 907) : wahl(hoch ? texte.hoch : texte.runter, 908), wandel: Math.exp(wandel) - 1 }];
    if (anteil(r.s, 909, nr) < 0.4) liste.push({ zeit: (start - VORLAUF) * TAKT, aktie: id, text: wahl(texte.vor, 910), wandel: null });
    return liste;
  }
  return [];
}

// Gerüchte und Ausgang der Geschichte eines Abschnitts, dazu der Split an seinem Anfang
function geschichtenVon(r, nr) {
  const a = akte(r, nr), g = a.g, anfang = nr * r.spitze - r.versatz, id = r.aktie.id, liste = [];
  const name = namen(r, anfang * TAKT), wahl = (l, salz) => l[streu(r.s, salz, nr) % l.length].replace('{n}', name);
  if (a.split !== 1) liste.push({ zeit: anfang * TAKT, aktie: id, art: 'split', wandel: null,
    text: a.split > 1 ? `${name} legt Aktien zusammen: Aus ${a.split} werden 1, der Wert bleibt gleich` : `${name} teilt Aktien: Aus 1 werden ${Math.round(1 / a.split)}, der Wert bleibt gleich` });
  if (!g) return liste;
  for (const [i, stelle] of [0.35, 0.7].entries()) {
    if (anteil(r.s, 930 + i, nr) > 0.65) continue;
    const t = Math.floor(g.dauer * stelle), y = Math.log(erwartung(r, nr, g, t)), irre = anteil(r.s, 932 + i, nr) < 0.2;
    // Nur was der Kurs schon verrät, 20 Sekunden später
    const ton = Math.abs(y) < 0.2 * Math.abs(Math.log(g.x[1] < 1 ? g.x[1] : 0.4)) ? 0 : (y > 0) !== irre ? 1 : -1;
    liste.push({ zeit: (anfang + g.beginn + t + 20) * TAKT, aktie: id, art: 'geruecht', ton, wandel: null, text: wahl(GERUECHT[ton > 0 ? 'hoch' : ton < 0 ? 'runter' : 'offen'], 934 + i) });
  }
  const art = ARTEN[g.art], gross = art === 'pleite' || art === 'hoehenflug', vorher = erwartung(r, nr, g, g.dauer - 9);
  // Kleinere Ausgänge stehen manchmal erst Minuten später in der Zeitung
  const spaet = gross ? 1 : 2 + Math.floor(600 * Math.max(0, anteil(r.s, 936, nr) * 1.6 - 0.6));
  liste.push({ zeit: (anfang + g.schluss + spaet) * TAKT, aktie: id, art, text: wahl(AUSGANG[art], 937), wandel: g.x[g.art] / vorher - 1, name, faktor: g.x[g.art], minuten: Math.round(g.dauer / 60) });
  if (art === 'pleite') { const neu = namen(r, (anfang + g.schluss) * TAKT); liste.push({ zeit: (anfang + g.schluss + 20) * TAKT, aktie: id, art: 'neu', wandel: null, name: neu, text: `Neu an der Börse: ${neu} übernimmt Räume, Kunden und Kaffeemaschine` }); }
  return liste;
}

// Die letzten Schlagzeilen, neueste zuerst. wandel = Kursbewegung beim Ereignis, null bei Ankündigungen und Gerüchten.
// faktor und minuten: Ergebnis der ganzen Geschichte. art: 'pleite' | 'hoehenflug' (große Ereignisse), 'krise', 'aufschwung', 'ruhig', 'neu', 'geruecht', 'split' oder fehlt
export function nachrichten(zeitMs, saat, anzahl = 8, zurueckMs = 5400000, nur = null) {
  const liste = [], bis = zeitMs / TAKT, von = bis - zurueckMs / TAKT;
  for (const aktie of AKTIEN) {
    if (nur && aktie.id !== nur) continue;
    const r = reihe(aktie.id, saat);
    // +VORLAUF: Eine Ankündigung kann schon vor dem Fenster ihres Ereignisses erscheinen
    for (let nr = Math.floor((von + r.versatz) / FENSTER); nr <= Math.floor((bis + r.versatz + VORLAUF) / FENSTER); nr++) liste.push(...gemerkt(r, 'm', nr, meldungenVon));
    for (let nr = abschnitt(r, von - 700); nr <= abschnitt(r, bis); nr++) liste.push(...gemerkt(r, 'g', nr, geschichtenVon));
  }
  return liste.filter(m => m.zeit <= zeitMs && m.zeit > zeitMs - zurueckMs).sort((a, b) => b.zeit - a.zeit).slice(0, anzahl);
}
const zettel = new WeakMap();
function gemerkt(r, was, nr, rechne) {
  let m = zettel.get(r);
  if (!m || m.size > 2000) zettel.set(r, m = new Map());
  const name = was + nr;
  if (!m.has(name)) m.set(name, rechne(r, nr));
  return m.get(name);
}

export function nachricht(zeitMs, saat) {
  return nachrichten(zeitMs, saat, 1, 120000)[0] ?? null;
}

// ---------- Krypto: zwei Währungen aus der Garage, wild und mit engen Grenzen ----------

export const KRYPTO = [
  { id: 'palmcoin', kuerzel: 'PALM', name: 'Palmcoin', schwankung: 0.27 },      // Standardabweichung je Wurzel-Minute
  { id: 'mausmark', kuerzel: 'MAUS', name: 'Mausmark', schwankung: 0.33 },
];
export const KRYPTO_REGELN = { einsatz: 1000, klein: 100, auszahlung: 5000, gewinn: 8000, gebuehr: 0.02, tiefe: 60000 };
const RUNDE = 3600, STOSS = 600;          // jede Stunde neue Münzen; je 10 Minuten höchstens ein Absturz oder Rausch
const cent = n => Math.round(n * 100) / 100;

const kryptoReihen = new Map();
function kryptoReihe(id, saat) {
  const name = `krypto|${id}|${saat ?? ''}`;
  let r = kryptoReihen.get(name);
  if (r) return r;
  const k = KRYPTO.find(x => x.id === id);
  if (!k) throw new Error(`Unbekannte Währung: ${id}`);
  if (kryptoReihen.size > 200) kryptoReihen.clear();
  const s = textStreu(name);
  kryptoReihen.set(name, r = { s, v: k.schwankung / Math.sqrt(60), versatz: Math.floor(anteil(s, 900, 0) * RUNDE), baum: baum(13) });
  return r;
}
// t Sekunden nach Beginn der Runde, beginnt bei 1. Auch die Stöße haben im Mittel den Faktor 1
function kryptoFaktor(r, nr, t) {
  const ende = Math.sqrt(RUNDE) * glocke(r.s, 0, nr);
  let k = Math.exp(r.v * (t >= RUNDE ? ende : bewegung(r.baum, r.s, 0, nr, t / RUNDE, RUNDE, ende)) - r.v ** 2 / 2 * t);
  for (let i = 0; i * STOSS <= t && i < RUNDE / STOSS; i++) {
    const n = nr * RUNDE / STOSS + i, u = anteil(r.s, 950, n);
    // 12 %: Absturz auf ein Zehntel (2/2,9) oder Rausch auf das Dreifache (0,9/2,9)
    if (u < 0.12 && t >= (i + 0.02 + 0.96 * anteil(r.s, 951, n)) * STOSS) k *= u < 0.12 * 2 / 2.9 ? 0.1 : 3;
  }
  return k;
}
export function kryptoKurs(id, zeitMs, saat) {
  const r = kryptoReihe(id, saat), t = sekundeVon(zeitMs) + r.versatz, nr = Math.floor(t / RUNDE);
  return Math.max(1e-9, kryptoFaktor(r, nr, t - nr * RUNDE));
}
// Zu jeder vollen Runde tauscht der Bastler alte Münzen wertgleich in neue
export function kryptoTausch(id, vonMs, bisMs, saat) {
  const r = kryptoReihe(id, saat), bis = Math.floor((sekundeVon(bisMs) + r.versatz) / RUNDE);
  let f = 1;
  for (let nr = Math.max(Math.floor((sekundeVon(vonMs) + r.versatz) / RUNDE), bis - 2000); nr < bis; nr++) f /= Math.max(1e-9, kryptoFaktor(r, nr, RUNDE));
  return f;
}

const zahlAus = (n, a, b) => Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : a;
// Macht aus jedem gespeicherten Zustand einen gültigen und rechnet die Münzen auf jetzt um
function kryptoZustand(alt, zeitMs, saat) {
  const z = { gewinn: Math.min(KRYPTO_REGELN.gewinn, Number.isFinite(alt?.gewinn) ? alt.gewinn : 0), satt: alt?.satt === true, muenzen: {} };
  for (const { id } of KRYPTO) {
    const m = alt?.muenzen && Object.hasOwn(alt.muenzen, id) ? alt.muenzen[id] : null;
    if (!(m?.stueck > 0) || !(m.bezahlt > 0)) continue;
    const stand = zahlAus(m.stand, 0, zeitMs) || zeitMs;
    z.muenzen[id] = { stueck: zahlAus(m.stueck, 0, 1e15) / kryptoTausch(id, stand, zeitMs, saat), bezahlt: Math.min(m.bezahlt, KRYPTO_REGELN.einsatz), stand: zeitMs };
  }
  return z;
}
const rest = z => Math.max(0, KRYPTO_REGELN.gewinn - z.gewinn);
// Erlös für Münzen im Wert w: Der eigene Verkauf drückt den Kurs
const gedrueckt = w => w / (1 + w / KRYPTO_REGELN.tiefe) * (1 - KRYPTO_REGELN.gebuehr);

/** Für die Oberfläche: { kurs, stueck, bezahlt, wert (Erlös bei Verkauf jetzt), einsatzMax (noch möglich), gewinn, gewinnRest, satt } */
export function kryptoLage(zustand, id, zeitMs, saat) {
  const z = kryptoZustand(zustand, zeitMs, saat), m = z.muenzen[id], k = kryptoKurs(id, zeitMs, saat);
  return { kurs: k, stueck: m?.stueck ?? 0, bezahlt: m?.bezahlt ?? 0, wert: m ? verkaufe(z, id, 1, k).betrag : 0,
    einsatzMax: Math.max(0, Math.floor((z.satt ? KRYPTO_REGELN.klein : KRYPTO_REGELN.einsatz) - (m?.bezahlt ?? 0))), gewinn: z.gewinn, gewinnRest: rest(z), satt: z.satt };
}
/** { ok, text, zustand, betrag } betrag = abzubuchendes Geld */
export function kryptoKauf(zustand, id, betrag, zeitMs, saat) {
  if (!KRYPTO.some(k => k.id === id)) return { ok: false, text: 'Diese Münze gibt es nicht einmal hier.', zustand, betrag: 0 };
  const b = Math.floor(Number(betrag)), { einsatzMax } = kryptoLage(zustand, id, zeitMs, saat), z = kryptoZustand(zustand, zeitMs, saat);
  if (!(b >= 5)) return { ok: false, text: 'Unter 5 $ schaltet er den Rechner nicht ein.', zustand, betrag: 0 };
  if (b > einsatzMax) return { ok: false, text: einsatzMax < 5 ? 'Mehr nimmt der Bastler von dir nicht an.' : `Höchstens noch ${einsatzMax} $, mehr passt nicht auf die Diskette.`, zustand, betrag: 0 };
  const m = z.muenzen[id] ?? { stueck: 0, bezahlt: 0 };
  z.muenzen[id] = { stueck: m.stueck + b * (1 - KRYPTO_REGELN.gebuehr) / kryptoKurs(id, zeitMs, saat), bezahlt: m.bezahlt + b, stand: zeitMs };
  return { ok: true, text: `${KRYPTO.find(k => k.id === id).name} für ${b} $ gekauft. Der Drucker rattert.`, zustand: z, betrag: b };
}
function verkaufe(z, id, anteil, k) {
  const m = z.muenzen[id], R = KRYPTO_REGELN, wert = m.stueck * k * anteil;
  // Übersteigt der Erlös die Grenze je Verkauf, geht nur ein Teil weg, der Rest bleibt liegen
  const ziel = R.auszahlung / (1 - R.gebuehr), hoechstens = ziel / (1 - ziel / R.tiefe), teil = anteil * Math.min(1, hoechstens / (wert || 1));
  const bezahlt = m.bezahlt * teil, roh = gedrueckt(m.stueck * k * teil), betrag = Math.floor(Math.min(roh, bezahlt + rest(z)));
  return { teil, bezahlt, betrag: Math.max(0, betrag), leer: roh > bezahlt + rest(z) };
}
/** anteil 0..1. { ok, text, zustand, betrag, gewinn } betrag = Gutschrift auf die Bank */
export function kryptoVerkauf(zustand, id, anteil, zeitMs, saat) {
  const z = kryptoZustand(zustand, zeitMs, saat), m = Object.hasOwn(z.muenzen, id) ? z.muenzen[id] : null, a = zahlAus(Number(anteil), 0, 1);
  if (!m || a <= 0) return { ok: false, text: 'Davon hast du nichts.', zustand, betrag: 0, gewinn: 0 };
  const v = verkaufe(z, id, a, kryptoKurs(id, zeitMs, saat)), gewinn = cent(v.betrag - v.bezahlt);
  if (v.teil > 0.999) delete z.muenzen[id]; else { m.stueck *= 1 - v.teil; m.bezahlt -= v.bezahlt; }
  z.gewinn = Math.min(KRYPTO_REGELN.gewinn, cent(z.gewinn + gewinn));
  z.satt ||= z.gewinn >= KRYPTO_REGELN.gewinn - 1;
  const text = v.leer ? `${v.betrag} $ ausgezahlt. Der Bastler hat kein Geld mehr.` : v.teil < a - 1e-9 ? `${v.betrag} $ ausgezahlt, mehr war heute nicht in der Keksdose. Der Rest bleibt liegen.` : `Für ${v.betrag} $ verkauft.`;
  return { ok: true, text, zustand: z, betrag: v.betrag, gewinn };
}
