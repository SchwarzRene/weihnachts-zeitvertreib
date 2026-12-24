import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { neueFigur } from '../spiel/regeln/figuren.js';
import { angriff } from '../spiel/regeln/kampf.js';
import { laerm, polizist } from '../spiel/regeln/polizei.js';
import { rivale } from '../spiel/regeln/gefahr.js';
import { wuerfel } from '../spiel/geld/bank.js';

function welt(saat) {
  let n = 0, t = 1.7e12;
  const s = new Imperium({ name: 'Anna', saat, zufall: () => wuerfel(`${saat}${n++}`), jetzt: () => t });
  Object.assign(s, { naechsterRaub: 1e9, naechstesEreignis: 1e9, razziaAb: 1e9, steuerAb: 1e9, kontrolleAb: 0, schutzBis: 0, dabei: true });
  for (const f of [...s.figuren.values()]) if (f.art !== 'passant') s.figuren.delete(f.id);
  s.texte = [];
  s.weiter = (sek, je = () => {}) => { for (let k = 0; k < sek * 10; k++) { t += 100; je(); s.tick(0.1, { dx: 0, dy: 0 }); s.naechstesEreignis = 1e9; for (const a of s.abholen()) if (a.typ === 'meldung') s.texte.push(a.text); } };
  return s;
}
const beiMir = (s, dx) => ({ karte: 'stadt', x: s.ich.x + dx, y: s.ich.y });

test('Die Polizei geht dazwischen, wenn der Spieler angegriffen wird', () => {
  let geflohen = 0;
  for (let i = 0; i < 12; i++) {
    const s = welt(`h${i}`), p = polizist(s, beiMir(s, 120), { typ: 'streife' }), leben = s.ich.leben;
    const r = i % 2 ? rivale(s, 'vipern', beiMir(s, 60), { typ: 'angriff', figur: 'ich' }, { waffe: 'pistole' }) : neueFigur(s, 'raeuber', 'stadt', beiMir(s, 60), { waffe: 'pistole', auftrag: { typ: 'rauben', ziel: 'ich' } });
    angriff(s, r, s.ich);
    assert.equal(p.k.hilft.id, r.id);
    if (r.auftrag.typ === 'abzug') geflohen++;
    s.weiter(40);
    assert.ok(!s.figuren.has(r.id) || r.auftrag.typ === 'abzug' || r.leben < r.maxLeben || p.leben < 100, `${i}: niemand hat eingegriffen`);
    assert.ok(s.texte.some((t) => t.includes('dazwischen')) && s.konto.fahndung < 20 && leben > 0);
  }
  assert.ok(geflohen > 1 && geflohen < 11);
});

test('Weit weg oder selbst gesucht: niemand hilft', () => {
  const s = welt('w'), p = polizist(s, beiMir(s, 60), { typ: 'streife' }), r = neueFigur(s, 'raeuber', 'stadt', beiMir(s, 40), { waffe: 'pistole', auftrag: { typ: 'rauben', ziel: 'ich' } });
  s.polizeiAlarm = s.zeit + 30; angriff(s, r, s.ich); assert.ok(!p.k.hilft);
  s.polizeiAlarm = 0; p.x += 2000; angriff(s, r, s.ich); assert.ok(!p.k.hilft);
});

function kontrollen(ware) {
  let n = 0, blicke = 0;
  for (let i = 0; i < 12; i++) {
    const s = welt(`k${i}`), p = polizist(s, beiMir(s, 60), { typ: 'streife' });
    s.konto.ware = ware; s.konto.fahndung = 0;
    const start = s.zeit;
    s.weiter(12, () => { if (!p.k.jagd) { p.x = s.ich.x + 60; p.y = s.ich.y; } else assert.ok(!ware || ware < 10 || s.zeit - start > 3.5, 'erst der Blick, dann die Kontrolle'); });
    if (s.texte.some((t) => t.includes('mustert'))) blicke++;
    if (s.texte.some((t) => t.includes('Kontrolle!'))) n++;
  }
  return [n, blicke];
}
test('Viel Ware neben einem Beamten: erst ein Blick, dann droht die Kontrolle', () => {
  const [wenig, ohne] = kontrollen(2), [viel, mit] = kontrollen(15);
  assert.equal(ohne, 0); assert.equal(mit, 12);
  assert.ok(viel >= 5 && viel > wenig, `${viel} gegen ${wenig}`);
});

test('Eine Schießerei heizt das Viertel auf, aber nur begrenzt', () => {
  const s = welt('l'), p = s.punktIn('markt'), vorher = s.hitze.get('markt');
  for (let i = 0; i < 60; i++) laerm(s, p.x, p.y, 2);
  const plus = s.hitze.get('markt') - vorher;
  assert.ok(plus > 3 && plus <= 12.01, `${plus}`);
  for (const e of s.einsaetze) assert.ok(e.ab - s.zeit <= 48);
});
