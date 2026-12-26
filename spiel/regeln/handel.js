// Verkauf, Importe, Löhne, Stimmung.
import { geldOrt, geldRaus } from './geldlager.js';
import { KARTEN } from '../stadt/welt.js';
import { BOOT_AB, HALLEN, STEGE, automatik, bootFrei, bootLadung, bootsPreis, hallenPlatz, heimDazu } from '../handel/hallen.js';
import { KLUB, STAEDTE, WEGE, abstand, dollar, ganz, klemme, lebt, nah, rund } from './werte.js';
import { entfernen, freierPunkt, gehen, hat, hinkommen, nachKarte, imWagen, mitBeruf, ort, punktIn, sprich, tempoVon, viertelVon, vorPlatz } from './figuren.js';
import { einflussBewegen } from './gebiete.js';
import { hitzePlus, stufe } from './polizei.js';
import { ALLE_SORTEN, geben, mischung, nachbuchen, nehmen, passen, umladen } from '../handel/waren.js';

/** Mehr als 2 kg trägt niemand auf einmal. Wer mehr holen soll, geht öfter (siehe listeTick). Aus dem Ausland kommt man mit vollem Koffer zurück. */
export const TRAGEN = 20;
export const dealerMax = (f) => 20 + Math.round(f.werte.verkauf * 8);
const LEER_WARTEN = 45;
export const traglast = (f) => (f.art === 'dealer' ? dealerMax(f) : f.karte === 'stadt' ? TRAGEN : 30 + Math.round(f.werte.tempo * 15));

/** Verkäufe eines Dealers, einmal pro Sekunde. Wie viele kommen und was sie zahlen, weiß markt.js. */
export function dealerSekunde(s, f) {
  const { k } = f, v = f.auftrag.viertel;
  if (f.auftrag.typ !== 'verkaufen' || f.karte !== 'stadt' || !k.amPlatz || k.flieht > s.zeit || stufe(s, v) === 4) return;
  // Wer neu anfängt, bringt ein paar Bekannte mit.
  if (!f.erfahrung && f.ware >= 1) { f.erfahrung = 0.01; for (let i = 0; i < 10 + f.werte.verkauf * 8; i++) s.markt.handverkauf(v, 2); }
  // Wer mehrere Sorten dabeihat, teilt seine Zeit auf. Leere Taschen zählen als Schnee, sonst merkt niemand, dass er fehlt.
  const mix = mischung(f), arten = ALLE_SORTEN.filter((a) => mix[a] >= 0.5);
  for (const a of arten.length ? arten : ['schnee']) absetzen(s, f, v, a, 1 / Math.max(1, arten.length));
}

function absetzen(s, f, v, sorte, teil) {
  const { menge: n, preis, verbrauch } = s.markt.absatz(v, f, teil, sorte);
  if (!n) return;
  const meins = preis * n * (1 - f.lohn / 100);
  nehmen(f, verbrauch, sorte);
  f.geld = rund(f.geld + meins, 2);
  f.erfahrung += n;
  f.werte.verkauf = rund(Math.min(5, f.werte.verkauf + 0.004 * n * (5.3 - f.werte.verkauf)), 4);
  s.buch.buchen('leute', meins, f.name);
  verkauft(s, n, meins, v);
  s.rivalen.verkaufGesehen?.({ x: f.x, y: f.y, figur: f.id, menge: n, geld: preis * n });
  if (nah(f, s.ich, 700)) s.effekt({ typ: 'geld', x: f.x, y: f.y - 50, text: `+${dollar(meins)}`, karte: f.karte });
}

export function verkauft(s, n, geld, viertel) {
  s.zaehlen('wareVerkauft', n);
  s.zaehlen('geldVerdient', geld);
  s.konto.ruf += n * 0.06;
  s.fahndungPlus(n * 0.05);
  if (viertel) { einflussBewegen(s, viertel, n * 0.22); hitzePlus(s, viertel, n * 0.055); }
}

