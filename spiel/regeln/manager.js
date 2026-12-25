// Der Manager (innen und im Spielstand: Vorarbeiter) plant laufend für die Leute, die ihm zugewiesen sind: nachkaufen,
// bevor Dealer leer sind, nach deren Tempo verteilen, Geld holen, bevor zu viel herumliegt, und alles heimbringen.
// Er nimmt nur, wer frei ist: Was der Spieler selbst befiehlt, geht immer vor.
import { HALLEN, halleDa } from '../handel/hallen.js';
import { AUF_EINMAL, LIEFERANTEN } from '../handel/markt.js';
import { abstand, istObjekt, lebt, rund, text } from './werte.js';
import { angebot, auftragSetzen } from './handlungen.js';
import { dealerMax, traglast } from './handel.js';
import { heim } from './orte.js';
import { imWagen, viertelVon } from './figuren.js';

const HORIZONT = 360, VORLAUF = 200, VIEL_GELD = 150, JE_GANG = 2;
const byId = (a, b) => (a.id < b.id ? -1 : 1);

/** Mehr Leute behält ein Manager nicht im Blick. */
export const TEAM = 5;
/** Ab so vielen Leuten lohnt sich ein Manager. */
export const teamGross = (s) => s.listen.eigene.filter((f) => f.art === 'dealer').length >= 3 || s.listen.eigene.filter((f) => f.art === 'laeufer').length >= 2;

export const neueRegeln = () => ({ leute: null, quelle: 'egal', ausgeben: 2000, reserve: 200, ziel: 'versteck', tag: 0, einkauf: 0, umsatz: 0, privat: 0 });

/** Aus dem Spielstand: alles geprüft, Fehlendes bekommt die Vorgabe. */
export function managerLaden(g) {
  const r = neueRegeln(), z = (v, d, max = 1e9) => (Number.isFinite(v) && v >= 0 && v <= max ? v : d);
  if (!istObjekt(g)) return r;
  if (Array.isArray(g.leute)) r.leute = g.leute.filter((id) => typeof id === 'string').map((id) => id.slice(0, 20)).slice(0, 40);
  for (const n of ['quelle', 'ziel']) if (typeof g[n] === 'string') r[n] = g[n].slice(0, 20);
  for (const n of ['ausgeben', 'reserve', 'tag', 'einkauf', 'umsatz', 'privat']) r[n] = z(g[n], r[n]);
  return r;
}

const meinPlatz = (s, id) => s.bauten.get(id)?.besitzer === 'ich';
const quelleGibtEs = (s, q) => ['egal', 'kontakt', 'versteck'].includes(q) || (Object.hasOwn(HALLEN, q) && halleDa(s, q)) || meinPlatz(s, q);
const zielGibtEs = (s, z) => z === 'versteck' || s.wohnen.meine(z)?.nutzung === 'versteck';

/** managerRegeln { figur, leute?, quelle?, ausgeben?, reserve?, ziel? }: Was fehlt, bleibt, wie es ist. */
export function regelnSetzen(s, f, d, test) {
  const nein = (t) => ({ ok: false, text: t });
  if (!f?.vorarbeiter) return nein('Das ist kein Manager.');
  const neu = {};
  if (d.leute !== undefined && d.leute !== null) {
    if (!Array.isArray(d.leute) || d.leute.length > 40) return nein('Wen meinst du?');
    neu.leute = d.leute.filter((id) => { const g = s.figuren.get(id); return g?.besitzer === 'ich' && g !== f && ['dealer', 'laeufer'].includes(g.art) && !g.vorarbeiter; });
    if (neu.leute.length > TEAM) return nein(`Ein Manager kann höchstens ${TEAM} Leute führen.`);
    if (!neu.leute.length) return nein('Von denen kann er niemanden führen.');
  } else if (d.leute === null) neu.leute = null;
  if (d.quelle !== undefined) { if (!quelleGibtEs(s, d.quelle)) return nein('Von dort kann er nichts holen.'); neu.quelle = d.quelle; }
  if (d.ziel !== undefined) { if (!zielGibtEs(s, d.ziel)) return nein('Dorthin kann er kein Geld bringen.'); neu.ziel = d.ziel; }
  for (const n of ['ausgeben', 'reserve']) if (d[n] !== undefined) { if (!(Number.isFinite(d[n]) && d[n] >= 0)) return nein('Das ist keine Summe.'); neu[n] = Math.min(1e7, Math.round(d[n])); }
  if (test) return { ok: true, text: '' };
  Object.assign((f.manager ??= neueRegeln()), neu);
  // Neue Regeln: Wer auf „Warte hier“ stand, darf wieder ran.
  for (const g of team(s, f)) if (g.auftrag.typ === 'warten') delete g.auftrag.halt;
  return { ok: true, text: `${f.name} richtet sich danach.` };
}

