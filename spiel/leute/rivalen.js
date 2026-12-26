// Banden mit eigener Kasse und festen Regeln. Ohne DOM, ohne KI-Dienst, gehört zu einem Imperium.
//
// Vom Imperium gebraucht (fehlt etwas davon, läuft es ohne weiter):
//   lesen:   name, saat, jetzt(), heimviertel (sonst zählt die Lage des Ortes versteck), konto { geld }, vermoegen, gebiete, bauten, figuren, wut, geschaeft, finanzen, logistik
//   rufen:   zahlen(betrag, 'bar'), melden(text, art), fahndungPlus(n), hitzePlus(viertel, n), zaehlen('buendnis'), nahe('klub'), bauwert(platz), teilen(id, wert),
//            truppe(gruppe, { viertel } | { bau } | { fahrzeug }, n, { kampf, waffe }), gebietSetzen(id, gruppe, einfluss),
//            bauSetzen(platz, { art, stufe, besitzer }), bandeBietet(gruppe, betrag), gebietAbtreten(viertel, gruppe)
//   Das Imperium ruft: tick, neuerTag, befehl, moeglich, stand, gebietRein(id, wert). spitzel.js ruft hoert({ sender, art, viertel, gegen })
//   und liest st.g[..].plan: Was eine Bande vorhat, zeigt dieses Modul dem Spieler nie von sich aus
//
// Mehrspieler: Die Zeit ist in Züge zu 10 s geteilt (aus jetzt()). schritt() rechnet den nächsten Stand nur aus dem alten Stand,
// der Saat und geteilten Daten, deshalb kommen alle zum selben Ergebnis. Abweichungen (Verzögerung im Netz) heilen alle 2 Minuten:
// Unter 'bande:stand' liegt der gemeinsame Stand, bei zwei Fassungen desselben Zuges gilt die mit dem kleineren Text.
// Jeder Spieler schreibt dazu nur 'bande:s:<Name>': Vermögen, Leute, Wohnviertel, Wut und seine letzten Abmachungen mit den Banden.
// Nur lokal: Friedensangebote an ihn, die Kämpfer auf seiner Straße, der Ärger um verkaufte Ware (`revier`), Gebote bei Versteigerungen
// (Banden bieten nur, wenn man allein spielt).

import { KARTEN, freieSicht } from '../stadt/welt.js';
import { AUSSCHUETTUNG, FIRMEN, dollar, firmenname, firmenwert, uebernahmepreis, wuerfel } from '../geld/bank.js';
import { AKTIEN, pleiteSeit } from '../geld/boerse.js';
import { TAG } from '../regeln/werte.js';

export const ZUG = 10;                       // Sekunden
const SICHERN = 12, NACHHOLEN = 3;           // Züge
const SCHWELLE = 0.4, ENDE = 0.33;           // Machtanteil, ab dem ein Bündnis entsteht und unter dem es zerfällt
const FRIEDEN = 30;
const VORLAUF = 12, SPIELRAUM = 13;          // Angriffe stehen 120 bis 240 s vorher fest, damit Informanten rechtzeitig warnen können
const GERUECHT = 18;                         // so viele Züge wirkt eine Radiomeldung
const RUHE = TAG / ZUG, RUHE_BUENDNIS = 12;  // so viele Züge liegen mindestens zwischen zwei Angriffen auf denselben Spieler, ohne Bündnis ein Spieltag
const WELLE = 12;                            // höchstens so viele Kämpfer aller Banden zusammen in einer Welle

const FAHRT = 3000;                          // px, die ein Trupp je Zug quer durch die Stadt schafft
const UFER = 600;                            // px, über den Fluss hinweg gelten Viertel noch als Nachbarn
const UMKREIS = 2;                           // so viele Viertel weit um ihr Zuhause belästigen Banden Spieler im Mehrspieler

// gebiete = Anteil an allen Vierteln, den eine Bande höchstens will; angriff = wie stark man im Vergleich zum Ziel sein will; glaubt = Leichtgläubigkeit beim Radio; will = Vorlieben
export const BANDEN = {
  vipern: { name: 'Vipern', geld: 3000, leute: 8, waffen: 1, reserve: 600, gebiete: 0.35, angriff: 1, preis: 0.9, gier: 0.8, glaubt: 0.8, will: { anwerben: 0.8, waffen: 1, handel: 0.45, bauen: 0.35, angriff: 1.1 } },
  krone: { name: 'Krone', geld: 8000, leute: 6, waffen: 0.5, reserve: 4000, gebiete: 0.35, angriff: 1.8, preis: 1.5, gier: 1, glaubt: 0.3, will: { anwerben: 0.5, waffen: 0.4, handel: 0.8, bauen: 0.9, anteil: 0.8, anzeige: 0.6, angriff: 0.7 } },
  docks: { name: 'Docks', geld: 3500, leute: 6, waffen: 0.5, reserve: 1200, gebiete: 0.22, angriff: 1.4, preis: 0.8, gier: 0.7, glaubt: 0.6, will: { anwerben: 0.6, waffen: 0.5, handel: 0.9, bauen: 0.4, raub: 0.9, angriff: 0.7 } },
};
export const IDS = Object.keys(BANDEN);
const LAGE = { 1: 1, 2: 1.4, 3: 1.9 };
const ERTRAG = 62;                           // je Zug für ein volles Viertel bei Wohlstand 1 in einer Stadt mit 8 Vierteln, in größeren verteilt es sich
const GEWINN = Object.fromEntries(AKTIEN.map(a => [a.id, AUSSCHUETTUNG[a.klasse] * ZUG / 3600])); // Ausschüttung je Zug, ab 10 % wie bei den Spielern
const FIRMEN_MAX = 4;                        // an so vielen Firmen ist eine Bande höchstens beteiligt
const SATT = 100000, PRASSEN = 0.002;        // was darüber in der Kasse liegt, wird je Zug zu diesem Teil verprasst
const REVIERBANDEN = ['vipern', 'krone', 'docks'];    // wer beim Verkaufen in seinem Viertel zusieht und etwas dagegen tut
const BLICK = 320, REDEWEITE = 60;           // px
const ANTEIL = 0.2, ABKUEHLEN = 2 * TAG;     // Anteil am Verkauf; nach so langer Ruhe sinkt der Ärger um eine Stufe
const GEDULD = { 1: 45, 2: 30, 3: 60, 4: 60 };  // so viele Sekunden nach jeder Stufe schauen sie weg
const BAUERTRAG = { wohnhaus: 15, laden: 35, hotel: 165 };

const grenze = (n, a, b) => Math.min(b, Math.max(a, n));
const zahl = (n, sonst = 0) => typeof n === 'number' && Number.isFinite(n) ? n : sonst;
const rund = n => Math.round(n * 100) / 100;
const istBande = id => typeof id === 'string' && Object.hasOwn(BANDEN, id);
const objekt = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
const kopie = x => JSON.parse(JSON.stringify(x));
// Gleicher Inhalt ergibt gleichen Text, egal in welcher Reihenfolge die Felder entstanden sind
const alsText = x => JSON.stringify(x, (k, w) => w && typeof w === 'object' && !Array.isArray(w) ? Object.fromEntries(Object.entries(w).sort(([a], [b]) => a < b ? -1 : 1)) : w);

// --- Der gemeinsame Teil: reine Funktionen aus Stand, Lage, Zug und Saat. Spieler heißen hier 's:<Name>'. ---
// lage = { viertel: [{ id, name, wohlstand, besitzer, einfluss, nachbarn, x, y (Mitte) }], bauten: [{ id, viertel, besitzer, art, stufe, wert }], frei: [{ id, viertel }],
//          firmen: { id: { wert, frei } }, pleiten: [Firmen, die seit dem letzten Zug pleitegingen], spieler: [{ id, geld, leute, heim: Viertel, wut: { bande }, zuege: [...] }],
//          radio: [{ art, viertel, gegen, ab }] }

export function neuerStand(zug = 0) {
  const g = {};
  for (const id of IDS) {
    const { geld, leute, waffen } = BANDEN[id];
    g[id] = { geld, leute, waffen, handel: 0, plan: null, h: {}, f: {}, an: {}, m: {}, weg: null };
  }
  return { zug, g, b: null, druck: { wer: '', n: 0 }, pause: 0, v: {}, p: {}, z: {} };
}

const aktiv = (lage, id) => id !== 'docks' || lage.spieler.length <= 2;
const vonWem = (lage, id) => lage.viertel.filter(v => v.besitzer === id);
const istSpieler = id => !!id && id.startsWith('s:');

/** Anteile an der Macht der Stadt, zusammen 1: Gebiete 40 %, Vermögen 35 %, Leute 25 %. */
export function machtanteile(stand, lage) {
  const alle = [];
  for (const id of IDS) if (aktiv(lage, id)) {
    const g = stand.g[id];
    let geld = g.geld + 3000 * g.handel;
    for (const b of lage.bauten) if (b.besitzer === id) geld += b.wert;
    for (const [f, p] of Object.entries(g.an)) geld += (lage.firmen[f]?.wert ?? 0) * p / 100;
    alle.push({ id, gebiete: vonWem(lage, id).length, geld, leute: g.leute });
  }
  for (const s of lage.spieler) alle.push({ id: s.id, gebiete: vonWem(lage, s.id).length, geld: s.geld, leute: s.leute });
  const summe = f => alle.reduce((n, a) => n + a[f], 0) || 1;
  const sg = summe('gebiete'), sv = summe('geld'), sl = summe('leute');
  return new Map(alle.map(a => [a.id, 0.4 * a.gebiete / sg + 0.35 * a.geld / sv + 0.25 * a.leute / sl]));
}

/** Haltung einer Bande zu einem Spieler, die Wut aus seinen Taten schon abgezogen. */
export function haltung(stand, lage, gruppe, spieler) {
  const wut = lage.spieler.find(s => s.id === spieler)?.wut?.[gruppe] ?? 0;
  return Math.round(grenze((stand.g[gruppe].h[spieler] ?? 0) - wut / 2, -100, 100));
}
const friedlich = (stand, gruppe, wer) => (stand.g[gruppe].f[wer] ?? 0) > stand.zug;
const imBuendnis = (stand, id) => !!stand.b?.mit.includes(id);
const verbuendet = (stand, a, b) => imBuendnis(stand, a) && imBuendnis(stand, b);

export function friedenspreis(stand, lage, gruppe, spieler) {
  const geld = lage.spieler.find(s => s.id === spieler)?.geld ?? 0;
  const gegenMich = stand.b?.gegen === spieler && imBuendnis(stand, gruppe) ? 2.5 : 1;
  return Math.round((300 + 0.03 * geld) * (1 - haltung(stand, lage, gruppe, spieler) / 200) * BANDEN[gruppe].preis * gegenMich / 10) * 10;
}

function verteidigung(stand, lage, v) {
  if (!v.besitzer) return 2;
  const n = Math.max(1, vonWem(lage, v.besitzer).length);
  if (istBande(v.besitzer)) { const g = stand.g[v.besitzer]; return g.leute / n * (1 + 0.25 * g.waffen) + 1; }
  return (lage.spieler.find(s => s.id === v.besitzer)?.leute ?? 0) / n * 1.3 + 1;
}

