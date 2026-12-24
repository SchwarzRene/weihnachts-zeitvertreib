// Bildschirme für Laden, Börse, Kasino, Versteigerung und Bank. Regeln stehen in imperium.js, hier wird nur gezeigt und gefragt.
import { AKTIEN, HEBELZINS, KLASSEN, KRYPTO, KRYPTO_REGELN, firmenname, hebelMax, klasseVon, kryptoKurs, kryptoLage, kryptoTausch, kurs, kerzen, kerzenVorrat, marktwert, nachrichten, pleiteSeit, spanne, teilung } from './boerse.js';
import { KESSEL, farbeVon, STREIFEN, GEWINNE, automatQuote, karteVon, blackjackWert } from './kasino.js';
import { ABSTAND, DAUER, geschaeftImFenster } from './geschaefte.js';
import * as Bankregeln from './bank.js';
import { tischlimit } from '../regeln/geld.js';
import { HEBEL, TAG } from '../regeln/werte.js';

const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const warte = ms => new Promise(r => setTimeout(r, ms));
const zahl = n => Math.round(n).toLocaleString('de-DE');
const geld = n => `${zahl(n)} $`;
const kursText = k => k.toLocaleString('de-DE', k < 10 ? { minimumFractionDigits: 3, maximumFractionDigits: 3 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const prozent = (x, stellen = 1) => Math.abs(x) * 100 < 0.5 * 10 ** -stellen ? `${(0).toFixed(stellen).replace('.', ',')} %` : `${x > 0 ? '+' : ''}${(x * 100).toLocaleString('de-DE', { minimumFractionDigits: stellen, maximumFractionDigits: stellen })} %`;
const geldKurz = n => n >= 1e6 ? `${(n / 1e6).toLocaleString('de-DE', { maximumFractionDigits: n < 1e7 ? 2 : 1 })} Mio. $` : geld(n);
const uhrzeit = ms => new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const jetztVon = imp => typeof imp?.jetzt === 'function' ? imp.jetzt() : Date.now();

// Texte landen immer als Textknoten im Dokument, nie als HTML
function el(art, eigenschaften = {}, ...kinder) {
  const e = document.createElement(art);
  for (const [k, w] of Object.entries(eigenschaften)) {
    if (w === null || w === undefined || w === false) continue;
    if (k === 'klasse') e.className = w;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), w);
    else if (k === 'stil') for (const [n, v] of Object.entries(w)) e.style.setProperty(n, v);
    else e.setAttribute(k, w === true ? '' : w);
  }
  e.append(...kinder.flat().filter(k => k !== null && k !== undefined && k !== false));
  return e;
}
// Nur für die festen Zeichnungen in dieser Datei
function bild(svg, klasse = '') {
  const e = el('span', { klasse: `gs-bild ${klasse}`, 'aria-hidden': 'true' });
  e.innerHTML = svg;
  return e;
}
const knopf = (text, klick, klasse = '', mehr = {}) => el('button', { type: 'button', klasse: `gs-knopf ${klasse}`, onclick: klick, ...mehr }, text);
function setzeText(e, text) { if (e.textContent !== text) e.textContent = text; }
function tafel(vorsatz, liste, wahl) {
  return el('div', { klasse: `gs-reiter ${vorsatz}`, role: 'group' }, liste.map(([id, text]) =>
    el('button', { type: 'button', 'data-id': id, 'aria-pressed': 'false', onclick: () => wahl(id) }, text)));
}
function markiere(leiste, id) { for (const k of leiste.querySelectorAll('[data-id]')) k.setAttribute('aria-pressed', String(k.dataset.id === String(id))); }

// ---------- Zeichnungen ----------
const TINTE = '#33200f';
const svg = (kasten, inhalt, mehr = '') => `<svg viewBox="${kasten}" ${mehr} xmlns="http://www.w3.org/2000/svg" fill="none" stroke="${TINTE}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${inhalt}</svg>`;
const WAREN = {
  brot: ['Brot', '<path d="M8 40c-4-14 8-24 24-24s28 10 24 24c-1 7-47 7-48 0Z" fill="#d9953f"/><path d="M12 37c-1-10 8-17 20-17 8 0 14 3 17 7-6-3-28-4-37 10Z" fill="#eebb6c" stroke="none"/><path d="m20 23 5 9M31 21l4 10M42 23l3 8" stroke="#7c4a17"/>'],
  milch: ['Milch', '<path d="M25 6h14v9l6 11v28c0 3-2 4-4 4H23c-2 0-4-1-4-4V26l6-11Z" fill="#fbf6ea"/><path d="M19 33h26v14H19Z" fill="#3a7d8c"/><path d="M25 6h14v6H25Z" fill="#c9402f"/><path d="M24 29v24" stroke="#fff" stroke-width="3"/><path d="M27 40h10" stroke="#fbf6ea"/>'],
  bananen: ['Bananen', '<path d="M22 10c-8 16-4 34 14 42 8 3 16 1 20-4-16-2-26-14-26-34Z" fill="#f0c02f"/><path d="M27 10c2 18 10 30 29 34 1 2 1 3 0 4-18-1-31-16-31-36Z" fill="#ffdc62"/><path d="M20 11c0-3 1-5 4-6l6 1v7Z" fill="#7c5a1c"/><path d="m53 47 5 1"/>'],
  kaffee: ['Kaffee', '<path d="M16 16h32l3 40c0 2-1 3-3 3H16c-2 0-3-1-3-3Z" fill="#8c3b22"/><path d="M16 16l3-9h26l3 9Z" fill="#b55432"/><path d="M15 28h34v17H14Z" fill="#f3e3bd"/><path d="M27 41c-4-5 0-11 6-11 5 0 7 5 3 9-2 3-6 4-9 2Z" fill="#5b3217"/><path d="M29 40c1-4 4-3 6-8" stroke="#f3e3bd" stroke-width="1.8"/>'],
  zeitung: ['Zeitung', '<path d="m8 18 38-8 10 38-38 9Z" fill="#efe4c8"/><path d="m8 18 8 38 2 1-6-24Z" fill="#cdbd94"/><path d="m16 25 27-6" stroke-width="5"/><path d="m18 33 12-3 3 12-12 3Z" fill="#a9977a" stroke-width="1.8"/><path d="m35 30 11-2M36 35l11-2M38 40l10-2M23 50l27-6" stroke-width="1.8"/>'],
  limonade: ['Limonade', '<path d="M27 5h10v12c0 4 7 7 7 13v26c0 2-1 3-3 3H23c-2 0-3-1-3-3V30c0-6 7-9 7-13Z" fill="#e8702c"/><path d="M27 5h10v6H27Z" fill="#d8d3c4"/><path d="M20 34h24v13H20Z" fill="#fff1cf"/><path d="M32 36v9m-4.500-4.500h9" stroke="#c9402f"/><path d="M24.500 29v24" stroke="#ffc08a" stroke-width="2.400"/>'],
  fisch: ['Fisch', '<path d="M6 33c10-16 28-17 40-4l12-9c-2 9-2 16 0 25l-12-9C34 49 16 48 6 33Z" fill="#6ba5ae"/><path d="M8 34c10 12 26 12 38 1-10 4-26 6-38-1Z" fill="#d5e6df" stroke="none"/><path d="M6 33c10-16 28-17 40-4l12-9c-2 9-2 16 0 25l-12-9C34 49 16 48 6 33Z"/><circle cx="17" cy="30" r="2" fill="#33200f"/><path d="M25 24c4 5 4 12 0 17M33 27c2 3 2 7 0 10" stroke-width="2"/>'],
  ananas: ['Ananas', '<path d="M32 22C22 10 16 12 13 8c8-1 13 1 16 5-1-5 0-8 3-11 3 3 4 6 3 11 3-4 8-6 16-5-3 4-9 2-19 14Z" fill="#4c8a3a"/><path d="M32 20c12 0 17 9 17 20s-6 20-17 20-17-9-17-20 5-20 17-20Z" fill="#e0962b"/><path d="m18 31 25 25M16 42l15 17M26 22l22 22M46 31 21 56M48 42 33 59M38 22 16 44" stroke="#9a5a13" stroke-width="1.800"/><path d="M32 20c12 0 17 9 17 20s-6 20-17 20-17-9-17-20 5-20 17-20Z"/>'],
};
const SYMBOLE = {
  muenze: ['Münze', '<circle cx="32" cy="32" r="23" fill="#e2a72e"/><circle cx="32" cy="32" r="16.500" fill="#f5cd62" stroke-width="2"/><path d="M38 25c-2-3-12-4-12 2 0 7 13 4 13 11 0 6-12 6-14 1M32 20v25" stroke="#8a5a10" stroke-width="3"/>'],
  limette: ['Limette', '<path d="M8 40C8 22 20 10 38 10c10 0 16 5 18 8-1 22-14 38-32 38-10 0-16-8-16-16Z" fill="#5d9b35"/><circle cx="31" cy="35" r="17" fill="#eef3c4"/><circle cx="31" cy="35" r="13" fill="#a9cf57" stroke-width="1.800"/><path d="M31 22v26M18 35h26M22 26l18 18M40 26 22 44" stroke="#eef3c4" stroke-width="2.200"/>'],
  palme: ['Palme', '<path d="M31 30c3 10 3 18-1 28h9c2-10 1-19-3-29Z" fill="#b07a42"/><path d="M33 28C26 16 14 14 6 24c9-3 14-1 18 4-8 1-13 6-13 15 6-8 13-11 22-13 8 1 15 5 20 13 1-9-4-14-12-15 4-5 9-7 18-4C52 13 40 15 33 28Z" fill="#3f8b4a"/><path d="M33 28c-1-9 3-16 10-20 2 8 0 14-8 21" fill="#5aa85a"/><circle cx="31" cy="32" r="3" fill="#7a4a1e"/><circle cx="37" cy="32" r="3" fill="#7a4a1e"/><path d="M18 58h30" stroke-width="3"/>'],
  anker: ['Anker', '<path d="M29 20h6v28c6-1 10-5 11-10l-5 1 7-10 7 9-4 1c-2 11-9 17-19 19C22 56 15 50 13 39l-4-1 7-9 7 10-5-1c1 5 5 9 11 10Z" fill="#2e6d80"/><path d="M20 24h24v6H20Z" fill="#2e6d80"/><circle cx="32" cy="12" r="6" fill="#f3e3bd"/>'],
  sieben: ['Sieben', '<path d="M12 10h41v11C42 32 37 42 36 56H20c1-13 7-23 17-32H24v6H12Z" fill="#c8372a"/><path d="M17 15h31" stroke="#f0917b" stroke-width="3"/>'],
  papagei: ['Papagei', '<path d="M40 40c2 8 0 14-3 21l-8-2 1-17Z" fill="#2d6fa8"/><path d="M18 28C16 12 28 5 38 7c10 2 14 11 11 22-2 12-9 19-18 20-8-3-12-11-13-21Z" fill="#cf3a2b"/><path d="M34 24c10 0 14 8 10 22-9 0-14-9-10-22Z" fill="#e9b02f"/><path d="M39 32c6 2 7 8 5 14-5-1-8-6-5-14Z" fill="#2d6fa8"/><path d="M20 15c-9 0-13 6-10 15 3-4 6-5 11-5Z" fill="#f3e3bd"/><path d="M22 12c5-1 9 2 9 7s-4 7-9 6Z" fill="#fff7e4"/><circle cx="25.500" cy="18" r="2" fill="#33200f"/><path d="M12 53h40" stroke="#7a4a1e" stroke-width="5"/>'],
};
const ware = id => bild(svg('0 0 64 64', WAREN[id][1]));
const symbol = id => bild(svg('0 0 64 64', SYMBOLE[id][1]));

// Büste aus Bausteinen. m = { haut, haar, frisur, hemd, muster, hut, brille, bart, ohrring, anzug }
function bueste(m, laune = 'normal') {
  const dunkel = 'rgba(60,20,0,.18)', haarFarbe = m.haar, hinten = { lang: `<path d="M52 82c-8-46 20-64 48-64s56 18 48 64l8 62H44Z" fill="${haarFarbe}"/>`,
    locken: `<path d="M50 96c-16-8-14-26-4-32-4-16 10-28 22-28 8-14 28-18 40-10 14-6 28 2 32 14 14 2 20 16 14 26 10 10 4 26-6 30Z" fill="${haarFarbe}"/>`,
    dutt: `<circle cx="100" cy="17" r="15" fill="${haarFarbe}"/><path d="M57 84c-8-40 14-58 43-58s51 18 43 58Z" fill="${haarFarbe}"/>` }[m.frisur] ?? '';
  const vorn = { lang: `<path d="M60 74c0-24 18-36 46-38 18 2 34 14 34 38-10-6-16-14-20-24-10 12-34 20-60 24Z" fill="${haarFarbe}"/>`,
    locken: `<path d="M60 70c4-18 22-26 40-26s36 8 40 26c-6-4-10-8-14-12-6 6-14 4-20-2-6 8-16 8-24 4-6 6-14 8-22 10Z" fill="${haarFarbe}"/>`,
    dutt: `<path d="M60 72c2-24 18-34 40-34s38 10 40 34c-14-4-24-12-30-20-12 12-30 18-50 20Z" fill="${haarFarbe}"/>`,
    kurz: `<path d="M58 80c-6-34 12-52 44-50 30 0 44 18 40 50l-7-2c0-10-3-16-8-22-16 4-40 4-52-2-6 6-9 14-10 24Z" fill="${haarFarbe}"/>`,
    glatze: `<path d="M58 88c-4-8-4-16-2-22l8 4v18ZM142 88c4-8 4-16 2-22l-8 4v18Z" fill="${haarFarbe}"/>` }[m.frisur];
  const hut = m.hut === 'stroh' ? '<path d="M34 54c18-9 114-9 132 0 4 10-24 14-66 14s-70-4-66-14Z" fill="#e6c27a"/><path d="M64 52c0-30 14-38 36-38s36 8 36 38c-20 6-52 6-72 0Z" fill="#efd291"/><path d="M64 44c20 6 52 6 72 0v9c-20 6-52 6-72 0Z" fill="#a8432d"/>'
    : m.hut === 'muetze' ? '<path d="M58 60c-4-30 14-44 42-44s46 14 42 44c-26-8-58-8-84 0Z" fill="#2f6d7c"/><path d="M58 60c20-8 64-8 104 4-6 6-20 6-30 4-24-6-50-6-74-8Z" fill="#24535f"/>' : '';
  const augen = laune === 'froh' ? '<path d="M76 88c3-5 11-5 14 0M110 88c3-5 11-5 14 0" stroke-width="4"/>'
    : `<circle cx="83" cy="87" r="4.500" fill="${TINTE}" stroke="none"/><circle cx="117" cy="87" r="4.500" fill="${TINTE}" stroke="none"/>`;
  const brauen = laune === 'sauer' ? '<path d="m73 72 18 6M127 72l-18 6" stroke-width="5"/>' : '<path d="M74 75c5-4 12-4 17-1M126 75c-5-4-12-4-17-1" stroke-width="4"/>';
  const mund = laune === 'froh' ? '<path d="M82 111c10 4 26 4 36 0-2 14-34 14-36 0Z" fill="#fff"/>' : laune === 'sauer' ? '<path d="M86 118c8-6 20-6 28 0"/>' : '<path d="M88 114c8 4 17 4 25-1"/>';
  const hemd = m.anzug ? `<path d="M80 146 100 176l20-30 8 6-14 72H86l-14-72Z" fill="#f4ead2"/><path d="m94 168 6 8 6-8 4 40-10 14-10-14Z" fill="${m.muster}"/><path d="M80 146 58 158l30 62M120 146l22 12-30 62" fill="${m.hemd}"/>`
    : `<path d="M76 148c8 14 14 20 24 26 10-6 16-12 24-26l14 6-28 34-10-10-10 10-28-34Z" fill="${m.muster}"/><path d="M100 178v46" stroke-width="2"/><g fill="${m.muster}" stroke="none" opacity=".85"><path d="M38 186c10-10 18-4 16 4-8 4-14 2-16-4ZM66 206c10-10 18-4 16 4-8 4-14 2-16-4ZM124 204c10-10 18-4 16 4-8 4-14 2-16-4ZM148 184c10-10 18-4 16 4-8 4-14 2-16-4Z"/></g>`;
  return svg('0 0 200 224', `<g stroke-width="3.400">${hinten}
    <path d="M18 224c0-46 22-64 58-72h48c36 8 58 26 58 72Z" fill="${m.hemd}"/><path d="M182 224c0-46-22-64-58-72h-8c30 12 38 34 38 72Z" fill="${dunkel}" stroke="none"/>
    <path d="M82 124v26c6 14 30 14 36 0v-26Z" fill="${m.haut}"/><path d="M82 128c10 12 28 12 36-2v10c-10 12-28 10-36 2Z" fill="${dunkel}" stroke="none"/>
    ${hemd}
    <path d="M58 84c-9-2-11 16 2 20M142 84c9-2 11 16-2 20" fill="${m.haut}"/>
    <path d="M60 72c0-22 16-34 40-34s40 12 40 34c0 38-12 62-40 62S60 110 60 72Z" fill="${m.haut}"/>
    <path d="M124 42c10 6 16 16 16 30 0 38-12 62-40 62 22-14 30-52 24-92Z" fill="${dunkel}" stroke="none"/>
    ${m.bart ? `<path d="M61 92c4 6 10 8 16 9 14-6 32-6 46 0 6-1 12-3 16-9-1 28-14 44-39 44s-38-16-39-44Z" fill="${haarFarbe}"/>` : ''}
    ${augen}${brauen}<path d="M101 86c1 6 5 10 2 14-2 1-5 1-7 0" stroke-width="3"/>${m.bart ? mund.replace('stroke-width', 'x').replace('<path', `<path stroke="${m.bart === 'hell' ? '#fff' : '#f2d9b8'}"`) : mund}
    ${vorn}${hut}
    ${m.brille === 'sonne' ? '<path d="M66 79h30c0 14-4 20-14 20S67 93 66 79ZM104 79h30c-1 14-6 20-16 20s-14-6-14-20ZM96 82h8" fill="#1d1712"/><path d="m73 84 6 6M111 84l6 6" stroke="#8b7b62"/>' : m.brille ? '<g stroke-width="3"><circle cx="82" cy="88" r="13" fill="rgba(255,255,255,.25)"/><circle cx="118" cy="88" r="13" fill="rgba(255,255,255,.25)"/><path d="M95 86c3-2 7-2 10 0"/></g>' : ''}
    ${m.ohrring ? '<circle cx="55" cy="110" r="5" fill="#e6b13a" stroke-width="2"/><circle cx="145" cy="110" r="5" fill="#e6b13a" stroke-width="2"/>' : ''}</g>`);
}
const HAUT = ['#f3c9a2', '#e2ad7c', '#c98a58', '#a3683c', '#7a4a2a', '#5d3820'];
const HAAR = ['#2a1a12', '#40261a', '#7a4320', '#b9762c', '#8d8578', '#1c1a1c'];
const HEMDEN = [['#d9573a', '#f6d28c'], ['#2f7f86', '#f3e6c4'], ['#e3a52f', '#a83c26'], ['#f0e3c5', '#c65a35'], ['#4c7a3f', '#f1cf6c'], ['#b8506a', '#fbe3cf'], ['#38597f', '#ecc36a']];
function zufallskunde() {
  const aus = l => l[Math.floor(Math.random() * l.length)], [hemd, muster] = aus(HEMDEN), frisur = aus(['kurz', 'lang', 'locken', 'dutt', 'kurz', 'glatze']);
  const lang = frisur === 'lang' || frisur === 'dutt';
  return { haut: aus(HAUT), haar: aus(HAAR), frisur, hemd, muster, hut: frisur === 'dutt' || frisur === 'locken' ? null : aus([null, null, 'stroh', 'muetze']),
    brille: aus([null, null, 'rund', 'sonne']), bart: !lang && Math.random() < 0.4, ohrring: Math.random() < (lang ? 0.7 : 0.15) };
}
const BERATER = { haut: '#c98a58', haar: '#40261a', frisur: 'dutt', hemd: '#365a63', muster: '#b8442c', anzug: true, brille: 'rund', ohrring: true };
const AUKTIONATOR = { haut: '#a3683c', haar: '#8d8578', frisur: 'kurz', hemd: '#e3a52f', muster: '#a83c26', hut: 'stroh', bart: 'dunkel' };
const HAI = { haut: '#e2ad7c', haar: '#1c1a1c', frisur: 'kurz', hemd: '#3b2a26', muster: '#c9962f', brille: 'sonne', bart: 'dunkel' };

