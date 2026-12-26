// Aufträge, Zufallsereignisse und alle Entscheidungen, die auf eine Antwort warten.
import { AUFTRAEGE, AUFTRAG_VORLAGEN, EREIGNISSE, KAPITEL, auftragAusVorlage, betrag, einsetzen } from '../leute/geschichten.js';
import { EIGENE, dollar, ganz, istObjekt, klemme, lebt, nah, rund } from './werte.js';
import { entfernen, istEigen, stadtviertel, viertelDaten, viertelVon, waehle } from './figuren.js';
import { einflussBewegen } from './gebiete.js';
import { loesegeld, raeuberSchicken } from './gefahr.js';
import { hitzePlus, razziaPlanen, stufe } from './polizei.js';
import { geschenktePerson } from './handlungen.js';
import { gunstGeben } from './befehle.js';
import { eigeneBauten, fertig } from './bauten.js';
import { bootStufe, heimDazu } from '../handel/hallen.js';

const ja = (text = '') => ({ ok: true, text });
const nein = (text) => ({ ok: false, text });
const ALLE = new Map(AUFTRAEGE.map((a) => [a.id, a]));
const EREIGNIS = new Map(EREIGNISSE.map((e) => [e.id, e]));

// --- Aufträge ---

const bauten = (s, art) => eigeneBauten(s).filter(([, b]) => fertig(b) && (!art || b.art === art)).length;
const GEBAUT = ['wohnhaus', 'laden', 'hotel', 'spielplatz', 'schule'];
const beruf = (art) => (s) => s.listen.eigene.filter((f) => f.art === art).length;

// Ziele, die einen Bestand messen. Alles andere zählt ab Auftragsbeginn über zaehlen().
const wegStufe = (s, w) => (w === 'boot' ? bootStufe(s) : s.wege[w] ?? 0);
const BESTAND = {
  vermoegen: (s) => s.vermoegen, leute: (s) => s.listen.eigene.length, dealer: (s) => s.listen.eigene.filter((f) => f.art === 'dealer' && f.rolle !== 'fuehrer').length, laeufer: beruf('laeufer'), kaempfer: beruf('kaempfer'),
  gebiete(s, z) {
    const meine = [...s.gebiete].filter(([, g]) => g.besitzer === 'ich').map(([id]) => id);
    return z.rivale ? meine.filter((id) => viertelDaten(id).rivale === z.rivale).length : meine.length;
  },
  weg: (s, z) => wegStufe(s, z.weg),
  gebaut: (s, z) => (z.art ? bauten(s, z.art) : GEBAUT.reduce((n, a) => n + bauten(s, a), 0)),
  lager: (s) => bauten(s, 'lager'), landebahn: (s) => bauten(s, 'landebahn'),
  laster: (s) => [...(s.logistik.fahrzeuge?.values() ?? [])].filter((f) => f.besitzer === 'ich').length,
  strassen: (s) => [...(s.logistik.strassen?.values() ?? [])].reduce((a, b) => a + b, 0),
  beteiligung: (s, z) => Object.values(s.finanzen.beteiligungen ?? {}).filter((b) => b.anteil >= (z.anteil ?? 10)).length,
  informanten: (s) => s.spitzel.informanten?.size ?? 0,
  felder: (s) => s.markt.anzahlFelder, kunden: (s) => s.markt.anzahlKunden,
  ansehen: (s) => s.konto.ansehen, ruf: (s) => s.konto.ruf,
};
const rivalenViertel = (r) => stadtviertel.filter((v) => v.rivale === r).length;
const zielwert = (z) => (z.typ === 'gebiete' && z.rivale ? Math.min(z.wert, rivalenViertel(z.rivale)) : z.wert);

export function auftraegeAnlegen(s, gespeichert = {}) {
  s.auftraege = [];
  s.erledigt = new Set((Array.isArray(gespeichert.fertig) ? gespeichert.fertig : []).filter((id) => ALLE.has(id)));
  s.vorlagen = {};
  for (const v of AUFTRAG_VORLAGEN) { const n = ganz(gespeichert.vorlagen?.[v.id], 0, 500, 0); if (n) s.vorlagen[v.id] = n; }
  s.endlos = typeof gespeichert.endlos === 'string' && AUFTRAG_VORLAGEN.some((v) => v.id === gespeichert.endlos) ? gespeichert.endlos : null;
  s.auftragZaehler = {};
  for (const [id, n] of Object.entries(istObjekt(gespeichert.zaehler) ? gespeichert.zaehler : {}).slice(0, 80)) if (Number.isFinite(n)) s.auftragZaehler[id] = Math.max(0, n);
  auftraegePruefen(s, true);
}

