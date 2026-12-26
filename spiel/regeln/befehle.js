// Alle Befehle und was man wo gerade tun kann. Jeder Befehl prüft zuerst; mit `test` bleibt es beim Prüfen.
import { neueRegeln, regelnSetzen, teamGross } from './manager.js';
import { anhaengen, streichen, warteschlange } from './warteschlange.js';
import { geldOrt, geldRaus, geldRein, geldVergraben, LOCH } from './geldlager.js';
import { heim, ortsart } from './orte.js';
import { lohnZahlen, mieteZahlen } from './faellig.js';
import { zustaendig } from './zustaendig.js';
import { jagdBezahlen } from './jagd.js';
import { zurueckziehen } from './pause.js';
import { istAutomat } from '../geld/bank.js';
import { KARTEN } from '../stadt/welt.js';
import { AUF_EINMAL, LIEFERANTEN } from '../handel/markt.js';
import { AUSBAU, BOOT_AB, BOOT_KAUF, HALLEN, OHNE_HALLE, STEGE, STUFEN, automatik, bootFrei, bootLadung, bootsPreis, fahrtWeg, fahrtZeiten, grossErloes, grossVerkaufen, halleDa, hallenPlatz, hatBoot, heimFrei, stegStufe, zielhafen } from '../handel/hallen.js';
import { SORTEN, ALLE_SORTEN, davon, istSorte, mischung, nehmen, passen, umladen } from '../handel/waren.js';
import { BERUF, FLUGPREIS, KLUB, NAH, ORT_NAH, POLITIK_MAX, TAG, UEBERFALL, VERSTECK, VORARBEITER, WAFFEN, WEGE, abstand, dollar, ganz, istObjekt, lebt, nah, rund, text, wert, zahl } from './werte.js';
import { entfernen, freierPunkt, imGespraech, istEigen, ort, sieht, sprich, viertelName, viertelVon } from './figuren.js';
import { abdruecken, aufstehen, schiessen } from './kampf.js';
import { hitzePlus, stufe } from './polizei.js';
import { eigenesOpfer, gewoehnlich } from './tat.js';
import { filialPreis, lohnFuer, stadtName, traglast } from './handel.js';
import { HANDLUNGEN, MITTEL, angebot, auftragSetzen, mitgeben, ausfuehren, rundeAlsListe, schrittPruefen, waffeAnlegen } from './handlungen.js';
import { aktieKaufen, aktieVerkaufen, arbeiten, bieten, kryptoKaufen, kryptoVerkaufen, schichtLohn, trinkgeld, wetten } from './geld.js';
import { ausbauen, bauen, moeglichBau, platzDaten, reparieren, verkaufen, waschen, waschgrenze } from './bauten.js';

const ja = (t = '', mehr) => ({ ok: true, text: t, ...mehr });
const nein = (t, mehr) => ({ ok: false, text: t, ...mehr });
const eigen = (s, id) => { const f = typeof id === 'string' ? s.figuren.get(id) : null; return istEigen(f) ? f : null; };
const bar = (s, preis) => (s.konto.geld < preis ? nein(`Kostet ${dollar(preis)} bar.`, { preis, zahlart: 'bar' }) : null);
const bank = (s, preis) => (s.konto.bank < preis ? nein(`Kostet ${dollar(preis)} von der Bank.`, { preis, zahlart: 'bank' }) : null);

/** Kurzform: der Spieler führt eine Grundhandlung selbst aus. */
const selbst = (baue) => (s, d, test) => { const st = schrittPruefen(baue(d, s)); return st ? ausfuehren(s, s.ich, st, test) : nein('Das geht so nicht.'); };

// --- Bestechung, für Spieler und Boten gleich (`b` ist die Tasche, aus der bezahlt wird) ---

const BESTECHUNG = {
  polizei: { ort: 'polizei', name: 'Polizei', preis: (s) => 350 + s.konto.ruf * 3 + s.bestochen * 50 },
  militaer: { ort: 'kaserne', name: 'Militär', preis: (s) => 4000 + s.konto.ruf * 9 },
  politik: { ort: 'rathaus', name: 'Politik', preis: (s) => 5000 * 2.3 ** s.gunst.politik },
};

export function bestechen(s, wer, b, test) {
  const a = wert(BESTECHUNG, wer);
  if (!a) return nein('Wen denn?');
  if (wer === 'politik' && s.gunst.politik >= POLITIK_MAX) return nein('Mehr Freunde passen nicht ins Rathaus.');
  const h = s.hitze.get(viertelVon({ karte: 'stadt', ...ort('stadt', a.ort) })) ?? 0;
  const preis = Math.round((a.preis(s) * (1 + h / 50) * (1 - 0.3 * s.konto.ansehen / 100)) / 10) * 10, mehr = { preis, zahlart: 'bar' };
  if (b.geld < preis) return nein(`Kostet ${dollar(preis)} bar.`, mehr);
  if (test) return ja('', mehr);
  b.geld = rund(b.geld - preis, 2);
  s.bestochen++;
  s.zaehlen('bestochen', 1, { wer });
  gunstGeben(s, wer);
  return ja({ polizei: 'Die Polizei drückt einen Spieltag lang beide Augen zu.', militaer: 'Das Militär lässt deine Lieferungen eine Weile in Ruhe.', politik: 'Ein neuer Freund im Rathaus. Für immer, sagt er.' }[wer]);
}
export function gunstGeben(s, wer) {
  if (wer === 'politik') s.gunst.politik = Math.min(POLITIK_MAX, s.gunst.politik + 1);
  else s.gunst[wer] = Math.min(3 * TAG, s.gunst[wer] + (wer === 'polizei' ? 1 : 1.5) * TAG);
  if (wer === 'polizei') s.konto.fahndung = rund(s.konto.fahndung * 0.6, 2);
}

export function revierSchmieren(s, viertel, b, test) {
  if (!s.hitze.has(viertel)) return nein('Welches Viertel?');
  const r = s.reviere.get(viertel) ?? { bis: 0, mal: 0, streng: 0 }, h = s.hitze.get(viertel), streng = r.streng > s.zeit;
  if (stufe(s, viertel) === 4) return nein('Hier hat das Militär das Sagen.');
  if (r.bis > s.zeit) return nein('Das Revier hält schon still.');
  const preis = Math.round((180 * (1 + h / 50) * (1 + r.mal * 0.25) * (streng ? 2 : 1) * (1 - 0.3 * s.konto.ansehen / 100)) / 10) * 10, mehr = { preis, zahlart: 'bar' };
  if (b.geld < preis) return nein(`Kostet ${dollar(preis)} bar.`, mehr);
  if (test) return ja('', mehr);
  if (streng && s.zufall() < 0.6) { s.fahndungPlus(4, 'Bestechungsversuch'); return nein('Die neuen Beamten schreiben sich deinen Namen auf.'); }
  b.geld = rund(b.geld - preis, 2);
  s.bestochen++;
  s.zaehlen('bestochen', 1, { wer: 'polizei' });
  s.reviere.set(viertel, { bis: s.zeit + s.tagDauer, mal: r.mal + 1, streng: r.streng });
  hitzePlus(s, viertel, -12);
  if (r.mal >= 5 && s.zufall() < 0.08) { s.fahndungPlus(15, 'Einer packt aus'); return ja('Das Geld ist angekommen. Einer der Beamten sah dich allerdings lange an.'); }
  return ja(`Das Revier ${viertelName(viertel)} hält einen Tag still.`);
}

// --- Auftrag ---

/** Eigenes Feld mit den wenigsten Leuten, am liebsten dort, wo die Person schon ist. */
export function freiesFeld(s, f) {
  let id = null, n = Infinity;
  for (const [i, x] of s.markt.felder) if (x.besitzer === 'ich') { const m = x.arbeiter.length + (x.karte === f.karte ? 0 : 20); if (m < n && x.arbeiter.length < 8) { n = m; id = i; } }
  return id;
}
const wegArt = (a) => ({ ...(MITTEL.includes(a.mittel) && a.mittel !== 'egal' && { mittel: a.mittel }), ...(a.verteilt === true && { verteilt: true }) });
const AUFTRAG = {
  folgen: () => ({ typ: 'folgen' }),
  warten: () => ({ typ: 'warten' }),
  fuehren: () => ({ typ: 'fuehren' }),
  streife(s, a, f) {
    if (f.art !== 'kaempfer' && f.waffe === 'keine') return 'Streife geht nur, wer beschützt oder eine Waffe hat.';
    const v = a.viertel === undefined ? viertelVon(f) || s.heimviertel : a.viertel;
    return s.gebiete.has(v) ? { typ: 'streife', viertel: v } : 'Welches Viertel?';
  },
  verkaufen: (s, a, f) => (f.art === 'dealer' && f.rolle !== 'fuehrer' && s.gebiete.has(a.viertel) ? { typ: 'verkaufen', viertel: a.viertel } : 'Verkaufen können nur Dealer, und nur in einem Viertel.'),
  bewachen(s, a, f) {
    if (typeof a.figur === 'string') { const g = a.figur === 'ich' ? s.ich : eigen(s, a.figur); return g && g !== f ? (g === s.ich ? { typ: 'folgen' } : { typ: 'bewachen', figur: g.id }) : 'Nur eigene Leute.'; }
    if (s.bauten.has(a.platz)) { const p = platzDaten(a.platz); return { typ: 'bewachen', x: Math.round(p.x), y: Math.round(p.y + 30) }; }
    if (!Number.isFinite(a.x) || !Number.isFinite(a.y)) return 'Was soll bewacht werden?';
    const p = freierPunkt(f.karte, a.x, a.y);
    return { typ: 'bewachen', x: Math.round(p.x), y: Math.round(p.y) };
  },
  angreifen(s, a, f) {
    const r = ausfuehren(s, f, { handlung: 'angreifen', ziel: typeof a.figur === 'string' ? { figur: a.figur } : { viertel: String(a.viertel) } }, true);
    return r.ok ? (typeof a.figur === 'string' ? { typ: 'angreifen', figur: a.figur } : { typ: 'angreifen', viertel: a.viertel }) : r.text;
  },
  verfolgen: (s, a) => { const z = s.figur(a.figur); return z && !istEigen(z) && z !== s.ich ? { typ: 'verfolgen', figur: z.id } : 'Diese Person gibt es hier nicht.'; },
  produzieren(s, a, f) {
    if (a.platz === undefined) {
      if (!['arbeiter', 'kaempfer'].includes(f.art) && s.markt.felder.get(a.feld)?.verwalter !== f.id) return 'Aufs Feld gehen nur Arbeiter und Wachen.';
      const feld = s.markt.felder.get(a.feld)?.besitzer === 'ich' ? a.feld : freiesFeld(s, f);
      return feld ? { typ: 'produzieren', feld } : 'Dafür brauchst du zuerst ein eigenes Feld.';
    }
    if (f.art !== 'arbeiter') return 'Das können nur Arbeiter.';
    const b = s.bauten.get(a.platz);
    return b?.besitzer === 'ich' && ['lager', 'hotel', 'labor'].includes(b.art) && b.fertigIn <= 0 ? { typ: 'produzieren', platz: a.platz } : 'Dort kann man nicht arbeiten.';
  },
  runde(s, a, f) {
    if (f.art !== 'laeufer') return 'Runden laufen nur Läufer.';
    const st = (Array.isArray(a.stationen) ? a.stationen : []).filter((id) => ['versteck', 'kontakt', 'bootssteg'].includes(id) || (id === 'klub' && s.klub.stufe > 0) || s.bewohner.wirte.lokale.get(id)?.vertrag || eigen(s, id)?.art === 'dealer' || s.bauten.get(id)?.besitzer === 'ich').slice(0, 12);
    return st.length ? rundeAlsListe(s, st) : 'Wähle mindestens eine Station.';
  },
  zahlrunde(s, a) {
    const schritte = [];
    for (const x of (Array.isArray(a.stationen) ? a.stationen : []).slice(0, 10)) {
      if (!istObjekt(x) || typeof x.figur !== 'string') continue;
      const ziel = ort('stadt', x.figur) ? { ort: x.figur } : { figur: x.figur };
      const st = schrittPruefen({ handlung: 'bezahlen', ziel, betrag: x.betrag, zweck: x.zweck });
      if (st && (ziel.ort || s.figur(x.figur))) schritte.push(st);
    }
    if (!schritte.length) return 'Wer soll bezahlt werden?';
    const tage = ganz(a.wiederholen, 0, 30, 0);
    return { typ: 'liste', schritte, wiederholen: tage > 0, pause: tage * s.tagDauer, danach: 'zurueck', ausKasse: a.ausKasse === true, ...wegArt(a) };
  },
  bote(s, a) {
    if (!s.fremde.has(a.an)) return 'Dieser Spieler ist nicht da.';
    const t = text(a.text, 160), betrag = ganz(a.betrag, 0, 1e8, 0);
    if (!t && !betrag) return 'Die Nachricht ist leer.';
    return { typ: 'liste', schritte: [{ handlung: 'reden', ziel: { figur: `${a.an}:ich` }, was: betrag ? 'drohen' : 'botschaft', ...(betrag ? { betrag } : { text: t }) }], wiederholen: false, danach: 'zurueck' };
  },
  liste(s, a, f) {
    const schritte = (Array.isArray(a.schritte) ? a.schritte : []).slice(0, 12).map(schrittPruefen).filter(Boolean);
    if (!schritte.length) return 'Die Liste ist leer.';
    for (const x of schritte) {
      if (x.ziel.figur && x.ziel.figur !== 'ich' && !s.figur(x.ziel.figur)) return 'Eine Person auf der Liste ist nicht mehr da.';
      if (x.bis && !eigen(s, x.ziel.figur)) return 'Auf den Verkauf warten geht nur bei eigenen Leuten.';
      if (x.handlung === 'verkaufen' && x.ziel.viertel && f.art !== 'dealer') return `${f.name} ist kein Dealer.`;
      if (x.handlung === 'angreifen' && x.ziel.ort) return 'Einen Überfall musst du selbst anführen.';
    }
    const alle = zahl(a.alle, 0, 72, 0);
    return { typ: 'liste', schritte, wiederholen: a.wiederholen === true || alle > 0, ...(alle && { alle }), danach: ['zurueck', 'warten', 'folgen'].includes(a.danach) ? a.danach : 'zurueck', ausKasse: a.ausKasse === true, ...wegArt(a) };
  },
};

