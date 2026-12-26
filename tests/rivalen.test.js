import test from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { KARTEN } from '../spiel/stadt/welt.js';
import { AUSSCHUETTUNG, Finanzen, wuerfel } from '../spiel/geld/bank.js';
import { firmenname, pleiteSeit } from '../spiel/geld/boerse.js';
import { TAG } from '../spiel/regeln/werte.js';
import { BANDEN, IDS, Rivalen, ZUG, haltung, machtanteile, neuerStand, schritt } from '../spiel/leute/rivalen.js';

const BEGINN = 1.7e12;
function welt({ name = 'Anna', saat = 's', geld = 1000, leute = 2, stand = null, zeit = BEGINN } = {}) {
  const w = {
    name, saat, zeit, konto: { geld, lagerGeld: 0, bank: 0, ansehen: 10, fahndung: 0, tag: 1 }, bauten: new Map(), gebiete: new Map(), figuren: new Map(), wut: new Map(),
    texte: [], truppen: [], post: [],
    jetzt() { return this.zeit; },
    zahlen(b) { if (this.konto.geld < b) return false; this.konto.geld -= b; return true; }, gutschreiben(b) { this.konto.geld += b; },
    bauwert(p) { return this.bauten.get(p)?.art === 'hotel' ? 20000 : 4000; }, get vermoegen() { return this.konto.geld + this.konto.bank; },
    melden(t) { this.texte.push(t); }, fahndungPlus(n) { this.konto.fahndung += n; },
    truppe(gruppe, ziel, n, werte) { this.truppen.push({ zeit: (this.zeit - BEGINN) / 1000, gruppe, ziel, n, werte }); return n; },
    gebietSetzen(id, besitzer, einfluss) { this.setze(id, besitzer, einfluss); },
    setze(id, besitzer, einfluss = 60) { const a = this.gebiete.get(id); if (a?.besitzer === besitzer && a.einfluss === einfluss) return; this.gebiete.set(id, { besitzer, einfluss }); this.post.push({ id, wert: { besitzer: besitzer === 'ich' ? name : besitzer, einfluss } }); },
    bauSetzen(p, b) { if (this.bauten.get(p)?.besitzer) return; this.bauten.set(p, b); this.post.push({ id: `bau:${p}`, wert: b }); },
    teilen(id, wert) { this.post.push({ id, wert: JSON.parse(JSON.stringify(wert)) }); },
    rein({ id, wert }) {
      if (this.finanzen.gebietRein(id, wert) || this.rivalen.gebietRein(id, wert)) return;
      if (id.startsWith('bau:')) this.bauten.set(id.slice(4), wert);
      else this.gebiete.set(id, { ...wert, besitzer: wert.besitzer === name ? 'ich' : wert.besitzer });
    },
    truppStaerke(n) { this.figuren.clear(); for (let i = 0; i < n; i++) this.figuren.set(`f${i}`, { id: `f${i}`, art: 'kaempfer', besitzer: 'ich', leben: 100 }); },
    laufen(sekunden) { for (let i = 0; i < sekunden; i++) { this.zeit += 1000; this.rivalen.tick(1); this.finanzen.tick(1); } },
  };
  for (const v of KARTEN.stadt.viertel) if (v.id !== 'umland') w.gebiete.set(v.id, { besitzer: v.rivale, einfluss: v.rivale ? 60 : 0 });
  w.truppStaerke(leute);
  w.finanzen = new Finanzen(w);
  w.rivalen = new Rivalen(w, stand);
  return w;
}
const VIERTEL = KARTEN.stadt.viertel.filter(v => v.id !== 'umland'), GROESSE = VIERTEL.length / 8;
const meine = w => [...w.gebiete].filter(([, g]) => g.besitzer === 'ich').map(([id]) => id);
function starkMachen(w, geld = 200000) {
  w.truppStaerke(30); w.konto.geld = geld;
  for (const id of [...w.gebiete.keys()].slice(0, 5)) w.setze(id, 'ich');
}

test('Gleiche Saat, gleiche Lage: gleiches Ergebnis; Eingaben bleiben unverändert', () => {
  const w = welt(), lage = w.rivalen.lageHolen(), a = neuerStand(5), vorher = JSON.stringify([a, lage]);
  let x = a, y = a;
  for (let i = 0; i < 100; i++) { x = schritt(x, lage, 's').stand; y = schritt(y, lage, 's').stand; }
  assert.deepEqual(x, y);
  assert.equal(JSON.stringify([a, lage]), vorher);
  assert.notDeepEqual(schritt(x, lage, 's').stand, x);
});

function stunde(saat, art) {
  const k = { stark: { geld: 4500, plus: 1.055, leute: 35, alle: 3, ziel: Math.round(5 * GROESSE ** 0.6) }, mittel: { geld: 900, plus: 1.05, leute: 16, alle: 7, ziel: Math.round(3 * GROESSE ** 0.5) }, schwach: { geld: 120, plus: 1.02, leute: 3, alle: 99, ziel: 0 } }[art];
  const w = welt({ saat, geld: 200 });
  let buendnis = 0, verloren = 0, hoechste = 0;
  for (let m = 0; m < 60; m++) {
    w.konto.geld += k.geld * k.plus ** m;
    const n = Math.floor(Math.min(k.leute, 2 + m * 0.8)), vorher = w.truppen.length;
    w.truppStaerke(n);
    if (m && m % k.alle === 0 && meine(w).length < k.ziel) w.setze([...w.gebiete].filter(([, g]) => g.besitzer !== 'ich').sort((a, b) => !!a[1].besitzer - !!b[1].besitzer)[0][0], 'ich');
    w.laufen(60);
    if (w.rivalen.buendnis?.gegen === 'ich') buendnis++;
    for (const t of w.truppen.slice(vorher)) {
      const d = n / Math.max(1, meine(w).length) * 1.5;
      if (t.ziel.viertel && w.gebiete.get(t.ziel.viertel).besitzer === 'ich' && wuerfel(`${saat}${t.zeit}`) < t.n ** 2 / (t.n ** 2 + d ** 2)) { w.setze(t.ziel.viertel, t.gruppe, 45); verloren++; }
    }
    hoechste = Math.max(hoechste, w.rivalen.rangliste().find(r => r.id === 's:Anna').macht);
  }
  return { w, buendnis, verloren, hoechste };
}

