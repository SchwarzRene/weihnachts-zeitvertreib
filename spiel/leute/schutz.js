// Beschützer und bezahlte Polizei. `figur.beschuetzt` sagt, auf wen jemand aufpasst; der Auftrag `streife` läuft eine Runde durch ein Viertel.
// `polizeiSchutz`: Ein Beamter begleitet den Spieler gegen Tagessatz, vertreibt Räuber und übersieht kleine Mengen. Es kann auffliegen.

import { viertelBei, zufallspunkt } from '../stadt/welt.js';
import { heim, ortFuer, ORTSANGABE } from '../regeln/orte.js';
import { NAH, ORT_NAH, TAG, abstand, dollar, ganz, istObjekt, lebt, nah, rund, zahl } from '../regeln/werte.js';
import { freierPunkt, gehen, hat, hinkommen, nachKarte, sieht, sprich, tempoVon, viertelName, viertelVon } from '../regeln/figuren.js';
import { kaempfen, naechsterFeind, naechsterStoerer, vertreibenMelden } from '../regeln/kampf.js';
import { hitzePlus, polizist } from '../regeln/polizei.js';
import { abziehen } from '../regeln/gefahr.js';
import { bestechen } from '../regeln/befehle.js';

const ja = (text = '', mehr) => ({ ok: true, text, ...mehr });
const nein = (text, mehr) => ({ ok: false, text, ...mehr });
const PUNKTE = 8, KLEIN = 5, SPERRE = 3 * TAG, RUNDEN = new Map();

/** Auf wen diese Person aufpasst: Figur-ID, 'ich', { viertel } oder nichts. */
export function beschuetztSetzen(s, f) {
  const a = f.auftrag, bewaffnet = f.art === 'kaempfer' || f.waffe !== 'keine';
  const w = a.typ === 'bewachen' ? a.figur ?? { viertel: viertelBei(f.karte, a.x ?? f.x, a.y ?? f.y)?.id ?? '' } : a.typ === 'folgen' && bewaffnet ? 'ich' : a.typ === 'streife' ? { viertel: a.viertel } : null;
  if (w === null) delete f.beschuetzt; else f.beschuetzt = w;
}

// --- Streife ---

/** Acht Punkte auf Gehwegen, im Kreis durch das Viertel. */
export function streifenRunde(viertel) {
  let r = RUNDEN.get(viertel);
  if (r) return r;
  let n = 7;
  const zufall = () => ((n = (n * 16807) % 2147483647) / 2147483647), proben = Array.from({ length: 250 }, () => zufallspunkt('stadt', viertel, zufall));
  const x = proben.reduce((a, p) => a + p.x, 0) / proben.length, y = proben.reduce((a, p) => a + p.y, 0) / proben.length;
  const bx = Math.max(...proben.map((p) => Math.abs(p.x - x))) * 0.65, by = Math.max(...proben.map((p) => Math.abs(p.y - y))) * 0.65;
  r = Array.from({ length: PUNKTE }, (_, i) => { const z = { x: x + Math.cos((i / PUNKTE) * 6.283) * bx, y: y + Math.sin((i / PUNKTE) * 6.283) * by }; return proben.reduce((a, b) => (abstand(b, z) < abstand(a, z) ? b : a)); });
  RUNDEN.set(viertel, r);
  return r;
}

/** Wer im selben Viertel Streife geht, teilt sich die Runde. */
function naechsterPunkt(s, f) {
  const { k } = f, v = f.auftrag.viertel, alle = s.listen.eigene.filter((g) => g.auftrag.typ === 'streife' && g.auftrag.viertel === v && lebt(g)).map((g) => g.id).sort();
  const n = Math.max(1, Math.min(PUNKTE / 2, alle.length)), i = Math.max(0, alle.indexOf(f.id)) % n, von = Math.floor((i * PUNKTE) / n), laenge = Math.floor(((i + 1) * PUNKTE) / n) - von;
  const schluessel = `${v}|${i}|${n}`;
  if (k.runde?.schluessel !== schluessel) k.runde = { schluessel, j: 0 };
  // Allein geht es immer im Kreis, zu mehreren im eigenen Abschnitt hin und zurück.
  const j = k.runde.j % (n === 1 ? PUNKTE : Math.max(1, 2 * laenge - 2));
  return streifenRunde(v)[(von + (n === 1 || j < laenge ? j : 2 * laenge - 2 - j)) % PUNKTE];
}

