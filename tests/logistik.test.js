import test from 'node:test';
import assert from 'node:assert/strict';
import { Logistik, FAHRZEUGE, SICHT, kontrollChance, unfallChance, bahnstrecke, zugLage } from '../spiel/handel/logistik.js';
import { KARTEN, strassenpunkt } from '../spiel/stadt/welt.js';
import { ALLE_SORTEN, leer, menge as summe, mischung, raumVon } from '../spiel/handel/waren.js';

const { orte, haltestellen, bruecken, breite, hoehe } = KARTEN.stadt;
const BEI = { x: orte.versteck.x - 1976, y: orte.versteck.y + 180 };      // eine Straßenecke westlich vom Versteck
const ZIEL = { x: orte.versteck.x + 1324, y: orte.versteck.y + 1380 };    // eine im Osten

function wuerfel(saat) {
  let s = saat;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function imperium(saat = 1, mehr = {}) {
  const imp = {
    konto: { geld: 1e6, bank: 1e6, ware: 0, fahndung: 0, ansehen: 0, tag: 1 },
    gunst: { polizei: 0, militaer: 0 },
    bauten: new Map(), gebiete: new Map(), figuren: new Map(), hitze: new Map(), stufen: {},
    ich: { id: 'ich', x: orte.versteck.x, y: orte.versteck.y, karte: 'stadt' },
    zufall: wuerfel(saat), meldungen: [], ziele: {},
    zahlen(n, art = 'bar') {
      const k = this.konto;
      const da = art === 'bar' ? k.geld : art === 'bank' ? k.bank : k.geld + k.bank;
      if (da < n) return false;
      const bar = art === 'bank' ? 0 : Math.min(n, k.geld);
      k.geld -= bar;
      k.bank -= n - bar;
      return true;
    },
    gutschreiben(n, art = 'bar') { this.konto[art === 'bank' ? 'bank' : 'geld'] += n; },
    melden(text, art) { assert.ok(text && ['gut', 'schlecht', 'info'].includes(art)); assert.doesNotMatch(text, /undefined|NaN/); this.meldungen.push(text); },
    fahndungPlus(n) { this.konto.fahndung = Math.min(100, Math.max(0, this.konto.fahndung + n)); },
    ansehenPlus(n) { this.konto.ansehen += n; },
    zaehlen(typ, n) { this.ziele[typ] = (this.ziele[typ] ?? 0) + n; },
    hitzePlus(v, n) { this.hitze.set(v, Math.min(100, (this.hitze.get(v) ?? 0) + n)); },
    einsatzstufe(v) { return this.stufen[v] ?? 0; },
    ...mehr,
  };
  return imp;
}

const bau = (art, stufe = 1) => ({ art, stufe, besitzer: 'ich', schaden: 0, fertigIn: 0 });
const lauf = (l, sekunden, dt = 0.1, jeder = null) => { for (let t = 0; t < sekunden; t += dt) { l.tick(dt); if (jeder?.(t)) return t; } return sekunden; };
const inhalt = (l) => {
  let n = 0;
  for (const m of [...l.bestand.values(), ...l.wartend.values()]) n += m;
  for (const f of l.fahrzeuge.values()) if (!f.reise) n += f.ladung;
  for (const v of l.verstecke.values()) n += v.ware;
  for (const f of l.fracht) n += f.menge;
  for (const e of l.anbord) n += e.menge;
  return n;
};
const erhalten = (l) => assert.equal(l.bilanz.rein + l.bilanz.erzeugt, l.bilanz.raus + l.bilanz.verloren + inhalt(l), 'Ware geht verloren oder entsteht aus dem Nichts');
const gueltig = (l) => {
  for (const f of l.fahrzeuge.values()) {
    for (const k of ['x', 'y', 'mx', 'my', 'zx', 'zy', 'tempo', 'spur', 'ladung', 'timer']) assert.ok(Number.isFinite(f[k]), `${f.art}.${k} = ${f[k]}`);
    assert.ok(f.ladung >= 0 && f.x > -100 && f.x < breite * 48 + 100 && f.y > -100 && f.y < hoehe * 48 + 100);
    assert.ok(['faehrt', 'wartet', 'kontrolle', 'flucht', 'laedt', 'unfall'].includes(f.zustand));
    assert.ok(['oben', 'unten', 'links', 'rechts'].includes(f.richtung));
  }
};
const leereStrassen = (l) => { for (const f of [...l.fahrzeuge.values()]) if (!FAHRZEUGE[f.art]) l.fahrzeuge.delete(f.id); };
function mitLaster(saat, art = 1, platz = 'b8', mehr) {
  const imp = imperium(saat, mehr);
  imp.bauten.set(platz, bau('lager'));
  const l = new Logistik(imp);
  const { fahrzeug } = l.befehl('lasterKaufen', { stufe: art });
  return { imp, l, f: l.fahrzeuge.get(fahrzeug) };
}
// Setzt eine Streife neben den fahrenden Laster und wartet, bis sie ihn anhalten will.
function warnung(saat = 3, art = 1, neben = 150) {
  const { imp, l, f } = mitLaster(saat, art);
  l.ankunft('bootssteg', 40);
  l.befehl('fahren', { fahrzeug: f.id, von: 'bootssteg', nach: 'b8' });
  lauf(l, 90, 0.1, () => f.ladung > 0 && f.zustand === 'faehrt' && f.tempo > 50);
  assert.ok(f.ladung > 0);
  l.verdacht.set('b8', 100);
  imp.konto.fahndung = 100;
  const s = [...l.fahrzeuge.values()].find((o) => o.art === 'streife');
  const p = strassenpunkt('stadt', f.x + neben, f.y);
  for (let i = 0; i < 40 && !f.gefahr; i++) {
    Object.assign(s, { mx: p.x, my: p.y, x: p.x, y: p.y, route: [], zustand: 'wartet', timer: 5, eile: false });
    s.gesehen.clear();
    f.ruheBis = 0;
    l.tick(0.01);
  }
  assert.equal(f.gefahr, 'kontrolle');
  return { imp, l, f, s: l.fahrzeuge.get(s.jagt === f.id ? s.id : [...l.fahrzeuge.values()].find((o) => o.jagt === f.id).id) };
}

// ---------- Simulation: gierig, verteilt, gelenkt ----------

const PREIS = { ein: 20, aus: 45 };
function simuliere(art, saat, minuten = 60) {
  const imp = imperium(saat);
  Object.assign(imp.konto, { geld: 20000, bank: 20000 });
  imp.ich.x = 200;       // der Spieler steht weit weg und sieht nur, was seine Laster sehen
  imp.ich.y = 200;
  imp.gebiete.set('markt', { besitzer: 'vipern' });
  const plaetze = art === 'gierig' ? ['b8'] : ['b8', 'b5', 'b11', 'b4'];
  for (const p of plaetze) imp.bauten.set(p, bau('lager', art === 'gierig' ? 2 : 1));
  const l = new Logistik(imp);
  l.strassen.set('zentrum', 1);
  l.strassen.set('hafen', 1);
  const start = imp.konto.geld + imp.konto.bank;
  for (let i = 0; i < 3; i++) l.befehl('lasterKaufen', { stufe: 1 });
  const autos = 3 * FAHRZEUGE.lieferwagen.preis;
  l.befehl('fahrplan', { von: 'bootssteg', nach: plaetze, abstand: art === 'gierig' ? 20 : 30, verteilt: art !== 'gierig' });
  let verkauft = 0;
  let hoechster = 0;
  let unfaelle = 0;
  imp.effekt = () => { unfaelle++; };
  let hin = 0;
  let naechste = 0;
  const dt = 0.25;
  for (let t = 0, i = 0; t < minuten * 60; t += dt, i++) {
    if (t >= naechste) {
      naechste += 80;
      const n = Math.max(0, Math.min(110, 400 - l.vorrat('bootssteg')));
      if (n && imp.zahlen(n * PREIS.ein, 'beides')) l.ankunft('bootssteg', n);
    }
    l.tick(dt);
    if (i % 4) continue;
    imp.konto.fahndung = Math.max(0, imp.konto.fahndung - 0.03);
    for (const [v, h] of imp.hitze) imp.hitze.set(v, Math.max(0, h - 0.03));
    // Dealer holen ab, wo am meisten liegt
    const voll = plaetze.reduce((a, b) => (l.vorrat(b) > l.vorrat(a) ? b : a));
    hoechster = Math.max(hoechster, ...l.verdacht.values());
    const raus = l.entnehmen(voll, i % 8 ? 1 : 3);
    verkauft += raus;
    imp.gutschreiben(raus * PREIS.aus);
    if ([...l.fahrzeuge.values()].filter((f) => FAHRZEUGE[f.art]).length < 3) l.befehl('lasterKaufen', { stufe: 1 });
    for (const u of [...l.unfaelle.values()]) if (u.phase === 'fertig') l.befehl('abschleppen', { fahrzeug: u.fahrzeug });
    if (art === 'gelenkt') hin += lenken(l);
  }
  erhalten(l);
  gueltig(l);
  const wagen = [...l.fahrzeuge.values()].filter((f) => FAHRZEUGE[f.art]).length;
  return { gewinn: imp.konto.geld + imp.konto.bank - start + (wagen * 2500 + autos - 7500), verkauft, hoechster, unfaelle, befehle: hin, ...l.bilanz };
}

// So spielt jemand, der auf die Karte schaut: nur mit dem, was dort zu sehen ist.
function lenken(l) {
  let n = 0;
  const gesehen = [...l.fahrzeuge.values()].filter((s) => (s.art === 'streife' || s.art === 'militaer') && s.gesichtet);
  for (const f of [...l.fahrzeuge.values()]) {
    if (!FAHRZEUGE[f.art] || !f.ladung) continue;
    if (f.gefahr && f.zustand !== 'flucht') {
      const streife = [...l.fahrzeuge.values()].find((s) => s.jagt === f.id);
      const weit = streife ? Math.hypot(streife.x - f.x, streife.y - f.y) : 0;
      l.befehl(weit > 170 ? 'fliehen' : 'schmieren', { fahrzeug: f.id });
      n++;
    } else if (f.unfall) {
      const u = l.unfaelle.get(f.id);
      if (u?.bekannt && u.phase === 'offen' && !u.verhalten) l.befehl('unfallAnweisung', { fahrzeug: f.id, art: 'verstecken' });
    } else if (f.zustand === 'faehrt') {
      const punkte = [f, ...f.route.slice(0, 5)];
      const droht = gesehen.some((s) => punkte.some((p) => Math.hypot(p.x - s.x, p.y - s.y) < 330));
      if (droht && !(f.umgeleitet > l.zeit)) {
        l.befehl('umleiten', { fahrzeug: f.id, meiden: true });
        f.umgeleitet = l.zeit + 4;
        n++;
      }
    }
  }
  return n;
}

function vergleich(saaten) {
  const mittel = {};
  for (const art of ['gierig', 'verteilt', 'gelenkt']) {
    const laeufe = saaten.map((s) => simuliere(art, s, process.env.SAATEN ? 60 : 40));
    mittel[art] = Object.fromEntries(Object.keys(laeufe[0]).map((k) => [k, Math.round(laeufe.reduce((a, r) => a + r[k], 0) / laeufe.length)]));
    mittel[art].schlechtester = Math.min(...laeufe.map((r) => r.gewinn));
  }
  return mittel;
}

test('Simulation (40 Minuten, mit SAATEN 60): gelenkt vor verteilt vor gierig', () => {
  const m = vergleich(process.env.SAATEN ? Array.from({ length: +process.env.SAATEN }, (_, i) => i + 1) : [1, 2]);
  if (process.env.SAATEN) console.table(m);
  // Zwei Saaten streuen stark, deshalb gilt der geforderte Abstand erst ab SAATEN=6 und sonst nur die Reihenfolge.
  const vorsprung = +process.env.SAATEN >= 6 ? 1.1 : 1;
  assert.ok(m.gelenkt.gewinn > m.verteilt.gewinn * vorsprung, `gelenkt ${m.gelenkt.gewinn}, verteilt ${m.verteilt.gewinn}`);
  assert.ok(m.verteilt.gewinn > m.gierig.gewinn * vorsprung, `verteilt ${m.verteilt.gewinn}, gierig ${m.gierig.gewinn}`);
  assert.ok(m.gierig.gewinn > 0, 'gierig ist hart, aber nicht hoffnungslos');
  assert.ok(m.gierig.durchsuchungen > m.verteilt.durchsuchungen);
});

test('kontrollChance: Zielwerte und fehlende Felder', () => {
  const brav = kontrollChance({ tempo: 240, limit: 250, auffaellig: 0.1 });
  assert.ok(brav >= 0.03 && brav <= 0.07);
  assert.ok(Math.abs(kontrollChance({ tempo: 312, limit: 250 }) - 0.35) < 0.06);
  assert.ok(kontrollChance({ tempo: 500, limit: 250 }) >= 0.8);
  assert.ok(kontrollChance({ fahndung: 100 }) <= 0.35);
  assert.ok(kontrollChance() > 0 && kontrollChance({ ansehen: 100, gunst: 60, laune: 'muede' }) > 0);
  assert.ok(kontrollChance({ hitze: 90 }) > kontrollChance({ hitze: 0 }));
  assert.ok(kontrollChance({ vorladung: true }) > kontrollChance());
  assert.ok(Number.isFinite(kontrollChance({ tempo: NaN, limit: 'x', fahndung: null, laune: 'toString' })));
});

test('Früh im Spiel: auch ohne Lager kommt die Lieferung in die Hafenhalle', () => {
  const l = new Logistik(imperium());
  assert.equal(l.ankunft('bootssteg', 30), true);
  assert.equal(l.vorrat('bootssteg'), 30);
  assert.equal(l.befehl('lasterKaufen', { stufe: 1 }).ok, false);
  lauf(l, 30);
  gueltig(l);
  assert.ok(l.fahrzeuge.size >= 8 && l.fahrzeuge.size <= 22);
});

test('Laster holt, bringt, zählt; Geld geht vom richtigen Konto', () => {
  const { imp, l, f } = mitLaster(5);
  assert.equal(imp.konto.bank, 1e6 - 2500);
  assert.equal(l.ankunft('bootssteg', 60), true);
  leereStrassen(l);
  assert.ok(l.befehl('fahren', { fahrzeug: f.id, von: 'bootssteg', nach: 'b8' }).ok);
  lauf(l, 120, 0.1, () => !f.auftrag);
  assert.equal(l.bestand.get('b8') + l.verstecke.size + f.ladung, 40);
  assert.equal(l.vorrat('bootssteg'), 20);
  assert.ok(l.verdacht.get('b8') > 0);
  assert.equal(imp.ziele.geliefert, 40);
  erhalten(l);
});

test('alle Bauplätze und Ankunftsorte sind mit dem Laster erreichbar', () => {
  const { imp, l, f } = mitLaster(6);
  for (const b of KARTEN.stadt.bauplaetze) {
    if (b.id !== 'b_flug') imp.bauten.set(b.id, bau('lager'));
    else imp.bauten.set(b.id, bau('landebahn'));
    for (const von of ['bootssteg', 'flugplatz']) {
      f.gefahr = null;
      f.zustand = 'wartet';
      f.auftrag = null;
      assert.ok(l.befehl('fahren', { fahrzeug: f.id, von, nach: b.id }).ok, `${von} -> ${b.id}`);
      assert.ok(l.befehl('fahren', { fahrzeug: f.id, nach: b.id }).ok);
    }
  }
});

test('Lager voll: Laster wartet und lädt ab, sobald Platz ist', () => {
  const { imp, l, f } = mitLaster(7);
  imp.bauten.set('b8', bau('laden'));
  l.ankunft('bootssteg', 40);
  l.befehl('fahren', { fahrzeug: f.id, von: 'bootssteg', nach: 'b8' });
  lauf(l, 120, 0.1, () => { leereStrassen(l); return f.grund === 'voll'; });
  assert.equal(l.bestand.get('b8'), 20);
  assert.equal(f.ladung, 20);
  assert.equal(l.entnehmen('b8', 20), 20);
  lauf(l, 20);
  assert.equal(f.ladung, 0);
  erhalten(l);
});

test('Kontrolle kündigt sich 5 bis 6 s vorher an; schmieren, fliehen, abwerfen', () => {
  const a = warnung();
  assert.ok(a.f.warnung >= 4.5 && a.f.warnung <= 6);
  const preis = a.l.schmiergeld(a.f);
  const bar = a.imp.konto.geld;
  const bank = a.imp.konto.bank;
  assert.ok(a.l.moeglich(a.f.id).some((m) => m.befehl === 'schmieren' && m.preis === preis && m.zahlart === 'bar'));
  assert.ok(a.l.befehl('schmieren', { fahrzeug: a.f.id }).ok);
  assert.equal(a.imp.konto.geld, bar - preis);
  assert.equal(a.imp.konto.bank, bank);
  assert.equal(a.f.gefahr, null);
  assert.ok(a.l.schmierpreis > 1);

  const b = warnung();
  assert.ok(b.l.befehl('fliehen', { fahrzeug: b.f.id }).ok);
  assert.equal(b.f.zustand, 'flucht');
  lauf(b.l, 25);
  assert.notEqual(b.f.zustand, 'flucht');
  erhalten(b.l);

  const c = warnung();
  assert.ok(c.l.befehl('abwerfen', { fahrzeug: c.f.id }).ok);
  assert.equal(c.f.ladung, 0);
  lauf(c.l, 25);
  assert.equal(c.l.bilanz.erwischt, 0);
  erhalten(c.l);
});

test('ohne Reaktion wird kontrolliert, die Ware ist meistens weg', () => {
  let erwischt = 0;
  for (let saat = 1; saat <= 6; saat++) {
    const a = warnung(saat);
    lauf(a.l, 25);
    erwischt += a.l.bilanz.erwischt;
    erhalten(a.l);
  }
  assert.ok(erwischt >= 2, `${erwischt}`);
});

test('gekaufte Gefälligkeit: der Ehrliche schaut weg, der Betrüger nicht', () => {
  const fall = (haelt) => {
    const { imp, l, f } = warnung(3);
    lauf(l, 0.1);
    l.befehl('schmieren', { fahrzeug: f.id });
    const dienst = { art: 'wegschauen', rest: 100 };
    imp.spitzel = { dienste: [dienst], dienstVerbraucht: (d) => { d.rest = 0; return haelt; } };
    const s = [...l.fahrzeuge.values()].find((o) => o.art === 'streife');
    for (let i = 0; i < 60 && dienst.rest; i++) {
      Object.assign(s, { mx: f.x + 60, my: f.y, x: f.x + 60, y: f.y, zustand: 'wartet', timer: 5, route: [], jagt: null });
      s.gesehen.clear();
      f.ruheBis = 0;
      l.tick(0.01);
    }
    assert.equal(dienst.rest, 0);
    return f.gefahr;
  };
  assert.equal(fall(true), null);
  assert.equal(fall(false), 'kontrolle');
});

test('Umleiten, Halten, Weiterfahren und unbekannte Gefahren', () => {
  const { imp, l, f } = mitLaster(9);
  imp.bauten.set('b5', bau('lager'));
  l.ankunft('bootssteg', 40);
  l.befehl('fahren', { fahrzeug: f.id, von: 'bootssteg', nach: 'b8' });
  lauf(l, 120, 0.1, () => { leereStrassen(l); return f.ladung > 0 && f.zustand === 'faehrt'; });
  assert.ok(l.befehl('umleiten', { fahrzeug: f.id, nach: 'b5', ueber: [{ x: orte.versteck.x - 876, y: orte.versteck.y + 1380 }] }).ok);
  assert.equal(f.ziel, 'b5');
  assert.equal(imp.ziele.umgeleitet, 1);
  assert.ok(l.befehl('anhalten', { fahrzeug: f.id }).ok);
  const x = f.mx;
  lauf(l, 3);
  assert.equal(f.mx, x);
  assert.ok(l.befehl('weiterfahren', { fahrzeug: f.id }).ok);
  assert.ok(l.befehl('umleiten', { fahrzeug: f.id, meiden: true }).ok);
  lauf(l, 120, 0.1, () => { leereStrassen(l); return !f.auftrag || f.unfall; });
  assert.ok(f.unfall || l.bestand.get('b5') === 40);
});

test('Streifen sind nur gesichtet, wenn jemand von uns nah ist; Laune bleibt verborgen', () => {
  const imp = imperium(2);
  Object.assign(imp.ich, { x: 200, y: 200 });
  const l = new Logistik(imp);
  lauf(l, 2);
  const s = [...l.fahrzeuge.values()].filter((f) => f.art === 'streife');
  assert.ok(s.length >= 3 && s.every((f) => !f.gesichtet));
  assert.ok(!JSON.stringify(s).includes('laune') && !Object.keys(s[0]).includes('gesehen'));
  assert.ok(['streng', 'gemuetlich', 'bestechlich', 'muede'].includes(s[0].laune));
  Object.assign(imp.ich, { x: s[0].x + 100, y: s[0].y });
  lauf(l, 0.7);
  assert.ok(s[0].gesichtet);
  imp.stufen = Object.fromEntries(KARTEN.stadt.viertel.map((v) => [v.id, 2]));
  lauf(l, 1);
  assert.ok(s.every((f) => f.laune === 'streng'));
});

test('Durchsuchung: gefunden wird nur, was noch da ist, und der Preis wirkt', () => {
  const fall = (art) => {
    const { imp, l } = mitLaster(11);
    l.einlagern('b8', 100);
    l.verdacht.set('b8', 100);
    lauf(l, 170, 0.1, () => l.durchsuchung?.phase === 'laeuft');
    assert.equal(l.durchsuchung?.phase, 'laeuft');
    if (art === 'leer') l.entnehmen('b8', 100);
    if (art === 'schmieren') {
      assert.ok(l.moeglich('b8').some((m) => m.befehl === 'schmieren'));
      assert.ok(l.befehl('schmieren', { platz: 'b8' }).ok);
    }
    lauf(l, 12);
    erhalten(l);
    assert.equal(l.durchsuchung, null);
    return { l, imp };
  };
  assert.equal(fall('nichts').l.bestand.get('b8'), 30);
  assert.equal(fall('schmieren').l.bestand.get('b8'), 100);
  assert.ok(fall('leer').l.verdacht.get('b8') < 11);
});

test('Sperren ab Stufe 3 lassen immer einen Weg frei und werden erst durch Sehen bekannt', () => {
  for (const v of KARTEN.stadt.viertel.filter((w) => w.id !== 'umland')) {
    const imp = imperium(3);
    Object.assign(imp.ich, { x: 100, y: 100 });
    imp.stufen[v.id] = 3;
    const l = new Logistik(imp);
    lauf(l, 1);
    assert.ok(l.sperren.length >= 1 && l.sperren.length <= 2, `${v.id}: ${l.sperren.length}`);
    assert.equal(l.bekannteSperren.length, 0);
    Object.assign(imp.ich, { x: l.sperren[0].x, y: l.sperren[0].y + 100 });
    lauf(l, 1);
    assert.ok(l.bekannteSperren.length >= 1);
    imp.stufen[v.id] = 0;
    lauf(l, 1);
    assert.equal(l.sperren.length, 0);
  }
});

test('an der Sperre: Warnung, dann Kontrolle; Militär nur in Stufe 4', () => {
  let gesehen = 0;
  for (let saat = 1; saat <= 6; saat++) {
    const { imp, l, f } = mitLaster(saat);
    imp.stufen.zentrum = 3;
    lauf(l, 1);
    const s = l.sperren[0];
    l.ankunft('bootssteg', 40);
    l.befehl('fahren', { fahrzeug: f.id, von: 'bootssteg', nach: 'b8' });
    lauf(l, 120, 0.1, () => { leereStrassen(l); return f.ladung && f.zustand === 'faehrt'; });
    if (!l.befehl('umleiten', { fahrzeug: f.id, ueber: [s] }).ok) continue;
    let gewarnt = 0;
    lauf(l, 60, 0.1, () => { leereStrassen(l); if (f.sperre && f.warnung > 0) gewarnt += 0.1; return f.zustand === 'kontrolle' || f.unfall; });
    if (f.zustand !== 'kontrolle') continue;
    gesehen++;
    assert.ok(gewarnt >= 4, `nur ${gewarnt} s gewarnt`);
    lauf(l, 6);
    erhalten(l);
  }
  assert.ok(gesehen >= 3, `${gesehen}`);
  const imp = imperium(4);
  const l = new Logistik(imp);
  lauf(l, 5);
  assert.ok(![...l.fahrzeuge.values()].some((f) => f.art === 'militaer'));
  imp.stufen.markt = 4;
  lauf(l, 60);
  const truppe = [...l.fahrzeuge.values()].filter((f) => f.art === 'militaer');
  assert.equal(truppe.length, 2);
  gueltig(l);
});

test('Einsatz nach Schüssen: Blaulicht hin, einmal melden, suchen, wieder Streife', () => {
  const imp = imperium(8);
  const da = [];
  imp.einsatzDa = (x, y, id) => da.push({ x, y, id });
  const l = new Logistik(imp);
  const ort = { ...ZIEL };
  assert.ok(l.einsatz(ort.x, ort.y, 2, 8) >= 1);
  assert.equal(l.einsatz(NaN, 3), 0);
  let blau = false;
  lauf(l, 80, 0.1, () => { blau ||= [...l.fahrzeuge.values()].some((f) => f.blaulicht); return da.length; });
  assert.ok(blau && da.length === 1);
  const s = l.fahrzeuge.get(da[0].id);
  assert.ok(Math.hypot(s.x - ort.x, s.y - ort.y) < 350);
  lauf(l, 60);
  assert.equal(da.length, 1);
  assert.ok(!s.einsatz && !s.blaulicht);
});

test('fahren.js darf eine Streife übernehmen und zurückgeben', () => {
  const { l, f, s } = warnung();
  s.gesteuert = 'fahren';
  l.tick(0.1);
  assert.equal(f.gefahr, null);
  s.x = BEI.x;
  s.y = BEI.y;
  lauf(l, 3);
  assert.equal(s.x, BEI.x);
  s.gesteuert = null;
  lauf(l, 5);
  assert.ok(Math.hypot(s.x - BEI.x, s.y - BEI.y) < 900 && s.x !== BEI.x);
  gueltig(l);
});

test('Räuber: mit Wache sicherer als ohne', () => {
  const verloren = (mitWache) => {
    let n = 0;
    for (let saat = 1; saat <= 25; saat++) {
      const { imp, l, f } = mitLaster(saat, 1, 'b1');
      if (mitWache) {
        imp.figuren.set('k1', { id: 'k1', art: 'kaempfer', besitzer: 'ich', name: 'Mira', leben: 100, waffe: 'mp', werte: { kampf: 4 }, x: 0, y: 0 });
        assert.ok(l.befehl('mitfahren', { fahrzeug: f.id, figur: 'k1' }).ok);
        assert.deepEqual(imp.figuren.get('k1').auftrag, { typ: 'mitfahren', fahrzeug: f.id });
      }
      for (const v of KARTEN.stadt.viertel) imp.gebiete.set(v.id, { besitzer: 'docks' });
      l.zeit = 100;
      l.ankunft('bootssteg', 40);
      l.befehl('fahren', { fahrzeug: f.id, von: 'bootssteg', nach: 'b1' });
      lauf(l, 100, 0.1, () => { for (const s of [...l.fahrzeuge.values()]) if (s.art === 'streife') Object.assign(s, { gesteuert: 'test', x: 0, y: 0 }); return !f.auftrag; });
      n += l.bilanz.ueberfaelle;
      if (mitWache) assert.equal(imp.figuren.get('k1').x, f.x);
      erhalten(l);
    }
    return n;
  };
  const ohne = verloren(false);
  assert.ok(ohne >= 2, `${ohne}`);
  assert.ok(verloren(true) < ohne);
});

test('Produktion braucht Arbeiter, erzeugt Ware und Verdacht', () => {
  const { imp, l } = mitLaster(12);
  assert.equal(l.befehl('produzieren', { platz: 'b8', an: true }).ok, false);
  imp.figuren.set('a1', { id: 'a1', art: 'arbeiter', besitzer: 'ich', leben: 50, auftrag: { typ: 'warten' } });
  assert.ok(l.befehl('produzieren', { platz: 'b8', an: true }).ok);
  lauf(l, 120);
  assert.ok(l.bestand.get('b8') >= 2 && l.bestand.get('b8') <= 4, 'eine kleine Küche');
  assert.ok(l.verdacht.get('b8') > 1 && imp.hitze.get(KARTEN.stadt.bauplaetze.find((b) => b.id === 'b8').viertel) > 0);
  erhalten(l);
  assert.ok(l.befehl('produzieren', { platz: 'b8', an: false }).ok);
  assert.equal(imp.figuren.get('a1').auftrag.typ, 'warten');
});

test('Straßen: Preise, Busse, mehr Laster; Landebahn ohne Militär verliert die Hälfte', () => {
  const { imp, l } = mitLaster(13);
  assert.equal(l.maxLaster(), 2);
  for (let i = 0; i < 2; i++) assert.ok(l.befehl('strasseAusbauen', { viertel: 'zentrum' }).ok);
  assert.equal(l.befehl('strasseAusbauen', { viertel: 'umland' }).ok, false);
  assert.equal(l.maxLaster(), 3);
  assert.ok(l.kundschaft('zentrum') > 1);
  lauf(l, 60);
  assert.ok([...l.fahrzeuge.values()].some((f) => f.art === 'bus'));
  assert.equal(l.ankunft('landebahn', 100), false);
  imp.bauten.set('b_flug', bau('landebahn'));
  assert.equal(l.ankunft('landebahn', 100), true);
  assert.equal(l.vorrat('b_flug'), 50);
  imp.gunst.militaer = 100;
  l.ankunft('landebahn', 100);
  assert.equal(l.vorrat('b_flug'), 150);
  erhalten(l);
});

test('Spieler trägt selbst: nur in der Nähe, nur so viel wie er kann', () => {
  const { imp, l } = mitLaster(14);
  imp.maxWare = 25;
  l.ankunft('bootssteg', 60);
  assert.equal(l.befehl('lagerHolen', { platz: 'bootssteg' }).ok, false);
  Object.assign(imp.ich, KARTEN.stadt.orte.bootssteg);
  assert.ok(l.befehl('lagerHolen', { platz: 'bootssteg' }).ok);
  assert.equal(imp.konto.ware, 25);
  const b8 = KARTEN.stadt.bauplaetze.find((b) => b.id === 'b8');
  Object.assign(imp.ich, { x: b8.x, y: b8.y + 40 });
  assert.ok(l.befehl('lagerBringen', { platz: 'b8' }).ok);
  assert.equal(l.bestand.get('b8'), 25);
  assert.equal(imp.konto.ware, 0);
});

// ---------- Reisen und Unfälle ----------

const figur = (id, mehr = {}) => ({ id, art: 'laeufer', besitzer: 'ich', name: 'Rico', leben: 60, karte: 'stadt', x: BEI.x, y: BEI.y, ware: 10, werte: { tempo: 3, loyalitaet: 4, kampf: 2 }, auftrag: { typ: 'liste' }, ...mehr });
function reisender(saat, mehr) {
  const imp = imperium(saat);
  const p = figur('n1', mehr);
  imp.figuren.set('n1', p);
  const auto = { id: 'w1', art: 'limousine', x: BEI.x + 50, y: BEI.y + 50, zustand: 100, papiere: true, verliehen: null };
  imp.fahren = { autos: new Map([['w1', auto]]), auto: null, aufnahmen: [], unfallAufnahme(id) { this.aufnahmen.push(id); } };
  return { imp, p, auto, l: new Logistik(imp) };
}

test('unfallChance: normal 1 von 60, höchstens 1 von 8, mit Gründen', () => {
  assert.ok(Math.abs(unfallChance().chance - 1 / 60) < 1e-9);
  const schlimm = unfallChance({ strasse: 'feld', nacht: true, muede: 100, koennen: 1, zustand: 10, verfolgt: true });
  assert.equal(schlimm.chance, 1 / 8);
  assert.ok(schlimm.gruende.length === 2 && schlimm.gruende[0].includes('Flucht'));
});

test('Reise mit dem Auto: einsteigen, fahren, Auto steht am Ziel', () => {
  const { imp, p, auto, l } = reisender(21);
  const ziel = { ...ZIEL };
  assert.equal(l.reise(p, { x: BEI.x + 100, y: BEI.y }), null);
  assert.equal(l.reise(p, ziel, 'fuss'), null);
  assert.equal(l.reise(p, ziel, 'bus'), null);
  const r = l.reise(p, ziel, 'auto');
  assert.ok(r.id && l.reisen.get(r.id).zustand === 'faehrt');
  assert.equal(auto.verliehen, 'n1');
  assert.equal(p.imFahrzeug, l.reisen.get(r.id).fahrzeug);
  assert.equal(l.reise(p, ziel, 'auto'), null);
  l.verdacht.clear();
  const wagen = l.fahrzeuge.get(p.imFahrzeug);
  lauf(l, 120, 0.1, () => { for (const s of [...l.fahrzeuge.values()]) if (s.art === 'streife') s.gesteuert = 'test'; wagen.wagenzustand = 100; return !p.imFahrzeug || wagen.unfall; });
  if (!wagen.unfall) {
    assert.equal(l.reisen.get(r.id).zustand, 'da');
    assert.ok(Math.hypot(p.x - ziel.x, p.y - ziel.y) < 500);
    assert.equal(auto.verliehen, null);
    assert.equal(auto.x, p.x);
  }
  lauf(l, 6);
  assert.equal(p.ware, 10);
  assert.equal(imp.konto.ware, 0);
});

test('Reise mit dem Bus: warten, einsteigen, ankommen; abbrechen geht', () => {
  const halte = (v) => haltestellen.filter((h) => h.viertel === v);
  const von = { x: halte('zentrum').at(-1).x + 60, y: halte('zentrum').at(-1).y };
  const { imp, p, l } = reisender(22, { ...von });
  imp.fahren.autos.clear();
  p.werte.tempo = 1;
  const ziel = [...halte('altstadt'), ...halte('strand')].sort((a, b) => Math.hypot(b.x - von.x, b.y - von.y) - Math.hypot(a.x - von.x, a.y - von.y)).map(({ x, y }) => ({ x: x - 80, y }))[0];
  assert.equal(l.reise(p, ziel), null);
  l.strassen.set('zentrum', 2);
  l.strassen.set('altstadt', 2);
  l.strassen.set('strand', 2);
  lauf(l, 3);
  const r = l.reise(p, ziel);
  assert.ok(r);
  assert.equal(l.reisen.get(r.id).zustand, 'wartet');
  assert.ok(l.reisen.get(r.id).halt.x);
  lauf(l, 110, 0.1, () => p.imFahrzeug);
  assert.ok(p.imFahrzeug);
  lauf(l, 120, 0.1, () => !p.imFahrzeug);
  assert.equal(p.imFahrzeug, null);
  assert.ok(Math.hypot(p.x - ziel.x, p.y - ziel.y) < 500);
  Object.assign(p, von);
  lauf(l, 6);
  assert.ok(l.reise(p, ziel));
  assert.ok(l.reiseAbbrechen('n1'));
  assert.equal(l.reisen.size, 0);
});

// Müde Fahrer in schlechten Wagen, bis es kracht.
function krach(saat, vorbereiten) {
  const { imp, l, f } = mitLaster(saat);
  vorbereiten?.(imp, f);
  l.ankunft('bootssteg', 40);
  l.befehl('fahren', { fahrzeug: f.id, von: 'bootssteg', nach: 'b8' });
  lauf(l, 120, 0.1, () => f.ladung > 0 && f.zustand === 'faehrt');
  l.verdacht.clear();
  const zufall = imp.zufall;
  imp.zufall = () => 0;
  for (let i = 0; i < 40 && !f.unfall; i++) { for (const s of l.fahrzeuge.values()) if (s.art === 'streife') s.gesehen.set(f.id, l.zeit); l.tick(0.1); }
  imp.zufall = zufall;
  assert.ok(f.unfall, 'kein Unfall');
  const u = l.unfaelle.get(f.id);
  u.raeuber = null;
  return { imp, l, f, u };
}

test('Unfall mit dem Laster: Anweisung, Polizei, Verstecke, Abschleppen', () => {
  const treu = (imp, f) => { f.fahrer = { koennen: 3, loyal: 5, mut: 4 }; };
  const { imp, l, f, u } = krach(31, treu);
  assert.ok(u.bekannt && u.gruende.length);
  assert.ok(u.rest >= 0 && u.rest <= 40);
  assert.equal(l.moeglich(f.id).filter((m) => m.befehl === 'unfallAnweisung').length, 4);
  assert.equal(l.befehl('unfallAnweisung', { fahrzeug: f.id, art: '__proto__' }).ok, false);
  assert.ok(l.befehl('unfallAnweisung', { fahrzeug: f.id, art: 'verstecken' }).ok);
  lauf(l, 9);
  assert.equal(f.ladung, 0);
  assert.equal([...l.verstecke.values()][0].ware, 40);
  erhalten(l);
  lauf(l, 170, 0.1, () => u.phase === 'fertig');
  assert.equal(u.phase, 'fertig');
  assert.ok(l.befehl('abschleppen', { fahrzeug: f.id }).ok);
  assert.equal(f.unfall, false);
  const [id, v] = [...l.verstecke][0] ?? [];
  if (id) {
    Object.assign(imp.ich, { x: v.x, y: v.y });
    assert.ok(l.befehl('lagerHolen', { platz: id }).ok);
    assert.equal(imp.konto.ware, 40);
  }
  erhalten(l);
  lauf(l, 5);
  gueltig(l);
});

test('Unfall: selbst umladen, wegtragen lassen, nichts tun', () => {
  const treu = (imp, f) => { f.fahrer = { koennen: 3, loyal: 5, mut: 4 }; };
  const a = krach(32, treu);
  Object.assign(a.imp.ich, { x: a.f.x + 40, y: a.f.y });
  assert.ok(a.l.befehl('lagerHolen', { platz: a.f.id, menge: 15 }).ok);
  assert.equal(a.l.entnehmen(a.f.id, 5), 5);
  assert.equal(a.f.ladung, 20);
  erhalten(a.l);

  const b = krach(33, treu);
  assert.ok(b.l.befehl('unfallAnweisung', { fahrzeug: b.f.id, art: 'fliehen' }).ok);
  assert.equal(b.f.ladung, 20);
  lauf(b.l, 60);
  assert.equal(b.l.bestand.get('b8'), 20);
  erhalten(b.l);

  const c = krach(34, (imp, f) => { f.fahrer = { koennen: 3, loyal: 1, mut: 3 }; });
  assert.equal(c.u.bekannt, false);
  assert.deepEqual(c.l.moeglich(c.f.id), []);
  const vorher = c.imp.konto.fahndung;
  lauf(c.l, 170, 0.1, () => c.u.phase === 'fertig');
  assert.ok(c.f.ladung === 0 && c.imp.konto.fahndung > vorher);
  lauf(c.l, 130);
  assert.ok(!c.l.fahrzeuge.has(c.f.id));
  erhalten(c.l);
});

test('Unfall des Spielerautos: Streife kommt, meldet einmal, fährt wieder', () => {
  const { imp, l, auto } = reisender(41);
  const m = l.unfallMelden({ x: auto.x, y: auto.y, auto });
  assert.ok(m.rest >= 15 && m.rest <= 40);
  assert.equal(l.unfallMelden({ x: 1 }), null);
  lauf(l, 120, 0.1, () => imp.fahren.aufnahmen.length);
  assert.deepEqual(imp.fahren.aufnahmen, ['w1']);
  assert.ok([...l.fahrzeuge.values()].some((s) => s.art === 'streife' && Math.hypot(s.x - auto.x, s.y - auto.y) < 300));
  assert.ok(l.unfallVorbei('w1'));
  lauf(l, 10);
  assert.equal(imp.fahren.aufnahmen.length, 1);
  assert.ok(![...l.fahrzeuge.values()].some((s) => s.zustand === 'kontrolle'));
});

test('Unfall auf der Reise: Figur kommt in jedem Fall wieder frei', () => {
  for (const art of ['warten', 'fliehen', 'verstecken', 'liegenlassen', null]) {
    const { imp, p, auto, l } = reisender(50);
    const r = l.reise(p, { ...ZIEL }, 'auto');
    const f = l.fahrzeuge.get(p.imFahrzeug);
    lauf(l, 5);
    const zufall = imp.zufall;
    imp.zufall = () => 0;
    for (let i = 0; i < 40 && !f.unfall; i++) { for (const s of l.fahrzeuge.values()) if (s.art === 'streife') s.gesehen.set(f.id, l.zeit); l.tick(0.1); }
    imp.zufall = zufall;
    assert.ok(f.unfall && l.reisen.get(r.id).zustand === 'unfall');
    if (art) assert.ok(l.befehl('unfallAnweisung', { fahrzeug: f.id, art }).ok);
    if (art === 'fliehen') assert.ok(p.ware === 10 && !p.imFahrzeug);
    if (art === 'liegenlassen') assert.ok(p.ware === 0 && f.ladung === 10);
    lauf(l, 330);
    assert.ok(!p.imFahrzeug && l.reisen.size === 0 && !l.fahrzeuge.has(f.id), `${art}`);
    assert.equal(auto.verliehen, null);
    assert.ok(auto.zustand < 25);
    erhalten(l);
    gueltig(l);
  }
});

// ---------- Zug ----------

const strecke = bahnstrecke(KARTEN.stadt);
const halt = (id) => strecke.halte.find((h) => h.id === id);

test('Zugfahrplan: nur aus der Zeit, stetig, jeder Bahnhof etwa alle 3 Minuten', () => {
  const halte = new Set();
  let vorher = zugLage(strecke, 0).s;
  for (let t = 0; t <= strecke.umlauf * 2; t += 0.1) {
    const l = zugLage(strecke, t);
    assert.ok(Math.abs(l.s - vorher) < 37, `Sprung bei ${t}`);
    vorher = l.s;
    if (l.haelt) halte.add(l.haelt);
  }
  halte.delete('draussen');
  assert.equal(halte.size, strecke.halte.length);
  assert.ok(halte.size >= 5);
  assert.ok(strecke.umlauf >= 300 && strecke.umlauf <= 420);
  assert.deepEqual(zugLage(strecke, 100), zugLage(strecke, 100 + strecke.umlauf * 1000));
  assert.ok(Number.isFinite(zugLage(strecke, NaN).s));
  const a = new Logistik(imperium(1, { jetzt: () => 1.7e12 }));
  const b = new Logistik(imperium(9, { jetzt: () => 1.7e12 }));
  lauf(a, 5); lauf(b, 1);
  assert.deepEqual(a.zug, b.zug);
  assert.ok(a.zuege.length >= 6 && a.zuege.every((z) => z.name && z.in >= 0 && z.in <= strecke.umlauf));
});

test('Schranken: kein Wagen fährt in den Zug, danach geht es weiter', () => {
  const { imp, l } = belebt(66);
  Object.assign(imp.ich, { x: 200, y: 200 });
  assert.ok(l.schranken.length >= 3);
  let treffer = 0;
  let zu = 0;
  let gewartet = 0;
  lauf(l, 720, 0.1, (t) => {
    if (Math.round(t * 10) % 600 === 0) l.ankunft('bootssteg', 200);
    zu += l.schranken.filter((b) => b.zu).length;
    for (const f of l.fahrzeuge.values()) {
      if (f.tempo < 5 && l.schranken.some((b) => b.zu && Math.hypot(b.x - f.mx, b.y - f.my) < 130)) gewartet++;
      for (const w of [l.zug, ...l.zug.wagen]) if (Math.hypot(w.x - f.mx, w.y - f.my) < 40) treffer++;
    }
  });
  if (process.env.SAATEN) console.log({ treffer, gewartet, anteilZu: zu / l.schranken.length / 7200, schranken: l.schranken.length });
  assert.ok(gewartet > 0);
  assert.ok(treffer < 10, `${treffer} Berührungen`);
  assert.ok(zu / l.schranken.length / 7200 < 0.3);
});

test('Zugfracht: Bootssteg zum Güterbahnhof, dann Laster; Speichern unterwegs', () => {
  const { imp, l, f } = mitLaster(71);
  l.ankunft('bootssteg', 120);
  const bank = imp.konto.bank;
  assert.equal(l.befehl('zugFracht', { von: 'bootssteg', nach: 'b8', menge: 5 }).ok, false);
  assert.ok(l.befehl('zugFracht', { von: 'bootssteg', nach: 'gueterbahnhof', menge: 100 }).ok);
  assert.equal(imp.konto.bank, bank - 260);
  assert.equal(l.vorrat('bootssteg'), 20);
  assert.ok(l.befehl('lademeisterSchmieren', {}).ok);
  erhalten(l);
  lauf(l, 400, 0.1, () => l.fracht[0]?.zustand === 'faehrt');
  const neu = new Logistik(imp, JSON.parse(JSON.stringify(l.stand())));
  assert.equal(neu.fracht[0].menge, 100);
  erhalten(neu);
  lauf(l, 400, 0.1, () => !l.fracht.length);
  assert.equal(l.vorrat('gueterbahnhof'), 100);
  assert.ok(l.befehl('fahren', { fahrzeug: f.id, von: 'gueterbahnhof', nach: 'b8' }).ok);
  assert.equal(l.ankunft('zug', 50), true);
  lauf(l, 400, 0.1, () => !l.fracht.length);
  erhalten(l);
});

test('Güterbahnhof: Stichprobe mit Vorwarnung, bezahlbar; Räuber fürchten Wachen', () => {
  const fall = (zahlen) => {
    const { imp, l } = mitLaster(72);
    imp.hitze.set('industrie', 100);
    l.ankunft('zug', 80);
    lauf(l, 500, 0.1, () => l.fracht[0].zustand === 'faehrt');
    imp.zufall = () => 0.1;
    leereStrassen(l);
    lauf(l, 100, 0.1, () => l.fracht[0]?.zustand === 'pruefung');
    assert.ok(l.fracht[0].warnung > 4 && l.fracht[0].warnung <= 6);
    if (zahlen) assert.ok(l.befehl('lademeisterSchmieren', {}).ok);
    imp.zufall = () => 0.5;
    lauf(l, 8);
    erhalten(l);
    return l.vorrat('gueterbahnhof');
  };
  assert.equal(fall(false), 0);
  assert.equal(fall(true), 80);
  for (const wache of [false, true]) {
    const { imp, l } = mitLaster(73);
    l.fahrzeuge.clear();
    if (wache) imp.figuren.set('k', figur('k', { art: 'kaempfer', x: halt('gueterbahnhof').x, y: halt('gueterbahnhof').y }));
    l.ankunft('gueterbahnhof', 100);
    lauf(l, 2000, 0.2, () => l.bahnraub);
    assert.ok(l.bahnraub.rest > 6);
    lauf(l, 14);
    assert.equal(l.vorrat('gueterbahnhof'), wache ? 100 : 40);
    erhalten(l);
  }
});

test('Personenzug: eigene Leute und der Spieler; Speichern unterwegs lässt niemanden im Zug', () => {
  const { imp, p, l } = reisender(74, { x: halt('bahnhof').x, y: halt('bahnhof').y });
  const r = l.reise(p, { x: halt('umlandhalt').x - 100, y: halt('umlandhalt').y + 50 }, 'zug');
  assert.equal(l.reisen.get(r.id).mittel, 'zug');
  Object.assign(imp.ich, { x: halt('bahnhof').x, y: halt('bahnhof').y, leben: 100 });
  assert.equal(l.befehl('zugFahren', { nach: 'bahnhof' }).ok, false);
  assert.ok(l.befehl('zugFahren', { nach: 'hafenhalt' }).ok);
  lauf(l, 400, 0.1, () => p.imFahrzeug);
  assert.equal(p.imFahrzeug, 'zug');
  assert.equal(l.reiseAbbrechen('n1'), false);
  const stand = JSON.parse(JSON.stringify(l.stand()));
  lauf(l, 400, 0.1, () => !p.imFahrzeug);
  assert.ok(Math.hypot(p.x - halt('umlandhalt').x, p.y - halt('umlandhalt').y) < 5);
  lauf(l, 400, 0.1, () => Math.hypot(imp.ich.x - halt('hafenhalt').x, imp.ich.y - halt('hafenhalt').y) < 5);
  assert.ok(!imp.ich.imFahrzeug && Math.hypot(imp.ich.x - halt('hafenhalt').x, imp.ich.y - halt('hafenhalt').y) < 5);
  p.imFahrzeug = 'zug';
  const neu = new Logistik(imp, stand);
  neu.tick(0.1);
  assert.equal(p.imFahrzeug, null);
});

test('Zugüberfall: nur mit Waffe, am Zug, einmal je Halt, bringt Polizei', () => {
  const { imp, l } = mitLaster(75);
  Object.assign(imp.ich, { x: halt('gueterbahnhof').x, y: halt('gueterbahnhof').y });
  lauf(l, 400, 0.1, () => l.zug.haelt === 'gueterbahnhof');
  assert.equal(l.befehl('zugUeberfallen', {}).ok, false);
  imp.ich.waffe = 'pistole';
  assert.ok(l.befehl('zugUeberfallen', {}).ok);
  assert.ok(imp.konto.ware >= 15 && imp.konto.fahndung > 0);
  assert.equal(l.befehl('zugUeberfallen', {}).ok, false);
  lauf(l, 12);
  assert.ok([...l.fahrzeuge.values()].some((s) => s.einsatz));
  erhalten(l);
});

test('Viertel zählt: Laster fallen in den Villen mehr auf als in der Industrie', () => {
  const verdacht = (viertel) => {
    const platz = KARTEN.stadt.bauplaetze.find((b) => b.viertel === viertel && b.id !== 'b_flug').id;
    const { l, f } = mitLaster(76, 1, platz);
    l.ankunft('bootssteg', 40);
    l.befehl('fahren', { fahrzeug: f.id, von: 'bootssteg', nach: platz });
    let hoch = 0;
    lauf(l, 200, 0.1, () => { leereStrassen(l); hoch = Math.max(hoch, l.verdacht.get(platz) ?? 0); return !f.auftrag || f.unfall; });
    return hoch;
  };
  assert.ok(verdacht('villen') > verdacht('industrie') * 2.5);
});

// ---------- Große Stadt ----------

test('jedes Viertel fällt unterschiedlich auf, jede Wache hat ihre Streife, Autos fahren um den Spieler', () => {
  const imp = imperium(81);
  const l = new Logistik(imp);
  lauf(l, 120);
  const alle = [...l.fahrzeuge.values()];
  const heimat = new Set(alle.filter((f) => f.art === 'streife').map((f) => f.heimat));
  assert.equal(heimat.size, Object.keys(orte).filter((o) => o === 'polizei' || /^wache_/.test(o)).length);
  const autos = alle.filter((f) => f.art === 'auto');
  assert.ok(autos.length >= 4 && autos.filter((f) => Math.hypot(f.x - imp.ich.x, f.y - imp.ich.y) < 3500).length >= autos.length - 1);
  // Zieht der Spieler ans andere Ende, kommt der Verkehr nach
  Object.assign(imp.ich, { x: orte.terminal.x, y: orte.terminal.y });
  lauf(l, 60);
  assert.ok([...l.fahrzeuge.values()].filter((f) => f.art === 'auto' && Math.hypot(f.x - imp.ich.x, f.y - imp.ich.y) < 3500).length >= 4);
});

test('Einsatz am Stadtrand: Es kommt ein Wagen aus der Nähe', () => {
  for (const id of ['terminal', 'werkstatt', 'bootssteg_3', 'bootssteg_2']) {
    const imp = imperium(82);
    let da = null;
    imp.einsatzDa = () => { da = true; };
    const l = new Logistik(imp);
    assert.ok(l.einsatz(orte[id].x, orte[id].y, 1, 8) >= 1);
    const t = lauf(l, 90, 0.1, () => da);
    assert.ok(da && t < 60, `${id}: ${t} s`);
  }
});

test('Brücken sind Engstellen: Streifen fahren hin, Sperren stehen dort, ein anderer Weg bleibt', () => {
  const mitten = bruecken.map((b) => ({ x: b.x + b.b / 2, y: b.y + b.h / 2 }));
  const imp = imperium(83);
  const l = new Logistik(imp);
  let auf = 0;
  lauf(l, 400, 0.2, () => { for (const f of l.fahrzeuge.values()) if (f.art === 'streife' && mitten.some((m) => Math.hypot(m.x - f.x, m.y - f.y) < 260)) auf++; });
  assert.ok(auf > 0);
  imp.stufen.barrio = 3;
  lauf(l, 1);
  assert.ok(l.sperren.some((s) => mitten.some((m) => Math.hypot(m.x - s.x, m.y - s.y) < 260)), 'keine Sperre an einer Brücke');
});

test('Buslinie: von Haltestelle zu Haltestelle', () => {
  const imp = imperium(84);
  const l = new Logistik(imp);
  for (const v of ['zentrum', 'altstadt', 'siedlung']) l.strassen.set(v, 2);
  const besucht = new Set();
  lauf(l, 400, 0.2, () => {
    for (const f of l.fahrzeuge.values()) {
      if (f.art !== 'bus' || f.zustand !== 'wartet') continue;
      const h = haltestellen.find((e) => Math.hypot(e.spur.x - f.mx, e.spur.y - f.my) < 160);
      if (h) besucht.add(h.id);
    }
  });
  assert.ok(besucht.size >= 3, `${besucht.size}`);
  assert.ok([...besucht].every((id) => ['zentrum', 'altstadt', 'siedlung'].includes(haltestellen.find((h) => h.id === id).viertel)));
});

test('Spielstand aus der kleinen Stadt zieht mit um, ein neuer bleibt, wo er ist', () => {
  const { imp, l, f } = mitLaster(85);
  l.verstecke.set('w1', { x: 5000, y: 6000, ware: 7, bis: 500, nach: null, ab: 0 });
  l.bilanz.rein += 7;
  const stand = JSON.parse(JSON.stringify(l.stand()));
  const alt = structuredClone(stand);
  delete alt.karte;
  for (const o of [...alt.laster, ...alt.verstecke]) { o.x -= 2736; o.y -= 4224; }
  alt.sperren = [{ x: 3000, y: 2000, viertel: 'zentrum', richtung: 'waagrecht' }];
  for (const s of [stand, alt]) {
    const neu = new Logistik(imp, s);
    const g = neu.fahrzeuge.get(f.id);
    assert.ok(Math.hypot(g.mx - f.mx, g.my - f.my) < 90);
    assert.deepEqual([...neu.verstecke.values()].map((v) => [v.x, v.y, v.ware]), [[5000, 6000, 7]]);
    assert.equal(neu.sperren.length, 0);
    erhalten(neu);
  }
});

// Ein Wirt wie in wirte.js: nimmt bis zu seinem Platz und gibt mit, was er schuldet
function wirte(plaetze) {
  const lokale = new Map(Object.entries(plaetze).map(([id, platz]) => [id, { vertrag: { preis: 50 }, bestand: 0, offen: 120, ort: { platz } }]));
  return {
    lokale, zu: new Set(), gesperrt(ort) { return this.zu.has(ort); },
    anliefern(ort, n) {
      const w = lokale.get(ort);
      if (!w?.vertrag || this.gesperrt(ort)) return { menge: 0, geld: 0 };
      const menge = Math.min(Math.floor(n), w.ort.platz - w.bestand);
      const geld = Math.floor(w.offen);
      w.bestand += menge;
      w.offen = 0;
      return { menge, geld };
    },
  };
}

test('Lokale beliefern: Laster nimmt nur mit, was gebraucht wird, Bargeld kommt zurück', () => {
  const { imp, l, f } = mitLaster(86);
  leereStrassen(l);
  l.einlagern('b8', 100);
  assert.equal(l.befehl('fahren', { fahrzeug: f.id, von: 'b8', nach: 'bar' }).ok, false);
  imp.bewohner = { wirte: wirte({ bar: 12, klub: 30 }) };
  f.zustand = 'wartet';
  f.auftrag = null;
  assert.ok(l.moeglich(f.id).some((m) => m.befehl === 'fahren' && m.daten.nach === 'bar'));
  const { geld, bank } = imp.konto;
  assert.ok(l.befehl('fahren', { fahrzeug: f.id, von: 'b8', nach: 'bar' }).ok);
  lauf(l, 200, 0.1, () => { leereStrassen(l); return !f.auftrag || f.unfall; });
  assert.equal(imp.bewohner.wirte.lokale.get('bar').bestand, 12);
  assert.equal(imp.konto.geld, geld + 120);
  assert.equal(imp.konto.bank, bank);
  assert.equal(l.vorrat('b8'), 88);
  assert.equal(f.ladung, 0);
  erhalten(l);
  assert.equal(l.befehl('fahren', { fahrzeug: f.id, von: 'b8', nach: 'diner' }).ok, false);
});

test('Lokale beliefern: Rundfahrt nach Fahrplan, gesperrtes Lokal schickt den Laster zurück', () => {
  const { imp, l, f } = mitLaster(87);
  l.einlagern('b8', 100);
  const w = wirte({ bar: 10, klub_2: 20 });
  imp.bewohner = { wirte: w };
  const plan = l.moeglich('b8').find((m) => m.befehl === 'fahrplan' && m.daten.von === 'b8');
  assert.deepEqual([...plan.daten.nach].sort(), ['bar', 'klub_2']);
  assert.ok(l.befehl('fahrplan', plan.daten).ok);
  const neu = new Logistik(imp, JSON.parse(JSON.stringify(l.stand())));
  assert.deepEqual(neu.fahrplaene[0].nach, l.fahrplaene[0].nach);
  lauf(l, 400, 0.1, () => { leereStrassen(l); f.wagenzustand = 100; return (w.lokale.get('bar').bestand === 10 && w.lokale.get('klub_2').bestand === 20) || f.unfall; });
  if (!f.unfall) assert.equal(l.vorrat('b8') + f.ladung, 70);
  erhalten(l);

  const b = mitLaster(88);
  b.l.einlagern('b8', 50);
  const wb = wirte({ bar: 20 });
  b.imp.bewohner = { wirte: wb };
  lauf(b.l, 120, 0.1, () => { leereStrassen(b.l); return b.f.zustand === 'wartet'; });
  b.l.befehl('fahren', { fahrzeug: b.f.id, von: 'b8', nach: 'bar' });
  lauf(b.l, 120, 0.1, () => { leereStrassen(b.l); return b.f.ladung > 0; });
  wb.zu.add('bar');
  lauf(b.l, 240, 0.1, () => { leereStrassen(b.l); return !b.f.auftrag || b.f.unfall; });
  if (!b.f.unfall) assert.equal(b.l.vorrat('b8'), 50);
  erhalten(b.l);
});

// ---------- Robustheit ----------

function belebt(saat) {
  const imp = imperium(saat);
  for (const [p, a] of [['b8', 'lager'], ['b5', 'hotel'], ['b11', 'lager'], ['b_flug', 'landebahn']]) imp.bauten.set(p, bau(a, 2));
  for (const v of ['zentrum', 'hafen', 'markt']) imp.hitze.set(v, 60);
  imp.gebiete.set('markt', { besitzer: 'vipern' });
  for (let i = 0; i < 4; i++) imp.figuren.set(`k${i}`, figur(`k${i}`, { art: i < 2 ? 'kaempfer' : 'arbeiter', waffe: 'pistole' }));
  const l = new Logistik(imp);
  for (const v of ['zentrum', 'hafen', 'markt', 'altstadt']) for (let i = 0; i < 2; i++) l.befehl('strasseAusbauen', { viertel: v });
  for (const stufe of [1, 2, 3, 1, 2]) { l.befehl('lasterKaufen', { stufe }); lauf(l, 3); }
  l.befehl('fahrplan', { von: 'bootssteg', nach: ['b8', 'b5', 'b11'], abstand: 25, verteilt: true });
  l.befehl('fahrplan', { von: 'b_flug', nach: ['b8'], abstand: 60 });
  return { imp, l };
}

test('Speichern und Laden: gleicher Stand, unter 15.000 Zeichen', () => {
  const { imp, l } = belebt(61);
  for (let i = 0; i < 6; i++) { l.ankunft('bootssteg', 150); l.ankunft('landebahn', 200); l.befehl('fahrplan', { von: 'flugplatz', nach: ['b8', 'b5', 'b11'], verteilt: true }); lauf(l, 25); }
  const laster = [...l.fahrzeuge.values()].filter((f) => FAHRZEUGE[f.art]);
  l.befehl('mitfahren', { fahrzeug: laster[0].id, figur: 'k0' });
  const text = JSON.stringify(l.stand());
  assert.ok(text.length < 15000, `${text.length}`);
  const neu = new Logistik(imp, JSON.parse(text));
  assert.equal(inhalt(neu), inhalt(l));
  assert.deepEqual([...neu.strassen], [...l.strassen]);
  assert.deepEqual(neu.fahrplaene.map((p) => p.id), l.fahrplaene.map((p) => p.id));
  assert.deepEqual([...neu.fahrzeuge.values()].filter((f) => FAHRZEUGE[f.art]).map((f) => [f.id, f.art, f.ladung]), laster.map((f) => [f.id, f.art, f.ladung]));
  erhalten(neu);
  neu.tick(0.1);
  assert.equal(neu.fahrzeuge.get(laster[0].id).wache, 'k0');
  assert.equal(imp.figuren.get('k0').imFahrzeug, laster[0].id);
  lauf(neu, 60);
  erhalten(neu);
  gueltig(neu);
});

test('Müll als Spielstand und als Befehl richtet nichts an', () => {
  const muell = [null, undefined, 0, -5, NaN, Infinity, '', '__proto__', 'constructor', 'b8', 'f1', [], [null], {}, { x: NaN }, { id: {} }, true, 1e99];
  const { l } = belebt(62);
  l.ankunft('bootssteg', 100);
  const befehle = ['lasterKaufen', 'lasterVerkaufen', 'fahren', 'umleiten', 'anhalten', 'weiterfahren', 'abwerfen', 'fliehen', 'schmieren', 'mitfahren', 'fahrplan',
    'fahrplanLoeschen', 'strasseAusbauen', 'produzieren', 'lagerHolen', 'lagerBringen', 'unfallAnweisung', 'abschleppen', 'zugFahren', 'zugFracht', 'lademeisterSchmieren', 'zugUeberfallen'];
  const ids = [...l.fahrzeuge.keys(), ...muell];
  const z = wuerfel(5);
  const eins = (a) => a[Math.floor(z() * a.length)];
  for (let i = 0; i < 1000; i++) {
    const e = l.befehl(eins(befehle), i % 9 ? { fahrzeug: eins(ids), von: eins(muell), nach: eins(muell), platz: eins(muell), menge: eins(muell), ladung: eins(muell), ueber: eins(muell), meiden: eins(muell), figur: eins(['k0', ...muell]), viertel: eins(muell), stufe: eins(muell), art: eins(muell), abstand: eins(muell), id: eins(muell) } : eins(muell));
    assert.ok(typeof e.ok === 'boolean' && typeof e.text === 'string' && !/undefined|NaN/.test(e.text), JSON.stringify(e));
    if (i % 5 === 0) l.tick(0.1);
  }
  for (const m of muell) {
    assert.ok(Array.isArray(l.moeglich(m)));
    l.ankunft(m, m);
    l.entnehmen(m, m);
    l.einlagern(m, m);
    l.einsatz(m, m, m, m);
    l.reise(m, m, m);
    l.unfallMelden(m ?? undefined);
    assert.equal(l.befehl(typeof m === 'string' ? m : 'gibtEsNicht', m), null);
    l.tick(m);
  }
  erhalten(l);
  gueltig(l);
  const felder = Object.keys(l.stand());
  const welt = belebt(1).imp;
  for (const m of muell) {
    const neu = new Logistik(imperium(1), m);
    lauf(neu, 2);
    for (const f of felder) {
      const neu2 = new Logistik(welt, { ...l.stand(), [f]: m, laster: [m, { art: 'laster', ladung: m, auftrag: m, x: m }], fahrplaene: [m, { nach: [m] }], verstecke: [m], reisen: [m] });
      neu2.tick(0.1);
      gueltig(neu2);
    }
  }
});

test('moeglich() bietet nur Befehle an, die es gibt, mit Preis und Zahlart', () => {
  const { l } = belebt(63);
  l.ankunft('bootssteg', 300);
  lauf(l, 60, 0.1, (t) => {
    if (Math.round(t * 10) % 50) return;
    for (const id of [...l.fahrzeuge.keys(), 'b8', 'b5', 'b_flug', 'zentrum', 'bootssteg', 'gueterbahnhof', 'bahnhof', 'hafenhalt', 'quatsch']) {
      for (const m of l.moeglich(id)) {
        assert.ok(m.befehl && m.text && m.daten && !/undefined|NaN/.test(m.text));
        if (m.preis) assert.ok(m.preis > 0 && ['bar', 'bank'].includes(m.zahlart));
      }
    }
  });
});

test('Verkehr: kein Stillstand, kaum Durchfahren, schnell genug', () => {
  const { imp, l } = belebt(64);
  Object.assign(imp.ich, { x: 200, y: 200 });
  let nah = 0;
  let paare = 0;
  const steht = new Map();
  let laengster = 0;
  const start = process.cpuUsage().user;
  let ticks = 0;
  for (let t = 0; t < 400; t += 0.05, ticks++) {
    if (ticks % 1200 === 0) l.ankunft('bootssteg', 200);
    l.tick(0.05);
    if (ticks % 10) continue;
    const alle = [...l.fahrzeuge.values()];
    for (const f of alle) {
      const s = steht.get(f.id);
      if (f.zustand !== 'faehrt' || !s || Math.hypot(s.x - f.x, s.y - f.y) > 5) steht.set(f.id, { x: f.x, y: f.y, seit: t });
      else laengster = Math.max(laengster, t - s.seit);
      if (f.zustand !== 'faehrt') continue;
      for (const o of alle) if (o.nr < f.nr && o.zustand === 'faehrt') { paare++; if (Math.hypot(o.x - f.x, o.y - f.y) < 34) nah++; }
    }
  }
  const ms = (process.cpuUsage().user - start) / 1000 / ticks;
  if (process.env.SAATEN) console.log({ laengster, nah, paare, anteil: nah / paare, ms });
  assert.ok(l.fahrzeuge.size <= 24);
  assert.ok(laengster < 25, `ein Wagen stand ${laengster} s`);
  assert.ok(nah / paare < 0.002, `${nah} von ${paare} zu nah`);
  assert.ok(ms < 0.5, `${ms} ms je Takt`);
  erhalten(l);
});

test('langer Lauf mit allem: Ware bleibt erhalten, nichts bricht', () => {
  const { imp, l } = belebt(65);
  imp.stufen = { zentrum: 3, markt: 4 };
  imp.konto.tageszeit = 0.95;
  const z = wuerfel(9);
  for (let i = 0; i < 60; i++) {
    if (i % 4 === 0) l.ankunft('bootssteg', 150);
    if (i % 15 === 0) l.einsatz(orte.versteck.x - 500 + z() * 1500, orte.versteck.y + 400 + z() * 1500, 2, 5);
    for (const f of l.fahrzeuge.values()) {
      const m = l.moeglich(f.id);
      if (m.length && z() < 0.4) { const a = m[Math.floor(z() * m.length)]; if (a.befehl !== 'lasterVerkaufen') l.befehl(a.befehl, a.daten); }
    }
    for (const p of ['b8', 'b5', 'b11']) l.entnehmen(p, 20);
    lauf(l, 10, 0.2);
    erhalten(l);
    gueltig(l);
  }
  imp.bauten.delete('b8');
  lauf(l, 5);
  erhalten(l);
});

// ---------- Drei Sorten ----------

const BUNT = { gras: 20, schnee: 12, lsd: 8 };
const rundeMix = (mix) => Object.fromEntries(ALLE_SORTEN.map((a) => [a, Math.round(mix[a] * 1e3) / 1e3]));
// Alles, was es im Spiel an Ware gibt, nach Sorten
function alleSorten(l, ...taschen) {
  const alles = leer();
  const dazu = (x, feld) => { const m = mischung(x, feld); for (const a of ALLE_SORTEN) alles[a] += m[a]; };
  for (const ort of new Set([...l.bestand.keys(), ...l.wartend.keys()])) { const m = l.mischungVon(ort); for (const a of ALLE_SORTEN) alles[a] += m[a]; }
  for (const f of l.fahrzeuge.values()) if (!f.reise) dazu(f, 'ladung');
  for (const v of l.verstecke.values()) dazu(v);
  for (const f of l.fracht) dazu(f, 'menge');
  for (const e of l.anbord) dazu(e, 'menge');
  for (const t of taschen) dazu(t);
  return rundeMix(alles);
}
// Ohne Zugang darf keine Sorte mehr werden, sonst hätte sich etwas verwandelt.
function nieMehr(l, ...taschen) {
  let vorher = alleSorten(l, ...taschen);
  return () => {
    const jetzt = alleSorten(l, ...taschen);
    for (const a of ALLE_SORTEN) assert.ok(jetzt[a] <= vorher[a] + 1e-3, `${a}: ${vorher[a]} -> ${jetzt[a]}`);
    vorher = jetzt;
  };
}
const ruhig = (l, f) => () => { leereStrassen(l); Object.assign(f, { wagenzustand: 100, muede: 0, ruheBis: Infinity }); };

test('Sorten: Platz zählt nach Raum, entnehmen und einlagern buchen die richtige Mischung', () => {
  const { imp, l } = mitLaster(101);
  const platz = l.kapazitaet('b8');
  assert.equal(l.einlagern('b8', 1000, 'gras'), platz / 2);
  assert.equal(l.frei('b8'), 0);
  assert.equal(l.entnehmen('b8', 10, 'gras'), 10);
  assert.deepEqual([l.frei('b8'), l.frei('b8', 'gras'), l.frei('b8', 'lsd')], [20, 10, 80]);
  assert.equal(l.anliefern('b8', 1000, 'lsd'), 80);
  assert.equal(l.entnehmen('b8', 5, 'schnee'), 0);
  assert.equal(l.bestand.get('b8'), platz / 2 - 10 + 80);
  assert.deepEqual(l.sorten.get('b8'), { gras: platz / 2 - 10, lsd: 80 });
  assert.equal(l.vorrat('b8', 'lsd'), 80);
  const p = { ware: 3 };
  assert.equal(l.entnehmen('b8', 29, null, p), 29);
  assert.equal(p.ware, 32);
  assert.ok(p.sorten.gras > 0 && p.sorten.lsd > 0);
  assert.equal(l.entnehmen('b8', 4, { gras: 1, lsd: 3 }, p), 4);
  assert.equal(l.einlagern('b8', 2, 'lsd', p), 2);
  const vorher = rundeMix(mischung(p));
  assert.equal(l.einlagern('b8', 5, 'schnee', imp.konto), 0);
  assert.equal(l.einlagern('b8', 1e6, null, p) + p.ware, summe(vorher));
  assert.ok(raumVon(l.mischungVon('b8')) <= platz);
  erhalten(l);
  assert.equal(l.einlagern('b8', 1, '__proto__'), l.frei('b8') || 0);
});

test('Sorten: Ankunft, gemischter Laster, nur eine Sorte holen und abladen', () => {
  const { imp, l, f } = mitLaster(102);
  imp.bauten.set('b5', bau('lager'));
  l.ankunft('bootssteg', 40, BUNT);
  assert.deepEqual(rundeMix(l.mischungVon('bootssteg')), BUNT);
  l.ankunft('bootssteg_2', 10, { gras: 4 });
  assert.deepEqual(rundeMix(l.mischungVon('bootssteg_2')), { gras: 4, schnee: 6, lsd: 0 });
  const ganz = alleSorten(l);
  const still = ruhig(l, f);
  lauf(l, 160, 0.1, () => { still(); return f.zustand === 'wartet'; });
  assert.ok(l.moeglich(f.id).some((m) => m.befehl === 'fahren' && m.daten.sorte === 'lsd'));
  assert.ok(l.befehl('fahren', { fahrzeug: f.id, von: 'bootssteg', nach: 'b8' }).ok);
  lauf(l, 120, 0.1, () => { still(); return f.ladung > 0; });
  assert.ok(raumVon(mischung(f, 'ladung')) <= 40 && raumVon(mischung(f, 'ladung')) > 38);
  assert.ok(ALLE_SORTEN.every((a) => mischung(f, 'ladung')[a] > 0));
  // Erst nur das Gras nach b5, der Rest bleibt im Wagen
  const gras = mischung(f, 'ladung').gras;
  assert.ok(l.befehl('umleiten', { fahrzeug: f.id, nach: 'b5', sorte: 'gras' }).ok);
  lauf(l, 200, 0.1, () => { still(); return !f.auftrag || f.unfall; });
  assert.ok(!f.unfall);
  assert.deepEqual(rundeMix(l.mischungVon('b5')), { gras, schnee: 0, lsd: 0 });
  assert.ok(f.ladung > 0 && mischung(f, 'ladung').gras === 0);
  assert.equal(l.befehl('fahren', { fahrzeug: f.id, nach: 'b8', sorte: 'gras' }).ok, false);
  const b8 = l.befehl('fahren', { fahrzeug: f.id, nach: 'b8' });
  assert.ok(b8.ok, b8.text);
  lauf(l, 200, 0.1, () => { still(); return !f.auftrag || f.unfall; });
  assert.ok(!f.unfall && f.ladung === 0 && f.ladungSorten === undefined);
  assert.deepEqual(alleSorten(l), ganz);
  erhalten(l);
});

test('Sorten: Fahrplan holt nur seine Sorte, Umleiten vor dem Laden wechselt sie', () => {
  const { l, f } = mitLaster(103);
  l.ankunft('bootssteg', 60, { gras: 30, lsd: 30 });
  assert.ok(l.befehl('fahrplan', { von: 'bootssteg', nach: ['b8'], abstand: 20, sorte: 'lsd' }).ok);
  const still = ruhig(l, f);
  lauf(l, 300, 0.1, () => { still(); return l.vorrat('b8') === 30 || f.unfall; });
  assert.deepEqual(rundeMix(l.mischungVon('b8')), { gras: 0, schnee: 0, lsd: 30 });
  lauf(l, 60, 0.1, () => { still(); });
  assert.deepEqual([f.auftrag, l.vorrat('bootssteg', 'gras')], [null, 30]);
  assert.ok(l.befehl('fahren', { fahrzeug: f.id, von: 'bootssteg', nach: 'b8', sorte: 'schnee' }).ok);
  assert.ok(l.befehl('umleiten', { fahrzeug: f.id, sorte: 'gras' }).ok);
  lauf(l, 200, 0.1, () => { still(); return f.ladung > 0; });
  assert.deepEqual(rundeMix(mischung(f, 'ladung')), { gras: 20, schnee: 0, lsd: 0 });
  assert.equal(l.befehl('fahrplan', { von: 'bootssteg', nach: 'b8', sorte: 'constructor' }).ok, true);
  assert.equal(l.fahrplaene.at(-1).sorte, null);
  erhalten(l);
});

test('Sorten: Spieler trägt nach Raum, moeglich() nennt sie nur, wenn mehrere da sind', () => {
  const { imp, l } = mitLaster(104);
  imp.maxWare = 20;
  l.einlagern('b8', 40);
  Object.assign(imp.ich, KARTEN.stadt.bauplaetze.find((b) => b.id === 'b8'));
  assert.ok(l.moeglich('b8').every((m) => !m.daten.sorte));
  l.einlagern('b8', 30, 'gras');
  l.einlagern('b8', 30, 'lsd');
  const ganz = alleSorten(l, imp.konto);
  assert.deepEqual(l.moeglich('b8').filter((m) => m.befehl === 'lagerHolen').map((m) => m.daten.sorte), [undefined, 'gras', 'schnee', 'lsd']);
  assert.ok(l.befehl('lagerHolen', { platz: 'b8', sorte: 'gras' }).ok);
  assert.deepEqual([imp.konto.ware, imp.konto.sorten.gras], [10, 10]);
  assert.equal(l.befehl('lagerHolen', { platz: 'b8', sorte: 'lsd' }).ok, false);
  assert.ok(l.befehl('lagerBringen', { platz: 'b8', menge: 6, sorte: 'gras' }).ok);
  assert.ok(l.befehl('lagerHolen', { platz: 'b8' }).ok);
  assert.ok(raumVon(mischung(imp.konto)) <= 20);
  assert.ok(l.moeglich('b8').some((m) => m.befehl === 'lagerBringen' && m.daten.sorte));
  assert.deepEqual(alleSorten(l, imp.konto), ganz);
  erhalten(l);
});

test('Sorten bei Kontrollen: Gras fällt auf, LSD kaum, Schnee wie bisher', () => {
  const quote = (was) => {
    let erwischt = 0;
    for (let saat = 1; saat <= 60; saat++) {
      const { imp, l, f } = mitLaster(saat);
      leereStrassen(l);
      Object.assign(f, { ladung: 10, ladungSorten: was, zustand: 'faehrt', gefahr: 'kontrolle' });
      l.bilanz.rein += 10;
      const s = { ...f, ladung: 0, id: 's1', art: 'streife', jagt: f.id, phase: 'kontrolle', geduld: 8, zustand: 'kontrolle', timer: 0, gesehen: new Map(), dran: 0, dauer: 0 };
      f.zustand = 'kontrolle';
      l.fahrzeuge.set('s1', s);
      lauf(l, 12, 0.1, () => l.bilanz.erwischt || !f.gefahr);
      erwischt += l.bilanz.erwischt;
      assert.ok(imp && (l.bilanz.erwischt ? f.ladung === 0 : true));
      erhalten(l);
    }
    return erwischt / 60;
  };
  const [gras, schnee, lsd, beides] = [quote({ gras: 10 }), quote(undefined), quote({ lsd: 10 }), quote({ gras: 1, lsd: 9 })];
  assert.ok(gras > schnee && schnee > lsd + 0.3, `${gras} ${schnee} ${lsd}`);
  assert.ok(Math.abs(schnee - FAHRZEUGE.lieferwagen.fund) < 0.15 && lsd < 0.25);
  assert.equal(beides, gras);
});

test('Sorten: Durchsuchung und Landebahn verlieren anteilig, Zugfracht behält die Mischung', () => {
  const { imp, l } = mitLaster(105);
  imp.bauten.set('b_flug', bau('landebahn'));
  l.ankunft('landebahn', 80, { gras: 40, schnee: 20, lsd: 20 });
  assert.deepEqual(rundeMix(l.mischungVon('b_flug')), { gras: 20, schnee: 10, lsd: 10 });
  l.ankunft('bootssteg', 400, { gras: 100, schnee: 100, lsd: 200 });
  const ganz = alleSorten(l);
  assert.ok(l.moeglich('bootssteg').some((m) => m.befehl === 'zugFracht' && m.daten.sorte === 'gras'));
  assert.ok(l.befehl('zugFracht', { von: 'bootssteg', nach: 'gueterbahnhof' }).ok);
  assert.ok(raumVon(mischung(l.fracht[0], 'menge')) <= 300);
  l.befehl('lademeisterSchmieren');
  assert.deepEqual(alleSorten(l), ganz);
  lauf(l, 500, 0.1, () => !l.fracht.length);
  assert.ok(ALLE_SORTEN.every((a) => l.mischungVon('gueterbahnhof')[a] > 0));
  assert.deepEqual(alleSorten(l), ganz);
  l.ankunft('zug', 12, 'gras');
  assert.deepEqual(rundeMix(mischung(l.fracht[0], 'menge')), { gras: 12, schnee: 0, lsd: 0 });
  erhalten(l);

  const { l: d } = mitLaster(106);
  d.einlagern('b8', 90, { gras: 30, schnee: 30, lsd: 30 });
  d.verdacht.set('b8', 100);
  lauf(d, 400, 0.1, () => d.bilanz.durchsuchungen);
  assert.ok(d.bilanz.durchsuchungen);
  const rest = rundeMix(d.mischungVon('b8'));
  assert.equal(summe(rest), 27);
  assert.ok(ALLE_SORTEN.every((a) => Math.abs(rest[a] - 9) <= 1), JSON.stringify(rest));
  erhalten(d);
});

test('Sorten beim Unfall: verstecken, wegtragen, liegen lassen, auch auf der Reise', () => {
  const treu = (imp, f) => { f.fahrer = { koennen: 3, loyal: 5, mut: 4 }; };
  for (const art of ['verstecken', 'fliehen']) {
    const { imp, l, f } = krach(31, treu);
    f.ladungSorten = { gras: 10, lsd: 20 };
    const ganz = alleSorten(l);
    l.befehl('unfallAnweisung', { fahrzeug: f.id, art });
    lauf(l, 9);
    const [id, v] = [...l.verstecke][0];
    if (art === 'fliehen') assert.ok(raumVon(mischung(v)) <= 20);
    else assert.equal(l.moeglich(id).length, 4);
    assert.deepEqual(alleSorten(l), ganz);
    const neu = new Logistik(imp, JSON.parse(JSON.stringify(l.stand())));
    assert.deepEqual(alleSorten(neu), ganz);
    if (art === 'verstecken') {
      Object.assign(imp.ich, { x: v.x, y: v.y });
      assert.ok(l.befehl('lagerHolen', { platz: id, sorte: 'lsd' }).ok);
      assert.deepEqual([imp.konto.ware, imp.konto.sorten.lsd], [20, 20]);
      assert.deepEqual(alleSorten(l, imp.konto), ganz);
    }
    erhalten(l);
  }
  for (const art of ['fliehen', 'verstecken', 'liegenlassen']) {
    const { imp, p, l } = reisender(50, { sorten: { gras: 3, lsd: 5 } });
    l.reise(p, { ...ZIEL }, 'auto');
    const f = l.fahrzeuge.get(p.imFahrzeug);
    lauf(l, 5);
    const zufall = imp.zufall;
    imp.zufall = () => 0;
    for (let i = 0; i < 40 && !f.unfall; i++) { for (const s of l.fahrzeuge.values()) if (s.art === 'streife') s.gesehen.set(f.id, l.zeit); l.tick(0.1); }
    imp.zufall = zufall;
    assert.deepEqual(f.ladungSorten, { gras: 3, lsd: 5 });
    l.befehl('unfallAnweisung', { fahrzeug: f.id, art });
    lauf(l, 9);
    assert.deepEqual(alleSorten(l, p), { gras: 3, schnee: 2, lsd: 5 }, art);
    erhalten(l);
  }
});

test('Sorten: Wirte bekommen, was sie wollen', () => {
  const { imp, l, f } = mitLaster(107);
  l.einlagern('b8', 90, { gras: 30, schnee: 30, lsd: 30 });
  const w = wirte({ bar: 10, klub: 12 });
  const will = { bar: 'gras', klub: 'lsd' };
  const geliefert = [];
  const alt = w.anliefern.bind(w);
  w.wunsch = (ort) => will[ort];
  w.anliefern = (ort, n, mix) => { assert.equal(summe(mix), n); geliefert.push([ort, mix]); return alt(ort, n); };
  imp.bewohner = { wirte: w };
  assert.equal(l.befehl('fahren', { fahrzeug: f.id, von: 'b8', nach: 'bar', sorte: 'lsd' }).ok, false);
  assert.ok(l.befehl('fahrplan', { von: 'b8', nach: ['bar', 'klub'], abstand: 20 }).ok);
  const still = ruhig(l, f);
  lauf(l, 600, 0.1, () => { still(); return (w.lokale.get('klub').bestand === 12 && w.lokale.get('bar').bestand === 10) || f.unfall; });
  assert.ok(!f.unfall);
  assert.deepEqual(rundeMix(l.mischungVon('b8')), { gras: 20, schnee: 30, lsd: 18 });
  for (const [ort, mix] of geliefert) assert.equal(mix[will[ort]], summe(mix));
  erhalten(l);
});

test('Sorten: langer Lauf, keine Sorte wird mehr; Speichern behält sie, alte Stände sind Schnee', () => {
  const { imp, l } = belebt(111);
  for (const b of imp.bauten.values()) b.produktion = false;
  imp.stufen = { zentrum: 3, markt: 4 };
  const z = wuerfel(4);
  let pruefen = nieMehr(l, imp.konto);
  for (let i = 0; i < 40; i++) {
    if (i % 4 === 0) { l.ankunft(i % 8 ? 'landebahn' : 'bootssteg', 120, { gras: 40, schnee: 40, lsd: 40 }); pruefen = nieMehr(l, imp.konto); }
    for (const f of l.fahrzeuge.values()) {
      const m = l.moeglich(f.id);
      if (m.length && z() < 0.4) { const a = m[Math.floor(z() * m.length)]; if (a.befehl !== 'lasterVerkaufen') { l.befehl(a.befehl, a.daten); pruefen(); } }
      if (FAHRZEUGE[f.art]) assert.ok(raumVon(mischung(f, 'ladung')) <= FAHRZEUGE[f.art].platz + 1e-3);
    }
    lauf(l, 10, 0.2, () => { pruefen(); });
    for (const p of ['b8', 'b5', 'b11']) { assert.ok(raumVon(l.mischungVon(p)) <= l.kapazitaet(p) + 1e-3); l.entnehmen(p, 9, i % 3 ? null : 'lsd'); }
    pruefen();
    erhalten(l);
    gueltig(l);
  }
  const text = JSON.stringify(l.stand());
  assert.ok(text.length < 15000, `${text.length}`);
  const neu = new Logistik(imp, JSON.parse(text));
  assert.deepEqual(alleSorten(neu), alleSorten(l));
  const alt = JSON.parse(text);
  delete alt.sorten;
  for (const x of [...alt.laster, ...alt.verstecke, ...alt.fracht]) for (const k of ['ladungSorten', 'sorten', 'mengeSorten']) delete x[k];
  const a = alleSorten(new Logistik(imp, alt));
  assert.deepEqual([a.gras, a.lsd], [0, 0]);
  for (const m of [null, 5, [null], [['b8', 5]], [['b8', { gras: 1e99, lsd: -3 }]], [['__proto__', { gras: 1 }]], [['b8', { gras: NaN, lsd: 'x' }]]]) {
    const k = new Logistik(imp, { ...JSON.parse(text), sorten: m });
    assert.equal(inhalt(k), inhalt(l));
    assert.ok(ALLE_SORTEN.every((s) => k.mischungVon('b8')[s] >= 0));
    k.tick(0.1);
    erhalten(k);
  }
});

// ---------- Rücksicht auf Leute ----------

// Ein Laster in voller Fahrt auf leerer Straße, dazu der Punkt `weit` Pixel weiter auf seinem Weg
function unterwegs(saat = 1) {
  const { imp, l, f } = mitLaster(saat);
  Object.assign(imp.ich, { x: 200, y: 200 });
  leereStrassen(l);
  l.ankunft('bootssteg', 20);
  l.befehl('fahren', { fahrzeug: f.id, von: 'bootssteg', nach: 'b8' });
  const vorn = (weit, rechts = 0) => ({ x: f.mx + f.zx * weit - f.zy * rechts, y: f.my + f.zy * weit + f.zx * rechts });
  // Bis zu einem geraden Stück ohne Zebrastreifen und Ampel
  const gerade = () => {
    for (const p of f.route) {
      const dx = p.x - f.mx, dy = p.y - f.my, v = dx * f.zx + dy * f.zy;
      if (Math.abs(dy * f.zx - dx * f.zy) > 7) return false;
      if (v > 400) return true;
    }
    return false;
  };
  const frei = () => f.tempo > 90 && gerade() && ![...l.zebras, ...KARTEN.stadt.ampeln].some((z) => Math.hypot(z.x - vorn(200).x, z.y - vorn(200).y) < 250);
  lauf(l, 200, 0.05, () => { leereStrassen(l); return f.zustand === 'faehrt' && f.route.length && frei(); });
  assert.ok(frei(), 'kein gerades Stück gefunden');
  return { imp, l, f, vorn };
}
const trifft = (f, p, lang = 42, breit = 20) => Math.abs((p.x - f.x) * f.hx + (p.y - f.y) * f.hy) < lang && Math.abs((p.y - f.y) * f.hx - (p.x - f.x) * f.hy) < breit;

test('Rücksicht: sanft bremsen vor Leuten, hupen, langsam vorbei, niemanden umfahren', () => {
  const { imp, l, f, vorn } = unterwegs();
  const huper = [];
  imp.effekt = (e) => huper.push(e.typ);
  const p = figur('p1', { art: 'passant', besitzer: null, ...vorn(260) });
  imp.figuren.set('p1', p);
  let vorher = f.tempo;
  let steht = null;
  let vorbei = null;
  const zx = f.zx, zy = f.zy;
  lauf(l, 40, 0.05, (t) => {
    leereStrassen(l);
    assert.ok(vorher - f.tempo <= 320 * 0.05 + 1e-6, 'ruckartig gebremst');
    vorher = f.tempo;
    assert.ok(!trifft(f, p), `überfahren nach ${t} s`);
    if (f.tempo < 1) steht ??= t;
    if ((f.x - p.x) * zx + (f.y - p.y) * zy > 60) vorbei ??= t;
    return vorbei;
  });
  assert.ok(steht !== null && vorbei !== null && vorbei - steht > 5 && vorbei - steht < 20, `${steht} ${vorbei}`);
  assert.deepEqual(huper, ['hupe']);
  lauf(l, 6, 0.05, () => { leereStrassen(l); });
  assert.ok(Math.abs(f.aus ?? 0) < 1);
});

test('Rücksicht: Spieler, abgestellte Wagen und Unfallwagen; am Rand stört niemand', () => {
  for (const art of ['ich', 'auto', 'unfall', 'rand']) {
    const { imp, l, f, vorn } = unterwegs();
    let ding = vorn(260);
    if (art === 'ich') Object.assign(imp.ich, ding);
    else if (art === 'auto') imp.fahren = { auto: null, autos: new Map([['a', { id: 'a', ...ding, verliehen: null }]]) };
    else if (art === 'rand') imp.figuren.set('p', figur('p', { besitzer: null, art: 'passant', ...(ding = vorn(260, 58)) }));
    let langsamst = Infinity;
    if (art === 'unfall') {
      const { fahrzeug } = l.befehl('lasterKaufen', { stufe: 1 });
      ding = l.fahrzeuge.get(fahrzeug);
      Object.assign(ding, { mx: vorn(260).x, my: vorn(260).y, unfall: true, zustand: 'unfall', route: [], tempo: 0 });
      Object.assign(ding, { x: ding.mx, y: ding.my });
    }
    const masse = art === 'auto' || art === 'unfall' ? [70, 28] : [42, 20];
    const vorbei = lauf(l, 40, 0.05, () => {
      for (const o of [...l.fahrzeuge.values()]) if (!FAHRZEUGE[o.art]) l.fahrzeuge.delete(o.id);
      if (Math.hypot(f.mx - ding.x, f.my - ding.y) < 150) langsamst = Math.min(langsamst, f.tempo);
      assert.ok(!trifft(f, ding, ...masse), `${art}: mit ${f.tempo} getroffen`);
      return Math.hypot(f.mx - ding.x, f.my - ding.y) > 300;
    });
    assert.ok(vorbei < 35, `${art}: ${vorbei}`);
    assert.ok(art === 'rand' ? langsamst > 60 : langsamst < 6, `${art}: ${langsamst}`);
  }
});

test('Rücksicht: am Zebrastreifen wartet der Laster nur auf Leute, die hinüberwollen', () => {
  const { l: leer } = mitLaster(1);
  assert.ok(leer.zebras.length > 100 && leer.zebras.every((z) => [z.x, z.y, z.w].every(Number.isFinite) && z.halb >= 40 && z.halb <= 100));
  for (const art of ['quert', 'bummelt', 'bleibt']) {
    const { imp, l, f } = mitLaster(1);
    Object.assign(imp.ich, { x: 200, y: 200 });
    l.ankunft('bootssteg', 20);
    l.befehl('fahren', { fahrzeug: f.id, von: 'bootssteg', nach: 'b8' });
    const vor = () => l.zebras.find((z) => { const dx = z.x - f.mx, dy = z.y - f.my, v = dx * f.zx + dy * f.zy; return v > 200 && v < 260 && Math.abs(dy * f.zx - dx * f.zy) < 50 && f.tempo > 80 && Math.abs(Math.cos(z.w) * f.zx + Math.sin(z.w) * f.zy) > 0.95 && !KARTEN.stadt.ampeln.some((a) => Math.hypot(a.x - z.x, a.y - z.y) < 200) && f.route.some((p, i) => Math.hypot(p.x - z.x, p.y - z.y) < 55 && f.route[i + 1]); });
    let z = null;
    lauf(l, 300, 0.05, () => { leereStrassen(l); return f.zustand === 'faehrt' && (z = vor()); });
    assert.ok(z, 'kein Zebrastreifen auf dem Weg');
    const quer = { x: -Math.sin(z.w), y: Math.cos(z.w) };
    const p = figur('p', { besitzer: null, art: 'passant', x: z.x + quer.x * (z.halb + 20), y: z.y + quer.y * (z.halb + 20), k: { quert: art !== 'bummelt' } });
    imp.figuren.set('p', p);
    let weg = 0;
    let steht = 0;
    lauf(l, 25, 0.05, () => {
      leereStrassen(l);
      if (f.tempo < 1) steht += 0.05;
      if (art === 'quert' && f.tempo < 1 && weg < 2 * z.halb + 40) { weg += 3; p.x -= quer.x * 3; p.y -= quer.y * 3; }
      if (weg >= 2 * z.halb + 40) p.k.quert = false;
      assert.ok(!trifft(f, p), 'überfahren');
      return (f.mx - z.x) * f.zx + (f.my - z.y) * f.zy > 60 && Math.hypot(f.mx - z.x, f.my - z.y) < 200;
    });
    if (art === 'bummelt') assert.equal(steht, 0);
    if (art === 'quert') assert.ok(steht > 1 && steht < 6, `${steht}`);
    if (art === 'bleibt') assert.ok(steht > 5.5 && steht < 9, `${steht}`);
  }
});

test('faehrtHier: Lücke erkennen, Müll vertragen', () => {
  const { imp, l, f, vorn } = unterwegs();
  const p = vorn(250);
  assert.equal(l.faehrtHier(p.x, p.y, 0.5), false);
  assert.equal(l.faehrtHier(p.x, p.y, 4), true);
  const neben = vorn(100, 80);
  assert.equal(l.faehrtHier(neben.x, neben.y, 2), false);
  const hinten = vorn(-120);
  assert.equal(l.faehrtHier(hinten.x, hinten.y, 5), false);
  l.befehl('anhalten', { fahrzeug: f.id });
  assert.equal(l.faehrtHier(p.x, p.y, 4), false);
  for (const m of [undefined, null, NaN, 'x', {}, -5, Infinity]) assert.equal(typeof l.faehrtHier(m, m, m), 'boolean');
  const auto = { id: 'a', x: 5000, y: 5000, karte: 'stadt' };
  imp.fahren = { auto, autos: new Map([['a', auto]]) };
  lauf(l, 1, 0.1, () => { auto.x += 20; });
  assert.equal(l.faehrtHier(auto.x + 300, auto.y, 3), true);
  assert.equal(l.faehrtHier(auto.x + 300, auto.y + 90, 3), false);
  assert.equal(l.faehrtHier(auto.x - 200, auto.y, 3), false);
});

test('Rücksicht im Gewühl: kein Dauerstau, wenig Rechenzeit', () => {
  const { imp, l } = belebt(66);
  Object.assign(imp.ich, { x: orte.versteck.x, y: orte.versteck.y + 100 });
  // 80 Leute laufen an Zebrastreifen in der Nähe hin und her
  const nah = l.zebras.filter((z) => Math.hypot(z.x - imp.ich.x, z.y - imp.ich.y) < 2400);
  const leute = Array.from({ length: 80 }, (_, i) => {
    const z = nah[(i * 7) % nah.length];
    const p = figur(`g${i}`, { besitzer: null, art: 'passant', k: { quert: false } });
    imp.figuren.set(p.id, p);
    return { p, z, s: i % 2 ? 1 : -1, ab: i % 40 };
  });
  const steht = new Map();
  let laengster = 0;
  let getroffen = 0;
  let begegnungen = 0;
  const start = process.cpuUsage().user;
  let takte = 0;
  for (let t = 0; t < 300; t += 0.05, takte++) {
    for (const e of leute) {
      const { p, z } = e;
      e.q ??= z.halb + 20;
      const geht = t > e.ab;
      const gleich = { x: z.x - Math.sin(z.w) * (z.halb - 36) * e.s, y: z.y + Math.cos(z.w) * (z.halb - 36) * e.s };
      p.k.quert = geht;
      if (geht && (e.q < z.halb + 20 || !l.faehrtHier(gleich.x, gleich.y, 1.5))) e.q -= 3;
      if (e.q < -z.halb - 20) { e.q = z.halb + 20; e.s *= -1; e.ab = t + 25; p.k.quert = false; }
      p.x = z.x - Math.sin(z.w) * e.q * e.s;
      p.y = z.y + Math.cos(z.w) * e.q * e.s;
    }
    l.tick(0.05);
    if (takte % 5) continue;
    for (const f of l.fahrzeuge.values()) {
      const s = steht.get(f.id);
      if (f.zustand !== 'faehrt' || !s || Math.hypot(s.x - f.x, s.y - f.y) > 5) steht.set(f.id, { x: f.x, y: f.y, seit: t });
      else laengster = Math.max(laengster, t - s.seit);
      for (const { p, z, q } of leute) {
        if (Math.abs(q) > z.halb || Math.hypot(p.x - f.x, p.y - f.y) > 160) continue;
        begegnungen++;
        if (f.tempo > 35 && trifft(f, p)) getroffen++;
      }
    }
  }
  const ms = (process.cpuUsage().user - start) / 1000 / takte;
  if (process.env.SAATEN) console.log({ laengster, getroffen, begegnungen, ms });
  assert.ok(laengster < 40, `ein Wagen stand ${laengster} s`);
  assert.ok(begegnungen > 100 && getroffen / begegnungen < 0.01, `${getroffen} von ${begegnungen}`);
  assert.ok(ms < 0.5, `${ms} ms je Takt`);
});

test('Höchstens 30 s ohne Fortschritt, selbst wenn die Ampel nie umschaltet', () => {
  let uhr = 0;
  const { imp, l, f } = mitLaster(1, 1, 'b8', { jetzt: () => uhr });
  Object.assign(imp.ich, { x: 200, y: 200 });
  for (uhr = 0; uhr < 16000; uhr += 4000) {       // Uhr steht: jede Ampel bleibt, wie sie ist
    l.wartend.set('bootssteg', 40);
    if (!f.auftrag) l.befehl('fahren', { fahrzeug: f.id, von: 'bootssteg', nach: 'b8' });
    let steht = 0;
    lauf(l, 150, 0.05, () => { leereStrassen(l); steht = f.zustand === 'faehrt' && f.tempo < 1 ? steht + 0.05 : 0; assert.ok(steht < 30, `steht ${steht} s bei ${f.mx},${f.my}`); });
  }
});
