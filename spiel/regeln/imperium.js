// Die ganze Simulation eines Spielers. Ohne DOM, ohne Netz. Die Regeln stehen nach Themen in regeln-*.js.
import { Haeuser, heimPunkt, umrechnen } from '../stadt/haeuser.js';
import { heim, ortFuer } from './orte.js';
import { sichtungenSekunde } from './sichtungen.js';
import { atmen } from './rennen.js';
import { zustaendigLaden, zustaendigRunde } from './zustaendig.js';
import { KARTEN, blockiert, startpunkt } from '../stadt/welt.js';
import { Logistik } from '../handel/logistik.js';
import { STEGE, STUFEN, grossTag, heimPlatz } from '../handel/hallen.js';
import { Kassenbuch, artVon } from '../geld/kassenbuch.js';
import { Fahren } from '../handel/fahren.js';
import { Finanzen, wuerfel } from '../geld/bank.js';
import { Rivalen } from '../leute/rivalen.js';
import { Spitzel } from '../leute/spitzel.js';
import { Kreise } from '../leute/kreise.js';
import { Schutz, streifeTick } from '../leute/schutz.js';
import { Markt } from '../handel/markt.js';
import { sortenLaden } from '../handel/waren.js';
import { Bewohner } from '../stadt/bewohner.js';
import { geschlecht } from '../leute/baukasten.js';
import { NAMEN } from '../leute/geschichten.js';
import { AKTIEN, KRYPTO } from '../geld/boerse.js';
import { BAUTEN, EIGENE, HEBEL, KLUB, ORT_NAH, PLATZ_FLUG, SCHUTZ, START, TAG, VERSTECK, WAFFEN, WEGE, ZEIT_FAKTOR, dollar, einzahl, ganz, istObjekt, klemme, lebt, nah, rund, text, zahl } from './werte.js';
import { ALLE_AUSSEHEN, amBordstein, aussehenPruefen, MERKMALE, WERTE, entfernen, freierPunkt, ichBewegen, imWagen, istEigen, neuerKopf, ort, punktIn, stadtviertel, viertelName, viertelVon } from './figuren.js';
import { passantTick, passantenPflegen } from './passanten.js';
import { kaempferTick, liegenTick, listenBauen, notwehr, selbstverteidigung } from './kampf.js';
import { gebieteSekunde, verlieren } from './gebiete.js';
import { geldAusserHaus, geldLaden, geldOrte, heimOffen, heimPlatzGeld, loecherLaden } from './geldlager.js';
import { wachenAn, raeuberTick, raubSekunde, rivaleTick, truppe, wachenPflegen } from './gefahr.js';
import { einsatzDa, fahndungAbbauen, geplant, geschmiert, hitzePlus, hitzeRunde, laerm, polizeiSekunde, polizistTick, razziaPlanen, stufe, ueberfallSekunde, verhaften } from './polizei.js';
import { dealerSekunde, geschaefteSekunde, importeSekunde, launePruefen, markttag, produzierenTick, verkaufenTick, zahltag } from './handel.js';
import { managerBericht, managerLaden } from './manager.js';
import { MITTEL, ausfuehren, listeTick, schrittPruefen, spaehen, verfolgenTick } from './handlungen.js';
import { bandeBietet, depotAufloesen, depotSekunde, depotTag, depotwert, geschaeftSekunde, kryptowert, schichtTick, tischlimit } from './geld.js';
import { faellig, mieteLaden, mieteTag } from './faellig.js';
import { bauWeg, bauname, bautenSekunde, bauwert, platzDaten, waschgrenze } from './bauten.js';
import { auftraegeAnlegen, auftraegePruefen, entscheiden, ereignisSekunde, kannZahlen, raubFrage, steuerpruefung, zaehlen } from './geschichte.js';
import { auftragKosten, listenZeiten } from './auftraege.js';
import { jagdSekunde, lasterBezahlen } from './jagd.js';
import { pauseTick } from './pause.js';
import { auftragPruefen, befehl, bestechen, handlungenFuer, moeglich, revierSchmieren, taetigkeit, warteliste } from './befehle.js';
import { druckSenden, fremdeBewegen, gebietRaus, gebietRein, netzRein, partieRein, sicht, sichtRein, spielername } from './netz.js';

const BANDENNAMEN = { vipern: 'Vipern', krone: 'Krone', docks: 'Docks', hai: 'des Kredithais' };
const UNTERWEGS = ['folgen', 'warten', 'bewachen', 'angreifen', 'streife'];

/** Ein Vorname, der zum Aussehen passt: In NAMEN.vor stehen Männer und Frauen abwechselnd. */
function ersatzName(saat, aussehen) {
  const i = Math.floor(wuerfel(saat) * NAMEN.vor.length);
  return NAMEN.vor[i - (i % 2) + (geschlecht(aussehen) === 'w' ? 1 : 0)];
}

// Wofür Geld in den zehn Sekundenabschnitten kommt oder geht, wenn es niemand genauer bucht
const ABSCHNITTE = [['klub', 'sonst'], 'sonst', ['beute', 'raub'], ['beute', 'raub'], 'sonst', 'sonst', 'auftraege', 'boerse', 'sonst', 'sonst'];

