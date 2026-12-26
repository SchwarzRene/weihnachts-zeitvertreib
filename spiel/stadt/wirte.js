// Wirte als Großabnehmer: jeder Klub, jede Bar, jedes Restaurant und mancher Imbiss. Gehört zu bewohner.js und wird nur von dort benutzt.
//
// Ein Wirt verkauft an seine Gäste, also nur, wenn wirklich welche da sind. Er zahlt `preis` je verkauftem Paket und behält den Rest.
// Hauptlieferant ist je Lokal immer nur einer: ich, ein Mitspieler oder eine Bande. Das steht im gemeinsamen Eintrag wirt:<ort>
// { w: wer, n: Nutzen für den Wirt 0..100, t: seit [s], z: geschlossen bis [s] }. Alles andere (Bestand, Preis, Laune) bleibt privat.
// Ware kommt nicht von allein: Man bringt sie selbst, schickt Läufer (Befehl `beliefern` über alsFigur) oder Laster (anliefern).
// Nur der erste Wirt holt bis zu 15 Pakete am Tag selbst ab. Eigener Klub (imperium.klub.stufe > 0): kein Anteil, eigene Gefahr.

import { heimDazu } from '../handel/hallen.js';
import { KARTEN } from './welt.js';
import { SORTEN, davon, geben, istSorte, nehmen } from '../handel/waren.js';
import { NAMEN } from '../leute/geschichten.js';
import { wuerfel } from '../geld/bank.js';
import { STRASSE, abstand, dollar, ganz, istObjekt, klemme, lebt, rund, text as saubererText, zahl } from '../regeln/werte.js';

const TAG = 480, SPERRSTUNDE = 18, KOFFERRAUM = 20;
const BANDEN = ['vipern', 'krone', 'docks'];
const KLASSEN = ['einfach', 'mittel', 'nobel'];
// rate: Pakete je Gast und Stunde, platz: so viel passt in den Schrank, tag: übliche Tagesmenge bei nur einem Lokal dieser Art
const ARTEN = {
  klub: { name: 'Klub', rate: 0.33, platz: 200, tag: 70, aufschlag: 1.25 },
  bar: { name: 'Bar', rate: 0.43, platz: 100, tag: 50, aufschlag: 1.05 },
  restaurant: { name: 'Restaurant', rate: 0.3, platz: 90, tag: 45, aufschlag: 1.15 },
  diner: { name: 'Diner', rate: 0.04, platz: 15, tag: 10, aufschlag: 0.9 },
};
// Nobel will Güte und Ruhe, einfach will es billig
const PUBLIKUM = {
  einfach: { preis: 0.86, geld: 1.4, guete: 4, ruhe: 0.05, satz: 'einfache Leute, billig muss es sein' },
  mittel: { preis: 1, geld: 1, guete: 8, ruhe: 0.15, satz: 'gemischte Gäste' },
  nobel: { preis: 1.22, geld: 0.7, guete: 16, ruhe: 0.4, satz: 'feine Gäste, gute Ware und keine Aufregung' },
};
// Nur in Partien mit drei Waren: was die Gäste je Art am liebsten nehmen. Nobel nimmt nur Schnee. Preis im Verhältnis zu Schnee
const GESCHMACK = { klub: { lsd: 0.45 }, bar: { gras: 0.45, lsd: 0.05 }, diner: { gras: 0.75 }, restaurant: { gras: 0.2 } };
const WERT = { schnee: 1, gras: 0.45, lsd: 0.95 };
const ja = (text = '', mehr) => ({ ok: true, text, ...mehr });
const nein = (text, mehr) => ({ ok: false, text, ...mehr });

/** Wie viele Leute in der Stadt wohnen: zweieinhalb je Wohnung, höchstens 2.500. */
const einwohner = (karte) => klemme(Math.round(((karte.tueren ?? []).reduce((n, t) => n + (t.wohnungen || 0), 0) * 2.5) / 100) * 100, 100, 2500);
export const EINWOHNER = einwohner(KARTEN.stadt);

