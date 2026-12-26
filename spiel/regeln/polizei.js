// Hitze je Viertel, Lärm und Notrufe, Streifen zu Fuß, Razzien, Militär. Nichts davon wird angekündigt.
import { begleiterTick } from '../leute/schutz.js';
import { heim, ortFuer } from './orte.js';
import { auffaellig, beiTat, rennen, rennenSekunde, tatMerken } from './rennen.js';
import { KARTEN } from '../stadt/welt.js';
import { heimBeute } from './geldlager.js';
import { ORT_NAH, abstand, dollar, ganz, klemme, lebt, nah, rund } from './werte.js';
import { entfernen, gehen, imWagen, istEigen, neueFigur, ort, punktIn, sieht, sprich, stadtviertel, viertelVon, waehle } from './figuren.js';
import { neuerPassant } from './passanten.js';
import { kaempfen, naechsterVonMir } from './kampf.js';
import { abziehen, heimdruck } from './gefahr.js';
import { mischung, raumVon } from '../handel/waren.js';

const VIEL = 10;                   // ab so viel Platz in den Taschen (1 kg Schnee) wird die Polizei neugierig
const HITZE_VORFALL = 12;          // mehr Hitze bringt eine einzelne Schießerei nicht
const AB = [0, 30, 55, 75, 92], RUNTER = [0, 20, 45, 65, 60];

export function hitzePlus(s, id, n) {
  if (!s.hitze.has(id) || !Number.isFinite(n)) return;
  const alt = s.hitze.get(id), neu = rund(klemme(alt + n * (n > 0 ? 1 - s.gunst.politik * 0.06 : 1), 0, 100), 3);
  s.hitze.set(id, neu);
  s.hitzeDelta.set(id, (s.hitzeDelta.get(id) ?? 0) + neu - alt);
}
export const stufe = (s, id) => s.stufen.get(id)?.n ?? 0;
export const hitzeBei = (s, f) => (f.karte === 'stadt' ? s.hitze.get(viertelVon(f)) ?? 0 : 0);
export const geschmiert = (s, id) => (s.reviere.get(id)?.bis ?? 0) > s.zeit;

/** Jeder Schuss, egal von wem, macht das Viertel heiß und kann einen Notruf auslösen. */
export function laerm(s, x, y, staerke, vonMir = false) {
  if (staerke > 0) s.bewohner?.mannschaften.schuss(x, y);
  if (!(staerke > 0) || !Number.isFinite(x + y)) return;
  const id = viertelVon({ karte: 'stadt', x, y }), l = s.laermpegel.get(id) ?? { pegel: 0, ruhe: 0 }, stark = Math.min(3, staerke);
  l.pegel = Math.min(60, l.pegel + stark);
  s.laermpegel.set(id, l);
  const h = s.bewohner.hoeren(x, y, staerke, { vonMir });
  if (!(s.zeit - l.zuletzt < 60)) l.heiss = 0;
  l.zuletzt = s.zeit;
  const heiss = Math.min(stark * (0.5 + 1.3 * h.aufsehen) + (h.anruf ? 3 : 0), HITZE_VORFALL - l.heiss);
  l.heiss += heiss;
  hitzePlus(s, id, heiss);
  if (vonMir) tatMerken(s, x, y, h.ohren > 0);
  if (!h.anruf || s.zeit < l.ruhe) return;
  l.ruhe = s.zeit + 60;
  const anzahl = ganz(1 + l.pegel / 15, 1, 4), dauer = ganz(h.anruf.in + 4 + s.zufall() * 8 + (s.gunst.polizei > 0 || geschmiert(s, id) ? 15 : 0), 15, 38);
  const wagen = s.logistik.einsatz?.(x, y, anzahl, dauer) || 0;
  s.einsaetze.push({ x, y, karte: 'stadt', viertel: id, ab: s.zeit + ganz(dauer + (wagen ? 25 : 8), 15, 40), anzahl, wagen, gehoert: false });
}