// Wer kaum Leute hat, bei dem lohnt es sich nicht
function geschont(lage, spieler) {
  const s = lage.spieler.find(x => x.id === spieler);
  return !s || s.leute < 4;
}
const frueestens = (stand, spieler) => (stand.p[spieler] ?? -999) + (stand.b?.gegen === spieler ? RUHE_BUENDNIS : RUHE);
const hoechstens = (lage, id) => Math.max(2, Math.round(BANDEN[id].gebiete * lage.viertel.length));
const freiBleiben = lage => Math.max(2, Math.round(lage.viertel.length / 5));       // so viele Viertel bleiben immer für Neulinge offen

/** Wie viele Viertel weit es von den Vierteln in `von` bis zu jedem anderen ist. */
function schritte(lage, von) {
  const weit = new Map(von.map(id => [id, 0])), nach = new Map(lage.viertel.map(v => [v.id, v.nachbarn]));
  for (const id of weit.keys()) for (const n of nach.get(id) ?? []) if (nach.has(n) && !weit.has(n)) weit.set(n, weit.get(id) + 1);
  return weit;
}
/** Im Mehrspieler gehört zu jedem Spieler die Gegend um sein Zuhause, damit die Banden nicht alle überall gleichzeitig stören. */
function gegend(lage, spieler) {
  const heim = lage.viertel.length && lage.spieler.length > 1 ? lage.spieler.find(s => s.id === spieler)?.heim : null;
  return heim ? schritte(lage, [heim]) : null;
}
/** Züge, die ein Trupp vom nächsten eigenen Viertel aus unterwegs ist. */
function anfahrt(lage, id, ziel) {
  const z = lage.viertel.find(v => v.id === ziel), wege = vonWem(lage, id).map(v => Math.hypot(v.x - z?.x, v.y - z?.y)).filter(Number.isFinite);
  return wege.length ? Math.min(5, Math.round(Math.min(...wege) / FAHRT)) : 0;
}
const gehoert = (stand, id, viertel, was) => { const m = stand.g[id].m[viertel]; return !!m && m[0] === was && m[1] > stand.zug; };

function angriffsziel(stand, lage, id, w) {
  const g = stand.g[id], art = BANDEN[id], meine = vonWem(lage, id), feind = imBuendnis(stand, id) ? stand.b.gegen : null;
  const n = Math.min(7, Math.floor(g.leute * 0.6));
  if (n < 3) return null;
  const nachbarn = new Set(meine.flatMap(v => v.nachbarn)), freie = lage.viertel.filter(v => !v.besitzer).length;
  const grenzwert = hoechstens(lage, id), weit = schritte(lage, meine.map(v => v.id)), gegenden = new Map(lage.spieler.map(s => [s.id, gegend(lage, s.id)])), heime = new Set(lage.spieler.map(s => s.heim));
  let bestes = null;
  for (const v of lage.viertel) {
    if (v.besitzer === id || gehoert(stand, id, v.id, 'heiss')) continue;
    if (meine.length > grenzwert || (feind ? v.besitzer !== feind : meine.length >= grenzwert || (meine.length && !nachbarn.has(v.id)))) continue;
    if (!v.besitzer && (freie <= freiBleiben(lage) || heime.has(v.id))) continue;
    const vomHeim = gegenden.get(v.besitzer)?.get(v.id) ?? 0;
    if (vomHeim > UMKREIS && !feind) continue;
    if (v.besitzer && (friedlich(stand, id, v.besitzer) || verbuendet(stand, id, v.besitzer))) continue;
    if (v.besitzer && !istBande(v.besitzer) && geschont(lage, v.besitzer)) continue;
    const leer = gehoert(stand, id, v.id, 'leer');
    const vorteil = n * (1 + 0.25 * g.waffen) / (verteidigung(stand, lage, v) * (leer ? 0.6 : 1));
    if (vorteil < art.angriff * (feind ? 0.7 : 1)) continue;
    const groll = istSpieler(v.besitzer) ? -haltung(stand, lage, id, v.besitzer) / 200 : 0;
    if (groll < -0.15) continue;
    const punkte = 0.4 + v.wohlstand * 0.1 + Math.min(0.4, vorteil * 0.1) + groll + (leer ? 0.3 : 0) + 0.1 * w(v.id) - 0.15 * vomHeim - 0.05 * Math.max(0, (weit.get(v.id) ?? 9) - 1);
    if (!bestes || punkte > bestes.punkte) bestes = { punkte, viertel: v.id, n };
  }
  return bestes;
}

function entscheiden(stand, lage, id, w, nebenbei = false) {
  const g = stand.g[id], art = BANDEN[id], meine = vonWem(lage, id), uebrig = g.geld - art.reserve, zug = stand.zug;
  const wahl = [], platz = Math.min(40, 10 + 4 * meine.length);
  const dazu = (typ, wunsch, preis, mehr = {}, ab = 1) => { if (art.will[typ] && preis <= uebrig * 2) wahl.push({ punkte: art.will[typ] * wunsch * (0.85 + 0.3 * w(typ)), plan: { typ, preis, ab: zug + ab, ...mehr } }); };

  if (g.leute < platz) dazu('anwerben', 1.2 * (1 - g.leute / platz), 500, { n: 2 });
  if (g.waffen < 3) dazu('waffen', 1 - g.waffen / 3.5, Math.round((g.waffen + 1) * g.leute * 60));
  if (g.handel < 8) dazu('handel', 1 - g.handel / 12, Math.round(3000 * 1.9 ** g.handel));
  if (lage.frei.length > 6 && lage.bauten.filter(b => b.besitzer === id).length < 4) {
    const plaetze = lage.frei.filter(p => meine.some(v => v.id === p.viertel) && !gehoert(stand, id, p.viertel, 'heiss'));
    if (plaetze.length) {
      const p = plaetze[Math.floor(w('platz') * plaetze.length)], lagewert = LAGE[meine.find(v => v.id === p.viertel).wohlstand] ?? 1;
      const bau = uebrig > 45000 ? 'hotel' : 'laden';
      dazu('bauen', 0.9, Math.round((bau === 'hotel' ? 20000 : 4000) * lagewert), { platz: p.id, art: bau }, 3);
    }
  }
  const voll = Object.keys(g.an).length >= FIRMEN_MAX;
  const firmen = Object.keys(lage.firmen).filter(f => lage.firmen[f].frei >= 30 && (g.an[f] ?? 0) < 25 && (g.an[f] || !voll));
  if (firmen.length) {
    const f = firmen[Math.floor(w('firma') * firmen.length)], { wert, frei } = lage.firmen[f];
    dazu('anteil', 0.8, uebernahmepreis(wert, 100 - frei, 5), { firma: f, n: 5 }, 3);
  }
  const h = s => haltung(stand, lage, id, s.id);
  const meineNaehe = lage.spieler.length > 1 ? schritte(lage, meine.map(v => v.id)) : null;
  const feinde = lage.spieler.filter(s => (!meineNaehe || !s.heim || stand.b?.gegen === s.id || meineNaehe.get(s.heim) <= UMKREIS) && !friedlich(stand, id, s.id) && !imBuendnis(stand, s.id) && s.leute >= 4 && (stand.b?.gegen === s.id || h(s) < 10))
    .sort((a, b) => h(a) - h(b) || (a.id < b.id ? -1 : 1));
  if (feinde.length) {
    const s = feinde[0], gegner = stand.b?.gegen === s.id, zorn = grenze(-h(s) / 100, 0, 1);
    if ((gegner || zorn > 0.3) && zug - (g.anzeige ?? -999) > 12) dazu('anzeige', 0.5 + zorn, 1500, { spieler: s.id }, 3);
    if (!nebenbei && g.leute >= 4 && zug - (g.raub ?? -999) > 24) dazu('raub', 0.6 + zorn, 100, { spieler: s.id, n: Math.min(5, Math.floor(g.leute / 2)) }, 3);
  }
  const ziel = nebenbei ? null : angriffsziel(stand, lage, id, w);
  const fahrt = ziel ? anfahrt(lage, id, ziel.viertel) : 0;
  if (ziel) dazu('angriff', ziel.punkte * (imBuendnis(stand, id) ? 1.6 : 1), 50 * ziel.n, { viertel: ziel.viertel, n: ziel.n }, VORLAUF + fahrt + Math.floor(w('wann') * (SPIELRAUM - fahrt)));
  wahl.sort((a, b) => b.punkte - a.punkte || (a.plan.typ < b.plan.typ ? -1 : 1));
  // Ist das Beste noch zu teuer, wird darauf gespart. Unter einer Mindestlust bleibt das Geld auch liegen.
  return wahl[0]?.punkte > 0.3 && wahl[0].plan.preis <= uebrig ? wahl[0].plan : null;
}

function ausfuehren(stand, lage, id, plan, raus, w) {
  const g = stand.g[id], zug = stand.zug;
  if (g.geld < plan.preis) return;
  const bedroht = plan.typ === 'angriff' ? lage.viertel.find(x => x.id === plan.viertel)?.besitzer : null;
  if (istSpieler(bedroht) && stand.p[bedroht] !== zug && zug < frueestens(stand, bedroht)) { g.plan = { ...plan, ab: frueestens(stand, bedroht) }; return; }
  const zahlen = () => { g.geld = rund(g.geld - plan.preis); };
  if (plan.typ === 'anwerben') { zahlen(); g.leute += plan.n; }
  else if (plan.typ === 'waffen') { zahlen(); g.waffen = Math.min(3, rund(g.waffen + 0.5)); }
  else if (plan.typ === 'handel') { zahlen(); g.handel = Math.min(8, g.handel + 1); }
  else if (plan.typ === 'bauen') {
    const i = lage.frei.findIndex(p => p.id === plan.platz);
    if (i < 0 || !vonWem(lage, id).some(v => v.id === lage.frei[i].viertel)) return;
    zahlen();
    lage.bauten.push({ ...lage.frei[i], besitzer: id, art: plan.art, stufe: 1, wert: plan.preis });
    lage.frei.splice(i, 1);
    raus.push({ typ: 'bau', gruppe: id, platz: plan.platz, art: plan.art });
  } else if (plan.typ === 'anteil') {
    const f = lage.firmen[plan.firma];
    if (!f || f.frei < plan.n) return;
    zahlen(); f.frei -= plan.n;
    g.an[plan.firma] = (g.an[plan.firma] ?? 0) + plan.n;
    raus.push({ typ: 'anteil', gruppe: id, firma: plan.firma, anteil: g.an[plan.firma] });
  } else if (plan.typ === 'anzeige' || plan.typ === 'raub') {
    if (friedlich(stand, id, plan.spieler) || verbuendet(stand, id, plan.spieler)) return;
    zahlen();
    g[plan.typ] = zug;
    raus.push({ typ: plan.typ, gruppe: id, spieler: plan.spieler, n: plan.n, waffen: g.waffen });
  } else if (plan.typ === 'angriff') {
    const v = lage.viertel.find(x => x.id === plan.viertel);
    let n = Math.min(plan.n, Math.floor(g.leute));
    if (!v || v.besitzer === id || n < 2 || (v.besitzer && (friedlich(stand, id, v.besitzer) || verbuendet(stand, id, v.besitzer)))) return;
    if (istSpieler(v.besitzer)) {
      n = Math.min(n, WELLE - raus.reduce((s, e) => s + (e.typ === 'angriff' && e.spieler === v.besitzer ? e.n : 0), 0));
      if (n < 1) return;
      zahlen();
      stand.p[v.besitzer] = zug;
      g.leute -= n;
      g.weg = { n: n + (g.weg?.n ?? 0), viertel: v.id, bis: zug + 15 + anfahrt(lage, id, v.id) };
      raus.push({ typ: 'angriff', gruppe: id, spieler: v.besitzer, viertel: v.id, n, waffen: g.waffen });
      return;
    }
    zahlen();
    const a = n * (1 + 0.25 * g.waffen), d = verteidigung(stand, lage, v), sieg = w('kampf') < a * a / (a * a + d * d), opfer = v.besitzer;
    g.leute = Math.max(2, g.leute - Math.round(n * (sieg ? 0.15 : 0.45)));
    if (opfer) {
      const o = stand.g[opfer];
      o.leute = Math.max(2, Math.round(o.leute * (sieg ? 0.8 : 0.92)));
      o.f[id] = g.f[opfer] = zug + 12;       // danach lecken beide ihre Wunden
    }
    if (sieg) { v.besitzer = id; v.einfluss = 60; stand.v[v.id] = id; }
    raus.push({ typ: 'gebiet', gruppe: id, viertel: v.id, opfer, sieg });
  }
}

