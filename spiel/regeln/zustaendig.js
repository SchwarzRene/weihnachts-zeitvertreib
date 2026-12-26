// Wer sich um ein Haus kümmert: passt auf, repariert, lässt wartende Ware abholen. Felder und Viertel gehören markt.js.
import { BAUTEN, abstand, lebt, rund } from './werte.js';
import { hat, imWagen, istEigen } from './figuren.js';
import { bauname, platzDaten, reparieren } from './bauten.js';
import { auftragSetzen } from './handlungen.js';
import { nachbuchen } from '../handel/waren.js';

const ja = (text = '') => ({ ok: true, text });
const nein = (text) => ({ ok: false, text });
const DABEI = 400;

export function zustaendigLaden(s, g) {
  const m = new Map();
  for (const [ziel, id] of (Array.isArray(g) ? g : []).slice(0, 60).filter(Array.isArray)) if (s.bauten.get(ziel)?.besitzer === 'ich' && istEigen(s.figuren.get(id)) && ![...m.values()].includes(id)) m.set(ziel, id);
  return m;
}

const posten = (ziel) => { const p = platzDaten(ziel); return { typ: 'bewachen', x: Math.round(p.x), y: Math.round(p.y + 30) }; };
const amPosten = (f, ziel) => { const p = posten(ziel); return f.auftrag.typ === 'bewachen' && f.auftrag.x === p.x && f.auftrag.y === p.y; };

export function zustaendig(s, d, test) {
  if (d.ziel === undefined || typeof d.ziel !== 'string') return nein('Worum denn?');
  if (s.markt.felder.has(d.ziel) || s.markt.preise.has(d.ziel)) return test ? ja() : s.markt.befehl('zustaendig', d);
  if (s.bauten.get(d.ziel)?.besitzer !== 'ich') return nein('Das gehört dir nicht.');
  if (d.figur === null || d.figur === undefined) { if (!test) s.zustaendig.delete(d.ziel); return ja('Ab jetzt kümmerst du dich selbst.'); }
  const f = typeof d.figur === 'string' ? s.figuren.get(d.figur) : null;
  if (!istEigen(f)) return nein('Das ist keiner von deinen Leuten.');
  if (!lebt(f)) return nein(`${f.name} liegt am Boden.`);
  if (f.vorarbeiter) return nein(`${f.name} plant schon die Runden.`);
  if (test) return ja();
  if (!auftragSetzen(s, f, posten(d.ziel))) return nein(`${f.name} sitzt gerade fest und kann nicht umkehren.`);
  for (const [ziel, id] of s.zustaendig) if (id === f.id) s.zustaendig.delete(ziel);
  s.zustaendig.set(d.ziel, f.id);
  return ja(`${f.name} kümmert sich ab jetzt darum: ${bauname(s, d.ziel)}.`);
}

/** Alle zehn Sekunden: Je treuer und erfahrener jemand ist, desto zügiger ist alles in Ordnung. */
export function zustaendigRunde(s) {
  for (const [ziel, id] of s.zustaendig) {
    const f = s.figuren.get(id), b = s.bauten.get(ziel);
    if (!istEigen(f) || b?.besitzer !== 'ich' || !amPosten(f, ziel)) {
      s.zustaendig.delete(ziel);
      if (b?.besitzer === 'ich') s.melden(`Niemand kümmert sich mehr darum: ${bauname(s, ziel)}.`, 'info');
      continue;
    }
    if (!lebt(f) || imWagen(f) || f.karte !== 'stadt' || abstand(f, platzDaten(ziel)) > DABEI || b.fertigIn > 0) continue;
    f.erfahrung = rund(f.erfahrung + 0.1, 2);
    if (s.zufall() > 0.3 + f.werte.loyalitaet * 0.1 + Math.min(0.2, f.erfahrung / 200)) continue;
    if (b.schaden >= 0.05) reparieren(s, { platz: ziel });
    abholen(s, ziel, b);
    zugreifen(s, f, ziel);
  }
}

/** Was am Kai oder am Bahnhof liegt, holt ein freier Laster ins eigene Lager. */
function abholen(s, ziel, b) {
  if (b.art !== 'lager' || s.logistik.frei(ziel) < 5) return;
  const von = [...s.logistik.wartend].filter(([, n]) => n >= 1).sort((x, y) => y[1] - x[1])[0]?.[0];
  if (!von || [...s.logistik.fahrzeuge.values()].some((w) => w.auftrag?.von === von && w.auftrag.nach === ziel)) return;
  const w = [...s.logistik.fahrzeuge.values()].find((x) => x.besitzer === 'ich' && x.zustand === 'wartet' && !x.auftrag && !x.pendelt && !x.gefahr && !x.ladung && !x.unfall && !x.reise);
  if (w) s.logistik.befehl('fahren', { fahrzeug: w.id, von, nach: ziel });
}

/** Wer nicht treu ist, bedient sich, ohne dass es jemand meldet. */
function zugreifen(s, f, ziel) {
  if (hat(f, 'treu') || f.werte.loyalitaet > (hat(f, 'gierig') ? 3.5 : 2.5) || s.zufall() > 0.12) return;
  const n = Math.min(2, Math.floor(s.logistik.bestand.get(ziel) ?? 0)), kasse = BAUTEN[s.bauten.get(ziel).art].einnahme * 0.03;
  if (n) { const vorher = f.ware; nachbuchen(f, vorher, s.logistik.entnehmen(ziel, n, null, f)); }
  else if (kasse > 0 && s.konto.bank > kasse) { s.konto.bank = rund(s.konto.bank - kasse, 2); f.geld = rund(f.geld + kasse, 2); }
}
