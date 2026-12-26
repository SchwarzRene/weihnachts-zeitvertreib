// Was bald Geld kostet: Miete mit festem Termin, Vorladungen, Löhne, Raten, Informanten. imperium.faellig() listet es.
import { dollar, ganz, istObjekt, klemme, rund } from './werte.js';

export const MIETE = 120, MIETE_TAGE = 4, MAHNUNG = 30;
const ja = (t = '', mehr) => ({ ok: true, text: t, ...mehr });
const nein = (t, mehr) => ({ ok: false, text: t, ...mehr });
/** Was eine neue Miete in dieser Partie kostet. */
const miete = (s) => MIETE * s.lage.miete;
const mietet = (s) => Boolean(s.wohnen.meine(s.wohnen.wohnt)?.gemietet);

/** `tag`: Am Ende dieses Spieltags ist `betrag` fällig. Ältere Stände fangen ab heute neu an. */
export function mieteLaden(s, g) {
  const m = istObjekt(g) ? g : {}, { konto } = s;
  return { tag: ganz(m.tag, 0, konto.tag + 3 * MIETE_TAGE, konto.tag + MIETE_TAGE - 1), betrag: ganz(m.betrag, 1, 20 * MIETE, miete(s)), mahnung: m.mahnung === 1 ? 1 : 0 };
}

/** Neuer Spieltag: erst eine Mahnung, einen Tag später holt sich der Vermieter, was da ist. */
export function mieteTag(s) {
  const m = s.miete, { konto } = s;
  if (!mietet(s)) { m.tag = konto.tag + MIETE_TAGE - 1; m.betrag = miete(s); m.mahnung = 0; return; }
  if (konto.tag <= m.tag) { if (konto.tag === m.tag) s.melden(`Heute ist die Miete fällig: ${dollar(m.betrag)}.`, 'info'); return; }
  if (!m.mahnung) {
    m.mahnung = 1; m.betrag = Math.min(10 * miete(s), m.betrag + MAHNUNG); m.tag = konto.tag;
    return s.melden(`Miete überfällig: ${dollar(m.betrag)}. Morgen holt der Vermieter sie sich selbst.`, 'schlecht');
  }
  const da = Math.floor(konto.geld + konto.lagerGeld + konto.bank), n = Math.min(m.betrag, da);
  let rest = n;
  for (const topf of ['lagerGeld', 'geld', 'bank']) { const a = Math.min(konto[topf], rest); konto[topf] = rund(konto[topf] - a, 2); rest -= a; }
  s.buch.buchen('miete', -n);
  const offen = m.betrag - n;
  if (offen) { s.ansehenPlus(-5); s.kreise.leumundPlus('saeumig'); }
  s.melden(offen ? `Der Vermieter nimmt ${dollar(n)} und schreibt ${dollar(offen)} an.` : `Der Vermieter hat sich ${dollar(n)} geholt.`, 'schlecht');
  Object.assign(m, { tag: konto.tag + MIETE_TAGE - 1, betrag: Math.min(10 * miete(s), offen + miete(s)), mahnung: 0 });
}

export function mieteZahlen(s, d, test) {
  const m = s.miete, preis = m.betrag, mehr = { preis, zahlart: s.konto.geld >= preis ? 'bar' : 'bank' };
  if (!mietet(s)) return nein('Du zahlst keine Miete.');
  if (m.tag - s.konto.tag >= MIETE_TAGE) return nein('Die Miete ist schon bezahlt.');
  if (s.konto.geld + s.konto.bank < preis) return nein(`Die Miete kostet ${dollar(preis)}.`, mehr);
  if (test) return ja('', mehr);
  s.zahlen(preis, 'beides');
  Object.assign(m, { tag: Math.max(m.tag, s.konto.tag) + MIETE_TAGE, betrag: miete(s), mahnung: 0 });
  return ja(`${dollar(preis)} Miete bezahlt.`);
}

const lohnOffen = (s) => s.listen.eigene.filter((f) => f.art !== 'dealer' && f.lohn > (f.vorab ?? 0));
const lohnSumme = (s) => lohnOffen(s).reduce((n, f) => n + f.lohn - (f.vorab ?? 0), 0);

/** Die Löhne schon vor Mitternacht zahlen, aus der Tasche und dem Versteck. */
export function lohnZahlen(s, d, test) {
  const { konto } = s, preis = Math.ceil(lohnSumme(s)), mehr = { preis, zahlart: 'bar' };
  if (!preis) return nein('Gerade ist kein Lohn offen.');
  if (konto.geld + konto.lagerGeld < preis) return nein(`Die Löhne kosten ${dollar(preis)} bar.`, mehr);
  if (test) return ja('', mehr);
  const a = Math.min(konto.lagerGeld, preis);
  konto.lagerGeld = rund(konto.lagerGeld - a, 2); konto.geld = rund(Math.max(0, konto.geld - (preis - a)), 2);
  for (const f of lohnOffen(s)) f.vorab = f.lohn;
  return ja(`Löhne bezahlt: ${dollar(preis)}.`);
}

/** Dringendstes zuerst: [{ id, titel, betrag, inTagen, befehl, daten, ort? }]. `inTagen` in Spieltagen. */
export function faellig(s) {
  const { konto } = s, heute = klemme(1 - konto.tageszeit, 0, 1), l = [];
  const dazu = (id, titel, betrag, inTagen, befehl, daten = {}, ort) => l.push({ id, titel, betrag: Math.ceil(betrag), inTagen: rund(Math.max(0, inTagen), 3), befehl, daten, ...(ort && { ort }) });
  if (mietet(s)) dazu('miete', 'Miete', s.miete.betrag, s.miete.tag - konto.tag + heute, 'mieteZahlen');
  for (const v of s.fahren.vorladungen) dazu(`bussgeld-${v.id}`, `Bußgeld: ${v.grund}`, v.bussgeld, v.frist, 'bussgeldZahlen', { id: v.id }, 'polizei');
  if (lohnSumme(s) > 0) dazu('lohn', 'Löhne', lohnSumme(s), heute, 'lohnZahlen');
  for (const k of s.finanzen.kredite) {
    const hai = k.art === 'hai', betrag = hai ? k.rest : Math.min(k.rest, k.rate * (1 + k.verpasst));
    dazu(`kredit-${k.id}`, hai ? 'Kredithai' : 'Kreditrate', betrag, (hai ? k.tageRest : 0) + heute, 'kreditTilgen', { id: k.id, betrag: Math.ceil(betrag) }, hai ? 'klub' : 'bank');
  }
  for (const [id, i] of s.spitzel.informanten ?? []) if (i.guthaben < 0) dazu(`informant-${id}`, `Lohn: ${i.name}`, -i.guthaben, heute, 'informantBezahlen', { figur: id, betrag: -i.guthaben });
  return l.sort((a, b) => a.inTagen - b.inTagen);
}
