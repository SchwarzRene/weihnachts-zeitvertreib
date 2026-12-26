// Eine Handlung, zwei Wege: ausfuehren() gilt für den Spieler und für alle, die er schickt.
// Bezahlt und getragen wird immer mit dem, was die handelnde Figur bei sich hat.
import { geldOrt, geldRaus, geldRein } from './geldlager.js';
import { beschuetztSetzen } from '../leute/schutz.js';
import { heim, ortFuer, ortsart } from './orte.js';
import { BERUF, NAH, ORT_NAH, UEBERFALL, WAFFEN, abstand, dollar, ganz, istObjekt, klemme, lebt, nah, rund, text } from './werte.js';
import { alsBeruf, entfernen, gehen, hat, hinkommen, imWagen, istEigen, kraft, mitBeruf, nachKarte, neueFigur, ort, sprich, tempoVon, viertelName, viertelVon, vorPlatz } from './figuren.js';
import { wuetend } from './kampf.js';
import { TRAGEN, dealerMax, lohnFuer, naechstesLager, traglast, verkauft } from './handel.js';
import { bestechen, freiesFeld, lagerBei, revierSchmieren } from './befehle.js';
import { AUF_EINMAL, LIEFERANTEN, vorgabe } from '../handel/markt.js';
import { HALLEN, heimFrei } from '../handel/hallen.js';
import { aufschlag, managerVon, planen, restHeute, schwund } from './manager.js';
import { SORTEN, davon, geben, istSorte, mischung, nachbuchen, nehmen, passen, paketText, umladen } from '../handel/waren.js';
import { istAutomat } from '../geld/bank.js';
import { KARTEN } from '../stadt/welt.js';
import { lasterBezahlen } from './jagd.js';
import { hitzeBei, hitzePlus, polizist, stufe } from './polizei.js';
import { STUNDE, abseits, beiMir, wartenPruefen, wartenTick } from './auftraege.js';

export const HANDLUNGEN = ['kaufen', 'bringen', 'holen', 'bezahlen', 'reden', 'verkaufen', 'beschuetzen', 'angreifen', 'beobachten'];
export const MITTEL = ['egal', 'auto', 'bus', 'zug', 'fuss'];
const ja = (t = '', mehr) => ({ ok: true, text: t, ...mehr });
const nein = (t, mehr) => ({ ok: false, text: t, ...mehr });
const beutel = (s, f) => (f === s.ich ? s.konto : f);
/** Wie viele Pakete noch in die Taschen passen. `was`: Sorte oder Mischung. */
const platzFuer = (s, f, was) => passen(beutel(s, f), f === s.ich ? s.maxWare : traglast(f), was);
/** So viel von `n` Paketen aus dem Behälter `x` kann `f` noch tragen. */
const tragbar = (s, f, x, sorte, feld = 'ware') => platzFuer(s, f, istSorte(sorte) ? sorte : mischung(x, feld));
const anheuerpreis = (s, w) => Math.round((20 + 14 * w ** 2.2) * (1 + Math.min(0.5, s.konto.ruf / 2000)));
export const WERT_FUER = { dealer: 'verkauf', kaempfer: 'kampf', laeufer: 'tempo', arbeiter: 'tempo' };

/** Prüft und kürzt einen Schritt aus Oberfläche oder Spielstand. */
export function schrittPruefen(roh) {
  if (roh?.handlung === 'warten') return wartenPruefen(roh);
  if (!istObjekt(roh) || !HANDLUNGEN.includes(roh.handlung) || !istObjekt(roh.ziel)) return null;
  // Holen und Bringen in einer Halle: wie bei einem Lager, und zwar genau dort, nicht am nächsten Steg.
  const halle = Object.hasOwn(HALLEN, roh.ziel.ort ?? '') && ['holen', 'bringen'].includes(roh.handlung) && ['ware', 'geld'].includes(roh.was ?? 'ware'), hin = halle ? { platz: roh.ziel.ort } : roh.ziel;
  const art = ['figur', 'ort', 'platz', 'viertel', 'feld'].find((a) => typeof hin[a] === 'string' && hin[a].length <= 40);
  if (!art) return null;
  const s = { handlung: roh.handlung, ziel: { [art]: art === 'ort' ? ortsart(hin.ort) : hin[art], ...(art === 'ort' && Object.hasOwn(KARTEN, roh.ziel.karte ?? '') && { karte: roh.ziel.karte }) } };
  for (const n of ['was', 'als', 'zweck', 'thema', 'viertel']) if (typeof roh[n] === 'string') s[n] = roh[n].slice(0, 30);
  if (istSorte(roh.sorte)) s.sorte = roh.sorte;
  if (roh.menge !== undefined) s.menge = ganz(roh.menge, 1, 100000, 1);
  if (roh.betrag !== undefined) s.betrag = ganz(roh.betrag, 1, 1e8, 1);
  if (roh.lassen !== undefined) s.lassen = ganz(roh.lassen, 0, 1e8, 0);
  if (MITTEL.includes(roh.mittel)) s.mittel = roh.mittel;
  if (roh.text !== undefined) s.text = text(roh.text, 160);
  // „Alles, was da ist“: keine feste Menge, und wenn nichts da ist, geht es einfach weiter.
  if (roh.alles === true && s.handlung === 'holen') { s.alles = true; delete s.menge; }
  return s;
}

function zielVon(s, f, ziel) {
  if (ziel.figur) { const g = ziel.figur === 'ich' ? s.ich : s.figur(ziel.figur); return g ? { punkt: g, g, weite: NAH, name: g.name } : null; }
  if (ziel.feld) { const l = s.markt.felder.get(ziel.feld); return l ? { punkt: { x: l.x, y: l.y, karte: l.karte }, weite: 190, name: l.name, feld: l } : null; }
  if (Object.hasOwn(HALLEN, ziel.platz ?? '')) return f.karte === 'stadt' ? { punkt: { ...KARTEN.stadt.orte[ziel.platz], karte: 'stadt' }, weite: ORT_NAH + 20, name: HALLEN[ziel.platz].name, halle: true } : null;
  if (ziel.ort) { const karte = ziel.karte ?? (ort(f.karte, ziel.ort) ? f.karte : 'stadt'), o = ortFuer(s, karte, ziel.ort, f); return o ? { punkt: { ...o, karte }, weite: ORT_NAH, name: o.name } : null; }
  const haus = ziel.platz && s.wohnen.meine(ziel.platz);
  if (haus) { const t = tuerDaten(ziel.platz); return { punkt: { x: t.x, y: t.y, karte: 'stadt' }, weite: ORT_NAH + 20, name: haus.name, haus }; }
  if (ziel.platz && f.karte === 'stadt') {
    // Unfallwagen und Ware am Straßenrand haben eine eigene Kennung und liegen, wo sie liegen.
    const w = s.logistik.verstecke.get(ziel.platz) ?? s.logistik.fahrzeuge.get(ziel.platz);
    if (w && (w.unfall || !w.art)) return { punkt: { x: w.x, y: w.y, karte: 'stadt' }, weite: ORT_NAH, name: w.art ? 'den Unfallwagen' : 'das Versteck am Straßenrand', wagen: w };
  }
  if (ziel.platz) { const p = s.bauten.get(ziel.platz)?.besitzer === 'ich' ? vorPlatz(ziel.platz) : null; return p && f.karte === 'stadt' ? { punkt: { ...p, karte: 'stadt' }, weite: ORT_NAH + 60, name: s.bauname(ziel.platz) } : null; }
  return s.gebiete.has(ziel.viertel) ? { name: viertelName(ziel.viertel) } : null;
}

/** `test`: nur prüfen, nichts tun. So nennt moeglich() genau die Gründe, die auch beim Ausführen gelten. */
export function ausfuehren(s, f, schritt, test = false) {
  const z = zielVon(s, f, schritt.ziel);
  if (!z) return nein('Das Ziel gibt es hier nicht.');
  if (!lebt(f)) return nein('Gerade nicht ansprechbar.');
  if (f === s.ich && s.schicht) return nein('Erst die Schicht beenden.');
  if (z.g && z.g !== s.ich && !lebt(z.g)) return nein(`${z.name} liegt am Boden.`);
  const fern = schritt.handlung === 'beschuetzen' || schritt.handlung === 'beobachten' || (schritt.handlung === 'angreifen' && !schritt.ziel.ort) || (schritt.handlung === 'verkaufen' && schritt.ziel.viertel);
  if (!fern && z.punkt && !nah(f, z.punkt, z.weite)) {
    const { preis, zahlart } = test ? VERBEN[schritt.handlung](s, f, schritt, z, true) : {};
    return nein(f === s.ich ? 'Geh näher ran.' : `${f.name} ist zu weit weg.`, { zuWeit: true, ...(preis && { preis, zahlart }) });
  }
  return !test && Object.hasOwn(GEBUCHT, schritt.handlung) ? ausgefuehrt(s, f, schritt, z) : VERBEN[schritt.handlung](s, f, schritt, z, test);
}

