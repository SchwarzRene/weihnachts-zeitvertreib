// Taten an gewöhnlichen Leuten: wer im Ziel sein kann, wer es sieht, wer anruft, wer vermisst wird, wo etwas gefunden wird.
// Lebt als fahren.taten. Alle Leute im Spiel sind erwachsen. Keine Wunden, keine Belohnung.
//   zeugen  [{ id, figur|null, name, x, y, rest, dauer, zustand: 'sieht'|'schweigt'|'fordert', ... }]  Zeichen über dem Kopf bei 'sieht'
//   Befehle zeugeBezahlen { figur }, zeugeDrohen { figur }, buendelMelden { id }
import { WAFFEN, abstand, dollar, klemme, lebt, rund, text as sauber } from './werte.js';
import { mischung, passen, umladen } from '../handel/waren.js';

const MAX_ZEUGEN = 8, MAX_VERMISST = 12, TAG_SICHT = 430, NACHT_SICHT = 170, LAMPE_SICHT = 330;
const STAAT = ['polizist', 'soldat', 'streife', 'militaer'];
const BLICK = { links: [-1, 0], rechts: [1, 0], oben: [0, -1], unten: [0, 1] };
const RUFE = ['Hallo? Polizei?', 'Kommen Sie schnell!', 'Ich habe alles gesehen!', 'Wo ist hier ein Telefon?'];
const SUCHEN = ['Haben Sie {name} gesehen?', '{name} ist nicht nach Hause gekommen.', 'Wo ist {name}?'];
const zahl = (v, ersatz = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : ersatz);
const text = (v) => sauber(v, 60);
const ja = (t) => ({ ok: true, text: t }), nein = (t) => ({ ok: false, text: t });

/** Bewohner, Passanten, Personal. Nie eigene Leute, nie jemand unter 18, auch wenn das nirgends vorkommt. */
export const gewoehnlich = (f) => f?.art === 'passant' && f.besitzer !== 'ich' && !f.netz && !f.verletzt && !f.drinnen && !f.imFahrzeug && !(f.alter < 18) && f.leben !== 0;
/** Eigene Leute, die der Spieler selbst angreifen kann. */
export const eigenesOpfer = (s, f) => !!f && f !== s.ich && f.besitzer === 'ich' && !f.netz && !f.imFahrzeug && f.auftrag?.typ !== 'mitfahren' && !(f.alter < 18) && f.leben !== 0;
/** Trägt der Spieler gerade ein Bündel? */
export const traegt = (s) => !!s.fahren?.traegt;
/** Haken für kampf.js: Ein Angriff des Spielers hat eine gewöhnliche Person wirklich getroffen. */
export const personGetroffen = (s, f, von) => { if (von === s.ich) s.fahren?.taten?.getroffen(f); };
/** Haken für netz.js: Auf meinem Grund wurde etwas gefunden, das jemand anderes dort hingelegt hat. */
export const fundRein = (s, d, name) => s.fahren?.taten?.fundRein(d, name);

export class Taten {
  constructor(fahren) {
    this.fahren = fahren;
    this.zeugen = [];
    this.vermisst = [];     // { figur, name, opfer, viertel, ab (Tag), stufe, bekannt }
    this.faelle = [];       // gemeldet, die Polizei ist unterwegs: { x, y, karte, viertel, art, opfer, erkannt, ab }
    this._nr = 1; this._lampen = null; this._gemeldet = new Set(); this._beamteRuhe = 0;
  }
  get s() { return this.fahren.imperium; }

