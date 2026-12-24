import test from 'node:test';
import assert from 'node:assert/strict';
import { Fahren, AUTOS } from '../spiel/handel/fahren.js';
import * as Welt from '../spiel/stadt/welt.js';

const DT = 1 / 60, S = Welt.KARTEN.stadt, O = S.orte;
const abstand = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const saat = n => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Leere Ebene mit Mauern; Grund und Limit frei wählbar
function ebene({ mauern = [], grund = 'haupt', orte = {}, ampeln = [], sperrgebiete = [], strassen = null } = {}) {
  const in_ = (r, x, y, a) => x > r.x - a && x < r.x + r.b + a && y > r.y - a && y < r.y + r.h + a;
  return {
    KARTEN: { stadt: { id: 'stadt', orte: { versteck: { x: 300, y: 300 }, polizei: { x: 8000, y: 8000 }, ...orte }, ampeln, sperrgebiete, strassen } },
    blockiert: (k, x, y, r = 12) => x < r || y < r || x > 12000 - r || y > 12000 - r || mauern.some(m => in_(m, x, y, r)),
    freieSicht: (k, a, b) => { for (let i = 0; i <= 40; i++) if (mauern.some(m => in_(m, a.x + (b.x - a.x) * i / 40, a.y + (b.y - a.y) * i / 40, 0))) return false; return true; },
    untergrund: () => grund, weg: () => [], viertelBei: () => ({ id: 'markt' }),
  };
}
function spiel({ welt, stand = null, zufall = saat(1), konto = {}, figuren = [], streifen = [] } = {}) {
  const i = {
    welt, zufall, saat: 'raum', zeit: 0, jetzt() { return this.zeit * 1000; },
    ich: { id: 'ich', art: 'spieler', karte: 'stadt', x: 300, y: 300, richtung: 'unten', animation: 'stehen', waffe: 'keine', besitzer: 'ich' },
    konto: { geld: 1000, ware: 0, bank: 1000, fahndung: 0, ansehen: 0, tag: 1, tageszeit: 0.3, ...konto },
    gunst: { polizei: 0 }, figuren: new Map(), meldungen: [], effekte: [], ziele: {},
    logistik: { fahrzeuge: new Map(streifen.map((s, n) => [`s${n}`, { id: `s${n}`, art: 'streife', richtung: 'rechts', zustand: 'faehrt', laune: 'gemuetlich', ...s }])) },
    melden(text) { this.meldungen.push(text); }, effekt(e) { this.effekte.push(e); }, zaehlen(t, n) { this.ziele[t] = (this.ziele[t] || 0) + n; },
  };
  i.figuren.set('ich', i.ich);
  for (const f of figuren) i.figuren.set(f.id, { karte: 'stadt', animation: 'gehen', art: 'passant', spruch: '', ...f });
  i.fahren = new Fahren(i, stand);
  i.lauf = (sek, eingabe = null, je = null) => { for (let t = 0; t < sek; t += DT) { i.zeit += DT; i.fahren.tick(DT, typeof eingabe === 'function' ? eingabe(t) : eingabe); if (je && je(t) === false) return t; } return sek; };
  i.start = () => { const a = [...i.fahren.autos.values()][0]; i.ich.x = a.x; i.ich.y = a.y; assert.ok(i.fahren.befehl('einsteigen', { auto: a.id }).ok); return a; };
  i.setzen = (x, y, winkel = 0) => { const a = i.start(); a.x = x; a.y = y; a.winkel = winkel; return a; };
  return i;
}
const strassen = art => ({ knoten: [{ id: 1, x: 200, y: 5000 }, { id: 2, x: 11800, y: 5000 }], kanten: [{ von: 1, nach: 2, art, limit: art === 'schnell' ? 450 : 250 }] });

test('Fahrgefühl: zieht an, hält das Limit, rollt aus, dreht mit Schwung', () => {
  const i = spiel({ welt: ebene() }), a = i.setzen(1000, 5000);
  i.lauf(0.5, { dx: 1, dy: 0 });
  assert.ok(a.tempo > 60 && a.tempo < 200, `nach 0,5 s: ${a.tempo}`);
  i.lauf(3, { dx: 1, dy: 0 });
  assert.ok(a.tempo > 230 && a.tempo <= 250, `ans Limit: ${a.tempo}`);
  i.lauf(3, { dx: 1, dy: 0, vollgas: true });
  assert.ok(a.tempo > 330, `Vollgas: ${a.tempo}`);
  const x = a.x;
  i.lauf(3, { dx: 0, dy: 0 });
  assert.equal(a.tempo, 0);
  assert.ok(a.x - x > 80 && a.x - x < 400, `Bremsweg ${a.x - x}`);
  i.lauf(3, { dx: 1, dy: 0 });
  let rutscht = false;
  i.lauf(1.2, { dx: 0, dy: 1, vollgas: true }, () => { rutscht ||= a.rutscht; });
  assert.ok(Math.abs(a.winkel - Math.PI / 2) < 0.15, `Winkel ${a.winkel}`);
  assert.ok(rutscht, 'leichtes Rutschen in der Kurve');
});

test('Rückwärts, wenn die Eingabe nach hinten zeigt und das Auto langsam ist', () => {
  const i = spiel({ welt: ebene() }), a = i.setzen(5000, 5000);
  i.lauf(0.7, { dx: -1, dy: 0 });
  assert.ok(a.x < 4985 && Math.abs(a.winkel) < 0.3, `x ${a.x} winkel ${a.winkel}`);
  i.lauf(3, { dx: -1, dy: 0 });
  assert.ok(Math.abs(Math.abs(a.winkel) - Math.PI) < 0.1 && a.vx < -150, 'wer hält, hat gewendet');
});

test('Gleitet schräg an einer Wand entlang und kommt an Ecken vorbei', () => {
  const i = spiel({ welt: ebene({ mauern: [{ x: 2000, y: 4000, b: 3000, h: 300 }] }) }), a = i.setzen(2300, 3950, 0.3);
  i.lauf(6, { dx: 0.8, dy: 0.6 });
  assert.ok(a.x > 3000, `an der Wand weiter: ${a.x}`);
  a.x = 1900; a.y = 4000 - 10; a.winkel = 0;
  i.lauf(8, { dx: 1, dy: 0 });
  assert.ok(a.x > 3000, `Ecke genommen: ${a.x}`);
});