/** Was der Lieferant für `n` Pakete will, höchstens für das vorhandene Geld. Mein Ruf als Partner zählt mit. */
export function angebot(s, id, n, geld, schon = 0) {
  const mal = s.kreise.wirkung.preis, frage = (m) => { const q = s.markt.einkauf(id, m, { schon }); return { menge: q.moeglich, summe: rund(q.summe * mal, 2), text: q.text }; };
  let q = frage(n);
  for (let i = 0; i < 6 && q.menge && q.summe > geld; i++) {
    const m = Math.min(q.menge - 1, Math.floor((q.menge * geld) / q.summe));
    if (m < LIEFERANTEN[id].mindest) { const kleinste = frage(LIEFERANTEN[id].mindest); return { ...kleinste, menge: kleinste.menge || 0 }; }
    q = frage(m);
  }
  return q;
}
/** Arbeit auf dem Feld erledigt markt.js, bezahlt und getan von der Figur, die dort steht. */
const amFeld = (s, f, typ, d, test) => s.alsFigur(f, () => s.markt.befehl(typ, d, test)) ?? nein('Das geht hier nicht.');

function insHaus(s, h, st, b, was, n, test) {
  if (h.zuhause) return nein('Das liefert man zu Hause ab.');
  n = Math.min(n, h.nutzung !== 'versteck' ? 0 : was === 'ware' ? s.wohnen.passt(st.ziel.platz, st.sorte ?? mischung(b)) : Math.floor(s.wohnen.frei(st.ziel.platz)[was]));
  if (n < 1) return nein(b[was] < 1 ? 'Nichts dabei.' : 'Hier ist kein Platz dafür.');
  if (test) return ja();
  if (was === 'ware') umladen(b, h, n, { sorte: st.sorte }); else { b[was] = rund(b[was] - n, 2); h[was] = rund(h[was] + n, 2); }
  return ja(was === 'geld' ? `${dollar(n)} versteckt.` : `${n} Pakete versteckt.`);
}