const aktiv = (s, a) => ({ id: a.id, kapitel: a.kapitel, titel: a.titel, text: a.text, sprecher: a.sprecher ?? null, neben: Boolean(a.neben), ziel: a.ziel, lohn: a.lohn, abschluss: a.abschluss, fortschritt: 0, fertig: false, stand: s.auftragZaehler[a.id] ?? 0 });

function ausgeloest(s, a) {
  if (a.ausloeser === 'buendel') return [...(s.fahren.buendel?.values() ?? [])].some((b) => b.von === 'ich');
  if (a.ausloeser === 'buendnis') return istObjekt(s.rivalen.buendnis) && s.rivalen.buendnis.gegen === 'ich';
  return true;
}

/** Einmal pro Sekunde: neue Aufträge beginnen, Fortschritt messen, Lohn auszahlen. */
export function auftraegePruefen(s, still = false) {
  s.auftraege = s.auftraege.filter((a) => !a.fertig || s.zeit < a.bis);
  const laufen = new Set(s.auftraege.map((a) => a.id));
  for (const a of ALLE.values()) {
    if (laufen.has(a.id) || s.erledigt.has(a.id) || (a.danach && !s.erledigt.has(a.danach)) || !ausgeloest(s, a)) continue;
    s.auftraege.push(aktiv(s, a));
    if (still) { s.kapitel = Math.max(s.kapitel, a.kapitel); continue; }
    if (a.kapitel > s.kapitel) { s.kapitel = a.kapitel; const k = KAPITEL.find((x) => x.nr === a.kapitel); if (k) s.effekt({ typ: 'kapitel', nr: k.nr, titel: k.titel, text: k.text }); }
    s.melden(`Neues Ziel: ${a.titel}.`, 'info');
  }
  // Ist die Hauptgeschichte durch, geht es mit wachsenden Zielen endlos weiter.
  if (!s.auftraege.some((a) => !a.neben && !a.fertig)) {
    const wahl = AUFTRAG_VORLAGEN.filter((v) => v.id !== s.letzteVorlage), v = AUFTRAG_VORLAGEN.find((x) => x.id === s.endlos) ?? waehle(s, wahl);
    s.endlos = v.id;
    s.auftraege.push(Object.assign(aktiv(s, auftragAusVorlage(v, s.vorlagen[v.id] ?? 0)), { regung: s.zeit }));
  }
  for (const a of s.auftraege) {
    if (a.fertig) continue;
    const ist = Object.hasOwn(BESTAND, a.ziel.typ) ? BESTAND[a.ziel.typ](s, a.ziel) : a.stand, ziel = zielwert(a.ziel);
    const vorher = a.fortschritt;
    a.fortschritt = rund(klemme(ist / ziel, 0, 1), 3);
    if (a.fortschritt > vorher) a.regung = s.zeit;
    if (ist >= ziel) abschliessen(s, a);
    else if (!ALLE.has(a.id) && s.zeit - a.regung > s.tagDauer * 2) {
      // Zwei Tage ohne Fortschritt: passt gerade nicht, also kommt etwas anderes.
      delete s.auftragZaehler[a.id];
      s.letzteVorlage = s.endlos; s.endlos = null;
      s.auftraege = s.auftraege.filter((x) => x !== a);
      return auftraegePruefen(s, still);
    }
  }
}

function abschliessen(s, a) {
  Object.assign(a, { fertig: true, fortschritt: 1, bis: s.zeit + 10 });
  delete s.auftragZaehler[a.id];
  if (ALLE.has(a.id)) s.erledigt.add(a.id);
  else { s.vorlagen[s.endlos] = (s.vorlagen[s.endlos] ?? 0) + 1; s.letzteVorlage = s.endlos; s.endlos = null; }
  s.konto.geld = rund(s.konto.geld + (a.lohn?.geld ?? 0), 2);
  s.konto.ruf += a.lohn?.ruf ?? 0;
  s.melden(`${a.titel}: geschafft${a.lohn?.geld ? `, ${dollar(a.lohn.geld)}` : ''}. ${a.abschluss ?? ''}`.trim(), 'gut');
}