/** Prüft einen Auftrag aus Oberfläche oder Spielstand; liefert Auftrag oder Grund als Text. */
export const auftragPruefen = (s, f, a) => { const g = istObjekt(a) ? wert(AUFTRAG, a.typ) : null; return g ? g(s, a, f) : 'Diesen Auftrag gibt es nicht.'; };

const klanName = (x) => text(x, 16);

export const BEFEHLE = {
  zurueckziehen,
  zustaendig,
  polizeiSchutz: (s, d, test) => s.schutz.befehl(d, test),
  umbenennen(s, d, test) {
    if (s.bewohner.mannschaften.gesichter.has(d.figur)) return s.bewohner.mannschaften.umbenennen(d.figur, d.name, test);
    const f = eigen(s, d.figur) ?? s.haft.find((h) => h.id === d.figur);
    if (!f) return nein('Das ist keiner von deinen Leuten.');
    const name = d.name === undefined ? f.name : text(d.name, 24), vermerk = d.vermerk === undefined ? f.vermerk ?? '' : text(d.vermerk, 30);
    if (!name) return nein('Ein Name muss sein.');
    if (test) return ja();
    f.name = name;
    if (vermerk) f.vermerk = vermerk; else delete f.vermerk;
    const b = s.bekannte.get(f.id);
    if (b) b.name = name;
    return ja(`Gemerkt: ${name}${vermerk ? `, ${vermerk}` : ''}.`);
  },
  /** Schalter je Wache, bei einer Wachmannschaft gilt der ihres Führers: fremde Dealer in meinen Vierteln angreifen. */
  vertreiben(s, d, test) {
    const f = eigen(s, d.figur);
    if (!f) return nein('Das ist keiner von deinen Leuten.');
    if (f.art !== 'kaempfer' && !s.bewohner.mannschaften.wacht(f.id)) return nein('Das machen nur Wachen.');
    if (test) return ja();
    if (d.an === true) f.vertreibt = true; else delete f.vertreibt;
    return ja(d.an === true ? 'Fremde Dealer in deinen Vierteln werden jetzt angegriffen.' : 'Fremde Dealer werden in Ruhe gelassen.');
  },
  mieteZahlen, lohnZahlen,
  /** Das offene Fenster hält die Person fest und erneuert alle 10 Sekunden. */
  ansprechen(s, d, test) {
    const f = s.figur(d.figur);
    if (!f || f === s.ich || f.netz || !lebt(f) || !nah(f, s.ich, 220)) return nein('');
    if (!test) { f.k.gespraechBis = s.zeit + 30; imGespraech(s, f); }
    return ja();
  },
  gespraechEnde(s, d, test) {
    const f = s.figur(d.figur);
    if (!f?.k) return nein('');
    if (!test) f.k.gespraechBis = 0;
    return ja();
  },
  hausKaufen: (s, d, test) => s.wohnen.kaufen(d, test), hausVerkaufen: (s, d, test) => s.wohnen.verkaufen(d, test), hausNutzen: (s, d, test) => s.wohnen.nutzen(d, test),
  hausLagern: (s, d, test) => s.wohnen.lagern(d, test), umziehen: (s, d, test) => s.wohnen.umziehen(d, test),
  // Grundhandlungen
  ausfuehren(s, d, test) {
    const st = schrittPruefen(d.schritt ?? d);
    if (!st) return nein('Das geht so nicht.');
    if (d.figur === undefined || d.figur === 'ich') return ausfuehren(s, s.ich, st, test);
    const f = eigen(s, d.figur);
    if (!f) return nein('Das ist keiner von deinen Leuten.');
    return BEFEHLE.auftrag(s, { figur: d.figur, auftrag: { typ: 'liste', schritte: [st], ausKasse: true, danach: 'zurueck' } }, test);
  },
  anheuern: selbst((d) => ({ handlung: 'reden', was: 'anheuern', als: d.als, ziel: { figur: d.figur } })),
  einsammeln: selbst((d) => ({ handlung: 'holen', was: 'geld', ziel: { figur: d.figur } })),
  wareGeben: selbst((d) => ({ handlung: 'bringen', was: 'ware', sorte: d.sorte, menge: d.menge, ziel: { figur: d.figur } })),
  wareNehmen: selbst((d) => ({ handlung: 'holen', was: 'ware', sorte: d.sorte, menge: d.menge, ziel: { figur: d.figur } })),
  wareKaufen: selbst((d) => ({ handlung: 'kaufen', was: 'ware', sorte: d.sorte, menge: d.menge, ziel: { ort: 'kontakt' } })),
  waffeKaufen: selbst((d) => ({ handlung: 'kaufen', was: d.waffe, menge: d.menge, ziel: { ort: 'waffen' } })),
  bestechen(s, d, test) {
    const a = wert(BESTECHUNG, d.ziel);
    return a ? ausfuehren(s, s.ich, { handlung: 'bezahlen', ziel: { ort: a.ort } }, test) : nein('Wen denn?');
  },
  polizeiJagd: (s, d, test) => jagdBezahlen(s, bestechen(s, 'polizei', { geld: Infinity }, true).preis, test),
  lasterSchutz: selbst(() => ({ handlung: 'bezahlen', was: 'laster', ziel: { ort: 'polizei' } })),
  revierSchmieren: selbst((d) => ({ handlung: 'bezahlen', was: 'revier', viertel: d.viertel, ziel: { ort: 'polizei' } })),
  ueberfallen: selbst((d) => ({ handlung: 'angreifen', ziel: { ort: d.ort } })),
  praemie: selbst((d) => ({ handlung: 'bezahlen', betrag: d.betrag ?? 50, ziel: { figur: d.figur } })),
  verkaufenAn: selbst((d) => ({ handlung: 'verkaufen', sorte: d.sorte, ziel: { figur: d.figur } })),
  plantageHolen: selbst((d) => ({ handlung: 'holen', was: 'ware', sorte: d.sorte, ziel: { ort: 'labor' } })),
  klubKasse: selbst(() => ({ handlung: 'holen', was: 'geld', ziel: { ort: 'klub' } })),
  uebergeben(s, d, test) {
    const ziel = { figur: `${d.an}:ich` };
    const g = d.geld ? ausfuehren(s, s.ich, { handlung: 'bringen', was: 'geld', menge: ganz(d.geld, 1, 1e9, 1), ziel }, test) : null;
    const w = d.ware ? ausfuehren(s, s.ich, { handlung: 'bringen', was: 'ware', ...(istSorte(d.sorte) && { sorte: d.sorte }), menge: ganz(d.ware, 1, 1e6, 1), ziel }, test) : null;
    return g && !g.ok ? g : w ?? g ?? nein('Was denn?');
  },
  drohen(s, d, test) {
    const ziel = typeof d.figur === 'string' ? d.figur : `${d.an}:ich`;
    return ausfuehren(s, s.ich, { handlung: 'reden', was: 'drohen', betrag: ganz(d.betrag, 10, 1e7, 200), ziel: { figur: ziel } }, test);
  },
  botschaft(s, d, test) {
    // Mit Figur: Bote schicken. Ohne: selbst sagen, dann muss man danebenstehen.
    if (d.figur !== undefined) return BEFEHLE.auftrag(s, { figur: d.figur, auftrag: { typ: 'bote', an: d.an, text: d.text } }, test);
    return ausfuehren(s, s.ich, { handlung: 'reden', was: 'botschaft', text: text(d.text, 160), ziel: { figur: `${d.an}:ich` } }, test);
  },
  /** Selbst angreifen: ein Schuss oder Stich auf jemanden, der vor einem steht. */
  angreifen(s, d, test) {
    const z = s.figur(d.figur), { ich } = s, waffe = zurHand(s), w = WAFFEN[waffe];
    if (gewoehnlich(z) || eigenesOpfer(s, z)) {
      if (!sieht(ich, z, w.reichweite)) return nein('Geh näher ran.');
      if (test) return ja();
      const zieht = ich.waffe === 'keine' && waffe !== 'keine', name = z.name;
      if (zieht) waffeAnlegen(s, ich, waffe);
      ich.k.opfer = z.id;
      const r = abdruecken(s, z.x - ich.x, z.y - ich.y);
      ich.k.opfer = null;
      if (r === 'warte') return nein('Einen Moment noch.');
      return ja(r === 'daneben' ? 'Daneben!' : zieht ? `Du ziehst: ${w.name}.` : waffe === 'keine' ? `${name} hat einen Schlag abbekommen.` : '');
    }
    if (!z || !(z.art === 'rivale' || z.art === 'raeuber' || z.netz) || !lebt(z)) return nein('Auf diese Person greift niemand an.');
    if (z.netz && s.imKlan(z.netz)) return nein('Klanbrüder greift man nicht an.');
    if (waffe === 'keine') return nein('Du hast keine Waffe.');
    if (!sieht(ich, z, w.reichweite)) return nein('Geh näher ran.');
    if (test) return ja();
    const gezogen = ich.waffe === 'keine';
    if (gezogen) waffeAnlegen(s, ich, waffe);
    abdruecken(s, z.x - ich.x, z.y - ich.y, true);
    return ja(gezogen ? `Du ziehst: ${w.name}.` : '');
  },
  waffeGeben(s, d, test) {
    const f = d.figur === 'ich' ? s.ich : eigen(s, d.figur), w = wert(WAFFEN, d.waffe);
    if (!f || !w) return nein('Das geht nicht.');
    if (f !== s.ich && !nah(f, s.ich, NAH)) return nein('Geh näher ran.');
    if (f.waffe === d.waffe) return nein('Hat er schon.');
    if (d.waffe !== 'keine' && !(s.waffen[d.waffe] > 0)) return nein(`Keine ${w.name} im Vorrat.`);
    if (test) return ja();
    waffeAnlegen(s, f, d.waffe);
    if (f !== s.ich && d.waffe !== 'keine') f.stimmung = Math.min(100, f.stimmung + 5);
    return ja(d.waffe === 'keine' ? 'Waffe weggesteckt.' : `${f === s.ich ? 'Du trägst' : `${f.name} trägt`} jetzt: ${w.name}.`);
  },
  lagern: (s, d, test) => umlagern(s, d, 1, test),
  entnehmen: (s, d, test) => umlagern(s, d, -1, test),

  // Menschen
  entlassen(s, d, test) {
    const f = eigen(s, d.figur);
    if (!f) return nein('Das ist keiner von deinen Leuten.');
    if (test) return ja();
    if (nah(f, s.ich, 200)) { s.konto.geld += Math.floor(f.geld); umladen(f, s.konto, Math.floor(f.ware)); nehmen(f, f.ware); f.geld = 0; }
    if (f.waffe !== 'keine' && nah(f, s.ich, 200)) s.waffen[f.waffe]++;
    sprich(s, f, 'entlassen');
    entfernen(s, f);
    return ja(`${f.name} geht seiner Wege.`);
  },
  anhaengen(s, d, test) {
    const f = eigen(s, d.figur);
    if (!f) return nein('Das ist keiner von deinen Leuten.');
    if (!lebt(f)) return nein(`${f.name} liegt am Boden.`);
    const a = auftragPruefen(s, f, { typ: 'liste', schritte: [d.schritt] });
    return typeof a === 'string' ? nein(a) : anhaengen(s, f, a, test);
  },
  streichen(s, d, test) {
    const f = eigen(s, d.figur);
    return f ? streichen(s, f, d.nr, test) : nein('Das ist keiner von deinen Leuten.');
  },
  auftrag(s, d, test) {
    const f = eigen(s, d.figur);
    if (!f) return nein('Das ist keiner von deinen Leuten.');
    if (!lebt(f)) return nein(`${f.name} liegt am Boden.`);
    const a = auftragPruefen(s, f, d.auftrag);
    if (typeof a === 'string') return nein(a);
    if (test) return ja();
    if (a.typ === 'produzieren' && a.feld && s.markt.felder.get(a.feld).verwalter !== f.id && auftragSetzen(s, f, { typ: 'warten' })) return s.markt.befehl('feldArbeiter', { feld: a.feld, figur: f.id });
    if (a.typ === 'warten' && !f.vorarbeiter) a.halt = true;   // vom Spieler gesagt: Der Manager lässt die Person stehen
    if (!auftragSetzen(s, f, f.vorarbeiter && a.typ === 'warten' ? { typ: 'liste', art: 'vorarbeiter', schritte: [], wiederholen: true } : a)) return nein(`${f.name} sitzt gerade fest und kann nicht umkehren.`);
    return ja(mitgeben(s, f) || `${f.name}: verstanden.`);
  },
  lohn(s, d, test) {
    const f = eigen(s, d.figur);
    if (!f?.forderung) return nein('Es liegt keine Forderung vor.');
    if (test) return ja();
    if (d.annehmen !== false) { f.lohn = f.forderung; f.stimmung = Math.min(100, f.stimmung + 15); sprich(s, f, 'bezahlt'); } else { f.stimmung = Math.max(0, f.stimmung - 18); f.k.lohnAb = s.zeit + s.tagDauer; s.kreise.ereignis('absage', { figur: f.id }); }
    f.forderung = 0;
    return ja(d.annehmen !== false ? `${f.name} ist zufrieden.` : `${f.name} schluckt es. Vorerst.`);
  },
  managerRegeln: (s, d, test) => regelnSetzen(s, eigen(s, d.figur), d, test),
  befoerdern(s, d, test) {
    const f = eigen(s, d.figur), preis = Math.round(VORARBEITER * (1 + 0.4 * s.listen.eigene.filter((g) => g.vorarbeiter).length)), mehr = { preis, zahlart: 'bar' };
    if (f?.art !== 'laeufer') return nein('Nur Läufer können Manager werden.');
    if (f.vorarbeiter) return nein('Ist schon Manager.');
    if (!teamGross(s)) return nein('Dein Team ist noch zu klein: 3 Dealer oder 2 Läufer.', mehr);
    if (!nah(f, s.ich, NAH)) return nein('Geh näher ran.', mehr);
    const zu = bar(s, preis);
    if (zu) return zu;
    if (test) return ja('', mehr);
    s.zahlen(preis);
    f.vorarbeiter = true; f.lohn = lohnFuer(s, f); f.manager = neueRegeln();
    auftragSetzen(s, f, { typ: 'liste', art: 'vorarbeiter', schritte: [], wiederholen: true });
    return ja(`${f.name} ist jetzt Manager und plant selbst.`);
  },
  versorgen(s, d, test) {
    const f = eigen(s, d.figur), mehr = { preis: 80, zahlart: 'bar' };
    if (!f || (lebt(f) && f.leben > f.maxLeben * 0.95)) return nein('Hier ist niemand verletzt.');
    if (!nah(f, s.ich, NAH)) return nein('Geh näher ran.', mehr);
    const zu = bar(s, 80);
    if (zu) return zu;
    if (test) return ja('', mehr);
    s.zahlen(80);
    aufstehen(s, f, 1);
    f.stimmung = Math.min(100, f.stimmung + 10);
    f.werte.loyalitaet = rund(Math.min(5, f.werte.loyalitaet + 0.2), 1);
    return ja(`${f.name} ist wieder auf den Beinen.`);
  },
  helfen(s, d, test) {
    const f = s.figuren.get(d.figur);
    if (!f?.verletzt) return nein('Hier braucht niemand Hilfe.');
    if (!nah(f, s.ich, NAH)) return nein('Geh näher ran.');
    if (test) return ja();
    f.verletzt = false; f.leben = f.maxLeben; f.animation = 'stehen'; f.k.ruhe = s.zeit + 8;
    s.ansehenPlus(4);
    s.spitzel.ereignis?.('hilfe', { figur: f.id });
    s.kreise.leumundPlus('hilfe');
    s.kreise.erinnern('geholfen', { figur: f.id, name: f.name, viertel: viertelVon(f) });
    return ja(`${f.name} bedankt sich. Das spricht sich herum.`);
  },
  freikaufen(s, d, test) {
    const i = s.haft.findIndex((h) => h.id === d.figur), h = s.haft[i];
    if (!h) return s.kreise.befehl('freikaufen', d) ?? nein('Diese Person sitzt nicht ein.');
    const mehr = { preis: h.kaution, zahlart: 'bar' };
    if (!s.nahe('polizei')) return nein('Dafür musst du zur Wache.', mehr);
    if (s.bewohnt >= s.maxLeute) return nein('Zu Hause ist kein Platz mehr.', mehr);
    const zu = bar(s, h.kaution);
    if (zu) return zu;
    if (test) return ja('', mehr);
    s.zahlen(h.kaution);
    s.haft.splice(i, 1);
    const f = s.zurueck(h);
    return ja(`${f.name} ist frei und dir etwas schuldig.`);
  },

  /** Eine eigene Halle an einem der Stege. Erst danach legen Boote mit Ware für einen an. */
  halleBauen(s, d, test) {
    if (!STEGE.includes(d.ort)) return nein('Hier geht das nicht.');
    const { preis, name } = HALLEN[d.ort], mehr = { preis, zahlart: 'bar' }, steg = KARTEN.stadt.orte[d.ort];
    if (halleDa(s, d.ort)) return nein('Die Halle steht schon.');
    if (!nah(s.ich, { ...steg, karte: 'stadt' }, ORT_NAH)) return nein(`Dafür musst du zum Ort: ${steg.name}.`, mehr);
    if (s.konto.geld < preis) return nein(`Dafür brauchst du ${dollar(preis)} bar.`, mehr);
    if (test) return ja('', mehr);
    s.zahlen(preis, 'bar');
    s.wege.hallen = [...s.wege.hallen, d.ort];
    s.wege.stufen[d.ort] = { halle: 1, boot: 0 };
    s.wege.hafen = d.ort;
    return ja(`${name} steht, gleich neben dem Steg. ${s.wege.hallen.length > 1 ? 'Lieferungen kommen ab jetzt hier an.' : 'Jetzt fehlt noch ein Boot.'}`);
  },
  /** Ware am eigenen Steg bestellen: Das eigene Boot holt sie, Träger bringen sie in die Halle. */
  bootBestellen(s, d, test) {
    if (!STEGE.includes(d.ort) || !halleDa(s, d.ort)) return nein(OHNE_HALLE);
    if (!hatBoot(s, d.ort)) return nein('Dafür brauchst du erst ein Boot. Kauf eins hier am Steg.');
    const steg = KARTEN.stadt.orte[d.ort], frei = bootFrei(s, d.ort), menge = Number.isFinite(d.menge) ? Math.floor(d.menge) : 0;
    if (!nah(s.ich, { ...steg, karte: 'stadt' }, ORT_NAH)) return nein(`Dafür musst du zum Ort: ${steg.name}.`);
    if (frei < BOOT_AB) return nein(s.logistik.unterwegsNach(d.ort) > bootLadung(s, d.ort) - BOOT_AB ? 'Dein Boot ist schon voll unterwegs.' : 'In der Halle ist kein Platz mehr. Hol erst etwas ab.');
    if (menge < BOOT_AB) return nein(`Unter ${BOOT_AB / 10} kg fährt kein Boot los. Das kostet ${dollar(BOOT_AB * bootsPreis(s, d.ort))} bar.`);
    if (menge > frei) return nein('So viel passt nicht.');
    const preis = rund(menge * bootsPreis(s, d.ort), 2), mehr = { preis, zahlart: 'bar', menge };
    if (s.konto.geld < preis) return nein(`Dafür brauchst du ${dollar(preis)} bar.`, mehr);
    if (test) return ja('', mehr);
    s.zahlen(preis, 'bar');
    s.logistik.bestellen(d.ort, menge);
    const sek = fahrtZeiten(fahrtWeg(menge)).an;
    s.zaehlen('gekauft', menge);
    return ja(`${(menge / 10).toLocaleString('de-DE')} kg bestellt. Dein Boot holt die Ware, das dauert ${sek < 90 ? 'gut eine Minute' : `etwa ${Math.round(sek / 60)} Minuten`}.`, mehr);
  },
  /** Einmal einstellen, von überall: Das Boot hält so viel Ware in der Halle. `an: false` beendet es. */
  bootAuto(s, d, test) {
    if (!hatBoot(s, d.ort)) return nein('Dafür brauchst du dort ein Boot.');
    const menge = ganz(d.menge, BOOT_AB, hallenPlatz(s, d.ort), Math.min(bootLadung(s, d.ort), hallenPlatz(s, d.ort)));
    if (test) return ja();
    if (d.an === false) { delete s.wege.auto[d.ort]; return ja('Das Boot fährt nur noch, wenn du etwas bestellst.'); }
    s.wege.auto[d.ort] = menge;
    return ja(`Das Boot holt von allein nach, bis ${(menge / 10).toLocaleString('de-DE')} kg in der Halle liegen.`);
  },
  flugAuto(s, d, test) {
    if (!s.wege.flugzeug) return nein('Dafür brauchst du ein Flugzeug.');
    if (test) return ja();
    s.wege.flugAus = d.an === false;
    return ja(s.wege.flugAus ? 'Das Flugzeug bleibt am Boden.' : 'Das Flugzeug fliegt wieder von allein.');
  },
  /** Was mit dem Bargeld zu Hause passiert: wie viel immer liegen bleibt und ob der Rest von allein gewaschen wird. */
  kasseEinstellen(s, d, test) {
    if (test) return ja();
    if (typeof d.waschen === 'boolean') s.kasse.waschen = d.waschen;
    if (d.bleibt !== undefined) s.kasse.bleibt = ganz(d.bleibt, 0, 1e8, s.kasse.bleibt);
    return ja(s.kasse.waschen ? `${dollar(s.kasse.bleibt)} bleiben zu Hause. Was darüber liegt, waschen deine Läden.` : 'Dein Bargeld bleibt, wo es ist.');
  },
  /** Bargeld im Lager, in der Halle oder im Laden verstecken. */
  geldVergraben,
  geldLagern(s, d, test) { return geldUmlegen(s, d, 1, test); },
  geldAbholen(s, d, test) { return geldUmlegen(s, d, -1, test); },
  /** Überschuss an den Großabnehmer: wenig Geld je Paket, dafür auf einen Schlag. */
  stegVerkaufen(s, d, test) {
    if (!STEGE.includes(d.ort) || !halleDa(s, d.ort)) return nein(OHNE_HALLE);
    const steg = KARTEN.stadt.orte[d.ort], da = Math.floor(s.logistik.vorrat(d.ort)), menge = Number.isFinite(d.menge) ? Math.floor(d.menge) : 0;
    if (!nah(s.ich, { ...steg, karte: 'stadt' }, ORT_NAH)) return nein(`Dafür musst du zum Ort: ${steg.name}.`);
    if (da < 10) return nein('Unter 1 kg in der Halle kommt der Großabnehmer nicht.');
    if (menge < 10) return nein('Unter 1 kg kommt der Großabnehmer nicht.');
    if (menge > da) return nein('So viel liegt nicht in der Halle.');
    if (test) return ja();
    const r = grossVerkaufen(s, d.ort, menge);
    s.konto.geld = rund(s.konto.geld + r.geld, 2);
    return ja(`${(r.menge / 10).toLocaleString('de-DE')} kg verkauft: ${dollar(r.geld)}. Je mehr du ihm am selben Tag gibst, desto weniger zahlt er.`, { betrag: r.geld, menge: r.menge });
  },
  /** Einmal einstellen: Was über `menge` liegt, holt der Großabnehmer jeden Morgen. `an: false` beendet es. */
  stegAbgabe(s, d, test) {
    if (!STEGE.includes(d.ort) || !halleDa(s, d.ort)) return nein(OHNE_HALLE);
    const menge = ganz(d.menge, 0, hallenPlatz(s, d.ort), 0), rest = { ...s.wege.abgabe };
    delete rest[d.ort];
    if (test) return ja();
    s.wege.abgabe = d.an === false ? rest : { ...rest, [d.ort]: menge };
    return ja(d.an === false ? 'Der Großabnehmer kommt nicht mehr von allein.' : `Abgemacht. Jeden Morgen holt er alles, was über ${(menge / 10).toLocaleString('de-DE')} kg liegt. Das Geld kommt zu dir nach Hause.`);
  },
  /** Halle oder Boot an einem eigenen Steg vergrößern. Das Boot braucht eine Halle derselben Stufe. */
  stegAusbauen(s, d, test) {
    if (!STEGE.includes(d.ort) || !halleDa(s, d.ort)) return nein(OHNE_HALLE);
    if (d.was !== 'halle' && d.was !== 'boot') return nein('Was denn?');
    const n = stegStufe(s, d.ort, d.was), steg = KARTEN.stadt.orte[d.ort];
    if (n >= STUFEN) return nein('Größer geht es nicht.');
    const preis = n ? AUSBAU[d.was][n - 1] : BOOT_KAUF, mehr = { preis, zahlart: 'bar' };
    if (d.was === 'boot' && stegStufe(s, d.ort, 'halle') <= n) return nein('Bau erst die Halle aus, sonst passt die Ware nicht hinein.', mehr);
    if (!nah(s.ich, { ...steg, karte: 'stadt' }, ORT_NAH)) return nein(`Dafür musst du zum Ort: ${steg.name}.`, mehr);
    if (s.konto.geld < preis) return nein(`Dafür brauchst du ${dollar(preis)} bar.`, mehr);
    if (test) return ja('', mehr);
    s.zahlen(preis, 'bar');
    s.wege.stufen[d.ort] = { halle: stegStufe(s, d.ort, 'halle'), boot: stegStufe(s, d.ort, 'boot'), [d.was]: n + 1 };
    if (!n) return ja(`Dein Boot liegt am Steg. Es trägt bis zu ${bootLadung(s, d.ort) / 10} kg.`, mehr);
    return ja(d.was === 'halle' ? `In die Halle passen jetzt ${hallenPlatz(s, d.ort) / 10} kg. Jetzt kannst du auch das Boot vergrößern.` : `Dein Boot bringt jetzt bis zu ${bootLadung(s, d.ort) / 10} kg auf einmal.`, mehr);
  },
  /** Bei mehreren Hallen: an welchem Steg die eigenen Boote anlegen. */
  hafenWaehlen(s, d, test) {
    if (!STEGE.includes(d.ort) || !halleDa(s, d.ort)) return nein(OHNE_HALLE);
    if (zielhafen(s) === d.ort) return nein('Deine Boote legen schon hier an.');
    if (test) return ja('');
    s.wege.hafen = d.ort;
    return ja(`Deine Boote legen ab jetzt hier an: ${KARTEN.stadt.orte[d.ort].name}.`);
  },

  // Ausbau
  wegAusbauen(s, d, test) {
    const w = wert(WEGE, d.art), n = w && s.wege[d.art];
    if (!w) return nein('Diesen Weg gibt es nicht.');
    if (d.art === 'boot') return nein('Boote kaufst du an deiner Halle am Steg.');
    if (n >= 3) return nein('Mehr geht nicht.');
    const preis = w.stufen[n].preis, mehr = { preis, zahlart: 'bank' };
    if (!s.nahe(w.ort)) return nein(`Dafür musst du zum Ort: ${ort('stadt', w.ort).name}.`, mehr);
    const zu = bank(s, preis);
    if (zu) return zu;
    if (test) return ja('', mehr);
    s.zahlen(preis, 'bank');
    s.wege[d.art]++;
    if (n === 0) s.lieferung[d.art] = 60;
    return ja(`${w.name} auf Stufe ${n + 1}: ${w.stufen[n].menge} Pakete je Lieferung.`);
  },
  klubAusbauen(s, d, test) {
    const k = KLUB[s.klub.stufe], mehr = k && { preis: k.preis, zahlart: 'bank' };
    if (!k) return nein('Mehr geht nicht.');
    if (!s.nahe('klub')) return nein('Dafür musst du in den Klub.', mehr);
    const zu = bank(s, k.preis);
    if (zu) return zu;
    if (test) return ja('', mehr);
    s.zahlen(k.preis, 'bank');
    s.klub.stufe++;
    return ja(s.klub.stufe === 1 ? 'Der Klub gehört dir. Die Kasse muss jemand abholen.' : `Klub auf Stufe ${s.klub.stufe}.`);
  },
  versteckAusbauen(s, d, test) {
    const v = VERSTECK[s.versteck + 1], bar = d.zahlart === 'bar', preis = v && Math.round(v.preis * (bar ? 1.25 : 1)), mehr = v && { preis, zahlart: bar ? 'bar' : 'bank' };
    if (!v) return nein('Mehr geht nicht.');
    if (bar && s.versteck) return nein('So eine Summe nimmt kein Handwerker bar.');
    if (!s.nahe('versteck')) return nein('Dafür musst du nach Hause.', mehr);
    if (bar && s.konto.geld < preis) return nein(`Kostet ${dollar(preis)} bar.`, mehr);
    const zu = bar ? null : bank(s, v.preis);
    if (zu) return zu;
    if (test) return ja('', mehr);
    s.zahlen(preis, bar ? 'bar' : 'bank');
    s.versteck++;
    return ja(`Platz für ${v.leute} Leute und ${dollar(v.geld)}, und Razzien finden weniger.`);
  },
  filiale(s, d, test) {
    const preis = filialPreis(s), mehr = { preis, zahlart: 'bank' };
    if (!s.nahe('flugplatz')) return nein('Dafür musst du zum Flugplatz.', mehr);
    const zu = bank(s, preis);
    if (zu) return zu;
    if (test) return ja('', mehr);
    s.zahlen(preis, 'bank');
    s.filialen++;
    s.konto.ruf += 40;
    return ja(`Niederlassung in ${stadtName(s.filialen - 1)} eröffnet. Sie verkauft, was bei dir zu Hause liegt.`);
  },
  bauen, ausbauen, reparieren, waschen,
  verkaufen: (s, d, test) => (d.figur !== undefined ? BEFEHLE.verkaufenAn(s, d, test) : verkaufen(s, d, test)),

  // Geld
  arbeiten: (s, d, test) => arbeiten(s, test),
  trinkgeld: (s, d) => trinkgeld(s, d.punkte),
  schichtAbbrechen(s, d, test) { if (!s.schicht) return nein('Gerade arbeitest du nicht.'); if (!test) s.schicht = null; return ja('Schicht abgebrochen, kein Lohn.'); },
  aktieKaufen, aktieVerkaufen, kryptoKaufen, kryptoVerkaufen, wetten, bieten,

  // Unterwegs
  schiessen(s, d) {
    if (!s.angreifbar && s.zeit >= s.schutzBis) return nein('');
    if (typeof d.dx === 'number' || d.huefte === true) return { ok: abdruecken(s, zahl(d.dx, -1e5, 1e5, 0), zahl(d.dy, -1e5, 1e5, 0), d.hilfe === true) !== 'warte', text: '' };
    if (typeof d.x !== 'number' || typeof d.y !== 'number' || !Number.isFinite(d.x + d.y)) return nein('');
    const r = schiessen(s, d.x, d.y);
    return { ok: r !== 'warte', text: '' };
  },
  reisen(s, d, test) {
    const mehr = { preis: FLUGPREIS, zahlart: 'bar' };
    if (typeof d.karte !== 'string' || !Object.hasOwn(KARTEN, d.karte) || d.karte === s.ich.karte) return nein('Da bist du schon.');
    if (!s.nahe('flugplatz')) return nein('Flüge gehen vom Flugplatz.', mehr);
    if (s.ueberfall || s.zeit - s.ich.k.treffer < 6) return nein('Nicht mitten im Kampf.', mehr);
    // Zurück kommt man immer, sonst säße man ohne Geld im Dschungel fest.
    const preis = d.karte === 'stadt' ? Math.min(FLUGPREIS, Math.floor(s.konto.geld)) : FLUGPREIS, zu = bar(s, preis);
    if (zu) return zu;
    if (test) return ja('', { preis, zahlart: 'bar' });
    if (s.fahren.verlassen?.() === false) return nein('Nicht jetzt, die Polizei ist an dir dran.');
    s.zahlen(preis);
    const von = { karte: s.ich.karte, x: s.ich.x, y: s.ich.y }, ziel = ort(d.karte, 'flugplatz');
    const mit = s.listen.eigene.filter((f) => lebt(f) && nah(f, von, 260) && (f.auftrag.typ === 'folgen' || (f.auftrag.typ === 'produzieren' && s.markt.felder.get(f.auftrag.feld)?.karte === d.karte)));
    for (const [i, f] of [s.ich, ...mit].entries()) { const p = freierPunkt(d.karte, ziel.x + (i % 5) * 26 - 52, ziel.y + 20 + Math.floor(i / 5) * 26); f.karte = d.karte; f.x = p.x; f.y = p.y; f.k.pfad.length = 0; f.k.ziel = null; }
    s.zaehlen('reisen', 1, { karte: d.karte });
    return ja(`Gelandet: ${KARTEN[d.karte].name}.`);
  },
  sagen(s, d) { const t = text(d.text, 80); if (!t) return nein(''); s.ich.spruch = t; s.ich.k.spruchBis = s.zeit + 6; return ja(); },
  klan(s, d) {
    const n = d.name === null ? null : klanName(d.name) || undefined;
    if (n === undefined) return nein('Der Klan braucht einen Namen.');
    s.klan = n;
    return ja(n ? `Du gehörst jetzt zum Klan ${n}.` : 'Du bist jetzt ohne Klan.');
  },
  entscheiden(s, d) { return s.entscheiden(d.wahl); },
};

