// Verkauf, Importe, Löhne, Stimmung.
import { KLUB, STAEDTE, STRASSE, WEGE, abstand, dollar, ganz, klemme, lebt, nah, rund } from './regeln-werte.js';
import { entfernen, gehen, hat, imWagen, mitBeruf, ort, punktIn, sprich, tempoVon, viertelDaten, viertelVon, vorPlatz } from './regeln-figuren.js';
import { einflussBewegen } from './regeln-gebiete.js';
import { hitzePlus, razziaPlanen, stufe } from './regeln-polizei.js';

export const dealerMax = (f) => 15 + Math.round(f.werte.verkauf * 5);
export const traglast = (f) => (f.art === 'dealer' ? dealerMax(f) : 20 + Math.round(f.werte.tempo * 10));

/** Straßenpreis je Paket: Lage, Marktlage, Gebietskontrolle, Exklusivrecht. */
export function strassenpreis(s, viertel) {
  const w = viertelDaten(viertel)?.wohlstand ?? 1, g = s.gebiete.get(viertel);
  const recht = s.exklusiv && s.exklusiv.viertel === viertel && s.exklusiv.bis > s.zeit ? s.exklusiv.faktor : 1;
  return STRASSE * (0.8 + 0.2 * w) * s.markt * (g?.besitzer === 'ich' ? 1.12 : 1) * recht;
}

/** Verkäufe eines Dealers, einmal pro Sekunde. `dichte` = Dealer im selben Viertel. */
export function dealerSekunde(s, f, dichte) {
  const { k } = f, v = f.auftrag.viertel;
  if (f.auftrag.typ !== 'verkaufen' || f.karte !== 'stadt' || !k.amPlatz || k.flieht > s.zeit || f.ware < 1 || stufe(s, v) === 4) return;
  const g = s.gebiete.get(v), w = viertelDaten(v)?.wohlstand ?? 1, h = s.hitze.get(v) ?? 0;
  const lage = g?.besitzer === 'ich' ? 1.25 : g?.besitzer ? 0.8 : 1;
  k.offen = (k.offen ?? 0) + 0.115 * (0.45 + 0.28 * f.werte.verkauf) * (0.85 + 0.15 * w) * lage * (0.6 + f.stimmung / 160) * (s.nacht ? 1.2 : 1)
    * (s.logistik.kundschaft?.(v) || 1) * (1 - Math.max(0, h - 60) / 70) / (1 + 0.28 * (dichte - 1));
  if (k.offen < 1) return;
  const n = Math.min(Math.floor(k.offen), Math.floor(f.ware)), preis = strassenpreis(s, v) * (0.92 + s.zufall() * 0.16);
  k.offen -= Math.floor(k.offen);
  const meins = preis * n * (1 - f.lohn / 100);
  f.ware -= n;
  f.geld = rund(f.geld + meins, 2);
  f.erfahrung += n;
  f.werte.verkauf = rund(Math.min(5, f.werte.verkauf + 0.004 * n * (5.3 - f.werte.verkauf)), 4);
  verkauft(s, n, meins, v, 1 + 0.15 * (dichte - 1));
  if (nah(f, s.ich, 700)) s.effekt({ typ: 'geld', x: f.x, y: f.y - 50, text: `+${dollar(meins)}`, karte: f.karte });
}

export function verkauft(s, n, geld, viertel, dichte = 1) {
  s.zaehlen('wareVerkauft', n);
  s.zaehlen('geldVerdient', geld);
  s.konto.ruf += n * 0.06;
  s.fahndungPlus(n * 0.05);
  if (viertel) { einflussBewegen(s, viertel, n * 0.22); hitzePlus(s, viertel, n * 0.075 * dichte); }
}