export class Imperium {
  constructor({ name = 'Unbekannt', stand = null, zufall = Math.random, saat = 'solo', jetzt = () => Date.now(), wohnung = null, dreiWaren = false } = {}) {
    let g = istObjekt(stand) && [1, 2].includes(stand.version) ? stand : {};
    if (g.version === 1) g = { ...(istObjekt(g.hitze) && Object.hasOwn(g.hitze, 'ostkai') ? g : umrechnen(g)), haeuser: { liste: [] } };
    this._wohnung = g.version ? 'zuhause_1' : wohnung;
    this.name = spielername(name);
    this.saat = String(saat ?? '');
    // Gras und LSD neben Schnee: noch nicht fertig, deshalb nirgends angeboten.
    this.dreiWaren = dreiWaren === true || g.dreiWaren === true;
    this.zufall = zufall;
    this.jetzt = jetzt;
    this.zeitFaktor = ZEIT_FAKTOR;
    this.neu = !g.version;
    // Eine Uhr für alle im Raum: aus echter Zeit und Saat.
    this._partie = this.neu ? { start: this.jetzt(), offen: true } : partieRein(this, g.partie);
    this._spieltag = Math.floor(this.uhr);
    // Seitenwechsel: Nach dem Laden gilt kurz der gemeinsame Stand mehr als der eigene.
    this.zeit = zahl(g.zeit, 0, 1e9, 0);
    this.geladenBis = this.zeit + 15;
    this.nummer = ganz(g.nummer, 0, 1e9, 0);
    this.wegBudget = 1;
    this.fremde = new Map();
    this.figuren = new Map();
    this.listen = { eigene: [], feinde: [] };
    this._ausgabe = []; this._ereignisse = []; this._wahl = null; this._boni = {}; this._vermoegen = { bis: -1, wert: 0 };
    for (const n of ['krieg', 'alarm', 'druck', 'nachschub', 'gesehen', 'laermpegel', 'hitzeDelta', 'forderungen', 'geplantesMilitaer', 'geteilt', 'getroffen', 'raten', 'gebote', 'gesehenBis']) this[n] = new Map();
    this.bekannte = new Map();   // wer für mich arbeitet oder gearbeitet hat: { id, name, aussehen }
    this.geaendert = new Set();
    this.sichtungen = new Map(); // was die Karten zeigen dürfen
    this.einsaetze = []; this.vermisst = [];
    Object.assign(this, { polizeiAlarm: 0, schreckZeit: 0, ueberfall: null, razzia: null, schicht: null, geschaeft: null, letztesGeschaeft: null, gebotTakt: 0, hitzeSenden: this.zeit + 20, dorfAb: 0, drohenAb: 0, waffenZu: 0, kontrolleAb: this.zeit + 20, steuerAb: this.zeit + 200, exklusiv: null, umsatz: 0, kapitel: 1 });
    this.razziaAb = this.zeit + 150;
    // Der erste Spieltag ist frei von Räubern, danach kommt es, wann es kommt.
    this.naechsterRaub = Math.max(this.zeit + this.tagDauer * 0.25, this.tagDauer, zahl(g.raubAb, 0, this.zeit + this.tagDauer * 2, 0)) + this.zufall() * this.tagDauer * 0.7;
    this.einbruchAb = Math.max(this.zeit + 90, this.tagDauer * 2, zahl(g.einbruchAb, 0, this.zeit + this.tagDauer * 2, 0));
    this.geldlager = geldLaden(g.geldlager);
    // Von allein gewaschen wird nur, wer es ausdrücklich einschaltet. `waschen` aus alten Ständen war die Vorgabe und zählt nicht.
    this.loecher = loecherLaden(g.loecher);
    this.kasse = { waschen: g.kasse?.vonAllein === true, bleibt: ganz(g.kasse?.bleibt, 0, 1e8, 3000) };
    this.naechstesEreignis = this.zeit + (this.neu ? 75 : 30);
    this.#laden(g);
    this.logistik = new Logistik(this, istObjekt(g.logistik) ? g.logistik : null);
    // Ältere Stände: Wer schon ein Boot hat oder Ware am Steg, bekommt seine Halle dort geschenkt
    const { wege } = this, l = this.logistik, alt = g.wege;
    wege.hallen = Array.isArray(alt?.hallen) ? STEGE.filter((id) => alt.hallen.includes(id))
      : STEGE.filter((id) => l.vorrat(id) > 0 || l.anbord.some((e) => e.halle === id) || (id === 'bootssteg' && (alt?.halle ?? wege.boot > 0)));
    for (const id of STEGE) { const x = istObjekt(alt?.stufen) && istObjekt(alt.stufen[id]) ? alt.stufen[id] : {}; wege.stufen[id] = { halle: ganz(x.halle, 1, STUFEN, 1), boot: ganz(x.boot, 0, STUFEN, 1) }; }
    if (istObjekt(alt?.gross)) wege.gross = { tag: ganz(alt.gross.tag, 0, 1e7, 0), n: zahl(alt.gross.n, 0, 1e7, 0) };
    for (const id of STEGE) if (Number.isFinite(alt?.abgabe?.[id])) (wege.abgabe ??= {})[id] = ganz(alt.abgabe[id], 0, 1e4, 0);
    wege.hafen = wege.hallen.includes(alt?.hafen) ? alt.hafen : wege.hallen[0] ?? null;
    for (const id of STEGE) if (alt?.auto?.[id] > 0) wege.auto[id] = ganz(alt.auto[id], 20, 1e4, 20);
    // Früher gab es neben dem Boot am Steg eine eigene Dauerlieferung. Jetzt holt das Boot von allein, und das Geld von damals steckt im größeren Boot.
    if (wege.boot > 0 && wege.hafen) {
      const x = wege.stufen[wege.hafen], n = wege.boot;
      Object.assign(x, { halle: Math.max(x.halle, n), boot: Math.max(x.boot, n) });
      wege.auto[wege.hafen] ??= WEGE.boot.stufen[n - 1].menge;
      wege.boot = 0;
    }
    if (alt?.flugAus === true) wege.flugAus = true;
    this.buch = new Kassenbuch(this, g.buch);
    this.fahren = new Fahren(this, istObjekt(g.fahren) ? g.fahren : null);
    if (!istObjekt(g.fahren)) amBordstein(this);
    this.markt = new Markt(this, istObjekt(g.markt) ? g.markt : null);
    this.finanzen = new Finanzen(this, istObjekt(g.finanzen) ? g.finanzen : null);
    this.rivalen = new Rivalen(this, istObjekt(g.rivalen) ? g.rivalen : null);
    this.spitzel = new Spitzel(this, istObjekt(g.spitzel) ? g.spitzel : null);
    this.kreise = new Kreise(this, istObjekt(g.kreise) ? g.kreise : null);
    this.#leuteLaden(g);
    this.schutz = new Schutz(this, istObjekt(g.schutz) ? g.schutz : null);
    this.zustaendig = zustaendigLaden(this, g.zustaendig);
    listenBauen(this);
    this.bewohner = new Bewohner(this, istObjekt(g.bewohner) ? g.bewohner : null);
    auftraegeAnlegen(this, istObjekt(g.auftraege) ? g.auftraege : {});
    wachenPflegen(this, true);
    passantenPflegen(this);
    this.bewohner.fuellen();
    this._boni = this.finanzen.boni?.() ?? {};
    listenBauen(this);
    if (this.neu) { this._ausgabe.push({ typ: 'kapitel', nr: 1 }); }
  }

  // --- Laden: Der Spielstand liegt im gemeinsamen Raum, also jede Zahl prüfen. ---

