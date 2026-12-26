import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { Logistik } from '../spiel/handel/logistik.js';
import { BOOTSPREISE, HALLEN, ankuenfteBei, grossErloes, grossTag, heimDazu, heimPlatz, liegegeld } from '../spiel/handel/hallen.js';
import { naechstesLager } from '../spiel/regeln/handel.js';
import { KARTEN, untergrund } from '../spiel/stadt/welt.js';
import { einstellen, schrittPruefen } from '../spiel/regeln/handlungen.js';
import { neueFigur, vorPlatz } from '../spiel/regeln/figuren.js';
import { TAG } from '../spiel/regeln/werte.js';

const zufall = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function neu(saat = 1, mehr = {}) {
  let uhr = 1.8e12;
  const s = new Imperium({ name: 'Rosa', zufall: zufall(saat), saat: `h${saat}`, jetzt: () => uhr, wohnung: 'zuhause_1', ...mehr });
  s.wege.hallen = ['bootssteg'];
  s.einbruchAb = s.naechsterRaub = s.naechstesEreignis = s.kontrolleAb = s.razziaAb = 1e9;
  s.weiter = (sek) => { for (let i = 0; i < sek * 20; i++) { s.tick(0.05, { dx: 0, dy: 0 }); uhr += 50; } };
  s.meldungen = [];
  const melden = s.melden.bind(s);
  s.melden = (t, art) => { s.meldungen.push(t); melden(t, art); };
  return s;
}
const zu = (s, ort) => { const o = KARTEN.stadt.orte[ort]; s.ich.x = o.x; s.ich.y = o.y; };
const gut = (r) => { assert.equal(r.ok, true, r.text); return r; };
const laeufer = (s) => {
  const f = einstellen(s, neueFigur(s, 'passant', 'stadt', { x: s.heim.x + 40, y: s.heim.y }), 'laeufer');
  Object.assign(f, { merkmale: [], werte: { verkauf: 1, kampf: 1, tempo: 5, loyalitaet: 5 } });
  f.k.zivil = false;
  return f;
};
const bisZu = (s, fertig, max = 600) => { for (let i = 0; i < max && !fertig(); i++) s.weiter(1); assert.ok(fertig(), 'nicht fertig geworden'); };
// Alles, was irgendwo liegt: Halle, an Bord, Zug, eigene Lager, zu Hause, in Taschen.
function alles(s) {
  const l = s.logistik;
  let n = s.konto.ware + s.konto.lagerWare;
  for (const m of [...l.bestand.values(), ...l.wartend.values()]) n += m;
  for (const e of l.anbord) n += e.menge;
  for (const f of l.fracht) n += f.menge;
  for (const f of s.figuren.values()) if (f.besitzer === 'ich' && f !== s.ich) n += f.ware;
  for (const [, h] of s.wohnen.eigene()) n += h.ware;
  return Math.round(n * 100) / 100;
}

test('Hallen: drei Stück an den Ankunftsorten, mit Platz und Inhalt', () => {
  const s = neu(), hallen = s.logistik.hallen;
  assert.deepEqual([...hallen.values()].map((h) => h.art), ['hafen', 'flugplatz', 'bahnhof']);
  for (const h of hallen.values()) {
    assert.ok(Number.isFinite(h.x) && Number.isFinite(h.y) && h.platz > 0 && h.ware === 0 && h.name);
    assert.ok(KARTEN.stadt.orte[h.id]);
  }
});

test('Mit dem Boot: erst an Bord, nach dem Anlegen in der Hafenhalle, nichts doppelt', () => {
  const s = neu();
  assert.equal(s.logistik.ankuenfte.find((a) => a.id === 'boot_bootssteg').phase, 'liegt', 'das eigene Boot liegt am Steg');
  assert.equal(s.logistik.ankunft('bootssteg', 30, null, true), true);
  assert.equal(s.logistik.vorrat('bootssteg'), 0);
  assert.equal(alles(s), 30);
  bisZu(s, () => s.logistik.vorrat('bootssteg') === 30, 90);
  const boot = s.logistik.ankuenfte.find((a) => a.id === 'boot_bootssteg');
  assert.deepEqual([boot.phase, boot.menge], ['laedt', 30]);
  assert.equal(s.konto.lagerWare, 0);
  assert.equal(alles(s), 30);
  assert.ok(s.meldungen.some((t) => /Hafenhalle/.test(t)), s.meldungen.join(' | '));
});

