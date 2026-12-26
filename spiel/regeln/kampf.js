// Straßenkämpfe: wer gegen wen, Treffer, Umfallen, Beute.
import { heim } from './orte.js';
import { rennen } from './rennen.js';
import { freieSicht } from '../stadt/welt.js';
import { EIGENE, SCHUTZ, WAFFEN, abstand, dollar, klemme, lebt, nah, rund, zahl } from './werte.js';
import { entfernen, freierPunkt, gehen, hat, hinkommen, imWagen, istEigen, ort, punktIn, schaue, sieht, sprich, tempoVon, viertelVon } from './figuren.js';
import { einflussBewegen } from './gebiete.js';
import { schussZeugen } from './passanten.js';
import { eingreifen, hitzePlus, laerm, wacheGreiftEin, wacheJagtMich } from './polizei.js';
import { trefferSenden } from './netz.js';
import { eigenesOpfer, gewoehnlich, personGetroffen } from './tat.js';
import { geben, nehmen, umladen } from '../handel/waren.js';

const imKrieg = (s, f) => (s.krieg.get(f.besitzer) ?? 0) > s.zeit && !s.imKlan(f.besitzer);

/** Baut einmal pro Tick die Listen, damit die Suche nach Gegnern billig bleibt. */
export function listenBauen(s) {
  const l = { eigene: [], feinde: [] };
  for (const f of s.figuren.values()) {
    if (f.besitzer === 'ich' && EIGENE.includes(f.art)) l.eigene.push(f);
    else if (f.art !== 'passant' && f !== s.ich) { f.feind = istFeind(s, f); if (f.feind && lebt(f)) l.feinde.push(f); }
  }
  for (const spieler of s.fremde.values()) {
    if (!Array.isArray(spieler?.figuren)) continue;
    for (const f of spieler.figuren) { f.feind = imKrieg(s, f); if (f.feind && lebt(f)) l.feinde.push(f); }
  }
  s.listen = l;
}

function istFeind(s, f) {
  if (f.art === 'raeuber') return f.auftrag.typ !== 'abzug' || nah(f, s.ich, 300);
  if (f.art === 'rivale') return f.auftrag.typ === 'angriff' || (s.alarm.get(f.auftrag.viertel) ?? 0) > s.zeit || ((s.wut.get(f.besitzer) ?? 0) >= 80 && nah(f, s.ich, 200));
  if (f.art === 'polizist' || f.art === 'soldat') return s.polizeiAlarm > s.zeit && f.karte === s.ich.karte;
  return false;
}

export function naechsterFeind(s, f, weite) {
  let bester = null, d = weite;
  for (const g of s.listen.feinde) {
    if (g.karte !== f.karte || !lebt(g)) continue;
    const e = abstand(f, g);
    if (e < d) { d = e; bester = g; }
  }
  return bester && (d < 60 || freieSicht(f.karte, f, bester)) ? bester : null;
}

/** Nächster Dealer eines anderen Spielers in einem Viertel von mir. Nur wer den Auftrag dazu hat, geht auf ihn los. */
export function naechsterStoerer(s, f, weite) {
  let bester = null, d = weite;
  for (const p of s.fremde.values()) for (const g of p.figuren) if (g.stoert && g.karte === f.karte && lebt(g) && abstand(f, g) < d) { d = abstand(f, g); bester = g; }
  return bester;
}
export function vertreibenMelden(s, f, g) {
  const key = `vertreibt:${g.netz}`;
  if ((s.gesehen.get(key) ?? 0) > s.zeit) return;
  s.gesehen.set(key, s.zeit + 60);
  s.melden(`${f.name} geht auf den Dealer von ${s.fremde.get(g.netz)?.name ?? 'jemand anderem'} los.`, 'info');
}

/** Nächste wehrhafte Person von mir, die ein Feind angreifen würde. */
export function naechsterVonMir(s, f, weite) {
  let bester = null, d = weite;
  const pruefe = (g, zusatz) => {
    if (g.karte !== f.karte || !lebt(g) || imWagen(g)) return;
    const e = abstand(f, g) + zusatz;
    if (e < d) { d = e; bester = g; }
  };
  if (s.angreifbar) pruefe(s.ich, 20);
  for (const g of s.listen.eigene) if (g.art === 'kaempfer' || g.waffe !== 'keine') pruefe(g, 0);
  for (const g of s.bewohner?.mannschaften.gesichter.values() ?? []) if (g.f.waffe !== 'keine' && !g.f.verletzt) pruefe(g.f, 0);
  return bester && (d < 80 || freieSicht(f.karte, f, bester)) ? bester : null;
}

