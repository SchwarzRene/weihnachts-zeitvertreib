// Wo Bargeld liegt: zu Hause, in Lagern, Läden, Hotels, Hallen am Steg und in Häusern, die als Versteck dienen.
// Ohne DOM. `imperium.geldlager`: Platz-Id -> Betrag; Häuser führen ihr Geld selbst (haeuser.js, h.geld). '' und 'versteck' heißen zu Hause.
// Geld außer Haus macht zu Hause nicht verdächtig und lockt dort keine Einbrecher an, kann aber selbst gestohlen werden.
import { KARTEN } from '../stadt/welt.js';
import { KLASSEN } from '../stadt/haeuser.js';
import { HALLEN, STEGE, halleDa, stegStufe } from '../handel/hallen.js';
import { istObjekt, rund, zahl } from './werte.js';
import { vorPlatz } from './figuren.js';

const JE_STUFE = { lager: 25000, laden: 5000, hotel: 15000 }, HALLE = 15000;
const tuer = (id) => KARTEN.stadt.tueren.find((t) => t.id === id);

/** { platz, da, name, punkt } oder null, wenn dort kein Geld liegen kann. */
export function geldOrt(s, id) {
  if (!id || id === 'versteck' || typeof id !== 'string') return null;
  if (STEGE.includes(id)) return halleDa(s, id) ? { id, platz: HALLE * stegStufe(s, id, 'halle'), da: s.geldlager[id] ?? 0, name: HALLEN[id].name, punkt: { ...KARTEN.stadt.orte[id], karte: 'stadt' } } : null;
  const b = s.bauten.get(id);
  if (b) return b.besitzer === 'ich' && b.fertigIn <= 0 && JE_STUFE[b.art] ? { id, platz: JE_STUFE[b.art] * b.stufe, da: s.geldlager[id] ?? 0, name: s.bauname(id), punkt: { ...vorPlatz(id), karte: 'stadt' } } : null;
  const h = s.wohnen?.meine(id);
  return h && !h.zuhause && h.nutzung === 'versteck' ? { id, haus: h, platz: KLASSEN[tuer(id).klasse].geld, da: h.geld, name: h.name, punkt: { ...tuer(id), karte: 'stadt' } } : null;
}
export const geldOrte = (s) => [...STEGE, ...s.bauten.keys(), ...(s.wohnen?.eigene().map(([id]) => id) ?? [])].map((id) => geldOrt(s, id)).filter(Boolean);
export const geldAusserHaus = (s) => Object.values(s.geldlager).reduce((a, b) => a + b, 0);

const setzen = (s, o, n) => { n = rund(Math.max(0, n), 2); if (o.haus) o.haus.geld = n; else if (n > 0) s.geldlager[o.id] = n; else delete s.geldlager[o.id]; };
/** Legt hinein, was passt, und liefert, wie viel das war. */
export function geldRein(s, id, n) {
  const o = geldOrt(s, id), x = o ? Math.max(0, Math.min(n, o.platz - o.da)) : 0;
  if (x > 0) setzen(s, o, o.da + x);
  return x;
}
export function geldRaus(s, id, n) {
  const o = geldOrt(s, id), x = o ? Math.max(0, Math.min(n, o.da)) : 0;
  if (x > 0) setzen(s, o, o.da - x);
  return x;
}
/** Einnahmen an den gewünschten Ort; was nicht passt, kommt nach Hause. */
export function geldAbliefern(s, id, n) { s.konto.lagerGeld = rund(s.konto.lagerGeld + n - geldRein(s, id, n), 2); }

export function geldLaden(g) {
  const l = {};
  for (const [id, n] of Object.entries(istObjekt(g) ? g : {}).slice(0, 40)) if (/^[\w:-]{1,40}$/.test(id) && !Object.hasOwn(Object.prototype, id) && zahl(n, 0, 1e9, 0) > 0) l[id] = rund(zahl(n, 0, 1e9, 0), 2);
  return l;
}
/** Verkauft, umgebaut oder verloren: Was dort lag, bringen die Leute nach Hause. */
export function geldPruefen(s) {
  for (const [id, n] of Object.entries(s.geldlager)) {
    if (geldOrt(s, id) || (s.bauten.get(id)?.besitzer === 'ich' && JE_STUFE[s.bauten.get(id).art])) continue;
    delete s.geldlager[id];
    s.konto.lagerGeld = rund(s.konto.lagerGeld + n, 2);
  }
}
