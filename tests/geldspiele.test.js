// node --test geldspiele.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { AKTIEN, kurs, kerzen, kerzenVorrat, nachricht, nachrichten, spanne, teilung, nachfuehren, hebelgebuehr, HEBELZINS, dividende, hebelMax, marktwert, grundkurs, firmenname, pleiteSeit, schicksal,
  KRYPTO, KRYPTO_REGELN, kryptoKurs, kryptoTausch, kryptoKauf, kryptoVerkauf, kryptoLage } from '../spiel/geld/boerse.js';
import { roulette, automat, automatQuote, automatFaktor, blackjackStart, blackjackZug, blackjackWert, STREIFEN } from '../spiel/geld/kasino.js';
import { aktuellesGeschaeft, geschaeftImFenster, ABSTAND, DAUER } from '../spiel/geld/geschaefte.js';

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

// Ergebnis einer Position ohne Hebel, vor Gebühr
const ertrag = (id, t, ms, s) => pleiteSeit(id, t, t + ms, s) ? -1 : kurs(id, t + ms, s) / teilung(id, t, t + ms, s) / kurs(id, t, s) - 1;
const fehler = x => { const m = mittel(x); return Math.sqrt(mittel(x.map(v => (v - m) ** 2)) / x.length); };

test('Kurse: Unruhe steigt mit der Klasse, Halten bringt im Mittel nichts, einfache Strategien auch nicht', t => {
  const weite = {};
  for (const a of AKTIEN) {
    const stunde = [], tag = [], dip = [], billig = [];
    for (let i = 0; i < 1600; i++) {
      const s = `s${i >> 2}`, z = T0 + (i % 4) * 9e8 + i * 60000;
      stunde.push(ertrag(a.id, z, STUNDE, s)); tag.push(ertrag(a.id, z, 24 * STUNDE, s));
      if (ertrag(a.id, z - 1200e3, 1200e3, s) < 0) dip.push(ertrag(a.id, z, 1200e3, s));
      if (marktwert(a.id, z, s) < grundkurs(a.id) * 0.3) billig.push(stunde.at(-1));
    }
    t.diagnostic(`${a.id}: 1 h ${(mittel(stunde) * 100).toFixed(2)} ± ${(fehler(stunde) * 100).toFixed(2)} %`);
    for (const x of [stunde, tag, dip, billig]) if (x.length > 150) assert.ok(Math.abs(mittel(x)) < 0.002 + 4 * fehler(x), `${a.id} ${mittel(x)}`);
    (weite[a.klasse] ??= []).push([...stunde].sort((p, q) => p - q)[1520] - [...stunde].sort((p, q) => p - q)[80]);
  }
  const w = Object.values(weite).map(mittel);
  assert.ok(w[0] < w[1] && w[1] * 3 < w[2] && w[2] < w[3], String(w));
});

test('Schicksale: große Ereignisse alle 1 bis 2 Stunden im Markt, Gerüchte sind nichts wert', t => {
  let gross = 0, ende = 0, riesen = 0; const geruecht = [];
  for (let i = 0; i < 150; i++) for (const n of nachrichten(T0, `g${i}`, 1e5, 24 * STUNDE)) {
    if (n.art === 'pleite' || n.art === 'hoehenflug') { ende++; if (['bank', 'strom'].includes(n.aktie)) riesen++; }
    const klasse = AKTIEN.find(a => a.id === n.aktie).klasse;
    if (['pleite', 'hoehenflug'].includes(n.art) || ['krise', 'aufschwung'].includes(n.art) && ['wechselhaft', 'zock'].includes(klasse)) gross++;
    if (n.art === 'geruecht' && klasse === 'wechselhaft') geruecht.push(ertrag(n.aktie, n.zeit, STUNDE, `g${i}`) * n.ton);
  }
  t.diagnostic(`je Tag ${(gross / 150).toFixed(1)} große Ereignisse, davon ${(ende / 150).toFixed(1)} Pleiten und Höhenflüge`);
  assert.ok(gross / 150 > 12 && gross / 150 < 26 && riesen <= 1);
  assert.ok(Math.abs(mittel(geruecht)) < 4 * fehler(geruecht));
});