const FARBPFAD = {
  herz: '<path d="M10 19C2 12 0 9 0 5.500a5 5 0 0 1 10-1 5 5 0 0 1 10 1C20 9 18 12 10 19Z"/>',
  karo: '<path d="m10 0 8 10-8 10-8-10Z"/>',
  pik: '<path d="M10 0c8 8 10 10 10 13.500a4.600 4.600 0 0 1-8.500 2L14 20H6l2.500-4.500a4.600 4.600 0 0 1-8.500-2C0 10 2 8 10 0Z"/>',
  kreuz: '<path d="M10 0a4.700 4.700 0 0 1 3.600 7.800 4.700 4.700 0 1 1-2.100 7.200L14 20H6l2.500-5a4.700 4.700 0 1 1-2.100-7.200A4.700 4.700 0 0 1 10 0Z"/>',
};
const FARBWORT = { herz: 'Herz', karo: 'Karo', pik: 'Pik', kreuz: 'Kreuz' };
const BILDWORT = { A: 'Ass', B: 'Bube', D: 'Dame', K: 'König' };
const AUGEN = { 2: [[1, 0], [1, 4]], 3: [[1, 0], [1, 2], [1, 4]], 4: [[0, 0], [2, 0], [0, 4], [2, 4]], 5: [[0, 0], [2, 0], [1, 2], [0, 4], [2, 4]],
  6: [[0, 0], [2, 0], [0, 2], [2, 2], [0, 4], [2, 4]], 7: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [0, 4], [2, 4]], 8: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [1, 3], [0, 4], [2, 4]],
  9: [[0, 0], [2, 0], [0, 1.330], [2, 1.330], [1, 2], [0, 2.670], [2, 2.670], [0, 4], [2, 4]], 10: [[0, 0], [2, 0], [1, 0.670], [0, 1.330], [2, 1.330], [0, 2.670], [2, 2.670], [1, 3.330], [0, 4], [2, 4]] };
function hofkarte(b, f, farbe) {
  const krone = b === 'K' ? '<path d="m36 30-4-16 9 7 9-11 9 11 9-7-4 16Z" fill="#e3b13c"/><circle cx="50" cy="19" r="2.500" fill="#b9372a"/>'
    : b === 'D' ? '<path d="M37 30c-2-8 4-15 13-15s15 7 13 15Z" fill="#e3b13c"/><circle cx="50" cy="12" r="3.500" fill="#b9372a"/>' : '<path d="M34 30c0-12 8-16 20-15 8 1 14 6 12 12Z" fill="#2f6d7c"/><path d="M62 18c6-8 10-8 13-6-3 5-7 8-12 9Z" fill="#e3b13c"/>';
  const haar = b === 'D' ? '<path d="M35 30c-5 14-4 24 0 30h30c4-6 5-16 0-30Z" fill="#7a4320"/>' : '<path d="M36 30c-3 8-3 14 0 20h28c3-6 3-12 0-20Z" fill="#7a4320"/>';
  const kinn = b === 'K' ? '<path d="M40 42c4 4 16 4 20 0 1 12-5 18-10 18s-11-6-10-18Z" fill="#7a4320"/>' : '';
  return `<g id="h">${haar}<path d="M22 70c1-10 12-15 28-15s27 5 28 15Z" fill="${farbe}"/><path d="m40 55 10 15 10-15" fill="#f3e3bd"/><path d="M39 30h22v13c0 9-5 13-11 13s-11-4-11-13Z" fill="#efc59b"/>${kinn}
    <path d="M44 38h.100M56 38h.100" stroke-width="3.400"/><path d="M50 38v6h-2M46 49c3 1.500 5 1.500 8 0" stroke-width="1.600"/>${krone}<path d="M27 70c0-5 2-8 5-10M73 70c0-5-2-8-5-10" stroke="#e3b13c"/></g>`;
}
function karte(nr, verdeckt = false) {
  if (verdeckt) return el('div', { klasse: 'gs-karte gs-karte-zu', role: 'img', 'aria-label': 'Verdeckte Karte' });
  const { farbe, bild: b } = karteVon(nr), rot = farbe === 'herz' || farbe === 'karo', f = rot ? '#b5281f' : '#221a16';
  const zeichen = (x, y, g, kopf) => `<g transform="translate(${x} ${y}) ${kopf ? 'rotate(180)' : ''} scale(${g / 20}) translate(-10 -10)" fill="${f}" stroke="none">${FARBPFAD[farbe]}</g>`;
  const ecke = `<text x="12" y="20" text-anchor="middle" font-size="${b === '10' ? 17 : 20}" font-weight="700" font-family="Georgia,serif" fill="${f}" stroke="none"${b === '10' ? ' letter-spacing="-2"' : ''}>${b}</text>${zeichen(12, 31, 13)}`;
  let mitte;
  if (b === 'A') mitte = zeichen(50, 70, 44);
  else if (AUGEN[b]) mitte = AUGEN[b].map(([x, y]) => zeichen(30 + x * 20, 26 + y * 22, 19, y > 2)).join('');
  else mitte = `<rect x="22" y="12" width="56" height="116" fill="#fdf5df" stroke="${f}" stroke-width="1.200"/><g stroke-width="1.800">${hofkarte(b, farbe, f)}<g transform="rotate(180 50 70)">${hofkarte(b, farbe, f)}</g></g>${zeichen(31, 22, 11)}${zeichen(69, 118, 11, true)}`;
  const e = el('div', { klasse: 'gs-karte', role: 'img', 'aria-label': `${FARBWORT[farbe]} ${BILDWORT[b] ?? b}` });
  e.innerHTML = svg('0 0 100 140', `${mitte}${ecke}<g transform="rotate(180 50 70)">${ecke}</g>`);
  return e;
}

// ---------- Laden ----------
class Laden {
  constructor(rahmen) {
    this.r = rahmen; this.phase = 'bereit'; this.kunde = null; this.bedient = 0; this.pause = 0; this.nummer = 0;
    this.name = 'Eckladen'; this.toepfe = ['bank']; this.hinweis = '';
    this.figur = el('div', { klasse: 'gs-kunde' });
    this.blase = el('div', { klasse: 'gs-blase', 'aria-live': 'polite' });
    this.geduld = el('div', { klasse: 'gs-geduld' }, el('i'));
    this.uhr = el('div', { klasse: 'gs-ladenuhr' });
    this.kasse = el('div', { klasse: 'gs-kasse' }, el('small', {}, 'Verdient'), this.betrag = el('b', {}, '0 $'));
    this.zettel = el('div', { klasse: 'gs-zettel gs-papier' });
    this.waren = el('div', { klasse: 'gs-waren' }, Object.keys(WAREN).map((id, i) =>
      el('button', { type: 'button', klasse: 'gs-ware', 'data-ware': id, onclick: () => this.gib(id) }, ware(id), el('span', {}, WAREN[id][0]), el('kbd', {}, String(i + 1)))));
    this.wurzel = el('div', { klasse: 'gs-laden' },
      el('div', { klasse: 'gs-ladenraum' }, bild(LADENBILD, 'gs-ladenbild'), el('div', { klasse: 'gs-markise' }), this.uhr, this.kasse, this.figur, this.blase),
      el('div', { klasse: 'gs-theke' }, this.geduld, this.waren), this.zettel);
    this.zeigeZettel();
  }
  zeigeZettel(ende = null) {
    this.zettel.hidden = false; this.blase.hidden = true; this.geduld.classList.add('gs-aus'); this.figur.replaceChildren();
    this.wurzel.classList.add('gs-wartet');
    for (const k of this.waren.children) k.disabled = true;
    this.zettel.replaceChildren(...(ende ? [
      el('h2', {}, 'Feierabend'),
      el('dl', { klasse: 'gs-bon' }, el('dt', {}, 'Bediente Kunden'), el('dd', {}, String(this.bedient)), el('dt', {}, 'Lohn und Trinkgeld'), el('dd', {}, geld(ende.verdient))),
      el('p', {}, this.bedient >= 9 ? 'Die Chefin nickt. Das macht sie sonst nie.' : this.bedient ? 'Die Chefin zählt nach. Es stimmt.' : 'Die Kunden haben sich gegenseitig bedient.'),
    ] : [
      el('h2', {}, 'Aushilfe gesucht'),
      el('p', {}, 'Eine Schicht dauert 40 Sekunden. Gib den Kunden, was in ihrer Sprechblase steht. Der Lohn ist sicher, schnelle Hände bekommen Trinkgeld. Beides landet auf der Bank.'),
    ]), this.startknopf = knopf(ende ? 'Noch eine Schicht' : 'Schürze an', () => this.beginne(), 'gs-haupt'));
    if (ende) this.startknopf.focus({ preventScroll: true });
  }
  beginne() {
    const e = this.r.befehl('arbeiten', {});
    if (!e.ok) return;
    this.bedient = 0; this.nummer = 0; this.verdient = 0; this.pause = performance.now() + 300; this.kunde = null; this.fortsetzen();
  }
  fortsetzen() {
    this.phase = 'arbeit'; this.zettel.hidden = true; this.wurzel.classList.remove('gs-wartet');
    for (const k of this.waren.children) k.disabled = false;
    this.waren.firstChild.focus({ preventScroll: true });
  }
  neuerKunde() {
    const anzahl = this.nummer < 2 ? 1 : this.nummer < 6 ? 1 + Math.round(Math.random()) : 2 + Math.round(Math.random());
    const ids = Object.keys(WAREN).sort(() => Math.random() - 0.5).slice(0, anzahl);
    this.nummer++;
    this.kunde = { aussehen: zufallskunde(), offen: ids, seit: performance.now(), zeit: 4500 + anzahl * 1800, strafe: 0 };
    this.figur.className = 'gs-kunde gs-kommt';
    this.figur.replaceChildren(bild(bueste(this.kunde.aussehen)));
    this.blase.hidden = false; this.geduld.classList.remove('gs-aus');
    this.blase.className = 'gs-blase';
    this.blase.replaceChildren(...ids.map(id => el('span', { klasse: 'gs-wunsch', 'data-wunsch': id }, ware(id), el('span', { klasse: 'gs-nurlesen' }, WAREN[id][0]))));
  }
  gib(id) {
    const k = this.kunde;
    if (this.phase !== 'arbeit' || !k) return;
    const taste = this.waren.querySelector(`[data-ware="${id}"]`);
    if (!k.offen.includes(id)) {
      k.strafe += 1200; this.ruck(this.blase, 'gs-falsch'); this.ruck(taste, 'gs-falsch');
      return;
    }
    k.offen = k.offen.filter(w => w !== id);
    this.blase.querySelector(`[data-wunsch="${id}"]`).classList.add('gs-erledigt');
    this.ruck(taste, 'gs-gegeben');
    if (k.offen.length) return;
    const anteil = (performance.now() - k.seit + k.strafe) / k.zeit;
    this.bedient++;
    const punkte = anteil < 0.35 ? 3 : anteil < 0.65 ? 2 : 1;
    this.r.befehl('trinkgeld', { punkte }, true);
    this.gehe(['', 'Danke.', 'Danke, das ging fix!', 'Wow, stimmt so!'][punkte], 'froh');
  }
  gehe(text, laune) {
    const k = this.kunde; this.kunde = null; this.pause = performance.now() + 620;
    this.figur.replaceChildren(bild(bueste(k.aussehen, laune)));
    this.blase.replaceChildren(el('span', { klasse: 'gs-dank' }, text));
    this.geduld.classList.add('gs-aus');
    setTimeout(() => { if (!this.kunde) this.figur.className = 'gs-kunde gs-geht'; }, 380);
  }
  ruck(e, klasse) { e.classList.remove(klasse); void e.offsetWidth; e.classList.add(klasse); }
  takt(imp) {
    const s = imp.schicht;
    if (this.phase === 'bereit' && s) this.fortsetzen();
    if (this.phase !== 'arbeit') return;
    if (!s) { this.phase = 'bereit'; this.kunde = null; this.zeigeZettel({ verdient: this.verdient ?? 0 }); return; }
    this.verdient = Math.round((s.verdient ?? 0) + (s.trinkgeld ?? 0));
    setzeText(this.uhr, `${Math.max(0, Math.ceil(s.rest))} s`);
    setzeText(this.betrag, geld(this.verdient));
    const t = performance.now();
    if (!this.kunde) { if (t > this.pause) this.neuerKunde(); return; }
    const rest = 1 - (t - this.kunde.seit + this.kunde.strafe) / this.kunde.zeit;
    this.geduld.firstChild.style.transform = `scaleX(${Math.max(0, rest)})`;
    this.geduld.classList.toggle('gs-knapp', rest < 0.35);
    if (rest <= 0) this.gehe('Dann eben nicht.', 'sauer');
  }
  taste(e) { const w = Object.keys(WAREN)[Number(e.key) - 1]; if (w && this.phase === 'arbeit') { this.gib(w); return true; } }
  schluss(imp) { if (imp.schicht) this.r.befehl('schichtAbbrechen', {}); }
}
const regal = (y, dinge) => `<path d="M0 ${y}h800v14H0Z" fill="#8a5630"/><path d="M0 ${y + 14}h800v8H0Z" fill="#4a2b15" stroke="none" opacity=".5"/>${dinge}`;
const dosen = (x, y, n, f1, f2) => Array.from({ length: n }, (_, i) => `<path d="M${x + i * 34} ${y - 44}h28v44h-28Z" fill="${f1}"/><path d="M${x + i * 34} ${y - 31}h28v18h-28Z" fill="${f2}" stroke-width="1.600"/>`).join('');
const flaschen = (x, y, n, f) => Array.from({ length: n }, (_, i) => `<path d="M${x + i * 26} ${y}v-34l6-10v-16h8v16l6 10v34Z" fill="${f}"/><path d="M${x + 1 + i * 26} ${y - 26}h18v13h-18Z" fill="#f2e2b8" stroke-width="1.400"/>`).join('');
const LADENBILD = svg('0 0 800 400', `<g stroke-width="2.200"><path d="M0 0h800v400H0Z" fill="#5f9c97" stroke="none"/><path d="M0 250h800v150H0Z" fill="#f0dfb6" stroke="none"/><path d="M0 250h800v12H0Z" fill="#8a5630"/><g stroke="#cdb47e" stroke-width="2">${Array.from({ length: 21 }, (_, i) => `<path d="M${i * 40} 262v138"/>`).join('')}</g><path d="M24 284h118v84H24Z" fill="#2c3a34" stroke="#6b3d1c" stroke-width="6"/><path d="M40 304h48M40 320h66M40 336h40M40 352h58M118 304h10M118 320h10M118 336h10M118 352h10" stroke="#efe6cd" stroke-width="3"/><path d="M640 292h132v108H640Z" fill="#b8793f"/><path d="M640 326h132M640 360h132" stroke-width="2"/><g fill="#e08a2c"><circle cx="664" cy="284" r="14"/><circle cx="692" cy="282" r="14"/><circle cx="720" cy="284" r="14"/><circle cx="748" cy="283" r="14"/><circle cx="678" cy="266" r="14"/><circle cx="706" cy="264" r="14"/><circle cx="734" cy="267" r="14"/></g>
  <g stroke="#4a837e" stroke-width="2">${Array.from({ length: 20 }, (_, i) => `<path d="M${i * 42} 0v250"/>`).join('')}</g>
  ${regal(120, dosen(20, 120, 6, '#c9482f', '#f3e3bd') + flaschen(238, 120, 3, '#3d7a4d') + dosen(560, 120, 3, '#e0a02c', '#fff1cf') + flaschen(676, 120, 4, '#a9572a'))}
  ${regal(226, flaschen(16, 226, 5, '#2f6d7c') + dosen(160, 226, 5, '#e8b54a', '#8c3b22') + dosen(500, 226, 4, '#4c7f9a', '#f3e3bd') + '<path d="M660 226c0-34 20-44 50-44s50 10 50 44Z" fill="#c68a4a"/><path d="m672 200 76 0M666 212h88" stroke="#7a4a1e"/>')}
  <path d="M322 30h156v96H322Z" fill="#ffd98a"/><circle cx="438" cy="64" r="13" fill="#fff3c9" stroke="none"/><path d="M322 88h156v38H322Z" fill="#3f8f95" stroke="none"/><path d="M340 98h26M420 106h34M376 112h20" stroke="#a9d8d0" stroke-width="2"/><path d="M352 92h40l-7 11h-27Z" fill="#c9402f" stroke-width="1.800"/><path d="M371 90V56l17 32Z" fill="#fff6df" stroke-width="1.800"/><path d="M322 126h156M322 78h156M400 30v96" stroke-width="5" stroke="#7a4a1e"/><path d="M322 30h156v96H322Z" stroke-width="6" stroke="#7a4a1e"/></g>`, 'preserveAspectRatio="xMidYMid slice"');