test('Halle voll: der Rest wartet an Bord, kostet später Liegegeld und kommt nach', () => {
  const s = neu(), voll = HALLEN.bootssteg.platz;
  s.konto.bank = 10000;
  s.logistik.ankunft('bootssteg', voll + 50);
  assert.equal(s.logistik.vorrat('bootssteg'), voll);
  assert.equal(alles(s), voll + 50);
  assert.ok(s.meldungen.some((t) => /voll/.test(t)));
  const kosten = () => s.meldungen.filter((t) => t.includes('Liegegeld,'));
  s.weiter(TAG - 10);
  assert.equal(kosten().length, 0);
  s.weiter(20);
  assert.equal(kosten().length, 1, s.meldungen.join(' | '));
  assert.ok(kosten()[0].startsWith(`${liegegeld(50)} $`));
  zu(s, 'bootssteg');
  gut(s.befehl('lagerHolen', { platz: 'bootssteg', menge: 20 }));
  s.weiter(1);
  assert.equal(s.logistik.vorrat('bootssteg'), voll);
  assert.equal(alles(s), voll + 50);
});

test('Selbst in der Halle holen und bringen', () => {
  const s = neu();
  laeufer(s);
  s.logistik.ankunft('flugplatz', 40, { gras: 10, lsd: 10 });
  assert.equal(s.befehl('lagerHolen', { platz: 'flugplatz' }).ok, false, 'nur vor Ort');
  zu(s, 'flugplatz');
  const da = s.moeglich('flugplatz').find((m) => m.befehl === 'lagerHolen');
  assert.ok(da?.schickbar, JSON.stringify(da));
  gut(s.befehl(da.befehl, da.daten));
  const n = s.konto.ware;
  assert.ok(n > 0 && n + s.logistik.vorrat('flugplatz') === 40);
  assert.ok(s.moeglich('flugplatz').some((m) => m.befehl === 'lagerBringen'));
  gut(s.befehl('lagerBringen', { platz: 'flugplatz', menge: n }));
  assert.deepEqual([s.konto.ware, s.logistik.vorrat('flugplatz'), alles(s)], [0, 40, 40]);
});

test('Läufer holt aus der Hafenhalle und bringt es nach Hause', () => {
  const s = neu();
  assert.deepEqual(schrittPruefen({ handlung: 'holen', was: 'ware', ziel: { ort: 'bootssteg' } }).ziel, { platz: 'bootssteg' });
  assert.deepEqual(schrittPruefen({ handlung: 'kaufen', ziel: { ort: 'bootssteg' } }).ziel, { ort: 'bootssteg' });
  const f = laeufer(s);
  s.logistik.ankunft('bootssteg', 15);
  gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', danach: 'zurueck', schritte: [{ handlung: 'holen', was: 'ware', ziel: { ort: 'bootssteg' } }, { handlung: 'bringen', was: 'ware', ziel: { ort: 'versteck' } }] } }));
  bisZu(s, () => s.konto.lagerWare === 15);
  assert.deepEqual([s.logistik.vorrat('bootssteg'), f.ware, alles(s)], [0, 0, 15]);
});

