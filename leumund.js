// Bande zwischen den eigenen Leuten, dein Name in der Stadt, wichtige Erinnerungen. Gehört zu kreise.js und wird nur von dort benutzt.
import { NAMEN } from './geschichten.js';
import { wuerfel } from './bank.js';
import { abstand, ganz, istObjekt, klemme, lebt, rund, text as saubererText, wert, zahl } from './regeln-werte.js';

export const ERINNERUNGEN = 40;
const PAARE = 60, STANDARD = { furcht: 5, fairness: 30, wort: 40 };
const WO = { hafen: 'am Hafen', altstadt: 'in der Altstadt', markt: 'im Marktviertel', villen: 'auf dem Villenhügel', industrie: 'im Industrieviertel', strand: 'am Strand', siedlung: 'in der Siedlung', zentrum: 'im Zentrum', umland: 'im Umland' };

// Was man tut, prägt den Namen: [Furcht, Fairness, Wort]
const TATEN = {
  drohen: [4, -1, 0], gewalt: [3, -2, 0], tot: [7, -5, 0], unbeteiligte: [6, -10, 0], zahltag: [0, 1.2, 1], saeumig: [0, -5, -6], hilfe: [-1, 5, 1], gehalten: [0, 1, 7], gebrochen: [0, -4, -14],
  beschuldigt: [2, -4, 0], verziehen: [-4, 5, 0], familie: [0, 6, 4], freigekauft: [0, 3, 3], weggeschickt: [1, -1.5, 0], betrogen: [1, -6, -10],
};

const GEREDE = {
  gefuerchtet: ['Wenn der Name fällt, wird das Radio leiser gedreht.', 'Man wechselt die Straßenseite, aber höflich.', 'Keiner sagt etwas Schlechtes. Keiner sagt überhaupt etwas.', 'Schulden zahlt man dort lieber gestern als morgen.'],
  gerecht: ['Zahlt pünktlich, sagt man. Das ist hier schon ein Orden.', 'Die alte Señora vom Markt grüßt zuerst.', 'Wer dort arbeitet, bleibt. Das fällt auf.', 'Hat jemandem die Miete bezahlt und nicht darüber geredet. Alle anderen reden darüber.'],
  verlaesslich: ['Ein Handschlag reicht dort, heißt es.', 'Was versprochen ist, kommt. Manchmal sogar früher.', 'Mit dem Namen kann man Geschäfte machen.', 'Die Banken hätten gern solche Kunden.'],
  beides: ['Hart, aber gerecht, heißt es. Beides macht den Leuten Sorgen.', 'Man hat Angst und ist trotzdem gern dabei. Schwer zu erklären.'],
  wortlos: ['Versprechen von dort nimmt man am besten schriftlich. Und dann verbrennt man sie.', 'Zählt nach, wenn ihr dort die Hand gegeben habt.', 'Morgen, heißt es dort immer. Seit Wochen.'],
  geizig: ['Zahlt schlecht und vergisst Namen.', 'Dort arbeitet nur, wer nichts anderes findet.', 'Der Kaffee ist dünn und der Lohn auch, sagen sie.'],
  unbekannt: ['Der Name sagt den meisten nichts. Noch nicht.', 'Wer? Ach so. Nein, nie gehört.', 'Irgendwas mit Gemüse, glaubt einer. Ein anderer sagt Autos.'],
};

/** Ein Satz aus dem Gerede. Auch für Mitspieler, deren Werte über das Netz kommen. */
export function gerede(leumund, saat = '') {
  const l = istObjekt(leumund) ? leumund : {}, f = zahl(l.furcht, 0, 100, 5), g = zahl(l.fairness, 0, 100, 30), w = zahl(l.wort, 0, 100, 40);
  const art = f > 45 && g > 50 ? 'beides' : f > 45 && f >= g ? 'gefuerchtet' : w < 20 ? 'wortlos' : g < 14 ? 'geizig' : g > 50 && g >= w - 5 ? 'gerecht' : w > 58 ? 'verlaesslich' : 'unbekannt';
  return GEREDE[art][Math.floor(wuerfel(`${saat}|gerede|${art}`) * GEREDE[art].length)];
}