export function zaehlen(s, typ, n = 1, zusatz = {}) {
  if (!Number.isFinite(n)) return;
  if (typ === 'geldVerdient' && n > 0) s.umsatz += n;
  for (const a of s.auftraege) {
    const z = a.ziel;
    if (a.fertig || z.typ !== typ || ['wer', 'ort', 'karte'].some((k) => z[k] && z[k] !== zusatz?.[k])) continue;
    a.stand = Math.max(0, a.stand + n);
    s.auftragZaehler[a.id] = rund(a.stand, 1);
  }
}

// --- Zufallsereignisse ---

const mindestens = (lies) => (s, n) => lies(s) >= n;
const BEDINGUNG = {
  // Geschichten rechnen in Tagen zu vier Minuten.
  abTag: mindestens((s) => s.konto.tag * 2 - 1), mindLeute: mindestens((s) => s.listen.eigene.length), abFahndung: mindestens((s) => s.konto.fahndung), abAnsehen: mindestens((s) => s.konto.ansehen), abRuf: mindestens((s) => s.konto.ruf),
  abVermoegen: mindestens((s) => s.vermoegen), bisVermoegen: (s, n) => s.vermoegen <= n, mindLaster: mindestens(BESTAND.laster), mindTote: mindestens((s) => s.tote), mindInformanten: mindestens(BESTAND.informanten), mindFelder: mindestens((s) => BESTAND.felder(s)),
  viertel: (s, v) => s.ich.karte === 'stadt' && viertelVon(s.ich) === v,
  abWeg: (s, w) => wegStufe(s, w) > 0,
  gebaut: (s, art) => bauten(s, art === 'egal' ? null : art) > 0,
  abEinsatz: (s, n) => stufe(s, s.ich.karte === 'stadt' ? viertelVon(s.ich) : '') >= n,
  schulden: (s, ja_) => Boolean(s.finanzen.kredite?.some((k) => k.art === 'bank')) === ja_,
  beteiligt: (s, ja_) => BESTAND.beteiligung(s, {}) > 0 === ja_,
  vorAuftrag: (s, id) => !s.erledigt.has(id),
};
// Bedingungen, die festlegen, wer {person} ist, die wichtigste zuerst.
const PERSON = ['erinnerung', 'verhaeltnis', 'innererKreis', 'gefangen', 'zurueckAusHaft', 'mindArt', 'mindLeute'];
const FILTER = {
  innererKreis: (s, f) => s.kreise.kreis(f.id) <= 2, zurueckAusHaft: (s, f) => f.frei > 0 && s.konto.tag - f.frei <= 3, mindArt: (s, f, art) => f.art === art, mindLeute: () => true,
};
const kopf = (f) => ({ id: f.id, name: f.name, aussehen: f.aussehen });

/** Alle, die in diesem Ereignis {person} sein könnten; null, wenn niemand gebraucht wird. */
function personen(s, b) {
  const art = PERSON.find((n) => b[n] !== undefined);
  if (!art) return null;
  if (art === 'erinnerung') { const e = s.kreise.erinnerungFuer(b.erinnerung); return e ? [{ id: e.figur, name: e.person, damals: e.damals, erinnerung: e.id, aussehen: e.art === 'umgekommen' ? undefined : s.figuren.get(e.figur)?.aussehen }] : []; }
  if (art === 'gefangen') return [...s.kreise.gefangen.keys()].map((id) => s.haft.find((h) => h.id === id) ?? s.bekannte.get(id)).filter(Boolean).map(kopf);
  const da = s.listen.eigene.filter((f) => lebt(f) && Object.keys(FILTER).every((n) => b[n] === undefined || FILTER[n](s, f, b[n])));
  if (art !== 'verhaeltnis') return da.map(kopf);
  return da.flatMap((f) => s.listen.eigene.filter((g) => g !== f && lebt(g) && s.kreise.verhaeltnis(f.id, g.id) === b.verhaeltnis).map((g) => ({ ...kopf(f), zweite: g.name })));
}