  // ---------- Die Tat ----------
  getroffen(f) {
    const { s, fahren } = this;
    const eigen = eigenesOpfer(s, f);
    if (!eigen && !gewoehnlich(f)) return false;
    const w = WAFFEN[s.ich.waffe] ?? WAFFEN.keine, laut = w.reichweite > 60, zivil = f.k?.zivil;
    this.zeugen = this.zeugen.filter((z) => z.figur !== f.id);
    if (s.ich.waffe === 'keine' && eigen) {
      f.leben = Math.max(1, Math.round(f.leben - 12)); f.stimmung = Math.max(0, zahl(f.stimmung) - 25);
      s.kreise?.leumundPlus?.('gewalt');
      this.gesehen(f, 'schlaegerei', { opfer: f });
      return true;
    }
    if (s.ich.waffe === 'keine') {
      // Fäuste: Die Person liegt eine Weile und wird abgeholt
      f.verletzt = true; f.animation = 'liegen';
      if (f.k) { f.k.abholung = zahl(s.zeit) + 40; if (f.k.pfad) f.k.pfad.length = 0; }
      s.kreise?.leumundPlus?.('gewalt');
      this.gesehen(f, 'schlaegerei', { opfer: f });
      return true;
    }
    const wo = { x: f.x, y: f.y, karte: f.karte };
    const b = fahren.buendelNeu({ ...wo, opfer: f.name || 'Jemand', von: 'ich' });
    this.gesehen(wo, laut ? 'schuss' : 'messer', { opfer: f, buendel: b?.id });
    if (eigen) this._eigener(f); else this.stirbt(f);
    s.hitzePlus?.(fahren._viertel(wo), laut ? 6 : 0);
    if (Number.isFinite(s.tote)) s.tote++;
    const dabei = [...s.figuren.values()].filter((g) => g !== s.ich && g.besitzer === 'ich' && lebt(g) && g.karte === f.karte && abstand(g, wo) < 500).map((g) => g.id);
    if (dabei.length) s.kreise?.ereignis?.('gewissen', { figuren: dabei });
    if (zivil) fahren._fahndung(25, 'Beamter in Zivil');
    s.melden?.(`${f.name || 'Die Person'} ist tot.${zivil ? ' In der Jacke steckte eine Dienstmarke.' : ''}`, 'schlecht');
    return true;
  }

  /** Jemand von den eigenen Leuten: Was er dabeihatte, nimmt man an sich. Alle anderen erfahren es und arbeiten danach mit Angst. */
  _eigener(f) {
    const { s } = this, platz = Math.floor(passen(s.konto, s.maxWare, mischung(f)));
    s.konto.geld = rund(s.konto.geld + zahl(f.geld), 2); f.geld = 0;
    umladen(f, s.konto, Math.min(Math.floor(zahl(f.ware)), platz));
    if (s.waffen?.[f.waffe] !== undefined) s.waffen[f.waffe]++;
    s.kreise?.leumundPlus?.('tot');
    s.kreise?.ereignis?.('tot', { figur: f.id });
    s.figuren.delete(f.id);
    for (const g of s.figuren.values()) if (g !== s.ich && g.besitzer === 'ich' && lebt(g)) g.stimmung = Math.max(0, zahl(g.stimmung) - 15);
    if (this.vermisst.length >= MAX_VERMISST) this.vermisst.shift();
    this.vermisst.push({ figur: f.id, name: text(f.name) || 'Jemand', viertel: this.fahren._viertel(f), haushalt: '', familie: false, ab: this.fahren._tag(), stufe: 0, bekannt: false });
  }

  /** Nimmt die Person für alle aus der Stadt und merkt sich, wem sie fehlt. */
  stirbt(f) {
    const { s } = this, familie = s.bewohner?.angehoerige?.(f.id) ?? [];
    if (!this.vermisst.some((v) => v.figur === f.id)) {
      if (this.vermisst.length >= MAX_VERMISST) this.vermisst.shift();
      this.vermisst.push({ figur: f.id, name: text(f.name) || 'Jemand', viertel: this.fahren._viertel(f), haushalt: text(f.haushalt), familie: familie.length > 0, ab: this.fahren._tag(), stufe: 0, bekannt: false });
    }
    // Auch wenn bewohner.js die Figur gerade nicht führt, verschwindet sie
    if (s.bewohner?.tot?.(f.id)) { s.figuren.delete(f.id); return; }
    if (f.nr !== undefined || f.mannschaft) { f.verletzt = true; f.animation = 'liegen'; if (f.k) f.k.abholung = 0; } else s.figuren.delete(f.id);
  }
  geklaert(name) { const i = this.vermisst.findIndex((v) => v.name === name); return i < 0 ? null : this.vermisst.splice(i, 1)[0]; }
  _groll(v) {
    if (!v?.haushalt) return;
    for (const q of this.s.figuren.values()) if (q.art === 'passant' && q.haushalt === v.haushalt) q.boese = true;
    this.s.bewohner?.groll?.add?.(v.haushalt);
  }