/** Die Polizei ist am Ort: Wer mit Waffe oder neben einem Bündel dort steht, ist verdächtig. */
function einsatzAnkunft(s, e) {
  for (let i = 0; i < Math.min(3, e.anzahl + 1); i++) polizist(s, e, { typ: 'streife', x: e.x, y: e.y, bis: s.zeit + 25 });
  const buendel = [...(s.fahren.buendel?.values() ?? [])].some((b) => b.karte === 'stadt' && abstand(b, e) < 220);
  if (s.angreifbar && nah(s.ich, e, 260) && (s.ich.waffe !== 'keine' || buendel)) {
    s.fahndungPlus(buendel ? 16 : 9, 'am Tatort');
    s.melden(buendel ? 'Du stehst neben einem Bündel, als die Polizei kommt. Schlecht.' : 'Die Polizei sieht dich bewaffnet am Tatort.', 'schlecht');
  } else if (s.listen.eigene.some((f) => f.waffe !== 'keine' && !imWagen(f) && nah(f, e, 260))) s.fahndungPlus(4, 'Leute am Tatort');
  if (buendel) hitzePlus(s, e.viertel, 12);
  // Auch Rivalen machen sich verdächtig und müssen verschwinden.
  const erwischt = new Set();
  for (const f of s.figuren.values()) if (f.art === 'rivale' && f.auftrag.typ === 'angriff' && nah(f, e, 320)) { f.auftrag = { typ: 'abzug' }; f.k.bis = s.zeit + 40; erwischt.add(f.besitzer); }
  for (const b of erwischt) { const g = s.rivalen.gruppen?.get(b); if (g?.geld > 0) g.geld = Math.round(g.geld * 0.95); }
  if (erwischt.size && nah(s.ich, e, 900)) s.melden('Die Polizei treibt die Angreifer auseinander.', 'gut');
}

/** Ruf von logistik.js: Der Streifenwagen ist angekommen. */
export function einsatzDa(s, x, y) {
  const i = s.einsaetze.findIndex((z) => Math.hypot(z.x - x, z.y - y) < 500);
  if (i >= 0) einsatzAnkunft(s, s.einsaetze.splice(i, 1)[0]);
}

export function polizist(s, punkt, auftrag, art = 'polizist') {
  const soldat = art === 'soldat', leben = soldat ? 160 : 100;
  return neueFigur(s, art, punkt.karte ?? 'stadt', punkt, {
    besitzer: 'polizei', waffe: soldat ? 'mp' : 'pistole', auftrag, leben, maxLeben: leben,
    werte: { verkauf: 1, kampf: soldat ? 4.5 : Math.min(4.5, 2.2 + s.haerte * 0.2), tempo: 2.6, loyalitaet: 5 }, geld: 20,
  });
}

/** Alle 5 Sekunden: Hitze kühlt ab, Stufen der Staatsmacht steigen und fallen mit Trägheit. */
export function hitzeRunde(s, dt) {
  const schulen = new Map();
  for (const p of KARTEN.stadt.bauplaetze) { const b = s.bauten.get(p.id); if (b && (b.art === 'schule' || b.art === 'spielplatz') && b.fertigIn <= 0) schulen.set(p.viertel, (schulen.get(p.viertel) ?? 0) + b.stufe); }
  for (const id of s.hitze.keys()) {
    const h = s.hitze.get(id), st = s.stufen.get(id);
    let ab = (0.01 + h * 0.00042) * dt * (1 + 0.15 * (schulen.get(id) ?? 0) + s.konto.ansehen / 250);
    if (geschmiert(s, id)) ab += 0.05 * dt;
    if (st.n === 4) ab *= 0.6 * (s.gunst.militaer > 0 ? 2.5 : 1) * (1 + s.gunst.politik * 0.12);
    hitzePlus(s, id, -ab + (s.istBande(s.gebiete.get(id)?.besitzer) ? 0.005 * dt : 0));
    if (st.n < 4 && h >= AB[st.n + 1]) {
      st.seit ??= s.zeit;
      if (st.n === 3 && !s.geplantesMilitaer.has(id)) s.geplantesMilitaer.set(id, s.zeit + 45);
      if (s.zeit - st.seit >= 45) stufeSetzen(s, id, st, st.n + 1);
    } else {
      st.seit = null;
      s.geplantesMilitaer.delete(id);
      if (st.n && h < RUNTER[st.n]) stufeSetzen(s, id, st, st.n - 1);
    }
    // Eine Besatzung greift auf heiße Nachbarn über.
    if (st.n === 4) for (const v of stadtviertel) if (v.id !== id && s.hitze.get(v.id) > 60 && benachbart(id, v.id)) hitzePlus(s, v.id, 0.02 * dt);
  }
}

