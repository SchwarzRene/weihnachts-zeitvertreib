// Vier Kreise des Vertrauens, Verrat und Verhör. Ohne DOM, gehört zu einem Imperium.
//
// Vom Imperium gebraucht (fehlt etwas davon, läuft es ohne weiter):
//   lesen:   zufall(), zeit [s, vor `new Kreise` gesetzt], ich, figuren, figur(id), konto, haft [Einträge aus verhaften()],
//            razzia { ziel, viertel, bis }, bauten, gunst.polizei, logistik { verdacht, fahrplaene, entnehmen(platz, n), bestand }, spitzel, rivalen.gruppen
//            Figuren: werte.loyalitaet 1..5, merkmale, stimmung 0..100, auftrag, lohn, mitwisser [von fahren.js: hat geholfen, etwas verschwinden zu lassen]
//   rufen:   zahlen(betrag, 'bar'|'bank'), melden(text, art), fahndungPlus(n, grund), hitzePlus(viertel, n, grund), zaehlen(typ, n),
//            zurueck(haftEintrag) -> Figur          Figur wieder in die Stadt setzen, wie beim Freikaufen
//            razziaPlanen(ziel, wartezeit)          ziel = 'versteck' oder figurId
//            truppe(bande, { figur }, anzahl)       Schläger vorbeischicken
//            verraten(an, { art, bezug })           freiwillig: wenn `an` ein Mitspieler ist (Netz-ID)
//   Das Imperium ruft: tick, neuerTag, befehl, moeglich, stand, und
//            festgenommen(figur|haftEintrag, bei)   Einträge in `haft` findet kreise.js auch selbst; nötig ist der Ruf, wenn eine Bande jemanden verschleppt
//            ereignis('tot', { figur }), ereignis('tat', { figuren }) [gemeinsam gekämpft, geliefert], ereignis('gewissen', { figuren }) [jemand kam um], ereignis('absage', { figur })
//
//            erinnern(art, { figur, name, viertel })  zeuge, entlassen, betrogen, geholfen, verraten, umgekommen, brand, versprechen
//            leumundPlus(art, mal)                  drohen, gewalt, tot, unbeteiligte, zahltag, saeumig, hilfe, gehalten, gebrochen, betrogen
//   Andere Regeln dürfen lesen: wirkung (Faktoren um 1), zusammenarbeit(a, b), verhaeltnis(a, b), leumund, gerede()
//
// Wer undicht ist, steht nur in privaten Feldern und im Spielstand. `undicht(id)` ist allein für spitzel.js da, nie für die Oberfläche.

import { KARTEN } from './welt.js';
import { wuerfel } from './bank.js';
import { Leumund, gerede } from './leumund.js';
import { EIGENE, TAG, abstand, dollar, ganz, istObjekt, klemme, lebt, rund, text as saubererText, wert, zahl } from './regeln-werte.js';

export const INNEN = 4;
const HOECHSTENS = { personen: 60, wissen: 14, fallen: 3, vorfaelle: 12, buch: 30 };
// Alle Zeiten hängen an TAG, sonst verschiebt eine andere Tageslänge das Gleichgewicht.
const ABSCHNITT = TAG / 4;      // so oft entscheidet sich im Verhör etwas
const STUNDE = TAG / 24;
const NAMEN = { 4: 'Rand', 3: 'Leute', 2: 'Vertraute', 1: 'Innerer Kreis' };
// Verrat je Spieltag ohne besonderen Grund. Klein, aber nie null.
const GRUNDCHANCE = { 4: 0.0085, 3: 0.0045, 2: 0.0018, 1: 0.0008 };
const HALT = { 4: 0, 3: 0.06, 2: 0.15, 1: 0.24 };
export const GEWICHT = { viertel: 1, kontakt: 2, plan: 4, route: 5, informant: 5, lager: 6, kasse: 7, tat: 8, versteck: 10 };
const GRUENDE = ['geldnot', 'angebot', 'kraenkung', 'angst', 'gewissen', 'ehrgeiz', 'druck'];
const BANDEN = { vipern: 'die Vipern', krone: 'die Krone', docks: 'die Docks' };
const WO = { hafen: 'am Hafen', altstadt: 'in der Altstadt', markt: 'im Marktviertel', villen: 'auf dem Villenhügel', industrie: 'im Industrieviertel', strand: 'am Strand', siedlung: 'in der Siedlung', zentrum: 'im Zentrum', umland: 'im Umland' };
const VIERTEL = Object.keys(WO).filter((v) => v !== 'umland');
const FALLEN = { lager: 'ein Lager, das es nicht gibt', geld: 'ein Geldversteck, das leer ist', lieferung: 'eine Lieferung, die nie kommt' };

const WARUM = {
  geldnot: ['Schulden. Und keiner hat gefragt.', 'Das Geld hat nicht gereicht, seit Wochen nicht.'],
  angebot: ['Jemand hat mehr geboten. Viel mehr.', 'Der Umschlag war dicker als deiner.'],
  kraenkung: ['Behandelt wie Luft. Und Luft redet.', 'Eine alte Kränkung, nie ausgesprochen.'],
  angst: ['Angst. Die anderen wussten, wo die Familie wohnt.', 'Nachts stand immer dasselbe Auto vor der Tür.'],
  gewissen: ['Das Gewissen. Es kam spät, aber es kam.', 'Schlaflos, seit damals.'],
  ehrgeiz: ['Du warst im Weg.', 'Immer nur der Zweite zu sein, war irgendwann zu wenig.'],
  druck: ['Das Verhör. Irgendwann hat jeder einen Punkt.', 'Nach jener Nacht auf der Wache war nichts mehr wie vorher.'],
};
const SORGEN = {
  geldnot: ['zählt die Münzen zweimal', 'hat nach einem Vorschuss gefragt und dann gelacht'], angebot: ['hat neue Freunde mit guten Schuhen', 'geht nicht mehr ans Fenster, wenn jemand hupt'],
  kraenkung: ['grüßt knapper als früher', 'sagt „wie du meinst“, und zwar oft'], angst: ['sitzt nur noch mit dem Rücken zur Wand', 'zuckt, wenn eine Tür zufällt'], gewissen: ['war dreimal in der Kirche, diese Woche', 'schläft schlecht'],
  ehrgeiz: ['gibt neuerdings Befehle, die keiner bestellt hat', 'fragt oft, was als Nächstes kommt'], druck: ['kam anders zurück', 'redet nicht über die Tage dort'],
};
const NERVOES = ['schaut zu oft auf die Uhr', 'fragt nach Dingen, die niemanden etwas angehen', 'ist manchmal eine Stunde lang nicht zu finden', 'lacht einen Moment zu spät'];
const HEIMKEHR = ['{name} ist wieder da. Kaffee, keine Fragen.', '{name} ist zurück, etwas dünner und sehr müde.', '{name} steht wieder vor der Tür und sagt: „Frag nicht.“'];
const ANDERS = ['{name} ist wieder da. Aber anders als vorher.', '{name} ist zurück und sieht dir nicht in die Augen.', '{name} ist frei. Schneller, als man dachte.'];
const LEUGNEN = ['„Ich? Nach allem, was wir hinter uns haben?“', '„Dann glaub es halt.“', '„Frag jeden. Frag alle.“', '„Wenn du das denkst, kennst du mich nicht.“'];

const nimm = (l, z) => l[Math.min(l.length - 1, Math.floor(z() * l.length))];
const nein = (text) => ({ ok: false, text });
const ja = (text) => ({ ok: true, text });
const kurzeId = (x) => (typeof x === 'string' && x.length > 0 && x.length <= 40 ? x : null);
const liste = (x) => (x && typeof x[Symbol.iterator] === 'function' && typeof x !== 'string' ? [...(x instanceof Map ? x.values() : x)] : []);
const mitName = (t, name) => t.replace('{name}', () => name);

export class Kreise {
  #leute = new Map();       // figurId -> { name, kreis, tage, loyal, merkmale, gruende, weiss: Map, gesagt: Set, leck, ... }
  #verhoere = new Map();    // figurId -> { abschnitt, druck, gebrochen: 0..3, anwalt, familie, eintrag }
  #fallen = [];             // { id, figur, was, viertel, bis, zu }
  #folgen = [];             // Verratenes, das bald Folgen hat: { an, art, bezug, wer, ab }
  #name;                    // leumund.js: Bande, Name, Gedächtnis
  #buch = [];               // was wirklich geschah: { id, kreis, grund, zeit, schaden, an }, für Auflösung und Tests

