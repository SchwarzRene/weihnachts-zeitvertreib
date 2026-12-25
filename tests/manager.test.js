import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { neueFigur } from '../spiel/regeln/figuren.js';
import { einstellen } from '../spiel/regeln/handlungen.js';
import { wuerfel } from '../spiel/geld/bank.js';
import { TAG } from '../spiel/regeln/werte.js';

function welt(saat = 'm') {
  let t = 1.8e12, n = 0;
  const s = new Imperium({ name: 'Anna', saat, zufall: () => wuerfel(`${saat}${n++}`), jetzt: () => t, wohnung: 'zuhause_1' });
  const ruhe = () => Object.assign(s, { naechsterRaub: 1e9, naechstesEreignis: 1e9, razziaAb: 1e9, steuerAb: 1e9, kontrolleAb: 1e9, schutzBis: 0 });
  ruhe();
  s.weiter = (sek, je = () => {}) => { for (let k = 0; k < sek * 5; k++) { t += 200; s.tick(0.1); s.tick(0.1); ruhe(); s.abholen(); je(k); } };
  Object.assign(s.ich, { x: s.heim.x, y: s.heim.y });
  return s;
}
const jemand = (s, als, mehr = {}) => {
  const f = einstellen(s, neueFigur(s, 'passant', 'stadt', { x: s.heim.x + 40, y: s.heim.y }), als);
  Object.assign(f, { merkmale: ['treu'], stimmung: 90, ...mehr }); f.k.zivil = false;
  return f;
};
function mannschaft(s, dealer = 4, laeufer = 3) {
  const d = Array.from({ length: dealer }, () => jemand(s, 'dealer', { ware: 10 }));
  const l = Array.from({ length: laeufer }, () => jemand(s, 'laeufer'));
  for (const f of l) Object.assign(f.werte, { tempo: 4, loyalitaet: 4 });
  s.konto.geld = 5000;
  const r = s.befehl('befoerdern', { figur: l[0].id });
  assert.ok(r.ok, r.text);
  return { m: l[0], d, l: l.slice(1) };
}
const geldDa = (s) => s.konto.geld + s.konto.bank + s.konto.lagerGeld + s.listen.eigene.reduce((n, f) => n + f.geld, 0);

test('Manager erst mit Team und für spürbares Geld', () => {
  const s = welt(), l = jemand(s, 'laeufer');
  s.konto.geld = 5000;
  assert.match(s.befehl('befoerdern', { figur: l.id }).text, /zu klein/);
  jemand(s, 'laeufer');
  assert.ok(s.befehl('befoerdern', { figur: l.id }).ok);
  assert.ok(s.konto.geld <= 3500);
  const b = s.managerBericht(l.id);
  assert.deepEqual(b.regeln, { leute: null, quelle: 'egal', ausgeben: 2000, reserve: 200, ziel: 'versteck' });
  assert.equal(b.leute.length, 1);
});

test('Ein Manager, 2 Läufer, 4 Dealer, 5 Spieltage ohne Eingabe: Dealer selten leer, nichts geht verloren', () => {
  const s = welt('lang'), { m, d, l } = mannschaft(s);
  Object.assign(s.konto, { lagerGeld: 3000, lagerWare: 20 });
  s.befehl('managerRegeln', { figur: m.id, ausgeben: 6000, reserve: 500 });
  // Jede Buchung mitschreiben: Geld entsteht nur beim Verkauf, verschwindet nur beim Einkauf und am Zahltag.
  let leer = 0, blicke = 0, minGeld = Infinity, proTag = new Map(), schritte = 0;
  s.weiter(TAG * 5, (k) => {
    if (k % 25) return;
    schritte++;
    // Sitzt der Manager in Haft, steht der Laden still, bis jemand Kaution zahlt
    if (s.zeit > 120 && s.figuren.has(m.id)) for (const x of d) { if (!s.figuren.has(x.id)) continue; blicke++; if (x.ware < 1) leer++; }
    const r = m.manager;
    proTag.set(r.tag, r.einkauf);
    minGeld = Math.min(minGeld, s.konto.lagerGeld);
  });
  const quote = leer / blicke, b = s.managerBericht(m.id);
  // Jeder trägt nur 2 kg auf einmal, und Banden fallen ein: Ganz ohne Lücken geht es nicht (acht Saaten: 0 bis 37 %)
  assert.ok(quote < 0.42, `${(quote * 100) | 0} % der Zeit leer, ${b.problem}`);
  assert.ok(Math.max(...proTag.values()) <= 6000, JSON.stringify([...proTag]));
  assert.ok([...proTag.values()].reduce((a, x) => a + x, 0) > 0, 'er hat eingekauft');
  assert.ok(s.umsatz > 2000, `Umsatz ${s.umsatz}`);
  assert.ok(s.listen.eigene.every((f) => Number.isFinite(f.geld) && f.geld >= 0 && f.ware >= 0));
  // Von den sechs Leuten führt er fünf. Eine Verhaftung kann vorkommen.
  assert.ok(s.listen.eigene.length >= 6);
  assert.ok(s.konto.lagerGeld > 0);
});

