// Aufträge: Warten, alle X Stunden, alles holen, Kosten vorab, Läufer zu Lokalen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { neueFigur } from '../spiel/regeln/figuren.js';
import { einstellen, schrittPruefen } from '../spiel/regeln/handlungen.js';
import { STUNDE } from '../spiel/regeln/auftraege.js';
import { KARTEN, untergrund } from '../spiel/stadt/welt.js';
import { geben } from '../spiel/handel/waren.js';
import { AUFTRAEGE } from '../spiel/leute/geschichten.js';

const zufall = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function neu(saat = 1, mehr = {}) {
  let uhr = 1.8e12;
  const s = new Imperium({ name: 'Rosa', zufall: zufall(saat), saat: `a${saat}`, jetzt: () => uhr, wohnung: 'zuhause_1', ...mehr });
  s.einbruchAb = s.naechsterRaub = s.naechstesEreignis = s.kontrolleAb = s.razziaAb = 1e9;
  // Keine Geschichten und Ziele: Ihr Lohn würde die Buchhaltung der Tests stören.
  s.erledigt = new Set(AUFTRAEGE.map((a) => a.id));
  s.auftraege = [{ id: 'ruhe', titel: '', ziel: { typ: 'nichts', anzahl: 1 }, stand: 0, fortschritt: 0 }];
  s.meldungen = [];
  s.weiter = (sek, bis) => {
    for (let i = 0; i < sek * 10; i++) {
      s.tick(0.1, { dx: 0, dy: 0 }); uhr += 100;
      for (const a of s.abholen()) if (a.typ === 'meldung') s.meldungen.push(a.text);
      if (bis?.()) return true;
    }
    return false;
  };
  return s;
}
const jemand = (s, als, mehr = {}) => { const f = einstellen(s, neueFigur(s, 'passant', 'stadt', { x: s.ich.x + 40, y: s.ich.y }), als); Object.assign(f, { merkmale: ['treu'], ...mehr }); f.k.zivil = false; return f; };
const gut = (r) => { assert.equal(r.ok, true, r.text); return r; };
const losschicken = (s, f, schritte, mehr = {}) => gut(s.befehl('auftrag', { figur: f.id, auftrag: { typ: 'liste', schritte, ausKasse: true, danach: 'zurueck', ...mehr } }));
const zumOrt = (s, f, id) => Object.assign(f, { x: KARTEN.stadt.orte[id].x, y: KARTEN.stadt.orte[id].y });
/** Der Spieler geht weit weg, damit er nichts aus der Tasche mitgibt. */
const weg = (s) => Object.assign(s.ich, { x: 100, y: 100 });
const kaufen = { handlung: 'kaufen', ziel: { ort: 'kontakt' }, was: 'ware', menge: 20 };

test('Schritte: warten und alles holen werden geprüft', () => {
  assert.deepEqual(schrittPruefen({ handlung: 'warten', stunden: 99 }), { handlung: 'warten', ziel: {}, stunden: 24 });
  assert.deepEqual(schrittPruefen({ handlung: 'warten' }), { handlung: 'warten', ziel: {}, stunden: 1 });
  assert.deepEqual(schrittPruefen({ handlung: 'warten', bis: 'verkauft', ziel: { figur: 'n1' } }), { handlung: 'warten', bis: 'verkauft', ziel: { figur: 'n1' }, stunden: 24 });
  assert.equal(schrittPruefen({ handlung: 'warten', bis: 'verkauft' }), null);
  assert.deepEqual(schrittPruefen({ handlung: 'holen', ziel: { figur: 'n1' }, was: 'geld', menge: 5, alles: true }), { handlung: 'holen', ziel: { figur: 'n1' }, was: 'geld', alles: true });
});

test('Warten: feste Zeit, neben der Straße, dann weiter', () => {
  const s = neu(2), f = jemand(s, 'laeufer');
  weg(s);
  s.konto.lagerGeld = 5000;
  losschicken(s, f, [kaufen, { handlung: 'warten', stunden: 3 }, { handlung: 'bringen', ziel: { ort: 'versteck' }, was: 'ware' }]);
  assert.ok(s.weiter(600, () => f.auftrag.i === 1), 'kommt beim Warten an');
  const ab = s.zeit;
  s.weiter(15);
  assert.equal(f.auftrag.i, 1);
  assert.ok(!['schnell', 'haupt', 'neben'].includes(untergrund(f.karte, f.x, f.y)), untergrund(f.karte, f.x, f.y));
  assert.match(s.taetigkeit(f.id), /wartet/);
  assert.ok(s.weiter(600, () => f.auftrag.i !== 1));
  assert.ok(Math.abs(s.zeit - ab - 3 * STUNDE) < 3, `${s.zeit - ab}`);
});