const benachbart = (a, b) => { const [v, w] = [a, b].map((id) => stadtviertel.find((x) => x.id === id)); return v.x <= w.x + w.b && w.x <= v.x + v.b && v.y <= w.y + w.h && w.y <= v.y + v.h; };

function stufeSetzen(s, id, st, n) {
  // Ablösung: neue, strenge Beamte; alte Absprachen gelten nicht mehr.
  if (n === 2 && n > st.n) s.reviere.set(id, { mal: s.reviere.get(id)?.mal ?? 0, bis: 0, streng: s.zeit + s.tagDauer });
  if (n === 2 && n > st.n) s.spitzel.ereignis?.('revier', { viertel: id });
  if (n === 4) s.spitzel.ereignis?.('militaer', { viertel: id });
  st.n = n; st.seit = null;
}

/** Was die Staatsmacht vorhat. Liest nur spitzel.js, nie die Oberfläche. */
export const geplant = (s) => [
  ...(s.razzia && !s.razzia.bis ? [{ typ: 'razzia', viertel: s.razzia.viertel, ziel: s.razzia.ziel, wann: s.razzia.los }] : []),
  ...[...s.geplantesMilitaer].map(([viertel, wann]) => ({ typ: 'militaer', viertel, ziel: null, wann })),
  ...[...s.stufen].filter(([id, st]) => st.n === 1 && st.seit !== null && s.hitze.get(id) >= 55).map(([viertel, st]) => ({ typ: 'revier', viertel, ziel: null, wann: st.seit + 45 })),
  ...s.einsaetze.map((e) => ({ typ: 'notruf', viertel: e.viertel, ziel: { x: e.x, y: e.y }, wann: e.ab })),
];

/** Einmal pro Sekunde: Notrufe, Streifen, Festnahmen, Razzien, Soldaten. */
export function polizeiSekunde(s) {
  rennenSekunde(s);
  for (const [id, l] of s.laermpegel) { l.pegel *= 0.955; if (l.pegel < 0.1 && s.zeit > l.ruhe) s.laermpegel.delete(id); }
  for (const e of [...s.einsaetze]) {
    if (!e.gehoert && nah(s.ich, e, 900)) {
      const wagenNah = e.wagen ? [...(s.logistik.fahrzeuge?.values() ?? [])].some((w) => w.blaulicht && abstand(w, s.ich) < 900) : s.zeit > e.ab - 4;
      if (wagenNah) { e.gehoert = true; s.melden('Sirenen! Sie kommen näher.', 'schlecht'); }
    }
    if (s.zeit >= e.ab) { s.einsaetze.splice(s.einsaetze.indexOf(e), 1); einsatzAnkunft(s, e); }
  }
  const { ich } = s, stadt = ich.karte === 'stadt', hier = stadt ? viertelVon(ich) : '', st = stufe(s, hier);
  let streifen = 0, zivil = 0, militaer = 0;
  for (const f of s.figuren.values()) {
    if (f.k.zivil) zivil++;
    if (f.besitzer !== 'polizei') continue;
    if (f.karte !== ich.karte && f.auftrag.typ === 'streife' && !s.spitzel.informanten?.has(f.id)) { entfernen(s, f); continue; }
    if (f.art === 'soldat' && f.auftrag.viertel) {
      if (stufe(s, f.auftrag.viertel) < 4) f.auftrag.bis ??= s.zeit;
      else if (f.auftrag.viertel !== hier && !nah(f, ich, 1200)) entfernen(s, f);
      else militaer++;
    } else if (f.auftrag.typ === 'streife' && !f.auftrag.bis) streifen++;
  }
  if (streifen < (stadt ? 2 + Math.min(2, st) : 3)) polizist(s, { ...(stadt ? ortFuer(s, 'stadt', 'wache') : ort(ich.karte, 'kaserne')), karte: ich.karte }, { typ: 'streife' }, stadt ? 'polizist' : 'soldat');
  if (st === 4 && militaer < 7) { const p = punktIn(s, 'stadt', hier); if (abstand(ich, p) > 420) polizist(s, p, { typ: 'streife', viertel: hier }, 'soldat'); }
  if (st === 3 && zivil < 2) { const f = neuerPassant(s, 'stadt', punktIn(s, 'stadt', hier)); f.k.zivil = true; f.k.viertel = hier; f.merkmale = []; }
  festnahmen(s);
  razziaSekunde(s);
}