/** Zu Hause oder im Unterschlupf: Ware liegt da, wo man sie hingelegt hat. */
export const lagerBei = (s, karte) => (karte === 'stadt' ? [s.konto, 'lagerWare'] : [s.markt.auslandsware, karte]);
function umlagern(s, d, richtung, test) {
  const { konto } = s;
  if (!nah(s.ich, { ...heim(s, s.ich.karte), karte: s.ich.karte }, ORT_NAH) || s.schicht) return nein(s.ich.karte === 'stadt' ? 'Dafür musst du nach Hause.' : 'Dafür musst du in den Unterschlupf.');
  const grenze = (x, da) => (x === undefined ? 0 : ganz(x, 0, Math.floor(da), 0));
  const geld = grenze(d.geld, richtung > 0 ? konto.geld : konto.lagerGeld);
  const [lager, feld] = lagerBei(s, s.ich.karte), sorte = istSorte(d.sorte) ? d.sorte : null;
  let ware = grenze(d.ware, richtung > 0 ? davon(konto, sorte) : Math.min(davon(lager, sorte, feld), passen(konto, s.maxWare, sorte ?? mischung(lager, feld))));
  const zuVoll = richtung > 0 && feld === 'lagerWare' && ware > 0 && !heimFrei(s, sorte ?? mischung(konto));
  if (richtung > 0 && feld === 'lagerWare') ware = Math.min(ware, heimFrei(s, sorte ?? mischung(konto)));
  if (!geld && !ware) return nein(zuVoll ? 'Zu Hause ist kein Platz mehr.' : richtung > 0 ? 'Nichts zum Einlagern.' : 'Nichts zum Mitnehmen.');
  if (test) return ja();
  if (richtung > 0) umladen(konto, lager, ware, { sorte, nachFeld: feld }); else umladen(lager, konto, ware, { sorte, feld });
  konto.geld = rund(konto.geld - geld * richtung, 2); konto.lagerGeld = rund(konto.lagerGeld + geld * richtung, 2);
  return ja([geld && dollar(geld), ware && `${ware} Pakete${sorte && sorte !== 'schnee' ? ` ${SORTEN[sorte].name}` : ''}`].filter(Boolean).join(' und ') + (richtung > 0 ? ' eingelagert.' : ' mitgenommen.'));
}