/** Auftrag `verkaufen`: an einer Ecke im Viertel stehen, nie neben Schule oder Spielplatz. */
export function verkaufenTick(s, f, dt) {
  const { k, auftrag: a } = f;
  if (f.karte !== 'stadt') { f.animation = 'stehen'; k.amPlatz = false; return; }
  // Leere Taschen: beim nächsten eigenen Lager selbst nachholen.
  if (f.ware < 2 && !k.lager && s.zeit >= (k.lagerZeit ?? 0)) { k.lagerZeit = s.zeit + 5; k.lager = naechstesLager(s, f); k.lagerZiel = null; }
  if (k.lager) {
    k.amPlatz = false;
    if (!(s.logistik.bestand?.get(k.lager) >= 1)) { k.lager = null; return; }
    k.lagerZiel ??= vorPlatz(k.lager);
    if (!k.lagerZiel || gehen(s, f, dt, k.lagerZiel, tempoVon(f), 40)) { if (k.lagerZiel) f.ware += ganz(s.logistik.entnehmen?.(k.lager, dealerMax(f) - Math.floor(f.ware)), 0, 200, 0); k.lager = null; }
    return;
  }
  if (!k.ecke || k.eckeIn !== a.viertel || s.zeit > k.eckeBis) {
    for (let i = 0; i < 6; i++) { k.ecke = punktIn(s, 'stadt', a.viertel); if (!s.schulNah({ ...k.ecke, karte: 'stadt' })) break; }
    k.eckeIn = a.viertel; k.eckeBis = s.zeit + 60 + s.zufall() * 80;
  }
  if (gehen(s, f, dt, k.ecke, tempoVon(f) * 0.8)) k.amPlatz = !s.schulNah(f);
  else if (viertelVon(f) !== a.viertel) k.amPlatz = false;
}

export function naechstesLager(s, f) {
  let id = null, d = Infinity;
  for (const [platz, menge] of s.logistik.bestand ?? []) {
    if (!(menge >= 1) || s.bauten.get(platz)?.besitzer !== 'ich') continue;
    const p = vorPlatz(platz), e = p ? abstand(p, f) : Infinity;
    if (e < d) { d = e; id = platz; }
  }
  return id;
}

/** Auftrag `produzieren`: in einem eigenen Gebäude oder auf der Plantage. */
export function produzierenTick(s, f, dt) {
  const { k, auftrag: a } = f;
  if (a.platz) { if (f.karte === 'stadt') { if (k.platz !== a.platz) { k.platz = a.platz; k.arbeit = vorPlatz(a.platz); } if (k.arbeit) gehen(s, f, dt, k.arbeit, tempoVon(f), 40); } return; }
  if (f.karte === 'stadt') {
    if (gehen(s, f, dt, ort('stadt', 'flugplatz'), tempoVon(f), 50)) { const p = ort('plantage', 'flugplatz'); f.karte = 'plantage'; f.x = p.x; f.y = p.y; k.pfad.length = 0; k.platz = undefined; }
    return;
  }
  const l = ort('plantage', 'labor');
  if (k.platz !== 'labor') { k.platz = 'labor'; k.arbeit = { x: l.x + (s.zufall() - 0.5) * 70, y: l.y + s.zufall() * 20 }; }
  k.amWerk = gehen(s, f, dt, k.arbeit, tempoVon(f), 45);
}

export function plantageSekunde(s) {
  let n = 0;
  for (const f of mitBeruf(s, 'arbeiter')) {
    if (f.karte !== 'plantage' || !lebt(f) || f.auftrag.typ !== 'produzieren' || !f.k.amWerk) continue;
    n += 0.03 * (0.6 + 0.14 * (f.werte.tempo + f.werte.loyalitaet));
    f.erfahrung = rund(f.erfahrung + 0.02, 2);
  }
  const vorher = Math.floor(s.plantage.ware);
  s.plantage.ware = Math.min(600, s.plantage.ware + n);
  const neu = Math.floor(s.plantage.ware) - vorher;
  if (neu > 0) s.zaehlen('produziert', neu, { karte: 'plantage' });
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
  for (const art of ['boot', 'flugzeug']) {
    if (!s.wege[art]) continue;
    const w = wegWerte(s, art);
    s.lieferung[art] = Math.min(s.lieferung[art], w.dauer) - 1;
    if (s.lieferung[art] <= 0) { s.lieferung[art] = w.dauer; liefern(s, art, w); }
    if (!naechste || s.lieferung[art] < naechste) { naechste = s.lieferung[art]; menge = w.menge; }
  }
  s.wege.naechste = Math.ceil(naechste);
  s.wege.menge = menge;
}

