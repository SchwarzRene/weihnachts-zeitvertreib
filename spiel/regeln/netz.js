// Mehrspieler. Alles, was hier ankommt, kann gefälscht sein: prüfen, begrenzen, sonst ignorieren.
import { KARTEN } from '../stadt/welt.js';
import { BAUTEN, PLATZ_FLUG, WAFFEN, dollar, ganz, istObjekt, klemme, lebt, nah, rund, text, zahl } from './werte.js';
import { ALLE_AUSSEHEN, aussehenPruefen, imWagen, istEigen, viertelVon } from './figuren.js';
import { schadenAn } from './kampf.js';
import { fundRein } from './tat.js';
import { verlieren } from './gebiete.js';
import { anzeigeRein } from './jagd.js';
import { rangRein, wahlPruefen } from './partie.js';
import { platzDaten } from './bauten.js';
import { heimDazu } from '../handel/hallen.js';
import { mischung, sortenLaden, umladen } from '../handel/waren.js';
import { fremdesGebot } from './geld.js';
import { schutzgeldFrage } from './geschichte.js';

const ARTEN = ['spieler', 'dealer', 'kaempfer', 'laeufer', 'arbeiter'];
const RICHTUNGEN = ['unten', 'oben', 'links', 'rechts'], ANIMATIONEN = ['stehen', 'gehen', 'zielen', 'liegen'];
const WAFFENLISTE = Object.keys(WAFFEN), KARTENLISTE = Object.keys(KARTEN);
const VERBOTEN = ['ich', 'vipern', 'krone', 'docks', 'polizei', 'hai'];
export const spielername = (n) => { const t = text(n, 16) || 'Unbekannt'; return VERBOTEN.includes(t.toLowerCase()) ? `${t}*` : t; };

/** Kompakter Zustand für die anderen: nur was man sehen kann, nie Auftrag, Ziel oder Summe. */
export function sicht(s) {
  const zeile = (f) => {
    const z = [f.id, ARTEN.indexOf(f.art), f.aussehen.startsWith('b:') ? f.aussehen : ALLE_AUSSEHEN.indexOf(f.aussehen), KARTENLISTE.indexOf(f.karte), Math.round(f.x), Math.round(f.y), RICHTUNGEN.indexOf(f.richtung), ANIMATIONEN.indexOf(f.animation), Math.ceil((f.leben / f.maxLeben) * 100), WAFFENLISTE.indexOf(f.waffe), f === s.ich ? '' : f.name.slice(0, 18)];
    const mehr = (f.koffer ? 1 : 0) + (f.rennt ? 2 : 0);
    if (mehr) z.push(mehr);
    return z;
  };
  const andere = s.listen.eigene.filter((f) => !imWagen(f));
  // Wer von einer Gruppe gerade kämpft, muss beim anderen zu sehen sein, sonst zählen dort weder Treffer noch Gegenwehr
  const gruppe = [...(s.bewohner?.mannschaften.gesichter.values() ?? [])].filter((g) => g.m.einsatz && !g.geht && lebt(g.f)).slice(0, 8).map((g) => ({ ...g.f, art: 'kaempfer' }));
  const f = [zeile(s.ich), ...andere.map(zeile), ...gruppe.map(zeile)], daten = { n: s.name, ...(s.klan && { k: s.klan }), ...(s.ich.spruch && { s: s.ich.spruch.slice(0, 80) }), ...(s.fahren.auto && { a: 1 }), f };
  while (JSON.stringify(daten).length > 3400 && f.length > 1) f.pop();
  return daten;
}

