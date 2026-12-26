// Orte finden: `versteck` ist das eigene Zuhause, Eckläden und Kontakte gibt es mehrfach, gemeint ist der nächste.
import { KARTEN } from '../stadt/welt.js';
import { abstand } from './werte.js';

/** „am Hafen“: jedes Viertel mit seinem Verhältniswort. */
export const ORTSANGABE = { hafen: 'am Hafen', altstadt: 'in der Altstadt', markt: 'im Marktviertel', villen: 'auf dem Villenhügel', industrie: 'im Industrieviertel', strand: 'am Strand', siedlung: 'in der Siedlung', zentrum: 'im Zentrum', umland: 'im Umland',
  palmengrund: 'im Palmengrund', bucht: 'an der Yachtbucht', golf: 'auf dem Golfhügel', park: 'im Parkviertel', torres: 'in Las Torres', campus: 'an der Universität', nordend: 'im Nordend', flughafen: 'am Flughafen',
  ostend: 'im Ostend', barrio: 'im Barrio Esperanza', ostufer: 'am Ostufer', ostkai: 'am Ostkai' };
const MEHRFACH = { laden: /^(laden|eckladen(_\d+)?)$/, kontakt: /^kontakt(_\d+)?$/, waffen: /^waffen(_\d+)?$/, bootssteg: /^bootssteg(_\d+)?$/, polizei: /^(polizei|wache(_\d+)?)$/ };
const LISTEN = new Map();
/** eckladen_4 -> laden, kontakt_2 -> kontakt, wache_3 -> polizei; alles andere bleibt, wie es ist. */
export const ortsart = (id) => (typeof id === 'string' ? ['laden', 'kontakt', 'waffen', 'bootssteg', 'polizei'].find((a) => MEHRFACH[a].test(id)) ?? id : id);

function gleiche(karte, art) {
  const key = `${karte}|${art}`;
  if (!LISTEN.has(key)) LISTEN.set(key, Object.entries(KARTEN[karte].orte).filter(([id]) => MEHRFACH[art].test(id)).map(([id, o]) => ({ ...o, id })));
  return LISTEN.get(key);
}

export const heim = (s, karte = 'stadt') => (karte === 'stadt' ? s.heim : KARTEN[karte].orte.versteck);

/** Der gemeinte Ort: das Zuhause, sonst der nächste seiner Art von `von` aus. */
export function ortFuer(s, karte, id, von = s.ich) {
  if (id === 'versteck') return heim(s, karte);
  const art = ortsart(id), alle = Object.hasOwn(MEHRFACH, art) ? gleiche(karte, art) : null;
  if (!alle?.length) return Object.hasOwn(KARTEN[karte].orte, id) ? KARTEN[karte].orte[id] : undefined;
  // Wer unterwegs ist, bleibt bei seiner Wahl, auch wenn der Weg an einem anderen vorbeiführt.
  const { k } = von, merkt = k && von !== s.ich, alt = merkt ? k.orte?.[art] : null;
  if (alt && alt.karte === karte && s.zeit < alt.bis) { alt.bis = s.zeit + 3; return alt.ort; }
  const ort = von.karte === undefined || von.karte === karte ? alle.reduce((a, b) => (abstand(b, von) < abstand(a, von) ? b : a)) : alle[0];
  if (merkt) (k.orte ??= {})[art] = { ort, karte, bis: s.zeit + 3 };
  return ort;
}