test('10 Minuten wilde Eingaben in der echten Stadt: nie NaN, nie in der Wand, nie fest', { timeout: 15000 }, () => {
  for (const [n, art] of Object.keys(AUTOS).entries()) {
    const i = spiel({ zufall: saat(n + 5) }), z = saat(n + 77), a = i.start();
    a.art = art;
    let e = { dx: 0, dy: 0 }, bis = 0, wo = { x: a.x, y: a.y }, still = 0, felder = new Set();
    for (let t = 0; t < 600; t += DT) {
      if (t > bis) {
        bis = t + 0.2 + z() * 2.5;
        const w = z() * 7;
        e = z() < 0.03 ? { dx: NaN, dy: 'x' } : { dx: Math.cos(w), dy: Math.sin(w), vollgas: z() < 0.5 };
      }
      a.zustand = 100; a.unfall = null; a.tank = 1; // hier geht es nur ums Fahren
      const vx = a.x, vy = a.y;
      i.fahren.tick(DT, e);
      assert.ok(Number.isFinite(a.x + a.y + a.winkel + a.vx + a.vy + a.tempo));
      assert.ok(!Welt.blockiert('stadt', a.x, a.y, 17.9), `in der Wand bei ${a.x},${a.y}`);
      assert.ok(Math.hypot(a.x - vx, a.y - vy) < 20, 'kein Sprung');
      if (abstand(a, wo) > 60) { wo = { x: a.x, y: a.y }; still = 0; } else still += DT;
      // Zufall pendelt manchmal nur; fest wäre es, wenn keine Richtung herausführt
      if (still > 8) {
        still = 0;
        const frei = Array.from({ length: 8 }, (_, k) => {
          const p = { x: a.x, y: a.y, winkel: a.winkel };
          for (let q = 0; q < 3; q += DT, a.unfall = null, a.zustand = 100) i.fahren.tick(DT, { dx: Math.cos(k * 0.785), dy: Math.sin(k * 0.785) });
          const d = abstand(a, p); Object.assign(a, p, { vx: 0, vy: 0, dreh: 0, rueck: 0, wandZeit: 0 });
          return d;
        });
        assert.ok(Math.max(...frei) > 120, `${art} fest bei ${a.x},${a.y}`);
      }
      felder.add(`${a.x >> 8},${a.y >> 8}`);
    }
    assert.ok(felder.size > 12, `${art} kam kaum herum: ${felder.size}`);
  }
});

test('Wer sich ans Limit hält, erwischt niemanden, der ausweichen kann; langsam wird nur geschubst', () => {
  const leute = n => Array.from({ length: n }, (_, q) => ({ id: `p${q}`, name: 'Ana', x: 1700 + q * 160, y: 5000 + (q % 3) * 8 - 8 }));
  const i = spiel({ welt: ebene(), figuren: leute(12) }); i.setzen(1100, 5000);
  i.lauf(12, { dx: 1, dy: 0 });
  assert.equal(i.fahren.notfaelle.length, 0); assert.equal(i.figuren.size, 13); assert.equal(i.fahren.buendel.size, 0);
  const g = spiel({ welt: ebene({ mauern: [{ x: 1000, y: 4900, b: 4000, h: 75 }, { x: 1000, y: 5025, b: 4000, h: 75 }] }), figuren: leute(3) }); g.setzen(1500, 5000);
  g.lauf(20, { dx: 0.25, dy: 0 });
  assert.equal(g.fahren.notfaelle.length, 0); assert.ok(g.figuren.get('p0').spruch, 'beschwert sich');
});

// Ein Mensch vor dem fahrenden Auto; kein Platz und keine Zeit zum Ausweichen
function vorfall({ tempo, zeuge = false, figur = {}, papiere = true, zufall = () => 0.5, ware = 0 }) {
  const i = spiel({ welt: ebene(), zufall, figuren: [{ id: 'p', name: 'Ana', x: 5045, y: 5000, leben: 100, maxLeben: 100, k: { pfad: [1] }, ...figur }, ...(zeuge ? [{ id: 'z', x: 5000, y: 5150, name: 'Luz' }] : [])] });
  const a = i.setzen(5000, 5000); a.vx = a.tempo = tempo; a.papiere = papiere; a.kofferraum.ware = ware;
  i.lauf(0.1);
  return { i, a, f: i.figuren.get('p') };
}

test('Angefahren: Hilfe rettet, Rufen auch, beides bringt die Polizei an den Wagen', () => {
  for (const art of ['krankenwagen', 'ersteHilfe']) {
    const { i, a, f } = vorfall({ tempo: 200, zeuge: true, ware: 12 });
    assert.ok(f.verletzt && f.animation === 'liegen'); assert.equal(i.fahren.notfaelle.length, 1); assert.ok(a.zustand < 100 && a.spur.gesehen);
    i.lauf(3);
    assert.ok(i.fahren.moeglich('auto').some(m => m.befehl === 'krankenwagen'));
    if (art === 'ersteHilfe') { assert.ok(!i.fahren.befehl(art, { figur: 'p' }).ok); assert.ok(i.fahren.befehl('aussteigen').ok); i.ich.x = f.x + 20; i.ich.y = f.y; }
    assert.ok(i.fahren.moeglich('p').some(m => m.befehl === art && !m.gesperrt));
    assert.ok(i.fahren.befehl(art, { figur: 'p' }).ok);
    i.lauf(30);
    assert.equal(i.fahren.notfaelle.length, 0); assert.equal(f.k.abholung, 0, 'abgeholt'); assert.equal(i.fahren.buendel.size, 0);
    assert.equal(i.fahren.vorladungen.length, 1); assert.equal(a.spur, null);
    i.lauf(30);
    assert.equal(a.kofferraum.ware, 0, 'die Polizei schaut in den Kofferraum');
  }
});

test('Fahrerflucht: Zeugen merken sich das Kennzeichen, ohne Zeugen stirbt das Opfer unbemerkt', () => {
  const weg = v => { v.i.fahren.befehl('vollgas', { an: true }); v.i.lauf(4, { dx: 1, dy: 0 }); return v; };
  const mit = weg(vorfall({ tempo: 200, zeuge: true })), ohne = weg(vorfall({ tempo: 200 })), falsch = weg(vorfall({ tempo: 200, zeuge: true, papiere: false }));
  assert.ok(mit.a.gesucht > 250 && mit.i.konto.fahndung >= 13); assert.equal(ohne.i.konto.fahndung, 0); assert.equal(ohne.a.gesucht, 0);
  assert.ok(falsch.i.konto.fahndung < mit.i.konto.fahndung / 2);
  for (const v of [mit, ohne]) v.i.lauf(50);
  assert.equal(mit.i.fahren.buendel.size, 0, 'der Zeuge hat angerufen'); assert.equal(ohne.i.fahren.buendel.size, 1); assert.equal([...ohne.i.fahren.buendel.values()][0].von, 'ich');
  // Kontrolle mit Delle und gemerktem Kennzeichen
  mit.i.fahren._kontrolleStart(null, 'Zufallskontrolle', mit.i.ich); mit.i.fahren.befehl('kontrolleHalten'); mit.i.lauf(8);
  assert.equal(mit.i.fahren.auto, null); assert.match(mit.i.meldungen.at(-1), /Fahrerflucht/); assert.equal(mit.a.spur, null);
  ohne.i.fahren._kontrolleStart(null, 'Zufallskontrolle', ohne.i.ich); ohne.i.fahren.befehl('kontrolleHalten'); ohne.i.lauf(8);
  assert.ok(ohne.i.fahren.auto, 'nur verdächtig');
  const st = JSON.parse(JSON.stringify(ohne.i.fahren.stand())); assert.deepEqual(st.autos[0].spur, { tot: true, gesehen: false });
});