function liefern(s, art, w) {
  const { konto } = s, name = WEGE[art].name;
  let extra = 0;
  if (art === 'flugzeug') { extra = Math.floor(s.plantage.ware); s.plantage.ware -= extra; }
  const vorrat = konto.lagerWare + [...(s.logistik.bestand?.values() ?? [])].reduce((a, b) => a + b, 0), voll = vorrat > w.menge * 4;
  let n = voll ? 0 : Math.min(w.menge, Math.floor((konto.lagerGeld * 0.6) / w.stueck));
  if (n < 1 && !extra) { s.melden(voll ? `${name}: Lager voll, Lieferung verschoben.` : `${name}: zu wenig Bargeld im Versteck für die Lieferung.`, 'info'); return; }
  konto.lagerGeld = rund(Math.max(0, konto.lagerGeld - n * w.stueck), 2);
  n += extra;
  const risiko = klemme(0.05 + konto.fahndung / 400 - (s.gunst.militaer > 0 ? 0.12 : 0) - s.gunst.politik * 0.015, 0.01, 0.3);
  if (!w.bahn && s.zufall() < risiko) { const weg = Math.ceil(n * 0.5); n -= weg; s.melden(`${name} kontrolliert: ${weg} Pakete beschlagnahmt.`, 'schlecht'); }
  if (n > 0 && s.logistik.ankunft?.(w.bahn ? 'landebahn' : WEGE[art].ort, n) === true) s.melden(`${name} ist da: ${n} Pakete warten auf einen Laster.`, 'gut');
  else { konto.lagerWare += n; s.melden(`${name} ist da: ${n} Pakete liegen im Versteck.`, 'gut'); }
}

export function geschaefteSekunde(s) {
  const { klub, konto } = s;
  if (klub.stufe) klub.kasse = Math.min(KLUB[klub.stufe - 1].proMinute * 8, klub.kasse + (KLUB[klub.stufe - 1].proMinute / 60) * s.bonus('klub'));
  if (!s.filialen) return;
  const n = Math.min(konto.lagerWare, s.filialen * 0.12), geld = n * 31;
  if (!(n > 0)) return;
  konto.lagerWare = Math.max(0, konto.lagerWare - n);
  konto.lagerGeld += geld;
  s.zaehlen('wareVerkauft', n);
  s.zaehlen('geldVerdient', geld);
}
export const filialPreis = (s) => Math.round((45000 * 1.55 ** s.filialen) / 1000) * 1000;
export const stadtName = (n) => STAEDTE[n % STAEDTE.length] + (n >= STAEDTE.length ? ` ${Math.floor(n / STAEDTE.length) + 1}` : '');

// --- Menschen ---

/** Dealer: Anteil in Prozent, in heißen Vierteln mit Gefahrenzulage. Alle anderen: Dollar am Tag. */
export function lohnFuer(s, f) {
  if (f.art === 'dealer') return Math.round(klemme(16 + f.werte.verkauf * 3 + (hat(f, 'gierig') ? 4 : 0) + Math.max(0, (s.hitze.get(f.auftrag.viertel) ?? 0) - 40) / 8, 15, 45));
  const kaempfer = f.art === 'kaempfer', w = kaempfer ? f.werte.kampf : f.werte.tempo;
  return Math.round((kaempfer ? 18 : 12) + w * (kaempfer ? 14 : 9) + (f.vorarbeiter ? 40 : 0));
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
      f.stimmung = Math.min(100, f.stimmung + 4);
    } else { offen++; f.stimmung = Math.max(0, f.stimmung - 25); }
  }
  if (summe) s.melden(`Zahltag: ${dollar(summe)} Lohn ausgezahlt.`, 'info');
  if (offen) s.melden(`${offen} ${offen === 1 ? 'Person hat' : 'Leute haben'} keinen Lohn bekommen. Das wird sich rächen.`, 'schlecht');
}