  // ---------- Wer hat es gesehen? ----------
  sichtweite(p) {
    if (p.karte !== 'stadt' || !this.s.nacht) return TAG_SICHT;
    this._lampen ??= (this.fahren._karte().objekte ?? []).filter((o) => o.bild === 'laterne');
    return this._lampen.some((l) => Math.abs(l.x - p.x) < 170 && Math.abs(l.y - p.y) < 170) ? LAMPE_SICHT : NACHT_SICHT;
  }

  /** Sucht Zeugen für das, was der Spieler gerade tut. Beamte melden es sofort, alle anderen müssen erst ans Telefon. Liefert die Zahl der neuen Zeugen. */
  gesehen(ort, art, { opfer = null, buendel = null } = {}) {
    const { s, fahren } = this, k = ort.karte ?? 'stadt', weite = this.sichtweite({ x: ort.x, y: ort.y, karte: k }), hell = weite > NACHT_SICHT;
    const tat = { x: ort.x, y: ort.y, karte: k, art, opfer: text(opfer?.name ?? opfer), buendel };
    let neu = 0;
    if (k === 'stadt') for (const w of fahren._fahrzeuge().values()) if (STAAT.includes(w.art) && abstand(w, ort) < weite && fahren._sicht(k, w, ort)) { this._beamte(tat); return 1; }
    for (const f of s.figuren.values()) {
      if (f === s.ich || f === opfer || f.id === opfer?.id || f.besitzer === 'ich' || f.karte !== k || f.verletzt || f.drinnen || f.imFahrzeug || f.animation === 'liegen') continue;
      const d = abstand(f, ort), staat = STAAT.includes(f.art) || f.k?.zivil;
      if (d >= weite || !staat && f.art !== 'passant') continue;
      // Wer wegschaut, bekommt es nur ganz nah mit. Nach einem Schuss dreht sich jeder um
      const [bx, by] = BLICK[f.richtung] ?? BLICK.unten;
      if (art !== 'schuss' && d > 70 && (ort.x - f.x) * bx + (ort.y - f.y) * by < d * 0.1) continue;
      if (!fahren._sicht(k, f, ort)) continue;
      if (staat) { this._beamte(tat); return neu + 1; }
      if (this.zeugen.some((z) => z.figur === f.id) || this._gemeldet.has(`${f.id}|${tat.opfer}`)) continue;
      if (this.zeugen.length >= MAX_ZEUGEN) break;
      const bekannt = klemme(zahl(s.spitzel?.beziehung?.(f.id)), 0, 100), mut = this._mut(f);
      const dauer = (art === 'schuss' ? 3 : 5) + s.zufall() * 3 + (1 - mut) * 2;
      this.zeugen.push({ id: `z${this._nr++}`, figur: f.id, name: f.name || 'Jemand', x: f.x, y: f.y, rest: dauer, dauer, zustand: 'sieht', preis: 0, tat,
        erkannt: s.zufall() < klemme(1.05 - d / weite + bekannt / 150 - (hell ? 0 : 0.35), 0.05, 0.95) });
      neu++;
      if (f.k) Object.assign(f.k, { angstBis: zahl(s.zeit) + dauer + 5, schreck: { x: ort.x, y: ort.y }, flucht: null, ziel: null, ruhe: 0, redetBis: 0, spruchBis: zahl(s.zeit) + 3 });
      f.spruch = RUFE[Math.floor(s.zufall() * RUFE.length)];
    }
    // Hinter einem hellen Fenster steht manchmal jemand. Bezahlen oder einschüchtern kann man den nicht
    if (k === 'stadt' && s.nacht && s.bewohner?.fenster && this.zeugen.length < MAX_ZEUGEN) for (const t of fahren._karte().tueren ?? []) {
      if (!(s.bewohner.fenster.get(t.id) > 0) || abstand(t, ort) > Math.min(weite, 260) || s.zufall() > 0.12 || !fahren._sicht(k, { x: t.x, y: t.y + 14 }, ort)) continue;
      const dauer = 7 + s.zufall() * 5;
      this.zeugen.push({ id: `z${this._nr++}`, figur: null, name: 'Jemand am Fenster', x: t.x, y: t.y - 60, rest: dauer, dauer, zustand: 'sieht', preis: 0, tat, erkannt: s.zufall() < (hell ? 0.25 : 0.08) });
      neu++;
      break;
    }
    return neu;
  }
  _mut(f) { return klemme(zahl(this.s.bewohner?.person?.(f.id)?.mut, 0.5), 0, 1); }

