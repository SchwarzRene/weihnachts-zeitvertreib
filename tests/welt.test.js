import test from 'node:test';
import assert from 'node:assert/strict';
import { FELD, KARTEN, BODEN, GEBAEUDE, blockiert, viertelBei, weg, zufallspunkt, freieSicht, bodenBei, strassenweg, strassenpunkt, untergrund, ampelPhase } from '../spiel/stadt/welt.js';

let saat = 7;
const zufall = () => ((saat = (saat * 16807) % 2147483647) / 2147483647);
const laenge = (von, w) => w.reduce(([s, a], b) => [s + Math.hypot(a.x - b.x, a.y - b.y), b], [0, von])[0];

for (const [id, karte] of Object.entries(KARTEN)) {
  test(`${id}: Boden hat die richtige Größe und bekannte Zeichen`, () => {
    assert.equal(karte.boden.length, karte.hoehe);
    for (const z of karte.boden) {
      assert.equal(z.length, karte.breite);
      for (const c of z) assert.ok(BODEN[c], `Zeichen ${c}`);
    }
  });

  test(`${id}: Viertel decken die ganze Karte ab und überschneiden sich nur mit dem Umland`, () => {
    for (let y = 0; y < karte.hoehe; y++) {
      for (let x = 0; x < karte.breite; x++) {
        const px = (x + 0.5) * FELD, py = (y + 0.5) * FELD;
        const da = karte.viertel.filter((v) => px >= v.x && px < v.x + v.b && py >= v.y && py < v.y + v.h);
        assert.ok(da.length >= 1 && da.filter((v) => v.id !== 'umland').length <= 1, `${x},${y}`);
      }
    }
    assert.ok(viertelBei(id, -50, 99999));
  });

  test(`${id}: alle Orte sind frei und vom Versteck aus erreichbar`, () => {
    for (const [name, ort] of Object.entries(karte.orte)) {
      assert.ok(!blockiert(id, ort.x, ort.y), `${name} blockiert`);
      const w = weg(id, karte.orte.versteck, ort);
      assert.ok(w.length, `${name} unerreichbar`);
      assert.deepEqual(w.at(-1), { x: ort.x, y: ort.y }, name);
    }
  });

  test(`${id}: alle Türen sind frei und vom Versteck aus erreichbar`, () => {
    for (const t of karte.tueren) {
      assert.ok(!blockiert(id, t.x, t.y), `${t.id} ${t.bild} blockiert bei ${t.x},${t.y}`);
      assert.deepEqual(weg(id, karte.orte.versteck, t).at(-1), { x: t.x, y: t.y }, `${t.id} ${t.bild} unerreichbar`);
    }
  });

  test(`${id}: Bauplätze sind Hindernisse, ringsum erreichbar und nahe einer Straße`, () => {
    for (const p of karte.bauplaetze) {
      const [b, h] = p.felder.map((f) => f * FELD);
      assert.ok(blockiert(id, p.x, p.y - h / 2));
      for (const q of [{ x: p.x, y: p.y + 20 }, { x: p.x - b / 2 - 16, y: p.y - h / 2 }, { x: p.x + b / 2 + 16, y: p.y - h / 2 }, { x: p.x, y: p.y - h - 14 }]) {
        assert.ok(!blockiert(id, q.x, q.y), `${p.id} zu bei ${q.x / 48},${q.y / 48}`);
        const ziel = weg(id, karte.orte.versteck, q).at(-1);
        assert.ok(ziel && Math.hypot(ziel.x - q.x, ziel.y - q.y) < 40, `${p.id} unerreichbar bei ${q.x / 48},${q.y / 48}`);
      }
      assert.ok(strassenpunkt(id, p.x, p.y).d < 8 * FELD, `${p.id} zu weit von der Straße`);
    }
  });

  test(`${id}: Äcker sind begehbar, erreichbar, frei von Hindernissen und nahe einem Weg`, () => {
    for (const p of karte.felder) {
      const [b, h] = p.felder.map((f) => f * FELD);
      for (let y = 12; y < h; y += 24) for (let x = 12; x < b; x += 24) assert.ok(!blockiert(id, p.x - b / 2 + x, p.y - h + y), `${p.id} ${x},${y}`);
      assert.ok(weg(id, karte.orte.versteck, { x: p.x, y: p.y - h / 2 }).length, `${p.id} unerreichbar`);
      assert.ok(strassenpunkt(id, p.x, p.y - h / 2).d < 6 * FELD, `${p.id} zu weit vom Weg`);
      for (const q of karte.felder) assert.ok(q === p || Math.abs(q.x - p.x) >= b || Math.abs(q.y - p.y) >= h, `${p.id} ${q.id}`);
    }
  });

  test(`${id}: jedes Viertel hat erreichbare Zufallspunkte im Viertel`, () => {
    for (const v of karte.viertel) {
      for (let i = 0; i < 30; i++) {
        const p = zufallspunkt(id, v.id, zufall);
        assert.equal(viertelBei(id, p.x, p.y).id, v.id);
        assert.ok(weg(id, karte.orte.versteck, p).length, `${v.id} ${p.x},${p.y}`);
      }
    }
  });

  test(`${id}: Wege laufen nie durch Hindernisse`, () => {
    for (let i = 0; i < 60; i++) {
      let a = zufallspunkt(id, null, zufall);
      for (const b of weg(id, a, zufallspunkt(id, null, zufall))) {
        for (let t = 0; t <= 1; t += 0.05) {
          const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
          assert.ok(!blockiert(id, x, y, 9), `${x},${y}`);
        }
        a = b;
      }
    }
  });

  test(`${id}: Gebäude und Bauplätze stehen nicht ineinander und nicht auf der Straße`, () => {
    const haeuser = [...karte.objekte.filter((o) => GEBAEUDE[o.bild]).map((o) => ({ ...o, f: GEBAEUDE[o.bild] })), ...karte.bauplaetze.map((p) => ({ ...p, bild: p.id, f: p.felder }))]
      .map((o) => ({ ...o, r: [o.x - o.f[0] * 24, o.y - o.f[1] * 48, o.x + o.f[0] * 24, o.y] }));
    haeuser.forEach((a, i) => haeuser.slice(i + 1).forEach((b) => assert.ok(a.r[0] >= b.r[2] || b.r[0] >= a.r[2] || a.r[1] >= b.r[3] || b.r[1] >= a.r[3], `${a.bild} in ${b.bild}`)));
    for (const { r, bild, x, y } of haeuser) {
      for (let px = r[0] + 10; px < r[2]; px += 20) for (let py = r[1] + 10; py < r[3]; py += 20) {
        assert.ok(!'awq'.includes(bodenBei(id, px, py)), `${bild} ${x / 48},${y / 48}`);
      }
    }
  });

  test(`${id}: Straßennetz hängt zusammen, ist für Autos frei und die Routen bleiben auf der Fahrbahn`, () => {
    const { knoten, kanten } = karte.strassen;
    const nachbarn = new Map(knoten.map((k) => [k.id, []])), ort = new Map(knoten.map((k) => [k.id, k]));
    for (const k of kanten) {
      nachbarn.get(k.von).push(k.nach); nachbarn.get(k.nach).push(k.von);
      assert.ok(karte.viertel.some((v) => v.id === k.viertel) && k.limit > 0 && k.art);
    }
    const gesehen = new Set([knoten[0].id]), offen = [knoten[0].id];
    while (offen.length) for (const n of nachbarn.get(offen.pop())) if (!gesehen.has(n)) { gesehen.add(n); offen.push(n); }
    assert.equal(gesehen.size, knoten.length);
    for (const k of kanten) {
      const a = ort.get(k.von), b = ort.get(k.nach);
      for (let t = 0; t <= 1; t += 0.1) {
        const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        if (Math.min(x, y, karte.breite * FELD - x, karte.hoehe * FELD - y) > 20) assert.ok(!blockiert(id, x, y, 18), `Kante zu bei ${x / 48},${y / 48}`);
      }
    }
    for (let i = 0; i < 60; i++) {
      for (const p of strassenweg(id, zufallspunkt(id, null, zufall), zufallspunkt(id, null, zufall))) {
        assert.ok(!blockiert(id, p.x, p.y, 16), `Route zu bei ${p.x / 48},${p.y / 48}`);
        assert.ok('aeh'.includes(bodenBei(id, p.x, p.y)) || strassenpunkt(id, p.x, p.y).d < 30, `Route neben der Straße bei ${p.x / 48},${p.y / 48}`);
      }
    }
  });
}

