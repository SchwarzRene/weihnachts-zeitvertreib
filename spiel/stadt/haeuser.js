// Häuser: das eigene Zuhause, gekaufte Häuser, Umzug und welche Adresse Polizei und Räuber kennen.
// liste (imperium.haeuser): Haustür-Id -> { besitzer: 'ich'|Name, name, zuhause, nutzung, stufe, ware, geld, preis, seit, gemietet?, gekuendigt? }
import { heimDazu } from '../handel/hallen.js';
import { KARTEN } from './welt.js';
import { LAGE, TAG, VERSTECK, abstand, dollar, ganz, istObjekt, lebt, nah, rund, zahl } from '../regeln/werte.js';
import { freierPunkt, imWagen, viertelDaten } from '../regeln/figuren.js';
import { auftragSetzen } from '../regeln/handlungen.js';
import { davon, istSorte, mischung, passen, sortenLaden, umladen, nehmen } from '../handel/waren.js';

const ja = (text = '', mehr) => ({ ok: true, text, ...mehr });
const nein = (text, mehr) => ({ ok: false, text, ...mehr });
const STADT = KARTEN.stadt, TUEREN = new Map(STADT.tueren.map((t) => [t.id, t])), WOHNUNGEN = STADT.zuhause, BEI_TUER = new Map(WOHNUNGEN.map((z) => [z.tuer, z]));
export const KLASSEN = {
  huette: { name: 'Hütte', preis: 4000, stufe: 0, leute: 2, ware: 40, geld: 4000, miete: 0.02 },
  haus: { name: 'Haus', preis: 14000, stufe: 1, leute: 3, ware: 80, geld: 12000, miete: 0.02 },
  stadthaus: { name: 'Stadthaus', preis: 45000, stufe: 2, leute: 5, ware: 130, geld: 40000, miete: 0.018 },
  villa: { name: 'Villa', preis: 180000, stufe: 3, leute: 6, ware: 200, geld: 150000, miete: 0.015 },
};
export const NUTZUNG = { vermieten: 'Vermieten', leute: 'Leute unterbringen', versteck: 'Ware und Geld lagern', unterschlupf: 'Unterschlupf' };
const BAR_BIS = 25000, AUFSCHLAG = 1.15, NACHLASS = 0.9, HOECHSTENS = 12, STREIT = 60000;
const MUTTER = ['„Es zieht“, sagt deine Mutter. „Aber es ist unseres.“', '„Ein Garten“, sagt deine Mutter und sieht dich lange an.', '„So viele Treppen“, sagt deine Mutter. Sie lächelt trotzdem.', '„Wer putzt das alles?“, fragt deine Mutter. Nach dem Geld fragt sie nicht.'];
const klasse = (id) => KLASSEN[TUEREN.get(id)?.klasse] ?? KLASSEN.haus;
const streu = (t) => [...t].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

export class Haeuser {
  constructor(imperium, g, wohnung) {
    this.imp = imperium;
    this.liste = new Map();
    this.fest = istObjekt(g);         // steht die Wohnung fest, oder wird noch auf den gemeinsamen Stand gewartet?
    this.start = imperium.zeit;
    this.adresseAb = 0;
    if (this.fest) this.#laden(g);
    if (!this.wohnt) this.#beziehen(WOHNUNGEN.find((z) => z.id === wohnung) ?? this.#waehlen());
    if (!this.meine(this.adresse) && !TUEREN.has(this.adresse)) this.adresse = this.wohnt;
    if (this.falscheTuer) this.adresseAb = imperium.zeit + zahl(g?.adresseAb, 0, TAG * 5, TAG * 2);
  }