const grollen = (g, s, n) => { g.h[s] = grenze((g.h[s] ?? 0) + n, -100, 100); };
function aussteigen(st, id, s) { if (st.b?.gegen === s) st.b.mit = st.b.mit.filter(m => m !== id); }

// Abmachungen und Taten der Spieler, die den gemeinsamen Stand ändern
const ZUEGE = {
  frieden(st, g, s, z) { g.geld += z.b; grollen(g, s, 20); g.f[s] = st.zug + FRIEDEN; aussteigen(st, z.g, s); },
  zwietracht(st, g, s, z) { if (z.ok) { aussteigen(st, z.g, s); g.f[s] = st.zug + FRIEDEN / 2; } else grollen(g, s, -20); },
  beitritt(st, g, s) { if (st.b && st.b.gegen !== s && !st.b.mit.includes(s)) st.b.mit.push(s); },
  austritt(st, g, s) { if (!imBuendnis(st, s)) return; st.b.mit = st.b.mit.filter(m => m !== s); for (const id of IDS) grollen(st.g[id], s, -30); },
  kasse(st, g, s, z) { g.geld = Math.max(0, g.geld + z.b); },
  abkauf(st, g, s, z) { g.geld += z.b; g.an[z.f] = Math.max(0, (g.an[z.f] ?? 0) - z.n); if (!g.an[z.f]) delete g.an[z.f]; grollen(g, s, -10); },
};

const GEHOERT = {
  razzia: (st, g, z) => { g.m[z.viertel] = ['heiss', st.zug + GERUECHT]; },
  sperre: (st, g, z) => { g.m[z.viertel] = ['heiss', st.zug + GERUECHT]; },
  ruhe: (st, g, z) => { g.m[z.viertel] = ['leer', st.zug + GERUECHT]; },
  geruecht(st, g, z, id, zweifel) {
    if (!istBande(z.gegen)) return grollen(g, z.gegen, -12);
    delete g.f[z.gegen];
    if (verbuendet(st, id, z.gegen) && zweifel < 0.4) st.b.mit = st.b.mit.filter(m => m !== id);
  },
};

// Nach einer Pleite sind Anteile wertlos, und ein geplanter Kauf gilt der alten Firma
function streichen(stand, pleiten, raus) {
  for (const f of pleiten) for (const id of IDS) {
    const g = stand.g[id];
    if (g.plan?.typ === 'anteil' && g.plan.firma === f) g.plan = null;
    if (!g.an[f]) continue;
    raus.push({ typ: 'pleite', gruppe: id, firma: f, anteil: g.an[f] });
    delete g.an[f];
  }
}

/** Ein Zug weiter. Liefert { stand, ereignisse }, verändert stand und lage der Aufrufer nicht. */
export function schritt(alt, altLage, saat = '') {
  const stand = kopie(alt), lage = kopie(altLage), raus = [];
  const zug = ++stand.zug, w = id => art => wuerfel(`${saat}|bande|${zug}|${id}|${art}`);

  for (const s of lage.spieler) for (const z of s.zuege ?? []) if (z.ab <= zug && z.nr > (stand.z[s.id] ?? 0)) {
    ZUEGE[z.art](stand, stand.g[z.g], s.id, z);
    stand.z[s.id] = z.nr;
  }

  streichen(stand, lage.pleiten ?? [], raus);

  for (const z of lage.radio ?? []) if (z.ab === zug) for (const id of IDS) {
    if (z.gegen !== id && w(id)(`radio${z.art}${z.viertel ?? z.gegen}`) < BANDEN[id].glaubt) GEHOERT[z.art](stand, stand.g[id], z, id, w(id)('zweifel'));
  }

  for (const v of lage.viertel) {
    const vorher = stand.v[v.id] ?? '', wer = v.besitzer ?? '';
    if (vorher !== wer && istBande(vorher) && istSpieler(wer)) {
      const g = stand.g[vorher], bruch = friedlich(stand, vorher, wer) || verbuendet(stand, vorher, wer);
      grollen(g, wer, bruch ? -55 : -15);
      delete g.f[wer];
      g.leute = Math.max(2, Math.round(g.leute * 0.8));
      if (bruch) {
        for (const id of IDS) if (id !== vorher) grollen(stand.g[id], wer, -10);
        if (stand.b) stand.b.mit = stand.b.mit.filter(m => m !== wer);
      }
    }
    stand.v[v.id] = wer;
  }

  const ertrag = ERTRAG * Math.min(1, 8 / lage.viertel.length);
  for (const id of IDS) if (aktiv(lage, id)) {
    const g = stand.g[id];
    let plus = 60 - g.leute * 6;
    for (const v of vonWem(lage, id)) plus += ertrag * (LAGE[v.wohlstand] ?? 1) * v.einfluss / 100 * 1.3 ** g.handel;
    for (const b of lage.bauten) if (b.besitzer === id) plus += (BAUERTRAG[b.art] ?? 0) * b.stufe;
    for (const [f, p] of Object.entries(g.an)) plus += (lage.firmen[f]?.wert ?? 0) * (p >= 10 ? p : 0) / 100 * GEWINN[f];
    g.geld = rund(Math.max(0, g.geld + plus - Math.max(0, g.geld - SATT) * PRASSEN));
    if (g.geld <= 0 && g.leute > 3) g.leute--;
    for (const s of Object.keys(g.h)) { g.h[s] = rund(g.h[s] - Math.sign(g.h[s]) * Math.min(0.25, Math.abs(g.h[s]))); if (!g.h[s]) delete g.h[s]; }
    for (const s of Object.keys(g.f)) if (g.f[s] <= zug) delete g.f[s];
    for (const v of Object.keys(g.m)) if (g.m[v][1] <= zug) delete g.m[v];
    // Wer vom Angriff heimkommt, hängt davon ab, wem das Viertel jetzt gehört: So braucht es keine Meldung vom Kampf
    if (g.weg && g.weg.bis <= zug) { g.leute += Math.round(g.weg.n * (lage.viertel.find(v => v.id === g.weg.viertel)?.besitzer === id ? 0.7 : 0.3)); g.weg = null; }
  }

  buendnisSchritt(stand, lage, raus);

  for (const id of IDS) if (aktiv(lage, id)) {
    const g = stand.g[id];
    const dran = (zug + IDS.indexOf(id)) % 3 === 0;
    if (g.plan?.ab <= zug) { const plan = g.plan; g.plan = null; ausfuehren(stand, lage, id, plan, raus, w(id)); }
    else if (dran && g.plan?.typ === 'angriff') {
      umplanen(stand, lage, id, w(id));
      // Das Geschäft läuft weiter, während ein Angriff vorbereitet wird
      const plan = entscheiden(stand, lage, id, w(id), true);
      if (plan) ausfuehren(stand, lage, id, plan, raus, w(id));
    } else if (dran && !g.plan) {
      g.plan = entscheiden(stand, lage, id, w(id));
      friedensangebot(stand, lage, id, w(id), raus);
    }
  }
  wellePlanen(stand);
  return { stand, ereignisse: raus };
}

// Bis kurz vor dem Angriff kann sich das Ziel noch ändern oder alles abgeblasen werden
function umplanen(stand, lage, id, w) {
  const g = stand.g[id], plan = g.plan;
  if (plan.ab - stand.zug < 5) return;
  const jetzt = lage.viertel.find(v => v.id === plan.viertel), neu = angriffsziel(stand, lage, id, w);
  if (!neu || !jetzt || jetzt.besitzer === id || gehoert(stand, id, jetzt.id, 'heiss')) { g.plan = null; return; }
  if (neu.viertel !== plan.viertel && w('umplanen') < 0.12) { plan.viertel = neu.viertel; plan.n = neu.n; }
}

// Verbündete schlagen gemeinsam zu: Wer als Zweiter plant, richtet sich nach dem Ersten
function wellePlanen(stand) {
  if (!stand.b) return;
  const plaene = stand.b.mit.filter(istBande).map(id => stand.g[id].plan).filter(p => p?.typ === 'angriff');
  if (plaene.length < 2) return;
  const erster = plaene.reduce((a, b) => b.ab < a.ab ? b : a), ab = Math.max(erster.ab, Math.min(stand.zug + 5, ...plaene.filter(p => p !== erster).map(p => p.ab)));
  for (const p of plaene) { p.ab = ab; p.viertel = erster.viertel; }
}

function friedensangebot(stand, lage, id, w, raus) {
  if (stand.b) return;
  for (const s of lage.spieler) {
    const h = haltung(stand, lage, id, s.id);
    if (!friedlich(stand, id, s.id) && s.leute > stand.g[id].leute * 1.5 && h > -60 && h < 0 && w(`ruhe${s.id}`) < 0.06) raus.push({ typ: 'friedensangebot', gruppe: id, spieler: s.id, bis: stand.zug + 12 });
  }
}

function buendnisSchritt(stand, lage, raus) {
  const zug = stand.zug, macht = machtanteile(stand, lage);
  if (stand.b) {
    const { gegen, mit, bis } = stand.b, grund = mit.length < 2 ? 'zerstritten' : (macht.get(gegen) ?? 0) < ENDE ? 'schwach' : bis <= zug ? 'zeit' : null;
    if (grund) { raus.push({ typ: 'buendnisEnde', gegen, grund }); stand.b = null; stand.pause = zug + 36; stand.druck = { wer: '', n: 0 }; }
    return;
  }
  const [wer, anteil] = [...macht].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  if (zug < stand.pause || anteil <= SCHWELLE || vonWem(lage, wer).length < 3) { stand.druck = { wer: '', n: 0 }; return; }
  stand.druck = { wer, n: Math.min(12, stand.druck.wer === wer ? stand.druck.n + 1 : 1) };
  if (stand.druck.n === 6) raus.push({ typ: 'geruecht', gegen: wer });
  if (stand.druck.n < 12) return;
  // Mit wem Frieden gekauft ist oder wer dich mag, der macht nicht mit
  const mit = IDS.filter(id => id !== wer && aktiv(lage, id) && !friedlich(stand, id, wer) && (istBande(wer) || haltung(stand, lage, id, wer) < 40));
  if (mit.length < 2) return;
  stand.b = { gegen: wer, mit, bis: zug + 54 };
  raus.push({ typ: 'buendnis', gegen: wer, mit: [...mit], schwache: lage.spieler.filter(s => s.id !== wer && macht.get(s.id) < anteil * 0.6).map(s => s.id) });
  for (const id of mit) stand.g[id].plan = null;
}