const mitSorte = (d) => (istSorte(d.sorte) ? { sorte: d.sorte } : {});
export function befehl(s, typ, daten) {
  if (typeof typ !== 'string') return nein('Das geht nicht.');
  const d = istObjekt(daten) ? daten : {};
  if (!lebt(s.ich) && !['entscheiden', 'klan', 'auftrag'].includes(typ)) return nein('Du liegst am Boden.');
  // `verkaufen` und `klan` gehören hierher; alles, was hier unbekannt ist, bieten wir den Nachbarn an.
  if (Object.hasOwn(BEFEHLE, typ)) return BEFEHLE[typ](s, d, false);
  if (s.schicht) return nein('Erst die Schicht beenden.');
  for (const nachbar of [s.fahren, s.logistik, s.markt, s.finanzen, s.rivalen, s.spitzel, s.kreise, s.bewohner]) {
    const r = nachbar.befehl?.(typ, d);
    if (istObjekt(r)) return { ...r, ok: Boolean(r.ok), text: String(r.text ?? '') };
  }
  return nein('Das geht nicht.');
}

// --- Was geht hier gerade? ---

const HANDLUNG_ZU = {
  anheuern: 'reden', fragen: 'reden', botschaft: 'reden', drohen: 'reden', einsammeln: 'holen', wareNehmen: 'holen', entnehmen: 'holen', lagerHolen: 'holen', plantageHolen: 'holen', klubKasse: 'holen',
  wareGeben: 'bringen', waffeGeben: 'bringen', lagern: 'bringen', lagerBringen: 'bringen', wareKaufen: 'kaufen', waffeKaufen: 'kaufen', praemie: 'bezahlen', lohn: 'bezahlen', bestechen: 'bezahlen', lasterSchutz: 'bezahlen', revierSchmieren: 'bezahlen',
  angreifen: 'angreifen', verkaufenAn: 'verkaufen', informant: 'bezahlen', dienst: 'bezahlen', senderBieten: 'bezahlen', ueberfallen: 'angreifen',
};

