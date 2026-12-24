import test from 'node:test';
import assert from 'node:assert/strict';
import { KARTEN, blockiert } from './welt.js';
import { ALLE_AUSSEHEN } from './regeln-figuren.js';
import { ANZAHL, Bewohner, TAGLAENGE, gueltigesAussehen, stadtuhr } from './bewohner.js';

const zufall = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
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
  assert.ok(gleich > 985, `${gleich} gleich`);
  assert.ok(fremd < 50);
  assert.equal(a.bewohner.anzahl('klub', 1.8e12 + 5e6), b.bewohner.anzahl('klub', 1.8e12 + 5e6));
});

test('Tageslauf: nachts Ruhe, tags Betrieb', () => {
  const s = welt(), b = s.bewohner, zur = (h, tag) => s.aufUhr(h, tag).ms;
  const nacht = b.verteilung(zur(3.5, 2)), mittag = zur(12.5, 2);
  assert.ok(nacht.schlaeft > 800, `${nacht.schlaeft} schlafen`);
  assert.ok(b.imFreien(mittag) > 250 && b.verteilung(mittag).schlaeft < 100);
  assert.ok(b.imFreien(zur(3.5, 2)) < 80);
  assert.ok(b.verteilung(zur(10.5, 2)).drinnen > 300, 'bei der Arbeit');
  assert.ok(b.verteilung(zur(10.5, 5)).drinnen < 250, 'samstags weniger');
  assert.ok(b.gaeste('kirche', zur(10.7, 6)) > 40, 'Sonntag in der Kirche');
  assert.ok(b.gaeste('restaurant', zur(21.5, 2)) > 20);
  assert.ok(b.gaeste('diner', zur(13.5, 2)) > 15);
  assert.ok(b.anzahl('strand', zur(12.5, 5)) > b.anzahl('strand', zur(4, 5)));
  // Wer schläft, ist nicht auf der Straße
  assert.ok(b.anzahl('siedlung', zur(4.5, 2)) < b.anzahl('siedlung', zur(18, 2)) / 2);
});

