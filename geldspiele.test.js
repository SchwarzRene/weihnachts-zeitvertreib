// node --test geldspiele.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { AKTIEN, kurs, kerzen, kerzenVorrat, nachricht, nachrichten, spanne, teilung, nachfuehren, hebelgebuehr } from './boerse.js';
import { roulette, automat, automatQuote, automatFaktor, blackjackStart, blackjackZug, blackjackWert, STREIFEN } from './kasino.js';
import { aktuellesGeschaeft, geschaeftImFenster, ABSTAND, DAUER } from './geschaefte.js';

const T0 = 1.8e12, STUNDE = 3600e3;
function wuerfel(s) {
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const mittel = x => x.reduce((s, v) => s + v, 0) / x.length;

test('Kurse: gleich bei gleicher Saat, egal in welcher Reihenfolge gefragt wird', () => {
  const zeiten = [T0, T0 + 5e8, T0 + 1000, T0 - 7e9, T0 + 2000];
  for (const a of AKTIEN) {
    const vor = zeiten.map(t => kurs(a.id, t, 'raum'));
    const rueck = [...zeiten].reverse().map(t => kurs(a.id, t, 'raum')).reverse();
    assert.deepEqual(vor, rueck);
    assert.ok(vor.every(k => k > 0 && Number.isFinite(k)));
  }
  assert.notEqual(kurs('zeitung', T0, 'a'), kurs('zeitung', T0, 'b'));
  assert.throws(() => kurs('constructor', T0, 'a'));
});

test('Kerzen: Hoch und Tief genau, geschlossene ändern sich nie', () => {
  for (const intervall of [10000, 60000]) {
    const liste = kerzen('baufirma', T0 + 12345, 20, intervall, 'k');
    assert.equal(liste.length, 20);
    for (const k of liste) {
      const pfad = [];
      for (let t = k.zeit; t < k.zeit + intervall && t <= T0 + 12345; t += 1000) pfad.push(kurs('baufirma', t, 'k'));
      assert.deepEqual([k.auf, k.hoch, k.tief, k.zu], [pfad[0], Math.max(...pfad), Math.min(...pfad), pfad.at(-1)]);
    }
    const spaeter = kerzen('baufirma', T0 + 12345 + 3 * intervall, 23, intervall, 'k');
    assert.deepEqual(spaeter.slice(0, 19), liste.slice(0, 19));
    assert.equal(spaeter.at(-1).zu, kurs('baufirma', T0 + 12345 + 3 * intervall, 'k'));
  }
});

test('Kurse: Risiko steigt, langfristig kaum Drift, einfache Strategien verlieren die Spanne', () => {
  let vorher = 0;
  for (const a of AKTIEN) {
    const stunde = [], dip = [], trend = [];
    for (let i = 0; i < 1500; i++) {
      const s = `s${i}`, t = T0 + i * 7e6, k = kurs(a.id, t, s);
      stunde.push(kurs(a.id, t + STUNDE, s) / teilung(a.id, t, t + STUNDE, s) / k - 1);
      const ertrag = kurs(a.id, t + 600e3, s) / teilung(a.id, t, t + 600e3, s) / k * (1 - spanne(a.id)) / (1 + spanne(a.id)) - 1;
      (k < kurs(a.id, t - 600e3, s) * teilung(a.id, t - 600e3, t, s) ? dip : trend).push(ertrag);
    }
    const streuung = Math.sqrt(mittel(stunde.map(x => x * x)));
    assert.ok(streuung > vorher * 0.95, a.id); vorher = streuung;
    assert.ok(Math.abs(mittel(stunde)) < 0.02, `${a.id} Drift`);
    assert.ok(mittel(dip) < 0 && mittel(trend) < 0, `${a.id} Strategie`);
  }
});

test('Schlagzeilen: erscheinen nach dem Sprung und passen meist zur Richtung', () => {
  const liste = nachrichten(T0, 'n', 1000, 48 * STUNDE);
  assert.ok(liste.length > 150);
  assert.ok(liste.every(n => n.zeit <= T0 && AKTIEN.some(a => a.id === n.aktie) && n.text));
  const n = liste.find(x => x.wandel !== null);
  assert.deepEqual(nachricht(n.zeit, 'n'), n);
  assert.notDeepEqual(nachricht(n.zeit - 1000, 'n'), n);
  const gross = liste.filter(x => x.aktie === 'zeitung' && Math.abs(x.wandel) > 0.03);
  assert.ok(gross.length > 10);
  for (const x of gross) assert.ok(Math.abs(kurs('zeitung', x.zeit, 'n') / kurs('zeitung', x.zeit - 8000, 'n') - 1 - x.wandel) < 0.03);
});

test('Roulette: Auszahlungen und Hausvorteil 1/37', () => {
  const fest = z => () => (z + 0.5) / 37;
  assert.equal(roulette([{ art: 'zahl', wert: 17, betrag: 10 }], fest(17)).auszahlung, 360);
  assert.equal(roulette([{ art: 'rot', betrag: 10 }, { art: 'gerade', betrag: 10 }, { art: 'niedrig', betrag: 10 }], fest(0)).auszahlung, 0);
  assert.equal(roulette([{ art: 'zahl', wert: 99, betrag: 10 }, { art: 'constructor', betrag: 1 }, { art: 'rot', betrag: -5 }, null], fest(1)).auszahlung, 0);
  const alle = [{ art: 'zahl', wert: 0 }, ...['rot', 'schwarz', 'gerade', 'ungerade', 'niedrig', 'hoch'].map(art => ({ art })),
    ...[1, 2, 3].flatMap(wert => [{ art: 'dutzend', wert }, { art: 'kolonne', wert }])];
  for (const e of alle) {
    let summe = 0;
    for (let z = 0; z < 37; z++) summe += roulette([{ ...e, betrag: 1 }], fest(z)).auszahlung;
    assert.equal(summe, 36, JSON.stringify(e));
  }
});

test('Automat: rund 92 % Rückzahlung, genau berechnet und nachgespielt', () => {
  const q = automatQuote();
  assert.ok(Math.abs(q.rueckzahlung - 0.92) < 0.005, String(q.rueckzahlung));
  const z = wuerfel(7); let summe = 0;
  for (let i = 0; i < 1e6; i++) summe += automat(1, z).auszahlung;
  assert.ok(Math.abs(summe / 1e6 - q.rueckzahlung) < 0.035, String(summe / 1e6));
  const e = automat(10, z);
  assert.deepEqual(e.walzen, e.felder.map(i => STREIFEN[i]));
  assert.equal(automatFaktor(['muenze', 'palme', 'muenze']), 2);
});

const alsKarten = bilder => bilder.map((b, i) => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K'].indexOf(b) + 13 * i);
test('Blackjack: Werte und Regeln', () => {
  assert.deepEqual(blackjackWert(alsKarten(['A', 'K'])), { summe: 21, weich: true });
  assert.deepEqual(blackjackWert(alsKarten(['A', 'A', '9'])), { summe: 21, weich: true });
  assert.deepEqual(blackjackWert(alsKarten(['A', '9', '5'])), { summe: 15, weich: false });
  const folge = bilder => { const n = alsKarten(bilder); return () => (n.shift() + 0.5) / 312; };
  assert.equal(blackjackStart(100, folge(['A', '9', 'K', '8'])).auszahlung, 250);
  assert.equal(blackjackStart(100, folge(['A', 'A', 'K', 'K'])).auszahlung, 100);
  assert.equal(blackjackStart(100, folge(['9', 'A', '9', 'K'])).ergebnis, 'verloren');
  const z = folge(['5', '6', '6', '10', '10', '10']);
  const doppelt = blackjackZug(blackjackStart(100, z), 'verdoppeln', z);
  assert.deepEqual([doppelt.einsatz, doppelt.ergebnis, doppelt.auszahlung], [200, 'gewonnen', 400]);
});

// Grundstrategie ohne Teilen, Haus bleibt auch bei weicher 17 stehen
function grundstrategie(hand) {
  const { summe, weich } = blackjackWert(hand.spieler), d = blackjackWert(hand.haus.slice(0, 1)).summe, v = hand.darfVerdoppeln;
  if (weich) {
    if (summe >= 19) return 'halten';
    if (summe === 18) return v && d >= 3 && d <= 6 ? 'verdoppeln' : d <= 8 ? 'halten' : 'karte';
    return v && d <= 6 && d >= (summe === 17 ? 3 : summe >= 15 ? 4 : 5) ? 'verdoppeln' : 'karte';
  }
  if (summe >= 17) return 'halten';
  if (summe >= 13) return d <= 6 ? 'halten' : 'karte';
  if (summe === 12) return d >= 4 && d <= 6 ? 'halten' : 'karte';
  if (v && ((summe === 11 && d <= 10) || (summe === 10 && d <= 9) || (summe === 9 && d >= 3 && d <= 6))) return 'verdoppeln';
  return 'karte';
}
test('Blackjack: Hausvorteil mit guter Strategie zwischen 0,3 und 2 %', t => {
  const z = wuerfel(11), n = 1e6; let netto = 0;
  for (let i = 0; i < n; i++) {
    let h = blackjackStart(2, z);
    while (!h.fertig) h = blackjackZug(h, grundstrategie(h), z);
    netto += (h.auszahlung - h.einsatz) / 2;
  }
  const vorteil = -netto / n;
  t.diagnostic(`Hausvorteil ${(vorteil * 100).toFixed(2)} %`);
  assert.ok(vorteil > 0.003 && vorteil < 0.02, String(vorteil));
});

test('Geschäfte: gleich für alle, 60 s lang, abwechslungsreich', () => {
  const arten = new Set();
  const start = Math.floor(T0 / ABSTAND);
  for (let nr = start; nr < start + 400; nr++) {
    const g = geschaeftImFenster(nr, 'raum');
    arten.add(g.art);
    assert.equal(g.endet - g.beginnt, DAUER);
    assert.ok(g.beginnt >= nr * ABSTAND && g.endet <= (nr + 1) * ABSTAND);
    assert.ok(g.mindestgebot >= 20 && g.mindestgebot < g.richtwert, JSON.stringify(g));
    assert.deepEqual(aktuellesGeschaeft(g.beginnt, 'raum'), g);
    assert.equal(aktuellesGeschaeft(g.beginnt - 1, 'raum'), null);
    assert.equal(aktuellesGeschaeft(g.endet, 'raum'), null);
  }
  assert.equal(arten.size, 7);
  assert.ok(geschaeftImFenster(5, 'x', 4).mindestgebot > geschaeftImFenster(5, 'x', 0).mindestgebot);
});

test('Kurse: Halten bringt über 24 Stunden im Mittel nichts, Zusammenlegungen eingerechnet', t => {
  const TAG24 = 24 * STUNDE;
  for (const a of AKTIEN) {
    const ertrag = [];
    for (let i = 0; i < 40000; i++) { const s = `d${i % 150}`, z = T0 + i * 9.7e7; ertrag.push(kurs(a.id, z + TAG24, s) / kurs(a.id, z, s) / teilung(a.id, z, z + TAG24, s) - 1); }
    const m = mittel(ertrag), fehler = Math.sqrt(mittel(ertrag.map(x => (x - m) ** 2)) / ertrag.length);
    t.diagnostic(`${a.id}: 24 h ${(m * 100).toFixed(2)} % ± ${(fehler * 100).toFixed(2)}`);
    assert.ok(Math.abs(m) < 0.01 + 2 * fehler, `${a.id}: ${m}`);
  }
});

test('Zusammenlegung: Chart ohne Stufe, Kurs springt genau um den Faktor', () => {
  for (const a of AKTIEN) {
    let z = T0; while (teilung(a.id, z, z + 900000, 't') === 1) z += 900000;
    let s = z; while (teilung(a.id, s, s + 1000, 't') === 1) s += 1000;
    const f = teilung(a.id, s, s + 1000, 't');
    assert.ok(f !== 1 && Math.abs(kurs(a.id, s + 1000, 't') / kurs(a.id, s, 't') / f - 1) < 0.05);
    assert.equal((s + 1000) % 900000, 0);
    const [vor, nach] = kerzen(a.id, s + 60000, 3, 60000, 't');
    assert.ok(Math.abs(nach.auf / vor.zu - 1) < 0.05);
    const p = nachfuehren({ stueck: 10, einstand: 50, stand: s }, a.id, s + 1000, 't');
    assert.ok(Math.abs(p.stueck * p.einstand - 500) < 1e-6 && Math.abs(p.stueck * kurs(a.id, s + 1000, 't') / (10 * kurs(a.id, s, 't')) - 1) < 0.05);
    assert.deepEqual(nachfuehren({ ...p }, a.id, s + 1000, 't'), p);
  }
});

test('Kerzenvorrat rechnet in Häppchen dasselbe, Hebelgebühr nur auf Geliehenes', () => {
  let n = 0, runden = 0;
  while (n < 40 && runden++ < 1000) n = kerzenVorrat('fluglinie', T0, 40, 900000, 'v', 0);
  assert.equal(n, 40); assert.ok(runden > 5);
  assert.equal(kerzen('fluglinie', T0, 40, 900000, 'v').length, 40);
  assert.equal(hebelgebuehr({ stueck: 10, einstand: 100, hebel: 1 }, 5), 0);
  assert.equal(hebelgebuehr({ stueck: 10, einstand: 100, hebel: 5 }, 2), 1.6);
});

test('Kurse: Billig kaufen und warten lohnt sich nicht', () => {
  for (const a of AKTIEN) {
    const alle = Array.from({ length: 6000 }, (_, i) => { const s = `b${i}`, z = T0 + i * 7.77e7; return { s, z, k: kurs(a.id, z, s) }; }).sort((x, y) => x.k - y.k);
    for (const h of [24, 72]) {
      const e = alle.slice(0, 1200).map(({ s, z, k }) => kurs(a.id, z + h * STUNDE, s) / teilung(a.id, z, z + h * STUNDE, s) / k - 1), m = mittel(e);
      assert.ok(m < 0.01 + 3 * Math.sqrt(mittel(e.map(x => (x - m) ** 2)) / e.length), `${a.id} ${h} h: ${m}`);
    }
  }
});