test('Schnell überfahren ist tödlich, eigene Leute und Beamte zählen anders', () => {
  const { i, a } = vorfall({ tempo: 400, zeuge: true });
  assert.ok(!i.figuren.has('p')); assert.equal(i.fahren.buendel.size, 1); assert.ok(a.spur.tot && a.zustand <= 92); assert.ok(i.konto.ansehen === 0);
  const bewohner = vorfall({ tempo: 400, figur: { nr: 7 } });
  assert.ok(bewohner.f.verletzt && bewohner.f.k.abholung === 0, 'bewohner.js nimmt sie selbst aus der Stadt');
  const eigen = vorfall({ tempo: 400, figur: { art: 'laeufer', besitzer: 'ich', stimmung: 60 } });
  assert.ok(eigen.f.animation === 'liegen' && eigen.f.leben === 0 && eigen.f.stimmung === 35); assert.equal(eigen.i.fahren.buendel.size, 0); assert.equal(eigen.a.spur, null);
  const beamter = vorfall({ tempo: 400, figur: { art: 'polizist' } });
  assert.ok(beamter.i.konto.fahndung >= 35 && beamter.a.gesucht > 200);
  const wirt = vorfall({ tempo: 400, figur: { art: 'haendler' } });
  assert.equal(wirt.i.figuren.has('p'), true, 'wichtige Leute verschwinden nie'); assert.equal(wirt.i.fahren.notfaelle.length, 0);
});

test('Feste Schritte: bei jeder Bildrate dieselbe Fahrt, gezeichnet ohne Sprünge', () => {
  const enden = [30, 60, 144].map(fps => {
    const i = spiel({ welt: ebene({ mauern: [{ x: 1000, y: 5150, b: 6000, h: 100 }] }) }), a = i.setzen(1200, 5000);
    let p = null, v = null, sprung = 0;
    for (let n = 0; n < 8 * fps; n++) {
      const t = n / fps, e = t < 2 ? { dx: 1, dy: 0 } : t < 5 ? { dx: 0.95, dy: 0.3 } : { dx: 0.95, dy: -0.3 };
      i.fahren.tick(1 / fps, { ...e, vollgas: true });
      const z = a.anzeige, neu = p && { x: (z.x - p.x) * fps, y: (z.y - p.y) * fps };
      if (v && neu) sprung = Math.max(sprung, Math.hypot(neu.x - v.x, neu.y - v.y));
      p = { ...z }; v = neu;
      assert.ok(abstand(z, a) < 25, `Bild und Rechnung laufen auseinander: ${abstand(z, a)}`);
    }
    assert.ok(sprung < 160, `Sprung ${sprung} bei ${fps}`);
    return a;
  });
  for (const a of enden) assert.ok(abstand(a, enden[1]) < 25, `${enden.map(e => `${e.x | 0},${e.y | 0}`)}`);
});

test('Zusammenstoß: beide Wagen bewegen sich, der leichtere mehr, im Auto wird man bei hohem Tempo verletzt', () => {
  const stoss = (art, tempo) => {
    const i = spiel({ welt: ebene(), zufall: () => 0.5 }), a = i.setzen(3000, 5000), hoerbar = [];
    i.ich.leben = i.ich.maxLeben = 100; i.laerm = (x, y, s) => hoerbar.push(s);
    const o = { id: 'f1', art, x: 3060, y: 5000, mx: 3060, my: 5000, zx: 1, zy: 0, tempo: 0, wagenzustand: 100 };
    i.logistik.fahrzeuge.set('f1', o); a.vx = a.tempo = tempo;
    i.lauf(1);
    return { i, a, o, hoerbar };
  };
  const leicht = stoss('auto', 400), schwer = stoss('laster', 400), sanft = stoss('laster', 120), hart = stoss('laster', 730);
  assert.ok(leicht.o.mx - 3060 > 2 * (schwer.o.mx - 3060) && schwer.o.mx > 3062, `${leicht.o.mx} ${schwer.o.mx}`);
  assert.ok(schwer.a.zustand < leicht.a.zustand && leicht.a.zustand < 100, `${schwer.a.zustand} ${leicht.a.zustand}`);
  assert.ok(schwer.a.unfall && schwer.hoerbar.length && schwer.o.wagenzustand < 100);
  assert.equal(sanft.a.zustand, 100); assert.equal(sanft.hoerbar.length, 0); assert.equal(sanft.i.ich.leben, 100);
  assert.ok(hart.i.ich.leben < 100 && hart.i.ich.leben > 0, `${hart.i.ich.leben}`);
  // Das eigene geparkte Auto rollt weg
  const i = spiel({ welt: ebene({ orte: { autohaus: { x: 8000, y: 2000 } } }) }), a = i.setzen(3000, 5000), b = i.fahren._neuesAuto('limousine', { x: 6000, y: 6000 });
  b.x = 3060; b.y = 5000; a.vx = a.tempo = 300; i.lauf(2);
  assert.ok(b.x > 3080 && b.tempo === 0 && abstand(a, b) >= 33, `${b.x}`);
});

const TANKE = { tankstelle: { x: 5000, y: 5000, name: 'Tankstelle West' } };
test('Tank: reicht 12 bis 15 Minuten, dann rollt das Auto aus', () => {
  for (const art of Object.keys(AUTOS)) {
    const i = spiel({ welt: ebene() }), a = i.setzen(6000, 6000); a.art = art;
    let t = 0;
    for (; a.tank > 0 && t < 2000; t += DT) i.fahren.tick(DT, { dx: Math.cos(t / 4), dy: Math.sin(t / 4) });
    if (process.env.ZAHLEN) console.log('Tank', art, (t / 60).toFixed(1), 'min');
    assert.ok(t > 11.5 * 60 && t < 15.5 * 60, `${art}: ${(t / 60).toFixed(1)} min`);
    const x = { ...a }; i.lauf(5, { dx: 1, dy: 0 });
    assert.equal(a.tempo, 0); assert.ok(abstand(x, a) > 50, 'rollt aus'); assert.ok(i.meldungen.some(m => /Tank ist leer/.test(m)));
  }
});

