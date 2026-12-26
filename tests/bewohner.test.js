import test from 'node:test';
import assert from 'node:assert/strict';
import { KARTEN, blockiert, weg } from '../spiel/stadt/welt.js';
import { ZEBRA, aufStrasse, querungen } from '../spiel/stadt/fussweg.js';
import { ALLE_AUSSEHEN, neuerKopf } from '../spiel/regeln/figuren.js';
import { LOKALE, stadtlokale } from '../spiel/stadt/wirte.js';
import { ANZAHL, Bewohner, TAGLAENGE, gueltigesAussehen, stadtuhr } from '../spiel/stadt/bewohner.js';

const zufall = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const JE = ANZAHL / 1000;                      // Schwellen wachsen mit der Stadt
const rechenzeit = () => { const c = process.cpuUsage(); return (c.user + c.system) / 1000; };

/** Ein kleines Imperium, gerade genug für die Bewohner. */
function welt({ saat = 'probe', name = 'Rosa', ms = 1.8e12, stand = null, stunde, wochentag } = {}) {
  const s = {
    name, saat, ms, jetzt() { return this.ms; }, zeit: 0, zufall: zufall(name.length + 5), konto: { geld: 1e5, ware: 0, lagerWare: 0, lagerGeld: 0, ansehen: 10, fahndung: 0, ruf: 0 },
    ich: { id: 'ich', karte: 'stadt', x: 0, y: 0, k: {} }, figuren: new Map(), hitze: new Map(KARTEN.stadt.viertel.map((v) => [v.id, 0])), gebiete: new Map(), wut: new Map([['krone', 0]]), listen: { eigene: [] }, wegBudget: 1, klub: { stufe: 0 }, texte: [],
    melden(t) { this.texte.push(t); }, hitzePlus(v, n) { this.hitze.set(v, Math.min(100, this.hitze.get(v) + n)); }, fahndungPlus(n) { this.konto.fahndung += n; }, gutschreiben(n) { this.konto.geld += n; },
    nahe(id) { const o = KARTEN.stadt.orte[id]; return Math.hypot(o.x - this.ich.x, o.y - this.ich.y) < 120; },
  };
  s.figuren.set('ich', s.ich);
  s.aufUhr = (h, tag) => { for (;;) { const u = stadtuhr(s.ms, saat); if ((tag === undefined || u.wochentag === tag) && Math.abs(u.stunde - h) < 0.06) return s; s.ms += 2000; } };
  if (stunde !== undefined) s.aufUhr(stunde, wochentag);
  s.zu = (id) => { s.ich.x = KARTEN.stadt.orte[id].x; s.ich.y = KARTEN.stadt.orte[id].y; return s; };
  s.weiter = (sek, dt = 0.05) => { for (let i = Math.round(sek / dt); i > 0; i--) { s.zeit += dt; s.ms += dt * 1000; s.wegBudget = 1; s.bewohner.tick(dt); } return s; };
  s.zu('versteck');
  s.bewohner = new Bewohner(s, stand);
  return s;
}
const ohne = ({ zustand, x, y, ort, ...p }) => p;
const eigen = (s, b, i) => { const p = b.person(i), f = { id: p.id, nr: i, art: 'dealer', name: p.name, besitzer: 'ich', karte: 'stadt', x: 0, y: 0, geld: 0, ware: 0, leben: 100, animation: 'stehen', werte: p.werte, auftrag: {}, k: {} }; s.figuren.set(f.id, f); s.listen.eigene.push(f); return f; };
const tauschen = (a, b) => { for (const { id, wert } of a.bewohner.gebietRaus()) b.bewohner.gebietRein(id, JSON.parse(JSON.stringify(wert))); };

test('Zwei Browser sehen dieselbe Stadt, ein anderer Raum eine andere', () => {
  const a = welt(), b = welt({ name: 'Otto' }), c = welt({ saat: 'anders' });
  // Verschiedene Bildraten und Startzeiten
  a.weiter(12, 0.05); b.weiter(12, 0.02);
  b.ms = a.ms; a.weiter(1.5); b.weiter(1.5);
  let gleich = 0, fremd = 0;
  for (let i = 0; i < ANZAHL; i++) {
    const p = a.bewohner.person(i), q = b.bewohner.person(i);
    assert.deepEqual(ohne(p), ohne(q));
    if (p.zustand === q.zustand && Math.hypot(p.x - q.x, p.y - q.y) < 80) gleich++;
    if (p.name === c.bewohner.person(i).name) fremd++;
    assert.ok(p.alter >= 18 && p.name.length <= 18, p.name);
    assert.ok(gueltigesAussehen(p.aussehen) && (p.aussehen.startsWith('b:') || ALLE_AUSSEHEN.includes(p.aussehen)), p.aussehen);
  }
  assert.ok(gleich > ANZAHL * 0.985, `${gleich} gleich`);
  assert.ok(fremd < 50 * JE);
  assert.equal(a.bewohner.anzahl('klub', 1.8e12 + 5e6), b.bewohner.anzahl('klub', 1.8e12 + 5e6));
});

test('Tageslauf: nachts Ruhe, tags Betrieb', () => {
  const s = welt(), b = s.bewohner, zur = (h, tag) => s.aufUhr(h, tag).ms;
  const nacht = b.verteilung(zur(3.5, 2)), mittag = zur(12.5, 2);
  assert.ok(nacht.schlaeft > 680 * JE, `${nacht.schlaeft} schlafen`);
  assert.ok(b.imFreien(mittag) > 250 * JE && b.verteilung(mittag).schlaeft < 160 * JE);
  assert.ok(b.imFreien(zur(3.5, 2)) < 115 * JE);
  assert.ok(b.verteilung(zur(10.5, 2)).drinnen > 270 * JE, 'bei der Arbeit');
  assert.ok(b.verteilung(zur(10.5, 5)).drinnen < 0.8 * b.verteilung(zur(10.5, 2)).drinnen, 'samstags weniger');
  assert.ok(b.gaeste('kirche', zur(10.7, 6)) > 25, 'Sonntag in der Kirche');
  assert.ok(b.gaeste('restaurant', zur(20.5, 2)) > 5);
  const mittags = zur(13.3, 2);
  assert.ok(LOKALE.filter((l) => l.art === 'diner').reduce((n, l) => n + b.gaeste(l.id, mittags), 0) > 10, 'Mittagessen im Imbiss');
  assert.ok(b.anzahl('strand', zur(12.5, 5)) > b.anzahl('strand', zur(4, 5)));
  // Wer schläft, ist nicht auf der Straße
  assert.ok(b.anzahl('siedlung', zur(4.5, 2)) < b.anzahl('siedlung', zur(18, 2)) / 2);
});

