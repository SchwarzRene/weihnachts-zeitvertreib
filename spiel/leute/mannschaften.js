// Mannschaften: Ein Vorarbeiter führt bis zu 25 einfache Leute als eine Gruppe. Gehört zu bewohner.js und wird nur von dort benutzt.
//
// Gerechnet wird je Gruppe einmal pro Sekunde, nie je Person: hunderte Leute kosten so viel wie ein Dutzend. Die Leute kommen aus dem
// Umland und zählen nicht zu den tausend Einwohnern. Nichts davon geht über das Netz. Steht der Spieler daneben, sieht man bis zu
// sechs wechselnde Gesichter (Figuren mit `mannschaft`, Kennung g<Nummer>_<Platz>).
// Für andere Module: schutz(viertel) 0..1 für Wachen, haende(karte) für Feldarbeit in Arbeitern, personen für die Gesamtzahl.

import { KARTEN } from '../stadt/welt.js';
import { STRASSE, abstand, dollar, ganz, istObjekt, klemme, lebt, rund, zahl } from '../regeln/werte.js';
import { davon, geben, nehmen } from '../handel/waren.js';

export const GROESSE = 25, HOECHSTENS = 16;
const HANDGELD = 60, VORARBEITER = 1500, START = 5, WECHSEL = 45;
export const ARTEN = {
  verkauf: { name: 'Verkäufer', lohn: 14, satz: 'verkaufen', wo: 'Viertel' },
  wache: { name: 'Wachen', lohn: 30, satz: 'passen auf', wo: 'Viertel' },
  feld: { name: 'Feldarbeiter', lohn: 22, satz: 'arbeiten auf den Feldern', wo: 'Karte' },
};
const VIERTEL = KARTEN.stadt.viertel.filter((v) => v.id !== 'umland'), FELDKARTEN = ['plantage', 'hochland'];
const ja = (text = '', mehr) => ({ ok: true, text, ...mehr });
const nein = (text, mehr) => ({ ok: false, text, ...mehr });
const ortOk = (art, ort) => (art === 'feld' ? FELDKARTEN.includes(ort) : VIERTEL.some((v) => v.id === ort));
const ortsname = (ort) => VIERTEL.find((v) => v.id === ort)?.name ?? KARTEN[ort]?.name ?? ort;

export class Mannschaften {
  gesichter = new Map();                      // Figur-Kennung -> { f, m, platz, bis, geht }
  #sekunde = 0; #tag = null; #nummer = 0; #punkte = new Map();