/** In heißen Vierteln werden Dealer gelegentlich direkt von der Straße geholt. */
function festnahmen(s) {
  for (const f of s.listen.eigene) {
    if (f.art !== 'dealer' || f.karte !== 'stadt' || !f.k.amPlatz || !lebt(f)) continue;
    const v = f.auftrag.viertel, h = s.hitze.get(v) ?? 0;
    if (h < 35 || geschmiert(s, v) || s.zufall() > (h - 30) * 0.0000055 * (s.gunst.polizei > 0 ? 0.3 : 1)) continue;
    verhaften(s, f);
    return;
  }
}

export function verhaften(s, f, grund = '') {
  s.melden(`${f.name} wurde verhaftet${grund ? ` (${grund})` : ''}. Auf der Wache kannst du Kaution zahlen.`, 'schlecht');
  if (s.haft.length < 12) s.haft.push({ id: f.id, name: f.name, art: f.art, aussehen: f.aussehen, werte: { ...f.werte }, merkmale: [...f.merkmale], erfahrung: f.erfahrung, lohn: f.lohn, ...(f.vermerk && { vermerk: f.vermerk }), ...(f.vertreibt && { vertreibt: true }), ...(f.vorarbeiter && { manager: { ...f.manager } }), kaution: Math.round(150 + f.erfahrung + 60 * Math.max(f.werte.verkauf, f.werte.kampf)) });
  entfernen(s, f);
}

/** Plant eine Razzia; davon erfährt nur, wer Informanten hat. */
export function razziaPlanen(s, ziel = null, wartezeit = 90 + s.zufall() * 130) {
  if (s.razzia) return false;
  if (!ziel) {
    const h = (f) => s.hitze.get(f.auftrag.viertel) ?? 0;
    const leute = s.listen.eigene.filter((f) => f.art === 'dealer' && !f.pause && f.karte === 'stadt' && lebt(f)).sort((a, b) => h(b) - h(a));
    ziel = leute.length && s.zufall() < 0.65 ? leute[0].id : 'versteck';
  }
  const viertel = ziel === 'versteck' ? viertelVon({ ...s.wohnen.adresspunkt, karte: 'stadt' }) : s.figuren.get(ziel)?.auftrag.viertel ?? '';
  s.razzia = { ziel, viertel, los: s.zeit + wartezeit, bis: 0 };
  return true;
}

function razziaSekunde(s) {
  const r = s.razzia, { konto } = s;
  if (!r) {
    if (s.zeit < s.razziaAb || !s.listen.eigene.length) return;
    let heiss = 0;
    for (const f of s.listen.eigene) if (f.art === 'dealer' && !f.pause) heiss = Math.max(heiss, (s.hitze.get(f.auftrag.viertel) ?? 0) - (geschmiert(s, f.auftrag.viertel) ? 30 : 0));
    const druck = Math.max(konto.fahndung - (s.gunst.polizei > 0 ? 90 : 55), heiss - 65);
    if (druck > 0 && s.zufall() < 0.004 * (1 + druck / 10)) razziaPlanen(s);
    // Ein volles Haus fällt auf: Darum lohnt sich ein eigenes Lager.
    else if (s.zufall() < 0.0005 * heimdruck(s) * (0.5 + konto.fahndung / 60) * (s.gunst.polizei > 0 ? 0.3 : 1)) razziaPlanen(s, 'versteck');
    return;
  }
  if (!r.bis) {
    if (s.zeit < r.los) return;
    r.bis = s.zeit + 130;
    s.spitzel.ereignis?.('razzia', { viertel: r.viertel });
    const ziel = r.ziel === 'versteck' ? s.wohnen.adresspunkt : s.figuren.get(r.ziel), wache = ortFuer(s, 'stadt', 'wache', ziel ? { x: ziel.x, y: ziel.y } : heim(s));
    const n = Math.min(6, 3 + ganz(s.haerte / 2, 0, 3));
    for (let i = 0; i < n; i++) polizist(s, wache, { typ: 'razzia', ziel: r.ziel });
  }
  const trupp = [...s.figuren.values()].filter((f) => f.auftrag.typ === 'razzia');
  if (!r.gehoert && trupp.some((f) => nah(f, s.ich, 600))) { r.gehoert = true; s.melden('Sirenen! Ein Razzia-Trupp ist unterwegs.', 'schlecht'); }
  if (!trupp.some(lebt)) { s.fahndungPlus(10); razziaEnde(s); return; }
  if (s.zeit > r.bis || (r.ziel !== 'versteck' && !lebt(s.figuren.get(r.ziel)))) { konto.fahndung = Math.max(0, konto.fahndung - 15); razziaEnde(s); }
}

