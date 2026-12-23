// Alle 3 Minuten ein Geschäft, 60 s Versteigerung. Folgt nur aus Zeit und Saat, deshalb sieht jeder im Raum dasselbe.
export const ABSTAND = 180000, DAUER = 60000;
const VIERTEL = { hafen: 'Hafen', altstadt: 'Altstadt', markt: 'Markt', villen: 'Villen', industrie: 'Industrie', strand: 'Strand', siedlung: 'Siedlung', zentrum: 'Zentrum' };

// Phase 0 (kleine Fische) bis 4 (Imperium). Ohne Angabe wechselt die Größe, damit für jeden etwas dabei ist.
const PHASEN = [0, 0, 1, 0, 1, 2, 1, 2, 3, 4];

const zahl = n => n.toLocaleString('de-DE');
const schoen = n => { const s = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.round(n / s) * s; };

function zufallAus(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Jede Vorlage liefert werte, richtwert (geschätzter Nutzen in $), Titel und Text
const VORLAGEN = {
  lieferung(z, p, nimm) {
    const ware = schoen([10, 35, 120, 400, 1500][p] * (0.8 + 0.5 * z()));
    return { werte: { ware }, richtwert: ware * 30, ...nimm([
      { titel: 'Kiste ohne Absender', text: `${zahl(ware)} Päckchen Schnee stehen am Kai. Der Besitzer ist verreist, sagt er. Lange.` },
      { titel: 'Räumungsverkauf', text: `Ein Lieferant muss heute noch aus der Stadt. ${zahl(ware)} Päckchen Schnee, alles auf einmal.` },
      { titel: 'Falsch verladen', text: `Auf dem Frachtbrief steht Kokosmehl. ${zahl(ware)} Päckchen Schnee suchen ein Zuhause.` },
    ]) };
  },
  exklusiv(z, p, nimm) {
    const ids = Object.keys(VIERTEL), viertel = ids[Math.floor(z() * ids.length)], sekunden = 180 + 60 * p, faktor = [1.3, 1.4, 1.5, 1.6, 1.8][p];
    const n = VIERTEL[viertel], mehr = Math.round(faktor * 100 - 100);
    return { werte: { viertel, sekunden, faktor }, richtwert: [250, 1200, 5000, 18000, 70000][p] * (0.8 + 0.5 * z()), ...nimm([
      { titel: `${n}: nur für dich`, text: `Wer hier zahlt, verkauft ${sekunden / 60} Minuten lang allein. Deine Leute nehmen dort ${mehr} % mehr ein.` },
      { titel: `Stillhalten im Viertel ${n}`, text: `Die Türsteher schauen ${sekunden / 60} Minuten nur in deine Richtung freundlich. Deine Leute nehmen dort ${mehr} % mehr ein.` },
    ]) };
  },
  waffen(z, p, nimm) {
    const waffe = ['messer', 'pistole', 'pistole', 'mp', 'mp'][p], anzahl = [2, 1, 4, 3, 8][p] + Math.floor(z() * 2);
    const wort = { messer: 'Messer', pistole: anzahl > 1 ? 'Pistolen' : 'Pistole', mp: 'Maschinenpistolen' }[waffe];
    const wert = { messer: 80, pistole: 500, mp: 2500 }[waffe];
    return { werte: { waffe, anzahl }, richtwert: wert * anzahl, ...nimm([
      { titel: 'Kiste vom Kasernenhof', text: `${anzahl} ${wort}, im Inventar als Gartengeräte geführt.` },
      { titel: 'Nachlass eines Sammlers', text: `${anzahl} ${wort}. Der Sammler hatte zuletzt wenige Freunde.` },
    ]) };
  },
  schutz(z, p, nimm) {
    const ziel = ['polizei', 'polizei', 'polizei', 'politik', 'militaer'][p], sekunden = [180, 240, 360, 420, 600][p];
    const wer = { polizei: 'Ein Inspektor', politik: 'Eine Stadträtin', militaer: 'Ein Oberst' }[ziel];
    return { werte: { ziel, sekunden }, richtwert: [200, 900, 4000, 15000, 60000][p] * (0.8 + 0.5 * z()), ...nimm([
      { titel: 'Freund und Wegseher', text: `${wer} hat ${sekunden / 60} Minuten lang sehr schlechte Augen.` },
      { titel: 'Spende für einen guten Zweck', text: `${wer} sammelt für ein neues Bootshaus und vergisst dafür ${sekunden / 60} Minuten deinen Namen.` },
    ]) };
  },
  leute(z, p, nimm) {
    const als = z() < 0.5 ? 'dealer' : 'kaempfer', stufe = Math.round(Math.min(5, 2 + p * 0.7 + z() * 0.6) * 10) / 10;
    const wort = als === 'dealer' ? 'Verkaufstalent' : 'Kämpfernatur', sterne = zahl(stufe);
    return { werte: { als, stufe }, richtwert: [200, 800, 3000, 10000, 30000][p] * (0.8 + 0.5 * z()), ...nimm([
      { titel: `${wort} sucht Anschluss`, text: `Vertrag ausgelaufen, Ruf bestens, Werte um ${sterne} Sterne. Kommt sofort zu dir.` },
      { titel: 'Abwerbung', text: `Jemand von der Konkurrenz ist unzufrieden: ${wort}, etwa ${sterne} Sterne.` },
    ]) };
  },
  koffer(z, p, nimm) {
    const mitte = [300, 1300, 6000, 22000, 90000][p] * (0.8 + 0.4 * z()), von = schoen(mitte * 0.3), bis = schoen(mitte * 1.7);
    return { werte: { von, bis, geld: Math.round(von + (bis - von) * z()) }, richtwert: mitte, ...nimm([
      { titel: 'Verschlossener Koffer', text: `Fundbüro, Fach 17. Darin liegen zwischen ${zahl(von)} und ${zahl(bis)} $. Geschüttelt wird nicht.` },
      { titel: 'Schließfach 204', text: `Der Schlüssel ist zu haben, der Mieter nicht mehr. Inhalt: ${zahl(von)} bis ${zahl(bis)} $.` },
    ]) };
  },
  grundstueck(z, p, nimm) {
    const rabatt = [0.2, 0.25, 0.3, 0.4, 0.5][p];
    return { werte: { rabatt }, richtwert: [300, 1500, 6000, 20000, 70000][p] * (0.8 + 0.5 * z()), ...nimm([
      { titel: 'Baugrund mit Meerblick', text: `Der Meerblick kommt und geht mit der Flut. Dein nächster Bau kostet ${rabatt * 100} % weniger.` },
      { titel: 'Erbstreit beendet', text: `Drei Geschwister, ein Grundstück, keine Geduld mehr. Dein nächster Bau kostet ${rabatt * 100} % weniger.` },
    ]) };
  },
};
const ARTEN = ['lieferung', 'lieferung', 'lieferung', 'exklusiv', 'exklusiv', 'waffen', 'waffen', 'schutz', 'schutz', 'leute', 'koffer', 'grundstueck'];

export function geschaeftImFenster(nr, saat, phase = null) {
  const z = zufallAus(`${saat ?? ''}|geschaeft|${nr}`);
  const beginnt = nr * ABSTAND + Math.floor(10000 + z() * (ABSTAND - DAUER - 20000));
  const zufallsphase = PHASEN[Math.floor(z() * PHASEN.length)];
  const p = phase === null ? zufallsphase : Math.min(4, Math.max(0, Math.floor(phase)));
  const art = ARTEN[Math.floor(z() * ARTEN.length)];
  const nimm = liste => liste[Math.floor(z() * liste.length)];
  const v = VORLAGEN[art](z, p, nimm);
  return { id: `g${nr}-${p}`, titel: v.titel, text: v.text, art, phase: p, werte: v.werte, richtwert: schoen(v.richtwert),
    mindestgebot: Math.max(20, schoen(v.richtwert * (0.25 + 0.2 * z()))), beginnt, endet: beginnt + DAUER };
}

// phase ist freiwillig und nur fürs Spiel allein gedacht: Mit anderen im Raum müssen alle dasselbe übergeben.
export function aktuellesGeschaeft(zeitMs, saat, phase = null) {
  const g = geschaeftImFenster(Math.floor(zeitMs / ABSTAND), saat, phase);
  return zeitMs >= g.beginnt && zeitMs < g.endet ? g : null;
}