test('Tanken mit Regler, Kanister und Abschleppwagen', () => {
  const i = spiel({ welt: ebene({ orte: TANKE }), konto: { geld: 30, bank: 1000 } }), a = i.setzen(5100, 5100); a.tank = 0.2;
  const m = i.fahren.moeglich('tankstelle').find(x => x.befehl === 'tanken');
  assert.ok(!m.gesperrt); assert.deepEqual(m.regler, { feld: 'betrag', min: 1, max: 48, schritt: 1, vorgabe: 48, einheit: '$' });
  assert.ok(i.fahren.moeglich('auto').some(x => x.befehl === 'tanken'));
  assert.ok(i.fahren.befehl('tanken', { auto: a.id, betrag: 12 }).ok); assert.ok(Math.abs(a.tank - 0.4) < 0.001); assert.equal(i.konto.geld, 18);
  assert.ok(i.fahren.befehl('tanken', { auto: a.id }).ok); assert.equal(a.tank, 1); assert.equal(i.konto.geld, 0); assert.equal(i.konto.bank, 1000 - 18);
  assert.ok(!i.fahren.befehl('tanken', { auto: a.id }).ok); a.tank = 0.5;
  for (const betrag of [0, -5, NaN, 'x']) assert.ok(!i.fahren.befehl('tanken', { auto: a.id, betrag }).ok);
  a.x = 9000; assert.ok(!i.fahren.befehl('tanken', { auto: a.id }).ok, 'nur an der Tankstelle');

  a.tank = 0; assert.ok(i.fahren.befehl('aussteigen').ok);
  assert.ok(!i.fahren.befehl('kanisterKaufen').ok); i.ich.x = i.ich.y = 5050;
  assert.ok(i.fahren.befehl('kanisterKaufen').ok); assert.ok(!i.fahren.befehl('kanisterKaufen').ok);
  assert.equal(spiel({ welt: ebene({ orte: TANKE }), stand: i.fahren.stand() }).fahren.kanister, true);
  assert.ok(!i.fahren.befehl('kanisterLeeren', { auto: a.id }).ok); i.ich.x = a.x; i.ich.y = a.y;
  assert.ok(i.fahren.befehl('kanisterLeeren', { auto: a.id }).ok); assert.equal(a.tank, 0.25); assert.equal(i.fahren.kanister, false);
  assert.ok(!i.fahren.befehl('autoAbschleppen', { auto: a.id }).ok, 'fährt noch'); a.tank = 0;
  assert.ok(i.fahren.befehl('einsteigen', { auto: a.id }).ok); assert.ok(i.fahren.moeglich('auto').some(x => x.befehl === 'autoAbschleppen'));
  assert.ok(i.fahren.befehl('autoAbschleppen', { auto: a.id }).ok); i.lauf(16);
  assert.ok(abstand(a, TANKE.tankstelle) < 230 && abstand(i.ich, a) < 1 && abstand(a.anzeige, a) < 1);
});

test('Geliehenes Auto verbraucht Sprit und wird von den eigenen Leuten betankt', () => {
  const i = spiel({ welt: ebene() }), a = [...i.fahren.autos.values()][0];
  const fahrt = tank => { a.tank = tank; a.verliehen = 'l1'; i.lauf(1.1); Object.assign(a, { verliehen: null, x: a.x + 5000 }); i.lauf(1.1); a.x -= 5000; };
  fahrt(1); assert.ok(a.tank < 0.99 && a.tank > 0.9, `${a.tank}`); assert.equal(i.konto.geld, 1000);
  fahrt(0.3); assert.equal(a.tank, 1); assert.ok(i.konto.geld < 1000);
});

test('Geschlossene Schranke hält das Auto auf, offene nicht, von den Gleisen kommt man herunter', () => {
  for (const [zu, vollgas] of [[true, false], [true, true], [false, true]]) {
    const i = spiel({ welt: ebene() }), a = i.setzen(2000, 5000);
    i.logistik.schranken = [{ x: 4000, y: 5000, zu, winkel: Math.PI / 2, breite: 144 }];
    i.lauf(14, { dx: 1, dy: 0, vollgas });
    if (zu) { assert.ok(a.x > 3850 && a.x < 3950, `${a.x}`); assert.equal(a.zustand, 100); i.logistik.schranken[0].zu = false; i.lauf(4, { dx: 1, dy: 0 }); }
    assert.ok(a.x > 4060, `${a.x}`);
    i.logistik.schranken[0].zu = true; a.x = 4010; a.vx = 0; i.lauf(4, { dx: 1, dy: 0 }); assert.ok(a.x > 4200);
  }
  for (const s of S.schranken) assert.ok(Number.isFinite(s.winkel + s.breite));
});

test('Alter Spielstand ohne Tank, Delle und Kanister lädt mit vollem Tank', () => {
  const alt = { nr: 9, faehrt: 'a1', autos: [{ id: 'a1', art: 'limousine', karte: 'stadt', x: 5000, y: 5000, winkel: 1.2, zustand: 61, papiere: false, unfall: null, gesucht: 40, kofferraum: { geld: 200, ware: 7, waffe: 'pistole', buendel: [{ opfer: 'Rico', von: 'ich' }] } }],
    buendel: [{ id: 'bu3', x: 4000, y: 4000, karte: 'stadt', opfer: 'Tito', zeit: 1.1, alter: 5, von: 'ich' }], vorladungen: [{ id: 'v4', bussgeld: 90, frist: 0.5, bis: 1.8, ueberfaellig: false, grund: 'geblitzt' }], blitzer: 1, blitzerTag: 1, bekannt: [], fallenTag: 1, orte: { wald: 1 }, helfer: [] };
  const i = spiel({ welt: ebene(), stand: alt }), a = i.fahren.auto, neu = i.fahren.stand();
  assert.equal(a.tank, 1); assert.equal(a.spur, null); assert.equal(i.fahren.kanister, false); assert.deepEqual({ x: a.anzeige.x, y: a.anzeige.y }, { x: 5000, y: 5000 });
  for (const k of Object.keys(alt)) if (k !== 'autos') assert.deepEqual(neu[k], alt[k], k);
  for (const k of Object.keys(alt.autos[0])) if (k !== 'kofferraum') assert.deepEqual(neu.autos[0][k], alt.autos[0][k], k);
  for (const k of ['geld', 'ware', 'waffe', 'buendel']) assert.deepEqual(neu.autos[0].kofferraum[k], alt.autos[0].kofferraum[k], k);
});

test('Regeln zählen nur, wenn eine Streife es sieht', () => {
  const allein = spiel({ welt: ebene() }), b = allein.setzen(1000, 5000);
  allein.lauf(10, { dx: 1, dy: 0, vollgas: true });
  assert.equal(allein.fahren.kontrolle, null); assert.equal(allein.konto.fahndung, 0); assert.ok(b.x > 3000);
  let brav = 0, schnell = 0;
  for (let n = 0; n < 200; n++) for (const vollgas of [false, true]) {
    const i = spiel({ welt: ebene(), zufall: saat(n), streifen: [{ x: 3000, y: 5080 }] });
    i.setzen(1500, 5000);
    i.lauf(9, { dx: 1, dy: 0, vollgas }, () => !i.fahren.kontrolle);
    if (i.fahren.kontrolle) vollgas ? schnell++ : brav++;
  }
  assert.ok(brav >= 1 && brav < 30, `brav ${brav}/200`);
  assert.ok(schnell > 90, `zu schnell ${schnell}/200`);
});

