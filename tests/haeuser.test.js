// node --test haeuser.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { KARTEN } from '../spiel/stadt/welt.js';
import { ortFuer, ortsart } from '../spiel/regeln/orte.js';
import { neueFigur, viertelVon } from '../spiel/regeln/figuren.js';
import { einstellen } from '../spiel/regeln/handlungen.js';
import { raeuberSchicken } from '../spiel/regeln/gefahr.js';
import { razziaPlanen } from '../spiel/regeln/polizei.js';

const wuerfeln = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const STADT = KARTEN.stadt, abstand = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const tuer = (klasse) => STADT.tueren.find((t) => t.kaeuflich && t.klasse === klasse);
let uhr = 1.8e12;
function neu(name = 'Rosa', mehr = {}) {
  const s = new Imperium({ name, saat: 'raum', zufall: wuerfeln(name.length + 3), jetzt: () => uhr, ...mehr });
  s.weiter = (sek) => { for (let i = 0; i < sek * 20; i++) { uhr += 50; s.tick(0.05, { dx: 0, dy: 0 }); } };
  s.einbruchAb = s.naechsterRaub = s.naechstesEreignis = s.kontrolleAb = s.razziaAb = 1e9;
  return s;
}
const gut = (r) => { assert.equal(r.ok, true, r.text); return r; };
const schlecht = (r) => { assert.equal(r.ok, false, r.text); return r; };
const hin = (s, p) => Object.assign(s.ich, { karte: 'stadt', x: p.x, y: p.y });
const jemand = (s, als) => { const f = einstellen(s, neueFigur(s, 'passant', 'stadt', s.ich), als); f.merkmale = ['treu']; return f; };
function tauschen(alle, sek) {
  for (let i = 0; i < sek; i++) for (const a of alle) { a.weiter(1); for (const { id, wert } of a.gebietRaus()) if (id.startsWith('haus:')) for (const b of alle) if (b !== a) b.gebietRein(id, JSON.parse(JSON.stringify(wert))); }
}
function reich(name) { const s = neu(name, { wohnung: 'zuhause_1' }); s.konto.bank = 1e6; s.konto.geld = 30000; s.weiter(3); return s; }

test('Orte: der nächste zählt, versteck ist das eigene Zuhause', () => {
  const s = neu('Rosa', { wohnung: 'zuhause_14' }), z = STADT.zuhause.find((x) => x.id === 'zuhause_14');
  assert.deepEqual([s.heim.x, s.heim.y, s.heimviertel], [z.x, z.y, z.viertel]);
  assert.ok(abstand(s.ich, z) < 200);
  assert.equal(ortsart('eckladen_4'), 'laden');
  const k = ortFuer(s, 'stadt', 'kontakt');
  assert.ok(Object.entries(STADT.orte).filter(([id]) => /^kontakt/.test(id)).every(([, o]) => abstand(o, s.ich) >= abstand(k, s.ich) - 0.01));
  hin(s, k);
  assert.ok(s.nahe('kontakt') && !s.nahe('versteck'));
  gut(s.befehl('wareKaufen', { menge: 1 }));
  hin(s, s.heim);
  gut(s.befehl('lagern', { ware: 1 }));
  assert.ok(s.moeglich(s.heim.tuer).some((e) => e.befehl === 'entnehmen'));
});

test('Wohnungen: gleichzeitige Spieler liegen weit auseinander, Stand und Weltspeicher merken es', () => {
  for (const saat of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const x = ['Rosa', 'Ben', 'Ada', 'Tom'].map((n) => neu(n, { saat }));
    tauschen(x, 9);
    for (const a of x) for (const b of x) if (a !== b) assert.ok(abstand(a.heim, b.heim) > 2500, `${saat} ${a.name} ${b.name} ${abstand(a.heim, b.heim) | 0}`);
  }
  const alle = ['Rosa', 'Ben', 'Ada', 'Tom'].map((n) => neu(n, { wohnung: 'zuhause_3' }));
  tauschen(alle, 9);
  for (const a of alle) for (const b of alle) if (a !== b) {
    assert.ok(abstand(a.heim, b.heim) > 3000, `${a.name} ${b.name} ${abstand(a.heim, b.heim) | 0}`);
    const h = a.haeuser.get(b.heim.tuer);
    assert.ok(h?.zuhause && h.name === b.name, `${a.name} kennt ${b.name}`);
  }
  for (const s of alle) assert.ok(abstand(s.ich, s.heim) < 300 && [...s.haeuser.values()].filter((h) => h.zuhause && h.besitzer === 'ich').length === 1);
  const wieder = neu('Ben', { stand: JSON.parse(JSON.stringify(alle[1].stand())) });
  assert.equal(wieder.heim.tuer, alle[1].heim.tuer);
  // Ohne Spielstand, aber mit Eintrag im Raum: zurück in die alte Wohnung
  const ohne = neu('Ben');
  ohne.gebietRein(`haus:${alle[1].heim.tuer}`, { besitzer: 'Ben', zuhause: true, seit: 5 });
  assert.equal(ohne.heim.tuer, alle[1].heim.tuer);
});

