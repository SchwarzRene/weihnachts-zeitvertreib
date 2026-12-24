import test from 'node:test';
import assert from 'node:assert/strict';
import { Fahren } from '../spiel/handel/fahren.js';
import { fundRein, gewoehnlich, personGetroffen, traegt } from '../spiel/regeln/tat.js';

function spiel({ zufall = 0.5, figuren = [], mauern = [], grund = 'gras', nacht = false, objekte = [], tueren = [], fenster = null, stand = null, besitzer = null, orte = {} } = {}) {
  const i = {
    z: zufall, zufall() { return typeof this.z === 'function' ? this.z() : this.z; }, zeit: 0, jetzt() { return this.zeit * 1000; }, nacht,
    welt: {
      KARTEN: { stadt: { orte: { versteck: { x: 300, y: 300 }, polizei: { x: 9000, y: 9000 }, ...orte }, objekte, tueren, bauplaetze: [] } },
      blockiert: () => false, untergrund: (k, x) => (x > 8000 ? 'wasser' : grund), weg: () => [], viertelBei: () => ({ id: 'markt' }),
      freieSicht: (k, a, b) => { for (let n = 0; n <= 40; n++) if (mauern.some((m) => { const x = a.x + (b.x - a.x) * n / 40, y = a.y + (b.y - a.y) * n / 40; return x > m.x && x < m.x + m.b && y > m.y && y < m.y + m.h; })) return false; return true; },
    },
    ich: { id: 'ich', art: 'spieler', karte: 'stadt', x: 5000, y: 5000, richtung: 'rechts', animation: 'stehen', waffe: 'messer', besitzer: 'ich', leben: 100 },
    konto: { geld: 5000, ware: 0, bank: 0, fahndung: 0, ansehen: 0, tag: 1, get tageszeit() { return i.zeit / 480 % 1; } },
    gunst: { polizei: 0 }, figuren: new Map(), meldungen: [], einsaetze: [], gesendet: [], hitze: new Map([['markt', 0]]), tote: 0,
    gebiete: new Map([['markt', { besitzer }]]), istBande: (n) => n === 'Bande', spielerMitNamen: (n) => (n === 'Mia' ? 'netz1' : undefined),
    raus(n, d) { this.gesendet.push([n, d]); }, melden(t) { this.meldungen.push(t); }, logistik: { fahrzeuge: new Map() },
    hitzePlus(id, n) { this.hitze.set(id, this.hitze.get(id) + n); },
    bewohner: { fenster, groll: new Set(), weg: [], person: () => ({ mut: 0.9 }), tot(id) { this.weg.push(id); return i.figuren.delete(id); }, angehoerige: () => [{ id: 'b9', name: 'Ada' }] },
  };
  i.figuren.set('ich', i.ich);
  for (const f of figuren) i.figuren.set(f.id, { art: 'passant', karte: 'stadt', leben: 100, animation: 'stehen', richtung: 'links', name: f.id, haushalt: `h_${f.id}`, k: { pfad: [] }, ...f });
  i.fahren = new Fahren(i, stand); i.taten = i.fahren.taten;
  i.lauf = (sek, je) => { for (let t = 0; t < sek; t += 0.1) { i.zeit += 0.1; je?.(); i.fahren.tick(0.1, null); } };
  i.tat = (id = 'opfer') => personGetroffen(i, i.figuren.get(id), i.ich);
  return i;
}
const opfer = { id: 'opfer', x: 5030, y: 5000 };

test('Wer im Ziel sein kann: nur gewöhnliche Erwachsene, nie eigene Leute', () => {
  const p = { art: 'passant', leben: 100 };
  assert.ok(gewoehnlich(p) && gewoehnlich({ ...p, alter: 20 }) && gewoehnlich({ ...p, mannschaft: 'klub' }));
  for (const f of [null, { ...p, besitzer: 'ich' }, { ...p, alter: 17 }, { ...p, verletzt: true }, { ...p, drinnen: true }, { ...p, imFahrzeug: 'x' }, { ...p, art: 'rivale' }]) assert.ok(!gewoehnlich(f));
  const i = spiel({ figuren: [opfer] });
  personGetroffen(i, i.figuren.get('opfer'), { id: 'anderer' });
  assert.ok(i.figuren.has('opfer'), 'nur der Spieler selbst');
});