/** Baut aus der Sicht eines anderen Spielers geprüfte Figuren; vorhandene gleiten weiter. */
export function sichtRein(s, id, name, daten) {
  if (typeof id !== 'string' && typeof id !== 'number') return;
  id = String(id).slice(0, 40);
  if (!istObjekt(daten)) { s.fremde.delete(id); return; }
  if (!s.fremde.has(id) && s.fremde.size >= 25) return;
  const alt = s.fremde.get(id), bekannt = new Map((alt?.figuren ?? []).map((f) => [f.id, f])), figuren = [], gesehen = new Set();
  name = spielername(name ?? daten.n);
  for (const z of (Array.isArray(daten.f) ? daten.f : []).slice(0, 60)) {
    if (!Array.isArray(z) || typeof z[0] !== 'string' || !/^\w{1,16}$/.test(z[0]) || gesehen.has(z[0])) continue;
    const art = ARTEN[z[1]], karte = KARTENLISTE[z[3]];
    if (!art || !karte || !Number.isFinite(z[4]) || !Number.isFinite(z[5])) continue;
    gesehen.add(z[0]);
    const x = klemme(z[4], 0, KARTEN[karte].breite * 48), y = klemme(z[5], 0, KARTEN[karte].hoehe * 48), fid = `${id}:${z[0]}`;
    const f = bekannt.get(fid) ?? { id: fid, x, y, netz: id, besitzer: id, auftrag: { typ: '' }, werte: {}, merkmale: [], maxLeben: 100, erfahrung: 0, ware: 0, geld: 0, lohn: 0, stimmung: 50, feind: false, spruch: '' };
    if (f.karte !== karte || Math.hypot(f.x - x, f.y - y) > 300) { f.x = x; f.y = y; }
    Object.assign(f, { art, karte, zielX: x, zielY: y, aussehen: aussehenPruefen(typeof z[2] === 'number' ? ALLE_AUSSEHEN[z[2]] : z[2]), richtung: RICHTUNGEN[z[6]] ?? 'unten', animation: ANIMATIONEN[z[7]] ?? 'stehen', leben: zahl(z[8], 0, 100, 100), waffe: WAFFENLISTE[z[9]] ?? 'keine', name: art === 'spieler' ? name : text(z[10], 18) || 'Jemand', koffer: z[11] === 1 || z[11] === 3, rennt: z[11] === 2 || z[11] === 3, imFahrzeug: undefined });
    if (art === 'spieler') { f.spruch = text(daten.s, 80); f.imAuto = daten.a === 1; }
    figuren.push(f);
  }
  s.fremde.set(id, { name, klan: text(daten.k, 16) || null, figuren });
}

export function fremdeBewegen(s, dt) {
  const a = Math.min(1, dt * 9);
  for (const p of s.fremde.values()) if (Array.isArray(p?.figuren)) for (const f of p.figuren) if (Number.isFinite(f.zielX)) { f.x += (f.zielX - f.x) * a; f.y += (f.zielY - f.y) * a; }
}

/** Treffer gegen fremde Figuren entscheidet deren Besitzer. */
export function trefferSenden(s, f, ziel, schaden) {
  s.getroffen.set(ziel.netz, s.zeit);
  s.raus('treffer', { an: ziel.netz, figur: ziel.id.slice(ziel.netz.length + 1), schaden: rund(schaden, 1), waffe: f.waffe });
}

const figurenVon = (s, id) => { const l = s.fremde.get(id)?.figuren; return Array.isArray(l) ? l : []; };
const inDerNaehe = (s, id, f, weite) => figurenVon(s, id).some((g) => nah(g, f, weite) && lebt(g));

/** Höchstens `menge` je `fenster` Sekunden von einem Absender. */
function erlaubt(s, vonId, art, menge, fenster, n = 1) {
  const key = `${art}|${vonId}`, z = s.raten.get(key);
  if (s.raten.size > 300) s.raten.clear();
  if (!z || s.zeit - z.seit > fenster) { s.raten.set(key, { seit: s.zeit, n }); return n <= menge; }
  return (z.n += n) <= menge;
}