// ---------- Börse ----------
const RAHMEN = [[10000, '10 s'], [60000, '1 min'], [300000, '5 min'], [900000, '15 min']];
const GRUEN = '#7dffa0', BERNSTEIN = '#ffb93d', ROT = '#ff7d4d', MATT = '#c4984a';
const GROSS = new Set(['pleite', 'hoehenflug']);
const ZEICHEN = {
  riese: '<path d="M12 2 21 5v7c0 5-4 8-9 10-5-2-9-5-9-10V5Z"/>',
  solide: '<path d="M12 7v14M5 13c0 5 3 8 7 8s7-3 7-8M8 10h8"/><circle cx="12" cy="5" r="2.500"/>',
  wechselhaft: '<path d="M2 9c3-5 6-5 9 0s7 5 11 0M2 17c3-5 6-5 9 0s7 5 11 0"/>',
  zock: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.500 8.500h.1M15.500 15.500h.1M12 12h.1M15.500 8.500h.1M8.500 15.500h.1" stroke-width="3"/>',
  garage: '<path d="M3 21V9l9-6 9 6v12M7 21v-9h10v9M7 16h10"/>',
};
const zeichen = art => bild(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${ZEICHEN[art]}</svg>`, 'gs-zeichen');
const GARAGE = '<svg viewBox="0 0 150 62" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M2 58h146M10 58V46h130v12"/><rect x="16" y="18" width="34" height="26" rx="3"/><rect x="58" y="12" width="34" height="32" rx="3"/><rect x="100" y="20" width="34" height="24" rx="3"/><path d="m21 37 7-7 5 4 11-11M63 35h6l4-14 5 18 4-9h6M105 27l8 4 6 6 10 1"/><path d="M52 6c3-4 6 2 9-2M112 14l4-8 4 8" /><path d="M24 50h18M66 50h18M108 50h18"/></svg>';

class Boerse {
  constructor(rahmen, imp) {
    this.r = rahmen; this.aktie = AKTIEN[2].id; this.breite = 60000; this.hebel = 1; this.reiter = 'handel'; this.zeiger = null;
    this.name = 'Börse Puerto Blanco'; this.toepfe = ['bar', 'bank']; this.hinweis = 'Aktien gibt es nur gegen Bankgeld.'; this.gesehen = new Set(); this.muenztopf = 'bank'; this.kleingeld = 100;
    this.band = el('div', { klasse: 'gs-band', 'aria-hidden': 'true' }, this.bandInhalt = el('div'));
    this.knoepfe = AKTIEN.map(a => el('button', { type: 'button', 'data-id': a.id, 'aria-pressed': 'false', onclick: () => this.waehle(a.id) },
      el('b', {}, a.kuerzel), el('span', { klasse: 'gs-aktienname' }, a.name), el('span', { klasse: 'gs-k' }), el('span', { klasse: 'gs-w' }), bild('<svg viewBox="0 0 100 30" preserveAspectRatio="none"><path fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>', 'gs-funke')));
    this.garage = el('button', { type: 'button', 'data-id': 'garage', klasse: 'gs-garagentor', 'aria-pressed': 'false', onclick: () => this.zurGarage() }, el('b', {}, 'Garage'), el('span', {}, 'Computergeld'));
    this.klassen = el('div', { klasse: 'gs-klassen', role: 'group', 'aria-label': 'Arten von Aktien' }, [...Object.entries(KLASSEN).map(([k, x]) => [k, x.wort]), ['garage', 'Garage']].map(([k, wort]) =>
      el('button', { type: 'button', 'data-id': k, 'aria-pressed': 'false', onclick: () => k === 'garage' ? this.zurGarage() : this.waehle(AKTIEN.find(a => a.klasse === k).id) }, zeichen(k), wort === 'Zockerpapier' ? 'Zocker' : wort)));
    this.liste = el('div', { klasse: 'gs-aktien', role: 'group', 'aria-label': 'Aktien' }, Object.entries(KLASSEN).map(([k, x]) => el('div', { klasse: 'gs-gruppe', 'data-klasse': k },
      el('h3', {}, zeichen(k), x.wort), this.knoepfe.filter((_, i) => AKTIEN[i].klasse === k))), el('div', { klasse: 'gs-gruppe gs-gruppe-garage' }, this.garage));
    this.kopf = el('div', { klasse: 'gs-kurskopf' }, el('div', {}, this.titel = el('h2', {}), this.unter = el('small', {})), el('div', { klasse: 'gs-kursgross' }, this.preis = el('b', {}), this.wandel = el('span', {})));
    this.canvas = el('canvas', { tabindex: '0', role: 'img', 'aria-label': 'Kerzenchart' });
    this.zeiten = tafel('gs-zeiten', RAHMEN, b => { this.breite = Number(b); this.zeiger = null; this.male(); markiere(this.zeiten, b); });
    this.lesung = el('output', { klasse: 'gs-lesung' });
    this.reiterleiste = tafel('gs-boersenreiter', [['handel', 'Handeln'], ['depot', 'Depot'], ['anteile', 'Anteile'], ['meldungen', 'Meldungen']], id => { this.reiter = id; this.baueTafel(); });
    this.pult = el('div', { klasse: 'gs-pult' });
    this.wurzel = el('div', { klasse: 'gs-boerse' }, el('div', { klasse: 'gs-geraet' }, this.roehre = el('div', { klasse: 'gs-roehre' }, this.band,
      el('div', { klasse: 'gs-boersenraster' }, this.klassen, this.liste,
        el('div', { klasse: 'gs-chart' }, this.kopf, el('div', { klasse: 'gs-chartleiste' }, this.zeiten, this.lesung), el('div', { klasse: 'gs-leinwand' }, this.canvas), this.eilig = el('div', { klasse: 'gs-eilig' })),
        el('div', { klasse: 'gs-order' }, this.reiterleiste, this.pult))),
    el('div', { klasse: 'gs-typenschild', 'aria-hidden': 'true' }, el('span', {}, 'TELEKURS 84'), el('i'), el('i'), el('i'))));
    const zeige = e => { const k = this.canvas.getBoundingClientRect(); this.zeiger = { x: e.clientX - k.left, y: e.clientY - k.top }; this.male(); };
    this.canvas.addEventListener('pointerdown', zeige);
    this.canvas.addEventListener('pointermove', zeige);
    this.canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { this.zeiger = null; this.male(); } });
    this.groesse = new ResizeObserver(() => this.male());
    this.groesse.observe(this.canvas.parentElement);
    this.imp = imp;
    markiere(this.zeiten, this.breite);
  }
  get zeit() { return jetztVon(this.imp); }
  get saat() { return this.r.saat; }
  // Früherer Kurs in heutigen Aktien
  damals(id, vorMs) {
    // Nach einer Pleite zählt erst der Börsengang der Nachfolgerin
    const z = this.zeit, t = pleiteSeit(id, z - vorMs, z, this.saat) ?? z - vorMs;
    return kurs(id, t, this.saat) * teilung(id, t, z, this.saat);
  }
  firma(id = this.aktie) { return firmenname(id, this.zeit, this.saat); }
  position(id = this.aktie) { const p = this.imp.depot?.[id]; return p && p.stueck > 0 ? p : null; }
  wert(id, p, k = kurs(id, this.zeit, this.saat)) {
    const hebel = p.hebel ?? 1, einsatz = p.stueck * p.einstand / hebel;
    const gewinn = p.stueck * (k - p.einstand);
    return { einsatz, gewinn, wert: Math.max(0, einsatz + gewinn), anteil: einsatz ? gewinn / einsatz : 0 };
  }
  zurGarage() {
    this.reiter = 'garage'; markiere(this.liste, 'garage'); markiere(this.klassen, 'garage'); this.baueTafel();
    if (getComputedStyle(this.klassen).display !== 'none') this.pult.scrollIntoView({ block: 'start', behavior: ruhig() ? 'auto' : 'smooth' });
  }
  waehle(id) {
    this.aktie = id; this.zeiger = null; this.hebel = Math.min(this.hebel, hebelMax(id)); if (this.reiter === 'garage') this.reiter = 'handel';
    const klasse = AKTIEN.find(a => a.id === id).klasse; markiere(this.liste, id); markiere(this.klassen, klasse);
    for (const g of this.liste.children) g.classList.toggle('gs-offen', g.dataset.klasse === klasse);
    this.baueTafel(); this.frisch(); this.male(); }
  start() {
    this.waehle(this.aktie);
    const z = this.zeit;
    const stuecke = () => [...AKTIEN.map(a => {
      const k = kurs(a.id, z, this.saat), w = k / this.damals(a.id, 3600000) - 1;
      return el('span', {}, `${a.kuerzel} ${kursText(k)} `, el('em', { klasse: w < 0 ? 'gs-runter' : 'gs-rauf' }, `${w < 0 ? '▼' : '▲'} ${prozent(w)}`));
    }), ...nachrichten(z, this.saat, 4).map(n => el('span', { klasse: `gs-bandtext ${GROSS.has(n.art) ? 'gs-bandgross' : ''}` }, GROSS.has(n.art) ? `EXTRABLATT: ${n.text}` : n.text))];
    this.bandInhalt.replaceChildren(...stuecke(), ...stuecke());
  }
  takt(imp) {
    this.imp = imp;
    const s = Math.floor(this.zeit / 1000);
    if (s === this.sekunde) return;
    this.sekunde = s;
    if (s % 60 === 0) this.start();
    this.frisch(); this.male();
    // Erst nach dem Zeichnen merken: Bei einer Pleite ist die Position in der nächsten Sekunde weg
    this.hielt = new Set(AKTIEN.filter(a => this.position(a.id) || imp.finanzen?.anteil?.(a.id)).map(a => a.id));
  }
  funken() {
    for (const e of this.knoepfe) {
      const w = Array.from({ length: 41 }, (_, i) => this.damals(e.dataset.id, (40 - i) * 90000)), t = Math.min(...w), h = Math.max(...w);
      e.querySelector('path').setAttribute('d', w.map((k, i) => `${i ? 'L' : 'M'}${i * 2.5} ${(28 - (k - t) / (h - t || 1) * 26).toFixed(1)}`).join(''));
    }
  }
  frisch() {
    const z = this.zeit;
    if (Math.floor(z / 15000) !== this.funkenZeit) { this.funkenZeit = Math.floor(z / 15000); this.funken(); }
    const neueste = nachrichten(z, this.saat, 12), m = neueste.find(n => GROSS.has(n.art) && z - n.zeit < 300000) ?? neueste[0];
    this.eilig.classList.toggle('gs-eilmeldung', GROSS.has(m?.art));
    for (const n of neueste) if (GROSS.has(n.art) && !this.gesehen.has(n.aktie + n.zeit)) { this.gesehen.add(n.aktie + n.zeit); if (z - n.zeit < 60000) this.extrablatt(n); }
    setzeText(this.eilig, m ? `${uhrzeit(m.zeit)}  ${m.text}` : 'Keine Meldungen.');
    for (const e of this.knoepfe) {
      const k = kurs(e.dataset.id, z, this.saat), w = k / this.damals(e.dataset.id, 3600000) - 1;
      setzeText(e.children[1], this.firma(e.dataset.id)); setzeText(e.children[2], kursText(k)); setzeText(e.children[3], prozent(w));
      e.children[3].className = `gs-w ${w < 0 ? 'gs-runter' : 'gs-rauf'}`;
      e.classList.toggle('gs-besitzt', !!this.position(e.dataset.id));
    }
    const a = AKTIEN.find(x => x.id === this.aktie), k = kurs(a.id, z, this.saat), w = k / this.damals(a.id, 3600000) - 1;
    const neu = pleiteSeit(a.id, z - 3600000, z, this.saat);
    setzeText(this.titel, this.firma());
    setzeText(this.unter, `${a.kuerzel} · ${a.branche} · ${klasseVon(a.id).wort}`);
    setzeText(this.preis, `${kursText(k)} $`);
    setzeText(this.wandel, `${prozent(w)} ${neu ? `seit ${uhrzeit(neu)}, neu` : 'in 1 h'}`); this.wandel.className = w < 0 ? 'gs-runter' : 'gs-rauf';
    this.frischePult?.(k);
  }
  // Pleite und Höhenflug kommen als Sonderausgabe der Zeitung
  extrablatt(n) {
    this.blatt?.remove(); clearTimeout(this.blattUhr);
    const pleite = n.art === 'pleite', a = AKTIEN.find(x => x.id === n.aktie), weg = () => { clearTimeout(this.blattUhr); this.blatt?.remove(); this.blatt = null; };
    const hatte = this.hielt?.has(n.aktie);
    this.blatt = el('article', { klasse: `gs-extrablatt ${pleite ? '' : 'gs-jubel'}`, role: 'alert' },
      el('p', { klasse: 'gs-extrakopf' }, 'Extrablatt'), el('small', {}, `${uhrzeit(n.zeit)} · ${a.branche} · 25 Centavos`), el('h2', {}, n.text),
      bild(pleite ? '<svg viewBox="0 0 200 60"><path d="M4 12l22 8 18-7 22 14 20-3 24 20 20 2 24 10h42" fill="none" stroke="#a3281c" stroke-width="5" stroke-linejoin="round"/><path d="M4 57h192" stroke="#33200f" stroke-width="2"/></svg>'
        : '<svg viewBox="0 0 200 60"><path d="M4 52l26-3 22 2 24-6 20 2 24-9 20-4 20-24 34-8" fill="none" stroke="#2f7a3e" stroke-width="5" stroke-linejoin="round"/><path d="M4 57h192" stroke="#33200f" stroke-width="2"/></svg>', 'gs-extrabild'),
      el('p', {}, pleite ? `Die Aktien sind nichts mehr wert. ${hatte ? 'Auch deine.' : 'Du hattest keine.'} Eine Nachfolgerin geht billig an die Börse.` : `Das ${zahl(n.faktor)}-Fache in ${n.minuten} Minuten. ${hatte ? 'Und du hast welche.' : 'Leider ohne dich.'}`),
      el('div', { klasse: 'gs-extrataten' }, knopf('Zum Chart', () => { weg(); this.waehle(n.aktie); }), knopf('Weglegen', weg)));
    this.roehre.append(this.blatt);
    this.blattUhr = setTimeout(weg, 14000);
  }
  baueTafel() {
    markiere(this.reiterleiste, this.reiter);
    this.frischePult = null;
    this.pult.replaceChildren(...this[`pult_${this.reiter}`]());
    if (this.frischePult) this.frischePult(kurs(this.aktie, this.zeit, this.saat));
  }
  pult_handel() {
    const bank = () => Math.max(0, Math.floor(this.imp.konto?.bank ?? 0));
    const feld = el('input', { klasse: 'gs-eingabe', type: 'number', inputmode: 'numeric', min: '1', step: '1', value: String(Math.max(1, Math.floor(bank() / 4))), 'aria-label': 'Betrag in Dollar', oninput: () => this.frisch() });
    const schnell = el('div', { klasse: 'gs-schnell' }, [[0.1, '10 %'], [0.25, '25 %'], [0.5, '50 %'], [1, 'Alles']].map(([t, n]) => knopf(n, () => { feld.value = String(Math.floor(bank() * t)); this.frisch(); }, 'gs-klein')));
    const hebel = tafel('gs-hebel', Object.keys(HEBEL).map(h => [h, h === '1' ? 'ohne' : `${h}x`]), h => { this.hebel = Number(h); markiere(hebel, h); this.frisch(); });
    markiere(hebel, this.hebel);
    const warnung = el('p', { klasse: 'gs-klein-text' }), hinweis = { riese: `Zahlt ${prozent(KLASSEN.riese.dividende * TAG / 3600, 2).slice(1)} Dividende je Spieltag. Reich wird man hier nicht.`, solide: 'Hebel bis 5x.', wechselhaft: 'Kann sich verdoppeln oder pleitegehen. Hebel bis 2x.', zock: 'Geht oft pleite, dann ist alles weg. Kein Hebel.' };
    const kaufen = knopf('Kaufen', () => { if (this.r.befehl('aktieKaufen', { id: this.aktie, betrag: Math.floor(Number(feld.value)), hebel: this.hebel }).ok) this.nachHandel(); }, 'gs-kauf');
    const lage = el('div', { klasse: 'gs-lage' });
    const verkauf = el('div', { klasse: 'gs-schnell' }, [[0.25, '25 %'], [0.5, '50 %'], [1, 'Alles']].map(([t, n]) => knopf(n, () => { if (this.r.befehl('aktieVerkaufen', { id: this.aktie, anteil: t }).ok) this.nachHandel(); }, 'gs-klein gs-verkauf', { 'aria-label': `${n} verkaufen` })));
    this.frischePult = k => {
      const b = Math.floor(Number(feld.value)), p = this.position(), mindestens = Math.max(10, HEBEL[this.hebel]);
      // Nachkaufen geht nur mit demselben Hebel
      if (p && this.hebel !== p.hebel) { this.hebel = p.hebel; markiere(hebel, p.hebel); }
      for (const h of hebel.children) h.disabled = Number(h.dataset.id) > hebelMax(this.aktie) || !!p && Number(h.dataset.id) !== p.hebel;
      kaufen.disabled = !(b >= mindestens) || b > bank();
      setzeText(kaufen, b > bank() ? 'So viel liegt nicht auf der Bank' : b >= mindestens ? `Für ${geld(b)} kaufen` : `Mindestens ${geld(mindestens)}`);
      setzeText(warnung, this.hebel === 1 ? `Gebühr ${prozent(spanne(this.aktie), 2).slice(1)} je Kauf und Verkauf. ${hinweis[AKTIEN.find(a => a.id === this.aktie).klasse]}`
        : `Bewegt sich ${this.hebel}-mal so stark, kostet ${prozent((this.hebel - 1) * HEBELZINS).slice(1)} vom Einsatz je Spieltag. Fällt der Kurs auf etwa ${kursText(k * (1 - 0.9 / this.hebel))} $, wird verkauft und fast alles ist weg.`);
      warnung.classList.toggle('gs-warnt', this.hebel > 1);
      verkauf.hidden = !p;
      if (!p) { lage.replaceChildren(el('p', { klasse: 'gs-klein-text' }, 'Du hältst hier noch nichts.')); return; }
      const w = this.wert(this.aktie, p, k), rauf = w.gewinn >= 0;
      lage.replaceChildren(el('dl', {}, el('dt', {}, 'Einstand'), el('dd', {}, `${kursText(p.einstand)} $${(p.hebel ?? 1) > 1 ? ` · ${p.hebel}x` : ''}`),
        el('dt', {}, 'Wert'), el('dd', {}, geld(w.wert)), el('dt', {}, rauf ? 'Gewinn' : 'Verlust'), el('dd', { klasse: rauf ? 'gs-rauf' : 'gs-runter' }, `${geld(w.gewinn)} (${prozent(w.anteil)})`)));
    };
    return [el('h3', {}, 'Kaufen'), el('label', { klasse: 'gs-betragzeile' }, feld, el('span', {}, '$')), schnell, el('div', { klasse: 'gs-hebelzeile' }, el('span', {}, 'Hebel'), hebel), warnung, kaufen, el('h3', {}, 'Deine Position'), lage, verkauf];
  }
  nachHandel() { this.r.kontoZeigen(); this.frisch(); this.male(); }
  pult_depot() {
    const eintraege = () => AKTIEN.filter(a => this.position(a.id));
    const tabelle = el('div', { klasse: 'gs-depot' });
    let stand = null;
    this.frischePult = () => {
      const da = eintraege(), schluessel = da.map(a => a.id).join();
      if (stand !== schluessel) {
        stand = schluessel;
        tabelle.replaceChildren(...(da.length ? [...da.map(a => el('button', { type: 'button', 'data-id': a.id, onclick: () => { this.reiter = 'handel'; this.waehle(a.id); } },
          el('b', {}, a.kuerzel), el('span'), el('span'))), el('p', { klasse: 'gs-summe' })] : [el('p', { klasse: 'gs-klein-text' }, 'Dein Depot ist leer. Such dir links eine Firma aus.')]));
      }
      let summe = 0, gewinn = 0;
      for (const e of tabelle.querySelectorAll('button')) {
        const w = this.wert(e.dataset.id, this.position(e.dataset.id)); summe += w.wert; gewinn += w.gewinn;
        setzeText(e.children[1], geld(w.wert)); setzeText(e.children[2], `${w.gewinn >= 0 ? '+' : ''}${geld(w.gewinn)}`);
        e.children[2].className = w.gewinn < 0 ? 'gs-runter' : 'gs-rauf';
      }
      const s = tabelle.querySelector('.gs-summe');
      if (s) setzeText(s, `Zusammen ${geld(summe)}, ${gewinn < 0 ? 'Verlust' : 'Gewinn'} ${geld(Math.abs(gewinn))}`);
    };
    return [el('h3', {}, 'Depot'), tabelle];
  }
  pult_anteile() {
    const f = () => this.imp.finanzen?.firma?.(this.aktie);
    if (!f()) return [el('h3', {}, 'Beteiligung'), el('p', { klasse: 'gs-klein-text' }, 'Der Notar hat heute geschlossen.')];
    const meiner = el('b'), balken = el('div', { klasse: 'gs-anteilbalken' }, el('i'), el('u', { stil: { left: '10%' } }), el('u', { stil: { left: '51%' } }));
    const marken = el('div', { klasse: 'gs-marken', 'aria-hidden': 'true' }, el('span', { stil: { left: '10%' } }, '10 %'), el('span', { stil: { left: '51%' } }, '51 %'));
    const daten = el('dl'), text = el('p', { klasse: 'gs-klein-text' }), kaufen = el('div', { klasse: 'gs-anteilkauf' }), rest = el('div', { klasse: 'gs-anteilrest' }), grenze = el('p', { klasse: 'gs-klein-text' });
    const preis = el('b', { klasse: 'gs-firmenpreis' }), urteil = el('p', { klasse: 'gs-urteil' }), bild3 = bild('<svg viewBox="0 0 200 54" preserveAspectRatio="none"><path class="gs-mittel" vector-effect="non-scaling-stroke"/><path class="gs-verlaufslinie" vector-effect="non-scaling-stroke"/></svg>', 'gs-preisbild'), spannweite = el('p', { klasse: 'gs-spannweite' }, el('span'), el('span'));
    const handle = (typ, d) => { if (this.r.befehl(typ, { id: this.aktie, ...d }).ok) { this.r.kontoZeigen(); this.frisch(); } };
    // Preis der ganzen Firma in den letzten 3 Tagen, nach einer Pleite nur der Nachfolgerin
    let verlauf = null;
    const rueckblick = wert => {
      const z = this.zeit, viertel = Math.floor(z / 900000), jetzt = marktwert(this.aktie, z, this.saat), je = wert / jetzt;
      if (verlauf?.viertel !== viertel) {
        const von = pleiteSeit(this.aktie, z - 3 * 86400000, z, this.saat) ?? z - 3 * 86400000;
        verlauf = { viertel, neu: z - von < 3 * 86400000 - 1000 ? von : null, w: Array.from({ length: 72 }, (_, i) => marktwert(this.aktie, von + (z - von) * i / 72, this.saat)) };
      }
      const w = [...verlauf.w, jetzt], t = Math.min(...w), h = Math.max(...w), mittel = w.reduce((a, b) => a + b, 0) / w.length, y = k => (50 - (k - t) / (h - t || 1) * 46).toFixed(1), ab = jetzt / mittel - 1;
      bild3.querySelector('.gs-verlaufslinie').setAttribute('d', w.map((k, i) => `${i ? 'L' : 'M'}${(i * 200 / 72).toFixed(1)} ${y(k)}`).join(''));
      bild3.querySelector('.gs-mittel').setAttribute('d', `M0 ${y(mittel)}H200`);
      setzeText(preis, geldKurz(wert));
      const seit = verlauf.neu ? `im Mittel seit dem Börsengang (${new Date(verlauf.neu).toLocaleDateString('de-DE', { weekday: 'short' })} ${uhrzeit(verlauf.neu)})` : 'im Mittel der letzten 3 Tage';
      setzeText(urteil, Math.abs(ab) < 0.02 ? `So teuer wie ${seit}.` : `${prozent(Math.abs(ab), 0).slice(1)} ${ab < 0 ? 'billiger' : 'teurer'} als ${seit}.`);
      urteil.className = `gs-urteil ${Math.abs(ab) < 0.02 ? '' : ab < 0 ? 'gs-rauf' : 'gs-runter'}`;
      setzeText(spannweite.children[0], `tief ${geldKurz(t * je)}`); setzeText(spannweite.children[1], `hoch ${geldKurz(h * je)}`);
    };
    this.frischePult = () => {
      const x = f(), bank = this.imp.konto?.bank ?? 0, heute = x.heute ?? 5;
      rueckblick(x.wert);
      setzeText(meiner, `${x.anteil} % gehören dir`);
      balken.firstChild.style.width = `${x.anteil}%`;
      daten.replaceChildren(el('dt', {}, 'Noch zu haben'), el('dd', {}, `${x.frei} %`), el('dt', {}, 'Ausschüttung'), el('dd', {}, x.zahltAus === false ? 'keine' : x.anteil >= 10 ? `etwa ${geld(x.erwartetAmTag)} am Tag` : 'ab 10 %'));
      setzeText(text, `${x.anteil >= 51 ? 'Die Firma gehört dir' : 'Ab 51 % gehört dir die Firma'}: ${x.bonusText}. Geht sie pleite, sind alle Anteile weg.`);
      setzeText(grenze, heute ? `Heute noch höchstens ${heute} %. Je mehr vergeben ist, desto teurer.` : 'Für heute ausverkauft. Morgen gibt es wieder bis zu 5 %.');
      const angebote = [...new Set([1, 2, heute])].filter(m => m >= 1 && m <= heute).sort((a, b) => a - b);
      const preise = angebote.map(m => [m, Bankregeln.uebernahmepreis?.(x.wert, 100 - x.frei, m)]);
      const retten = x.anteil >= 51 && (x.wackelt || x.rettung);
      const zeile = `${preise.map(([m, pr]) => `${m}:${pr > bank}`).join()}|${x.teilhaber.map(t => t.name + t.anteil).join()}|${x.anteil}|${heute}|${retten && (x.rettung ? 'da' : bank >= x.rettungsBedarf)}`;
      if (zeile !== this.anteilZeile) {
        this.anteilZeile = zeile;
        kaufen.replaceChildren(...preise.map(([m, pr]) => el('button', { type: 'button', klasse: 'gs-knopf gs-klein', disabled: pr > bank, onclick: () => handle('anteilKaufen', { anteil: m }) }, el('b', {}, `+${m} %`), el('span'))));
        const viel = t => Math.min(5, heute, t.anteil);
        rest.replaceChildren(...x.teilhaber.map(t => el('div', { klasse: 'gs-teilhaber' }, el('span', {}, `${BANDENNAMEN[t.name] ?? String(t.name).slice(0, 24)}: ${t.anteil} %`),
          x.anteil >= 25 && t.anteil < x.anteil && viel(t) ? knopf(`${viel(t)} % abnehmen`, () => handle('anteilAbkaufen', { von: t.name, anteil: viel(t) }), 'gs-klein') : null)),
          retten ? el('div', { klasse: 'gs-rettung' }, el('b', {}, 'Die Firma wackelt'), el('p', {}, x.rettung ? `Dein Rettungsgeld von ${geld(x.rettung.betrag)} liegt bis ${uhrzeit(x.rettung.bis)} bereit.` : 'Mit Rettungsgeld behältst du bei einer Pleite deine Anteile, mit 90 % Chance. Bleibt sie 2 Stunden stehen, kommt die Hälfte zurück.'),
            x.rettung ? null : knopf(`Für ${geld(x.rettungsBedarf)} retten`, () => handle('firmaRetten', { betrag: f().rettungsBedarf }), 'gs-klein', { disabled: bank < x.rettungsBedarf })) : '',
          x.anteil ? knopf('Alle Anteile verkaufen', () => handle('anteilVerkaufen', { anteil: f().anteil }), 'gs-klein gs-verkauf') : '');
      }
      preise.forEach(([, pr], i) => setzeText(kaufen.children[i].lastChild, geldKurz(pr)));
    };
    this.anteilZeile = null;
    return [el('h3', {}, 'Die ganze Firma kostet'), preis, urteil, bild3, spannweite, meiner, balken, marken, daten, text, kaufen, grenze, rest];
  }
  // Die Ecke für den schnellen Zufall: klein, wild, mit offenen Grenzen
  pult_garage() {
    const R = KRYPTO_REGELN, lage = id => kryptoLage(this.imp.krypto, id, this.zeit, this.saat);
    const rest = el('p', { klasse: 'gs-klein-text' });
    const topf = tafel('gs-topfwahl', [['bar', 'bar'], ['bank', 'vom Konto']], t => { this.muenztopf = t; markiere(topf, t); this.frisch(); });
    const menge = tafel('gs-topfwahl', [[25, '25 $'], [100, '100 $'], [500, '500 $'], [1000, '1.000 $']], n => { this.kleingeld = Number(n); markiere(menge, n); this.frisch(); });
    markiere(topf, this.muenztopf); markiere(menge, this.kleingeld);
    const handle = (typ, d) => { if (this.r.befehl(typ, d).ok) { this.r.kontoZeigen(); this.frisch(); } };
    const karten = KRYPTO.map(({ id, name, kuerzel }) => {
      const kursfeld = el('b'), haelt = el('p'), linie = bild('<svg viewBox="0 0 200 40" preserveAspectRatio="none"><path vector-effect="non-scaling-stroke"/></svg>', 'gs-muenzlinie');
      const kaufen = knopf('', () => handle('kryptoKaufen', { id, betrag: this.einsatz(lage(id)), zahlart: this.muenztopf }), 'gs-klein gs-kauf');
      const halb = knopf('Halb verkaufen', () => handle('kryptoVerkaufen', { id, anteil: 0.5 }), 'gs-klein gs-verkauf'), alles = knopf('Ganz verkaufen', () => handle('kryptoVerkaufen', { id, anteil: 1 }), 'gs-klein gs-verkauf');
      const e = el('section', { klasse: 'gs-muenze' }, el('header', {}, el('span', {}, `${name} `, el('small', {}, kuerzel)), kursfeld), linie, haelt, el('div', { klasse: 'gs-muenztaten' }, kaufen, halb, alles));
      const frisch = () => {
        const l = lage(id), z = this.zeit, w = Array.from({ length: 61 }, (_, i) => { const t = z - (60 - i) * 20000; return kryptoKurs(id, t, this.saat) * kryptoTausch(id, t, z, this.saat); });
        const t = Math.min(...w), h = Math.max(...w), v = l.kurs / w[45] - 1, betrag = this.einsatz(l), geldDa = (this.muenztopf === 'bar' ? this.imp.konto?.geld : this.imp.konto?.bank) ?? 0;
        linie.querySelector('path').setAttribute('d', w.map((k, i) => `${i ? 'L' : 'M'}${(i * 200 / 60).toFixed(1)} ${(37 - (k - t) / (h - t || 1) * 34).toFixed(1)}`).join(''));
        setzeText(kursfeld, `${prozent(v, 0)} in 5 min`); kursfeld.className = v < 0 ? 'gs-runter' : 'gs-rauf';
        setzeText(haelt, l.stueck ? `Eingesetzt ${geld(l.bezahlt)}, Verkauf bringt jetzt ${geld(l.wert)}.` : `Höchstens ${geld(l.einsatzMax)} Einsatz.`);
        setzeText(kaufen, l.einsatzMax < 5 ? 'Einsatz voll' : geldDa < betrag ? 'Zu wenig Geld' : `Für ${geld(betrag)} kaufen`);
        kaufen.disabled = l.einsatzMax < 5 || geldDa < betrag;
        halb.hidden = alles.hidden = !l.stueck;
      };
      return { e, frisch };
    });
    this.frischePult = () => {
      const l = lage(KRYPTO[0].id);
      for (const k of karten) k.frisch();
      setzeText(rest, l.satt ? `Der Bastler hat kein Geld mehr. Ab jetzt nur noch Kleingeld, höchstens ${geld(R.klein)} je Münze.` : `Höchstens ${geld(R.einsatz)} je Münze. Mehr als ${geld(R.gewinn)} Gewinn gibt die Garage dir insgesamt nicht her, ${l.gewinn < 0 ? `bisher ${geld(-l.gewinn)} verloren` : `bisher ${geld(l.gewinn)}`}.`);
    };
    return [el('div', { klasse: 'gs-garagenschild' }, bild(GARAGE), el('div', {}, el('h3', {}, 'Computergeld'), el('p', { klasse: 'gs-klein-text' }, 'Ein Mann, drei Heimcomputer. Die Stadt lacht darüber.'))),
      rest, el('div', { klasse: 'gs-hebelzeile' }, menge), ...karten.map(k => k.e), el('div', { klasse: 'gs-hebelzeile' }, el('span', {}, 'Bezahlen'), topf),
      el('p', { klasse: 'gs-klein-text' }, `Aus 100 $ werden in 10 Minuten meist 25 bis 115 $, einmal von zwanzig rund 300 $ oder mehr. Gebühr ${zahl(R.gebuehr * 100)} % je Kauf und Verkauf, große Verkäufe drücken den Kurs.`)];
  }
  einsatz(l) { return Math.max(5, Math.min(this.kleingeld, l.einsatzMax)); }
  pult_meldungen() {
    const liste = el('ol', { klasse: 'gs-meldungen' });
    let kopf = null;
    this.frischePult = () => {
      const m = nachrichten(this.zeit, this.saat, 8);
      if (m[0]?.zeit === kopf) return;
      kopf = m[0]?.zeit;
      liste.replaceChildren(...m.map(n => el('li', {}, el('time', {}, uhrzeit(n.zeit)), el('button', { type: 'button', klasse: GROSS.has(n.art) ? 'gs-eilmeldung' : '', onclick: () => this.waehle(n.aktie) },
        el('b', {}, AKTIEN.find(a => a.id === n.aktie).kuerzel), ` ${n.text} `, n.wandel === null ? null : el('em', { klasse: n.wandel < 0 ? 'gs-runter' : 'gs-rauf' }, prozent(n.wandel))))));
    };
    return [el('h3', {}, 'Fernschreiber'), liste, el('p', { klasse: 'gs-klein-text' }, 'Nicht jede Meldung ist richtig gedeutet, und Gerüchte wissen nie mehr als der Kurs. Die Zahl dahinter stimmt.')];
  }
  male() {
    const kiste = this.canvas.parentElement, B = kiste.clientWidth, H = kiste.clientHeight;
    if (!B || !H) return;
    const dpr = Math.min(2, devicePixelRatio || 1), c = this.canvas.getContext('2d');
    if (this.canvas.width !== Math.round(B * dpr) || this.canvas.height !== Math.round(H * dpr)) { this.canvas.width = Math.round(B * dpr); this.canvas.height = Math.round(H * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, B, H);
    const achse = 58, fuss = 20, volumen = Math.min(46, H * 0.18), b = B - achse, h = H - fuss - volumen - 6;
    const schritt = Math.max(6.5, Math.min(11, b / 70)), platz = Math.floor(b / schritt), z = this.zeit;
    // Lange Kerzen kosten Rechenzeit: in Häppchen, der Chart wächst dabei nach links
    const anzahl = kerzenVorrat(this.aktie, z, platz, this.breite, this.saat);
    clearTimeout(this.rest);
    if (anzahl < platz) this.rest = setTimeout(() => this.male(), 16);
    else this.waermeVor(platz);
    const ks = kerzen(this.aktie, z, anzahl, this.breite, this.saat), p = this.position(), jetzt = ks.at(-1).zu;
    let tief = Math.min(...ks.map(k => k.tief)), hoch = Math.max(...ks.map(k => k.hoch));
    const spann = Math.max(hoch - tief, jetzt * 0.0008);
    // Der Einstand gehört ins Bild, solange er die Kerzen nicht plattdrückt
    if (p && p.einstand > tief - spann * 0.6 && p.einstand < hoch + spann * 0.6) { tief = Math.min(tief, p.einstand); hoch = Math.max(hoch, p.einstand); }
    const rand = (hoch - tief || spann) * 0.08; tief -= rand; hoch += rand;
    const Y = k => 4 + (1 - (k - tief) / (hoch - tief)) * (h - 8), X = i => (i + 0.5) * schritt + (b - anzahl * schritt);
    c.font = '12px "Courier New", ui-monospace, monospace'; c.textBaseline = 'middle';
    const roh = (hoch - tief) / Math.max(3, h / 48), zehner = 10 ** Math.floor(Math.log10(roh)), stufe = [1, 2, 5, 10].map(f => f * zehner).find(s => s >= roh);
    c.lineWidth = 1; c.textAlign = 'left';
    for (let i = Math.max(0, Math.ceil(tief / stufe)); i * stufe < hoch; i++) {
      const k = i * stufe;
      c.strokeStyle = 'rgba(255,185,61,.13)'; c.beginPath(); c.moveTo(0, Math.round(Y(k)) + 0.5); c.lineTo(b, Math.round(Y(k)) + 0.5); c.stroke();
      if (Math.abs(Y(k) - Y(jetzt)) > 14) { c.fillStyle = MATT; c.fillText(kursText(k), b + 6, Y(k)); }
    }
    const jede = Math.max(1, Math.ceil(76 / schritt)); c.textAlign = 'center';
    ks.forEach((k, i) => {
      const nr = Math.round(k.zeit / this.breite);
      if (nr % jede || X(i) < 24 || X(i) > b - 20) return;
      c.strokeStyle = 'rgba(255,185,61,.08)'; c.beginPath(); c.moveTo(Math.round(X(i)) + 0.5, 0); c.lineTo(Math.round(X(i)) + 0.5, H - fuss); c.stroke();
      c.fillStyle = MATT; c.fillText(this.breite < 60000 ? new Date(k.zeit).toLocaleTimeString('de-DE') : uhrzeit(k.zeit), X(i), H - fuss / 2);
    });
    const maxU = Math.max(...ks.map(k => k.umsatz)), kb = Math.max(3, Math.floor(schritt * 0.64));
    ks.forEach((k, i) => {
      const rauf = k.zu >= k.auf, x = Math.round(X(i)), f = rauf ? GRUEN : ROT, u = k.umsatz / maxU * volumen;
      c.fillStyle = f; c.globalAlpha = 0.32; c.fillRect(x - kb / 2, H - fuss - u, kb, u); c.globalAlpha = 1;
      c.fillRect(x - 0.5, Y(k.hoch), 1, Math.max(1, Y(k.tief) - Y(k.hoch)));
      const o = Y(Math.max(k.auf, k.zu)), g = Math.max(1.5, Y(Math.min(k.auf, k.zu)) - o);
      c.fillRect(x - kb / 2, o, kb, g);
      // Steigende Kerzen sind hohl, damit die Richtung nicht nur an der Farbe hängt
      if (rauf && g > 4 && kb > 3) { c.fillStyle = '#0c1a12'; c.fillRect(x - kb / 2 + 1, o + 1, kb - 2, g - 2); }
    });
    const erste = ks[0].zeit, schilder = [];
    for (const n of nachrichten(z, this.saat, 60, z - erste, this.aktie).filter(n => n.wandel !== null)) {
      const i = Math.floor((n.zeit - erste) / this.breite); if (!ks[i]) continue;
      const x = X(i), y = Math.max(8, Y(ks[i].hoch) - 13);
      if (GROSS.has(n.art)) {
        const pleite = n.art === 'pleite', wort = pleite ? 'PLEITE' : 'HÖHENFLUG', breit = c.measureText(wort).width + 10, l = Math.min(b - breit, Math.max(0, x - breit / 2));
        c.fillStyle = pleite ? ROT : GRUEN; c.fillRect(Math.round(x) - 1, 0, 2, H - fuss); schilder.push([wort, l, breit, c.fillStyle]); continue;
      }
      c.fillStyle = BERNSTEIN; c.beginPath(); c.moveTo(x, y + 9); c.lineTo(x - 5, y + 1); c.lineTo(x + 5, y + 1); c.fill();
    }
    const yJetzt = Math.min(h - 8, Math.max(8, Y(jetzt)));
    const linie = (k, farbe, text, strich) => {
      const y = Math.min(h - 8, Math.max(8, Y(k)));
      // Zwei Preisschilder dürfen sich nicht verdecken
      const s = k !== jetzt && Math.abs(y - yJetzt) < 19 ? yJetzt + (y < yJetzt ? -19 : 19) : y;
      c.strokeStyle = farbe; c.setLineDash(strich); c.beginPath(); c.moveTo(0, Math.round(y) + 0.5); c.lineTo(b, Math.round(y) + 0.5); c.stroke(); c.setLineDash([]);
      c.fillStyle = farbe; c.fillRect(b, s - 9, achse, 18); c.fillStyle = '#0c1408'; c.textAlign = 'left'; c.fillText(text, b + 5, s + 1);
    };
    if (p) {
      linie(p.einstand, '#8fd3ff', kursText(p.einstand), [6, 4]);
      c.fillStyle = '#8fd3ff'; c.fillText('Einstand', 6, Math.min(h - 16, Math.max(20, Y(p.einstand))) - 9);
    }
    linie(jetzt, BERNSTEIN, kursText(jetzt), [2, 3]);
    for (const [wort, l, breit, farbe] of schilder) { c.fillStyle = farbe; c.fillRect(l, 2, breit, 18); c.fillStyle = '#0c1408'; c.textAlign = 'left'; c.fillText(wort, l + 5, 12); }
    let k = ks.at(-1);
    if (this.zeiger) {
      const i = Math.min(anzahl - 1, Math.max(0, Math.floor((this.zeiger.x - (b - anzahl * schritt)) / schritt))), y = Math.min(h, Math.max(0, this.zeiger.y));
      k = ks[i];
      c.strokeStyle = 'rgba(255,240,200,.55)'; c.beginPath(); c.moveTo(Math.round(X(i)) + 0.5, 0); c.lineTo(Math.round(X(i)) + 0.5, H - fuss); c.moveTo(0, Math.round(y) + 0.5); c.lineTo(b, Math.round(y) + 0.5); c.stroke();
      c.fillStyle = '#ffeec4'; c.fillRect(b, y - 9, achse, 18); c.fillStyle = '#0c1408'; c.textAlign = 'left'; c.fillText(kursText(tief + (1 - (y - 4) / (h - 8)) * (hoch - tief)), b + 5, y + 1);
    }
    this.kerzenZahl = { anzahl, schritt, b };
    setzeText(this.lesung, `${uhrzeit(k.zeit)}  A ${kursText(k.auf)}  H ${kursText(k.hoch)}  T ${kursText(k.tief)}  S ${kursText(k.zu)}`);
  }
  taste(e) {
    if (document.activeElement !== this.canvas || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const { schritt, b } = this.kerzenZahl, z = this.zeiger ?? { x: b - schritt / 2, y: 60 };
    this.zeiger = { x: Math.min(b - 1, Math.max(0, z.x + (e.key === 'ArrowLeft' ? -schritt : e.key === 'ArrowRight' ? schritt : 0))), y: Math.max(0, z.y + (e.key === 'ArrowUp' ? -8 : e.key === 'ArrowDown' ? 8 : 0)) };
    this.male(); return true;
  }
  // Den 15-Minuten-Chart der gewählten Firma schon einmal ausrechnen, solange niemand wartet
  waermeVor(platz) {
    if (this.warm === this.aktie) return;
    this.warm = this.aktie;
    const weiter = () => { if (this.warm === this.aktie && kerzenVorrat(this.aktie, this.zeit, platz, 900000, this.saat) < platz) this.waermen = setTimeout(weiter, 30); };
    clearTimeout(this.waermen); this.waermen = setTimeout(weiter, 200);
  }
  schluss() { this.groesse.disconnect(); clearTimeout(this.blattUhr); clearTimeout(this.rest); clearTimeout(this.waermen); }
}

// ---------- Kasino ----------
const JETONS = [5, 25, 100, 500, 2500, 10000];
const jetonText = n => n >= 1e6 ? `${zahl(n / 1e6)}M` : n >= 10000 ? `${zahl(n / 1000)}k` : String(n);
class Kasino {
  constructor(rahmen, imp) {
    this.r = rahmen; this.imp = imp; this.name = 'Casino Bahía Real'; this.toepfe = ['bar', 'bank']; this.hinweis = 'Bargeld und Bankgeld zählen. Gewinne gehen auf die Bank.';
    this.jeton = 5; this.einsaetze = new Map(); this.letzte = null; this.laeuft = false; this.verlauf = [];
    this.leiste = tafel('gs-tische', [['roulette', 'Roulette'], ['blackjack', 'Blackjack'], ['automat', 'Automat']], id => this.tisch(id));
    this.raum = el('div', { klasse: 'gs-tisch' });
    this.wurzel = el('div', { klasse: 'gs-kasino' }, this.leiste, this.raum);
  }
  start() { this.tisch(this.imp.hand && !this.imp.hand.fertig ? 'blackjack' : 'roulette'); }
  get grenze() { return tischlimit(this.imp); }
  tisch(id) {
    if (this.laeuft) return;
    this.id = id; markiere(this.leiste, id); this.raum.className = `gs-tisch gs-tisch-${id}`;
    this.raum.replaceChildren(...this[id]()); this.raum.scrollTop = 0;
    if (id === 'roulette') this.kesselBild(0);
  }
  jetons(aendern = () => {}) {
    const werte = JETONS.filter(j => j <= this.grenze);
    const leiste = el('div', { klasse: 'gs-jetons', role: 'group', 'aria-label': 'Jeton wählen' }, werte.map((j, i) => el('button', { type: 'button', 'data-id': j, klasse: `gs-jeton gs-jeton-${JETONS.indexOf(j)}`, 'aria-pressed': 'false', 'aria-label': geld(j),
      onclick: () => { this.jeton = j; markiere(leiste, j); aendern(); } }, el('span', {}, jetonText(j)))));
    if (!werte.includes(this.jeton)) this.jeton = werte[0] ?? 5;
    markiere(leiste, this.jeton);
    return leiste;
  }

  roulette() {
    const feld = (art, wert, text, stil, klasse, name) => el('button', { type: 'button', klasse: `gs-feld ${klasse}`, stil, 'data-feld': `${art}:${wert ?? ''}`, 'aria-label': name ?? text, onclick: () => this.setze(art, wert) }, el('span', {}, text));
    const felder = [feld('zahl', 0, '0', { 'grid-area': '1 / 1 / 4 / 2' }, 'gs-gruen')];
    for (let n = 1; n <= 36; n++) felder.push(feld('zahl', n, String(n), { 'grid-area': `${3 - (n - 1) % 3} / ${Math.ceil(n / 3) + 1}` }, `gs-${farbeVon(n)}`));
    for (const k of [1, 2, 3]) felder.push(feld('kolonne', k, '2:1', { 'grid-area': `${4 - k} / 14` }, 'gs-aussen', `Kolonne ${k}, zahlt 2 zu 1`));
    for (const d of [1, 2, 3]) felder.push(feld('dutzend', d, `${d * 12 - 11} bis ${d * 12}`, { 'grid-area': `4 / ${d * 4 - 2} / 5 / ${d * 4 + 2}` }, 'gs-aussen', `Dutzend ${d}, zahlt 2 zu 1`));
    [['niedrig', '1 bis 18'], ['gerade', 'Gerade'], ['rot', 'Rot'], ['schwarz', 'Schwarz'], ['ungerade', 'Ungerade'], ['hoch', '19 bis 36']].forEach(([art, t], i) =>
      felder.push(feld(art, undefined, t, { 'grid-area': `5 / ${i * 2 + 2} / 6 / ${i * 2 + 4}` }, `gs-aussen ${art === 'rot' ? 'gs-rot' : art === 'schwarz' ? 'gs-schwarz' : ''}`)));
    this.kessel = el('canvas', { klasse: 'gs-kessel', width: '520', height: '520', 'aria-hidden': 'true' });
    this.tableau = el('div', { klasse: 'gs-tableau' }, felder);
    this.ansage = el('div', { klasse: 'gs-ansage', role: 'status' }, 'Bitte setzen.');
    this.zahlen = el('div', { klasse: 'gs-verlauf', 'aria-label': 'Letzte Zahlen' });
    this.drehen = knopf('Drehen', () => this.dreheKessel(), 'gs-haupt');
    this.zurueck = knopf('Räumen', () => { this.einsaetze.clear(); this.zeigeEinsaetze(); }, 'gs-klein');
    this.nochmal = knopf('Wie eben', () => { if (this.letzte) { this.einsaetze = new Map(this.letzte); this.zeigeEinsaetze(); } }, 'gs-klein');
    const aus = [el('div', { klasse: 'gs-kesselplatz' }, this.kessel, el('div', { klasse: 'gs-kesseltext' }, this.ansage, this.zahlen, el('p', { klasse: 'gs-chancen' }, 'Zahl 35:1, trifft 1 von 37', el('br'), 'Rot 1:1, trifft 48,6 %', el('br'), 'Haus behält 2,7 %'))),
      el('div', { klasse: 'gs-filz' }, this.tableau), el('div', { klasse: 'gs-bedienung' }, this.jetons(), el('div', { klasse: 'gs-taten' }, this.zurueck, this.nochmal, this.drehen))];
    this.zeigeEinsaetze(); this.zeigeVerlauf();
    return aus;
  }
  setze(art, wert) {
    if (this.laeuft) return;
    const s = `${art}:${wert ?? ''}`, summe = this.summe() + this.jeton;
    if (summe > this.r.verfuegbar()) return this.r.melde('Dafür reicht dein Geld nicht.', false);
    if (summe > this.grenze) return this.r.melde(`Tischlimit: ${geld(this.grenze)}.`, false);
    this.einsaetze.set(s, (this.einsaetze.get(s) ?? 0) + this.jeton);
    this.zeigeEinsaetze();
  }
  summe() { return [...this.einsaetze.values()].reduce((s, b) => s + b, 0); }
  zeigeEinsaetze() {
    for (const f of this.tableau.children) {
      const b = this.einsaetze.get(f.dataset.feld); f.querySelector('.gs-steine')?.remove();
      if (b) f.append(el('i', { klasse: `gs-steine gs-jeton-${Math.max(0, JETONS.findLastIndex(j => j <= b))}` }, jetonText(b)));
    }
    const s = this.summe();
    setzeText(this.drehen, s ? `Drehen für ${geld(s)}` : 'Drehen'); this.drehen.disabled = !s || this.laeuft;
    this.zurueck.disabled = !s || this.laeuft; this.nochmal.disabled = !this.letzte || this.laeuft;
  }
  zeigeVerlauf() { this.zahlen.replaceChildren(...this.verlauf.slice(0, 8).map(z => el('span', { klasse: `gs-${farbeVon(z)}` }, String(z)))); }
  async dreheKessel() {
    if (this.laeuft || !this.einsaetze.size) return;
    const einsaetze = [...this.einsaetze].map(([s, betrag]) => { const [art, wert] = s.split(':'); return wert === '' ? { art, betrag } : { art, wert: Number(wert), betrag }; });
    this.r.halte(true);
    const e = this.r.befehl('wetten', { spiel: 'roulette', einsatz: this.summe(), einsaetze }, true);
    if (!e.ok) { this.r.halte(false); this.r.melde(e.text, false); return; }
    const { zahl: z, auszahlung } = e.ergebnis, gesetzt = this.summe();
    this.letzte = new Map(this.einsaetze); this.laeuft = true; this.zeigeEinsaetze();
    for (const f of this.tableau.children) f.classList.remove('gs-treffer');
    setzeText(this.ansage, 'Nichts geht mehr.'); this.ansage.className = 'gs-ansage';
    this.kessel.scrollIntoView({ block: 'nearest', behavior: ruhig() ? 'auto' : 'smooth' });
    await this.kugellauf(z);
    this.verlauf.unshift(z); this.laeuft = false; this.r.halte(false);
    if (!this.wurzel.isConnected) return;
    this.zeigeVerlauf();
    this.tableau.querySelector(`[data-feld="zahl:${z}"]`).classList.add('gs-treffer');
    setzeText(this.ansage, `${z} ${{ rot: 'Rot', schwarz: 'Schwarz', gruen: 'Null' }[farbeVon(z)]}. ${auszahlung > gesetzt ? `Du gewinnst ${geld(auszahlung - gesetzt)}.` : auszahlung ? `${geld(auszahlung)} zurück, ${geld(gesetzt - auszahlung)} Verlust.` : `${geld(gesetzt)} verloren.`}`);
    this.ansage.classList.toggle('gs-gewonnen', auszahlung > gesetzt);
    this.einsaetze.clear(); this.zeigeEinsaetze();
  }
  kesselBild(drehung, kugel = null) {
    if (!this.kesselVorlage) this.kesselVorlage = zeichneKessel();
    const c = this.kessel.getContext('2d'); c.clearRect(0, 0, 520, 520);
    c.drawImage(this.kesselVorlage.rand, 0, 0);
    c.save(); c.translate(260, 260); c.rotate(drehung); c.drawImage(this.kesselVorlage.rad, -260, -260); c.restore();
    if (kugel) {
      const x = 260 + Math.cos(kugel.winkel) * kugel.radius, y = 260 + Math.sin(kugel.winkel) * kugel.radius;
      c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.arc(x + 4, y + 5, 9, 0, 7); c.fill();
      const g = c.createRadialGradient(x - 3, y - 3, 1, x, y, 10); g.addColorStop(0, '#fff'); g.addColorStop(1, '#b9b2a2');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, 9.5, 0, 7); c.fill();
    }
    this.drehung = drehung;
  }
  kugellauf(z) {
    const platz = KESSEL.indexOf(z) / 37 * 2 * Math.PI - Math.PI / 2, von = (this.drehung ?? 0) % (2 * Math.PI), dauer = ruhig() ? 0 : 4600;
    const ende = von + 2 * Math.PI * 1.6, ziel = ende + platz, anfang = ziel + 2 * Math.PI * 7, t0 = performance.now();
    return new Promise(fertig => {
      const bildlauf = () => {
        const t = dauer ? Math.min(1, (performance.now() - t0) / dauer) : 1, aus = 1 - (1 - t) ** 3;
        const drehung = von + (ende - von) * (1 - (1 - t) ** 1.7);
        const fall = Math.min(1, Math.max(0, (t - 0.55) / 0.33)), huepf = fall > 0 && fall < 1 ? Math.abs(Math.sin(fall * Math.PI * 3)) * 14 * (1 - fall) : 0;
        // Am Ende liegt die Kugel fest im Fach und dreht mit dem Rad mit
        const winkel = fall >= 1 ? drehung + platz + (1 - t) * 0 : anfang + (ziel - anfang) * Math.min(1, aus / (1 - (1 - 0.88) ** 3)) + (drehung - ende);
        this.kesselBild(drehung, { winkel, radius: 232 - fall * 62 + huepf });
        if (t < 1 && this.kessel.isConnected) requestAnimationFrame(bildlauf); else fertig();
      };
      bildlauf();
    });
  }

  blackjack() {
    this.haus = el('div', { klasse: 'gs-hand' }); this.ich = el('div', { klasse: 'gs-hand' });
    this.hausWert = el('span', { klasse: 'gs-wertschild' }); this.ichWert = el('span', { klasse: 'gs-wertschild' });
    this.ansage = el('div', { klasse: 'gs-ansage', role: 'status' }, 'Wähle deinen Einsatz.');
    this.geben = knopf('Geben', () => this.gib(), 'gs-haupt');
    this.zuege = el('div', { klasse: 'gs-taten' }, knopf('Karte', () => this.zug('karte'), 'gs-haupt', { 'data-zug': 'karte' }), knopf('Halten', () => this.zug('halten'), '', { 'data-zug': 'halten' }), knopf('Verdoppeln', () => this.zug('verdoppeln'), '', { 'data-zug': 'verdoppeln' }));
    this.wahl = el('div', { klasse: 'gs-einsatzwahl' }, this.jetons(() => this.bjLage()), this.geben);
    const alt = this.imp.hand;
    this.blatt = alt && !alt.fertig ? alt : null;
    const aus = [el('div', { klasse: 'gs-bjtisch' }, bild(BJTISCH, 'gs-bjbild'), el('div', { klasse: 'gs-bjseite' }, el('small', {}, 'Haus'), this.hausWert, this.haus), this.ansage, el('div', { klasse: 'gs-bjseite' }, this.ich, el('small', {}, 'Du'), this.ichWert)),
      el('div', { klasse: 'gs-bedienung' }, el('p', { klasse: 'gs-chancen' }, 'Haus steht ab 17 und behält rund 0,9\u00a0%'), this.wahl, this.zuege, el('p', { klasse: 'gs-quote' }, 'Sechs Decks. Die 0,9 % gelten bei guter Strategie, sonst ist es mehr.', el('span', { klasse: 'gs-nurtasten' }, ' Tasten: K Karte, H Halten, V Verdoppeln.')))];
    if (this.blatt) { this.legeKarten(this.blatt, false); setzeText(this.ansage, `Dein Einsatz: ${geld(this.blatt.einsatz)}`); }
    this.bjLage();
    return aus;
  }
  bjLage() {
    const h = this.blatt, dran = !!h && !h.fertig && !this.laeuft;
    this.zuege.hidden = !h || h.fertig; this.wahl.hidden = !this.zuege.hidden;
    for (const k of this.zuege.children) k.disabled = !dran;
    if (h) this.zuege.lastChild.disabled = !dran || !h.darfVerdoppeln || h.einsatz > this.r.verfuegbar();
    this.geben.disabled = this.laeuft || this.jeton > this.r.verfuegbar();
    setzeText(this.geben, `Geben für ${geld(this.jeton)}`);
  }
  // Legt nur neue Karten dazu, so bleiben liegende Karten ruhig
  legeKarten(h, verdeckt = h.verdeckt !== null && !h.fertig, hausZahl = h.haus.length) {
    const lege = (platz, soll) => {
      soll.forEach((nr, i) => {
        const alt = platz.children[i];
        if (alt?.dataset.nr === String(nr)) return;
        const k = karte(nr, nr === 'zu'); k.dataset.nr = nr; k.style.setProperty('--gs-i', i);
        if (alt) { k.classList.add('gs-wendet'); alt.replaceWith(k); } else platz.append(k);
      });
      while (platz.children.length > soll.length) platz.lastChild.remove();
    };
    const haus = h.haus.slice(0, hausZahl);
    lege(this.haus, verdeckt || (!h.fertig && haus.length === 1) ? [...haus, 'zu'] : haus); lege(this.ich, h.spieler);
    const w = l => { const { summe, weich } = blackjackWert(l); return weich && summe < 21 ? `${summe - 10} oder ${summe}` : String(summe); };
    setzeText(this.hausWert, haus.length ? w(haus) : ''); setzeText(this.ichWert, h.spieler.length ? w(h.spieler) : '');
  }
  async gib() {
    if (this.laeuft || (this.blatt && !this.blatt.fertig)) return;
    this.haus.replaceChildren(); this.ich.replaceChildren();
    await this.spiele({ spiel: 'blackjack', einsatz: this.jeton }, true);
  }
  zug(zug) { if (!this.laeuft && this.blatt && !this.blatt.fertig) return this.spiele({ spiel: 'blackjack', zug }); }
  async spiele(daten, neu = false) {
    this.r.halte(true);
    const e = this.r.befehl('wetten', daten, true), h = e.ergebnis;
    if (!e.ok || !h) { this.r.halte(false); this.r.melde(e.text ?? 'Das geht gerade nicht.', false); return; }
    this.blatt = structuredClone(h); this.laeuft = true; this.ansage.className = 'gs-ansage';
    if (neu) setzeText(this.ansage, `Dein Einsatz: ${geld(h.einsatz)}`);
    const pause = ruhig() ? 0 : 480;
    this.bjLage();
    if (!h.fertig) { this.legeKarten(h, true); await warte(pause); }
    else {
      this.legeKarten({ ...h, fertig: false }, true, 1); await warte(pause * 1.5);
      const zeigen = h.ergebnis === 'ueberkauft' ? 2 : h.haus.length;
      for (let i = 2; i <= zeigen; i++) { if (!this.wurzel.isConnected) break; this.legeKarten({ ...h, fertig: true }, false, i); await warte(pause * 1.3); }
      const n = h.auszahlung - h.einsatz;
      setzeText(this.ansage, { blackjack: `Blackjack! ${geld(n)} Gewinn.`, gewonnen: `Gewonnen: ${geld(n)}.`, unentschieden: 'Unentschieden, Einsatz zurück.', verloren: `Das Haus gewinnt. ${geld(h.einsatz)} verloren.`, ueberkauft: `Über 21. ${geld(h.einsatz)} verloren.` }[h.ergebnis] ?? e.text);
      this.ansage.classList.toggle('gs-gewonnen', n > 0);
    }
    this.laeuft = false; this.r.halte(false); this.bjLage();
    if (this.wurzel.isConnected && this.id === 'blackjack') (h.fertig ? this.geben : this.zuege.firstChild).focus({ preventScroll: true });
  }

  automat() {
    const q = automatQuote(), zaehle = Object.fromEntries(STREIFEN.map(s => [s, STREIFEN.filter(x => x === s).length]));
    const streifen = `url("data:image/svg+xml,${encodeURIComponent(svg(`0 0 80 ${80 * STREIFEN.length}`, STREIFEN.map((s, i) => `<g transform="translate(8 ${i * 80 + 8})">${SYMBOLE[s][1]}</g><path d="M0 ${i * 80}h80" stroke="#cdbb8e" stroke-width="1"/>`).join('')))}")`;
    this.felder ??= [7, 14, 4];
    this.walzen = this.felder.map(f => el('div', { klasse: 'gs-walze' }, el('div', { klasse: 'gs-streifen', stil: { 'background-image': streifen, transform: `translateY(${-(f + 19)}%)` } })));
    this.ansage = el('div', { klasse: 'gs-ansage', role: 'status' }, 'Viel Glück braucht man nicht. Es hilft aber.');
    this.hebelarm = el('button', { type: 'button', klasse: 'gs-hebelarm', 'aria-label': 'Hebel ziehen', onclick: () => this.zieh() }, el('i'), el('b'));
    this.ziehen = knopf('', () => this.zieh(), 'gs-haupt');
    this.zeigeZiehen = () => { setzeText(this.ziehen, `Ziehen für ${geld(this.jeton)}`); this.ziehen.disabled = this.hebelarm.disabled = this.laeuft || this.jeton > this.r.verfuegbar(); };
    const chance = g => { const n = zaehle[g.symbol], a = STREIFEN.length; return g.anzahl === 3 ? (n / a) ** 3 : 3 * n * n * (a - n) / a ** 3; };
    const aus = [el('div', { klasse: 'gs-maschine' }, el('div', { klasse: 'gs-giebel' }, 'Goldener Papagei'), el('div', { klasse: 'gs-fenster' }, this.walzen), this.ansage, this.hebelarm),
      el('div', { klasse: 'gs-bedienung' }, el('p', { klasse: 'gs-chancen' }, `Trifft ${zahl(q.trefferchance * 100)} %, zahlt ${zahl(q.rueckzahlung * 100)} % zurück`), this.jetons(() => this.zeigeZiehen()), el('div', { klasse: 'gs-taten' }, this.ziehen)),
      el('div', { klasse: 'gs-gewinnplan' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Gewinnplan'), el('th', {}, 'zahlt'), el('th', {}, 'Chance'))), el('tbody', {}, GEWINNE.map(g => el('tr', {},
        el('td', { 'aria-label': `${g.anzahl} mal ${SYMBOLE[g.symbol][0]}` }, Array.from({ length: g.anzahl }, () => symbol(g.symbol))), el('td', {}, `${g.faktor}x`), el('td', {}, `1 von ${zahl(1 / chance(g))}`))))),
      el('p', { klasse: 'gs-quote' }, `Drei gleiche Walzen mit je 20 Feldern, jedes gleich wahrscheinlich. Von 100 $ kommen auf Dauer ${zahl(q.rueckzahlung * 100)} $ zurück.`))];
    this.zeigeZiehen();
    return aus;
  }
  async zieh() {
    if (this.laeuft) return;
    this.r.halte(true);
    const einsatz = this.jeton, e = this.r.befehl('wetten', { spiel: 'automat', einsatz }, true);
    if (!e.ok) { this.r.halte(false); this.r.melde(e.text, false); return; }
    const { walzen, auszahlung } = e.ergebnis;
    const ziele = e.ergebnis.felder ?? walzen.map(w => STREIFEN.indexOf(w));
    this.laeuft = true; this.zeigeZiehen(); setzeText(this.ansage, 'Läuft.'); this.ansage.className = 'gs-ansage';
    for (const w of this.walzen) w.classList.remove('gs-treffer');
    this.hebelarm.classList.remove('gs-gezogen'); void this.hebelarm.offsetWidth; this.hebelarm.classList.add('gs-gezogen');
    // Dauer je Walze ist immer gleich, sie verrät und dramatisiert nichts
    await Promise.all(this.walzen.map((w, i) => {
      const s = w.firstChild, nach = `translateY(${-(ziele[i] + 19)}%)`, von = `translateY(${-(this.felder[i] + 19 + 60)}%)`;
      s.style.transform = nach;
      return ruhig() ? null : s.animate([{ transform: von }, { transform: nach }], { duration: 1100 + i * 450, easing: 'cubic-bezier(.2,.6,.25,1)' }).finished.catch(() => {});
    }));
    this.felder = ziele; this.laeuft = false; this.r.halte(false);
    if (!this.wurzel.isConnected) return;
    if (auszahlung > 0) { const g = GEWINNE.find(g => walzen.filter(w => w === g.symbol).length === g.anzahl); this.walzen.forEach((w, i) => w.classList.toggle('gs-treffer', walzen[i] === g?.symbol)); }
    setzeText(this.ansage, auszahlung > einsatz ? `${geld(auszahlung)} ausgezahlt.` : auszahlung ? `${geld(auszahlung)} zurück.` : `Nichts. ${geld(einsatz)} weg.`);
    this.ansage.classList.toggle('gs-gewonnen', auszahlung > einsatz);
    this.zeigeZiehen();
  }
  takt(imp) { this.imp = imp; }
  taste(e) {
    if (this.id !== 'blackjack' || e.ctrlKey || e.metaKey) return;
    const z = { k: 'karte', h: 'halten', v: 'verdoppeln' }[e.key.toLowerCase()], b = z && this.zuege.querySelector(`[data-zug="${z}"]`);
    if (b && !b.disabled && !this.zuege.hidden) { this.zug(z); return true; }
  }
  schluss() {}
}
function zeichneKessel() {
  const flaeche = () => { const l = document.createElement('canvas'); l.width = l.height = 520; return [l, l.getContext('2d')]; };
  const [rand, a] = flaeche(), [rad, c] = flaeche(), M = 260;
  const holz = a.createRadialGradient(M, M, 190, M, M, 258); holz.addColorStop(0, '#2c1408'); holz.addColorStop(0.45, '#6d3516'); holz.addColorStop(0.75, '#9a5424'); holz.addColorStop(1, '#4a2210');
  a.fillStyle = holz; a.beginPath(); a.arc(M, M, 257, 0, 7); a.fill();
  a.lineWidth = 5; a.strokeStyle = '#d9a441'; a.beginPath(); a.arc(M, M, 253, 0, 7); a.stroke(); a.lineWidth = 2; a.beginPath(); a.arc(M, M, 215, 0, 7); a.stroke();
  for (let i = 0; i < 8; i++) { a.save(); a.translate(M, M); a.rotate(i * Math.PI / 4 + 0.2); a.fillStyle = '#ecc468'; a.beginPath(); a.moveTo(234, -9); a.lineTo(238, 0); a.lineTo(234, 9); a.lineTo(230, 0); a.fill(); a.restore(); }
  c.translate(M, M);
  const w = 2 * Math.PI / 37;
  KESSEL.forEach((z, i) => {
    const m = i * w - Math.PI / 2;
    c.fillStyle = { rot: '#b32a20', schwarz: '#1f1712', gruen: '#1f7a48' }[farbeVon(z)];
    c.beginPath(); c.arc(0, 0, 212, m - w / 2, m + w / 2); c.arc(0, 0, 150, m + w / 2, m - w / 2, true); c.fill();
    c.strokeStyle = '#d9a441'; c.lineWidth = 1.5; c.stroke();
    c.save(); c.rotate(m); c.translate(197, 0); c.rotate(Math.PI / 2); c.fillStyle = '#fff6e0'; c.font = '700 19px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(z, 0, 1); c.restore();
  });
  c.strokeStyle = '#d9a441'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 182, 0, 7); c.stroke();
  const innen = c.createRadialGradient(-30, -40, 10, 0, 0, 150); innen.addColorStop(0, '#a65f2b'); innen.addColorStop(0.7, '#6b3315'); innen.addColorStop(1, '#3a1a0b');
  c.fillStyle = innen; c.beginPath(); c.arc(0, 0, 150, 0, 7); c.fill(); c.lineWidth = 4; c.stroke();
  for (let i = 0; i < 4; i++) {
    c.save(); c.rotate(i * Math.PI / 2 + 0.4);
    const g = c.createLinearGradient(0, -8, 0, 8); g.addColorStop(0, '#ffe6a0'); g.addColorStop(0.5, '#d29a35'); g.addColorStop(1, '#7d5213');
    c.fillStyle = g; c.beginPath(); c.moveTo(20, -8); c.lineTo(84, -4); c.lineTo(84, 4); c.lineTo(20, 8); c.fill(); c.beginPath(); c.arc(92, 0, 11, 0, 7); c.fill(); c.restore();
  }
  const nabe = c.createRadialGradient(-12, -14, 3, 0, 0, 40); nabe.addColorStop(0, '#fff3c4'); nabe.addColorStop(0.5, '#d9a441'); nabe.addColorStop(1, '#6e4610');
  c.fillStyle = nabe; c.beginPath(); c.arc(0, 0, 38, 0, 7); c.fill(); c.lineWidth = 2; c.strokeStyle = '#5a380c'; c.stroke();
  return { rand, rad };
}
const BJTISCH = `<svg viewBox="0 0 800 420" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><path id="gsbogen" d="M150 158Q400 262 650 158"/></defs><g fill="none" stroke="#d9b25a"><path d="M118 118Q400 262 682 118" stroke-width="2" opacity=".75"/><path d="M150 178Q400 292 650 178" stroke-width="2" opacity=".75"/></g><text fill="#ecc873" font-family="Georgia,serif" font-weight="700" font-size="25" letter-spacing="3"><textPath href="#gsbogen" startOffset="50%" text-anchor="middle">Blackjack zahlt 3 zu 2</textPath></text></svg>`;