  _beamte(tat) {
    if (zahl(this.s.zeit) < this._beamteRuhe) return;
    this._beamteRuhe = zahl(this.s.zeit) + 20;
    this.fahren._fahndung({ schuss: 30, messer: 30, schlaegerei: 10 }[tat.art] ?? 24, 'auf frischer Tat gesehen');
    this.s.melden?.('Die Polizei hat dich dabei gesehen! Weg hier.', 'schlecht');
    this._anruf(tat, true, 2);
  }

  _anruf(tat, erkannt, dauer) {
    const { s } = this, da = this.faelle.find((f) => f.karte === tat.karte && abstand(f, tat) < 400);
    if (da) { da.erkannt ||= erkannt; da.zeugen++; return; }
    if (this.faelle.length >= 6) this.faelle.shift();
    const viertel = this.fahren._viertel(tat), ab = zahl(s.zeit) + dauer;
    const fall = { ...tat, viertel, erkannt, zeugen: 1, ab };
    this.faelle.push(fall);
    if (tat.karte !== 'stadt') return;
    s.hitzePlus?.(viertel, 4);
    // Nach einem Schuss ist die Polizei meist schon unterwegs
    if (!Array.isArray(s.einsaetze) || s.einsaetze.some((e) => abstand(e, tat) < 500)) return;
    const wagen = s.logistik?.einsatz?.(tat.x, tat.y, 1, Math.round(dauer)) || 0;
    s.einsaetze.push({ x: tat.x, y: tat.y, karte: 'stadt', viertel, ab: ab + (wagen ? 25 : 0), anzahl: 1, wagen, gehoert: false });
  }

  tick(dt) {
    const { s } = this;
    for (const z of this.zeugen) {
      if (z.zustand !== 'sieht') continue;
      const f = z.figur && s.figuren.get(z.figur);
      if (f) { z.x = f.x; z.y = f.y; }
      if ((z.rest -= dt) <= 0) this._entscheiden(z, f);
    }
    for (let i = this.faelle.length - 1; i >= 0; i--) if (zahl(s.zeit) >= this.faelle[i].ab) this._tatort(this.faelle.splice(i, 1)[0]);
  }

  _weg(z) { const i = this.zeugen.indexOf(z); if (i >= 0) this.zeugen.splice(i, 1); }
  _traut(z, f) {
    const { s } = this, furcht = zahl(s.kreise?.leumund?.furcht, 5), bekannt = klemme(zahl(z.figur && s.spitzel?.beziehung?.(z.figur)), 0, 100);
    return klemme((z.tat.art === 'schlaegerei' ? 0.5 : 0.9) * (0.65 + 0.6 * this._mut(f ?? { id: z.figur })) * (1 - furcht / 150) * (1 - bekannt / 125) * (f?.boese ? 1.8 : 1) * klemme(zahl(s.kreise?.wirkung?.zeugen, 1), 0.2, 3), 0.08, 0.97);
  }
  _entscheiden(z, f) {
    const { s } = this;
    if (s.zufall() < this._traut(z, f)) return this._ruft(z);
    // Manche schweigen aus Angst, manche wittern ein Geschäft
    if (z.figur && z.erkannt && s.zufall() < 0.4) return this._fordern(z);
    z.zustand = 'schweigt'; z.bis = this.fahren._tag() + 4;
    if (z.figur) s.kreise?.erinnern?.('zeuge', { figur: z.figur, name: z.name, viertel: this.fahren._viertel(z.tat) });
  }
  _ruft(z, erkannt = z.erkannt) {
    this._weg(z);
    if (this._gemeldet.size > 100) this._gemeldet.clear();
    this._gemeldet.add(`${z.figur}|${z.tat.opfer}`);
    const s = this.s, spaet = s.gunst?.polizei > 0 ? 12 : 0;
    s.melden?.(erkannt ? `${z.name} ruft die Polizei und kann dich beschreiben.` : `${z.name} ruft die Polizei.`, 'schlecht');
    this._anruf(z.tat, erkannt, 14 + s.zufall() * 10 + spaet);
  }
  _fordern(z) {
    z.zustand = 'fordert'; z.preis = Math.round((400 + this.s.zufall() * 900) / 50) * 50; z.bis = this.fahren._tag() + 1;
    this.s.melden?.(`${z.name} hat dich gesehen und will ${dollar(z.preis)} fürs Schweigen. Bis morgen.`, 'schlecht');
  }

