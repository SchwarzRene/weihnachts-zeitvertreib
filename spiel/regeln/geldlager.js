// Wo Bargeld liegt: zu Hause, in Lagern, Läden, Hotels, Hallen am Steg und in Häusern, die als Versteck dienen.
// Ohne DOM. `imperium.geldlager`: Platz-Id -> Betrag; Häuser führen ihr Geld selbst (haeuser.js, h.geld). '' und 'versteck' heißen zu Hause.
// Geld außer Haus macht zu Hause nicht verdächtig und lockt dort keine Einbrecher an, kann aber selbst gestohlen werden.
import { KARTEN, untergrund } from '../stadt/welt.js';
import { KLASSEN } from '../stadt/haeuser.js';
import { HALLEN, STEGE, halleDa, stegStufe } from '../handel/hallen.js';
import { VERSTECK, dollar, ganz, istObjekt, lebt, nah, rund, zahl } from './werte.js';
import { vorPlatz } from './figuren.js';

const nein = (text) => ({ ok: false, text });
const JE_STUFE = { lager: 25000, laden: 5000, hotel: 15000 }, HALLE = 15000;
const tuer = (id) => KARTEN.stadt.tueren.find((t) => t.id === id);

/** Zu Hause: Was ins Versteck passt, ist gut versteckt. Mehr geht nicht verloren, liegt aber offen herum: Es fällt auf und ist beim Einbruch zuerst weg. */
export const heimPlatzGeld = (s) => VERSTECK[s.versteck].geld;
export const heimOffen = (s) => Math.max(0, s.konto.lagerGeld - heimPlatzGeld(s));
/** So viel nimmt jemand mit, der die Wohnung durchsucht. Zieht es gleich ab. */
export function heimBeute(s, versteckt, offen) {
  const n = Math.floor(heimOffen(s) * offen + Math.min(s.konto.lagerGeld, heimPlatzGeld(s)) * versteckt);
  s.konto.lagerGeld = rund(s.konto.lagerGeld - n, 2);
  return n;
}

// Vergrabenes Geld: `imperium.loecher` = [{ id, karte, x, y, geld, weg? }]. Kein Einbrecher findet es. Nur wer beim Graben gesehen wird,
// ist es nach ein bis zwei Tagen los (`weg` = Spielzeit). Leute kennen die Stellen nicht, deshalb stehen sie nicht in geldOrte.
export const LOCH = 50000, LOECHER = 12;
const WEICH = new Set(['gras', 'wald', 'sand']);
export function geldVergraben(s, d, test) {
  const { ich, konto } = s, max = Math.min(LOCH, Math.floor(konto.geld));
  if (s.fahren?.auto) return nein('Steig erst aus.');
  if (max < 100) return nein('Unter 100 $ in der Tasche lohnt sich das Graben nicht.');
  if (s.loecher.length >= LOECHER) return nein('Mehr Stellen kannst du dir nicht merken.');
  if (!WEICH.has(untergrund(ich.karte, ich.x, ich.y))) return nein('Hier ist der Boden zu hart. Stell dich auf Gras, Sand oder in den Wald.');
  if (s.loecher.some((l) => nah(ich, l, 90))) return nein('Hier hast du schon etwas vergraben. Geh ein Stück weiter.');
  if (test) return { ok: true };
  const n = ganz(d.menge, 100, max, max);
  let nr = 1;
  while (s.loecher.some((l) => l.id === `loch${nr}`)) nr++;
  const zeuge = [...s.figuren.values()].some((f) => f !== ich && f.besitzer !== 'ich' && lebt(f) && nah(f, ich, 240));
  konto.geld = rund(konto.geld - n, 2);
  s.loecher.push({ id: `loch${nr}`, karte: ich.karte, x: Math.round(ich.x), y: Math.round(ich.y), geld: n, ...(zeuge && { weg: rund(s.zeit + s.tagDauer * (1 + s.zufall())) }) });
  return { ok: true, text: `${dollar(n)} vergraben. ${zeuge ? 'Aber jemand hat dir zugesehen! Grab es bald wieder aus.' : 'Niemand hat dich gesehen.'} Die Stelle steht auf deiner Karte.` };
}
export function loecherLaden(l) {
  return (Array.isArray(l) ? l : []).filter((x) => istObjekt(x) && /^loch\d{1,3}$/.test(x.id) && Object.hasOwn(KARTEN, x.karte) && Number.isFinite(x.x + x.y) && x.geld > 0).slice(0, LOECHER)
    .map((x) => ({ id: x.id, karte: x.karte, x: x.x, y: x.y, geld: rund(zahl(x.geld, 0, LOCH, 0), 2), ...(x.weg > 0 && { weg: zahl(x.weg, 0, 1e12, 0) }) }));
}
const lochName = (l) => { const v = KARTEN[l.karte].viertel.find((w) => l.x >= w.x && l.y >= w.y && l.x < w.x + w.b && l.y < w.y + w.h); return `Vergraben, ${v?.name ?? KARTEN[l.karte].name}`; };

