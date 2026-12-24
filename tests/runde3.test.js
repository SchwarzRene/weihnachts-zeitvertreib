// Runde 3: gemeldete Fehler und fehlende Regeln.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Imperium } from '../spiel/regeln/imperium.js';
import { neueFigur } from '../spiel/regeln/figuren.js';
import { einstellen } from '../spiel/regeln/handlungen.js';
import { rivale } from '../spiel/regeln/gefahr.js';
import { NAMEN } from '../spiel/leute/geschichten.js';
import { TAG } from '../spiel/regeln/werte.js';
import { AUF_EINMAL, LIEFERANTEN } from '../spiel/handel/markt.js';
import { KARTEN } from '../spiel/stadt/welt.js';
import { laerm, polizist } from '../spiel/regeln/polizei.js';
import { Raumzeit, TAKT } from '../spiel/regeln/raumzeit.js';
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
  s.waffen.pistole = 0;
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

test('Nach der Wache behält ein Dealer den Namen', () => {
  const s = welt(), f = jemand(s, 'dealer'), name = f.name, id = f.id;
  s.festnehmen(id);
  assert.equal(s.haft[0].name, name);
  assert.equal(s.zurueck(s.haft.splice(0, 1)[0]).name, name);
});

test('Kaputte Stände: „Polizeiwache“ bekommt wieder einen passenden Namen', () => {
  const s = welt(), a = jemand(s, 'dealer'), b = jemand(s, 'laeufer'), c = jemand(s, 'kaempfer');
  a.name = b.name = 'Polizeiwache'; a.aussehen = 'passant_a'; // Frau
  s.festnehmen(c.id); s.haft[0].name = 'Polizeiwache';
  const stand = JSON.parse(JSON.stringify(s.stand()));
  const t = welt('r3', { stand }), namen = [a.id, b.id].map((id) => t.figuren.get(id).name).concat(t.haft[0].name);
  for (const n of namen) assert.ok(NAMEN.vor.includes(n), n);
  assert.equal(NAMEN.vor.indexOf(namen[0]) % 2, 1, 'Frauenname');
  assert.deepEqual(welt('r3', { stand }).figuren.get(a.id).name, namen[0], 'bei jedem Laden derselbe');
});

test('Vorladung: drei Spieltage Zeit, der Rest steht dabei', () => {
  const s = welt(), tage = (w, n) => { for (let i = 0; i < n; i++) { w.vor(TAG * 1000); w.weiter(2); } };
  s.fahren._neueVorladung(100, 'geblitzt');
  const v = s.fahren.vorladungen[0];
  assert.equal(v.frist, 3);
  tage(s, 2);
  assert.ok(!v.ueberfaellig && v.frist > 0.9 && v.frist < 1.01, `${v.frist}`);
  const t = welt('r3', { stand: JSON.parse(JSON.stringify(s.stand())) });
  t.weiter(2);
  assert.ok(t.fahren.vorladungen[0].frist > 0.9 && !t.fahren.vorladungen[0].ueberfaellig);
  tage(s, 2);
  assert.ok(v.ueberfaellig && v.frist === 0);
});

test('Absage beim Anheuern: absage steht in der Antwort, sonst nicht', () => {
  const s = welt(), p = neueFigur(s, 'passant', 'stadt', beiMir(s, 30), { boese: true });
  s.konto.geld = 5000;
  const e = s.moeglich(p.id).find((x) => x.befehl === 'anheuern');
  assert.ok(!e.gesperrt, 'man darf fragen');
  const r = s.befehl('anheuern', e.daten);
  assert.deepEqual([r.ok, r.absage], [false, true]); assert.ok(r.text);
  // Schon vergeben ist auch eine Absage.
  p.boese = false; s.bewohner.vergeben = () => 'Ben';
  assert.equal(s.befehl('anheuern', e.daten).absage, true);
  // Zu wenig Geld ist keine: Da braucht es den Text.
  s.konto.geld = 0;
  const arm = s.befehl('anheuern', e.daten);
  assert.ok(!arm.ok && !arm.absage);
});