  /** Die Polizei ist am gemeldeten Ort. Ohne Leiche bleibt es bei einer Aussage. */
  _tatort(t) {
    const { s, fahren } = this, hier = (b, weit) => b.karte === t.karte && abstand(b, t) < weit;
    const b = fahren.buendel.get(t.buendel) && hier(fahren.buendel.get(t.buendel), 320) ? fahren.buendel.get(t.buendel) : t.art === 'schlaegerei' ? null : [...fahren.buendel.values()].find((x) => hier(x, 260));
    const v = b ? null : fahren.verborgen.find((x) => x.im === 'erde' && hier(x, 160));
    if (fahren.traegt && hier({ ...s.ich }, 320)) { fahren._fahndung(35, 'mit Bündel erwischt'); s.melden?.('Die Polizei sieht, was du trägst!', 'schlecht'); }
    const mehr = Math.min(9, (t.zeugen - 1) * 3);
    if (b || v && s.zufall() < 0.6) return this.fund(b ?? v, 'Die Polizei', { erkannt: t.erkannt, mehr });
    if (t.art === 'schlaegerei') { if (t.erkannt) fahren._fahndung(7 + mehr, 'Schlägerei'); return; }
    s.hitzePlus?.(t.viertel, 5);
    if (t.erkannt) fahren._fahndung(14 + mehr, 'Aussage von Zeugen');
    const weg = this.vermisst.find((x) => x.name === t.opfer);
    if (weg && t.erkannt) { weg.bekannt = true; this._groll(weg); }
    s.melden?.(t.erkannt ? 'Die Polizei war da und hat nichts gefunden. Deine Beschreibung hat sie trotzdem.' : 'Die Polizei war da, hat nichts gefunden und ist wieder gefahren.', t.erkannt ? 'schlecht' : 'info');
  }

  // ---------- Fund ----------
  /** Wem gehört der Boden? 'ich', Name eines Spielers oder einer Bande, sonst null. Erst das Grundstück, dann das Revier. */
  grundVon(p) {
    const { s } = this;
    if ((p.karte ?? 'stadt') !== 'stadt') return null;
    for (const g of this.fahren._karte().bauplaetze ?? []) {
      const [b, h] = g.felder ?? [4, 4], wer = s.bauten?.get?.(g.id)?.besitzer;
      if (wer && Math.abs(p.x - g.x) < b * 24 + 40 && Math.abs(p.y - g.y) < h * 24 + 60) return wer;
    }
    let haus = null, d = 130;
    for (const t of this.fahren._karte().tueren ?? []) if (Math.abs(t.x - p.x) < d && abstand(t, p) < d) { const h = s.wohnen?.liste?.get?.(t.id); if (h?.besitzer) { haus = h.besitzer; d = abstand(t, p); } }
    return haus ?? s.gebiete?.get?.(this.fahren._viertel(p))?.besitzer ?? null;
  }