test('Messer ohne Zeugen: kein Anruf, keine Fahndung, aber ein Bündel und jemand fehlt', () => {
  const i = spiel({ figuren: [opfer, { id: 'weg', x: 5200, y: 5000, richtung: 'rechts' }, { id: 'wand', x: 5000, y: 5200, richtung: 'oben' }], mauern: [{ x: 4900, y: 5080, b: 300, h: 20 }] });
  i.tat(); i.lauf(15);
  assert.deepEqual(i.bewohner.weg, ['opfer']); assert.equal(i.fahren.buendel.size, 1); assert.equal(i.tote, 1);
  assert.equal(i.taten.zeugen.length, 0); assert.equal(i.konto.fahndung, 0); assert.equal(i.einsaetze.length, 0); assert.equal(i.konto.geld, 5000, 'keine Belohnung');
  assert.equal(i.taten.vermisst[0].name, 'opfer');
});

test('Zeugen brauchen Zeit, dann kommt die Polizei und findet das Bündel', () => {
  const i = spiel({ zufall: 0.3, figuren: [opfer, { id: 'zeuge', x: 5150, y: 5000 }] });
  i.tat();
  const [z] = i.taten.zeugen;
  assert.ok(z.zustand === 'sieht' && z.rest > 4 && z.rest < 11 && z.erkannt && i.figuren.get('zeuge').spruch);
  i.lauf(3); assert.equal(i.einsaetze.length, 0); assert.equal(i.konto.fahndung, 0);
  i.lauf(8); assert.equal(i.einsaetze.length, 1);
  i.lauf(30); assert.equal(i.fahren.buendel.size, 0); assert.ok(i.konto.fahndung >= 26); assert.ok(i.bewohner.groll.has('h_opfer'));
});

test('Ohne Bündel bleibt der Verdacht schwächer', () => {
  const i = spiel({ zufall: 0.3, figuren: [opfer, { id: 'zeuge', x: 5150, y: 5000 }] });
  i.tat(); i.fahren.buendel.clear(); i.lauf(40);
  assert.ok(i.konto.fahndung > 5 && i.konto.fahndung < 20, `${i.konto.fahndung}`);
  assert.ok(i.meldungen.some((m) => /nichts gefunden/.test(m)));
});

test('Zeugen bezahlen oder ihnen drohen, nur aus der Nähe', () => {
  const lage = (zufall) => { const i = spiel({ zufall: 0.3, figuren: [opfer, { id: 'zeuge', x: 5090, y: 5000 }] }); i.tat(); i.z = zufall; return i; };
  let i = lage(0.3);
  assert.deepEqual(i.fahren.moeglich('zeuge').map((e) => e.befehl), ['zeugeBezahlen', 'zeugeDrohen']);
  i.ich.x = 4000; assert.ok(!i.fahren.befehl('zeugeBezahlen', { figur: 'zeuge' }).ok); i.ich.x = 5000;
  assert.ok(i.fahren.befehl('zeugeBezahlen', { figur: 'zeuge' }).ok); assert.ok(i.konto.geld < 5000 && i.konto.geld > 4000);
  i.lauf(15); assert.equal(i.einsaetze.length, 0);
  i = lage(0.01); assert.ok(i.fahren.befehl('zeugeDrohen', { figur: 'zeuge' }).ok); i.lauf(15); assert.equal(i.einsaetze.length, 0);
  i = lage(0.9); assert.ok(!i.fahren.befehl('zeugeDrohen', { figur: 'zeuge' }).ok); assert.equal(i.einsaetze.length, 1);
  assert.equal(i.fahren.befehl('zeugeDrohen', { figur: 'niemand' }).ok, false); assert.equal(i.fahren.befehl('gibtesnicht', {}), null);
});

test('Wer schweigt, will manchmal Geld; wer nicht bekommt, ruft an. Beides übersteht das Laden', () => {
  const i = spiel({ zufall: 0.3, figuren: [opfer, { id: 'zeuge', x: 5150, y: 5000 }] });
  i.tat(); i.taten._traut = () => 0; i.lauf(12);
  assert.equal(i.taten.zeugen[0].zustand, 'fordert');
  const j = spiel({ stand: JSON.parse(JSON.stringify(i.fahren.stand())), figuren: [{ id: 'zeuge', x: 5050, y: 5000 }] });
  assert.equal(j.taten.zeugen[0].zustand, 'fordert'); assert.equal(j.taten.vermisst.length, 1);
  assert.ok(j.fahren.befehl('zeugeBezahlen', { figur: 'zeuge' }).ok);
  i.konto.tag = 3; i.lauf(1.5); assert.equal(i.einsaetze.length, 1);
});

