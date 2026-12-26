// Gebäude, sauberes Geld, Waschen, Ansehen.
import { geldPruefen, heimOffen } from './geldlager.js';
import { KARTEN } from '../stadt/welt.js';
import { BAUTEN, EILVERLUST, HEISS_AB, KLUB, LAGE, PLATZ_FLUG, STUFE_PREIS, STUFE_WIRKUNG, WASCHVERLUST, abstand, dollar, ganz, klemme, lebt, rund, zahl, zeitspanne } from './werte.js';
import { heimDazu } from '../handel/hallen.js';
import { viertelDaten, vorPlatz } from './figuren.js';

const ja = (text = '', mehr) => ({ ok: true, text, ...mehr });
const nein = (text, mehr) => ({ ok: false, text, ...mehr });
const PLAETZE = new Map(KARTEN.stadt.bauplaetze.map((p) => [p.id, p]));
export const platzDaten = (id) => PLAETZE.get(id);
const lage = (id) => LAGE[viertelDaten(PLAETZE.get(id)?.viertel)?.wohlstand] ?? 1;

export const fertig = (b) => b && b.fertigIn <= 0;
export const eigeneBauten = (s) => [...s.bauten].filter(([, b]) => b.besitzer === 'ich');
export const bauname = (s, id) => { const b = s.bauten.get(id); return b ? `${BAUTEN[b.art].name} ${viertelDaten(PLAETZE.get(id).viertel)?.name ?? ''}`.trim() : 'Bauplatz'; };

export function bauwert(s, id) {
  const b = s.bauten.get(id);
  if (!b) return 0;
  let n = 0;
  for (let i = 0; i < b.stufe; i++) n += STUFE_PREIS[i];
  return Math.round(BAUTEN[b.art].preis * lage(id) * n * (1 - 0.4 * b.schaden));
}
const preisFuer = (s, art, id, stufe) => Math.round((BAUTEN[art].preis * lage(id) * STUFE_PREIS[stufe - 1] * s.bonus('bau')) / 10) * 10;
const zuTeuer = (s, preis) => (s.konto.bank < preis ? nein(`Kostet ${dollar(preis)} von der Bank.`, { preis, zahlart: 'bank' }) : null);

export function bauen(s, d, test) {
  const p = PLAETZE.get(d.platz), a = typeof d.art === 'string' && Object.hasOwn(BAUTEN, d.art) && (d.art !== 'labor' || s.dreiWaren) ? BAUTEN[d.art] : null;
  if (!p || !a) return nein('Das kann man hier nicht bauen.');
  if ((d.art === 'landebahn') !== (d.platz === PLATZ_FLUG)) return nein(d.platz === PLATZ_FLUG ? 'Hier passt nur eine Landebahn hin.' : 'Eine Landebahn braucht das große Feld im Umland.');
  if (s.bauten.has(d.platz)) return nein('Hier steht schon etwas.');
  const besitzer = s.gebiete.get(p.viertel)?.besitzer;
  // In fremden Vierteln hält jemand die Hand auf.
  const preis = Math.round((preisFuer(s, d.art, d.platz, 1) * (besitzer && besitzer !== 'ich' && !s.imKlan(s.spielerMitNamen(besitzer)) ? 1.3 : 1) * (1 - s.baurabatt)) / 10) * 10;
  const zu = zuTeuer(s, preis);
  if (zu) return zu;
  if (test) return ja('', { preis, zahlart: 'bank' });
  s.zahlen(preis, 'bank');
  s.baurabatt = 0;
  s.bauten.set(d.platz, { art: d.art, stufe: 1, besitzer: 'ich', schaden: 0, fertigIn: a.tage * s.tagDauer });
  s.geaendert.add(`bau:${d.platz}`);
  return ja(`Baubeginn: ${a.name}. Fertig in ${zeitspanne(a.tage * s.tagDauer, s.tagDauer)}.`);
}

const meins = (s, id) => { const b = typeof id === 'string' ? s.bauten.get(id) : null; return b?.besitzer === 'ich' ? b : null; };

export function ausbauen(s, d, test) {
  const b = meins(s, d.platz);
  if (!b) return nein('Das gehört dir nicht.');
  if (b.fertigIn > 0) return nein('Hier wird noch gebaut.');
  if (b.umbau > 0) return nein(`Hier wird schon umgebaut, noch ${zeitspanne(b.umbau, s.tagDauer).replace('Tagen', 'Tage')}.`);
  if (b.stufe >= 3) return nein('Mehr geht nicht.');
  if (b.schaden > 0.01) return nein('Erst reparieren.');
  const preis = preisFuer(s, b.art, d.platz, b.stufe + 1), zu = zuTeuer(s, preis);
  if (zu) return zu;
  if (test) return ja('', { preis, zahlart: 'bank' });
  s.zahlen(preis, 'bank');
  // Während des Umbaus läuft das Haus auf der alten Stufe weiter.
  b.umbau = (BAUTEN[b.art].tage * s.tagDauer) / 2;
  s.geaendert.add(`bau:${d.platz}`);
  return ja(`Umbau auf Stufe ${b.stufe + 1}: fertig in ${zeitspanne(b.umbau, s.tagDauer)}. Bis dahin läuft alles weiter.`);
}