/** Derselbe Knopf als Schritt für eine Liste, oder null, wenn man es selbst tun muss. */
export function alsSchritt(befehl, d) {
  const z = d.figur ? { figur: d.figur } : null;
  switch (befehl) {
    case 'angreifen': return z && { handlung: 'angreifen', ziel: z };
    case 'verkaufenAn': return z && { handlung: 'verkaufen', ziel: z, ...(d.sorte && { sorte: d.sorte }) };
    case 'anheuern': return { handlung: 'reden', was: 'anheuern', als: d.als, ziel: z };
    case 'fragen': return z && ({ handlung: 'reden', was: 'fragen', thema: d.thema, betrag: d.betrag, ziel: z });
    case 'einsammeln': return { handlung: 'holen', was: 'geld', ziel: z };
    case 'wareNehmen': return { handlung: 'holen', was: 'ware', ...mitSorte(d), ziel: z };
    case 'wareGeben': return { handlung: 'bringen', was: 'ware', ...mitSorte(d), ...(d.menge && { menge: d.menge }), ziel: z };
    case 'wareKaufen': return { handlung: 'kaufen', was: 'ware', ...mitSorte(d), ziel: { ort: 'kontakt' } };
    case 'waffeKaufen': return { handlung: 'kaufen', was: d.waffe, menge: 1, ziel: { ort: 'waffen' } };
    case 'praemie': return { handlung: 'bezahlen', betrag: d.betrag, ziel: z };
    case 'informant': return z && { handlung: 'bezahlen', zweck: 'informant', betrag: d.lohnProTag, ziel: z };
    case 'senderBieten': return { handlung: 'bezahlen', zweck: 'sender', betrag: d.betrag, ziel: { ort: d.sender === 'pirat' ? 'pirat' : 'radio' } };
    case 'bestechen': return { handlung: 'bezahlen', ziel: { ort: BESTECHUNG[d.ziel].ort } };
    case 'lasterSchutz': return { handlung: 'bezahlen', was: 'laster', ziel: { ort: 'polizei' } };
    case 'revierSchmieren': return { handlung: 'bezahlen', was: 'revier', viertel: d.viertel, ziel: { ort: 'polizei' } };
    case 'beliefern': return d.taeglich ? null : { handlung: 'bringen', was: 'ware', ...(d.menge && { menge: d.menge }), ziel: { ort: d.ort } };
    case 'wirtKasse': return { handlung: 'holen', was: 'geld', ziel: { ort: d.ort } };
    case 'klubKasse': return { handlung: 'holen', was: 'geld', ziel: { ort: 'klub' } };
    case 'lagerHolen': return { handlung: 'holen', was: 'ware', ziel: { platz: d.platz } };
    case 'lagerBringen': return { handlung: 'bringen', was: 'ware', ziel: { platz: d.platz } };
    case 'einkaufen': { const l = LIEFERANTEN[d.lieferant]; return l && !d.lager ? { handlung: 'kaufen', was: 'ware', sorte: l.sorte, ziel: { ort: l.ort, karte: l.karte } } : null; }
    default: return null;
  }
}