test('Klub: mittags leer, nachts voll, am Wochenende voller, davor eine Schlange', () => {
  const s = welt(), b = s.bewohner, um = (h, tag) => { const { ms } = s.aufUhr(h, tag); return [b.gaeste('klub', ms), b.schlange('klub', ms)]; };
  assert.deepEqual(um(12, 5), [0, 0]);
  const mi = um(1, 2), sa = um(1, 5);
  assert.ok(mi[0] > 20 && sa[0] > mi[0] * 1.4, `${mi} ${sa}`);
  assert.ok(sa[1] > 8, `Schlange ${sa[1]}`);
  // Nicht wie an der Schnur
  s.aufUhr(0.5, 5).zu('klub').weiter(20);
  const q = [...s.figuren.values()].filter((f) => f.nr !== undefined && b.person(f.nr).zustand === 'schlange');
  assert.ok(q.length > 5 && new Set(q.map((f) => Math.round(f.y))).size > q.length / 2);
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

test('Wirte: Absprache, Verkauf nur bei Gästen, Abholung, Geld, Aufhören', () => {
  const s = welt({ stunde: 13, wochentag: 4 }).zu('klub'), b = s.bewohner, l = b.wirte.lokale.get('klub');
  s.konto.lagerWare = 200;
  assert.equal(b.befehl('beliefern', { ort: 'klub', menge: 20, preis: 500, taeglich: true }).ok, false, 'zu teuer');
  const guenstig = b.wirte.hoechstpreis(l);
  l.wer = null;
  const r = b.befehl('beliefern', { ort: 'klub', menge: 20, preis: guenstig, taeglich: true });
  assert.ok(r.ok, r.text);
  assert.ok(!b.moeglich('klub').some((e) => /undefined|NaN/.test(e.text)));
  s.ich.karte = 'plantage';
  s.weiter(TAGLAENGE * 0.3, 0.5);
  assert.equal(s.konto.lagerWare, 180, 'abends abgeholt');
  assert.equal(l.heute, 0, 'vor dem Öffnen wird nichts verkauft');
  s.weiter(TAGLAENGE * 2.2, 0.5);
  assert.ok(s.konto.lagerGeld > 8 * guenstig, `${s.konto.lagerGeld} $`);
  // Ware fehlt dauernd: Der Wirt geht
  s.konto.lagerWare = 0;
  s.weiter(TAGLAENGE * 6, 0.5);
  assert.equal(l.vertrag, null);
  assert.ok(s.texte.some((t) => /umsonst gewartet/.test(t)));
  s.ich.karte = 'stadt'; s.zu('klub'); s.konto.ware = 10; s.aufUhr(13); s.weiter(1);
  assert.ok(b.befehl('beliefern', { ort: 'klub', menge: 10, preis: 40 }).ok);
  assert.equal(s.konto.ware, 0);
  assert.equal(b.befehl('beliefern', { ort: '__proto__' }).ok, false);
});

test('Wirte: Nur wer mehr bietet, verdrängt den Lieferanten; Razzia bei Übertreibung', () => {
  const a = welt({ name: 'Anna', stunde: 13, wochentag: 0 }).zu('klub'), l = a.bewohner.wirte.lokale.get('klub');
  a.konto.lagerWare = 5000; l.wer = null;
  assert.ok(a.bewohner.befehl('beliefern', { ort: 'klub', menge: 80, preis: 40, taeglich: true }).ok);
  a.bewohner.gebietRein('wirt:klub', { w: 'Bert', n: 5, t: a.ms / 1000, z: 0 });
  assert.equal(l.wer, 'ich');
  a.ich.karte = 'plantage';
  a.weiter(TAGLAENGE * 14, 0.5);
  assert.ok(a.texte.some((t) => /Razzia/.test(t)), 'zu viel fällt auf');
  l.wer = 'ich'; l.vertrag = { menge: 5, preis: 40 }; l.nutzen = 60;
  a.bewohner.gebietRein('wirt:klub', { w: 'Bert', n: 100, t: a.ms / 1000, z: 0 });
  assert.equal(l.wer, 'Bert');
  assert.equal(l.vertrag, null);
});

test('Mannschaften: gründen, verkaufen, Lohn, Gesichter, Auflösen', () => {
  const s = welt({ stunde: 9, wochentag: 1 }), m = s.bewohner.mannschaften, f = eigen(s, s.bewohner, 5);
  f.id = 'n12'; f.werte = { loyalitaet: 4 }; s.figuren.set('n12', f);
  s.konto.lagerWare = 500;
  const r = s.bewohner.befehl('mannschaftGruenden', { figur: 'n12', art: 'verkauf', ort: 'siedlung' });
  assert.ok(r.ok, r.text);
  assert.equal(s.konto.geld, 1e5 - r.preis);
  for (let i = 0; i < 6; i++) s.bewohner.befehl('mannschaftWerben', { mannschaft: r.mannschaft, menge: 5 });
  assert.equal(m.personen, 25);
  const p = s.bewohner.treffIn('siedlung', `${s.saat}|${s.name}|${r.mannschaft}`);
  s.ich.x = p.x; s.ich.y = p.y;
  s.weiter(3);
  const da = () => [...s.figuren.values()].filter((x) => x.mannschaft);
  assert.ok(da().length >= 3 && da().length <= 6, `${da().length} Gesichter`);
  const vorher = new Set(da().map((x) => x.aussehen + x.name));
  s.weiter(200);
  assert.ok(da().some((x) => !vorher.has(x.aussehen + x.name)), 'Gesichter wechseln');
  s.ich.karte = 'plantage';
  s.weiter(TAGLAENGE, 0.5);
  assert.ok(s.konto.lagerGeld > 300, `${s.konto.lagerGeld} $`);
  assert.ok(s.texte.some((t) => /Lohn ausgezahlt/.test(t)));
  // Ohne Lohn laufen sie davon
  s.konto.lagerWare = 0;
  for (let t = 0; t < 8; t++) { s.konto.geld = s.konto.lagerGeld = 0; s.weiter(TAGLAENGE, 0.5); }
  assert.ok(m.personen < 15, `${m.personen} übrig`);
});

test('Mannschaften: Wachen schützen, vierhundert Leute kosten fast nichts', () => {
  const s = welt({ stunde: 12, wochentag: 1 });
  s.konto.lagerWare = 1e6; s.konto.geld = 1e7;
  for (let i = 0; i < 16; i++) { s.figuren.set(`n${i + 1}`, { id: `n${i + 1}`, name: 'V', art: 'laeufer', besitzer: 'ich', leben: 100, animation: 'stehen', karte: 'stadt', x: 0, y: 0, werte: { loyalitaet: 3 } }); const r = s.bewohner.befehl('mannschaftGruenden', { figur: `n${i + 1}`, art: i ? 'verkauf' : 'wache', ort: i % 2 ? 'markt' : 'hafen' }); assert.ok(r.ok, r.text); s.bewohner.befehl('mannschaftWerben', { mannschaft: r.mannschaft, menge: 20 }); }
  assert.equal(s.bewohner.mannschaften.personen, 400);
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
  for (let i = 0; i < 990; i++) b.eingestellt({ id: b.person(i).id });
  s.weiter(2);
  const stand = JSON.parse(JSON.stringify(b.stand()));
  assert.ok(JSON.stringify(stand).length <= 6000, `${JSON.stringify(stand).length}`);
  const teil = welt({ stunde: 13, wochentag: 2 });
  for (let i = 0; i < 30; i++) teil.bewohner.eingestellt({ id: teil.bewohner.person(i * 7).id });
  teil.bewohner.wirte.lokale.get('bar').bestand = 7;
  const eins = JSON.parse(JSON.stringify(teil.bewohner.stand())), neu = welt({ ms: teil.ms, stand: eins });
  assert.deepEqual(JSON.parse(JSON.stringify(neu.bewohner.stand())), eins);
  assert.equal(neu.bewohner.person(7).zustand, 'weg');
  // Der gemeinsame Eintrag passt durch das Netz
  let n = 0;
  for (const { wert } of b.gebietRaus()) { n++; assert.ok(JSON.stringify(wert).length < 3800); }
  assert.ok(n > 0);
});

test('Kaputte Stände und fremde Nachrichten', () => {
  const muell = [null, 5, 'x', [], {}, { leute: 5 }, { leute: { n: [{}], e: 'zzzzzzzzzzzz'.repeat(50), g: '*' + '!'.repeat(5000) } }, { groll: {}, wirte: [], mannschaften: {} }, { wirte: { klub: { bestand: 'viel', vertrag: { menge: 1e9 }, wer: {}, zu: 1e99, seit: NaN } } },
    { mannschaften: [null, [], ['__proto__', 'hafen', 'n1', 5], ['verkauf', 'nirgends', 'n1', 5], ['verkauf', 'hafen', 'n1', 1e9, NaN, -5, 'x', {}, []], ['verkauf', 'hafen', 'n1', 5]] }];
  for (const stand of muell) {
    const s = welt({ stand });
    for (const wert of muell) for (const id of ['leute', 'wirt:klub', 'wirt:__proto__', 'wirt:']) s.bewohner.gebietRein(id, wert);
    for (const d of muell) for (const typ of ['beliefern', 'wirtKasse', 'wirtKuendigen', 'mannschaftGruenden', 'mannschaftWerben', 'mannschaftVerlegen', 'mannschaftAufloesen', 'unsinn']) s.bewohner.befehl(typ, d);
    for (const id of [undefined, null, 'ich', 'klub', 'n900000001', '__proto__', {}]) { s.bewohner.moeglich(id); s.bewohner.zustand(id); s.bewohner.vergeben(id); }
    s.weiter(2);
    assert.ok(s.bewohner.mannschaften.personen <= 25);
    for (const l of s.bewohner.wirte.lokale.values()) assert.ok([l.bestand, l.offen, l.nutzen, l.zu].every(Number.isFinite));
    for (const n of ['geld', 'lagerGeld', 'lagerWare']) assert.ok(Number.isFinite(s.konto[n]));
    assert.ok(JSON.stringify(s.bewohner.stand()).length <= 6000);
  }
  // Eine Einstellung aus der Zukunft gilt nicht
  const s = welt(), z = Math.floor(s.ms / 1000 + 9999).toString(36).padStart(6, '0');
  s.bewohner.gebietRein('leute', { n: ['Eva'], e: `0500e0${z}`, g: '' });
  assert.equal(s.bewohner.person(5).zustand === 'weg', false);
});

test('Rechenzeit: Aufbau unter 50 ms, tausend Leute unter 0,3 ms je Takt', () => {
  const zeiten = [];
  for (let i = 0; i < 9; i++) { const s = welt({ saat: `z${i}` }), t0 = rechenzeit(); s.bewohner = new Bewohner(s); zeiten.push(rechenzeit() - t0); }
  assert.ok(zeiten.sort((x, y) => x - y)[4] < 50, `${zeiten[4]} ms`);
  const s = welt({ stunde: 17, wochentag: 5 }).zu('restaurant').weiter(5);
  const t0 = rechenzeit();
  s.weiter(60, 1 / 60);
  const ms = (rechenzeit() - t0) / 3600;
  assert.ok(ms < 0.3, `${ms.toFixed(3)} ms mit ${s.bewohner.figurenzahl} Figuren`);
});