export function reparieren(s, d, test) {
  const b = meins(s, d.platz);
  if (!b || b.schaden < 0.01) return nein('Hier ist nichts kaputt.');
  const preis = Math.max(20, Math.round(preisFuer(s, b.art, d.platz, 1) * 0.4 * b.schaden)), zu = zuTeuer(s, preis);
  if (zu) return zu;
  if (test) return ja('', { preis, zahlart: 'bank' });
  s.zahlen(preis, 'bank');
  b.schaden = 0;
  s.geaendert.add(`bau:${d.platz}`);
  return ja('Repariert.');
}

export function verkaufen(s, d, test) {
  const b = meins(s, d.platz);
  if (!b) return nein('Das gehört dir nicht.');
  const erloes = Math.round(bauwert(s, d.platz) * 0.6);
  if (test) return ja('', { betrag: erloes });
  bauWeg(s, d.platz);
  s.gutschreiben(erloes, 'bank');
  return ja(`Verkauft für ${dollar(erloes)}.`);
}
export function bauWeg(s, id) { s.bauten.delete(id); s.geaendert.add(`bau:${id}`); }

/** Wie viel die eigenen Geschäfte pro Tag unauffällig waschen. */
export function waschgrenze(s) {
  let n = s.klub.stufe ? KLUB[s.klub.stufe - 1].waesche : 0;
  for (const [id, b] of eigeneBauten(s)) if (fertig(b) && b.schaden < 0.25) n += BAUTEN[b.art].waesche * lage(id) * STUFE_WIRKUNG[b.stufe - 1];
  // Belieferte Wirte buchen ein wenig über ihre Kasse, ehe man etwas Eigenes hat.
  if (s.schichten >= 3) n += 100;   // im Laden kennt man dich, ein paar Scheine mehr in der Kasse fallen nicht auf
  n += 80 * Math.min(3, [...(s.bewohner?.wirte?.lokale.values() ?? [])].filter((l) => l.vertrag).length);
  return Math.round(n);
}

/** `eilig` geht über die Tagesgrenze hinaus, kostet mehr und fällt auf. */
export function waschen(s, d, test) {
  const eilig = d.eilig === true, bar = Math.floor(s.konto.geld + s.konto.lagerGeld), rest = Math.max(0, waschgrenze(s) - s.gewaschenHeute);
  if (!eilig && rest < 1) return nein(waschgrenze(s) ? 'Für heute ist die Grenze erreicht.' : 'Dafür brauchst du einen Laden, ein Hotel, den Klub, einen Wirt als festen Kunden oder drei Schichten im Laden.');
  const betrag = Math.min(ganz(d.betrag, 0, 1e9, 0), bar, eilig ? Math.max(5000, waschgrenze(s)) : rest);
  if (betrag < 1) return nein('Dafür fehlt Bargeld.');
  if (test) return ja('', { betrag });
  const taschen = Math.min(s.konto.lagerGeld, betrag);
  s.konto.lagerGeld = rund(s.konto.lagerGeld - taschen, 2);
  s.konto.geld = Math.max(0, rund(s.konto.geld - (betrag - taschen), 2));
  gewaschen(s, betrag, eilig ? EILVERLUST : WASCHVERLUST);
  if (eilig) {
    s.fahndungPlus(3 + Math.min(12, betrag / 2500), 'Geldwäsche');
    if (s.zufall() < 0.12 + Math.min(0.3, betrag / 60000)) s.steuerpruefung();
  }
  return ja(`${dollar(betrag)} gewaschen, ${dollar(betrag * (1 - (eilig ? EILVERLUST : WASCHVERLUST)))} sind auf der Bank.`);
}
function gewaschen(s, betrag, verlust) {
  s.konto.bank = rund(s.konto.bank + betrag * (1 - verlust), 2);
  s.gewaschenHeute += betrag;
  s.buch.buchen('waesche', -betrag * verlust);
  s.zaehlen('gewaschen', betrag);
}