test('Klub: mittags leer, nachts voll, am Wochenende voller, davor eine Schlange', () => {
  const s = welt(), b = s.bewohner, { ms: nacht } = s.aufUhr(1, 5), um = (h, tag) => { const { ms } = s.aufUhr(h, tag); return [b.gaeste('klub', ms), b.schlange('klub', ms)]; };
  // Wo gerade am meisten los ist, hängt von der Karte ab
  const lang = LOKALE.filter((l) => l.art === 'klub').map((l) => l.id).sort((x, y) => b.schlange(y, nacht) - b.schlange(x, nacht))[0];
  assert.deepEqual(um(12, 5), [0, 0]);
  const alle = (h, tag) => { const { ms } = s.aufUhr(h, tag); return LOKALE.filter((l) => l.art === 'klub').reduce((n, l) => n + b.gaeste(l.id, ms), 0); }, mi = [um(1, 2)[0], alle(1, 2)], sa = [...um(1, 5), alle(1, 5)];
  assert.ok(mi[1] > 40 * JE && sa[0] > 5 && sa[2] > mi[1] * 1.25, `${mi} ${sa}`);
  assert.ok(b.schlange(lang, nacht) > 5, `Schlange ${b.schlange(lang, nacht)}`);
});

test('Vor einem vollen Klub steht die ganze Nacht eine sichtbare Schlange', () => {
  for (const saat of ['probe', 'a', 'b']) {
    const s = welt({ saat }), b = s.bewohner, { ms } = s.aufUhr(0.5, 5), lang = LOKALE.filter((l) => l.art === 'klub').map((l) => l.id).sort((x, y) => b.schlange(y, ms) - b.schlange(x, ms))[0], o = KARTEN.stadt.orte[lang];
    s.aufUhr(23, 4).zu(lang).weiter(10);
    let sichtbar = 0, gerechnet = 0;
    // Drei Spielstunden am Stück: Wer nachkommt, stellt sich auch an, statt gleich durch die Tür zu gehen
    for (let t = 0; t < 6; t++) {
      s.weiter(10);
      const q = [...s.figuren.values()].filter((f) => f.nr !== undefined && f.k.ansteht !== undefined && f.k.ansteht !== null && f.k.steht && Math.hypot(f.x - o.x, f.y - o.y) < 330), soll = b.schlange(lang);
      sichtbar += q.length; gerechnet += soll;
      assert.ok(q.length >= 6 && q.length >= soll * 0.4, `${saat} ${lang} nach ${t * 10 + 20} s: ${q.length} sichtbar, ${soll} gerechnet`);
      // Nicht wie an der Schnur
      assert.ok(new Set(q.map((f) => Math.round(f.y))).size > q.length / 2);
    }
    assert.ok(sichtbar >= gerechnet * 0.65, `${saat} ${lang}: im Schnitt ${sichtbar / 6 | 0} sichtbar, ${gerechnet / 6 | 0} gerechnet`);
  }
});

test('Figuren erscheinen nur außerhalb des Bildes oder an Türen und springen nicht', () => {
  for (const [ort, h, tag] of [['klub', 23.6, 5], ['restaurant', 18.5, 3], ['versteck', 8.5, 2]]) {
    const s = welt({ stunde: h, wochentag: tag }).zu(ort), b = s.bewohner, tueren = KARTEN.stadt.tueren;
    b.anzeige({ max: 60, breite: 1240, hoehe: 700 });
    s.weiter(0.05);
    let gesehen = 0;
    const anTuer = (x, y) => tueren.some((t) => Math.hypot(t.x - x, t.y - y) < 45);
    for (let i = 0; i < 800; i++) {
      const vor = new Map([...s.figuren].map(([id, f]) => [id, [f.x, f.y]]));
      s.weiter(0.05);
      for (const [id, f] of s.figuren) {
        const v = vor.get(id);
        if (v) assert.ok(Math.hypot(v[0] - f.x, v[1] - f.y) < 25 || !b.sichtbar(f.x, f.y, 0), `${f.name} springt`);
        else assert.ok(!b.sichtbar(f.x, f.y, 0) || anTuer(f.x, f.y), `${f.name} taucht auf`);
      }
      for (const [id, [x, y]] of vor) if (!s.figuren.has(id)) assert.ok(!b.sichtbar(x, y, 0) || anTuer(x, y), 'verschwindet mitten im Bild');
      gesehen = Math.max(gesehen, b.figurenzahl);
      assert.ok(b.figurenzahl <= 60);
    }
    assert.ok(gesehen >= 35, `${gesehen} Figuren bei ${ort}`);
    assert.ok([...s.figuren.values()].filter((f) => f.nr !== undefined).every((f) => /^n9\d{8}$/.test(f.id) && f.art === 'passant' && f.plan && f.haushalt));
    s.ich.karte = 'plantage';
    s.weiter(1);
    assert.equal(b.figurenzahl, 0);
  }
});

test('Niemand läuft im Gänsemarsch: Seitenabstand auf gleichem Weg', () => {
  const s = welt({ stunde: 17, wochentag: 2 }).weiter(1), a = [...s.figuren.values()].filter((f) => f.nr !== undefined).slice(0, 14), y = new Set();
  const von = KARTEN.stadt.tueren[0], nach = KARTEN.stadt.orte.klub, spur = a.map((f) => { f.x = von.x; f.y = von.y; f.k.pfad = []; f.k.pfadZeit = 0; f.k.etappe = null; const l = []; for (let i = 0; i < 200; i++) { s.zeit += 0.05; s.wegBudget = 1; s.bewohner.laufen(f, 0.05, nach, 60); } l.push(f.x, f.y); return l; });
  for (const [x, z] of spur) y.add(`${Math.round(x / 4)},${Math.round(z / 4)}`);
  assert.ok(y.size >= 9, `${y.size} verschiedene Spuren`);
  s.bewohner.anzeige({ max: 35 });
  s.zu('klub').weiter(3);
  assert.ok(s.bewohner.figurenzahl <= 35);
});

test('Treffpunkte und Türen liegen auf freiem Boden', () => {
  for (const t of KARTEN.stadt.tueren) assert.ok(!blockiert('stadt', t.x, t.y), t.id);
});

