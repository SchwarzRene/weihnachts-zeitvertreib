// Laster, Lager, Straßen, Streifenwagen, Sperren. Ohne DOM, gehört zu einem Imperium.
//
// Das braucht die Logistik vom Imperium, sonst nichts:
//   lesen:  konto { fahndung, ansehen, ware, bank, tag }, gunst { polizei, militaer } (> 0 wirkt), bauten, gebiete,
//           figuren, ich, zufall() -> 0..1
//   lesen, darf fehlen: hitze (Map), einsatzstufe(viertel) -> 0..4, maxWare, zeit (für die Ampeln), fahren.auto { x, y },
//           spitzel.dienste [{ art, rest }], spitzel.weiss(thema, viertel)
//   zahlen(betrag, 'bar'|'bank'|'beides') -> bool    bucht ab oder tut nichts
//   gutschreiben(betrag, 'bar'|'bank')
//   melden(text, 'gut'|'schlecht'|'info')
//   fahndungPlus(n, grund), ansehenPlus(n)           n darf negativ sein
//   zaehlen(typ, n)                                  Zielfortschritt: laster, geliefert, umgeleitet, lager, strassen
//   darf fehlen: hitzePlus(viertel, n, grund), einsatzDa(x, y, streifeId), spitzel.dienstVerbraucht(dienst)
//   schreiben: konto.ware (lagerHolen, lagerBringen), bau.produktion, figur.auftrag, figur.imFahrzeug, x/y der Mitfahrer
//
// Das ruft das Imperium auf: tick, befehl, moeglich, stand, ankunft, entnehmen, einlagern, kundschaft, einsatz.
import { KARTEN, ampelPhase, strassenpunkt, strassenweg, viertelBei } from './welt.js';

export const FAHRZEUGE = {
  lieferwagen: { name: 'Lieferwagen', stufe: 1, preis: 2500, platz: 40, tempo: 140, auffaellig: 0.4, spuren: 1, fund: 0.7 },
  laster: { name: 'Laster', stufe: 2, preis: 7500, platz: 100, tempo: 115, auffaellig: 0.7, spuren: 1.4, fund: 0.85 },
  tarnlaster: { name: 'Eiswagen', stufe: 3, preis: 16000, platz: 70, tempo: 125, auffaellig: 0, spuren: 0.6, fund: 0.3 },
};
const TEMPO = { bus: 100, auto: 150, streife: 120, militaer: 105 };
const VERFOLGUNG = 176;
const STRASSENTEMPO = { schnell: 1.6, haupt: 1, neben: 0.85, feld: 0.6 };

export const LAGERPLATZ = { lager: [150, 350, 700], hotel: [40, 70, 100], laden: [20, 35, 50], landebahn: [600, 600, 600] };
const LAGERTARNUNG = { lager: [1, 0.85, 0.7], hotel: [0.55, 0.5, 0.45], laden: [0.6, 0.55, 0.5], landebahn: [0.4, 0.4, 0.4] };
const BESCHLAGNAHMT = [0.7, 0.55, 0.4];
export const STRASSENPREIS = [3000, 8000, 20000];

export const SICHT = 260;            // nur für die Regeln, nie in der Oberfläche zeigen
const VERLOREN = SICHT * 1.15;
const HANDNAH = 240;
const PARKSPUR = 22;                 // so weit rückt ein stehender Wagen an den Rand
const LAENGE = 74;
const MAX_FAHRZEUGE = 16;
const MAX_FAHRPLAENE = 12;
const LADEZEIT = 3;
const DURCHSUCHUNG_AB = 80;
const KARTE = 'stadt';
const ANKUNFTSORTE = ['bootssteg', 'flugplatz'];
const RIVALEN = { vipern: 'Die Vipern haben', krone: 'Die Krone hat', docks: 'Die Docks haben' };
const LAUNEN = {
  streng: { chance: 1.3, preis: 1.35 }, gemuetlich: { chance: 0.75, preis: 1 },
  bestechlich: { chance: 1, preis: 0.65 }, muede: { chance: 0.6, preis: 1 },
};

