// node --test tests/mannschaft2.test.js
// Mannschaften mit sichtbaren Leuten und Quelle, Umbenennen, Streife, Begleitschutz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { neueFigur } from '../spiel/regeln/figuren.js';
import { einstellen } from '../spiel/regeln/handlungen.js';
import { streifenRunde } from '../spiel/leute/schutz.js';
import { KARTEN, untergrund } from '../spiel/stadt/welt.js';

const zufall = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function neu(stand = null, saat = 1) {
  let uhr = 1.8e12;
  const s = new Imperium({ name: 'Rosa', zufall: zufall(saat), saat: `m${saat}`, stand, jetzt: () => uhr, wohnung: 'zuhause_1' });
  s.weiter = (sek) => { for (let i = 0; i < sek * 20; i++) { s.tick(0.05, { dx: 0, dy: 0 }); uhr += 50; s.abholen().forEach((a) => a.typ === 'meldung' && s.texte.push(a.text)); } };
  s.texte = [];
  s.einbruchAb = s.naechsterRaub = s.naechstesEreignis = s.kontrolleAb = s.razziaAb = 1e9;
  s.konto.geld = 1e5;
  return s;
}
const jemand = (s, als) => { const f = einstellen(s, neueFigur(s, 'passant', 'stadt', { x: s.ich.x + 40, y: s.ich.y }), als); Object.assign(f, { merkmale: [], erfahrung: 200 }); Object.assign(f.werte, { verkauf: 5, kampf: 5, loyalitaet: 5 }); f.k.zivil = false; return f; };
const gut = (r) => { assert.equal(r.ok, true, r.text); return r; };
const mitglieder = (s) => [...s.figuren.values()].filter((f) => f.mannschaft);
const trupp = (s) => [...s.bewohner.mannschaften.liste.values()][0];
function gruenden(s, n = 5, art = 'verkauf') {
  const f = jemand(s, art === 'wache' ? 'kaempfer' : 'dealer'), r = gut(s.befehl('mannschaftGruenden', { figur: f.id, art, ort: 'hafen' }));
  for (let i = 1; i < n; i++) gut(s.befehl('mannschaftPlus', { figur: f.id }));
  return { f, m: s.bewohner.mannschaften.liste.get(r.mannschaft) };
}
const hin = (s, f) => { s.ich.x = f.x + 30; s.ich.y = f.y; };
// Zum Treffpunkt der Mannschaft
const zurMannschaft = (s, m) => { const p = s.bewohner.treffIn(m.ort, `${s.bewohner.saat}|${s.name}|${m.id}`); s.ich.karte = 'stadt'; s.ich.x = p.x; s.ich.y = p.y; };

test('Führen: kein Dealer mehr, einer nach dem anderen, fünf Leute sieht man fünfmal', () => {
  const s = neu(), { f, m } = gruenden(s, 5);
  assert.equal(f.rolle, 'fuehrer');
  assert.equal(f.auftrag.typ, 'fuehren');
  assert.equal(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'verkaufen', viertel: 'hafen' } }).ok, false);
  assert.equal(m.n, 5);
  gut(s.befehl('mannschaftMinus', { figur: f.id }));
  gut(s.befehl('mannschaftPlus', { figur: f.id }));
  zurMannschaft(s, m);
  s.weiter(3);
  const da = mitglieder(s);
  assert.equal(da.length, 5);
  assert.ok(da.every((x) => x.k.fuehrer === f.id && x.name));
  const wer = da.map((x) => x.name + x.aussehen).sort();
  // Weit weg wird nur gerechnet, zurück sind es dieselben
  s.ich.karte = 'plantage'; s.weiter(3);
  assert.equal(mitglieder(s).length, 0);
  zurMannschaft(s, m); s.weiter(3);
  assert.deepEqual(mitglieder(s).map((x) => x.name + x.aussehen).sort(), wer);
  // Die Liste der Aktionen für den Führer
  const befehle = s.moeglich(f.id).map((e) => e.befehl);
  for (const b of ['mannschaftPlus', 'mannschaftMinus', 'mannschaftRufen', 'mannschaftQuelle', 'umbenennen']) assert.ok(befehle.includes(b), b);
  gut(s.befehl('mannschaftAufloesen', { mannschaft: m.id }));
  assert.equal(f.rolle, undefined);
});