// --- Daten von außen prüfen ---

function standPruefen(roh) {
  const r = objekt(roh);
  if (!Number.isSafeInteger(r.zug) || r.zug < 0 || !r.g) return null;
  const neu = neuerStand(r.zug), marke = n => Number.isSafeInteger(n) ? n : 0;
  const karte = (o, f) => Object.fromEntries(Object.entries(objekt(o)).filter(([k]) => k.length <= 42 && k !== '__proto__').slice(0, 60).map(([k, x]) => [k, f(x)]));
  for (const id of IDS) {
    const g = objekt(r.g[id]), z = neu.g[id], p = objekt(g.plan);
    Object.assign(z, { geld: grenze(zahl(g.geld, z.geld), 0, 1e8), leute: grenze(Math.round(zahl(g.leute, z.leute)), 0, 60), waffen: grenze(zahl(g.waffen), 0, 3), handel: grenze(Math.floor(zahl(g.handel)), 0, 8),
      h: karte(g.h, x => grenze(zahl(x), -100, 100)), f: karte(g.f, marke), an: Object.fromEntries(Object.entries(karte(g.an, x => grenze(Math.floor(zahl(x)), 0, 30))).filter(([f, x]) => Object.hasOwn(FIRMEN, f) && x > 0)) });
    for (const f of ['raub', 'anzeige']) if (g[f] !== undefined) z[f] = marke(g[f]);
    z.m = karte(g.m, x => [Array.isArray(x) && x[0] === 'leer' ? 'leer' : 'heiss', Math.min(marke(x?.[1]), r.zug + GERUECHT)]);
    if (g.weg) z.weg = { n: grenze(Math.floor(zahl(g.weg.n)), 0, 20), viertel: String(g.weg.viertel).slice(0, 30), bis: marke(g.weg.bis) };
    if (PLAENE.includes(p.typ)) {
      z.plan = { typ: p.typ, preis: grenze(zahl(p.preis), 0, 1e7), ab: marke(p.ab) };
      if (p.n !== undefined) z.plan.n = grenze(Math.floor(zahl(p.n)), 0, 8);
      for (const f of ['platz', 'art', 'firma', 'spieler', 'viertel']) if (typeof p[f] === 'string') z.plan[f] = p[f].slice(0, 42);
      if ((p.typ === 'bauen' && !Object.hasOwn(BAUERTRAG, z.plan.art ?? '')) || (p.typ === 'anteil' && !Object.hasOwn(FIRMEN, z.plan.firma ?? ''))) z.plan = null;
    }
  }
  const b = objekt(r.b);
  if (typeof b.gegen === 'string' && Array.isArray(b.mit)) neu.b = { gegen: b.gegen.slice(0, 42), mit: b.mit.filter(m => typeof m === 'string' && m.length <= 42).slice(0, 25), bis: Math.min(marke(b.bis), r.zug + 60) };
  neu.druck = { wer: String(objekt(r.druck).wer ?? '').slice(0, 42), n: grenze(Math.floor(zahl(objekt(r.druck).n)), 0, 12) };
  neu.pause = Math.min(marke(r.pause), r.zug + 60);
  neu.v = karte(r.v, x => String(x).slice(0, 42));
  neu.p = karte(r.p, marke);
  neu.z = karte(r.z, marke);
  return neu;
}

function spielerPruefen(roh) {
  const r = objekt(roh), zuege = [];
  for (const z of Array.isArray(r.z) ? r.z.slice(-12) : []) {
    if (!z || typeof z.art !== 'string' || !Object.hasOwn(ZUEGE, z.art) || !istBande(z.g) || !Number.isSafeInteger(z.nr) || !Number.isSafeInteger(z.ab)) continue;
    const s = { nr: z.nr, ab: z.ab, art: z.art, g: z.g, b: grenze(Math.round(zahl(z.b)), z.art === 'kasse' ? -1e6 : 0, 1e6) };
    if (z.art === 'zwietracht') s.ok = z.ok === true;
    if (z.art === 'abkauf') { if (typeof z.f !== 'string' || !Object.hasOwn(FIRMEN, z.f)) continue; s.f = z.f; s.n = grenze(Math.floor(zahl(z.n)), 0, 10); }
    zuege.push(s);
  }
  return { t: zahl(r.t), geld: grenze(Math.round(zahl(r.geld)), 0, 1e9), leute: grenze(Math.floor(zahl(r.leute)), 0, 60), ...(typeof r.v === 'string' && { v: r.v.slice(0, 30) }),
    wut: Object.fromEntries(IDS.map(id => [id, grenze(Math.round(zahl(objekt(r.wut)[id])), 0, 100)])), z: zuege };
}

/** Verschiebt alle Fristen, damit in einer Pause nichts abläuft. */
function verschieben(stand, d) {
  stand.zug += d;
  stand.pause += d;
  if (stand.b) stand.b.bis += d;
  for (const g of Object.values(stand.g)) {
    if (g.plan) g.plan.ab += d;
    if (g.weg) g.weg.bis += d;
    for (const f of ['raub', 'anzeige']) if (g[f] !== undefined) g[f] += d;
    for (const s of Object.keys(g.f)) g.f[s] += d;
    for (const v of Object.keys(g.m)) g.m[v][1] += d;
  }
  for (const s of Object.keys(stand.p)) stand.p[s] += d;
}

const PLAENE = ['anwerben', 'waffen', 'handel', 'bauen', 'anteil', 'anzeige', 'raub', 'angriff'];

export class Rivalen {
  constructor(imperium, stand = null) {
    this.imperium = imperium;
    this.stadt = imperium.stadt ?? KARTEN.stadt;
    // Das Umland liegt um alles herum und zählt nicht als Nachbar
    const nah = (a, b) => a !== b && b.id !== 'umland' && a.id !== 'umland' && b.x <= a.x + a.b + UFER && a.x <= b.x + b.b + UFER && b.y <= a.y + a.h && a.y <= b.y + b.h;
    this.viertel = this.stadt.viertel.map(v => ({ id: v.id, name: v.name, wohlstand: v.wohlstand, x: Math.round(v.x + v.b / 2), y: Math.round(v.y + v.h / 2), nachbarn: this.stadt.viertel.filter(u => nah(v, u)).map(u => u.id) }));
    const s = objekt(stand), zug = this.jetztZug;
    this.st = standPruefen(s.st) ?? neuerStand(zug);
    this.frisch = 15;                                   // so viele Züge lang gilt ein fremder Stand mehr als der eigene
    this.geteilt = new Map();                           // Name -> { t, geld, leute, wut, z }
    this.zuege = spielerPruefen(s.ich).z;
    this.nr = Math.max(0, Math.floor(zahl(s.nr)), ...this.zuege.map(z => z.nr));
    this.kasseOffen = new Map();
    this.radio = [];                                    // gehörte Meldungen, wirken zum Zug `ab`
    this.schnappschuss = this.spaeterTeilen = null;
    this.sprung(zug);
    this.friedensangebote = new Map();
    this.bietPause = 5;
    this.revier = this.revierLaden(s.rev);              // 'Bande|Viertel' -> { g, v, stufe, seit, frist, deal: null | { offen, ab } }
    this.gaenge = [];                                   // wer gerade etwas melden oder ausrichten geht
    const r = this;
    this.gruppen = new Map(IDS.map(id => [id, {
      name: BANDEN[id].name,
      get geld() { return Math.max(0, Math.floor(r.st.g[id].geld + r.offeneZuege().reduce((n, z) => n + (z.g === id ? z.b : 0), 0))); },
      set geld(neu) { r.kasseAendern(id, Math.max(0, zahl(neu, this.geld)) - this.geld); },
      get leute() { return r.st.g[id].leute; },
      get waffen() { return r.st.g[id].waffen; },
      get aktiv() { return aktiv(r.lage, id); },
      get macht() { return Math.round((machtanteile(r.st, r.lage).get(id) ?? 0) * 100); },
      get haltung() { return haltung(r.st, r.lage, id, r.ich); },
      get frieden() { return r.offenerFrieden(id) ? FRIEDEN * ZUG : Math.max(0, (r.st.g[id].f[r.ich] ?? 0) - r.st.zug) * ZUG; },
      get bekannt() { return !!r.geruechtUeber(id); },
      /** Nur was der Spieler über Informanten erfahren hat, und das kann falsch sein. */
      get plan() { return r.geruechtUeber(id)?.text ?? 'unbekannt'; },
    }]));
    this.lage = this.lageHolen();
  }

  get ich() { return `s:${this.imperium.name}`; }
  get jetztZug() { return Math.max(0, Math.floor(zahl(this.imperium.jetzt?.() ?? Date.now()) / 1000 / ZUG)); }
  melden(text, art = 'info') { this.imperium.melden?.(text, art); }
  wer(id) { return id === this.ich ? 'dir' : istBande(id) ? BANDEN[id].name : String(id).slice(2); }
  wen(id) { return id === this.ich ? 'dich' : this.wer(id); }
  viertelname(id) { return this.viertel.find(v => v.id === id)?.name ?? 'irgendwo'; }
  viertelVonPlatz(id) { return this.stadt.bauplaetze?.find(p => p.id === id)?.viertel; }
  offeneZuege() { return this.zuege.filter(z => z.nr > (this.st.z[this.ich] ?? 0)); }
  offenerFrieden(id) { return this.offeneZuege().some(z => z.g === id && (z.art === 'frieden' || (z.art === 'zwietracht' && z.ok))); }

  /** Wie stark ist jeder gerade, in Prozent, für die Oberfläche. */
  rangliste() { return [...machtanteile(this.st, this.lage)].map(([id, m]) => ({ id, name: id === this.ich ? this.imperium.name : this.wer(id), macht: Math.round(m * 100) })).sort((a, b) => b.macht - a.macht); }
  get buendnis() {
    const b = this.st.b;
    return b && { gegen: b.gegen === this.ich ? 'ich' : istBande(b.gegen) ? b.gegen : this.wer(b.gegen), mitglieder: b.mit.map(m => m === this.ich ? 'ich' : istBande(m) ? m : this.wer(m)), bis: Math.max(0, b.bis - this.st.zug) * ZUG };
  }
  geruechtUeber(id) {
    const jetzt = zahl(this.imperium.zeit, Infinity);
    return (Array.isArray(this.imperium.spitzel?.wissen) ? this.imperium.spitzel.wissen : []).findLast(e => e.gruppe === id && e.thema === 'angriff' && e.bestaetigt !== false && !(e.gilt < jetzt)) ?? null;
  }

  /** Meldung im Radio, von spitzel.js. Alle Banden hören zu, manche glauben es. */
  hoert(meldung) {
    const { art, viertel, gegen } = objekt(meldung);
    if (typeof art !== 'string' || !Object.hasOwn(GEHOERT, art) || this.radio.length > 20) return;
    // Jeder im Raum hört es fast gleichzeitig: Auf 30 s gerundet landet es bei allen im selben Zug
    const z = { art, ab: Math.ceil((this.st.zug + 2) / 3) * 3 };
    if (art === 'geruecht') {
      if (typeof gegen !== 'string' || !gegen || gegen.length > 40) return;
      z.gegen = gegen.startsWith('s:') ? gegen : this.besitzer(gegen);
    } else if (this.viertel.some(v => v.id === viertel)) z.viertel = viertel;
    else return;
    if (!this.radio.some(x => x.ab === z.ab && x.art === z.art && x.viertel === z.viertel && x.gegen === z.gegen)) this.radio.push(z);
  }