/** Labor in der Stadt: verbraucht Nachschub und legt LSD ins eigene Lager, sonst nach Hause. Mit Arbeitern geht es schneller. */
const LABOR_TAG = 24, JE_ZUTAT = 8;
function laborSekunde(s, id, b, wirkung) {
  const { konto } = s, leute = s.listen.eigene.filter((f) => f.art === 'arbeiter' && lebt(f) && f.auftrag.platz === id && f.karte === 'stadt' && abstand(f, vorPlatz(id)) < 200).length;
  if (!(b.vorrat > 0)) { if (!(konto.zutat >= 1)) return; konto.zutat--; b.vorrat = JE_ZUTAT; }
  const n = Math.min(b.vorrat, ((LABOR_TAG * wirkung) / s.tagDauer) * (1 + 0.5 * Math.min(3, leute)));
  b.vorrat = rund(b.vorrat - n, 4); b.fertig = rund((b.fertig ?? 0) + n, 4);
  const ganze = Math.floor(b.fertig + 1e-6);
  if (ganze < 1) return;
  b.fertig = rund(Math.max(0, b.fertig - ganze), 4);
  const rein = Math.min(ganze, zahl(s.logistik.einlagern?.(id, ganze, 'lsd'), 0, ganze, 0));
  if (rein < ganze) heimDazu(s, { lsd: ganze - rein });
  s.hitzePlus(PLAETZE.get(id).viertel, 0.05 * ganze);
}

/** Einmal pro Sekunde: bauen, Einnahmen, automatisch waschen, Ansehen, auffälliges Bargeld. */
export function bautenSekunde(s) {
  const { konto } = s;
  let ansehen = 10, einnahme = 0;
  for (const [id, b] of s.bauten) {
    if (b.fertigIn > 0) {
      b.fertigIn = Math.max(0, b.fertigIn - 1);
      if (!b.fertigIn && b.besitzer === 'ich') { s.melden(`Fertig: ${bauname(s, id)}.`, 'gut'); s.geaendert.add(`bau:${id}`); }
      continue;
    }
    if (b.besitzer !== 'ich') continue;
    if (b.umbau > 0 && (b.umbau = Math.max(0, b.umbau - 1)) === 0) {
      delete b.umbau;
      b.stufe = Math.min(3, b.stufe + 1);
      s.melden(`Fertig umgebaut: ${bauname(s, id)}, jetzt Stufe ${b.stufe}.`, 'gut'); s.geaendert.add(`bau:${id}`);
    }
    const a = BAUTEN[b.art], wirkung = STUFE_WIRKUNG[b.stufe - 1];
    if (b.schaden >= 0.25) continue;
    if (b.art === 'labor') laborSekunde(s, id, b, wirkung);
    ansehen += a.ansehen * wirkung;
    const h = s.hitze.get(PLAETZE.get(id).viertel) ?? 0;
    einnahme += (a.einnahme * lage(id) * wirkung * (1 - h / 400)) / s.tagDauer;
  }
  if (einnahme) { s.buch.buchen('gebaeude', einnahme); konto.bank = rund(konto.bank + einnahme, 4); s.sauber(einnahme); }
  // Nur auf Wunsch (kasse.waschen): Was über kasse.bleibt liegt, geht durch die Läden auf die Bank.
  const rate = !s.kasse.waschen ? 0 : Math.min(konto.lagerGeld - s.kasse.bleibt, waschgrenze(s) / (s.tagDauer * 0.85), Math.max(0, waschgrenze(s) - s.gewaschenHeute));
  if (rate > 0) { konto.lagerGeld = Math.max(0, rund(konto.lagerGeld - rate, 4)); gewaschen(s, rate, WASCHVERLUST); }
  geldPruefen(s);
  konto.ansehen = klemme(konto.ansehen + klemme(ansehen - konto.ansehen, -0.012, 0.03), 0, 100);
  // Was zu Hause ins Versteck passt, sieht niemand. Nur was offen liegt oder in der Tasche steckt, fällt auf.
  const heiss = konto.geld + heimOffen(s) - HEISS_AB;
  if (heiss > 0) {
    // Wächst nur mit der Größenordnung, sonst wäre Reichtum allein schon das Ende.
    s.fahndungPlus(0.012 * Math.log10(1 + heiss / 1000), 'Bargeld');
    if (heiss > 15000 && s.zufall() < 0.00025 * Math.log10(heiss / 1500)) s.steuerpruefung();
  }
}

export function moeglichBau(s, id, dazu) {
  const b = s.bauten.get(id);
  if (!b) {
    for (const [art, a] of Object.entries(BAUTEN)) if ((art === 'landebahn') === (id === PLATZ_FLUG) && (art !== 'labor' || s.dreiWaren)) dazu('bauen', { platz: id, art }, `${a.name} bauen`);
    return;
  }
  if (b.besitzer !== 'ich') return;
  if (b.schaden >= 0.01) dazu('reparieren', { platz: id }, `Reparieren (${Math.round(b.schaden * 100)} % beschädigt)`);
  if (b.stufe < 3) dazu('ausbauen', { platz: id }, `Ausbauen auf Stufe ${b.stufe + 1}`);
  const ware = Math.floor(s.logistik.bestand?.get(id) ?? 0);
  dazu('verkaufen', { platz: id }, `Verkaufen für ${dollar(bauwert(s, id) * 0.6)}${ware ? ` (${ware} Pakete darin sind dann weg)` : ''}`);
}
