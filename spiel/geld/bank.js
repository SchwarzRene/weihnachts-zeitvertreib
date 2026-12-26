// Bank, Kredithai und Beteiligungen. Ohne DOM, gehört zu einem Imperium.
//
// Vom Imperium gebraucht (fehlt etwas davon, läuft es ohne weiter):
//   lesen:   name, saat, jetzt(), konto { geld, lagerGeld, bank, ansehen, fahndung, tag }, bauten, vermoegen, rivalen, fremde
//   rufen:   zahlen(betrag, art), gutschreiben(betrag, art), melden(text, art), fahndungPlus(n), zaehlen(typ), bauwert(platz),
//            depotAufloesen() [löst das Depot auf, liefert den Erlös], nahe(ort), sauberVerdient [letzte Tage], pfaenden(platz), truppe('hai', { figur: 'ich' }, n, { forderung, kampf, waffe }), teilen(id, wert), rufen(name, daten)
//   Das Imperium ruft: tick, neuerTag, befehl, moeglich, boni, stand, gebietRein(id, wert), netzRein(name, daten, vonId), eingetrieben(betrag)
//
// Mehrspieler: Jeder schreibt nur seinen Eintrag 'anteile:<Name>'. Sind zusammen mehr als 100 % vergeben,
// gibt der späteste Käufer den Überhang zum Kaufpreis zurück. Kredite bleiben auf dem eigenen Gerät.

import { AKTIEN, NEUSTART, firmenname, grundkurs, marktwert, pleiteSeit } from './boerse.js';
import { TAG } from '../regeln/werte.js';

export { firmenname };      // (id, zeitMs, saat): Der Name wechselt nach einer Pleite

export const FREI_EINZAHLEN = 500, HOECHSTENS_EINZAHLEN = 5000;
const SCHWELLE = 22, PFAND = 0.5, GEBUEHR = 0.01, TAGE_MAX = 10, HAIZINS = 0.25;
const VERKAUFSABSCHLAG = 0.08, AUFSCHLAG = 0.5, MEHRHEIT = 51, JE_TAG = 5;
// Gewinnausschüttung je echter Stunde nach Klasse, Zockerpapiere zahlen nichts
export const AUSSCHUETTUNG = { riese: 0.03, solide: 0.08, wechselhaft: 0.15, zock: 0 };
const RETTUNG_DAUER = 2 * 3600000, RETTUNG_CHANCE = 0.9;
export const AUTOMAT_TAG = 500;    // so viel gibt ein Geldautomat am Tag her
export const istAutomat = (ort) => typeof ort === 'string' && /^automat(_\d{1,2})?$/.test(ort);
const BANKIER = { rahmen: 1.5, zins: 0.7, einzahlen: 4 };
const VERFALL = 3 * 86400000;      // Anteile von Leuten, die so lange weg sind, werden wieder frei

export const FIRMEN = {
  bank: { stuecke: 500000, boni: { bank: BANKIER.rahmen }, bonusText: 'Kredite 50 % höher und 30 % billiger, viermal so viel unauffällig einzahlen' },
  strom: { stuecke: 600000, boni: { bau: 0.9 }, bonusText: 'Bauen und Straßen 10 % billiger' },
  reederei: { stuecke: 95000, boni: { boot: 0.75 }, bonusText: 'Bootslieferungen 25 % billiger' },
  brauerei: { stuecke: 75000, boni: { klub: 1.25 }, bonusText: '25 % mehr Kundschaft im Klub' },
  spedition: { stuecke: 40000, boni: { laster: 0.7 }, bonusText: 'Laster fallen 30 % weniger auf' },
  baufirma: { stuecke: 25000, boni: { bau: 0.85 }, bonusText: 'Bauen und Straßen 15 % billiger' },
  fluglinie: { stuecke: 40000, boni: { flug: 0.75 }, bonusText: 'Flüge 25 % billiger' },
  zeitung: { stuecke: 110000, boni: { ansehen: 1 }, bonusText: 'Freundliche Schlagzeilen: jeden Tag 1 Ansehen' },
  mine: { stuecke: 120000, boni: { bau: 0.95 }, bonusText: 'Eigener Kies: Bauen und Straßen 5 % billiger' },
  funk: { stuecke: 30000, boni: { ansehen: 1 }, bonusText: 'Gute Musik für alle: jeden Tag 1 Ansehen' },
};

export const dollar = n => `${Math.round(n).toLocaleString('de-DE')} $`;
const grenze = (n, a, b) => Math.min(b, Math.max(a, n));
const zahl = (n, sonst = 0) => typeof n === 'number' && Number.isFinite(n) ? n : sonst;
const cent = n => Math.round(n * 100) / 100;
const prozent = n => `${(n * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %`;