  /** Pleiten zwischen zwei Zügen. Hängt nur an Zug und Saat, damit alle im Raum dasselbe streichen. */
  pleiten(von, bis, firmen = Object.keys(FIRMEN)) { return firmen.filter(f => pleiteSeit(f, von * ZUG * 1000, bis * ZUG * 1000, this.imperium.saat)); }

  /** Anteile der Banden an einer Firma, für bank.js. */
  anteile(firma) {
    const a = {}, offen = this.offeneZuege();
    if (this.pleiten(this.st.zug - 1, this.st.zug, [firma]).length) return a;
    for (const id of IDS) if (this.st.g[id].an[firma]) a[id] = Math.max(0, this.st.g[id].an[firma] - offen.reduce((n, z) => n + (z.art === 'abkauf' && z.g === id && z.f === firma ? z.n : 0), 0));
    return a;
  }
  abkaufen(gruppe, firma, anteil, betrag) {
    if (!istBande(gruppe) || (this.anteile(firma)[gruppe] ?? 0) < anteil) return false;
    this.ziehen({ art: 'abkauf', g: gruppe, b: Math.round(betrag), f: firma, n: anteil });
    return true;
  }

  // --- Lage aus dem Imperium, in der Form, die alle Mitspieler gleich sehen ---

  besitzer(b) { return !b ? null : b === 'ich' ? this.ich : istBande(b) ? b : `s:${b}`; }

  lageHolen() {
    const imp = this.imperium, zeit = this.st.zug * ZUG * 1000, bauten = imp.bauten ?? new Map();
    // Das Umland gehört niemandem und kommt in `gebiete` nicht vor
    const viertel = this.viertel.filter(v => imp.gebiete?.has(v.id)).map(v => { const g = imp.gebiete?.get(v.id); return { ...v, besitzer: this.besitzer(g?.besitzer), einfluss: grenze(Math.round(zahl(g?.einfluss)), 0, 100) }; });
    const plaetze = (this.stadt.bauplaetze ?? []).map(p => ({ id: p.id, viertel: p.viertel }));
    const gebaut = plaetze.filter(p => bauten.get(p.id)?.art).map(p => { const b = bauten.get(p.id); return { ...p, besitzer: this.besitzer(b.besitzer), art: b.art, stufe: grenze(zahl(b.stufe, 1), 1, 3), wert: istBande(b.besitzer) ? Math.max(0, zahl(imp.bauwert?.(p.id), 4000)) : 0 }; });
    const spieler = [...this.geteilt].filter(([name, s]) => name === imp.name || s.t > zeit - 600000)
      .map(([name, s]) => ({ id: `s:${name}`, geld: s.geld, leute: s.leute, heim: s.v, wut: s.wut, zuege: s.z })).sort((a, b) => a.id < b.id ? -1 : 1);
    const firmen = {};
    if (imp.finanzen?.frei) for (const id of Object.keys(FIRMEN)) firmen[id] = { wert: Math.round(firmenwert(id, zeit, imp.saat)), frei: imp.finanzen.frei(id) };
    return { viertel, bauten: gebaut, frei: plaetze.filter(p => p.id !== 'b_flug' && !bauten.get(p.id)?.art), firmen, pleiten: this.pleiten(this.st.zug - 1, this.st.zug), spieler, radio: this.radio };
  }

  /** Viertel, in dem der Spieler wohnt: imperium.heimviertel, sonst die Lage des Ortes `versteck`. */
  heim() {
    const o = this.stadt.orte?.versteck, id = this.imperium.heimviertel ?? this.stadt.viertel.find(v => o && v.id !== 'umland' && o.x >= v.x && o.x < v.x + v.b && o.y >= v.y && o.y < v.y + v.h)?.id;
    return this.viertel.some(v => v.id === id) ? id : undefined;
  }

  teileMich(immer = false) {
    const imp = this.imperium, alt = this.geteilt.get(imp.name), wut = Object.fromEntries(IDS.map(id => [id, grenze(Math.round(zahl(imp.wut?.get?.(id))), 0, 100)]));
    let leute = 0;
    for (const f of imp.figuren?.values?.() ?? []) if (f.besitzer === 'ich' && f !== imp.ich && f.art !== 'spieler' && f.leben > 0) leute++;
    const geld = Math.max(0, Math.round(zahl(imp.vermoegen))), v = this.heim();
    if (!immer && alt && alt.v === v && this.st.zug % 24 && Math.abs(geld - alt.geld) <= 500 + alt.geld * 0.15 && Math.abs(leute - alt.leute) <= 1 && IDS.every(id => Math.abs(wut[id] - alt.wut[id]) <= 10)) return;
    const eintrag = spielerPruefen({ t: imp.jetzt?.() ?? Date.now(), geld, leute, v, wut, z: this.zuege });
    this.geteilt.set(imp.name, eintrag);
    imp.teilen?.(`bande:s:${imp.name}`, kopie(eintrag));
  }

  // Gilt erst zwei Züge später, damit die Abmachung bis dahin bei allen angekommen ist
  ziehen(z) {
    this.zuege = [...this.zuege, { nr: ++this.nr, ab: this.st.zug + 2, b: 0, ...z }].slice(-12);
    this.teileMich(true);
  }
  // Viele kleine Beträge werden zu einem Eintrag, verschickt wird er erst zum nächsten Zug
  kasseAendern(id, um) {
    um = Math.round(um);
    if (!um) return;
    const offen = this.kasseOffen.get(id);
    if (offen && this.zuege.includes(offen)) { offen.b += um; return; }
    const neu = { nr: ++this.nr, ab: this.st.zug + 2, art: 'kasse', g: id, b: um };
    this.kasseOffen.set(id, neu);
    this.zuege = [...this.zuege, neu].slice(-12);
  }

  // --- Ablauf ---

  tick(dt) {
    const ziel = this.jetztZug;
    if (!this.geteilt.has(this.imperium.name)) { this.teileMich(true); this.lage = this.lageHolen(); }
    if (ziel - this.st.zug > NACHHOLEN || ziel < this.st.zug - 1) this.sprung(ziel);
    while (this.st.zug < ziel) this.weiter();
    if (this.spaeterTeilen && (this.spaeterTeilen.rest -= zahl(dt)) <= 0) {
      this.imperium.teilen?.('bande:stand', JSON.parse(this.spaeterTeilen.text));
      this.spaeterTeilen = null;
    }
    this.bieten(zahl(dt));
    this.revierTick();
  }
  neuerTag() {}

  // --- Verkaufen im Gebiet einer Bande ---
  // Zusehen und melden, dann 1 Warnung, 2 Forderung. Wer dann noch verkauft, wird angegriffen (3), danach mit mehr Leuten (4).

  get zeit() { return zahl(this.imperium.zeit); }
  revierLaden(liste) {
    const m = new Map();
    for (const e of Array.isArray(liste) ? liste.slice(0, 60) : []) {
      if (!Array.isArray(e) || !REVIERBANDEN.includes(e[0]) || !this.viertel.some(v => v.id === e[1])) continue;
      const [g, v, stufe, her, rest, offen, ab] = e;
      const eintrag = { g, v, stufe: grenze(Math.round(zahl(stufe)), 0, 4), seit: this.zeit - grenze(zahl(her), 0, ABKUEHLEN), frist: this.zeit + grenze(zahl(rest), 0, TAG), deal: typeof offen === 'number' ? { offen: grenze(zahl(offen), 0, 1e7), ab: this.zeit + grenze(zahl(ab), 0, TAG) } : null };
      if (eintrag.stufe || eintrag.deal) m.set(`${g}|${v}`, eintrag);
    }
    return m;
  }
  revierRaus() { return [...this.revier.values()].map(({ g, v, stufe, seit, frist, deal }) => [g, v, stufe, Math.round(this.zeit - seit), Math.max(0, Math.round(frist - this.zeit)), ...(deal ? [rund(deal.offen), Math.max(0, Math.round(deal.ab - this.zeit))] : [])]); }

  /** Für die Oberfläche: wo es Ärger oder eine Abmachung gibt. */
  reviere() {
    const wort = ['', 'Verwarnt', 'Verbot', 'Bestraft', 'Letzte Drohung'];
    return [...this.revier.values()].map(({ g, v, stufe, frist, deal }) => ({ gruppe: g, viertel: v, stufe, text: deal ? `Anteil ${ANTEIL * 100} %` : wort[stufe], frist: Math.max(0, frist - this.zeit) }));
  }
  offeneForderungen() {
    return [...this.revier.values()].filter(e => e.deal?.offen >= 1).map(({ g, v, deal }) => ({ gruppe: g, viertel: v, titel: `Anteil an ${BANDEN[g].name}`, betrag: Math.round(deal.offen), inTagen: Math.max(0, deal.ab - this.zeit) / TAG, befehl: 'revierZahlen', daten: { gruppe: g, viertel: v } }));
  }

  // Neulinge hören sonst keine Meldungen der Banden, eine Warnung sollen sie aber verstehen
  sagen(text, art = 'schlecht') {
    const imp = this.imperium, leise = imp._leise;
    imp._leise = false;
    this.melden(text, art);
    imp._leise = leise;
  }
  spricht(f, text) { f.spruch = text; f.k.spruchBis = this.zeit + 4; }
  viertelBei(x, y) { return this.stadt.viertel.find(v => v.id !== 'umland' && x >= v.x && x < v.x + v.b && y >= v.y && y < v.y + v.h)?.id; }
  vertraegt(g) { return this.gruppen.get(g).frieden > 0 || (imBuendnis(this.st, g) && imBuendnis(this.st, this.ich)); }
  hatRevier(g, v) { return this.imperium.gebiete?.get(v)?.besitzer === g && !this.vertraegt(g); }
  wachenIn(g, v) { return [...this.imperium.figuren.values()].filter(f => f.art === 'rivale' && f.besitzer === g && f.auftrag?.typ === 'wache' && f.auftrag.viertel === v && f.leben > 0 && !f.feind && f.k); }
  /** Der Verkäufer, solange er noch in dem Viertel zu Fuß unterwegs ist. */
  verkaeufer(figur, v) {
    const f = figur === 'ich' ? this.imperium.ich : this.imperium.figuren.get(figur);
    return f && f.leben > 0 && f.karte === 'stadt' && (figur === 'ich' || f.besitzer === 'ich') && this.viertelBei(f.x, f.y) === v ? f : null;
  }