  /** Jemand findet ein Bündel. Der Verdacht fällt auf den Boden, auf dem es liegt, außer eine Spur führt zu mir. */
  fund(b, wer, { erkannt = false, mehr = 0 } = {}) {
    const { s, fahren } = this, meins = b.von === 'ich', viertel = fahren._viertel(b), grund = this.grundVon(b);
    fahren.buendel.delete(b.id);
    const i = fahren.verborgen.indexOf(b); if (i >= 0) fahren.verborgen.splice(i, 1);
    const weg = this.geklaert(b.opfer), stumm = this.zeugen.find((z) => z.zustand === 'schweigt' && z.erkannt && z.tat.opfer === b.opfer);
    // Wer geschwiegen hat, wird jetzt noch einmal gefragt; auch Reifenspuren und Bekannte können etwas verraten
    const spur = meins && (erkannt || weg?.bekannt || !!stumm && s.zufall() < 0.4 || s.zufall() < 0.1);
    if (stumm) this._weg(stumm);
    s.hitzePlus?.(viertel, 14);
    if (spur) this._groll(weg);
    for (const f of s.figuren.values()) if (f.besitzer === 'ich' && f !== s.ich && Number.isFinite(f.stimmung)) f.stimmung = klemme(f.stimmung - (spur ? 8 : 3), 0, 100);
    const fremd = grund && grund !== 'ich', an = fremd ? s.spielerMitNamen?.(grund) : null, bande = fremd && !an && s.istBande?.(grund);
    if (an) s.raus?.('fund', { an, x: Math.round(b.x), y: Math.round(b.y), opfer: b.opfer, ...(spur && { spur: true }) });
    if (bande) {
      const g = s.rivalen?.gruppen?.get?.(grund);
      if (g?.geld > 0) g.geld = Math.round(g.geld * 0.93);
    }
    if (spur) {
      const n = (grund === 'ich' || !fremd ? 26 : 40) + mehr;     // untergeschoben und erwischt: doppelt schlimm
      fahren._fahndung(n, 'Bündel gefunden'); fahren._ansehen(-10); s.kreise?.leumundPlus?.('tot');
      return s.melden?.(`${wer} hat ${b.opfer} gefunden, und eine Spur führt zu dir.${fremd ? ' Auch dein Trick ist aufgeflogen.' : ''}`, 'schlecht');
    }
    if (fremd && (an || bande)) return s.melden?.(`${wer} hat ${b.opfer} gefunden. Die Polizei stellt jetzt ${grund} Fragen.`, 'info');
    const n = meins ? (grund === 'ich' ? 24 : 18) : 6;
    fahren._fahndung(n, 'Bündel gefunden'); fahren._ansehen(meins ? -8 : -3);
    s.melden?.(`${wer} hat ${b.opfer} gefunden. Die Polizei ermittelt${grund === 'ich' ? ', und der Boden gehört dir' : ' im ganzen Viertel'}.`, 'schlecht');
  }

  fundRein(d, name) {
    const { s, fahren } = this;
    if (!d || !Number.isFinite(d.x) || !Number.isFinite(d.y)) return false;
    const p = { x: d.x, y: d.y, karte: 'stadt' };
    if (this.grundVon(p) !== 'ich') return false;
    const wer = text(d.opfer) || 'jemand', spur = d.spur === true;
    s.hitzePlus?.(this.fahren._viertel(p), 8);
    fahren._fahndung(spur ? 3 : 12, 'Fund auf deinem Boden');
    s.melden?.(spur ? `Auf deinem Boden lag ${wer}. Die Spuren führen zu ${text(name) || 'jemand anderem'}. Das war kein Zufall.` : `Auf deinem Boden wurde ${wer} gefunden. Die Polizei verdächtigt zuerst dich.`, 'schlecht');
    return true;
  }