const VERBEN = {
  kaufen(s, f, st, z, test) {
    const b = beutel(s, f), waffe = st.was && Object.hasOwn(WAFFEN, st.was) ? st.was : null;
    if (st.ziel.ort === 'waffen') {
      if (!waffe || waffe === 'keine') return nein('Welche Waffe?');
      if (s.waffenZu > s.zeit) return nein('Nach dem Überfall ist erst mal geschlossen.');
      const n = Math.min(st.menge ?? 1, 20), preis = WAFFEN[waffe].preis * n;
      if (b.geld < preis) return nein(`Kostet ${dollar(preis)} bar.`, { preis, zahlart: 'bar' });
      if (test) return ja('', { preis, zahlart: 'bar' });
      b.geld = rund(b.geld - preis, 2);
      if (f === s.ich) { s.waffen[waffe] += n; if (kleiner(s.ich.waffe, waffe)) waffeAnlegen(s, s.ich, waffe); } else { f.kiste ??= {}; f.kiste[waffe] = (f.kiste[waffe] ?? 0) + n; }
      s.zaehlen('waffen', n);
      return ja(`${WAFFEN[waffe].name} gekauft.`);
    }
    const id = s.markt.lieferantBei(st.ziel.ort, z.punkt?.karte, st.sorte);
    if (!id) return nein(st.sorte ? 'Das führt er nicht.' : 'Hier gibt es nichts zu kaufen.');
    const { sorte } = LIEFERANTEN[id], platz = platzFuer(s, f, sorte);
    if (platz < 1) return nein('Mehr kann man nicht tragen.');
    // Im Auftrag eines Managers gilt seine Tagesgrenze, und ein schlechter Manager kauft zu teuer.
    const m = managerVon(s, f), mal = m ? aufschlag(m) : 1, darf = m ? Math.min(b.geld, restHeute(s, m)) / mal : b.geld;
    const q = angebot(s, id, Math.min(LIEFERANTEN[id].karte === 'stadt' ? AUF_EINMAL : platz, platz, st.menge ?? platz), st.menge && f === s.ich ? Infinity : darf);
    q.summe = rund(q.summe * mal, 2);
    const n = q.menge, preis = q.summe / Math.max(1, n), mehr = { preis: q.summe, zahlart: 'bar', menge: n };
    if (!n || (m && q.summe > restHeute(s, m))) return nein(q.text || 'Für heute ist genug ausgegeben.');
    if (b.geld < q.summe) return nein(`Kostet ${dollar(q.summe)} bar.`, mehr);
    if (test) return ja('', mehr);
    s.markt.entnehmen(id, n);
    b.geld = rund(b.geld - q.summe, 2); geben(b, { [sorte]: n });
    if (m) m.manager.einkauf = rund(m.manager.einkauf + q.summe, 2);
    s.zaehlen('gekauft', n);
    return ja(`${paketText(n, { [sorte]: n })} für ${dollar(n * preis)} gekauft.`);
  },

  bringen(s, f, st, z, test) {
    if (z.feld) return amFeld(s, f, 'feldBestellen', { feld: st.ziel.feld }, test);
    const b = beutel(s, f), was = st.was ?? 'ware';
    if (Object.hasOwn(WAFFEN, was) && was !== 'keine') return waffeBringen(s, f, st, z, was, test);
    if (was === 'geld') {
      const n = Math.min(st.menge ?? Math.floor(b.geld), Math.floor(b.geld));
      if (z.haus) return insHaus(s, z.haus, st, b, 'geld', n, test);
      const o = geldOrt(s, st.ziel.platz);
      if (o) {
        const x = Math.floor(Math.min(n, o.platz - o.da));
        if (x < 1) return nein(n < 1 ? 'Kein Bargeld dabei.' : 'Mehr Geld passt dort nicht hinein.');
        if (!test) { geldRein(s, o.id, x); b.geld = rund(b.geld - x, 2); }
        return ja(`${dollar(x)} versteckt: ${o.name}.`);
      }
      if (st.ziel.ort !== 'versteck' && !(z.g?.netz && f === s.ich) && !istEigen(z.g) && z.g !== s.ich) return nein('Geld gehört nach Hause.');
      if (n < 1) return nein('Kein Bargeld dabei.');
      if (test) return ja();
      b.geld = rund(b.geld - n, 2);
      if (z.g?.netz) s.raus('uebergabe', { an: z.g.netz, geld: n, ware: 0 });
      else if (z.g) beutel(s, z.g).geld += n;
      else if (f.karte === 'stadt') s.konto.lagerGeld = rund(s.konto.lagerGeld + n, 2); else s.konto.lagerGeld += n;
      return ja(`${dollar(n)} ${z.g ? 'übergeben' : 'sicher verstaut'}.`);
    }
    if (s.bewohner?.wirte.lokale.has(st.ziel.ort)) return s.alsFigur(f, () => s.bewohner.befehl('beliefern', { ort: st.ziel.ort, menge: st.menge ?? (s.bewohner.wirte.bedarf(st.ziel.ort) || 1) }, test)) ?? nein('Das geht hier nicht.');
    let n = Math.min(st.menge ?? Infinity, Math.floor(davon(b, st.sorte)));
    if (n < 1) return nein('Keine Ware dabei.');
    if (z.haus) return insHaus(s, z.haus, st, b, 'ware', n, test);
    if (st.ziel.ort === 'versteck') {
      if (f.karte === 'stadt') n = Math.min(n, heimFrei(s, st.sorte ?? mischung(b)));
      if (n < 1) return nein('Zu Hause ist kein Platz mehr.');
      if (test) return ja(); const [lager, nachFeld] = lagerBei(s, f.karte); umladen(b, lager, n, { sorte: st.sorte, nachFeld }); return ja(`${n} Pakete eingelagert.`); }
    if (st.ziel.platz) {
      if (test) return ja();
      const vorher = b.ware;
      n = nachbuchen(b, vorher, -ganz(s.logistik.einlagern?.(st.ziel.platz, n, st.sorte ?? mischung(b), b), 0, n, 0));
      return n ? ja(`${n} Pakete eingelagert.`) : nein('Dort ist kein Platz für Ware.');
    }
    if (z.g?.netz) { if (test) return ja(); const mix = nehmen(b, n, st.sorte); s.raus('uebergabe', { an: z.g.netz, geld: 0, ware: n, ...((mix.gras || mix.lsd) && { sorten: { gras: mix.gras, lsd: mix.lsd } }) }); return ja(`${n} Pakete übergeben.`); }
    if (z.g === s.ich) n = Math.min(n, tragbar(s, s.ich, b, st.sorte));
    else if (istEigen(z.g)) {
      n = Math.min(n, tragbar(s, z.g, b, st.sorte));
      // Ohne feste Menge wird fair auf alle Dealer verteilt, die noch auf der Liste stehen.
      if (!st.menge && f !== s.ich) n = Math.min(n, Math.ceil(davon(b, st.sorte) / Math.max(1, offeneDealer(s, f).length)));
    } else return nein('Der Person gibt man keine Ware.');
    if (n < 1) return nein(`${z.name} hat die Taschen voll.`);
    if (test) return ja();
    umladen(b, beutel(s, z.g), n, { sorte: st.sorte });
    if (istEigen(z.g)) z.g.stimmung = Math.min(100, z.g.stimmung + 1);
    return ja(`${z.name} hat ${n} Pakete bekommen.`);
  },

  holen(s, f, st, z, test) {
    const b = beutel(s, f);
    if (z.haus) {
      const was = st.was === 'geld' ? 'geld' : 'ware', n = Math.min(Math.floor(was === 'ware' ? davon(z.haus, st.sorte) : z.haus.geld), st.menge ?? Infinity, was === 'ware' ? tragbar(s, f, z.haus, st.sorte) : Infinity);
      if (n < 1) return nein('Nichts zu holen.');
      if (test) return ja();
      if (was === 'ware') umladen(z.haus, b, n, { sorte: st.sorte }); else { z.haus.geld = rund(z.haus.geld - n, 2); b.geld = rund(b.geld + n, 2); }
      return ja(was === 'geld' ? `${dollar(n)} geholt.` : `${n} Pakete geholt.`);
    }
    if (st.ziel.ort === 'bank' || istAutomat(st.ziel.ort)) {
      const n = s.finanzen.auszahlen(st.ziel.ort, st.menge ?? 1000, test);
      if (n < 1) return nein(istAutomat(st.ziel.ort) ? 'Der Automat gibt heute nichts mehr her.' : 'Auf dem Konto ist nichts zu holen.');
      if (test) return ja('', { betrag: n });
      b.geld = rund(b.geld + n, 2);
      return ja(`${dollar(n)} abgehoben.`);
    }
    if (z.feld) return amFeld(s, f, 'feldErnten', { feld: st.ziel.feld }, test);
    if (s.bewohner?.wirte.lokale.has(st.ziel.ort) && !(st.ziel.ort === 'klub' && s.klub.kasse >= 1)) return s.alsFigur(f, () => s.bewohner.befehl('wirtKasse', { ort: st.ziel.ort }, test)) ?? nein('Das geht hier nicht.');
    if (st.ziel.ort === 'klub') {
      const n = Math.floor(s.klub.kasse);
      if (n < 1) return nein(s.klub.stufe ? 'Die Kasse ist leer.' : 'Der Klub gehört dir nicht.');
      if (test) return ja('', { betrag: n });
      s.klub.kasse -= n; b.geld += n;
      s.alsFigur(f, () => s.bewohner.befehl('wirtKasse', { ort: 'klub' }));   // was für die Ware hinterm Tresen liegt
      return ja(`${dollar(n)} aus der Klubkasse geholt.`);
    }
    if (st.ziel.ort === 'versteck') {
      const geld = st.was === 'geld', [lager, feld] = lagerBei(s, f.karte), da = Math.floor(geld ? s.konto.lagerGeld : davon(lager, st.sorte, feld));
      const max = geld ? Infinity : tragbar(s, f, lager, st.sorte, feld);
      let n = Math.min(da, max, st.menge ?? (f === s.ich || st.alles ? Infinity : geld ? brauchtGeld(s, f) : brauchtWare(s, f)));
      if (st.menge === undefined && !st.alles && geld && f !== s.ich) n = Math.min(n, Math.floor(da / 2));
      if (geld && st.lassen) n = Math.min(n, Math.floor(s.konto.lagerGeld - st.lassen));
      if (!(n >= 1)) return nein(da < 1 ? `${f.karte === 'stadt' ? 'Zu Hause' : 'Im Unterschlupf'} ist ${geld ? 'kein Bargeld' : 'keine Ware'}.` : max < 1 ? 'Mehr kann man nicht tragen.' : 'Nichts nötig.');
      if (test) return ja();
      if (geld) { s.konto.lagerGeld = rund(s.konto.lagerGeld - n, 2); b.geld += n; } else umladen(lager, b, n, { sorte: st.sorte, feld });
      return ja(geld ? `${dollar(n)} mitgenommen.` : `${n} Pakete mitgenommen.`);
    }
    if (st.ziel.ort === 'labor') {
      const halle = s.markt.auslandsware, n = Math.min(Math.floor(davon(halle, st.sorte, f.karte)), tragbar(s, f, halle, st.sorte, f.karte), st.menge ?? Infinity);
      if (n < 1) return nein('Hier liegt nichts, was du tragen kannst.');
      if (test) return ja();
      umladen(halle, b, n, { sorte: st.sorte, feld: f.karte });
      return ja(`${n} Pakete mitgenommen.`);
    }
    if (st.ziel.platz && st.was === 'geld') {
      const o = geldOrt(s, st.ziel.platz), x = Math.floor(Math.min(o?.da ?? 0, st.menge ?? Infinity));
      if (x < 1) return nein('Dort liegt kein Geld.');
      if (!test) { geldRaus(s, o.id, x); b.geld = rund(b.geld + x, 2); }
      return ja(`${dollar(x)} geholt.`);
    }
    if (st.ziel.platz) {
      const mix = st.sorte ? { [st.sorte]: 1 } : s.logistik.mischungVon?.(st.ziel.platz), n = Math.min(platzFuer(s, f, mix), st.menge ?? (f === s.ich || st.alles || z.wagen ? Infinity : brauchtWare(s, f) || (z.halle ? Infinity : 0)), Math.floor((z.wagen ? z.wagen.ware ?? z.wagen.ladung : s.logistik.vorrat?.(st.ziel.platz, st.sorte) ?? s.logistik.bestand.get(st.ziel.platz)) ?? 0));
      if (n < 1) return nein('Nichts zu holen.');
      if (test) return ja();
      const vorher = b.ware, w = nachbuchen(b, vorher, ganz(s.logistik.entnehmen?.(st.ziel.platz, n, st.sorte, b), 0, n, 0));
      return ja(`${w} Pakete abgeholt.`);
    }
    if (!istEigen(z.g) || z.g === f) return nein('Hier ist nichts zu holen.');
    if (st.was === 'ware') {
      const n = Math.min(Math.floor(davon(z.g, st.sorte)), tragbar(s, f, z.g, st.sorte), st.menge ?? Infinity);
      if (n < 1) return nein(`${z.name} hat keine Ware.`);
      if (test) return ja();
      umladen(z.g, b, n, { sorte: st.sorte });
      return ja(`${n} Pakete von ${z.name} genommen.`);
    }
    const n = Math.floor(z.g.geld), kiste = Object.entries(z.g.kiste ?? {});
    if (n < 1 && !kiste.length) return nein(`${z.name} hat noch nichts eingenommen.`);
    if (test) return ja('', { betrag: n });
    const m = managerVon(s, f), ein = m ? schwund(m, n) : 0;
    z.g.geld = rund(z.g.geld - n, 2); b.geld = rund(b.geld + n - ein, 2);
    if (m) { if (ein) s.buch.buchen('sonst', -ein, 'Fehlt beim Kassieren'); m.manager.privat += ein; restHeute(s, m); m.manager.umsatz = rund(m.manager.umsatz + n, 2); }
    if (f === s.ich) { for (const [w, m] of kiste) s.waffen[w] += m; z.g.kiste = undefined; s.zaehlen('eingetrieben', n); }
    if (nah(f, s.ich, 700)) s.effekt({ typ: 'geld', x: z.g.x, y: z.g.y - 40, text: `+${dollar(n)}`, karte: f.karte });
    return ja(`${dollar(n)} von ${z.name} kassiert.`);
  },

  bezahlen(s, f, st, z, test) {
    if (z.feld) return amFeld(s, f, 'feldVersorgen', { feld: st.ziel.feld, was: st.was ?? 'wasser', menge: st.menge }, test);
    if (st.ziel.ort) {
      if (st.was === 'laster' && st.ziel.ort === 'polizei') return lasterBezahlen(s, f, beutel(s, f), test);
      if (st.was === 'revier') return revierSchmieren(s, st.viertel, beutel(s, f), test);
      const wer = { polizei: 'polizei', kaserne: 'militaer', rathaus: 'politik' }[st.ziel.ort];
      if (wer) return bestechen(s, wer, beutel(s, f), test);
    }
    const b = beutel(s, f), betrag = st.betrag ?? 50;
    if (b.geld < betrag) return nein(`Kostet ${dollar(betrag)} bar.`, { preis: betrag, zahlart: 'bar' });
    if (!st.ziel.ort && (!z.g || z.g.netz || z.g === s.ich)) return nein('Diese Person nimmt kein Geld an.');
    if (test) return ja('', { preis: betrag, zahlart: 'bar' });
    if (istEigen(z.g)) {
      b.geld = rund(b.geld - betrag, 2);
      z.g.stimmung = Math.min(100, z.g.stimmung + Math.min(25, 5 + betrag / 12));
      if (z.g.art !== 'dealer') z.g.vorab = (z.g.vorab ?? 0) + betrag;
      s.kreise.ereignis('dank', { figur: z.g.id });
      sprich(s, z.g, 'bezahlt');
      return ja(`${z.name} freut sich über ${dollar(betrag)}.`);
    }
    // Fremde nehmen Geld nur über spitzel.js an; dort steht auch, ob sie ablehnen.
    const d = st.ziel.ort ? ['senderBieten', { sender: st.ziel.ort === 'pirat' ? 'pirat' : 'welle', betrag }] : ['informant', { figur: st.ziel.figur, lohnProTag: betrag }];
    return s.alsFigur(f, () => s.spitzel.befehl(...d)) ?? nein('Das Geld wird abgelehnt.');
  },

  reden(s, f, st, z, test) {
    if (st.was === 'anheuern') return anheuern(s, f, z.g, st.als, test);
    if (st.was === 'botschaft') {
      if (!z.g?.netz) return nein('Dafür braucht es einen anderen Spieler.');
      if (!st.text) return nein('Die Nachricht ist leer.');
      if (test) return ja();
      s.raus('botschaft', { an: z.g.netz, text: st.text });
      return ja('Nachricht übergeben.');
    }
    if (st.was === 'drohen') return drohen(s, f, st, z, test);
    if (st.was === 'fragen') {
      // spitzel.js entscheidet, was die Person weiß; es zahlt, wer fragt.
      if (test) return ja('', { preis: st.betrag ?? 0, zahlart: 'bar' });
      return s.alsFigur(f, () => s.spitzel.befehl('fragen', { figur: st.ziel.figur, thema: st.thema, betrag: st.betrag, viertel: st.viertel })) ?? nein('Keine Antwort.');
    }
    if (test) return ja();
    if (z.g && !z.g.netz) sprich(s, z.g, z.g.art);
    return ja('');
  },

  verkaufen(s, f, st, z, test) {
    const b = beutel(s, f);
    if (st.ziel.viertel) {
      if (f === s.ich) return nein('Dafür hast du Dealer.');
      if (f.art !== 'dealer' || f.rolle === 'fuehrer') return nein(`${f.name} ist kein Dealer.`);
      if (!test) auftragSetzen(s, f, { typ: 'verkaufen', viertel: st.ziel.viertel });
      return ja(`${f.name} verkauft ab jetzt in ${z.name}.`);
    }
    if (z.g?.art !== 'passant') return nein('Hier kauft niemand.');
    const { k } = z.g, viertel = f.karte === 'stadt' ? viertelVon(f) : '';
    if (davon(b, st.sorte) < 1) return nein('Keine Ware dabei.');
    if (z.g.boese) return nein(`${z.name} will mit dir nichts zu tun haben.`);
    if (k.kauftAb > s.zeit) return nein(`${z.name} hat gerade kein Interesse.`);
    if (viertel && stufe(s, viertel) === 4) return nein('Hier steht das Militär. Niemand kauft.');
    if (test) return ja();
    k.kauftAb = s.zeit + 150 + s.zufall() * 100;
    // Die ersten Käufer kennen einen aus der Nachbarschaft. Ein Fahnder ist noch nicht dabei.
    const erste = f === s.ich && s.umsatz < 200;
    if (erste && k.zivil) return nein(`${z.name} winkt ab.`);
    if (k.zivil) {
      s.fahndungPlus(15); hitzePlus(s, viertel, 5); b.ware = 0;
      return nein('Das war ein Zivilfahnder! Die Ware ist weg.');
    }
    // Wer mehr verlangt als hier üblich, hört öfter Nein.
    const sorte = st.sorte ?? s.markt.gefragt(viertel, mischung(b)), teuer = klemme(s.markt.preisVon(viertel, sorte) / vorgabe(viertel, sorte) - 1, -0.3, 1);
    const chance = 0.62 - teuer * 0.8 - hitzeBei(s, f) / 250 + (f.werte.verkauf - 1.5) * 0.06;
    if (!erste && s.zufall() > chance) return nein(`${z.name} schüttelt den Kopf und geht weiter.`);
    const n = Math.min(Math.floor(davon(b, sorte)), s.zufall() < 0.75 ? 1 : 2), summe = Math.round(n * s.markt.preisVon(viertel, sorte) * (0.95 + s.zufall() * 0.2));
    nehmen(b, n, sorte); b.geld += summe;
    f.werte.verkauf = rund(Math.min(5, f.werte.verkauf + 0.01), 3);
    verkauft(s, n, summe, viertel);
    s.markt.handverkauf(viertel, n, sorte);
    if (f.karte === 'stadt') s.rivalen.verkaufGesehen?.({ x: f.x, y: f.y, figur: f === s.ich ? 'ich' : f.id, menge: n, geld: summe });
    if (s.schulNah(f)) s.ansehenPlus(-4);
    s.effekt({ typ: 'geld', x: z.g.x, y: z.g.y - 50, text: `+${dollar(summe)}`, karte: f.karte });
    return ja(`${n} ${n === 1 ? 'Paket' : 'Pakete'}${sorte === 'schnee' ? '' : ` ${SORTEN[sorte].name}`} für ${dollar(summe)} verkauft.`);
  },

  beschuetzen(s, f, st, z, test) {
    if (f === s.ich) return nein('Schick jemanden dafür.');
    if (z.g === f) return nein('Das geht nicht.');
    if (z.g && !istEigen(z.g) && z.g !== s.ich) return nein('Nur eigene Leute.');
    if (z.punkt && z.punkt.karte !== f.karte) return nein(`${f.name} ist woanders.`);
    if (!test) {
      if (z.g === s.ich) auftragSetzen(s, f, { typ: 'folgen' });
      else if (z.g) auftragSetzen(s, f, { typ: 'bewachen', figur: z.g.id });
      else { const p = z.punkt ?? s.punktIn(st.ziel.viertel); auftragSetzen(s, f, { typ: 'bewachen', x: rund(p.x), y: rund(p.y) }); }
    }
    return ja(`${f.name} passt auf ${z.g === s.ich ? 'dich' : z.name} auf.`);
  },

  angreifen(s, f, st, z, test) {
    if (st.ziel.ort) return ueberfallen(s, f, st.ziel.ort, test);
    if (f === s.ich) return nein('Dafür zielst du selbst.');
    if (f.waffe === 'keine' && f.art !== 'kaempfer') return nein(`${f.name} hat keine Waffe. Gib zuerst eine.`);
    if (st.ziel.viertel) {
      const g = s.gebiete.get(st.ziel.viertel);
      if (g.besitzer === 'ich') return nein('Das gehört dir schon.');
      if (s.imKlan(s.spielerMitNamen(g.besitzer))) return nein('Das gehört deinem Klan.');
      if (!test) auftragSetzen(s, f, { typ: 'angreifen', viertel: st.ziel.viertel });
      return ja(`${f.name} zieht nach ${z.name}.`);
    }
    if (!z.g || !(z.g.netz || ['rivale', 'raeuber', 'polizist', 'soldat'].includes(z.g.art))) return nein('Auf diese Person greift niemand an.');
    if (z.g.netz && s.imKlan(z.g.netz)) return nein('Klanbrüder greift man nicht an.');
    if (!test) auftragSetzen(s, f, { typ: 'angreifen', figur: z.g.id });
    return ja(`${f.name} greift ${z.name} an.`);
  },

  beobachten(s, f, st, z, test) {
    if (f === s.ich) return nein('Schick jemanden dafür.');
    if (z.g === f || (z.g && istEigen(z.g))) return nein('Eigene Leute muss man nicht beschatten.');
    if (!test) {
      if (z.g) auftragSetzen(s, f, { typ: 'verfolgen', figur: z.g.id });
      else { const p = z.punkt ?? s.punktIn(st.ziel.viertel); auftragSetzen(s, f, { typ: 'bewachen', x: rund(p.x), y: rund(p.y), ...(st.ziel.viertel && { spaeht: st.ziel.viertel }) }); }
    }
    return ja(`${f.name} behält ${z.name} im Auge.`);
  },
};

