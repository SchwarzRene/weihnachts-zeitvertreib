// node --test spitzel.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { Spitzel } from '../spiel/leute/spitzel.js';
import { AKTIEN, marktwert, pleiteSeit, schicksal, spanne } from '../spiel/geld/boerse.js';
import { KARTEN } from '../spiel/stadt/welt.js';
import { TAG } from '../spiel/regeln/werte.js';

const VIERTEL = KARTEN.stadt.viertel.map((v) => v.id).filter((v) => v !== 'umland');
const THEMEN = ['razzia', 'militaer', 'revier', 'radar', 'streifen', 'hitze', 'angriff', 'lager', 'verraeter', 'geschaeft', 'wer_zahlt', 'firma'];
const mitte = (id) => { const v = KARTEN.stadt.viertel.find((x) => x.id === id); return { x: v.x + v.b / 2, y: v.y + v.h / 2 }; };
function wuerfeln(saat) {
  return () => { saat = (saat + 0x6d2b79f5) | 0; let t = Math.imul(saat ^ (saat >>> 15), 1 | saat); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Kleinste Welt, die der Spitzel braucht. Die Person steht immer beim Spieler. */
class Welt {
  constructor(saat = 1, mehr = {}) {
    Object.assign(this, { name: 'Anna', saat: 'test', zeit: 0, start: 1.7e12, konto: { geld: 1e6, lagerGeld: 0, ansehen: 0, tag: 1 }, vermoegen: 0, figuren: new Map(), fremde: new Map(), geplant: [], einsaetze: [],
      hitze: new Map(VIERTEL.map((v) => [v, 10])), gunst: {}, gebiete: new Map(), bauten: new Map(), fahren: { radar: [] }, logistik: { fahrzeuge: new Map() }, rivalen: { gruppen: new Map([['vipern', { geld: 5000 }], ['krone', { geld: 20000 }]]) },
      meldungen: [], ausgegeben: 0, fahndung: 0, zufall: wuerfeln(saat), ...mehr });
    this.ich = { id: 'ich', art: 'spieler', karte: 'stadt', ...mitte('markt') };
    this.nummer = 0;
    this.spitzel = new Spitzel(this);
  }
  jetzt = () => this.start + this.zeit * 1000;
  nahe = () => true;
  figur(id) { return this.figuren.get(id) ?? null; }
  zahlen(n, art) { assert.equal(art, 'bar'); if (this.konto.geld < n) return false; this.konto.geld -= n; this.ausgegeben += n; return true; }
  gutschreiben(n) { this.konto.geld += n; this.ausgegeben -= n; }
  melden(text) { assert.equal(typeof text, 'string'); this.meldungen.push(text); }
  fahndungPlus(n) { this.fahndung += n; }
  hitzePlus() {}
  neu(art, viertel = 'markt', mehr = {}) { const f = { id: `n${++this.nummer}`, art, name: `Person${this.nummer}`, karte: 'stadt', ...mitte(viertel), leben: 100, besitzer: null, merkmale: [], ...mehr }; this.figuren.set(f.id, f); return f; }
  hin(f) { this.ich.x = f.x; this.ich.y = f.y; }
  warten(sekunden, dt = 0.5) { for (let t = 0; t < sekunden; t += dt) { const tag = Math.floor(this.zeit / TAG); this.zeit += dt; this.spitzel.tick(dt); if (Math.floor(this.zeit / TAG) > tag) this.spitzel.neuerTag(); } }
  fragen(f, thema, betrag = 5000, mehr = {}) { if (f.x) this.hin(f); return this.spitzel.befehl('fragen', { figur: f.id, thema, betrag, ...mehr }); }
}
const wahrheiten = (s) => s.stand().wissen.map((w) => w.e === true);

test('fragen: nur nah, nur bar, einmal am Tag, unbekannte Befehle gehen weiter', () => {
  const w = new Welt(), f = w.neu('passant');
  w.ich.x += 500;
  assert.equal(w.spitzel.befehl('fragen', { figur: f.id, thema: 'hitze', betrag: 100 }).ok, false);
  assert.equal(w.ausgegeben, 0);
  assert.equal(w.fragen(f, 'hitze', 100).ok, true);
  assert.equal(w.fragen(f, 'hitze', 100).ok, false);
  assert.equal(w.spitzel.befehl('laufen', {}), null);
  w.konto.geld = 0;
  assert.equal(w.fragen(w.neu('passant'), 'hitze', 100).ok, false);
});

test('wissen verrät nicht, ob es stimmt: gleiche Felder, gleiche Vorlagen, keine Methode', () => {
  const w = new Welt(3), formen = { true: new Set(), false: new Set() }, worte = { true: new Set(), false: new Set() };
  w.bauten.set('b1', { besitzer: 'krone', art: 'lager' });
  w.fahren.radar = [mitte('markt'), mitte('hafen')];
  for (let i = 0; i < 900; i++) {
    w.geplant = i % 2 ? [{ typ: 'razzia', viertel: 'markt', wann: w.zeit + 150 }, { typ: 'angriff', viertel: 'markt', wann: w.zeit + 100, gruppe: 'krone' }] : [];
    const art = ['passant', 'haendler', 'rivale'][i % 3];
    w.fragen(w.neu(art), THEMEN[i % THEMEN.length], 9000);
    const e = w.spitzel.wissen.at(-1), echt = w.spitzel.stand().wissen.at(-1);
    if (!e || e.gesehen) continue;
    Object.defineProperty(e, 'gesehen', { value: true });
    assert.equal(e.bestaetigt, null);
    const wahr = echt.e === true;
    formen[wahr].add(Object.keys(e).join());
    worte[wahr].add(e.text.split(' ').slice(-3).join(' '));
  }
  assert.deepEqual([...formen.true], [...formen.false]);
  assert.equal(formen.true.size, 1);
  assert.ok(worte.true.size > 15 && worte.false.size > 15);
  assert.ok([...worte.false].filter((x) => worte.true.has(x)).length > worte.false.size * 0.5);
  assert.equal(Object.keys(w.spitzel).some((k) => /echt|wahr/.test(k)), false);
});

test('wahre Aussagen folgen dem echten Zustand, falsche weichen ab', () => {
  const w = new Welt(5);
  w.hitze.set('markt', 60);
  let richtig = 0, falsch = 0, nichts = 0;
  for (let i = 0; i < 300; i++) {
    const vorher = w.spitzel.nummer, a = w.fragen(w.neu('passant'), 'hitze', 500);
    assert.equal(a.ok, true);
    if (w.spitzel.nummer === vorher) { nichts++; continue; }
    const e = w.spitzel.wissen.at(-1);
    assert.equal(e.wert === 2, w.spitzel.stand().wissen.at(-1).e === true);
    if (e.wert === 2) richtig++; else falsch++;
  }
  assert.ok(richtig > 100 && falsch > 30 && nichts > 30, `${richtig}/${falsch}/${nichts}`);
});

test('Personen unterscheiden sich, und man kann es merken', () => {
  const w = new Welt(8), quoten = [];
  for (let n = 0; n < 40; n++) {
    const f = w.neu('haendler');
    let gut = 0, alle = 0;
    for (let t = 0; t < 12; t++) { const v = w.spitzel.nummer; w.fragen(f, 'hitze', 500); if (w.spitzel.nummer > v) { alle++; gut += w.spitzel.stand().wissen.at(-1).e === true; } w.spitzel.neuerTag(); }
    if (alle > 3) quoten.push(gut / alle);
  }
  quoten.sort((a, b) => a - b);
  assert.ok(quoten[3] < 0.55 && quoten.at(-4) > 0.8, quoten.map((q) => q.toFixed(2)).join(' '));
});

test('Bestätigung: Razzia trifft ein oder bleibt aus und verändert die Quelle', () => {
  const w = new Welt(2);
  w.hin(mitte('markt'));
  for (let i = 0; i < 40; i++) w.fragen(w.neu('polizist'), 'razzia', 9000);
  w.geplant = [{ typ: 'razzia', viertel: 'hafen', wann: w.zeit + 200 }];
  for (let i = 0; i < 40; i++) w.fragen(w.neu('polizist'), 'razzia', 9000);
  const treffer = w.spitzel.wissen.filter((e) => e.thema === 'razzia' && e.ja && e.viertel === 'hafen'), daneben = w.spitzel.wissen.filter((e) => e.thema === 'razzia' && e.ja && e.viertel !== 'hafen');
  assert.ok(treffer.length > 5);
  w.warten(200);
  w.geplant = []; w.razzia = { ziel: 'hafen', los: w.zeit, bis: w.zeit + 100 };
  w.warten(10);
  assert.ok(treffer.every((e) => e.bestaetigt === true));
  assert.ok(w.spitzel.eindruck(treffer[0].von).treffer >= 1);
  w.razzia = null;
  w.warten(400);
  assert.ok(daneben.every((e) => e.bestaetigt === false));
});

test('Verräter: Regeln melden den Verrat, Aussagen klären sich', () => {
  const w = new Welt(4), v = w.neu('dealer', 'markt', { besitzer: 'ich', merkmale: ['verraeter'], name: 'Toni' }), brav = w.neu('dealer', 'markt', { besitzer: 'ich' });
  let genannt = 0;
  for (let i = 0; i < 25; i++) { if (w.fragen({ id: 'person:kommissar' }, 'verraeter', 9000).ok && w.spitzel.wissen.at(-1)?.figur === v.id) genannt++; w.spitzel.neuerTag(); w.zeit += TAG; }
  const verpfiffen = w.fragen(v, 'verraeter');
  assert.equal(verpfiffen.ok, true);
  assert.notEqual(w.spitzel.wissen.at(-1).figur, v.id);
  w.spitzel.ereignis('verrat', { figur: v.id });
  assert.ok(w.spitzel.wissen.filter((e) => e.thema === 'verraeter').every((e) => e.bestaetigt === (e.figur === v.id) || e.figur === brav.id));
  assert.ok(genannt > 5, `${genannt}`);
});

test('Informanten warnen von selbst, kosten täglich, gehen ohne Lohn', () => {
  let gewarnt = 0;
  for (let n = 0; n < 60; n++) {
    const w = new Welt(n), f = w.neu('polizist');
    w.hin(f);
    if (!w.spitzel.befehl('informant', { figur: f.id, lohnProTag: 2000 }).ok) continue;
    w.geplant = [{ typ: 'razzia', viertel: 'hafen', wann: 230 }];
    w.warten(220);
    if (w.spitzel.wissen.some((e) => e.thema === 'razzia' && e.ja && e.viertel === 'hafen')) gewarnt++;
  }
  assert.ok(gewarnt >= 15, `${gewarnt}`);
  const w = new Welt(1), f = w.neu('passant');
  assert.equal(w.spitzel.befehl('informant', { figur: f.id, lohnProTag: 200 }).ok, true);
  assert.equal(w.ausgegeben, 200);
  assert.equal(w.spitzel.befehl('informantBezahlen', { figur: f.id, betrag: 400 }).ok, true);
  w.warten(TAG * 2 + 10);
  assert.equal(w.spitzel.informanten.get(f.id).guthaben, 0);
  w.ich.x += 900;
  assert.equal(w.spitzel.befehl('informantBezahlen', { figur: f.id, betrag: 200 }).ok, false);
  w.warten(TAG * 3 + 10);
  assert.equal(w.spitzel.informanten.size, 0);
});

test('Boten fragen aus eigener Tasche und bringen die Antwort erst mit zurück', () => {
  const w = new Welt(5), bote = w.neu('laeufer', 'hafen', { besitzer: 'ich', geld: 900 });
  let mitgebracht = 0;
  for (let i = 0; i < 12; i++) {
    const f = w.neu('haendler', 'hafen'), vorher = w.spitzel.wissen.length;
    bote.geld = 900; Object.assign(bote, mitte('hafen'));
    const a = w.spitzel.frage(f.id, 'hitze', 200, bote.id);
    assert.equal(a.ok, true);
    assert.ok(bote.geld < 900 && w.ausgegeben === 0);
    assert.equal(w.spitzel.wissen.length, vorher);
    Object.assign(bote, mitte('markt'));
    w.warten(3);
    mitgebracht += w.spitzel.wissen.length - vorher;
  }
  assert.ok(mitgebracht > 4);
  const v = w.neu('passant', 'hafen');
  Object.assign(bote, mitte('hafen'));
  assert.equal(typeof w.spitzel.zahlungErhalten(v.id, 200, 'informant', bote.id), 'string');
  assert.equal(typeof w.spitzel.zahlungErhalten(v.id, 200, 'informant', bote.id), 'string');
  assert.equal(w.spitzel.informanten.get(v.id).guthaben, 200);
  assert.equal(w.spitzel.zahlungErhalten('gibtsnicht', 200, 'schmiergeld', bote.id), null);
  assert.equal(w.ausgegeben, 0);
});

test('Notruf im Viertel des Informanten kommt sofort an', () => {
  const w = new Welt(1), f = w.neu('passant');
  w.spitzel.befehl('informant', { figur: f.id, lohnProTag: 200 });
  w.einsaetze.push({ ...mitte('markt'), ab: 30, anzahl: 2 });
  w.warten(4);
  assert.ok(w.meldungen.some((m) => m.includes('Streife fährt los')));
});

test('Strenge Beamte lehnen ab und einige melden es', () => {
  const w = new Welt(6);
  let abgelehnt = 0;
  for (let i = 0; i < 80; i++) { const f = w.neu('polizist'), vorher = w.ausgegeben; if (!w.fragen(f, 'razzia', 9000).ok) { abgelehnt++; assert.equal(w.ausgegeben, vorher); assert.ok(w.spitzel.moeglich(f.id).find((m) => m.befehl === 'fragen').gesperrt); } }
  assert.ok(abgelehnt > 8 && abgelehnt < 45, `${abgelehnt}`);
  assert.ok(w.fahndung > 0 && w.fahndung < abgelehnt * 5);
});

test('Gebote: Beziehung schlägt Geld, wer überboten ist, bekommt falsche Antworten ohne Hinweis', () => {
  const w = new Welt(9), id = 'sender:welle';
  w.fremde.set('x1', { name: 'Ben', figuren: [] });
  assert.equal(w.spitzel.befehl('senderBieten', { sender: 'welle', betrag: 5000 }).ok, true);
  const falschAnteil = (sekunden) => { const vor = w.spitzel.nummer; w.warten(sekunden); const l = w.spitzel.wissen.map((e, i) => ({ e, i })).filter(({ e }) => e.von === id && Number(e.id.slice(1)) > vor), alle = w.spitzel.stand().wissen; return [l.filter(({ e }) => alle.find((x) => x.text === e.text)?.e === true).length, l.length]; };
  const [gut, n] = falschAnteil(200);
  assert.ok(n >= 3 && gut === n, `${gut}/${n}`);
  w.spitzel.befehl('senderBieten', { sender: 'welle', betrag: 500 });
  w.meldungen.length = 0;
  w.spitzel.netzRein('sender', { was: 'gebot', id, betrag: 900000, bez: 50, bis: w.jetzt() + 240000 }, 'x1');
  assert.deepEqual(w.meldungen, []);
  assert.equal(w.spitzel.netzRein('sender', { was: 'meldung', id, art: 'geruecht', gegen: 'krone' }, 'x1'), true);
  const [gut2, n2] = falschAnteil(200);
  assert.ok(n2 >= 2 && gut2 < n2, `${gut2}/${n2}`);
  assert.ok(w.spitzel.wissen.some((e) => e.thema === 'angriff' && e.gruppe === 'krone' && e.quelle === 'Radio Welle'));
  assert.ok(!w.meldungen.some((m) => /überboten|Ben|mehr gezahlt/.test(m)));
  // Der Verlierer darf weiter Meldungen bestellen und bekommt dieselbe Antwort, gesendet wird nichts.
  w.spitzel.netzRaus();
  w.spitzel.befehl('senderBieten', { sender: 'welle', betrag: 100 });
  w.spitzel.netzRaus();
  assert.equal(w.spitzel.befehl('senderMeldung', { sender: 'welle', art: 'ruhe', viertel: 'hafen' }).ok, true);
  assert.deepEqual(w.spitzel.netzRaus(), []);
});

test('Zwei Spieler: Falschmeldung kommt nur beim Überbotenen an, gemeinsamer Stand wächst zusammen', () => {
  const a = new Welt(1, { name: 'Anna' }), b = new Welt(2, { name: 'Ben' });
  a.fremde.set('b', { name: 'Ben', figuren: [] }); b.fremde.set('a', { name: 'Anna', figuren: [] });
  a.spitzel.befehl('senderBieten', { sender: 'pirat', betrag: 90000 });
  b.spitzel.befehl('senderBieten', { sender: 'pirat', betrag: 1000 });
  const wertA = a.spitzel.gebietRaus()[0], wertB = b.spitzel.gebietRaus()[0];
  assert.equal(wertA.id, 'sender:pirat');
  a.spitzel.gebietRein(wertB.id, wertB.wert); b.spitzel.gebietRein(wertA.id, wertA.wert);
  assert.deepEqual(Object.keys(a.spitzel.gebietRaus()[0].wert.g).sort(), ['Anna', 'Ben']);
  a.spitzel.netzRaus();
  assert.equal(a.spitzel.befehl('senderMeldung', { sender: 'pirat', art: 'razzia', viertel: 'villen' }).ok, true);
  for (const { name, daten } of a.spitzel.netzRaus()) b.spitzel.netzRein(name, JSON.parse(JSON.stringify(daten)), 'a');
  b.warten(100); a.warten(100);
  const e = b.spitzel.wissen.find((x) => x.thema === 'razzia' && x.viertel === 'villen');
  assert.ok(e?.ja && e.bestaetigt === null && e.quelle === 'Piratensender');
  assert.ok(!a.spitzel.wissen.some((x) => x.thema === 'razzia' && x.ja));
  assert.equal(b.spitzel.beziehung('sender:pirat', 'Anna') >= 0, true);
});

test('Fremde Leute aushorchen: Antwort oder Geld zurück', () => {
  let antworten = 0, zurueck = 0;
  for (let n = 0; n < 30; n++) {
    const a = new Welt(n, { name: 'Anna' }), b = new Welt(n + 99, { name: 'Ben' });
    const f = b.neu('dealer', 'markt', { besitzer: 'ich', werte: { loyalitaet: 1 + n % 5 } });
    f.id = `ben${n}`; b.figuren.set(f.id, f);
    a.fremde.set('b', { name: 'Ben', figuren: [{ ...f, besitzer: 'b' }] }); b.fremde.set('a', { name: 'Anna', figuren: [] });
    b.bauten.set('b2', { besitzer: 'ich', art: 'lager' });
    assert.equal(a.fragen(f, 'lager', 2000).ok, true);
    for (const x of a.spitzel.netzRaus()) b.spitzel.netzRein(x.name, x.daten, 'a');
    for (const x of b.spitzel.netzRaus()) a.spitzel.netzRein(x.name, x.daten, 'b');
    if (a.spitzel.wissen.some((e) => e.thema === 'lager' && e.gruppe === 'Ben')) antworten++; else { zurueck++; assert.equal(a.ausgegeben, 0); }
  }
  assert.ok(antworten > 5 && zurueck > 5, `${antworten}/${zurueck}`);
});

test('wer_zahlt: Vertraute sagen es eher, manche lügen', () => {
  const zaehlen = (bez) => {
    let ehrlich = 0, gelogen = 0;
    for (let n = 0; n < 150; n++) {
      const w = new Welt(n), f = w.neu('haendler'), s = w.spitzel.stand();
      s.personen = [{ id: f.id, n: f.name, r: 'haendler', b: { ich: bez } }]; s.toepfe = [[f.id, 'krone', 5000, 40, w.jetzt() + 1e6]];
      w.spitzel = new Spitzel(w, s);
      w.fragen(f, 'wer_zahlt', 300);
      const e = w.spitzel.wissen.at(-1);
      if (e?.gruppe === 'krone') ehrlich++; else if (e && !e.ja) gelogen++;
    }
    return { ehrlich, gelogen };
  };
  const fremd = zaehlen(0), alt = zaehlen(95);
  assert.ok(alt.ehrlich > fremd.ehrlich * 1.8 && fremd.gelogen > 20, JSON.stringify({ fremd, alt }));
});

test('Dienste laufen ab und halten nicht immer, was sie versprechen', () => {
  let haelt = 0, alle = 0;
  for (let n = 0; n < 60; n++) {
    const w = new Welt(n), f = w.neu('polizist');
    let a = w.spitzel.befehl('dienst', { figur: f.id, art: 'wegschauen' });
    if (!a.ok) a = w.spitzel.befehl('dienst', { figur: f.id, art: 'wegschauen' });
    if (!a.ok) continue;
    alle++;
    assert.equal(w.spitzel.dienstAktiv('wegschauen', { viertel: 'hafen' }), null);
    const d = w.spitzel.dienstAktiv('wegschauen', { viertel: 'markt' });
    assert.ok(d && !('h' in d) && !('haelt' in d));
    if (n % 2) { haelt += w.spitzel.dienstVerbraucht(d) * 2; assert.equal(w.spitzel.dienstAktiv('wegschauen', { viertel: 'markt' }), null); }
    w.warten(125);
    assert.equal(w.spitzel.dienste.length, 0);
  }
  assert.ok(alle > 20 && haelt > alle * 0.5 && haelt < alle, `${haelt}/${alle}`);
});

test('vergleich nennt Zustimmung und Widerspruch, sonst nichts', () => {
  const w = new Welt(11);
  for (let i = 0; i < 30; i++) w.fragen(w.neu(i % 2 ? 'passant' : 'polizist'), 'hitze', 3000);
  const v = w.spitzel.vergleich(w.spitzel.wissen[0].id);
  assert.ok(v.dafuer.length + v.dagegen.length > 5 && v.dafuer.concat(v.dagegen).some((x) => x.unabhaengig));
  assert.deepEqual(w.spitzel.vergleich('gibtsnicht'), { dafuer: [], dagegen: [] });
});

test('Speichern und Laden, auch voll und mit neuer Uhr', () => {
  const w = new Welt(12);
  for (let i = 0; i < 12; i++) w.spitzel.befehl('informant', { figur: w.neu(i % 2 ? 'passant' : 'wirt').id, lohnProTag: 900 });
  for (let i = 0; i < 80; i++) w.fragen(w.neu('haendler', 'markt', { name: 'Maximiliane „der lange Name“ X' }), THEMEN[i % THEMEN.length], 900);
  w.spitzel.befehl('senderBieten', { sender: 'welle', betrag: 1000 });
  w.warten(600);
  const roh = JSON.stringify(w.spitzel.stand());
  assert.ok(roh.length < 12000, `${roh.length}`);
  const neu = new Welt(12, { zeit: 50000, start: w.start + w.zeit * 1000 - 5e7, figuren: w.figuren });
  neu.spitzel = new Spitzel(neu, JSON.parse(roh));
  const zurueck = JSON.stringify(neu.spitzel.stand());
  const ohneNummer = (t) => { const s = JSON.parse(t); delete s.nummer; return s; };
  assert.deepEqual(ohneNummer(zurueck), ohneNummer(roh));
  assert.equal(neu.spitzel.wissen.at(-1).zeit > 49000, true);
  neu.warten(300);
});

test('Unsinn als Spielstand, Befehl, Netzdaten und leeres Imperium', () => {
  const muell = [null, undefined, 0, NaN, 'x', [], {}, { wissen: 5, personen: 'a', informanten: [null, { id: 'q' }], toepfe: [[1], ['a', 'ich', 'NaN']], dienste: [{ art: '__proto__' }] },
    { wissen: [{ thema: 'constructor', text: 'x' }, { thema: 'hitze', text: 'x', wert: 'viel', ort: 3, gilt: Infinity }], geheim: -5, nummer: 'x', personen: [{ id: 'n1', r: 'toString' }, { id: 'n1', r: 'passant', b: { __proto__: 1 } }] }];
  for (const m of muell) { const w = new Welt(1); w.spitzel = new Spitzel(w, m); w.warten(20); JSON.stringify(w.spitzel.stand()); }
  const w = new Welt(1);
  w.fremde.set('b', { name: 'Ben', figuren: [null, { id: 'z' }] });
  const typen = ['fragen', 'informant', 'informantEntlassen', 'dienst', 'senderBieten', 'senderMeldung'];
  for (const t of typen) for (const m of [...muell, { figur: '__proto__' }, { figur: 'ich', thema: 'hitze' }, { sender: 'constructor', betrag: 1e99 }, { figur: 'person:kommissar', thema: '__proto__', betrag: 50 }, { figur: 'person:offizier', lohnProTag: -5, art: 'valueOf' }, { sender: 'welle', betrag: Infinity }]) assert.equal(w.spitzel.befehl(t, m).ok, false);
  assert.equal(w.ausgegeben, 0);
  for (const n of ['sender', 'schmiergeld', 'spitzel', 'x']) for (const m of [...muell, { was: 'gebot', id: 'toString' }, { was: 'gebot', id: 'sender:welle', betrag: 'viel', bis: {} }, { was: 'meldung', id: 'sender:welle', art: '__proto__' }, { was: 'frage', an: 'Anna', nr: 'q', figur: {} }]) { w.spitzel.netzRein(n, m, 'b'); w.spitzel.netzRein(n, m, 'fremd'); }
  for (const m of [...muell, { g: { Ben: [1] } }, { g: { Ben: 'x', ['__proto__']: [1, 2, 3] } }]) { assert.equal(w.spitzel.gebietRein('sender:welle', m), true); assert.equal(w.spitzel.gebietRein('hafen', m), false); }
  for (const id of [null, 5, 'x', '__proto__', 'polizei', 'kaserne', 'rathaus', 'klub', 'radio', 'pirat']) assert.ok(Array.isArray(w.spitzel.moeglich(id)));
  const leer = new Spitzel({});
  for (let i = 0; i < 600; i++) leer.tick(1);
  leer.neuerTag(); leer.moeglich('polizei'); leer.befehl('fragen', { figur: 'person:wirt', thema: 'hitze', betrag: 99 });
  assert.ok(JSON.stringify(leer.stand()).length < 12000);
});

test('Alles, was moeglich anbietet, ist ein gültiger Befehl', () => {
  const w = new Welt(3);
  const ids = ['polizei', 'kaserne', 'rathaus', 'klub', 'radio', 'pirat', ...['passant', 'haendler', 'polizist', 'soldat', 'rivale', 'dealer'].map((a) => w.neu(a, 'markt', a === 'dealer' ? { besitzer: 'ich' } : {}).id)];
  w.hin(mitte('markt'));
  for (const id of ids) {
    const m = w.spitzel.moeglich(id);
    assert.ok(m.length >= 6, id);
    for (const x of m) { assert.ok(x.text && !x.text.includes('undefined')); if (x.preis) assert.equal(x.zahlart, 'bar'); const a = w.spitzel.befehl(x.befehl, x.daten); assert.equal(typeof a.text, 'string'); assert.ok(!/undefined|NaN|\{/.test(a.text), a.text); }
  }
});

// --- Balance: 60 Spielminuten, drei Arten zu spielen, zwei Größen ---

const GROESSEN = { klein: { lager: 400, einnahme: 200, razzien: 0.12, angriffe: 0.08 }, mittel: { lager: 6000, einnahme: 2500, razzien: 0.4, angriffe: 0.3 }, gross: { lager: 60000, einnahme: 20000, razzien: 0.6, angriffe: 0.5 } };
function spielen(stil, groesse, saat) {
  const g = GROESSEN[groesse], w = new Welt(saat, { konto: { geld: 1e9, ansehen: 10, tag: 1 } }), welt = wuerfeln(saat * 7919 + 13), meine = ['markt', 'hafen', 'zentrum'];
  for (const v of meine) w.hitze.set(v, groesse === 'gross' ? 45 : 15);
  let verlust = 0, vorsicht = 0;
  const gewarnt = new Set(), reagiert = new Set(), anwerben = (art, lohn) => {
    for (let i = 0; i < 5; i++) {
      const id = art.includes(':') ? art : w.neu(art, 'markt').id;
      if (!art.includes(':')) w.hin(w.figur(id));
      for (const l of [lohn, lohn * 1.6]) if (w.spitzel.befehl('informant', { figur: id, lohnProTag: Math.round(l) }).ok) return id;
    }
  };
  const netz = [['polizist', 220], ['polizist', 220], ['rivale', 260], ['person:wirt', 90]];
  if (groesse === 'gross') netz.push(['person:kommissar', 800]);
  for (let tag = 0; tag < 15; tag++) {
    for (const [typ, rate] of [['razzia', g.razzien], ['angriff', g.angriffe]]) if (welt() < rate) w.geplant.push({ typ, viertel: meine[Math.floor(welt() * 3)], wann: w.zeit + 180 + welt() * 50, gruppe: typ === 'angriff' ? 'vipern' : undefined });
    if (stil === 'netz') {
      for (const [id, i] of w.spitzel.informanten) if (i.guthaben < 0) { if (w.figur(id)) w.hin(w.figur(id)); w.spitzel.befehl('informantBezahlen', { figur: id, betrag: -i.guthaben }); }
      for (const [id, i] of w.spitzel.informanten) if (i.fehler > i.treffer + 1) w.spitzel.befehl('informantEntlassen', { figur: id });
      const da = [...w.spitzel.informanten.values()].map((i) => i.rolle);
      for (const [art, lohn] of netz) { const rolle = art.replace('person:', ''), soll = netz.filter((n) => n[0] === art).length; if (da.filter((r) => r === rolle).length < soll && anwerben(art, lohn)) da.push(rolle); }
    }
    if (stil === 'ab und zu') { w.warten(40); for (const [art, thema, betrag] of [['polizist', 'razzia', 230], ['haendler', 'angriff', 45], ['passant', 'razzia', 30]]) w.fragen(w.neu(art, meine[tag % 3]), thema, betrag); }
    for (let s = stil === 'ab und zu' ? 40 : 0; s < TAG; s += 2) {
      w.warten(2, 1);
      for (const e of w.spitzel.wissen) {
        if (reagiert.has(e) || !e.ja || !meine.includes(e.viertel) || !['razzia', 'angriff'].includes(e.thema) || w.zeit > e.gilt) continue;
        const q = w.spitzel.eindruck(e.von), v = w.spitzel.vergleich(e.id);
        if ((q?.fehler ?? 0) > (q?.treffer ?? 0) || (e.sicherheit < 2 && !v.dafuer.length)) continue;
        reagiert.add(e);
        if (![...gewarnt].some((x) => x.thema === e.thema && x.viertel === e.viertel && x.bis > w.zeit)) { vorsicht += g.einnahme * 0.06; gewarnt.add({ thema: e.thema, viertel: e.viertel, bis: e.gilt }); }
      }
      for (const p of w.geplant.filter((x) => x.wann <= w.zeit)) {
        const schutz = [...gewarnt].some((x) => x.thema === p.typ && x.viertel === p.viertel && x.bis >= w.zeit);
        verlust += (p.typ === 'razzia' ? 0.3 : 0.18) * g.lager * (schutz ? 0.25 : 1);
        w.spitzel.ereignis(p.typ, { viertel: p.viertel, gruppe: p.gruppe });
      }
      w.geplant = w.geplant.filter((x) => x.wann > w.zeit);
    }
  }
  return { kosten: w.ausgegeben, verlust, vorsicht, bilanz: 15 * g.einnahme - w.ausgegeben - verlust - vorsicht };
}

test('Balance: ein Netz lohnt sich für Große und ist Verschwendung für Kleine', (t) => {
  const mittel = {}, laeufe = 40;
  for (const groesse of Object.keys(GROESSEN)) for (const stil of ['keine', 'ab und zu', 'netz']) {
    const summe = { kosten: 0, verlust: 0, vorsicht: 0, bilanz: 0 };
    for (let s = 1; s <= laeufe; s++) { const r = spielen(stil, groesse, s); for (const k in summe) summe[k] += r[k] / laeufe; }
    mittel[`${groesse} ${stil}`] = summe.bilanz;
    t.diagnostic(`${groesse.padEnd(6)} ${stil.padEnd(9)} ${Object.entries(summe).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ')}`);
  }
  assert.ok(mittel['gross netz'] > mittel['gross keine'] * 1.1);
  assert.ok(mittel['gross netz'] > mittel['gross ab und zu']);
  assert.ok(mittel['klein netz'] < mittel['klein keine'] - 1000);
});

test('Gleicher Lohn noch einmal ist eine Lohnzahlung, keine Erhöhung (Boten zahlen so)', () => {
  let geprueft = 0;
  for (let n = 0; n < 40 && geprueft < 5; n++) {
    const w = new Welt(n), f = w.neu('passant');
    if (!w.spitzel.befehl('informant', { figur: f.id, lohnProTag: 200 }).ok || !w.spitzel.informanten.has(f.id)) continue;
    const vorher = w.spitzel.informanten.get(f.id).guthaben, geld = w.konto.geld;
    const a = w.spitzel.befehl('informant', { figur: f.id, lohnProTag: 200 });
    if (!a.ok) continue;
    geprueft++;
    assert.ok(w.konto.geld < geld && w.spitzel.informanten.get(f.id).guthaben > vorher, a.text);
  }
  assert.ok(geprueft > 0);
});

// --- Börsentipps ---

const STUNDE = 3600000;
/** Kauf auf einen Tipp hin, zwei Stunden halten, mit beiden Gebühren. */
function ertrag(id, ms, saat) {
  return pleiteSeit(id, ms, ms + 2 * STUNDE, saat) ? -1 : marktwert(id, ms + 2 * STUNDE, saat) / marktwert(id, ms, saat) * (1 - spanne(id)) / (1 + spanne(id)) - 1;
}
/** Viele Leute zu vielen Zeiten fragen. Liefert { e, wahr, ms, von }. */
function tipps(saat, runden = 250) {
  const w = new Welt(saat, { saat: `b${saat}`, start: 1.7984e12, konto: { geld: 1e12, ansehen: 0, tag: 1 } }), aus = [], leute = [...Array.from({ length: 6 }, () => w.neu('politiker')), ...Array.from({ length: 3 }, () => w.neu('rivale')), { id: 'person:wirt' }, { id: 'person:beamter' }, { id: 'sender:welle' }, { id: 'sender:pirat' }];
  for (let r = 0; r < runden; r++) {
    w.start += 2.1 * STUNDE;
    for (const f of leute) {
      const n = w.spitzel.nummer;
      w.fragen(f, 'firma', 9000);
      if (w.spitzel.nummer > n) aus.push({ e: w.spitzel.wissen.at(-1), wahr: w.spitzel.stand().wissen.at(-1).e === true, ms: w.jetzt(), saat: w.saat, r });
    }
    w.spitzel.neuerTag();
  }
  return aus;
}
const mittelwert = (l) => l.reduce((s, x) => s + x, 0) / l.length;

// Zockerpapiere streuen für einen Mittelwert zu stark und bleiben beim Kaufen außen vor
test('Börsentipp: ehrlich hilft er, bei gemischten Quellen bleibt der Gewinn bescheiden', (t) => {
  const alle = [1, 2, 3, 4, 5, 6].flatMap((s) => tipps(s)), kauf = alle.filter((x) => x.e.wert === 2 && !['mine', 'funk'].includes(x.e.firma)), gewinn = (l) => mittelwert(l.map((x) => ertrag(x.e.firma, x.ms, x.saat)));
  const ehrlich = gewinn(kauf.filter((x) => x.wahr)), gemischt = gewinn(kauf), quote = mittelwert(alle.map((x) => x.wahr));
  // Wer alle fragt und nur kauft, wo sich mindestens zwei einig sind und keiner widerspricht
  const runden = Map.groupBy(alle, (x) => `${x.saat}|${x.r}|${x.e.firma}`), einig = [...runden.values()].filter((l) => l.length > 1 && l.every((x) => x.e.wert === 2)).map((l) => l[0]);
  t.diagnostic(`${alle.length} Tipps, ${Math.round(quote * 100)} % richtig, ${kauf.length} Käufe: ehrlich ${(ehrlich * 100).toFixed(1)} %, gemischt ${(gemischt * 100).toFixed(1)} %, einig ${(gewinn(einig) * 100).toFixed(1)} % (${einig.length})`);
  for (const [k, l] of Map.groupBy(kauf, (x) => AKTIEN.find((a) => a.id === x.e.firma).klasse)) t.diagnostic(`${k}: ${l.length} Käufe, gemischt ${(gewinn(l) * 100).toFixed(1)} %, richtig ${Math.round(mittelwert(l.map((x) => x.wahr)) * 100)} %`);
  assert.ok(ehrlich > 0.15, `${ehrlich}`);
  assert.ok(gemischt > 0 && gemischt < 0.1, `${gemischt}`);
  assert.ok(quote > 0.35 && quote < 0.75, `${quote}`);
});

test('Börsentipp: Nachfragen bringt nichts Neues, das Schicksal steht nirgends offen', () => {
  const w = new Welt(4, { start: 1.7984e12 }), leute = Array.from({ length: 12 }, () => w.neu('politiker')), gesagt = new Map();
  for (let i = 0; i < 6; i++) {
    for (const f of leute) {
      const n = w.spitzel.nummer;
      w.fragen(f, 'firma', 9000);
      if (w.spitzel.nummer === n) continue;
      const e = w.spitzel.wissen.at(-1), g = `${e.firma}|${e.wert}`;
      assert.equal(gesagt.get(f.id) ?? g, g);
      gesagt.set(f.id, g);
      assert.ok(AKTIEN.some((a) => a.id === e.firma) && e.ab === null && e.gilt - e.zeit === 5400 && e.bestaetigt === null);
      const offen = JSON.stringify(e), s = schicksal(e.firma, w.jetzt(), w.saat);
      for (const x of [s.beginnt, s.endet, s.art]) assert.ok(!offen.includes(String(x)), offen);
    }
    w.spitzel.neuerTag();
  }
  assert.ok(gesagt.size > 3);
});

test('Börsentipp klärt sich, wenn die Geschichte vorbei ist, auch nach Speichern und Pause', () => {
  const w = new Welt(6, { start: 1.7984e12 }), f = Array.from({ length: 30 }, () => w.neu('politiker')).find((x) => { const n = w.spitzel.nummer; w.fragen(x, 'firma', 9000); return w.spitzel.nummer > n; });
  const wahr = w.spitzel.stand().wissen.at(-1).e === true, neu = new Welt(6, { start: w.jetzt() + 9 * STUNDE });
  assert.ok(f && w.spitzel.weiss('firma', w.spitzel.wissen.at(-1).firma));
  w.warten(4);
  assert.equal(w.spitzel.wissen.at(-1).bestaetigt, null);
  neu.spitzel = new Spitzel(neu, JSON.parse(JSON.stringify(w.spitzel.stand())));
  assert.equal(neu.spitzel.wissen.at(-1).bestaetigt, null);
  neu.warten(4);
  assert.equal(neu.spitzel.wissen.at(-1).bestaetigt, wahr);
});

test('Jedes Viertel der Stadt hat eine eigene Ortsangabe', () => {
  const w = new Welt(2);
  for (const v of KARTEN.stadt.viertel) {
    if (v.id === 'umland') continue;
    let e = null;
    for (let i = 0; i < 40 && e?.viertel !== v.id; i++) { w.fragen(w.neu('polizist', v.id), 'hitze', 9000, { viertel: v.id }); e = w.spitzel.wissen.at(-1); }
    assert.equal(e?.viertel, v.id);
    assert.ok(!/im Viertel|undefined| hier /.test(e.text), e.text);
  }
});