/** Geht auf den Gegner zu und greift an, sobald Reichweite und Sicht stimmen. */
export function kaempfen(s, f, dt, gegner) {
  const w = WAFFEN[f.waffe], { k } = f, d = abstand(f, gegner);
  if (s.zeit >= (k.sichtZeit ?? 0)) { k.sicht = d < 40 || freieSicht(f.karte, f, gegner); k.sichtZeit = s.zeit + 0.3; }
  if (d > w.reichweite * 0.92 || !k.sicht) {
    gehen(s, f, dt, gegner, tempoVon(f), 24);
    return;
  }
  k.pfad.length = 0;
  schaue(f, gegner.x - f.x, gegner.y - f.y);
  f.animation = 'zielen';
  if (s.zeit < k.feuer) return;
  k.feuer = s.zeit + w.pause * (0.9 + s.zufall() * 0.3);
  angriff(s, f, gegner);
}

/** `gezielt`: true oder false, wenn schon feststeht, ob die Kugel trifft (Spieler zielt selbst). */
export function angriff(s, f, ziel, gezielt) {
  const w = WAFFEN[f.waffe], fern = w.reichweite > 60, d = abstand(f, ziel), vonMir = f === s.ich || istEigen(f) || Boolean(f.mannschaft);
  const chance = klemme(0.32 + f.werte.kampf * 0.1 - (fern ? (d / w.reichweite) * 0.25 : 0) - (ziel.animation === 'gehen' ? 0.1 : 0), 0.1, 0.92);
  const treffer = gezielt ?? s.zufall() < chance;
  if (fern) {
    const streuung = () => (treffer ? 0 : (s.zufall() - 0.5) * 70);
    s.effekt({ typ: 'schuss', x: f.x, y: f.y, zuX: ziel.x + streuung(), zuY: ziel.y + streuung(), karte: f.karte });
    if (f.karte === 'stadt') laerm(s, f.x, f.y, w.laerm, f.besitzer === 'ich');
    if (vonMir) schussFolgen(s, f);
    schussZeugen(s, f, treffer ? null : ziel, vonMir);
  }
  if (ziel === s.ich) eingreifen(s, f);
  else if (f.art === 'rivale' || f.art === 'raeuber' || (istEigen(f) && f.auftrag.typ === 'angreifen')) wacheGreiftEin(s, f);
  if (!treffer) return false;
  const schaden = w.schaden * (0.8 + s.zufall() * 0.4) * (0.85 + f.werte.kampf * 0.06);
  if (vonMir) {
    f.werte.kampf = rund(Math.min(5, f.werte.kampf + 0.012 * (5.2 - f.werte.kampf)), 3);
    f.erfahrung = rund(f.erfahrung + 0.5, 1);
  }
  if (ziel.netz) trefferSenden(s, f, ziel, schaden);
  else schadenAn(s, ziel, schaden, f);
  s.effekt({ typ: 'treffer', x: ziel.x, y: ziel.y - 30, karte: ziel.karte });
  return true;
}

/** Eigene Schüsse sind neben Schulen besonders übel. */
function schussFolgen(s, f) {
  s.fahndungPlus(0.12);
  if (f === s.ich) wacheJagtMich(s);
  if (s.zeit >= s.schreckZeit && s.schulNah(f)) s.ansehenPlus(-2);
}

/** `von` ist die angreifende Figur oder { netz: ID } bei Treffern anderer Spieler. */
export function schadenAn(s, f, schaden, von) {
  if (!lebt(f) || imWagen(f) || (f.mannschaft && f.verletzt)) return;
  if (f === s.ich) {
    if (!s.angreifbar) return;
    // Höchstens 28 Schaden pro Sekunde, damit immer Zeit zum Weglaufen bleibt.
    if (s.zeit - (f.k.fenster ?? -9) > 1) { f.k.fenster = s.zeit; f.k.imFenster = 0; }
    schaden = Math.min(schaden, 28 - f.k.imFenster);
    if (schaden <= 0) return;
    f.k.imFenster += schaden;
  }
  f.leben = rund(Math.max(0, f.leben - schaden), 1);
  if (f.karte === 'stadt' && s.istBande(von?.besitzer) && (f === s.ich || istEigen(f))) bandeSchlaegtZu(s, viertelVon(f), von.besitzer);
  f.k.treffer = s.zeit;
  if (von?.id) f.k.gegner = von.id;
  if (s.zufall() < 0.2) sprich(s, f, 'getroffen', 2);
  const vonMir = von === s.ich || istEigen(von) || Boolean(von?.mannschaft);
  s.bewohner?.mannschaften.angegriffen(f, von);
  if (vonMir && f.art === 'rivale') alarm(s, f);
  if (vonMir && (f.art === 'polizist' || f.art === 'soldat')) s.polizeiAlarm = s.zeit + 40;
  if (f.leben <= 0) umfallen(s, f, von, vonMir);
}

