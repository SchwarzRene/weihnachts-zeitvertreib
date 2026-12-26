// Mannschaften: Jemand von meinen Leuten führt bis zu fünf einfache Leute. Gehört zu bewohner.js und wird nur von dort benutzt.
//
// Gerechnet wird je Gruppe einmal pro Sekunde. Jedes Mitglied hat einen festen Platz mit eigenem Namen und Aussehen; `plaetze` merkt sich,
// wer noch da ist (a..z besetzt, A..Z frei; der Buchstabe sagt, die wievielte Person auf dem Platz steht). In der Nähe des Spielers sieht man
// höchstens zwölf je Führer als Figuren (mit `mannschaft`, `k.fuehrer`), weit weg wird nur gerechnet. Nichts davon geht über das Netz.
// Verkäufer holen ihre Ware aus der `quelle`: 'versteck' (Zuhause), ein eigenes Lager oder eine Halle aus logistik.hallen. Ohne Quelle keine Ware.
// Wer führt, hat `rolle: 'fuehrer'`; gerufen ist die Mannschaft, solange der Führer den Auftrag `folgen` hat.
// Waffen bekommen nur Beschützer (`wache`). Ihr `mit` nennt die Verkäufer-Mannschaft, die sie begleiten, auch auf dem Weg zur Ware.
// Für andere Module: schutz(viertel) 0..1 für Wachen, haende(karte) für Feldarbeit in Arbeitern, personen für die Gesamtzahl.

import { halleGenutzt, heimDazu } from '../handel/hallen.js';
import { KARTEN } from '../stadt/welt.js';
import { vomAsphalt } from '../stadt/fussweg.js';
import { freierPunkt, gehen, hinkommen, nachKarte, tempoVon, vorPlatz } from '../regeln/figuren.js';
import { geldAbliefern, geldOrt, geldOrte, geldRaus } from '../regeln/geldlager.js';
import { einflussBewegen } from '../regeln/gebiete.js';
import { auftragSetzen } from '../regeln/handlungen.js';
import { kaempfen, naechsterFeind, naechsterStoerer, vertreibenMelden } from '../regeln/kampf.js';
import { team } from '../regeln/manager.js';
import { polizist } from '../regeln/polizei.js';
import { STRASSE, TAG, WAFFEN, abstand, dollar, ganz, istObjekt, klemme, lebt, rund, text as sauber, zahl } from '../regeln/werte.js';
import { davon, geben, nehmen } from '../handel/waren.js';

// Ältere Stände hatten bis zu 25 Leute je Gruppe. Die bleiben, es kommt nur niemand mehr dazu.
export const GROESSE = 5, HOECHSTENS = 16, SICHTBAR = 12;
const FRUEHER = 25, GEHOER = 900, BEISTAND = 600;
/** Jede Gruppe hat ihre Farbe: der Ring unter den Füßen und der Punkt in den Listen. */
export const FARBEN = ['#4aa3ff', '#ff8c2e', '#b46bff', '#2ee6d0', '#ff6fb5', '#a8f05a', '#f4f1e6', '#c98b4a', '#4a5dff', '#7a8f3a'];
/** Mehr als 2 kg trägt auch hier niemand auf einmal. */
const TRAGEN = 20, HANDGELD = 100, VORARBEITER = 500, NAH = 1150, WEIT = 1500, TEMPO = 90;
export const ARTEN = {
  verkauf: { name: 'Verkäufer', lohn: 14, satz: 'verkaufen', wo: 'Viertel' },
  wache: { name: 'Beschützer', lohn: 30, satz: 'passen auf', wo: 'Viertel' },
  feld: { name: 'Feldarbeiter', lohn: 22, satz: 'arbeiten auf den Feldern', wo: 'Karte' },
};
const VIERTEL = KARTEN.stadt.viertel.filter((v) => v.id !== 'umland'), FELDKARTEN = ['plantage', 'hochland'];
const BEFEHLSNAMEN = ['mannschaftPlus', 'mannschaftMinus', 'mannschaftWerben', 'mannschaftRufen', 'mannschaftHeim', 'mannschaftQuelle', 'mannschaftKasse', 'mannschaftWaffe', 'mannschaftBegleiten', 'mannschaftVerlegen', 'mannschaftAufloesen'];
// Ein Platz wird frei; wer nachrückt, ist jemand anderes
const weiter = (c) => String.fromCharCode(65 + ((c.charCodeAt(0) - 97 + 1) % 26));
const ja = (text = '', mehr) => ({ ok: true, text, ...mehr });
const nein = (text, mehr) => ({ ok: false, text, ...mehr });
const ortOk = (art, ort) => (art === 'feld' ? FELDKARTEN.includes(ort) : VIERTEL.some((v) => v.id === ort));
const ortsname = (ort) => VIERTEL.find((v) => v.id === ort)?.name ?? KARTEN[ort]?.name ?? ort;

export class Mannschaften {
  gesichter = new Map();                      // Figur-Kennung -> { f, m, platz, geht }
  #farben = new Map();
  #sekunde = 0; #tag = null; #nummer = 0; #punkte = new Map(); #stellen = new Map();

