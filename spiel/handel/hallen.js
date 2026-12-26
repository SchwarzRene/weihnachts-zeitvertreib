// Lagerhallen am Hafen, Flugplatz und Bahnhof, sichtbare Ankünfte und der begrenzte Platz zu Hause.
// Ohne DOM. Die Ware der Hallen führt logistik.js unter derselben Kennung wie den Ankunftsort.
import { FELD, KARTEN, untergrund } from '../stadt/welt.js';
import { ganz, rund } from '../regeln/werte.js';
import { SORTEN, mischung, passen, raumVon, umladen } from './waren.js';

/** platz in Raumeinheiten (Gras 2, Schnee 1, LSD 0,25). Jeder Spieler hat seinen eigenen. */
export const HALLEN = {
  bootssteg: { art: 'hafen', name: 'Hafenhalle', in: 'in deiner Hafenhalle am Bootssteg', platz: 400, preis: 500, stufen: [400, 900, 1800, 3000], boot: [150, 350, 800, 1500] },
  bootssteg_2: { art: 'hafen', name: 'Halle im Yachthafen', in: 'in deiner Halle im Yachthafen', platz: 200, preis: 500, stufen: [200, 500, 1000, 1600], boot: [100, 220, 420, 700] },
  bootssteg_3: { art: 'hafen', name: 'Halle am Pier Ost', in: 'in deiner Halle am Pier Ost', platz: 300, preis: 500, stufen: [300, 700, 1400, 2300], boot: [120, 280, 600, 1100] },
  flugplatz: { art: 'flugplatz', name: 'Halle am Flugplatz', in: 'in der Halle am Flugplatz', platz: 300 },
  gueterbahnhof: { art: 'bahnhof', name: 'Güterhalle', in: 'in der Güterhalle am Bahnhof', platz: 300 },
};
/** An den drei Stegen gibt es erst eine Halle, wenn man sie gebaut hat. Flugplatz und Bahnhof haben eigene Gebäude. */
export const halleDa = (s, id) => !HALLEN[id]?.preis || (s?.wege?.hallen?.includes(id) ?? true);
/**
 * Wo jemand Ware abholen kann: nur in Hallen, die man selbst gebaut hat. Flugplatz und Bahnhof zählen erst,
 * wenn dort wirklich etwas für einen ankommt oder liegt.
 */
export const halleGenutzt = (s, id) => halleDa(s, id) && (Boolean(HALLEN[id]?.preis) || (id === 'flugplatz' && s.wege?.flugzeug > 0) || (s.logistik?.vorrat?.(id) ?? 0) >= 1);
/** Bestellung per Boot: Preis je Paket (100 g) nach Stufe des Boots, immer billiger als bei den Bauern im Dorf. BOOT_AB: kleinste Menge. */
export const BOOTSPREISE = [6.5, 6, 5.5, 5], BOOT_AB = 20;
/**
 * Der Großabnehmer holt am eigenen Steg alles ab. Das erste Paket am Tag bringt 10 $, jedes weitere etwas weniger, ab 80 kg nur noch 4,50 $:
 * immer viel weniger als auf der Straße und am Ende weniger, als das Boot kostet. `mix`: Pakete je Sorte.
 */