  constructor(imperium, stand = null) {
    this.imperium = imperium;
    this.gefangen = new Map();
    this.vorfaelle = [];    // verdächtige Ereignisse, die der Spieler kennt: { id, text, art, bezug, zeit, mitwisser: [figurId] }
    this.verlorene = [];    // kamen nicht zurück: { id, name, preis, bis (Tag) }
    this.uhr = 0;
    this.takt = 0;
    const s = istObjekt(stand) ? stand : {}, jetzt = this.zeit;
    this.geheim = ganz(s.geheim, 0, 1e9, Math.floor(this.zufall() * 1e9));
    this.tag = ganz(s.tag, 0, 1e6);
    this.#name = new Leumund(imperium, this.geheim, s.name);
    this.nummer = ganz(s.nummer, 0, 1e9);
    for (const p of liste(s.leute).slice(0, HOECHSTENS.personen)) {
      if (!istObjekt(p) || !kurzeId(p.id)) continue;
      const g = {};
      for (const n of GRUENDE) g[n] = zahl(p.g?.[n], 0, 100, 0);
      this.#leute.set(p.id, {
        name: saubererText(p.n, 30) || 'Jemand', kreis: ganz(p.k, 1, 4, 4), tage: ganz(p.t, 0, 1e5), taten: ganz(p.a, 0, 1e5), loyal: zahl(p.l, 1, 5, 3), stimmung: zahl(p.s, 0, 100, 60),
        merkmale: liste(p.m).filter((m) => typeof m === 'string').slice(0, 4), gruende: g, weiss: new Map(this.#paare(p.w)), gesagt: new Set(liste(p.x).filter((x) => typeof x === 'string').slice(0, 30)),
        leck: istObjekt(p.leck) && GRUENDE.includes(p.leck.grund) && kurzeId(p.leck.an) ? { an: p.leck.an, grund: p.leck.grund, rest: ganz(p.leck.rest, 0, 99), naechste: jetzt + zahl(p.leck.in, 0, 1e5), buch: ganz(p.leck.buch, 0, 1e9) } : null,
        fuerMich: kurzeId(p.f), enttarnt: p.e === true, beweis: p.b === true, weg: ganz(p.weg, 0, 10), versprochen: ganz(p.v, 0, 1e6),
      });
    }
    for (const g of liste(s.gefangen).slice(0, 20)) {
      if (!istObjekt(g) || !this.#leute.has(g.id) || !kurzeId(g.bei)) continue;
      this.gefangen.set(g.id, { bei: g.bei, seit: jetzt - zahl(g.seit, 0, 1e6), bis: jetzt + zahl(g.bis, 0, 2 * TAG) });
      this.#verhoere.set(g.id, { abschnitt: ganz(g.a, 0, 20), naechster: jetzt + zahl(g.n, 0, ABSCHNITT), druck: zahl(g.d, -1, 1, 0), gebrochen: ganz(g.b, 0, 3), anwalt: g.w === true, familie: g.f === true, versucht: ganz(g.v, 0, 1e6, 0), buch: ganz(g.nr, 0, 1e9) || undefined, eintrag: istObjekt(g.e) && kurzeId(g.e.id) ? this.#eintrag(g.e) : null });
    }
    for (const f of liste(s.fallen).slice(0, HOECHSTENS.fallen)) if (istObjekt(f) && this.#leute.has(f.figur) && wert(FALLEN, f.was) && VIERTEL.includes(f.viertel)) this.#fallen.push({ id: `f${++this.nummer}`, figur: f.figur, was: f.was, viertel: f.viertel, bis: jetzt + zahl(f.bis, 0, 4 * TAG), zu: f.zu === true });
    for (const f of liste(s.folgen).slice(0, 20)) if (istObjekt(f) && wert(GEWICHT, f.art) && kurzeId(f.an)) this.#folgen.push({ an: f.an, art: f.art, bezug: kurzeId(f.bezug) ?? '', wer: kurzeId(f.wer) ?? '', ab: jetzt + zahl(f.ab, 0, TAG) });
    for (const v of liste(s.verlorene).slice(0, 8)) if (istObjekt(v) && kurzeId(v.id)) this.verlorene.push({ id: v.id, name: saubererText(v.name, 30) || 'Jemand', preis: ganz(v.preis, 0, 1e6), bis: ganz(v.bis, 0, 1e6) });
    for (const v of liste(s.vorfaelle).slice(-HOECHSTENS.vorfaelle)) if (istObjekt(v) && saubererText(v.text, 220)) this.vorfaelle.push({ id: `v${++this.nummer}`, text: saubererText(v.text, 220), art: wert(GEWICHT, v.art) ? v.art : 'viertel', bezug: kurzeId(v.bezug) ?? '', zeit: jetzt - zahl(v.alter, 0, 1e6), mitwisser: liste(v.mitwisser).filter(kurzeId).slice(0, 12) });
    for (const b of liste(s.buch).slice(-HOECHSTENS.buch)) if (istObjekt(b) && GRUENDE.includes(b.grund)) this.#buch.push({ nr: ganz(b.nr, 0, 1e9), id: kurzeId(b.id) ?? '', kreis: ganz(b.kreis, 1, 4, 4), grund: b.grund, tag: ganz(b.tag, 0, 1e6), schaden: ganz(b.schaden, 0, 1e6), an: kurzeId(b.an) ?? 'polizei', dauerhaft: b.dauerhaft === true });
    this.letzteRazzia = 0;
    this.takt = 2;          // gleich beim ersten Tick alle Leute ansehen
  }

  #paare(x) { return liste(x).filter((e) => Array.isArray(e) && wert(GEWICHT, e[0]) && typeof e[1] === 'string' && e[1].length <= 40).slice(0, HOECHSTENS.wissen).map(([art, bezug]) => [`${art}:${bezug}`, { art, bezug }]); }

  zufall = () => { const z = this.imperium.zufall?.(); return typeof z === 'number' && z >= 0 && z < 1 ? z : Math.random(); };
  get zeit() { return Number.isFinite(this.imperium.zeit) ? this.imperium.zeit : this.uhr; }
  #figur(id) { return this.imperium.figuren?.get?.(id) ?? null; }
  #eigene() { return liste(this.imperium.figuren).filter((f) => f?.besitzer === 'ich' && EIGENE.includes(f.art)); }
  #melden(text, art = 'info') { this.imperium.melden?.(text, art); }
  #banden() { const g = this.imperium.rivalen?.gruppen; return g instanceof Map && g.size ? [...g].filter(([k, x]) => Object.hasOwn(BANDEN, k) && x?.aktiv !== false).map(([k]) => k) : ['vipern', 'krone']; }
  #ist(p, merkmal) { return p.merkmale.includes(merkmal); }
  #wo(platz) { return WO[KARTEN.stadt.bauplaetze.find((b) => b.id === platz)?.viertel] ?? 'in der Stadt'; }

  // --- Name, Bande, Gedächtnis (leumund.js) ---

  get leumund() { return { ...this.#name.name }; }
  get wirkung() { return this.#name.wirkung; }
  gerede() { return gerede(this.#name.name, `${this.imperium.name ?? ''}|${Math.floor(this.tag / 2)}`); }
  leumundPlus(art, mal) { this.#name.tat(art, mal); }
  bande(a, b) { return this.#name.band(a, b); }
  verhaeltnis(a, b) { return this.#name.verhaeltnis(a, b); }
  zusammenarbeit(a, b) { return this.#name.zusammenarbeit(a, b); }
  /** Halber Satz fürs Menü: „arbeitet gern mit Mira“, oder leer. */
  bandeSatz(id) { return this.#name.satz(id, (x) => this.#figur(x)?.name ?? this.#leute.get(x)?.name); }
  erinnern(art, daten) { return this.#name.erinnern(art, daten, this.tag); }
  /** { id, art, person, damals, figur, viertel, vorTagen } oder null. Reine Abfrage, danach erinnerungNutzen(id). */
  erinnerungFuer(bedingung) { return this.#name.erinnerungFuer(bedingung, this.tag); }
  erinnerungNutzen(id) { return this.#name.erinnerungNutzen(id); }

  #streit = (a, b) => {
    if (this.zufall() > 0.004) return;
    this.#stimmungPlus(a.id, -5); this.#stimmungPlus(b.id, -5);
    this.#name.bandPlus(a.id, b.id, -4);
    this.#melden(`${a.name} und ${b.name} streiten. Zusammen schickt man die beiden besser nicht.`, 'info');
  };

  /** Jemand ist fort: Freunde trauern, Partner denken selbst ans Gehen, Rivalen atmen auf. */
  #abschied(id, name, { tot = false, schuld = true } = {}) {
    for (const { id: x, verhaeltnis } of this.#name.verbundene(id)) {
      const p = this.#leute.get(x);
      if (!p || p.weg) continue;
      if (verhaeltnis === 'rivalen') { this.#stimmungPlus(x, 3); continue; }
      const mal = verhaeltnis === 'paar' ? 2 : 1;
      this.#stimmungPlus(x, -10 * mal);
      if (schuld) { this.#grundPlus(p, tot ? 'gewissen' : 'kraenkung', 18 * mal); this.#loyalPlus(x, -0.12 * mal); }
      if (verhaeltnis === 'paar') this.#melden(`${p.name} spricht seit der Sache mit ${name} kaum noch.`, 'info');
    }
  }

  // --- Personen ---

  #person(f) {
    let p = this.#leute.get(f.id);
    if (!p) {
      p = { name: saubererText(f.name, 30) || 'Jemand', kreis: 4, tage: 0, taten: 0, loyal: 3, stimmung: 60, merkmale: [], gruende: Object.fromEntries(GRUENDE.map((g) => [g, 0])), weiss: new Map(), gesagt: new Set(), leck: null, fuerMich: null, enttarnt: false, weg: 0, versprochen: 0 };
      this.#leute.set(f.id, p);
      if (this.#leute.size > HOECHSTENS.personen) { const alt = [...this.#leute].find(([id, x]) => x.weg && !this.gefangen.has(id)); if (alt) this.#leute.delete(alt[0]); }
    }
    p.name = saubererText(f.name, 30) || p.name;
    p.loyal = zahl(f.werte?.loyalitaet, 1, 5, 3);
    p.stimmung = zahl(f.stimmung, 0, 100, 60);
    p.merkmale = liste(f.merkmale).slice(0, 4);
    return p;
  }

  /** Verborgen: wie viel jemand aushält, 0..1. */
  #rueckgrat(id, p) {
    return klemme(wuerfel(`${this.geheim}|${id}|rueckgrat`) + (this.#ist(p, 'mutig') ? 0.2 : 0) + (this.#ist(p, 'treu') ? 0.15 : 0) - (this.#ist(p, 'feige') ? 0.35 : 0) - (this.#ist(p, 'verraeter') ? 0.15 : 0), 0, 1);
  }

  /** Wer bei einer Tat geholfen hat, dessen Loyalität zählt doppelt, in beide Richtungen. */
  #mitwisser(p) { return p.weiss.has('tat:'); }

  #loyalPlus(id, n) {
    const f = this.#figur(id), p = this.#leute.get(id);
    if (f?.werte) f.werte.loyalitaet = rund(klemme(zahl(f.werte.loyalitaet, 1, 5, 3) + n, 1, 5), 2);
    if (p) p.loyal = klemme(p.loyal + n, 1, 5);
  }
  #stimmungPlus(id, n) { const f = this.#figur(id); if (f) f.stimmung = klemme(zahl(f.stimmung, 0, 100, 60) + n, 0, 100); }
  #grundPlus(p, grund, n) { p.gruende[grund] = klemme(p.gruende[grund] + n, 0, 100); }

  kreis(id) { return this.#leute.get(id)?.kreis ?? 4; }
  kreisName(id) { return NAMEN[this.kreis(id)]; }

  /** Loyalität und Laune in Worten. Wer verrät, spielt weiter, was er vorher war. */
  eindruck(id) {
    const p = this.#da(id) ?? this.#leute.get(id);
    if (!p) return 'Kennst du kaum.';
    // Wo man sich fürchtet, verrät man heimlicher.
    const spielt = Boolean(p.leck) && !p.enttarnt, auffaellig = 0.4 - this.#name.name.furcht * 0.0025, t = (p.loyal - 1) / 4 * 0.7 + p.stimmung / 100 * 0.3 + (spielt ? 0.12 : 0);
    const satz = t > 0.8 ? 'Würde für dich durchs Feuer gehen.' : t > 0.6 ? 'Steht zu dir.' : t > 0.42 ? 'Macht seine Arbeit.' : t > 0.25 ? 'Bleibt, solange es sich lohnt.' : 'Hat innerlich schon gepackt.';
    const w = (n) => wuerfel(`${this.geheim}|${id}|${n}|${Math.floor(this.tag / 2)}`);
    // Sorgen bemerkt man eher bei Leuten, die einem nahe sind; nervös wirken auch Unschuldige.
    const sorge = GRUENDE.reduce((a, b) => (p.gruende[b] > p.gruende[a] ? b : a));
    if (p.gruende[sorge] >= 30 && w('sorge') < 0.75 - 0.12 * p.kreis) return `${satz} ${p.name} ${nimm(SORGEN[sorge], () => w('welche'))}.`;
    if (w('nervoes') < (spielt ? auffaellig : 0.1)) return `${satz} ${p.name} ${nimm(NERVOES, () => w('wie'))}.`;
    if (p.kreis > 1 && !spielt && p.tage >= [0, 0, 12, 6, 2][p.kreis] && p.loyal >= 3.5) return `${satz} Bereit für mehr Vertrauen.`;
    return satz;
  }

  /** Nur für spitzel.js: Wer undicht ist, lügt dich an. */
  undicht(id) { const p = this.#leute.get(id); return Boolean(p?.leck) && !p.fuerMich; }

  // --- Wer weiß was ---

  /** Gibt es das Verratbare noch? Wer Lager oder Routen wechselt, entwertet altes Wissen. */
  #gilt({ art, bezug }) {
    const i = this.imperium;
    if (art === 'lager') return i.bauten?.get?.(bezug)?.besitzer === 'ich';
    if (art === 'route') return liste(i.logistik?.fahrplaene).some((r) => r.id === bezug);
    if (art === 'informant') return Boolean(i.spitzel?.informanten?.has?.(bezug));
    if (art === 'kontakt') return this.#figur(bezug)?.besitzer === 'ich';
    if (art === 'viertel') return this.#eigene().some((f) => f.art === 'dealer' && f.auftrag?.viertel === bezug);
    if (art === 'plan') return this.#eigene().some((f) => f.auftrag?.typ === 'angreifen' && f.auftrag.viertel === bezug);
    return true;
  }

  kennt(id) { return [...(this.#leute.get(id)?.weiss.values() ?? [])].filter((w) => this.#gilt(w)).map((w) => ({ ...w })); }
  /** Wer davon wusste, soweit es über den Spieler oder die Arbeit lief. */
  mitwisser(art, bezug = '') { return [...this.#leute].filter(([, p]) => p.weiss.has(`${art}:${bezug}`)).map(([id]) => id); }

  #lernt(p, art, bezug = '') {
    if (typeof bezug !== 'string') return;
    const key = `${art}:${bezug}`;
    p.weiss.delete(key);
    p.weiss.set(key, { art, bezug });
    if (p.weiss.size > HOECHSTENS.wissen) for (const [k, w] of p.weiss) if (!this.#gilt(w) || GEWICHT[w.art] <= 2) { p.weiss.delete(k); break; }
  }

  /** Was man in seinem Kreis erzählt bekommt. */
  #einweihen(f, p, eigene = this.#eigene()) {
    const i = this.imperium;
    if (f.auftrag?.viertel) this.#lernt(p, 'viertel', f.auftrag.viertel);
    if (f.mitwisser === true) this.#lernt(p, 'tat');
    if (p.kreis <= 3) for (const g of f.auftrag?.viertel ? eigene.filter((g) => g !== f && g.art === 'dealer' && g.auftrag?.viertel === f.auftrag.viertel).slice(0, 2) : []) this.#lernt(p, 'kontakt', g.id);
    if (p.kreis <= 2) {
      for (const [platz, b] of i.bauten?.entries?.() ?? []) if (b?.besitzer === 'ich' && b.art === 'lager') this.#lernt(p, 'lager', platz);
      for (const r of liste(i.logistik?.fahrplaene).slice(0, 4)) this.#lernt(p, 'route', r.id);
      for (const id of [...(i.spitzel?.informanten?.keys?.() ?? [])].slice(0, 4)) this.#lernt(p, 'informant', id);
    }
    if (p.kreis === 1) {
      this.#lernt(p, 'versteck'); this.#lernt(p, 'kasse');
      for (const g of eigene) if (g.auftrag?.typ === 'angreifen' && g.auftrag.viertel) this.#lernt(p, 'plan', g.auftrag.viertel);
    }
  }

  /** Was man sieht, weil man es selbst trägt: gilt in jedem Kreis. */
  #sehen(f, p) {
    const a = f.auftrag;
    if (a?.typ !== 'liste') return;
    const st = liste(a.schritte)[a.i ?? 0], z = st?.ziel;
    if (!istObjekt(z)) return;
    if (z.figur && this.#figur(z.figur)?.besitzer === 'ich' && abstand(f, this.#figur(z.figur)) < 120) this.#lernt(p, 'kontakt', z.figur);
    if (z.figur && this.imperium.spitzel?.informanten?.has?.(z.figur) && st.handlung === 'bezahlen') this.#lernt(p, 'informant', z.figur);
    if (z.platz) { const b = KARTEN.stadt.bauplaetze.find((x) => x.id === z.platz); if (b && abstand(f, b) < 160 && this.imperium.bauten?.get?.(z.platz)?.besitzer === 'ich') this.#lernt(p, 'lager', z.platz); }
    if (z.ort === 'versteck' && st.was === 'geld' && abstand(f, KARTEN.stadt.orte.versteck) < 160) this.#lernt(p, 'versteck');
  }

  // --- Ablauf ---

  tick(dt) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    this.uhr += dt;
    if ((this.takt += dt) < 2) return;
    this.takt = 0;
    const i = this.imperium, jetzt = this.zeit, da = new Set(), eigene = this.#eigene(), stunde = Math.floor(this.uhr / STUNDE), gross = stunde !== this.stunde;
    if (gross) { this.stunde = stunde; this.#name.zusammenSein(eigene, this.#streit); }
    for (const f of eigene) {
      const p = this.#person(f);
      da.add(f.id);
      p.tot = !lebt(f);
      p.weg = 0;
      if (gross || !p.bekannt) { p.bekannt = true; this.#einweihen(f, p, eigene); }
      this.#sehen(f, p);
      if (i.ich && (i.ich.karte ?? 'stadt') === (f.karte ?? 'stadt') && abstand(i.ich, f) < 250) p.naehe = (p.naehe ?? 0) + 2;
    }
    for (const h of liste(i.haft)) if (istObjekt(h) && kurzeId(h.id) && !this.gefangen.has(h.id)) this.festgenommen(h, 'polizei');
    for (const [id, p] of this.#leute) if (!da.has(id) && !this.gefangen.has(id) && !p.weg) { this.#fort(id, p, p.tot); }
    for (const [id, g] of [...this.gefangen]) this.#verhoer(id, g);
    this.#razziaMerken();
    for (const [id, p] of this.#leute) if (p.leck && !p.fuerMich && !p.enttarnt && !this.gefangen.has(id) && jetzt >= p.leck.naechste) this.#weitersagen(id, p);
    for (const f of this.#folgen.filter((x) => jetzt >= x.ab)) this.#folge(f);
    this.#folgen = this.#folgen.filter((x) => jetzt < x.ab);
    for (const f of this.#fallen.filter((x) => jetzt >= x.bis)) if (!f.zu) this.#melden(`Die Geschichte, die du ${this.#leute.get(f.figur)?.name ?? 'jemandem'} erzählt hast, blieb ohne Folgen. Beweisen tut das nichts.`, 'info');
    this.#fallen = this.#fallen.filter((x) => jetzt < x.bis && this.#leute.has(x.figur));
  }

  #fort(id, p, tot) {
    this.#abschied(id, p.name, { tot, schuld: !p.enttarnt });
    this.erinnern(tot ? 'umgekommen' : 'entlassen', { figur: id, name: p.name });
    if (tot) this.#leute.delete(id); else { p.weg = 1; this.leumundPlus('weggeschickt'); }
  }

  neuerTag() {
    this.tag++;
    this.#name.neuerTag((id) => this.#leute.has(id) && !this.#leute.get(id).weg);
    for (const [id, p] of [...this.#leute]) {
      if (this.gefangen.has(id)) continue;
      if (p.weg && ++p.weg > 5) { this.#leute.delete(id); continue; }
      const f = this.#figur(id);
      p.tage++;
      // Gemeinsame Zeit und gemeinsame Taten machen treu, in jedem Kreis.
      if (f && p.stimmung > 50) this.#loyalPlus(id, 0.02 + (p.naehe > 4 * STUNDE ? 0.04 : 0));
      p.naehe = 0;
      this.#gruendeWandeln(id, p);
      if (p.fuerMich) this.#doppelspiel(id, p); else if (!p.leck) this.#versuchung(id, p);
    }
    for (const v of this.verlorene.filter((x) => x.bis < this.tag)) {
      this.leumundPlus('gebrochen', 0.7);
      this.#melden(`Um die Familie von ${v.name} hat sich niemand gekümmert. Deine Leute reden darüber.`, 'schlecht');
      for (const f of this.#eigene()) { this.#loyalPlus(f.id, -0.35); this.#stimmungPlus(f.id, -12); }
    }
    this.verlorene = this.verlorene.filter((x) => x.bis >= this.tag);
    this.#warnen();
    this.#verschleppen();
  }

  #gruendeWandeln(id, p) {
    const z = this.zufall, g = p.gruende;
    for (const n of GRUENDE) g[n] *= n === 'kraenkung' || n === 'ehrgeiz' ? 0.88 : 0.75;
    if (z() < 0.03 * (this.#ist(p, 'gierig') ? 2 : 1)) this.#grundPlus(p, 'geldnot', 40 + 40 * z());
    if (z() < 0.02 + 0.01 * (4 - p.kreis)) this.#grundPlus(p, 'angebot', 25 + 50 * z());
    // Wer mit einem Verräter befreundet ist, hört auch dessen Angebote.
    if (this.#name.verbundene(id).some((x) => x.verhaeltnis !== 'rivalen' && this.undicht(x.id))) this.#grundPlus(p, 'angebot', 12);
    if (z() < 0.012 * (this.#ist(p, 'feige') ? 2.5 : 1)) this.#grundPlus(p, 'angst', 40 + 30 * z());
    if (p.stimmung < 40) this.#grundPlus(p, 'kraenkung', (40 - p.stimmung) * 0.7);
    if (p.stimmung > 75) g.geldnot *= 0.6;
    // Wer lange wartet und gut ist, will weiter nach innen.
    if (p.kreis > 1 && p.tage > [0, 0, 25, 14, 8][p.kreis] && wuerfel(`${this.geheim}|${id}|ehrgeiz`) > 0.6) this.#grundPlus(p, 'ehrgeiz', 9);
    if (p.versprochen && this.tag > p.versprochen) { p.versprochen = 0; this.#grundPlus(p, 'kraenkung', 35); this.#grundPlus(p, 'ehrgeiz', 25); this.leumundPlus('saeumig', 0.5); }
  }

  /** Chance je Spieltag. Kein Kreis erreicht null, aber jeder Schritt nach innen senkt sie deutlich. */
  #chance(id, p) {
    const werte = GRUENDE.map((g) => p.gruende[g]).sort((a, b) => b - a), motiv = (werte[0] + 0.3 * (werte[1] + werte[2])) / 100;
    return klemme(GRUNDCHANCE[p.kreis] * (1 + 9 * motiv ** 1.3) * (1.9 - 0.3 * p.loyal) ** (this.#mitwisser(p) ? 2 : 1) * (1.4 - 0.8 * this.#rueckgrat(id, p))
      * (this.#ist(p, 'verraeter') ? 2.5 : 1) * (this.#ist(p, 'treu') ? 0.5 : 1) * (p.weg ? 1.5 : 1) * (1.06 - this.#name.name.fairness * 0.002), 0.0001, 0.5);
  }

  #versuchung(id, p) {
    const z = this.zufall;
    if (z() >= this.#chance(id, p)) return;
    let grund = GRUENDE.reduce((a, b) => (p.gruende[b] > p.gruende[a] ? b : a));
    // Ohne eigenen Kummer braucht es jemanden, der etwas bietet.
    if (p.gruende[grund] < 15) { grund = 'angebot'; this.#grundPlus(p, 'angebot', 45); }
    const an = grund === 'gewissen' || grund === 'angst' && z() < 0.6 || z() < 0.45 ? 'polizei' : nimm(this.#banden(), z);
    this.#umkippen(id, p, an, grund, p.kreis === 4 ? z() < 0.35 : p.kreis === 3 ? z() < 0.6 : true);
  }

  #umkippen(id, p, an, grund, dauerhaft) {
    const nr = ++this.nummer;
    this.#buch.push({ nr, id, kreis: p.kreis, grund, tag: this.tag, schaden: 0, an, dauerhaft });
    if (this.#buch.length > HOECHSTENS.buch) this.#buch.shift();
    p.leck = { an, grund, rest: dauerhaft ? 99 : 1 + (this.zufall() < 0.3 ? 1 : 0), naechste: this.zeit + STUNDE * (4 + 16 * this.zufall()), buch: nr };
    p.enttarnt = false;
  }

  /** Ein Verräter gibt weiter, was er weiß, immer nur ein Stück auf einmal. */
  #weitersagen(id, p) {
    const z = this.zufall, l = p.leck;
    l.naechste = this.zeit + TAG * (0.6 + 0.9 * z());
    const falle = this.#fallen.find((f) => f.figur === id && !f.zu);
    if (falle && z() < 0.3) { this.#zuschnappen(falle, l.an); return; }
    this.#verraten(id, p, l.an, 1, l.buch);
    if (--l.rest <= 0) { p.leck = null; return; }
    // Wer für andere arbeitet, füttert dich nebenbei mit Falschem.
    if (z() < 0.3) this.imperium.spitzel?.zutragen?.(id, { falsch: true });
  }

  #verraten(id, p, an, anzahl, nr) {
    const offen = this.kennt(id).filter((w) => !p.gesagt.has(`${w.art}:${w.bezug}`));
    for (let n = 0; n < anzahl && offen.length; n++) {
      // Wertvolles bringt mehr ein und geht zuerst über den Tisch.
      let rest = this.zufall() * offen.reduce((s, w) => s + GEWICHT[w.art] ** 1.5, 0);
      let k = offen.findIndex((w) => (rest -= GEWICHT[w.art] ** 1.5) <= 0);
      if (k < 0) k = 0;
      const [w] = offen.splice(k, 1), b = this.#buch.find((x) => x.nr === nr);
      p.gesagt.add(`${w.art}:${w.bezug}`);
      if (p.gesagt.size > 30) p.gesagt.delete(p.gesagt.values().next().value);
      if (b) b.schaden += GEWICHT[w.art];
      if (this.#folgen.length < 20) this.#folgen.push({ an, ...w, wer: id, ab: this.zeit + STUNDE * (3 + 9 * this.zufall()) });
    }
  }

  // --- Folgen: Der Spieler sieht, was passiert, aber nicht, warum ---

  #folge({ an, art, bezug }) {
    const i = this.imperium, z = this.zufall;
    if (!this.#gilt({ art, bezug })) return;       // Rechtzeitig umgezogen.
    const f = this.#figur(bezug), name = f?.name ?? i.spitzel?.informanten?.get?.(bezug)?.name ?? 'jemand';
    if (an !== 'polizei' && !Object.hasOwn(BANDEN, an)) { i.verraten?.(an, { art, bezug }); return; }
    const polizei = an === 'polizei';
    let text = '';
    if (art === 'viertel') { if (polizei) i.hitzePlus?.(bezug, 9, 'Hinweise'); else { const d = this.#eigene().find((x) => x.art === 'dealer' && x.auftrag?.viertel === bezug); if (d) i.truppe?.(an, { figur: d.id }, 2); } return; }
    if (art === 'kontakt') { if (polizei) { i.razziaPlanen?.(bezug, 70 + 60 * z()); return; } i.truppe?.(an, { figur: bezug }, 3); text = `Vor der Tür von ${name} standen Leute, die den Namen kannten.`; }
    if (art === 'plan') { if (polizei) i.fahndungPlus?.(6, 'Hinweise'); text = `${WO[bezug] ?? 'Dort'} hat man euch erwartet. Jemand wusste, dass ihr kommt.`; }
    if (art === 'route') {
      for (const platz of liste(liste(i.logistik?.fahrplaene).find((r) => r.id === bezug)?.nach)) this.#verdacht(platz, 22);
      text = 'Auf der Strecke deiner Laster stand heute ein Wagen und zählte mit.';
    }
    if (art === 'lager') {
      if (polizei) { this.#verdacht(bezug, 45); text = `Vor deinem Lager ${this.#wo(bezug)} parkt seit Stunden derselbe Wagen.`; }
      else { const n = Math.floor(zahl(i.logistik?.bestand?.get?.(bezug), 0, 1e6, 0) * 0.3), w = n > 0 ? zahl(i.logistik?.entnehmen?.(bezug, n), 0, n, 0) : 0; text = `Im Lager ${this.#wo(bezug)} war nachts Besuch. Das Schloss ist heil${w ? `, ${Math.round(w)} Pakete fehlen` : ''}.`; }
    }
    if (art === 'informant') { i.spitzel?.verpfiffen?.(bezug, an); text = `${name} steht plötzlich unter Beobachtung. Woher wussten sie von euch beiden?`; }
    if (art === 'kasse') { if (polizei) i.fahndungPlus?.(12, 'Hinweise'); else this.#stehlen(0.12); text = polizei ? 'Die Fahnder kennen auf einmal Zahlen, die nur in deinem Buch stehen.' : 'In der Kasse fehlt Geld, sauber abgezählt.'; }
    if (art === 'tat') { i.fahndungPlus?.(polizei ? 22 : 12, 'Hinweise'); text = polizei ? 'Die Polizei gräbt an einer Stelle, von der niemand wissen dürfte.' : 'Ein Umschlag ohne Absender. Darin ein Foto von einer Stelle, die du kennst.'; }
    if (art === 'versteck') { if (polizei) { if (i.razziaPlanen?.('versteck', 80 + 80 * z()) !== undefined) return; i.fahndungPlus?.(15, 'Hinweise'); text = 'Vor deinem Zuhause steht jemand, der keine Zeitung liest, obwohl er eine hält.'; } else { this.#stehlen(0.25); text = 'Im Versteck war jemand. Mit Schlüssel.'; } }
    this.#vorfall(text, art, bezug);
  }

  #verdacht(platz, n) { const v = this.imperium.logistik?.verdacht; if (v instanceof Map) v.set(platz, klemme(zahl(v.get(platz), 0, 100, 0) + n, 0, 100)); }
  #stehlen(teil) { const k = this.imperium.konto; if (k) k.lagerGeld = rund(zahl(k.lagerGeld, 0, 1e12, 0) * (1 - teil), 2); }

  #vorfall(text, art, bezug) {
    const mitwisser = this.mitwisser(art, bezug).slice(0, 12), n = mitwisser.length;
    const zusatz = n === 0 ? '' : n === 1 ? ' Davon wusste außer dir nur einer.' : n <= 6 ? ` Davon wussten nur ${n} Leute.` : ' Davon wussten viele.';
    this.vorfaelle.push({ id: `v${++this.nummer}`, text: text + zusatz, art, bezug, zeit: this.zeit, mitwisser });
    if (this.vorfaelle.length > HOECHSTENS.vorfaelle) this.vorfaelle.shift();
    this.#melden(text + zusatz, 'schlecht');
  }

  /** Jede Razzia zählt als Vorfall, ob Verrat dahintersteckt oder nicht. */
  #razziaMerken() {
    const r = this.imperium.razzia;
    if (!r?.bis || r.bis === this.letzteRazzia) return;
    this.letzteRazzia = r.bis;
    if (r.ziel === 'versteck') this.#vorfall('Die Razzia ging direkt zu dir nach Hause.', 'versteck', '');
    else if (kurzeId(r.ziel)) this.#vorfall(`Die Razzia galt gezielt ${this.#figur(r.ziel)?.name ?? 'einem deiner Leute'}.`, 'kontakt', r.ziel);
  }

  #zuschnappen(falle, an) {
    falle.zu = true;
    const p = this.#leute.get(falle.figur), wer = an === 'polizei' ? 'eine Streife' : 'eine Bande';
    p.beweis = true;
    this.#melden(`${WO[falle.viertel]?.replace(/^./, (c) => c.toUpperCase())} sucht ${wer} nach etwas, das du erfunden hast. Davon wusste nur ${p.name}.`, 'schlecht');
  }

  /** Der innere Kreis hält die Augen offen und irrt sich manchmal. */
  #warnen() {
    const z = this.zufall, innen = [...this.#leute].filter(([id, p]) => p.kreis === 1 && !p.leck && !p.weg && !this.gefangen.has(id));
    if (!innen.length) return;
    const andere = [...this.#leute].filter(([id, p]) => !p.weg && !p.enttarnt && !this.gefangen.has(id) && !innen.some(([x]) => x === id));
    if (!andere.length) return;
    const [wer, melder] = nimm(innen, z), v = (id) => this.verhaeltnis(wer, id);
    // Freunde decken einander, Rivalen sehen Gespenster.
    const undicht = andere.filter(([id, p]) => p.leck && !p.fuerMich && !['freunde', 'paar'].includes(v(id))), rivale = andere.find(([id]) => v(id) === 'rivalen');
    const wen = undicht.length && z() < 0.07 * innen.length * this.wirkung.warnungen ? nimm(undicht, z) : rivale && z() < 0.05 ? rivale : z() < 0.02 ? nimm(andere, z) : null;
    if (wen) this.#melden(`${melder.name} sagt leise: „Bei ${wen[1].name} hab ich ein komisches Gefühl.“`, 'info');
  }

  // --- Verhör: ein verborgener Ablauf aus Wahrscheinlichkeiten ---

  festgenommen(figur, bei = 'polizei') {
    const f = typeof figur === 'string' ? this.#figur(figur) : figur;
    if (!istObjekt(f) || !kurzeId(f.id) || !kurzeId(bei) || this.gefangen.has(f.id)) return;
    const p = this.#person(f), jetzt = this.zeit;
    p.weg = 0;
    if (p.fuerMich) { p.fuerMich = null; p.leck = null; }
    this.gefangen.set(f.id, { bei, seit: jetzt, bis: jetzt + TAG * (1 + this.zufall()) });
    this.#verhoere.set(f.id, { abschnitt: 0, naechster: jetzt + ABSCHNITT, druck: 0, gebrochen: 0, anwalt: false, familie: false, versucht: 0, eintrag: bei === 'polizei' ? null : this.#eintrag(f) });
  }

  /** Dasselbe Format wie imperium.haft, damit zurueck() es versteht. */
  #eintrag(f) {
    return { id: f.id, name: saubererText(f.name, 30), art: EIGENE.includes(f.art) ? f.art : 'laeufer', aussehen: saubererText(f.aussehen, 20), werte: Object.fromEntries(['verkauf', 'kampf', 'tempo', 'loyalitaet'].map((w) => [w, zahl(f.werte?.[w], 1, 5, 2)])), merkmale: liste(f.merkmale).filter((m) => typeof m === 'string').slice(0, 4), erfahrung: zahl(f.erfahrung, 0, 1e6, 0), lohn: zahl(f.lohn, 0, 1e6, 0), kaution: 0 };
  }

  #verhoer(id, g) {
    const jetzt = this.zeit, i = this.imperium, v = this.#verhoere.get(id), p = this.#leute.get(id);
    if (g.bei === 'polizei' && i.haft && !liste(i.haft).some((h) => h?.id === id)) { this.#heimkehr(id, g, v, p, true); return; }
    if (jetzt >= v.naechster) {
      v.naechster = jetzt + ABSCHNITT;
      v.abschnitt++;
      if (this.zufall() < this.#redet(id, p, g, v)) {
        v.gebrochen = Math.min(3, v.gebrochen + 1);
        const b = v.buch ? null : { nr: ++this.nummer, id, kreis: p.kreis, grund: 'druck', tag: this.tag, schaden: 0, an: g.bei, dauerhaft: false };
        if (b) { this.#buch.push(b); if (this.#buch.length > HOECHSTENS.buch) this.#buch.shift(); v.buch = b.nr; }
        if (v.gebrochen < 3) this.#verraten(id, p, g.bei, v.gebrochen === 1 ? 1 : 3, v.buch);
      }
    }
    if (jetzt >= g.bis) this.#entscheiden(id, g, v, p);
  }

  #halt(id, p) { return 0.33 * this.#rueckgrat(id, p) + 0.07 * p.loyal + (this.#mitwisser(p) ? 0.07 * (p.loyal - 3) : 0) + HALT[p.kreis] + (this.#ist(p, 'treu') ? 0.12 : 0) - Math.max(0, 45 - p.stimmung) / 200; }
  #redet(id, p, g, v) {
    const druck = 0.4 + 0.07 * v.abschnitt + (g.bei === 'polizei' ? 0 : 0.1) + v.druck - (v.anwalt ? 0.1 : 0) - (v.familie ? 0.08 : 0) - (g.bei === 'polizei' && this.imperium.gunst?.polizei > 0 ? 0.12 : 0);
    return klemme((druck - this.#halt(id, p)) * 0.6 + 0.02, 0.004, 0.75);
  }

  #entscheiden(id, g, v, p) {
    const z = this.zufall, polizei = g.bei === 'polizei';
    // Wer schweigt, ist denen lästig. Wer redet, darf gehen.
    const bleibt = v.gebrochen ? 0.04 : (polizei ? 0.22 : 0.4) - (v.anwalt ? 0.17 : 0);
    if (z() < bleibt) {
      this.#ausHaft(id);
      this.gefangen.delete(id); this.#verhoere.delete(id); this.#leute.delete(id);
      this.#abschied(id, p.name, { tot: true });
      this.erinnern('umgekommen', { figur: id, name: p.name });
      const preis = 400 * (6 - p.kreis);
      this.verlorene.push({ id, name: p.name, preis, bis: this.tag + 2 });
      if (this.verlorene.length > 8) this.verlorene.shift();
      this.#melden(`${p.name} kommt nicht zurück.${v.gebrochen ? '' : ' Es heißt, bis zuletzt kein Wort.'} Die Familie wartet auf ein Zeichen von dir.`, 'schlecht');
      return;
    }
    this.#heimkehr(id, g, v, p, false);
  }

  #ausHaft(id) { const h = this.imperium.haft, k = Array.isArray(h) ? h.findIndex((x) => x?.id === id) : -1; return k < 0 ? null : h.splice(k, 1)[0]; }

  #heimkehr(id, g, v, p, frei) {
    const z = this.zufall, eintrag = this.#ausHaft(id) ?? v.eintrag;
    this.gefangen.delete(id); this.#verhoere.delete(id);
    if (!this.#figur(id) && eintrag && this.imperium.zurueck) {
      const neu = this.imperium.zurueck(eintrag);
      if (neu?.id && neu.id !== id) { this.#leute.delete(id); this.#leute.set(neu.id, p); this.#name.umbenennen(id, neu.id); id = neu.id; for (const b of this.#buch) if (b.nr === v.buch) b.id = id; }
    }
    p.weg = 0;
    if (v.gebrochen >= 2 && z() < (v.gebrochen === 3 ? 0.85 : 0.3)) {
      const b = this.#buch.find((x) => x.nr === v.buch);
      if (b) b.dauerhaft = true;
      p.leck = { an: g.bei, grund: 'druck', rest: 99, naechste: this.zeit + TAG * (0.4 + 0.6 * z()), buch: v.buch };
      p.enttarnt = false;
      this.#grundPlus(p, 'druck', 60);
    } else if (v.gebrochen) { this.#grundPlus(p, 'druck', 35); this.#grundPlus(p, 'angst', 25); }
    else { this.#loyalPlus(id, 0.4); p.taten++; p.versprochen = p.versprochen || this.tag + 3; }
    if (v.familie || frei) this.#loyalPlus(id, 0.2);
    this.#melden(mitName(nimm(z() < (v.gebrochen ? 0.45 : 0.2) ? ANDERS : HEIMKEHR, z), p.name) + (v.gebrochen || z() < 0.4 ? '' : ' Ein Wort der Anerkennung wäre angebracht.'), 'info');
  }

  /** Verfeindete Banden greifen sich selten jemanden, der allein unterwegs ist. */
  #verschleppen() {
    const i = this.imperium, z = this.zufall;
    if (typeof i.zurueck !== 'function' || z() > 0.035) return;
    const feinde = this.#banden().filter((b) => zahl(i.rivalen?.gruppen?.get?.(b)?.haltung, -100, 100, 0) < -30);
    const allein = this.#eigene().filter((f) => lebt(f) && f.karte === 'stadt' && !f.imFahrzeug && i.ich && abstand(f, i.ich) > 900);
    if (!feinde.length || !allein.length) return;
    const f = nimm(allein, z);
    this.festgenommen(f, nimm(feinde, z));
    i.figuren.delete(f.id);
    this.#melden(`${f.name} ist nicht nach Hause gekommen. Das Fahrrad liegt noch an der Ecke.`, 'schlecht');
  }

  // --- Doppelspiel für dich ---

  #doppelspiel(id, p) {
    const z = this.zufall, an = p.fuerMich;
    this.imperium.spitzel?.zutragen?.(id, { gruppe: an });
    if (an === 'polizei') this.imperium.fahndungPlus?.(-3, 'falsche Spur');
    if (z() < 0.1 * (1.5 - this.#rueckgrat(id, p))) {
      p.fuerMich = null; p.leck = null;
      const f = this.#figur(id);
      if (f && this.imperium.zurueck) { this.festgenommen(f, an); this.#verhoere.get(id).eintrag = this.#eintrag(f); this.imperium.figuren.delete(id); if (an === 'polizei') this.imperium.haft?.push?.({ ...this.#eintrag(f), kaution: 1500 }); this.#melden(`${p.name} hat das Doppelspiel verloren und ist verschwunden.`, 'schlecht'); }
    }
  }

  ereignis(typ, daten) {
    const d = istObjekt(daten) ? daten : {}, wen = [...new Set([d.figur, ...liste(d.figuren)])].filter((id) => this.#leute.has(id)).slice(0, 8);
    if (typ === 'tat') for (let i = 1; i < wen.length; i++) this.#name.bandPlus(wen[i - 1], wen[i], 5);
    for (const id of wen) {
      const p = this.#leute.get(id);
      if (typ === 'tot') { this.#fort(id, p, true); this.gefangen.delete(id); this.#verhoere.delete(id); }
      if (typ === 'tat') { p.taten++; if (p.taten <= 40) this.#loyalPlus(id, 0.04); }
      if (typ === 'gewissen') this.#grundPlus(p, 'gewissen', 35 * (1 - 0.5 * this.#rueckgrat(id, p)));
      if (typ === 'absage') this.#grundPlus(p, 'kraenkung', 20);
      if (typ === 'dank') { if (p.versprochen) this.leumundPlus('gehalten', 0.5); p.versprochen = 0; p.gruende.kraenkung *= 0.5; }
    }
  }

  // --- Befehle ---

  befehl(typ, daten) {
    const d = istObjekt(daten) ? daten : {}, id = kurzeId(d.figur);
    switch (typ) {
      case 'naeherHolen': return this.#naeher(id);
      case 'wegschieben': return this.#wegschieben(id);
      case 'falleStellen': return this.#falle(id, d.was);
      case 'beschuldigen': return this.#beschuldigen(id);
      case 'verzeihen': return this.#verzeihen(id);
      case 'umdrehen': return this.#umdrehen(id);
      case 'anwalt': return this.#anwalt(id);
      case 'freikaufen': return this.#freikaufen(id);
      case 'befreien': return this.#befreien(id);
      case 'familieVersorgen': return this.#familie(id);
      default: return null;
    }
  }

  #da(id) { const f = this.#figur(id), p = f?.besitzer === 'ich' && EIGENE.includes(f.art) ? this.#person(f) : null; return p && f?.besitzer === 'ich' && lebt(f) && !this.gefangen.has(id) ? p : null; }
  #innen() { return [...this.#leute.values()].filter((p) => p.kreis === 1 && !p.weg).length; }

  #naeher(id) {
    const p = this.#da(id);
    if (!p) return nein('Das ist gerade keiner von deinen Leuten.');
    if (p.kreis === 1) return nein(`${p.name} weiß schon alles.`);
    if (p.kreis === 2 && this.#innen() >= INNEN) return nein('Mehr als vier Leuten vertraut man nicht alles an.');
    p.kreis--;
    if (p.versprochen) this.leumundPlus('gehalten', 0.5);
    p.versprochen = 0;
    p.gruende.ehrgeiz *= 0.3; p.gruende.kraenkung *= 0.6;
    this.#stimmungPlus(id, 8);
    this.#einweihen(this.#figur(id), p);
    return ja(`${p.name} gehört jetzt dazu: ${NAMEN[p.kreis]}. Was einmal erzählt ist, lässt sich nicht zurücknehmen.`);
  }

  #wegschieben(id) {
    const p = this.#da(id);
    if (!p) return nein('Das ist gerade keiner von deinen Leuten.');
    if (p.kreis === 4) return nein(`${p.name} steht schon ganz am Rand.`);
    this.#grundPlus(p, 'kraenkung', 25 + 12 * (4 - p.kreis));
    this.#loyalPlus(id, -0.3 - 0.1 * (4 - p.kreis));
    this.#stimmungPlus(id, -15);
    p.kreis++;
    return ja(`${p.name} nickt und sagt nichts. Vergessen hat noch keiner etwas.`);
  }

  #falle(id, was) {
    const p = this.#da(id), z = this.zufall;
    if (!p) return nein('Das ist gerade keiner von deinen Leuten.');
    if (!wert(FALLEN, was)) return nein('So eine Geschichte glaubt niemand.');
    if (this.#fallen.some((f) => f.figur === id && !f.zu)) return nein(`${p.name} hat schon eine Geschichte von dir gehört.`);
    if (this.#fallen.filter((f) => !f.zu).length >= HOECHSTENS.fallen) return nein('Mehr als drei Lügen gleichzeitig bringt man durcheinander.');
    const belegt = this.#fallen.map((f) => f.viertel), frei = VIERTEL.filter((v) => !belegt.includes(v)), viertel = nimm(frei, z);
    this.#fallen = this.#fallen.filter((f) => !f.zu);
    this.#fallen.push({ id: `f${++this.nummer}`, figur: id, was, viertel, bis: this.zeit + 3 * TAG, zu: false });
    if (z() < 0.07) { this.#grundPlus(p, 'kraenkung', 15); this.#stimmungPlus(id, -6); }
    return ja(`Du erzählst ${p.name} beiläufig von etwas ${WO[viertel]}: ${FALLEN[was]}. Jetzt heißt es warten.`);
  }

  #beschuldigen(id) {
    const p = this.#da(id), z = this.zufall;
    if (!p) return nein('Das ist gerade keiner von deinen Leuten.');
    if (p.enttarnt) return nein('Das ist längst geklärt.');
    if (p.leck && !p.fuerMich && (p.beweis || z() < 0.4 - 0.3 * this.#rueckgrat(id, p))) {
      p.enttarnt = true;
      const an = p.leck.an === 'polizei' ? 'Polizei' : BANDEN[p.leck.an]?.replace(/^die /, '') ?? 'anderen Leuten';
      this.imperium.spitzel?.ereignis?.('verrat', { figur: id });
      this.imperium.zaehlen?.('enttarnt', 1);
      this.erinnern('verraten', { figur: id, name: p.name });
      return ja(`${p.name} gibt es zu. Es ging an: ${an}. ${nimm(WARUM[p.leck.grund], z)}`);
    }
    // Ein Schuldiger, der leugnet, sieht genauso aus wie ein Unschuldiger, und kostet genauso viel.
    this.#grundPlus(p, 'kraenkung', 50);
    this.#loyalPlus(id, -0.8); this.#stimmungPlus(id, -25);
    for (const [x, q] of this.#leute) {
      if (x === id || q.weg) continue;
      const v = this.verhaeltnis(id, x), nah = v === 'freunde' || v === 'paar';
      if (nah || (v !== 'rivalen' && Math.abs(q.kreis - p.kreis) <= 1)) { this.#loyalPlus(x, nah ? -0.35 : -0.15); this.#stimmungPlus(x, nah ? -14 : -6); }
    }
    this.leumundPlus('beschuldigt');
    return ja(`${p.name}: ${nimm(LEUGNEN, z)} Die anderen haben es gehört.`);
  }

  #verzeihen(id) {
    const p = this.#da(id);
    if (!p?.enttarnt) return nein('Hier gibt es nichts zu verzeihen.');
    const dankbar = this.zufall() < 0.45 + 0.35 * this.#rueckgrat(id, p);
    Object.assign(p, { leck: null, enttarnt: false, beweis: false });
    p.kreis = Math.max(3, p.kreis);
    this.leumundPlus('verziehen');
    for (const g of GRUENDE) p.gruende[g] *= dankbar ? 0.2 : 0.7;
    this.#loyalPlus(id, dankbar ? 0.8 : 0.1);
    for (const [x, q] of this.#leute) if (x !== id && q.kreis <= 2) this.#stimmungPlus(x, -4);
    return ja(`${p.name} sagt lange nichts, dann danke. Ganz nach innen führt der Weg erst einmal nicht mehr.`);
  }

  #umdrehen(id) {
    const p = this.#da(id);
    if (!p?.enttarnt || !p.leck) return nein('Dafür müsste erst klar sein, wer da für wen arbeitet.');
    const an = p.leck.an, echt = this.zufall() < 0.55 + 0.08 * p.loyal;
    p.enttarnt = false; p.beweis = false;
    if (echt) { p.fuerMich = an; p.leck = null; } else p.leck.naechste = this.zeit + TAG;
    return ja(`${p.name} geht weiter hin und erzählt dort, was du willst. Sagt ${p.name}.`);
  }

  #sitzt(id) { return id && this.gefangen.has(id) ? { g: this.gefangen.get(id), v: this.#verhoere.get(id), p: this.#leute.get(id) } : null; }
  #anwaltpreis(p) { return 600 + 250 * (4 - p.kreis); }
  #familienpreis(p) { return 200 * (6 - p.kreis); }
  #loesegeld(p) { return 800 * (5 - p.kreis) + 200 * p.weiss.size; }

  #anwalt(id) {
    const x = this.#sitzt(id);
    if (!x) return nein('Diese Person sitzt nicht ein.');
    if (x.g.bei !== 'polizei') return nein('Dort haben Anwälte keinen Zutritt.');
    if (x.v.anwalt) return nein('Der Anwalt sitzt schon im Flur.');
    if (!this.imperium.zahlen?.(this.#anwaltpreis(x.p), 'bank')) return nein('Das Bankkonto gibt das nicht her.');
    x.v.anwalt = true;
    x.g.bis = this.zeit + (x.g.bis - this.zeit) * 0.6;
    return ja('Der Anwalt trägt einen teuren Mantel und stellt langweilige Fragen. Genau dafür zahlst du.');
  }

  #freikaufen(id) {
    const x = this.#sitzt(id);
    if (!x) return nein('Diese Person sitzt nicht ein.');
    if (x.g.bei === 'polizei') return null;      // Kaution regelt das Imperium.
    const preis = this.#loesegeld(x.p);
    if (!this.imperium.zahlen?.(preis, 'bar')) return nein(`Sie wollen ${dollar(preis)} in bar.`);
    this.#heimkehr(id, x.g, x.v, x.p, true);
    this.leumundPlus('freigekauft');
    return ja(`${x.p.name} steht eine Stunde später an der Straßenecke.`);
  }

  #befreien(id) {
    const x = this.#sitzt(id), z = this.zufall, polizei = x?.g.bei === 'polizei';
    if (!x) return nein('Diese Person sitzt nicht ein.');
    if (x.v.versucht === this.tag + 1) return nein('Heute sind sie gewarnt. Morgen vielleicht.');
    const kraft = this.#eigene().filter((f) => f.art === 'kaempfer' && lebt(f) && f.waffe !== 'keine').reduce((s, f) => s + zahl(f.werte?.kampf, 1, 5, 1), 0);
    if (kraft < 3) return nein('Dafür brauchst du bewaffnete Kämpfer.');
    x.v.versucht = this.tag + 1;
    this.imperium.fahndungPlus?.(polizei ? 25 : 6, 'Befreiung');
    if (z() < klemme(0.12 + 0.035 * kraft - (polizei ? 0.08 : 0), 0.05, 0.75)) { this.#heimkehr(id, x.g, x.v, x.p, true); return ja(`Hintertür, zwei Minuten, keine Fragen. ${x.p.name} ist draußen.`); }
    x.v.druck += 0.12;
    return ja('Die Tür war dicker als gedacht. Jetzt passen sie besser auf.');
  }

  #familie(id) {
    const x = this.#sitzt(id), v = this.verlorene.find((e) => e.id === id);
    if (!x && !v) return nein('Dieser Familie geht es gut.');
    if (x?.v.familie) return nein('Die Familie hat schon, was sie braucht.');
    const preis = v?.preis ?? this.#familienpreis(x.p);
    if (!this.imperium.zahlen?.(preis, 'bar')) return nein(`Dafür brauchst du ${dollar(preis)} in bar.`);
    if (x) x.v.familie = true; else this.verlorene.splice(this.verlorene.indexOf(v), 1);
    for (const f of this.#eigene()) { this.#loyalPlus(f.id, v ? 0.12 : 0.04); this.#stimmungPlus(f.id, v ? 6 : 2); }
    this.leumundPlus('familie');
    return ja('Miete, Schulgeld, ein voller Kühlschrank. So etwas spricht sich herum.');
  }

  moeglich(id) {
    const aus = [], dazu = (befehl, daten, text, preis, zahlart, gesperrt) => {
      const { konto } = this.imperium, sperre = gesperrt || (preis && zahl(zahlart === 'bank' ? konto?.bank : konto?.geld, 0, 1e12, 0) < preis ? (zahlart === 'bank' ? 'Zu wenig auf der Bank' : 'Zu wenig Bargeld') : null);
      aus.push({ befehl, daten, text, ...(preis && { preis, zahlart }), ...(sperre && { gesperrt: sperre }) });
    };
    if (typeof id !== 'string') return aus;
    const sitzend = id === 'polizei' ? [...this.gefangen].filter(([, g]) => g.bei === 'polizei').map(([x]) => x) : this.gefangen.has(id) ? [id] : [];
    for (const s of sitzend) {
      const { g, v, p } = this.#sitzt(s), figur = s;
      if (g.bei === 'polizei') dazu('anwalt', { figur }, `Anwalt für ${p.name}`, this.#anwaltpreis(p), 'bank', v.anwalt ? 'Schon beauftragt' : null);
      else dazu('freikaufen', { figur }, `${p.name} freikaufen`, this.#loesegeld(p), 'bar');
      dazu('befreien', { figur }, `${p.name} befreien`, 0, null, v.versucht === this.tag + 1 ? 'Heute schon versucht' : null);
      dazu('familieVersorgen', { figur }, `Familie von ${p.name} versorgen`, this.#familienpreis(p), 'bar', v.familie ? 'Schon versorgt' : null);
    }
    const v = this.verlorene.find((e) => e.id === id);
    if (v) dazu('familieVersorgen', { figur: id }, `Familie von ${v.name} versorgen`, v.preis, 'bar');
    const p = this.#da(id), figur = id;
    if (!p) return aus;
    if (p.enttarnt) { dazu('verzeihen', { figur }, 'Verzeihen'); dazu('umdrehen', { figur }, 'Zum Doppelspiel für dich machen'); return aus; }
    if (p.kreis > 1) dazu('naeherHolen', { figur }, `Näher holen (${NAMEN[p.kreis - 1]})`, 0, null, p.kreis === 2 && this.#innen() >= INNEN ? 'Der innere Kreis ist voll' : null);
    if (p.kreis < 4) dazu('wegschieben', { figur }, `Auf Abstand halten (${NAMEN[p.kreis + 1]})`);
    const hat = this.#fallen.some((f) => f.figur === id && !f.zu), voll = this.#fallen.filter((f) => !f.zu).length >= HOECHSTENS.fallen;
    for (const [was, text] of Object.entries(FALLEN)) dazu('falleStellen', { figur, was }, `Falle: ${text}`, 0, null, hat ? 'Hat schon eine Geschichte gehört' : voll ? 'Schon drei Geschichten im Umlauf' : null);
    dazu('beschuldigen', { figur }, 'Des Verrats beschuldigen');
    return aus;
  }

  // --- Spielstand ---

  /** Erfährt die Person das nach dem Laden ohnehin wieder? Dann muss es nicht in den Spielstand. */
  #kommtWieder(p, id, art) { return art !== 'tat' && !p.weg && !this.gefangen.has(id) && (p.kreis === 1 || (p.kreis === 2 && ['lager', 'route', 'informant'].includes(art))); }

  stand() {
    const jetzt = this.zeit, runde = Math.round, da = (id) => this.#figur(id)?.besitzer === 'ich', nochDa = (x) => { const [art, bezug] = x.split(':'); return this.#gilt({ art, bezug }); };
    const s = {
      geheim: this.geheim, tag: this.tag, nummer: this.nummer,
      leute: [...this.#leute].map(([id, p]) => ({
        // Wer in der Stadt ist, bringt Name, Laune und Treue selbst mit.
        id, k: p.kreis, t: p.tage || undefined, a: p.taten || undefined, ...(!da(id) && { n: p.name, l: rund(p.loyal, 2), s: runde(p.stimmung), m: p.merkmale }), g: Object.fromEntries(GRUENDE.filter((g) => p.gruende[g] >= 3).map((g) => [g, runde(p.gruende[g])])),
        w: [...p.weiss.values()].filter((w) => this.#gilt(w) && !this.#kommtWieder(p, id, w.art)).map((w) => [w.art, w.bezug]), x: [...p.gesagt].filter(nochDa), leck: p.leck ? { an: p.leck.an, grund: p.leck.grund, rest: p.leck.rest, in: Math.max(0, runde(p.leck.naechste - jetzt)), buch: p.leck.buch } : undefined,
        f: p.fuerMich ?? undefined, e: p.enttarnt || undefined, weg: p.weg || undefined, v: p.versprochen || undefined, b: p.beweis || undefined,
      })),
      gefangen: [...this.gefangen].map(([id, g]) => { const v = this.#verhoere.get(id); return { id, bei: g.bei, seit: runde(jetzt - g.seit), bis: Math.max(0, runde(g.bis - jetzt)), a: v.abschnitt, n: Math.max(0, runde(v.naechster - jetzt)), d: v.druck, b: v.gebrochen, w: v.anwalt, f: v.familie, v: v.versucht, e: v.eintrag, nr: v.buch }; }),
      fallen: this.#fallen.map((f) => ({ figur: f.figur, was: f.was, viertel: f.viertel, bis: runde(f.bis - jetzt), zu: f.zu })),
      folgen: this.#folgen.map((f) => ({ ...f, ab: Math.max(0, runde(f.ab - jetzt)) })),
      verlorene: this.verlorene, vorfaelle: this.vorfaelle.map(({ id, zeit, ...v }) => ({ ...v, alter: runde(jetzt - zeit) })), buch: this.#buch.map((b) => ({ ...b })), name: this.#name.stand(),
    };
    for (const p of s.leute) for (const k of ['m', 'g', 'w', 'x']) if (p[k] && !Object.keys(p[k]).length) delete p[k];
    // Der Spielstand hat eine Obergrenze: Unwichtiges zuerst weglassen.
    let laenge = JSON.stringify(s).length;
    for (const [l, mindestens] of [[s.name.bande, 20], [s.buch, 8], [s.vorfaelle, 4], [s.name.momente, 15], [s.name.bande, 0], [s.vorfaelle, 0]]) while (laenge > 11800 && l.length > mindestens) laenge -= JSON.stringify(l === s.name.bande ? l.pop() : l.shift()).length + 1;
    return s;
  }
}