  // ---------- Einmal pro Sekunde ----------
  sekunde() {
    const { s, fahren } = this, tag = fahren._tag();
    for (const z of [...this.zeugen]) {
      if (z.zustand === 'sieht' || tag < z.bis) continue;
      if (z.zustand === 'fordert') { s.melden?.(`${z.name} hat lange genug gewartet.`, 'schlecht'); this._ruft(z); } else this._weg(z);
    }
    for (const v of [...this.vermisst]) {
      const her = tag - v.ab;
      if (v.stufe === 0 && her > (v.familie ? 0.4 : 1)) { v.stufe = 1; s.melden?.(v.familie ? `An den Laternen hängen Zettel: ${v.name} wird vermisst.` : `${v.name} ist nicht zur Arbeit gekommen. Es wird gefragt.`); }
      if (v.stufe === 1 && v.familie && s.zufall() < 0.05) this._suchen(v);
      if (v.stufe === 1 && her > (v.familie ? 1 : 2)) {
        v.stufe = 2; s.hitzePlus?.(v.viertel, 6);
        const z = this.zeugen.find((x) => x.zustand === 'schweigt' && x.tat.opfer === v.name);
        s.melden?.(`${v.familie ? 'Die Familie' : 'Der Chef'} von ${v.name} war bei der Polizei. Sie sucht jetzt in der Gegend.`);
        if (z && s.zufall() < 0.4) { this._weg(z); if (z.erkannt) { v.bekannt = true; this._groll(v); fahren._fahndung(12, 'späte Aussage'); s.melden?.(`${z.name} hat doch geredet.`, 'schlecht'); } }
      }
      if (her > 6) this.vermisst.splice(this.vermisst.indexOf(v), 1);
    }
  }
  _suchen(v) {
    const { s } = this;
    for (const f of s.figuren.values()) {
      if (f.art !== 'passant' || !v.haushalt || f.haushalt !== v.haushalt || f.drinnen || f.verletzt || f.spruch && f.k?.spruchBis > s.zeit || abstand(f, s.ich) > 500) continue;
      f.spruch = SUCHEN[Math.floor(s.zufall() * SUCHEN.length)].replace('{name}', v.name);
      if (f.k) f.k.spruchBis = zahl(s.zeit) + 4;
      return;
    }
  }
  gesucht(name) { return this.vermisst.some((v) => v.name === name && v.stufe === 2); }

  // ---------- Befehle ----------
  _bei(id, zustaende) { return typeof id === 'string' ? this.zeugen.find((z) => z.figur === id && zustaende.includes(z.zustand)) : null; }
  _preis(z) { return z.zustand === 'fordert' ? z.preis : z.preis ||= Math.round((z.tat.art === 'schlaegerei' ? 100 : 300) * (z.erkannt ? 1.5 : 1) * (0.8 + this._mut({ id: z.figur }) * 0.8) / 10) * 10; }
  _zuWeit(z) { const f = this.s.figuren.get(z.figur); return !f || f.drinnen ? 'Gerade nicht da.' : f.karte !== this.s.ich.karte || abstand(f, this.s.ich) > 110 ? 'Geh näher ran.' : null; }

  befehl(typ, d) {
    const { s, fahren } = this;
    if (typ === 'zeugeBezahlen' || typ === 'zeugeDrohen') {
      const z = this._bei(d.figur, ['sieht', 'fordert']);
      if (!z) return nein('Diese Person will nichts von dir.');
      const weit = this._zuWeit(z), f = s.figuren.get(z.figur);
      if (weit) return nein(weit);
      if (typ === 'zeugeBezahlen') {
        const preis = this._preis(z);
        if (!(s.konto.geld >= preis)) return nein(`Dafür brauchst du ${dollar(preis)} in bar.`);
        // Wer um das Opfer trauert, nimmt kein Geld
        if (f.boese && s.zufall() < 0.7) { z.rest = Math.min(z.rest, 1); if (z.zustand === 'fordert') this._ruft(z); return nein(`${z.name} schlägt dir das Geld aus der Hand.`); }
        s.konto.geld -= preis;
        z.zustand = 'schweigt'; z.bis = fahren._tag() + 4;
        if (f.k) f.k.angstBis = 0;
        return ja(`${z.name} hat nichts gesehen.`);
      }
      s.kreise?.leumundPlus?.('drohen');
      const waffe = s.ich.waffe !== 'keine' && !fahren.traegt ? 0.2 : 0;
      if (s.zufall() < klemme(0.45 + waffe + zahl(s.kreise?.leumund?.furcht, 5) / 200 - this._mut(f) * 0.4 - (f.boese ? 0.3 : 0), 0.05, 0.92)) {
        z.zustand = 'schweigt'; z.bis = fahren._tag() + 4;
        return ja(`${z.name} nickt und geht weiter. Vergessen wird das nicht.`);
      }
      z.erkannt = true;
      this._ruft(z);
      return nein(`${z.name} schreit um Hilfe.`);
    }
    if (typ === 'buendelMelden') {
      const b = fahren.buendel.get(d.id) ?? fahren.verborgen.find((x) => x.id === d.id);
      if (!b) return nein('Da liegt nichts.');
      if (abstand(b, s.ich) < 350 && b.karte === s.ich.karte) return nein('Geh erst weg von hier.');
      // Am Telefon erkennt manchmal jemand die Stimme
      this.fund(b, 'Nach einem anonymen Hinweis: Die Polizei', { erkannt: s.zufall() < 0.15 });
      return ja('Du hast aufgelegt, bevor jemand fragen konnte.');
    }
    return null;
  }