test('Umleiten: Wird die Mitte der kürzesten Route gesperrt, gibt es eine andere', () => {
  const { orte, bauplaetze } = KARTEN.stadt;
  assert.ok(bauplaetze.length >= 50, `${bauplaetze.length} Bauplätze`);
  assert.equal(new Set(bauplaetze.map((b) => b.id)).size, bauplaetze.length);
  for (const start of [orte.bootssteg, orte.flugplatz, orte.polizei, orte.versteck]) {
    for (const p of bauplaetze) {
      const kurz = strassenweg('stadt', start, p);
      assert.ok(kurz.length, `${p.id}`);
      if (laenge(kurz[0], kurz) < 900) continue;
      const m = kurz[Math.floor(kurz.length / 2)];
      const anders = strassenweg('stadt', start, p, { meiden: [{ ...m, radius: 120 }] });
      assert.ok(anders.length, `${p.id} hat keinen Umweg`);
      assert.ok(anders.every((q) => Math.hypot(q.x - m.x, q.y - m.y) > 70));
      assert.ok(strassenweg('stadt', start, p, { ueber: [orte.rathaus] }).length);
    }
  }
});

test('Rechtsverkehr: Hin- und Rückweg liegen auf verschiedenen Spuren', () => {
  const { x, y } = strassenpunkt('stadt', KARTEN.stadt.orte.rathaus.x, KARTEN.stadt.orte.rathaus.y - 300);
  const a = { x: x - 300, y }, b = { x: x + 300, y };
  assert.ok(strassenweg('stadt', a, b)[0].y > strassenweg('stadt', b, a).at(-1).y + 50);
});

