import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { schadenAn } from '../spiel/regeln/kampf.js';
import { laerm } from '../spiel/regeln/polizei.js';
import { team } from '../spiel/regeln/manager.js';

function neu(stand = null, saat = 'gr') {
  let uhr = 1e12, z = 7;
  const s = new Imperium({ name: 'Rosa', saat, stand, zufall: () => (z = (z * 16807) % 2147483647) / 2147483647, jetzt: () => uhr, wohnung: 'zuhause_1' });
  s.weiter = (n) => { for (let i = 0; i < n * 20; i++) { uhr += 50; s.tick(0.05, {}); } };
  return s;
}
function anheuern(s, als) {
  const f = [...s.figuren.values()].find((g) => g.art === 'passant' && g.karte === 'stadt' && !g.mannschaft && !g.k.zivil && !g.verletzt);
  f.x = s.ich.x + 30; f.y = s.ich.y; s.konto.geld = 1e5;
  for (let i = 0; i < 60 && f.besitzer !== 'ich'; i++) { s.befehl('anheuern', { figur: f.id, als }); s.weiter(0.2); }
  assert.equal(f.besitzer, 'ich');
  return f;
}
function gruppe(s, art = 'wache', n = 5) {
  const f = anheuern(s, art === 'wache' ? 'kaempfer' : 'dealer');
  s.konto.geld = 1e5;
  assert.ok(s.befehl('mannschaftGruenden', { figur: f.id, art, ort: 'hafen' }).ok);
  for (let i = 1; i < n; i++) assert.ok(s.befehl('mannschaftPlus', { figur: f.id }).ok);
  const m = [...s.bewohner.mannschaften.liste.values()].at(-1);
  return { f, m, da: () => [...s.bewohner.mannschaften.gesichter.values()].filter((g) => g.m === m).map((g) => g.f) };
}
/** Spieler und Führer an den Treffpunkt, dann stehen alle als Figuren da. */
function hin(s, { f, m }) {
  s.weiter(1.2);
  const p = m.rundgang?.punkte[0] ?? s.punktIn('hafen');
  s.schutzBis = s.zeit + 999;
  s.ich.x = p.x; s.ich.y = p.y; f.x = p.x + 40; f.y = p.y; f.karte = 'stadt';
  s.weiter(3);
}

test('Höchstens fünf Leute je Führer und je Manager', () => {
  const s = neu(), { f } = gruppe(s);
  assert.equal(s.befehl('mannschaftPlus', { figur: f.id }).ok, false);
  const eigene = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ id: `n9${i}`, art: i < 5 ? 'dealer' : 'laeufer', vorarbeiter: false }));
  const m = { id: 'n8', art: 'laeufer', vorarbeiter: true, manager: null }, t = team({ listen: { eigene: [m, ...eigene] } }, m);
  assert.equal(t.length, 5);
  assert.ok(t.some((g) => g.art === 'laeufer'));
});

test('Ringe: Führer und Leute gleich, zwei Gruppen verschieden', () => {
  const s = neu(), a = gruppe(s), b = gruppe(s, 'verkauf', 3);
  hin(s, a);
  assert.ok(a.f.ring && a.f.fuehrt && b.f.ring && a.f.ring !== b.f.ring);
  assert.ok(a.da().length >= 3);
  assert.ok(a.da().every((g) => g.ring === a.f.ring && g.chef === a.f.id));
});

test('Wachen gehen Streife und stehen nicht nur herum, auch einzelne', () => {
  const s = neu(), a = gruppe(s);
  hin(s, a);
  const weg = new Map(a.da().map((g) => [g.id, { x: g.x, y: g.y, n: 0 }]));
  for (let i = 0; i < 40; i++) { s.weiter(1); for (const g of a.da()) { const w = weg.get(g.id); if (w) { w.n += Math.hypot(g.x - w.x, g.y - w.y); w.x = g.x; w.y = g.y; } } }
  assert.ok([...weg.values()].filter((w) => w.n > 400).length >= 3, JSON.stringify([...weg.values()].map((w) => Math.round(w.n))));
  const k = anheuern(s, 'kaempfer');
  k.auftrag = { typ: 'bewachen', x: k.x, y: k.y };
  let n = 0, x = k.x, y = k.y;
  for (let i = 0; i < 30; i++) { s.weiter(1); n += Math.hypot(k.x - x, k.y - y); x = k.x; y = k.y; }
  assert.ok(n > 250, `einzelne Wache: ${Math.round(n)} px`);
  assert.ok(Math.hypot(k.x - k.auftrag.x, k.y - k.auftrag.y) < 320);
});