/** Die Leute eines Managers. Niemand gehört zweien: Genannte gehen vor, den Rest teilen sich die ohne Liste. */
export function team(s, m) {
  const manager = s.listen.eigene.filter((g) => g.vorarbeiter).sort(byId);
  const alle = s.listen.eigene.filter((g) => ((g.art === 'dealer' && g.rolle !== 'fuehrer') || (g.art === 'laeufer' && !g.vorarbeiter))).sort(byId);
  const genannt = m.manager?.leute;
  if (genannt) return alle.filter((g) => genannt.includes(g.id) && !manager.some((o) => o.id < m.id && o.manager?.leute?.includes(g.id))).slice(0, TEAM);
  const vergeben = new Set(manager.flatMap((o) => o.manager?.leute ?? [])), ohne = manager.filter((o) => !o.manager?.leute), nr = ohne.indexOf(m);
  const [dealer, laeufer] = ['dealer', 'laeufer'].map((art) => alle.filter((g) => g.art === art && !vergeben.has(g.id)).filter((_, i) => i % ohne.length === nr));
  // Mindestens ein Läufer muss dabei sein, sonst trägt niemand etwas
  const l = laeufer.slice(0, Math.max(1, TEAM - dealer.length));
  return [...dealer.slice(0, TEAM - l.length), ...l];
}

/** Wessen Auftrag erledigt `f` gerade für einen Manager? */
export function managerVon(s, f) {
  const a = f.auftrag;
  if (a?.typ !== 'liste') return null;
  const m = a.art === 'vorarbeiter' && f.vorarbeiter ? f : a.art === 'manager' ? s.figuren.get(a.von) : null;
  return m?.vorarbeiter ? (m.manager ??= neueRegeln(), m) : null;
}

/** Wer wenig taugt, kauft zu teuer; wer wenig treu ist, steckt beim Kassieren etwas ein. */
export const aufschlag = (m) => 1 + Math.max(0, 3 - m.werte.tempo) * 0.04;
export const schwund = (m, n) => (m.merkmale?.includes('treu') ? 0 : Math.floor(n * Math.max(0, 3 - m.werte.loyalitaet) * 0.03));
/** Was ein Manager heute noch ausgeben darf. */
export function restHeute(s, m) {
  const r = m.manager;
  if (r.tag !== s.konto.tag) Object.assign(r, { tag: s.konto.tag, einkauf: 0, umsatz: 0 });
  return Math.max(0, r.ausgeben - r.einkauf);
}

const frei = (g) => lebt(g) && !g.pause && !imWagen(g) && g.auftrag.typ === 'warten' && !g.auftrag.halt;
/** Was noch auf irgendeiner Liste eines Managers steht: Dorthin geht niemand zweimal. */
function unterwegs(s, ausser) {
  const da = new Set();
  for (const l of s.listen.eigene) if (l !== ausser && l.auftrag.typ === 'liste' && ['vorarbeiter', 'manager'].includes(l.auftrag.art)) for (const x of l.auftrag.schritte.slice(l.auftrag.i ?? 0)) da.add(x.ziel.figur ?? x.ziel.ort);
  return da;
}

