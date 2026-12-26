// Kassenbuch: was das eigene Geld mehr oder weniger werden lässt, je Spieltag und Art. Ohne DOM.
// Zwei Wege hinein: `buchen(art, betrag, wer)` direkt an der Stelle, wo etwas verdient oder bezahlt wird,
// und `schnitt(art)`, das alles einer Art zuschreibt, was sich seit dem letzten Schnitt sonst noch verändert hat.
// Umräumen (Tasche, Zuhause, Bank, eigene Leute, eigene Häuser) zählt nicht, weil es in der Summe bleibt.
import { istObjekt, rund, zahl } from '../regeln/werte.js';

/** Alle Arten mit ihrem Namen in der Anzeige. */
export const ARTEN = {
  verkauf: 'Selbst verkauft', leute: 'Deine Dealer', wirte: 'Bars und Lokale', filialen: 'Filialen', grosshandel: 'Großhandel', arbeit: 'Arbeit', gebaeude: 'Läden und Gebäude', klub: 'Klub', mieten: 'Vermietete Häuser',
  auftraege: 'Aufträge und Ereignisse', beute: 'Beute und Schutzgeld', ware: 'Ware', transport: 'Transport', lohn: 'Löhne und Prämien', anwerben: 'Leute anwerben', miete: 'Deine Miete', bauen: 'Bauen und Ausbauen', haus: 'Häuser',
  autos: 'Autos', waffen: 'Waffen', schmieren: 'Gefälligkeiten und Auskünfte', felder: 'Felder', waesche: 'Verlust beim Waschen', kasino: 'Kasino', boerse: 'Börse', kredit: 'Bank und Kredite', banden: 'Banden', strafe: 'Strafen und Anwalt',
  raub: 'Geraubt oder beschlagnahmt', spieler: 'Andere Spieler', sonst: 'Sonstiges',
};
const BEFEHLE = {
  verkauf: 'verkaufenAn', wirte: 'beliefern wirtKasse wirtDruck wirtKuendigen', grosshandel: 'stegVerkaufen grosshandel grosshandelAnnehmen grosshandelAblehnen', arbeit: 'trinkgeld arbeiten schichtAbbrechen', klub: 'klubKasse',
  auftraege: 'entscheiden', beute: 'ueberfallen angreifen schiessen drohen einsammeln zugUeberfallen feldUeberfall', ware: 'wareKaufen bootBestellen einkaufen zutatKaufen', waffen: 'waffeKaufen',
  transport: 'flugPlanen zugFahren zugFracht lasterKaufen lademeisterSchmieren reisen unfallAnweisung', lohn: 'lohnZahlen lohn praemie', anwerben: 'anheuern befoerdern mannschaftWerben mannschaftGruenden mannschaftVerlegen', miete: 'mieteZahlen',
  bauen: 'bauen ausbauen reparieren halleBauen stegAusbauen wegAusbauen klubAusbauen versteckAusbauen filiale strasseAusbauen verkaufen', haus: 'hausKaufen hausVerkaufen umziehen',
  autos: 'autoKaufen autoVerkaufen autoReparieren autoAbschleppen abschleppen kanisterKaufen tanken', felder: 'feldKaufen feldPachten feldAbgeben feldAusbauen feldArbeiter feldBestellen feldErnten feldVersorgen dorfHelfen',
  schmieren: 'bestechen polizeiJagd revierSchmieren polizeiSchutz schmieren dienst informant informantBezahlen fragen senderBieten senderMeldung kontrolleSchmieren revierZahlen', waesche: 'waschen', kasino: 'wetten', boerse: 'aktieKaufen aktieVerkaufen kryptoKaufen kryptoVerkaufen',
  kredit: 'automat abheben einzahlen kreditAnnehmen kreditAnfragen kreditTilgen kredithai anteilKaufen anteilVerkaufen anteilAbkaufen firmaRetten', strafe: 'freikaufen anwalt befreien bussgeldZahlen bussgeldSchmieren kontrolleHalten',
  spieler: 'uebergeben',
};
const ZU = new Map(Object.entries(BEFEHLE).flatMap(([art, l]) => l.split(' ').map((b) => [b, art])));
// Nur umgeräumt: Kofferraum und versteckte Bündel zählen nicht zur Summe, also hier auch nicht als Ausgabe
const UMRAEUMEN = new Set(['kofferraum', 'buendelLaden', 'buendelTragen', 'buendelAblegen', 'buendelAusladen', 'buendelVergraben']);
export const artVon = (befehl) => (UMRAEUMEN.has(befehl) ? null : ZU.get(befehl) ?? 'sonst');

