// Kurse aus Zeit und Saat, ohne Verlauf im Speicher.
// Der Log-Kurs ist eine Brownsche Bewegung W(θ), per Mittelpunktverschiebung an jeder Stelle direkt berechenbar.
// θ(t) ist eine verbogene Uhr: Bei einer Nachricht springt sie vor (Kurssprung), danach läuft sie schneller (Nachbeben).
// Weil nur die Uhr verbogen wird, verrät der bisherige Verlauf nichts über die Richtung.
// Nachrichten erscheinen erst nach dem Sprung und werden aus der echten Bewegung abgeleitet.
//
// Damit Halten im Mittel nichts bringt, sinkt der Log-Kurs um die halbe Varianz. Und damit "billig kaufen und warten"
// nichts bringt, gibt es keinen Normalkurs, zu dem er zurückkehrt. Damit er trotzdem nicht davonläuft, werden Aktien
// alle 3 Tage zusammengelegt oder geteilt: Der Kurs beginnt wieder beim Grundkurs, die Stückzahl ändert sich im
// Gegenzug, der Wert bleibt gleich. Pflicht für jeden, der Positionen hält (regeln-geld.js):
//   vor jedem Bewerten, Kaufen und Verkaufen   nachfuehren(position, id, jetztMs, saat)
//   einmal je Spieltag                         hebelgebuehr(position, 1) vom Wert der Position abziehen
// Wer eine Firma als Ganzes bewertet (bank.js), nimmt grundkurs(id), denn kurs() springt bei der Teilung.

export const AKTIEN = [
  { id: 'reederei', kuerzel: 'CDM', name: 'Reederei Castell del Mar', branche: 'Reederei', risiko: 1 },
  { id: 'brauerei', kuerzel: 'SOL', name: 'Brauerei Sol y Sal', branche: 'Brauerei', risiko: 2 },
  { id: 'spedition', kuerzel: 'TRB', name: 'Spedition Tres Burros', branche: 'Spedition', risiko: 3 },
  { id: 'baufirma', kuerzel: 'KAL', name: 'Kaliche Bau', branche: 'Baufirma', risiko: 3 },
  { id: 'fluglinie', kuerzel: 'AQL', name: 'Aquila Fluglinie', branche: 'Fluglinie', risiko: 4 },
  { id: 'zeitung', kuerzel: 'ECO', name: 'El Eco de Blanco', branche: 'Zeitung', risiko: 5 },
];

// schwankung = Standardabweichung je Wurzel-Stunde, sprung = Anteil der Unruhe, der in Nachrichten steckt
const EIGENART = {
  reederei: { grund: 84, schwankung: 0.014, sprung: 0.35, haeufig: 0.45, spanne: 0.001 },
  brauerei: { grund: 41, schwankung: 0.026, sprung: 0.4, haeufig: 0.5, spanne: 0.0015 },
  spedition: { grund: 126, schwankung: 0.045, sprung: 0.5, haeufig: 0.55, spanne: 0.002 },
  baufirma: { grund: 58, schwankung: 0.065, sprung: 0.65, haeufig: 0.7, spanne: 0.0025 },
  fluglinie: { grund: 23, schwankung: 0.085, sprung: 0.6, haeufig: 0.65, spanne: 0.004 },
  zeitung: { grund: 3.2, schwankung: 0.13, sprung: 0.7, haeufig: 0.75, spanne: 0.01 },
};

export const TAKT = 1000;                 // ein Kurs je Sekunde
const FENSTER = 1800;                     // Sekunden, höchstens eine Nachricht je Firma und Fenster
const SPRUNGDAUER = 6;
const EBENEN = 20, SPITZE = 144 * FENSTER, BLATT = SPITZE / 2 ** EBENEN;  // 3 Tage bis 0,25 s

function mische(h) {
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}
const streu = (s, a, b) => mische(mische(mische(s ^ Math.imul(a, 0x9e3779b1)) + (b | 0)) ^ Math.floor(b / 4294967296));
const anteil = (s, a, b) => (streu(s, a, b) + 0.5) / 4294967296;
const glocke = (s, a, b) => Math.sqrt(-2 * Math.log(anteil(s, a, b))) * Math.cos(2 * Math.PI * anteil(s, a + 101, b));

function textStreu(t) {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return mische(h);
}

const reihen = new Map();
function reihe(id, saat) {
  const name = `${id}|${saat ?? ''}`;
  let r = reihen.get(name);
  if (r) return r;
  if (!Object.hasOwn(EIGENART, id)) throw new Error(`Unbekannte Aktie: ${id}`);
  if (reihen.size > 200) reihen.clear();
  const s = textStreu(name);
  r = { s, art: EIGENART[id], versatz: 900 * Math.floor(anteil(s, 900, 0) * SPITZE / 900), fensterNr: NaN, fenster: null, kerzen: new Map(),
    index: new Float64Array(EBENEN + 1).fill(NaN), links: new Float64Array(EBENEN + 1), rechts: new Float64Array(EBENEN + 1) };
  reihen.set(name, r);
  return r;
}

