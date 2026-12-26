// Räuber, Bandenwachen in den Vierteln und Angriffstrupps. Was die Banden vorhaben, entscheidet rivalen.js.
import { geldOrt, geldOrte, geldRaus } from './geldlager.js';
import { heim } from './orte.js';
import { rennen } from './rennen.js';
import { WAFFEN, abstand, dollar, ganz, klemme, lebt, nah, rund, zahl } from './werte.js';
import { entfernen, freierPunkt, gehen, imWagen, neueFigur, ort, punktIn, sprich, tempoVon, viertelDaten, viertelName, viertelVon, vorPlatz } from './figuren.js';
import { platzDaten } from './bauten.js';
import { geben, umladen } from '../handel/waren.js';
import { bandeSchlaegtZu, ausrauben, kaempfen, naechsterVonMir, schadenAn } from './kampf.js';
import { eingreifen } from './polizei.js';

/** Trupps starten außer Sicht, aber nicht am anderen Ende der Welt. */
function startpunkt(s, ziel, von = 550, bis = 1100) {
  for (let i = 0; i < 20; i++) {
    const w = s.zufall() * 6.283, d = von + s.zufall() * (bis - von), p = freierPunkt('stadt', ziel.x + Math.cos(w) * d, ziel.y + Math.sin(w) * d);
    if ((s.ich.karte !== 'stadt' || abstand(p, s.ich) > 480) && abstand(p, ziel) > von * 0.5) return p;
  }
  return freierPunkt('stadt', ziel.x + von, ziel.y);
}

export function raeuberSchicken(s, zielId, anzahl) {
  const lager = geldOrt(s, zielId), einbruch = zielId === 'versteck' || Boolean(lager), ziel = lager ? lager.punkt : einbruch ? { ...s.wohnen.adresspunkt, karte: 'stadt' } : zielId === 'ich' ? s.ich : s.figuren.get(zielId);
  if (!ziel || ziel.karte !== 'stadt') return 0;
  const p = startpunkt(s, ziel);
  for (let i = 0; i < anzahl; i++) {
    const kampf = Math.min(4, 1.2 + s.haerte * 0.3 + s.zufall());
    neueFigur(s, 'raeuber', 'stadt', { x: p.x + i * 26, y: p.y }, {
      waffe: s.zufall() < klemme((s.haerte - 0.8) * 0.2, 0, 0.6) ? 'pistole' : 'messer', geld: ganz(20 + s.haerte * 40 * s.zufall(), 10, 500),
      leben: 60 + s.haerte * 6, maxLeben: 60 + s.haerte * 6, werte: { verkauf: 1, kampf, tempo: 1.8 + s.zufall(), loyalitaet: 1 }, auftrag: einbruch ? { typ: 'einbruch', ...(lager && { platz: zielId }) } : { typ: 'rauben', ziel: zielId },
    });
  }
  return anzahl;
}

/** 0..3: Wie sehr es sich für die Polizei lohnt, bei dir zu Hause nachzusehen. In der ersten halben Stunde bleibt die Familie verschont. */
export const heimdruck = (s) => (s.zeit < 1800 ? 0 : klemme((s.konto.lagerGeld + s.konto.lagerWare * 40 - 6000) / 20000, 0, 3));

/** Wie viele auf eine Tür aufpassen: Leute mit Waffe oder Beschützer daneben, dazu ganze Mannschaften. */
export const wachenAn = (s, p) => s.listen.eigene.filter((f) => (f.art === 'kaempfer' || f.waffe !== 'keine') && f.karte === 'stadt' && lebt(f) && f.rolle !== 'fuehrer' && nah(f, p, 380)).length + (s.bewohner?.mannschaften.wachenBei(p) ?? 0);

