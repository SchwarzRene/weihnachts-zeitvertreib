// Arbeiten, Börse, Kasino, Versteigerungen. Hier entsteht nie ein Minus.
import { AKTIEN, KRYPTO, dividende, firmenname, hebelMax, hebelgebuehr, kryptoKauf, kryptoLage, kryptoVerkauf, kurs, nachfuehren, spanne } from '../geld/boerse.js';
import { automat, blackjackStart, blackjackZug, einsatzGueltig, roulette } from '../geld/kasino.js';
import { aktuellesGeschaeft } from '../geld/geschaefte.js';
import { AKTIEN_MAX, HEBEL, SCHICHT, WAFFEN, dollar, ganz, istObjekt, klemme, rund, wert, zahl } from './werte.js';
import { geschenktePerson } from './handlungen.js';
import { heimDazu } from '../handel/hallen.js';

const ja = (text = '', mehr) => ({ ok: true, text, ...mehr });
const nein = (text, mehr) => ({ ok: false, text, ...mehr });
const aktie = (id) => AKTIEN.find((a) => a.id === id);

// --- Schicht im Laden ---

export const schichtLohn = (s) => SCHICHT.lohn + Math.min(SCHICHT.erhoehungMax, s.schichten);

export function arbeiten(s, test) {
  if (!s.nahe('laden')) return nein('Dafür musst du zum Laden.');
  if (s.schicht) return nein('Du arbeitest schon.');
  if (s.fahren.auto) return nein('Steig erst aus.');
  if (test) return ja();
  s.schicht = { rest: SCHICHT.dauer, verdient: schichtLohn(s), trinkgeld: 0 };
  return ja('Die Schicht beginnt.');
}

export function trinkgeld(s, punkte) {
  if (!s.schicht) return nein('Gerade arbeitest du nicht.');
  // Höchstens so viel, wie in der vergangenen Zeit überhaupt zu schaffen war.
  const bisher = SCHICHT.trinkgeld * (1 - s.schicht.rest / SCHICHT.dauer) + 2;
  const neu = Math.min(bisher, SCHICHT.trinkgeld, s.schicht.trinkgeld + zahl(punkte, 0, 5, 0));
  const plus = Math.max(0, neu - s.schicht.trinkgeld);
  s.schicht.trinkgeld = rund(s.schicht.trinkgeld + plus, 2);
  return ja(plus >= 0.5 ? `+${dollar(plus)} Trinkgeld` : '');
}

export function schichtTick(s, dt) {
  if (!s.schicht || (s.schicht.rest -= dt) > 0) return;
  const summe = Math.round(s.schicht.verdient + s.schicht.trinkgeld);
  s.schicht = null;
  s.schichten++;
  s.gutschreiben(summe, 'bank');
  s.sauber(summe);
  s.zaehlen('schichten');
  s.melden(`Schicht vorbei: ${dollar(summe)} aufs Konto.`, 'gut');
}

// --- Börse ---

const kursJetzt = (s, id) => kurs(id, s.jetzt(), s.saat);
// Aktien werden regelmäßig geteilt; erst danach passen Stückzahl und Kurs wieder zusammen.
function nachgefuehrt(s, id) {
  const p = s.depot[id] && nachfuehren(s.depot[id], id, s.jetzt(), s.saat);
  if (!p?.pleite) return p;
  // Die Firma ist untergegangen, vom Einsatz bleibt nichts. Unter dem Kürzel steht jetzt eine andere.
  delete s.depot[id];
  s.zaehlen('boerseGewinn', -p.bezahlt);
  s.melden(`${firmenname(id, p.pleite - 1000, s.saat)} ist pleite. Deine ${dollar(p.bezahlt)} sind weg.`, 'schlecht');
  return undefined;
}
const firma = (s, id) => firmenname(id, s.jetzt(), s.saat);
/** Was die Position nach Abzug des Geliehenen wert ist, vor Gebühr. */
export function positionswert(s, id) {
  const p = nachgefuehrt(s, id);
  if (!p) return 0;
  return Math.max(0, p.stueck * (kursJetzt(s, id) - p.einstand * (1 - 1 / p.hebel)));
}
export const depotwert = (s) => Object.keys(s.depot).reduce((n, id) => n + positionswert(s, id), 0);