// Was Leute unterwegs für einen ausgeben, steht im Kassenbuch unter der richtigen Art
const GEBUCHT = {
  kaufen: (st) => (st.was && Object.hasOwn(WAFFEN, st.was) ? 'waffen' : 'ware'),
  bezahlen: (st, z) => (z.feld ? 'felder' : istEigen(z.g) ? 'lohn' : 'schmieren'),
  reden: (st) => (st.was === 'anheuern' ? 'anwerben' : 'schmieren'),
};
function ausgefuehrt(s, f, st, z) {
  const b = beutel(s, f), vorher = b.geld, r = VERBEN[st.handlung](s, f, st, z, false);
  if (b.geld < vorher) s.buch.buchen(GEBUCHT[st.handlung](st, z), b.geld - vorher, st.handlung === 'kaufen' ? (f === s.ich ? 'Selbst gekauft' : f.name) : null);
  return r;
}

// --- einzelne Verben, die mehr Platz brauchen ---

const kleiner = (a, b) => WAFFEN[a].staerke < WAFFEN[b].staerke;
export function waffeAnlegen(s, f, waffe) {
  if (f.waffe !== 'keine') s.waffen[f.waffe]++;
  if (waffe !== 'keine') s.waffen[waffe]--;
  f.waffe = waffe;
}