const TAGE = 5, NAMEN = 24;
const leer = (tag) => ({ tag, ein: {}, aus: {}, wer: {} });

export class Kassenbuch {
  constructor(s, stand = null) {
    this.s = s;
    this.letzte = null;
    const lade = (r) => {
      const t = leer(Math.floor(zahl(r.tag, 0, 1e7, 1)));
      for (const seite of ['ein', 'aus']) for (const art of Object.keys(ARTEN)) { const n = zahl(r[seite]?.[art], 0, 1e13, 0); if (n > 0) t[seite][art] = n; }
      for (const art of Object.keys(ARTEN)) if (istObjekt(r.wer?.[art])) for (const [name, n] of Object.entries(r.wer[art]).slice(0, NAMEN)) if (zahl(n, -1e13, 1e13, 0)) (t.wer[art] ??= {})[name.slice(0, 40)] = zahl(n, -1e13, 1e13, 0);
      return t;
    };
    const tage = (Array.isArray(stand?.tage) ? stand.tage : []).filter(istObjekt).slice(-TAGE).map(lade);
    this.heute = tage.length && tage.at(-1).tag === s.konto.tag ? tage.pop() : leer(s.konto.tag);
    this.fertig = tage;
  }

  /** Alles, was einem gehört und Geld ist. */
  summe() {
    const { s } = this, k = s.konto;
    let n = k.geld + k.lagerGeld + k.bank + (s.klub?.kasse ?? 0);
    for (const x of Object.values(s.geldlager ?? {})) n += x;
    for (const l of s.loecher ?? []) n += l.geld;
    for (const f of s.listen.eigene) if (f !== s.ich) n += f.geld || 0;
    for (const [, h] of s.wohnen.eigene()) n += h.geld || 0;
    for (const l of s.bewohner?.wirte?.lokale?.values() ?? []) n += l.offen || 0;
    return n;
  }

  buchen(art, betrag, wer = null) {
    if (!Number.isFinite(betrag) || !betrag) return;
    if (this.letzte !== null) this.letzte += betrag;
    this.#dazu(art, betrag, wer);
  }

  /** `art` darf ein Paar sein: [für mehr, für weniger]. null: nur umgeräumt. */
  schnitt(art) {
    const jetzt = this.summe(), d = this.letzte === null ? 0 : jetzt - this.letzte;
    this.letzte = jetzt;
    if (art && Math.abs(d) > 0.02) this.#dazu(Array.isArray(art) ? art[d > 0 ? 0 : 1] : art, d);
  }

  #dazu(art, n, wer) {
    const topf = n > 0 ? this.heute.ein : this.heute.aus;
    topf[art] = (topf[art] ?? 0) + Math.abs(n);
    if (!wer) return;
    const w = (this.heute.wer[art] ??= {}), name = Object.hasOwn(w, wer) || Object.keys(w).length < NAMEN - 1 ? wer : 'Andere';
    w[name] = (w[name] ?? 0) + n;
  }

  neuerTag() {
    this.fertig = [...this.fertig, this.heute].slice(-(TAGE - 1));
    this.heute = leer(this.s.konto.tag);
  }

  /** Zusammengezählt über 'heute', 'gestern' oder 'alle': { ein: [[art, name, betrag, wer]], aus, einSumme, ausSumme, tage } */
  bericht(zeit = 'heute') {
    const tage = zeit === 'heute' ? [this.heute] : zeit === 'gestern' ? this.fertig.slice(-1) : [...this.fertig, this.heute], r = { tage: tage.length };
    for (const seite of ['ein', 'aus']) {
      const l = Object.keys(ARTEN).map((art) => {
        const wer = {};
        for (const t of tage) for (const [name, n] of Object.entries(t.wer[art] ?? {})) if (n > 0 === (seite === 'ein')) wer[name] = (wer[name] ?? 0) + Math.abs(n);
        return [art, ARTEN[art], tage.reduce((n, t) => n + (t[seite][art] ?? 0), 0), Object.entries(wer).sort((a, b) => b[1] - a[1])];
      }).filter((z) => z[2] >= 0.5).sort((a, b) => b[2] - a[2]);
      r[seite] = l;
      r[`${seite}Summe`] = l.reduce((n, z) => n + z[2], 0);
    }
    return r;
  }

  stand() {
    const runden = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'object' ? runden(v) : rund(v, 1)]));
    return { tage: [...this.fertig, this.heute].map(({ tag, ein, aus, wer }) => ({ tag, ein: runden(ein), aus: runden(aus), wer: runden(wer) })) };
  }
}