test('Schüsse: Entfernung, Dämpfer, Klub, Furcht, ein Anruf je Vorfall', () => {
  const summe = (laut, mehr = {}, ort = 'versteck', h = 18, schuesse = 1) => {
    const r = { gehoert: 0, anrufe: 0, wach: 0, zeugen: 0 };
    for (let k = 0; k < 25; k++) {
      const s = welt({ saat: `s${k % 5}`, name: 'R'.repeat(k + 1), stunde: h, wochentag: 2 }), o = KARTEN.stadt.orte[ort];
      Object.assign(s, mehr);
      for (let i = 0; i < schuesse; i++) { const e = s.bewohner.hoeren(o.x + 60, o.y + 60, laut); r.gehoert += e.gehoert; r.wach += e.wach; r.zeugen += e.zeugen.length; if (e.anruf) r.anrufe++; }
      assert.ok(r.anrufe <= k + 1, 'höchstens ein Anruf je Vorfall');
    }
    return r;
  };
  const leise = summe(0.2), pistole = summe(1), mp = summe(2), viele = summe(1, {}, 'versteck', 18, 10), furcht = summe(1, { kreise: { leumund: { furcht: 95 } }, konto: { ansehen: 90 } }, 'versteck', 18, 10);
  assert.ok(leise.gehoert < pistole.gehoert && pistole.gehoert < mp.gehoert, `${leise.gehoert} ${pistole.gehoert} ${mp.gehoert}`);
  assert.ok(viele.anrufe > furcht.anrufe, `${viele.anrufe} ${furcht.anrufe}`);
  assert.equal(summe(0).gehoert, 0);
  const s = welt({ stunde: 3, wochentag: 2 }), o = KARTEN.stadt.tueren.find((t) => t.wohnungen > 20), dunkel = s.bewohner.fenster.get(o.id);
  assert.ok(s.bewohner.hoeren(o.x + 30, o.y + 30, 2).wach > 0, 'nachts werden Leute wach');
  assert.ok(s.bewohner.fenster.get(o.id) > dunkel, 'Licht geht an');
  assert.deepEqual(s.bewohner.hoeren(NaN, 0, 1).zeugen, []);
});

test('Schüsse in der großen Stadt: Anrufe je Gegend, höchstens 12 Zeugen, unter 2 ms', () => {
  const { orte, tueren, viertel } = KARTEN.stadt, haeuser = (v) => tueren.filter((t) => t.viertel === v && t.wohnungen), ort = (...n) => n.map((id) => orte[id]), dauer = [];
  const quote = (wo, stunde, schuesse = 0, laut = 1, mehr = {}) => {
    const N = 60;
    let n = 0;
    for (let k = 0; k < N; k++) {
      const s = welt({ saat: `q${k % 30}`, stunde }), o = wo[k % wo.length], zahl = schuesse || 3 + (k % 3);
      Object.assign(s, { zufall: zufall(k * 77 + 5), gebiete: new Map(viertel.map((v) => [v.id, { besitzer: v.rivale }])) }, mehr);
      Object.assign(s.ich, { x: o.x + 30, y: o.y + 60 });
      s.weiter(0.5);
      let zeugen = 0, anrufe = 0;
      for (let i = 0; i < zahl; i++) {
        const t0 = performance.now(), r = s.bewohner.hoeren(s.ich.x, s.ich.y, laut);
        dauer.push(performance.now() - t0);
        zeugen += r.zeugen.length;
        if (r.anruf) { anrufe++; const nach = i * 1.2 + r.anruf.in; assert.ok(nach >= 4 && nach <= 12, `Anruf nach ${nach} s`); assert.ok(s.bewohner.nummer(r.anruf.wer) >= 0); }
        s.weiter(1.2, 0.1);
      }
      assert.ok(zeugen <= 12 && anrufe <= 1);
      n += anrufe;
    }
    return n / N;
  };
  const mitte = ort('rathaus', 'boerse', 'waffen'), zwischen = (name, x, von, bis) => assert.ok(x >= von && x <= bis, `${name}: ${Math.round(x * 100)} %`);
  const tag = quote(mitte, 12);
  zwischen('Innenstadt am Tag', tag, 0.9, 1);
  zwischen('Siedlung bei Nacht', quote(haeuser('siedlung'), 22.5), 0.65, 0.9);
  zwischen('Altstadt bei Nacht', quote(haeuser('altstadt'), 22.5), 0.65, 0.9);
  zwischen('Armes Bandenviertel', (quote(haeuser('barrio'), 14) + quote(haeuser('torres'), 23)) / 2, 0.3, 0.55);
  zwischen('Wald, Sumpf und Klippen', quote(ort('wald', 'sumpf', 'klippen'), 14), 0, 0.1);
  zwischen('Ein einzelner Schuss', quote(mitte, 12, 1), 0.3, tag - 0.15);
  zwischen('Schalldämpfer', quote(mitte, 12, 0, 0.2), 0, 0.35);
  zwischen('Wer gefürchtet ist', quote(mitte, 12, 0, 1, { kreise: { leumund: { furcht: 95 } }, konto: { ansehen: 90 } }), 0.1, 0.7);
  dauer.sort((a, b) => a - b);
  assert.ok(dauer[Math.floor(dauer.length * 0.95)] < 2, `${dauer[Math.floor(dauer.length * 0.95)].toFixed(2)} ms je Schuss`);
});

test('Nach Schüssen reagieren alle Sichtbaren, die Straße ist eine Minute leer und füllt sich dann wieder', () => {
  const s = welt({ stunde: 12, wochentag: 2 }).zu('waffen').weiter(3), b = s.bewohner, { x, y } = s.ich, im = (r) => [...s.figuren.values()].filter((f) => f.art === 'passant' && Math.hypot(f.x - x, f.y - y) < r);
  // Auch eine Figur, die kein Bewohner ist, erschrickt
  s.figuren.set('n1', { id: 'n1', art: 'passant', karte: 'stadt', x: x + 200, y, animation: 'gehen', besitzer: null, werte: {}, k: { pfad: [], ziel: { x, y } } });
  const nahe = im(700), vorher = im(500).length, r = b.hoeren(x, y, 1);
  assert.ok(nahe.length > 10 && r.panik === nahe.length, `${r.panik} von ${nahe.length}`);
  assert.ok(nahe.every((f) => f.k.angstBis > s.zeit + 40));
  const art = (n) => nahe.filter((f) => f.k.panik === n).length;
  assert.ok(art('rennt') > nahe.length / 2 && art('rennt') < nahe.length, 'die meisten rennen, nicht alle');
  s.figuren.delete('n1');
  for (let i = 0; i < 3; i++) { s.weiter(1.2); b.hoeren(x, y, 1); }
  s.weiter(12);
  assert.ok(im(500).length <= vorher * 0.2, `${im(500).length} von ${vorher} noch da`);
  s.weiter(25);
  assert.ok(im(500).length <= vorher * 0.2, `${im(500).length} zu früh zurück`);
  s.weiter(60);
  assert.ok(im(500).length > vorher * 0.25, `${im(500).length} von ${vorher} wieder da`);
});