/** { platz, da, name, punkt } oder null, wenn dort kein Geld liegen kann. */
export function geldOrt(s, id) {
  if (!id || id === 'versteck' || typeof id !== 'string') return null;
  const loch = s.loecher.find((l) => l.id === id);
  if (loch) return { id, loch, platz: LOCH, da: loch.geld, name: lochName(loch), punkt: loch };
  if (STEGE.includes(id)) return halleDa(s, id) ? { id, platz: HALLE * stegStufe(s, id, 'halle'), da: s.geldlager[id] ?? 0, name: HALLEN[id].name, punkt: { ...KARTEN.stadt.orte[id], karte: 'stadt' } } : null;
  const b = s.bauten.get(id);
  if (b) return b.besitzer === 'ich' && b.fertigIn <= 0 && JE_STUFE[b.art] ? { id, platz: JE_STUFE[b.art] * b.stufe, da: s.geldlager[id] ?? 0, name: s.bauname(id), punkt: { ...vorPlatz(id), karte: 'stadt' } } : null;
  const h = s.wohnen?.meine(id);
  return h && !h.zuhause && h.nutzung === 'versteck' ? { id, haus: h, platz: KLASSEN[tuer(id).klasse].geld, da: h.geld, name: h.name, punkt: { ...tuer(id), karte: 'stadt' } } : null;
}
export const geldOrte = (s) => [...STEGE, ...s.bauten.keys(), ...(s.wohnen?.eigene().map(([id]) => id) ?? [])].map((id) => geldOrt(s, id)).filter(Boolean);
export const geldAusserHaus = (s) => Object.values(s.geldlager).reduce((a, b) => a + b, 0) + s.loecher.reduce((n, l) => n + l.geld, 0);

const setzen = (s, o, n) => { n = rund(Math.max(0, n), 2); if (o.haus) o.haus.geld = n; else if (o.loch) { o.loch.geld = n; if (n < 1) s.loecher = s.loecher.filter((l) => l !== o.loch); } else if (n > 0) s.geldlager[o.id] = n; else delete s.geldlager[o.id]; };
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
  for (const l of s.loecher) if (l.weg && s.zeit > l.weg) {
    s.loecher = s.loecher.filter((x) => x !== l);
    s.melden(`${lochName(l)}: Jemand hat deine ${dollar(l.geld)} ausgegraben. Er hat dir damals zugesehen.`, 'schlecht');
  }
  for (const [id, n] of Object.entries(s.geldlager)) {
    if (geldOrt(s, id) || (s.bauten.get(id)?.besitzer === 'ich' && JE_STUFE[s.bauten.get(id).art])) continue;
    delete s.geldlager[id];
    s.konto.lagerGeld = rund(s.konto.lagerGeld + n, 2);
  }
}
