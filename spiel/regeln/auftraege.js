// Was zu den Schrittlisten dazukommt: Warten, „alle X Stunden“ und was ein Auftrag kostet.
import { AUF_EINMAL, LIEFERANTEN } from '../handel/markt.js';
import { SORTEN, davon, geben, mischung, nehmen, passen } from '../handel/waren.js';
import { untergrund, blockiert } from '../stadt/welt.js';
import { gehen, istEigen, ort, tempoVon } from './figuren.js';
import { traglast } from './handel.js';
import { TAG, WAFFEN, dollar, istObjekt, klemme, lebt, nah, rund, zahl } from './werte.js';
import { angebot, ausfuehren, schrittPruefen } from './handlungen.js';
import { auftragPruefen } from './befehle.js';

/** Eine Spielstunde in Sekunden. */
export const STUNDE = TAG / 24;

/** `warten`: feste Zeit, oder bis der Dealer verkauft hat (dann ist `stunden` die Höchstdauer). */
export function wartenPruefen(roh) {
  if (roh.bis !== 'verkauft') return { handlung: 'warten', ziel: {}, stunden: zahl(roh.stunden, 0.5, 24, 1) };
  const figur = roh.ziel?.figur;
  return typeof figur === 'string' && figur.length <= 40 ? { handlung: 'warten', bis: 'verkauft', ziel: { figur }, stunden: zahl(roh.stunden, 0.5, 24, 24) } : null;
}

const STRASSEN = ['schnell', 'haupt', 'neben', 'wasser'];
/** Der nächste Fleck neben der Fahrbahn. */
function abSeite(f) {
  const gut = (x, y) => !STRASSEN.includes(untergrund(f.karte, x, y)) && !blockiert(f.karte, x, y);
  for (let r = 0; r <= 480; r += 24) for (let i = 0; i < 12; i++) {
    const x = f.x + Math.sin(i * 0.5236) * r, y = f.y + Math.cos(i * 0.5236) * r;
    if (gut(x, y)) return { x, y };
  }
  return { x: f.x, y: f.y };
}
/** Beim Warten: dort bleiben, wo man zuletzt war, aber nicht auf der Straße. */
export function abseits(s, f, dt) {
  const { k } = f;
  if (k.warteplatz?.karte !== f.karte) k.warteplatz = { ...abSeite(f), karte: f.karte };
  if (gehen(s, f, dt, k.warteplatz, tempoVon(f) * 0.6, 6)) f.animation = 'stehen';
}

/** true, sobald das Warten vorbei ist. Ein Dealer, der sich schon Nachschub holt, hat auch verkauft. */
export function wartenTick(s, f, dt, st) {
  const a = f.auftrag, d = st.bis ? s.figuren.get(st.ziel.figur) : null;
  a.wartetBis ??= s.zeit + st.stunden * STUNDE;
  if (s.zeit < a.wartetBis && !(st.bis && (!istEigen(d) || d.ware < 1 || (d.ware < 2 && d.k.lager)))) { abseits(s, f, dt); return false; }
  delete a.wartetBis;
  f.k.warteplatz = null;
  return true;
}

/** Laufende Zeiten einer Liste aus dem Spielstand. */
export function listenZeiten(a, zeit) {
  const alle = zahl(a.alle, 0, 72, 0), da = (t) => typeof t === 'number' && Number.isFinite(t);
  return {
    ...(alle && { alle, ...(da(a.start) && { start: klemme(a.start, 0, zeit) }) }),
    ...(da(a.pauseBis) && { pauseBis: klemme(a.pauseBis, 0, zeit + 30 * TAG) }),
    ...(da(a.wartetBis) && { wartetBis: klemme(a.wartetBis, 0, zeit + 24 * STUNDE) }),
  };
}

/** Steht der Spieler daneben, kann er aus der eigenen Tasche mitgeben. */
export const beiMir = (s, f) => nah(f, s.ich, 160) && lebt(s.ich) && !s.fahren.auto;

const gewicht = (n) => (n >= 10 ? `${String(n / 10).replace('.', ',')} kg` : `${n * 100} g`);

/**
 * Was ein Auftrag kostet, ohne etwas zu ändern: { summe, hat, reicht, posten: [{ text, menge, preis }] }.
 * Unterwegs mit Bus, Wagen oder Flugzeug zahlen die eigenen Leute nichts.
 */