export function aktieKaufen(s, d) {
  const a = aktie(d.id), hebel = wert(HEBEL, d.hebel ?? 1) === undefined ? 0 : Number(d.hebel ?? 1);
  if (!s.nahe('boerse')) return nein('Gehandelt wird nur an der Börse.');
  if (!a || !hebel) return nein('Diese Aktie gibt es nicht.');
  const betrag = ganz(d.betrag, 0, AKTIEN_MAX, 0);
  if (betrag < 10) return nein('Mindestens 10 $.');
  if (hebel > hebelMax(a.id)) return nein(`Für ${firma(s, a.id)} gibt es höchstens Hebel ${hebelMax(a.id)}.`);
  if (betrag < HEBEL[hebel]) return nein(`Hebel ${hebel} gibt es ab ${dollar(HEBEL[hebel])}.`);
  if (s.konto.bank < betrag) return nein('So viel ist nicht auf der Bank.');
  const alt = nachgefuehrt(s, a.id);
  if (alt && alt.hebel !== hebel) return nein(`Du hältst diese Aktie mit Hebel ${alt.hebel}. Verkauf sie erst.`);
  if (alt && positionswert(s, a.id) + betrag > AKTIEN_MAX) return nein('Mehr nimmt der Makler von dir nicht an.');
  const k = kursJetzt(s, a.id) * (1 + spanne(a.id)), stueck = (betrag * hebel) / k;
  s.konto.bank = rund(s.konto.bank - betrag, 2);
  s.depot[a.id] = alt ? { stueck: alt.stueck + stueck, einstand: (alt.stueck * alt.einstand + stueck * k) / (alt.stueck + stueck), hebel, bezahlt: alt.bezahlt + betrag, stand: s.jetzt() } : { stueck, einstand: k, hebel, bezahlt: betrag, stand: s.jetzt() };
  return ja(`${firma(s, a.id)}: für ${dollar(betrag)} gekauft${hebel > 1 ? `, Hebel ${hebel}` : ''}.`);
}

export function aktieVerkaufen(s, d) {
  const a = aktie(d.id), p = a && s.depot[a.id], anteil = zahl(d.anteil, 0, 1, 1);
  if (!s.nahe('boerse')) return nein('Gehandelt wird nur an der Börse.');
  if (!p || !nachgefuehrt(s, a.id)) return nein('Davon hast du nichts.');
  if (anteil <= 0) return nein('Wie viel denn?');
  const erloes = Math.floor(aufloesen(s, a.id, anteil));
  s.konto.bank = rund(s.konto.bank + erloes, 2);
  return ja(`${firma(s, a.id)}: für ${dollar(erloes)} verkauft.`);
}

function aufloesen(s, id, anteil) {
  const p = nachgefuehrt(s, id), gebuehr = p.stueck * kursJetzt(s, id) * spanne(id) * anteil;
  const erloes = Math.max(0, positionswert(s, id) * anteil - gebuehr), bezahlt = p.bezahlt * anteil;
  s.zaehlen('boerseGewinn', erloes - bezahlt);
  if (anteil > 0.999) delete s.depot[id]; else { p.stueck *= 1 - anteil; p.bezahlt -= bezahlt; }
  return erloes;
}

/** Der Gerichtsvollzieher (bank.js) löst alles auf. */
export const depotAufloesen = (s) => Object.keys(s.depot).filter((id) => nachgefuehrt(s, id)).reduce((n, id) => n + Math.floor(aufloesen(s, id, 1)), 0);

/** Hebelpositionen werden glattgestellt, bevor sie ins Minus rutschen. */
export function depotSekunde(s) {
  for (const id of Object.keys(s.depot)) {
    const p = nachgefuehrt(s, id);
    if (!p || p.hebel === 1 || positionswert(s, id) > p.stueck * kursJetzt(s, id) * 0.1 / p.hebel) continue;
    const rest = Math.floor(aufloesen(s, id, 1));
    s.konto.bank += rest;
    s.melden(`${firma(s, id)}: Dein Hebelkauf wurde zwangsweise verkauft, ${dollar(rest)} sind übrig.`, 'schlecht');
  }
}

