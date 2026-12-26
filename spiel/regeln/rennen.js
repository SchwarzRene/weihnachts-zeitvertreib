// Rennen: Puste für alle zu Fuß, und wie es auf andere wirkt. Verdacht wird nirgends angezeigt, man sieht nur die Leute.
import { freieSicht } from '../stadt/welt.js';
import { abstand, klemme, lebt, nah } from './werte.js';
import { schaue, viertelVon, waehle } from './figuren.js';

const DAUER = 6, GEHEN = 12, STEHEN = 8, AB = 0.25, AB_FREMD = 0.75, SCHNELL = 1.8, FREMD = 1.5, MATT = 0.85;
const TAT = 45, HOERWEITE = 1000;                    // so lange und so weit bringt man einen mit der Tat in Verbindung
const RUFE = ['Da! Da rennt wer!', 'Den Mantel hab ich gesehen.', 'Wo will der Mensch so schnell hin?', 'Hallo? Ja, ich möchte etwas melden.'];
const FRUEHSPORT = ['strand', 'park', 'golf'];

export const verletzt = (f) => f.leben < f.maxLeben * 0.4;

/** Einmal je Takt und Figur, bevor sie sich bewegt. */
export function atmen(f, dt) {
  f.rennt = false;
  const { k } = f;
  if (k.puste === undefined || k.puste >= 1) return;
  k.puste = Math.min(1, k.puste + dt / (f.animation === 'gehen' ? GEHEN : STEHEN));
  // Räuber und Banden müssen länger verschnaufen: So kann man ihnen entkommen
  if (k.puste >= (f.art === 'rivale' || f.art === 'raeuber' ? AB_FREMD : AB)) k.matt = false;
}

/** Will rennen: liefert das Tempo, das die Puste hergibt. */
export function rennen(f, tempo, dt, { faktor = FREMD, last = 0, ausdauer = 0.7 + (f.werte?.tempo ?? 3) * 0.1 } = {}) {
  const { k } = f;
  k.puste ??= 1;
  if (k.matt) return tempo * MATT;
  if (verletzt(f)) return tempo;
  k.puste = Math.max(0, k.puste - dt * ((1 + Math.min(1, last / 40)) / (DAUER * ausdauer) + 1 / GEHEN));
  if (!k.puste) k.matt = true;
  f.rennt = true;
  return tempo * faktor;
}

/** Tempo der eigenen Figur. */
export function meinTempo(s, tempo, dt, will) {
  const { ich } = s;
  if (will) return rennen(ich, tempo, dt, { faktor: SCHNELL, last: s.konto.ware, ausdauer: 1 });
  return ich.k.matt ? tempo * MATT : tempo;
}

/** Merkt sich, wo zuletzt etwas von mir zu hören war. */
export function tatMerken(s, x, y, gehoert) {
  if (gehoert) s.tat = { x, y, zeit: s.zeit, zeugen: s.tat && s.zeit - s.tat.zeit < TAT ? s.tat.zeugen : new Set() };
}
export function beiTat(s) {
  const { ich, tat } = s;
  if (ich.karte !== 'stadt') return false;
  if (tat && s.zeit - tat.zeit < TAT && abstand(ich, tat) < HOERWEITE) return true;
  return [...(s.fahren.buendel?.values() ?? [])].some((b) => b.von === 'ich' && b.karte === 'stadt' && abstand(b, ich) < 400);
}

/** Wie sehr das Rennen eine Streife reizt, als Zuschlag auf ihre Chance je Blick. */
export function auffaellig(s) {
  const { ich, konto } = s;
  if (!ich.rennt) return 0;
  if (beiTat(s)) return 0.3;
  if (joggt(s)) return 0;
  return (s.nacht ? 0.05 : 0) + (konto.ware >= 1 || konto.geld >= 1000 ? 0.05 : 0);
}
const joggt = (s) => s.konto.tageszeit > 0.2 && s.konto.tageszeit < 0.45 && s.konto.ware < 1 && FRUEHSPORT.includes(viertelVon(s.ich));

/** Einmal pro Sekunde: Leute drehen sich um. Nach einer Tat beschreibt einen der eine oder andere. */
export function rennenSekunde(s) {
  const { ich } = s;
  if (!ich.rennt || !lebt(ich) || joggt(s) && !beiTat(s)) return;
  const tat = beiTat(s);
  let n = 0;
  for (const p of s.figuren.values()) {
    if (p.art !== 'passant' || p.verletzt || !nah(p, ich, 260)) continue;
    if (n >= 8) break;
    if (!freieSicht(ich.karte, p, ich)) continue;
    n++;
    schaue(p, ich.x - p.x, ich.y - p.y);
    if (!(p.k.angstBis > s.zeit)) p.k.ruhe = Math.max(p.k.ruhe ?? 0, s.zeit + 1.2);
    if (!tat) continue;
    s.tat ??= { x: ich.x, y: ich.y, zeit: s.zeit, zeugen: new Set() };
    if (s.tat.zeugen.has(p.id) || s.tat.zeugen.size >= 4 || s.zufall() > 0.3 * klemme(s.kreise.wirkung.zeugen ?? 1, 0.2, 3)) continue;
    s.tat.zeugen.add(p.id);
    p.spruch = waehle(s, RUFE); p.k.spruchBis = s.zeit + 3;
    s.fahndungPlus(1.5, 'Jemand ist weggerannt');
    s.kreise.erinnern('zeuge', { figur: p.id, name: p.name, viertel: viertelVon(ich) });
  }
}