const klemme = (n, min, max) => Math.min(max, Math.max(min, n));
const zahl = (n, min, max, sonst = min) => (typeof n === 'number' && Number.isFinite(n) ? klemme(n, min, max) : sonst);
const abstand = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const objekt = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
const liste = (l) => (Array.isArray(l) ? l : []);
const ja = (text, mehr) => ({ ok: true, text, ...mehr });
const nein = (text) => ({ ok: false, text });
const dollar = (n) => `${Math.round(n).toLocaleString('de-DE')} $`;
const inStadt = (p) => (p?.karte ?? KARTE) === KARTE;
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
  chance += 0.0028 * zahl(fahndung, 0, 100, 0) + 0.06 * zahl(auffaellig, 0, 1, 0) + 0.006 * zahl(verdacht, 0, 100, 0) + 0.002 * zahl(hitze, 0, 100, 0);
  if (vorladung) chance += 0.3;
  chance *= 1 - 0.0025 * zahl(ansehen, 0, 100, 0);
  if (gunst === true || gunst > 0) chance *= 0.4;
  if (typeof laune === 'string' && Object.hasOwn(LAUNEN, laune)) chance *= LAUNEN[laune].chance;
  return klemme(chance, 0.01, 0.95);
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
    this.fahrplaene = [];
    this.durchsuchung = null;        // { platz, rest, streife, phase: 'unterwegs'|'laeuft', alter, bekannt }
    this.einsaetze = [];             // [{ x, y, rest, anzahl, gemeldet }]
    this.sperren = [];               // wirkliche Straßensperren [{ x, y, viertel, richtung }]
    this.bekannteSperren = [];       // was der Spieler davon weiß, kann veraltet sein
    this.bilanz = { rein: 0, erzeugt: 0, raus: 0, verloren: 0, geliefert: 0, kontrollen: 0, erwischt: 0, durchsuchungen: 0, ueberfaelle: 0, kosten: 0 };
    this.zeit = 0;
    this.tag = null;
    this.haeufung = new Map();
    this.schmierpreis = 1;
    this.naechsteId = 1;
    this.langsam = 0;
    this.reihe = 0;
    this.ueberfallAb = 60;
    this.durchsuchungAb = 0;
    this.warnungMilitaer = false;
    if (stand) this.#laden(objekt(stand));
    this.#verkehr(true);
  }

  // Streifen bleiben auf den Hauptstraßen der Stadt, Feldwege sind frei von Verkehr.
  #knotenOrdnen() {
    const { knoten, kanten } = this.netz.strassen;
    const arten = new Map();
    for (const k of kanten) for (const id of [k.von, k.nach]) (arten.get(id) ?? arten.set(id, new Set()).get(id)).add(k.art);
    const mit = (art) => knoten.filter((k) => arten.get(k.id)?.has(art));
    this.hauptknoten = mit('haupt').filter((k) => this.#viertel(k) !== 'umland');
    this.verkehrsknoten = [...this.hauptknoten, ...mit('neben'), ...mit('schnell').filter((k, i) => i % 4 === 0)];
    this.viertelknoten = new Map();
    for (const k of this.verkehrsknoten) {
      const v = this.#viertel(k);
      (this.viertelknoten.get(v) ?? this.viertelknoten.set(v, []).get(v)).push(k);
    }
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
    if (!FAHRZEUGE[f.art] || !(f.ladung > 0)) return 0;
    if (s?.art === 'militaer') return this.imp.gunst?.militaer > 0 ? 0.25 : 1;
    const { fahndung, ansehen } = this.imp.konto;
    const viertel = f.viertel ?? this.#viertel(f);
    const besetzt = s && this.#einsatzstufe(viertel) >= 4;
    // Lieferverkehr wird doppelt so oft herausgewunken wie Privatwagen
    return klemme(2 * kontrollChance({
      fahndung, ansehen, laune: s?.laune, auffaellig: FAHRZEUGE[f.art].auffaellig, verdacht: this.verdacht.get(f.ziel),
      gunst: besetzt ? 0 : this.imp.gunst?.polizei, hitze: s ? this.#hitze(viertel) : 0,
    }) * this.#deckung(f), 0.01, 0.95);
  }

  schmiergeld(f) {
    const jaeger = this.#jaeger(f);
    let faktor = this.schmierpreis * (LAUNEN[jaeger?.laune]?.preis ?? 1);
    if (f.gefahr === 'kontrolle') {
      faktor *= 1 + this.#hitze(f.viertel) / 50;
      if (this.imp.gunst?.polizei > 0) faktor *= 0.5;
      if (f.sperre) faktor *= 1.5;
      if (jaeger?.art === 'militaer' || (f.sperre && this.#einsatzstufe(f.sperre.viertel) >= 4)) faktor *= 2;
    }
    return Math.round((250 + f.ladung * 9) * faktor * (1 - 0.003 * zahl(this.imp.konto.ansehen, 0, 100, 0)) / 10) * 10;
  }

  ankunft(ort, menge) {
    menge = Math.floor(zahl(menge, 0, 5000, 0));
    const nachPlatz = ort === 'landebahn' ? 'b_flug' : ort;
    const landebahn = nachPlatz === 'b_flug';
    if (landebahn ? this.eigener('b_flug')?.art !== 'landebahn' : !ANKUNFTSORTE.includes(ort)) return false;
    if (!landebahn && !this.#lagerIds().length) return false;
    if (menge <= 0) return true;
    this.bilanz.rein += menge;
    if (landebahn && !(this.imp.gunst?.militaer > 0)) {
      const weg = Math.ceil(menge / 2);
      menge -= weg;
      this.bilanz.verloren += weg;
      this.imp.melden(`Ohne Gunst beim Militär: ${weg} Ware auf dem Weg zu deiner Landebahn abgefangen.`, 'schlecht');
    }
    this.#lege(nachPlatz, menge);
    this.imp.melden(`${menge} Ware liegt bereit: ${this.name(nachPlatz)}. Schick einen Laster.`, 'info');
    return true;
  }

  entnehmen(platz, menge) {
    if (!this.eigener(platz)) return 0;
    const n = Math.min(this.vorrat(platz), Math.floor(zahl(menge, 0, 1e6, 0)));
    if (n > 0) {
      this.#lege(platz, -n);
      this.bilanz.raus += n;
    }
    return n;
  }

  einlagern(platz, menge) {
    const n = Math.min(this.eigener(platz) ? this.frei(platz) : 0, Math.floor(zahl(menge, 0, 1e6, 0)));
    if (n > 0) {
      this.#lege(platz, n);
      this.bilanz.rein += n;
    }
    return n;
  }

  vorrat(ort) { return (ANKUNFTSORTE.includes(ort) ? this.wartend : this.bestand).get(ort) ?? 0; }

  frei(ort) {
    if (ANKUNFTSORTE.includes(ort)) return Infinity;
    return Math.max(0, this.kapazitaet(ort) - this.vorrat(ort));
  }

  name(ort) {
    if (Object.hasOwn(this.netz.orte, ort)) return this.netz.orte[ort].name ?? ort;
    const platz = this.#punkt(ort);
    const viertel = platz && this.netz.viertel.find((v) => v.id === platz.viertel);
    const art = { lager: 'Lager', hotel: 'Hotel', laden: 'Laden', landebahn: 'Landebahn' }[this.imp.bauten?.get(ort)?.art] ?? 'Bauplatz';
    return viertel && art !== 'Landebahn' ? `${art} ${viertel.name}` : art;
  }

  // Polizeiruf nach Lärm: bis zu `anzahl` Wagen fahren mit Blaulicht hin und suchen etwa 20 s die Gegend ab.
  einsatz(x, y, anzahl = 1, verzoegerung = 10) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 0;
    const n = Math.round(zahl(anzahl, 1, 3, 1));
    const freie = Math.min(n, this.#freieStreifen({ x, y }).length);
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
    for (const f of [...this.fahrzeuge.values()]) {
      if (!this.fahrzeuge.has(f.id)) continue;
      if (staatlich(f)) this.#streifeTakt(f, dt);
      else if (FAHRZEUGE[f.art]) this.#lasterTakt(f, dt);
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
      if (menge > 0) {
        this.bilanz.verloren += menge;
        this.imp.melden(`Das Gebäude gehört dir nicht mehr: ${menge} Ware ist weg.`, 'schlecht');
      }
    }
    this.#produktion(dt);
    this.#landebahnWarnung();
    for (const plan of this.fahrplaene) this.#fahrplanTakt(plan, dt);
    this.reihe = (this.reihe + 1) % 4;    // die Suche nach der Straßenart ist teuer, deshalb reihum
    for (const f of this.fahrzeuge.values()) if (!f.strasse || f.nr % 4 === this.reihe) f.strasse = this.#strasse({ x: f.mx, y: f.my })?.art;
    this.#sperrenTakt();
    this.#sichtung();
    this.#verkehr(false);
    this.#launen();
    this.#einsatzTakt(dt);
    if (!this.durchsuchung && this.zeit >= this.durchsuchungAb) {
      for (const [platz, v] of this.verdacht) if (v >= DURCHSUCHUNG_AB) { this.#durchsuchungBeginnen(platz); break; }
    }
    for (const f of [...this.fahrzeuge.values()]) {
      if (!FAHRZEUGE[f.art]) continue;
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
      bau.produktionRest = zahl(bau.produktionRest, 0, 10, 0) + dt * leute * (0.7 + 0.3 * zahl(bau.stufe, 1, 3, 1)) / 8;
      const fertig = Math.min(this.frei(platz), Math.floor(bau.produktionRest));
      bau.produktionRest -= fertig;
      if (fertig) {
        this.#lege(platz, fertig);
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
      if (innen(a) === innen(b)) continue;
      moegliche.push({ x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2), viertel: id, richtung: Math.abs(a.x - b.x) > Math.abs(a.y - b.y) ? 'waagrecht' : 'senkrecht' });
    }
    const start = this.hauptknoten.find((k) => this.#viertel(k) !== id);
    const ziele = this.netz.bauplaetze.filter((b) => b.viertel === id);
    const gewaehlt = [];
    while (moegliche.length && gewaehlt.length < 2) {
      const s = moegliche.splice(Math.floor(this.imp.zufall() * moegliche.length) % moegliche.length, 1)[0];
      if (gewaehlt.some((g) => abstand(g, s) < 300)) continue;
      const zonen = [...gewaehlt, s].map((g) => ({ x: g.x, y: g.y, radius: 60 }));
      if (ziele.every((z) => abstand(strassenpunkt(KARTE, z.x, z.y), s) > 100 && this.#weg(start, z, [], zonen).length)) gewaehlt.push(s);
    }
    return gewaehlt;
  }

  // Gekaufte Gefälligkeit einlösen: gilt für genau einen Vorfall.
  #dienst(art, f, viertel) {
    const spitzel = this.imp.spitzel;
    const d = liste(spitzel?.dienste).find((e) => e?.art === art && e.rest > 0 && (!e.ziel || e.ziel === f.id || e.ziel === viertel || e.ziel === f.ziel));
    if (!d) return false;
    if (spitzel.dienstVerbraucht) spitzel.dienstVerbraucht(d);
    else d.rest = 0;
    return true;
  }

  // ---------- Fahren ----------

  #punkt(ort) {
    if (typeof ort !== 'string') return null;
    if (Object.hasOwn(this.netz.orte, ort)) return this.netz.orte[ort];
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

  #neu(art, punkt, mehr = {}) {
    const f = {
      id: `f${this.naechsteId++}`, art, x: punkt.x, y: punkt.y, richtung: 'rechts', besitzer: null, ladung: 0, route: [], ziel: null,
      zustand: 'wartet', warnung: null, gefahr: null, wache: null, risiko: 0, auftrag: null, jagt: null,
      mx: punkt.x, my: punkt.y, hx: 1, hy: 0, zx: 1, zy: 0, spur: 0, tempo: 0, stau: 0, frei: 0, timer: 0, ...mehr,
    };
    f.nr = this.naechsteId;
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
    let soll = tempo * (STRASSENTEMPO[f.strasse] ?? 1) * (1 + 0.12 * (this.strassen.get(f.viertel) ?? 0));
    if (!frei) soll = this.#ruecksicht(f, soll, dt);
    f.tempo = soll < f.tempo ? Math.max(soll, f.tempo - 320 * dt) : Math.min(soll, f.tempo + 130 * dt);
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
    for (const o of this.fahrzeuge.values()) {
      if (o === f || o.spur > 14) continue;
      const dx = o.x - f.x;
      const dy = o.y - f.y;
      if (dx > 130 || dx < -130 || dy > 130 || dy < -130) continue;
      const voraus = dx * f.zx + dy * f.zy;
      const seite = Math.abs(dx * f.zy - dy * f.zx);
      if (voraus <= 0) continue;
      const gleich = f.zx * o.zx + f.zy * o.zy;
      if (gleich > 0.5) {
        if (seite < 26 && voraus < LAENGE + 45) ergebnis = Math.min(ergebnis, voraus < LAENGE ? 0 : o.tempo);
      } else if (gleich > -0.5 && voraus < 95 && seite < 60) {
        const entgegen = -(dx * o.zx + dy * o.zy);
        if (seite < 24 || (entgegen > 0 && o.nr < f.nr)) ergebnis = 0;
      }
    }
    for (const o of [this.imp.fahren?.auto, this.imp.ich]) {
      if (!Number.isFinite(o?.x) || !inStadt(o)) continue;
      const dx = o.x - f.x;
      const dy = o.y - f.y;
      const voraus = dx * f.zx + dy * f.zy;
      if (voraus > 0 && voraus < 85 && Math.abs(dx * f.zy - dy * f.zx) < 26) ergebnis = 0;
    }
    f.stau = ergebnis < 5 ? f.stau + dt : 0;
    if (f.stau > 4) {           // Verklemmung an der Kreuzung lösen
      f.stau = 0;
      f.frei = 1.5;
    }
    return ergebnis;
  }

  #roteAmpel(f) {
    for (const a of this.netz.ampeln ?? []) {
      const dx = a.x - f.mx;
      const dy = a.y - f.my;
      if (dx > 170 || dx < -170 || dy > 170 || dy < -170) continue;
      const voraus = dx * f.zx + dy * f.zy;
      if (voraus < 118 || voraus > 160 || Math.abs(dx * f.zy - dy * f.zx) > 70) continue;
      const phase = ampelPhase(a, this.imp.zeit ?? this.zeit);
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
    f.x = f.mx - f.hy * f.spur;
    f.y = f.my + f.hx * f.spur;
    f.richtung = Math.abs(f.zx) >= Math.abs(f.zy) ? (f.zx >= 0 ? 'rechts' : 'links') : f.zy >= 0 ? 'unten' : 'oben';
    if (this.langsam === 0 || !f.viertel) f.viertel = this.#viertel(f);
    const wache = f.wache && this.imp.figuren.get(f.wache);
    if (wache) {
      wache.x = f.x;
      wache.y = f.y;
    }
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
      const tempo = FAHRZEUGE[f.art].tempo * (f.zustand === 'flucht' ? 1.35 : 1);
      if (this.#fahre(f, tempo, dt, { frei: f.zustand === 'flucht' })) this.#angekommen(f);
    } else if (f.zustand === 'laedt') {
      f.timer -= dt;
      if (f.timer <= 0) this.#umgeladen(f);
    } else if (f.zustand === 'wartet' && f.grund === 'voll') {
      f.timer -= dt;
      if (f.timer <= 0) {
        f.timer = 2;
        const ziel = this.#zielMitPlatz(f.auftrag);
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
      if (this.#dienst('durchfahrt', f, neu.viertel)) {
        f.durch = neu;
        f.durchBis = this.zeit + 60;
        this.imp.melden('An der Sperre winkt dich jemand durch. Gut investiertes Geld.', 'gut');
        return;
      }
      Object.assign(f, { sperre: neu, gefahr: 'kontrolle', warnung: 5 });
      this.imp.melden(`Dein Fahrer: Straßensperre voraus! (${FAHRZEUGE[f.art].name}, ${f.ladung} Ware)`, 'schlecht');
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
    if (f.auftrag) this.#beladen(f);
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
      const menge = this.#istQuelle(a.von) ? Math.min(this.vorrat(a.von), FAHRZEUGE[f.art].platz - f.ladung, a.menge) : 0;
      if (menge > 0) {
        this.#lege(a.von, -menge);
        f.ladung += menge;
      }
      if (!f.ladung) {
        if (!a.plan) this.imp.melden(`${this.name(a.von)}: nichts mehr da zum Laden.`, 'info');
        return this.#frei(f);
      }
      a.phase = 'bringen';
      if (!this.#schicken(f, a.nach, a.ueber)) this.#frei(f);
      return undefined;
    }
    const menge = Math.min(f.ladung, this.frei(a.nach));
    if (menge > 0) {
      this.#lege(a.nach, menge);
      f.ladung -= menge;
      if (!ANKUNFTSORTE.includes(a.nach)) {
        this.bilanz.geliefert += menge;
        this.imp.zaehlen('geliefert', menge);
        this.#fahrtVerdacht(f, a.nach, menge);
      }
    }
    if (!f.ladung) return this.#frei(f);
    if (f.grund !== 'voll') this.imp.melden(this.eigener(a.nach) ? `${this.name(a.nach)} ist voll, dein Laster wartet davor.` : 'Das Ziel gehört dir nicht mehr, dein Laster wartet.', 'schlecht');
    f.zustand = 'wartet';
    f.timer = 2;
    f.grund = 'voll';
    return undefined;
  }

  #frei(f) {
    f.auftrag = null;
    f.ziel = null;
    f.grund = null;
    f.route = [];
    f.zustand = 'wartet';
  }

  #zielMitPlatz(a) {
    if (!a) return null;
    if (this.frei(a.nach) >= 1) return a.nach;
    const plan = this.fahrplaene.find((p) => p.id === a.plan);
    return plan?.nach.find((n) => this.frei(n) >= 1) ?? null;
  }

  #schicken(f, ort, ueber = [], meiden = []) {
    const p = this.#punkt(ort);
    if (!p || !this.#planen(f, p, ueber, meiden)) return false;
    if (f.auftrag?.phase === 'bringen') f.auftrag.nach = ort;
    f.ziel = ort;
    f.grund = null;
    if (f.zustand !== 'flucht') f.zustand = 'faehrt';
    return true;
  }

  #fahrtVerdacht(f, platz, menge) {
    const art = FAHRZEUGE[f.art];
    const kurzHintereinander = this.haeufung.get(platz) ?? 0;
    this.#verdaechtig(platz, (4 + 6 * kurzHintereinander) * (0.5 + 0.5 * menge / art.platz) * art.spuren);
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

  #lege(ort, menge) {
    const topf = ANKUNFTSORTE.includes(ort) ? this.wartend : this.bestand;
    topf.set(ort, (topf.get(ort) ?? 0) + menge);
  }

  #verliere(f, anteil = 1) {
    const weg = Math.min(f.ladung, Math.ceil(f.ladung * anteil));
    f.ladung -= weg;
    this.bilanz.verloren += weg;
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
    if (this.vorrat(plan.von) < 1) return;
    const ziele = plan.nach.filter((n) => this.frei(n) >= 10);
    if (!ziele.length) return;
    let bester = null;
    const start = this.#punkt(plan.von);
    for (const f of this.fahrzeuge.values()) {
      if (!FAHRZEUGE[f.art] || f.zustand !== 'wartet' || f.auftrag || f.ladung) continue;
      if (!bester || abstand(f, start) < abstand(bester, start)) bester = f;
    }
    if (!bester) return;
    const nach = plan.verteilt ? ziele[plan.zaehler % ziele.length] : ziele[0];
    const ueber = plan.verteilt && plan.zaehler % 2 ? this.#umweg(plan.von, nach) : [];
    plan.zaehler = (plan.zaehler + 1) % 1e6;
    if (this.#auftragGeben(bester, plan.von, nach, 1e6, ueber, plan.id)) plan.rest = plan.abstand;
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

  #auftragGeben(f, von, nach, menge, ueber = [], plan = null) {
    f.auftrag = { von, nach, menge, phase: 'holen', ueber, plan };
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
    } else if (this.#fahre(s, TEMPO[s.art] * (s.blaulicht ? 1.6 : s.eile ? 1.3 : 1), dt, { luecke: s.ziel ? 140 : 0, frei: s.blaulicht })) {
      if (s.einsatz) this.#amEinsatzort(s);
      else if (s.ziel) {
        s.zustand = 'wartet';
        s.timer = s.eile ? 200 : 12 + this.imp.zufall() * 8;
      } else this.#streifenziel(s);
    }
  }

  // Feste Runde über vier Kreuzungen, damit man sie lesen kann. Auffällige Gebäude locken die Streife weg,
  // heiße Viertel bekommen mehr Runden ab, das Militär bleibt in seinem Viertel.
  #streifenziel(s) {
    s.zustand = 'faehrt';
    s.ziel = null;
    if (s.art === 'streife') {
      const kandidaten = [...this.verdacht].filter(([p, v]) => v > 30 && p !== s.zuletzt && ![...this.fahrzeuge.values()].some((o) => o !== s && o.art === 'streife' && o.ziel === p));
      kandidaten.sort((a, b) => b[1] - a[1]);
      if (kandidaten.length && this.imp.zufall() < kandidaten[0][1] / 100) {
        const platz = kandidaten[0][0];
        if (this.#planen(s, this.#punkt(platz))) {
          s.ziel = platz;
          s.zuletzt = platz;
          return;
        }
      }
      s.zuletzt = null;
    }
    if (!s.runde?.length || s.schritt >= 12) {
      s.schritt = 0;
      const revier = s.art === 'militaer' ? this.viertelknoten.get(s.revier) : null;
      s.runde = Array.from({ length: 4 }, () => (revier ? this.#eins(revier) : this.#knotenNachHitze()));
    }
    if (!this.#planen(s, s.runde[s.schritt++ % s.runde.length])) {
      s.zustand = 'wartet';
      s.timer = 2;
    }
  }

  #knotenNachHitze() {
    let bester = this.#eins(this.hauptknoten);
    if (!this.imp.hitze?.size) return bester;
    for (let i = 0; i < 2; i++) {
      const k = this.#eins(this.hauptknoten);
      if (this.#hitze(this.#viertel(k)) > this.#hitze(this.#viertel(bester)) + 10) bester = k;
    }
    return bester;
  }

  #umsehen(s) {
    if (s.eile || (s.blaulicht && s.zustand === 'faehrt')) return;
    for (const f of this.fahrzeuge.values()) {
      if (!FAHRZEUGE[f.art] || !f.ladung || abstand(s, f) > SICHT) continue;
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
      this.imp.melden(`Dein Fahrer: ${s.art === 'streife' ? 'Eine Streife will' : 'Das Militär will'} uns anhalten! (${FAHRZEUGE[f.art].name}, ${f.ladung} Ware)`, 'schlecht');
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
    const art = FAHRZEUGE[f.art];
    if (!f.ladung || this.imp.zufall() >= Math.min(0.97, art.fund + gruendlicher)) {
      this.#entkommen(f, f.ladung ? `Kontrolle bestanden: Im ${art.name} hat niemand etwas gefunden.` : 'Kontrolle bestanden: Der Laster war leer.');
      return;
    }
    const weg = this.#verliere(f);
    const strafe = 300 + weg * 12;
    this.bilanz.erwischt++;
    this.imp.fahndungPlus(4, 'Ware im Laster');
    if (this.#kosten(strafe)) this.imp.melden(`Erwischt! ${weg} Ware beschlagnahmt, ${dollar(strafe)} Strafe.`, 'schlecht');
    else {
      this.imp.fahndungPlus(4, 'Strafe nicht bezahlt');
      this.imp.melden(`Erwischt! ${weg} Ware beschlagnahmt. Die Strafe kannst du nicht zahlen, das merken sie sich.`, 'schlecht');
    }
    this.#entkommen(f);
    this.#frei(f);
  }

  #gefasst(f) {
    const weg = this.#verliere(f);
    this.bilanz.erwischt++;
    this.imp.fahndungPlus(6, 'Verfolgungsjagd');
    this.imp.melden(`Verfolgung verloren: ${FAHRZEUGE[f.art].name} und ${weg} Ware sind weg.`, 'schlecht');
    if (f.wache) this.#aussteigen(f);
    this.fahrzeuge.delete(f.id);
  }

  // Gefahr vorbei, wie auch immer: der Laster macht da weiter, wo er war.
  #entkommen(f, text) {
    if (text) this.imp.melden(text, 'gut');
    f.gefahr = null;
    f.warnung = null;
    f.ruheBis = this.zeit + 20;
    if (f.sperre) {
      f.durch = f.sperre;
      f.durchBis = f.zustand === 'kontrolle' || abstand(f, f.sperre) < 360 ? this.zeit + 40 : 0;
      f.sperre = null;
    }
    if (f.zustand === 'kontrolle') f.zustand = f.zustandDanach ?? 'wartet';
    if (f.zustand !== 'flucht') return;
    f.zustand = 'faehrt';
    if (!f.ladung && f.auftrag?.phase === 'bringen') this.#frei(f);
    else if (!f.auftrag || !this.#schicken(f, f.auftrag.phase === 'holen' ? f.auftrag.von : f.auftrag.nach)) this.#frei(f);
  }

  #abziehen(s) {
    Object.assign(s, { jagt: null, phase: null, zustand: 'wartet', ziel: null, timer: 2 });
  }

  #kosten(betrag, art = 'beides') {
    if (!this.imp.zahlen(betrag, art)) return false;
    this.bilanz.kosten += betrag;
    return true;
  }

  #freieStreifen(p) {
    return [...this.fahrzeuge.values()].filter((s) => s.art === 'streife' && !s.jagt && !s.gesteuert && !s.eile && !s.einsatz && s.zustand !== 'kontrolle')
      .sort((a, b) => abstand(a, p) - abstand(b, p));
  }

  // ---------- Einsätze nach Lärm ----------

  #einsatzTakt(dt) {
    for (const e of this.einsaetze) {
      e.alter += dt;
      e.rest -= dt;
      if (e.rest > 0 || e.los >= e.anzahl) continue;
      const s = this.#freieStreifen(e)[0];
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
    const streife = this.#freieStreifen(p)[0];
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
      const weg = Math.ceil(vorrat * BESCHLAGNAHMT[this.#stufe(bau)]);
      this.#lege(d.platz, -weg);
      this.bilanz.verloren += weg;
      this.bilanz.erwischt++;
      this.verdacht.set(d.platz, 30);
      const strafe = 1000 + weg * 10;
      const bezahlt = this.#kosten(strafe);
      this.imp.fahndungPlus(bezahlt ? 6 : 11, 'Durchsuchung');
      this.imp.melden(`Durchsuchung: ${weg} Ware beschlagnahmt${bezahlt ? `, ${dollar(strafe)} Strafe` : ', und die Strafe bleibst du schuldig'}.`, 'schlecht');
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

  // ---------- Überfälle ----------

  #ueberfallPruefen(f) {
    if (f.viertel === f.geprueft) return;
    f.geprueft = f.viertel;
    if (f.ladung < 10 || f.zustand !== 'faehrt' || f.gefahr || this.zeit < this.ueberfallAb) return;
    const bande = this.imp.gebiete?.get(f.viertel)?.besitzer;
    if (typeof bande !== 'string' || !Object.hasOwn(RIVALEN, bande)) return;
    if (this.imp.zufall() > (0.1 + 0.15 * f.ladung / 100) * (bande === 'docks' ? 2 : 1)) return;
    const start = this.verkehrsknoten.filter((k) => abstand(k, f) > 380 && abstand(k, f) < 900);
    if (!start.length) return;
    this.ueberfallAb = this.zeit + 120;
    this.#neu('auto', this.#eins(start), { besitzer: bande, zustand: 'faehrt', jagt: f.id, planen: 0, dauer: 0, dran: 0 });
    f.gefahr = 'ueberfall';
    f.warnung = 5;
    this.imp.melden(`${RIVALEN[bande]} es auf deinen ${FAHRZEUGE[f.art].name} abgesehen!`, 'schlecht');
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
      this.#entkommen(f, polizeiNah ? 'Eine Streife in der Nähe: Die Räuber drehen ab.' : f.ladung ? 'Die Räuber geben auf.' : null);
      wegfahren();
      return;
    }
    this.#folgen(r, f, 162, dt, 60);
    r.dran = f.warnung === null && abstand(r, f) < 85 ? r.dran + dt : 0;
    if (r.dran < 0.8) return;
    const wache = f.wache && this.imp.figuren.get(f.wache);
    const waffe = { messer: 0.1, pistole: 0.25, mp: 0.4 }[wache?.waffe] ?? 0;
    if (wache && this.imp.zufall() < 0.3 + waffe + 0.07 * zahl(wache.werte?.kampf, 1, 5, 1)) {
      this.imp.melden(`${wache.name ?? 'Deine Wache'} hat die Räuber vertrieben.`, 'gut');
    } else {
      this.bilanz.ueberfaelle++;
      this.imp.melden(`Überfall! ${this.#verliere(f, 0.6)} Ware geraubt.`, 'schlecht');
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
    if (f.zustand === 'wartet') {
      f.timer -= dt;
      if (f.timer <= 0) f.zustand = 'faehrt';
      return;
    }
    if (f.route.length && !this.#fahre(f, TEMPO[f.art], dt)) return;
    let ziele = this.verkehrsknoten;
    if (f.art === 'bus') {
      const viertel = [...this.strassen].filter(([, stufe]) => stufe >= 2).map(([id]) => id);
      ziele = viertel.length ? this.viertelknoten.get(this.#eins(viertel)) : ziele;
      f.zustand = 'wartet';
      f.timer = 3;
    }
    this.#planen(f, this.#eins(ziele));
  }

  #verkehr(anfang) {
    const anzahl = { eigene: 0, streife: 0, militaer: 0, bus: 0, auto: 0 };
    for (const f of this.fahrzeuge.values()) anzahl[FAHRZEUGE[f.art] ? 'eigene' : f.art]++;
    let heiss = 0;
    const besetzt = [];
    let busse = 0;
    for (const [id, stufe] of this.strassen) {
      const macht = this.#einsatzstufe(id);
      if (macht >= 1 || this.#hitze(id) > 40) heiss++;
      if (macht >= 4) besetzt.push(id);
      if (stufe >= 2 && busse < 2) busse++;
    }
    const soll = { streife: 3 + (this.imp.konto.fahndung > 50 ? 1 : 0) + Math.min(2, heiss), militaer: Math.min(4, besetzt.length * 2), bus: busse };
    soll.auto = klemme(MAX_FAHRZEUGE - anzahl.eigene - soll.streife - soll.militaer - busse, 0, 6);
    if (anzahl.bus < soll.bus) this.#auftauchen('bus', anfang);
    if (anzahl.auto < soll.auto) for (let i = anfang ? anzahl.auto : soll.auto - 1; i < soll.auto; i++) this.#auftauchen('auto', anfang);
    for (let i = anzahl.streife; i < soll.streife; i++) {
      this.#neu('streife', this.#strasse(this.netz.orte.polizei), { besitzer: 'polizei', timer: anfang ? i * 5 : 0, schritt: 0 });
      if (!anfang) break;
    }
    const truppe = [...this.fahrzeuge.values()].filter((f) => f.art === 'militaer');
    truppe.forEach((f, i) => { if (besetzt.length && !besetzt.includes(f.revier)) Object.assign(f, { revier: besetzt[i % besetzt.length], runde: null }); });
    if (truppe.length < soll.militaer) {
      const revier = besetzt.reduce((a, b) => (truppe.filter((f) => f.revier === b).length < truppe.filter((f) => f.revier === a).length ? b : a));
      this.#neu('militaer', this.#strasse(this.netz.orte.kaserne), { besitzer: 'militaer', timer: 0, schritt: 0, revier });
    }
    if (anfang) return;
    // Überzählige verschwinden nur dort, wo der Spieler nicht hinsieht.
    for (const f of this.fahrzeuge.values()) {
      if (FAHRZEUGE[f.art] || anzahl[f.art] <= soll[f.art]) continue;
      if (f.jagt || f.eile || f.einsatz || f.gesteuert || (this.imp.ich && abstand(f, this.imp.ich) < 900)) continue;
      this.fahrzeuge.delete(f.id);
      return;
    }
  }

  #auftauchen(art, ueberall) {
    const frei = this.verkehrsknoten.filter((k) => {
      if (!ueberall && this.imp.ich && abstand(k, this.imp.ich) < 900) return false;
      for (const f of this.fahrzeuge.values()) if (Math.hypot(f.mx - k.x, f.my - k.y) < 200) return false;
      return true;
    });
    if (frei.length) this.#neu(art, this.#eins(frei), { zustand: 'faehrt' });
  }

  #eins(l) { return l[Math.min(l.length - 1, Math.floor(this.imp.zufall() * l.length))]; }
  #strasse(p) { return strassenpunkt(KARTE, p.x, p.y); }

  #lagerIds() {
    const ids = [];
    for (const [id, bau] of this.imp.bauten ?? []) if (this.eigener(id) && bau.art !== 'landebahn') ids.push(id);
    return ids;
  }

  #jaeger(f) {
    for (const o of this.fahrzeuge.values()) if (o.jagt === f.id) return o;
    return null;
  }

  #eigene() { return [...this.fahrzeuge.values()].filter((f) => FAHRZEUGE[f.art]); }
  // Holen und Abladen geht an Ankunftsorten und in eigenen Gebäuden.
  #istQuelle(ort) { return ANKUNFTSORTE.includes(ort) || !!this.eigener(ort); }

  // ---------- Befehle ----------

  befehl(typ, daten) {
    if (typeof typ !== 'string' || !Object.hasOwn(BEFEHLE, typ)) return null;
    return this[BEFEHLE[typ]](objekt(daten));
  }

  #laster(id) {
    const f = typeof id === 'string' ? this.fahrzeuge.get(id) : null;
    return f && FAHRZEUGE[f.art] ? f : null;
  }

  #punkte(l, mitRadius) {
    return liste(l).slice(0, 6).map((p) => {
      const ort = this.#punkt(p) ?? objekt(p);
      if (!Number.isFinite(ort.x) || !Number.isFinite(ort.y)) return null;
      return mitRadius ? { x: ort.x, y: ort.y, radius: zahl(ort.radius, 20, 600, SICHT) } : { x: ort.x, y: ort.y };
    }).filter(Boolean);
  }

  _lasterKaufen({ stufe }) {
    const art = Object.keys(FAHRZEUGE).find((a) => FAHRZEUGE[a].stufe === stufe);
    if (!art) return nein('Diesen Wagen gibt es nicht.');
    const heimat = this.#lagerIds()[0];
    if (!heimat) return nein('Kauf zuerst ein Lager, sonst weiß der Laster nicht, wohin.');
    if (this.#eigene().length >= this.maxLaster()) return nein(`Mehr als ${this.maxLaster()} Laster schaffen die Straßen nicht. Bau sie aus.`);
    const d = FAHRZEUGE[art];
    if (!this.imp.zahlen(d.preis, 'bank')) return nein(`Dafür brauchst du ${dollar(d.preis)} auf der Bank.`);
    // kommt vom Autohaus und rollt auf den Parkplatz vor dem Lager
    const f = this.#neu(art, this.#strasse(this.netz.orte.autohaus ?? this.#punkt(heimat)), { besitzer: 'ich' });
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

  _fahren({ fahrzeug, von, nach, ladung }) {
    const f = this.#laster(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (f.gefahr || f.zustand === 'laedt') return nein('Das geht gerade nicht.');
    if (!this.#istQuelle(nach)) return nein('Dort kann man nichts abladen.');
    if (f.ladung || von === undefined || von === null) {
      f.auftrag = { von: this.#istQuelle(von) ? von : nach, nach, menge: 0, phase: 'bringen', ueber: [], plan: null };
      if (this.#schicken(f, nach)) return ja(`Unterwegs: ${this.name(nach)}.`);
      this.#frei(f);
      return nein('Dorthin führt keine Straße.');
    }
    if (!this.#istQuelle(von) || von === nach) return nein('Von dort kann man nichts holen.');
    const menge = Math.floor(zahl(ladung, 1, 1e6, 1e6));
    return this.#auftragGeben(f, von, nach, menge) ? ja(`Holt Ware: ${this.name(von)}, dann ${this.name(nach)}.`) : nein('Dorthin führt keine Straße.');
  }

  _umleiten({ fahrzeug, nach, ueber, meiden }) {
    const f = this.#laster(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (!f.auftrag) return nein('Der Laster hat gerade kein Ziel.');
    if (f.zustand === 'kontrolle' || f.zustand === 'laedt') return nein('Das geht gerade nicht.');
    nach = nach ?? null;
    if (nach !== null && !this.#istQuelle(nach)) return nein('Dort kann man nichts abladen.');
    const holt = f.auftrag.phase === 'holen';
    // meiden: true heißt: um alles herum, was man gerade an Streifen und Sperren kennt
    const punkte = meiden === true ? this.#bekannteGefahren() : this.#punkte(meiden, true);
    const ort = holt ? f.auftrag.von : nach ?? f.auftrag.nach;
    if (!this.#schicken(f, ort, this.#punkte(ueber, false), punkte)) return nein(punkte.length ? 'Kein Weg führt daran vorbei.' : 'Dorthin führt keine Straße.');
    if (holt && nach) f.auftrag.nach = nach;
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
    const f = this.#laster(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (f.zustand !== 'faehrt') return nein('Der Laster fährt gerade nicht.');
    f.zustand = 'wartet';
    f.grund = 'befehl';
    return ja('Der Laster hält am Straßenrand.');
  }

  _weiterfahren({ fahrzeug }) {
    const f = this.#laster(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (f.zustand !== 'wartet' || !f.auftrag) return nein('Der Laster hat kein Ziel.');
    if (f.grund === 'voll') return nein('Das Ziel ist voll. Wähl ein anderes.');
    f.zustand = 'faehrt';
    f.grund = null;
    return ja('Der Laster fährt weiter.');
  }

  _abwerfen({ fahrzeug }) {
    const f = this.#laster(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (!f.ladung) return nein('Der Laster ist leer.');
    if (f.zustand === 'kontrolle') return nein('Zu spät, die Polizei sieht zu.');
    const weg = this.#verliere(f);
    if (f.gefahr === 'ueberfall') this.#entkommen(f);
    if (f.zustand !== 'flucht') this.#frei(f);
    return ja(`${weg} Ware abgeworfen.`);
  }

  _fliehen({ fahrzeug }) {
    const f = this.#laster(fahrzeug);
    if (!f) return nein('Diesen Laster gibt es nicht.');
    if (!f.gefahr) return nein('Niemand ist hinter dem Laster her.');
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
    const ziel = f.auftrag && this.#punkt(f.auftrag.phase === 'holen' ? f.auftrag.von : f.auftrag.nach);
    const meiden = [verfolger, f.sperre].filter(Boolean).map((p) => ({ x: p.x, y: p.y, radius: 220 }));
    // weg vom Verfolger, wenn das Netz es hergibt
    if (!(ziel && this.#planen(f, ziel, [], meiden))) this.#planen(f, this.#eins(this.hauptknoten), [], []);
    return ja('Vollgas!');
  }

  _schmieren({ fahrzeug, platz }) {
    if (platz !== undefined && platz !== null) return this.#razziaSchmieren(platz);
    const f = this.#laster(fahrzeug);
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

  _fahrplan({ von, nach, abstand: alle, verteilt }) {
    const ziele = [...new Set(typeof nach === 'string' ? [nach] : liste(nach))].filter((n) => this.eigener(n) && n !== von).slice(0, 8);
    if (!this.#istQuelle(von) || !ziele.length) return nein('Der Fahrplan braucht einen Start und ein eigenes Lager als Ziel.');
    if (this.fahrplaene.length >= MAX_FAHRPLAENE) return nein('Mehr Fahrpläne kann sich niemand merken.');
    const plan = { id: `p${this.naechsteId++}`, von, nach: ziele, abstand: Math.round(zahl(alle, 20, 600, 60)), verteilt: verteilt === true, aktiv: true, rest: 0, zaehler: 0 };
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
    const p = this.#punkt(platz);
    const ich = this.imp.ich;
    return !!p && !!ich && inStadt(ich) && abstand(p, ich) < HANDNAH;
  }

  _lagerHolen({ platz, menge }) {
    if (!this.#istQuelle(platz)) return nein('Das ist nicht dein Lager.');
    if (!this.#nah(platz)) return nein('Dafür musst du hingehen.');
    const konto = this.imp.konto;
    const n = Math.floor(Math.min(this.vorrat(platz), zahl(menge, 0, 1e6, 1e6), Math.max(0, zahl(this.imp.maxWare, 0, 1e6, 1e6) - konto.ware)));
    if (n < 1) return nein(this.vorrat(platz) ? 'Mehr kannst du nicht tragen.' : 'Hier liegt nichts.');
    this.#lege(platz, -n);
    this.bilanz.raus += n;
    konto.ware += n;
    return ja(`${n} Ware mitgenommen.`);
  }

  _lagerBringen({ platz, menge }) {
    if (!this.eigener(platz)) return nein('Das ist nicht dein Lager.');
    if (!this.#nah(platz)) return nein('Dafür musst du hingehen.');
    const n = this.einlagern(platz, Math.min(this.imp.konto.ware, zahl(menge, 0, 1e6, 1e6)));
    if (n < 1) return nein(this.imp.konto.ware >= 1 ? 'Hier ist kein Platz mehr.' : 'Du hast keine Ware dabei.');
    this.imp.konto.ware -= n;
    this.imp.zaehlen('lager', n);
    return ja(`${n} Ware eingelagert.`);
  }

  // ---------- Angebote für die Oberfläche ----------

  moeglich(id) {
    if (typeof id !== 'string') return [];
    const f = this.#laster(id);
    if (f) return this.#moeglichLaster(f);
    if (this.strassen.has(id)) {
      const preis = this.strassenpreis(id);
      return preis ? [this.#angebot('strasseAusbauen', { viertel: id }, `Straßen ausbauen (Stufe ${this.strassen.get(id) + 1})`, preis)] : [];
    }
    if (ANKUNFTSORTE.includes(id)) {
      const n = this.vorrat(id);
      return n ? [{ befehl: 'lagerHolen', daten: { platz: id, menge: n }, text: `${n} Ware mitnehmen`, gesperrt: this.#nah(id) ? undefined : 'Dafür musst du hingehen' }] : [];
    }
    return this.eigener(id) ? this.#moeglichLager(id) : [];
  }

  #angebot(befehl, daten, text, preis) {
    return { befehl, daten, text, preis, zahlart: 'bank', gesperrt: this.imp.konto.bank >= preis ? undefined : 'Nicht genug auf der Bank' };
  }

  #moeglichLaster(f) {
    const wahl = [];
    const dazu = (befehl, text, mehr, extra) => wahl.push({ befehl, daten: { fahrzeug: f.id, ...mehr }, text, ...extra });
    if (f.gefahr && f.zustand !== 'flucht') {
      dazu('fliehen', 'Vollgas geben');
      dazu('schmieren', f.gefahr === 'kontrolle' ? 'Beamte bezahlen' : 'Wegzoll zahlen', {}, { preis: this.schmiergeld(f), zahlart: 'bar' });
    }
    if (f.auftrag && ['faehrt', 'wartet', 'flucht'].includes(f.zustand)) {
      dazu('umleiten', 'Bekannte Streifen und Sperren umfahren', { meiden: true });
      for (const platz of this.#lagerIds()) if (platz !== f.auftrag.nach) dazu('umleiten', `Umleiten: ${this.name(platz)}`, { nach: platz });
      if (f.auftrag.phase === 'bringen' && f.auftrag.von !== f.auftrag.nach) dazu('umleiten', 'Umkehren', { nach: f.auftrag.von });
    }
    if (f.zustand === 'faehrt') dazu('anhalten', 'Anhalten und warten');
    if (f.zustand === 'wartet' && f.auftrag && f.grund !== 'voll') dazu('weiterfahren', 'Weiterfahren');
    if (f.ladung && f.zustand !== 'kontrolle') dazu('abwerfen', `${f.ladung} Ware abwerfen`);
    if (f.zustand === 'wartet' && !f.auftrag && !f.gefahr) {
      for (const platz of this.#lagerIds()) {
        if (f.ladung) dazu('fahren', `Abladen: ${this.name(platz)}`, { nach: platz });
        else for (const von of [...ANKUNFTSORTE, 'b_flug']) if (this.vorrat(von)) dazu('fahren', `${this.name(von)} -> ${this.name(platz)}`, { von, nach: platz });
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

  #moeglichLager(platz) {
    const bau = this.eigener(platz);
    const wahl = [];
    const gesperrt = this.#nah(platz) ? undefined : 'Dafür musst du hingehen';
    const vorrat = this.vorrat(platz);
    if (this.durchsuchung?.platz === platz && this.durchsuchung.phase === 'laeuft') wahl.push({ befehl: 'schmieren', daten: { platz }, text: 'Die Beamten an der Tür bezahlen', preis: this.#durchsuchungPreis(platz), zahlart: 'bar' });
    if (vorrat) wahl.push({ befehl: 'lagerHolen', daten: { platz, menge: vorrat }, text: `Ware mitnehmen (${vorrat} da)`, gesperrt });
    if (this.imp.konto.ware >= 1 && this.frei(platz)) wahl.push({ befehl: 'lagerBringen', daten: { platz, menge: this.imp.konto.ware }, text: 'Ware einlagern', gesperrt });
    if (['lager', 'hotel'].includes(bau.art)) {
      const an = !bau.produktion;
      wahl.push({ befehl: 'produzieren', daten: { platz, an }, text: an ? 'Produktion starten (fällt auf)' : 'Produktion anhalten' });
    }
    if (bau.art === 'landebahn') return wahl;
    const voll = this.#eigene().length >= this.maxLaster();
    for (const d of Object.values(FAHRZEUGE)) {
      const angebot = this.#angebot('lasterKaufen', { stufe: d.stufe }, `${d.name} kaufen (${d.platz} Ware)`, d.preis);
      if (voll) angebot.gesperrt = 'Die Straßen schaffen nicht mehr Laster';
      wahl.push(angebot);
    }
    const quellen = this.eigener('b_flug') ? [...ANKUNFTSORTE, 'b_flug'] : ANKUNFTSORTE;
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
      zeit: Math.round(this.zeit), naechsteId: this.naechsteId, schmierpreis: Math.round(this.schmierpreis * 100) / 100,
      strassen: rund(this.strassen), verdacht: rund(this.verdacht), bestand: rund(this.bestand), wartend: rund(this.wartend),
      sperren: this.sperren, bekannteSperren: this.bekannteSperren.slice(0, 20),
      fahrplaene: this.fahrplaene.map((p) => ({ ...p, rest: Math.round(p.rest) })),
      bilanz: { ...this.bilanz },
      laster: this.#eigene().map((f) => ({
        id: f.id, art: f.art, x: Math.round(f.mx), y: Math.round(f.my), ladung: f.ladung, wache: f.wache,
        haelt: f.zustand === 'wartet' && f.grund === 'befehl',
        auftrag: f.auftrag && { von: f.auftrag.von, nach: f.auftrag.nach, menge: f.auftrag.menge, phase: f.auftrag.phase, plan: f.auftrag.plan },
      })),
    };
  }

  #laden(s) {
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
    const sperren = (l) => liste(l).slice(0, 20).map(objekt).filter((e) => Number.isFinite(e.x) && Number.isFinite(e.y) && this.strassen.has(e.viertel))
      .map((e) => ({ x: e.x, y: e.y, viertel: e.viertel, richtung: e.richtung === 'senkrecht' ? 'senkrecht' : 'waagrecht' }));
    this.sperren = sperren(s.sperren);
    this.bekannteSperren = sperren(s.bekannteSperren);
    for (const k of Object.keys(this.bilanz)) this.bilanz[k] = zahl(objekt(s.bilanz)[k], 0, 1e12, 0);
    for (const p of liste(s.fahrplaene).slice(0, MAX_FAHRPLAENE).map(objekt)) {
      const nach = liste(p.nach).filter((n) => typeof n === 'string' && platz(n)).slice(0, 8);
      if (!nach.length || !(ANKUNFTSORTE.includes(p.von) || platz(p.von))) continue;
      this.fahrplaene.push({ id: this.#idOder(p.id, 'p'), von: p.von, nach, abstand: zahl(p.abstand, 20, 600, 60), verteilt: p.verteilt === true, aktiv: p.aktiv !== false, rest: zahl(p.rest, 0, 600, 0), zaehler: Math.floor(zahl(p.zaehler, 0, 1e6, 0)) });
    }
    for (const l of liste(s.laster).slice(0, 7).map(objekt)) {
      if (typeof l.art !== 'string' || !Object.hasOwn(FAHRZEUGE, l.art)) continue;
      const id = this.#idOder(l.id, 'f');
      const f = this.#neu(l.art, { x: zahl(l.x, 0, 1e5, 0), y: zahl(l.y, 0, 1e5, 0) }, { id, besitzer: 'ich', ladung: Math.floor(zahl(l.ladung, 0, FAHRZEUGE[l.art].platz, 0)) });
      const strasse = this.#strasse(f);
      if (abstand(strasse, f) > 80) Object.assign(f, { mx: strasse.x, my: strasse.y, x: strasse.x, y: strasse.y });
      const a = objekt(l.auftrag);
      if (this.#punkt(a.von) && this.#punkt(a.nach)) {
        f.auftrag = { von: a.von, nach: a.nach, menge: zahl(a.menge, 0, 1e6, 1e6), phase: a.phase === 'holen' ? 'holen' : 'bringen', ueber: [], plan: typeof a.plan === 'string' ? a.plan : null };
        if (!this.#schicken(f, f.auftrag.phase === 'holen' ? a.von : a.nach)) this.#frei(f);
        else if (l.haelt === true) Object.assign(f, { zustand: 'wartet', grund: 'befehl' });
      }
      if (typeof l.wache === 'string') this._mitfahren({ fahrzeug: f.id, figur: l.wache });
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

const BEFEHLE = Object.fromEntries(['lasterKaufen', 'lasterVerkaufen', 'fahren', 'umleiten', 'anhalten', 'weiterfahren', 'abwerfen', 'fliehen', 'schmieren',
  'mitfahren', 'fahrplan', 'fahrplanLoeschen', 'strasseAusbauen', 'produzieren', 'lagerHolen', 'lagerBringen'].map((n) => [n, `_${n}`]));
