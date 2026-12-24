// Wirte als Großabnehmer: Klub, Bar und Restaurant. Gehört zu bewohner.js und wird nur von dort benutzt.
//
// Ein Wirt verkauft an seine Gäste, also nur, wenn wirklich welche da sind. Er zahlt `preis` je verkauftem Paket und behält den Rest.
// Beständiger Lieferant ist immer nur einer: ich, ein Mitspieler oder eine Bande. Das steht im gemeinsamen Eintrag wirt:<ort>
// { w: wer, n: Nutzen für den Wirt 0..100, t: seit [s], z: geschlossen bis [s] }. Alles andere (Bestand, Preis, Laune) bleibt privat.
// Eigener Klub (imperium.klub.stufe > 0): kein Anteil für den Wirt, dafür trifft die Razzia dich.

import { KARTEN } from './welt.js';
import { NAMEN } from './geschichten.js';
import { wuerfel } from './bank.js';
import { STRASSE, abstand, dollar, ganz, istObjekt, klemme, lebt, rund, text as saubererText, zahl } from './regeln-werte.js';

const TAG = 480;
// rate: Pakete je Gast und Stunde, gut: so viel fällt am Tag nicht auf, aufschlag: Gäste zahlen mehr als auf der Straße
export const LOKALE = {
  klub: { name: 'Klub Flamingo', rate: 0.11, gut: 19, platz: 80, aufschlag: 1.3, tag: 20, bande: 'krone' },
  bar: { name: 'Bar El Faro', rate: 0.08, gut: 8, platz: 30, aufschlag: 1.05, tag: 8, bande: null },
  restaurant: { name: 'Restaurant La Perla', rate: 0.045, gut: 6, platz: 24, aufschlag: 1.2, tag: 5, bande: null },
};
const IDS = Object.keys(LOKALE), BANDEN = ['vipern', 'krone', 'docks'];
const ja = (text = '', mehr) => ({ ok: true, text, ...mehr });
const nein = (text, mehr) => ({ ok: false, text, ...mehr });
const nameVon = (o) => KARTEN.stadt.orte[o]?.name ?? LOKALE[o].name;

export class Wirte {
  #geaendert = new Set();
  #tag = null; #abgeholt = null;

  constructor(bewohner, stand = null) {
    this.bewohner = bewohner;
    const s = istObjekt(stand) ? stand : {}, jetzt = this.sek;
    this.lokale = new Map();
    for (const id of IDS) {
      const r = istObjekt(s[id]) ? s[id] : {}, w = (k) => wuerfel(`${bewohner.saat}|wirt|${id}|${k}`), weiblich = w('w') < 0.5, ort = KARTEN.stadt.orte[id] ?? KARTEN.stadt.orte.klub;
      const wer = this.#wer(r.wer), grund = LOKALE[id].bande;
      this.lokale.set(id, {
        id, ort, viertel: KARTEN.stadt.viertel.find((v) => v.id !== 'umland' && ort.x >= v.x && ort.x < v.x + v.b && ort.y >= v.y && ort.y < v.y + v.h)?.id ?? 'strand',
        // Der Mensch hinter dem Tresen, für alle im Raum derselbe
        wirt: { name: NAMEN.vor[Math.floor(w('n') * Math.floor(NAMEN.vor.length / 2)) * 2 + (weiblich ? 1 : 0)], weiblich, aussehen: `passant_${(weiblich ? 'acegjlnp' : 'bdfhikmo')[Math.floor(w('a') * 8)]}` },
        gier: 0.2 + 0.16 * w('g'), treue: w('t'), redselig: w('r'), vorsicht: w('v'),
        wer: r.wer === undefined ? grund : wer, nutzen: zahl(r.nutzen, 0, 100, grund ? 44 : 0), seit: zahl(r.seit, 0, jetzt, 0), zu: zahl(r.zu, 0, jetzt + 2 * TAG, 0),
        bez: zahl(r.bez, 0, 100, 20), bestand: zahl(r.bestand, 0, 500, 0), offen: zahl(r.offen, 0, 1e6, 0), preis: zahl(r.preis, 0, 500, 0),
        vertrag: istObjekt(r.vertrag) && (wer === 'ich') ? { menge: ganz(r.vertrag.menge, 1, 80, 1), preis: zahl(r.vertrag.preis, 1, 500, 40) } : null,
        heute: zahl(r.heute, 0, 1000, 0), gestern: zahl(r.gestern, 0, 1000, 0), auffaellig: zahl(r.auffaellig, 0, 100, 0), gebot: zahl(r.gebot, 0, 100, 0), leer: zahl(r.leer, 0, 1e5, 0), rest: 0, gefehlt: ganz(r.gefehlt, 0, 99, 0),
      });
    }
    this.#tag = Number.isInteger(s.tag) ? s.tag : null;
    this.#abgeholt = Number.isInteger(s.fahrer) ? s.fahrer : null;
  }

