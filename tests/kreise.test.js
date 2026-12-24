// node --test kreise.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { GEWICHT, Kreise } from '../spiel/leute/kreise.js';
import { Imperium } from '../spiel/regeln/imperium.js';
import { Leumund, gerede } from '../spiel/leute/leumund.js';
import { Spitzel } from '../spiel/leute/spitzel.js';
import { TAG } from '../spiel/regeln/werte.js';
import { KARTEN } from '../spiel/stadt/welt.js';

const VIERTEL = ['hafen', 'altstadt', 'markt', 'villen', 'industrie', 'strand', 'siedlung', 'zentrum'];
const LAGER = KARTEN.stadt.bauplaetze.filter((b) => b.id !== 'b_flug').slice(0, 3).map((b) => b.id);
function wuerfeln(saat) {
  return () => { saat = (saat + 0x6d2b79f5) | 0; let t = Math.imul(saat ^ (saat >>> 15), 1 | saat); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
class Welt {
  constructor(saat = 1, mitSpitzel = false) {
    Object.assign(this, { name: 'Anna', saat: 'test', zeit: 0, zufall: wuerfeln(saat), konto: { geld: 1e6, bank: 1e6, lagerGeld: 1e4 }, figuren: new Map(), haft: [], gunst: {}, meldungen: [], ausgegeben: 0, fahndung: 0, trupps: 0, razzien: [], nummer: 0,
      bauten: new Map(LAGER.map((id) => [id, { besitzer: 'ich', art: 'lager' }])), logistik: { verdacht: new Map(), fahrplaene: [{ id: 'p1', nach: [LAGER[0]] }, { id: 'p2', nach: [LAGER[1]] }], bestand: new Map(LAGER.map((id) => [id, 100])), entnehmen: (_, n) => n },
      rivalen: { gruppen: new Map([['vipern', { haltung: 0 }], ['krone', { haltung: 0 }]]) } });
    this.ich = { id: 'ich', art: 'spieler', karte: 'stadt', x: 3000, y: 2000 };
    if (mitSpitzel) this.spitzel = new Spitzel(this);
    this.kreise = new Kreise(this);
  }
  jetzt = () => 1.7e12 + this.zeit * 1000;
  figur(id) { return this.figuren.get(id) ?? null; }
  zahlen(n, art) { const k = art === 'bank' ? 'bank' : 'geld'; if (this.konto[k] < n) return false; this.konto[k] -= n; this.ausgegeben += n; return true; }
  gutschreiben() {}
  melden(t) { assert.equal(typeof t, 'string'); assert.ok(!/undefined|NaN|\{|\[object/.test(t), t); this.meldungen.push(t); }
  fahndungPlus(n) { this.fahndung += n; }
  hitzePlus() {}
  truppe() { this.trupps++; }
  razziaPlanen(ziel) { this.razzien.push(ziel); return true; }
  zurueck(h) { const f = { ...h, karte: 'stadt', x: 100, y: 100, leben: 100, besitzer: 'ich', auftrag: { typ: 'warten' }, stimmung: 60, waffe: 'keine' }; this.figuren.set(f.id, f); return f; }
  neu(mehr = {}) { const f = { id: `n${++this.nummer}`, art: 'dealer', name: `Person${this.nummer}`, karte: 'stadt', x: 100, y: 100, leben: 100, besitzer: 'ich', merkmale: [], stimmung: 65, waffe: 'keine', werte: { verkauf: 2, kampf: 2, tempo: 2, loyalitaet: 3 }, auftrag: { typ: 'verkaufen', viertel: VIERTEL[this.nummer % 8] }, ...mehr }; this.figuren.set(f.id, f); return f; }
  inKreis(k, mehr) { const f = this.neu(mehr); this.warten(2); for (let i = 4; i > k; i--) assert.equal(this.kreise.befehl('naeherHolen', { figur: f.id }).ok, true); return f; }
  verhaften(f) { this.figuren.delete(f.id); this.haft.push({ id: f.id, name: f.name, art: f.art, aussehen: 'dealer_a', werte: f.werte, merkmale: f.merkmale, erfahrung: 0, lohn: 10, kaution: 200 }); }
  warten(s, dt = 2) { for (let t = 0; t < s; t += dt) { const tag = Math.floor(this.zeit / TAG); this.zeit += dt; this.kreise.tick(dt); if (Math.floor(this.zeit / TAG) > tag) this.kreise.neuerTag(); } }
  /** Verrat ohne Würfeln, über den Spielstand. */
  kaufen(f, an = 'polizei', grund = 'angebot') { const s = this.kreise.stand(), p = s.leute.find((x) => x.id === f.id); p.leck = { an, grund, rest: 99, in: 10, buch: ++s.nummer }; s.buch.push({ nr: s.nummer, id: f.id, kreis: p.k, grund, tag: s.tag, schaden: 0, an, dauerhaft: true }); this.kreise = new Kreise(this, s); }
}

test('Kreise: höchstens vier ganz innen, Wissen wächst nach innen, Wegschieben kränkt', () => {
  const w = new Welt(1), innen = [1, 2, 3, 4].map(() => w.inKreis(1)), rand = w.neu(), zwei = w.inKreis(2);
  w.spitzel = { informanten: new Map([['q1', { name: 'Eva' }]]), undicht() {} };
  w.warten(TAG / 16);
  assert.equal(w.kreise.befehl('naeherHolen', { figur: zwei.id }).ok, false);
  const arten = (f) => new Set(w.kreise.kennt(f.id).map((x) => x.art));
  assert.deepEqual([...arten(rand)], ['viertel']);
  assert.ok(arten(zwei).has('lager') && arten(zwei).has('route') && arten(zwei).has('informant') && !arten(zwei).has('versteck'));
  assert.ok(arten(innen[0]).has('versteck') && arten(innen[0]).has('kasse'));
  const vorher = innen[0].werte.loyalitaet;
  assert.equal(w.kreise.befehl('wegschieben', { figur: innen[0].id }).ok, true);
  assert.ok(innen[0].werte.loyalitaet < vorher);
  assert.ok(arten(innen[0]).has('versteck'), 'Wissen bleibt');
});

test('Wer Lager und Routen wechselt, entwertet altes Wissen', () => {
  const w = new Welt(2), f = w.inKreis(2);
  w.warten(4);
  w.verhaften(f);
  w.warten(4);
  w.logistik.fahrplaene = [{ id: 'p9', nach: [] }];
  for (const id of LAGER) w.bauten.delete(id);
  assert.ok(!w.kreise.kennt(f.id).some((x) => x.art === 'lager' || x.art === 'route'));
});

test('Boten in Kreis 4 wissen, was sie selbst getragen haben', () => {
  const w = new Welt(2), b = KARTEN.stadt.bauplaetze.find((x) => x.id === LAGER[0]);
  const f = w.neu({ x: b.x, y: b.y, art: 'laeufer', auftrag: { typ: 'liste', i: 0, schritte: [{ handlung: 'holen', was: 'ware', ziel: { platz: LAGER[0] } }] } });
  w.warten(4);
  assert.deepEqual(w.kreise.kennt(f.id), [{ art: 'lager', bezug: LAGER[0] }]);
});

test('Undicht: nichts davon steht in öffentlichen Feldern oder im Eindruck', () => {
  const w = new Welt(3), f = w.inKreis(2);
  w.kaufen(f, 'vipern');
  assert.equal(w.kreise.undicht(f.id), true);
  for (const k of Object.keys(w.kreise)) if (k !== 'imperium') assert.ok(!/leck|angebot|vipern/.test(JSON.stringify(w.kreise[k]) ?? ''), k);
  assert.ok(!/verr|gekauft|undicht/i.test(w.kreise.eindruck(f.id)));
  assert.ok(!w.kreise.moeglich(f.id).some((m) => ['verzeihen', 'umdrehen'].includes(m.befehl)));
});

test('Verrat hat Folgen mit Hinweis auf die Mitwisser, und jeder Fall hat einen Grund', () => {
  const w = new Welt(4), f = w.inKreis(1); w.inKreis(2); w.inKreis(1);
  w.kaufen(f, 'krone');
  w.warten(TAG * 12);
  assert.ok(w.kreise.vorfaelle.length >= 3);
  assert.ok(w.kreise.vorfaelle.some((v) => v.mitwisser.includes(f.id)));
  const b = w.kreise.stand().buch;
  assert.ok(b.length && b.every((x) => ['geldnot', 'angebot', 'kraenkung', 'angst', 'gewissen', 'ehrgeiz', 'druck'].includes(x.grund)));
  assert.ok(b[0].schaden > 20);
});

test('Falle: schnappt nur beim Verräter zu, danach gesteht er', () => {
  let gefangen = 0, falsch = 0;
  for (let n = 0; n < 60; n++) {
    const w = new Welt(n), a = w.inKreis(2), b = w.inKreis(2);
    w.kaufen(a);
    for (const f of [a, b]) assert.equal(w.kreise.befehl('falleStellen', { figur: f.id, was: 'lager' }).ok, true);
    w.meldungen.length = 0;
    w.warten(TAG * 2.9);
    const treffer = w.meldungen.filter((m) => m.includes('erfunden hast'));
    if (treffer.some((m) => m.includes(b.name + '.')) && !w.kreise.stand().buch.some((x) => x.id === b.id)) falsch++;
    if (!treffer.some((m) => m.includes(a.name + '.'))) continue;
    gefangen++;
    const antwort = w.kreise.befehl('beschuldigen', { figur: a.id });
    assert.ok(antwort.text.includes('gibt es zu'));
    assert.deepEqual(w.kreise.moeglich(a.id).map((m) => m.befehl), ['verzeihen', 'umdrehen']);
    assert.equal(w.kreise.befehl(n % 2 ? 'verzeihen' : 'umdrehen', { figur: a.id }).ok, true);
    w.warten(TAG * 2);
  }
  assert.ok(gefangen > 25 && falsch === 0, `${gefangen}/${falsch}`);
});

test('Falsche Beschuldigung kostet Loyalität bei allen Nahestehenden', () => {
  const w = new Welt(6), a = w.inKreis(2), freund = w.inKreis(2), fern = w.neu();
  const l = [a, freund, fern].map((f) => f.werte.loyalitaet);
  const r = w.kreise.befehl('beschuldigen', { figur: a.id });
  assert.ok(r.text.includes('„'));
  assert.ok(a.werte.loyalitaet < l[0] - 0.5 && freund.werte.loyalitaet < l[1] && fern.werte.loyalitaet === l[2]);
});

function verhoere(k, mehr = {}, hilfe = () => {}, bei = 'polizei') {
  const zaehler = { schweigt: 0, redet: 0, uebergelaufen: 0, bleibt: 0 };
  for (let n = 0; n < 110; n++) {
    const w = new Welt(n * 31 + 7), f = w.inKreis(k, structuredClone(mehr));
    w.neu({ art: 'kaempfer' });
    if (bei === 'polizei') w.verhaften(f); else { w.kreise.festgenommen(f, bei); w.figuren.delete(f.id); }
    w.warten(2);
    hilfe(w, f);
    for (let t = 0; t < TAG * 2.5 && w.kreise.gefangen.has(f.id); t += 2) w.warten(2);
    assert.equal(w.kreise.gefangen.size, 0);
    assert.equal(w.haft.length, 0);
    const s = w.kreise.stand(), p = s.leute.find((x) => x.id === f.id);
    if (w.kreise.verlorene.length) zaehler.bleibt++;
    if (p?.leck) zaehler.uebergelaufen++;
    if (s.buch.some((b) => b.id === f.id)) zaehler.redet++; else zaehler.schweigt++;
    if (p) assert.ok(w.figuren.has(f.id));
  }
  return zaehler;
}

test('Verhör: Kreis, Loyalität, Rückgrat und Hilfe entscheiden, nichts ist sicher', (t) => {
  const rand = verhoere(4, { werte: { loyalitaet: 2.5 } }), innen = verhoere(1, { werte: { loyalitaet: 4.5 } }), bande = verhoere(2, { werte: { loyalitaet: 4 } }, undefined, 'vipern');
  const feige = verhoere(3, { merkmale: ['feige'] }), anwalt = verhoere(3, { merkmale: ['feige'] }, (w, f) => assert.equal(w.kreise.befehl('anwalt', { figur: f.id }).ok, true));
  t.diagnostic(`von 110: Rand ${JSON.stringify(rand)}, Innen ${JSON.stringify(innen)}, Vertraute bei Bande ${JSON.stringify(bande)}, feige ${JSON.stringify(feige)}, feige mit Anwalt ${JSON.stringify(anwalt)}`);
  assert.ok(innen.redet > 0 && innen.redet < rand.redet / 2);
  assert.ok(rand.uebergelaufen > 3 && innen.bleibt > 3);
  assert.ok(anwalt.redet < feige.redet * 0.85);
});

test('Freikaufen, befreien, Familie: Folgen für alle', () => {
  const w = new Welt(9), f = w.inKreis(2), g = w.neu();
  w.kreise.festgenommen(f, 'krone'); w.figuren.delete(f.id);
  assert.equal(w.kreise.befehl('anwalt', { figur: f.id }).ok, false);
  assert.equal(w.kreise.befehl('befreien', { figur: f.id }).ok, false);
  assert.equal(w.kreise.befehl('freikaufen', { figur: f.id }).ok, true);
  assert.ok(w.figuren.has(f.id) && !w.kreise.gefangen.size);
  const ohne = new Welt(9), h = ohne.neu();
  ohne.kreise = new Kreise(ohne, { verlorene: [{ id: 'x', name: 'Rosa', preis: 900, bis: 0 }] });
  const vorher = h.werte.loyalitaet;
  ohne.warten(TAG + 2);
  assert.ok(h.werte.loyalitaet < vorher);
  w.kreise = new Kreise(w, { verlorene: [{ id: 'x', name: 'Rosa', preis: 900, bis: 5 }] });
  const l = g.werte.loyalitaet;
  assert.equal(w.kreise.befehl('familieVersorgen', { figur: 'x' }).ok, true);
  assert.ok(g.werte.loyalitaet > l && !w.kreise.verlorene.length);
  // Kaution zahlt das Imperium: Person ist wieder da, Eintrag weg.
  w.warten(4); w.verhaften(g); w.warten(4);
  assert.ok(w.kreise.gefangen.has(g.id));
  assert.equal(w.kreise.befehl('freikaufen', { figur: g.id }), null);
  w.zurueck(w.haft.pop()); w.warten(4);
  assert.ok(!w.kreise.gefangen.has(g.id));
});

test('Doppelagent füttert den Spitzel mit Falschem', () => {
  let falsch = 0, alle = 0;
  for (let n = 0; n < 40; n++) {
    const w = new Welt(n, true), f = w.inKreis(2);
    w.kaufen(f, 'krone');
    w.warten(TAG * 8);
    for (const e of w.spitzel.stand().wissen) { alle++; falsch += !e.e; }
  }
  assert.ok(alle > 20 && falsch === alle, `${falsch}/${alle}`);
});

test('Speichern und Laden, Unsinn, leeres Imperium', () => {
  const w = new Welt(12);
  for (let i = 0; i < 40; i++) w.neu();
  w.inKreis(1); w.inKreis(2); const f = w.inKreis(2), g = w.inKreis(3);
  w.kaufen(f); w.verhaften(g);
  w.kreise.befehl('falleStellen', { figur: f.id, was: 'geld' });
  w.warten(TAG * 2);
  const roh = JSON.stringify(w.kreise.stand());
  assert.ok(roh.length < 12000, `${roh.length}`);
  const ohne = (t) => { const s = JSON.parse(t); delete s.nummer; return s; };
  const kopie = new Kreise(w, JSON.parse(roh));
  assert.deepEqual(ohne(JSON.stringify(kopie.stand())), ohne(roh));
  const muell = [null, 5, 'x', [], { leute: 4 }, { leute: [null, { id: 'a', k: 'z', w: [[1, 2], ['__proto__', 'x']], leck: { an: 5 }, m: [5], g: 'x' }], gefangen: [{ id: 'a', bei: 'polizei', bis: 'x', e: { id: 5 } }, { id: 'b' }], fallen: [{ figur: 'a', was: 'toString', viertel: 'hafen' }], folgen: [{ art: 'constructor', an: 'x' }], verlorene: [1], vorfaelle: [{}], buch: [{ grund: 'x' }], tag: NaN }];
  for (const m of muell) { const x = new Welt(1); x.kreise = new Kreise(x, m); x.warten(TAG * 2); JSON.stringify(x.kreise.stand()); }
  for (const t of ['naeherHolen', 'wegschieben', 'falleStellen', 'beschuldigen', 'verzeihen', 'umdrehen', 'anwalt', 'freikaufen', 'befreien', 'familieVersorgen']) for (const d of [...muell, { figur: '__proto__' }, { figur: 'ich' }]) assert.equal(w.kreise.befehl(t, d).ok, false);
  assert.equal(w.kreise.befehl('laufen', {}), null);
  for (const id of [null, '__proto__', 'polizei', 'ich', f.id]) assert.ok(Array.isArray(w.kreise.moeglich(id)));
  w.kreise.ereignis('tat', null); w.kreise.festgenommen(null); w.kreise.festgenommen('nix');
  const leer = new Kreise({});
  for (let i = 0; i < 600; i++) leer.tick(1);
  leer.neuerTag(); leer.stand();
});

test('Mitwisser einer Tat: verratbar, bleibt nach dem Laden, Loyalität zählt doppelt', () => {
  const w = new Welt(5), f = w.neu({ mitwisser: true });
  w.warten(TAG / 16);
  assert.ok(w.kreise.kennt(f.id).some((x) => x.art === 'tat'));
  delete f.mitwisser;
  w.kreise = new Kreise(w, JSON.parse(JSON.stringify(w.kreise.stand())));
  assert.ok(w.kreise.kennt(f.id).some((x) => x.art === 'tat'));
  w.kaufen(f);
  w.warten(TAG * 6);
  assert.ok(w.fahndung >= 22 && w.meldungen.some((m) => m.includes('gräbt')));
  const redet = (loyalitaet, mitwisser) => verhoere(4, { werte: { loyalitaet }, mitwisser }).redet;
  assert.ok(redet(1.2, true) > redet(1.2, false) && redet(5, true) < redet(5, false));
});

test('Bande: nur wer zusammen arbeitet, dann Freunde, Rivalen und Folgen', () => {
  const w = new Welt(21), leute = Array.from({ length: 24 }, (_, i) => w.neu({ auftrag: { typ: 'verkaufen', viertel: ['markt', 'villen', 'strand'][Math.floor(i / 8)] } })), fern = w.neu({ auftrag: { typ: 'verkaufen', viertel: 'hafen' } });
  w.warten(TAG * 6);
  const paare = leute.slice(1).map((f, i) => [leute[i], f]), arten = paare.map(([a, b]) => w.kreise.verhaeltnis(a.id, b.id));
  assert.ok(arten.some((x) => x === 'freunde' || x === 'paar'), `${arten}`);
  assert.equal(w.kreise.bande(fern.id, leute[0].id), 0);
  const [a, b] = paare[arten.findIndex((x) => x === 'freunde' || x === 'paar')];
  assert.equal(w.kreise.bande(a.id, b.id), w.kreise.bande(b.id, a.id));
  assert.ok(w.kreise.zusammenarbeit(a.id, b.id) > 1.04 && /arbeitet gern|zusammen|aus dem Weg/.test(w.kreise.bandeSatz(a.id)));
  const vorher = b.stimmung;
  w.figuren.delete(a.id);
  w.warten(2);
  assert.ok(b.stimmung < vorher - 5);
  assert.equal(w.kreise.erinnerungFuer({ art: 'entlassen', nachTagen: 3 }), null);
  w.warten(TAG * 3);
  const e = w.kreise.erinnerungFuer({ art: 'entlassen', nachTagen: 3 });
  assert.equal(e.person, a.name);
  assert.equal(w.kreise.erinnerungNutzen(e.id), true);
  assert.equal(w.kreise.erinnerungFuer({ art: 'entlassen', nachTagen: 3 }), null);
});

test('Bande: Anteile über viele Paare', () => {
  const n = { freunde: 0, paar: 0, rivalen: 0, null: 0 }, leute = Array.from({ length: 8 }, (_, i) => ({ id: `n${i}`, leben: 100, art: 'dealer', auftrag: { typ: 'verkaufen', viertel: 'markt' } }));
  for (let g = 0; g < 100; g++) {
    const l = new Leumund({}, g * 7919 + 3);
    for (let d = 0; d < 6; d++) { for (let i = 0; i < 24; i++) l.zusammenSein(leute); l.neuerTag(() => true); }
    for (let i = 1; i < 8; i++) n[l.verhaeltnis(`n${i - 1}`, `n${i}`)]++;
  }
  assert.ok(n.freunde > 100 && n.paar > 10 && n.rivalen > 50 && n.null > 250, JSON.stringify(n));
});

test('Name: Taten prägen ihn, beides zugleich ist schwer, Gerede passt dazu', () => {
  const k = new Welt(1).kreise, frisch = new Welt(2).kreise, n = (x, l, art) => { for (let i = 0; i < l; i++) x.leumundPlus(art); }, neu = k.wirkung;
  n(k, 40, 'drohen');
  assert.ok(k.leumund.furcht > 60 && k.wirkung.eintreiben > neu.eintreiben + 0.15 && k.wirkung.zeugen > neu.zeugen);
  const vorher = k.leumund.fairness;
  n(k, 10, 'hilfe'); n(frisch, 10, 'hilfe');
  assert.ok(frisch.leumund.fairness - 30 > k.leumund.fairness - vorher);
  n(k, 5, 'gebrochen');
  assert.ok(k.leumund.wort < 15 && k.wirkung.preis > neu.preis);
  assert.notEqual(k.gerede(), frisch.gerede());
  assert.ok(Object.values(k.wirkung).every((x) => x > 0.75 && x < 1.55));
  k.leumundPlus('__proto__'); k.leumundPlus('drohen', NaN);
  assert.equal(typeof gerede(null), 'string'); assert.equal(typeof gerede({ furcht: 'x', wort: -5 }), 'string');
});

test('Gedächtnis: höchstens 40, Wichtiges bleibt, Texte sind vollständig', () => {
  const k = new Welt(1).kreise;
  k.erinnern('umgekommen', { figur: 'n900', name: 'Toni' });
  for (let i = 0; i < 90; i++) { k.erinnern('zeuge', { figur: `z${i}`, name: `Z${i}`, viertel: 'hafen' }); if (i % 10 === 0) k.neuerTag(); }
  assert.equal(k.stand().name.momente.length, 40);
  const t = k.erinnerungFuer({ art: 'umgekommen', nachTagen: 3 });
  assert.ok(t.damals.includes('Toni') && t.person.length > 1);
  for (const art of ['zeuge', 'entlassen', 'betrogen', 'geholfen', 'verraten', 'brand', 'versprechen']) { k.erinnern(art, { figur: `q${art}`, name: 'Eva', viertel: 'markt' }); const e = k.erinnerungFuer({ art, nachTagen: 0 }); assert.ok(e.damals.startsWith('als ') && !/undefined/.test(e.damals)); }
  assert.equal(k.erinnern('toString', {}), false);
  assert.equal(k.erinnerungFuer({ art: 'gibtsnicht' }), null);
  assert.equal(k.erinnern('zeuge', null), true);
});

test('Im echten Imperium: Verrat, Verhör über das Laden hinweg, Erinnerung', () => {
  let ms = 1.7e12;
  const leute = ['n1', 'n2', 'n3'].map((id) => ({ id, name: `Person ${id}`, art: 'laeufer', lohn: 25, werte: { verkauf: 2, kampf: 2, tempo: 2, loyalitaet: 3 }, merkmale: [], stimmung: 65, auftrag: { typ: 'warten' } }));
  const neu = (stand, saat) => new Imperium({ name: 'Anna', zufall: wuerfeln(saat), jetzt: () => ms, stand: JSON.parse(JSON.stringify(stand)) });
  const lauf = (i, sekunden) => { for (let t = 0; t < sekunden; t += 0.1) { ms += 100; i.tick(0.1); for (const f of i.listen.eigene) f.stimmung = 65; } };
  let i = neu({ version: 1, nummer: 100, versteck: 2, leute, konto: { geld: 1e5, bank: 1e5, tag: 3 }, kapitel: 2 }, 1);
  lauf(i, 3);
  for (let n = 0; n < 3; n++) assert.equal(i.befehl('naeherHolen', { figur: 'n1' }).ok, true);
  i.kreise.erinnern('zeuge', { figur: 'p7', name: 'Ute', viertel: 'hafen' });
  i.festnehmen('n2', 'Test');
  lauf(i, 3);
  assert.ok(i.kreise.gefangen.get('n2').bis - i.zeit > TAG * 0.9 && i.moeglich('polizei').some((m) => m.befehl === 'anwalt'));
  const s = i.stand();
  s.kreise.leute.find((x) => x.id === 'n1').leck = { an: 'polizei', grund: 'angebot', rest: 99, in: 5, buch: 1 };
  i = neu(s, 2);
  assert.ok(i.kreise.undicht('n1') && i.kreise.gefangen.has('n2'));
  const tag = i.konto.tag;
  lauf(i, TAG * 2.1);
  assert.equal(i.konto.tag, tag + 2);
  assert.ok(!i.kreise.gefangen.has('n2') && !i.haft.some((h) => h.id === 'n2'));
  assert.ok(i.razzia || i.kreise.vorfaelle.length || i.konto.fahndung > 5, 'Verrat hat Folgen');
  assert.equal(i.kreise.erinnerungFuer({ art: 'zeuge', nachTagen: 2 }).person, 'Ute');
});

// --- Balance ---

const TREUE = { 4: 2.6, 3: 3.2, 2: 3.9, 1: 4.4 }, ANZAHL = { 4: 6, 3: 5, 2: 4, 1: 3 };
function zehnTage(saat, verhaftungen) {
  const w = new Welt(saat), wo = new Map(), welt = wuerfeln(saat * 77 + 5);
  for (const k of [1, 2, 3, 4]) for (let i = 0; i < ANZAHL[k]; i++) wo.set(w.inKreis(k, { werte: { verkauf: 2, kampf: 2, tempo: 2, loyalitaet: Math.min(5, TREUE[k] + welt() * 0.8 - 0.4) }, merkmale: welt() < 0.6 ? [['gierig', 'treu', 'feige', 'mutig', 'verraeter'][Math.floor(welt() * 5)]] : [], stimmung: 50 + welt() * 30 }).id, k);
  for (let t = 0; t < 10; t++) { if (verhaftungen && t % 4 === 1) { const l = [...w.figuren.values()]; w.verhaften(l[Math.floor(welt() * l.length)]); } w.warten(TAG, TAG / 60); }
  w.warten(TAG * 2, TAG / 60);
  return w.kreise.stand().buch.filter((b) => b.tag < 10);
}

test('Balance: Verrat je Kreis in zehn Tagen', (t) => {
  const runden = 90;
  for (const verhaftungen of [false, true]) {
    const n = { 1: 0, 2: 0, 3: 0, 4: 0 }, schaden = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (let s = 1; s <= runden; s++) for (const b of zehnTage(s, verhaftungen)) { n[b.kreis]++; schaden[b.kreis] += b.schaden; }
    const je = (k) => n[k] / runden / ANZAHL[k], d = (k) => schaden[k] / Math.max(1, n[k]);
    t.diagnostic(`${verhaftungen ? 'mit 3 Verhaftungen' : 'ohne Verhaftung'}: ${[4, 3, 2, 1].map((k) => `Kreis ${k}: ${(je(k) * 100).toFixed(1)} % je Person, Schaden ${d(k).toFixed(1)}`).join('; ')}; zusammen ${(Object.values(n).reduce((a, b) => a + b) / runden).toFixed(2)} Fälle`);
    if (verhaftungen) continue;
    assert.ok(je(4) > je(3) && je(3) > je(2) * 1.4 && je(2) > je(1) && n[1] > 0);
    assert.ok(d(4) < d(3) && d(3) < d(2) && d(2) < d(1));
  }
});

/** Ein vorsichtiger Spieler: zählt Mitwisser, hört auf Warnungen, stellt Fallen. Ein hitziger beschuldigt einfach. */
function suchen(saat, art) {
  const w = new Welt(saat), welt = wuerfeln(saat * 13 + 1), leute = [];
  for (const k of [1, 2, 3, 4]) for (let i = 0; i < ANZAHL[k]; i++) leute.push(w.inKreis(k, { werte: { verkauf: 2, kampf: 2, tempo: 2, loyalitaet: TREUE[k] } }));
  const kreisDesTaeters = welt() < 0.5 ? 2 : welt() < 0.6 ? 1 : 3, taeter = leute.filter((f) => w.kreise.kreis(f.id) === kreisDesTaeters)[1];
  w.warten(10);
  w.kaufen(taeter, welt() < 0.5 ? 'polizei' : 'vipern');
  const punkte = new Map(leute.map((f) => [f.id, 0])), geprueft = new Map();
  let gesehen = 0, falsch = 0;
  for (let tag = 1; tag <= 12; tag++) {
    w.warten(TAG, TAG / 60);
    for (const v of w.kreise.vorfaelle) if (Number(v.id.slice(1)) > gesehen) { gesehen = Number(v.id.slice(1)); for (const id of v.mitwisser) if (punkte.has(id)) punkte.set(id, punkte.get(id) + 1 / v.mitwisser.length); }
    for (const m of w.meldungen.splice(0)) for (const f of leute) {
      if (m.includes('erfunden hast') && m.endsWith(`${f.name}.`)) { w.kreise.befehl('beschuldigen', { figur: f.id }); if (f === taeter) return { tag, falsch }; }
      if (m.includes('komisches Gefühl') && m.includes(`Bei ${f.name} `)) punkte.set(f.id, punkte.get(f.id) + 0.6);
    }
    const rang = leute.filter((f) => punkte.get(f.id) > 0 && w.figuren.has(f.id)).sort((a, b) => punkte.get(b.id) / (1 + (geprueft.get(b.id) ?? 0)) - punkte.get(a.id) / (1 + (geprueft.get(a.id) ?? 0)));
    if (art === 'vorsichtig') for (const f of rang) { if (w.kreise.befehl('falleStellen', { figur: f.id, was: 'lager' }).ok) geprueft.set(f.id, (geprueft.get(f.id) ?? 0) + 1); }
    else if (tag % 2 === 0 && rang[0]) { const r = w.kreise.befehl('beschuldigen', { figur: rang[0].id }); geprueft.set(rang[0].id, (geprueft.get(rang[0].id) ?? 0) + 3); if (r.text.includes('gibt es zu') && rang[0] === taeter) return { tag, falsch }; falsch++; }
  }
  return { tag: null, falsch };
}

test('Balance: Wer Fallen stellt, findet das Leck meist, wer rät, richtet Schaden an', (t) => {
  const quote = {};
  for (const art of ['vorsichtig', 'hitzig']) {
    const l = Array.from({ length: 100 }, (_, i) => suchen(i + 1, art)), da = l.filter((x) => x.tag);
    quote[art] = da.length / l.length;
    t.diagnostic(`${art}: ${(quote[art] * 100).toFixed(0)} % gefunden in 12 Tagen, ${(da.filter((x) => x.tag <= 5).length / l.length * 100).toFixed(0)} % in 5 Tagen, im Schnitt nach ${(da.reduce((s, x) => s + x.tag, 0) / da.length).toFixed(1)} Tagen, ${(l.reduce((s, x) => s + x.falsch, 0) / l.length).toFixed(1)} erfolglose Beschuldigungen`);
  }
  assert.ok(quote.vorsichtig > 0.55 && quote.vorsichtig < 0.95 && quote.vorsichtig > quote.hitzig);
  assert.ok(Object.values(GEWICHT).every((x) => x > 0));
});
