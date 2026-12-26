// Die Wache auf der eigenen Seite: Gegen Geld holt sie fremde Dealer und Banden aus meinen Vierteln und lässt meine Leute in Ruhe.
import { TAG, abstand, dollar, lebt, rund } from './werte.js';
import { imWagen, viertelVon } from './figuren.js';
import { abziehen } from './gefahr.js';
import { geschmiert, polizist, verhaften } from './polizei.js';

const JE_SEKUNDE = 1 / 60, HOECHSTENS = 3 * TAG, LUFT = 0.2 * TAG;
const ja = (text, mehr) => ({ ok: true, text, ...mehr }), nein = (text, mehr) => ({ ok: false, text, ...mehr });
const mein = (s, v) => s.gebiete.get(v)?.besitzer === 'ich';

/** Befehl `polizeiJagd`: `wachleiter` ist der Preis fürs bloße Wegschauen, das ist hier mit drin. */
export function jagdBezahlen(s, wachleiter, test) {
  const preis = Math.round((wachleiter * 1.8) / 10) * 10, mehr = { preis, zahlart: 'bar' };
  if (!s.nahe('polizei')) return nein('Dafür musst du zur Wache.', mehr);
  if (![...s.gebiete.keys()].some((v) => mein(s, v))) return nein('Dafür brauchst du erst ein eigenes Viertel.', mehr);
  if (s.gunst.jagd > HOECHSTENS - TAG) return nein('Länger im Voraus nimmt die Wache kein Geld.', mehr);
  if (s.konto.geld < preis) return nein(`Kostet ${dollar(preis)} bar.`, mehr);
  if (test) return ja('', mehr);
  s.konto.geld = rund(s.konto.geld - preis, 2);
  s.bestochen++;
  s.zaehlen('bestochen', 1, { wer: 'polizei' });
  s.gunst.jagd += TAG;
  s.gunst.polizei = Math.max(s.gunst.polizei, s.gunst.jagd);
  return ja('Einen Spieltag lang holt die Polizei fremde Dealer aus deinen Vierteln. Deine Leute lässt sie eher in Ruhe.', mehr);
}

/**
 * Damit die Streifen meine Laster in Ruhe lassen. Beim ersten Mal muss ich selbst hin, danach nimmt die Wache das Geld auch von meinen Leuten.
 * `b` ist die Tasche, aus der bezahlt wird. Der Preis steigt nicht durchs Bezahlen selbst, sonst lohnte sich ein täglicher Bote nicht.
 */
export function lasterBezahlen(s, f, b, test) {
  const n = [...s.logistik.fahrzeuge.values()].filter((x) => x.besitzer === 'ich' && !x.reise).length;
  const preis = Math.round(((150 + 60 * n + Math.min(1500, s.konto.ruf)) * (1 - 0.3 * s.konto.ansehen / 100)) / 10) * 10, mehr = { preis, zahlart: 'bar' };
  if (!n) return nein('Dafür brauchst du erst einen Laster.');
  if (f !== s.ich && !s.gunst.lasterKennt) return nein('Die Wache kennt deine Leute nicht. Geh das erste Mal selbst hin.', mehr);
  if (s.gunst.laster > TAG / 2) return nein('Für heute ist schon bezahlt.', mehr);
  if (b.geld < preis) return nein(`Kostet ${dollar(preis)} bar.`, mehr);
  if (test) return ja('', mehr);
  b.geld = rund(b.geld - preis, 2);
  s.zaehlen('bestochen', 1, { wer: 'polizei' });
  // Etwas mehr als ein Tag: So reißt es nicht ab, wenn der Bote einmal länger braucht
  s.gunst.laster = TAG + LUFT;
  const neu = f === s.ich && !s.gunst.lasterKennt;
  if (f === s.ich) s.gunst.lasterKennt = 1;
  return ja(`Einen Spieltag lang winkt die Polizei deine Laster meistens durch.${neu ? ' Ab jetzt kannst du auch jemanden mit dem Geld schicken.' : ''}`, mehr);
}

/** Einmal pro Sekunde, solange bezahlt ist. */
export function jagdSekunde(s) {
  if (s.gunst.laster > 0 && !(s.gunst.laster = Math.max(0, s.gunst.laster - 1))) s.melden('Das Geld für die Wache ist aufgebraucht. Deine Laster werden wieder öfter angehalten.', 'info');
  if (!(s.gunst.jagd > 0)) return;
  s.gunst.jagd = Math.max(0, s.gunst.jagd - 1);
  if (!s.gunst.jagd) s.melden('Dein Geld für die Wache ist aufgebraucht. Fremde Dealer holt sie jetzt nicht mehr.', 'info');
  for (const [id, p] of s.fremde) {
    if (s.imKlan(id)) continue;
    const f = p.figuren.find((g) => g.art === 'dealer' && g.karte === 'stadt' && lebt(g) && mein(s, viertelVon(g)));
    if (!f || s.zufall() > JE_SEKUNDE) continue;
    streifeHin(s, f);
    // Ob es klappt, entscheidet der Besitzer: Auch er kann die Polizei bezahlt haben
    s.raus('anzeige', { an: id, figur: f.id.slice(id.length + 1) });
  }
  // Schläger einer Bande, die in mein Viertel einfallen
  const r = [...s.figuren.values()].find((g) => g.art === 'rivale' && g.auftrag.typ === 'angriff' && g.karte === 'stadt' && lebt(g) && mein(s, viertelVon(g)));
  if (!r || s.zufall() > JE_SEKUNDE * 4) return;
  streifeHin(s, r);
  for (const g of s.figuren.values()) if (g.art === 'rivale' && g.besitzer === r.besitzer && g.auftrag.typ === 'angriff' && g.karte === r.karte && abstand(g, r) < 500) abziehen(s, g, 40);
  s.melden(`Die Polizei verjagt ${s.bandenName(r.besitzer)} aus deinem Viertel.`, 'gut');
}
/** Nur wer in der Nähe steht, sieht die Beamten kommen. */
function streifeHin(s, f) {
  if (s.ich.karte === 'stadt' && abstand(s.ich, f) < 900) polizist(s, { x: f.x + 60, y: f.y, karte: 'stadt' }, { typ: 'streife', x: f.x, y: f.y, bis: s.zeit + 20 });
}

/** Ein anderer Spieler hat bezahlt, und mein Dealer steht in seinem Viertel. */
export function anzeigeRein(s, figur, vonId) {
  const f = typeof figur === 'string' ? s.figuren.get(figur) : null;
  if (f?.besitzer !== 'ich' || f.art !== 'dealer' || f.karte !== 'stadt' || !lebt(f) || imWagen(f) || s.imKlan(vonId) || s.haft.length >= 12) return;
  const v = viertelVon(f);
  if (s.spielerMitNamen(s.gebiete.get(v)?.besitzer) !== vonId) return;
  if ((s.gunst.polizei > 0 || geschmiert(s, v)) && s.zufall() < 0.7) { s.melden(`Die Polizei wollte ${f.name} mitnehmen. Dein Geld hat geholfen.`, 'info'); return; }
  verhaften(s, f, 'jemand hat die Wache bezahlt');
  s.raus('festgenommen', { an: vonId });
}