test('Waffen: aus dem Vorrat an die Gruppe, zurück, und im Spielstand', () => {
  const s = neu(), a = gruppe(s);
  assert.equal(s.befehl('mannschaftWaffe', { figur: a.f.id, waffe: 'pistole' }).ok, false, 'ohne Vorrat');
  s.waffen.pistole = 3;
  assert.ok(s.befehl('mannschaftWaffe', { figur: a.f.id, waffe: 'pistole' }).ok);
  assert.deepEqual([a.m.waffen, s.waffen.pistole], [3, 0]);
  s.waffen.pistole = 4;
  assert.ok(s.befehl('mannschaftWaffe', { figur: a.f.id, waffe: 'pistole' }).ok);
  assert.deepEqual([a.m.waffen, s.waffen.pistole], [5, 2]);
  hin(s, a);
  assert.ok(a.da().every((g) => g.waffe === 'pistole'));
  const b = neu(JSON.parse(JSON.stringify(s.stand()))), m = [...b.bewohner.mannschaften.liste.values()][0];
  assert.deepEqual([m.waffe, m.waffen, m.n], ['pistole', 5, 5]);
  assert.ok(s.befehl('mannschaftMinus', { figur: a.f.id }).ok);
  assert.deepEqual([a.m.waffen, s.waffen.pistole], [4, 3], 'wer geht, gibt die Waffe ab');
  assert.ok(s.befehl('mannschaftAufloesen', { mannschaft: a.m.id }).ok);
  assert.equal(s.waffen.pistole, 7);
});

test('Schüsse in der Nähe: sie laufen hin; danach geht es normal weiter', () => {
  const s = neu(), a = gruppe(s);
  hin(s, a);
  const ort = { x: s.ich.x + 330, y: s.ich.y }, nah = () => Math.min(...a.da().map((g) => Math.hypot(g.x - ort.x, g.y - ort.y)));
  laerm(s, ort.x, ort.y, 1);
  assert.equal(a.m.einsatz?.art, 'schuss');
  s.weiter(14);
  assert.ok(nah() < 180, `${Math.round(nah())} px`);
  s.weiter(100);
  assert.equal(a.m.einsatz, null);
});

test('Wird einer angegriffen, schlagen alle zurück; wer umfällt, ist erst nach einer Weile weg', () => {
  const s = neu(), a = gruppe(s);
  s.waffen.pistole = 5; s.befehl('mannschaftWaffe', { figur: a.f.id, waffe: 'pistole' });
  hin(s, a);
  const feind = [...s.figuren.values()].find((g) => g.art === 'rivale');
  assert.ok(feind);
  const opfer = a.da()[0];
  Object.assign(feind, { x: opfer.x + 120, y: opfer.y, karte: 'stadt', feind: true, leben: 60, waffe: 'keine' });
  schadenAn(s, opfer, 10, feind);
  assert.equal(a.m.einsatz?.art, 'angriff');
  s.weiter(15);
  assert.ok(feind.leben <= 0 || !s.figuren.has(feind.id), `Gegner hat noch ${feind.leben}`);
  const zweiter = a.da().find((g) => !g.verletzt), n = a.m.n;
  schadenAn(s, zweiter, 500, { id: 'x', art: 'rivale', besitzer: 'vipern', waffe: 'pistole' });
  assert.ok(zweiter.verletzt);
  assert.equal(a.m.n, n);
  s.weiter(45);
  assert.equal(a.m.n, n - 1);
});

/** Ein Dealer von Ben steht `weit` neben `p`, das Viertel gehört mir. */
function fremderDealer(s, p, weit = 150, klan) {
  s.sichtRein('B', 'Ben', { n: 'Ben', ...(klan && { k: klan }), f: [['ich', 0, 0, 0, 200, 200, 0, 0, 100, 0, ''], ['f7', 1, 0, 0, Math.round(p.x + weit), Math.round(p.y), 0, 0, 100, 0, 'Udo']] });
  return s.fremde.get('B').figuren[1];
}
const treffer = (s) => s.netzRaus().filter((e) => e.name === 'treffer' && e.daten.figur === 'f7').length;
const meins = (s, v) => Object.assign(s.gebiete.get(v), { besitzer: 'ich', einfluss: 60 });