  #laden(g) {
    const k = istObjekt(g.konto) ? g.konto : {}, geld = (n, sonst = 0) => rund(zahl(k[n], 0, 1e13, sonst), 2);
    this.konto = {
      geld: geld('geld', this.neu ? START.geld : 0), ware: ganz(k.ware, 0, 1e6, 0), bank: geld('bank', this.neu ? START.bank : 0), lagerGeld: geld('lagerGeld'), lagerWare: zahl(k.lagerWare, 0, 1e7, 0),
      fahndung: zahl(k.fahndung, 0, 100, 0), ansehen: zahl(k.ansehen, 0, 100, 10), ruf: zahl(k.ruf, 0, 1e9, 0), tag: ganz(k.tag, 1, 1e6, 1), tageszeit: this.uhr % 1,
    };
    sortenLaden(this.konto, k.sorten); sortenLaden(this.konto, k.lagerSorten, 'lagerWare');
    this.konto.zutat = ganz(k.zutat, 0, 1e4, 0);
    this.umsatz = zahl(g.umsatz, 0, 1e13, 0);
    this.miete = mieteLaden(g.miete, this.konto);
    this.kapitel = ganz(g.kapitel, 1, 99, 1);
    this.dabei = g.dabei === true;   // erst wer im Geschäft ist, hört von Banden, Versteigerungen und Schutzgeld
    this.marktlage = zahl(g.marktlage ?? g.markt, 0.8, 1.25, 1);
    this.schichten = ganz(g.schichten, 0, 1e6, 0); this.bestochen = ganz(g.bestochen, 0, 1e6, 0); this.tote = ganz(g.tote, 0, 1e6, 0);
    this.filialen = ganz(g.filialen, 0, 500, 0); this.versteck = ganz(g.versteck, 0, VERSTECK.length - 1, 0); this.baurabatt = zahl(g.baurabatt, 0, 0.5, 0); this.gewaschenHeute = zahl(g.gewaschenHeute, 0, 1e12, 0);
    this.waffen = Object.fromEntries(['messer', 'pistole', 'mp'].map((w) => [w, ganz(g.waffen?.[w], 0, 9999, 0)]));
    this.gunst = { polizei: zahl(g.gunst?.polizei, 0, 3600, 0), militaer: zahl(g.gunst?.militaer, 0, 3600, 0), politik: ganz(g.gunst?.politik, 0, 5, 0), jagd: zahl(g.gunst?.jagd, 0, 3 * TAG, 0), laster: zahl(g.gunst?.laster, 0, 2 * TAG, 0), lasterKennt: ganz(g.gunst?.lasterKennt, 0, 1, 0) };
    this.wege = { boot: ganz(g.wege?.boot, 0, 3, 0), flugzeug: ganz(g.wege?.flugzeug, 0, 3, 0), hallen: [], stufen: {}, auto: {}, hafen: null, naechste: 0, menge: 0 };
    this.lieferung = { boot: zahl(g.lieferung?.boot, 0, 600, 60), flugzeug: zahl(g.lieferung?.flugzeug, 0, 600, 60) };
    this.klub = { stufe: ganz(g.klub?.stufe, 0, KLUB.length, 0), kasse: zahl(g.klub?.kasse, 0, 1e5, 0) };
    this.klan = text(g.klan, 16) || null;
    this.wut = new Map(['vipern', 'krone', 'docks'].map((b) => [b, zahl(g.wut?.[b], 0, 100, 0)]));
    this.sauberTage = (Array.isArray(g.sauber) ? g.sauber : []).slice(-5).map((n) => zahl(n, 0, 1e12, 0));
    this.sauberHeute = zahl(g.sauberHeute, 0, 1e12, 0);
    this.ueberfallAb = Object.fromEntries(['polizei', 'kaserne', 'waffen'].map((o) => [o, this.zeit + zahl(g.ueberfallAb?.[o], 0, 700, 0)]));
    if (istObjekt(g.exklusiv) && stadtviertel.some((v) => v.id === g.exklusiv.viertel)) this.exklusiv = { viertel: g.exklusiv.viertel, bis: this.zeit + zahl(g.exklusiv.rest, 0, 900, 0), faktor: zahl(g.exklusiv.faktor, 1, 2, 1) };
    this.depot = {};
    for (const a of AKTIEN) {
      const p = istObjekt(g.depot) && Object.hasOwn(g.depot, a.id) ? g.depot[a.id] : null, stueck = zahl(p?.stueck, 0, 1e9, 0), einstand = zahl(p?.einstand, 0, 1e6, 0);
      if (stueck > 0 && einstand > 0) this.depot[a.id] = { stueck, einstand, hebel: Object.hasOwn(HEBEL, p.hebel) ? Number(p.hebel) : 1, bezahlt: zahl(p.bezahlt, 0, 1e12, 0), stand: zahl(p.stand, 0, this.jetzt(), this.jetzt()) };
    }
    // Den Zustand der Münzen prüft boerse.js bei jedem Zugriff selbst.
    const mz = istObjekt(g.krypto) ? g.krypto : null;
    this.krypto = mz && { gewinn: zahl(mz.gewinn, -1e6, 1e6, 0), satt: mz.satt === true, muenzen: Object.fromEntries(KRYPTO.filter((k) => istObjekt(mz.muenzen) && Object.hasOwn(mz.muenzen, k.id) && istObjekt(mz.muenzen[k.id])).map((k) => { const m = mz.muenzen[k.id]; return [k.id, { stueck: zahl(m.stueck, 0, 1e15, 0), bezahlt: zahl(m.bezahlt, 0, 1e6, 0), stand: zahl(m.stand, 0, this.jetzt(), this.jetzt()) }]; })) };
    const h = g.hand, karten = (l) => Array.isArray(l) && l.length < 22 && l.every((n) => Number.isInteger(n) && n >= 0 && n < 312);
    this.hand = istObjekt(h) && h.fertig === false && karten(h.spieler) && karten(h.haus) && Number.isInteger(h.verdeckt) ? { ...h, einsatz: ganz(h.einsatz, 1, 50000, 1), darfVerdoppeln: h.darfVerdoppeln === true } : null;
    for (const [id, tag] of Array.isArray(g.gesehen) ? g.gesehen.slice(0, 100) : []) if (typeof id === 'string') this.gesehenBis.set(id, zahl(tag, 0, 1e9, 0));
    this.folgen = (Array.isArray(g.folgen) ? g.folgen : []).filter((f) => istObjekt(f) && typeof f.id === 'string').slice(0, 10).map((f) => ({ id: f.id, tag: ganz(f.tag, 0, 1e6, 0) }));