test('Pleite: Position ist weg, Nachfolgerin heißt anders, Schicksal und Meldung passen', () => {
  let z = T0; while (!pleiteSeit('mine', z, z + STUNDE, 'x')) z += STUNDE;
  const p = pleiteSeit('mine', z, z + STUNDE, 'x');
  assert.equal(pleiteSeit('mine', p, p + 1000, 'x'), null);
  assert.equal(pleiteSeit('mine', p - 1000, p, 'x'), p);
  const pos = nachfuehren({ stueck: 10, einstand: 2, hebel: 1, stand: p - 5000 }, 'mine', p + 5000, 'x');
  assert.equal(pos.stueck, 0); assert.equal(pos.pleite, p);
  assert.equal(nachfuehren({ stueck: 10, einstand: 2, stand: p }, 'mine', p + 5000, 'x').pleite, undefined);
  assert.notEqual(firmenname('mine', p - 1000, 'x'), firmenname('mine', p, 'x'));
  assert.deepEqual([schicksal('mine', p - 2000, 'x').art, schicksal('mine', p - 2000, 'x').endet], ['pleite', p]);
  assert.ok(nachrichten(p + 2000, 'x', 20).some(n => n.art === 'pleite' && n.aktie === 'mine'));
  assert.equal(schicksal('mine', p, 'x').endet > p, true);
  assert.deepEqual(['bank', 'reederei', 'zeitung', 'funk'].map(hebelMax), [10, 5, 2, 1]);
});