/** Einbrecher kommen etwa einmal am Tag dorthin, wo am meisten liegt und am wenigsten aufgepasst wird. In den ersten zwei Spieltagen nicht. */
export function einbruchSekunde(s) {
  if (s.zeit < s.einbruchAb) return;
  s.einbruchAb = s.zeit + 30;
  const heimWert = s.konto.lagerGeld + s.konto.lagerWare * 40;
  const l = [['versteck', heimWert, { ...s.wohnen.adresspunkt, karte: 'stadt' }], ...geldOrte(s).map((o) => [o.id, o.da, o.punkt])].filter(([, w]) => w >= 800).map(([id, w, p]) => [id, Math.sqrt(w) / (1 + wachenAn(s, p)), w]);
  const summe = l.reduce((n, x) => n + x[1], 0);
  if (!summe) return;
  let wurf = s.zufall() * summe;
  const [id, , wert] = l.find((x) => (wurf -= x[1]) <= 0) ?? l[0];
  if (!raeuberSchicken(s, id, 2 + (wert > 15000 ? 1 : 0) + (wert > 60000 ? 1 : 0))) return;
  s.einbruchAb = s.zeit + (s.tagDauer * (0.8 + s.zufall() * 0.7)) / (1 + klemme(wert / 40000, 0, 1));
}

/** Räuber suchen sich, wer viel Bargeld trägt und wenig Schutz hat. */
export function raubSekunde(s) {
  einbruchSekunde(s);
  if (s.zeit < s.naechsterRaub) return;
  s.naechsterRaub = s.zeit + (Math.max(180, 250 - s.zeit / 30) / (1 + s.haerte * 0.15)) * (0.7 + s.zufall() * 0.6) * (s.nacht ? 0.7 : 1);
  let summe = 0;
  const ziele = [], waechter = s.listen.eigene.filter((f) => f.art === 'kaempfer' && lebt(f));
  const passanten = [...s.figuren.values()].filter((f) => f.art === 'passant' && lebt(f)), nacht = s.nacht ? 1.4 : 0.8;
  // Wo wenig Polizei fährt, nachts und ohne Zuschauer lohnt es sich am meisten.
  const gegend = (f) => (nacht * ({ 1: 1.3, 2: 1, 3: 0.65 }[viertelDaten(viertelVon(f))?.wohlstand] ?? 1)) / (1 + passanten.filter((p) => nah(p, f, 260)).length / 4);
  const dazu = (f, geld) => { const g = (geld * gegend(f)) / (1 + 2 * waechter.filter((w) => nah(w, f, 250)).length); ziele.push([f.id, g]); summe += g; };
  for (const f of s.listen.eigene) if (f.geld >= 120 && f.karte === 'stadt' && lebt(f) && !imWagen(f) && !(f.k.flieht > s.zeit)) dazu(f, f.geld);
  if (s.konto.geld >= 250 && s.angreifbar && s.ich.karte === 'stadt') dazu(s.ich, s.konto.geld * 0.7);
  // Kleine Beträge sprechen sich seltener herum.
  if (!summe || s.zufall() > Math.min(0.75, 0.25 + summe / 2500)) return;
  let wurf = s.zufall() * summe;
  const [ziel] = ziele.find(([, g]) => (wurf -= g) <= 0) ?? ziele[0];
  raeuberSchicken(s, ziel, 1 + ganz(s.zufall() * s.haerte * 0.5, 0, 3));
}