export const bedingungBekannt = (n) => Object.hasOwn(BEDINGUNG, n) || PERSON.includes(n);
/** Kennt der Code eine Bedingung nicht, kommt das Ereignis nie: Sonst stünden Platzhalter im Text. */
export function passt(s, b) {
  for (const [n, w] of Object.entries(b)) if (Object.hasOwn(BEDINGUNG, n) ? !BEDINGUNG[n](s, w) : !PERSON.includes(n)) return false;
  return personen(s, b)?.length !== 0;
}

export function ereignisSekunde(s) {
  if (s._wahl) {
    const w = s._wahl;
    if (w.quelle === 'raub' ? !s.angreifbar || !lebt(s.figuren.get(w.figur)) || !nah(s.figuren.get(w.figur), s.ich, 260) : s.zeit > w.bis) { s._wahl = null; w.ablauf?.(); }
    return;
  }
  if (s.schicht || !lebt(s.ich) || s.ueberfall || s.zeit - s.ich.k.treffer < 15) return;
  const faellig = s.folgen.findIndex((f) => f.tag <= s.konto.tag);
  if (faellig >= 0) { const e = EREIGNIS.get(s.folgen.splice(faellig, 1)[0].id); if (e && passt(s, e.bedingung)) zeigen(s, e); return; }
  if (s.zeit < s.naechstesEreignis) return;
  s.naechstesEreignis = s.zeit + 110 + s.zufall() * 90;
  const l = EREIGNISSE.filter((e) => !e.nurFolge && e.gewicht > 0 && !(s.gesehenBis.get(e.id) > s.konto.tag) && passt(s, e.bedingung));
  let wurf = s.zufall() * l.reduce((n, e) => n + e.gewicht, 0);
  const e = l.find((x) => (wurf -= x.gewicht) <= 0);
  if (e) zeigen(s, e);
}

const topfVon = (s, w) => (w.zahlart === 'bank' ? s.konto.bank : s.konto.geld + s.konto.lagerGeld);

export function zeigen(s, e) {
  s.gesehenBis.set(e.id, e.einmal ? 1e9 : s.konto.tag + 2);
  const b = e.bedingung, l = personen(s, b), person = l?.length ? waehle(s, l) : null, namen = person ? { person: person.name, ...(person.zweite && { zweite: person.zweite }), ...(person.damals && { damals: person.damals }) } : {};
  if (person?.erinnerung) s.kreise.erinnerungNutzen(person.erinnerung);
  const viertel = b.viertel ?? (s.ich.karte === 'stadt' ? viertelVon(s.ich) : '');
  s._wahl = {
    quelle: 'ereignis', id: e.id, titel: einsetzen(e.titel, namen), text: einsetzen(e.text, namen), bild: (e.bildVonPerson && person?.aussehen) || e.bild, bis: s.zeit + 120, ereignis: e, person, namen, viertel,
    wahl: e.wahl.map((w) => { const preis = w.kosten ? Math.max(0, betrag(w.kosten, topfVon(s, w))) : 0; return { text: einsetzen(w.text, namen), ...(preis && { preis, zahlart: w.zahlart ?? 'bar' }) }; }),
  };
}

function bezahleWahl(s, preis, art) {
  const { konto } = s;
  if (art === 'bank') return s.zahlen(preis, 'bank');
  if (konto.geld + konto.lagerGeld < preis) return false;
  const a = Math.min(konto.geld, preis);
  konto.geld = rund(konto.geld - a, 2);
  konto.lagerGeld = Math.max(0, rund(konto.lagerGeld - (preis - a), 2));
  return true;
}

export const kannZahlen = (s, w) => !w.preis || (w.zahlart === 'bank' ? s.konto.bank : s.konto.geld + s.konto.lagerGeld) >= w.preis;

export function entscheiden(s, nr) {
  const w = s._wahl, i = typeof nr === 'number' ? nr : NaN;
  if (!w) return nein('Gerade gibt es nichts zu entscheiden.');
  const o = w.wahl[i];
  if (!o) return nein('Diese Wahl gibt es nicht.');
  if (!kannZahlen(s, o)) return nein(`Kostet ${dollar(o.preis)}.`);
  if (o.preis && !bezahleWahl(s, o.preis, o.zahlart)) return nein('Zu wenig Geld.');
  s._wahl = null;
  if (w.quelle !== 'ereignis') return ja(o.tun?.() ?? '');
  const e = w.ereignis.wahl[i], aus = e.chance === undefined || s.zufall() < e.chance ? e.gut : e.schlecht ?? e.gut;
  wirken(s, aus.wirkung ?? {}, w);
  if (aus.folge && s.folgen.length < 10) s.folgen.push({ id: aus.folge.id, tag: s.konto.tag + Math.max(1, Math.round(aus.folge.nachTagen / 2)) });
  return ja(einsetzen(aus.text, w.namen));
}