/** Einmal je Spieltag: Zins für das Geliehene, abgezogen vom Wert der Position, und Dividenden aufs Konto. */
export function depotTag(s) {
  let summe = 0;
  for (const id of Object.keys(s.depot)) {
    const w = positionswert(s, id), p = s.depot[id];
    if (!p) continue;
    if (p.hebel > 1 && w > 0) p.stueck *= Math.max(0.01, 1 - hebelgebuehr(p, 1) / w);
    summe += dividende(p, id, s.jetzt(), s.saat);
  }
  if (summe < 0.01) return;
  s.gutschreiben(summe, 'bank');
  s.sauber(summe);
  if (summe >= 1) s.melden(`Dividenden: ${dollar(summe)} aufs Konto.`, 'gut');
}

// --- Krypto beim Bastler ---

/** Was die Münzen beim Verkauf jetzt bringen. */
export const kryptowert = (s) => (s.krypto ? KRYPTO.reduce((n, k) => n + kryptoLage(s.krypto, k.id, s.jetzt(), s.saat).wert, 0) : 0);

export function kryptoKaufen(s, d, test) {
  if (!s.nahe('boerse')) return nein('Der Bastler sitzt in der Garage hinter der Börse.');
  const zahlart = d.zahlart === 'bank' ? 'bank' : 'bar', e = kryptoKauf(s.krypto, d.id, d.betrag, s.jetzt(), s.saat);
  if (!e.ok) return nein(e.text);
  if (test) return ja();
  if (!s.zahlen(e.betrag, zahlart)) return nein(zahlart === 'bank' ? 'So viel ist nicht auf der Bank.' : 'So viel Bargeld hast du nicht dabei.');
  s.krypto = e.zustand;
  return ja(e.text);
}

export function kryptoVerkaufen(s, d, test) {
  if (!s.nahe('boerse')) return nein('Der Bastler sitzt in der Garage hinter der Börse.');
  const e = kryptoVerkauf(s.krypto, d.id, d.anteil ?? 1, s.jetzt(), s.saat);
  if (!e.ok) return nein(e.text);
  if (test) return ja();
  s.krypto = e.zustand;
  s.gutschreiben(e.betrag, 'bank');
  s.zaehlen('kryptoGewinn', e.gewinn);
  return ja(e.text);
}

// --- Kasino ---

export const tischlimit = (s) => Math.round(klemme(s.vermoegen * 0.05, 500, 50000) / 100) * 100;

function einsatzZahlen(s, betrag) {
  const bar = Math.min(betrag, Math.floor(s.konto.geld));
  if (!s.zahlen(betrag, 'beides')) return false;
  // Dicke Bündel am Spieltisch fallen auf.
  if (bar > 2000) s.fahndungPlus(Math.min(5, bar / 4000), 'Kasino');
  return true;
}