/** Auftrag `verkaufen`: an einer Ecke im Viertel stehen, nie neben Schule oder Spielplatz. */
export function verkaufenTick(s, f, dt) {
  const { k, auftrag: a } = f;
  if (f.karte !== 'stadt') { k.amPlatz = false; nachKarte(s, f, dt, 'stadt'); return; }
  // Leere Taschen: beim nächsten eigenen Lager selbst nachholen.
  if (f.ware < 2 && !k.lager && s.zeit >= (k.lagerZeit ?? 0)) { k.lagerZeit = s.zeit + 5; k.lager = naechstesLager(s, f); k.lagerZiel = null; }
  if (k.lager) {
    k.amPlatz = false;
    if (!(lagerMenge(s, k.lager) >= 1)) { k.lager = null; return; }
    k.lagerZiel ??= lagerOrt(k.lager);
    if (!k.lagerZiel || hinkommen(s, f, dt, k.lagerZiel, tempoVon(f), 40)) { if (k.lagerZiel) { const vorher = f.ware; nachbuchen(f, vorher, ganz(s.logistik.entnehmen?.(k.lager, passen(f, dealerMax(f), s.logistik.mischungVon?.(k.lager)), null, f), 0, 200, 0)); } k.lager = null; }
    return;
  }
  // Steht er lange mit leeren Taschen da, geht er selbst zu dir nach Hause: Geld abgeben, Ware holen.
  if (f.ware >= 1) k.leerAb = null; else k.leerAb ??= s.zeit;
  if (k.leerAb !== null && s.zeit > k.leerAb + LEER_WARTEN && (k.zuHause || ((f.geld >= 100 || s.konto.lagerWare >= 5) && abstand(f, s.heim) < 3500))) {
    k.amPlatz = false; k.zuHause = true;
    if (!hinkommen(s, f, dt, s.heim, tempoVon(f), 60)) return;
    const n = Math.min(Math.floor(s.konto.lagerWare), passen(f, dealerMax(f), mischung(s.konto, 'lagerWare')));
    s.konto.lagerGeld = rund(s.konto.lagerGeld + f.geld, 2); f.geld = 0;
    umladen(s.konto, f, n, { feld: 'lagerWare' });
    k.zuHause = false; k.leerAb = s.zeit;
    return;
  }
  if (!k.ecke || k.eckeIn !== a.viertel || s.zeit > k.eckeBis) {
    // Von vier Ecken die, die nicht am anderen Ende eines großen Viertels liegt
    const weit = (p) => abstand(p, s.heim) + (s.schulNah({ ...p, karte: 'stadt' }) ? 1e5 : 0);
    k.ecke = Array.from({ length: s.umsatz < 150 ? 16 : 4 }, () => punktIn(s, 'stadt', a.viertel)).reduce((a, b) => (weit(b) < weit(a) ? b : a));   // am Anfang gleich um die Ecke
    k.eckeIn = a.viertel; k.eckeBis = s.zeit + 60 + s.zufall() * 80;
  }
  if (hinkommen(s, f, dt, k.ecke, tempoVon(f) * 0.8)) k.amPlatz = !s.schulNah(f);
  else if (viertelVon(f) !== a.viertel) k.amPlatz = false;
}

const lagerMenge = (s, id) => s.logistik.vorrat?.(id) ?? s.logistik.bestand?.get(id) ?? 0;
const lagerOrt = (id) => (Object.hasOwn(HALLEN, id) ? KARTEN.stadt.orte[id] : vorPlatz(id));
/** Das nächste eigene Lager mit Ware: ein Gebäude oder eine Halle am Steg, Flugplatz oder Bahnhof. */
export function naechstesLager(s, f) {
  const eigene = [...(s.logistik.bestand?.keys() ?? [])].filter((id) => s.bauten.get(id)?.besitzer === 'ich'), hallen = [...(s.logistik.hallen?.keys() ?? [])];
  let id = null, d = Infinity;
  for (const platz of [...eigene, ...hallen]) {
    if (!(lagerMenge(s, platz) >= 1)) continue;
    const p = lagerOrt(platz), e = p ? abstand(p, f) : Infinity;
    if (e < d) { d = e; id = platz; }
  }
  return id;
}

