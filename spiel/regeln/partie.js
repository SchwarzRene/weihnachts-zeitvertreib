// Wie eine Partie läuft: Lage der Stadt, Schwierigkeit und Dauer. Wird einmal vor dem Spiel gewählt und gilt für den ganzen Raum.
// Hier könnt ihr leicht eine neue Lage dazuschreiben. Zahlen sind Faktoren, 1 heißt wie immer.
import { TAG, ganz, istObjekt, klemme, rund, zahl } from './werte.js';

const WIE_IMMER = { einkauf: 1, nachschub: 1, verkauf: 1, hitze: 1, miete: 1, wut: 0, einfluss: 60 };

/** `wut`: so böse bleiben die Banden mindestens von allein. `einfluss`: wie fest sie zu Beginn in ihren Vierteln sitzen (0 bis 100). */
export const LAGEN = {
  normal: { name: 'Ruhiger Sommer', satz: 'Alles läuft seinen Gang.' },
  krieg: { name: 'Bandenkrieg', satz: 'Die Banden sind gereizt und sitzen fest in ihren Vierteln. Dafür zahlen die Kunden mehr.', wut: 42, einfluss: 85, verkauf: 1.15 },
  knapp: { name: 'Schnee ist knapp', satz: 'Ware ist teuer und selten. Wer welche hat, verdient gut.', einkauf: 1.3, nachschub: 0.6, verkauf: 1.35 },
  streng: { name: 'Neuer Polizeichef', satz: 'Die Polizei wird schneller aufmerksam. Weniger Konkurrenz traut sich auf die Straße.', hitze: 1.45, verkauf: 1.15, einfluss: 40 },
  boom: { name: 'Die Stadt boomt', satz: 'Alle haben Geld, aber die Miete ist doppelt so hoch.', verkauf: 1.2, einkauf: 1.08, miete: 2 },
  luecke: { name: 'Niemand hat das Sagen', satz: 'Die alten Bosse sitzen. Viertel wechseln schnell den Besitzer.', einfluss: 20 },
};
export const SCHWEREN = {
  leicht: { name: 'Leicht', satz: 'Mehr Startgeld, ruhigere Polizei.', geld: 300, hitze: 0.7 },
  normal: { name: 'Normal', satz: 'So ist es gedacht.', geld: 0, hitze: 1 },
  schwer: { name: 'Schwer', satz: 'Kaum Startgeld, wachsame Polizei.', geld: -50, hitze: 1.3 },
};
/** Stunden echter Spielzeit, 0 heißt ohne Ende. Pausen zählen nicht. */
export const DAUERN = { 0: 'Ohne Ende', 2: '2 Stunden', 5: '5 Stunden', 12: '12 Stunden' };
const STUNDE = 3600000, WARNEN = [30, 5];

/** Nur bekannte Angaben kommen durch. */
export function wahlPruefen(p) {
  const w = {};
  if (!istObjekt(p)) return w;
  if (typeof p.lage === 'string' && Object.hasOwn(LAGEN, p.lage)) w.lage = p.lage;
  if (typeof p.schwere === 'string' && Object.hasOwn(SCHWEREN, p.schwere)) w.schwere = p.schwere;
  if (Number.isInteger(p.dauer) && p.dauer > 0 && Object.hasOwn(DAUERN, p.dauer)) w.dauer = p.dauer;
  return w;
}

/** Räume ohne Angaben laufen wie immer. */
export function lageVon(partie) {
  const l = { ...WIE_IMMER, ...LAGEN[partie?.lage] };
  l.hitze *= SCHWEREN[partie?.schwere]?.hitze ?? 1;
  return l;
}

/** Wer später dazukommt, bekommt etwas mehr mit. */
export function startgeld(s, geld) {
  const tage = s._partie && !s._partie.offen ? (s.jetzt() - s._partie.start) / 1000 / TAG : 0;
  return Math.round(geld + (SCHWEREN[s._partie?.schwere]?.geld ?? 0) + klemme(Math.floor(tage) * 75, 0, 1500));
}

export const partieEnde = (s) => (s._partie?.dauer ? s._partie.start + s._partie.dauer * STUNDE : null);

/** Jede Sekunde: warnen, und am Ende einmal das eigene Ergebnis festhalten. */
export function partieSekunde(s) {
  const ende = partieEnde(s);
  if (ende === null || s.partieVorbei) return;
  const rest = ende - s.jetzt(), vorher = s._rest ?? rest;
  s._rest = rest;
  if (rest <= 0) {
    s.partieVorbei = s.partieZeigen = true;
    const wert = { v: s.vermoegen, r: [...s.gebiete.values()].filter((g) => g.besitzer === 'ich').length, u: Math.round(s.konto.ruf) };
    s.rang.set(s.name, wert);
    s.teilen(`rang:${s.name}`, wert);
    return;
  }
  for (const min of WARNEN) if (vorher > min * 60000 && rest <= min * 60000) s.melden(`Noch ${min} Minuten, dann wird abgerechnet.`, 'info');
}

/** `name` ist schon geprüft. */
export function rangRein(s, name, wert) {
  if (!name || !istObjekt(wert) || (s.rang.size >= 60 && !s.rang.has(name))) return;
  s.rang.set(name, { v: rund(zahl(wert.v, 0, 1e13, 0)), r: ganz(wert.r, 0, s.gebiete.size, 0), u: ganz(wert.u, 0, 1e9, 0) });
}

export const rangliste = (s) => [...s.rang].map(([name, w]) => ({ name, vermoegen: w.v, reviere: w.r, ruf: w.u, ich: name === s.name })).sort((a, b) => b.vermoegen - a.vermoegen || b.reviere - a.reviere || (a.name < b.name ? -1 : 1));