test('Kaufen und verkaufen: nur vor Ort, billig auch bar, eins gehört nur einem', () => {
  const s = reich('Rosa'), h = tuer('huette'), v = tuer('villa');
  schlecht(s.befehl('hausKaufen', { haus: h.id, zahlart: 'bank' }));
  hin(s, v);
  schlecht(s.befehl('hausKaufen', { haus: v.id, zahlart: 'bar' }));
  hin(s, h);
  const [bank, bar] = s.moeglich(h.id).filter((e) => e.befehl === 'hausKaufen');
  assert.ok(bar.preis > bank.preis && bank.zahlart === 'bank' && bar.zahlart === 'bar');
  const reichtum = s.vermoegen, vorher = s.konto.geld;
  gut(s.befehl('hausKaufen', { haus: h.id, zahlart: 'bar' }));
  assert.equal(s.konto.geld, vorher - bar.preis);
  s.weiter(2);
  assert.ok(s.vermoegen > reichtum - bar.preis * 0.2);
  schlecht(s.befehl('hausKaufen', { haus: h.id }));
  const b = neu('Ben');
  b.weiter(3);
  for (const { id, wert } of s.gebietRaus()) b.gebietRein(id, wert);
  b.konto.bank = 1e6; hin(b, h);
  schlecht(b.befehl('hausKaufen', { haus: h.id }));
  assert.equal(b.moeglich(h.id).filter((e) => /^haus|umziehen/.test(e.befehl)).length, 0);
  gut(s.befehl('hausVerkaufen', { haus: h.id }));
  for (const { id, wert } of s.gebietRaus()) b.gebietRein(id, wert);
  gut(b.befehl('hausKaufen', { haus: h.id }));
});

test('Gleichzeitig gekauft: der frühere behält das Haus, der andere sein Geld', () => {
  const a = reich('Rosa'), b = reich('Ben'), h = tuer('haus');
  tauschen([a, b], 4);
  hin(a, h); hin(b, h);
  const vorher = b.konto.bank;
  gut(a.befehl('hausKaufen', { haus: h.id })); uhr += 200; gut(b.befehl('hausKaufen', { haus: h.id }));
  tauschen([a, b], 3);
  assert.equal(a.haeuser.get(h.id).besitzer, 'ich');
  assert.equal(b.haeuser.get(h.id).besitzer, 'Rosa');
  assert.equal(b.konto.bank, vorher);
  // Lange danach zählt eine angeblich ältere Behauptung nichts mehr.
  uhr += 100000;
  a.gebietRein(`haus:${h.id}`, { besitzer: 'Schwindler', zuhause: false, seit: 1 });
  assert.equal(a.haeuser.get(h.id).besitzer, 'ich');
});

test('Nutzung: Miete, Betten, Lager und Unterschlupf', () => {
  const s = reich('Rosa'), h = tuer('stadthaus');
  hin(s, h); gut(s.befehl('hausKaufen', { haus: h.id }));
  schlecht(s.befehl('hausNutzen', { haus: h.id, nutzung: 'toString' }));
  const betten = s.maxLeute;
  gut(s.befehl('hausNutzen', { haus: h.id, nutzung: 'leute' }));
  assert.equal(s.maxLeute, betten + 5);
  gut(s.befehl('hausNutzen', { haus: h.id, nutzung: 'vermieten' }));
  assert.equal(s.maxLeute, betten);
  const bank = s.konto.bank;
  s.wohnen.neuerTag();
  assert.ok(s.konto.bank > bank + 200);
  gut(s.befehl('hausNutzen', { haus: h.id, nutzung: 'versteck' }));
  s.konto.ware = 30;
  gut(s.befehl('hausLagern', { haus: h.id, ware: 30, geld: 1000 }));
  schlecht(s.befehl('hausVerkaufen', { haus: h.id }));
  const f = jemand(s, 'laeufer');
  gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', schritte: [{ handlung: 'holen', ziel: { platz: h.id }, was: 'ware', menge: 10 }], danach: 'warten' } }));
  s.weiter(8);
  assert.equal(f.ware, 10);
  assert.equal(s.haeuser.get(h.id).ware, 20);
  const t = neu('Rosa', { stand: JSON.parse(JSON.stringify(s.stand())) });
  assert.deepEqual([t.haeuser.get(h.id).ware, t.haeuser.get(h.id).geld, t.haeuser.get(h.id).nutzung], [20, 1000, 'versteck']);
  gut(s.befehl('hausLagern', { haus: h.id, ware: -20, geld: -1000 }));
  gut(s.befehl('hausNutzen', { haus: h.id, nutzung: 'unterschlupf' }));
  s.ich.leben = 0; s.ich.animation = 'liegen';
  s.weiter(6);
  assert.ok(abstand(s.ich, h) < 200, 'wacht im nahen Unterschlupf auf');
});