// Punkte im Leumund gibt es nur über Taten: [Tat für mehr, ihr Gewicht, Tat für weniger, ihr Gewicht]
const NAME = { furcht: ['drohen', 4, 'verziehen', 4], fairness: ['hilfe', 5, 'beschuldigt', 4], wort: ['gehalten', 7, 'gebrochen', 14] };

function wirken(s, w, { person, viertel, ereignis }) {
  const { konto } = s;
  if (w.geld) {
    const n = betrag(w.geld, konto.geld + konto.lagerGeld);
    if (n >= 0) konto.geld += n; else { const a = Math.min(konto.geld, -n); konto.geld = rund(konto.geld - a, 2); konto.lagerGeld = Math.max(0, rund(konto.lagerGeld + n + a, 2)); }
  }
  if (w.bank) konto.bank = Math.max(0, rund(konto.bank + betrag(w.bank, konto.bank), 2));
  if (w.ware) {
    const n = betrag(w.ware, konto.ware + konto.lagerWare);
    if (n >= 0) heimDazu(s, { schnee: n }); else { const a = Math.min(Math.floor(konto.ware), -n); konto.ware -= a; konto.lagerWare = Math.max(0, konto.lagerWare + n + a); }
  }
  if (w.ruf) konto.ruf = Math.max(0, konto.ruf + w.ruf);
  if (w.fahndung) konto.fahndung = klemme(konto.fahndung + w.fahndung, 0, 100);
  if (w.ansehen) s.ansehenPlus(w.ansehen);
  for (const f of s.listen.eigene) {
    if (w.loyalitaet) f.werte.loyalitaet = rund(klemme(f.werte.loyalitaet + w.loyalitaet, 1, 5), 2);
    if (w.stimmung) f.stimmung = klemme(f.stimmung + w.stimmung, 0, 100);
  }
  if (viertel && w.einfluss) einflussBewegen(s, viertel, w.einfluss);
  if (viertel && w.kunden) for (let i = 0; i < Math.abs(w.kunden) / 5; i++) if (w.kunden > 0) s.markt.handverkauf(viertel, 5);
  if (w.dorf) for (const k of Object.keys(s.markt.dorf)) s.markt.dorf[k] = klemme(s.markt.dorf[k] + w.dorf, 0, 100);
  if (w.rohware) { const alle = s.markt.rohware, da = alle.plantage + alle.hochland, n = betrag(w.rohware, da), k = alle.hochland > alle.plantage ? 'hochland' : 'plantage'; alle[k] = klemme(alle[k] + n, 0, 4000); }
  if (w.feldSchaden) { const l = [...s.markt.felder.values()].filter((f) => f.besitzer === 'ich' && ['waechst', 'reif'].includes(f.zustand)); if (l.length) Object.assign(waehle(s, l), { zustand: 'verbrannt', reife: 0 }); }
  if (viertel && w.hitze) hitzePlus(s, viertel, w.hitze);
  if (w.verdacht && s.logistik.verdacht?.size) { const [id, n] = [...s.logistik.verdacht].sort((a, b) => b[1] - a[1])[0]; s.logistik.verdacht.set(id, klemme(n + w.verdacht, 0, 100)); }
  if (w.bonitaet > 0) s.finanzen.puenktlich += Math.ceil(w.bonitaet / 3); else if (w.bonitaet < 0) s.finanzen.verpasst += 1;
  if (['polizei', 'militaer', 'politik'].includes(w.gunst)) gunstGeben(s, w.gunst);
  if (w.schaden) { const art = ereignis.bedingung.gebaut, l = eigeneBauten(s).filter(([, b]) => fertig(b) && (!art || art === 'egal' || b.art === art)); if (l.length) waehle(s, l)[1].schaden = 0.6; }
  if (w.razzia) razziaPlanen(s, null, 45);
  if (w.ueberfall && s.zeit > s.tagDauer) raeuberSchicken(s, 'ich', 2);
  if (w.figur && EIGENE.includes(w.figur) && s.bewohnt < s.maxLeute) {
    const f = geschenktePerson(s, w.figur);
    if (w.figurIstPerson && person) { f.name = person.name; if (person.aussehen) f.aussehen = person.aussehen; }
    s.melden(`${f.name} schließt sich dir an.`, 'gut');
  }
  for (const [n, [plus, wieviel, minus, wenig]] of Object.entries(NAME)) if (w[n]) s.kreise.leumundPlus(w[n] > 0 ? plus : minus, Math.abs(w[n]) / (w[n] > 0 ? wieviel : wenig));
  if (w.informantWeg && s.spitzel.informanten?.size) s.spitzel.befehl('informantEntlassen', { figur: waehle(s, [...s.spitzel.informanten.keys()]) });
  if (w.verlierePerson) { const f = person ? s.figuren.get(person.id) : waehle(s, s.listen.eigene); if (istEigen(f)) entfernen(s, f); }
}

