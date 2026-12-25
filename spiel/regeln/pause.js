// Leute zurückziehen: Alle gehen nach Hause, der Auftrag bleibt unberührt liegen und läuft danach an derselben Stelle weiter.
import { abstand, lebt } from './werte.js';
import { freierPunkt, hinkommen, imWagen, istEigen, tempoVon } from './figuren.js';
import { kopfLeeren } from './handlungen.js';
import { notwehr } from './kampf.js';
import { team } from './manager.js';
import { heim } from './orte.js';

/** Wer mich begleitet, im Labor oder auf dem Feld arbeitet, mitfährt oder verreist ist, bleibt, wo er ist. */
export const pausierbar = (f) => f?.besitzer === 'ich' && f.art !== 'spieler' && lebt(f) && f.karte === 'stadt' && !['folgen', 'mitfahren', 'produzieren', 'angreifen'].includes(f.auftrag?.typ);

const ja = (text) => ({ ok: true, text }), nein = (text) => ({ ok: false, text });

/** Befehl `zurueckziehen { an, figur? }`: ohne Figur gilt er für alle, bei einem Manager für ihn und sein Team. */
export function zurueckziehen(s, d, test) {
  const f = d.figur === undefined ? null : typeof d.figur === 'string' ? s.figuren.get(d.figur) : undefined;
  if (f === undefined || (f && !istEigen(f))) return nein('Das ist keiner von deinen Leuten.');
  const an = d.an === true, wer = (f ? (f.vorarbeiter ? [f, ...team(s, f)] : [f]) : s.listen.eigene).filter((g) => (an ? !g.pause && pausierbar(g) : g.pause));
  if (!wer.length) return nein(an ? 'Hier gibt es niemanden zurückzuziehen.' : 'Es ist niemand zurückgezogen.');
  if (test) return ja('');
  for (const g of wer) {
    if (an) g.pause = true; else delete g.pause;
    if (s.logistik.reiseAbbrechen(g.id) || !imWagen(g)) kopfLeeren(g);
  }
  const einer = wer.length === 1, wen = einer ? wer[0].name : `${wer.length} Leute`;
  return ja(an ? `${wen} ${einer ? 'geht' : 'gehen'} nach Hause. Die Arbeit läuft später genau so weiter.` : `${wen} ${einer ? 'macht' : 'machen'} weiter wie vorher.`);
}

export function pauseTick(s, f, dt) {
  f.k.amPlatz = false;
  if (notwehr(s, f, dt)) return;
  // Rund ums Haus verteilt, jeder immer an derselben Stelle
  const h = heim(s, f.karte), nr = Number(f.id.slice(1)) || 0, w = nr * 2.4, r = 60 + (nr % 5) * 22;
  const p = f.k.daheim?.h === h && f.k.daheim ? f.k.daheim : (f.k.daheim = { ...freierPunkt(f.karte, h.x + Math.cos(w) * r, h.y + 40 + Math.abs(Math.sin(w)) * r * 0.6), h });
  if (abstand(f, p) < 30 || hinkommen(s, f, dt, p, tempoVon(f), 24)) f.animation = 'stehen';
}
