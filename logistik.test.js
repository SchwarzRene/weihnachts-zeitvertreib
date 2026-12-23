import test from 'node:test';
import assert from 'node:assert/strict';
import { Logistik, FAHRZEUGE, SICHT, kontrollChance } from './logistik.js';
import { KARTEN, strassenpunkt } from './welt.js';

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
    ich: { id: 'ich', x: 2976, y: 1620, karte: 'stadt' },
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
  for (const f of l.fahrzeuge.values()) n += f.ladung;
  return n;
};
const erhalten = (l) => assert.equal(l.bilanz.rein + l.bilanz.erzeugt, l.bilanz.raus + l.bilanz.verloren + inhalt(l), 'Ware geht verloren oder entsteht aus dem Nichts');
const gueltig = (l) => {
  for (const f of l.fahrzeuge.values()) {
    for (const k of ['x', 'y', 'mx', 'my', 'zx', 'zy', 'tempo', 'spur', 'ladung', 'timer']) assert.ok(Number.isFinite(f[k]), `${f.art}.${k} = ${f[k]}`);
    assert.ok(f.ladung >= 0 && f.x > -100 && f.x < 5700 && f.y > -100 && f.y < 4400);
    assert.ok(['faehrt', 'wartet', 'kontrolle', 'flucht', 'laedt'].includes(f.zustand));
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
  let hin = 0;
  let naechste = 0;
  const dt = 0.2;
  for (let t = 0, i = 0; t < minuten * 60; t += dt, i++) {
    if (t >= naechste) {
      naechste += 80;
      const n = Math.max(0, Math.min(110, 400 - l.vorrat('bootssteg')));
      if (n && imp.zahlen(n * PREIS.ein, 'beides')) l.ankunft('bootssteg', n);
    }
    l.tick(dt);
    if (i % 5) continue;
    imp.konto.fahndung = Math.max(0, imp.konto.fahndung - 0.06);
    for (const [v, h] of imp.hitze) imp.hitze.set(v, Math.max(0, h - 0.03));
    // Dealer holen ab, wo am meisten liegt
    const voll = plaetze.reduce((a, b) => (l.vorrat(b) > l.vorrat(a) ? b : a));
    hoechster = Math.max(hoechster, ...l.verdacht.values());
    const raus = l.entnehmen(voll, i % 25 ? 1 : 2);
    verkauft += raus;
    imp.gutschreiben(raus * PREIS.aus);
    if ([...l.fahrzeuge.values()].filter((f) => FAHRZEUGE[f.art]).length < 3) l.befehl('lasterKaufen', { stufe: 1 });
    if (art === 'gelenkt') hin += lenken(l);
  }
  erhalten(l);
  gueltig(l);
  const wagen = [...l.fahrzeuge.values()].filter((f) => FAHRZEUGE[f.art]).length;
  return { gewinn: imp.konto.geld + imp.konto.bank - start + (wagen * 2500 + autos - 7500), verkauft, hoechster, befehle: hin, ...l.bilanz };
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
    const laeufe = saaten.map((s) => simuliere(art, s));
    mittel[art] = Object.fromEntries(Object.keys(laeufe[0]).map((k) => [k, Math.round(laeufe.reduce((a, r) => a + r[k], 0) / laeufe.length)]));
    mittel[art].schlechtester = Math.min(...laeufe.map((r) => r.gewinn));
  }
  return mittel;
}

test('Simulation über 60 Minuten: gelenkt vor verteilt vor gierig', () => {
  const m = vergleich(process.env.SAATEN ? Array.from({ length: +process.env.SAATEN }, (_, i) => i + 1) : [1, 2, 3]);
  if (process.env.SAATEN) console.table(m);
  assert.ok(m.gelenkt.gewinn > m.verteilt.gewinn * 1.1, `gelenkt ${m.gelenkt.gewinn}, verteilt ${m.verteilt.gewinn}`);
  assert.ok(m.verteilt.gewinn > m.gierig.gewinn * 1.2, `verteilt ${m.verteilt.gewinn}, gierig ${m.gierig.gewinn}`);
  assert.ok(m.gierig.gewinn > 0, 'gierig ist hart, aber nicht hoffnungslos');
  assert.ok(m.gierig.durchsuchungen > m.verteilt.durchsuchungen);
});