/** Damit spitzel.js Warnungen mit dem vergleicht, was wirklich geschah. */
export function bandeSchlaegtZu(s, viertel, gruppe) {
  const key = `angriff:${viertel}:${gruppe}`;
  if ((s.gesehen.get(key) ?? 0) > s.zeit) return;
  s.gesehen.set(key, s.zeit + 90);
  s.spitzel.ereignis?.('angriff', { viertel, gruppe });
}

export const wuetend = (s, bande, menge) => { if (s.istBande(bande)) s.wut.set(bande, klemme((s.wut.get(bande) ?? 0) + menge, 0, 100)); };

export function alarm(s, f) {
  s.alarm.set(f.auftrag.viertel ?? viertelVon(f), s.zeit + 25);
  wuetend(s, f.besitzer, 1);
}

/** Nach einem gelungenen Raub ist mindestens einen Spieltag Ruhe. */
export function raubFrieden(s) { s.naechsterRaub = Math.max(s.naechsterRaub, s.zeit + s.tagDauer * (1 + s.zufall() * 0.4)); }
export const RAUBTIPP = 'Beim nächsten Mal: Bargeld vorher zur Bank bringen oder eine Wache mitnehmen.';

/** Alles Bare und die Ware wandern zum Gewinner, wenn es einen gibt. */
export function beuteNehmen(s, f, von) {
  const quelle = f === s.ich ? s.konto : f;
  // Bei mir bleibt immer etwas übrig: ein Teil steckt im Schuh.
  const [a, b] = f === s.ich ? [0.4 + s.zufall() * 0.3, 0.5] : [1, 1], geld = Math.floor(quelle.geld * a), ware = Math.ceil(Math.floor(quelle.ware) * b), mix = nehmen(quelle, ware);
  if (f === s.ich) quelle.geld = rund(quelle.geld - geld, 2); else { quelle.geld = 0; nehmen(quelle, quelle.ware); }
  if (von?.art === 'raeuber') raubFrieden(s);
  if (von?.netz) s.raus('beute', { an: von.netz, geld, ware, ...((mix.gras || mix.lsd) && { sorten: { gras: mix.gras, lsd: mix.lsd } }), figur: f.id });
  else if (von) { von.geld += geld; geben(von, mix); }
  return { geld, ware };
}

/** Kämpfer, Räuber und Rivalen können sterben und bleiben als Bündel liegen. */
function sterben(s, f, von) {
  const viertel = viertelVon(f);
  if (istEigen(f)) s.kreise.ereignis('tot', { figur: f.id });
  entfernen(s, f);
  if (von === 'ich') {
    s.tote++;
    s.kreise.leumundPlus('tot');
    s.kreise.ereignis('gewissen', { figuren: s.listen.eigene.filter((g) => nah(g, f, 500)).map((g) => g.id) });
    const zeuge = [...s.figuren.values()].find((p) => p.art === 'passant' && !p.k.zivil && nah(p, f, 260));
    if (zeuge) s.kreise.erinnern('zeuge', { figur: zeuge.id, name: zeuge.name, viertel });
  }
  hitzePlus(s, viertel, 5);
  if ((s.fahren.buendel?.size ?? 0) < 8) s.fahren.buendelNeu?.({ x: f.x, y: f.y, karte: f.karte, opfer: f.name, von });
}