const EREIGNIS = {
  treffer(s, d, vonId, name) {
    const f = d.figur === 'ich' ? s.ich : s.figuren.get(d.figur), w = Object.hasOwn(WAFFEN, d.waffe ?? '') ? WAFFEN[d.waffe] : null;
    if (!f || !w || (f !== s.ich && !istEigen(f) && !f.mannschaft) || s.imKlan(vonId) || !inDerNaehe(s, vonId, f, w.reichweite + 160)) return;
    const schaden = zahl(d.schaden, 0, w.schaden * 1.5, 0);
    if (!schaden || !erlaubt(s, vonId, 'schaden', 150, 1, schaden)) return;
    if (!((s.krieg.get(vonId) ?? 0) > s.zeit)) s.melden(`${name} greift an!`, 'schlecht');
    s.krieg.set(vonId, s.zeit + 60);
    schadenAn(s, f, schaden, { netz: vonId });
  },
  beute(s, d, vonId, name) {
    if (!(s.zeit - (s.getroffen.get(vonId) ?? -99) < 30) || !erlaubt(s, vonId, 'beute', 2, 10)) return;
    empfangen(s, d, `Beute von ${name}`);
    s.zaehlen('kaempfe');
  },
  uebergabe(s, d, vonId, name) { if (inDerNaehe(s, vonId, s.ich, 220) && erlaubt(s, vonId, 'uebergabe', 6, 60)) empfangen(s, d, `${name} gibt dir`); },
  botschaft(s, d, vonId, name) {
    const t = text(d.text, 160);
    if (t && erlaubt(s, vonId, 'botschaft', 6, 60) && inDerNaehe(s, vonId, s.ich, 260)) s.melden(`${name}: „${t}“`, 'info');
  },
  drohung(s, d, vonId, name) {
    const betrag = ganz(d.betrag, 1, 1e7, 0);
    if (betrag && s.dabei && inDerNaehe(s, vonId, s.ich, 260) && erlaubt(s, vonId, 'drohung', 1, 120)) schutzgeldFrage(s, vonId, name, betrag);
  },
  schutzgeld(s, d, vonId, name) {
    const f = s.forderungen.get(vonId), betrag = ganz(d.betrag, 0, f?.betrag ?? 0, 0);
    if (!f || f.bis < s.zeit || !betrag) return;
    s.forderungen.delete(vonId);
    s.konto.geld += betrag;
    s.konto.ruf += 5;
    s.melden(`${name} zahlt dir ${dollar(betrag)} Schutzgeld.`, 'gut');
  },
  abgelehnt(s, d, vonId, name) { if (s.forderungen.delete(vonId)) s.melden(`${name} weigert sich zu zahlen.`, 'schlecht'); },
  gebietsdruck(s, d, vonId, name) {
    const g = typeof d.viertel === 'string' ? s.gebiete.get(d.viertel) : null, menge = zahl(d.menge, 0, 12, 0);
    if (g?.besitzer !== 'ich' || !menge || s.imKlan(vonId) || !erlaubt(s, vonId, 'druck', 30, 10, menge)) return;
    if (!figurenVon(s, vonId).some((f) => f.karte === 'stadt' && viertelVon(f) === d.viertel)) return;
    g.einfluss = rund(Math.max(0, g.einfluss - menge * 0.8), 2);
    if (g.einfluss <= 0) verlieren(s, d.viertel, name);
  },
  // Jemand hat etwas auf meinem Grund hinterlassen, und es wurde gefunden; ob der Grund wirklich meiner ist, prüft tat.js
  fund(s, d, vonId, name) { if (erlaubt(s, vonId, 'fund', 2, 480)) fundRein(s, d, name); },
  // Die Wache arbeitet für einen anderen Spieler, in dessen Viertel mein Dealer steht
  anzeige(s, d, vonId) { if (erlaubt(s, vonId, 'anzeige', 1, 40)) anzeigeRein(s, d.figur, vonId); },
  festgenommen(s, d, vonId, name) { if (erlaubt(s, vonId, 'festgenommen', 1, 40)) s.melden(`Die Polizei hat einen Dealer von ${name} aus deinem Viertel geholt.`, 'gut'); },
  gebot(s, d, vonId, name) { if (erlaubt(s, vonId, 'gebot', 40, 60)) fremdesGebot(s, name, d); },
};