test('Wer stirbt, fehlt wirklich, und sein Platz geht nicht an dieselbe Person', () => {
  const s = neu(), { m } = gruenden(s, 3);
  zurMannschaft(s, m); s.weiter(3);
  const opfer = mitglieder(s)[0], name = opfer.name + opfer.aussehen, id = opfer.id;
  assert.equal(s.befehl('anheuern', { figur: id, als: 'dealer' }).ok, false);
  Object.assign(opfer, { verletzt: true }); opfer.k.abholung = 0;
  s.weiter(2);
  assert.equal(m.n, 2);
  assert.ok(!s.figuren.has(id));
  gut(s.befehl('mannschaftPlus', { figur: m.fuehrer }));
  s.weiter(3);
  assert.ok(!mitglieder(s).some((x) => x.id === id), name);
  assert.equal(mitglieder(s).length, 3);
});

test('Quelle: ohne sie kein Verkauf, einmal gesagt; mit ihr holt jemand die Ware', () => {
  const s = neu(), { f, m } = gruenden(s, 5);
  s.ich.karte = 'plantage';
  s.konto.lagerWare = 200; s.konto.lagerGeld = 0;
  s.weiter(30);
  assert.equal(s.konto.lagerWare, 200);
  assert.equal(s.texte.filter((t) => /Woher/.test(t)).length, 1);
  assert.equal(s.befehl('mannschaftQuelle', { figur: f.id, ort: 'nirgends' }).ok, false);
  gut(s.befehl('mannschaftQuelle', { figur: f.id, ort: 'versteck' }));
  s.weiter(240);
  assert.ok(s.konto.lagerWare < 200, `${s.konto.lagerWare}`);
  assert.ok(m.heute.verkauft > 0 || m.gestern.verkauft > 0);
  // Leer: einmal sagen
  s.konto.lagerWare = 0; m.ware = 0; m.holt = null;
  s.weiter(30);
  assert.equal(s.texte.filter((t) => /ist leer/.test(t)).length, 1);
});

test('Sieht man zu, geht wirklich jemand los zur Quelle', () => {
  const s = neu(), { f, m } = gruenden(s, 3);
  s.konto.lagerWare = 100;
  zurMannschaft(s, m); s.weiter(3);
  gut(s.befehl('mannschaftQuelle', { figur: f.id, ort: 'versteck' }));
  s.weiter(1.5);
  const traeger = mitglieder(s).find((x) => x.id.startsWith(`g${m.nr}_${m.holt.platz}_`)), weit = () => Math.hypot(traeger.x - s.heim.x, traeger.y - s.heim.y), vorher = weit();
  s.weiter(8);
  assert.ok(weit() < vorher - 150, `${vorher} -> ${weit()}`);
  assert.equal(s.konto.lagerWare, 100, 'noch nicht angekommen');
});

test('Halle am Hafen als Quelle: über logistik.entnehmen', () => {
  const s = neu(), { f, m } = gruenden(s, 3);
  const id = 'bootssteg', da = () => s.logistik.vorrat(id);
  s.wege.hallen = ['bootssteg'];
  s.logistik.einlagern(id, 30);
  const vorher = da();
  assert.ok(vorher >= 20, `${vorher}`);
  gut(s.befehl('mannschaftQuelle', { figur: f.id, ort: id }));
  s.ich.karte = 'plantage';
  s.weiter(200);
  assert.ok(da() < vorher);
  assert.ok(m.ware > 0 || m.heute.verkauft > 0);
});

test('Rufen: Der Führer kommt mit seinen Leuten und geht wieder', () => {
  const s = neu(), { f, m } = gruenden(s, 4);
  hin(s, f);
  gut(s.befehl('mannschaftRufen', { figur: f.id }));
  assert.equal(s.befehl('mannschaftRufen', { figur: f.id }).ok, false);
  assert.equal(f.beschuetzt, undefined);
  s.weiter(30);
  const da = mitglieder(s);
  assert.equal(da.length, 4);
  for (const x of da) assert.ok(Math.hypot(x.x - f.x, x.y - f.y) < 250, `${Math.hypot(x.x - f.x, x.y - f.y)}`);
  gut(s.befehl('mannschaftHeim', { figur: f.id }));
  assert.equal(f.auftrag.typ, 'fuehren');
  assert.equal(m.n, 4);
});