test('60 Minuten: Schwache haben Ruhe, Starke bekommen ein Bündnis, mit Grenzen', () => {
  for (const saat of ['a', 'b', 'c']) {
    const schwach = stunde(saat, 'schwach'), mittel = stunde(saat, 'mittel'), stark = stunde(saat, 'stark');
    assert.equal(schwach.w.truppen.length, 0);
    assert.equal(schwach.buendnis, 0);
    assert.ok(stark.buendnis >= 10 && stark.buendnis <= 40, `Bündnis ${stark.buendnis} min`);
    assert.ok(stark.w.truppen.length > mittel.w.truppen.length);
    assert.ok(stark.verloren > 0 && meine(stark.w).length >= 2, 'spürbar, aber nicht vernichtend');
    const wellen = new Map();
    for (const t of stark.w.truppen) wellen.set(t.zeit, (wellen.get(t.zeit) ?? 0) + t.n);
    assert.ok(Math.max(...wellen.values()) <= 12);
    const zeiten = [...wellen.keys()].sort((x, y) => x - y);
    for (let i = 1; i < zeiten.length; i++) assert.ok(zeiten[i] - zeiten[i - 1] >= 60, 'Angriffe zu dicht');
    for (const { w } of [schwach, mittel, stark]) {
      assert.ok([...w.gebiete.values()].filter(g => !g.besitzer).length + meine(w).length >= Math.round(VIERTEL.length / 5), 'kein Platz für Neulinge');
      for (const id of IDS) assert.ok([...w.gebiete.values()].filter(g => g.besitzer === id).length <= VIERTEL.length * 0.45, id);
      for (const id of IDS) { const g = w.rivalen.st.g[id]; assert.ok(g.geld >= 0 && g.geld < 1e6 && g.leute >= 0 && g.leute <= 40, JSON.stringify(g)); }
      assert.ok(JSON.stringify(w.rivalen.stand()).length < 4000);
    }
    assert.ok([...schwach.w.bauten.values()].some(b => b.besitzer === 'krone'), 'Krone baut nicht');
    assert.ok(Object.keys(schwach.w.rivalen.st.g.krone.an).length, 'Krone kauft keine Anteile');
  }
});

test('Bündnis kündigt sich an und beginnt nicht sofort', () => {
  const w = welt();
  starkMachen(w);
  w.laufen(130);
  const i = w.texte.findIndex(t => t.includes('Hinterzimmer')), j = w.texte.findIndex(t => t.startsWith('Bündnis gegen dich'));
  assert.ok(i >= 0 && j > i);
  assert.equal(w.rivalen.buendnis.gegen, 'ich');
  assert.equal(w.truppen.length, 0);
  w.laufen(480);
  assert.ok(w.truppen.length > 0);
});

test('Bündnis lässt sich mit Geld, Gebiet und Verrat sprengen', () => {
  const w = welt({ geld: 1e6 });
  starkMachen(w, 1e6);
  w.laufen(130);
  const r = w.rivalen, alle = r.buendnis.mitglieder;
  assert.equal(alle.length, 3);
  assert.equal(r.befehl('buendnisSprengen', { gruppe: 'vipern', art: 'geld', betrag: 5 }).ok, false);
  assert.ok(r.befehl('buendnisSprengen', { gruppe: 'vipern', art: 'geld' }).ok);
  const vorher = meine(w).length;
  assert.ok(r.befehl('buendnisSprengen', { gruppe: 'krone', art: 'gebiet' }).ok);
  assert.equal(meine(w).length, vorher - 1);
  w.laufen(30);
  assert.equal(r.buendnis, null);
  assert.ok(r.gruppen.get('vipern').frieden > 0 && r.gruppen.get('krone').frieden > 0);
  w.laufen(200);
  assert.ok(w.truppen.every(t => t.gruppe === 'docks'));

  let geklappt = 0, versuche = 0;
  for (let i = 0; i < 30; i++) {
    const x = welt({ saat: `v${i}`, geld: 1e6 });
    starkMachen(x, 1e6);
    x.laufen(130);
    if (!x.rivalen.buendnis) continue;
    versuche++;
    if (x.rivalen.befehl('buendnisSprengen', { gruppe: 'docks', art: 'verrat' }).ok) geklappt++;
  }
  assert.ok(versuche > 20 && geklappt > 5 && geklappt < versuche, `${geklappt} von ${versuche}`);
});

test('Frieden hält, bis man ihn bricht', () => {
  const w = welt({ geld: 50000, leute: 8 }), r = w.rivalen, preis = r.moeglich('vipern').find(m => m.befehl === 'friedenAnbieten').preis;
  assert.equal(r.befehl('friedenAnbieten', { gruppe: 'vipern', betrag: preis - 10 }).ok, false);
  const kasse = r.gruppen.get('vipern').geld;
  assert.ok(r.befehl('friedenAnbieten', { gruppe: 'vipern', betrag: preis }).ok);
  assert.equal(r.gruppen.get('vipern').geld, kasse + preis);
  assert.equal(r.befehl('friedenAnbieten', { gruppe: 'vipern', betrag: preis }).ok, false);
  w.laufen(40);
  const vorher = r.gruppen.get('vipern').haltung;
  w.setze([...w.gebiete].find(([, g]) => g.besitzer === 'vipern')[0], 'ich');
  w.laufen(20);
  assert.equal(r.gruppen.get('vipern').frieden, 0);
  assert.ok(r.gruppen.get('vipern').haltung < vorher - 40);
});