test('Ansprechen: eigene Leute, Passanten, Bewohner und Mannschaften bleiben stehen und schauen her', () => {
  const s = welt();
  s.weiter(1);
  const weit = beiMir(s, 900), lauf = (f) => ({ x: f.x, y: f.y });
  const eigener = jemand(s, 'laeufer');
  eigener.auftrag = { typ: 'liste', schritte: [{ handlung: 'holen', was: 'geld', ziel: { ort: 'polizei' } }], i: 0 };
  const bummler = neueFigur(s, 'passant', 'stadt', beiMir(s, -60), { auftrag: { typ: 'bummeln' } }), heimP = beiMir(s, -900);
  bummler.plan = { heim: heimP, arbeit: heimP, freizeit: heimP, abend: heimP };
  // Bewohner kommen und gehen: erst nehmen, wenn er dran ist.
  const bewohner = () => [...s.figuren.values()].find((f) => f.nr !== undefined);
  for (const wer of [() => eigener, () => bummler, bewohner]) {
    const f = wer();
    assert.ok(f, 'jemand ist da');
    Object.assign(f, { x: s.ich.x + (f === eigener ? 60 : f === bummler ? -60 : 30), y: s.ich.y + 20 });
    f.k.pfad.length = 0; f.k.ruhe = 0; f.k.ziel = null;
    assert.ok(s.befehl('ansprechen', { figur: f.id }).ok, f.art);
    const vorher = lauf(f);
    for (let i = 0; i < 4; i++) { s.weiter(9); s.befehl('ansprechen', { figur: f.id }); }
    assert.deepEqual(lauf(f), vorher, `${f.art} ${f.nr ?? ''} läuft weg`);
    assert.equal(f.animation, 'stehen');
    assert.equal(f.richtung, f.x > s.ich.x ? 'links' : 'rechts');
    assert.ok(f.k.gespraechBis - s.zeit <= 30);
    assert.ok(s.befehl('gespraechEnde', { figur: f.id }).ok);
    // Danach geht es weiter.
    if (f === eigener) { s.weiter(8); assert.notDeepEqual(lauf(f), vorher); }
  }
  // Aus der Ferne hält man niemanden an.
  const fern = jemand(s, 'laeufer'); Object.assign(fern, weit);
  assert.ok(!s.befehl('ansprechen', { figur: fern.id }).ok); assert.ok(!(fern.k.gespraechBis > s.zeit));
  // Höchstens 30 Sekunden ohne Erneuerung.
  s.befehl('ansprechen', { figur: eigener.id }); s.weiter(31); assert.ok(!(eigener.k.gespraechBis > s.zeit));
});

test('Ansprechen: auch das Gesicht einer Mannschaft bleibt stehen', () => {
  const s = welt(), f = neueFigur(s, 'passant', 'stadt', beiMir(s, 40), { mannschaft: 'm1' });
  s.befehl('ansprechen', { figur: f.id });
  const v = { x: f.x, y: f.y };
  for (let i = 0; i < 40; i++) s.bewohner.laufen(f, 0.1, beiMir(s, 500), 60);
  assert.deepEqual({ x: f.x, y: f.y }, v);
});

test('Fällig: Miete mit festem Termin, Bußgeld, Löhne, Raten; dringendstes zuerst, mit Befehl', () => {
  const s = welt();
  const miete = () => s.faellig().find((x) => x.id === 'miete');
  assert.deepEqual([miete().betrag, miete().befehl, Math.ceil(miete().inTagen)], [120, 'mieteZahlen', 4]);
  const f = jemand(s, 'laeufer', { lohn: 40 });
  s.fahren._neueVorladung(100, 'geblitzt');
  s.finanzen.kredite.push({ id: 'k1', art: 'hai', betrag: 500, rest: 550, zins: 0.25, rate: 500, tageRest: 3, verpasst: 0 });
  const l = s.faellig();
  assert.deepEqual(l.map((x) => x.id.split('-')[0]).sort(), ['bussgeld', 'kredit', 'lohn', 'miete']);
  assert.deepEqual([...l].sort((a, b) => a.inTagen - b.inTagen), l);
  for (const x of l) assert.ok(x.titel && x.betrag > 0 && x.inTagen >= 0 && x.befehl && typeof x.daten === 'object', JSON.stringify(x));
  s.konto.geld = 1000;
  assert.ok(s.befehl('lohnZahlen', {}).ok); assert.equal(s.konto.geld, 960); assert.ok(!s.faellig().some((x) => x.id === 'lohn'));
  s.weiter(1);
  const vorher = miete().inTagen;
  assert.ok(s.befehl('mieteZahlen', {}).ok); assert.equal(s.konto.geld, 840);
  assert.ok(miete().inTagen > vorher + 3);
  assert.equal(f.vorab, 40);
  const t = welt('r3', { stand: JSON.parse(JSON.stringify(s.stand())) });
  assert.deepEqual(t.miete, s.miete);
});