test('Über die Straße: kurz oder am Zebrastreifen, am Bordstein warten, nicht durch Autos', () => {
  const { tueren, linien } = KARTEN.stadt, w = zufall(4), laengen = [];
  assert.ok(ZEBRA.length > 100);
  for (let n = 0; n < 500;) {
    const a = tueren[Math.floor(w() * tueren.length)], b = tueren[Math.floor(w() * tueren.length)], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d < 150 || d > 900) continue;
    n++;
    let v = a, l = 0;
    for (const p of querungen(a, weg('stadt', a, b))) {
      const m = Math.ceil(Math.hypot(p.x - v.x, p.y - v.y) / 6) || 1;
      for (let i = 0; i < m; i++) if (aufStrasse({ x: v.x + ((p.x - v.x) * i) / m, y: v.y + ((p.y - v.y) * i) / m })) l += Math.hypot(p.x - v.x, p.y - v.y) / m; else if (l) { laengen.push(l); l = 0; }
      v = p;
    }
  }
  laengen.sort((a, b) => a - b);
  assert.ok(laengen[Math.floor(laengen.length * 0.8)] < 175, `80 % der Querungen unter ${Math.round(laengen[Math.floor(laengen.length * 0.8)])} px`);

  // Ein Zebrastreifen, ein Wagen: warten, dann hinüber
  const s = welt({ stunde: 12, wochentag: 2 }), b = s.bewohner, z = ZEBRA.find((q) => linien.some((l) => l.strasse === 'haupt' && l.punkte.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < 5))), l = Math.hypot(z.b.x - z.a.x, z.b.y - z.a.y), ux = (z.b.x - z.a.x) / l, uy = (z.b.y - z.a.y) / l;
  const wagen = { art: 'personenwagen', x: z.x - uy * 400, y: z.y + ux * 400, hx: uy, hy: -ux, tempo: 200 }, f = { id: 'n1', art: 'passant', karte: 'stadt', x: z.a.x - ux * 2, y: z.a.y - uy * 2, animation: 'stehen', werte: {}, k: neuerKopf(s) };
  const lauf = (sek, ziel) => { let quert = false, da = false, naechste = Infinity; for (let t = 0; t < sek && !da; t += 0.05) { s.zeit += 0.05; s.wegBudget = 1; wagen.x += wagen.hx * wagen.tempo * 0.05; wagen.y += wagen.hy * wagen.tempo * 0.05; b.verkehr.auffrischen(s); da = b.laufen(f, 0.05, ziel, 66); quert ||= f.k.quert; naechste = Math.min(naechste, Math.hypot(wagen.x - f.x, wagen.y - f.y)); assert.ok(!b.verkehr.auto(f.x, f.y), 'im Auto'); } return { quert, da, naechste }; };
  s.logistik = { fahrzeuge: new Map([['f1', wagen]]) };
  lauf(1.5, z.b);
  assert.ok(!aufStrasse(f) && f.k.quert === true, 'wartet am Bordstein und will hinüber');
  const r = lauf(20, z.b);
  assert.ok(r.da && r.naechste > 25, `kommt hinüber, Wagen ${Math.round(r.naechste)} px entfernt`);
  // Hält er, geht man gleich los und um ihn herum
  Object.assign(wagen, { x: z.x, y: z.y, tempo: 0 });
  assert.ok(lauf(12, { ...z.a }).da, 'um das stehende Auto herum');
  // In Panik wird nicht gewartet
  Object.assign(wagen, { x: z.x - uy * 700, y: z.y + ux * 700, tempo: 200 });
  f.k.panikBis = s.zeit + 9; f.k.pfad.length = 0;
  lauf(1, z.b);
  assert.ok(aufStrasse(f), 'rennt sofort los');
});

test('Angesprochene bleiben stehen und gehen dann weiter, Gesten bleiben erhalten', () => {
  const s = welt({ stunde: 12, wochentag: 2 }).weiter(3), da = () => [...s.figuren.values()].filter((f) => f.nr !== undefined && !f.drinnen && !f.verletzt), alle = da().filter((f) => f.animation === 'gehen' && !aufStrasse(f)).slice(0, 8);
  assert.ok(alle.length > 3);
  const orte = alle.map((f) => { f.k.gespraechBis = s.zeit + 20; return { x: f.x, y: f.y }; });
  let nickt = 0;
  for (let i = 0; i < 18; i++) { s.weiter(1); if (alle.some((f) => f.k.geste?.art === 'ja' && f.k.geste.bis > s.zeit)) nickt++; }
  alle.forEach((f, i) => { assert.ok(s.figuren.get(f.id) === f, 'bleibt in der Stadt'); assert.ok(Math.hypot(f.x - orte[i].x, f.y - orte[i].y) < 1 && f.animation === 'stehen'); });
  assert.ok(nickt > 0, 'eine kleine Geste zwischendurch');
  const nein = alle[0], geste = { art: 'nein', bis: s.zeit + 2 };
  for (const f of alle) f.k.gespraechBis = 0;
  nein.k.geste = geste;
  s.weiter(1.5);
  assert.equal(nein.k.geste, geste); assert.equal(nein.animation, 'stehen');
  s.weiter(25);
  assert.ok(alle.every((f, i) => s.figuren.get(f.id) !== f || Math.hypot(f.x - orte[i].x, f.y - orte[i].y) > 20), 'danach geht es weiter');
  // Ein Schuss geht vor
  const g = da().find((f) => Math.hypot(f.x - s.ich.x, f.y - s.ich.y) < 600);
  g.k.gespraechBis = s.zeit + 30;
  s.bewohner.hoeren(s.ich.x, s.ich.y, 1);
  const vor = { x: g.x, y: g.y };
  s.weiter(9);
  assert.ok(Math.hypot(g.x - vor.x, g.y - vor.y) > 100, 'in Panik hört das Gespräch auf');
});

test('Anheuern: im ganzen Raum weg, bei Streit gewinnt der Schnellere, später zieht jemand Neues ein', () => {
  const a = welt({ name: 'Anna' }), b = welt({ name: 'Bert' }), i = 77;
  const fa = eigen(a, a.bewohner, i);
  assert.equal(a.bewohner.eingestellt(fa, 100), true);
  assert.equal(fa.nr, undefined);
  b.ms += 2000; b.zeit += 2;
  const fb = eigen(b, b.bewohner, i);
  b.konto.geld = 0;
  assert.equal(b.bewohner.eingestellt(fb, 120), true);
  tauschen(a, b);
  assert.equal(b.figuren.has(fb.id), false, 'Bert war später');
  assert.equal(b.konto.geld, 120);
  assert.match(b.texte.at(-1), /Anna/);
  b.weiter(4, 0.5); a.ms = b.ms;
  tauschen(b, a);
  assert.equal(a.figuren.has(fa.id), true);
  assert.equal(a.bewohner.vergeben(fa.id), 'ich');
  assert.equal(b.bewohner.vergeben(fa.id), 'Anna');
  assert.equal(b.bewohner.person(i).zustand, 'weg');
  assert.equal(b.bewohner.eingestellt({ id: fa.id }, 5), false);
  for (const s of [a, b]) { s.listen.eigene = []; s.ms += 3 * TAGLAENGE * 1000 + 5000; s.weiter(2); }
  assert.notEqual(a.bewohner.person(i).id, fa.id);
  assert.deepEqual(ohne(a.bewohner.person(i)), ohne(b.bewohner.person(i)));
  assert.equal(a.bewohner.vergeben(fa.id), '');
});

test('Wer aus der Nähe angeheuert wird, bleibt dieselbe Figur und geht nicht nach Hause', () => {
  const s = welt({ stunde: 17, wochentag: 2 }).weiter(1), alle = [...s.figuren.values()].filter((f) => f.nr !== undefined).slice(0, 12);
  assert.equal(alle.length, 12);
  for (const f of alle) { f.besitzer = 'ich'; f.art = 'dealer'; assert.ok(s.bewohner.eingestellt(f, 50)); s.listen.eigene.push(f); }
  s.weiter(60);
  for (const f of alle) assert.equal(s.figuren.get(f.id), f, f.name);
});