/** Wie schnell ein Dealer loswird, was er hat (Pakete je Sekunde), aus dem, was der Manager sieht. */
function tempo(s, m, d) {
  const l = (m.k.verkauf ??= new Map()), e = l.get(d.id);
  if (!e) { l.set(d.id, { ware: d.ware, zeit: s.zeit, je: 0.04 }); return 0.04; }
  const dt = s.zeit - e.zeit;
  if (dt >= 30) { if (e.ware > 0) e.je = 0.6 * e.je + 0.4 * (Math.max(0, e.ware - d.ware) / dt); e.ware = d.ware; e.zeit = s.zeit; } else if (d.ware > e.ware) { e.ware = d.ware; e.zeit = s.zeit; }
  return Math.max(0.01, e.je);
}

/** Wohin ein Dealer ohne Posten geht: viel Geld je Paket, wenig eigene Kollegen. */
function posten(s, d) {
  const hier = d.karte === 'stadt' ? viertelVon(d) : null;
  const wert = (v) => s.markt.preisVon(v) * (v === hier ? 1.2 : 1) * (s.listen.eigene.some((g) => g !== d && g.auftrag.viertel === v) ? 0.6 : 1) * (s.gebiete.get(v)?.besitzer === 'ich' ? 1.3 : s.gebiete.get(v)?.besitzer ? 0.5 : 1) / (1 + abstand(s.punktIn(v), heim(s)) / 2500);
  return [...s.gebiete.keys()].sort((a, b) => wert(b) - wert(a))[0];
}

const vorratIn = (s, id) => Math.floor((s.logistik.vorrat?.(id) ?? s.logistik.bestand?.get(id)) || 0);

/** Woher `n` Pakete kommen: { schritte, menge, fehltBar } oder { grund }. */
function quelle(s, m, w, n, geldUnterwegs) {
  const r = m.manager, q = r.quelle, daheim = Math.floor(s.konto.lagerWare);
  const holen = (ziel, da) => ({ menge: Math.min(n, da), schritte: [{ handlung: 'holen', ziel, was: 'ware', menge: Math.min(n, da) }] });
  if (q === 'versteck') return daheim >= 1 ? holen({ ort: 'versteck' }, daheim) : { grund: 'Zu Hause ist keine Ware.' };
  if (q !== 'egal' && q !== 'kontakt') return vorratIn(s, q) >= 1 ? holen({ platz: q }, vorratIn(s, q)) : { grund: 'In seiner Quelle ist keine Ware.' };
  if (q === 'egal') {
    // Was schon mir gehört, kostet nichts.
    if (daheim >= n * 0.6) return holen({ ort: 'versteck' }, daheim);
    const lager = [...Object.keys(HALLEN).filter((id) => halleDa(s, id)), ...[...s.bauten.keys()].filter((id) => meinPlatz(s, id))].find((id) => vorratIn(s, id) >= n * 0.6);
    if (lager) return holen({ platz: lager }, vorratIn(s, lager));
  }
  const rest = restHeute(s, m), bar = Math.max(0, Math.floor(s.konto.lagerGeld - r.reserve)) + w.geld + geldUnterwegs, mal = aufschlag(m);
  // Auf einmal gibt jeder nur 2 kg heraus: Für mehr wird mehrmals gekauft, ab 2 kg beim günstigeren Großhandel.
  const schritte = [], schon = { gross: 0, hafen: 0 };
  let menge = 0, summe = 0;
  while (schritte.length < 3 && n - menge >= Math.min(5, n)) {
    const will = Math.min(n - menge, AUF_EINMAL), darf = (Math.min(bar, rest) - summe) / mal, frage = (id) => angebot(s, id, will, darf, schon[id]);
    let id = q === 'egal' && will >= LIEFERANTEN.gross.mindest ? 'gross' : 'hafen', k = frage(id);
    if (id === 'gross' && (!k.menge || k.summe > darf)) { id = 'hafen'; k = frage(id); }
    // angebot nennt auch dann die kleinste Menge, wenn das Geld nicht reicht.
    if (!(k.menge >= Math.min(5, will)) || k.summe > darf) break;
    schritte.push({ handlung: 'kaufen', ziel: { ort: id === 'gross' ? 'bootssteg' : 'kontakt' }, was: 'ware', menge: k.menge });
    menge += k.menge; summe += k.summe * mal; schon[id] += k.menge;
  }
  if (!menge) {
    if (daheim >= 1) return holen({ ort: 'versteck' }, daheim);
    return { grund: rest < LIEFERANTEN.hafen.preis * 6 ? 'Für heute ist genug ausgegeben.' : bar < LIEFERANTEN.hafen.preis * 6 ? 'Kein Geld für neue Ware.' : 'Beim Händler ist gerade nichts zu holen.' };
  }
  const kostet = Math.ceil(summe * 1.08 - w.geld), vonDaheim = Math.min(kostet, Math.max(0, Math.floor(s.konto.lagerGeld - r.reserve)), Math.ceil(rest * 1.08));
  if (vonDaheim >= 1) schritte.unshift({ handlung: 'holen', ziel: { ort: 'versteck' }, was: 'geld', menge: vonDaheim, lassen: r.reserve });
  return { menge, schritte, fehltBar: kostet > vonDaheim };
}

