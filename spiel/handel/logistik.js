// Laster, Lager, Straßen, Streifenwagen, Sperren. Ohne DOM, gehört zu einem Imperium.
//
// Das braucht die Logistik vom Imperium, sonst nichts:
//   lesen:  konto { fahndung, ansehen, ware, bank, tag }, gunst { polizei, militaer } (> 0 wirkt), bauten, gebiete,
//           figuren, ich, zufall() -> 0..1; bewohner.wirte { lokale, gesperrt(ort), anliefern(ort, menge, mix) -> { menge, geld, mix? }, wunsch?(ort) -> Sorte } (darf fehlen)
//   lesen, darf fehlen: hitze (Map), einsatzstufe(viertel) -> 0..4, maxWare, jetzt() in ms (für die Ampeln), nacht (bool),
//           fahren.auto { x, y }, fahren.autos (Map), spitzel.dienste [{ art, rest, ziel }], spitzel.weiss(thema, viertel)
//   zahlen(betrag, 'bar'|'bank'|'beides') -> bool    bucht ab oder tut nichts
//   gutschreiben(betrag, 'bar'|'bank')
//   melden(text, 'gut'|'schlecht'|'info')
//   fahndungPlus(n, grund), ansehenPlus(n)           n darf negativ sein
//   zaehlen(typ, n)                                  Zielfortschritt: laster, geliefert, umgeleitet, lager, strassen
//   darf fehlen: hitzePlus(viertel, n, grund), einsatzDa(x, y, streifeId), spitzel.dienstVerbraucht(dienst) -> bool,
//           effekt({ typ: 'unfall' | 'hupe', x, y }), fremde (Map -> { figuren }), figur.k.quert (will gerade über die Straße), festnehmen(figurId, grund), fahren.unfallAufnahme(autoId, streife)
//   schreiben: konto.ware und konto.sorten (lagerHolen, lagerBringen), bau.produktion, figur.auftrag, figur.imFahrzeug (Fahrzeug-id oder 'zug', auch bei `ich`), x/y der Mitfahrer,
//           figur.ware (nur Verluste unterwegs), auto.verliehen, x, y, zustand (geliehene Autos aus fahren.autos)
//
// Lieferungen landen in den Hallen (hallen.js): `hallen` und `ankuenfte` sind zum Zeichnen und Nachsehen.
//
// Das ruft das Imperium auf: tick, befehl, moeglich, stand, ankunft, entnehmen, einlagern, kundschaft, einsatz,
// reise, reiseAbbrechen (ankunft kennt auch 'zug' und 'gueterbahnhof'). Von fahren.js: unfallMelden, unfallVorbei.
//
// Für Fußgänger: faehrtHier(x, y, sekunden) -> bool, zebras [{ x, y, w: Winkel der Straße, halb: halbe Fahrbahn }].
//
// Drei Sorten (waren.js): `was` ist eine Sorte, eine Mischung oder nur { gras?, lsd? }, dann ist der Rest Schnee.
// Fehlt es, wird anteilig von allem genommen. Platz zählt nach Raum: Gras 2, Schnee 1, LSD 0,25.
import { KARTEN, ampelPhase, strassenpunkt, strassenweg, viertelBei } from '../stadt/welt.js';
import { FAHRT, HALLEN, STEGE, ankuenfteBei, bootLadung, fahrtLage, fahrtWeg, fahrtZeiten, hallenPlatz, halleDa, heimPlatz, liegegeld, linieZur, linienLage, stegStufe, zielhafen } from './hallen.js';
import { TAG } from '../regeln/werte.js';
import { ALLE_SORTEN, SORTEN, geben, istSorte, leer, menge as summe, mischung, mixText, nehmen, raumVon, sortenLaden } from './waren.js';

export const FAHRZEUGE = {
  lieferwagen: { name: 'Lieferwagen', stufe: 1, preis: 2500, platz: 40, tempo: 140, auffaellig: 0.4, spuren: 1, fund: 0.7 },
  laster: { name: 'Laster', stufe: 2, preis: 7500, platz: 100, tempo: 115, auffaellig: 0.7, spuren: 1.4, fund: 0.85 },
  tarnlaster: { name: 'Eiswagen', stufe: 3, preis: 16000, platz: 70, tempo: 125, auffaellig: 0, spuren: 0.6, fund: 0.3 },
};
// Wagen und Bus, in denen eigene Leute unterwegs sind (siehe reise)
const REISEWAGEN = { name: 'Wagen', platz: 20, tempo: 170, auffaellig: 0.2, fund: 0.5 };
const REISEBUS = { name: 'Bus', platz: 15, tempo: 100, auffaellig: 0, fund: 0.6 };
const ZU_FUSS_BIS = 1200;
const ZUR_HALTESTELLE = 700;
const UNFALLSTRECKE = 3000;          // eine übliche Fahrt, darauf bezieht sich unfallChance
const VERHALTEN = { warten: 'Warten und ruhig bleiben', fliehen: 'Mit der Ware zu Fuß weg', verstecken: 'Ware verstecken', liegenlassen: 'Alles liegen lassen und weg' };
const TEMPO = { bus: 100, auto: 150, streife: 120, militaer: 105 };
const VERFOLGUNG = 176;
const STRASSENTEMPO = { schnell: 1.6, haupt: 1, neben: 0.85, feld: 0.6 };

export const LAGERPLATZ = { lager: [150, 350, 700], hotel: [40, 70, 100], laden: [20, 35, 50], landebahn: [600, 600, 600], labor: [60, 120, 200] };
const LAGERTARNUNG = { lager: [1, 0.85, 0.7], hotel: [0.55, 0.5, 0.45], laden: [0.6, 0.55, 0.5], landebahn: [0.4, 0.4, 0.4], labor: [0.8, 0.7, 0.6] };
const BESCHLAGNAHMT = [0.7, 0.55, 0.4];
export const STRASSENPREIS = [3000, 8000, 20000];

export const SICHT = 260;            // nur für die Regeln, nie in der Oberfläche zeigen
const VERLOREN = SICHT * 1.15;
const HANDNAH = 240;
const PARKSPUR = 22;                 // so weit rückt ein stehender Wagen an den Rand
const LAENGE = 74;
const LOHNT_AB = 10;                 // ab so vielen Paketen fährt ein Laster mit fester Route sofort los
const MAX_FAHRZEUGE = 22;
const UMKREIS = 2600;               // so weit reicht das Revier einer Wache und der Verkehr um den Spieler herum
const MAX_FAHRPLAENE = 12;
const LADEZEIT = 3;
const BREMSE = 260;                  // so sanft wird vor Leuten und Hindernissen gebremst (px/s²)
const KRIECHEN = 28;
const GEDULD = 25;                   // so lange steht ein Wagen höchstens ohne Fortschritt, außer an der Schranke
const DURCHSUCHUNG_AB = 80;
const BESUCHSPAUSE = 110;
const KARTE = 'stadt';
const ARTEN = new Map();
let ORDNUNG = null;
const WEGE = new Map();              // Routen zwischen Zielknoten: Verkehr und Streifen fahren immer wieder dieselben
const MAX_WEGE = 5000;
const ANKUNFTSORTE = ['bootssteg', 'flugplatz', 'gueterbahnhof', 'bootssteg_2', 'bootssteg_3'];
export const HEIM = 'zuhause';         // das eigene Zuhause als Halt für Laster, seine Ware liegt in konto.lagerWare
const GERUCH = { gras: 1.35, schnee: 1, lsd: 0.12 };   // wie leicht eine Sorte bei einer Kontrolle auffällt
const FAHRKARTE = 5;
const FRACHT_MAX = 300;
// Wie sehr ein Laster im Viertel auffällt
const AUFFALLEN = {
  industrie: 0.5, ostkai: 0.5, hafen: 0.6, flughafen: 0.7, umland: 0.8, barrio: 0.8, ostend: 0.9, nordend: 0.9, zentrum: 1, markt: 1, torres: 1,
  strand: 1.1, campus: 1.2, palmengrund: 1.2, siedlung: 1.3, ostufer: 1.3, bucht: 1.4, park: 1.5, altstadt: 1.6, golf: 1.8, villen: 1.8,
};
// Spielstände aus der kleinen Stadt: Dort lag alles in diesem Rechteck, heute liegt es weiter rechts unten.
const ALTE_STADT = { b: 5568, h: 4560, x: 2736, y: 4224 };
const RIVALEN = { vipern: 'Die Vipern haben', krone: 'Die Krone hat', docks: 'Die Docks haben' };
const LAUNEN = {
  streng: { chance: 1.3, preis: 1.35 }, gemuetlich: { chance: 0.75, preis: 1 },
  bestechlich: { chance: 1, preis: 0.65 }, muede: { chance: 0.6, preis: 1 },
};

const klemme = (n, min, max) => Math.min(max, Math.max(min, n));
const zahl = (n, min, max, sonst = min) => (typeof n === 'number' && Number.isFinite(n) ? klemme(n, min, max) : sonst);
const abstand = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);     // viel schneller als Math.hypot
const objekt = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
const liste = (l) => (Array.isArray(l) ? l : []);
const ja = (text, mehr) => ({ ok: true, text, ...mehr });
const nein = (text) => ({ ok: false, text });
const dollar = (n) => `${Math.round(n).toLocaleString('de-DE')} $`;
const sorteOder = (x) => (istSorte(x) ? x : null);
const anzahl = (mix) => Math.round(summe(mix) * 1e4) / 1e4;
const behaelter = (mix) => ({ ware: anzahl(mix), sorten: { gras: mix.gras, lsd: mix.lsd } });
const wareText = (mix) => (mix.gras >= 1 || mix.lsd >= 1 ? mixText(mix) : `${anzahl(mix)} Ware`);
const einzeln = (mix) => { const da = ALLE_SORTEN.filter((a) => mix[a] >= 1); return da.length > 1 ? da : []; };
// Der auffälligste Geruch entscheidet, LSD neben Gras hilft also nicht.
const geruch = (mix) => Math.max(0, ...ALLE_SORTEN.filter((a) => mix[a] > 0).map((a) => GERUCH[a]));

// So viel davon, wie in `raum` passt: anteilig, die letzten Lücken mit dem, was noch hineingeht
function passend(mix, raum) {
  raum = Math.max(0, raum) + 1e-6;
  if (raumVon(mix) <= raum) return mix;
  let n = Math.floor(anzahl(mix) * raum / raumVon(mix));
  let teil;
  do teil = nehmen(behaelter(mix), n--); while (raumVon(teil) > raum);
  for (const a of ALLE_SORTEN) teil[a] += klemme(Math.floor((raum - raumVon(teil)) / SORTEN[a].platz), 0, Math.floor(mix[a] - teil[a]));
  return teil;
}

// Welche Pakete mit `n` und `was` gemeint sind
function gemeint(n, was) {
  if (istSorte(was)) return { ...leer(), [was]: n };
  const mix = Object.fromEntries(ALLE_SORTEN.map((a) => [a, zahl(objekt(was)[a], 0, 1e6, 0)]));
  if (anzahl(mix) > n) return nehmen(behaelter(mix), n);
  mix.schnee = n - mix.gras - mix.lsd;
  return mix;
}

// Nimmt höchstens `n` ganze Pakete heraus, die auch in `raum` passen. Liefert die Mischung.
function heraus(x, n, was = null, raum = Infinity, feld = 'ware') {
  const da = mischung(x, feld);
  n = Math.floor(Math.min(n, istSorte(was) ? da[was] : anzahl(da)));
  if (!(n > 0)) return leer();
  let mix;
  if (was && typeof was === 'object') {
    mix = gemeint(n, was);
    for (const a of ALLE_SORTEN) mix[a] = Math.min(mix[a], da[a]);
  } else mix = nehmen(behaelter(da), n, was);
  mix = passend(mix, raum);
  for (const a of ALLE_SORTEN) if (mix[a]) nehmen(x, mix[a], a, feld);
  return mix;
}

