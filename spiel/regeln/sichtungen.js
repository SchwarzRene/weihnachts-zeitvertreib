// Was die Karten zeigen dürfen: Polizei, Rivalen und Mitspieler, die eigene Leute sehen oder ein Informant gemeldet hat.
import { KARTEN } from '../stadt/welt.js';
import { TAG, abstand, lebt } from './werte.js';
import { imWagen, viertelName, viertelVon } from './figuren.js';

const WEITE = 400, SPAEHER = 640, BLEIBT = TAG / 2, HOECHSTENS = 80;
const ARTEN = { polizist: 'polizist', soldat: 'soldat', rivale: 'rivale' };
const GEMELDET = { streifen: 'streife', militaer: 'militaer', razzia: 'polizist', angriff: 'rivale' };

export function sichtungenSekunde(s) {
  const { sichtungen: m, zeit } = s, augen = [{ ...punkt(s.ich), weite: WEITE }];
  for (const f of s.listen.eigene) if (lebt(f)) augen.push({ ...punkt(f), weite: f.auftrag.typ === 'bewachen' && !f.auftrag.figur && !imWagen(f) ? SPAEHER : WEITE });
  const sieht = (id, art, z, mehr) => {
    if (!augen.some((a) => a.karte === z.karte && Math.abs(a.x - z.x) < a.weite && abstand(a, z) < a.weite)) return;
    m.delete(id);
    m.set(id, { art, x: Math.round(z.x), y: Math.round(z.y), karte: z.karte, zeit, quelle: 'leute', ...mehr });
  };
  for (const f of s.figuren.values()) if (Object.hasOwn(ARTEN, f.art) && lebt(f)) sieht(f.id, ARTEN[f.art], f);
  for (const w of s.logistik.fahrzeuge.values()) if (w.art === 'streife' || w.art === 'militaer') sieht(w.id, w.art, { x: w.x, y: w.y, karte: 'stadt' });
  for (const p of s.fremde.values()) for (const f of p.figuren) if (f.art === 'spieler' && lebt(f)) sieht(f.id, 'spieler', f, { name: p.name });
  // Dealer anderer Spieler in einem Viertel von mir
  for (const [id, p] of s.fremde) for (const f of p.figuren) {
    if (f.art !== 'dealer') continue;
    const v = f.karte === 'stadt' && lebt(f) && !s.imKlan(id) ? viertelVon(f) : null;
    f.stoert = Boolean(v) && s.gebiete.get(v)?.besitzer === 'ich' && augen.some((a) => a.karte === 'stadt' && abstand(a, f) < a.weite);
    const key = `stoert:${id}:${v}`;
    if (!f.stoert || (s.gesehen.get(key) ?? 0) > zeit) continue;
    s.gesehen.set(key, zeit + 180);
    s.melden(`Ein Dealer von ${p.name} steht in deinem Viertel ${viertelName(v)}!${s.listen.eigene.some((x) => x.vertreibt) ? '' : ' Vertreib ihn, oder erlaub es deinen Wachen: Wache antippen, „Fremde Dealer angreifen“.'}`, 'schlecht');
  }
  // Was ein Informant sagt, ist nur ein Viertel und kann falsch sein.
  for (const e of s.spitzel.wissen) {
    if (!e.ja || !Object.hasOwn(GEMELDET, e.thema) || zeit - e.zeit > 5 || m.has(`info:${e.id}`)) continue;
    const v = KARTEN.stadt.viertel.find((x) => x.id === e.viertel);
    if (v) m.set(`info:${e.id}`, { art: GEMELDET[e.thema], x: Math.round(v.x + v.b * (0.3 + 0.4 * s.zufall())), y: Math.round(v.y + v.h * (0.3 + 0.4 * s.zufall())), karte: 'stadt', zeit, quelle: 'informant' });
  }
  for (const [id, e] of m) if (zeit - e.zeit > BLEIBT || m.size > HOECHSTENS) m.delete(id);
}
const punkt = (f) => ({ x: f.x, y: f.y, karte: f.karte });