function umfallen(s, f, von, vonMir) {
  f.leben = 0;
  f.animation = 'liegen';
  f.k.pfad.length = 0;
  f.k.gegner = null;
  f.k.liegtSeit = s.zeit;
  f.k.toedlich = Boolean(von?.waffe) && von.waffe !== 'keine';
  if (f === s.ich) {
    const { geld, ware } = beuteNehmen(s, f, von);
    s.melden(`Du gehst zu Boden${geld || ware ? ` und verlierst ${dollar(geld)}${ware ? ` und ${ware} Pakete` : ''}` : ''}.${von?.art === 'raeuber' ? ` ${RAUBTIPP}` : ''}`, 'schlecht');
    if (s._wahl?.quelle === 'raub') s.wahlSchliessen();
    return;
  }
  if (istEigen(f)) {
    beuteNehmen(s, f, von);
    f.stimmung = Math.max(0, f.stimmung - 10);
    if (f.koffer && !nah(f, s.ich, 700)) s.vermisst.push({ name: f.name, ab: s.zeit + 150 });
    else s.melden(`${f.name} wurde niedergestreckt! Du hast 45 Sekunden, um zu helfen.`, 'schlecht');
    return;
  }
  if (f.mannschaft) {   // liegt da und kann noch gerettet werden, siehe mannschaften.js
    f.leben = 1; f.verletzt = true; f.k.abholung = s.zeit + 40;
    s.melden(`${f.name} aus deiner Mannschaft wurde niedergestreckt. Hilf schnell!`, 'schlecht');
    return;
  }
  if (!vonMir) return;
  s.zaehlen('kaempfe');
  s.kreise.leumundPlus('gewalt', 0.5);
  s.kreise.ereignis('tat', { figuren: s.listen.eigene.filter((g) => g.waffe !== 'keine' && nah(g, f, 420)).slice(0, 6).map((g) => g.id) });
  if (f.karte === 'stadt') { hitzePlus(s, viertelVon(f), 2); s.spitzel.ereignis?.('gewalt', { viertel: viertelVon(f) }); }
  const geld = Math.floor(f.geld), ware = Math.floor(f.ware), mix = nehmen(f, ware);
  nehmen(f, f.ware); f.geld = 0;
  if (von === s.ich || nah(f, s.ich, 220)) {
    s.konto.geld += geld; geben(s.konto, mix);
    if (geld || ware) s.effekt({ typ: 'geld', x: f.x, y: f.y - 40, text: `+${dollar(geld)}`, karte: f.karte });
  } else { von.geld += geld; geben(von, mix); }
  if (f.art === 'rivale') {
    s.konto.ruf += 3;
    wuetend(s, f.besitzer, 6);
    if (f.karte === 'stadt') einflussBewegen(s, viertelVon(f), 4);
  } else if (f.art === 'raeuber') { s.konto.ruf += 1; s.ansehenPlus(0.3); } else { s.konto.ruf += 2; s.fahndungPlus(8); }
  if ((f.art === 'rivale' || f.art === 'raeuber') && f.k.toedlich && f.karte === 'stadt' && s.zufall() < 0.45) sterben(s, f, 'ich');
}

/** Liegende: Spieler wacht im Versteck auf, eigene Leute sterben oder rappeln sich auf, andere verschwinden. */
export function liegenTick(s, f) {
  const dauer = s.zeit - (f.k.liegtSeit ??= s.zeit);
  if (f === s.ich) {
    if (dauer < 4) return;
    const v = f.karte === 'stadt' ? s.wohnen.zuflucht(f) : heim(s, f.karte), p = freierPunkt(f.karte, v.x, v.y);
    f.x = p.x; f.y = p.y; f.leben = f.maxLeben; f.animation = 'stehen'; f.k.liegtSeit = undefined;
    s.schutzBis = s.zeit + SCHUTZ;
    s.melden(`Du wachst ${v === s.heim ? 'zu Hause' : 'im Unterschlupf'} auf. Alles, was hier lag, ist noch da.`, 'info');
  } else if (istEigen(f)) {
    if (dauer < 45) return;
    if (s.zufall() < 0.45) {
      if (!f.koffer) s.melden(`${f.name} hat es nicht geschafft.`, 'schlecht');
      if (f.art === 'kaempfer' && f.karte === 'stadt') sterben(s, f, null); else { s.kreise.ereignis('tot', { figur: f.id }); entfernen(s, f); }
    } else {
      aufstehen(s, f, 0.35);
      f.stimmung = Math.max(0, f.stimmung - 20);
      s.melden(`${f.name} hat sich allein aufgerappelt und ist sauer.`, 'info');
    }
  } else if (dauer > 12) entfernen(s, f);
}

export function aufstehen(s, f, anteil) {
  f.leben = Math.ceil(f.maxLeben * anteil);
  f.animation = 'stehen';
  f.k.liegtSeit = undefined;
}

/** Räuber und Schläger nehmen Unbewaffneten einen Teil ab, statt zu schießen; das Opfer flieht kurz ins Versteck. */
export function ausrauben(s, taeter, opfer) {
  const ich = opfer === s.ich, quelle = ich ? s.konto : opfer, geld = Math.floor(quelle.geld * (0.4 + s.zufall() * 0.3)), ware = Math.floor(quelle.ware / 2);
  taeter.geld += geld; umladen(quelle, taeter, ware);
  quelle.geld = rund(quelle.geld - geld, 2);
  raubFrieden(s);
  if (ich) {
    opfer.k.flieht = s.zeit + 40;
    if (s._wahl?.quelle === 'raub') s.wahlSchliessen();
    s.melden(`Du wurdest ausgeraubt: ${dollar(geld)}${ware ? ` und ${ware} Pakete` : ''} weg. ${RAUBTIPP}`, 'schlecht');
    return;
  }
  opfer.stimmung = Math.max(0, opfer.stimmung - 8);
  opfer.k.flieht = s.zeit + 40;
  s.melden(geld || ware ? `${opfer.name} wurde ausgeraubt: ${dollar(geld)}${ware ? ` und ${ware} Pakete` : ''} weg.` : `${opfer.name} wurde vertrieben.`, 'schlecht');
}