/** Ein Gang: holen, was fehlt, die Dealer der Reihe nach kassieren und versorgen, Geld abliefern. */
function gang(s, m, w, gruppe, klub) {
  const braucht = Math.min(gruppe.reduce((a, x) => a + x.bedarf, 0), traglast(w));
  const luft = Math.max(0, traglast(w) - Math.floor(w.ware)), knapp = Math.max(0, braucht - Math.floor(w.ware));
  // Wenn schon jemand losgeht, dann mit voller Tasche: Der Rest liegt danach zu Hause bereit
  const fehlt = knapp >= 5 ? luft : Math.min(luft, knapp);
  const q = fehlt >= 1 ? quelle(s, m, w, fehlt, Math.floor(gruppe.reduce((a, x) => a + x.d.geld, 0))) : { menge: 0, schritte: [] };
  let da = Math.floor(w.ware) + (q.menge ?? 0);
  const kassieren = [], liefern = [];
  for (const x of gruppe) {
    const n = Math.min(x.bedarf, da);
    da -= n;
    if (x.d.geld >= 1) kassieren.push({ handlung: 'holen', ziel: { figur: x.d.id }, was: 'geld' });
    if (n >= 1) liefern.push({ handlung: 'bringen', ziel: { figur: x.d.id }, was: 'ware', menge: n });
  }
  if (klub) kassieren.push({ handlung: 'holen', ziel: { ort: 'klub' }, was: 'geld' });
  if (!liefern.length && !kassieren.length) return { schritte: [], grund: q.grund };
  const einkauf = liefern.length ? q.schritte ?? [] : [];
  // Reicht das Geld zu Hause nicht, wird erst kassiert und dann eingekauft. Sonst: einkaufen und jeden nur einmal besuchen.
  const schritte = q.fehltBar ? [...kassieren, ...einkauf, ...liefern]
    : [...einkauf, ...gruppe.flatMap((x) => [...kassieren, ...liefern].filter((st) => st.ziel.figur === x.d.id)), ...kassieren.filter((st) => st.ziel.ort)];
  if (kassieren.length) schritte.push({ handlung: 'bringen', ziel: m.manager.ziel === 'versteck' ? { ort: 'versteck' } : { platz: m.manager.ziel }, was: 'geld' });
  return { schritte, grund: q.grund };
}