test('Rote Ampel und Sperrgebiet fallen auf', () => {
  let rot = 0, gruen = 0, zone = 0;
  for (let n = 0; n < 60; n++) {
    for (const versatz of [0, 8]) {
      const i = spiel({ welt: ebene({ ampeln: [{ x: 2000, y: 5000, versatz }] }), zufall: saat(n + 9), streifen: [{ x: 2100, y: 5120 }] });
      i.setzen(1500, 5000);
      i.lauf(4, { dx: 1, dy: 0 }, () => !i.fahren.kontrolle);
      if (i.fahren.kontrolle?.grund === 'Rotlicht') versatz ? rot++ : gruen++;
    }
    const i = spiel({ welt: ebene({ sperrgebiete: [{ x: 1800, y: 4000, b: 600, h: 2000, grund: 'Kaserne' }] }), zufall: saat(n + 9), streifen: [{ x: 2100, y: 5120 }] });
    i.setzen(1500, 5000);
    i.lauf(4, { dx: 1, dy: 0 }, () => !i.fahren.kontrolle);
    if (i.fahren.kontrolle?.grund === 'Sperrgebiet') zone++;
  }
  assert.equal(gruen, 0); assert.ok(rot > 20, `rot ${rot}`); assert.ok(zone > 35, `zone ${zone}`);
});

// Lässt eine Streife sicher zugreifen
function kontrolle(mehr = {}) {
  const wurf = mehr.wurf ?? 0.5, i = spiel({ ...mehr, welt: ebene(mehr.welt), streifen: [{ x: 1300, y: 5060, laune: mehr.laune || 'gemuetlich' }], zufall: () => i_.w });
  function i_() {} i_.w = 0;
  const a = i.setzen(1200, 5000);
  a.kofferraum.ware = mehr.ware ?? 15;
  if (mehr.buendel) a.kofferraum.buendel.push({ opfer: 'Rico', von: 'ich' });
  i.lauf(1, { dx: 1, dy: 0 }, () => !i.fahren.kontrolle);
  assert.ok(i.fahren.kontrolle);
  i_.w = wurf;
  return Object.assign(i, { a, wurf: w => { i_.w = w; } });
}

test('Kontrolle: Vorwarnung 4 bis 6 s, dann anhalten; leer ist harmlos, voll kostet', () => {
  const leer = kontrolle({ ware: 0 }), warnung = leer.fahren.kontrolle.rest;
  assert.ok(warnung >= 3.9 && warnung <= 6, `Warnung ${warnung}`);
  assert.deepEqual(leer.fahren.moeglich('auto').map(m => m.befehl), ['kontrolleHalten', 'kontrolleSchmieren', 'kontrolleFliehen']);
  leer.wurf(0.01);
  leer.fahren.befehl('kontrolleHalten');
  leer.lauf(15, { dx: 1, dy: 0 });
  assert.equal(leer.fahren.kontrolle, null); assert.equal(leer.konto.fahndung, 0);
  assert.equal(leer.logistik.fahrzeuge.get('s0').gesteuert, null);
  const voll = kontrolle({ ware: 15 });
  voll.wurf(0.01); voll.fahren.befehl('kontrolleHalten'); voll.lauf(15);
  assert.equal(voll.a.kofferraum.ware, 0); assert.ok(voll.konto.fahndung > 10);
  const glueck = kontrolle({ ware: 15 });
  glueck.wurf(0.99); glueck.fahren.befehl('kontrolleHalten'); glueck.lauf(15);
  assert.equal(glueck.a.kofferraum.ware, 15); assert.equal(glueck.fahren.kontrolle, null);
});

test('Schmieren: kostet bar, klappt je nach Laune', () => {
  const i = kontrolle({ laune: 'bestechlich' }), preis = i.fahren.kontrolle.preis;
  i.lauf(2);
  assert.ok(i.fahren.befehl('kontrolleSchmieren').ok);
  assert.equal(i.konto.geld, 1000 - preis); assert.equal(i.a.kofferraum.ware, 15); assert.equal(i.fahren.kontrolle, null);
  const s = kontrolle({ laune: 'streng' });
  s.lauf(2);
  assert.ok(!s.fahren.befehl('kontrolleSchmieren').ok);
  assert.equal(s.a.kofferraum.ware, 0);
  const arm = kontrolle({ konto: { geld: 5 } });
  assert.ok(!arm.fahren.befehl('kontrolleSchmieren').ok); assert.equal(arm.konto.geld, 5);
});

test('Bündel im Kofferraum ist der schlimmste Fund', () => {
  const i = kontrolle({ buendel: true });
  i.wurf(0.01); i.fahren.befehl('kontrolleHalten'); i.lauf(15);
  assert.equal(i.fahren.auto, null); assert.ok(i.konto.fahndung >= 45);
  assert.ok(abstand(i.ich, { x: 8000, y: 8000 }) < 5); assert.equal(i.a.kofferraum.buendel.length, 0);
});

test('Verfolgung: geradeaus auf offener Fläche verliert man, um Ecken gewinnt man', () => {
  const offen = kontrolle();
  offen.fahren.befehl('kontrolleFliehen');
  assert.ok(offen.fahren.verfolgung && offen.konto.fahndung > 0);
  offen.lauf(6, { dx: 1, dy: 0 });
  assert.ok(offen.fahren.verfolgung, 'auf freier Fläche bleibt sie dran');
  offen.lauf(8, { dx: 0, dy: 0 });
  assert.equal(offen.fahren.auto, null, 'wer stehen bleibt, wird gefasst');
  // Häuserblöcke mit Straßen dazwischen, im Zickzack fahren
  const mauern = [];
  for (let x = 0; x < 9; x++) for (let y = 0; y < 9; y++) mauern.push({ x: 1500 + x * 500, y: 2900 + y * 500, b: 360, h: 360 });
  let weg = 0;
  for (let n = 0; n < 8; n++) {
    const i = kontrolle({ welt: { mauern: mauern.filter(m => m.y > 5050 || m.y + m.h < 4950) } });
    i.a.x = 1430 + n; i.a.y = 4830; i.a.winkel = 0;
    const s = i.logistik.fahrzeuge.get('s0'); s.x = 1250; s.y = 4830;
    i.fahren.befehl('kontrolleFliehen');
    // Kreuzungen liegen alle 500 px, an jeder zweiten wird abgebogen
    const start = i.a, punkte = Array.from({ length: 14 }, (_, k) => ({ x: 1430 + 500 * Math.ceil((k + 1) / 2), y: 4830 - 500 * Math.floor((k + 1) / 2) }));
    let p = 0;
    i.lauf(60, () => {
      if (p < punkte.length - 1 && abstand(i.a, punkte[p]) < 120) p++;
      const w = Math.atan2(punkte[p].y - i.a.y, punkte[p].x - i.a.x);
      return { dx: Math.cos(w), dy: Math.sin(w) };
    }, () => !!i.fahren.verfolgung);
    if (i.fahren.auto && !i.fahren.verfolgung) { weg++; assert.equal(i.ziele.entkommen, 1); assert.ok(start.gesucht > 0); }
  }
  assert.ok(weg >= 5, `abgehängt ${weg}/8`);
});