test('Zu Hause ist nur begrenzt Platz; alte Stände behalten alles', () => {
  const s = neu();
  assert.deepEqual(s.heimPlatz(), { belegt: 0, platz: 40 });
  s.versteck = 2;
  assert.equal(s.heimPlatz().platz, 80);
  s.versteck = 0;
  zu(s, 'versteck');
  s.ich.x = s.heim.x; s.ich.y = s.heim.y;
  s.konto.ware = 15; s.konto.lagerWare = 30;
  gut(s.befehl('lagern', { ware: 15 }));
  assert.deepEqual([s.konto.lagerWare, s.konto.ware], [40, 5]);
  const r = s.befehl('lagern', { ware: 5 });
  assert.deepEqual([r.ok, r.text], [false, 'Zu Hause ist kein Platz mehr.']);
  s.konto.lagerWare = 500;                       // wie aus einem alten Stand
  const alt = neu(1, { stand: JSON.parse(JSON.stringify(s.stand())) });
  assert.deepEqual([alt.konto.lagerWare, alt.heimPlatz().belegt], [500, 500]);
  alt.ich.x = alt.heim.x; alt.ich.y = alt.heim.y;
  gut(alt.befehl('entnehmen', { ware: 10 }));
  assert.equal(alles(alt), 505);
});

test('Geschenke: was zu Hause nicht passt, geht in die Hafenhalle', () => {
  const s = neu();
  assert.equal(heimDazu(s, { schnee: 100 }), 60);
  assert.deepEqual([s.konto.lagerWare, s.logistik.vorrat('bootssteg'), alles(s)], [40, 60, 100]);
});

for (const mitLager of [true, false]) {
  test(`Läufer mit Ware, zu Hause voll: ${mitLager ? 'ins nächste Lager' : 'er wartet und sagt Bescheid'}`, () => {
    const s = neu(), f = laeufer(s);
    s.konto.lagerWare = 35;
    if (mitLager) s.bauten.set('b1', { art: 'lager', stufe: 1, besitzer: 'ich', schaden: 0, fertigIn: 0 });
    f.ware = 20;
    gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', danach: 'zurueck', schritte: [{ handlung: 'bringen', was: 'ware', ziel: { ort: 'versteck' } }] } }));
    if (mitLager) {
      bisZu(s, () => s.logistik.vorrat('b1') === 15, 900);
      assert.deepEqual([s.konto.lagerWare, f.ware], [40, 0]);
      assert.ok(Math.hypot(vorPlatz('b1').x - f.x, vorPlatz('b1').y - f.y) < 600);
    } else {
      s.weiter(400);
      assert.deepEqual([s.konto.lagerWare, f.ware], [40, 15]);
      assert.equal(s.meldungen.filter((t) => /wartet/.test(t)).length, 1, s.meldungen.join(' | '));
      s.konto.lagerWare = 0;
      bisZu(s, () => f.ware === 0, 200);
      assert.equal(s.konto.lagerWare, 15);
    }
    assert.equal(alles(s), mitLager ? 55 : 15);
  });
}

test('Speichern und Laden: Halle und Ware an Bord bleiben; alte Stände ohne `anbord`', () => {
  const s = neu();
  while (s.logistik.ankuenfte.some((a) => a.halle === 'x' || (a.id === 'flug_flugplatz' && a.phase === 'laedt'))) s.weiter(1);
  s.logistik.ankunft('bootssteg', HALLEN.bootssteg.platz + 30, { gras: 20, lsd: 40 });
  s.logistik.ankunft('flugplatz', 25, null, true);
  const vorher = alles(s), stand = JSON.parse(JSON.stringify(s.logistik.stand()));
  const imp = { ...s, konto: s.konto, bauten: new Map(), figuren: new Map(), melden() {} };
  const l = new Logistik(Object.assign(Object.create(s), imp), stand);
  const summe = (x) => [...x.wartend.values()].reduce((a, b) => a + b, 0) + x.anbord.reduce((a, e) => a + e.menge, 0);
  assert.equal(summe(l), vorher);
  assert.deepEqual(l.mischungVon('bootssteg'), s.logistik.mischungVon('bootssteg'));
  const geladen = neu(1, { stand: JSON.parse(JSON.stringify(s.stand())) });
  geladen.weiter(120);
  assert.equal(geladen.logistik.vorrat('flugplatz'), 25);
  assert.equal(alles(geladen), vorher);
  delete stand.anbord;
  stand.wartend = [['bootssteg', 700]];
  const alt = new Logistik(s, stand);
  assert.equal(alt.vorrat('bootssteg'), 700, 'mehr als Platz ist: nichts geht verloren');
  for (const kaputt of [null, 5, [null], [{ halle: '__proto__', menge: 5 }], [{ halle: 'bootssteg', menge: -1 }], [{ halle: 'bootssteg', menge: 'x' }]]) assert.equal(new Logistik(s, { anbord: kaputt }).anbord.length, 0);
});