export function wetten(s, d) {
  if (!s.nahe('kasino')) return nein('Gespielt wird nur im Kasino.');
  const limit = tischlimit(s), auszahlen = (n) => { if (n > 0) s.gutschreiben(Math.floor(n), 'bank'); };
  if (d.spiel === 'roulette') {
    const liste = (Array.isArray(d.einsaetze) ? d.einsaetze : []).slice(0, 40).filter(istObjekt).map((e) => ({ art: e.art, wert: e.wert, betrag: ganz(e.betrag, 0, 1e7, 0) })).filter(einsatzGueltig);
    const summe = liste.reduce((n, e) => n + e.betrag, 0);
    if (!summe) return nein('Setz erst etwas.');
    if (summe > limit) return nein(`Tischlimit: ${dollar(limit)}.`);
    if (!einsatzZahlen(s, summe)) return nein('So viel Geld hast du nicht.');
    const ergebnis = roulette(liste, s.zufall);
    auszahlen(ergebnis.auszahlung);
    s.zaehlen('kasinoGewinn', ergebnis.auszahlung - summe);
    return ja(ergebnis.auszahlung > summe ? `${ergebnis.zahl}: ${dollar(ergebnis.auszahlung)} ausgezahlt.` : `${ergebnis.zahl} ${ergebnis.farbe}.`, { ergebnis });
  }
  const einsatz = ganz(d.einsatz, 0, 1e7, 0);
  if (d.spiel === 'automat') {
    if (einsatz < 1) return nein('Setz erst etwas.');
    if (einsatz > limit) return nein(`Limit: ${dollar(limit)}.`);
    if (!einsatzZahlen(s, einsatz)) return nein('So viel Geld hast du nicht.');
    const ergebnis = automat(einsatz, s.zufall);
    auszahlen(ergebnis.auszahlung);
    s.zaehlen('kasinoGewinn', ergebnis.auszahlung - einsatz);
    return ja(ergebnis.auszahlung ? `${dollar(ergebnis.auszahlung)} ausgezahlt.` : 'Nichts.', { ergebnis });
  }
  if (d.spiel !== 'blackjack') return nein('Dieses Spiel gibt es hier nicht.');
  if (s.hand && !s.hand.fertig) {
    if (!['karte', 'halten', 'verdoppeln'].includes(d.zug)) return nein('Karte, halten oder verdoppeln?');
    if (d.zug === 'verdoppeln' && !s.hand.darfVerdoppeln) return nein('Verdoppeln geht nur mit zwei Karten.');
    if (d.zug === 'verdoppeln' && !einsatzZahlen(s, s.hand.einsatz)) return nein('Zum Verdoppeln fehlt dir Geld.');
    s.hand = blackjackZug(s.hand, d.zug, s.zufall);
  } else {
    if (einsatz < 1) return nein('Setz erst etwas.');
    if (einsatz > limit) return nein(`Tischlimit: ${dollar(limit)}.`);
    if (!einsatzZahlen(s, einsatz)) return nein('So viel Geld hast du nicht.');
    s.hand = blackjackStart(einsatz, s.zufall);
  }
  if (s.hand.fertig) { auszahlen(s.hand.auszahlung); s.zaehlen('kasinoGewinn', s.hand.auszahlung - s.hand.einsatz); }
  return ja('', { ergebnis: s.hand });
}

// --- Versteigerungen ---

const allein = (s) => !s.fremde.size;
/** Allein richtet sich die Größe nach dem eigenen Vermögen, mit anderen müssen alle dasselbe sehen. */
const phaseVon = (s) => (allein(s) ? [2000, 12000, 60000, 300000].filter((g) => s.vermoegen > g).length : null);

export function geschaeftSekunde(s) {
  const t = s.jetzt(), g = s.geschaeft;
  if (g) {
    const meins = s.gebote.get('ich');
    if (meins && t < g.endet && ++s.gebotTakt % 5 === 0) s.raus('gebot', { id: g.id, betrag: meins });
    if (t < g.endet + 3000) return;
    s.geschaeft = null;
    zuschlag(s, g);
    s.gebote.clear();
    return;
  }
  const neu = aktuellesGeschaeft(t, s.saat, phaseVon(s));
  if (!neu || neu.id === s.letztesGeschaeft || neu.endet - t < 20000) return;
  // Neulinge erfahren nichts davon, nach fünf Minuten nur von harmlosen Sachen.
  if (!s.dabei && !(s.zeit >= 300 && ['grundstueck', 'koffer'].includes(neu.art))) return;
  s.letztesGeschaeft = neu.id;
  s.gebote.clear();
  s.geschaeft = { ...neu, hoechstgebot: 0, hoechstbietender: null };
  s.melden(`Versteigerung: ${neu.titel}. Eine Minute Zeit.`, 'info');
}

/** Alle rechnen dasselbe aus: höchstes Gebot, bei Gleichstand der kleinere Name. */
function rangliste(s) {
  let bester = null;
  for (const [wer, betrag] of s.gebote) {
    const name = wer === 'ich' ? s.name : wer;
    if (!bester || betrag > bester.betrag || (betrag === bester.betrag && name < bester.name)) bester = { wer, name, betrag };
  }
  if (s.geschaeft) Object.assign(s.geschaeft, { hoechstgebot: bester?.betrag ?? 0, hoechstbietender: bester ? (bester.wer === 'ich' ? 'ich' : bester.name) : null });
  return bester;
}