/** Einbruch zu Hause: Wer dort bewaffnet steht, vertreibt sie. */
function einbruchTick(s, f, dt) {
  const { k } = f, o = f.auftrag.platz ? geldOrt(s, f.auftrag.platz) : null, tuer = f.auftrag.platz ? o?.punkt : s.wohnen.adresspunkt;
  if (!tuer) return abziehen(s, f);
  const bande = () => [...s.figuren.values()].filter((g) => g.art === 'raeuber' && g.auftrag.typ === 'einbruch');
  const abgewehrt = () => {
    const wachen = o || !s.wohnen.falscheTuer ? wachenAn(s, tuer) : 0;
    if (!wachen || s.zufall() >= Math.min(0.97, 0.55 + wachen * 0.12)) return false;
    s.melden(`Deine Beschützer haben Einbrecher vertrieben: ${o ? o.name : 'bei dir zu Hause'}.`, 'gut');
    for (const g of bande()) abziehen(s, g);
    return true;
  };
  // Ist niemand da, der zusieht, entscheidet sich an der Straße, wer stärker ist. Sonst kämpfen sie vor deinen Augen.
  if (!k.gemeldet && !nah(s.ich, tuer, 1200) && nah(f, tuer, 420) && abgewehrt()) return;
  if (!k.gemeldet && !s.wohnen.falscheTuer && nah(f, tuer, 420)) {
    for (const g of bande()) g.k.gemeldet = true;
    s.melden(o ? `${o.name}: Fremde schleichen um die Tür!` : 'Die Nachbarn rufen an: Fremde stehen vor deinem Zuhause!', 'schlecht');
  }
  if (s.zeit >= k.denken) { k.denken = s.zeit + 0.4; k.gegner = naechsterVonMir(s, f, 260)?.id ?? null; }
  k.seit ??= s.zeit;
  if (s.zeit - k.seit > 120) return abziehen(s, f);
  if (!gehen(s, f, dt, tuer, tempoVon(f) + 4, 50)) return;
  k.da ??= s.zeit;
  if (s.zeit - k.da < 5) return;
  if (abgewehrt()) return;
  if (o) {
    const geld = Math.floor(geldRaus(s, o.id, o.da * 0.3));
    f.geld += geld;
    s.melden(`${o.name}: Einbrecher haben ${dollar(geld)} mitgenommen. Stell Beschützer hin.`, 'schlecht');
    for (const g of bande()) abziehen(s, g, 60);
    return;
  }
  if (s.wohnen.falscheTuer) {
    const h = s.wohnen.dahinter, geld = Math.floor((h?.geld ?? 0) * 0.3), ware = Math.floor((h?.ware ?? 0) * 0.3);
    if (h) { h.geld = rund(h.geld - geld, 2); umladen(h, f, ware); }
    f.geld += geld;
    s.wohnen.nachgefragt();
    s.melden(geld || ware ? `Am alten Ort wurde eingebrochen: ${dollar(geld)} und ${ware} Pakete fehlen.` : 'In deiner alten Wohnung wurde die Tür aufgebrochen. Gefunden haben sie nur Staub.', 'info');
    return abziehen(s, f, 60);
  }
  const { konto } = s, geld = Math.floor(konto.lagerGeld * 0.25), ware = Math.floor(konto.lagerWare * 0.25);
  konto.lagerGeld = rund(konto.lagerGeld - geld, 2); umladen(konto, f, ware, { feld: 'lagerWare' });
  f.geld += geld;
  s.melden(`Bei dir zu Hause wurde eingebrochen: ${dollar(geld)} und ${(ware / 10).toLocaleString('de-DE')} kg fehlen. Lass dein Zuhause beschützen.`, 'schlecht');
  for (const g of bande()) abziehen(s, g, 60);
}

export const abziehen = (s, f, dauer = 30) => { f.auftrag = { typ: 'abzug' }; f.k.bis = s.zeit + dauer; f.k.ziel = null; f.k.gegner = null; };

function abzugTick(s, f, dt) {
  const { k } = f;
  k.ziel ??= startpunkt(s, f, 700, 1300);
  if (gehen(s, f, dt, k.ziel, rennen(f, tempoVon(f), dt), 30) || s.zeit > k.bis) { if (!nah(f, s.ich, 700) || s.zeit > k.bis + 25) entfernen(s, f); else k.ziel = null; }
}