  #laden(g) {
    for (const z of (Array.isArray(g.liste) ? g.liste : []).filter(istObjekt).slice(0, HOECHSTENS + 3)) {
      const t = TUEREN.get(z.id), gemietet = z.gemietet === true && BEI_TUER.has(z.id);
      if (!t || (!t.kaeuflich && !gemietet) || this.liste.has(z.id)) continue;
      const jetzt = this.imp.jetzt();
      this.liste.set(z.id, this.#eintrag(z.id, {
        nutzung: typeof z.nutzung === 'string' && Object.hasOwn(NUTZUNG, z.nutzung) ? z.nutzung : null, stufe: ganz(z.stufe, 0, VERSTECK.length - 1, klasse(z.id).stufe), ware: ganz(z.ware, 0, 1e6, 0), geld: zahl(z.geld, 0, 1e9, 0),
        seit: zahl(z.seit, 0, jetzt, jetzt), ...(gemietet && { gemietet: true }), ...(gemietet && z.gekuendigt === true && { gekuendigt: true }),
      }));
      sortenLaden(this.liste.get(z.id), z.sorten);
    }
    if (typeof g.wohnt === 'string' && this.liste.has(g.wohnt)) this.#einziehen(g.wohnt);
    this.adresse = g.adresse;
  }

  #eintrag(id, mehr) { return { besitzer: 'ich', name: 'Dein Haus', zuhause: false, nutzung: null, stufe: klasse(id).stufe, ware: 0, geld: 0, preis: this.preis(id), seit: this.imp.jetzt(), ...mehr }; }
  meine(id) { const h = typeof id === 'string' ? this.liste.get(id) : null; return h?.besitzer === 'ich' ? h : null; }
  eigene() { return [...this.liste].filter(([, h]) => h.besitzer === 'ich'); }

  // --- Das Zuhause ---

  #einziehen(id) {
    const h = this.liste.get(id), z = (h.gemietet && BEI_TUER.get(id)) || TUEREN.get(id);
    this.wohnt = id;
    Object.assign(h, { zuhause: true, nutzung: null, name: 'Dein Zuhause' });
    delete h.gekuendigt;
    this.heim = { id: 'versteck', tuer: id, karte: 'stadt', name: 'Zuhause', x: z.x, y: z.y, viertel: z.viertel, bild: z.bild, parkplatz: z.parkplatz };
  }

  #beziehen(z) {
    this.liste.set(z.tuer, this.#eintrag(z.tuer, { gemietet: true, stufe: 0 }));
    this.#einziehen(z.tuer);
    this.adresse = z.tuer;
  }

  /** Eine freie Wohnung, möglichst weit weg von allen anderen; ohne andere entscheidet der Name. */
  #waehlen() {
    const frei = WOHNUNGEN.filter((z) => { const h = this.liste.get(z.tuer); return !h || h.besitzer === 'ich'; }), andere = this.#andere(), wahl = frei.length ? frei : WOHNUNGEN;
    if (!andere.length) return wahl[streu(`${this.imp.saat}|${this.imp.name}`) % wahl.length];
    const luft = (z) => Math.min(...andere.map((p) => abstand(p, z)));
    return wahl.reduce((a, b) => (luft(b) > luft(a) ? b : a));
  }
  #andere() { return [...this.liste].filter(([, h]) => h.besitzer !== 'ich' && h.zuhause).map(([id]) => TUEREN.get(id)); }

  /** Neue Spieler warten kurz auf den gemeinsamen Stand, bevor sie sich eintragen. */
  sekunde() {
    const { imp } = this;
    if (!this.fest && imp.zeit - this.start >= 2) {
      this.fest = true;
      if (this.#andere().some((p) => abstand(p, this.heim) < 4000)) this.#ausweichen();
      this.ruecktAb = imp.zeit + 1; this.ruecktBis = imp.zeit + 6;
    }
    // Wer gleichzeitig angefangen hat, zieht noch einmal um, wenn der andere im Alphabet vorn steht.
    if (imp.zeit < this.ruecktBis && imp.zeit >= this.ruecktAb) {
      this.ruecktAb = imp.zeit + 1.5;
      if (this.#nachbarn(4000).some((h) => h.name < imp.name)) this.#ausweichen();
    }
    if (this.fest && !this.gemeldet) for (const [id] of this.eigene()) this.#melden(id);
    for (const [id, h] of this.eigene()) if (h.gekuendigt && h.ware < 1 && h.geld < 1) { this.liste.delete(id); imp.teilen(`haus:${id}`, null); }
    if (this.falscheTuer && this.adresseAb && imp.zeit > this.adresseAb) this.verraten();
  }

  #nachbarn(weite) { return [...this.liste].filter(([id, h]) => h.zuhause && h.besitzer !== 'ich' && abstand(TUEREN.get(id), this.heim) < weite).map(([, h]) => h); }
  #ausweichen() {
    const { imp } = this, alt = this.wohnt, z = this.#waehlen(), { x, y } = this.heim;
    if (z.tuer === alt) return;
    if (this.meine(alt)) { this.liste.delete(alt); if (this.gemeldet) imp.teilen(`haus:${alt}`, null); this.gemeldet = false; }
    this.#beziehen(z);
    imp.umgesiedelt?.({ x, y });
  }

  #melden(id) {
    const h = this.meine(id);
    this.gemeldet = true;
    if (h) this.imp.teilen(`haus:${id}`, { besitzer: this.imp.name, zuhause: h.zuhause, seit: Math.round(h.seit), ...(h.gemietet && { gemietet: true }) });
  }

  /** true, wenn der Eintrag ein Haus betrifft. Der frühere Eintrag gewinnt, aber nur, solange meiner frisch ist. */
  gebietRein(key, wert, name) {
    if (!key.startsWith('haus:')) return false;
    const id = key.slice(5), t = TUEREN.get(id), da = this.liste.get(id), meins = da?.besitzer === 'ich';
    if (!t || (!t.kaeuflich && !BEI_TUER.has(id))) return true;
    if (!istObjekt(wert)) { if (!meins) this.liste.delete(id); else if (this.fest) this.#melden(id); return true; }
    if (!name) return true;
    const jetzt = this.imp.jetzt(), seit = zahl(wert.seit, 0, jetzt + 5000, jetzt);
    if (name === this.imp.name) {
      // Unter meinem Namen eingetragen: Wer ohne Spielstand kommt, kehrt in seine alte Wohnung zurück.
      if (meins) return true;
      if (this.fest) this.imp.teilen(key, null);
      else if (wert.zuhause === true && BEI_TUER.has(id)) { const { x, y } = this.heim; this.liste.delete(this.wohnt); this.#beziehen(BEI_TUER.get(id)); this.imp.umgesiedelt?.({ x, y }); }
      return true;
    }
    if (meins && this.fest) {
      const eher = seit < da.seit || (seit === da.seit && name < this.imp.name);
      if (!eher || jetzt - da.seit > STREIT) { this.#melden(id); return true; }
    }
    const fremde = [...this.liste].filter(([, h]) => h.besitzer === name);
    if ((!da || meins) && fremde.length >= HOECHSTENS + 2) return true;
    if (wert.zuhause === true) for (const [, h] of fremde) h.zuhause = false;
    this.liste.set(id, { besitzer: name, name, zuhause: wert.zuhause === true, seit, preis: this.preis(id), ...(wert.zuhause === true && { satz: `Zuhause von ${name}` }) });
    if (meins) this.#verloren(id, da);
    return true;
  }

  #verloren(id, h) {
    const { imp } = this;
    if (!h.gemietet) { imp.gutschreiben(h.bezahlt ?? h.preis, 'bank'); imp.melden('Jemand war beim Hauskauf schneller. Dein Geld ist zurück.', 'info'); }
    heimDazu(imp, nehmen(h, h.ware)); imp.konto.lagerGeld = rund(imp.konto.lagerGeld + h.geld, 2);
    if (id !== this.wohnt) return;
    this.#ausweichen();
    if (this.fest) this.#melden(this.wohnt);
  }

  // --- Preise und Wirkung ---

  /** Teurer in guten Gegenden, billiger, wo es unruhig ist. */
  preis(id) {
    const v = TUEREN.get(id)?.viertel;
    return Math.round((klasse(id).preis * (LAGE[viertelDaten(v)?.wohlstand] ?? 1) * (0.9 + (streu(id) % 21) / 100) * (1 - zahl(this.imp.hitze?.get(v), 0, 100, 0) / 250)) / 100) * 100;
  }
  frei(id) { const h = this.liste.get(id), k = klasse(id); return { ware: k.ware - h.ware, geld: k.geld - h.geld }; }
  /** Wie viele Pakete einer Sorte oder Mischung noch hineingehen. */
  passt(id, was) { return passen(this.liste.get(id), klasse(id).ware, was); }
  #mit(nutzung) { return this.eigene().filter(([, h]) => h.nutzung === nutzung); }
  get betten() { return this.#mit('leute').reduce((n, [id]) => n + klasse(id).leute, 0); }
  get wert() { return this.eigene().reduce((n, [, h]) => n + (h.gemietet ? 0 : h.preis) + h.geld, 0); }
  /** Wo man aufwacht: zu Hause oder in einem Unterschlupf, der näher ist. */
  zuflucht(von) { return [this.heim, ...this.#mit('unterschlupf').map(([id]) => TUEREN.get(id))].reduce((a, b) => (abstand(b, von) < abstand(a, von) ? b : a)); }
  get untergetaucht() { const { ich } = this.imp; return ich.karte === 'stadt' && this.#mit('unterschlupf').some(([id]) => abstand(TUEREN.get(id), ich) < 140); }

  neuerTag() {
    const { imp } = this;
    let miete = 0;
    for (const [id, h] of this.liste) {
      h.preis = this.preis(id);
      if (h.besitzer === 'ich' && h.nutzung === 'vermieten') miete += h.preis * klasse(id).miete;
    }
    miete = Math.round(miete);
    if (miete) { imp.gutschreiben(miete, 'bank'); imp.sauberHeute += miete; imp.melden(`Miete: ${dollar(miete)}.`, 'gut'); }
  }

  // --- Wer die Adresse kennt ---

  /** Jemand hat geredet: Ab jetzt stehen sie vor der richtigen Tür. */
  verraten() { this.adresse = this.wohnt; this.adresseAb = 0; }
  get falscheTuer() { return this.adresse !== this.wohnt; }
  get adresspunkt() { return this.falscheTuer ? { ...TUEREN.get(this.adresse), karte: 'stadt' } : this.heim; }
  /** Was hinter der bekannten Tür liegt, obwohl dort niemand mehr wohnt. */
  get dahinter() { return this.falscheTuer ? this.meine(this.adresse) : null; }
  /** Vor der falschen Tür fragt man die Nachbarn, danach dauert es noch etwa einen Tag. */
  nachgefragt() { this.adresseAb = Math.min(this.adresseAb || Infinity, this.imp.zeit + TAG * (0.7 + this.imp.zufall())); }

  // --- Befehle ---

  #da(id) { const t = TUEREN.get(id); return Boolean(t) && nah(this.imp.ich, { ...t, karte: 'stadt' }, 140); }
  /** Bliebe für alle ein Bett, wenn `n` Betten wegfallen? */
  #eng(n) { return this.imp.listen.eigene.length > this.imp.maxLeute - n; }

  kaufen(d, test) {
    const t = typeof d.haus === 'string' ? TUEREN.get(d.haus) : null, { imp } = this, h = this.liste.get(d.haus);
    if (!t?.kaeuflich) return nein('Dieses Haus steht nicht zum Verkauf.');
    if (h) return nein(h.besitzer === 'ich' ? 'Das gehört dir schon.' : 'Das Haus ist nicht mehr zu haben.');
    if (this.eigene().length >= HOECHSTENS) return nein('Noch mehr Häuser fallen auf.');
    const bar = d.zahlart === 'bar', wert = this.preis(d.haus), preis = bar ? Math.round(wert * AUFSCHLAG) : wert, mehr = { preis, zahlart: bar ? 'bar' : 'bank' };
    if (bar && wert > BAR_BIS) return nein('So viel Bargeld nimmt hier niemand. Das geht nur über die Bank.', mehr);
    if (!this.#da(d.haus)) return nein('Geh hin, um es zu kaufen.', mehr);
    if ((bar ? imp.konto.geld : imp.konto.bank) < preis) return nein(`Kostet ${dollar(preis)} ${bar ? 'bar' : 'von der Bank'}.`, mehr);
    if (test) return ja('', mehr);
    if (!imp.zahlen(preis, mehr.zahlart)) return nein('Das Geld reicht nicht.', mehr);
    if (bar && preis > 5000) imp.fahndungPlus(2, 'Haus bar bezahlt');
    this.liste.set(d.haus, this.#eintrag(d.haus, { bezahlt: preis }));
    this.#melden(d.haus);
    return ja(`Gekauft: ${klasse(d.haus).name}, ${viertelDaten(t.viertel)?.name ?? 'Umland'}. Der Schlüssel klemmt ein bisschen.`);
  }

  verkaufen(d, test) {
    const h = this.meine(d.haus), preis = h && Math.round(this.preis(d.haus) * NACHLASS);
    if (!h || h.gemietet) return nein('Das gehört dir nicht.');
    if (h.zuhause) return nein('Hier wohnt deine Familie. Zieh erst um.');
    if (h.ware >= 1 || h.geld >= 1) return nein('Erst ausräumen, was dort liegt.');
    if (h.nutzung === 'leute' && this.#eng(klasse(d.haus).leute)) return nein('Dort schlafen noch Leute von dir.');
    if (test) return ja();
    this.liste.delete(d.haus);
    this.imp.teilen(`haus:${d.haus}`, null);
    this.imp.gutschreiben(preis, 'bank');
    return ja(`Verkauft für ${dollar(preis)}.`);
  }

  nutzen(d, test) {
    const h = this.meine(d.haus);
    if (!h || h.gemietet) return nein('Das gehört dir nicht.');
    if (h.zuhause) return nein('Hier wohnst du.');
    if (typeof d.nutzung !== 'string' || !Object.hasOwn(NUTZUNG, d.nutzung)) return nein('Das geht hier nicht.');
    if (h.nutzung === d.nutzung) return nein('So ist es schon.');
    if (h.ware >= 1 || h.geld >= 1) { if (d.nutzung !== 'versteck') return nein('Erst ausräumen, was dort liegt.'); }
    if (h.nutzung === 'leute' && this.#eng(klasse(d.haus).leute)) return nein('Dort schlafen noch Leute von dir.');
    if (test) return ja();
    h.nutzung = d.nutzung;
    return ja({ vermieten: 'Die ersten Mieter stellen schon Blumen raus.', leute: `Platz für ${klasse(d.haus).leute} Leute mehr.`, versteck: 'Niemand fragt, was in den Kisten ist.', unterschlupf: 'Ein Bett, ein Radio, dicke Vorhänge.' }[d.nutzung]);
  }

  /** Ware und Geld in ein Haus legen (positiv) oder mitnehmen (negativ). */
  lagern(d, test) {
    const h = this.meine(d.haus), { konto, maxWare } = this.imp, k = klasse(d.haus);
    if (!h || h.zuhause) return nein('Hier lagert nichts von dir.');
    if (!this.#da(d.haus)) return nein('Dafür musst du hingehen.');
    const grenze = (n, tasche, frei, da) => { n = Math.trunc(zahl(n, -1e9, 1e9, 0)); return n > 0 ? Math.max(0, Math.min(n, Math.floor(tasche), h.nutzung === 'versteck' ? Math.floor(frei) : 0)) : -Math.max(0, Math.min(-n, Math.floor(da))); };
    const sorte = istSorte(d.sorte) ? d.sorte : null, ware = grenze(d.ware, davon(konto, sorte), this.passt(d.haus, sorte ?? mischung(konto)), Math.min(davon(h, sorte), passen(konto, maxWare, sorte ?? mischung(h)))), geld = grenze(d.geld, konto.geld, k.geld - h.geld, h.geld);
    if (!ware && !geld) return nein(d.ware > 0 || d.geld > 0 ? 'Mehr passt hier nicht rein.' : 'Nichts, was du mitnehmen kannst.');
    if (test) return ja();
    if (ware > 0) umladen(konto, h, ware, { sorte }); else umladen(h, konto, -ware, { sorte });
    konto.geld = rund(konto.geld - geld, 2); h.geld = rund(h.geld + geld, 2);
    return ja([geld && dollar(Math.abs(geld)), ware && `${Math.abs(ware)} Pakete`].filter(Boolean).join(' und ') + (ware > 0 || geld > 0 ? ' eingelagert.' : ' mitgenommen.'));
  }

  umziehen(d, test) {
    const { imp, heim } = this, { konto } = imp, h = this.meine(d.haus), altId = this.wohnt, alt = this.liste.get(altId);
    if (!h || h.gemietet) return nein('Das gehört dir nicht.');
    if (h.zuhause) return nein('Hier wohnst du schon.');
    if (this.#eng((h.nutzung === 'leute' ? klasse(d.haus).leute : 0) + VERSTECK[imp.versteck].leute - VERSTECK[h.stufe].leute)) return nein('Für alle deine Leute wäre dort nicht genug Platz.');
    if (imp.razzia?.ziel === 'versteck' && imp.razzia.bis) return nein('Nicht, während die Polizei unterwegs ist.');
    const art = ['selbst', 'leute'].includes(d.mitnahme) ? d.mitnahme : 'bleibt', auto = art === 'selbst' ? this.#auto(heim) : null, traeger = art === 'leute' ? this.#traeger(heim) : [];
    if (art === 'selbst' && !auto) return nein('Dein Auto muss vor der alten Tür stehen, und du daneben.');
    if (art === 'leute' && !traeger.length) return nein('Gerade ist niemand frei, der tragen kann.');
    if (test) return ja();
    // Alles liegt erst einmal am alten Ort, die Kasse zu Hause fängt neu an.
    Object.assign(alt, { zuhause: false, name: 'Dein Haus', stufe: imp.versteck, geld: rund(alt.geld + konto.lagerGeld, 2), nutzung: alt.gemietet ? null : 'versteck', ...(alt.gemietet && { gekuendigt: true }) });
    umladen(konto, alt, Math.floor(konto.lagerWare), { feld: 'lagerWare' });
    const mit = nehmen(h, h.ware); konto.lagerGeld = h.geld;
    h.geld = 0;
    this.#einziehen(d.haus);
    imp.versteck = h.stufe;
    heimDazu(imp, mit);   // was dort lag, liegt jetzt zu Hause, soweit Platz ist
    if (auto) {
      const r = auto.kofferraum, n = Math.min(alt.ware, passen(r, imp.fahren.stauraum(auto), mischung(alt))), geld = Math.floor(alt.geld);
      umladen(alt, r, n); r.geld += geld; alt.geld = 0;
    }
    if (traeger.length) this.#tragen(traeger, altId, alt);
    this.#melden(altId); this.#melden(d.haus);
    if (this.falscheTuer) this.adresseAb = imp.zeit + TAG * (2 + 2 * imp.zufall()); else this.adresseAb = 0;
    const fein = klasse(d.haus).stufe, sauber = imp.sauberVerdient.reduce((a, b) => a + b, 0);
    if (fein >= 2 && sauber < h.preis * 0.05) { imp.fahndungPlus(fein * 4, 'Woher das Geld kommt'); imp.melden('Die neuen Nachbarn fragen, womit man hier so gut verdient.', 'info'); }
    imp.ansehenPlus(fein);
    return ja(`${MUTTER[fein]}${alt.ware >= 1 || alt.geld >= 1 ? ' Am alten Ort liegt noch etwas.' : ''}`);
  }

  #auto(heim) { const { imp } = this; return nah(imp.ich, heim, 260) ? [...imp.fahren.autos.values()].find((a) => a.karte === 'stadt' && abstand(a, heim) < 420) : null; }
  #traeger(heim) { return this.imp.listen.eigene.filter((f) => ['laeufer', 'kaempfer', 'arbeiter'].includes(f.art) && lebt(f) && f.karte === 'stadt' && !imWagen(f) && !f.vorarbeiter).sort((a, b) => abstand(a, heim) - abstand(b, heim)).slice(0, 3); }
  #tragen(leute, haus, alt) {
    const geld = Math.floor(alt.geld / leute.length), ziel = { platz: haus }, neu = { ort: 'versteck' }, schritte = [];
    if (geld) schritte.push({ handlung: 'holen', ziel, was: 'geld', menge: geld });
    for (let i = 0; i < 4 && alt.ware > i * 20 * leute.length; i++) schritte.push({ handlung: 'holen', ziel, was: 'ware', menge: 1000 }, { handlung: 'bringen', ziel: neu, was: 'ware' });
    if (geld) schritte.push({ handlung: 'bringen', ziel: neu, was: 'geld' });
    if (schritte.length) for (const f of leute) auftragSetzen(this.imp, f, { typ: 'liste', schritte: schritte.map((x) => ({ ...x })), wiederholen: false, danach: 'zurueck' });
  }

  moeglich(id) {
    const t = typeof id === 'string' ? TUEREN.get(id) : null, h = this.liste.get(id), l = [], { konto, maxWare } = this.imp;
    if (!t || (h && h.besitzer !== 'ich') || h?.zuhause) return l;
    const dazu = (befehl, daten, text, r) => l.push({ befehl, daten: { haus: id, ...daten }, text, ...(r.preis !== undefined && { preis: r.preis, zahlart: r.zahlart }), ...(!r.ok && { gesperrt: r.text }) });
    if (!h) {
      if (t.kaeuflich) for (const zahlart of this.preis(id) > BAR_BIS ? ['bank'] : ['bank', 'bar']) dazu('hausKaufen', { zahlart }, zahlart === 'bar' ? 'Bar kaufen, ohne viele Fragen' : 'Haus kaufen', this.kaufen({ haus: id, zahlart }, true));
      return l;
    }
    const lagere = (q, text) => dazu('hausLagern', q, text, this.lagern({ haus: id, ...q }, true));
    if (h.nutzung === 'versteck' && (konto.ware >= 1 || konto.geld >= 1)) lagere({ ware: Math.floor(konto.ware), geld: Math.floor(konto.geld) }, 'Alles hier einlagern');
    if (h.ware >= 1 || h.geld >= 1) lagere({ ware: -Math.max(0, Math.min(Math.floor(h.ware), passen(konto, maxWare, mischung(h)))), geld: -Math.floor(h.geld) }, `Mitnehmen (${dollar(Math.floor(h.geld))}, ${Math.floor(h.ware)} Pakete da)`);
    if (h.gemietet) return l;
    for (const [nutzung, name] of Object.entries(NUTZUNG)) if (nutzung !== h.nutzung) dazu('hausNutzen', { nutzung }, name, this.nutzen({ haus: id, nutzung }, true));
    for (const [mitnahme, name] of [['selbst', 'Umziehen, alles ins Auto'], ['leute', 'Umziehen, Leute tragen alles'], ['bleibt', 'Umziehen, alles dort lassen']]) dazu('umziehen', { mitnahme }, name, this.umziehen({ haus: id, mitnahme }, true));
    dazu('hausVerkaufen', {}, `Verkaufen für ${dollar(Math.round(this.preis(id) * NACHLASS))}`, this.verkaufen({ haus: id }, true));
    return l;
  }

  stand() {
    return {
      wohnt: this.wohnt, adresse: this.adresse, adresseAb: Math.max(0, Math.round(this.adresseAb - this.imp.zeit)),
      liste: this.eigene().map(([id, h]) => ({ id, nutzung: h.nutzung, stufe: h.zuhause ? this.imp.versteck : h.stufe, ware: Math.floor(h.ware), ...(h.sorten && { sorten: h.sorten }), geld: rund(h.geld, 2), seit: Math.round(h.seit), ...(h.gemietet && { gemietet: true }), ...(h.gekuendigt && { gekuendigt: true }) })),
    };
  }
}

/** Alte Spielstände stammen aus der kleinen Stadt: Alles darin rückt mit, die eigene Figur beginnt zu Hause. */
export function umrechnen(g) {
  const schiebe = (o, karte, tiefe) => {
    if (tiefe > 12 || typeof o !== 'object' || o === null) return o;
    if (Array.isArray(o)) return o.map((x) => schiebe(x, karte, tiefe + 1));
    const hier = typeof o.karte === 'string' ? o.karte : karte, neu = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, schiebe(v, hier, tiefe + 1)]));
    if (hier === 'stadt' && Number.isFinite(o.x) && Number.isFinite(o.y)) { neu.x = o.x + 2736; neu.y = o.y + 4224; }
    return neu;
  };
  return { ...schiebe(g, 'stadt', 0), ich: { ...(istObjekt(g.ich) ? g.ich : {}), ...(g.ich?.karte === 'stadt' || g.ich?.karte === undefined ? { x: undefined, y: undefined } : {}) } };
}
/** Vor der Haustür, je Name ein wenig versetzt, falls sich zwei ein Haus teilen müssen. */
export const heimPunkt = (h, name = '') => freierPunkt('stadt', h.x + ((streu(name) % 7) - 3) * 24, h.y + 40);