    this.gebiete = new Map(stadtviertel.map((v) => {
      const a = g.gebiete?.[v.id], b = a?.b;
      return [v.id, istObjekt(a) ? { besitzer: b === null ? null : this.istBande(b) || b === 'ich' ? b : spielername(b), einfluss: zahl(a.e, 0, 100, 0), anteil: zahl(a.a, 0, 100, 0) } : { besitzer: v.rivale ?? null, einfluss: v.rivale ? 60 : 0, anteil: 0 }];
    }));
    this.hitze = new Map(stadtviertel.map((v) => [v.id, zahl(g.hitze?.[v.id]?.[0], 0, 100, 0)]));
    this.stufen = new Map(stadtviertel.map((v) => [v.id, { n: ganz(g.hitze?.[v.id]?.[1], 0, 4, 0), seit: null }]));
    this.reviere = new Map(stadtviertel.filter((v) => istObjekt(g.reviere?.[v.id])).map((v) => { const r = g.reviere[v.id]; return [v.id, { mal: ganz(r.mal, 0, 1000, 0), bis: this.zeit + zahl(r.bis, 0, TAG, 0), streng: this.zeit + zahl(r.streng, 0, 480, 0) }]; }));
    this.bauten = new Map();
    for (const [id, b] of Object.entries(istObjekt(g.bauten) ? g.bauten : {})) {
      if (!platzDaten(id) || !istObjekt(b) || typeof b.art !== 'string' || !Object.hasOwn(BAUTEN, b.art) || (b.art === 'landebahn') !== (id === PLATZ_FLUG)) continue;
      this.bauten.set(id, { art: b.art, stufe: ganz(b.stufe, 1, 3, 1), besitzer: b.besitzer === 'ich' || this.istBande(b.besitzer) ? b.besitzer : spielername(b.besitzer), schaden: zahl(b.schaden, 0, 1, 0), fertigIn: zahl(b.fertigIn, 0, 1e5, 0), ...(b.umbau > 0 && { umbau: zahl(b.umbau, 0, 1e5, 0) }), ...(b.art === 'labor' && { vorrat: zahl(b.vorrat, 0, 8, 0), fertig: zahl(b.fertig, 0, 1, 0) }), ...(b.produktion === true && { produktion: true }) });
    }
    this.wohnen = new Haeuser(this, istObjekt(g.haeuser) ? g.haeuser : null, this._wohnung);
    const i = istObjekt(g.ich) ? g.ich : {}, karte = typeof i.karte === 'string' && Object.hasOwn(KARTEN, i.karte) ? i.karte : 'stadt', v = karte === 'stadt' ? this.#vorDerTuer() : startpunkt(karte, this.name);
    const drin = Number.isFinite(i.x) && Number.isFinite(i.y) && i.x >= 0 && i.y >= 0 && i.x <= KARTEN[karte].breite * 48 && i.y <= KARTEN[karte].hoehe * 48 && !blockiert(karte, i.x, i.y, 10), p = drin ? { x: i.x, y: i.y } : freierPunkt(karte, v.x, v.y);
    this.ich = {
      id: 'ich', art: 'spieler', aussehen: ALLE_AUSSEHEN.slice(0, 4).includes(i.aussehen) ? i.aussehen : ALLE_AUSSEHEN[[...this.name].reduce((a, c) => a + c.charCodeAt(0), 0) % 4], name: this.name, karte, x: p.x, y: p.y, richtung: 'unten', animation: 'stehen',
      leben: zahl(i.leben, 1, 100, 100), maxLeben: 100, waffe: typeof i.waffe === 'string' && Object.hasOwn(WAFFEN, i.waffe) ? i.waffe : 'keine', besitzer: 'ich', feind: false,
      werte: { verkauf: zahl(i.verkauf, 1, 5, 1.5), kampf: zahl(i.kampf, 1, 5, 2), tempo: 3, loyalitaet: 5 }, erfahrung: 0, auftrag: { typ: '' }, ware: 0, geld: 0, lohn: 0, stimmung: 100, spruch: '', merkmale: [],
    };
    this.ich.k = neuerKopf(this);
    this.schutzBis = this.zeit + (this.neu ? 0 : SCHUTZ);
    this.figuren.set('ich', this.ich);
    this.haft = (Array.isArray(g.haft) ? g.haft : []).filter((x) => istObjekt(x) && EIGENE.includes(x.art)).slice(0, 12).map((x) => ({ ...this.#person(x), kaution: ganz(x.kaution, 1, 1e6, 200), ...(x.art === 'laeufer' && istObjekt(x.manager) && { manager: managerLaden(x.manager) }) }));
  }

  #person(r) {
    const id = typeof r.id === 'string' && /^n\d{1,9}$/.test(r.id) ? r.id : `n${++this.nummer}`, aussehen = aussehenPruefen(r.aussehen);
    let name = text(r.name, 40) || 'Jemand';
    // Ältere Stände: Nach der Wache hieß man wie die Wache. Ein neuer, passender Name, bei jedem Laden derselbe.
    if (name === ort('stadt', 'polizei').name) name = ersatzName(`${this.saat}|${id}`, aussehen);
    return {
      id, art: r.art, aussehen, name,
      werte: Object.fromEntries(WERTE.map((w) => [w, zahl(r.werte?.[w], 1, 5, 2)])), merkmale: (Array.isArray(r.merkmale) ? r.merkmale : []).filter((m) => MERKMALE.includes(m)).slice(0, 2), erfahrung: zahl(r.erfahrung, 0, 1e7, 0), lohn: ganz(r.lohn, 0, 1000, 20), ...(text(r.vermerk, 30) && { vermerk: text(r.vermerk, 30) }), ...(r.vertreibt === true && { vertreibt: true }),
    };
  }

  #aufstellen(r, mehr) {
    const karte = Object.hasOwn(KARTEN, r.karte ?? '') ? r.karte : 'stadt', v = heim(this, karte), p = freierPunkt(karte, zahl(r.x, 0, 1e5, v.x), zahl(r.y, 0, 1e5, v.y));
    const f = { ...this.#person(r), karte, x: p.x, y: p.y, richtung: 'unten', animation: 'stehen', besitzer: null, feind: false, waffe: 'keine', auftrag: { typ: 'warten' }, ware: 0, geld: 0, stimmung: 60, spruch: '', maxLeben: 100, leben: 100, ...mehr };
    f.k = neuerKopf(this);
    f.k.lohnAb = this.zeit + 60;
    this.figuren.set(f.id, f);
    return f;
  }

  #leuteLaden(g) {
    const liste = (Array.isArray(g.leute) ? g.leute : []).filter((r) => istObjekt(r) && EIGENE.includes(r.art)).slice(0, 60);
    for (const r of liste) {
      const maxLeben = zahl(r.maxLeben, 50, 250, 100);
      const f = this.#aufstellen(r, { besitzer: 'ich', maxLeben, leben: zahl(r.leben, 1, maxLeben, maxLeben), waffe: typeof r.waffe === 'string' && Object.hasOwn(WAFFEN, r.waffe) ? r.waffe : 'keine', ware: ganz(r.ware, 0, 5000, 0), geld: zahl(r.geld, 0, 1e9, 0), stimmung: zahl(r.stimmung, 0, 100, 60), forderung: ganz(r.forderung, 0, 1000, 0), vorarbeiter: r.vorarbeiter === true && r.art === 'laeufer', ...(r.vorarbeiter === true && r.art === 'laeufer' && { manager: managerLaden(r.manager) }), vorab: zahl(r.vorab, 0, 1e6, 0), ...(r.mitwisser === true && { mitwisser: true }), ...(r.frei && { frei: ganz(r.frei, 0, 1e6, 0) }), ...(istObjekt(r.kiste) && { kiste: Object.fromEntries(['messer', 'pistole', 'mp'].map((w) => [w, ganz(r.kiste[w], 0, 99, 0)])) }) });
      sortenLaden(f, r.sorten);
    }
    for (const r of (Array.isArray(g.quellen) ? g.quellen : []).filter(istObjekt).slice(0, 12)) {
      const f = this.#aufstellen({ ...r, art: 'passant' }, { auftrag: { typ: 'bummeln' }, haushalt: r.id }), p = { x: f.x, y: f.y };
      f.plan = { heim: p, arbeit: p, freizeit: p, abend: p };
    }
    listenBauen(this);
    // Aufträge erst jetzt: Sie verweisen auf andere Leute.
    for (const r of liste) {
      const f = this.figuren.get(r.id), a = r.auftrag;
      if (f && r.pause === true) f.pause = true;
      if (!f || !istObjekt(a)) continue;
      if (a.typ === 'mitfahren' && this.logistik.fahrzeuge?.has(a.fahrzeug)) f.auftrag = { typ: 'mitfahren', fahrzeug: a.fahrzeug };
      else if (a.typ === 'liste') {
        const schritte = (Array.isArray(a.schritte) ? a.schritte : []).slice(0, 40).map(schrittPruefen).filter(Boolean), art = ['runde', 'vorarbeiter', 'manager'].includes(a.art) && f.art === 'laeufer' ? a.art : undefined;
        if (schritte.length || art === 'vorarbeiter') f.auftrag = { typ: 'liste', ...(art && { art }), ...(art === 'manager' && { von: String(a.von).slice(0, 20) }), schritte, i: ganz(a.i, 0, schritte.length, 0), wiederholen: a.wiederholen === true, danach: ['zurueck', 'warten', 'folgen'].includes(a.danach) ? a.danach : 'zurueck', ausKasse: a.ausKasse === true, ...(MITTEL.includes(a.mittel) && { mittel: a.mittel }), ...(a.verteilt === true && { verteilt: true }), pause: zahl(a.pause, 0, 30 * TAG, 0), ...listenZeiten(a, this.zeit) };
        // Was danach weiterlaufen soll (Verkaufen, Wache ...), übersteht das Laden.
        const v = istObjekt(a.vorher) && f.auftrag.typ === 'liste' ? auftragPruefen(this, f, a.vorher) : null;
        if (v && typeof v !== 'string' && v.typ !== 'liste') f.auftrag.vorher = v;
      } else { const b = auftragPruefen(this, f, a); if (typeof b !== 'string') f.auftrag = a.typ === 'warten' && a.halt === true ? { ...b, halt: true } : b; }
    }
  }