/** Alle Lokale einer Karte, geprüft. Ohne `karte.lokale` gilt je Art der eine Ort gleichen Namens. */
export function stadtlokale(karte) {
  const viertelBei = (o) => karte.viertel.find((v) => v.id !== 'umland' && o.x >= v.x && o.x < v.x + v.b && o.y >= v.y && o.y < v.y + v.h), da = new Set(), liste = [];
  const roh = Array.isArray(karte.lokale) && karte.lokale.length ? karte.lokale : Object.keys(ARTEN).filter((a) => karte.orte[a]).map((a) => ({ id: a, art: a, ...karte.orte[a], klasse: 'mittel' }));
  for (const l of roh) {
    if (!istObjekt(l) || typeof l.id !== 'string' || !Object.hasOwn(ARTEN, l.art ?? '') || da.has(l.id) || !Number.isFinite(l.x + l.y)) continue;
    const v = karte.viertel.find((x) => x.id === l.viertel) ?? viertelBei(l) ?? karte.viertel[0];
    da.add(l.id);
    liste.push({ id: l.id, art: l.art, name: l.name ?? ARTEN[l.art].name, viertel: v.id, wohlstand: v.wohlstand ?? 2, rivale: v.rivale ?? null, x: l.x, y: l.y, klasse: KLASSEN.includes(l.klasse) ? l.klasse : 'mittel' });
  }
  const leute = einwohner(karte) / 1000;
  // Viele Lokale teilen sich dieselben Gäste, also ist auch die übliche Menge je Lokal kleiner
  for (const l of liste) { const n = liste.filter((x) => x.art === l.art).length, a = ARTEN[l.art]; l.platz = Math.max(4, Math.round(a.platz * Math.min(1, (leute / n) ** 0.4))); l.tag = Math.max(1, Math.round(a.tag * Math.min(1, (leute / n) ** 0.75))); }
  return liste;
}
export const LOKALE = stadtlokale(KARTEN.stadt);

export class Wirte {
  #geaendert = new Set();
  #tag = null; #abend = null;

  constructor(bewohner, stand = null) {
    this.bewohner = bewohner;
    const s = istObjekt(stand) ? stand : {}, roh = istObjekt(s.l) ? s.l : {}, jetzt = this.sek;
    this.lokale = new Map();
    for (const ort of LOKALE) {
      const { id } = ort, r = Object.hasOwn(roh, id) && Array.isArray(roh[id]) ? roh[id] : [], w = (k) => wuerfel(`${bewohner.saat}|wirt|${id}|${k}`), weiblich = w('w') < 0.5;
      const grund = ort.rivale && ort.art !== 'diner' && w('b') < 0.7 ? ort.rivale : null, wer = r.length ? this.#wer(r[0]) : grund, wesen = [['gierig', w('g')], ['treu', w('t')], ['gesprächig', w('r')], ['vorsichtig', w('v')]].sort((a, b) => b[1] - a[1])[0][0];
      this.lokale.set(id, {
        id, ort, art: ort.art, klasse: ort.klasse, viertel: ort.viertel,
        // Der Mensch hinter dem Tresen, für alle im Raum derselbe
        wirt: { name: NAMEN.vor[Math.floor(w('n') * Math.floor(NAMEN.vor.length / 2)) * 2 + (weiblich ? 1 : 0)], weiblich, wesen, aussehen: bewohner.aussehenFuer(`${bewohner.saat}|wirt|${id}`, weiblich, { [ort.klasse === 'nobel' ? 'reich' : ort.art === 'klub' ? 'nacht' : 'arbeit']: true }) },
        gier: 0.2 + 0.16 * w('g'), treue: w('t'), redselig: w('r'), vorsicht: w('v'), will: ort.art !== 'diner' || w('d') < 0.5,
        wer, nutzen: zahl(r[1], 0, 100, grund ? 40 + 10 * w('k') : 0), seit: zahl(r[2], 0, jetzt, 0), zu: zahl(r[3], 0, jetzt + 2 * TAG, 0),
        bez: zahl(r[4], 0, 100, 20), bestand: zahl(r[5], 0, 500, 0), offen: zahl(r[6], 0, 1e6, 0), preis: zahl(r[7], 0, 500, 0),
        vertrag: wer === 'ich' && zahl(r[8], 0, 200, 0) >= 1 ? { menge: ganz(r[8], 1, 200, 1), preis: zahl(r[9], 1, 500, 40), holt: r[10] === 1, tag: zahl(r[11], 0, 1e9, 0) } : null,
        heute: zahl(r[12], 0, 1000, 0), gestern: zahl(r[13], 0, 1000, 0), auffaellig: zahl(r[14], 0, 100, 0), gebot: zahl(r[15], 0, 100, 0), leer: zahl(r[16], 0, 1e5, 0), gefehlt: ganz(r[17], 0, 99, 0),
        sorte: istSorte(r[21]) ? r[21] : r[8] >= 1 || r[5] >= 1 ? 'schnee' : this.#geschmack(ort),   // alte Absprachen gelten für Schnee
        druck: zahl(r[18], 0, 60, 0), gebracht: zahl(r[19], 0, 1000, 0), bedroht: zahl(r[20], 0, 1e9, 0), rest: 0,
      });
    }
    // Es kann nur einer selbst abholen
    let holt = false;
    for (const l of this.lokale.values()) if (l.vertrag?.holt) { if (holt) l.vertrag.holt = false; holt = true; }
    this.#tag = Number.isInteger(s.tag) ? s.tag : null;
    this.#abend = Number.isInteger(s.abend) ? s.abend : null;
  }