// --- Fragen, die aus dem Spiel selbst kommen ---

const frage = (s, quelle, titel, frageText, bild, wahl, mehr = {}) => { s._wahl = { quelle, id: quelle, titel, text: frageText, bild, wahl, bis: s.zeit + 45, ...mehr }; };

export function raubFrage(s, f) {
  if (s._wahl && s._wahl.quelle !== 'ereignis') return;
  const hai = f.besitzer === 'hai', soll = hai ? Math.min(s.konto.geld, f.auftrag.forderung ?? s.konto.geld) : s.konto.geld * 0.5;
  frage(s, 'raub', hai ? 'Die Schuldeneintreiber' : 'Überfall!', hai ? 'Der Hai möchte sein Geld zurück. Jetzt.' : 'Jemand hält dir etwas Spitzes unter die Nase und will deine Taschen sehen.', f.aussehen, [
    { text: `Zahlen (${dollar(Math.ceil(soll))})`, tun: () => loesegeld(s, f) },
    { text: s.ich.waffe === 'keine' ? 'Weglaufen!' : 'Kämpfen!', tun: () => { f.k.droht = s.zeit - (s.ich.waffe === 'keine' ? 2 : 3.5); return 'Dann eben so.'; } },
  ], { figur: f.id });
}

export function steuerpruefung(s) {
  if (s._wahl || s.zeit < s.steuerAb) return;
  s.steuerAb = s.zeit + s.tagDauer * 1.5;
  const bar = s.konto.geld + s.konto.lagerGeld, nach = Math.max(100, Math.round(bar * 0.12)), schmier = Math.max(200, Math.round(bar * 0.06));
  const strafe = () => { s.fahndungPlus(15, 'Steuer'); const n = Math.floor(s.konto.lagerGeld * 0.2); s.konto.lagerGeld -= n; const t = `Die Prüfer nehmen ${dollar(n)} mit und schreiben einen langen Bericht.`; s.melden(t, 'schlecht'); return t; };
  frage(s, 'steuer', 'Steuerprüfung', 'Zwei Herren mit Aktentaschen möchten wissen, woher das viele Bargeld kommt.', 'politiker', [
    { text: 'Nachzahlen', preis: nach, zahlart: 'bank', tun: () => 'Alles ordentlich quittiert.' },
    { text: 'Einen Umschlag über den Tisch schieben', preis: schmier, zahlart: 'bar', tun: () => (s.zufall() < 0.75 ? 'Die Herren finden den Ausgang allein.' : strafe()) },
    { text: 'Abstreiten', tun: strafe },
  ], { ablauf: strafe });
}

export function schutzgeldFrage(s, vonId, name, summe) {
  if (s._wahl) return false;
  const nichts = () => { s.raus('abgelehnt', { an: vonId }); return `Du lässt ${name} abblitzen.`; };
  frage(s, 'schutzgeld', 'Schutzgeld', `${name} verlangt ${dollar(summe)}. Sonst, sagt der Bote, könnte etwas passieren.`, 'raeuber', [
    { text: 'Zahlen', preis: summe, zahlart: 'bar', tun: () => { s.raus('schutzgeld', { an: vonId, betrag: summe }); return `Du zahlst ${dollar(summe)}.`; } },
    { text: 'Ablehnen', tun: nichts },
  ], { ablauf: nichts });
  return true;
}