const endstand = (r, i) => Math.sqrt(SPITZE) * glocke(r.s, 0, i);

// Brownsche Bewegung mit Varianz 1 je Sekunde, beginnt in jedem Abschnitt bei 0. Der zuletzt gegangene Pfad im Baum bleibt gemerkt.
function bewegung(r, theta) {
  const blatt = Math.floor(theta / BLATT);
  let i = Math.floor(blatt / 2 ** EBENEN);
  if (r.index[0] !== i) {
    r.index.fill(NaN);
    r.index[0] = i; r.links[0] = 0; r.rechts[0] = endstand(r, i);
  }
  for (let e = 1; e <= EBENEN; e++) {
    i = Math.floor(blatt / 2 ** (EBENEN - e));
    if (r.index[e] === i) continue;
    const a = r.links[e - 1], b = r.rechts[e - 1];
    const mitte = (a + b) / 2 + Math.sqrt(SPITZE / 2 ** (e - 1)) / 2 * glocke(r.s, e, Math.floor(i / 2));
    r.index[e] = i;
    if (i % 2) { r.links[e] = mitte; r.rechts[e] = b; } else { r.links[e] = a; r.rechts[e] = mitte; }
    if (e < EBENEN) r.index[e + 1] = NaN;
  }
  return r.links[EBENEN];
}

function fenster(r, nr) {
  if (r.fensterNr === nr) return r.fenster;
  const { sprung, haeufig } = r.art;
  const ereignis = anteil(r.s, 901, nr) < haeufig;
  r.fensterNr = nr;
  r.fenster = {
    ereignis,
    beginn: 120 + anteil(r.s, 902, nr) * (FENSTER - 600),
    masse: ereignis ? sprung * (0.55 + 0.6 * anteil(r.s, 903, nr)) : 0,
    beben: ereignis ? 0.55 : 0.35,
    dauer: 60 + 240 * anteil(r.s, 904, nr),
  };
  return r.fenster;
}

function uhr(r, sekunde) {
  const t = sekunde + r.versatz, nr = Math.floor(t / FENSTER), u = t - nr * FENSTER, f = fenster(r, nr);
  const sprung = Math.min(1, Math.max(0, (u - f.beginn) / SPRUNGDAUER));
  const v = Math.max(0, u - f.beginn);
  const beben = (1 - Math.exp(-v / f.dauer)) / (1 - Math.exp(-(FENSTER - f.beginn) / f.dauer));
  return FENSTER * (nr + f.masse * sprung + (1 - f.masse) * ((1 - f.beben) * u / FENSTER + f.beben * beben));
}

function kursInSekunde(r, sekunde) {
  const theta = uhr(r, sekunde), v = r.art.schwankung / 60, imAbschnitt = theta - SPITZE * Math.floor(theta / SPITZE);
  return r.art.grund * Math.exp(v * bewegung(r, theta) - v * v / 2 * imAbschnitt);
}

export function kurs(id, zeitMs, saat) {
  return kursInSekunde(reihe(id, saat), Math.floor(zeitMs / TAKT));
}

const abschnitt = (r, zeitMs) => Math.floor((Math.floor(zeitMs / TAKT) + r.versatz) / SPITZE);

// Um so viel sind Kurse von vonMs mal zu nehmen, damit sie zu Aktien von bisMs passen. 1 = keine Teilung dazwischen
export function teilung(id, vonMs, bisMs, saat) {
  const r = reihe(id, saat), v = r.art.schwankung / 60, bis = abschnitt(r, bisMs);
  let summe = 0;
  for (let i = abschnitt(r, vonMs); i < bis; i++) summe += v * endstand(r, i) - v * v / 2 * SPITZE;
  return Math.exp(-summe);
}

// Passt stueck und einstand an alle Teilungen seit dem letzten Aufruf an. Merkt sich die Zeit in position.stand.
export function nachfuehren(position, id, jetztMs, saat) {
  const f = teilung(id, position.stand ?? jetztMs, jetztMs, saat);
  position.stueck /= f; position.einstand *= f; position.stand = jetztMs;
  return position;
}

export const grundkurs = id => EIGENART[id].grund;

// Kosten in $ für das geliehene Geld einer Hebelposition { stueck, einstand, hebel } über tage Spieltage
export const HEBELZINS = 0.001;
export function hebelgebuehr(position, tage = 1) {
  return position.stueck * position.einstand * (1 - 1 / (position.hebel ?? 1)) * HEBELZINS * tage;
}