/** Fester Zufall 0..1 aus einem Text: auf jedem Gerät derselbe Wert. */
export function wuerfel(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// --- Bonität und Kreditentscheid ---

function lageSaeubern(lage) {
  const l = lage ?? {}, n = name => Math.max(0, zahl(l[name]));
  return { bank: n('bank'), einnahmen: n('einnahmen'), gebaeude: n('gebaeude'), ansehen: grenze(n('ansehen'), 0, 100),
    fahndung: grenze(n('fahndung'), 0, 100), puenktlich: n('puenktlich'), verpasst: n('verpasst'), schulden: n('schulden'), rueckstand: !!l.rueckstand, bankier: !!l.bankier };
}

/** lage: { bank, einnahmen (sauber je Tag), gebaeude ($), ansehen, fahndung, puenktlich, verpasst, schulden, rueckstand, bankier (die Bank gehört dir) } */
export function bonitaet(lage) {
  const l = lageSaeubern(lage), eigen = l.bank - l.schulden;
  const kurve = (wert, halb, voll) => Math.round(voll * (1 - Math.exp(-wert / halb)));
  const gruende = [
    { text: 'Jeder fängt mal an', punkte: 25, offen: 0 },
    eigen >= 0
      ? { text: `Eigenes Geld auf der Bank: ${dollar(eigen)}`, punkte: kurve(eigen, 6000, 20), voll: 20, tipp: 'mehr eigenes Geld auf dem Bankkonto lassen' }
      : { text: 'Mehr Schulden als Guthaben', punkte: -5, voll: 20, tipp: 'Schulden tilgen, bis dein Guthaben größer ist' },
    { text: `Saubere Einnahmen: ${dollar(l.einnahmen)} am Tag`, punkte: kurve(l.einnahmen, 600, 20), voll: 20, tipp: 'regelmäßig sauber verdienen, zum Beispiel mit Schichten im Laden oder Mieten' },
    { text: `Gebäude als Sicherheit: ${dollar(l.gebaeude)}`, punkte: kurve(l.gebaeude, 15000, 20), voll: 20, tipp: 'ein Gebäude als Sicherheit besitzen' },
    { text: `Ansehen in der Stadt: ${Math.round(l.ansehen)} von 100`, punkte: Math.round(l.ansehen / 10), voll: 10, tipp: 'dein Ansehen heben, etwa mit Spielplatz oder Schule' },
    { text: `Pünktliche Raten: ${l.puenktlich}`, punkte: Math.min(15, l.puenktlich), voll: 15, tipp: 'einen kleinen Kredit pünktlich zurückzahlen' },
  ];
  if (l.verpasst) gruende.push({ text: `Verpasste Raten: ${l.verpasst}`, punkte: -Math.min(40, 12 * l.verpasst), voll: 0, tipp: 'die nächsten Raten pünktlich zahlen, dann verblasst der Eintrag' });
  if (l.fahndung >= 5) gruende.push({ text: `Die Polizei fragt nach dir (Fahndung ${Math.round(l.fahndung)})`, punkte: -Math.round(l.fahndung * 0.3), voll: 0, tipp: 'warten, bis die Fahndung sinkt' });
  const wert = grenze(gruende.reduce((s, g) => s + g.punkte, 0), 0, 100);
  return { wert, gruende: gruende.map(({ text, punkte, voll = punkte, tipp }) => ({ text, punkte, offen: voll - punkte, tipp })) };
}

/** So viel leiht die Bank höchstens noch. Geliehenes Geld zählt nicht als eigenes. */
export function kreditrahmen(lage) {
  const l = lageSaeubern(lage), wert = bonitaet(l).wert;
  const sicher = PFAND * l.gebaeude + 0.8 * l.einnahmen + 0.5 * Math.max(0, l.bank - l.schulden) + 5 * l.ansehen + (l.verpasst ? 0 : 250);
  return Math.max(0, Math.floor((sicher * (0.6 + 0.5 * wert / 100) * (l.bankier ? BANKIER.rahmen : 1) - l.schulden) / 10) * 10);
}

export const tagesrate = (betrag, tage, zins) => Math.ceil(betrag * zins / (1 - (1 + zins) ** -tage));

function tipps(gruende, anzahl) {
  return gruende.filter(g => g.tipp && g.offen > 0).sort((a, b) => b.offen - a.offen).slice(0, anzahl).map(g => g.tipp);
}

export function kreditEntscheid(lage, wunsch, zufall = Math.random) {
  const betrag = Math.floor(zahl(wunsch?.betrag)), tage = grenze(Math.round(zahl(wunsch?.tage, TAGE_MAX)), 3, TAGE_MAX);
  const l = lageSaeubern(lage), { wert, gruende } = bonitaet(l), rahmen = kreditrahmen(l);
  const laune = (grenze(zahl(zufall(), 0.5), 0, 1) - 0.5) * 20, markt = grenze(zahl(zufall(), 0.5), 0, 1);
  const zins = Math.round((0.06 + 0.08 * (1 - wert / 100) + 0.02 * markt) * (l.bankier ? BANKIER.zins : 1) * 1000) / 1000;
  const nein = text => ({ zusage: false, zins, rate: 0, text });
  if (betrag < 50) return nein('Unter 50 $ macht die Bank keinen Vertrag auf.');
  if (l.rueckstand) return nein('Abgelehnt: Eine Rate ist offen. Was hilft: erst den Rückstand zahlen, dann neu fragen.');

  const stimmung = laune > 4 ? 'Die Beraterin hat gute Laune.' : laune < -4 ? 'Der Berater hat schlecht geschlafen.' : 'Der Berater rechnet zweimal nach.';
  const punkte = wert + laune;
  if (betrag <= rahmen && punkte >= SCHWELLE + 25 * betrag / rahmen) {
    const rate = tagesrate(betrag, tage, zins);
    return { zusage: true, zins, rate, text: `${stimmung} Zusage: ${dollar(betrag)} für ${tage} Tage, ${prozent(zins)} Zins am Tag, Rate ${dollar(rate)} am Tag.` };
  }
  const moeglich = Math.floor(Math.min(betrag * 0.8, rahmen * grenze((punkte - SCHWELLE) / 25, 0, 1)) / 10) * 10;
  if (moeglich >= 50 && moeglich >= betrag * 0.1) {
    const zins2 = Math.round((zins + 0.02) * 1000) / 1000, rate = tagesrate(moeglich, tage, zins2);
    return { zusage: false, gegenangebot: { betrag: moeglich, tage, zins: zins2 }, zins: zins2, rate,
      text: `${stimmung} ${dollar(betrag)} sind zu viel. Gegenangebot: ${dollar(moeglich)} für ${tage} Tage, ${prozent(zins2)} Zins am Tag, Rate ${dollar(rate)} am Tag. Für mehr hilft: ${tipps(gruende, 1)[0] ?? 'Schulden tilgen'}.` };
  }
  const hilfe = tipps(gruende, 2);
  if (l.schulden > 0 && rahmen < 50) hilfe.unshift('laufende Kredite tilgen');
  if (wert >= SCHWELLE && punkte < SCHWELLE + 2) hilfe.push('morgen noch einmal fragen, heute ist die Laune schlecht');
  return nein(`Abgelehnt: Bonität ${wert} von 100. ${stimmung} Was hilft: ${(hilfe.length ? hilfe : ['weniger verlangen']).join('; ')}.`);
}

// --- Beteiligungen ---

/** Preis der ganzen Firma: folgt dem Markt, Aktiensplits ändern ihn nicht. */
export const firmenwert = (id, zeitMs, saat) => FIRMEN[id].stuecke * marktwert(id, zeitMs, saat);

/** Je mehr Anteile schon vergeben sind, desto teurer wird der Rest, ab der Mehrheit 50 % Aufschlag. vergeben und anteil in Prozent. */
export function uebernahmepreis(wert, vergeben, anteil) {
  const bis = p => p + AUFSCHLAG * (p <= MEHRHEIT ? p * p / (2 * MEHRHEIT) : p - MEHRHEIT / 2);
  return Math.ceil(wert / 100 * (bis(vergeben + anteil) - bis(vergeben)));
}

const anteileSaeubern = roh => {
  const sauber = {};
  if (roh && typeof roh === 'object') for (const id of Object.keys(FIRMEN)) {
    const e = Object.hasOwn(roh, id) ? roh[id] : null, anteil = grenze(Math.floor(zahl(e?.anteil ?? e?.[0])), 0, 100);
    if (anteil > 0) sauber[id] = { anteil, bezahlt: Math.max(0, zahl(e.bezahlt)), seit: Math.max(0, zahl(e.seit ?? e[1])), stand: Math.max(0, zahl(e.stand ?? e.seit ?? e[1])) };
  }
  return sauber;
};

export class Finanzen {
  constructor(imperium, stand = null) {
    this.imperium = imperium;
    const s = stand && typeof stand === 'object' ? stand : {};
    this.kredite = (Array.isArray(s.kredite) ? s.kredite : []).filter(k => k && zahl(k.rest) > 0 && zahl(k.betrag) > 0).slice(0, 6).map((k, i) => ({
      id: `k${i + 1}`, art: k.art === 'hai' ? 'hai' : 'bank', betrag: zahl(k.betrag), rest: zahl(k.rest), zins: grenze(zahl(k.zins, 0.05), 0, 0.5),
      rate: Math.max(1, zahl(k.rate, k.rest)), tageRest: Math.max(0, zahl(k.tageRest)), verpasst: grenze(Math.floor(zahl(k.verpasst)), 0, 50) }));
    this.angebote = (Array.isArray(s.angebote) ? s.angebote : []).filter(a => a && zahl(a.betrag) >= 50 && zahl(a.zins) > 0).slice(0, 3).map((a, i) => {
      const tage = grenze(Math.round(zahl(a.tage, TAGE_MAX)), 3, TAGE_MAX);
      return { id: `a${i + 1}`, betrag: zahl(a.betrag), tage, zins: zahl(a.zins), rate: tagesrate(zahl(a.betrag), tage, zahl(a.zins)) };
    });
    this.beteiligungen = anteileSaeubern(s.beteiligungen);
    this.gekauft = {};            // Prozent je Firma an diesem Spieltag
    this.rettungen = {};          // id -> { betrag, bis }
    for (const id of Object.keys(FIRMEN)) {
      const n = grenze(Math.floor(zahl(s.gekauft?.[id])), 0, JE_TAG), h = s.rettungen?.[id];
      if (n) this.gekauft[id] = n;
      if (zahl(h?.betrag) > 0 && zahl(h.bis) > 0) this.rettungen[id] = { betrag: zahl(h.betrag), bis: zahl(h.bis) };
    }
    this.puenktlich = Math.max(0, Math.floor(zahl(s.puenktlich)));
    this.verpasst = Math.max(0, Math.floor(zahl(s.verpasst)));
    this.eingezahlt = Math.max(0, zahl(s.eingezahlt));
    this.automaten = {};          // Ort -> heute abgehoben
    for (const [ort, n] of Object.entries(s.automaten && typeof s.automaten === 'object' ? s.automaten : {})) if (istAutomat(ort) && zahl(n) > 0) this.automaten[ort] = grenze(zahl(n), 0, AUTOMAT_TAG);
    this.anfragen = Math.max(0, Math.floor(zahl(s.anfragen)));
    this.nummer = Math.max(10, Math.floor(zahl(s.nummer)));
    this.andere = new Map();      // Spielername -> { t, anteile }
    this.kaeufe = new Map();      // laufende Übernahmen, warten auf Antwort
    this.zuletztVerkauft = new Map();
    this.pruefen = 0;
    // Eine Übernahme, die beim Speichern noch lief, wird erstattet
    const offen = Math.max(0, zahl(s.reserviert));
    if (offen) this.gut(offen);
  }

  stand() {
    let reserviert = 0;
    for (const k of this.kaeufe.values()) reserviert += k.betrag;
    const { kredite, angebote, beteiligungen, puenktlich, verpasst, eingezahlt, anfragen, nummer, gekauft, rettungen, automaten } = this;
    return JSON.parse(JSON.stringify({ kredite, angebote, beteiligungen, puenktlich, verpasst, eingezahlt, anfragen, nummer, gekauft, rettungen, automaten, reserviert }));
  }

  // --- Verbindung zum Imperium ---

  get konto() { return this.imperium.konto; }
  get zeit() { return this.imperium.jetzt?.() ?? Date.now(); }
  melden(text, art = 'info') { this.imperium.melden?.(text, art); }
  nahe(ort) { return this.imperium.nahe?.(ort) ?? true; }
  gut(betrag, art = 'bank') {
    if (this.imperium.gutschreiben) this.imperium.gutschreiben(betrag, art);
    else this.konto[art === 'bank' ? 'bank' : 'geld'] += betrag;
  }
  zahlen(betrag, art = 'bank') {
    if (this.imperium.zahlen) return this.imperium.zahlen(betrag, art);
    const topf = art === 'bank' ? 'bank' : 'geld';
    if (!(this.konto[topf] >= betrag)) return false;
    this.konto[topf] -= betrag;
    return true;
  }

  get schulden() { return this.kredite.reduce((s, k) => s + (k.art === 'bank' ? k.rest : 0), 0); }
  eigeneBauten() { return [...(this.imperium.bauten ?? [])].filter(([, b]) => b?.besitzer === 'ich').map(([id]) => ({ id, wert: Math.max(0, zahl(this.imperium.bauwert?.(id))) })); }

  lage() {
    const tage = (this.imperium.sauberVerdient ?? []).map(n => Math.max(0, zahl(n)));
    return { bank: zahl(this.konto.bank), einnahmen: tage.length ? tage.reduce((a, b) => a + b, 0) / Math.max(3, tage.length) : 0,
      gebaeude: this.eigeneBauten().reduce((s, b) => s + b.wert, 0), ansehen: zahl(this.konto.ansehen), fahndung: zahl(this.konto.fahndung),
      puenktlich: this.puenktlich, verpasst: this.verpasst, schulden: this.schulden, rueckstand: this.kredite.some(k => k.verpasst > 0), bankier: this.bankier };
  }

  get bankier() { return this.anteil('bank') >= MEHRHEIT; }
  get freiEinzahlen() { return FREI_EINZAHLEN * (this.bankier ? BANKIER.einzahlen : 1); }
  get hoechstensEinzahlen() { return HOECHSTENS_EINZAHLEN * (this.bankier ? BANKIER.einzahlen : 1); }

  /** Was ein Automat heute noch hergibt. Jeder hat seine eigene Tagesgrenze. */
  automatFrei(ort) { return Math.max(0, Math.min(AUTOMAT_TAG - (this.automaten[ort] ?? 0), this.abhebbar)); }
  /** Holt höchstens `n` vom Konto und liefert, was es wirklich war. Wer es bekommt, bucht der Aufrufer. */
  auszahlen(ort, n, test = false) {
    n = Math.floor(Math.min(zahl(n), istAutomat(ort) ? this.automatFrei(ort) : this.abhebbar));
    if (!(n >= 1) || test) return Math.max(0, n || 0);
    if (!this.zahlen(n, 'bank')) return 0;
    if (istAutomat(ort)) this.automaten[ort] = (this.automaten[ort] ?? 0) + n;
    return n;
  }

  /** Geliehenes Geld ohne Sicherheit bleibt auf der Bank: ausgeben ja, abheben nein. */
  get gesperrt() { return Math.max(0, Math.ceil(this.schulden - PFAND * this.eigeneBauten().reduce((s, b) => s + b.wert, 0))); }
  get abhebbar() { return Math.max(0, Math.floor(zahl(this.konto.bank) - this.gesperrt)); }
  get haiGrenze() { return Math.floor(grenze(300 + 0.25 * Math.max(0, zahl(this.imperium.vermoegen, zahl(this.konto.bank) + zahl(this.konto.geld) + zahl(this.konto.lagerGeld))), 300, 25000) / 10) * 10; }

  tick(dt) {
    for (const [nr, k] of this.kaeufe) if ((k.rest -= zahl(dt)) <= 0) {
      this.kaeufe.delete(nr);
      this.gut(k.betrag);
      this.melden(`${k.von} hat nicht reagiert. ${dollar(k.betrag)} sind zurück auf der Bank.`);
    }
    if ((this.pruefen -= zahl(dt)) <= 0) { this.pruefen = 2; this.pleiten(); this.ueberhang(); }
  }

  neuerTag() {
    this.pleiten();
    this.gekauft = {};
    this.eingezahlt = 0;
    this.automaten = {};
    this.anfragen = 0;
    this.angebote = [];
    this.dividenden();
    for (const k of [...this.kredite]) k.art === 'hai' ? this.haiTag(k) : this.bankTag(k);
    this.kredite = this.kredite.filter(k => k.rest >= 1);
    if (Object.keys(this.beteiligungen).length) this.veroeffentlichen();
  }

  // --- Kredite ---

  bankTag(k) {
    k.rest = Math.min(cent(k.rest * (1 + k.zins)), Math.max(k.rest, k.betrag * 2.5));
    k.tageRest = Math.max(0, k.tageRest - 1);
    // Versäumte Raten sind mit fällig, sonst wäre Auslassen eine kostenlose Stundung
    const faellig = Math.min(Math.ceil(k.rest), Math.ceil(k.rate * (1 + k.verpasst)));
    if (this.zahlen(faellig, 'bank')) {
      k.rest = cent(k.rest - faellig);
      if (!k.verpasst && ++this.puenktlich % 5 === 0 && this.verpasst) this.verpasst--;
      k.verpasst = 0;
      if (k.rest < 1) this.melden('Kredit abbezahlt. Die Bank schickt einen Kugelschreiber.', 'gut');
      return;
    }
    k.verpasst++;
    k.rest = cent(k.rest + k.rate * 0.05);
    if (k.verpasst === 1) return this.melden(`Rate von ${dollar(faellig)} nicht gedeckt. Morgen sind zwei Raten fällig.`, 'schlecht');
    this.verpasst++;
    if (k.verpasst === 2) return this.melden('Zweite Rate verpasst: Deine Bonität sinkt. Beim nächsten Mal wird gepfändet.', 'schlecht');
    this.pfaenden(k);
  }

  pfaenden(k) {
    const holen = betrag => { k.rest = cent(Math.max(0, k.rest - betrag)); };
    const guthaben = Math.min(Math.floor(zahl(this.konto.bank)), Math.ceil(k.rest));
    if (guthaben > 0 && this.zahlen(guthaben, 'bank')) holen(guthaben);
    if (k.rest < 1) return this.melden('Die Bank hat dein Konto geräumt, der Kredit ist damit erledigt.', 'schlecht');
    const bauten = this.eigeneBauten().filter(b => b.wert > 0).sort((a, b) => a.wert - b.wert);
    const opfer = bauten.find(b => b.wert * 0.7 >= k.rest) ?? bauten.at(-1);
    if (opfer) {
      if (this.imperium.pfaenden) this.imperium.pfaenden(opfer.id); else this.imperium.bauten.delete(opfer.id);
      const erloes = Math.floor(opfer.wert * 0.7), rest = erloes - Math.ceil(k.rest);
      holen(erloes);
      if (rest > 0) this.gut(rest);
      k.verpasst = k.rest < 1 ? 0 : 1;
      return this.melden(`Die Bank pfändet ein Gebäude im Wert von ${dollar(opfer.wert)} und bekommt dafür ${dollar(erloes)}.`, 'schlecht');
    }
    for (const id of Object.keys(this.beteiligungen)) {
      if (k.rest < 1) break;
      const erloes = Math.floor(this.verkaufswert(id, this.beteiligungen[id].anteil) * 0.9);
      delete this.beteiligungen[id];
      const rest = erloes - Math.ceil(k.rest);
      holen(erloes);
      if (rest > 0) this.gut(rest);
      this.melden(`Der Gerichtsvollzieher versteigert deine Anteile an ${this.name(id)}.`, 'schlecht');
      this.veroeffentlichen();
    }
    if (k.rest >= 1 && this.depotPfaenden(k)) this.melden('Der Gerichtsvollzieher löst dein Aktiendepot auf.', 'schlecht');
    if (k.rest >= 1) this.melden(`Es bleiben ${dollar(k.rest)} Schulden. Die Bank nimmt sich, was auf dem Konto landet.`, 'schlecht');
  }

  depotPfaenden(k) {
    const erloes = zahl(this.imperium.depotAufloesen?.());
    if (!(erloes > 0)) return false;
    const nimmt = Math.min(erloes, k.rest);
    k.rest = cent(k.rest - nimmt);
    if (erloes > nimmt) this.gut(Math.floor(erloes - nimmt));
    return true;
  }

  haiTag(k) {
    k.rest = Math.min(cent(k.rest * (1 + k.zins)), k.betrag * 3);
    if (k.tageRest > 0) {
      if (--k.tageRest === 0) this.melden(`Der Kredithai will heute ${dollar(k.rest)} sehen, bar, im Klub.`, 'schlecht');
      return;
    }
    k.verpasst++;
    const n = Math.min(6, 1 + k.verpasst + Math.floor(k.rest / 5000));
    this.melden(`Der Kredithai schickt ${n} Leute. Sie wollen ${dollar(k.rest)}.`, 'schlecht');
    this.imperium.truppe?.('hai', { figur: 'ich' }, n, { forderung: Math.ceil(k.rest), kampf: 2 + Math.min(2, k.verpasst / 2), waffe: k.verpasst > 2 ? 'pistole' : 'messer' });
    if (k.verpasst < 3) return;
    const beute = Math.min(Math.floor(zahl(this.konto.lagerGeld)), Math.ceil(k.rest));
    if (beute > 0) {
      this.konto.lagerGeld -= beute;
      this.eingetrieben(beute);
      this.melden(`Der Kredithai war bei dir zu Hause: ${dollar(beute)} weg.`, 'schlecht');
    }
    if (k.verpasst < 5 || k.rest < 1) return;
    const konto = Math.min(Math.floor(zahl(this.konto.bank) * 0.4), Math.ceil(k.rest));
    if (konto > 0 && this.zahlen(konto, 'bank')) {
      this.eingetrieben(konto);
      this.melden(`Der Kredithai hat einen Freund in der Bank: ${dollar(konto)} abgebucht.`, 'schlecht');
    }
  }

  /** Schläger haben Bargeld erbeutet, es zählt als Rückzahlung. */
  eingetrieben(betrag) {
    const k = this.kredite.find(x => x.art === 'hai');
    if (!k || !(zahl(betrag) > 0)) return;
    k.rest = cent(Math.max(0, k.rest - betrag));
    if (k.rest < 1) {
      this.kredite = this.kredite.filter(x => x !== k);
      this.melden('Der Kredithai ist zufrieden. Fürs Erste.', 'gut');
    }
  }

  // --- Anteile ---

  wert(id) { return firmenwert(id, this.zeit, this.imperium.saat); }
  name(id) { return firmenname(id, this.zeit, this.imperium.saat); }
  heuteNoch(id) { return Math.max(0, JE_TAG - (this.gekauft[id] ?? 0)); }

  // Pleite: Anteile sind weg, außer eine Rettung greift. Rettungsgeld, das nicht gebraucht wurde, kommt zur Hälfte zurück.
  pleiten() {
    const jetzt = this.zeit, saat = this.imperium.saat;
    for (const [id, b] of Object.entries(this.beteiligungen)) {
      const pleite = b.stand ? pleiteSeit(id, b.stand, jetzt, saat) : null, r = this.rettungen[id];
      if (!pleite) { b.stand = jetzt; continue; }
      const alt = firmenname(id, pleite - 1000, saat), hilft = r && pleite <= r.bis && !pleiteSeit(id, b.stand, pleite - 1000, saat)
        && wuerfel(`${saat ?? ''}|rettung|${id}|${pleite}|${this.imperium.name}`) < this.rettungsChance(id, r.betrag);
      delete this.rettungen[id];
      if (hilft) { b.stand = jetzt; this.melden(`${alt} ist pleite, aber dein Geld hat gereicht: Deine ${b.anteil} % gelten jetzt für ${this.name(id)}.`, 'gut'); }
      else { delete this.beteiligungen[id]; this.melden(`${alt} ist pleite. Deine ${b.anteil} % sind wertlos${r ? ', auch dein Rettungsgeld ist weg' : ''}.`, 'schlecht'); }
      this.veroeffentlichen();
    }
    for (const [id, r] of Object.entries(this.rettungen)) if (jetzt > r.bis || !this.beteiligungen[id]) {
      delete this.rettungen[id];
      const zurueck = Math.floor(r.betrag / 2);
      this.gut(zurueck);
      this.melden(`${this.name(id)} steht noch. Vom Rettungsgeld kommen ${dollar(zurueck)} zurück.`);
    }
  }
  /** So viel kostet eine Rettung mit der besten Chance: der Wert deiner Anteile an einer Nachfolgerin. */
  rettungsBedarf(id) { return Math.ceil(FIRMEN[id].stuecke * grundkurs(id) * NEUSTART * this.anteil(id) / 100); }
  rettungsChance(id, betrag) { return RETTUNG_CHANCE * Math.min(1, betrag / Math.max(1, this.rettungsBedarf(id))); }
  /** Öffentlich sichtbar in Not: in den letzten 6 Stunden stark gefallen oder fast nichts mehr wert. */
  wackelt(id) {
    const z = this.zeit, saat = this.imperium.saat, k = marktwert(id, z, saat);
    if (k < grundkurs(id) * 0.1) return true;
    return !pleiteSeit(id, z - 6 * 3600000, z, saat) && [0.5, 1, 2, 4, 6].some(h => k < 0.7 * marktwert(id, z - h * 3600000, saat));
  }
  verkaufswert(id, anteil) { return Math.floor(this.wert(id) * anteil / 100 * (1 - VERKAUFSABSCHLAG)); }
  anteil(id) { return this.beteiligungen[id]?.anteil ?? 0; }
  /** Alle bekannten Anteile außer den eigenen: [{ name, gruppe?, anteil, seit }] */
  teilhaber(id) {
    const liste = [], alt = this.zeit - VERFALL;
    for (const [name, e] of this.andere) if (e.t > alt && e.anteile[id] && !pleiteSeit(id, e.t, this.zeit, this.imperium.saat)) liste.push({ name, anteil: e.anteile[id].anteil, seit: e.anteile[id].seit });
    for (const [gruppe, anteil] of Object.entries(this.imperium.rivalen?.anteile?.(id) ?? {})) if (anteil > 0) liste.push({ name: gruppe, gruppe, anteil, seit: 0 });
    return liste;
  }
  frei(id) { return Math.max(0, 100 - this.anteil(id) - this.teilhaber(id).reduce((s, t) => s + t.anteil, 0)); }

  /** Für die Oberfläche: alles über eine Firma auf einen Blick. */
  firma(id) {
    if (!Object.hasOwn(FIRMEN, id)) return null;
    const frei = this.frei(id), wert = this.wert(id), fuer = p => uebernahmepreis(wert, 100 - frei, Math.min(p, frei));
    return { id, name: this.name(id), wert, anteil: this.anteil(id), frei, teilhaber: this.teilhaber(id), bonusText: FIRMEN[id].bonusText,
      preisEin: frei >= 1 ? fuer(1) : null, preisFuenf: frei >= 5 ? fuer(5) : null, erwartetAmTag: Math.round(wert * this.anteil(id) / 100 * this.ausschuettung(id)),
      heute: Math.min(frei, this.heuteNoch(id)), zahltAus: this.ausschuettung(id) > 0, wackelt: this.wackelt(id), rettung: this.rettungen[id] ?? null, rettungsBedarf: this.rettungsBedarf(id) };
  }

  ausschuettung(id) { return AUSSCHUETTUNG[AKTIEN.find(a => a.id === id).klasse] * zahl(this.imperium.tagDauer, TAG) / 3600; }

  dividenden() {
    let summe = 0;
    for (const [id, b] of Object.entries(this.beteiligungen)) {
      if (b.anteil < 10) continue;
      const risiko = AKTIEN.find(a => a.id === id).risiko, glueck = wuerfel(`${this.imperium.saat ?? ''}|gewinn|${id}|${zahl(this.konto.tag)}`) * 2 - 1;
      summe += this.wert(id) * b.anteil / 100 * this.ausschuettung(id) * (1 + glueck * Math.min(1, 0.2 + risiko * 0.2));
    }
    summe = Math.floor(summe);
    if (summe > 0) { this.gut(summe); this.melden(`Gewinnausschüttung: ${dollar(summe)} auf die Bank.`, 'gut'); }
  }

  boni() {
    const boni = { boot: 1, flug: 1, bau: 1, laster: 1, klub: 1, bank: 1, ansehen: 0 };
    for (const id of Object.keys(this.beteiligungen)) if (this.anteil(id) >= MEHRHEIT)
      for (const [was, n] of Object.entries(FIRMEN[id].boni)) boni[was] = was === 'ansehen' ? boni.ansehen + n : boni[was] * n;
    return boni;
  }

  aendern(id, plus, bezahlt) {
    const alt = this.beteiligungen[id] ?? { anteil: 0, bezahlt: 0, seit: 0 }, neu = grenze(alt.anteil + plus, 0, 100);
    if (neu <= 0) delete this.beteiligungen[id];
    else this.beteiligungen[id] = { anteil: neu, bezahlt: plus > 0 ? alt.bezahlt + bezahlt : cent(alt.bezahlt * neu / alt.anteil), seit: plus > 0 ? this.zeit : alt.seit, stand: this.zeit };
    if (plus > 0) this.gekauft[id] = (this.gekauft[id] ?? 0) + plus;
    if (alt.anteil < 51 && neu >= 51) this.melden(`${this.name(id)} gehört jetzt dir: ${FIRMEN[id].bonusText}.`, 'gut');
    if (alt.anteil >= 51 && neu < 51) this.melden(`Du hast die Mehrheit an ${this.name(id)} verloren.`, 'schlecht');
    this.veroeffentlichen();
  }

  veroeffentlichen() {
    const a = {};
    for (const [id, b] of Object.entries(this.beteiligungen)) a[id] = [b.anteil, b.seit];
    this.imperium.teilen?.(`anteile:${this.imperium.name}`, { t: this.zeit, a });
  }

  // Zwei haben gleichzeitig zugegriffen: Der spätere gibt zurück. Jeder rechnet dasselbe aus und kümmert sich nur um sich.
  ueberhang() {
    for (const id of Object.keys(this.beteiligungen)) {
      const ich = { name: String(this.imperium.name), anteil: this.anteil(id), seit: this.beteiligungen[id].seit };
      const alle = [...this.teilhaber(id), ich];
      let zuviel = alle.reduce((s, t) => s + t.anteil, 0) - 100;
      alle.sort((a, b) => b.seit - a.seit || (a.name < b.name ? 1 : -1));
      for (const t of alle) {
        if (zuviel <= 0) break;
        const weg = Math.min(zuviel, t.anteil);
        zuviel -= weg;
        if (t !== ich) continue;
        const geld = Math.floor(this.beteiligungen[id].bezahlt * weg / ich.anteil);
        this.gut(geld);
        this.aendern(id, -weg);
        this.melden(`Bei ${this.name(id)} war jemand schneller: ${weg} % zurückgegeben, ${dollar(geld)} erstattet.`);
      }
    }
  }

  gebietRein(id, wert) {
    if (typeof id !== 'string' || !id.startsWith('anteile:')) return false;
    const name = id.slice(8);
    if (name === this.imperium.name || !name || name.length > 40) return true;
    if (!wert || typeof wert !== 'object') this.andere.delete(name);
    else if (this.andere.has(name) || this.andere.size < 200) this.andere.set(name, { t: Math.min(zahl(wert.t), this.zeit + 60000), anteile: anteileSaeubern(wert.a) });
    return true;
  }

  // Feindliche Übernahme: Der Verkäufer entscheidet auf seinem Gerät nach festen Regeln, ob sie gilt
  aufschlag(id) { return this.anteil(id) >= 51 ? 1.3 : 1.5; }

  netzRein(name, daten, vonId) {
    if (name !== 'abkauf' && name !== 'abkaufAntwort') return false;
    if (!daten || typeof daten !== 'object' || daten.an !== this.imperium.name || typeof daten.nr !== 'string' || daten.nr.length > 60) return true;
    if (name === 'abkaufAntwort') {
      const k = this.kaeufe.get(daten.nr);
      if (!k) return true;
      this.kaeufe.delete(daten.nr);
      if (daten.ok === true) {
        this.aendern(k.id, k.anteil, k.betrag);
        this.melden(`Übernommen: ${k.anteil} % von ${this.name(k.id)} aus dem Besitz von ${k.von}.`, 'gut');
      } else {
        this.gut(k.betrag);
        this.melden(`${k.von} musste nicht verkaufen. Dein Geld ist zurück.`);
      }
      return true;
    }
    const absender = this.imperium.fremde?.get?.(vonId)?.name ?? (typeof daten.von === 'string' ? daten.von.slice(0, 40) : '');
    const id = daten.id, anteil = Math.floor(zahl(daten.anteil)), betrag = Math.floor(zahl(daten.betrag));
    const seiner = Object.hasOwn(FIRMEN, id) ? this.andere.get(absender)?.anteile[id]?.anteil ?? 0 : 0;
    const ok = seiner >= 25 && anteil >= 1 && anteil <= 10 && anteil <= this.anteil(id) && seiner > this.anteil(id)
      && this.zeit - (this.zuletztVerkauft.get(id) ?? 0) > 60000
      && betrag >= this.wert(id) * anteil / 100 * 1.25 && betrag <= this.wert(id) * anteil / 100 * 3;
    if (ok) {
      this.zuletztVerkauft.set(id, this.zeit);
      this.gut(betrag);
      this.aendern(id, -anteil);
      this.melden(`${absender} kauft dir ${anteil} % von ${this.name(id)} ab und zahlt ${dollar(betrag)}. Wer mehr hält, ist sicher.`, 'schlecht');
    }
    this.imperium.rufen?.('abkaufAntwort', { an: absender, nr: daten.nr, ok });
    return true;
  }

  // --- Befehle ---

  befehl(typ, daten) {
    const d = daten && typeof daten === 'object' ? daten : {};
    if (typeof typ !== 'string' || !Object.hasOwn(BEFEHLE, typ)) return null;
    this.pleiten();
    const { ort, tun } = BEFEHLE[typ];
    if (ort && !this.nahe(ort)) return nein(`Dafür musst du ${ORTE[ort]}.`);
    return tun(this, d);
  }

  moeglich(id) {
    const liste = [], bar = Math.floor(zahl(this.konto.geld)), bank = Math.floor(zahl(this.konto.bank));
    const dazu = (befehl, daten, text, mehr = {}) => liste.push({ befehl, daten, text, ...mehr });
    if (id === 'bank') {
      const ab = this.abhebbar;
      dazu('abheben', { betrag: ab }, `Abheben (höchstens ${dollar(ab)})`, { zahlart: 'bank', ...(ab < 1 && { gesperrt: this.gesperrt && bank ? 'Geliehenes Geld bleibt auf der Bank' : 'Konto leer' }) });
      const frei = Math.max(0, this.freiEinzahlen - this.eingezahlt), ein = Math.min(bar, frei || this.hoechstensEinzahlen - this.eingezahlt);
      dazu('einzahlen', { betrag: Math.max(0, ein) }, `Einzahlen (heute noch ${dollar(frei)} unauffällig)`, { zahlart: 'bar', ...(ein < 1 && { gesperrt: bar ? 'Heute nimmt der Schalter nichts mehr an' : 'Kein Bargeld dabei' }) });
      for (const a of this.angebote) dazu('kreditAnnehmen', { id: a.id }, `Vertrag unterschreiben: ${dollar(a.betrag)}, ${a.tage} Tage, Rate ${dollar(a.rate)}`);
      const rahmen = kreditrahmen(this.lage());
      dazu('kreditAnfragen', { betrag: Math.max(50, Math.floor(rahmen / 20) * 10), tage: TAGE_MAX }, `Kredit anfragen (Bonität ${bonitaet(this.lage()).wert} von 100)`, this.anfragen >= 3 ? { gesperrt: 'Heute hast du schon dreimal gefragt' } : {});
    }
    if (istAutomat(id)) {
      const n = this.automatFrei(id);
      dazu('automat', { ort: id, betrag: n }, 'Geld abheben', { zahlart: 'bank', regler: { feld: 'betrag', einheit: '$', min: Math.min(10, n), max: n, vorgabe: n, grund: n < bank ? `Mehr als ${dollar(AUTOMAT_TAG)} am Tag gibt ein Automat nicht her.` : 'Mehr ist nicht auf dem Konto.' }, ...(n < 1 && { gesperrt: (this.automaten[id] ?? 0) >= AUTOMAT_TAG ? 'Heute gibt dieser Automat nichts mehr her' : bank ? 'Geliehenes Geld bleibt auf der Bank' : 'Konto leer' }) });
    }
    if (id === 'bank' || id === 'klub') for (const k of this.kredite) if ((k.art === 'hai') === (id === 'klub')) {
      const geld = id === 'klub' ? bar : bank, betrag = Math.min(Math.ceil(k.rest), geld);
      dazu('kreditTilgen', { id: k.id, betrag }, `Schulden tilgen (${dollar(k.rest)} offen)`, { preis: betrag, zahlart: id === 'klub' ? 'bar' : 'bank', ...(betrag < 1 && { gesperrt: 'Kein Geld' }) });
    }
    if (id === 'klub' && !this.kredite.some(k => k.art === 'hai')) dazu('kredithai', { betrag: this.haiGrenze }, `Beim Kredithai leihen (bis ${dollar(this.haiGrenze)}, 25 % am Tag)`);
    if (id === 'boerse') for (const f of Object.keys(FIRMEN)) {
      const frei = this.frei(f), menge = Math.min(this.heuteNoch(f), frei);
      if (menge >= 1) {
        const preis = uebernahmepreis(this.wert(f), 100 - frei, menge);
        dazu('anteilKaufen', { id: f, anteil: menge }, `${menge} % von ${this.name(f)} (du hast ${this.anteil(f)} %, ab 51 %: ${FIRMEN[f].bonusText})`, { preis, zahlart: 'bank', ...(preis > bank && { gesperrt: 'Zu wenig Geld auf der Bank' }) });
      }
      if (this.anteil(f)) dazu('anteilVerkaufen', { id: f, anteil: this.anteil(f) }, `Alle Anteile an ${this.name(f)} verkaufen (${dollar(this.verkaufswert(f, this.anteil(f)))})`);
      if (this.anteil(f) >= MEHRHEIT && !this.rettungen[f] && this.wackelt(f)) { const betrag = this.rettungsBedarf(f); dazu('firmaRetten', { id: f, betrag }, `${this.name(f)} retten (ohne Garantie)`, { preis: betrag, zahlart: 'bank', ...(betrag > bank && { gesperrt: 'Zu wenig Geld auf der Bank' }) }); }
      if (this.anteil(f) >= 25) for (const t of this.teilhaber(f)) if (t.anteil < this.anteil(f) && this.heuteNoch(f)) {
        const p = Math.min(this.heuteNoch(f), t.anteil), preis = Math.ceil(this.wert(f) * p / 100 * this.aufschlag(f));
        dazu('anteilAbkaufen', { id: f, von: t.name, anteil: p }, `${t.name} ${p} % von ${this.name(f)} abnehmen`, { preis, zahlart: 'bank', ...(preis > bank && { gesperrt: 'Zu wenig Geld auf der Bank' }) });
      }
    }
    return liste;
  }
}

const ja = (text, mehr) => ({ ok: true, text, ...mehr });
const nein = text => ({ ok: false, text });
const ORTE = { bank: 'zur Bank', klub: 'in den Klub', boerse: 'zur Börse' };

const BEFEHLE = {
  automat: { tun(f, d) {
    if (!istAutomat(d.ort) || !f.nahe(d.ort)) return nein('Dafür musst du zu einem Geldautomaten.');
    if (Math.floor(zahl(d.betrag)) < 1) return nein('Wie viel denn?');
    const n = f.auszahlen(d.ort, d.betrag);
    if (!n) return nein('Der Automat gibt gerade nichts her.');
    f.gut(n, 'bar');
    return ja(`${dollar(n)} abgehoben.`);
  } },
  abheben: { ort: 'bank', tun(f, d) {
    const betrag = Math.floor(zahl(d.betrag));
    if (betrag < 1) return nein('Wie viel denn?');
    if (betrag > f.konto.bank) return nein(`Auf dem Konto sind nur ${dollar(Math.floor(f.konto.bank))}.`);
    if (betrag > f.abhebbar) return nein(`Höchstens ${dollar(f.abhebbar)}: Geliehenes Geld ohne Sicherheit bleibt auf der Bank. Ausgeben kannst du es für alles, was sauber bezahlt wird.`);
    if (!f.zahlen(betrag, 'bank')) return nein('Das Konto gibt das nicht her.');
    f.gut(betrag, 'bar');
    return ja(`${dollar(betrag)} abgehoben.`);
  } },
  einzahlen: { ort: 'bank', tun(f, d) {
    const betrag = Math.floor(zahl(d.betrag));
    if (betrag < 1) return nein('Wie viel denn?');
    if (f.eingezahlt + betrag > f.hoechstensEinzahlen) return nein(`Mehr als ${dollar(f.hoechstensEinzahlen)} am Tag nimmt der Schalter nicht. Eigene Geschäfte waschen mehr.`);
    if (!f.zahlen(betrag, 'bar')) return nein('So viel Bargeld hast du nicht dabei.');
    const vorher = Math.max(0, f.eingezahlt - f.freiEinzahlen);
    f.eingezahlt += betrag;
    f.gut(betrag, 'bank');
    const auffaellig = Math.max(0, f.eingezahlt - f.freiEinzahlen) - vorher;
    if (!auffaellig) return ja(`${dollar(betrag)} eingezahlt.`);
    f.imperium.fahndungPlus?.(Math.ceil(auffaellig / 150), 'Einzahlung');
    return ja(`${dollar(betrag)} eingezahlt. Der Kassierer schreibt sich deinen Namen auf.`);
  } },
  kreditAnfragen: { ort: 'bank', tun(f, d) {
    if (f.anfragen >= 3) return nein('Heute hast du schon dreimal gefragt. Morgen wieder.');
    if (f.kredite.filter(k => k.art === 'bank').length >= 3) return nein('Drei laufende Kredite sind genug. Tilge erst einen.');
    const betrag = Math.floor(zahl(d.betrag));
    if (betrag < 50) return nein('Unter 50 $ macht die Bank keinen Vertrag auf.');
    f.anfragen++;
    // Laune und Marktlage gelten den ganzen Tag, noch einmal fragen würfelt nicht neu
    let i = 0;
    const e = kreditEntscheid(f.lage(), { betrag, tage: d.tage }, () => wuerfel(`${f.imperium.saat ?? ''}|${f.imperium.name}|kredit|${f.konto.tag}|${i++}`));
    const a = e.zusage ? { betrag, tage: grenze(Math.round(zahl(d.tage, TAGE_MAX)), 3, TAGE_MAX), zins: e.zins } : e.gegenangebot;
    if (!a) return { ok: false, text: e.text, entscheid: e };
    const angebot = { id: `a${++f.nummer}`, ...a, rate: e.rate };
    f.angebote = [angebot];
    return ja(`${e.text} Das Angebot gilt bis heute Abend.`, { angebot, entscheid: e });
  } },
  kreditAnnehmen: { ort: 'bank', tun(f, d) {
    const a = f.angebote.find(x => x.id === d.id);
    if (!a) return nein('Dieses Angebot gilt nicht mehr.');
    f.angebote = [];
    if (a.betrag > kreditrahmen(f.lage()) || f.kredite.some(k => k.verpasst > 0)) return nein('Deine Lage hat sich verschlechtert, die Bank zieht das Angebot zurück.');
    f.kredite.push({ id: `k${++f.nummer}`, art: 'bank', betrag: a.betrag, rest: a.betrag, zins: a.zins, rate: a.rate, tageRest: a.tage, verpasst: 0 });
    const gebuehr = Math.max(2, Math.ceil(a.betrag * GEBUEHR));
    f.gut(a.betrag - gebuehr);
    f.imperium.zaehlen?.('kredit');
    return ja(`${dollar(a.betrag - gebuehr)} sind auf dem Konto, ${dollar(gebuehr)} Gebühr. Ab morgen kostet dich das ${dollar(a.rate)} am Tag.`);
  } },
  kreditTilgen: { tun(f, d) {
    const k = f.kredite.find(x => x.id === d.id);
    if (!k) return nein('Diesen Kredit gibt es nicht.');
    const hai = k.art === 'hai';
    if (!f.nahe(hai ? 'klub' : 'bank')) return nein(`Dafür musst du ${ORTE[hai ? 'klub' : 'bank']}.`);
    const betrag = Math.min(Math.ceil(k.rest), d.betrag === undefined ? Infinity : Math.floor(zahl(d.betrag)));
    if (betrag < 1) return nein('Wie viel denn?');
    if (!f.zahlen(betrag, hai ? 'bar' : 'bank')) return nein(hai ? 'Der Hai nimmt nur Bargeld, und so viel hast du nicht dabei.' : 'So viel ist nicht auf dem Konto.');
    if (hai) f.eingetrieben(betrag);
    else {
      k.rest = cent(Math.max(0, k.rest - betrag));
      // Der Rückstand gilt erst als erledigt, wenn die versäumten Raten wirklich drin sind
      if (k.verpasst) k.verpasst = Math.max(0, k.verpasst - Math.floor(betrag / k.rate));
      f.kredite = f.kredite.filter(x => x.rest >= 1);
    }
    return ja(k.rest < 1 ? 'Schulden getilgt.' : `${dollar(betrag)} getilgt, noch ${dollar(k.rest)} offen.`);
  } },
  kredithai: { ort: 'klub', tun(f, d) {
    const betrag = Math.floor(zahl(d.betrag));
    if (f.kredite.some(k => k.art === 'hai')) return nein('Erst die alten Schulden, dann neue.');
    if (betrag < 50) return nein('Für Kleingeld steht hier keiner auf.');
    if (betrag > f.haiGrenze) return nein(`Mehr als ${dollar(f.haiGrenze)} traut er dir nicht zu.`);
    f.kredite.push({ id: `k${++f.nummer}`, art: 'hai', betrag, rest: Math.ceil(betrag * 1.1), zins: HAIZINS, rate: betrag, tageRest: 3, verpasst: 0 });
    f.gut(betrag, 'bar');
    f.imperium.zaehlen?.('kredit');
    return ja(`${dollar(betrag)} bar auf die Hand. In drei Tagen will er alles zurück, mit 25 % am Tag.`);
  } },
  anteilKaufen: { ort: 'boerse', tun(f, d) {
    const anteil = Math.floor(zahl(d.anteil));
    if (!Object.hasOwn(FIRMEN, d.id) || anteil < 1) return nein('Welche Firma, wie viel?');
    const frei = f.frei(d.id);
    if (anteil > frei) return nein(`Frei sind nur noch ${frei} %.`);
    if (anteil > f.heuteNoch(d.id)) return nein(f.heuteNoch(d.id) ? `Heute gibt es höchstens noch ${f.heuteNoch(d.id)} % dieser Firma.` : `Mehr als ${JE_TAG} % einer Firma am Tag verkauft niemand. Morgen wieder.`);
    const preis = uebernahmepreis(f.wert(d.id), 100 - frei, anteil);
    if (!f.zahlen(preis, 'bank')) return nein(`Das kostet ${dollar(preis)} vom Bankkonto.`);
    if (!f.beteiligungen[d.id]) f.imperium.zaehlen?.('beteiligung');
    f.aendern(d.id, anteil, preis);
    return ja(`${anteil} % von ${f.name(d.id)} für ${dollar(preis)}. Du hältst jetzt ${f.anteil(d.id)} %.`);
  } },
  anteilVerkaufen: { ort: 'boerse', tun(f, d) {
    const anteil = Math.floor(zahl(d.anteil));
    if (!Object.hasOwn(FIRMEN, d.id) || anteil < 1 || anteil > f.anteil(d.id)) return nein('So viele Anteile hast du nicht.');
    const erloes = f.verkaufswert(d.id, anteil);
    f.aendern(d.id, -anteil);
    f.gut(erloes);
    return ja(`${anteil} % von ${f.name(d.id)} für ${dollar(erloes)} verkauft.`);
  } },
  anteilAbkaufen: { ort: 'boerse', tun(f, d) {
    const anteil = Math.floor(zahl(d.anteil));
    if (!Object.hasOwn(FIRMEN, d.id) || anteil < 1 || anteil > JE_TAG) return nein(`Zwischen 1 und ${JE_TAG} % am Tag.`);
    if (anteil > f.heuteNoch(d.id)) return nein('Für heute hast du genug von dieser Firma gekauft.');
    const gegner = f.teilhaber(d.id).find(t => t.name === d.von);
    if (!gegner || gegner.anteil < anteil) return nein('So viele Anteile hat dort niemand.');
    if (f.anteil(d.id) < 25 || f.anteil(d.id) <= gegner.anteil) return nein('Dafür brauchst du mindestens 25 % und mehr als der andere.');
    if ([...f.kaeufe.values()].some(k => k.id === d.id)) return nein('Es läuft schon eine Übernahme.');
    const betrag = Math.ceil(f.wert(d.id) * anteil / 100 * f.aufschlag(d.id));
    if (!f.zahlen(betrag, 'bank')) return nein(`Das kostet ${dollar(betrag)} vom Bankkonto.`);
    if (gegner.gruppe) {
      if (!f.imperium.rivalen?.abkaufen?.(gegner.gruppe, d.id, anteil, betrag)) { f.gut(betrag); return nein('Die Bande verkauft gerade nicht.'); }
      f.aendern(d.id, anteil, betrag);
      return ja(`${anteil} % für ${dollar(betrag)} übernommen. Begeistert sind sie nicht.`);
    }
    const nr = `${f.imperium.name}-${f.zeit}-${++f.nummer}`;
    f.kaeufe.set(nr, { id: d.id, anteil, betrag, von: gegner.name, rest: 20 });
    f.imperium.rufen?.('abkauf', { an: gegner.name, von: f.imperium.name, nr, id: d.id, anteil, betrag });
    return ja(`Angebot über ${dollar(betrag)} an ${gegner.name} ist raus.`);
  } },
  firmaRetten: { ort: 'boerse', tun(f, d) {
    const betrag = Math.floor(zahl(d.betrag));
    if (!Object.hasOwn(FIRMEN, d.id) || f.anteil(d.id) < MEHRHEIT) return nein('Retten kann nur, wem die Firma gehört.');
    if (f.rettungen[d.id]) return nein('Dein Rettungsgeld liegt schon bereit.');
    if (!f.wackelt(d.id)) return nein('Die Firma steht fest. Hier gibt es nichts zu retten.');
    const bedarf = f.rettungsBedarf(d.id);
    if (betrag < bedarf / 4) return nein(`Unter ${dollar(Math.ceil(bedarf / 4))} lohnt der Notar nicht.`);
    const zahlt = Math.min(betrag, bedarf);
    if (!f.zahlen(zahlt, 'bank')) return nein(`Das kostet ${dollar(zahlt)} vom Bankkonto.`);
    f.rettungen[d.id] = { betrag: zahlt, bis: f.zeit + RETTUNG_DAUER };
    return ja(`${dollar(zahlt)} liegen 2 Stunden bereit. Geht ${f.name(d.id)} pleite, behältst du deine Anteile mit ${Math.round(f.rettungsChance(d.id, zahlt) * 100)} % Chance.`);
  } },
};