test('Verletzte kommen ins Krankenhaus und zurück, der Haushalt merkt es sich', () => {
  const s = welt({ stunde: 12, wochentag: 2 }).zu('versteck').weiter(1), b = s.bewohner, f = [...s.figuren.values()].find((x) => x.nr !== undefined);
  Object.assign(f, { verletzt: true, boese: true }); f.k.abholung = s.zeit + 1;
  s.weiter(2);
  assert.equal(b.person(f.id).zustand, 'weg');
  assert.ok(b.groll.has(f.haushalt));
  s.ms += TAGLAENGE * 1000; s.weiter(2);
  assert.notEqual(b.person(f.id).zustand, 'weg');
});

test('Große Stadt: so viele Leute wie Wohnungen, jedes Haus bewohnt, jedes Viertel belebt', () => {
  const { tueren, viertel } = KARTEN.stadt, s = welt(), b = s.bewohner, wohnungen = tueren.reduce((n, t) => n + t.wohnungen, 0);
  assert.ok(ANZAHL === 2500 || Math.abs(ANZAHL - wohnungen * 2.5) <= 50, `${ANZAHL} Leute, ${wohnungen} Wohnungen`);
  const heime = new Map();
  let weit = 0, arbeit = 0;
  for (let i = 0; i < ANZAHL; i++) { const p = b.person(i); heime.set(p.heim.tuer, (heime.get(p.heim.tuer) ?? 0) + 1); if (p.arbeit) { arbeit++; if (Math.hypot(p.heim.x - p.arbeit.x, p.heim.y - p.arbeit.y) > 3500) weit++; } }
  const blocks = tueren.filter((t) => t.wohnungen >= 8 && !LOKALE.some((l) => Math.hypot(l.x - t.x, l.y - t.y) < 70));
  for (const t of blocks) assert.ok(heime.get(t.id) > 0, t.id);
  assert.ok(weit < arbeit * 0.3, `${weit} von ${arbeit} arbeiten weit weg`);
  for (const v of viertel) if (v.id !== 'umland') assert.ok(Math.max(...[9, 13, 18, 22].map((h) => b.anzahl(v.id, s.aufUhr(h, 2).ms))) >= 10, v.id);
  assert.equal(b.nummer(b.id(ANZAHL - 1)), ANZAHL - 1);
  assert.equal(b.nummer(`n9${String(ANZAHL).padStart(8, '0')}`), -1);
});

const lokal = (s, id, mehr = {}) => Object.assign(s.bewohner.wirte.lokale.get(id), mehr);

test('Lokale: Format des Bauplans, Rückfall auf die einzelnen Orte, Unsinn fällt weg', () => {
  const { orte, viertel, tueren } = KARTEN.stadt, alt = stadtlokale({ orte, viertel, tueren });
  assert.deepEqual(alt.map((l) => l.id).sort(), ['bar', 'diner', 'klub', 'restaurant']);
  const { x, y } = orte.klub, neu = stadtlokale({ orte, viertel, tueren: [], lokale: [{ id: 'klub', art: 'klub', name: 'A', viertel: 'strand', x, y, klasse: 'nobel' }, { id: 'klub', art: 'klub', x, y }, { id: 'x', art: 'kiosk', x, y }, null, { id: 'bar', art: 'bar', x: 'a', y }, { id: 'klub_2', art: 'klub', name: 'B', x, y, klasse: 'irgendwie' }] });
  assert.deepEqual(neu.map((l) => [l.id, l.klasse]), [['klub', 'nobel'], ['klub_2', 'mittel']]);
  const s = welt();
  assert.equal(s.bewohner.wirte.lokale.size, LOKALE.length);
  for (const l of LOKALE) { const z = s.bewohner.zustand(l.id); assert.ok(z.satz.length > 10 && z.wirt.name && gueltigesAussehen(z.wirt.aussehen), z.satz); }
});

test('Gäste verteilen sich: jedes Lokal hat welche, bei Razzia weicht man aus', () => {
  const s = welt(), b = s.bewohner, meiste = Object.fromEntries(LOKALE.map((l) => [l.id, 0]));
  for (const tag of [4, 5]) for (let h = 11; h < 28; h++) { const { ms } = s.aufUhr(h % 24 + 0.5, tag); for (const l of LOKALE) meiste[l.id] = Math.max(meiste[l.id], b.gaeste(l.id, ms)); }
  for (const l of LOKALE) if (l.art !== 'diner') assert.ok(meiste[l.id] >= 3, `${l.id}: ${meiste[l.id]}`);
  const klubs = LOKALE.filter((l) => l.art === 'klub');
  if (klubs.length < 2) return;
  s.aufUhr(1, 5); s.weiter(2);
  const summe = () => klubs.reduce((n, l) => n + b.gaeste(l.id), 0), [voll] = klubs.map((l) => l.id).sort((x, y) => b.gaeste(y) - b.gaeste(x)), vorher = summe(), hier = b.gaeste(voll);
  lokal(s, voll, { zu: s.ms / 1000 + 300 });
  s.weiter(1.5);
  assert.equal(b.gaeste(voll), 0);
  assert.ok(summe() > vorher - hier * 0.9, `${vorher} -> ${summe()}`);
});

test('Wirte: Der erste holt selbst ab, Verkauf nur bei Gästen, wer nicht liefert, verliert ihn', () => {
  const s = welt({ stunde: 13, wochentag: 4 }).zu('klub'), b = s.bewohner, l = lokal(s, 'klub', { wer: null, klasse: 'mittel' }), menge = Math.min(15, l.ort.tag);
  s.konto.lagerWare = 200;
  assert.equal(b.befehl('beliefern', { ort: 'klub', menge, preis: 500, taeglich: true }).ok, false, 'zu teuer');
  const preis = b.wirte.hoechstpreis(l), r = b.befehl('beliefern', { ort: 'klub', menge, preis, taeglich: true });
  assert.ok(r.ok && l.vertrag.holt, r.text);
  assert.ok(!b.moeglich('klub').some((e) => /undefined|NaN/.test(e.text)));
  // Der zweite holt nicht
  s.zu('bar'); const zwei = lokal(s, 'bar', { wer: null, klasse: 'mittel' });
  assert.ok(b.befehl('beliefern', { ort: 'bar', menge: zwei.ort.tag, taeglich: true }).ok);
  assert.equal(zwei.vertrag.holt, false);
  s.ich.karte = 'plantage';
  s.weiter(TAGLAENGE * 0.3, 0.5);
  assert.equal(s.konto.lagerWare, 200 - menge, 'abends abgeholt');
  assert.equal(l.heute, 0, 'vor dem Öffnen wird nichts verkauft');
  s.weiter(TAGLAENGE * 2.2, 0.5);
  assert.ok(s.konto.lagerGeld > 4 * preis, `${s.konto.lagerGeld} $`);
  assert.equal(zwei.offen, 0);
  s.weiter(TAGLAENGE * 6, 0.5);
  assert.equal(zwei.vertrag, null);
  assert.ok(s.texte.some((t) => /umsonst/.test(t)));
  assert.equal(b.befehl('beliefern', { ort: '__proto__' }).ok, false);
});