test('Miete nicht bezahlt: erst eine Mahnung, dann holt der Vermieter das Geld; ältere Stände fangen neu an', () => {
  const s = welt(), tag = () => { s.vor((1 - s.konto.tageszeit) * TAG * 1000 + 200); s.weiter(1); };
  Object.assign(s.konto, { geld: 500, bank: 0 });
  for (let i = 0; i < 4; i++) tag();
  assert.ok(s.texte.some((t) => t.includes('überfällig'))); assert.equal(s.konto.geld, 500);
  tag();
  assert.equal(s.konto.geld, 350); assert.equal(s.faellig().find((x) => x.id === 'miete').betrag, 120);
  const stand = JSON.parse(JSON.stringify(s.stand())); delete stand.miete; stand.konto.tag = 40;
  assert.deepEqual(welt('r3', { stand }).miete, { tag: 43, betrag: 120, mahnung: 0 });
});

// --- Raumzeit ---

const STUNDE = 3600000;
/** Ein Raum mit gemeinsamem Speicher und Geräten, deren Uhren verschieden gehen. */
function raum(welt = new Map()) {
  let echt = 1.8e12;
  const da = new Map();
  const vor = (ms, schritt = 1000) => { for (let i = 0; i < ms; i += schritt) { echt += schritt; for (const g of da.values()) if (!g.verdeckt) { g.uhr.schlag(); g.uhr.pflegen(); g.pruefen(); } } };
  const rein = (name, falsch = 0, stand = null) => {
    const netz = { bereit: true, namen: new Map(), welt, speichern: (n, w) => welt.set(n, w) };
    const g = { name, netz, verdeckt: false, falsch, gesehen: 0 };
    g.uhr = new Raumzeit(netz, () => echt + g.falsch);
    g.pruefen = () => { const t = g.uhr.jetzt(); assert.ok(t >= g.gesehen, `${name} läuft rückwärts um ${g.gesehen - t}`); g.gesehen = t; return t; };
    g.uhr.beginnen(stand);
    for (const [n, a] of da) { a.netz.namen.set(name, name); netz.namen.set(n, n); }
    da.set(name, g);
    g.uhr.schlag(); g.uhr.pflegen(); g.pruefen();
    for (const a of da.values()) if (!a.verdeckt) a.uhr.pflegen();
    g.uhr.pflegen(); g.pruefen();
    return g;
  };
  const raus = (...namen) => {
    const staende = namen.map((n) => { const g = da.get(n); g.uhr.schreiben(); return { raumzeit: Math.round(g.pruefen()) }; });
    for (const n of namen) { da.delete(n); for (const a of da.values()) a.netz.namen.delete(n); }
    return staende[0];
  };
  return { welt, vor, rein, raus, da };
}

test('Raumzeit: allein und im Raum steht sie, solange niemand da ist', () => {
  const r = raum(), a = r.rein('Anna'), start = a.pruefen();
  r.vor(60000);
  assert.ok(Math.abs(a.pruefen() - start - 60000) <= 1000);
  const stand = r.raus('Anna');
  r.vor(5 * STUNDE, STUNDE);
  const b = r.rein('Anna', 0, stand);
  assert.ok(Math.abs(b.pruefen() - stand.raumzeit) <= 1000, `${b.pruefen() - stand.raumzeit}`);
});

test('Raumzeit: mehrere gehen zugleich, wer als Erster wiederkommt, macht dort weiter', () => {
  const r = raum(), a = r.rein('Anna'), b = r.rein('Ben');
  r.vor(100000);
  assert.ok(Math.abs(a.pruefen() - b.pruefen()) <= 1000);
  const ende = a.pruefen();
  r.raus('Anna', 'Ben');
  r.vor(STUNDE, 60000);
  const c = r.rein('Cem'); // neu, ohne eigenen Stand
  assert.ok(Math.abs(c.pruefen() - ende) <= 1000);
});

test('Raumzeit: Neuladen in Sekunden und falsche Geräteuhren ändern nichts', () => {
  const r = raum(), a = r.rein('Anna', 26 * STUNDE); // Uhr geht einen Tag vor
  r.vor(45000);
  const b = r.rein('Ben', -3 * STUNDE); // drei Stunden nach
  assert.ok(Math.abs(a.pruefen() - b.pruefen()) <= 2000, `${a.pruefen() - b.pruefen()}`);
  r.vor(40000);
  for (let i = 0; i < 5; i++) {
    const vorher = b.pruefen(), stand = r.raus('Ben');
    r.vor(3000);
    const neu = r.rein('Ben', -3 * STUNDE, stand);
    assert.ok(neu.pruefen() >= vorher && Math.abs(neu.pruefen() - a.pruefen()) <= 2000);
    Object.assign(b, neu);
  }
  // Jemand stellt mitten im Spiel die Uhr zurück oder vor.
  a.falsch -= 10 * STUNDE; r.vor(5000); a.pruefen();
  a.falsch += 10 * STUNDE; r.vor(5000); a.pruefen();
});