/** Der Manager denkt nach: Ist seine Liste fertig, verteilt er neue Gänge. Ohne oder mit zu wenigen Läufern geht er selbst. */
export function planen(s, m) {
  const a = m.auftrag, r = (m.manager ??= neueRegeln());
  restHeute(s, m);
  a.i = 0; a.schritte = []; a.mittel = 'egal';
  if (!quelleGibtEs(s, r.quelle)) r.quelle = 'egal';
  if (!zielGibtEs(s, r.ziel)) r.ziel = 'versteck';
  const leute = team(s, m), dealer = leute.filter((d) => d.art === 'dealer' && d.karte === 'stadt' && lebt(d) && !imWagen(d) && !d.pause), laeufer = leute.filter((g) => g.art === 'laeufer');
  for (const d of dealer) if (frei(d)) auftragSetzen(s, d, { typ: 'verkaufen', viertel: posten(s, d) });
  const vergeben = unterwegs(s, m);
  const offen = dealer.filter((d) => d.auftrag.typ === 'verkaufen' && !vergeben.has(d.id)).map((d) => {
    const je = tempo(s, m, d), leer = d.ware / je;
    const bedarf = d.ware < dealerMax(d) * 0.5 || leer < VORLAUF ? Math.max(0, Math.floor(Math.min(dealerMax(d) - d.ware, Math.max(10, je * HORIZONT + 6 - d.ware / 2)))) : 0;
    return { d, bedarf, leer };
  }).filter((x) => x.bedarf >= 1 || x.d.geld >= VIEL_GELD).sort((x, y) => (x.bedarf ? x.leer : 1e6 - x.d.geld) - (y.bedarf ? y.leer : 1e6 - y.d.geld));
  let klub = s.klub.kasse > 200 && !vergeben.has('klub');
  const geher = laeufer.filter((g) => frei(g) && g.karte === 'stadt').sort((x, y) => abstand(x, heim(s)) - abstand(y, heim(s)));
  // Schaffen es die Läufer nicht, packt er selbst mit an
  if (!laeufer.length || offen.length > geher.length * JE_GANG || (!geher.length && offen.length)) geher.push(m);
  let grund = null, nr = 0;
  for (const w of geher) {
    if (!offen.length && !klub) break;
    // Mit jedem freien Läufer teilt sich die Arbeit auf.
    const gruppe = offen.splice(0, Math.min(JE_GANG, Math.ceil(offen.length / (geher.length - nr++))));
    const g = gang(s, m, w, gruppe, klub);
    klub = false;
    grund ??= g.grund ?? null;
    if (!g.schritte.length) continue;
    if (w === m) a.schritte = g.schritte;
    else if (auftragSetzen(s, w, { typ: 'liste', art: 'manager', von: m.id, schritte: g.schritte, i: 0, wiederholen: false, danach: 'zurueck', ausKasse: false, mittel: 'egal' })) w.auftrag.vorher = null;
  }
  if (geher.length) m.k.grund = grund ?? (!dealer.length ? 'Er hat keine Dealer zu versorgen.' : null);
  // Liegt noch etwas in seinen Taschen, bringt er es heim.
  if (!a.schritte.length && m.geld >= 1) a.schritte = [{ handlung: 'bringen', ziel: { ort: 'versteck' }, was: 'geld' }];
}

/** Für die Oberfläche: Regeln, Leute, was gerade läuft, heutige Zahlen und höchstens ein Grund, warum es hakt. */
export function managerBericht(s, figurId) {
  const m = s.figuren.get(figurId);
  if (!m?.vorarbeiter) return null;
  const r = (m.manager ??= neueRegeln());
  restHeute(s, m);
  const leute = team(s, m), laeufer = leute.filter((g) => g.art === 'laeufer'), dealer = leute.filter((g) => g.art === 'dealer');
  const los = laeufer.filter((g) => g.auftrag.typ === 'liste' && g.auftrag.von === m.id).length + (m.auftrag.schritte?.length ? 1 : 0);
  const voll = [m, ...laeufer].some((g) => g.k.voll), steht = m.auftrag.art !== 'vorarbeiter';
  const problem = steht ? `${m.name} hat gerade einen anderen Auftrag.` : voll ? 'Zu Hause ist kein Platz.' : m.k.grund ?? (laeufer.length && laeufer.every((g) => g.auftrag.typ !== 'warten' && g.auftrag.von !== m.id) ? 'Alle Läufer sind anderswo.' : null);
  return {
    regeln: { leute: r.leute && [...r.leute], quelle: r.quelle, ausgeben: r.ausgeben, reserve: r.reserve, ziel: r.ziel },
    leute: leute.map((g) => ({ id: g.id, name: text(g.name, 24), art: g.art })),
    gerade: los ? `${los} ${los === 1 ? 'Gang läuft' : 'Gänge laufen'}, Dealer: ${dealer.length}.` : dealer.length ? 'Alle haben genug, er wartet.' : 'Nichts zu tun.',
    heute: { einkauf: rund(r.einkauf, 2), umsatz: rund(r.umsatz, 2), lohn: [m, ...laeufer].reduce((n, g) => n + g.lohn, 0) },
    problem,
  };
}