/** Gemeinsam für Räuber und Trupps: Opfer stellen, drohen, abkassieren oder kämpfen. */
function stellen(s, f, dt, z) {
  const { k } = f, ich = z === s.ich;
  if (abstand(f, z) > 44) { k.droht = undefined; gehen(s, f, dt, z, abstand(f, z) < 260 ? rennen(f, tempoVon(f), dt) : tempoVon(f) + 4, 30); return; }
  f.animation = 'zielen';
  if (k.droht === undefined) {
    k.droht = s.zeit;
    sprich(s, f, 'ueberfall', 4);
    if (ich) s.raubFrage(f);
  }
  if (ich) {
    eingreifen(s, f); // steht die Polizei daneben, bleibt es nicht beim Drohen
    if (s.zeit - k.droht < 4.5) return;
    if (f.art !== 'raeuber' && f.besitzer !== 'hai' || z.waffe !== 'keine') { k.gegner = 'ich'; return; }
    if (f.besitzer === 'hai') s.melden(loesegeld(s, f), 'schlecht'); else ausrauben(s, f, z);
    for (const g of s.figuren.values()) if (g !== f && g.art === 'raeuber' && g.auftrag.ziel === 'ich') abziehen(s, g);
    return abziehen(s, f);
  }
  if (s.zeit - k.droht < 2) return;
  if (z.waffe !== 'keine') { k.gegner = z.id; return; }
  // Eine Bande nimmt nicht nur, sie schlägt auch zu
  if (f.art === 'rivale' && f.besitzer !== 'hai') {
    schadenAn(s, z, 30, f);
    // Einmal reicht: Die anderen aus dem Trupp jagen ihn nicht weiter
    for (const g of [...s.figuren.values()]) if (g !== f && g.art === 'rivale' && g.auftrag.typ === 'angriff' && g.auftrag.figur === z.id) abziehen(s, g);
    if (!lebt(z)) return abziehen(s, f);
  }
  ausrauben(s, f, z);
  abziehen(s, f);
}

/** Erst gehen sie eine Weile hinterher. Wer das merkt, rennt, geht in einen Laden, unter Leute oder holt Wachen. */
function beschatten(s, f, dt, z) {
  const { k } = f, weit = abstand(f, z);
  if (k.droht !== undefined) return false;
  if (!k.folgtAb) {
    if (weit > 420) return false;
    k.folgtAb = s.zeit; k.zugriff = s.zeit + 14 + s.zufall() * 10;
    if (!(s._gewarnt > s.zeit)) { s._gewarnt = s.zeit + 60; const n = [...s.figuren.values()].filter((g) => g.art === 'raeuber' && g.auftrag.ziel === 'ich').length; s.melden(`${n > 1 ? `${n} Leute gehen` : 'Jemand geht'} seit zwei Straßen hinter dir her. Renn, geh in einen Laden oder unter Leute.`, 'schlecht'); }
  }
  if (s.zeit >= (k.schauen ?? 0)) {
    k.schauen = s.zeit + 0.5;
    const bande = [...s.figuren.values()].filter((g) => g.art === 'raeuber' && g.auftrag.ziel === 'ich'), wachen = s.listen.eigene.filter((g) => g.waffe !== 'keine' && lebt(g) && nah(g, z, 260)).length + (s.bewohner?.mannschaften.begleiter(z) ?? 0);
    const leute = [...s.figuren.values()].filter((p) => p.art === 'passant' && lebt(p) && nah(p, z, 220)).length;
    if (weit > 700 || s.nahe('laden') || leute >= 7 || wachen >= bande.length) {
      s.melden(weit > 700 ? 'Du hast sie abgehängt.' : wachen >= bande.length ? 'Sie sehen deine Wachen und gehen weiter.' : 'Zu viele Augen. Sie drehen ab.', 'gut');
      for (const g of bande) abziehen(s, g);
      return true;
    }
  }
  if (s.zeit >= k.zugriff) return false;
  if (weit > 250) gehen(s, f, dt, z, tempoVon(f) + 4, 200); else f.animation = 'stehen';
  return true;
}

export function raeuberTick(s, f, dt) {
  const { k, auftrag: a } = f;
  if (a.typ === 'verteidigen') return verteidigerTick(s, f, dt);
  const g = k.gegner ? s.figur(k.gegner) : null;
  if (f.leben < f.maxLeben * 0.35 && a.typ !== 'abzug') return abziehen(s, f);
  if (a.typ === 'abzug') { if (g && lebt(g) && nah(f, g, 60) && s.zeit - k.treffer < 2) return kaempfen(s, f, dt, g); return abzugTick(s, f, dt); }
  if (g && lebt(g) && nah(f, g, 330) && (g !== s.ich || s.angreifbar)) return kaempfen(s, f, dt, g);
  k.gegner = null;
  if (a.typ === 'einbruch') return einbruchTick(s, f, dt);
  k.seit ??= s.zeit;
  const z = a.ziel === 'ich' ? s.ich : s.figuren.get(a.ziel);
  const lohnt = z === s.ich ? s.angreifbar && (s.konto.geld >= 20 || s.konto.ware >= 1) : z && (z.geld >= 20 || z.ware >= 2);
  if (!lebt(z) || !lohnt || z.karte !== f.karte || imWagen(z) || s.zeit - k.seit > (z === s.ich ? 100 : 50) || z.k.flieht > s.zeit) return abziehen(s, f);
  if (z === s.ich && beschatten(s, f, dt, z)) return;
  stellen(s, f, dt, z);
}

