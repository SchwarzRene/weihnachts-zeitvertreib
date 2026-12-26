// Lieferanten, Preise, Kunden, Großhandel und eigene Felder. Ohne DOM, gehört zu einem Imperium.
//
// Vom Imperium gebraucht (fehlt etwas davon, läuft es ohne weiter):
//   lesen:   name, saat, jetzt() [ms], zeit [s, muss vor `new Markt` stehen], zufall, ich, figuren, listen.eigene, konto { geld, lagerGeld, ware, lagerWare, fahndung, ruf },
//            markt (Marktlage 0.8..1.25), exklusiv, gebiete, hitze, einsatzstufe(viertel), nacht, wege, gunst.militaer, bauten, wut, fremde, maxWare, rivalen.gruppen, logistik,
//            tagDauer [s], bewohner?.anzahl(viertel) (wer dort jetzt unterwegs ist; ohne gilt eine einfache Nachtregel)
//   rufen:   zahlen(betrag, 'bar'|'bank'), gutschreiben(betrag, 'bar'), melden(text, art), zaehlen(typ, n), hitzePlus(viertel, n), fahndungPlus(n), nahe(ort), logistik.ankunft(ort, menge)
//   Das Imperium ruft: tick, neuerTag, befehl, moeglich (Orte, Viertel und Felder), stand, netzRaus/netzRein (Ereignis 'markt'), gebietRaus/gebietRein (vorrat:*, feld:*, markt:*),
//            absatz(viertel, dealer, dt) je Dealer an der Ecke, einkaufen als Befehl für jeden, der bei einem Lieferanten steht (Leute über alsFigur).
//
// Was andere Spieler verlangen und wie viele Kunden sie haben, liegt nur in privaten Feldern und kommt nie in Texte oder öffentliche Felder.
// Kunden je Viertel sind fest: Sie wechseln nur zwischen Anbietern. Anbieter heißen ich, vipern, krone, docks, andere (kleine Verkäufer) oder 's:<Spielername>'.

import { KARTEN, viertelBei } from '../stadt/welt.js';
import { wuerfel } from '../geld/bank.js';
import { OHNE_HALLE, bootStufe, zielhafen, heimDazu } from './hallen.js';
import { ALLE_SORTEN, SORTEN, davon, geben, istSorte, menge as summeVon, mischung, nehmen, passen, sortenLaden, sortenRaus } from './waren.js';
import { EIGENE, STRASSE, TAG, WEGE, abstand, dollar, ganz, istObjekt, klemme, lebt, rund, text as saubererText, wert, zahl } from '../regeln/werte.js';

// Alle Zeiten und Raten unten sind für einen Tag von TAKT Sekunden gestimmt. Dauert er anders lang (imperium.tagDauer), läuft der Markt entsprechend schneller oder langsamer.
const TAKT = 480, SCHRITT = 5, TEILEN = 20;
const BEI_FELD = 200;                       // so nah muss man an der Parzelle stehen

// --- Lieferanten. nach: Pakete, die am Tag nachkommen. ---

// nur: 'drei' gibt es erst in Partien mit drei Waren (imperium.dreiWaren), 'eine' nur in solchen ohne.
// sorte: was er führt. Wer `zutat` hat, verkauft nur den Nachschub fürs Labor und ist längst nicht jeden Tag da.
export const LIEFERANTEN = {
  hafen: { name: 'Kontakt am Hafen', karte: 'stadt', ort: 'kontakt', sorte: 'schnee', max: 40, nach: 60, preis: 20, mindest: 1 },
  garten: { name: 'Vetter vom Kontakt', nur: 'drei', karte: 'stadt', ort: 'kontakt', sorte: 'gras', max: 60, nach: 90, preis: 6, mindest: 1 },
  gross: { name: 'Doña Ferrer, Großhandel', karte: 'stadt', ort: 'bootssteg', sorte: 'schnee', max: 280, nach: 600, preis: 17, mindest: 20 },
  bauern: { name: 'Bauern von San Verde', nur: 'eine', karte: 'plantage', ort: 'dorf', sorte: 'schnee', max: 240, nach: 400, preis: 8.5, mindest: 10 },
  gruen: { name: 'Bauern von San Verde', nur: 'drei', karte: 'plantage', ort: 'dorf', sorte: 'gras', max: 500, nach: 900, preis: 3, mindest: 10 },
  hochland: { name: 'Bauern im Hochland', karte: 'hochland', ort: 'dorf', sorte: 'schnee', max: 380, nach: 600, preis: 7.5, mindest: 40 },
  uebersee: { name: 'Lieferanten in Übersee', karte: null, ort: null, sorte: 'schnee', max: 520, nach: 840, preis: 14, mindest: 1 },
  zutat: { name: 'Der Mann mit dem Koffer', nur: 'drei', karte: 'stadt', ort: 'bahnhof', zutat: true, max: 24, nach: 24, preis: 45, mindest: 1 },
};
/** Mehr Pakete (2 kg) gibt in der Stadt niemand auf einmal heraus. */
export const AUF_EINMAL = 20;
const RESERVE = 0.2, AUFPREIS = 1.4;

// --- Kunden ---

const EINWOHNER = { hafen: 55, altstadt: 65, markt: 80, villen: 42, industrie: 50, strand: 60, siedlung: 75, zentrum: 70,
  palmengrund: 60, bucht: 45, golf: 38, park: 55, torres: 85, campus: 75, nordend: 70, flughafen: 45, ostend: 62, barrio: 80, ostufer: 58, ostkai: 45 };
export const VIERTEL = Object.keys(EINWOHNER);
const PRO_TAG = 4.4;                          // Pakete je Stammkunde und Tag
const LAUFKUNDEN = 0.2;
const BANDEN = {
  vipern: { name: 'die Vipern', preis: 0.92, qual: 1.8, fern: 0.3, bedarf: 120 },
  krone: { name: 'die Leute der Krone', preis: 1.12, qual: 2.8, fern: 0.3, bedarf: 160 },
  docks: { name: 'die Leute von den Docks', preis: 1, qual: 2, fern: 0.25, bedarf: 200 },
};
const ANDERE = { preis: 1.02, qual: 1.7, fern: 0.55 };
// preis: wie stark der Preis zählt, qual: wie stark die Güte zählt
const ART = { 1: { preis: 6, qual: 0.25 }, 2: { preis: 5.2, qual: 0.45 }, 3: { preis: 4.3, qual: 0.8 } };
const VERBRAUCH = { 1: 0.75, 2: 1, 3: 1.25 }; // Ware aus der Tasche je verkauftem Paket
const PREIS = [5, 200];

// --- Sorten: jede hat eigene Kundschaft. kunden: Vielfaches der Schnee-Kunden, treu: wie leicht sie wechseln, tempo: wie schnell ein Dealer sie loswird ---
const NACHTORTE = new Set(['strand', 'zentrum', 'campus', 'bucht', 'palmengrund', 'altstadt']);
const MARKT = {
  schnee: { strasse: STRASSE, reich: 0.2, proTag: PRO_TAG, kunden: () => 1, treu: 1, tempo: 1, laune: 0.15 },
  gras: { strasse: 17, reich: 0.06, proTag: 5, kunden: () => 1.5, treu: 0.5, tempo: 2, laune: 0.08 },
  lsd: { strasse: 38, reich: 0.1, proTag: 2.6, kunden: (v) => (NACHTORTE.has(v) ? 1.1 : 0.3), treu: 1.3, tempo: 1.1, laune: 0.4 },
};
/** Schnee behält den Namen des Viertels als Schlüssel, die anderen heißen `viertel:sorte`. */
const schluessel = (v, sorte = 'schnee') => (sorte === 'schnee' ? v : `${v}:${sorte}`);
const TEIL = new Map(ALLE_SORTEN.flatMap((sorte) => VIERTEL.map((v) => [schluessel(v, sorte), { v, sorte, alle: Math.round(EINWOHNER[v] * MARKT[sorte].kunden(v)), ...MARKT[sorte] }])));
const wohlstand = (v) => KARTEN.stadt.viertel.find((x) => x.id === v)?.wohlstand ?? 1;
const viertelname = (v) => { const t = TEIL.get(v), n = KARTEN.stadt.viertel.find((x) => x.id === (t?.v ?? v))?.name ?? v; return t && t.sorte !== 'schnee' ? `${n} (${SORTEN[t.sorte].name})` : n; };
export const vorgabe = (v, sorte = 'schnee') => Math.round(MARKT[sorte].strasse * (1 + MARKT[sorte].reich * (wohlstand(v) - 1)));

// --- Felder ---

const GROESSE = {
  plantage: { sorte: 'gras', ertrag: 190, kauf: 2000, pacht: 260, saat: 60, arbeiter: 2, wachen: 1, sicht: 1 },
  hochland: { sorte: 'schnee', ertrag: 420, kauf: 6000, pacht: 600, saat: 130, arbeiter: 4, wachen: 2, sicht: 2 },
};
// Gras wächst üppiger und ist schneller verpackt
const UEPPIG = { gras: 2.5, schnee: 1, lsd: 1 };
const LAGE = { plantage: 'San Verde', hochland: 'im Hochland' };
const RUECKFALL = { plantage: ['p', 10], hochland: ['h', 8] };
/** Parzellen aus welt.js; solange sie dort fehlen, gibt es Platzhalter. */
function parzellen() {
  const alle = new Map();
  for (const karte of Object.keys(GROESSE)) {
    const echt = KARTEN[karte]?.felder, [kurz, n] = RUECKFALL[karte];
    const liste = Array.isArray(echt) && echt.length ? echt : Array.from({ length: n }, (_, i) => ({ id: `${kurz}${i + 1}`, x: 480 + (i % 5) * 340, y: 420 + Math.floor(i / 5) * 620 }));
    liste.forEach((f, i) => alle.set(f.id, { karte, x: f.x, y: f.y, nr: i + 1 }));
  }
  return alle;
}
export const PARZELLEN = parzellen();
export const AUSBAU = {
  bewaesserung: { name: 'Bewässerung', preis: 500, text: 'Wasser hält viel länger' },
  tarnung: { name: 'Tarnung unter Bäumen', preis: 600, text: 'aus der Luft schwerer zu sehen' },
  wachturm: { name: 'Wachturm', preis: 400, text: 'zählt wie eine halbe Wache' },
  unterkunft: { name: 'Unterkunft', preis: 300, text: 'die Leute bleiben gern' },
  wege: { name: 'Wege', preis: 300, text: 'schnellere Ernte, weniger Sturmschaden' },
};
const LABOR = [{ tag: 200 }, { tag: 440, preis: 3500 }, { tag: 1000, preis: 11000 }, { tag: 2200, preis: 30000 }];
const FELDPISTE = 15000;
const ROH_JE_WARE = 2, LAGERPLATZ = 4000, HAENDEVOLL = 45;
const TAGELOHN = { wasser: 25, arbeiter: 80, wachen: 100 };
const DORF = { brunnen: { name: 'Brunnen', preis: 1500, plus: 12 }, strasse: { name: 'Straße', preis: 4000, plus: 18 }, krankenstation: { name: 'Krankenstation', preis: 9000, plus: 28 } };
const STRECKEN = { direkt: { name: 'direkt', risiko: 0.15, dauer: 1, preis: 1 }, kueste: { name: 'an der Küste entlang', risiko: 0.09, dauer: 1.25, preis: 1.2 }, umweg: { name: 'mit großem Umweg', risiko: 0.05, dauer: 1.6, preis: 1.5 } };
const MITTEL = {
  flugzeug: { name: 'Flugzeug', dauer: 50, fest: 120, stueck: 1, ort: 'flugplatz', faktor: 1 },
  boot: { name: 'Boot', dauer: 130, fest: 60, stueck: 0.6, ort: 'bootssteg', faktor: 0.9 },
  miete: { name: 'Gemietetes Flugzeug', dauer: 75, fest: 200, stueck: 1.2, ort: 'flugplatz', faktor: 1.25, platz: 90 },
};
const ZEITEN = { sofort: 'sofort', nacht: 'heute Nacht' };

// --- Texte ---

const KLAGE = {
  preis: ['„Bei dir zahlt man ja Eintritt.“', '„Woanders krieg ich dafür zwei.“', '„Der Preis ist ein Witz, aber ich lache nicht.“', '„Für das Geld geh ich lieber ins Kino.“'],
  qual: ['„Das war auch schon mal besser.“', '„Ich hab mich beschwert, bei mir selbst.“', '„Früher warst du stolz auf deine Ware.“'],
  leer: ['„Hier steht ja nie jemand.“', '„Zweimal umsonst gekommen, dreimal komm ich nicht.“', '„Leere Taschen kann ich selbst.“'],
  hitze: ['„Hier stehen mir zu viele Uniformen herum.“', '„Ich kauf da, wo es dunkler ist.“'],
};
const LOB = ['„Bei dir weiß man, was man hat.“', '„Ich hab meinem Schwager von dir erzählt.“', '„Endlich einer mit vernünftigen Preisen.“'];

const ja = (text = '', mehr) => ({ ok: true, text, ...mehr });
const nein = (text, mehr) => ({ ok: false, text, ...mehr });
const nimm = (l, z) => l[Math.min(l.length - 1, Math.floor(z * l.length))];
const kurzeId = (x) => (typeof x === 'string' && x.length > 0 && x.length <= 40 ? x : null);
const naehern = (x, ziel, dt, tau) => x + (ziel - x) * (1 - Math.exp(-dt / tau));
const klar = (o) => Object.fromEntries(Object.entries(o).filter(([, x]) => x !== undefined));

export class Markt {
  #m = new Map();            // viertel -> { n: { anbieter: Kunden }, preis (gefühlt), qual, verl, groll, treue, wunsch, neu, verpasst, krieg, reiz, bp, klage, vorher }
  #da = new Map();           // viertel -> Map figurId -> { bis, preis, ware }
  #offen = new WeakMap();    // Dealer -> angebrochenes Paket
  #vorrat = new Map();       // lieferant -> { m, t [ms], k: [letzte Käufe] }
  #kaeufe = [];              // eigene Käufe der letzten Sekunden: { id, l, n, t }
  #fremd = new Map();        // viertel -> Map name -> { n, p, q, v, d, t }
  #pacht = new Map();        // feld -> { p, t, seit }  Pachtpreis (auch der von anderen)
  #feld = new Map();         // feld -> verborgene Werte eigener Felder
  #bezahlt = new Map();      // Bande -> heute gekaufte Pakete
  #plan = null;              // Suchflug: { karte, wann, gewarnt }
  #raus = [];
  #geaendert = new Set();
  #raten = new Map();
  #haende = new Map();       // figurId -> wann wieder geerntet werden kann
  #rueck = new Map();        // Überfälle, auf deren Beute ich warte: feld -> bis
  #uhr = { sekunde: 0, schritt: 0, teilen: 0, leiter: 0, fragen: 0 };
  #umsatz = 0;               // eigener Absatz, gleitend über etwa einen Tag