test('Bestellung mit Boot landet in der Halle, auch wenn beim Speichern noch unterwegs', () => {
  const s = neu();
  s.wege.auto.bootssteg = 40; s.konto.lagerGeld = 5000;
  s.weiter(20);
  const b = neu(1, { stand: JSON.parse(JSON.stringify(s.stand())) });
  assert.deepEqual([b.logistik.vorrat('bootssteg'), alles(b)], [0, 40], 'noch an Bord');
  bisZu(b, () => b.logistik.vorrat('bootssteg') > 0, 200);
  assert.equal(b.konto.lagerWare, 0);
});

test('Boote und Flugzeuge: nur aus der Zeit berechnet, fahren auf dem Wasser und gleiten ruhig', () => {
  const vorher = new Map();
  for (let t = 1.8e9; t < 1.8e9 + 600; t += 0.1) {
    for (const a of ankuenfteBei(t, () => 0)) {
      const b = vorher.get(a.id);
      if (b && t - b.t < 0.15) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 40, `${a.id} springt`);
      if (a.art === 'boot') assert.equal(untergrund('stadt', a.x, a.y), 'wasser', `${a.id} ${a.phase} an Land bei ${a.x} ${a.y}`);
      assert.ok(Number.isFinite(a.winkel) && a.rest >= 0);
      vorher.set(a.id, { ...a, t });
    }
  }
  assert.equal(vorher.size, 5);
  assert.deepEqual(ankuenfteBei(123456, () => 0), ankuenfteBei(123456, () => 0));
});

test('Der Güterzug steht in der Liste, wenn er am Güterbahnhof ist, und bringt die Fracht in die Halle', () => {
  const s = neu();
  s.logistik.ankunft('zug', 50);
  let da = false;
  for (let i = 0; i < 1200 && s.logistik.vorrat('gueterbahnhof') < 50; i++) { s.weiter(1); da ||= s.logistik.ankuenfte.some((a) => a.art === 'zug' && a.phase === 'laedt'); }
  assert.ok(da);
  assert.equal(alles(s) >= 25, true);
});

test('Hafenhalle: ohne sie kommt kein Boot, bauen am Steg, alte Stände mit Boot oder Ware haben sie schon', () => {
  const s = neu(31); s.wege.hallen = [];
  assert.equal(s.logistik.hallen.has('bootssteg'), false);
  assert.equal(s.logistik.ankunft('bootssteg', 20), false);
  s.konto.lagerWare = 0;
  heimDazu(s, { schnee: 60 });
  assert.equal(s.konto.lagerWare, 60, 'ohne Halle bleibt alles zu Hause, nichts geht verloren');
  s.konto.geld = 2000; s.konto.bank = 5000;
  zu(s, 'bootssteg');
  assert.equal(s.befehl('wegAusbauen', { art: 'boot' }).ok, false);
  assert.ok(s.moeglich('bootssteg').some((x) => x.befehl === 'halleBauen' && !x.gesperrt));
  gut(s.befehl('halleBauen', { ort: 'bootssteg' }));
  assert.equal(s.konto.geld, 1500);
  assert.equal(s.befehl('bootBestellen', { ort: 'bootssteg', menge: 20 }).ok, false, 'noch kein Boot');
  gut(s.befehl('stegAusbauen', { ort: 'bootssteg', was: 'boot' }));
  assert.equal(s.konto.geld, 1200);
  assert.ok(s.logistik.hallen.has('bootssteg'));
  const stand = JSON.parse(JSON.stringify(s.stand()));
  assert.equal(new Imperium({ name: 'Rosa', stand }).wege.hallen.length, 1);
  delete stand.wege.hallen;
  stand.wege.boot = 2;
  const alt = new Imperium({ name: 'Rosa', stand });
  assert.deepEqual([alt.wege.boot, alt.wege.stufen.bootssteg, alt.wege.auto.bootssteg], [0, { halle: 2, boot: 2 }, 90], 'alte Dauerlieferung wird zum größeren Boot');
  assert.equal(new Imperium({ name: 'Rosa', stand }).wege.hallen.length, 1, 'hat schon ein Boot');
  stand.wege.boot = 0;
  assert.equal(new Imperium({ name: 'Rosa', stand }).wege.hallen.length, 0);
  assert.equal(new Imperium({ name: 'Rosa' }).wege.hallen.length, 0);
});