function waffeBringen(s, f, st, z, waffe, test) {
  const vorrat = f === s.ich ? s.waffen : f.kiste ?? {};
  if (!(vorrat[waffe] > 0)) return nein(`Keine ${WAFFEN[waffe].name} dabei.`);
  if (st.ziel.ort === 'versteck' && f !== s.ich) { if (test) return ja(); s.waffen[waffe] += vorrat[waffe]; vorrat[waffe] = 0; return ja('Waffen abgeliefert.'); }
  if (z.g !== s.ich && !istEigen(z.g)) return nein('Nur eigene Leute.');
  if (z.g.waffe === waffe) return nein(`${z.name} hat das schon.`);
  if (test) return ja();
  if (f !== s.ich) { vorrat[waffe]--; s.waffen[waffe]++; }
  waffeAnlegen(s, z.g, waffe);
  if (z.g !== s.ich) z.g.stimmung = Math.min(100, z.g.stimmung + 5);
  return ja(`${z.g === s.ich ? 'Du trägst' : `${z.name} trägt`} jetzt: ${WAFFEN[waffe].name}.`);
}

function anheuern(s, f, g, als, test) {
  if (!Object.hasOwn(BERUF, als ?? '')) return nein('Als was?');
  if (g?.art !== 'passant') return nein('Diese Person sucht keine Arbeit.');
  const w = g.werte[WERT_FUER[als]], preis = anheuerpreis(s, w), b = beutel(s, f), mehr = { preis, zahlart: 'bar' };
  // Fragen darf man; die Absage kommt erst als Antwort, das Menü zeigt dann nur die Geste.
  if (g.boese) return test ? ja('', mehr) : nein(`${g.name} will mit dir nichts zu tun haben.`, { ...mehr, absage: true });
  if (s.bewohnt >= s.maxLeute) return nein(`Zu Hause ist nur Platz für ${s.maxLeute} Leute. Bau es aus.`, mehr);
  if (b.geld < preis) return nein(`Handgeld: ${dollar(preis)} bar.`, mehr);
  if (test) return ja('', mehr);
  const weg = s.bewohner.vergeben(g.id);
  if (weg !== null) return nein(weg ? `${g.name} arbeitet schon für ${weg}.` : `${g.name} wohnt nicht mehr hier.`, { ...mehr, absage: true });
  if (g.mannschaft) return nein(`${g.name} gehört schon zu einer Mannschaft.`, mehr);
  if (g.k.zivil) { s.fahndungPlus(12); g.k.zivil = false; g.k.kauftAb = Infinity; return nein('Eine Dienstmarke blitzt auf. Das war ein Fahnder!'); }
  b.geld = rund(b.geld - preis, 2);
  einstellen(s, g, als);
  s.bewohner.eingestellt(g, preis);
  return ja(`${g.name} arbeitet jetzt für dich.`);
}

/** Macht aus einem Passanten eine eigene Person mit sinnvollem ersten Auftrag. */
export function einstellen(s, g, als) {
  alsBeruf(s, g, als);
  for (const n of Object.keys(g.werte)) g.werte[n] = rund(klemme(g.werte[n] * s.kreise.wirkung.bewerber, 1, 5), 2);
  delete g.plan; delete g.haushalt;
  const v = viertelVon(g);
  if (als === 'dealer') g.auftrag = { typ: 'verkaufen', viertel: g.karte === 'stadt' && s.gebiete.has(v) ? v : s.heimviertel };
  else if (als === 'kaempfer') g.auftrag = { typ: 'folgen' };
  else g.auftrag = { typ: 'warten' };
  if (als === 'arbeiter' && g.karte !== 'stadt') { const feld = freiesFeld(s, g); if (feld) s.markt.befehl('feldArbeiter', { feld, figur: g.id }); }
  g.lohn = lohnFuer(s, g);
  sprich(s, g, 'angeheuert');
  s.listenBauen();
  return g;
}
/** Jemand schließt sich kostenlos an (Ereignis, Geschäft). */
export function geschenktePerson(s, als, stufeWert = null) {
  const g = neueFigur(s, 'passant', s.ich.karte, { x: s.ich.x + 70, y: s.ich.y + 40 });
  for (const n of Object.keys(g.werte)) g.werte[n] = rund(stufeWert ? klemme(stufeWert * (n === WERT_FUER[als] ? 1 : 0.6), 1, 5) : 1.8 + s.zufall() * 1.6, 1);
  g.werte.loyalitaet = rund(2.5 + s.zufall() * 2, 1);
  return einstellen(s, g, Object.hasOwn(BERUF, als) ? als : 'kaempfer');
}

function drohen(s, f, st, z, test) {
  const betrag = st.betrag ?? 200;
  if (z.g?.netz) {
    if (s.imKlan(z.g.netz)) return nein('Den eigenen Klan bedroht man nicht.');
    if (z.g.art !== 'spieler') return nein('Drohen musst du dem Chef selbst.');
    if ((s.forderungen.get(z.g.netz)?.bis ?? 0) > s.zeit) return nein('Die letzte Drohung wirkt noch.');
    if (test) return ja();
    s.raus('drohung', { an: z.g.netz, betrag });
    s.forderungen.set(z.g.netz, { betrag, bis: s.zeit + 150 });
    return ja(`Schutzgeld verlangt: ${dollar(betrag)}.`);
  }
  if (z.g?.art !== 'rivale') return nein('Das bringt hier nichts.');
  if (s.drohenAb > s.zeit) return nein('Die lachen noch über das letzte Mal.');
  const summe = Math.min(betrag, 400 + Math.round(s.konto.ruf * 2));
  if (test) return ja();
  s.drohenAb = s.zeit + 180;
  s.kreise.leumundPlus('drohen');
  const meine = kraft(f) + s.listen.eigene.reduce((n, g) => n + (nah(g, f, 260) ? kraft(g) : 0), 0);
  let deren = 1;
  for (const g of s.figuren.values()) if (g.besitzer === z.g.besitzer && nah(g, z.g, 320)) deren += kraft(g);
  wuetend(s, z.g.besitzer, 12);
  if (s.zufall() < klemme((meine / deren - 0.6) * 0.6 * s.kreise.wirkung.eintreiben, 0.05, 0.85)) { beutel(s, f).geld += summe; return ja(`Sie zahlen zähneknirschend ${dollar(summe)}.`); }
  s.alarm.set(z.g.auftrag.viertel, s.zeit + 30);
  return nein('Falsche Antwort. Sie greifen zu den Waffen!');
}

function ueberfallen(s, f, wo, test) {
  const u = Object.hasOwn(UEBERFALL, wo) ? UEBERFALL[wo] : null;
  if (!u) return nein('Hier gibt es nichts zu holen.');
  if (f !== s.ich) return nein('Das musst du selbst anführen.');
  if (s.ueberfall) return nein('Es läuft schon ein Überfall.');
  if ((s.ueberfallAb[wo] ?? 0) > s.zeit) return nein('Dort sind sie noch in Alarmbereitschaft.');
  const helfer = s.listen.eigene.filter((g) => g.auftrag.typ === 'folgen' && g.waffe !== 'keine' && nah(g, f, 300) && lebt(g));
  const vorrat = f.waffe === 'keine' && ['mp', 'pistole', 'messer'].find((w) => s.waffen[w] > 0);
  if (f.waffe === 'keine' && !vorrat) return nein('Ohne Waffe wäre das Selbstmord.');
  if (helfer.length < 2) return nein('Du brauchst mindestens zwei bewaffnete Begleiter.');
  if (test) return ja();
  if (vorrat) waffeAnlegen(s, f, vorrat);
  const o = ort('stadt', wo), wer = [], n = u.anzahl + ganz(s.haerte / 2.5, 0, 3);
  for (let i = 0; i < n; i++) {
    const p = { x: o.x + (i - n / 2) * 34, y: o.y + 30 + (i % 2) * 26 };
    const g = u.art === 'raeuber' ? neueFigur(s, 'raeuber', 'stadt', p, { waffe: 'pistole', geld: 60, werte: { verkauf: 1, kampf: 2.5, tempo: 2, loyalitaet: 3 } }) : polizist(s, p, {}, u.art);
    g.auftrag = { typ: 'verteidigen', x: g.x, y: g.y };
    wer.push(g.id);
  }
  if (u.art !== 'raeuber') s.polizeiAlarm = s.zeit + 100;
  s.ueberfall = { ort: wo, wer, bis: s.zeit + 100, ruf: u.ruf, beute: { ...u.beute } };
  s.ueberfallAb[wo] = s.zeit + s.tagDauer * 1.5;
  if (wo === 'waffen') s.waffenZu = s.zeit + 300;
  s.fahndungPlus(u.fahndung);
  hitzePlus(s, viertelVon({ karte: 'stadt', ...o }), 20);
  return ja(`Überfall auf: ${u.name}! Schaltet alle Verteidiger aus.`);
}

