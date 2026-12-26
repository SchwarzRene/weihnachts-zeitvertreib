// Zahlen zum Einstellen der Spielbalance und kleine Helfer.
export const TAG = 480;            // Sekunden pro Spieltag
export const NAH = 90;             // so nah muss man zum Reden und Übergeben stehen
export const ORT_NAH = 120;
export const TEMPO_ICH = 150;
export const START = { geld: 100, bank: 100 };
export const STRASSE = 52;         // Grundpreis je Paket auf der Straße
export const ZEIT_FAKTOR = 0.8;  // der eine Regler für das Tempo der Geschäfte (imperium.zeitFaktor)
export const SCHUTZ = 10;          // Sekunden unverwundbar nach dem Aufwachen
export const EIGENE = ['dealer', 'kaempfer', 'laeufer', 'arbeiter'];
export const BERUF = { dealer: 'Dealer', kaempfer: 'Kämpfer', laeufer: 'Läufer', arbeiter: 'Arbeiter' };

export const WAFFEN = {
  keine: { name: 'Fäuste', reichweite: 34, schaden: 7, pause: 0.8, preis: 0, staerke: 0, laerm: 0 },
  messer: { name: 'Messer', reichweite: 38, schaden: 15, pause: 0.8, preis: 60, staerke: 1, laerm: 0 },
  pistole: { name: 'Pistole', streuung: 0.11, reichweite: 230, schaden: 17, pause: 0.95, preis: 350, staerke: 2, laerm: 1 },
  mp: { name: 'Maschinenpistole', streuung: 0.17, reichweite: 250, schaden: 9, pause: 0.28, preis: 1800, staerke: 3, laerm: 2 },
};
export const WEGE = {
  boot: { name: 'Boot', ort: 'bootssteg', dauer: 180, stueck: 6.5, stufen: [{ preis: 1500, menge: 40 }, { preis: 7000, menge: 90 }, { preis: 25000, menge: 180 }] },
  flugzeug: { name: 'Flugzeug', ort: 'flugplatz', dauer: 240, stueck: 9, stufen: [{ preis: 12000, menge: 120 }, { preis: 40000, menge: 260 }, { preis: 120000, menge: 500 }] },
};
// tage = Bauzeit in Spieltagen, ein Umbau dauert halb so lang. einnahme und waesche je Spieltag auf Stufe 1 bei Wohlstand 1
export const BAUTEN = {
  wohnhaus: { name: 'Wohnhaus', preis: 1500, tage: 7, einnahme: 210, waesche: 0, ansehen: 1 },
  laden: { name: 'Laden', preis: 4000, tage: 5, einnahme: 510, waesche: 3000, ansehen: 1 },
  hotel: { name: 'Hotel', preis: 20000, tage: 10, einnahme: 2400, waesche: 18000, ansehen: 2 },
  spielplatz: { name: 'Spielplatz', preis: 2000, tage: 3, einnahme: 0, waesche: 0, ansehen: 6 },
  schule: { name: 'Schule', preis: 9000, tage: 8, einnahme: 0, waesche: 0, ansehen: 15 },
  lager: { name: 'Lager', preis: 5000, tage: 3, einnahme: 0, waesche: 0, ansehen: 0 },
  labor: { name: 'Labor', preis: 9000, tage: 5, einnahme: 0, waesche: 0, ansehen: -1 },
  landebahn: { name: 'Landebahn', preis: 80000, tage: 14, einnahme: 0, waesche: 0, ansehen: -5 },
};
export const PLATZ_FLUG = 'b_flug';
export const STUFE_PREIS = [1, 1.3, 2.2];       // Preis der Stufe als Vielfaches
export const STUFE_WIRKUNG = [1, 2.2, 4.2];     // Gesamtwirkung der Stufe
export const LAGE = { 1: 1, 2: 1.4, 3: 1.9 };   // Aufschlag nach Wohlstand, Einnahmen steigen genauso
export const WASCHVERLUST = 0.15;
export const EILVERLUST = 0.35;
export const HEISS_AB = 5000;                   // so viel Bargeld fällt noch nicht auf
export const KLUB = [{ preis: 5000, proMinute: 90, waesche: 3000 }, { preis: 18000, proMinute: 220, waesche: 10000 }, { preis: 60000, proMinute: 500, waesche: 28000 }];
// Jede Stufe schafft Platz für mehr Leute und mehr Bargeld und senkt den Verlust bei Razzien.
export const VERSTECK = [{ preis: 0, leute: 6, geld: 10000 }, { preis: 800, leute: 12, geld: 25000 }, { preis: 4000, leute: 18, geld: 60000 }, { preis: 14000, leute: 25, geld: 150000 }, { preis: 45000, leute: 32, geld: 400000 }, { preis: 130000, leute: 40, geld: 1000000 }];
/** Dauer in Worten: „5 Tagen“, „1 Tag“, „8 Stunden“. */
export const zeitspanne = (sek, tag = TAG) => { const std = Math.max(1, Math.ceil((sek / tag) * 24)), n = Math.round(std / 24); return std >= 24 ? `${n} Tag${n === 1 ? '' : 'en'}` : `${std} Stunde${std === 1 ? '' : 'n'}`; };
export const POLITIK_MAX = 5;
export const FLUGPREIS = 200;
export const VORARBEITER = 1500;
export const SCHICHT = { dauer: 40, lohn: 40, trinkgeld: 25, erhoehungMax: 30 };
export const HEBEL = { 1: 0, 2: 200, 5: 1000, 10: 5000 }; // Hebel -> Mindesteinsatz
export const GEBUEHR = 0.004;
export const AKTIEN_MAX = 500000;
export const STAEDTE = ['Santa Bruma', 'Port Quill', 'Neu-Carmona', 'Los Faros', 'Vado Alto', 'Isla Perdida', 'Grauhafen', 'San Tormento', 'Kap Miseria', 'Monte Lira'];
export const UEBERFALL = {
  polizei: { name: 'Polizeiwache', art: 'polizist', anzahl: 4, ruf: 25, fahndung: 35, beute: { pistole: 3, mp: 1 } },
  kaserne: { name: 'Kaserne', art: 'soldat', anzahl: 6, ruf: 40, fahndung: 45, beute: { pistole: 2, mp: 4 } },
  waffen: { name: 'Waffenladen', art: 'raeuber', anzahl: 3, ruf: 12, fahndung: 20, beute: { messer: 2, pistole: 2 } },
};