test('Raumzeit: ein alter Raum ohne reich:takt läuft mit der echten Zeit weiter, ein verdeckter Reiter steht', () => {
  const r = raum(new Map([['reich:partie', { start: 1.7e12 }]])), a = r.rein('Anna');
  assert.ok(Math.abs(a.pruefen() - 1.8e12) <= 2000);
  assert.ok(r.welt.has(TAKT), 'ab jetzt gibt es ihn');
  a.verdeckt = true; r.vor(2 * STUNDE, 60000);
  const still = a.pruefen();
  assert.ok(still - 1.8e12 <= 8000);
  a.verdeckt = false; a.uhr.schlag(); a.uhr.pflegen();
  assert.ok(a.pruefen() - still <= 1000);
  r.vor(10000);
  assert.ok(Math.abs(a.pruefen() - still - 10000) <= 1500);
});

test('Raumzeit: ein Imperium rechnet nur mit ihr, Pausen bringen keinen neuen Tag', () => {
  const r = raum(), a = r.rein('Anna');
  const s = new Imperium({ name: 'Anna', saat: 'rz', jetzt: a.uhr.jetzt }), uhr = s.uhr;
  const stand = r.raus('Anna');
  r.vor(30 * STUNDE, STUNDE);
  const b = r.rein('Anna', 0, stand), t = new Imperium({ name: 'Anna', saat: 'rz', jetzt: b.uhr.jetzt, stand: JSON.parse(JSON.stringify(s.stand())) });
  assert.ok(Math.abs(t.uhr - uhr) < 0.02, `${t.uhr - uhr}`);
});

// --- Lärm und Polizei ---

test('Drei bis fünf Schüsse am Tag im Zentrum: 6 bis 12 Hitze, die Streife kommt 15 bis 40 s nach dem Anruf', () => {
  for (let k = 0; k < 6; k++) {
    const s = welt(`l${k}`), p = s.punktIn('zentrum'), schuesse = 3 + (k % 3);
    Object.assign(s.ich, { karte: 'stadt', x: p.x, y: p.y });
    s.weiter(5);
    const vorher = s.hitze.get('zentrum');
    let i = 0, ruf = null, da = null;
    s.weiter(60, () => {
      if (i % 10 === 0 && i < schuesse * 10) laerm(s, p.x, p.y, 1, true);
      if (ruf === null && s.einsaetze.length) ruf = i / 10;
      else if (ruf !== null && da === null && !s.einsaetze.length) da = i / 10;
      i++;
    });
    const plus = s.hitze.get('zentrum') - vorher;
    assert.ok(plus >= 5.5 && plus <= 12.01, `Hitze +${plus} bei ${schuesse} Schüssen`);
    assert.ok(ruf !== null && da - ruf >= 13.5 && da - ruf <= 41, `Anruf ${ruf}, da ${da}`);
  }
});

test('Bedroht dich ein Räuber neben der Polizei, geht sie dazwischen', () => {
  const s = welt('pz'), p = s.punktIn('zentrum');
  Object.assign(s.ich, { karte: 'stadt', x: p.x, y: p.y });
  polizist(s, beiMir(s, 90), { typ: 'verteidigen' });
  const r = neueFigur(s, 'raeuber', 'stadt', beiMir(s, 30));
  r.auftrag = { typ: 'angriff', ziel: 'ich' }; r.k.bis = s.zeit + 60; r.k.folgtAb = 1; r.k.zugriff = 0; // er ist schon dran
  s.weiter(2);
  assert.ok(s.texte.some((t) => t.includes('dazwischen')), s.texte.join('|'));
  assert.ok(!s.texte.some((t) => t.includes('geraubt')));
});

test('Angreifen mit nur besessener Waffe: sie wird gezogen, keine Meldung über eine fehlende', () => {
  const s = welt(), r = rivale(s, 'vipern', beiMir(s, 120), { typ: 'wache', viertel: 'markt' });
  s.waffen.pistole = 1;
  assert.ok(!s.moeglich(r.id).find((x) => x.befehl === 'angreifen').gesperrt);
  const a = s.befehl('angreifen', { figur: r.id });
  assert.ok(a.ok, a.text);
  assert.equal(s.ich.waffe, 'pistole'); assert.equal(s.waffen.pistole, 0);
  const d = jemand(s, 'dealer');
  assert.match(s.befehl('auftrag', { figur: d.id, auftrag: { typ: 'angreifen', figur: r.id } }).text, /hat keine Waffe\. Gib zuerst/);
});