const flieheAb = (f) => f.maxLeben * (hat(f, 'mutig') ? 0.1 : hat(f, 'feige') ? 0.5 : 0.2);

/** Kämpfer: folgen, warten, bewachen, angreifen. */
export function kaempferTick(s, f, dt) {
  const { k, auftrag: a } = f;
  let g = k.gegner ? s.figur(k.gegner) : null;
  if (g && (!lebt(g) || !(g.feind || (f.vertreibt && g.stoert)) || !nah(f, g, 420))) g = k.gegner = null;
  if (a.typ === 'angreifen') return angreifenTick(s, f, dt, g);
  let anker;
  if (a.typ === 'folgen') anker = s.ich;
  else if (a.typ === 'bewachen' && a.figur) anker = s.figuren.get(a.figur);
  else { a.x ??= rund(f.x); a.y ??= rund(f.y); anker = a; }
  if (!anker || (a.figur && !istEigen(anker) && anker !== s.ich)) { f.auftrag = { typ: 'warten' }; return; }
  if (anker.karte && anker.karte !== f.karte) { f.animation = 'stehen'; return; }
  if (s.zeit >= k.denken) {
    k.denken = s.zeit + 0.35 + s.zufall() * 0.2;
    if (!g && (f.art === 'kaempfer' || f.waffe !== 'keine') && f.leben > flieheAb(f) * 1.2) {
      g = naechsterFeind(s, f, 270) ?? (f.vertreibt ? naechsterStoerer(s, f, 370) : null); k.gegner = g?.id ?? null;
      if (g?.stoert && !g.feind) vertreibenMelden(s, f, g);
    }
  }
  if (g && f.leben < flieheAb(f)) {
    k.gegner = null;
    if (!(k.flieht > s.zeit) && hat(f, 'feige')) s.melden(`${f.name} bekommt kalte Füße und haut aus dem Kampf ab.`, 'schlecht');
    k.flieht = s.zeit + 12;
  }
  if (k.flieht > s.zeit) { gehen(s, f, dt, heim(s, f.karte), rennen(f, tempoVon(f), dt), 60); return; }
  if (g && abstand(g, anker) < 380) return kaempfen(s, f, dt, g);
  // Wer etwas beschützt, geht seine Runde darum, statt dazustehen. Wer nur späht, bleibt.
  if (a.typ === 'bewachen' && !a.spaeht && (anker === a || anker.animation !== 'gehen') && abstand(f, anker) < 260) {
    if (k.ruhe > s.zeit) { f.animation = 'stehen'; return; }
    const weit = a.figur ? 80 : 140;
    if (!k.runde || k.runde.bis < s.zeit || abstand(k.runde, anker) > weit + 90) { k.ecke = (k.ecke ?? (Number(f.id.slice(1)) || 0)) + 1; const u = k.ecke * 1.257; k.runde = { ...freierPunkt(f.karte, anker.x + Math.cos(u) * weit, anker.y + Math.sin(u) * weit * 0.75), bis: s.zeit + 9 }; }
    if (gehen(s, f, dt, k.runde, tempoVon(f) * 0.6, 16)) { k.runde = null; k.ruhe = s.zeit + 1 + s.zufall() * 2.5; }
    return;
  }
  // Begleiter verteilen sich im Kreis, statt aufeinander zu stehen.
  const w = (Number(f.id.slice(1)) * 2.4) % 6.283, r = anker === a ? 14 : 52, d = abstand(f, anker);
  if (d > r + 34 || (k.pfad.length && d > r)) {
    const p = d < 200 ? freierPunkt(f.karte, anker.x + Math.cos(w) * r, anker.y + Math.sin(w) * r) : anker;
    gehen(s, f, dt, p, Math.max(tempoVon(f), anker === s.ich ? 146 : 0), 16);
  } else f.animation = 'stehen';
}