test('Leute und Laster liefern: Ware hin, Geld zurück, in ihren eigenen Taschen', () => {
  const s = welt({ stunde: 13, wochentag: 4 }).zu('bar'), b = s.bewohner, l = lokal(s, 'bar', { wer: null, klasse: 'mittel' });
  assert.ok(b.befehl('beliefern', { ort: 'bar', menge: l.ort.tag, taeglich: true }).ok);
  l.vertrag.holt = false; l.offen = 120.5;
  // So macht es alsFigur im Imperium
  const { ich } = s, eigenes = { ...s.konto }, f = { id: 'n5', karte: 'stadt', x: KARTEN.stadt.orte.bar.x, y: KARTEN.stadt.orte.bar.y, geld: 3, ware: 50, werte: { kampf: 2 } };
  s.zu('kirche'); s.ich = f; s.konto.geld = f.geld; s.konto.ware = f.ware;
  const n = b.wirte.bedarf('bar'), r = b.befehl('beliefern', { ort: 'bar', menge: n });
  assert.ok(r.ok, r.text);
  assert.equal(r.menge, n);
  assert.deepEqual([s.konto.geld, s.konto.ware], [123, 50 - n]);
  s.ich = ich; Object.assign(s.konto, eigenes);
  assert.equal(b.befehl('beliefern', { ort: 'bar' }).ok, false, 'der Spieler selbst ist nicht dort');
  l.offen = 40;
  const w = b.wirte.anliefern('bar', 500);
  assert.equal(w.geld, 40);
  assert.ok(l.bestand <= l.ort.platz && w.menge > 0);
  assert.deepEqual(b.wirte.anliefern('klub', 5), { menge: 0, geld: 0 }, 'ohne Absprache nichts');
});

test('Drei Waren: jedes Lokal will seine Sorte, alte Absprachen bleiben bei Schnee', () => {
  const eine = welt().bewohner.wirte;
  assert.ok(LOKALE.every((l) => eine.wunsch(l.id) === 'schnee'), 'ohne drei Waren immer Schnee');
  const s = welt({ stunde: 13, wochentag: 4 });
  s.dreiWaren = true;
  const b = s.bewohner = new Bewohner(s), w = b.wirte, wunsch = LOKALE.map((l) => w.wunsch(l.id));
  assert.equal(new Set(wunsch).size, 3);
  assert.ok(LOKALE.every((l) => l.klasse !== 'nobel' || w.wunsch(l.id) === 'schnee'));
  assert.deepEqual(new Bewohner(s).wirte.lokale.size && LOKALE.map((l) => new Bewohner(s).wirte.wunsch(l.id)).slice(0, 5), wunsch.slice(0, 5), 'überall gleich');
  const l = [...w.lokale.values()].find((x) => x.sorte === 'gras' && x.will);
  Object.assign(l, { wer: 'ich', vertrag: { menge: 3, preis: 10, holt: false, tag: b.uhr.tag } });
  assert.deepEqual(w.anliefern(l.id, 9, { schnee: 7, gras: 2, lsd: 0 }), { menge: 2, geld: 0, mix: { gras: 2 } });
  assert.equal(w.anliefern(l.id, 9, { schnee: 9 }).menge, 0);
  s.zu(l.id); s.nahe = () => true;
  Object.assign(s.konto, { ware: 5, sorten: undefined });
  assert.match(b.befehl('beliefern', { ort: l.id, menge: 1 }).text, /Gras/);
  Object.assign(s.konto, { ware: 5, sorten: { gras: 1 } });
  assert.equal(b.befehl('beliefern', { ort: l.id, menge: 3 }).menge, 1);
  assert.equal(s.konto.ware, 4);
  const stand = JSON.parse(JSON.stringify(b.stand()));
  assert.equal(new Bewohner(s, stand).wirte.wunsch(l.id), 'gras');
  JSON.stringify(stand, (k, v) => { if (k === l.id) v.length = 21; return v; });
  assert.equal(new Bewohner(s, stand).wirte.wunsch(l.id), 'schnee', 'Absprache aus einem alten Spielstand');
  assert.ok(b.befehl('wirtKuendigen', { ort: l.id }).ok);
  assert.equal(s.konto.lagerSorten.gras, 3);
});

test('Wer stirbt, bleibt weg: für alle, nach dem Laden, auch wenn er schon am Boden lag', () => {
  const s = welt({ stunde: 12, wochentag: 2 }).weiter(3), b = s.bewohner, f = [...s.figuren.values()].find((q) => q.nr !== undefined && b.angehoerige(q.id).length);
  const familie = b.angehoerige(f.id), { haushalt } = b.person(f.id);
  assert.ok(familie.length <= 4 && familie.every((x) => x.id !== f.id && x.name && b.person(x.id).haushalt === haushalt));
  Object.assign(f, { verletzt: true }); f.k.abholung = 0;
  assert.equal(b.tot(f.id), true);
  assert.equal(s.figuren.has(f.id), false);
  s.weiter(5);
  assert.equal(b.vergeben(f.id), '');
  assert.deepEqual(b.angehoerige(f.id), familie);
  assert.equal(b.tot(familie[0].id), true);
  assert.ok(!b.angehoerige(f.id).some((x) => x.id === familie[0].id));
  const neu = new Bewohner(s, JSON.parse(JSON.stringify(b.stand())));
  assert.equal(neu.vergeben(f.id), '', 'nach dem Laden');
  s.ms += 1.5 * TAGLAENGE * 1000; s.weiter(3);
  assert.equal(b.vergeben(f.id), '', 'nicht nach einem Tag wieder da wie Verletzte');
  s.ms += 2 * TAGLAENGE * 1000; s.weiter(3);
  assert.equal(b.tot(f.id), false, 'dort wohnt jetzt jemand anderes');
  assert.notEqual(b.person(f.nr).id, f.id);
  for (const id of ['n5', '', null, undefined, 3, {}]) { assert.equal(b.tot(id), false); assert.deepEqual(b.angehoerige(id), []); }
});

test('Publikum: nobel will Güte und Ruhe, einfach will es billig, Imbisse kaufen kaum', () => {
  const s = welt({ stunde: 13, wochentag: 2 }).zu('klub'), b = s.bewohner, l = lokal(s, 'klub', { klasse: 'nobel', wer: null }), teuer = b.wirte.ladenpreis(l);
  s.markt = { qualitaet: 1 };
  assert.match(b.befehl('beliefern', { ort: 'klub', taeglich: true }).text, /bessere Ware/);
  s.markt = { qualitaet: 3 }; s.konto.fahndung = 80;
  assert.match(b.befehl('beliefern', { ort: 'klub', taeglich: true }).text, /Wache/);
  s.konto.fahndung = 0;
  assert.ok(b.befehl('beliefern', { ort: 'klub', taeglich: true }).ok);
  assert.equal(l.vertrag.holt, false, 'nobel holt nicht selbst');
  l.klasse = 'einfach';
  assert.ok(b.wirte.ladenpreis(l) < teuer);
  lokal(s, 'diner', { will: false });
  assert.equal(b.moeglich('diner').length, 0);
});