// ---------- Versteigerung ----------
const DEALBILD = {
  lieferung: '<path d="M14 40 60 24l46 16v44L60 102 14 84Z" fill="#c58a4a"/><path d="M14 40 60 56l46-16M60 56v46" /><path d="M14 40 60 24l46 16-46 16Z" fill="#dfae6c"/><path d="m37 32 46 16v14" stroke="#7c4a17"/><path d="m24 60 22 8v14l-22-8Z" fill="#f3e3bd"/>',
  exklusiv: '<path d="M20 34 46 22l28 12 26-12v66L74 100 46 88 20 100Z" fill="#efdfb4"/><path d="M46 22v66M74 34v66" stroke="#b79a5e"/><path d="M26 78c14-22 22 4 34-16s18-8 34-24" stroke="#2f7f86" stroke-width="4"/><path d="M60 18c-11 0-17 8-17 17 0 12 17 29 17 29s17-17 17-29c0-9-6-17-17-17Z" fill="#c9402f"/><circle cx="60" cy="35" r="6" fill="#f3e3bd"/>',
  waffen: '<path d="M10 58h100v42H10Z" fill="#8d6a3a"/><path d="M10 58 22 34h76l12 24Z" fill="#b08a4f"/><path d="M10 72h100M10 86h100" stroke="#5f4420"/><path d="M50 52h20v16H50Z" fill="#d9a441"/><path d="M60 58v4" stroke-width="4"/><path d="M22 34 34 16h52l12 18" fill="#6d5230"/>',
  schutz: '<path d="M60 14c12 10 26 12 38 12 2 40-10 64-38 78C32 90 20 66 22 26c12 0 26-2 38-12Z" fill="#2f6d7c"/><path d="M60 26c9 7 18 9 27 9 0 28-9 46-27 57Z" fill="#4c93a0" stroke="none"/><path d="m60 40 6 13 14 1-11 9 4 14-13-8-13 8 4-14-11-9 14-1Z" fill="#e3b13c"/>',
  leute: '<circle cx="60" cy="38" r="20" fill="#c98a58"/><path d="M20 104c0-26 16-38 40-38s40 12 40 38Z" fill="#d9573a"/><path d="M40 34c0-16 8-22 20-22s20 6 20 22c-12-4-26-4-40 0Z" fill="#33200f"/><path d="M53 40h.100M67 40h.100" stroke-width="5"/><path d="M54 48c4 2 8 2 12 0"/>',
  koffer: '<path d="M44 34V22h32v12" stroke-width="6"/><path d="M12 34h96v62H12Z" fill="#8c4a26"/><path d="M12 34h96v22H12Z" fill="#a9603a"/><path d="M12 56h96"/><path d="M30 50h14v14H30ZM76 50h14v14H76Z" fill="#e3b13c"/><path d="M22 34v62M98 34v62" stroke="#5c2c12"/>',
  grundstueck: '<path d="M10 84 60 66l50 18-50 20Z" fill="#7fa650"/><path d="M34 84V46M86 84V46" stroke="#7a4a1e" stroke-width="6"/><path d="M20 26h80v34H20Z" fill="#f3e3bd"/><path d="M34 50V40l12-8 12 8v10Z" fill="#c9402f"/><path d="M68 38h22M68 48h16"/>',
};
const DEALWORT = { lieferung: 'Lieferung', exklusiv: 'Exklusivrecht', waffen: 'Waffenkiste', schutz: 'Schutz', leute: 'Neue Leute', koffer: 'Koffer', grundstueck: 'Bauland' };
const BANDENNAMEN = { vipern: 'Vipern', krone: 'Krone', docks: 'Docks', ich: 'Du' };
class Versteigerung {
  constructor(rahmen, imp) {
    this.r = rahmen; this.imp = imp; this.name = 'Versteigerung am Kai'; this.toepfe = ['bar', 'bank']; this.hinweis = 'Bezahlt wird erst beim Zuschlag, zuerst mit Bargeld.';
    this.karte = el('div', { klasse: 'gs-deal gs-papier' });
    this.pult = el('div', { klasse: 'gs-bieten' });
    this.wurzel = el('div', { klasse: 'gs-versteigerung' }, el('div', { klasse: 'gs-lagerwand', 'aria-hidden': 'true' }), el('div', { klasse: 'gs-auktion' }, this.karte, el('div', { klasse: 'gs-podium' }, bild(bueste(AUKTIONATOR, 'froh'), 'gs-ausrufer'), this.pult)));
    this.id = undefined;
  }
  bieterName(b) { return b === null || b === undefined ? null : BANDENNAMEN[b] ?? (b === this.imp.ich?.name ? 'Du' : String(b).slice(0, 24)); }
  takt(imp) {
    this.imp = imp;
    const g = imp.geschaeft;
    if ((g?.id ?? null) !== this.id) { const vorher = this.letztes; this.id = g?.id ?? null; g ? this.baue(g) : this.baueLeer(vorher); }
    g ? this.frisch(g) : this.frischLeer();
  }
  baue(g) {
    this.karte.replaceChildren(el('div', { klasse: 'gs-dealkopf' }, bild(svg('0 0 120 116', DEALBILD[g.art] ?? DEALBILD.koffer), 'gs-dealbild'), el('div', {}, el('span', { klasse: 'gs-stempel' }, DEALWORT[g.art] ?? 'Geschäft'), el('h2', {}, g.titel))), el('p', {}, g.text),
      el('dl', { klasse: 'gs-bon' }, el('dt', {}, 'Mindestgebot'), el('dd', {}, geld(g.mindestgebot)), g.richtwert ? el('dt', {}, 'Schätzwert') : null, g.richtwert ? el('dd', {}, `um ${geld(g.richtwert)}`) : null));
    this.ring = bild('<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" fill="#f6e8c4" stroke="#33200f" stroke-width="4"/><circle class="gs-ring" cx="60" cy="60" r="43" fill="none" stroke="#c9402f" stroke-width="10" pathLength="100" stroke-dasharray="100" transform="rotate(-90 60 60)"/></svg>');
    this.sekunden = el('b'); this.hoechst = el('b'); this.wer = el('span', { klasse: 'gs-wer', role: 'status' });
    this.schnell = el('div', { klasse: 'gs-gebote' });
    this.feld = el('input', { klasse: 'gs-eingabe', type: 'number', inputmode: 'numeric', min: '1', step: '1', 'aria-label': 'Eigenes Gebot in Dollar' });
    this.pult.replaceChildren(el('div', { klasse: 'gs-stand' }, el('div', { klasse: 'gs-uhr', role: 'timer' }, this.ring, this.sekunden), el('div', { klasse: 'gs-hoechst' }, el('small', {}, 'Höchstes Gebot'), this.hoechst, this.wer)),
      this.schnell, el('form', { klasse: 'gs-eigenes', onsubmit: e => { e.preventDefault(); this.biete(Math.floor(Number(this.feld.value))); } }, el('label', { klasse: 'gs-betragzeile' }, this.feld, el('span', {}, '$')), this.bietenKnopf = el('button', { klasse: 'gs-knopf' }, 'Bieten')));
    this.stufen = null;
  }
  biete(betrag) { if (betrag > 0) this.r.befehl('bieten', { id: this.id, betrag }); this.stufen = null; this.takt(this.imp); }
  frisch(g) {
    this.letztes = { ...g };
    const rest = Math.max(0, g.endet - jetztVon(this.imp)) / 1000, meins = this.bieterName(g.hoechstbietender) === 'Du';
    setzeText(this.sekunden, String(Math.ceil(rest)));
    this.ring.querySelector('.gs-ring').style.strokeDashoffset = String(100 - rest / (DAUER / 1000) * 100);
    this.pult.classList.toggle('gs-eilt', rest < 10);
    setzeText(this.hoechst, g.hoechstgebot ? geld(g.hoechstgebot) : 'noch keins');
    setzeText(this.wer, g.hoechstgebot ? (meins ? 'von dir' : `von ${this.bieterName(g.hoechstbietender) ?? 'unbekannt'}`) : `Los geht es bei ${geld(g.mindestgebot)}`);
    this.pult.classList.toggle('gs-meins', meins);
    const zu = rest < 2, basis = g.hoechstgebot || 0, hat = this.r.verfuegbar(), schluessel = `${basis}|${hat}|${meins}|${zu}`;
    if (schluessel === this.stufen) return;
    this.stufen = schluessel;
    const rund = n => { const s = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.ceil(n / s) * s; };
    const klein = basis ? Math.max(basis + 1, rund(basis * 1.05)) : g.mindestgebot;
    const gebote = [...new Set([klein, rund(Math.max(klein, basis || klein) * 1.15), rund(Math.max(klein, basis || klein) * 1.4)])];
    this.schnell.replaceChildren(...gebote.map((b, i) => knopf(geld(b), () => this.biete(b), i ? '' : 'gs-haupt', { disabled: b > hat || meins || zu, 'aria-label': `${geld(b)} bieten` })));
    if (document.activeElement !== this.feld) this.feld.value = String(gebote[0]);
    this.feld.disabled = this.bietenKnopf.disabled = meins || zu;
    setzeText(this.bietenKnopf, zu ? 'Zum Dritten!' : meins ? 'Du führst' : 'Bieten');
  }
  baueLeer(v) {
    const name = v && this.bieterName(v.hoechstbietender);
    this.karte.replaceChildren(...(v ? [el('span', { klasse: `gs-stempel ${name === 'Du' ? 'gs-stempel-gut' : ''}` }, name === 'Du' ? 'Zuschlag für dich' : name ? 'Verkauft' : 'Nicht verkauft'), el('h2', {}, v.titel),
      el('p', {}, name === 'Du' ? `Für ${geld(v.hoechstgebot)} gehört es dir.` : name ? `${name} zahlt ${geld(v.hoechstgebot)}. Beim nächsten Mal warst du vielleicht vorher arbeiten.` : 'Keiner wollte, keiner sagt warum.')]
      : [el('h2', {}, 'Gerade nichts unter dem Hammer'), el('p', {}, 'Der Auktionator macht Pause und zählt die Finger, die noch oben sind.')]));
    this.naechste = el('b'); this.pult.className = 'gs-bieten';
    this.pult.replaceChildren(el('div', { klasse: 'gs-hoechst' }, el('small', {}, 'Nächste Versteigerung in'), this.naechste));
  }
  frischLeer() {
    const z = jetztVon(this.imp), nr = Math.floor(z / ABSTAND);
    let b = geschaeftImFenster(nr, this.r.saat).beginnt;
    if (b <= z) b = geschaeftImFenster(nr + 1, this.r.saat).beginnt;
    const s = Math.ceil((b - z) / 1000);
    setzeText(this.naechste, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
  }
  taste() {}
  schluss() {}
}

// ---------- Bank ----------
class Bank {
  constructor(rahmen, imp, hinten = false) {
    this.r = rahmen; this.imp = imp; this.toepfe = ['bar', 'bank']; this.name = 'Banco del Puerto';
    this.hinweis = 'Schnee, Waffen und Gefälligkeiten kosten Bargeld. Häuser, Aktien und Raten gehen nur über das Konto.';
    this.person = el('div', { klasse: 'gs-person' }); this.rede = el('div', { klasse: 'gs-blase gs-rede', role: 'status' });
    this.leiste = tafel('gs-bankreiter', [['konto', 'Konto'], ['kredit', 'Kredit'], ['laufend', 'Schulden'], ['hai', 'Hintertür']], id => this.zeige(id));
    this.blatt = el('div', { klasse: 'gs-blatt gs-papier' });
    this.wurzel = el('div', { klasse: 'gs-bank' }, el('div', { klasse: 'gs-schalter' }, bild(BANKBILD, 'gs-bankbild'), this.person, el('div', { klasse: 'gs-tresen', 'aria-hidden': 'true' }), this.rede),
      el('div', { klasse: 'gs-akte' }, this.leiste, this.blatt));
    this.reiter = hinten ? 'hai' : 'konto'; this.betrag = 500; this.tage = 10;
  }
  get f() { return this.imp.finanzen; }
  start() { this.zeige(this.reiter); }
  zeige(id) {
    this.reiter = id; markiere(this.leiste, id);
    const hai = id === 'hai';
    this.wurzel.classList.toggle('gs-hinten', hai);
    this.person.replaceChildren(bild(bueste(hai ? HAI : BERATER)));
    this.sage(hai ? 'Bar auf die Hand, keine Fragen. Die Fragen kommen später.' : { konto: 'Willkommen. Bargeld bitte sortiert.', kredit: 'Setz dich. Wie viel soll es sein?', laufend: 'Deine Akte liegt schon offen.' }[id]);
    this.stand = null; this.takt(this.imp); this.blatt.scrollTop = 0;
  }
  sage(text) { setzeText(this.rede, text); }
  tu(typ, daten) {
    const e = this.r.befehl(typ, daten, true);
    if (e.text) this.sage(e.text);
    this.r.kontoZeigen(); this.stand = null; this.takt(this.imp);
    return e;
  }
  takt(imp) {
    this.imp = imp;
    const k = imp.konto ?? {}, f = this.f;
    // Nur neu aufbauen, wenn sich etwas geändert hat, sonst verliert ein Eingabefeld den Fokus
    const stand = JSON.stringify([this.reiter, Math.floor(k.geld), Math.floor(k.bank), f?.eingezahlt, f?.angebote, f?.kredite, f?.anfragen]);
    if (stand === this.stand) return;
    const fokus = document.activeElement?.dataset?.fokus, wert = document.activeElement?.value;
    this.stand = stand;
    this.blatt.replaceChildren(...(f ? this[`blatt_${this.reiter}`](k, f) : [el('p', {}, 'Der Schalter ist gerade geschlossen.')]));
    if (fokus) { const e = this.blatt.querySelector(`[data-fokus="${fokus}"]`); e?.focus({ preventScroll: true }); if (wert && e?.tagName === 'INPUT') e.value = wert; }
  }
  zahlfeld(name, hoechstens, stufen, tun, wort) {
    const feld = el('input', { klasse: 'gs-eingabe', type: 'number', inputmode: 'numeric', min: '1', step: '1', 'data-fokus': name, 'aria-label': `${wort}: Betrag in Dollar`, value: String(Math.max(0, Math.min(hoechstens, stufen[0]))) });
    return el('form', { klasse: 'gs-zahlfeld', onsubmit: e => { e.preventDefault(); tun(Math.floor(Number(feld.value))); } },
      el('label', { klasse: 'gs-betragzeile' }, feld, el('span', {}, '$')), el('button', { klasse: 'gs-knopf gs-haupt', disabled: hoechstens < 1 }, wort),
      el('div', { klasse: 'gs-schnell' }, [...new Set(stufen.filter(s => s >= 1 && s < hoechstens)), hoechstens].filter(s => s >= 1).slice(-4).map(s => knopf(s === hoechstens ? 'Alles' : geld(s), () => { feld.value = String(s); }, 'gs-klein'))));
  }
  blatt_konto(k, f) {
    const frei = Math.max(0, (f.freiEinzahlen ?? 500) - (f.eingezahlt ?? 0)), ab = f.abhebbar ?? Math.floor(k.bank), gesperrt = f.gesperrt ?? 0;
    const ein = Math.max(0, Math.min(Math.floor(k.geld), (f.hoechstensEinzahlen ?? Infinity) - (f.eingezahlt ?? 0)));
    return [el('h2', {}, 'Kontobuch'), el('p', {}, 'Die Bank macht dein Bargeld sauber. Häuser, Autos und Aktien bezahlst du nur vom Konto.'), el('dl', { klasse: 'gs-bon' }, el('dt', {}, 'Auf dem Konto'), el('dd', {}, geld(Math.floor(k.bank))), el('dt', {}, 'Bargeld dabei'), el('dd', {}, geld(Math.floor(k.geld)))),
      el('h3', {}, 'Abheben'), this.zahlfeld('ab', ab, [50, 200, 1000], b => this.tu('abheben', { betrag: b }), 'Abheben'), gesperrt > 0 ? el('p', { klasse: 'gs-fein' }, `${geld(Math.min(gesperrt, k.bank))} sind geliehen und ohne Sicherheit. Ausgeben geht, abheben nicht.`) : null,
      el('h3', {}, 'Einzahlen'), this.zahlfeld('ein', ein, [frei || 500, 100, 1000].sort((a, b) => a - b), b => this.tu('einzahlen', { betrag: b }), 'Einzahlen'),
      el('p', { klasse: `gs-fein ${frei ? '' : 'gs-achtung'}` }, frei ? `Heute noch ${geld(frei)} ohne Aufsehen. Alles darüber steigert die Fahndung.` : 'Heute fällt jede weitere Einzahlung auf und steigert die Fahndung.')].filter(Boolean);
  }
  blatt_kredit(k, f) {
    const lage = f.lage(), b = Bankregeln.bonitaet(lage), rahmen = Bankregeln.kreditrahmen?.(lage) ?? 0, a = f.angebote?.[0];
    const winkel = b.wert * 1.8 - 90;
    const uhr = bild(`<svg viewBox="0 0 160 92"><g fill="none" stroke-width="15"><path d="M20 80A60 60 0 0 1 50 28" stroke="#b5382a"/><path d="M50 28A60 60 0 0 1 110 28" stroke="#d99a2b"/><path d="M110 28A60 60 0 0 1 140 80" stroke="#4c7a3f"/></g><g transform="rotate(${winkel} 80 80)"><path d="M77 80 80 26 83 80Z" fill="#33200f"/></g><circle cx="80" cy="80" r="8" fill="#33200f"/></svg>`, 'gs-bonuhr');
    const feld = el('input', { klasse: 'gs-eingabe', type: 'number', inputmode: 'numeric', min: '50', step: '10', value: String(this.betrag), 'data-fokus': 'kredit', 'aria-label': 'Kreditbetrag in Dollar', oninput: () => { this.betrag = Math.floor(Number(feld.value)); schaetze(); } });
    const tage = el('input', { type: 'range', min: '3', max: '20', value: String(this.tage), klasse: 'gs-schieber', 'aria-label': 'Laufzeit in Tagen', oninput: () => { this.tage = Number(tage.value); schaetze(); } });
    const schaetzung = el('p', { klasse: 'gs-fein' }), wort = el('span'), satt = this.anzahlAnfragen(f);
    const schaetze = () => { setzeText(wort, `${this.tage} Tage`); tage.setAttribute('aria-valuetext', `${this.tage} Tage`); const e = this.betrag >= 50 ? Bankregeln.kreditEntscheid?.(lage, { betrag: this.betrag, tage: this.tage }, () => 0.5) : null, rate = e && Bankregeln.tagesrate?.(this.betrag, this.tage, e.zins); setzeText(schaetzung, rate ? `Bei Zusage ungefähr ${geld(rate)} am Tag. Die Bank bucht sie selbst ab.` : 'Ab 50 $ macht die Bank einen Vertrag auf.'); };
    schaetze();
    return [el('h2', {}, 'Kreditwürdigkeit'), el('div', { klasse: 'gs-bonitaet' }, uhr, el('div', {}, el('b', { klasse: 'gs-gross' }, `${b.wert} von 100`), el('p', {}, rahmen >= 50 ? `Mehr als ${geld(rahmen)} gibt die Bank dir zurzeit nicht.` : 'Zurzeit leiht dir die Bank nichts.'))),
      a ? el('div', { klasse: 'gs-vertrag' }, el('span', { klasse: 'gs-stempel gs-stempel-gut' }, 'Angebot'), el('p', {}, `${geld(a.betrag)} für ${a.tage} Tage, ${prozent(a.zins).slice(1)} Zins am Tag, Rate ${geld(a.rate)}. Zusammen zahlst du ${geld(a.rate * a.tage)}.`), knopf('Unterschreiben', () => this.tu('kreditAnnehmen', { id: a.id }), 'gs-haupt')) : null,
      el('form', { klasse: 'gs-antrag', onsubmit: e => { e.preventDefault(); this.tu('kreditAnfragen', { betrag: this.betrag, tage: this.tage }); this.blatt.scrollTo({ top: 0 }); } }, el('h3', {}, a ? 'Neu fragen' : 'Kreditantrag'), el('label', { klasse: 'gs-betragzeile' }, feld, el('span', {}, '$')), el('label', { klasse: 'gs-laufzeit' }, el('span', {}, 'Laufzeit'), tage, wort), schaetzung,
        el('button', { klasse: `gs-knopf ${a ? '' : 'gs-haupt'}`, disabled: satt }, satt ? 'Heute genug gefragt' : 'Antrag abgeben')),
      el('h3', {}, 'Was in deiner Akte steht'), el('ul', { klasse: 'gs-gruende' }, b.gruende.map(g => el('li', {}, el('span', {}, g.text), el('b', { klasse: g.punkte < 0 ? 'gs-minus' : 'gs-plus' }, `${g.punkte > 0 ? '+' : ''}${g.punkte}`), g.tipp && g.offen > 0 ? el('small', {}, `Hilft: ${g.tipp}`) : null)))].filter(Boolean);
  }
  anzahlAnfragen(f) { return (f.anfragen ?? 0) >= 3; }
  schuld(k, bar) {
    const hat = Math.floor(bar ? this.imp.konto.geld : this.imp.konto.bank), rest = Math.ceil(k.rest);
    return el('div', { klasse: 'gs-schuld' }, el('div', { klasse: 'gs-schuldkopf' }, el('b', {}, `${geld(rest)} offen`), el('span', {}, `von ${geld(k.betrag)}`)), el('div', { klasse: 'gs-tilgung' }, el('i', { stil: { width: `${Math.max(0, Math.min(100, 100 - k.rest / k.betrag * 100))}%` } })),
      el('p', { klasse: `gs-fein ${k.verpasst ? 'gs-achtung' : ''}` }, k.art === 'hai' ? (k.tageRest > 0 ? `Fällig in ${k.tageRest} Tagen, ${prozent(k.zins).slice(1)} Zins am Tag.` : 'Überfällig. Seine Leute sind unterwegs.') : `Rate ${geld(k.rate)} am Tag, noch ${k.tageRest} Tage.${k.verpasst ? ` Verpasst: ${k.verpasst}. Nach der dritten wird gepfändet.` : ''}`),
      el('div', { klasse: 'gs-schnell' }, k.art === 'bank' && k.rate < rest ? knopf(`Rate: ${geld(k.rate)}`, () => this.tu('kreditTilgen', { id: k.id, betrag: Math.ceil(k.rate) }), 'gs-klein', { disabled: hat < k.rate }) : null,
        knopf('Hälfte', () => this.tu('kreditTilgen', { id: k.id, betrag: Math.ceil(rest / 2) }), 'gs-klein', { disabled: hat < Math.ceil(rest / 2) }), knopf('Alles tilgen', () => this.tu('kreditTilgen', { id: k.id, betrag: rest }), 'gs-klein', { disabled: hat < rest })));
  }
  blatt_laufend(k, f) {
    const l = f.kredite.filter(x => x.art !== 'hai'), hai = f.kredite.some(x => x.art === 'hai');
    return [el('h2', {}, 'Laufende Kredite'), ...(l.length ? l.map(x => this.schuld(x, false)) : [el('p', {}, 'Nichts offen. Die Beraterin klappt die Akte fast enttäuscht zu.')]), hai ? el('p', { klasse: 'gs-fein gs-achtung' }, 'Bei jemand anderem hast du auch noch Schulden. Darüber spricht man hier nicht.') : null].filter(Boolean);
  }
  blatt_hai(k, f) {
    const schuld = f.kredite.find(x => x.art === 'hai'), da = f.nahe?.('klub') ?? true, grenze = f.haiGrenze ?? 0;
    const kopf = [el('h2', {}, 'Kredithai'), el('p', {}, 'Zahlt sofort bar. Dafür kommen 10 % sofort und 12 % jeden Tag obendrauf, und nach drei Tagen will er alles zurück. Wer nicht zahlt, bekommt Besuch.')];
    if (!da) return [...kopf, el('p', { klasse: 'gs-achtung' }, 'Er selbst sitzt im Klub. Geh hin, wenn du es ernst meinst.'), schuld ? el('p', {}, `Du schuldest ihm ${geld(Math.ceil(schuld.rest))}.`) : null].filter(Boolean);
    if (schuld) return [...kopf, this.schuld(schuld, true)];
    return [...kopf, this.zahlfeld('hai', grenze, [100, 300, 1000, 5000], b => this.tu('kredithai', { betrag: b }), 'Geld nehmen'), el('p', { klasse: 'gs-fein' }, `Bis ${geld(grenze)} traut er dir zu. Wer ${geld(grenze)} nimmt, schuldet nach drei Tagen ${geld(grenze * 1.1 * 1.12 ** 3)}.`)];
  }
  taste() {}
  schluss() {}
}
const BANKBILD = svg('0 0 640 480', `<g stroke-width="2.400"><path d="M0 0h640v480H0Z" fill="#d9c08c" stroke="none"/><path d="M0 300h640v180H0Z" fill="#7a4a28" stroke="none"/><g stroke="#c4a86f">${Array.from({ length: 11 }, (_, i) => `<path d="M${i * 64} 0v300"/>`).join('')}</g>
  <path d="M0 0h640v34H0Z" fill="#8a5630"/><path d="M0 292h640v14H0Z" fill="#5a3418"/>
  <circle cx="492" cy="168" r="98" fill="#8b8f86"/><circle cx="492" cy="168" r="80" fill="#a9ada1"/><circle cx="492" cy="168" r="30" fill="#d9a441"/>${Array.from({ length: 12 }, (_, i) => `<circle cx="${492 + 89 * Math.cos(i * Math.PI / 6)}" cy="${168 + 89 * Math.sin(i * Math.PI / 6)}" r="4.500" fill="#5f635b" stroke-width="1.500"/>`).join('')}<path d="M492 112v112M436 168h112" stroke-width="8" stroke="#5f635b"/><circle cx="492" cy="168" r="13" fill="#8a5a10"/>
  <path d="M40 60h118v82H40Z" fill="#3f8f95" stroke="#6b3d1c" stroke-width="7"/><path d="M44 116c20-16 36-6 54-14s32-10 56 0v36H44Z" fill="#efd291" stroke="none"/><path d="M80 112h34l-6 9H86Z" fill="#8c3b22" stroke-width="2"/><path d="M96 110V78l16 29Z" fill="#fff6df" stroke-width="2"/><circle cx="136" cy="82" r="8" fill="#f2b33a" stroke="none"/>
  <path d="M60 172h76v84H60Z" fill="#f3e3bd"/><path d="M60 172h76v20H60Z" fill="#b8442c"/><path d="M70 204h56M70 216h56M70 228h56M70 240h36" stroke="#9c8558"/></g>`, 'preserveAspectRatio="xMidYMid slice"');

// ---------- Rahmen ----------
const ORTE = {
  laden: r => new Laden(r), boerse: (r, imp) => new Boerse(r, imp), kasino: (r, imp) => new Kasino(r, imp),
  geschaeft: (r, imp) => new Versteigerung(r, imp), bank: (r, imp) => new Bank(r, imp), kredithai: (r, imp) => new Bank(r, imp, true),
};
export class Geldspiele {
  // geschlossen() wird gerufen, wenn der Spieler den Ort verlässt (freiwillig)
  constructor(wurzel, { befehl, geschlossen = () => {} }) {
    this.wurzel = wurzel; this.rueckruf = befehl; this.geschlossen = geschlossen; this.offen = false; this.gehalten = false;
    if (![...document.styleSheets].some(s => s.href?.includes('geldspiele.css'))) document.head.append(el('link', { rel: 'stylesheet', href: new URL('./geldspiele.css', import.meta.url).href }));
    this.taste = e => {
      if (e.key === 'Tab') return this.haltFokus(e);
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.schliessen(); return; }
      if (this.schirm.taste?.(e)) e.preventDefault();
      // Das Spiel dahinter soll nicht mitlaufen
      e.stopImmediatePropagation();
    };
  }
  oeffnen(ort, imperium, saat) {
    if (!Object.hasOwn(ORTE, ort)) return false;
    if (this.offen) this.schliessen();
    this.imperium = imperium; this.saat = saat ?? imperium.saat; this.offen = true; this.ort = ort; this.gehalten = false;
    this.vorher = document.activeElement;
    this.schirm = ORTE[ort](this, imperium);
    this.konto = el('div', { klasse: 'gs-konto', 'aria-label': 'Dein Geld' }, this.schirm.toepfe.map(t => el('div', { klasse: `gs-topf gs-topf-${t}` }, el('small', {}, t === 'bar' ? 'Bar' : 'Bank'), el('b'))));
    this.zu = knopf('Gehen', () => this.schliessen(), 'gs-zu');
    this.meldung = el('div', { klasse: 'gs-meldung', role: 'status' });
    this.huelle = el('section', { klasse: `gs-huelle gs-ort-${ort}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': this.schirm.name, tabindex: '-1' },
      el('header', { klasse: 'gs-kopf' }, el('h1', { klasse: 'gs-schild' }, this.schirm.name), this.konto, this.zu), this.schirm.wurzel, this.meldung);
    this.wurzel.append(this.huelle);
    this.kontoZeigen();
    this.schirm.start?.(imperium);
    this.schirm.takt(imperium);
    if (this.schirm.hinweis) this.melde(this.schirm.hinweis, null, 4500);
    addEventListener('keydown', this.taste, true);
    this.uhr = setInterval(() => { this.kontoZeigen(); this.schirm.takt(this.imperium); }, 100);
    this.huelle.focus({ preventScroll: true });
    return true;
  }
  aktualisieren(imperium) { this.imperium = imperium; }
  schliessen() {
    if (!this.offen) return;
    this.offen = false;
    clearInterval(this.uhr); clearTimeout(this.meldeUhr); removeEventListener('keydown', this.taste, true);
    this.schirm.schluss(this.imperium);
    this.huelle.remove();
    this.vorher?.focus?.({ preventScroll: true });
    this.geschlossen(this.ort);
  }
  // leise: Der Bildschirm zeigt das Ergebnis selbst
  befehl(typ, daten, leise = false) {
    const e = this.rueckruf(typ, daten) ?? { ok: false, text: 'Das geht gerade nicht.' };
    if (!leise && e.text) this.melde(e.text, e.ok);
    this.kontoZeigen();
    return e;
  }
  melde(text, gut = null, dauer = 3200) {
    setzeText(this.meldung, text); this.meldung.className = `gs-meldung gs-da ${gut === null ? '' : gut ? 'gs-gut' : 'gs-schlecht'}`;
    clearTimeout(this.meldeUhr); this.meldeUhr = setTimeout(() => this.meldung.classList.remove('gs-da'), dauer);
  }
  verfuegbar() { const k = this.imperium.konto ?? {}; return Math.max(0, Math.floor((k.geld ?? 0) + (k.bank ?? 0))); }
  // Solange Kugel, Walzen oder Karten laufen, verrät der Kontostand das Ergebnis nicht
  halte(an) { this.gehalten = an; this.kontoZeigen(); }
  kontoZeigen() {
    if (this.gehalten || !this.offen) return;
    const k = this.imperium.konto ?? {};
    this.schirm.toepfe.forEach((t, i) => setzeText(this.konto.children[i].lastChild, geld(Math.floor((t === 'bar' ? k.geld : k.bank) ?? 0))));
  }
  haltFokus(e) {
    const alle = [...this.huelle.querySelectorAll('button, input, canvas[tabindex]')].filter(x => !x.disabled && x.offsetParent);
    if (!alle.length) return;
    const i = alle.indexOf(document.activeElement), rand = e.shiftKey ? i <= 0 : i === alle.length - 1 || i < 0 && !this.huelle.contains(document.activeElement);
    if (rand) { e.preventDefault(); alle.at(e.shiftKey ? -1 : 0).focus(); }
  }
}
