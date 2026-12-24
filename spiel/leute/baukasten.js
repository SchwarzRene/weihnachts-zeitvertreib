// Baukasten für Leute: aus einem kurzen Code entstehen Laufbogen (wie bilder/figuren/*.webp) und Portrait.
// Die Formen und Farbrampen liegen in bilder/baukasten/baukasten.json, geschrieben von kunst/figuren.py.

const ZEICHEN = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const MUSTER = /^b:[0-9A-Za-z]{12}$/;
const VORRAT = 150;
const w = (text) => text.split(' ');

// Reihenfolge ist Teil des Codes: nur hinten anfügen, sonst sehen gespeicherte Leute anders aus
export const TEILE = {
  koerper: w('m w b'),
  haar: w('kurz locken afro seite lang glatt bob seitenzopf zopf vokuhila tolle dutt dauerwelle zoepfe glatze kranz flattop irokese wellen'),
  haarfarbe: w('schwarz braun leder rotbraun blond grau silber weiss wein rosa'),
  bart: w('- stoppel schnurr ziege hufeisen voll'),
  hut: w('- fischerhut kappe bauhelm fedora strohhut schieber bandana turban stirnband kopfhoerer beret muetze'),
  oben: w('tshirt poloshirt hemd krawatte kurzkrawatte raglan jacke ringeljacke sakko anzug training ringel ringellang karo muster tank latz hoodie weste westelang mantel kleid punktekleid hemdkleid abendkleid'),
  unten: w('hose stiefel kurz knapp minirock rock langrock'),
  schuh: w('schwarz weiss braun leder rot blau grau sand'),
  brille: w('- sonne klar gold'),
  ding: w('- tasche koffer rucksack kamera'),
  schmuck: w('- kette ohr'),
};
const FARBEN = w('schwarz dunkel grau silber weiss creme sand braun leder rotbraun rot wein orange gelb gold blond jeans blau nacht hellblau tuerkis gruen neon oliv khaki salbei lila flieder rosa altrosa mint');
const NUR_FRAU = new Set(w('kleid punktekleid hemdkleid abendkleid'));
const KULISSEN = w('palmen jalousie ziegel hafen neon stadt gruen');
const FESTE_FRAUEN = new Set(w('spieler_b spieler_d dealer_b kaempfer_b laeufer_a passant_a passant_c passant_e passant_g passant_j passant_l passant_n passant_p polizist vipern haendler'));

// Je Stelle des Codes bis zu drei Merkmale mit ihrer Anzahl
const STELLEN = [
  [['alter', 3], ['koerper', 3], ['haut', 5]], [['haar', 19], ['augen', 3]], [['haarfarbe', 10], ['bart', 6]], [['hut', 13], ['nase', 4]],
  [['hutfarbe', 31], ['band', 2]], [['oben', 25], ['zorn', 2]], [['farbe', 31]], [['zweit', 31]],
  [['unten', 7], ['schuh', 8]], [['hosenfarbe', 31]], [['brille', 4], ['ding', 5], ['schmuck', 3]], [['form', 5], ['mund', 3], ['winkel', 3]],
];