/** Was eine Streife bemerkt. Sie warnt oder greift ein, je nach Art. */
function umsehen(s, f) {
  const { k } = f, v = f.auftrag.viertel, feige = hat(f, 'feige'), mutig = hat(f, 'mutig');
  for (const g of s.figuren.values()) {
    const art = g.art === 'raeuber' && g.auftrag.typ !== 'abzug' ? 'raeuber' : g.art === 'rivale' ? (g.auftrag.typ === 'angriff' ? 'angriff' : 'rivale') : (g.art === 'polizist' || g.art === 'soldat') && g.auftrag.typ !== 'begleiter' ? 'polizei' : null;
    if (!art || !lebt(g) || !sieht(f, g, 300)) continue;
    const boese = art === 'raeuber' || art === 'angriff', schluessel = `streife:${v}:${art}`;
    if (!((s.gesehen.get(schluessel) ?? 0) > s.zeit)) {
      s.gesehen.set(schluessel, s.zeit + (boese ? 60 : 180));
      const wer = art === 'polizei' ? 'Polizei' : art === 'raeuber' ? 'Räuber' : s.bandenName(g.besitzer);
      s.melden(`${f.name}: ${wer} ${ORTSANGABE[v] ?? ''}.${boese ? (feige ? ' Ich halte mich raus.' : ' Ich kümmere mich.') : ''}`, boese ? 'schlecht' : 'info');
    }
    if (!boese) continue;
    if (feige) { k.flieht = s.zeit + 8; return; }
    // Wer mutig ist, geht sofort dazwischen. Sonst reicht oft schon, dass jemand hinsieht.
    if (!mutig && art === 'raeuber' && f.waffe !== 'keine' && !g.k.gestellt) { g.k.gestellt = true; if (s.zufall() < 0.5) { sprich(s, f, 'kaempfer'); abziehen(s, g); continue; } }
    k.gegner = g.id; g.feind = true;
    return;
  }
}

/** Auftrag `streife`. */
export function streifeTick(s, f, dt) {
  const { k, auftrag: a } = f;
  if (f.karte !== 'stadt') { nachKarte(s, f, dt, 'stadt'); return; }
  let g = k.gegner ? s.figur(k.gegner) : null;
  if (g && (!lebt(g) || !nah(f, g, 420) || (g.netz && !g.feind && !(f.vertreibt && g.stoert)))) g = k.gegner = null;
  if (f.leben < f.maxLeben * 0.25 && s.zeit - k.treffer < 8) k.flieht = s.zeit + 12;
  if (k.flieht > s.zeit) { k.gegner = null; gehen(s, f, dt, heim(s), tempoVon(f) * 1.2, 60); return; }
  if (g) return kaempfen(s, f, dt, g);
  if (s.zeit >= k.denken) {
    k.denken = s.zeit + 0.8 + s.zufall() * 0.4;
    umsehen(s, f);
    if (!k.gegner && !hat(f, 'feige')) k.gegner = naechsterFeind(s, f, 220)?.id ?? null;
    if (!k.gegner && f.vertreibt && !(k.flieht > s.zeit)) { const z = naechsterStoerer(s, f, 370); if (z) { k.gegner = z.id; vertreibenMelden(s, f, z); } }
    if (k.gegner) return;
  }
  if (k.ruhe > s.zeit) { f.animation = 'stehen'; return; }
  if (hinkommen(s, f, dt, naechsterPunkt(s, f), tempoVon(f) * 0.7, 30)) { if (k.runde) k.runde.j++; k.ruhe = s.zeit + 1 + s.zufall() * 3; }
}

// --- Bezahlte Polizei ---

export class Schutz {
  constructor(s, stand) {
    this.s = s;
    const b = istObjekt(stand?.begleit) ? stand.begleit : null, rest = zahl(b?.rest, 0, 7 * TAG, 0);
    this.begleit = rest ? { bis: s.zeit + rest, seit: s.zeit - zahl(b.alt, 0, 30 * TAG, 0), id: null } : null;
    this.sperre = s.zeit + zahl(stand?.sperre, 0, SPERRE, 0);
  }
  stand() {
    const { s, begleit: b } = this;
    return { ...(b && { begleit: { rest: rund(b.bis - s.zeit), alt: rund(s.zeit - b.seit) } }), ...(this.sperre > s.zeit && { sperre: rund(this.sperre - s.zeit) }) };
  }

  get beamter() { const f = this.begleit && this.s.figuren.get(this.begleit.id); return f && lebt(f) ? f : null; }
  /** Sieht der Begleiter gerade weg? Nur bei kleinen Mengen. */
  deckt() { const f = this.beamter; return Boolean(f) && nah(f, this.s.ich, 350) && this.s.konto.ware <= KLEIN; }
  /** Tagessatz aus den Bestechungswerten. */
  get tagessatz() { return bestechen(this.s, 'polizei', { geld: Infinity }, true).preis; }