/** Alle 10 Sekunden: Laune, Lohnforderungen, Weglaufen, Verrat. */
export function launePruefen(s) {
  for (const f of [...s.listen.eigene]) {
    if (!lebt(f) || imWagen(f)) continue;
    const { k } = f;
    f.stimmung += klemme(42 + f.werte.loyalitaet * 6 + Math.min(8, s.konto.ruf / 80) - f.stimmung, -0.5, 0.6);
    if (f.art === 'dealer' && f.auftrag.typ === 'verkaufen' && f.ware < 1) f.stimmung -= 0.7;
    if (f.forderung && s.zeit > k.fordertSeit + 90) f.stimmung -= 1.5;
    if (f.leben < f.maxLeben && s.zeit - k.treffer > 12) f.leben = Math.min(f.maxLeben, f.leben + 8);
    f.stimmung = rund(klemme(f.stimmung, 0, 100), 2);
    const soll = lohnFuer(s, f);
    if (!f.forderung && s.zeit > (k.lohnAb ?? 0) && soll >= f.lohn + (f.art === 'dealer' ? 2 : 5) && s.zufall() < 0.25) {
      f.forderung = Math.round(soll * (hat(f, 'gierig') ? 1.1 : 1));
      k.fordertSeit = s.zeit;
      sprich(s, f, 'gier', 6);
      s.melden(`${f.name} will mehr: ${f.art === 'dealer' ? `${f.forderung} % Anteil` : `${f.forderung} $ am Tag`}.`, 'info');
    }
    if (f.stimmung < 32 && !k.gewarnt) { k.gewarnt = true; s.melden(`${f.name} ist unzufrieden. Zeit für eine Prämie oder ein gutes Wort.`, 'info'); } else if (f.stimmung > 45) k.gewarnt = false;
    if (hat(f, 'verraeter') && f.stimmung < 42 && s.zufall() < 0.025) {
      s.fahndungPlus(18);
      if (f.auftrag.viertel) hitzePlus(s, f.auftrag.viertel, 10);
      s.spitzel.ereignis?.('verrat', { figur: f.id });
      s.melden(`${f.name} ist untergetaucht. Man munkelt, bei der Polizei.`, 'schlecht');
      entfernen(s, f);
      if (s.zufall() < 0.5) razziaPlanen(s);
    } else if (!hat(f, 'treu') && ((f.stimmung < 22 && s.zufall() < 0.07) || (hat(f, 'gierig') && f.art === 'dealer' && f.geld > 700 && s.zufall() < 0.02))) {
      s.melden(`${f.name} ist abgehauen${f.geld >= 1 || f.ware >= 1 ? `, mit ${dollar(f.geld)} und ${Math.floor(f.ware)} Paketen` : ''}.`, 'schlecht');
      entfernen(s, f);
    }
  }
}

/** Neuer Tag: Marktlage ändert sich. */
export function markttag(s) {
  s.markt = rund(klemme(s.markt + (s.zufall() - 0.5) * 0.24 + (1 - s.markt) * 0.4, 0.8, 1.25), 2);
  if (s.markt > 1.12) s.melden('Die Nachfrage ist hoch, die Preise steigen.', 'gut');
  else if (s.markt < 0.9) s.melden('Der Markt ist überschwemmt, die Preise fallen.', 'info');
}