function streu(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function wuerfel(saat) {
  return () => {
    saat = (saat + 0x6d2b79f5) | 0;
    let t = Math.imul(saat ^ (saat >>> 15), 1 | saat);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- Code schreiben und lesen

function schreibe(m) {
  let code = 'b:';
  for (const stelle of STELLEN) {
    let n = 0;
    for (const [name, anzahl] of stelle) n = n * anzahl + m[name];
    code += ZEICHEN[n];
  }
  return code;
}

/** Jeder Wert ergibt einen gültigen Code: Fremdes wird immer gleich in eine Ersatzperson übersetzt. */
export function gueltigerCode(code) {
  if (typeof code === 'string' && MUSTER.test(code)) return code;
  return zufallsAussehen(wuerfel(streu(typeof code === 'string' ? code.slice(0, 64) : '')));
}

function lies(code) {
  code = gueltigerCode(code);
  const z = {}, m = {}, h = streu(code);
  STELLEN.forEach((stelle, i) => {
    let n = ZEICHEN.indexOf(code[i + 2]);
    for (let j = stelle.length - 1; j >= 0; j--) { z[stelle[j][0]] = n % stelle[j][1]; n = Math.floor(n / stelle[j][1]); }
  });
  for (const name in TEILE) m[name] = TEILE[name][z[name]];
  const frau = m.koerper === 'w';
  if (!frau && NUR_FRAU.has(m.oben)) m.oben = 'hemd';
  if (NUR_FRAU.has(m.oben) || (m.oben === 'mantel' && frau && z.unten > 1)) m.unten = 'beine';
  else if (!frau && z.unten > 3) m.unten = 'hose';
  if (frau) m.bart = '-';
  if (m.hut === 'turban' && !frau) m.haar = 'kurz';
  const farbe = FARBEN[z.farbe], zweit = FARBEN[z.zweit], schlips = w('wein rot nacht gold gruen tuerkis lila')[h % 7];
  const dritt = schlips === farbe || schlips === zweit ? 'creme' : schlips;
  return {
    ...m, frau, gedeckt: /^(-|stirnband|kopfhoerer)$/.test(m.hut) ? 0 : 1, alter: z.alter, augen: z.augen, nase: z.nase, zorn: z.zorn, form: z.form, mund: z.mund, winkel: z.winkel - 1,
    kulisse: KULISSEN[(h >>> 4) % KULISSEN.length], ohr: frau || (h >>> 9) % 2 ? 'ring' : 'stecker',
    // Reihenfolge wie FARBPLAETZE in kunst/figuren.py
    farben: [`haut${z.haut + 1}`, m.haarfarbe, w('rot wein rosa altrosa')[(h >>> 7) % 4], w('lila tuerkis altrosa gold')[(h >>> 12) % 4], w('braun braun leder blau gruen')[z.haut < 3 ? (h >>> 15) % 5 : 0],
      FARBEN[z.hutfarbe], z.band ? 'schwarz' : FARBEN[z.hutfarbe] === 'weiss' ? 'rot' : 'weiss', farbe, m.oben === 'anzug' && zweit === farbe ? 'weiss' : zweit, dritt, zweit,
      NUR_FRAU.has(m.oben) ? farbe : FARBEN[z.hosenfarbe], m.schuh, w('leder braun schwarz rot sand')[(h >>> 18) % 5]],
  };
}

/** 'm' oder 'w', auch für die festen Aussehen. In NAMEN.vor stehen Männer auf geraden, Frauen auf ungeraden Plätzen. */
export function geschlecht(code) {
  if (typeof code === 'string' && !code.startsWith('b:') && /^[a-z_]{3,20}$/.test(code)) return FESTE_FRAUEN.has(code) ? 'w' : 'm';
  return Math.floor(ZEICHEN.indexOf(gueltigerCode(code)[2]) / 5) % 3 === 1 ? 'w' : 'm';
}

// ---------------------------------------------------------------- Leute würfeln

// Mehrfach genannt heißt häufiger
const NEUTRAL = w('jeans jeans jeans nacht sand braun schwarz grau weiss creme khaki dunkel');
const STILE = {
  alltag: {
    m: w('tshirt tshirt poloshirt poloshirt hemd hemd raglan jacke jacke ringeljacke training ringel ringellang karo karo muster muster hoodie weste latz tank'),
    f: w('tshirt tshirt poloshirt hemd raglan jacke jacke ringeljacke training ringel ringellang karo hoodie tank tank weste kleid kleid punktekleid hemdkleid latz mantel'),
    bunt: w('rot orange gelb tuerkis hellblau gruen blau lila flieder altrosa mint wein salbei rotbraun leder rosa'),
    hut: 0.24, huete: w('kappe kappe kappe fischerhut bandana stirnband kopfhoerer beret muetze strohhut schieber turban'), brille: 0.2, ding: 0.28, schmuck: 0.25, rock: 0.35, kurz: 0.16,
  },
  reich: {
    m: w('anzug anzug anzug sakko sakko mantel hemd krawatte'), f: w('abendkleid abendkleid kleid anzug sakko sakko hemdkleid mantel mantel'),
    bunt: w('wein lila creme weiss nacht schwarz mint altrosa flieder tuerkis silber'),
    hosen: w('weiss creme schwarz nacht grau sand'), hut: 0.14, huete: w('fedora fedora beret strohhut'), brille: 0.35, ding: 0.3, dinge: w('tasche koffer'), schmuck: 0.75, rock: 0.5, kurz: 0,
  },
  arm: {
    m: w('tank tank hoodie hoodie tshirt tshirt karo jacke raglan ringellang'), f: w('tank tshirt hoodie karo jacke ringellang hemdkleid raglan'),
    bunt: w('oliv khaki grau braun rotbraun salbei wein leder nacht'),
    hosen: w('jeans khaki oliv grau braun dunkel sand'), hut: 0.42, huete: w('muetze muetze muetze kappe bandana fischerhut stirnband'), brille: 0.06, ding: 0.35, dinge: w('rucksack rucksack tasche'), schmuck: 0.05, rock: 0.2, kurz: 0.12, bart: 0.7,
  },
  nacht: {
    m: w('muster muster muster sakko sakko anzug hemd jacke tank ringeljacke'), f: w('abendkleid abendkleid kleid tank tank tshirt jacke sakko punktekleid'),
    bunt: w('rosa tuerkis lila neon gold rot flieder orange silber blau'),
    hosen: w('schwarz schwarz weiss jeans nacht dunkel'), hut: 0.12, huete: w('fedora stirnband beret kappe bandana'), brille: 0.22, ding: 0.12, dinge: w('tasche'), schmuck: 0.7, rock: 0.7, mini: true, kurz: 0,
  },
  arbeit: {
    m: w('krawatte krawatte krawatte kurzkrawatte kurzkrawatte anzug anzug hemd westelang sakko'), f: w('sakko sakko hemd hemd hemdkleid anzug krawatte westelang jacke mantel'),
    bunt: w('weiss hellblau creme mint flieder altrosa salbei'), jacken: w('nacht grau dunkel braun sand schwarz'),
    hosen: w('nacht grau dunkel braun sand schwarz'), hut: 0.05, huete: w('fedora beret'), brille: 0.35, brillen: w('klar klar gold'), ding: 0.6, dinge: w('koffer koffer tasche'), schmuck: 0.12, rock: 0.6, kurz: 0,
  },
  handwerk: {
    m: w('latz latz latz weste westelang karo tshirt'), f: w('latz latz weste westelang karo tshirt'),
    bunt: w('orange gelb rot blau khaki weiss grau oliv'),
    hosen: w('jeans blau nacht khaki braun'), hut: 0.65, huete: w('bauhelm bauhelm bauhelm kappe bandana muetze'), brille: 0.06, ding: 0.1, dinge: w('rucksack'), schmuck: 0, rock: 0, kurz: 0, stiefel: 0.8,
  },
  strand: {
    m: w('tank tank muster muster muster tshirt raglan ringel'), f: w('tank tank tank tshirt ringel punktekleid kleid muster raglan'),
    bunt: w('tuerkis orange gelb rosa rot hellblau mint weiss neon flieder'),
    hosen: w('weiss sand jeans rot tuerkis blau creme gelb'), hut: 0.45, huete: w('strohhut strohhut strohhut kappe stirnband fischerhut kopfhoerer'), brille: 0.5, brillen: w('sonne'), ding: 0.3, dinge: w('kamera tasche rucksack'), schmuck: 0.2, rock: 0.3, kurz: 0.95, mini: true,
  },
  alt: {
    m: w('hemd hemd poloshirt weste westelang karo kurzkrawatte jacke sakko'), f: w('hemdkleid hemdkleid punktekleid jacke jacke hemd mantel ringellang'),
    bunt: w('salbei altrosa flieder wein hellblau creme braun gruen khaki mint'),
    hosen: w('braun grau sand khaki nacht creme'), hut: 0.35, huete: w('schieber schieber fedora strohhut beret'), brille: 0.45, brillen: w('klar klar gold'), ding: 0.35, dinge: w('tasche koffer kamera'), schmuck: 0.1, rock: 0.8, kurz: 0,
  },
};
const FRISUREN = {
  m: ['kurz kurz seite seite locken vokuhila vokuhila tolle glatze glatt wellen flattop irokese', 'kurz kurz locken locken seite vokuhila tolle glatt glatze', 'kurz kurz locken flattop tolle seite zoepfe glatze', 'kurz locken afro afro flattop flattop glatze zoepfe', 'kurz flattop flattop afro afro locken glatze zoepfe'],
  f: ['lang wellen wellen glatt bob seitenzopf zopf dutt dauerwelle kurz', 'lang wellen wellen glatt bob zopf dutt dauerwelle seitenzopf kurz', 'lang glatt wellen bob zopf dauerwelle dauerwelle seitenzopf dutt', 'afro locken zoepfe zoepfe dauerwelle zopf dutt glatt', 'afro afro zoepfe zoepfe locken dutt kurz dauerwelle bob'],
};
for (const g in FRISUREN) FRISUREN[g] = FRISUREN[g].map(w);
const HAARFARBEN = ['schwarz braun leder leder rotbraun rotbraun blond blond blond', 'schwarz schwarz braun braun leder blond rotbraun', 'schwarz schwarz schwarz braun braun leder', 'schwarz schwarz schwarz braun', 'schwarz schwarz schwarz schwarz braun'].map(w);
// Töne nahe der Haut sähen aus wie nackt
const ZU_NAH = [w('altrosa creme'), w('sand blond altrosa orange'), w('sand leder orange blond'), w('leder rotbraun braun'), w('braun rotbraun leder')];
const ANZUEGE = { reich: w('weiss creme nacht schwarz grau wein sand'), nacht: w('weiss lila rosa mint tuerkis schwarz rot'), arbeit: w('nacht grau dunkel braun sand') };
const HUTFARBEN = {
  bauhelm: w('gelb gelb weiss orange rot'), strohhut: w('creme gelb sand'), fedora: w('braun schwarz grau creme weiss wein'), schieber: w('leder braun grau khaki'), kopfhoerer: w('silber dunkel rot'),
  muetze: w('nacht wein oliv grau orange gruen'), bandana: w('rot blau schwarz lila'), stirnband: w('rot weiss rosa tuerkis gelb'),
};

/**
 * Würfelt eine erwachsene Person und gibt ihren Code zurück ('b:' und 12 Zeichen); braucht weder Bilder noch Browser.
 * wunsch: { reich, arm, nacht, arbeit, handwerk, strand, alt } und geschlecht: 'm' | 'w' (oder weiblich: true | false)
 */
export function zufallsAussehen(zufall = Math.random, wunsch = {}) {
  const ja = (p) => zufall() < p, aus = (liste) => liste[Math.min(liste.length - 1, Math.floor(zufall() * liste.length))];
  const ausser = (liste, nicht) => { const rest = liste.filter((f) => !nicht.includes(f)); return aus(rest.length ? rest : liste); };
  wunsch = wunsch ?? {};
  const art = w('strand nacht reich arbeit handwerk arm alt').find((n) => wunsch[n]) ?? 'alltag', s = STILE[art];
  const soll = wunsch.geschlecht ?? (wunsch.weiblich === undefined ? null : wunsch.weiblich ? 'w' : 'm'), frau = soll === 'w' || (soll !== 'm' && ja(0.5));
  const haut = Math.floor(zufall() * 5), nah = ZU_NAH[haut], alter = wunsch.alt ? 2 : art === 'nacht' ? +ja(0.15) : [0, 0, 0, 1, 1, 2][Math.floor(zufall() * 6)];
  const oben = aus(frau ? s.f : s.m), jacke = /anzug|sakko|mantel|weste/.test(oben);

  let farbe, hose, zweit;
  const ruhig = ja(art === 'alltag' ? 0.3 : 0.12), hosen = s.hosen ?? NEUTRAL;
  if (oben === 'anzug') { farbe = hose = aus(ANZUEGE[art] ?? w('grau braun sand nacht salbei')); zweit = ausser(w('weiss weiss hellblau creme schwarz flieder'), [farbe]); }
  else {
    farbe = ausser(jacke && s.jacken ? s.jacken : ruhig ? NEUTRAL : s.bunt, nah);
    hose = ausser(hosen, [farbe, ...nah]);
    // Höchstens eine kräftige Farbe: zu buntem Oberteil passt ein ruhiger zweiter Ton, zu ruhigem ein bunter
    zweit = NEUTRAL.includes(farbe) ? ausser(/tie|muster|ringel|karo|training/.test(oben) ? w('weiss creme rot gelb orange tuerkis hellblau') : w('weiss weiss creme rot gelb tuerkis hellblau altrosa'), [farbe, hose, ...nah]) : ausser(w('weiss weiss creme schwarz nacht dunkel'), [farbe]);
    if (oben === 'latz') { zweit = aus(w('jeans jeans blau nacht khaki')); hose = zweit; if (farbe === zweit) farbe = 'weiss'; }
    if (oben === 'training' && ja(0.6)) hose = farbe;
    if (oben === 'raglan') { farbe = aus(w('weiss creme grau')); zweit = ausser(s.bunt, [farbe]); }
  }

  let unten = 'hose';
  if (frau && ja(s.rock)) unten = s.mini && ja(0.75) ? 'minirock' : aus(w('minirock rock rock langrock'));
  else if (ja(s.kurz)) unten = art === 'strand' && ja(0.45) ? 'knapp' : 'kurz';
  else if (ja(s.stiefel ?? 0.16)) unten = 'stiefel';
  if (/rock/.test(unten) && ja(0.35) && !ruhig && !jacke) hose = ausser(w('jeans schwarz weiss rot lila tuerkis'), [farbe]);

  const hut = ja(s.hut) ? aus(frau ? s.huete.filter((n) => n !== 'schieber') : s.huete.filter((n) => n !== 'turban' && n !== 'beret')) : '-';
  let haar = aus(FRISUREN[frau ? 'f' : 'm'][haut]), haarfarbe = aus(HAARFARBEN[haut]);
  if (alter === 2) { haarfarbe = aus(w('silber silber grau grau weiss')); haar = aus(frau ? w('dutt dutt bob kurz dauerwelle seite') : w('kranz kranz kranz seite kurz glatze')); }
  else if (alter === 1) { if (ja(0.2)) haarfarbe = 'grau'; if (!frau && ja(0.3)) haar = 'kranz'; }
  else if ((art === 'nacht' || art === 'alltag') && ja(0.05)) haarfarbe = aus(w('wein rosa'));
  if (!frau && haar === 'glatze' && alter < 2) haarfarbe = aus(HAARFARBEN[haut]);
  if (art !== 'nacht' && art !== 'alltag' && haar === 'irokese') haar = 'kurz';

  const nr = (feld, name) => Math.max(0, TEILE[feld].indexOf(name)), f = (name) => FARBEN.indexOf(name);
  return schreibe({
    koerper: frau ? 1 : ja(art === 'handwerk' ? 0.45 : 0.25) ? 2 : 0, haut, alter,
    haar: nr('haar', haar), augen: aus([0, 0, 1, 2]), haarfarbe: nr('haarfarbe', haarfarbe),
    bart: !frau && ja(s.bart ?? (art === 'arbeit' ? 0.35 : 0.5)) ? 1 + Math.floor(zufall() * 5) : 0,
    hut: nr('hut', hut), nase: Math.floor(zufall() * 4), hutfarbe: f(ausser(HUTFARBEN[hut] ?? w('rot blau weiss schwarz orange gruen creme nacht'), [haarfarbe])), band: +ja(0.4),
    oben: nr('oben', oben), zorn: +ja(0.3), farbe: f(farbe), zweit: f(zweit),
    unten: nr('unten', unten), schuh: nr('schuh', art === 'reich' || art === 'arbeit' ? aus(w('schwarz schwarz braun leder weiss')) : art === 'strand' ? aus(w('leder weiss sand rot blau')) : aus(TEILE.schuh)), hosenfarbe: f(hose),
    brille: ja(s.brille) ? nr('brille', aus(s.brillen ?? w('sonne sonne klar gold'))) : 0, ding: ja(s.ding) ? nr('ding', aus(s.dinge ?? w('tasche tasche rucksack rucksack kamera koffer'))) : 0, schmuck: ja(s.schmuck) ? 1 + Math.floor(zufall() * 2) : 0,
    form: Math.floor(zufall() * 5), mund: Math.floor(zufall() * 3), winkel: aus([0, 1, 1, 2, 2]),
  });
}

// ---------------------------------------------------------------- Formen laden

let daten = null, laeuft = null;

/** Holt die Formen; mit Argument (Inhalt der JSON-Datei) ohne Netz, für Tests. Nach einem Fehlschlag darf man es erneut rufen. */
export function laden(inhalt) {
  if (inhalt) { daten = vorbereiten(inhalt); return Promise.resolve(true); }
  if (daten) return Promise.resolve(true);
  laeuft ??= fetch(new URL('../../bilder/baukasten/baukasten.json', import.meta.url)).then((a) => (a.ok ? a.json() : Promise.reject(new Error(`Baukasten: ${a.status}`))))
    .then((d) => { daten = vorbereiten(d); return true; }).catch(() => false).finally(() => { laeuft = null; });
  return laeuft;
}

const zahl = (hex) => { const n = parseInt(hex.slice(1), 16); return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };

function vorbereiten(d) {
  const nr = new Uint8Array(128);
  [...d.zeichen].forEach((z, i) => { nr[z.charCodeAt(0)] = i; });
  const rampen = Object.fromEntries(Object.entries(d.rampen).map(([n, r]) => [n, r.map(zahl)]));
  const farben = d.farben.map(zahl), kulissen = {};
  for (const [name, text] of Object.entries(d.kulissen)) {
    const bild = kulissen[name] = new Uint32Array(64 * 64);
    for (let i = 0, p = 0; i < text.length; i += 2) { const n = nr[text.charCodeAt(i)]; bild.fill(farben[nr[text.charCodeAt(i + 1)]], p, p + n); p += n; }
  }
  return {
    ...d, nr, rampen, kulissen, formen: d.formen.slice(), schwarz: zahl('#1d1520') & 0xffffff,
    z: Int16Array.from(d.werte, (v) => v[0]), mat: Uint8Array.from(d.werte, (v) => v[1]), stufe: Int8Array.from(d.werte, (v) => v[2] - 1), art: Uint8Array.from(d.werte, (v) => v[3]),
  };
}

function form(i) {
  let f = daten.formen[i];
  if (typeof f === 'string') {
    const { nr } = daten, n = f.length / 5, aus = new Uint16Array(n * 4);
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < 3; k++) aus[j * 4 + k] = nr[f.charCodeAt(j * 5 + k)];
      aus[j * 4 + 3] = nr[f.charCodeAt(j * 5 + 3)] * daten.zeichen.length + nr[f.charCodeAt(j * 5 + 4)];
    }
    daten.formen[i] = f = aus;
  }
  return f;
}

// ---------------------------------------------------------------- Zusammensetzen

// Ein Rand von einem Pixel spart die Abfragen an den Kanten
const B2 = 67, teil = new Int16Array(B2 * 67), mat = new Uint8Array(B2 * 67), stufe = new Int8Array(B2 * 67), fest = new Int16Array(B2 * 67), festZ = new Int16Array(B2 * 67);

function setze(ziel, breite, x0, y0, b, h, listen, bild, farben, liegt) {
  const { z, mat: wm, stufe: ws, art } = daten;
  for (let y = 0; y < h + 2; y++) { const p = y * B2; teil.fill(0, p, p + b + 3); fest.fill(-1, p, p + b + 3); festZ.fill(0, p, p + b + 3); }
  let schatten = null;
  for (const liste of listen) {
    const nr = liste[bild * 3];
    if (nr < 0) continue;
    const f = form(nr), dx = liste[bild * 3 + 1] + 1, dy = liste[bild * 3 + 2] + 1;
    for (let i = 0; i < f.length; i += 4) {
      const v = f[i + 3], a = art[v], zz = z[v];
      if (a === 2) { (schatten ??= []).push(f, i, dx, dy); continue; }
      for (let p = (f[i] + dy) * B2 + f[i + 1] + dx, ende = p + f[i + 2]; p < ende; p++) {
        if (a) { if (zz >= festZ[p]) { festZ[p] = zz; fest[p] = v; } } else if (zz >= teil[p]) { teil[p] = zz; mat[p] = wm[v]; stufe[p] = ws[v]; }
      }
    }
  }
  if (schatten) for (let s = 0; s < schatten.length; s += 4) {
    const f = schatten[s], i = schatten[s + 1], v = f[i + 3];
    for (let p = (f[i] + schatten[s + 3]) * B2 + f[i + 1] + schatten[s + 2], ende = p + f[i + 2]; p < ende; p++) if (teil[p] && mat[p] === wm[v] && !(fest[p] >= 0 && festZ[p] >= teil[p])) stufe[p] = ws[v];
  }
  if (liegt) for (const [x, y] of daten.schatten) ziel[(y0 + y) * breite + x0 + x] = (0x59000000 | daten.schwarz) >>> 0;
  for (let y = 0; y < h; y++) for (let x = 0, p = (y + 1) * B2 + 1, q = (y0 + y) * breite + x0; x < b; x++, p++, q++) {
    const t = teil[p];
    if (fest[p] >= 0 && festZ[p] >= t) { ziel[q] = farben[wm[fest[p]]][ws[fest[p]]]; continue; }
    const l = teil[p - 1], r = teil[p + 1], o = teil[p - B2], u = teil[p + B2];
    if (!t) {
      if (o || l || r || u) ziel[q] = farben[mat[o ? p - B2 : l ? p - 1 : r ? p + 1 : p + B2]][0];
      continue;
    }
    let s = stufe[p];
    if (s < 0) s = l > t || o > t ? 1 : r !== t ? (l === t ? 1 : 2) : l === t ? 2 : teil[p + 2] === t ? 3 : 2;
    ziel[q] = farben[mat[p]][s];
  }
}

const farbtafel = (m) => daten.materialien.map((n, i) => daten.rampen[i < daten.plaetze ? m.farben[i] : n]);
const hole = (namen) => namen.map((n) => daten.teile[n]).filter(Boolean);

/** Rohbild des Laufbogens: { breite, hoehe, pixel } mit RGBA-Werten; null, solange die Formen fehlen. */
export function figurPixel(code) {
  if (!daten) return null;
  const m = lies(code), { breite: b, hoehe: h, spalten } = daten, breite = b * spalten, hoehe = h * 4, ziel = new Uint32Array(breite * hoehe), farben = farbtafel(m), k = m.koerper;
  const immer = ['s/kopf', `s/gesicht/${m.frau ? 'w' : 'm'}`, `s/oben/${k}/${m.oben}`, `s/unten/${k}/${m.unten}`, `s/bart/${m.bart}`, `s/brille/${m.brille}`, m.ding === 'rucksack' ? 's/rucksack' : m.ding === 'kamera' ? 's/extra/kamera' : `s/${m.ding}/${k}`, m.schmuck === 'kette' ? 's/extra/kette' : m.schmuck === 'ohr' ? `s/ohr/${m.ohr}` : ''];
  const bleibt = /bandana|stirnband|kopfhoerer/.test(m.hut), mitHut = hole([...immer, `s/haar/${m.haar}/${m.gedeckt}`, `s/hut/${m.hut}`]), ohneHut = bleibt ? mitHut : hole([...immer, `s/haar/${m.haar}/0`]);
  for (let z = 0; z < 4; z++) for (let s = 0; s < spalten; s++) setze(ziel, breite, s * b, z * h, b, h, s === 8 ? ohneHut : mitHut, z * spalten + s, farben, s === 8);
  return { breite, hoehe, pixel: new Uint8ClampedArray(ziel.buffer) };
}

/** Rohbild des Portraits, 64x64. */
export function portraitPixel(code) {
  if (!daten) return null;
  const m = lies(code), g = m.frau ? 'w' : 'm', ziel = daten.kulissen[m.kulisse].slice(), schmuck = m.schmuck === 'kette' ? 'p/extra/kette' : m.schmuck === 'ohr' ? `p/ohr/${m.ohr}` : '';
  setze(ziel, 64, 0, 0, 64, 64, hole([`p/kopf/${g}/${m.form}`, `p/oben/${m.koerper}/${m.oben}`, `p/nase/${m.nase}`, `p/falten/${m.alter}`, `p/bart/${m.bart}`, `p/augen/${g}/${m.augen}`, `p/brauen/${g}/${m.zorn}`,
    `p/mund/${g}/${m.mund}/${m.winkel}/${m.bart === 'voll' ? 1 : 0}`, `p/haar/${m.haar}/${m.gedeckt}`, `p/hut/${m.hut}`, `p/brille/${m.brille}`, m.ding === 'rucksack' ? 'p/rucksack' : m.ding === 'kamera' ? 'p/extra/kamera' : '', schmuck]), 0, farbtafel(m), false);
  return { breite: 64, hoehe: 64, pixel: new Uint8ClampedArray(ziel.buffer) };
}

function vorrat(male) {
  const da = new Map();
  return (code) => {
    code = gueltigerCode(code);
    let c = da.get(code);
    if (c) { da.delete(code); da.set(code, c); return c; }
    const { breite, hoehe, pixel } = male(code);
    c = typeof document === 'undefined' ? new OffscreenCanvas(breite, hoehe) : Object.assign(document.createElement('canvas'), { width: breite, height: hoehe });
    c.getContext('2d').putImageData(new ImageData(pixel, breite, hoehe), 0, 0);
    if (da.size >= VORRAT) da.delete(da.keys().next().value);
    da.set(code, c);
    return c;
  };
}
const bogen = vorrat(figurPixel), portrait = vorrat(portraitPixel);

/** Laufbogen als Canvas, Aufbau wie die festen Bögen (bilder/figuren.json). Solange die Formen laden: null, dann später noch einmal fragen. */
export function figurBild(code) {
  if (daten) return bogen(code);
  laden();
  return null;
}

/** Portrait als Canvas, 64x64. Solange die Formen laden: ein Versprechen darauf (null, wenn das Laden scheitert). */
export function portraitBild(code) {
  return daten ? portrait(code) : laden().then((ok) => (ok ? portrait(code) : null));
}

if (typeof document !== 'undefined') laden();