export function bieten(s, d) {
  const g = s.geschaeft;
  if (!g || d.id !== g.id || s.jetzt() > g.endet - 2000) return nein('Die Versteigerung ist vorbei.');
  const betrag = ganz(d.betrag, 0, 1e9, 0), noetig = Math.max(g.mindestgebot, g.hoechstgebot + 1);
  if (g.hoechstbietender === 'ich') return nein('Du bist schon Höchstbietender.');
  if (betrag < noetig) return nein(`Mindestens ${dollar(noetig)}.`);
  if (s.konto.geld + s.konto.bank < betrag) return nein('So viel Geld hast du nicht.');
  s.gebote.set('ich', betrag);
  s.raus('gebot', { id: g.id, betrag });
  rangliste(s);
  return ja(`Du bietest ${dollar(betrag)}.`);
}

export function fremdesGebot(s, name, d) {
  const g = s.geschaeft;
  if (!g || d.id !== g.id || s.jetzt() > g.endet + 2000 || typeof d.betrag !== 'number') return;
  const betrag = ganz(d.betrag, 0, 1e9, 0);
  if (betrag < g.mindestgebot || betrag <= (s.gebote.get(name) ?? 0) || s.gebote.size > 30) return;
  const vorher = g.hoechstbietender;
  s.gebote.set(name, betrag);
  rangliste(s);
  if (vorher === 'ich' && g.hoechstbietender !== 'ich') s.melden(`${name} überbietet dich mit ${dollar(betrag)}.`, 'info');
}
export function bandeBietet(s, bande, betrag) {
  if (!allein(s) || !s.istBande(bande)) return false;
  fremdesGebot(s, bande, { id: s.geschaeft?.id, betrag });
  return s.geschaeft?.hoechstbietender === bande;
}

function zuschlag(s, g) {
  s.geschaeft = g;
  let b = rangliste(s);
  if (b?.wer === 'ich' && !s.zahlen(b.betrag, 'beides')) { s.melden('Zuschlag, aber du kannst nicht mehr zahlen. Peinlich.', 'schlecht'); s.gebote.delete('ich'); b = null; }
  s.geschaeft = null;
  if (!b) return;
  if (b.wer === 'ich') { s.zaehlen('geschaefte'); belohnen(s, g); return; }
  if (s.istBande(b.wer)) { const k = s.rivalen.gruppen?.get(b.wer); if (k) k.geld = Math.max(0, k.geld - b.betrag); }
  if (s.gebote.has('ich')) s.melden(`${s.istBande(b.wer) ? s.bandenName(b.wer) : b.name} bekommt den Zuschlag für ${dollar(b.betrag)}.`, 'info');
}

function belohnen(s, g) {
  const w = g.werte;
  let text = g.titel;
  if (g.art === 'lieferung') { const rest = heimDazu(s, { schnee: w.ware }); text = rest ? `Zu Hause ist kein Platz für alles: ${rest} Pakete gehen in die Hafenhalle.` : `${w.ware} Pakete liegen bei dir zu Hause.`; } else if (g.art === 'exklusiv') { s.exklusiv = { viertel: w.viertel, bis: s.zeit + w.sekunden, faktor: w.faktor }; text = 'Das Viertel gehört für eine Weile deinen Leuten.'; } else if (g.art === 'waffen') { s.waffen[w.waffe] += w.anzahl; s.zaehlen('waffen', w.anzahl); text = `${w.anzahl}× ${WAFFEN[w.waffe].name}.`; } else if (g.art === 'schutz') {
    if (w.ziel === 'politik') s.gunst.polizei += w.sekunden; else s.gunst[w.ziel] += w.sekunden;
    s.konto.fahndung = Math.max(0, s.konto.fahndung - 15);
    text = 'Jemand schaut jetzt eine Weile weg.';
  } else if (g.art === 'leute') { const f = geschenktePerson(s, w.als, w.stufe); text = `${f.name} arbeitet jetzt für dich.`; } else if (g.art === 'koffer') { s.konto.geld += w.geld; text = `${dollar(w.geld)} waren im Koffer.`; } else if (g.art === 'grundstueck') { s.baurabatt = Math.max(s.baurabatt, w.rabatt); text = `Dein nächster Bau kostet ${Math.round(w.rabatt * 100)} % weniger.`; }
  s.melden(`Zuschlag! ${text}`, 'gut');
}