export function razziaEnde(s) {
  for (const f of s.figuren.values()) if (f.auftrag.typ === 'razzia') f.auftrag = { typ: 'streife', bis: s.zeit + 25 };
  s.razzia = null;
  s.razziaAb = s.zeit + 200;
}

function zugriff(s) {
  const r = s.razzia, { konto } = s;
  if (r.ziel === 'versteck' && s.wohnen.falscheTuer) {
    const h = s.wohnen.dahinter, ware = Math.floor(h?.ware ?? 0), geld = Math.floor((h?.geld ?? 0) * 0.5);
    if (h) { h.ware -= ware; h.geld = rund(h.geld - geld, 2); }
    s.wohnen.nachgefragt();
    s.melden(ware || geld ? `Razzia am alten Ort: ${ware} Pakete und ${dollar(geld)} beschlagnahmt.` : 'Die Polizei stand vor deiner alten Tür. Dort weiß niemand, wo du jetzt wohnst.', ware || geld ? 'schlecht' : 'gut');
  } else if (r.ziel === 'versteck') {
    const milde = 1 - 0.12 * s.versteck;
    const ware = Math.floor(konto.lagerWare * 0.4 * milde), geld = heimBeute(s, 0.1 * milde, 0.5 * milde);
    konto.lagerWare -= ware;
    s.melden(`Razzia bei dir zu Hause: ${ware} Pakete und ${dollar(geld)} beschlagnahmt.`, 'schlecht');
  } else verhaften(s, s.figuren.get(r.ziel));
  konto.fahndung = rund(Math.max(0, konto.fahndung - 30), 2);
  hitzePlus(s, r.viertel, -10);
  razziaEnde(s);
}

/** Zivilfahnder sehen aus wie Passanten, laufen aber immer Dealern hinterher. */
export function zivilTick(s, f, dt) {
  const { k } = f;
  if (stufe(s, k.viertel) < 3) { k.zivil = false; return false; }
  if (!k.opfer || !lebt(s.figuren.get(k.opfer))) {
    if (s.zeit < (k.suche ?? 0)) return false;
    k.suche = s.zeit + 3;
    k.opfer = s.listen.eigene.find((d) => d.art === 'dealer' && !d.pause && lebt(d) && d.auftrag.viertel === k.viertel)?.id ?? null;
  }
  const d = s.figuren.get(k.opfer);
  if (d?.karte !== 'stadt') return false;
  if (gehen(s, f, dt, d, 60, 75)) { k.beobachtet = (k.beobachtet ?? 0) + dt; if (k.beobachtet > 45) { k.beobachtet = 0; k.opfer = null; if (!geschmiert(s, k.viertel)) verhaften(s, d); } }
  return true;
}

const VOR_DER_WACHE = 520;
const wacheBei = (s, f, weite) => { const w = f.karte === 'stadt' && ortFuer(s, 'stadt', 'wache', { x: f.x, y: f.y, karte: 'stadt' }); return w && nah(f, { ...w, karte: 'stadt' }, weite) ? w : null; };
const vonDerWache = (s) => [...s.figuren.values()].filter((p) => p.k.wache && lebt(p));
function herausstuermen(s, w, kopf) {
  for (let i = 0; i < 2; i++) {
    const p = polizist(s, { x: w.x + i * 24, y: w.y, karte: 'stadt' }, { typ: 'streife', x: w.x, y: w.y, bis: s.zeit + 35 });
    Object.assign(p.k, { wache: true, ...kopf }); p.spruch = 'Polizei! Waffe weg!'; p.k.spruchBis = s.zeit + 3;
  }
}