test('Angriffe stehen zwei bis vier Minuten vorher fest, verraten wird nur, was Informanten wissen', () => {
  const vorlauf = [];
  for (const saat of ['a', 'b', 'c', 'd']) {
    const w = welt({ saat }), r = w.rivalen, seit = {};
    starkMachen(w);
    for (let i = 0; i < 180; i++) {
      w.laufen(10);
      for (const id of IDS) if (r.st.g[id].plan?.typ === 'angriff') seit[id] ??= r.st.zug; else if (!w.truppen.some(t => t.gruppe === id && t.zeit > w.zeit / 1000 - BEGINN / 1000 - 10)) delete seit[id];
      for (const t of w.truppen.splice(0)) { vorlauf.push((r.st.zug - seit[t.gruppe]) * 10); delete seit[t.gruppe]; }
      assert.ok([...r.gruppen.values()].every(g => g.plan === 'unbekannt' && !g.bekannt));
    }
    w.spitzel = { wissen: [{ thema: 'angriff', gruppe: 'krone', text: 'Die Krone kommt zum Hafen.', bestaetigt: null, gilt: Infinity }] };
    assert.equal(r.gruppen.get('krone').plan, 'Die Krone kommt zum Hafen.');
  }
  assert.ok(vorlauf.length > 8);
  assert.ok(vorlauf.filter(v => v >= 110).length >= vorlauf.length * 0.8, vorlauf.join(' '));
});

test('Radio: Leichtgläubige Banden meiden Viertel oder verkrachen sich', () => {
  const reich = welt();
  starkMachen(reich);
  reich.laufen(10);
  const lage = reich.rivalen.lageHolen(), zahl = { vipern: 0, krone: 0 };
  let raus = 0;
  for (let i = 0; i < 200; i++) {
    const st = neuerStand(9);
    st.b = { gegen: 's:Anna', mit: ['vipern', 'krone', 'docks'], bis: 60 };
    st.g.vipern.plan = { typ: 'angriff', viertel: 'hafen', n: 5, preis: 100, ab: 30 };
    const n = schritt(st, { ...lage, radio: [{ art: 'razzia', viertel: 'hafen', ab: 10 }, { art: 'geruecht', gegen: 'krone', ab: 10 }, { art: 'geruecht', gegen: 's:Ben', ab: 10 }] }, `r${i}`).stand;
    for (const id of ['vipern', 'krone']) { if (n.g[id].m.hafen) zahl[id]++; if (n.g[id].h['s:Ben']) assert.ok(n.g[id].h['s:Ben'] < 0); }
    assert.ok(!n.g.krone.h.krone);
    if (n.b && !n.b.mit.includes('vipern')) raus++;
  }
  assert.ok(zahl.vipern > zahl.krone * 1.8 && zahl.krone > 20, JSON.stringify(zahl));
  assert.ok(raus > 20 && raus < 120, `${raus}`);

  const w = welt();
  w.rivalen.hoert({ sender: 'pirat', art: 'sperre', viertel: 'hafen' });
  w.rivalen.hoert({ sender: 'pirat', art: 'sperre', viertel: 'hafen' });
  assert.equal(w.rivalen.radio.length, 1);
  let gemieden = false;
  for (let i = 0; i < 6; i++) { w.laufen(10); gemieden ||= IDS.some(id => w.rivalen.st.g[id].m.hafen); }
  assert.ok(gemieden);
  w.laufen(300);
  assert.ok(IDS.every(id => !w.rivalen.st.g[id].m.hafen) && !w.rivalen.radio.length);
});

test('Mehrspieler: Trotz Verzögerung derselbe Stand, Angriffe treffen nur den Besitzer', () => {
  const a = welt({ name: 'Anna', geld: 60000, leute: 12 }), b = welt({ name: 'Ben', geld: 3000, leute: 6 }), leitung = [];
  let gleich = 0, geprueft = 0;
  a.setze('hafen', 'ich'); b.setze('siedlung', 'ich');
  for (let s = 0; s < 2400; s++) {
    a.laufen(1); b.zeit = a.zeit + 700; b.rivalen.tick(1); b.finanzen.tick(1);
    if (s === 600) assert.ok(a.rivalen.befehl('friedenAnbieten', { gruppe: 'vipern', betrag: 5000 }).ok);
    for (const [von, an] of [[a, b], [b, a]]) for (const p of von.post.splice(0)) leitung.push({ an, p, da: s + 1 + Math.floor(wuerfel(`${s}${p.id}`) * 3) });
    for (let i = 0; i < leitung.length; i++) if (leitung[i].da <= s) { leitung[i].an.rein(leitung[i].p); leitung.splice(i--, 1); }
    if (s % 120 === 60 && s > 200) { geprueft++; if (isDeepStrictEqual(a.rivalen.st, b.rivalen.st)) gleich++; }
    if (s === 660) assert.ok(b.rivalen.st.g.vipern.f['s:Anna'] > b.rivalen.st.zug);
  }
  assert.ok(gleich >= geprueft * 0.8, `${gleich} von ${geprueft} gleich`);
  for (const w of [a, b]) for (const t of w.truppen) assert.ok(t.ziel.viertel || t.ziel.bau);

  // Wer später kommt, übernimmt den Stand des Raums
  const c = welt({ name: 'Cleo', zeit: a.zeit });
  c.rein({ id: 'bande:stand', wert: JSON.parse(a.rivalen.schnappschuss.text) });
  assert.equal(c.rivalen.st.g.krone.handel, a.rivalen.st.g.krone.handel);
});

test('Mehr als zwei Spieler: Docks machen Pause; Schwächere dürfen ins Bündnis', () => {
  const w = welt({ leute: 3 }), r = w.rivalen;
  const eintrag = (geld, leute) => ({ t: w.zeit + 3e6, geld, leute, wut: {}, z: [] });
  r.gebietRein('bande:s:Ben', eintrag(500000, 30));
  r.gebietRein('bande:s:Cleo', eintrag(500, 2));
  for (const id of [...w.gebiete.keys()].slice(0, 6)) w.setze(id, 'Ben');
  w.laufen(130);
  assert.equal(r.gruppen.get('docks').aktiv, false);
  assert.equal(r.buendnis.gegen, 'Ben');
  assert.ok(r.befehl('buendnisBeitreten', {}).ok);
  w.laufen(30);
  assert.ok(r.buendnis.mitglieder.includes('ich'));
  assert.ok(r.befehl('buendnisVerlassen', {}).ok);
  w.laufen(30);
  assert.ok(r.gruppen.get('krone').haltung < -20);
});