export const klemme = (x, min, max) => Math.min(max, Math.max(min, x));
/** Macht aus allem eine Zahl im erlaubten Bereich, Unsinn wird `sonst`. */
export const zahl = (x, min, max, sonst = min) => (typeof x === 'number' && Number.isFinite(x) ? klemme(x, min, max) : sonst);
export const ganz = (x, min, max, sonst = min) => Math.floor(zahl(x, min, max, sonst));
export const abstand = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const nah = (a, b, weite) => a.karte === b.karte && abstand(a, b) <= weite;
export const rund = (x, stellen = 0) => { const f = 10 ** stellen; return Math.round(x * f) / f; };
export const wert = (objekt, name) => ((typeof name === 'string' || typeof name === 'number') && Object.hasOwn(objekt, name) ? objekt[name] : undefined);
export const dollar = (x) => `${Math.round(x).toString().replace(/\B(?=(\d{3})+$)/g, '.')} $`;
/** Kürzt fremde Texte und entfernt Steuerzeichen; gegen HTML schützt textContent in der Oberfläche. */
export const text = (x, laenge) => (typeof x === 'string'
  ? [...x.slice(0, laenge * 4).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\p{Surrogate}/gu, '')].slice(0, laenge).join('').trim() : '');
export const lebt = (f) => Boolean(f) && f.leben > 0 && f.animation !== 'liegen';
export const istObjekt = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);

const EINER = { liegen: 'liegt', warten: 'wartet', sind: 'ist', waren: 'war', fehlen: 'fehlt' };
/** „1 Pakete liegen“ -> „1 Paket liegt“, auch mitten im Satz. Aufzählungen mit „und“ davor bleiben in der Mehrzahl. */
export const einzahl = (t) => (typeof t === 'string' && t.includes('1 Pakete') ? t.replace(/(und )?(?<![\d.,])1 Paketen?\b( darin)?(?: (liegen|warten|sind|waren|fehlen)\b)?/g, (_, und = '', darin = '', verb) => `${und}1 Paket${darin}${verb ? ` ${und ? verb : EINER[verb]}` : ''}`) : t);