  /** Jeder Verkauf von Hand oder durch Dealer kommt hier an. */
  verkaufGesehen(verkauf) {
    const { x, y, figur, menge, geld } = objekt(verkauf), imp = this.imperium;
    if (!Number.isFinite(x) || !Number.isFinite(y) || typeof figur !== 'string' || !(menge > 0)) return;
    const v = this.viertelBei(x, y), g = imp.gebiete?.get(v)?.besitzer;
    if (!REVIERBANDEN.includes(g) || !this.hatRevier(g, v)) return;
    const e = this.revier.get(`${g}|${v}`);
    if (e?.deal) { e.deal.offen = rund(e.deal.offen + Math.max(0, zahl(geld)) * ANTEIL); return; }
    if (e?.frist > this.zeit || this.gaenge.some(a => a.g === g && a.v === v)) return;
    const f = this.wachenIn(g, v).find(w => Math.hypot(w.x - x, w.y - y) < (imp.nacht ? BLICK / 2 : BLICK) && freieSicht('stadt', w, { x, y }));
    if (!f) return;
    if (e?.stufe >= 2 && imp.dabei) { e.stufe++; return this.losschlagen(e, figur); }
    // Nach der ersten Warnung kommt er gleich selbst
    if (e?.stufe === 1 && imp.dabei) { this.gaenge.push({ art: 'bote', g, v, f: f.id, figur, bis: this.zeit + 90 }); return; }
    // Er meldet es weit weg vom Verkäufer: Bis dahin kann man ihn noch abfangen
    const ziel = Array.from({ length: 6 }, () => imp.punktIn(v)).reduce((a, b) => (Math.hypot(b.x - x, b.y - y) > Math.hypot(a.x - x, a.y - y) ? b : a));
    this.gaenge.push({ art: 'melden', g, v, f: f.id, figur, ziel, ab: this.zeit + 4, bis: this.zeit + 90 });
    const dx = x - f.x, dy = y - f.y;
    f.richtung = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'links' : 'rechts') : dy < 0 ? 'oben' : 'unten';
    this.spricht(f, 'Na, was seh ich da?');
    this.sagen(`${BANDEN[g].name}: ${f.name} hat ${figur === 'ich' ? 'dich' : imp.figuren.get(figur)?.name ?? 'deinen Dealer'} beim Verkaufen gesehen und will es melden.`);
  }

  revierTick() {
    const { zeit } = this;
    if (this.gaenge.length) this.gaenge = this.gaenge.filter(a => this.hatRevier(a.g, a.v) && this.gang(a, zeit));
    if (!(zeit >= (this.revierAb ?? 0))) return;
    this.revierAb = zeit + 1;
    this.einfall();
    this.erwischt();
    for (const [key, e] of this.revier) {
      if (this.imperium.gebiete?.get(e.v)?.besitzer !== e.g) { this.revier.delete(key); continue; }
      if (e.deal) { if (zeit >= e.deal.ab) this.abrechnen(e); } else if (zeit - e.seit >= ABKUEHLEN) { e.stufe--; e.seit = zeit; }
      if (!e.deal && e.stufe < 1) this.revier.delete(key);
    }
  }

  /** Ein Schritt eines Gangs; false, wenn er vorbei ist. Laufen lässt die Figur gefahr.js, hier wird nur ihr Ziel gesetzt. */
  gang(a, zeit) {
    if (a.art === 'warten') {
      const z = this.verkaeufer(a.figur, a.v);
      if (!z || zeit > a.bis) return false;
      const f = this.wachenIn(a.g, a.v).sort((p, q) => Math.hypot(p.x - z.x, p.y - z.y) - Math.hypot(q.x - z.x, q.y - z.y))[0];
      if (f) Object.assign(a, { art: 'bote', f: f.id });
      return true;
    }
    const f = this.imperium.figuren.get(a.f), da = f && f.leben > 0 && f.k;
    if (a.art === 'melden') {
      if (!da) return false;
      if (zeit < a.ab) { f.k.ruhe = a.ab; return true; }
      f.k.ruhe = 0; f.k.ziel = a.ziel;
      if (Math.hypot(f.x - a.ziel.x, f.y - a.ziel.y) > 40 && zeit < a.bis) return true;
      f.k.ziel = null;
      Object.assign(a, { art: 'warten', bis: zeit + 150 });
      return true;
    }
    if (!da) { a.art = 'warten'; return true; }
    // Wer das Viertel verlässt, hat verstanden
    const z = this.verkaeufer(a.figur, a.v);
    if (!z || zeit > a.bis) { f.k.ziel = null; return false; }
    if (Math.hypot(f.x - z.x, f.y - z.y) > REDEWEITE) { f.k.ruhe = 0; f.k.ziel = { x: z.x, y: z.y }; return true; }
    f.k.ruhe = zeit + 1;
    if (this.imperium._wahl || (z === this.imperium.ich && !this.imperium.angreifbar)) return true;
    f.k.ruhe = zeit + 5; f.k.ziel = null;
    this.ausrichten(a, f, z);
    return false;
  }

  ausrichten({ g, v, figur }, f, z) {
    const key = `${g}|${v}`, e = this.revier.get(key) ?? { g, v, stufe: 0, deal: null }, name = BANDEN[g].name, ort = this.viertelname(v), { zeit } = this;
    // Neulinge werden nur gewarnt
    e.stufe = this.imperium.dabei ? Math.min(4, e.stufe + 1) : 1;
    e.seit = zeit; e.frist = zeit + (this.imperium.dabei ? GEDULD[e.stufe] : TAG / 2);
    this.revier.set(key, e);
    if (e.stufe === 1) {
      this.spricht(f, 'Hier verkaufen nur wir.');
      this.sagen(`${name} (${ort}): Hier verkaufen nur wir. Geh woanders hin, sonst gibt es Ärger.`);
    } else if (e.stufe === 2) {
      this.spricht(f, 'Teilen oder gehen.');
      this.fragen(e, f, 'Teilen oder gehen', `${name} wollen ${ANTEIL * 100} % von allem, was du in ${ort} verkaufst. Verkaufst du einfach weiter, greifen sie an.`, [
        this.wahlAnteil(e),
        { text: `Reden (${Math.round(this.redeChance(g) * 100)} % Aussicht)`, tun: () => this.reden(e) },
        { text: 'Hier aufhören', tun: () => this.abziehen(e) },
      ]);
    } else this.losschlagen(e, figur);
  }

  /** Reden ist vorbei: Die Wachen im Viertel gehen los, und ein Trupp sucht den Verkäufer. */
  losschlagen(e, figur) {
    const imp = this.imperium, name = BANDEN[e.g].name, ich = figur === 'ich';
    Object.assign(e, { stufe: Math.min(4, Math.max(3, e.stufe)), seit: this.zeit, frist: this.zeit + GEDULD[4] });
    imp.alarm?.set(e.v, this.zeit + 30);
    imp.truppe?.(e.g, { figur }, e.stufe - 1);
    this.sagen(`${name} greifen ${ich ? 'dich' : imp.figuren.get(figur)?.name ?? 'deinen Dealer'} an! Verschwinde aus ${this.viertelname(e.v)}, wehr dich oder biete ihnen einen Anteil.`);
  }

  /** Wer sich lange zu Fuß in einem Bandenviertel aufhält, wird erst angestarrt und dann angegriffen. */
  erwischt() {
    const imp = this.imperium, { ich } = imp, wurf = () => imp.zufall?.() ?? Math.random();
    if (!imp.dabei || !imp.angreifbar || ich?.karte !== 'stadt' || this.zeit < TAG) return;
    const v = this.viertelBei(ich.x, ich.y), g = imp.gebiete?.get(v)?.besitzer;
    if (!REVIERBANDEN.includes(g) || this.vertraegt(g) || this.revier.get(`${g}|${v}`)?.deal) { this.fremd = Math.max(0, zahl(this.fremd) - 0.5); return; }
    this.fremdBis ??= 70 + 70 * wurf();
    this.fremd = zahl(this.fremd) + 1;
    if (this.fremd >= this.fremdBis * 0.5 && !this.fremdGesagt) { this.fremdGesagt = true; this.sagen(`${BANDEN[g].name} haben dich in ${this.viertelname(v)} gesehen. Bleib nicht zu lange.`); }
    if (this.fremd < this.fremdBis || !imp.truppe?.(g, { figur: 'ich' }, zahl(imp.wut?.get(g)) > 40 ? 3 : 2)) return;
    this.sagen(`${BANDEN[g].name} kommen auf dich zu! Lauf, wehr dich oder steig in ein Auto.`);
    this.fremd = 0; this.fremdGesagt = false; this.fremdBis = 130 + 130 * wurf();
  }

  /** Meine Mannschaften, die verkaufen. Gesehen und angegriffen wird, wer sie führt. */
  trupps() { return [...(this.imperium.bewohner?.mannschaften?.liste?.values() ?? [])].filter(m => m.art === 'verkauf'); }

  /** Hin und wieder kommt eine Bande in ein Viertel von dir und geht auf deine Dealer oder dich los. */
  einfall() {
    const imp = this.imperium, wurf = () => imp.zufall?.() ?? Math.random();
    this.einfallAb ??= this.zeit + TAG * (0.35 + 0.35 * wurf());
    if (this.zeit < this.einfallAb) return;
    this.einfallAb = this.zeit + 20;
    if (!imp.dabei) return;
    const meins = f => { const v = f.karte === 'stadt' && f.leben > 0 && !f.imFahrzeug && this.viertelBei(f.x, f.y); return v && imp.gebiete?.get(v)?.besitzer === 'ich' ? v : null; };
    const ziele = [...imp.figuren.values()].filter(f => f.besitzer === 'ich' && ((f.art === 'dealer' && f.auftrag?.typ === 'verkaufen') || this.trupps().some(m => m.fuehrer === f.id && f.auftrag?.typ === 'fuehren')) && !f.pause && meins(f)).map(f => [f.id, meins(f)]);
    if (imp.angreifbar && meins(imp.ich)) ziele.push(['ich', meins(imp.ich)]);
    const wut = g => zahl(imp.wut?.get(g)), banden = REVIERBANDEN.filter(g => [...(imp.gebiete?.values() ?? [])].some(x => x.besitzer === g) && !this.vertraegt(g)).sort((a, b) => wut(b) - wut(a));
    if (!ziele.length || !banden.length) return;
    // Meist kommt die wütendste Bande, je wütender, desto öfter
    const g = banden[wurf() < 0.6 ? 0 : Math.floor(wurf() * banden.length)], [figur, v] = ziele[Math.floor(wurf() * ziele.length)];
    if (!imp.truppe?.(g, { figur }, wut(g) > 40 ? 3 : 2)) return;
    this.einfallAb = this.zeit + TAG * (0.4 + 0.5 * wurf()) * (1 - wut(g) / 200);
    this.sagen(`${BANDEN[g].name} fallen in ${this.viertelname(v)} ein! Sie haben es auf ${figur === 'ich' ? 'dich' : imp.figuren.get(figur).name} abgesehen.`);
  }

  fragen(e, f, titel, text, wahl, ablauf) {
    const id = `revier|${e.v}|${e.stufe}`;
    this.imperium._wahl = { quelle: 'revier', id, titel, text, bild: f.aussehen, wahl, bis: this.zeit + 45, ablauf };
  }
  wahlAnteil(e) { return { text: `${ANTEIL * 100} % abgeben`, tun: () => this.anteilZusagen(e) }; }
  strafpreis() { return Math.round(grenze(100 + 0.02 * zahl(this.imperium.vermoegen), 100, 5000) / 10) * 10; }
  redeChance(g) { return grenze(0.45 + haltung(this.st, this.lage, g, this.ich) / 400, 0.15, 0.7); }

  anteilZusagen(e) {
    Object.assign(e, { deal: { offen: 0, ab: this.zeit + TAG }, stufe: 0, seit: this.zeit });
    this.revier.set(`${e.g}|${e.v}`, e);
    return `${BANDEN[e.g].name} lassen dich in ${this.viertelname(e.v)} verkaufen. Abgerechnet wird täglich.`;
  }
  versoehnen(e, preis) {
    this.gruppen.get(e.g).geld += preis;
    Object.assign(e, { stufe: 1, seit: this.zeit, frist: this.zeit + GEDULD[1] });
    return `${BANDEN[e.g].name} sind zufrieden. Verkaufen darfst du hier trotzdem nicht.`;
  }
  reden(e) {
    const imp = this.imperium;
    if ((imp.zufall?.() ?? Math.random()) >= this.redeChance(e.g)) return 'Sie hören gar nicht zu. Das Verbot bleibt.';
    Object.assign(e, { stufe: 1, seit: this.zeit, frist: this.zeit + TAG / 2 });
    return 'Einen halben Tag schauen sie weg. Danach bist du verschwunden.';
  }
  /** Alle Dealer, die in dem Viertel stehen sollen, warten auf neue Arbeit. */
  abziehen(e) {
    const weg = [...this.imperium.figuren.values()].filter(f => f.besitzer === 'ich' && f.auftrag?.typ === 'verkaufen' && f.auftrag.viertel === e.v);
    for (const f of weg) this.imperium.befehl?.('auftrag', { figur: f.id, auftrag: { typ: 'warten' } });
    for (const m of this.trupps()) if (m.ort === e.v && this.imperium.befehl?.('zurueckziehen', { figur: m.fuehrer, an: true })?.ok) weg.push(this.imperium.figuren.get(m.fuehrer));
    return `Du verkaufst nicht mehr in ${this.viertelname(e.v)}.${weg.length ? ` ${weg.map(f => f.name).join(', ')} ${weg.length > 1 ? 'warten' : 'wartet'} auf neue Arbeit.` : ''}`;
  }
  /** Zieht den Anteil von Bargeld und Versteck ab. */
  abrechnen(e) {
    const { konto } = this.imperium, name = BANDEN[e.g].name, betrag = Math.round(e.deal.offen);
    if (betrag > zahl(konto.geld) + zahl(konto.lagerGeld)) {
      Object.assign(e, { deal: null, stufe: 2, seit: this.zeit, frist: this.zeit + TAG / 4 });
      this.sagen(`Für den Anteil fehlt dir Bargeld. ${name} verbieten dir ${this.viertelname(e.v)}.`);
      return false;
    }
    e.deal = { offen: 0, ab: this.zeit + TAG };
    if (!betrag) return true;
    const a = Math.min(konto.geld, betrag);
    konto.geld = rund(konto.geld - a);
    konto.lagerGeld = rund(Math.max(0, zahl(konto.lagerGeld) - (betrag - a)));
    this.gruppen.get(e.g).geld += betrag;
    this.sagen(`Anteil an ${name}: ${dollar(betrag)}.`, 'info');
    return true;
  }

  /** Bandenmitglied in Reichweite, oder das Klubzimmer. */
  beiBande(g, v) { const { ich } = this.imperium; return this.imperium.nahe?.('klub') === true || this.wachenIn(g, v).some(f => Math.hypot(f.x - ich.x, f.y - ich.y) <= 120 && ich.karte === 'stadt'); }
  revierWahl(e, dazu) {
    const daten = { gruppe: e.g, viertel: e.v }, name = `${BANDEN[e.g].name}, ${this.viertelname(e.v)}`;
    if (e.deal) { if (e.deal.offen >= 1) dazu('revierZahlen', daten, `${name}: Anteil jetzt zahlen`, Math.round(e.deal.offen)); dazu('revierAbsage', daten, `${name}: Abmachung beenden`); return; }
    dazu('revierAnteil', daten, `${name}: ${ANTEIL * 100} % vom Verkauf anbieten`);
    if (e.stufe > 1) dazu('revierStrafe', daten, `${name}: Strafe zahlen`, this.strafpreis());
  }

  // Nach einer Pause (Tab im Hintergrund, Spiel geschlossen) wird nichts nachgeholt
  springen(d) {
    if (d > 0) streichen(this.st, this.pleiten(this.st.zug - 1, this.st.zug + d - 1, [...new Set(IDS.flatMap(id => Object.keys(this.st.g[id].an)))]), []);
    verschieben(this.st, d);
  }

  sprung(ziel) {
    const d = ziel - this.st.zug;
    if (!d) return;
    this.springen(d);
    for (const z of this.zuege) z.ab = Math.min(z.ab, ziel);
    for (const z of this.radio) z.ab += d;
    this.frisch = Math.max(this.frisch, 15);
    this.schnappschuss = this.spaeterTeilen = null;
  }

  weiter(still = false) {
    this.teileMich(this.kasseOffen.size > 0);
    this.kasseOffen.clear();
    this.lage = this.lageHolen();
    const { stand, ereignisse } = schritt(this.st, this.lage, this.imperium.saat ?? '');
    this.st = stand;
    if (still) return;
    this.radio = this.radio.filter(z => z.ab > this.st.zug - SICHERN);
    if (this.frisch) this.frisch--;
    for (const e of ereignisse) this.wirken(e);
    if (this.st.zug % SICHERN) return;
    const text = alsText(this.st);
    this.schnappschuss = { zug: this.st.zug, text };
    // Mit anderen im Raum schickt meist nur einer: Wer denselben Stand schon bekommen hat, spart sich seinen
    this.spaeterTeilen = { text, rest: this.geteilt.size > 1 ? wuerfel(`${this.imperium.name}|${this.st.zug}`) * 8 : 0 };
  }

  gebietRein(id, wert) {
    if (typeof id !== 'string' || !id.startsWith('bande:')) return false;
    if (id.startsWith('bande:s:')) {
      const name = id.slice(8);
      if (name && name.length <= 40 && name !== this.imperium.name) {
        if (!wert) this.geteilt.delete(name); else if (this.geteilt.has(name) || this.geteilt.size < 200) this.geteilt.set(name, spielerPruefen(wert));
      }
      return true;
    }
    const fremd = id === 'bande:stand' ? standPruefen(wert) : null, zug = this.jetztZug;
    if (!fremd || fremd.zug > zug + 6) return true;
    const text = alsText(fremd), s = this.schnappschuss;
    if (s && fremd.zug === s.zug) {
      if (this.spaeterTeilen && text <= s.text) this.spaeterTeilen = null;
      if (text < s.text) this.uebernehmen(fremd, zug);
    } else if (this.frisch && (!s || fremd.zug > s.zug)) this.uebernehmen(fremd, zug);
    return true;
  }

  uebernehmen(fremd, zug) {
    this.st = fremd;
    this.schnappschuss = { zug: fremd.zug, text: alsText(fremd) };
    this.frisch = 0;
    if (zug - fremd.zug > SICHERN) this.springen(zug - fremd.zug);
    while (this.st.zug < zug) this.weiter(true);
    this.lage = this.lageHolen();
  }

  wirken(e) {
    const imp = this.imperium, name = BANDEN[e.gruppe]?.name, ich = this.ich, trifftMich = e.spieler === ich;
    if (trifftMich && e.typ !== 'friedensangebot' && this.offenerFrieden(e.gruppe)) return;
    const stark = { kampf: rund(grenze(1.5 + zahl(e.waffen), 1, 4.5)), waffe: e.waffen >= 2 ? 'mp' : e.waffen >= 1 ? 'pistole' : 'messer' };
    if (e.typ === 'gebiet' && e.sieg) {
      imp.gebietSetzen?.(e.viertel, e.gruppe, 60);
      this.melden(e.opfer ? `${name} nehmen ${BANDEN[e.opfer].name} das Viertel ${this.viertelname(e.viertel)} ab.` : `${name} breiten sich aus: ${this.viertelname(e.viertel)}.`);
    } else if (e.typ === 'bau') imp.bauSetzen?.(e.platz, { art: e.art, stufe: 1, besitzer: e.gruppe });
    else if (e.typ === 'anteil' && e.anteil % 10 === 0) this.melden(`Börsengeflüster: ${name} besitzen jetzt ${e.anteil} % von ${firmenname(e.firma, this.st.zug * ZUG * 1000, imp.saat)}.`);
    else if (e.typ === 'pleite') this.melden(`Börsengeflüster: ${name} verlieren ${e.anteil} % von ${firmenname(e.firma, (this.st.zug - 2) * ZUG * 1000, imp.saat)}. Die Firma ist pleite.`);
    else if (e.typ === 'angriff' && trifftMich) imp.truppe?.(e.gruppe, { viertel: e.viertel }, e.n, stark);
    else if (e.typ === 'raub' && trifftMich) {
      const laster = [...(imp.logistik?.fahrzeuge?.values?.() ?? [])].find(f => f.besitzer === 'ich' && f.zustand === 'faehrt' && f.ladung);
      const bau = [...(imp.bauten ?? [])].find(([, b]) => b?.besitzer === 'ich');
      if (laster) imp.truppe?.(e.gruppe, { fahrzeug: laster.id }, e.n, stark);
      else if (bau) imp.truppe?.(e.gruppe, { bau: bau[0] }, e.n, stark);
    } else if (e.typ === 'anzeige' && trifftMich) {
      imp.fahndungPlus?.(8, 'Hinweis');
      const v = this.lage.viertel.find(v => v.besitzer === ich);
      if (v) imp.hitzePlus?.(v.id, 8, 'Hinweis');       // ohne Meldung: Wer es wissen will, muss jemanden fragen
    } else if (e.typ === 'friedensangebot' && trifftMich) {
      this.friedensangebote.set(e.gruppe, e.bis);
      this.melden(`${name} wollen Ruhe. Im Klub kannst du ohne Geld Frieden schließen.`, 'gut');
    } else if (e.typ === 'geruecht') this.melden(e.gegen === ich ? 'Die Banden treffen sich in einem Hinterzimmer. Es geht um dich, du bist ihnen zu stark.' : `Die Banden treffen sich in einem Hinterzimmer. Es geht um ${this.wer(e.gegen)}.`, e.gegen === ich ? 'schlecht' : 'info');
    else if (e.typ === 'buendnis') {
      const mit = e.mit.map(m => this.wer(m)).join(' und ');
      if (e.gegen === ich) this.melden(`Bündnis gegen dich: ${mit}. Sie planen schon. Geld, ein Viertel oder Verrat können es sprengen (Klub).`, 'schlecht');
      else this.melden(`Bündnis gegen ${this.wer(e.gegen)}: ${mit}.${e.schwache.includes(ich) ? ' Sie hätten dich gern dabei (Klub).' : ''}`);
    } else if (e.typ === 'buendnisEnde') {
      const warum = { zerstritten: 'Sie trauen einander nicht mehr', schwach: 'Der Gegner ist klein genug', zeit: 'Allen ist das Geld ausgegangen' }[e.grund];
      this.melden(`Das Bündnis gegen ${this.wen(e.gegen)} ist vorbei. ${warum}.`, e.gegen === ich ? 'gut' : 'info');
    }
  }

  bieten(dt) {
    const imp = this.imperium, h = imp.geschaeft;
    if (!h || !imp.bandeBietet || this.geteilt.size > 1 || (this.bietPause -= dt) > 0) return;
    this.bietPause = 7;
    if (istBande(h.hoechstbietender)) return;
    for (const id of IDS) {
      const g = this.gruppen.get(id), w = wuerfel(`${imp.saat ?? ''}|${h.id}|${id}`);
      const hoechstens = Math.min(g.geld - BANDEN[id].reserve, zahl(h.richtwert) * BANDEN[id].gier * (0.6 + 0.5 * w));
      const gebot = Math.ceil(Math.max(zahl(h.mindestgebot), zahl(h.hoechstgebot) * 1.1 + 1));
      if (w > 0.35 && gebot <= hoechstens && g.aktiv) { imp.bandeBietet(id, gebot); return; }
    }
  }

  // --- Befehle ---

  beweispreis() { return Math.round(grenze(160 + 0.02 * zahl(this.imperium.vermoegen), 160, 5000) / 10) * 10; }
  preis(id) { return friedenspreis(this.st, this.lage, id, this.ich); }
  gegenMich(id) { return this.st.b?.gegen === this.ich && imBuendnis(this.st, id) && !this.offenerFrieden(id); }
  zwietrachtChance(id) { return grenze(0.3 + (this.geruechtUeber(id) ? 0.25 : 0) + haltung(this.st, this.lage, id, this.ich) / 400, 0.1, 0.7); }

  befehl(typ, daten) {
    if (typeof typ !== 'string' || !Object.hasOwn(BEFEHLE, typ)) return null;
    if (!BEFEHLE[typ].strasse && !(this.imperium.nahe?.('klub') ?? true)) return nein('Verhandelt wird im Klub, auf neutralem Boden.');
    const d = objekt(daten);
    if (BEFEHLE[typ].gruppe && (!istBande(d.gruppe) || !aktiv(this.lage, d.gruppe))) return nein('Diese Bande gibt es hier nicht.');
    return BEFEHLE[typ].tun(this, d, d.gruppe);
  }

  moeglich(id) {
    const wen = istBande(id) ? [id] : id === 'klub' ? IDS : [], liste = [], bar = zahl(this.imperium.konto?.geld);
    const dazu = (befehl, daten, text, preis) => liste.push({ befehl, daten, text, ...(preis && { preis, zahlart: 'bar', ...(preis > bar && { gesperrt: 'Zu wenig Bargeld dabei' }) }) });
    for (const g of wen) {
      const { name, aktiv: da, frieden } = this.gruppen.get(g);
      if (!da) continue;
      if (this.gegenMich(g)) {
        dazu('buendnisSprengen', { gruppe: g, art: 'geld' }, `${name} aus dem Bündnis kaufen`, this.preis(g));
        const v = this.abtretbar();
        if (v) dazu('buendnisSprengen', { gruppe: g, art: 'gebiet', viertel: v.id }, `${name} das Viertel ${v.name} überlassen`);
        dazu('buendnisSprengen', { gruppe: g, art: 'verrat' }, `${name}: Misstrauen säen (${Math.round(this.zwietrachtChance(g) * 100)} % Aussicht)`, this.beweispreis());
      } else if (!frieden && !imBuendnis(this.st, this.ich)) {
        if (this.friedensangebote.get(g) > this.st.zug) dazu('friedenAnbieten', { gruppe: g, betrag: 0 }, `${name}: Friedensangebot annehmen`);
        else dazu('friedenAnbieten', { gruppe: g, betrag: this.preis(g) }, `${name}: 5 Minuten Frieden kaufen`, this.preis(g));
      }
    }
    if (id === 'klub') for (const e of this.revier.values()) this.revierWahl(e, dazu);
    const f = typeof id === 'string' ? this.imperium.figuren?.get(id) : null;
    if (f?.art === 'rivale' && f.auftrag?.typ === 'wache' && REVIERBANDEN.includes(f.besitzer) && this.hatRevier(f.besitzer, f.auftrag.viertel)) {
      const v = f.auftrag.viertel;
      if (this.gaenge.some(a => a.art === 'melden' && a.f === id)) dazu('revierSchweigen', { figur: id }, 'Schweigegeld', this.schweigepreis());
      this.revierWahl(this.revier.get(`${f.besitzer}|${v}`) ?? { g: f.besitzer, v, stufe: 0, deal: null }, dazu);
    }
    if (id === 'klub' && this.st.b) {
      if (imBuendnis(this.st, this.ich)) dazu('buendnisVerlassen', {}, 'Bündnis verlassen (sie merken sich das)');
      else if (this.st.b.gegen !== this.ich) dazu('buendnisBeitreten', {}, `Dem Bündnis gegen ${this.wer(this.st.b.gegen)} beitreten`);
    }
    return liste;
  }

  schweigepreis() { return Math.max(30, Math.round(this.strafpreis() / 30) * 10); }

  abtretbar(id) {
    const meine = this.lageHolen().viertel.filter(v => v.besitzer === this.ich);
    return id === undefined ? meine.sort((a, b) => a.wohlstand - b.wohlstand)[0] : meine.find(v => v.id === id);
  }

  stand() {
    return kopie({ st: this.st, ich: { z: this.zuege }, nr: this.nr, rev: this.revierRaus() });
  }
}