test('Lange weg: Nichts wird nachgeholt, gekaufter Frieden bleibt', () => {
  const w = welt({ geld: 50000 });
  w.rivalen.befehl('friedenAnbieten', { gruppe: 'krone', betrag: 5000 });
  w.laufen(40);
  const rest = w.rivalen.gruppen.get('krone').frieden, stand = JSON.parse(JSON.stringify(w.rivalen.stand()));
  const neu = welt({ stand, zeit: w.zeit + 864e5 });
  assert.equal(neu.rivalen.gruppen.get('krone').frieden, rest);
  assert.equal(neu.rivalen.gruppen.get('vipern').geld, w.rivalen.gruppen.get('vipern').geld);
  neu.zeit += 36e5; neu.rivalen.tick(1);
  assert.equal(neu.truppen.length, 0);
  assert.equal(neu.rivalen.gruppen.get('krone').frieden, rest);
});

test('Kasse der Banden: Beute zählt, Versteigerungen kosten höchstens das Übrige', () => {
  const w = welt(), g = w.rivalen.gruppen.get('krone'), vorher = g.geld, gebote = [];
  g.geld += 500; g.geld += 250;
  assert.equal(g.geld, vorher + 750);
  w.bandeBietet = (id, betrag) => gebote.push([id, betrag]);
  for (let i = 0; i < 40; i++) { w.geschaeft = { id: `g${i}`, richtwert: 4000, mindestgebot: 1000, hoechstgebot: 0, hoechstbietender: null }; w.laufen(8); }
  assert.ok(gebote.length > 5);
  for (const [id, betrag] of gebote) assert.ok(betrag >= 1000 && betrag <= 4000 * BANDEN[id].gier * 1.1 + 1);
  w.laufen(30);
  assert.equal(w.rivalen.offeneZuege().length, 0);
});

test('Macht ergibt zusammen 1, Wut senkt die Haltung', () => {
  const w = welt(), l = w.rivalen.lageHolen();
  assert.ok(Math.abs([...machtanteile(w.rivalen.st, l).values()].reduce((a, b) => a + b, 0) - 1) < 1e-9);
  w.wut.set('vipern', 80);
  w.laufen(20);
  assert.equal(haltung(w.rivalen.st, w.rivalen.lage, 'vipern', 's:Anna'), -40);
});

test('Unsinn schadet nicht', () => {
  const muell = [null, undefined, 0, -5, NaN, 1e300, '', 'x', '__proto__', [], [null], {}, { gruppe: '__proto__' }, { gruppe: 'vipern', betrag: NaN }, { gruppe: 'vipern', betrag: -1e9 }, { gruppe: 'vipern', art: '__proto__' }, { gruppe: ['vipern'] }];
  const w = welt({ geld: 3000 }), r = w.rivalen;
  for (const typ of ['friedenAnbieten', 'buendnisSprengen', 'buendnisBeitreten', 'buendnisVerlassen']) for (const d of muell) assert.equal(typeof r.befehl(typ, d).text, 'string');
  const gut = JSON.parse(JSON.stringify(r.stand()));
  for (const m of muell) {
    assert.equal(r.befehl(m, {}), null);
    assert.ok(Array.isArray(r.moeglich(m)));
    r.gebietRein(m, m); r.gebietRein('bande:s:Ben', m); r.gebietRein('bande:quatsch', m);
    r.gebietRein('bande:s:Ben', { t: w.zeit, geld: m, leute: m, wut: m, z: [m, { nr: 1, ab: 1, art: m, g: 'vipern' }, { nr: 2, ab: 1, art: 'kasse', g: 'vipern', b: m }] });
    const zug = r.jetztZug;
    for (const g of [m, { vipern: m }, { vipern: { geld: m, leute: m, waffen: m, h: m, f: m, an: m, weg: { n: m }, plan: { typ: 'angriff', n: m, viertel: m, ab: m } } }, { krone: { plan: { typ: 'bauen', art: m, ab: 1 }, an: { zeitung: 1e9 } } }]) r.gebietRein('bande:stand', { zug, g, b: { gegen: m, mit: m }, druck: m, v: m, p: m, z: m });
    r.hoert(m); r.hoert({ sender: 'welle', art: m, viertel: m, gegen: m }); r.hoert({ art: 'ruhe', viertel: m }); r.hoert({ art: 'geruecht', gegen: m }); w.spitzel = { wissen: m }; r.gruppen.get('vipern').geld = m;
    w.laufen(15);
    const neu = welt({ stand: m }); neu.laufen(12);
    const halb = welt({ stand: { ...gut, st: { ...gut.st, g: m, b: m }, ich: m, wissen: m, nr: m } }); halb.laufen(12);
  }
  for (const id of IDS) { const g = r.st.g[id]; for (const f of ['geld', 'leute', 'waffen', 'handel']) assert.ok(Number.isFinite(g[f]) && g[f] >= 0, `${id}.${f}`); }
  assert.ok(w.konto.geld >= 0);
});

test('Mit dem echten Imperium: Angriffe kommen an, Speichern und Laden ändert nichts', async () => {
  const { Imperium } = await import('../spiel/regeln/imperium.js'), { neueFigur } = await import('../spiel/regeln/figuren.js');
  let t = BEGINN, n = 0;
  const i = new Imperium({ name: 'Anna', saat: 'q', zufall: () => wuerfel(`z${n++}`), jetzt: () => t }), trupps = [], truppe = i.truppe.bind(i);
  i.truppe = (...a) => { const zahl = truppe(...a); trupps.push(zahl); return zahl; };
  i.dabei = true;                  // vorher lassen Banden Neulinge in Ruhe
  i.konto.lagerGeld = 150000;
  for (const id of ['hafen', 'altstadt', 'siedlung', 'strand']) Object.assign(i.gebiete.get(id), { besitzer: 'ich', einfluss: 80 });
  for (let k = 0; k < 6; k++) neueFigur(i, 'kaempfer', 'stadt', i.punktIn('hafen'), { besitzer: 'ich', waffe: 'pistole', auftrag: { typ: 'warten' }, stimmung: 90 });
  for (let k = 0; k < 9000; k++) { t += 100; i.tick(0.1, { dx: 0, dy: 0 }); }
  assert.ok(i.rivalen.st.zug * 10000 <= t && i.rivalen.st.zug * 10000 > t - 20000);
  assert.ok(trupps.some(z => z > 0), 'kein Angriff kam an');
  const neu = new Imperium({ name: 'Anna', saat: 'q', stand: JSON.parse(JSON.stringify(i.stand())), jetzt: () => t });
  assert.deepEqual(neu.rivalen.st, i.rivalen.st);
});