/** Auftrag `produzieren`: in einem eigenen Gebäude oder auf einem eigenen Feld. */
export function produzierenTick(s, f, dt) {
  const { k, auftrag: a } = f;
  if (a.platz) { if (f.karte === 'stadt') { if (k.platz !== a.platz) { k.platz = a.platz; k.arbeit = vorPlatz(a.platz); } if (k.arbeit) hinkommen(s, f, dt, k.arbeit, tempoVon(f), 40); } return; }
  const l = s.markt.felder.get(a.feld);
  if (l?.besitzer !== 'ich') { f.auftrag = { typ: 'warten' }; return; }
  if (!nachKarte(s, f, dt, l.karte)) { k.amWerk = false; return; }
  if (k.platz !== a.feld || s.zeit > k.arbeitBis) { k.platz = a.feld; k.arbeitBis = s.zeit + 12 + s.zufall() * 20; k.arbeit = freierPunkt(l.karte, l.x + (s.zufall() - 0.5) * 220, l.y + (s.zufall() - 0.5) * 160); }
  k.amWerk = gehen(s, f, dt, k.arbeit, tempoVon(f) * 0.7, 20) || abstand(f, l) < 200;
}

// --- Importe, Klub, Filialen ---

export const eigeneLandebahn = (s) => [...s.bauten.values()].some((b) => b.besitzer === 'ich' && b.art === 'landebahn' && b.fertigIn <= 0 && b.schaden < 0.5);

export function wegWerte(s, art) {
  const w = WEGE[art], stufe = s.wege[art], bahn = art === 'flugzeug' && eigeneLandebahn(s);
  return { menge: stufe ? Math.round(w.stufen[stufe - 1].menge * (bahn ? 1.5 : 1)) : 0, dauer: Math.round(w.dauer * (bahn ? 0.7 : 1)), stueck: w.stueck * s.bonus(art === 'boot' ? 'boot' : 'flug'), bahn };
}

/** Lieferungen werden bar aus dem Versteck bezahlt und können abgefangen werden. */
export function importeSekunde(s) {
  let naechste = 0, menge = 0;
  for (const id of STEGE) if (automatik(s, id)) bootHolt(s, id);
  for (const art of ['flugzeug']) {
    if (!s.wege[art] || s.wege.flugAus) continue;
    const w = wegWerte(s, art);
    s.lieferung[art] = Math.min(s.lieferung[art], w.dauer) - 1;
    if (s.lieferung[art] <= 0) { s.lieferung[art] = w.dauer; liefern(s, art, w); }
    if (!naechste || s.lieferung[art] < naechste) { naechste = s.lieferung[art]; menge = w.menge; }
  }
  for (const id of STEGE) {
    const n = s.logistik.unterwegsNach(id), in_ = n ? s.logistik.hallen.get(id)?.bootIn ?? 0 : 0;
    if (in_ && (!naechste || in_ < naechste)) { naechste = in_; menge = n; }
  }
  s.wege.naechste = Math.ceil(naechste);
  s.wege.menge = menge;
}

/** Das eigene Boot hält die Halle voll. Bezahlt wird mit dem Geld am Steg, dann mit höchstens der Hälfte von dem zu Hause. */
function bootHolt(s, id) {
  if (s.zeit < (s.wege.autoAb?.[id] ?? 0) || s.logistik.unterwegsNach(id) > 0) return;
  (s.wege.autoAb ??= {})[id] = s.zeit + 10;
  const soll = Math.min(automatik(s, id), hallenPlatz(s, id)), fehlt = Math.min(soll - s.logistik.vorrat(id), bootFrei(s, id)), voll = Math.min(soll, bootLadung(s, id));
  if (fehlt < Math.max(Math.min(BOOT_AB, voll), voll * 0.4)) return;   // für ein paar Pakete fährt niemand hinaus
  const preis = bootsPreis(s, id), dort = geldOrt(s, id)?.da ?? 0, n = Math.floor(Math.min(fehlt, (dort + s.konto.lagerGeld * 0.5) / preis));
  if (n < BOOT_AB) {
    if (s.wege.autoTag !== s.konto.tag) { s.wege.autoTag = s.konto.tag; s.melden(`${HALLEN[id].name}: Das Boot bleibt liegen. Zu Hause ist zu wenig Bargeld für neue Ware.`, 'schlecht'); }
    return;
  }
  const summe = rund(n * preis, 2), a = geldRaus(s, id, summe);
  s.konto.lagerGeld = rund(Math.max(0, s.konto.lagerGeld - (summe - a)), 2);
  s.buch.buchen('ware', -summe, 'Dein Boot');
  s.zaehlen('gekauft', n);
  s.logistik.bestellen(id, n);
}