// Niemand kann prüfen, wie viel der andere wirklich hatte; deshalb feste Obergrenzen.
function empfangen(s, d, wer) {
  const geld = ganz(d.geld, 0, 50000, 0), ware = ganz(d.ware, 0, 400, 0);
  if (!geld && !ware) return;
  s.konto.geld += geld;
  const platz = Math.min(ware, Math.max(0, s.maxWare - Math.floor(s.konto.ware)));
  // Erst die Mischung aus dem Netz prüfen, dann in die Taschen, der Rest nach Hause
  const paket = { ware };
  if (s.dreiWaren) sortenLaden(paket, d.sorten);
  umladen(paket, s.konto, platz); heimDazu(s, mischung(paket));
  s.melden(`${wer}: ${[geld && dollar(geld), ware && `${ware} Pakete`].filter(Boolean).join(' und ')}.`, 'gut');
}

export function netzRein(s, ereignis, daten, vonId) {
  if (typeof ereignis !== 'string' || !istObjekt(daten)) return;
  if (s.markt.netzRein(ereignis, daten, String(vonId)) || s.finanzen.netzRein?.(ereignis, daten, vonId) || s.spitzel.netzRein?.(ereignis, daten, vonId)) return;
  vonId = String(vonId);
  const p = s.fremde.get(vonId);
  if (!p || !Object.hasOwn(EREIGNIS, ereignis) || (ereignis !== 'gebot' && daten.an !== s.name) || !erlaubt(s, vonId, 'alles', 120, 5)) return;
  EREIGNIS[ereignis](s, daten, vonId, spielername(p.name));
}

/** Alle paar Sekunden: gesammelter Druck auf fremde Gebiete. */
export function druckSenden(s) {
  for (const [viertel, menge] of s.druck) { const an = s.spielerMitNamen(s.gebiete.get(viertel)?.besitzer); if (an && menge >= 0.2) s.raus('gebietsdruck', { an, viertel, menge: rund(Math.min(12, menge), 1) }); }
  s.druck.clear();
}

// --- Gemeinsamer Stand der Stadt ---

/** { start, lage?, schwere?, dauer? } aus dem Weltspeicher oder Spielstand. */
export function partieRein(s, p) {
  return istObjekt(p) && Number.isFinite(p.start) && p.start >= 0 && p.start <= s.jetzt() + 5000 ? { start: Math.round(p.start), ...wahlPruefen(p), ...(p.offen === true && { offen: true }) } : null;
}

/** Wer zuerst da war, bestimmt den Beginn. Bei fast gleichzeitigem Anfang gilt der frühere, danach steht er fest. */
function partieAngekommen(s, wert) {
  const neu = partieRein(s, wert), hier = s._partie;
  if (!neu) return;
  delete neu.offen;
  if (hier && neu.start === hier.start) { delete hier.offen; return; }
  const frueher = hier && neu.start < hier.start && s.jetzt() - hier.start < 60000;
  if (hier?.offen || frueher || (!s.neu && s.zeit < s.geladenBis)) return s.partieSetzen(neu);
  if (hier && hier.start < neu.start) s.teilen('partie', { start: hier.start, ...wahlPruefen(hier) });
}

/** Erst wenn die Verbindung steht und der Raum bekannt ist, wird entschieden: neue Partie oder ein älterer Raum ohne Eintrag. */
function partieEntscheiden(s) {
  if (!s._partie?.offen) return;
  if (s._raumBewohnt) return s.partieSetzen(null);
  s._partie = { start: Math.round(s._partie.start), ...wahlPruefen(s._partie) };
  s.teilen('partie', s._partie);
}

export function gebietRaus(s) {
  partieEntscheiden(s);
  const raus = [], aussen = (b) => (b === 'ich' ? s.name : b);
  for (const id of s.geaendert) {
    if (id.startsWith('bau:')) { const b = s.bauten.get(id.slice(4)); raus.push({ id, wert: b ? { art: b.art, stufe: b.stufe, besitzer: aussen(b.besitzer), schaden: rund(b.schaden, 2), fertigIn: Math.ceil(b.fertigIn) } : null }); } else { const g = s.gebiete.get(id); if (g) raus.push({ id, wert: { besitzer: aussen(g.besitzer), einfluss: Math.round(g.einfluss) } }); }
  }
  s.geaendert.clear();
  if (s.zeit >= s.hitzeSenden) {
    s.hitzeSenden = s.zeit + 20;
    for (const [id, d] of s.hitzeDelta) if (Math.abs(d) >= 1) { raus.push({ id: `hitze:${id}`, wert: Math.round(s.hitze.get(id)) }); s.hitzeDelta.set(id, 0); }
  }
  if (s.geteilt.has('partie')) raus.unshift({ id: 'partie', wert: s.geteilt.get('partie') });
  for (const [id, wert] of s.geteilt) if (id !== 'partie') raus.push({ id, wert });
  s.geteilt.clear();
  raus.push(...s.markt.gebietRaus(), ...(s.spitzel.gebietRaus?.() ?? []), ...s.bewohner.gebietRaus());
  return raus;
}