test('Anteile werfen je nach Klasse ab, erst ab 10 %', () => {
  const lage = { viertel: [], bauten: [], frei: [], spieler: [], radio: [], firmen: { bank: { wert: 1e6, frei: 0 }, reederei: { wert: 1e6, frei: 0 }, zeitung: { wert: 1e6, frei: 0 }, mine: { wert: 1e6, frei: 0 } } };
  const nach = (an) => { const s = neuerStand(5); s.v = Object.fromEntries(IDS.map((id) => [id, id])); Object.assign(s.g.krone, { geld: 5000, an }); return schritt(s, { ...lage, viertel: IDS.map((id) => ({ id, name: id, wohlstand: 1, besitzer: id, einfluss: 50, nachbarn: [] })) }, 's').stand.g.krone.geld; };
  const ohne = nach({});
  for (const [f, klasse] of [['bank', 'riese'], ['reederei', 'solide'], ['zeitung', 'wechselhaft'], ['mine', 'zock']]) assert.ok(Math.abs(nach({ [f]: 20 }) - ohne - 2e5 * AUSSCHUETTUNG[klasse] * ZUG / 3600) < 0.02, f);
  assert.equal(nach({ zeitung: 5 }), ohne);
});

test('Pleite: Anteile der Banden sind weg, auch nach einer Pause, und die Meldung nennt den alten Namen', () => {
  const beginn = 1.7984e12;
  let p = beginn; while (!pleiteSeit('mine', p, p + 3600000, 's')) p += 3600000;
  p = pleiteSeit('mine', p, p + 3600000, 's');
  for (const pause of [false, true]) {
    const w = welt({ zeit: p - 60000 });
    w.rivalen.tick(1);
    Object.assign(w.rivalen.st.g.krone.an, { mine: 25, bank: 5 });
    assert.equal(w.finanzen.frei('mine'), 75);
    if (pause) { w.zeit = p + 60000; w.laufen(1); } else w.laufen(100);
    assert.equal(w.rivalen.st.g.krone.an.mine, undefined);
    assert.equal(w.rivalen.st.g.krone.an.bank, 5);
    assert.equal(w.finanzen.frei('mine'), 100);
    if (!pause) assert.ok(w.texte.some((t) => t.includes('25 %') && t.includes(firmenname('mine', p - 1000, 's')) && t.includes('pleite')), w.texte.join());
  }
});

test('Sechs Stunden: Banden werden reich, aber nicht unermesslich, und halten höchstens vier Beteiligungen', (t) => {
  const w = welt({ zeit: 1.7984e12, saat: 'e' });
  w.laufen(6 * 3600);
  for (const id of IDS) {
    const { geld, an } = w.rivalen.st.g[id];
    t.diagnostic(`${id}: ${Math.round(geld)} $, ${JSON.stringify(an)}`);
    assert.ok(geld < 1e6 && Object.keys(an).length <= 4 && Object.values(an).every((n) => n <= 25));
  }
  assert.ok(Object.keys(w.rivalen.st.g.krone.an).length > 0);
});

test('Viertel: Nachbarn auch über den Fluss, alle erreichbar, das Umland zählt nicht', () => {
  const { viertel } = welt().rivalen, von = new Map(viertel.map((v) => [v.id, v])), da = new Set(['hafen']);
  for (const id of da) for (const n of von.get(id).nachbarn) { assert.ok(von.get(n).nachbarn.includes(id) && n !== 'umland'); da.add(n); }
  assert.equal(da.size, VIERTEL.length);
  assert.ok(von.get('industrie').nachbarn.some((n) => ['ostkai', 'ostufer'].includes(n)));
  assert.ok(!von.get('hafen').nachbarn.includes('nordend'));
});

test('Vier Spieler: Banden stören rund um das Zuhause, Kleine haben Ruhe, alle sehen denselben Stand', () => {
  const heime = { Anna: 'hafen', Ben: 'altstadt', Cleo: 'nordend', Dan: 'ostend' }, leute = { Anna: 10, Ben: 6, Cleo: 14, Dan: 2 }, viel = { Anna: 4, Ben: 3, Cleo: 5, Dan: 1 };
  const mitte = (id) => { const v = VIERTEL.find((x) => x.id === id); return { x: v.x + v.b / 2, y: v.y + v.h / 2 }; }, weit = (a, b) => Math.hypot(mitte(a).x - mitte(b).x, mitte(a).y - mitte(b).y);
  let trupps = 0, nah = 0;
  for (const saat of ['a', 'b', 'c']) {
    const welten = Object.keys(heime).map((name) => Object.assign(welt({ name, saat, geld: 30000, leute: leute[name] }), { heimviertel: heime[name] })), vergeben = new Set();
    for (const w of welten) for (const v of VIERTEL.filter((x) => !vergeben.has(x.id)).sort((a, b) => weit(a.id, w.heimviertel) - weit(b.id, w.heimviertel)).slice(0, viel[w.name])) { vergeben.add(v.id); w.setze(v.id, 'ich'); }
    // Anna und Cleo halten dazu ein schwaches Viertel am anderen Ende der Stadt
    const fern = {};
    for (const w of [welten[0], welten[2]]) { const v = VIERTEL.filter((x) => !vergeben.has(x.id)).sort((a, b) => weit(b.id, w.heimviertel) - weit(a.id, w.heimviertel))[0].id; vergeben.add(v); w.setze(v, 'ich'); fern[w.name] = v; }
    for (let s = 0; s < 3600; s++) {
      for (const w of welten) w.laufen(1);
      for (const w of welten) for (const p of w.post.splice(0)) for (const u of welten) if (u !== w) u.rein(p);
    }
    for (const w of welten) {
      assert.ok(isDeepStrictEqual(w.rivalen.st, welten[0].rivalen.st));
      assert.ok(w.truppen.length <= 3600 / TAG + 1, `${w.name}: ${w.truppen.length} Angriffe in einer Stunde`);
      for (const t of w.truppen) if (t.ziel.viertel) { trupps++; if (weit(t.ziel.viertel, w.heimviertel) < 4500) nah++; assert.notEqual(t.ziel.viertel, fern[w.name]); }
    }
    assert.equal(welten[3].truppen.length, 0);
  }
  assert.ok(trupps >= 5 && nah === trupps, `${nah} von ${trupps}`);
});