function angreifenTick(s, f, dt, g) {
  const { k, auftrag: a } = f;
  if (f.karte !== 'stadt' && !a.figur) { f.animation = 'stehen'; return; }
  if (a.figur) {
    const z = s.figur(a.figur);
    if (!z || !lebt(z) || (z.netz && s.imKlan(z.netz))) { f.auftrag = { typ: 'folgen' }; return; }
    if (nah(f, z, 320)) { if (z.netz) s.krieg.set(z.netz, s.zeit + 30); else if (z.art === 'rivale') alarm(s, z); else if (z.besitzer === 'polizei') s.polizeiAlarm = s.zeit + 30; }
    return kaempfen(s, f, dt, z);
  }
  if (s.zeit >= k.denken) {
    k.denken = s.zeit + 0.4 + s.zufall() * 0.2;
    if (viertelVon(f) === a.viertel) { angriffMelden(s, a.viertel); g ??= naechsterFeind(s, f, 300) ?? feindIm(s, a.viertel, f); } else g ??= naechsterFeind(s, f, 180);
    k.gegner = g?.id ?? null;
  }
  if (f.leben < flieheAb(f) && s.zeit - k.treffer < 5) {
    f.auftrag = { typ: 'folgen' };
    k.flieht = s.zeit + 15;
    s.melden(`${f.name} zieht sich verletzt zurück.`, 'schlecht');
    return;
  }
  if (g) return kaempfen(s, f, dt, g);
  k.ziel ??= punktIn(s, 'stadt', a.viertel);
  if (hinkommen(s, f, dt, k.ziel, tempoVon(f))) k.ziel = null;
}

const feindIm = (s, viertel, f) => s.listen.feinde.find((g) => lebt(g) && nah(f, g, 900) && viertelVon(g) === viertel) ?? null;

/** Ab jetzt wissen alle im Viertel, dass Krieg ist, auch bei einem anderen Spieler. */
function angriffMelden(s, viertel) {
  const g = s.gebiete.get(viertel);
  if (!g?.besitzer || g.besitzer === 'ich') return;
  if (s.istBande(g.besitzer)) s.alarm.set(viertel, Math.max(s.alarm.get(viertel) ?? 0, s.zeit + 10));
  else { const id = s.spielerMitNamen(g.besitzer); if (id) s.krieg.set(id, Math.max(s.krieg.get(id) ?? 0, s.zeit + 10)); }
}

/** Dealer, Läufer, Arbeiter: wehren sich nur mit Waffe. true = gerade beschäftigt. */
export function notwehr(s, f, dt) {
  const { k } = f;
  if (k.flieht > s.zeit) { gehen(s, f, dt, heim(s, f.karte), rennen(f, tempoVon(f), dt), 50); return true; }
  if (f.waffe === 'keine') return false;
  if (s.zeit >= k.denken) { k.denken = s.zeit + 0.5; k.gegner = naechsterFeind(s, f, 190)?.id ?? null; }
  const g = k.gegner ? s.figur(k.gegner) : null;
  if (!g || !lebt(g) || !g.feind) return false;
  if (f.leben < f.maxLeben * (hat(f, 'feige') ? 0.6 : 0.3)) { k.flieht = s.zeit + 20; return true; }
  kaempfen(s, f, dt, g);
  return true;
}

const BLICK = { links: [-1, 0], rechts: [1, 0], oben: [0, -1], unten: [0, 1] };

const HALB = 13; // halbe Breite eines Körpers

/** Die vorderste gewöhnliche Person, die vor `weite` wirklich auf der Linie steht. `schub` ist die Zielhilfe: Ohne sie muss man auch treffen. */
function aufDerLinie(s, winkel, weite, reichweite, schub = 0) {
  const { ich } = s;
  // Eigene Leute trifft nur, wer sie sich ausgesucht hat (`k.opfer`) oder wer ohne Gegner in der Nähe auf sie zielt. Wer mitkommt, ist sonst sicher
  const ruhig = !naechsterFeind(s, ich, 500), eigen = (f) => eigenesOpfer(s, f) && (f.id === ich.k.opfer || (ruhig && f.auftrag?.typ !== 'folgen'));
  let wer = null, d = weite;
  for (const f of s.figuren.values()) {
    if (!(gewoehnlich(f) || eigen(f)) || f.karte !== ich.karte) continue;
    const e = abstand(f, ich), a = Math.atan2(f.y - ich.y, f.x - ich.x) - winkel;
    if (e < d && Math.cos(a) > 0 && Math.abs(Math.sin(a)) * e < HALB && Math.abs(Math.sin(a + schub)) * e < HALB && sieht(ich, f, reichweite)) { d = e; wer = f; }
  }
  return wer;
}

/** Eine gewöhnliche Person ist getroffen: keine Übung, keine Beute, die Folgen regelt tat.js. */
function zivilGetroffen(s, f) {
  const { ich } = s, w = WAFFEN[ich.waffe];
  if (w.reichweite > 60) {
    s.effekt({ typ: 'schuss', x: ich.x, y: ich.y, zuX: f.x, zuY: f.y, karte: ich.karte });
    if (ich.karte === 'stadt') laerm(s, ich.x, ich.y, w.laerm, true);
    schussFolgen(s, ich);
    schussZeugen(s, ich, null, true);
  }
  s.effekt({ typ: 'treffer', x: f.x, y: f.y - 30, karte: f.karte });
  personGetroffen(s, f, ich);
  return 'treffer';
}