// --- Aufträge ---

const STEHEND = ['folgen', 'warten', 'verkaufen', 'bewachen', 'angreifen', 'produzieren', 'verfolgen', 'streife', 'fuehren'];

/** false: Polizei, Unfall oder Zugfahrt halten die Person fest, der alte Auftrag gilt weiter. */
export function auftragSetzen(s, f, a) {
  if (f.auftrag.typ === 'mitfahren') s.logistik.befehl('mitfahren', { fahrzeug: f.auftrag.fahrzeug, figur: null });
  else if (!s.logistik.reiseAbbrechen(f.id) && f.imFahrzeug) return false;
  if (a.typ === 'liste') a.vorher = STEHEND.includes(f.auftrag.typ) && f.auftrag.typ !== 'angreifen' ? f.auftrag : f.auftrag.vorher ?? null;
  if (a.vorher?.vorher) a.vorher = null;
  f.auftrag = a;
  beschuetztSetzen(s, f);
  delete f.pause;      // ein neuer Auftrag holt jeden aus der Pause
  kopfLeeren(f);
  return true;
}
/** Vergisst Weg, Ziel und Platz. Der Auftrag selbst bleibt. */
export function kopfLeeren(f) {
  const { k } = f;
  k.reise = null;
  Object.assign(k, { ziel: null, gegner: null, runde: null, ecke: null, lager: null, ruhe: 0, seit: undefined, versuch: undefined, kasse: false, kasseWar: false, amPlatz: false, platz: undefined, warteplatz: null });
  k.pfad.length = 0; k.pfadZeit = 0;
}

/** Fertige Listen: Runde, Zahlrunde und Bote sind nur Schreibweisen für `liste`. */
const TUEREN = new Map(KARTEN.stadt.tueren.map((t) => [t.id, t])), tuerDaten = (id) => TUEREN.get(id);
const HAENDLER = ['kontakt', 'bootssteg'];
export function rundeAlsListe(s, stationen, sorte) {
  const schritte = [], versteck = { ort: 'versteck' };
  for (const id of stationen) {
    if (id === 'versteck') {
      schritte.push({ handlung: 'bringen', ziel: versteck, was: 'geld' }, { handlung: 'holen', ziel: versteck, was: 'ware' });
      if (stationen.some((x) => HAENDLER.includes(x))) schritte.push({ handlung: 'holen', ziel: versteck, was: 'geld' });
    } else if (HAENDLER.includes(id)) schritte.push({ handlung: 'kaufen', ziel: { ort: id }, was: 'ware', ...(sorte && { sorte }) });
    else if (id === 'klub' && s.klub.stufe) schritte.push({ handlung: 'holen', ziel: { ort: 'klub' }, was: 'geld' });
    else if (s.bewohner.wirte.lokale.has(id)) schritte.push({ handlung: 'holen', ziel: { ort: id }, was: 'geld' }, { handlung: 'bringen', ziel: { ort: id }, was: 'ware' });
    else if (s.bauten.has(id)) schritte.push({ handlung: 'holen', ziel: { platz: id }, was: 'ware' });
    else schritte.push({ handlung: 'holen', ziel: { figur: id }, was: 'geld' }, { handlung: 'bringen', ziel: { figur: id }, was: 'ware' });
  }
  return { typ: 'liste', art: 'runde', schritte, wiederholen: true, danach: 'zurueck' };
}

/** Welche Sorte ein Schritt braucht. Ohne Angabe die, die der Wirt am Ziel nimmt. */
const sorteFuer = (s, x) => x.sorte ?? (s.dreiWaren && s.bewohner?.wirte.lokale.has(x.ziel.ort) ? s.bewohner.wirte.wunsch(x.ziel.ort) : undefined);

/** Reicht, was jemand in der Tasche hat, für diesen einen Schritt? Nur sonst lohnt der Umweg über zu Hause. */
function reicht(s, f, st) {
  if (st.handlung === 'bringen' && (st.was ?? 'ware') === 'ware') return davon(f, sorteFuer(s, st)) >= (st.menge ?? 1) || !brauchtWare(s, f, true) || s.konto.lagerWare < 1;
  if (st.handlung === 'verkaufen' && st.ziel.figur) return davon(f, st.sorte) >= 1 || s.konto.lagerWare < 1;
  if (!['kaufen', 'bezahlen'].includes(st.handlung) && !(st.handlung === 'reden' && st.was === 'anheuern')) return true;
  const n = Math.max(1, Math.min(platzFuer(s, f), AUF_EINMAL)), will = st.handlung === 'kaufen' && st.ziel.ort !== 'waffen' && !st.menge ? s.einkaufspreis * Math.min(5, n) : brauchtGeld(s, { ...f, geld: 0, auftrag: { typ: 'liste', schritte: [st] } });
  return f.geld >= will || s.konto.lagerGeld < 1;
}
/** Steht der Spieler daneben, gibt er mit, was für den Auftrag fehlt. Liefert den Satz dazu. */
export function mitgeben(s, f) {
  const a = f.auftrag, st = a.schritte?.[a.i ?? 0];
  if (a.typ !== 'liste' || !a.ausKasse || !st) return '';
  const teile = [];
  if (beiMir(s, f)) {
    const ware = Math.min(brauchtWare(s, f), Math.floor(s.konto.ware), platzFuer(s, f, mischung(s.konto))), braucht = offene(f).some((x) => x.handlung === 'bringen' && (x.was ?? 'ware') === 'ware');
    if (braucht && ware >= 1 && !offene(f).some((x) => ['kaufen', 'holen'].includes(x.handlung))) { umladen(s.konto, f, ware, {}); teile.push(`${ware / 10 >= 1 ? `${String(ware / 10).replace('.', ',')} kg` : `${ware * 100} g`}`); }
    const geld = Math.min(brauchtGeld(s, f), Math.floor(s.konto.geld));
    if (geld >= 1) { s.konto.geld = rund(s.konto.geld - geld, 2); f.geld = rund(f.geld + geld, 2); teile.push(dollar(geld)); }
  }
  if (teile.length) return `${f.name} bekommt ${teile.join(' und ')} von dir und geht direkt los.`;
  return reicht(s, f, st) ? '' : `${f.name} holt erst zu Hause, was fehlt.`;
}

const offene = (f) => (f.auftrag.typ === 'liste' ? f.auftrag.schritte.slice(f.auftrag.i ?? 0) : []);
const offeneDealer = (s, f) => offene(f).filter((x) => x.handlung === 'bringen' && (x.was ?? 'ware') === 'ware' && istEigen(s.figuren.get(x.ziel.figur)));
/** `vorEinkauf`: nur was vor dem nächsten Einkauf oder Abholen gebraucht wird. */
function brauchtWare(s, f, vorEinkauf = false) {
  let n = 0;
  for (const x of offene(f)) if (vorEinkauf && ((x.handlung === 'kaufen' && x.ziel.ort !== 'waffen') || (x.handlung === 'holen' && x.was === 'ware'))) break; else if (x.handlung === 'bringen' && (x.was ?? 'ware') === 'ware') { const d = s.figuren.get(x.ziel.figur); n += x.menge ?? (istEigen(d) ? passen(d, traglast(d), x.sorte) : x.ziel.platz ? traglast(f) : s.bewohner?.wirte.bedarf(x.ziel.ort) ?? 0); } else if (x.handlung === 'verkaufen' && x.ziel.figur) n += 3;
  return Math.max(0, n - Math.floor(f.ware));
}
/** Was der Einkauf etwa kostet, mit etwas Luft: Der Preis steigt, je leerer das Lager des Händlers ist. */
function warenpreis(s, f, x) {
  const n = x.menge ?? Math.min(AUF_EINMAL, platzFuer(s, f)), id = s.markt.lieferantBei(x.ziel.ort, x.ziel.karte ?? 'stadt', x.sorte), q = id ? angebot(s, id, n, Infinity) : null;
  return q?.menge >= n ? q.summe * 1.04 : s.einkaufspreis * 1.04 * n;
}
/** Auf dem Amt steht der Preis fest, egal welcher Betrag auf der Liste steht. */
export const amtlich = (x) => ['polizei', 'kaserne', 'rathaus'].includes(x.ziel.ort);
function brauchtGeld(s, f) {
  let n = 0;
  for (const x of offene(f)) {
    if (x.handlung === 'kaufen') n += x.ziel.ort === 'waffen' ? (WAFFEN[x.was]?.preis ?? 0) * (x.menge ?? 1) : warenpreis(s, f, x);
    else if (x.handlung === 'bezahlen') { const p = s.preisFuer(x); n += !amtlich(x) && x.betrag !== undefined ? x.betrag : p + Math.min(300, p * 0.25); }   // unterwegs kann es teurer werden, der Rest kommt zurück
    else if (x.handlung === 'reden' && x.was === 'anheuern') n += 200;
    else if (x.handlung === 'reden') n += x.betrag && x.was === 'fragen' ? x.betrag : 0;
  }
  return Math.max(0, Math.ceil(n - f.geld));
}