/** Wer direkt vor einer Wache angreift, wird festgenommen: Beamte kommen heraus und holen ihn. true = sie kümmern sich. */
export function wacheGreiftEin(s, t) {
  if (t.netz || t === s.ich || ['polizist', 'soldat'].includes(t.art) || s.polizeiAlarm > s.zeit) return false;
  const w = wacheBei(s, t, VOR_DER_WACHE);
  if (!w || (istEigen(t) && geschmiert(s, viertelVon(t)))) return false;
  const da = vonDerWache(s);
  if (da.some((p) => p.k.hilft?.id === t.id)) return true;
  const hilft = { id: t.id, bis: s.zeit + 45, fest: true }, frei = da.find((p) => !p.k.hilft && !p.k.jagd);
  if (frei) { frei.k.hilft = hilft; return true; }
  if (da.length >= 8) return true;
  herausstuermen(s, w, { hilft });
  if (nah(t, s.ich, 900) && !(s.gesehen.get('wache') > s.zeit)) { s.gesehen.set('wache', s.zeit + 25); s.melden('Aus der Wache stürmen Beamte.', istEigen(t) ? 'schlecht' : 'gut'); }
  return true;
}

/** Ich schieße vor einer Wache. Wer sich nur wehrt, hat nichts zu befürchten. */
export function wacheJagtMich(s) {
  const { ich } = s, w = wacheBei(s, ich, 360);
  if (!w || s.zeit - ich.k.treffer < 15 || (s.gesehen.get('wacheIch') ?? 0) > s.zeit || geschmiert(s, viertelVon(ich))) return;
  if ([...s.figuren.values()].some((g) => (g.art === 'rivale' || g.art === 'raeuber') && ['angriff', 'rauben', 'abzug'].includes(g.auftrag.typ) && nah(g, ich, 700))) return;
  s.gesehen.set('wacheIch', s.zeit + 40);
  herausstuermen(s, w, { jagd: s.zeit + 25 });
  s.fahndungPlus(6, 'vor der Wache geschossen');
  s.melden('Du schießt direkt vor der Wache. Die Beamten rennen auf dich zu!', 'schlecht');
}

function festnehmen(s, t) {
  if (istEigen(t)) return verhaften(s, t, 'hat vor der Wache geschossen');
  s.melden(`Die Polizei nimmt einen der Angreifer fest${s.istBande(t.besitzer) ? ` (${s.bandenName(t.besitzer)})` : ''}.`, 'gut');
  if (s._wahl?.quelle === 'raub') s.wahlSchliessen();
  entfernen(s, t);
  // Die Übrigen sehen das und laufen weg
  for (const g of [...s.figuren.values()]) if (g.art === t.art && g.besitzer === t.besitzer && ['angriff', 'rauben'].includes(g.auftrag.typ) && nah(g, t, 600)) abziehen(s, g);
}

/** Jemand greift den Spieler an: Beamte in der Nähe gehen dazwischen, manche Täter rennen sofort. */
export function eingreifen(s, taeter) {
  if (['polizist', 'soldat'].includes(taeter.art) || taeter.besitzer === 'ich' || taeter.netz || s.polizeiAlarm > s.zeit) return;
  if (wacheGreiftEin(s, taeter)) return;
  const helfer = [...s.figuren.values()].filter((p) => (p.art === 'polizist' || p.art === 'soldat') && lebt(p) && nah(p, s.ich, 400));
  if (!helfer.length) return;
  for (const p of helfer) if (!p.k.hilft) { p.k.hilft = { id: taeter.id, bis: s.zeit + 25 }; p.k.jagd = 0; p.spruch = 'Polizei! Waffe weg!'; p.k.spruchBis = s.zeit + 3; }
  if (taeter.k.gestellt) return;
  taeter.k.gestellt = true;
  s.melden('Die Polizei geht dazwischen.', 'gut');
  if (s.zufall() < 0.5) abziehen(s, taeter);
}

function helfen(s, f, dt) {
  const { k } = f, { fest } = k.hilft, t = s.figuren.get(k.hilft.id), flieht = t?.auftrag.typ === 'abzug';
  if (!t || !lebt(t) || s.zeit > k.hilft.bis || s.polizeiAlarm > s.zeit || t.karte !== f.karte || !nah(f, t, fest ? 1100 : flieht ? 350 : 600)) { k.hilft = null; return false; }
  if (fest) { if (gehen(s, f, dt, t, rennen(f, 150, dt), 40)) { k.hilft = null; festnehmen(s, t); } return true; }
  if (!flieht) { kaempfen(s, f, dt, t); return true; }
  // Auf Fliehende wird nicht geschossen
  if (gehen(s, f, dt, t, rennen(f, 130, dt), 34)) { s.melden('Die Polizei nimmt einen der Angreifer fest.', 'gut'); entfernen(s, t); k.hilft = null; }
  return true;
}