function liefern(s, art, w) {
  const { konto } = s, name = WEGE[art].name;
  const l = s.logistik, vorrat = konto.lagerWare + [...(l.bestand?.values() ?? []), ...(l.wartend?.values() ?? []), ...(l.anbord ?? []).map((e) => e.menge)].reduce((a, b) => a + b, 0), voll = vorrat > w.menge * 4;
  // Der Preis hängt am Vorrat in Übersee, den sich alle teilen.
  const angebot = s.markt.einkauf('uebersee', w.menge), stueck = Math.max(1, angebot.preis * (w.stueck / 14));
  let n = voll ? 0 : Math.min(angebot.moeglich, Math.floor((konto.lagerGeld * 0.6) / stueck));
  if (!voll && !angebot.moeglich) { s.melden(`${name}: Drüben war nichts mehr zu bekommen.`, 'info'); return; }
  n = n && s.markt.entnehmen('uebersee', n);
  if (n < 1) { s.melden(voll ? `${name}: Lager voll, Lieferung verschoben.` : `${name}: zu wenig Bargeld zu Hause für die Lieferung.`, 'info'); return; }
  konto.lagerGeld = rund(Math.max(0, konto.lagerGeld - n * stueck), 2);
  s.buch.buchen('ware', -n * stueck, `Lieferung mit ${name === 'Boot' ? 'dem Boot' : 'dem Flugzeug'}`);
  const risiko = klemme(0.05 + konto.fahndung / 400 - (s.gunst.militaer > 0 ? 0.12 : 0) - s.gunst.politik * 0.015, 0.01, 0.3);
  if (!w.bahn && s.zufall() < risiko) { const weg = Math.ceil(n * 0.5); n -= weg; s.melden(`${name} kontrolliert: ${weg} Pakete beschlagnahmt.`, 'schlecht'); }
  // Wohin die Ware geht, sagt die Logistik selbst.
  if (n > 0 && s.logistik.ankunft?.(w.bahn ? 'landebahn' : WEGE[art].ort, n, null, true) !== true) heimDazu(s, { schnee: n });
}

export function geschaefteSekunde(s) {
  const { klub, konto } = s;
  if (klub.stufe) klub.kasse = Math.min(KLUB[klub.stufe - 1].proMinute * 8, klub.kasse + (KLUB[klub.stufe - 1].proMinute / 60) * s.bonus('klub'));
  if (!s.filialen) return;
  const n = Math.min(konto.lagerWare, s.filialen * 0.12), geld = n * 31;
  if (!(n > 0)) return;
  konto.lagerWare = Math.max(0, konto.lagerWare - n);
  konto.lagerGeld += geld;
  s.buch.buchen('filialen', geld);
  s.zaehlen('wareVerkauft', n);
  s.zaehlen('geldVerdient', geld);
}
export const filialPreis = (s) => Math.round((45000 * 1.55 ** s.filialen) / 1000) * 1000;
export const stadtName = (n) => STAEDTE[n % STAEDTE.length] + (n >= STAEDTE.length ? ` ${Math.floor(n / STAEDTE.length) + 1}` : '');

// --- Menschen ---

/** Dealer: Anteil in Prozent, in heißen Vierteln mit Gefahrenzulage. Alle anderen: Dollar am Tag. */
export function lohnFuer(s, f) {
  if (f.art === 'dealer') return Math.round(klemme(5 + f.werte.verkauf * 3 + (hat(f, 'gierig') ? 4 : 0) + Math.max(0, (s.hitze.get(f.auftrag.viertel) ?? 0) - 40) / 8, 6, 40));
  const kaempfer = f.art === 'kaempfer', w = kaempfer ? f.werte.kampf : f.werte.tempo;
  return Math.round((kaempfer ? 36 : 24) + w * (kaempfer ? 28 : 18) + (f.vorarbeiter ? 80 : 0));
}