export function auftragKosten(s, figurId, auftrag) {
  const f = s.figuren.get(figurId), posten = [];
  if (!istEigen(f) || !istObjekt(auftrag)) return { summe: 0, hat: 0, reicht: true, posten };
  let { schritte, ausKasse } = auftrag;
  if (auftrag.typ !== 'liste') ({ schritte, ausKasse } = Object(auftragPruefen(s, f, auftrag)));
  schritte = (Array.isArray(schritte) ? schritte : []).slice(0, 12).map(schrittPruefen).filter(Boolean);
  // Gedachte Taschen und Lager der Händler: So wirkt ein früherer Schritt auf den nächsten.
  const tasche = { ware: f.ware, sorten: { ...f.sorten } }, schon = {};
  const dazu = (text, menge, preis) => posten.push({ text, menge, preis: rund(preis, 2) });
  for (const st of schritte) {
    const z = st.ziel, ware = (st.was ?? 'ware') === 'ware';
    if (st.handlung === 'kaufen' && z.ort === 'waffen') {
      const w = Object.hasOwn(WAFFEN, st.was ?? '') && st.was !== 'keine' ? WAFFEN[st.was] : null, n = Math.min(st.menge ?? 1, 20);
      if (w) dazu(w.name, n, w.preis * n);
    } else if (st.handlung === 'kaufen') {
      const id = s.markt.lieferantBei(z.ort, z.karte ?? (ort(f.karte, z.ort) ? f.karte : 'stadt'), st.sorte);
      if (!id) continue;
      const { sorte, karte } = LIEFERANTEN[id], platz = passen(tasche, traglast(f), sorte);
      if (platz < 1) { dazu('Mehr kann man nicht tragen.', 0, 0); continue; }
      const q = angebot(s, id, Math.min(karte === 'stadt' ? AUF_EINMAL : platz, platz, st.menge ?? platz), Infinity, schon[id]);
      dazu(q.menge ? `${gewicht(q.menge)} ${SORTEN[sorte].name}` : q.text, q.menge, q.summe);
      schon[id] = (schon[id] ?? 0) + q.menge;
      geben(tasche, { [sorte]: q.menge });
    } else if (st.handlung === 'bringen' && ware) {
      const d = s.figuren.get(z.figur), wirt = s.bewohner.wirte;
      const n = Math.min(st.menge ?? (wirt.lokale.has(z.ort) ? wirt.bedarf(z.ort) || 1 : Infinity), Math.floor(davon(tasche, st.sorte)), istEigen(d) ? passen(d, traglast(d), st.sorte ?? mischung(tasche)) : Infinity);
      if (n > 0) nehmen(tasche, n, st.sorte);
    } else if (st.handlung === 'holen' && st.was === 'ware') {
      const sorte = st.sorte ?? 'schnee', n = Math.min(st.menge ?? Infinity, passen(tasche, traglast(f), sorte));
      if (n > 0) geben(tasche, { [sorte]: n });
    } else if (st.handlung === 'bezahlen' && !z.feld) {
      const amt = z.ort && (st.was === 'revier' || ['polizei', 'kaserne', 'rathaus'].includes(z.ort));
      const preis = amt ? s.preisFuer(st) : st.betrag ?? 50;
      dazu(`Bezahlen: ${dollar(preis)}`, 1, preis);
    } else if (st.handlung === 'reden' && (st.was === 'anheuern' || st.was === 'fragen')) {
      const preis = ausfuehren(s, f, st, true).preis ?? 0;
      if (preis) dazu(st.was === 'anheuern' ? 'Handgeld' : 'Auskunft', 1, preis);
    }
  }
  const versteck = schritte.reduce((n, st) => n + (st.handlung === 'holen' && st.ziel.ort === 'versteck' && st.was === 'geld' ? st.menge ?? s.konto.lagerGeld : 0), 0);
  const hat = Math.floor(f.geld + (ausKasse === true ? s.konto.lagerGeld + (beiMir(s, f) ? s.konto.geld : 0) : Math.min(versteck, s.konto.lagerGeld)));
  const summe = rund(posten.reduce((n, p) => n + p.preis, 0), 2);
  return { summe, hat, reicht: hat >= summe, posten };
}
