// Was jemand gerade tut und danach vorhat. Befehle hängen hinten an oder streichen einen Eintrag; gespeichert ist alles im Auftrag selbst.
import { auftragSetzen } from './handlungen.js';
import { lebt } from './werte.js';

const HOECHSTENS = 12;
const nein = (text) => ({ ok: false, text }), ja = (text = '') => ({ ok: true, text });

/** Offene Schritte in der Reihenfolge, in der sie drankommen: [Nummer im Auftrag]. */
const offen = (a) => {
  const i = Math.min(a.i ?? 0, a.schritte.length), alle = a.schritte.map((_, n) => n);
  return a.wiederholen && a.art !== 'vorarbeiter' ? [...alle.slice(i), ...alle.slice(0, i)] : alle.slice(i);
};

/** [{ nr, text, laeuft }]: nr ist die Nummer zum Streichen ('jetzt' = Dauerauftrag, 'danach' = was anschließend weiterläuft). */
export function warteschlange(s, f, satz, dauer) {
  if (!f) return [];
  const a = f.auftrag;
  if (a.typ === 'warten') return [];
  if (a.typ !== 'liste') return [{ nr: 'jetzt', text: dauer(a), laeuft: true }];
  const l = offen(a).map((nr, k) => ({ nr, text: satz(a.schritte[nr]), laeuft: k === 0 }));
  if (!l.length && a.art === 'vorarbeiter') l.push({ nr: null, text: 'plant die nächste Runde', laeuft: true });
  if (a.vorher && a.vorher.typ !== 'warten' && !a.wiederholen) l.push({ nr: 'danach', text: dauer(a.vorher), laeuft: false });
  return l;
}

/** anhaengen { figur, schritt }: `liste` ist der schon geprüfte Auftrag aus diesem einen Schritt. */
export function anhaengen(s, f, liste, test) {
  const a = f.auftrag, neu = liste.schritte[0];
  if (a.typ === 'liste') {
    if (offen(a).length >= HOECHSTENS) return nein('Mehr passt nicht auf die Liste.');
    if (test) return ja();
    // Erledigtes fällt weg, damit die Liste nicht wächst.
    if (!a.wiederholen && a.i) { a.schritte = a.schritte.slice(a.i); a.i = 0; }
    a.schritte.push(neu);
    // Was der Spieler selbst sagt, geht vor: Aus dem Gang für den Manager wird ein eigener Auftrag.
    if (a.art === 'manager') { delete a.art; delete a.von; a.ausKasse = true; }
  } else {
    if (test) return ja();
    if (!auftragSetzen(s, f, { ...liste, ausKasse: true })) return nein(`${f.name} sitzt gerade fest.`);
  }
  return ja(`${f.name}: kommt danach dran.`);
}

/** streichen { figur, nr }: genau diesen einen Eintrag. */
export function streichen(s, f, nr, test) {
  const a = f.auftrag;
  if (!lebt(f)) return nein(`${f.name} liegt am Boden.`);
  if (nr === 'jetzt' && a.typ !== 'liste' && a.typ !== 'warten') {
    if (test) return ja();
    return auftragSetzen(s, f, { typ: 'warten', halt: true }) ? ja(`${f.name} hört damit auf.`) : nein(`${f.name} sitzt gerade fest.`);
  }
  if (a.typ !== 'liste') return nein('Da gibt es nichts zu streichen.');
  if (nr === 'danach' && a.vorher) { if (!test) a.vorher = null; return ja('Gestrichen.'); }
  if (!Number.isInteger(nr) || !offen(a).includes(nr)) return nein('Das steht nicht mehr auf der Liste.');
  if (test) return ja();
  const i = a.i ?? 0;
  if (nr === i) {
    s.logistik.reiseAbbrechen(f.id);
    Object.assign(f.k, { seit: undefined, warteplatz: null, kasse: false, kasseWar: false, reise: null });
    f.k.pfad.length = 0;
  }
  a.schritte.splice(nr, 1);
  if (nr < i) a.i = i - 1;
  if (!a.schritte.length && a.art !== 'vorarbeiter') a.wiederholen = false;
  return ja('Gestrichen.');
}
