// Glücksspiel ohne DOM. auszahlung ist immer der volle Betrag, der zurückkommt, der Einsatz ist also enthalten.

const ROTE = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const KESSEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const farbeVon = zahl => zahl === 0 ? 'gruen' : ROTE.has(zahl) ? 'rot' : 'schwarz';

// art -> [Faktor inklusive Einsatz, trifft(zahl, wert), gültige Werte]
const WETTEN = {
  zahl: [36, (z, w) => z === w, w => Number.isInteger(w) && w >= 0 && w <= 36],
  dutzend: [3, (z, w) => z > 0 && Math.ceil(z / 12) === w, w => w === 1 || w === 2 || w === 3],
  kolonne: [3, (z, w) => z > 0 && (z - 1) % 3 + 1 === w, w => w === 1 || w === 2 || w === 3],
  rot: [2, z => farbeVon(z) === 'rot'],
  schwarz: [2, z => farbeVon(z) === 'schwarz'],
  gerade: [2, z => z > 0 && z % 2 === 0],
  ungerade: [2, z => z % 2 === 1],
  niedrig: [2, z => z >= 1 && z <= 18],
  hoch: [2, z => z >= 19],
};
export function einsatzGueltig(e) {
  if (!e || !Object.hasOwn(WETTEN, e.art)) return false;
  const pruefe = WETTEN[e.art][2];
  return Number.isFinite(e.betrag) && e.betrag > 0 && (!pruefe || pruefe(e.wert));
}

// Ungültige Einsätze zählen nicht mit
export function roulette(einsaetze, zufall = Math.random) {
  const zahl = Math.floor(zufall() * 37);
  let auszahlung = 0;
  for (const e of einsaetze) {
    if (!einsatzGueltig(e)) continue;
    const [faktor, trifft] = WETTEN[e.art];
    if (trifft(zahl, e.wert)) auszahlung += e.betrag * faktor;
  }
  return { zahl, farbe: farbeVon(zahl), auszahlung };
}

// Alle drei Walzen tragen denselben Streifen, jedes Feld ist gleich wahrscheinlich
export const STREIFEN = ['muenze', 'limette', 'palme', 'muenze', 'anker', 'limette', 'palme', 'sieben', 'muenze', 'limette',
  'anker', 'palme', 'muenze', 'limette', 'papagei', 'palme', 'muenze', 'anker', 'limette', 'sieben'];
export const GEWINNE = [
  { symbol: 'papagei', anzahl: 3, faktor: 650 },
  { symbol: 'sieben', anzahl: 3, faktor: 100 },
  { symbol: 'anker', anzahl: 3, faktor: 40 },
  { symbol: 'palme', anzahl: 3, faktor: 15 },
  { symbol: 'limette', anzahl: 3, faktor: 8 },
  { symbol: 'muenze', anzahl: 3, faktor: 5 },
  { symbol: 'muenze', anzahl: 2, faktor: 2 },
];
export function automatFaktor(walzen) {
  for (const g of GEWINNE) if (walzen.filter(w => w === g.symbol).length === g.anzahl) return g.faktor;
  return 0;
}
export function automatQuote() {
  let summe = 0, treffer = 0;
  for (const a of STREIFEN) for (const b of STREIFEN) for (const c of STREIFEN) {
    const f = automatFaktor([a, b, c]);
    summe += f; if (f) treffer++;
  }
  return { rueckzahlung: summe / STREIFEN.length ** 3, trefferchance: treffer / STREIFEN.length ** 3 };
}
// felder = Position je Walze auf dem Streifen, für die Anzeige
export function automat(einsatz, zufall = Math.random) {
  const felder = [0, 0, 0].map(() => Math.floor(zufall() * STREIFEN.length));
  const walzen = felder.map(i => STREIFEN[i]);
  return { walzen, felder, auszahlung: Math.floor(einsatz * automatFaktor(walzen)) };
}

// Karten 0..311: sechs Decks, daraus Farbe und Wert
const FARBEN = ['pik', 'herz', 'karo', 'kreuz'];
const BILDER = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K'];
export const karteVon = nr => ({ farbe: FARBEN[Math.floor(nr / 13) % 4], bild: BILDER[nr % 13] });
export function blackjackWert(karten) {
  let summe = 0, asse = 0;
  for (const nr of karten) {
    const w = Math.min(10, nr % 13 + 1);
    summe += w; if (w === 1) asse++;
  }
  const weich = asse > 0 && summe <= 11;
  return { summe: weich ? summe + 10 : summe, weich };
}
function ziehe(hand, zufall) {
  let nr;
  do nr = Math.floor(zufall() * 312); while (hand.spieler.includes(nr) || hand.haus.includes(nr) || hand.verdeckt === nr);
  return nr;
}
const istBlackjack = karten => karten.length === 2 && blackjackWert(karten).summe === 21;

function abrechnen(hand, zufall) {
  hand.haus.push(hand.verdeckt); hand.verdeckt = null;
  const s = blackjackWert(hand.spieler).summe;
  const spielerBj = istBlackjack(hand.spieler), hausBj = istBlackjack(hand.haus);
  if (s <= 21 && !spielerBj && !hausBj) while (blackjackWert(hand.haus).summe < 17) hand.haus.push(ziehe(hand, zufall));
  const h = blackjackWert(hand.haus).summe;
  let faktor;
  if (s > 21) { hand.ergebnis = 'ueberkauft'; faktor = 0; }
  else if (spielerBj && !hausBj) { hand.ergebnis = 'blackjack'; faktor = 2.5; }
  else if (hausBj && !spielerBj) { hand.ergebnis = 'verloren'; faktor = 0; }
  else if (h > 21 || s > h) { hand.ergebnis = 'gewonnen'; faktor = 2; }
  else if (s === h) { hand.ergebnis = 'unentschieden'; faktor = 1; }
  else { hand.ergebnis = 'verloren'; faktor = 0; }
  hand.fertig = true; hand.darfVerdoppeln = false;
  hand.auszahlung = Math.floor(hand.einsatz * faktor);
  return hand;
}

// hand: { einsatz, spieler: [nr], haus: [nr], verdeckt: nr|null, darfVerdoppeln, fertig, ergebnis, auszahlung }
export function blackjackStart(einsatz, zufall = Math.random) {
  const hand = { einsatz, spieler: [], haus: [], verdeckt: null, darfVerdoppeln: true, fertig: false, ergebnis: null, auszahlung: 0 };
  hand.spieler.push(ziehe(hand, zufall));
  hand.haus.push(ziehe(hand, zufall));
  hand.spieler.push(ziehe(hand, zufall));
  hand.verdeckt = ziehe(hand, zufall);
  if (istBlackjack(hand.spieler) || istBlackjack([...hand.haus, hand.verdeckt])) abrechnen(hand, zufall);
  return hand;
}
// Beim Verdoppeln verdoppelt sich hand.einsatz: Der Aufrufer muss den alten Einsatz noch einmal abziehen.
export function blackjackZug(alt, zug, zufall = Math.random) {
  const hand = structuredClone(alt);
  if (hand.fertig) return hand;
  if (zug === 'halten') return abrechnen(hand, zufall);
  if (zug === 'verdoppeln' && hand.darfVerdoppeln) {
    hand.einsatz *= 2;
    hand.spieler.push(ziehe(hand, zufall));
    return abrechnen(hand, zufall);
  }
  if (zug === 'karte') {
    hand.spieler.push(ziehe(hand, zufall));
    hand.darfVerdoppeln = false;
    if (blackjackWert(hand.spieler).summe >= 21) return abrechnen(hand, zufall);
  }
  return hand;
}