  /** Jemand kommt aus der Haft zurück. */
  zurueck(h) {
    if (this.figuren.get(h.id)?.besitzer === 'ich') return this.figuren.get(h.id);
    const { x, y } = ort('stadt', 'polizei'), f = this.#aufstellen({ ...h, karte: 'stadt', x, y }, { besitzer: 'ich', stimmung: 70 });
    f.maxLeben = f.leben = Math.round(80 + f.werte.kampf * 10);
    f.frei = this.konto.tag;
    // Ein Manager macht nach der Haft da weiter, wo er war
    if (h.manager && f.art === 'laeufer') { f.vorarbeiter = true; f.manager = managerLaden(h.manager); f.auftrag = { typ: 'liste', art: 'vorarbeiter', schritte: [], wiederholen: true }; }
    listenBauen(this);
    return f;
  }

  // --- Takt ---

  tick(dt, eingabe = {}) {
    dt = zahl(dt, 0, 0.1, 0);
    if (!dt) return;
    const { konto, ich } = this, dx = zahl(eingabe?.dx, -1, 1, 0), dy = zahl(eingabe?.dy, -1, 1, 0), vorher = this.zeit;
    this.zeit += dt;
    const uhr = this.uhr, spieltag = Math.floor(uhr);
    konto.tageszeit = uhr - spieltag;
    // Nach einer Pause wird nur ein Tag abgerechnet, nicht jeder verschlafene.
    this.buch.schnitt('spieler');   // was zwischen den Takten kam, kommt von den anderen
    if (spieltag > this._spieltag) this.#neuerTag();
    this._spieltag = spieltag;
    this.wegBudget = 1;
    this.fahren.tick(dt, { dx, dy, vollgas: eingabe?.vollgas === true });
    atmen(ich, dt);
    if (lebt(ich) && !this.schicht && !this.fahren.auto && !ich.imFahrzeug && !this.fahren.gesperrt) ichBewegen(this, dt, dx, dy, eingabe?.rennen === true);
    this.buch.schnitt(['sonst', 'strafe']);
    schichtTick(this, dt);
    this.buch.schnitt('arbeit');
    this.logistik.tick(dt);
    this.buch.schnitt('transport');
    this.markt.tick(dt);
    this.buch.schnitt('felder');
    this.finanzen.tick(dt);
    this.buch.schnitt('kredit');
    this._leise = !this.dabei;
    this.rivalen.tick(dt);
    this._leise = false;
    this.buch.schnitt('banden');
    this.spitzel.tick(dt);
    this.kreise.tick(dt);
    this.buch.schnitt('schmieren');
    listenBauen(this);
    for (const f of this.figuren.values()) this.#figurTick(f, dt);
    this.bewohner.tick(dt);
    fremdeBewegen(this, dt);
    if (this.angreifbar) selbstverteidigung(this);
    this.buch.schnitt(['beute', 'raub']);
    // Die Sekundenaufgaben verteilen sich auf zehn Abschnitte, damit kein einzelnes Bild ruckelt.
    for (let i = Math.floor(vorher * 10) + 1; i <= Math.floor(this.zeit * 10); i++) { this.#abschnitt(i % 10, Math.floor(i / 10)); this.buch.schnitt(ABSCHNITTE[i % 10]); }
  }

  #figurTick(f, dt) {
    const { k } = f;
    if (f.spruch && this.zeit > k.spruchBis) f.spruch = '';
    if (f.leben <= 0 || (f.animation === 'liegen' && f.art !== 'passant')) return liegenTick(this, f);
    if (f === this.ich) return;
    atmen(f, dt);
    if (imWagen(f)) { f.animation = 'stehen'; return; }
    switch (f.art) {
      case 'passant': if (f.karte === this.ich.karte) passantTick(this, f, dt); return;
      case 'raeuber': return raeuberTick(this, f, dt);
      case 'rivale': return rivaleTick(this, f, dt);
      case 'polizist': case 'soldat': return polizistTick(this, f, dt);
      default:
    }
    if (f.pause) return pauseTick(this, f, dt);
    const { typ } = f.auftrag;
    if ((f.art !== 'kaempfer' || !UNTERWEGS.includes(typ)) && typ !== 'angreifen' && notwehr(this, f, dt)) { k.amPlatz = false; return; }
    if (typ === 'liste') listeTick(this, f, dt);
    else if (typ === 'verkaufen') verkaufenTick(this, f, dt);
    else if (typ === 'produzieren') produzierenTick(this, f, dt);
    else if (typ === 'verfolgen') verfolgenTick(this, f, dt);
    else if (typ === 'streife') streifeTick(this, f, dt);
    else if (typ === 'fuehren') this.bewohner.mannschaften.fuehrerTick(f, dt);
    else kaempferTick(this, f, dt);
  }