test('Radarfallen: 5 bis 7, je Tag und Raum gleich, verborgen bis zum Blitz', () => {
  const i = spiel(), gleich = spiel({ zufall: saat(99) });
  assert.ok(i.fahren._fallen.length >= 5 && i.fahren._fallen.length <= 7);
  assert.deepEqual(i.fahren._fallen, gleich.fahren._fallen);
  assert.deepEqual(i.fahren.radar, []);
  for (const f of i.fahren._fallen) assert.ok(['haupt', 'schnell'].includes(Welt.untergrund('stadt', f.x, f.y)));
  const alt = JSON.stringify(i.fahren._fallen); i.konto.tag = 2; i.lauf(1.1);
  assert.notEqual(JSON.stringify(i.fahren._fallen), alt);
  i.gunst.polizei = 50; i.lauf(1.1);
  assert.equal(i.fahren.radar.length, 3);
  for (const vollgas of [false, true]) {
    const e = spiel({ welt: ebene({ strassen: strassen('haupt') }) }), f = e.fahren._fallen[0];
    assert.ok(f);
    e.setzen(Math.max(100, f.x - 900), 5000);
    e.lauf(4.5, { dx: 1, dy: 0, vollgas });
    assert.equal(e.fahren.vorladungen.length > 0, vollgas);
    assert.equal(e.fahren.radar.length, e.fahren.vorladungen.length);
    if (vollgas) assert.ok(e.effekte.some(x => x.typ === 'blitz'));
  }
});

test('Vorladung: zahlen, schmieren, Durchsuchung, Frist', () => {
  const neu = (konto = {}) => { const i = spiel({ welt: ebene(), konto }); i.fahren._neueVorladung(100, 'geblitzt'); return i; };
  let i = neu(); const v = i.fahren.vorladungen[0];
  assert.ok(!i.fahren.befehl('bussgeldZahlen', { id: v.id }).ok, 'nur auf der Wache');
  i.ich.x = i.ich.y = 8000;
  assert.equal(i.fahren.moeglich('polizei').length, 2);
  assert.ok(i.fahren.befehl('bussgeldZahlen', { id: v.id }).ok);
  assert.equal(i.konto.bank, 1000 - v.bussgeld); assert.equal(i.fahren.vorladungen.length, 0);
  i = neu({ ware: 10 }); i.ich.x = i.ich.y = 8000; i.ich.waffe = 'pistole'; i.zufall = () => 0.1;
  i.fahren.befehl('bussgeldZahlen', { id: i.fahren.vorladungen[0].id });
  assert.equal(i.konto.ware, 0); assert.equal(i.ich.waffe, 'keine'); assert.ok(i.konto.fahndung > 15);
  i = neu(); const alt = i.fahren.vorladungen[0].bussgeld;
  i.konto.tag = 2; i.konto.tageszeit = 0.4; i.lauf(1.1);
  assert.ok(i.fahren.vorladungen[0].ueberfaellig && i.fahren.vorladungen[0].bussgeld > alt && i.konto.fahndung === 10);
  i.lauf(5); assert.equal(i.konto.fahndung, 10, 'nur einmal');
});

test('Bündel: laden, verschwinden lassen, Zeugen, Fund, Helfer', () => {
  const orte = { wald: { x: 9000, y: 1000 } };
  const i = spiel({ welt: ebene({ orte }) }), a = [...i.fahren.autos.values()][0];
  a.x = 5000; a.y = 5000; i.ich.x = 5060; i.ich.y = 5000;
  const b = i.fahren.buendelNeu({ x: 5080, y: 5000, opfer: 'Rico', von: 'ich' });
  assert.ok(i.fahren.befehl('buendelLaden', { id: b.id }).ok); assert.ok(i.fahren.gesperrt);
  i.lauf(4.2);
  assert.equal(i.fahren.buendel.size, 0); assert.equal(a.kofferraum.buendel.length, 1);
  assert.ok(!i.fahren.befehl('buendelVergraben').ok, 'nicht in der Stadt');
  a.x = 9000; a.y = 1000; i.ich.x = 9050; i.ich.y = 1000;
  assert.ok(i.fahren.befehl('buendelVergraben').ok); i.lauf(8.2);
  assert.equal(a.kofferraum.buendel.length, 0); assert.equal(i.ziele.aufgeraeumt, 1); assert.equal(i.konto.fahndung, 0);

  const z = spiel({ welt: ebene(), figuren: [{ id: 'p', x: 5100, y: 5000 }] }), za = [...z.fahren.autos.values()][0];
  za.x = za.y = 5000; z.ich.x = z.ich.y = 5030;
  const zb = z.fahren.buendelNeu({ x: 5050, y: 5030 });
  assert.match(z.fahren.befehl('buendelLaden', { id: zb.id }).text, /schaut/);
  z.lauf(400, null, () => z.fahren.buendel.size > 0);
  assert.equal(z.fahren.buendel.size, 0, 'wird gefunden'); assert.ok(z.konto.fahndung >= 18);

  const h = spiel({ welt: ebene(), figuren: [{ id: 'l', art: 'laeufer', besitzer: 'ich', name: 'Mia', x: 5000, y: 5000, leben: 50, werte: { loyalitaet: 5 }, auftrag: { typ: 'folgen' } }], zufall: () => 0.9 });
  const hb = h.fahren.buendelNeu({ x: 5050, y: 5000 });
  assert.ok(h.fahren.befehl('aufraeumen', { id: hb.id, figur: 'l' }).ok);
  assert.equal(h.konto.geld, 200);
  h.lauf(20);
  assert.equal(h.fahren.buendel.size, 0); assert.ok(h.figuren.get('l').mitwisser); assert.deepEqual(h.figuren.get('l').auftrag, { typ: 'folgen' });
});

test('Kofferraum: nichts entsteht oder verschwindet', () => {
  const i = spiel({ welt: ebene(), konto: { ware: 50 } }), a = i.start(), r = a.kofferraum, z = saat(4);
  i.maxWare = 60;
  for (let n = 0; n < 500; n++) {
    i.fahren.befehl('kofferraum', { ware: (z() - 0.5) * 80, geld: (z() - 0.5) * 3000, waffe: z() < 0.5 });
    assert.equal(r.ware + i.konto.ware, 50); assert.equal(r.geld + i.konto.geld, 1000);
    assert.ok(r.ware >= 0 && r.ware <= 20 && i.konto.ware >= 0 && r.geld >= 0 && i.konto.geld >= 0 && Number.isInteger(r.ware));
  }
});