test('Freies Viertel mit einem Zuhause darin bleibt frei', () => {
  const w = welt({ saat: 'f' });
  w.heimviertel = 'park';
  w.laufen(2 * 3600);
  assert.equal(w.gebiete.get('park').besitzer, null);
});

// --- Verkaufen im Gebiet einer Bande ---

async function strasse({ saat = 'q', stand = null, bande = 'vipern', dealer = false, zeit = BEGINN } = {}) {
  const { Imperium } = await import('../spiel/regeln/imperium.js'), { neueFigur } = await import('../spiel/regeln/figuren.js');
  let t = zeit, n = 0;
  const i = new Imperium({ name: 'Anna', saat, stand, zufall: () => wuerfel(`${saat}${n++}`), jetzt: () => t });
  const v = i.rivalen.viertel.find(x => i.gebiete.get(x.id)?.besitzer === bande).id, texte = [], trupps = [];
  i.dabei = true; i.naechsterRaub = i.naechstesEreignis = 1e9; i.steuerAb = 1e9;
  i.truppe = (...a) => { trupps.push(a); return a[2]; };
  const wachen = () => i.rivalen.wachenIn(bande, v);
  const w = {
    i, v, texte, trupps, wachen, r: i.rivalen, get e() { return i.rivalen.revier.get(`${bande}|${v}`); }, vergehen(s) { t += s * 1000; i.zeit += s; },
    laufen(sek, bis = () => false) { for (let k = 0; k < sek * 10 && !bis(); k++) { t += 100; i.konto.tageszeit = 0.5; i.tick(0.1, { dx: 0, dy: 0 }); i.naechstesEreignis = 1e9; for (const a of i.abholen()) if (a.typ === 'meldung') texte.push(a.text); } },
    neben() {
      // Nach einem Angriff müssen sich die Wachen erst beruhigen
      if (!wachen().length) { i.alarm.clear(); for (const f of i.figuren.values()) f.feind = false; }
      const g = wachen()[0], z = dealer ? w.d : i.ich;
      // Eine Wache kann gerade über der Viertelgrenze stehen, dort wäre der Verkauf nicht ihre Sache
      if (w.r.viertelBei(g.x + 2, g.y) !== v) Object.assign(g, i.punktIn(v));
      z.karte = 'stadt'; z.x = g.x + 2; z.y = g.y; return z; },
    verkaufen(geld = 100) { i.konto.tageszeit = 0.5; const z = w.neben(); w.r.verkaufGesehen({ x: z.x, y: z.y, figur: dealer ? z.id : 'ich', menge: 1, geld }); },
    // Vom Verkauf bis zu dem Moment, in dem die Bande reagiert hat
    stufe(soll) { if (w.e) w.e.frist = 0; for (let k = 0; k < 4 && w.e?.stufe !== soll; k++) { w.verkaufen(); w.laufen(250, () => w.e?.stufe === soll || !w.r.gaenge.length); } assert.equal(w.e?.stufe, soll, w.texte.join(' | ')); w.laufen(0.2); },
    waehlen(anfang) { const k = i.entscheidung.wahl.findIndex(o => o.text.startsWith(anfang)); assert.ok(k >= 0, JSON.stringify(i.entscheidung)); return i.entscheiden(k); },
  };
  if (dealer) w.d = neueFigur(i, 'dealer', 'stadt', i.punktIn(v), { besitzer: 'ich', ware: 8, auftrag: { typ: 'warten' }, stimmung: 80 });
  i.konto.geld = 2000; i.konto.tageszeit = 0.5;
  return w;
}

test('Revier: zusehen und melden, warnen, fordern, dann angreifen', async () => {
  for (const bande of ['vipern', 'krone']) {
    const w = await strasse({ bande });
    w.verkaufen();
    const zeuge = w.i.figuren.get(w.r.gaenge[0].f), { x, y } = zeuge;
    assert.ok(zeuge.spruch && !w.e);
    w.laufen(12);
    assert.ok(Math.hypot(zeuge.x - x, zeuge.y - y) > 100, 'der Zeuge geht nicht los');
    w.stufe(1);
    assert.equal(w.i.entscheidung, null);
    w.stufe(2);
    assert.equal(w.i.entscheidung.wahl.length, 3);
    w.waehlen('Hier aufhören');
    w.stufe(3);
    assert.equal(w.i.entscheidung, null, 'jetzt wird nicht mehr geredet');
    assert.deepEqual([w.trupps.length, w.trupps[0][0], w.trupps[0][1].figur, w.trupps[0][2]], [1, bande, 'ich', 2]);
    assert.ok(w.i.alarm.get(w.v) > w.i.zeit, 'auch die Wachen gehen los');
    w.stufe(4);
    assert.equal(w.trupps[1][2], 3);
    assert.ok(w.i.moeglich(w.wachen()[0]?.id ?? 'klub').length >= 0);
  }
});

