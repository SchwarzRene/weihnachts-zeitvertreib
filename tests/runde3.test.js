// Runde 3: gemeldete Fehler und fehlende Regeln.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { neueFigur } from '../spiel/regeln/figuren.js';
import { einstellen } from '../spiel/regeln/handlungen.js';
import { rivale } from '../spiel/regeln/gefahr.js';
import { wuerfel } from '../spiel/geld/bank.js';

function welt(saat = 'r3', mehr = {}) {
  let n = 0, t = 1.8e12;
  const s = new Imperium({ name: 'Anna', saat, zufall: () => wuerfel(`${saat}${n++}`), jetzt: () => t, wohnung: 'zuhause_1', ...mehr });
  Object.assign(s, { naechsterRaub: 1e9, naechstesEreignis: 1e9, razziaAb: 1e9, steuerAb: 1e9, kontrolleAb: 1e9, schutzBis: 0 });
  s.texte = [];
  s.vor = (ms) => { t += ms; };
  s.weiter = (sek, je = () => {}) => { for (let k = 0; k < sek * 10; k++) { t += 100; je(); s.tick(0.1, { dx: 0, dy: 0 }); s.naechstesEreignis = 1e9; for (const a of s.abholen()) if (a.typ === 'meldung') s.texte.push(a.text); } };
  return s;
}
const beiMir = (s, dx) => ({ karte: 'stadt', x: s.ich.x + dx, y: s.ich.y });
const jemand = (s, als, mehr = {}) => { const f = einstellen(s, neueFigur(s, 'passant', 'stadt', { x: s.ich.x + 40, y: s.ich.y }), als); Object.assign(f, { merkmale: [], ...mehr }); f.k.zivil = false; return f; };
const zuHause = (s) => { s.ich.x = s.heim.x; s.ich.y = s.heim.y; };

test('Angreifen mit Pistole in der Hand: man kann selbst, und niemand verlangt von mir eine Waffe', () => {
  const s = welt(), f = jemand(s, 'laeufer'), r = rivale(s, 'vipern', beiMir(s, 120), { typ: 'wache', viertel: 'markt' });
  s.ich.waffe = 'pistole';
  const e = s.moeglich(r.id).find((x) => x.befehl === 'angreifen');
  assert.ok(e && !e.gesperrt && e.schickbar, JSON.stringify(s.moeglich(r.id)));
  // Wer geschickt wird, braucht selbst eine: Der Grund sagt, wem sie fehlt.
  const h = s.handlungenFuer(f.id).find((x) => x.handlung === 'angreifen');
  assert.equal(h.gesperrt, `${f.name} hat keine Waffe. Gib zuerst eine.`);
  const a = s.befehl('angreifen', { figur: r.id });
  assert.ok(a.ok, a.text);
  assert.ok(s.abholen().some((x) => x.typ === 'schuss'), 'es wird geschossen');
  s.ich.waffe = 'keine';
  assert.match(s.moeglich(r.id).find((x) => x.befehl === 'angreifen').gesperrt, /Du hast keine Waffe/);
  s.ich.waffe = 'pistole'; r.x = s.ich.x + 900;
  assert.match(s.befehl('angreifen', { figur: r.id }).text, /näher/);
});

test('Zu Hause lässt sich jede Waffe nehmen und ablegen', () => {
  const s = welt();
  Object.assign(s.waffen, { messer: 1, pistole: 1, mp: 1 });
  zuHause(s);
  const da = () => s.moeglich(s.heim.tuer).filter((e) => e.befehl === 'waffeGeben' && !e.gesperrt);
  assert.deepEqual(da().map((e) => e.daten.waffe).sort(), ['messer', 'mp', 'pistole']);
  assert.deepEqual(s.moeglich('versteck').filter((e) => e.befehl === 'waffeGeben').map((e) => e.text), ['Messer nehmen', 'Pistole nehmen', 'Maschinenpistole nehmen']);
  for (const w of ['messer', 'pistole', 'mp']) {
    const e = da().find((x) => x.daten.waffe === w);
    assert.ok(s.befehl(e.befehl, e.daten).ok);
    assert.equal(s.ich.waffe, w);
    const weg = da().find((x) => x.daten.waffe === 'keine');
    assert.match(weg.text, /ablegen/);
    assert.ok(s.befehl(weg.befehl, weg.daten).ok);
    assert.equal(s.ich.waffe, 'keine'); assert.equal(s.waffen[w], 1);
  }
});