test('Speichern: Quelle, Leute und Rolle bleiben; alte Mannschaften behalten alle und holen zu Hause', () => {
  const s = neu(), { f, m } = gruenden(s, 5);
  gut(s.befehl('mannschaftMinus', { figur: f.id }));
  const stand = JSON.parse(JSON.stringify(s.stand())), b = neu(stand);
  assert.deepEqual([trupp(b).n, trupp(b).plaetze, trupp(b).quelle], [4, m.plaetze, '']);
  assert.equal(b.figuren.get(f.id).rolle, 'fuehrer');
  // Stand von früher: neun Felder, 25 Leute, der Führer war noch Dealer
  stand.bewohner.mannschaften = [['verkauf', 'hafen', f.id, 25, 60, 10, 1.3, 0, 1]];
  stand.leute.find((l) => l.id === f.id).auftrag = { typ: 'verkaufen', viertel: 'hafen' };
  const alt = neu(stand);
  assert.deepEqual([trupp(alt).n, trupp(alt).quelle, trupp(alt).plaetze.length], [25, 'versteck', 25]);
  assert.equal(alt.figuren.get(f.id).auftrag.typ, 'fuehren');
  zurMannschaft(alt, trupp(alt)); alt.weiter(3);
  assert.equal(mitglieder(alt).length, 12);
});

test('Umbenennen: geprüft, gespeichert, nur eigene Leute', () => {
  const s = neu(), f = jemand(s, 'laeufer'), fremd = neueFigur(s, 'passant', 'stadt', s.ich);
  gut(s.befehl('umbenennen', { figur: f.id, name: `  Kurier\u0007 ${'x'.repeat(40)}`, vermerk: 'Hafen '.repeat(20) }));
  assert.ok(f.name.length <= 24 && f.name.startsWith('Kurier') && f.vermerk.length <= 30);
  for (const d of [{ figur: f.id, name: '' }, { figur: f.id, name: 5 }, { figur: fremd.id, name: 'A' }, { figur: 'ich', name: 'A' }, {}]) assert.equal(s.befehl('umbenennen', d).ok, false);
  const b = neu(JSON.parse(JSON.stringify(s.stand())));
  assert.deepEqual([b.figuren.get(f.id).name, b.figuren.get(f.id).vermerk], [f.name, f.vermerk]);
  gut(s.befehl('umbenennen', { figur: f.id, vermerk: '' }));
  assert.equal(f.vermerk, undefined);
  assert.ok(!JSON.stringify(s.sicht()).includes('Hafen Hafen'));
});

test('Streife: läuft auf Gehwegen, teilt sich auf, warnt und greift ein', () => {
  const r = streifenRunde('hafen');
  assert.equal(r.length, 8);
  assert.ok(r.filter((p) => !['schnell', 'haupt', 'neben'].includes(untergrund('stadt', p.x, p.y))).length >= 6);
  const s = neu(), a = jemand(s, 'kaempfer'), b = jemand(s, 'kaempfer');
  for (const f of [a, b]) { gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'streife', viertel: 'hafen' } })); assert.deepEqual(f.beschuetzt, { viertel: 'hafen' }); Object.assign(f, r[0]); }
  assert.equal(s.befehl('auftrag', { figur: a.id, auftrag: { typ: 'streife', viertel: 'mond' } }).ok, false);
  s.ich.karte = 'plantage';
  const gesehen = [new Set(), new Set()];
  for (let i = 0; i < 90; i++) { s.weiter(2); [a, b].forEach((f, j) => r.forEach((p, n) => { if (Math.hypot(f.x - p.x, f.y - p.y) < 80) gesehen[j].add(n); })); }
  assert.ok(gesehen[0].size >= 2 && gesehen[1].size >= 2, `${[...gesehen[0]]} / ${[...gesehen[1]]}`);
  assert.ok([...gesehen[1]].some((n) => n >= 4), 'der zweite hat den anderen Teil');
  // Ein Räuber daneben
  a.merkmale = ['mutig']; a.waffe = 'messer';
  const boese = neueFigur(s, 'raeuber', 'stadt', { x: a.x + 30, y: a.y }, { auftrag: { typ: 'verteidigen', x: a.x + 30, y: a.y }, waffe: 'messer' });
  s.weiter(2);
  assert.ok(s.texte.some((t) => /Räuber am Hafen/.test(t)), s.texte.join(' | '));
  assert.ok(!s.figuren.has(boese.id) || boese.leben < boese.maxLeben || boese.auftrag.typ === 'abzug');
  // Gespeichert bleibt die Streife
  assert.deepEqual(neu(JSON.parse(JSON.stringify(s.stand()))).figuren.get(b.id).auftrag, { typ: 'streife', viertel: 'hafen' });
});