const ja = text => ({ ok: true, text });
const nein = text => ({ ok: false, text });

const revierBefehl = tun => ({ gruppe: true, strasse: true, tun(r, d, g) {
  if (!REVIERBANDEN.includes(g) || typeof d.viertel !== 'string' || !r.hatRevier(g, d.viertel)) return nein('Hier hat diese Bande nichts zu sagen.');
  if (!r.beiBande(g, d.viertel)) return nein('Geh näher ran.');
  return tun(r, r.revier.get(`${g}|${d.viertel}`), g, d.viertel);
} });
const BEFEHLE = {
  revierAnteil: revierBefehl((r, e, g, v) => (e?.deal ? nein('Das ist schon abgemacht.') : ja(r.anteilZusagen(e ?? { g, v, frist: 0 })))),
  revierStrafe: revierBefehl((r, e) => {
    if (!(e?.stufe > 1)) return nein('Sie wollen gerade nichts von dir.');
    const preis = r.strafpreis();
    return r.imperium.zahlen?.(preis, 'bar') ? ja(r.versoehnen(e, preis)) : nein('So viel Bargeld hast du nicht dabei.');
  }),
  revierAbsage: revierBefehl((r, e) => {
    if (!e?.deal) return nein('Es gibt keine Abmachung.');
    if (!r.abrechnen(e)) return nein('Dafür fehlt dir Bargeld.');
    Object.assign(e, { deal: null, stufe: 1, seit: r.zeit, frist: r.zeit + GEDULD[1] });
    return ja('Abgerechnet. Ab jetzt ist Verkaufen hier wieder verboten.');
  }),
  // Geht aus der Übersicht der Schulden, deshalb ohne Weg
  revierZahlen: { gruppe: true, strasse: true, tun(r, d, g) {
    const e = r.revier.get(`${g}|${d.viertel}`);
    if (!(e?.deal?.offen >= 1)) return nein('Hier ist nichts offen.');
    if (Math.round(e.deal.offen) > zahl(r.imperium.konto.geld) + zahl(r.imperium.konto.lagerGeld)) return nein('Dafür fehlt dir Bargeld.');
    r.abrechnen(e);
    return ja('Bezahlt.');
  } },
  revierSchweigen: { strasse: true, tun(r, d) {
    const a = r.gaenge.find(x => x.art === 'melden' && x.f === d.figur), f = a && r.imperium.figuren.get(a.f), { ich } = r.imperium;
    if (!f || !(f.leben > 0)) return nein('Dafür ist es zu spät.');
    if (Math.hypot(f.x - ich.x, f.y - ich.y) > 120) return nein('Geh näher ran.');
    const preis = r.schweigepreis();
    if (!r.imperium.zahlen?.(preis, 'bar')) return nein('So viel Bargeld hast du nicht dabei.');
    r.gaenge.splice(r.gaenge.indexOf(a), 1);
    f.geld = zahl(f.geld) + preis; f.k.ziel = null;
    r.spricht(f, 'Ich hab nichts gesehen.');
    return ja(`${f.name} hat nichts gesehen.`);
  } },
  friedenAnbieten: { gruppe: true, tun(r, d, g) {
    const name = BANDEN[g].name, preis = r.preis(g), umsonst = r.friedensangebote.get(g) > r.st.zug && !r.gegenMich(g);
    const betrag = Math.min(1e6, Math.max(0, Math.floor(zahl(d.betrag))));
    if (r.gruppen.get(g).frieden) return nein(`Mit ${name} herrscht schon Ruhe.`);
    if (imBuendnis(r.st, r.ich)) return nein('Du bist im Bündnis, da greift dich keine Bande an.');
    if (!umsonst && betrag < preis) return nein(`${name} lachen. Unter ${dollar(preis)} reden sie nicht.`);
    if (betrag && !r.imperium.zahlen?.(betrag, 'bar')) return nein('So viel Bargeld hast du nicht dabei.');
    r.friedensangebote.delete(g);
    if (r.gegenMich(g)) r.imperium.zaehlen?.('buendnis');
    r.imperium.wut?.set?.(g, 0);
    r.ziehen({ art: 'frieden', g, b: betrag });
    return ja(`${name} geben dir fünf Minuten Ruhe. Nimmst du ihnen ein Viertel ab, ist es vorbei.`);
  } },
  buendnisSprengen: { gruppe: true, tun(r, d, g) {
    const name = BANDEN[g].name;
    if (!r.gegenMich(g)) return nein(`${name} sind in keinem Bündnis gegen dich.`);
    if (d.art === 'geld') return BEFEHLE.friedenAnbieten.tun(r, { betrag: d.betrag ?? r.preis(g) }, g);
    if (d.art === 'gebiet') {
      const v = r.abtretbar(d.viertel);
      if (!v) return nein('Dieses Viertel gehört dir nicht.');
      if (r.imperium.gebietAbtreten) r.imperium.gebietAbtreten(v.id, g);
      else Object.assign(r.imperium.gebiete.get(v.id), { besitzer: g, einfluss: 60 });
      r.ziehen({ art: 'frieden', g });
      r.imperium.zaehlen?.('buendnis');
      return ja(`${v.name} gehört jetzt ${name}. Dafür steigen sie aus.`);
    }
    if (d.art !== 'verrat') return nein('Geld, Gebiet oder Verrat?');
    const chance = r.zwietrachtChance(g), preis = r.beweispreis();
    if (!r.imperium.zahlen?.(preis, 'bar')) return nein(`Gefälschte Beweise kosten ${dollar(preis)} in bar.`);
    const ok = wuerfel(`${r.imperium.saat ?? ''}|zwietracht|${r.imperium.name}|${r.nr}`) < chance;
    r.ziehen({ art: 'zwietracht', g, ok });
    if (!ok) return nein(`${name} durchschauen die Sache. Das Geld ist weg, die Laune auch.`);
    r.imperium.zaehlen?.('buendnis');
    return ja(`${name} glauben, dass die anderen sie verkaufen wollen, und steigen aus.`);
  } },
  buendnisBeitreten: { tun(r) {
    if (!r.st.b || r.st.b.gegen === r.ich) return nein('Es gibt gerade kein Bündnis, das dich will.');
    if (imBuendnis(r.st, r.ich) || r.offeneZuege().some(z => z.art === 'beitritt')) return nein('Du gehörst schon dazu.');
    r.ziehen({ art: 'beitritt', g: 'vipern' });
    r.imperium.zaehlen?.('buendnis');
    return ja('Du bist dabei. Solange es hält, lassen dich die Banden darin in Ruhe.');
  } },
  buendnisVerlassen: { tun(r) {
    if (!imBuendnis(r.st, r.ich)) return nein('Du bist in keinem Bündnis.');
    r.ziehen({ art: 'austritt', g: 'vipern' });
    return ja('Du bist raus. Vergessen werden sie das nicht.');
  } },
};