test('Schlagzeilen: erscheinen nach dem Sprung und passen meist zur Richtung', () => {
  const liste = nachrichten(T0, 'n', 1000, 48 * STUNDE);
  assert.ok(liste.length > 150);
  assert.ok(liste.every(n => n.zeit <= T0 && AKTIEN.some(a => a.id === n.aktie) && n.text));
  const n = liste.find(x => x.wandel !== null);
  assert.deepEqual(nachricht(n.zeit, 'n'), n);
  assert.notDeepEqual(nachricht(n.zeit - 1000, 'n'), n);
  const gross = liste.filter(x => x.aktie === 'zeitung' && !x.art && Math.abs(x.wandel) > 0.02);
  assert.ok(gross.length > 3);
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

test('Aktiensplit: Chart ohne Stufe, Position behält ihren Wert', () => {
  let n = 0;
  for (let i = 0; i < 60; i++) for (const id of ['mine', 'funk', 'zeitung']) {
    const z = T0 + i * 24 * STUNDE;
    if (teilung(id, z, z + 24 * STUNDE, 't') === 1 || pleiteSeit(id, z, z + 24 * STUNDE, 't')) continue;
    let s = z; while (teilung(id, s, s + 1000, 't') === 1) s += 1000;
    const p = nachfuehren({ stueck: 10, einstand: 50, stand: s }, id, s + 1000, 't');
    assert.ok(Math.abs(p.stueck * p.einstand - 500) < 1e-6 && Math.abs(p.stueck * kurs(id, s + 1000, 't') / (10 * kurs(id, s, 't')) - 1) < 0.1);
    const [vor, nach] = kerzen(id, s + 60000, 3, 60000, 't');
    assert.ok(Math.abs(nach.auf / vor.zu - 1) < 0.1); n++;
  }
  assert.ok(n > 3, String(n));
});

test('Kerzenvorrat rechnet in Häppchen dasselbe, Hebelgebühr nur auf Geliehenes', () => {
  let n = 0, runden = 0;
  while (n < 40 && runden++ < 1000) n = kerzenVorrat('fluglinie', T0, 40, 900000, 'v', 0);
  assert.equal(n, 40); assert.ok(runden > 5);
  assert.equal(kerzen('fluglinie', T0, 40, 900000, 'v').length, 40);
  assert.equal(hebelgebuehr({ stueck: 10, einstand: 100, hebel: 1 }, 5), 0);
  assert.equal(hebelgebuehr({ stueck: 10, einstand: 100, hebel: 5 }, 2), 1600 * HEBELZINS);
  const bank = { stueck: 10, einstand: 160, hebel: 1 };
  assert.ok(dividende(bank, 'bank', T0, 'v') > 0 && dividende(bank, 'funk', T0, 'v') === 0);
  // Mit Hebel darf die Dividende den Zins nicht schlagen
  const zehn = { stueck: 10, einstand: kurs('bank', T0, 'v'), hebel: 10 };
  assert.ok(dividende(zehn, 'bank', T0, 'v') < hebelgebuehr(zehn));
});

test('Krypto: Erwartungswert etwa null, Grenzen halten gegen jede Strategie', t => {
  const T = 600e3, los = einsatz => Array.from({ length: 20000 }, (_, i) => {
    const s = `k${i}`, id = KRYPTO[i % 2].id, z = T0 + i * 1e6, k = kryptoKauf(null, id, einsatz, z, s);
    return kryptoVerkauf(k.zustand, id, 1, z + T, s).betrag;
  }).sort((a, b) => a - b);
  for (const einsatz of [100, 1000]) {
    const l = los(einsatz), q = f => l[Math.floor(f * l.length)];
    t.diagnostic(`${einsatz} $, 10 min: 5 % ${q(0.05)}, 25 % ${q(0.25)}, Mitte ${q(0.5)}, 75 % ${q(0.75)}, 95 % ${q(0.95)}, 99 % ${q(0.99)}, im Mittel ${Math.round(mittel(l))}`);
    assert.ok(mittel(l) > einsatz * 0.8 && mittel(l) < einsatz * 1.02);
  }
  const roh = KRYPTO.map(({ id }) => { const x = Array.from({ length: 60000 }, (_, i) => { const s = `m${i}`, z = T0 + i * 1e6; return kryptoKurs(id, z + T, s) / kryptoTausch(id, z, z + T, s) / kryptoKurs(id, z, s); }); return [mittel(x), fehler(x)]; });
  for (const [m, f] of roh) assert.ok(Math.abs(m - 1) < 4 * f, String(roh));
  // Hellseher: kauft nur, was steigt. Auch er kommt nicht über die Grenze
  let hoechster = 0;
  for (let i = 0; i < 40; i++) {
    let z = null, kasse = 0, t0 = T0 + i * 1e9; const s = `h${i}`, w = wuerfel(i);
    for (let n = 0; n < 600; n++, t0 += 60e3) for (const { id } of KRYPTO) {
      const steigt = kryptoKurs(id, t0 + 60e3, s) / kryptoTausch(id, t0, t0 + 60e3, s) > kryptoKurs(id, t0, s);
      const e = steigt ? kryptoKauf(z, id, kryptoLage(z, id, t0, s).einsatzMax, t0, s) : kryptoVerkauf(z, id, w() < 0.2 ? w() : 1, t0, s);
      if (!e.ok) continue;
      kasse += steigt ? -e.betrag : e.betrag; assert.ok(steigt || e.betrag <= KRYPTO_REGELN.auszahlung);
      z = w() < 0.1 ? JSON.parse(JSON.stringify(e.zustand)) : e.zustand;
      assert.ok(kasse <= KRYPTO_REGELN.gewinn && kasse >= -1e6);
      hoechster = Math.max(hoechster, kasse);
    }
    assert.ok(z.satt);
  }
  t.diagnostic(`Hellseher holt höchstens ${hoechster} $`);
  for (const unsinn of [null, undefined, NaN, -5, 'x', {}, [], 1e300]) {
    assert.equal(kryptoKauf(unsinn, 'palmcoin', unsinn, T0, 's').ok, false);
    assert.equal(kryptoVerkauf(unsinn, '__proto__', unsinn, T0, 's').ok, false);
  }
});