const besitzerRein = (s, b) => (b === null || b === undefined ? null : typeof b !== 'string' ? undefined : s.istBande(b) ? b : spielername(b) === s.name ? 'ich' : spielername(b));

export function gebietRein(s, id, wert) {
  if (typeof id !== 'string' || id.length > 100) return;
  if (id === 'partie') return partieAngekommen(s, wert);
  if (id.startsWith('rang:')) return rangRein(s, spielername(id.slice(5)), wert);
  if (wert !== null && wert !== undefined) s._raumBewohnt = true;
  if (s.markt.gebietRein(id, wert) || s.finanzen.gebietRein?.(id, wert) || s.rivalen.gebietRein?.(id, wert) || s.spitzel.gebietRein?.(id, wert) || s.bewohner.gebietRein(id, wert)) return;
  if (s.wohnen.gebietRein(id, wert, typeof wert?.besitzer === 'string' && !s.istBande(wert.besitzer) ? spielername(wert.besitzer) : '')) return;
  const frisch = s.zeit < s.geladenBis;
  if (id.startsWith('hitze:')) {
    const v = id.slice(6);
    if (!s.hitze.has(v) || typeof wert !== 'number' || !Number.isFinite(wert)) return;
    const alt = s.hitze.get(v);
    s.hitze.set(v, klemme(Math.min(klemme(wert, 0, 100) + (s.hitzeDelta.get(v) ?? 0), frisch ? 100 : alt + 15), 0, 100));
    return;
  }
  if (id.startsWith('bau:')) {
    const platz = id.slice(4), hier = s.bauten.get(platz);
    if (!platzDaten(platz)) return;
    if (!istObjekt(wert)) { if (hier?.besitzer === 'ich' && !frisch) s.geaendert.add(id); else s.bauten.delete(platz); return; }
    const besitzer = besitzerRein(s, wert.besitzer);
    if (!besitzer || typeof wert.art !== 'string' || !Object.hasOwn(BAUTEN, wert.art) || (wert.art === 'landebahn') !== (platz === PLATZ_FLUG)) return;
    // Was mir gehört, weiß ich selbst am besten.
    if (hier?.besitzer === 'ich' && !frisch) { if (besitzer !== 'ich') s.geaendert.add(id); return; }
    if (besitzer === 'ich' && !frisch) return;
    s.bauten.set(platz, { art: wert.art, stufe: ganz(wert.stufe, 1, 3, 1), besitzer, schaden: zahl(wert.schaden, 0, 1, 0), fertigIn: zahl(wert.fertigIn, 0, 200, 0) });
    return;
  }
  const g = s.gebiete.get(id);
  if (!g || !istObjekt(wert)) return;
  const besitzer = besitzerRein(s, wert.besitzer), einfluss = zahl(wert.einfluss, 0, 100, 50);
  if (besitzer === undefined) return;
  if (g.besitzer === 'ich' && besitzer !== 'ich' && !frisch) { s.geaendert.add(id); return; }
  if (besitzer === 'ich') { if (frisch) Object.assign(g, { besitzer, einfluss }); return; }
  if (g.besitzer === 'ich') s.melden(`${s.viertelName(id)} gehört jetzt ${s.istBande(besitzer) ? s.bandenName(besitzer) : besitzer ?? 'niemandem'}.`, 'schlecht');
  Object.assign(g, { besitzer, einfluss, anteil: g.besitzer === 'ich' ? 0 : g.anteil });
}