/** Angriff des Spielers auf einen Punkt; die nächste Figur am Zielpunkt wird anvisiert. `gezielt` ist die Richtung [dx, dy], wenn selbst gezielt wurde. */
export function schiessen(s, x, y, gezielt) {
  const { ich } = s, w = WAFFEN[ich.waffe];
  if (s.zeit < ich.k.feuer) return 'warte';
  const punkt = { x: zahl(x, -1e5, 1e5), y: zahl(y, -1e5, 1e5) };
  let ziel = null, d = w.reichweite > 60 ? 60 : 90;
  const pruefe = (f) => { if (f.karte !== ich.karte || !lebt(f) || f.besitzer === 'ich') return; const e = abstand(f, punkt); if (e < d) { d = e; ziel = f; } };
  for (const f of s.figuren.values()) if (f !== ich && ['rivale', 'raeuber', 'polizist', 'soldat'].includes(f.art)) pruefe(f);
  for (const [id, spieler] of s.fremde) if (Array.isArray(spieler?.figuren) && !s.imKlan(id)) spieler.figuren.forEach(pruefe);
  ich.k.feuer = s.zeit + w.pause;
  ich.k.zieltBis = s.zeit + 0.5;
  ich.animation = 'zielen';
  schaue(ich, punkt.x - ich.x, punkt.y - ich.y);
  if (ziel && sieht(ich, ziel, w.reichweite)) {
    if (ziel.netz) s.krieg.set(ziel.netz, s.zeit + 60);
    if (ziel.art === 'rivale') alarm(s, ziel);
    if (ziel.art === 'polizist' || ziel.art === 'soldat') { s.polizeiAlarm = s.zeit + 40; s.fahndungPlus(3); }
    return angriff(s, ich, ziel) ? 'treffer' : 'daneben';
  }
  // Messer und Fäuste treffen gewöhnliche Leute nur, wenn man selbst auf sie zielt
  if (gezielt && w.reichweite <= 60) {
    const wer = aufDerLinie(s, Math.atan2(gezielt[1], gezielt[0]), w.reichweite + 1, w.reichweite);
    if (wer) return zivilGetroffen(s, wer);
  }
  if (w.reichweite > 60) {
    s.effekt({ typ: 'schuss', x: ich.x, y: ich.y, zuX: punkt.x, zuY: punkt.y, karte: ich.karte });
    if (ich.karte === 'stadt') laerm(s, ich.x, ich.y, w.laerm, true);
    schussFolgen(s, ich);
    schussZeugen(s, ich, null, true);
  }
  return 'daneben';
}

/** Wohin der Spieler ohne Zielen schießt: Angreifer zuerst, sonst eine Bande in Blickrichtung. Nie Polizei oder Mitspieler, die nichts getan haben. */
export function zielVoraus(s) {
  const { ich } = s, weite = WAFFEN[ich.waffe].reichweite, feind = naechsterFeind(s, ich, weite);
  if (feind) return feind;
  const [bx, by] = BLICK[ich.richtung] ?? BLICK.unten;
  let ziel = null, d = weite;
  for (const f of s.figuren.values()) {
    if ((f.art !== 'rivale' && f.art !== 'raeuber') || f.karte !== ich.karte || !lebt(f)) continue;
    const e = abstand(f, ich);
    if (e < d && (f.x - ich.x) * bx + (f.y - ich.y) * by > e * 0.5 && sieht(ich, f, weite)) { d = e; ziel = f; }
  }
  return ziel;
}

/** Wie weit ein Schuss gerade danebengehen kann (Bogenmaß): Laufen, Rennen und schnelles Feuern machen ihn ungenau, Übung ruhiger. */
export function streuung(s) {
  const { ich } = s, w = WAFFEN[ich.waffe];
  if (!w.streuung) return 0;
  const unruhe = Math.max(0, (ich.k.unruhe ?? 0) - Math.max(0, s.zeit - (ich.k.unruheSeit ?? 0)) * 0.12);
  return (w.streuung + unruhe + (ich.rennt ? 0.2 : ich.animation === 'gehen' || ich.k.gehtBis > s.zeit ? 0.09 : 0)) * (1.25 - 0.1 * klemme(ich.werte.kampf, 1, 5));
}

/**
 * Der Spieler zielt selbst: Die Kugel fliegt in Richtung (dx, dy), mit Streuung, und trifft, wer auf der Linie steht.
 * Ohne Richtung schießt man aus der Hüfte ungefähr auf den nächsten Gegner. `hilfe` rückt knapp daneben Gezieltes zurecht (Finger statt Maus).
 */