test('Yachthafen und Pier Ost: eigene Halle, Boote legen dort an, umstellen, abholen und Speichern', () => {
  const s = neu(32); s.wege.hallen = [];
  s.konto.geld = 5000; s.konto.bank = 5000;
  zu(s, 'bootssteg');
  assert.equal(s.befehl('halleBauen', { ort: 'bootssteg_2' }).ok, false, 'nur vor Ort');
  for (const id of ['bootssteg_2', 'bootssteg_3']) {
    zu(s, id);
    assert.ok(s.moeglich(id).some((x) => x.befehl === 'halleBauen' && !x.gesperrt));
    gut(s.befehl('halleBauen', { ort: id }));
    s.logistik.ankunft('bootssteg', 20);
    assert.equal(s.logistik.vorrat(id), 20, 'die Ware liegt am gewählten Steg');
    const holen = s.moeglich(id).find((x) => x.befehl === 'lagerHolen' && !x.gesperrt);
    assert.ok(holen, 'abholen geht');
    s.konto.ware = 0;
    gut(s.befehl(holen.befehl, holen.daten));
    assert.equal(s.konto.ware, 20);
    assert.equal(s.logistik.vorrat(id), 0);
    s.konto.ware = 0;
  }
  assert.ok(s.moeglich('bootssteg_2').some((x) => x.befehl === 'hafenWaehlen'));
  gut(s.befehl('hafenWaehlen', { ort: 'bootssteg_2' }));
  gut(s.befehl('stegAusbauen', { ort: 'bootssteg_3', was: 'boot' }));
  zu(s, 'bootssteg_2');
  gut(s.befehl('stegAusbauen', { ort: 'bootssteg_2', was: 'boot' }));
  s.logistik.ankunft('bootssteg', 30, null, true);
  const b = new Imperium({ name: 'Rosa', stand: JSON.parse(JSON.stringify(s.stand())) });
  assert.deepEqual([b.wege.hallen, b.wege.hafen], [['bootssteg_2', 'bootssteg_3'], 'bootssteg_2']);
  assert.equal(b.logistik.anbord[0].halle, 'bootssteg_2');
  s.weiter(200);
  assert.ok(s.logistik.vorrat('bootssteg_2') >= 30);
});

test('Zurückgegebene Ware hält die Grenze zu Hause ein, der Rest geht in die Halle', () => {
  const s = neu(21);
  const { platz } = heimPlatz(s);
  s.konto.lagerWare = platz - 2;
  const d = einstellen(s, neueFigur(s, 'passant', 'stadt', { x: s.heim.x + 40, y: s.heim.y }), 'dealer');
  s.konto.geld = 5000;
  d.erfahrung = 200; d.werte.verkauf = 5;
  const { mannschaft } = gut(s.befehl('mannschaftGruenden', { figur: d.id, art: 'verkauf', ort: 'hafen' }));
  s.bewohner.mannschaften.liste.get(mannschaft).ware = 10;
  gut(s.befehl('mannschaftAufloesen', { mannschaft }));
  assert.equal(s.konto.lagerWare, platz);
  assert.equal(s.logistik.anbord.reduce((n, e) => n + e.menge, s.logistik.vorrat('bootssteg')), 8, 'der Rest ist unterwegs zur Halle');
});