test('Begleitschutz: kostet je Tag, vertreibt Räuber, sieht bei wenig weg, kann auffliegen', () => {
  const s = neu();
  const nichts = s.befehl('polizeiSchutz', { figur: 'ich', tage: 2 });
  assert.equal(nichts.ok, false);
  Object.assign(s.ich, { x: KARTEN.stadt.orte.polizei.x, y: KARTEN.stadt.orte.polizei.y });
  assert.ok(s.moeglich('polizei').some((e) => e.befehl === 'polizeiSchutz'));
  const geld = s.konto.geld, r = gut(s.befehl('polizeiSchutz', { figur: 'ich', tage: 2 }));
  assert.equal(geld - s.konto.geld, r.preis);
  assert.ok(r.preis >= 2 * 300);
  assert.equal(s.befehl('polizeiSchutz', { figur: 'ich' }).ok, false);
  s.weiter(2);
  const p = s.schutz.beamter;
  assert.ok(p && Math.hypot(p.x - s.ich.x, p.y - s.ich.y) < 150);
  s.konto.ware = 3; assert.ok(s.schutz.deckt());
  s.konto.ware = 20; assert.ok(!s.schutz.deckt());
  const boese = neueFigur(s, 'raeuber', 'stadt', { x: s.ich.x + 200, y: s.ich.y }, { auftrag: { typ: 'rauben', ziel: 'ich' } });
  s.weiter(2);
  assert.ok(!s.figuren.has(boese.id) || boese.auftrag.typ === 'abzug');
  const b = neu(JSON.parse(JSON.stringify(s.stand())));
  assert.ok(b.schutz.begleit);
  const ansehen = s.konto.ansehen;
  s.zufall = () => 0; s.weiter(1.2);
  assert.equal(s.schutz.begleit, null);
  assert.ok(s.konto.fahndung > 20 && s.konto.ansehen < ansehen || ansehen === 0);
  assert.ok(s.texte.some((t) => /Skandal/.test(t)));
  assert.equal(s.befehl('polizeiSchutz', { figur: 'ich' }).ok, false);
});

// Offen: unter Last gemessen 0,3 bis 0,8 ms mehr, noch nicht auf ruhigem Rechner geprüft.
test('Rechenzeit: drei Mannschaften mit je fünf Sichtbaren kosten höchstens 0,3 ms je Takt', { todo: 'noch über der Grenze' }, () => {
  const messen = (mit) => {
    const s = neu(null, 4);
    if (mit) for (let i = 0; i < 3; i++) { const { f } = gruenden(s, 5); gut(s.befehl('mannschaftQuelle', { figur: f.id, ort: 'versteck' })); }
    s.konto.lagerWare = 1000;
    zurMannschaft(s, { id: 'm1', ort: 'hafen' });
    s.weiter(20);
    if (mit) assert.ok(mitglieder(s).length >= 12, `${mitglieder(s).length}`);
    const c = process.cpuUsage(); s.weiter(40); const d = process.cpuUsage(c);
    return (d.user + d.system) / 1000 / 800;
  };
  messen(false);
  const ohne = messen(false), mit = messen(true);
  assert.ok(mit - ohne < 0.3, `${ohne.toFixed(3)} -> ${mit.toFixed(3)} ms`);
});

