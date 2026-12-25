// Viertel: Einfluss gewinnen, erobern, verlieren.
import { KARTEN } from '../stadt/welt.js';
import { klemme, lebt, rund } from './werte.js';
import { entfernen, viertelName, viertelVon } from './figuren.js';
import { wuetend } from './kampf.js';

export const wachen = (s, id) => {
  let n = 0;
  for (const f of s.figuren.values()) if (f.art === 'rivale' && f.auftrag.typ === 'wache' && f.auftrag.viertel === id && lebt(f)) n++;
  return n;
};

/** Mein Anteil im Viertel wächst um `menge`, der des Besitzers schrumpft. */
export function einflussBewegen(s, id, menge) {
  const g = s.gebiete.get(id);
  if (!g) return;
  if (g.besitzer === 'ich') { g.einfluss = rund(klemme(g.einfluss + menge, 0, 100), 2); return; }
  g.anteil = rund(klemme(g.anteil + menge, 0, 100), 2);
  if (g.besitzer === null) { g.einfluss = g.anteil; if (g.anteil >= 25) erobern(s, id); return; }
  if (menge <= 0) return;
  if (s.istBande(g.besitzer)) {
    const bewacht = wachen(s, id) > 0;
    g.einfluss = rund(Math.max(bewacht ? Math.min(g.einfluss, 30) : 0, g.einfluss - menge * 0.8), 2);
    if (!bewacht && g.anteil >= 20 && g.einfluss <= g.anteil) erobern(s, id);
    return;
  }
  const besitzer = s.spielerMitNamen(g.besitzer);
  if (besitzer && s.imKlan(besitzer)) return;
  // Ist der Besitzer da, entscheidet er selbst; sonst bröckelt sein Gebiet hier.
  if (besitzer) s.druck.set(id, (s.druck.get(id) ?? 0) + menge);
  else { g.einfluss = rund(Math.max(0, g.einfluss - menge * 0.8), 2); s.geaendert.add(id); }
  if (g.anteil >= 20 && g.einfluss < 5) erobern(s, id);
}

export function erobern(s, id) {
  const g = s.gebiete.get(id), vorher = g.besitzer;
  Object.assign(g, { besitzer: 'ich', einfluss: Math.max(30, Math.round(g.anteil)), anteil: 0 });
  s.geaendert.add(id);
  s.konto.ruf += 20;
  s.melden(`${viertelName(id)} gehört jetzt dir!`, 'gut');
  if (s.istBande(vorher)) {
    wuetend(s, vorher, 30);
    for (const f of [...s.figuren.values()]) if (f.art === 'rivale' && f.besitzer === vorher && f.auftrag.viertel === id && f.auftrag.typ !== 'angriff') entfernen(s, f);
    for (const p of KARTEN.stadt.bauplaetze) {
      const b = s.bauten.get(p.id);
      if (p.viertel !== id || b?.besitzer !== vorher) continue;
      Object.assign(b, { besitzer: 'ich', schaden: 0.6 });
      s.geaendert.add(`bau:${p.id}`);
      s.melden('Ein Gebäude der Bande fällt dir beschädigt in die Hände.', 'gut');
    }
  }
  for (const f of s.listen.eigene) if (f.auftrag.typ === 'angreifen' && f.auftrag.viertel === id) f.auftrag = { typ: 'bewachen', x: rund(f.x), y: rund(f.y) };
}

export function verlieren(s, id, an) {
  const g = s.gebiete.get(id);
  if (g?.besitzer !== 'ich') return;
  Object.assign(g, { besitzer: an, einfluss: an ? 45 : 0, anteil: an ? 15 : 0 });
  s.geaendert.add(id);
  s.melden(an ? `${viertelName(id)} ist an ${s.istBande(an) ? `die Bande ${s.bandenName(an)}` : an} gefallen!` : `Du hast ${viertelName(id)} verloren.`, 'schlecht');
}

/** Einmal pro Sekunde: Besetzer nagen am Einfluss, ungenutzte Gebiete bröckeln. */
export function gebieteSekunde(s) {
  const lage = new Map();
  for (const id of s.gebiete.keys()) lage.set(id, { angreifer: 0, schuetzer: 0, bande: null, stuermer: 0, dealer: 0 });
  for (const f of s.figuren.values()) {
    const typ = f.auftrag.typ;
    if (f.karte !== 'stadt' || !lebt(f) || typ === 'mitfahren' || f.pause || (f.besitzer !== 'ich' && !(typ === 'angriff' && f.auftrag.viertel))) continue;
    const l = lage.get(viertelVon(f));
    if (!l) continue;
    if (typ === 'angriff') { l.angreifer++; l.bande = f.besitzer; } else if (f.art === 'kaempfer') { l.schuetzer++; if (typ === 'angreifen') l.stuermer++; } else if (f.art === 'dealer' && f.rolle !== 'fuehrer') l.dealer++;
  }
  for (const [id, l] of lage) {
    const g = s.gebiete.get(id), bande = s.istBande(g.besitzer);
    if (g.besitzer === 'ich') {
      if (l.angreifer && !l.schuetzer) g.einfluss -= 0.5 * Math.min(3, l.angreifer);
      else if (!l.dealer && !l.schuetzer) g.einfluss -= 0.04;
      else if (l.schuetzer && g.einfluss < 60) g.einfluss += 0.05;
      g.einfluss = rund(klemme(g.einfluss, 0, 100), 2);
      if (g.einfluss <= 0) verlieren(s, id, l.bande);
    } else if (l.stuermer && !(bande && wachen(s, id))) einflussBewegen(s, id, 0.5 * Math.min(4, l.stuermer));
    else if (bande && g.einfluss < 70) g.einfluss = rund(g.einfluss + 0.05, 2);
  }
}