test('Druck: schnell, aber mit Folgen', () => {
  let ja = 0;
  for (let k = 0; k < 20; k++) {
    const s = welt({ name: 'R'.repeat(k + 1), stunde: 13, wochentag: 2 }).zu('klub'), l = lokal(s, 'klub', { wer: 'krone', nutzen: 60, bez: 20 });
    Object.assign(s.ich, { werte: { kampf: 3 }, waffe: 'pistole' });
    const vor = s.hitze.get(l.viertel), r = s.bewohner.befehl('wirtDruck', { ort: 'klub' });
    assert.ok(r.ok && l.bez < 20 && s.hitze.get(l.viertel) > vor && s.wut.get('krone') > 0);
    if (r.gewirkt) { ja++; assert.equal(l.druck, 25); }
    assert.equal(s.bewohner.befehl('wirtDruck', { ort: 'klub' }).ok, false, 'nicht gleich noch einmal');
  }
  assert.ok(ja > 2 && ja < 20, `${ja} von 20`);
});

test('Freunde und Rivalen: Je Lokal gilt ein Hauptlieferant, das bessere Angebot gewinnt', () => {
  const a = welt({ name: 'Anna', stunde: 13, wochentag: 0 }).zu('klub'), b = welt({ name: 'Bert', ms: a.ms }).zu('klub'), la = lokal(a, 'klub', { wer: null, klasse: 'mittel' }), lb = lokal(b, 'klub', { wer: null, klasse: 'mittel' });
  const menge = la.ort.tag, hoch = a.bewohner.wirte.hoechstpreis(la);
  assert.ok(a.bewohner.befehl('beliefern', { ort: 'klub', menge, preis: hoch, taeglich: true }).ok);
  tauschen(a, b);
  assert.equal(lb.wer, 'Anna');
  assert.equal(b.bewohner.befehl('beliefern', { ort: 'klub', menge, preis: hoch, taeglich: true }).ok, false, 'gleich gut reicht nicht');
  assert.ok(b.bewohner.befehl('beliefern', { ort: 'klub', menge, preis: Math.round(hoch * 0.7), taeglich: true }).ok);
  tauschen(b, a);
  assert.equal(la.wer, 'Bert');
  assert.equal(la.vertrag, null);
  assert.match(a.texte.at(-1), /Bert/);
  // Ein schlechteres Gebot prallt ab und wird richtiggestellt
  b.bewohner.gebietRein('wirt:klub', { w: 'Anna', n: 1, t: b.ms / 1000, z: 0 });
  assert.equal(lb.wer, 'ich');
  assert.ok(b.bewohner.gebietRaus().some((e) => e.id === 'wirt:klub' && e.wert.w === 'Bert'));
});

test('Geschäft im Ganzen: alle Lokale bringen gutes, aber begrenztes Geld; zu viel bringt Razzien', () => {
  const woche = (mal) => {
    const r = { geld: 0, ware: 0, razzien: 0 };
    for (let k = 0; k < 2; k++) {
      const s = welt({ saat: `e${k}`, stunde: 13, wochentag: 0 }), w = s.bewohner.wirte;
      s.ich.karte = 'plantage';
      for (const l of w.lokale.values()) if (l.will) Object.assign(l, { wer: 'ich', seit: 1, vertrag: { menge: Math.min(l.ort.platz, l.ort.tag * mal), preis: w.hoechstpreis(l), holt: false, tag: 0 } });
      for (let t = 0; t < 7; t++) { for (const l of w.lokale.values()) if (l.vertrag) { const e = w.anliefern(l.id, w.bedarf(l.id)); r.geld += e.geld / 14; r.ware += e.menge / 14; } s.weiter(TAGLAENGE, 0.5); }
      r.razzien += s.texte.filter((x) => /Razzia/.test(x)).length / 2;
    }
    return r;
  };
  const normal = woche(1), viel = woche(3);
  assert.ok(normal.geld > 1000 * JE && normal.geld < 15000 * JE, `${normal.geld | 0} $ am Tag, ${normal.ware | 0} Pakete`);
  assert.ok(viel.razzien > normal.razzien + 1, `${normal.razzien} ${viel.razzien}`);
  assert.ok(viel.geld < normal.geld * 1.8, `${normal.geld | 0} ${viel.geld | 0}`);
});

test('Mannschaften: gründen, verkaufen, Lohn, Gesichter, Auflösen', () => {
  const s = welt({ stunde: 9, wochentag: 1 }), m = s.bewohner.mannschaften, f = eigen(s, s.bewohner, 5);
  f.id = 'n12'; f.werte = { loyalitaet: 5, verkauf: 5 }; f.erfahrung = 200; s.figuren.set('n12', f);
  s.konto.lagerWare = 500;
  const r = s.bewohner.befehl('mannschaftGruenden', { figur: 'n12', art: 'verkauf', ort: 'siedlung' });
  assert.ok(r.ok, r.text);
  assert.equal(s.konto.geld, 1e5 - r.preis);
  assert.ok(s.bewohner.befehl('mannschaftQuelle', { figur: 'n12', ort: 'versteck' }).ok);
  for (let i = 0; i < 30; i++) s.bewohner.befehl('mannschaftPlus', { figur: 'n12' });
  assert.equal(m.personen, 5, 'mehr als fünf führt niemand');
  const p = s.bewohner.treffIn('siedlung', `${s.saat}|${s.name}|${r.mannschaft}`);
  s.ich.x = p.x; s.ich.y = p.y;
  s.weiter(3);
  const da = () => [...s.figuren.values()].filter((x) => x.mannschaft);
  assert.equal(da().length, 5, 'alle sichtbar');
  const wer = () => da().map((x) => x.id + x.aussehen + x.name).sort();
  const vorher = wer();
  s.weiter(100);
  assert.deepEqual(wer(), vorher, 'dieselben Leute bleiben');
  s.ich.karte = 'plantage';
  s.weiter(TAGLAENGE, 0.5);
  assert.ok(s.konto.lagerGeld > 60, `${s.konto.lagerGeld} $`);
  assert.ok(s.texte.some((t) => /Lohn ausgezahlt/.test(t)));
  // Ohne Lohn laufen sie davon
  s.konto.lagerWare = 0;
  for (let t = 0; t < 8; t++) { s.konto.geld = s.konto.lagerGeld = 0; s.weiter(TAGLAENGE, 0.5); }
  assert.ok(m.personen < 4, `${m.personen} übrig`);
});