  constructor(bewohner, stand = []) {
    this.bewohner = bewohner;
    this.liste = new Map();
    for (const r of stand.filter((x) => Array.isArray(x)).slice(0, HOECHSTENS)) {
      const [art, ort, fuehrer, n, stimmung, ware, koennen, ohne, nr] = r;
      if (!Object.hasOwn(ARTEN, String(art)) || !ortOk(art, ort) || typeof fuehrer !== 'string' || !/^n\d{1,9}$/.test(fuehrer) || [...this.liste.values()].some((m) => m.fuehrer === fuehrer)) continue;
      this.#anlegen({ nr: ganz(nr, 1, 9999, 0), art, ort, fuehrer, n: ganz(n, 0, GROESSE, 0), stimmung: zahl(stimmung, 0, 100, 60), ware: zahl(ware, 0, 500, 0), koennen: zahl(koennen, 1, 4, 1.3), ohne: ganz(ohne, 0, 9, 0) });
    }
  }
  #anlegen(m) {
    const nr = m.nr && !this.liste.has(`m${m.nr}`) ? m.nr : ++this.#nummer;
    this.#nummer = Math.max(this.#nummer, nr);
    const neu = { id: `m${nr}`, ...m, nr, geld: 0, offen: 0, heute: { verkauft: 0, geld: 0 }, gestern: { verkauft: 0, geld: 0, lohn: 0, weg: 0 } };
    this.liste.set(neu.id, neu);
    return neu;
  }

  get imperium() { return this.bewohner.imperium; }
  get personen() { let n = 0; for (const m of this.liste.values()) n += m.n; return n; }
  #fuehrer(m) { const f = this.imperium.figuren?.get?.(m.fuehrer); return f?.besitzer === 'ich' ? f : null; }
  /** Leistung der Gruppe 0..1: Laune, Können und jemand, der sagt, wo es langgeht. */
  #kraft(m) { const f = this.#fuehrer(m); return (0.5 + m.stimmung / 200) * (0.65 + 0.12 * m.koennen) * (f && lebt(f) ? 0.8 + 0.05 * zahl(f.werte?.loyalitaet, 1, 5, 3) : 0.4); }

  schutz(viertel) { let n = 0; for (const m of this.liste.values()) if (m.art === 'wache' && m.ort === viertel) n += m.n * this.#kraft(m); return rund(klemme(n / 18, 0, 1), 2); }
  haende(karte) { let n = 0; for (const m of this.liste.values()) if (m.art === 'feld' && m.ort === karte) n += m.n * this.#kraft(m); return rund(n / 3, 1); }

  // --- Takt ---

  tick(dt) {
    const { zeit } = this.bewohner;
    if (zeit >= this.#sekunde) {
      this.#sekunde = zeit + 1;
      const { tag } = this.bewohner.uhr;
      if (this.#tag !== tag) { if (this.#tag !== null) this.#zahltag(); this.#tag = tag; }
      for (const m of this.liste.values()) this.#arbeiten(m);
      this.#zeigen();
    }
    for (const [id, g] of this.gesichter) this.#gesichtTick(id, g, dt);
  }
  neuerTag() { /* Der Tageswechsel folgt der gemeinsamen Uhr, siehe tick. */ }

  #markt() { const s = this.imperium; return [s.markt, s.maerkte, s.handel, s.kundschaft].find((x) => typeof x?.absatz === 'function') ?? null; }

  #arbeiten(m) {
    if (!m.n) return;
    const s = this.imperium, k = s.konto, kraft = this.#kraft(m);
    m.stimmung = klemme(m.stimmung + (62 - m.stimmung) * 0.0008, 0, 100);
    if (m.art === 'wache') { const g = s.gebiete?.get?.(m.ort); if (g?.besitzer === 'ich') g.einfluss = Math.min(100, g.einfluss + m.n * kraft * 0.0015); return; }
    if (m.art === 'feld') return;
    // Nachschub holen sie selbst von zu Hause, höchstens drei Pakete je Kopf
    if (m.ware < m.n) { const n = Math.min(Math.floor(m.n * 3 - m.ware), Math.floor(davon(k, 'schnee', 'lagerWare'))); if (n > 0) { nehmen(k, n, 'schnee', 'lagerWare'); m.ware += n; } }
    if (m.ware < 1 || zahl(s.einsatzstufe?.(m.ort), 0, 4, 0) === 4) return;
    // Fünf Leute teilen sich eine Ecke
    const ecken = Math.ceil(m.n / 5), markt = this.#markt(), besetzt = m.n / (ecken * 5);
    let menge = 0, geld = 0, verbrauch = 0;
    if (markt) for (let i = 0; i < ecken; i++) {
      const r = markt.absatz(m.ort, (m.ecken ??= [])[i] = Object.assign(m.ecken[i] ?? { id: `${m.id}e${i}` }, { ware: (m.ware - verbrauch) / (ecken - i), stimmung: m.stimmung, werte: { verkauf: m.koennen * ausbeute(besetzt) } }), 1);
      menge += r.menge; geld += r.menge * r.preis; verbrauch += r.verbrauch;
    } else {
      const w = VIERTEL.find((v) => v.id === m.ort)?.wohlstand ?? 1, h = zahl(s.hitze?.get?.(m.ort), 0, 100, 0);
      m.offen += (ecken * besetzt * 0.115 * (0.45 + 0.28 * m.koennen) * kraft * this.bewohner.kundschaft(m.ort) * (1 - Math.max(0, h - 60) / 70)) / (1 + 0.28 * (ecken - 1));
      menge = Math.min(Math.floor(m.offen), Math.floor(m.ware)); m.offen -= Math.floor(m.offen); verbrauch = menge; geld = menge * STRASSE * (0.8 + 0.2 * w);
    }
    if (!menge) return;
    m.ware = Math.max(0, m.ware - verbrauch); m.koennen = Math.min(3, m.koennen + menge * 0.0006);
    // Der Vorarbeiter bringt das Geld heim. Ein Viertel behalten die Leute, untreue Vorarbeiter etwas mehr.
    const f = this.#fuehrer(m), schwund = f ? Math.max(0, 3.2 - zahl(f.werte?.loyalitaet, 1, 5, 3)) * 0.05 : 0.25, mein = rund(geld * 0.75 * (1 - schwund), 2);
    k.lagerGeld = rund(zahl(k.lagerGeld, 0, 1e13, 0) + mein, 2);
    m.heute.verkauft += menge; m.heute.geld = rund(m.heute.geld + mein, 2);
    s.zaehlen?.('wareVerkauft', menge); s.zaehlen?.('geldVerdient', mein);
    k.ruf = zahl(k.ruf, 0, 1e9, 0) + menge * 0.05;
    s.hitzePlus?.(m.ort, menge * 0.075 * (1 + 0.1 * (ecken - 1))); s.fahndungPlus?.(menge * 0.03);
  }

  #zahltag() {
    const s = this.imperium, k = s.konto, z = () => this.bewohner.zufall();
    let summe = 0, offen = 0, gegangen = 0, verhaftet = 0;
    for (const m of [...this.liste.values()]) {
      const lohn = m.n * ARTEN[m.art].lohn, h = zahl(s.hitze?.get?.(m.ort), 0, 100, 0), f = this.#fuehrer(m);
      if (k.lagerGeld + k.geld >= lohn) { const a = Math.min(k.lagerGeld, lohn); k.lagerGeld = rund(k.lagerGeld - a, 2); k.geld = rund(Math.max(0, k.geld - (lohn - a)), 2); summe += lohn; m.stimmung = Math.min(100, m.stimmung + 4); } else { offen++; m.stimmung = Math.max(0, m.stimmung - 28); }
      if (h > 60) m.stimmung = Math.max(0, m.stimmung - (h - 60) / 4);
      m.ohne = f ? 0 : m.ohne + 1;
      const fest = m.art === 'feld' ? 0 : Math.min(m.n, Math.floor(m.n * (Math.max(0, h - 35) / 65) * 0.16 + z())) * (h > 35 ? 1 : 0), laeuft = Math.min(m.n - fest, Math.floor((m.n * Math.max(0, 38 - m.stimmung)) / 38 * 0.35 + z() * 0.6));
      m.n -= fest + laeuft; verhaftet += fest; gegangen += laeuft;
      m.gestern = { ...m.heute, lohn, weg: fest + laeuft }; m.heute = { verkauft: 0, geld: 0 };
      if (m.ohne >= 2 || m.n <= 0) { this.#aufloesen(m); s.melden?.(`Die Mannschaft ${ortsname(m.ort)} gibt es nicht mehr${m.ohne >= 2 ? ': Niemand hat ihr gesagt, was zu tun ist' : ''}.`, 'schlecht'); }
    }
    if (summe) s.melden?.(`Mannschaften: ${dollar(summe)} Lohn ausgezahlt.`, 'info');
    if (offen) s.melden?.(`${offen === 1 ? 'Eine Mannschaft hat' : `${offen} Mannschaften haben`} keinen Lohn bekommen.`, 'schlecht');
    if (verhaftet || gegangen) s.melden?.(`Aus deinen Mannschaften: ${[verhaftet && `${verhaftet} festgenommen`, gegangen && `${gegangen} gegangen`].filter(Boolean).join(', ')}.`, 'schlecht');
  }

  #aufloesen(m) {
    this.liste.delete(m.id);
    geben(this.imperium.konto, { schnee: Math.floor(m.ware) }, 'lagerWare');
    for (const [id, g] of this.gesichter) if (g.m === m) this.#weg(id);
  }

  // --- Gesichter vor Ort ---

  #punkt(m) { const key = `${m.id}${m.ort}`; if (!this.#punkte.has(key)) this.#punkte.set(key, this.bewohner.treffIn(m.ort, `${this.bewohner.saat}|${this.imperium.name}|${m.id}`)); return this.#punkte.get(key); }
  #weg(id) { const g = this.gesichter.get(id); this.gesichter.delete(id); if (this.imperium.figuren.get(id) === g?.f) this.imperium.figuren.delete(id); }

  #zeigen() {
    const { ich } = this.imperium, b = this.bewohner, { zeit } = b;
    for (const m of this.liste.values()) {
      if (m.art === 'feld') continue;
      const p = this.#punkt(m), nah = ich.karte === 'stadt' && abstand(ich, p) < 1150, soll = nah ? Math.min(6, m.n, 2 + Math.floor(m.n / 5)) : 0;
      for (let platz = 0; platz < 6; platz++) {
        const id = `g${m.nr}_${platz}`, g = this.gesichter.get(id);
        if (g) { if (!b.sichtbar(g.f.x, g.f.y) && (platz >= soll || g.geht || this.imperium.figuren.get(id) !== g.f)) this.#weg(id); else if (platz >= soll || zeit > g.bis) g.geht = true; continue; }
        if (platz >= soll) continue;
        const w = platz * 1.05 + m.nr, ziel = { x: p.x + Math.cos(w) * (34 + platz * 13), y: p.y + Math.sin(w) * (24 + platz * 8) }, start = b.sichtbar(ziel.x, ziel.y) ? b.randpunkt(ziel, w) : ziel;
        if (!start) continue;
        const f = b.gesicht(id, `${m.id}|${m.ort}|${platz}|${Math.floor(zeit / WECHSEL)}`, start, { mannschaft: m.id, waffe: m.art === 'wache' && platz % 2 === 0 ? 'messer' : 'keine' });
        this.gesichter.set(id, { f, m, ziel, geht: false, bis: zeit + WECHSEL * (1 + b.zufall() * 1.5) });
      }
    }
  }

  #gesichtTick(id, g, dt) {
    const { f } = g, { k } = f, b = this.bewohner;
    if (this.imperium.figuren.get(id) !== f) { this.gesichter.delete(id); return; }
    if (f.verletzt) { f.animation = 'liegen'; if (b.zeit > (k.abholung ?? 0)) { this.#weg(id); g.m.n = Math.max(0, g.m.n - 1); g.m.stimmung = Math.max(0, g.m.stimmung - 4); } return; }
    if (g.geht) { g.raus ??= b.randpunkt(f, id.length + b.zufall() * 6) ?? { x: f.x + 900, y: f.y }; b.laufen(f, dt, g.raus, 66, 30); return; }
    if (k.ruhe > b.zeit) { f.animation = 'stehen'; return; }
    if (b.laufen(f, dt, k.ziel ??= { x: g.ziel.x + (b.zufall() - 0.5) * 60, y: g.ziel.y + (b.zufall() - 0.5) * 40 }, 58, 12)) { k.ziel = null; k.ruhe = b.zeit + 6 + b.zufall() * 14; }
  }

  // --- Befehle ---

  befehl(typ, d, test = false) {
    const s = this.imperium, k = s.konto;
    const zahlen = (n) => (s.zahlen ? s.zahlen(n, 'bar') : k.geld >= n ? ((k.geld -= n), true) : false);
    if (typ === 'mannschaftGruenden') {
      const f = typeof d.figur === 'string' ? s.figuren.get(d.figur) : null, preis = f?.vorarbeiter ? START * HANDGELD : VORARBEITER + START * HANDGELD, mehr = { preis, zahlart: 'bar' };
      if (!f || f.besitzer !== 'ich' || f === s.ich) return nein('Dafür braucht es jemanden von deinen Leuten.');
      if (typeof d.art !== 'string' || !Object.hasOwn(ARTEN, d.art) || !ortOk(d.art, d.ort)) return nein('Was sollen sie wo tun?', mehr);
      if ([...this.liste.values()].some((m) => m.fuehrer === f.id)) return nein(`${f.name} führt schon eine Mannschaft.`, mehr);
      if (this.liste.size >= HOECHSTENS) return nein(`Mehr als ${HOECHSTENS} Mannschaften hält keiner zusammen.`, mehr);
      if (k.geld < preis) return nein(`${dollar(preis)} bar, für den Vorarbeiter und das Handgeld.`, mehr);
      if (test) return ja('', mehr);
      if (!zahlen(preis)) return nein('Dafür fehlt Bargeld.', mehr);
      const m = this.#anlegen({ art: d.art, ort: d.ort, fuehrer: f.id, n: START, stimmung: 65, ware: 0, koennen: 1.3, ohne: 0 });
      return ja(`${f.name} führt jetzt ${START} Leute: ${ARTEN[m.art].name}, ${ortsname(m.ort)}.`, { ...mehr, mannschaft: m.id });
    }
    if (!['mannschaftWerben', 'mannschaftVerlegen', 'mannschaftAufloesen'].includes(typ)) return null;
    const m = typeof d.mannschaft === 'string' ? this.liste.get(d.mannschaft) : null;
    if (!m) return nein('Diese Mannschaft gibt es nicht.');
    if (typ === 'mannschaftWerben') {
      const n = Math.min(ganz(d.menge, 1, GROESSE, 5), GROESSE - m.n), preis = n * HANDGELD, mehr = { preis, zahlart: 'bar' };
      if (n < 1) return nein('Mehr als 25 hört keiner mehr zu.');
      if (!this.#fuehrer(m)) return nein('Ohne Vorarbeiter kommt niemand dazu.', mehr);
      if (k.geld < preis) return nein(`Handgeld: ${dollar(preis)} bar.`, mehr);
      if (test) return ja('', mehr);
      if (!zahlen(preis)) return nein('Dafür fehlt Bargeld.', mehr);
      m.koennen = rund((m.koennen * m.n + 1.2 * n) / (m.n + n), 3); m.n += n;
      return ja(`${n} Leute mehr, zusammen ${m.n}.`, mehr);
    }
    if (typ === 'mannschaftVerlegen') {
      if (!ortOk(m.art, d.ort) || d.ort === m.ort) return nein('Wohin denn?');
      if (test) return ja();
      m.ort = d.ort; m.stimmung = Math.max(0, m.stimmung - 3);
      for (const [id, g] of this.gesichter) if (g.m === m) { if (this.bewohner.sichtbar(g.f.x, g.f.y)) g.geht = true; else this.#weg(id); }
      return ja(`Die Mannschaft geht nach: ${ortsname(m.ort)}.`);
    }
    if (test) return ja();
    this.#aufloesen(m);
    return ja('Die Leute sind entlassen, übrige Ware liegt zu Hause.');
  }

  #mannschaftZu(id) { return this.liste.get(id) ?? [...this.liste.values()].find((m) => m.fuehrer === id) ?? this.liste.get(this.gesichter.get(id)?.m.id); }

  moeglich(id) {
    const liste = [], m = this.#mannschaftZu(id), s = this.imperium;
    const dazu = (befehl, daten, text) => { const r = this.befehl(befehl, daten, true); liste.push({ befehl, daten, text, ...(r.preis !== undefined && { preis: r.preis, zahlart: r.zahlart }), ...(!r.ok && { gesperrt: r.text }) }); };
    if (m) {
      if (m.n < GROESSE) dazu('mannschaftWerben', { mannschaft: m.id, menge: Math.min(5, GROESSE - m.n) }, `${Math.min(5, GROESSE - m.n)} Leute dazuholen`);
      // Vorschläge: das kühlste andere Viertel zuerst
      const wohin = (m.art === 'feld' ? FELDKARTEN : VIERTEL.map((v) => v.id)).filter((o) => o !== m.ort).sort((a, b) => zahl(s.hitze?.get?.(a), 0, 100, 0) - zahl(s.hitze?.get?.(b), 0, 100, 0)).slice(0, 2);
      for (const ort of wohin) dazu('mannschaftVerlegen', { mannschaft: m.id, ort }, `Verlegen: ${ortsname(ort)}`);
      dazu('mannschaftAufloesen', { mannschaft: m.id }, 'Mannschaft auflösen');
      return liste;
    }
    const f = s.figuren?.get?.(id);
    if (f?.besitzer !== 'ich' || f === s.ich || !['laeufer', 'dealer', 'kaempfer', 'arbeiter'].includes(f.art)) return liste;
    const v = VIERTEL.find((x) => f.karte === 'stadt' && f.x >= x.x && f.x < x.x + x.b && f.y >= x.y && f.y < x.y + x.h)?.id ?? VIERTEL[0].id, art = f.art === 'kaempfer' ? 'wache' : f.art === 'arbeiter' ? 'feld' : 'verkauf', ort = art === 'feld' ? (FELDKARTEN.includes(f.karte) ? f.karte : 'plantage') : v;
    dazu('mannschaftGruenden', { figur: id, art, ort }, `Mannschaft führen lassen: ${ARTEN[art].name}, ${ortsname(ort)}`);
    return liste;
  }

  zustand(id) {
    const m = this.#mannschaftZu(id);
    if (!m) return null;
    const f = this.#fuehrer(m), laune = m.stimmung > 65 ? 'gut gelaunt' : m.stimmung > 40 ? 'zufrieden' : m.stimmung > 22 ? 'mürrisch' : 'kurz vor dem Gehen';
    return { id: m.id, satz: `${f?.name ?? 'Niemand'} führt ${m.n} Leute, sie ${ARTEN[m.art].satz} (${ortsname(m.ort)}) und sind ${laune}.${m.art === 'verkauf' && m.gestern.geld ? ` Gestern ${dollar(m.gestern.geld)}.` : ''}`, bedarf: { leute: rund(m.n / GROESSE, 2), stimmung: rund(m.stimmung / 100, 2), ...(m.art === 'verkauf' && { ware: rund(klemme(m.ware / Math.max(1, m.n * 3), 0, 1), 2) }) } };
  }

  stand() { return [...this.liste.values()].map((m) => [m.art, m.ort, m.fuehrer, m.n, rund(m.stimmung), Math.floor(m.ware), rund(m.koennen, 2), m.ohne, m.nr]); }
}

// Eine halb besetzte Ecke verkauft entsprechend weniger
const ausbeute = (x) => 0.4 + 0.6 * x;