test('Warten bis verkauft: erst wenn der Dealer leer ist, höchstens aber so lange wie gesagt', () => {
  const s = neu(3), f = jemand(s, 'laeufer'), d = jemand(s, 'dealer');
  d.auftrag = { typ: 'warten' }; d.ware = 10;
  const schritte = [{ handlung: 'warten', bis: 'verkauft', ziel: { figur: d.id }, stunden: 10 }, { handlung: 'warten', stunden: 24 }];
  losschicken(s, f, schritte, { danach: 'warten' });
  s.weiter(3 * STUNDE);
  assert.equal(f.auftrag.i ?? 0, 0);
  d.ware = 0;
  assert.ok(s.weiter(3, () => f.auftrag.i === 1));
  losschicken(s, f, schritte, { danach: 'warten' });
  d.ware = 10;
  const ab = s.zeit;
  assert.ok(s.weiter(20 * STUNDE, () => f.auftrag.i === 1));
  assert.ok(Math.abs(s.zeit - ab - 10 * STUNDE) < 3);
});

test('Alle X Stunden: von Start zu Start; dauert die Runde länger, geht es gleich weiter', () => {
  const s = neu(4), f = jemand(s, 'laeufer');
  weg(s);
  s.konto.lagerGeld = 20000;
  losschicken(s, f, [kaufen], { alle: 8 });
  assert.equal(f.auftrag.wiederholen, true);
  const starts = [];
  // Zu Hause ist nur begrenzt Platz: Die Ware wird laufend weggebracht und mitgezählt
  let gebracht = 0; const leeren = () => { gebracht += s.konto.lagerWare; s.konto.lagerWare = 0; };
  s.weiter(30 * STUNDE, () => { leeren(); const t = f.auftrag.start; if (t !== undefined && t !== starts.at(-1)) starts.push(t); });
  assert.ok(starts.length >= 3, `${starts}`);
  for (let i = 1; i < starts.length; i++) assert.ok(Math.abs(starts[i] - starts[i - 1] - 8 * STUNDE) < 2.5, `${starts}`);
  assert.ok(gebracht >= 57, `${gebracht}`);   // höchstens ein Paket fehlt, wenn der Preis unterwegs steigt
  // kürzer als der Weg: keine Pause
  losschicken(s, f, [kaufen], { alle: 0.5 });
  let runden = 0, alt = 0;
  s.weiter(20 * STUNDE, () => { leeren(); const i = f.auftrag.i ?? 0; if (alt === 1 && i === 0) { runden++; assert.ok(!(f.auftrag.pauseBis > s.zeit + 0.2)); } alt = i; });
  assert.ok(runden >= 2, `${runden}`);
});

test('Alles holen: nimmt, was da ist; ist nichts da, geht es ohne Klage weiter', () => {
  const s = neu(5), f = jemand(s, 'laeufer'), d = jemand(s, 'dealer');
  d.auftrag = { typ: 'warten' }; d.geld = 0; d.ware = 0;
  weg(s);
  s.konto.lagerGeld = 777; s.konto.lagerWare = 0;
  const holen = (ziel, was) => ({ handlung: 'holen', ziel, was, alles: true });
  losschicken(s, f, [holen({ figur: d.id }, 'geld'), holen({ figur: d.id }, 'ware'), holen({ ort: 'versteck' }, 'ware'), holen({ ort: 'versteck' }, 'geld')]);
  assert.ok(s.weiter(900, () => f.auftrag.typ !== 'liste'));
  const texte = s.meldungen.filter((t) => t.includes(f.name));
  assert.equal(texte.length, 1, texte.join('|'));
  assert.match(texte[0], /4 von 4/);
  assert.equal(s.konto.lagerGeld, 777);   // nicht nur die Hälfte: alles geholt und wieder abgeliefert
});