function verteidigerTick(s, f, dt) {
  const { k, auftrag: a } = f;
  if (s.zeit >= k.denken) { k.denken = s.zeit + 0.4; k.gegner = naechsterVonMir(s, f, 400)?.id ?? null; }
  const g = k.gegner ? s.figur(k.gegner) : null;
  if (g && lebt(g)) return kaempfen(s, f, dt, g);
  if (abstand(f, a) > 60) gehen(s, f, dt, a, 110, 40); else f.animation = 'stehen';
}

/** Bandenmacht 0..100 aus rivalen.js, sonst aus der allgemeinen Härte geschätzt. */
const macht = (s, bande) => { const m = s.rivalen.gruppen?.get(bande)?.macht; return Number.isFinite(m) ? klemme(m > 1 ? m / 100 : m, 0, 1) : 0.4; };

export function rivale(s, bande, ort, auftrag, mehr = {}) {
  const st = s.haerte + macht(s, bande) * 2, z = s.zufall();
  const leben = Math.round(75 + st * 9);
  const waffe = mehr.waffe && Object.hasOwn(WAFFEN, mehr.waffe) ? mehr.waffe : st > 3.5 && z < (st - 3) * 0.12 ? 'mp' : z < 0.25 + st * 0.12 ? 'pistole' : 'messer';
  return neueFigur(s, 'rivale', 'stadt', ort, {
    aussehen: bande === 'krone' ? 'krone' : bande === 'vipern' ? 'vipern' : 'raeuber', besitzer: bande, leben, maxLeben: leben, waffe, auftrag,
    geld: ganz(30 + st * 40 * z, 10, 900), ware: ganz(z * 4, 0, 4),
    werte: { verkauf: 2, kampf: rund(zahl(mehr.kampf, 1, 5, Math.min(4.8, 1.6 + st * 0.35 + z * 0.6)), 1), tempo: 1.5 + z * 2, loyalitaet: 4 },
  });
}

/** Jedes Bandenviertel wird bewacht; gefallene Wachen kommen erst nach und nach zurück. */
export function wachenPflegen(s, sofort = false) {
  const zahl2 = new Map();
  for (const f of s.figuren.values()) if (f.art === 'rivale' && f.auftrag.typ === 'wache' && lebt(f)) { const key = f.auftrag.viertel; zahl2.set(key, (zahl2.get(key) ?? 0) + 1); }
  for (const [id, g] of s.gebiete) {
    if (!s.istBande(g.besitzer)) continue;
    const soll = Math.min(4, 2 + ganz((s.haerte + macht(s, g.besitzer) * 2) / 2.5, 0, 2));
    let n = zahl2.get(id) ?? 0;
    if (n >= soll) { s.nachschub.set(id, s.zeit + 70); continue; }
    if (!sofort && s.zeit < (s.nachschub.get(id) ?? 0)) continue;
    do rivale(s, g.besitzer, punktIn(s, 'stadt', id), { typ: 'wache', viertel: id }); while (sofort && ++n < soll);
    s.nachschub.set(id, s.zeit + 70);
  }
}