test('Autos kommen an die Orte heran, die sie brauchen', () => {
  const { orte, sperrgebiete, strassen } = KARTEN.stadt;
  for (const id of ['versteck', 'autohaus', 'maut', 'wald', 'sumpf', 'klippen']) assert.ok(!blockiert('stadt', orte[id].x, orte[id].y, 18), id);
  for (const id of ['wald', 'sumpf', 'klippen']) assert.ok(strassenpunkt('stadt', orte[id].x, orte[id].y).d < 3 * FELD, id);
  assert.equal(untergrund('stadt', orte.maut.x, orte.maut.y), 'schnell');
  for (const k of strassen.knoten) for (const s of sperrgebiete) assert.ok(!(k.x > s.x && k.x < s.x + s.b && k.y > s.y && k.y < s.y + s.h), `${s.grund} auf ${k.id}`);
});

test('Ampeln: nie beide Richtungen gleichzeitig frei', () => {
  assert.ok(KARTEN.stadt.ampeln.length >= 6);
  for (let t = 0; t < 40; t += 0.5) {
    const p = ampelPhase({ versatz: 5 }, t);
    assert.ok(p.waagrecht === 'rot' || p.senkrecht === 'rot');
  }
});

test('Versteck, Laden und Hafen liegen am Anfang nah beieinander', () => {
  const { versteck, laden, kontakt } = KARTEN.stadt.orte;
  assert.ok(laenge(versteck, weg('stadt', versteck, laden)) / 150 < 5);
  const s = laenge(versteck, weg('stadt', versteck, kontakt)) / 150;
  console.log(`  Versteck - Kontakt: ${s.toFixed(1)} s`);
  assert.ok(s < 20);
});

test('Wegfindung ist schnell genug', () => {
  weg('stadt', { x: 100, y: 1500 }, { x: 200, y: 1500 });
  const paare = Array.from({ length: 300 }, () => [zufallspunkt('stadt', null, zufall), zufallspunkt('stadt', null, zufall)]);
  const start = performance.now();
  for (const [a, b] of paare) weg('stadt', a, b);
  const ms = (performance.now() - start) / paare.length;
  console.log(`  ${ms.toFixed(2)} ms je Weg quer durch die Stadt`);
  assert.ok(ms < 8);
});

test('Unsinnige Eingaben ergeben keinen Absturz', () => {
  assert.deepEqual(weg('stadt', { x: NaN, y: 1 }, { x: 5, y: 5 }), []);
  assert.deepEqual(strassenweg('stadt', { x: NaN, y: 1 }, { x: 5, y: 5 }), []);
  assert.ok(weg('stadt', { x: -500, y: -500 }, { x: 2000, y: 2500 }).length);
  assert.ok(blockiert('stadt', NaN, 0));
  assert.equal(untergrund('stadt', -5, -5), 'wasser');
});

test('Häuser verdecken die Sicht, freie Straßen nicht', () => {
  const haus = KARTEN.stadt.objekte.find((o) => o.bild === 'rathaus');
  assert.equal(freieSicht('stadt', { x: haus.x, y: haus.y + 40 }, { x: haus.x, y: haus.y - 250 }), false);
  assert.equal(freieSicht('stadt', { x: haus.x, y: haus.y + 40 }, { x: haus.x + 60, y: haus.y + 40 }), true);
});

test('Es gibt 10 Äcker auf der Plantage und 8 größere im Hochland', () => {
  assert.equal(KARTEN.plantage.felder.length, 10);
  assert.equal(KARTEN.hochland.felder.length, 8);
  assert.ok(KARTEN.hochland.felder[0].felder[0] > KARTEN.plantage.felder[0].felder[0]);
});

