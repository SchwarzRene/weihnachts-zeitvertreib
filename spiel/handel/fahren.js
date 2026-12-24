// Eigenes Auto, Verkehrsregeln, Kontrollen, Verfolgung, Radarfallen, Bündel. Ohne DOM.
//
// Was Fahren vom Imperium braucht (* = darf fehlen):
//   ich { id, x, y, karte, richtung, animation, waffe }, figuren (Map), zufall(), jetzt()* in ms, saat*, maxWare*
//   konto { geld, ware, bank, fahndung, ansehen, tag, tageszeit }, gunst.polizei*, hitze* (Map), einsatzstufe(viertelId)*, logistik.fahrzeuge* und .sperren*
//   melden(text, art)*, effekt(e)*, zaehlen(zielTyp, n)*, fahndungPlus(n, grund)*, ansehenPlus(n)*, schicht*, welt* (Ersatz für welt.js)
// Imperium ruft: tick(dt, { dx, dy, vollgas? }) immer; befehl/moeglich/stand; buendelNeu(...) nach einem tödlichen Kampf;
//   verlassen() vor einem Kartenwechsel. Sind auto oder gesperrt gesetzt, bewegt nur Fahren die Spielfigur.
// Zum Zeichnen und für die Kamera: auto.anzeige { x, y, winkel }, zwischen zwei festen Rechenschritten gemittelt.
import * as WeltModul from '../stadt/welt.js';
import * as LogistikModul from './logistik.js';
import { Taten } from '../regeln/tat.js';
import { SORTEN, davon, istSorte, mischung, nehmen, passen, raumVon, sortenLaden, umladen } from './waren.js';

export const RADIUS = 18;
export const AUTOS = {
  schrottkarre: { name: 'Schrottkarre', preis: 900, tempo: 480, zug: 230, lenkung: 2.9, halt: 6, platz: 20, auffaellig: 0.3, buendel: 1, masse: 1, durst: 1, tankpreis: 60 },
  limousine: { name: 'Limousine', preis: 5500, tempo: 570, zug: 300, lenkung: 3, halt: 8, platz: 35, auffaellig: 0.1, buendel: 1, masse: 1.2, durst: 0.95, tankpreis: 80 },
  sportwagen: { name: 'Sportwagen', preis: 24000, tempo: 740, zug: 480, lenkung: 3.4, halt: 7, platz: 12, auffaellig: 0.8, buendel: 1, masse: 1.1, durst: 1.1, tankpreis: 140 },
  lieferwagen: { name: 'Lieferwagen', preis: 9000, tempo: 500, zug: 200, lenkung: 2.5, halt: 7, platz: 90, auffaellig: 0.4, buendel: 3, masse: 2, durst: 1.05, tankpreis: 110 },
};
// Anteil der Höchstgeschwindigkeit je Untergrund
export const GELAENDE = { schnell: 1, haupt: 0.8, neben: 0.43, feld: 0.26, gehweg: 0.42, platz: 0.42, gras: 0.3, sand: 0.28, wald: 0.26, wasser: 0.2 };
export const LIMITS = { schnell: 450, haupt: 250, neben: 150, feld: 100 };
const VERSTECKE = ['wald', 'sumpf', 'klippen'];
const BLECH = 24, SICHT = LogistikModul.SICHT ?? 260, SICHT_JAGD = 480, STREIFE_TEMPO = 502, MAX_AUTOS = 6, MAX_BUENDEL = 12, MAX_VERBORGEN = 24;
// Vergraben: Sekunden je nach Boden (sonst zu hart). Fund je Sekunde, wenn etwas offen herumliegt und gerade niemand hinsieht
const GRABEN = { sand: 7, wald: 9, gras: 12 }, FUND = { schnell: 0.004, haupt: 0.004, neben: 0.003, feld: 0.0006, gehweg: 0.004, platz: 0.004, gras: 0.0015, sand: 0.002, wald: 0.0003 };
const BELEBT = ['park', 'strand', 'markt', 'altstadt', 'zentrum', 'golf', 'campus'];
const HART = 200, UNFALL = 320, VERLETZT_AB = 430;      // Aufprall in px/s: darunter harmlos, darüber Blechschaden, Unfall, Verletzung
const SCHRITT = 1 / 120;
const MASSE = { streife: 1.3, militaer: 3, lieferwagen: 2, laster: 4, tarnlaster: 3, bus: 6, zug: 80 };
const SCHUBSEN = 90, TOEDLICH = 260;                    // Tempo in px/s: darunter nur geschubst, ab hier kommt jede Hilfe zu spät
const JE_PX = 4e-6, JE_SEKUNDE = 8e-4;              // Verbrauch, ein Tank reicht so für 12 bis 15 Minuten normales Fahren
const KANISTER = { preis: 25, inhalt: 0.25 }, SCHLEPPEN = 150, AN_DER_SAEULE = 230;
const STATT = ['He! Augen auf!', 'Hast du den Führerschein gewonnen?', 'Das ist ein Gehweg!', 'Pass doch auf!'];
const LAUNE_SCHMIERT = { bestechlich: 0.95, muede: 0.8, gemuetlich: 0.75, streng: 0.35 };

const klemm = (v, a, b) => (v < a ? a : v > b ? b : v);
const zahl = (v, ersatz = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : ersatz);
const abstand = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const drehung = (von, nach) => { const d = (nach - von) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d; };
const richtungAus = w => { const c = Math.cos(w), s = Math.sin(w); return Math.abs(c) >= Math.abs(s) ? (c > 0 ? 'rechts' : 'links') : (s > 0 ? 'unten' : 'oben'); };
const dollar = n => `${Math.round(n).toLocaleString('de-DE')} $`;
const ja = text => ({ ok: true, text }), nein = text => ({ ok: false, text });
const bewaffnet = f => !!f.waffe && f.waffe !== 'keine';
// Streifen im Einsatz oder hinter einem Laster her bleiben bei logistik.js
const freieStreife = s => (s.art === 'streife' || s.art === 'militaer') && !s.gesteuert && !s.blaulicht && !s.jagt && !s.eile && !s.einsatz && s.zustand !== 'kontrolle' && s.zustand !== 'flucht';
const inZone = (a, z) => a.x >= z.x && a.x <= z.x + z.b && a.y >= z.y && a.y <= z.y + z.h;