  get imperium() { return this.bewohner.imperium; }
  get sek() { return this.bewohner.ms / 1000; }
  #wer(w) { return w === null || w === undefined ? null : w === 'ich' || BANDEN.includes(w) ? w : saubererText(w, 24) || null; }
  #melden(t, art = 'info') { this.imperium.melden?.(t, art); }
  #werName(w) { return BANDEN.includes(w) ? this.imperium.bandenName?.(w) ?? w : w; }
  #meiner(l) { return l.id === 'klub' && zahl(this.imperium.klub?.stufe, 0, 9, 0) > 0; }
  #hitze(l) { return zahl(this.imperium.hitze?.get?.(l.viertel), 0, 100, 0); }
  #lieferant(l) { return l.wer && l.wer !== 'ich' && !BANDEN.includes(l.wer) && this.sek - l.seit > 3 * TAG ? null : l.wer; }

  gesperrt(ort) { return (this.lokale.get(ort)?.zu ?? 0) > this.sek; }
  /** Geschlossen, frisch durchsucht oder in einem heißen Viertel: Dann gehen Gäste lieber woandershin. */
  meidet(ort, keim) {
    const l = this.lokale.get(ort);
    if (!l) return false;
    const d = this.sek - l.zu, los = keim % 100;
    if (l.zu && d < 0) return true;
    if (l.zu && d < 2 * TAG && los < 35 * (1 - d / (2 * TAG))) return true;
    return los < (this.#hitze(l) - 65) * (l.klasse === 'nobel' ? 2 : 1);
  }
  /** Wie viel hier noch hineinpasst oder heute gebraucht wird; damit ein Läufer weiß, was er mitnimmt. */
  uhrGestellt() { this.#tag = this.#abend = null; }
  /** Die eine Sorte, die der Wirt nimmt. Sie steht je Lokal fest und ist für alle im Raum gleich. */
  wunsch(ort) { return this.lokale.get(ort)?.sorte ?? 'schnee'; }
  #geschmack({ id, art, klasse }) {
    if (!this.imperium.dreiWaren || klasse === 'nobel') return 'schnee';
    let w = wuerfel(`${this.bewohner.saat}|wirt|${id}|s`);
    for (const [sorte, teil] of Object.entries(GESCHMACK[art] ?? {})) if ((w -= teil) < 0) return sorte;
    return 'schnee';
  }
  bedarf(ort) { const l = this.lokale.get(ort); return !l?.will || this.gesperrt(ort) ? 0 : Math.max(0, Math.min(l.vertrag ? Math.ceil(l.vertrag.menge * 1.5) : l.ort.tag, l.ort.platz) - Math.floor(l.bestand)); }

  // --- Preise und Wille ---

  /** Was Gäste je Paket zahlen. */
  ladenpreis(l) {
    const lage = typeof this.imperium.markt === 'number' ? this.imperium.markt : zahl(this.imperium.marktlage, 0.5, 2, 1);
    return STRASSE * (0.8 + 0.2 * l.ort.wohlstand) * ARTEN[l.art].aufschlag * PUBLIKUM[l.klasse].preis * lage * WERT[l.sorte];
  }
  get #guete() { return ganz(this.imperium.markt?.qualitaet, 1, 3, 2); }
  geschuetzt(l) {
    const s = this.imperium;
    if (this.bewohner.mannschaften?.schutz(l.viertel) > 0.2) return true;
    return (s.listen?.eigene ?? []).some((f) => f.art === 'kaempfer' && lebt(f) && f.karte === 'stadt' && abstand(f, l.ort) < 320);
  }
  /** Der Anteil, den der Wirt will: Gier, Gefahr und fehlender Schutz machen ihn teurer, Vertrauen, Güte und Angst billiger. */
  anteil(l) {
    if (this.#meiner(l)) return 0;
    return klemme(l.gier + (this.geschuetzt(l) ? 0 : 0.05) + (this.#hitze(l) / 100) * 0.1 * (0.5 + l.vorsicht) + Math.min(0.09, l.gefehlt * 0.03) - l.bez * 0.0012 - l.druck * 0.002 - (this.#guete - 2) * PUBLIKUM[l.klasse].guete * 0.004, 0.08, 0.55);
  }
  /** Mehr zahlt er dir je Paket nicht. */
  hoechstpreis(l) { return Math.round(this.ladenpreis(l) * (1 - this.anteil(l))); }
  #nutzen(l, preis) {
    const p = PUBLIKUM[l.klasse];
    return klemme(45 + ((this.hoechstpreis(l) - preis) / this.ladenpreis(l)) * 160 * p.geld + l.bez * 0.3 + (this.geschuetzt(l) ? 8 : 0) + (this.#guete - 2) * p.guete + l.druck - l.gefehlt * 6 - zahl(this.imperium.konto?.fahndung, 0, 100, 0) * p.ruhe, 0, 100);
  }

  // --- Takt ---

  sekunde() {
    const s = this.imperium, u = this.bewohner.uhr;
    if (this.#tag !== u.tag) { if (this.#tag !== null) for (const l of this.lokale.values()) this.#tageswechsel(l, u); this.#tag = u.tag; }
    if (u.stunde >= SPERRSTUNDE && this.#abend !== u.tag) { this.#abend = u.tag; for (const l of this.lokale.values()) if (l.vertrag) this.#abendkontrolle(l, u.tag); }
    for (const l of this.lokale.values()) {
      if (l.bestand < 1 && !l.vertrag) continue;
      const a = ARTEN[l.art], gaeste = this.gesperrt(l.id) || !this.bewohner.offen(l.id) ? 0 : this.bewohner.gaeste(l.id);
      if (gaeste < 2) continue;
      const fremd = this.#lieferant(l), konkurrenz = fremd && fremd !== 'ich' ? 0.45 : 1, meins = this.#meiner(l);
      // Ein voller Schrank verführt dazu, mehr zu verkaufen. Bei Hitze trauen sich weniger.
      l.rest += (gaeste * a.rate * (0.65 + 0.85 * Math.min(1, l.bestand / l.ort.platz)) * konkurrenz * (1 - Math.max(0, this.#hitze(l) - 60) / 60)) / 20;
      if (l.rest < 1) continue;
      l.rest -= 1;
      if (l.bestand < 1) { l.leer++; continue; }
      const geld = meins ? this.ladenpreis(l) : l.preis;
      l.bestand -= 1; l.heute += 1; l.offen = rund(l.offen + geld, 2);
      l.auffaellig = klemme(l.auffaellig + (160 / l.ort.tag) * Math.max(0, l.heute / (l.ort.tag * (u.wochenende ? 1.7 : 1)) - 0.8), 0, 100);
      s.zaehlen?.('wareVerkauft', 1); s.zaehlen?.('geldVerdient', geld); s.buch?.buchen('wirte', geld, l.name ?? l.ort?.name ?? l.wirt?.name);
      if (s.konto) s.konto.ruf = zahl(s.konto.ruf, 0, 1e9, 0) + 0.06;
      s.hitzePlus?.(l.viertel, 0.02); s.fahndungPlus?.(meins ? 0.02 : 0.01);
      this.#razziaPruefen(l);
    }
  }

  #razziaPruefen(l) {
    if (l.bestand < 1) return;
    const s = this.imperium, meins = this.#meiner(l), druck = Math.max(0, (l.auffaellig - 30) / 70) + Math.max(0, (this.#hitze(l) - 65) / 60);
    if (!druck || this.bewohner.zufall() > (0.55 / l.ort.tag) * druck * (meins ? 1.35 : 1) * (zahl(s.gunst?.polizei, 0, 1e6, 0) > 0 ? 0.35 : 1)) return;
    const ware = Math.floor(l.bestand), geld = Math.round(l.offen * (meins ? 0.8 : 0.5));
    Object.assign(l, { bestand: 0, offen: rund(l.offen - geld, 2), auffaellig: 15, zu: Math.floor(this.sek + TAG * (0.7 + this.bewohner.zufall() * 0.6)), bez: Math.max(0, l.bez - 18) });
    this.#geaendert.add(l.id);
    s.hitzePlus?.(l.viertel, 12); s.fahndungPlus?.(meins ? 14 : 5);
    this.#melden(`Razzia: ${l.ort.name} ist geschlossen. ${ware} Pakete und ${dollar(geld)} sind weg.`, 'schlecht');
  }

  /** Abends zählt der Wirt nach. Der eine, der selbst fährt, holt bei dir zu Hause ab und bringt das Geld mit. */
  #abendkontrolle(l, tag) {
    if (this.gesperrt(l.id)) return;
    const k = this.imperium.konto, v = l.vertrag;
    if (v.holt) {
      const soll = Math.max(0, Math.min(v.menge, l.ort.platz - Math.floor(l.bestand))), n = Math.min(soll, Math.floor(davon(k, l.sorte, 'lagerWare'))), geld = Math.floor(l.offen);
      nehmen(k, n, l.sorte, 'lagerWare'); this.#einraeumen(l, n, v.preis); l.offen = rund(l.offen - geld, 2);
      k.lagerGeld = rund(zahl(k.lagerGeld, 0, 1e13, 0) + geld, 2);
      if (n && n === soll) this.#melden(`${l.ort.name}: ${n} Pakete abgeholt, ${dollar(geld)} liegen zu Hause.`, 'gut');
    }
    const gut = l.bestand >= v.menge * 0.6 || l.gebracht >= v.menge * 0.7;
    l.gebracht = 0;
    if (gut) { l.gefehlt = Math.max(0, l.gefehlt - 1); l.bez = Math.min(100, l.bez + 3 + (this.geschuetzt(l) ? 1.5 : 0)); return; }
    // Am Tag der Absprache und am Tag danach drückt er ein Auge zu
    if (tag <= v.tag + (v.holt ? 0 : 1)) return;
    l.gefehlt++; l.bez = Math.max(0, l.bez - 7);
    this.#melden(`${l.wirt.name} (${l.ort.name}) hat umsonst auf deine Lieferung gewartet. ${v.menge} Pakete am Tag waren ausgemacht.`, 'schlecht');
  }

  #tageswechsel(l, u) {
    const s = this.imperium, z = () => this.bewohner.zufall(), h = this.#hitze(l);
    l.gestern = l.heute; l.heute = 0; l.auffaellig = Math.max(0, l.auffaellig - 10); l.druck = Math.max(0, l.druck - 4);
    if (!this.#lieferant(l)) l.wer = null;
    if (l.wer !== 'ich' || this.#meiner(l)) return;
    if (!l.vertrag && l.bestand < 1) { if (this.sek - l.seit > 2 * TAG) { l.wer = null; l.nutzen = 0; this.#merken(l); } return; }
    if (l.leer > 6) l.bez = Math.max(0, l.bez - 3);
    l.leer = 0;
    // Wer Angst hat oder dich nicht mag, erzählt dem Falschen davon. Man sieht nur die Folgen.
    if (z() < l.redselig * (0.03 + Math.max(0, h - 45) / 350 + Math.max(0, 25 - l.bez) / 200 + l.druck / 250)) { s.fahndungPlus?.(6); s.hitzePlus?.(l.viertel, 7); }
    if (l.gefehlt >= 3) return this.#verlassen(l, null, 'will nicht mehr mit dir arbeiten: zu oft umsonst gewartet', 0);
    // Eine Bande bietet mit. Der Wirt sagt es dir und wartet einen Tag, erst dann wechselt er.
    const bande = BANDEN.find((b) => s.gebiete?.get?.(l.viertel)?.besitzer === b) ?? null, mein = this.#nutzen(l, l.vertrag?.preis ?? this.hoechstpreis(l)) + 8 * l.treue;
    l.nutzen = klemme(mein, 0, 100);
    this.#merken(l);
    if (l.gebot) {
      if (l.gebot > mein && bande) return this.#verlassen(l, bande, `kauft jetzt bei ${this.#werName(bande)}`, l.gebot);
      l.gebot = 0;
    } else if (bande && z() < 0.13 && mein < 62) {
      l.gebot = rund(mein + 4 + z() * 9, 1);
      this.#melden(`${l.wirt.name} (${l.ort.name}): „${this.#werName(bande)} ist billiger. Bis morgen: Mach mir einen besseren Preis oder stell mir jemanden an die Tür.“`, 'schlecht');
    }
  }

  #verlassen(l, wer, warum, nutzen) { this.#ende(l, warum); Object.assign(l, { wer, nutzen, gefehlt: 0, gebot: 0 }); this.#merken(l); }
  #merken(l) { l.seit = Math.floor(this.sek); this.#geaendert.add(l.id); }
  #ende(l, warum) {
    const k = this.imperium.konto, n = Math.floor(l.bestand), geld = Math.floor(l.offen);
    const zurHalle = heimDazu(this.imperium, { [l.sorte]: n }); k.lagerGeld = rund(zahl(k.lagerGeld, 0, 1e13, 0) + geld, 2);
    Object.assign(l, { bestand: 0, offen: 0, vertrag: null, gebracht: 0, sorte: this.#geschmack(l.ort) });
    if (warum) this.#melden(`${l.wirt.name} (${l.ort.name}) ${warum}.${n || geld ? ` ${n} Pakete und ${dollar(geld)} liegen wieder zu Hause${zurHalle ? `, ${zurHalle} davon in der Hafenhalle` : ''}.` : ''}`, 'schlecht');
  }

  // --- Lieferung ---

  #einraeumen(l, n, preis) {
    if (n < 1) return;
    l.preis = rund((l.preis * l.bestand + preis * n) / (l.bestand + n), 2);
    l.bestand += n; l.gebracht += n;
  }

  /** Für Laster: räumt höchstens `n` Pakete ein und gibt das verdiente Geld mit. { menge, geld, mix }. Aus einer Mischung nimmt er nur seine Sorte. */
  anliefern(ort, n, mix = null) {
    const l = this.lokale.get(ort);
    if (!l?.vertrag || this.gesperrt(ort)) return { menge: 0, geld: 0 };
    const menge = Math.min(ganz(n, 0, 500, 0), mix ? ganz(mix[l.sorte], 0, 500, 0) : 500, Math.max(0, Math.floor(l.ort.platz - l.bestand))), geld = Math.floor(l.offen);
    this.#einraeumen(l, menge, l.vertrag.preis);
    l.offen = rund(l.offen - geld, 2);
    return { menge, geld, ...(mix && { mix: { [l.sorte]: menge } }) };
  }

  // --- Befehle ---

  befehl(typ, d, test = false) {
    if (!['beliefern', 'wirtKasse', 'wirtKuendigen', 'wirtDruck'].includes(typ)) return null;
    const l = typeof d.ort === 'string' ? this.lokale.get(d.ort) : null, s = this.imperium;
    if (!l) return nein('Dort kauft niemand in großen Mengen.');
    const da = s.nahe?.(l.id) === true;
    if (typ === 'wirtKuendigen') {
      if (!l.vertrag) return nein('Es gibt keine Absprache.');
      if (test) return ja();
      this.#ende(l, ''); l.bez = Math.max(0, l.bez - 12); l.wer = null; l.nutzen = 0; this.#merken(l);
      return ja(`Die Absprache mit ${l.wirt.name} ist beendet. Ware und Geld kommen zurück nach Hause.`);
    }
    if (typ === 'wirtKasse') {
      const n = Math.floor(l.offen);
      if (n < 1) return nein('Hier liegt gerade kein Geld für dich.');
      if (!da) return nein('Dafür muss jemand hingehen.');
      if (test) return ja('', { betrag: n });
      l.offen = rund(l.offen - n, 2); s.konto.geld = rund(s.konto.geld + n, 2);
      return ja(`${l.wirt.name} schiebt ${dollar(n)} über den Tresen.`, { betrag: n });
    }
    if (!l.will) return nein(`${l.wirt.name}: „Hier gibt es Kaffee und Kuchen, sonst nichts.“`);
    if (typ === 'wirtDruck') return this.#druck(l, da, test);
    return this.#beliefern(l, d, da, test);
  }

  /** Druck wirkt schnell und kostet Vertrauen. Er verblasst, der Ärger bleibt. */
  #druck(l, da, test) {
    const s = this.imperium, tag = this.bewohner.uhr.tag;
    if (this.#meiner(l)) return nein('Das ist dein eigener Laden.');
    if (!da) return nein('Dafür muss jemand hingehen.');
    if (this.gesperrt(l.id)) return nein('Hier ist niemand.');
    if (l.bedroht && tag < l.bedroht + 2) return nein(`${l.wirt.name} hat dich schon verstanden.`);
    if (test) return ja();
    const kraft = zahl(s.ich?.werte?.kampf, 1, 5, 2) * 7 + (s.ich?.waffe && s.ich.waffe !== 'keine' ? 12 : 0) + (this.geschuetzt(l) ? 14 : 0) + zahl(s.kreise?.leumund?.furcht, 0, 100, 5) * 0.4;
    l.bedroht = tag; l.bez = Math.max(0, l.bez - 14);
    s.hitzePlus?.(l.viertel, l.klasse === 'nobel' ? 8 : 4);
    const fremd = this.#lieferant(l);
    if (BANDEN.includes(fremd) && s.wut?.has?.(fremd)) s.wut.set(fremd, klemme(s.wut.get(fremd) + 10, 0, 100));
    if (this.bewohner.zufall() * 80 > kraft + 20 * l.vorsicht) { s.fahndungPlus?.(5); return ja(`${l.wirt.name} greift zum Telefon: „Raus aus meinem Laden!“`, { gewirkt: false }); }
    l.druck = Math.min(60, l.druck + 25);
    s.kreise?.leumundPlus?.('drohen', 0.5);
    return ja(`${l.wirt.name} wird blass und nickt. Für ein paar Tage hast du das bessere Angebot.`, { gewirkt: true });
  }

  #beliefern(l, d, da, test) {
    const s = this.imperium, hoch = this.hoechstpreis(l), meins = this.#meiner(l), { ort } = l, mehr = { angebot: hoch };
    const preis = meins ? Math.round(this.ladenpreis(l)) : ganz(d.preis, 1, 500, l.vertrag?.preis ?? hoch), wieAbgemacht = d.taeglich !== true && preis === l.vertrag?.preis;
    if (!da) return nein(`Das bespricht man persönlich: ${ort.name}.`, mehr);
    if (this.gesperrt(l.id)) return nein('Die Tür ist versiegelt. In ein, zwei Tagen vielleicht.', mehr);
    if (this.#hitze(l) > (l.klasse === 'nobel' ? 65 : 80) && l.vorsicht > 0.35 && !meins) return nein(`${l.wirt.name}: „Zu viele Uniformen da draußen. Komm wieder, wenn es ruhig ist.“`, mehr);
    if (l.klasse === 'nobel' && this.#guete < 2) return nein(`${l.wirt.name}: „So etwas kann ich meinen Gästen nicht anbieten. Bring bessere Ware.“`, mehr);
    // Etwas über der Schmerzgrenze geht manchmal, wenn man sich kennt
    if (!wieAbgemacht && preis > hoch * (1 + 0.12 * (l.bez / 100))) return nein(`${l.wirt.name}: „Mehr als ${dollar(hoch)} je Paket sind nicht drin.“`, mehr);
    if (d.taeglich === true) {
      const menge = ganz(d.menge, 1, ort.platz, ort.tag), fremd = this.#lieferant(l), nutzen = this.#nutzen(l, preis);
      if (l.klasse === 'nobel' && zahl(s.konto.fahndung, 0, 100, 0) > 60 && !meins) return nein(`${l.wirt.name}: „Ihr Bild hängt auf der Wache. Nicht in meinem Haus.“`, mehr);
      if (l.vertrag && l.vertrag.menge === menge && l.vertrag.preis === preis) return nein('Genau so ist es schon abgemacht.', mehr);
      if (fremd && fremd !== 'ich' && !meins && nutzen < l.nutzen + 3 + 7 * l.treue) return nein(`${l.wirt.name}: „Ich habe schon jemanden. Mach mir einen besseren Preis oder stell mir jemanden an die Tür.“`, mehr);
      if (test) return ja('', mehr);
      if (BANDEN.includes(fremd) && s.wut?.has?.(fremd)) s.wut.set(fremd, klemme(s.wut.get(fremd) + 8, 0, 100));
      const holt = l.klasse !== 'nobel' && menge <= KOFFERRAUM && ![...this.lokale.values()].some((x) => x !== l && x.vertrag?.holt);
      Object.assign(l, { wer: 'ich', nutzen, vertrag: { menge, preis, holt, tag: l.vertrag?.tag ?? this.bewohner.uhr.tag }, preis: l.bestand >= 1 ? l.preis : preis, gefehlt: 0 });
      this.#merken(l);
      return ja(holt ? `Abgemacht: ${l.wirt.name} holt jeden Abend ${menge} Pakete bei dir zu Hause ab, ${dollar(preis)} je Paket.` : `Abgemacht: jeden Tag bis ${SPERRSTUNDE} Uhr ${menge} Pakete für ${ort.name}, ${dollar(preis)} je Paket. Bringen musst du sie oder deine Leute.`, mehr);
    }
    const n = Math.min(ganz(d.menge, 1, 500, 500), Math.floor(davon(s.konto, l.sorte)), Math.floor(ort.platz - l.bestand)), geld = Math.floor(l.offen);
    if (n < 1) return nein(davon(s.konto, l.sorte) < 1 ? `${l.wirt.name} will ${SORTEN[l.sorte].name}, davon hast du nichts dabei.` : 'Der Schrank ist voll. Erst müssen Gäste kommen.', mehr);
    if (test) return ja('', { ...mehr, menge: n });
    nehmen(s.konto, n, l.sorte);
    this.#einraeumen(l, n, preis);
    // Wer bringt, nimmt das Geld gleich mit
    l.offen = rund(l.offen - geld, 2); s.konto.geld = rund(s.konto.geld + geld, 2);
    l.bez = Math.min(100, l.bez + 1.5);
    if (!this.#lieferant(l)) { l.wer = 'ich'; l.nutzen = 30; this.#merken(l); }
    return ja(`${n} Pakete bei ${l.wirt.name}.${geld ? ` ${dollar(geld)} mitgenommen.` : ''} ${meins ? 'Verkauft wird, wenn Gäste da sind.' : `${dollar(preis)} je Paket, sobald es verkauft ist.`}`, { ...mehr, menge: n, betrag: geld });
  }

  moeglich(id) {
    const l = this.lokale.get(id);
    if (!l?.will) return [];
    const liste = [], { tag, platz } = l.ort, meins = this.#meiner(l), hoch = meins ? Math.round(this.ladenpreis(l)) : this.hoechstpreis(l), p = l.vertrag?.preis ?? hoch;
    const dazu = (befehl, daten, text, handlung) => { const r = this.befehl(befehl, daten, true); liste.push({ befehl, daten, text, handlung, ...(!r.ok && { gesperrt: r.text }) }); };
    if (l.offen >= 1) dazu('wirtKasse', { ort: id }, `Kassieren (${dollar(l.offen)})`, 'holen');
    dazu('beliefern', { ort: id, menge: Math.max(1, this.bedarf(id)) }, `${this.imperium.dreiWaren ? SORTEN[l.sorte].name : 'Ware'} bringen, ${dollar(p)} je Paket`, 'bringen');
    const guenstig = Math.max(1, Math.round(p * 0.86));
    if (!l.vertrag) {
      dazu('beliefern', { ort: id, menge: tag, preis: p, taeglich: true }, `Jeden Tag ${tag} ${tag === 1 ? 'Paket' : 'Pakete'}`, 'reden');
      if (!meins) dazu('beliefern', { ort: id, menge: tag, preis: guenstig, taeglich: true }, `Jeden Tag ${tag}, Freundschaftspreis ${dollar(guenstig)}`, 'reden');
    } else {
      if (l.gebot) dazu('beliefern', { ort: id, menge: l.vertrag.menge, preis: guenstig, taeglich: true }, `Entgegenkommen: ${dollar(guenstig)} je Paket`, 'reden');
      const viel = Math.min(platz, l.vertrag.menge * 2);
      if (viel > l.vertrag.menge) dazu('beliefern', { ort: id, menge: viel, preis: l.vertrag.preis, taeglich: true }, `Auf ${viel} am Tag erhöhen`, 'reden');
      dazu('wirtKuendigen', { ort: id }, 'Absprache beenden', 'reden');
    }
    if (!meins && (l.gebot || (this.#lieferant(l) && l.wer !== 'ich'))) dazu('wirtDruck', { ort: id }, 'Druck machen', 'reden');
    return liste;
  }

  zustand(id) {
    const l = this.lokale.get(id);
    if (!l) return null;
    const g = this.bewohner.gaeste(id), wer = this.#lieferant(l), { wirt, ort } = l;
    const voll = this.gesperrt(id) ? 'Von der Polizei geschlossen' : !this.bewohner.offen(id) ? 'Noch geschlossen' : g < 5 ? 'Kaum jemand da' : g < 35 ? `Etwa ${Math.max(5, Math.round(g / 5) * 5)} Gäste` : `Voll, gut ${Math.round(g / 10) * 10} Gäste`;
    const laune = this.#meiner(l) ? 'Dein Laden' : !l.will ? `${wirt.name} will mit so etwas nichts zu tun haben` : l.vertrag ? (l.gebot ? `${wirt.name} hat ein besseres Angebot` : l.gefehlt ? `${wirt.name} ist verärgert` : l.bez > 55 ? `${wirt.name} verlässt sich auf dich` : `${wirt.name} kauft bei dir`) : wer && wer !== 'ich' ? `${wirt.name} kauft bei ${this.#werName(wer)}` : `${wirt.name} sucht einen Lieferanten`;
    return { satz: `${voll}. ${laune}.`, wirt: { ...wirt }, klasse: l.klasse, publikum: PUBLIKUM[l.klasse].satz, sorte: l.sorte, lieferant: wer, bestand: Math.floor(l.bestand), offen: Math.floor(l.offen), bedarf: { ware: rund(klemme(l.bestand / Math.max(1, l.vertrag?.menge ?? ort.tag), 0, 1), 2), schutz: this.geschuetzt(l) ? 1 : 0 } };
  }

  // --- Mehrspieler und Spielstand ---

  gebietRaus() {
    const l = [...this.#geaendert].map((id) => { const x = this.lokale.get(id); return { id: `wirt:${id}`, wert: { w: x.wer === 'ich' ? this.imperium.name : x.wer, n: rund(x.nutzen, 1), t: x.seit, z: x.zu } }; });
    this.#geaendert.clear();
    return l;
  }
  gebietRein(key, w) {
    if (typeof key !== 'string' || !key.startsWith('wirt:')) return false;
    const l = this.lokale.get(key.slice(5));
    if (!l || !istObjekt(w)) return true;
    const jetzt = this.sek, t = zahl(w.t, 0, jetzt + 60, 0), n = zahl(w.n, 0, 100, 0), zu = zahl(w.z, 0, jetzt + 2 * TAG, 0), wer = this.#wer(w.w);
    if (zu > l.zu) { l.zu = zu; l.bestand = 0; }
    if (wer === 'ich') return true;
    // Mein eigener Name: Entweder weiß ich davon, oder der Eintrag ist veraltet
    if (wer === saubererText(this.imperium.name, 24)) { if (l.wer !== 'ich') this.#geaendert.add(l.id); return true; }
    if (l.wer === 'ich') {
      // Nur wer mehr bietet, verdrängt mich. Sonst stelle ich den Eintrag richtig.
      if (this.#meiner(l) || wer === null || n <= l.nutzen || t < l.seit - TAG) { this.#geaendert.add(l.id); return true; }
      this.#ende(l, `kauft jetzt bei ${this.#werName(wer)}`);
    } else if (wer !== l.wer && t < l.seit && l.wer) return true;
    Object.assign(l, { wer, nutzen: n, seit: Math.min(t, jetzt) });
    return true;
  }

  /** Reicht der Platz nicht, fallen zuerst Lokale ohne Absprache und ohne Ware oder Geld weg. */
  stand(zeichen = 3400) {
    const s = { tag: this.#tag, abend: this.#abend, l: {} };
    const wert = (l) => (l.vertrag ? 1e6 : 0) + l.offen + l.bestand * 50;
    let platz = zeichen - 60;
    for (const l of [...this.lokale.values()].sort((a, b) => wert(b) - wert(a))) {
      // Wo ich nie war, gilt der gemeinsame Eintrag oder der Anfang
      if (l.wer !== 'ich' && !l.seit && !l.zu && l.bez === 20 && !l.bestand && !l.offen && !l.bedroht) continue;
      const v = l.vertrag;
      const eintrag = [l.wer, rund(l.nutzen), l.seit, l.zu, rund(l.bez), Math.floor(l.bestand), rund(l.offen), rund(l.preis), v?.menge ?? 0, v?.preis ?? 0, v?.holt ? 1 : 0, v?.tag ?? 0, l.heute, l.gestern, rund(l.auffaellig), rund(l.gebot), l.leer, l.gefehlt, rund(l.druck), l.gebracht, l.bedroht, ...(this.imperium.dreiWaren && (v || l.bestand >= 1) ? [l.sorte] : [])];
      platz -= JSON.stringify(eintrag).length + l.id.length + 4;
      if (platz > 0) s.l[l.id] = eintrag;
    }
    return s;
  }
}
