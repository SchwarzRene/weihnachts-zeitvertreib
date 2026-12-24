// Drei Sorten in einem Behälter. `ware` (oder lagerWare, ladung) bleibt die Gesamtzahl, daneben steht nur, was davon Gras und LSD ist.
// Der Rest ist Schnee. So stimmen alte Spielstände ohne Umbau, und wer nur die Gesamtzahl liest, liest richtig.
import { ganz, istObjekt, rund, zahl } from '../regeln/werte.js';

/** platz: Raum je Paket in Taschen, Kofferraum, Laster und Lager. */
export const SORTEN = {
  gras: { name: 'Gras', platz: 2 },
  schnee: { name: 'Schnee', platz: 1 },
  lsd: { name: 'LSD', platz: 0.25 },
};
export const ALLE_SORTEN = Object.keys(SORTEN);
export const istSorte = (x) => typeof x === 'string' && Object.hasOwn(SORTEN, x);
const NEBEN = ['gras', 'lsd'], FELD = { ware: 'sorten', lagerWare: 'lagerSorten', ladung: 'ladungSorten' };
const nebenfeld = (feld) => FELD[feld] ?? `${feld}Sorten`;
export const leer = () => ({ gras: 0, schnee: 0, lsd: 0 });
export const menge = (mix) => ALLE_SORTEN.reduce((n, a) => n + (mix[a] || 0), 0);
export const raumVon = (mix) => ALLE_SORTEN.reduce((n, a) => n + (mix[a] || 0) * SORTEN[a].platz, 0);

/** Was wirklich drin ist. Hat jemand nur die Gesamtzahl verkleinert, schrumpfen Gras und LSD höchstens auf diese Zahl. */
export function mischung(x, feld = 'ware') {
  const alles = zahl(x?.[feld], 0, 1e9, 0), s = x?.[nebenfeld(feld)], gras = zahl(s?.gras, 0, 1e9, 0), lsd = zahl(s?.lsd, 0, 1e9, 0), f = gras + lsd > alles ? alles / (gras + lsd) : 1;
  return { gras: gras * f, schnee: Math.max(0, alles - (gras + lsd) * f), lsd: lsd * f };
}

function setzen(x, mix, feld) {
  x[feld] = rund(menge(mix), 4);
  const neben = Object.fromEntries(NEBEN.filter((a) => mix[a] > 1e-6).map((a) => [a, rund(mix[a], 4)]));
  if (Object.keys(neben).length) x[nebenfeld(feld)] = neben; else delete x[nebenfeld(feld)];
}

/** Nimmt bis zu `n` Pakete heraus und sagt, welche. Ohne Sorte anteilig von allem, in ganzen Paketen. */
export function nehmen(x, n, sorte = null, feld = 'ware') {
  const da = mischung(x, feld), raus = leer();
  if (istSorte(sorte)) raus[sorte] = Math.min(da[sorte], zahl(n, 0, 1e9, 0));
  else {
    const alles = menge(da);
    n = Math.min(alles, zahl(n, 0, 1e9, 0));
    if (n === alles) Object.assign(raus, da);
    else {
      for (const a of ALLE_SORTEN) raus[a] = Math.min(da[a], Math.floor((da[a] * n) / alles + 1e-9));
      // Was beim Abrunden übrig bleibt, kommt von der Sorte, von der am meisten da ist.
      let rest = n - menge(raus);
      for (const a of [...ALLE_SORTEN].sort((p, q) => da[q] - raus[q] - (da[p] - raus[p]))) { const m = Math.min(rest, da[a] - raus[a]); raus[a] += m; rest -= m; }
    }
  }
  for (const a of ALLE_SORTEN) da[a] -= raus[a];
  setzen(x, da, feld);
  return raus;
}

export function geben(x, mix, feld = 'ware') {
  const da = mischung(x, feld);
  for (const a of ALLE_SORTEN) da[a] += zahl(mix?.[a], 0, 1e9, 0);
  setzen(x, da, feld);
}

/** Von einem Behälter in den anderen; liefert die Zahl der Pakete. */
export function umladen(von, nach, n, { sorte = null, feld = 'ware', nachFeld = 'ware' } = {}) {
  const mix = nehmen(von, n, sorte, feld);
  geben(nach, mix, nachFeld);
  return rund(menge(mix), 4);
}

/** Wie viele Pakete einer Sorte noch hineinpassen, wenn `platz` für so viele Pakete Schnee reicht. */
export const passen = (x, platz, sorte = 'schnee', feld = 'ware') => Math.max(0, Math.floor((platz - raumVon(mischung(x, feld)) + 1e-6) / SORTEN[sorte].platz));

/** Für Spielstand und Netz: nur glaubwürdige Werte, zusammen nie mehr als die Gesamtzahl. */
export function sortenLaden(x, roh, feld = 'ware') {
  delete x[nebenfeld(feld)];
  if (!istObjekt(roh)) return;
  x[nebenfeld(feld)] = { gras: zahl(roh.gras, 0, 1e9, 0), lsd: zahl(roh.lsd, 0, 1e9, 0) };
  setzen(x, mischung(x, feld), feld);
}

/** „12 Gras, 3 LSD“ */
export const mixText = (mix) => ALLE_SORTEN.filter((a) => mix[a] >= 1).map((a) => `${ganz(mix[a], 0, 1e9, 0)} ${SORTEN[a].name}`).join(', ');