test('Revier: Dealer werden selbst gestellt und auf Wunsch abgezogen', async () => {
  const w = await strasse({ dealer: true });
  w.stufe(1);
  w.stufe(2);
  w.d.auftrag = { typ: 'verkaufen', viertel: w.v };
  assert.match(w.waehlen('Hier aufhören').text, new RegExp(w.d.name));
  assert.equal(w.d.auftrag.typ, 'warten');
  w.stufe(3);
  assert.equal(w.trupps[0][1].figur, w.d.id);
  assert.ok(w.texte.some(t => t.includes(`greifen ${w.d.name} an`)), w.texte.join());
});

test('Revier: Unbemerkt, nachts, in Frieden und in anderen Vierteln passiert nichts', async () => {
  const w = await strasse(), z = w.neben(), hier = { x: z.x, y: z.y, figur: 'ich', menge: 1, geld: 50 }, ruhig = () => assert.equal(w.r.gaenge.length, 0);
  // Nachts sehen sie nur halb so weit
  w.i.konto.tageszeit = 0.95;
  const da = w.wachen().map(f => [f, f.x, f.y]); for (const [f] of da) { f.x = z.x + 200; f.y = z.y; }
  w.r.verkaufGesehen(hier); ruhig();
  for (const [f, x, y] of da) Object.assign(f, { x, y });
  w.i.konto.tageszeit = 0.5;
  const alle = w.wachen(); for (const f of alle) f.karte = 'weg';
  for (const f of alle) w.i.figuren.delete(f.id);
  w.r.verkaufGesehen(hier); ruhig();
  for (const f of alle) { f.karte = 'stadt'; w.i.figuren.set(f.id, f); }
  for (const wem of ['ich', null, 'Ben']) { w.i.gebiete.get(w.v).besitzer = wem; w.r.verkaufGesehen(hier); ruhig(); }
  w.i.gebiete.get(w.v).besitzer = 'vipern';
  w.r.st.g.vipern.f[w.r.ich] = w.r.st.zug + 30; w.r.verkaufGesehen(hier); ruhig();
  delete w.r.st.g.vipern.f[w.r.ich];
  for (const unsinn of [null, 7, {}, { ...hier, x: NaN }, { ...hier, figur: 3 }, { ...hier, menge: 0 }, { ...hier, x: -9e9 }]) w.r.verkaufGesehen(unsinn);
  ruhig();
  w.r.verkaufGesehen(hier);
  assert.equal(w.r.gaenge.length, 1);
});

test('Revier: Zeuge schweigt für Geld oder kommt nicht an, und wer geht, wird nicht verfolgt', async () => {
  const w = await strasse();
  w.verkaufen();
  const id = w.r.gaenge[0].f, k = w.i.moeglich(id).find(e => e.befehl === 'revierSchweigen');
  assert.ok(k.preis > 0);
  assert.ok(w.i.befehl(k.befehl, k.daten).ok);
  assert.equal(w.i.konto.geld, 2000 - k.preis);
  w.laufen(100); assert.equal(w.e, undefined);
  assert.equal(w.i.befehl(k.befehl, k.daten).ok, false);
  w.verkaufen(); w.i.figuren.delete(w.r.gaenge[0].f);
  w.laufen(100); assert.equal(w.e, undefined);
  w.verkaufen();
  const fort = w.i.rivalen.viertel.find(x => !w.i.gebiete.get(x.id)?.besitzer), p = w.i.punktIn(fort.id);
  Object.assign(w.i.ich, { x: p.x, y: p.y });
  w.laufen(200); assert.equal(w.e, undefined); assert.equal(w.r.gaenge.length, 0);
});

test('Revier: Anteil wird täglich abgerechnet, ohne Geld platzt die Abmachung', async () => {
  const w = await strasse();
  w.stufe(1); w.stufe(2);
  w.waehlen('20 %');
  w.verkaufen(500);
  assert.equal(w.r.gaenge.length, 0);
  assert.deepEqual(w.r.offeneForderungen().map(f => [f.gruppe, f.betrag]), [['vipern', 100]]);
  const vorher = w.i.konto.geld + w.i.konto.lagerGeld;
  w.e.deal.ab = 0; w.laufen(2);
  assert.ok(Math.abs(vorher - 100 - w.i.konto.geld - w.i.konto.lagerGeld) < 5);
  w.verkaufen(500);
  const f = w.r.offeneForderungen()[0];
  assert.ok(w.i.befehl(f.befehl, f.daten).ok);
  assert.equal(w.r.offeneForderungen().length, 0);
  w.verkaufen(5000);
  w.i.konto.geld = w.i.konto.lagerGeld = 0; w.e.deal.ab = 0; w.laufen(2);
  assert.deepEqual([w.e.deal, w.e.stufe], [null, 2]);
});

test('Revier: Reden, Strafe und Abkühlen führen zurück, Neulinge werden nur gewarnt', async () => {
  const w = await strasse();
  w.stufe(1); w.stufe(2);
  const { zufall } = w.i; w.i.zufall = () => 0; w.waehlen('Reden'); w.i.zufall = zufall; assert.equal(w.e.stufe, 1);
  w.stufe(2); w.waehlen('Hier'); w.stufe(3);
  const bar = w.i.konto.geld; w.neben(); assert.ok(w.i.befehl('revierStrafe', { gruppe: 'vipern', viertel: w.v }).ok); assert.ok(w.i.konto.geld < bar); assert.equal(w.e.stufe, 1);
  w.e.seit -= 2 * TAG; w.laufen(2); assert.equal(w.e, undefined);
  w.i.dabei = false;
  for (let k = 0; k < 3; k++) { if (w.e) w.e.frist = 0; w.verkaufen(); w.laufen(200, () => w.e?.frist > w.i.zeit); assert.equal(w.e.stufe, 1); w.i.dabei = false; }
  assert.ok(w.texte.some(t => t.includes('verkaufen nur wir')));
});