test('Nacht und Laternen: im Dunkeln sieht man nur von nah, ein helles Fenster manchmal', () => {
  const lage = (mehr) => { const i = spiel({ zufall: 0.05, nacht: true, figuren: [opfer, { id: 'zeuge', x: 5280, y: 5000 }], ...mehr }); i.tat(); return i.taten.zeugen; };
  assert.equal(lage({}).length, 0);
  assert.equal(lage({ objekte: [{ bild: 'laterne', x: 5060, y: 5000 }] }).length, 1);
  const f = lage({ tueren: [{ id: 't1', x: 5000, y: 4900 }], fenster: new Map([['t1', 1]]) });
  assert.equal(f.length, 1); assert.equal(f[0].figur, null);
});

test('Schuss: wer in der Nähe ist, dreht sich um, auch mit dem Rücken; eine Streife sieht es sofort', () => {
  const i = spiel({ figuren: [opfer, { id: 'zeuge', x: 5200, y: 5000, richtung: 'rechts' }] });
  i.ich.waffe = 'pistole'; i.tat(); assert.equal(i.taten.zeugen.length, 1);
  const p = spiel({ figuren: [opfer, { id: 'p', art: 'polizist', x: 5200, y: 5000 }] });
  p.tat(); assert.ok(p.konto.fahndung >= 30); assert.equal(p.taten.faelle.length, 1);
  const f = spiel({ figuren: [opfer] }); f.ich.waffe = 'keine'; f.tat();
  assert.ok(f.figuren.get('opfer').verletzt && f.fahren.buendel.size === 0 && f.tote === 0, 'Fäuste töten nicht');
});

test('Vermisst: Zettel nach einem halben Tag, dann sucht die Polizei', () => {
  const i = spiel({ figuren: [opfer] });
  i.tat(); i.fahren.buendel.clear(); i.konto.tag = 1.5; i.lauf(1.2);
  assert.ok(i.meldungen.some((m) => /vermisst/.test(m))); assert.ok(!i.taten.gesucht('opfer'));
  i.konto.tag = 2.2; i.lauf(1.2); assert.ok(i.taten.gesucht('opfer')); assert.equal(i.konto.fahndung, 0);
  i.konto.tag = 9; i.lauf(1.2); assert.equal(i.taten.vermisst.length, 0);
});

test('Tragen: langsam, ohne Auto, ablegen, vergraben, versenken, laden und speichern', () => {
  const i = spiel({ figuren: [opfer], zufall: 0.9 });
  i.tat(); const id = [...i.fahren.buendel.keys()][0];
  assert.ok(i.fahren.befehl('buendelTragen', { id }).ok); assert.ok(traegt(i)); assert.equal(i.fahren.buendel.size, 0);
  const a = [...i.fahren.autos.values()][0]; a.x = 5050; a.y = 5000;
  assert.ok(!i.fahren.befehl('einsteigen', { auto: a.id }).ok);
  const j = spiel({ stand: JSON.parse(JSON.stringify(i.fahren.stand())) });
  assert.equal(j.fahren.traegt.opfer, 'opfer');
  i.lauf(0.5, () => { i.ich.x += 5; }); assert.equal(i.fahren.traegt.x, i.ich.x);
  assert.ok(i.fahren.moeglich('ich').find((e) => e.befehl === 'buendelVergraben').hinweis);
  assert.ok(i.fahren.befehl('buendelAblegen').ok); assert.equal(i.fahren.buendel.size, 1);
  assert.ok(i.fahren.befehl('buendelTragen', { id }).ok); assert.ok(i.fahren.befehl('buendelLaden', { id }).ok); i.lauf(4.3);
  assert.equal(a.kofferraum.buendel.length, 1);
  assert.ok(i.fahren.befehl('buendelAusladen', { auto: a.id }).ok);
  assert.ok(i.fahren.befehl('buendelVergraben').ok); assert.ok(i.fahren.gesperrt); i.lauf(12.3);
  assert.equal(i.fahren.verborgen[0].im, 'erde'); assert.ok(!traegt(i));
  assert.equal(spiel({ stand: i.fahren.stand() }).fahren.verborgen.length, 1);
  i.fahren.buendelNeu({ x: 7990, y: 5000 }); i.ich.x = 7980; const w = [...i.fahren.buendel.keys()][0];
  i.fahren.befehl('buendelTragen', { id: w }); assert.ok(i.fahren.befehl('buendelVersenken').ok); i.lauf(3.3);
  assert.equal(i.fahren.verborgen[1].im, 'wasser');
  const h = spiel({ figuren: [opfer], grund: 'gehweg' }); h.tat(); h.fahren.befehl('buendelTragen', { id: [...h.fahren.buendel.keys()][0] });
  assert.match(h.fahren.befehl('buendelVergraben').text, /zu hart/);
  h.ich.leben = 0; h.lauf(0.2); assert.equal(h.fahren.buendel.size, 1, 'fällt hin');
});