// gewicht: Was wichtiger ist, wird später vergessen. damals ist ein Nebensatz: „… damals, als alles aufflog“.
const MOMENTE = {
  zeuge: { gewicht: 2, damals: (e) => `als ${e.wo} geschossen wurde` },
  entlassen: { gewicht: 2, damals: () => 'als du ohne ein Wort die Tür zugemacht hast' },
  betrogen: { gewicht: 3, damals: () => 'als du nicht gezahlt hast' },
  geholfen: { gewicht: 3, damals: (e) => `als ${e.wo} sonst niemand geholfen hat` },
  verraten: { gewicht: 4, damals: () => 'als alles aufflog' },
  umgekommen: { gewicht: 5, familie: true, damals: (e) => `als ${e.name} nicht zurückkam` },
  brand: { gewicht: 3, damals: (e) => `als ${e.wo} das Haus brannte` },
  versprechen: { gewicht: 3, damals: () => 'als du dein Wort gegeben hast' },
};

export class Leumund {
  constructor(imperium, geheim, stand = null) {
    this.imperium = imperium;
    this.geheim = geheim;
    const s = istObjekt(stand) ? stand : {};
    this.name = Object.fromEntries(Object.entries(STANDARD).map(([k, v]) => [k, zahl(s.name?.[k], 0, 100, v)]));
    this.bande = new Map();
    for (const b of Array.isArray(s.bande) ? s.bande.slice(0, PAARE) : []) if (Array.isArray(b) && typeof b[0] === 'string' && b[0].length <= 82 && b[0].split('|').length === 2) this.bande.set(b[0], zahl(b[1], -100, 100, 0));
    this.partner = new Map();
    for (const p of Array.isArray(s.partner) ? s.partner.slice(0, 20) : []) if (Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === 'string' && x.length <= 40)) { this.partner.set(p[0], p[1]); this.partner.set(p[1], p[0]); }
    this.momente = [];
    this.nummer = 0;
    for (const m of Array.isArray(s.momente) ? s.momente.slice(-ERINNERUNGEN) : []) {
      if (!Array.isArray(m) || typeof m[0] !== 'string' || !Object.hasOwn(MOMENTE, m[0])) continue;
      this.momente.push({ id: `e${++this.nummer}`, art: m[0], figur: typeof m[1] === 'string' ? m[1].slice(0, 40) : '', name: saubererText(m[2], 24) || 'Jemand', viertel: wert(WO, m[3]) ? m[3] : '', tag: ganz(m[4], 0, 1e6), benutzt: m[5] === 1 });
    }
  }

  // --- Dein Name ---

  tat(art, mal = 1) {
    const t = wert(TATEN, art), n = this.name;
    if (!t) return;
    mal = zahl(mal, 0, 5, 1);
    // Furcht und Fairness stehen sich im Weg, und nach oben wird es zäher.
    const plus = (k, d, bremse = 0) => { n[k] = rund(klemme(n[k] + d * mal * (d > 0 ? (1 - n[k] / 110) * (1 - bremse / 140) : n[k] / 100 + 0.35), 0, 100), 2); };
    plus('furcht', t[0], n.fairness * 0.6); plus('fairness', t[1], n.furcht); plus('wort', t[2]);
  }

  /** Kleine Faktoren um 1 für die anderen Regeln. */
  get wirkung() {
    const { furcht: f, fairness: g, wort: w } = this.name;
    return {
      eintreiben: rund(1 + f * 0.004, 3),                 // Schulden und Kasse kommen schneller
      zeugen: rund(1 + f * 0.005 - g * 0.002, 3),         // Chance, dass Fremde mit der Polizei reden
      warnungen: rund(0.8 + g * 0.007, 3),                // Bewohner und eigene Leute warnen öfter
      bewerber: rund(0.94 + g * 0.002, 3),                // Werte neuer Leute
      forderung: rund(0.97 + g * 0.0012 - f * 0.0008, 3), // Lohnforderungen: Gutmütige werden ausgenutzt
      preis: rund(1.04 - w * 0.001, 3),                   // Einkauf, Geschäfte
      buendnis: rund(0.8 + w * 0.005, 3),                 // Banden glauben deinem Angebot
    };
  }

  // --- Bande ---

  #key(a, b) { return a < b ? `${a}|${b}` : `${b}|${a}`; }
  #w(a, b, n) { return wuerfel(`${this.geheim}|${this.#key(a, b)}|${n}`); }
  band(a, b) { return a === b ? 0 : Math.round(this.bande.get(this.#key(a, b)) ?? 0); }
  verhaeltnis(a, b) {
    if (b !== undefined && this.partner.get(a) === b) return 'paar';
    const n = this.band(a, b);
    return n >= 45 ? 'freunde' : n <= -40 ? 'rivalen' : null;
  }
  verbundene(id) {
    const aus = [];
    for (const key of this.bande.keys()) {
      const [a, b] = key.split('|'), x = a === id ? b : b === id ? a : null, v = x && this.verhaeltnis(id, x);
      if (v) aus.push({ id: x, verhaeltnis: v, wert: this.band(id, x) });
    }
    return aus.sort((a, b) => Math.abs(b.wert) - Math.abs(a.wert));
  }

  bandPlus(a, b, n) {
    if (!a || !b || a === b) return;
    const key = this.#key(a, b);
    this.bande.set(key, Math.round(klemme((this.bande.get(key) ?? 0) + n, -100, 100) * 10) / 10);
    if (this.bande.size <= PAARE) return;
    let schwach = null;
    for (const [k, v] of this.bande) if (k !== key && (!schwach || Math.abs(v) < Math.abs(schwach[1]))) schwach = [k, v];
    this.bande.delete(schwach[0]);
  }

  /** Einmal je Spielstunde: Nur wer wirklich zusammen arbeitet, lernt sich kennen. */
  zusammenSein(leute, streit) {
    const gruppen = new Map(), dazu = (key, f) => { const g = gruppen.get(key); if (g) g.push(f); else gruppen.set(key, [f]); };
    for (const f of leute) {
      const a = f.auftrag;
      if (!lebt(f) || !a) continue;
      if (a.typ === 'mitfahren') dazu(`f:${a.fahrzeug}`, f);
      else if (a.typ === 'folgen') dazu('ich', f);
      else if (a.viertel) dazu(`v:${a.viertel}`, f);
      else if (a.typ === 'bewachen' && a.figur) { const g = leute.find((x) => x.id === a.figur); if (g) this.#begegnen(f, g, streit); }
      else if (a.typ === 'liste') { const g = leute.find((x) => x.id === a.schritte?.[a.i ?? 0]?.ziel?.figur); if (g && abstand(f, g) < 200) this.#begegnen(f, g, streit); }
    }
    for (const g of gruppen.values()) for (let i = 1; i < g.length && i < 8; i++) this.#begegnen(g[i - 1], g[i], streit);
  }

  #begegnen(a, b, streit) {
    const beide = (m) => (a.merkmale?.includes(m) ? 1 : 0) + (b.merkmale?.includes(m) ? 1 : 0);
    const chemie = (this.#w(a.id, b.id, 'chemie') * 2 - 0.85) * 85 + beide('treu') * 12 - beide('gierig') * 12 - beide('verraeter') * 8;
    // Gleiche Arbeit, sehr verschiedener Lohn: Das spricht sich herum.
    const la = zahl(a.lohn, 0, 1e6, 0), lb = zahl(b.lohn, 0, 1e6, 0), neid = a.art === b.art && Math.max(la, lb) > 1.6 * Math.max(5, Math.min(la, lb)) ? 30 : 0, v = this.band(a.id, b.id);
    this.bandPlus(a.id, b.id, (klemme(chemie - neid, -100, 100) - v) * 0.02);
    if (v <= -40) streit?.(a, b);
  }

  /** Arbeiten zwei gut zusammen? Faktor 0,88 bis 1,12. */
  zusammenarbeit(a, b) { return rund(1 + this.band(a, b) * 0.0012, 3); }

  satz(id, nameVon) {
    const v = this.verbundene(id), nah = v.find((x) => x.verhaeltnis === 'paar') ?? v[0], name = nah && nameVon(nah.id);
    if (!name) return '';
    return nah.verhaeltnis === 'paar' ? `ist mit ${name} zusammen` : nah.verhaeltnis === 'freunde' ? `arbeitet gern mit ${name}` : `geht ${name} aus dem Weg`;
  }

  /** Neuer Tag: Der Name verblasst langsam, aus manchen Freunden wird ein Paar. */
  neuerTag(da) {
    for (const k of Object.keys(STANDARD)) this.name[k] = rund(this.name[k] + (STANDARD[k] - this.name[k]) * 0.025, 2);
    for (const [key, v] of [...this.bande]) {
      const [a, b] = key.split('|');
      if (!da(a) || !da(b) || Math.abs(v) < 2) { this.bande.delete(key); continue; }
      this.bande.set(key, Math.round(v * 97) / 100);
      if (v > 62 && !this.partner.has(a) && !this.partner.has(b) && this.#w(a, b, 'paar') < 0.3) { this.partner.set(a, b); this.partner.set(b, a); }
      if (v < 25 && this.partner.get(a) === b) this.trennen(a);
    }
    for (const a of [...this.partner.keys()]) if (!da(a)) this.trennen(a);
  }
  trennen(a) { const b = this.partner.get(a); this.partner.delete(a); if (b !== undefined) this.partner.delete(b); }
  umbenennen(alt, neu) {
    for (const [key, v] of [...this.bande]) { const t = key.split('|'); if (t.includes(alt)) { this.bande.delete(key); this.bande.set(this.#key(...t.map((x) => (x === alt ? neu : x))), v); } }
    const p = this.partner.get(alt);
    if (p !== undefined) { this.partner.delete(alt); this.partner.set(neu, p); this.partner.set(p, neu); }
  }

  // --- Gedächtnis ---

  erinnern(art, daten, tag) {
    const d = istObjekt(daten) ? daten : {};
    if (!wert(MOMENTE, art)) return false;
    const figur = typeof d.figur === 'string' ? d.figur.slice(0, 40) : '', name = saubererText(d.name, 24) || saubererText(this.imperium.figuren?.get?.(figur)?.name, 24) || 'Jemand', viertel = wert(WO, d.viertel) ? d.viertel : '';
    if (figur && this.momente.some((m) => m.art === art && m.figur === figur && tag - m.tag < 2)) return false;
    this.momente.push({ id: `e${++this.nummer}`, art, figur, name, viertel, tag, benutzt: false });
    if (this.momente.length > ERINNERUNGEN) {
      const last = (m) => (m.benutzt ? 1000 : 0) + (tag - m.tag) - MOMENTE[m.art].gewicht * 6;
      this.momente.splice(this.momente.reduce((k, m, i) => (last(m) > last(this.momente[k]) ? i : k), 0), 1);
    }
    return true;
  }

  /** Reine Abfrage, ändert nichts. Bei `umgekommen` ist `person` jemand aus der Familie. */
  erinnerungFuer(bedingung, tag) {
    const b = istObjekt(bedingung) ? bedingung : {}, nach = zahl(b.nachTagen, 0, 1e6, 2);
    const m = this.momente.find((x) => !x.benutzt && (b.art === undefined || (Array.isArray(b.art) ? b.art.includes(x.art) : x.art === b.art)) && tag - x.tag >= nach && (!b.viertel || x.viertel === b.viertel));
    if (!m) return null;
    const { familie, damals } = MOMENTE[m.art];
    const person = familie ? NAMEN.vor[Math.floor(wuerfel(`${this.geheim}|${m.figur}|${m.name}|familie`) * NAMEN.vor.length)] : m.name;
    return { id: m.id, art: m.art, person, damals: damals({ name: m.name, wo: WO[m.viertel] ?? 'damals' }), figur: m.figur, viertel: m.viertel, vorTagen: tag - m.tag };
  }

  erinnerungNutzen(id) { const m = this.momente.find((x) => x.id === id); if (m) m.benutzt = true; return Boolean(m); }

  stand() {
    return {
      name: this.name, partner: [...this.partner].filter(([a, b]) => a < b),
      bande: [...this.bande].filter(([, v]) => Math.abs(v) >= 8).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 45).map(([k, v]) => [k, Math.round(v)]),
      momente: this.momente.map((m) => [m.art, m.figur, m.name, m.viertel, m.tag, m.benutzt ? 1 : 0]),
    };
  }
}