export function polizistTick(s, f, dt) {
  const { k, auftrag: a } = f, { ich, konto } = s, soldat = f.art === 'soldat';
  if (k.hilft && helfen(s, f, dt)) return;
  if (a.typ === 'begleiter') return begleiterTick(s, f, dt);
  if (s.polizeiAlarm > s.zeit && f.karte === ich.karte) {
    if (s.zeit >= k.denken) { k.denken = s.zeit + 0.4 + s.zufall() * 0.2; k.gegner = naechsterVonMir(s, f, a.typ === 'verteidigen' ? 420 : 340)?.id ?? null; }
    const g = k.gegner ? s.figur(k.gegner) : null;
    if (g && lebt(g)) return kaempfen(s, f, dt, g);
  }
  if (a.bis && s.zeit > a.bis && s.spitzel.informanten?.has(f.id)) delete a.bis;
  if (a.bis && s.zeit > a.bis) {
    // Nicht vor den Augen des Spielers verschwinden, sondern zurückgehen.
    if (gehen(s, f, dt, (soldat || f.karte !== 'stadt' ? ort(f.karte, soldat ? 'kaserne' : 'polizei') : ortFuer(s, 'stadt', 'wache', f)) ?? f, 110, 40) || !nah(f, ich, 900) || s.zeit > a.bis + 90) entfernen(s, f);
    return;
  }
  if (a.typ === 'razzia') {
    const ziel = a.ziel === 'versteck' ? s.wohnen.adresspunkt : s.figuren.get(a.ziel);
    if (!s.razzia || !ziel) { f.auftrag = { typ: 'streife', bis: s.zeit + 20 }; return; }
    if (gehen(s, f, dt, ziel, 135, 45)) { k.da ??= s.zeit; if (s.zeit - k.da > 2.5) zugriff(s); } else k.da = undefined;
    return;
  }
  if (a.typ === 'verteidigen') { if (abstand(f, a) > 60) gehen(s, f, dt, a, 110, 40); else f.animation = 'stehen'; return; }
  // Streife: Wer Ware trägt, kann kontrolliert werden; wer schnell genug wegläuft, entkommt.
  const besetzt = Boolean(a.viertel) && soldat;
  if (k.jagd) {
    if (!s.angreifbar || s.zeit > k.jagd || abstand(f, ich) > 380) { k.jagd = 0; s.kontrolleAb = s.zeit + 60; } else {
      if (!gehen(s, f, dt, ich, rennen(f, 130, dt), 34)) return;
      k.jagd = 0;
      s.kontrolleAb = s.zeit + 90;
      if (konto.ware < 1 && !besetzt) {
        // Nichts dabei: Es bleibt bei Fragen. Wer vom Tatort gerannt ist, hat schlechte Antworten.
        if (beiTat(s)) { s.fahndungPlus(6, 'vom Tatort gerannt'); s.melden('Der Beamte schreibt sich deinen Namen auf. Du bist noch außer Atem.', 'schlecht'); } else s.melden('Der Beamte fragt, wohin so eilig, und lässt dich gehen.', 'info');
        return;
      }
      const strafe = Math.floor(konto.geld * 0.2), ware = Math.floor(konto.ware);
      konto.ware = 0; konto.geld = Math.max(0, konto.geld - strafe);
      let waffe = '';
      if (besetzt && ich.waffe !== 'keine') { waffe = ' Deine Waffe ist auch weg.'; ich.waffe = 'keine'; }
      s.melden(`Kontrolle! ${ware} Pakete beschlagnahmt, ${dollar(strafe)} Strafe.${waffe}`, 'schlecht');
      return;
    }
  }
  if (s.zeit >= k.denken) {
    k.denken = s.zeit + 0.5;
    const eile = auffaellig(s), verdaechtig = eile > 0 || konto.ware > 0 || (besetzt && (ich.waffe !== 'keine' || s.nacht));
    if (verdaechtig && s.angreifbar && s.zeit > s.kontrolleAb && sieht(f, ich, 210) && !(soldat ? s.gunst.militaer > 0 : s.gunst.polizei > 0 || geschmiert(s, viertelVon(f)) || s.schutz.deckt())) {
      // Volle Taschen fallen auf. Erst kommt nur ein Blick, dann ist noch Zeit zu gehen.
      const viel = f.karte === 'stadt' && nah(f, ich, 140) && raumVon(mischung(konto)) >= VIEL;
      if (viel && !(s.zeit - k.gemustert < 30)) { k.gemustert = s.zeit; f.spruch = 'Schwere Tasche?'; k.spruchBis = s.zeit + 3; s.melden('Ein Beamter mustert deine Tasche. Geh lieber weiter.', 'schlecht'); }
      const neugier = viel && s.zeit - k.gemustert > 4 ? Math.min(0.3, 0.08 + (raumVon(mischung(konto)) - VIEL) / 300) : 0;
      const chance = besetzt || f.karte !== 'stadt' ? 0.5 : neugier + 0.01 + konto.fahndung / 500 + hitzeBei(s, f) / 400 - konto.ansehen / 1500 + eile;
      if (s.zufall() < chance) {
        // Erst jetzt würde kontrolliert: Eine Absprache wird eingelöst, ob sie hält oder nicht.
        const dienst = s.spitzel.dienstAktiv?.('wegschauen', { viertel: viertelVon(f) });
        if (dienst && s.spitzel.dienstVerbraucht(dienst)) { s.kontrolleAb = s.zeit + 40; return; }
        k.jagd = s.zeit + 9;
        s.kontrolleAb = s.zeit + 20;
        sprich(s, f, 'kontrolle', 4);
        s.melden('Ein Beamter kommt auf dich zu. Renn oder bleib stehen!', 'schlecht');
        return;
      }
    }
  }
  if (k.ruhe > s.zeit) { f.animation = 'stehen'; return; }
  k.ziel ??= a.x ? { x: a.x + (s.zufall() - 0.5) * 160, y: a.y + (s.zufall() - 0.5) * 160 }
    : punktIn(s, f.karte, a.viertel ?? ((s.zufall() < 0.5 && s.hitze.has(viertelVon(ich)) && f.karte === 'stadt' && viertelVon(ich)) || waehle(s, f.karte === 'stadt' ? stadtviertel : KARTEN[f.karte].viertel).id));
  if (gehen(s, f, dt, k.ziel, 78, 40)) { k.ziel = null; k.ruhe = s.zeit + 1 + s.zufall() * 5; }
}