test('Aufprall: Rempler harmlos, mit Limit nie ein Unfall, mit Vollgas frontal schon', () => {
  const fahrt = (vollgas, winkel, vorher) => {
    const i = spiel({ welt: ebene({ mauern: [{ x: 3000, y: 2000, b: 300, h: 6000 }] }), zufall: () => 0.5 }), a = i.setzen(2000, 5000, winkel);
    a.kofferraum.ware = 12; vorher?.(a);
    i.lauf(6, { dx: Math.cos(winkel), dy: Math.sin(winkel), vollgas }, () => !a.unfall);
    if (a.unfall) i.lauf(1.5);
    return [i, a];
  };
  let [, a] = fahrt(false, 0); assert.equal(a.unfall, null); assert.ok(a.zustand > 85, `${a.zustand}`);
  [, a] = fahrt(true, 1); assert.equal(a.unfall, null); assert.ok(a.zustand > 90, `schräg ${a.zustand}`);
  let i; [i, a] = fahrt(true, 0);
  assert.ok(a.unfall && a.unfall.rest >= 13 && a.unfall.rest <= 40 && a.zustand < 75); assert.equal(a.tempo, 0);
  assert.ok(i.effekte.some(e => e.typ === 'unfall'));
  i.lauf(60); assert.equal(a.kofferraum.ware, 0, 'die Polizei schaut hinein'); assert.ok(i.konto.fahndung >= 8);
  // Rechtzeitig ausgeräumt und weggegangen
  [i, a] = fahrt(true, 0);
  i.fahren.befehl('kofferraum', { ware: -12 }); assert.ok(i.fahren.befehl('aussteigen').ok); i.ich.x -= 600;
  i.lauf(60); assert.equal(i.konto.ware, 12); assert.equal(i.konto.fahndung, 0); assert.ok(abstand(a, { x: 8000, y: 8000 }) < 400);
  // Liegen gelassen: mit Papieren teuer, ohne führt es nicht zu dir
  const folgen = [true, false].map(papiere => { const [n, c] = fahrt(true, 0, q => { q.papiere = papiere; }); n.fahren.befehl('aussteigen'); n.ich.x -= 600; n.lauf(60); assert.equal(c.kofferraum.ware, 0); return n.konto.fahndung; });
  assert.ok(folgen[0] > folgen[1] * 3, `${folgen}`);
  // Abgehauen
  [i, a] = fahrt(true, 0); i.lauf(8, { dx: -1, dy: 0 }); assert.equal(a.unfall, null); assert.equal(i.konto.fahndung, 5); assert.ok(a.gesucht > 0);
});

test('Reparieren und Autos ohne Papiere', () => {
  const i = spiel({ welt: ebene({ orte: { autohaus: { x: 5000, y: 5000 } } }), konto: { geld: 20000, bank: 20000 } }), a = [...i.fahren.autos.values()][0];
  a.zustand = 40; a.x = a.y = i.ich.x = i.ich.y = 5000;
  assert.ok(i.fahren.moeglich(a.id).some(m => m.befehl === 'autoReparieren'));
  assert.ok(i.fahren.befehl('autoReparieren', { auto: a.id }).ok); assert.equal(a.zustand, 100); assert.ok(i.konto.bank < 20000);
  assert.ok(i.fahren.befehl('autoKaufen', { art: 'limousine', papiere: false }).ok); assert.equal(i.konto.geld, 20000 - 7700);
  assert.equal([...i.fahren.autos.values()][1].papiere, false);
});

test('Echte Stadt: Startauto steht erreichbar beim Versteck, Autohaus verkauft, alle Zielorte sind frei', () => {
  const i = spiel({ konto: { bank: 6000 } }), a = [...i.fahren.autos.values()][0];
  assert.ok(abstand(a, O.versteck) < 340); assert.ok(Welt.weg('stadt', O.versteck, a).length > 0);
  i.ich.x = O.autohaus.x; i.ich.y = O.autohaus.y;
  assert.equal(i.fahren.moeglich('autohaus').length, 8);
  assert.ok(i.fahren.befehl('autoKaufen', { art: 'limousine' }).ok); assert.equal(i.konto.bank, 500);
  assert.ok(!i.fahren.befehl('autoKaufen', { art: 'sportwagen' }).ok); assert.equal(i.fahren.autos.size, 2);
});

test('Speichern und laden, auch kaputte Stände', () => {
  const i = spiel({ konto: { ware: 10 } }), a = i.start();
  i.fahren.befehl('kofferraum', { ware: 7, geld: 300 });
  i.fahren.buendelNeu({ x: 1000, y: 1000, opfer: 'Rico' }); i.fahren._neueVorladung(100, 'geblitzt'); i.gunst.polizei = 9; i.lauf(1.1);
  const s = JSON.parse(JSON.stringify(i.fahren.stand())), n = spiel({ stand: s });
  assert.deepEqual(JSON.parse(JSON.stringify(n.fahren.stand())), s);
  assert.equal(n.fahren.auto.id, a.id); assert.equal(n.fahren.radar.length, 3);
  assert.ok(JSON.stringify(s).length < 6000);
  const z = saat(3), muell = [null, NaN, -5, 1e99, 'x', [], {}, true, undefined, '__proto__', [null, 3, {}]];
  const kaputt = (o, t = 0) => { for (const k of Object.keys(o)) { if (z() < 0.25) o[k] = muell[Math.floor(z() * muell.length)]; else if (o[k] && typeof o[k] === 'object' && t < 5) kaputt(o[k], t + 1); } return o; };
  for (let r = 0; r < 60; r++) {
    const k = spiel({ stand: kaputt(structuredClone(s)) });
    k.lauf(0.6, { dx: 1, dy: 1 });
    for (const c of k.fahren.autos.values()) { assert.ok(Number.isFinite(c.x + c.y) && !Welt.blockiert('stadt', c.x, c.y, 17.9)); assert.ok(c.kofferraum.ware >= 0 && c.kofferraum.ware <= AUTOS[c.art].platz); }
    assert.ok(k.fahren.autos.size >= 1);
    JSON.stringify(k.fahren.stand());
  }
});

test('Unsinnige Befehle richten nichts an', () => {
  const i = spiel({ streifen: [{ x: 3000, y: 1700 }] }), z = saat(8);
  const befehle = ['tanken', 'kanisterKaufen', 'kanisterLeeren', 'autoAbschleppen', 'krankenwagen', 'ersteHilfe', 'einsteigen', 'aussteigen', 'vollgas', 'autoKaufen', 'autoVerkaufen', 'autoReparieren', 'kofferraum', 'kontrolleHalten', 'kontrolleSchmieren', 'kontrolleFliehen', 'fliehen', 'bussgeldZahlen', 'bussgeldSchmieren', 'buendelLaden', 'buendelVergraben', 'aufraeumen'];
  const werte = [undefined, null, NaN, Infinity, -1, 1e99, '', 'a1', 'auto', '__proto__', 'constructor', {}, [], true];
  const w = () => werte[Math.floor(z() * werte.length)];
  assert.equal(i.fahren.befehl('gibtsNicht', {}), null); assert.equal(i.fahren.befehl('fliehen', { fahrzeug: 'l7' }), null);
  for (let n = 0; n < 6000; n++) {
    const t = befehle[Math.floor(z() * befehle.length)], d = z() < 0.1 ? w() : { auto: w(), art: w(), ware: w(), geld: w(), waffe: w(), betrag: w(), id: w(), figur: w(), an: w(), fahrzeug: w() };
    const e = i.fahren.befehl(t, d);
    assert.ok(e === null && t === 'fliehen' || typeof e.ok === 'boolean' && typeof e.text === 'string', t);
    assert.ok(Array.isArray(i.fahren.moeglich(w())));
    i.fahren.tick(w(), z() < 0.5 ? w() : { dx: w(), dy: w() });
    assert.ok(['geld', 'bank', 'ware', 'fahndung'].every(f => Number.isFinite(i.konto[f]) && i.konto[f] >= 0));
    assert.ok(Number.isFinite(i.ich.x + i.ich.y));
  }
});