/** Zahltag um Mitternacht: erst aus dem Versteck, dann aus der Tasche, immer bar. */
export function zahltag(s) {
  const { konto } = s;
  let summe = 0, offen = 0;
  for (const f of s.listen.eigene) {
    if (f.art === 'dealer') continue;
    const vorab = Math.min(f.vorab ?? 0, f.lohn), lohn = f.lohn - vorab;
    f.vorab = (f.vorab ?? 0) - vorab;
    if (konto.lagerGeld + konto.geld >= lohn) {
      const a = Math.min(konto.lagerGeld, lohn);
      konto.lagerGeld = rund(konto.lagerGeld - a, 2); konto.geld = Math.max(0, rund(konto.geld - (lohn - a), 2));
      summe += lohn;
      s.buch.buchen('lohn', -lohn, f.name);
      f.stimmung = Math.min(100, f.stimmung + 4);
    } else { offen++; f.stimmung = Math.max(0, f.stimmung - 25); s.kreise.erinnern('betrogen', { figur: f.id, name: f.name }); }
  }
  if (offen) s.kreise.leumundPlus('saeumig'); else if (summe) s.kreise.leumundPlus('zahltag');
  if (summe) s.melden(`Zahltag: ${dollar(summe)} Lohn ausgezahlt.`, 'info');
  if (offen) s.melden(`${offen} ${offen === 1 ? 'Person hat' : 'Leute haben'} keinen Lohn bekommen. Das wird sich rächen.`, 'schlecht');
}

/** So sehr drückt eine offene Forderung die Laune: nach einem halben Tag langsam mehr. Allein davon geht nur, wer kaum treu ist, und erst nach Tagen. */
function groll(s, f) {
  if (!f.forderung) return 0;
  f.k.fordertSeit ??= s.zeit;
  return klemme(((s.zeit - f.k.fordertSeit) / s.tagDauer - 0.5) * 10, 0, 28);
}

/** Alle 10 Sekunden: Laune, Lohnforderungen, Weglaufen. Verrat entscheidet kreise.js. */
export function launePruefen(s) {
  for (const f of [...s.listen.eigene]) {
    if (!lebt(f) || imWagen(f)) continue;
    const { k } = f;
    f.stimmung += klemme(42 + f.werte.loyalitaet * 6 + Math.min(8, s.konto.ruf / 80) - groll(s, f) - f.stimmung, -0.5, 0.6);
    if (f.art === 'dealer' && f.auftrag.typ === 'verkaufen' && !f.pause && f.ware < 1) f.stimmung -= 0.7;
    if (f.leben < f.maxLeben && s.zeit - k.treffer > 12) f.leben = Math.min(f.maxLeben, f.leben + 8);
    f.stimmung = rund(klemme(f.stimmung, 0, 100), 2);
    const soll = lohnFuer(s, f);
    if (!f.forderung && s.zeit > (k.lohnAb ?? 0) && soll >= f.lohn + (f.art === 'dealer' ? 2 : 10) && s.zufall() < 0.25) {
      f.forderung = Math.round(soll * (hat(f, 'gierig') ? 1.1 : 1) * s.kreise.wirkung.forderung);
      k.fordertSeit = s.zeit;
      sprich(s, f, 'gier', 6);
      s.melden(`${f.name} will mehr: ${f.art === 'dealer' ? `${f.forderung} % Anteil` : `${f.forderung} $ am Tag`}.`, 'info');
    }
    if (f.stimmung < 32 && !k.gewarnt) { k.gewarnt = true; s.melden(`${f.name} ist unzufrieden. Zeit für eine Prämie oder ein gutes Wort.`, 'info'); } else if (f.stimmung > 45) k.gewarnt = false;
    if (!hat(f, 'treu') && ((f.stimmung < 22 && s.zufall() < 16.8 / s.tagDauer) || (hat(f, 'gierig') && f.art === 'dealer' && f.geld > 700 && s.zufall() < 4.8 / s.tagDauer))) {
      s.melden(`${f.name} ist abgehauen${f.geld >= 1 || f.ware >= 1 ? `, mit ${dollar(f.geld)} und ${Math.floor(f.ware)} Paketen` : ''}.`, 'schlecht');
      entfernen(s, f);
    }
  }
}

/** Neuer Tag: Marktlage ändert sich. */
export function markttag(s) {
  s.marktlage = rund(klemme(s.marktlage + (s.zufall() - 0.5) * 0.24 + (1 - s.marktlage) * 0.4, 0.8, 1.25), 2);
  if (s.marktlage > 1.12) s.melden('Die Nachfrage ist hoch, die Preise steigen.', 'gut');
  else if (s.marktlage < 0.9) s.melden('Der Markt ist überschwemmt, die Preise fallen.', 'info');
}