/** Der Überfall auf Wache, Kaserne oder Waffenladen: alle Verteidiger müssen fallen. */
export function ueberfallSekunde(s) {
  const u = s.ueberfall;
  if (!u) return;
  const o = { ...ort('stadt', u.ort), karte: 'stadt' };
  if (!lebt(s.ich) || !nah(s.ich, o, 600) || s.zeit > u.bis) {
    s.melden('Der Überfall ist gescheitert.', 'schlecht');
    ueberfallEnde(s, u);
    return;
  }
  if (u.wer.some((id) => lebt(s.figuren.get(id))) || !nah(s.ich, o, ORT_NAH + 60)) return;
  const beute = [], namen = { messer: 'Messer', pistole: 'Pistole', mp: 'MP' };
  for (const [w, n] of Object.entries(u.beute)) { s.waffen[w] += n; beute.push(`${n}× ${namen[w]}`); s.zaehlen('waffen', n); }
  s.konto.ruf += u.ruf;
  s.zaehlen('ueberfallen', 1, { ort: u.ort });
  s.melden(`Überfall geglückt! Beute: ${beute.join(', ')}.`, 'gut');
  ueberfallEnde(s, u);
}

function ueberfallEnde(s, u) {
  for (const id of u.wer) { const f = s.figuren.get(id); if (lebt(f)) { f.auftrag = f.besitzer === 'polizei' ? { typ: 'streife', bis: s.zeit + 20 } : { typ: 'abzug' }; f.k.bis = s.zeit + 30; } }
  s.ueberfall = null;
}

/** Persönliche Fahndung klingt langsam ab. */
export function fahndungAbbauen(s, dt) {
  const { konto } = s;
  konto.fahndung = klemme(konto.fahndung - (0.03 + konto.fahndung * 0.0009) * (1 + konto.ansehen / 200) * dt * (s.schicht ? 2 : 1) * (s.wohnen.untergetaucht ? 3 : 1), 0, 100);
}
