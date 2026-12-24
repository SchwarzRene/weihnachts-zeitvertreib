// Die Einwohner der Stadt, Tag und Nacht: so viele, wie die Karte Wohnungen hat. Ohne DOM, gehört zu einem Imperium.
//
// Person Nr. n entsteht nur aus Saat, Nummer und Generation, ihr Aufenthalt nur aus der gemeinsamen Uhr (stadtuhr). Beides
// ist in jedem Browser gleich und geht nie über das Netz. Übertragen werden nur Abweichungen (Eintrag `leute`): eingestellt,
// weggezogen, verletzt. Wer weg ist, wird nach drei Tagen durch jemand Neues ersetzt (Generation + 1).
//
// Vom Imperium gebraucht (fehlt etwas davon, läuft es ohne weiter):
//   lesen:   name, saat, jetzt() [ms], zeit [s], zufall, ich, figuren, konto { ansehen, fahndung, lagerGeld, lagerWare }, hitze, fahren.auto,
//            listen.eigene, spitzel.informanten, spitzel.beziehung(id), kreise.leumund, kreise.wirkung.zeugen, logistik.fahrzeuge
//   rufen:   melden(text, art), gutschreiben(betrag, 'bar'), kreise.erinnern('zeuge', ...)
//   Das Imperium ruft: tick(dt) nach den eigenen Figuren, neuerTag, befehl, moeglich, stand, gebietRaus/gebietRein (leute, wirt:*),
//            hoeren bei jedem Schuss, eingestellt(figur, preis) beim Anheuern, vergeben(id) davor.
// Die Figuren haben Kennungen ab n900000000, damit Spielstand, Spitzel und Netz sie wie jede andere Figur behandeln.

import { heimDazu } from '../handel/hallen.js';
import { KARTEN, blockiert, freieSicht, viertelBei } from './welt.js';
import { umladen, nehmen } from '../handel/waren.js';
import { NAMEN } from '../leute/geschichten.js';
import { wuerfel } from '../geld/bank.js';
import { MERKMALE, freierPunkt, gehen, imGespraech, neuerKopf, schaue, sprich } from '../regeln/figuren.js';
import { abstand, ganz, istObjekt, klemme, nah, rund, text as saubererText, zahl } from '../regeln/werte.js';
import { EINWOHNER, LOKALE, Wirte } from './wirte.js';
import { Mannschaften } from '../leute/mannschaften.js';
import { Verkehr, aufStrasse, querungen, vomAsphalt } from './fussweg.js';

// baukasten.js entsteht getrennt. Fehlt es, tragen alle die festen Passanten-Bilder.
const kasten = await import('../leute/baukasten.js').catch(() => null);

/** Folgt aus den Wohnungen der Karte, höchstens 2.500. */
export const ANZAHL = EINWOHNER;
export const TAGLAENGE = 480;                 // Sekunden je Spieltag
const ERSATZ = 3 * TAGLAENGE, GENESUNG = TAGLAENGE, STUNDE = TAGLAENGE / 24;
const NUMMER = 900_000_000, JE_GEN = 10_000;   // Kennung: n9, dann Generation und Nummer
const SEG = 14, ANFANG = 4;                   // Ein Plantag geht von 4 Uhr bis 4 Uhr, damit die Klubnacht zusammenbleibt
const TEMPO = 60, BUS_AB = 1400;

/** Gemeinsame Uhr, dieselbe Formel wie imperium.uhr: überall im Raum gleich. tageszeit 0 = Mitternacht, 0.5 = Mittag. */
export function stadtuhr(ms, saat = '', versatz = wuerfel(`${saat}|uhr`)) {
  const t = ms / 1000 / TAGLAENGE + versatz, tag = Math.floor(t), tageszeit = t - tag, wochentag = tag % 7;
  return { t, tag, tageszeit, stunde: tageszeit * 24, wochentag, wochenende: wochentag >= 5, nacht: tageszeit < 0.22 || tageszeit > 0.86 };
}

// --- Fester Zufall, schnell genug für tausende Leute ---