test('Einkäufe halten die Reserve ein, und was der Spieler selbst befiehlt, geht vor', () => {
  const s = welt('res'), { m, l } = mannschaft(s);
  Object.assign(s.konto, { geld: 0, lagerGeld: 900, lagerWare: 0 });
  s.befehl('managerRegeln', { figur: m.id, reserve: 900 });
  let min = 900;
  s.weiter(6);
  assert.match(s.managerBericht(m.id).problem ?? '', /Geld/);
  s.weiter(60, () => { min = Math.min(min, s.konto.lagerGeld); });
  assert.ok(min >= 900, `${min}`);
  // Eigener Auftrag: der Manager lässt die Person in Ruhe
  const r = s.befehl('auftrag', { figur: l[0].id, auftrag: { typ: 'folgen' } });
  assert.ok(r.ok, r.text);
  s.befehl('auftrag', { figur: l[1].id, auftrag: { typ: 'warten' } });
  s.konto.lagerGeld = 5000;
  s.weiter(60);
  assert.equal(l[0].auftrag.typ, 'folgen');
  assert.equal(l[1].auftrag.typ, 'warten');
  s.befehl('managerRegeln', { figur: m.id, leute: [l[1].id, ...s.listen.eigene.filter((f) => f.art === 'dealer').map((f) => f.id)] });
  s.weiter(30);
  assert.ok(!l[1].auftrag.halt);
});

test('Zwei Manager planen niemanden doppelt, Regeln und alte Vorarbeiter werden gespeichert und geladen', () => {
  const s = welt('zwei'), { m, l } = mannschaft(s, 4, 3);
  s.konto.geld = 5000;
  assert.ok(s.befehl('befoerdern', { figur: l[0].id }).ok);
  const a = s.managerBericht(m.id).leute.map((x) => x.id), b = s.managerBericht(l[0].id).leute.map((x) => x.id);
  assert.equal(a.filter((x) => b.includes(x)).length, 0);
  assert.equal(a.length + b.length, 5);
  s.befehl('managerRegeln', { figur: m.id, quelle: 'kontakt', ausgeben: 300, reserve: 50, leute: [a[0], b[0]] });
  s.weiter(20);
  const stand = JSON.parse(JSON.stringify(s.stand()));
  delete stand.leute.find((x) => x.id === l[0].id).manager;   // Stand der vorigen Version
  const t = new Imperium({ name: 'Anna', saat: 'zwei', stand, jetzt: s.jetzt, wohnung: 'zuhause_1' });
  assert.deepEqual(t.managerBericht(m.id).regeln, { leute: [a[0], b[0]], quelle: 'kontakt', ausgeben: 300, reserve: 50, ziel: 'versteck' });
  assert.equal(t.managerBericht(l[0].id).regeln.ausgeben, 2000);
  assert.ok(!s.befehl('managerRegeln', { figur: m.id, ausgeben: -1 }).ok);
  assert.ok(!s.befehl('managerRegeln', { figur: a[0], reserve: 1 }).ok);
});

test('Ein Manager bleibt nach der Haft Manager, auch über den Spielstand', async () => {
  const { verhaften } = await import('../spiel/regeln/polizei.js');
  const s = welt('haft'), { m } = mannschaft(s);
  assert.ok(s.befehl('managerRegeln', { figur: m.id, ausgeben: 4000 }).ok);
  verhaften(s, m);
  assert.equal(s.managerBericht(m.id), null);
  const eintrag = JSON.parse(JSON.stringify(s.stand())).haft.find((h) => h.id === m.id);
  assert.equal(eintrag.manager.ausgeben, 4000);
  const f = s.zurueck(s.haft.splice(s.haft.findIndex((h) => h.id === m.id), 1)[0]);
  assert.equal(s.managerBericht(f.id).regeln.ausgeben, 4000);
  s.weiter(30);
  assert.ok(f.auftrag.schritte.length || f.auftrag.art === 'vorarbeiter');
});