  get imperium() { return this.bewohner.imperium; }
  get sek() { return this.bewohner.ms / 1000; }
  #wer(w) { return w === null || w === undefined ? null : w === 'ich' || BANDEN.includes(w) ? w : saubererText(w, 24) || null; }
  #melden(t, art = 'info') { this.imperium.melden?.(t, art); }
  #meiner(l) { return l.id === 'klub' && zahl(this.imperium.klub?.stufe, 0, 9, 0) > 0; }
  #hitze(l) { return zahl(this.imperium.hitze?.get?.(l.viertel), 0, 100, 0); }
  #lieferant(l) { return l.wer && l.wer !== 'ich' && !BANDEN.includes(l.wer) && this.sek - l.seit > 3 * TAG ? null : l.wer; }

  gesperrt(ort) { return (this.lokale.get(ort)?.zu ?? 0) > this.sek; }
  /** Nach einer Razzia ist zu, und auch danach bleiben einige Gäste zwei Tage lang weg. */
  meidet(ort, keim) { const l = this.lokale.get(ort); if (!l?.zu) return false; const d = this.sek - l.zu; return d < 0 || (d < 2 * TAG && keim % 100 < 35 * (1 - d / (2 * TAG))); }

  // --- Preise und Wille ---

  /** Was Gäste je Paket zahlen. */
  ladenpreis(l) {
    const w = KARTEN.stadt.viertel.find((v) => v.id === l.viertel)?.wohlstand ?? 2, lage = typeof this.imperium.markt === 'number' ? this.imperium.markt : zahl(this.imperium.marktlage, 0.5, 2, 1);
    return STRASSE * (0.8 + 0.2 * w) * LOKALE[l.id].aufschlag * lage;
  }
  geschuetzt(l) {
    const s = this.imperium;
    if (this.bewohner.mannschaften?.schutz(l.viertel) > 0.2) return true;
    return (s.listen?.eigene ?? []).some((f) => f.art === 'kaempfer' && lebt(f) && f.karte === 'stadt' && abstand(f, l.ort) < 320);
  }
  /** Der Anteil, den der Wirt will: Gier, Gefahr und fehlender Schutz machen ihn teurer, Vertrauen billiger. */
  anteil(l) { return this.#meiner(l) ? 0 : klemme(l.gier + (this.geschuetzt(l) ? 0 : 0.05) + (this.#hitze(l) / 100) * 0.1 * (0.5 + l.vorsicht) + Math.min(0.09, l.gefehlt * 0.03) - l.bez * 0.0012, 0.08, 0.55); }
  /** Mehr zahlt er dir je Paket nicht. */
  hoechstpreis(l) { return Math.round(this.ladenpreis(l) * (1 - this.anteil(l))); }
  #nutzen(l, preis) { return klemme(45 + ((this.hoechstpreis(l) - preis) / this.ladenpreis(l)) * 160 + l.bez * 0.3 + (this.geschuetzt(l) ? 8 : 0) - l.gefehlt * 6, 0, 100); }

  // --- Takt ---

  sekunde() {
    const s = this.imperium, u = this.bewohner.uhr;
    if (this.#tag !== u.tag) { if (this.#tag !== null) for (const l of this.lokale.values()) this.#tageswechsel(l, u); this.#tag = u.tag; }
    if (u.stunde >= 18 && this.#abgeholt !== u.tag) { this.#abgeholt = u.tag; for (const l of this.lokale.values()) if (l.vertrag) this.#fahrer(l); }
    for (const l of this.lokale.values()) {
      const d = LOKALE[l.id], gaeste = this.gesperrt(l.id) || !this.bewohner.offen(l.id) ? 0 : this.bewohner.gaeste(l.id);
      if (gaeste < 3) { this.#razziaPruefen(l, 0); continue; }
      const fremd = this.#lieferant(l), konkurrenz = fremd && fremd !== 'ich' ? 0.45 : 1, meins = this.#meiner(l);
      // Ein voller Schrank verführt dazu, mehr zu verkaufen. Bei Hitze trauen sich weniger.
      const will = (gaeste * d.rate * (0.65 + 0.85 * Math.min(1, l.bestand / d.platz)) * konkurrenz * (1 - Math.max(0, this.#hitze(l) - 60) / 60)) / 20;
      l.rest += will;
      if (l.rest < 1) continue;
      l.rest -= 1;
      if (l.bestand < 1) { if (l.vertrag) l.leer++; continue; }
      const geld = meins ? this.ladenpreis(l) : l.preis;
      l.bestand -= 1; l.heute += 1; l.offen = rund(l.offen + geld, 2);
      l.auffaellig = klemme(l.auffaellig + 8 * Math.max(0, l.heute / (d.gut * (u.wochenende ? 1.7 : 1)) - 0.75), 0, 100);
      s.zaehlen?.('wareVerkauft', 1); s.zaehlen?.('geldVerdient', geld);
      if (s.konto) s.konto.ruf = zahl(s.konto.ruf, 0, 1e9, 0) + 0.06;
      s.hitzePlus?.(l.viertel, 0.045); s.fahndungPlus?.(meins ? 0.05 : 0.025);
      this.#razziaPruefen(l, gaeste);
    }
  }

  #razziaPruefen(l, gaeste) {
    if (!gaeste || l.bestand < 1 || this.gesperrt(l.id)) return;
    const s = this.imperium, meins = this.#meiner(l), druck = Math.max(0, (l.auffaellig - 30) / 70) + Math.max(0, (this.#hitze(l) - 65) / 60);
    if (!druck || this.bewohner.zufall() > 0.028 * druck * (meins ? 1.35 : 1) * (zahl(s.gunst?.polizei, 0, 1e6, 0) > 0 ? 0.35 : 1)) return;
    const ware = Math.floor(l.bestand), geld = Math.round(l.offen * (meins ? 0.8 : 0.5));
    Object.assign(l, { bestand: 0, offen: rund(l.offen - geld, 2), auffaellig: 15, zu: Math.floor(this.sek + TAG * (0.7 + this.bewohner.zufall() * 0.6)), bez: Math.max(0, l.bez - 18) });
    this.#geaendert.add(l.id);
    s.hitzePlus?.(l.viertel, 12); s.fahndungPlus?.(meins ? 14 : 5);
    s.melden?.(`Razzia: ${nameVon(l.id)} ist geschlossen. ${ware} Pakete und ${dollar(geld)} sind weg.`, 'schlecht');
  }

  /** Abends kommt der Fahrer des Wirts: Er bringt das Geld und holt die vereinbarte Ware bei dir zu Hause. */
  #fahrer(l) {
    const k = this.imperium.konto, soll = Math.min(l.vertrag.menge, Math.max(0, LOKALE[l.id].platz - Math.floor(l.bestand)));
    const n = Math.min(soll, Math.floor(zahl(k.lagerWare, 0, 1e9, 0))), kurz = !this.#meiner(l) && l.bez < 30 && l.gier > 0.28 && this.bewohner.zufall() < 0.4 ? 0.88 : 1, geld = Math.floor(l.offen * kurz);
    k.lagerWare -= n; l.bestand += n; l.offen = 0; l.preis = l.vertrag.preis;
    k.lagerGeld = rund(zahl(k.lagerGeld, 0, 1e13, 0) + geld, 2);
    if (n < soll) {
      l.gefehlt++; l.bez = Math.max(0, l.bez - 7);
      this.#melden(`${l.wirt.name} (${nameVon(l.id)}) wollte ${soll} Pakete, zu Hause lagen nur ${n}. Das merkt man sich dort.`, 'schlecht');
    } else {
      l.gefehlt = Math.max(0, l.gefehlt - 1); l.bez = Math.min(100, l.bez + 3 + (this.geschuetzt(l) ? 1.5 : 0));
      if (geld || n) this.#melden(`${nameVon(l.id)}: ${n} Pakete abgeholt, ${dollar(geld)} liegen zu Hause.`, 'gut');
    }
  }

  #tageswechsel(l, u) {
    const s = this.imperium, z = () => this.bewohner.zufall(), h = this.#hitze(l);
    l.gestern = l.heute; l.heute = 0; l.auffaellig = Math.max(0, l.auffaellig - 10);
    if (l.wer !== 'ich' || this.#meiner(l)) { if (!this.#lieferant(l)) l.wer = null; return; }
    if (l.leer > 6) { l.bez = Math.max(0, l.bez - 3); l.gefehlt++; }
    l.leer = 0;
    // Wer Angst hat oder dich nicht mag, erzählt dem Falschen davon. Man sieht nur die Folgen.
    if (z() < l.redselig * (0.03 + Math.max(0, h - 45) / 350 + Math.max(0, 25 - l.bez) / 200)) { s.fahndungPlus?.(6); s.hitzePlus?.(l.viertel, 7); s.kreise?.leumundPlus?.('saeumig', 0.2); }
    if (l.gefehlt >= 3) return this.#verlassen(l, null, 'will nicht mehr mit dir arbeiten: zu oft umsonst gewartet', 0);
    // Eine Bande bietet mit. Der Wirt sagt es dir und wartet einen Tag, erst dann wechselt er.
    const bande = BANDEN.find((b) => s.gebiete?.get?.(l.viertel)?.besitzer === b) ?? null, mein = this.#nutzen(l, l.vertrag?.preis ?? this.hoechstpreis(l)) + 8 * l.treue;
    l.nutzen = klemme(mein, 0, 100);
    this.#merken(l);
    if (l.gebot) {
      if (l.gebot > mein && bande) return this.#verlassen(l, bande, `kauft jetzt bei ${s.bandenName?.(bande) ?? bande}`, l.gebot);
      l.gebot = 0;
    } else if (bande && z() < 0.2 && mein < 62) {
      l.gebot = rund(mein + 4 + z() * 9, 1);
      this.#melden(`${l.wirt.name} (${nameVon(l.id)}): „${s.bandenName?.(bande) ?? bande} ist billiger. Bis morgen: Mach mir einen besseren Preis oder stell mir jemanden an die Tür.“`, 'schlecht');
    }
  }

  #verlassen(l, wer, warum, nutzen) { this.#ende(l, warum); Object.assign(l, { wer, nutzen, gefehlt: 0, gebot: 0 }); this.#merken(l); }
  #merken(l) { l.seit = Math.floor(this.sek); this.#geaendert.add(l.id); }
  #ende(l, warum) {
    const k = this.imperium.konto, n = Math.floor(l.bestand), geld = Math.floor(l.offen);
    k.lagerWare += n; k.lagerGeld = rund(zahl(k.lagerGeld, 0, 1e13, 0) + geld, 2);
    Object.assign(l, { bestand: 0, offen: 0, vertrag: null });
    if (warum) this.#melden(`${l.wirt.name} (${nameVon(l.id)}) ${warum}.${n || geld ? ` ${n} Pakete und ${dollar(geld)} liegen wieder zu Hause.` : ''}`, 'schlecht');
  }

  // --- Befehle ---

  befehl(typ, d, test = false) {
    if (!['beliefern', 'wirtKasse', 'wirtKuendigen'].includes(typ)) return null;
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
      return ja(`${l.wirt.name} schiebt dir ${dollar(n)} über den Tresen.`);
    }
    return this.#beliefern(l, d, da, test);
  }

  #beliefern(l, d, da, test) {
    const s = this.imperium, def = LOKALE[l.id], hoch = this.hoechstpreis(l), meins = this.#meiner(l), preis = meins ? Math.round(this.ladenpreis(l)) : ganz(d.preis, 1, 500, hoch), mehr = { angebot: hoch };
    if (!da) return nein(`Das bespricht man persönlich: ${nameVon(l.id)}.`, mehr);
    if (this.gesperrt(l.id)) return nein('Die Tür ist versiegelt. In ein, zwei Tagen vielleicht.', mehr);
    if (this.#hitze(l) > 80 && l.vorsicht > 0.35 && !meins) return nein(`${l.wirt.name}: „Zu viele Uniformen da draußen. Komm wieder, wenn es ruhig ist.“`, mehr);
    // Etwas über der Schmerzgrenze geht manchmal, wenn man sich kennt
    if (preis > hoch * (1 + 0.12 * (l.bez / 100))) return nein(`${l.wirt.name}: „Mehr als ${dollar(hoch)} je Paket sind nicht drin.“`, mehr);
    if (d.taeglich === true) {
      const menge = ganz(d.menge, 1, def.platz, def.tag), fremd = this.#lieferant(l), nutzen = this.#nutzen(l, preis);
      if (l.vertrag && l.vertrag.menge === menge && l.vertrag.preis === preis) return nein('Genau so ist es schon abgemacht.', mehr);
      if (fremd && fremd !== 'ich' && !meins && nutzen < l.nutzen + 3 + 7 * l.treue) return nein(`${l.wirt.name}: „Ich habe schon jemanden. Mach mir einen besseren Preis oder stell mir jemanden an die Tür.“`, mehr);
      if (test) return ja('', mehr);
      if (BANDEN.includes(fremd) && s.wut?.has?.(fremd)) s.wut.set(fremd, klemme(s.wut.get(fremd) + 8, 0, 100));
      Object.assign(l, { wer: 'ich', nutzen, vertrag: { menge, preis }, preis, gefehlt: 0 });
      this.#merken(l);
      return ja(`Abgemacht: Jeden Abend holt ${l.wirt.name} ${menge} Pakete bei dir zu Hause ab, ${dollar(preis)} je Paket.`, mehr);
    }
    const n = Math.min(ganz(d.menge, 1, 500, 10), Math.floor(zahl(s.konto.ware, 0, 1e6, 0)), Math.floor(def.platz - l.bestand));
    if (n < 1) return nein(s.konto.ware < 1 ? 'Keine Ware dabei.' : 'Der Schrank ist voll. Erst müssen Gäste kommen.', mehr);
    if (test) return ja('', { ...mehr, menge: n });
    s.konto.ware -= n;
    l.preis = rund((l.preis * l.bestand + preis * n) / (l.bestand + n), 2);
    l.bestand += n; l.bez = Math.min(100, l.bez + 1.5);
    if (!l.wer) { l.wer = 'ich'; l.nutzen = 30; this.#merken(l); }
    return ja(`${n} Pakete bei ${l.wirt.name}. ${meins ? 'Verkauft wird, wenn Gäste da sind.' : `${dollar(preis)} je Paket, sobald es verkauft ist.`}`, mehr);
  }

  moeglich(id) {
    const l = this.lokale.get(id);
    if (!l) return [];
    const liste = [], def = LOKALE[id], p = this.#meiner(l) ? Math.round(this.ladenpreis(l)) : this.hoechstpreis(l);
    const dazu = (befehl, daten, text, handlung) => { const r = this.befehl(befehl, daten, true); liste.push({ befehl, daten, text, handlung, ...(!r.ok && { gesperrt: r.text }) }); };
    if (l.offen >= 1) dazu('wirtKasse', { ort: id }, `Kassieren (${dollar(l.offen)})`, 'holen');
    dazu('beliefern', { ort: id, menge: def.tag, preis: p }, `Ware dalassen, ${dollar(p)} je Paket`, 'bringen');
    if (!l.vertrag) { dazu('beliefern', { ort: id, menge: def.tag, preis: p, taeglich: true }, `Jeden Tag ${def.tag} Pakete`, 'reden'); if (!this.#meiner(l)) { const guenstig = Math.round(p * 0.86); dazu('beliefern', { ort: id, menge: def.tag, preis: guenstig, taeglich: true }, `Jeden Tag ${def.tag}, Freundschaftspreis ${dollar(guenstig)}`, 'reden'); } } else {
      if (l.gebot) { const guenstig = Math.round(l.vertrag.preis * 0.86); dazu('beliefern', { ort: id, menge: l.vertrag.menge, preis: guenstig, taeglich: true }, `Entgegenkommen: ${dollar(guenstig)} je Paket`, 'reden'); }
      const viel = Math.min(def.platz, l.vertrag.menge * 2);
      if (viel > l.vertrag.menge) dazu('beliefern', { ort: id, menge: viel, preis: l.vertrag.preis, taeglich: true }, `Auf ${viel} am Tag erhöhen`, 'reden');
      dazu('wirtKuendigen', { ort: id }, 'Absprache beenden', 'reden');
    }
    return liste;
  }

  zustand(id) {
    const l = this.lokale.get(id);
    if (!l) return null;
    const g = this.bewohner.gaeste(id), offen = this.bewohner.offen(id), wer = this.#lieferant(l), meins = this.#meiner(l), s = this.imperium;
    const voll = this.gesperrt(id) ? 'Von der Polizei geschlossen' : !offen ? 'Noch geschlossen' : g < 8 ? 'Kaum jemand da' : g < 35 ? `Etwa ${Math.round(g / 5) * 5} Gäste` : `Voll, gut ${Math.round(g / 10) * 10} Gäste`;
    const laune = meins ? 'Dein Laden' : l.vertrag ? (l.gefehlt ? `${l.wirt.name} ist verärgert` : l.bez > 55 ? `${l.wirt.name} verlässt sich auf dich` : `${l.wirt.name} kauft bei dir`) : wer && wer !== 'ich' ? `${l.wirt.name} kauft bei ${BANDEN.includes(wer) ? s.bandenName?.(wer) ?? wer : wer}` : `${l.wirt.name} sucht einen Lieferanten`;
    return { satz: `${voll}. ${laune}.`, wirt: { ...l.wirt }, bestand: Math.floor(l.bestand), offen: Math.floor(l.offen), bedarf: { ware: rund(l.bestand / Math.max(1, l.vertrag?.menge ?? LOKALE[id].tag), 2), schutz: this.geschuetzt(l) ? 1 : 0 } };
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
    const jetzt = this.sek, t = zahl(w.t, 0, jetzt + 60, 0), n = zahl(w.n, 0, 100, 0), zu = zahl(w.z, 0, jetzt + 2 * TAG, 0);
    if (zu > l.zu) { l.zu = zu; l.bestand = 0; }
    let wer = this.#wer(w.w);
    if (wer === 'ich') return true;
    if (wer === saubererText(this.imperium.name, 24)) { if (l.wer !== 'ich') { if (l.vertrag) l.wer = 'ich'; else this.#geaendert.add(l.id); } return true; }
    if (l.wer === 'ich' && !this.#meiner(l)) {
      // Nur wer mehr bietet, verdrängt mich. Sonst stelle ich den Eintrag richtig.
      if (wer === null || !l.vertrag && n <= l.nutzen || n <= l.nutzen || t < l.seit) { this.#geaendert.add(l.id); return true; }
      this.#ende(l, `kauft jetzt bei ${BANDEN.includes(wer) ? this.imperium.bandenName?.(wer) ?? wer : wer}`);
    } else if (this.#meiner(l) && l.wer === 'ich') return true;
    if (wer !== l.wer && t < l.seit && l.wer) return true;
    Object.assign(l, { wer, nutzen: n, seit: Math.min(t, jetzt) });
    return true;
  }

  stand() {
    const s = { tag: this.#tag, fahrer: this.#abgeholt };
    for (const l of this.lokale.values()) s[l.id] = { wer: l.wer, nutzen: rund(l.nutzen), seit: l.seit, zu: l.zu, bez: rund(l.bez), bestand: Math.floor(l.bestand), offen: rund(l.offen), preis: rund(l.preis), vertrag: l.vertrag, heute: l.heute, gestern: l.gestern, auffaellig: rund(l.auffaellig), gebot: rund(l.gebot), leer: l.leer, gefehlt: l.gefehlt };
    return s;
  }
}