function keimAus(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return mische(h, 1); }
function mische(a, b) { let h = Math.imul(a ^ Math.imul(b + 1, 0x9e3779b1), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b); return (h ^ (h >>> 16)) >>> 0; }
const anteil = (a, b) => mische(a, b) / 4294967296;
let W = 0;
const saeen = (a, b) => { W = mische(a, b); };
function wurf() { W = (W + 0x6d2b79f5) | 0; let t = Math.imul(W ^ (W >>> 15), 1 | W); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const nimm = (l, z) => l[Math.min(l.length - 1, Math.floor(z * l.length))];

// --- Orte: Türen, Lokale, Strand, Marktstände, Laternen und Bänke als Treffpunkte ---

const STADT = KARTEN.stadt;
// [Beginn, Ende] in Stunden, über 24 heißt nach Mitternacht
export const OFFEN = { klub: [21, 28], restaurant: [11.5, 24], diner: [6, 24], bar: [17, 27], kino: [15, 24], kirche: [8, 20], strand: [8, 20], kasino: [12, 28], laden: [7, 21] };
const PLAETZE_DRIN = { klub: 130, restaurant: 70, diner: 60, bar: 60, kino: 120, kirche: 150 };
const STELLEN = {
  fabrik: [90, 'Fabrikarbeiter', 'Fabrikarbeiterin'], lagerhalle: [45, 'Lagerist', 'Lageristin'], gueterbahnhof: [40, 'Rangierer', 'Rangiererin'], rathaus: [45, 'Beamter', 'Beamtin'], boerse: [40, 'Makler', 'Maklerin'],
  bankhaus: [30, 'Bankangestellter', 'Bankangestellte'], bahnhof: [35, 'Schaffner', 'Schaffnerin'], schule: [30, 'Lehrer', 'Lehrerin'], hotel: [28, 'Portier', 'Rezeptionistin'], kasino: [34, 'Croupier', 'Croupière'], klub: [14, 'Barmann', 'Barfrau'],
  restaurant: [14, 'Koch', 'Köchin'], diner: [12, 'Kellner', 'Kellnerin'], bar: [8, 'Barmann', 'Barfrau'], kino: [10, 'Vorführer', 'Kartenverkäuferin'], laden_a: [12, 'Verkäufer', 'Verkäuferin'], laden_b: [12, 'Verkäufer', 'Verkäuferin'],
  eckladen: [8, 'Verkäufer', 'Verkäuferin'], radio: [12, 'Techniker', 'Redakteurin'], autohaus: [14, 'Mechaniker', 'Mechanikerin'], hangar: [18, 'Flugzeugmechaniker', 'Flugzeugmechanikerin'], kirche: [4, 'Küster', 'Küsterin'], villa: [5, 'Gärtner', 'Haushälterin'],
  buero: [60, 'Sachbearbeiter', 'Sachbearbeiterin'], werkstatt: [14, 'Mechaniker', 'Mechanikerin'], tankstelle: [8, 'Tankwart', 'Tankwartin'], stadion: [20, 'Platzwart', 'Platzwartin'], riesenrad: [10, 'Schausteller', 'Schaustellerin'],
  bootssteg: [45, 'Hafenarbeiter', 'Hafenarbeiterin'], stand: [6, 'Markthändler', 'Markthändlerin'],
};
const SPAET = new Set(['kasino', 'klub', 'restaurant', 'bar', 'kino', 'hotel', 'diner']);

const ORTE = [], NUMMER_VON = new Map();
function ortDazu(o) { o.nr = ORTE.length; o.viertel ??= viertelBei('stadt', o.x, o.y)?.id ?? 'umland'; ORTE.push(o); if (!NUMMER_VON.has(o.id)) NUMMER_VON.set(o.id, o.nr); return o.nr; }
// villa_b ist auch eine Villa
const grundbild = (b) => (Object.hasOwn(STELLEN, b) ? b : b.replace(/_[a-z]$/, ''));
// Kleine Häuser, in denen ein Spieler anfangen kann, haben keine anderen Mieter. Im Wohnblock fällt er nicht auf.
const EIGENHEIM = new Set((STADT.zuhause ?? []).map((z) => z.tuer).filter((id) => (STADT.tueren.find((t) => t.id === id)?.wohnungen ?? 0) <= 4));
for (const t of STADT.tueren) {
  const hier = (q) => Math.abs(q.x - t.x) < 40 && Math.abs(q.y - t.y) < 60, lokal = LOKALE.find((l) => hier(l) && !NUMMER_VON.has(l.id));
  const [id, o] = lokal ? [lokal.id, lokal] : Object.entries(STADT.orte).find(([, q]) => hier(q)) ?? [t.id, null];
  const nr = ortDazu({ id, tuer: t.id, name: o?.name ?? null, x: t.x, y: t.y, bild: lokal?.art ?? grundbild(t.bild), art: lokal?.art, viertel: t.viertel, wohnungen: lokal || EIGENHEIM.has(t.id) ? 0 : t.wohnungen, reihe: STADT.gaesteplaetze?.[id] ?? null });
  NUMMER_VON.set(t.id, nr);
}
const TUERORTE = [...ORTE];
for (const l of LOKALE) if (!NUMMER_VON.has(l.id)) ortDazu({ id: l.id, name: l.name, x: l.x, y: l.y, bild: l.art, art: l.art, viertel: l.viertel, reihe: STADT.gaesteplaetze?.[l.id] ?? null });
const TREFFS = [], STAENDE = [];
for (const o of STADT.objekte) {
  const v = viertelBei('stadt', o.x, o.y)?.id;
  if (!v || v === 'umland') continue;
  if (/^stand_/.test(o.bild)) STAENDE.push(ortDazu({ id: `s${ORTE.length}`, name: 'Marktstand', x: o.x, y: o.y + 24, bild: 'stand', viertel: v, weite: 45, frei: true }));
  else if (['laterne', 'bank', 'brunnen', 'telefonzelle'].includes(o.bild)) TREFFS.push(ortDazu({ id: `l${ORTE.length}`, name: null, x: o.x, y: o.y + 22, bild: 'treff', viertel: v, weite: o.bild === 'laterne' ? 90 : 70, frei: true }));
}
const nr = (id) => NUMMER_VON.get(id) ?? TREFFS[0];
// Strände und Stege, so viele die Karte hat
const orteWie = (muster) => Object.entries(STADT.orte).filter(([id]) => muster.test(id));
const STRAENDE = orteWie(/^strand(_\d+)?$/).map(([id, { x, y }]) => { const n = ortDazu({ id: `${id}platz`, name: 'Strand', x, y, bild: 'strand', weite: 260, frei: true, plaetze: STADT.gaesteplaetze?.[id] }); NUMMER_VON.set(id, n); return n; });
const STEGE = orteWie(/^bootssteg(_\d+)?$/).map(([id, { x, y }], n) => ortDazu({ id: n ? `steg_${n + 1}` : 'steg', name: 'Bootssteg', x, y, bild: 'bootssteg', weite: 110, frei: true }));
/** Die `n` nächsten aus einer Liste von Ortsnummern, nächste zuerst. */
function naechste(liste, o, n) {
  const l = [];
  for (const k of liste) {
    const d = (ORTE[k].x - o.x) ** 2 + (ORTE[k].y - o.y) ** 2;
    if (l.length === n && d >= l[n - 1][0]) continue;
    let p = l.length < n ? l.length : n - 1;
    while (p > 0 && l[p - 1][0] > d) { l[p] = l[p - 1]; p--; }
    l[p] = [d, k];
  }
  return l.map((e) => e[1]);
}
const vomBild = (muster) => ORTE.filter((o) => muster.test(o.bild) && !o.frei).map((o) => o.nr);
const LAEDEN = vomBild(/^(laden|eckladen)/), STAENDE_OFT = STAENDE.length ? STAENDE : LAEDEN, KINOS = vomBild(/^kino/), KIRCHEN = vomBild(/^kirche/);
const WOHNEN = ORTE.filter((o) => o.wohnungen > 0), WOHNUNGEN = WOHNEN.reduce((n, o) => n + o.wohnungen, 0);
const ARBEIT = ORTE.filter((o) => Object.hasOwn(STELLEN, o.bild)), NACHBARN = WOHNEN.map((o) => o.nr);
// Man bleibt in der Gegend: je Ort die nächsten Treffpunkte, je Wohnhaus auch Läden, Stände, Freunde und Freizeit
for (const o of ORTE) o.nahe = naechste(TREFFS, o, 9);
for (const o of WOHNEN) Object.assign(o, { laeden: naechste(LAEDEN, o, 4), staende: naechste(STAENDE_OFT, o, 10), freunde: naechste(NACHBARN, o, 14), kino: naechste(KINOS, o, 1)[0], kirche: naechste(KIRCHEN, o, 1)[0], strand: naechste(STRAENDE, o, 1)[0] });
/** Weite Wege macht man seltener. */
const lohnt = (von, nach) => (nach === undefined ? 0 : klemme(2600 / abstand(ORTE[von], ORTE[nach]), 0.2, 1));
// Arbeit liegt meist in der Nähe. Ein paar Ausgleichsrunden sorgen dafür, dass trotzdem jeder Betrieb seine Leute bekommt.
{
  // Ein Viertel mit wenig Betrieben bekommt größere, damit auch dort Leben ist
  const je = {}, stellen0 = (a) => STELLEN[a.bild][0];
  for (const a of ARBEIT) je[a.viertel] = (je[a.viertel] ?? 0) + stellen0(a);
  const schnitt = Object.values(je).reduce((n, x) => n + x, 0) / Object.keys(je).length, soll = ARBEIT.map((a) => stellen0(a) * klemme((0.6 * schnitt) / je[a.viertel], 1, 3));
  const gewicht = WOHNEN.map((o) => ARBEIT.map((a) => 0.01 + Math.exp(-abstand(o, a) / 1300))), zug = [...soll];
  const summe = (g) => g.reduce((n, w, j) => n + w * zug[j], 0), stellen = soll.reduce((n, x) => n + x, 0);
  for (let runde = 0; runde < 6; runde++) {
    const kommen = ARBEIT.map(() => 0);
    gewicht.forEach((g, h) => { const teil = WOHNEN[h].wohnungen / WOHNUNGEN / summe(g); g.forEach((w, j) => { kommen[j] += teil * w * zug[j]; }); });
    ARBEIT.forEach((_, j) => { zug[j] *= soll[j] / stellen / kommen[j]; });
  }
  WOHNEN.forEach((o, h) => { let n = 0; const ges = summe(gewicht[h]); o.stellen = Float32Array.from(gewicht[h], (w, j) => (n += (w * zug[j]) / ges)); });
}
// Lokale je Art, mit Ort und Klasse. Jeder hat je Art ein Stammlokal und eine Ausweiche.
const LOKALARTEN = ['klub', 'bar', 'restaurant', 'diner'], [KLUB, BAR, RESTAURANT, DINER] = [0, 1, 2, 3];
const AUSWAHL = LOKALARTEN.map((art) => LOKALE.filter((l) => l.art === art).map((l) => ({ nr: nr(l.id), klasse: ['einfach', 'mittel', 'nobel'].indexOf(l.klasse) / 2 })));
const PLATZ = AUSWAHL.map((l, art) => PLAETZE_DRIN[LOKALARTEN[art]] * (l.length > 1 ? 0.65 : 1));
// Je Wohnhaus die acht nächsten je Art, mit fertig gerechneter Entfernung. In den Klub fährt man auch weiter.
for (const o of WOHNEN) o.lokale = AUSWAHL.map((l, a) => naechste(l.map((x) => x.nr), o, 8).map((n) => ({ ...l.find((x) => x.nr === n), fern: abstand(o, ORTE[n]) / (a === KLUB ? 2600 : 1300) })));
// Mittags isst man bei der Arbeit um die Ecke
for (const o of ARBEIT) o.mittag = AUSWAHL.map((l) => naechste(l.map((x) => x.nr), o, 2));
const KLUBS = AUSWAHL[KLUB].map((k) => ORTE[k.nr]);
// Haltestellen: eigene aus welt.js, sonst weit verteilte Laternen
const HALTE = (Array.isArray(STADT.haltestellen) && STADT.haltestellen.length ? STADT.haltestellen : TREFFS.map((n) => ORTE[n]).reduce((l, o) => (l.every((p) => abstand(p, o) > 620) ? [...l, o] : l), [])).map(({ x, y }) => ({ x, y }));
for (const o of ORTE) { o.halt = HALTE.reduce((a, b) => (abstand(b, o) < abstand(a, o) ? b : a)); o.haltweg = abstand(o, o.halt); }
const VIERTEL = STADT.viertel.filter((v) => v.id !== 'umland');
// Charakter je Viertel aus dem, was dort steht: Wie bereitwillig man hier die Polizei ruft (Neigung je Schuss, wenn genug Leute
// ihn hören) und ob ohnehin viel Lärm ist. Hält eine Bande ein armes Viertel, ruft man seltener an.
const RUFT = {}, LEBHAFT = new Set(), ARM = new Set();
for (const v of VIERTEL) {
  const hier = ORTE.filter((o) => o.viertel === v.id), villen = hier.reduce((n, o) => n + (o.bild === 'villa' ? o.wohnungen : 0), 0), alle = hier.reduce((n, o) => n + (o.wohnungen ?? 0), 0), amt = hier.some((o) => /^(rathaus|boerse|bankhaus)/.test(o.bild));
  if ((v.wohlstand ?? 2) < 2) ARM.add(v.id);
  if (amt || hier.some((o) => o.bild === 'stand')) LEBHAFT.add(v.id);
  RUFT[v.id] = [0.44, 0.48, 0.55][(v.wohlstand ?? 2) - 1] * (LEBHAFT.has(v.id) && v.wohlstand > 1 ? 2.6 : villen > alle * 0.3 ? 1.1 : 1);
}
const BANDEN = new Set(['vipern', 'krone', 'docks']);
const viertelNr = (x, y) => { for (let i = 0; i < VIERTEL.length; i++) { const v = VIERTEL[i]; if (x >= v.x && x < v.x + v.b && y >= v.y && y < v.y + v.h) return i; } return VIERTEL.length; };

// --- Zustand einer Person ---

const SCHLAEFT = 0, DAHEIM = 1, DRINNEN = 2, DRAUSSEN = 3, UNTERWEGS = 4, IM_BUS = 5, SCHLANGE = 6, WEG = 7;
const ZUSTAND = ['schlaeft', 'daheim', 'drinnen', 'draussen', 'unterwegs', 'bus', 'schlange', 'weg'];
const imFreien = (a) => a === DRAUSSEN || a === UNTERWEGS || a === SCHLANGE;
// Kundschaft: Wer unterwegs ist, kauft eher als wer schläft
const KAUFT = [0.05, 0.45, 0.55, 1, 0.9, 0.2, 1.4, 0];
const [TAGSCHICHT, FRUEH, SPAETSCHICHT, NACHTSCHICHT, FREI] = [0, 1, 2, 3, 4];
const LUST = { klub: 1, bar: 2, kino: 4, strand: 8, markt: 16, fromm: 32, essen: 64 };

const NACHNAMEN = ['Varga', 'Moreno', 'Okoye', 'Lindt', 'Reyes', 'Haddad', 'Brandt', 'Costa', 'Ivanow', 'Sato', 'Duarte', 'Keller', 'Mbeki', 'Rossi', 'Novak', 'Flores', 'Yilmaz', 'Berger', 'Santos', 'Petrov', 'Amado', 'Krüger', 'Diallo', 'Marín', 'Horvat', 'Vega', 'Osman', 'Falk', 'Silva', 'Jansen', 'Paz', 'Kowal', 'Abadi', 'Sommer', 'Lago', 'Nkosi', 'Rivas', 'Thoma', 'Campos', 'Demir', 'Soler', 'Winter', 'Baptiste', 'Marek', 'Luna', 'Arslan', 'Prieto', 'Holm', 'Cruz', 'Wolff', 'Adeyemi', 'Serra', 'Pohl', 'Salinas', 'Tran', 'Bravo', 'Ziegler', 'Aguilar', 'Nassar', 'Ferro'];

// --- Aussehen ---

// Kleidung folgt der Arbeit; wer keine hat, zieht an, was das Geld hergibt
const KLEIDUNG = {
  boerse: 'reich', bankhaus: 'reich', klub: 'nacht', kasino: 'nacht', bar: 'nacht', rathaus: 'arbeit', schule: 'arbeit', hotel: 'arbeit', bahnhof: 'arbeit', restaurant: 'arbeit', diner: 'arbeit', kino: 'arbeit', radio: 'arbeit', villa: 'arbeit', kirche: 'arbeit',
  fabrik: 'handwerk', lagerhalle: 'handwerk', gueterbahnhof: 'handwerk', autohaus: 'handwerk', hangar: 'handwerk', werkstatt: 'handwerk', tankstelle: 'handwerk', buero: 'arbeit', bootssteg: 'handwerk', steg: 'handwerk',
};
function stilVon(bild, reich, alter) {
  const s = {}, nach = reich > 0.72 ? 'reich' : KLEIDUNG[bild] ?? (reich < 0.14 ? 'arm' : null);
  if (nach) s[nach] = true;
  if (alter > 62) s.alt = true;
  return s;
}

/** 'passant_a' oder ein Baukasten-Text 'b:' mit höchstens 12 Zeichen. */
export const gueltigesAussehen = (a) => typeof a === 'string' && (/^b:[\w+.-]{1,12}$/.test(a) || /^[a-z]+(_[a-z])?$/.test(a));
function aussehenAus(zufall, weiblich, stil = {}) {
  try { const a = kasten?.zufallsAussehen?.(zufall, { ...stil, weiblich }); if (gueltigesAussehen(a)) return a; } catch { /* dann eben ein festes Bild */ }
  return `passant_${(weiblich ? 'acegjlnp' : 'bdfhikmo')[Math.floor(zufall() * 8)]}`;
}

// --- Tagesplan. Schreibt Abschnitte in P: ab [Stunde], ort, modus (1 = im Freien), reise [Stunden], bus ---

const neuerPlan = (n) => ({ ab: new Float32Array(n * SEG), ort: new Int16Array(n * SEG), frei: new Uint8Array(n * SEG), reise: new Float32Array(n * SEG), bus: new Uint8Array(n * SEG), zahl: new Uint8Array(n), weck: new Float32Array(n), bett: new Float32Array(n), tag: new Int32Array(n).fill(-1) });
let P = null, BASIS = 0, N = 0, LETZT = 0, LETZT_FREI = 0, FREI_AB = 0;

function los(h, ort, frei = 0) {
  if (N >= SEG || (N && ort === LETZT && frei === LETZT_FREI)) return;
  const i = BASIS + N;
  if (N) h = Math.max(h, FREI_AB);
  if (h >= 28) return;
  const von = ORTE[N ? LETZT : ort], nach = ORTE[ort], d = Math.sqrt((von.x - nach.x) ** 2 + (von.y - nach.y) ** 2), bus = d > BUS_AB;
  P.ab[i] = N ? h : ANFANG; P.ort[i] = ort; P.frei[i] = frei; P.bus[i] = bus ? 1 : 0;
  P.reise[i] = (bus ? (von.haltweg + nach.haltweg) * 1.25 / TEMPO + 5 + d / 420 : (d * 1.25) / TEMPO) / STUNDE;
  FREI_AB = (N ? h : ANFANG) + P.reise[i] + 0.3;
  LETZT = ort; LETZT_FREI = frei; N++;
}
/** Meistens ins Stammlokal, sonst in die Ausweiche, ab und zu irgendwohin. */
function lokal(h, i, art, wer) {
  const z = wurf(), l = AUSWAHL[art];
  if (l.length) los(h, z < 0.72 ? wer.stamm[i * 4 + art] : z < 0.93 ? wer.zweit[i * 4 + art] : nimm(l, wurf()).nr);
}
const spaziergang = (h, um) => { const l = ORTE[um].nahe; los(h, nimm(l, wurf()), 1); if (wurf() < 0.75) los(FREI_AB + 0.2 + wurf() * 0.5, nimm(l, wurf()), 1); if (wurf() < 0.4) los(FREI_AB + 0.2 + wurf() * 0.5, nimm(l, wurf()), 1); };

/** Eine Unternehmung bei Tag. */
function unternehmung(h, heim, lust, we) {
  const zu = ORTE[heim], strand = lohnt(heim, zu.strand) * (lust & LUST.strand ? 0.3 : 0.12) * (we ? 1.5 : 1) * (h > 8.5 && h < 17.5 ? 1 : 0), markt = lohnt(heim, zu.staende[0]) * (lust & LUST.markt ? 0.34 : 0.17);
  let z = wurf();
  if ((z -= strand) < 0) los(h, zu.strand, 1);
  else if ((z -= markt) < 0) { los(h, nimm(zu.staende, wurf()), 1); if (wurf() < 0.6) los(FREI_AB + 0.3 + wurf() * 0.6, nimm(zu.staende, wurf()), 1); }
  else if (zu.kirche !== undefined && (z -= lust & LUST.fromm ? 0.1 : 0.02) < 0) los(h, zu.kirche);
  else if (zu.laeden.length && (z -= 0.1) < 0) los(h, nimm(zu.laeden, wurf()));
  else spaziergang(h, wurf() < 0.6 ? heim : LETZT);
  return FREI_AB + 0.6 + wurf() * 1.4;
}

function planen(p, i, wer, tag) {
  const { keim, typ, takt, heim: heime, job: jobs, lust: lueste, reich } = wer;
  saeen(keim[i], tag);
  P = p; BASIS = i * SEG; N = 0;
  const wt = tag % 7, we = wt >= 5, fest = wt === 4 || wt === 5, c = takt[i], heim = heime[i], job = jobs[i], art = typ[i], l = lueste[i];
  const jobFrei = ORTE[job]?.frei ? 1 : 0, dienst = art !== FREI && (art === TAGSCHICHT ? !we : wt !== 6), p2 = (a, b) => wurf() < a * (fest || we ? b : 1);
  let weck = 6.3 + c * 0.9 + wurf() * 1.2 + (dienst ? 0 : 1.4), bett = 22.4 + c * 1.2 + wurf();
  p.tag[i] = tag;
  if (art === NACHTSCHICHT) {
    const gestern = wt >= 1;
    los(4, gestern ? job : heim, gestern ? jobFrei : 0);
    los(5.6 + wurf(), heim);
    weck = 13.5 + wurf(); bett = 99;
    let h = weck + 0.8 + wurf();
    h = unternehmung(h, heim, l, we); if (wurf() < 0.4) unternehmung(h, heim, l, we);
    los(FREI_AB + 1, heim);
    if (dienst) los(20.3 + wurf(), job, jobFrei); else { bett = 27; if (wurf() < 0.4) lokal(20 + wurf() * 2, i, BAR, wer); los(24 + wurf(), heim); }
  } else {
    los(4, heim);
    if (c < 0 && wurf() < 0.16) { spaziergang(4.6 + wurf() * 1.2, heim); los(FREI_AB + 0.2, heim); weck = Math.min(weck, 5); }
    if (dienst && art !== SPAETSCHICHT) {
      const frueh = art === FRUEH, beginn = frueh ? 5.6 + wurf() * 0.6 : 7.2 + wurf() * 1.7 + Math.max(0, c) * 0.4, schluss = frueh ? 13.6 + wurf() * 0.8 : 15.8 + wurf() * 1.8;
      weck = Math.min(weck, beginn - 0.7);
      if (!frueh && wurf() < 0.3) { const ab = Math.max(6.2, weck + 0.3); if (wurf() < 0.6) lokal(ab, i, DINER, wer); else if (LAEDEN.length) los(ab, nimm(ORTE[heim].laeden, wurf())); }
      los(beginn, job, jobFrei);
      if (!frueh) {
        const mittag = 11.6 + wurf() * 1.4, z = wurf();
        const tisch = ORTE[job].mittag[z < 0.24 ? DINER : RESTAURANT];
        if (z < 0.36 && tisch.length) los(mittag, nimm(tisch, wurf())); else if (z < 0.66) los(mittag, nimm(ORTE[job].nahe, wurf()), 1);
        los(mittag + 1, job, jobFrei);
      }
      let h = schluss;
      if (wurf() < 0.72) h = unternehmung(h, heim, l, we);
      if (frueh && wurf() < 0.5) h = unternehmung(h + 0.4, heim, l, we);
      los(h, heim);
    } else {
      // Freier Tag oder Spätschicht
      const bis = dienst ? 12 : 17.3;
      let h = weck + 1 + wurf() * 1.6;
      if (wt === 6 && KIRCHEN.length && wurf() < (l & LUST.fromm ? 0.75 : 0.05)) { los(8.6 + wurf() * 0.8, ORTE[heim].kirche); h = 11 + wurf() * 0.7; }
      while (h < bis && N < 9) {
        if (h > 11.3 && h < 13.5 && wurf() < 0.25) { lokal(h, i, wurf() < 0.75 ? DINER : RESTAURANT, wer); h = FREI_AB + 0.8; } else h = unternehmung(h, heim, l, we);
        if (wurf() < 0.45) { los(h, heim); h = FREI_AB + 0.8 + wurf() * 1.5; }
      }
      if (dienst) { los(13.2 + wurf() * 0.9, job, jobFrei); los(21.6 + wurf() * 0.8, heim); bett = Math.max(bett, 23.6); } else los(h, heim);
    }
    // Abend
    let h = Math.max(FREI_AB + 0.3, 18.2 + wurf() * 1.4);
    if (h < 21) {
      const z = wurf() / (fest || we ? 1.35 : 1), a = 0.09 + reich[i] * 0.18 + (l & LUST.essen ? 0.11 : 0), b = a + (KINOS.length ? (l & LUST.kino ? 0.14 : 0.03) : 0), d = b + (l & LUST.bar ? 0.38 : 0.08), e = d + 0.15, f = e + 0.07, g = f + 0.07;
      if (z < a) lokal(h, i, RESTAURANT, wer); else if (z < b) los(h, ORTE[heim].kino); else if (z < d) lokal(h, i, BAR, wer); else if (z < e) spaziergang(h, heim); else if (z < f) los(h, nimm(ORTE[heim].freunde, wurf())); else if (z < g) lokal(h, i, DINER, wer);
      h = FREI_AB + 1.2 + wurf() * 1.2;
    }
    if (p2(l & LUST.klub ? 0.38 : 0.05, 2.1) && !(c < 0 && wurf() < 0.6)) {
      const an = Math.max(h, 20.9 + wurf() * 3);
      // Wie lange man bleibt, zählt ab der Ankunft, der Weg kann weit sein
      lokal(an, i, KLUB, wer); los(Math.min(27.6, Math.max(an, FREI_AB) + 2.2 + wurf() * 2.8), heim); bett = Math.max(bett, 24);
    } else {
      los(h, heim);
      if (c > 1 && wurf() < 0.3) { spaziergang(Math.max(h, 22) + wurf() * 2, heim); los(FREI_AB + 0.4, heim); bett = Math.max(bett, 25); }
    }
  }
  p.zahl[i] = N; p.weck[i] = weck; p.bett[i] = bett;
}

// Ergebnis von `lage`: Zustand, Ort, voriger Ort, Position. Modulweit, damit kein Objekt je Person entsteht.
let A = 0, O = 0, VON = 0, X = 0, Y = 0, S = 0;
function lage(p, i, h, wer) {
  const keim = wer.keim[i];
  const b = i * SEG;
  let k = p.zahl[i] - 1;
  while (k > 0 && p.ab[b + k] > h) k--;
  const s = b + k, o = ORTE[O = p.ort[s]], v = ORTE[VON = k ? p.ort[s - 1] : O], seit = h - p.ab[s], reise = p.reise[s];
  S = k;
  if (seit < reise) {
    A = UNTERWEGS;
    let u = seit / reise, von = v, nach = o;
    if (p.bus[s]) {
      const hin = v.haltweg * 1.25 / TEMPO / STUNDE, her = o.haltweg * 1.25 / TEMPO / STUNDE;
      if (seit < hin) { u = seit / hin; nach = v.halt; } else if (seit > reise - her) { u = 1 - (reise - seit) / her; von = o.halt; } else { A = IM_BUS; u = (seit - hin) / (reise - hin - her); von = v.halt; nach = o.halt; }
    }
    X = von.x + (nach.x - von.x) * u; Y = von.y + (nach.y - von.y) * u;
    return;
  }
  if (p.frei[s]) {
    A = DRAUSSEN;
    if (o.plaetze?.length) { const q = o.plaetze[mische(keim, 7 + k) % o.plaetze.length]; X = q.x; Y = q.y; } else { X = o.x + (anteil(keim, 11 + k) - 0.5) * 2 * o.weite; Y = o.y + (anteil(keim, 12 + k) - 0.35) * o.weite; }
    return;
  }
  X = o.x; Y = o.y;
  if (O === wer.heim[i]) A = h < p.weck[i] || h >= p.bett[i] ? SCHLAEFT : DAHEIM;
  else if (o.art === 'klub' && wer.job[i] !== O && seit - reise < 0.3 + anteil(keim, 21) * 1.1) A = SCHLANGE;
  else A = o.wohnungen && O !== wer.job[i] ? DAHEIM : DRINNEN;
}

const nummerVon = (id) => { const n = typeof id === 'string' && /^n9\d{8}$/.test(id) ? Number(id.slice(1)) - NUMMER : -1; return n < 0 || n % JE_GEN >= ANZAHL ? null : { nr: n % JE_GEN, gen: Math.floor(n / JE_GEN) }; };
// Kurzschrift für den gemeinsamen Eintrag: zwei Zeichen reichen bis 3843
const ZEICHEN = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', VIEL = ZEICHEN.length - 1;
const kurz = (n, l) => { let t = ''; for (n = Math.max(0, Math.floor(n)); l > 0; l--) { t = ZEICHEN[n % 62] + t; n = Math.floor(n / 62); } return t; };
const lang = (t) => { let n = t ? 0 : NaN; for (const z of t) { const w = ZEICHEN.indexOf(z); n = w < 0 ? NaN : n * 62 + w; } return n; };

export class Bewohner {
  #wer = { keim: new Uint32Array(ANZAHL), typ: new Uint8Array(ANZAHL), takt: new Float32Array(ANZAHL), heim: new Int16Array(ANZAHL), job: new Int16Array(ANZAHL), lust: new Uint8Array(ANZAHL), reich: new Float32Array(ANZAHL), mut: new Float32Array(ANZAHL), stamm: new Int16Array(ANZAHL * 4), zweit: new Int16Array(ANZAHL * 4) };
  #gen = new Uint16Array(ANZAHL);
  #haus = new Uint16Array(ANZAHL);            // Nummer der ersten Person im Haushalt
  #plan = neuerPlan(ANZAHL);
  #art = new Uint8Array(ANZAHL).fill(WEG);
  #x = new Float32Array(ANZAHL); #y = new Float32Array(ANZAHL);
  #ort = new Int16Array(ANZAHL); #vonOrt = new Int16Array(ANZAHL); #seg = new Uint8Array(ANZAHL);
  #weg = new Map();                           // nr -> { art: 'e'|'w'|'v', t [s], wer }
  #frisch = new Map();                        // eben eingestellt: nr -> { seit, preis }
  #karteikarten = new Map();                  // nr -> person(), damit Namen und Aussehen nur bei Bedarf entstehen
  /** Tür-Kennung -> Anteil heller Fenster 0..1. Immer dieselbe Map, höchstens einmal je Sekunde geändert. */
  fenster = new Map();
  #zeiger = 0;
  #zaehlt = null; #stand = null;              // laufende und fertige Zählung
  #schlange = new Map();                      // Klub -> wer davor wartet, der Reihe nach
  #da = new Map();                            // nr -> Figur
  #drin = new Int16Array(ANZAHL).fill(-1);    // in welchem Abschnitt die Figur schon durch die Tür ist
  #tuerZeit = new Map(); #anstehende = 0;
  #vorfaelle = [];
  #licht = new Map();                         // Ort -> bis wann nach einem Schuss Licht brennt
  #mitte = null; #mitteKarte = '';
  #uhr = { pflege: 0, sekunde: 0 };
  #geaendert = false; #sendeAb = 0;
  #mittel = null;
  #abfragen = new Map();

  constructor(imperium, stand = null) {
    this.imperium = imperium;
    this.#anzeige = { max: 70, breite: 1280, hoehe: 960 };
    this.saat = String(imperium.saat ?? '');
    this.#grund = keimAus(`${this.saat}|leute`);
    const s = istObjekt(stand) ? stand : {};
    // Haushalte: aufeinanderfolgende Nummern, eine bis vier Personen
    for (let i = 0; i < ANZAHL;) { const n = 1 + Math.floor(anteil(this.#grund, 50_000 + i) ** 1.3 * 3.99); for (let k = i; k < Math.min(ANZAHL, i + n); k++) this.#haus[k] = i; i += n; }
    this.groll = new Set((Array.isArray(s.groll) ? s.groll : []).filter((h) => typeof h === 'string' && /^h\d{1,8}$/.test(h)).slice(-40));
    this.#leuteLesen(s.leute);
    // Stammlokale: Volle Lokale werden unbeliebter. Gezählt wird nur die erste Generation, dann kommt überall dasselbe heraus.
    const gen = this.#gen.slice();
    this.#gen.fill(0);
    for (let i = 0; i < ANZAHL; i++) { this.#ableiten(i); for (let a = 0; a < 4; a++) this.#voll[this.#wer.stamm[i * 4 + a]] += 1 / (0.3 * PLATZ[a] * 10); }
    this.#gen.set(gen);
    for (let i = 0; i < ANZAHL; i++) if (gen[i]) this.#ableiten(i);
    this.wirte = new Wirte(this, istObjekt(s.wirte) ? s.wirte : null);
    this.mannschaften = new Mannschaften(this, Array.isArray(s.mannschaften) ? s.mannschaften : []);
    this.#pass(ANZAHL);
    this.#ms = this.ms;
  }
  #anzeige; #grund; #voll = new Float32Array(ORTE.length); #tag = null; #ms = 0;

  // --- Personen ---

  #ableiten(i) {
    const w = this.#wer, gen = this.#gen[i], haus = this.#haus[i], k = (w.keim[i] = mische(mische(this.#grund, i), gen));
    saeen(k, 1);
    // Der Reihe nach einziehen, damit jedes Haus nach seinen Wohnungen voll wird
    let z = ((haus + anteil(this.#grund, 90_000 + haus)) / ANZAHL) * WOHNUNGEN, heim = WOHNEN[0];
    for (const o of WOHNEN) { heim = o; if ((z -= o.wohnungen) < 0) break; }
    w.heim[i] = heim.nr;
    const c = wurf(); w.takt[i] = c < 0.26 ? -1 : c < 0.76 ? 0 : 1.7;
    const villa = heim.bild === 'villa'; w.reich[i] = klemme(wurf() * 0.7 + (villa ? 0.5 : 0), 0, 1);
    w.mut[i] = wurf();
    const y = wurf();
    let j = 0;
    while (j < ARBEIT.length - 1 && heim.stellen[j] <= y) j++;
    const job = ARBEIT[j];
    // Am Hafen wird rund um die Uhr geladen, sonst stünde dort nachts niemand
    const a = wurf(), hafen = ['bootssteg', 'lagerhalle', 'hangar'].includes(job.bild), nachts = job.bild === 'klub' || (job.bild === 'bar' && a > 0.6);
    w.typ[i] = a < 0.27 ? FREI : nachts ? NACHTSCHICHT : SPAET.has(job.bild) ? (a < 0.6 ? SPAETSCHICHT : TAGSCHICHT) : hafen ? (a < 0.5 ? NACHTSCHICHT : a < 0.7 ? SPAETSCHICHT : TAGSCHICHT) : a < 0.42 ? FRUEH : a < 0.5 && ['fabrik', 'gueterbahnhof', 'bahnhof'].includes(job.bild) ? NACHTSCHICHT : TAGSCHICHT;
    w.job[i] = job.bild === 'bootssteg' && !job.frei && STEGE.length ? naechste(STEGE, job, 1)[0] : job.nr;
    w.lust[i] = [0.24, 0.2, 0.25, 0.35, 0.35, 0.25, 0.3].reduce((n, p, j) => n | (wurf() < p + (j === 0 && c >= 0.76 ? 0.25 : 0) ? 1 << j : 0), 0);
    for (let a = 0; a < 4; a++) {
      let erst = -Infinity, zweit = -Infinity, e = heim.lokale[a][0]?.nr ?? 0, zw = e;
      for (const l of heim.lokale[a]) {
        // Nähe, Geldbeutel gegen Preisniveau, Geschmack, Gedränge
        const n = -l.fern - Math.abs(l.klasse - w.reich[i]) * 1.5 + anteil(k, 70 + l.nr) * 1.2 - this.#voll[l.nr];
        if (n > erst) { zweit = erst; zw = e; erst = n; e = l.nr; } else if (n > zweit) { zweit = n; zw = l.nr; }
      }
      w.stamm[i * 4 + a] = e; w.zweit[i * 4 + a] = zw;
    }
    this.#plan.tag[i] = -1;
    this.#karteikarten.delete(i);
  }

  id(i) { return `n${NUMMER + this.#gen[i] * JE_GEN + i}`; }
  /** Nummer zur Figuren-Kennung, -1 wenn die Person nicht (mehr) hier wohnt. */
  nummer(id) { if (Number.isInteger(id)) return id >= 0 && id < ANZAHL ? id : -1; const n = nummerVon(id); return n && this.#gen[n.nr] === n.gen ? n.nr : -1; }

  person(wen) {
    const i = this.nummer(wen);
    if (i < 0) return null;
    let p = this.#karteikarten.get(i);
    if (!p) {
      const w = this.#wer, gen = this.#gen[i], job = ORTE[w.job[i]], heim = ORTE[w.heim[i]], frei = w.typ[i] === FREI;
      saeen(w.keim[i], 2);
      const weiblich = wurf() < 0.5, vor = NAMEN.vor[Math.floor(wurf() * Math.floor(NAMEN.vor.length / 2)) * 2 + (weiblich ? 1 : 0)];
      // Wer zusammenwohnt, heißt meistens auch so
      const nach = nimm(NACHNAMEN, gen === 0 && wurf() < 0.75 ? anteil(this.#grund, 30_000 + this.#haus[i]) : wurf()), wert = (weit) => rund(klemme(1 + wurf() ** 1.6 * weit, 1, 5), 1);
      p = {
        nr: i, id: this.id(i), name: `${vor} ${nach}`, weiblich, alter: 20 + Math.floor(wurf() ** 1.4 * 55), aussehen: '', haushalt: this.#haushalt(i), eule: w.takt[i] > 1, lerche: w.takt[i] < 0, mut: rund(w.mut[i], 2),
        heim: { x: heim.x, y: heim.y, tuer: heim.tuer, viertel: heim.viertel }, beruf: frei ? '' : STELLEN[job.bild]?.[weiblich ? 2 : 1] ?? '', arbeit: frei ? null : { x: job.x, y: job.y, ort: job.id, viertel: job.viertel, name: job.name },
        lust: Object.keys(LUST).filter((k) => w.lust[i] & LUST[k]), werte: { verkauf: wert(3.1), kampf: wert(2.9), tempo: wert(3), loyalitaet: rund(1 + wurf() * 4, 1) }, merkmale: wurf() < 0.6 ? [nimm(MERKMALE, wurf())] : [],
      };
      if (p.merkmale[0] === 'treu') p.werte.loyalitaet = Math.max(4, p.werte.loyalitaet);
      if (p.merkmale[0] === 'verraeter') p.werte.loyalitaet = Math.min(2.5, p.werte.loyalitaet);
      p.aussehen = aussehenAus(wurf, weiblich, stilVon(frei ? '' : job.bild, w.reich[i], p.alter));
      this.#karteikarten.set(i, p);
    }
    return { ...p, zustand: ZUSTAND[this.#art[i]], x: this.#x[i], y: this.#y[i], ort: ORTE[this.#ort[i]].id };
  }
  #haushalt(i) { return this.#gen[i] ? `h${this.#gen[i] * JE_GEN + i}` : `h${this.#haus[i]}`; }

  /** Ein Satz für die Oberfläche. */
  satz(wen) {
    const p = this.person(wen);
    if (!p) return '';
    const o = ORTE[this.#ort[p.nr]], wo = o.name ?? (o.wohnungen ? (o.nr === this.#wer.heim[p.nr] ? 'nach Hause' : 'zu Besuch') : 'spazieren'), v = VIERTEL.find((x) => x.id === p.heim.viertel)?.name ?? '';
    const tut = { schlaeft: 'Schläft gerade.', daheim: 'Ist zu Hause.', drinnen: `Gerade hier: ${o.name ?? 'bei der Arbeit'}.`, draussen: `${o.name ? `Gerade hier: ${o.name}` : 'Vertritt sich die Beine'}.`, unterwegs: `Unterwegs: ${wo}.`, bus: 'Sitzt im Bus.', schlange: 'Wartet vor dem Eingang.', weg: '' }[p.zustand];
    return `${p.beruf || (p.alter > 60 ? 'In Rente' : 'Ohne feste Arbeit')}, wohnt im Viertel ${v}. ${tut}`.trim();
  }

  /** Wer für wen arbeitet: null, 'ich', Name des Mitspielers oder '' für weggezogen. */
  vergeben(id) {
    const n = nummerVon(id);
    if (!n || n.gen > this.#gen[n.nr]) return null;
    if (n.gen < this.#gen[n.nr]) return '';
    const e = this.#weg.get(n.nr);
    return !e || e.art === 'v' ? null : e.art === 'w' ? '' : e.wer === this.imperium.name ? 'ich' : e.wer;
  }

  // --- Uhr und Aufenthalt ---

  get ms() { return zahl(this.imperium.jetzt?.(), 0, 1e14, 0); }
  get zeit() { return zahl(this.imperium.zeit, 0, 1e12, 0); }
  get uhr() { return stadtuhr(this.ms, this.saat, this.imperium.versatz); }
  /** Die Uhr des Raums steht erst jetzt fest: Alle gehen dorthin, wo sie um diese Zeit wären. */
  uhrGestellt() { this.#tag = null; this.wirte.uhrGestellt(); this.#abfragen.clear(); this.#pass(ANZAHL); }
  zufall() { return zahl(this.imperium.zufall?.() ?? Math.random(), 0, 0.999999, 0.5); }
  #planzeit(ms) { const t = stadtuhr(ms, this.saat, this.imperium.versatz).t - ANFANG / 24, tag = Math.floor(t); return { tag, h: ANFANG + (t - tag) * 24 }; }
  offen(ort, ms = this.ms) { const z = OFFEN[/laden/.test(ort) ? 'laden' : ORTE[NUMMER_VON.get(ort)]?.art ?? ort], h = this.#planzeit(ms).h; return !z || (h >= z[0] && h < z[1] && !this.wirte?.gesperrt(ort)); }

  #leereZaehlung() { return { orte: new Uint16Array(ORTE.length), schlange: new Uint16Array(ORTE.length), aus: new Uint16Array(VIERTEL.length + 1), kauf: new Float32Array(VIERTEL.length + 1), art: new Uint16Array(8), wach: new Uint16Array(ORTE.length), wohnt: new Uint16Array(ORTE.length), wartend: [] }; }

  #zaehle(z, i) {
    if (A === WEG) { z.art[WEG]++; return; }
    const v = viertelNr(X, Y);
    z.art[A]++; z.kauf[v] += KAUFT[A];
    // Auf den Beinen ist, wer weder zu Hause noch im Bus sitzt
    if (A === DRINNEN || imFreien(A)) z.aus[v]++;
    if (A <= DRAUSSEN) z.orte[O]++;
    if (A === DAHEIM) z.wach[O]++;
    if (A === SCHLANGE) { z.schlange[O]++; z.wartend.push(i); }
    z.wohnt[this.#wer.heim[i]]++;
  }

  /** Rechnet `n` Leute weiter. Nach einer vollen Runde gilt die neue Zählung. */
  #pass(n) {
    const { tag, h } = this.#planzeit(this.ms), p = this.#plan, w = this.#wer;
    for (; n > 0; n--) {
      const i = this.#zeiger;
      this.#zaehlt ??= this.#leereZaehlung();
      if (p.tag[i] !== tag) { planen(p, i, w, tag); this.#drin[i] = -1; }
      if (this.#weg.size && this.#weg.has(i)) { A = WEG; O = w.heim[i]; X = ORTE[O].x; Y = ORTE[O].y; } else {
        lage(p, i, h, w);
        // Lokal zu oder Gegend zu heiß: in die Ausweiche, sonst nach Hause
        if ((A === DRINNEN || A === SCHLANGE) && ORTE[O].art && w.job[i] !== O && this.wirte?.meidet(ORTE[O].id, w.keim[i])) {
          const a = i * 4 + LOKALARTEN.indexOf(ORTE[O].art), statt = w.stamm[a] === O ? w.zweit[a] : w.stamm[a];
          if (statt !== O && !this.wirte.meidet(ORTE[statt].id, w.keim[i])) { O = statt; A = DRINNEN; } else { O = w.heim[i]; A = DAHEIM; }
          X = ORTE[O].x; Y = ORTE[O].y;
        }
      }
      this.#art[i] = A; this.#ort[i] = O; this.#vonOrt[i] = VON; this.#x[i] = X; this.#y[i] = Y; this.#seg[i] = S;
      this.#zaehle(this.#zaehlt, i);
      if (++this.#zeiger < ANZAHL) continue;
      this.#zeiger = 0;
      this.#stand = this.#zaehlt; this.#zaehlt = null;
      const an = (j) => p.ab[j * SEG + this.#seg[j]] + p.reise[j * SEG + this.#seg[j]];
      this.#schlange.clear();
      // Wer sichtbar ansteht, aber früher oder später dran ist als sein Plan, steht mit in der Reihe
      const wartend = new Set(this.#stand.wartend);
      for (const [j, f] of this.#da) if (f.k.ansteht === this.#ort[j]) wartend.add(j);
      for (const j of [...wartend].sort((a, b) => an(a) - an(b) || a - b)) { const o = this.#ort[j]; if (!this.#schlange.has(o)) this.#schlange.set(o, []); this.#schlange.get(o).push(j); }
      this.#fensterStellen();
    }
  }

  /** Zählung zu einem beliebigen Zeitpunkt. */
  #zaehlungZu(ms) {
    if (ms === undefined) return this.#stand;
    const key = Math.round(ms / 5000);
    if (this.#abfragen.has(key)) return this.#abfragen.get(key);
    const { tag, h } = this.#planzeit(key * 5000), z = this.#leereZaehlung(), p = this.#probe ??= neuerPlan(ANZAHL), w = this.#wer;
    for (let i = 0; i < ANZAHL; i++) { if (p.tag[i] !== tag) planen(p, i, w, tag); lage(p, i, h, w); this.#zaehle(z, i); }
    if (this.#abfragen.size > 30) this.#abfragen.delete(this.#abfragen.keys().next().value);
    this.#abfragen.set(key, z);
    return z;
  }
  #probe;

  /** Viertel: wie viele dort gerade (oder zur Zeit `ms`) auf den Beinen sind, ohne die daheim. Ort: alle, die dort sind. */
  anzahl(ziel, ms) {
    const z = this.#zaehlungZu(ms), v = VIERTEL.findIndex((x) => x.id === ziel);
    if (v >= 0) return z.aus[v];
    const o = NUMMER_VON.get(ziel);
    return o === undefined ? 0 : z.orte[o] + z.schlange[o];
  }
  gaeste(ort, ms) {
    const o = NUMMER_VON.get(ort), z = this.#zaehlungZu(ms);
    // Wer dort arbeitet, ist kein Gast: grob ein Drittel der Stellen je Schicht
    return o === undefined || !this.offen(ort, ms) ? 0 : klemme(z.orte[o] - Math.round((STELLEN[ORTE[o].bild]?.[0] ?? 0) * 0.35), 0, ORTE[o].art ? Math.round(PLATZ[LOKALARTEN.indexOf(ORTE[o].art)]) : PLAETZE_DRIN[ort] ?? 999);
  }
  schlange(ort = 'klub', ms) { const o = NUMMER_VON.get(ort); return o === undefined ? 0 : this.#zaehlungZu(ms).schlange[o]; }
  /** Übersicht: { schlaeft, daheim, drinnen, draussen, unterwegs, bus, schlange, weg } */
  verteilung(ms) { const z = this.#zaehlungZu(ms); return Object.fromEntries(ZUSTAND.map((n, i) => [n, z.art[i]])); }
  imFreien(ms) { const z = this.#zaehlungZu(ms).art; return z[DRAUSSEN] + z[UNTERWEGS] + z[SCHLANGE]; }

  /** Kundschaft für markt.js: 1 = Tagesschnitt dieses Viertels, nachts im Wohngebiet wenig, abends beim Klub viel. */
  kundschaft(viertel) {
    const v = VIERTEL.findIndex((x) => x.id === viertel);
    if (v < 0 || !this.#mittel || this.#mittel.n < 24) return 1;
    return rund(klemme((this.#stand.kauf[v] + 3) / (this.#mittel.kauf[v] / 24 + 3), 0.25, 2.5), 2);
  }
  /** Wie gut die Ecke gerade ist (0.7 bis 1.6): zählt Gäste und Schlange im Umkreis. */
  lauflage(x, y) { let n = 0; for (const o of ORTE) if (abstand(o, { x, y }) < 420) n += this.#stand.orte[o.nr] * (o.wohnungen ? 0.05 : 1) + this.#stand.schlange[o.nr] * 2; return rund(klemme(0.7 + n / 110, 0.7, 1.6), 2); }

  /** Anteil heller Fenster eines Hauses, 0..1. */
  #hell(o) {
    const z = this.#stand, wohnt = ORTE[o].wohnungen;
    const n = wohnt ? z.wach[o] / Math.max(1, z.wohnt[o]) : z.orte[o] ? 1 : OFFEN[ORTE[o].art ?? ORTE[o].id] && this.offen(ORTE[o].id) ? 0.8 : 0.08;
    // Grobe Stufen, damit die Szene selten neu malen muss
    return rund(Math.round(klemme(Math.max(n, (this.#licht.get(o) ?? 0) > this.zeit ? 0.7 : 0), 0, 1) * 10) / 10, 1);
  }
  #fensterStellen() { for (const t of TUERORTE) { const n = this.#hell(t.nr); if (this.fenster.get(t.tuer) !== n) this.fenster.set(t.tuer, n); } }

  /** Alle im Umkreis, auch drinnen. */
  nahe(x, y, r, { draussen = false } = {}) {
    const l = [];
    for (let i = 0; i < ANZAHL; i++) if (this.#art[i] !== WEG && (!draussen || imFreien(this.#art[i])) && (this.#x[i] - x) ** 2 + (this.#y[i] - y) ** 2 <= r * r) l.push({ nr: i, id: this.id(i), x: this.#x[i], y: this.#y[i], zustand: ZUSTAND[this.#art[i]], ort: ORTE[this.#ort[i]].id });
    return l;
  }

  // --- Takt ---

  tick(dt) {
    dt = zahl(dt, 0, 1, 0);
    if (!dt) return;
    const { zeit, ms } = this;
    // Nach einer Pause (Fenster war zu) stimmt keiner der alten Plätze mehr
    const sprung = Math.abs(ms - this.#ms) > 8000;
    this.#ms = ms;
    if (sprung) { this.#zeiger = 0; this.#zaehlt = null; for (const i of [...this.#da.keys()]) this.#entfernen(i); this.#mitte = null; }
    this.#pass(sprung ? ANZAHL : Math.min(ANZAHL, Math.ceil(ANZAHL * dt)));
    if (zeit >= this.#uhr.pflege) { this.#uhr.pflege = zeit + 0.25; this.#pflege(); }
    if (zeit >= this.#uhr.sekunde) { this.#uhr.sekunde = zeit + 1; this.#sekunde(); }
    // Die eigenen Leute haben ihre Wege schon gesucht, der Rest gehört den Bewohnern
    if (this.#da.size || this.mannschaften.gesichter.size) this.imperium.wegBudget = 1;
    this.verkehr.auffrischen(this.imperium);
    for (const [i, f] of this.#da) this.#figurTick(i, f, dt);
    this.mannschaften.tick(dt);
  }

  #sekunde() {
    this.#ablauf();
    const { tag } = this.uhr;
    if (this.#tag !== tag) { if (this.#tag !== null) this.#tageswechsel(tag); this.#tag = tag; }
    if (!this.#mittel || this.#mittel.n < 24) {
      // Vergleichswert: ein gewöhnlicher Mittwoch. Je Sekunde ein Teil der Leute, damit nichts ruckelt
      const m = this.#mittel ??= { n: 0, kauf: new Float32Array(VIERTEL.length + 1) }, p = this.#probe ??= neuerPlan(ANZAHL), bis = Math.ceil((ANZAHL * (m.n + 1)) / 24);
      for (let i = Math.ceil((ANZAHL * m.n) / 24); i < bis; i++) { planen(p, i, this.#wer, 2); for (let h = 0; h < 24; h++) { lage(p, i, ANFANG + h, this.#wer); m.kauf[viertelNr(X, Y)] += KAUFT[A]; } }
      m.n++;
    }
    for (const f of this.imperium.listen?.eigene ?? []) { const i = nummerVon(f.id) ? this.nummer(f.id) : -1; if (i >= 0 && !this.#weg.has(i)) this.eingestellt(f); }
    for (const [i, f] of this.#frisch) if (this.zeit - f.seit > 30) this.#frisch.delete(i);
    for (const [o, bis] of this.#licht) if (bis < this.zeit) this.#licht.delete(o);
    this.#vorfaelle = this.#vorfaelle.filter((v) => this.zeit - v.zuletzt < 25);
    this.wirte.sekunde();
  }

  /** Der Tageswechsel folgt der gemeinsamen Uhr, nicht dem Aufruf; so passt es auch, wenn das Imperium anders zählt. */
  neuerTag() {}

  #tageswechsel(tag) {
    // Wo es dauernd knallt, zieht man weg. Aus Tag und Saat, damit es überall dieselben sind.
    const t = Math.floor(this.ms / 1000);
    let n = 0;
    for (let i = 0; i < ANZAHL && n < 12; i++) if (!this.#weg.has(i) && zahl(this.imperium.hitze?.get?.(ORTE[this.#wer.heim[i]].viertel), 0, 100, 0) > 75 && anteil(this.#wer.keim[i], tag) < 0.03 && !this.#gebunden(this.id(i))) { this.#eintragen(i, { art: 'w', t, wer: '' }); n++; }
  }

  // --- Abweichungen: eingestellt, weggezogen, verletzt ---

  // Sofort aus der Stadt nehmen, sonst erscheint dieselbe Person bis zur nächsten Runde ein zweites Mal
  #eintragen(i, e) { this.#weg.set(i, e); this.#art[i] = WEG; this.#geaendert = true; }

  /** Nach drei Tagen wohnt jemand Neues dort. Folgt nur aus der Uhr, also überall gleich. */
  #ablauf() {
    const t = this.ms / 1000;
    for (const [i, e] of this.#weg) {
      if (t < e.t + (e.art === 'v' ? GENESUNG : ERSATZ)) continue;
      this.#weg.delete(i);
      if (e.art !== 'v') { this.#gen[i]++; this.#ableiten(i); }
    }
  }

  /** Vom Imperium nach dem Anheuern. false, wenn die Person schon vergeben ist. */
  eingestellt(figur, preis = 0) {
    const i = this.nummer(figur?.id);
    if (i < 0) return true;
    const wer = this.vergeben(figur.id);
    if (wer !== null) return wer === 'ich';
    this.#eintragen(i, { art: 'e', t: Math.floor(this.ms / 1000), wer: this.imperium.name });
    this.#frisch.set(i, { seit: this.zeit, preis: zahl(preis, 0, 1e6, 0) });
    this.#da.delete(i);
    delete figur.nr;
    return true;
  }

  /** Wer stirbt, ist sofort und für alle weg. Nach drei Tagen zieht jemand Neues ein. false bei fremder oder alter Kennung. */
  tot(id) {
    const i = typeof id === 'string' ? this.nummer(id) : -1;
    if (i < 0) return false;
    // Wer schon eingestellt war, wohnt für die Stadt nicht mehr hier; der Eintrag bleibt
    if (!this.#weg.has(i) || this.#weg.get(i).art === 'v') this.#eintragen(i, { art: 'w', t: Math.floor(this.ms / 1000), wer: '' });
    this.#entfernen(i);
    return true;
  }

  /** Höchstens vier Leute aus demselben Haushalt, die noch hier wohnen, auch nach dem Tod der Person. [{ id, name }] */
  angehoerige(id) {
    const n = typeof id === 'string' ? nummerVon(id) : null, liste = [];
    // Nur die ersten Bewohner teilen sich Wohnungen, wer später einzieht, wohnt allein
    if (!n || n.gen !== 0) return liste;
    for (let j = 0; j < ANZAHL && liste.length < 4; j++) if (j !== n.nr && this.#gen[j] === 0 && this.#haus[j] === this.#haus[n.nr] && (this.#weg.get(j)?.art ?? 'v') === 'v') liste.push({ id: this.id(j), name: this.person(j).name });
    return liste;
  }

  #verletzt(i, f) {
    if (this.#weg.has(i)) return this.#entfernen(i);
    this.#eintragen(i, { art: 'v', t: Math.floor(this.ms / 1000), wer: '' });
    if (f.boese) this.groll.add(this.#haushalt(i));
    if (this.groll.size > 40) this.groll.delete(this.groll.values().next().value);
    this.#entfernen(i);
  }

  /** Welche von zwei Einstellungen gilt: die frühere, bei Gleichstand der Name. */
  static #besser(a, b) {
    if (a.art !== b.art) return 'ewv'.indexOf(a.art) < 'ewv'.indexOf(b.art);
    return a.t !== b.t ? (a.art === 'v' ? a.t > b.t : a.t < b.t) : a.wer < b.wer;
  }

  #leuteSchreiben(hoechstens = 900) {
    const namen = [], teile = [], gen = [];
    const liste = [...this.#weg].sort((a, b) => b[1].t - a[1].t), raus = new Set();
    for (const [i, e] of liste) {
      if (teile.length >= hoechstens) { if (e.art !== 'v') raus.add(i); continue; }
      let n = e.wer ? namen.indexOf(e.wer) : 35;
      if (n < 0) { if (namen.length >= 34) continue; n = namen.push(e.wer) - 1; }
      teile.push(kurz(i, 2) + kurz(this.#gen[i], 2) + e.art + kurz(n, 1) + kurz(e.t, 6));
    }
    // Generationen einzeln oder als ganze Reihe mit Nachtrag für die hohen, je nachdem, was kürzer ist
    let mehr = 0, reihe = '', nachtrag = '', einzeln = '';
    for (let i = 0; i < ANZAHL; i++) {
      const g = Math.min(3843, this.#gen[i] + (raus.has(i) ? 1 : 0)), paar = g ? kurz(i, 2) + kurz(g, 2) : '';
      if (g) mehr++;
      einzeln += paar; reihe += ZEICHEN[Math.min(g, VIEL)];
      if (g >= VIEL) nachtrag += paar;
    }
    return { v: 2, n: namen, e: teile.join(''), g: mehr * 4 > ANZAHL + nachtrag.length ? `+${reihe}${nachtrag}` : einzeln };
  }

  /** Reicht der Platz nicht, gelten die ältesten Abgänge schon als ersetzt. Eine Nachricht darf höchstens 4096 Zeichen haben. */
  #leuteBis(zeichen) {
    let n = 260, w;
    do { w = this.#leuteSchreiben(n); n = Math.floor(n * 0.7); } while (n > 0 && JSON.stringify(w).length > zeichen);
    return w;
  }

  /** Führt fremde Abweichungen mit den eigenen zusammen. true, wenn der andere etwas noch nicht wusste. */
  #leuteLesen(w, vonAussen = false) {
    if (!istObjekt(w) || w.v !== 2) return true;
    const namen = (Array.isArray(w.n) ? w.n : []).slice(0, 35).map((n) => saubererText(n, 24)), jetzt = this.ms / 1000, kennt = new Set();
    const e = typeof w.e === 'string' ? w.e.slice(0, 12000) : '', g = typeof w.g === 'string' ? w.g.slice(0, 12000) : '', num = lang, reihe = g[0] === '+', genRein = new Uint16Array(ANZAHL);
    if (reihe) for (let i = 0; i < ANZAHL; i++) genRein[i] = num(g[1 + i] ?? '') || 0;
    for (let k = reihe ? 1 + ANZAHL : 0; k + 4 <= g.length; k += 4) { const i = num(g.slice(k, k + 2)); if (i < ANZAHL) genRein[i] = num(g.slice(k + 2, k + 4)) || 0; }
    for (let i = 0; i < ANZAHL; i++) if (genRein[i] > this.#gen[i]) { if (this.#weg.get(i)?.wer !== this.imperium.name || !this.#frisch.has(i)) this.#weg.delete(i); this.#gen[i] = genRein[i]; if (vonAussen) { this.#ableiten(i); this.#entfernen(i); } }
    let neues = false;
    for (let i = 0; i < ANZAHL; i++) if (this.#gen[i] > genRein[i]) neues = true;
    for (let k = 0; k + 12 <= e.length; k += 12) {
      const i = num(e.slice(k, k + 2)), gen = num(e.slice(k + 2, k + 4)), art = e[k + 4], t = num(e.slice(k + 6, k + 12)), wer = art === 'e' ? namen[num(e[k + 5])] : '';
      if (!(i < ANZAHL) || !'ewv'.includes(art) || (art === 'e' && !wer) || !(t < jetzt + 120) || gen !== this.#gen[i]) continue;
      if (t + (art === 'v' ? GENESUNG : ERSATZ) < jetzt) { if (art !== 'v') { this.#gen[i]++; this.#weg.delete(i); if (vonAussen) { this.#ableiten(i); this.#entfernen(i); } } continue; }
      kennt.add(i);
      const neu = { art, t, wer }, alt = this.#weg.get(i);
      if (alt && alt.art === art && alt.t === t && alt.wer === wer) continue;
      if (alt && Bewohner.#besser(alt, neu)) { neues = true; continue; }
      this.#weg.set(i, neu);
      this.#art[i] = WEG;
      if (vonAussen) { if (alt?.art === 'e' && alt.wer === this.imperium.name) this.#verloren(i, wer); else this.#entfernen(i); }
    }
    for (const i of this.#weg.keys()) if (!kennt.has(i)) neues = true;
    return neues;
  }

  /** Zwei haben fast gleichzeitig dieselbe Person angeheuert, der andere war schneller. */
  #verloren(i, wer) {
    const f = this.#frisch.get(i), s = this.imperium, id = this.id(i), figur = s.figuren.get(id);
    this.#frisch.delete(i);
    if (!f || !figur) return;
    s.figuren.delete(id);
    s.gutschreiben?.(f.preis + zahl(figur.geld, 0, 1e6, 0), 'bar');
    if (figur.ware >= 1) heimDazu(s, nehmen(figur, Math.floor(figur.ware)));
    s.listenBauen?.();
    s.melden?.(`${figur.name} hat schon bei ${wer} zugesagt. Dein Handgeld ist zurück.`, 'schlecht');
  }

  gebietRaus() {
    const l = this.wirte.gebietRaus();
    if (this.#geaendert && this.zeit >= this.#sendeAb) { this.#geaendert = false; this.#sendeAb = this.zeit + 1.5 + this.zufall() * 1.5; l.push({ id: 'leute', wert: this.#leuteBis(3700) }); }
    return l;
  }
  gebietRein(id, wert) {
    if (id === 'leute') { if (this.#leuteLesen(wert, true)) this.#geaendert = true; return true; }
    return this.wirte.gebietRein(id, wert);
  }

  // --- Figuren in der Nähe des Spielers ---

  /** Von der Oberfläche: wie viele Figuren das Gerät verträgt (Rechner 70, Telefon 35) und wie groß der sichtbare Ausschnitt ist (Weltpixel). */
  anzeige({ max, breite, hoehe } = {}) {
    const a = this.#anzeige;
    a.max = ganz(max, 10, 120, a.max); a.breite = zahl(breite, 200, 3000, a.breite); a.hoehe = zahl(hoehe, 200, 3000, a.hoehe);
  }
  /** Gleich nach dem Laden aufrufen, damit die Straße nicht erst nach dem ersten Takt lebt. */
  fuellen() { this.#pflege(); }
  get figurenzahl() { return this.#da.size; }
  sichtbar(x, y, rand = 70) { const m = this.#mitte, a = this.#anzeige; return Boolean(m) && Math.abs(x - m.x) < a.breite / 2 + rand && Math.abs(y - m.y) < a.hoehe / 2 + rand; }

  #gebunden(id) {
    const s = this.imperium;
    if (s.figuren.get(id)?.k?.gespraechBis > s.zeit) return true;
    if (s.spitzel?.informanten?.has?.(id)) return true;
    // Jemand ist gerade zu ihr geschickt
    for (const g of s.listen?.eigene ?? []) for (const x of g.auftrag?.schritte ?? []) if (x?.ziel?.figur === id) return true;
    return false;
  }

  #pflege() {
    const s = this.imperium, { ich } = s, m = s.fahren?.auto ?? ich;
    if (ich.karte !== 'stadt') { for (const i of [...this.#da.keys()]) this.#entfernen(i); this.#mitte = null; return; }
    const erste = !this.#mitte || abstand(this.#mitte, m) > 900;
    this.#mitte = { x: m.x, y: m.y };
    const a = this.#anzeige, ein = Math.max(1000, Math.hypot(a.breite, a.hoehe) / 2 + 260), aus = ein + 320;
    // Aus dem Spielstand geladene Figuren gehören wieder dazu
    for (const f of s.figuren.values()) if (f.art === 'passant' && f.nr === undefined && !f.mannschaft) { const i = this.nummer(f.id); if (i >= 0) { f.nr = i; this.#da.set(i, f); } }
    for (const [i, f] of this.#da) {
      if (s.figuren.get(f.id) !== f) { this.#da.delete(i); continue; }
      if (f.besitzer === 'ich') { this.eingestellt(f); continue; }
      const d = abstand(f, m), sieht = this.sichtbar(f.x, f.y);
      if (sieht || f.verletzt || f.k.redetBis > s.zeit) continue;
      if (this.#gebunden(f.id)) { if (d > 700) { const o = freierPunkt('stadt', this.#x[i], this.#y[i]); f.x = o.x; f.y = o.y; f.k.ziel = null; f.k.pfad.length = 0; f.drinnen = !imFreien(this.#art[i]); } continue; }
      if (d > aus || !(imFreien(this.#art[i]) || (this.#art[i] === IM_BUS && ORTE[this.#ort[i]].art === 'klub' && abstand(f, ORTE[this.#ort[i]]) < 1100)) || erste || (d > ein && this.#art[i] !== IM_BUS && abstand(f, { x: this.#x[i], y: this.#y[i] }) > 900)) this.#entfernen(i);
    }
    for (const id of s.spitzel?.informanten?.keys?.() ?? []) { const i = this.nummer(id); if (i >= 0 && !this.#da.has(i) && !s.figuren.has(id) && !this.#weg.has(i)) this.#erscheinen(i, { x: this.#x[i], y: this.#y[i] }).drinnen = !imFreien(this.#art[i]); }

    const liste = [];
    let steher = 0;
    if (this.#leer.length) this.#leer = this.#leer.filter((q) => q.bis > s.zeit);
    const { h } = this.#planzeit(this.ms), p = this.#plan, vorn = new Set(KLUBS.filter((o) => this.sichtbar(o.x, o.y, 0)).map((o) => o.nr));   // Klubs im Bild
    for (let i = 0; i < ANZAHL; i++) {
      // Klubgäste steigen eine Straße früher aus. Sonst kämen sie erst zu Fuß ins Bild, wenn ihre Zeit in der Schlange schon läuft
      if (!erste && !this.#leer.length && this.#art[i] === IM_BUS && vorn.has(this.#ort[i]) && !this.#da.has(i) && this.#drin[i] !== this.#seg[i] && !this.#weg.has(i)) {
        const o = ORTE[this.#ort[i]], j = i * SEG + this.#seg[i], d = abstand(o, m);
        if (p.ab[j] + p.reise[j] - h < 1.3 && d < ein) { liste.push([d - 300, i, true]); steher++; }
        continue;
      }
      if (!imFreien(this.#art[i]) || this.#da.has(i) || this.#weg.has(i) || this.#drin[i] === this.#seg[i]) continue;
      const d = Math.hypot(this.#x[i] - m.x, this.#y[i] - m.y);
      if (d >= ein) continue;
      if (this.#leer.some((q) => (q.x - this.#x[i]) ** 2 + (q.y - this.#y[i]) ** 2 < q.r * q.r)) continue;
      const gast = vorn.has(this.#ort[i]);
      liste.push([d + anteil(this.#wer.keim[i], 31) * 300 - (gast ? 600 : 0), i, gast]);
      if (gast) steher++;
    }
    let platz = a.max - this.#da.size, neu = erste ? a.max : 5;
    // Ist alles voll, machen Spaziergänger außerhalb des Bildes Platz für die Schlange vor dem Klub
    for (const [i, f] of steher && platz < 5 ? this.#da : []) if (platz < Math.min(5, steher) && !f.k.ansteht && !f.verletzt && !(f.k.redetBis > s.zeit) && !this.sichtbar(f.x, f.y) && !this.#gebunden(f.id)) { this.#entfernen(i); platz++; }
    this.#anstehende = 0;
    for (const [i] of this.#da) if (vorn.has(this.#ort[i])) this.#anstehende++;
    if (!liste.length || platz <= 0) return;
    liste.sort((p, q) => p[0] - q[0]);
    // Ein Drittel der Figuren bleibt für Klubgäste frei, solange welche kommen
    const frei = steher ? a.max * 0.35 : 0;
    for (const [, i, gast] of liste) {
      if (platz <= 0 || neu <= 0) break;
      if (!gast && platz <= frei - this.#anstehende) continue;
      const p = this.#auftritt(i, erste);
      if (!p) continue;
      this.#erscheinen(i, p, erste); platz--; neu--;
    }
  }

  /** Wo jemand ins Bild treten darf: außerhalb des Bildes, aus einer Tür oder aus einem Bus. Sonst null. */
  #auftritt(i, erste) {
    const soll = this.#art[i] === SCHLANGE ? this.#platzInSchlange(i, erste) : this.#art[i] === IM_BUS ? ORTE[this.#ort[i]] : { x: this.#x[i], y: this.#y[i] };
    if (erste) return soll;
    if (!this.sichtbar(soll.x, soll.y)) { const p = freierPunkt('stadt', soll.x, soll.y); return this.sichtbar(p.x, p.y, 40) ? null : p; }
    const von = ORTE[this.#vonOrt[i]], { zeit } = this;
    if (von.tuer && this.sichtbar(von.x, von.y, 0)) {
      if ((this.#tuerZeit.get(von.nr) ?? 0) > zeit) return null;
      this.#tuerZeit.set(von.nr, zeit + 1 + this.zufall() * 2.2);
      return { x: von.x, y: von.y };
    }
    for (const b of this.imperium.logistik?.fahrzeuge?.values?.() ?? []) if (b.art === 'bus' && this.sichtbar(b.x, b.y, 0)) {
      const key = `bus${b.id}`;
      if ((this.#tuerZeit.get(key) ?? 0) > zeit) continue;
      this.#tuerZeit.set(key, zeit + (this.zufall() < 0.6 ? 1 : 14));
      return freierPunkt('stadt', b.x, b.y + 46);
    }
    // Seitenstraße: von der Seite, von der die Person kommt
    return this.randpunkt(soll, Math.atan2(von.y - soll.y, von.x - soll.x || (i % 2 ? 1 : -1)));
  }

  /** Punkt knapp außerhalb des Bildes, von `p` aus in Richtung `winkel`. null, wenn dort nichts frei ist. */
  randpunkt(p, winkel) {
    const m = this.#mitte, a = this.#anzeige, dx = Math.cos(winkel), dy = Math.sin(winkel), bx = a.breite / 2 + 110, by = a.hoehe / 2 + 110;
    if (!m) return null;
    const t = Math.max(0, Math.min(Math.abs(dx) > 1e-6 ? ((dx > 0 ? m.x + bx : m.x - bx) - p.x) / dx : Infinity, Math.abs(dy) > 1e-6 ? ((dy > 0 ? m.y + by : m.y - by) - p.y) / dy : Infinity)), q = freierPunkt('stadt', p.x + dx * t, p.y + dy * t);
    return this.sichtbar(q.x, q.y) ? null : q;
  }

  /** Ein fester Treffpunkt in einem Viertel. */
  treffIn(viertel, text) { const l = TREFFS.filter((n) => ORTE[n].viertel === viertel), o = ORTE[nimm(l.length ? l : TREFFS, keimAus(text) / 4294967296)]; return { x: o.x, y: o.y }; }

  #erscheinen(i, ort, erste = false) {
    const s = this.imperium, p = this.person(i), auf = freierPunkt('stadt', ort.x + (this.zufall() - 0.5) * 14, ort.y + this.zufall() * 8), rand = vomAsphalt(auf), q = erste || !this.sichtbar(rand.x, rand.y) ? rand : auf, heim = { x: p.heim.x, y: p.heim.y }, job = p.arbeit ? { x: p.arbeit.x, y: p.arbeit.y } : heim;
    const f = {
      id: p.id, nr: i, art: 'passant', aussehen: p.aussehen, name: p.name, karte: 'stadt', x: q.x, y: q.y, richtung: 'unten', animation: 'stehen', leben: 100, maxLeben: 100, waffe: 'keine', besitzer: null, feind: false,
      werte: { ...p.werte }, erfahrung: 0, auftrag: { typ: 'bummeln' }, ware: 0, geld: 0, lohn: 0, stimmung: 60, spruch: '', merkmale: [...p.merkmale], haushalt: p.haushalt, plan: { heim, arbeit: job, freizeit: job, abend: heim },
    };
    if (this.groll.has(p.haushalt)) f.boese = true;
    f.k = neuerKopf(s);
    // Jeder geht etwas anders: eigenes Tempo, eigener Abstand zur Ideallinie
    f.k.gang = (0.82 + anteil(this.#wer.keim[i], 41) * 0.36) * (p.alter > 62 ? 0.8 : 1);
    f.k.seite = { x: (anteil(this.#wer.keim[i], 42) - 0.5) * 44, y: (anteil(this.#wer.keim[i], 43) - 0.5) * 44 };
    s.figuren.set(f.id, f);
    this.#da.set(i, f);
    return f;
  }

  #entfernen(i) { const f = this.#da.get(i); if (!f) return; this.#da.delete(i); if (this.imperium.figuren.get(f.id) === f && f.besitzer !== 'ich') this.imperium.figuren.delete(f.id); }

  /** Lockere Schlange entlang der Fassade, nicht wie an der Schnur gezogen. */
  #platzInSchlange(i, erste = false) {
    const o = ORTE[this.#ort[i]], alle = this.#schlange.get(o.nr) ?? [];
    // Es zählt nur, wer wirklich dasteht, sonst blieben vorn Lücken
    let n = 0;
    for (const j of alle) { if (j === i) break; if (erste || this.#da.get(j)?.k.ansteht === o.nr) n++; }
    const l = o.reihe?.length ? o.reihe : [{ x: o.x - 60, y: o.y }], q = l[Math.min(n, l.length - 1)], k = this.#wer.keim[i], zu = Math.max(0, n - l.length + 1);
    return { x: q.x + (anteil(k, 51) - 0.5) * 16 - (zu % 9) * 22, y: q.y + (anteil(k, 52) - 0.3) * 14 + Math.floor(zu / 9) * 20 };
  }

  verkehr = new Verkehr();

  /** Wie `gehen`, aber in Etappen und nicht genau auf der Ideallinie. */
  laufen(f, dt, ziel, tempo, genau = 16) {
    const { k } = f, { zeit } = this;
    if (imGespraech(this.imperium, f)) { k.spur = null; return false; }
    if (blockiert('stadt', ziel.x, ziel.y)) ziel = freierPunkt('stadt', ziel.x, ziel.y);
    const d = abstand(f, ziel);
    let z = ziel;
    if (d > 900) {
      if (!k.etappe || abstand(k.etappe, f) < 70 || k.etappe.x0 !== ziel.x || k.etappe.y0 !== ziel.y) k.etappe = { ...freierPunkt('stadt', f.x + ((ziel.x - f.x) / d) * 650, f.y + ((ziel.y - f.y) / d) * 650), x0: ziel.x, y0: ziel.y };
      z = k.etappe;
    }
    const panik = k.panikBis > zeit || k.angstBis > zeit;
    tempo *= k.gang ?? 1;
    if (this.verkehr.warten(f, zeit, tempo, panik)) { f.animation = 'stehen'; k.spur = null; return false; }
    k.plantSelbst = true;
    const pfad = k.pfad, da = gehen(this.imperium, f, dt, z, tempo, z === ziel ? genau : 40);
    k.plantSelbst = false;
    this.verkehr.heraus(f);
    if (k.pfad !== pfad && k.pfad.length > 1 && k.seite) {
      let v = f;
      for (let j = 0; j < k.pfad.length - 1; j++) {
        const p = k.pfad[j], x = p.x + k.seite.x, y = p.y + k.seite.y;
        if (!blockiert('stadt', x, y) && !blockiert('stadt', (x + v.x) / 2, (y + v.y) / 2)) { p.x = x; p.y = y; }
        v = p;
      }
    }
    if (k.pfad !== pfad && k.pfad.length && !panik) k.pfad = querungen(f, k.pfad);
    if (k.fehler >= 4) { k.fehler = 0; return true; }
    // Niemand läuft auf der Stelle: Wer drei Sekunden nicht vorankommt, gibt das Ziel auf
    if (!k.spur || abstand(k.spur, f) > 6 || f.animation !== 'gehen') k.spur = { x: f.x, y: f.y, seit: zeit };
    else if (zeit - k.spur.seit > 3) { k.spur = null; k.pfad.length = 0; f.animation = 'stehen'; return true; }
    return da && z === ziel;
  }

  #figurTick(i, f, dt) {
    const s = this.imperium, { k } = f, { zeit } = s;
    if (f.besitzer === 'ich' || s.figuren.get(f.id) !== f) return;
    if (f.verletzt) { f.animation = 'liegen'; if (zeit > (k.abholung ?? 0)) this.#verletzt(i, f); return; }
    // Wer angesprochen wird, bleibt stehen, dreht sich her und nickt ab und zu. Nur mitten auf der Straße geht man erst zu Ende hinüber
    const absage = k.geste?.bis > zeit;
    if ((k.gespraechBis > zeit || absage) && !(k.panikBis > zeit || k.angstBis > zeit) && !(aufStrasse(f) && k.pfad.length)) {
      schaue(f, s.ich.x - f.x, s.ich.y - f.y); f.animation = 'stehen'; k.spur = null; k.quert = false;
      if (absage) k.ruhe = 0;
      else if (!(k.nicktAb > zeit)) { if (k.nicktAb) k.geste = { art: 'ja', bis: zeit + 0.7 }; k.nicktAb = zeit + 4 + this.zufall() * 5; }
      if (k.steht) k.steht += dt;
      return;
    }
    if (!(k.gespraechBis > zeit)) k.nicktAb = 0;
    if (k.redetBis > zeit && nah(f, s.ich, 130)) { schaue(f, s.ich.x - f.x, s.ich.y - f.y); f.animation = 'stehen'; return; }
    if (k.panikBis > zeit || k.angstBis > zeit) {
      const o = k.schreck ?? s.ich;
      if (k.ab > zeit) { schaue(f, o.x - f.x, o.y - f.y); f.animation = 'stehen'; return; }
      if (!k.flucht) {
        // Weg vom Schuss, nach und nach zur Seite, wenn dort kein Durchkommen ist. Wer eine Tür vor sich hat, rettet sich hinein
        const r = Math.max(420, 1050 - abstand(f, o)), w = Math.atan2(f.y - o.y, f.x - o.x) + (this.zufall() - 0.5) * (1 + (k.versuch ?? 0));
        k.flucht = freierPunkt('stadt', f.x + Math.cos(w) * r, f.y + Math.sin(w) * r); k.ruhe = 0;
      }
      if (this.laufen(f, dt, k.flucht, 138, 24)) {
        f.animation = 'stehen';
        if (abstand(f, o) < 650 && (k.versuch = (k.versuch ?? 0) + 1) < 5) k.flucht = null;
        else if (!this.sichtbar(f.x, f.y) && !this.#gebunden(f.id)) this.#entfernen(i);
      }
      return;
    }
    k.versuch = 0;
    // Wer in die leere Straße hineinläuft, stutzt und kehrt um
    const q = this.#leer.length ? this.#leer.find((z) => z.bis > zeit && abstand(z, f) < z.r * 0.85) : null;
    if (q && !f.drinnen) { Object.assign(k, { schreck: q, panikBis: q.bis + this.zufall() * 6, panik: 'kehrt um', ab: zeit + 0.4 + this.zufall(), flucht: null, ziel: null, ruhe: 0 }); return; }
    if (k.flucht) { k.flucht = null; k.ziel = null; }
    const art = this.#art[i], o = ORTE[this.#ort[i]], key = this.#seg[i] * 8 + (art === SCHLANGE ? 6 : art === DRAUSSEN ? 3 : 0);
    if (f.drinnen) {
      // Gebundene Leute (Informanten) kommen vor die Tür, wenn man davorsteht
      if (art === SCHLAEFT || art === WEG || (!imFreien(art) && !nah(f, s.ich, 320))) { f.animation = 'stehen'; return; }
      f.drinnen = false; k.ziel = null;
    }
    if (k.key !== key) { k.key = key; k.ziel = null; k.ruhe = 0; }
    if (k.ruhe > zeit) { f.animation = 'stehen'; return; }
    // Vor dem Klub stellt sich jeder Gast an, auch wer zu Fuß schneller oder langsamer war als sein Plan
    const gast = o.art === 'klub' && this.#wer.job[i] !== o.nr;
    if (gast && (art === UNTERWEGS || art === IM_BUS) && abstand(f, o) < 330) k.ansteht = o.nr;
    if (gast && art === DRINNEN && k.ansteht !== o.nr && k.warGast !== key) k.ansteht = o.nr;
    if (art === SCHLANGE) k.ansteht = o.nr;
    if (k.ansteht === o.nr && k.steht && art === DRINNEN && zeit - k.steht > 4 + anteil(this.#wer.keim[i], 53) * 6) { k.ansteht = null; k.warGast = key; k.ziel = null; }
    if (!gast || k.ansteht !== o.nr) { k.ansteht = null; k.steht = 0; }
    if (k.ansteht === o.nr) { if (abstand(f, o) < 200) k.steht ||= zeit; const p = this.#platzInSchlange(i); if (!k.ziel || abstand(k.ziel, p) > (abstand(f, p) > 220 ? 90 : 12)) k.ziel = p; if (this.laufen(f, dt, k.ziel, k.steht ? 60 : 110, 7)) { schaue(f, o.x - f.x, 0); k.ruhe = zeit + 0.6 + this.zufall(); this.#plaudern(f, 0.02); } return; }
    if (art === DRAUSSEN && abstand(f, o) < 1500) {
      if (!k.ziel) {
        // Meistens bleibt man in der Nähe stehen, statt hin und her zu laufen
        const q = o.plaetze ? nimm(o.plaetze, this.zufall()) : null, erst = k.erst !== key, w = o.weite ?? 90;
        k.ziel = erst ? freierPunkt('stadt', this.#x[i], this.#y[i]) : q && abstand(q, f) < 260 ? q : freierPunkt('stadt', o.x + (this.zufall() - 0.5) * 2 * w, o.y + (this.zufall() - 0.35) * w);
        k.ziel = vomAsphalt(k.ziel); k.erst = key;
      }
      if (this.laufen(f, dt, k.ziel, 52)) { k.ziel = null; k.ruhe = zeit + 5 + this.zufall() * 14; this.#umsehen(f); this.#plaudern(f, 0.14); }
      return;
    }
    const weit = abstand(f, o);
    if (weit > 1500) {
      // Zum Bus: an der Haltestelle warten, bis einer kommt oder niemand mehr hinsieht
      const h = k.halt ??= HALTE.reduce((a, b) => (abstand(b, f) < abstand(a, f) ? b : a));
      if (!this.laufen(f, dt, { x: h.x + (k.seite?.x ?? 0), y: h.y + Math.abs(k.seite?.y ?? 0) }, 66, 26)) return;
      for (const b of s.logistik?.fahrzeuge?.values?.() ?? []) if (b.art === 'bus' && nah({ ...b, karte: 'stadt' }, f, 190)) return this.#hinein(i);
      k.ruhe = zeit + 1; if (!this.sichtbar(f.x, f.y)) this.#hinein(i);
      return;
    }
    k.halt = null;
    if (this.laufen(f, dt, o.tuer ? o : k.ziel ??= freierPunkt('stadt', o.x + (k.seite?.x ?? 0), o.y + 10), 62 + f.werte.tempo * 4, o.tuer ? 15 : 24)) {
      if (o.tuer && !nah({ ...o, karte: 'stadt' }, f, 40) && this.sichtbar(f.x, f.y)) k.ruhe = zeit + 1 + this.zufall() * 2;
      else if (o.tuer && !this.#gebunden(f.id)) this.#hinein(i); else { f.drinnen = Boolean(o.tuer) && !imFreien(art); k.ruhe = zeit + 3; }
    }
  }

  #hinein(i) { this.#drin[i] = this.#seg[i]; this.#entfernen(i); }
  #plaudern(f, chance) { if (this.zufall() < chance) sprich(this.imperium, f, 'passant'); }
  #umsehen(f) { for (const g of this.#da.values()) if (g !== f && g.animation === 'stehen' && abstand(f, g) < 75) { schaue(f, g.x - f.x, g.y - f.y); return; } schaue(f, this.zufall() - 0.5, this.zufall() - 0.3); }

  /** Ein festes Aussehen zu einem Text, etwa für Wirte. */
  aussehenFuer(text, weiblich, stil) { saeen(keimAus(text), 5); return aussehenAus(wurf, weiblich, stil); }

  /** Zusätzliche Figur aus dem Baukasten, etwa für Mannschaften. */
  gesicht(id, keim, ort, mehr) {
    const s = this.imperium, z = mische(keimAus(String(keim)), 3), p = freierPunkt('stadt', ort.x, ort.y);
    saeen(z, 4);
    const weiblich = wurf() < 0.4, name = NAMEN.vor[Math.floor(wurf() * Math.floor(NAMEN.vor.length / 2)) * 2 + (weiblich ? 1 : 0)];
    const f = { id, art: 'passant', aussehen: aussehenAus(wurf, weiblich), name, karte: 'stadt', x: p.x, y: p.y, richtung: 'unten', animation: 'stehen', leben: 100, maxLeben: 100, waffe: 'keine', besitzer: null, feind: false, werte: { verkauf: 1.5, kampf: 1.5, tempo: 2.5, loyalitaet: 3 }, erfahrung: 0, auftrag: { typ: 'bummeln' }, ware: 0, geld: 0, lohn: 0, stimmung: 60, spruch: '', merkmale: [], plan: { heim: p, arbeit: p, freizeit: p, abend: p }, ...mehr };
    f.k = neuerKopf(s);
    f.k.gang = 0.85 + wurf() * 0.3; f.k.seite = { x: (wurf() - 0.5) * 30, y: (wurf() - 0.5) * 30 };
    s.figuren.set(id, f);
    return f;
  }

  // --- Schüsse hört man ---

  /**
   * laut: 0 Messer, 1 Pistole, 2 MP, 0.2 mit Schalldämpfer. Ein Schuss trägt draußen gut 1.000 Pixel, nachts etwas weiter, drinnen halb so weit.
   * Liefert { gehoert, wach, zeugen, anruf, schweigt, erzaehlt, ohren, aufsehen, panik }. gehoert zählt nur, wer bei diesem Schuss neu aufhorcht,
   * ohren alle seit dem ersten Schuss, aufsehen ist 0 (Wüste) bis 1 (volle Straße), panik die Zahl der sichtbaren Leute, die reagieren.
   * anruf = null oder { in: Sekunden, wer } und kommt je Vorfall höchstens einmal. vonMir: Leumund, Ansehen und Bekanntschaft zählen.
   */
  hoeren(x, y, laut = 1, { vonMir = true } = {}) {
    const leer = { gehoert: 0, wach: 0, zeugen: [], anruf: null, schweigt: 0, erzaehlt: 0, ohren: 0, aufsehen: 0, panik: 0 };
    laut = zahl(laut, 0, 4, 0);
    if (!laut || !Number.isFinite(x) || !Number.isFinite(y)) return leer;
    const s = this.imperium, { zeit } = this, u = this.uhr, hier = { x, y }, vid = VIERTEL[viertelNr(x, y)]?.id;
    // Stille trägt weiter, Verkehr und Musik schlucken viel
    const klub = KLUBS.find((o) => abstand(o, hier) < 420 && this.gaeste(o.id) > 12), laerm = klub ? 0.65 : u.nacht ? 1.12 : LEBHAFT.has(vid) ? 0.92 : 1;
    const frei = 1130 * (laut < 1 ? laut : Math.min(1.25, 0.88 + 0.12 * laut)) * laerm, drinnen = frei * 0.5;
    let v = this.#vorfaelle.find((w) => abstand(w, hier) < 450);
    const neu = !v;
    if (neu) { v = { x, y, gehoert: new Set(), ohren: 0, mut: 0, groll: 0, rufer: -1, bester: 0, zeugen: 0, anruf: false, seit: zeit, zuletzt: zeit }; this.#vorfaelle.push(v); if (this.#vorfaelle.length > 12) this.#vorfaelle.shift(); }
    v.zuletzt = zeit;
    const { furcht = 5 } = vonMir ? s.kreise?.leumund ?? {} : {}, ansehen = vonMir ? zahl(s.konto?.ansehen, 0, 100, 0) : 0, gewicht = zahl(s.kreise?.wirkung?.zeugen, 0.2, 3, 1);
    const raus = { ...leer, zeugen: [] };
    for (let i = 0; i < ANZAHL; i++) {
      const art = this.#art[i];
      if (art === WEG || art === IM_BUS || v.gehoert.has(i)) continue;
      // Wer zu sehen ist, steht dort, wo die Figur steht
      const f = this.#da.get(i), fx = f && !f.drinnen ? f.x : this.#x[i], fy = f && !f.drinnen ? f.y : this.#y[i], d2 = (fx - x) ** 2 + (fy - y) ** 2;
      if (d2 > frei * frei) continue;
      const offen = f ? !f.drinnen : imFreien(art), d = Math.sqrt(d2), keim = this.#wer.keim[i];
      // Drinnen dämpfen Wände, im Klub hört man gar nichts. Nicht jedes Fenster steht offen
      if (!offen && (d > drinnen || (klub && this.#ort[i] === klub.nr) || anteil(keim, 63) < d / drinnen * 0.6)) continue;
      if (art === SCHLAEFT && anteil(keim, Math.floor(zeit)) > 0.75 - 0.5 * (d / drinnen)) continue;
      v.gehoert.add(i);
      raus.gehoert++;
      if (art === SCHLAEFT) raus.wach++;
      if (!offen && ORTE[this.#ort[i]].wohnungen) this.#licht.set(this.#ort[i], zeit + 70 + anteil(keim, 61) * 60);
      const sieht = offen && d < 450 && v.zeugen < 12 && freieSicht('stadt', { x: fx, y: fy }, hier), bekannt = vonMir ? zahl(s.spitzel?.beziehung?.(this.id(i)), 0, 100, 10) : 0, boese = this.groll.has(this.#haushalt(i));
      // Angst wirkt doppelt: Wer es gesehen hat, traut sich weniger als wer es nur gehört hat
      const traut = (0.4 + 1.2 * this.#wer.mut[i]) * (1 - ansehen / 180) * (1 - bekannt / 115) * (1 - furcht / (sieht ? 105 : 130)) * (boese ? 3 : 1);
      // Am Rand hält man es eher für einen Auspuff
      const ohr = d > frei * 0.7 ? 0.5 : 1;
      v.ohren += ohr; v.mut += traut * ohr;
      if (boese) v.groll++;
      const wert = traut * ohr * this.zufall();
      if (wert > v.bester) { v.bester = wert; v.rufer = i; }
      const redet = this.zufall() > 0.72 + 0.2 * (furcht / 100);
      if (redet) raus.erzaehlt++; else raus.schweigt++;
      if (sieht) { v.zeugen++; raus.zeugen.push({ nr: i, id: this.id(i), name: this.person(i).name, reaktion: redet ? 'erzaehlt' : 'schweigt' }); }
    }
    raus.ohren = v.gehoert.size;
    raus.aufsehen = rund(1 - Math.exp(-v.ohren / 22), 2);
    // Viele Ohren machen einen Anruf wahrscheinlich, aber nie sicher: Jeder denkt, ein anderer ruft schon an
    if (!v.anruf && v.rufer >= 0) {
      const wer = s.gebiete?.get?.(vid)?.besitzer ?? null, bande = ARM.has(vid) && BANDEN.has(wer) ? 0.4 : 1;
      const neigung = ((RUFT[vid] ?? 0.1) * bande * (v.mut / v.ohren) * (1 - Math.exp(-v.ohren / 9)) ** 2 + Math.min(0.4, v.groll * 0.15)) * gewicht * (laut < 1 ? laut ** 2 : Math.sqrt(laut));
      if (this.zufall() < 1 - Math.exp(-neigung)) {
        v.anruf = true;
        raus.anruf = { in: Math.round(Math.max(3, Math.min(11 - (zeit - v.seit), 4 + this.zufall() * 5 + (u.nacht ? 1 : 0)))), wer: this.id(v.rufer) };
        const z = raus.zeugen.find((w) => w.nr === v.rufer);
        if (z) { raus[z.reaktion]--; z.reaktion = 'ruft'; }
      }
    }
    raus.panik = this.#erschrecken(hier, frei, laut);
    if (raus.gehoert) this.#fensterStellen();
    if (vonMir && neu) for (const z of raus.zeugen.filter((w) => w.reaktion === 'erzaehlt').slice(0, 2)) s.kreise?.erinnern?.('zeuge', { figur: z.id, name: z.name, viertel: vid });
    return raus;
  }

  /** Alle sichtbaren Leute reagieren sofort: Die meisten rennen, manche erstarren, manche gaffen kurz. Weiter weg dreht man nur den Kopf. */
  #erschrecken(hier, frei, laut) {
    const s = this.imperium, { zeit } = this, nahe = Math.min(700, frei * 0.65);
    let n = 0;
    for (const f of s.figuren.values()) {
      if (f.art !== 'passant' || f.karte !== 'stadt' || f.verletzt || f.drinnen || f.mannschaft || f.k.zivil || f.besitzer) continue;
      const d = abstand(f, hier), { k } = f, w = keimAus(f.id);
      if (d > frei) continue;
      if (d > nahe) { if (!(k.panikBis > zeit)) { schaue(f, hier.x - f.x, hier.y - f.y); f.animation = 'stehen'; k.ruhe = Math.max(k.ruhe ?? 0, zeit + 1 + anteil(w, 64) * 1.5); } continue; }
      n++;
      const los = anteil(w, 65);
      if (!(k.panikBis > zeit)) {
        k.panik = d < 160 || los < 0.7 ? 'rennt' : los < 0.87 ? 'erstarrt' : 'gafft';
        k.ab = zeit + anteil(w, 66) * 0.5 + (k.panik === 'rennt' ? 0 : 2 + anteil(w, 67) * 5);
        k.flucht = null; k.ziel = null; k.ruhe = 0; k.redetBis = 0;
        if (f.nr === undefined) k.pfad.length = 0;
      } else if (k.panik !== 'rennt' && k.ab > zeit + 0.6) k.ab = zeit + 0.6;   // beim zweiten Schuss rennen auch die anderen
      k.schreck = hier;
      k.panikBis = zeit + 45 + anteil(w, 68) * 20;
      k.angstBis = Math.max(k.angstBis ?? 0, k.panikBis);
    }
    // Eine Minute lang traut sich niemand auf diese Straße
    if (laut >= 0.5) { const l = this.#leer.find((q) => abstand(q, hier) < 250); if (l) l.bis = zeit + 55; else { this.#leer.push({ ...hier, r: nahe, bis: zeit + 55 }); if (this.#leer.length > 8) this.#leer.shift(); } }
    return n;
  }
  #leer = [];

  // --- Befehle, Auswahl, Spielstand ---

  befehl(typ, daten, test = false) { const d = istObjekt(daten) ? daten : {}; return this.wirte.befehl(typ, d, test) ?? this.mannschaften.befehl(typ, d, test); }
  moeglich(ziel) { return typeof ziel === 'string' ? [...this.wirte.moeglich(ziel), ...this.mannschaften.moeglich(ziel)] : []; }
  /** Ein Satz und höchstens drei Anzeigen zu Lokal, Mannschaft oder Person, sonst null. */
  zustand(ziel) { return this.wirte.zustand(ziel) ?? this.mannschaften.zustand(ziel) ?? (this.nummer(ziel) >= 0 ? { satz: this.satz(ziel), bedarf: {} } : null); }

  stand() {
    const s = { v: 1, groll: [...this.groll], wirte: this.wirte.stand(3400), mannschaften: this.mannschaften.stand() }, rest = 5990 - JSON.stringify(s).length;
    s.leute = this.#leuteBis(rest - 9);
    return s;
  }
}