  constructor(imperium, stand = null) {
    this.imperium = imperium;
    const s = istObjekt(stand) ? stand : {}, ms = this.ms;
    this.lieferanten = new Map();
    this.beziehung = {};
    for (const [id, l] of Object.entries(LIEFERANTEN)) {
      const r = Array.isArray(s.vorrat?.[id]) ? s.vorrat[id] : [];
      this.#vorrat.set(id, { m: zahl(r[0], 0, l.max, l.max), t: Math.min(ms, zahl(r[1], 0, 1e15, ms)), k: [] });
      this.beziehung[id] = zahl(s.beziehung?.[id], 0, 100, 0);
    }
    this.qualitaet = ganz(s.qualitaet, 1, 3, 2);
    this.preise = new Map(VIERTEL.map((v) => [v, zahl(s.preise?.[v], ...PREIS, vorgabe(v))]));
    this.kunden = new Map(VIERTEL.map((v) => [v, { ich: 0 }]));
    this.sorten = Object.fromEntries(ALLE_SORTEN.map((a) => [a, a === 'schnee' ? { preise: this.preise, kunden: this.kunden } : { preise: new Map(VIERTEL.map((v) => [v, zahl(s.sorten?.[a]?.[v], ...PREIS, vorgabe(v, a))])), kunden: new Map(VIERTEL.map((v) => [v, { ich: 0 }])) }]));
    this.selbst = new Set(Array.isArray(s.selbst) ? s.selbst.filter((v) => TEIL.has(v)) : Object.keys(istObjekt(s.preise) ? s.preise : {}));   // hier hat der Spieler den Preis bestimmt
    this.abweichung = new Map();
    for (const [id, p] of (Array.isArray(s.abweichung) ? s.abweichung : []).filter(Array.isArray).slice(0, 40)) if (kurzeId(id) && Number.isFinite(p)) this.abweichung.set(id, zahl(p, ...PREIS));
    this.stimmen = new Map();                 // viertel -> { text, zeit }, was die eigenen Dealer hören
    this.gehoert = new Map();                 // viertel -> { wer, preis?, text, zeit }, erfragt, kann danebenliegen
    for (const v of TEIL.keys()) this.#m.set(v, this.#viertelLaden(v, istObjekt(s.viertel?.[v]) ? s.viertel[v] : {}));
    this.abhaengig = Object.fromEntries(Object.keys(BANDEN).map((b) => [b, zahl(s.abhaengig?.[b], 0, 100, 0)]));
    for (const b of Object.keys(BANDEN)) this.#bezahlt.set(b, zahl(s.bezahlt?.[b], 0, 500, 0));
    this.#umsatz = zahl(s.umsatz, 0, 1e5, 0);
    this.leiter = new Map();                  // viertel -> figurId, wer dort die Preise macht
    for (const v of VIERTEL) if (kurzeId(s.leiter?.[v])) this.leiter.set(v, s.leiter[v]);

    this.rohware = {}; this.auslandsware = {}; this.anlagen = {}; this.dorf = {}; this.suche = {};
    for (const k of Object.keys(GROESSE)) {
      const a = istObjekt(s.ausland?.[k]) ? s.ausland[k] : {};
      this.rohware[k] = zahl(a.roh, 0, LAGERPLATZ, 0); sortenLaden(this.rohware, a.rohSorten, k);
      this.auslandsware[k] = zahl(a.ware, 0, LAGERPLATZ, 0); sortenLaden(this.auslandsware, a.wareSorten, k);
      this.anlagen[k] = { labor: ganz(a.labor, 0, 3, 0), piste: a.piste === true, hilfe: Object.fromEntries(Object.keys(DORF).map((w) => [w, ganz(a.hilfe?.[w], 0, 3, 0)])) };
      this.dorf[k] = zahl(a.dorf, 0, 100, 40);
      Object.defineProperty(this.suche, k, { value: zahl(a.suche, 0, 100, 0), writable: true, enumerable: false });
    }
    this.felder = new Map();
    for (const [id, p] of PARZELLEN) {
      const f = { karte: p.karte, sorte: this.#feldsorte(p.karte), x: p.x, y: p.y, name: `Feld ${p.nr} ${LAGE[p.karte]}`, besitzer: null, pacht: false, zustand: 'brach', reife: 0, ausbau: {}, arbeiter: [], verwalter: null, bedarf: { wasser: 0, arbeiter: 0, wachen: 0 }, satz: '' };
      this.felder.set(id, f);
      if (istObjekt(s.felder?.[id])) this.#feldLaden(id, f, s.felder[id]);
      this.#satz(id, f);
    }
    this.fluege = [];                         // [{ id, von, mittel, strecke, menge, ab, rest, dauer }]
    this.nummer = ganz(s.nummer, 0, 1e9, 0);
    this.letzteStrecke = [wert(STRECKEN, s.letzteStrecke?.[0]) ? s.letzteStrecke[0] : null, ganz(s.letzteStrecke?.[1], 0, 9, 0)];
    for (const r of (Array.isArray(s.fluege) ? s.fluege : []).filter(istObjekt).slice(0, 4)) {
      if (!wert(MITTEL, r.mittel) || !wert(STRECKEN, r.strecke) || !wert(GROESSE, r.von)) continue;
      const dauer = zahl(r.dauer, 1, 600, 60);
      this.fluege.push({ id: `flug${++this.nummer}`, von: r.von, mittel: r.mittel, strecke: r.strecke, menge: ganz(r.menge, 0, 1000, 0), ab: zahl(r.ab, 0, this.tag, 0), rest: zahl(r.rest, 0, dauer, dauer), dauer });
      sortenLaden(this.fluege.at(-1), r.mengeSorten, 'menge');
    }
    this.angebote = [];                       // was mir andere anbieten: { id, von, menge, preis, bis }
    this.verkaeufe = [];                      // was ich anderen anbiete, die Ware ist zurückgelegt: { nr, an, menge, preis, bis }
    for (const r of (Array.isArray(s.verkaeufe) ? s.verkaeufe : []).filter(istObjekt).slice(0, 5)) geben(this.imperium.konto, { [istSorte(r.sorte) ? r.sorte : 'schnee']: ganz(r.menge, 0, 500, 0) }, 'lagerWare');
    for (const r of (Array.isArray(s.wartet) ? s.wartet : []).filter(istObjekt).slice(0, 5)) this.#kasse(zahl(r.summe, 0, 1e5, 0));
    this.#preiseZeigen();
  }

  #viertelLaden(v, r) {
    const n = {}, { alle } = TEIL.get(v), neu = !istObjekt(r.n);
    let summe = 0;
    for (const a of ['ich', ...Object.keys(BANDEN), 'andere']) { n[a] = neu ? (a === 'ich' ? 0 : this.#reichweite(v, a)) : zahl(r.n[a], 0, alle, 0); summe += n[a]; }
    if (!(summe > 0)) n.andere = alle;
    else if (Math.abs(summe - alle) > 0.02) for (const a of Object.keys(n)) n[a] *= alle / summe;
    const zeit = this.zeit, krieg = {}, reiz = {}, bp = {};
    for (const b of Object.keys(BANDEN)) { const k = zahl(r.krieg?.[b], 0, this.tag, 0); krieg[b] = k ? zeit + k : 0; reiz[b] = zahl(r.reiz?.[b], -2, 1, 0); }
    return { n, preis: zahl(r.preis, ...PREIS, this.#preis(v)), qual: zahl(r.qual, 1, 3, 2), verl: zahl(r.verl, 0, 1, 0.8), groll: zahl(r.groll, 0, 1.5, 0), treue: zahl(r.treue, 0, 0.6, 0), betrieb: zahl(r.betrieb?.[0], 0, 5000, 0), seit: zahl(r.betrieb?.[1], 0, 1.5 * TAKT, 0), wunsch: 0, neu: 0, verpasst: 0, krieg, reiz, bp, klage: { preis: 0, qual: 0, leer: 0, hitze: 0 }, vorher: zahl(r.vorher, 0, alle, n.ich) };
  }

  #feldLaden(id, f, r) {
    if (r.b !== 'ich') return;
    // Felder aus alten Spielständen tragen weiter, was sie immer trugen
    Object.assign(f, { besitzer: 'ich', sorte: istSorte(r.s) ? r.s : 'schnee', pacht: r.pacht === true, zustand: ['brach', 'bestellt', 'waechst', 'reif', 'verbrannt'].includes(r.z) ? r.z : 'brach', reife: zahl(r.r, 0, 1, 0), verwalter: kurzeId(r.v) });
    for (const a of Object.keys(AUSBAU)) if (Array.isArray(r.a) && r.a.includes(a)) f.ausbau[a] = true;
    f.arbeiter = (Array.isArray(r.l) ? r.l : []).filter(kurzeId).slice(0, 8);
    this.#feld.set(id, { ...this.#neuesFeld(), wasser: zahl(r.w, 0, 1, 0.5), guete: zahl(r.g, 0, 1, 0), rest: zahl(r.m, 0, 1000, 0), uhr: zahl(r.u, 0, 1e4, 0), helfer: ganz(r.h?.[0], 0, 6, 0), helferBis: this.zeit + zahl(r.h?.[1], 0, this.tag, 0), wachen: ganz(r.h?.[2], 0, 6, 0), wachenBis: this.zeit + zahl(r.h?.[3], 0, this.tag, 0) });
    this.#pacht.set(id, { p: zahl(r.p, 0, 1e5, 0), t: Math.min(this.ms, zahl(r.t, 0, 1e15, this.ms)), seit: -99 });
    this.#bedarf(id, f, this.#feld.get(id));
  }

  #neuesFeld() { return { wasser: 0.5, guete: 0, rest: 0, uhr: 0, helfer: 0, helferBis: 0, wachen: 0, wachenBis: 0, denkt: 0 }; }

  // --- Kleine Helfer ---

  get drei() { return this.imperium.dreiWaren === true; }
  /** Gibt es diesen Lieferanten in dieser Partie? */
  gibtEs(id) { const n = LIEFERANTEN[id]?.nur; return n ? (n === 'drei') === this.drei : Object.hasOwn(LIEFERANTEN, id); }
  #feldsorte(karte) { return this.drei ? GROESSE[karte].sorte : 'schnee'; }
  get ms() { return zahl(this.imperium.jetzt?.(), 0, 1e15, 0); }
  get zeit() { return zahl(this.imperium.zeit, 0, 1e12, 0); }
  get saat() { return String(this.imperium.saat ?? ''); }
  get tag() { return zahl(this.imperium.tagDauer, 30, 7200, TAG); }
  get tagMs() { return this.tag * 1000; }
  get tagnummer() { return Math.floor(this.imperium.uhr ?? this.ms / this.tagMs); }
  get anzahlFelder() { let n = 0; for (const f of this.felder.values()) if (f.besitzer === 'ich') n++; return n; }
  get anzahlKunden() { let n = 0; for (const a of ALLE_SORTEN) for (const k of this.sorten[a].kunden.values()) n += k.ich; return n; }
  #preis(v) { const t = TEIL.get(v); return this.sorten[t.sorte].preise.get(t.v); }
  #preisAuf(v, p) { const t = TEIL.get(v); this.sorten[t.sorte].preise.set(t.v, p); }
  #kundenAuf(v, n) { const t = TEIL.get(v); this.sorten[t.sorte].kunden.get(t.v).ich = Math.round(n); }
  #besitzer(v) { return this.imperium.gebiete?.get?.(TEIL.get(v).v)?.besitzer; }
  zufall() { return zahl(this.imperium.zufall?.() ?? Math.random(), 0, 0.999999, 0.5); }
  #melden(text, art = 'info') { this.imperium.melden?.(text, art); }
  #zahlen(betrag, art) { return this.imperium.zahlen?.(betrag, art) === true; }
  #figur(id) { return this.imperium.figuren?.get?.(id) ?? null; }
  #leute() { return this.imperium.listen?.eigene ?? []; }
  #nahe(ort) { return this.imperium.nahe?.(ort) === true; }
  #beiFeld(id) { const p = PARZELLEN.get(id), i = this.imperium.ich; return Boolean(p && i) && ((i.karte === p.karte && abstand(i, p) <= BEI_FELD) || this.#imDorf(p.karte)); }
  #imDorf(karte) { return this.imperium.ich?.karte === karte && this.#nahe('dorf'); }
  #zurueck(mix) { return heimDazu(this.imperium, mix); }   // was nicht nach Hause passt, geht in die Hafenhalle
  #kasse(n) { if (n > 0) this.imperium.konto.lagerGeld = rund(this.imperium.konto.lagerGeld + n, 2); }
  /** Laufende Kosten im Ausland kommen aus dem Versteck. */
  #ausKasse(n) { const k = this.imperium.konto; if (!(k.lagerGeld >= n)) return false; k.lagerGeld = rund(k.lagerGeld - n, 2); return true; }
  #vorhanden(preis, art) { const k = this.imperium.konto; return (art === 'bank' ? k.bank : k.geld) >= preis; }

  // --- Lieferanten ---

  #stand(id) { const l = LIEFERANTEN[id], v = this.#vorrat.get(id), t = this.ms; return Math.min(l.max, v.m + this.#nachschub(id, v.t, t)); }
  /** An manchen Tagen bleibt die Lieferung aus, für alle gleich. */
  daHeute(id) { return !LIEFERANTEN[id].zutat || wuerfel(`${this.saat}|koffer|${this.tagnummer}`) < 0.55; }
  #nachschub(id, von, bis) {
    const l = LIEFERANTEN[id], TAG_MS = this.tagMs;
    let n = 0;
    if (bis - von > 12 * TAG_MS) return l.max;
    for (let t = von; t < bis;) { const tag = Math.floor(t / TAG_MS), ende = Math.min(bis, (tag + 1) * TAG_MS), w = wuerfel(`${this.saat}|nachschub|${id}|${tag}`); n += ((ende - t) / TAG_MS) * l.nach * (w < 0.1 ? 0.35 : 0.85 + 0.35 * w); t = ende; }
    return n;
  }
  #stueckpreis(id, fuellung) {
    const l = LIEFERANTEN[id], s = this.imperium, tag = 0.94 + 0.12 * wuerfel(`${this.saat}|einkauf|${id}|${this.tagnummer}`), lage = 0.85 + 0.15 * zahl(s.marktlage, 0.5, 2, 1);
    const freund = 1 - 0.0008 * this.beziehung[id] - Math.min(0.08, zahl(s.konto.ruf, 0, 1e9, 0) / 9000) - (l.ort === 'dorf' && this.dorf[l.karte] >= 60 ? 0.08 : 0);
    return l.preis * tag * lage * freund * (1 + 0.6 * (1 - klemme(fuellung, 0, 1)) ** 1.6);
  }
  /** Ohne `sorte` das, wofür man dort hingeht: am Kontakt Schnee. */
  lieferantBei(ort, karte = this.imperium.ich?.karte, sorte = null) { for (const [id, l] of Object.entries(LIEFERANTEN)) if (l.sorte && this.gibtEs(id) && l.ort === ort && l.karte === karte && (!istSorte(sorte) || l.sorte === sorte)) return id; return null; }

  /** Angebot, ohne zu kaufen. `preis` je Paket, `summe` für alles, `moeglich` = so viele gibt er dir. */
  einkauf(id, menge = 1, { aufpreis = false, schon = 0 } = {}) {
    const l = wert(LIEFERANTEN, id);
    if (!l || !this.gibtEs(id)) return { preis: 0, summe: 0, moeglich: 0, text: 'Den kennt hier keiner.' };
    // `schon`: so viel ist gedanklich schon gekauft (Kostenvorschau für mehrere Einkäufe)
    const da = this.daHeute(id) ? Math.max(0, this.#stand(id) - schon) : 0, reserve = aufpreis === true || this.beziehung[id] >= 40 ? 0 : l.max * RESERVE, frei = Math.floor(Math.max(0, da - reserve));
    const n = Math.min(frei, ganz(menge, 0, 1e6, 0)), mitte = (da - n / 2) / l.max, preis = rund(this.#stueckpreis(id, mitte) * (aufpreis === true ? AUFPREIS : 1), 1);
    const moeglich = n >= l.mindest ? n : 0;
    return { preis, summe: rund(preis * moeglich, 2), moeglich, text: moeglich ? '' : frei < l.mindest ? `${l.name}: gerade ausverkauft.` : `Unter ${l.mindest} Paketen lohnt sich das nicht.` };
  }

  /** Nimmt die Ware aus dem gemeinsamen Vorrat. Bezahlt wird beim Aufrufer. */
  entnehmen(id, menge) {
    const l = wert(LIEFERANTEN, id), n = l ? Math.min(ganz(menge, 0, 1e6, 0), Math.floor(this.#stand(id))) : 0;
    if (n < 1) return 0;
    const kauf = { id: `${wuerfel(String(this.imperium.name)).toString(36).slice(2, 6)}${(++this.nummer).toString(36)}`, l: id, n, t: this.ms }, v = this.#vorrat.get(id);
    this.#vorrat.set(id, { m: this.#stand(id) - n, t: this.ms, k: [...v.k, kauf.id].slice(-6) });
    this.#kaeufe = [...this.#kaeufe, kauf].slice(-20);
    this.beziehung[id] = Math.min(100, this.beziehung[id] + n * 0.06);
    this.#geaendert.add(`vorrat:${id}`);
    this.#lieferantenZeigen();
    return n;
  }

  #lieferantenZeigen() {
    for (const [id, l] of Object.entries(LIEFERANTEN)) {
      if (!this.gibtEs(id)) continue;
      const da = Math.floor(this.#stand(id)), o = this.lieferanten.get(id) ?? { name: l.name, karte: l.karte, ort: l.ort, sorte: l.sorte ?? null, mindestmenge: l.mindest };
      this.lieferanten.set(id, Object.assign(o, { vorrat: da, preis: rund(this.#stueckpreis(id, da / l.max), 1) }));
    }
  }

  // --- Kunden ---

  #bandeAktiv(b) { return this.imperium.rivalen?.gruppen?.get?.(b)?.aktiv !== false; }
  #dealer(v) { let n = 0; for (const d of this.#da.get(v)?.values() ?? []) if (d.bis > this.zeit && d.ware) n++; return n; }

  /** Wie leicht man an diesen Anbieter überhaupt herankommt. */
  #reichweite(v, a) {
    if (a === 'andere') return ANDERE.fern;
    if (a === 'ich') { const d = this.#dealer(v); return d ? (1.35 * d) / (d + 1.2) : 0.02; }
    if (Object.hasOwn(BANDEN, a)) return !this.#bandeAktiv(a) ? 0 : this.#besitzer(v) === a ? 1.25 : BANDEN[a].fern;
    const f = this.#fremd.get(v)?.get(a.slice(2)), d = f && this.ms - f.t < 300000 ? f.d : 0;
    return d ? (1.35 * d) / (d + 1.2) : 0.02;
  }

  /** Was Ware hier heute wert ist. Bekommt der Spieler nie als Zahl zu sehen. */
  #anker(v) {
    // Feste Eigenart des Viertels mal einer Laune, die sich über anderthalb Tage verschiebt
    const lage = 0.68 + 0.64 * wuerfel(`${this.saat}|lage|${v}`), t = this.ms / this.tagMs / 1.5 + wuerfel(`${this.saat}|versatz|${v}`), n = Math.floor(t), s = TEIL.get(v), w = (k) => 1 - s.laune + 2 * s.laune * wuerfel(`${this.saat}|laune|${v}|${k}`);
    const x = this.imperium.exklusiv, recht = x && x.viertel === s.v && x.bis > this.zeit ? zahl(x.faktor, 1, 2, 1) : 1;
    return s.strasse * (1 + s.reich * (wohlstand(s.v) - 1)) * lage * (w(n) + (w(n + 1) - w(n)) * (t - n)) * zahl(this.imperium.marktlage, 0.5, 2, 1) * recht * (s.sorte === 'schnee' ? this.#schwemme() : 1);
  }
  /** Zu viel Ware in der Stadt drückt überall den Preis. */
  #schwemme() {
    let n = this.#umsatz;
    for (const [v, l] of this.#fremd) if (TEIL.get(v).sorte === 'schnee') for (const f of l.values()) if (this.ms - f.t < 300000) n += f.n * PRO_TAG;
    const alle = VIERTEL.reduce((a, v) => a + EINWOHNER[v] * PRO_TAG, 0) * this.#bekannt;
    return 1 - 0.28 * klemme((n / alle - 0.3) / 0.7, 0, 1);
  }

  #bandenpreis(v, b, anker, m) {
    if (b === 'andere') return anker * ANDERE.preis;
    const noise = 0.95 + 0.1 * wuerfel(`${this.saat}|bandenpreis|${b}|${v}|${Math.floor(this.ms / this.tagMs / 0.75)}`);
    const drueckt = m.n.ich > TEIL.get(v).alle * 0.45 && this.#besitzer(v) === b ? 0.94 : 1;
    return anker * BANDEN[b].preis * noise * drueckt * (m.krieg[b] > this.zeit ? 0.62 : 1) * (1 - 0.0012 * this.abhaengig[b]);
  }

  #anbieter(v, m) {
    const teil = TEIL.get(v), anker = this.#anker(v), h = zahl(this.imperium.hitze?.get?.(teil.v), 0, 100, 0), liste = [];
    for (const a of Object.keys(m.n)) {
      const reich = this.#reichweite(v, a);
      if (a === 'ich') liste.push({ a, reich, p: m.preis, q: m.qual, v: m.verl });
      else if (a === 'andere' || Object.hasOwn(BANDEN, a)) {
        const p = this.#bandenpreis(v, a, anker, m);
        m.bp[a] = m.bp[a] ? naehern(m.bp[a], p, (SCHRITT * TAKT) / this.tag, 60) : p;
        liste.push({ a, reich, p: m.bp[a], q: a === 'andere' ? ANDERE.qual : BANDEN[a].qual, v: 0.9 });
      } else { const f = this.#fremd.get(v)?.get(a.slice(2)); liste.push({ a, reich, p: f?.p ?? anker, q: f?.q ?? 2, v: f && this.ms - f.t < 300000 ? f.v : 0 }); }
    }
    let summe = 0, gewicht = 0;
    for (const x of liste) { const g = x.reich * 0.5 + m.n[x.a] / teil.alle; summe += g * Math.min(x.p, anker * 1.6); gewicht += g; }
    const ueblich = 0.5 * anker + 0.5 * (gewicht ? summe / gewicht : anker), art = ART[wohlstand(teil.v)] ?? ART[1], reich = liste.reduce((n, x) => n + x.reich, 0) || 1;
    for (const x of liste) {
      const d = x.p / ueblich - 1, zuviel = Math.max(0, d - 0.12);
      x.uPreis = -art.preis * Math.max(-0.45, d) - 11 * zuviel * zuviel;
      x.uQual = art.qual * (x.q - 2);
      x.uLeer = 2.2 * (x.v - 0.9);
      x.uHitze = x.a === 'andere' ? 0 : -0.8 * Math.max(0, h - 40) / 60;
      x.u = x.uPreis + x.uQual + x.uLeer + x.uHitze + (this.#besitzer(v) === x.a ? 0.3 : 0);
      x.anteil = x.reich / reich;
    }
    return { liste, ueblich, anker, h };
  }

  /** Solange der Spieler nichts sagt, richten sich die Dealer grob nach dem, was hier bezahlt wird. Wer nachfragt, trifft es besser. */
  #ortsueblich(v, m) {
    const { v: viertel, sorte } = TEIL.get(v);
    if (this.selbst.has(v) || this.leiter.has(viertel) || this.zeit < (m.richten ?? 0)) return;
    m.richten = this.zeit + this.tag / 2;
    const p = Math.round(0.3 * vorgabe(viertel, sorte) + 0.7 * this.#anker(v));
    if (Math.abs(p / this.#preis(v) - 1) > 0.04) this.#preisAuf(v, klemme(p, ...PREIS));
  }
  richtenJetzt(v) { const m = this.#m.get(v); if (m) m.richten = 0; }
  /** Alle 5 Sekunden je Viertel: Wahrnehmung, Wechsel, Bestellungen. */
  #marktSchritt(v, m, dt) {
    const teil = TEIL.get(v), { alle } = teil, da = this.#da.get(v), dealer = this.#dealer(v), guete = teil.sorte === 'schnee' ? this.qualitaet : 2;
    // Wo ich mit dieser Sorte nie war und niemand sonst, muss nichts gerechnet werden
    if (teil.sorte !== 'schnee' && !dealer && !da?.size && m.n.ich < 0.05 && !this.#fremd.get(v)?.size) { m.wunsch = 0; return; }
    if (da) for (const [id, d] of da) if (d.bis <= this.zeit) da.delete(id);
    // Preise steigen sofort im Gerede, Nachlässe sprechen sich langsam herum. Güte und Verlässlichkeit genauso.
    if (dealer) this.#ortsueblich(v, m);
    let soll = this.#preis(v);
    if (da?.size) { soll = 0; for (const d of da.values()) soll += d.preis; soll /= da.size; }
    // Wo niemand Kunde ist, erinnert sich auch keiner
    const fremd = m.n.ich < 1;
    m.preis = naehern(m.preis, soll, dt, fremd ? 30 : soll > m.preis ? 45 : 200);
    m.qual = naehern(m.qual, guete, dt, fremd ? 30 : guete < m.qual ? 110 : 420);
    const bedient = !dealer ? 0 : m.neu > 0 ? klemme(1 - m.verpasst / m.neu, 0, 1) : 1;
    if (!fremd || dealer) m.verl = naehern(m.verl, bedient, dt, bedient < m.verl ? 110 : 160);
    m.neu = m.verpasst = 0;

    for (const [name, f] of this.#fremd.get(v) ?? []) { const a = `s:${name}`; if (!(a in m.n) && f.n >= 0.5 && this.ms - f.t < 300000) m.n[a] = 0; }
    const { liste, ueblich, h, anker } = this.#anbieter(v, m), ich = liste.find((x) => x.a === 'ich'), n = m.n;
    m.ueblich = ueblich; m.anker = anker;

    // Kunden wechseln: Wer wenig schlechter dran ist, geht selten, wer viel schlechter dran ist, sofort.
    const plus = Object.fromEntries(liste.map((x) => [x.a, 0]));
    let raus = 0, rein = 0;
    for (const x of liste) for (const y of liste) {
      if (x === y || n[x.a] <= 0) continue;
      const bleibt = x.a === 'ich' ? m.treue : 0, groll = y.a === 'ich' ? m.groll * 2 : 0;
      const k = Math.min(0.2, (dt / 330) * teil.treu * y.anteil * Math.exp(klemme((y.u - groll - x.u - bleibt) / 2, -4, 4))) * n[x.a];
      plus[x.a] -= k; plus[y.a] += k;
      if (x.a === 'ich') raus += k;
      if (y.a === 'ich') rein += k;
    }
    const vorher = n.ich;
    for (const a of Object.keys(plus)) n[a] = Math.max(0, n[a] + plus[a]);
    if (raus > rein && vorher > 1) {
      m.groll = Math.min(1.5, m.groll + (1.1 * (raus - rein)) / vorher);
      const g = { preis: Math.max(0, -ich.uPreis), qual: Math.max(0, -ich.uQual), leer: Math.max(0, -ich.uLeer), hitze: Math.max(0, -ich.uHitze) }, summe = g.preis + g.qual + g.leer + g.hitze || 1;
      for (const k of Object.keys(g)) m.klage[k] += ((raus - rein) * g[k]) / summe;
    }
    m.groll *= Math.exp(-dt / 800);
    m.treue = naehern(m.treue, vorher < 1 ? 0 : 0.6 * klemme(1 + ich.uPreis / 2 + ich.uLeer, 0, 1), dt, ich.uPreis < -0.5 ? 200 : 1000);
    this.#anteileOrdnen(v, m);
    if (teil.sorte === 'schnee') this.#preiskrieg(v, m, dt, dealer);

    // Bestellungen bis zum nächsten Schritt
    const s = this.imperium, stufe = zahl(s.einsatzstufe?.(teil.v), 0, 4, 0), relativ = m.preis / anker;
    const lust = (1.12 / (1 + Math.exp((relativ - 1.35) * 6))) * (stufe === 4 ? 0 : 1 - Math.max(0, h - 60) / 70) * zahl(s.logistik?.kundschaft?.(teil.v), 0.5, 2, 1) * this.#stunde(teil.sorte);
    const leute = this.#andrang(v, m, dt);
    let laufend = 0, summe = 0;
    if (dealer) { for (const x of liste) summe += x.reich * Math.exp(x.u); laufend = (LAUFKUNDEN * alle * ich.reich * Math.exp(ich.u)) / summe * Math.max(1, 4 - this.anzahlKunden); }   // am Anfang kommen die Neugierigen
    const neu = (n.ich * (1 - LAUFKUNDEN) * (0.3 + 0.7 * leute) + laufend * leute) * (teil.proTag / TAKT) * dt * lust * this.#bekannt * this.#tempo;
    m.wunsch += neu; m.neu = neu;
    // Niemand wartet ewig: Was über etwa 40 Sekunden liegen bleibt, geht enttäuscht nach Hause
    const geduld = Math.max(1.5, (neu / dt) * 40);
    if (m.wunsch > geduld) { m.verpasst = Math.min(neu, m.wunsch - geduld); m.wunsch = geduld; }
    this.#kundenAuf(v, n.ich);
  }

  /** Am Anfang kennt dich keiner. Wer groß ist, dessen Kunden nehmen mehr und dessen Dealer werden schneller etwas los: bis zum Doppelten. */
  get #bekannt() { return 1 + klemme((zahl(this.imperium.umsatz, 0, 1e13, 0) - 5000) / 45000, 0, 1); }
  get #tempo() { return zahl(this.imperium.zeitFaktor, 0.1, 5, 1); }

  /** LSD geht nachts, am Wochenende erst recht; den Rest der Woche schläft das Geschäft. */
  #stunde(sorte) { return sorte !== 'lsd' ? 1 : (this.imperium.nacht ? 2 : 0.45) * (((this.tagnummer % 7) + 7) % 7 >= 5 ? 1.7 : 0.75); }

  /**
   * Wie viel im Viertel gerade los ist, 1 = wie im Schnitt. Verglichen wird mit dem gewohnten Betrieb dort:
   * Wie viele Kunden es insgesamt gibt, bleibt fest, nur wann sie kommen, ändert sich.
   */
  #andrang(v, m, dt) {
    const s = this.imperium, n = typeof s.bewohner?.anzahl === 'function' ? s.bewohner.anzahl(TEIL.get(v).v) : NaN;
    if (!Number.isFinite(n) || n < 0) return s.nacht ? 1.15 : 0.95;
    const jetzt = Math.min(n, 5000);
    m.seit = Math.min(1.5 * TAKT, m.seit + dt);
    m.betrieb += ((jetzt - m.betrieb) * dt) / m.seit;
    return klemme(jetzt / Math.max(5, m.betrieb), 0.15, 2.5);
  }

  /** Summe bleibt gleich. Meldungen anderer Spieler ziehen nur langsam und nie über ihre Grenze. */
  #anteileOrdnen(v, m) {
    const n = m.n, { alle } = TEIL.get(v);
    let spieler = 0, rest = 0;
    for (const a of Object.keys(n)) {
      if (!a.startsWith('s:')) { if (a !== 'ich') rest += n[a]; continue; }
      const f = this.#fremd.get(v)?.get(a.slice(2));
      if (f && this.ms - f.t < 300000) n[a] += klemme(f.n - n[a], -alle * 0.02, alle * 0.02);
      else if (n[a] < 0.3) { n.andere += n[a]; rest += n[a]; delete n[a]; continue; }
      spieler += n[a];
    }
    const hoechstens = alle * 0.95;
    if (spieler + n.ich > hoechstens) { const k = hoechstens / (spieler + n.ich); n.ich *= k; spieler *= k; for (const a of Object.keys(n)) if (a.startsWith('s:')) n[a] *= k; }
    const soll = alle - n.ich - spieler;
    if (rest <= 1e-9) n.andere = soll;
    else for (const a of Object.keys(n)) if (a !== 'ich' && !a.startsWith('s:')) n[a] *= soll / rest;
  }

  #preiskrieg(v, m, dt, dealer) {
    // Nur wer hier am meisten zu verlieren hat, regt sich auf
    const wer = Object.keys(BANDEN).reduce((a, b) => (m.n[b] * this.#reichweite(v, b) > m.n[a] * this.#reichweite(v, a) ? b : a));
    for (const b of Object.keys(BANDEN)) {
      if (m.krieg[b]) { if (m.krieg[b] <= this.zeit) { m.krieg[b] = 0; m.reiz[b] = -2; if (dealer) this.#melden(`${viertelname(v)}: ${BANDEN[b].name} verlangen wieder normale Preise, sagen deine Dealer.`, 'info'); } continue; }
      const stoert = b === wer && dealer && m.preis < m.bp[b] * 0.84 && m.n.ich > EINWOHNER[v] * 0.15;
      m.reiz[b] = m.reiz[b] < 0 ? Math.min(0, m.reiz[b] + dt / 120) : klemme(m.reiz[b] + (stoert ? dt / 110 : -dt / 300), 0, 1);
      if (m.reiz[b] < 1) continue;
      m.reiz[b] = 0;
      m.krieg[b] = this.zeit + this.tag;
      const wut = this.imperium.wut;
      if (wut instanceof Map && wut.has(b)) wut.set(b, klemme(wut.get(b) + 12, 0, 100));
      this.#melden(`${viertelname(v)}: Dein Preis wird als Kampfansage verstanden. ${BANDEN[b].name[0].toUpperCase()}${BANDEN[b].name.slice(1)} verschleudern jetzt ihre Ware.`, 'schlecht');
    }
  }

  /**
   * Verkauf eines Dealers an seiner Ecke. `menge` sind ganze Pakete, `preis` je Paket vor seinem Anteil,
   * `verbrauch` geht aus seiner Tasche ab (hängt an der Güte).
   */
  absatz(viertel, dealer, dt = 1, sorte = 'schnee') {
    const v = schluessel(viertel, sorte), m = this.#m.get(v), teil = TEIL.get(v), schnee = sorte === 'schnee', leer = { menge: 0, preis: 0, verbrauch: 0 };
    dt = (zahl(dt, 0, 60, 0) * TAKT) / this.tag;
    if (!m || !istObjekt(dealer) || !dt) return leer;
    const eigener = schnee ? this.abweichung.get(dealer.id) : undefined, preis = eigener ?? this.#preis(v), je = schnee ? VERBRAUCH[this.qualitaet] : 1, ware = zahl(davon(dealer, sorte), 0, 1e6, 0);
    this.#hinstellen(v, dealer, preis, ware >= je);
    if (ware < je) return leer;
    if (this.imperium.umsatz < 150 && m.wunsch < 1) m.wunsch += 0.1 * dt;   // die ersten Käufer sind Bekannte
    const n = Math.max(1, this.#dealer(v)), koennen = 0.135 * teil.tempo * (0.45 + 0.28 * zahl(dealer.werte?.verkauf, 1, 5, 2)) * (0.6 + zahl(dealer.stimmung, 0, 100, 60) / 160);
    // Teurer als die Kollegen nebenan verkauft weniger
    const eigen = eigener ? Math.exp(-3 * Math.max(-0.4, eigener / this.#preis(v) - 1)) : 1;
    const x = Math.min(koennen * this.#bekannt * dt * this.#tempo, (m.wunsch * 2 * Math.min(1.5, eigen)) / (n + 1), m.wunsch, ware / je);
    m.wunsch -= x;
    const angebrochen = this.#offen.get(dealer) ?? {}, offen = (angebrochen[sorte] ?? 0) + x, menge = Math.min(Math.floor(offen + 1e-9), Math.floor(ware / je + 1e-9));
    this.#offen.set(dealer, { ...angebrochen, [sorte]: Math.min(3, offen - menge) });
    if (!menge) return leer;
    if (schnee) this.#umsatz += menge;
    // Billigware lockt Trauben an, und Trauben fallen auf
    if (m.ueblich && preis < m.ueblich * 0.85) this.imperium.hitzePlus?.(teil.v, menge * 0.03);
    return { menge, preis: rund(preis * (0.96 + 0.08 * this.zufall()), 2), verbrauch: menge * je };
  }

  #aufstellen(f) {
    const v = f.auftrag.viertel, mix = mischung(f), ohne = summeVon(mix) < 0.5;
    for (const a of ALLE_SORTEN) if (mix[a] >= 0.5 || (ohne && a === 'schnee')) this.#hinstellen(schluessel(v, a), f, a === 'schnee' ? this.abweichung.get(f.id) ?? this.preise.get(v) : this.#preis(schluessel(v, a)), mix[a] >= (a === 'schnee' ? VERBRAUCH[this.qualitaet] : 1));
  }
  #hinstellen(v, f, preis, ware) {
    if (!this.#da.has(v)) this.#da.set(v, new Map());
    this.#da.get(v).set(f.id, { bis: this.zeit + 12, preis, ware });
  }

  /** Worte statt Zahlen: warum hier gerade wenig geht. Leer, wenn alles passt. */
  rat(v) {
    const m = this.#m.get(v), l = [];
    if (!m) return l;
    const x = m.ueblich ? this.#preis(v) / m.ueblich : 1;
    if (x > 1.12) l.push(`Ihr seid ${x > 1.35 ? 'viel ' : ''}teurer als die anderen hier. Senk den Preis.`);
    if (m.n.ich < EINWOHNER[v] * 0.12) l.push('Hier kennt euch noch kaum jemand. Stammkunden brauchen ein, zwei Tage.');
    if (this.#dealer(v) > 6) l.push('Hier stehen mehr Dealer als nötig. Fünf reichen für ein Viertel.');
    return l;
  }

  /** Der Spieler oder ein Läufer verkauft selbst an jemanden: ein neues Gesicht mehr. */
  handverkauf(viertel, menge = 1, sorte = 'schnee') {
    const m = this.#m.get(schluessel(viertel, sorte));
    if (!m) return;
    const n = Math.min(m.n.andere, 0.05 * zahl(menge, 0, 5, 0));
    m.n.andere -= n; m.n.ich += n;
    if (sorte === 'schnee') this.#umsatz += zahl(menge, 0, 20, 0);
  }
  /** Was jemand auf der Straße beim Spieler selbst zahlt. */
  preisVon(v, sorte = 'schnee') { return this.sorten[sorte].preise.get(v) ?? MARKT[sorte].strasse; }
  /** Wonach jemand auf der Straße fragt, wenn man mehrere Sorten dabeihat. */
  gefragt(v, mix) {
    const da = ALLE_SORTEN.filter((a) => mix[a] >= 1);
    if (da.length < 2) return da[0] ?? 'schnee';
    const lust = da.map((a) => (TEIL.get(schluessel(v, a))?.alle ?? 1) * MARKT[a].proTag * this.#stunde(a));
    let w = this.zufall() * lust.reduce((p, q) => p + q, 0);
    return da.find((_, i) => (w -= lust[i]) < 0) ?? da[0];
  }

  #preiseZeigen() { for (const [v, m] of this.#m) this.#kundenAuf(v, m.n.ich); this.#lieferantenZeigen(); }

  /** Was die eigenen Dealer am Abend erzählen. Nur Worte, und nur der Hauptgrund. */
  #abends() {
    let schlimm = null;
    for (const [v, m] of this.#m) {
      const d = m.n.ich - m.vorher, basis = Math.max(4, m.vorher), k = Object.entries(m.klage).sort((a, b) => b[1] - a[1])[0];
      if (d < -0.07 * basis && m.vorher >= 3) {
        const text = `${viertelname(v)}: ${d < -0.3 * basis ? 'Die Kunden laufen dir davon.' : 'Ein paar Kunden kommen nicht mehr.'} ${nimm(KLAGE[k[0]], this.zufall())}`;
        this.stimmen.set(v, { text, zeit: this.zeit, art: 'schlecht' });
        if (!schlimm || d < schlimm.d) schlimm = { d, text };
      } else if (d > 0.1 * basis && m.n.ich >= 3) this.stimmen.set(v, { text: `${viertelname(v)}: Es spricht sich herum. ${nimm(LOB, this.zufall())}`, zeit: this.zeit, art: 'gut' });
      else this.stimmen.delete(v);
      m.vorher = m.n.ich;
      for (const g of Object.keys(m.klage)) m.klage[g] = 0;
    }
    if (schlimm) this.#melden(schlimm.text, 'schlecht');
  }

  /** Erfragt oder beobachtet. Über andere Spieler gibt es nie Zahlen und nie Namen. */
  #auskunft(viertel, fehler, sorte = 'schnee') {
    const v = schluessel(viertel, sorte), m = this.#m.get(v), [wer] = Object.entries(m.n).filter(([a]) => a !== 'ich').sort((a, b) => b[1] - a[1])[0], p = m.bp[wer] ?? this.#fremd.get(v)?.get(wer.slice(2))?.p;
    let e;
    if (wer.startsWith('s:') || !p) {
      const d = (p ?? m.preis) * (1 + (this.zufall() - 0.5) * 2 * fehler) / m.preis - 1;
      e = { wer: null, text: `${viertelname(v)}: Da verkauft noch jemand, ${d < -0.06 ? 'billiger als du' : d > 0.06 ? 'teurer als du' : 'ungefähr wie du'}.` };
    } else {
      const zirka = Math.max(1, Math.round(p * (1 + (this.zufall() - 0.5) * 2 * fehler)));
      e = { wer, preis: zirka, text: `${viertelname(v)}: Bei ${wer === 'andere' ? 'den kleinen Verkäufern' : { vipern: 'den Vipern', krone: 'der Krone', docks: 'den Docks' }[wer]} zahlt man um die ${dollar(zirka)}.` };
    }
    this.gehoert.set(v, { ...e, zeit: this.zeit });
    return e;
  }
  /** Eigene Leute haben die Konkurrenz beobachtet (Grundhandlung `beobachten`). */
  beobachtet(v) { return this.#m.has(v) ? this.#auskunft(v, 0.03).text : ''; }

  /** Gebietsleiter: schätzt den üblichen Preis, je besser er ist, desto genauer. */
  #leiterSchritt() {
    for (const [v, id] of this.leiter) {
      const f = this.#figur(id);
      if (!lebt(f) || f.besitzer !== 'ich') { this.leiter.delete(v); continue; }
      const fehler = 0.24 - 0.03 * zahl(f.werte?.verkauf, 1, 5, 2), w = wuerfel(`${this.saat}|${id}|${v}|${Math.floor((this.zeit * 2) / this.tag)}`) * 2 - 1;
      for (const a of ALLE_SORTEN) {
        const key = schluessel(v, a), m = this.#m.get(key);
        if (m.ueblich) this.#preisAuf(key, klemme(Math.round(naehern(this.#preis(key), m.ueblich * (0.99 + fehler * w), 1, 1.5)), ...PREIS));
      }
    }
  }

  // --- Takt ---

  tick(dt) {
    dt = zahl(dt, 0, 1, 0);
    if (!dt) return;
    const u = this.#uhr;
    if ((u.sekunde += dt) >= 1) { const d = u.sekunde; u.sekunde = 0; this.#sekunde(d); }
    if ((u.schritt += dt) >= SCHRITT) {
      const d = u.schritt; u.schritt = 0;
      this.#umsatz *= Math.exp(-d / this.tag);
      for (const [v, m] of this.#m) this.#marktSchritt(v, m, (d * TAKT) / this.tag);
      if ((u.leiter += d) >= this.tag / 2) { u.leiter = 0; this.#leiterSchritt(); }
      this.#lieferantenZeigen();
      this.#fristen();
    }
    if ((u.teilen += dt) >= TEILEN) { u.teilen = 0; for (const [v, m] of this.#m) if (m.n.ich >= 0.5 || this.#dealer(v)) this.#geaendert.add(`markt:${v}`); }
  }

  #sekunde(dt) {
    const takt = (dt * TAKT) / this.tag;
    if (!this.#uhr.da) { this.#uhr.da = true; this.#einteilen(); }
    for (const f of this.#leute()) if (f.art === 'dealer' && f.auftrag?.typ === 'verkaufen' && f.k?.amPlatz && this.#m.has(f.auftrag.viertel) && lebt(f)) this.#aufstellen(f);
    for (const [id, f] of this.felder) if (f.besitzer === 'ich') this.#feldSchritt(id, f, takt);
    for (const k of Object.keys(GROESSE)) { this.#laborSchritt(k, takt); this.#gefahren(k, takt); }
    this.#suchflug();
    for (const f of [...this.fluege]) this.#flugSchritt(f, dt);
  }

  /** Nach dem Laden wissen die Leute nicht mehr, auf welches Feld sie gehören. */
  #einteilen() {
    for (const [id, f] of this.felder) for (const p of [...f.arbeiter, f.verwalter]) { const g = p && this.#figur(p); if (g?.besitzer === 'ich' && !g.auftrag?.feld && ['produzieren', 'warten'].includes(g.auftrag?.typ)) g.auftrag = { typ: 'produzieren', feld: id }; }
  }

  neuerTag() {
    this.#abends();
    for (const id of Object.keys(LIEFERANTEN)) this.beziehung[id] = Math.max(0, this.beziehung[id] - 2);
    for (const [b, n] of this.#bezahlt) {
      const vorher = this.abhaengig[b];
      this.abhaengig[b] = klemme(vorher + (n ? (n / BANDEN[b].bedarf) * 14 : -12), 0, 100);
      if (!n && vorher > 45) {
        const wut = this.imperium.wut;
        if (wut instanceof Map && wut.has(b)) wut.set(b, klemme(wut.get(b) + 8, 0, 100));
        this.#melden(`${BANDEN[b].name[0].toUpperCase()}${BANDEN[b].name.slice(1)} fragen, wo ihre Lieferung bleibt. Zweimal.`, 'info');
      }
      this.#bezahlt.set(b, 0);
    }
    for (const [id, f] of this.felder) if (f.besitzer === 'ich') this.#feldTag(id, f);
    for (const k of Object.keys(GROESSE)) { const h = Object.values(this.anlagen[k].hilfe).reduce((a, b) => a + b, 0); this.dorf[k] = klemme(naehern(this.dorf[k], Math.min(80, 35 + h * 9), 1, 3), 0, 100); }
  }

  #fristen() {
    const t = this.zeit;
    this.angebote = this.angebote.filter((a) => {
      if (a.bis > t) return true;
      if (a.bezahlt) { this.#kasse(a.bezahlt); this.#melden(`${a.von} hat nicht geliefert. Dein Geld ist zurück.`, 'schlecht'); }
      return false;
    });
    this.verkaeufe = this.verkaeufe.filter((a) => { if (a.bis > t) return true; this.#zurueck({ [a.sorte]: a.menge }); this.#melden(`${a.an} hat dein Angebot über ${a.menge} Pakete nicht angenommen.`, 'info'); return false; });
    for (const [k, bis] of this.#rueck) if (bis <= t) this.#rueck.delete(k);
    for (const [k, bis] of this.#haende) if (bis <= t) this.#haende.delete(k);
  }

  // --- Felder ---

  wetter(karte) { const w = wuerfel(`${this.saat}|wetter|${karte}|${this.tagnummer}`); return w < 0.22 ? 'regen' : w < 0.4 ? 'trocken' : w < 0.46 ? 'sturm' : 'sonne'; }
  #boden(id) { return 0.85 + 0.3 * wuerfel(`${this.saat}|boden|${id}`); }
  /** Je mehr Felder man hat, desto teurer verkaufen die Bauern das nächste. */
  feldpreis(id, art = 'kauf') { const g = GROESSE[PARZELLEN.get(id)?.karte]; return g ? Math.round((g[art] * this.#boden(id) * (1 + 0.1 * this.anzahlFelder)) / 10) * 10 : 0; }
  #ertrag(id, f, guete, reife) { return Math.round(GROESSE[f.karte].ertrag * UEPPIG[f.sorte] * this.#boden(id) * (0.55 + 0.45 * guete) * reife * reife); }

  #vorOrt(f, art) {
    let n = 0;
    for (const id of f.arbeiter) { const p = this.#figur(id); if (p && p.art === art && lebt(p) && p.karte === f.karte && (abstand(p, f) < 320 || p.k?.amWerk)) n++; }
    return n;
  }

  /** Die drei Anzeigen: 1 = gut versorgt, 0 = es fehlt an allem. */
  #bedarf(id, f, x) {
    const g = GROESSE[f.karte];
    if (x.helferBis <= this.zeit) x.helfer = 0;
    if (x.wachenBis <= this.zeit) x.wachen = 0;
    x.haende = this.#vorOrt(f, 'arbeiter') + x.helfer + (this.dorf[f.karte] >= 65 ? 1 : 0);
    x.schutz = this.#vorOrt(f, 'kaempfer') + x.wachen + (f.ausbau.wachturm ? 0.5 : 0);
    f.bedarf = { wasser: rund(x.wasser, 2), arbeiter: rund(Math.min(1, x.haende / g.arbeiter), 2), wachen: rund(Math.min(1, x.schutz / g.wachen), 2) };
  }

  #feldSchritt(id, f, dt) {
    const x = this.#feld.get(id), w = this.wetter(f.karte);
    f.arbeiter = f.arbeiter.filter((p) => { const g = this.#figur(p); return g?.besitzer === 'ich' && g.auftrag?.typ === 'produzieren' && g.auftrag.feld === id; });
    x.wasser = klemme(x.wasser + (w === 'regen' ? dt / 90 : 0) - (dt / 190) * (f.ausbau.bewaesserung ? 0.3 : 1) * (w === 'trocken' ? 1.6 : 1), 0, 1);
    this.#verwalten(id, f, x, dt);
    this.#bedarf(id, f, x);
    x.uhr += dt;
    const alt = f.zustand, durst = 0.3 + 0.7 * Math.min(1, x.wasser * 2.5);
    if (f.zustand === 'bestellt' && x.uhr >= 20) { f.zustand = 'waechst'; f.reife = 0; x.guete = 0; } else if (f.zustand === 'waechst') {
      const plus = Math.min(1 - f.reife, (dt / 215) * durst * (0.75 + 0.25 * f.bedarf.arbeiter));
      f.reife = Math.min(1, f.reife + plus);
      x.guete += plus * durst;
      if (f.reife >= 0.9999) this.#reif(id, f, x);
    } else if (f.zustand === 'reif') {
      if (x.uhr > 0.75 * TAKT) x.rest = Math.max(0, x.rest - x.rest * 0.004 * dt);
      if (x.haende) this.#einbringen(f, x, x.haende * 1.1 * UEPPIG[f.sorte] * (f.ausbau.wege ? 1.4 : 1) * dt, f.verwalter);
      if (x.rest < 0.5) this.#leer(f, x);
    } else if (f.zustand === 'verbrannt' && x.uhr >= 90) f.zustand = 'brach';
    else if (f.zustand === 'brach' && this.#vorOrt(f, 'arbeiter') && x.uhr > 5 && this.#ausKasse(GROESSE[f.karte].saat)) this.#bestellen(f, x);
    if (f.zustand !== alt) this.#geaendert.add(`feld:${id}`);
    this.#satz(id, f);
  }

  #reif(id, f, x) { f.zustand = 'reif'; x.rest = this.#ertrag(id, f, Math.min(1, x.guete / Math.max(0.01, f.reife)), f.reife); x.uhr = 0; this.#geaendert.add(`feld:${id}`); }
  #leer(f, x) { f.zustand = 'brach'; f.reife = 0; x.rest = 0; x.uhr = 0; }
  #bestellen(f, x) { f.zustand = 'bestellt'; f.reife = 0; x.uhr = 0; x.guete = 0; }

  #einbringen(f, x, menge, verwalter = null) {
    const n = Math.min(menge, x.rest, LAGERPLATZ - this.rohware[f.karte]);
    if (!(n > 0)) return 0;
    x.rest -= n;
    // Ein unehrlicher Verwalter zweigt etwas ab, ohne dass es jemand sagt
    const fehlt = verwalter ? n * this.#griff(verwalter) : 0;
    geben(this.rohware, { [f.sorte]: n - fehlt }, f.karte);
    this.#ganze('geerntet', n - fehlt);
    return n;
  }
  #zaehler = {};
  #ganze(typ, n) { const s = (this.#zaehler[typ] ?? 0) + n, g = Math.floor(s); this.#zaehler[typ] = s - g; if (g) this.imperium.zaehlen?.(typ, g); }

  #griff(id) {
    const f = this.#figur(id);
    if (!f) return 0;
    const m = Array.isArray(f.merkmale) ? f.merkmale : [];
    return m.includes('treu') ? 0 : klemme((m.includes('gierig') ? 0.12 : 0) + (m.includes('verraeter') ? 0.12 : 0) + (3 - zahl(f.werte?.loyalitaet, 1, 5, 3)) * 0.05, 0, 0.3);
  }

  /** Der Verwalter füllt auf, was fehlt: Gute sehen es früh, schwache spät. Bezahlt aus dem Versteck. */
  #verwalten(id, f, x, dt) {
    if (!f.verwalter) return;
    const v = this.#figur(f.verwalter);
    if (!v || v.besitzer !== 'ich') { f.verwalter = null; this.#melden(`${f.name}: Der Verwalter ist weg. Um das Feld kümmert sich niemand.`, 'schlecht'); return; }
    if (!lebt(v) || v.karte !== f.karte || (x.denkt -= dt) > 0) return;
    const koennen = klemme((zahl(v.werte?.tempo, 1, 5, 2) + zahl(v.werte?.loyalitaet, 1, 5, 2)) / 10 + Math.min(0.2, zahl(v.erfahrung, 0, 1e7, 0) / 500), 0.2, 1.1);
    x.denkt = 34 - 26 * Math.min(1, koennen);
    const g = GROESSE[f.karte], mehr = 1 + this.#griff(f.verwalter);
    if (f.zustand === 'waechst' && x.wasser < 0.2 + 0.3 * koennen) this.#versorgen(f, x, 'wasser', 1, mehr);
    if (['waechst', 'reif'].includes(f.zustand)) {
      if (x.helferBis <= this.zeit) x.helfer = 0;
      if (x.wachenBis <= this.zeit) x.wachen = 0;
      const hand = g.arbeiter - this.#vorOrt(f, 'arbeiter') - x.helfer - (this.dorf[f.karte] >= 65 ? 1 : 0), wache = Math.ceil(g.wachen - this.#vorOrt(f, 'kaempfer') - x.wachen - (f.ausbau.wachturm ? 0.5 : 0));
      if (f.zustand === 'reif' && hand > 0) this.#versorgen(f, x, 'arbeiter', koennen > 0.5 ? hand : 1, mehr);
      if (wache > 0) this.#versorgen(f, x, 'wachen', wache, mehr);
    }
    if (f.zustand === 'brach' && x.uhr > 5 && this.#ausKasse(Math.round(g.saat * mehr))) this.#bestellen(f, x);
    // Wird gesucht, erntet ein guter Verwalter lieber zu früh
    if (this.#plan?.gewarnt && this.#plan.karte === f.karte && koennen > 0.7 && f.zustand === 'waechst' && f.reife >= 0.6) this.#reif(id, f, x);
  }

  #versorgen(f, x, was, n, mehr = 1, zahlen = (p) => this.#ausKasse(p)) {
    if (!zahlen(Math.round(TAGELOHN[was] * n * mehr))) return false;
    if (was === 'wasser') x.wasser = 1;
    else if (was === 'arbeiter') { x.helfer = Math.min(6, x.helfer + n); x.helferBis = this.zeit + this.tag; } else { x.wachen = Math.min(6, x.wachen + n); x.wachenBis = this.zeit + this.tag; }
    return true;
  }

  #satz(id, f) {
    const b = f.bedarf;
    if (f.besitzer !== 'ich') { f.satz = f.besitzer ? `Gehört ${f.besitzer}.` : `Gehört einem Bauern, ${this.#boden(id) > 1.05 ? 'sehr guter' : this.#boden(id) < 0.93 ? 'karger' : 'ordentlicher'} Boden.`; return; }
    const stufe = { brach: 'Liegt brach', bestellt: 'Frisch bestellt', waechst: f.reife < 0.35 ? 'Wächst gerade an' : f.reife < 0.75 ? 'Steht halb hoch' : 'Ist bald reif', reif: 'Ist reif', verbrannt: 'Ist abgebrannt' }[f.zustand];
    let dazu = f.zustand === 'verbrannt' ? 'die Erde braucht eine Pause' : f.zustand === 'brach' ? 'jemand muss es bestellen' : f.zustand === 'reif' ? (b.arbeiter > 0 ? 'die Ernte läuft' : 'aber niemand erntet') : b.wasser < 0.25 ? 'aber es fehlt Wasser' : b.wachen < 0.4 ? 'aber niemand passt auf' : b.arbeiter < 0.4 ? 'aber es fehlen Hände' : 'alles ist versorgt';
    if (f.verwalter && this.#griff(f.verwalter) > 0.1 && f.zustand === 'reif') dazu += ', nur die Säcke wirken leicht';
    f.satz = `${stufe}, ${dazu}.`;
  }

  #feldTag(id, f) {
    const k = f.karte;
    if (f.pacht) {
      const p = this.#pacht.get(id);
      if (this.#ausKasse(p.p) || this.#zahlen(p.p, 'bar')) p.schuld = false;
      else if (!p.schuld) { p.schuld = true; this.dorf[k] = Math.max(0, this.dorf[k] - 8); this.#melden(`${f.name}: Die Pacht fehlt. Der Bauer gibt dir noch einen Tag.`, 'schlecht'); } else { this.dorf[k] = Math.max(0, this.dorf[k] - 8); this.#feldWeg(id, f); this.#melden(`${f.name}: Zweimal keine Pacht. Der Bauer nimmt sein Land zurück.`, 'schlecht'); return; }
    }
    // Ohne Dach über dem Kopf wird jeder mürrisch, und Mürrische reden
    if (!f.ausbau.unterkunft) for (const a of f.arbeiter) { const p = this.#figur(a); if (p) { p.stimmung = klemme(zahl(p.stimmung, 0, 100, 50) - 7, 0, 100); if (p.stimmung < 30) this.suche[k] = Math.min(100, this.suche[k] + 5); } }
    if (this.wetter(k) === 'sturm' && ['waechst', 'reif'].includes(f.zustand)) {
      const x = this.#feld.get(id), weg = f.ausbau.wege ? 0.15 : 0.35;
      if (f.zustand === 'reif') x.rest *= 1 - weg; else { f.reife = Math.max(0, f.reife - weg); x.guete *= 1 - weg; }
      this.#melden(`${f.name}: Ein Sturm hat einen Teil umgelegt.`, 'schlecht');
    }
  }

  #feldWeg(id, f) {
    for (const a of f.arbeiter) { const p = this.#figur(a); if (p?.auftrag?.feld === id) p.auftrag = { typ: 'warten' }; }
    Object.assign(f, { besitzer: null, sorte: this.#feldsorte(f.karte), pacht: false, zustand: 'brach', reife: 0, ausbau: {}, arbeiter: [], verwalter: null, bedarf: { wasser: 0, arbeiter: 0, wachen: 0 } });
    this.#feld.delete(id); this.#pacht.delete(id);
    this.#geaendert.add(`feld:${id}`);
    this.#satz(id, f);
  }

  #laborSchritt(k, dt) {
    if (!(this.rohware[k] > 0)) return;
    const gras = mischung(this.rohware, k).gras / this.rohware[k], tempo = (LABOR[this.anlagen[k].labor].tag / TAKT) * (1 + (UEPPIG.gras - 1) * gras), x = Math.min(this.rohware[k] / ROH_JE_WARE, tempo * dt, LAGERPLATZ - this.auslandsware[k]);
    if (!(x > 0)) return;
    const roh = nehmen(this.rohware, x * ROH_JE_WARE, null, k);
    for (const a of ALLE_SORTEN) roh[a] /= ROH_JE_WARE;
    geben(this.auslandsware, roh, k);
    this.#ganze('produziert', x);
  }

  // --- Gefahren im Ausland ---

  #sichtbar(id, f) {
    const x = this.#feld.get(id), g = GROESSE[f.karte];
    if (!x || !['waechst', 'reif'].includes(f.zustand)) return 0;
    return g.sicht * (f.ausbau.tarnung ? 0.4 : 1) * (0.4 + 0.6 * f.reife) + 0.25 * Math.max(0, x.schutz - g.wachen);
  }

  #gefahren(k, dt) {
    let sicht = 0;
    const reife = [];
    for (const [id, f] of this.felder) if (f.karte === k && f.besitzer === 'ich') { sicht += this.#sichtbar(id, f); if (f.zustand === 'reif' || (f.zustand === 'waechst' && f.reife > 0.7)) reife.push([id, f]); }
    if (!sicht && this.suche[k] <= 0) return;
    const redet = (1.35 - this.dorf[k] / 140) * (1 + zahl(this.imperium.konto.fahndung, 0, 100, 0) / 200);
    this.suche[k] = klemme(this.suche[k] + (dt / TAKT) * (sicht ** 1.15 * 22 * redet - this.suche[k] * 1.1), 0, 100);
    if (!this.#plan && sicht && this.zufall() < ((dt / TAKT) * this.suche[k]) / 55) this.#plan = { karte: k, wann: this.zeit + this.tag * 0.16, gewarnt: false };
    // Überfälle: je weniger Wachen, desto lieber
    if (reife.length && this.zufall() < (dt / TAKT) * reife.length * (this.dorf[k] < 25 ? 1.6 : 1)) {
      const [id, f] = nimm(reife, this.zufall()), x = this.#feld.get(id), schutz = f.bedarf.wachen;
      if (this.zufall() < 0.75 * schutz) { if (this.zufall() < 0.5) this.#melden(`${f.name}: Nachts war jemand am Zaun. Deine Wachen haben gehustet, da war er weg.`, 'info'); return; }
      const teil = 0.25 + 0.3 * this.zufall();
      if (f.zustand === 'reif') x.rest *= 1 - teil; else { f.reife *= 1 - teil; x.guete *= 1 - teil; }
      this.#melden(`${f.name}: Überfall! Ein Teil der Ernte ist weg.`, 'schlecht');
    }
  }

  #suchflug() {
    const p = this.#plan;
    if (!p) return;
    if (!p.gewarnt && p.wann - this.zeit < this.tag * 0.13 && this.dorf[p.karte] >= 55) { p.gewarnt = true; this.#melden(`Aus dem Dorf (${LAGE[p.karte]}): „Heute kommen Hubschrauber. Was reif ist, sollte weg.“`, 'schlecht'); }
    if (this.zeit < p.wann) return;
    this.#plan = null;
    if (zahl(this.imperium.gunst?.militaer, 0, 1e6, 0) > 0) { this.suche[p.karte] *= 0.6; return; }
    let bestes = null, max = 0;
    for (const [id, f] of this.felder) if (f.besitzer === 'ich' && f.karte === p.karte) { const s = this.#sichtbar(id, f) * (0.6 + 0.8 * this.zufall()); if (s > max) { max = s; bestes = [id, f]; } }
    if (!bestes || this.zufall() > 0.35 + max * 0.5) { this.suche[p.karte] *= 0.8; if (bestes) this.#melden(`Hubschrauber ${p.karte === 'plantage' ? 'über San Verde' : 'über dem Hochland'}. Sie sind weitergeflogen.`, 'info'); return; }
    const [id, f] = bestes, x = this.#feld.get(id);
    Object.assign(x, { rest: 0, uhr: 0, guete: 0 });
    Object.assign(f, { zustand: 'verbrannt', reife: 0 });
    this.suche[p.karte] *= 0.35;
    this.dorf[p.karte] = Math.max(0, this.dorf[p.karte] - 4);
    this.imperium.fahndungPlus?.(3);
    this.#geaendert.add(`feld:${id}`);
    this.#satz(id, f);
    this.#melden(`${f.name}: Das Militär hat es aus der Luft gefunden und abgebrannt.`, 'schlecht');
  }

  // --- Transport zurück ---

  /** San Verde liegt nah: Auf der kurzen Strecke geht doppelt so viel mit. */
  #mittel(m, von) {
    const w = m === 'boot' ? Math.min(3, bootStufe(this.imperium)) : zahl(this.imperium.wege?.[m], 0, 3, 0);
    return (m === 'miete' ? MITTEL.miete.platz : w ? WEGE[m].stufen[Math.floor(w) - 1].menge : 0) * (this.drei && von === 'plantage' ? 2 : 1);
  }
  #flugfrei(m) { return !this.fluege.some((f) => f.mittel === m); }

  #flugSchritt(f, dt) {
    if (f.ab > 0) { f.ab = Math.max(0, f.ab - dt); return; }
    if ((f.rest -= dt) > 0) return;
    this.fluege.splice(this.fluege.indexOf(f), 1);
    const s = this.imperium, m = MITTEL[f.mittel], eigen = f.mittel === 'flugzeug' && [...(s.bauten?.values?.() ?? [])].some((b) => b.besitzer === 'ich' && b.art === 'landebahn' && !(b.fertigIn > 0) && !(b.schaden >= 0.5)), gunst = zahl(s.gunst?.militaer, 0, 1e6, 0) > 0;
    const verlieren = (weg) => nehmen(f, weg, null, 'menge');
    const risiko = klemme(f.risiko ?? this.#risiko(f), 0.01, 0.6);
    if (this.zufall() < risiko) {
      const weg = Math.ceil(f.menge * (0.5 + 0.5 * this.zufall()));
      verlieren(weg);
      s.fahndungPlus?.(4);
      this.#melden(`${m.name} abgefangen: ${weg} Pakete sind verloren.`, 'schlecht');
    } else if (!eigen && f.mittel !== 'boot' && !gunst && this.zufall() < 0.12) {
      const weg = Math.ceil(f.menge * 0.3);
      verlieren(weg);
      this.#melden(`Der Zoll am Flugplatz wollte seinen Anteil: ${weg} Pakete.`, 'schlecht');
    }
    const n = Math.floor(f.menge), mix = mischung(f, 'menge');
    if (n < 1) return;
    const ort = eigen ? 'landebahn' : m.ort;
    if (s.logistik?.ankunft?.(ort, n, mix, true) !== true) { const halle = this.#zurueck(mix); this.#melden(`${m.name} ist da: ${n} Pakete liegen zu Hause${halle ? `, ${halle} davon in der Hafenhalle` : ''}.`, 'gut'); }
  }

  #risiko({ von, mittel, strecke, menge, nachts, wieder = 0 }) {
    const s = this.imperium;
    return STRECKEN[strecke].risiko * MITTEL[mittel].faktor * (nachts ? 0.7 : 1.1) * (1 + zahl(s.konto.fahndung, 0, 100, 0) / 120) * (0.7 + 0.3 * Math.sqrt(menge / 100)) * (this.anlagen[von].piste && mittel !== 'boot' ? 0.7 : 1) * (zahl(s.gunst?.militaer, 0, 1e6, 0) > 0 ? 0.4 : 1) * (1 + 0.35 * wieder);
  }

  // --- Befehle ---

  befehl(typ, daten, test = false) {
    if (typeof typ !== 'string' || !Object.hasOwn(BEFEHLE, typ)) return null;
    return this.#tun(typ, istObjekt(daten) ? daten : {}, test === true);
  }
  #tun(typ, d, test) { return BEFEHLE[typ](this, d, test, this.#innen); }

  // Zugang der Befehle zu den verborgenen Teilen, bleibt in diesem Modul
  #innen = {
    figur: (id) => this.#figur(id), nahe: (o) => this.#nahe(o), beiFeld: (id) => this.#beiFeld(id), imDorf: (k) => this.#imDorf(k), zahlen: (n, a) => this.#zahlen(n, a), reicht: (n, a) => this.#vorhanden(n, a),
    feld: (id) => this.#feld.get(id), pacht: this.#pacht, haende: this.#haende, uhr: this.#uhr, geaendert: this.#geaendert, rueck: this.#rueck, bezahlt: this.#bezahlt, raus: this.#raus,
    m: (v) => this.#m.get(v), auskunft: (v, f, a) => this.#auskunft(v, f, a), melden: (t, a) => this.#melden(t, a),
    uebernehmen: (id, pacht, p) => {
      const f = this.felder.get(id);
      Object.assign(f, { besitzer: 'ich', sorte: this.#feldsorte(f.karte), pacht, zustand: 'brach', reife: 0, ausbau: {}, arbeiter: [], verwalter: null });
      this.#feld.set(id, this.#neuesFeld()); this.#pacht.set(id, { p, t: this.ms, seit: this.zeit });
      this.#geaendert.add(`feld:${id}`); this.#bedarf(id, f, this.#feld.get(id)); this.#satz(id, f);
    },
    bestellen: (f, x) => this.#bestellen(f, x), reif: (id, f, x) => this.#reif(id, f, x), einbringen: (f, x, n) => this.#einbringen(f, x, n), leer: (f, x) => this.#leer(f, x), versorgen: (...a) => this.#versorgen(...a),
    neu: (id, f) => { const x = this.#feld.get(id); if (x) this.#bedarf(id, f, x); this.#satz(id, f); },
    weg: (id, f) => this.#feldWeg(id, f), platz: (m, von) => this.#mittel(m, von), frei: (m) => this.#flugfrei(m), risiko: (f) => this.#risiko(f), umsatz: (n) => { this.#umsatz += n; }, anker: (v) => this.#anker(v),
  };

  /** Höchstens vier Einträge ohne `mehr`, die wichtigsten zuerst. */
  moeglich(id) {
    if (typeof id !== 'string') return [];
    const liste = [], dazu = (befehl, daten, text, mehr = false) => {
      const r = this.#tun(befehl, daten, true);
      liste.push(klar({ befehl, daten, text, preis: r.preis, zahlart: r.zahlart, handlung: HANDLUNG[befehl], gesperrt: r.ok ? undefined : r.text, mehr: mehr || undefined }));
    };
    const karte = this.imperium.ich?.karte;
    if (this.felder.has(id)) this.#moeglichFeld(id, this.felder.get(id), dazu);
    else if (this.preise.has(id)) {
      for (const a of ['gras', 'lsd']) if (this.sorten[a].kunden.get(id).ich >= 1 || this.#dealer(schluessel(id, a))) for (const [mal, wort] of [[0.94, 'billiger'], [1.06, 'teurer']]) {
        const alt = this.sorten[a].preise.get(id), neu = Math.max(PREIS[0], mal < 1 ? Math.min(alt - 1, Math.round(alt * mal)) : Math.max(alt + 1, Math.round(alt * mal)));
        dazu('preisSetzen', { viertel: id, preis: neu, sorte: a }, `${SORTEN[a].name} ${wort}: ${dollar(neu)}`, true);
      }
      const p = this.preise.get(id), ein = Math.max(1, Math.round(p * 0.05));
      dazu('preisSetzen', { viertel: id, preis: p - ein }, `Billiger: ${dollar(p - ein)}`);
      dazu('preisSetzen', { viertel: id, preis: p + ein }, `Teurer: ${dollar(p + ein)}`);
      dazu('kundenFragen', { viertel: id }, 'Kunden nach der Konkurrenz fragen');
      for (const q of [1, 2, 3]) if (q !== this.qualitaet) dazu('qualitaetSetzen', { stufe: q }, `Güte überall: ${GUETE[q]}`, true);
      if (this.leiter.has(id)) dazu('zustaendig', { ziel: id, figur: null }, 'Preise wieder selbst machen', true);
    } else {
      const l = this.lieferantBei(id, karte);
      if (l && l !== 'hafen') {
        const q = LIEFERANTEN[l], platz = Math.max(q.mindest, passen(this.imperium.konto, zahl(this.imperium.maxWare, 1, 1e4, 40), q.sorte));
        const auf = q.karte === 'stadt' ? Math.min(platz, AUF_EINMAL) : platz;
        dazu('einkaufen', { lieferant: l, menge: auf }, `${auf} Pakete${this.drei ? ` ${SORTEN[q.sorte].name}` : ''} kaufen`);
        if (q.karte !== 'stadt') dazu('einkaufen', { lieferant: l, menge: 100, lager: true }, '100 Pakete fürs Lager hier kaufen');
      }
      if (this.drei && id === LIEFERANTEN.zutat.ort && karte === 'stadt') for (const n of [1, 5]) dazu('zutatKaufen', { menge: n }, `${n}× Nachschub fürs Labor kaufen`);
      if (id === 'dorf' && Object.hasOwn(GROESSE, karte ?? '')) for (const w of Object.keys(DORF)) if (this.anlagen[karte].hilfe[w] < 3) dazu('dorfHelfen', { was: w }, `${DORF[w].name} fürs Dorf bezahlen`, w !== 'brunnen');
      if (['labor', 'flugplatz'].includes(id) && Object.hasOwn(GROESSE, karte ?? '')) {
        const n = Math.floor(this.auslandsware[karte]), m = ['flugzeug', 'boot', 'miete'].find((x) => this.#mittel(x) && this.#flugfrei(x)) ?? 'miete', menge = Math.max(1, Math.min(n, passen({ menge: 0 }, this.#mittel(m, karte), mischung(this.auslandsware, karte), 'menge')));
        for (const st of Object.keys(STRECKEN)) dazu('flugPlanen', { von: karte, menge, zeit: 'nacht', strecke: st, mittel: m }, `${menge} Pakete heimschicken, ${STRECKEN[st].name}`, st === 'umweg');
        dazu('flugPlanen', { von: karte, menge, zeit: 'sofort', strecke: 'direkt', mittel: m }, `${menge} Pakete sofort heimschicken`, true);
        if (id === 'labor' && LABOR[this.anlagen[karte].labor + 1]) dazu('feldAusbauen', { karte, was: 'labor' }, 'Labor vergrößern');
        if (id === 'flugplatz' && !this.anlagen[karte].piste) dazu('feldAusbauen', { karte, was: 'flugplatz' }, 'Eigenen Feldflugplatz bauen', true);
      }
      if (id === 'klub' && karte === 'stadt') {
        for (const b of Object.keys(BANDEN)) if (this.#bandeAktiv(b)) dazu('grosshandel', { an: b, menge: Math.max(10, Math.min(40, Math.floor(davon(this.imperium.konto, 'schnee', 'lagerWare')))), preis: 14 }, `Im Großen verkaufen: ${BANDEN[b].name}`, b === 'docks');
        for (const a of this.angebote) if (!a.bezahlt) dazu('grosshandelAnnehmen', { id: a.id }, `${a.menge} Pakete von ${a.von} für ${dollar(a.menge * a.preis)}`, true);
      }
    }
    return liste;
  }

  #moeglichFeld(id, f, dazu) {
    if (f.besitzer !== 'ich') {
      if (!f.besitzer) dazu('feldPachten', { feld: id }, 'Pachten'), dazu('feldKaufen', { feld: id }, 'Kaufen');
      else { dazu('feldUeberfall', { feld: id }, 'Feld überfallen'); dazu('feldPachten', { feld: id, betrag: Math.round(GROESSE[f.karte].pacht * 2) }, 'Dem Bauern mehr Pacht bieten'); }
      return;
    }
    const b = f.bedarf, wahl = [];
    const o = (dringend, ...a) => wahl.push([dringend, a]);
    if (f.zustand === 'brach') o(9, 'feldBestellen', { feld: id }, 'Bestellen');
    if (f.zustand === 'reif' || (f.zustand === 'waechst' && f.reife >= 0.6)) o(f.zustand === 'reif' ? 8 : 1.2, 'feldErnten', { feld: id }, f.zustand === 'reif' ? 'Ernten' : 'Zu früh ernten');
    if (f.zustand !== 'verbrannt') {
      o(3 - 2.9 * b.wasser + (f.zustand === 'waechst' ? 1 : 0), 'feldVersorgen', { feld: id, was: 'wasser' }, 'Wasser bringen lassen');
      if (b.arbeiter < 1) o(3 - 2 * b.arbeiter + (f.zustand === 'reif' ? 2 : 0), 'feldVersorgen', { feld: id, was: 'arbeiter' }, 'Tagelöhner für heute');
      if (b.wachen < 1) o(2.8 - 2 * b.wachen, 'feldVersorgen', { feld: id, was: 'wachen' }, 'Wache für heute');
    }
    const p = this.#leute().find((x) => lebt(x) && x.karte === f.karte && x.id !== f.verwalter && !x.auftrag?.feld && EIGENE.includes(x.art));
    if (!f.verwalter && p) o(2.5, 'zustaendig', { ziel: id, figur: p.id }, `${p.name} kümmert sich`);
    wahl.sort((x, y) => y[0] - x[0]).forEach(([, a], i) => dazu(...a, i > 3));
    const viele = wahl.length > 3;
    if (!f.pacht) for (const a of Object.keys(AUSBAU)) if (!f.ausbau[a]) dazu('feldAusbauen', { feld: id, was: a }, `${AUSBAU[a].name}: ${AUSBAU[a].text}`, true);
    if (p && ['arbeiter', 'kaempfer'].includes(p.art)) dazu('feldArbeiter', { feld: id, figur: p.id }, `${p.name} hier fest einteilen`, viele);
    if (f.verwalter) dazu('zustaendig', { ziel: id, figur: null }, 'Verwalter ablösen', true);
    dazu('feldAbgeben', { feld: id }, f.pacht ? 'Pacht beenden' : 'Verkaufen', true);
  }

  // --- Mehrspieler ---

  netzRaus() { return this.#raus.splice(0); }

  #erlaubt(wer, art, menge, fenster) {
    const key = `${art}|${wer}`, z = this.#raten.get(key);
    if (this.#raten.size > 200) this.#raten.clear();
    if (!z || this.zeit - z.seit > fenster) { this.#raten.set(key, { seit: this.zeit, n: 1 }); return true; }
    return ++z.n <= menge;
  }

  netzRein(name, daten, vonId) {
    if (name !== 'markt') return false;
    const s = this.imperium, von = saubererText(s.fremde?.get?.(vonId)?.name, 24);
    if (!istObjekt(daten) || !von || von === s.name || daten.an !== s.name || !this.#erlaubt(von, 'alles', 30, 60)) return true;
    const nr = ganz(daten.nr, 0, 1e9, -1);
    if (daten.was === 'angebot') {
      const menge = ganz(daten.menge, 0, 500, 0), preis = rund(zahl(daten.preis, 0, 200, 0), 1);
      if (menge < 1 || preis < 1 || nr < 0 || this.angebote.length >= 6 || this.angebote.filter((a) => a.von === von).length >= 2 || !this.#erlaubt(von, 'angebot', 4, 120)) return true;
      const sorte = this.drei && istSorte(daten.sorte) ? daten.sorte : 'schnee';
      this.angebote.push({ id: `a${++this.nummer}`, nr, von, menge, preis, sorte, bis: this.zeit + 90 });
      this.#melden(`${von} bietet dir ${menge} Pakete${sorte === 'schnee' ? '' : ` ${SORTEN[sorte].name}`} für zusammen ${dollar(menge * preis)} an.`, 'info');
    } else if (daten.was === 'annahme' || daten.was === 'absage') {
      const i = this.verkaeufe.findIndex((a) => a.nr === nr && a.an === von);
      if (i < 0) return true;
      const [a] = this.verkaeufe.splice(i, 1);
      if (daten.was === 'absage') { this.#zurueck({ [a.sorte]: a.menge }); this.#melden(`${von} will deine Ware nicht.`, 'info'); return true; }
      this.#kasse(a.menge * a.preis);
      this.#raus.push({ name: 'markt', daten: { was: 'lieferung', an: von, nr, menge: a.menge } });
      s.zaehlen?.('grosshandel', a.menge); s.zaehlen?.('wareVerkauft', a.menge); s.zaehlen?.('geldVerdient', a.menge * a.preis); s.buch?.buchen('grosshandel', a.menge * a.preis, von);
      if (a.sorte === 'schnee') this.#umsatz += a.menge * 0.3;
      this.#melden(`${von} kauft ${a.menge} Pakete. ${dollar(a.menge * a.preis)} liegen zu Hause.`, 'gut');
    } else if (daten.was === 'lieferung') {
      const i = this.angebote.findIndex((a) => a.nr === nr && a.von === von && a.bezahlt);
      if (i < 0) return true;
      const [a] = this.angebote.splice(i, 1);
      this.#zurueck({ [a.sorte]: a.menge });
      this.#melden(`${a.menge} Pakete von ${von} liegen zu Hause.`, 'gut');
    } else if (daten.was === 'raub') this.#fremderRaub(daten, von, vonId);
    else if (daten.was === 'raubgut') {
      const id = kurzeId(daten.feld), f = id && this.felder.get(id);
      if (!f || !(this.#rueck.get(id) > this.zeit) || f.besitzer !== von) return true;
      this.#rueck.delete(id);
      const n = Math.min(ganz(daten.menge, 0, 120, 0), LAGERPLATZ - this.rohware[f.karte]);
      if (n > 0) geben(this.rohware, { [f.sorte]: n }, f.karte);
      this.#melden(n > 0 ? 'Der Überfall hat sich gelohnt. Die Säcke stehen im Labor.' : 'Die Wachen waren schneller. Nichts zu holen.', n > 0 ? 'gut' : 'schlecht');
    }
    return true;
  }

  /** Jemand steht an meinem Feld und greift zu. Über den Schaden entscheide ich. */
  #fremderRaub(d, von, vonId) {
    const id = kurzeId(d.feld), f = id && this.felder.get(id), x = this.#feld.get(id);
    if (!f || f.besitzer !== 'ich' || !x || !this.#erlaubt(von, 'raub', 1, 120)) return;
    const leute = this.imperium.fremde.get(vonId)?.figuren;
    if (!Array.isArray(leute) || !leute.some((g) => istObjekt(g) && g.karte === f.karte && abstand(g, f) < BEI_FELD * 1.6)) return;
    let n = 0;
    if (f.zustand === 'reif' && this.zufall() > 0.75 * f.bedarf.wachen) { n = Math.min(120, Math.floor(x.rest * (0.3 + 0.3 * this.zufall()))); x.rest -= n; }
    this.#raus.push({ name: 'markt', daten: { was: 'raubgut', an: von, feld: id, menge: n } });
    this.#melden(n ? `${f.name}: ${von} hat einen Teil der Ernte mitgenommen.` : `${f.name}: Deine Leute haben ${von} vom Zaun gejagt.`, n ? 'schlecht' : 'gut');
  }

  gebietRaus() {
    const aus = [], name = String(this.imperium.name ?? '');
    for (const key of this.#geaendert) {
      const [art, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
      if (art === 'vorrat') { const v = this.#vorrat.get(id); aus.push({ id: key, wert: { m: rund(v.m, 1), t: v.t, k: v.k } }); } else if (art === 'markt') {
        const m = this.#m.get(id), a = [...(this.#fremd.get(id) ?? [])].filter(([, f]) => this.ms - f.t < 600000).slice(0, 24).map(([n, f]) => [n, [f.n, f.p, f.q, f.v, f.d, f.t]]);
        a.push([name, [rund(m.n.ich, 1), rund(m.preis, 1), rund(m.qual, 1), rund(m.verl, 2), this.#dealer(id), this.ms]]);
        aus.push({ id: key, wert: { a: Object.fromEntries(a) } });
      } else if (art === 'feld') {
        const f = this.felder.get(id), p = this.#pacht.get(id);
        if (f.besitzer === 'ich') aus.push({ id: key, wert: { b: name, a: f.pacht ? 'pacht' : 'kauf', p: f.pacht ? p.p : 0, z: f.zustand, t: p.t } });
        else if (!f.besitzer) aus.push({ id: key, wert: null });
      }
    }
    this.#geaendert.clear();
    return aus;
  }

  gebietRein(key, wertRein) {
    if (typeof key !== 'string') return false;
    const i = key.indexOf(':'), art = key.slice(0, i), id = key.slice(i + 1);
    if (art === 'vorrat') { if (Object.hasOwn(LIEFERANTEN, id)) this.#vorratRein(id, wertRein); return true; }
    if (art === 'markt') { if (this.#m.has(id)) this.#marktRein(id, wertRein); return true; }
    if (art === 'feld') { if (this.felder.has(id)) this.#feldRein(id, wertRein); return true; }
    return false;
  }

  #vorratRein(id, w) {
    const l = LIEFERANTEN[id], alt = this.#vorrat.get(id), jetzt = this.ms;
    if (!istObjekt(w) || !Number.isFinite(w.m) || !Number.isFinite(w.t)) return;
    const k = (Array.isArray(w.k) ? w.k : []).filter((x) => typeof x === 'string' && x.length <= 16).slice(-6), t = klemme(w.t, 0, jetzt);
    // Eigene Käufe, die der andere noch nicht kannte, dürfen nicht verschwinden
    const fehlt = this.#kaeufe.filter((x) => x.l === id && jetzt - x.t < 20000 && !k.includes(x.id) && x.t >= t - 5000);
    if (t < alt.t && !fehlt.length) return;
    if (t < alt.t - 5000) return;
    let m = klemme(w.m, 0, l.max);
    m = Math.min(l.max, m + this.#nachschub(id, t, jetzt));
    for (const x of fehlt) m -= x.n;
    this.#vorrat.set(id, { m: Math.max(0, m), t: jetzt, k: [...k, ...fehlt.map((x) => x.id)].slice(-6) });
    if (fehlt.length && this.#erlaubt(id, 'nochmal', 6, 60)) this.#geaendert.add(`vorrat:${id}`);
    this.#lieferantenZeigen();
  }

  #marktRein(v, w) {
    const a = istObjekt(w) && istObjekt(w.a) ? w.a : {}, jetzt = this.ms, ich = String(this.imperium.name ?? ''), { alle } = TEIL.get(v);
    if (!this.#fremd.has(v)) this.#fremd.set(v, new Map());
    const liste = this.#fremd.get(v);
    for (const [roh, x] of Object.entries(a).slice(0, 25)) {
      const name = saubererText(roh, 24);
      if (!name || name === ich || !Array.isArray(x) || !x.slice(0, 6).every(Number.isFinite) || x.length < 6) continue;
      const t = Math.min(jetzt, x[5]), alt = liste.get(name);
      if (jetzt - t > 600000 || (alt && t <= alt.t) || (!alt && liste.size >= 24)) continue;
      liste.set(name, { n: klemme(x[0], 0, alle * 0.85), p: klemme(x[1], ...PREIS), q: klemme(x[2], 1, 3), v: klemme(x[3], 0, 1), d: Math.round(klemme(x[4], 0, 12)), t });
    }
    for (const [name, f] of liste) if (jetzt - f.t > 600000) liste.delete(name);
  }

  #feldRein(id, w) {
    const f = this.felder.get(id), meins = this.#pacht.get(id), ich = String(this.imperium.name ?? '');
    if (!istObjekt(w)) { if (f.besitzer === 'ich') this.#geaendert.add(`feld:${id}`); else { Object.assign(f, { besitzer: null, pacht: false, zustand: 'brach', reife: 0 }); this.#pacht.delete(id); this.#satz(id, f); } return; }
    const b = saubererText(w.b, 24);
    if (!b || b === ich || b === 'ich') return;
    const pacht = w.a === 'pacht', p = zahl(w.p, 0, 1e5, 0), t = klemme(zahl(w.t, 0, 1e15, 0), 0, this.ms);
    if (f.besitzer === 'ich') {
      const da = [...(this.imperium.fremde?.values?.() ?? [])].some((x) => saubererText(x?.name, 24) === b);
      const zugleich = this.zeit - meins.seit < 20 && this.ms - t < 40000 && (t < meins.t || (t === meins.t && b < ich)), ueberboten = f.pacht && pacht && p >= meins.p * 1.3 && t > meins.t;
      if (!da || !(zugleich || ueberboten) || !this.#erlaubt(b, 'feld', 1, 60)) { this.#geaendert.add(`feld:${id}`); return; }
      if (zugleich) this.imperium.gutschreiben?.(meins.p, f.pacht ? 'bar' : 'bank');
      this.#melden(zugleich ? `${f.name}: ${b} war schneller. Dein Geld ist zurück.` : `${f.name}: Der Bauer hat ein besseres Angebot bekommen und nimmt sein Land zurück.`, 'schlecht');
      this.#feldWeg(id, f);
      this.#geaendert.delete(`feld:${id}`);
    }
    this.#pacht.set(id, { p, t, seit: -99 });
    Object.assign(f, { besitzer: b, pacht, zustand: ['brach', 'bestellt', 'waechst', 'reif', 'verbrannt'].includes(w.z) ? w.z : 'brach', reife: { waechst: 0.5, reif: 1 }[w.z] ?? 0 });
    this.#satz(id, f);
  }

  // --- Spielstand ---

  stand() {
    const zeit = this.zeit, r = (o, n = 2) => Object.fromEntries(Object.entries(o).filter(([, x]) => x).map(([k, x]) => [k, rund(x, n)]));
    return {
      qualitaet: this.qualitaet, nummer: this.nummer, umsatz: rund(this.#umsatz, 1), preise: Object.fromEntries(this.preise), sorten: Object.fromEntries(['gras', 'lsd'].map((a) => [a, Object.fromEntries([...this.sorten[a].preise].filter(([v, p]) => p !== vorgabe(v, a)))])), selbst: [...this.selbst], abweichung: [...this.abweichung].filter(([id]) => this.#figur(id)).slice(0, 40), leiter: Object.fromEntries(this.leiter),
      vorrat: Object.fromEntries([...this.#vorrat].filter(([id]) => this.gibtEs(id)).map(([id, v]) => [id, [rund(v.m, 1), v.t]])), beziehung: r(this.beziehung), abhaengig: r(this.abhaengig, 1), bezahlt: Object.fromEntries(this.#bezahlt),
      viertel: Object.fromEntries([...this.#m].filter(([v, m]) => TEIL.get(v).sorte === 'schnee' || m.n.ich >= 0.05).map(([v, m]) => {
        const n = {};
        for (const [a, x] of Object.entries(m.n)) if (a.startsWith('s:')) n.andere = (n.andere ?? 0) + x; else n[a] = (n[a] ?? 0) + x;
        return [v, { n: Object.fromEntries(Object.entries(n).map(([a, x]) => [a, rund(x, 3)])), preis: rund(m.preis, 2), qual: rund(m.qual, 2), verl: rund(m.verl, 2), groll: rund(m.groll, 2), treue: rund(m.treue, 2), betrieb: m.seit ? [rund(m.betrieb, 1), Math.round(m.seit)] : undefined, vorher: rund(m.vorher, 1), krieg: Object.fromEntries(Object.entries(m.krieg).filter(([, t]) => t > zeit).map(([b, t]) => [b, Math.round(t - zeit)])), reiz: r(m.reiz) }];
      })),
      ausland: Object.fromEntries(Object.keys(GROESSE).map((k) => [k, { roh: rund(this.rohware[k], 2), rohSorten: sortenRaus(this.rohware, k), ware: rund(this.auslandsware[k], 2), wareSorten: sortenRaus(this.auslandsware, k), dorf: rund(this.dorf[k], 1), suche: rund(this.suche[k], 1), ...this.anlagen[k] }])),
      felder: Object.fromEntries([...this.felder].filter(([, f]) => f.besitzer === 'ich').map(([id, f]) => {
        const x = this.#feld.get(id), p = this.#pacht.get(id);
        return [id, { b: 'ich', s: f.sorte, pacht: f.pacht || undefined, z: f.zustand, r: rund(f.reife, 3), v: f.verwalter ?? undefined, a: Object.keys(f.ausbau), l: f.arbeiter, w: rund(x.wasser, 2), g: rund(x.guete, 3), m: rund(x.rest, 1), u: Math.round(Math.min(1e4, x.uhr)), h: [x.helfer, Math.max(0, Math.round(x.helferBis - zeit)), x.wachen, Math.max(0, Math.round(x.wachenBis - zeit))], p: p.p, t: p.t }];
      })),
      letzteStrecke: this.letzteStrecke, fluege: this.fluege.map(({ risiko, id, ...f }) => ({ ...f, ab: rund(f.ab), rest: rund(f.rest) })),
      verkaeufe: this.verkaeufe.map(({ menge, sorte }) => ({ menge, sorte })), wartet: this.angebote.filter((a) => a.bezahlt).map((a) => ({ summe: a.bezahlt })),
    };
  }
}

// --- Befehle: (markt, daten, test, innen). `test` prüft nur und nennt den Preis. ---

const GUETE = { 1: 'billig', 2: 'ordentlich', 3: 'erste Wahl' };
const HANDLUNG = { einkaufen: 'kaufen', feldKaufen: 'kaufen', feldPachten: 'bezahlen', feldVersorgen: 'bezahlen', dorfHelfen: 'bezahlen', feldBestellen: 'bringen', feldErnten: 'holen', kundenFragen: 'reden', feldUeberfall: 'angreifen', grosshandel: 'verkaufen' };

/** Preis prüfen: gibt eine Absage zurück oder null. */
const teuer = (x, preis, zahlart) => (x.reicht(preis, zahlart) ? null : nein(`Kostet ${dollar(preis)} ${zahlart === 'bank' ? 'von der Bank' : 'bar'}.`, { preis, zahlart }));
const meinFeld = (m, d) => { const f = typeof d.feld === 'string' ? m.felder.get(d.feld) : null; return f?.besitzer === 'ich' ? f : null; };

const BEFEHLE = {
  preisSetzen(m, d, test) {
    if (d.auto === true && m.preise.has(d.viertel)) {
      if (test) return ja();
      for (const a of ALLE_SORTEN) m.selbst.delete(schluessel(d.viertel, a));
      m.richtenJetzt(d.viertel);
      return ja('Deine Dealer finden den Preis ab jetzt selbst.');
    }
    const p = zahl(d.preis, ...PREIS, NaN);
    const sorte = istSorte(d.sorte) ? d.sorte : 'schnee', { preise } = m.sorten[sorte];
    if (!m.preise.has(d.viertel) || !Number.isFinite(p)) return nein('Welcher Preis, und wo?');
    if (d.figur !== undefined && sorte !== 'schnee') return nein('Eigene Preise je Dealer gibt es nur für Schnee.');
    if (test) return ja();
    const preis = rund(p, 1);
    if (d.figur !== undefined) {
      const f = m.imperium.figuren?.get?.(d.figur);
      if (f?.besitzer !== 'ich' || f.art !== 'dealer') return nein('Das ist keiner von deinen Dealern.');
      if (preis === m.preise.get(d.viertel)) m.abweichung.delete(f.id); else if (m.abweichung.size < 40 || m.abweichung.has(f.id)) m.abweichung.set(f.id, preis);
      return ja(`${f.name} verlangt ab jetzt ${dollar(preis)}.`);
    }
    preise.set(d.viertel, preis);
    m.selbst.add(schluessel(d.viertel, sorte));
    m.leiter.delete(d.viertel);
    return ja(`${viertelname(schluessel(d.viertel, sorte))}: ab jetzt ${dollar(preis)} das Paket.`);
  },

  qualitaetSetzen(m, d, test) {
    if (![1, 2, 3].includes(d.stufe)) return nein('Es gibt drei Stufen.');
    if (test) return ja();
    m.qualitaet = d.stufe;
    return ja(`Ab jetzt: ${GUETE[d.stufe]}. Die Kundschaft wird es merken.`);
  },

  kundenFragen(m, d, test, x) {
    const i = m.imperium.ich, v = i?.karte === 'stadt' ? viertelBei('stadt', i.x, i.y)?.id : null, mehr = { preis: 15, zahlart: 'bar' };
    if (!m.preise.has(d.viertel ?? v)) return nein('Hier gibt es keine Kundschaft.');
    if (d.viertel && v !== d.viertel) return nein('Dafür musst du im Viertel sein.', mehr);
    if (x.uhr.fragen > m.zeit) return nein('Gerade ist niemand gesprächig.', mehr);
    const zu = teuer(x, 15, 'bar');
    if (zu) return zu;
    if (test) return ja('', mehr);
    x.zahlen(15, 'bar');
    x.uhr.fragen = m.zeit + 20;
    return ja(x.auskunft(v, 0.09, istSorte(d.sorte) ? d.sorte : 'schnee').text);
  },

  /** Für den Spieler oder, über alsFigur, für jemanden, der beim Lieferanten steht. Wie viel eine Figur trägt, begrenzt der Aufrufer. */
  einkaufen(m, d, test, x) {
    const s = m.imperium, ich = s.ich, id = d.lieferant ?? (Object.keys(LIEFERANTEN).find((i) => LIEFERANTEN[i].sorte === d.sorte && m.gibtEs(i) && LIEFERANTEN[i].karte === ich?.karte && x.nahe(LIEFERANTEN[i].ort))) ?? 'hafen', l = wert(LIEFERANTEN, id);
    if (!l || !m.gibtEs(id) || !l.ort || !l.sorte) return nein('Den kennt hier keiner.');
    if (ich?.karte !== l.karte || !x.nahe(l.ort)) return nein('Geh näher ran.', { zuWeit: true });
    const lager = d.lager === true && Object.hasOwn(GROESSE, l.karte), platz = lager ? LAGERPLATZ - m.auslandsware[l.karte] : ich.art === 'spieler' ? passen(s.konto, zahl(s.maxWare, 0, 1e5, 40), l.sorte) : 500;
    if (platz < 1) return nein('Mehr kann man nicht tragen.');
    const q = m.einkauf(id, Math.min(platz, l.karte === 'stadt' ? AUF_EINMAL : platz, ganz(d.menge, 1, 1e6, l.mindest)), { aufpreis: d.aufpreis === true }), mehr = { preis: q.summe, zahlart: 'bar', menge: q.moeglich };
    if (!q.moeglich) return nein(q.text);
    const zu = teuer(x, q.summe, 'bar');
    if (zu) return zu;
    if (test) return ja('', mehr);
    x.zahlen(q.summe, 'bar');
    m.entnehmen(id, q.moeglich);
    if (lager) geben(m.auslandsware, { [l.sorte]: q.moeglich }, l.karte); else geben(s.konto, { [l.sorte]: q.moeglich });
    s.zaehlen?.('gekauft', q.moeglich);
    return ja(`${q.moeglich} Pakete für ${dollar(q.summe)} gekauft.`, mehr);
  },

  /** Nachschub fürs Labor: selten, teuer, und mehr sagt darüber keiner. */
  zutatKaufen(m, d, test, x) {
    const s = m.imperium, l = LIEFERANTEN.zutat;
    if (s.ich?.karte !== l.karte || !x.nahe(l.ort)) return nein('Geh näher ran.', { zuWeit: true });
    if (!m.gibtEs('zutat') || !m.daHeute('zutat')) return nein(`${l.name} ist heute nicht da.`);
    const q = m.einkauf('zutat', ganz(d.menge, 1, 100, 1)), mehr = { preis: q.summe, zahlart: 'bar', menge: q.moeglich };
    if (!q.moeglich) return nein(q.text);
    const zu = teuer(x, q.summe, 'bar');
    if (zu) return zu;
    if (test) return ja('', mehr);
    x.zahlen(q.summe, 'bar');
    m.entnehmen('zutat', q.moeglich);
    s.konto.zutat = zahl(s.konto.zutat, 0, 1e4, 0) + q.moeglich;
    return ja(`${q.moeglich}× Nachschub fürs Labor für ${dollar(q.summe)}.`, mehr);
  },

  feldKaufen(m, d, test, x) {
    const f = typeof d.feld === 'string' ? m.felder.get(d.feld) : null;
    if (!f) return nein('Dieses Feld gibt es nicht.');
    if (f.besitzer === 'ich' && !f.pacht) return nein('Gehört dir schon.');
    if (f.besitzer && f.besitzer !== 'ich') return nein('Das ist vergeben.');
    const preis = m.feldpreis(d.feld), mehr = { preis, zahlart: 'bank' };
    if (!x.beiFeld(d.feld)) return nein('Dafür musst du aufs Feld oder ins Dorf.', mehr);
    const zu = teuer(x, preis, 'bank');
    if (zu) return zu;
    if (test) return ja('', mehr);
    x.zahlen(preis, 'bank');
    if (f.besitzer === 'ich') { f.pacht = false; x.pacht.get(d.feld).p = preis; x.geaendert.add(`feld:${d.feld}`); } else x.uebernehmen(d.feld, false, preis);
    return ja(`${f.name} gehört dir.`);
  },

  feldPachten(m, d, test, x) {
    const f = typeof d.feld === 'string' ? m.felder.get(d.feld) : null;
    if (!f) return nein('Dieses Feld gibt es nicht.');
    if (f.besitzer === 'ich') return nein('Hast du schon.');
    if (f.besitzer && !f.pacht) return nein('Das ist verkauft, da hilft keine Pacht.');
    const ueblich = m.feldpreis(d.feld, 'pacht'), preis = Math.max(ueblich, ganz(d.betrag, 0, 1e5, 0)), mehr = { preis, zahlart: 'bar' };
    if (!x.beiFeld(d.feld)) return nein('Dafür musst du aufs Feld oder ins Dorf.', mehr);
    const zu = teuer(x, preis, 'bar');
    if (zu) return zu;
    if (test) return ja('', mehr);
    // Was der andere zahlt, sagt der Bauer nicht, nur dass es nicht reicht
    if (f.besitzer && preis < (x.pacht.get(d.feld)?.p ?? 0) * 1.3) return nein('Der Bauer schüttelt den Kopf. Er hat schon einen Pächter, da muss mehr kommen.', mehr);
    x.zahlen(preis, 'bar');
    x.uebernehmen(d.feld, true, preis);
    return ja(`${f.name} ist gepachtet, ${dollar(preis)} am Tag, bar.`);
  },

  feldAbgeben(m, d, test, x) {
    const f = meinFeld(m, d);
    if (!f) return nein('Das ist nicht dein Feld.');
    if (test) return ja();
    const geld = f.pacht ? 0 : Math.round(x.pacht.get(d.feld).p * 0.6);
    x.weg(d.feld, f);
    if (geld) m.imperium.gutschreiben?.(geld, 'bank');
    return ja(geld ? `Verkauft für ${dollar(geld)}.` : 'Die Pacht ist beendet.');
  },

  feldBestellen(m, d, test, x) {
    const f = meinFeld(m, d);
    if (!f) return nein('Das ist nicht dein Feld.');
    const preis = GROESSE[f.karte].saat, mehr = { preis, zahlart: 'bar' };
    if (f.zustand !== 'brach') return nein('Hier gibt es gerade nichts zu bestellen.');
    if (!x.beiFeld(d.feld)) return nein('Geh näher ran.', { ...mehr, zuWeit: true });
    const zu = teuer(x, preis, 'bar');
    if (zu) return zu;
    if (test) return ja('', mehr);
    x.zahlen(preis, 'bar');
    x.bestellen(f, x.feld(d.feld)); x.neu(d.feld, f); x.geaendert.add(`feld:${d.feld}`);
    return ja(`${f.name} ist bestellt.`);
  },

  feldErnten(m, d, test, x) {
    const f = meinFeld(m, d), wer = m.imperium.ich?.id;
    if (!f) return nein('Das ist nicht dein Feld.');
    if (f.zustand !== 'reif' && !(f.zustand === 'waechst' && f.reife >= 0.6)) return nein('Noch nichts zu ernten.');
    if (!x.beiFeld(d.feld)) return nein('Geh näher ran.', { zuWeit: true });
    if (x.haende.get(wer) > m.zeit) return nein('Kurz durchatmen.');
    if (m.rohware[f.karte] >= LAGERPLATZ) return nein('Das Lager am Labor ist voll.');
    if (test) return ja();
    const y = x.feld(d.feld);
    if (f.zustand !== 'reif') x.reif(d.feld, f, y);
    x.haende.set(wer, m.zeit + 6);
    const n = x.einbringen(f, y, HAENDEVOLL * UEPPIG[f.sorte]);
    if (y.rest < 0.5) { x.leer(f, y); x.geaendert.add(`feld:${d.feld}`); }
    x.neu(d.feld, f);
    return ja(`${Math.round(n)} Säcke eingebracht.`);
  },

  feldVersorgen(m, d, test, x) {
    const f = meinFeld(m, d), was = d.was;
    if (!f) return nein('Das ist nicht dein Feld.');
    if (wert(TAGELOHN, was) === undefined) return nein('Was fehlt denn?');
    const g = GROESSE[f.karte], n = was === 'wasser' ? 1 : ganz(d.menge, 1, 4, 1), preis = TAGELOHN[was] * n, mehr = { preis, zahlart: 'bar' }, y = x.feld(d.feld);
    if (was === 'wasser' ? y.wasser > 0.95 : (was === 'arbeiter' ? y.helfer : y.wachen) + n > Math.max(6, g[was])) return nein('Mehr braucht es hier nicht.');
    if (!x.beiFeld(d.feld)) return nein('Geh näher ran.', { ...mehr, zuWeit: true });
    const zu = teuer(x, preis, 'bar');
    if (zu) return zu;
    if (test) return ja('', mehr);
    x.versorgen(f, y, was, n, 1, (p) => x.zahlen(p, 'bar'));
    x.neu(d.feld, f);
    return ja({ wasser: 'Der Tankwagen kommt.', arbeiter: 'Für heute sind mehr Hände da.', wachen: 'Für heute passt jemand auf.' }[was]);
  },

  feldArbeiter(m, d, test, x) {
    const f = meinFeld(m, d), p = x.figur(d.figur);
    if (!f) return nein('Das ist nicht dein Feld.');
    if (p?.besitzer !== 'ich' || !['arbeiter', 'kaempfer'].includes(p.art)) return nein('Hier braucht es Arbeiter oder Kämpfer von dir.');
    if (d.weg === true) { if (test) return ja(); f.arbeiter = f.arbeiter.filter((a) => a !== p.id); if (p.auftrag?.feld === d.feld) p.auftrag = { typ: 'warten' }; x.neu(d.feld, f); return ja(`${p.name} hat hier frei.`); }
    if (f.arbeiter.length >= 8) return nein('Mehr Leute stehen sich nur im Weg.');
    if (test) return ja();
    for (const g of m.felder.values()) if (g !== f) g.arbeiter = g.arbeiter.filter((a) => a !== p.id);
    p.auftrag = { typ: 'produzieren', feld: d.feld };
    if (!f.arbeiter.includes(p.id)) f.arbeiter.push(p.id);
    x.neu(d.feld, f);
    return ja(`${p.name} ${p.art === 'kaempfer' ? 'bewacht' : 'arbeitet auf'} ${f.name}.`);
  },

  feldAusbauen(m, d, test, x) {
    const s = m.imperium;
    if (d.was === 'labor' || d.was === 'flugplatz') {
      const k = typeof d.feld === 'string' ? m.felder.get(d.feld)?.karte : d.karte;
      if (typeof k !== 'string' || !Object.hasOwn(GROESSE, k)) return nein('Wo denn?');
      const a = m.anlagen[k], n = LABOR[a.labor + 1], preis = d.was === 'labor' ? n?.preis : a.piste ? undefined : FELDPISTE, mehr = { preis, zahlart: 'bank' };
      if (!preis) return nein('Mehr geht nicht.');
      if (s.ich?.karte !== k) return nein('Dafür musst du dort sein.', mehr);
      const zu = teuer(x, preis, 'bank');
      if (zu) return zu;
      if (test) return ja('', mehr);
      x.zahlen(preis, 'bank');
      if (d.was === 'labor') a.labor++; else a.piste = true;
      return ja(d.was === 'labor' ? `Das Labor schafft jetzt ${LABOR[a.labor].tag} Pakete am Tag.` : 'Dein Feldflugplatz ist fertig. Der Zoll weiß nichts davon.');
    }
    const f = meinFeld(m, d), a = wert(AUSBAU, d.was);
    if (!f || !a) return nein(f ? 'Das kann man hier nicht bauen.' : 'Das ist nicht dein Feld.');
    if (f.pacht) return nein('Auf gepachtetem Land baut man nicht.');
    if (f.ausbau[d.was]) return nein('Gibt es hier schon.');
    const preis = a.preis * (f.karte === 'hochland' ? 2 : 1), mehr = { preis, zahlart: 'bank' };
    if (!x.beiFeld(d.feld)) return nein('Geh näher ran.', mehr);
    const zu = teuer(x, preis, 'bank');
    if (zu) return zu;
    if (test) return ja('', mehr);
    x.zahlen(preis, 'bank');
    f.ausbau[d.was] = true;
    x.neu(d.feld, f);
    return ja(`${a.name}: fertig.`);
  },

  /** Nur Felder und Viertel; für alles andere null, damit das nächste Modul gefragt wird. */
  zustaendig(m, d, test, x) {
    const f = typeof d.ziel === 'string' ? m.felder.get(d.ziel) : null, viertel = !f && m.preise.has(d.ziel);
    if (!f && !viertel) return null;
    if (f && f.besitzer !== 'ich') return nein('Das ist nicht dein Feld.');
    if (d.figur === null || d.figur === undefined) { if (!test) { if (f) f.verwalter = null; else m.leiter.delete(d.ziel); } return ja('Ab jetzt kümmerst du dich selbst.'); }
    const p = x.figur(d.figur);
    if (p?.besitzer !== 'ich' || p.art === 'spieler') return nein('Das ist keiner von deinen Leuten.');
    if (viertel && p.art !== 'dealer') return nein('Preise macht nur ein Dealer.');
    if (test) return ja();
    if (viertel) { m.leiter.set(d.ziel, p.id); return ja(`${p.name} macht ab jetzt die Preise: ${viertelname(d.ziel)}.`); }
    for (const g of m.felder.values()) if (g.verwalter === p.id && g.karte !== f.karte) g.verwalter = null;
    if ([...m.felder.values()].filter((g) => g !== f && g.verwalter === p.id).length >= 4) return nein(`${p.name} hat schon genug Felder.`);
    f.verwalter = p.id;
    if (p.karte !== f.karte || !p.auftrag?.feld) p.auftrag = { typ: 'produzieren', feld: d.ziel };
    return ja(`${p.name} kümmert sich ab jetzt um ${f.name}. Geld kommt von zu Hause.`);
  },

  dorfHelfen(m, d, test, x) {
    const k = m.imperium.ich?.karte, w = wert(DORF, d.was);
    if (!w || !Object.hasOwn(GROESSE, k ?? '')) return nein('Hier gibt es kein Dorf.');
    const n = m.anlagen[k].hilfe[d.was], preis = Math.round((w.preis * 1.8 ** n) / 100) * 100, mehr = { preis, zahlart: 'bar' };
    if (n >= 3) return nein('Davon hat das Dorf genug.');
    if (!x.imDorf(k)) return nein('Dafür musst du ins Dorf.', mehr);
    const zu = teuer(x, preis, 'bar');
    if (zu) return zu;
    if (test) return ja('', mehr);
    x.zahlen(preis, 'bar');
    m.anlagen[k].hilfe[d.was]++;
    m.dorf[k] = Math.min(100, m.dorf[k] + w.plus);
    m.suche[k] *= 0.8;
    return ja(`${w.name}: Das Dorf feiert. Dich hat dort nie jemand gesehen.`);
  },

  feldUeberfall(m, d, test, x) {
    const f = typeof d.feld === 'string' ? m.felder.get(d.feld) : null, s = m.imperium, p = PARZELLEN.get(d.feld);
    if (!f?.besitzer || f.besitzer === 'ich') return nein('Hier gibt es nichts zu holen.');
    if (s.ich?.karte !== f.karte || abstand(s.ich, p) > BEI_FELD) return nein('Geh näher ran.', { zuWeit: true });
    if (x.uhr.raub > m.zeit) return nein('Erst mal Gras drüber wachsen lassen.');
    if (![...(s.fremde?.values?.() ?? [])].some((g) => g?.name === f.besitzer)) return nein('Alles verrammelt. Der Besitzer ist verreist.');
    if (test) return ja();
    x.uhr.raub = m.zeit + 120;
    x.rueck.set(d.feld, m.zeit + 20);
    x.raus.push({ name: 'markt', daten: { was: 'raub', an: f.besitzer, feld: d.feld } });
    s.fahndungPlus?.(2);
    return ja('Über den Zaun, schnell.');
  },

  flugPlanen(m, d, test, x) {
    const k = typeof d.von !== 'string' ? null : Object.hasOwn(GROESSE, d.von) ? d.von : m.felder.get(d.von)?.karte ?? null, st = wert(STRECKEN, d.strecke ?? 'direkt'), s = m.imperium;
    if (!k || !st) return nein('Von wo, und wie?');
    const mittel = wert(MITTEL, d.mittel) ? d.mittel : ['flugzeug', 'boot', 'miete'].find((y) => x.platz(y) && x.frei(y)) ?? 'miete', w = MITTEL[mittel], platz = x.platz(mittel, k), sorte = istSorte(d.sorte) ? d.sorte : null;
    if (!platz) return nein(`${w.name}: hast du noch nicht.`);
    if (mittel === 'boot' && !zielhafen(s)) return nein(OHNE_HALLE);
    if (!x.frei(mittel)) return nein(`${w.name} ist noch unterwegs.`);
    const halle = m.auslandsware, menge = Math.min(ganz(d.menge, 0, 1e6, 0), passen({ menge: 0 }, platz, sorte ?? mischung(halle, k), 'menge'), Math.floor(davon(halle, sorte, k)));
    if (menge < 1) return nein('Hier liegt keine fertige Ware.');
    const t = zahl(s.konto.tageszeit, 0, 1, 0.5), nacht = d.zeit === 'nacht', ab = nacht ? (t > 0.86 || t < 0.22 ? 0 : (0.88 - t) * m.tag) : zahl(d.zeit, 0, m.tag, 0), preis = Math.round((w.fest + w.stueck * menge) * st.preis), mehr = { preis, zahlart: 'bar', menge };
    const zu = teuer(x, preis, 'bar');
    if (zu) return zu;
    if (test) return ja('', mehr);
    x.zahlen(preis, 'bar');
    const mix = nehmen(halle, menge, sorte, k), strecke = d.strecke ?? 'direkt', los = (t + ab / m.tag) % 1, wieder = m.letzteStrecke[0] === strecke ? Math.min(4, m.letzteStrecke[1] + 1) : 0, dauer = w.dauer * st.dauer;
    m.letzteStrecke = [strecke, wieder];
    const flug = { id: `flug${++m.nummer}`, von: k, mittel, strecke, menge: 0, ab, rest: dauer, dauer };
    geben(flug, mix, 'menge');
    // Verborgen: Wie gefährlich es ist, soll man an den Folgen merken
    Object.defineProperty(flug, 'risiko', { value: x.risiko({ von: k, mittel, strecke, menge, nachts: los > 0.86 || los < 0.22, wieder }), enumerable: false });
    m.fluege.push(flug);
    return ja(`${w.name} mit ${menge} Paketen startet ${ab > 1 ? (nacht ? ZEITEN.nacht : `in ${Math.round(ab)} Sekunden`) : ZEITEN.sofort}, ${st.name}.`, mehr);
  },

  grosshandel(m, d, test, x) {
    const s = m.imperium, menge = ganz(d.menge, 0, 500, 0), preis = rund(zahl(d.preis, 0, 200, 0), 1), an = typeof d.an === 'string' ? d.an : '', sorte = istSorte(d.sorte) ? d.sorte : 'schnee';
    if (menge < 1 || preis < 1) return nein('Wie viel, und zu welchem Preis?');
    if (Math.floor(davon(s.konto, sorte, 'lagerWare')) < menge) return nein('So viel liegt nicht zu Hause.');
    if (!Object.hasOwn(BANDEN, an)) {
      const spieler = [...(s.fremde?.values?.() ?? [])].find((f) => f?.name === an);
      if (!spieler) return nein('Der ist gerade nicht in der Stadt.');
      if (m.verkaeufe.length >= 5 || m.verkaeufe.filter((a) => a.an === an).length >= 2) return nein('Es laufen schon genug Angebote.');
      if (test) return ja();
      nehmen(s.konto, menge, sorte, 'lagerWare');
      const nr = ++m.nummer;
      m.verkaeufe.push({ nr, an, menge, preis, sorte, bis: m.zeit + 100 });
      x.raus.push({ name: 'markt', daten: { was: 'angebot', an, nr, menge, preis, sorte } });
      return ja(`Angebot an ${an}: ${menge} Pakete für ${dollar(menge * preis)}.`);
    }
    const gruppe = s.rivalen?.gruppen?.get?.(an), b = BANDEN[an];
    if (sorte !== 'schnee') return nein('Dafür haben sie keine Verwendung.');
    if (gruppe?.aktiv === false) return nein('Die sind gerade nicht in der Stadt.');
    if (!x.nahe('klub')) return nein('Solche Geschäfte macht man im Klub.', { zuWeit: true });
    if (menge < 10) return nein('Unter 10 Paketen steht da keiner auf.');
    if (x.uhr.gross > m.zeit) return nein('Lass ihnen kurz Zeit zum Rechnen.');
    if (test) return ja();
    x.uhr.gross = m.zeit + 25;
    const heute = x.bezahlt.get(an), frei = Math.floor(b.bedarf * (1 + m.abhaengig[an] / 100) - heute);
    if (frei < 10) return nein('Für heute sind sie versorgt.');
    // Sie zahlen nie so viel, dass sich reines Weiterreichen vom Großhändler lohnt
    const grenze = LIEFERANTEN.gross.preis * (0.6 + 0.4 * zahl(s.marktlage, 0.5, 2, 1)) * (0.84 + 0.16 * wuerfel(`${m.saat}|gross|${an}|${m.tagnummer}`)) * (1 - 0.2 * (heute / b.bedarf)) * (1 + 0.0015 * m.abhaengig[an]) * (1 - zahl(s.wut?.get?.(an), 0, 100, 0) / 250);
    if (preis > grenze) return nein(preis > grenze * 1.4 ? 'Sie lachen. Nicht nett.' : 'Sie zögern, dann schütteln sie den Kopf. Etwas weniger müsste es sein.');
    const n = Math.min(menge, frei), summe = rund(n * preis, 2);
    if (gruppe && zahl(gruppe.geld, 0, 1e12, 0) < summe) return nein('Sie sind gerade knapp bei Kasse. Sagen sie.');
    if (gruppe) gruppe.geld -= summe;
    nehmen(s.konto, n, 'schnee', 'lagerWare');
    s.gutschreiben?.(summe, 'bar');
    x.bezahlt.set(an, heute + n);
    x.umsatz(n * 0.3);
    s.zaehlen?.('grosshandel', n); s.zaehlen?.('wareVerkauft', n); s.zaehlen?.('geldVerdient', summe);
    return ja(`${n} Pakete für ${dollar(summe)} verkauft.${n < menge ? ' Mehr wollten sie heute nicht.' : ''}`);
  },

  grosshandelAnnehmen(m, d, test, x) {
    const a = m.angebote.find((y) => y.id === d.id && !y.bezahlt);
    if (!a) return nein('Das Angebot gilt nicht mehr.');
    const preis = rund(a.menge * a.preis, 2), zu = teuer(x, preis, 'bar');
    if (zu) return zu;
    if (test) return ja('', { preis, zahlart: 'bar' });
    x.zahlen(preis, 'bar');
    a.bezahlt = preis; a.bis = m.zeit + 45;
    x.raus.push({ name: 'markt', daten: { was: 'annahme', an: a.von, nr: a.nr } });
    return ja('Abgemacht. Die Ware kommt gleich.');
  },

  grosshandelAblehnen(m, d, test, x) {
    const a = m.angebote.find((y) => y.id === d.id && !y.bezahlt);
    if (!a) return nein('Das Angebot gilt nicht mehr.');
    if (test) return ja();
    m.angebote.splice(m.angebote.indexOf(a), 1);
    x.raus.push({ name: 'markt', daten: { was: 'absage', an: a.von, nr: a.nr } });
    return ja('Abgelehnt.');
  },
};