export function moeglich(s, id) {
  const liste = [];
  const dazu = (b, daten, t, mehr = {}) => {
    const r = BEFEHLE[b]?.(s, daten, true) ?? { ok: true }, e = { befehl: b, daten, text: t };
    if (r.preis !== undefined) Object.assign(e, { preis: r.preis, zahlart: r.zahlart ?? 'bar' });
    if (!r.ok) e.gesperrt = r.text;
    liste.push(Object.assign(e, mehr));
  };
  if (typeof id !== 'string') return liste;
  const tuer = id;
  id = id === s.heim.tuer ? 'versteck' : ortsart(id);
  const f = id === 'ich' || id === s.ich.id ? s.ich : s.figur(id);
  if (f === s.ich) moeglichIch(s, dazu);
  else if (istEigen(f)) moeglichEigen(s, f, dazu);
  else if (f?.netz) moeglichFremd(s, f, dazu);
  else if (f?.art === 'passant') {
    if (f.verletzt) dazu('helfen', { figur: id }, 'Helfen');
    else if (!f.mannschaft) {
      dazu('verkaufenAn', { figur: id }, 'Schnee anbieten');
      for (const [als, name] of Object.entries(BERUF)) dazu('anheuern', { figur: id, als }, `Als ${name} anheuern`);
    }
    if (gewoehnlich(f)) dazu('angreifen', { figur: id }, `${f.name} angreifen`);
  } else if (f?.art === 'rivale' || f?.art === 'raeuber') {
    if (f.art === 'rivale' && f.auftrag.typ !== 'angriff') dazu('drohen', { figur: id, betrag: 200 }, 'Schutzgeld verlangen (200 $)');
    dazu('angreifen', { figur: id }, 'Angreifen');
  }
  else if (f?.art === 'polizist' && !f.k.zivil) dazu('polizeiSchutz', { figur: id, tage: 1 }, 'Begleitschutz für einen Tag');
  else if (s.loecher.some((l) => l.id === id)) moeglichGeld(s, id, dazu);
  else if (platzDaten(id)) { moeglichBau(s, id, dazu); moeglichGeld(s, id, dazu); if (s.zustaendig.has(id)) dazu('zustaendig', { ziel: id, figur: null }, 'Selbst darum kümmern'); }
  else if (ort(s.ich.karte, id)) {
    if (STEGE.includes(tuer) && s.ich.karte === 'stadt') {
      if (!halleDa(s, tuer)) dazu('halleBauen', { ort: tuer }, 'Halle bauen');
      else {
        const x = regler('menge', 'g', 50, [bootFrei(s, tuer), s.logistik.frei(tuer) < bootLadung(s, tuer) ? 'Mehr passt nicht in die Halle.' : 'Mehr passt nicht ins Boot. Bau es aus.'], [s.konto.geld / bootsPreis(s, tuer), OHNE_GELD]);
        Object.assign(x.regler, { min: Math.min(BOOT_AB, x.regler.max), stueckpreis: bootsPreis(s, tuer), etwa: false });
        x.regler.vorgabe = Math.max(x.regler.min, x.regler.vorgabe);
        if (hatBoot(s, tuer)) {
          dazu('bootBestellen', { ort: tuer, menge: x.regler.vorgabe }, 'Ware mit dem Boot bestellen', x);
          if (automatik(s, tuer)) dazu('bootAuto', { ort: tuer, an: false }, 'Boot: nicht mehr von allein holen');
          else { const y = regler('menge', 'g', bootLadung(s, tuer), [hallenPlatz(s, tuer), 'Mehr passt nicht in die Halle.']); Object.assign(y.regler, { min: BOOT_AB, knopf: 'Einstellen', hinweis: 'So viel soll immer in der Halle liegen. Bezahlt wird mit dem Bargeld dort und zu Hause.' }); dazu('bootAuto', { ort: tuer, menge: y.regler.vorgabe }, 'Boot holt von allein Ware', y); }
        }
        const da = Math.floor(s.logistik.vorrat(tuer)), v = regler('menge', 'g', da, [da, 'Mehr liegt nicht in der Halle.']);
        v.regler.min = Math.min(10, da);
        if (da) Object.assign(v.regler, { knopf: 'Verkaufen', hinweis: `Alles bringt etwa ${dollar(grossErloes(s, s.logistik.mischungVon(tuer)))}.` });
        dazu('stegVerkaufen', { ort: tuer, menge: da }, 'Im Großen verkaufen', v);
        if (s.wege.abgabe?.[tuer] !== undefined) dazu('stegAbgabe', { ort: tuer, an: false }, 'Großabnehmer: nicht mehr von allein');
        else { const b = regler('menge', 'g', hallenPlatz(s, tuer) / 4, [hallenPlatz(s, tuer), 'Mehr passt nicht in die Halle.']); Object.assign(b.regler, { min: 10, knopf: 'Abmachen', hinweis: 'So viel bleibt immer in der Halle.' }); dazu('stegAbgabe', { ort: tuer, menge: b.regler.vorgabe }, 'Überschuss jeden Morgen verkaufen', b); }
        for (const [was, name, l] of [['halle', 'Größere Halle', HALLEN[tuer].stufen], ['boot', 'Größeres Boot', HALLEN[tuer].boot]]) {
          const n = stegStufe(s, tuer, was);
          if (!n) dazu('stegAusbauen', { ort: tuer, was }, `Boot kaufen: trägt bis ${l[0] / 10} kg`);
          else if (n < STUFEN) dazu('stegAusbauen', { ort: tuer, was }, `${name}: ${l[n] / 10} statt ${l[n - 1] / 10} kg`);
        }
      }
      if (halleDa(s, tuer) && zielhafen(s) !== tuer) dazu('hafenWaehlen', { ort: tuer }, 'Boote hier anlegen lassen');
      moeglichGeld(s, tuer, dazu);
    }
    moeglichOrt(s, id, dazu);
  }
  for (const n of [s.logistik, s.markt, s.finanzen, s.rivalen, s.spitzel, s.fahren, s.kreise, s.bewohner]) for (const e of n.moeglich?.(n === s.logistik && STEGE.includes(tuer) ? tuer : id) ?? []) if (!(STEGE.includes(tuer) && e.befehl === 'einkaufen')) liste.push(e);   // am Steg bringt das Boot die Ware
  liste.push(...s.wohnen.moeglich(tuer));
  eindeutig(liste);
  // Ob gerade jemand hingehen könnte, hängt nicht davon ab, wo der Spieler steht.
  const frei = s.listen.eigene.some((g) => lebt(g));
  for (const e of liste) {
    if (Object.hasOwn(HANDLUNG_ZU, e.befehl)) e.handlung ??= HANDLUNG_ZU[e.befehl];
    // Die Wache nimmt Geld für die Laster erst von meinen Leuten, wenn ich einmal selbst da war
    const st = frei && e.handlung && (e.befehl !== 'lasterSchutz' || s.gunst.lasterKennt) ? schrittPruefen(alsSchritt(e.befehl, e.daten) ?? {}) : null;
    e.schickbar = Boolean(st);
    if (st) e.schritt = st;
  }
  return liste;
}

const OHNE_GELD = 'Mehr Geld hast du nicht dabei.', OHNE_WARE = 'Mehr hast du nicht dabei.', ZU_VIEL = 'Mehr kannst du nicht tragen.', NICHT_DA = 'Mehr ist nicht da.';
/**
 * Zwei Knöpfe dürfen nie gleich heißen (die Oberfläche führt sie nach Befehl und Name): gleiche bekommen eine Nummer.
 * Verglichen wird wie auf dem Knopf, ohne Menge und Klammer. Mengenstufen derselben Ware fasst die Oberfläche selbst zusammen.
 */
function eindeutig(liste) {
  const da = new Map();
  for (const e of liste) {
    if (['praemie', 'wareKaufen', 'einkaufen'].includes(e.befehl) && !e.daten.lager) continue;
    const name = `${e.befehl}|${e.regler ? e.text.replace(/\s*\([^)]*\)$/, '') : e.text}`, n = (da.get(name) ?? 0) + 1;
    da.set(name, n);
    if (n > 1) e.text = `${e.text} · Nr. ${n}`;
  }
}

/** Womit ich angreife: was in der Hand ist, sonst die beste Waffe aus dem Vorrat. */
const zurHand = (s) => (s.ich.waffe !== 'keine' ? s.ich.waffe : ['mp', 'pistole', 'messer'].find((w) => s.waffen[w] > 0) ?? 'keine');

/** Schieberegler für einen Eintrag: die kleinste Grenze gilt, `grund` sagt, warum dort Schluss ist. Ware in Paketen, gezeigt in Gramm. */
function regler(feld, einheit, vorgabe, ...grenzen) {
  const [max, grund] = grenzen.reduce((a, b) => (b[0] < a[0] ? b : a)), m = Math.max(0, Math.floor(max)), min = Math.min(m, einheit === '$' && m >= 10 ? 10 : 1);
  return { regler: { feld, min, max: m, schritt: 1, vorgabe: Math.max(min, Math.min(m, Math.floor(vorgabe))), einheit, grund } };
}

function geldUmlegen(s, d, richtung, test) {
  const o = geldOrt(s, d.platz), { konto } = s;
  if (!o || o.haus) return nein('Hier kann kein Geld liegen.');
  if (o.loch && s.fahren?.auto) return nein('Steig erst aus.');
  if (!nah(s.ich, o.punkt, ORT_NAH + 60)) return nein('Dafür musst du hingehen.');
  const max = Math.floor(richtung > 0 ? Math.min(konto.geld, o.platz - o.da) : o.da), n = ganz(d.menge, 0, max, max);
  if (n < 1) return nein(richtung < 0 ? 'Hier liegt kein Geld.' : konto.geld < 1 ? 'Du hast kein Bargeld dabei.' : 'Mehr Geld passt hier nicht hinein.');
  if (test) return ja();
  if (richtung > 0) geldRein(s, d.platz, n); else geldRaus(s, d.platz, n);
  konto.geld = rund(konto.geld - n * richtung, 2);
  return ja(`${dollar(n)} ${richtung > 0 ? 'versteckt' : o.loch ? 'ausgegraben' : 'mitgenommen'}.`);
}
function moeglichGeld(s, id, dazu) {
  const o = geldOrt(s, id);
  if (!o || o.haus) return;
  const rein = regler('menge', '$', s.konto.geld, [s.konto.geld, OHNE_GELD], [o.platz - o.da, 'Mehr passt hier nicht hinein.']), raus = regler('menge', '$', o.da, [o.da, NICHT_DA]);
  rein.regler.knopf = 'Verstecken'; raus.regler.knopf = 'Mitnehmen';
  dazu('geldLagern', { platz: id, menge: rein.regler.vorgabe }, o.loch ? 'Noch mehr vergraben' : 'Geld hier verstecken', rein);
  if (o.da >= 1) dazu('geldAbholen', { platz: id, menge: raus.regler.vorgabe }, o.loch ? 'Geld ausgraben' : 'Geld mitnehmen', raus);
}

function moeglichIch(s, dazu) {
  if (s.konto.geld >= 100) {
    const x = regler('menge', '$', s.konto.geld, [s.konto.geld, OHNE_GELD], [LOCH, 'Mehr passt nicht in ein Loch.']);
    Object.assign(x.regler, { min: 100, knopf: 'Vergraben' });
    dazu('geldVergraben', { menge: x.regler.vorgabe }, 'Geld hier vergraben', x);
  }
  for (const w of Object.keys(WAFFEN)) if (w !== s.ich.waffe && (w === 'keine' || s.waffen[w] > 0)) dazu('waffeGeben', { figur: 'ich', waffe: w }, w === 'keine' ? 'Waffe wegstecken' : `${WAFFEN[w].name} anlegen`);
}