  constructor(bewohner, stand = []) {
    this.bewohner = bewohner;
    this.liste = new Map();
    for (const r of stand.filter((x) => Array.isArray(x)).slice(0, HOECHSTENS)) {
      const [art, ort, fuehrer, n, stimmung, ware, koennen, ohne, nr, plaetze, quelle, waffe, waffen, namen, mit, geld, kasse] = r;
      if (!Object.hasOwn(ARTEN, String(art)) || !ortOk(art, ort) || typeof fuehrer !== 'string' || !/^n\d{1,9}$/.test(fuehrer) || [...this.liste.values()].some((m) => m.fuehrer === fuehrer)) continue;
      this.#anlegen({ nr: ganz(nr, 1, 9999, 0), art, ort, fuehrer, n: ganz(n, 0, FRUEHER, 0), waffe: waffen > 0 && typeof waffe === 'string' && Object.hasOwn(WAFFEN, waffe) ? waffe : 'keine', waffen: ganz(waffen, 0, ganz(n, 0, FRUEHER, 0), 0), mit: art === 'wache' && typeof mit === 'string' && /^m\d{1,4}$/.test(mit) ? mit : '', stimmung: zahl(stimmung, 0, 100, 60), ware: zahl(ware, 0, 500, 0), koennen: zahl(koennen, 1, 4, 1.3), ohne: ganz(ohne, 0, 9, 0),
        plaetze: typeof plaetze === 'string' && /^[a-zA-Z]{0,25}$/.test(plaetze) ? plaetze : '',
        // Alte Stände kennen keine Quelle: Sie holen wie bisher zu Hause, damit nichts stehen bleibt.
        kasse: typeof kasse === 'string' && /^[\w:-]{0,40}$/.test(kasse) ? kasse : '', quelle: quelle === undefined ? 'versteck' : typeof quelle === 'string' && /^[\w:-]{0,40}$/.test(quelle) ? quelle : '', namen: Object.fromEntries(Object.entries(istObjekt(namen) ? namen : {}).filter(([k, v]) => /^\d{1,2}[a-zA-Z]$/.test(k) && sauber(v, 16)).slice(0, FRUEHER).map(([k, v]) => [k, sauber(v, 16)])) }, geld);
    }
    this.#rollen();
  }
  #anlegen(m, tage = null) {
    const nr = m.nr && !this.liste.has(`m${m.nr}`) ? m.nr : ++this.#nummer;
    this.#nummer = Math.max(this.#nummer, nr);
    const neu = { id: `m${nr}`, ...m, nr, geld: 0, offen: 0, holt: null, gesagt: false, einsatz: null, heute: { verkauft: 0, geld: 0 }, gestern: { verkauft: 0, geld: 0, lohn: 0, weg: 0 } };
    if (Array.isArray(tage)) { const [a, b, c, d] = tage.map((x) => zahl(x, 0, 1e9, 0)); Object.assign(neu.heute, { verkauft: a ?? 0, geld: b ?? 0 }); Object.assign(neu.gestern, { verkauft: c ?? 0, geld: d ?? 0 }); }
    neu.namen ??= {}; neu.kasse ??= '';
    neu.mit ??= '';
    neu.fest = 0;
    this.#besetzen(neu);
    this.liste.set(neu.id, neu);
    return neu;
  }

  // Plätze an die Kopfzahl angleichen: Neue kommen auf den ersten freien Platz, zu viele gehen von hinten.
  #besetzen(m) {
    const p = m.plaetze.split('');
    let da = p.filter((c) => c >= 'a').length;
    for (; da < m.n; da++) { const i = p.findIndex((c) => c < 'a'); if (i < 0) p.push('a'); else p[i] = p[i].toLowerCase(); }
    for (let i = p.length - 1; i >= 0 && da > m.n; i--) if (p[i] >= 'a') { p[i] = weiter(p[i]); da--; }
    m.plaetze = p.join('');
  }
  #dabei(m) { return [...m.plaetze].flatMap((c, i) => (c >= 'a' ? [i] : [])); }
  /** Genau diese Person ist weg: festgenommen, verletzt, tot oder gegangen. */
  #verlieren(m, platz) {
    if (!(m.plaetze[platz] >= 'a') || m.n < 1) return;
    m.plaetze = m.plaetze.slice(0, platz) + weiter(m.plaetze[platz]) + m.plaetze.slice(platz + 1);
    m.n--;
    m.waffen = Math.min(m.waffen, m.n);   // wer verschwindet, nimmt seine Waffe mit
  }
  /** Gilt für genau diese Person: Kommt jemand Neues auf den Platz, gilt der Name nicht mehr. */
  umbenennen(id, name, test) {
    const g = this.gesichter.get(id), neu = sauber(name ?? g?.f.name, 16);
    if (!g || g.fest) return nein('Das ist keiner von deinen Leuten.');
    if (!neu) return nein('Ein Name muss sein.');
    if (test) return ja();
    for (const k of Object.keys(g.m.namen)) if (parseInt(k, 10) === g.platz) delete g.m.namen[k];
    g.m.namen[`${g.platz}${g.m.plaetze[g.platz]}`] = g.f.name = neu;
    return ja(`Gemerkt: ${neu}.`);
  }
  /** Eine Festnahme auf der Straße: Wer zu sehen ist, wird sichtbar von einem Beamten abgeholt. */
  #festnehmen(m) {
    const s = this.imperium, b = this.bewohner, dabei = this.#dabei(m);
    const hier = [...this.gesichter.values()].filter((g) => g.m === m && !g.fest && !g.geht && !g.f.verletzt && g.f.karte === 'stadt' && b.sichtbar(g.f.x, g.f.y) && dabei.includes(g.platz));
    const g = hier[Math.floor(b.zufall() * hier.length)];
    const platz = g ? g.platz : dabei[Math.floor(b.zufall() * dabei.length)];
    const name = g?.f.name ?? m.namen[`${platz}${m.plaetze[platz]}`] ?? 'Jemand';
    this.#verlieren(m, platz);
    m.fest++;
    s.melden?.(`${name} aus deiner Mannschaft (${ortsname(m.ort)}) wurde festgenommen.`, 'schlecht');
    if (!g) return;
    const von = b.randpunkt(g.f, b.zufall() * 6.28) ?? { x: g.f.x + 260, y: g.f.y };
    const cop = polizist(s, { ...freierPunkt('stadt', von.x, von.y), karte: 'stadt' }, { typ: 'verteidigen', x: g.f.x, y: g.f.y });
    g.fest = { cop, seit: b.zeit, ab: false };
  }
  #irgendwen(m) { const l = this.#dabei(m); this.#verlieren(m, l[Math.floor(this.bewohner.zufall() * l.length)]); }

  get imperium() { return this.bewohner.imperium; }
  get personen() { let n = 0; for (const m of this.liste.values()) n += m.n; return n; }
  #fuehrer(m) { const f = this.imperium.figuren?.get?.(m.fuehrer); return f?.besitzer === 'ich' ? f : null; }
  #gerufen(m) { return this.#fuehrer(m)?.auftrag?.typ === 'folgen'; }
  /** Leistung der Gruppe 0..1: Laune, Können und jemand, der sagt, wo es langgeht. */
  #kraft(m) { const f = this.#fuehrer(m); return (0.5 + m.stimmung / 200) * (0.65 + 0.12 * m.koennen) * (f && lebt(f) ? 0.8 + 0.05 * zahl(f.werte?.loyalitaet, 1, 5, 3) : 0.4); }
  /** Wie viele Leute jemand führen kann. */
  hoechstens() { return GROESSE; }
  /** Wie viele Mitglieder gerade neben `z` stehen: Räuber zählen die mit. */
  begleiter(z) { let n = 0; for (const g of this.gesichter.values()) if (g.f.karte === z.karte && lebt(g.f) && abstand(g.f, z) < 260) n++; return n; }

  schutz(viertel) { let n = 0; for (const m of this.liste.values()) if (m.art === 'wache' && m.ort === viertel) n += (m.n + m.waffen * 0.2 * WAFFEN[m.waffe].staerke) * this.#kraft(m); return rund(klemme(n / 6, 0, 1), 2); }
  /** Beschützer rund um einen Punkt: wer ihn oder seine Gegend bewacht, gewichtet nach Waffen. Zählt auch, wenn niemand zu sehen ist. */
  wachenBei(p, weite = 380) {
    let n = 0;
    for (const m of this.liste.values()) {
      const f = this.#fuehrer(m);
      if (m.art !== 'wache' || !f || !lebt(f) || f.pause) continue;
      const a = f.auftrag?.typ === 'folgen' ? f : this.#anker(m);
      if (a.karte === 'stadt' && abstand(a, p) < weite) n += m.n * 0.6 + m.waffen * 0.4;
    }
    return n;
  }
  haende(karte) { let n = 0; for (const m of this.liste.values()) if (m.art === 'feld' && m.ort === karte) n += m.n * this.#kraft(m); return rund(n / 3, 1); }

  /** Wer führt, ist kein Dealer mehr. */
  #rollen() {
    const fuehrer = new Set([...this.liste.values()].map((m) => m.fuehrer));
    for (const f of this.imperium.figuren?.values?.() ?? []) {
      if (f.besitzer !== 'ich') continue;
      if (!fuehrer.has(f.id)) { if (f.rolle === 'fuehrer') { delete f.rolle; if (f.auftrag?.typ === 'fuehren') f.auftrag = { typ: 'warten' }; } continue; }
      if (f.rolle === 'fuehrer') continue;
      f.rolle = 'fuehrer';
      const a = f.auftrag?.typ;
      if (a === 'verkaufen' || (a === 'warten' && !f.vorarbeiter)) f.auftrag = { typ: 'fuehren' };
      if (f.k) f.k.amPlatz = false;
    }
  }

  /** Auftrag `fuehren`: zum Treffpunkt der Mannschaft gehen und dort bleiben. */
  fuehrerTick(f, dt) {
    const m = [...this.liste.values()].find((x) => x.fuehrer === f.id), s = this.imperium;
    if (!m) { f.auftrag = { typ: 'warten' }; return; }
    const p = this.#punkt(m), e = m.einsatz, { k } = f;
    if (f.karte !== p.karte) { nachKarte(s, f, dt, p.karte); return; }
    // Schüsse oder ein Angriff: Wer eine Waffe hat, geht mit nachsehen
    if (e && f.waffe !== 'keine') { if (hinkommen(s, f, dt, e, tempoVon(f) * 1.2, 70)) this.#umsehen(f, m.nr); return; }
    if (m.art === 'wache') {
      if (k.ruhe > s.zeit) { f.animation = 'stehen'; return; }
      const l = this.#rundgang(m);
      const ziel = l[(k.j ??= m.nr) % l.length];
      if (hinkommen(s, f, dt, ziel, tempoVon(f) * (m.mit && abstand(f, ziel) > 280 ? 1.2 : 0.6), 30)) { k.j++; k.ruhe = s.zeit + 1 + s.zufall() * 3; }
      return;
    }
    if (hinkommen(s, f, dt, p, tempoVon(f) * 0.8, 40)) f.animation = 'stehen';
  }

  // --- Quelle ---

  #halle(id) { return this.imperium.logistik?.hallen?.get?.(id) ?? null; }
  #quellePunkt(q) {
    const s = this.imperium;
    if (q === 'versteck') return s.heim ?? KARTEN.stadt.orte.versteck;
    return this.#halle(q) ?? (s.logistik?.eigener?.(q) ? vorPlatz(q) : null);
  }
  #vorrat(q) {
    const s = this.imperium;
    if (q === 'versteck') return Math.floor(davon(s.konto, 'schnee', 'lagerWare'));
    const h = this.#halle(q);
    if (h) return Math.floor(zahl(h.ware, 0, 1e7, 0));
    return s.logistik?.eigener?.(q) ? Math.floor(s.logistik.vorrat(q, 'schnee')) : 0;
  }
  #nimm(q, n) {
    if (q === 'versteck') { n = Math.max(0, Math.min(n, this.#vorrat(q))); if (n) nehmen(this.imperium.konto, n, 'schnee', 'lagerWare'); return n; }
    const korb = { ware: 0 };
    this.imperium.logistik?.entnehmen?.(q, n, 'schnee', korb);
    return korb.ware;
  }
  quellenName(q) { return q === 'versteck' ? 'Zuhause' : this.#halle(q)?.name ?? this.imperium.logistik?.name?.(q) ?? q; }
  /** Für die Menüs: woher eine Mannschaft holen kann. */
  quellen() {
    const s = this.imperium, ids = ['versteck', ...[...(s.bauten?.keys?.() ?? [])].filter((id) => s.logistik?.eigener?.(id)), ...[...(s.logistik?.hallen?.keys?.() ?? [])].filter((id) => halleGenutzt(s, id))];
    return ids.map((id) => ({ id, name: this.quellenName(id), ware: this.#vorrat(id) }));
  }

  /** Jemand geht zur Quelle, holt Ware und trägt sie zurück. Sieht man ihn, zählt sein wirklicher Weg. */
  #holen(m) {
    const { zeit } = this.bewohner, ziel = this.#quellePunkt(m.quelle), p = this.#punkt(m), h = m.holt;
    if (!h) {
      if (!ziel || m.ware >= m.n * 4 || this.#vorrat(m.quelle) < 1) return;
      m.holt = { phase: 'hin', ab: zeit, bis: zeit + (abstand(p, ziel) * 1.3) / TEMPO + 2, menge: 0, platz: this.#dabei(m)[0] };
      return;
    }
    const dort = h.phase === 'hin' ? ziel : p;
    if (!(m.plaetze[h.platz] >= 'a') || !dort) { m.holt = null; return; }   // der Träger ist weg, samt Ware
    const g = [...this.gesichter.values()].find((x) => x.m === m && x.platz === h.platz && !x.geht), sichtbar = g && this.bewohner.sichtbar(g.f.x, g.f.y);
    if (!(sichtbar ? abstand(g.f, dort) < 70 || zeit > h.bis + 30 : zeit >= h.bis)) return;
    if (h.phase === 'zurueck') { m.ware += h.menge; m.holt = null; return; }
    const menge = this.#nimm(m.quelle, TRAGEN);
    if (menge < 1) { m.holt = null; return; }
    Object.assign(h, { phase: 'zurueck', menge, ab: zeit, bis: zeit + (h.bis - h.ab) });
    m.gesagt = false;
  }

  /** Verkäufer geben Waffen aus älteren Ständen zurück; Begleiter ziehen mit ihren Leuten um. */
  #ordnen(m) {
    const s = this.imperium;
    if (m.art !== 'wache' && m.waffen > 0) {
      const waffe = m.waffe, n = this.#waffenZurueck(m);
      m.waffe = 'keine'; this.#austeilen(m);
      s.melden?.(`${this.#fuehrer(m)?.name ?? 'Deine Leute'}: Waffen tragen jetzt nur noch Beschützer. Zurück in deinem Vorrat: ${n} × ${WAFFEN[waffe].name}.`, 'info');
    }
    // Einmal zugewiesen, für immer: Wer noch keine hat oder neu ist, nimmt sich eine aus dem Vorrat
    if (m.art === 'wache' && m.waffe !== 'keine' && m.waffen < m.n && s.waffen?.[m.waffe] > 0) {
      const vorher = m.waffen;
      this.#bewaffnen(m, m.waffe);
      s.melden?.(`${this.#fuehrer(m)?.name ?? 'Deine Beschützer'}: ${m.waffen - vorher} × ${WAFFEN[m.waffe].name} aus deinem Vorrat genommen. Jetzt haben ${m.waffen} von ${m.n} eine.`, 'info');
    }
    if (!m.mit) return;
    const z = this.#schuetzling(m);
    if (!z || this.#fuehrer(m)?.auftrag?.typ === 'bewachen') { m.mit = ''; if (!z) s.melden?.(`${this.#fuehrer(m)?.name ?? 'Deine Beschützer'}: Die Dealer gibt es nicht mehr. Wir passen jetzt auf das Viertel auf.`, 'info'); return; }
    m.ort = z.ort;
  }
  #schuetzling(m) { const z = m.mit ? this.liste.get(m.mit) : null; return z?.art === 'verkauf' ? z : null; }
  /** Welche Beschützer mit dieser Mannschaft gehen. */
  beschuetzer(id) { return [...this.liste.values()].filter((m) => m.art === 'wache' && m.mit === id); }
  #leuteVon(m) { return `${this.#fuehrer(m)?.name ?? 'Dealer'}, ${ortsname(m.ort)}`; }
  /** Wo der Träger gerade ist: Einer der Beschützer geht mit ihm die Ware holen. */
  #traeger(m, platz) {
    const z = this.#schuetzling(m), h = z?.holt;
    if (!h || this.#dabei(m)[0] !== platz || !(z.plaetze[h.platz] >= 'a')) return null;
    const g = [...this.gesichter.values()].find((x) => x.m === z && x.platz === h.platz && !x.geht && !x.f.verletzt), p = g?.f ?? this.#wo(z, h.platz);
    return { x: p.x - 34, y: p.y + 12, karte: p.karte };
  }

  #sagen(m, text) {
    if (m.gesagt) return;
    m.gesagt = true;
    this.imperium.melden?.(`${this.#fuehrer(m)?.name ?? 'Deine Mannschaft'}: ${text}`, 'schlecht');
  }

  // --- Takt ---

  tick(dt) {
    const { zeit } = this.bewohner;
    if (zeit >= this.#sekunde) {
      this.#sekunde = zeit + 1;
      const { tag } = this.bewohner.uhr;
      if (this.#tag !== tag) { if (this.#tag !== null) this.#zahltag(); this.#tag = tag; }
      this.#rollen();
      for (const m of this.liste.values()) { this.#ordnen(m); this.#arbeiten(m); this.#vertreiben(m); if (m.einsatz && zeit > m.einsatz.bis) this.#vorbei(m); }
      this.#zeigen();
      this.#faerben();
    }
    for (const [id, g] of this.gesichter) this.#gesichtTick(id, g, dt);
  }
  neuerTag() { /* Der Tageswechsel folgt der gemeinsamen Uhr, siehe tick. */ }

  #markt() { const s = this.imperium; return [s.markt, s.maerkte, s.handel, s.kundschaft].find((x) => typeof x?.absatz === 'function') ?? null; }

  #arbeiten(m) {
    if (!m.n || this.#fuehrer(m)?.pause) return;
    const s = this.imperium, k = s.konto, kraft = this.#kraft(m);
    // Bei viel Hitze wird tagsüber festgenommen, im Schnitt so viele wie früher auf einen Schlag am Zahltag.
    const heiss = zahl(s.hitze?.get?.(m.ort), 0, 100, 0);
    if (m.art !== 'feld' && heiss > 35 && this.bewohner.zufall() < (m.n * ((heiss - 35) / 65) * 0.16) / (s.tagDauer ?? TAG)) this.#festnehmen(m);
    if (!m.n) return;
    m.stimmung = klemme(m.stimmung + (62 - m.stimmung) * 0.0008, 0, 100);
    if (m.art === 'wache') { const g = s.gebiete?.get?.(m.ort); if (g?.besitzer === 'ich') g.einfluss = Math.min(100, g.einfluss + m.n * kraft * 0.0015); return; }
    if (m.art === 'feld') return;
    // Wer beim Chef mitläuft, verkauft nicht
    if (this.#gerufen(m)) return;
    if (!m.quelle) return this.#sagen(m, 'Woher sollen wir die Ware holen? Ohne Quelle verkaufen wir nichts.');
    this.#holen(m);
    if (m.ware < 1) { m.leer = Math.min(1, (m.leer ?? 0) * 0.995 + 0.005); if (!m.holt && this.#vorrat(m.quelle) < 1) this.#sagen(m, `Keine Ware mehr: ${this.quellenName(m.quelle)} ist leer.`); return; }
    if (zahl(s.einsatzstufe?.(m.ort), 0, 4, 0) === 4) return;
    // Jeder hat seine eigene Ecke, wie ein einzelner Dealer. Wer gerade Ware holt, fehlt an der Ecke.
    m.leer = (m.leer ?? 0) * 0.995;
    const ecken = Math.min(GROESSE, m.n - (m.holt ? 1 : 0)), markt = this.#markt();
    if (ecken < 1) return;   // wer allein ist, kann nicht holen und verkaufen
    let menge = 0, geld = 0, verbrauch = 0;
    if (markt) for (let i = 0; i < ecken; i++) {
      const r = markt.absatz(m.ort, (m.ecken ??= [])[i] = Object.assign(m.ecken[i] ?? { id: `${m.id}e${i}` }, { ware: (m.ware - verbrauch) / (ecken - i), stimmung: m.stimmung, werte: { verkauf: m.koennen } }), 1);
      menge += r.menge; geld += r.menge * r.preis; verbrauch += r.verbrauch;
    } else {
      const w = VIERTEL.find((v) => v.id === m.ort)?.wohlstand ?? 1, h = zahl(s.hitze?.get?.(m.ort), 0, 100, 0);
      m.offen += (ecken * 0.115 * (0.45 + 0.28 * m.koennen) * kraft * this.bewohner.kundschaft(m.ort) * (1 - Math.max(0, h - 60) / 70)) / (1 + 0.28 * (ecken - 1));
      menge = Math.min(Math.floor(m.offen), Math.floor(m.ware)); m.offen -= Math.floor(m.offen); verbrauch = menge; geld = menge * STRASSE * (0.8 + 0.2 * w);
    }
    if (!menge) return;
    m.ware = Math.max(0, m.ware - verbrauch); m.koennen = Math.min(3, m.koennen + menge * 0.0006);
    // Der Vorarbeiter bringt das Geld heim. Ein Viertel behalten die Leute, untreue Vorarbeiter etwas mehr.
    const f = this.#fuehrer(m), schwund = f ? Math.max(0, 3.2 - zahl(f.werte?.loyalitaet, 1, 5, 3)) * 0.05 : 0.25, mein = rund(geld * 0.75 * (1 - schwund), 2);
    if (m.kasse && s.geldlager) geldAbliefern(s, m.kasse, mein); else k.lagerGeld = rund(zahl(k.lagerGeld, 0, 1e13, 0) + mein, 2);
    m.heute.verkauft += menge; m.heute.geld = rund(m.heute.geld + mein, 2);
    s.zaehlen?.('wareVerkauft', menge); s.zaehlen?.('geldVerdient', mein); s.buch?.buchen('leute', mein, `Trupp ${VIERTEL.find((v) => v.id === m.ort)?.name ?? ''}`.trim());
    k.ruf = zahl(k.ruf, 0, 1e9, 0) + menge * 0.05;
    // Zählt wie bei einzelnen Dealern: Einfluss im Viertel, und die Bande dort sieht zu
    if (s.gebiete?.has?.(m.ort) && s.istBande) einflussBewegen(s, m.ort, menge * 0.22);
    if (f && lebt(f) && f.karte === 'stadt') s.rivalen?.verkaufGesehen?.({ x: f.x, y: f.y, figur: f.id, menge, geld });
    s.hitzePlus?.(m.ort, menge * 0.06); s.fahndungPlus?.(menge * 0.03);
  }

  #zahltag() {
    const s = this.imperium, k = s.konto, z = () => this.bewohner.zufall();
    let summe = 0, offen = 0, gegangen = 0;
    for (const m of [...this.liste.values()]) {
      const lohn = m.n * ARTEN[m.art].lohn, h = zahl(s.hitze?.get?.(m.ort), 0, 100, 0), f = this.#fuehrer(m);
      if (m.kasse && s.geldlager && k.lagerGeld < lohn) k.lagerGeld = rund(k.lagerGeld + geldRaus(s, m.kasse, lohn - k.lagerGeld), 2);
      if (k.lagerGeld + k.geld >= lohn) { const a = Math.min(k.lagerGeld, lohn); k.lagerGeld = rund(k.lagerGeld - a, 2); k.geld = rund(Math.max(0, k.geld - (lohn - a)), 2); summe += lohn; m.stimmung = Math.min(100, m.stimmung + 4); } else { offen++; m.stimmung = Math.max(0, m.stimmung - 28); }
      if (h > 60) m.stimmung = Math.max(0, m.stimmung - (h - 60) / 4);
      m.ohne = f ? 0 : m.ohne + 1;
      const laeuft = Math.min(m.n, Math.floor((m.n * Math.max(0, 38 - m.stimmung)) / 38 * 0.35 + z() * 0.6));
      for (let i = 0; i < laeuft; i++) this.#irgendwen(m);
      gegangen += laeuft;
      m.gestern = { ...m.heute, lohn, weg: m.fest + laeuft }; m.fest = 0; m.heute = { verkauft: 0, geld: 0 };
      if (m.ohne >= 2 || m.n <= 0) { this.#aufloesen(m); s.melden?.(`Die Mannschaft ${ortsname(m.ort)} gibt es nicht mehr${m.ohne >= 2 ? ': Niemand hat ihr gesagt, was zu tun ist' : ''}.`, 'schlecht'); }
    }
    if (summe) s.melden?.(`Mannschaften: ${dollar(summe)} Lohn ausgezahlt.`, 'info');
    if (offen) s.melden?.(`${offen === 1 ? 'Eine Mannschaft hat' : `${offen} Mannschaften haben`} keinen Lohn bekommen.`, 'schlecht');
    if (gegangen) s.melden?.(`Aus deinen Mannschaften: ${gegangen} gegangen.`, 'schlecht');
  }

  #aufloesen(m) {
    this.liste.delete(m.id);
    this.#waffenZurueck(m);
    heimDazu(this.imperium, { schnee: Math.floor(m.ware + (m.holt?.menge ?? 0)) });
    for (const [id, g] of this.gesichter) if (g.m === m) this.#weg(id);
    this.#rollen();
  }

  // --- Sichtbare Mitglieder ---

  #punkt(m) {
    const key = `${m.id}${m.ort}`;
    if (!this.#punkte.has(key)) {
      const karte = m.art === 'feld' ? m.ort : 'stadt', feld = karte !== 'stadt' && [...(this.imperium.markt?.felder?.values?.() ?? [])].find((l) => l.besitzer === 'ich' && l.karte === karte);
      const p = karte === 'stadt' ? this.bewohner.treffIn(m.ort, `${this.bewohner.saat}|${this.imperium.name}|${m.id}`) : feld || KARTEN[karte].orte.versteck;
      this.#punkte.set(key, { ...freierPunkt(karte, p.x, p.y), karte });
    }
    return this.#punkte.get(key);
  }
  /** Fester Stehplatz je Person rund um den Treffpunkt. */
  #stelle(m, platz) {
    const key = `${m.id}${m.ort}|${platz}`;
    if (!this.#stellen.has(key)) {
      const p = this.#punkt(m), w = platz * 2.399 + m.nr, r = 30 + 34 * Math.sqrt(platz) * (m.art === 'wache' ? 1.8 : 1), q = freierPunkt(p.karte, p.x + Math.cos(w) * r, p.y + Math.sin(w) * r * 0.7);
      this.#stellen.set(key, { ...(p.karte === 'stadt' ? vomAsphalt(q) : q), karte: p.karte });
    }
    return this.#stellen.get(key);
  }
  /** Wo diese Person gerade ist oder hinwill. */
  #wo(m, platz) {
    const f = this.#fuehrer(m);
    if (f && (f.auftrag?.typ === 'folgen' || f.pause)) { const w = platz * 2.399, r = 34 + 9 * platz; return { x: f.x + Math.cos(w) * r, y: f.y + Math.sin(w) * r, karte: f.karte }; }
    if (m.art === 'wache') { const l = this.#rundgang(m); return this.#traeger(m, platz) ?? l[platz % l.length]; }
    const h = m.holt, p = this.#stelle(m, platz), q = h?.platz === platz && this.#quellePunkt(m.quelle);
    if (!q) return p;
    const t = klemme((this.bewohner.zeit - h.ab) / Math.max(1, h.bis - h.ab), 0, 1), [a, b] = h.phase === 'hin' ? [p, q] : [q, p];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, karte: p.karte, ziel: b };
  }
  // --- Rundgang, Waffen, Alarm ---

  /** Worum herum aufgepasst wird: was der Führer beschützt, sonst der Treffpunkt im Viertel. */
  #anker(m) {
    const mit = this.#schuetzling(m);
    if (mit) {   // gerufene Dealer laufen mit ihrem Führer, sonst stehen sie am Treffpunkt
      const c = this.#fuehrer(mit), p = c && c.karte === 'stadt' && (c.auftrag?.typ === 'folgen' || c.pause) ? c : this.#punkt(mit);
      return { x: p.x, y: p.y, karte: 'stadt', eng: 120 };
    }
    const f = this.#fuehrer(m), a = f?.auftrag, z = a?.typ === 'bewachen' && f.karte === 'stadt' ? (a.figur ? this.imperium.figur(a.figur) : a) : null;
    return Number.isFinite(z?.x) && (z.karte ?? 'stadt') === 'stadt' ? { x: z.x, y: z.y, karte: 'stadt', eng: 170 } : this.#punkt(m);
  }
  #rundgang(m) {
    const p = this.#anker(m), key = `${p.karte}|${Math.round(p.x / 120)}|${Math.round(p.y / 120)}`;
    if (m.rundgang?.key !== key) {
      const r = p.eng ?? 300;
      m.rundgang = { key, punkte: [0, 1, 2, 3, 4, 5].map((i) => { const w = i * 1.047 + m.nr, q = freierPunkt(p.karte, p.x + Math.cos(w) * r, p.y + Math.sin(w) * r * 0.75); return { ...(p.karte === 'stadt' ? vomAsphalt(q) : q), karte: p.karte }; }) };
    }
    return m.rundgang.punkte;
  }
  #umsehen(f, i) { f.animation = 'stehen'; f.richtung = ['links', 'unten', 'rechts', 'oben'][Math.floor(this.bewohner.zeit / 1.3 + i) % 4]; }

  /** Die ersten auf der Liste bekommen, was da ist. Wachen ohne Waffe haben jede zweite ein eigenes Messer. */
  #waffeVon(m, platz) { return this.#dabei(m).indexOf(platz) < m.waffen ? m.waffe : m.art === 'wache' && platz % 2 === 0 ? 'messer' : 'keine'; }
  #austeilen(m) { for (const g of this.gesichter.values()) if (g.m === m) g.f.waffe = this.#waffeVon(m, g.platz); }
  #waffenZurueck(m) { const n = m.waffen, { waffen } = this.imperium; if (n && waffen) waffen[m.waffe] = (waffen[m.waffe] ?? 0) + n; m.waffen = 0; return n; }
  #bewaffnen(m, waffe) {
    const { waffen } = this.imperium;
    if (m.waffe !== waffe) { this.#waffenZurueck(m); m.waffe = waffe; }
    const n = Math.min(m.n - m.waffen, waffen[waffe] ?? 0);
    if (n > 0) { waffen[waffe] -= n; m.waffen += n; }
    this.#austeilen(m);
  }

  #wehrhaft(m) { return m.art === 'wache' || m.waffen > 0; }
  /** Ist jemand von der Gruppe höchstens `weite` von `p` weg? Nur wer als Figur da ist, kann eingreifen. */
  #inDerNaehe(m, p, weite) {
    const f = this.#fuehrer(m), nah = (g) => g && lebt(g) && !g.verletzt && g.karte === (p.karte ?? 'stadt') && abstand(g, p) < weite;
    return nah(f) || [...this.gesichter.values()].some((g) => g.m === m && !g.geht && nah(g.f));
  }
  /** `f` wurde von `von` getroffen. Die eigene Gruppe schlägt immer zurück, bewaffnete in der Nähe helfen. */
  angegriffen(f, von) {
    const s = this.imperium;
    if (!von?.id || von === s.ich || von.besitzer === 'ich' || von.mannschaft || !(f === s.ich || f.besitzer === 'ich' || f.mannschaft)) return;
    for (const m of this.liste.values()) {
      const eigene = f.mannschaft === m.id || f.id === m.fuehrer, mit = this.#schuetzling(m), meine = mit && (f.mannschaft === mit.id || f.id === mit.fuehrer);
      if (!eigene && !(this.#wehrhaft(m) && this.#inDerNaehe(m, f, meine ? GEHOER : BEISTAND))) continue;
      const neu = m.einsatz?.art !== 'angriff';
      if (neu || !lebt(s.figur(m.einsatz.gegner) ?? { leben: 0 })) m.einsatz = { art: 'angriff', x: von.x, y: von.y, gegner: von.id, bis: this.bewohner.zeit + 25, ende: this.bewohner.zeit + 90 };
      if (neu) s.melden?.(`${this.#fuehrer(m)?.name ?? 'Deine Leute'}: ${eigene ? 'Wir werden angegriffen' : f === s.ich ? 'Der Chef wird angegriffen' : `${f.name} wird angegriffen`}!${this.#wehrhaft(m) ? ' Wir wehren uns.' : this.beschuetzer(m.id).length ? ' Die Beschützer kommen.' : ' Wir haben keine Waffen!'}`, 'schlecht');
    }
  }
  wacht(figur) { return [...this.liste.values()].some((m) => m.art === 'wache' && m.fuehrer === figur); }
  /** Wachen, die es dürfen, gehen auf Dealer anderer Spieler in meinem Viertel los. */
  #vertreiben(m) {
    const f = this.#fuehrer(m), s = this.imperium;
    if (m.einsatz || m.art !== 'wache' || !f?.vertreibt || f.pause) return;
    for (const g of [f, ...[...this.gesichter.values()].filter((x) => x.m === m && !x.geht && !x.f.verletzt).map((x) => x.f)]) {
      const z = lebt(g) && naechsterStoerer(s, g, 400);
      if (!z) continue;
      m.einsatz = { art: 'angriff', x: z.x, y: z.y, gegner: z.id, bis: this.bewohner.zeit + 25, ende: this.bewohner.zeit + 60 };
      return vertreibenMelden(s, f, z);
    }
  }
  /** Ein Schuss in der Stadt: Wer aufpasst oder bewaffnet ist, läuft hin und sieht nach. */
  schuss(x, y) {
    const { zeit } = this.bewohner;
    for (const m of this.liste.values()) {
      if (m.einsatz || this.#fuehrer(m)?.pause || !this.#wehrhaft(m) || !this.#inDerNaehe(m, { x, y }, GEHOER)) continue;
      m.einsatz = { art: 'schuss', x, y, gegner: null, bis: zeit + 22, ende: zeit + 90 };
      if (zeit < (m.meldenAb ?? 0)) continue;
      m.meldenAb = zeit + 60; m.einsatz.gemeldet = true;
      this.imperium.melden?.(`${this.#fuehrer(m)?.name ?? 'Deine Leute'}: Schüsse in der Nähe. Wir sehen nach.`, 'info');
    }
  }
  #vorbei(m) {
    const e = m.einsatz;
    m.einsatz = null;
    for (const g of this.gesichter.values()) if (g.m === m) { g.f.k.gegner = null; g.f.k.ziel = null; }
    if (e.art === 'angriff' || e.gemeldet) this.imperium.melden?.(`${this.#fuehrer(m)?.name ?? 'Deine Leute'}: Alles wieder ruhig.`, 'gut');
  }
  #imEinsatz({ f, m, platz }, dt, gehe) {
    const e = m.einsatz, { k } = f, s = this.imperium, { zeit } = this.bewohner;
    if (f.karte !== 'stadt' && f.karte !== s.ich.karte) return false;
    if (f.waffe === 'keine' && m.art !== 'wache') {
      // Ohne Waffe bringt man sich in Sicherheit
      const w = Math.atan2(f.y - e.y, f.x - e.x);
      if (abstand(f, e) < 380) gehe({ x: f.x + Math.cos(w) * 240, y: f.y + Math.sin(w) * 240 }, 150, 20); else this.#umsehen(f, platz);
      return true;
    }
    let z = e.gegner ? s.figur(e.gegner) : null;
    if (z && (!lebt(z) || z.verletzt || z.karte !== f.karte || abstand(z, f) > 700)) z = null;
    if (!z && zeit >= (k.denken ?? 0)) { k.denken = zeit + 0.5; z = naechsterFeind(s, f, 380); if (z) { e.gegner = z.id; e.art = 'angriff'; } }
    if (z) { e.x = z.x; e.y = z.y; e.bis = Math.min(e.ende, Math.max(e.bis, zeit + 8)); kaempfen(s, f, dt, z); return true; }
    const w = platz * 1.257 + m.nr;
    if (gehe({ x: e.x + Math.cos(w) * 70, y: e.y + Math.sin(w) * 50 }, 150, 34)) this.#umsehen(f, platz);
    return true;
  }

  /** Ringe: Führer, seine Leute und die Leute eines Managers bekommen dieselbe Farbe. */
  #faerben() {
    const s = this.imperium, manager = s.listen?.eigene.filter((f) => f.vorarbeiter) ?? [], ids = [...new Set([...[...this.liste.values()].map((m) => m.fuehrer), ...manager.map((f) => f.id)])];
    for (const id of this.#farben.keys()) if (!ids.includes(id)) this.#farben.delete(id);
    for (const id of ids) if (!this.#farben.has(id)) { const weg = new Set(this.#farben.values()), i = FARBEN.findIndex((_, n) => !weg.has(n)); this.#farben.set(id, i < 0 ? this.#farben.size % FARBEN.length : i); }
    const farbe = (id) => FARBEN[this.#farben.get(id)];
    for (const f of s.listen?.eigene ?? []) { f.ring = this.#farben.has(f.id) ? farbe(f.id) : null; f.fuehrt = Boolean(f.ring); f.chef = null; }
    for (const m of manager) for (const f of team(s, m)) if (!f.ring) { f.ring = farbe(m.id); f.chef = m.id; }
    for (const { f, m } of this.gesichter.values()) { f.ring = farbe(m.fuehrer) ?? null; f.chef = m.fuehrer; }
  }

  #weg(id) { const g = this.gesichter.get(id); this.gesichter.delete(id); if (g?.fest) g.fest.cop.auftrag = { typ: 'streife', bis: this.imperium.zeit }; if (this.imperium.figuren.get(id) === g?.f) this.imperium.figuren.delete(id); }

  #zeigen() {
    const { ich } = this.imperium, b = this.bewohner, da = new Set();
    for (const m of this.liste.values()) {
      let n = 0;
      // Der Träger zuerst, sonst fehlte er bei großen Mannschaften
      const plaetze = this.#dabei(m).sort((x, y) => (y === m.holt?.platz) - (x === m.holt?.platz));
      for (const platz of plaetze) {
        if (n >= SICHTBAR) break;
        const id = `g${m.nr}_${platz}_${m.plaetze[platz]}`, g = this.gesichter.get(id), wo = this.#wo(m, platz);
        if (!(wo.karte === ich.karte && abstand(ich, g?.f ?? wo) < (g ? WEIT : NAH))) continue;
        n++; da.add(id);
        if (g) { g.geht = false; continue; }
        const start = wo.karte === 'stadt' && b.sichtbar(wo.x, wo.y) ? b.randpunkt(wo, platz * 1.05 + m.nr) ?? wo : wo;
        const f = b.gesicht(id, `${b.saat}|${this.imperium.name}|${m.id}|${platz}|${m.plaetze[platz]}`, start, { mannschaft: m.id, waffe: this.#waffeVon(m, platz) });
        f.k.fuehrer = m.fuehrer;
        if (wo.karte !== 'stadt') Object.assign(f, { karte: wo.karte }, freierPunkt(wo.karte, start.x, start.y));
        f.name = m.namen[`${platz}${m.plaetze[platz]}`] ?? f.name;
        this.gesichter.set(id, { f, m, platz, geht: false });
      }
    }
    // Wer nicht mehr dazugehört, geht; wen keiner sieht, der ist nur noch gerechnet
    for (const [id, g] of this.gesichter) {
      if (da.has(id) || g.f.verletzt || g.fest) continue;
      if (g.f.karte !== ich.karte || !b.sichtbar(g.f.x, g.f.y)) this.#weg(id); else g.geht = true;
    }
  }

  #gesichtTick(id, g, dt) {
    const { f, m, platz } = g, { k } = f, b = this.bewohner, s = this.imperium;
    if (s.figuren.get(id) !== f) { this.gesichter.delete(id); return; }
    if (f.verletzt) { f.animation = 'liegen'; if (b.zeit > (k.abholung ?? 0)) { this.#weg(id); this.#verlieren(m, platz); m.stimmung = Math.max(0, m.stimmung - 4); } return; }
    const gehe = (ziel, tempo, genau) => (f.karte === 'stadt' ? b.laufen(f, dt, ziel, tempo, genau) : gehen(s, f, dt, ziel, tempo, genau));
    if (g.fest) {
      const h = g.fest, { cop } = h, zeit = b.zeit - h.seit;
      if (!h.ab && (abstand(cop, f) < 80 || zeit > 20)) { h.ab = true; h.seit = b.zeit; cop.auftrag = { typ: 'streife', bis: s.zeit }; }
      else if (h.ab && (!s.figuren.has(cop.id) || !b.sichtbar(f.x, f.y) || zeit > 30)) return this.#weg(id);
      if (h.ab && abstand(cop, f) > 36) gehe(cop, 80, 30); else f.animation = 'stehen';
      return;
    }
    if (g.geht) { g.raus ??= b.randpunkt(f, id.length + b.zufall() * 6) ?? { x: f.x + 900, y: f.y }; gehe(g.raus, 66, 30); return; }
    if (m.einsatz && this.#imEinsatz(g, dt, gehe)) return;
    const chef = this.#fuehrer(m), folgt = chef?.auftrag?.typ === 'folgen' || chef?.pause;
    if (folgt || m.holt?.platz === platz) {
      const wo = this.#wo(m, platz), ziel = folgt ? wo : wo.ziel ?? wo;
      k.ziel = null;
      if (wo.karte !== f.karte) { f.animation = 'stehen'; return; }
      const weit = abstand(f, ziel);
      if (folgt && !(weit > 60 || (k.pfad.length && weit > 20))) f.animation = 'stehen'; else gehe(ziel, folgt && weit > 90 ? Math.max(146, tempoVon(chef)) : 85, folgt ? 20 : 40);
      return;
    }
    if (k.ruhe > b.zeit) { f.animation = 'stehen'; return; }
    if (m.art === 'wache') {
      // Jeder geht dieselbe Runde, aber versetzt: So ist immer jemand an einer anderen Ecke
      const l = this.#rundgang(m), t = this.#traeger(m, platz);
      if (t && t.karte === f.karte) { const weit = abstand(f, t); if (weit > 44 || (k.pfad.length && weit > 20)) gehe(t, weit > 140 ? 150 : 92, 18); else f.animation = 'stehen'; return; }
      const ziel = l[(k.j ??= platz) % l.length];
      if (gehe(ziel, m.mit && abstand(f, ziel) > 280 ? 150 : 66, 26)) { k.j++; k.ruhe = b.zeit + 1 + b.zufall() * 3; }
      return;
    }
    const p = this.#stelle(m, platz), r = 60;
    if (gehe(k.ziel ??= { x: p.x + (b.zufall() - 0.5) * r, y: p.y + (b.zufall() - 0.5) * r * 0.6 }, 58, 12)) { k.ziel = null; k.ruhe = b.zeit + 6 + b.zufall() * 14; }
  }

  // --- Befehle ---

  befehl(typ, d, test = false) {
    const s = this.imperium, k = s.konto;
    const zahlen = (n) => (s.zahlen ? s.zahlen(n, 'bar') : k.geld >= n ? ((k.geld -= n), true) : false);
    if (typ === 'mannschaftGruenden') {
      const f = typeof d.figur === 'string' ? s.figuren.get(d.figur) : null, preis = (f?.vorarbeiter ? 0 : VORARBEITER) + HANDGELD, mehr = { preis, zahlart: 'bar' };
      if (!f || f.besitzer !== 'ich' || f === s.ich) return nein('Dafür braucht es jemanden von deinen Leuten.');
      if (typeof d.art !== 'string' || !Object.hasOwn(ARTEN, d.art) || !ortOk(d.art, d.ort)) return nein('Was sollen sie wo tun?', mehr);
      if ([...this.liste.values()].some((m) => m.fuehrer === f.id)) return nein(`${f.name} führt schon eine Mannschaft.`, mehr);
      if (this.liste.size >= HOECHSTENS) return nein(`Mehr als ${HOECHSTENS} Mannschaften hält keiner zusammen.`, mehr);
      if (k.geld < preis) return nein(`${dollar(preis)} bar, für den Anfang und das Handgeld.`, mehr);
      if (test) return ja('', mehr);
      if (!zahlen(preis)) return nein('Dafür fehlt Bargeld.', mehr);
      const m = this.#anlegen({ art: d.art, ort: d.ort, fuehrer: f.id, n: 1, stimmung: 65, ware: 0, koennen: 1.3, ohne: 0, plaetze: '', quelle: '', waffe: 'keine', waffen: 0 });
      if (f.auftrag?.typ === 'folgen') auftragSetzen(s, f, { typ: 'fuehren' });   // gleich auf den Posten, nicht mir hinterher
      this.#rollen();
      return ja(`${f.name} führt jetzt eine Mannschaft: ${ARTEN[m.art].name}, ${ortsname(m.ort)}.${m.art === 'verkauf' ? ' Sag noch, woher die Ware kommt.' : ''}`, { ...mehr, mannschaft: m.id });
    }
    if (!BEFEHLSNAMEN.includes(typ)) return null;
    const m = typeof d.mannschaft === 'string' ? this.liste.get(d.mannschaft) : [...this.liste.values()].find((x) => x.fuehrer === d.figur);
    if (!m) return nein('Diese Mannschaft gibt es nicht.');
    const f = this.#fuehrer(m);
    if (typ === 'mannschaftPlus' || typ === 'mannschaftWerben') {
      const max = this.hoechstens(), n = Math.min(typ === 'mannschaftPlus' ? 1 : ganz(d.menge, 1, GROESSE, 1), max - m.n), preis = n * HANDGELD, mehr = { preis, zahlart: 'bar' };
      if (!f) return nein('Ohne Führung kommt niemand dazu.');
      if (n < 1) return nein(`Mehr als ${max} Leute kann ${f.name} nicht führen. Lass noch jemanden eine Mannschaft führen.`);
      if (k.geld < preis) return nein(`Handgeld: ${dollar(preis)} bar.`, mehr);
      if (test) return ja('', mehr);
      if (!zahlen(preis)) return nein('Dafür fehlt Bargeld.', mehr);
      m.koennen = rund((m.koennen * m.n + 1.2 * n) / (m.n + n), 3); m.n += n; this.#besetzen(m);
      if (m.waffe !== 'keine') this.#bewaffnen(m, m.waffe);
      return ja(`Jetzt sind es ${m.n}.`, mehr);
    }
    if (typ === 'mannschaftMinus') {
      if (m.n <= 1) return nein('Das ist die letzte Person. Löse die Mannschaft auf.');
      if (test) return ja();
      const waffe = m.waffe, waffen = this.#waffenZurueck(m);
      m.n--; this.#besetzen(m);
      if (waffen) this.#bewaffnen(m, waffe);
      return ja(`Eine Person geht. Es bleiben ${m.n}.`);
    }
    if (typ === 'mannschaftRufen' || typ === 'mannschaftHeim') {
      const ruf = typ === 'mannschaftRufen';
      if (!f || !lebt(f)) return nein('Gerade führt sie niemand.');
      if (f.auftrag?.typ === (ruf ? 'folgen' : 'fuehren')) return nein(ruf ? 'Sie sind schon unterwegs zu dir.' : 'Sie sind schon auf ihrem Posten.');
      if (test) return ja();
      if (auftragSetzen(s, f, { typ: ruf ? 'folgen' : 'fuehren' }) === false) return nein('Gerade geht das nicht.');
      return ja(ruf ? `${f.name} kommt mit den Leuten.` : `${f.name} geht mit den Leuten zurück.`);
    }
    if (typ === 'mannschaftWaffe') {
      const w = typeof d.waffe === 'string' && Object.hasOwn(WAFFEN, d.waffe) ? d.waffe : null;
      if (!w) return nein('Welche Waffe?');
      if (m.art !== 'wache' && w !== 'keine') return nein('Waffen tragen nur Beschützer. Lass eine Mannschaft von Beschützern mitgehen.');
      if (w === 'keine' ? !m.waffen : m.waffe === w && m.waffen >= m.n) return nein(w === 'keine' ? 'Sie haben keine Waffen von dir.' : 'Die haben alle schon.');
      if (w !== 'keine' && !(s.waffen[w] > 0)) return nein(`Keine ${WAFFEN[w].name} im Vorrat. Kauf welche im Waffenladen.`);
      if (test) return ja();
      this.#waffenZurueck(m);
      if (w === 'keine') { m.waffe = 'keine'; this.#austeilen(m); return ja('Die Waffen liegen wieder in deinem Vorrat.'); }
      this.#bewaffnen(m, w);
      m.stimmung = Math.min(100, m.stimmung + 4);
      return ja(m.waffen >= m.n ? `Alle ${m.n} haben jetzt: ${WAFFEN[w].name}.` : `${m.waffen} von ${m.n} haben jetzt: ${WAFFEN[w].name}. Kaufst du neue, nehmen sich die anderen von allein eine.`);
    }
    if (typ === 'mannschaftBegleiten') {
      const z = typeof d.mit === 'string' && d.mit ? this.liste.get(d.mit) : null;
      if (m.art !== 'wache') return nein('Das machen nur Beschützer.');
      if (d.mit !== '' && z?.art !== 'verkauf') return nein('Wen sollen sie begleiten?');
      if ((z?.id ?? '') === m.mit) return nein(z ? 'Die begleiten sie schon.' : 'Sie begleiten gerade niemanden.');
      if (!f || !lebt(f)) return nein('Gerade führt sie niemand.');
      if (test) return ja();
      if (z && f.auftrag?.typ !== 'fuehren' && !f.pause && auftragSetzen(s, f, { typ: 'fuehren' }) === false) return nein('Gerade geht das nicht.');
      m.mit = z?.id ?? '';
      if (z) m.ort = z.ort;
      return ja(z ? `${f.name} und die Beschützer begleiten jetzt: ${this.#leuteVon(z)}.` : `Sie passen wieder auf das Viertel auf: ${ortsname(m.ort)}.`);
    }
    if (typ === 'mannschaftQuelle') {
      const ort = typeof d.ort !== 'string' ? null : d.ort && d.ort === s.heim?.tuer ? 'versteck' : d.ort;
      if (m.art !== 'verkauf') return nein('Die brauchen keine Ware.');
      if (ort === null || (ort && !this.#quellePunkt(ort))) return nein('Dort kann man nichts holen.');
      if (ort === m.quelle) return nein('Dort holen sie schon.');
      if (test) return ja();
      // Was schon unterwegs ist, kommt trotzdem an
      if (m.holt?.phase === 'zurueck') m.ware += m.holt.menge;
      Object.assign(m, { quelle: ort, holt: null, gesagt: false });
      return ja(ort ? `Die Ware kommt jetzt von hier: ${this.quellenName(ort)}.` : 'Sie holen keine Ware mehr.');
    }
    if (typ === 'mannschaftKasse') {
      const o = d.ort ? geldOrt(s, d.ort) : null;
      if (m.art !== 'verkauf') return nein('Die nehmen kein Geld ein.');
      if (d.ort && !o) return nein('Dort kann kein Geld liegen.');
      if ((o?.id ?? '') === m.kasse) return nein('Dorthin bringen sie es schon.');
      if (test) return ja();
      m.kasse = o?.id ?? '';
      return ja(`Das Geld kommt jetzt hierhin: ${o ? `${o.name}. Ist dort voll, kommt es nach Hause` : 'Zuhause'}.`);
    }
    if (typ === 'mannschaftVerlegen') {
      const weg = ['bewachen', 'folgen'].includes(f?.auftrag?.typ);   // vom Bewachen oder Mitlaufen zurück ins Viertel
      if (!ortOk(m.art, d.ort) || (d.ort === m.ort && !weg && !m.mit)) return nein(d.ort === m.ort ? 'Dort sind sie schon.' : 'Wohin denn?');
      if (test) return ja();
      if (weg) auftragSetzen(s, f, { typ: 'fuehren' });
      if (m.holt?.phase === 'zurueck') m.ware += m.holt.menge;
      m.ort = d.ort; m.holt = null; m.mit = ''; m.stimmung = Math.max(0, m.stimmung - 3);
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
      const figur = m.fuehrer;
      if (this.gesichter.has(id)) liste.push({ befehl: 'umbenennen', daten: { figur: id }, text: 'Umbenennen' });
      dazu('mannschaftPlus', { figur }, 'Eine Person dazuholen');
      if (m.n > 1) dazu('mannschaftMinus', { figur }, 'Eine Person gehen lassen');
      if (this.#fuehrer(m)?.auftrag?.typ !== 'fuehren') dazu('mannschaftHeim', { figur }, 'Zurück auf den Posten');
      if (!this.#gerufen(m)) dazu('mannschaftRufen', { figur }, 'Zu mir rufen');
      if (m.art === 'wache') for (const waffe of Object.keys(WAFFEN)) dazu('mannschaftWaffe', { figur, waffe }, waffe === 'keine' ? 'Waffen zurücknehmen' : `${WAFFEN[waffe].name} (${s.waffen?.[waffe] ?? 0} im Vorrat)`);
      if (m.art === 'verkauf') { dazu('mannschaftKasse', { figur, ort: '' }, 'Zuhause'); if (s.geldlager) for (const o of geldOrte(s)) dazu('mannschaftKasse', { figur, ort: o.id }, o.name); }
      if (m.art === 'verkauf') for (const q of this.quellen()) dazu('mannschaftQuelle', { figur, ort: q.id }, `Ware holen: ${q.name}`);
      const paar = (w, z) => dazu('mannschaftBegleiten', { figur: w.fuehrer, mit: z.id }, this.#leuteVon(m === w ? z : w));
      if (m.art === 'wache') { dazu('mannschaftBegleiten', { figur, mit: '' }, 'Niemanden, sie bewachen das Viertel'); for (const z of this.liste.values()) if (z.art === 'verkauf') paar(m, z); }
      if (m.art === 'verkauf') for (const w of this.liste.values()) if (w.art === 'wache') paar(w, m);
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

  #nameVon(m, platz) { const g = [...this.gesichter.values()].find((x) => x.m === m && x.platz === platz); return g?.f.name ?? m.namen[`${platz}${m.plaetze[platz]}`] ?? 'Jemand'; }
  zustand(id) {
    const m = this.#mannschaftZu(id);
    if (!m) return null;
    const f = this.#fuehrer(m), laune = m.stimmung > 65 ? 'gut gelaunt' : m.stimmung > 40 ? 'zufrieden' : m.stimmung > 22 ? 'mürrisch' : 'kurz vor dem Gehen';
    const ware = m.art !== 'verkauf' ? (this.#schuetzling(m) ? ` Begleitet die Dealer von ${this.#fuehrer(this.#schuetzling(m))?.name ?? ortsname(m.ort)}.` : '') : m.quelle ? ` Ware: ${this.quellenName(m.quelle)}.` : ' Niemand hat gesagt, woher die Ware kommt.';
    const holt = m.art === 'verkauf' && m.holt ? { name: this.#nameVon(m, m.holt.platz), kommt: m.holt.phase !== 'hin', rest: Math.max(0, Math.round(m.holt.bis - this.bewohner.zeit)), menge: m.holt.menge } : null;
    const rat = m.art !== 'verkauf' ? [] : [
      ...(m.leer > 0.12 ? [this.#vorrat(m.quelle) < 1 && !m.holt ? `${m.quelle ? this.quellenName(m.quelle) : 'Das Lager'} ist leer.` : `Sie stehen oft ohne Ware da: Der Weg zu ${this.quellenName(m.quelle)} ist zu weit. Nimm ein Lager in der Nähe.`] : []),
      ...(zahl(this.imperium.einsatzstufe?.(m.ort), 0, 4, 0) === 4 ? ['Hier ist zu viel Polizei, sie verkaufen gerade nicht.'] : []), ...(this.imperium.markt?.rat?.(m.ort) ?? [])];
    return { id: m.id, holt, rat, jeder: Math.floor((m.ware * 100) / Math.max(1, m.n)), satz: `${f?.name ?? 'Niemand'} führt ${m.n} ${m.n === 1 ? 'Person' : 'Leute'}, ${this.#gerufen(m) ? 'gerade bei dir' : ortsname(m.ort)}, ${laune}.${ware}${m.art === 'verkauf' && m.gestern.geld ? ` Gestern ${dollar(m.gestern.geld)}.` : ''}`, bedarf: { leute: rund(m.n / GROESSE, 2), stimmung: rund(m.stimmung / 100, 2), ...(m.art === 'verkauf' && { ware: rund(klemme(m.ware / Math.max(1, m.n * 3), 0, 1), 2) }) }, quelle: m.quelle || null, gerufen: this.#gerufen(m), max: this.hoechstens(f, m.art) };
  }

  stand() { return [...this.liste.values()].map((m) => [m.art, m.ort, m.fuehrer, m.n, rund(m.stimmung), Math.floor(m.ware + (m.holt?.menge ?? 0)), rund(m.koennen, 2), m.ohne, m.nr, m.plaetze, m.quelle, m.waffe, m.waffen, m.namen, m.mit, [m.heute.verkauft, m.heute.geld, m.gestern.verkauft, m.gestern.geld].map((x) => Math.round(x)), ...(m.kasse ? [m.kasse] : [])]); }
}