// Gebühr je Kauf und je Verkauf: Käufer zahlen kurs * (1 + spanne), Verkäufer bekommen kurs * (1 - spanne)
export function spanne(id) { return EIGENART[id].spanne; }

function kerzeNr(r, k, breite, jetzt) {
  const name = `${breite}:${k}`;
  let kerze = r.kerzen.get(name);
  if (kerze) return kerze;
  const von = k * breite, bis = Math.min(jetzt, von + breite - 1);
  const auf = kursInSekunde(r, von);
  let hoch = auf, tief = auf, zu = auf, weg = 0;
  for (let s = von + 1; s <= bis; s++) {
    const p = kursInSekunde(r, s);
    weg += Math.abs(p - zu); zu = p;
    if (p > hoch) hoch = p; else if (p < tief) tief = p;
  }
  const umsatz = Math.round((bis - von + 1) * 40 * (0.6 + 0.8 * anteil(r.s, 905, k)) + weg / auf / r.art.schwankung * 9000);
  kerze = { zeit: von * TAKT, auf, hoch, tief, zu, umsatz };
  if (bis === von + breite - 1) {
    if (r.kerzen.size > 3000) r.kerzen.clear();
    r.kerzen.set(name, kerze);
  }
  return kerze;
}
const kerzenbreite = intervallMs => Math.max(1, Math.round(intervallMs / TAKT));

// Kerzen vor einer Zusammenlegung werden auf heutige Aktien umgerechnet, sonst hätte der Chart eine Stufe
export function kerzen(id, bisMs, anzahl, intervallMs, saat) {
  const r = reihe(id, saat), jetzt = Math.floor(bisMs / TAKT), breite = kerzenbreite(intervallMs), letzte = Math.floor(jetzt / breite);
  return Array.from({ length: anzahl }, (_, i) => {
    const k = kerzeNr(r, letzte - anzahl + 1 + i, breite, jetzt), f = teilung(id, k.zeit, bisMs, saat);
    return { ...k, auf: k.auf * f, hoch: k.hoch * f, tief: k.tief * f, zu: k.zu * f };
  });
}

// Rechnet geschlossene Kerzen von neu nach alt aus, höchstens fristMs lang. Gibt zurück, wie viele der jüngsten bereitliegen.
export function kerzenVorrat(id, bisMs, anzahl, intervallMs, saat, fristMs = 4) {
  const r = reihe(id, saat), jetzt = Math.floor(bisMs / TAKT), breite = kerzenbreite(intervallMs), letzte = Math.floor(jetzt / breite), t0 = performance.now();
  let n = 1, neu = 0;
  for (; n < anzahl; n++) {
    if (r.kerzen.has(`${breite}:${letzte - n}`)) continue;
    if (neu++ && performance.now() - t0 > fristMs) break;
    kerzeNr(r, letzte - n, breite, jetzt);
  }
  return n;
}