function saatZufall(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Gleiche Form wie logistik.kontrollChance, nur falls die Funktion fehlt
const FRIST = 3; // Spieltage für eine Vorladung; `frist` in den Daten ist der Rest davon.
function chanceErsatz({ tempo = 0, limit = 0, fahndung = 0, auffaellig = 0, verdacht = 0, ansehen = 0, gunst = 0, vorladung = false, hitze = 0 }) {
  const zuviel = limit > 0 ? Math.max(0, tempo / limit - 1.05) : 0;
  const p = 0.05 + zuviel * 1.4 + fahndung * 0.0025 + auffaellig * 0.05 + verdacht * 0.002 + hitze * 0.0025 + (vorladung ? 0.25 : 0);
  return klemm(p * (1 - ansehen * 0.004) * (gunst ? 0.4 : 1), 0.01, 0.97);
}

export function ampelErsatz(ampel, zeit) {
  const t = (((zeit + zahl(ampel.versatz)) % 16) + 16) % 16;
  return { waagrecht: t < 6 ? 'gruen' : t < 8 ? 'gelb' : 'rot', senkrecht: t < 8 ? 'rot' : t < 14 ? 'gruen' : 'gelb' };
}

export class Fahren {
  constructor(imperium, stand = null) {
    this.imperium = imperium;
    this.welt = imperium.welt || WeltModul;
    this.autos = new Map();
    this.auto = null;
    this.buendel = new Map();
    this.kontrolle = null;      // { phase: 'warnung'|'anhalten'|'pruefung', rest, grund, streife, preis }
    this.verfolgung = null;     // { gesehen, ruhe: 0..1 bis abgehängt, streifen: [id], dauer }
    this.traegt = null;         // Bündel in den Armen: langsam, auffällig, keine Waffe
    this.verborgen = [];        // vergraben oder im Wasser: { ...Bündel, im: 'erde'|'wasser', offen }
    this.vorgang = null;        // { typ: 'laden'|'vergraben'|'graben'|'versenken'|'helfen', id, rest, dauer }
    this.radar = [];            // nur bekannte Fallen: { x, y, grund }
    this.vorladungen = [];      // { id, bussgeld, frist (Resttage), bis, ueberfaellig, grund }
    this.vollgas = false;       // sonst hält das Auto von selbst das Tempolimit
    this._nr = 1; this._begegnungen = new Map(); this._helfer = []; this._orteGenutzt = {};
    this._blitzer = 0; this._blitzerTag = 0; this._wacheRuhe = 0; this._blick = 0; this._sekunde = 0; this._verstoss = null;
    this._strecke = 0; this._maut = { nah: false, bezahlt: false }; this._ampelIn = null; this._sperrGemeldet = null; this._sperrRuhe = 0; this._ruhe = 0; this._sperreRuhe = 0; this._sperreFrei = null; this._posten = [];
    this._fallen = []; this._fallenTag = null; this._bekannt = new Set();
    this._limits = { ...LIMITS };
    for (const k of this._karte().strassen?.kanten || []) if (k.art && k.limit > 0) this._limits[k.art] = k.limit;
    this.notfaelle = [];        // angefahrene Leute: { figur, name, x, y, tot, rest, gesehen, gerufen }
    this.kanister = false;
    this._rest = 0; this._stoesse = new Map(); this._zugAlt = null;
    this.taten = new Taten(this);
    this._laden(stand);
    if (!this.autos.size) this._neuesAuto('schrottkarre', this._ort('versteck') || imperium.ich);
    this._fallenPruefen();
  }

  // ---------- Umgebung ----------
  _karte(k = 'stadt') { return this.welt.KARTEN?.[k] || {}; }
  _ort(id, k = 'stadt') { if (id === 'versteck' && k === 'stadt' && this.imperium.heim) return this.imperium.heim; return this._karte(k).orte?.[id] || null; }
  _frei(k, x, y, r = RADIUS) { return Number.isFinite(x) && Number.isFinite(y) && !this.welt.blockiert(k, x, y, r); }
  _sicht(k, a, b) { return this.welt.freieSicht ? this.welt.freieSicht(k, a, b) : true; }
  _grund(k, x, y) { return this.welt.untergrund ? this.welt.untergrund(k, x, y) : 'haupt'; }
  _z() { return this.imperium.zufall ? this.imperium.zufall() : Math.random(); }
  _zeit() { return (this.imperium.jetzt ? this.imperium.jetzt() : Date.now()) / 1000; }
  _tag() { const k = this.imperium.konto; return zahl(k.tag) + klemm(zahl(k.tageszeit), 0, 1); }
  _melden(text, art = 'info') { this.imperium.melden?.(text, art); }
  _effekt(e) { this.imperium.effekt?.(e); }
  _zaehlen(typ, n = 1) { this.imperium.zaehlen?.(typ, n); }
  _fahndung(n, grund) {
    const i = this.imperium;
    if (i.fahndungPlus) i.fahndungPlus(n, grund); else i.konto.fahndung = klemm(zahl(i.konto.fahndung) + n, 0, 100);
  }
  _ansehen(n) {
    const i = this.imperium;
    if (i.ansehenPlus) i.ansehenPlus(n); else i.konto.ansehen = klemm(zahl(i.konto.ansehen) + n, 0, 100);
  }
  _fahrzeuge() { return this.imperium.logistik?.fahrzeuge || (this._ersatzStreifen ||= new Map()); }
  _viertel(p = this.imperium.ich) { return this.welt.viertelBei?.('stadt', p.x, p.y)?.id ?? null; }
  _hitze() { return klemm(zahl(this.imperium.hitze?.get?.(this._viertel())), 0, 100); }
  _militaer() { return zahl(this.imperium.einsatzstufe?.(this._viertel())) >= 4; }
  // Unter dem Militär nützt ein Freund bei der Polizei nichts
  _gunst() { return zahl(this.imperium.gunst?.polizei) > 0 && !this._militaer(); }

  _freierPlatz(k, x, y, r = RADIUS) {
    for (let d = 0; d <= 480; d += 12) {
      const n = d ? Math.max(8, Math.round(d / 6)) : 1;
      for (let i = 0; i < n; i++) {
        const w = (i / n) * 2 * Math.PI, px = x + Math.cos(w) * d, py = y + Math.sin(w) * d;
        if (this._frei(k, px, py, r)) return { x: px, y: py };
      }
    }
    return null;
  }
  // Freier Punkt mit Sicht zum Ort, also nicht hinter einem Haus
  _parkplatz(k, ort) {
    for (let d = 48; d <= 336; d += 24) for (let i = 0; i < 16; i++) {
      const w = (i / 16) * 2 * Math.PI, p = { x: ort.x + Math.cos(w) * d, y: ort.y + Math.sin(w) * d };
      if (this._frei(k, p.x, p.y) && this._sicht(k, ort, p) && ![...this.autos.values()].some(a => abstand(a, p) < 50)) return p;
    }
    return this._freierPlatz(k, ort.x, ort.y) || { x: ort.x, y: ort.y };
  }
  _neuesAuto(art, ort) {
    const p = this._parkplatz('stadt', ort);
    const a = { id: `a${this._nr++}`, art, karte: 'stadt', x: p.x, y: p.y, winkel: 0, richtung: 'rechts', vx: 0, vy: 0, dreh: 0, tempo: 0,
      rueck: 0, wandZeit: 0, wandX: 0, wandY: 0, rutscht: false, bremst: false, schub: 0, benommen: 0, tank: 1, spur: null, schleppt: 0, leihe: null, anzeige: { x: p.x, y: p.y, winkel: 0 }, glatt: { x: p.x, y: p.y, winkel: 0, px: p.x, py: p.y, pw: 0, vx: 0, vy: 0 }, ruck: false, grund: 'haupt', limitAlt: 0, limitGnade: 0, aufprall: 0, zustand: 100, papiere: true, verliehen: null, unfall: null, gesucht: 0, falsch: 0, kofferraum: { geld: 0, ware: 0, waffe: 'keine', buendel: [] } };
    this.autos.set(a.id, a);
    return a;
  }

  // ---------- Takt ----------
  get limit() { return this.auto ? this._limitBei(this.auto) : 0; }
  get gesperrt() { return !!this.vorgang; }

  tick(dt, eingabe = null) {
    dt = klemm(zahl(dt), 0, 0.1);
    if (!dt) return;
    const ich = this.imperium.ich;
    if (this.auto) {
      const a = this.auto, k = this.kontrolle, haltend = !!k && (k.phase === 'pruefung' || k.halten && (!k.fern || abstand(a, k.posten) < 190));
      let dx = klemm(zahl(eingabe?.dx), -1, 1), dy = klemm(zahl(eingabe?.dy), -1, 1);
      const l = Math.hypot(dx, dy);
      if (l > 1) { dx /= l; dy /= l; }
      if (haltend) dx = dy = 0;
      const x = a.x, y = a.y;
      const vollgas = !!eingabe?.vollgas || this.vollgas || !!this.verfolgung;
      this._zugTempo(dt);
      this._rest += dt;
      // Feste Schritte: Das Auto fährt bei jeder Bildrate gleich
      while (this._rest >= SCHRITT - 1e-9 && this.auto === a) {
        this._rest = Math.max(0, this._rest - SCHRITT);
        this._lenken(a, dx, dy, SCHRITT, vollgas, haltend);
        this._anderesBlech(a);
        this._glaetten(a, SCHRITT);
      }
      const weg = Math.hypot(a.x - x, a.y - y);
      this._strecke += weg;
      this._verbrauch(a, weg, dt);
      this._leute(a, dt);
      ich.x = a.x; ich.y = a.y; ich.richtung = a.richtung; ich.animation = 'stehen';
      this._regeln(a, dt);
      this._mautstelle(a);
      this._postenTick(a);
    }
    for (const a of this.autos.values()) {
      if (a.gesucht > 0) a.gesucht = Math.max(0, a.gesucht - dt);
      if (a.unfall) this._unfallTick(a, dt);
      if (a !== this.auto && (a.vx || a.vy)) this._ausrollen(a, dt);
      if (a.schleppt > 0 && (a.schleppt -= dt) <= 0) this._geschleppt(a);
      this._anzeigen(a);
    }
    if (this._stoesse.size) this._stoesseTick(dt);
    for (const n of [...this.notfaelle]) this._notfallTick(n, dt);
    if ((this._blick -= dt) <= 0) { this._blick = 0.2; if (this.auto) this._streifenSchauen(0.2); }
    if (this.kontrolle) this._kontrolleTick(dt);
    if (this.verfolgung) this._jagdTick(dt);
    if (this.vorgang) this._vorgangTick(dt);
    if (this.traegt) this._tragenTick(dt);
    this.taten.tick(dt);
    if (this._wacheRuhe > 0) this._wacheRuhe -= dt;
    if ((this._sekunde += dt) >= 1) { this._sekunde -= 1; this._jedeSekunde(); }
  }

  // ---------- Fahrgefühl ----------
  // Wechselt die Straße zu einem kleineren Limit, bleibt ein Moment zum Bremsen
  _limitBei(a) { const l = this._limits[a.grund] || 0; return l && a.limitGnade > 0 ? Math.max(l, a.limitAlt) : l; }
  _grundLesen(a, dt) {
    const vorher = this._limits[a.grund] || 0, davor = this._limitBei(a);
    a.grund = this._grund(a.karte, a.x, a.y);
    const l = this._limits[a.grund] || 0;
    if (l && vorher > l) { a.limitAlt = davor; a.limitGnade = 1.5; } else if (a.limitGnade > 0) a.limitGnade -= dt;
  }

  _lenken(a, dx, dy, dt, vollgas, haltend) {
    const typ = AUTOS[a.art];
    if (!this._frei(a.karte, a.x, a.y)) {
      const p = this._freierPlatz(a.karte, a.x, a.y);
      if (p) { a.x = p.x; a.y = p.y; a.vx = a.vy = 0; }
    }
    this._grundLesen(a, dt);
    const last = 1 - 0.2 * klemm(raumVon(mischung(a.kofferraum)) / typ.platz, 0, 1), leer = a.tank <= 0;
    const spitze = typ.tempo * (GELAENDE[a.grund] ?? 0.4) * (a.zustand < 50 ? 0.35 + a.zustand * 0.013 : 1), limit = this._limits[a.grund] || 0;
    // Brav gefahren wird an der Maut von selbst langsamer
    const maut = a.grund === 'schnell' && this._ort('maut'), erlaubt = maut && abstand(a, maut) < 260 ? 200 : limit * 0.98;
    const grenze = !vollgas && limit ? Math.min(spitze, erlaubt) : spitze;
    const druck = Math.min(1, Math.hypot(dx, dy)), c = Math.cos(a.winkel), s = Math.sin(a.winkel);
    let vor = a.vx * c + a.vy * s, quer = -a.vx * s + a.vy * c, zielDreh = 0, laengs = null, soll = 0, rollt = false;
    a.bremst = false; a.wandZeit = Math.max(0, a.wandZeit - dt); a.benommen = Math.max(0, a.benommen - dt);
    const v = Math.abs(vor), wendig = typ.lenkung * (v < 130 ? 0.45 + 0.55 * v / 130 : 1 - 0.42 * klemm((v - 130) / 450, 0, 1));

    if (druck < 0.12 || leer || a.benommen > 0) {
      rollt = true;
      soll = -Math.sign(vor) * (haltend ? 520 : a.benommen > 0 ? 420 : leer && druck >= 0.12 ? 110 : 250);
      a.bremst = haltend && vor !== 0; a.rueck = 0;
      if (leer && druck >= 0.12) zielDreh = klemm(drehung(a.winkel, Math.atan2(dy, dx)) * 6, -wendig, wendig) * Math.min(1, v / 60);
    } else {
      let wunsch = Math.atan2(dy, dx);
      // An der Wand lenkt das Auto von selbst längs, statt sich hineinzubohren
      if (a.wandZeit > 0) {
        const hinein = dx * a.wandX + dy * a.wandY, lx = dx - hinein * a.wandX, ly = dy - hinein * a.wandY;
        if (hinein < 0 && Math.hypot(lx, ly) > 0.1 * druck) { wunsch = Math.atan2(ly, lx); laengs = { x: Math.cos(wunsch), y: Math.sin(wunsch) }; }
        else if (hinein < 0 && (laengs = this._umDieEcke(a))) wunsch = Math.atan2(laengs.y, laengs.x);
      }
      const diff = drehung(a.winkel, wunsch), weit = Math.abs(diff);
      if (weit > 2.1 && vor > 70 && !a.rueck) {
        soll = -560; a.bremst = true;
        zielDreh = klemm(diff * 3, -wendig, wendig) * 0.5;
      } else if ((a.rueck || weit > 2.1) && !laengs) {
        // Erst gerade zurück, um freizukommen; wer die Richtung hält, wendet dabei
        a.rueck += dt;
        zielDreh = a.rueck < 0.8 ? klemm(drehung(a.winkel + Math.PI, wunsch) * 4, -1.8, 1.8) : (diff >= 0 ? 1 : -1) * typ.lenkung;
        soll = klemm((-150 * druck - vor) * 8, -420, 420);
        if (weit < 1.5) a.rueck = 0;
      } else {
        a.rueck = 0;
        const ziel = grenze * druck * (laengs && weit > 0.8 ? 0.15 : 1 - 0.45 * Math.min(1, weit / 1.6)), fehlt = ziel - vor;
        a.bremst = fehlt < -40;
        // Kurz vor dem Wunschtempo wird sanft weggenommen, sonst nickt der Wagen
        soll = fehlt >= 0 ? Math.min(fehlt * 6, typ.zug * last * (vor < 0 ? 2.4 : 1.25 - 0.6 * vor / typ.tempo)) : Math.max(fehlt * 6, vor > spitze ? -620 : -380);
        zielDreh = weit < 0.015 ? 0 : klemm(diff * 7, -wendig, wendig);
      }
    }
    // Gas und Bremse setzen weich ein
    a.schub += klemm(soll - a.schub, -3600 * dt, (soll > 0 ? 1500 : 3600) * dt);
    if (rollt && Math.abs(vor) <= Math.max(3, Math.abs(a.schub) * dt)) { vor = 0; a.schub = 0; } else vor += a.schub * dt;
    a.dreh += (zielDreh - a.dreh) * (1 - Math.exp(-(v > 250 ? 10.5 : 12) * dt));
    a.winkel = drehung(0, a.winkel + a.dreh * dt);
    // Seitlicher Halt lässt in schnellen Kurven, bei Vollgas und auf losem Boden nach: das Heck kommt leicht
    const lose = a.grund === 'feld' || a.grund === 'gras' || a.grund === 'sand', drift = vollgas && v > typ.tempo * 0.45 && Math.abs(a.dreh) > 0.8 ? 0.88 : 1;
    quer *= Math.exp(-typ.halt * (lose ? 0.6 : 1) * drift / (1 + Math.abs(a.dreh * vor) / 700) * dt);
    if (rollt && !vor && Math.abs(quer) < 8) quer = 0;
    a.rutscht = Math.abs(quer) > 45;
    // Der Schwung bleibt in Weltrichtung, gedreht wird nur der Wagen
    a.vx = vor * c - quer * s; a.vy = vor * s + quer * c;
    if (laengs) {
      const fehlt = 140 - (a.vx * laengs.x + a.vy * laengs.y);
      if (fehlt > 0) { const schub = Math.min(fehlt, 700 * dt); a.vx += laengs.x * schub; a.vy += laengs.y * schub; }
    }
    this._vorSchranke(a);
    a.aufprall = Math.max(0, a.aufprall - 600 * dt);
    this._bewegen(a, dt, vor);
    a.tempo = Math.hypot(a.vx, a.vy);
    a.richtung = richtungAus(a.winkel);
  }

  // Frontal davor, aber die Ecke ist nah: dorthin rollen statt stehen zu bleiben
  _umDieEcke(a) {
    for (let d = 10; d <= 50; d += 10) for (const s of [1, -1]) {
      const x = -a.wandY * s, y = a.wandX * s;
      if (!this._frei(a.karte, a.x + x * d, a.y + y * d)) continue;
      if (this._frei(a.karte, a.x + x * d - a.wandX * 14, a.y + y * d - a.wandY * 14)) return { x, y };
    }
    return null;
  }

  // An der Wand verliert das Auto nur den Schwung, der hineinzeigt, und gleitet mit dem Rest weiter
  _bewegen(a, dt, vor) {
    if (!a.vx && !a.vy) return;
    if (this._frei(a.karte, a.x + a.vx * dt, a.y + a.vy * dt)) { a.x += a.vx * dt; a.y += a.vy * dt; return; }
    const x0 = a.x, y0 = a.y, vx = a.vx, vy = a.vy;
    let wucht = 0;
    if (this._wandLage(a)) {
      wucht = -(vx * a.wandX + vy * a.wandY);
      if (wucht > 0) { const zurueck = wucht * (wucht > HART ? 1.25 : 1); a.vx += a.wandX * zurueck; a.vy += a.wandY * zurueck;
        // Schräg an die Wand kostet kaum Tempo
        const ganz = Math.hypot(vx, vy), rest = Math.hypot(a.vx, a.vy);
        if (rest > wucht && rest > 20) { const mal = (rest + (ganz - rest) * 0.6) / rest; a.vx *= mal; a.vy *= mal; }
      }
    }
    a.vx *= 1 - 0.5 * dt; a.vy *= 1 - 0.5 * dt;
    const sx = a.vx * dt, sy = a.vy * dt;
    let da = false;
    for (const raus of [0, 0.4, 1.5]) if (this._frei(a.karte, a.x + sx + a.wandX * raus, a.y + sy + a.wandY * raus)) { a.x += sx + a.wandX * raus; a.y += sy + a.wandY * raus; da = true; break; }
    if (!da && !this._gleiten(a, sx, sy, a.karte)) { const rest = Math.exp(-12 * dt); a.vx *= rest; a.vy *= rest; }
    const v = Math.hypot(a.vx, a.vy);
    if (vor > 0 && v > 25 && (a.x !== x0 || a.y !== y0)) a.winkel = drehung(0, a.winkel + klemm(drehung(a.winkel, Math.atan2(a.vy, a.vx)) * 6, -4, 4) * dt);
    this._aufprall(a, wucht);
  }

  // Gezeichneter Ort: folgt dem gerechneten mit geglättetem Tempo, damit Kanten und Treppen an Wänden nicht zittern
  _glaetten(a, dt) {
    const g = a.glatt, t = 1 - Math.exp(-dt / 0.045), zug = 1 - Math.exp(-dt / 0.14);
    g.px = g.x; g.py = g.y; g.pw = g.winkel;
    if (a.ruck) { g.vx = a.vx; g.vy = a.vy; a.ruck = false; } else { g.vx += (a.vx - g.vx) * t; g.vy += (a.vy - g.vy) * t; }
    g.x += g.vx * dt + (a.x - g.x) * zug; g.y += g.vy * dt + (a.y - g.y) * zug;
    g.winkel += drehung(g.winkel, a.winkel) * (1 - Math.exp(-dt / 0.03));
  }
  // Zwischen zwei Schritten gemittelt; nach einem Sprung (Abschleppen, Laden) sofort am neuen Ort
  _anzeigen(a) {
    const z = a.anzeige, g = a.glatt;
    if (a !== this.auto || Math.abs(a.x - g.x) + Math.abs(a.y - g.y) > 60) Object.assign(g, { x: a.x, y: a.y, winkel: a.winkel, px: a.x, py: a.y, pw: a.winkel, vx: a.vx, vy: a.vy });
    const t = klemm(this._rest / SCHRITT, 0, 1);
    z.x = g.px + (g.x - g.px) * t; z.y = g.py + (g.y - g.py) * t; z.winkel = drehung(0, g.pw + drehung(g.pw, g.winkel) * t);
  }
  _ausrollen(a, dt) {
    this._schieben(a, a.vx * dt, a.vy * dt);
    const v = Math.hypot(a.vx, a.vy), neu = Math.max(0, v - 420 * dt);
    a.vx *= neu / v; a.vy *= neu / v; a.tempo = neu;
  }

  // Geschlossene Schranke: rechtzeitig bremsen. Wer schon auf den Gleisen steht, darf hinunter.
  _vorSchranke(a) {
    if (a.karte !== 'stadt') return;
    for (const s of this.imperium.logistik?.schranken || []) {
      if (!s.zu || Math.abs(s.x - a.x) > 320 || Math.abs(s.y - a.y) > 320) continue;
      const plan = s.winkel != null ? s : (this._karte().schranken || []).find(p => abstand(p, s) < 60) || { winkel: 0 };
      const nx = -Math.sin(plan.winkel), ny = Math.cos(plan.winkel), rx = a.x - s.x, ry = a.y - s.y, q = rx * nx + ry * ny, seite = q < 0 ? -1 : 1;
      if (Math.abs(q) < 48 || Math.abs(rx * ny - ry * nx) > zahl(plan.breite, 144) / 2 + 40) continue;
      const hin = -(a.vx * nx + a.vy * ny) * seite, zuviel = hin - Math.sqrt(2 * 600 * Math.max(0, Math.abs(q) - 66));
      if (zuviel <= 0) continue;
      a.vx += nx * seite * zuviel; a.vy += ny * seite * zuviel; a.schub = Math.min(a.schub, 0); a.bremst = true;
    }
  }

  // Merkt sich, wohin es von der Wand weg geht
  _wandLage(a) {
    let x = 0, y = 0;
    for (let i = 0; i < 16; i++) {
      const c = Math.cos(i * Math.PI / 8), s = Math.sin(i * Math.PI / 8);
      if (this._frei(a.karte, a.x + c * 10, a.y + s * 10)) { x += c; y += s; } else { x -= c; y -= s; }
    }
    const l = Math.hypot(x, y);
    if (l > 0.5) { a.wandX = x / l; a.wandY = y / l; a.wandZeit = 0.3; }
    return l > 0.5;
  }

  // Leichte Rempler sind harmlos, nur wer mit viel Tempo frontal auffährt, hat ein Problem
  _aufprall(a, wucht) {
    if (wucht > 130) a.ruck = true;
    const vorher = Math.max(HART, a.aufprall);
    if (wucht <= vorher) return;
    a.aufprall = wucht;
    a.zustand = Math.max(0, a.zustand - (a.aufprall - vorher) * 0.12);
    if (vorher === HART) {
      this._effekt({ typ: 'staub', x: a.x, y: a.y });
      if (a.karte === 'stadt') this.imperium.laerm?.(a.x, a.y, klemm(wucht / 600, 0.3, 1));
    }
    if (a.aufprall > UNFALL && !a.unfall && a.karte === 'stadt') this._unfall(a);
    const ich = this.imperium.ich, ab = Math.max(VERLETZT_AB, vorher);
    if (a === this.auto && wucht > ab && ich.leben > 0) {
      if (vorher <= VERLETZT_AB) this._melden('Das hat dich durchgeschüttelt. Du bist verletzt.', 'schlecht');
      ich.leben = Math.max(Math.min(ich.leben, 8), Math.round(ich.leben - 6 - (wucht - ab) * 0.18));
    }
  }

  _unfall(a) {
    a.benommen = 0.9; a.schub = 0;
    a.zustand = Math.max(0, a.zustand - 25);
    const gemeldet = this.imperium.logistik?.unfallMelden?.({ x: a.x, y: a.y, auto: a });
    // In der Verfolgung ist die Polizei schon da, dann zählt nur der Schaden
    if (!this.verfolgung) a.unfall = { rest: zahl(gemeldet?.rest, 15 + this._z() * 25), eigen: !gemeldet, x: a.x, y: a.y };
    this._effekt({ typ: 'unfall', x: a.x, y: a.y });
    this._melden(this.verfolgung ? 'Unfall! Weiter, sie sind gleich da.' : a.zustand < 25 ? 'Unfall! Der Wagen kriecht nur noch. Bald kommt die Polizei.' : 'Unfall! Leute schauen schon. Bald kommt die Polizei.', 'schlecht');
  }

  _unfallTick(a, dt) {
    const u = a.unfall;
    if (abstand(a, u) > 260) {
      a.unfall = null; a.gesucht = Math.max(a.gesucht, 90);
      this.imperium.logistik?.unfallVorbei?.(a.id);
      this._fahndung(5, 'Unfallflucht');
      return this._melden('Du bist vom Unfallort weg. Jemand hat sich dein Auto gemerkt.', 'schlecht');
    }
    u.rest = Math.max(0, u.rest - dt);
    // Ruft logistik.js nicht zurück, kommt der Beamte trotzdem
    if (u.rest <= 0 && (u.eigen || (u.warten = zahl(u.warten) + dt) > 45)) this.unfallAufnahme(a.id);
  }

  // Der Beamte steht am Wagen. Gerufen von logistik.js oder von der eigenen Uhr.
  unfallAufnahme(id, streife = null) {
    const a = this.autos.get(id);
    if (!a?.unfall) return false;
    const { gemeldet } = a.unfall;
    a.unfall = null;
    const i = this.imperium, r = a.kofferraum, da = a.karte === i.ich.karte && abstand(a, i.ich) < 200;
    if (da && this.auto === a) {
      this._halt(a);
      this._kontrolleStart(streife && freieStreife(streife) ? streife : null, 'Unfall', a);
      Object.assign(this.kontrolle, { halten: true, sicher: 0.75, anzeige: !gemeldet });
      return true;
    }
    if (this._z() > 0.75 || this._leer(a)) {
      this._abstellen(a);
      this._melden('Die Polizei hat den Unfall aufgenommen und dein Auto zur Wache geschleppt.');
      return true;
    }
    const buendel = r.buendel.length > 0, ware = r.ware;
    a.kofferraum = { geld: 0, ware: 0, waffe: 'keine', buendel: [] };
    this._abstellen(a);
    if (!a.papiere) { this._fahndung(buendel ? 12 : 3, 'Fund im Unfallwagen'); this._melden('Die Polizei hat den Unfallwagen ausgeräumt. Ohne Papiere führt er nicht zu dir.', 'schlecht'); return true; }
    this._fahndung(buendel ? 45 : 8 + Math.min(20, ware * 0.5), 'Fund im Unfallwagen');
    if (buendel) this._ansehen(-18);
    this._melden('Die Polizei hat den Kofferraum deines Unfallwagens geöffnet. Alles weg, und das Auto ist auf dich angemeldet.', 'schlecht');
    return true;
  }
  _abstellen(a) {
    this._halt(a);
    const wache = this._ort('polizei'), p = wache && this._parkplatz('stadt', wache);
    if (p) { a.x = p.x; a.y = p.y; }
  }

  // Bewegt ein Fahrzeug in kurzen Schritten, an Wänden gleitet es entlang. Liefert, ob es eine berührt hat.
  _schieben(o, dx, dy, k = o.karte || 'stadt') {
    const l = Math.hypot(dx, dy);
    if (l < 1e-6) return false;
    const n = Math.ceil(l / 8), sx = dx / n, sy = dy / n;
    let wand = false;
    for (let i = 0; i < n; i++) {
      if (this._frei(k, o.x + sx, o.y + sy)) { o.x += sx; o.y += sy; continue; }
      wand = true;
      if (!this._gleiten(o, sx, sy, k)) break;
    }
    return wand;
  }
  _gleiten(o, sx, sy, k) {
    for (const w of [0.5, 1, 1.45]) {
      const f = Math.max(Math.cos(w), 0.3), erste = o.wandSeite || 1;
      for (const seite of [erste, -erste]) {
        const c = Math.cos(w * seite) * f, s = Math.sin(w * seite) * f;
        const x = o.x + sx * c - sy * s, y = o.y + sx * s + sy * c;
        if (this._frei(k, x, y)) { o.x = x; o.y = y; o.wandSeite = seite; return true; }
      }
    }
    return false;
  }

  // ---------- Angefahrene Leute ----------
  // Wer das Auto kommen sieht, geht zur Seite. Bei erlaubtem Tempo reicht das fast immer, bei Vollgas nicht.
  _leute(a, dt) {
    if (a.tempo < 15) return;
    const ux = a.vx / a.tempo, uy = a.vy / a.tempo, vorne = 115, ich = this.imperium.ich, hinten = -20 - a.tempo * dt;
    for (const f of [...this.imperium.figuren.values()]) {
      if (f === ich || f.karte !== a.karte || f.animation === 'liegen' || f.verletzt || f.drinnen || f.imFahrzeug) continue;
      const rx = f.x - a.x, ry = f.y - a.y;
      if (rx > vorne || rx < -vorne || ry > vorne || ry < -vorne) continue;
      const laengs = rx * ux + ry * uy, quer = -rx * uy + ry * ux, breit = Math.abs(quer);
      if (laengs < hinten || laengs > vorne || breit > BLECH + 8) continue;
      const seite = quer >= 0 ? 1 : -1, langsam = a.tempo < SCHUBSEN, weit = Math.min((langsam ? 220 : 150) * dt, BLECH + 9 - breit);
      const geht = s => {
        const x = f.x - uy * s * weit, y = f.y + ux * s * weit;
        if (!this._frei(a.karte, x, y, 10)) return false;
        f.x = x; f.y = y;
        return true;
      };
      const frei = geht(seite) || geht(-seite), beruehrt = laengs < 36 && breit < BLECH + 2;
      if (!beruehrt) continue;
      if (!langsam) { this._angefahren(a, f); continue; }
      this._schubsen(a, f);
      if (!frei && laengs > 0) { a.vx = a.vy = a.tempo = a.schub = 0; }
    }
  }
  _schubsen(a, f) {
    const zeit = zahl(this.imperium.zeit);
    a.vx *= 0.96; a.vy *= 0.96;
    if (f.geschubst > zeit) return;
    Object.defineProperty(f, 'geschubst', { value: zeit + 6, writable: true, configurable: true, enumerable: false });
    f.spruch = STATT[Math.floor(this._z() * STATT.length) % STATT.length];
    if (f.k) f.k.spruchBis = zeit + 2.5;
    if (f.besitzer === 'ich') { if (Number.isFinite(f.stimmung)) f.stimmung = Math.max(0, f.stimmung - 2); } else this._ansehen(-0.3);
  }

  _angefahren(a, f) {
    const i = this.imperium, tempo = a.tempo, tot = tempo >= TOEDLICH, k = f.k || {};
    a.vx *= 0.8; a.vy *= 0.8; a.tempo *= 0.8;
    a.zustand = Math.max(0, a.zustand - (tot ? 8 : 4));
    this._effekt({ typ: 'staub', x: f.x, y: f.y });
    if (k.pfad) k.pfad.length = 0;
    const eigen = f.besitzer === 'ich', gegner = f.art === 'rivale' || f.art === 'raeuber', staat = f.art === 'polizist' || f.art === 'soldat';
    // Eigene Leute liegen wie nach einem Kampf: versorgen, solange es geht
    if (eigen) {
      f.leben = 0; f.animation = 'liegen'; k.liegtSeit = zahl(i.zeit); k.toedlich = false;
      if (Number.isFinite(f.stimmung)) f.stimmung = Math.max(0, f.stimmung - 25);
      i.laerm?.(f.x, f.y, 0.4);
      return this._melden(`Du hast ${f.name} angefahren! Versorge sie oder ihn schnell.`, 'schlecht');
    }
    if (f.art !== 'passant' && !gegner && !staat) return this._schubsen(a, f);
    const n = { figur: f.id, name: f.name || 'Jemand', art: f.art, x: f.x, y: f.y, karte: f.karte, tot, rest: 45, auto: a.id, gesehen: false, polizei: false, gerufen: 0, blick: 0, buendel: null };
    a.spur = { tot: tot || !!a.spur?.tot, gesehen: a.spur?.gesehen === true };
    this._notfallBlick(n, 340, f);
    i.laerm?.(f.x, f.y, n.gesehen ? 1 : 0.4);
    i.hitzePlus?.(this._viertel(f), tot ? 8 : 4, 'Angefahren');
    if (staat) { this._fahndung(tot ? 35 : 22, 'Beamten angefahren'); a.gesucht = Math.max(a.gesucht, 300); }
    if (f.art === 'passant') { this._ansehen(tot ? -10 : -5); i.kreise?.leumundPlus?.('unbeteiligte'); this._haushalt(f); }
    if (tot) this._sterben(n, f); else if (f.art === 'passant') { f.verletzt = true; f.animation = 'liegen'; k.abholung = zahl(i.zeit) + 90; } else { f.leben = 0; f.animation = 'liegen'; k.liegtSeit = zahl(i.zeit); }
    // Verletzte Gegner und Beamte versorgt ihre eigene Seite
    if (tot || f.art === 'passant') { if (this.notfaelle.length >= 8) this.notfaelle.shift(); this.notfaelle.push(n); }
    this._melden(tot ? `Du hast ${n.name} überfahren. Hier hilft niemand mehr.` : f.art === 'passant' ? `Du hast ${n.name} angefahren! Halt an, hilf oder ruf einen Krankenwagen.` : `Du hast ${n.name} umgefahren.`, 'schlecht');
  }
  _haushalt(f) { if (f.haushalt == null) return; for (const q of this.imperium.figuren.values()) if (q.art === 'passant' && q.haushalt === f.haushalt) q.boese = true; }

  _sterben(n, f) {
    const i = this.imperium;
    n.tot = true;
    const a = this.autos.get(n.auto);
    if (a?.spur) a.spur.tot = true;
    n.buendel = this.buendelNeu({ x: f?.x ?? n.x, y: f?.y ?? n.y, karte: n.karte, opfer: n.name, von: 'ich' })?.id ?? null;
    if (Number.isFinite(i.tote)) i.tote++;
    i.kreise?.leumundPlus?.('tot');
    if (!f) return;
    if (f.art === 'passant') this.taten.stirbt(f); else i.figuren.delete(f.id);
  }

  // Wer hat es gesehen? Zeugen merken sich das Kennzeichen, eine Streife sowieso.
  _notfallBlick(n, weite, opfer = null) {
    if (n.gesehen && n.polizei) return;
    const z = this._zeuge(n, n.karte, weite, opfer);
    if (!z) return;
    n.gesehen = true; n.polizei ||= ['streife', 'polizist', 'soldat', 'militaer'].includes(z.art);
    const a = this.autos.get(n.auto);
    if (a?.spur) a.spur.gesehen = true;
  }

  _notfallTick(n, dt) {
    const i = this.imperium, f = i.figuren.get(n.figur), a = this.autos.get(n.auto), fertig = () => { this.notfaelle.splice(this.notfaelle.indexOf(n), 1); };
    if (n.gerufen > 0 && (n.gerufen -= dt) <= 0) {
      if (n.tot) { this.buendel.delete(n.buendel); this.taten.geklaert(n.name); } else if (f?.k) { f.k.abholung = 0; }
      this._melden(n.tot ? `Der Krankenwagen nimmt ${n.name} mit. Es war zu spät.` : `${n.name} kommt ins Krankenhaus und wird wieder gesund.`, n.tot ? 'info' : 'gut');
      return fertig();
    }
    if (n.gerufen > 0) return;
    // Jemand anderes hat geholfen (Befehl `helfen`)
    if (!n.tot && (!f || !f.verletzt)) return fertig();
    if (n.tot && !this.buendel.has(n.buendel)) { if (n.gesehen && !n.weg) this._fahrerflucht(n, a); return fertig(); }
    if ((n.blick -= dt) <= 0 && !n.weg) { n.blick = 1; this._notfallBlick(n, 200, f); }
    if (!n.weg && (i.ich.karte !== n.karte || abstand(i.ich, n) > 330)) { n.weg = true; this._fahrerflucht(n, a); }
    if (n.tot) { if (n.weg) fertig(); return; }
    if (f.k) f.k.abholung = Math.max(zahl(f.k.abholung), zahl(i.zeit) + 5);
    if ((n.rest -= dt) > 0) return;
    // Zeugen rufen meist einen Krankenwagen. Ohne Zeugen kommt niemand.
    if (n.gesehen && this._z() < 0.8) { if (f.k) f.k.abholung = 0; if (!n.weg) this._melden(`Jemand hat für ${n.name} einen Krankenwagen gerufen.`); return fertig(); }
    this._sterben(n, f);
    this._ansehen(-5);
    this._melden(`${n.name} hat es nicht geschafft. Niemand hat geholfen.`, 'schlecht');
    if (n.weg) fertig();
  }

  _fahrerflucht(n, a) {
    n.weg = true;
    if (!n.gesehen) return this._melden('Niemand scheint es gesehen zu haben. Die Delle am Auto bleibt.');
    const papiere = a?.papiere !== false;
    if (a) a.gesucht = Math.max(a.gesucht, n.tot ? 420 : 300);
    this._fahndung((n.tot ? 22 : 13) * (papiere ? 1 : 0.4), 'Fahrerflucht'); this._ansehen(n.tot ? -6 : -4);
    this._melden(papiere ? 'Fahrerflucht! Jemand hat sich dein Kennzeichen gemerkt.' : 'Fahrerflucht! Das Kennzeichen führt nicht zu dir, aber nach dem Auto wird gesucht.', 'schlecht');
  }

  // Wer bleibt, bekommt die Polizei an den Wagen, mit allem, was im Kofferraum liegt
  _stehenBleiben(n) {
    const a = this.autos.get(n.auto);
    n.gerufen = 12 + this._z() * 8;
    if (a?.spur) a.spur = null;
    this._fahndung(n.tot ? 10 : 2, n.tot ? 'tödlicher Unfall' : 'Unfall mit Verletzten'); this._ansehen(n.tot ? 3 : 4);
    this._neueVorladung(n.tot ? 600 : 200, n.tot ? 'tödlicher Unfall' : 'Unfall mit Verletzten');
    if (a && !a.unfall && !this.verfolgung && a.karte === 'stadt') {
      const g = this.imperium.logistik?.unfallMelden?.({ x: a.x, y: a.y, auto: a });
      a.unfall = { rest: zahl(g?.rest, 15 + this._z() * 20), eigen: !g, gemeldet: true, x: a.x, y: a.y };
    }
  }
  _notfallBei(id, weite) {
    const ich = this.imperium.ich;
    return this.notfaelle.find(n => !n.gerufen && (id == null || n.figur === id || n.buendel === id) && n.karte === ich.karte && abstand(n, ich) <= weite) || null;
  }

  // ---------- Zusammenstöße ----------
  _zugTempo(dt) {
    const z = this.imperium.logistik?.zug, alt = this._zugAlt;
    if (!z || !Number.isFinite(z.x)) { this._zugAlt = null; return; }
    const vx = alt ? (z.x - alt.x) / dt : 0, vy = alt ? (z.y - alt.y) / dt : 0, echt = Math.hypot(vx, vy) < 900;
    this._zugAlt = { x: z.x, y: z.y, vx: echt ? vx : 0, vy: echt ? vy : 0 };
  }
  _schwung(o) {
    if (o.vx !== undefined) return { x: zahl(o.vx), y: zahl(o.vy) };
    if (o.gesteuert) return { x: Math.cos(zahl(o.winkel)) * zahl(o.v), y: Math.sin(zahl(o.winkel)) * zahl(o.v) };
    return { x: zahl(o.zx) * zahl(o.tempo), y: zahl(o.zy) * zahl(o.tempo) };
  }
  // Stoß nach Masse und Tempo: Beide Wagen bekommen ihren Teil, der leichtere den größeren
  _anderesBlech(a) {
    if (a.karte !== 'stadt') return;
    const ma = AUTOS[a.art].masse;
    const stoss = (o, mo) => {
      const dx = a.x - o.x, dy = a.y - o.y;
      if (dx > 36 || dx < -36 || dy > 36 || dy < -36) return;
      const d = Math.hypot(dx, dy);
      if (d >= 36 || d < 0.01) return;
      const nx = dx / d, ny = dy / d, w = this._schwung(o), zu = (a.vx - w.x) * nx + (a.vy - w.y) * ny, teil = mo / (ma + mo), tief = Math.min(4, 36 - d);
      this._schieben(a, nx * tief * teil, ny * tief * teil);
      if (zu >= 0) return;
      const jagd = this.verfolgung && o.gesteuert, ruck = -zu * (jagd ? 0.4 : zu < -120 ? 1.25 : 1), meins = ruck * teil, seins = ruck * (1 - teil);
      a.vx += nx * meins; a.vy += ny * meins; a.tempo = Math.hypot(a.vx, a.vy);
      this._weggestossen(o, -nx * seins, -ny * seins, seins);
      // Im Gerangel einer Verfolgung hält das Blech mehr aus
      this._aufprall(a, Math.min(-zu * 1.5, meins * 1.6) * (jagd ? 0.5 : 1));
      if (-zu > HART && freieStreife(o) && !this.kontrolle && !this.verfolgung) { this._fahndung(6, 'Streife gerammt'); this._kontrolleStart(o, 'Streife gerammt', o); }
    };
    for (const o of this._fahrzeuge().values()) stoss(o, MASSE[o.art] || 1.2);
    for (const o of this.autos.values()) if (o !== a && o.karte === a.karte && !o.verliehen) stoss(o, AUTOS[o.art].masse);
    const z = this.imperium.logistik?.zug, v = this._zugAlt;
    if (z && v) for (const o of [z, ...(z.wagen || [])]) if (Math.abs(o.x - a.x) < 40 && Math.abs(o.y - a.y) < 40) stoss({ art: 'zug', x: o.x, y: o.y, vx: v.vx, vy: v.vy }, MASSE.zug);
  }
  _weggestossen(o, vx, vy, wucht) {
    if (o.art === 'zug') return;
    if (this.autos.get(o.id) === o) { o.vx += vx; o.vy += vy; this._aufprall(o, wucht * 1.6); return; }
    if (wucht < 5) return;
    if (Number.isFinite(o.wagenzustand) && wucht > 60) o.wagenzustand = Math.max(5, o.wagenzustand - wucht * 0.08);
    if (o.gesteuert) { o.v = Math.max(0, zahl(o.v) - wucht); if (wucht > 200) o.schleudert = Math.max(zahl(o.schleudert), 1); } else if (Number.isFinite(o.tempo)) o.tempo = Math.max(0, o.tempo - wucht);
    const s = this._stoesse.get(o.id) || { x: 0, y: 0 };
    s.x += vx; s.y += vy; this._stoesse.set(o.id, s);
  }
  // Fahrzeuge aus logistik.js rutschen neben ihre Spur und finden von selbst zurück
  _stoesseTick(dt) {
    for (const [id, s] of this._stoesse) {
      const o = this._fahrzeuge().get(id), v = Math.hypot(s.x, s.y);
      if (!o || v < 8) { this._stoesse.delete(id); continue; }
      const p = o.gesteuert || !Number.isFinite(o.mx) ? ['x', 'y'] : ['mx', 'my'], x = o[p[0]] + s.x * dt, y = o[p[1]] + s.y * dt;
      if (this._frei('stadt', x, y)) { o[p[0]] = x; o[p[1]] = y; }
      const rest = Math.exp(-5 * dt); s.x *= rest; s.y *= rest;
    }
  }

  // ---------- Tank ----------
  _verbrauch(a, weg, dt) {
    if (a.tank <= 0) return;
    const vorher = a.tank, gas = klemm(a.schub / AUTOS[a.art].zug, 0, 1);
    a.tank = Math.max(0, a.tank - (weg * JE_PX + (0.25 + gas) * JE_SEKUNDE * dt * (weg > 0 ? 1 : 0.2)) * AUTOS[a.art].durst);
    if (a.tank <= 0) this._melden('Der Tank ist leer. Kanister holen oder abschleppen lassen.', 'schlecht');
    else if (vorher > 0.15 && a.tank <= 0.15) this._melden('Der Tank ist fast leer. Zeit für eine Tankstelle.');
  }
  _tankstellen() { const orte = this._karte().orte || {}; return Object.keys(orte).filter(o => /^tankstelle(_\d+)?$/.test(o)).map(o => orte[o]); }
  _tankstelleBei(p) { return p.karte === 'stadt' && this._tankstellen().some(o => abstand(o, p) < AN_DER_SAEULE); }
  _tankKosten(a) { return Math.ceil((1 - a.tank) * AUTOS[a.art].tankpreis - 1e-6); }
  _geldDa() { const k = this.imperium.konto; return Math.max(0, Math.floor(zahl(k.geld))) + Math.max(0, Math.floor(zahl(k.bank))); }
  // Erst bar, der Rest vom Bankkonto
  _bezahlen(preis) {
    const k = this.imperium.konto;
    if (this._geldDa() < preis) return false;
    const bar = Math.min(preis, Math.max(0, Math.floor(zahl(k.geld))));
    k.geld = zahl(k.geld) - bar; k.bank = zahl(k.bank) - (preis - bar);
    return true;
  }
  _tankenGesperrt(a) {
    if (!a) return 'Kein Auto in der Nähe.';
    if (this.kontrolle || this.verfolgung) return 'Nicht jetzt.';
    if (a.tempo > 20) return 'Erst anhalten.';
    if (!this._tankstelleBei(a)) return 'Fahr zu einer Tankstelle.';
    if (this._tankKosten(a) < 1) return 'Der Tank ist voll.';
    return this._geldDa() < 1 ? 'Kein Geld' : null;
  }
  _tanken(d) {
    const a = this._autoNah(d.auto, AN_DER_SAEULE), grund = this._tankenGesperrt(a);
    if (grund) return nein(grund);
    const voll = this._tankKosten(a), betrag = Math.min(voll, this._geldDa(), d.betrag == null ? voll : Math.floor(zahl(d.betrag)));
    if (betrag < 1 || !this._bezahlen(betrag)) return nein('Dafür gibt es keinen Tropfen.');
    a.tank = betrag >= voll ? 1 : Math.min(1, a.tank + betrag / AUTOS[a.art].tankpreis);
    return ja(`Getankt für ${dollar(betrag)}, Tank ${Math.round(a.tank * 100)} %.`);
  }
  _schleppenGesperrt(a) {
    if (!a || a.verliehen) return 'Kein Auto in der Nähe.';
    if (this.kontrolle || this.verfolgung || a.unfall) return 'Nicht jetzt.';
    if (a.schleppt > 0) return 'Der Abschleppwagen ist unterwegs.';
    if (a.tempo > 20) return 'Erst anhalten.';
    if (a.tank > 0.03 && a.zustand >= 25) return 'Das Auto fährt noch.';
    if (a.karte !== 'stadt') return 'Hierher kommt kein Abschleppwagen.';
    return this._geldDa() < SCHLEPPEN ? 'Zu wenig Geld' : null;
  }
  // Leer geht es zur nächsten Tankstelle, kaputt zum Autohaus
  _geschleppt(a) {
    a.schleppt = 0;
    const ziele = a.tank <= 0.03 ? this._tankstellen() : [this._ort('autohaus')].filter(Boolean);
    const o = ziele.sort((p, q) => abstand(p, a) - abstand(q, a))[0];
    if (a.verliehen || !o || this.verfolgung || this.kontrolle) return;
    const p = this._parkplatz('stadt', o);
    this._halt(a); a.x = p.x; a.y = p.y; a.unfall = null; a.tank = Math.max(a.tank, 0.05);
    if (this.auto === a) { this.imperium.ich.x = a.x; this.imperium.ich.y = a.y; }
    this._melden(`Dein Auto steht jetzt hier: ${o.name || 'Tankstelle'}.`, 'gut');
  }
  // Eigene Leute verbrauchen genauso und tanken selbst, bevor es knapp wird
  _leiheTick(a) {
    if (a.verliehen) { a.leihe ||= { x: a.x, y: a.y }; return; }
    if (!a.leihe) return;
    const weg = abstand(a, a.leihe) * 1.3;
    a.leihe = null;
    a.tank = Math.max(0.05, a.tank - weg * (JE_PX + 0.7 * JE_SEKUNDE / 200) * AUTOS[a.art].durst);
    if (a.tank < 0.3 && this._bezahlen(this._tankKosten(a))) a.tank = 1;
  }

  // ---------- Verkehrsregeln ----------
  _regeln(a, dt) {
    if (this._verstoss && (this._verstoss.rest -= dt) <= 0) this._verstoss = null;
    if (a.karte !== 'stadt') return;
    const karte = this._karte(), limit = this._limitBei(a);
    let an = null;
    for (const m of karte.ampeln || []) {
      if (Math.abs(m.x - a.x) > 48 || Math.abs(m.y - a.y) > 48) continue;
      an = m;
      if (this._ampelIn !== m && a.tempo > 40 && !this.verfolgung) {
        const phase = (this.welt.ampelPhase || ampelErsatz)(m, this._zeit());
        if (phase[Math.abs(a.vx) >= Math.abs(a.vy) ? 'waagrecht' : 'senkrecht'] === 'rot') this._verstoss = { grund: 'Rotlicht', chance: 0.6, rest: 3 };
      }
      break;
    }
    this._ampelIn = an;
    const zone = (karte.sperrgebiete || []).find(z => inZone(a, z));
    if (zone) {
      this._verstoss = { grund: 'Sperrgebiet', chance: 0.8, rest: 2 };
      if (this._sperrGemeldet !== zone || this._sperrRuhe <= 0) this._melden(`Hier darfst du nicht fahren: ${zone.grund}.`, 'schlecht');
      this._sperrGemeldet = zone; this._sperrRuhe = 20;
    } else this._sperrRuhe -= dt;
    const schnell = limit && a.tempo > limit * 1.12 && (a.grund === 'haupt' || a.grund === 'schnell');
    for (const f of this._fallen) {
      if (f.ruhe > 0) { f.ruhe -= dt; continue; }
      if (!schnell || Math.abs(f.x - a.x) > 70 || Math.abs(f.y - a.y) > 70) continue;
      f.ruhe = 25;
      this._geblitzt(f, a.tempo / limit);
    }
  }

  _mautstelle(a) {
    const m = a.karte === 'stadt' && this._ort('maut');
    if (!m) return;
    const d = abstand(a, m), s = this._maut;
    if (d > 1300) { s.nah = s.bezahlt = false; return; }
    if (a.grund !== 'schnell') return;
    const ruhig = !this.kontrolle && !this.verfolgung;
    if (d < 1100 && !s.nah) {
      s.nah = true;
      if (ruhig && this._z() < 0.12 + this._chance(a, 0, null) * 0.9) this._kontrolleStart(null, 'Mautkontrolle', m);
      else this._melden('Mautstelle voraus: langsam durchfahren.');
    }
    if (d < 95 && !s.bezahlt) {
      s.bezahlt = true;
      const k = this.imperium.konto, preis = 10, topf = zahl(k.bank) >= preis ? 'bank' : zahl(k.geld) >= preis ? 'geld' : null;
      if (topf) { k[topf] -= preis; this._effekt({ typ: 'geld', x: a.x, y: a.y, text: `-${preis} $` }); } else this._neueVorladung(40, 'Maut nicht bezahlt');
      if (a.tempo > 300 && ruhig) this._kontrolleStart(null, 'durch die Maut gerast', m);
    }
  }

  // Sperren aus logistik.js: Wer sie rechtzeitig sieht, kann noch umdrehen
  _sperren(a) {
    if (this.kontrolle || this.verfolgung || a.karte !== 'stadt') return;
    for (const s of this.imperium.logistik?.sperren || []) {
      const d = abstand(s, a);
      if (d > 520 || !this._sicht('stadt', s, a)) continue;
      if (this._sperreFrei === s && this._sperreRuhe > 0) continue;
      if ((s.x - a.x) * a.vx + (s.y - a.y) * a.vy < 0.7 * d * a.tempo || a.tempo < 20) continue;
      this._sperreFrei = s; this._sperreRuhe = 40;
      const militaer = zahl(this.imperium.einsatzstufe?.(s.viertel)) >= 4;
      if (militaer && zahl(this.imperium.gunst?.militaer) > 0) { this._melden('An der Sperre kennt man dich. Du wirst durchgewinkt.', 'gut'); continue; }
      return this._kontrolleStart(null, militaer ? 'Militärkontrolle' : 'Straßensperre', s);
    }
  }

  _chance(a, tempo, streife) {
    const k = this.imperium.konto;
    const p = (LogistikModul.kontrollChance || chanceErsatz)({
      tempo, limit: this._limitBei(a) || 1e9, fahndung: zahl(k.fahndung), verdacht: 0, ansehen: zahl(k.ansehen), laune: streife?.laune || 'gemuetlich',
      auffaellig: Math.min(1, AUTOS[a.art].auffaellig + (a.gesucht > 0 ? 0.5 : 0)), gunst: this._gunst() ? zahl(this.imperium.gunst.polizei) : 0,
      vorladung: this.vorladungen.some(v => v.ueberfaellig), hitze: this._hitze(),
    });
    return klemm(zahl(p, 0.05) + (a.gesucht > 0 ? 0.3 : 0), 0.01, 0.98);
  }

  // Jede Streife würfelt einmal je Begegnung. Wer erst danach zu schnell wird, kann mit demselben Wurf noch auffallen.
  _streifenSchauen(dt) {
    const a = this.auto;
    for (const [id, b] of this._begegnungen) if ((b.weg += dt) > 8) this._begegnungen.delete(id);
    if (this.kontrolle || this.verfolgung || a.karte !== 'stadt') return;
    if (this._sperreRuhe > 0) this._sperreRuhe -= dt;
    if (this._ruhe > 0) { this._ruhe -= dt; return; }
    this._sperren(a);
    if (this.kontrolle) return;
    const limit = this._limitBei(a), schnell = limit && a.tempo > limit * 1.12;
    const schau = (o, weite, fuss) => {
      if (Math.abs(o.x - a.x) > weite || Math.abs(o.y - a.y) > weite || abstand(o, a) > weite || !this._sicht('stadt', o, a)) return false;
      let b = this._begegnungen.get(o.id);
      if (!b) this._begegnungen.set(o.id, b = { wurf: this._z(), weg: 0 });
      b.weg = 0;
      let p = this._chance(a, a.tempo, o), grund = schnell ? 'zu schnell' : 'Zufallskontrolle';
      const soldat = o.art === 'soldat' || o.art === 'militaer';
      if (soldat) { p = zahl(this.imperium.gunst?.militaer) > 0 ? 0.2 : 0.9; grund = 'Militärkontrolle'; }
      if (this._verstoss && this._verstoss.chance > p) { p = this._verstoss.chance; grund = this._verstoss.grund; }
      if (b.wurf >= (fuss && !soldat ? p * 0.5 : p)) return false;
      this._kontrolleStart(fuss ? null : o, grund, o);
      return true;
    };
    for (const o of this._fahrzeuge().values()) {
      if (!freieStreife(o)) continue;
      if (schau(o, zahl(o.sicht, SICHT), false)) return;
    }
    for (const f of this.imperium.figuren.values()) if ((f.art === 'polizist' || f.art === 'soldat' && this._militaer()) && f.karte === 'stadt' && f.animation !== 'liegen' && schau(f, 180, true)) return;
  }

  // ---------- Kontrolle ----------
  // Gekaufte Gefälligkeit aus spitzel.js: true = hilft wirklich, false = Geld genommen und trotzdem hingeschaut, null = keine
  _gefallen(art, viertel, ziel) {
    const s = this.imperium.spitzel;
    const d = s?.dienste?.find?.(x => x.art === art && x.rest > 0 && (!x.ziel || x.ziel === ziel || x.ziel === viertel));
    return d ? s.dienstVerbraucht(d) === true : null;
  }

  _kontrolleStart(streife, grund, ort) {
    if (grund !== 'Unfall') {
      const sperre = grund === 'Straßensperre' || grund === 'Militärkontrolle';
      const hilft = this._gefallen(sperre ? 'durchfahrt' : 'wegschauen', this._viertel(ort), streife?.id ?? null);
      if (hilft) {
        if (ort.id != null) this._begegnungen.set(ort.id, { wurf: 1, weg: -60 });
        this._ruhe = 12;
        return this._melden(sperre ? 'An der Sperre winkt dich jemand durch. Gut investiertes Geld.' : 'Der Beamte erkennt dein Auto und schaut weg.', 'gut');
      }
      if (hilft === false) this._melden('Er kennt dich, hat dein Geld genommen und hält dich trotzdem an.', 'schlecht');
    }
    const harmlos = grund.endsWith('kontrolle') || grund === 'Straßensperre';
    if (streife) this._uebernehmen(streife);
    this.kontrolle = {
      phase: 'warnung', rest: 4 + this._z() * 2, grund, wer: ort.id ?? null, streife: streife?.id ?? null, posten: streife ? null : { x: ort.x, y: ort.y }, halten: false, unsichtbar: 0,
      fern: !streife && !!this.auto && abstand(ort, this.auto) > 380, // Posten, auf den man erst zufährt
      preis: Math.round((120 + zahl(this.imperium.konto.fahndung) * 7 + (harmlos ? 0 : 100)) * (1 + this._hitze() / 50) * (this._gunst() ? 0.05 : 0.1)) * 10,
      laune: streife?.laune || (grund === 'Militärkontrolle' ? 'streng' : 'gemuetlich'), anzeige: !harmlos,
    };
    this._melden(streife ? `Blaulicht hinter dir (${grund}). Anhalten, schmieren oder fliehen?` : `Ein Beamter winkt dich gleich raus (${grund}).`, 'schlecht');
  }

  _kontrolleEnde() {
    const k = this.kontrolle, s = k?.streife;
    this.kontrolle = null;
    // Danach ist erst einmal Ruhe, und derselbe Beamte hält einen nicht gleich noch einmal an
    if (k) { this._ruhe = 6; if (k.wer != null) this._begegnungen.set(k.wer, { wurf: 1, weg: -60 }); }
    if (s != null && !this.verfolgung) this._freigeben(s);
  }

  _kontrolleTick(dt) {
    const k = this.kontrolle, a = this.auto;
    const o = k.streife != null ? this._fahrzeuge().get(k.streife) : k.posten;
    if (!a || !o) return this._kontrolleEnde();
    k.rest = Math.max(0, k.rest - dt);
    if (k.streife != null) this._streifeFahren(o, a, dt, Math.max(230, a.tempo * 0.98), 62);
    if (k.phase === 'pruefung') { if (k.rest <= 0) this._pruefen(); return; }
    const d = abstand(o, a);
    if (k.fern) {
      k.naechste = Math.min(k.naechste ?? d, d);
      if (d > k.naechste + 250) {
        // Vorbeigerauscht ist Flucht, vorher umgedreht nur auffällig
        if (k.naechste < 170) return this._fluchtStart();
        this._melden('Du drehst vor der Kontrolle ab. Das fällt auf.');
        this._fahndung(3, 'vor der Kontrolle umgedreht');
        return this._kontrolleEnde();
      }
      if (a.tempo < 12 && d < 230 && (k.phase === 'anhalten' || k.halten)) { k.phase = 'pruefung'; k.rest = 2.5; return this._melden('Der Beamte schaut sich dein Auto an ...'); }
      if (d < 230 && k.phase === 'warnung') { k.phase = 'anhalten'; k.rest = 3.5; this._melden('Anhalten!', 'schlecht'); }
      return;
    }
    // Wer außer Sicht kommt, bevor es ernst wird, hat Glück gehabt
    k.unsichtbar = d > 330 && !this._sicht('stadt', o, a) ? k.unsichtbar + dt : 0;
    if (k.unsichtbar > 1.5) {
      if (k.posten) a.gesucht = Math.max(a.gesucht, 60);
      this._melden(k.posten ? 'Du bist einfach weitergefahren. Er gibt dein Auto über Funk durch.' : 'Die Streife hat dich verloren.', k.posten ? 'schlecht' : 'gut');
      this._fahndung(k.posten ? 5 : 2, 'ausgewichen');
      return this._kontrolleEnde();
    }
    if (a.tempo < 12 && (k.halten || k.phase === 'anhalten') && (k.posten || d < 130 || k.rest <= 0)) {
      k.phase = 'pruefung'; k.rest = 2.5;
      return this._melden('Der Beamte schaut sich dein Auto an ...');
    }
    if (k.rest > 0) return;
    if (k.phase === 'warnung') { k.phase = 'anhalten'; k.rest = 3.5; this._melden('Rechts ranfahren!', 'schlecht'); } else if (a.tempo >= 12 && !k.halten) this._fluchtStart();
  }

  suchChance() {
    const k = this.imperium.konto, v = this.kontrolle;
    const p = 0.22 + zahl(k.fahndung) * 0.005 + (this.auto ? AUTOS[this.auto.art].auffaellig * 0.2 : 0) + (this.vorladungen.some(x => x.ueberfaellig) ? 0.2 : 0) + (v?.posten ? 0.15 : 0) + (v?.grund === 'Militärkontrolle' ? 0.3 : 0) + this._hitze() * 0.002 + (v?.laune === 'streng' ? 0.15 : v?.laune === 'muede' ? -0.1 : 0);
    return klemm(p * (1 - zahl(k.ansehen) * 0.004) * (this._gunst() ? 0.4 : 1), 0.05, 0.95);
  }

  _pruefen(sicher = false) {
    const k = this.kontrolle, gefunden = sicher || this._z() < (k.sicher || this.suchChance());
    if (k.anzeige) this._neueVorladung(90, k.grund);
    this._kontrolleEnde();
    // Eine Delle zum gesuchten Kennzeichen passt zu gut
    const spur = this.auto?.spur;
    if (spur?.gesehen && !this.notfaelle.some(n => n.auto === this.auto.id && !n.weg)) return this._festnahme('Fahrerflucht', spur.tot ? 25 : 12, spur.tot ? 8 : 4);
    if (spur && !gefunden) { this._fahndung(4, 'auffällige Delle'); return this._melden('Papiere in Ordnung. Aber die Delle hat er sich notiert.', 'schlecht'); }
    if (!gefunden) return this._melden('Papiere in Ordnung, gute Fahrt.', 'gut');
    this._durchsuchen();
  }

  _durchsuchen() {
    const r = this.auto.kofferraum, i = this.imperium, k = i.konto;
    if (r.buendel.length) return this._festnahme('Bündel im Kofferraum', 45, 18);
    const ware = r.ware + zahl(k.ware), bar = r.geld + zahl(k.geld), weg = [];
    let plus = ware > 0 ? Math.min(28, 8 + ware * 0.5) : 0;
    if (ware > 0 && zahl(k.fahndung) + plus >= 95) return this._festnahme('Schnee gefunden', plus, 6);
    if (ware > 0) { r.ware = 0; k.ware = 0; weg.push(`${ware} Schnee`); }
    if (r.waffe !== 'keine' || bewaffnet(i.ich)) { r.waffe = 'keine'; i.ich.waffe = 'keine'; plus += 7; weg.push('deine Waffe'); }
    if (bar > 2000 || ware > 0 && bar > 300) {
      const teil = bar > 2000 ? 0.5 : 0.3, ausAuto = Math.round(r.geld * teil), ausTasche = Math.round(zahl(k.geld) * teil);
      r.geld -= ausAuto; k.geld -= ausTasche; plus += 4; weg.push(dollar(ausAuto + ausTasche));
    }
    if (!weg.length) return this._melden('Der Beamte durchsucht alles und findet nichts.', 'gut');
    this._fahndung(plus, 'Kofferraum durchsucht');
    this._melden(`Durchsucht! Beschlagnahmt: ${weg.join(', ')}.`, 'schlecht');
  }

  _festnahme(grund, fahndung, ansehen) {
    const i = this.imperium, a = this.auto, k = i.konto, p = this._ort('polizei') || a;
    this._jagdEnde(); this._kontrolleEnde();
    a.kofferraum = { geld: 0, ware: 0, waffe: 'keine', buendel: [] };
    k.ware = 0; k.geld = Math.round(zahl(k.geld) * 0.6); i.ich.waffe = 'keine';
    const kaution = klemm(Math.round(150 + zahl(k.bank) * 0.05), 0, Math.max(0, zahl(k.bank)));
    k.bank = zahl(k.bank) - kaution;
    this._halt(a);
    const platz = this._parkplatz('stadt', p);
    a.x = platz.x; a.y = platz.y; a.gesucht = 0; a.unfall = null; a.spur = null;
    this.auto = null; this.vollgas = false; i.ich.x = p.x; i.ich.y = p.y;
    this._fahndung(fahndung, grund); this._ansehen(-ansehen);
    this._melden(`Festgenommen: ${grund}. Ware, Waffe und Kofferraum sind weg, Kaution ${dollar(kaution)}. Dein Auto steht vor der Wache.`, 'schlecht');
  }

  // ---------- Verfolgung ----------
  _uebernehmen(s) {
    s.gesteuert = 'fahren'; s.blaulicht = true; s.v = zahl(s.v);
    s.winkel = { rechts: 0, unten: Math.PI / 2, links: Math.PI, oben: -Math.PI / 2 }[s.richtung] ?? zahl(s.winkel);
  }
  _freigeben(id) {
    const s = this._fahrzeuge().get(id);
    if (!s) return;
    if (s.nurJagd) { this._fahrzeuge().delete(id); return; }
    s.gesteuert = null; s.blaulicht = false;
    for (const f of ['v', 'klemmt', 'spur', 'pfad', 'wandSeite', 'haken', 'schleudert', 'rutscht']) delete s[f];
  }

  _fluchtStart() {
    const a = this.auto, k = this.kontrolle;
    let id = k.streife;
    if (id == null) {
      // Am Posten steht ein Wagen bereit
      const s = this._fahrzeuge().get(k.wagen) || this._wagenStellen(this._freierPlatz('stadt', k.posten.x, k.posten.y) || k.posten, a);
      s.blaulicht = true; s.zustand = 'faehrt'; id = s.id;
    }
    this.kontrolle = null;
    this.verfolgung = { gesehen: true, ruhe: 0, streifen: [id], dauer: 0, spur: [{ x: a.x, y: a.y }], letzte: 0, unsichtbar: 0, nah: 0, verstaerkt: 0 };
    a.gesucht = 150;
    this._fahndung(9, 'vor der Polizei geflohen');
    this._melden('Du fliehst! Häng sie ab: um Ecken, außer Sicht.', 'schlecht');
  }

  _jagdEnde() {
    const v = this.verfolgung;
    this.verfolgung = null;
    if (v) for (const id of v.streifen) this._freigeben(id);
  }

  _jagdTick(dt) {
    const v = this.verfolgung, a = this.auto, alle = this._fahrzeuge();
    if (!a) return this._jagdEnde();
    v.dauer += dt;
    if (abstand(v.spur[v.spur.length - 1], a) > 36) v.spur.push({ x: a.x, y: a.y });
    v.streifen = v.streifen.filter(id => alle.has(id));
    let gesehen = false, naechste = Infinity;
    for (const id of v.streifen) {
      const s = alle.get(id), d = abstand(s, a), sieht = d < SICHT_JAGD && this._sicht('stadt', s, a);
      naechste = Math.min(naechste, d);
      let ziel = a;
      if (sieht) { gesehen = true; s.spur = v.spur.length - 1; s.pfad = null; } else {
        // Ohne Sicht folgt der Wagen der Spur bis zur letzten gesehenen Stelle und ein kleines Stück weiter
        const ende = Math.min(v.spur.length - 1, v.letzte + 3);
        s.spur = klemm(zahl(s.spur), 0, ende);
        while (s.spur < ende && abstand(s, v.spur[s.spur]) < 46) s.spur++;
        ziel = v.spur[s.spur];
        if (s.pfad?.length && abstand(s, s.pfad[0]) < 40) s.pfad.shift();
        if (s.pfad?.length) ziel = s.pfad[0];
      }
      // Schrecksekunde: der Beamte muss erst zurück ins Auto
      if (v.dauer < 1) continue;
      const tempo = STREIFE_TEMPO + zahl(this.imperium.konto.fahndung) * 0.8;
      this._streifeFahren(s, ziel, dt, sieht ? tempo : tempo * 0.6, sieht ? 40 : 20);
      if (s.klemmt > 1.2) { s.klemmt = 0; s.pfad = this.welt.weg?.('stadt', s, v.spur[Math.min(v.spur.length - 1, v.letzte)]) || null; }
    }
    if (gesehen) { v.letzte = v.spur.length - 1; v.unsichtbar = 0; } else v.unsichtbar += dt;
    v.gesehen = gesehen;
    const fahndung = zahl(this.imperium.konto.fahndung), noetig = 4.5 + fahndung * 0.035;
    v.ruhe = klemm(v.unsichtbar / noetig, 0, 1);
    if (!v.streifen.length || v.unsichtbar >= noetig && naechste > 300) {
      this._jagdEnde(); this._begegnungen.clear();
      this._zaehlen('entkommen');
      return this._melden('Abgehängt! Mit diesem Auto fällst du aber noch eine Weile auf.', 'gut');
    }
    // Wer steht, ist gefasst; wer sich lange nicht löst, wird abgedrängt
    const dran = naechste < 62 && v.dauer > 3;
    v.nah = dran && a.tempo < 80 ? v.nah + dt : dran && naechste < 44 && v.dauer > 20 ? v.nah + dt * 0.2 : Math.max(0, v.nah - dt);
    if (v.nah > 1.3) {
      const b = a.kofferraum.buendel.length > 0;
      return this._festnahme(b ? 'Flucht mit Bündel im Kofferraum' : 'Flucht vor der Polizei', b ? 45 : 15, b ? 18 : 5);
    }
    if (gesehen && v.dauer > 14 + v.verstaerkt * 14 && v.streifen.length < (fahndung > 70 ? 3 : 2)) {
      v.verstaerkt++;
      let beste = null, bd = 1800;
      for (const s of alle.values()) if (freieStreife(s) && abstand(s, a) < bd) { bd = abstand(s, a); beste = s; }
      if (!beste) return;
      this._uebernehmen(beste); v.streifen.push(beste.id);
      beste.spur = v.letzte; beste.pfad = this.welt.weg?.('stadt', beste, a) || null;
      this._melden('Eine zweite Streife kommt dazu!', 'schlecht');
    }
  }

  _streifeFahren(s, ziel, dt, tempo, halt) {
    const d = abstand(s, ziel), diff = drehung(s.winkel, Math.atan2(ziel.y - s.y, ziel.x - s.x));
    const soll = d <= halt ? 0 : Math.min(tempo * (GELAENDE[this._grund('stadt', s.x, s.y)] ?? 0.4), 60 + d * 3) * (1 - 0.75 * Math.min(1, Math.abs(diff)));
    // Enge Haken bei hohem Tempo bringen den Streifenwagen ins Schleudern: so hängt man ihn ab
    s.haken = Math.max(0, zahl(s.haken) - dt);
    if (this.verfolgung && !s.haken && s.v > 150 && Math.abs(diff) > 0.3) { s.haken = 3; if (this._z() < 0.7) s.schleudert = 2.4; }
    if (s.schleudert > 0) { s.schleudert -= dt; s.rutscht = s.schleudert > 0; s.v = Math.max(0, s.v - 420 * dt); if (d > halt) s.winkel = drehung(0, s.winkel + klemm(diff, -dt, dt)); }
    else s.v += klemm(soll - s.v, -600 * dt, 215 * dt);
    if (d > halt && !(s.schleudert > 0)) s.winkel = drehung(0, s.winkel + klemm(diff, -2.6 * dt, 2.6 * dt));
    if (s.v > 1 && !this._frei('stadt', s.x, s.y)) { const p = this._freierPlatz('stadt', s.x, s.y); if (p) { s.x = p.x; s.y = p.y; } }
    const x = s.x, y = s.y, wand = this._schieben(s, Math.cos(s.winkel) * s.v * dt, Math.sin(s.winkel) * s.v * dt, 'stadt');
    const echt = Math.hypot(s.x - x, s.y - y) / dt;
    if (wand) s.v = Math.min(s.v, Math.max(50, echt));
    s.klemmt = wand && echt < 90 ? zahl(s.klemmt) + dt : Math.max(0, zahl(s.klemmt) - dt * 0.5);
    s.richtung = richtungAus(s.winkel);
  }

  // ---------- Radarfallen und Vorladungen ----------
  _fallenPruefen() {
    const tag = Math.floor(zahl(this.imperium.konto.tag));
    if (tag === this._fallenTag) return;
    if (this._fallenTag !== null) this._bekannt.clear();
    this._fallenTag = tag; this._fallen = [];
    const netz = this._karte().strassen, r = saatZufall(`radar|${this.imperium.saat ?? ''}|${tag}`);
    const knoten = new Map((netz?.knoten || []).map(k => [k.id, k]));
    const kanten = (netz?.kanten || []).filter(k => (k.art === 'haupt' || k.art === 'schnell') && knoten.has(k.von) && knoten.has(k.nach));
    const laenge = kanten.map(k => abstand(knoten.get(k.von), knoten.get(k.nach))), summe = laenge.reduce((a, b) => a + b, 0);
    const anzahl = 5 + Math.floor(r() * 3), maut = this._ort('maut');
    for (let v = 0; v < 200 && summe > 0 && this._fallen.length < anzahl; v++) {
      let w = r() * summe, i = 0;
      while (i < kanten.length - 1 && (w -= laenge[i]) > 0) i++;
      const a = knoten.get(kanten[i].von), b = knoten.get(kanten[i].nach), t = 0.2 + r() * 0.6;
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, ruhe: 0 };
      if (this._fallen.some(f => abstand(f, p) < 450) || maut && abstand(maut, p) < 400) continue;
      this._fallen.push(p);
    }
    // Mobile Kontrollen auf der Schnellstraße, ebenfalls jeden Tag woanders und verborgen
    for (const p of this._posten) this._postenWeg(p);
    this._posten = [];
    const schnelle = kanten.filter(k => k.art === 'schnell' && abstand(knoten.get(k.von), knoten.get(k.nach)) > 90);
    for (let v = 0; v < 120 && schnelle.length && this._posten.length < 2; v++) {
      const k = schnelle[Math.floor(r() * schnelle.length)], a = knoten.get(k.von), b = knoten.get(k.nach);
      const p = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, wagen: null, gefragt: false };
      if (this._posten.some(q => abstand(q, p) < 1500) || maut && abstand(maut, p) < 1500) continue;
      const l = abstand(a, b), ab = [70, -70].map(d => ({ x: p.x - (b.y - a.y) / l * d, y: p.y + (b.x - a.x) / l * d })).find(q => this._frei('stadt', q.x, q.y));
      this._posten.push({ ...p, ...(ab || {}) });
    }
    this._radarZeigen();
  }
  _postenWeg(p) {
    const s = p.wagen != null && this._fahrzeuge().get(p.wagen);
    if (s && s.nurJagd && !this.verfolgung?.streifen.includes(p.wagen)) this._fahrzeuge().delete(p.wagen);
    p.wagen = null;
  }
  // Der Wagen am Straßenrand ist zu sehen, sobald man in die Nähe kommt. Winkt er, bleibt Zeit zum Bremsen oder Wenden.
  _postenTick(a) {
    if (a.karte !== 'stadt') return;
    for (const p of this._posten) {
      const d = abstand(a, p);
      if (d > 1500) { if (p.wagen != null) { this._postenWeg(p); p.gefragt = false; } continue; }
      if (p.wagen == null && !p.gefragt) p.wagen = this._wagenStellen(p, a).id;
      if (d > 1000 || p.gefragt || a.grund !== 'schnell' || (p.x - a.x) * a.vx + (p.y - a.y) * a.vy < 0.3 * d * a.tempo || a.tempo < 20) continue;
      p.gefragt = true;
      if (this.kontrolle || this.verfolgung) continue;
      if (this._z() < 0.16 + this._chance(a, a.tempo, null)) { this._postenWeg(p); this._kontrolleStart(null, 'Zufallskontrolle', p); if (this.kontrolle) this.kontrolle.wagen = p.wagen = this._wagenStellen(p, a).id; }
    }
  }
  _wagenStellen(p, a) {
    const s = { id: `jagd${this._nr++}`, art: 'streife', x: p.x, y: p.y, richtung: a.richtung, winkel: a.winkel, besitzer: 'polizei', ladung: 0, route: [], ziel: null, zustand: 'wartet', warnung: null, wache: null, laune: 'streng', gesteuert: 'fahren', blaulicht: false, nurJagd: true, v: 0 };
    this._fahrzeuge().set(s.id, s);
    return s;
  }
  _radarZeigen() { this.radar = [...this._bekannt].filter(n => this._fallen[n]).map(n => ({ x: this._fallen[n].x, y: this._fallen[n].y, grund: 'Radarfalle' })); }
  // Für spitzel.js und Polizei-Gunst: markiert bis zu `anzahl` echte Fallen von heute
  fallenAufdecken(anzahl = 1) {
    let n = 0;
    for (let i = 0; i < this._fallen.length && n < anzahl; i++) if (!this._bekannt.has(i)) { this._bekannt.add(i); n++; }
    if (n) this._radarZeigen();
    return n;
  }
  _geblitzt(f, faktor) {
    this._bekannt.add(this._fallen.indexOf(f)); this._radarZeigen();
    this._effekt({ typ: 'blitz', x: f.x, y: f.y });
    this._neueVorladung(50 + Math.min(300, (faktor - 1) * 220), 'geblitzt');
  }
  _neueVorladung(grundpreis, grund) {
    const heute = Math.floor(this._tag());
    if (heute - this._blitzerTag > 4) this._blitzer = 0;
    this._blitzerTag = heute;
    const bussgeld = Math.round(grundpreis * (1 + 0.4 * Math.min(8, this._blitzer)) / 10) * 10;
    this._blitzer++;
    if (this.vorladungen.length >= 8) this.vorladungen[7].bussgeld = Math.min(20000, this.vorladungen[7].bussgeld + bussgeld);
    else this.vorladungen.push({ id: `v${this._nr++}`, bussgeld, frist: FRIST, bis: this._tag() + FRIST, ueberfaellig: false, grund });
    this._melden(`${grund === 'geblitzt' ? 'Geblitzt!' : `Anzeige: ${grund}.`} ${dollar(bussgeld)} Bußgeld, ${FRIST} Tage Zeit. Zahlen auf der Wache.`, 'schlecht');
  }

  wachRisiko() {
    const i = this.imperium, k = i.konto;
    const p = (bewaffnet(i.ich) ? 0.35 : 0) + (k.ware > 0 ? 0.35 : 0) + (k.geld > 2000 ? 0.15 : 0);
    return p ? klemm(p + zahl(k.fahndung) * 0.003, 0, 0.9) * (this._gunst() ? 0.4 : 1) : 0;
  }
  // Einmal je Besuch wird gewürfelt, ob man durchsucht wird. Liefert einen Text, wenn man gar nicht hineinkann.
  _wacheBetreten() {
    const i = this.imperium, k = i.konto, p = this._ort('polizei');
    if (this.auto) return 'Steig erst aus.';
    if (!p || i.ich.karte !== 'stadt' || abstand(i.ich, p) > 130) return 'Dafür musst du zur Wache.';
    if (this._wacheRuhe > 0) return null;
    this._wacheRuhe = 60;
    if (this._z() >= this.wachRisiko()) return null;
    const weg = [];
    let plus = 0;
    if (k.ware > 0) { weg.push(`${k.ware} Schnee`); plus += 14; k.ware = 0; }
    if (bewaffnet(i.ich)) { weg.push('deine Waffe'); plus += 8; i.ich.waffe = 'keine'; }
    if (k.geld > 2000) { const b = Math.round((k.geld - 1000) / 2); weg.push(dollar(b)); plus += 4; k.geld -= b; }
    this._fahndung(plus, 'auf der Wache durchsucht');
    this._melden(`Am Eingang durchsucht! Weg: ${weg.join(', ')}.`, 'schlecht');
    return null;
  }

  // ---------- Bündel ----------
  buendelNeu({ x, y, karte = 'stadt', opfer = 'Unbekannt', von = 'ich' } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    if (this.buendel.size >= MAX_BUENDEL) this.buendel.delete(this.buendel.keys().next().value);
    const b = { id: `bu${this._nr++}`, x, y, karte, opfer: String(opfer).slice(0, 40), zeit: this._tag(), alter: 0, von: String(von).slice(0, 40) };
    this.buendel.set(b.id, b);
    return b;
  }
  _zeuge(ort, k, weite = 220, ohne = null) {
    for (const f of this.imperium.figuren.values()) {
      if (f === this.imperium.ich || f === ohne || f.besitzer === 'ich' || f.karte !== k || f.animation === 'liegen' || f.drinnen || f.imFahrzeug) continue;
      if (Math.abs(f.x - ort.x) < weite && Math.abs(f.y - ort.y) < weite && abstand(f, ort) < weite && this._sicht(k, f, ort)) return f;
    }
    if (k === 'stadt') for (const s of this._fahrzeuge().values()) if (s.art === 'streife' && abstand(s, ort) < SICHT && this._sicht(k, s, ort)) return s;
    return null;
  }
  _wagenBei(p, weite) {
    let beste = null;
    for (const a of this.autos.values()) if (!a.verliehen && a.karte === (p.karte || 'stadt') && abstand(a, p) < weite) { beste = a; weite = abstand(a, p); }
    return beste;
  }
  _vorgangTick(dt) {
    if (this.vorgang.typ === 'helfen') return this._helfenTick(dt);
    if (this.vorgang.typ === 'graben' || this.vorgang.typ === 'versenken') return this._ablegenTick(dt);
    const v = this.vorgang, i = this.imperium, a = this.autos.get(v.auto), b = v.typ === 'laden' ? this.buendel.get(v.id) : null;
    if (!a || this.auto || v.typ === 'laden' && !b || abstand(i.ich, v) > 40) { this.vorgang = null; return; }
    v.schau -= dt;
    const z = v.schau <= 0 ? this._zeuge(v, i.ich.karte) : null;
    if (v.schau <= 0) v.schau = 0.25;
    if (z) {
      this.vorgang = null;
      if (['streife', 'polizist', 'soldat'].includes(z.art)) { this._fahndung(22, 'mit Bündel gesehen'); return this._melden('Die Polizei hat dich gesehen! Weg hier.', 'schlecht'); }
      if (this._z() < 0.4) { this._fahndung(9, 'Zeuge'); return this._melden('Jemand hat dich gesehen und ruft an.', 'schlecht'); }
      return this._melden('Da kommt jemand. Du brichst ab.', 'schlecht');
    }
    if ((v.rest -= dt) > 0) return;
    this.vorgang = null;
    if (v.typ === 'laden') {
      this.buendel.delete(b.id); a.kofferraum.buendel.push({ opfer: b.opfer, von: b.von });
      return this._melden('Im Kofferraum. Jetzt bloß keine Kontrolle.');
    }
    const n = a.kofferraum.buendel.length, oft = zahl(this._orteGenutzt[v.id]);
    a.kofferraum.buendel = [];
    this._orteGenutzt[v.id] = oft + n;
    this._zaehlen('aufgeraeumt', n);
    this._melden('Erledigt. Niemand hat etwas gesehen.', 'gut');
    if (this._z() < 0.04 * oft) { this._fahndung(8, 'Gerüchte'); this._melden('An dieser Stelle warst du zu oft. Es gibt Gerede.', 'schlecht'); }
  }
  _helfenTick(dt) {
    const v = this.vorgang, n = this.notfaelle.find(x => x.figur === v.id);
    if (!n || n.tot || n.gerufen || this.auto || abstand(this.imperium.ich, v) > 40) { this.vorgang = null; return; }
    n.rest = Math.max(n.rest, 5);
    if ((v.rest -= dt) > 0) return;
    this.vorgang = null;
    this._stehenBleiben(n);
    this._ansehen(3); this.imperium.kreise?.leumundPlus?.('hilfe');
    this._melden(`${n.name} ist versorgt, der Krankenwagen kommt. Die Leute haben gesehen, dass du geblieben bist.`, 'gut');
  }
  _gefunden(b, wer) { this.taten.fund(b, wer); }

  // ---------- Tragen und ablegen, überall ----------
  _tragenTick(dt) {
    const i = this.imperium, ich = i.ich, b = this.traegt;
    if (ich.leben <= 0 || ich.animation === 'liegen' || ich.karte !== b.karte || i.schicht) return this._ablegen();
    b.x = ich.x; b.y = ich.y;
    if ((this._tragBlick = zahl(this._tragBlick) - dt) > 0) return;
    this._tragBlick = 1;
    this.taten.gesehen({ x: ich.x, y: ich.y, karte: ich.karte }, 'tragen', { opfer: b.opfer, buendel: b.id });
  }
  _ablegen() {
    const b = this.traegt;
    this.traegt = null; this.vorgang = null;
    if (!b) return null;
    b.alter = 0;
    this.buendel.set(b.id, b);
    return b;
  }
  _ablegenTick(dt) {
    const v = this.vorgang, ich = this.imperium.ich, b = this.traegt;
    if (!b || b.id !== v.id || abstand(ich, v) > 40) { this.vorgang = null; return; }
    if ((v.schau -= dt) <= 0) {
      v.schau = 0.5;
      if (this.taten.gesehen({ x: v.x, y: v.y, karte: b.karte }, 'vergraben', { opfer: b.opfer, buendel: b.id })) { this.vorgang = null; return this._melden('Da ist jemand! Du brichst ab.', 'schlecht'); }
    }
    if ((v.rest -= dt) > 0) return;
    this.vorgang = null; this.traegt = null;
    const o = v.typ === 'graben' ? this._versteckBei() : null;
    this._zaehlen('aufgeraeumt', 1);
    if (o) this._orteGenutzt[o] = zahl(this._orteGenutzt[o]) + 1;
    else {
      if (this.verborgen.length >= MAX_VERBORGEN) this.verborgen.shift();
      this.verborgen.push({ ...b, x: v.x, y: v.y, alter: 0, zeit: this._tag(), im: v.typ === 'graben' ? 'erde' : 'wasser' });
    }
    this._melden(v.typ === 'graben' ? 'Die Erde ist wieder glatt.' : 'Es ist untergegangen.');
  }
  _wasserBei(p) {
    for (let i = 0; i < 12; i++) { const w = i / 6 * Math.PI, x = p.x + Math.cos(w) * 60, y = p.y + Math.sin(w) * 60; if (this._grund(p.karte, x, y) === 'wasser') return { x, y }; }
    return null;
  }
  // Wie frei der Ort liegt: 0 = ringsum Wände, 1 = von überall zu sehen
  _offen(p) {
    let n = 0;
    for (let i = 0; i < 8; i++) { const w = i / 4 * Math.PI; if (this._sicht(p.karte, p, { x: p.x + Math.cos(w) * 140, y: p.y + Math.sin(w) * 140 })) n++; }
    return n / 8;
  }
  // Grundbetrieb am Ort je Sekunde: Boden, Viertel, Sichtschutz, Hitze, laufende Suche
  _fundChance(b) {
    const o = VERSTECKE.some(v => this._ort(v, b.karte) && abstand(this._ort(v, b.karte), b) < 500);
    b.offen ??= this._offen(b);
    const viertel = this._viertel(b);
    return (o ? 0.0003 : (FUND[this._grund(b.karte, b.x, b.y)] ?? 0.0015) * (BELEBT.includes(viertel) ? 2.5 : 1) * (0.3 + 0.7 * b.offen))
      * (1 + klemm(zahl(this.imperium.hitze?.get?.(viertel)), 0, 100) / 60) * (this.taten.gesucht(b.opfer) ? 2.5 : 1);
  }
  /** Halber Satz zum Ort, nie eine Zahl. */
  eindruck() {
    const ich = this.imperium.ich, karte = this._karte(ich.karte);
    let leute = 0, fenster = 0;
    for (const f of this.imperium.figuren.values()) if (f !== ich && f.karte === ich.karte && !f.drinnen && f.besitzer !== 'ich' && abstand(f, ich) < 600) leute++;
    for (const t of karte.tueren ?? []) if (Math.abs(t.x - ich.x) < 260 && Math.abs(t.y - ich.y) < 260) fenster++;
    if (this._versteckBei()) return 'Hier kommt fast nie jemand her.';
    if (leute > 4) return 'Hier kommt ständig jemand vorbei.';
    if (fenster > 2) return 'Hier sind viele Fenster.';
    if (this.taten.grundVon(ich) === 'ich') return 'Hier gehört alles dir. Das wissen auch andere.';
    if (BELEBT.includes(this._viertel(ich))) return 'Gerade ist es ruhig. Gerade.';
    return this._grund(ich.karte, ich.x, ich.y) === 'wald' ? 'Nur Bäume.' : 'Hier ist es still.';
  }
  _tragenGesperrt(p, weite = 80) {
    const i = this.imperium, ich = i.ich;
    return this.auto ? 'Steig erst aus.' : this.traegt ? 'Du trägst schon eins.' : this.vorgang || i.schicht || ich.leben <= 0 ? 'Gerade geht das nicht.' : ich.karte !== (p.karte ?? 'stadt') || abstand(ich, p) > weite ? 'Du bist zu weit weg.' : null;
  }
  _grabenGesperrt() {
    if (this.vorgang) return 'Du bist schon dabei.';
    const ich = this.imperium.ich;
    return this._versteckBei() || GRABEN[this._grund(ich.karte, ich.x, ich.y)] ? null : 'Hier ist der Boden zu hart.';
  }
  _grabenStart(typ, dauer) {
    const ich = this.imperium.ich;
    this.vorgang = { typ, id: this.traegt.id, rest: dauer, dauer, schau: 0.25, x: ich.x, y: ich.y };
    return ja(`Es dauert ${dauer} Sekunden. ${this.eindruck()}`);
  }

  _jedeSekunde() {
    const jetzt = this._tag();
    this._fallenPruefen();
    if (this._gunst() && this._bekannt.size < 3) this.fallenAufdecken(3 - this._bekannt.size);
    for (const v of this.vorladungen) {
      v.frist = klemm(v.bis - jetzt, 0, FRIST);
      if (v.ueberfaellig || v.frist > 0) continue;
      v.ueberfaellig = true; v.bussgeld = Math.min(20000, Math.round(v.bussgeld * 0.15) * 10);
      this._fahndung(10, 'Vorladung verpasst');
      this._melden(`Frist verpasst! Streifen suchen jetzt nach dir, Bußgeld ${dollar(v.bussgeld)}.`, 'schlecht');
    }
    for (const b of this.buendel.values()) {
      if (++b.alter < 20 || this.vorgang?.id === b.id) continue;
      const z = this._zeuge(b, b.karte, 170), polizei = z && (z.art === 'streife' || z.art === 'polizist');
      if (this._z() < (polizei ? 0.12 : z ? 0.025 : this._fundChance(b))) this._gefunden(b, polizei ? 'Eine Streife' : z ? 'Ein Passant' : 'Ein Spaziergänger');
    }
    // Unter der Erde fast nie, im Wasser manchmal durch die Flut. Was ein paar Tage gehalten hat, hält meist weiter
    for (const b of [...this.verborgen]) if (this._z() < (b.im === 'wasser' ? 0.00012 : this._fundChance(b) * 0.02) * (++b.alter > 1440 ? 0.25 : 1)) this._gefunden(b, b.im === 'wasser' ? 'Die Flut' : 'Ein Hund');
    this.taten.sekunde();
    for (const h of [...this._helfer]) this._helferTick(h);
    this._abschleppen();
    for (const a of this.autos.values()) this._leiheTick(a);
  }

  // Falsch abgestellt und lange genug dort: abgeschleppt
  _abschleppen() {
    const wache = this._ort('polizei');
    for (const a of this.autos.values()) {
      if (!wache || a === this.auto || a.verliehen || a.unfall || a.karte !== 'stadt') continue;
      a.falsch = (this._karte().sperrgebiete || []).some(z => inZone(a, z)) ? a.falsch + 1 : 0;
      if (a.falsch < 45 || abstand(a, wache) < 400 || this._z() > 0.02) continue;
      a.falsch = 0;
      const p = this._parkplatz('stadt', wache);
      a.x = p.x; a.y = p.y;
      this._neueVorladung(80, 'im Sperrgebiet geparkt, Auto abgeschleppt');
      if (a.kofferraum.ware > 0 && this._z() < 0.3) { a.kofferraum.ware = 0; this._fahndung(12, 'Schnee im abgeschleppten Auto'); this._melden('Im abgeschleppten Auto lag Schnee. Jetzt nicht mehr.', 'schlecht'); }
    }
  }

  _helferTick(h) {
    const f = this.imperium.figuren.get(h.figur), b = this.buendel.get(h.id);
    const ende = () => { this._helfer.splice(this._helfer.indexOf(h), 1); if (f && h.vorher) f.auftrag = h.vorher; };
    if (!f || f.animation === 'liegen' || f.leben <= 0 || !b) { ende(); return; }
    h.zeit++;
    if (h.phase === 'hin') {
      if (abstand(f, b) < 110 || h.zeit > 150) { h.phase = 'weg'; h.zeit = 0; }
      return;
    }
    if (h.zeit < 12) return;
    ende();
    if (this._z() < 0.03 + (5 - klemm(zahl(f.werte?.loyalitaet, 3), 1, 5)) * 0.025) return this._gefunden(b, `${f.name} war zu langsam: Ein Passant`);
    this.buendel.delete(b.id);
    f.mitwisser = true;
    this._zaehlen('aufgeraeumt');
    this._melden(`${f.name} hat sich darum gekümmert und weiß jetzt Bescheid. Seine Loyalität zählt ab jetzt doppelt.`, 'gut');
  }

  // ---------- Befehle ----------
  _halt(a) { a.vx = a.vy = a.tempo = a.dreh = a.rueck = a.wandZeit = a.schub = a.benommen = 0; a.rutscht = a.bremst = false; }

  verlassen() {
    if (this.kontrolle || this.verfolgung) return false;
    this._ablegen();
    if (this.auto) this._aussteigen();
    return true;
  }
  _aussteigen() {
    const a = this.auto, ich = this.imperium.ich;
    let p = a;
    for (const w of [-Math.PI / 2, Math.PI / 2, Math.PI, 0]) {
      const q = { x: a.x + Math.cos(a.winkel + w) * 34, y: a.y + Math.sin(a.winkel + w) * 34 };
      if (this._frei(a.karte, q.x, q.y, 12)) { p = q; break; }
    }
    this._halt(a);
    ich.x = p.x; ich.y = p.y; this.auto = null; this.vollgas = false;
    if (this._strecke > 1500) this._zaehlen('gefahren');
    this._strecke = 0;
  }

  _autoNah(id, weite = 95) {
    const ich = this.imperium.ich;
    if (this.auto) return id == null || id === 'auto' || id === this.auto.id ? this.auto : null;
    const a = id != null && id !== 'auto' ? this.autos.get(id) : this._wagenBei(ich, weite);
    return a && !a.verliehen && a.karte === ich.karte && abstand(a, ich) <= weite ? a : null;
  }

  befehl(typ, daten) {
    const d = daten && typeof daten === 'object' ? daten : {}, i = this.imperium, ich = i.ich, k = i.konto;
    switch (typ) {
      case 'einsteigen': {
        if (this.auto) return nein('Du sitzt schon im Auto.');
        if (this.traegt) return nein('Damit in den Armen geht das nicht. Leg es erst in den Kofferraum.');
        if (this.vorgang || i.schicht || i.ich.leben <= 0) return nein('Gerade geht das nicht.');
        const a = this._autoNah(d.auto);
        if (!a) return nein('Du bist zu weit weg vom Auto.');
        this.auto = a; this._halt(a); a.falsch = 0; this._strecke = 0; this.vollgas = false; this._maut = { nah: false, bezahlt: false };
        ich.x = a.x; ich.y = a.y;
        return ja(`${AUTOS[a.art].name} gestartet.`);
      }
      case 'aussteigen':
        if (!this.auto) return nein('Du sitzt in keinem Auto.');
        if (this.kontrolle || this.verfolgung) return nein('Nicht jetzt, die Polizei ist an dir dran.');
        if (this.auto.tempo > 60) return nein('Erst anhalten.');
        this._aussteigen();
        return ja('Ausgestiegen.');
      case 'vollgas':
        if (!this.auto) return nein('Du sitzt in keinem Auto.');
        this.vollgas = typeof d.an === 'boolean' ? d.an : !this.vollgas;
        return ja(this.vollgas ? 'Vollgas, Tempolimit egal.' : 'Du hältst dich ans Tempolimit.');
      case 'autoKaufen': {
        const art = Object.hasOwn(AUTOS, d.art) ? AUTOS[d.art] : null, o = this._ort('autohaus');
        if (!art) return nein('Dieses Auto gibt es nicht.');
        if (!o || ich.karte !== 'stadt' || abstand(ich, o) > 140) return nein('Autos gibt es im Autohaus.');
        if (this.autos.size >= MAX_AUTOS) return nein('Mehr als sechs Autos brauchst du nicht.');
        const papiere = d.papiere !== false, topf = papiere ? 'bank' : 'geld', preis = this._autoPreis(d.art, papiere);
        if (!(k[topf] >= preis)) return nein(`Das kostet ${dollar(preis)}, und zwar ${papiere ? 'vom Bankkonto' : 'in bar'}.`);
        k[topf] -= preis;
        this._neuesAuto(d.art, o).papiere = papiere;
        return ja(`${art.name} ${papiere ? 'gekauft' : 'ohne Papiere gekauft'}. Steht vor der Tür.`);
      }
      case 'autoReparieren': {
        const a = this.autos.get(d.auto), o = this._ort('autohaus');
        if (!a) return nein('Dieses Auto hast du nicht.');
        if (a.zustand >= 99) return nein('Da ist nichts kaputt.');
        if (a.unfall || a.verliehen || this.kontrolle || this.verfolgung) return nein('Gerade geht das nicht.');
        const nah = o && a.karte === 'stadt' && abstand(a, o) < 420 && abstand(ich, o) < 420, preis = this._reparatur(a, nah);
        if (!nah && (this.auto === a || !this._autoNah(a.id))) return nein('Steig aus und stell dich daneben, oder fahr zum Autohaus.');
        if (!(k.bank >= preis)) return nein(`Das kostet ${dollar(preis)} vom Bankkonto.`);
        k.bank -= preis; a.zustand = 100; a.spur = null;
        return ja(`Repariert für ${dollar(preis)}.`);
      }
      case 'autoVerkaufen': {
        const a = this.autos.get(d.auto), o = this._ort('autohaus');
        if (!a || !o || a.karte !== 'stadt' || abstand(a, o) > 420 || ich.karte !== 'stadt' || abstand(ich, o) > 420) return nein('Bring das Auto zum Autohaus.');
        if (a === this.auto) return nein('Steig erst aus.');
        if (this.autos.size < 2) return nein('Dein letztes Auto behältst du.');
        if (!this._leer(a)) return nein('Räum erst den Kofferraum leer.');
        if (a.unfall || a.verliehen) return nein('Gerade geht das nicht.');
        const preis = this._altwert(a);
        this.autos.delete(a.id); k.bank = zahl(k.bank) + preis;
        return ja(`Verkauft für ${dollar(preis)}.`);
      }
      case 'kofferraum': return this._kofferraum(d);
      case 'tanken': return this._tanken(d);
      case 'kanisterKaufen':
        if (this.auto) return nein('Steig erst aus.');
        if (this.kanister) return nein('Du trägst schon einen.');
        if (ich.karte !== 'stadt' || !this._tankstelleBei(ich)) return nein('Kanister gibt es an der Tankstelle.');
        if (!this._bezahlen(KANISTER.preis)) return nein(`Das kostet ${dollar(KANISTER.preis)}.`);
        this.kanister = true;
        return ja('Ein voller Kanister. Zurück zum Auto.');
      case 'kanisterLeeren': {
        const a = this._autoNah(d.auto);
        if (!this.kanister) return nein('Du hast keinen Kanister.');
        if (!a) return nein('Du bist zu weit weg vom Auto.');
        if (a.tank > 1 - KANISTER.inhalt) return nein('Der Tank ist noch voll genug.');
        a.tank += KANISTER.inhalt; this.kanister = false;
        return ja(`Tank ${Math.round(a.tank * 100)} %. Das reicht bis zur Tankstelle.`);
      }
      case 'autoAbschleppen': {
        const a = this._autoNah(d.auto), grund = this._schleppenGesperrt(a);
        if (grund) return nein(grund);
        if (!this._bezahlen(SCHLEPPEN)) return nein(`Das kostet ${dollar(SCHLEPPEN)}.`);
        a.schleppt = 15;
        return ja('Der Abschleppwagen ist in 15 Sekunden da.');
      }
      case 'krankenwagen': {
        const n = this._notfallBei(d.figur, 330);
        if (!n) return nein('Hier braucht niemand Hilfe.');
        this._stehenBleiben(n);
        return ja('Der Krankenwagen ist unterwegs, die Polizei auch. Bleib hier.');
      }
      case 'ersteHilfe': {
        const n = this._notfallBei(d.figur, 95);
        if (!n || n.tot) return nein('Hier kannst du nicht helfen.');
        if (this.auto) return nein('Steig erst aus.');
        if (this.vorgang) return nein('Du bist schon dabei.');
        this.vorgang = { typ: 'helfen', id: n.figur, rest: 4, dauer: 4, x: ich.x, y: ich.y };
        return ja('Du bleibst da und hilfst.');
      }
      case 'kontrolleHalten':
        if (!this.kontrolle) return nein('Niemand will dich anhalten.');
        this.kontrolle.halten = true;
        return ja('Du fährst rechts ran.');
      case 'kontrolleSchmieren': return this._schmieren();
      case 'fliehen':
        // Mit einer fremden Fahrzeug-ID ist ein Laster aus logistik.js gemeint
        if (d.fahrzeug != null && d.fahrzeug !== 'auto' && !this.autos.has(d.fahrzeug)) return null;
      // falls through
      case 'kontrolleFliehen':
        if (!this.kontrolle || !this.auto) return nein('Vor wem willst du fliehen?');
        this._fluchtStart();
        return ja('Gib Gas!');
      case 'bussgeldZahlen': case 'bussgeldSchmieren': return this._bussgeld(typ, d);
      case 'buendelLaden': {
        const b = this.traegt && (d.id == null || d.id === this.traegt.id) ? this.traegt : this.buendel.get(d.id), grund = b ? this._ladenGesperrt(b) : 'Da liegt nichts.';
        if (grund) return nein(grund);
        if (b === this.traegt) this._ablegen();
        this.vorgang = { typ: 'laden', id: b.id, auto: this._wagenBei(b, 170).id, rest: 4, dauer: 4, schau: 0.25, x: ich.x, y: ich.y };
        return ja('Schnell jetzt, 4 Sekunden.');
      }
      case 'buendelTragen': {
        const b = this.buendel.get(d.id), grund = b ? this._tragenGesperrt(b) : 'Da liegt nichts.';
        if (grund) return nein(grund);
        this.buendel.delete(b.id); this.traegt = b; this._tragBlick = 0.5; b.offen = undefined;
        return ja('Schwer. Rennen und schießen geht so nicht.');
      }
      case 'buendelAusladen': {
        const a = this._autoNah(d.auto, 110), grund = !a?.kofferraum.buendel.length ? 'Da ist nichts drin.' : this._tragenGesperrt(a, 110);
        if (grund) return nein(grund);
        const r = a.kofferraum.buendel.pop();
        this.traegt = { id: `bu${this._nr++}`, x: ich.x, y: ich.y, karte: ich.karte, opfer: r.opfer, zeit: this._tag(), alter: 0, von: r.von }; this._tragBlick = 0.5;
        return ja('Schwer. Rennen und schießen geht so nicht.');
      }
      case 'buendelAblegen': {
        if (!this.traegt) return nein('Du trägst nichts.');
        this._ablegen();
        return ja(`Abgelegt. ${this.eindruck()}`);
      }
      case 'buendelVersenken': {
        if (!this.traegt) return nein('Du trägst nichts.');
        if (this.vorgang) return nein('Du bist schon dabei.');
        return this._wasserBei(ich) ? this._grabenStart('versenken', 3) : nein('Hier ist kein Wasser.');
      }
      case 'buendelVergraben': {
        if (this.traegt) { const nicht = this._grabenGesperrt(); return nicht ? nein(nicht) : this._grabenStart('graben', this._versteckBei() ? 8 : GRABEN[this._grund(ich.karte, ich.x, ich.y)]); }
        const o = this._versteckBei(), grund = this._vergrabenGesperrt(o);
        if (grund) return nein(grund);
        this.vorgang = { typ: 'vergraben', id: o, auto: this._ladung().id, rest: 8, dauer: 8, schau: 0.25, x: ich.x, y: ich.y };
        return ja('Es dauert 8 Sekunden. Hoffentlich kommt niemand.');
      }
      case 'aufraeumen': {
        const b = this.buendel.get(d.id), f = i.figuren.get(d.figur);
        if (!b) return nein('Da liegt nichts.');
        if (!f || f.besitzer !== 'ich' || f === ich || f.art !== 'laeufer' || f.karte !== b.karte) return nein('Dafür brauchst du einen eigenen Läufer in derselben Gegend.');
        if (this._helfer.some(h => h.id === b.id || h.figur === f.id)) return nein('Darum kümmert sich schon jemand.');
        if (!(k.geld >= 800)) return nein('Dafür will er 800 $ in bar.');
        k.geld -= 800;
        this._helfer.push({ id: b.id, figur: f.id, phase: 'hin', zeit: 0, vorher: f.auftrag || { typ: 'warten' } });
        f.auftrag = { typ: 'bewachen', x: b.x, y: b.y };
        return ja(`${f.name} macht sich auf den Weg.`);
      }
      default: return this.taten.befehl(typ, d);
    }
  }

  _schmieren() {
    const c = this.kontrolle, k = this.imperium.konto;
    if (!c || !this.auto) return nein('Hier ist niemand zum Schmieren.');
    if (!(k.geld >= c.preis)) return nein(`Dafür brauchst du ${dollar(c.preis)} in bar.`);
    const o = c.streife != null ? this._fahrzeuge().get(c.streife) : c.posten;
    if (!o || abstand(o, this.auto) > 230) return nein('Der Beamte ist noch zu weit weg.');
    k.geld -= c.preis;
    if (this._z() < (this._gunst() ? 0.97 : LAUNE_SCHMIERT[c.laune] ?? 0.7)) { this._kontrolleEnde(); return ja('Er steckt das Geld ein und schaut weg.'); }
    this._fahndung(6, 'Bestechung abgelehnt');
    this._halt(this.auto); this._pruefen(true);
    return nein('Er lässt sich nicht kaufen und macht den Kofferraum auf.');
  }

  _bussgeld(typ, d) {
    const k = this.imperium.konto, v = this.vorladungen.find(x => x.id === d.id), schmieren = typ === 'bussgeldSchmieren';
    if (!v) return nein('Diese Vorladung gibt es nicht.');
    const preis = schmieren ? this._schmierpreis(v) : v.bussgeld;
    if (!((schmieren ? k.geld : k.bank) >= preis)) return nein(schmieren ? `Dafür brauchst du ${dollar(preis)} in bar.` : `Das Bußgeld von ${dollar(preis)} geht nur vom Bankkonto.`);
    const grund = this._wacheBetreten();
    if (grund) return nein(grund);
    const raus = () => { this.vorladungen.splice(this.vorladungen.indexOf(v), 1); };
    if (!schmieren) { k.bank -= preis; raus(); return ja(`${dollar(preis)} bezahlt, Sache erledigt.`); }
    if (!(k.geld >= preis)) return nein('Nach der Durchsuchung reicht dein Bargeld nicht mehr.');
    k.geld -= preis;
    if (this._z() < this._schmierChance()) { raus(); return ja('Die Akte ist leider verloren gegangen.'); }
    v.bussgeld = Math.min(20000, Math.round(v.bussgeld * 0.15) * 10);
    this._fahndung(6, 'Bestechung auf der Wache');
    return nein(`Falscher Beamter. Das Geld ist weg und das Bußgeld steigt auf ${dollar(v.bussgeld)}.`);
  }
  _schmierpreis(v) { return Math.max(20, Math.round(v.bussgeld * 0.05) * 10); }
  _schmierChance() { return this._gunst() ? 0.95 : klemm(0.6 + zahl(this.imperium.konto.ansehen) * 0.003 - zahl(this.imperium.konto.fahndung) * 0.003, 0.2, 0.95); }

  _autoPreis(art, papiere) { return papiere ? AUTOS[art].preis : Math.round(AUTOS[art].preis * 0.14) * 10; }
  // Unterwegs kommt der Mechaniker, das kostet extra
  _reparatur(a, imAutohaus) { return Math.round((AUTOS[a.art].preis * 0.003 + 0.5) * (100 - a.zustand) / 10 + (imAutohaus ? 0 : 6)) * 10; }
  _altwert(a) { return Math.round(AUTOS[a.art].preis * 0.5 * (0.4 + a.zustand * 0.006) / 10) * 10; }
  stauraum(a) { return AUTOS[a.art].platz; }
  _leer(a) { const r = a.kofferraum; return !r.ware && !r.geld && !r.buendel.length && r.waffe === 'keine'; }
  // Wie viel davon passt noch in die Hände
  _tragbar(was) { return passen(this.imperium.konto, zahl(this.imperium.maxWare, 1e9), was); }
  _kofferraum(d) {
    const a = this._autoNah(d.auto), k = this.imperium.konto, ich = this.imperium.ich;
    if (!a) return nein('Kein Auto in der Nähe.');
    if (a.tempo > 20 || this.kontrolle || this.verfolgung) return nein('Nicht während der Fahrt.');
    const r = a.kofferraum, platz = AUTOS[a.art].platz, teile = [];
    // Positiv = einladen, negativ = herausnehmen
    const sorte = istSorte(d.sorte) ? d.sorte : null, name = sorte ? SORTEN[sorte].name : 'Ware';
    const ware = klemm(Math.trunc(zahl(d.ware)), -Math.min(Math.floor(davon(r, sorte)), this._tragbar(sorte ?? mischung(r))), Math.min(Math.floor(davon(k, sorte)), passen(r, platz, sorte ?? mischung(k))));
    const geld = klemm(Math.trunc(zahl(d.geld)), -r.geld, Math.max(0, Math.floor(zahl(k.geld))));
    if (ware) { if (ware > 0) umladen(k, r, ware, { sorte }); else umladen(r, k, -ware, { sorte }); teile.push(`${Math.abs(ware)} ${name} ${ware > 0 ? 'rein' : 'raus'}`); }
    if (geld) { r.geld += geld; k.geld -= geld; teile.push(`${dollar(Math.abs(geld))} ${geld > 0 ? 'rein' : 'raus'}`); }
    if (d.waffe === true && bewaffnet(ich) && r.waffe === 'keine') { r.waffe = ich.waffe; ich.waffe = 'keine'; teile.push('Waffe rein'); }
    if (d.waffe === false && r.waffe !== 'keine' && !bewaffnet(ich)) { ich.waffe = r.waffe; r.waffe = 'keine'; teile.push('Waffe raus'); }
    if (!teile.length) return nein(zahl(d.ware) > 0 && raumVon(mischung(r)) >= platz ? 'Der Kofferraum ist voll.' : zahl(d.ware) < 0 && r.ware ? 'Mehr kannst du nicht tragen.' : 'Da gibt es nichts umzuladen.');
    return ja(`Kofferraum: ${teile.join(', ')} (${Math.ceil(raumVon(mischung(r)))}/${platz}).`);
  }

  _ladenGesperrt(b) {
    const ich = this.imperium.ich;
    if (this.auto) return 'Steig erst aus.';
    if (this.vorgang) return 'Du bist schon dabei.';
    if (ich.karte !== b.karte || abstand(ich, b) > 90) return 'Du bist zu weit weg.';
    const a = this._wagenBei(b, 170);
    if (!a) return 'Dein Auto muss daneben stehen.';
    if (a.kofferraum.buendel.length >= AUTOS[a.art].buendel) return 'Im Kofferraum ist kein Platz mehr.';
    if (this._zeuge(ich, ich.karte)) return 'Da schaut jemand zu.';
    return null;
  }
  _ladung() { const ich = this.imperium.ich; return [...this.autos.values()].find(a => a.kofferraum.buendel.length && a.karte === ich.karte && abstand(a, ich) < 200); }
  _versteckBei() { const ich = this.imperium.ich; return VERSTECKE.find(o => this._ort(o, ich.karte) && abstand(this._ort(o, ich.karte), ich) < 260) || null; }
  _vergrabenGesperrt(o) {
    const ich = this.imperium.ich;
    if (this.auto) return 'Steig erst aus.';
    if (this.vorgang) return 'Du bist schon dabei.';
    if (!o) return 'Fahr dafür raus aus der Stadt: Wald, Sumpf oder Klippen.';
    if (!this._ladung()) return 'Dein Auto mit der Ladung muss in der Nähe stehen.';
    if (this._zeuge(ich, ich.karte)) return 'Hier ist noch jemand.';
    return null;
  }

  moeglich(id) {
    const i = this.imperium, ich = i.ich, k = i.konto, liste = [];
    const dazu = (befehl, daten, text, mehr = {}) => { const e = { befehl, daten, text, ...mehr }; if (!e.gesperrt) delete e.gesperrt; liste.push(e); };
    const zuTeuer = (preis, topf) => (zahl(k[topf]) >= preis ? null : topf === 'bank' ? 'Zu wenig auf der Bank' : 'Zu wenig Bargeld');
    const a = id === 'auto' ? this.auto : this.autos.get(id), n = this._notfallBei(id === 'auto' ? null : id, 330);
    if (n && (id !== 'auto' || a)) {
      dazu('krankenwagen', { figur: n.figur }, `Krankenwagen für ${n.name} rufen`);
      if (!n.tot && !this.auto) dazu('ersteHilfe', { figur: n.figur }, 'Dableiben und helfen (4 s)', { gesperrt: abstand(n, ich) > 95 ? 'Zu weit weg' : this.vorgang ? 'Du bist schon dabei' : null });
    }
    if (a) { this._moeglichAuto(a, dazu, zuTeuer); return liste; }
    this.taten.moeglich(id, dazu);
    if (this.traegt && (id === 'ich' || id === ich.id || id === this.traegt.id)) {
      const hinweis = this.eindruck(), wagen = this._wagenBei(ich, 170);
      dazu('buendelAblegen', {}, 'Hier ablegen', { hinweis });
      dazu('buendelVergraben', {}, 'Hier vergraben', { hinweis, gesperrt: this._grabenGesperrt() });
      if (this._wasserBei(ich)) dazu('buendelVersenken', {}, 'Ins Wasser werfen', { hinweis, gesperrt: this.vorgang ? 'Du bist schon dabei.' : null });
      if (wagen) dazu('buendelLaden', { id: this.traegt.id }, 'In den Kofferraum laden (4 s)', { gesperrt: this._ladenGesperrt(this.traegt) });
    }
    const b = this.buendel.get(id);
    if (b) {
      dazu('buendelTragen', { id }, 'Hochheben und tragen', { gesperrt: this._tragenGesperrt(b) });
      dazu('buendelLaden', { id }, 'In den Kofferraum laden (4 s)', { gesperrt: this._ladenGesperrt(b) });
      let n = 0;
      for (const f of i.figuren.values()) if (f.besitzer === 'ich' && f.art === 'laeufer' && f.karte === b.karte && n++ < 4) dazu('aufraeumen', { id, figur: f.id }, `${f.name} darum bitten (weiß dann Bescheid)`, { preis: 800, zahlart: 'bar', gesperrt: this._helfer.some(h => h.id === id || h.figur === f.id) ? 'Schon unterwegs' : zuTeuer(800, 'geld') });
      return liste;
    }
    if (id === 'polizei' && this.vorladungen.length) {
      const p = this._ort('polizei'), da = this.auto ? 'Steig erst aus' : p && ich.karte === 'stadt' && abstand(ich, p) <= 130 ? null : 'Du musst zur Wache';
      const warnung = this.wachRisiko() > 0 && this._wacheRuhe <= 0 ? ' (Vorsicht: Sie könnten dich durchsuchen)' : '';
      for (const v of this.vorladungen) {
        dazu('bussgeldZahlen', { id: v.id }, `Bußgeld zahlen: ${v.grund}${warnung}`, { preis: v.bussgeld, zahlart: 'bank', gesperrt: da || zuTeuer(v.bussgeld, 'bank') });
        const s = this._schmierpreis(v);
        dazu('bussgeldSchmieren', { id: v.id }, `Akte verschwinden lassen (${this._schmierChance() > 0.75 ? 'dürfte klappen' : this._schmierChance() > 0.5 ? 'gewagt' : 'sehr gewagt'})${warnung}`, { preis: s, zahlart: 'bar', gesperrt: da || zuTeuer(s, 'geld') });
      }
    }
    if (this._karte().orte?.[id] && /^tankstelle/.test(id)) {
      const wagen = this.auto || [...this.autos.values()].filter(x => !x.verliehen && x.karte === ich.karte && abstand(x, ich) < AN_DER_SAEULE).sort((p, q) => abstand(p, ich) - abstand(q, ich))[0];
      this._moeglichTanken(wagen, dazu);
      dazu('kanisterKaufen', {}, 'Kanister kaufen', { preis: KANISTER.preis, zahlart: zahl(k.geld) >= KANISTER.preis ? 'bar' : 'bank', gesperrt: this.auto ? 'Steig erst aus' : this.kanister ? 'Du trägst schon einen' : !this._tankstelleBei(ich) ? 'Zu weit weg' : this._geldDa() < KANISTER.preis ? 'Zu wenig Geld' : null });
    }
    if (id === 'autohaus') for (const [art, t] of Object.entries(AUTOS)) for (const papiere of [true, false]) {
      const preis = this._autoPreis(art, papiere);
      dazu('autoKaufen', { art, papiere }, papiere ? `${t.name}: Platz ${t.platz}, Spitze ${Math.round(t.tempo / 5)} km/h` : `${t.name} ohne Papiere (führt nicht zu dir)`, { preis, zahlart: papiere ? 'bank' : 'bar', gesperrt: this.autos.size >= MAX_AUTOS ? 'Genug Autos' : zuTeuer(preis, papiere ? 'bank' : 'geld') });
    }
    if (VERSTECKE.includes(id) && [...this.autos.values()].some(x => x.kofferraum.buendel.length)) dazu('buendelVergraben', {}, 'Verschwinden lassen (8 s)', { gesperrt: this._vergrabenGesperrt(this._versteckBei()) });
    return liste;
  }

  _moeglichTanken(a, dazu) {
    const grund = this._tankenGesperrt(a), voll = a ? this._tankKosten(a) : 0, max = Math.min(voll, this._geldDa());
    dazu('tanken', { auto: a?.id ?? null, betrag: max }, a ? `Tanken (Tank ${Math.round(a.tank * 100)} %)` : 'Tanken', { preis: max, zahlart: max <= zahl(this.imperium.konto.geld) ? 'bar' : 'bank', gesperrt: grund,
      ...(!grund && { regler: { feld: 'betrag', min: 1, max, schritt: 1, vorgabe: max, einheit: '$', ...(max < voll && { grund: 'Mehr Geld hast du nicht' }) } }) });
  }

  _moeglichAuto(a, dazu, zuTeuer) {
    const ich = this.imperium.ich, k = this.imperium.konto, r = a.kofferraum, platz = AUTOS[a.art].platz, q = { auto: a.id };
    if (a === this.auto) {
      if (this.kontrolle) {
        const p = this.kontrolle.preis;
        if (!this.kontrolle.halten) dazu('kontrolleHalten', {}, 'Rechts ranfahren');
        dazu('kontrolleSchmieren', {}, 'Schmieren', { preis: p, zahlart: 'bar', gesperrt: zuTeuer(p, 'geld') });
        dazu('kontrolleFliehen', {}, 'Fliehen');
      }
      if (this.kontrolle || this.verfolgung) return;
      dazu('aussteigen', {}, 'Aussteigen', { gesperrt: a.tempo > 60 ? 'Erst anhalten' : null });
      dazu('vollgas', { an: !this.vollgas }, this.vollgas ? 'Ans Tempolimit halten' : 'Vollgas');
      if (a.tempo > 20) return;
    } else {
      if (a.karte !== ich.karte) return;
      const weit = abstand(a, ich) > 95 ? 'Zu weit weg' : null;
      dazu('einsteigen', q, `Einsteigen (${AUTOS[a.art].name})`, { gesperrt: this.auto ? 'Du sitzt schon in einem Auto' : a.verliehen ? 'Damit ist gerade jemand unterwegs' : weit });
      if (weit || this.auto || a.verliehen) return;
    }
    if (this._tankstelleBei(a) && a.tank < 0.98) this._moeglichTanken(a, dazu);
    if (this.kanister && a.tank <= 1 - KANISTER.inhalt) dazu('kanisterLeeren', q, 'Kanister in den Tank füllen');
    if (a.tank <= 0.03 || a.zustand < 25) dazu('autoAbschleppen', q, a.tank <= 0.03 ? 'Zur Tankstelle abschleppen lassen' : 'Zum Autohaus abschleppen lassen', { preis: SCHLEPPEN, zahlart: zahl(k.geld) >= SCHLEPPEN ? 'bar' : 'bank', gesperrt: this._schleppenGesperrt(a) });
    if (a.zustand < 99 && !a.unfall) {
      const o = this._ort('autohaus'), nah = !!o && a.karte === 'stadt' && abstand(a, o) < 420, preis = this._reparatur(a, nah);
      if (nah || a !== this.auto) dazu('autoReparieren', q, `Reparieren (Zustand ${Math.round(a.zustand)} %)`, { preis, zahlart: 'bank', gesperrt: zuTeuer(preis, 'bank') });
    }
    const rein = Math.min(Math.floor(zahl(k.ware)), passen(r, platz, mischung(k))), raus = Math.min(Math.floor(r.ware), this._tragbar(mischung(r)));
    if (rein > 0) dazu('kofferraum', { ...q, ware: rein }, `${rein} Ware einladen (${Math.ceil(raumVon(mischung(r)))}/${platz})`);
    if (r.ware) dazu('kofferraum', { ...q, ware: -(raus || r.ware) }, `${raus || Math.floor(r.ware)} Ware herausnehmen`, { gesperrt: raus ? null : 'Mehr kannst du nicht tragen' });
    if (k.geld >= 1) dazu('kofferraum', { ...q, geld: Math.floor(k.geld) }, `${dollar(Math.floor(k.geld))} in den Kofferraum`);
    if (r.geld) dazu('kofferraum', { ...q, geld: -r.geld }, `${dollar(r.geld)} herausnehmen`);
    if (bewaffnet(ich) && r.waffe === 'keine') dazu('kofferraum', { ...q, waffe: true }, 'Waffe in den Kofferraum');
    if (r.waffe !== 'keine') dazu('kofferraum', { ...q, waffe: false }, 'Waffe herausnehmen', { gesperrt: bewaffnet(ich) ? 'Du trägst schon eine' : null });
    if (r.buendel.length && a !== this.auto) dazu('buendelAusladen', q, 'Bündel herausheben', { gesperrt: this._tragenGesperrt(a, 110) });
    if (r.buendel.length && this._versteckBei()) dazu('buendelVergraben', {}, 'Verschwinden lassen (8 s)', { gesperrt: this._vergrabenGesperrt(this._versteckBei()) });
    const haus = this._ort('autohaus');
    if (a !== this.auto && haus && a.karte === 'stadt' && abstand(a, haus) < 420 && this.autos.size > 1) dazu('autoVerkaufen', q, `Verkaufen für ${dollar(this._altwert(a))}`, { gesperrt: this._leer(a) ? null : 'Kofferraum nicht leer' });
  }

  // ---------- Spielstand ----------
  stand() {
    const r = Math.round;
    return {
      nr: this._nr, faehrt: this.auto?.id ?? null, kanister: this.kanister,
      // Neu laden beendet eine Jagd, das Auto bleibt aber gesucht
      autos: [...this.autos.values()].map(a => ({ id: a.id, art: a.art, karte: a.karte, x: r(a.x), y: r(a.y), winkel: r(a.winkel * 100) / 100, zustand: r(a.zustand), tank: Math.ceil(a.tank * 1000) / 1000, spur: a.spur && { ...a.spur }, papiere: a.papiere, unfall: a.unfall ? r(a.unfall.rest) : null, gesucht: r(this.verfolgung && a === this.auto ? 150 : a.gesucht), kofferraum: { ...a.kofferraum, buendel: a.kofferraum.buendel.map(b => ({ ...b })) } })),
      // Ein getragenes Bündel steht mit in der Liste: Ältere Fassungen sehen es dann neben der Figur liegen
      buendel: [...this.buendel.values(), ...(this.traegt ? [this.traegt] : [])].map(b => ({ ...b, x: r(b.x), y: r(b.y), ...(b === this.traegt && { getragen: true }) })),
      verborgen: this.verborgen.map(b => ({ ...b, x: r(b.x), y: r(b.y) })), taten: this.taten.stand(),
      vorladungen: this.vorladungen.map(v => ({ ...v })), blitzer: this._blitzer, blitzerTag: this._blitzerTag,
      bekannt: [...this._bekannt], fallenTag: this._fallenTag, orte: { ...this._orteGenutzt },
      helfer: this._helfer.map(h => ({ ...h })),
    };
  }

  _laden(s) {
    if (!s || typeof s !== 'object') return;
    const feld = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
    const ganz = (v, max) => Math.floor(klemm(zahl(v), 0, max)), text = v => (typeof v === 'string' ? v.slice(0, 60) : '');
    const karteDa = k => typeof k === 'string' && Object.hasOwn(this.welt.KARTEN || {}, k);
    const kennung = (v, vorn) => typeof v === 'string' && new RegExp(`^${vorn}\\d{1,9}$`).test(v);
    for (const q of feld(s.autos).slice(0, MAX_AUTOS)) {
      if (!Object.hasOwn(AUTOS, q.art) || !kennung(q.id, 'a') || this.autos.has(q.id)) continue;
      const karte = karteDa(q.karte) ? q.karte : 'stadt', p = this._frei(karte, q.x, q.y) ? q : this._freierPlatz(karte, zahl(q.x), zahl(q.y));
      const a = this._neuesAuto(q.art, p || this._ort('versteck') || this.imperium.ich);
      this.autos.delete(a.id);
      a.id = q.id; this.autos.set(a.id, a);
      if (p) { a.karte = karte; a.x = p.x; a.y = p.y; }
      a.winkel = drehung(0, zahl(q.winkel)); a.richtung = richtungAus(a.winkel); a.gesucht = klemm(zahl(q.gesucht), 0, 200);
      a.zustand = klemm(zahl(q.zustand, 100), 0, 100); a.papiere = q.papiere !== false;
      // Stände von früher kennen keinen Tank: Sie beginnen voll
      a.tank = klemm(zahl(q.tank, 1), 0, 1);
      if (q.spur && typeof q.spur === 'object') a.spur = { tot: q.spur.tot === true, gesehen: q.spur.gesehen === true };
      this._anzeigen(a);
      if (Number.isFinite(q.unfall)) a.unfall = { rest: klemm(q.unfall, 0, 40), eigen: true, x: a.x, y: a.y };
      const r = q.kofferraum && typeof q.kofferraum === 'object' ? q.kofferraum : {};
      a.kofferraum = { geld: ganz(r.geld, 1e9), ware: ganz(r.ware, AUTOS[a.art].platz * 4), waffe: ['messer', 'pistole', 'mp'].includes(r.waffe) ? r.waffe : 'keine', buendel: feld(r.buendel).slice(0, AUTOS[a.art].buendel).map(b => ({ opfer: text(b.opfer), von: text(b.von) })) };
      sortenLaden(a.kofferraum, r.sorten);
      // Mehr, als hineinpasst, glaubt niemand
      const raum = raumVon(mischung(a.kofferraum)), voll = AUTOS[a.art].platz;
      if (raum > voll) nehmen(a.kofferraum, Math.ceil(a.kofferraum.ware * (1 - voll / raum)));
    }
    const paket = b => (!kennung(b.id, 'bu') || !Number.isFinite(b.x) || !Number.isFinite(b.y) || !karteDa(b.karte) ? null : { id: b.id, x: b.x, y: b.y, karte: b.karte, opfer: text(b.opfer), zeit: zahl(b.zeit), alter: ganz(b.alter, 1e6), von: text(b.von) });
    for (const roh of feld(s.buendel).slice(0, MAX_BUENDEL + 1)) {
      const b = paket(roh);
      if (!b) continue;
      if (roh.getragen === true && !this.traegt && !this.autos.has(s.faehrt) && b.karte === this.imperium.ich.karte && abstand(b, this.imperium.ich) < 200) this.traegt = b; else this.buendel.set(b.id, b);
    }
    for (const roh of feld(s.verborgen).slice(-MAX_VERBORGEN)) { const b = paket(roh); if (b) this.verborgen.push({ ...b, im: roh.im === 'wasser' ? 'wasser' : 'erde' }); }
    this.taten.laden(s.taten);
    for (const v of feld(s.vorladungen).slice(0, 8)) if (kennung(v.id, 'v')) this.vorladungen.push({ id: v.id, bussgeld: ganz(v.bussgeld, 20000), frist: klemm(zahl(v.frist), 0, FRIST), bis: Math.min(zahl(v.bis), this._tag() + FRIST), ueberfaellig: v.ueberfaellig === true, grund: text(v.grund) });
    for (const h of feld(s.helfer).slice(0, MAX_BUENDEL)) if (this.buendel.has(h.id) && (h.phase === 'hin' || h.phase === 'weg')) this._helfer.push({ id: h.id, figur: h.figur, phase: h.phase, zeit: ganz(h.zeit, 1000), vorher: h.vorher && typeof h.vorher === 'object' ? h.vorher : null });
    this.kanister = s.kanister === true;
    this._blitzer = ganz(s.blitzer, 100); this._blitzerTag = ganz(s.blitzerTag, 1e6);
    for (const o of VERSTECKE) if (s.orte?.[o] > 0) this._orteGenutzt[o] = ganz(s.orte[o], 1000);
    if (s.fallenTag === Math.floor(zahl(this.imperium.konto.tag)) && Array.isArray(s.bekannt)) for (const n of s.bekannt) if (Number.isInteger(n) && n >= 0 && n < 7) this._bekannt.add(n);
    // Nummern nie doppelt vergeben, auch bei kaputtem Stand
    for (const id of [...this.autos.keys(), ...this.buendel.keys(), ...this.verborgen.map(b => b.id), ...(this.traegt ? [this.traegt.id] : []), ...this.vorladungen.map(v => v.id)]) this._nr = Math.max(this._nr, Number(id.replace(/\D/g, '')) + 1);
    this._nr = Math.max(this._nr, ganz(s.nr, 1e9));
    const a = this.autos.get(s.faehrt);
    if (a && a.karte === this.imperium.ich.karte) { this.auto = a; this.imperium.ich.x = a.x; this.imperium.ich.y = a.y; }
  }
}