test('stadt: Lokale mit Eingang und Gästeplätzen, Wohnungen für tausend Einwohner', () => {
  const k = KARTEN.stadt;
  assert.ok(k.tueren.reduce((n, t) => n + t.wohnungen, 0) * 3 >= 1000);
  for (const t of k.tueren) assert.ok(!blockiert('stadt', t.x, t.y, 10), `${t.id} ${t.bild}`);
  const zahl = (art) => k.lokale.filter((l) => l.art === art).length;
  assert.ok(zahl('klub') >= 3 && zahl('bar') >= 5 && zahl('restaurant') >= 5 && zahl('diner') >= 3);
  assert.ok(new Set(k.lokale.map((l) => l.viertel)).size >= 7);
  for (const l of k.lokale) {
    assert.ok(k.orte[l.id].name === l.name && k.orte[l.id].x === l.x && ['einfach', 'mittel', 'nobel'].includes(l.klasse) && GEBAEUDE[l.bild], l.id);
    assert.equal(viertelBei('stadt', l.x, l.y - 40).id, l.viertel, l.id);
  }
  for (const ort of [...k.lokale.map((l) => l.id), 'kino', 'kirche', 'strand']) {
    const plaetze = k.gaesteplaetze[ort];
    assert.ok(plaetze.length >= 6, `${ort}: ${plaetze.length}`);
    const p = plaetze.at(-1);
    assert.ok(weg('stadt', k.orte.versteck, p).length, ort);
  }
});

test('stadt: Plan vollständig umgesetzt, Viertel, Innenstadt und Brücken', () => {
  const k = KARTEN.stadt;
  assert.equal(k.mangel, undefined, `kein Platz: ${k.mangel}`);
  assert.ok(k.viertel.length >= 19);
  assert.ok(k.bruecken.length >= 3 && k.bruecken.length <= 6);
  const mitte = k.orte.rathaus, hoch = k.tueren.filter((t) => /^hochhaus/.test(t.bild));
  assert.ok(hoch.length >= 12, `${hoch.length} Hochhäuser`);
  assert.ok(hoch.filter((t) => Math.hypot(t.x - mitte.x, t.y - mitte.y) < 36 * FELD).length >= 9, 'Hochhäuser ballen sich in der Innenstadt');
});

test('stadt: Zuhause mit Parkplatz, Eckladen und Kontakt in der Nähe', () => {
  const { zuhause, orte, tueren } = KARTEN.stadt;
  assert.ok(zuhause.length >= 20);
  assert.ok(new Set(zuhause.map((z) => z.viertel)).size >= 8);
  for (const z of zuhause) {
    assert.ok(tueren.some((t) => t.id === z.tuer && t.zuhause === z.id), z.id);
    assert.ok(!blockiert('stadt', z.x, z.y) && z.parkplatz && strassenpunkt('stadt', z.parkplatz.x, z.parkplatz.y).d < 4 * FELD, z.id);
    for (const art of [/^(laden|eckladen)/, /^kontakt/]) {
      const nah = Math.min(...Object.entries(orte).filter(([n]) => art.test(n)).map(([, o]) => [Math.hypot(o.x - z.x, o.y - z.y), o]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, o]) => laenge(z, weg('stadt', z, o))));
      assert.ok(nah < 60 * 150, `${z.id} ${art} ${Math.round(nah)}`);
    }
  }
});

test('stadt: käufliche Häuser in jedem Viertel, mit Klasse und Parkplatz an der Straße', () => {
  const { tueren, viertel } = KARTEN.stadt, frei = tueren.filter((t) => t.kaeuflich);
  assert.ok(frei.length >= 40, `${frei.length}`);
  for (const v of viertel) assert.ok(frei.some((t) => t.viertel === v.id), v.id);
  for (const t of frei) {
    assert.ok(['huette', 'haus', 'stadthaus', 'villa'].includes(t.klasse) && !t.zuhause, t.id);
    assert.ok(strassenpunkt('stadt', t.parkplatz.x, t.parkplatz.y).d < 4 * FELD, `${t.id} Parkplatz`);
    assert.ok(Math.hypot(t.parkplatz.x - t.x, t.parkplatz.y - t.y) < 20 * FELD, `${t.id} Parkplatz zu weit`);
  }
});

test('stadt: Haltestellen sind erreichbar und liegen an der Fahrbahn', () => {
  const { haltestellen, viertel, orte } = KARTEN.stadt;
  assert.ok(haltestellen.length >= 25);
  assert.ok(new Set(haltestellen.map((h) => h.viertel)).size >= viertel.length - 5);
  for (const h of haltestellen) {
    assert.ok(!blockiert('stadt', h.x, h.y) && weg('stadt', orte.versteck, h).length, h.id);
    assert.ok(strassenpunkt('stadt', h.spur.x, h.spur.y).d < 2 * FELD, h.id);
  }
});