function moeglichEigen(s, f, dazu) {
  const figur = f.id;
  dazu('umbenennen', { figur }, 'Umbenennen');
  if (f.art === 'kaempfer' || s.bewohner.mannschaften.wacht(figur)) dazu('vertreiben', { figur, an: !f.vertreibt }, f.vertreibt ? 'Fremde Dealer in Ruhe lassen' : 'Fremde Dealer angreifen');
  if (f.art === 'kaempfer' || f.waffe !== 'keine') dazu('auftrag', { figur, auftrag: { typ: 'streife' } }, 'Streife gehen');
  if (!lebt(f) || f.leben < f.maxLeben * 0.95) dazu('versorgen', { figur }, 'Verarzten');
  if (f.forderung) { const wieviel = f.art === 'dealer' ? `${f.forderung} %` : `${f.forderung} $ am Tag`; dazu('lohn', { figur, annehmen: true }, `Forderung annehmen (${wieviel})`); dazu('lohn', { figur, annehmen: false }, 'Forderung ablehnen'); }
  dazu('einsammeln', { figur }, `Kassieren (${dollar(Math.floor(f.geld))})`);
  dazu('wareGeben', { figur }, 'Ware geben', regler('menge', 'g', 5, [s.konto.ware, OHNE_WARE], [passen(f, traglast(f), mischung(s.konto)), `Mehr kann ${f.name} nicht tragen.`]));
  if (f.ware >= 1) dazu('wareNehmen', { figur }, `Ware nehmen (${Math.floor(f.ware)})`, regler('menge', 'g', f.ware, [f.ware, NICHT_DA], [passen(s.konto, s.maxWare, mischung(f)), ZU_VIEL]));
  dazu('praemie', { figur, betrag: 50 }, 'Prämie geben', regler('betrag', '$', 50, [1000, 'Mehr wäre zu auffällig.'], [s.konto.geld, OHNE_GELD]));
  for (const w of Object.keys(WAFFEN)) if (w !== f.waffe && (w === 'keine' ? f.waffe !== 'keine' : s.waffen[w] > 0)) dazu('waffeGeben', { figur, waffe: w }, w === 'keine' ? 'Waffe abnehmen' : `${WAFFEN[w].name} geben`);
  if (f.art === 'laeufer' && !f.vorarbeiter) dazu('befoerdern', { figur }, 'Zum Manager machen, plant selbst');
  dazu('auftrag', { figur, auftrag: { typ: 'folgen' } }, 'Folge mir');
  dazu('auftrag', { figur, auftrag: { typ: 'warten' } }, f.vorarbeiter ? 'Selbst planen lassen' : 'Warte hier');
  if (f.art === 'arbeiter') {
    dazu('auftrag', { figur, auftrag: { typ: 'produzieren' } }, 'Auf dem Feld arbeiten');
    for (const [platz, b] of s.bauten) if (b.besitzer === 'ich' && ['lager', 'hotel', 'labor'].includes(b.art)) dazu('auftrag', { figur, auftrag: { typ: 'produzieren', platz } }, `Arbeiten: ${s.bauname(platz)}`);
  }
  for (const [platz, b] of s.bauten) if (b.besitzer === 'ich' && !s.zustaendig.has(platz) && !f.vorarbeiter && f.karte === 'stadt' && nah(platzDaten(platz), s.ich, 400)) dazu('zustaendig', { ziel: platz, figur }, `Kümmert sich: ${s.bauname(platz)}`);
  dazu('entlassen', { figur }, 'Entlassen');
  if (eigenesOpfer(s, f)) dazu('angreifen', { figur }, `${f.name} angreifen`);
}

function moeglichFremd(s, f, dazu) {
  const an = f.netz;
  if (f.art !== 'spieler') { if (zurHand(s) !== 'keine' && !s.imKlan(an)) dazu('angreifen', { figur: f.id }, 'Angreifen'); return; }
  dazu('drohen', { an, betrag: 200 }, 'Schutzgeld verlangen (200 $)');
  if (zurHand(s) !== 'keine' && !s.imKlan(an)) dazu('angreifen', { figur: f.id }, 'Angreifen');
  if (s.konto.geld >= 1) dazu('uebergeben', { an, geld: Math.min(100, Math.floor(s.konto.geld)) }, 'Geld geben', regler('geld', '$', 100, [s.konto.geld, OHNE_GELD]));
  if (s.konto.ware >= 1) dazu('uebergeben', { an, ware: Math.floor(s.konto.ware) }, 'Ware geben', regler('ware', 'g', 1, [s.konto.ware, OHNE_WARE]));
}

function moeglichOrt(s, id, dazu) {
  const { konto } = s;
  if (id === 'versteck') {
    dazu('lagern', { geld: Math.floor(konto.geld), ware: Math.floor(konto.ware) }, 'Alles einlagern');
    if (s.ich.karte === 'stadt' && s.faellig().some((x) => x.id === 'miete' && x.inTagen < 2)) dazu('mieteZahlen', {}, 'Miete zahlen');
    for (const w of Object.keys(WAFFEN)) if (w !== s.ich.waffe && (w === 'keine' || s.waffen[w] > 0)) dazu('waffeGeben', { figur: 'ich', waffe: w }, w === 'keine' ? `${WAFFEN[s.ich.waffe].name} ablegen` : `${WAFFEN[w].name} nehmen`);
    const [lager, feld] = lagerBei(s, s.ich.karte), da = Math.floor(lager[feld]), mix = mischung(lager, feld), arten = ALLE_SORTEN.filter((a) => mix[a] >= 1);
    if (da >= 1) dazu('entnehmen', { ware: da }, `Ware mitnehmen (${da} da)`, regler('ware', 'g', da, [da, NICHT_DA], [passen(konto, s.maxWare, mix), ZU_VIEL]));
    if (arten.length > 1) for (const a of arten) dazu('entnehmen', { ware: Math.floor(mix[a]), sorte: a }, `Nur ${SORTEN[a].name} mitnehmen (${Math.floor(mix[a])} da)`);
    if (konto.lagerGeld >= 1) dazu('entnehmen', { geld: Math.floor(konto.lagerGeld) }, `Geld mitnehmen (${dollar(Math.floor(konto.lagerGeld))} da)`, regler('geld', '$', konto.lagerGeld, [konto.lagerGeld, NICHT_DA]));
    if (s.ich.karte === 'stadt') {
      if (s.versteck < VERSTECK.length - 1) dazu('versteckAusbauen', {}, `Zuhause ausbauen (Platz für ${VERSTECK[s.versteck + 1].leute} Leute und ${dollar(VERSTECK[s.versteck + 1].geld)})`);
      if (!s.versteck) dazu('versteckAusbauen', { zahlart: 'bar' }, `Den Nachbarn bar ausbauen lassen (Platz für ${VERSTECK[1].leute} Leute)`);
      const offen = Math.max(0, waschgrenze(s) - s.gewaschenHeute), b = Math.floor(konto.geld + konto.lagerGeld);
      if (waschgrenze(s)) dazu('waschen', { betrag: Math.min(offen, b) }, `Unauffällig waschen (heute noch ${dollar(offen)})`, regler('betrag', '$', Math.min(offen, b), [offen, 'Mehr geht heute nicht.'], [b, 'Mehr Bargeld hast du nicht.']));
      if (b >= 100) dazu('waschen', { betrag: Math.min(b, 5000), eilig: true }, 'Eilig waschen (35 % weg, fällt auf)', regler('betrag', '$', Math.min(b, 1000), [5000, 'Mehr geht nicht auf einmal.'], [b, 'Mehr Bargeld hast du nicht.']));
    }
  } else if (id === 'kontakt') {
    for (const [lid, sorte] of [['hafen', 'schnee'], ['garten', 'gras']]) {
      if (!s.markt.gibtEs(lid)) continue;
      const q = angebot(s, lid, AUF_EINMAL, konto.geld), da = angebot(s, lid, AUF_EINMAL, Infinity), preis = da.menge ? da.summe / da.menge : s.einkaufspreis;
      const r = regler('menge', 'g', 5, [AUF_EINMAL, 'Mehr als 2 kg gibt es nicht auf einmal.'], [q.summe > konto.geld ? 0 : q.menge, OHNE_GELD], [da.menge, 'Mehr hat er heute nicht.'], [passen(konto, s.maxWare, sorte), ZU_VIEL]);
      r.regler.stueckpreis = rund(preis, 2);
      dazu('wareKaufen', { menge: Math.max(1, r.regler.vorgabe), ...(sorte !== 'schnee' && { sorte }) }, `${SORTEN[sorte].name} kaufen`, r);
    }
  } else if (id === 'waffen') for (const w of ['messer', 'pistole', 'mp']) dazu('waffeKaufen', { waffe: w }, `${WAFFEN[w].name} kaufen`);
  else if (id === 'laden') dazu('arbeiten', {}, `Eine Schicht arbeiten (${schichtLohn(s)} $ aufs Konto)`);
  else if (id === 'klub') {
    if (s.klub.stufe) dazu('klubKasse', {}, `Kasse abholen (${dollar(Math.floor(s.klub.kasse))})`);
    if (s.klub.stufe < 3) dazu('klubAusbauen', {}, s.klub.stufe ? `Klub ausbauen auf Stufe ${s.klub.stufe + 1}` : 'Klub kaufen');
  } else if (id === 'polizei') {
    dazu('polizeiJagd', {}, 'Fremde Dealer holen lassen');
    if ([...s.logistik.fahrzeuge.values()].some((x) => x.besitzer === 'ich' && !x.reise)) dazu('lasterSchutz', {}, 'Laster durchwinken lassen');
    dazu('bestechen', { ziel: 'polizei' }, 'Den Wachleiter bezahlen');
    for (const v of s.gebiete.keys()) if (s.listen.eigene.some((f) => f.art === 'dealer' && f.auftrag.viertel === v)) dazu('revierSchmieren', { viertel: v }, `Revier ${viertelName(v)} schmieren`);
    dazu('polizeiSchutz', { figur: 'ich', tage: 1 }, 'Begleitschutz für einen Tag');
    for (const h of s.haft) dazu('freikaufen', { figur: h.id }, `Kaution für ${h.name}`);
  } else if (id === 'kaserne' && s.ich.karte === 'stadt') dazu('bestechen', { ziel: 'militaer' }, 'Den Kommandanten bezahlen');
  else if (id === 'rathaus') dazu('bestechen', { ziel: 'politik' }, `Einen Politiker kaufen (${s.gunst.politik} von ${POLITIK_MAX})`);
  else if (id === 'labor') dazu('plantageHolen', {}, `Ware mitnehmen (${Math.floor(s.markt.auslandsware[s.ich.karte] ?? 0)} da)`);
  if (id === 'flugplatz') {
    for (const karte of Object.keys(KARTEN)) if (karte !== s.ich.karte) dazu('reisen', { karte }, karte === 'stadt' ? 'Nach Hause fliegen' : `Nach ${KARTEN[karte].name} fliegen`);
    if (s.ich.karte === 'stadt') dazu('filiale', {}, `Niederlassung in ${stadtName(s.filialen)} gründen`);
  }
  for (const w of ['flugzeug']) if (WEGE[w].ort === id && s.ich.karte === 'stadt' && s.wege[w] < 3) dazu('wegAusbauen', { art: w }, `${s.wege[w] ? 'Größere Dauerlieferung' : 'Dauerlieferung'} mit dem ${WEGE[w].name} (${WEGE[w].stufen[s.wege[w]].menge} Pakete)`);
  if (Object.hasOwn(UEBERFALL, id) && s.ich.karte === 'stadt') dazu('ueberfallen', { ort: id }, `${UEBERFALL[id].name} überfallen`);
}

// --- Menü einer eigenen Person ---

const TEXTE = { kaufen: 'Kaufen', bringen: 'Bringen', holen: 'Holen', bezahlen: 'Bezahlen', reden: 'Reden', verkaufen: 'Verkaufen', beschuetzen: 'Beschützen', angreifen: 'Angreifen', beobachten: 'Beobachten' };