const TEXTE = {
  reederei: {
    hoch: ['Castell del Mar sichert sich Hafenvertrag bis 1999', 'Reederei Castell del Mar meldet volle Frachträume', 'Castell del Mar findet vermissten Frachter. Er lag im Nachbarhafen'],
    runter: ['Frachter der Castell del Mar läuft auf Sandbank', 'Hafenarbeiter streiken, Castell del Mar steht still', 'Zoll öffnet 40 Container der Castell del Mar. In 39 war wirklich Kaffee'],
    vor: ['Castell del Mar lädt kurzfristig zur Pressekonferenz'],
  },
  brauerei: {
    hoch: ['Hitzewelle: Sol y Sal kommt mit dem Brauen nicht nach', 'Sol y Sal wird Hauptsponsor der Regatta', 'Neue Limonade von Sol y Sal schlägt ein'],
    runter: ['Sol y Sal ruft 80.000 Flaschen zurück', 'Regenwoche: Strandbars bestellen bei Sol y Sal ab', 'Braumeister verlässt Sol y Sal und nimmt die Hefe mit'],
    vor: ['Sol y Sal legt heute Zahlen vor'],
  },
  spedition: {
    hoch: ['Tres Burros liefert jetzt über Nacht, sogar pünktlich', 'Großmarkt unterschreibt bei Tres Burros', 'Tres Burros kauft zwölf neue Laster, alle mit Bremsen'],
    runter: ['Tres Burros sucht 14 Laster. Die Fahrer auch', 'Spritpreis steigt, Tres Burros bleibt stehen', 'Brücke gesperrt, Tres Burros fährt Umwege'],
    vor: ['Tres Burros legt heute Zahlen vor'],
  },
  baufirma: {
    hoch: ['Kaliche Bau baut das neue Stadion', 'Rathaus vergibt Uferstraße an Kaliche Bau', 'Kaliche Bau wird erstmals vor Termin fertig'],
    runter: ['Neubau von Kaliche Bau steht schief', 'Baustopp: Bei Kaliche Bau fehlt der Zement, nicht die Rechnung', 'Buchprüfer ziehen bei Kaliche Bau ein und nicht mehr aus'],
    vor: ['Stadtrat entscheidet heute über Auftrag an Kaliche Bau'],
  },
  fluglinie: {
    hoch: ['Aquila bekommt Nachtflugerlaubnis', 'Aquila verdoppelt Flotte auf vier Maschinen', 'Aquila fliegt jetzt auch bei Nebel. Meistens'],
    runter: ['Aquila-Maschine landet auf Golfplatz', 'Luftaufsicht legt halbe Aquila-Flotte still', 'Aquila-Chef verreist, Rückflug nicht gebucht'],
    vor: ['Luftaufsicht prüft Aquila, Ergebnis heute erwartet'],
  },
  zeitung: {
    hoch: ['El Eco bringt Skandal exklusiv, Auflage verdoppelt', 'Geheimnisvoller Käufer sammelt Anteile am Eco', 'El Eco druckt jetzt in Farbe. In einer'],
    runter: ['El Eco verliert Klage und Schreibmaschinen', 'Druckerei des Eco steht unter Wasser', 'El Eco verwechselt Bürgermeister mit Todesanzeige'],
    vor: ['Gerüchte um Verkauf des Eco'],
  },
};
const NEBENBEI = ['Bericht über {n} wird ohne Folgen dementiert', 'Händler rätseln über Meldung zu {n}'];
const VORLAUF = 75;

function meldungenVon(aktie, nr, saat) {
  const r = reihe(aktie.id, saat), f = fenster(r, nr);
  if (!f.ereignis) return [];
  const start = nr * FENSTER - r.versatz + Math.ceil(f.beginn), ende = start + SPRUNGDAUER + 1;
  const wandel = Math.log(kursInSekunde(r, ende) / kursInSekunde(r, start - 1));
  const wahl = (liste, a) => liste[streu(r.s, a, nr) % liste.length];
  const irre = anteil(r.s, 906, nr) < 0.15;
  const klein = Math.abs(wandel) < r.art.schwankung * 0.12;
  const texte = TEXTE[aktie.id];
  const text = klein ? wahl(NEBENBEI, 907).replace('{n}', aktie.name) : wahl((wandel > 0) !== irre ? texte.hoch : texte.runter, 908);
  const liste = [{ zeit: ende * TAKT, aktie: aktie.id, text, wandel: Math.exp(wandel) - 1 }];
  if (anteil(r.s, 909, nr) < 0.4) liste.push({ zeit: (start - VORLAUF) * TAKT, aktie: aktie.id, text: wahl(texte.vor, 910), wandel: null });
  return liste;
}

// Die letzten Schlagzeilen, neueste zuerst. wandel = Kursbewegung beim Ereignis, null bei Ankündigungen.
export function nachrichten(zeitMs, saat, anzahl = 8, zurueckMs = 5400000) {
  const liste = [];
  for (const aktie of AKTIEN) {
    const r = reihe(aktie.id, saat);
    // +VORLAUF: Eine Ankündigung kann schon vor dem Fenster ihres Ereignisses erscheinen
    const bis = Math.floor((zeitMs / TAKT + r.versatz + VORLAUF) / FENSTER), von = Math.floor(((zeitMs - zurueckMs) / TAKT + r.versatz) / FENSTER);
    for (let nr = von; nr <= bis; nr++) liste.push(...meldungenVon(aktie, nr, saat));
  }
  for (const aktie of AKTIEN) {
    const r = reihe(aktie.id, saat), zeit = (abschnitt(r, zeitMs) * SPITZE - r.versatz) * TAKT, f = teilung(aktie.id, zeit - TAKT, zeit, saat);
    liste.push({ zeit, aktie: aktie.id, text: `${aktie.name} ${f > 1 ? 'legt Aktien zusammen' : 'teilt Aktien'}: Aus 1.000 alten werden ${Math.round(1000 / f).toLocaleString('de-DE')} neue, der Wert bleibt gleich`, wandel: null });
  }
  return liste.filter(m => m.zeit <= zeitMs && m.zeit > zeitMs - zurueckMs).sort((a, b) => b.zeit - a.zeit).slice(0, anzahl);
}

export function nachricht(zeitMs, saat) {
  return nachrichten(zeitMs, saat, 1, 120000)[0] ?? null;
}