test('Revier: bleibt im Spielstand, alte und kaputte Stände laden', async () => {
  const w = await strasse();
  w.stufe(1); w.stufe(2);
  const stand = JSON.parse(JSON.stringify(w.i.stand()));
  assert.equal((await strasse({ stand })).e.stufe, 2);
  const alt = structuredClone(stand); delete alt.rivalen.rev;
  const a = await strasse({ stand: alt });
  assert.equal(a.r.revier.size, 0);
  assert.deepEqual(a.r.st.g.vipern.leute, w.r.st.g.vipern.leute);
  for (const rev of [7, 'x', [null, [], ['docks', w.v, 3], ['vipern', '__proto__', 1], ['vipern', w.v, 'NaN'], ['krone', w.v, 99, -5, 1e99, null]]]) {
    const b = await strasse({ stand: { ...structuredClone(stand), rivalen: { ...stand.rivalen, rev } } });
    for (const e of b.r.revier.values()) assert.ok(e.stufe >= 0 && e.stufe <= 4 && e.frist <= b.i.zeit + TAG);
    b.laufen(3);
  }
});

test('Revier: 12 Saaten mit zufälligen Antworten laufen ohne Absturz', async () => {
  let hoechste = 0;
  for (let s = 0; s < 12; s++) {
    const w = await strasse({ saat: `r${s}`, dealer: s % 2 === 1, bande: s % 3 ? 'vipern' : 'krone' });
    w.i.truppe = Object.getPrototypeOf(w.i).truppe;
    for (let k = 0; k < 40; k++) {
      if (dealerLebt(w) && w.wachen().length) w.verkaufen();
      w.laufen(20);
      const l = w.i.entscheidung;
      if (l) w.i.entscheiden(Math.floor(wuerfel(`${s}|${k}`) * l.wahl.length));
      hoechste = Math.max(hoechste, w.e?.stufe ?? 0);
      if (w.e) w.e.frist = Math.min(w.e.frist, w.i.zeit + 20);
      for (const f of w.wachen()) w.i.moeglich(f.id);
      w.r.reviere(); w.r.offeneForderungen(); JSON.stringify(w.i.stand());
      assert.ok(w.i.konto.geld >= 0 && w.i.konto.ware >= 0);
    }
  }
  assert.ok(hoechste >= 3, `höchste Stufe ${hoechste}`);
});
test('Einfall: Banden kommen hin und wieder in mein Viertel, aber nicht bei Frieden', async () => {
  const w = await strasse({ dealer: true }), i = w.i, meins = i.rivalen.viertel.find(x => !i.istBande(i.gebiete.get(x.id)?.besitzer)).id;
  Object.assign(i.gebiete.get(meins), { besitzer: 'ich', einfluss: 60 });
  Object.assign(w.d, i.punktIn(meins), { auftrag: { typ: 'verkaufen', viertel: meins } });
  w.laufen(2); assert.equal(w.trupps.length, 0, 'nicht gleich am Anfang');
  w.r.einfallAb = 0; w.r.einfall();
  assert.equal(w.trupps.length, 1);
  assert.equal(w.trupps[0][1].figur, w.d.id);
  assert.ok(i.istBande(w.trupps[0][0]) && w.r.einfallAb > i.zeit + 150);
  for (const g of ['vipern', 'krone', 'docks']) w.r.st.g[g].f[w.r.ich] = w.r.st.zug + 30;
  w.r.einfallAb = 0; w.r.einfall(); assert.equal(w.trupps.length, 1);
});

test('Ein Trupp schlägt den Dealer und nimmt ihm Geld ab', async () => {
  const w = await strasse({ dealer: true }), i = w.i; delete i.truppe;
  Object.assign(w.d, { geld: 200, leben: 100, waffe: 'keine' });
  assert.equal(i.truppe('vipern', { figur: w.d.id }, 2), 2);
  w.laufen(90, () => w.d.leben < 100);
  assert.ok(w.d.leben < 100 && w.d.geld < 200, `${w.d.leben} ${w.d.geld}`);
});

const dealerLebt = w => !w.d || (w.i.figuren.has(w.d.id) && w.d.leben > 0);

test('Bande bemerkt auch Mannschaften und greift an; der Rat nennt zu hohe Preise', async () => {
  const { Imperium } = await import('../spiel/regeln/imperium.js'), { neueFigur, punktIn } = await import('../spiel/regeln/figuren.js');
  let uhr = 1.9e12, z = 7930;
  const s = new Imperium({ name: 'Rosa', saat: 'v1', zufall: () => (z = (z * 16807) % 2147483647) / 2147483647, jetzt: () => uhr, wohnung: 'zuhause_1' });
  s.einbruchAb = s.naechsterRaub = s.naechstesEreignis = s.razziaAb = s.kontrolleAb = 1e9; s.dabei = true; s.konto.geld = 1e4; s.konto.lagerWare = 500; s.ich.karte = 'plantage';
  const v = [...s.gebiete].find(([, g]) => s.istBande(g.besitzer))[0], f = neueFigur(s, 'dealer', 'stadt', punktIn(s, 'stadt', v), { besitzer: 'ich', lohn: 25, stimmung: 75 }), trupps = [];
  s.tick(0.05, {});
  assert.ok(s.befehl('mannschaftGruenden', { figur: f.id, art: 'verkauf', ort: v }).ok);
  for (let i = 0; i < 4; i++) s.befehl('mannschaftPlus', { figur: f.id });
  s.befehl('mannschaftQuelle', { figur: f.id, ort: 'versteck' });
  const alt = s.truppe.bind(s); s.truppe = (...x) => { trupps.push(x[1].figur); return alt(...x); };
  for (let i = 0; i < 480 * 30 && !trupps.includes(f.id); i++) { uhr += 100; s.tick(0.1, {}); if (i % 50 === 0) s.gebiete.get(v).anteil = 0; }
  assert.ok(trupps.includes(f.id), 'Angriff auf die Mannschaft');
  assert.ok(s.befehl('preisSetzen', { viertel: v, preis: 190 }).ok);
  assert.ok(s.markt.rat(v).some((x) => /teurer/.test(x)));
  assert.ok(s.befehl('preisSetzen', { viertel: v, auto: true }).ok);
  assert.ok(!s.markt.selbst.has(v));
});