test('Kosten vorab: stimmen mit dem Einkauf überein und ändern nichts', () => {
  const s = neu(6), f = jemand(s, 'laeufer');
  weg(s);
  s.konto.lagerGeld = 10000; f.geld = 100;
  zumOrt(s, f, 'kontakt');
  const auftrag = { typ: 'liste', ausKasse: true, schritte: [kaufen] }, vorher = JSON.stringify(s.stand());
  const k = s.auftragKosten(f.id, auftrag);
  assert.equal(JSON.stringify(s.stand()), vorher);
  assert.deepEqual([k.hat, k.reicht, k.posten.length, k.posten[0].menge, k.posten[0].text], [10100, true, 1, 20, '2 kg Schnee']);
  f.geld = 5000;
  gut(s.ausfuehren(f, kaufen));
  assert.ok(Math.abs(5000 - f.geld - k.summe) < 0.01, `${5000 - f.geld} statt ${k.summe}`);
  // zu wenig Geld, und ohne Kasse zählt nur die eigene Tasche
  f.geld = 30; f.ware = 0;
  assert.deepEqual([s.auftragKosten(f.id, { ...auftrag, ausKasse: false }).hat, s.auftragKosten(f.id, { ...auftrag, ausKasse: false }).reicht], [30, false]);
  // Waffen und Bezahlen
  const w = s.auftragKosten(f.id, { typ: 'liste', schritte: [{ handlung: 'kaufen', ziel: { ort: 'waffen' }, was: 'messer', menge: 2 }, { handlung: 'bezahlen', ziel: { figur: f.id }, betrag: 70 }] });
  assert.equal(w.posten.length, 2);
  assert.equal(w.summe, w.posten[0].preis + 70);
  assert.equal(s.auftragKosten('niemand', auftrag).summe, 0);
});

test('Läufer zum Lokal: Ware geht hin, das Geld kommt mit, auch über die Karte gewählt', () => {
  for (const ort of ['restaurant', 'bar_2', 'klub_3']) {
    const s = neu(7), f = jemand(s, 'laeufer'), w = s.bewohner.wirte.lokale.get(ort);
    weg(s);
    s.konto.lagerWare = 40;
    const z = s.handlungenFuer(f.id).find((h) => h.handlung === 'bringen').ziele.find((x) => x.id === ort);
    assert.ok(z, `${ort} steht bei „Bringen“`);
    losschicken(s, f, [{ ...z.schritt, menge: 5 }]);
    assert.ok(s.weiter(900, () => f.auftrag.typ !== 'liste'));
    assert.equal(w.bestand, 5);
    assert.equal(s.konto.lagerWare, 35);
    w.offen = 200; w.bestand = 0;
    const geld = s.konto.lagerGeld;
    losschicken(s, f, [{ handlung: 'holen', ziel: { ort }, was: 'geld', alles: true }]);
    assert.ok(s.weiter(900, () => f.auftrag.typ !== 'liste'));
    assert.equal(s.konto.lagerGeld, geld + 200);
    assert.equal(w.offen, 0);
  }
});

test('Läufer zum Lokal mit drei Waren: er nimmt die Sorte mit, die der Wirt will', () => {
  const s = neu(8, { dreiWaren: true }), f = jemand(s, 'laeufer'), w = s.bewohner.wirte.lokale.get('restaurant');
  weg(s);
  w.sorte = 'gras';
  s.konto.lagerWare = 20; geben(s.konto, { gras: 20 }, 'lagerWare');
  losschicken(s, f, [{ handlung: 'bringen', ziel: { ort: 'restaurant' }, was: 'ware', menge: 5 }]);
  assert.ok(s.weiter(900, () => f.auftrag.typ !== 'liste'));
  assert.equal(w.bestand, 5);
});

test('Eigener Klub: die Kasse und das Geld hinterm Tresen kommen beide mit', () => {
  const s = neu(9), f = jemand(s, 'laeufer');
  s.klub.stufe = 1; s.klub.kasse = 100;
  s.bewohner.wirte.lokale.get('klub').offen = 50;
  zumOrt(s, f, 'klub');
  gut(s.ausfuehren(f, { handlung: 'holen', ziel: { ort: 'klub' }, was: 'geld', alles: true }));
  assert.equal(f.geld, 150);
});

test('Läufer mit Einkauf vor der Lieferung holt nicht erst Ware von zu Hause', () => {
  const s = neu(10), f = jemand(s, 'laeufer'), d = jemand(s, 'dealer');
  d.auftrag = { typ: 'warten' }; d.ware = 0;
  weg(s);
  s.konto.lagerGeld = 5000; s.konto.lagerWare = 30;
  losschicken(s, f, [kaufen, { handlung: 'bringen', ziel: { figur: d.id }, was: 'ware', menge: 20 }]);
  assert.ok(s.weiter(900, () => f.auftrag.typ !== 'liste'));
  assert.deepEqual([s.konto.lagerWare, d.ware, f.ware], [30, 20, 0]);
});