/** Schnittstelle für rivalen.js: schickt einen sichtbaren Trupp los und gibt seine Größe zurück. */
export function truppe(s, gruppe, ziel, anzahl, mehr = {}) {
  if (!ziel || typeof gruppe !== 'string' || (!s.dabei && s.istBande(gruppe))) return 0;
  anzahl = ganz(anzahl, 0, 7, 0);
  let unterwegs = 0;
  for (const f of s.figuren.values()) if (f.auftrag.typ === 'angriff') unterwegs++;
  anzahl = Math.min(anzahl, 14 - unterwegs);
  if (anzahl <= 0) return 0;
  let punkt, auftrag;
  if (ziel.viertel && s.gebiete.has(ziel.viertel)) {
    const v = viertelDaten(ziel.viertel);
    punkt = { x: v.x + v.b / 2, y: v.y + v.h / 2 };
    auftrag = { typ: 'angriff', viertel: ziel.viertel };
  } else if (ziel.bau && s.bauten.get(ziel.bau)?.besitzer === 'ich') {
    punkt = vorPlatz(ziel.bau);
    auftrag = { typ: 'angriff', bau: ziel.bau };
  } else if (ziel.figur) {
    const f = ziel.figur === 'ich' ? s.ich : s.figuren.get(ziel.figur);
    if (f?.karte !== 'stadt') return 0;
    punkt = f;
    auftrag = { typ: 'angriff', figur: ziel.figur };
    if (gruppe === 'hai') { auftrag.forderung = zahl(mehr.forderung, 0, 1e7, 0); s.melden('Der Kredithai schickt seine Leute. Sie wollen Geld sehen.', 'schlecht'); }
  } else if (ziel.fahrzeug && s.logistik.fahrzeuge?.has(ziel.fahrzeug)) {
    punkt = s.logistik.fahrzeuge.get(ziel.fahrzeug);
    auftrag = { typ: 'angriff', fahrzeug: ziel.fahrzeug };
  } else return 0;
  const p = startpunkt(s, punkt, 500, 900);
  for (let i = 0; i < anzahl; i++) rivale(s, gruppe, { x: p.x + (i % 3) * 28, y: p.y + Math.floor(i / 3) * 28 }, { ...auftrag }, mehr);
  return anzahl;
}

