// Normale Leute: bleibende Bewohner mit Haushalt und einfachem Tagesablauf. Nur Erwachsene.
import { rennen } from './regeln-rennen.js';
import { NAMEN } from './geschichten.js';
import { abstand, klemme, nah, rund } from './regeln-werte.js';
import { MERKMALE, entfernen, freierPunkt, gehen, neueFigur, ort, punktIn, schaue, sprich, viertelVon, waehle, zumBummeln } from './regeln-figuren.js';
import { hitzePlus, zivilTick } from './regeln-polizei.js';

const BEWOHNER = 34;
const TREFFPUNKTE = ['laden', 'klub', 'kasino', 'bank', 'boerse', 'rathaus'];
const punkt = (p) => ({ x: Math.round(p.x), y: Math.round(p.y) });

export function neuerPassant(s, karte, wo, haushalt = null) {
  // Mit wachsendem Ruf laufen einem fähigere (und teurere) Leute über den Weg.
  const spanne = 2.4 + Math.min(1.6, s.konto.ruf / 300);
  const w = () => rund(klemme(1 + s.zufall() ** 1.6 * spanne, 1, 5), 1);
  const f = neueFigur(s, 'passant', karte, wo, { werte: { verkauf: w(), kampf: w(), tempo: w(), loyalitaet: rund(1 + s.zufall() * 4, 1) }, auftrag: { typ: 'bummeln' } });
  if (s.zufall() < 0.25) f.name = `${f.name} „${waehle(s, NAMEN.spitz)}“`;
  if (s.zufall() < 0.6) f.merkmale.push(waehle(s, MERKMALE));
  if (f.merkmale[0] === 'treu') f.werte.loyalitaet = Math.max(4, f.werte.loyalitaet);
  if (f.merkmale[0] === 'verraeter') f.werte.loyalitaet = Math.min(2.5, f.werte.loyalitaet);
  const v = zumBummeln(karte), heim = haushalt?.heim ?? punkt(punktIn(s, karte, waehle(s, v).id));
  f.haushalt = haushalt?.id ?? `h${s.nummer}`;
  f.plan = {
    heim, arbeit: punkt(punktIn(s, karte, waehle(s, v).id)),
    freizeit: karte === 'stadt' ? punkt(punktIn(s, karte, s.zufall() < 0.5 ? 'markt' : 'strand')) : heim,
    abend: karte === 'stadt' && s.zufall() < 0.6 ? punkt(ort('stadt', waehle(s, TREFFPUNKTE))) : heim,
  };
  return f;
}

function planpunkt(s, f) {
  const t = s.konto.tageszeit, p = f.plan;
  if (f.k.besuchBis > s.zeit) return f.k.besuch;
  // Ist es im Wohnviertel gefährlich, bleibt man abends daheim.
  if (t < 0.25 || t > 0.85) return p.heim;
  if (t < 0.5) return p.arbeit;
  if (t < 0.7) return p.freizeit;
  return f.karte === 'stadt' && (s.hitze.get(viertelVon({ karte: 'stadt', ...p.abend })) ?? 0) > 60 ? p.heim : p.abend;
}

export function passantTick(s, f, dt) {
  if (f.nr !== undefined || f.mannschaft) return;
  const { k } = f;
  if (f.verletzt) {
    // Setzt sich hin, der Krankenwagen holt sie ab, später sind sie wieder da.
    f.animation = 'liegen';
    if (s.zeit > f.k.abholung) { f.verletzt = false; f.animation = 'stehen'; f.leben = f.maxLeben; const p = freierPunkt(f.karte, f.plan.heim.x, f.plan.heim.y); f.x = p.x; f.y = p.y; k.ruhe = s.zeit + 60; }
    return;
  }
  if (k.zivil && zivilTick(s, f, dt)) return;
  if (k.redetBis > s.zeit && nah(f, s.ich, 130)) { schaue(f, s.ich.x - f.x, s.ich.y - f.y); f.animation = 'stehen'; return; }
  const angst = k.angstBis > s.zeit;
  if (k.ruhe > s.zeit && !angst) { f.animation = 'stehen'; return; }
  if (!k.ziel) {
    const p = angst ? f.plan.heim : planpunkt(s, f), r = 220;
    k.ziel = freierPunkt(f.karte, p.x + (s.zufall() - 0.5) * r * 2, p.y + (s.zufall() - 0.5) * r * 2);
  }
  if (gehen(s, f, dt, k.ziel, angst ? rennen(f, 105, dt) : 46 + f.werte.tempo * 6, 18)) {
    k.ziel = null;
    k.ruhe = s.zeit + 1 + s.zufall() * 9;
    if (s.zufall() < 0.12) sprich(s, f, 'passant');
  }
}