test('Speichern und Laden: Warten und Intervall laufen weiter, alte Aufträge bleiben', () => {
  let s = neu(11);
  const f = jemand(s, 'laeufer'), g = jemand(s, 'laeufer'), d = jemand(s, 'dealer');
  d.ware = 10; d.auftrag = { typ: 'warten' };
  weg(s);
  losschicken(s, f, [{ handlung: 'warten', stunden: 6 }, { handlung: 'warten', bis: 'verkauft', ziel: { figur: d.id }, stunden: 12 }], { alle: 24, danach: 'warten' });
  losschicken(s, g, [{ handlung: 'bringen', ziel: { ort: 'versteck' }, was: 'ware' }], { wiederholen: true });
  s.weiter(2 * STUNDE);
  const vor = f.auftrag;
  assert.ok(vor.wartetBis > s.zeit && vor.start > 0);
  const stand = JSON.parse(JSON.stringify(s.stand())), s2 = neu(11, { stand });
  const a = s2.figuren.get(f.id).auftrag;
  assert.equal(a.alle, 24);
  assert.ok(Math.abs(a.wartetBis - vor.wartetBis) < 0.2 && Math.abs(a.start - vor.start) < 0.2);
  assert.deepEqual(a.schritte, vor.schritte);
  assert.equal(s2.figuren.get(g.id).auftrag.alle, undefined);
  assert.equal(s2.figuren.get(g.id).auftrag.wiederholen, true);
  assert.ok(s2.weiter(5 * STUNDE, () => s2.figuren.get(f.id).auftrag.i === 1), 'restliche Wartezeit');
  // Unsinn im Stand schadet nicht
  stand.leute.find((l) => l.id === f.id).auftrag = { ...stand.leute.find((l) => l.id === f.id).auftrag, alle: 'x', wartetBis: 1e99, pauseBis: -5 };
  const a3 = neu(11, { stand }).figuren.get(f.id).auftrag;
  assert.ok(a3.alle === undefined && a3.wartetBis <= stand.zeit + 24 * STUNDE && a3.pauseBis === 0);
});

// Ganze Kreisläufe über mehrere Spieltage: Nichts verschwindet, nichts entsteht doppelt.
test('Kreislauf: kaufen, zum Dealer, warten bis verkauft, alles kassieren, von vorn', () => {
  for (const saat of [13, 14]) {
    const s = neu(saat), f = jemand(s, 'laeufer', { lohn: 0 }), d = jemand(s, 'dealer');
    weg(s);
    d.auftrag = { typ: 'warten' }; d.ware = 0; d.geld = 0;
    s.konto.lagerGeld = 3000; s.konto.geld = 0;
    // Buchhaltung: gekauft, vom Dealer „verkauft“ (hier von Hand, damit es zählbar bleibt), bezahlt
    let gekauft = 0, verkauft = 0, ausgegeben = 0, eingenommen = 0, runden = 0, i = 0;
    losschicken(s, f, [kaufen, { handlung: 'bringen', ziel: { figur: d.id }, was: 'ware' }, { handlung: 'warten', bis: 'verkauft', ziel: { figur: d.id }, stunden: 24 }, { handlung: 'holen', ziel: { figur: d.id }, was: 'geld', alles: true }], { wiederholen: true });
    const geldGesamt = () => s.konto.lagerGeld + s.konto.geld + f.geld + d.geld, wareGesamt = () => s.konto.lagerWare + s.konto.ware + f.ware + d.ware;
    let geld = geldGesamt(), ware = wareGesamt(), takt = 0;
    s.weiter(4 * 480, () => {
      const g = geldGesamt(), w = wareGesamt();
      // Ware darf nur beim Händler dazukommen, und dann kostet sie Geld.
      if (w !== ware) { assert.ok(w > ware && g < geld, `Ware ${ware} -> ${w}, Geld ${geld} -> ${g}`); gekauft += w - ware; ausgegeben += geld - g; }
      else assert.ok(Math.abs(g - geld) < 0.01, `Geld ${geld} -> ${g} ohne Kauf`);
      // Der Dealer verkauft alle zwei Sekunden ein Paket.
      if (++takt % 20 === 0 && d.ware >= 1) { d.ware -= 1; d.geld += 25; verkauft++; eingenommen += 25; }
      geld = geldGesamt(); ware = wareGesamt();
      if (i === 4 && f.auftrag.i === 0) runden++;
      i = f.auftrag.i;
    });
    assert.ok(runden >= 4, `${runden} Runden`);
    assert.equal(wareGesamt(), gekauft - verkauft);
    assert.ok(Math.abs(geldGesamt() - (3000 - ausgegeben + eingenommen)) < 0.01);
    assert.ok(d.ware + f.ware <= 22, 'er kauft nicht nach, solange der Dealer noch hat');
  }
});