  #abschnitt(teil, sekunde) {
    const { konto, ich } = this;
    switch (teil) {
      case 0: {
        for (const f of this.listen.eigene) {
          if (f.art === 'dealer') dealerSekunde(this, f);
          if (f.auftrag.spaeht) spaehen(this, f);
          f.koffer = f.auftrag.typ === 'liste' && f.geld >= 200;
        }
        geschaefteSekunde(this);
        this.schutz.sekunde();
        return;
      }
      case 1: gebieteSekunde(this); fahndungAbbauen(this, 1); return;
      case 2: polizeiSekunde(this); ueberfallSekunde(this); return;
      case 3: raubSekunde(this); wachenPflegen(this); return;
      case 4: importeSekunde(this); bautenSekunde(this); return;
      case 5: passantenPflegen(this); sichtungenSekunde(this); return;
      case 6: for (const f of this.listen.eigene) if (!this.bekannte.has(f.id)) this.bekannte.set(f.id, { id: f.id, name: f.name, aussehen: f.aussehen }); auftraegePruefen(this); ereignisSekunde(this); return;
      case 7:
        if (!this.dabei && this.zeit >= 600 && (this.listen.eigene.some((f) => f.art === 'dealer') || this.vermoegen >= 1000)) this.dabei = true;
        depotSekunde(this); geschaeftSekunde(this); return;
      case 8:
        if (sekunde % 5 === 0) { hitzeRunde(this, 5); druckSenden(this); this._boni = this.finanzen.boni?.() ?? {}; }
        if (sekunde % 10 === 0) { launePruefen(this); zustaendigRunde(this); }
        if (sekunde % 30 === 0) for (const [id, g] of this.gebiete) if (g.besitzer === 'ich') this.geaendert.add(id);
        return;
      default:
        this.gunst.polizei = Math.max(0, this.gunst.polizei - 1);
        this.gunst.militaer = Math.max(0, this.gunst.militaer - 1);
        jagdSekunde(this);
        for (const [b, n] of this.wut) this.wut.set(b, Math.max(0, rund(n - 0.05, 2)));
        if (lebt(ich) && this.zeit - ich.k.treffer > 6) ich.leben = Math.min(ich.maxLeben, ich.leben + (this.nahe('versteck') ? 6 : 2));
        for (const v of [...this.vermisst]) if (this.zeit >= v.ab) { this.vermisst.splice(this.vermisst.indexOf(v), 1); if (!this.listen.eigene.some((f) => f.name === v.name)) this.melden(`${v.name} ist nicht zurückgekommen.`, 'schlecht'); }
        konto.geld = Math.max(0, konto.geld);
        this.wohnen.sekunde();
    }
  }

  #neuerTag() {
    this.konto.tag++;
    this.kasseOffen = true;
    mieteTag(this);
    zahltag(this);
    this.sauberTage = [...this.sauberTage, Math.round(this.sauberHeute)].slice(-5);
    this.sauberHeute = 0;
    this.gewaschenHeute = 0;
    this.buch.schnitt('sonst');
    depotTag(this);
    this.buch.schnitt('boerse');
    this.markt.neuerTag();
    grossTag(this);
    this.buch.schnitt('felder');
    this.buch.schnitt('sonst');
    this.wohnen.neuerTag();
    this.buch.schnitt('mieten');
    this.finanzen.neuerTag?.(); this.rivalen.neuerTag?.(); this.spitzel.neuerTag?.(); this.kreise.neuerTag();
    this.kasseOffen = false;
    this.buch.schnitt('sonst');
    this.buch.neuerTag();
    this.ansehenPlus(this._boni.ansehen ?? 0);
    markttag(this);
    this.zaehlen('tag');
  }

  // --- Abgeleitete Werte ---

  get tagDauer() { return TAG; }
  /** Was bald Geld kostet, dringendstes zuerst. */
  faellig() { return faellig(this); }
  /** 0..1, wie viel Puste zum Rennen da ist. */
  get puste() { return this.ich.k.puste ?? 1; }
  /** Spieltage seit Beginn aller Zeiten, für den ganzen Raum gleich; die Nachkommastellen sind die Tageszeit. */
  get uhr() { return zahl(this.jetzt(), 0, 1e15, 0) / 1000 / TAG + this.versatz; }
  /** Jede Partie beginnt an Tag 1, einem Montag, um 7:30 Uhr. Ältere Räume und Spielstände behalten ihre Uhr aus der Saat. */
  get versatz() { return this._partie ? 7 + 7.5 / 24 - this._partie.start / 1000 / TAG : wuerfel(`${this.saat}|uhr`); }
  /** Stellt die Uhr, ohne einen Tag abzurechnen. */
  partieSetzen(partie) {
    this._partie = partie;
    this._spieltag = Math.floor(this.uhr);
    this.konto.tageszeit = this.uhr % 1;
    this.bewohner?.uhrGestellt();
  }
  get kannAusland() { return this.markt.anzahlFelder > 0 || this.kapitel >= 4; }
  get nacht() { return this.konto.tageszeit < 0.22 || this.konto.tageszeit > 0.86; }
  get angreifbar() { return lebt(this.ich) && !this.schicht && !this.fahren?.auto && !this.ich.imFahrzeug && this.zeit >= this.schutzBis; }
  get haerte() { return this.zeit / 1200 + Math.log10(1 + this.umsatz / 1000); }
  get einkaufspreis() { return rund(this.markt.lieferanten.get('hafen').preis * (this.kreise?.wirkung.preis ?? 1), 1); }
  get maxWare() { return 40; }
  /** Wer ein Bett zu Hause braucht: alle außer denen, die eine Mannschaft führen. Die wohnen mit ihren Leuten woanders. */
  get bewohnt() { return this.listen.eigene.filter((f) => f.rolle !== 'fuehrer').length; }
  /** Wie viele auf mein Zuhause aufpassen. */
  get heimWachen() { return wachenAn(this, { ...this.heim, karte: 'stadt' }); }
  geldOrte() { return geldOrte(this); }
  /** Wie viel Bargeld zu Hause unsichtbar liegt und wie viel offen herumliegt. */
  get geldPlatz() { return heimPlatzGeld(this); }
  get geldOffen() { return heimOffen(this); }
  get maxLeute() { return VERSTECK[this.versteck].leute + this.wohnen.betten; }
  get heim() { return this.wohnen.heim; }
  get heimviertel() { return this.wohnen.heim.viertel; }
  /** Haustür-Id -> Haus, auch die der anderen. */
  get haeuser() { return this.wohnen.liste; }
  get tischlimit() { return tischlimit(this); }
  get geplant() { return geplant(this); }
  get sauberVerdient() { return [...this.sauberTage, Math.round(this.sauberHeute)].slice(-5); }
  get waschgrenze() { return waschgrenze(this); }
  get vermoegen() {
    if (this.zeit > this._vermoegen.bis) {
      let n = depotwert(this) + kryptowert(this) + this.wohnen.wert + geldAusserHaus(this);
      for (const [id, b] of this.bauten) if (b.besitzer === 'ich') n += bauwert(this, id);
      this._vermoegen = { bis: this.zeit + 1, wert: n };
    }
    const { geld, lagerGeld, bank } = this.konto;
    return Math.floor(geld + lagerGeld + bank + this._vermoegen.wert);
  }
  get entscheidung() {
    const w = this._wahl;
    return w && { id: w.id, titel: w.titel, text: w.text, bild: w.bild, wahl: w.wahl.map((o) => ({ text: o.text, ...(o.preis && { preis: o.preis, zahlart: o.zahlart }), ...(!kannZahlen(this, o) && { gesperrt: `Kostet ${dollar(o.preis)}.` }) })) };
  }

  // --- Oberfläche ---

  befehl(typ, daten) {
    this.buch.schnitt('spieler');
    const r = befehl(this, typ, daten);
    this.buch.schnitt(artVon(typ));
    return r?.text ? { ...r, text: einzahl(r.text) } : r;
  }
  moeglich(id) { const l = moeglich(this, id); for (const e of l) { e.text = einzahl(e.text); if (e.gesperrt) e.gesperrt = einzahl(e.gesperrt); } return l; }
  handlungenFuer(id) { return handlungenFuer(this, id); }
  auftragKosten(figurId, auftrag) { return auftragKosten(this, figurId, auftrag); }
  taetigkeit(id) { return taetigkeit(this, id); }
  ausfuehren(figur, schritt) {
    const f = typeof figur === 'string' ? this.figuren.get(figur) : figur, st = schrittPruefen(schritt);
    return f && st && f.besitzer === 'ich' ? ausfuehren(this, f, st) : { ok: false, text: 'Das geht so nicht.' };
  }
  entscheiden(nr) { return entscheiden(this, nr); }
  wahlSchliessen() { this._wahl = null; }
  abholen() { const a = this._ausgabe; this._ausgabe = []; return a; }

  /** Platz zu Hause in Raumeinheiten: { belegt, platz } */
  heimPlatz() { return heimPlatz(this); }

  // --- Für die Regelmodule und die Nachbarn (logistik, fahren, bank, rivalen, spitzel) ---

  melden(t, art = 'info') {
    t = einzahl(t);
    if (!t || this._leise || this._ausgabe.some((a) => a.typ === 'meldung' && a.text === t)) return;
    if (this._ausgabe.length < 200) this._ausgabe.push({ typ: 'meldung', text: String(t), art });
  }
  meldung(t, art) { this.melden(t, art); }
  effekt(e) { if (this._ausgabe.length < 200 && (!e.karte || e.karte === this.ich.karte)) this._ausgabe.push(e); }

  zahlen(betrag, art = 'bar') {
    const { konto } = this, n = Math.max(0, zahl(betrag, 0, 1e13, Infinity));
    art = art === true ? 'bank' : art === false ? 'bar' : art;
    // Löhne um Mitternacht kommen zuerst aus dem Versteck.
    if (art === 'bar' && this.kasseOffen && konto.lagerGeld + konto.geld >= n) { const a = Math.min(konto.lagerGeld, n); konto.lagerGeld = rund(konto.lagerGeld - a, 2); konto.geld = rund(Math.max(0, konto.geld - (n - a)), 2); return true; }
    const bar = art === 'bank' ? 0 : Math.min(konto.geld, n), bank = art === 'bar' ? 0 : Math.min(konto.bank, n - bar);
    if (bar + bank < n - 1e-6) return false;
    konto.geld = rund(konto.geld - bar, 2);
    konto.bank = rund(konto.bank - bank, 2);
    return true;
  }
  gutschreiben(betrag, art = 'bar') { const n = zahl(betrag, 0, 1e13, 0), topf = art === true || art === 'bank' ? 'bank' : 'geld'; this.konto[topf] = rund(this.konto[topf] + n, 2); }
  /** Regelmäßiges sauberes Einkommen, zählt für die Bonität. Kredite gehören nicht dazu. */
  sauber(n) { this.sauberHeute += n; }
  /** Lässt `f` statt des Spielers handeln: mit eigener Position und eigenen Taschen. */
  alsFigur(f, tun) {
    const { ich, konto } = this;
    if (f === ich) return tun();
    const { geld, ware, sorten } = konto;
    this.ich = f; konto.geld = f.geld; konto.ware = f.ware; konto.sorten = f.sorten;
    try { return tun(); } finally { f.geld = rund(konto.geld, 2); f.ware = konto.ware; f.sorten = konto.sorten; this.ich = ich; konto.geld = geld; konto.ware = ware; konto.sorten = sorten; }
  }

  fahndungPlus(n) { this.konto.fahndung = klemme(this.konto.fahndung + (n > 0 ? n * (1 - 0.4 * this.konto.ansehen / 100) * (1 - this.gunst.politik * 0.06) : zahl(n, -100, 0, 0)), 0, 100); }
  fahndungErhoehen(n) { this.fahndungPlus(n); }
  ansehenPlus(n) { this.konto.ansehen = klemme(this.konto.ansehen + zahl(n, -100, 100, 0), 0, 100); }
  hitzePlus(id, n) { hitzePlus(this, id, n); }
  einsatzstufe(id) { return stufe(this, id); }
  einsatzDa(x, y) { einsatzDa(this, x, y); }
  managerBericht(figurId) { return managerBericht(this, figurId); }
  warteschlange(figurId) { return warteliste(this, figurId); }
  laerm(x, y, staerke) { laerm(this, x, y, staerke); }
  revierGeschmiert(id) { return geschmiert(this, id); }
  /** Ohne Angabe stammt Produziertes aus den Laboren im Ausland. */
  zaehlen(typ, n = 1, zusatz = typ === 'produziert' ? { karte: 'plantage' } : undefined) { zaehlen(this, typ, n, zusatz); }
  raubFrage(f) { raubFrage(this, f); }
  steuerpruefung() { steuerpruefung(this); }
  bonus(name) { return zahl(this._boni[name], 0.1, 5, 1); }
  figur(id) {
    if (typeof id !== 'string') return undefined;
    const f = this.figuren.get(id);
    if (f || !id.includes(':')) return f;
    const l = this.fremde.get(id.slice(0, id.lastIndexOf(':')))?.figuren;
    return Array.isArray(l) ? l.find((g) => g.id === id) : undefined;
  }
  viertelVon(f) { return viertelVon(f); }
  viertelName(id) { return viertelName(id); }
  punktIn(id) { return punktIn(this, 'stadt', id); }
  bauwert(id) { return bauwert(this, id); }
  bauWert(id) { return bauwert(this, id); }
  bauname(id) { return bauname(this, id); }
  bandenName(id) { return BANDENNAMEN[id] ?? id; }
  istBande(id) { return id === 'vipern' || id === 'krone' || id === 'docks'; }
  imKlan(netzId) { return Boolean(this.klan) && this.fremde.get(netzId)?.klan === this.klan; }
  spielerMitNamen(name) { if (typeof name !== 'string') return undefined; for (const [id, p] of this.fremde) if (p?.name === name) return id; return undefined; }
  schulNah(f) {
    if (f.karte !== 'stadt') return false;
    for (const [id, b] of this.bauten) if ((b.art === 'schule' || b.art === 'spielplatz') && nah(f, { ...platzDaten(id), karte: 'stadt' }, 280)) return true;
    return false;
  }
  nahe(ortId) {
    const o = ortFuer(this, this.ich.karte, ortId);
    return Boolean(o) && nah(this.ich, { ...o, karte: this.ich.karte }, ORT_NAH);
  }
  preisFuer(st) {
    const tasche = { geld: Infinity }, wer = { polizei: 'polizei', kaserne: 'militaer', rathaus: 'politik' }[st.ziel.ort];
    const r = st.was === 'laster' ? lasterBezahlen(this, this.ich, tasche, true) : st.was === 'revier' ? revierSchmieren(this, st.viertel, tasche, true) : wer ? bestechen(this, wer, tasche, true) : null;
    return r?.preis ?? 50;
  }
  razziaPlanen(ziel, wartezeit) {
    if (ziel === 'versteck') this.wohnen.verraten();   // von außen gerufen heißt: jemand hat geredet
    return razziaPlanen(this, ziel, wartezeit) || undefined; }
  festnehmen(id, grund) { const f = this.figuren.get(id); if (istEigen(f)) verhaften(this, f, grund); }
  truppe(gruppe, ziel, anzahl, mehr) { return truppe(this, gruppe, ziel, anzahl, mehr); }
  bandeBietet(gruppe, betrag) { return bandeBietet(this, gruppe, betrag); }
  depotAufloesen() { return depotAufloesen(this); }
  pfaenden(platz) { if (this.bauten.get(platz)?.besitzer === 'ich') bauWeg(this, platz); }
  listenBauen() { listenBauen(this); }

  gebietSetzen(id, gruppe, einfluss = 60) {
    const g = this.gebiete.get(id), wer = istObjekt(gruppe) ? gruppe.besitzer : gruppe, n = zahl(istObjekt(gruppe) ? gruppe.einfluss : einfluss, 0, 100, 60);
    if (!g || !(wer === null || this.istBande(wer)) || (g.besitzer && !this.istBande(g.besitzer))) return false;
    if (g.besitzer !== wer) for (const f of [...this.figuren.values()]) if (f.art === 'rivale' && f.auftrag.typ === 'wache' && f.auftrag.viertel === id) entfernen(this, f);
    Object.assign(g, { besitzer: wer, einfluss: n });
    this.geaendert.add(id);
    return true;
  }
  gebietAbtreten(id, gruppe) {
    if (this.gebiete.get(id)?.besitzer !== 'ich' || !this.istBande(gruppe)) return false;
    verlieren(this, id, gruppe);
    return true;
  }
  bauSetzen(platz, b) {
    const hier = this.bauten.get(platz);
    if (!platzDaten(platz) || platz === PLATZ_FLUG || (hier && !this.istBande(hier.besitzer))) return false;
    if (!b) this.bauten.delete(platz);
    else if (this.istBande(b.besitzer) && Object.hasOwn(BAUTEN, b.art ?? '') && b.art !== 'landebahn') this.bauten.set(platz, { art: b.art, stufe: ganz(b.stufe, 1, 3, 1), besitzer: b.besitzer, schaden: 0, fertigIn: 0 });
    this.geaendert.add(`bau:${platz}`);
    return true;
  }

  #vorDerTuer() { return heimPunkt(this.heim, this.name); }
  /** Die erste Wohnung wechselt gleich nach dem Start: Alles, was davor steht, kommt mit. */
  umgesiedelt(alt) {
    if (!this.ich) return;
    for (const f of [this.ich, ...this.listen.eigene]) if (f.karte === 'stadt' && nah(f, { ...alt, karte: 'stadt' }, 1200)) { const p = this.#vorDerTuer(); f.x = p.x; f.y = p.y; f.k.pfad.length = 0; f.k.ziel = null; }
    if (this.fahren) amBordstein(this);
  }

  // --- Mehrspieler ---

  /** Ereignis für andere; `an` ist hier die Netz-ID, verschickt wird der Name. */
  raus(name, daten) {
    if (this._ereignisse.length > 80) return;
    const an = daten.an === undefined ? undefined : this.fremde.get(daten.an)?.name;
    if (daten.an !== undefined && !an) return;
    this._ereignisse.push({ name, daten: an === undefined ? daten : { ...daten, an } });
  }
  rufen(name, daten) { if (this._ereignisse.length <= 80) this._ereignisse.push({ name, daten }); }
  teilen(id, wert) { if (this.geteilt.size < 100) this.geteilt.set(id, wert); }
  netzRaus() { const e = [...this._ereignisse, ...this.markt.netzRaus(), ...(this.spitzel.netzRaus?.() ?? [])]; this._ereignisse = []; return e; }
  netzRein(name, daten, vonId) { netzRein(this, name, daten, vonId); }
  gebietRaus() { return gebietRaus(this); }
  gebietRein(id, wert) { gebietRein(this, id, wert); }
  sicht() { return sicht(this); }
  sichtRein(id, name, daten) { sichtRein(this, id, name, daten); }

  // --- Speichern ---

  stand() {
    const { zeit, konto, ich } = this, runden = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? rund(v, 4) : v])), bis = (t) => Math.max(0, Math.round(t - zeit));
    const person = (f) => ({ id: f.id, art: f.art, aussehen: f.aussehen, name: f.name, werte: runden(f.werte), merkmale: f.merkmale, erfahrung: rund(f.erfahrung), lohn: f.lohn, ...(f.vermerk && { vermerk: f.vermerk }), ...(f.vertreibt && { vertreibt: true }) });
    const auftrag = (a) => { const { nachrichten, vorher, geschafft, ...rest } = a; return vorher && a.typ === 'liste' ? { ...rest, vorher: auftrag(vorher) } : rest; };
    const eigene = [...this.figuren.values()].filter((f) => f.besitzer === 'ich' && f !== ich);
    const s = {
      version: 2, ...(this.loecher.length && { loecher: this.loecher.map((l) => ({ ...l })) }), miete: { ...this.miete }, ...(this.dreiWaren && { dreiWaren: true }), partie: this._partie ?? undefined, raubAb: rund(this.naechsterRaub), haeuser: this.wohnen.stand(), zeit: rund(zeit, 1), nummer: this.nummer, konto: { ...runden(konto), geld: rund(konto.geld, 2), bank: rund(konto.bank, 2), lagerGeld: rund(konto.lagerGeld, 2) }, umsatz: rund(this.umsatz), dabei: this.dabei, kapitel: this.kapitel, marktlage: this.marktlage, schichten: this.schichten, bestochen: this.bestochen, tote: this.tote,
      filialen: this.filialen, versteck: this.versteck, baurabatt: this.baurabatt, gewaschenHeute: rund(this.gewaschenHeute), waffen: this.waffen, gunst: runden(this.gunst), buch: this.buch.stand(), wege: { boot: this.wege.boot, flugzeug: this.wege.flugzeug, hallen: this.wege.hallen, stufen: this.wege.stufen, hafen: this.wege.hafen, gross: this.wege.gross, abgabe: this.wege.abgabe, ...(Object.keys(this.wege.auto).length && { auto: this.wege.auto }), ...(this.wege.flugAus && { flugAus: true }) }, ...(Object.keys(this.geldlager).length && { geldlager: this.geldlager }), kasse: { bleibt: this.kasse.bleibt, vonAllein: this.kasse.waschen }, einbruchAb: rund(this.einbruchAb), lieferung: runden(this.lieferung),
      klub: runden(this.klub), klan: this.klan, wut: Object.fromEntries(this.wut), sauber: this.sauberTage, sauberHeute: rund(this.sauberHeute), ueberfallAb: Object.fromEntries(Object.entries(this.ueberfallAb).map(([k, t]) => [k, bis(t)])),
      exklusiv: this.exklusiv && this.exklusiv.bis > zeit ? { viertel: this.exklusiv.viertel, rest: bis(this.exklusiv.bis), faktor: this.exklusiv.faktor } : null,
      zustaendig: [...this.zustaendig], depot: this.depot, krypto: this.krypto, hand: this.hand && !this.hand.fertig ? this.hand : null, gesehen: [...this.gesehenBis], folgen: this.folgen,
      gebiete: Object.fromEntries([...this.gebiete].map(([id, g]) => [id, { b: g.besitzer, e: rund(g.einfluss, 1), a: rund(g.anteil, 1) }])), hitze: Object.fromEntries([...this.hitze].map(([id, h]) => [id, [rund(h, 1), stufe(this, id)]])),
      reviere: Object.fromEntries([...this.reviere].map(([id, r]) => [id, { mal: r.mal, bis: bis(r.bis), streng: bis(r.streng) }])), bauten: Object.fromEntries([...this.bauten].map(([id, b]) => [id, runden(b)])),
      ich: { karte: ich.karte, x: rund(ich.x), y: rund(ich.y), leben: Math.max(1, rund(ich.leben)), waffe: ich.waffe, aussehen: ich.aussehen, kampf: ich.werte.kampf, verkauf: ich.werte.verkauf },
      leute: eigene.map((f) => ({ ...person(f), karte: f.karte, x: rund(f.x), y: rund(f.y), leben: Math.max(1, rund(f.leben)), maxLeben: f.maxLeben, waffe: f.waffe, ware: Math.floor(f.ware), ...(f.sorten && { sorten: f.sorten }), geld: rund(f.geld, 2), stimmung: rund(f.stimmung), ...(f.forderung && { forderung: f.forderung }), ...(f.vorab > 0 && { vorab: f.vorab }), ...(f.vorarbeiter && { vorarbeiter: true, manager: f.manager }), ...(f.kiste && { kiste: f.kiste }), ...(f.pause && { pause: true }), ...(f.mitwisser && { mitwisser: true }), ...(f.frei && { frei: f.frei }), auftrag: auftrag(f.auftrag) })),
      quellen: [...this.figuren.values()].filter((f) => f.art === 'passant' && this.spitzel.informanten?.has(f.id)).map((f) => ({ ...person(f), karte: f.karte, x: rund(f.x), y: rund(f.y) })),
      haft: this.haft, auftraege: { fertig: [...this.erledigt], vorlagen: this.vorlagen, endlos: this.endlos, zaehler: this.auftragZaehler },
      logistik: this.logistik.stand(), markt: this.markt.stand(), fahren: this.fahren.stand(), finanzen: this.finanzen.stand(), rivalen: this.rivalen.stand(), spitzel: this.spitzel.stand(), kreise: this.kreise.stand(), bewohner: this.bewohner.stand(), schutz: this.schutz.stand(),
    };
    // Der Raum nimmt höchstens 100.000 Zeichen: Notfalls verlieren die längsten Listen ihre Schritte.
    for (const f of [...s.leute].sort((a, b) => (b.auftrag.schritte?.length ?? 0) - (a.auftrag.schritte?.length ?? 0))) { if (!f.auftrag.schritte || JSON.stringify(s).length < 85000) break; f.auftrag = { typ: 'warten' }; }
    return s;
  }
}