test('Umziehen: Ware bleibt, fährt mit oder wird getragen, die alte Adresse führt in die Irre', () => {
  for (const mitnahme of ['bleibt', 'selbst', 'leute']) {
    const s = reich('Rosa'), h = tuer('haus'), alt = s.heim;
    hin(s, h); gut(s.befehl('hausKaufen', { haus: h.id }));
    s.konto.lagerGeld = 900; s.konto.lagerWare = 12;
    hin(s, alt);
    if (mitnahme === 'leute') { schlecht(s.befehl('umziehen', { haus: h.id, mitnahme })); jemand(s, 'laeufer'); s.weiter(0.1); }
    gut(s.befehl('umziehen', { haus: h.id, mitnahme }));
    assert.equal(s.heim.tuer, h.id);
    assert.equal(s.heimviertel, h.viertel);
    assert.equal(s.konto.lagerGeld, 0);
    if (mitnahme === 'selbst') {
      const r = [...s.fahren.autos.values()][0].kofferraum;
      assert.equal(r.geld, 900); assert.equal(r.ware, 12);
      s.weiter(2);
      assert.equal(s.haeuser.has(alt.tuer), false, 'die leere Mietwohnung wird frei');
    } else assert.equal(s.haeuser.get(alt.tuer).geld, 900);
    if (mitnahme === 'leute') { s.weiter(200); assert.ok(s.konto.lagerGeld >= 750 && s.konto.lagerWare === 12, `${s.konto.lagerGeld} ${s.konto.lagerWare}`); }
    if (mitnahme !== 'bleibt') continue;
    const t = neu('Rosa', { stand: JSON.parse(JSON.stringify(s.stand())) });
    assert.deepEqual([t.heim.tuer, t.wohnen.adresse, t.versteck], [h.id, alt.tuer, 1]);
    // Räuber und Polizei kennen nur die alte Tür.
    assert.equal(s.wohnen.falscheTuer, true);
    raeuberSchicken(s, 'versteck', 1);
    const r = [...s.figuren.values()].find((f) => f.art === 'raeuber');
    assert.ok(abstand(r, alt) < abstand(r, h));
    razziaPlanen(s, 'versteck', 1);
    assert.equal(s.razzia.viertel, viertelVon({ karte: 'stadt', ...alt }));
    s.razzia = null;
    s.razziaPlanen('versteck', 5);
    assert.equal(s.wohnen.falscheTuer, false, 'wer redet, nennt die neue Adresse');
  }
});

test('Müll im Stand und aus dem Netz stört nicht', () => {
  const muell = [null, 5, 'x', [], {}, { liste: 5 }, { liste: [null, { id: '__proto__' }, { id: 't7', ware: -5, geld: NaN, nutzung: {}, stufe: 1e9 }], wohnt: 't7', adresse: {} }, { wohnt: '__proto__' }];
  for (const haeuser of muell) { const s = neu('Rosa', { stand: { ...neu('Rosa').stand(), haeuser } }); s.weiter(2); assert.ok(Number.isFinite(s.heim.x) && s.versteck < 10 && s.vermoegen >= 0); }
  const s = neu('Rosa');
  s.weiter(3);
  for (const id of ['haus:', 'haus:t7', 'haus:x', 'haus:__proto__', `haus:${s.heim.tuer}`]) for (const w of [...muell, { besitzer: {} }, { besitzer: 'x'.repeat(999), seit: 'a' }, { besitzer: 'vipern', zuhause: true, seit: 0 }]) assert.doesNotThrow(() => s.gebietRein(id, w));
  for (const t of STADT.tueren.filter((x) => x.kaeuflich)) s.gebietRein(`haus:${t.id}`, { besitzer: 'Gierig', zuhause: true, seit: 1 });
  const seine = [...s.haeuser.values()].filter((h) => h.besitzer === 'Gierig');
  assert.ok(seine.length <= 14 && seine.filter((h) => h.zuhause).length <= 1);
  for (const b of ['hausKaufen', 'hausVerkaufen', 'hausNutzen', 'hausLagern', 'umziehen']) for (const haus of [undefined, null, {}, '__proto__', 't7', 5]) assert.doesNotThrow(() => s.befehl(b, { haus, ware: 'x', geld: Infinity }));
});

test('Spielstände aus der kleinen Stadt: Leute rücken mit, man selbst wacht zu Hause auf', () => {
  const s = neu('Rosa', { wohnung: 'zuhause_1' });
  jemand(s, 'kaempfer');
  const g = JSON.parse(JSON.stringify(s.stand())), p = { x: g.leute[0].x, y: g.leute[0].y };
  g.version = 1; delete g.haeuser; g.hitze = {}; g.ich.x = 99999; g.ich.y = 5;
  g.leute[0].x -= 2736; g.leute[0].y -= 4224;
  const t = neu('Rosa', { stand: g }), f = [...t.figuren.values()].find((x) => x.art === 'kaempfer');
  assert.ok(abstand(f, p) < 60, `${f.x},${f.y}`);
  assert.ok(abstand(t.ich, t.heim) < 300);
  g.version = 2; g.haeuser = s.stand().haeuser; g.ich.x = -50;
  const u = neu('Rosa', { stand: g });
  assert.ok(abstand(u.ich, u.heim) < 300);
});