test('Tragen fällt auf: jeder ruft höchstens einmal an', () => {
  const i = spiel({ figuren: [opfer, { id: 'zeuge', x: 5200, y: 5000, richtung: 'rechts' }], zufall: 0.3 });
  i.tat(); assert.equal(i.taten.zeugen.length, 0);
  i.figuren.get('zeuge').richtung = 'links';
  i.fahren.befehl('buendelTragen', { id: [...i.fahren.buendel.keys()][0] }); i.lauf(1.2); assert.equal(i.taten.zeugen.length, 1);
  i.lauf(60); assert.equal(i.meldungen.filter((m) => /ruft die Polizei/.test(m)).length, 1);
});

test('Fund je nach Ort: Straße bald, Wiese später, vergraben im Wald fast nie', () => {
  const tage = (grund, im) => { const i = spiel({ grund, zufall: 0.9 }), b = { id: 'bu9', x: 5000, y: 5000, karte: 'stadt', opfer: 'x' }; return 1 / (i.fahren._fundChance(b) * (im ? 0.02 : 1)) / 480; };
  assert.ok(tage('gehweg') < 0.5 && tage('gras') < 1.5 && tage('wald') > 2);
  assert.ok(tage('gras', true) > 20 && tage('wald', true) > 100);
});

test('Fund bei anderen: der Verdacht trifft den Besitzer, eine Spur trifft doppelt', () => {
  const b = { x: 5000, y: 5000, opfer: 'Tito', von: 'ich' };
  let i = spiel({ besitzer: 'Mia', zufall: 0.9 }); i.taten.fund(i.fahren.buendelNeu(b), 'Jemand');
  assert.deepEqual(i.gesendet, [['fund', { an: 'netz1', x: 5000, y: 5000, opfer: 'Tito' }]]); assert.equal(i.konto.fahndung, 0);
  i = spiel({ besitzer: 'Mia', zufall: 0.9 }); i.taten.fund(i.fahren.buendelNeu(b), 'Jemand', { erkannt: true }); assert.ok(i.konto.fahndung >= 40 && i.gesendet[0][1].spur);
  i = spiel({ besitzer: 'Mia', zufall: 0.9 }); const p = i.fahren.buendelNeu(b);
  assert.ok(!i.fahren.befehl('buendelMelden', { id: p.id }).ok, 'nicht daneben stehen'); i.ich.x = 2000; assert.ok(i.fahren.befehl('buendelMelden', { id: p.id }).ok); assert.equal(i.gesendet.length, 1);
  const m = spiel({ besitzer: 'ich' });
  assert.ok(fundRein(m, { x: 5000, y: 5000, opfer: 'Tito' }, 'Max')); assert.equal(m.konto.fahndung, 12);
  for (const d of [null, {}, { x: 'a', y: 1 }, { x: NaN, y: 1 }]) assert.ok(!fundRein(m, d, 'Max'));
  assert.ok(!fundRein(spiel({ besitzer: 'Mia' }), { x: 5000, y: 5000 }, 'Max'), 'nur auf eigenem Grund');
});

test('Alte und kaputte Stände laden', () => {
  const alt = spiel({ stand: { nr: 4, autos: [], buendel: [{ id: 'bu3', x: 10, y: 10, karte: 'stadt', opfer: 'Tito', zeit: 1, alter: 5, von: 'ich' }] } });
  assert.equal(alt.fahren.buendel.size, 1); assert.equal(alt.fahren.verborgen.length, 0); assert.equal(alt.fahren.traegt, null); alt.lauf(2);
  const s = spiel({ stand: { verborgen: [null, 5, { id: 'x' }, { id: 'bu7', x: 'a' }], taten: { nr: 'x', vermisst: [1, {}, { name: 'Ada', ab: 'x' }], zeugen: [{}, { zustand: 'fordert', tat: {} }] } } });
  assert.equal(s.taten.vermisst.length, 1); assert.equal(s.taten.zeugen.length, 0); s.lauf(2);
});