export function abdruecken(s, dx = 0, dy = 0, hilfe = false) {
  const { ich } = s, w = WAFFEN[ich.waffe], huefte = !(Math.hypot(dx, dy) > 0.001);
  if (s.zeit < ich.k.feuer) return 'warte';
  if (huefte) {
    const z = zielVoraus(s), b = BLICK[ich.richtung] ?? BLICK.unten;
    [dx, dy] = z ? [z.x - ich.x, z.y - ich.y] : b;
  }
  if (w.reichweite <= 60) { const n = Math.hypot(dx, dy) || 1, weit = Math.min(n, w.reichweite); return schiessen(s, ich.x + dx / n * weit, ich.y + dy / n * weit, huefte ? null : [dx, dy]); }

  const moeglich = [];
  const pruefe = (f) => { if (f !== ich && f.karte === ich.karte && lebt(f) && f.besitzer !== 'ich' && abstand(f, ich) < w.reichweite) moeglich.push(f); };
  for (const f of s.figuren.values()) if (['rivale', 'raeuber', 'polizist', 'soldat'].includes(f.art)) pruefe(f);
  for (const [id, spieler] of s.fremde) if (Array.isArray(spieler?.figuren) && !s.imKlan(id)) spieler.figuren.forEach(pruefe);

  let winkel = Math.atan2(dy, dx);
  const abweichung = (f) => { const a = Math.atan2(f.y - ich.y, f.x - ich.x) - winkel; return Math.atan2(Math.sin(a), Math.cos(a)); };
  let schub = 0;
  if (hilfe) {
    const nah = moeglich.filter((f) => f.feind || f.art === 'rivale').map(abweichung).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    if (Math.abs(nah) < 0.14) winkel += schub = nah;
  }
  const weit = streuung(s) + (huefte ? 0.14 : 0);
  winkel += (s.zufall() + s.zufall() - 1) * weit;

  let ziel = null, d = w.reichweite;
  for (const f of moeglich) {
    const e = abstand(f, ich), a = abweichung(f);
    if (e < d && Math.abs(a) < Math.PI / 2 && Math.abs(Math.sin(a)) * e < HALB && sieht(ich, f, w.reichweite)) { d = e; ziel = f; }
  }
  // Gewöhnliche Leute nur, wenn sie wirklich auf der Linie stehen: nie aus der Hüfte, nie durch die Zielhilfe. Auch wer hinter einem Verfehlten steht
  const zivil = huefte ? null : aufDerLinie(s, winkel, d, w.reichweite, schub);
  ich.k.unruhe = Math.min(0.25, Math.max(0, (ich.k.unruhe ?? 0) - Math.max(0, s.zeit - (ich.k.unruheSeit ?? 0)) * 0.12) + 0.05);
  ich.k.unruheSeit = s.zeit;
  ich.k.feuer = s.zeit + w.pause;
  ich.k.zieltBis = s.zeit + 0.5;
  ich.animation = 'zielen';
  schaue(ich, dx, dy);
  // Wer knapp verfehlt wird, merkt es auch
  for (const f of moeglich) if (f.art === 'rivale' && ((f === ziel && !zivil) || (abstand(f, ich) < d && Math.abs(abweichung(f)) < 0.3))) alarm(s, f);
  if (zivil) return zivilGetroffen(s, zivil);
  if (ziel) {
    if (ziel.netz) s.krieg.set(ziel.netz, s.zeit + 60);
    if (ziel.art === 'polizist' || ziel.art === 'soldat') { s.polizeiAlarm = s.zeit + 40; s.fahndungPlus(3); }
    return angriff(s, ich, ziel, true) ? 'treffer' : 'daneben';
  }
  s.effekt({ typ: 'schuss', x: ich.x, y: ich.y, zuX: ich.x + Math.cos(winkel) * w.reichweite, zuY: ich.y + Math.sin(winkel) * w.reichweite, karte: ich.karte });
  if (ich.karte === 'stadt') laerm(s, ich.x, ich.y, w.laerm, true);
  schussFolgen(s, ich);
  schussZeugen(s, ich, null, true);
  return 'daneben';
}

/** Steht man still und wird angegriffen, wehrt man sich langsam von selbst (wichtig auf dem Handy). */
export function selbstverteidigung(s) {
  const { ich } = s;
  if (ich.waffe === 'keine' || ich.animation === 'gehen' || s.zeit < ich.k.feuer + 0.5 || s.zeit - ich.k.treffer > 6) return;
  const g = naechsterFeind(s, ich, WAFFEN[ich.waffe].reichweite);
  if (g) schiessen(s, g.x, g.y);
}