test('Ein leerer Dealer holt Ware aus der eigenen Halle', () => {
  const s = neu(22);
  s.logistik.ankunft('bootssteg', 30);
  const d = einstellen(s, neueFigur(s, 'passant', 'stadt', { ...KARTEN.stadt.orte.bootssteg }), 'dealer');
  Object.assign(d, { merkmale: [], ware: 0 });
  d.k.zivil = false;
  assert.equal(naechstesLager(s, d), 'bootssteg');
  d.auftrag = { typ: 'verkaufen', viertel: 'hafen' };
  s.weiter(60);
  assert.ok(s.logistik.vorrat('bootssteg') < 30, `${s.logistik.vorrat('bootssteg')}`);
});

test('Am eigenen Steg bestellen: bezahlt, Boot kommt, dann erst liegt es in der Halle', () => {
  const s = neu();
  s.wege.hallen = ['bootssteg_2'];
  s.konto.geld = 5000;
  assert.equal(s.befehl('bootBestellen', { ort: 'bootssteg_2', menge: 100 }).ok, false, 'zu weit weg');
  zu(s, 'bootssteg_2');
  const a = s.moeglich('bootssteg_2');
  assert.ok(a.some((x) => x.befehl === 'bootBestellen' && x.regler.max === 100 && x.regler.min === 20 && x.regler.stueckpreis < 7.5));
  assert.ok(!a.some((x) => x.befehl === 'einkaufen'));
  assert.equal(s.befehl('bootBestellen', { ort: 'bootssteg_2', menge: 10 }).ok, false);
  assert.equal(s.befehl('bootBestellen', { ort: 'bootssteg', menge: 20 }).ok, false, 'keine Halle');
  gut(s.befehl('bootBestellen', { ort: 'bootssteg_2', menge: 80 }));
  assert.equal(s.konto.geld, 5000 - 80 * 6.5);
  assert.equal(s.logistik.vorrat('bootssteg_2'), 0);
  assert.equal(s.befehl('bootBestellen', { ort: 'bootssteg_2', menge: 60 }).ok, false, 'was unterwegs ist, belegt Platz');
  const lage = () => s.logistik.ankuenfte.find((a) => a.id === 'boot_yacht'), folge = [];
  assert.equal(lage().phase, 'faehrt');
  assert.ok(s.logistik.hallen.get('bootssteg_2').bootIn <= 83);
for (let i = 0; i < 125; i++) {
    const x = lage()?.phase ?? 'weg';
    if (folge.at(-1) !== x && x !== 'liegt') folge.push(x);
    if (i === 75) gut(s.befehl('bootBestellen', { ort: 'bootssteg_2', menge: 20 }));
    s.weiter(1);
    if (i === 70) assert.equal(s.logistik.vorrat('bootssteg_2'), 0, 'noch auf See');
    if (i === 98) assert.equal(s.logistik.vorrat('bootssteg_2'), 80);
  }
  assert.deepEqual(folge.slice(0, 5), ['faehrt', 'weg', 'kommt', 'laedt', 'faehrt'], 'die zweite Bestellung holt es danach');
  bisZu(s, () => s.logistik.vorrat('bootssteg_2') === 100, 100);
  s.logistik.entnehmen('bootssteg_2', 20);
  assert.equal(alles(s), 80);
  assert.equal(s.logistik.unterwegsNach('bootssteg_2'), 0);
});

test('Verkäufer holen nur aus Hallen, die man gebaut hat oder wirklich nutzt', () => {
  const s = neu(), da = () => s.bewohner.mannschaften.quellen().map((q) => q.id);
  s.wege.hallen = [];
  assert.deepEqual(da(), ['versteck']);
  s.wege.hallen = ['bootssteg_3'];
  assert.deepEqual(da(), ['versteck', 'bootssteg_3']);
  s.logistik.ankunft('gueterbahnhof', 10);
  assert.deepEqual(da(), ['versteck', 'bootssteg_3', 'gueterbahnhof']);
});

