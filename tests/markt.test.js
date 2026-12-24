// node --test markt.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { AUSBAU, LIEFERANTEN, Markt, PARZELLEN, VIERTEL, vorgabe } from '../spiel/handel/markt.js';
import { KARTEN } from '../spiel/stadt/welt.js';

function wuerfeln(saat) { return () => { saat = (saat + 0x6d2b79f5) | 0; let t = Math.imul(saat ^ (saat >>> 15), 1 | saat); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Kleinste Welt, die der Markt braucht. Zählt Geld, Ware und Meldungen mit. */
class Welt {
  constructor(saat = 1, mehr = {}, stand = null) {
    Object.assign(this, { name: 'Anna', saat: `s${saat}`, tagDauer: 480, zeit: 0, start: 1.7e12 + saat * 7.7e6, konto: { geld: 1e6, bank: 1e6, lagerGeld: 1e6, ware: 0, lagerWare: 0, fahndung: 0, ruf: 0, tag: 1, tageszeit: 0.3 }, markt: 1, figuren: new Map(), listen: { eigene: [] }, fremde: new Map(),
      hitze: new Map(VIERTEL.map((v) => [v, 0])), gebiete: new Map(KARTEN.stadt.viertel.filter((v) => VIERTEL.includes(v.id)).map((v) => [v.id, { besitzer: v.rivale ?? null }])), wut: new Map([['vipern', 0], ['krone', 0], ['docks', 0]]), wege: { boot: 0, flugzeug: 0 }, gunst: {}, bauten: new Map(), maxWare: 40, meldungen: [], gezaehlt: {}, orte: null, zufall: wuerfeln(saat),
      logistik: { ankunft: () => false, kundschaft: () => 1 } }, mehr);
    this.ich = { id: 'ich', art: 'spieler', karte: 'stadt', x: 0, y: 0 }; this.nr = 0;
    this.umsatz = 0; this.verkauft = 0;
    this.markt_ = new Markt(this, stand);
  }
  jetzt = () => this.start + this.zeit * 1000;
  nahe(o) { return this.orte === null || this.orte === o; }
  einsatzstufe(v) { const h = this.hitze.get(v); return h >= 92 ? 4 : h >= 75 ? 3 : h >= 55 ? 2 : h >= 30 ? 1 : 0; }
  zahlen(n, a) { const t = a === 'bank' ? 'bank' : 'geld'; if (!(this.konto[t] >= n)) return false; this.konto[t] -= n; return true; }
  gutschreiben(n, a) { this.konto[a === 'bank' ? 'bank' : 'geld'] += n; }
  melden(t) { this.meldungen.push(t); }
  zaehlen(t, n) { this.gezaehlt[t] = (this.gezaehlt[t] ?? 0) + n; }
  hitzePlus(v, n) { this.hitze.set(v, Math.min(100, Math.max(0, this.hitze.get(v) + n))); }
  fahndungPlus(n) { this.konto.fahndung = Math.min(100, Math.max(0, this.konto.fahndung + n)); }
  neu(art, mehr = {}) { const f = { id: `n${++this.nr}`, name: `P${this.nr}`, art, besitzer: 'ich', karte: 'stadt', x: 0, y: 0, leben: 100, stimmung: 60, ware: 0, geld: 0, lohn: 23, werte: { verkauf: 2.5, kampf: 2, tempo: 3, loyalitaet: 3 }, merkmale: [], auftrag: { typ: 'warten' }, k: {}, ...mehr }; this.figuren.set(f.id, f); this.listen.eigene.push(f); return f; }
  fragen(v) { const o = KARTEN.stadt.viertel.find((x) => x.id === v), z = this.zeit; this.ich.x = o.x + o.b / 2; this.ich.y = o.y + o.h / 2; this.zeit += 30; const r = this.markt_.befehl('kundenFragen', {}); this.zeit = z; return r; }
  dealer(v) { return this.neu('dealer', { auftrag: { typ: 'verkaufen', viertel: v }, k: { amPlatz: true } }); }
  verkaufSekunde() {
    const dichte = {};
    for (const f of this.listen.eigene) if (f.art === 'dealer') dichte[f.auftrag.viertel] = (dichte[f.auftrag.viertel] ?? 0) + 1;
    for (const f of this.listen.eigene) if (f.art === 'dealer') {
      const v = f.auftrag.viertel, r = this.markt_.absatz(v, f, 1);
      if (!r.menge) continue;
      f.ware -= r.verbrauch; const lohn = 23 + Math.max(0, this.hitze.get(v) - 40) / 8, g = r.menge * r.preis * (1 - lohn / 100);
      this.umsatz += g; this.verkauft += r.menge; f.umsatz = (f.umsatz ?? 0) + g; f.stueck = (f.stueck ?? 0) + r.menge;
      this.hitzePlus(v, r.menge * 0.055 * (1 + 0.15 * (dichte[v] - 1))); this.konto.fahndung = Math.min(100, this.konto.fahndung + r.menge * 0.05 * 0.95);
    }
    for (const [v, h] of this.hitze) this.hitzePlus(v, -(0.004 + h * 0.00042) * 1.05 + (['vipern', 'krone'].includes(this.gebiete.get(v).besitzer) ? 0.005 : 0));
    this.konto.fahndung = Math.max(0, this.konto.fahndung - 0.03);
  }
  laufen(sek, jeSekunde = null, jeTag = null) {
    for (let i = 0; i < sek; i++) {
      this.zeit++; const tz = this.konto.tageszeit + 1 / this.tagDauer; this.nacht = tz < 0.22 || tz > 0.86;
      this.markt_.tick(1); this.verkaufSekunde(); jeSekunde?.(this);
      this.konto.tageszeit = tz;
      if (tz >= 1) { this.konto.tageszeit -= 1; this.konto.tag++; this.markt = Math.round(Math.min(1.25, Math.max(0.8, this.markt + (this.zufall() - 0.5) * 0.24 + (1 - this.markt) * 0.4)) * 100) / 100; this.markt_.neuerTag(); jeTag?.(this); }
    }
    return this;
  }
}

const EINWOHNER = 1215;
const hin = (w, id) => { const p = PARZELLEN.get(id); Object.assign(w.ich, { karte: p.karte, x: p.x, y: p.y }); };
const FELD = [...PARZELLEN].find(([, p]) => p.karte === 'plantage')[0], FELD2 = [...PARZELLEN].filter(([, p]) => p.karte === 'plantage')[1][0];
const fuellen = (w) => { for (const f of w.listen.eigene) if (f.art === 'dealer' && f.ware < 10) { f.ware += 10; w.gegeben = (w.gegeben ?? 0) + 10; } };
const anteile = (m, v) => m.stand().viertel[v].n;
const summe = (o) => Object.values(o).reduce((a, b) => a + b, 0);
/** Findet NaN, Infinity und undefined-Zahlen in allem, was gespeichert oder gezeigt wird. */
function heil(x, weg = '') {
  if (typeof x === 'number') assert.ok(Number.isFinite(x), `${weg} = ${x}`);
  else if (x instanceof Map) for (const [k, y] of x) heil(y, `${weg}.${k}`);
  else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) if (k !== 'imperium') heil(y, `${weg}.${k}`);
}
const pruefen = (w) => { const m = w.markt_; heil(m, 'markt'); heil(m.stand(), 'stand'); heil(w.konto, 'konto'); for (const n of Object.values(w.konto)) assert.ok(n >= -1e-6); for (const v of VIERTEL) for (const n of Object.values(anteile(m, v))) assert.ok(n >= 0); };
const oeffentlich = (m) => JSON.stringify(Object.entries(m).filter(([k]) => k !== 'imperium').map(([k, x]) => [k, x instanceof Map ? [...x] : x]));

test('Lieferanten: Vorrat sinkt, wird teurer, wächst nach, Stammkunden bekommen die Reserve', () => {
  const w = new Welt(1), m = w.markt_, voll = m.einkauf('hafen', 5);
  assert.equal(voll.moeglich, 5);
  assert.ok(Math.abs(voll.summe - voll.preis * 5) < 0.01);
  assert.equal(m.entnehmen('hafen', LIEFERANTEN.hafen.max - 30), LIEFERANTEN.hafen.max - 30);
  assert.ok(m.einkauf('hafen', 5).preis > voll.preis);
  const rest = m.einkauf('hafen', 500).moeglich;
  assert.ok(rest < 30 && rest > 0);
  assert.ok(m.einkauf('hafen', 500, { aufpreis: true }).moeglich > rest, 'mehr zahlen öffnet die Reserve');
  m.beziehung.hafen = 60;
  assert.ok(m.einkauf('hafen', 500).moeglich > rest);
  w.laufen(480);
  assert.equal(m.lieferanten.get('hafen').vorrat, LIEFERANTEN.hafen.max);
  assert.equal(m.einkauf('gross', 5).moeglich, 0, 'Mindestmenge');
  assert.equal(m.einkauf('__proto__', 5).moeglich, 0);
  assert.equal(m.entnehmen('gross', 1e9), LIEFERANTEN.gross.max);
  assert.equal(m.entnehmen('gross', 1), 0);
});

test('einkaufen: nah, bar, nur was in die Taschen passt, nichts geht verloren', () => {
  const w = new Welt(2), m = w.markt_;
  w.orte = 'kontakt';
  assert.equal(m.befehl('einkaufen', { lieferant: 'gross', menge: 20 }).ok, false);
  const geld = w.konto.geld, r = m.befehl('einkaufen', { menge: 500 });
  assert.equal(r.ok, true, r.text);
  assert.equal(w.konto.ware, 20, 'höchstens 2 kg auf einmal');
  w.konto.ware = 40;
  assert.ok(Math.abs(geld - w.konto.geld - r.preis) < 0.01);
  assert.equal(m.befehl('einkaufen', { menge: 1 }).ok, false);
  w.konto.geld = 0; w.konto.ware = 0;
  const da = m.lieferanten.get('hafen').vorrat;
  assert.equal(m.befehl('einkaufen', { menge: 1 }).ok, false);
  assert.equal(m.lieferanten.get('hafen').vorrat, da);
  assert.equal(m.befehl('fliegen', {}), null);
  assert.equal(m.befehl('toString', {}), null);
});

test('Kunden: Summe je Viertel bleibt gleich, neue kommen erst mit Dealern', () => {
  const w = new Welt(3), m = w.markt_;
  w.laufen(240);
  assert.ok(m.anzahlKunden <= 6, `${m.anzahlKunden}`);
  for (const v of ['markt', 'siedlung', 'villen']) { w.dealer(v); w.dealer(v); }
  w.laufen(2400, fuellen);
  let alle = 0;
  for (const v of VIERTEL) alle += summe(anteile(m, v));
  assert.ok(Math.abs(alle - EINWOHNER) < 0.1, `${alle}`);
  assert.ok(m.kunden.get('siedlung').ich > 8, `${m.kunden.get('siedlung').ich}`);
  assert.ok([...m.kunden.values()].every((k) => Object.keys(k).join() === 'ich'));
  pruefen(w);
});

test('Ware: verkauft wird nur, was da ist, und die Güte bestimmt den Verbrauch', () => {
  for (const stufe of [1, 2, 3]) {
    const w = new Welt(4), m = w.markt_;
    m.befehl('qualitaetSetzen', { stufe });
    for (let i = 0; i < 3; i++) w.dealer('altstadt');
    w.laufen(1500, fuellen);
    const rest = w.listen.eigene.reduce((a, f) => a + f.ware, 0), je = { 1: 0.75, 2: 1, 3: 1.25 }[stufe];
    assert.ok(w.verkauft > 100, `${w.verkauft}`);
    assert.ok(Math.abs(w.gegeben - rest - w.verkauft * je) < 0.01);
    assert.ok(w.listen.eigene.every((f) => f.ware >= 0));
  }
  const w = new Welt(4);
  assert.deepEqual(w.markt_.absatz('umland', w.dealer('altstadt'), 1), { menge: 0, preis: 0, verbrauch: 0 });
  assert.equal(w.markt_.absatz('altstadt', null, 1).menge, 0);
});

/** Kunden nach einem Preissprung, im Verhältnis zu vorher. Mittlerer Wert aus mehreren Städten. */
function sprung(faktor) {
  const nach = [], spaeter = [];
  for (let s = 1; s <= 7; s++) {
    const w = new Welt(s), m = w.markt_;
    const takt = () => { fuellen(w); w.markt = 1; };
    for (let i = 0; i < 3; i++) w.dealer('altstadt');
    w.laufen(1200, takt);
    const vorher = anteile(m, 'altstadt').ich, p = m.preise.get('altstadt');
    m.befehl('preisSetzen', { viertel: 'altstadt', preis: p * faktor });
    w.laufen(300, takt);
    nach.push(anteile(m, 'altstadt').ich / vorher);
    m.befehl('preisSetzen', { viertel: 'altstadt', preis: p });
    w.laufen(300, takt);
    spaeter.push(anteile(m, 'altstadt').ich / vorher);
  }
  const mitte = (l) => l.sort((a, b) => a - b)[3];
  return [mitte(nach), mitte(spaeter)];
}
test('Preis: ein wenig teurer geht, viel zu teuer nicht, und Kunden kommen langsam zurück', () => {
  const [wenig] = sprung(1.06), [viel, danach] = sprung(1.5);
  assert.ok(wenig > 0.8, `${wenig}`);
  assert.ok(viel < 0.65, `${viel}`);
  assert.ok(danach < 0.75, `${danach}`);
});

test('leere Taschen vergraulen Kunden, auch bei gutem Preis', () => {
  const w = new Welt(5), m = w.markt_;
  for (let i = 0; i < 3; i++) w.dealer('siedlung');
  w.laufen(1440, fuellen);
  const vorher = anteile(m, 'siedlung').ich;
  for (const f of w.listen.eigene) f.ware = 0;
  w.laufen(480);
  assert.ok(anteile(m, 'siedlung').ich < vorher * 0.6);
});

test('Kampfpreise lösen einen Preiskrieg aus, der wieder endet', () => {
  const w = new Welt(6), m = w.markt_;
  for (let i = 0; i < 4; i++) w.dealer('markt');
  m.befehl('preisSetzen', { viertel: 'markt', preis: 22 });
  w.laufen(1200, fuellen);
  assert.ok(w.meldungen.some((t) => /Kampfansage/.test(t)));
  assert.ok(w.wut.get('vipern') > 0);
  m.befehl('preisSetzen', { viertel: 'markt', preis: 60 });
  w.laufen(1000, fuellen);
  assert.ok(w.meldungen.some((t) => /wieder normale Preise/.test(t)));
});

test('Spielweisen über 60 Spielminuten: wer aufpasst, verdient am meisten', () => {
  const lauf = (saat, art) => {
    const w = new Welt(saat), m = w.markt_, vs = ['markt', 'altstadt', 'strand'];
    for (const v of vs) { w.dealer(v); w.dealer(v); m.befehl('preisSetzen', { viertel: v, preis: Math.round(vorgabe(v) * ({ billig: 0.7, teuer: 1.4 }[art] ?? 1)) }); }
    w.laufen(3600, () => {
      fuellen(w);
      if (art !== 'achtsam' || w.zeit % (w.tagDauer / 2)) return;
      for (const v of vs) {
        w.fragen(v);
        const g = m.gehoert.get(v), p = m.preise.get(v);
        if (g?.preis) m.befehl('preisSetzen', { viertel: v, preis: Math.round(p * (g.preis * ({ krone: 0.84, vipern: 1.02 }[g.wer] ?? 0.93) / p) ** 0.6) });
      }
    });
    return w.umsatz - w.gegeben * 17;
  };
  const e = {};
  for (const art of ['billig', 'fest', 'teuer', 'achtsam']) { e[art] = 0; for (let s = 1; s <= 12; s++) e[art] += lauf(s, art) / 12; }
  const text = JSON.stringify(e);
  assert.ok(e.achtsam > e.fest && e.achtsam > e.billig * 1.1 && e.fest > e.teuer * 1.3 && e.teuer > 0, text);
});

test('kundenFragen: im Viertel, kostet, sagt ungefähr die Wahrheit', () => {
  const w = new Welt(7), m = w.markt_;
  w.dealer('markt'); w.laufen(60, fuellen);
  assert.equal(m.befehl('kundenFragen', { viertel: 'markt' }).ok, false);
  const geld = w.konto.geld;
  assert.equal(w.fragen('markt').ok, true);
  assert.equal(w.konto.geld, geld - 15);
  const g = m.gehoert.get('markt');
  assert.ok(g.preis > 20 && g.preis < 120, `${g.preis}`);
  assert.match(m.beobachtet('markt'), /Marktviertel|Markt/);
});

function feldwelt(saat = 1, mehr = {}) { const w = new Welt(saat, { zufall: () => 0.9999, ...mehr }); hin(w, FELD); return w; }

test('Feld: kaufen oder pachten, bestellen, wachsen, ernten, Labor, Flug nach Hause', () => {
  const w = feldwelt(), m = w.markt_, geliefert = [];
  w.logistik.ankunft = (ort, n) => { geliefert.push([ort, n]); return true; };
  w.konto.bank = 100;
  assert.equal(m.befehl('feldKaufen', { feld: FELD }).ok, false);
  w.konto.bank = 1e5;
  assert.equal(m.befehl('feldKaufen', { feld: FELD }).ok, true);
  const f = m.felder.get(FELD);
  assert.deepEqual([f.besitzer, f.zustand], ['ich', 'brach']);
  assert.deepEqual(Object.keys(f.bedarf), ['wasser', 'arbeiter', 'wachen']);
  assert.equal(m.befehl('feldErnten', { feld: FELD }).ok, false);
  assert.equal(m.befehl('feldBestellen', { feld: FELD }).ok, true);
  w.laufen(30);
  assert.equal(f.zustand, 'waechst');
  for (let i = 0; i < 8 && f.zustand === 'waechst'; i++) { m.befehl('feldVersorgen', { feld: FELD, was: 'wasser' }); w.laufen(60); }
  assert.equal(f.zustand, 'reif');
  let n = 0;
  while (f.zustand === 'reif' && n++ < 20) { m.befehl('feldErnten', { feld: FELD }); w.laufen(7); }
  assert.equal(f.zustand, 'brach');
  const roh = w.gezaehlt.geerntet;
  assert.ok(roh > 80 && roh < 260, `${roh}`);
  assert.ok(Math.abs(m.rohware.plantage + 2 * m.auslandsware.plantage - roh) < 1.5, 'nichts verschwindet');
  w.laufen(300);
  const ware = Math.floor(m.auslandsware.plantage);
  assert.ok(Math.abs(ware - roh / 2) < 2);
  const r = m.befehl('flugPlanen', { von: 'plantage', menge: 60, zeit: 'sofort', strecke: 'umweg' });
  assert.equal(r.ok, true, r.text);
  assert.equal(m.befehl('flugPlanen', { von: 'plantage', menge: 5, mittel: 'miete' }).ok, false, 'ein Flugzeug ist kein Schwarm');
  w.laufen(200);
  assert.deepEqual(geliefert, [['flugplatz', 60]]);
  assert.equal(Math.floor(m.auslandsware.plantage), ware - 60);
  pruefen(w);
});

test('Feld: ohne Wasser langsamer, Verwalter hält es in Gang, ein unehrlicher zweigt ab', () => {
  const lauf = (verwalter) => {
    const w = feldwelt(2), m = w.markt_;
    m.befehl('feldKaufen', { feld: FELD });
    if (verwalter) { const p = w.neu('laeufer', { karte: 'plantage', ...PARZELLEN.get(FELD), ...verwalter }); assert.equal(m.befehl('zustaendig', { ziel: FELD, figur: p.id }).ok, true); } else m.befehl('feldBestellen', { feld: FELD });
    const geld = w.konto.lagerGeld;
    w.laufen(1400);
    return { n: w.gezaehlt.geerntet ?? 0, kosten: geld - w.konto.lagerGeld, reife: m.felder.get(FELD).reife };
  };
  const allein = lauf(null), gut = lauf({ werte: { tempo: 5, loyalitaet: 5 } }), schlecht = lauf({ werte: { tempo: 5, loyalitaet: 1.5 }, merkmale: ['gierig'] });
  assert.equal(allein.n, 0);
  assert.ok(gut.n > 400, JSON.stringify(gut));
  assert.ok(gut.kosten > 200 && gut.kosten < 2500);
  assert.ok(schlecht.n < gut.n * 0.92, JSON.stringify([gut, schlecht]));
  assert.equal(new Welt(1).markt_.befehl('zustaendig', { ziel: 'b1', figur: 'n1' }), null);
});

test('Feld: ohne Pacht ist es nach zwei Tagen weg, Militär brennt ab, Dorf warnt', () => {
  let w = feldwelt(3), m = w.markt_;
  m.befehl('feldPachten', { feld: FELD });
  assert.equal(m.befehl('feldAusbauen', { feld: FELD, was: 'tarnung' }).ok, false);
  w.konto.geld = w.konto.lagerGeld = 0;
  w.laufen(2 * w.tagDauer + 20);
  assert.equal(m.felder.get(FELD).besitzer, null);
  const verlust = (dorf, zusatz) => {
    let n = 0, gewarnt = 0;
    for (let s = 1; s <= 8; s++) {
      const x = new Welt(s, zusatz), y = x.markt_;
      for (const [id] of [...PARZELLEN].filter(([, q]) => q.karte === 'plantage')) { hin(x, id); y.befehl('feldKaufen', { feld: id }); y.befehl('zustaendig', { ziel: id, figur: x.neu('laeufer', { karte: 'plantage' }).id }); }
      y.dorf.plantage = dorf;
      x.laufen(1900, () => { y.dorf.plantage = dorf; });
      n += x.meldungen.filter((t) => /abgebrannt/.test(t)).length; gewarnt += x.meldungen.filter((t) => /Hubschrauber\. Was/.test(t)).length;
      pruefen(x);
    }
    return [n, gewarnt];
  };
  const [viel, stumm] = verlust(20, {}), [gunst, warnt] = verlust(80, { gunst: { militaer: 1e5 } });
  assert.ok(viel >= 8, `${viel}`);
  assert.equal(stumm, 0);
  assert.equal(gunst, 0);
  assert.ok(warnt > 0);
});

test('moeglich: höchstens vier Haupteinträge, jeder Befehl ist bekannt', () => {
  const w = feldwelt(4), m = w.markt_, ids = [FELD, 'dorf', 'labor', 'flugplatz', 'markt', 'hafen', 'bootssteg', 'klub', 'kontakt', 'nix', '__proto__', null, 5];
  w.neu('arbeiter', { karte: 'plantage', x: w.ich.x, y: w.ich.y });
  const schauen = () => { for (const id of ids) { const l = m.moeglich(id); assert.ok(l.filter((e) => !e.mehr).length <= 4, `${id}: ${l.filter((e) => !e.mehr).map((e) => e.befehl)}`); for (const e of l) { assert.notEqual(m.befehl(e.befehl, e.daten, true), null); assert.ok(e.text); if (e.preis) assert.ok(['bar', 'bank'].includes(e.zahlart)); } } };
  schauen();
  m.befehl('feldKaufen', { feld: FELD }); schauen();
  m.befehl('feldBestellen', { feld: FELD });
  for (let i = 0; i < 10; i++) { w.laufen(60); schauen(); assert.match(m.felder.get(FELD).satz, /^[A-ZÄÖÜ].*\.$/); }
  w.ich.karte = 'stadt'; schauen();
});

test('Großhandel mit Banden: Geld gegen Ware, Tagesgrenze, kein Weiterreichen mit Gewinn', () => {
  const w = new Welt(5), m = w.markt_, kasse = { geld: 1e5, aktiv: true };
  w.rivalen = { gruppen: new Map([['vipern', kasse], ['docks', { geld: 10, aktiv: true }], ['krone', { geld: 1e5, aktiv: false }]]) };
  w.konto.lagerWare = 500;
  const geld = w.konto.geld;
  assert.equal(m.befehl('grosshandel', { an: 'vipern', menge: 50, preis: 60 }).ok, false);
  let n = 0;
  for (let i = 0; i < 20; i++) { w.laufen(1); w.zeit += 30; if (m.befehl('grosshandel', { an: 'vipern', menge: 50, preis: 12 }).ok) n++; }
  assert.ok(n >= 1 && n <= 4, `${n}`);
  const verkauft = 500 - w.konto.lagerWare;
  assert.ok(Math.abs(w.konto.geld - geld - verkauft * 12) < 0.01);
  assert.ok(Math.abs(1e5 - kasse.geld - verkauft * 12) < 0.01);
  w.zeit += 30;
  assert.equal(m.befehl('grosshandel', { an: 'docks', menge: 50, preis: 12 }).ok, false);
  assert.equal(m.befehl('grosshandel', { an: 'krone', menge: 50, preis: 12 }).ok, false);
  for (let s = 1; s < 30; s++) { const x = new Welt(s), y = x.markt_; x.konto.lagerWare = 50; assert.equal(y.befehl('grosshandel', { an: 'docks', menge: 50, preis: y.einkauf('gross', 50).preis * 1.12 }).ok, false); }
});

/** Zwei Browser im selben Raum: Ereignisse und Gebietsstände laufen hin und her. */
function paar(saat = 1) {
  const a = new Welt(saat), b = new Welt(saat, { name: 'Bob', zufall: wuerfeln(77) });
  a.fremde.set('B', { name: 'Bob', figuren: [] }); b.fremde.set('A', { name: 'Anna', figuren: [] });
  const tausch = () => {
    for (const [x, y, id] of [[a, b, 'A'], [b, a, 'B']]) {
      for (const e of x.markt_.netzRaus()) assert.equal(y.markt_.netzRein(e.name, JSON.parse(JSON.stringify(e.daten)), id), true);
      for (const g of x.markt_.gebietRaus()) assert.equal(y.markt_.gebietRein(g.id, JSON.parse(JSON.stringify(g.wert))), true);
    }
  };
  return { a, b, tausch, laufen: (s, je) => { for (let i = 0; i < s; i++) { a.laufen(1, je); b.laufen(1, je); tausch(); } } };
}

test('Mehrspieler: gemeinsamer Vorrat, gleichzeitige Käufe gehen nicht verloren', () => {
  const { a, b, tausch } = paar();
  a.markt_.entnehmen('gross', 60); tausch();
  assert.equal(b.markt_.lieferanten.get('gross').vorrat, a.markt_.lieferanten.get('gross').vorrat);
  a.markt_.entnehmen('gross', 30); b.markt_.entnehmen('gross', 40);
  for (let i = 0; i < 4; i++) tausch();
  for (const w of [a, b]) assert.ok(Math.abs(w.markt_.lieferanten.get('gross').vorrat - (LIEFERANTEN.gross.max - 130)) <= 1, `${w.name} ${w.markt_.lieferanten.get('gross').vorrat}`);
});

test('Mehrspieler: Kunden wandern zwischen Spielern, nichts über den anderen wird sichtbar', () => {
  const { a, b, laufen } = paar(3), v = 'siedlung';
  for (let i = 0; i < 3; i++) { a.dealer(v); b.dealer(v); }
  a.markt_.befehl('preisSetzen', { viertel: v, preis: 46.3 }); b.markt_.befehl('preisSetzen', { viertel: v, preis: 71.7 });
  laufen(1800, fuellen);
  const na = anteile(a.markt_, v).ich, nb = anteile(b.markt_, v).ich;
  assert.ok(na > nb * 1.5, `${na} ${nb}`);
  assert.ok(na + nb <= 75.1);
  assert.ok(Math.abs(summe(anteile(a.markt_, v)) - 75) < 0.05);
  for (let i = 0; i < 20; i++) { a.fragen(v); a.zeit += 30; const g = a.markt_.gehoert.get(v); assert.ok(g.wer !== null || g.preis === undefined); }
  const sicht = oeffentlich(a.markt_) + JSON.stringify(a.markt_.moeglich(v)) + a.meldungen.join() + JSON.stringify(a.markt_.stand());
  assert.equal(/Bob|71[.,]7/.test(sicht), false);
  pruefen(a); pruefen(b);
});

test('Mehrspieler: Großhandel ist ein Tausch, abgelaufene Angebote kommen zurück', () => {
  const { a, b, tausch, laufen } = paar(4);
  a.konto.lagerWare = 100; const ga = a.konto.lagerGeld, gb = b.konto.geld;
  assert.equal(a.markt_.befehl('grosshandel', { an: 'Bob', menge: 60, preis: 20 }).ok, true);
  tausch();
  assert.equal(b.markt_.angebote.length, 1);
  assert.equal(b.markt_.befehl('grosshandelAnnehmen', { id: b.markt_.angebote[0].id }).ok, true);
  tausch(); tausch();
  assert.deepEqual([a.konto.lagerWare, b.konto.lagerWare, a.konto.lagerGeld - ga, gb - b.konto.geld], [40, 40, 1200, 1200]);   // zu Hause passen 40, der Rest geht in die Halle
  a.markt_.befehl('grosshandel', { an: 'Bob', menge: 40, preis: 20 });
  laufen(130);
  assert.deepEqual([a.konto.lagerWare, b.konto.lagerWare, b.markt_.angebote.length], [40, 40, 0]);
  a.markt_.befehl('grosshandel', { an: 'Bob', menge: 40, preis: 20 });
  const c = new Welt(4, {}, JSON.parse(JSON.stringify(a.markt_.stand())));
  assert.equal(c.konto.lagerWare, 40, 'zurückgelegte Ware übersteht das Neuladen');
});

test('Mehrspieler: Felder, höhere Pacht, Überfall nur vor Ort', () => {
  const { a, b, tausch } = paar(5);
  hin(a, FELD); hin(b, FELD);
  a.markt_.befehl('feldPachten', { feld: FELD }); tausch();
  assert.equal(b.markt_.felder.get(FELD).besitzer, 'Anna');
  a.laufen(30); b.laufen(30);
  assert.equal(b.markt_.befehl('feldPachten', { feld: FELD, betrag: 10 }).ok, false);
  assert.equal(b.markt_.befehl('feldPachten', { feld: FELD, betrag: 900 }).ok, true);
  tausch();
  assert.equal(a.markt_.felder.get(FELD).besitzer, 'Bob');
  assert.equal(b.markt_.felder.get(FELD).besitzer, 'ich');
  a.markt_.befehl('feldKaufen', { feld: FELD2 }); tausch(); a.laufen(30); b.laufen(30);
  b.markt_.gebietRein(`feld:${FELD2}`, { b: 'Anna', a: 'kauf', p: 0, z: 'reif', t: b.jetzt() });
  a.markt_.gebietRein(`feld:${FELD2}`, { b: 'Bob', a: 'kauf', p: 0, z: 'reif', t: 0 });
  assert.equal(a.markt_.felder.get(FELD2).besitzer, 'ich', 'gekauftes Land kann keiner wegschreiben');
  a.markt_.befehl('feldBestellen', { feld: FELD2 });
  for (let i = 0; i < 10 && a.markt_.felder.get(FELD2).zustand !== 'reif'; i++) { a.markt_.befehl('feldVersorgen', { feld: FELD2, was: 'wasser' }); a.laufen(40); }
  assert.equal(a.markt_.felder.get(FELD2).zustand, 'reif');
  const vorher = a.markt_.stand().felder[FELD2].m;
  a.markt_.netzRein('markt', { was: 'raub', an: 'Anna', feld: FELD2 }, 'B');
  assert.equal(a.markt_.stand().felder[FELD2].m, vorher, 'aus der Ferne geht nichts');
  a.zufall = () => 0.5; a.zeit += 200;
  a.fremde.get('B').figuren = [{ karte: 'plantage', ...PARZELLEN.get(FELD2) }]; hin(b, FELD2);
  assert.equal(b.markt_.befehl('feldUeberfall', { feld: FELD2 }).ok, true);
  tausch(); tausch();
  const weg = vorher - a.markt_.stand().felder[FELD2].m, roh = b.markt_.rohware.plantage;
  assert.ok(weg > 0 && Math.abs(weg - roh) < 1.1, `${weg} ${roh}`);
});

test('Speichern und Laden: gleicher Stand, klein genug, Leute finden ihr Feld wieder', () => {
  const w = new Welt(8), m = w.markt_;
  for (const v of VIERTEL) for (let i = 0; i < 5; i++) { const d = w.dealer(v); m.befehl('preisSetzen', { viertel: v, figur: d.id, preis: 41.5 }); }
  for (const [id, p] of PARZELLEN) {
    hin(w, id); assert.equal(m.befehl('feldKaufen', { feld: id }).ok, true);
    for (const was of Object.keys(AUSBAU)) m.befehl('feldAusbauen', { feld: id, was });
    for (let i = 0; i < 8; i++) m.befehl('feldArbeiter', { feld: id, figur: w.neu('arbeiter', { karte: p.karte, x: p.x, y: p.y }).id });
  }
  w.laufen(700, fuellen);
  m.befehl('flugPlanen', { von: 'plantage', menge: 50, mittel: 'miete' });
  const s = JSON.parse(JSON.stringify(m.stand())), laenge = JSON.stringify(s).length;
  assert.ok(laenge < 12000, `${laenge}`);
  for (const f of w.listen.eigene) if (f.art === 'arbeiter') f.auftrag = { typ: 'produzieren' };
  const vorher = w.konto.lagerGeld, n = new Markt(w, s), t = JSON.parse(JSON.stringify(n.stand()));
  t.nummer = s.nummer;
  assert.deepEqual(t, s);
  assert.equal(w.konto.lagerGeld, vorher);
  w.markt_ = n;
  w.laufen(3);
  const f = n.felder.get(FELD);
  assert.equal(f.arbeiter.length, 8);
  assert.equal(w.figuren.get(f.arbeiter[0]).auftrag.feld, FELD);
});

const MUELL = [undefined, null, NaN, Infinity, -1, 0, 1e308, '', 'x', '__proto__', 'constructor', 'ich', 'Bob', 'markt', FELD, true, [], [1, 'a', null], {}, { ich: NaN }, { a: { Bob: [1, 2, 3, 4, 5, 6] } }, () => 1];
test('Müll in Befehlen, Spielstand und Netz bringt nichts durcheinander', () => {
  const z = wuerfeln(9), was = () => MUELL[Math.floor(z() * MUELL.length)];
  const typen = ['preisSetzen', 'qualitaetSetzen', 'kundenFragen', 'einkaufen', 'feldKaufen', 'feldPachten', 'feldAbgeben', 'feldBestellen', 'feldErnten', 'feldVersorgen', 'feldArbeiter', 'feldAusbauen', 'zustaendig', 'dorfHelfen', 'feldUeberfall', 'flugPlanen', 'grosshandel', 'grosshandelAnnehmen', 'grosshandelAblehnen'];
  const felder = ['viertel', 'preis', 'stufe', 'figur', 'lieferant', 'menge', 'lager', 'feld', 'was', 'ziel', 'an', 'von', 'zeit', 'strecke', 'mittel', 'id', 'betrag', 'karte', 'weg'];
  const w = new Welt(9), m = w.markt_;
  w.fremde.set('B', { name: 'Bob', figuren: [{ karte: 'plantage', ...PARZELLEN.get(FELD) }] });
  w.konto.lagerWare = 1000; hin(w, FELD); m.befehl('feldKaufen', { feld: FELD }); w.dealer('markt');
  const basis = m.stand();
  for (let i = 0; i < 6000; i++) {
    const d = Object.fromEntries(felder.filter(() => z() < 0.5).map((k) => [k, was()]));
    const typ = typen[i % typen.length], r = m.befehl(typ, z() < 0.05 ? was() : d, z() < 0.3);
    if (r !== null) assert.equal(typeof r.ok, 'boolean', typ);
    if (i % 3 === 0) m.netzRein(z() < 0.9 ? 'markt' : was(), z() < 0.9 ? { an: 'Anna', nr: was(), menge: was(), preis: was(), feld: was(), was: ['angebot', 'annahme', 'absage', 'lieferung', 'raub', 'raubgut', was()][Math.floor(z() * 7)] } : was(), z() < 0.9 ? 'B' : was());
    if (i % 3 === 1) m.gebietRein(['vorrat:hafen', 'vorrat:gross', `feld:${FELD}`, `feld:${FELD2}`, 'markt:markt', 'markt:hafen', 'vorrat:__proto__', 'feld:', 'markt:constructor', was()][Math.floor(z() * 10)], z() < 0.7 ? { m: was(), t: was(), k: was(), b: was(), a: z() < 0.5 ? { Bob: [was(), was(), was(), was(), was(), was()], Eva: [z() * 1e4, z() * 900, 9, 9, 99, z() < 0.5 ? 1e300 : w.jetzt()], ['__proto__x']: [1, 1, 1, 1, 1, 1] } : 'pacht', p: was(), z: was() } : was());
    if (i % 40 === 0) { w.laufen(5, fuellen); pruefen(w); m.netzRaus(); JSON.stringify(m.gebietRaus()); }
  }
  assert.ok(Math.abs(summe(anteile(m, 'markt')) - 80) < 0.1);
  assert.ok(m.angebote.length <= 6);
  assert.equal({}.Bob, undefined);
  const verderben = (o) => { for (const k of Object.keys(o)) if (z() < 0.25) o[k] = was(); else if (o[k] && typeof o[k] === 'object') verderben(o[k]); return o; };
  for (let i = 0; i < 150; i++) { const x = new Welt(i, {}, i < MUELL.length ? MUELL[i] : verderben(JSON.parse(JSON.stringify(basis)))); x.dealer('markt'); x.laufen(12, fuellen); pruefen(x); assert.ok(x.konto.lagerGeld <= 1e6 + 5e5); }
});

test('Netz: fremde Angaben werden begrenzt, Flut wird gebremst', () => {
  const w = new Welt(10), m = w.markt_;
  w.fremde.set('B', { name: 'Bob', figuren: [] });
  w.dealer('markt'); w.dealer('markt'); w.laufen(900, fuellen);
  const vorher = anteile(m, 'markt').ich;
  m.gebietRein('markt:markt', { a: { Bob: [1e9, 0.01, 99, 99, 1e9, w.jetzt() + 1e9] } });
  w.laufen(5, fuellen);
  assert.ok(anteile(m, 'markt').ich > vorher * 0.85, 'eine Meldung räumt kein Viertel leer');
  assert.ok(Math.abs(summe(anteile(m, 'markt')) - 80) < 0.1);
  for (let i = 0; i < 500; i++) m.netzRein('markt', { was: 'angebot', an: 'Anna', nr: i, menge: 1e9, preis: 1e9 }, 'B');
  assert.ok(m.angebote.length <= 2);
  assert.ok(w.meldungen.filter((t) => /bietet dir/.test(t)).length <= 4);
  assert.equal(m.netzRein('markt', { was: 'angebot', an: 'Anna', nr: 1, menge: 5, preis: 5 }, 'unbekannt'), true);
  assert.equal(m.netzRein('sender', {}, 'B'), false);
  assert.equal(m.gebietRein('hitze:markt', 5), false);
  const ware = w.konto.lagerWare;
  for (let i = 0; i < 20; i++) m.netzRein('markt', { was: 'lieferung', an: 'Anna', nr: i, menge: 500 }, 'B');
  assert.equal(w.konto.lagerWare, ware, 'nichts Unbezahltes kommt an');
});

test('läuft auch mit fast leerem Imperium und bleibt schnell', () => {
  const karg = new Markt({ name: 'A', konto: { geld: 0, bank: 0, lagerGeld: 0, ware: 0, lagerWare: 0 } });
  for (let i = 0; i < 100; i++) karg.tick(0.1);
  karg.neuerTag(); karg.moeglich('markt'); karg.netzRaus(); karg.gebietRaus(); heil(karg.stand());
  const w = new Welt(11), m = w.markt_;
  for (const v of VIERTEL) for (let i = 0; i < 4; i++) w.dealer(v);
  for (const id of PARZELLEN.keys()) { hin(w, id); m.befehl('feldKaufen', { feld: id }); }
  w.laufen(300, fuellen);
  const los = performance.now();
  for (let i = 0; i < 6000; i++) { w.zeit += 0.1; m.tick(0.1); }
  const je = (performance.now() - los) / 6000;
  assert.ok(je < 0.3, `${je.toFixed(3)} ms`);
});

test('Tageslänge: alles läuft im Takt des Spieltags, nichts hängt an festen Sekunden', () => {
  const lauf = (tagDauer) => {
    const w = new Welt(12, { tagDauer, start: tagDauer * 1000 * 5000 }), m = w.markt_, v = 'siedlung';
    for (let i = 0; i < 2; i++) w.dealer(v);
    w.laufen(3 * tagDauer, fuellen);
    hin(w, FELD); w.zufall = () => 0.9999; m.befehl('feldKaufen', { feld: FELD }); m.befehl('feldBestellen', { feld: FELD }); m.befehl('feldVersorgen', { feld: FELD, was: 'wasser' });
    w.laufen(Math.round(tagDauer / 5));
    return { verkauft: w.verkauft, kunden: anteile(m, v).ich, reife: m.felder.get(FELD).reife };
  };
  const kurz = lauf(240), lang = lauf(480), sehr = lauf(960), text = JSON.stringify([kurz, lang, sehr]);
  assert.ok(lang.verkauft > 15, text);
  for (const x of [kurz, sehr]) for (const k of Object.keys(lang)) assert.ok(Math.abs(x[k] / lang[k] - 1) < 0.15, `${k} ${text}`);
});

test('Bewohner: wo etwas los ist, wird mehr verkauft, die Zahl der Kunden bleibt', () => {
  const voll = { zentrum: [40, 300], siedlung: [260, 60] };           // [tags, nachts]
  const w = new Welt(13), m = w.markt_, nachts = {}, tags = {};
  w.bewohner = { anzahl: (v) => (voll[v] ?? [100, 100])[w.nacht ? 1 : 0] };
  for (const v of ['zentrum', 'siedlung']) for (let i = 0; i < 3; i++) w.dealer(v);
  w.laufen(2 * w.tagDauer, fuellen);
  for (const f of w.listen.eigene) f.da = f.stueck ?? 0;
  w.laufen(3 * w.tagDauer, () => {
    fuellen(w);
    for (const f of w.listen.eigene) { const o = w.nacht ? nachts : tags, v = f.auftrag.viertel; o[v] = (o[v] ?? 0) + (f.stueck ?? 0) - f.da; f.da = f.stueck ?? 0; }
  });
  const text = JSON.stringify([tags, nachts]);
  // Nacht ist gut ein Drittel des Tages
  assert.ok(nachts.zentrum / 0.36 > (tags.zentrum / 0.64) * 1.5, text);
  assert.ok(nachts.siedlung / 0.36 < (tags.siedlung / 0.64) * 0.7, text);
  assert.ok(Math.abs(VIERTEL.reduce((a, v) => a + summe(anteile(m, v)), 0) - EINWOHNER) < 0.1);
  for (const unsinn of [null, 5, {}, { anzahl: 7 }, ...[NaN, -5, 1e300, 0, 'viele', undefined].map((x) => ({ anzahl: () => x }))]) { w.bewohner = unsinn; w.laufen(30, fuellen); pruefen(w); }
  const neu = new Welt(13, {}, JSON.parse(JSON.stringify(m.stand())));
  assert.deepEqual(neu.markt_.stand().viertel.zentrum.betrieb, m.stand().viertel.zentrum.betrieb);
});