// --- Gemeldete Fehler aus Runde 1 ---

/** Wie die Oberfläche einen Knopf wiedererkennt. */
const knoepfe = (l) => l.filter((e) => !['praemie', 'wareKaufen', 'einkaufen'].includes(e.befehl) || e.daten.lager).map((e) => `${e.befehl}|${e.regler ? e.text.replace(/\s*\([^)]*\)$/, '') : e.text}`);
const doppelt = (l) => l.filter((x, i) => l.indexOf(x) !== i);

test('Kein Knopf und kein Ziel doppelt, sonst wachsen die Listen in den Menüs', () => {
  const s = welt(), f = jemand(s, 'arbeiter');
  s.konto.geld = 1e6; s.konto.bank = 1e7;
  const [erster] = KARTEN.stadt.bauplaetze, plaetze = KARTEN.stadt.bauplaetze.filter((b) => b.viertel === erster.viertel).slice(0, 3);
  assert.ok(plaetze.length > 1);
  for (const p of plaetze) s.bauten.set(p.id, { art: 'lager', besitzer: 'ich', stufe: 1, fertigIn: 0 });
  Object.assign(s.ich, { karte: 'stadt', x: erster.x, y: erster.y });
  for (const id of [f.id, 'radio', 'pirat', 'versteck', 'ich']) assert.deepEqual(doppelt(knoepfe(s.moeglich(id))), [], id);
  for (const h of s.handlungenFuer(f.id)) assert.deepEqual(doppelt(h.ziele.map((z) => `${z.id}-${z.schritt?.was ?? ''}`)), [], h.handlung);
});

test('Schnee anbieten geht selbst oder durch einen Dealer', () => {
  const s = welt(), d = jemand(s, 'dealer'), p = neueFigur(s, 'passant', 'stadt', beiMir(s, 30));
  p.k.zivil = false; s.konto.ware = 5; d.ware = 5;
  const e = s.moeglich(p.id).find((x) => x.befehl === 'verkaufenAn');
  assert.ok(e.schickbar && e.schritt, JSON.stringify(e));
  const r = s.befehl('auftrag', { figur: d.id, auftrag: { typ: 'liste', schritte: [e.schritt] } });
  assert.ok(r.ok, r.text);
});

test('Im Eckladen Esperanza kann man arbeiten', () => {
  const s = welt(), o = KARTEN.stadt.orte.eckladen_9;
  Object.assign(s.ich, { karte: 'stadt', x: o.x, y: o.y });
  const e = s.moeglich('eckladen_9').find((x) => x.befehl === 'arbeiten');
  assert.ok(e && !e.gesperrt);
  assert.ok(s.befehl('arbeiten', {}).ok);
  const bank = s.konto.bank;
  s.weiter(45);
  assert.ok(s.konto.bank > bank);
});

// --- Langsamerer Anfang ---

test('Am Kontakt gibt es wenig: höchstens 2 kg auf einmal und kaum 6 kg Nachschub am Tag', () => {
  const s = welt();
  assert.ok(LIEFERANTEN.hafen.max <= 40 && LIEFERANTEN.hafen.nach <= 60);
  assert.ok(s.markt.einkauf('hafen', 500).moeglich <= LIEFERANTEN.hafen.max);
  assert.equal(AUF_EINMAL, 20);
});

test('Von Hand verkauft man höchstens 200 g auf einmal', () => {
  const s = welt('hv');
  for (let i = 0; i < 30; i++) {
    const p = neueFigur(s, 'passant', 'stadt', beiMir(s, 30));
    p.k.zivil = false; s.konto.ware = 10;
    s.befehl('verkaufenAn', { figur: p.id });
    assert.ok(s.konto.ware >= 8, `${10 - s.konto.ware} Pakete`);
    s.figuren.delete(p.id);
  }
});

test('imperium.zeitFaktor ist der eine Regler für das Tempo der Dealer', () => {
  const umsatz = (faktor) => {
    const s = welt('zf'), d = jemand(s, 'dealer', { ware: 400 });
    if (faktor) s.zeitFaktor = faktor;
    s.befehl('auftrag', { figur: d.id, auftrag: { typ: 'verkaufen', viertel: 'markt' } });
    s.weiter(400);
    return s.umsatz;
  };
  const halb = umsatz(0.4), normal = umsatz(), doppelt = umsatz(2);
  assert.ok(halb < normal && normal < doppelt, `${halb} ${normal} ${doppelt}`);
});