test('Halle und Boot ausbauen: erst die Halle, am Hafen passt mehr als im Yachthafen, bleibt im Spielstand', () => {
  const s = neu();
  s.wege.hallen = ['bootssteg', 'bootssteg_2'];
  s.konto.geld = 1e5;
  zu(s, 'bootssteg_2');
  assert.match(s.befehl('stegAusbauen', { ort: 'bootssteg_2', was: 'boot' }).text, /erst die Halle/);
  gut(s.befehl('stegAusbauen', { ort: 'bootssteg_2', was: 'halle' }));
  gut(s.befehl('stegAusbauen', { ort: 'bootssteg_2', was: 'boot' }));
  const h = s.logistik.hallen;
  assert.deepEqual([h.get('bootssteg_2').platz, h.get('bootssteg_2').ladung], [500, 220]);
  assert.ok(HALLEN.bootssteg.boot.every((n, i) => n > HALLEN.bootssteg_2.boot[i] && n <= HALLEN.bootssteg.stufen[i]));
  const langsam = s.logistik.hallen.get('bootssteg_2').bootIn;
  gut(s.befehl('bootBestellen', { ort: 'bootssteg_2', menge: 220 }));
  assert.ok(s.logistik.hallen.get('bootssteg_2').bootIn > langsam + 20, 'mehr Ware dauert länger');
  s.weiter(40);
  const stand = JSON.parse(JSON.stringify(s.stand())), b = neu(1, { stand, jetzt: s.jetzt });
  b.wege.hallen = ['bootssteg', 'bootssteg_2'];
  assert.deepEqual(b.wege.stufen.bootssteg_2, { halle: 2, boot: 2 });
  assert.ok(Math.abs(b.logistik.hallen.get('bootssteg_2').bootIn - s.logistik.hallen.get('bootssteg_2').bootIn) <= 2, 'die Fahrt geht weiter');
});

test('Mehr als 2 kg holen: hin und her, bis alles da ist', () => {
  for (const wie of [{ menge: 70 }, { alles: true }]) {
    const s = neu(3), f = laeufer(s);
    s.wege.hallen = ['bootssteg', 'bootssteg_2'];
    s.logistik.ankunft('gueterbahnhof', 100);
    s.logistik.bahnraubAb = s.logistik.ueberfallAb = 1e9;   // Überfälle auf Bahnhof und Wagen gehören nicht hierher
    gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', danach: 'zurueck', schritte: [{ handlung: 'holen', was: 'ware', ziel: { ort: 'gueterbahnhof' }, ...wie }, { handlung: 'bringen', was: 'ware', ziel: { ort: 'bootssteg' } }] } }));
    const soll = wie.menge ?? 100;
    let gaenge = 0, war = 0, meist = 0;
    for (let i = 0; i < 1500 && f.auftrag.typ === 'liste'; i++) { s.weiter(1); meist = Math.max(meist, f.ware); if (f.ware >= 1 && war < 1) gaenge++; war = f.ware; }
    assert.equal(s.logistik.vorrat('bootssteg'), soll);
    assert.deepEqual([gaenge, meist], [Math.ceil(soll / 20), 20]);
    assert.ok(s.meldungen.some((m) => /2 von 2 erledigt/.test(m)), s.meldungen.slice(-3).join(' / '));
  }
});

test('Nach Hause holen: mehrere Gänge auch ohne eigenen Schritt fürs Abliefern', () => {
  const s = neu(4), f = laeufer(s);
  s.logistik.ankunft('gueterbahnhof', 50);
  s.logistik.bahnraubAb = s.logistik.ueberfallAb = 1e9;   // Überfälle auf Bahnhof und Wagen gehören nicht hierher
  gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', danach: 'zurueck', schritte: [{ handlung: 'holen', was: 'ware', ziel: { ort: 'gueterbahnhof' }, menge: 38 }] } }));
  bisZu(s, () => f.auftrag.typ !== 'liste', 900);
  assert.equal(s.konto.lagerWare, 38);
});