  befehl(d, test) {
    const { s } = this, figur = typeof d.figur === 'string' && d.figur !== 'ich' ? s.figuren.get(d.figur) : null;
    const beamter = figur?.art === 'polizist' && !figur.k.zivil && lebt(figur) ? figur : null, tage = ganz(d.tage, 1, 7, 1);
    const preis = this.tagessatz * tage, mehr = { preis, zahlart: 'bar' };
    if (typeof d.figur === 'string' && d.figur !== 'ich' && !beamter) return nein('Das ist kein Polizist.');
    if (this.begleit) return nein('Du hast schon Begleitschutz.', mehr);
    if (this.sperre > s.zeit) return nein('Nach dem Skandal traut sich keiner.', mehr);
    if (s.polizeiAlarm > s.zeit) return nein('Jetzt redet hier keiner mit dir.', mehr);
    const wache = s.ich.karte === 'stadt' && nah(s.ich, { ...ortFuer(s, 'stadt', 'wache'), karte: 'stadt' }, ORT_NAH);
    const nahe = beamter ? nah(beamter, s.ich, NAH) : wache || [...s.figuren.values()].some((f) => f.art === 'polizist' && lebt(f) && nah(f, s.ich, 200));
    if (!nahe) return nein('Sprich einen Polizisten an oder geh zur Wache.', mehr);
    if (s.konto.geld < preis) return nein(`Kostet ${dollar(preis)} bar.`, mehr);
    if (test) return ja('', mehr);
    s.zahlen(preis);
    s.zaehlen('bestochen', 1, { wer: 'polizei' });
    this.begleit = { bis: s.zeit + tage * TAG, seit: s.zeit, id: null };
    if (beamter) this.#zuteilen(beamter);
    return ja(`Ein Polizist begleitet dich ${tage === 1 ? 'einen Tag' : `${tage} Tage`}.`, mehr);
  }

  #zuteilen(f) { f.auftrag = { typ: 'begleiter' }; f.k.hilft = null; f.k.jagd = 0; f.k.pfad.length = 0; this.begleit.id = f.id; }

  #ende(text, art = 'info') {
    const f = this.begleit && this.s.figuren.get(this.begleit.id);
    if (f) f.auftrag = { typ: 'streife', bis: this.s.zeit + 20 };
    this.begleit = null;
    this.s.melden(text, art);
  }

  skandal() {
    const { s } = this, v = viertelVon(s.ich);
    this.sperre = s.zeit + SPERRE;
    s.gunst.polizei = s.gunst.laster = 0;
    s.fahndungPlus(25); s.ansehenPlus(-15);
    if (s.ich.karte === 'stadt') hitzePlus(s, v, 20);
    this.#ende('Skandal! Dein bezahlter Polizist ist aufgeflogen. Alle Zeitungen schreiben darüber.', 'schlecht');
  }

  sekunde() {
    const { s } = this;
    for (const f of s.listen.eigene) beschuetztSetzen(s, f);
    const b = this.begleit;
    if (!b) return;
    if (s.zeit >= b.bis) return this.#ende('Der Begleitschutz ist abgelaufen.');
    if (s.polizeiAlarm > s.zeit) return this.#ende('Du hast auf die Polizei losgehen lassen. Dein Begleiter ist weg.', 'schlecht');
    let f = s.figuren.get(b.id);
    if (f && !lebt(f)) return this.#ende('Dein Begleiter ist ausgefallen.', 'schlecht');
    if (!f) {
      const p = freierPunkt(s.ich.karte, s.ich.x - 40, s.ich.y + 20);
      f = polizist(s, { ...p, karte: s.ich.karte }, { typ: 'begleiter' });
      b.id = f.id;
    }
    // Je heißer es ist und je länger er mitläuft, desto eher redet jemand.
    const hitze = s.ich.karte === 'stadt' ? s.hitze.get(viertelVon(s.ich)) ?? 0 : 0;
    if (s.zufall() < (0.04 / TAG) * (1 + hitze / 20) * (1 + (0.5 * (s.zeit - b.seit)) / TAG)) return this.skandal();
    let weg = 0;
    for (const g of s.figuren.values()) if (g.art === 'raeuber' && g.auftrag.typ !== 'abzug' && g.auftrag.ziel === 'ich' && nah(g, f, 450)) { abziehen(s, g); weg++; }
    if (weg) s.melden('Die Räuber sehen die Uniform und drehen ab.', 'gut');
  }
}

/** Der Begleiter bleibt an der Seite des Spielers. */
export function begleiterTick(s, f, dt) {
  const { ich } = s, d = abstand(f, ich);
  if (s.schutz.begleit?.id !== f.id) { f.auftrag = { typ: 'streife', bis: s.zeit + 20 }; return; }
  if (f.karte !== ich.karte || d > 1400) { const p = freierPunkt(ich.karte, ich.x - 60, ich.y + 40); Object.assign(f, { karte: ich.karte, x: p.x, y: p.y }); f.k.pfad.length = 0; return; }
  if (d > 70 || (f.k.pfad.length && d > 45)) gehen(s, f, dt, d < 200 ? freierPunkt(f.karte, ich.x - 36, ich.y + 14) : ich, d > 120 ? 160 : 110, 16); else f.animation = 'stehen';
}