export function rivaleTick(s, f, dt) {
  const { k, auftrag: a } = f;
  if (a.typ === 'abzug') return abzugTick(s, f, dt);
  const angriff = a.typ === 'angriff';
  if (angriff) {
    k.bis ??= s.zeit + 130;
    if (s.zeit > k.bis || f.leben < f.maxLeben * 0.2) return abziehen(s, f);
  }
  if (s.zeit >= k.denken) {
    k.denken = s.zeit + 0.4 + s.zufall() * 0.25;
    if (angriff && a.viertel && !k.angekommen && viertelVon(f) === a.viertel) { k.angekommen = true; bandeSchlaegtZu(s, a.viertel, f.besitzer); }
    if (angriff && !k.gesehen && s.zeit > (s.gesehen.get(f.besitzer) ?? 0)) {
      // Gewarnt wird erst, wenn der Spieler oder eigene Leute den Trupp wirklich sehen.
      const wer = nah(f, s.ich, 450) ? s.ich : s.listen.eigene.find((g) => lebt(g) && nah(g, f, 320));
      if (wer) { k.gesehen = true; s.gesehen.set(f.besitzer, s.zeit + 45); s.melden(`${wer === s.ich ? 'Achtung' : wer.name}: Leute der Bande ${s.bandenName(f.besitzer)} in ${viertelName(viertelVon(f))}!`, 'schlecht'); }
    }
    // Trupps gegen Einzelne lassen sich nur von Kämpfern ablenken, die schon auf sie schießen.
    if (f.feind && !(a.figur && s.zeit - k.treffer > 4)) k.gegner = naechsterVonMir(s, f, angriff ? 260 : 300)?.id ?? null;
    else if (!f.feind) k.gegner = null;
  }
  const g = k.gegner ? s.figur(k.gegner) : null;
  if (g && lebt(g) && nah(f, g, 420) && (g !== s.ich || s.angreifbar)) return kaempfen(s, f, dt, g);
  if (!angriff) {
    if (k.ruhe > s.zeit) { f.animation = 'stehen'; return; }
    k.ziel ??= punktIn(s, 'stadt', a.viertel);
    if (gehen(s, f, dt, k.ziel, 70, 30)) { k.ziel = null; k.ruhe = s.zeit + 2 + s.zufall() * 9; if (s.zufall() < 0.1) sprich(s, f, 'rivale'); }
    return;
  }
  if (a.figur) {
    const z = a.figur === 'ich' ? s.ich : s.figuren.get(a.figur);
    if (!lebt(z) || z.karte !== f.karte || (z === s.ich && (s.konto.geld < 1 || (!s.angreifbar && s.zeit < s.schutzBis)))) return abziehen(s, f);
    if (z === s.ich && !s.angreifbar) { f.animation = 'stehen'; return; }
    return stellen(s, f, dt, z);
  }
  if (a.bau) {
    const b = s.bauten.get(a.bau);
    if (b?.besitzer !== 'ich' || b.schaden >= 1) return abziehen(s, f);
    if (gehen(s, f, dt, (k.ziel ??= vorPlatz(a.bau)), tempoVon(f), 40)) { b.schaden = rund(Math.min(1, b.schaden + 0.03 * dt), 4); k.bau = true; if (b.schaden >= 0.99) s.kreise.erinnern('brand', { viertel: platzDaten(a.bau).viertel }); if (b.schaden >= 0.99) s.melden('Eines deiner Gebäude wurde verwüstet.', 'schlecht'); }
    return;
  }
  if (a.fahrzeug) {
    const w = s.logistik.fahrzeuge?.get(a.fahrzeug);
    if (!w) return abziehen(s, f);
    if (gehen(s, f, dt, w, 150, 60)) {
      f.animation = 'zielen';
      k.droht ??= s.zeit;
      if (s.zeit - k.droht > 3) { const n = Math.floor(zahl(w.ladung, 0, 1e5, 0)); if (n && s.logistik.befehl('abwerfen', { fahrzeug: w.id }).ok) { geben(f, { schnee: n }); s.melden(`Überfall auf einen Laster: ${n} Pakete weg!`, 'schlecht'); } abziehen(s, f); }
    } else k.droht = undefined;
    return;
  }
  // Im Viertel: Dealer vertreiben, sonst besetzt halten (gebieteSekunde nagt am Einfluss).
  if (viertelVon(f) === a.viertel) {
    if (s.gebiete.get(a.viertel)?.besitzer === f.besitzer && s.zeit > k.bis - 100) return abziehen(s, f);
    const opfer = k.opfer ? s.figuren.get(k.opfer) : null;
    if (opfer && lebt(opfer) && opfer.karte === 'stadt' && !(opfer.k.flieht > s.zeit) && nah(f, opfer, 700)) { stellenImViertel(s, f, dt, opfer); return; }
    k.opfer = s.listen.eigene.find((d) => d.art === 'dealer' && lebt(d) && !(d.k.flieht > s.zeit) && viertelVon(d) === a.viertel)?.id ?? null;
  }
  k.ziel ??= punktIn(s, 'stadt', a.viertel);
  if (gehen(s, f, dt, k.ziel, tempoVon(f), 40)) k.ziel = null;
}

function stellenImViertel(s, f, dt, z) {
  if (abstand(f, z) > 44) { gehen(s, f, dt, z, tempoVon(f), 30); return; }
  f.animation = 'zielen';
  f.k.droht ??= s.zeit;
  if (s.zeit - f.k.droht < 2) return;
  f.k.droht = undefined;
  f.k.opfer = null;
  ausrauben(s, f, z);
}

/** Der Spieler zahlt freiwillig, um Räuber oder Schläger loszuwerden. */
export function loesegeld(s, f) {
  const betrag = f.besitzer === 'hai' ? Math.min(Math.floor(s.konto.geld), Math.ceil(f.auftrag.forderung || s.konto.geld)) : Math.ceil(s.konto.geld * 0.5);
  s.konto.geld = Math.max(0, Math.floor(s.konto.geld) - betrag);
  if (f.besitzer === 'hai') s.finanzen.eingetrieben?.(betrag); else f.geld += betrag;
  for (const g of s.figuren.values()) if (g.feind && nah(g, s.ich, 220) && (g.auftrag.ziel === 'ich' || g.auftrag.figur === 'ich')) abziehen(s, g);
  return `Du zahlst ${dollar(betrag)}, sie ziehen ab.`;
}