test('Mannschaften: Wachen schützen, sechzehn volle Gruppen kosten fast nichts', () => {
  const s = welt({ stunde: 12, wochentag: 1 });
  s.konto.lagerWare = 1e6; s.konto.geld = 1e7;
  for (let i = 0; i < 16; i++) { s.figuren.set(`n${i + 1}`, { id: `n${i + 1}`, name: 'V', art: 'laeufer', besitzer: 'ich', leben: 100, animation: 'stehen', karte: 'stadt', x: 0, y: 0, erfahrung: 200, werte: { loyalitaet: 5, verkauf: 5, kampf: 5 } }); const r = s.bewohner.befehl('mannschaftGruenden', { figur: `n${i + 1}`, art: i ? 'verkauf' : 'wache', ort: i % 2 ? 'markt' : 'hafen' }); assert.ok(r.ok, r.text); s.bewohner.befehl('mannschaftWerben', { mannschaft: r.mannschaft, menge: 24 }); if (i) s.bewohner.befehl('mannschaftQuelle', { mannschaft: r.mannschaft, ort: 'versteck' }); }
  assert.equal(s.bewohner.mannschaften.personen, 80);
  assert.ok(s.bewohner.mannschaften.schutz('hafen') > 0.5);
  s.ich.karte = 'plantage';
  const t0 = rechenzeit();
  s.weiter(120, 1 / 60);
  assert.ok((rechenzeit() - t0) / 7200 < 0.15);
  assert.ok(JSON.stringify(s.bewohner.stand()).length <= 6000);
});

test('Speichern und Laden, volle Stände bleiben unter 6000 Zeichen', () => {
  const s = welt({ stunde: 13, wochentag: 2 }), b = s.bewohner;
  for (let i = 0; i < 40; i++) b.groll.add(`h${i}`);
  for (let i = 0; i < ANZAHL - 10; i++) b.eingestellt({ id: b.person(i).id });
  s.weiter(2);
  const stand = JSON.parse(JSON.stringify(b.stand()));
  assert.ok(JSON.stringify(stand).length <= 6000, `${JSON.stringify(stand).length}`);
  const teil = welt({ stunde: 13, wochentag: 2 });
  for (let i = 0; i < 30; i++) teil.bewohner.eingestellt({ id: teil.bewohner.person(i * 7).id });
  for (const l of teil.bewohner.wirte.lokale.values()) Object.assign(l, { wer: 'ich', seit: 1000, bestand: 7, offen: 1234, preis: 55, auffaellig: 12, gestern: 33, vertrag: { menge: 12, preis: 55, holt: false, tag: 3750123 } });
  const eins = JSON.parse(JSON.stringify(teil.bewohner.stand())), neu = welt({ ms: teil.ms, stand: eins });
  assert.deepEqual(JSON.parse(JSON.stringify(neu.bewohner.stand())), eins);
  assert.equal(neu.bewohner.person(7).zustand, 'weg');
  // Der gemeinsame Eintrag passt durch das Netz
  let n = 0;
  for (const { wert } of b.gebietRaus()) { n++; assert.ok(JSON.stringify(wert).length < 3800); }
  assert.ok(n > 0);
});

test('Kaputte Stände und fremde Nachrichten', () => {
  const muell = [null, 5, 'x', [], {}, { leute: 5 }, { leute: { n: [{}], e: 'zzzzzzzzzzzz'.repeat(50), g: '*' + '!'.repeat(5000) } }, { leute: { v: 2, n: [{}, 'x'], e: 'zzZZe1zzzzzz'.repeat(50), g: '+' + 'zZ!'.repeat(5000) } }, { v: 2, n: 'x', e: '0a00e0000001!', g: 'zzzz0a' }, { groll: {}, wirte: [], mannschaften: {} }, { wirte: { l: { klub: ['ich', 'viel', NaN, 1e99, {}, 1e9, -5, 'x', 1e9, null], bar: [{}], __proto__: [1] } } }, { wirte: { l: [] } },
    { mannschaften: [null, [], ['__proto__', 'hafen', 'n1', 5], ['verkauf', 'nirgends', 'n1', 5], ['verkauf', 'hafen', 'n1', 1e9, NaN, -5, 'x', {}, []], ['verkauf', 'hafen', 'n1', 5]] }];
  for (const stand of muell) {
    const s = welt({ stand });
    for (const wert of muell) for (const id of ['leute', 'wirt:klub', 'wirt:__proto__', 'wirt:']) s.bewohner.gebietRein(id, wert);
    for (const d of muell) for (const typ of ['beliefern', 'wirtKasse', 'wirtKuendigen', 'wirtDruck', 'mannschaftGruenden', 'mannschaftWerben', 'mannschaftVerlegen', 'mannschaftAufloesen', 'unsinn']) s.bewohner.befehl(typ, d);
    for (const id of [undefined, null, 'ich', 'klub', 'n900000001', '__proto__', {}]) { s.bewohner.moeglich(id); s.bewohner.zustand(id); s.bewohner.vergeben(id); }
    s.weiter(2);
    assert.ok(s.bewohner.mannschaften.personen <= 25);
    for (const l of s.bewohner.wirte.lokale.values()) assert.ok([l.bestand, l.offen, l.nutzen, l.zu].every(Number.isFinite));
    for (const n of ['geld', 'lagerGeld', 'lagerWare']) assert.ok(Number.isFinite(s.konto[n]));
    assert.ok(JSON.stringify(s.bewohner.stand()).length <= 6000);
  }
  // Eine Einstellung aus der Zukunft gilt nicht
  const s = welt(), b62 = (n) => { let t = ''; for (let k = 0; k < 6; k++) { t = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'[n % 62] + t; n = Math.floor(n / 62); } return t; }, eintrag = (t) => ({ v: 2, n: ['Eva'], e: `0500e0${b62(Math.floor(s.ms / 1000 + t))}`, g: '' });
  s.bewohner.gebietRein('leute', eintrag(9999));
  assert.equal(s.bewohner.person(5).zustand === 'weg', false);
  s.bewohner.gebietRein('leute', eintrag(-10));
  assert.equal(s.bewohner.person(5).zustand, 'weg');
});

test('Rechenzeit: Aufbau unter 50 ms, alle Leute unter 0,3 ms je Takt', () => {
  const zeiten = [];
  for (let i = 0; i < 9; i++) { const s = welt({ saat: `z${i}` }), t0 = rechenzeit(); s.bewohner = new Bewohner(s); zeiten.push(rechenzeit() - t0); }
  assert.ok(zeiten.sort((x, y) => x - y)[4] < 50, `${zeiten[4]} ms`);
  const s = welt({ stunde: 17, wochentag: 5 }).zu('restaurant').weiter(5);
  const t0 = rechenzeit();
  s.weiter(60, 1 / 60);
  const ms = (rechenzeit() - t0) / 3600;
  assert.ok(ms < 0.3, `${ms.toFixed(3)} ms mit ${s.bewohner.figurenzahl} Figuren`);
});