/** Hält die Karte belebt. Weit entfernte Bewohner kommen außer Sicht „zu Besuch“ in die Nähe des Spielers. */
export function passantenPflegen(s) {
  if (s.ich.karte === 'stadt' && s.bewohner) { for (const f of [...s.figuren.values()]) if (f.art === 'passant' && f.k.zivil === false && f.nr === undefined) entfernen(s, f); return; }
  const { ich } = s, stadt = ich.karte === 'stadt', soll = stadt ? BEWOHNER : 10;
  let anzahl = 0, nahe = 0, weit = null;
  for (const f of s.figuren.values()) {
    if (f.art !== 'passant' || f.karte !== ich.karte) continue;
    anzahl++;
    const d = abstand(f, ich);
    if (d < 1100) nahe++;
    else if (d > 1500 && !f.k.zivil && (!weit || s.zufall() < 0.3)) weit = f;
    if (f.k.zivil === false) { entfernen(s, f); anzahl--; }
  }
  const erste = anzahl === 0;
  for (let i = 0; i < (erste ? soll : 1) && anzahl < soll; i++, anzahl++) {
    const v = waehle(s, zumBummeln(ich.karte)), a = neuerPassant(s, ich.karte, punktIn(s, ich.karte, v.id));
    // Etwa jeder Zweite lebt mit jemandem zusammen.
    if (s.zufall() < 0.5 && anzahl + 1 < soll) { neuerPassant(s, ich.karte, a, { id: a.haushalt, heim: a.plan.heim }); anzahl++; i++; }
  }
  if (!stadt) return;
  for (let n = erste ? 14 : 1; n > 0 && nahe < 14; n--, nahe++) {
    if (erste) weit = waehle(s, [...s.figuren.values()].filter((f) => f.art === 'passant' && !(f.k.besuchBis > s.zeit)));
    if (!weit) return;
    const w = s.zufall() * 6.283, d = erste ? 150 + s.zufall() * 700 : 760 + s.zufall() * 250;
    const p = freierPunkt('stadt', ich.x + Math.cos(w) * d, ich.y + Math.sin(w) * d);
    if (!erste && abstand(p, ich) < 700) return;
    weit.x = p.x; weit.y = p.y;
    Object.assign(weit.k, { besuch: { x: ich.x, y: ich.y }, besuchBis: s.zeit + 120 + s.zufall() * 90, ziel: null, ruhe: 0 });
    weit.k.pfad.length = 0;
  }
}

/** Schüsse: Leute fliehen, merken sich Gesichter und können versehentlich verletzt werden. */
export function schussZeugen(s, f, ziel, vonMir) {
  if (vonMir && s.zeit >= s.schreckZeit) {
    s.schreckZeit = s.zeit + 1;
    let zeugen = 0;
    for (const p of s.figuren.values()) {
      if (p.art !== 'passant' || !nah(p, f, 280) || p.verletzt) continue;
      if (!(p.k.angstBis > s.zeit)) p.k.ziel = null;
      p.k.angstBis = s.zeit + 7;
      if (!p.k.zeuge && f === s.ich) { p.k.zeuge = true; if (zeugen++ < 3) s.fahndungPlus(0.4); }
    }
  }
  if (!ziel || s.zufall() > 0.05) return;
  for (const p of s.figuren.values()) if (p.art === 'passant' && !p.verletzt && nah(p, ziel, 55)) { verletzen(s, p, vonMir); return; }
}

export function verletzen(s, p, vonMir) {
  p.verletzt = true;
  if (vonMir) s.kreise.leumundPlus('unbeteiligte');
  p.animation = 'liegen';
  p.k.pfad.length = 0;
  p.k.abholung = s.zeit + 40;
  if (!vonMir) return;
  s.ansehenPlus(-10);
  hitzePlus(s, viertelVon(p), 8);
  for (const q of s.figuren.values()) if (q.art === 'passant' && q.haushalt === p.haushalt) q.boese = true;
  s.melden('Eine unbeteiligte Person wurde verletzt. Das vergisst hier niemand.', 'schlecht');
}