test('Mitglieder umbenennen: bleibt nach dem Laden', () => {
  const s = neu(), { m } = gruenden(s, 3);
  zurMannschaft(s, m); s.weiter(3);
  const g = mitglieder(s)[0];
  assert.ok(s.moeglich(g.id).some((x) => x.befehl === 'umbenennen'), JSON.stringify(s.moeglich(g.id).map((x) => x.befehl)));
  gut(s.befehl('umbenennen', { figur: g.id, name: 'Kleiner Ben' }));
  assert.equal(g.name, 'Kleiner Ben');
  const t = neu(JSON.parse(JSON.stringify(s.stand())));
  zurMannschaft(t, [...t.bewohner.mannschaften.liste.values()][0]); t.weiter(3);
  assert.equal(t.figuren.get(g.id)?.name, 'Kleiner Ben');
});

test('Festnahme: Ein Beamter holt das Mitglied sichtbar ab', () => {
  const s = neu(), { m } = gruenden(s, 5);
  zurMannschaft(s, m); s.weiter(3);
  const vorher = m.n;
  for (let i = 0; i < 600 && m.n === vorher; i++) { s.hitze.set(m.ort, 100); s.weiter(1); }
  assert.ok(m.n < vorher);
  assert.ok(s.texte.some((t) => /festgenommen/.test(t)));
  const g = [...s.bewohner.mannschaften.gesichter.values()].find((x) => x.fest);
  assert.ok(g, 'jemand wird sichtbar abgeholt');
  assert.equal(g.fest.cop.art, 'polizist');
  s.weiter(60);
  assert.ok(!s.figuren.has(g.f.id), 'danach ist die Person weg');
});

test('Fünf Verkäufer verkaufen deutlich mehr als einer', () => {
  const lauf = (n) => { let summe = 0; for (const saat of [1, 2, 3]) {
    const s = neu(null, saat), { f, m } = gruenden(s, n);
    s.ich.karte = 'plantage'; s.umsatz = 2000; s.konto.lagerWare = 900;
    gut(s.befehl('mannschaftQuelle', { figur: f.id, ort: 'versteck' }));
    s.weiter(240); summe += m.heute.geld + m.gestern.geld;
  } return summe; };
  const einer = lauf(1), alle = lauf(5);
  assert.ok(alle > einer * 1.5, `einer ${Math.round(einer)} $, fünf ${Math.round(alle)} $`);
});

test('Träger: höchstens 2 kg, der Weg dauert, weit weg geht die Ware aus; Einnahmen überstehen das Laden', () => {
  const lauf = (ort) => {
    const s = neu(null, 5), { f, m } = gruenden(s, 5);
    s.umsatz = 60000; s.konto.lagerWare = 900; s.ich.karte = 'plantage';
    gut(s.befehl('mannschaftVerlegen', { mannschaft: m.id, ort })); gut(s.befehl('mannschaftQuelle', { figur: f.id, ort: 'versteck' }));
    let leer = 0, most = 0;
    for (let i = 0; i < 400; i++) { s.weiter(1); if (m.ware < 1) leer++; most = Math.max(most, m.holt?.menge ?? 0); }
    assert.ok(most > 0 && most <= 20, `${most}`);
    return { s, m, leer };
  };
  const orte = KARTEN.stadt.viertel.filter((v) => v.id !== 'umland').map((v) => ({ id: v.id, d: Math.hypot(v.x + v.b / 2 - neu().heim.x, v.y + v.h / 2 - neu().heim.y) })).sort((a, b) => a.d - b.d);
  const nah = lauf(orte[0].id), fern = lauf(orte.at(-1).id);
  assert.ok(fern.leer > nah.leer + 40, `${nah.leer} ${fern.leer}`);
  assert.ok(nah.s.gebiete.get(orte[0].id).besitzer === 'ich' || nah.s.gebiete.get(orte[0].id).anteil > 0, 'Einfluss');
  const t = neu(JSON.parse(JSON.stringify(nah.s.stand()))), n = [...t.bewohner.mannschaften.liste.values()][0];
  assert.equal(n.heute.geld + n.gestern.geld, Math.round(nah.m.heute.geld) + Math.round(nah.m.gestern.geld));
});