export const GROSS = { von: 10, bis: 4.5, menge: 800, wert: { schnee: 1, gras: 0.45, lsd: 0.95 } };
const grossHeute = (s) => (s.wege.gross?.tag === s.konto.tag ? s.wege.gross.n : 0);
const grossWert = (mix) => Object.entries(GROSS.wert).reduce((n, [a, w]) => n + (mix[a] ?? 0) * w, 0);
export function grossErloes(s, mix) {
  const { von, bis, menge } = GROSS, summe = (q) => { const x = Math.min(q, menge); return von * x - ((von - bis) * x * x) / (2 * menge) + bis * (q - x); }, da = grossHeute(s);
  return rund(summe(da + grossWert(mix)) - summe(da), 2);
}
/** Nimmt `menge` Pakete aus der Halle und liefert { menge, geld }. Das Geld muss der Aufrufer gutschreiben. */
export function grossVerkaufen(s, id, menge) {
  const x = { ware: 0 }, n = s.logistik.entnehmen(id, menge, null, x), mix = mischung(x), geld = grossErloes(s, mix);
  if (!n) return { menge: 0, geld: 0 };
  s.wege.gross = { tag: s.konto.tag, n: rund(grossHeute(s) + grossWert(mix), 2) };
  s.zaehlen?.('grosshandel', n); s.zaehlen?.('wareVerkauft', n); s.zaehlen?.('geldVerdient', geld);
  s.fahndungPlus?.(n * 0.004);
  return { menge: n, geld };
}
/** Jeden Morgen: Was über der gewünschten Menge in der Halle liegt, geht von allein an den Großabnehmer. */
export function grossTag(s) {
  for (const [id, behalten] of Object.entries(s.wege.abgabe ?? {})) {
    if (!halleDa(s, id)) continue;
    const zuviel = Math.floor(s.logistik.vorrat(id) - behalten);
    if (zuviel < 10) continue;
    const { menge, geld } = grossVerkaufen(s, id, zuviel);
    if (!menge) continue;
    s.konto.lagerGeld = rund(s.konto.lagerGeld + geld, 2);
    s.buch?.buchen('grosshandel', geld, HALLEN[id].name);
    s.melden?.(`${HALLEN[id].name}: Der Großabnehmer hat ${(menge / 10).toLocaleString('de-DE')} kg geholt. ${Math.round(geld).toLocaleString('de-DE')} $ liegen zu Hause.`, 'gut');
  }
}
/** Was die nächste Stufe kostet. Das Boot wird nie größer als die Halle: erst die Halle, dann das Boot. */
export const AUSBAU = { halle: [1500, 6000, 20000], boot: [2500, 9000, 30000] }, STUFEN = 4;
export const stegStufe = (s, id, was) => s?.wege?.stufen?.[id]?.[was] ?? 1;
export const hallenPlatz = (s, id) => HALLEN[id].stufen?.[stegStufe(s, id, 'halle') - 1] ?? HALLEN[id].platz;
export const bootLadung = (s, id) => HALLEN[id].boot[stegStufe(s, id, 'boot') - 1] ?? 0;
/** Zur Halle gehört noch kein Boot: Stufe 0, bis man eins kauft. */
export const BOOT_KAUF = 300;
export const hatBoot = (s, id) => Boolean(s?.wege?.hallen?.includes(id)) && stegStufe(s, id, 'boot') > 0;
/** Stufe des größten eigenen Boots, 0 ohne. */
export const bootStufe = (s) => Math.max(0, ...STEGE.filter((id) => hatBoot(s, id)).map((id) => stegStufe(s, id, 'boot')));
export const bootFrei = (s, id) => Math.max(0, Math.min(bootLadung(s, id), s.logistik.frei(id)) - s.logistik.unterwegsNach(id));
/** Bestellt mit dem eigenen Boot auf Rechnung des Geldes am Steg, dann zu Hause. Ruft handel.js jede Sekunde auf. */
export const automatik = (s, id) => (hatBoot(s, id) ? s.wege.auto?.[id] ?? 0 : 0);
export const bootsPreis = (s, id) => BOOTSPREISE[Math.max(0, stegStufe(s, id, 'boot') - 1)];
export const STEGE = Object.keys(HALLEN).filter((id) => HALLEN[id].preis);
/** Der Steg, an dem die eigenen Boote anlegen; null, solange keine Halle steht. */
export const zielhafen = (s) => { const da = STEGE.filter((id) => halleDa(s, id)); return da.includes(s?.wege?.hafen) ? s.wege.hafen : da[0] ?? null; };
export const OHNE_HALLE = 'Dafür brauchst du erst eine Halle an einem Bootssteg.';
/** So lange wartet eine Lieferung umsonst an Bord, danach kostet jeder weitere Spieltag Liegegeld. */
export const liegegeld = (raum) => 100 + 2 * Math.ceil(raum);

// ---------- Ankünfte ----------
// Alles hängt nur an der Raumzeit in Sekunden: Wer im selben Raum spielt, sieht dasselbe, gesendet wird nichts.