/** Die neun Handlungen einer eigenen Person mit Zielvorschlägen, der sinnvollste zuerst. */
export function handlungenFuer(s, figurId) {
  const f = eigen(s, figurId);
  if (!f) return [];
  const stadt = f.karte === 'stadt', nahe = (g) => g.karte === f.karte && lebt(g), sortiert = (l) => l.sort((a, b) => abstand(a, f) - abstand(b, f)).slice(0, 6);
  const dealer = s.listen.eigene.filter((g) => g.art === 'dealer' && g.rolle !== 'fuehrer' && g !== f && nahe(g)), figur = (g, extra) => ({ id: g.id, text: g.name, ...extra });
  const fremde = [...s.fremde.values()].flatMap((p) => (Array.isArray(p?.figuren) ? p.figuren : [])).filter((g) => g.art === 'spieler' && nahe(g));
  const passanten = sortiert([...s.figuren.values()].filter((g) => g.art === 'passant' && nahe(g) && nah(g, f, 900)));
  const gegner = sortiert([...s.figuren.values()].filter((g) => (g.art === 'rivale' || g.art === 'raeuber') && nahe(g) && nah(g, f, 900)));
  const viertel = [...s.gebiete].map(([id, g]) => ({ id, art: 'viertel', text: viertelName(id), besitzer: g.besitzer }));
  const o = (id, extra) => ({ id, art: 'ort', text: ort(f.karte, id)?.name ?? id, ...extra });
  // Lokale, die Ware nehmen: die mit Absprache zuerst, dann die nächsten
  const lokale = stadt ? [...s.bewohner.wirte.lokale.values()].filter((l) => l.will).sort((a, b) => !!b.vertrag - !!a.vertrag || abstand(a.ort, f) - abstand(b.ort, f)) : [];
  const lokal = (l, schritt) => ({ id: l.id, art: 'ort', text: l.ort.name, schritt: { ...schritt, ziel: { ort: l.id } } });
  // Bank und die nächsten Automaten, die heute noch etwas hergeben
  const geldstellen = !stadt || s.finanzen.abhebbar < 20 ? [] : ['bank', ...Object.keys(KARTEN.stadt.orte).filter((id) => istAutomat(id) && s.finanzen.automatFrei(id) >= 20).sort((a, b) => abstand(ort('stadt', a), f) - abstand(ort('stadt', b), f)).slice(0, 2)].map((id) => o(id, { schritt: { handlung: 'holen', ziel: { ort: id }, was: 'geld' } }));
  const ziele = {
    kaufen: stadt ? [...Object.entries(LIEFERANTEN).filter(([id, l]) => l.sorte && s.markt.gibtEs(id) && (l.karte === 'stadt' || (l.karte && s.kannAusland))).map(([lid, l]) => ({ id: l.ort === 'kontakt' && lid !== 'hafen' ? `kontakt:${lid}` : l.ort, art: 'ort', text: s.dreiWaren ? `${l.name}: ${SORTEN[l.sorte].name}` : l.name, schritt: { handlung: 'kaufen', ziel: { ort: l.ort, karte: l.karte }, was: 'ware', sorte: l.sorte } })), ...['messer', 'pistole', 'mp'].map((w) => o('waffen', { text: WAFFEN[w].name, schritt: { handlung: 'kaufen', ziel: { ort: 'waffen' }, was: w, menge: 1 } }))] : [],
    bringen: [...sortiert(dealer.filter((g) => g.ware < 8)).map((g) => figur(g, { schritt: { handlung: 'bringen', ziel: { figur: g.id }, was: 'ware' } })), o('versteck', { schritt: { handlung: 'bringen', ziel: { ort: 'versteck' }, was: f.geld >= 1 ? 'geld' : 'ware' } }), ...lokale.map((l) => lokal(l, { handlung: 'bringen', was: 'ware', menge: Math.max(1, s.bewohner.wirte.bedarf(l.id)) }))],
    holen: [...dealer.filter((g) => g.geld >= 1).sort((a, b) => b.geld - a.geld).slice(0, 6).map((g) => figur(g, { text: `${g.name} (${dollar(Math.floor(g.geld))})`, schritt: { handlung: 'holen', ziel: { figur: g.id }, was: 'geld' } })), ...(s.klub.stufe && stadt ? [o('klub', { schritt: { handlung: 'holen', ziel: { ort: 'klub' }, was: 'geld' } })] : []), o('versteck', { schritt: { handlung: 'holen', ziel: { ort: 'versteck' }, was: 'ware' } }), ...geldstellen, ...lokale.filter((l) => (l.wer === 'ich' || l.offen >= 1) && !(l.id === 'klub' && s.klub.stufe)).map((l) => lokal(l, { handlung: 'holen', was: 'geld' }))],
    bezahlen: stadt ? [...(s.spitzel.informanten ? [...s.spitzel.informanten].slice(0, 4).filter(([id]) => s.figuren.has(id)).map(([id, i]) => ({ id, text: i.name, schritt: { handlung: 'bezahlen', ziel: { figur: id }, zweck: 'informant', betrag: i.lohnProTag } })) : []), ...['polizei', 'kaserne', 'rathaus'].map((id) => o(id, { schritt: { handlung: 'bezahlen', ziel: { ort: id } } }))] : [],
    reden: [...fremde.map((g) => figur(g, { schritt: { handlung: 'reden', was: 'botschaft', ziel: { figur: g.id }, text: '' } })), ...passanten.map((g) => figur(g, { schritt: { handlung: 'reden', was: 'anheuern', als: 'dealer', ziel: { figur: g.id } } }))],
    verkaufen: f.art === 'dealer' && f.rolle !== 'fuehrer' && stadt ? viertel.map((v) => ({ ...v, wert: s.markt.preisVon(v.id) * (s.listen.eigene.some((g) => g !== f && g.auftrag.viertel === v.id) ? 0.7 : 1) * (v.besitzer === 'ich' ? 1.3 : v.besitzer ? 0.6 : 1) })).sort((a, b) => b.wert - a.wert).map(({ wert: _, ...v }) => ({ ...v, schritt: { handlung: 'verkaufen', ziel: { viertel: v.id } } })) : [],
    beschuetzen: [figur(s.ich, { id: 'ich', text: 'Mich', schritt: { handlung: 'beschuetzen', ziel: { figur: 'ich' } } }), ...sortiert([...dealer]).map((g) => figur(g, { schritt: { handlung: 'beschuetzen', ziel: { figur: g.id } } })), ...(stadt ? [...s.bauten].filter(([, b]) => b.besitzer === 'ich').slice(0, 6).map(([id]) => ({ id, art: 'platz', text: s.bauname(id), schritt: { handlung: 'beschuetzen', ziel: { platz: id } } })) : [])],
    angreifen: [...gegner.map((g) => figur(g, { schritt: { handlung: 'angreifen', ziel: { figur: g.id } } })), ...(stadt ? viertel.filter((v) => v.besitzer && v.besitzer !== 'ich').map((v) => ({ ...v, schritt: { handlung: 'angreifen', ziel: { viertel: v.id } } })) : [])],
    beobachten: [...[...fremde, ...gegner].map((g) => figur(g, { schritt: { handlung: 'beobachten', ziel: { figur: g.id } } })), ...(stadt ? viertel.map((v) => ({ ...v, schritt: { handlung: 'beobachten', ziel: { viertel: v.id } } })) : [])],
  };
  const grund = { verkaufen: f.art === 'dealer' && f.rolle !== 'fuehrer' ? null : `${f.name} ist kein Dealer.`, angreifen: f.waffe === 'keine' && f.art !== 'kaempfer' ? `${f.name} hat keine Waffe.${s.ich.waffe !== 'keine' || Object.values(s.waffen).some((n) => n > 0) ? ' Gib zuerst eine.' : ''}` : null };
  return HANDLUNGEN.map((handlung) => {
    const l = ziele[handlung].map(({ besitzer: _, ...z }, i) => ({ art: 'figur', ...z, vorschlag: i === 0 })), gesperrt = !lebt(f) ? `${f.name} liegt am Boden.` : grund[handlung] ?? (l.length ? null : 'Gerade kein Ziel in der Nähe.');
    return { handlung, text: TEXTE[handlung], ziele: l, ...(gesperrt && { gesperrt }) };
  });
}

/** Ein Satz: was tut die Person gerade? */
export function taetigkeit(s, figurId) {
  const f = eigen(s, figurId);
  if (!f) return '';
  const a = f.auftrag, n = f.name;
  if (!lebt(f)) return `${n} liegt am Boden und braucht Hilfe.`;
  if (f.pause) return `${n} ist zurückgezogen und wartet bei dir zu Hause.`;
  if (f.k.flieht > s.zeit) return `${n} ${f.karte === 'stadt' ? 'flieht zu dir nach Hause' : 'flieht in den Unterschlupf'}.`;
  if (a.typ === 'liste') {
    const st = a.schritte[a.i ?? 0];
    if (a.pauseBis > s.zeit) return `${n} wartet auf die nächste Runde.`;
    if (st?.handlung === 'warten') return `${n} ${schrittSatz(s, f, st)}.`;
    if (a.art === 'vorarbeiter' && !st) return `${n} plant die nächste Runde.`;
    if (!st) return `${n} ist auf dem Rückweg.`;
    const t = schrittSatz(s, f, st);
    const rest = a.schritte.length - (a.i ?? 0) - 1;
    return `${n} ${t}${rest > 0 ? `, dann noch ${rest} ${rest === 1 ? 'Schritt' : 'Schritte'}` : a.wiederholen ? ', dann von vorn' : a.danach === 'zurueck' ? ', dann zurück' : ''}.`;
  }
  return `${n} ${dauerSatz(s, a)}.`;
}

const zielname = (s, f, z) => (z.figur ? (z.figur === 'ich' ? 'dir' : s.figur(z.figur)?.name ?? 'jemandem') : z.ort ? ort(f.karte, z.ort)?.name ?? z.ort : z.platz ? s.bauname(z.platz) : viertelName(z.viertel));
/** Ein Listenschritt in Worten, ohne den Namen davor. */
function schrittSatz(s, f, st) {
  const z = zielname(s, f, st.ziel);
  if (st.handlung === 'warten') return `wartet${st.bis ? `, bis ${z} alles verkauft hat` : ''}`;
  return { kaufen: `kauft ein: ${z}`, bringen: `bringt ${st.was === 'geld' ? 'Geld' : Object.hasOwn(WAFFEN, st.was ?? '') ? 'eine Waffe' : 'Ware'} zu ${z}`, holen: `holt ${st.was === 'geld' ? 'Geld' : 'Ware'} ab: ${z}`, bezahlen: `bezahlt ${z}`, reden: `spricht mit ${z}`, verkaufen: `verkauft an ${z}`, beschuetzen: `geht zu ${z}`, angreifen: `greift an: ${z}`, beobachten: `beobachtet ${z}` }[st.handlung] ?? `ist bei ${z}`;
}
/** Ein Dauerauftrag in Worten. */
const dauerSatz = (s, a) => ({ folgen: 'begleitet dich', warten: 'wartet auf Anweisungen', verkaufen: `verkauft im Viertel ${viertelName(a.viertel)}`, bewachen: a.figur ? `passt auf ${s.figuren.get(a.figur)?.name ?? 'jemanden'} auf` : 'hält Wache', angreifen: `greift an: ${a.viertel ? viertelName(a.viertel) : s.figur(a.figur)?.name ?? ''}`, produzieren: a.platz ? `arbeitet: ${s.bauname(a.platz)}` : 'arbeitet auf der Plantage', verfolgen: `beschattet ${s.figur(a.figur)?.name ?? 'jemanden'}`, mitfahren: 'fährt im Laster mit', fuehren: 'führt eine Mannschaft', streife: `geht Streife: ${viertelName(a.viertel)}` }[a.typ] ?? 'tut nichts');

/** imperium.warteschlange(figurId): was die Person gerade tut und danach vorhat. */
export function warteliste(s, figurId) {
  const f = eigen(s, figurId);
  return warteschlange(s, f, (st) => schrittSatz(s, f, st), (a) => dauerSatz(s, a));
}