const inStadt = (p) => (p?.karte ?? KARTE) === KARTE;
const wagenart = (f) => FAHRZEUGE[f.art] ?? (f.reise || f.unfall ? (f.art === 'bus' ? REISEBUS : REISEWAGEN) : null);
// Ziele für Verkehr und Streifen: höchstens eines je 600 px, dann lohnt es sich, die Routen zu merken
function ausgeduennt(knoten) {
  const l = [];
  for (const k of knoten) if (l.every((o) => abstand(o, k) > 600)) l.push(k);
  return l;
}
const staatlich = (f) => f.art === 'streife' || f.art === 'militaer';
const laenge = (punkte) => punkte.reduce((s, p, i) => (i ? s + abstand(p, punkte[i - 1]) : 0), 0);
function zurStrecke(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = klemme(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
}

// Chance je Begegnung, dass eine Streife anhält. Gilt für Laster und für das eigene Auto (fahren.js).
export function kontrollChance({ tempo, limit, fahndung, auffaellig, verdacht, laune, ansehen, gunst, vorladung, hitze } = {}) {
  const zuSchnell = limit > 0 ? Math.max(0, zahl(tempo, 0, 1e4, 0) / limit - 1) : 0;
  let chance = 0.04 + Math.min(0.85, zuSchnell * 1.2);
  chance += 0.0028 * zahl(fahndung, 0, 100, 0) + 0.06 * zahl(auffaellig, 0, 1, 0) + 0.003 * zahl(verdacht, 0, 100, 0) + 0.002 * zahl(hitze, 0, 100, 0);
  if (vorladung) chance += 0.3;
  chance *= 1 - 0.0025 * zahl(ansehen, 0, 100, 0);
  if (gunst === true || gunst > 0) chance *= 0.4;
  if (typeof laune === 'string' && Object.hasOwn(LAUNEN, laune)) chance *= LAUNEN[laune].chance;
  return klemme(chance, 0.01, 0.95);
}

// Unfallgefahr für eine übliche Fahrt: normal etwa 1 von 60, höchstens 1 von 8. `gruende` nennt, was sie erhöht hat.
export function unfallChance({ strasse, nacht, muede, koennen, zustand, verfolgt, zuSchnell } = {}) {
  const einfluss = [
    [verfolgt ? 3 : 1, 'viel zu schnell auf der Flucht'],
    [zuSchnell ? 2 : 1, 'zu schnell unterwegs'],
    [1 + zahl(muede, 0, 100, 0) / 70, 'übermüdet, zu viele Fahrten ohne Pause'],
    [1 + (100 - zahl(zustand, 0, 100, 100)) / 80, 'der Wagen war in schlechtem Zustand'],
    [strasse === 'feld' ? 1.5 : 1, 'schlechte Straße'],
    [nacht ? 1.3 : 1, 'nachts schlecht gesehen'],
    [1 + (3 - zahl(koennen, 1, 5, 3)) * 0.2, 'wenig Erfahrung am Steuer'],
  ];
  const chance = Math.min(1 / 8, einfluss.reduce((c, [f]) => c * f, 1 / 60));
  const gruende = einfluss.filter(([f]) => f > 1.25).sort((a, b) => b[0] - a[0]).slice(0, 2).map(([, text]) => text);
  return { chance, gruende: gruende.length ? gruende : ['einen Moment nicht aufgepasst'] };
}

// ---------- Gleis und Fahrplan (nur aus der Zeit, für alle gleich) ----------

const UMLAUF = 360;                  // hin und zurück; jeder Bahnhof sieht also etwa alle 3 Minuten einen Zug
const ZUGTEMPO = 360;
const ZUGBREMSE = 80;
const WAGENABSTAND = 92;
const WAGEN = ['personenwagen', 'personenwagen', 'gueterwagen', 'gueterwagen', 'gueterwagen'];
const ZUGLAENGE = WAGENABSTAND * (WAGEN.length + 1);
const FRACHTORTE = ['bootssteg', 'gueterbahnhof'];

const GLEISMASS = new WeakMap();     // Strecke bis zu jedem Punkt
export function punktAufGleis(gleis, s) {
  let mass = GLEISMASS.get(gleis);
  if (mass?.length !== gleis.length) {
    mass = [0];
    for (let i = 1; i < gleis.length; i++) mass.push(mass[i - 1] + abstand(gleis[i - 1], gleis[i]));
    GLEISMASS.set(gleis, mass);
  }
  let i = 1;
  let oben = gleis.length - 1;
  while (i < oben) {
    const m = (i + oben) >> 1;
    if (mass[m] < s) i = m + 1;
    else oben = m;
  }
  const a = gleis[i - 1];
  const b = gleis[i];
  const t = klemme((s - mass[i - 1]) / (mass[i] - mass[i - 1] || 1), 0, 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, winkel: Math.atan2(b.y - a.y, b.x - a.x) };
}

function aufGleis(gleis, p) {
  let bestes = { d: Infinity, s: 0 };
  let s = 0;
  for (let i = 1; i < gleis.length; i++) {
    const a = gleis[i - 1];
    const b = gleis[i];
    const l = abstand(a, b);
    const t = l ? klemme(((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (l * l), 0, 1) : 0;
    const d = Math.hypot(a.x + (b.x - a.x) * t - p.x, a.y + (b.y - a.y) * t - p.y);
    if (d < bestes.d) bestes = { d, s: s + l * t };
    s += l;
  }
  return bestes.s;
}

const legezeit = (weg) => (weg > ZUGTEMPO ** 2 / ZUGBREMSE ? weg / ZUGTEMPO + ZUGTEMPO / ZUGBREMSE : 2 * Math.sqrt(weg / ZUGBREMSE));
function legeweg(weg, t) {
  const dauer = legezeit(weg);
  const an = Math.min(ZUGTEMPO / ZUGBREMSE, dauer / 2);
  if (t < an) return ZUGBREMSE * t * t / 2;
  if (t > dauer - an) return weg - ZUGBREMSE * (dauer - t) ** 2 / 2;
  return ZUGBREMSE * an * an / 2 + ZUGBREMSE * an * (t - an);
}

// Strecke mit Halten, Schranken und dem Plan eines Umlaufs. `s` ist immer die Lok, sie bleibt am äußeren Ende (Wendezug).
export function bahnstrecke(karte) {
  const gleis = [...karte.gleis];
  const innen = laenge(gleis);
  // Hinter dem letzten Punkt fährt der Zug aus dem Bild und wartet dort, statt eine Straße zu sperren.
  const { x, y, winkel } = punktAufGleis(gleis, innen);
  gleis.push({ x: x + Math.cos(winkel) * (ZUGLAENGE + 400), y: y + Math.sin(winkel) * (ZUGLAENGE + 400) });
  const { orte } = karte;
  const schranken = karte.schranken.map((p) => {
    const s = aufGleis(gleis, p);
    return { x: p.x, y: p.y, s, winkel: punktAufGleis(gleis, s).winkel };
  });
  const ganz = laenge(gleis);
  // Der stehende Zug soll möglichst keine Straße sperren: die nächste freie Stelle suchen
  const versperrt = (s) => schranken.filter((b) => b.s > s - ZUGLAENGE - 20 && b.s < s + 70).length;
  const halt = (id, name, ort, dauer) => {
    const wunsch = klemme(aufGleis(gleis, ort) + ZUGLAENGE / 2, ZUGLAENGE, ganz);
    let s = wunsch;
    for (let d = 20; d <= 300 && versperrt(s); d += 20) for (const n of [wunsch - d, wunsch + d]) if (n >= ZUGLAENGE && n <= ganz && versperrt(n) < versperrt(s)) s = n;
    return { id, name, x: ort.x, y: ort.y, s, dauer };
  };
  const halte = [
    halt('hafenhalt', 'Hafenbahnhof', punktAufGleis(gleis, ZUGLAENGE / 2), 0), halt('gueterbahnhof', 'Güterbahnhof', orte.gueterbahnhof, 16),
    ...['bahnhof', 'bahnhof_2'].filter((id) => orte[id]).map((id) => halt(id, orte[id].name ?? 'Bahnhof', orte[id], 14)), halt('umlandhalt', 'Haltepunkt Umland', punktAufGleis(gleis, innen - ZUGLAENGE / 2), 12),
  ].sort((a, b) => a.s - b.s);
  const alle = [...halte, { id: 'draussen', s: ganz, dauer: 0 }];
  const plan = [];
  let ab = 0;
  for (const [i, l] of [alle, [...alle].reverse()].entries()) {
    const fahrt = l.slice(1).reduce((n, h, k) => n + legezeit(Math.abs(h.s - l[k].s)) + (h.dauer || 0), 0);
    const pause = Math.max(10, UMLAUF / 2 - fahrt);
    for (const [k, h] of l.slice(0, -1).entries()) {
      const dauer = k ? h.dauer : pause;
      plan.push({ ab, dauer, von: h, nach: null, richtung: i ? -1 : 1 });
      ab += dauer;
      const weg = legezeit(Math.abs(l[k + 1].s - h.s));
      plan.push({ ab, dauer: weg, von: h, nach: l[k + 1], richtung: i ? -1 : 1 });
      ab += weg;
    }
  }
  return { gleis, halte, plan, umlauf: Math.round(ab * 1000) / 1000, schranken };
}

// Wo der Zug zur Zeit t (Sekunden) steht: für alle Spieler dieselbe Antwort.
export function zugLage(strecke, t) {
  t = Number.isFinite(t) ? ((t % strecke.umlauf) + strecke.umlauf) % strecke.umlauf : 0;
  const e = strecke.plan.findLast((p) => p.ab <= t) ?? strecke.plan[0];
  if (!e.nach) return { s: e.von.s, haelt: e.von.id, richtung: e.richtung, rest: e.ab + e.dauer - t };
  return { s: e.von.s + e.richtung * legeweg(Math.abs(e.nach.s - e.von.s), t - e.ab), haelt: null, richtung: e.richtung, rest: e.ab + e.dauer - t };
}

export class Logistik {
  constructor(imperium, stand = null) {
    this.imp = imperium;
    this.netz = KARTEN[KARTE];
    this.#knotenOrdnen();
    this.fahrzeuge = new Map();
    this.strassen = new Map(this.netz.viertel.filter((v) => v.id !== 'umland').map((v) => [v.id, 0]));
    this.verdacht = new Map();
    this.bestand = new Map();
    this.wartend = new Map();        // Ware, die am Ankunftsort liegt
    this.sorten = new Map();         // Platz oder Ankunftsort -> { gras?, lsd? }, der Rest von bestand und wartend ist Schnee
    this.fahrplaene = [];
    this.durchsuchung = null;        // { platz, rest, streife, phase: 'unterwegs'|'laeuft', alter, bekannt }
    this.einsaetze = [];             // [{ x, y, rest, anzahl, gemeldet }]
    this.sperren = [];               // wirkliche Straßensperren [{ x, y, viertel, richtung }]
    this.bekannteSperren = [];       // was der Spieler davon weiß, kann veraltet sein
    this.reisen = new Map();         // id -> { figur, mittel, zustand: 'wartet'|'faehrt'|'unfall'|'da', fahrzeug, ziel }
    this.unfaelle = new Map();       // id -> { x, y, rest, phase: 'offen'|'aufnahme'|'fertig', fahrzeug|auto, gruende, bekannt, verhalten }
    this.verstecke = new Map();      // vom Fahrer versteckte oder weggetragene Ware: id -> { x, y, ware, sorten?, bis, nach, ab }
    this.strecke = STRECKE;
    this.zug = { x: 0, y: 0, winkel: 0, haelt: null, richtung: 1, wagen: WAGEN.map((art) => ({ art, x: 0, y: 0, winkel: 0 })) };
    this.schranken = this.strecke.schranken.map((b) => ({ x: b.x, y: b.y, zu: false }));
    this.fracht = [];                // [{ id, von, nach, menge, mengeSorten?, zustand: 'wartet'|'faehrt'|'pruefung', warnung }]
    this.anbord = [];                // Lieferungen, die noch nicht in der Halle sind: [{ halle, menge, mengeSorten?, da, faellig, gemeldet }]
    this.fahrten = new Map();        // Halle -> { ab, weg }: wann das eigene Boot abgelegt hat, wie lange es draußen bleibt
    this.entladen = new Map();       // Halle -> { menge, bis }: was das Boot oder Flugzeug gerade ausgeladen hat
    this.lademeisterBis = 0;
    this.bahnraub = null;            // { bande, rest }
    this.bahnraubAb = 60;
    this.zugraubBis = 0;
    this.heimkehrer = [];            // nach dem Laden: wer beim Speichern noch im Wagen saß
    this.bilanz = { rein: 0, erzeugt: 0, raus: 0, verloren: 0, geliefert: 0, kontrollen: 0, erwischt: 0, durchsuchungen: 0, ueberfaelle: 0, kosten: 0 };
    this.zeit = 0;
    this.zebras = ZEBRAS;
    this.tag = null;
    this.haeufung = new Map();
    this.besuchtBis = new Map();     // wann wieder eine Streife vor diesem Gebäude steht, sonst lösen sich mehrere Wachen dort ab
    this.schmierpreis = 1;
    this.naechsteId = 1;
    this.langsam = 0.5;              // der erste Takt räumt gleich auf
    this.ueberfallAb = 60;
    this.durchsuchungAb = 0;
    this.warnungMilitaer = false;
    if (stand) this.#laden(objekt(stand));
    this.#verkehr(true);
  }

  // Streifen bleiben auf den Hauptstraßen der Stadt, Feldwege sind frei von Verkehr.
  #knotenOrdnen() {
    ORDNUNG ??= this.#ordnen();
    Object.assign(this, ORDNUNG);
  }

  // Das Netz ist fest, also einmal für alle Spielstände
  #ordnen() {
    const { knoten, kanten } = this.netz.strassen;
    const arten = new Map();
    for (const k of kanten) for (const id of [k.von, k.nach]) (arten.get(id) ?? arten.set(id, new Set()).get(id)).add(k.art);
    const mit = (art) => knoten.filter((k) => arten.get(k.id)?.has(art));
    const hauptknoten = mit('haupt').filter((k) => this.#viertel(k) !== 'umland');
    const verkehrsknoten = [...hauptknoten, ...mit('neben'), ...mit('schnell').filter((k, i) => i % 4 === 0)];
    const viertelknoten = new Map();
    for (const k of verkehrsknoten) {
      const v = this.#viertel(k);
      (viertelknoten.get(v) ?? viertelknoten.set(v, []).get(v)).push(k);
    }
    // Reviere: jede Wache kennt die Hauptstraßen und Brücken in ihrer Nähe
    const bruecken = (this.netz.bruecken ?? []).map((b) => ({ id: `bruecke${b.x}_${b.y}`, x: b.x + b.b / 2, y: b.y + b.h / 2 }));
    const wachen = Object.entries(this.netz.orte).filter(([id]) => id === 'polizei' || /^wache_\d+$/.test(id)).map(([id, o]) => ({
      id, x: o.x, y: o.y, knoten: ausgeduennt(hauptknoten).filter((k) => abstand(k, o) < UMKREIS), bruecken: bruecken.filter((b) => abstand(b, o) < UMKREIS * 1.4),
    }));
    return { hauptknoten, verkehrsknoten, zielknoten: ausgeduennt(verkehrsknoten), viertelknoten, bruecken, wachen };
  }

  // ---------- Fragen von außen ----------

  eigener(platz) {
    const bau = typeof platz === 'string' ? this.imp.bauten?.get(platz) : null;
    return bau && bau.besitzer === 'ich' && !(bau.fertigIn > 0) && Object.hasOwn(LAGERPLATZ, bau.art) ? bau : null;
  }

  #stufe(bau) { return Math.round(zahl(bau.stufe, 1, 3, 1)) - 1; }

  kapazitaet(platz) {
    const bau = this.eigener(platz);
    return bau ? LAGERPLATZ[bau.art][this.#stufe(bau)] : 0;
  }

  maxLaster() {
    let stufen = 0;
    for (const s of this.strassen.values()) stufen += s;
    return Math.min(7, 2 + Math.floor(stufen / 2));
  }

  kundschaft(viertel) {
    const stufe = this.strassen.get(viertel) ?? 0;
    return stufe >= 3 ? 1.3 : stufe === 2 ? 1.15 : 1;
  }

  #viertel(p) { return viertelBei(KARTE, p.mx ?? p.x, p.my ?? p.y)?.id; }
  #hitze(viertel) { return zahl(this.imp.hitze?.get?.(viertel), 0, 100, 0); }
  #einsatzstufe(viertel) { return zahl(this.imp.einsatzstufe?.(viertel), 0, 4, 0); }

  // Chance, dass s diesen Laster anhält. Ohne s die Schätzung für den Spieler (`risiko`): Laune und Hitze kennt er nicht.
  risikoFuer(f, s = null) {
    const art = wagenart(f);
    if (!art || !(f.ladung > 0)) return 0;
    if (f.art === 'bus') return 0.02;
    if (s?.art === 'militaer') return this.imp.gunst?.militaer > 0 ? 0.25 : 1;
    const { fahndung, ansehen } = this.imp.konto;
    const viertel = f.viertel ?? this.#viertel(f);
    const besetzt = s && this.#einsatzstufe(viertel) >= 4, bezahlt = !besetzt && !f.reise && this.imp.gunst?.laster > 0;
    // Lieferverkehr wird viel öfter herausgewunken wie Privatwagen
    return klemme((f.reise ? 1 : bezahlt ? 0.75 : 5) * kontrollChance({
      fahndung, ansehen, laune: s?.laune, auffaellig: art.auffaellig, verdacht: this.verdacht.get(f.ziel),
      gunst: besetzt || bezahlt ? 0 : this.imp.gunst?.polizei, hitze: s ? this.#hitze(viertel) : 0,
    }) * this.#deckung(f), 0.01, 0.95);
  }

  schmiergeld(f) {
    const jaeger = this.#jaeger(f);
    let faktor = this.schmierpreis * (LAUNEN[jaeger?.laune]?.preis ?? 1);
    if (f.gefahr === 'kontrolle') {
      faktor *= 1 + this.#hitze(f.viertel) / 50;
      if (this.imp.gunst?.polizei > 0 || this.imp.gunst?.laster > 0) faktor *= 0.5;
      if (f.sperre) faktor *= 1.5;
      if (jaeger?.art === 'militaer' || (f.sperre && this.#einsatzstufe(f.sperre.viertel) >= 4)) faktor *= 2;
    }
    return Math.round((250 + f.ladung * 9) * faktor * (1 - 0.003 * zahl(this.imp.konto.ansehen, 0, 100, 0)) / 10) * 10;
  }

  /** Eine Lieferung kommt an. `mitSchiff`: erst, wenn Boot oder Flugzeug wirklich angelegt hat. */
  ankunft(ort, menge, was = null, mitSchiff = false) {
    menge = Math.floor(zahl(menge, 0, 5000, 0));
    const mix = gemeint(menge, was);
    if (ort === 'zug') {                       // aus dem Umland oder Hochland, kommt mit dem nächsten Zug an den Güterbahnhof
      if (menge > 0) this.#frachtNeu('umland', 'gueterbahnhof', mix);
      this.bilanz.rein += menge;
      return true;
    }
    const nachPlatz = ort === 'landebahn' ? 'b_flug' : ort === 'bootssteg' ? zielhafen(this.imp) ?? ort : ort;   // Boote fahren zum gewählten Steg
    const landebahn = nachPlatz === 'b_flug';
    if (landebahn ? this.eigener('b_flug')?.art !== 'landebahn' : !ANKUNFTSORTE.includes(ort)) return false;
    if (menge <= 0) return true;
    if (!halleDa(this.imp, nachPlatz)) return false;
    this.bilanz.rein += menge;
    if (Object.hasOwn(HALLEN, nachPlatz)) {
      this.#anBord(nachPlatz, mix, !(mitSchiff && linieZur(nachPlatz)));
      return true;
    }
    const da = behaelter(mix);
    if (landebahn && !(this.imp.gunst?.militaer > 0)) {
      const weg = nehmen(da, Math.ceil(menge / 2));
      this.bilanz.verloren += anzahl(weg);
      this.imp.melden(`Ohne Gunst beim Militär: ${wareText(weg)} auf dem Weg zu deiner Landebahn abgefangen.`, 'schlecht');
    }
    const rest = mischung(da);
    this.#lege(nachPlatz, rest);
    this.imp.melden(`${wareText(rest)} liegt bereit: ${this.name(nachPlatz)}. Schick einen Laster.`, 'info');
    return true;
  }

  // ---------- Hallen ----------

  get hallen() {
    return new Map(Object.entries(HALLEN).filter(([id]) => halleDa(this.imp, id)).map(([id, h]) => {
      const o = this.netz.orte[id], mix = this.mischungVon(id);
      return [id, { id, art: h.art, name: h.name, x: o.x, y: o.y, ware: this.vorrat(id), sorten: { gras: mix.gras, lsd: mix.lsd }, platz: hallenPlatz(this.imp, id), ...(h.boot && { stufe: stegStufe(this.imp, id, 'halle'), boot: stegStufe(this.imp, id, 'boot'), ladung: bootLadung(this.imp, id) }), unterwegs: this.unterwegsNach(id), bootIn: Math.ceil(this.#bootIn(id)) }];
    }));
  }

  get ankuenfte() {
    const uhr = this.#uhr();
    const unterwegs = (halle) => this.anbord.reduce((n, e) => n + (e.halle === halle && !e.da ? e.menge : 0), 0);
    const l = ankuenfteBei(uhr, (halle) => {
      const e = this.entladen.get(halle);
      return Math.ceil(unterwegs(halle) || (e && e.bis > uhr ? e.menge : 0));
    }, (halle) => (this.#eigenesBoot(halle) ? this.#bootLage(halle) : undefined));
    const zug = this.#zugAnkunft(uhr);
    if (zug) l.push(zug);
    return l;
  }

  // Der Güterzug rund um seinen Halt am Güterbahnhof; gezeichnet wird er wie immer über `zug`.
  #zugAnkunft(uhr) {
    const lage = zugLage(this.strecke, uhr), halt = this.#halt('gueterbahnhof'), weg = (halt.s - lage.s) * lage.richtung;
    if (lage.haelt !== halt.id && Math.abs(weg) > 1600) return null;
    const phase = lage.haelt === halt.id ? 'laedt' : weg > 0 ? 'kommt' : 'faehrt';
    const menge = this.fracht.reduce((n, f) => n + (f.nach === halt.id && f.zustand !== 'wartet' ? f.menge : 0), 0);
    return { id: 'zug', art: 'zug', phase, x: this.zug.x, y: this.zug.y, winkel: this.zug.winkel ?? 0, menge: Math.ceil(menge), rest: lage.rest };
  }

  unterwegsNach(halle) { return Math.ceil(this.anbord.reduce((n, e) => n + (e.halle === halle && !e.da ? e.menge : 0), 0)); }
  // ---------- Das eigene Boot ----------

  /** An jeder eigenen Halle am Wasser liegt ein eigenes Boot, das bei jeder Bestellung losfährt. */
  #eigenesBoot(halle) { return STEGE.includes(halle) && halleDa(this.imp, halle); }
  /** Sekunden seit dem Ablegen, null, wenn es am Steg liegt. */
  #seit(halle) { const f = this.fahrten.get(halle); return f ? Math.max(0, this.#uhr() - f.ab) : null; }
  #zeiten(halle, weg = this.fahrten.get(halle)?.weg) { return fahrtZeiten(weg ?? fahrtWeg(this.unterwegsNach(halle))); }
  #bootLage(halle) { return fahrtLage(linieZur(halle), this.#seit(halle), this.fahrten.get(halle)?.weg); }
  #bootIn(halle) {
    if (!this.#eigenesBoot(halle)) return 0;
    const s = this.#seit(halle), { an, ende } = this.#zeiten(halle), spaeter = this.anbord.reduce((n, e) => n + (e.halle === halle && e.warten ? e.menge : 0), 0);
    return s === null ? an : spaeter ? Math.max(0, ende - s) + fahrtZeiten(fahrtWeg(spaeter)).an : Math.max(0, an - s);
  }
  /** Liegt etwas zum Holen vor, legt es ab. Ist die Ware in der Halle und das Boot leer, bleibt es liegen. */
  #bootTakt(halle) {
    const s = this.#seit(halle);
    if (s !== null && s >= this.#zeiten(halle).ende) this.fahrten.delete(halle);
    const da = this.fahrten.get(halle);
    if (da) {
      // Was bestellt wird, solange es hinausfährt, kommt noch dazu und dauert etwas länger
      if (s < FAHRT.faehrt + da.weg) da.weg = Math.max(da.weg, fahrtWeg(this.unterwegsNach(halle)));
      return;
    }
    let los = false;
    for (const e of this.anbord) if (e.halle === halle && !e.da) { e.warten = false; los = true; }
    if (los) this.fahrten.set(halle, { ab: this.#uhr(), weg: fahrtWeg(this.unterwegsNach(halle)) });
  }

  /** Für den Spieler am Steg gekauft: Das Boot fährt los und holt es. */
  bestellen(halle, menge) {
    this.bilanz.rein += menge;
    this.#anBord(halle, { schnee: menge }, false, true);
  }

  #anBord(halle, mix, da, bestellt = false) {
    const e = { halle, menge: 0, da, faellig: this.zeit + TAG, gemeldet: false };
    // Ist das Boot schon auf dem Rückweg, holt es das hier bei der nächsten Fahrt
    e.warten = !da && this.#eigenesBoot(halle) && ['kommt', 'laedt'].includes(this.#bootLage(halle)?.phase);
    geben(e, mix, 'menge');
    this.anbord.push(e);
    if (!da && this.#eigenesBoot(halle)) this.#bootTakt(halle);
    if (da) this.#inDieHalle(e);
    else if (!bestellt) this.imp.melden(`${wareText(mix)} kommt: ${HALLEN[halle].name}.`, 'info');
  }

  // Von Bord in die Halle, so weit Platz ist. Nichts verschwindet: Der Rest wartet.
  #inDieHalle(e) {
    const rein = passend(mischung(e, 'menge'), this.#raum(e.halle));
    const n = anzahl(rein);
    if (n > 0) {
      for (const a of ALLE_SORTEN) if (rein[a]) nehmen(e, rein[a], a, 'menge');
      this.#lege(e.halle, rein);
      const liegt = this.#eigenesBoot(e.halle) ? this.#bootLage(e.halle) : linieZur(e.halle) && linienLage(linieZur(e.halle), this.#uhr());
      this.entladen.set(e.halle, { menge: n, bis: this.#uhr() + (liegt?.phase === 'laedt' ? liegt.rest : 20) });
    }
    const h = HALLEN[e.halle];
    if (!e.gemeldet) {
      e.gemeldet = true;
      if (n > 0) this.imp.melden(`${wareText(rein)} liegt ${h.in}. Hol es ab oder schick jemanden.`, 'gut');
      if (e.menge >= 1) this.imp.melden(`${h.name} ist voll: ${wareText(mischung(e, 'menge'))} wartet an Bord. Später kostet das Liegegeld.`, 'schlecht');
    }
    if (!(e.menge > 0.001)) this.anbord = this.anbord.filter((x) => x !== e);
  }

  #anBordTakt() {
    for (const id of STEGE) if (this.#eigenesBoot(id) && !(this.#seit(id) >= this.#zeiten(id).rein && this.anbord.some((e) => e.halle === id && !e.da && !e.warten))) this.#bootTakt(id);
    for (const e of [...this.anbord]) {
      if (!e.da) {
        // Beim eigenen Boot erst, wenn der erste Träger in der Halle ist
        if (this.#eigenesBoot(e.halle) ? e.warten || !(this.#seit(e.halle) >= this.#zeiten(e.halle).rein) : linienLage(linieZur(e.halle), this.#uhr())?.phase !== 'laedt') continue;
        Object.assign(e, { da: true, faellig: this.zeit + TAG });
      }
      this.#inDieHalle(e);
      if (!this.anbord.includes(e) || this.zeit < e.faellig) continue;
      e.faellig = this.zeit + TAG;
      const preis = liegegeld(raumVon(mischung(e, 'menge')));
      if (this.#kosten(preis)) this.imp.melden(`${dollar(preis)} Liegegeld, ${HALLEN[e.halle].name} ist voll.`, 'schlecht');
    }
  }

  /** Liefert die Zahl der Pakete. Mit `nach` (Figur, konto) landet dort gleich die richtige Mischung. */
  entnehmen(platz, menge, was = null, nach = null) {
    menge = zahl(menge, 0, 1e6, 0);
    const lager = this.#istLager(platz);
    const mix = lager ? this.#nimm(platz, menge, was) : this.#ausladen(platz, menge, was);
    if (lager) this.bilanz.raus += anzahl(mix);
    if (nach) geben(nach, mix);
    return anzahl(mix);
  }

  // Aus einem verunglückten Wagen oder einem Versteck am Straßenrand: für den Spieler, eigene Leute und Räuber.
  #ausladen(id, menge, was = null, raum = Infinity) {
    const f = typeof id === 'string' ? this.fahrzeuge.get(id) : null;
    const v = typeof id === 'string' ? this.verstecke.get(id) : null;
    if (!v && !(f?.unfall && this.unfaelle.get(id)?.phase !== 'aufnahme')) return leer();
    const mix = v ? heraus(v, menge, was, raum) : this.#entlade(f, menge, was, raum);
    if (v && !v.ware) this.verstecke.delete(id);
    if (v || !f.reise) this.bilanz.raus += anzahl(mix);
    return mix;
  }

  // Was aus dem Wagen verschwindet, hat auch der Mitfahrer nicht mehr in der Tasche.
  #entlade(f, n, was = null, raum = Infinity) {
    const mix = heraus(f, n, was, raum, 'ladung');
    const p = this.#reisender(f);
    if (p) {
      const uebrig = Math.max(0, zahl(p.ware, 0, 1e6, 0) - anzahl(mix));
      for (const a of ALLE_SORTEN) if (mix[a]) nehmen(p, mix[a], a);
      p.ware = Math.min(p.ware, uebrig);
    }
    return mix;
  }

  #reisender(f) { return (f.reise && this.imp.figuren.get(this.reisen.get(f.reise)?.figur)) || null; }

  /** Liefert die Zahl der Pakete, die hineinpassen. Mit `von` (Figur, konto) wird dort die passende Mischung abgebucht. */
  einlagern(platz, menge, was = null, von = null) {
    if (!this.#istLager(platz)) return 0;
    menge = Math.floor(zahl(menge, 0, 1e6, 0));
    const mix = von ? heraus(von, menge, was, this.#raum(platz)) : passend(gemeint(menge, was), this.#raum(platz));
    const n = anzahl(mix);
    if (n > 0) {
      this.#lege(platz, mix);
      this.bilanz.rein += n;
    }
    return n;
  }

  anliefern(platz, menge, was, von) { return this.einlagern(platz, menge, was, von); }

  vorrat(ort, sorte = null) {
    const n = ort === HEIM ? zahl(this.imp.konto.lagerWare, 0, 1e9, 0) : this.#topf(ort).get(ort) ?? 0;
    return istSorte(sorte) ? Math.floor(this.mischungVon(ort)[sorte] + 1e-6) : n;
  }

  /** { gras, schnee, lsd } auf einem Bauplatz oder an einem Ankunftsort */
  mischungVon(ort) { return ort === HEIM ? mischung(this.imp.konto, 'lagerWare') : mischung({ ware: this.#topf(ort).get(ort), sorten: this.sorten.get(ort) }); }

  #topf(ort) { return ANKUNFTSORTE.includes(ort) ? this.wartend : this.bestand; }

  // Ein Lokal, dessen Wirt gerade Ware von uns nimmt (wirte.js)
  #wirt(ort) {
    const wirte = this.imp.bewohner?.wirte;
    const lokal = typeof ort === 'string' && LOKALE.has(ort) ? wirte?.lokale?.get(ort) : null;
    return lokal?.vertrag && wirte.gesperrt?.(ort) !== true ? lokal : null;
  }

  #beliefert() { return [...LOKALE.keys()].filter((id) => this.#wirt(id)); }
  #istZiel(ort) { return this.#istQuelle(ort) || !!this.#wirt(ort); }

  #istHeim(ort) { return ort === HEIM && Number.isFinite(this.imp.heim?.x) && !!this.imp.wohnen; }

  // Was der Wirt haben will; ohne Wunsch nimmt er alles.
  #wunsch(ort) { return LOKALE.has(ort) ? sorteOder(this.imp.bewohner?.wirte?.wunsch?.(ort)) : null; }

  // Ein eigenes Lagergebäude oder eine Halle: Dort kann man holen und bringen.
  #istLager(platz) { return !!this.eigener(platz) || this.#istHeim(platz) || (Object.hasOwn(HALLEN, platz) && halleDa(this.imp, platz)); }

  #raum(ort) {
    const platz = ort === HEIM ? (this.#istHeim(ort) ? heimPlatz(this.imp).platz : 0) : Object.hasOwn(HALLEN, ort) ? hallenPlatz(this.imp, ort) : ANKUNFTSORTE.includes(ort) ? Infinity : this.kapazitaet(ort);
    return Math.max(0, platz - raumVon(this.mischungVon(ort)));
  }

  /** So viele Pakete passen noch hinein, ohne Sorte in Schnee gerechnet. */
  frei(ort, sorte = null) {
    if (LOKALE.has(ort)) {
      const l = this.#wirt(ort);
      return l ? Math.max(0, Math.floor(zahl(l.ort?.platz, 0, 1e4, 0) - zahl(l.bestand, 0, 1e4, 0))) : 0;
    }
    return Math.floor(this.#raum(ort) / SORTEN[sorteOder(sorte) ?? 'schnee'].platz + 1e-6);
  }

  name(ort) {
    if (LOKALE.has(ort)) return LOKALE.get(ort).name;
    if (ort === HEIM) return 'Zuhause';
    if (Object.hasOwn(HALLEN, ort)) return HALLEN[ort].name;
    if (Object.hasOwn(this.netz.orte, ort)) return this.netz.orte[ort].name ?? ort;
    if (this.#halt(ort)) return this.#halt(ort).name;
    const platz = this.#punkt(ort);
    const viertel = platz && this.netz.viertel.find((v) => v.id === platz.viertel);
    const art = { lager: 'Lager', hotel: 'Hotel', laden: 'Laden', landebahn: 'Landebahn' }[this.imp.bauten?.get(ort)?.art] ?? 'Bauplatz';
    return viertel && art !== 'Landebahn' ? `${art} ${viertel.name}` : art;
  }

  // Polizeiruf nach Lärm: bis zu `anzahl` Wagen fahren mit Blaulicht hin und suchen etwa 20 s die Gegend ab.
  einsatz(x, y, anzahl = 1, verzoegerung = 10) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 0;
    const n = Math.round(zahl(anzahl, 1, 3, 1));
    const freie = Math.min(n, Math.max(1, this.#freieStreifen({ x, y }).length));
    const nah = this.einsaetze.find((e) => abstand(e, { x, y }) < 300);
    if (nah) nah.anzahl = Math.max(nah.anzahl, n);
    else if (this.einsaetze.length < 4) this.einsaetze.push({ x, y, anzahl: n, rest: zahl(verzoegerung, 0, 60, 10), los: 0, alter: 0, gemeldet: false });
    else return 0;
    return freie;
  }

  // ---------- Takt ----------

  tick(dt) {
    dt = zahl(dt, 0, 0.25, 0);
    if (!dt) return;
    this.zeit += dt;
    this.langsam += dt;
    if (this.langsam >= 0.5) {
      this.#langsamerTakt(this.langsam);
      this.langsam = 0;
    }
    this.#zugTakt(dt);
    this.#umschau(dt);
    for (const f of [...this.fahrzeuge.values()]) {
      if (!this.fahrzeuge.has(f.id)) continue;
      if (staatlich(f)) this.#streifeTakt(f, dt);
      else if (f.unfall) f.tempo = 0;
      else if (f.art !== 'bus' && wagenart(f)) this.#lasterTakt(f, dt);
      else if (f.jagt) this.#raeuberTakt(f, dt);
      else this.#zivilTakt(f, dt);
    }
    this.#durchsuchungTakt(dt);
    for (const f of this.fahrzeuge.values()) if (!f.gesteuert) this.#zeichenlage(f, dt);
  }

  #langsamerTakt(dt) {
    this.schmierpreis = Math.max(1, this.schmierpreis - 0.003 * dt);
    for (const [platz, h] of this.haeufung) h < 0.02 ? this.haeufung.delete(platz) : this.haeufung.set(platz, h * Math.exp(-dt / 75));
    for (const [platz, v] of this.verdacht) {
      const neu = v - 0.11 * dt;
      neu > 0 && this.eigener(platz) ? this.verdacht.set(platz, neu) : this.verdacht.delete(platz);
    }
    for (const [platz, menge] of this.bestand) {
      if (this.eigener(platz)) continue;
      this.bestand.delete(platz);
      this.sorten.delete(platz);
      if (menge > 0) {
        this.bilanz.verloren += menge;
        this.imp.melden(`Das Gebäude gehört dir nicht mehr: ${menge} Ware ist weg.`, 'schlecht');
      }
    }
    this.#produktion(dt);
    this.#landebahnWarnung();
    this.#anBordTakt();
    for (const plan of this.fahrplaene) this.#fahrplanTakt(plan, dt);
    for (const f of this.fahrzeuge.values()) if (f.pendelt) this.#pendelTakt(f, dt);
    for (const f of this.fahrzeuge.values()) f.strasse = this.#strassenart(f.mx, f.my);
    this.#sperrenTakt();
    this.#sichtung();
    this.#verkehr(false);
    this.#launen();
    this.#einsatzTakt(dt);
    this.#unfallTakt(dt);
    this.#reiseTakt();
    if (!this.durchsuchung && this.zeit >= this.durchsuchungAb) {
      for (const [platz, v] of this.verdacht) if (v >= DURCHSUCHUNG_AB) { this.#durchsuchungBeginnen(platz); break; }
    }
    for (const f of [...this.fahrzeuge.values()]) {
      if (!wagenart(f)) continue;
      this.#unfallPruefen(f, dt);
      this.#ueberfallPruefen(f);
      f.risiko = Math.round(this.risikoFuer(f) * 100) / 100;
    }
  }

  // Tageslaune, aber in heißen Vierteln fahren nur noch die Strengen.
  #launen() {
    const neuerTag = this.tag !== this.imp.konto.tag;
    this.tag = this.imp.konto.tag;
    for (const s of this.fahrzeuge.values()) {
      if (!staatlich(s)) continue;
      if (neuerTag || !s.tageslaune) s.tageslaune = this.#eins(Object.keys(LAUNEN));
      s.laune = s.art === 'militaer' || this.#einsatzstufe(this.#viertel(s)) >= 2 ? 'streng' : s.tageslaune;
    }
  }

  #produktion(dt) {
    for (const [platz, bau] of this.imp.bauten ?? []) {
      if (!bau.produktion || !this.eigener(platz) || !['lager', 'hotel'].includes(bau.art)) continue;
      const leute = Math.min(3, this.#arbeiter(platz).length);
      if (!leute || bau.schaden > 0.5 || this.frei(platz) < 1) continue;
      bau.produktionRest = zahl(bau.produktionRest, 0, 10, 0) + dt * leute * (0.7 + 0.3 * zahl(bau.stufe, 1, 3, 1)) / 48;   // eine kleine Küche, Felder und Lieferanten bringen weit mehr
      const fertig = Math.min(this.frei(platz), Math.floor(bau.produktionRest));
      bau.produktionRest -= fertig;
      if (fertig) {
        this.#lege(platz, { schnee: fertig });
        this.bilanz.erzeugt += fertig;
      }
      this.#verdaechtig(platz, dt * (0.1 + 0.05 * leute));
      this.imp.hitzePlus?.(this.#punkt(platz)?.viertel, dt * 0.01 * leute, 'Produktion');
    }
  }

  #arbeiter(platz) {
    return [...this.imp.figuren.values()].filter((p) => p.art === 'arbeiter' && p.leben > 0 && p.auftrag?.typ === 'produzieren' && p.auftrag.platz === platz);
  }

  #landebahnWarnung() {
    const ungeschuetzt = this.eigener('b_flug')?.art === 'landebahn' && !(this.imp.gunst?.militaer > 0);
    if (ungeschuetzt && !this.warnungMilitaer) this.imp.melden('Deine Landebahn hat keinen Schutz beim Militär. Die Hälfte jeder Lieferung würde abgefangen.', 'schlecht');
    this.warnungMilitaer = ungeschuetzt;
  }

  // Bekannt ist nur, was der Spieler, eigene Leute oder eigene Laster sehen, oder was ein Spitzel erzählt hat.
  #sichtung() {
    const augen = [];
    if (this.imp.ich && inStadt(this.imp.ich)) augen.push([this.imp.ich, 640]);
    for (const p of this.imp.figuren.values()) if (p.besitzer === 'ich' && p.leben > 0 && inStadt(p)) augen.push([p, 480]);
    for (const f of this.fahrzeuge.values()) if (f.besitzer === 'ich') augen.push([f, 560]);
    const sichtbar = (ding) => augen.some(([p, weit]) => abstand(p, ding) < weit);
    const erzaehlt = (thema, viertel) => !!this.imp.spitzel?.weiss?.(thema, viertel);
    for (const f of this.fahrzeuge.values()) {
      if (!staatlich(f)) continue;
      if (sichtbar(f) || erzaehlt(f.art === 'streife' ? 'streifen' : 'militaer', this.#viertel(f))) f.gesichtetBis = this.zeit + 5;
      f.gesichtet = f.gesichtetBis > this.zeit;
    }
    for (const s of this.sperren) if (!this.bekannteSperren.some((b) => b.x === s.x && b.y === s.y) && (sichtbar(s) || erzaehlt('militaer', s.viertel))) this.bekannteSperren.push({ ...s });
    this.bekannteSperren = this.bekannteSperren.filter((b) => !sichtbar(b) || this.sperren.some((s) => b.x === s.x && b.y === s.y));
  }

  // Ab Stufe 3 stehen Sperren an Zufahrten ins Innere des Viertels. Die Ringstraßen außen herum bleiben immer frei.
  #sperrenTakt() {
    this.sperren = this.sperren.filter((s) => this.#einsatzstufe(s.viertel) >= 3);
    for (const v of this.strassen.keys()) if (this.#einsatzstufe(v) >= 3 && !this.sperren.some((s) => s.viertel === v)) this.sperren.push(...this.#sperrenSuchen(v));
  }

  #sperrenSuchen(id) {
    const v = this.netz.viertel.find((w) => w.id === id);
    const nachId = new Map(this.netz.strassen.knoten.map((k) => [k.id, k]));
    const innen = (k) => k.x > v.x + 130 && k.x < v.x + v.b - 130 && k.y > v.y + 130 && k.y < v.y + v.h - 130;
    const moegliche = [];
    for (const k of this.netz.strassen.kanten) {
      const a = nachId.get(k.von);
      const b = nachId.get(k.nach);
      const x = Math.round((a.x + b.x) / 2);
      const y = Math.round((a.y + b.y) / 2);
      const bruecke = k.viertel === id && this.bruecken.some((p) => abstand(p, { x, y }) < 260);
      if (innen(a) === innen(b) && !bruecke) continue;
      moegliche.push({ x, y, bruecke, viertel: id, richtung: Math.abs(a.x - b.x) > Math.abs(a.y - b.y) ? 'waagrecht' : 'senkrecht' });
    }
    const start = this.hauptknoten.find((k) => this.#viertel(k) !== id);
    const ziele = this.netz.bauplaetze.filter((b) => b.viertel === id);
    const gewaehlt = [];
    while (moegliche.length && gewaehlt.length < 2) {
      // Brücken zuerst, wenn das Viertel eine hat. Ein anderer Weg muss aber immer bleiben.
      const bruecke = moegliche.findIndex((m) => m.bruecke);
      const s = moegliche.splice(bruecke >= 0 ? bruecke : Math.floor(this.imp.zufall() * moegliche.length) % moegliche.length, 1)[0];
      if (gewaehlt.some((g) => abstand(g, s) < 700)) continue;
      const zonen = [...gewaehlt, s].map((g) => ({ x: g.x, y: g.y, radius: 60 }));
      if (ziele.every((z) => abstand(strassenpunkt(KARTE, z.x, z.y), s) > 100 && this.#weg(start, z, [], zonen).length)) gewaehlt.push(s);
    }
    return gewaehlt.map(({ bruecke, ...s }) => s);
  }

  // Gekaufte Gefälligkeit einlösen: gilt für genau einen Vorfall.
  #dienst(art, f, viertel) {
    const spitzel = this.imp.spitzel;
    const d = liste(spitzel?.dienste).find((e) => e?.art === art && e.rest > 0 && (!e.ziel || e.ziel === f.id || e.ziel === viertel || e.ziel === f.ziel));
    if (!d) return false;
    if (spitzel.dienstVerbraucht) return spitzel.dienstVerbraucht(d) === true;      // manche nehmen das Geld und helfen nicht
    d.rest = 0;
    return true;
  }

  // ---------- Fahren ----------

  #punkt(ort) {
    if (typeof ort !== 'string') return null;
    if (ort === HEIM) return this.#istHeim(ort) ? this.imp.heim : null;
    if (LOKALE.has(ort)) return LOKALE.get(ort);
    if (Object.hasOwn(this.netz.orte, ort)) return this.netz.orte[ort];
    if (ort === 'gueterbahnhof') return this.#halt(ort);
    return this.netz.bauplaetze.find((b) => b.id === ort) ?? null;
  }

  #weg(von, nach, ueber = [], meiden = []) { return strassenweg(KARTE, { x: von.x, y: von.y }, nach, { ueber, meiden }); }

  #planen(f, ziel, ueber = [], meiden = []) {
    const weg = this.#weg({ x: f.mx, y: f.my }, ziel, ueber, meiden);
    if (!weg.length) return false;
    // Der erste Punkt liegt neben dem Wagen auf der Spur: weglassen, sonst zuckt er zur Seite.
    if (weg.length > 1 && Math.hypot(weg[0].x - f.mx, weg[0].y - f.my) < 100) weg.shift();
    f.route = weg;
    return true;
  }

  #planenKnoten(f, k) {
    const von = f.knoten;
    f.knoten = k;
    if (!von || von === k || Math.hypot(von.x - f.mx, von.y - f.my) > 110) return this.#planen(f, k);
    const id = `${von.id}>${k.id}`;
    let weg = WEGE.get(id);
    if (!weg) {
      weg = this.#weg(von, k);
      if (WEGE.size >= MAX_WEGE) WEGE.delete(WEGE.keys().next().value);
      WEGE.set(id, weg);
    }
    if (!weg.length) return false;
    f.route = weg.slice(weg.length > 1 && Math.hypot(weg[0].x - f.mx, weg[0].y - f.my) < 100 ? 1 : 0);
    return true;
  }

  #neu(art, punkt, mehr = {}) {
    const f = {
      id: `f${this.naechsteId++}`, art, x: punkt.x, y: punkt.y, richtung: 'rechts', besitzer: null, ladung: 0, route: [], ziel: null,
      zustand: 'wartet', warnung: null, gefahr: null, wache: null, risiko: 0, auftrag: null, jagt: null,
      mx: punkt.x, my: punkt.y, hx: 1, hy: 0, zx: 1, zy: 0, spur: 0, tempo: 0, stau: 0, frei: 0, timer: 0, ...mehr,
    };
    f.nr = this.naechsteId;
    if (FAHRZEUGE[art]) {
      // Der Fahrer hat Charakter, kennenlernen muss man ihn durch Erfahrung.
      const wert = () => 1 + Math.round(this.imp.zufall() * 40) / 10;
      Object.defineProperty(f, 'fahrer', { value: { koennen: wert(), loyal: Math.min(5, wert() + 0.7), mut: wert() }, writable: true, enumerable: false });
      Object.assign(f, { muede: 0, wagenzustand: 100, papiere: true, ...mehr });
    }
    if (staatlich(f)) {
      Object.assign(f, { blaulicht: false, gesichtet: false, gesichtetBis: 0 });
      // Laune und Merkliste sollen nicht über Kopien in die Oberfläche geraten.
      for (const [name, value] of [['laune', 'gemuetlich'], ['tageslaune', null], ['gesehen', new Map()]]) Object.defineProperty(f, name, { value, writable: true, enumerable: false });
    }
    this.fahrzeuge.set(f.id, f);
    return f;
  }

  // Fährt ein Stück, liefert true am Ende der Route.
  #fahre(f, tempo, dt, { frei = false, luecke = 0 } = {}) {
    if (!f.route.length) return true;
    if (f.route.length <= 6) {
      const rest = Math.hypot(f.route[0].x - f.mx, f.route[0].y - f.my) + laenge(f.route);
      const halt = luecke + (rest < 450 && !frei ? this.#parkluecke(f, luecke, rest) : 0);
      if (rest <= halt + 1) {
        f.route = [];
        return true;
      }
    }
    const halt = this.#vorSchranke(f);          // gilt auch für Blaulicht und Flucht
    let soll = tempo * (STRASSENTEMPO[f.strasse] ?? 1) * (1 + 0.12 * (this.strassen.get(f.viertel) ?? 0));
    if (halt) {
      soll = 0;
      f.stau = 0;
    } else if (!frei) {
      f.steht = f.tempo < 1 ? (f.steht ?? 0) + dt : 0;
      if (f.steht > GEDULD) f.los = this.zeit + 4;
      if (!(f.los > this.zeit)) soll = this.#ruecksicht(f, soll, dt);
    }
    if (soll > 0) soll = this.#achtung(f, soll, dt, frei);
    f.tempo = soll < f.tempo ? Math.max(soll, f.tempo - (halt ? 700 : soll < f.tempo - 60 ? 520 : 320) * dt) : Math.min(soll, f.tempo + 130 * dt);
    let weit = f.tempo * dt;
    while (weit > 0 && f.route.length) {
      const p = f.route[0];
      const d = Math.hypot(p.x - f.mx, p.y - f.my);
      if (d > 0.5) {
        f.zx = (p.x - f.mx) / d;
        f.zy = (p.y - f.my) / d;
      }
      if (d > weit) {
        f.mx += f.zx * weit;
        f.my += f.zy * weit;
        return false;
      }
      f.mx = p.x;
      f.my = p.y;
      weit -= d;
      f.route.shift();
    }
    return !f.route.length;
  }

  // Wer am selben Ziel parkt, stellt sich hintereinander.
  #parkluecke(f, luecke, rest) {
    for (let platz = 0; platz < 6; platz++) {
      const zurueck = platz * LAENGE;
      if (zurueck + luecke >= rest) return Math.max(0, rest - luecke);
      const p = this.#vorEnde(f, zurueck + luecke);
      let belegt = false;
      for (const o of this.fahrzeuge.values()) if (o !== f && o.tempo < 1 && o.spur > 6 && Math.hypot(o.mx - p.x, o.my - p.y) < LAENGE - 6) belegt = true;
      if (!belegt) return zurueck;
    }
    return 0;
  }

  #vorEnde(f, weit) {
    const punkte = [{ x: f.mx, y: f.my }, ...f.route];
    for (let i = punkte.length - 1; i > 0; i--) {
      const d = abstand(punkte[i], punkte[i - 1]);
      if (d >= weit && d > 0) {
        const t = weit / d;
        return { x: punkte[i].x + (punkte[i - 1].x - punkte[i].x) * t, y: punkte[i].y + (punkte[i - 1].y - punkte[i].y) * t };
      }
      weit -= d;
    }
    return punkte[0];
  }

  #ruecksicht(f, soll, dt) {
    if (this.#roteAmpel(f)) return 0;
    if (f.frei > 0) {
      f.frei -= dt;
      return soll;
    }
    let ergebnis = soll;
    let schlange = false;
    // An Unfällen wird gegafft: Stau
    for (const u of this.unfaelle.values()) if (abstand(u, f) < 240) ergebnis = soll * 0.3;
    for (const o of this.fahrzeuge.values()) {
      if (o === f || o.spur > 14 || o.unfall) continue;       // Unfallwagen: siehe achtung
      const dx = o.x - f.x;
      const dy = o.y - f.y;
      if (dx > 130 || dx < -130 || dy > 130 || dy < -130) continue;
      const voraus = dx * f.zx + dy * f.zy;
      const seite = Math.abs(dx * f.zy - dy * f.zx);
      const gleich = f.zx * o.zx + f.zy * o.zy;
      // Stehen zwei genau aufeinander, wartet der jüngere
      if (gleich > 0.5 && Math.abs(voraus) < 3 && seite < 20 && o.nr < f.nr) ergebnis = 0;
      if (voraus <= 0) continue;
      if (gleich > 0.5) {
        if (seite >= 26 || voraus >= LAENGE + 45) continue;
        ergebnis = Math.min(ergebnis, voraus < LAENGE ? 0 : o.tempo);
        schlange = true;
      } else if (gleich > -0.5 && voraus < 95 && seite < 60) {
        const entgegen = -(dx * o.zx + dy * o.zy);
        if (seite < 24 || (entgegen > 0 && o.nr < f.nr)) ergebnis = 0;
      }
    }
    f.stau = ergebnis < 5 ? f.stau + dt : 0;
    if (f.stau > (schlange ? 15 : 4)) {           // Verklemmung an der Kreuzung lösen
      f.stau = 0;
      f.frei = 1.5;
    }
    return ergebnis;
  }

  // Einmal je Takt: wer zu Fuß auf der Straße sein kann, was im Weg steht, und wie schnell sich beides bewegt.
  #umschau(dt) {
    const vermerken = (o, auto) => {
      if (!Number.isFinite(o?.x) || !Number.isFinite(o.y) || !inStadt(o)) return;
      let m = this.#gemerkt.get(o);
      if (!m) this.#gemerkt.set(o, m = { x: o.x, y: o.y, vx: 0, vy: 0, auto });
      const weit = Math.abs(o.x - m.x) + Math.abs(o.y - m.y);
      m.vx = weit < 60 ? (o.x - m.x) / dt : 0;
      m.vy = weit < 60 ? (o.y - m.y) / dt : 0;
      m.x = o.x;
      m.y = o.y;
      m.ich = o === this.imp.ich;
      m.quert = o.k?.quert === true || o.quert === true;
      this.#imWeg.push(m);
    };
    this.#imWeg.length = 0;
    const am = this.imp.fahren?.auto;
    if (am) vermerken(am, true);
    else if (!this.imp.ich?.imFahrzeug) vermerken(this.imp.ich, false);
    for (const p of this.imp.figuren?.values() ?? []) if (!p.imFahrzeug && !p.drinnen) vermerken(p, false);
    for (const g of this.imp.fremde?.values?.() ?? []) for (const p of liste(g?.figuren)) if (!p.imAuto) vermerken(p, false);
    for (const a of this.imp.fahren?.autos?.values?.() ?? []) if (a !== am && !a.verliehen) vermerken(a, true);
    for (const f of this.fahrzeuge.values()) if (f.unfall) vermerken(f, true);
  }

  #imWeg = [];
  #gemerkt = new WeakMap();
  #fahrweise = new WeakMap();        // je Wagen: wart, runden, kriechBis, zebras

  // Wo der Punkt am Weg des Wagens liegt: wie weit voraus und wie weit rechts davon. Folgt auch Kurven.
  #amWeg(f, x, y, weit, breit) {
    let ax = f.mx;
    let ay = f.my;
    let vor = 0;
    for (let i = 0; i <= f.route.length && vor < weit; i++) {
      const p = f.route[i];
      if (!p && i) return null;
      const dx = p ? p.x - ax : f.zx;
      const dy = p ? p.y - ay : f.zy;
      const l = Math.sqrt(dx * dx + dy * dy);
      if (l < 0.5) continue;
      const ux = dx / l;
      const uy = dy / l;
      const t = (x - ax) * ux + (y - ay) * uy;
      const rechts = (y - ay) * ux - (x - ax) * uy;
      if (t > 0 && t <= (p ? l + 12 : weit) && Math.abs(rechts) < breit) return vor + t < weit ? { voraus: vor + t, rechts } : null;
      if (!p) return null;
      vor += l;
      ax = p.x;
      ay = p.y;
    }
    return null;
  }

  // Leute, Spieler, stehende und fremde Wagen: sanft anhalten. Geht es nicht weiter, hupen und langsam drum herum.
  #achtung(f, soll, dt, eilig) {
    let w = this.#fahrweise.get(f);
    if (!w) this.#fahrweise.set(f, w = { wart: 0, runden: 0, ruhig: 0, kriechBis: 0, zebras: null });
    if (f.los > this.zeit) Object.assign(w, { kriechBis: f.los, runden: 2 });
    const kriecht = this.zeit < w.kriechBis;
    const weit = 95 + Math.max(f.tempo, 40) ** 2 / (2 * BREMSE);
    let ziel = soll;
    let grund = null;
    for (const m of this.#imWeg) {
      const dx = m.x - f.mx;
      const dy = m.y - f.my;
      if (dx > weit || dx < -weit || dy > weit || dy < -weit || (dx === 0 && dy === 0)) continue;
      const breit = m.auto ? 30 : 29;
      let o = this.#amWeg(f, m.x, m.y, weit, breit + 40);
      if (!o) continue;
      const seite = Math.abs(o.rechts - (kriecht ? f.aus ?? 0 : 0));
      if (seite >= breit) {
        // Läuft gleich vor den Wagen?
        if (eilig || kriecht || m.auto || Math.abs(m.vx) + Math.abs(m.vy) < 15) continue;
        const t = Math.min(0.8, o.voraus / Math.max(60, f.tempo));
        const p = this.#amWeg(f, m.x + m.vx * t, m.y + m.vy * t, weit, breit);
        if (!p) continue;
        o = p;
      }
      const luecke = o.voraus - (m.auto ? 88 : 66);
      const mit = m.auto ? Math.max(0, m.vx * f.zx + m.vy * f.zy) : 0;      // vor uns her fahren ist kein Hindernis
      let v = luecke > 0 ? Math.sqrt(2 * BREMSE * luecke + mit * mit) : luecke > -20 ? mit : 0;
      if (kriecht && (w.runden > 1 || o.voraus > 56)) v = Math.max(v, KRIECHEN);
      if (v < ziel) {
        ziel = v;
        grund = { ...o, auto: m.auto };
      }
    }
    if (!eilig && !kriecht) {
      const v = this.#zebraTempo(f, w, weit);
      if (v < ziel) {
        ziel = v;
        grund = { zebra: true };
      }
    }
    if (grund && f.tempo < 6 && ziel < 6) {
      w.wart += dt;
      if (w.wart > (eilig ? 1.2 : grund.auto ? 2 : 6)) {
        Object.assign(w, { wart: 0, kriechBis: this.zeit + 6, runden: w.runden + 1 });
        w.aus = grund.zebra ? 0 : klemme(grund.rechts > 0 ? grund.rechts - 34 : grund.rechts + 34, -36, 36);
        if (!grund.auto) this.imp.effekt?.({ typ: 'hupe', x: Math.round(f.x), y: Math.round(f.y) });
      }
    }
    w.ruhig = grund ? 0 : w.ruhig + dt;
    if (w.ruhig > 1.5) Object.assign(w, { wart: 0, runden: 0, aus: 0 });
    const aus = kriecht || (w.aus && f.tempo > 1) ? w.aus ?? 0 : 0;
    f.aus = (f.aus ?? 0) + klemme(aus - (f.aus ?? 0), -45 * dt, 45 * dt);
    // Blaulicht von hinten: rechts ran
    if (!eilig && !kriecht && f.tempo > 0) {
      for (const s of this.fahrzeuge.values()) {
        if (!s.blaulicht || s === f || s.tempo < 20 || s.zx * f.zx + s.zy * f.zy < 0.6) continue;
        const hinten = (f.mx - s.mx) * f.zx + (f.my - s.my) * f.zy;
        if (hinten <= 0 || hinten > 280 || Math.abs((f.mx - s.mx) * f.zy - (f.my - s.my) * f.zx) > 60) continue;
        ziel = Math.min(ziel, 45);
        f.aus = Math.min(24, f.aus + 90 * dt);
      }
    }
    return ziel;
  }

  #zebraTempo(f, w, weit) {
    if (!w.zebras || this.langsam === 0) w.zebras = ZEBRAS.filter((z) => Math.abs(z.x - f.mx) < 420 && Math.abs(z.y - f.my) < 420);
    let ziel = Infinity;
    for (const z of w.zebras) {
      if (Math.abs(z.x - f.mx) > weit + 40 || Math.abs(z.y - f.my) > weit + 40) continue;
      const o = this.#amWeg(f, z.x, z.y, weit + 20, z.halb);
      if (!o) continue;
      const luecke = o.voraus - 72;
      if (luecke < -22) continue;                                                        // schon drauf: durchfahren
      if (f.tempo ** 2 > 2 * 420 * Math.max(luecke + 12, 1) && f.tempo > 60) continue;        // zu spät zum Anhalten
      if (this.#wartetWer(z, f)) ziel = Math.min(ziel, Math.sqrt(2 * BREMSE * Math.max(0, luecke)));
    }
    return ziel;
  }

  // Am Bordstein zählt nur, wer hinüber will; auf dem Streifen jeder, der noch nicht an uns vorbei ist.
  #wartetWer(z, f) {
    const c = Math.cos(z.w);
    const s = Math.sin(z.w);
    for (const m of this.#imWeg) {
      if (m.auto) continue;
      const dx = m.x - z.x;
      const dy = m.y - z.y;
      if (dx > 150 || dx < -150 || dy > 150 || dy < -150 || Math.abs(dx * c + dy * s) > 44) continue;
      const quer = dy * c - dx * s;
      const steht = Math.abs(m.vx) + Math.abs(m.vy) < 8;
      if (Math.abs(quer) > z.halb - 4) {
        if (Math.abs(quer) < z.halb + 46 && (m.quert || (m.ich && steht))) return true;
        continue;
      }
      const spur = (f.my - z.y) * c - (f.mx - z.x) * s;
      const weg = (m.vy * c - m.vx * s) * (quer - spur);
      if (Math.abs(quer - spur) < 34 || weg <= 0) return true;
    }
    return false;
  }

  /** Fährt in den nächsten `sekunden` ein Wagen über diesen Punkt? Stehende zählen nur mit dem Stück vor der Haube. */
  faehrtHier(x, y, sekunden = 2) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const zeit = zahl(sekunden, 0, 20, 2);
    for (const f of this.fahrzeuge.values()) {
      if (f.unfall || (f.zustand !== 'faehrt' && f.zustand !== 'flucht' && !f.gesteuert)) continue;
      const weit = 62 + f.tempo * zeit;
      if (Math.abs(x - f.mx) > weit || Math.abs(y - f.my) > weit) continue;
      if (abstand({ x, y }, f) < 40 || this.#amWeg(f, x, y, weit, 32)) return true;
    }
    const a = this.imp.fahren?.auto;
    const m = a && inStadt(a) && this.#gemerkt.get(a);
    if (!m) return false;
    const v = Math.hypot(m.vx, m.vy);
    if (v < 8) return Math.hypot(x - m.x, y - m.y) < 45;
    const voraus = ((x - m.x) * m.vx + (y - m.y) * m.vy) / v;
    return voraus > -45 && voraus < 62 + v * zeit && Math.abs((x - m.x) * m.vy - (y - m.y) * m.vx) / v < 36;
  }

  #roteAmpel(f) {
    for (const a of this.netz.ampeln ?? []) {
      const dx = a.x - f.mx;
      const dy = a.y - f.my;
      if (dx > 170 || dx < -170 || dy > 170 || dy < -170) continue;
      const voraus = dx * f.zx + dy * f.zy;
      if (voraus < 118 || voraus > 160 || Math.abs(dx * f.zy - dy * f.zx) > 70) continue;
      const phase = ampelPhase(a, this.#uhr());
      if (phase[Math.abs(f.zx) > Math.abs(f.zy) ? 'waagrecht' : 'senkrecht'] !== 'gruen') return true;
    }
    return false;
  }

  #zeichenlage(f, dt) {
    const steht = f.zustand !== 'faehrt' && f.zustand !== 'flucht';
    if (steht) f.tempo = 0;
    f.spur += ((steht ? PARKSPUR : 0) - f.spur) * Math.min(1, dt * 4);
    const weich = Math.min(1, dt * 9);
    f.hx += (f.zx - f.hx) * weich;
    f.hy += (f.zy - f.hy) * weich;
    if (steht && f.aus) f.aus = 0;
    const seite = f.spur + (f.aus ?? 0);
    f.x = f.mx - f.hy * seite;
    f.y = f.my + f.hx * seite;
    f.richtung = Math.abs(f.zx) >= Math.abs(f.zy) ? (f.zx >= 0 ? 'rechts' : 'links') : f.zy >= 0 ? 'unten' : 'oben';
    if (this.langsam === 0 || !f.viertel) f.viertel = this.#viertel(f);
    const mitfahrer = f.wache ? this.imp.figuren.get(f.wache) : this.#reisender(f);
    if (!mitfahrer) return;
    mitfahrer.x = f.x;
    mitfahrer.y = f.y;
    if (!f.reise) return;
    f.ladung = Math.floor(zahl(mitfahrer.ware, 0, 1e6, 0));
    if (mitfahrer.sorten) f.ladungSorten = { ...mitfahrer.sorten };
    else if (f.ladungSorten) delete f.ladungSorten;
  }

  // ---------- Eigene Laster ----------

  #lasterTakt(f, dt) {
    if (f.wache && !(this.imp.figuren.get(f.wache)?.leben > 0)) this.#aussteigen(f);
    if (this.sperren.length || f.sperre) this.#anSperre(f, dt);
    if (f.zustand === 'faehrt' || f.zustand === 'flucht') {
      if (f.sperre && f.zustand === 'faehrt' && abstand(f, f.sperre) < 90) {
        f.tempo = 0;
        return;
      }
      const tempo = wagenart(f).tempo * (f.zustand === 'flucht' ? 1.35 : 1);
      if (this.#fahre(f, tempo, dt, { frei: f.zustand === 'flucht' })) this.#angekommen(f);
    } else if (f.zustand === 'laedt') {
      f.timer -= dt;
      if (f.timer <= 0) this.#umgeladen(f);
    } else if (f.zustand === 'wartet' && f.grund === 'voll') {
      f.timer -= dt;
      if (f.timer <= 0) {
        f.timer = 2;
        const ziel = this.#zielMitPlatz(f.auftrag, f);
        if (ziel === f.auftrag?.nach) this.#beladen(f);
        else if (ziel) this.#schicken(f, ziel);
      }
    }
  }

  // Wer beladen auf eine Sperre zufährt, wird dort kontrolliert. Vorher abbiegen oder wenden geht.
  #anSperre(f, dt) {
    const s = f.sperre;
    if (!s) {
      if (f.zustand !== 'faehrt' || f.gefahr || !f.ladung) return;
      const neu = this.sperren.find((e) => abstand(e, f) < 330 && !(f.durch === e && this.zeit < f.durchBis) && this.#fuehrtDurch(f, e));
      if (!neu) return;
      if (this.#dienst('durchfahrt', f, neu.viertel) || (!f.reise && this.imp.gunst?.laster > 0 && this.#einsatzstufe(neu.viertel) < 4 && this.imp.zufall() < 0.7)) {
        f.durch = neu;
        f.durchBis = this.zeit + 60;
        this.imp.melden('An der Sperre winkt dich jemand durch. Gut investiertes Geld.', 'gut');
        return;
      }
      Object.assign(f, { sperre: neu, gefahr: 'kontrolle', warnung: 5 });
      this.imp.melden(`Dein Fahrer: Straßensperre voraus! (${wagenart(f).name}, ${f.ladung} Ware)`, 'schlecht');
      return;
    }
    if (f.zustand === 'flucht') {
      if (!this.#jaeger(f) && abstand(f, s) > 380) this.#entkommen(f, 'Niemand ist dir von der Sperre gefolgt.');
      return;
    }
    if (f.zustand === 'kontrolle') {
      f.kontrollRest -= dt;
      if (f.kontrollRest <= 0) this.#kontrollErgebnis(f, 0.12);
      return;
    }
    f.warnung = Math.max(0, f.warnung - dt);
    if (abstand(f, s) > 360 || !this.sperren.includes(s) || !f.ladung || (f.zustand === 'faehrt' && !this.#fuehrtDurch(f, s))) {
      this.#entkommen(f);
      f.ruheBis = 0;
      return;
    }
    if (f.warnung > 0 || abstand(f, s) > 150) return;
    Object.assign(f, { zustandDanach: f.zustand, zustand: 'kontrolle', warnung: null, kontrollRest: 4 });
    this.bilanz.kontrollen++;
  }

  #fuehrtDurch(f, s) {
    let a = { x: f.mx, y: f.my };
    for (const b of f.route.slice(0, 6)) {
      if (zurStrecke(s, a, b) < 60) return true;
      a = b;
    }
    return false;
  }

  #angekommen(f) {
    if (f.zustand === 'flucht') {      // solange jemand hinterherfährt, geht es weiter
      const weiter = this.hauptknoten.filter((k) => Math.hypot(k.x - f.mx, k.y - f.my) > 600);
      if (this.#planen(f, this.#eins(weiter))) return;
      f.zustand = 'faehrt';
      return;
    }
    if (f.reise) this.#reiseDa(f);
    else if (f.auftrag) this.#beladen(f);
    else this.#frei(f);
  }

  #beladen(f) {
    f.zustand = 'laedt';
    f.timer = LADEZEIT;
  }

  #umgeladen(f) {
    const a = f.auftrag;
    if (!a) return this.#frei(f);
    if (a.phase === 'holen') {
      const laden = (menge, sorte) => {
        const mix = this.#nimm(a.von, menge, sorte, FAHRZEUGE[f.art].platz - raumVon(mischung(f, 'ladung')));
        geben(f, mix, 'ladung');
        return anzahl(mix);
      };
      let rest = this.#istQuelle(a.von) ? a.menge : 0;
      if (!LOKALE.has(a.nach)) laden(rest, a.sorte);
      else for (const ort of this.#runde(a)) rest -= laden(Math.min(rest, this.frei(ort)), a.sorte ?? this.#wunsch(ort));     // nichts spazieren fahren, was keiner nimmt
      if (!f.ladung) {
        if (!a.plan) this.imp.melden(`${this.name(a.von)}: nichts mehr da zum Laden.`, 'info');
        return this.#frei(f);
      }
      a.phase = 'bringen';
      if (!this.#schicken(f, a.nach, a.ueber)) this.#frei(f);
      return undefined;
    }
    if (LOKALE.has(a.nach)) return this.#anliefern(f, a);
    const mix = heraus(f, f.ladung, a.sorte, this.#raum(a.nach), 'ladung');
    const menge = anzahl(mix);
    if (menge > 0) {
      this.#lege(a.nach, mix);
      if (!ANKUNFTSORTE.includes(a.nach)) {
        this.bilanz.geliefert += menge;
        this.imp.zaehlen('geliefert', menge);
        this.#fahrtVerdacht(f, a.nach, raumVon(mix));
      }
    }
    if (!f.ladung || (a.sorte && mischung(f, 'ladung')[a.sorte] < 1)) return this.#fahrtFertig(f);
    if (f.grund !== 'voll') this.imp.melden(this.#istLager(a.nach) ? `${this.name(a.nach)} ist voll, dein Laster wartet davor.` : 'Das Ziel gehört dir nicht mehr, dein Laster wartet.', 'schlecht');
    f.zustand = 'wartet';
    f.timer = 2;
    f.grund = 'voll';
    return undefined;
  }

  #fahrtFertig(f) {
    f.muede = Math.min(100, f.muede + 9);
    f.wagenzustand = Math.max(10, f.wagenzustand - 0.7);
    this.#frei(f);
  }

  // Die Wirte, die auf dieser Fahrt etwas von der Ladung nehmen, der nächste zuerst
  #runde(a) {
    const plan = this.fahrplaene.find((p) => p.id === a.plan);
    const passt = (ort) => { const w = this.#wunsch(ort); return !w || !a.sorte || w === a.sorte; };
    return [...new Set([a.nach, ...(plan?.nach ?? [])])].filter((n) => LOKALE.has(n) && passt(n));
  }

  #anliefern(f, a) {
    const da = mischung(f, 'ladung');
    const wunsch = this.#wunsch(a.nach);
    for (const s of ALLE_SORTEN) if ((wunsch && s !== wunsch) || (a.sorte && s !== a.sorte)) da[s] = 0;
    const r = this.imp.bewohner?.wirte?.anliefern?.(a.nach, Math.floor(anzahl(da)), { ...da });
    const genommen = Math.floor(zahl(r?.menge, 0, anzahl(da), 0));
    const mix = r?.mix && typeof r.mix === 'object' ? gemeint(genommen, r.mix) : nehmen(behaelter(da), genommen);
    const menge = anzahl(heraus(f, genommen, mix, Infinity, 'ladung'));
    const geld = zahl(r?.geld, 0, 1e9, 0);
    if (menge) {
      this.bilanz.raus += menge;
      this.bilanz.geliefert += menge;
      this.imp.zaehlen('geliefert', menge);
      const { viertel } = LOKALE.get(a.nach);
      this.imp.hitzePlus?.(viertel, 0.6 * FAHRZEUGE[f.art].spuren * (AUFFALLEN[viertel] ?? 1), 'Laster');
    }
    if (geld) this.imp.gutschreiben(geld, 'bar');
    if (menge || geld) this.imp.melden(`${this.name(a.nach)}: ${wareText(mix)} geliefert${geld ? `, ${dollar(geld)} in bar mitgenommen` : ''}.`, 'gut');
    if (!f.ladung) return this.#fahrtFertig(f);
    // Rest: zum nächsten Wirt auf dem Fahrplan, sonst zurück ins Lager
    const plan = this.fahrplaene.find((p) => p.id === a.plan);
    const bestand = mischung(f, 'ladung');
    const weiter = plan?.nach.find((n) => n !== a.nach && this.frei(n) >= 1 && !(this.#wunsch(n) && bestand[this.#wunsch(n)] < 1));
    if (weiter && this.#schicken(f, weiter)) return undefined;
    if (!menge) this.imp.melden(`${this.name(a.nach)} nimmt gerade nichts an, dein Laster bringt ${wareText(bestand)} zurück.`, 'info');
    const heim = [a.von, ...this.#lagerIds()].find((n) => this.#istQuelle(n) && this.#raum(n) >= raumVon(bestand));
    if (heim) a.sorte = null;
    if (heim && this.#schicken(f, heim)) return undefined;
    Object.assign(f, { zustand: 'wartet', timer: 2, grund: 'voll' });
    return undefined;
  }

  #frei(f) {
    f.auftrag = null;
    f.ziel = null;
    f.grund = null;
    f.route = [];
    f.zustand = 'wartet';
  }

  #zielMitPlatz(a, f) {
    if (!a) return null;
    // Ein Lager zählt erst, wenn wenigstens ein Paket von dem hineingeht, was im Wagen liegt.
    const da = mischung(f, 'ladung');
    const sorten = a.sorte ? [a.sorte] : ALLE_SORTEN.filter((s) => da[s] >= 1);
    const passt = (n) => (sorten.length ? sorten : ['schnee']).some((s) => this.frei(n, s) >= 1);
    if (passt(a.nach)) return a.nach;
    return this.fahrplaene.find((p) => p.id === a.plan)?.nach.find(passt) ?? null;
  }

  #schicken(f, ort, ueber = [], meiden = []) {
    const p = this.#punkt(ort);
    if (!p || !this.#planen(f, p, ueber, meiden)) return false;
    if (f.auftrag?.phase === 'bringen') f.auftrag.nach = ort;
    f.strecke = weglaenge(f);
    f.ziel = ort;
    f.grund = null;
    if (f.zustand !== 'flucht') f.zustand = 'faehrt';
    return true;
  }

  #fahrtVerdacht(f, platz, menge) {
    const art = FAHRZEUGE[f.art];
    const kurzHintereinander = this.haeufung.get(platz) ?? 0;
    this.#verdaechtig(platz, (4 + 6 * kurzHintereinander) * (0.5 + 0.5 * menge / art.platz) * art.spuren * (AUFFALLEN[this.#punkt(platz)?.viertel] ?? 1));
    this.haeufung.set(platz, kurzHintereinander + 1);
    this.imp.hitzePlus?.(this.#punkt(platz)?.viertel, 0.6 * art.spuren, 'Laster');
  }

  #verdaechtig(platz, n) {
    const bau = this.eigener(platz);
    if (!bau) return;
    const vorher = this.verdacht.get(platz) ?? 0;
    const neu = klemme(vorher + n * LAGERTARNUNG[bau.art][this.#stufe(bau)], 0, 100);
    this.verdacht.set(platz, neu);
    if (vorher < 50 && neu >= 50) this.imp.melden(`Dein Fahrer: Bei ${this.name(platz)} gucken die Leute schon komisch. Wir sollten uns verteilen.`, 'schlecht');
  }

  #lege(ort, mix) {
    if (ort === HEIM) return geben(this.imp.konto, mix, 'lagerWare');
    const x = { ware: this.#topf(ort).get(ort) ?? 0, sorten: this.sorten.get(ort) };
    geben(x, mix);
    this.#ablegen(ort, x);
  }

  #nimm(ort, n, was = null, raum = Infinity) {
    if (ort === HEIM) return heraus(this.imp.konto, n, was, raum, 'lagerWare');
    const x = { ware: this.#topf(ort).get(ort) ?? 0, sorten: this.sorten.get(ort) };
    const mix = heraus(x, n, was, raum);
    if (anzahl(mix)) this.#ablegen(ort, x);
    return mix;
  }

  #ablegen(ort, x) {
    this.#topf(ort).set(ort, x.ware);
    if (x.sorten) this.sorten.set(ort, x.sorten);
    else this.sorten.delete(ort);
  }

  #verliere(f, anteil = 1) {
    const weg = this.#entlade(f, Math.ceil(f.ladung * anteil));
    if (!f.reise) this.bilanz.verloren += anzahl(weg);
    return weg;
  }

  #aussteigen(f) {
    const p = this.imp.figuren.get(f.wache);
    if (p) {
      p.imFahrzeug = null;
      p.auftrag = { typ: 'warten' };
    }
    f.wache = null;
  }

  // ---------- Fahrplan ----------

  #fahrplanTakt(plan, dt) {
    if (!plan.aktiv) return;
    plan.rest -= dt;
    if (plan.rest > 0) return;
    plan.rest = 2;
    if (this.vorrat(plan.von, plan.sorte) < 1) return;
    const ziele = plan.nach.filter((n) => {
      const wunsch = this.#wunsch(n);
      if (wunsch && ((plan.sorte && plan.sorte !== wunsch) || this.vorrat(plan.von, wunsch) < 1)) return false;
      return this.frei(n) >= (LOKALE.has(n) ? 3 : 10);
    });
    if (!ziele.length) return;
    let bester = null;
    const start = this.#punkt(plan.von);
    for (const f of this.fahrzeuge.values()) {
      if (!FAHRZEUGE[f.art] || f.zustand !== 'wartet' || f.auftrag || f.ladung || f.pendelt) continue;
      if (!bester || abstand(f, start) < abstand(bester, start)) bester = f;
    }
    if (!bester) return;
    const nach = plan.verteilt ? ziele[plan.zaehler % ziele.length] : ziele[0];
    const ueber = plan.verteilt && plan.zaehler % 2 ? this.#umweg(plan.von, nach) : [];
    plan.zaehler = (plan.zaehler + 1) % 1e6;
    if (this.#auftragGeben(bester, plan.von, nach, 1e6, ueber, plan.id, plan.sorte)) plan.rest = plan.abstand;
  }

  // Ein Laster mit fester Route wartet auf Ware und fährt los, sobald es sich lohnt.
  #pendelTakt(f, dt) {
    const p = f.pendelt;
    if (f.zustand !== 'wartet' || f.auftrag || f.gefahr || f.unfall) { p.seit = 0; return; }
    if (!this.#istQuelle(p.von) || !this.#istZiel(p.nach)) {
      f.pendelt = null;
      this.imp.melden(`Dein Fahrer: ${this.name(p.von)} nach ${this.name(p.nach)} geht nicht mehr. Ich brauche eine neue Route.`, 'schlecht');
      return;
    }
    if (f.ladung) {
      if (this.frei(p.nach) >= 1) this._fahren({ fahrzeug: f.id, nach: p.nach, fest: true });
      return;
    }
    const da = this.vorrat(p.von, p.sorte ?? this.#wunsch(p.nach)), frei = this.frei(p.nach);
    if (da < 1 || frei < 1) { p.seit = 0; return; }
    p.seit += dt;
    // Unter einem Kilo lohnt sich der Weg erst nach einer Minute
    if (Math.min(da, frei) >= LOHNT_AB || p.seit > 60) { p.seit = 0; this.#auftragGeben(f, p.von, p.nach, 1e6, [], null, p.sorte); }
  }

  /** Alle Halte für die Routenwahl: [{ id, name, x, y, menge, frei, quelle, ziel }] */
  halte() {
    const l = [...(this.#istHeim(HEIM) ? [HEIM] : []), ...ANKUNFTSORTE.filter((o) => this.vorrat(o) >= 1 || (Object.hasOwn(HALLEN, o) && HALLEN[o].preis && halleDa(this.imp, o))), ...(this.eigener('b_flug') ? ['b_flug'] : []), ...this.#labore(), ...this.#lagerIds(), ...this.#beliefert()];
    return [...new Set(l)].map((id) => ({ id, name: this.name(id), x: this.#punkt(id)?.x, y: this.#punkt(id)?.y, menge: LOKALE.has(id) ? 0 : Math.floor(this.vorrat(id)), frei: this.frei(id), quelle: !LOKALE.has(id), ziel: LOKALE.has(id) || this.#istLager(id) }));
  }

  /** Wie weit ein eigener Laster auf dem jetzigen Stück ist: { anteil 0..1, rest in Sekunden }. */
  fortschritt(id) {
    const f = this.#laster(id);
    if (!f?.auftrag || !(f.strecke > 0)) return null;
    const weit = weglaenge(f);
    return { anteil: klemme(1 - weit / f.strecke, 0, 1), rest: Math.ceil(weit / (FAHRZEUGE[f.art].tempo * 0.7)) };
  }

  #umweg(von, nach) {
    const a = this.#punkt(von);
    const b = this.#punkt(nach);
    const direkt = abstand(a, b);
    const passend = this.hauptknoten.filter((k) => {
      const d = abstand(a, k) + abstand(k, b);
      return d > direkt * 1.15 && d < direkt * 1.4 + 200;
    });
    return passend.length ? [this.#eins(passend)] : [];
  }

  #auftragGeben(f, von, nach, menge, ueber = [], plan = null, sorte = null) {
    f.auftrag = { von, nach, menge, phase: 'holen', ueber, plan, sorte: sorteOder(sorte) };
    if (this.#schicken(f, von)) return true;
    this.#frei(f);
    return false;
  }

  // ---------- Streifen und Militär ----------

  #streifeTakt(s, dt) {
    if (s.gesteuert) {                    // fahren.js lenkt diesen Wagen gerade selbst
      const laster = s.jagt && this.fahrzeuge.get(s.jagt);
      if (laster?.gefahr === 'kontrolle') this.#entkommen(laster, 'Die Streife hat Wichtigeres zu tun.');
      s.jagt = null;
      s.warGesteuert = true;
      return;
    }
    if (s.warGesteuert) {
      s.warGesteuert = false;
      Object.assign(s, { mx: s.x, my: s.y, route: [], tempo: 0, spur: 0, zustand: 'wartet', timer: 0 });
      if (s.einsatz) this.#zumEinsatz(s, s.einsatz);
      else if (s.eile && this.durchsuchung && this.#planen(s, this.#punkt(this.durchsuchung.platz))) s.zustand = 'faehrt';
    }
    const f = s.jagt && this.fahrzeuge.get(s.jagt);
    if (f) {
      this.#kontrolle(s, f, dt);
      return;
    }
    if (s.jagt) this.#abziehen(s);
    if (s.zustand === 'kontrolle') return;   // steht vor einem Gebäude
    this.#umsehen(s);
    if (s.jagt) return;
    if (s.zustand === 'wartet') {
      s.timer -= dt;
      if (s.timer <= 0 && !s.einsatz) this.#streifenziel(s);
    } else if (this.#fahre(s, TEMPO[s.art] * (s.blaulicht ? 1.6 : s.eile ? 1.3 : 1), dt, { luecke: s.ziel ? 140 : s.einsatz?.unfall ? 100 : 0, frei: s.blaulicht })) {
      if (s.einsatz) this.#amEinsatzort(s);
      else if (s.ziel) {
        s.zustand = 'wartet';
        s.timer = s.eile ? 200 : 12 + this.imp.zufall() * 8;
      } else this.#streifenziel(s);
    }
  }

  // Feste Runde über vier Kreuzungen, damit man sie lesen kann. Auffällige Gebäude locken die Streife weg,
  // heiße Viertel bekommen mehr Runden ab, das Militär bleibt in seinem Viertel.
  #wache(id) { return this.wachen.find((w) => w.id === id) ?? this.wachen[0]; }

  #streifenziel(s) {
    s.zustand = 'faehrt';
    s.ziel = null;
    if (s.art === 'streife') {
      const wache = this.#wache(s.heimat);
      const kandidaten = [...this.verdacht].filter(([p, v]) => v > 30 && p !== s.zuletzt && !(this.besuchtBis.get(p) > this.zeit) && abstand(this.#punkt(p), wache) < UMKREIS * 1.4 && ![...this.fahrzeuge.values()].some((o) => o !== s && o.art === 'streife' && o.ziel === p));
      kandidaten.sort((a, b) => b[1] - a[1]);
      if (kandidaten.length && this.imp.zufall() < kandidaten[0][1] / 100) {
        const platz = kandidaten[0][0];
        if (this.#planen(s, this.#punkt(platz))) {
          s.ziel = platz;
          s.zuletzt = platz;
          this.besuchtBis.set(platz, this.zeit + BESUCHSPAUSE);
          return;
        }
      }
      s.zuletzt = null;
    }
    if (!s.runde?.length || s.schritt >= 12) {
      s.schritt = 0;
      const revier = s.art === 'militaer' ? this.viertelknoten.get(s.revier) : null;
      const wache = this.#wache(s.heimat);
      s.runde = Array.from({ length: 4 }, () => (revier ? this.#eins(revier) : this.#knotenNachHitze(wache.knoten)));
      // An Brücken muss jeder vorbei, das weiß auch die Polizei
      if (!revier && wache.bruecken.length) s.runde[3] = this.#eins(wache.bruecken);
    }
    if (!this.#planenKnoten(s, s.runde[s.schritt++ % s.runde.length])) {
      s.zustand = 'wartet';
      s.timer = 2;
    }
  }

  #knotenNachHitze(knoten) {
    let bester = this.#eins(knoten);
    if (!this.imp.hitze?.size) return bester;
    for (let i = 0; i < 2; i++) {
      const k = this.#eins(knoten);
      if (this.#hitze(this.#viertel(k)) > this.#hitze(this.#viertel(bester)) + 10) bester = k;
    }
    return bester;
  }

  #umsehen(s) {
    if (s.eile || (s.blaulicht && s.zustand === 'faehrt')) return;
    for (const f of this.fahrzeuge.values()) {
      if (!f.ladung || f.unfall || !wagenart(f) || abstand(s, f) > SICHT) continue;
      const zuletzt = s.gesehen.get(f.id) ?? -99;
      s.gesehen.set(f.id, this.zeit);
      if (this.zeit - zuletzt < 6) continue;      // noch dieselbe Begegnung, da ist schon gewürfelt
      if (f.gefahr === 'kontrolle' || f.zustand === 'kontrolle' || f.ruheBis > this.zeit) continue;
      if (this.imp.zufall() >= this.risikoFuer(f, s)) continue;
      if (s.art === 'streife' ? this.#dienst('wegschauen', f, f.viertel) : this.#dienst('durchfahrt', f, f.viertel)) {
        this.imp.melden(`Dein Fahrer: ${s.art === 'streife' ? 'Der Polizist' : 'Der Soldat'} hat uns gesehen und demonstrativ weggeschaut.`, 'gut');
        continue;
      }
      this.#ueberfallVorbei(f);
      Object.assign(s, { jagt: f.id, phase: 'warnung', zustand: 'faehrt', planen: 0, ziel: null });
      f.gefahr = 'kontrolle';
      f.warnung = 5 + this.imp.zufall();
      this.imp.melden(`Dein Fahrer: ${s.art === 'streife' ? 'Eine Streife will' : 'Das Militär will'} uns anhalten! (${wagenart(f).name}, ${f.ladung} Ware)`, 'schlecht');
      return;
    }
    if (s.gesehen.size > 12) for (const [id, t] of s.gesehen) if (this.zeit - t > 30) s.gesehen.delete(id);
  }

  // Fährt hinter f her, liefert true, sobald der Wagen nah genug ist.
  #folgen(s, f, tempo, dt, nah) {
    s.planen -= dt;
    if (abstand(s, f) < nah) {
      s.tempo = 0;
      return true;
    }
    if (s.planen <= 0 || !s.route.length) {
      s.planen = 0.8;
      this.#planen(s, { x: f.mx, y: f.my });
    }
    this.#fahre(s, tempo, dt, { frei: true });
    return false;
  }

  #kontrolle(s, f, dt) {
    if (f.gefahr !== 'kontrolle') return this.#abziehen(s);
    const weit = abstand(s, f);
    if (s.phase === 'warnung') {
      f.warnung = Math.max(0, f.warnung - dt);
      this.#folgen(s, f, TEMPO[s.art], dt, 100);
      if (weit > VERLOREN) {
        this.#entkommen(f, 'Die Streife hat deinen Laster aus den Augen verloren.');
        return this.#abziehen(s);
      }
      if (f.warnung > 0) return undefined;
      Object.assign(s, { phase: 'kontrolle', timer: 4, geduld: 8 });
      f.warnung = null;
      f.zustandDanach = f.zustand;
      f.zustand = 'kontrolle';
      this.bilanz.kontrollen++;
      return undefined;
    }
    if (s.phase === 'kontrolle') {
      s.geduld -= dt;
      if (!this.#folgen(s, f, TEMPO[s.art] * 1.3, dt, 100) && s.geduld > 0) return undefined;
      s.zustand = 'kontrolle';
      s.timer -= dt;
      if (s.timer <= 0) {
        this.#kontrollErgebnis(f, s.art === 'militaer' ? 0.2 : 0);
        this.#abziehen(s);
      }
      return undefined;
    }
    s.zustand = 'flucht';
    s.dauer += dt;
    this.#folgen(s, f, VERFOLGUNG, dt, 60);
    s.dran = weit < 78 ? s.dran + dt : Math.max(0, s.dran - dt);
    if (s.dran > 1) {
      this.#gefasst(f);
      return this.#abziehen(s);
    }
    if (weit > SICHT * 1.6 || s.dauer > 18) {
      this.#entkommen(f, 'Abgehängt! Dein Laster ist entwischt.');
      return this.#abziehen(s);
    }
    return undefined;
  }

  #kontrollErgebnis(f, gruendlicher = 0) {
    const art = wagenart(f);
    if (!f.ladung || this.imp.zufall() >= Math.min(0.97, (art.fund + gruendlicher) * geruch(mischung(f, 'ladung')))) {
      this.#entkommen(f, f.ladung ? `Kontrolle bestanden: Im ${art.name} hat niemand etwas gefunden.` : 'Kontrolle bestanden: Der Laster war leer.');
      return;
    }
    const mix = this.#verliere(f);
    const weg = anzahl(mix);
    const strafe = 300 + weg * 12;
    this.bilanz.erwischt++;
    this.imp.fahndungPlus(4, 'Ware im Laster');
    if (this.#kosten(strafe, 'beides', 'strafe')) this.imp.melden(`Erwischt! ${wareText(mix)} beschlagnahmt, ${dollar(strafe)} Strafe.`, 'schlecht');
    else {
      this.imp.fahndungPlus(4, 'Strafe nicht bezahlt');
      this.imp.melden(`Erwischt! ${wareText(mix)} beschlagnahmt. Die Strafe kannst du nicht zahlen, das merken sie sich.`, 'schlecht');
    }
    this.#entkommen(f);
    if (f.reise) this.#festnahme(f, 'Ware dabei');
    else this.#frei(f);
  }

  #gefasst(f) {
    const weg = wareText(this.#verliere(f));
    this.bilanz.erwischt++;
    this.imp.fahndungPlus(6, 'Verfolgungsjagd');
    this.imp.melden(`Verfolgung verloren: ${wagenart(f).name} und ${weg} sind weg.`, 'schlecht');
    if (f.reise) {
      this.#entkommen(f);
      this.#festnahme(f, 'Verfolgungsjagd');
      return;
    }
    if (f.wache) this.#aussteigen(f);
    this.fahrzeuge.delete(f.id);
  }

  // Gefahr vorbei, wie auch immer: der Laster macht da weiter, wo er war.
  #entkommen(f, text) {
    if (text) this.imp.melden(text, 'gut');
    f.gefahr = null;
    f.warnung = null;
    f.ruheBis = this.zeit + 20;
    if (f.unfall) {
      const u = this.unfaelle.get(f.id);
      if (u?.phase === 'aufnahme') this.#unfallFertig(u);
      return;
    }
    if (f.sperre) {
      f.durch = f.sperre;
      f.durchBis = f.zustand === 'kontrolle' || abstand(f, f.sperre) < 360 ? this.zeit + 40 : 0;
      f.sperre = null;
    }
    if (f.zustand === 'kontrolle') f.zustand = f.zustandDanach ?? 'wartet';
    if (f.zustand !== 'flucht') return;
    f.zustand = 'faehrt';
    if (f.reise) {
      this.#planen(f, this.#zielpunkt(f));
      return;
    }
    if (!f.ladung && f.auftrag?.phase === 'bringen') this.#frei(f);
    else if (!f.auftrag || !this.#schicken(f, f.auftrag.phase === 'holen' ? f.auftrag.von : f.auftrag.nach)) this.#frei(f);
  }

  #abziehen(s) {
    Object.assign(s, { jagt: null, phase: null, zustand: 'wartet', ziel: null, timer: 2 });
  }

  #kosten(betrag, art = 'beides', buch = 'transport') {
    if (!this.imp.zahlen(betrag, art)) return false;
    this.bilanz.kosten += betrag;
    this.imp.buch?.buchen(buch, -betrag);
    return true;
  }

  #freieStreifen(p) {
    return [...this.fahrzeuge.values()].filter((s) => s.art === 'streife' && !s.jagt && !s.gesteuert && !s.eile && !s.einsatz && s.zustand !== 'kontrolle')
      .sort((a, b) => abstand(a, p) - abstand(b, p));
  }

  // Ist in der Nähe kein Wagen frei, fährt an der nächsten Wache einer los.
  #naechsteStreife(p) {
    const frei = this.#freieStreifen(p)[0];
    const wache = this.#naechsteWache(p);
    if (frei && abstand(frei, p) < Math.max(1500, abstand(wache, p) * 1.5)) return frei;
    let anzahl = 0;
    for (const s of this.fahrzeuge.values()) if (s.art === 'streife') anzahl++;
    return anzahl < this.wachen.length + 6 ? this.#streifeAus(wache) : frei;
  }

  // ---------- Einsätze nach Lärm ----------

  #einsatzTakt(dt) {
    for (const e of this.einsaetze) {
      e.alter += dt;
      e.rest -= dt;
      if (e.rest > 0 || e.los >= e.anzahl) continue;
      const s = this.#naechsteStreife(e);
      if (s && this.#zumEinsatz(s, e)) e.los++;
    }
    this.einsaetze = this.einsaetze.filter((e) => {
      for (const s of this.fahrzeuge.values()) if (s.einsatz === e) return true;
      return e.alter < 60 && !e.gemeldet;
    });
  }

  #zumEinsatz(s, e) {
    if (!this.#planen(s, e)) {
      this.#einsatzVorbei(s);
      return false;
    }
    Object.assign(s, { einsatz: e, blaulicht: true, zustand: 'faehrt', ziel: null, sucheBis: null });
    return true;
  }

  // Beim ersten Halt meldet sich der Wagen, danach fährt er im Umkreis von Kreuzung zu Kreuzung.
  #amEinsatzort(s) {
    const e = s.einsatz;
    s.blaulicht = false;
    const u = e.unfall && this.unfaelle.get(e.unfall);
    if (u?.phase === 'offen') {
      this.#polizeiAmUnfall(s, u);
      return;
    }
    if (s.sucheBis === null) {
      s.sucheBis = this.zeit + 20;
      s.gesehen.clear();
      if (!e.gemeldet) {
        e.gemeldet = true;
        this.imp.einsatzDa?.(e.x, e.y, s.id);
      }
    }
    const nah = this.verkehrsknoten.filter((k) => abstand(k, e) < 500 && Math.hypot(k.x - s.mx, k.y - s.my) > 80);
    if (this.zeit < s.sucheBis && nah.length && this.#planen(s, this.#eins(nah))) return;
    this.#einsatzVorbei(s);
  }

  #einsatzVorbei(s) {
    s.einsatz = null;
    s.blaulicht = false;
    this.#abziehen(s);
  }

  // ---------- Durchsuchungen ----------

  // Angekündigt wird nichts: Man sieht den Wagen kommen, hat einen Spitzel oder gute Nachbarn.
  #durchsuchungBeginnen(platz) {
    const p = this.#punkt(platz);
    const streife = this.#naechsteStreife(p);
    if (!streife || !this.#planen(streife, p)) return;
    Object.assign(streife, { zustand: 'faehrt', ziel: platz, eile: true });
    this.durchsuchung = { platz, rest: 40, streife: streife.id, phase: 'unterwegs', alter: 0, bekannt: false };
  }

  #durchsuchungTakt(dt) {
    const d = this.durchsuchung;
    if (!d) return;
    const s = this.fahrzeuge.get(d.streife);
    const bau = this.eigener(d.platz);
    const name = this.name(d.platz);
    d.alter += dt;
    d.rest = Math.max(0, d.rest - dt);
    if (!s || !bau || d.alter > 180) {
      this.#durchsuchungEnde();
      return;
    }
    if (d.phase === 'unterwegs') {
      const punkt = this.#punkt(d.platz);
      if (!d.bekannt) {
        const nachbarn = this.imp.konto.ansehen >= 50;
        const gesehen = s.gesichtet && s.zustand === 'wartet' && abstand(s, punkt) < 500;
        if (nachbarn || gesehen || this.imp.spitzel?.weiss?.('razzia', punkt.viertel)) {
          d.bekannt = true;
          this.imp.melden(gesehen ? `Vor ${name} steht ein Streifenwagen und wartet auf etwas.` : `${nachbarn ? 'Ein Nachbar' : 'Dein Informant'} warnt dich: Gleich wird ${name} durchsucht. Schaff die Ware weg!`, 'schlecht');
        }
      }
      if (d.rest > 0 || s.zustand !== 'wartet' || s.gesteuert) return;
      Object.assign(d, { phase: 'laeuft', rest: 10, bekannt: true });
      s.zustand = 'kontrolle';
      this.imp.melden(`Die Polizei steht vor der Tür: ${name}!`, 'schlecht');
      return;
    }
    if (d.rest > 0) return;
    const vorrat = this.vorrat(d.platz);
    this.bilanz.durchsuchungen++;
    if (vorrat < 5) {
      this.verdacht.set(d.platz, 10);
      this.imp.fahndungPlus(-3, 'Durchsuchung ohne Ergebnis');
      this.imp.melden(`Durchsuchung ohne Ergebnis: ${name} war leer. Die Polizei blamiert sich.`, 'gut');
    } else {
      const mix = this.#nimm(d.platz, Math.ceil(vorrat * BESCHLAGNAHMT[this.#stufe(bau)]));
      const weg = anzahl(mix);
      this.bilanz.verloren += weg;
      this.bilanz.erwischt++;
      this.verdacht.set(d.platz, 30);
      const strafe = 1000 + weg * 10;
      const bezahlt = this.#kosten(strafe, 'beides', 'strafe');
      this.imp.fahndungPlus(bezahlt ? 6 : 11, 'Durchsuchung');
      this.imp.melden(`Durchsuchung: ${wareText(mix)} beschlagnahmt${bezahlt ? `, ${dollar(strafe)} Strafe` : ', und die Strafe bleibst du schuldig'}.`, 'schlecht');
    }
    this.#durchsuchungEnde();
  }

  #durchsuchungPreis(platz) {
    return Math.round((900 + this.vorrat(platz) * 7) * this.schmierpreis * (1 + this.#hitze(this.#punkt(platz).viertel) / 50) / 10) * 10;
  }

  #durchsuchungEnde() {
    const s = this.fahrzeuge.get(this.durchsuchung.streife);
    if (s) {
      s.eile = false;
      if (!s.gesteuert) this.#abziehen(s);
    }
    this.durchsuchung = null;
    this.durchsuchungAb = this.zeit + 90;
  }

  // ---------- Reisen: eigene Leute in Auto und Bus ----------

  // Liefert { id } oder null (dann geht die Figur zu Fuß). ziel: { x, y }.
  reise(figur, ziel, mittel = 'egal') {
    const p = typeof figur === 'string' ? this.imp.figuren.get(figur) : figur;
    if (!p || !this.imp.figuren.has(p.id) || !(p.leben > 0) || p.imFahrzeug || !inStadt(p) || !inStadt(ziel)) return null;
    if (![ziel?.x, ziel?.y, p.x, p.y].every(Number.isFinite)) return null;
    if (mittel === 'fuss' || abstand(p, ziel) < ZU_FUSS_BIS) return null;
    for (const r of this.reisen.values()) if (r.figur === p.id && r.zustand !== 'da') return null;
    const r = { figur: p.id, mittel: 'bus', zustand: 'wartet', fahrzeug: null, ziel: { x: ziel.x, y: ziel.y }, seit: this.zeit };
    const id = `r${this.naechsteId++}`;
    if ((mittel === 'zug' || mittel === 'egal') && this.#zugReise(p, r, ziel)) {
      this.reisen.set(id, r);
      return { id };
    }
    if (mittel === 'zug') return null;
    const bus = mittel === 'auto' ? null : this.#busFuer(p, ziel);
    const halt = bus && this.#haltestelle(p);
    if (bus && this.#planen(bus, halt.spur)) {
      Object.assign(bus, { holt: id, zustand: 'faehrt' });
      Object.assign(r, { halt: { x: halt.x, y: halt.y }, geduld: 40 + laenge(bus.route) / 70 });
    }
    else if (mittel === 'bus' || !this.#wagenNehmen(p, r, id)) return null;
    this.reisen.set(id, r);
    return { id };
  }

  #wagenNehmen(p, r, id) {
    if ([...this.fahrzeuge.values()].filter((f) => f.reise && f.art !== 'bus').length >= 5) return false;
    const fahren = this.imp.fahren;
    const auto = [...(fahren?.autos?.values?.() ?? [])].filter((a) => a && !a.verliehen && a !== fahren.auto && inStadt(a) && !(a.zustand < 25) && abstand(a, p) < 500)
      .sort((a, b) => abstand(a, p) - abstand(b, p))[0];
    if (!auto && !(p.werte?.tempo >= 3)) return false;      // wer flott ist, hat ein eigenes kleines Auto
    const f = this.#neu('auto', this.#strasse(auto ?? p), {
      besitzer: 'ich', reise: id, auto: auto?.id ?? null, modell: auto?.art ?? null, papiere: auto?.papiere !== false, wagenzustand: zahl(auto?.zustand, 0, 100, 80), muede: 0,
    });
    if (!this.#planen(f, r.ziel)) {
      this.fahrzeuge.delete(f.id);
      return false;
    }
    if (auto) auto.verliehen = p.id;
    Object.assign(r, { mittel: 'auto', zustand: 'faehrt', fahrzeug: f.id });
    f.zustand = 'faehrt';
    p.imFahrzeug = f.id;
    return true;
  }

  // Der Auftrag hat sich geändert: aussteigen, wo der Wagen gerade ist. false, solange Polizei oder Unfall das verhindern.
  reiseAbbrechen(figurId) {
    for (const [id, r] of this.reisen) {
      if (r.figur !== figurId) continue;
      const f = this.fahrzeuge.get(r.fahrzeug);
      if (f?.gefahr || f?.unfall || (r.mittel === 'zug' && r.zustand === 'faehrt')) return false;
      if (f) this.#reiseEnde(f);
      this.#busFrei(id);
      this.reisen.delete(id);
      return true;
    }
    return false;
  }

  #busFuer(p, ziel) {
    if (!(raumVon(mischung(p)) <= REISEBUS.platz)) return null;
    if ([p, ziel].some((o) => (this.strassen.get(this.#viertel({ x: o.x, y: o.y })) ?? 0) < 2)) return null;
    // In der großen Stadt lohnt sich der Bus nur zwischen zwei verschiedenen Haltestellen
    const [ab, an] = [this.#haltestelle(p), this.#haltestelle(ziel)];
    if (!ab || !an || ab === an) return null;
    return [...this.fahrzeuge.values()].filter((f) => f.art === 'bus' && !f.holt && !f.reise && abstand(f, p) < 6000).sort((a, b) => abstand(a, p) - abstand(b, p))[0] ?? null;
  }

  #busHaelt(f) {
    if (f.reise) {
      this.#reiseDa(f);
      return;
    }
    const id = f.holt;
    const r = this.reisen.get(id);
    const p = r && this.imp.figuren.get(r.figur);
    f.holt = null;
    if (!(p?.leben > 0) || abstand(p, f) > ZUR_HALTESTELLE + 200 || !this.#planen(f, this.#haltestelle(r.ziel)?.spur ?? r.ziel)) {
      this.reisen.delete(id);
      return;
    }
    Object.assign(r, { zustand: 'faehrt', fahrzeug: f.id });
    f.reise = id;
    p.imFahrzeug = f.id;
  }

  #busFrei(id) { for (const f of this.fahrzeuge.values()) if (f.holt === id) f.holt = null; }

  #reiseDa(f) {
    const r = this.reisen.get(f.reise);
    this.#reiseEnde(f);
    if (r) Object.assign(r, { zustand: 'da', fahrzeug: null, seit: this.zeit });
  }

  // Aussteigen: Der geliehene Wagen bleibt hier geparkt, der Bus fährt weiter.
  #reiseEnde(f) {
    const p = this.#reisender(f);
    if (p) Object.assign(p, { imFahrzeug: null, x: f.x, y: f.y });
    if (f.art === 'bus') {
      Object.assign(f, { reise: null, ladung: 0, route: [], zustand: 'wartet', timer: 3 });
      return;
    }
    this.#autoZurueck(f.auto, f);
    this.fahrzeuge.delete(f.id);
  }

  #autoZurueck(autoId, f) {
    const auto = autoId && this.imp.fahren?.autos?.get?.(autoId);
    if (auto) Object.assign(auto, { verliehen: null, x: f.x, y: f.y }, f.unfall ? { zustand: 15 } : null);
  }

  #reiseTakt() {
    for (const h of this.heimkehrer) {
      if (h.wache) {
        this._mitfahren({ fahrzeug: h.fahrzeug, figur: h.wache });
        continue;
      }
      const p = this.#person(h.figur);
      if (p) Object.assign(p, { imFahrzeug: null, x: h.x, y: h.y });
      this.#autoZurueck(h.auto, h);
    }
    this.heimkehrer = [];
    for (const [id, r] of this.reisen) {
      const p = this.imp.figuren.get(r.figur);
      const f = this.fahrzeuge.get(r.fahrzeug);
      if (r.zustand === 'da') {
        if (this.zeit - r.seit > 5) this.reisen.delete(id);
      } else if (f?.unfall || r.mittel === 'zug') continue;
      else if (!(p?.leben > 0) || (r.zustand === 'wartet' && this.zeit - r.seit > (r.geduld ?? 75))) {      // tot, oder der Bus kommt nicht
        if (f) this.#reiseEnde(f);
        this.#busFrei(id);
        this.reisen.delete(id);
      }
    }
  }

  #festnahme(f, grund) {
    const p = this.#reisender(f);
    const id = f.reise;
    if (f.unfall) f.reise = null;
    else this.#reiseEnde(f);
    this.reisen.delete(id);
    if (!p) return;
    p.imFahrzeug = null;
    if (this.imp.festnehmen) this.imp.festnehmen(p.id, grund);
    else p.auftrag = { typ: 'warten' };
  }

  // ---------- Zug ----------

  #uhr() { return (this.imp.jetzt?.() ?? this.zeit * 1000) / 1000; }

  #zugTakt(dt) {
    const uhr = this.#uhr();
    const lage = zugLage(this.strecke, uhr);
    const gleis = this.strecke.gleis;
    const zug = this.zug;
    Object.assign(zug, punktAufGleis(gleis, lage.s), { haelt: lage.haelt === 'draussen' ? null : lage.haelt, richtung: lage.richtung });
    zug.wagen.forEach((w, i) => Object.assign(w, punktAufGleis(gleis, lage.s - WAGENABSTAND * (i + 1))));
    // Schranken zu, wenn der Zug darauf steht oder in 5 s kommt
    const bald = zugLage(this.strecke, uhr + 5).s;
    const vorn = Math.max(lage.s, bald) + 50;
    const hinten = Math.min(lage.s, bald) - ZUGLAENGE;
    this.strecke.schranken.forEach((b, i) => { this.schranken[i].zu = b.s > hinten && b.s < vorn; });
    this.#fahrgaeste(lage);
    this.#frachtTakt(lage, dt);
  }

  #vorSchranke(f) {
    for (const [i, b] of this.strecke.schranken.entries()) {
      if (!this.schranken[i].zu) continue;
      const dx = b.x - f.mx;
      const dy = b.y - f.my;
      if (dx > 170 || dx < -170 || dy > 170 || dy < -170) continue;
      const nx = -Math.sin(b.winkel);
      const ny = Math.cos(b.winkel);
      const quer = dx * nx + dy * ny;                // Abstand zum Gleis, mit Vorzeichen
      const zu = f.zx * nx + f.zy * ny;
      if (Math.abs(zu) < 0.3 || quer * zu <= 0) continue;
      const weit = quer / zu;
      const laengs = Math.abs((f.mx + f.zx * weit - b.x) * ny - (f.my + f.zy * weit - b.y) * nx);
      if (weit > 62 && weit < 120 && laengs < 75) return true;
    }
    return false;
  }

  #halt(id) { return this.strecke.halte.find((h) => h.id === id) ?? null; }
  #haltBei(p, weit = 450) { return this.strecke.halte.filter((h) => abstand(h, p) < weit).sort((a, b) => abstand(a, p) - abstand(b, p))[0] ?? null; }
  #liegtVor(lage, nach) { return (nach.s - lage.s) * lage.richtung > 1; }

  // Die nächsten Abfahrten je Bahnhof, für Anzeige und Planung: [{ halt, name, nach, richtung, in }]
  get zuege() {
    const { plan, umlauf, halte } = this.strecke;
    const t = ((this.#uhr() % umlauf) + umlauf) % umlauf;
    return plan.filter((e) => !e.nach && e.von.name).map((e) => ({
      halt: e.von.id, name: e.von.name, nach: halte.at(e.richtung > 0 ? -1 : 0).name, richtung: e.richtung, in: Math.round((((e.ab + e.dauer - t) % umlauf) + umlauf) % umlauf),
    })).sort((a, b) => a.in - b.in);
  }

  #person(id) { return id === 'ich' ? this.imp.ich : this.imp.figuren.get(id); }

  #zugReise(p, r, ziel) {
    const von = this.#haltBei(p);
    if (!von || !(raumVon(mischung(p)) <= REISEBUS.platz)) return false;
    const nach = [...this.strecke.halte].sort((a, b) => abstand(a, ziel) - abstand(b, ziel))[0];
    if (nach === von || abstand(nach, ziel) > abstand(p, ziel) * 0.6) return false;
    Object.assign(r, { mittel: 'zug', von: von.id, nach: nach.id });
    return true;
  }

  #fahrgaeste(lage) {
    for (const [id, r] of this.reisen) {
      if (r.mittel !== 'zug' || r.zustand === 'da') continue;
      const p = this.#person(r.figur);
      if (!p || p.leben <= 0) {
        if (p) p.imFahrzeug = null;
        this.reisen.delete(id);
        continue;
      }
      const von = this.#halt(r.von);
      const nach = this.#halt(r.nach);
      if (r.zustand === 'wartet') {
        if (abstand(p, von) > 600 || p.imFahrzeug) this.reisen.delete(id);       // weggegangen
        else if (lage.haelt === von.id && this.#liegtVor(lage, nach)) {
          r.zustand = 'faehrt';
          p.imFahrzeug = 'zug';
        }
      } else if (lage.haelt === nach.id) {
        Object.assign(p, { imFahrzeug: null, x: nach.x, y: nach.y });
        Object.assign(r, { zustand: 'da', seit: this.zeit });
        if (r.figur === 'ich') this.imp.melden(`Angekommen: ${nach.name}.`, 'info');
        continue;
      }
      if (r.zustand === 'faehrt') Object.assign(p, { x: this.zug.wagen[0].x, y: this.zug.wagen[0].y });
    }
  }

  _zugFahren({ nach }) {
    const ich = this.imp.ich;
    const von = ich && inStadt(ich) ? this.#haltBei(ich) : null;
    const ziel = this.#halt(nach);
    if (!ziel) return nein('Dorthin fährt kein Zug.');
    if (!von || ich.imFahrzeug || this.imp.fahren?.auto) return nein('Dafür musst du zu Fuß am Bahnhof sein.');
    if (von === ziel) return nein('Da bist du schon.');
    if (raumVon(mischung(this.imp.konto)) > REISEBUS.platz) return nein(`Im Zug fallen mehr als ${REISEBUS.platz} Ware auf.`);
    for (const r of this.reisen.values()) if (r.figur === 'ich' && r.zustand !== 'da') return nein('Du hast schon eine Fahrkarte.');
    if (!this.#kosten(FAHRKARTE, 'bar')) return nein(`Die Fahrkarte kostet ${dollar(FAHRKARTE)} in bar.`);
    this.reisen.set(`r${this.naechsteId++}`, { figur: 'ich', mittel: 'zug', zustand: 'wartet', fahrzeug: null, ziel: { x: ziel.x, y: ziel.y }, seit: this.zeit, von: von.id, nach: ziel.id });
    return ja(`Fahrkarte nach ${ziel.name} gekauft. Der nächste Zug nimmt dich mit, bleib in der Nähe.`);
  }

  // Fracht: Der Bootssteg wird am Hafenbahnhof verladen.
  #frachthalt(ort) { return this.#halt(ort === 'bootssteg' ? 'hafenhalt' : ort === 'umland' ? 'umlandhalt' : ort); }
  frachtpreis(menge) { return 60 + 2 * menge; }

  #frachtNeu(von, nach, mix) {
    const f = { id: `z${this.naechsteId++}`, von, nach, menge: 0, zustand: 'wartet', warnung: null };
    geben(f, mix, 'menge');
    this.fracht.push(f);
  }

  _zugFracht({ von, nach, menge, sorte }) {
    if (!FRACHTORTE.includes(von) || !FRACHTORTE.includes(nach) || von === nach) return nein('Der Güterzug fährt nur zwischen Bootssteg und Güterbahnhof.');
    if (!this.#lagerIds().length) return nein('Ohne eigenes Lager lohnt sich keine Fracht.');
    if (this.fracht.length >= 8) return nein('Mehr Wagen bekommst du nicht.');
    const mix = heraus(behaelter(this.mischungVon(von)), zahl(menge, 0, 1e6, 1e6), sorteOder(sorte), FRACHT_MAX);
    if (anzahl(mix) < 1) return nein('Dort liegt nichts zum Verladen.');
    const preis = this.frachtpreis(Math.ceil(raumVon(mix)));
    if (!this.#kosten(preis, 'bank')) return nein(`Dafür brauchst du ${dollar(preis)} auf der Bank.`);
    this.#frachtNeu(von, nach, this.#nimm(von, anzahl(mix), mix));
    return ja(`${wareText(mix)} für den nächsten Zug angemeldet.`);
  }

  _lademeisterSchmieren() {
    if (this.lademeisterBis > this.zeit) return nein('Der Lademeister ist schon bezahlt.');
    const preis = this.lademeisterpreis();
    if (!this.#kosten(preis, 'bar')) return nein(`Er will ${dollar(preis)} in bar.`);
    this.lademeisterBis = this.zeit + 600;
    const f = this.fracht.find((e) => e.zustand === 'pruefung');
    if (f) this.#frachtDa(f);
    return ja('Der Lademeister sieht eine Weile nicht so genau hin.');
  }

  lademeisterpreis() { return Math.round((250 * (1 + this.#hitze('industrie') / 50) * (this.fracht.some((e) => e.zustand === 'pruefung') ? 2.5 : 1)) / 10) * 10; }

  #frachtTakt(lage, dt) {
    for (const f of [...this.fracht]) {
      const nach = this.#frachthalt(f.nach);
      if (f.zustand === 'wartet' && lage.haelt === this.#frachthalt(f.von).id && this.#liegtVor(lage, nach)) f.zustand = 'faehrt';
      else if (f.zustand === 'faehrt' && lage.haelt === nach.id) this.#frachtAusladen(f);
      else if (f.zustand === 'pruefung' && (f.warnung -= dt) <= 0) this.#frachtGeprueft(f);
    }
    this.zugraubBis = lage.haelt === 'gueterbahnhof' ? this.zugraubBis : 0;       // je Halt nur ein Überfall
    this.#bahnraeuber(dt);
  }

  #frachtAusladen(f) {
    const chance = this.lademeisterBis > this.zeit || f.nach !== 'gueterbahnhof' ? 0
      : klemme(0.05 + this.#hitze('industrie') / 100 * 0.4 + zahl(this.imp.konto.fahndung, 0, 100, 0) / 100 * 0.1 + raumVon(mischung(f, 'menge')) / FRACHT_MAX * 0.05, 0, 0.6);
    if (this.imp.zufall() >= chance) {
      this.#frachtDa(f);
      return;
    }
    Object.assign(f, { zustand: 'pruefung', warnung: 6 });
    this.imp.melden(`Am Güterbahnhof wird stichprobenweise geprüft, auch dein Wagen mit ${wareText(mischung(f, 'menge'))} ist dran. Der Lademeister ließe noch mit sich reden.`, 'schlecht');
  }

  #frachtWeg(f) { this.fracht = this.fracht.filter((e) => e !== f); }

  #frachtDa(f) {
    this.#frachtWeg(f);
    this.bahnraubAb = Math.max(this.bahnraubAb, this.zeit + 25);
    this.#anBord(f.nach, mischung(f, 'menge'), true);
  }

  #frachtGeprueft(f) {
    this.bilanz.kontrollen++;
    const mix = mischung(f, 'menge');
    if (this.imp.zufall() >= Math.min(0.97, 0.75 * geruch(mix))) {
      this.#frachtDa(f);
      return;
    }
    this.#frachtWeg(f);
    this.bilanz.verloren += f.menge;
    this.bilanz.erwischt++;
    this.imp.hitzePlus?.('industrie', 6, 'Ware im Güterwagen');
    this.imp.fahndungPlus(4, 'Ware im Güterwagen');       // Fracht reist ohne Namen, deshalb wenig
    this.imp.melden(`${wareText(mix)} am Güterbahnhof beschlagnahmt. Auf dem Frachtbrief stand ein falscher Name.`, 'schlecht');
  }

  // Liegt Ware lange am Güterbahnhof, spricht sich das herum.
  #bahnraeuber(dt) {
    const ort = this.#halt('gueterbahnhof');
    const menge = this.vorrat('gueterbahnhof');
    if (this.bahnraub) {
      this.bahnraub.rest -= dt;
      if (this.bahnraub.rest > 0) return;
      const { bande } = this.bahnraub;
      this.bahnraub = null;
      this.bahnraubAb = this.zeit + 120;
      if (!menge) return;
      const wache = [...this.imp.figuren.values()].some((p) => p.besitzer === 'ich' && p.art === 'kaempfer' && p.leben > 0 && !p.imFahrzeug && inStadt(p) && abstand(p, ort) < 350);
      if (wache) {
        this.imp.melden('Deine Leute stehen am Güterbahnhof, die Räuber ziehen wieder ab.', 'gut');
        return;
      }
      const weg = this.#nimm('gueterbahnhof', Math.ceil(menge * 0.6));
      this.bilanz.verloren += anzahl(weg);
      this.bilanz.ueberfaelle++;
      this.imp.melden(`${RIVALEN[bande]} am Güterbahnhof ${wareText(weg)} mitgenommen.`, 'schlecht');
      return;
    }
    if (menge < 5 || this.zeit < this.bahnraubAb) return;
    const besitzer = this.imp.gebiete?.get('industrie')?.besitzer;
    const revier = typeof besitzer === 'string' && Object.hasOwn(RIVALEN, besitzer);
    if (this.imp.zufall() >= dt * (revier ? 1 / 120 : 1 / 400) * (0.5 + Math.min(1.5, menge / 100))) return;
    this.bahnraub = { bande: revier ? besitzer : 'docks', rest: 12 };
    this.imp.melden('Fremde schleichen um deine Ware am Güterbahnhof. Schick einen Kämpfer oder hol sie schnell weg.', 'schlecht');
  }

  _zugUeberfallen() {
    const { ich, konto } = this.imp;
    if (!this.#nah('gueterbahnhof')) return nein('Dafür musst du am Güterbahnhof stehen.');
    if (this.zug.haelt !== 'gueterbahnhof') return nein('Gerade steht kein Zug hier.');
    if (this.zugraubBis) return nein('Hier ist jetzt alles alarmiert.');
    if (!ich.waffe || ich.waffe === 'keine') return nein('Ohne Waffe lacht der Wachmann nur.');
    const n = Math.floor(Math.min(15 + this.imp.zufall() * 45, Math.max(0, zahl(this.imp.maxWare, 0, 1e6, 1e6) - raumVon(mischung(konto)))));
    if (n < 1) return nein('Mehr kannst du nicht tragen.');
    this.zugraubBis = 1;
    geben(konto, { schnee: n });
    this.imp.fahndungPlus(12, 'Überfall am Güterbahnhof');
    this.imp.hitzePlus?.('industrie', 12, 'Überfall am Güterbahnhof');
    this.einsatz(ich.x, ich.y, 2, 8);
    return ja(`${n} fremde Ware erbeutet. Der Wachmann telefoniert schon, verschwinde!`);
  }

  #moeglichBahnhof(id) {
    const halt = this.#frachthalt(id);
    if (!halt) return [];
    const wahl = [];
    const gesperrt = this.imp.ich && inStadt(this.imp.ich) && this.#haltBei(this.imp.ich) === halt ? undefined : 'Dafür musst du hingehen';
    for (const z of this.strecke.halte) if (id !== 'bootssteg' && z !== halt) wahl.push({ befehl: 'zugFahren', daten: { nach: z.id }, text: `Mit dem Zug: ${z.name}`, preis: FAHRKARTE, zahlart: 'bar', gesperrt });
    if (FRACHTORTE.includes(id) && this.vorrat(id)) {
      const da = this.mischungVon(id);
      for (const sorte of [null, ...einzeln(da)]) {
        const mix = heraus(behaelter(da), 1e6, sorte, FRACHT_MAX);
        const daten = { von: id, nach: FRACHTORTE.find((o) => o !== id), menge: anzahl(mix), ...(sorte && { sorte }) };
        wahl.push(this.#angebot('zugFracht', daten, `${wareText(mix)} mit dem Güterzug schicken`, this.frachtpreis(Math.ceil(raumVon(mix)))));
      }
    }
    if (id !== 'gueterbahnhof') return wahl;
    if (this.lademeisterBis <= this.zeit) wahl.push({ befehl: 'lademeisterSchmieren', daten: {}, text: 'Den Lademeister bezahlen', preis: this.lademeisterpreis(), zahlart: 'bar' });
    if (this.zug.haelt === id) wahl.push({ befehl: 'zugUeberfallen', daten: {}, text: 'Fremde Fracht rauben', gesperrt: this.#nah(id) ? undefined : 'Dafür musst du hingehen' });
    return wahl;
  }

  // ---------- Unfälle ----------

  #unfallPruefen(f, dt) {
    if (f.zustand === 'wartet') f.muede = Math.max(0, zahl(f.muede, 0, 100, 0) - dt);
    if (f.art === 'bus' || f.gefahr === 'kontrolle' && f.zustand !== 'flucht' || !['faehrt', 'flucht'].includes(f.zustand)) return;
    const zeit = this.imp.konto.tageszeit;
    const { chance, gruende } = unfallChance({
      strasse: f.strasse, nacht: this.imp.nacht ?? (zeit < 0.22 || zeit > 0.85), muede: f.muede, zustand: f.wagenzustand,
      koennen: f.reise ? this.#reisender(f)?.werte?.tempo : f.fahrer?.koennen, verfolgt: f.zustand === 'flucht',
    });
    if (this.imp.zufall() < chance * f.tempo * dt / UNFALLSTRECKE) this.#unfall(f, gruende);
  }

  #unfall(f, gruende) {
    const jaeger = this.#jaeger(f);
    if (jaeger && staatlich(jaeger)) this.#abziehen(jaeger);
    const p = f.reise ? this.#reisender(f) : null;
    const fahrer = p ? { loyal: zahl(p.werte?.loyalitaet, 1, 5, 3), mut: zahl(p.werte?.kampf, 1, 5, 2) } : f.fahrer;
    Object.assign(f, { unfall: true, zustand: 'unfall', gefahr: null, warnung: null, sperre: null, tempo: 0, wagenzustand: 15 });
    if (f.reise) this.reisen.get(f.reise).zustand = 'unfall';
    const u = this.#unfallAnlegen(f.id, f, { fahrzeug: f.id, gruende, bekannt: fahrer.loyal >= 2, verhalten: null, entscheidet: this.zeit + 7 });
    Object.defineProperty(u, 'fahrer', { value: { ...fahrer, name: p?.name ?? 'Dein Fahrer' }, writable: true, enumerable: false });
    if (jaeger) u.rest = 5;
    if (u.bekannt) this.imp.melden(`${u.fahrer.name} ruft an: Unfall mit dem ${wagenart(f).name} (${this.#viertelname(f)})! Grund: ${gruende.join(', ')}.${f.ladung ? ` ${f.ladung} Ware im Wagen, die Polizei ist sicher bald da.` : ''}`, 'schlecht');
    const bande = this.imp.gebiete?.get(f.viertel)?.besitzer;
    const revier = typeof bande === 'string' && Object.hasOwn(RIVALEN, bande);
    if (f.ladung >= 5 && this.imp.zufall() < (revier ? 0.35 : 0.08)) u.raeuber = revier ? bande : 'docks';
  }

  #unfallAnlegen(id, p, mehr) {
    const u = { id, x: p.x, y: p.y, rest: 15 + this.imp.zufall() * 25, phase: 'offen', seit: this.zeit, unterwegs: false, ...mehr };
    this.unfaelle.set(id, u);
    this.imp.effekt?.({ typ: 'unfall', x: p.x, y: p.y });
    return u;
  }

  #viertelname(p) { return viertelBei(KARTE, p.x, p.y)?.name ?? 'Umland'; }

  // Unfall des Spielerautos (fahren.js): Stau, Gaffer und Streife von hier, die Folgen regelt fahren.unfallAufnahme.
  unfallMelden({ x, y, auto } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || typeof auto?.id !== 'string') return null;
    const id = `auto:${auto.id}`;
    const u = this.unfaelle.get(id) ?? this.#unfallAnlegen(id, { x, y }, { auto: auto.id, bekannt: true });
    return { rest: u.rest };
  }

  unfallVorbei(autoId) {
    const u = this.unfaelle.get(`auto:${autoId}`);
    if (u) this.#unfallLoesen(u);
    return !!u;
  }

  #unfallLoesen(u) {
    this.unfaelle.delete(u.id);
    this.#streifeEntlassen(u);
  }

  #streifeEntlassen(u) { for (const s of this.fahrzeuge.values()) if (s.einsatz?.unfall === u.id && s.zustand === 'kontrolle') this.#einsatzVorbei(s); }

  #unfallTakt(dt) {
    this.#versteckeTakt();
    for (const u of [...this.unfaelle.values()]) {
      const f = u.fahrzeug ? this.fahrzeuge.get(u.fahrzeug) : null;
      if (u.fahrzeug && !f) {
        this.#unfallLoesen(u);
        continue;
      }
      if (f && !u.bekannt && this.#gesehen(u)) {
        u.bekannt = true;
        this.imp.melden(`Dein ${wagenart(f).name} steht verunglückt am Straßenrand (${this.#viertelname(u)}). Angerufen hat niemand.`, 'schlecht');
      }
      if (u.phase === 'offen') this.#unfallOffen(u, f, dt);
      else if (u.phase === 'aufnahme' && f) {
        f.warnung = Math.max(0, f.warnung - dt);
        if (!f.warnung) this.#unfallErgebnis(u, f);
      } else if (this.zeit > u.bis) {
        if (f) this.#wagenWeg(f, u);
        this.#unfallLoesen(u);
      }
    }
  }

  #versteckeTakt() {
    for (const [id, v] of this.verstecke) {
      if (v.nach && this.zeit > v.ab) {
        const mix = heraus(v, v.ware, null, this.eigener(v.nach) ? this.#raum(v.nach) : 0);
        if (anzahl(mix)) {
          this.#lege(v.nach, mix);
          this.imp.melden(`Dein Fahrer ist zu Fuß angekommen und bringt ${wareText(mix)} mit: ${this.name(v.nach)}.`, 'gut');
        }
        v.nach = null;
      }
      if (v.ware > 0 && this.zeit <= v.bis) continue;
      this.bilanz.verloren += v.ware;
      this.verstecke.delete(id);
    }
  }

  #gesehen(p) {
    if (this.imp.ich && inStadt(this.imp.ich) && abstand(this.imp.ich, p) < 640) return true;
    for (const e of this.imp.figuren.values()) if (e.besitzer === 'ich' && e.leben > 0 && !e.imFahrzeug && inStadt(e) && abstand(e, p) < 480) return true;
    return false;
  }

  #unfallOffen(u, f, dt) {
    u.rest = Math.max(0, u.rest - dt);
    if (!u.unterwegs) {
      const s = u.rest < 3 + Math.min(...[this.#freieStreifen(u)[0], this.#naechsteWache(u)].filter(Boolean).map((a) => abstand(a, u))) / 150 ? this.#naechsteStreife(u) : null;
      if (s) u.unterwegs = this.#zumEinsatz(s, { x: u.x, y: u.y, unfall: u.id, gemeldet: true });
    } else if (![...this.fahrzeuge.values()].some((s) => s.einsatz?.unfall === u.id)) u.unterwegs = false;
    if (this.zeit - u.seit > 180) {
      this.#unfallFertig(u);
      return;
    }
    if (!f) return;
    if (u.raeuber && this.zeit - u.seit > 4 && !f.gefahr) {
      this.#raeuberSchicken(f, u.raeuber);
      u.raeuber = null;
    }
    if (u.fahrer && !u.verhalten && this.zeit >= u.entscheidet) this.#verhalten(u, f, f.ladung ? this.#eigenerKopf(u.fahrer) : 'warten');
    if (u.verstecktAb && this.zeit >= u.verstecktAb) {
      u.verstecktAb = null;
      this.#verstecken(f, u, Infinity, null);
    }
  }

  // Greift niemand ein, entscheidet der Charakter.
  #eigenerKopf({ loyal, mut }) {
    if (loyal < 1.8) return 'reden';
    if (mut < 1.8) return 'liegenlassen';
    if (loyal >= 3.3) return mut >= 3 ? 'verstecken' : 'fliehen';
    return 'warten';
  }

  #verhalten(u, f, art) {
    u.verhalten = art;
    u.verstecktAb = art === 'verstecken' ? this.zeit + 8 : null;
    if (art !== 'fliehen' && art !== 'liegenlassen') return;
    if (f.reise) {
      // Die Figur geht zu Fuß weiter. Liegengelassene Ware gehört ab jetzt dem Wagen.
      const mix = art === 'liegenlassen' ? this.#entlade(f, f.ladung) : leer();
      this.bilanz.rein += anzahl(mix);
      this.#zuFussWeiter(f);
      geben(f, mix, 'ladung');
    } else if (art === 'fliehen') this.#verstecken(f, u, 20, f.auftrag?.nach ?? this.#lagerIds()[0] ?? null);
    u.fahrer = null;
  }

  #zuFussWeiter(f) {
    const p = this.#reisender(f);
    this.reisen.delete(f.reise);
    f.reise = null;
    f.ladung = 0;
    delete f.ladungSorten;
    if (p) p.imFahrzeug = null;
  }

  #verstecken(f, u, raum, nach) {
    const mix = this.#entlade(f, f.ladung, null, raum);
    if (!anzahl(mix)) return;
    if (f.reise) this.bilanz.rein += anzahl(mix);
    const id = `w${this.naechsteId++}`;
    const daneben = () => Math.round((this.imp.zufall() - 0.5) * 160);
    const v = { x: Math.round(u.x) + daneben(), y: Math.round(u.y) + daneben(), ware: 0, bis: this.zeit + 600, nach, ab: this.zeit + 45 };
    geben(v, mix);
    this.verstecke.set(id, v);
    if (nach) return;
    u.versteck = id;
    if (u.bekannt) this.imp.melden(`${u.fahrer?.name ?? 'Dein Fahrer'} hat ${wareText(mix)} in der Nähe des Unfalls versteckt. Hol sie, bevor es jemand anders tut.`, 'info');
  }

  #polizeiAmUnfall(s, u) {
    s.zustand = 'kontrolle';
    if (u.auto) {
      Object.assign(u, { phase: 'fertig', bis: this.zeit + 12 });
      this.imp.fahren?.unfallAufnahme?.(u.auto, s);
      return;
    }
    u.phase = 'aufnahme';
    Object.assign(this.fahrzeuge.get(u.fahrzeug), { gefahr: 'kontrolle', warnung: 5 });
    if (u.bekannt) this.imp.melden(`Die Polizei nimmt den Unfall auf (${this.#viertelname(u)}).`, 'schlecht');
  }

  #unfallErgebnis(u, f) {
    const da = !!u.fahrer;
    const v = this.verstecke.get(u.versteck);
    if (v && this.imp.zufall() < 0.25 * geruch(mischung(v))) {
      this.bilanz.verloren += v.ware;
      this.verstecke.delete(u.versteck);
      this.imp.fahndungPlus(2, 'versteckte Ware gefunden');
    }
    // Wer redet, sagt auch, wo es liegt. Sonst zählt, wie leicht man es findet.
    if (f.ladung && this.imp.zufall() < (da && u.verhalten === 'reden' ? 1 : (da ? 0.85 : 1) * geruch(mischung(f, 'ladung')))) {
      const weg = wareText(this.#verliere(f));
      const nennt = da && (u.verhalten === 'reden' || this.imp.zufall() < klemme((3.6 - u.fahrer.loyal) / 2.6, 0, 0.9));
      this.bilanz.erwischt++;
      this.imp.hitzePlus?.(f.viertel, 8, 'Ware im Unfallwagen');
      this.imp.fahndungPlus(3 + (nennt ? 10 : 0) + (f.papiere ? 5 : 0), 'Ware im Unfallwagen');
      this.imp.melden([`Im Unfallwagen lagen ${weg}, jetzt liegen sie bei der Polizei.`, da ? `${u.fahrer.name}: festgenommen${nennt ? ' und hat geredet' : ', schweigt aber'}.` : '', f.papiere ? 'Der Wagen ist auf dich angemeldet.' : 'Papiere gab es keine.'].filter(Boolean).join(' '), 'schlecht');
      if (f.reise) this.#festnahme(f, 'Ware im Unfallwagen');
      else if (da) f.fahrer = { koennen: 2, loyal: 3, mut: 2.5 };      // ein Neuer übernimmt
      u.fahrer = null;
    } else if (u.bekannt) this.imp.melden('Der Unfall ist aufgenommen, in den Laderaum hat niemand gesehen.', 'gut');
    this.#unfallFertig(u);
  }

  #unfallFertig(u) {
    const f = this.fahrzeuge.get(u.fahrzeug);
    Object.assign(u, { phase: 'fertig', bis: this.zeit + 120 });
    this.#streifeEntlassen(u);
    if (!f) return;
    f.gefahr = null;
    f.warnung = null;
    if (f.reise) this.#zuFussWeiter(f);
    if (!FAHRZEUGE[f.art]) {
      this.#wagenWeg(f, u);
      this.#unfallLoesen(u);
    } else if (u.bekannt) this.imp.melden(`Dein ${wagenart(f).name} muss abgeschleppt werden (${dollar(this.#abschlepppreis(f))}), sonst ist er weg.`, 'info');
  }

  #wagenWeg(f, u) {
    this.#autoZurueck(f.auto, f);
    const weg = this.#verliere(f);
    if (f.wache) this.#aussteigen(f);
    this.fahrzeuge.delete(f.id);
    if (FAHRZEUGE[f.art] && u.bekannt) this.imp.melden(`Der ${FAHRZEUGE[f.art].name} wurde weggeräumt${anzahl(weg) ? `, mit ${wareText(weg)}` : ''}.`, 'schlecht');
  }

  #abschlepppreis(f) { return Math.round((200 + FAHRZEUGE[f.art].preis * 0.12) / 10) * 10; }

  _abschleppen({ fahrzeug }) {
    const f = this.#laster(fahrzeug);
    const u = f && this.unfaelle.get(f.id);
    if (!u) return nein('Hier ist nichts abzuschleppen.');
    if (u.phase !== 'fertig') return nein('Erst muss der Unfall aufgenommen sein.');
    const preis = this.#abschlepppreis(f);
    if (!this.#kosten(preis, 'bank')) return nein(`Dafür brauchst du ${dollar(preis)} auf der Bank.`);
    this.#unfallLoesen(u);
    Object.assign(f, { unfall: false, wagenzustand: 100, muede: 0, zustand: 'wartet' });
    const a = f.auftrag;
    if (!a || (a.phase === 'bringen' && !f.ladung) || !this.#schicken(f, a.phase === 'holen' ? a.von : a.nach)) this.#frei(f);
    return ja('Repariert, der Wagen fährt wieder.');
  }

  _unfallAnweisung({ fahrzeug, art }) {
    const f = this.#wagen(fahrzeug);
    const u = f && this.unfaelle.get(f.id);
    if (!u?.bekannt) return nein('Von einem Unfall weißt du nichts.');
    if (typeof art !== 'string' || !Object.hasOwn(VERHALTEN, art)) return nein('Das versteht er nicht.');
    if (u.phase !== 'offen') return nein('Zu spät, die Polizei ist schon da.');
    if (!u.fahrer) return nein('Am Wagen ist niemand mehr.');
    if (u.fahrer.loyal < 1.8) return nein(`${u.fahrer.name} legt einfach auf.`);
    this.#verhalten(u, f, art);
    return ja({ warten: 'Verstanden: ruhig bleiben und warten.', fliehen: 'Verstanden: mitnehmen, was geht, und weg.', verstecken: 'Verstanden: schnell ein Versteck suchen.', liegenlassen: 'Verstanden: alles stehen lassen und verschwinden.' }[art]);
  }

  // ---------- Überfälle ----------

  #ueberfallPruefen(f) {
    if (f.viertel === f.geprueft) return;
    f.geprueft = f.viertel;
    if (f.ladung < 10 || f.zustand !== 'faehrt' || f.gefahr || this.zeit < this.ueberfallAb || laenge(f.route) < 800) return;
    const bande = this.imp.gebiete?.get(f.viertel)?.besitzer;
    if (typeof bande !== 'string' || !Object.hasOwn(RIVALEN, bande)) return;
    if (f.art === 'bus' || this.imp.zufall() > (0.1 + 0.15 * f.ladung / 100) * (bande === 'docks' ? 2 : 1)) return;
    this.#raeuberSchicken(f, bande);
  }

  #raeuberSchicken(f, bande) {
    const start = this.verkehrsknoten.filter((k) => abstand(k, f) > 260 && abstand(k, f) < 560);
    if (!start.length) return;
    this.ueberfallAb = this.zeit + 120;
    this.#neu('auto', this.#eins(start), { besitzer: bande, zustand: 'faehrt', jagt: f.id, planen: 0, dauer: 0, dran: 0 });
    f.gefahr = 'ueberfall';
    f.warnung = 5;
    if (!f.unfall) this.imp.melden(`${RIVALEN[bande]} es auf deinen ${wagenart(f).name} abgesehen!`, 'schlecht');
  }

  #raeuberTakt(r, dt) {
    const f = this.fahrzeuge.get(r.jagt);
    const wegfahren = () => Object.assign(r, { jagt: null, zustand: 'faehrt', besitzer: null, route: [] });
    if (!f || f.gefahr !== 'ueberfall') {
      wegfahren();
      return;
    }
    r.dauer += dt;
    if (f.warnung !== null) f.warnung = f.warnung - dt > 0 ? f.warnung - dt : null;
    let polizeiNah = false;
    for (const s of this.fahrzeuge.values()) if (staatlich(s) && abstand(s, r) < SICHT) polizeiNah = true;
    if (polizeiNah || r.dauer > 30 || !f.ladung || (r.dauer > 6 && abstand(r, f) > 900)) {
      this.#entkommen(f, f.unfall ? null : polizeiNah ? 'Eine Streife in der Nähe: Die Räuber drehen ab.' : f.ladung ? 'Die Räuber geben auf.' : 'Pech für die Räuber: Der Laster ist schon leer.');
      wegfahren();
      return;
    }
    this.#folgen(r, f, 185, dt, 60);
    r.dran = f.warnung === null && abstand(r, f) < 85 ? r.dran + dt : 0;
    if (r.dran < 0.8) return;
    const wache = f.wache && this.imp.figuren.get(f.wache);
    const waffe = { messer: 0.1, pistole: 0.25, mp: 0.4 }[wache?.waffe] ?? 0;
    if (wache && this.imp.zufall() < 0.3 + waffe + 0.07 * zahl(wache.werte?.kampf, 1, 5, 1)) {
      this.imp.melden(`${wache.name ?? 'Deine Wache'} hat die Räuber vertrieben.`, 'gut');
    } else {
      this.bilanz.ueberfaelle++;
      const weg = wareText(this.#verliere(f, f.unfall ? 1 : 0.6));
      if (!f.unfall) this.imp.melden(`Überfall! ${weg} geraubt.`, 'schlecht');
      else if (this.unfaelle.get(f.id)?.bekannt) this.imp.melden(`Jemand war vor der Polizei da und hat ${weg} aus dem Unfallwagen geholt.`, 'schlecht');
    }
    this.#entkommen(f);
    wegfahren();
  }

  #ueberfallVorbei(f) {
    if (f.gefahr !== 'ueberfall') return;
    f.gefahr = null;
    f.warnung = null;
  }

  // ---------- Verkehr ----------

  #deckung(f) {
    let andere = 0;
    for (const o of this.fahrzeuge.values()) if ((o.art === 'bus' || o.art === 'auto') && !o.jagt && abstand(o, f) < 220) andere += o.art === 'bus' ? 2 : 1;
    return 1 - Math.min(0.32, andere * 0.08);
  }

  #zivilTakt(f, dt) {
    if (f.zustand === 'kontrolle') return;
    if (f.holt || f.reise) {
      if (f.zustand === 'faehrt' && this.#fahre(f, TEMPO.bus, dt)) this.#busHaelt(f);
      return;
    }
    if (f.zustand === 'wartet') {
      f.timer -= dt;
      if (f.timer <= 0) f.zustand = 'faehrt';
      return;
    }
    if (f.route.length && !this.#fahre(f, TEMPO[f.art], dt)) return;
    if (f.art !== 'bus') {
      const auge = this.#augen().sort((a, b) => abstand(a, f) - abstand(b, f))[0];
      const ziele = this.zielknoten.filter((k) => abstand(k, auge) < UMKREIS);
      this.#planenKnoten(f, this.#eins(ziele.length ? ziele : this.zielknoten));
      return;
    }
    // Der Bus hält und fährt dann zur nächsten Haltestelle seiner Linie
    const linie = this.#buslinie();
    if (!linie.length) return;
    let i = linie.findIndex((h) => h.id === f.halt);
    if (i < 0) i = linie.reduce((b, h, k) => (abstand(h, f) < abstand(linie[b], f) ? k : b), 0);
    const naechste = linie[(i + 1) % linie.length];
    f.halt = naechste.id;
    this.#planen(f, naechste.spur);
    f.zustand = 'wartet';
    f.timer = 4;
  }

  // Alle Haltestellen der Viertel mit Straßenstufe 2, als Rundkurs von einer zur nächsten. Hat ein Viertel nur eine, fährt der Bus auch zum Nachbarn.
  #buslinie() {
    const viertel = [...this.strassen].filter(([, stufe]) => stufe >= 2).map(([id]) => id);
    const schluessel = viertel.join();
    if (this.linie?.schluessel === schluessel) return this.linie.halte;
    const alle = this.netz.haltestellen ?? [];
    let offen = alle.filter((h) => viertel.includes(h.viertel));
    if (offen.length && offen.length < 3) offen = [...alle].sort((a, b) => abstand(a, offen[0]) - abstand(b, offen[0])).slice(0, 4);
    const halte = offen.splice(0, 1);
    while (offen.length) {
      offen.sort((a, b) => abstand(a, halte.at(-1)) - abstand(b, halte.at(-1)));
      halte.push(offen.shift());
    }
    this.linie = { schluessel, halte };
    return halte;
  }

  #haltestelle(p) { return (this.netz.haltestellen ?? []).filter((h) => abstand(h, p) < ZUR_HALTESTELLE).sort((a, b) => abstand(a, p) - abstand(b, p))[0] ?? null; }

  #verkehr(anfang) {
    const anzahl = { eigene: 0, streife: 0, militaer: 0, bus: 0, auto: 0 };
    for (const f of this.fahrzeuge.values()) anzahl[f.art !== 'bus' && wagenart(f) ? 'eigene' : f.art]++;
    let heiss = 0;
    const besetzt = [];
    let busse = 0;
    for (const [id, stufe] of this.strassen) {
      const macht = this.#einsatzstufe(id);
      if (macht >= 1 || this.#hitze(id) > 40) heiss++;
      if (macht >= 4) besetzt.push(id);
      if (stufe >= 2 && busse < 2) busse++;
    }
    const soll = { streife: this.wachen.length + (this.imp.konto.fahndung > 50 ? 1 : 0) + Math.min(3, heiss), militaer: Math.min(4, besetzt.length * 2), bus: busse };
    soll.auto = klemme(MAX_FAHRZEUGE - anzahl.eigene - soll.streife - soll.militaer - busse, 0, 6);
    if (anzahl.bus < soll.bus) this.#auftauchen('bus', anfang);
    if (anzahl.auto < soll.auto) for (let i = anfang ? anzahl.auto : soll.auto - 1; i < soll.auto; i++) this.#auftauchen('auto', anfang);
    for (let i = anzahl.streife; i < soll.streife; i++) {
      this.#streifeAus(this.#wacheMitBedarf(), anfang ? i * 3 : 0);
      if (!anfang) break;
    }
    const truppe = [...this.fahrzeuge.values()].filter((f) => f.art === 'militaer');
    truppe.forEach((f, i) => { if (besetzt.length && !besetzt.includes(f.revier)) Object.assign(f, { revier: besetzt[i % besetzt.length], runde: null }); });
    if (truppe.length < soll.militaer) {
      const revier = besetzt.reduce((a, b) => (truppe.filter((f) => f.revier === b).length < truppe.filter((f) => f.revier === a).length ? b : a));
      this.#neu('militaer', this.#strasse(this.netz.orte.kaserne), { besitzer: 'militaer', timer: 0, schritt: 0, revier });
    }
    if (anfang) return;
    // Autos fahren nur dort, wo es jemand merkt: um den Spieler und seine Laster. Wer zu weit weg ist, taucht dort wieder auf.
    const augen = this.#augen();
    for (const f of this.fahrzeuge.values()) {
      if (f.art !== 'auto' || wagenart(f) || f.jagt || augen.some((a) => abstand(a, f) < UMKREIS * 1.3)) continue;
      this.fahrzeuge.delete(f.id);
      break;
    }
    // Überzählige verschwinden nur dort, wo der Spieler nicht hinsieht.
    for (const f of this.fahrzeuge.values()) {
      if (wagenart(f) || anzahl[f.art] <= soll[f.art]) continue;
      if (f.holt || f.jagt || f.eile || f.einsatz || f.gesteuert || (this.imp.ich && abstand(f, this.imp.ich) < 900)) continue;
      this.fahrzeuge.delete(f.id);
      return;
    }
  }

  #augen() {
    const l = this.#eigene().filter((f) => f.route.length);
    if (this.imp.ich && inStadt(this.imp.ich)) l.push(this.imp.ich);
    return l.length ? l : [this.netz.orte.versteck];
  }

  // Wo gerade am meisten fehlt: jede Wache einen Wagen, der Rest dorthin, wo es heiß ist
  #wacheMitBedarf() {
    const streifen = [...this.fahrzeuge.values()].filter((f) => f.art === 'streife');
    const leer = this.wachen.find((w) => !streifen.some((s) => s.heimat === w.id));
    if (leer) return leer;
    let heiss = null;
    for (const v of this.netz.viertel) if (this.strassen.has(v.id) && (!heiss || this.#hitze(v.id) > this.#hitze(heiss.id))) heiss = v;
    return this.#naechsteWache(this.#hitze(heiss.id) ? { x: heiss.x + heiss.b / 2, y: heiss.y + heiss.h / 2 } : this.#augen()[0]);
  }

  #naechsteWache(p) { return this.wachen.reduce((a, b) => (abstand(b, p) < abstand(a, p) ? b : a)); }
  #streifeAus(wache, timer = 0) { return this.#neu('streife', this.#strasse(wache), { besitzer: 'polizei', timer, schritt: 0, heimat: wache.id }); }

  #auftauchen(art, ueberall) {
    const auge = art === 'auto' ? this.#eins(this.#augen()) : null;
    const wo = art === 'bus' ? this.#buslinie().map((h) => h.spur) : this.zielknoten;
    const frei = wo.filter((k) => {
      if (auge && abstand(k, auge) > UMKREIS) return false;
      if (!ueberall && this.imp.ich && abstand(k, this.imp.ich) < 900) return false;
      for (const f of this.fahrzeuge.values()) if (Math.hypot(f.mx - k.x, f.my - k.y) < 200) return false;
      return true;
    });
    if (!frei.length) return;
    const k = this.#eins(frei);
    this.#neu(art, k, { zustand: 'faehrt', knoten: k });
  }

  #eins(l) { return l[Math.min(l.length - 1, Math.floor(this.imp.zufall() * l.length))]; }
  #strasse(p) { return strassenpunkt(KARTE, p.x, p.y); }

  // Die Suche ist teuer und das Netz fest, deshalb je Kästchen von 24 px nur einmal
  #strassenart(x, y) {
    const k = Math.round(x / 24) * 1000 + Math.round(y / 24);
    if (!ARTEN.has(k)) ARTEN.set(k, strassenpunkt(KARTE, x, y)?.art);
    return ARTEN.get(k);
  }

  #lagerIds() {
    const ids = [];
    for (const [id, bau] of this.imp.bauten ?? []) if (this.eigener(id) && !['landebahn', 'labor'].includes(bau.art)) ids.push(id);
    return ids;
  }

  #jaeger(f) {
    for (const o of this.fahrzeuge.values()) if (o.jagt === f.id) return o;
    return null;
  }

  #eigene() { return [...this.fahrzeuge.values()].filter((f) => FAHRZEUGE[f.art]); }
  // Holen und Abladen geht an Ankunftsorten und in eigenen Gebäuden.
  #istQuelle(ort) { return this.#istHeim(ort) || ANKUNFTSORTE.includes(ort) || !!this.eigener(ort); }

  // ---------- Befehle ----------

  befehl(typ, daten) {
    if (typeof typ !== 'string' || !Object.hasOwn(BEFEHLE, typ)) return null;
    return this[BEFEHLE[typ]](objekt(daten));
  }

  #laster(id) {
    const f = typeof id === 'string' ? this.fahrzeuge.get(id) : null;
    return f && FAHRZEUGE[f.art] ? f : null;
  }

  // Laster, Unfallwagen oder Wagen, in dem gerade jemand von dir sitzt
  #wagen(id) {
    const f = typeof id === 'string' ? this.fahrzeuge.get(id) : null;
    return f && wagenart(f) ? f : null;
  }

  // Wohin der Wagen gerade will
  #zielpunkt(f) {
    if (f.reise) return this.reisen.get(f.reise)?.ziel ?? null;
    return f.auftrag ? this.#punkt(f.auftrag.phase === 'holen' ? f.auftrag.von : f.auftrag.nach) : null;
  }

  #punkte(l, mitRadius) {
    return liste(l).slice(0, 6).map((p) => {
      const ort = this.#punkt(p) ?? objekt(p);
      if (!Number.isFinite(ort.x) || !Number.isFinite(ort.y)) return null;
      return mitRadius ? { x: ort.x, y: ort.y, radius: zahl(ort.radius, 20, 600, SICHT) } : { x: ort.x, y: ort.y };
    }).filter(Boolean);
  }

  _lasterKaufen({ stufe, ohnePapiere }) {
    const art = Object.keys(FAHRZEUGE).find((a) => FAHRZEUGE[a].stufe === stufe);
    if (!art) return nein('Diesen Wagen gibt es nicht.');
    const heimat = this.#lagerIds()[0];
    if (!heimat) return nein('Kauf zuerst ein Lager, sonst weiß der Laster nicht, wohin.');
    if (this.#eigene().length >= this.maxLaster()) return nein(`Mehr als ${this.maxLaster()} Laster schaffen die Straßen nicht. Bau sie aus.`);
    const d = FAHRZEUGE[art];
    const papiere = ohnePapiere !== true;       // ohne Papiere: teurer, bar, führt nach einem Unfall nicht zum Besitzer
    const preis = papiere ? d.preis : d.preis * 1.5;
    if (!this.imp.zahlen(preis, papiere ? 'bank' : 'bar')) return nein(`Dafür brauchst du ${dollar(preis)} ${papiere ? 'auf der Bank' : 'in bar'}.`);
    // kommt vom Autohaus und rollt auf den Parkplatz vor dem Lager
    const f = this.#neu(art, this.#strasse(this.netz.orte.autohaus ?? this.#punkt(heimat)), { besitzer: 'ich', papiere });
    if (this.#planen(f, this.#punkt(heimat))) f.zustand = 'faehrt';
    this.imp.zaehlen('laster', 1);
    return ja(`${d.name} gekauft, er fährt los: ${this.name(heimat)}.`, { fahrzeug: f.id });
  }

  _lasterVerkaufen({ fahrzeug }) {
    const f = this.#laster(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (f.ladung || f.gefahr || f.zustand !== 'wartet') return nein('Der Laster muss leer sein und stehen.');
    if (f.wache) this.#aussteigen(f);
    this.fahrzeuge.delete(f.id);
    const erloes = FAHRZEUGE[f.art].preis / 2;
    this.imp.gutschreiben(erloes, 'bank');
    return ja(`Verkauft für ${dollar(erloes)}.`);
  }

  // `sorte`: nur diese holen; mit voller Ladefläche: nur diese abladen, der Rest bleibt im Wagen.
  // `immer`: die Strecke bleibt, der Laster fährt sie von allein, bis man sie ändert.
  _fahren({ fahrzeug, von, nach, ladung, sorte, immer, fest }) {
    const f = this.#laster(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (f.gefahr || f.unfall || f.zustand === 'laedt') return nein('Das geht gerade nicht.');
    if (!this.#istZiel(nach)) return nein(LOKALE.has(nach) ? 'Mit diesem Wirt gibt es keine Absprache.' : 'Dort kann man nichts abladen.');
    sorte = sorteOder(sorte);
    if (immer === true && (!this.#istQuelle(von) || von === nach)) return nein('Für eine feste Route braucht es zwei verschiedene Halte.');
    const wunsch = this.#wunsch(nach);
    if (sorte && wunsch && sorte !== wunsch) return nein(`${this.name(nach)} will nur ${SORTEN[wunsch].name}.`);
    if (fest !== true) f.pendelt = immer === true ? { von, nach, sorte, seit: 60 } : null;
    if (immer === true && !f.ladung && this.vorrat(von, sorte ?? wunsch) < 1) {
      this.#frei(f);
      this.#schicken(f, von);      // schon mal hinfahren und dort warten
      return ja(`Feste Route steht. Sobald Ware da ist, geht es los: ${this.name(von)}.`);
    }
    if (f.ladung || von === undefined || von === null) {
      if (sorte && f.ladung && mischung(f, 'ladung')[sorte] < 1) return nein(`Im Laster ist kein ${SORTEN[sorte].name}.`);
      f.auftrag = { von: this.#istQuelle(von) ? von : nach, nach, menge: 0, phase: 'bringen', ueber: [], plan: null, sorte };
      if (this.#schicken(f, nach)) return ja(`Unterwegs: ${this.name(nach)}.`);
      this.#frei(f);
      return nein('Dorthin führt keine Straße.');
    }
    if (!this.#istQuelle(von) || von === nach) return nein('Von dort kann man nichts holen.');
    const menge = Math.floor(zahl(ladung, 1, 1e6, 1e6));
    return this.#auftragGeben(f, von, nach, menge, [], null, sorte) ? ja(`Holt ${sorte ? SORTEN[sorte].name : 'Ware'}: ${this.name(von)}, dann ${this.name(nach)}.`) : nein('Dorthin führt keine Straße.');
  }

  /** Die feste Route vergessen. Was unterwegs ist, wird noch hingebracht. */
  _routeBeenden({ fahrzeug }) {
    const f = this.#laster(fahrzeug);
    if (!f?.pendelt) return nein('Dieser Laster hat keine feste Route.');
    f.pendelt = null;
    return ja('Feste Route beendet.');
  }

  _umleiten({ fahrzeug, nach, ueber, meiden, sorte }) {
    const f = this.#wagen(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (f.reise && f.art !== 'bus' && ['faehrt', 'flucht'].includes(f.zustand)) {
      const zonen = meiden === true ? this.#bekannteGefahren() : this.#punkte(meiden, true);
      return this.#planen(f, this.#zielpunkt(f), this.#punkte(ueber, false), zonen) ? ja('Neue Route.') : nein('Kein Weg führt daran vorbei.');
    }
    if (!f.auftrag) return nein('Der Laster hat gerade kein Ziel.');
    if (['kontrolle', 'laedt', 'unfall'].includes(f.zustand)) return nein('Das geht gerade nicht.');
    nach = nach ?? null;
    if (nach !== null && !this.#istZiel(nach)) return nein('Dort kann man nichts abladen.');
    const holt = f.auftrag.phase === 'holen';
    if (!holt && istSorte(sorte) && mischung(f, 'ladung')[sorte] < 1) return nein(`Im Laster ist kein ${SORTEN[sorte].name}.`);
    // meiden: true heißt: um alles herum, was man gerade an Streifen und Sperren kennt
    const punkte = meiden === true ? this.#bekannteGefahren() : this.#punkte(meiden, true);
    const ort = holt ? f.auftrag.von : nach ?? f.auftrag.nach;
    if (!this.#schicken(f, ort, this.#punkte(ueber, false), punkte)) return nein(punkte.length ? 'Kein Weg führt daran vorbei.' : 'Dorthin führt keine Straße.');
    if (holt && nach) f.auftrag.nach = nach;
    if (istSorte(sorte)) f.auftrag.sorte = sorte;
    if (f.ladung) this.imp.zaehlen('umgeleitet', 1);
    return ja(`Neue Route: ${this.name(f.auftrag.nach)}.`);
  }

  #bekannteGefahren() {
    const punkte = this.bekannteSperren.map((s) => ({ x: s.x, y: s.y, radius: 90 }));
    for (const s of this.fahrzeuge.values()) {
      if (!staatlich(s) || !s.gesichtet) continue;
      punkte.push({ x: s.mx, y: s.my, radius: SICHT });
      if (s.tempo > 1) punkte.push({ x: s.mx + s.zx * 260, y: s.my + s.zy * 260, radius: SICHT * 0.7 });
    }
    return punkte;
  }

  _anhalten({ fahrzeug }) {
    const f = this.#wagen(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (f.zustand !== 'faehrt' || f.art === 'bus') return nein('Der Laster fährt gerade nicht.');
    f.zustand = 'wartet';
    f.grund = 'befehl';
    return ja('Der Laster hält am Straßenrand.');
  }

  _weiterfahren({ fahrzeug }) {
    const f = this.#wagen(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (f.zustand !== 'wartet' || !(f.auftrag || (f.reise && f.route.length))) return nein('Der Laster hat kein Ziel.');
    if (f.grund === 'voll') return nein('Das Ziel ist voll. Wähl ein anderes.');
    f.zustand = 'faehrt';
    f.grund = null;
    return ja('Der Laster fährt weiter.');
  }

  _abwerfen({ fahrzeug }) {
    const f = this.#wagen(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (!f.ladung) return nein('Der Laster ist leer.');
    if (f.zustand === 'kontrolle' || (f.unfall && f.gefahr === 'kontrolle')) return nein('Zu spät, die Polizei sieht zu.');
    const weg = wareText(this.#verliere(f));
    if (f.gefahr === 'ueberfall') this.#entkommen(f);
    if (f.zustand !== 'flucht' && !f.reise && !f.unfall) this.#frei(f);
    return ja(`${weg} abgeworfen.`);
  }

  _fliehen({ fahrzeug }) {
    const f = this.#wagen(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (!f.gefahr) return nein('Niemand ist hinter dem Laster her.');
    if (f.unfall || f.art === 'bus') return nein('Damit kommt man nirgends hin.');
    if (f.zustand === 'flucht') return nein('Der Laster gibt schon Vollgas.');
    let verfolger = this.#jaeger(f);
    if (f.sperre && !verfolger) {
      const naechste = this.#freieStreifen(f)[0];
      if (naechste && abstand(naechste, f) < SICHT * 1.5) verfolger = Object.assign(naechste, { jagt: f.id, ziel: null });
    }
    if (f.gefahr === 'kontrolle') {
      if (f.zustand !== 'kontrolle') this.bilanz.kontrollen++;
      if (verfolger) Object.assign(verfolger, { phase: 'flucht', dauer: 0, dran: 0, planen: 0, zustand: 'flucht' });
      this.imp.fahndungPlus(3, 'Flucht vor einer Kontrolle');
    }
    f.warnung = null;
    f.zustand = 'flucht';
    f.grund = null;
    const ziel = this.#zielpunkt(f);
    const meiden = [verfolger, f.sperre].filter(Boolean).map((p) => ({ x: p.x, y: p.y, radius: 220 }));
    // weg vom Verfolger, wenn das Netz es hergibt
    if (!(ziel && this.#planen(f, ziel, [], meiden))) this.#planen(f, this.#eins(this.hauptknoten), [], []);
    return ja('Vollgas!');
  }

  _schmieren({ fahrzeug, platz }) {
    if (platz !== undefined && platz !== null) return this.#razziaSchmieren(platz);
    const f = this.#wagen(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (!f.gefahr) return nein('Hier muss niemand bezahlt werden.');
    if (f.zustand === 'flucht') return nein('Dafür ist es zu spät.');
    const preis = this.schmiergeld(f);
    if (!this.#kosten(preis, 'bar')) return nein(`Sie wollen ${dollar(preis)} in bar, das hast du nicht.`);
    this.schmierpreis = Math.min(4, this.schmierpreis + 0.35);
    this.#entkommen(f);
    return ja(`${dollar(preis)} wechseln den Besitzer. Der Laster darf weiter.`);
  }

  #razziaSchmieren(platz) {
    const d = this.durchsuchung;
    if (!d || d.platz !== platz || d.phase !== 'laeuft') return nein('Hier muss niemand bezahlt werden.');
    const preis = this.#durchsuchungPreis(platz);
    if (!this.#kosten(preis, 'bar')) return nein(`Sie wollen ${dollar(preis)} in bar, das hast du nicht.`);
    this.schmierpreis = Math.min(4, this.schmierpreis + 0.5);
    this.verdacht.set(platz, 45);
    this.#durchsuchungEnde();
    return ja(`${dollar(preis)} wechseln den Besitzer. Drinnen war angeblich alles in Ordnung.`);
  }

  _mitfahren({ fahrzeug, figur }) {
    const f = this.#laster(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (figur === null || figur === undefined) {
      if (!f.wache) return nein('Es fährt niemand mit.');
      this.#aussteigen(f);
      return ja('Die Wache steigt aus.');
    }
    const p = typeof figur === 'string' ? this.imp.figuren.get(figur) : null;
    if (!p || p.besitzer !== 'ich' || p.art !== 'kaempfer' || !(p.leben > 0)) return nein('Nur deine Kämpfer können mitfahren.');
    if (p.imFahrzeug && p.imFahrzeug !== f.id && this.#laster(p.imFahrzeug)?.wache === p.id) return nein('Sitzt schon in einem anderen Laster.');
    if (f.wache && f.wache !== p.id) this.#aussteigen(f);
    f.wache = p.id;
    p.imFahrzeug = f.id;
    p.auftrag = { typ: 'mitfahren', fahrzeug: f.id };
    return ja(`${p.name ?? 'Die Wache'} fährt jetzt mit.`);
  }

  _fahrplan({ von, nach, abstand: alle, verteilt, sorte }) {
    const ziele = [...new Set(typeof nach === 'string' ? [nach] : liste(nach))].filter((n) => (this.eigener(n) || this.#wirt(n)) && n !== von).slice(0, 8);
    if (!this.#istQuelle(von) || !ziele.length) return nein('Der Fahrplan braucht einen Start und als Ziel ein eigenes Lager oder einen Wirt mit Absprache.');
    if (this.fahrplaene.length >= MAX_FAHRPLAENE) return nein('Mehr Fahrpläne kann sich niemand merken.');
    const plan = { id: `p${this.naechsteId++}`, von, nach: ziele, abstand: Math.round(zahl(alle, 20, 600, 60)), verteilt: verteilt === true, aktiv: true, rest: 0, zaehler: 0, sorte: sorteOder(sorte) };
    this.fahrplaene.push(plan);
    return ja('Fahrplan steht. Freie Laster fahren von selbst.', { id: plan.id });
  }

  _fahrplanLoeschen({ id }) {
    const i = this.fahrplaene.findIndex((p) => p.id === id);
    if (i < 0) return nein('Diesen Fahrplan gibt es nicht.');
    this.fahrplaene.splice(i, 1);
    return ja('Fahrplan gelöscht.');
  }

  strassenpreis(viertel) {
    const stufe = this.strassen.get(viertel);
    if (stufe === undefined || stufe >= 3) return null;
    const wohlstand = zahl(this.netz.viertel.find((v) => v.id === viertel)?.wohlstand, 1, 3, 1);
    return Math.round(STRASSENPREIS[stufe] * (0.8 + 0.2 * wohlstand));
  }

  _strasseAusbauen({ viertel }) {
    const stufe = this.strassen.get(viertel);
    if (stufe === undefined) return nein('Hier gibt es nichts auszubauen.');
    const preis = this.strassenpreis(viertel);
    if (!preis) return nein('Besser geht es nicht.');
    if (!this.imp.zahlen(preis, 'bank')) return nein(`Dafür brauchst du ${dollar(preis)} auf der Bank.`);
    this.strassen.set(viertel, stufe + 1);
    this.imp.ansehenPlus(2);
    this.imp.zaehlen('strassen', 1);
    return ja(stufe + 1 === 2 ? 'Neue Straßen, und jetzt fährt hier auch ein Bus.' : 'Die Straßen sind ausgebaut.');
  }

  _produzieren({ platz, an }) {
    const bau = this.eigener(platz);
    if (!bau || !['lager', 'hotel'].includes(bau.art)) return nein('Das geht nur in einem eigenen Lager oder Hotel.');
    if (an === false) {
      bau.produktion = false;
      for (const p of this.#arbeiter(platz)) p.auftrag = { typ: 'warten' };
      return ja('Die Produktion steht still.');
    }
    if (!this.#arbeiter(platz).length) {
      const frei = [...this.imp.figuren.values()].find((p) => p.besitzer === 'ich' && p.art === 'arbeiter' && p.leben > 0 && p.auftrag?.typ !== 'produzieren');
      if (!frei) return nein('Dafür brauchst du einen freien Arbeiter.');
      frei.auftrag = { typ: 'produzieren', platz };
    }
    bau.produktion = true;
    return ja('Die Arbeit beginnt. Das Gebäude fällt jetzt mehr auf.');
  }

  #nah(platz) {
    const p = this.#punkt(platz) ?? this.fahrzeuge.get(platz) ?? this.verstecke.get(platz);
    const ich = this.imp.ich;
    return !!p && !!ich && inStadt(ich) && abstand(p, ich) < HANDNAH;
  }

  _lagerHolen({ platz, menge, sorte }) {
    const wagen = typeof platz === 'string' && (this.fahrzeuge.get(platz)?.unfall || this.verstecke.has(platz));
    if (!wagen && !this.#istQuelle(platz)) return nein('Das ist nicht dein Lager.');
    if (!this.#nah(platz)) return nein('Dafür musst du hingehen.');
    sorte = sorteOder(sorte);
    menge = zahl(menge, 0, 1e6, 1e6);
    const konto = this.imp.konto;
    const raum = Math.max(0, zahl(this.imp.maxWare, 0, 1e6, 1e6) - raumVon(mischung(konto)));
    const mix = wagen ? this.#ausladen(platz, menge, sorte, raum) : this.#nimm(platz, menge, sorte, raum);
    const n = anzahl(mix);
    if (n < 1) return nein(wagen ? (raum >= 1 ? 'Hier ist nichts zu holen.' : 'Mehr kannst du nicht tragen.') : this.vorrat(platz, sorte) ? 'Mehr kannst du nicht tragen.' : 'Hier liegt nichts.');
    if (!wagen) this.bilanz.raus += n;
    geben(konto, mix);
    return ja(`${wareText(mix)} ${wagen ? 'umgeladen' : 'mitgenommen'}.`);
  }

  _lagerBringen({ platz, menge, sorte }) {
    if (!this.#istLager(platz)) return nein('Das ist nicht dein Lager.');
    if (!this.#nah(platz)) return nein('Dafür musst du hingehen.');
    const { konto } = this.imp;
    sorte = sorteOder(sorte);
    const da = sorte ? mischung(konto)[sorte] : konto.ware;
    const n = this.einlagern(platz, zahl(menge, 0, 1e6, 1e6), sorte, konto);
    if (n < 1) return nein(da >= 1 ? 'Hier ist kein Platz mehr.' : 'Du hast keine Ware dabei.');
    this.imp.zaehlen('lager', n);
    return ja(`${n} ${sorte ? SORTEN[sorte].name : 'Ware'} eingelagert.`);
  }

  // ---------- Angebote für die Oberfläche ----------

  moeglich(id) {
    if (typeof id !== 'string') return [];
    const f = this.#wagen(id);
    if (f?.unfall) return this.#moeglichUnfall(f);
    if (f) return this.#moeglichLaster(f);
    if (this.verstecke.has(id)) return this.#holen(id, mischung(this.verstecke.get(id)), `${this.verstecke.get(id).ware} versteckte Ware holen`, 'holen', false);
    if (this.strassen.has(id)) {
      const preis = this.strassenpreis(id);
      return preis ? [this.#angebot('strasseAusbauen', { viertel: id }, `Straßen ausbauen (Stufe ${this.strassen.get(id) + 1})`, preis)] : [];
    }
    if (ANKUNFTSORTE.includes(id)) {
      const n = this.vorrat(id);
      const holen = n ? this.#holen(id, this.mischungVon(id), `${wareText(this.mischungVon(id))} mitnehmen`) : [];
      return [...holen, ...(Object.hasOwn(HALLEN, id) && halleDa(this.imp, id) ? this.#moeglichBringen(id) : []), ...(FRACHTORTE.includes(id) ? this.#moeglichBahnhof(id) : [])];
    }
    if (this.#halt(id)) return this.#moeglichBahnhof(id);
    return this.eigener(id) ? this.#moeglichLager(id) : [];
  }

  #angebot(befehl, daten, text, preis) {
    return { befehl, daten, text, preis, zahlart: 'bank', gesperrt: this.imp.konto.bank >= preis ? undefined : 'Nicht genug auf der Bank' };
  }

  // Erst alles zusammen, bei mehreren Sorten danach jede für sich
  #holen(platz, mix, text, verb = 'mitnehmen', mitMenge = true) {
    const gesperrt = this.#nah(platz) ? undefined : 'Dafür musst du hingehen';
    const eintrag = (n, text, mehr) => ({ befehl: 'lagerHolen', daten: { platz, ...(mitMenge && { menge: n }), ...mehr }, text, gesperrt });
    return [eintrag(anzahl(mix), text), ...einzeln(mix).map((sorte) => eintrag(Math.floor(mix[sorte]), `${Math.floor(mix[sorte])} ${SORTEN[sorte].name} ${verb}`, { sorte }))];
  }

  #labore() { return [...(this.imp.bauten ?? [])].filter(([id, bau]) => bau.art === 'labor' && this.eigener(id)).map(([id]) => id); }

  #moeglichLaster(f) {
    const wahl = [];
    const dazu = (befehl, text, mehr, extra) => wahl.push({ befehl, daten: { fahrzeug: f.id, ...mehr }, text, ...extra });
    if (f.gefahr && f.zustand !== 'flucht') {
      if (f.art !== 'bus') dazu('fliehen', 'Vollgas geben');
      dazu('schmieren', f.gefahr === 'kontrolle' ? 'Beamte bezahlen' : 'Wegzoll zahlen', {}, { preis: this.schmiergeld(f), zahlart: 'bar' });
    }
    if (f.auftrag && ['faehrt', 'wartet', 'flucht'].includes(f.zustand)) {
      dazu('umleiten', 'Bekannte Streifen und Sperren umfahren', { meiden: true });
      for (const platz of this.#lagerIds()) if (platz !== f.auftrag.nach) dazu('umleiten', `Umleiten: ${this.name(platz)}`, { nach: platz });
      if (f.auftrag.phase === 'bringen' && f.auftrag.von !== f.auftrag.nach) dazu('umleiten', 'Umkehren', { nach: f.auftrag.von });
    }
    if (f.reise) {
      if (f.art !== 'bus' && f.zustand === 'faehrt') dazu('umleiten', 'Bekannte Streifen und Sperren umfahren', { meiden: true });
      if (f.ladung && f.zustand !== 'kontrolle') dazu('abwerfen', `${wareText(mischung(f, 'ladung'))} abwerfen`);
      return wahl;
    }
    if (f.zustand === 'faehrt') dazu('anhalten', 'Anhalten und warten');
    if (f.zustand === 'wartet' && f.auftrag && f.grund !== 'voll') dazu('weiterfahren', 'Weiterfahren');
    if (f.ladung && f.zustand !== 'kontrolle') dazu('abwerfen', `${wareText(mischung(f, 'ladung'))} abwerfen`);
    if (f.zustand === 'wartet' && !f.auftrag && !f.gefahr) {
      const nurEine = [];
      const jeSorte = (mix, text, daten) => { for (const sorte of einzeln(mix)) nurEine.push([`${text} (nur ${SORTEN[sorte].name})`, { ...daten, sorte }]); };
      for (const platz of this.#lagerIds()) {
        if (f.ladung) {
          dazu('fahren', `Abladen: ${this.name(platz)}`, { nach: platz });
          jeSorte(mischung(f, 'ladung'), `Abladen: ${this.name(platz)}`, { nach: platz });
        } else for (const von of [...ANKUNFTSORTE, 'b_flug', ...this.#labore()]) {
          if (!this.vorrat(von)) continue;
          dazu('fahren', `${this.name(von)} -> ${this.name(platz)}`, { von, nach: platz });
          jeSorte(this.mischungVon(von), `${this.name(von)} -> ${this.name(platz)}`, { von, nach: platz });
        }
      }
      for (const [text, daten] of nurEine.slice(0, 12)) dazu('fahren', text, daten);
      for (const ort of this.#beliefert().filter((n) => this.frei(n) >= 1).slice(0, 6)) {
        const wunsch = this.#wunsch(ort);
        if (f.ladung) { if (!wunsch || mischung(f, 'ladung')[wunsch] >= 1) dazu('fahren', `Liefern: ${this.name(ort)}`, { nach: ort }); }
        else {
          const von = this.#lagerIds().filter((n) => this.vorrat(n, wunsch) >= 1).sort((a, b) => abstand(this.#punkt(a), this.#punkt(ort)) - abstand(this.#punkt(b), this.#punkt(ort)))[0];
          if (von) dazu('fahren', `${this.name(von)} -> ${this.name(ort)}`, { von, nach: ort });
        }
      }
      if (!f.ladung) dazu('lasterVerkaufen', `Verkaufen für ${dollar(FAHRZEUGE[f.art].preis / 2)}`);
    }
    if (f.wache) dazu('mitfahren', 'Wache aussteigen lassen', { figur: null });
    else {
      for (const p of this.imp.figuren.values()) {
        if (wahl.length > 24) break;
        if (p.besitzer === 'ich' && p.art === 'kaempfer' && p.leben > 0 && !p.imFahrzeug) dazu('mitfahren', `${p.name ?? 'Kämpfer'} fährt mit`, { figur: p.id });
      }
    }
    return wahl;
  }

  #moeglichUnfall(f) {
    const u = this.unfaelle.get(f.id);
    const daten = { fahrzeug: f.id };
    if (!u?.bekannt) return [];
    const wahl = [];
    if (f.gefahr === 'kontrolle') wahl.push({ befehl: 'schmieren', daten, text: 'Den Beamten bezahlen', preis: this.schmiergeld(f), zahlart: 'bar' });
    if (u.phase === 'offen' && u.fahrer) {
      for (const [art, text] of Object.entries(VERHALTEN)) if (f.ladung || art === 'warten') wahl.push({ befehl: 'unfallAnweisung', daten: { ...daten, art }, text });
    }
    if (f.ladung && u.phase !== 'aufnahme') wahl.push(...this.#holen(f.id, mischung(f, 'ladung'), `${wareText(mischung(f, 'ladung'))} umladen`, 'umladen', false));
    if (u.phase === 'fertig' && FAHRZEUGE[f.art]) wahl.push(this.#angebot('abschleppen', daten, 'Abschleppen und reparieren', this.#abschlepppreis(f)));
    return wahl;
  }

  #moeglichBringen(platz) {
    const wahl = [], gesperrt = this.#nah(platz) ? undefined : 'Dafür musst du hingehen', dabei = mischung(this.imp.konto);
    if (this.imp.konto.ware >= 1 && this.frei(platz)) wahl.push({ befehl: 'lagerBringen', daten: { platz, menge: this.imp.konto.ware }, text: 'Ware einlagern', gesperrt });
    for (const sorte of einzeln(dabei)) if (this.frei(platz, sorte)) wahl.push({ befehl: 'lagerBringen', daten: { platz, menge: Math.floor(dabei[sorte]), sorte }, text: `Nur ${SORTEN[sorte].name} einlagern`, gesperrt });
    return wahl;
  }

  #moeglichLager(platz) {
    const bau = this.eigener(platz);
    const wahl = [];
    const gesperrt = this.#nah(platz) ? undefined : 'Dafür musst du hingehen';
    const vorrat = this.vorrat(platz);
    if (this.durchsuchung?.platz === platz && this.durchsuchung.phase === 'laeuft') wahl.push({ befehl: 'schmieren', daten: { platz }, text: 'Die Beamten an der Tür bezahlen', preis: this.#durchsuchungPreis(platz), zahlart: 'bar' });
    if (vorrat) {
      const mix = this.mischungVon(platz);
      wahl.push(...this.#holen(platz, mix, `Ware mitnehmen (${mix.gras >= 1 || mix.lsd >= 1 ? mixText(mix) : vorrat} da)`));
    }
    wahl.push(...this.#moeglichBringen(platz));
    if (['lager', 'hotel'].includes(bau.art)) {
      const an = !bau.produktion;
      wahl.push({ befehl: 'produzieren', daten: { platz, an }, text: an ? 'Produktion starten (fällt auf)' : 'Produktion anhalten' });
    }
    if (['landebahn', 'labor'].includes(bau.art)) return wahl;
    const voll = this.#eigene().length >= this.maxLaster();
    for (const d of Object.values(FAHRZEUGE)) {
      const angebot = this.#angebot('lasterKaufen', { stufe: d.stufe }, `${d.name} kaufen (${d.platz} Ware)`, d.preis);
      if (voll) angebot.gesperrt = 'Die Straßen schaffen nicht mehr Laster';
      wahl.push(angebot);
    }
    const wirte = this.#beliefert().sort((a, b) => abstand(this.#punkt(a), this.#punkt(platz)) - abstand(this.#punkt(b), this.#punkt(platz))).slice(0, 8);
    if (wirte.length && !this.fahrplaene.some((p) => p.von === platz)) wahl.push({ befehl: 'fahrplan', daten: { von: platz, nach: wirte, abstand: 240, verteilt: true }, text: `Fahrplan: ${wirte.length === 1 ? this.name(wirte[0]) : `${wirte.length} Lokale`} von hier beliefern` });
    const quellen = [...ANKUNFTSORTE.filter((o) => !/_\d$/.test(o) || this.vorrat(o)), ...(this.eigener('b_flug') ? ['b_flug'] : []), ...this.#labore().filter((id) => id !== platz)];
    for (const von of quellen) {
      if (this.fahrplaene.some((p) => p.von === von)) continue;
      wahl.push({ befehl: 'fahrplan', daten: { von, nach: this.#lagerIds().slice(0, 8), abstand: 60, verteilt: true }, text: `Fahrplan ab ${this.name(von)}, verteilt auf alle Lager` });
    }
    return wahl;
  }

  // ---------- Speichern ----------

  stand() {
    const rund = (map) => [...map].filter(([, n]) => n > 0).map(([id, n]) => [id, Math.round(n * 100) / 100]);
    return {
      karte: 2, zeit: Math.round(this.zeit), naechsteId: this.naechsteId, schmierpreis: Math.round(this.schmierpreis * 100) / 100,
      strassen: rund(this.strassen), verdacht: rund(this.verdacht), bestand: rund(this.bestand), wartend: rund(this.wartend), sorten: [...this.sorten],
      verstecke: [...this.verstecke.values()].slice(0, 20).map((v) => ({ ...v, bis: Math.round(v.bis), ab: Math.round(v.ab) })),
      reisen: [...this.fahrzeuge.values()].filter((f) => f.reise).map((f) => ({ figur: this.reisen.get(f.reise)?.figur, auto: f.auto ?? null, x: Math.round(f.x), y: Math.round(f.y) })).concat([...this.reisen.values()].filter((e) => e.mittel === 'zug' && e.zustand === 'faehrt').map((e) => ({ figur: e.figur, auto: null, x: this.#halt(e.nach).x, y: this.#halt(e.nach).y }))),
      fracht: this.fracht.slice(0, 20).map((f) => ({ ...f, warnung: null })),
      ...(this.fahrten.size && { fahrten: [...this.fahrten].map(([id, f]) => [id, Math.round(this.#uhr() - f.ab), Math.round(f.weg)]) }),
      anbord: this.anbord.slice(0, 40).map((e) => ({ halle: e.halle, menge: e.menge, ...(e.mengeSorten && { mengeSorten: e.mengeSorten }), da: e.da, ...(e.warten && { warten: true }), rest: Math.max(0, Math.round(e.faellig - this.zeit)), gemeldet: e.gemeldet })), lademeisterBis: Math.round(this.lademeisterBis),
      sperren: this.sperren, bekannteSperren: this.bekannteSperren.slice(0, 20),
      fahrplaene: this.fahrplaene.map((p) => ({ ...p, rest: Math.round(p.rest) })),
      bilanz: { ...this.bilanz },
      laster: this.#eigene().map((f) => ({
        id: f.id, art: f.art, x: Math.round(f.mx), y: Math.round(f.my), ladung: f.ladung, ...(f.ladungSorten && { ladungSorten: f.ladungSorten }), wache: f.wache ?? this.heimkehrer.find((h) => h.fahrzeug === f.id)?.wache ?? null,
        haelt: f.zustand === 'wartet' && f.grund === 'befehl', unfall: !!f.unfall, papiere: f.papiere,
        fahrer: [f.fahrer.koennen, f.fahrer.loyal, f.fahrer.mut], muede: Math.round(f.muede), wagenzustand: Math.round(f.wagenzustand), ...(f.pendelt && { pendelt: { von: f.pendelt.von, nach: f.pendelt.nach, sorte: f.pendelt.sorte ?? undefined } }),
        auftrag: f.auftrag && { von: f.auftrag.von, nach: f.auftrag.nach, menge: f.auftrag.menge, phase: f.auftrag.phase, plan: f.auftrag.plan, sorte: f.auftrag.sorte ?? undefined },
      })),
    };
  }

  // Stände aus der kleinen Stadt: alle Orte mitnehmen, Sperren vergessen (die gibt es dort nicht mehr).
  #umziehen(s) {
    const orte = [...liste(s.laster), ...liste(s.verstecke), ...liste(s.reisen)].map(objekt).filter((o) => Number.isFinite(o.x) && Number.isFinite(o.y));
    if (s.karte === 2 || orte.some((o) => o.x > ALTE_STADT.b || o.y > ALTE_STADT.h)) return s;
    const neu = (l) => liste(l).map((o) => ({ ...objekt(o), x: objekt(o).x + ALTE_STADT.x, y: objekt(o).y + ALTE_STADT.y }));
    return { ...s, laster: neu(s.laster), verstecke: neu(s.verstecke), reisen: neu(s.reisen), sperren: [], bekannteSperren: [] };
  }

  #laden(s) {
    s = this.#umziehen(s);
    this.zeit = zahl(s.zeit, 0, 1e9, 0);
    this.ueberfallAb = this.durchsuchungAb = this.zeit + 30;
    this.naechsteId = Math.floor(zahl(s.naechsteId, 1, 1e9, 1));
    this.schmierpreis = zahl(s.schmierpreis, 1, 4, 1);
    const platz = (id) => this.netz.bauplaetze.some((b) => b.id === id);
    const paare = (l, ziel, max, erlaubt, ganz = true) => {
      for (const p of liste(l).slice(0, 60)) {
        if (!Array.isArray(p) || typeof p[0] !== 'string' || !erlaubt(p[0])) continue;
        const n = zahl(p[1], 0, max, 0);
        ziel.set(p[0], ganz ? Math.floor(n) : n);
      }
    };
    paare(s.strassen, this.strassen, 3, (id) => this.strassen.has(id));
    paare(s.verdacht, this.verdacht, 100, platz, false);
    paare(s.bestand, this.bestand, 5000, platz);
    paare(s.wartend, this.wartend, 1e6, (id) => ANKUNFTSORTE.includes(id));
    for (const p of liste(s.sorten).slice(0, 60)) {
      if (!Array.isArray(p) || typeof p[0] !== 'string' || !this.#topf(p[0]).has(p[0])) continue;
      const x = { ware: this.vorrat(p[0]) };
      sortenLaden(x, p[1]);
      if (x.sorten) this.sorten.set(p[0], x.sorten);
    }
    const sperren = (l) => liste(l).slice(0, 20).map(objekt).filter((e) => Number.isFinite(e.x) && Number.isFinite(e.y) && this.strassen.has(e.viertel))
      .map((e) => ({ x: e.x, y: e.y, viertel: e.viertel, richtung: e.richtung === 'senkrecht' ? 'senkrecht' : 'waagrecht' }));
    this.sperren = sperren(s.sperren);
    this.bekannteSperren = sperren(s.bekannteSperren);
    for (const v of liste(s.verstecke).slice(0, 20).map(objekt)) {
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y) || !(zahl(v.ware, 0, 1000, 0) >= 1)) continue;
      const neu = { x: v.x, y: v.y, ware: Math.floor(zahl(v.ware, 1, 1000)), bis: zahl(v.bis, 0, this.zeit + 600, this.zeit + 600), nach: platz(v.nach) ? v.nach : null, ab: zahl(v.ab, 0, this.zeit + 45, 0) };
      sortenLaden(neu, v.sorten);
      this.verstecke.set(`w${this.naechsteId++}`, neu);
    }
    this.lademeisterBis = zahl(s.lademeisterBis, 0, this.zeit + 600, 0);
    this.bahnraubAb = this.zeit + 60;
    for (const f of liste(s.fracht).slice(0, 20).map(objekt)) {
      const menge = Math.floor(zahl(f.menge, 0, 5000, 0));
      if (menge < 1 || ![...FRACHTORTE, 'umland'].includes(f.von) || !FRACHTORTE.includes(f.nach) || f.von === f.nach) continue;
      const neu = { id: `z${this.naechsteId++}`, von: f.von, nach: f.nach, menge, zustand: f.zustand === 'wartet' ? 'wartet' : 'faehrt', warnung: null };
      sortenLaden(neu, f.mengeSorten, 'menge');
      this.fracht.push(neu);
    }
    for (const e of liste(s.anbord).slice(0, 40).map(objekt)) {
      const menge = zahl(e.menge, 0, 1e6, 0);
      if (!(menge > 0) || !Object.hasOwn(HALLEN, e.halle)) continue;
      const neu = { halle: e.halle, menge, da: e.da === true || !linieZur(e.halle), faellig: this.zeit + zahl(e.rest, 0, TAG, TAG), gemeldet: e.gemeldet === true, warten: e.warten === true };
      sortenLaden(neu, e.mengeSorten, 'menge');
      this.anbord.push(neu);
    }
    // Fahrten gehen da weiter, wo sie waren
    for (const r of liste(s.fahrten).slice(0, STEGE.length)) if (Array.isArray(r) && STEGE.includes(r[0]) && Number.isFinite(r[1]) && Number.isFinite(r[2])) this.fahrten.set(r[0], { ab: this.#uhr() - Math.max(0, r[1]), weg: zahl(r[2], 1, 267, 27) });
    // Die Leute lädt das Imperium erst nach uns, deshalb kommen sie im ersten Takt dran.
    this.heimkehrer = liste(s.reisen).slice(0, 20).map(objekt).filter((h) => typeof h.figur === 'string' && Number.isFinite(h.x) && Number.isFinite(h.y));
    for (const k of Object.keys(this.bilanz)) this.bilanz[k] = zahl(objekt(s.bilanz)[k], 0, 1e12, 0);
    for (const p of liste(s.fahrplaene).slice(0, MAX_FAHRPLAENE).map(objekt)) {
      const nach = liste(p.nach).filter((n) => typeof n === 'string' && (platz(n) || LOKALE.has(n))).slice(0, 8);
      if (!nach.length || !(ANKUNFTSORTE.includes(p.von) || platz(p.von))) continue;
      this.fahrplaene.push({ id: this.#idOder(p.id, 'p'), von: p.von, nach, abstand: zahl(p.abstand, 20, 600, 60), verteilt: p.verteilt === true, aktiv: p.aktiv !== false, rest: zahl(p.rest, 0, 600, 0), zaehler: Math.floor(zahl(p.zaehler, 0, 1e6, 0)), sorte: sorteOder(p.sorte) });
    }
    for (const l of liste(s.laster).slice(0, 7).map(objekt)) {
      if (typeof l.art !== 'string' || !Object.hasOwn(FAHRZEUGE, l.art)) continue;
      const id = this.#idOder(l.id, 'f');
      const f = this.#neu(l.art, { x: zahl(l.x, 0, 1e5, 0), y: zahl(l.y, 0, 1e5, 0) }, { id, besitzer: 'ich' });
      const ladung = { ladung: Math.floor(zahl(l.ladung, 0, 1e4, 0)) };
      sortenLaden(ladung, l.ladungSorten, 'ladung');
      geben(f, passend(mischung(ladung, 'ladung'), FAHRZEUGE[l.art].platz), 'ladung');
      const strasse = this.#strasse(f);
      if (abstand(strasse, f) > 80) Object.assign(f, { mx: strasse.x, my: strasse.y, x: strasse.x, y: strasse.y });
      const a = objekt(l.auftrag);
      if (this.#punkt(a.von) && this.#punkt(a.nach)) {
        f.auftrag = { von: a.von, nach: a.nach, menge: zahl(a.menge, 0, 1e6, 1e6), phase: a.phase === 'holen' ? 'holen' : 'bringen', ueber: [], plan: typeof a.plan === 'string' ? a.plan : null, sorte: sorteOder(a.sorte) };
        if (!this.#schicken(f, f.auftrag.phase === 'holen' ? a.von : a.nach)) this.#frei(f);
        else if (l.haelt === true) Object.assign(f, { zustand: 'wartet', grund: 'befehl' });
      }
      const r = objekt(l.pendelt);
      if (typeof r.von === 'string' && typeof r.nach === 'string' && r.von !== r.nach) f.pendelt = { von: r.von.slice(0, 30), nach: r.nach.slice(0, 30), sorte: sorteOder(r.sorte), seit: 0 };
      f.papiere = l.papiere !== false;
      f.muede = zahl(l.muede, 0, 100, 0);
      f.wagenzustand = zahl(l.wagenzustand, 10, 100, 100);
      const [koennen, loyal, mut] = liste(l.fahrer).map((n) => zahl(n, 1, 5, 3));
      if (mut) f.fahrer = { koennen, loyal, mut };
      if (l.unfall === true) this.#unfall(f, ['einen Moment nicht aufgepasst']);
      if (typeof l.wache === 'string') this.heimkehrer.push({ wache: l.wache, fahrzeug: f.id });
    }
  }

  #idOder(id, buchstabe) {
    const n = typeof id === 'string' && id.startsWith(buchstabe) && /^.\d{1,9}$/.test(id) ? Number(id.slice(1)) : 0;
    if (n && !this.fahrzeuge.has(id) && !this.fahrplaene.some((p) => p.id === id)) {
      this.naechsteId = Math.max(this.naechsteId, n + 1);
      return id;
    }
    return `${buchstabe}${this.naechsteId++}`;
  }
}

const weglaenge = (f) => { let n = 0, a = { x: f.mx, y: f.my }; for (const b of f.route ?? []) { n += abstand(a, b); a = b; } return n; };
const STRECKE = bahnstrecke(KARTEN[KARTE]);

// Dieselben Stellen, an denen buehne.js die Streifen malt: an jedem Arm einer Kreuzung aus ruhigen Straßen
const ZEBRAS = zebrastreifen(KARTEN[KARTE]);
function zebrastreifen(karte) {
  const l = [];
  for (const k of karte.kreuzungen ?? []) {
    if (k.arme < 3 || k.arten.includes('feld') || k.arten.includes('schnell')) continue;
    for (const linie of karte.linien) {
      if (linie.art !== 'a') continue;
      let nah = -1;
      let d = 60;
      linie.punkte.forEach((p, i) => { const e = abstand(p, k); if (e < d) { d = e; nah = i; } });
      if (nah < 0) continue;
      for (const s of [1, -1]) {
        let vor = k;
        let weit = 0;
        for (let i = nah + s; linie.punkte[i]; i += s) {
          const p = linie.punkte[i];
          weit += abstand(p, vor);
          if (weit > 104) { l.push({ x: p.x, y: p.y, w: Math.atan2(p.y - vor.y, p.x - vor.x), halb: linie.breite * 24 }); break; }
          vor = p;
        }
      }
    }
  }
  return l;
}

const LOKALE = new Map((KARTEN[KARTE].lokale ?? []).map((l) => [l.id, l]));

const BEFEHLE = Object.fromEntries(['lasterKaufen', 'lasterVerkaufen', 'fahren', 'routeBeenden', 'umleiten', 'anhalten', 'weiterfahren', 'abwerfen', 'fliehen', 'schmieren',
  'mitfahren', 'fahrplan', 'fahrplanLoeschen', 'strasseAusbauen', 'produzieren', 'lagerHolen', 'lagerBringen', 'unfallAnweisung', 'abschleppen', 'zugFahren', 'zugFracht', 'lademeisterSchmieren', 'zugUeberfallen'].map((n) => [n, `_${n}`]));