const ORTE = KARTEN.stadt.orte;
function anlegeplatz(id) {
  const o = ORTE[id];
  let y = o.y;
  while (untergrund('stadt', o.x, y) !== 'wasser' && y < o.y + 20 * FELD) y += FELD / 2;
  return { x: o.x, y: y + FELD };
}
// Quadratische Bezierkurve mit Fahrtrichtung
function bogen(a, b, c, t) {
  const u = 1 - t, dx = u * (b.x - a.x) + t * (c.x - b.x), dy = u * (b.y - a.y) + t * (c.y - b.y);
  return { x: u * u * a.x + 2 * u * t * b.x + t * t * c.x, y: u * u * a.y + 2 * u * t * b.y + t * t * c.y, winkel: Math.atan2(dy, dx) };
}
const boot = (p) => ({
  kommt: [{ x: p.x + 900, y: p.y + 450 }, { x: p.x + 350, y: p.y }, p],
  faehrt: [p, { x: p.x - 350, y: p.y }, { x: p.x - 900, y: p.y + 450 }],
});
const PISTE = { x: ORTE.flugplatz.x, y: ORTE.flugplatz.y + 6.4 * FELD };
const gerade = (a, b) => [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b];

// umlauf, versatz und die Dauer der drei Abschnitte in Sekunden; dazwischen ist niemand da.
const LINIEN = [
  { id: 'boot_bootssteg', art: 'boot', halle: 'bootssteg', umlauf: 60, versatz: 0, kommt: 18, laedt: 20, faehrt: 18, weg: boot(anlegeplatz('bootssteg')) },
  { id: 'flug_flugplatz', art: 'flugzeug', halle: 'flugplatz', umlauf: 80, versatz: 23, kommt: 16, laedt: 28, faehrt: 16,
    weg: { kommt: gerade({ x: PISTE.x + 1500, y: PISTE.y }, PISTE), faehrt: gerade(PISTE, { x: PISTE.x - 1500, y: PISTE.y }) } },
  { id: 'boot_yacht', art: 'boot', halle: 'bootssteg_2', umlauf: 97, versatz: 41, kommt: 20, laedt: 35, faehrt: 20, weg: boot(anlegeplatz('bootssteg_2')) },
  { id: 'boot_ost', art: 'boot', halle: 'bootssteg_3', umlauf: 131, versatz: 77, kommt: 22, laedt: 45, faehrt: 22, weg: boot(anlegeplatz('bootssteg_3')) },
  // Verkehr, der nichts für dich hat
  { id: 'boot_draussen', art: 'boot', umlauf: 113, versatz: 15, kommt: 0, laedt: 0, faehrt: 60,
    weg: { faehrt: gerade({ x: ORTE.bootssteg.x + 1800, y: ORTE.bootssteg.y + 700 }, { x: ORTE.bootssteg.x - 1800, y: ORTE.bootssteg.y + 700 }) } },
];

/** Wo eine Linie zur Zeit t (Sekunden) ist: { phase, x, y, winkel (0 = rechts), rest, dauer } oder null, wenn gerade keiner da ist. */
export function linienLage(linie, t) {
  let s = (((t + linie.versatz) % linie.umlauf) + linie.umlauf) % linie.umlauf;
  for (const phase of ['kommt', 'laedt', 'faehrt']) {
    const dauer = linie[phase];
    if (s < dauer) {
      const u = s / dauer;
      // Ankommen wird langsamer, Abfahren schneller; am Steg liegt man in Fahrtrichtung.
      const p = phase === 'laedt' ? { ...linie.weg.kommt[2], winkel: bogen(...linie.weg.kommt, 1).winkel }
        : bogen(...linie.weg[phase], phase === 'kommt' ? u * (2 - u) : u * u);
      return { phase, ...p, rest: dauer - s, dauer };
    }
    s -= dauer;
  }
  return null;
}

/**
 * Das eigene Boot an einer eigenen Halle: Es liegt am Steg. Bei einer Bestellung fährt es weg, holt die Ware,
 * kommt zurück und wird entladen. Sekunden je Abschnitt; `rein`: dann ist der erste Träger in der Halle.
 */