test('Großabnehmer am Steg: Überschuss verkaufen, je mehr am Tag, desto billiger, auch von allein', () => {
  const s = neu();
  s.wege.hallen = ['bootssteg'];
  s.logistik.ankunft('bootssteg', 300);
  assert.equal(s.befehl('stegVerkaufen', { ort: 'bootssteg', menge: 50 }).ok, false, 'zu weit weg');
  zu(s, 'bootssteg');
  for (let i = 0; i < 200 && s.logistik.vorrat('bootssteg') < 300; i++) s.weiter(1);
  assert.equal(s.logistik.vorrat('bootssteg'), 300);
  for (const menge of [NaN, -5, 5, 301, '50']) assert.equal(s.befehl('stegVerkaufen', { ort: 'bootssteg', menge }).ok, false);
  const geld = s.konto.geld, a = s.befehl('stegVerkaufen', { ort: 'bootssteg', menge: 100 }), b = s.befehl('stegVerkaufen', { ort: 'bootssteg', menge: 100 });
  gut(a); gut(b);
  assert.ok(a.betrag > b.betrag && b.betrag > 450, `${a.betrag} ${b.betrag}`);
  assert.equal(Math.round(s.konto.geld - geld), Math.round(a.betrag + b.betrag));
  assert.equal(s.logistik.vorrat('bootssteg'), 100);
  gut(s.befehl('stegAbgabe', { ort: 'bootssteg', menge: 40 }));
  const t = new Imperium({ name: 'Rosa', saat: 's', zufall: () => 0.5, jetzt: () => 1.8e12, stand: JSON.parse(JSON.stringify(s.stand())) });
  assert.deepEqual(t.wege.abgabe, { bootssteg: 40 });
  assert.equal(t.wege.gross.n, 200);
  const heim = s.konto.lagerGeld;
  grossTag(s);
  assert.equal(s.logistik.vorrat('bootssteg'), 40);
  assert.ok(s.konto.lagerGeld > heim + 270);
  // Endlos im Kreis bestellen und verkaufen lohnt sich nicht: Am Ende zahlt er weniger als das beste Boot kostet
  s.wege.gross = { tag: s.konto.tag, n: 800 };
  assert.ok(grossErloes(s, { schnee: 100 }) < 100 * Math.min(...BOOTSPREISE));
});

test('Läufer im Kreis: voller Laden, weiter zum nächsten, Rest zurück in die Halle, wieder von vorn', () => {
  const s = neu(), f = laeufer(s), wirte = s.bewohner.wirte.lokale, l = [...wirte.values()].filter((x) => x.will && x.klasse !== 'nobel').sort((a, b) => Math.hypot(a.ort.x - KARTEN.stadt.orte.bootssteg.x, a.ort.y - KARTEN.stadt.orte.bootssteg.y) - Math.hypot(b.ort.x - KARTEN.stadt.orte.bootssteg.x, b.ort.y - KARTEN.stadt.orte.bootssteg.y)).slice(0, 2);
  for (const x of l) Object.assign(x, { wer: 'ich', seit: 1, vertrag: { menge: 10, preis: 40, holt: false, tag: 0 }, sorte: 'schnee' });
  l[0].bestand = l[0].ort.platz; l[1].bestand = 9;
  s.logistik.wartend.set('bootssteg', 50);
  f.x = KARTEN.stadt.orte.bootssteg.x; f.y = KARTEN.stadt.orte.bootssteg.y; f.ware = f.geld = 0;
  const bringen = (x) => ({ handlung: 'bringen', was: 'ware', ziel: { ort: x.id } });
  gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', danach: 'zurueck', wiederholen: true, schritte: [{ handlung: 'holen', was: 'ware', alles: true, ziel: { ort: 'bootssteg' } }, bringen(l[0]), bringen(l[1])] } }));
  let geholt = 0, vorher = 0;
  for (let i = 0; i < 900 && geholt < 3; i++) { s.weiter(1); if (f.ware > vorher) geholt++; vorher = f.ware; }
  assert.equal(geholt, 3, 'dritte Runde');
  assert.equal(s.konto.lagerWare, 0, 'nichts landet zu Hause');
  assert.ok(l[1].gebracht > 0);
});