  moeglich(id, dazu) {
    const { s, fahren } = this, z = this._bei(id, ['sieht', 'fordert']);
    if (z) {
      const preis = this._preis(z), weit = this._zuWeit(z);
      dazu('zeugeBezahlen', { figur: id }, z.zustand === 'fordert' ? 'Schweigegeld zahlen' : 'Geld fürs Schweigen geben', { preis, zahlart: 'bar', gesperrt: weit || (s.konto.geld >= preis ? null : 'Zu wenig Bargeld') });
      dazu('zeugeDrohen', { figur: id }, 'Drohen, damit nichts gesagt wird', { gesperrt: weit });
    }
    if (id === 'ich' || id === s.ich.id) for (const b of [...fahren.buendel.values(), ...fahren.verborgen]) {
      const g = b.von === 'ich' && this.grundVon(b);
      if (g && g !== 'ich') dazu('buendelMelden', { id: b.id }, `Anonym anrufen: ${b.opfer} liegt bei ${g}`, { gesperrt: b.karte === s.ich.karte && abstand(b, s.ich) < 350 ? 'Geh erst weg von hier' : null });
    }
  }

  // ---------- Spielstand ----------
  stand() {
    return { nr: this._nr, vermisst: this.vermisst.map((v) => ({ ...v })), zeugen: this.zeugen.filter((z) => z.zustand !== 'sieht').map(({ id, figur, name, zustand, preis, erkannt, bis, tat }) => ({ id, figur, name, zustand, preis, erkannt, bis, tat: { ...tat, x: Math.round(tat.x), y: Math.round(tat.y) } })) };
  }
  laden(s) {
    if (!s || typeof s !== 'object') return;
    const feld = (v, n) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(-n) : []), jetzt = this.fahren._tag();
    this._nr = Math.max(1, Math.floor(klemme(zahl(s.nr, 1), 1, 1e9)));
    for (const v of feld(s.vermisst, MAX_VERMISST)) if (text(v.name)) this.vermisst.push({ figur: text(v.figur), name: text(v.name), viertel: text(v.viertel), haushalt: text(v.haushalt), familie: v.familie === true, ab: Math.min(jetzt, zahl(v.ab, jetzt)), stufe: [0, 1, 2].includes(v.stufe) ? v.stufe : 0, bekannt: v.bekannt === true });
    for (const z of feld(s.zeugen, MAX_ZEUGEN)) {
      if (!['schweigt', 'fordert'].includes(z.zustand) || !z.tat || !Number.isFinite(z.tat.x) || !Number.isFinite(z.tat.y)) continue;
      this.zeugen.push({ id: `z${this._nr++}`, figur: text(z.figur) || null, name: text(z.name) || 'Jemand', x: z.tat.x, y: z.tat.y, rest: 0, dauer: 1, zustand: z.zustand, preis: klemme(zahl(z.preis), 0, 5000), erkannt: z.erkannt === true, bis: klemme(zahl(z.bis), 0, jetzt + 4),
        tat: { x: z.tat.x, y: z.tat.y, karte: text(z.tat.karte) || 'stadt', art: text(z.tat.art), opfer: text(z.tat.opfer), buendel: null } });
    }
  }
}