/** Arbeitet eine Schrittliste ab. Meldungen kommen erst an, wenn die Person zurück ist. */
export function listeTick(s, f, dt) {
  const { k, auftrag: a } = f;
  if (k.ruhe > s.zeit) { f.animation = 'stehen'; return; }
  if (a.pauseBis > s.zeit) return abseits(s, f, dt);
  if (a.alle) a.start ??= s.zeit;
  versuchung(s, f);
  if (!s.figuren.has(f.id)) return;
  if (k.kasse) return zurKasse(s, f, dt);
  const st = a.schritte[a.i ?? 0];
  if (!st) return listenEnde(s, f, dt);
  const heimbringen = f.karte === 'stadt' && st.handlung === 'bringen' && st.ziel.ort === 'versteck' && (st.was ?? 'ware') === 'ware';
  if (heimbringen && davon(f, st.sorte) >= 1 && heimFrei(s, st.sorte ?? mischung(f)) < 1) { k.ausgewichen = true; return ausweichen(s, f, dt, st.sorte); }
  if (a.ausKasse && !k.kasseWar && !reicht(s, f, st)) { k.kasse = true; return; }
  const weiter = (text2) => {
    if (text2) (a.nachrichten ??= []).length < 6 && a.nachrichten.push(text2);
    a.i = (a.i ?? 0) + 1; k.seit = undefined; k.voll = false; k.warteplatz = null; k.ruhe = s.zeit + (text2 ? 0.8 : 1.2);
  };
  if (st.handlung === 'warten') {
    if (wartenTick(s, f, dt, st)) { a.geschafft = (a.geschafft ?? 0) + 1; weiter(''); }
    return;
  }
  const z = zielVon(s, f, st.ziel);
  k.seit ??= s.zeit;
  if (!z || (z.g && z.g !== s.ich && !lebt(z.g)) || (z.g && imWagen(z.g)) || s.zeit - k.seit > (z.punkt && z.punkt.karte !== f.karte ? 400 : 170)) return weiter(['runde', 'vorarbeiter', 'manager'].includes(a.art) ? '' : `${f.name} hat ${z?.name ?? 'das Ziel'} nicht angetroffen.`);
  if (z.punkt) {
    if (!nachKarte(s, f, dt, z.punkt.karte)) return;
    if (!hinkommen(s, f, dt, z.punkt, tempoVon(f), 48, st.mittel ?? a.mittel)) return;
    if (z.g?.art === 'passant') z.g.k.redetBis = Math.max(z.g.k.redetBis ?? 0, s.zeit + 3);
  }
  // Ist die Ware schon im Ausweichlager gelandet, ist der Schritt erledigt.
  const laenger = mehrereGaenge(f, a, st), vorher = davon(f, st.sorte), jetzt = laenger && st.menge ? { ...st, menge: Math.max(1, st.menge - (a.schon ?? 0)) } : st;
  const r = k.ausgewichen && heimbringen && vorher < 1 ? ja() : ausfuehren(s, f, jetzt);
  k.ausgewichen = false;
  // Passte zu Hause nicht alles, bleibt der Schritt stehen und der Rest kommt ins Lager.
  if (heimbringen && r.ok && !st.menge && davon(f, st.sorte) >= 1) return;
  // Stehende Aufträge (verkaufen, bewachen ...) haben die Liste ersetzt.
  if (f.auftrag !== a) return;
  // Mehr als 2 kg: so oft hin und her, bis alles geholt ist
  if (laenger) {
    a.schon = (a.schon ?? 0) + Math.max(0, davon(f, st.sorte) - vorher);
    const offen = r.ok && (st.menge ? st.menge - a.schon : quelleRest(s, f, st)) >= 1;
    if (offen) a.nochmal = a.i ?? 0;
    else { delete a.nochmal; if (!r.ok && a.schon) { delete a.schon; a.geschafft = (a.geschafft ?? 0) + 1; return weiter(''); } delete a.schon; }
  } else if (a.nochmal === (a.i ?? 0) - 1 && a.nochmal !== undefined) {
    if (r.ok && davon(f, a.schritte[a.nochmal].sorte) < 1) { zurueckZu(s, f, a); return; }
    delete a.nochmal; delete a.schon;       // beim Empfänger ist es voll
  }
  // War bei „alles holen“ nichts da, ist der Schritt trotzdem erledigt.
  if ((r.ok || st.alles) && a.nochmal !== (a.i ?? 0)) a.geschafft = (a.geschafft ?? 0) + 1;
  const still = ['runde', 'vorarbeiter', 'manager'].includes(a.art) || (st.alles && !r.ok);
  // Voller Laden auf einer Runde, die immer wieder läuft: keine Meldung wert
  const satt = a.wiederholen && !r.ok && st.handlung === 'bringen' && Boolean(quelleDerListe(a));
  weiter(still || satt ? '' : st.was === 'fragen' || !r.ok ? `${f.name}: ${r.text}` : '');
  if (still) k.ruhe = s.zeit + 0.7;
}

/** Holt dieser Schritt vielleicht mehr, als man tragen kann, und ist klar, wohin damit? Manager und Runden planen selbst. */
function mehrereGaenge(f, a, st) {
  if (a.art || f.art === 'dealer' || st.handlung !== 'holen' || st.was !== 'ware' || !(st.alles || st.menge > TRAGEN) || !(st.ziel.platz || st.ziel.ort === 'versteck')) return false;
  const danach = a.schritte[(a.i ?? 0) + 1];
  return danach ? danach.handlung === 'bringen' && (danach.was ?? 'ware') === 'ware' : a.danach === 'zurueck' && st.ziel.ort !== 'versteck';
}
const quelleRest = (s, f, st) => (st.ziel.platz ? s.logistik.vorrat?.(st.ziel.platz, st.sorte) ?? 0 : davon(lagerBei(s, f.karte)[0], st.sorte, lagerBei(s, f.karte)[1]));
function zurueckZu(s, f, a) { a.i = a.nochmal; delete a.nochmal; f.k.seit = undefined; f.k.voll = false; f.k.warteplatz = null; f.k.ruhe = s.zeit + 0.8; }

/** Das nächste eigene Lager (Gebäude oder Haus) mit Platz. */
function freiesLager(s, was) {
  const orte = [];
  for (const id of s.bauten.keys()) if (s.logistik.eigener?.(id) && s.logistik.frei(id) >= 2) orte.push([id, vorPlatz(id)]);
  for (const [id, h] of s.wohnen.eigene()) if (h.nutzung === 'versteck' && s.wohnen.passt(id, was) >= 1) orte.push([id, tuerDaten(id)]);
  return orte.sort((x, y) => abstand(x[1], s.heim) - abstand(y[1], s.heim))[0]?.[0] ?? null;
}

/** Zu Hause ist kein Platz: ins nächste eigene Lager damit, sonst zu Hause warten und Bescheid sagen. */
function ausweichen(s, f, dt, sorte) {
  const { k } = f, platz = freiesLager(s, sorte ?? mischung(f)), ziel = platz ? zielVon(s, f, { platz }) : null;
  k.seit = undefined;
  if (!hinkommen(s, f, dt, ziel?.punkt ?? heim(s), tempoVon(f), 48, f.auftrag.mittel)) return;
  if (ziel) { ausfuehren(s, f, { handlung: 'bringen', was: 'ware', sorte, ziel: { platz } }); k.voll = false; return; }
  f.animation = 'stehen';
  if (!k.voll) { k.voll = true; s.melden(`${f.name} wartet: Zu Hause und in deinen Lagern ist kein Platz.`, 'schlecht'); }
}