export const FAHRT = { faehrt: 15, kommt: 18, laedt: 28 };
/** Je mehr geholt wird, desto länger ist das Boot draußen: insgesamt eine bis fünf Minuten. */
export const fahrtWeg = (menge) => Math.min(267, 27 + Math.max(0, menge) * 0.15);
export const fahrtZeiten = (weg) => { const an = FAHRT.faehrt + weg + FAHRT.kommt; return { an, rein: an + 10, ende: an + FAHRT.laedt }; };
/** Lage `s` Sekunden nach der Bestellung, null auf hoher See. Ohne `s` liegt es fest. */
export function fahrtLage(linie, s = null, weg = 27) {
  const amSteg = { ...linie.weg.kommt[2], winkel: bogen(...linie.weg.kommt, 1).winkel };
  if (s === null || s < 0 || s >= fahrtZeiten(weg).ende) return { phase: 'liegt', ...amSteg, rest: 0, dauer: 1 };
  for (const phase of ['faehrt', 'weg', 'kommt', 'laedt']) {
    const dauer = FAHRT[phase] ?? weg, u = s / dauer;
    if (s < dauer) return phase === 'weg' ? null : { phase, ...(phase === 'laedt' ? amSteg : bogen(...linie.weg[phase], phase === 'kommt' ? u * (2 - u) : u * u)), rest: dauer - s, dauer };
    s -= dauer;
  }
}

export const linieZur = (halle) => LINIEN.find((l) => l.halle === halle) ?? null;

/** Alle Boote und Flugzeuge, die gerade zu sehen sind. `menge(halle)`: was davon für mich ist. `eigen(halle)`: Lage des eigenen Boots, undefined ohne eigenes. */
export function ankuenfteBei(t, menge, eigen = () => undefined) {
  const l = [];
  for (const linie of LINIEN) {
    const meins = linie.halle ? eigen(linie.halle) : undefined, p = meins === undefined ? linienLage(linie, t) : meins, n = linie.halle ? menge(linie.halle) : 0;
    // Beim Losfahren ist es noch leer
    if (p) l.push({ id: linie.id, art: linie.art, ...p, ...(meins && { eigen: true }), ...(meins && p.phase === 'faehrt' ? { menge: 0, holt: n } : { menge: n }) });
  }
  return l;
}

// ---------- Zu Hause ----------

// Grundplatz je Wohnung; die gemietete erste ist klein, jeder Ausbau darüber bringt etwas dazu.
const HEIMPLATZ = { huette: 40, haus: 80, stadthaus: 120, villa: 160 }, JE_AUSBAU = 20;

function heimGrund(s) {
  const id = s.wohnen?.wohnt, h = s.wohnen?.liste.get(id), klasse = h && !h.gemietet ? KARTEN.stadt.tueren.find((t) => t.id === id)?.klasse : 'huette';
  const stufe = Object.keys(HEIMPLATZ).indexOf(klasse ?? 'haus');
  return (HEIMPLATZ[klasse] ?? HEIMPLATZ.haus) + JE_AUSBAU * Math.max(0, ganz(s.versteck, 0, 9, 0) - Math.max(0, stufe));
}

/** { belegt, platz } in Raumeinheiten. */
export const heimPlatz = (s) => ({ belegt: rund(raumVon(mischung(s.konto, 'lagerWare')), 2), platz: heimGrund(s) });

/** So viele Pakete dieser Sorte oder Mischung passen noch nach Hause. */
export const heimFrei = (s, was = 'schnee') => passen(s.konto, heimGrund(s), was, 'lagerWare');

/** Geschenke und Gutschriften: nach Hause, was passt, der Rest geht in die Hafenhalle. Liefert die Zahl dorthin. */
export function heimDazu(s, mix) {
  const x = { ware: 0 };
  for (const a of Object.keys(SORTEN)) if (mix[a] > 0) { x.ware += mix[a]; if (a !== 'schnee') (x.sorten ??= {})[a] = mix[a]; }
  umladen(x, s.konto, Math.min(x.ware, heimFrei(s, mischung(x))), { nachFeld: 'lagerWare' });
  if (!zielhafen(s)) umladen(x, s.konto, x.ware, { nachFeld: 'lagerWare' });   // ohne Halle am Steg stapelt es sich zu Hause
  const rest = x.ware;
  if (rest > 0) s.logistik.ankunft('bootssteg', Math.ceil(rest), mischung(x));
  return rest;
}