for (const typ of ['folgen', 'warten', 'streife']) test(`Wache (${typ}): fremde Dealer erst angreifen, wenn der Schalter an ist`, () => {
  const s = neu(), f = anheuern(s, 'kaempfer'), p = s.punktIn('hafen');
  meins(s, 'hafen'); s.schutzBis = s.zeit + 999; f.waffe = 'pistole';
  s.ich.x = p.x; s.ich.y = p.y; f.x = p.x + 40; f.y = p.y;
  s.befehl('auftrag', { figur: f.id, auftrag: typ === 'streife' ? { typ, viertel: 'hafen' } : { typ } });
  const lauf = (klan) => { let n = 0; for (let i = 0; i < 12; i++) { fremderDealer(s, p, 150, klan); s.weiter(0.5); n += treffer(s); } return n; };
  assert.equal(lauf(), 0);
  assert.ok(s.moeglich(f.id).some((a) => a.befehl === 'vertreiben' && a.daten.an === true));
  assert.ok(s.befehl('vertreiben', { figur: f.id, an: true }).ok);
  assert.ok(lauf() > 0);
  // Überlebt das Speichern
  assert.equal(neu(JSON.parse(JSON.stringify(s.stand()))).figuren.get(f.id).vertreibt, true);
  // Freunde im selben Klan bleiben verschont, ebenso alle nach dem Ausschalten
  s.krieg.clear(); s.klan = 'Rot'; lauf('Rot'); assert.equal(lauf('Rot'), 0);
  s.klan = ''; assert.ok(s.befehl('vertreiben', { figur: f.id, an: false }).ok);
  lauf(); assert.equal(lauf(), 0);
});

test('Wachmannschaft: der Schalter des Führers gilt für alle, Kämpfende sind für andere zu sehen', () => {
  const s = neu(), g = gruppe(s);
  meins(s, 'hafen'); hin(s, g);
  const lauf = () => { let n = 0; for (let i = 0; i < 16; i++) { fremderDealer(s, s.ich, 160); s.weiter(0.5); n += treffer(s); } return n; };
  assert.equal(lauf(), 0);
  assert.equal(g.m.einsatz, null);
  assert.ok(s.befehl('vertreiben', { figur: g.f.id, an: true }).ok);
  assert.ok(lauf() > 0);
  assert.equal(g.m.einsatz?.art, 'angriff');
  assert.ok(s.sicht().f.some((z) => /^g\d/.test(z[0]) && z[1] === 2));
});

test('Dealer und Läufer haben den Schalter nicht', () => {
  const s = neu(), f = anheuern(s, 'dealer');
  assert.equal(s.befehl('vertreiben', { figur: f.id, an: true }).ok, false);
  assert.ok(!s.moeglich(f.id).some((a) => a.befehl === 'vertreiben'));
});

test('Wache bezahlen: Fremde Dealer werden geholt, nur aus meinen Vierteln, und eigene geschont', () => {
  const s = neu(), p = s.punktIn('hafen'), wache = s.punktIn('zentrum');
  assert.ok(wache);
  s.nahe = () => true; s.konto.geld = 1e5;
  assert.match(s.befehl('polizeiJagd', {}).text, /eigenes Viertel/);
  const lauf = (klan) => { let n = 0; for (let i = 0; i < 500; i++) { fremderDealer(s, p, 0, klan); s.weiter(1); n += s.netzRaus().filter((e) => e.name === 'anzeige' && e.daten.figur === 'f7').length; } return n; };
  meins(s, 'hafen'); s.schutzBis = s.zeit + 9999;
  const vorher = s.konto.geld, r = s.befehl('polizeiJagd', {});
  assert.ok(r.ok); assert.equal(s.konto.geld, Math.round((vorher - r.preis) * 100) / 100);
  assert.ok(s.gunst.jagd === 480 && s.gunst.polizei >= 480);
  assert.equal(neu(JSON.parse(JSON.stringify(s.stand()))).gunst.jagd, 480);
  assert.ok(lauf() > 0);
  assert.equal(s.gunst.jagd, 0);      // nach einem Spieltag ist Schluss
  assert.equal(lauf(), 0);
  s.gunst.jagd = 480; s.klan = 'Rot'; assert.equal(lauf('Rot'), 0);
  s.klan = ''; s.gunst.jagd = 480; s.gebiete.get('hafen').besitzer = null; assert.equal(lauf(), 0);
});

test('Anzeige von einem anderen Spieler: gilt nur in seinem Viertel, eigenes Geld bei der Wache hilft', () => {
  const s = neu(), p = s.punktIn('hafen'), auf = () => { const f = anheuern(s, 'dealer'); f.x = p.x; f.y = p.y; f.karte = 'stadt'; return f; };
  const f = auf(), los = (x) => { s.raten?.clear(); s.netzRein('anzeige', { an: 'Rosa', figur: x.id }, 'B'); };
  fremderDealer(s, p, 900);
  los(f); assert.equal(s.haft.length, 0);                       // nicht sein Viertel
  s.gebiete.get('hafen').besitzer = 'Ben';
  s.gunst.polizei = 100; let geschuetzt = 0;
  for (let i = 0; i < 40 && !s.haft.length; i++) { los(f); geschuetzt += s.haft.length ? 0 : 1; }
  assert.ok(geschuetzt > 0);
  s.gunst.polizei = 0;
  if (!s.haft.length) los(f);
  assert.equal(s.haft.length, 1);
  assert.ok(s.netzRaus().some((e) => e.name === 'festgenommen'));
});