function zurKasse(s, f, dt) {
  const { k } = f;
  if (!nachKarte(s, f, dt, 'stadt')) return;
  if (!hinkommen(s, f, dt, heim(s), tempoVon(f), 48, f.auftrag.mittel)) return;
  const geld = Math.min(brauchtGeld(s, f), Math.floor(s.konto.lagerGeld)), sorte = offene(f).filter((x) => x.handlung === 'bringen').map((x) => sorteFuer(s, x)).find(Boolean), ware = Math.min(brauchtWare(s, f, true), Math.floor(davon(s.konto, sorte, 'lagerWare')), tragbar(s, f, s.konto, sorte, 'lagerWare'));
  s.konto.lagerGeld = rund(s.konto.lagerGeld - geld, 2); f.geld += geld;
  umladen(s.konto, f, ware, { sorte, feld: 'lagerWare' });
  k.kasse = false; k.kasseWar = true; k.ruhe = s.zeit + 1;
}

/** Die nächste Runde einer Liste, die immer wieder läuft. */
function vonVorn(s, f) {
  const { k, auftrag: a } = f;
  // „Alle X Stunden“ zählt von Start zu Start; dauert eine Runde länger, geht es gleich weiter.
  const pauseBis = a.alle ? Math.max(s.zeit, (a.start ?? s.zeit) + a.alle * STUNDE) : s.zeit + (a.pause ?? 0) * (a.verteilt ? 0.7 + 0.6 * s.zufall() : 1);
  delete a.start;
  Object.assign(a, { i: 0, geschafft: 0, nachrichten: [], pauseBis, ...(a.verteilt && { mittel: MITTEL[Math.floor(s.zufall() * MITTEL.length)] }) });
  k.kasseWar = false;
}
const HEIM_AB = 300;
/** Das Lager, aus dem eine Liste Ware für jemand anderen holt; null, wenn die Ware sowieso nach Hause soll. */
function quelleDerListe(a) {
  if (a.art) return null;
  const i = a.schritte.findLastIndex((x) => x.handlung === 'holen' && x.was === 'ware' && x.ziel.platz), bringt = (x) => x.handlung === 'bringen' && (x.was ?? 'ware') === 'ware';
  return i >= 0 && a.schritte.slice(i + 1).some(bringt) && !a.schritte.some((x) => bringt(x) && x.ziel.ort === 'versteck') ? a.schritte[i].ziel : null;
}

function listenEnde(s, f, dt) {
  const { k, auftrag: a } = f;
  if (a.art === 'vorarbeiter') { if (a.schritte.length) rundeFertig(s, f); planen(s, f); if (!a.schritte.length) k.ruhe = s.zeit + 4; return; }
  if (a.art === 'runde') { a.i = 0; for (const x of a.schritte) if (x.handlung === 'kaufen' && HAENDLER.includes(x.ziel.ort)) x.ziel = { ort: haendler(s, f) }; if (!a.schritte.length) k.ruhe = s.zeit + 4; rundeFertig(s, f); return; }
  // Was die Läden nicht brauchten, kommt dorthin zurück, wo es geholt wurde. Erst wenn dort kein Platz ist, nach Hause.
  const quelle = quelleDerListe(a);
  if (quelle && a.nochmal === undefined && f.ware >= 1 && !k.quelleVoll) {
    const z = zielVon(s, f, quelle);
    if (z?.punkt) {
      if (!nachKarte(s, f, dt, z.punkt.karte) || !hinkommen(s, f, dt, z.punkt, tempoVon(f), 48, a.mittel)) return;
      ausfuehren(s, f, { handlung: 'bringen', was: 'ware', ziel: quelle });
    }
    k.quelleVoll = true;
    return;
  }
  k.quelleVoll = false;
  // Immer wieder: ohne Umweg über zu Hause gleich die nächste Runde, solange er kaum Geld abzugeben hat
  if (quelle && a.wiederholen && !a.alle && a.nochmal === undefined && f.ware < 1 && f.geld < HEIM_AB && !f.kiste) {
    f.erfahrung += 3;
    rundeFertig(s, f);
    return vonVorn(s, f);
  }
  if (a.danach === 'zurueck') {
    if (!nachKarte(s, f, dt, 'stadt')) return;
    const traegt = f.art !== 'dealer';
    if (traegt && f.ware >= 1 && heimFrei(s, mischung(f)) < 1) return ausweichen(s, f, dt);
    if (!hinkommen(s, f, dt, heim(s), tempoVon(f), 48, a.mittel)) return;
    if (traegt) {
      const n = Math.min(Math.floor(f.ware), heimFrei(s, mischung(f)));
      a.heimWare = (a.heimWare ?? 0) + umladen(f, s.konto, n, { nachFeld: 'lagerWare' });
      if (f.ware >= 1) return;              // der Rest kommt gleich ins nächste Lager
      nehmen(f, f.ware);
    }
    if (a.nochmal !== undefined) return zurueckZu(s, f, a);
    const geld = Math.floor(f.geld), ware = a.heimWare ?? 0;
    a.heimWare = 0;
    s.konto.lagerGeld = rund(s.konto.lagerGeld + geld, 2); f.geld = rund(f.geld - geld, 2);
    for (const [w, n] of Object.entries(f.kiste ?? {})) s.waffen[w] += n;
    f.kiste = undefined;
    if (a.art !== 'manager') s.melden(`${f.name} ist zurück: ${a.geschafft ?? 0} von ${a.schritte.length} erledigt${geld ? `, ${dollar(geld)} abgeliefert` : ''}${ware ? `, ${ware >= 10 ? `${String(ware / 10).replace('.', ',')} kg` : `${ware * 100} g`} im Lager` : ''}.`, a.geschafft ? 'gut' : 'info');
  } else s.melden(`${f.name} ist fertig.`, 'info');
  for (const n of a.nachrichten ?? []) s.melden(n, 'info');
  f.erfahrung += 3;
  rundeFertig(s, f);
  if (a.wiederholen) return vonVorn(s, f);
  auftragSetzen(s, f, a.danach === 'folgen' ? { typ: 'folgen' } : a.danach === 'zurueck' && a.vorher ? a.vorher : { typ: 'warten' });
}

function rundeFertig(s, f) {
  if (f.art !== 'laeufer') return;
  s.zaehlen('runden');
  f.erfahrung += 3;
  f.werte.tempo = rund(Math.min(5, f.werte.tempo + 0.02), 3);
}

/** Viel Geld in der Tasche gegen wenig Treue. Der Besitzer merkt es erst, wenn niemand zurückkommt. */
function versuchung(s, f) {
  if (s.zeit < (f.k.versuchung ?? 0)) return;
  f.k.versuchung = s.zeit + 10;
  if (hat(f, 'treu') || f.geld < 250 * f.werte.loyalitaet * (hat(f, 'gierig') ? 0.5 : 1) || nah(f, s.ich, 500) || s.zufall() > 0.02 * (1.4 - f.stimmung / 100)) return;
  s.vermisst.push({ name: f.name, ab: s.zeit + 200 });
  entfernen(s, f);
}

/** Großhandel lohnt sich erst mit vollen Taschen und genug Bargeld. */
function haendler(s, f) {
  const n = platzFuer(s, f), geld = (s.konto.lagerGeld + f.geld) * 0.5, gross = s.markt.einkauf('gross', n), klein = s.markt.einkauf('hafen', n);
  if (!gross.moeglich || geld < gross.preis * 24) return 'kontakt';
  const bekommt = (x) => Math.min(x.moeglich, geld / x.preis);
  return bekommt(klein) < Math.min(n, 30) * 0.7 && bekommt(gross) > bekommt(klein) * 1.3 ? 'bootssteg' : bekommt(gross) >= 40 && gross.preis < klein.preis * 0.95 ? 'bootssteg' : 'kontakt';
}

/** Jemandem unauffällig hinterhergehen, in der eigenen Welt oder einer fremden Figur. */
export function verfolgenTick(s, f, dt) {
  const z = s.figur(f.auftrag.figur), { k } = f;
  if (!z || z.karte !== f.karte) {
    k.verlorenSeit ??= s.zeit;
    f.animation = 'stehen';
    if (s.zeit - k.verlorenSeit > 20) { k.verlorenSeit = undefined; auftragSetzen(s, f, { typ: 'warten' }); s.melden(`${f.name} hat die Spur verloren.`, 'info'); }
    return;
  }
  k.verlorenSeit = undefined;
  if (abstand(f, z) > 190) gehen(s, f, dt, z, Math.max(130, tempoVon(f)), 150); else { f.animation = 'stehen'; k.pfad.length = 0; }
}


/** Wer ein Viertel beobachtet, hört nach einer Weile, was die anderen verlangen. */
export function spaehen(s, f) {
  const { k, auftrag: a } = f;
  if (f.karte !== 'stadt' || viertelVon(f) !== a.spaeht) { k.spaehtAb = undefined; return; }
  if (s.zeit < (k.spaehtAb ??= s.zeit + 25)) return;
  k.spaehtAb = undefined;
  s.melden(`${f.name}: ${s.markt.beobachtet(a.spaeht)}`, 'info');
  delete a.spaeht;
}