test('Militärviertel: Soldaten kontrollieren fast jeden, Polizei-Gunst hilft nicht', () => {
  let n1 = 0;
  for (let n = 0; n < 40; n++) {
    const i = spiel({ welt: ebene(), zufall: saat(n), figuren: [{ id: 's', art: 'soldat', x: 2000, y: 5080 }] });
    i.gunst.polizei = 99; i.einsatzstufe = () => 4; i.setzen(1500, 5000);
    i.lauf(4, { dx: 1, dy: 0 }, () => !i.fahren.kontrolle);
    if (i.fahren.kontrolle?.grund === 'Militärkontrolle') n1++;
  }
  assert.ok(n1 > 28, `${n1}/40`);
});

test('Ein Takt mit 60 Figuren und 25 Fahrzeugen bleibt unter 0,3 ms', () => {
  const z = saat(2), figuren = Array.from({ length: 60 }, (_, n) => ({ id: `p${n}`, art: n % 8 ? 'passant' : 'polizist', x: 2500 + z() * 1200, y: 1500 + z() * 900 }));
  const i = spiel({ figuren, konto: { tag: 1 }, streifen: Array.from({ length: 25 }, () => ({ x: 2400 + z() * 1200, y: 1500 + z() * 900 })) });
  i.start(); i.fahren._kontrolleStart(i.logistik.fahrzeuge.get('s0'), 'Test', i.ich); i.fahren.befehl('kontrolleFliehen');
  const t0 = performance.now(); let takte = 0;
  i.lauf(40, t => ({ dx: Math.cos(t), dy: Math.sin(t) }), () => { takte++; });
  const ms = (performance.now() - t0) / takte;
  if (process.env.ZAHLEN) console.log(`Takt ${ms.toFixed(4)} ms`);
  assert.ok(ms < 0.3, `${ms.toFixed(3)} ms`);
});

test('Gekaufte Gefälligkeit: hilft oder ist rausgeworfenes Geld', () => {
  for (const ehrlich of [true, false]) {
    const i = spiel({ welt: ebene(), streifen: [{ x: 1300, y: 5060 }], zufall: () => 0 }), d = { art: 'wegschauen', rest: 100, ziel: null };
    i.spitzel = { dienste: [d], dienstVerbraucht: x => { x.rest = 0; return ehrlich; } };
    i.setzen(1200, 5000); i.lauf(1, { dx: 1, dy: 0 });
    assert.equal(i.fahren.kontrolle === null, ehrlich); assert.equal(d.rest, 0);
    if (ehrlich) assert.equal(i.logistik.fahrzeuge.get('s0').gesteuert, undefined);
  }
});

test('Verliehenes Auto ist tabu, Sperre lässt Zeit zum Umdrehen', () => {
  const i = spiel({ welt: ebene() }), a = [...i.fahren.autos.values()][0];
  a.verliehen = 'l1'; i.ich.x = a.x; i.ich.y = a.y;
  assert.ok(!i.fahren.befehl('einsteigen', { auto: a.id }).ok); assert.ok(!i.fahren.befehl('kofferraum', { auto: a.id, geld: 5 }).ok);
  a.verliehen = null;
  i.setzen(3000, 5000); i.logistik.sperren = [{ x: 3900, y: 5000, viertel: 'markt', richtung: 'rechts' }];
  i.lauf(5, { dx: 1, dy: 0 }, () => !i.fahren.kontrolle);
  assert.equal(i.fahren.kontrolle.grund, 'Straßensperre'); assert.ok(abstand(a, { x: 3900, y: 5000 }) > 400);
  i.lauf(12, { dx: -1, dy: 0 });
  assert.equal(i.fahren.kontrolle, null); assert.equal(i.fahren.verfolgung, null); assert.equal(i.konto.fahndung, 3);
});

test('Durch einen Posten durchfahren ist Flucht', () => {
  const i = spiel({ welt: ebene() }), a = i.setzen(3000, 5000);
  i.logistik.sperren = [{ x: 3900, y: 5000, viertel: 'markt' }];
  i.lauf(12, { dx: 1, dy: 0 }, () => !i.fahren.verfolgung);
  assert.ok(i.fahren.verfolgung); assert.ok(a.gesucht > 0); assert.equal(i.logistik.fahrzeuge.size, 1);
});

test('Mit der echten Logistik: Streifen, Unfall und Rückgabe der Wagen', async () => {
  const { Logistik } = await import('../spiel/handel/logistik.js');
  const i = spiel({ zufall: saat(12) });
  Object.assign(i, { bauten: new Map(), zahlen: () => true, gutschreiben() {}, fahndungPlus(n) { this.konto.fahndung = Math.min(100, Math.max(0, this.konto.fahndung + n)); } });
  i.logistik = new Logistik(i);
  const a = i.start(), z = saat(5); let e = { dx: 0, dy: 0 };
  a.kofferraum.ware = 10;
  i.lauf(240, t => { i.logistik.tick(DT); if (Math.floor(t * 0.7) !== Math.floor((t - DT) * 0.7)) { const w = z() * 7; e = { dx: Math.cos(w), dy: Math.sin(w), vollgas: true }; } return e; }, () => !!i.fahren.auto);
  if (!i.fahren.auto) { i.ich.x = a.x; i.ich.y = a.y; i.fahren.befehl('einsteigen', { auto: a.id }); }
  i.lauf(40, () => { i.logistik.tick(DT); return null; });
  i.fahren._jagdEnde(); i.fahren._kontrolleEnde(); a.unfall = null;
  i.fahren._unfall(a);
  assert.ok(a.unfall && !a.unfall.eigen);
  i.lauf(110, () => { i.logistik.tick(DT); return null; }, () => !!a.unfall);
  assert.equal(a.unfall, null, 'die Polizei war da');
  i.lauf(20, () => { i.logistik.tick(DT); return null; });
  assert.ok([...i.logistik.fahrzeuge.values()].every(s => !s.gesteuert || s.nurJagd));
  for (const s of i.logistik.fahrzeuge.values()) assert.ok(Number.isFinite(s.x + s.y));
  JSON.stringify(i.logistik.stand());
});

test('Polizist zu Fuß: volle Vorwarnung, weiterfahren macht das Auto gesucht', () => {
  const neu = () => { const i = spiel({ welt: ebene({ mauern: [{ x: 3300, y: 5040, b: 2500, h: 200 }] }), zufall: () => 0, figuren: [{ id: 'c', art: 'polizist', x: 3000, y: 5100 }] }); i.setzen(2850, 5000); i.lauf(0.4, { dx: 1, dy: 0 }); assert.ok(i.fahren.kontrolle); i.zufall = () => 0.99; return i; };
  let i = neu(); i.lauf(3.5, { dx: 0.2, dy: 0 }); assert.equal(i.fahren.kontrolle?.phase, 'warnung');
  i.fahren.befehl('kontrolleHalten'); i.lauf(6); assert.equal(i.fahren.kontrolle, null); assert.equal(i.konto.fahndung, 0);
  i = neu(); i.lauf(6, { dx: 1, dy: 0 }); assert.equal(i.fahren.kontrolle, null); assert.equal(i.konto.fahndung, 5);
});
