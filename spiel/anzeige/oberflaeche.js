// Alles, was über dem Spielfeld liegt: Anzeigen, Dialoge, Karte, Listen, Steuerkreis.
//
// Die Ansichten sind Funktionen, die einen Baum aus h(...) liefern. angleichen() ändert im DOM nur,
// was sich unterscheidet. So bleiben Fokus, Klicks und Scrollposition fünfmal pro Sekunde heil.
// Fremde Texte landen immer in Textknoten, nie in innerHTML.
import * as welt from '../stadt/welt.js';
import { innenMalen, zimmerZu } from './innen.js';
import { ARTEN as TRUPPS, GROESSE } from '../leute/mannschaften.js';
import { FIGUREN } from '../leute/geschichten.js';
import { gerede } from '../leute/leumund.js';
import { TEAM } from '../regeln/manager.js';
import { FAHRZEUGE as LASTERPLATZ } from '../handel/logistik.js';
import { pausierbar } from '../regeln/pause.js';
import { BAUTEN, LAGE, STUFE_WIRKUNG, TAG, zeitspanne } from '../regeln/werte.js';

const { KARTEN, FELD } = welt;

// ---------- Kleiner Baumabgleich ----------

const SVG = 'http://www.w3.org/2000/svg';
const SVG_NAMEN = new Set(['svg', 'use', 'path', 'polyline', 'circle', 'rect', 'g']);

function h(name, eig, ...kinder) {
  const [marke, ...klassen] = name.split('.');
  const { key = null, klasse, ...rest } = eig ?? {};
  if (klasse) klassen.push(klasse);
  if (klassen.length) rest.class = klassen.join(' ');
  const flach = kinder.flat(Infinity).filter((k) => k != null && k !== false && k !== true && k !== '');
  return { marke, key, eig: rest, kinder: flach.map((k) => (typeof k === 'object' ? k : inKilo(String(k)))) };
}

/** Die Regeln zählen in Paketen zu 100 g. Auf dem Bildschirm stehen nur Gramm und Kilo. */
function inKilo(satz) {
  if (!/\d (?:\S+ )?(?:Paket|Ware\b)/.test(satz)) return satz;
  const zahl = (n) => Number(n.replace(/\./g, ''));
  return satz.replace(/(\d[\d.]*) Pakete?n?(?![a-zäöü])/g, (_, n) => gewicht(zahl(n))).replace(/(\d[\d.]*) ((?:fremde |versteckte )?Ware)\b/g, (_, n, w) => `${gewicht(zahl(n))} ${w}`);
}

function erzeugen(v) {
  if (typeof v === 'string') return document.createTextNode(v);
  const el = SVG_NAMEN.has(v.marke) ? document.createElementNS(SVG, v.marke) : document.createElement(v.marke);
  anpassen(el, v);
  v.eig.ref?.(el);
  return el;
}

function anpassen(el, v) {
  const alt = el._v?.eig ?? {};
  for (const n of Object.keys(alt)) if (!(n in v.eig)) eigenschaft(el, n, null);
  for (const [n, wert] of Object.entries(v.eig)) if (alt[n] !== wert) eigenschaft(el, n, wert);
  el._v = v;
  if (v.marke !== 'canvas') angleichen(el, v.kinder);
  if ('value' in v.eig && el.value !== String(v.eig.value)) el.value = v.eig.value;
}

function eigenschaft(el, n, wert) {
  if (n === 'ref' || n === 'value') return;
  if (n.startsWith('on')) {
    const typ = n.slice(2);
    el._ruf ??= {};
    if (!(typ in el._ruf)) el.addEventListener(typ, (e) => el._ruf[typ]?.(e));
    el._ruf[typ] = wert;
  } else if (n === 'checked' || n === 'disabled') el[n] = !!wert;
  else if (wert == null || wert === false) el.removeAttribute(n);
  else el.setAttribute(n, wert === true ? '' : wert);
}

function angleichen(el, neu) {
  const mitKey = new Map();
  const frei = [], doppelt = [];
  // Gibt es einen Schlüssel zweimal, zählt der erste Knoten. Der andere muss weg, sonst bliebe er für immer stehen.
  for (const k of el.childNodes) if (k._v?.key == null) frei.push(k); else if (mitKey.has(k._v.key)) doppelt.push(k); else mitKey.set(k._v.key, k);
  const knoten = neu.map((v) => {
    const marke = typeof v === 'string' ? '#text' : v.marke;
    const passt = (k) => (k.nodeType === 3 ? '#text' : k._v?.marke) === marke;
    if (v.key != null) {
      const k = mitKey.get(v.key);
      if (!k || !passt(k)) return null;
      mitKey.delete(v.key);
      return k;
    }
    const i = frei.findIndex(passt);
    return i < 0 ? null : frei.splice(i, 1)[0];
  });
  // Zuerst entfernen, sonst wandern bleibende Knoten im Baum und verlieren den Fokus
  for (const k of [...frei, ...doppelt, ...mitKey.values()]) k.remove();
  let stelle = el.firstChild;
  neu.forEach((v, i) => {
    const k = knoten[i];
    if (!k) return el.insertBefore(erzeugen(v), stelle);
    if (typeof v === 'string') { if (k.nodeValue !== v) k.nodeValue = v; } else anpassen(k, v);
    if (k === stelle) stelle = k.nextSibling; else el.insertBefore(k, stelle);
  });
}

// ---------- Zeichen (24x24, Vollton und Halbton) ----------

const Z = {
  geld: '<path opacity=".45" d="M4 17h18v2.5H4zM22 9v8h-1.6V9z"/><path fill-rule="evenodd" d="M2 5h18v11H2zm9 2.3a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 0 0 0-6.4M4 7v1.8A2 2 0 0 0 5.8 7zm14 0h-1.8A2 2 0 0 0 18 8.8zM4 14h1.8A2 2 0 0 0 4 12.2zm14 0v-1.8A2 2 0 0 0 16.2 14z"/>',
  bar: '<path opacity=".45" d="M4 17h18v2.5H4zM22 9v8h-1.6V9z"/><path fill-rule="evenodd" d="M2 5h18v11H2zm9 2.3a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 0 0 0-6.4M4 7v1.8A2 2 0 0 0 5.8 7zm14 0h-1.8A2 2 0 0 0 18 8.8zM4 14h1.8A2 2 0 0 0 4 12.2zm14 0v-1.8A2 2 0 0 0 16.2 14z"/>',
  bank: '<path d="M12 2l10 5v2.2H2V7zM2.5 19.5h19V22h-19z"/><path opacity=".8" d="M4.5 10.5h3V18h-3zm6 0h3V18h-3zm6 0h3V18h-3z"/>',
  ware: '<path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5z" opacity=".45"/><path d="M12 11.5l9-4v9L12 21z"/><path d="M3 7.5L12 3l9 4.5l-9 4z"/><path d="M7.5 5.3l9 4.3v4" fill="none" stroke="var(--loch)" stroke-width="1.6"/>',
  versteck: '<path fill-rule="evenodd" d="M12 3L22 11.500l-1.300 1.500L19.500 12v9h-15v-9l-1.200 1L2 11.500L5 9V4h3v2.500zM7 13v4h4v-4zm6.500 0v8H17v-8z"/>',
  fahndung: '<path d="M6 17v-5a6 6 0 0 1 12 0v5z"/><path d="M4 18.5h16V22H4z" opacity=".6"/><path d="M12 1.5v2.2M4 4.5l1.7 1.6M20 4.5l-1.7 1.6M1.5 11h2.2M22.5 11h-2.2" stroke="currentColor" stroke-width="2" fill="none"/>',
  ruf: '<path d="M2 7l5 4l5-7.5l5 7.5l5-4l-2 11H4z"/><path opacity=".5" d="M4 19.5h16V22H4z"/>',
  ansehen: '<path d="M12 21C5 16 2 12.5 2 8.500A5.2 5.2 0 0 1 12 6a5.2 5.2 0 0 1 10 2.5C22 12.5 19 16 12 21"/>',
  boot: '<path d="M2 14h20l-3 6H6z"/><path opacity=".55" d="M7 9h8l3 4H7zM10 4h2v4h-2z"/><path d="M2 22q2.5-1.8 5 0t5 0t5 0t5 0" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  flugzeug: '<path d="M22 4.2c-.6-1.7-2.8-1.9-4.2-.5L14 7.5L4.5 5L3 6.5l7.5 4.5l-3.8 3.8L4 14.3L2.8 15.5l3.5 2.2l2.2 3.5l1.2-1.2l-.5-2.7l3.8-3.8l4.5 7.5l1.5-1.5L16.500 10l3.8-3.8c.9-.9 1.900-1.2 1.700-2"/>',
  fuss: '<path d="M3 5h6.5L11 9.5l7.5 3q3 1 3 4H3z"/><path opacity=".55" d="M3 17.5h18.5V20H3z"/><path d="M10.5 9l-2 .8M12.5 10.4l-1.6 1.5" stroke="var(--loch)" stroke-width="1.3"/>',
  keine: '<path d="M5 10V7.5a1.7 1.7 0 0 1 3.3 0V6a1.7 1.7 0 0 1 3.4 0a1.7 1.7 0 0 1 3.3.5v1a1.7 1.7 0 0 1 3.3.5V14q0 7-6.5 7T5 15z"/><path d="M8.3 7v4M11.7 6v5M15 7v4M5 13h6a1.5 1.5 0 0 1 0 3H9" fill="none" stroke="var(--loch)" stroke-width="1.2"/>',
  messer: '<path d="M2 15.5C8 7 14 3 22 2c-1 6-5 10.5-10.5 13.5z"/><path opacity=".6" d="M3.5 14.5l5.5 5L7 22l-5-4.5z"/>',
  pistole: '<path d="M2 6h19.5v4.5H12l-1 3H8.5L6.8 20H2.5l2-9.5H2z"/><path d="M12.5 11.5V13q0 2-2 2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M14 8h5" stroke="var(--loch)" stroke-width="1.2"/>',
  mp: '<path d="M1.5 7H18V5.5h1.5V7H23v2.5h-5.5V12H14v7h-3.5v-7H9l-1.5 5H4l1.500-5h-4z"/>',
  reden: '<path fill-rule="evenodd" d="M2 4h20v12.5H11L6 21v-4.5H2zm4 4v1.7h12V8zm0 3.5v1.7h8v-1.7z"/>',
  karte: '<path d="M2 5l6.5-2v16L2 21zM15.5 5L22 3v16l-6.5 2z"/><path opacity=".5" d="M8.5 3l7 2v16l-7-2z"/><path d="M4 13q3-4 7-2t9-5" fill="none" stroke="var(--loch)" stroke-width="1.5" stroke-dasharray="2.5 1.5"/>',
  leute: '<path d="M9 11.5a4 4 0 1 0 0-8a4 4 0 0 0 0 8M1.5 20.5Q1.500 13 9 13t7.5 7.5z"/><path opacity=".5" d="M15.5 11.3a3.6 3.6 0 1 0-1.4-7a6 6 0 0 1 0 6.5q.7.5 1.4.5M18.5 20.5h4q0-7-6.5-7.5q2.5 2.3 2.5 7.5"/>',
  auftrag: '<path fill-rule="evenodd" d="M4 3.5h16V22H4zm3 5.7v1.7h10V9.2zM7 13v1.7h10V13zm0 3.8v1.7h6v-1.7z"/><path d="M8.5 1.5h7v4h-7z" stroke="var(--loch)" stroke-width="1"/>',
  klan: '<path d="M4 2h2.200v20H4z"/><path opacity=".9" d="M7 3.5q4-2 7.5 0t7 0L19 8.500l2.500 5.500q-3.500 2-7 0T7 14z"/>',
  besitz: '<path d="M2 10l6-5l6 5v11H2z"/><path opacity=".5" d="M15.5 3H22v18h-6.500z"/><path fill="var(--loch)" d="M6 14h4v7H6zM17.5 6H20v2h-2.5zm0 4H20v2h-2.5zm0 4H20v2h-2.5z"/>',
  bote: '<path opacity=".5" d="M2 5h20v14H2z"/><path d="M2 5h20l-10 8.5z"/>',
  stern: '<path d="M12 1.8l3.1 6.7l7.2.9l-5.3 5l1.4 7.2L12 18l-6.4 3.6L7 14.4l-5.3-5l7.2-.9z"/>',
  uhr: '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20a10 10 0 0 0 0-20m-1.1 4.5h2.2v5l3.7 2.3l-1.2 1.9l-4.7-3z"/>',
  hilfe: '<path d="M7.5 9a4.5 4.5 0 1 1 7 3.7q-2.5 1.7-2.5 3.8" fill="none" stroke="currentColor" stroke-width="3"/><path d="M10.3 18.5h3.4V22h-3.4z"/>',
  mehr: '<path d="M3 5h18v3.200H3zm0 5.500h18v3.200H3zM3 16h18v3.200H3z"/>',
  zu: '<path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="3.2" fill="none"/>',
  zurueck: '<path d="M13.5 4l-8 8l8 8M6 12h15" stroke="currentColor" stroke-width="3" fill="none"/>',
  weiter: '<path d="M8.5 4l8 8l-8 8" stroke="currentColor" stroke-width="3" fill="none"/>',
  hoch: '<path d="M4 15.5l8-8l8 8" stroke="currentColor" stroke-width="3" fill="none"/>',
  runter: '<path d="M4 8.5l8 8l8-8" stroke="currentColor" stroke-width="3" fill="none"/>',
  plus: '<path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="3.2" fill="none"/>',
  minus: '<path d="M4 12h16" stroke="currentColor" stroke-width="3.2" fill="none"/>',
  warnung: '<path fill-rule="evenodd" d="M12 2l11 19.5H1zM10.700 9l.5 6.500h1.600l.5-6.500zM12 16.800a1.400 1.400 0 1 0 0 2.800a1.400 1.400 0 0 0 0-2.800"/>',
  ok: '<path d="M4 12.5l5.5 5.5L20.5 6" stroke="currentColor" stroke-width="3.4" fill="none"/>',
  polizei: '<path fill-rule="evenodd" d="M12 1.500l3 2.500h5v5l2 3l-3.500 3.500q-.5 4.500-6.500 7q-6-2.500-6.500-7L2 12l2-3V4h5zm0 5.500l-1.500 3.200l-3.500.4l2.600 2.400l-.7 3.500l3.100-1.700l3.100 1.700l-.7-3.500l2.600-2.400l-3.500-.4z"/>',
  kaserne: '<path d="M3 14a9 9 0 0 1 18 0v2H3z"/><path opacity=".55" d="M1.500 17h21v2.500h-21z"/><path d="M12 7.500v5M9.500 10h5" stroke="var(--loch)" stroke-width="1.500"/>',
  rathaus: '<path d="M12 1.500h5v3h-5zM11 1.500h1.500V8H11z"/><path d="M12 6l9.500 5v1.800h-19V11zM2.500 20h19v2.300h-19z"/><path opacity=".6" d="M4.500 13.500h2.600V19H4.500zm6.200 0h2.600V19h-2.600zm6.200 0h2.600V19h-2.600z"/>',
  klub: '<path d="M2.500 4h19L13.300 13v6.500H18V22H6v-2.500h4.700V13z"/><circle cx="16.500" cy="4.500" r="2.800" opacity=".55"/>',
  labor: '<path d="M2 21V10l6 4v-4l6 4V3h7v18z"/><path fill="var(--loch)" d="M5 16.500h2.500V19H5zm5 0h2.500V19H10zm5 0h2.500V19H15z"/>',
  dorf: '<path d="M12 3L1.500 13h3.300v8h14.400v-8h3.300z"/><path d="M4 12.500l8-7l8 7M7 13l5-4l5 4" fill="none" stroke="var(--loch)" stroke-width="1.100"/><path fill="var(--loch)" d="M10 15h4v6h-4z"/>',
  runde: '<path d="M19.500 9A8 8 0 0 0 5 8.500M4.500 15A8 8 0 0 0 19 15.500" fill="none" stroke="currentColor" stroke-width="2.800"/><path d="M21.800 3v7.500h-7.300zM2.200 21v-7.500h7.300z"/>',
  ziel: '<path fill-rule="evenodd" d="M12 1.500A7.500 7.500 0 0 0 4.500 9C4.500 14.500 12 22.500 12 22.500s7.500-8 7.500-13.500A7.500 7.500 0 0 0 12 1.500M12 6a3 3 0 1 1 0 6a3 3 0 0 1 0-6"/>',
  entlassen: '<path opacity=".5" d="M3 2h10v20H3z"/><path d="M11 10.500h6v-4l6 5.500l-6 5.500v-4h-6z"/>',
  angreifen: '<path fill-rule="evenodd" d="M10.800 1h2.400v3.100a8 8 0 0 1 6.700 6.700H23v2.400h-3.100a8 8 0 0 1-6.700 6.700V23h-2.400v-3.100a8 8 0 0 1-6.700-6.700H1v-2.400h3.100a8 8 0 0 1 6.700-6.700zM12 6.500a5.500 5.500 0 1 0 0 11a5.500 5.500 0 0 0 0-11m0 3a2.500 2.500 0 1 1 0 5a2.500 2.500 0 0 1 0-5"/>',
  wache: '<path d="M12 1.500L21 5v6.500q0 7.500-9 11.500q-9-4-9-11.500V5z" opacity=".5"/><path d="M12 1.500L21 5v6.500q0 7.500-9 11.500z"/>',
  warten: '<path d="M4 2h16v2.500h-2q0 4.500-4 7.500q4 3 4 7.500h2V22H4v-2.500h2Q6 15 10 12Q6 9 6 4.500H4z"/><path fill="var(--loch)" d="M8.300 6h7.400Q15 8.500 12 10.500Q9 8.500 8.300 6M8.500 19.500Q9 16.500 12 15q3 1.500 3.500 4.500z"/>',
  folgen: '<path d="M6.500 2q3 0 3 4.500t-2 6H4.500Q3 10 3 7t3.500-5M4.500 14h3.300q.5 3.500-1.800 3.500T4.500 14"/><path opacity=".6" d="M17 6.500q-3 0-3 4.500t2 6h3q1.500-2.500 1.500-5.500T17 6.500M16 18.500h3.300q0 3.500-1.500 3.500T16 18.500"/>',
  verkaufen: '<path d="M2 8.500L4.500 3h15L22 8.500a3.300 3.300 0 0 1-5 2a3.300 3.300 0 0 1-5 0a3.300 3.300 0 0 1-5 0a3.300 3.300 0 0 1-5-2"/><path opacity=".55" d="M4 12.500h16V21H4z"/>',
  einsammeln: '<path d="M2 14h4v8H2zM7 14.500q4-2 7 1h4q2 0 1.500 2L22 16q1.500 1.500 0 3l-5 3H7z"/><circle cx="13" cy="6.500" r="5" opacity=".6"/><path d="M13 4v5" stroke="var(--loch)" stroke-width="1.600"/>',
  laster: '<path d="M1.500 5H14v11.500H1.500z"/><path opacity=".65" d="M15 8.500h4l3.500 4v4H15z"/><circle cx="6" cy="18" r="2.600" stroke="var(--loch)"/><circle cx="18" cy="18" r="2.600" stroke="var(--loch)"/>',
  tank: '<path fill-rule="evenodd" d="M4 3h10v18H4zM6 5v5h6V5z"/><path d="M3 20h12v2H3z"/><path d="M14 11h2.500v6a1.700 1.700 0 0 0 3.400 0V9l-3-3.500" fill="none" stroke="currentColor" stroke-width="1.800"/>',
  krankenwagen: '<path fill-rule="evenodd" d="M1 6h13v3h4l4 4.500V18H1zM6 8v2H4v2.500h2v2h2.500v-2h2V10h-2V8z"/><circle cx="6.500" cy="18.500" r="2.500" stroke="var(--loch)"/><circle cx="17.500" cy="18.500" r="2.500" stroke="var(--loch)"/>',
  erstehilfe: '<path fill-rule="evenodd" d="M8 3h8v3h6v15H2V6h6zm2 2v1h4V5zm.500 5v2.500H8v2.500h2.500V17.500h3V15H16v-2.500h-2.500V10z"/>',
  auto: '<path d="M2 12l2.500-1L7.500 6h8l4 5l3 1.500V17H2z"/><path fill="var(--loch)" d="M8.500 7.500H11V11H6.500zm4 0H15l2.500 3.500h-5z"/><circle cx="6.500" cy="17.500" r="2.600" stroke="var(--loch)"/><circle cx="17.500" cy="17.500" r="2.600" stroke="var(--loch)"/>',
  strasse: '<path d="M8 2h8l5 20H3z"/><path d="M12 4v3M12 10v4M12 17v4" stroke="var(--loch)" stroke-width="1.800"/>',
  lager: '<path d="M1.500 9L12 3l10.500 6v12h-21z"/><path fill="var(--loch)" d="M5.500 12h13v1.600h-13zm0 3h13v1.600h-13zm0 3h13V21h-13z"/>',
  hotel: '<path d="M5 2h14v20H5z"/><path fill="var(--loch)" d="M8 5h2.500v2.500H8zm5.500 0H16v2.500h-2.500zM8 10h2.500v2.500H8zm5.500 0H16v2.500h-2.500zM10 16h4v6h-4z"/><path opacity=".5" d="M2 12h2v10H2zM20 12h2v10h-2z"/>',
  schule: '<path d="M12 2l5.500 5v4H22v11H2V11h4.500V7z"/><path fill="var(--loch)" d="M10 16.500h4V22h-4zM4.500 14H8v3H4.500zM16 14h3.500v3H16z"/><circle cx="12" cy="9" r="2" fill="var(--loch)"/>',
  spielplatz: '<path d="M3 21L8 4h9l5 17M12.500 4v9" fill="none" stroke="currentColor" stroke-width="2.300"/><path d="M9 13h7v2.500H9z"/>',
  landebahn: '<path opacity=".5" d="M8 1h8l4 22H4z"/><path d="M11 3h2v4h-2zm0 7h2v4h-2zm0 7h2v5h-2z"/>',
  kasino: '<path fill-rule="evenodd" d="M4 2h16v20H4zm3.500 2.700a1.500 1.500 0 1 0 0 3a1.500 1.500 0 0 0 0-3m9 11.600a1.500 1.500 0 1 0 0 3a1.500 1.500 0 0 0 0-3M12 7.500q-4.500 3.500-4.500 6q0 2.500 3.500 1.800L10.300 17h3.400L13 15.300q3.500.7 3.500-1.800q0-2.500-4.500-6"/>',
  boerse: '<path d="M5 3v3M5 15v4M12 2v4M12 12v5M19 5v3M19 17v4" stroke="currentColor" stroke-width="1.800"/><path d="M2.800 6h4.400v9H2.800zM16.800 8h4.400v9h-4.400z"/><path opacity=".5" d="M9.800 6h4.400v6H9.800z"/>',
  laden: '<path d="M3 9h18l-2 12H5z"/><path d="M7.500 9q0-6 4.500-6t4.500 6" fill="none" stroke="currentColor" stroke-width="2.200"/>',
  besteck: '<path d="M5 2h1.500v6H8V2h1.500v7a3 3 0 0 1-2 2.800V22H5v-10.200A3 3 0 0 1 3 9V2h1.500v6H5zM14 2c4 0 5.500 4 5.500 8v4H17v8h-3z"/>',
  film: '<path fill-rule="evenodd" d="M2 5h20v14H2zm2 2v2h2V7zm0 4v2h2v-2zm0 4v2h2v-2zm14-8v2h2V7zm0 4v2h2v-2zm0 4v2h2v-2zM9.500 8.500v7l6-3.500z"/>',
  kirche: '<path fill-rule="evenodd" d="M11 1h2v2h2v2h-2v2l4 4v3l4 2v6H3v-6l4-2v-3l4-4V5H9V3h2zm1 14a2 2 0 0 0-2 2v5h4v-5a2 2 0 0 0-2-2"/>',
  zug: '<path fill-rule="evenodd" d="M7 2h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3l3 4h-3l-1.500-2h-7L7 22H4l3-4a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3m-.500 4v5h11V6zM8 13.500a1.500 1.500 0 1 0 0 3a1.500 1.500 0 0 0 0-3m8 0a1.500 1.500 0 1 0 0 3a1.500 1.500 0 0 0 0-3"/>',
  wohnhaus: '<path d="M12 2.500L22 11h-2.500v10h-15V11H2z"/><path fill="var(--loch)" d="M7 13h3.500v3H7zm6.500 0H17v8h-3.500z"/>',
  hammer: '<path d="M3 5.500L8 2h7.500q3 1 4.500 4.500h-5v4H8V8z"/><path opacity=".6" d="M10 11.500h3.500V22H10z"/>',
  waschen: '<path fill-rule="evenodd" d="M3 2h18v20H3zm2.500 2.200v2h5v-2zm6.500 4a5.600 5.600 0 1 0 0 11.200a5.600 5.600 0 0 0 0-11.200M17 4a1.200 1.200 0 1 0 0 2.400A1.200 1.200 0 0 0 17 4"/><path d="M8 14q2-2 4 0t4 0" fill="none" stroke="currentColor" stroke-width="1.800"/>',
  auge: '<path fill-rule="evenodd" d="M1 12q4.500-7.500 11-7.500T23 12q-4.500 7.500-11 7.500T1 12m11-4.200a4.200 4.200 0 1 0 0 8.400a4.200 4.200 0 0 0 0-8.400"/><circle cx="12" cy="12" r="2"/>',
  ohr: '<path d="M6 10a6.500 6.500 0 1 1 11.500 4c-2 2.300-2.500 3-2.800 4.800a3.900 3.900 0 0 1-7.200 1.200" fill="none" stroke="currentColor" stroke-width="2.800"/><path d="M9.700 10.200a2.900 2.900 0 1 1 4.400 2.500c-1.300.9-1.600 1.600-1.600 3" fill="none" stroke="currentColor" stroke-width="2"/>',
  ueber: '<path d="M4 20q0-8 8-8t8-8" fill="none" stroke="currentColor" stroke-width="2.200" stroke-dasharray="3 2.400"/><circle cx="4" cy="20" r="2.700"/><circle cx="20" cy="4" r="2.700"/><circle cx="12" cy="12" r="3.600"/>',
  abwerfen: '<path d="M12 13v8M7 17l5 5.500l5-5.500" fill="none" stroke="currentColor" stroke-width="2.600"/><path opacity=".6" d="M4 2h16v9H4z"/>',
  fliehen: '<path d="M13 4l8 8l-8 8M4 4l8 8l-8 8" stroke="currentColor" stroke-width="3" fill="none"/>',
  halt: '<path d="M6 4h4.500v16H6zM13.500 4H18v16h-4.500z"/>',
  schmieren: '<path d="M2 6h20v13H2z" opacity=".45"/><path d="M2 6h20l-10 8.500z"/><path d="M8 2.500h8v6l-4 3.400l-4-3.400z"/>',
  sonne: '<circle cx="12" cy="12" r="5"/><path d="M12 1.500V5M12 19v3.500M1.500 12H5M19 12h3.500M4.600 4.600L7 7M17 17l2.400 2.400M19.400 4.600L17 7M7 17l-2.400 2.400" stroke="currentColor" stroke-width="2"/>',
  mond: '<path d="M15 2.500A10 10 0 1 0 21.500 16A8.500 8.500 0 0 1 15 2.500"/>',
  lupe: '<path d="M10 3a7 7 0 1 0 0 14a7 7 0 0 0 0-14M15.500 15.500l6 6M10 7v6M7 10h6" fill="none" stroke="currentColor" stroke-width="2.500"/>',
  telegramm: '<path d="M3 3h18v18H3z" opacity=".45"/><path d="M3 3h18v4.500H3zM5.500 10h13v1.800h-13zm0 3.500h13v1.800h-13zm0 3.500h8v1.800h-8z"/>',
  radio: '<path d="M6 8L18 2.500" stroke="currentColor" stroke-width="1.800"/><path fill-rule="evenodd" d="M2 7.500h20V21H2zM8 10a4.300 4.300 0 1 0 0 8.600A4.300 4.300 0 0 0 8 10m6 1v2h5.500v-2zm0 3.800v2h5.500v-2z"/><circle cx="8" cy="14.300" r="2"/>',
  stumm: '<path d="M2 9h5l6-5v16l-6-5H2z"/><path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2.400"/>',
  laut: '<path d="M2 9h5l6-5v16l-6-5H2z"/><path d="M16 8.500q2.500 3.500 0 7M19 5.500q5 6.500 0 13" fill="none" stroke="currentColor" stroke-width="2.200"/>',
  brief: '<path fill-rule="evenodd" d="M4 2h16v20H4zm3 8v1.600h10V10zm0 3.500v1.600h10v-1.600zM7 17v1.600h6V17z"/><path fill="var(--loch)" d="M10.500 4h3v3.500h-3z"/>',
  blitzer: '<path d="M3 4h13v9H3zM8 13h3v9H8z"/><circle cx="9.500" cy="8.500" r="2.800" fill="var(--loch)"/><path d="M18 5l4-2M18.500 8.500H23M18 12l4 2" stroke="currentColor" stroke-width="2"/>',
  plane: '<path d="M2 17q2-8 9-9t11 7v4H2z"/><path d="M6 12.500l2 6M12 8.500v10M17 11l-1.500 7.500" stroke="var(--loch)" stroke-width="1.400"/>',
  rivalen: '<path d="M2 3l3-.5L16 14l-2.500 2.500L3 6zM22 3l-3-.5L8 14l2.500 2.500L21 6z"/><path d="M12.500 18.500l5-5l2 2l-2 1.500l4 4l-1.500 1.500l-4-4l-1.500 2zM11.500 18.500l-5-5l-2 2l2 1.500l-4 4L4 22.500l4-4l1.500 2z" opacity=".7"/>',
  baum: '<path d="M12 1.500l6 8h-3l5 7H4l5-7H6z"/><path opacity=".6" d="M10.500 16.500h3V22h-3z"/>',
};

const ic = (name, klasse) => h('svg.ic', { klasse, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('use', { href: `#z-${Object.hasOwn(Z, name ?? '') ? name : 'ziel'}` }));

// ---------- Wörter und Zahlen ----------

const ganzzahl = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const komma = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
const n0 = (x) => ganzzahl.format(Math.floor(x || 0));
/** Ware wird innen in Paketen zu 100 g gezählt, gezeigt werden nur g und kg. */
const gewicht = (x) => { const g = Math.floor((x || 0) + 1e-6) * 100; return g < 1000 ? `${g} g` : `${komma.format(g / 1000)} kg`; };
const FORDERUNGEN = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
const HOECHSTENS = 20; // mehr als 2 kg geht nicht auf einmal
const stunden = (x) => (x < 1 ? `${Math.round(x * 60)} Minuten` : x === 1 ? '1 Stunde' : `${komma.format(x)} Stunden`);
const gross = (x) => x.replace(/^./, (c) => c.toUpperCase());
const dollar = (x) => (Math.abs(x) >= 1e6 ? `${komma.format(x / 1e6)} Mio $` : `${n0(x)} $`);
const dauer = (s) => { s = Math.max(0, Math.ceil(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const klemmen = (x, a, b) => Math.min(b, Math.max(a, x));
const uhrzeit = (t) => { const m = Math.floor((((t % 1) + 1) % 1) * 144) * 10; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const text = (x, laenge = 200) => { const s = String(x ?? ''); return s.length > laenge ? `${s.slice(0, laenge - 1)}…` : s; };
const eigen = (o, k) => (k != null && Object.hasOwn(o, k) ? o[k] : undefined);

const ROLLEN = {
  spieler: 'Spieler', dealer: 'Dealer', kaempfer: 'Beschützer', laeufer: 'Läufer', arbeiter: 'Arbeiter', passant: 'Unterwegs in der Stadt', polizist: 'Polizei',
  soldat: 'Militär', raeuber: 'Räuber', rivale: 'Rivale', haendler: 'Waffenhändler', kontakt: 'Verkauft am Hafen', politiker: 'Politik', bote: 'Bote',
};
// Reihenfolge in der Übersicht, Mehrzahl und Randfarbe der Köpfe (dieselbe steht in stil.css)
const ROLLENGRUPPEN = { dealer: ['Dealer', '#2f8a55'], laeufer: ['Läufer', '#2a6fb0'], kaempfer: ['Beschützer', '#c8391f'], arbeiter: ['Arbeiter', '#c98a14'] };
// Was jemand tut, in einem Wort
const TUT = { bringen: 'Liefert', holen: 'Holt ab', kaufen: 'Kauft ein', bezahlen: 'Zahlt', reden: 'Redet', verkaufen: 'Verkauft', beschuetzen: 'Wacht', bewachen: 'Wacht', beobachten: 'Beobachtet', verfolgen: 'Beobachtet', warten: 'Wartet', streife: 'Geht Streife', angreifen: 'Kämpft', runde: 'Patrouilliert', produzieren: 'Arbeitet', mitfahren: 'Fährt mit', bote: 'Überbringt' };
const BANDEN = { vipern: 'Vipern', krone: 'Krone', docks: 'Docks', polizei: 'Polizei' };
const WAFFEN = { keine: 'Unbewaffnet', messer: 'Messer', pistole: 'Pistole', mp: 'Maschinenpistole' };
const WERTE = { verkauf: 'Verkauf', kampf: 'Kampf', tempo: 'Tempo' };
const FAHRZEUGE = { lieferwagen: 'Lieferwagen', laster: 'Laster', tarnlaster: 'Eiswagen (getarnt)', bus: 'Bus', streife: 'Streife', auto: 'Auto', schrottkarre: 'Schrottkarre', limousine: 'Limousine', sportwagen: 'Sportwagen' };
const ZUSTAND = { faehrt: 'fährt', wartet: 'wartet', kontrolle: 'wird kontrolliert', flucht: 'auf der Flucht', laedt: 'lädt', unfall: 'hatte einen Unfall' };
const BEFEHL_ZEICHEN = {
  automat: 'geld',
  anheuern: 'leute', entlassen: 'entlassen', einsammeln: 'einsammeln', wareGeben: 'ware', lohn: 'geld', wareKaufen: 'ware', lagern: 'versteck',
  entnehmen: 'einsammeln', bestechen: 'schmieren', lasterSchutz: 'laster', polizeiJagd: 'polizei', ueberfallen: 'angreifen', schiessen: 'angreifen', reisen: 'flugzeug', sagen: 'reden', botschaft: 'bote', klan: 'klan',
  drohen: 'warnung', befoerdern: 'ruf', bauen: 'hammer', ausbauen: 'hoch', reparieren: 'hammer', verkaufen: 'geld', waschen: 'waschen',
  lasterKaufen: 'laster', lasterVerkaufen: 'geld', fahren: 'laster', umleiten: 'ueber', anhalten: 'halt', weiterfahren: 'weiter', abwerfen: 'abwerfen', fliehen: 'fliehen',
  schmieren: 'schmieren', mitfahren: 'wache', fahrplan: 'uhr', fahrplanLoeschen: 'zu', strasseAusbauen: 'strasse', halleBauen: 'lager', bootBestellen: 'boot', stegVerkaufen: 'verkaufen', stegAbgabe: 'verkaufen', bootAuto: 'boot', geldLagern: 'geld', geldAbholen: 'einsammeln', geldVergraben: 'baum', stegAusbauen: 'hammer', hafenWaehlen: 'boot', produzieren: 'labor', lagerHolen: 'einsammeln', lagerBringen: 'lager',
  fragen: 'ohr', informant: 'ohr', informantEntlassen: 'entlassen', informantBezahlen: 'geld', autoVerkaufen: 'geld', vollgas: 'fliehen', arbeiten: 'laden', helfen: 'ansehen', versorgen: 'ansehen', ausspaehen: 'auge', praemie: 'geld', wareNehmen: 'einsammeln', verkaufenAn: 'verkaufen', grossverkauf: 'verkaufen', uebergeben: 'geld', klubKasse: 'geld', klubAusbauen: 'klub', versteckAusbauen: 'hoch', plantageHolen: 'einsammeln', freikaufen: 'geld', filiale: 'flugzeug', auftrag: 'auftrag',
  feldPachten: 'baum', feldKaufen: 'baum', feldBestellen: 'baum', feldErnten: 'einsammeln', feldAbgeben: 'entlassen', feldArbeiter: 'leute', feldUeberfall: 'angreifen', feldAusbauen: 'hammer', dorfHelfen: 'dorf', flugPlanen: 'flugzeug', einkaufen: 'ware', grosshandel: 'verkaufen', beliefern: 'ware', wirtKasse: 'geld', wirtKuendigen: 'entlassen', wirtDruck: 'warnung', hausKaufen: 'wohnhaus', hausVerkaufen: 'geld', hausNutzen: 'wohnhaus', umziehen: 'laster', mannschaftGruenden: 'runde', mannschaftWerben: 'leute', mannschaftVerlegen: 'folgen', mannschaftAufloesen: 'entlassen', kundenFragen: 'ohr', kredithai: 'geld', naeherHolen: 'hoch', beschuldigen: 'warnung', wegschieben: 'runter', falleStellen: 'lupe', anwalt: 'rathaus', befreien: 'fliehen', familieVersorgen: 'wohnhaus', verzeihen: 'reden', umdrehen: 'runde', unfallAnweisung: 'warnung', dienst: 'schmieren', revierSchmieren: 'schmieren', senderBieten: 'geld', senderMeldung: 'radio',
  einsteigen: 'auto', aussteigen: 'folgen', autoKaufen: 'auto', kofferraum: 'ware', bussgeldZahlen: 'bank', bussgeldSchmieren: 'schmieren', kontrolleHalten: 'halt', kontrolleSchmieren: 'schmieren', kontrolleFliehen: 'fliehen',
  tanken: 'tank', kanisterKaufen: 'tank', kanisterLeeren: 'tank', autoAbschleppen: 'laster', krankenwagen: 'krankenwagen', ersteHilfe: 'erstehilfe',
  zeugeBezahlen: 'geld', zeugeDrohen: 'warnung', buendelTragen: 'plane', buendelAblegen: 'runter', buendelVersenken: 'boot', buendelAusladen: 'plane', buendelMelden: 'reden',
  buendelLaden: 'plane', buendelVergraben: 'baum', aufraeumen: 'plane', friedenAnbieten: 'reden', buendnisSprengen: 'rivalen',
};
// Unter „Mehr“ werden lange Listen nach Themen zusammengeklappt
// Was man auf der Karte ein- und ausblenden kann
const KARTENGRUPPEN = { wichtig: ['stern', 'Wichtiges'], lokale: ['besteck', 'Lokale'], leute: ['leute', 'Leute'], besitz: ['besitz', 'Besitz'], kaufen: ['geld', 'Zu kaufen'] };
const GEBIETSFARBE = { ich: '#c8391f', vipern: '#4c7a3f', krone: '#6d4a8a', docks: '#2a6f97', andere: '#c77a16' };
// Fremde auf der Karte gibt es nur als Meldung, und die verblasst nach so vielen Sekunden
const SICHTUNG_BIS = 240, SICHTUNGEN = { streife: ['polizei', 'Streife'], polizist: ['polizei', 'Polizei'], militaer: ['kaserne', 'Militär'], soldat: ['kaserne', 'Militär'], rivale: ['rivalen', 'Rivalen'], spieler: ['leute', 'Mitspieler'] };
const HAUSARTEN = {
  huette: ['Hütte', 'Dünne Wände, wenig Platz, keine Fragen.'],
  haus: ['Haus', 'Platz für eine Familie und ein paar Kisten im Keller.'],
  stadthaus: ['Stadthaus', 'Mehrere Stockwerke und eine Tür, die etwas aushält.'],
  wohnblock: ['Wohnung im Block', 'Viele Nachbarn, da fällt einer mehr nicht auf.'],
  villa: ['Villa', 'Viel Platz und eine Mauer. Man fragt sich, wer hier wohnt.'],
};
// Bekannte Nutzungen in kurzen Worten, unbekannte zeigen den Text aus den Regeln
const NUTZUNGEN = { mieter: 'Vermieten', vermieten: 'Vermieten', leute: 'Leute wohnen hier', versteck: 'Lager', lager: 'Lager', unterschlupf: 'Unterschlupf' };
const GAESTEPLAETZE = { klub: 130, restaurant: 70, bar: 60, diner: 60 };
const THEMENGRUPPEN = {
  Auskünfte: ['fragen', 'informant', 'informantBezahlen', 'informantEntlassen', 'ausspaehen', 'kundenFragen'],
  'Geld und Ware': ['einsammeln', 'wareGeben', 'wareNehmen', 'waffeGeben', 'lohn', 'praemie', 'uebergeben', 'verkaufenAn', 'einkaufen', 'beliefern', 'wirtKasse', 'wirtKuendigen', 'grosshandel', 'grosshandelAnnehmen', 'grosshandelAblehnen', 'grossverkauf', 'flugPlanen', 'waschen', 'kredithai'],
  Vertrauen: ['naeherHolen', 'wegschieben', 'falleStellen', 'beschuldigen', 'verzeihen', 'umdrehen'],
  Gefälligkeiten: ['lasterSchutz', 'polizeiJagd', 'bestechen', 'dienst', 'schmieren', 'revierSchmieren', 'friedenAnbieten', 'senderBieten', 'helfen', 'dorfHelfen'],
  'Drohen und angreifen': ['drohen', 'wirtDruck', 'ueberfallen', 'angreifen', 'feldUeberfall'],
  Ausbau: ['ausbauen', 'feldAusbauen', 'klubAusbauen', 'versteckAusbauen', 'wegAusbauen', 'strasseAusbauen'],
  Mannschaft: ['mannschaftGruenden', 'mannschaftWerben', 'mannschaftVerlegen', 'mannschaftAufloesen'],
  Arbeit: ['auftrag', 'befoerdern', 'feldArbeiter', 'zustaendig', 'entlassen', 'anheuern'],
};
const INTRO = 'Puerto Blanco, Sommer 1984. Die Werft hat zu, die Miete ist zwei Monate offen, und deiner Mutter hast du gesagt, es sei alles geregelt. Du bist kein Gangster. Du brauchst nur ein bisschen Geld, nur dieses eine Mal.';
const GRUPPEN = {
  wareGeben: 'Ware geben', waffeGeben: 'Waffe geben', wareKaufen: 'Ware kaufen', waffeKaufen: 'Waffen', lagern: 'Einlagern', entnehmen: 'Herausnehmen',
  anheuern: 'Anheuern als', bestechen: 'Gefälligkeiten', reisen: 'Reisen', lagerHolen: 'Aus dem Lager nehmen', lagerBringen: 'Ins Lager bringen', waschen: 'Geld waschen', lasterKaufen: 'Fuhrpark',
  autoKaufen: 'Autos', fragen: 'Fragen', informantBezahlen: 'Lohn für Auskünfte', senderBieten: 'Etwas zustecken', praemie: 'Prämie', dienst: 'Gefälligkeiten', kofferraum: 'Kofferraum',
};
// Nur falls eine Möglichkeit kein `zahlart` mitbringt
const NUR_BANK = new Set(['bauen', 'ausbauen', 'strasseAusbauen', 'lasterKaufen', 'autoKaufen', 'reparieren', 'bussgeldZahlen']);
// Ein halber Satz, was man sich damit einhandelt
const FOLGEN = { wirtDruck: 'Wirkt schnell, kostet Vertrauen und macht die Polizei aufmerksam.' };
const NACHFRAGEN = new Set(['beschuldigen', 'entlassen', 'verkaufen', 'lasterVerkaufen', 'ueberfallen', 'informantEntlassen', 'wirtKuendigen', 'wirtDruck', 'mannschaftAufloesen', 'hausVerkaufen']);
const ORTE = {
  versteck: ['versteck', 'Das Haus deiner Familie. Hier schläfst du, hier liegt dein Erspartes.'],
  feld: ['baum', 'Rote Erde, viel Sonne und niemand, der Fragen stellt.'],
  kontakt: ['ware', 'Verkauft jedem, der bar zahlt. Fragt nichts, merkt sich alles.'],
  waffen: ['pistole', 'Vorne Angelbedarf, hinten der Rest. Nur Bargeld.'],
  polizei: ['polizei', 'Hier arbeitet, wer dich sucht. Manche verhandeln.'],
  rathaus: ['rathaus', 'Genehmigungen, Gefälligkeiten, volle Terminkalender.'],
  kaserne: ['kaserne', 'Das Militär hält den Luftraum frei. Oder eben nicht.'],
  flugplatz: ['flugzeug', 'Eine Piste, zwei Zöllner und viel Fracht.'],
  bootssteg: ['boot', 'Nachts legen hier Boote ohne Lichter an.'],
  klub: ['klub', 'Laut genug, dass niemand mithört.'],
  labor: ['labor', 'Abgelegen, bewacht, immer in Betrieb.'],
  dorf: ['dorf', 'Hier findest du Leute, die Arbeit suchen.'],
  laden: ['laden', 'Ehrliche Arbeit, ehrlicher Lohn.'],
  boerse: ['boerse', 'Hier spielen die Leute mit Krawatte.'],
  kasino: ['kasino', 'Das Haus gewinnt. Meistens.'],
  bank: ['bank', 'Hier wird Bargeld zu sauberem Geld. Nur damit kaufst du Häuser, Autos und Aktien.'],
  automat: ['geld', 'Gibt am Tag bis zu 500 $ von deinem Konto her.'],
  autohaus: ['auto', 'Neu, gebraucht, keine Fragen zum Kofferraum.'],
  radio: ['radio', 'Den Sender hört die ganze Stadt. Der Moderator hört auf Umschläge.'],
  pirat: ['radio', 'Ein Schuppen mit Antenne. Weiß viel über die Straße und verkauft es gern.'],
  maut: ['strasse', 'Hier wird gern kontrolliert.'],
  wald: ['baum', 'Kein Haus, kein Licht, kein Empfang.'],
  sumpf: ['baum', 'Hierher verirrt sich niemand freiwillig.'],
  klippen: ['baum', 'Nur Wind und Brandung.'],
  restaurant: ['besteck', 'Weiße Tischdecken, leise Gespräche, lange Rechnungen.'],
  bar: ['klub', 'Hier kennt der Wirt deinen Namen und dein Getränk.'],
  diner: ['besteck', 'Kaffee bis zum Morgen. Hier frühstückt die halbe Stadt.'],
  kino: ['film', 'Zwei Vorstellungen am Abend, und es ist schön dunkel.'],
  kirche: ['kirche', 'Hier kommen alle einmal vorbei, manche mit gesenktem Blick.'],
  strand: ['sonne', 'Sand, Radios und Leute, die Zeit haben.'],
  bahnhof: ['zug', 'Koffer, Abschiede und ein Fahrplan mit viel Fantasie.'],
  gueterbahnhof: ['zug', 'Lange Züge, viele Kisten, wenige Kontrolleure.'],
  eckladen: ['laden', 'Brot, Batterien und der neueste Klatsch.'],
  wache: ['polizei', 'Ein kleiner Posten mit großem Fenster zur Straße.'],
  schule: ['schule', 'Lärm bis zum Nachmittag, danach Stille.'],
  universitaet: ['schule', 'Viele junge Leute, wenig Schlaf.'],
  hotel: ['hotel', 'Hier fragt niemand, warum du nur eine Nacht bleibst.'],
  terminal: ['flugzeug', 'Koffer, Durchsagen und viel Zoll.'],
  werkstatt: ['hammer', 'Öl, Funken und ein Meister, der gern flucht.'],
  tankstelle: ['tank', 'Fahr an die Säule oder hol einen Kanister.'],
  stadion: ['stern', 'Am Spieltag ist das halbe Viertel hier.'],
  denkmal: ['stern', 'Ein Gründer aus Bronze und viele Tauben.'],
  riesenrad: ['stern', 'Von oben sieht die Stadt friedlich aus.'],
  leuchtturm: ['stern', 'Er sieht jedes Boot. Der Wärter meistens auch.'],
  wasserturm: ['stern', 'Weithin zu sehen, ein guter Treffpunkt.'],
  huegel: ['radio', 'Antennen, Wind und die ganze Stadt zu Füßen.'],
};
// Kennungen wie bar_3 gehören zur Art bar
const ortsart = (id) => String(id).replace(/_\d+$/, '');
const GELDSPIELE = new Set(['laden', 'boerse', 'kasino', 'bank']);
const SENDER = { radio: 'welle', pirat: 'pirat' };
const SENDERNAMEN = { welle: 'Radio Welle', pirat: 'Piratensender' };
const BAUARTEN = {
  wohnhaus: { bild: 'haus_a', text: 'Miete, die jeden Tag kommt. Klein, aber sicher.' },
  laden: { bild: 'laden_a', text: 'Verdient jeden Tag von allein und du kannst Bargeld waschen. Ware kannst du auch verstecken.' },
  hotel: { bild: 'hotel', text: 'Volle Zimmer auf dem Papier. Wäscht viel, kostet viel.' },
  spielplatz: { bild: 'spielplatz', text: 'Bringt kein Geld, aber das Viertel mag dich dafür.' },
  schule: { bild: 'schule', text: 'Bringt kein Geld, aber sehr viel Ansehen.' },
  lager: { bild: 'lagerhalle', text: 'Ziel für deine Laster. Höhere Stufen: mehr Platz, bessere Tarnung.' },
  landebahn: { bild: 'landebahn', text: 'Eigene Flüge ohne Zoll. Braucht Freunde beim Militär.' },
};
const bauname = (art) => eigen(BAUTEN, art)?.name ?? 'Gebäude';
const MIT_LAGER = new Set(['lager', 'hotel', 'laden']);
const THEMEN = {
  firma: ['geld', 'Weißt du etwas über eine Firma?', 'Börsentipp'],
  hitze: ['fahndung', 'Wie nervös ist die Polizei hier?', 'Stimmung im Viertel'], razzia: ['warnung', 'Ist eine Razzia geplant?', 'Razzia'], revier: ['polizei', 'Wird das Revier ausgetauscht?', 'Revier'],
  streifen: ['auge', 'Wo fahren die Streifen?', 'Streifen'], radar: ['blitzer', 'Wo wird geblitzt?', 'Radarfallen'], militaer: ['kaserne', 'Kommt das Militär?', 'Militär'], angriff: ['angreifen', 'Hat es jemand auf mich abgesehen?', 'Angriff'],
  lager: ['lager', 'Wo lagern die anderen?', 'Lager der anderen'], verraeter: ['ohr', 'Redet jemand von meinen Leuten?', 'Verräter'], geschaeft: ['geld', 'Kommt bald ein Geschäft rein?', 'Geschäft'],
  wer_zahlt: ['schmieren', 'Bezahlt dich noch jemand?', 'Wer noch zahlt'],
};
const SICHER = ['', 'hat es irgendwo gehört', 'ist sich ziemlich sicher', 'schwört es'];

// Bilder dürfen fehlen, dann zeichnen wir selbst
let baubilder = {};
const baukastenbilder = new Map(), kopfbilder = new Map();
let pixelbauten = false;
// Pixelkunst nur in ganzen Vielfachen zeigen, ältere große Bilder weich verkleinern
const scharf = (e) => e.currentTarget.classList.toggle('pixel', pixelbauten && e.currentTarget.src.startsWith('data:') || e.currentTarget.naturalWidth <= 64);
const fehlend = new Set();

// ---------- Grundhandlungen: eine Handlung, zwei Wege (selbst machen oder jemanden schicken) ----------

// arten: was man als Ziel antippen darf; was: Auswahl dazu, das erste ist voreingestellt
const HANDLUNGEN = {
  bringen: { zeichen: 'ware', name: 'Bringen', frage: 'Wohin bringen?', arten: ['figur', 'ort', 'platz'], was: { ware: 'Ware', geld: 'Geld', messer: 'Messer', pistole: 'Pistole', mp: 'MP' } },
  holen: { zeichen: 'einsammeln', name: 'Holen', frage: 'Bei wem oder wo abholen?', arten: ['figur', 'ort', 'platz'], was: { geld: 'Geld', ware: 'Ware' } },
  bezahlen: { zeichen: 'geld', name: 'Bezahlen', frage: 'Wen bezahlen?', arten: ['figur', 'ort'] },
  kaufen: { zeichen: 'laden', name: 'Kaufen', frage: 'Wo einkaufen?', arten: ['ort', 'figur'], was: { ware: 'Ware', messer: 'Messer', pistole: 'Pistole', mp: 'MP' } },
  verkaufen: { zeichen: 'verkaufen', name: 'Verkaufen', frage: 'In welchem Viertel?', arten: ['viertel'] },
  reden: { zeichen: 'reden', name: 'Reden', frage: 'Mit wem reden?', arten: ['figur', 'ort'], was: { fragen: 'Fragen', anheuern: 'Anheuern', botschaft: 'Nachricht', drohen: 'Drohen' } },
  beschuetzen: { zeichen: 'wache', name: 'Beschützen', frage: 'Wen oder was beschützen?', arten: ['figur', 'ort', 'platz'] },
  beobachten: { zeichen: 'auge', name: 'Beobachten', frage: 'Wen oder was beobachten?', arten: ['figur', 'ort'] },
  angreifen: { zeichen: 'angreifen', name: 'Angriff schicken', frage: 'Wen oder was angreifen?', arten: ['figur', 'viertel', 'ort'] },
};
// Warten kann nur, wer unterwegs ist. Deshalb steht es nicht bei den Handlungen.
const SCHRITTE = { ...HANDLUNGEN, warten: { zeichen: 'uhr', name: 'Warten' } };
// Zwischenschritte auf dem Weg zum fertigen Auftrag
const UNTERWEGS = new Set(['los', 'ziel', 'wer', 'handlung', 'schicken', 'dort', 'personen']);
// Diese Befehle haben eigene Knöpfe und stehen nicht noch einmal in der Liste
const MIT_KNOPF = new Set(['mannschaftPlus', 'mannschaftMinus', 'mannschaftRufen', 'mannschaftHeim', 'mannschaftQuelle', 'mannschaftKasse', 'mannschaftVerlegen', 'mannschaftWaffe', 'mannschaftBegleiten', 'umbenennen', 'vertreiben']);
const SUMMEN = [0, 100, 200, 500, 1000, 2000, 3000, 5000, 10000, 20000, 50000, 100000];
const WARTEZEITEN = [0.5, 1, 2, 3, 4, 6, 8, 12, 24];
const ABSTAENDE = [1, 2, 3, 4, 6, 8, 12, 24, 48];
const ZWECKE = { lohn: 'Lohn', schmiergeld: 'Schmiergeld', informant: 'Informant', sender: 'Radio' };
const MITTEL = { egal: 'Egal', fuss: 'Zu Fuß', bus: 'Bus', auto: 'Auto' };
const KREISE = ['', 'Innerer Kreis', 'Vertraute', 'Leute', 'Rand'];
const DANACH = { zurueck: 'kommt zurück', warten: 'wartet dort', folgen: 'folgt dir' };
const DANACH_SATZ = { zurueck: 'dann zurück', warten: 'wartet dann dort', folgen: 'kommt dann zu dir' };

// [Ansicht, Zeichen, Name, Taste, ab wann sichtbar]: Am Anfang nur das Nötigste, der Rest kommt dazu, wenn er wichtig wird
const MENUE = [
  ['karte', 'karte', 'Karte', '1', () => true],
  ['leute', 'leute', 'Leute', '2', (o) => o.leute().length > 0 || o.trupps().length > 0],
  ['auftraege', 'auftrag', 'Ziele', '3', () => true],
  ['besitz', 'besitz', 'Besitz', '4', (o) => o.imp.konto.bank >= 1500 || o.bauten().length > 0 || o.meineLaster().length > 0 || o.felder().length > 0 || o.haeuser().length > 0 || o.hallen().length > 0 || o.kundschaft().length > 0],
  ['reden', 'reden', 'Reden', 't', (o) => o.netz.spieler.length > 0],
  ['gehoert', 'ohr', 'Gehört', '5', (o) => o.wissen().length > 0 || o.imp.spitzel?.informanten?.size > 0],
  ['wege', 'boot', 'Wege', '6', (o) => o.imp.konto.ware + o.imp.konto.lagerWare >= 15 || o.boote().length > 0 || o.imp.wege?.flugzeug > 0],
  ['rivalen', 'rivalen', 'Rivalen', '7', (o) => o.imp.konto.tag >= 3 || [...o.imp.gebiete.values()].some((g) => g.besitzer === 'ich')],
  ['klan', 'klan', 'Klan', '8', (o) => o.netz.spieler.length > 0],
];
const STILL = { dx: 0, dy: 0 };

export class Oberflaeche {
  constructor(wurzel, rueckrufe) {
    this.r = rueckrufe;
    this.imp = null;
    this.netz = { bereit: false, status: '', raum: null, spieler: [] };
    this.blatt = null;            // offener Dialog: { art, ... }
    this.stapel = [];             // Dialoge für „zurück“
    this.zettel = [];             // sichtbare Meldungen
    this.verlauf = [];
    this.kartenfilter = { ...this.merker('kartenfilter', {}) };
    this.antwort = null;          // Antwort auf den letzten Befehl, steht unten im Dialog
    this.eingabe = {};            // Entwürfe in Textfeldern
    this.sicher = null;           // Knopf, der noch einmal gedrückt werden muss
    this.stick = STILL;
    this.schritt = this.merker('schritte', 0);
    this.gesehen = new Map();     // Figur -> letztes Leben, um Angriffe zu erkennen
    this.offen = new Set(['karte', 'auftraege']);
    this.neu = new Set();
    this.besucht = new Set(this.merker('besucht', []));
    this.radio = this.merker('radio', { sender: 'welle', stumm: false });
    this.schmal = matchMedia('(max-width: 760px), (max-height: 480px)');

    wurzel.classList.add('oberflaeche');
    const vorrat = document.createElementNS(SVG, 'svg');
    vorrat.setAttribute('class', 'vorrat');
    vorrat.setAttribute('aria-hidden', 'true');
    vorrat.innerHTML = Object.entries(Z).map(([id, pfad]) => `<symbol id="z-${id}" viewBox="0 0 24 24">${pfad}</symbol>`).join(''); // feste Zeichen von oben
    const teil = (klasse) => { const el = document.createElement('div'); el.className = klasse; return el; };
    this.hud = teil('hud');
    this.alarm = teil('alarm');
    this.meldungen = teil('meldungen');
    this.meldungen.setAttribute('role', 'log');
    this.meldungen.setAttribute('aria-live', 'polite');
    this.dialog = teil('dialog');
    this.blitz = teil('blitz');
    this.blitz.setAttribute('aria-hidden', 'true');
    this.wurzel = wurzel;
    wurzel.append(vorrat, this.hud, this.minikarte(), this.steuerkreis(), this.meldungen, this.dialog, this.alarm, this.blitz);
    // Status und Einladen gehören start.js, stehen aber in unserer Anzeige
    this.leiste = document.getElementById('leiste');
    if (this.leiste) wurzel.append(this.leiste);

    // Beim Tippen in Feldern darf die Figur nicht loslaufen
    const stumm = (e) => { if (e.key !== 'Escape' && e.target.matches?.('input, textarea')) e.stopPropagation(); };
    for (const typ of ['keydown', 'keyup']) wurzel.addEventListener(typ, stumm);
    addEventListener('keydown', (e) => this.taste(e));
    fetch('bilder/bauten.json').then((a) => (a.ok ? a.json() : null)).then((d) => {
      if (!d?.bilder) return;
      const bild = new Image();
      bild.onload = async () => {
        const fertig = {};
        pixelbauten = d.massstab < 1;
        for (const { bild: name } of Object.values(BAUARTEN)) {
          const b = eigen(d.bilder, name);
          if (!b) continue;
          const c = document.createElement('canvas'), m = pixelbauten ? 1 : Math.min(152 / b.w, 116 / b.h, 1);
          c.width = Math.max(1, b.w * m); c.height = Math.max(1, b.h * m);
          c.getContext('2d').drawImage(bild, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height);
          fertig[name] = c.toDataURL('image/png');
        }
        baubilder = fertig;
        this.malen();
      };
      bild.src = `bilder/${/^[\w-]+\.(webp|png)$/.test(d.datei) ? d.datei : 'bauten.webp'}`;
    }).catch(() => {});
  }

  merker(name, sonst) { try { return JSON.parse(localStorage.getItem(`sk-${name}`)) ?? sonst; } catch { return sonst; } }
  merken(name, wert) { try { localStorage.setItem(`sk-${name}`, JSON.stringify(wert)); } catch { /* privater Modus */ } }

  // ----- Schnittstelle nach außen -----

  aktualisieren(imperium, netzInfo) {
    const erstes = !this.imp;
    this.imp = imperium;
    if (netzInfo) this.netz = { ...netzInfo, spieler: netzInfo.spieler ?? [] };
    this.angriffeMerken();
    this.schritteWeiter();
    this.kundenMerken();
    this.gesagtMerken();
    this.gespraechPflegen();
    this.bereicheOeffnen(erstes);
    const v = this.viertelAn(imperium.ich.x, imperium.ich.y);
    if (v && !this.besucht.has(v.id)) { this.besucht.add(v.id); this.merken('besucht', [...this.besucht]); }
    const e = imperium.entscheidung;
    if (e && e.id !== this.letzteEntscheidung) {
      this.letzteEntscheidung = e.id;
      if (!this.blatt && !this.unterwegs()) this.oeffnen({ art: 'entscheidung' }, false);
    }
    const briefe = imperium.fahren?.vorladungen ?? [];
    this.briefe ??= new Set(briefe.map((b) => b.id));
    for (const b of briefe) if (!this.briefe.has(b.id)) { this.briefe.add(b.id); this.blitzen(); }
    this.malen();
  }

  meldung({ text: t, art = 'info' }) {
    t = text(t, 240);
    if (!t || (this.verlauf[0]?.text === t && Date.now() - this.verlauf[0].zeit < 1500)) return;
    const m = this.notieren(t, art);
    this.zettel.push(m);
    if (this.zettel.length > 2) this.zettel.shift();
    this.zettelMalen();
    setTimeout(() => { this.zettel = this.zettel.filter((z) => z !== m); this.zettelMalen(); }, art === 'schlecht' ? 8000 : 5500);
  }

  notieren(t, art) {
    const m = { id: (this.nr = (this.nr ?? 0) + 1), text: t, art: ['gut', 'schlecht'].includes(art) ? art : 'info', zeit: Date.now() };
    this.verlauf.unshift(m);
    this.verlauf.length = Math.min(this.verlauf.length, 40);
    return m;
  }

  figurOeffnen(id) { if (this.figur(id)) this.oeffnen({ art: 'figur', id }); }

  /** Orte, Bauplätze, geparkte Autos und Bündel. */
  ortOeffnen(id) {
    // In der Stadt ist das Zuhause eine Haustür. Das Haus am alten Fleck gehört vielleicht jemand anderem.
    if (id === 'versteck' && this.imp.heim && this.karteId() === 'stadt') {
      const o = this.karte().orte.versteck;
      id = (this.karte().tueren ?? []).map((t) => ({ t, d: Math.hypot(t.x - o.x, t.y - o.y) })).filter((x) => x.d < 150).sort((a, b) => a.d - b.d)[0]?.t.id;
      if (!id || (id !== this.imp.heim.tuer && !this.haus(id))) return;
    }
    if (id === this.imp.heim?.tuer) id = 'versteck';
    if (GELDSPIELE.has(ortsart(id))) { this.schliessen(); this.r.geldspiel?.(ortsart(id)); return; }
    this.oeffnen({ art: this.platz(id) ? 'platz' : 'ort', id });
  }

  fahrzeugOeffnen(id) { this.oeffnen(this.meineLaster().some((f) => f.id === id) ? { art: 'laster', id } : { art: 'karte', wahl: { art: 'fahrzeug', id } }); }
  lasterKarte(id) { this.oeffnen({ art: 'karte', wahl: { art: 'fahrzeug', id } }); }

  /** Kurzer Lichtblitz einer Radarfalle. */
  blitzen() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.blitz.classList.remove('an');
    void this.blitz.offsetWidth; // Animation neu starten
    this.blitz.classList.add('an');
  }

  schliessen() {
    if (!this.blatt) return;
    if (this.blatt.art === 'figur') this.r.auswahl?.(null);
    this.zielSuche(null);
    this.blatt = null;
    this.stapel = [];
    this.antwort = null;
    this.gespraechPflegen();
    this.malen();
    if (this.vorher?.isConnected) this.vorher.focus({ preventScroll: true });
    this.vorher = null;
  }

  /** Einmal zu Beginn eines neuen Spiels: ein kurzer Moment über dem ganzen Bild, jeder Tipp und jede Taste schließt ihn. */
  einstieg() {
    if (this.vorspann) return;
    const el = this.vorspann = document.createElement('button'), bild = document.getElementById('hafen');
    el.type = 'button';
    el.className = 'vorspann';
    if (bild) el.append(bild); // die Startseite ist zu und braucht es nicht mehr
    const zettel = document.createElement('span'), [ort, ...rest] = INTRO.split('. ');
    zettel.className = 'vorspann-text';
    for (const [tag, inhalt] of [['b', `${ort}.`], ['span', rest.join('. ')], ['small', 'Weiter']]) { const t = document.createElement(tag); t.textContent = inhalt; zettel.append(t); }
    el.append(zettel);
    const zu = (e) => {
      if (e.type === 'keydown' && (e.repeat || ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key))) return;
      e.preventDefault();
      e.stopPropagation();
      removeEventListener('keydown', zu, true);
      el.remove();
    };
    el.addEventListener('click', zu);
    addEventListener('keydown', zu, true);
    (this.wurzel.parentElement ?? this.wurzel).append(el);
    el.focus({ preventScroll: true });
  }

  richtung() { return this.stick; }

  // ----- Gespräch: Wer angetippt ist, bleibt stehen, bis das Fenster zu ist -----

  gespraechPflegen() {
    const id = [...this.stapel, this.blatt].filter((b) => b?.art === 'figur' && b.id !== this.imp?.ich?.id).at(-1)?.id ?? null, jetzt = Date.now();
    const still = (typ, figur) => { try { this.r.befehl?.(typ, { figur }); } catch { /* kennen die Regeln noch nicht */ } };
    if (this.gespraech && this.gespraech.id !== id) { still('gespraechEnde', this.gespraech.id); this.gespraech = null; }
    if (!id || jetzt - (this.gespraech?.seit ?? 0) < 10000) return;
    this.gespraech = { id, seit: jetzt };
    still('ansprechen', id);
  }

  /** Was Mitspieler in Hörweite sagen, steht auch als Meldung da. Die Sprechblase allein übersieht man. */
  gesagtMerken() {
    this.gesagt ??= new Map();
    for (const [id, p] of this.imp.fremde ?? []) {
      const f = p.figuren?.find((x) => x.art === 'spieler'), t = f?.spruch || '';
      if (this.gesagt.get(id) === t) continue;
      this.gesagt.set(id, t);
      if (t && f.karte === this.imp.ich.karte && this.abstand(f) < 420) this.meldung({ text: `${text(p.name, 16)}: „${text(t, 160)}“` });
    }
  }

  // ----- Dialoge öffnen und schließen -----

  oeffnen(blatt, fokus = true) {
    if (this.blatt) this.stapel.push(this.blatt);
    else this.vorher = document.activeElement;
    this.zeigen(blatt, fokus);
  }

  zeigen(blatt, fokus = true) {
    if (this.blatt?.art === 'figur' && blatt.art !== 'figur') this.r.auswahl?.(null);
    blatt.nr = this.blattNr = (this.blattNr ?? 0) + 1;
    this.blatt = blatt;
    this.antwort = null;
    this.sicher = null;
    this.neu.delete(blatt.art);
    if (blatt.art === 'figur') this.r.auswahl?.(blatt.id);
    this.zielSuche(blatt.art === 'ziel' ? blatt : null);
    this.malen();
    if (fokus) this.dialog.querySelector('.blatt')?.focus({ preventScroll: true });
  }

  /** Solange ein Ziel gesucht wird, meldet das Spiel den Tipp in die Welt hierher statt einen Dialog zu öffnen. */
  zielSuche(blatt) {
    if (!blatt && !this.sucht) return;
    this.sucht = !!blatt;
    this.r.zielWaehlen?.(blatt ? { arten: blatt.arten, fertig: (ziel) => { if (this.blatt === blatt && ziel) blatt.fertig(ziel); } } : null);
  }

  zurueck() {
    const b = this.stapel.pop();
    if (b) this.zeigen(b); else this.schliessen();
  }

  umschalten(art, mehr) {
    if (this.blatt?.art === art && !this.stapel.length) return this.schliessen();
    this.stapel = [];
    if (!this.blatt) this.vorher = document.activeElement;
    this.zeigen({ art, ...mehr });
  }

  taste(e) {
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !this.imp || this.geldspielOffen()) return;
    if (e.key === 'Escape' && this.blatt) { e.preventDefault(); this.zurueck(); return; }
    if (e.target.matches?.('input, textarea')) return;
    const m = MENUE.find((x) => x[3] === e.key.toLowerCase() && this.offen.has(x[0]));
    if (!m) return;
    e.preventDefault();
    this.umschalten(m[0]);
    if (m[0] === 'reden') this.dialog.querySelector('input')?.focus();
  }

  geldspielOffen() {
    const g = document.getElementById('geldspiele');
    return !!g && [...g.children].some((k) => k.offsetHeight > 0);
  }

  /** Beim Lenken, Fahren und Spielen soll sich nichts ungefragt darüberlegen. */
  unterwegs() { return !!(this.stick.dx || this.stick.dy || this.imp.fahren?.auto || this.geldspielOffen()); }

  bereicheOeffnen(erstes) {
    for (const [art, , , , ab] of MENUE) {
      if (this.offen.has(art) || !ab(this)) continue;
      this.offen.add(art);
      if (!erstes) this.neu.add(art);
    }
  }

  // ----- Daten -----

  figur(id) {
    const { imp } = this;
    if (!imp || id == null) return null;
    if (id === 'ich' || imp.ich?.id === id) return imp.ich;
    const f = imp.figuren.get(id);
    if (f) return f;
    for (const [netzId, m] of imp.fremde ?? []) for (const x of m.figuren ?? []) if (x.id === id) return { ...x, netzId, klan: m.klan, chef: m.name };
    return null;
  }

  eigene(f) { return !!f && f.besitzer === 'ich' && f !== this.imp.ich && f.art !== 'spieler'; }
  trupps() { return [...(this.imp.bewohner?.mannschaften?.liste?.values() ?? [])]; }
  leute() { return [...this.imp.figuren.values()].filter((f) => this.eigene(f)); }
  /** Häuser hängen an der Haustür: zu verkaufen oder schon jemandes Eigentum. */
  haus(id) {
    const da = this.imp.haeuser?.get?.(id);
    for (const k of new Set([this.karte(), ...Object.values(KARTEN)])) { const t = k.tueren?.find((x) => x.id === id && (x.kaeuflich || da)); if (t) return t; }
    return null;
  }
  meinHaus(id) { const x = this.imp.haeuser?.get?.(id); return !!x && (x.besitzer === undefined || x.besitzer === 'ich'); }
  haeuser() { return [...(this.imp.haeuser?.keys?.() ?? [])].filter((id) => this.meinHaus(id) && this.haus(id)); }
  hausArt(t) { return eigen(HAUSARTEN, t.klasse) ?? eigen(HAUSARTEN, String(t.bild ?? '').replace(/_[a-z0-9]$/, '')) ?? HAUSARTEN.haus; }
  hausName(t) { return text(t.name, 30) || `${this.hausArt(t)[0]}, ${this.viertelName(t.viertel)}`; }
  bauten() { return [...(this.imp.bauten ?? [])].filter(([, g]) => g.besitzer === 'ich'); }
  fahrzeuge() { return [...(this.imp.logistik?.fahrzeuge?.values() ?? [])]; }
  meineLaster() { return this.fahrzeuge().filter((f) => f.besitzer === 'ich'); }
  wissen() { return this.imp.spitzel?.wissen ?? []; }
  weiss(thema, bezug) { return this.imp.spitzel?.weiss?.(thema, bezug) ?? null; }
  karteId() { return Object.hasOwn(KARTEN, this.imp.ich?.karte) ? this.imp.ich.karte : 'stadt'; }
  karte() { return KARTEN[this.karteId()]; }
  /** Das eigene Zuhause. In der Stadt hat jeder ein anderes, `orte.versteck` ist dort nur ein Haus von vielen. */
  /** Kleine Lagerhallen an Hafen, Flugplatz und Bahnhof. Dort kommt an, was man bestellt hat. */
  hallen() { return this.karteId() === 'stadt' ? [...(this.imp.logistik?.hallen?.values?.() ?? [])] : []; }
  halle(id) { return id ? this.imp.logistik?.hallen?.get?.(id) ?? null : null; }
  zuhause() { return this.karteId() === 'stadt' ? this.imp.heim ?? null : this.karte().orte.versteck ?? null; }
  ortPunkt(id) { return this.halle(id) ? this.halle(id) : id === 'versteck' ? this.zuhause() : this.karte().orte[id]; }
  hingehen(id) { this.schliessen(); this.r.ortWaehlen?.(id === 'versteck' && this.karteId() === 'stadt' ? this.imp.heim?.tuer ?? id : id); }
  viertel(id) { return Object.values(KARTEN).flatMap((k) => k.viertel).find((v) => v.id === id); }
  viertelName(id) { return this.viertel(id)?.name ?? 'unbekannt'; }
  viertelAn(x, y) { return this.karte().viertel.find((v) => x >= v.x && y >= v.y && x < v.x + v.b && y < v.y + v.h); }
  /** Viertel, die man besitzen kann, also ohne Umland. */
  gebiete() { return this.karte().viertel.filter((v) => v.id !== 'umland'); }
  platz(id) { for (const k of Object.values(KARTEN)) for (const p of k.bauplaetze ?? []) if (p.id === id) return p; return null; }
  abstand(p) { const { ich } = this.imp; return Math.hypot(p.x - ich.x, p.y - ich.y); }

  /** Kennt man das Viertel? Man war dort, hat Leute dort oder hat etwas gehört. */
  kennt(id) {
    return this.besucht.has(id) || this.imp.gebiete.get(id)?.besitzer === 'ich' || this.wissen().some((w) => w.viertel === id) || this.leute().some((f) => f.auftrag?.viertel === id) || this.trupps().some((m) => m.ort === id);
  }

  ortName(id) {
    if (this.halle(id)) return text(this.halle(id).name, 40);
    if (id === 'versteck') return this.imp.ich.karte === 'stadt' ? 'Dein Zuhause' : text(this.karte().orte.versteck?.name ?? 'Unterschlupf', 30);
    for (const k of Object.values(KARTEN)) if (Object.hasOwn(k.orte, id)) return k.orte[id].name;
    const p = this.platz(id), haus = this.haus(id);
    if (haus) return this.hausName(haus);
    if (p) { const g = this.imp.bauten?.get(id); return `${g?.art ? bauname(g.art) : 'Bauplatz'} ${this.viertelName(p.viertel)}`; }
    return text(this.figur(id)?.name ?? 'unbekannt', 24);
  }

  besitzerName(b) { return b == null ? 'niemand' : b === 'ich' ? 'du' : eigen(BANDEN, b) ?? text(this.netz.spieler.find((s) => s.id === b)?.name ?? b, 16); }
  besitzerKlasse(b) { return b == null ? 'frei' : b === 'ich' ? 'ich' : eigen(BANDEN, b) ? b : 'andere'; }

  vermoegen() {
    const { imp } = this, v = typeof imp.vermoegen === 'function' ? imp.vermoegen() : imp.vermoegen;
    if (Number.isFinite(v)) return v;
    const k = imp.konto;
    return (k.geld || 0) + (k.lagerGeld || 0) + (k.bank || 0) + Object.values(imp.depot ?? {}).reduce((s, d) => s + (d.stueck || 0) * (d.einstand || 0), 0);
  }

  moeglich(id) {
    const liste = this.r.moeglich?.(id) ?? [], alle = liste.length ? liste : this.imp.logistik?.moeglich?.(id) ?? [];
    // Dieselbe Sache in mehreren Mengen ist ein Knopf mit Schieberegler
    const raus = [], nach = new Map(), menge = (a) => a.daten.menge ?? 0;
    for (const a of alle) {
      if (a.regler || a.daten?.lager || !['wareKaufen', 'einkaufen', 'praemie'].includes(a.befehl)) { raus.push(a); continue; }
      const s = [a.befehl, a.daten.sorte, a.daten.lieferant, a.daten.figur].join('|'), i = nach.get(s);
      if (i === undefined) { nach.set(s, raus.length); raus.push(a); } else if (!a.gesperrt && (raus[i].gesperrt || menge(a) > menge(raus[i]))) raus[i] = a;
    }
    return raus;
  }

  /** Kleinste Grenze mit ihrem Grund: [[Zahl, Grund], ...] */
  knapp(l) { const [max, grund] = l.reduce((a, b) => (b[0] < a[0] ? b : a)); return { max: Math.max(0, Math.floor(max)), grund }; }

  /** Regler für eine Menge. Bringen die Regeln keinen mit, folgt er aus der vollen Menge im Eintrag. */
  reglerVon(a) {
    const d = a.daten ?? {}, k = this.imp.konto, tragen = [(this.imp.maxWare ?? 2 * HOECHSTENS) - k.ware, 'Mehr kannst du nicht tragen.'], geld = [k.geld, 'Mehr Geld hast du nicht dabei.'], ware = [k.ware, 'Mehr Ware hast du nicht dabei.'];
    if (Number.isFinite(a.regler?.max)) return { etwa: a.regler.stueckpreis > 0, ...a.regler };
    const g = (feld, ...l) => ({ feld, einheit: 'g', ...this.knapp([[HOECHSTENS, 'Mehr als 2 kg geht nicht auf einmal.'], ...l]) }), b = (feld, ...l) => ({ feld, einheit: '$', ...this.knapp(l) });
    switch (a.befehl) {
      case 'entnehmen': return d.geld > 0 ? b('geld', [d.geld, 'Mehr liegt hier nicht.']) : d.ware > 0 ? g('ware', [d.ware, 'Mehr liegt hier nicht.'], tragen) : null;
      case 'uebergeben': return d.geld > 0 ? { ...b('geld', geld), vorgabe: d.geld } : d.ware > 0 ? g('ware', ware) : null;
      case 'kofferraum': { const feld = d.ware ? 'ware' : d.geld ? 'geld' : null, n = Math.abs(d[feld] ?? 0), raus = d[feld] < 0; return feld && { ...(feld === 'ware' ? g : b)(feld, [n, raus ? 'Mehr geht gerade nicht.' : 'Mehr passt nicht hinein.']), vorzeichen: raus ? -1 : 1 }; }
      case 'wareKaufen': case 'einkaufen': {
        if (d.lager || !(d.menge > 0)) return null;
        const stueckpreis = a.preis / d.menge || 0;
        return { ...g('menge', [d.menge, (d.menge + 1) * stueckpreis > k.geld ? geld[1] : 'Mehr hat der Verkäufer gerade nicht.'], tragen), min: 1, vorgabe: Math.min(5, d.menge), stueckpreis, etwa: true };
      }
      case 'wareGeben': return d.menge > 0 ? null : { ...g('menge', ware), vorgabe: 10 };
      case 'wareNehmen': return d.menge > 0 ? null : g('menge', [this.figur(d.figur)?.ware ?? 0, 'Mehr ist nicht da.'], tragen);
      case 'praemie': return { ...b('betrag', geld, [1000, 'Mehr wäre zu auffällig.']), min: 10, vorgabe: 50 };
      case 'waschen': return { ...b('betrag', [d.betrag > 0 ? d.betrag : k.lagerGeld, 'Mehr geht heute nicht.']), hinweis: d.eilig ? 'Geht schnell, kostet viel und fällt auf.' : null };
      default: return null;
    }
  }

  /** Text auf dem Knopf. Mengen stehen im Regler und nicht noch einmal hier. */
  beschriftung(a, rg = this.reglerVon(a)) {
    if (a.befehl === 'anheuern' && Object.hasOwn(ROLLENGRUPPEN, a.daten?.als ?? '')) return `Als ${ROLLEN[a.daten.als]} anheuern`;
    if (a.befehl === 'lagern' && !rg) return 'Einlagern';
    return rg ? a.text.replace(/\s*\([^)]*\)$/, '').replace(/^[\d.,]+\s*(Pakete?|Ware|\$|k?g)\s+/, (_, w) => (w === 'Ware' || w.startsWith('Paket') ? 'Ware ' : w === '$' ? 'Geld ' : '')) : a.text;
  }

  /** Einnahme, Wäsche und Ansehen eines Gebäudes, wie in den Regeln gerechnet. */
  bauinfo(platzId, art, stufe = 1) {
    const b = eigen(BAUTEN, art), lage = LAGE[this.viertel(this.platz(platzId)?.viertel)?.wohlstand] ?? 1, w = STUFE_WIRKUNG[stufe - 1] ?? 1;
    return b ? { einnahme: Math.round(b.einnahme * lage * w), waesche: Math.round(b.waesche * w), ansehen: b.ansehen } : { einnahme: 0, waesche: 0, ansehen: 0 };
  }

  /** Alter einer Nachricht in Spielzeit. */
  alter(zeit) {
    const s = zeit > 1e11 ? (Date.now() - zeit) / 1000 : (this.imp.zeit ?? 0) - zeit;
    const n = Math.floor((s / TAG) * 24);
    return !(n > 0) ? 'gerade eben' : n === 1 ? 'vor einer Stunde' : n < 24 ? `vor ${n} Stunden` : n < 48 ? 'gestern' : `vor ${Math.floor(n / 24)} Tagen`;
  }

  /** Auskünfte über die Hitze kommen als Klasse 0..3. */
  hitzeWort(v) { return ['ruhig', 'unruhig', 'heiß', 'am Kochen'][klemmen(Math.round(v || 0), 0, 3)]; }

  beziehung(id) {
    return this.imp.spitzel?.eindruck?.(id)?.beziehung ?? null;
  }

  angriffeMerken() {
    for (const f of this.leute()) {
      const m = this.gesehen.get(f.id) ?? { leben: f.leben, treffer: 0 };
      if (f.leben < m.leben) m.treffer = Date.now();
      m.leben = f.leben;
      this.gesehen.set(f.id, m);
    }
    for (const id of this.gesehen.keys()) if (!this.imp.figuren.has(id)) this.gesehen.delete(id);
  }

  /** Trägt jemand Geld herum, erfährt man unterwegs nichts über ihn, auch nicht, dass etwas passiert ist. */
  istBote(f) { return f.auftrag?.typ === 'zahlrunde' || (f.auftrag?.typ === 'liste' && f.auftrag.schritte?.some((s) => s.handlung === 'bezahlen')); }

  /** Das Dringendste an einer Person: [Gewicht, Text, Zeichen] oder null. */
  problem(f) {
    if (this.istBote(f)) return null;
    if (Date.now() - (this.gesehen.get(f.id)?.treffer ?? 0) < 12000) return [100, 'Wird angegriffen', 'angreifen'];
    if (f.animation === 'liegen') return [95, 'Liegt am Boden', 'warnung'];
    if (f.stimmung < 30) return [80, 'Kurz vor dem Absprung', 'warnung'];
    if (f.leben < f.maxLeben * 0.5) return [70, 'Verletzt', 'ansehen'];
    if (f.geld >= 300) return [50, `${dollar(f.geld)} abholen`, 'einsammeln'];
    if (f.pause) return null;
    if (f.art === 'dealer' && !f.ware && /verkaufen/.test(f.auftrag?.typ)) return [45, 'Ware ist alle', 'ware'];
    if (this.frei(f)) return [30, 'Hat nichts zu tun', 'warten'];
    return null;
  }

  get markt() { return this.imp.markt && typeof this.imp.markt === 'object' ? this.imp.markt : null; }
  felder() { return [...(this.markt?.felder ?? [])].filter(([, f]) => f.besitzer === 'ich'); }

  /** Eigene Kundenzahl je Viertel, einmal je Spielstunde, für die Trendlinie. */
  kundenMerken() {
    const stunde = Math.floor(((this.imp.zeit ?? 0) / TAG) * 24);
    if (!this.markt?.kunden || stunde === this.kundenStunde) return;
    this.kundenStunde = stunde;
    this.kundenlauf ??= new Map();
    for (const [v, k] of this.markt.kunden) { const l = this.kundenlauf.get(v) ?? []; l.push(k.ich || 0); if (l.length > 24) l.shift(); this.kundenlauf.set(v, l); }
  }

  frei(f) { return !f.vorarbeiter && f.auftrag?.art !== 'vorarbeiter' && (!f.auftrag || ['warten', 'folgen'].includes(f.auftrag.typ)); }

  // ----- Sätze: was jemand tut -----

  /** In der Stadt hat man ein Zuhause, anderswo nur einen Unterschlupf. */
  heim(stadt, sonst) { return this.imp.ich.karte === 'stadt' ? stadt : sonst; }

  zielText(z = {}) {
    if (z.viertel) return this.viertelName(z.viertel);
    if (z.figur) return z.figur === this.imp.ich.id || z.figur === 'ich' ? 'dir' : text(this.figur(z.figur)?.name ?? 'jemandem', 20);
    if (z.ort || z.platz) return this.ortName(z.ort ?? z.platz);
    return 'dieser Stelle';
  }

  /** „bringt 20 Ware zu Mira“ */
  schrittText(s) {
    const ziel = this.zielText(s.ziel), wen = ziel === 'dir' ? 'dich' : ziel, person = !!s.ziel?.figur;
    const alles = s.handlung === 'holen' && s.menge == null, was = s.was === 'geld' ? (s.menge ? dollar(s.menge) : alles ? 'alles Geld' : 'Geld') : eigen(WAFFEN, s.was) ?? `${s.menge ? `${gewicht(s.menge)} ` : alles ? 'alle ' : ''}Ware`;
    switch (s.handlung) {
      case 'warten': return s.bis === 'verkauft' ? `wartet, bis ${this.zielText(s.ziel)} alles verkauft hat` : `wartet ${stunden(s.stunden ?? 1)}`;
      case 'bringen': if (s.ziel?.ort === 'versteck') return `bringt ${was} ${this.heim('nach Hause', 'in den Unterschlupf')}`; return person ? `bringt ${was} zu ${ziel}` : `bringt ${was} hierhin: ${ziel}`;
      case 'holen': if (s.ziel?.ort === 'versteck') return `holt ${was} ${this.heim('von zu Hause', 'aus dem Unterschlupf')}`; return `holt ${was} ${person ? 'bei' : 'hier:'} ${ziel}`;
      case 'kaufen': return `kauft ${was} (${ziel})`;
      case 'bezahlen': if (s.was === 'laster') return 'bringt der Wache Geld für deine Laster'; return `zahlt ${wen === 'dich' ? 'dir' : wen}${s.betrag ? ` ${dollar(s.betrag)}` : ''}`;
      case 'reden': return s.was === 'anheuern' ? `heuert ${wen} an` : s.was === 'drohen' ? `droht ${ziel}` : s.was === 'botschaft' ? `überbringt ${ziel} eine Nachricht` : `fragt ${wen} aus`;
      case 'verkaufen': return person ? `verkauft an ${ziel}` : `verkauft in: ${ziel}`;
      case 'beschuetzen': if (s.ziel?.ort === 'versteck') return this.heim('bewacht dein Zuhause', 'bewacht den Unterschlupf'); return `beschützt ${wen}`;
      case 'angreifen': return `greift an: ${ziel}`;
      case 'beobachten': return `beobachtet ${wen}`;
      default: return 'ist beschäftigt';
    }
  }

  listenText(schritte, danach = 'zurueck', wiederholen = false, alle = 0) {
    const kurz = schritte.slice(0, 2).map((s) => this.schrittText(s));
    if (schritte.length > 2) kurz.push(schritte.length === 3 ? 'noch ein Schritt' : `noch ${schritte.length - 2} Schritte`);
    const dauerhaft = ['verkaufen', 'beschuetzen', 'beobachten'].includes(schritte.at(-1)?.handlung);
    return `${kurz.join(', dann ')}${wiederholen ? (alle > 0 ? `, alle ${stunden(alle)}` : ', immer wieder') : dauerhaft ? '' : `, ${DANACH_SATZ[danach] ?? 'dann zurück'}`}`;
  }

  auftragSatz(f) {
    const a = f.auftrag, name = text(f.name, 20);
    if (f.pause) return `${name} ist zurückgezogen und wartet bei dir zu Hause.`;
    if (f.vorarbeiter || a?.art === 'vorarbeiter') return `${name} ist Manager und teilt sich die Arbeit selbst ein.`;
    if (this.istBote(f)) return `${name} trägt Geld aus. Mehr weißt du erst, wenn die Runde vorbei ist.`;
    const satz = this.imp.taetigkeit?.(f.id);
    if (satz) return satz;
    const tut = {
      liste: () => (a.schritte?.length ? this.listenText(a.schritte.slice(a.i ?? 0).concat(a.wiederholen ? a.schritte.slice(0, a.i ?? 0) : []), a.danach, a.wiederholen, a.alle) : 'ist auf dem Rückweg'),
      folgen: () => 'kommt mit dir mit', warten: () => 'wartet auf dich', verkaufen: () => `verkauft in: ${this.viertelName(a.viertel)}`,
      bewachen: () => (a.figur ? `beschützt ${a.figur === this.imp.ich.id ? 'dich' : text(this.figur(a.figur)?.name ?? 'jemanden', 20)}` : 'hält Wache'), runde: () => 'läuft eine Runde', angreifen: () => `greift an: ${this.viertelName(a.viertel)}`,
      verfolgen: () => 'beobachtet jemanden', streife: () => `geht Streife: ${this.viertelName(a.viertel)}`, mitfahren: () => 'fährt als Schutz mit', produzieren: () => 'arbeitet in der Produktion', bote: () => 'überbringt eine Nachricht',
    }[a?.typ];
    return `${name} ${tut ? tut() : a ? 'ist beschäftigt' : 'hat nichts zu tun'}.`;
  }

  // ----- Befehle -----

  tun(typ, daten) {
    const e = this.r.befehl?.(typ, daten) ?? { ok: true, text: '' };
    const art = e.ok === false ? 'schlecht' : 'gut';
    // Eine Absage sieht man der Person an, dazu braucht es keinen Text
    if (e.absage) { this.schliessen(); return e; }
    if (typ === 'angreifen' && e.ok !== false && this.blatt?.art === 'figur') { const z = this.figur(daten.figur); if (!z || z.verletzt) this.schliessen(); }
    if (e.text && this.blatt) { this.antworten(e.text, art); this.notieren(text(e.text, 240), art); } else if (e.text) this.meldung({ text: e.text, art });
    this.malen();
    return e;
  }

  antworten(t, art = 'schlecht') { this.antwort = { text: text(t, 240), art, bis: Date.now() + 6000 }; }

  zurueckMitAntwort(schritte = 1) {
    const { antwort } = this;
    for (let i = 0; i < schritte && this.blatt; i++) this.zurueck();
    if (this.blatt) this.antwort = antwort; else if (antwort) this.meldung(antwort);
    this.malen();
  }

  /** Selbst machen. Fehlt noch eine Angabe, wird erst danach gefragt. */
  ausfuehren(a) {
    const d = a.daten ?? {}, k = this.imp.konto;
    const fertig = (mehr) => { if (this.tun(a.befehl, { ...d, ...mehr }).ok !== false) this.zurueckMitAntwort(); };
    const menge = (feld, mehr) => this.oeffnen({ art: 'menge', titel: a.text, wert: 0, einheit: '$', ...mehr, fertig: (n) => fertig({ [feld]: n }) });
    const rg = this.reglerVon(a);
    if (rg) return menge(rg.feld, { titel: this.beschriftung(a, rg), knopf: a.befehl === 'tanken' ? 'Tanken' : rg.knopf, min: rg.min, max: rg.max, schritt: rg.schritt, einheit: rg.einheit, stueck: rg.stueckpreis, etwa: rg.etwa, grund: rg.grund, hinweis: rg.hinweis, wert: rg.vorgabe ?? rg.max, fertig: (n) => fertig({ [rg.feld]: n * (rg.vorzeichen ?? 1) }) });
    switch (a.befehl) {
      case 'lagerHolen': case 'lagerBringen': {
        if (d.menge > 0) break;
        const da = a.befehl === 'lagerHolen' ? this.imp.logistik?.bestand?.get(d.platz) ?? 0 : k.ware;
        return menge('menge', { ...this.knapp([[HOECHSTENS, 'Mehr als 2 kg geht nicht auf einmal.'], [a.max ?? da, 'Mehr ist nicht da.']]), einheit: 'g', wert: 10 });
      }
      case 'lagern': case 'entnehmen': {
        const rein = a.befehl === 'lagern';
        return this.oeffnen({ art: 'lagern', titel: this.beschriftung(a, null), geldMax: rein ? k.geld : k.lagerGeld, wareMax: rein ? k.ware : k.lagerWare, geld: rein ? Math.floor(k.geld) : 0, ware: rein ? Math.floor(k.ware) : 0, fertig });
      }
      case 'kredithai': return menge('betrag', { max: d.betrag || 1000, wert: Math.min(500, d.betrag || 500), hinweis: 'Kommt sofort in bar. Wer nicht zurückzahlt, bekommt Besuch.' });
      case 'drohen': if (d.betrag > 0) break; return menge('betrag', { stufen: FORDERUNGEN, wert: 1000 });
      case 'senderBieten': if (d.betrag > 0) break; return menge('betrag', { max: k.geld, wert: Math.min(k.geld, 200), grund: 'Mehr Geld hast du nicht dabei.', hinweis: 'Gilt für einen Tag. Der Moderator nimmt von allen gern.' });
      case 'mannschaftGruenden': return this.oeffnen({ art: 'gruenden', figur: d.figur, trupp: d.art, ort: d.ort });
      case 'botschaft': if (d.an && d.text) break; return this.planen({ figur: d.figur, handlung: 'reden', was: 'botschaft' });
      case 'umleiten': if (d.nach || d.ueber || d.meiden) break; return this.punktWaehlen('Wohin soll der Laster? Tippe auf ein Lager.', (z) => { if (z.platz) fertig({ nach: z.platz }); }, ['platz']);
      default:
    }
    const e = this.tun(a.befehl, d);
    // „Selbst machen“ ist erledigt, die Frage danach auch
    if (e.ok !== false && this.blatt?.art === 'wer') this.zurueckMitAntwort();
    return e;
  }

  // ----- Jemanden schicken: Handlung, Ziel, Los -----

  /** Beginnt einen Auftrag. Was schon feststeht, wird nicht mehr gefragt. */
  planen({ figur, handlung, ziel, ...mehr }) {
    const f = this.figur(figur);
    if (!f) return;
    // Das Geld für die Laster gilt einen Tag, also geht jemand jeden Tag
    this.schrittWaehlen(this.neuerPlan(figur, mehr.was === 'laster' ? { wiederholen: true, alle: 24 } : {}), handlung, ziel, mehr);
  }

  neuerPlan(figur, { schritte = [], wiederholen = false, alle = 0, danach = 'zurueck', ausKasse = true, mittel = 'egal', verteilt = false } = {}) {
    // Die Regeln führen „bewachen“ und „verfolgen“, die Anzeige kennt dafür nur je ein Wort
    return { figur, schritte: schritte.map(({ tun, text: satz, ...s }) => ({ ...s, ...(s.was === 'botschaft' && { text: satz }) })), stelle: 0, wiederholen: !!wiederholen, alle: alle || 0, danach, ausKasse, mittel, verteilt };
  }

  /** Kennen die Regeln Warten, Pausen und Kosten? */
  mitWarten() { return typeof this.imp.auftragKosten === 'function'; }

  schrittWaehlen(plan, handlung, ziel, mehr = {}) {
    if (handlung === 'warten') return this.schrittFertig(plan, 'warten', null, mehr);
    if (ziel) return this.schrittFertig(plan, handlung, ziel, mehr);
    const { frage, arten } = HANDLUNGEN[handlung];
    this.oeffnen({ art: 'ziel', plan, handlung, frage, arten, fertig: (z, extra) => this.schrittFertig(plan, handlung, z, { ...mehr, ...extra }) });
  }

  schrittFertig(plan, handlung, ziel, mehr = {}) {
    if (plan.schritte.length >= 12) return this.antworten('Mehr als zwölf Schritte merkt sich niemand.');
    if (ziel?.figur === plan.figur) { this.antworten('Das ist die Person selbst. Wähle jemand anderen.'); return this.malen(); }
    plan.schritte.push(handlung === 'warten' ? { handlung, stunden: 2, ...mehr } : this.vorbelegen(handlung, ziel, mehr));
    plan.stelle = plan.schritte.length - 1;
    // „Zurück“ führt zum Menü der Person, nicht noch einmal durch die Zielwahl
    this.stapel = this.stapel.filter((b) => !UNTERWEGS.has(b.art));
    if (UNTERWEGS.has(this.blatt?.art)) this.zeigen({ art: 'los', plan }); else this.oeffnen({ art: 'los', plan });
  }

  /** So viel lässt sich an Bank oder Automat gerade abheben, sonst null. */
  kontoFrei(ort) { const f = this.imp.finanzen; return ort === 'bank' ? f?.abhebbar ?? 0 : ortsart(ort) === 'automat' ? f?.automatFrei?.(ort) ?? 0 : null; }

  vorbelegen(handlung, ziel, mehr) {
    const k = this.imp.konto, z = this.figur(ziel.figur), s = { handlung, ziel, ...mehr };
    const was = HANDLUNGEN[handlung].was;
    if (was && !Object.hasOwn(was, s.was ?? '')) {
      s.was = handlung === 'holen' ? (this.imp.bauten?.has(ziel.platz) || this.halle(ziel.ort) ? 'ware' : 'geld') : handlung === 'kaufen' && ziel.ort === 'waffen' ? 'pistole' : handlung === 'bringen' && z?.art === 'kaempfer' && z.waffe === 'keine' ? 'pistole'
        : handlung === 'reden' && z?.art === 'spieler' ? 'botschaft' : Object.keys(was)[0];
    }
    if (handlung === 'bezahlen' && !['polizei', 'kaserne', 'rathaus'].includes(ortsart(ziel.ort))) { s.zweck ??= this.zweck(ziel); s.betrag ??= Math.max(20, Math.round((this.eigene(z) ? z.lohn : this.imp.spitzel?.informanten?.get(ziel.figur)?.lohnProTag) || 100)); }
    if (handlung === 'holen' && (ziel.ort === 'bank' || ortsart(ziel.ort) === 'automat')) { s.was = 'geld'; s.menge ??= Math.max(1, Math.min(500, Math.floor(this.kontoFrei(ziel.ort)))); }
    if (s.was === 'ware' && handlung !== 'holen') s.menge ??= 10;
    if (s.was === 'geld' && handlung === 'bringen') s.menge ??= Math.max(100, Math.min(1000, Math.floor((k.geld + k.lagerGeld) / 100) * 100));
    if (s.was === 'fragen') { s.thema ??= 'hitze'; s.betrag ??= 50; }
    if (s.was === 'drohen') s.betrag ??= 1000;
    return s;
  }

  zweck(ziel) {
    if (Object.hasOwn(SENDER, ziel.ort ?? '')) return 'sender';
    if (this.imp.spitzel?.informanten?.has(ziel.figur)) return 'informant';
    return this.eigene(this.figur(ziel.figur)) ? 'lohn' : 'schmiergeld';
  }

  auftragAus(plan) {
    const neu = this.mitWarten();
    const schritte = plan.schritte.map((s) => ({ ...s, ...(neu && s.handlung === 'holen' && s.menge == null && ['geld', 'ware'].includes(s.was) && { alles: true }), ...(s.text != null && { text: text(s.text, 160) }) }));
    return { typ: 'liste', schritte, wiederholen: plan.wiederholen, ...(neu && plan.wiederholen && { alle: plan.alle || 0 }), danach: plan.danach, ausKasse: plan.ausKasse, mittel: plan.mittel, verteilt: !!plan.verteilt };
  }

  losschicken(plan) {
    if (plan.anhaengen) {
      // Einer nach dem anderen, damit bei einer Absage stehen bleibt, was noch fehlt
      while (plan.schritte.length) { if (this.tun('anhaengen', { figur: plan.figur, schritt: this.auftragAus(plan).schritte[0] }).ok === false) return; plan.schritte.shift(); }
      return this.zurueckMitAntwort();
    }
    const auftrag = this.auftragAus(plan);
    if (this.tun('auftrag', { figur: plan.figur, auftrag }).ok === false) return;
    this.zuletztMerken(plan.figur, auftrag.schritte, plan);
    this.zurueckMitAntwort();
  }

  /** Was der Auftrag kostet. Ohne Auskunft der Regeln reicht eine Überschlagsrechnung aus den bekannten Preisen. */
  kosten(plan) {
    if (this.mitWarten()) { try { const k = this.imp.auftragKosten(plan.figur, this.auftragAus(plan)); if (k) return k; } catch { /* dann eben überschlagen */ } }
    const f = this.figur(plan.figur), posten = [];
    for (const s of plan.schritte) {
      if (s.handlung === 'kaufen' && s.was === 'ware') { const x = this.haendler(s); if (x?.preis > 0) posten.push({ text: `${gewicht(s.menge)} Ware`, preis: s.menge * x.preis }); }
      else if (s.betrag > 0 && s.was !== 'drohen') posten.push({ text: gross(this.schrittText({ ...s, betrag: 0 })), preis: s.betrag });
      else if (s.handlung === 'bringen' && s.was === 'geld') posten.push({ text: gross(this.schrittText({ ...s, menge: 0 })), preis: s.menge });
    }
    const summe = posten.reduce((n, p) => n + p.preis, 0), hat = f.geld + (plan.ausKasse ? this.imp.konto.lagerGeld : 0);
    return { summe, hat, reicht: hat >= summe, posten };
  }
  haendler(s) { const l = [...(this.markt?.lieferanten?.values() ?? [])].filter((x) => x.ort === s.ziel.ort); return l.find((y) => y.sorte === s.sorte) ?? l[0]; }

  kostenTeil(plan, f) {
    const { summe, hat, reicht, posten = [] } = this.kosten(plan);
    const wo = plan.ausKasse ? 'da' : 'dabei';
    if (!(summe > 0)) return h('p.kosten.keine', { key: 'kosten' }, h('span', null, 'Kosten'), h('b', null, 'Keine'));
    return h('div.kosten', { key: 'kosten', klasse: reicht ? '' : 'fehlt', role: 'status' },
      posten.length > 1 && posten.slice(0, 6).map((p, i) => h('small', { key: i }, h('span', null, text(p.text, 50)), h('span', null, dollar(p.preis)))),
      h('span', null, posten.length === 1 ? text(posten[0].text, 50) : 'Zusammen'), h('b', null, `etwa ${dollar(summe)}`),
      h('em', null, reicht ? `Reicht. ${dollar(hat)} ${wo}.` : [ic('warnung'), h('span', null, `Nur ${dollar(hat)} ${wo}, es fehlen ${dollar(summe - hat)}.`)]));
  }

  /** Die letzten Aufträge einer Person, die jüngsten zuerst: [{ text, schritte }] */
  zuletzt(figur) {
    const vom = this.imp.ablauf?.(figur)?.zuletzt, key = `${this.netz.raum ?? ''}|${figur}`;
    const l = vom?.length ? vom.map((x) => ({ ...x, schritte: (x.schritte ?? []).map(({ tun, ...s }) => ({ ...s, handlung: tun === 'bewachen' ? 'beschuetzen' : tun ?? s.handlung })) })) : this.merker('zuletzt', {})[key] ?? [];
    return l.filter((x) => x.schritte?.length && x.schritte.every((s) => (s.handlung === 'warten' ? this.mitWarten() : HANDLUNGEN[s.handlung] && s.ziel) && (!s.ziel?.figur || this.figur(s.ziel.figur))));
  }
  zuletztMerken(figur, schritte, { wiederholen, alle: abstand } = {}) {
    const alle = this.merker('zuletzt', {}), key = `${this.netz.raum ?? ''}|${figur}`, neu = JSON.stringify(schritte.map(({ text: _, ...s }) => s));
    const l = [{ schritte: JSON.parse(neu), wiederholen, alle: abstand }, ...(alle[key] ?? []).filter((x) => JSON.stringify(x.schritte) !== neu)].slice(0, 5);
    delete alle[key];
    this.merken('zuletzt', Object.fromEntries([...Object.entries(alle), [key, l]].slice(-60)));
  }

  /** Eine Möglichkeit bei Fremden oder Orten als Schritt für jemand anderen. */
  alsSchritt(a, id) { return a.schritt ?? { handlung: a.handlung, ziel: this.zielAus(id) ?? { ort: id } }; }

  waehlen(a, id) {
    if (a.schickbar && a.handlung && HANDLUNGEN[a.handlung] && this.leute().length) return this.oeffnen({ art: 'wer', a, id });
    this.ausfuehren(a);
  }

  eignung(f, handlung) {
    const passt = { verkaufen: ['dealer', 'verkauf'], angreifen: ['kaempfer', 'kampf'], beschuetzen: ['kaempfer', 'kampf'], beobachten: ['laeufer', 'tempo'], bringen: ['laeufer', 'tempo'], holen: ['laeufer', 'tempo'], bezahlen: ['laeufer', 'loyalitaet'], kaufen: ['laeufer', 'loyalitaet'], reden: ['laeufer', 'loyalitaet'] }[handlung] ?? [];
    return (this.frei(f) ? 20 : 0) + (f.art === passt[0] ? 8 : 0) + (f.werte?.[passt[1]] ?? 0) - (f.animation === 'liegen' ? 50 : 0) - (handlung === 'verkaufen' && f.ware < 1 ? 30 : 0);
  }

  /** Ziele zum Antippen, das Naheliegende zuerst. */
  ziele(figur, handlung) {
    const vom = this.imp.handlungenFuer?.(figur)?.find((h) => h.handlung === handlung)?.ziele;
    if (vom?.length) return vom.map((z) => ({ ...z, key: `${z.id}-${z.schritt?.was ?? ''}`, ziel: z.schritt?.ziel ?? this.zielAus(z.id) })).filter((z) => z.ziel).sort((a, b) => !!b.vorschlag - !!a.vorschlag);
    const l = [], dazu = (id, vorschlag, unten) => { const ziel = this.zielAus(id); if (ziel && id !== figur) l.push({ id, key: id, ziel, vorschlag, unten }); };
    const orte = this.karte().orte;
    switch (handlung) {
      case 'verkaufen': case 'angreifen':
        for (const v of this.gebiete()) if (handlung === 'verkaufen' || this.imp.gebiete.get(v.id)?.besitzer !== 'ich') dazu(v.id, this.imp.gebiete.get(v.id)?.besitzer === 'ich');
        break;
      case 'kaufen': for (const o of ['kontakt', 'waffen']) if (orte[o]) dazu(o, o === 'kontakt'); break;
      case 'bringen': for (const f of this.leute()) dazu(f.id, (f.art === 'dealer' && f.ware < 5) || (f.art === 'kaempfer' && f.waffe === 'keine')); dazu('versteck'); for (const p of this.lagerplaetze()) dazu(p); break;
      case 'holen': for (const x of this.hallen()) if (x.ware >= 1) dazu(x.id, true, gewicht(x.ware)); for (const f of this.leute()) if (f.geld > 0) dazu(f.id, f.geld >= 100, dollar(f.geld)); dazu('versteck'); for (const p of this.lagerplaetze()) dazu(p); break;
      case 'bezahlen': for (const f of this.leute()) dazu(f.id, f.lohn > 0, `Lohn ${dollar(f.lohn)}`); for (const id of this.imp.spitzel?.informanten?.keys() ?? []) dazu(id, true, 'Informant'); for (const o of Object.keys(SENDER)) if (orte[o]) dazu(o); break;
      case 'beschuetzen': dazu(this.imp.ich.id, true); for (const f of this.leute()) dazu(f.id); for (const [p] of this.bauten()) dazu(p); dazu('versteck'); break;
      default: {
        const fremd = [...this.imp.figuren.values()].filter((f) => f !== this.imp.ich && !this.eigene(f) && f.karte === this.imp.ich.karte).sort((a, b) => this.abstand(a) - this.abstand(b)).slice(0, 6);
        for (const m of this.imp.fremde?.values() ?? []) for (const f of m.figuren ?? []) if (f.art === 'spieler') dazu(f.id, true);
        for (const f of fremd) dazu(f.id);
      }
    }
    return l.sort((a, b) => !!b.vorschlag - !!a.vorschlag).slice(0, 14);
  }

  zielAus(id) {
    if (typeof id !== 'string') return null;
    if (this.figur(id)) return { figur: id };
    if (this.halle(id)) return { ort: id };
    if (this.platz(id)) return { platz: id };
    if (this.viertel(id) && !Object.hasOwn(this.karte().orte, id)) return { viertel: id };
    return Object.values(KARTEN).some((k) => Object.hasOwn(k.orte, id)) ? { ort: id } : null;
  }

  /** Auf der Karte einen Punkt, Ort oder ein Viertel antippen. */
  punktWaehlen(frage, fertig, arten) { this.oeffnen({ art: 'karte', modus: { frage, fertig, arten } }); }

  feld(id) { return this.markt?.felder?.get?.(id) ?? null; }
  lagerplaetze() { return this.bauten().filter(([, g]) => MIT_LAGER.has(g.art) && !(g.fertigIn > 0)).map(([id]) => id); }

  // ---------- Malen ----------

  malen() {
    if (!this.imp) return;
    this.hudMalen();
    this.miniMalen();
    this.alarmMalen();
    const b = this.blatt;
    angleichen(this.dialog, b ? [this.rahmen(b)] : []);
    this.wurzel.classList.toggle('mit-dialog', !!b);
    this.wurzel.classList.toggle('faehrt', !!this.imp.fahren?.auto);
  }

  zettelMalen() {
    angleichen(this.meldungen, this.zettel.map((z) => h('div.meldung', { key: z.id, klasse: z.art }, h('span', null, z.text))));
  }

  // ----- Anzeige -----

  hudMalen() {
    const { imp, netz } = this, k = imp.konto;
    const nacht = k.tageszeit < 0.25 || k.tageszeit > 0.8;
    const zelle = (klasse, zeichen, name, wert) => h('div.zelle', { klasse, title: name, key: klasse.split(' ')[0] }, ic(zeichen), h('span.nur-vorlesen', null, `${name}: `), h('span.wert', null, wert));
    // Anzeigen bleiben stehen, wenn sie einmal wichtig waren
    const seit = (name, jetzt) => { if (jetzt) this.offen.add(`hud-${name}`); return this.offen.has(`hud-${name}`); };
    const topf = (klasse, zeichen, name, wert, titel) => h('button.topf', { key: klasse, klasse, type: 'button', title: `${titel}. Antippen für Einnahmen und Ausgaben.`.replace('..', '.'), onclick: () => this.umschalten('vermoegen') }, h('span.name', null, ic(zeichen), name), h('b', null, dollar(wert)));
    angleichen(this.hud, [
      h('div.kopf', { key: 'kopf' },
        h('div.blech.kasse', { key: 'kasse' },
          topf('bar', 'bar', 'Bar', k.geld, 'Bargeld bei dir. Kann geraubt und beschlagnahmt werden.'),
          topf('bank', 'bank', 'Bank', k.bank, 'Sauberes Geld auf der Bank. Sicher.'),
          topf('vermoegen', 'versteck', 'Vermögen', this.vermoegen(), `Alles zusammen. Zu Hause: ${dollar(k.lagerGeld)}`)),
        h('div.blech.lage', { key: 'lage' },
          zelle('ware', 'ware', 'Ware bei dir', gewicht(k.ware)),
          zelle('zeit', nacht ? 'mond' : 'sonne', 'Uhrzeit', [h('span.tag', null, `Tag ${n0(k.tag)}`), ` ${uhrzeit(k.tageszeit)}`]),
          seit('fahndung', k.fahndung >= 3) && zelle(k.fahndung >= 60 ? 'fahndung heiss' : 'fahndung', 'fahndung', `Fahndung nach dir, ${n0(k.fahndung)} von 100`, this.striche(Math.ceil((k.fahndung || 0) / 20), 5)),
          seit('ansehen', k.ansehen >= 5) && zelle('ansehen', 'ansehen', 'Ansehen in der Stadt', n0(k.ansehen)),
          imp.wege?.naechste > 0 && zelle('lieferung', this.boote().some((x) => x.unterwegs) ? 'boot' : 'flugzeug', 'Nächste Lieferung', dauer(imp.wege.naechste)),
          h('button.rund', { key: 'hilfe', type: 'button', 'aria-label': 'Hilfe', onclick: () => this.umschalten('hilfe') }, ic('hilfe')))),
      h('div.zettelwand', { key: 'wand' }, this.wandZettel()),
      this.radioAnzeige(),
      this.fahrAnzeige(),
      this.menue({ leute: this.leute().filter((f) => (this.problem(f)?.[0] ?? 0) >= 45).length }),
    ].filter(Boolean));
    if (netz.status !== this.statusVorher) {
      this.statusVorher = netz.status;
      const status = document.getElementById('status');
      if (status) status.textContent = text(netz.status, 80);
    }
    if (this.leiste) {
      const lage = netz.status && !netz.bereit && netz.raum ? 'weg' : netz.raum ? 'da' : 'allein';
      if (this.leiste.dataset.lage !== lage) this.leiste.dataset.lage = lage;
      // Nach der ersten Minute steht die Einladung nur noch im Menü
      this.seitBeginn ??= Date.now();
      if (Date.now() - this.seitBeginn > 60000) this.leiste.dataset.ruhig = '';
    }
  }

  menue(zahlen) {
    const offen = MENUE.filter((m) => this.offen.has(m[0]));
    const vorn = this.schmal.matches ? offen.slice(0, 4) : offen, hinten = offen.slice(vorn.length);
    const neu = (key) => h('i.marke.neu', { key }, 'neu');
    const knopf = ([art, zeichen, name, taste]) => h('button', { key: art, type: 'button', 'aria-pressed': String(this.blatt?.art === art), title: `${name} (${taste.toUpperCase()})`, onclick: () => this.umschalten(art) },
      ic(zeichen), h('span', null, name), zahlen[art] > 0 ? h('i.marke', { key: 'm', role: 'img', 'aria-label': `${zahlen[art]} Probleme` }, zahlen[art]) : this.neu.has(art) && neu('n'));
    return h('nav.menue', { key: 'menue', 'aria-label': 'Menü' }, vorn.map(knopf), this.schmal.matches && h('button', { key: 'mehr', type: 'button', 'aria-pressed': String(this.blatt?.art === 'mehr'), onclick: () => this.umschalten('mehr') }, ic('mehr'), h('span', null, 'Mehr'), hinten.some((m) => this.neu.has(m[0])) && neu('n')));
  }

  striche(voll, von) { return h('span.striche', { 'aria-hidden': 'true' }, Array.from({ length: von }, (_, i) => h('i', { klasse: i < voll ? 'an' : '' }))); }

  balken(anteil, name, klasse) {
    const p = Math.round(klemmen(anteil || 0, 0, 1) * 100);
    return h('span.balken', { klasse, role: 'img', 'aria-label': `${name}: ${p} Prozent` }, h('i', { style: `width:${p}%` }));
  }

  wandZettel() {
    const { imp } = this, l = [];
    const zettel = (key, klasse, zeichen, titel, unten, onclick) => h('button.zettel', { key, klasse, type: 'button', onclick }, ic(zeichen), h('span', null, h('b', null, titel), typeof unten === 'string' ? h('small', null, unten) : unten));
    const e = imp.entscheidung;
    if (e && this.blatt?.art !== 'entscheidung') l.push(zettel('e', 'telegramm', 'telegramm', 'Entscheidung wartet', text(e.titel, 60), () => this.umschalten('entscheidung')));
    if (imp.schicht) l.push(zettel('s', 'schicht', 'laden', `Schicht, noch ${dauer(imp.schicht.rest)}`, `Bisher verdient: ${dollar(imp.schicht.verdient)}`, () => this.r.geldspiel?.('laden')));
    const g = imp.geschaeft;
    if (g) {
      const rest = Math.max(0, (g.endet - (imp.jetzt?.() ?? Date.now())) / 1000);
      const vorn = g.hoechstbietender == null ? `ab ${dollar(g.mindestgebot)}` : `${this.besitzerName(g.hoechstbietender)}: ${dollar(g.hoechstgebot)}`;
      l.push(h('button.zettel.los', { key: 'g', type: 'button', onclick: () => { this.schliessen(); this.r.geldspiel?.('geschaeft'); } },
        h('span.abriss', { klasse: rest < 15 ? 'eilig' : '' }, dauer(rest)), h('span', null, h('b', null, text(g.titel, 50)), h('small', null, `Versteigerung, ${vorn}`))));
    }
    const faellig = (imp.faellig?.() ?? []).slice(0, 3);
    for (const x of faellig) l.push(zettel(`f-${x.id}`, `faellig ${x.inTagen < 1 ? 'eilig' : ''}`, 'uhr', `${text(x.titel, 30)} ${this.wann(x.inTagen)}`, x.betrag > 0 ? dollar(x.betrag) : '', () => this.umschalten('faellig', { id: x.id })));
    const brief = !faellig.some((x) => /^bussgeld/.test(x.befehl)) && [...(imp.fahren?.vorladungen ?? [])].sort((a, b) => a.frist - b.frist)[0];
    if (brief) l.push(zettel('v', brief.ueberfaellig || brief.frist < 0.25 ? 'amt eilig' : 'amt', 'brief', `Vorladung, ${dollar(brief.bussgeld)}`, this.fristText(brief), () => this.umschalten('brief')));
    const s = this.schrittZettel();
    if (s) l.push(s);
    else if (!this.schmal.matches || l.length < 2) {
      const a = (imp.auftraege ?? []).find((x) => !x.fertig);
      if (a) l.push(zettel('a', 'auftrag', 'auftrag', text(a.titel, 60), this.balken(a.fortschritt, 'Fortschritt'), () => this.umschalten('auftraege')));
    }
    return l;
  }

  wann(tage) { const n = Math.ceil(tage); return tage < 0 ? 'überfällig' : tage < 1 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`; }

  /** Fälliges: gleich bezahlen oder hingehen. */
  faelligAnsicht(b) {
    const x = this.imp.faellig?.().find((y) => y.id === b.id);
    if (!x) return { titel: 'Erledigt', zeichen: 'ok', klasse: 'niedrig', inhalt: h('p', null, 'Hier ist nichts mehr offen.') };
    return { titel: text(x.titel, 40), zeichen: 'uhr', klasse: 'niedrig', inhalt: h('p.kassenzettel', { key: 'k' }, h('span', null, this.wann(x.inTagen).replace(/^./, (c) => c.toUpperCase())), h('b', null, dollar(x.betrag))),
      fuss: [x.ort && this.knopf('folgen', 'Hingehen', () => this.hingehen(x.ort)), x.befehl && this.knopf('bar', 'Bezahlen', () => { if (this.tun(x.befehl, x.daten ?? {}).ok !== false) this.zurueckMitAntwort(); }, { klasse: 'haupt' })] };
  }

  fristText(v) {
    if (v.ueberfaellig || v.frist <= 0) return 'Frist verpasst';
    const n = Math.ceil(v.frist * 24);
    return n >= 48 ? `Frist: noch ${Math.floor(n / 24)} Tage` : n >= 24 ? 'Frist: noch ein Tag' : n === 1 ? 'Frist: noch eine Stunde' : `Frist: noch ${n} Stunden`;
  }

  // ----- Erste Schritte -----

  schritteWeiter() {
    const { imp } = this;
    if (this.schritt >= 4) return;
    this.start ??= { x: imp.ich.x, y: imp.ich.y, wert: imp.konto.geld + imp.konto.bank };
    const fertig = [
      () => Math.hypot(imp.ich.x - this.start.x, imp.ich.y - this.start.y) > 90,
      () => imp.konto.ware > 0 || !!imp.schicht || imp.konto.geld + imp.konto.bank !== this.start.wert,
      () => this.leute().length > 0,
      () => this.leute().some((f) => f.auftrag && !['warten', 'folgen'].includes(f.auftrag.typ)),
    ];
    // Wer schon weiter ist, wird nicht aufgehalten
    while (this.schritt < 4 && (fertig[this.schritt]() || (this.schritt < 2 && this.leute().length))) this.merken('schritte', ++this.schritt);
  }

  schrittZettel() {
    if (this.schritt >= 4) return null;
    const orte = this.karte().orte, k = this.imp.konto, zu = (id, zeichen, name, unten) => orte[id] && h('button.wahl', { key: id, type: 'button', onclick: () => this.r.ortWaehlen?.(id) }, ic(zeichen), h('span', null, h('b', null, name), h('small', null, unten)));
    const [titel, unten, mehr] = [
      ['Lauf los', matchMedia('(pointer: coarse)').matches ? 'Zieh den Kreis unten links in eine Richtung.' : 'Mit W A S D oder den Pfeiltasten.'],
      [`Du hast ${dollar(k.geld + k.bank)}. Was machst du damit?`, null, h('div.wahlen', { key: 'w' }, zu('laden', 'laden', 'Arbeiten', 'sicher, wenig'), zu('kontakt', 'ware', 'Ware kaufen', 'bringt mehr, fällt auf'), zu('boerse', 'boerse', 'Börse', 'rauf oder runter'), zu('kasino', 'kasino', 'Kasino', 'alles oder nichts'))],
      ['Hol dir Hilfe', 'Tippe auf der Straße jemanden an und frag, ob er für dich arbeitet.'],
      ['Gib etwas ab', 'Tippe deine Person an, wähle eine Handlung und ein Ziel.'],
    ][this.schritt];
    return h('section.zettel.schritte', { key: 'schritt', 'aria-label': 'Erste Schritte' }, h('span', null, h('b', null, titel), unten && h('small', null, unten), mehr),
      h('button.rund', { key: 'zu', type: 'button', 'aria-label': 'Tipps ausblenden', onclick: () => { this.schritt = 9; this.merken('schritte', 9); this.malen(); } }, ic('zu')));
  }

  // ----- Radio -----

  sendung(sender) {
    return this.gesendet(sender)[0] ?? null;
  }
  gesendet(sender) { return [...(this.imp.spitzel?.radio ?? []).filter((m) => m.sender === sender), ...this.wissen().filter((w) => w.von === `sender:${sender}`)].sort((a, b) => b.zeit - a.zeit); }

  radioAnzeige() {
    const { sender, stumm } = this.radio, m = this.sendung(sender);
    if (!m) return null;
    if (m.text !== this.radioText) {
      this.radioText = m.text; this.radioBis = Date.now() + 12000;
      // Auf kleinen Schirmen ist neben dem Knopf kein Platz, dann kommt die Durchsage als Zettel
      if (this.schmal.matches && !stumm) this.meldung({ text: `${SENDERNAMEN[sender]}: ${text(m.text, 160)}` });
    }
    return h('button.radio', { key: 'radio', type: 'button', klasse: stumm ? 'stumm' : Date.now() < this.radioBis ? 'spricht' : '', 'aria-label': 'Radio', onclick: () => this.umschalten('radio') }, ic(stumm ? 'stumm' : 'radio'), !stumm && h('span', null, h('small', null, SENDERNAMEN[sender]), h('b', null, text(m.text, 140))));
  }

  // ----- Am Steuer -----

  fahrAnzeige() {
    const { fahren } = this.imp, a = fahren?.auto;
    if (!a) return null;
    const limit = fahren.limit ?? 0;
    const schild = limit > 0 ? Math.round(limit / 40) * 10 : 0;
    const tempo = Math.round(Math.abs(a.tempo) * (schild ? schild / limit : 0.25));
    const { ware = 0, geld = 0, waffe = 'keine', buendel = [] } = a.kofferraum ?? {};
    const drin = [ware > 0 && ['ware', gewicht(ware)], geld > 0 && ['bar', dollar(geld)], waffe !== 'keine' && [waffe, WAFFEN[waffe]], buendel.length > 0 && ['plane', `${buendel.length} Bündel`]].filter(Boolean);
    const v = fahren.verfolgung;
    return h('div.armaturen.blech', { key: 'auto', role: 'group', 'aria-label': 'Auto' },
      v && h('div.jagd', { key: 'j', role: 'status' }, ic('fahndung'), h('span', null, v.gesehen ? 'Sie sehen dich!' : 'Bleib außer Sicht'), this.balken(v.ruhe, 'Abgehängt')),
      h('div.tacho', { key: 't', klasse: schild && tempo > schild * 1.1 ? 'schnell' : '' }, h('b', null, tempo), h('small', null, 'km/h')),
      Number.isFinite(a.tank) && h('div.tank', { key: 'tank', klasse: a.tank < 0.15 ? 'leer' : '' }, ic('tank'), this.balken(a.tank, 'Tank')),
      schild > 0 && h('div.limit', { key: 'l', role: 'img', 'aria-label': `Tempolimit ${schild}` }, schild),
      h('button.kofferraum', { key: 'k', type: 'button', 'aria-label': 'Kofferraum', onclick: () => this.ortOeffnen('auto') }, h('small', null, 'Ladung'), drin.length ? drin.map(([z, t]) => h('span', { key: z }, ic(z), t)) : h('span', { key: 'leer' }, 'leer')),
      h('button.klein', { key: 'g', type: 'button', 'aria-pressed': String(!!fahren.vollgas), onclick: () => this.tun('vollgas', { an: !fahren.vollgas }) }, ic('fliehen'), h('span', null, 'Vollgas')),
      h('button.klein', { key: 'a', type: 'button', onclick: () => this.tun('aussteigen', {}) }, ic('folgen'), h('span', null, 'Aussteigen')));
  }

  // ----- Drohende Kontrolle: überall sichtbar, mit dem Daumen erreichbar -----

  alarmMalen() {
    const { fahren } = this.imp, eigene = fahren?.kontrolle;
    const bedroht = this.meineLaster().filter((f) => f.warnung > 0).sort((a, b) => a.warnung - b.warnung);
    const not = eigene ? null : this.notfallJetzt();
    if (not) { this.alarmFuer = null; return angleichen(this.alarm, [not]); }
    const tat = !eigene && !bedroht.length && this.tatLeiste();
    if (tat) { this.alarmFuer = null; return angleichen(this.alarm, [tat]); }
    const f = eigene ? null : bedroht.find((x) => x.id === this.alarmFuer?.id) ?? bedroht[0];
    if (!eigene && !f) { this.alarmFuer = null; return angleichen(this.alarm, []); }
    const id = eigene ? `k-${eigene.phase}` : f.id, rest = eigene ? eigene.rest : f.warnung;
    // Reihenfolge festhalten, damit unter dem Daumen nichts springt
    if (this.alarmFuer?.id !== id) this.alarmFuer = { id, dauer: Math.max(rest || 0, 4), taten: eigene ? this.eigeneKontrolle(eigene) : this.schnelleTaten(f) };
    const { taten, dauer: ganz } = this.alarmFuer;
    const titel = !eigene ? 'Jemand will den Laster stoppen' : { warnung: 'Du sollst rechts ranfahren', anhalten: 'Du hältst an', pruefung: 'Sie sehen sich dein Auto an' }[eigene.phase] ?? 'Kontrolle';
    const unten = eigene ? text(eigene.grund, 60) : `${FAHRZEUGE[f.art] ?? 'Laster'}, ${gewicht(f.ladung)}, Ziel ${text(this.lasterZiel(f), 30)}`;
    angleichen(this.alarm, [h('section.kontrolle', { key: id, role: 'alert' },
      h('div.oben', null,
        h('span.countdown', { style: `--rest:${klemmen((rest || 0) / ganz, 0, 1).toFixed(2)}` }, rest > 0 ? h('b', null, Math.ceil(rest)) : ic('polizei')),
        h('span.text', null, h('b', null, titel), h('small', null, unten)),
        f && h('button.klein', { type: 'button', onclick: () => { this.stapel = []; this.blatt = null; this.lasterKarte(f.id); } }, ic('karte'), h('span', null, 'Karte'))),
      taten.length > 0 && h('div.reaktionen', null, taten.map((t) => h('button.knopf', { key: t.befehl, type: 'button', klasse: t.haupt ? 'haupt' : '', onclick: () => this.tun(t.befehl, t.daten) }, ic(BEFEHL_ZEICHEN[t.befehl]), h('span', null, t.kurz)))),
      bedroht.length > (eigene ? 0 : 1) && h('p.mehr', null, bedroht.length - (eigene ? 0 : 1) > 1 ? 'Auch andere Laster werden gerade angehalten.' : 'Noch ein Laster wird gerade angehalten.'))]);
  }

  /** Angefahrene Leute: Hilfe rufen, aussteigen, helfen. Wegfahren geht immer und braucht keinen Knopf. */
  notfallJetzt() {
    const { fahren } = this.imp, hilft = fahren?.vorgang?.typ === 'helfen' ? fahren.vorgang : null, n = (fahren?.notfaelle ?? []).find((x) => (hilft ? x.figur === hilft.id : !x.gerufen && !x.weg));
    if (!n) return null;
    const rest = hilft ? hilft.rest : n.tot ? 0 : n.rest, ganz = hilft ? hilft.dauer : 45, name = text(n.name, 40), nah = Math.hypot(this.imp.ich.x - n.x, this.imp.ich.y - n.y) <= 95;
    const taten = hilft ? [] : [['krankenwagen', 'Krankenwagen', { figur: n.figur }], fahren.auto ? ['aussteigen', 'Aussteigen', {}] : !n.tot && nah && ['ersteHilfe', 'Helfen', { figur: n.figur }]].filter(Boolean);
    return h('section.kontrolle.notfall', { key: `n-${n.figur}`, role: 'alert' },
      h('div.oben', null,
        h('span.countdown', { style: `--rest:${klemmen(rest / ganz, 0, 1).toFixed(2)}` }, rest > 0 ? h('b', null, Math.ceil(rest)) : ic('krankenwagen')),
        h('span.text', null, h('b', null, hilft ? `Du hilfst ${name}` : n.tot ? `${name} ist tot` : `${name} ist verletzt`), h('small', null, hilft ? 'Bleib hier stehen.' : n.tot ? 'Fährst du weg, ist es Fahrerflucht.' : 'Ohne Hilfe stirbt die Person.'))),
      taten.length > 0 && h('div.reaktionen', null, taten.map(([b, kurz, daten], i) => h('button.knopf', { key: b, type: 'button', klasse: i ? '' : 'haupt', onclick: () => this.tun(b, daten) }, ic(BEFEHL_ZEICHEN[b]), h('span', null, kurz)))));
  }

  /** Schmale Leiste, neben der man weiterlaufen kann: Zeuge in Reichweite, Arbeit am Bündel oder Bündel in den Armen. */
  tatLeiste() {
    const { fahren, ich } = this.imp, v = fahren?.vorgang, weit = (z) => Math.hypot(z.x - ich.x, z.y - ich.y);
    const leiste = (key, rest, ganz, titel, unten, taten) => h('section.kontrolle.tatleiste', { key, role: 'group', 'aria-label': titel },
      h('div.oben', null, rest > 0 && h('span.countdown', { style: `--rest:${klemmen(rest / (ganz || 1), 0, 1).toFixed(2)}` }, h('b', null, Math.ceil(rest))), h('span.text', null, h('b', null, titel), unten && h('small', null, text(unten, 90)))),
      taten.length > 0 && h('div.reaktionen', null, taten.map(([a, kurz]) => h('button.knopf', { key: a.befehl, type: 'button', 'aria-disabled': a.gesperrt ? 'true' : null, onclick: () => (a.gesperrt ? this.meldung({ text: text(a.gesperrt, 80), art: 'schlecht' }) : this.tun(a.befehl, a.daten)) }, ic(BEFEHL_ZEICHEN[a.befehl]), h('span', null, kurz)))));
    const kurz = (id, namen) => Object.entries(namen).map(([b, n]) => { const a = this.moeglich(id).find((x) => x.befehl === b); return a && [a, n + (a.preis > 0 ? ` ${dollar(a.preis)}` : '')]; }).filter(Boolean);
    const z = !fahren?.auto && (fahren?.taten?.zeugen ?? []).filter((x) => x.figur && x.zustand === 'sieht' && this.figur(x.figur)?.karte === ich.karte && weit(x) <= 110).sort((a, b) => (a.id === this.zeugeFuer ? -1 : b.id === this.zeugeFuer ? 1 : a.rest - b.rest))[0];
    this.zeugeFuer = z?.id;
    if (z) return leiste(`z-${z.id}`, z.rest, z.dauer, `${text(z.name, 30)} hat dich gesehen`, '', kurz(z.figur, { zeugeBezahlen: 'Bezahlen', zeugeDrohen: 'Drohen' }));
    const satz = { graben: 'Du gräbst', vergraben: 'Du gräbst', versenken: 'Du wirfst es ins Wasser', laden: 'Du lädst es ein' }[v?.typ];
    if (satz) return leiste('vorgang', v.rest, v.dauer, satz, 'Bleib stehen.', []);
    if (!fahren?.traegt) {
      const loch = !fahren?.auto && (this.imp.loecher ?? []).find((l) => l.karte === ich.karte && weit(l) <= 70);
      return loch ? leiste('loch', 0, 0, `Hier liegen ${dollar(loch.geld)}`, loch.weg ? 'Jemand hat dir zugesehen. Grab es bald aus.' : 'Dein vergrabenes Geld', kurz(loch.id, { geldAbholen: 'Ausgraben' })) : null;
    }
    const taten = kurz('ich', { buendelAblegen: 'Ablegen', buendelVergraben: 'Vergraben', buendelVersenken: 'Ins Wasser', buendelLaden: 'Ins Auto' });
    return leiste('traegt', 0, 0, 'Du trägst ein Bündel', taten.find(([a]) => a.hinweis)?.[0].hinweis, taten);
  }

  eigeneKontrolle(k) {
    if (k.phase !== 'warnung') return [];
    return [{ befehl: 'kontrolleHalten', kurz: 'Anhalten', haupt: true, daten: {} }, { befehl: 'kontrolleSchmieren', kurz: `Bezahlen${k.preis > 0 ? ` ${dollar(k.preis)}` : ''}`, daten: {} }, { befehl: 'kontrolleFliehen', kurz: 'Gas geben', daten: {} }];
  }

  schnelleTaten(f) {
    const alle = this.moeglich(f.id).filter((a) => !a.gesperrt), taten = [];
    for (const [b, kurz] of [['umleiten', 'Ausweichen'], ['schmieren', 'Bezahlen'], ['fliehen', 'Vollgas'], ['abwerfen', 'Abwerfen'], ['anhalten', 'Anhalten']]) {
      const a = alle.find((x) => x.befehl === b && (b !== 'umleiten' || x.daten.meiden));
      if (a) taten.push({ befehl: b, kurz: kurz + (a.preis > 0 ? ` ${dollar(a.preis)}` : ''), haupt: !taten.length, daten: a.daten });
    }
    return taten.slice(0, 3);
  }

  lasterZiel(f) { const z = f.auftrag?.nach ?? f.ziel; return z == null ? 'keins' : typeof z === 'object' ? 'unterwegs' : this.ortName(z); }

  // ----- Steuerkreis -----

  steuerkreis() {
    const kreis = document.createElement('div'), knopf = document.createElement('i');
    kreis.className = 'steuerkreis';
    kreis.setAttribute('aria-hidden', 'true');
    kreis.append(knopf);
    let finger = null;
    const setzen = (e) => {
      const r = kreis.getBoundingClientRect(), max = r.width / 2;
      let x = (e.clientX - r.left - max) / max, y = (e.clientY - r.top - max) / max;
      const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      this.stick = l < 0.18 ? STILL : { dx: x, dy: y };
      knopf.style.transform = `translate(${x * max * 0.6}px, ${y * max * 0.6}px)`;
    };
    const los = (e) => { if (e.pointerId !== finger) return; finger = null; this.stick = STILL; knopf.style.transform = ''; kreis.classList.remove('an'); };
    kreis.addEventListener('pointerdown', (e) => { if (finger !== null) return; finger = e.pointerId; kreis.setPointerCapture(finger); kreis.classList.add('an'); setzen(e); e.preventDefault(); });
    kreis.addEventListener('pointermove', (e) => { if (e.pointerId === finger) setzen(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) kreis.addEventListener(t, los);
    return kreis;
  }

  // ---------- Dialoge ----------

  rahmen(b) {
    const a = this[`${b.art}Ansicht`]?.(b) ?? { titel: 'Nicht mehr da', zeichen: 'zu', inhalt: h('p', null, 'Das gibt es nicht mehr.') };
    if (this.antwort && Date.now() > this.antwort.bis) this.antwort = null;
    return h('section.blatt', { key: b.nr, klasse: `blatt-${b.art} ${a.klasse ?? ''}`, role: 'dialog', 'aria-label': a.titel, tabindex: '-1' },
      h('header', { key: 'kopf' },
        this.stapel.length > 0 && h('button.rund', { key: 'zurueck', type: 'button', 'aria-label': 'Zurück', onclick: () => this.zurueck() }, ic('zurueck')),
        h('h2', { key: 'titel' }, ic(a.zeichen), h('span', null, a.titel)),
        h('button.rund', { key: 'zu', type: 'button', 'aria-label': 'Schließen', onclick: () => this.schliessen() }, ic('zu'))),
      h('div.inhalt', { key: 'inhalt' }, a.inhalt),
      this.antwort && h('p.antwort', { key: 'antwort', klasse: this.antwort.art, role: 'status' }, this.antwort.text),
      a.fuss && h('footer', { key: 'fuss' }, a.fuss));
  }

  // ----- Bausteine -----

  /** Großer Knopf mit Symbol, Preis und Grund, falls er gerade nicht geht. */
  tat(a, id, haupt) {
    const bank = a.zahlart ? a.zahlart === 'bank' : NUR_BANK.has(a.befehl), k = this.imp.konto;
    const rg = this.reglerVon(a), name = this.beschriftung(a, rg), preis = rg ? rg.stueckpreis * Math.max(1, rg.min ?? 1) : a.preis;
    const fehlt = preis > 0 ? Math.ceil(preis - (bank ? k.bank : k.geld)) : 0;
    // aria-disabled statt disabled: Der Grund bleibt lesbar und mit der Tastatur erreichbar
    const grund = fehlt > 0 ? `Dir fehlen ${dollar(fehlt)} ${bank ? 'auf der Bank' : 'Bargeld'}` : typeof a.gesperrt === 'string' ? a.gesperrt : a.gesperrt ? 'Geht gerade nicht' : null;
    const schluessel = `${a.befehl}|${name}`, sicher = this.sicher === schluessel;
    const schicken = a.schickbar && this.leute().length > 0;
    return h('button.tat', {
      key: schluessel, type: 'button', klasse: `${haupt && !grund ? 'haupt' : ''} ${sicher ? 'sicher' : ''}`, 'aria-disabled': grund && !schicken ? 'true' : null,
      onclick: () => {
        if (grund && !schicken) { this.antworten(`${grund}.`); return this.malen(); }
        if ((NACHFRAGEN.has(a.befehl) || (a.befehl === 'angreifen' && this.eigene(this.figur(a.daten.figur)))) && !sicher) { this.sicher = schluessel; return this.malen(); }
        this.sicher = null;
        this.waehlen(a, id);
      },
    }, ic(a.zeichen ?? (a.befehl?.startsWith('wirt') ? eigen(BEFEHL_ZEICHEN, a.befehl) : null) ?? eigen(HANDLUNGEN, a.handlung)?.zeichen ?? (a.daten?.waffe && Z[a.daten.waffe] ? a.daten.waffe : BEFEHL_ZEICHEN[a.befehl])),
    h('span', null, h('b', null, sicher ? 'Wirklich? Noch einmal tippen' : text(name, 110)), eigen(FOLGEN, a.befehl) && h('small', { key: 'folge' }, FOLGEN[a.befehl]), rg && rg.max > 0 && !grund && !rg.stueckpreis && h('small.bis', { key: 'bis' }, `bis ${rg.einheit === '$' ? dollar(rg.max) : gewicht(rg.max)}`), typeof a.hinweis === 'string' && !grund && h('small.bis', { key: 'hin' }, text(a.hinweis, 90)), grund && h('small', { key: 'grund' }, grund)),
    preis > 0 && h('span.preis', { klasse: bank ? 'bank' : 'bar', title: bank ? 'Bezahlt wird vom Bankkonto' : 'Bezahlt wird bar' }, ic(bank ? 'bank' : 'bar'), rg ? `${komma.format(rg.stueckpreis)} $ je 100 g` : dollar(preis)));
  }

  taten(liste, id) {
    const erster = liste.find((a) => !a.gesperrt && !NACHFRAGEN.has(a.befehl) && a.befehl !== 'angreifen'), gruppen = new Map();
    for (const a of liste) { const g = eigen(GRUPPEN, a.befehl) ?? ''; gruppen.set(g, [...(gruppen.get(g) ?? []), a]); }
    return [...gruppen].map(([g, l]) => h('div.taten', { key: `g${g}` }, g && l.length > 1 && h('h3', { key: 'h' }, g), l.map((a) => this.tat(a, id, a === erster))));
  }

  /**
   * Dasselbe Muster für jedes Ding: ein Satz, höchstens drei Anzeigen, höchstens vier Knöpfe, der Rest hinter „Mehr“.
   * bedarf: [[Name, 0..1], ...]; mehr: weiterer Inhalt für „Mehr“; zustaendig: Ziel, um das sich jemand kümmern kann.
   */
  sache({ id, satz, bedarf = [], liste = [], mehr = [], zustaendig }) {
    const vorn = liste.filter((a) => !a.mehr), sicht = liste.length <= 5 ? vorn : vorn.slice(0, 4), rest = liste.filter((a) => !sicht.includes(a)), zusatz = [mehr].flat(9).filter(Boolean);
    return [satz && h('p.satz', { key: 'satz' }, satz), this.bedarf(bedarf),
      sicht.length > 0 && h('div', { key: 'sicht' }, this.taten(sicht, id)), zustaendig && this.zustaendigZeile(zustaendig),
      (rest.length > 0 || zusatz.length > 0) && h('details', { key: 'mehr' }, h('summary', null, 'Mehr'), zusatz, this.themen(rest, id))];
  }

  /** Kurze Listen offen, lange nach Themen zugeklappt. */
  themen(rest, id) {
    const gruppen = new Map();
    for (const a of rest) { const g = Object.keys(THEMENGRUPPEN).find((k) => THEMENGRUPPEN[k].includes(a.befehl)) ?? 'Sonstiges'; gruppen.set(g, [...(gruppen.get(g) ?? []), a]); }
    if (rest.length <= 4 || gruppen.size < 2) return this.taten(rest, id);
    return [...gruppen].map(([g, l]) => h('details.thema', { key: `th-${g}` }, h('summary', null, h('span', null, g), h('small', null, l.length)), this.taten(l, id)));
  }

  bedarf(l) {
    return l.length > 0 && h('div.bedarf', { key: 'bedarf' }, l.slice(0, 3).map(([name, wert]) => h('div', { key: name, klasse: wert < 0.3 ? 'knapp' : '' }, h('span', null, name), this.balken(wert, name))));
  }

  zustaendigZeile(ziel) {
    const feld = this.feld(ziel), viertel = this.markt?.preise?.has?.(ziel);
    if (!this.imp.zustaendig?.get && !feld && !viertel) return null;
    const f = this.figur(feld?.verwalter ?? this.markt?.leiter?.get?.(ziel) ?? this.imp.zustaendig?.get?.(ziel) ?? this.leute().find((x) => x.zustaendig === ziel)?.id);
    if (!f && !this.leute().length) return null;
    return h('button.zeile.zustaendig', { key: 'zu', type: 'button', onclick: () => this.oeffnen({ art: 'zustaendig', ziel }) }, f ? this.portrait(f, 'klein') : h('span.ortzeichen', { key: 'o' }, ic('leute')),
      h('span.text', null, h('b', null, f ? `${text(f.name, 20)} kümmert sich` : 'Niemand kümmert sich darum'), h('small', null, f ? 'Tippen, um zu wechseln' : 'Jemanden zuständig machen')));
  }

  zustaendigAnsicht(b) {
    const setzen = (figur) => { if (this.tun('zustaendig', { ziel: b.ziel, figur }).ok !== false) this.zurueckMitAntwort(); };
    b.reihe ??= this.leute().filter((f) => f.art === 'dealer' || !this.markt?.preise?.has?.(b.ziel)).sort((x, y) => (y.werte?.loyalitaet ?? 0) + this.frei(y) - (x.werte?.loyalitaet ?? 0) - this.frei(x)).map((f) => f.id);
    return { titel: 'Wer kümmert sich?', zeichen: 'leute', inhalt: [h('p.leise', { key: 'p' }, 'Die Person hält alles in Ordnung, solange Geld da ist. Wer nicht treu ist, bedient sich dabei.'),
      h('div.liste', { key: 'l' }, b.reihe.map((id) => this.figur(id)).filter(Boolean).map((f, i) => this.personZeile(f, () => setzen(f.id), i === 0 ? 'Vorschlag' : null))), this.knopf('zu', 'Niemand', () => setzen(null), { klasse: 'breit' })] };
  }

  knopf(zeichen, name, onclick, { klasse = '', ...mehr } = {}) { return h('button.knopf', { key: name, type: 'button', klasse, onclick, ...mehr }, zeichen && ic(zeichen), h('span', null, name)); }

  wahl(name, moeglichkeiten, jetzt, setzen) {
    return h('div.reiter', { key: name, role: 'group', 'aria-label': name }, Object.entries(moeglichkeiten).map(([id, t]) => h('button', { key: id, type: 'button', 'aria-pressed': String(jetzt === id), onclick: () => { setzen(id); this.malen(); } }, t)));
  }

  haken(name, an, setzen) { return h('label.haken', { key: name }, h('input', { type: 'checkbox', checked: an, onchange: (e) => { setzen(e.target.checked); this.malen(); } }), h('span', null, name)); }

  zaehler(name, wert, { min = 0, max = 1e6, schritt = 1, einheit = '' }, setzen) {
    const neu = (n) => { setzen(klemmen(Math.round(Number(n) || 0), min, Math.max(min, max))); this.malen(); };
    return h('div.zaehler', { key: `z-${name}` }, h('span.name', null, name),
      h('button.rund', { key: 'm', type: 'button', 'aria-label': 'Weniger', onclick: () => neu(wert - schritt) }, ic('minus')),
      h('label', { key: 'f' }, h('input', { type: 'text', inputmode: 'numeric', 'aria-label': name, value: String(wert), onchange: (e) => neu(e.target.value.replace(/\D/g, '')), onfocus: (e) => e.target.select() }), einheit && h('small', null, einheit)),
      h('button.rund', { key: 'p', type: 'button', 'aria-label': 'Mehr', onclick: () => neu(wert + schritt) }, ic('plus')));
  }

  /** Schieberegler für Geld oder Ware: oben der Wert, unten die Grenze und warum. `stufen` für sehr große Spannen. */
  schieber(name, wert, { min = 0, max = 0, schritt, einheit = 'g', stueckpreis, etwa, grund, stufen }, setzen) {
    const ende = Math.max(min, Math.floor(max || 0)), zeigen = einheit === '$' ? dollar : einheit === 'h' ? stunden : gewicht;
    const sprung = schritt > 0 ? schritt : einheit !== '$' ? 1 : ende > 20000 ? 500 : ende > 2000 ? 100 : ende > 300 ? 10 : ende > 60 ? 5 : 1;
    const [von, bis, stelle] = stufen ? [0, stufen.length - 1, Math.max(0, stufen.findLastIndex((x) => x <= wert))] : [min, ende, klemmen(wert, min, ende)];
    const neu = (n) => { setzen(stufen ? stufen[klemmen(n, von, bis)] : n >= ende ? ende : klemmen(Math.round(n / sprung) * sprung, min, ende)); this.malen(); };
    const weiter = stufen ? 1 : sprung;
    return h('div.schieber', { key: `s-${name}` }, h('div.oben', null, h('span', null, name), h('b', null, zeigen(stufen ? stufen[stelle] : stelle), stueckpreis > 0 && h('small', { key: 'p' }, ` ${etwa ? 'etwa ' : 'für '}${dollar(stelle * stueckpreis)}`))),
      h('div.zug', null, h('button.rund', { type: 'button', 'aria-label': `${name}: weniger`, onclick: () => neu(stelle - weiter) }, ic('minus')),
        h('input.regler', { type: 'range', min: String(von), max: String(bis), step: '1', value: String(stelle), 'aria-label': name, 'aria-valuetext': zeigen(stufen ? stufen[stelle] : stelle), oninput: (e) => neu(Number(e.target.value)) }),
        h('button.rund', { type: 'button', 'aria-label': `${name}: mehr`, onclick: () => neu(stelle + weiter) }, ic('plus'))),
      !stufen && h('small.grenze', null, stelle >= ende && grund ? grund : `Höchstens ${zeigen(ende)}`));
  }

  /** Adresse des Portraits oder null, solange es fehlt oder noch gezeichnet wird. */
  portraitQuelle(f) {
    const a = String(f.aussehen ?? '');
    return fehlend.has(a) ? null : a.startsWith('b:') ? this.baukasten(a) : /^[a-z_]+$/.test(a) ? `bilder/portraits/${a}.webp` : null;
  }
  /** Dasselbe als fertig geladenes Bild für die Minikarte. */
  kopfbild(f) {
    const quelle = this.portraitQuelle(f);
    if (!quelle) return null;
    let bild = kopfbilder.get(quelle);
    if (!bild) { if (kopfbilder.size > 200) kopfbilder.clear(); bild = new Image(); bild.src = quelle; kopfbilder.set(quelle, bild); }
    return bild.complete && bild.naturalWidth ? bild : null;
  }

  portrait(f, klasse = '') {
    const quelle = this.portraitQuelle(f);
    return h('span.portrait', { key: 'p', klasse: `${klasse} art-${/^[a-z]+$/.test(f.art) ? f.art : 'passant'}` }, quelle
      ? h('img', { key: f.aussehen, src: quelle, alt: '', loading: 'lazy', onload: scharf, onerror: () => { fehlend.add(f.aussehen); this.malen(); } })
      : h('svg', { key: 'x', viewBox: '0 0 64 64', 'aria-hidden': 'true' }, h('path', { d: 'M8 64c1-16 10-21 24-21s23 5 24 21z', class: 'p1' }), h('circle', { cx: 32, cy: 28, r: 12, class: 'p2' }), h('path', { d: 'M12 23c6-3 8-3 9-8 1-7 21-7 22 0 1 5 3 5 9 8-10 5-30 5-40 0z', class: 'p1' })));
  }

  /** Aussehen aus dem Baukasten: beim ersten Mal zeichnen lassen, dann aus dem Vorrat. */
  baukasten(code) {
    if (code.length > 60) return null;
    const da = baukastenbilder.get(code);
    if (da !== undefined) return da;
    if (baukastenbilder.size > 300) baukastenbilder.clear();
    baukastenbilder.set(code, null);
    import('../leute/baukasten.js').then((m) => m.portraitBild(code)).then((b) => { baukastenbilder.set(code, typeof b === 'string' ? b : b?.toDataURL?.() ?? b?.src ?? null); this.malen(); }).catch(() => {});
    return null;
  }

  bauBild(art) {
    const bild = eigen(baubilder, BAUARTEN[art]?.bild);
    return h('span.baubild', { key: 'b' }, bild ? h('img', { key: 'i', src: bild, alt: '', onload: scharf }) : ic(eigen(BAUARTEN, art) ? art : 'besitz'));
  }

  werte(f) {
    return f.werte && h('dl.werte', { key: 'werte' }, Object.entries(WERTE).filter(([w]) => Number.isFinite(f.werte[w])).map(([w, name]) => h('div', { key: w }, h('dt', null, name), h('dd', { 'aria-label': `${Math.round(f.werte[w])} von 5` }, this.striche(Math.round(f.werte[w]), 5)))));
  }

  // ----- Person -----

  /** Quellen und Ziele, aus denen ein Manager wählen kann, nur was man wirklich hat: { id: Name } */
  managerQuellen() {
    return { egal: 'Wo es gerade am besten geht', kontakt: 'Kauft beim Händler', versteck: 'Von dir zu Hause', ...Object.fromEntries((this.imp.bewohner?.mannschaften?.quellen?.() ?? []).filter((q) => q.id !== 'versteck').map((q) => [q.id, text(q.name, 40)])) };
  }
  managerZiele() { return { versteck: 'Zu dir nach Hause', ...Object.fromEntries([...(this.imp.haeuser ?? [])].filter(([, x]) => x.besitzer === 'ich' && x.nutzung === 'versteck').map(([id]) => [id, this.ortName(id)])) }; }

  /** Manager: was läuft, was hakt, heute in Zahlen, darunter seine wenigen Regeln. */
  managerTeil(f, { regeln, leute, gerade, heute, problem }) {
    const b = this.blatt, b0 = (b.regeln ??= {}), wert = (n) => b0[n] ?? regeln[n];
    const setzen = (d) => this.tun('managerRegeln', { figur: f.id, ...d });
    // Beim Ziehen am Regler erst schicken, wenn die Hand ruht
    const spaeter = (n) => (w) => { b0[n] = w; clearTimeout(this.regelUhr?.[n]); (this.regelUhr ??= {})[n] = setTimeout(() => { const e = this.r.befehl?.('managerRegeln', { figur: f.id, [n]: w }); if (b0[n] === w) delete b0[n]; if (e?.ok === false) this.meldung({ text: e.text, art: 'schlecht' }); this.malen(); }, 500); };
    const auswahl = (n, name, l) => h('label.feldzeile', { key: n }, h('span', null, name), h('select', { value: regeln[n], onchange: (e) => setzen({ [n]: e.target.value }) }, Object.entries({ ...l, ...(!Object.hasOwn(l, regeln[n]) && { [regeln[n]]: this.ortName(regeln[n]) }) }).map(([id, t]) => h('option', { key: id, value: id }, t))));
    const drin = leute.map((x) => x.id), selbst = b.selbst ?? regeln.leute !== null, gewaehlt = regeln.leute ? drin : [];
    const moeglich = this.leute().filter((g) => g !== f && !g.vorarbeiter && (g.art === 'laeufer' || (g.art === 'dealer' && !this.fuehrt(g)))).sort((x, y) => x.art.localeCompare(y.art) || x.name.localeCompare(y.name, 'de'));
    const tippen = (g) => {
      const an = gewaehlt.includes(g.id), neu = an ? gewaehlt.filter((id) => id !== g.id) : [...gewaehlt, g.id];
      if (neu.length > TEAM) return this.meldung({ text: `Mehr als ${TEAM} Leute gehen nicht. Nimm erst jemanden heraus.`, art: 'schlecht' });
      if (!neu.length) return this.meldung({ text: 'Mindestens eine Person muss bleiben.', art: 'schlecht' });
      setzen({ leute: neu });
    };
    const wer = (g) => [this.portrait(g, 'klein'), h('span.text', null, h('b', null, this.gruppenpunkt(g), text(g.name, 24)), h('small', null, `${ROLLEN[g.art]}, ${this.wort(g).toLowerCase()}`))];
    const ziele = this.managerZiele(), eigenerAuftrag = f.auftrag?.art !== 'vorarbeiter';
    return h('div.manager', { key: 'manager' },
      h('div.tutgerade', { key: 'satz' }, h('p', null, text(gerade, 120))),
      problem && h('p.warnzeile', { key: 'problem' }, ic('warnung'), text(problem, 120)),
      eigenerAuftrag && this.knopf('runde', 'Wieder selbst planen lassen', () => this.tun('auftrag', { figur: f.id, auftrag: { typ: 'warten' } }), { klasse: 'breit' }),
      h('h3', { key: 'h1' }, 'Heute'),
      h('div.heute', { key: 'heute' }, [['Eingekauft', heute.einkauf], ['Eingenommen', heute.umsatz], ['Lohn', heute.lohn]].map(([n, w]) => h('div', { key: n }, h('small', null, n), h('b', null, dollar(w))))),
      h('h3', { key: 'h2' }, `Seine Leute (${leute.length} von ${TEAM})`),
      this.wahl('Seine Leute', { auto: 'Automatisch', selbst: 'Ich bestimme' }, selbst ? 'selbst' : 'auto', (w) => { if (w === 'auto') { b.selbst = false; if (regeln.leute) setzen({ leute: null }); } else { b.selbst = true; if (!regeln.leute && drin.length) setzen({ leute: drin }); } }),
      selbst ? h('div.liste', { key: 'wahl' }, moeglich.map((g) => h('label.zeile.waehlbar', { key: g.id }, h('input', { type: 'checkbox', checked: gewaehlt.includes(g.id), onchange: (e) => { e.target.checked = gewaehlt.includes(g.id); tippen(g); this.malen(); } }), wer(g))))
        : h('div.liste', { key: 'da' }, leute.map((x) => this.figur(x.id)).filter(Boolean).map((g) => h('button.zeile', { key: g.id, type: 'button', onclick: () => this.oeffnen({ art: 'figur', id: g.id }) }, wer(g)))),
      !(selbst ? moeglich : leute).length && h('p.leise', { key: 'leer' }, 'Heuere erst Dealer und Läufer an.'),
      h('h3', { key: 'h3' }, 'Seine Regeln'),
      auswahl('quelle', 'Woher kommt die Ware?', this.managerQuellen()),
      this.schieber('Darf am Tag ausgeben', wert('ausgeben'), { stufen: SUMMEN, einheit: '$' }, spaeter('ausgeben')),
      this.schieber('Bleibt zu Hause liegen', wert('reserve'), { stufen: SUMMEN, einheit: '$' }, spaeter('reserve')),
      Object.keys(ziele).length > 1 ? auswahl('ziel', 'Wohin geht das Geld?', ziele) : h('p.leise', { key: 'ziel' }, 'Das eingenommene Geld kommt zu dir nach Hause.'));
  }

  /** Was jemand gerade tut und danach vorhat. Jeder Eintrag lässt sich streichen, hinten kommt Neues dazu. */
  schlangeTeil(f) {
    const a = f.auftrag, l = this.istBote(f) ? [] : this.imp.warteschlange?.(f.id) ?? [];
    const satz = (e) => { const s = a.typ === 'liste' && a.schritte?.[e.nr]; return gross(s && SCHRITTE[s.handlung] ? this.schrittText(s) : text(e.text, 90)); };
    const zeichen = (e) => (a.typ === 'liste' && SCHRITTE[a.schritte?.[e.nr]?.handlung]?.zeichen) || (e.nr === null ? 'uhr' : 'folgen');
    return h('section.ablauf', { key: 'ablauf' },
      l.length > 0 && h('ol.kette.schlange', { key: 'k', klasse: a.wiederholen && !f.vorarbeiter ? 'kreis' : '' }, l.map((e, i) => h('li', { key: `${i}-${e.nr}`, klasse: e.laeuft ? 'jetzt' : '' }, h('div.schritt', null, h('div.satz', null, h('span.ortzeichen', null, ic(zeichen(e))), h('span', null, h('small', null, e.laeuft ? (f.pause ? 'Danach weiter' : 'Jetzt') : 'Danach'), satz(e))),
        e.nr !== null && a.typ !== 'fuehren' && h('button.rund', { key: 'weg', type: 'button', 'aria-label': `Streichen: ${satz(e)}`, title: 'Streichen', onclick: () => this.tun('streichen', { figur: f.id, nr: e.nr }) }, ic('zu'))))),
        a.wiederholen && !f.vorarbeiter && h('li.ende', { key: 'ende' }, h('span.ortzeichen', null, ic('runde')), h('span', null, a.alle > 0 ? `Alle ${stunden(a.alle)} von vorn` : 'Von vorn'))),
      !this.istBote(f) && h('div.reihe', { key: 'r' }, this.knopf('plus', l.length ? 'Danach noch etwas' : 'Etwas auftragen', () => this.oeffnen({ art: 'handlung', plan: { ...this.neuerPlan(f.id), anhaengen: true } }), { klasse: 'klein' }),
        a.typ === 'liste' && !a.art && l.length > 0 && a.schritte.every((s) => SCHRITTE[s.handlung]) && this.knopf('auftrag', 'Alles ändern', () => this.oeffnen({ art: 'los', plan: { ...this.neuerPlan(f.id, a), stelle: -1 } }), { klasse: 'klein' })));
  }

  figurAnsicht(b) {
    const f = this.figur(b.id);
    if (!f) return { titel: 'Weitergegangen', zeichen: 'folgen', inhalt: h('p', null, 'Die Person ist nicht mehr hier.') };
    // Wer zu einer Mannschaft gehört, steht für die ganze Gruppe
    if (!this.eigene(f) && f.mannschaft && this.trupps().some((m) => m.id === f.mannschaft)) return this.mannschaftAnsicht({ id: f.mannschaft, mitglied: f });
    return this.eigene(f) ? this.eigeneAnsicht(f) : this.fremdeAnsicht(f);
  }

  /** Dieselbe Farbe wie der Ring auf der Straße. */
  gruppenpunkt(f) { return f?.ring && !f.feind && h('i.gruppenpunkt', { key: 'gp', style: `background:${f.ring}` }); }

  personKopf(f, unten) {
    const rolle = f.vorarbeiter ? 'Manager' : f.netzId && f.art === 'dealer' ? `Fremder Dealer von ${text(this.imp.fremde.get(f.netzId)?.name, 16)}` : !this.eigene(f) && this.eigene(this.figur(f.chef)) ? 'Mitglied' : this.eigene(f) && this.fuehrt(f) ? 'Führt Mannschaft' : f.art === 'rivale' ? `Gehört zu: ${this.besitzerName(f.besitzer)}` : f.art === 'spieler' ? (f.klan ? `Klan ${text(f.klan, 16)}` : 'Mitspieler') : eigen(ROLLEN, f.art) ?? '';
    return h('div.person', { key: 'person' }, this.portrait(f), h('div', null, h('strong', null, this.gruppenpunkt(f), text(f.name, 28)), h('small', null, rolle, f.chef && this.figur(f.chef) ? `, gehört zu ${text(this.figur(f.chef).name, 20)}` : ''), unten));
  }

  eigeneAnsicht(f) {
    const roh = this.moeglich(f.id), streife = f.art === 'kaempfer' && roh.find((a) => a.befehl === 'auftrag' && a.daten.auftrag?.typ === 'streife'), schutz = f.art === 'kaempfer' && !this.fuehrt(f) && this.schutz(f);
    const alle = roh.filter((a) => a !== streife && !MIT_KNOPF.has(a.befehl)).map((a) => ({ ...a, schickbar: false })), menue = this.imp.handlungenFuer?.(f.id), p = this.problem(f), name = text(f.name, 14);
    const handlungen = menue?.length ? menue.filter((m) => HANDLUNGEN[m.handlung]) : Object.keys(HANDLUNGEN).map((handlung) => ({ handlung }));
    const feld = (m) => h('button.handlung', { key: m.handlung, type: 'button', 'aria-disabled': m.gesperrt ? 'true' : null, onclick: () => { if (m.gesperrt) { this.antworten(typeof m.gesperrt === 'string' ? m.gesperrt : 'Das geht gerade nicht.'); return this.malen(); } this.planen({ figur: f.id, handlung: m.handlung }); } }, ic(HANDLUNGEN[m.handlung].zeichen), h('span', null, HANDLUNGEN[m.handlung].name));
    // Höchstens drei Knöpfe: was gerade dringend ist, was die Person am besten kann, und losschicken
    const geht = (b, wenn = true) => (wenn ? alle.find((a) => a.befehl === b && !a.gesperrt) : null), arbeitet = !this.frei(f);
    const eilig = [geht('verzeihen'), geht('umdrehen'), geht('lohn'), geht('versorgen'), geht('einsammeln', f.geld >= 1), geht('wareGeben', f.art === 'dealer' && this.imp.konto.ware >= 1), alle.find((a) => a.befehl === 'waffeGeben' && a.daten.waffe !== 'keine' && !a.gesperrt && f.waffe === 'keine')].filter(Boolean).slice(0, 2);
    const koennen = f.vorarbeiter || this.fuehrt(f) ? null : { dealer: ['verkaufen', 'Verkaufen lassen'] }[f.art], kann = eilig.length < 2 && !arbeitet && koennen && handlungen.find((m) => m.handlung === koennen[0] && !m.gesperrt);
    const bericht = f.vorarbeiter ? this.imp.managerBericht?.(f.id) : null, schlange = !f.vorarbeiter && this.imp.warteschlange?.(f.id)?.length > 0;
    const trupp = this.trupps().find((m) => m.fuehrer === f.id);
    const rest = alle.filter((a) => a.befehl !== 'entlassen' && !eilig.includes(a) && !(trupp && a.befehl.startsWith('mannschaft')) && (a.befehl !== 'auftrag' || a.daten.auftrag.typ === 'produzieren'));
    const kurz = (typ, zeichen, n) => this.knopf(zeichen, n, () => this.tun('auftrag', { figur: f.id, auftrag: { typ } }), { 'aria-pressed': String(f.auftrag?.typ === typ) });
    const kreis = this.imp.kreise?.kreis?.(f.id), eindruck = this.imp.kreise?.eindruck?.(f.id), bande = this.imp.kreise?.bandeSatz?.(f.id);
    return { titel: text(f.name, 24), zeichen: 'leute', inhalt: [
      this.personKopf(f, [f.vermerk && h('small.vermerk', { key: 'v' }, text(f.vermerk, 30)), h('div.reihe', { key: 'kn' }, roh.some((a) => a.befehl === 'umbenennen') && this.knopf(null, 'Umbenennen', () => this.oeffnen({ art: 'name', figur: f.id }), { klasse: 'klein' }),
        roh.some((a) => a.befehl === 'entlassen' && !a.gesperrt) && this.knopf(null, this.sicher === `weg${f.id}` ? 'Wirklich?' : 'Entlassen', () => { if (this.sicher !== `weg${f.id}`) { this.sicher = `weg${f.id}`; return this.malen(); } this.sicher = null; if (this.tun('entlassen', { figur: f.id }).ok !== false) this.zurueckMitAntwort(); }, { klasse: 'klein' })), this.bedarf([['Gesundheit', f.leben / (f.maxLeben || 1)], ['Stimmung', (f.stimmung ?? 100) / 100]]), p && p[0] >= 70 && h('span.plakette.schlecht', { key: 'p' }, p[1])]),
      this.kasten([['bar', 'Geld dabei', dollar(f.geld)], ['ware', 'Ware dabei', gewicht(f.ware)], f.waffe && f.waffe !== 'keine' && [f.waffe, 'Waffe', WAFFEN[f.waffe]]]),
      bericht ? this.managerTeil(f, bericht) : (!schlange || this.istBote(f)) && h('div.tutgerade', { key: 'satz' }, h('p', null, this.auftragSatz(f)), arbeitet && f.auftrag && h('button.klein.stopp', { type: 'button', onclick: () => this.tun('auftrag', { figur: f.id, auftrag: { typ: 'warten' } }) }, ic('halt'), 'Stopp')),
      f.pause && [h('p', { key: 'pausiert' }, `${name} wartet bei dir zu Hause.`), this.pauseTeil(f)],
      !bericht && this.schlangeTeil(f),
      h('div.taten', { key: 'jetzt' }, eilig.map((a) => this.tat(a, f.id)), kann && this.knopf(HANDLUNGEN[kann.handlung].zeichen, koennen[1], () => this.planen({ figur: f.id, handlung: kann.handlung }), { klasse: 'breit' }),
        !f.vorarbeiter && this.knopf('folgen', 'Losschicken', () => this.oeffnen({ art: 'schicken', figur: f.id }), { klasse: f.pause ? 'breit' : 'haupt breit', 'aria-label': `${name} losschicken` })),
      !f.pause && this.pauseTeil(f), trupp && this.truppZeile(trupp),
      this.vertreibenTeil(f),
      f.art === 'kaempfer' && !trupp && h('div.waechter', { key: 'wache' }, h('p', null, ic('wache'), h('b', null, schutz || 'Passt gerade auf niemanden auf')),
        h('div.reihe', null, this.knopf('wache', 'Aufpassen auf …', () => this.planen({ figur: f.id, handlung: 'beschuetzen' })), streife && this.knopf('runde', 'Streife', () => this.punktWaehlen(`Wo soll ${name} Streife gehen? Tippe auf ein Viertel.`, (z) => { if (z.viertel && this.tun('auftrag', { figur: f.id, auftrag: { typ: 'streife', viertel: z.viertel } }).ok !== false) this.zurueckMitAntwort(); }, ['viertel'])))),
      h('details', { key: 'mehr' }, h('summary', null, 'Mehr'), bericht && [h('h3', { key: 'weg' }, 'Sein eigener Weg'), this.schlangeTeil(f)],
        h('div.reihe', { key: 'kurz' }, kurz('folgen', 'folgen', 'Mitkommen'), !f.vorarbeiter && kurz('warten', 'warten', 'Warten')), h('div.handlungen', { key: 'h2' }, handlungen.map(feld)),
        this.werte(f), h('p.leise', { key: 'pl' }, [f.lohn > 0 && `Lohn ${dollar(f.lohn)} am Tag`, kreis && `Kreis: ${this.imp.kreise.kreisName?.(f.id) ?? KREISE[kreis]}`, eindruck && text(eindruck, 160).replace(/[.]$/, ''), typeof bande === 'string' && text(bande, 160).replace(/[.]$/, '')].filter(Boolean).map((x) => `${x}. `)), this.themen(rest, f.id)),
    ] };
  }

  /** Reihe von Kästchen mit Zeichen, Name und Wert. */
  kasten(l) { return h('div.kaesten', { key: 'kaesten' }, l.filter(Boolean).map(([zeichen, name, wert]) => h('div', { key: name }, ic(zeichen), h('small', null, name), h('b', null, wert)))); }

  // ----- Losschicken: Karte, zuletzt, Vorschläge -----

  /** Zwei Wege zum Ziel: auf der Karte zeigen oder jemanden aus der Liste nehmen. */
  zielKnoepfe(karte, personen) {
    const knopf = (key, name, onclick) => h('button.kartenknopf', { key, type: 'button', onclick }, ic(key), h('span', null, name));
    return h('div.zielknoepfe', { key: 'wege' }, knopf('karte', 'Karte', karte), personen && knopf('leute', 'Personen', personen));
  }

  personenAnsicht(b) {
    const alle = this.leute().filter((f) => f.id !== b.figur && !this.istBote(f)).sort((x, y) => x.name.localeCompare(y.name, 'de')), fuehrer = alle.filter((f) => this.fuehrt(f));
    const spieler = [...(this.imp.fremde?.values() ?? [])].flatMap((m) => m.figuren ?? []).filter((f) => f.art === 'spieler'), offen = b.offen ?? 'alle';
    const zeile = (f) => this.personZeile(f, () => b.fertig({ figur: f.id }));
    const gruppen = [...Object.entries(ROLLENGRUPPEN).map(([art, [name]]) => [art, name, alle.filter((f) => f.art === art && !fuehrer.includes(f))]), ['mannschaft', 'Mannschaften', fuehrer], ['spieler', 'Mitspieler', spieler]].filter(([, , l]) => l.length);
    const da = gruppen.some(([id]) => id === offen) ? offen : 'alle';
    return { titel: b.frage, zeichen: 'leute', inhalt: [
      gruppen.length > 1 && alle.length > 5 && this.wahl('Gruppe', { alle: 'Alle', ...Object.fromEntries(gruppen.map(([id, name]) => [id, name])) }, da, (w) => { b.offen = w; }),
      b.dich && h('button.zeile', { key: 'ich', type: 'button', onclick: () => b.fertig({ figur: this.imp.ich.id }) }, this.portrait(this.imp.ich, 'klein'), h('span.text', null, h('b', null, 'Du'))),
      gruppen.filter(([id]) => da === 'alle' || da === id).map(([id, name, l]) => h('section.rolle', { key: id, klasse: `art-${id}` }, h('h3', null, h('i', {}), `${name} (${l.length})`), h('div.liste', null, l.map(zeile)))),
      !gruppen.length && h('p.leise', { key: 'n' }, 'Sonst arbeitet noch niemand für dich.'),
    ] };
  }

  schickenAnsicht(b) {
    const f = this.figur(b.figur);
    if (!this.eigene(f)) return { titel: 'Nicht mehr da', zeichen: 'folgen', inhalt: h('p', null, 'Die Person arbeitet nicht mehr für dich.') };
    const name = text(f.name, 18), zuletzt = this.zuletzt(f.id).slice(0, 4), frage = `Wohin soll ${name}?`;
    b.vor ??= this.vorschlaege(f);
    const zeile = (key, x, satz) => h('button.zeile', { key, type: 'button', onclick: () => this.oeffnen({ art: 'los', plan: this.neuerPlan(f.id, x) }) },
      this.zielbild(x.schritte[0].ziel ?? {}, SCHRITTE[x.schritte[0].handlung].zeichen), h('span.text', null, h('b', null, gross(satz))));
    return { titel: `${name} losschicken`, zeichen: 'folgen', inhalt: [
      this.zielKnoepfe(() => this.punktWaehlen(frage, (ziel) => this.dorthin(f, ziel), ['figur', 'ort', 'platz', 'viertel']),
        () => this.oeffnen({ art: 'personen', figur: f.id, frage: `Zu wem soll ${name}?`, fertig: (ziel) => this.dorthin(f, ziel) })),
      this.knopf('runde', 'Ablauf auf der Karte bauen', () => this.wegBauen(this.neuerPlan(f.id, { wiederholen: true }))),
      zuletzt.length > 0 && [h('h3', { key: 'hz' }, 'Zuletzt'), h('div.liste', { key: 'z' }, zuletzt.map((x, i) => zeile(`z${i}`, x, text(x.text, 90) || `${x.schritte.slice(0, 3).map((s) => this.schrittText(s)).join(', dann ')}${x.wiederholen ? (x.alle > 0 ? `, alle ${stunden(x.alle)}` : ', immer wieder') : ''}`)))],
      b.vor.length > 0 && [h('h3', { key: 'hv' }, 'Vorschläge'), h('div.liste', { key: 'v' }, b.vor.filter((s) => !s.ziel.figur || this.figur(s.ziel.figur)).map((s, i) => zeile(`v${i}`, { schritte: [s] }, this.schrittText(s))))],
    ] };
  }

  /** Bis zu drei fertige Schritte, die gerade zu dieser Person passen. */
  vorschlaege(f) {
    const typisch = { dealer: ['verkaufen', 'holen', 'kaufen'], kaempfer: ['beschuetzen', 'beobachten', 'holen'] }[f.art] ?? ['holen', 'kaufen', 'bringen'], zu = new Set((this.imp.handlungenFuer?.(f.id) ?? []).filter((m) => m.gesperrt).map((m) => m.handlung));
    return typisch.filter((x) => !zu.has(x)).map((x) => { const z = this.ziele(f.id, x)[0]; return z && this.vorbelegen(x, z.ziel, z.schritt ?? {}); }).filter(Boolean);
  }

  /** Ein Ort steht fest. Was dort geht, ergibt sich aus den Regeln und der Art des Ziels. */
  handlungenBei(f, ziel) {
    const z = this.figur(ziel.figur), o = ortsart(ziel.ort ?? ''), gleich = (a) => ['figur', 'ort', 'platz', 'viertel'].every((k) => (a?.[k] ?? null) === (ziel[k] ?? null)), geht = this.imp.handlungenFuer?.(f.id) ?? [];
    const verkauft = [...(this.markt?.lieferanten?.values() ?? [])].some((l) => l.ort === ziel.ort) || ['kontakt', 'waffen'].includes(o);
    const fest = z ? (this.eigene(z) ? (z.art === 'dealer' ? ['bringen', 'holen', 'bezahlen', 'beschuetzen'] : ['bringen', 'holen', 'beschuetzen']) : z === this.imp.ich ? ['beschuetzen'] : z.art === 'spieler' ? ['reden', 'bringen', 'beobachten', 'angreifen'] : ['reden', 'beobachten', 'angreifen'])
      : ziel.viertel ? ['verkaufen', 'beobachten', ...(this.imp.gebiete.get(ziel.viertel)?.besitzer === 'ich' ? [] : ['angreifen'])] : ziel.platz || this.halle(ziel.ort) ? ['bringen', 'holen', 'beschuetzen']
        : verkauft ? ['kaufen'] : o === 'versteck' ? ['bringen', 'holen', 'beschuetzen'] : [...(Object.hasOwn(SENDER, o) || ['polizei', 'kaserne', 'rathaus'].includes(o) ? ['bezahlen'] : []), 'beobachten'];
    return Object.keys(HANDLUNGEN).filter((x) => (fest.includes(x) || this.ziele(f.id, x).some((y) => gleich(y.ziel))) && !geht.find((m) => m.handlung === x && m.gesperrt && m.ziele?.length));
  }

  dorthin(f, ziel) {
    const l = this.handlungenBei(f, ziel);
    if (l.length === 1 && !['bringen', 'holen'].includes(l[0])) return this.planen({ figur: f.id, handlung: l[0], ziel });
    this.zeigen({ art: 'dort', figur: f.id, ziel });
  }

  dortAnsicht(b) {
    const f = this.figur(b.figur), l = f ? this.handlungenBei(f, b.ziel) : [], z = this.figur(b.ziel.figur);
    // Bringen und Holen gleich mit dem, worum es geht
    const wahl = l.flatMap((x) => (x === 'bringen' ? [[x, 'ware', 'ware', 'Ware bringen'], [x, 'geld', 'geld', 'Geld bringen']] : x === 'holen' ? [[x, 'geld', 'einsammeln', 'Geld holen'], [x, 'ware', 'ware', 'Ware holen']] : [[x, undefined, HANDLUNGEN[x].zeichen, HANDLUNGEN[x].name]]));
    return { titel: this.zielText(b.ziel), zeichen: 'ziel', klasse: 'niedrig', inhalt: [
      z && this.personKopf(z, [z.vermerk && h('small.vermerk', { key: 'v' }, text(z.vermerk, 30)), this.eigene(z) && this.bestand(z)]),
      wahl.length ? h('div.handlungen', { key: 'h', role: 'group', 'aria-label': `Was soll ${text(f.name, 18)} dort tun?` }, wahl.map(([x, was, zeichen, name]) => h('button.handlung', { key: name, type: 'button', onclick: () => this.planen({ figur: f.id, handlung: x, ziel: b.ziel, ...(was && { was }) }) }, ic(zeichen), h('span', null, name))))
        : h('p', { key: 'n' }, 'Dort gibt es gerade nichts zu tun.')] };
  }

  fremdeAnsicht(f) {
    const liste = this.moeglich(f.id), zeuge = liste.filter((a) => a.befehl.startsWith('zeuge')), angriff = liste.filter((a) => a.befehl === 'angreifen').map((a) => (f.art === 'passant' ? { ...a, schickbar: false } : a)), alle = liste.filter((a) => !zeuge.includes(a) && a.befehl !== 'angreifen'), b = this.beziehung(f.id), leumund = f.leumund ?? this.imp.fremde?.get?.(f.id)?.leumund;
    const schicken = this.schickReihe({ figur: f.id }, alle, f.art === 'spieler' ? ['reden', 'bringen', 'beobachten', 'angreifen'] : f.netzId || ['raeuber', 'rivale'].includes(f.art) ? ['beobachten', 'angreifen'] : ['reden', 'bezahlen', 'beobachten']);
    return { titel: text(f.name, 24), zeichen: eigen({ polizist: 'polizei', soldat: 'kaserne', haendler: 'pistole', kontakt: 'ware' }, f.art) ?? 'reden', inhalt: [
      this.personKopf(f, b && h('small.beziehung', { key: 'b' }, `Die Person ${b}.`)),
      zeuge.length > 0 && h('div', { key: 'zeuge' }, this.taten(zeuge, f.id)),
      this.imp.spitzel?.eindruck?.(f.id)?.zeichen && h('p.leise', { key: 'z' }, text(this.imp.spitzel.eindruck(f.id).zeichen, 120)),
      f.art === 'spieler' && leumund && h('p.leise', { key: 'ruf' }, `Man sagt: „${text(gerede(leumund, String(f.name)), 160)}“`),
      f.art === 'passant' && this.bewohnerSatz(f.id),
      f.spruch && h('blockquote', { key: 's' }, `„${text(f.spruch, 160)}“`),
      alle.length || zeuge.length ? this.sache({ id: f.id, liste: alle, mehr: [f.art === 'passant' && this.werte(f), schicken] }) : h('p.leise', { key: 'nix' }, this.abstand(f) > 90 ? 'Geh näher ran, um zu reden.' : 'Hat dir gerade nichts zu sagen.'),
      angriff.length > 0 && h('div', { key: 'angriff' }, this.taten(angriff, f.id)),
      f.art === 'spieler' && this.abstand(f) <= 260 && this.sprechfeld('Laut sagen', 'k'),
      !alle.length && !zeuge.length && schicken,
    ] };
  }

  bewohnerSatz(id) { const z = this.imp.bewohner?.zustand?.(id); return z?.satz && h('p.leise', { key: 'wer' }, text(z.satz, 200)); }

  // ----- Mannschaften: viele Leute, eine Zeile -----

  truppLaune(m) { return m.stimmung > 65 ? 'gut gelaunt' : m.stimmung > 40 ? 'zufrieden' : m.stimmung > 22 ? 'mürrisch' : 'kurz vor dem Gehen'; }
  truppOrt(ort) { return this.viertel(ort)?.name ?? eigen(KARTEN, ort)?.name ?? 'unterwegs'; }

  truppZeile(m) {
    const f = this.figur(m.fuehrer), da = this.eigene(f), quelle = this.quelleVon(m), steuern = da && this.truppStufen(m, f);
    return h('div.truppzeile', { key: m.id }, h('button.zeile', { type: 'button', onclick: () => this.oeffnen({ art: 'mannschaft', id: m.id }) }, da ? this.portrait(f, 'klein') : h('span.ortzeichen', { key: 'o' }, ic('runde')),
      h('span.text', null, h('b', null, da && this.gruppenpunkt(f), da ? text(f.name, 24) : TRUPPS[m.art].name), da && f.vermerk && h('small.vermerk', { key: 'v' }, text(f.vermerk, 30)), h('small', null, `${steuern ? '' : `${n0(m.n)} Leute, `}${this.truppOrt(m.ort)}`), quelle !== undefined && h('small', { key: 'q', klasse: quelle ? '' : 'warn' }, quelle ? `Ware von: ${this.ortName(quelle)}` : 'Holt noch nirgends Ware')),
      (!da || m.stimmung <= 40) && h('span.plakette.schlecht', { key: 'x' }, da ? 'Unzufrieden' : 'Ohne Führung')), steuern);
  }
  /** Woher eine Verkaufsmannschaft ihre Ware holt. undefined: die Regeln kennen das noch nicht. */
  quelleVon(m) { const f = this.figur(m.fuehrer), q = m.quelle !== undefined ? m.quelle : f?.quelle; return m.art === 'verkauf' && q !== undefined ? (typeof q === 'object' ? q?.ort ?? q?.platz ?? null : q) : undefined; }
  truppBefehl(f, befehl) { return f && this.moeglich(f.id).find((a) => a.befehl === befehl); }
  /** Minus, Kopfzahl, Plus. Es kommt oder geht immer genau eine Person. */
  truppStufen(m, f) {
    const mehr = this.truppBefehl(f, 'mannschaftPlus'), weniger = this.truppBefehl(f, 'mannschaftMinus');
    if (!mehr && !weniger) return null;
    const knopf = (a, zeichen, name) => h('button.rund', { key: zeichen, type: 'button', 'aria-label': name, title: name, 'aria-disabled': !a || a.gesperrt ? 'true' : null, onclick: () => { if (a?.gesperrt) this.meldung({ text: text(a.gesperrt, 80), art: 'schlecht' }); else if (a) this.tun(a.befehl, a.daten); } }, ic(zeichen));
    return h('div.stufen', { key: 'stufen', role: 'group', 'aria-label': 'Größe der Mannschaft' }, knopf(weniger, 'minus', 'Eine Person weniger'), h('b', null, n0(m.n), h('small', null, m.n === 1 ? ' Person' : ' Leute')), knopf(mehr, 'plus', `Eine Person mehr${mehr?.preis > 0 ? ` für ${dollar(mehr.preis)}` : ''}`), mehr?.preis > 0 && h('small', { key: 'p' }, `+1 kostet ${dollar(mehr.preis)}`));
  }

  /** Ein Druck: nach Hause. Noch einer: weiter wie vorher. Ohne Person gilt der Knopf für alle. */
  pauseTeil(f) {
    const team = f?.vorarbeiter ? [f, ...(this.imp.managerBericht?.(f.id)?.leute ?? []).map((x) => this.figur(x.id ?? x)).filter(Boolean)] : f ? [f] : this.leute();
    const weg = team.filter((g) => g.pause).length, da = team.filter((g) => !g.pause && pausierbar(g)).length, los = (an) => () => this.tun('zurueckziehen', { an, ...(f && { figur: f.id }) });
    const wen = !f ? 'Alle ' : f.vorarbeiter ? 'Ganzes Team ' : '', kopf = (n) => (f && !f.vorarbeiter ? '' : ` (${n})`);
    return (weg > 0 || da > 0) && h('div.taten', { key: 'pause' }, weg > 0 && this.knopf('weiter', `Weiter wie vorher${kopf(weg)}`, los(false), { klasse: 'haupt breit' }),
      da > 0 && this.knopf('versteck', gross(`${wen}zurückziehen${kopf(da)}`), los(true), { klasse: 'breit' }));
  }

  /** Einmal zuweisen: Danach steht nur noch da, was sie haben. Tauschen und Zurücknehmen liegt darunter. */
  truppWaffen(m, waffen) {
    const hat = m.waffen > 0 || m.waffe !== 'keine', name = eigen(WAFFEN, m.waffe) ?? 'Waffe';
    const wahl = this.taten(waffen.filter((a) => a.daten.waffe !== 'keine' && !(hat && a.daten.waffe === m.waffe)).map((a) => ({ ...a, text: `${eigen(WAFFEN, a.daten.waffe)} geben`, zeichen: a.daten.waffe })), m.fuehrer);
    if (!hat) return h('section', { key: 'waffen' }, h('h3', null, 'Waffen'), h('p.leise', null, 'Gib ihnen einmal eine Waffe, dann behalten sie die. Wer neu dazukommt, nimmt sich auch eine aus deinem Vorrat.'), wahl);
    return h('section', { key: 'waffen' }, h('h3', null, 'Waffen'),
      h('p.gutzeile', null, ic(m.waffe), m.waffen >= m.n ? `${m.n === 1 ? 'Hat' : `Alle ${m.n} haben`} eine Waffe: ${name}` : `${m.waffen} von ${m.n} haben eine Waffe: ${name}`),
      m.waffen < m.n && h('p.leise', null, 'Kauf im Waffenladen nach, dann nehmen sich die anderen von allein eine.'),
      h('details', null, h('summary', null, 'Waffen tauschen oder zurücknehmen'), wahl, this.knopf('versteck', 'Waffen zurücknehmen', () => this.tun('mannschaftWaffe', { figur: m.fuehrer, waffe: 'keine' }), { klasse: 'breit' })));
  }

  /** Beschützer gehen mit einer Mannschaft von Dealern. Einstellen lässt sich das von beiden Seiten. */
  begleitTeil(m, f) {
    const alle = this.moeglich(f.id).filter((a) => a.befehl === 'mannschaftBegleiten'), los = (a) => { if (a?.gesperrt) this.meldung({ text: text(a.gesperrt, 80), art: 'schlecht' }); else if (a) this.tun(a.befehl, a.daten); this.malen(); };
    if (m.art === 'wache') return alle.length > 1 ? h('label.feldzeile', { key: 'mit' }, h('span', null, 'Welche Dealer begleiten?'), h('select', { value: m.mit || '', onchange: (e) => los(alle.find((a) => a.daten.mit === e.target.value)) }, alle.map((a) => h('option', { key: a.daten.mit || 'x', value: a.daten.mit }, text(a.text, 50))))) : h('p.leise', { key: 'mit' }, 'Gibt es eine Mannschaft von Dealern, können sie diese begleiten.');
    if (m.art !== 'verkauf') return null;
    const dabei = this.trupps().filter((x) => x.mit === m.id), name = (id) => text(this.figur(id)?.name ?? 'Beschützer', 24);
    return h('section', { key: 'mit' }, h('h3', null, 'Beschützer'), h('p.leise', null, dabei.length ? `Begleitet von: ${dabei.map((x) => name(x.fuehrer)).join(', ')}.` : `Dealer tragen keine Waffen. ${alle.length ? 'Schick ihnen Beschützer mit.' : 'Gründe eine Mannschaft von Beschützern, die sie begleitet.'}`),
      alle.filter((a) => !dabei.some((x) => x.fuehrer === a.daten.figur)).map((a) => this.knopf('wache', `Mitschicken: ${name(a.daten.figur)}`, () => los(a), { key: a.daten.figur, klasse: 'breit' })));
  }

  /** Schalter bei Wachen: von allein auf Dealer anderer Spieler losgehen oder nicht. */
  vertreibenTeil(f) {
    const a = this.moeglich(f.id).find((x) => x.befehl === 'vertreiben');
    return a && h('div.vertreiben', { key: 'vertreiben' }, this.haken('Fremde Dealer angreifen', !!f.vertreibt, () => this.tun('vertreiben', a.daten)), h('small', null, 'In deinen Vierteln, ohne dass du etwas sagst.'));
  }

  mannschaftAnsicht(b) {
    const m = this.trupps().find((x) => x.id === b.id);
    if (!m) return { titel: 'Aufgelöst', zeichen: 'runde', inhalt: h('p', null, 'Diese Mannschaft gibt es nicht mehr.') };
    const f = this.figur(m.fuehrer), da = this.eigene(f), z = this.imp.bewohner.zustand(m.id), verkauf = m.art === 'verkauf', quelle = this.quelleVon(m);
    const posten = (key, name, wert) => h('p.kassenzettel', { key }, h('span', null, name), h('b', null, wert));
    const stufen = da && this.truppStufen(m, f), wer = b.mitglied, holt = z?.holt;
    return { titel: `${TRUPPS[m.art].name}, ${this.truppOrt(m.ort)}`, zeichen: 'runde', inhalt: [
      wer && this.personKopf(wer, this.moeglich(wer.id).some((a) => a.befehl === 'umbenennen') && this.knopf(null, 'Umbenennen', () => this.oeffnen({ art: 'name', figur: wer.id }), { klasse: 'klein' })),
      da ? h('button.zeile', { key: 'chef', type: 'button', onclick: () => this.oeffnen({ art: 'figur', id: f.id }) }, this.portrait(f, 'klein'), h('span.text', null, h('b', null, this.gruppenpunkt(f), text(f.name, 24)), f.vermerk && h('small.vermerk', { key: 'v' }, text(f.vermerk, 30)), h('small', null, 'Führt die Mannschaft')), this.bestand(f))
        : h('p.warnzeile', { key: 'chef' }, ic('warnung'), 'Niemand führt sie. Lange bleiben sie so nicht.'),
      h('p.tutgerade', { key: 'tut' }, this.truppTut(m, f)), stufen,
      holt && h('p.kassenzettel', { key: 'holt' }, h('span', null, holt.kommt ? `${text(holt.name, 16)} bringt ${gewicht(holt.menge)}` : `${text(holt.name, 16)} geht Ware holen`), h('b', null, `noch ${holt.rest < 60 ? `${holt.rest} Sek.` : `${dauer(holt.rest)} Min.`}`)),
      (z?.rat ?? []).map((x, i) => h('p.warnzeile', { key: `rat${i}` }, ic('warnung'), text(x, 140))),
      verkauf && !quelle && h('p.warnzeile', { key: 'ohne' }, ic('warnung'), 'Sag ihnen, wo sie Ware holen.'),
      da && this.truppMenue(b, m, f), da && this.pauseTeil(f), m.art === 'wache' && da && this.vertreibenTeil(f),
      this.bedarf([!stufen && ['Leute', m.n / GROESSE], ['Stimmung', m.stimmung / 100], verkauf && ['Ware', z?.bedarf?.ware ?? 0]].filter(Boolean)),
      verkauf && posten('e', 'Eingenommen: heute, gestern', `${dollar(m.heute.geld)}, ${dollar(m.gestern.geld)}`), verkauf && posten('j', 'Jeder hat gerade dabei', `${z?.jeder ?? 0} g`), verkauf && posten('b', 'Viertel', this.besitzerZeile(m.ort)),
      posten('l', 'Lohn am Tag', dollar(m.n * TRUPPS[m.art].lohn)), this.taten(this.moeglich(m.id).filter((a) => !MIT_KNOPF.has(a.befehl)), m.id),
    ] };
  }

  /** Ein Satz: Was tut die Mannschaft gerade? */
  truppTut(m, f) {
    const a = f?.auftrag, n = f ? text(f.name, 18) : 'Die Mannschaft';
    if (f?.pause) return `${n} und die Leute warten bei dir zu Hause.`;
    if (a?.typ === 'folgen') return m.art === 'wache' ? 'Sie beschützen dich.' : 'Sie laufen dir hinterher.';
    if (a?.typ === 'bewachen') { const h = this.imp.heim; return h && Math.hypot(a.x - h.x, a.y - h.y) < 200 ? 'Sie beschützen dein Zuhause.' : this.auftragSatz(f); }
    if (a && a.typ !== 'fuehren') return this.auftragSatz(f);
    if (m.art === 'wache') { const z = this.trupps().find((x) => x.id === m.mit); return z ? `Sie begleiten die Dealer von ${text(this.figur(z.fuehrer)?.name ?? '', 18)}.` : `Sie passen auf: ${this.truppOrt(m.ort)}.`; }
    return `${m.art === 'feld' ? 'Sie arbeiten' : 'Sie verkaufen'}: ${this.truppOrt(m.ort)}.`;
  }

  /** Losschicken wie bei einzelnen Leuten: große Knöpfe, darunter klappt auf, was es einzustellen gibt. */
  truppMenue(b, m, f) {
    const alle = this.moeglich(f.id), von = (x) => alle.filter((a) => a.befehl === x), verkauf = m.art === 'verkauf', wache = m.art === 'wache', a = f.auftrag ?? {}, mitMir = a.typ === 'folgen';
    const los = (x) => { if (x?.gesperrt) this.meldung({ text: text(x.gesperrt, 80), art: 'schlecht' }); else if (x) this.tun(x.befehl, x.daten); this.malen(); };
    const auf = (key) => () => { b.teil = b.teil === key ? null : key; this.malen(); };
    const feld = (key, zeichen, name, stand, tun, an) => h('button.handlung', { key, type: 'button', 'aria-pressed': String(Boolean(an ?? b.teil === key)), onclick: tun ?? auf(key) }, ic(zeichen), h('span', null, name), stand && h('small', { key: 's' }, text(stand, 18)));
    const heim = this.imp.heim, daheim = a.typ === 'bewachen' && heim && Math.hypot(a.x - heim.x, a.y - heim.y) < 200, begleitet = this.trupps().find((x) => x.id === m.mit), geldNach = m.kasse ? this.ortName(m.kasse) : 'Zuhause', quelle = this.quelleVon(m);
    const ruf = mitMir ? von('mannschaftHeim')[0] : von('mannschaftRufen')[0];
    const knoepfe = wache ? [
      feld('mich', 'wache', 'Mich beschützen', null, () => los(ruf), mitMir),
      feld('heim', 'versteck', 'Mein Zuhause', null, () => { if (heim) this.tun('auftrag', { figur: f.id, auftrag: { typ: 'bewachen', x: heim.x, y: heim.y } }); }, daheim),
      feld('mit', 'leute', 'Dealer begleiten', begleitet && this.figur(begleitet.fuehrer)?.name),
      feld('ort', 'karte', 'Viertel bewachen', this.truppOrt(m.ort)),
      f.art === 'kaempfer' && feld('etwas', 'ziel', 'Etwas anderes', null, () => this.planen({ figur: f.id, handlung: 'beschuetzen' })),
      f.art === 'kaempfer' && feld('angriff', 'angreifen', 'Angreifen', null, () => this.planen({ figur: f.id, handlung: 'angreifen' })),
      feld('waffen', 'pistole', 'Waffen', m.waffen ? `${m.waffen} von ${m.n}` : 'Keine'),
    ] : [
      feld('ort', verkauf ? 'verkaufen' : 'baum', verkauf ? 'Wo dealen' : 'Wo arbeiten', this.truppOrt(m.ort)),
      verkauf && feld('quelle', 'ware', 'Ware holen', quelle ? this.ortName(quelle) : 'Fehlt'),
      verkauf && feld('kasse', 'einsammeln', 'Geld bringen', geldNach),
      verkauf && feld('preis', 'geld', 'Preis', null),
      verkauf && feld('mit', 'wache', 'Beschützer', this.trupps().some((x) => x.mit === m.id) ? 'Dabei' : 'Keine'),
      feld('mich', 'folgen', mitMir ? 'Zurück' : 'Zu mir', null, () => los(ruf), mitMir),
    ];
    const auswahl = (key, name, l, jetzt, wert) => h('label.feldzeile', { key }, h('span', null, name), h('select', { value: jetzt, onchange: (e) => los(l.find((x) => wert(x) === e.target.value)) }, !l.some((x) => wert(x) === jetzt) && h('option', { key: 'leer', value: jetzt }, 'Bitte wählen'), l.map((x) => h('option', { key: wert(x) || 'x', value: wert(x) }, text(x.text.replace(/^Ware holen: /, ''), 50)))));
    const orte = m.art === 'feld' ? Object.keys(KARTEN).filter((k) => ['plantage', 'hochland'].includes(k)).map((id) => ({ id, name: KARTEN[id].name })) : this.gebiete().map((v) => ({ id: v.id, name: `${v.name} (${this.besitzerKlasse(this.imp.gebiete.get(v.id)?.besitzer) === 'frei' ? 'frei' : this.besitzerKlasse(this.imp.gebiete.get(v.id)?.besitzer) === 'ich' ? 'deins' : this.besitzerName(this.imp.gebiete.get(v.id)?.besitzer)})` })).sort((x, y) => x.name.localeCompare(y.name, 'de'));
    const hin = (ort) => this.tun('mannschaftVerlegen', { mannschaft: m.id, ort });
    const teile = {
      ort: () => [h('label.feldzeile', { key: 'ort' }, h('span', null, 'Welches Viertel?'), h('select', { value: m.ort, onchange: (e) => hin(e.target.value) }, orte.map((o) => h('option', { key: o.id, value: o.id }, text(o.name, 50))))),
        wache && (a.typ !== 'fuehren' || m.mit) && this.knopf('karte', `Hierher schicken: ${this.truppOrt(m.ort)}`, () => hin(m.ort), { klasse: 'breit' }),
        m.art !== 'feld' && this.knopf('karte', 'Auf der Karte wählen', () => this.punktWaehlen('Wohin soll die Mannschaft? Tippe auf ein Viertel.', (ziel) => { if (ziel.viertel && hin(ziel.viertel).ok !== false) this.zurueckMitAntwort(); }, ['viertel']), { klasse: 'breit' })],
      quelle: () => auswahl('quelle', 'Woher holen sie Ware?', von('mannschaftQuelle'), quelle ?? '', (x) => x.daten.ort),
      kasse: () => [auswahl('kasse', 'Wohin bringen sie das Geld?', von('mannschaftKasse'), m.kasse, (x) => x.daten.ort), von('mannschaftKasse').length < 2 && h('p.leise', { key: 'kl' }, 'Geld kann auch in einem Lager, einem Laden, einem Hotel oder einer Halle am Steg liegen. Du hast noch nichts davon.')],
      preis: () => this.preisTeil(m.ort, true),
      mit: () => this.begleitTeil(m, f),
      waffen: () => this.truppWaffen(m, von('mannschaftWaffe')),
    };
    return h('section.truppmenue', { key: 'menue' }, h('h3', null, 'Was sollen sie tun?'), h('div.handlungen', { key: 'h' }, knoepfe.filter(Boolean)), b.teil && teile[b.teil] && h('div.aufgeklappt', { key: `t-${b.teil}` }, teile[b.teil]()));
  }

  nameAnsicht(b) {
    const f = this.figur(b.figur);
    if (!f || !this.moeglich(f.id).some((a) => a.befehl === 'umbenennen')) return { titel: 'Nicht mehr da', zeichen: 'leute', inhalt: h('p', null, 'Die Person arbeitet nicht mehr für dich.') };
    const mitglied = !this.eigene(f), lang = mitglied ? 16 : 24; // Leute einer Mannschaft haben einen kurzen Namen und keinen Vermerk
    b.name ??= text(f.name, 24); b.vermerk ??= text(f.vermerk ?? '', 30);
    const feld = (n, titel, max, platz) => h('label.feldzeile', { key: n }, h('span', null, titel), h('input', { type: 'text', maxlength: String(max), placeholder: platz, value: b[n], oninput: (e) => { b[n] = e.target.value; } }));
    const los = () => { if (this.tun('umbenennen', { figur: f.id, name: text(b.name.trim(), lang), ...(!mitglied && { vermerk: text(b.vermerk.trim(), 30) }) }).ok !== false) this.zurueckMitAntwort(); };
    return { titel: mitglied ? 'Umbenennen' : 'Name und Vermerk', zeichen: 'leute', klasse: 'niedrig', inhalt: [feld('name', 'Name', lang, ''), !mitglied && feld('vermerk', 'Vermerk', 30, 'Zum Beispiel: beliefert den Hafen')], fuss: [this.knopf('ok', 'Speichern', los, { klasse: 'haupt' })] };
  }

  gruendenAnsicht(b) {
    const f = this.figur(b.figur), feld = b.trupp === 'feld';
    if (!this.eigene(f)) return { titel: 'Nicht mehr da', zeichen: 'runde', inhalt: h('p', null, 'Die Person arbeitet nicht mehr für dich.') };
    const orte = feld ? Object.keys(KARTEN).filter((k) => ['plantage', 'hochland'].includes(k)) : KARTEN.stadt.viertel.filter((v) => v.id !== 'umland').map((v) => v.id);
    if (!orte.includes(b.ort)) b.ort = orte[0];
    const daten = { figur: f.id, art: b.trupp, ort: b.ort }, r = this.imp.bewohner?.befehl?.('mannschaftGruenden', daten, true) ?? { ok: false, text: 'Das geht gerade nicht.' };
    return { titel: 'Mannschaft gründen', zeichen: 'runde', inhalt: [
      this.personKopf(f, h('small', { key: 'u' }, `Führt bis zu ${GROESSE} Leute. Eine Person ist gleich dabei.`)),
      h('h3', { key: 'h1' }, 'Was sollen sie tun?'), this.wahl('Aufgabe', { verkauf: 'Verkaufen', wache: 'Beschützen', feld: 'Feldarbeit' }, b.trupp, (w) => { b.trupp = w; }),
      h('p.leise', { key: 'wh' }, { verkauf: 'Dealer tragen keine Waffen. Beschützer können sie begleiten.', wache: 'Beschützern kannst du Waffen geben. Sie bewachen ein Viertel oder begleiten deine Dealer.', feld: 'Sie arbeiten auf deinen Feldern und tragen keine Waffen.' }[b.trupp]),
      h('h3', { key: 'h2' }, 'Wo?'), h('div.ortswahl', { key: 'orte', role: 'group', 'aria-label': 'Wo?' }, orte.map((id) => h('button.knopf', { key: id, type: 'button', 'aria-pressed': String(id === b.ort), onclick: () => { b.ort = id; this.malen(); } }, this.truppOrt(id)))),
      h('p.kassenzettel', { key: 'k' }, h('span', null, `Lohn je Person ${dollar(TRUPPS[b.trupp].lohn)} am Tag`), h('b', null, r.preis > 0 && `${dollar(r.preis)} in bar`)),
    ], fuss: this.absenden('Gründen', r, () => { if (this.tun('mannschaftGruenden', daten).ok !== false) this.zurueckMitAntwort(); }) };
  }

  /** Letzter Knopf eines Blattes. Geht es nicht, steht der Grund darüber. */
  absenden(name, r, los) {
    return [!r.ok && h('p.leise', { key: 'g' }, r.text), h('button.knopf.haupt.breit', { key: 'los', type: 'button', 'aria-disabled': r.ok ? null : 'true', onclick: () => { if (r.ok) los(); else { this.antworten(r.text); this.malen(); } } }, ic('ok'), h('span', null, name))];
  }

  // ----- Häuser -----

  hausAnsicht(id, alle) {
    const t = this.haus(id), x = this.imp.haeuser?.get?.(id) ?? {}, mein = this.meinHaus(id), [, spruch] = this.hausArt(t), k = this.imp.konto;
    const gegend = { 1: 'arme Gegend', 2: 'normale Gegend', 3: 'reiche Gegend' }[this.viertel(t.viertel)?.wohlstand], hin = this.abstand(t) > 140 && this.knopf('folgen', 'Hingehen', () => this.hingehen(id), { klasse: 'breit' });
    const kauf = alle.filter((a) => a.befehl === 'hausKaufen'), erst = kauf.find((a) => !a.gesperrt && (a.zahlart === 'bank' ? k.bank : k.geld) >= (a.preis || 0)) ?? kauf[0], preis = x.preis ?? t.preis ?? erst?.preis;
    const wo = h('p.kassenzettel', { key: 'wo' }, h('span', null, `${this.viertelName(t.viertel)}${gegend ? `, ${gegend}` : ''}`), preis > 0 && h('b', null, `${mein ? 'Wert ' : ''}${dollar(preis)}`)), bietet = text(x.satz ?? t.satz, 200) || spruch;
    if (!mein) {
      const fremd = x.besitzer != null;
      return { titel: this.hausName(t), zeichen: 'wohnhaus', inhalt: [h('p.satz', { key: 's' }, bietet), wo,
        fremd ? h('p.leise', { key: 'f' }, this.sichtbarerBesitzer(x.besitzer, t.viertel) ? `Das Haus gehört ${this.besitzerName(x.besitzer)}.` : 'Das Haus ist nicht mehr zu haben.') : !kauf.length && h('p.leise', { key: 'f' }, 'Zu verkaufen. Geh hin, um es zu kaufen.'),
        this.sache({ id, liste: [...(erst ? [erst] : []), ...alle.filter((a) => a !== erst).map((a) => ({ ...a, mehr: true }))] }), hin] };
    }
    const zug = alle.filter((a) => a.befehl === 'umziehen'), nutzen = alle.filter((a) => a.befehl === 'hausNutzen'), rest = alle.filter((a) => !zug.includes(a) && !nutzen.includes(a));
    const wahl = Object.fromEntries([...(x.nutzung ? [[x.nutzung, eigen(NUTZUNGEN, x.nutzung) ?? text(x.nutzung, 24)]] : []), ...nutzen.map((a) => [a.daten.nutzung, eigen(NUTZUNGEN, a.daten.nutzung) ?? text(a.text, 30)])]);
    return { titel: this.hausName(t), zeichen: 'wohnhaus', inhalt: [this.innenTeil(id), h('p.satz', { key: 's' }, x.zuhause ? 'Hier wohnst du mit deiner Familie.' : bietet), wo,
      (x.ware > 0 || x.geld > 0) && h('p.bestand', { key: 'v' }, h('span', null, ic('bar'), dollar(x.geld)), h('span', null, ic('ware'), `${gewicht(x.ware)}`)),
      !x.zuhause && Object.keys(wahl).length > 0 && [h('h3', { key: 'nh' }, 'Was soll hier sein?'), h('div.ortswahl', { key: 'nutzung', role: 'group', 'aria-label': 'Was soll hier sein?' }, Object.entries(wahl).map(([w, name]) => h('button.knopf', { key: w, type: 'button', 'aria-pressed': String(w === x.nutzung), onclick: () => {
        const a = nutzen.find((y) => y.daten.nutzung === w);
        if (a?.gesperrt) { this.antworten(text(a.gesperrt, 200)); this.malen(); } else if (a && w !== x.nutzung) this.tun('hausNutzen', a.daten);
      } }, name)))],
      !x.zuhause && zug.length > 0 && this.knopf('laster', 'Hierher umziehen', () => this.oeffnen({ art: 'umzug', haus: id }), { klasse: 'haupt breit' }),
      this.sache({ id, liste: rest }), hin] };
  }

  /** Was passiert mit dem, was zu Hause liegt? Ein Tipp genügt. */
  umzugAnsicht(b) {
    const t = this.haus(b.haus), k = this.imp.konto, alle = t ? this.moeglich(b.haus).filter((a) => a.befehl === 'umziehen') : [];
    if (!alle.length || !this.meinHaus(b.haus)) return { titel: 'Umziehen', zeichen: 'laster', inhalt: h('p', null, 'Dorthin kannst du gerade nicht umziehen.') };
    const texte = { selbst: ['auto', 'Selbst fahren', 'Alles in dein Auto. Hält dich jemand an, liegt es im Kofferraum.'], leute: ['leute', 'Leute fahren lassen', 'Du musst nichts tragen, aber unterwegs sind sie allein damit.'], bleibt: ['versteck', 'Alles dort lassen', 'Es bleibt am alten Ort, bis du es holst.'] };
    const mit = alle.filter((a) => a.daten.mitnahme), leer = !(k.lagerWare >= 1 || k.lagerGeld >= 1);
    const wege = leer ? [{ ...alle[0], daten: { ...alle[0].daten, mitnahme: 'bleibt' } }] : mit.length ? mit : Object.keys(texte).filter((m) => m !== 'leute' || this.leute().length).map((mitnahme) => ({ ...alle[0], daten: { ...alle[0].daten, mitnahme } }));
    return { titel: 'Umziehen', zeichen: 'laster', inhalt: [
      h('p.satz', { key: 's' }, `Dein neues Zuhause: ${this.hausName(t)}.`),
      leer ? h('p', { key: 'l' }, 'Zu Hause liegt nichts, was mit muss.') : [h('p.bestand', { key: 'v' }, h('span', null, ic('bar'), dollar(k.lagerGeld)), h('span', null, ic('ware'), `${gewicht(k.lagerWare)}`)), h('h3', { key: 'h' }, 'Was passiert damit?')],
      h('div.wahlen.umzug', { key: 'w' }, wege.map((a) => {
        const [z, name, folge] = leer ? ['ok', 'Umziehen', 'Die Familie packt gleich mit an.'] : eigen(texte, a.daten.mitnahme) ?? ['laster', text(a.text, 60), ''], zu = typeof a.gesperrt === 'string' ? text(a.gesperrt, 160) : null;
        return h('button.wahl', { key: a.daten.mitnahme, type: 'button', 'aria-disabled': zu ? 'true' : null, onclick: () => { if (zu) { this.antworten(zu); return this.malen(); } if (this.tun('umziehen', a.daten).ok !== false) this.zurueckMitAntwort(); } }, ic(z), h('span', null, h('b', null, name), h('small', null, zu ?? folge)));
      })),
      h('p.leise', { key: 'p' }, 'Wer deine alte Adresse kennt, steht danach vor der falschen Tür.'),
    ] };
  }

  // ----- Wirte -----

  /** Lokale, die man beliefert, und der eigene Klub. */
  kundschaft() { return [...(this.imp.bewohner?.wirte?.lokale?.values() ?? [])].filter((l) => l.wer === 'ich' || this.eigenesLokal(l.id)); }

  kundschaftListe() {
    const l = this.kundschaft();
    return l.length > 0 && [h('h3', { key: 'wh' }, 'Lokale, die du belieferst'), h('div.liste', { key: 'wl' }, l.map(({ id, art, gebot, gefehlt }) => {
      const z = this.imp.bewohner.zustand(id), voll = text(z.satz, 200).split('. ')[0];
      return h('button.zeile', { key: id, type: 'button', onclick: () => this.oeffnen({ art: 'ort', id }) }, h('span.ortzeichen', null, ic(eigen(ORTE, art)?.[0] ?? 'besteck')),
        h('span.text', null, h('b', null, this.ortName(id)), h('small', null, `${voll}, ${z.bestand < 1 ? 'keine Ware mehr da' : `noch ${gewicht(z.bestand)}`}`), (gebot > 0 || gefehlt > 0) && h('small.warn', { key: 'w' }, gebot > 0 ? 'Jemand anderes bietet mit' : 'Verärgert, Ware hat gefehlt')),
        z.offen > 0 && h('span.plakette.gut', { key: 'p', title: 'Liegt für dich bereit' }, ic('bar'), dollar(z.offen)));
    }))];
  }

  eigenesLokal(id) { return id === 'klub' && this.imp.klub?.stufe > 0; }

  /** Wer das Lokal führt, wie voll es ist und wie die Person zu dir steht. */
  wirtTeil(id) {
    const w = this.imp.bewohner, l = w?.wirte?.lokale?.get(id), z = l && w.zustand(id);
    if (!z) return null;
    const meins = this.eigenesLokal(id), v = l.vertrag, mehrere = [...w.wirte.lokale.values()].filter((x) => x.art === l.art).length > 1;
    const haltung = l.gefehlt > 0 ? 'ist verärgert, weil Ware gefehlt hat' : l.bez < 25 ? 'kennt dich kaum' : l.bez < 45 ? 'wartet ab, ob auf dich Verlass ist' : l.bez < 70 ? 'arbeitet gern mit dir' : 'vertraut dir';
    return h('div.wirt', { key: 'wirt' },
      h('div.person', { key: 'person' }, this.portrait({ ...l.wirt, art: 'passant' }), h('div', null, h('strong', null, l.wirt.name), h('small', null, meins ? 'Führt deinen Laden' : 'Führt das Lokal'), !meins && l.will && h('small.beziehung', null, `${l.wirt.name} ${haltung}.`))),
      h('p.satz', { key: 's' }, text(z.satz, 200)), l.will && z.publikum && h('p.leise', { key: 'pu' }, `Hierher kommen: ${z.publikum}.`), v && l.gebot > 0 && h('p.warnzeile', { key: 'g' }, ic('warnung'), 'Jemand anderes bietet mit. Bis morgen kannst du etwas dagegen tun.'),
      this.bedarf([['Gäste', klemmen(w.gaeste(id) / ((GAESTEPLAETZE[l.art] ?? 60) * (mehrere ? 0.65 : 1)), 0, 1)], ...(l.will ? [['Vorrat', klemmen(z.bestand / l.ort.platz, 0, 1)]] : [])]),
      l.will && h('p.kassenzettel', { key: 'v' }, h('span', null, v ? (v.holt ? 'Wird jeden Abend abgeholt' : 'Jeden Tag bis 18 Uhr bringen') : 'Keine feste Absprache'), v && h('b', null, `${gewicht(v.menge)} zu ${dollar(v.preis)}`)),
      l.will && this.knopf('reden', v ? 'Absprache ändern' : 'Ware anbieten', () => this.oeffnen({ art: 'absprache', ort: id }), { klasse: 'haupt breit' }));
  }

  abspracheAnsicht(b) {
    const w = this.imp.bewohner, l = w?.wirte?.lokale?.get(b.ort);
    if (!l) return { titel: 'Niemand da', zeichen: 'reden', inhalt: h('p', null, 'Hier ist gerade niemand zu sprechen.') };
    const { tag, platz } = l.ort, v = l.vertrag, meins = this.eigenesLokal(b.ort), mittel = klemmen(tag, 2, platz - 1), mengen = { klein: Math.max(1, Math.floor(mittel / 2)), mittel, gross: Math.min(platz, mittel * 2) };
    const hoch = Math.round(meins ? w.wirte.ladenpreis(l) : w.wirte.hoechstpreis(l));
    b.groesse ??= v ? Object.keys(mengen).reduce((x, y) => (Math.abs(mengen[y] - v.menge) < Math.abs(mengen[x] - v.menge) ? y : x)) : 'mittel';
    b.preis ??= v?.preis ?? hoch; b.taeglich ??= true;
    const daten = { ort: b.ort, menge: mengen[b.groesse], preis: meins ? hoch : b.preis, taeglich: b.taeglich }, r = w.befehl('beliefern', daten, true) ?? { ok: false, text: 'Das geht gerade nicht.' };
    return { titel: `Absprache mit ${l.wirt.name}`, zeichen: 'reden', inhalt: [
      h('h3', { key: 'h1' }, b.taeglich ? 'Wie viel am Tag?' : 'Wie viel?'), this.wahl('Menge', Object.fromEntries(Object.entries(mengen).map(([g, n]) => [g, gewicht(n)])), b.groesse, (x) => { b.groesse = x; }),
      meins ? h('p.kassenzettel', { key: 'p' }, h('span', null, 'Dein Laden, dein Preis je 100 g'), h('b', null, dollar(hoch))) : [this.zaehler('Preis je 100 g', b.preis, { min: 1, max: 500, einheit: '$' }, (x) => { b.preis = x; }),
        h('p.leise', { key: 'pl' }, `Mehr als etwa ${dollar(hoch)} zahlt ${l.wirt.name} gerade nicht. Billiger macht dich schwerer zu ersetzen.`)],
      this.haken('Jeden Tag liefern', b.taeglich, (x) => { b.taeglich = x; }),
      h('p.leise', { key: 'e' }, b.taeglich ? 'Bringen musst du oder jemand von dir, jeden Tag bis 18 Uhr. Nur der erste Wirt holt kleine Mengen selbst bei dir zu Hause ab.' : `Einmal, aus deiner Tasche. Du hast ${gewicht(this.imp.konto.ware)} dabei${r.ok && r.menge < daten.menge ? `, hier bleiben ${gewicht(r.menge)}` : ''}. Bezahlt wird, wenn die Gäste gekauft haben.`),
    ], fuss: this.absenden(b.taeglich ? 'Abmachen' : 'Dalassen', r, () => { if (this.tun('beliefern', daten).ok !== false) this.zurueckMitAntwort(); }) };
  }

  /** Kleine Reihe „Jemanden schicken“ für alles, was moeglich() nicht schon anbietet. */
  schickReihe(ziel, schon, handlungen) {
    const l = handlungen.filter((x) => !schon.some((a) => a.schickbar && a.handlung === x));
    if (!this.leute().length || !l.length) return null;
    return h('div', { key: 'schicken' }, h('h3', null, 'Jemanden schicken'), h('div.handlungen.klein', null, l.map((x) => h('button.handlung', { key: x, type: 'button', onclick: () => this.oeffnen({ art: 'wer', handlung: x, ziel }) }, ic(HANDLUNGEN[x].zeichen), h('span', null, HANDLUNGEN[x].name)))));
  }

  /** Selbst machen oder jemanden schicken. */
  werAnsicht(b) {
    const s = b.a ? this.alsSchritt(b.a, b.id) : { handlung: b.handlung, ziel: b.ziel, ...(b.was && { was: b.was }) };
    const { handlung, ziel, ...mehr } = s;
    const leute = this.leute().filter((f) => f.id !== ziel.figur).sort((x, y) => this.eignung(y, handlung) - this.eignung(x, handlung));
    b.reihe ??= leute.map((f) => f.id);
    const grund = b.a && typeof b.a.gesperrt === 'string' ? b.a.gesperrt : null;
    return { titel: b.a ? text(b.a.text, 60) : `${HANDLUNGEN[handlung].name}: ${this.zielText(ziel)}`, zeichen: HANDLUNGEN[handlung].zeichen, inhalt: [
      b.a && this.tat({ ...b.a, schickbar: false, handlung: null, zeichen: 'folgen', text: 'Selbst machen' }, b.id, true),
      h('h3', { key: 'h', title: grund }, b.a ? 'Oder jemanden schicken' : 'Wen schickst du?'),
      h('div.liste', { key: 'l' }, b.reihe.map((id) => this.figur(id)).filter(Boolean).map((f, i) => this.personZeile(f, () => this.planen({ figur: f.id, handlung, ziel, ...mehr }), i === 0 && this.frei(f) && !(handlung === 'verkaufen' && f.ware < 1) ? 'Passt am besten' : null))),
    ] };
  }

  /** Wie es jemandem geht oder was er tut, in einem Wort. */
  wort(f) {
    const p = this.problem(f)?.[0] ?? 0, a = f.auftrag;
    if (p >= 70) return { 100: 'Angegriffen', 95: 'Verletzt', 80: 'Unzufrieden', 70: 'Angeschlagen' }[p];
    if (this.istBote(f)) return 'Unterwegs';
    if (f.pause) return 'Zurückgezogen';
    if (f.vorarbeiter) { const n = this.imp.managerBericht?.(f.id)?.leute.length; return n ? `Führt ${n === 1 ? 'eine Person' : `${n} Leute`}` : 'Führt noch niemanden'; }
    if (p === 45) return 'Ausverkauft';
    if (this.frei(f)) return a?.typ === 'folgen' ? 'Begleitet' : 'Frei';
    return eigen(TUT, a.typ === 'liste' ? a.schritte?.[a.i ?? 0]?.handlung : a.typ) ?? 'Unterwegs';
  }

  bestand(f) { return (f.geld >= 1 || f.ware >= 1) && h('span.traegt', { key: 't' }, f.geld >= 1 && h('span', { key: 'g' }, ic('bar'), dollar(f.geld)), f.ware >= 1 && h('span', { key: 'w' }, ic('ware'), gewicht(f.ware))); }

  /** Auf wen oder was jemand aufpasst, sonst null. */
  schutz(f) {
    const b = f.beschuetzt, a = f.auftrag, v = b?.viertel ?? (a?.typ === 'streife' ? a.viertel : null), wer = typeof b === 'string' ? b : a?.typ === 'bewachen' ? a.figur : null;
    if (v) return `Streife: ${this.viertelName(v)}`;
    if (!wer) return null;
    return wer === 'ich' || wer === this.imp.ich.id ? 'Passt auf dich auf' : this.figur(wer) ? `Passt auf ${text(this.figur(wer).name, 20)} auf` : null;
  }
  fuehrt(f) { return f.rolle === 'fuehrer' || this.trupps().some((m) => m.fuehrer === f.id); }

  personZeile(f, onclick, zusatz) {
    const p = this.problem(f)?.[0] ?? 0, still = this.istBote(f), eigen = this.eigene(f), trupp = eigen && this.trupps().find((m) => m.fuehrer === f.id);
    const tut = !eigen ? ROLLEN[f.art] : p >= 70 || p === 45 ? this.wort(f) : trupp ? `${n0(trupp.n)} ${trupp.n === 1 ? 'Person' : 'Leute'}, ${this.truppOrt(trupp.ort)}` : (f.art === 'kaempfer' && this.schutz(f)) || this.wort(f);
    return h('button.zeile', { key: f.id, type: 'button', onclick }, this.portrait(f, 'klein'),
      h('span.text', null, h('b', null, this.gruppenpunkt(f), text(f.name, 24)), f.vermerk && h('small.vermerk', { key: 'v' }, text(f.vermerk, 30)), h('small', { klasse: p >= 70 || p === 45 ? 'warn' : '' }, tut)),
      zusatz ? h('span.plakette.gut', { key: 'x' }, zusatz) : eigen && !still && this.bestand(f));
  }

  /** Ziel antippen: in der Welt, in der Liste oder auf der Karte. */
  zielAnsicht(b) {
    const { figur } = b.plan, l = this.ziele(figur, b.handlung), zurueck = (z) => { this.zurueck(); if (this.blatt === b) b.fertig(z); };
    // Erst wo die Person zuletzt war, dann wenige Vorschläge. Alles andere zeigt die Karte.
    b.zuletzt ??= this.zuletzt(figur).flatMap((x) => x.schritte).filter((s) => s.handlung === b.handlung).filter((s, i, da) => da.findIndex((y) => JSON.stringify(y.ziel) === JSON.stringify(s.ziel)) === i).slice(0, 3).map((s, i) => ({ key: `z${i}`, ziel: s.ziel, schritt: s }));
    const war = new Set(b.zuletzt.map((z) => JSON.stringify(z.ziel)));
    b.reihe ??= l.filter((z) => !war.has(JSON.stringify(z.ziel))).slice(0, 3).map((z) => z.key);
    const reihe = b.reihe.map((id) => l.find((z) => z.key === id)).filter(Boolean), alle = b.handlung === 'bezahlen' ? l.filter((z) => z.vorschlag || z.schritt?.zweck === 'informant') : [];
    const zeile = (z) => this.zielZeile({ ...z, vorschlag: false }, () => { const { handlung: _, ziel, ...mehr } = z.schritt ?? {}; b.fertig(z.ziel, mehr); });
    return { titel: b.frage, zeichen: HANDLUNGEN[b.handlung].zeichen, inhalt: [
      this.zielKnoepfe(() => this.punktWaehlen(b.frage, zurueck, b.arten), b.arten.includes('figur') && b.handlung !== 'angreifen' && (() => this.oeffnen({ art: 'personen', figur, frage: b.frage, dich: b.handlung === 'beschuetzen', fertig: zurueck }))),
      alle.length > 1 && h('button.zeile.alle', { key: 'alle', type: 'button', onclick: () => { b.plan.schritte.push(...alle.slice(0, -1).map((z) => this.vorbelegen('bezahlen', z.ziel, z.schritt ?? {}))); b.fertig(alle.at(-1).ziel, alle.at(-1).schritt); } }, ic('geld'), h('span.text', null, h('b', null, 'Alle, die Geld bekommen'), h('small', null, `${alle.length} Leute nacheinander`))),
      b.zuletzt.length > 0 && [h('h3', { key: 'hz' }, 'Zuletzt'), h('div.zielliste', { key: 'z' }, b.zuletzt.map(zeile))],
      reihe.length > 0 && [h('h3', { key: 'hv' }, 'Vorschläge'), h('div.zielliste', { key: 'l' }, reihe.map(zeile))],
    ] };
  }

  zielbild(ziel, zeichen) {
    const f = ziel.figur && this.figur(ziel.figur);
    return f ? this.portrait(f, 'klein') : h('span.ortzeichen', { key: 'o' }, ic(zeichen ?? (ziel.viertel ? 'karte' : ORTE[ziel.ort]?.[0] ?? 'lager')));
  }

  zielZeile(z, onclick) {
    const f = z.ziel.figur && this.figur(z.ziel.figur), v = z.ziel.viertel;
    const hitze = v && this.weiss('hitze', v);
    const unten = z.unten ?? (v ? [this.besitzerZeile(v), hitze ? `Polizei: ${this.hitzeWort(hitze.wert)} (${this.alter(hitze.zeit)})` : 'Polizei: nicht bekannt'].join('. ') : f ? (f === this.imp.ich ? 'Leibwache' : this.eigene(f) ? this.wort(f) : eigen(ROLLEN, f.art)) : null);
    return h('button.zeile', { key: z.key, type: 'button', onclick }, this.zielbild(z.ziel),
      h('span.text', null, h('b', null, f === this.imp.ich ? 'Mich' : text(z.text ?? this.zielText(z.ziel), 40)), unten && h('small', null, unten)), z.vorschlag && h('span.plakette.gut', { key: 'v' }, 'Vorschlag'));
  }

  besitzerZeile(v) {
    const g = this.imp.gebiete.get(v)?.besitzer;
    return g === 'ich' ? 'Gehört dir' : g == null ? 'Gehört niemandem' : `Gehört: ${this.besitzerName(g)}`;
  }

  /** Letzter Schritt: Menge prüfen, dann Los. */
  losAnsicht(b) {
    const { plan } = b, f = this.figur(plan.figur);
    if (!f || !plan.schritte.length) return { titel: 'Kein Auftrag', zeichen: 'auftrag', inhalt: h('p', null, 'Hier fehlt ein Ziel.') };
    const l = plan.schritte, mehrere = l.length > 1;
    plan.stelle = klemmen(plan.stelle, -1, l.length - 1);
    const schieben = (i, n) => { [l[i], l[i + n]] = [l[i + n], l[i]]; plan.stelle = i + n; this.malen(); };
    const oft = !plan.wiederholen ? 'einmal' : plan.alle > 0 ? 'alle' : 'immer', ohneText = l.findIndex((s) => s.was === 'botschaft' && !s.text?.trim());
    return { titel: plan.anhaengen ? `Danach für ${text(f.name, 18)}` : `Auftrag für ${text(f.name, 18)}`, zeichen: 'auftrag', inhalt: [
      h('ol.kette', { key: 'kette', klasse: plan.wiederholen ? 'kreis' : '' }, l.map((s, i) => { const offen = i === plan.stelle; return h('li', { key: i, klasse: offen ? 'dran' : '' },
        h('div.schritt', null, h('button.satz', { type: 'button', 'aria-expanded': String(offen), onclick: () => { plan.stelle = offen && mehrere ? -1 : i; this.malen(); } }, h('span.ortzeichen', null, ic(SCHRITTE[s.handlung].zeichen)), h('span', null, gross(this.schrittText(s)))),
          mehrere && h('button.rund', { key: 'weg', type: 'button', 'aria-label': 'Schritt entfernen', onclick: () => { l.splice(i, 1); plan.stelle = -1; this.malen(); } }, ic('zu'))),
        offen && h('div.einzelheiten', { key: 'e' }, this.schrittTeil(plan, s, f),
          mehrere && h('div.reihe', { key: 'r' }, this.knopf('hoch', 'Früher', () => schieben(i, -1), { disabled: i === 0 }), this.knopf('runter', 'Später', () => schieben(i, 1), { disabled: i === l.length - 1 })))); }),
        l.length < 12 && h('li.dazu', { key: 'dazu' }, h('button.satz', { type: 'button', onclick: () => this.oeffnen({ art: 'handlung', plan }) }, h('span.ortzeichen', null, ic('plus')), h('span', null, 'Und dann?'))),
        l.length < 12 && h('li.dazu', { key: 'karte' }, h('button.satz', { type: 'button', onclick: () => this.wegBauen(plan) }, h('span.ortzeichen', null, ic('karte')), h('span', null, 'Auf der Karte antippen'))),
        !plan.anhaengen && h('li.ende', { key: 'ende' }, h('span.ortzeichen', null, ic(plan.wiederholen ? 'runde' : 'versteck')), h('span', null, plan.wiederholen ? (plan.alle > 0 ? `Alle ${stunden(plan.alle)} von vorn` : 'Gleich wieder von vorn') : gross(DANACH[plan.danach])))),
      !plan.anhaengen && this.wahl('Wie oft', { einmal: 'Einmal', immer: 'Immer wieder', ...(this.mitWarten() && { alle: 'Alle … Stunden' }) }, oft, (w) => { plan.wiederholen = w !== 'einmal'; plan.alle = w === 'alle' ? plan.alle || 6 : 0; }),
      oft === 'alle' && this.schieber('Neuer Start alle', plan.alle, { stufen: ABSTAENDE, einheit: 'h' }, (w) => { plan.alle = w; }),
      !plan.anhaengen && h('details', { key: 'mehr' }, h('summary', null, 'Mehr'), !plan.wiederholen && [h('p.leise', { key: 'd' }, 'Danach'), this.wahl('Danach', DANACH, plan.danach, (w) => { plan.danach = w; })], h('p.leise', { key: 'u' }, 'Unterwegs'), this.wahl('Unterwegs', MITTEL, plan.mittel, (w) => { plan.mittel = w; }), this.haken(this.heim('Fehlendes von zu Hause holen', 'Fehlendes aus dem Unterschlupf holen'), plan.ausKasse, (w) => { plan.ausKasse = w; }), this.haken('Jedes Mal einen anderen Weg nehmen', !!plan.verteilt, (w) => { plan.verteilt = w; })),
      this.kostenTeil(plan, f),
    ], fuss: [this.knopf(plan.anhaengen ? 'plus' : 'weiter', plan.anhaengen ? 'Anhängen' : 'Losschicken', () => { if (ohneText >= 0) { plan.stelle = ohneText; this.antworten('Schreib zuerst, was ausgerichtet werden soll.'); return this.malen(); } this.losschicken(plan); }, { klasse: 'haupt' })] };
  }

  /** Was sich an einem Schritt einstellen lässt. */
  schrittTeil(plan, s, f) {
    const H = SCHRITTE[s.handlung], k = this.imp.konto, setzen = (n) => (w) => { s[n] = w; };
    if (s.handlung === 'warten') {
      const dealer = this.leute().filter((x) => x.art === 'dealer' && x.id !== f.id), vorher = plan.schritte.slice(0, plan.stelle).findLast((x) => dealer.some((d) => d.id === x.ziel?.figur))?.ziel.figur;
      const art = (w) => { if (w === 'verkauft') Object.assign(s, { bis: 'verkauft', ziel: { figur: vorher ?? dealer[0].id }, stunden: 24 }); else { delete s.bis; delete s.ziel; s.stunden = 2; } };
      return [dealer.length > 0 && this.wahl('Wie lange', { zeit: 'Feste Zeit', verkauft: 'Bis alles verkauft ist' }, s.bis ?? 'zeit', art),
        s.bis && h('label.feldzeile', { key: 'wer' }, h('span', null, 'Bei wem'), h('select', { value: s.ziel.figur, onchange: (e) => { s.ziel = { figur: e.target.value }; this.malen(); } }, dealer.map((d) => h('option', { key: d.id, value: d.id }, text(d.name, 24))))),
        this.schieber(s.bis ? 'Höchstens' : 'Dauer', s.stunden, { stufen: WARTEZEITEN, einheit: 'h' }, setzen('stunden'))];
    }
    const kasse = f.geld + (plan.ausKasse ? k.lagerGeld : 0);
    const was = H.was && Object.fromEntries(Object.entries(H.was).filter(([w]) => !['messer', 'pistole', 'mp'].includes(w) || s.ziel.figur || s.ziel.ort === 'waffen').filter(([w]) => s.handlung !== 'kaufen' || (s.ziel.ort === 'waffen') === (w !== 'ware')));
    const anders = (w) => { s.was = w; const neu = this.vorbelegen(s.handlung, s.ziel, { was: w }); for (const x of ['menge', 'betrag', 'thema', 'text', 'als', 'alles']) delete s[x]; Object.assign(s, neu); };
    return [
      was && Object.keys(was).length > 1 && !(s.handlung === 'holen' && this.kontoFrei(s.ziel.ort) != null) && this.wahl('Was', was, s.was, anders),
      ['geld', 'ware'].includes(s.was) && this.mengenTeil(plan, s, f),
      (s.betrag != null) && this.schieber(s.was === 'drohen' ? 'Forderung' : s.handlung === 'bezahlen' ? eigen(ZWECKE, s.zweck) ?? 'Betrag' : 'Betrag', s.betrag, s.was === 'drohen' ? { stufen: FORDERUNGEN } : { min: 10, max: Math.max(s.betrag, 1000, kasse), einheit: '$' }, setzen('betrag')),
      s.was === 'fragen' && h('label.feldzeile', { key: 'thema' }, h('span', null, 'Frage'), h('select', { value: s.thema, onchange: (e) => { s.thema = e.target.value; this.malen(); } }, Object.entries(THEMEN).map(([id, t]) => h('option', { key: id, value: id }, t[1])))),
      s.was === 'botschaft' && h('label.feldzeile', { key: 'text' }, h('span', null, 'Nachricht'), h('textarea', { rows: '2', maxlength: '160', placeholder: 'Zum Beispiel: Heute Abend am Hafen?', value: s.text ?? '', oninput: (e) => { s.text = e.target.value; } })),
      s.handlung === 'verkaufen' && s.ziel.viertel && h('p.hinweis', { key: 'v' }, this.verkaufHinweis(s.ziel.viertel)),
    ];
  }

  /** Regler für einen Schritt. Bei mehreren Schritten kann die Ware unterwegs erst dazukommen, dann gilt nur die Traglast. */
  mengenTeil(plan, s, f) {
    const k = this.imp.konto, haus = plan.ausKasse, einzeln = plan.schritte.length === 1, geld = s.was === 'geld', z = this.figur(s.ziel.figur), daheim = s.ziel.ort === 'versteck', halle = this.halle(s.ziel.ort);
    const trag = [HOECHSTENS, 'Mehr als 2 kg trägt niemand auf einmal.'], einheit = geld ? '$' : 'g', setzen = (w) => { s.menge = w; };
    if (s.handlung === 'kaufen') {
      // Reicht das Geld nicht, sagt das der Kostenzettel. Der Regler zeigt trotzdem, was mehr kosten würde.
      const x = this.haendler(s), preis = x?.preis > 0 ? x.preis : 0, g = this.knapp([trag, [x && Number.isFinite(x.vorrat) ? x.vorrat : 1e9, 'Mehr hat der Verkäufer gerade nicht.']]);
      s.menge = klemmen(s.menge ?? 5, 1, Math.max(1, g.max));
      return g.max < 1 ? h('p.warnzeile', { key: 'leer' }, ic('warnung'), g.grund) : this.schieber('Menge', s.menge, { min: 1, ...g, einheit, stueckpreis: preis, etwa: true }, setzen);
    }
    const konto = s.handlung === 'holen' ? this.kontoFrei(s.ziel.ort) : null;
    if (konto != null) {
      if (konto < 1) return h('p.warnzeile', { key: 'leer' }, ic('warnung'), s.ziel.ort === 'bank' ? 'Auf dem Konto ist nichts zu holen.' : 'Heute gibt der Automat nichts mehr her.');
      s.menge = klemmen(s.menge ?? 500, 1, konto);
      return this.schieber('Geld', s.menge, { min: 1, max: konto, einheit, grund: s.ziel.ort === 'bank' ? 'Mehr ist nicht auf dem Konto.' : 'Mehr gibt der Automat heute nicht her.' }, setzen);
    }
    if (s.handlung === 'holen') {
      const da = halle ? (geld ? 0 : halle.ware) : daheim ? (geld ? k.lagerGeld : k.lagerWare) : z ? (geld ? z.geld : z.ware) : null, lager = !geld && (halle || daheim || s.ziel.platz), liegt = halle || daheim ? da : lager ? this.imp.logistik?.vorrat?.(s.ziel.platz) ?? 0 : 0;
      const max = Math.max(1, geld ? Math.max(da ?? 0, 1000) : lager ? Math.max(HOECHSTENS, Math.floor(liegt)) : HOECHSTENS), gaenge = lager && f.art !== 'dealer' ? Math.ceil((s.menge ?? liegt) / HOECHSTENS) : 0;
      return [this.haken('Alles, was da ist', s.menge == null, (an) => { if (an) delete s.menge; else { delete s.alles; s.menge = klemmen(da || 5, 1, max); } }),
        s.menge == null ? da != null && h('p.leise', { key: 'da' }, da >= 1 ? `Gerade ${geld ? dollar(da) : gewicht(da)}.` : 'Gerade nichts da.') : this.schieber(geld ? 'Geld' : 'Menge', s.menge, { min: 1, max, einheit, grund: geld ? null : lager ? 'Mehr liegt dort nicht.' : trag[1] }, setzen),
        gaenge > 1 && h('p.leise', { key: 'g' }, `Auf einmal gehen 2 kg. ${text(f.name, 24)} läuft ${gaenge} Mal hin und her.`)];
    }
    const da = geld ? f.geld + (haus ? k.lagerGeld : 0) : f.ware + (haus ? k.lagerWare : 0);
    const g = this.knapp([geld ? [1e9, ''] : trag, [einzeln ? da : geld ? Math.max(da, 1000) : 1e9, geld ? 'Mehr Geld ist nicht da.' : 'Mehr Ware ist nicht da.']]);
    if (g.max < 1) return h('p.warnzeile', { key: 'leer' }, ic('warnung'), geld ? 'Hier ist gerade kein Geld.' : 'Hier ist gerade keine Ware.');
    s.menge = klemmen(s.menge ?? g.max, 1, g.max);
    return this.schieber(geld ? 'Geld' : 'Menge', s.menge, { min: 1, ...g, einheit }, setzen);
  }

  /** Der zentrale Zwiespalt: Wo es gut läuft, wird es heiß. */
  verkaufHinweis(v) {
    const w = this.viertel(v)?.wohlstand, h1 = this.weiss('hitze', v);
    const n = this.leute().filter((f) => f.auftrag?.viertel === v || f.auftrag?.schritte?.some((s) => s.ziel?.viertel === v)).length;
    const wem = this.sichtbarerBesitzer(this.imp.gebiete.get(v)?.besitzer, v), warnung = !wem || wem === 'ich' ? '' : this.imp.istBande(wem) ? `Hier verkaufen ${this.besitzerName(wem)}. Sehen sie dich, greifen sie bald an. ` : `Das Viertel gehört ${this.besitzerName(wem)}. Deine Dealer sind dort als fremd zu erkennen und können angegriffen werden. `;
    return `${warnung}${w >= 3 ? 'Reiche Kundschaft, hohe Preise.' : w === 2 ? 'Ordentliche Kundschaft.' : 'Wenig Geld, viele Kunden.'} ${h1 ? `Die Polizei ist hier ${this.hitzeWort(h1.wert)}, gehört ${this.alter(h1.zeit)}.` : 'Wie die Polizei hier drauf ist, weißt du nicht.'}${n ? ` Hier ${n === 1 ? 'verkauft schon jemand' : `verkaufen schon ${n}`} für dich, das fällt schneller auf.` : ''}`;
  }

  handlungAnsicht(b) {
    return { titel: 'Und dann?', zeichen: 'plus', inhalt: h('div.handlungen', { key: 'h' }, Object.entries(this.mitWarten() ? SCHRITTE : HANDLUNGEN).map(([id, x]) => h('button.handlung', { key: id, type: 'button', onclick: () => this.schrittWaehlen(b.plan, id) }, ic(x.zeichen), h('span', null, x.name)))) };
  }

  // ----- Orte -----

  ortAnsicht(b) {
    const id = b.id === this.imp.heim?.tuer ? 'versteck' : b.id, { fahren } = this.imp, wirt = this.wirtTeil(id), alle = this.moeglich(id === 'versteck' && this.karteId() === 'stadt' ? this.imp.heim?.tuer ?? id : id).filter((a) => !wirt || a.befehl !== 'beliefern' || (a.schickbar && !a.daten.taeglich));
    const auto = id === 'auto' ? fahren?.auto : fahren?.autos?.get(id), buendel = fahren?.buendel?.get(id);
    if (this.halle(id)) return { titel: this.ortName(id), zeichen: 'lager', inhalt: [this.hallenTeil(this.halle(id)), this.abholTeil(id)] };
    if (this.feld(id)) return this.feldAnsicht(id, alle);
    if (this.haus(id)) return this.hausAnsicht(id, alle);
    if (auto) return { titel: eigen(FAHRZEUGE, auto.art) ?? 'Auto', zeichen: 'auto', inhalt: this.sache({ id, liste: alle, satz: this.autoSatz(auto) }) };
    if (buendel) return { titel: 'Etwas unter einer Plane', zeichen: 'plane', inhalt: [h('p', { key: 'p' }, 'Hier sollte es niemand finden. Draußen im Umland fragt keiner.'), this.taten(alle, id)] };
    const o = this.ortPunkt(id) ?? Object.values(KARTEN).map((k) => k.orte[id]).find(Boolean), [zeichen, spruch] = id === 'versteck' && this.imp.ich.karte !== 'stadt' ? ['versteck', 'Ein Dach und eine Tür, die schließt. Mehr brauchst du hier nicht.'] : ORTE[id] ?? ORTE[ortsart(id)] ?? ['ziel', ''];
    const schicken = this.schickReihe({ ort: id }, alle, id === 'versteck' ? ['bringen', 'holen', 'beschuetzen'] : id === 'bank' || ortsart(id) === 'automat' ? ['holen'] : id === 'kontakt' || id === 'waffen' ? ['kaufen'] : Object.hasOwn(SENDER, id) ? ['bezahlen'] : []);
    const konto = id === 'bank' || ortsart(id) === 'automat';
    const extra = ortsart(id) === 'polizei' ? this.wacheHinweis() : id === 'versteck' ? this.lagerTafel() : null;
    return { titel: id === 'versteck' ? this.ortName(id) : o?.name ?? 'Ort', zeichen, inhalt: [
      this.innenTeil(id), !alle.length && !wirt && h('p.spruch', { key: 's' }, spruch), extra,
      Object.hasOwn(SENDER, id) && this.senderTeil(id),
      this.lieferantTeil(id), wirt,
      alle.length ? this.sache({ id, liste: alle.filter((a) => a.befehl !== 'senderMeldung'), mehr: konto ? null : schicken }) : !wirt && !Object.hasOwn(SENDER, id) && h('p.leise', { key: 'n' }, 'Hier gibt es gerade nichts zu tun.'),
      o && this.abstand(o) > 140 && this.knopf('folgen', 'Hingehen', () => this.hingehen(id), { klasse: 'breit' }),
      (konto || !alle.length) && schicken, konto && h('p.leise', { key: 'gh' }, this.leute().length ? 'Wer Geld holt, bringt es zu dir nach Hause.' : 'Mit eigenen Leuten kannst du hier auch jemanden Geld holen lassen.'),
    ] };
  }

  /** Wer vor der Tür steht, sieht hinein: das Zimmer mit Wirt und Gästen, zu Hause mit den eigenen Leuten, Geld und Ware. */
  innenTeil(id) {
    const { imp } = this, { ich, konto: k } = imp, daheim = id === 'versteck', t = this.haus(daheim ? imp.heim?.tuer : id), p = daheim ? this.ortPunkt(id) : t ?? this.ortPunkt(id);
    if (!p || imp.fahren?.auto || this.abstand(p) > 140) return null;
    const art = zimmerZu(t ? Object.keys(HAUSARTEN).find((a) => HAUSARTEN[a] === this.hausArt(t)) : daheim ? 'huette' : ortsart(id));
    if (!art) return null;
    const nacht = k.tageszeit < 0.25 || k.tageszeit > 0.8, x = imp.haeuser?.get?.(id), wohnung = !!t || daheim, lage = { art, nacht };
    if (wohnung) {
      Object.assign(lage, { ware: daheim ? k.lagerWare : x?.ware, geld: daheim ? k.lagerGeld : x?.geld });
      lage.leute = [ich, ...this.leute().filter((f) => f.karte === ich.karte && Math.hypot(f.x - p.x, f.y - p.y) < 260)].map((f) => f.aussehen);
    } else {
      const w = imp.bewohner, wirt = w?.wirte?.lokale?.get(id)?.wirt, stunde = k.tageszeit * 24;
      const voll = Object.hasOwn(GAESTEPLAETZE, art) ? (w?.gaeste(id) ?? 0) / GAESTEPLAETZE[art] : art === 'kasino' ? 0.6 : stunde > 8 && stunde < 21 ? 0.4 : 0;
      const keim = [...String(id)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7), gaeste = Math.min(9, Math.ceil(voll * 9));
      lage.leute = [wirt?.aussehen ?? 'haendler', ich.aussehen, ...Array.from({ length: gaeste }, (_, i) => `passant_${'abcdefghijklmnop'[(keim + i * 5) % 16]}`)];
    }
    // Ein neues Bild gibt es nur, wenn sich drinnen etwas ändert
    const stufe = (n) => Math.round(Math.log2(1 + (n > 0 ? n : 0))), key = `innen-${id}-${art}-${nacht}-${stufe(lage.ware)}-${stufe(lage.geld)}-${lage.leute.join()}`;
    return h('canvas.innen', { key, role: 'img', 'aria-label': 'So sieht es drinnen aus', ref: (el) => innenMalen(el, lage, () => innenMalen(el, lage)) });
  }

  /** Was zu Hause liegt und wer dort wohnt, auf einen Blick. */
  hallenTeil(x) {
    const alle = this.moeglich(x.id), nah = alle.some((a) => !a.gesperrt), voll = x.ware >= 1;
    return [h('p', { key: 'was' }, voll ? `${gewicht(x.ware)} ${x.ware < 2 ? 'liegt' : 'liegen'} hier für dich.` : x.art === 'hafen' ? !(x.boot > 0) ? 'Hier fehlt noch ein Boot. Kauf eins, dann holt es deine Ware.' : 'Bestell hier Ware. Dein Boot fährt los und holt sie, dann kommt sie in deine Halle.' : `Hier landet, was du ${{ flugplatz: 'mit dem Flugzeug', bahnhof: 'mit dem Zug' }[x.art] ?? ''} bestellst.`),
      x.unterwegs >= 1 && h('p.kassenzettel', { key: 'boot' }, h('span', null, `Dein Boot bringt ${gewicht(x.unterwegs)}`), h('b', null, x.bootIn < 90 ? `in etwa ${x.bootIn} Sekunden` : `in etwa ${Math.round(x.bootIn / 60)} Minuten`)),
      x.platz > 0 && this.platzBalken('Platz', x.ware, x.platz, `${gewicht(x.ware)} von ${gewicht(x.platz)}`), this.geldTeil(x.id),
      this.imp.wege?.auto?.[x.id] > 0 && h('p.gutzeile', { key: 'auto' }, ic('boot'), `Das Boot holt von allein nach, bis ${gewicht(this.imp.wege.auto[x.id])} hier liegen.`),
      this.imp.wege?.abgabe?.[x.id] !== undefined && h('p.gutzeile', { key: 'abgabe' }, ic('verkaufen'), `Alles über ${gewicht(this.imp.wege.abgabe[x.id])} holt jeden Morgen der Großabnehmer.`),
      this.lieferantTeil(x.id),
      alle.length > 0 && this.taten(alle, x.id),
      h('div.reihe', { key: 'r' }, !nah && this.knopf('folgen', voll ? 'Abholen' : 'Hingehen', () => this.hingehen(x.id), { klasse: 'haupt' }),
        voll && this.leute().length > 0 && this.knopf('leute', 'Jemanden schicken', () => this.oeffnen({ art: 'wer', handlung: 'holen', ziel: { ort: x.id }, was: 'ware' })))];
  }
  platzBalken(name, belegt, platz, satz, key = 'platz') { const voll = belegt >= platz; return h('div.platzanzeige', { key, klasse: voll ? 'voll' : '' }, h('span', null, name), h('b', null, voll ? 'Voll' : satz), this.balken(belegt / Math.max(1, platz), name)); }

  lagerTafel() {
    const p = this.imp.heimPlatz?.();
    const { konto: k, waffen = {}, maxLeute } = this.imp, da = Object.entries(waffen).filter(([w, n]) => n > 0 && WAFFEN[w]);
    return [this.kasten([['bar', 'Geld', dollar(k.lagerGeld)], ['ware', 'Ware', gewicht(k.lagerWare)], ['pistole', 'Waffen', da.length ? da.map(([w, n]) => `${n} ${w === 'mp' ? 'MP' : WAFFEN[w]}`).join(', ') : 'Keine'], ['leute', 'Leute', `${this.imp.bewohnt ?? this.leute().length}${maxLeute > 0 ? ` von ${maxLeute}` : ''}`]]), p?.platz > 0 && this.platzBalken('Platz zu Hause', p.belegt, p.platz, `${Math.round((p.belegt / p.platz) * 100)} % belegt`),
      this.trupps().length > 0 && h('p.leise', { key: 'betten' }, `Deine Mannschaften (${this.trupps().reduce((n, m) => n + m.n, 0)} Leute) und wer sie führt wohnen woanders. Sie brauchen hier keinen Platz.`),
      this.geldHeimTeil(), this.heimSchutzTeil(), this.kasseTeil()];
  }

  /** Bargeld zu Hause: was ins Versteck passt und was offen herumliegt. */
  geldHeimTeil() {
    const { geldPlatz: platz, geldOffen: offen, konto } = this.imp;
    return platz > 0 && [this.platzBalken('Geldversteck', konto.lagerGeld, platz, `${dollar(konto.lagerGeld)} von ${dollar(platz)}`, 'geldheim'),
      offen >= 1 && h('p.warnzeile', { key: 'offen' }, ic('warnung'), `${dollar(offen)} passen nicht hinein und liegen offen herum. Das fällt auf, und Einbrecher nehmen es zuerst. Bau aus, bring es in ein Lager oder vergrab es.`)];
  }

  /** Passt jemand auf das Zuhause auf? */
  heimSchutzTeil() {
    const n = this.imp.heimWachen ?? 0, lohnt = this.imp.konto.lagerGeld + this.imp.konto.lagerWare * 40 >= 800;
    return n > 0 ? h('p.gutzeile', { key: 'wachen' }, ic('wache'), 'Dein Zuhause wird beschützt.')
      : lohnt && [h('p.warnzeile', { key: 'ohneWache' }, ic('warnung'), 'Niemand passt hier auf. Einbrecher holen sich Geld und Ware.'), this.leute().length > 0 && this.knopf('wache', 'Zuhause beschützen lassen', () => this.oeffnen({ art: 'wer', handlung: 'beschuetzen', ziel: { ort: 'versteck' } }), { klasse: 'breit' })];
  }

  /** Wie viel Bargeld zu Hause bleibt und was mit dem Rest passiert. */
  kasseTeil() {
    const { kasse: g, waschgrenze: grenze = 0, gewaschenHeute: heute = 0 } = this.imp;
    if (!g || !(grenze > 0)) return null;
    return h('section', { key: 'kasse' }, h('h3', null, 'Bargeld waschen'),
      this.haken('Von allein waschen', g.waschen, (an) => this.tun('kasseEinstellen', { waschen: an })),
      h('p.leise', null, g.waschen ? `Was über ${dollar(g.bleibt)} liegt, kommt über deine Läden auf die Bank. Heute: ${dollar(heute)} von ${dollar(grenze)}.` : `Dein Bargeld bleibt, wo es ist. Willst du etwas auf der Bank, wäschst du es selbst zu Hause. Heute gehen noch ${dollar(Math.max(0, grenze - heute))}.`),
      g.waschen && this.zaehler('Bleibt zu Hause', g.bleibt, { min: 0, max: 1e7, schritt: 500, einheit: '$' }, (w) => this.tun('kasseEinstellen', { bleibt: w })));
  }

  /** Bargeld in einem Lager, einer Halle oder einem Laden. */
  geldTeil(id) { const o = this.imp.geldOrte?.().find((x) => x.id === id); return o && this.platzBalken('Geld hier', o.da, o.platz, `${dollar(o.da)} von ${dollar(o.platz)}`, 'geld'); }

  boote() { return this.hallen().filter((x) => x.boot > 0); }
  /** Alle eigenen Boote: was sie tragen und ob sie von allein fahren. */
  bootTeil() {
    const l = this.boote(), stege = this.hallen().filter((x) => x.art === 'hafen');
    return [l.map((x) => {
      const soll = this.imp.wege.auto?.[x.id];
      return h('section.fahrzeug', { key: x.id }, h('button.zeile', { type: 'button', onclick: () => this.oeffnen({ art: 'ort', id: x.id }) }, h('span.ortzeichen', null, ic('boot')), h('span.text', null, h('b', null, `Boot, ${text(this.ortPunkt(x.id)?.name ?? x.name, 24)}`), h('small', null, `Trägt ${gewicht(x.ladung)}. In der Halle: ${gewicht(x.ware)} von ${gewicht(x.platz)}`))),
        h('p.leise', null, x.unterwegs >= 1 ? `Bringt gerade ${gewicht(x.unterwegs)}, in etwa ${x.bootIn < 90 ? `${x.bootIn} Sekunden` : `${Math.round(x.bootIn / 60)} Minuten`} da.` : 'Liegt am Steg.'),
        this.haken('Holt von allein Ware', soll > 0, (an) => this.tun('bootAuto', { ort: x.id, an })),
        soll > 0 && this.zaehler('In der Halle sollen liegen', soll / 10, { min: 2, max: x.platz / 10, schritt: 5, einheit: 'kg' }, (w) => this.tun('bootAuto', { ort: x.id, menge: w * 10 })),
        soll > 0 && h('p.leise', null, 'Bezahlt mit dem Bargeld in der Halle, dann mit dem zu Hause.'));
    }), !l.length && [h('p.leise', { key: 'bn' }, stege.length ? 'Du hast noch kein Boot. Kauf eins an deiner Halle.' : 'Bau eine Halle an einem Steg, dann kannst du dort ein Boot kaufen.'), this.knopf('folgen', 'Zum Steg', () => this.hingehen(stege[0]?.id ?? 'bootssteg'), { klasse: 'breit' })]];
  }
  flugTeil() {
    const w = this.imp.wege ?? {}, a = this.moeglich('flugplatz').filter((x) => x.befehl === 'wegAusbauen');
    return [h('article.weg', { key: 'flugzeug' }, ic('flugzeug'), h('div', null, h('h3', null, 'Flugzeug'), h('p', null, w.flugzeug > 0 ? `Stufe ${w.flugzeug} von 3` : 'Bringt mehr auf einmal, kostet aber auch mehr.'), this.striche(w.flugzeug || 0, 3)),
      a.length ? this.taten(a, 'flugplatz') : w.flugzeug < 3 && this.knopf('folgen', `Zum ${this.ortName('flugplatz')}`, () => this.hingehen('flugplatz'), { klasse: 'breit' })),
    w.flugzeug > 0 && this.haken('Fliegt von allein und holt Ware', !w.flugAus, (an) => this.tun('flugAuto', { an }))];
  }

  autoSatz(a) {
    const { ware = 0, geld = 0, buendel = [] } = a.kofferraum ?? {}, drin = [ware > 0 && `${gewicht(ware)}`, geld > 0 && dollar(geld), buendel.length > 0 && 'etwas unter einer Plane'].filter(Boolean);
    return drin.length ? `Im Kofferraum: ${drin.join(', ')}.` : 'Der Kofferraum ist leer.';
  }

  /** Vorrat und Preis derer, die hier verkaufen. */
  lieferantTeil(id) {
    const l = [...(this.markt?.lieferanten ?? [])].filter(([k, x]) => k !== 'gross' && (x.ort === ortsart(id) || k === id));   // am Steg bestellt man per Boot
    return l.map(([k, x]) => h('p.kassenzettel', { key: `l-${k}` }, h('span', null, `${text(x.name, 24)}: ${x.vorrat >= 1 ? `noch ${gewicht(x.vorrat)} da` : 'gerade ausverkauft'}${x.mindestmenge > 1 ? `, ab ${gewicht(x.mindestmenge)}` : ''}`), h('b', null, `${komma.format(x.preis)} $ je 100 g`)));
  }

  feldAnsicht(id, alle) {
    const f = this.feld(id), mein = f.besitzer === 'ich';
    const satz = text(f.satz, 160) || (mein ? 'Hier wächst gerade nichts.' : 'Dieses Feld ist zu haben.');
    return { titel: this.feldName(id), zeichen: 'baum', inhalt: this.sache({ id, satz, liste: alle.filter((a) => a.befehl !== 'zustaendig'), zustaendig: mein && id, bedarf: mein ? [['Wasser', f.bedarf?.wasser ?? 1], ['Arbeiter', f.bedarf?.arbeiter ?? 1], ['Wachen', f.bedarf?.wachen ?? 1]] : [] }) };
  }
  feldName(id) { return text(this.feld(id)?.name ?? 'Feld', 30); }

  wacheHinweis() {
    const { konto: k, ich, gunst: g } = this.imp;
    const dabei = [ich.waffe !== 'keine' && 'eine Waffe', k.ware > 0 && 'Ware', k.geld > 2000 && 'viel Bargeld'].filter(Boolean);
    const fuer = (n) => `noch ${dauer(n)} Minuten`;
    return [g?.jagd > 0 ? h('p.leise', { key: 'g' }, `Die Wache arbeitet für dich (${fuer(g.jagd)}): Fremde Dealer werden aus deinen Vierteln geholt.`) : g?.polizei > 0 && h('p.leise', { key: 'g' }, `Die Wache schaut bei deinen Leuten weg (${fuer(g.polizei)}).`),
      g?.laster > 0 && h('p.leise', { key: 'gl' }, `Deine Laster werden meistens durchgewinkt (${fuer(g.laster)}).`),
      dabei.length > 0 && h('p.warnzeile', { key: 'w' }, ic('warnung'), `Du hast ${dabei.join(' und ')} dabei. Am Eingang wird manchmal durchsucht, leg das vorher ab.`)];
  }

  /** Die Oberfläche verrät nie, ob jemand anderes mehr zahlt. */
  senderTeil(id) {
    const b = this.blatt, meldungen = this.moeglich(id).filter((a) => a.befehl === 'senderMeldung'), v = b.viertel ?? this.gebiete()[0]?.id;
    return [h('p', { key: 'p' }, meldungen.length ? 'Der Moderator hat dein Geld genommen und nickt freundlich.' : 'Für Geld erzählt dir der Moderator, was stimmt, und liest vor, was du willst.'),
      meldungen.length > 0 && h('div', { key: 'v' }, h('h3', null, 'Das soll er durchsagen'),
        h('label.feldzeile', { key: 'w' }, h('span', null, 'Über'), h('select', { value: v, onchange: (e) => { b.viertel = e.target.value; this.malen(); } }, this.gebiete().map((x) => h('option', { key: x.id, value: x.id }, x.name)))),
        this.taten(meldungen.map((a) => ({ ...a, daten: { ...a.daten, viertel: v } })), id))];
  }

  briefAnsicht() {
    const l = this.imp.fahren?.vorladungen ?? [], taten = this.moeglich('polizei');
    return { titel: 'Post von der Polizei', zeichen: 'brief', klasse: 'amtlich', inhalt: [
      l.length ? l.map((v) => h('article.brief', { key: v.id }, h('p.absender', null, 'Polizeidirektion Puerto Blanco', h('br', {}), 'Verkehrsabteilung'), h('h3', null, 'Vorladung'), h('p', null, `Ihnen wird vorgeworfen: ${text(v.grund ?? 'zu schnell gefahren', 80)}. Erscheinen Sie persönlich auf der Wache.`), h('p.summe', null, h('span', null, 'Bußgeld'), h('b', null, dollar(v.bussgeld))), h('p.stempel', { klasse: v.ueberfaellig ? 'rot' : '' }, this.fristText(v)))) : h('p', { key: 'k' }, 'Keine offene Post.'),
      l.length > 0 && this.wacheHinweis(), l.length > 0 && this.taten(taten.filter((a) => /^bussgeld/.test(a.befehl)), 'polizei'),
    ], fuss: l.length > 0 && this.knopf('polizei', 'Zur Wache gehen', () => { this.schliessen(); this.r.ortWaehlen?.('polizei'); }, { klasse: 'haupt' }) };
  }

  platzAnsicht(b) {
    const p = this.platz(b.id), g = this.imp.bauten?.get(b.id), alle = this.moeglich(b.id), mein = g?.besitzer === 'ich', v = this.viertel(p?.viertel);
    if (!g?.art) {
      const wahl = alle.filter((a) => a.befehl === 'bauen');
      return { titel: `Bauplatz ${v?.name ?? ''}`, zeichen: 'hammer', inhalt: [
        h('p.spruch', { key: 's' }, 'Gebaut wird nur mit sauberem Geld von der Bank. Der Notar will wissen, woher es kommt.'),
        h('div.bauwahl', { key: 'b' }, wahl.map((a) => { const art = a.daten.art, i = this.bauinfo(b.id, art); return h('div.bauart', { key: art }, this.bauBild(art), h('div', null, h('p', null, BAUARTEN[art]?.text ?? ''), h('p.leise', null, `Bauzeit: ${zeitspanne(BAUTEN[art].tage * TAG).replace('Tagen', 'Tage')}`), this.bauzahlen(i)), this.tat({ ...a, text: bauname(art) }, b.id)); })),
        !wahl.length && h('p.leise', { key: 'n' }, 'Hier lässt sich gerade nichts bauen.'), this.taten(alle.filter((a) => a.befehl !== 'bauen'), b.id)] };
    }
    const i = this.bauinfo(b.id, g.art, g.stufe), bestand = this.imp.logistik?.bestand?.get(b.id), verdacht = this.imp.logistik?.verdacht?.get(b.id) ?? 0;
    const platz = this.imp.logistik?.frei?.(b.id), lager = mein && MIT_LAGER.has(g.art), fuhrpark = lager && !(g.fertigIn > 0) && !['landebahn', 'labor'].includes(g.art), schicken = mein && this.schickReihe({ platz: b.id }, alle, lager ? ['bringen', 'holen', 'beschuetzen'] : ['beschuetzen']);
    const satz = !mein ? `Gehört: ${this.besitzerName(g.besitzer)}.` : g.fertigIn > 0 ? `Im Bau, fertig in ${zeitspanne(g.fertigIn)}.` : g.schaden > 0.05 ? 'Beschädigt. Bis zur Reparatur kommt nichts rein.' : verdacht >= 70 ? 'Läuft, aber die Nachbarn reden schon.' : verdacht >= 35 ? 'Läuft. Fällt langsam auf.' : lager ? `${gewicht(bestand)} ${Math.floor(bestand) === 1 ? 'liegt' : 'liegen'} hier.` : 'Läuft ohne Probleme.';
    return { titel: this.ortName(b.id), zeichen: 'besitz', inhalt: [
      h('div.gebaeude', { key: 'g' }, this.bauBild(g.art), h('div', null, h('strong', null, `Stufe ${g.stufe}`), mein && this.bauzahlen(i))), mein && this.geldTeil(b.id), g.umbau > 0 && h('p.gutzeile', { key: 'umbau' }, ic('hammer'), `Umbau auf Stufe ${g.stufe + 1}, fertig in ${zeitspanne(g.umbau)}.`),
      fuhrpark && (g.art === 'lager' ? this.fuellenTeil(b.id, bestand || 0, platz || 0, alle, schicken) : [this.geschaeftTeil(g, i),
        h('details', { key: 'verst' }, h('summary', null, `Ware verstecken: ${gewicht(bestand || 0)} von ${gewicht((bestand || 0) + (platz || 0))}`), this.fuellenTeil(b.id, bestand || 0, platz || 0, alle, schicken))]),
      this.sache({ id: b.id, satz: fuhrpark && !(g.schaden > 0.05) && verdacht < 35 ? null : satz, liste: fuhrpark ? alle.filter((a) => !['lasterKaufen', 'lagerBringen', 'fahrplan'].includes(a.befehl)) : alle, mehr: fuhrpark ? null : schicken, zustaendig: mein && b.id, bedarf: mein ? [['Zustand', 1 - (g.schaden || 0)], lager && !fuhrpark && platz >= 0 && ['Lager gefüllt', (bestand || 0) / Math.max(1, (bestand || 0) + platz)]].filter(Boolean) : [] }),
    ] };
  }

  /** Laden und Hotel: Verdienen und Waschen zuerst, das Lager ist nur Beiwerk. */
  geschaeftTeil(g, i) {
    const s = this.imp, waschen = this.moeglich('versteck').filter((a) => a.befehl === 'waschen' && !a.daten.eilig), heil = !(g.schaden >= 0.25), offen = Math.max(0, Math.round((s.waschgrenze ?? 0) - (s.gewaschenHeute ?? 0)));
    return h('div', { key: 'geschaeft' },
      h('p.summe', { key: 'e' }, h('span', null, 'Verdient am Tag'), h('b', null, heil ? dollar(i.einnahme) : 'nichts, beschädigt')),
      h('p.leise', { key: 'et' }, 'Kommt von allein auf dein Bankkonto. Du musst nichts tun.'),
      h('p.summe', { key: 'w' }, h('span', null, 'Wäscht am Tag bis zu'), h('b', null, heil ? dollar(i.waesche) : 'nichts, beschädigt')),
      h('p.leise', { key: 'wt' }, 'Aus deinem Bargeld wird Geld auf der Bank. Einmal am Tag antippen lohnt sich.'),
      waschen.length > 0 && (offen > 0 || !Number.isFinite(s.waschgrenze)) ? this.taten(waschen, 'versteck') : null);
  }

  bauzahlen(i) { return h('p.bauzahlen', null, i.einnahme > 0 && h('span', { key: 'e' }, ic('geld'), `${dollar(i.einnahme)} am Tag`), i.waesche > 0 && h('span', { key: 'w' }, ic('waschen'), `wäscht ${dollar(i.waesche)}`), i.ansehen > 0 && h('span', { key: 'a' }, ic('ansehen'), `+${i.ansehen} Ansehen`)); }

  // ----- Laster -----

  /** Was der Laster gerade macht, in einem Satz. */
  lasterSatz(f) {
    const a = f.auftrag, log = this.imp.logistik, n = (id) => log.name(id);
    if (f.zustand === 'kontrolle') return 'Wird gerade kontrolliert.';
    if (f.unfall) return 'Hatte einen Unfall.';
    if (f.zustand === 'flucht') return 'Auf der Flucht.';
    if (f.grund === 'befehl') return 'Hält an und wartet auf dich.';
    if (f.grund === 'voll') return `Wartet, weil kein Platz mehr ist: ${n(a?.nach)}.`;
    if (a) return a.phase === 'holen' ? `${f.zustand === 'laedt' ? 'Lädt ein' : 'Holt Ware'}: ${n(a.von)}` : `${f.zustand === 'laedt' ? 'Lädt aus' : `Bringt ${gewicht(f.ladung)}`}: ${n(a.nach)}`;
    if (f.zustand === 'faehrt') return `Fährt zum Parkplatz${typeof f.ziel === 'string' ? `: ${n(f.ziel)}` : ''}`;
    if (f.pendelt) return log.vorrat(f.pendelt.von) < 1 ? `Wartet auf Ware: ${n(f.pendelt.von)}` : log.frei(f.pendelt.nach) < 1 ? `Wartet auf Platz: ${n(f.pendelt.nach)}` : 'Fährt gleich los.';
    return `Steht im Viertel ${this.viertelAn(f.x, f.y)?.name ?? 'am Stadtrand'} und hat nichts zu tun.`;
  }

  lasterListe(l, nach) {
    return h('div.liste', { key: 'la' }, l.map((f) => h('button.zeile', { key: f.id, type: 'button', onclick: () => this.oeffnen({ art: 'laster', id: f.id, ...(nach && !f.auftrag && !f.pendelt && { nach }) }) }, h('span.ortzeichen', null, ic('laster')),
      h('span.text', null, h('b', null, FAHRZEUGE[f.art] ?? 'Laster'), h('small', null, this.lasterSatz(f))), f.warnung > 0 ? h('span.plakette.schlecht', { key: 'w' }, 'Kontrolle') : !f.auftrag && !f.pendelt && f.zustand === 'wartet' && h('span.plakette.gut', { key: 'fr' }, 'Frei'))));
  }

  /** Bei den Lastern: ob die Wache bezahlt ist und wie man sie bezahlt. */
  lasterSchutzTeil() {
    const { gunst: g } = this.imp, bote = this.leute().find((f) => f.auftrag?.wiederholen && f.auftrag.schritte?.some((s) => s.was === 'laster'));
    const auf = (los) => () => { this.oeffnen(los); };
    return h('section', { key: 'wache-geld' }, h('h3', null, 'Polizeikontrollen'),
      h('p.leise', null, g?.laster > 0 ? `Die Wache ist bezahlt, noch ${dauer(g.laster)} Minuten. Sie winkt deine Laster meistens durch.` : 'Bezahl die Wache, dann hält die Polizei deine Laster viel seltener an.', bote ? ` ${text(bote.name, 24)} bringt das Geld jeden Tag.` : g?.lasterKennt ? '' : ' Beim ersten Mal musst du selbst hin, danach kannst du jemanden schicken.'),
      !bote && (g?.lasterKennt && this.leute().length ? this.knopf('schmieren', 'Jeden Tag jemanden schicken', auf({ art: 'wer', handlung: 'bezahlen', ziel: { ort: 'polizei' }, was: 'laster' }), { klasse: 'breit' }) : !(g?.laster > 0) && this.knopf('polizei', 'Zur Wache', auf({ art: 'ort', id: this.naechsteWache() }), { klasse: 'breit' })));
  }
  naechsteWache() { const l = Object.entries(KARTEN.stadt.orte).filter(([id]) => ortsart(id) === 'polizei'); return l.sort((a, b) => this.abstand(a[1]) - this.abstand(b[1]))[0]?.[0] ?? 'polizei'; }

  /** Im Lager: wie voll es ist und die drei Wege, wie Ware hineinkommt. */
  fuellenTeil(id, bestand, platz, alle, schicken) {
    const laster = this.meineLaster(), kaufen = alle.filter((a) => a.befehl === 'lasterKaufen'), selbst = alle.filter((a) => a.befehl === 'lagerBringen'), k = this.imp.konto;
    return h('div.fuellen', { key: 'fuellen' },
      h('p.summe', { key: 's' }, h('span', null, 'Im Lager'), h('b', null, `${gewicht(bestand)} von ${gewicht(bestand + platz)}`)), this.balken(bestand / Math.max(1, bestand + platz), 'Lager gefüllt'),
      h('h3', { key: 'h' }, 'Ware herbringen'),
      laster.length > 0 && [h('p.leise', { key: 'lt' }, 'Tippe auf einen Laster und sag ihm, wo er laden soll.'), this.lasterListe(laster, id)],
      kaufen.length > 0 && h('details', { key: 'kauf', open: !laster.length }, h('summary', null, laster.length ? 'Noch einen Laster kaufen' : 'Laster kaufen, er fährt für dich hin und her'), this.taten(kaufen, id)),
      selbst.length > 0 && k.ware >= 1 ? this.taten(selbst, id) : null, schicken);
  }

  /** An einer Halle: die Laster, die hier laden können. */
  abholTeil(id) {
    const laster = this.meineLaster(), halt = this.imp.logistik.halte?.().find((x) => x.id === id);
    if (!halt?.quelle || !laster.length) return null;
    return h('div', { key: 'abholen' }, h('h3', null, 'Mit dem Laster abholen'), h('div.liste', null, laster.map((f) => h('button.zeile', { key: f.id, type: 'button', onclick: () => this.oeffnen({ art: 'laster', id: f.id, ...(!f.auftrag && !f.pendelt && { von: id }) }) }, h('span.ortzeichen', null, ic('laster')), h('span.text', null, h('b', null, FAHRZEUGE[f.art] ?? 'Laster'), h('small', null, this.lasterSatz(f)))))));
  }

  /** Kleine Karte im Laster-Fenster: gewählte Strecke gestrichelt, die Fahrt durchgezogen, der Laster als Punkt. */
  routeMalen(b) {
    const el = b.bild, log = this.imp.logistik, f = log?.fahrzeuge?.get(b.id), k = KARTEN.stadt, F = 6;
    if (!el?.isConnected || !f || !el.clientWidth) return;
    if (!this.stadtbild) kartenbild(this.stadtbild = document.createElement('canvas'), k, F);
    const halte = log.halte(), [von, nach] = [f.ladung ? null : b.plan?.von, b.plan?.nach].map((id) => halte.find((x) => x.id === id && Number.isFinite(x.x)));
    const key = von && nach ? `${Math.round(von.x)},${Math.round(von.y)}|${Math.round(nach.x)},${Math.round(nach.y)}` : '';
    if (b.wegKey !== key) { b.wegKey = key; b.weg = key ? welt.strassenweg('stadt', { x: von.x, y: von.y }, { x: nach.x, y: nach.y }) : []; }
    const fahrt = f.route?.length ? [{ x: f.x, y: f.y }, ...f.route] : [], alle = [f, von, nach, ...b.weg, ...fahrt].filter(Boolean), W = k.breite * FELD, H = k.hoehe * FELD;
    const dicht = Math.min(2, devicePixelRatio || 1), bw = Math.round(el.clientWidth * dicht), bh = Math.round(el.clientHeight * dicht);
    if (el.width !== bw || el.height !== bh) { el.width = bw; el.height = bh; }
    const [x0, x1, y0, y1] = [Math.min(...alle.map((p) => p.x)), Math.max(...alle.map((p) => p.x)), Math.min(...alle.map((p) => p.y)), Math.max(...alle.map((p) => p.y))];
    const s = Math.min(bw / Math.max(1600, x1 - x0 + 900), bh / Math.max(900, y1 - y0 + 900)), lx = klemmen((x0 + x1) / 2 - bw / s / 2, 0, Math.max(0, W - bw / s)), ly = klemmen((y0 + y1) / 2 - bh / s / 2, 0, Math.max(0, H - bh / s));
    const c = el.getContext('2d'), g = F / FELD, linie = (l, farbe, breite, strich = []) => { if (l.length < 2) return; c.beginPath(); l.forEach((p, i) => c[i ? 'lineTo' : 'moveTo']((p.x - lx) * s, (p.y - ly) * s)); c.setLineDash(strich); c.lineWidth = breite * dicht; c.strokeStyle = farbe; c.stroke(); c.setLineDash([]); };
    const punkt = (p, r, farbe, wort) => { const x = (p.x - lx) * s, y = (p.y - ly) * s; c.beginPath(); c.arc(x, y, r * dicht, 0, 7); c.fillStyle = farbe; c.fill(); c.lineWidth = 2 * dicht; c.strokeStyle = '#2b1a10'; c.stroke(); if (wort) { c.fillStyle = '#fff6e0'; c.font = `700 ${13 * dicht}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(wort, x, y + dicht); } };
    c.fillStyle = '#8fc0bd'; c.fillRect(0, 0, bw, bh);
    c.lineJoin = c.lineCap = 'round';
    c.drawImage(this.stadtbild, -lx * s, -ly * s, this.stadtbild.width / g * s, this.stadtbild.height / g * s);
    linie(b.weg, '#1c5c74', 4, [8 * dicht, 7 * dicht]);
    linie(fahrt, '#fff6e0', 7); linie(fahrt, '#b8361f', 4);
    if (von) punkt(von, 11, '#1c5c74', '1');
    if (nach) punkt(nach, 11, '#1c5c74', von ? '2' : '');
    punkt(f, 8, '#ffc443');
  }

  /** Ein Laster: was er tut, wo er lädt, wohin er bringt, einmal oder immer. */
  lasterAnsicht(b) {
    const log = this.imp.logistik, f = log?.fahrzeuge?.get(b.id);
    if (!f || f.besitzer !== 'ich') return { titel: 'Laster', zeichen: 'laster', inhalt: h('p', null, 'Diesen Laster gibt es nicht mehr.') };
    const halte = log.halte(), a = f.auftrag, p = f.pendelt, platz = LASTERPLATZ[f.art]?.platz ?? 0, stand = log.fortschritt(f.id), alle = this.moeglich(f.id);
    const quellen = halte.filter((x) => x.quelle), ziele = halte.filter((x) => x.ziel), voll = f.ladung > 0;
    if (!b.plan) {
      const nach = b.nach ?? p?.nach ?? a?.nach ?? ziele.find((x) => x.id !== 'zuhause' && x.id !== b.von && /^b\d/.test(x.id))?.id ?? ziele[0]?.id;
      const von = b.von ?? p?.von ?? (a?.von !== a?.nach && a?.von) ?? null;
      b.plan = { nach, von: von || (quellen.filter((x) => x.id !== nach).sort((x, y) => y.menge - x.menge)[0]?.id ?? null), immer: !!p };
    }
    const w = b.plan, von = quellen.find((x) => x.id === w.von), nach = ziele.find((x) => x.id === w.nach);
    const setzen = (key, id) => { const anders = key === 'von' ? 'nach' : 'von'; if (w[anders] === id) w[anders] = halte.some((x) => x.id === w[key] && (anders === 'von' ? x.quelle : x.ziel)) ? w[key] : null; w[key] = id; this.malen(); };
    const halt = (x, key) => h('button.halt', { key: x.id, type: 'button', 'aria-pressed': String(w[key] === x.id), onclick: () => setzen(key, x.id) }, h('b', null, text(x.name, 26)), h('small', null, key === 'von' ? (x.menge ? `${gewicht(x.menge)} da` : 'leer') : x.frei >= 1 ? `Platz für ${gewicht(x.frei)}` : 'voll'));
    const grund = f.gefahr || f.unfall || f.zustand === 'laedt' ? 'Der Laster ist gerade beschäftigt. Gleich nochmal.' : !nach ? 'Wähle, wohin er bringen soll.' : !voll && !von ? 'Wähle, wo er laden soll.' : !w.immer && !voll && von.menge < 1 ? `Dort liegt nichts: ${von.name}.` : null;
    const laeuft = p && p.von === w.von && p.nach === w.nach && w.immer, steg = von && this.halle(von.id) && von.menge < 1;
    const losfahren = () => { if (grund) { this.antworten(grund); return this.malen(); } this.tun('fahren', { fahrzeug: f.id, von: w.von, nach: w.nach, ...(w.immer && { immer: true }) }); };
    if (b.bild?.isConnected) this.routeMalen(b);
    const wache = this.figur(f.wache), begleiter = alle.filter((x) => x.befehl === 'mitfahren'), rest = alle.filter((x) => !['fahren', 'mitfahren'].includes(x.befehl) && !(x.befehl === 'umleiten' && x.daten.nach));
    return { titel: FAHRZEUGE[f.art] ?? 'Laster', zeichen: 'laster', inhalt: [
      h('p.satz', { key: 'satz' }, this.lasterSatz(f)),
      h('canvas.routenbild', { key: 'bild', role: 'img', 'aria-label': 'Wo der Laster gerade ist und welche Strecke er fährt', ref: (el) => { b.bild = el; requestAnimationFrame(() => this.routeMalen(b)); }, onclick: () => this.lasterKarte(f.id) }),
      stand?.rest > 0 && f.zustand === 'faehrt' && h('p.leise', { key: 'rest' }, `Noch etwa ${stand.rest} Sekunden bis zum nächsten Halt.`),
      h('p.summe', { key: 'lad' }, h('span', null, 'Geladen'), h('b', null, `${gewicht(f.ladung)} von ${gewicht(platz)}`)),
      h('div.reihe', { key: 'kr' }, this.knopf('karte', 'Große Karte', () => this.lasterKarte(f.id)), p && this.knopf('zu', 'Route beenden', () => { w.immer = false; this.tun('routeBeenden', { fahrzeug: f.id }); })),
      !voll && h('section.haltewahl', { key: 'von' }, h('h3', null, '1. Hier laden'), h('div.halte', null, quellen.map((x) => halt(x, 'von'))),
        steg && this.knopf('boot', 'Dort Ware mit dem Boot bestellen', () => this.oeffnen({ art: 'ort', id: von.id }), { klasse: 'breit' })),
      h('section.haltewahl', { key: 'nach' }, h('h3', null, voll ? 'Wohin mit der Ladung?' : '2. Dorthin bringen'), h('div.halte', null, ziele.map((x) => halt(x, 'nach')))),
      !voll && this.wahl('Wie oft', { einmal: 'Einmal', immer: 'Immer wieder' }, w.immer ? 'immer' : 'einmal', (x) => { w.immer = x === 'immer'; }),
      !voll && w.immer && h('p.leise', { key: 'im' }, 'Er fährt von allein, sobald dort Ware liegt. Bestellst du ein Boot, holt er die Ware danach ab.'),
      laeuft ? h('p.gutzeile', { key: 'l' }, ic('ok'), 'Diese Route läuft.') : this.knopf('laster', a || p ? 'Route ändern' : 'Losfahren', losfahren, { klasse: `haupt breit ${grund ? 'matt' : ''}`, 'aria-disabled': grund ? 'true' : null }),
      grund && !laeuft && h('p.leise', { key: 'g' }, grund),
      h('div', { key: 'wache' }, h('h3', null, 'Begleitschutz'), h('p.leise', null, wache ? `${text(wache.name, 24)} fährt mit und wehrt Überfälle ab.` : begleiter.length ? 'Ein Beschützer im Wagen wehrt Überfälle ab.' : 'Dafür brauchst du einen Beschützer unter deinen Leuten.'), begleiter.length > 0 && this.taten(begleiter.slice(0, 6), f.id)),
      this.lasterSchutzTeil(),
      rest.length > 0 && h('details', { key: 'mehr', open: !!f.gefahr || !!f.unfall }, h('summary', null, 'Mehr'), this.taten(rest, f.id)),
    ] };
  }

  // ----- Menüseiten -----

  mehrAnsicht() {
    const offen = MENUE.filter((m) => this.offen.has(m[0])).slice(4);
    const knopf = document.getElementById('einladen'), k = this.imp.konto, dazu = (key, zeichen, name, onclick) => h('button.handlung', { key, type: 'button', onclick }, ic(zeichen), h('span', null, name));
    return { titel: 'Mehr', zeichen: 'mehr', inhalt: [h('p.bestand', { key: 'b' }, h('button.link', { key: 'v', type: 'button', onclick: () => this.oeffnen({ art: 'vermoegen' }) }, ic('versteck'), `Vermögen ${dollar(this.vermoegen())}`), k.ansehen > 0 && h('span', { key: 'a' }, ic('ansehen'), `Ansehen ${n0(k.ansehen)}`)), h('div.handlungen', { key: 'm' }, offen.map(([art, zeichen, name]) => h('button.handlung', { key: art, type: 'button', onclick: () => this.oeffnen({ art }) }, ic(zeichen), h('span', null, name), this.neu.has(art) && h('i.marke.neu', { key: 'n' }, 'neu'))),
      dazu('hilfe', 'hilfe', 'Hilfe', () => this.oeffnen({ art: 'hilfe' })), knopf && !knopf.hidden && dazu('einladen', 'anheuern', 'Einladen', () => { knopf.click(); this.antworten('Schick den Link deinen Freunden.'); this.malen(); })), this.taten(this.moeglich('ich').filter((a) => a.befehl === 'buendelMelden'), 'ich')] };
  }

  /** Was man hat, was reinkommt, was rausgeht. */
  vermoegenAnsicht(b) {
    const { imp } = this, k = imp.konto, zeit = (b.zeit ??= 'heute'), r = imp.buch.bericht(zeit), alle = this.vermoegen(), rest = alle - Math.floor(k.geld + k.lagerGeld + k.bank), uebrig = r.einSumme - r.ausSumme;
    const unterwegs = this.leute().reduce((n, f) => n + (this.istBote(f) ? 0 : f.geld || 0), 0);
    const seite = (key, titel, l, leer) => {
      const groesst = Math.max(1, ...l.map((z) => z[2]));
      return h('section.buch', { key, klasse: key }, h('h3', null, titel), !l.length ? h('p.leise', null, leer) : l.map(([art, name, n, wer]) => {
        const zeile = [h('span', { key: 'n' }, name), h('b', { key: 'b' }, dollar(n)), this.balken(n / groesst, name)];
        return wer.length ? h('details.posten', { key: art }, h('summary', null, zeile), h('ul', { key: 'u' }, wer.map(([x, m]) => h('li', { key: x }, h('span', null, text(x, 32)), h('b', null, dollar(m)))))) : h('div.posten', { key: art }, zeile);
      }));
    };
    const loehne = this.leute().reduce((n, f) => n + (f.art !== 'dealer' && f.lohn > 0 ? f.lohn : 0), 0), miete = imp.faellig().find((x) => x.id === 'miete');
    const bauten = this.bauten().reduce((n, [id, x]) => n + (x.fertigIn > 0 || x.schaden > 0.25 ? 0 : this.bauinfo(id, x.art, x.stufe).einnahme), 0);
    const fest = [bauten > 0 && ['Läden und Gebäude', `+${dollar(bauten)} am Tag`], loehne > 0 && ['Löhne um Mitternacht', `−${dollar(loehne)} am Tag`], miete && ['Deine Miete', `−${dollar(miete.betrag)} alle 4 Tage`]].filter(Boolean);
    return { titel: 'Dein Geld', zeichen: 'geld', inhalt: [
      this.kasten([['bar', 'Bei dir', dollar(k.geld)], ['versteck', 'Zu Hause', dollar(k.lagerGeld)], ['bank', 'Bank', dollar(k.bank)], unterwegs >= 1 && ['leute', 'Bei deinen Leuten', dollar(unterwegs)], rest >= 1 && ['besitz', 'Häuser und Anlagen', dollar(rest)]]),
      this.wahl('Zeitraum', { heute: 'Heute', gestern: 'Gestern', alle: 'Letzte 5 Tage' }, zeit, (w) => { b.zeit = w; }),
      h('p.summe', { key: 'u', klasse: uebrig < 0 ? 'minus' : 'plus' }, h('span', null, uebrig < 0 ? 'Verlust' : 'Gewinn'), h('b', null, `${uebrig < 0 ? '−' : '+'}${dollar(Math.abs(uebrig))}`)),
      seite('ein', `Einnahmen: ${dollar(r.einSumme)}`, r.ein, 'Noch nichts verdient.'), seite('aus', `Ausgaben: ${dollar(r.ausSumme)}`, r.aus, 'Noch nichts ausgegeben.'),
      this.kasseTeil(), this.geldOrteTeil(),
      fest.length > 0 && h('section.buch', { key: 'fest' }, h('h3', null, 'Kommt regelmäßig'), fest.map(([n, w]) => h('div.posten', { key: n }, h('span', null, n), h('b', null, w)))),
    ] };
  }

  lochOrt(o) { return KARTEN[o.karte].viertel.find((v) => o.x >= v.x && o.y >= v.y && o.x < v.x + v.b && o.y < v.y + v.h)?.name ?? KARTEN[o.karte].name; }

  geldOrteTeil() {
    const l = (this.imp.geldOrte?.() ?? []).filter((o) => o.da >= 1), loecher = this.imp.loecher ?? [], graben = this.moeglich('ich').filter((a) => a.befehl === 'geldVergraben');
    return h('section.buch', { key: 'orte' }, h('h3', null, 'Deine Geldverstecke'), l.map((o) => h('div.posten', { key: o.id }, h('span', null, this.ortName(o.id)), h('b', null, dollar(o.da)))),
      loecher.map((o) => h('div.posten', { key: o.id }, h('span', null, `Vergraben, ${this.lochOrt(o)}`), h('b', null, dollar(o.geld)), o.karte === this.karteId() && this.knopf('folgen', 'Hingehen', () => this.hingehen(o.id), { klasse: 'klein' }))),
      h('p.leise', { key: 'g' }, 'Vergrabenes Geld findet niemand, außer jemand sieht dir beim Graben zu. Stell dich auf Gras, Sand oder in den Wald.'), graben.length > 0 && this.taten(graben, 'ich'));
  }

  leuteAnsicht(b) {
    const alle = this.leute().sort((x, y) => x.name.localeCompare(y.name, 'de'));
    const summe = alle.reduce((s, f) => s + (this.istBote(f) ? 0 : f.geld || 0), 0);
    const trupps = this.trupps(), dort = trupps.reduce((n, m) => n + m.n, 0);
    const { kreise } = this.imp, haft = [...(kreise?.gefangen ?? [])], ringe = kreise?.kreis && alle.length > 2;
    return { titel: 'Deine Leute', zeichen: 'leute', inhalt: [
      ringe && this.wahl('Ansicht', { liste: 'Liste', kreise: 'Kreise' }, b.ansicht ?? 'liste', (w) => { b.ansicht = w; }),
      this.pauseTeil(null),
      haft.map(([id, g]) => this.gefangenTeil(id, g)),
      (kreise?.verlorene ?? []).map((v) => h('section.gefangen', { key: `v-${v.id}` }, h('h3', null, `${text(v.name, 24)} kommt nicht zurück`), this.taten(this.moeglich(v.id).filter((a) => a.befehl === 'familieVersorgen'), v.id))),
      ringe && b.ansicht === 'kreise' && this.kreisbild(alle),
      !(ringe && b.ansicht === 'kreise') && [
      summe > 0 && h('p.summe', { key: 's' }, h('span', null, 'Zum Abholen'), h('b', null, dollar(summe))),
      Object.entries({ ...ROLLENGRUPPEN, sonst: ['Andere'] }).map(([art, [name]]) => {
        const l = alle.filter((f) => !this.fuehrt(f) && (art === 'sonst' ? !Object.hasOwn(ROLLENGRUPPEN, f.art) : f.art === art));
        return l.length > 0 && h('section.rolle', { key: art, klasse: `art-${art}` }, h('h3', null, h('i', {}), `${name} (${l.length})`), h('div.liste', null, l.map((f) => this.personZeile(f, () => this.oeffnen({ art: 'figur', id: f.id })))));
      }),
      (trupps.length > 0 || alle.some((f) => this.fuehrt(f))) && h('section.rolle.art-mannschaft', { key: 'trupps' }, h('h3', null, h('i', {}), `Mannschaften (${trupps.length}), zusammen ${n0(dort)} Leute`), h('div.liste', null, alle.filter((f) => this.fuehrt(f) && !trupps.some((m) => m.fuehrer === f.id)).map((f) => this.personZeile(f, () => this.oeffnen({ art: 'figur', id: f.id }))), trupps.map((m) => this.truppZeile(m)))),
      !alle.length && !haft.length && !trupps.length && h('p.leise', { key: 'n' }, 'Noch niemand. Sprich Leute auf der Straße an.')],
      this.vorfallTeil(),
      alle.length > 0 && typeof kreise?.gerede === 'function' && h('p.spruch', { key: 'ruf' }, `Über dich sagt man: „${text(kreise.gerede(), 160)}“`),
    ] };
  }

  /** Was schiefging und wer davon wusste. Wer geredet hat, muss man selbst herausfinden. */
  vorfallTeil() {
    const l = [...(this.imp.kreise?.vorfaelle ?? [])].reverse().slice(0, 6);
    return l.length > 0 && h('details', { key: 'vorfall' }, h('summary', null, `Verdächtiges (${l.length})`), l.map((v) => {
      const wer = (v.mitwisser ?? []).map((id) => this.figur(id)).filter((f) => f?.besitzer === 'ich');
      return h('section.vorfall', { key: v.id }, h('p', null, text(v.text, 220), ' ', h('small', null, this.alter(v.zeit))), h('p.leise', null, wer.length ? 'Davon wussten:' : 'Von deinen Leuten wusste niemand davon.'),
        wer.length > 0 && h('div.reihe', { key: 'r' }, wer.slice(0, 6).map((f) => h('button.klein', { key: f.id, type: 'button', onclick: () => this.oeffnen({ art: 'figur', id: f.id }) }, text(f.name, 20)))));
    }));
  }

  /** Der Spieler in der Mitte, vier Ringe darum. Je weiter innen, desto mehr weiß jemand. */
  kreisbild(alle) {
    const ringe = [[], [], [], [], []];
    for (const f of alle) ringe[klemmen(this.imp.kreise.kreis(f.id) || 4, 1, 4)].push(f);
    const max = [0, 4, 8, 12, 16];
    return h('div', { key: 'kreise' }, h('div.kreisbild', null,
      [4, 3, 2, 1].map((n) => h('div.ring', { key: `r${n}`, klasse: `r${n}` }, h('span', null, KREISE[n]))), h('div.mitte', { key: 'ich' }, this.portrait(this.imp.ich, 'klein')),
      ringe.flatMap((l, n) => l.slice(0, max[n]).map((f, i, da) => { const frei = [0, 62, 38, 26, 20][n], w = ((-90 + frei + ((i + [0, 0.5, 0.25, 0.75, 0.5][n]) / da.length) * (360 - 2 * frei)) * Math.PI) / 180, r = [0, 15.5, 26.5, 36.5, 46][n]; return h('button.kopf-im-kreis', { key: f.id, type: 'button', 'aria-label': `${text(f.name, 24)}, ${KREISE[n]}`, title: text(f.name, 24), style: `left:${(50 + r * Math.cos(w)).toFixed(1)}%;top:${(50 + r * Math.sin(w)).toFixed(1)}%`, onclick: () => this.oeffnen({ art: 'figur', id: f.id }) }, this.portrait(f, 'klein')); }))),
    ringe.some((l, n) => l.length > max[n]) && h('p.leise', null, 'Nicht alle passen ins Bild, die Liste zeigt jeden.'),
    h('p.leise', null, 'Wer weiter innen steht, wechselt seltener die Seite. Wenn doch, richtet es mehr an. Tippe jemanden an, um etwas zu ändern.'));
  }

  gefangenTeil(id, g) {
    const wer = this.figur(id) ?? this.imp.haft?.find?.((x) => x.id === id), rest = Number.isFinite(g.bis) && Number.isFinite(this.imp.zeit) ? g.bis - this.imp.zeit : 0;
    return h('section.gefangen', { key: `h-${id}` }, h('h3', null, ic(g.bei === 'polizei' ? 'polizei' : 'warnung'), `${text(wer?.name ?? 'Jemand von dir', 24)} ${g.bei === 'polizei' ? 'sitzt bei der Polizei' : `ist in der Hand von: ${this.besitzerName(g.bei)}`}`),
      h('p', null, `Was dort geredet wird, weißt du nicht.${rest > 0 ? ` Dir bleibt ${rest > TAG ? 'gut ein Tag' : 'weniger als ein Tag'}.` : ''}`), this.taten(this.moeglich(id).filter((a) => a.befehl !== 'auftrag'), id));
  }

  auftraegeAnsicht() {
    const l = this.imp.auftraege ?? [];
    return { titel: 'Ziele', zeichen: 'auftrag', inhalt: [
      l.map((a) => h('article.ziel', { key: a.id, klasse: a.fertig ? 'fertig' : '' }, a.sprecher !== undefined && h('p.sprecher', { key: 's' }, this.portrait(FIGUREN[a.sprecher] ? { art: 'passant', ...FIGUREN[a.sprecher] } : this.imp.ich, 'klein'), h('b', null, FIGUREN[a.sprecher]?.name ?? 'Du denkst dir')), h('h3', null, a.fertig && ic('ok'), text(a.titel, 80)), h('p', null, text(a.text, 300)), !a.fertig && this.balken(a.fortschritt, 'Fortschritt'))),
      !l.length && h('p.leise', { key: 'n' }, 'Gerade gibt es nichts Bestimmtes zu tun.'),
      this.verlauf.length > 0 && [h('h3', { key: 'vh' }, 'Zuletzt passiert'), h('ul.verlauf', { key: 'v' }, this.verlauf.slice(0, 15).map((m) => h('li', { key: m.id, klasse: m.art }, m.text)))],
    ] };
  }

  besitzAnsicht(b) {
    const g = this.bauten(), log = this.imp.logistik, laster = this.meineLaster(), plaene = log?.fahrplaene ?? [];
    const summe = g.reduce((s, [id, x]) => { const i = x.fertigIn > 0 || x.schaden > 0.5 ? { einnahme: 0, waesche: 0 } : this.bauinfo(id, x.art, x.stufe); return { e: s.e + i.einnahme, w: s.w + i.waesche }; }, { e: 0, w: 0 });
    const seite = b.seite ?? 'haus', lager = laster.length > 0 || this.lagerplaetze().length > 0, felder = this.felder();
    return { titel: 'Besitz', zeichen: 'besitz', inhalt: [
      this.wahl('Bereich', { haus: 'Gebäude', laster: 'Fahrzeuge', ...(lager && { plan: 'Fahrplan' }), ...(felder.length && { feld: 'Felder' }) }, seite, (w) => { b.seite = w; }),
      seite === 'haus' && [
        this.haeuser().length > 0 && h('div.liste', { key: 'hl' }, this.haeuser().map((id) => { const x = this.imp.haeuser.get(id); return h('button.zeile', { key: id, type: 'button', onclick: () => this.oeffnen({ art: 'ort', id }) }, h('span.ortzeichen', null, ic(x.zuhause ? 'versteck' : 'wohnhaus')), h('span.text', null, h('b', null, this.hausName(this.haus(id))), h('small', null, x.zuhause ? 'Hier wohnst du' : eigen(NUTZUNGEN, x.nutzung) ?? 'Steht leer'))); })),
        this.kundschaftListe(),
        this.karte().tueren?.some((t) => t.kaeuflich) && this.knopf('wohnhaus', 'Häuser zu verkaufen', () => this.oeffnen({ art: 'karte', filter: { kaufen: true } }), { klasse: 'breit' }),
        g.length > 0 && h('p.summe', { key: 's' }, h('span', null, `Bringt ${dollar(summe.e)} am Tag`), h('b', null, `wäscht ${dollar(summe.w)}`)),
        h('div.liste', { key: 'l' }, g.map(([id, x]) => h('button.zeile', { key: id, type: 'button', onclick: () => this.oeffnen({ art: 'platz', id }) }, this.bauBild(x.art), h('span.text', null, h('b', null, this.ortName(id)), h('small', null, x.fertigIn > 0 ? `Im Bau, noch ${dauer(x.fertigIn)}` : MIT_LAGER.has(x.art) && log ? `Stufe ${x.stufe}, ${gewicht(log.bestand?.get(id))}` : `Stufe ${x.stufe}`)), x.schaden > 0.05 && h('span.plakette.schlecht', { key: 'p' }, 'Beschädigt')))),
        !g.length && h('p.leise', { key: 'n' }, 'Noch nichts gebaut. Leere Bauplätze stehen auf der Karte. Du brauchst dafür Geld auf der Bank.'), !g.length && this.knopf('karte', 'Bauplätze zeigen', () => this.oeffnen({ art: 'karte', filter: { kaufen: true } }), { klasse: 'breit' })],
      seite === 'laster' && [h('h3', { key: 'hl' }, `Laster (${laster.filter((f) => f.art !== 'auto').length})`), this.lasterListe(laster.filter((f) => f.art !== 'auto')), laster.some((f) => f.art === 'auto') && [h('h3', { key: 'ha' }, 'Autos'), h('div', { key: 'al' }, this.lasterListe(laster.filter((f) => f.art === 'auto')))], laster.length ? this.lasterSchutzTeil() : h('p.leise', { key: 'n' }, 'Laster kaufst du in deinem Lager.'), h('h3', { key: 'hb' }, `Boote (${this.boote().length})`), this.bootTeil(), h('h3', { key: 'hf' }, 'Flugzeuge'), this.flugTeil()],
      seite === 'feld' && [Object.entries(this.markt.rohware ?? {}).filter(([, n]) => n >= 1).map(([k, n]) => h('p.summe', { key: `fr-${k}` }, h('span', null, `Rohware fürs Labor, ${text(KARTEN[k]?.name ?? k, 24)}`), h('b', null, gewicht(n)))),
        h('div.liste', { key: 'fl' }, felder.map(([id, f]) => h('button.zeile', { key: id, type: 'button', onclick: () => this.oeffnen({ art: 'ort', id }) }, h('span.ortzeichen', null, ic('baum')), h('span.text', null, h('b', null, this.feldName(id)), this.balken(f.reife || 0, 'Reife')), f.zustand === 'reif' ? h('span.plakette.gut', { key: 'p' }, 'Reif') : (f.bedarf?.wasser ?? 1) < 0.3 && h('span.plakette.schlecht', { key: 'p' }, 'Trocken')))),
        (this.markt.fluege ?? []).map((x, n) => h('p.wissen', { key: `f${n}` }, ic('flugzeug'), h('span', null, `${gewicht(x.menge)} ab ${text(KARTEN[x.von]?.name ?? 'Ausland', 24)}, ${x.ab > 0 ? `Abflug in ${dauer(x.ab)}` : `da in ${dauer(x.rest)}`}`)))],
      seite === 'plan' && [
        plaene.map((p) => h('div.zeile', { key: p.id }, h('span.ortzeichen', null, ic('uhr')), h('span.text', null, h('b', null, `Ab ${this.ortName(p.von)}`), h('small', null, `nach ${p.nach.map((n) => this.ortName(n)).join(', ')}. Alle ${Math.round(p.abstand)} s${p.verteilt ? ', wechselnde Wege' : ''}`)), h('button.rund', { type: 'button', 'aria-label': 'Fahrplan löschen', onclick: () => this.tun('fahrplanLoeschen', { id: p.id }) }, ic('zu')))),
        this.planBauen(b)],
    ] };
  }

  planBauen(b) {
    const lager = this.lagerplaetze(), quellen = [...new Set(['flugplatz', ...this.hallen().map((x) => x.id)]), ...(this.imp.bauten?.get('b_flug')?.besitzer === 'ich' ? ['b_flug'] : [])];
    if (!lager.length) return h('p.leise', { key: 'pn' }, 'Für einen Fahrplan brauchst du ein eigenes Lager als Ziel.');
    const p = (b.neu ??= { von: quellen[0], nach: new Set(lager), abstand: 60, verteilt: true });
    return h('fieldset', { key: 'pb' }, h('legend', null, 'Neuer Fahrplan'),
      this.wahl('Von', Object.fromEntries(quellen.map((q) => [q, this.ortName(q)])), p.von, (w) => { p.von = w; }),
      h('p.leise', null, 'Verteilen auf'), lager.map((id) => this.haken(this.ortName(id), p.nach.has(id), (an) => { if (an) p.nach.add(id); else p.nach.delete(id); })),
      this.zaehler('Alle', p.abstand, { min: 20, max: 600, schritt: 20, einheit: 's' }, (w) => { p.abstand = w; }), this.haken('Wechselnde Wege (langsamer, fällt weniger auf)', p.verteilt, (w) => { p.verteilt = w; }),
      this.knopf('ok', 'Fahrplan anlegen', () => this.tun('fahrplan', { von: p.von, nach: [...p.nach], abstand: p.abstand, verteilt: p.verteilt }), { klasse: 'haupt breit' }));
  }

  wegeAnsicht() {
    const g = this.imp.gunst ?? {};
    return { titel: 'Wege', zeichen: 'boot', inhalt: [
      h('h3', { key: 'hb' }, 'Boote'), this.bootTeil(), h('h3', { key: 'hf' }, 'Flugzeuge'), this.flugTeil(),
      h('h3', { key: 'h' }, 'Wer gerade wegschaut'), h('div.liste', { key: 'g' }, [['polizei', 'polizei', 'Polizei'], ['militaer', 'kaserne', 'Militär'], ['politik', 'rathaus', 'Politik']].map(([id, z, n]) => h('div.zeile', { key: id }, h('span.ortzeichen', null, ic(z)), h('span.text', null, h('b', null, n), h('small', null, g[id] > 0 ? (g[id] > 10 ? `noch ${dauer(g[id])}` : 'steht auf deiner Seite') : 'nicht bezahlt'))))),
    ] };
  }

  // ----- Wissen -----

  gehoertAnsicht(b) {
    const inf = [...(this.imp.spitzel?.informanten ?? [])], l = [...this.wissen()].sort((x, y) => y.zeit - x.zeit).slice(0, 60);
    const nach = new Map();
    for (const w of l) nach.set(w.viertel ?? '', [...(nach.get(w.viertel ?? '') ?? []), w]);
    return { titel: 'Gehört', zeichen: 'ohr', klasse: 'notizen', inhalt: [
      inf.length > 0 && this.wahl('Bereich', { zettel: 'Notizen', leute: `Informanten (${inf.length})` }, b.seite ?? 'zettel', (w) => { b.seite = w; }),
      b.seite === 'leute' ? h('div.liste', { key: 'i' }, inf.map(([id, i]) => { const f = this.figur(id); return h('button.zeile', { key: id, type: 'button', onclick: () => f && this.oeffnen({ art: 'figur', id }) }, f ? this.portrait(f, 'klein') : h('span.ortzeichen', null, ic('ohr')), h('span.text', null, h('b', null, text(f?.name ?? i.rolle, 24)), h('small', null, `${this.viertelName(i.viertel)}, ${dollar(i.lohnProTag)} am Tag. ${i.treffer || i.fehler ? `Stimmte ${i.treffer} mal, ${i.fehler} mal nicht` : 'Noch nichts geprüft'}`))); }))
        : [...nach].map(([v, zeilen]) => h('section.notiz', { key: v || 'stadt' }, h('h3', null, v ? this.viertelName(v) : 'In der Stadt'), zeilen.map((w) => h('p.wissen', { key: w.id, klasse: w.bestaetigt === false ? 'falsch' : w.bestaetigt ? 'wahr' : '' }, ic(THEMEN[w.thema]?.[0] ?? 'ohr'), h('span', null, h('span', null, text(w.text, 220)), h('small', null, `${this.quelle(w)}, ${this.alter(w.zeit)}${w.bestaetigt ? '. Hat gestimmt' : w.bestaetigt === false ? '. War falsch' : ''}`), w.bestaetigt == null && this.vergleichZeile(w)))))),
      !l.length && b.seite !== 'leute' && h('p.leise', { key: 'n' }, 'Noch nichts. Frag Leute auf der Straße, sie wissen manchmal mehr, als sie zeigen.'),
    ] };
  }

  vergleichZeile(w) {
    const v = this.imp.spitzel?.vergleich?.(w.id), ja = v?.dafuer.filter((x) => x.unabhaengig).length, gegen = v?.dagegen.length;
    return (ja > 0 || gegen > 0) && h('small.vergleich', { key: 'v' }, [ja > 0 && `${ja === 1 ? 'Noch jemand sagt' : `${ja} andere sagen`} dasselbe`, gegen > 0 && `${gegen === 1 ? 'Einer widerspricht' : `${gegen} widersprechen`}`].filter(Boolean).join('. '));
  }

  quelle(w) { const name = text(w.quelle ?? 'Jemand', 40); return /^sender:/.test(w.von ?? '') ? name : `${name} ${SICHER[klemmen(w.sicherheit || 1, 1, 3)]}`; }

  radioAnsicht() {
    const setzen = (mehr) => { Object.assign(this.radio, mehr); this.merken('radio', this.radio); this.malen(); };
    const m = this.sendung(this.radio.sender), alt = this.gesendet(this.radio.sender).slice(1, 12);
    return { titel: 'Radio', zeichen: 'radio', inhalt: [
      this.wahl('Sender', SENDERNAMEN, this.radio.sender, (sender) => setzen({ sender })),
      h('blockquote', { key: 'm' }, m ? `„${text(m.text, 240)}“` : 'Gerade läuft nur Musik.'),
      this.knopf(this.radio.stumm ? 'laut' : 'stumm', this.radio.stumm ? 'Wieder einschalten' : 'Radio ausschalten', () => setzen({ stumm: !this.radio.stumm }), { klasse: 'breit' }),
      alt.length > 0 && [h('h3', { key: 'h' }, 'Vorhin gesendet'), h('ul.verlauf', { key: 'v' }, alt.map((w) => h('li', { key: w.id }, text(w.text, 200), h('small', null, ` ${this.alter(w.zeit)}`))))],
      h('p.leise', { key: 'h2' }, 'Das Radio erzählt viel. Nicht alles stimmt.'),
    ] };
  }

  /** Eigener Preis im Viertel. Zahlen der anderen kennt man nicht, nur den eigenen Zulauf. */
  preisTeil(v, immer = false) {
    const m = this.markt, laeuft = this.leute().some((f) => f.auftrag?.viertel === v), preis = m?.preise?.get?.(v);
    if (!m || (!immer && !laeuft && !(m.kunden?.get?.(v)?.ich > 0)) || !(preis > 0)) return null;
    const l = this.kundenlauf?.get(v) ?? [], max = Math.max(1, ...l), jetzt = l.at(-1) ?? 0, vorher = l.at(-6) ?? l[0] ?? 0;
    const wort = m.stimmen?.get?.(v)?.text ?? (jetzt < 1 && vorher < 1 ? 'Hier hast du noch keine Stammkunden.' : jetzt < vorher * 0.9 ? 'Kunden bleiben weg. Zu teuer, oder es war keine Ware da.' : jetzt > vorher * 1.1 ? 'Es spricht sich herum, immer mehr kommen.' : 'Die Leute kommen wie gewohnt.');
    return h('div.preisteil', { key: 'preis' }, this.zaehler('Dein Preis', Math.round(preis), { min: 1, max: 500, schritt: 1, einheit: '$' }, (w) => this.tun('preisSetzen', { viertel: v, preis: w })),
      m.selbst?.has?.(v) && this.knopf('leute', 'Dealer sollen den Preis selbst finden', () => this.tun('preisSetzen', { viertel: v, auto: true }), { klasse: 'breit' }),
      l.length > 1 && h('svg.trend', { key: 't', viewBox: '0 0 100 30', preserveAspectRatio: 'none', role: 'img', 'aria-label': `Deine Kunden, zuletzt ${n0(jetzt)}` }, h('polyline', { points: l.map((n, i) => `${((i / (l.length - 1)) * 100).toFixed(1)},${(28 - (n / max) * 25).toFixed(1)}` ).join(' ') })), h('p', null, h('b', null, `${n0(jetzt)} Kunden. `), text(wort, 120)), m.gehoert?.get?.(v) && h('p.leise', { key: 'g' }, `${text(m.gehoert.get(v).text, 140)} (${this.alter(m.gehoert.get(v).zeit)})`), this.zustaendigZeile(v));
  }

  rivalenAnsicht() {
    const r = this.imp.rivalen, gebiete = [...this.imp.gebiete.values()], haltung = { feindlich: 'Feindselig', gespannt: 'Angespannt', neutral: 'Abwartend', freundlich: 'Freundlich' };
    const liste = [['ich', { name: 'Du' }], ...(r?.gruppen ?? new Map([['vipern', BANDEN], ['krone', BANDEN]].map(([id]) => [id, { name: BANDEN[id], aktiv: true }])))].filter(([, g]) => g.aktiv !== false);
    for (const s of this.netz.spieler) liste.push([s.id, { name: text(s.name, 16), spieler: true }]);
    const zahl = (id, g) => gebiete.filter((x) => x.besitzer === id || (g.spieler && x.besitzer === g.name)).length, max = Math.max(1, ...liste.map(([id, g]) => zahl(id, g)));
    const bund = r?.buendnis, dabei = bund && (bund.mitglieder?.includes('ich') || bund.gegen === 'ich');
    return { titel: 'Rivalen', zeichen: 'rivalen', inhalt: [
      dabei && h('p.warnzeile', { key: 'b' }, ic('rivalen'), bund.gegen === 'ich' ? `Gegen dich haben sich zusammengetan: ${bund.mitglieder.map((m) => this.besitzerName(m)).join(', ')}.` : `Du bist im Bündnis gegen ${this.besitzerName(bund.gegen)}.`),
      liste.map(([id, g]) => h('article.rivale', { key: id, klasse: this.besitzerKlasse(id) }, h('h3', null, h('i.fahne', {}), text(g.name, 20)), this.balken(zahl(id, g) / max, 'Viertel'), h('small', null, `${zahl(id, g)} Viertel${g.haltung ? `. ${eigen(haltung, g.haltung) ?? text(g.haltung, 40)}` : ''}${g.frieden > 0 ? `. Frieden noch ${dauer(g.frieden)}` : ''}`),
        g.bekannt && g.plan && h('p.wissen', { key: 'p' }, ic('ohr'), h('span', null, `Man hört: ${text(g.plan, 120)}`)), id !== 'ich' && !g.spieler && this.taten(this.moeglich(id), id))),
      this.moeglich('klub').filter((a) => /^buendnis(Bei|Ver)/.test(a.befehl)).map((a) => this.tat(a, 'klub')),
    ] };
  }

  // ----- Mitspieler -----

  sprechfeld(name, schluessel) {
    const senden = () => { const t = (this.eingabe[schluessel] ?? '').trim().slice(0, 160); if (!t) return; this.eingabe[schluessel] = ''; if (this.r.rufen) this.r.rufen(t); else this.tun('sagen', { text: t }); this.malen(); };
    return h('form.sprechen', { key: `sp-${schluessel}`, onsubmit: (e) => { e.preventDefault(); senden(); } }, h('input', { type: 'text', maxlength: '160', autocomplete: 'off', 'aria-label': name, placeholder: 'Was sagst du?', value: this.eingabe[schluessel] ?? '', oninput: (e) => { this.eingabe[schluessel] = e.target.value; } }), h('button.knopf.haupt', { type: 'submit' }, ic('reden'), h('span', null, 'Sagen')));
  }

  redenAnsicht() {
    const l = this.netz.spieler, nah = l.filter((s) => s.nah);
    return { titel: 'Reden', zeichen: 'reden', inhalt: [
      h('p.spruch', { key: 's' }, nah.length ? `Es hören dich: ${nah.map((s) => text(s.name, 12)).join(', ')}.` : 'Niemand ist nah genug. Geh hin oder schick jemanden mit einer Nachricht.'),
      this.sprechfeld('Laut sagen', 'k'),
      h('h3', { key: 'h' }, 'In der Stadt'),
      h('div.liste', { key: 'l' }, l.map((s) => { const f = [...(this.imp.fremde?.get(s.id)?.figuren ?? [])].find((x) => x.art === 'spieler'); return h('div.zeile', { key: s.id }, h('span.ortzeichen', null, ic('klan')), h('span.text', null, h('b', null, text(s.name, 16)), h('small', null, `${s.klan ? `Klan ${text(s.klan, 16)}, ` : ''}${s.nah ? 'in Hörweite' : 'irgendwo in der Stadt'}`)), this.leute().length > 0 && h('button.klein', { type: 'button', onclick: () => this.oeffnen({ art: 'wer', handlung: 'reden', ziel: { figur: f?.id ?? s.id } }) }, ic('bote'), 'Boten schicken')); })),
    ] };
  }

  klanAnsicht() {
    const mein = this.imp.klan ?? null, mit = this.netz.spieler.filter((s) => mein && s.klan === mein), andere = [...new Set(this.netz.spieler.map((s) => s.klan).filter((k) => k && k !== mein))];
    const gehen = (name) => { if (name === null || name.trim()) this.tun('klan', { name: name === null ? null : name.trim().slice(0, 16) }); };
    return { titel: 'Klan', zeichen: 'klan', inhalt: mein ? [
      h('p.satz', { key: 's' }, `Du gehörst zu ${text(mein, 16)}.`), h('p', { key: 'm' }, mit.length ? `Dabei: ${mit.map((s) => text(s.name, 12)).join(', ')}.` : 'Noch bist du allein. Andere treten bei, indem sie denselben Namen eingeben.'),
      this.knopf('entlassen', this.sicher === 'klan' ? 'Wirklich verlassen?' : 'Klan verlassen', () => { if (this.sicher !== 'klan') { this.sicher = 'klan'; return this.malen(); } this.sicher = null; gehen(null); }, { klasse: 'breit' }),
    ] : [
      h('p', { key: 'p' }, 'Leute im selben Klan greifen sich nicht an. Verraten können sie sich trotzdem.'),
      andere.map((k) => this.knopf('klan', `${text(k, 16)} beitreten`, () => gehen(k), { klasse: 'breit' })),
      h('form.sprechen', { key: 'f', onsubmit: (e) => { e.preventDefault(); gehen(this.eingabe.klan ?? ''); } }, h('input', { type: 'text', maxlength: '16', autocomplete: 'off', 'aria-label': 'Name des Klans', placeholder: 'Name des Klans', value: this.eingabe.klan ?? '', oninput: (e) => { this.eingabe.klan = e.target.value; } }), h('button.knopf.haupt', { type: 'submit' }, h('span', null, 'Gründen'))),
    ] };
  }

  entscheidungAnsicht() {
    const e = this.imp.entscheidung;
    if (!e) return { titel: 'Erledigt', zeichen: 'telegramm', inhalt: h('p', null, 'Hier gibt es nichts mehr zu entscheiden.') };
    return { titel: text(e.titel, 60), zeichen: 'telegramm', klasse: 'telegrammblatt', inhalt: [
      h('div.telegramm-text', { key: 't' }, e.bild && /^[a-z_]+$/.test(e.bild) && this.portrait({ aussehen: e.bild, art: 'passant' }), h('p', null, text(e.text, 600))),
      h('div.taten', { key: 'w' }, (e.wahl ?? []).map((w, i) => h('button.tat', { key: i, type: 'button', onclick: () => { const { id } = e; if (this.tun('entscheiden', { wahl: i }).ok !== false && (this.imp.entscheidung?.id !== id || !this.imp.entscheidung)) this.zurueckMitAntwort(); } }, h('span.nummer', null, i + 1), h('span', null, h('b', null, text(w.text, 140))), w.preis > 0 && h('span.preis', { klasse: w.zahlart === 'bank' ? 'bank' : 'bar' }, ic(w.zahlart === 'bank' ? 'bank' : 'bar'), dollar(w.preis))))),
    ] };
  }

  hilfeAnsicht() {
    const z = (zeichen, titel, t) => h('div.hilfezeile', { key: titel }, ic(zeichen), h('p', null, h('b', null, `${titel}${titel.endsWith('?') ? '' : '.'} `), t)), finger = matchMedia('(pointer: coarse)').matches;
    return { titel: 'So geht es', zeichen: 'hilfe', inhalt: [
      this.knopf('film', 'Anleitung mit Bildern', () => import('../start/anleitung.js').then((m) => m.anleitungZeigen()).catch(() => {}), { klasse: 'haupt breit' }),
      z('folgen', 'Laufen', finger ? 'Kreis unten links.' : 'W A S D oder Pfeiltasten.'),
      z('leute', 'Losschicken', 'Person antippen, Losschicken, Ort wählen.'),
      z('bank', 'Bank', 'Macht Bargeld sauber. Häuser, Autos und Aktien gibt es nur dafür.'),
      z('pistole', 'Wie wehre ich mich?', `Kauf eine Waffe im Angelladen. ${finger ? 'Zieh den roten Knopf zum Gegner und lass los' : 'Ziel mit der Maus, schieß mit der Leertaste'}. Heuere Beschützer an und lass sie mitkommen. Oder geh weg.`),
      z('fahndung', 'Polizei', 'Geh aus dem Viertel, bis die Striche oben verschwinden.'),
    ] };
  }

  // ----- Kleine Eingaben -----

  mengeAnsicht(b) {
    const ende = b.stufen ? b.stufen.at(-1) : Math.max(0, Math.floor(b.max || 0)), min = Math.min(ende, b.min ?? 0);
    b.wert = klemmen(b.wert, min, ende);
    return { titel: text(b.titel, 60), zeichen: b.einheit === '$' ? 'geld' : 'ware', klasse: 'niedrig', inhalt: [
      this.schieber(b.stueck > 0 ? 'Menge' : 'Wie viel?', b.wert, { min, max: ende, schritt: b.schritt, einheit: b.einheit, stueckpreis: b.stueck, etwa: b.etwa, grund: b.grund, stufen: b.stufen }, (w) => { b.wert = w; }),
      !b.stufen && ende > 3 && h('div.reihe', { key: 'q' }, [['Hälfte', 0.5], ['Alles', 1]].map(([n, x]) => this.knopf(null, n, () => { b.wert = Math.max(min, Math.floor(ende * x)); this.malen(); }))),
      b.hinweis && h('p.leise', { key: 'h' }, b.hinweis),
    ], fuss: this.knopf('ok', b.stueck > 0 ? 'Kaufen' : b.knopf ?? 'Machen', () => { if (b.wert > 0) b.fertig(b.wert); else { this.antworten(b.max > 0 ? 'Stell zuerst eine Menge ein.' : b.grund ?? 'Hier ist nichts.'); this.malen(); } }, { klasse: 'haupt breit' }) };
  }

  lagernAnsicht(b) {
    return { titel: text(b.titel, 60), zeichen: 'versteck', klasse: 'niedrig', inhalt: [
      this.schieber('Geld', b.geld, { max: b.geldMax, einheit: '$', grund: 'Alles Geld.' }, (w) => { b.geld = w; }), this.schieber('Ware', b.ware, { max: b.wareMax, grund: 'Alle Ware.' }, (w) => { b.ware = w; }),
    ], fuss: this.knopf('ok', 'Machen', () => b.fertig({ geld: b.geld, ware: b.ware }), { klasse: 'haupt breit' }) };
  }

  // ---------- Karte ----------

  /** Polizei, Rivalen und Mitspieler: nur, was jemand gemeldet hat. Je älter, desto blasser. */
  sichtungen(kid) {
    const { zeit = 0 } = this.imp;
    return [...(this.imp.sichtungen ?? [])].filter(([, x]) => x && x.karte === kid && Number.isFinite(x.x + x.y)).map(([id, x]) => ({ ...x, id, alt: Math.max(0, x.zeit > 1e11 ? (Date.now() - x.zeit) / 1000 : zeit - x.zeit) })).filter((x) => x.alt < SICHTUNG_BIS).map((x) => ({ ...x, blass: Math.max(0.25, 1 - x.alt / SICHTUNG_BIS) }));
  }

  /** Wem ein fremdes Gebäude gehört, sieht man nur in Vierteln, die man kennt. */
  sichtbarerBesitzer(besitzer, viertel) { return besitzer === 'ich' || (besitzer != null && this.kennt(viertel)) ? besitzer : null; }

  karteAnsicht(b) {
    const k = this.karte(), kid = this.karteId(), W = k.breite * FELD, H = k.hoehe * FELD, { imp } = this, { ich } = imp;
    const { modus } = b, m = this.kartenmass(b, W, H), { skala } = m;
    // Alles, was ein Zeichen bekommt, mit Gruppe. `fest` bleibt immer einzeln stehen.
    const roh = [], dazu = (gruppe, art, id, x, y, klasse, zeichen, name, fest) => roh.push({ gruppe, art, id, x, y, klasse, zeichen, name, fest });
    for (const p of k.bauplaetze ?? []) {
      const g = kid === 'stadt' ? imp.bauten?.get(p.id) : null, wer = this.sichtbarerBesitzer(g?.besitzer, p.viertel);
      if (g?.art && !wer) continue;
      dazu(g?.art ? 'besitz' : 'kaufen', 'platz', p.id, p.x, p.y - 60, `platz ${g?.art ? this.besitzerKlasse(wer) : 'leer'}`, g?.art ? (Object.hasOwn(Z, g.art) ? g.art : 'wohnhaus') : null, this.ortName(p.id));
    }
    for (const t of k.tueren ?? []) {
      const x = imp.haeuser?.get?.(t.id), mein = this.meinHaus(t.id);
      if (mein && !x.zuhause) dazu('besitz', 'haus', t.id, t.x, t.y - 40, 'platz ich', 'wohnhaus', this.hausName(t));
      else if (!mein && t.kaeuflich && x?.besitzer == null) dazu('kaufen', 'haus', t.id, t.x, t.y - 40, 'platz kauf', 'wohnhaus', `Zu verkaufen: ${this.hausName(t)}`);
    }
    for (const x of this.hallen()) dazu('besitz', 'ort', x.id, x.x, x.y - 40, `ort halle ${x.ware >= 1 ? 'voll' : ''}`, 'lager', x.name, true);
    for (const l of imp.loecher ?? []) if (l.karte === kid) dazu('besitz', 'ort', l.id, l.x, l.y - 20, 'ort', 'geld', `Vergraben: ${dollar(l.geld)}`, true);
    const lokale = new Set((k.lokale ?? []).map((l) => l.id));
    const heim = this.zuhause();
    if (heim) dazu('wichtig', 'ort', 'versteck', heim.x, heim.y - 40, 'ort heim', 'versteck', this.ortName('versteck'), true);
    for (const [id, o] of Object.entries(k.orte)) if (id !== 'versteck' && !this.halle(id)) dazu(lokale.has(id) ? 'lokale' : 'wichtig', 'ort', id, o.x, o.y - 40, 'ort', (ORTE[id] ?? ORTE[ortsart(id)])?.[0] ?? 'ziel', o.name);
    for (const f of k.felder ?? []) { const wer = this.sichtbarerBesitzer(this.feld(f.id)?.besitzer, f.viertel); dazu(wer ? 'besitz' : 'kaufen', 'ort', f.id, f.x, f.y - 40, `platz ${wer ? this.besitzerKlasse(wer) : 'leer'}`, wer === 'ich' ? 'baum' : null, this.feldName(f.id)); }
    for (const f of this.leute()) if (f.karte === ich.karte && !this.istBote(f)) { const not = (this.problem(f)?.[0] ?? 0) >= 70; dazu('leute', 'figur', f.id, f.x, f.y, `figur art-${f.art} ${not ? 'not' : ''}`, null, f.name, not); }
    if (kid === 'stadt') for (const f of this.meineLaster()) dazu('leute', 'fahrzeug', f.id, f.x, f.y, `laster ${f.warnung > 0 ? 'not' : ''}`, 'laster', FAHRZEUGE[f.art], true);
    for (const a of imp.fahren?.autos?.values() ?? []) if (a !== imp.fahren.auto && a.karte === ich.karte) dazu('leute', 'ort', a.id, a.x, a.y, 'auto', 'auto', 'Dein Auto', true);

    const namen = this.gebiete().map((v) => this.viertelSchild(v, skala)), gewaehlt = (p) => b.wahl?.art === p.art && b.wahl.id === p.id;
    const da = Object.keys(KARTENGRUPPEN).filter((g) => roh.some((p) => p.gruppe === g)), an = (g) => b.filter?.[g] ?? (modus ? g !== 'kaufen' : this.kartenfilter[g] ?? (g !== 'kaufen' || kid !== 'stadt'));
    const punkte = b.punkte = this.haeufen(roh.filter((p) => p.fest || gewaehlt(p) || an(p.gruppe)).map((p) => ({ ...p, ...ausweichen(p.x * skala, p.y * skala, p.art === 'haus' || p.klasse.startsWith('platz') ? 13 : 18, namen), fest: p.fest || gewaehlt(p) })).filter((p) => p.fest || !p.zu));
    const pos = (x, y) => `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px`, bei = (x, y) => { const q = ausweichen(x * skala, y * skala, 18, namen); return pos(q.px, q.py); };
    const marken = punkte.map((p) => h('button.marke-karte', { key: `${p.art}-${p.id}`, type: 'button', tabindex: ['platz', 'haus'].includes(p.art) ? '-1' : null, klasse: `${p.klasse} ${gewaehlt(p) ? 'gewaehlt' : ''}`, style: pos(p.px, p.py), 'aria-label': p.name, title: p.name, onclick: (e) => { if (e.detail === 0) this.karteGetippt(b, p); } }, this.markenbild(p), p.teile && h('b', null, p.teile.length)));
    for (const r of imp.fahren?.radar ?? []) marken.push(h('span.marke-karte.blitzer', { key: `r-${r.x}-${r.y}`, style: bei(r.x, r.y), title: 'Bekannte Radarfalle' }, ic('blitzer')));
    for (const w of this.wissen()) if (w.ort && Number.isFinite(w.ort.x) && w.bestaetigt !== false && !['radar', 'hitze'].includes(w.thema)) marken.push(h('span.marke-karte.gehoert', { key: `w-${w.id}`, style: bei(w.ort.x, w.ort.y), title: `${text(w.text, 100)} (${this.alter(w.zeit)})` }, ic(THEMEN[w.thema]?.[0] ?? 'ohr')));
    for (const x of this.sichtungen(kid)) { const [zeichen, name] = eigen(SICHTUNGEN, x.art) ?? ['auge', 'Jemand']; marken.push(h('span.marke-karte.streife', { key: `s-${x.id}`, style: `${bei(x.x, x.y)};opacity:${x.blass.toFixed(2)}`, title: `${name}, ${this.alter(x.zeit)}${x.quelle ? `, gemeldet: ${text(x.quelle, 30)}` : ''}` }, ic(zeichen))); }
    marken.push(h('span.marke-karte.ich', { key: 'ich', style: pos(ich.x * skala, ich.y * skala), title: 'Du' }, this.kopfteil(ich)));

    // Namen unter den Köpfen, sobald man nah genug ist und keiner den anderen überdeckt
    if (skala >= m.anfang * 0.99) {
      const belegt = [...namen, ...punkte.filter((p) => p.leute || p.art === 'figur').map((p) => ({ x0: p.px - 15, x1: p.px + 15, y0: p.py - 15, y1: p.py + 15 }))], frei = (s) => !belegt.some((q) => s.x0 < q.x1 && s.x1 > q.x0 && s.y0 < q.y1 && s.y1 > q.y0);
      for (const p of punkte) {
        const leute = p.art === 'figur' ? [p] : p.leute && p.teile ? p.teile : null;
        if (!leute) continue;
        const name = `${text(leute[0].name, 14)}${leute.length > 1 ? ` +${leute.length - 1}` : ''}`, w = name.length * 3.9 + 5, s = [20, -36].map((y) => ({ x0: p.px - w, x1: p.px + w, y0: p.py + y, y1: p.py + y + 17 })).find(frei);
        if (!s) continue;
        belegt.push(s);
        marken.push(h('span.kartenname', { key: `name-${p.id}`, style: pos(p.px, s.y0) }, name));
      }
    }

    const viertel = namen.map(({ v, besitzer }) => h('div.viertel', { key: v.id, klasse: `${besitzer} ${b.wahl?.id === v.id ? 'gewaehlt' : ''}`, style: `${pos(v.x * skala, v.y * skala)};width:${(v.b * skala).toFixed(1)}px;height:${(v.h * skala).toFixed(1)}px` }));
    const schilder = namen.map((n) => h('div.viertelname', { key: `n-${n.v.id}`, style: `${pos(n.mx, n.my)};font-size:${n.schrift.toFixed(1)}px` }, h('span', null, n.zeilen.map((z) => h('span', null, z))), n.wem && h('small.wem', { klasse: n.besitzer }, n.wem), n.hitze && h('i.hitze', { klasse: `h${n.hitze.wert}` }, this.hitzeWort(n.hitze.wert))));
    const stopps = (b.weg?.schritte ?? []).map((s, i) => ({ i, p: this.schrittPunkt(s.ziel) })).filter((s) => s.p);
    for (const { i, p } of stopps) { const gleich = stopps.filter((s) => s.i < i && Math.hypot(s.p.x - p.x, s.p.y - p.y) * skala < 20).length; marken.push(h('span.marke-karte.stopp', { key: `stopp-${i}`, style: pos(p.x * skala + 16 + gleich * 20, p.y * skala - 56 * skala - 16) }, i + 1)); }
    const wege = this.meineLaster().filter((f) => f.route?.length).map((f) => h('polyline', { key: f.id, points: [{ x: f.x, y: f.y }, ...f.route].map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(' '), class: b.wahl?.id === f.id ? 'an' : '' }));
    if (stopps.length > 1) wege.push(h('polyline', { key: 'ablauf', points: [...stopps, ...(b.weg.wiederholen ? [stopps[0]] : [])].map(({ p }) => `${Math.round(p.x)},${Math.round(p.y)}`).join(' '), class: 'an', 'stroke-width': 3 / skala, style: `stroke-width:${(3 / skala).toFixed(0)};stroke-dasharray:${(8 / skala).toFixed(0)} ${(5 / skala).toFixed(0)}` }));
    const filtern = (g) => { const neu = !an(g); if (modus || b.filter && g in b.filter) b.filter = { ...b.filter, [g]: neu }; if (!modus) { this.kartenfilter[g] = neu; this.merken('kartenfilter', this.kartenfilter); } this.malen(); };
    return { titel: modus?.frage ?? k.name ?? 'Karte', zeichen: modus ? 'ziel' : 'karte', klasse: 'breit', inhalt: [
      h('div.kartenrahmen', { key: `k-${kid}` },
        da.length > 1 && h('div.kartenfilter', { key: 'filter', role: 'group', 'aria-label': 'Was die Karte zeigt' }, da.map((g) => h('button', { key: g, type: 'button', 'aria-pressed': String(!!an(g)), onclick: () => filtern(g) }, ic(KARTENGRUPPEN[g][0]), h('span', null, KARTENGRUPPEN[g][1])))),
        h('div.kartenlauf', { key: 'lauf', ref: (el) => { b.lauf = el; requestAnimationFrame(() => { if (!el.isConnected) return; const { sicht } = b; this.malen(); this.karteMitte(b, sicht); }); }, ...this.kartenGriff(b, W, H) },
          h('div.kartenblatt', { style: `width:${(W * skala).toFixed(1)}px;height:${(H * skala).toFixed(1)}px`, onclick: (e) => this.karteKlick(e, b) },
            h('canvas', { key: 'c', 'aria-hidden': 'true', ref: (el) => kartenbild(el, k, Math.min(10, Math.floor(2400 / k.breite))) }), viertel,
            h('svg.wege', { key: 'w', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, wege), marken, schilder)),
        h('div.zoom', { key: 'z' }, [['plus', 'Näher', () => this.karteZoomen(b, W, H, 1.6)], ['minus', 'Weiter weg', () => this.karteZoomen(b, W, H, 1 / 1.6)], ['folgen', 'Zu mir', () => { b.skala = Math.max(b.skala, m.anfang); this.malen(); this.karteMitte(b, imp.ich); }]].map(([z, name, los]) => h('button.rund', { key: z, type: 'button', 'aria-label': name, title: name, onclick: los }, ic(z))))),
      b.weg && b.wahl?.art !== 'haufen' ? h('div.kartendetail.weg', { key: 'd' }, b.stopp && h('button.rund', { key: 'zu', type: 'button', 'aria-label': 'Anderen Ort wählen', onclick: () => { b.stopp = null; this.malen(); } }, ic('zu')), this.wegDetail(b)) : b.wahl && h('div.kartendetail', { key: 'd' }, h('button.rund', { key: 'zu', type: 'button', 'aria-label': 'Auswahl schließen', onclick: () => { b.wahl = null; this.malen(); } }, ic('zu')), b.wahl.art === 'haufen' ? this.haufenDetail(b) : this.kartendetail(b)),
    ] };
  }

  /** skala: Bildpunkte je Weltpunkt. Die kleinste zeigt die ganze Karte, die erste etwa die eigene Nachbarschaft. */
  kartenmass(b, W, H) {
    const el = b.lauf?.isConnected ? b.lauf : null, breit = el?.clientWidth || 360, hoch = el?.clientHeight || 360;
    const min = Math.min(breit / W, hoch / H), max = Math.max(0.42, min), anfang = klemmen(Math.min(breit, hoch) / 3000, min, max);
    if (el) b.skala = klemmen(b.gemessen ? b.skala : anfang, min, max);
    else b.skala ??= anfang;
    b.gemessen ||= !!el;
    return { min, max, anfang, skala: b.skala };
  }

  /** Name in der Mitte des Viertels, klein genug, dass er hineinpasst. Zeichen weichen diesem Feld aus. */
  viertelSchild(v, skala) {
    const breit = Math.max(30, v.b * skala - 8), worte = v.name.split(' '), lang = Math.max(...worte.map((w) => w.length)), schrift = klemmen(Math.min(v.b * skala / 9, breit / (lang * 0.62)), 8.5, 16), zeilen = [];
    for (const w of worte) { const letzte = zeilen.at(-1); if (letzte && (letzte.length + w.length + 1) * schrift * 0.62 <= breit) zeilen[zeilen.length - 1] = `${letzte} ${w}`; else zeilen.push(w); }
    const hitze = v.b * skala > 80 && v.h * skala > 60 ? this.weiss('hitze', v.id) : null, mx = (v.x + v.b / 2) * skala, my = (v.y + v.h / 2) * skala;
    const wem = v.b * skala > 58 && v.id !== 'umland' ? ({ frei: 'Frei', ich: 'Deins' }[this.besitzerKlasse(this.imp.gebiete.get(v.id)?.besitzer)] ?? this.besitzerName(this.imp.gebiete.get(v.id)?.besitzer)) : null;
    const w = Math.max(hitze ? 74 : 0, Math.max(...zeilen.map((z) => z.length)) * schrift * 0.62), hoch = zeilen.length * schrift * 1.12 + (hitze ? 22 : 0) + (wem ? 16 : 0);
    return { v, zeilen, schrift, hitze, wem, mx, my, x0: mx - w / 2, x1: mx + w / 2, y0: my - hoch / 2, y1: my + hoch / 2, besitzer: v.id === 'umland' ? 'frei' : this.besitzerKlasse(this.imp.gebiete.get(v.id)?.besitzer) };
  }

  /** Was sich auf dem Schirm überdecken würde, wird ein Zeichen mit einer Zahl. */
  haeufen(l) {
    const raus = [];
    for (const p of [...l.filter((x) => x.fest), ...l.filter((x) => !x.fest)]) {
      const leute = p.art === 'figur', nah = p.fest ? null : raus.find((q) => !q.fest && leute === q.leute && Math.hypot(q.px - p.px, q.py - p.py) < (leute ? 26 : 32));
      if (nah) nah.teile.push(p); else raus.push({ ...p, leute, teile: [p] });
    }
    return raus.map(({ teile, ...p }) => (teile.length < 2 ? p : { ...p, art: 'haufen', klasse: `haufen ${p.leute ? 'figuren' : ''}`, zeichen: p.leute || teile.some((t) => t.zeichen !== p.zeichen) ? null : p.zeichen, name: `${teile.length} ${p.leute ? 'Leute' : 'Orte'} dicht beieinander`, teile }));
  }

  /** Kopf einer Person im runden Zeichen. */
  kopfteil(f) { const q = f && this.portraitQuelle(f); return q ? h('span.kopf-rund', { key: 'k' }, h('img', { key: q, src: q, alt: '', onload: scharf, onerror: () => { fehlend.add(f.aussehen); this.malen(); } })) : ic('leute'); }
  markenbild(p) { return p.leute || p.art === 'figur' ? this.kopfteil(this.figur(p.teile ? p.teile[0].id : p.id)) : p.zeichen && ic(p.zeichen); }

  haufenDetail(b) {
    const arten = b.modus?.arten;
    return h('div', { key: 'haufen' }, h('h3', null, 'Dicht beieinander'), h('div.liste', null, b.wahl.teile.filter((p) => !arten || arten.includes(p.art)).map((p) => h('button.zeile', { key: `${p.art}-${p.id}`, type: 'button', onclick: () => this.karteGetippt(b, p) }, p.art === 'figur' && this.figur(p.id) ? this.portrait(this.figur(p.id), 'klein') : h('span.ortzeichen', null, ic(p.zeichen ?? 'hammer')), h('span.text', null, h('b', null, text(p.name, 50)))))));
  }

  /** Ziehen mit der Maus, Zoomen mit Rad oder zwei Fingern. Mit einem Finger schiebt der Browser selbst. */
  kartenGriff(b, W, H) {
    const ort = (x, y) => { const q = b.lauf.getBoundingClientRect(); return [x - q.left, y - q.top]; };
    const finger = (e) => { const [p, q] = e.touches; return { weit: Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY), x: (p.clientX + q.clientX) / 2, y: (p.clientY + q.clientY) / 2 }; };
    return {
      onpointerdown: (e) => { b.gezogen = false; b.zug = e.pointerType === 'mouse' && e.button === 0 ? { x: e.clientX, y: e.clientY, l: b.lauf.scrollLeft, t: b.lauf.scrollTop } : null; },
      onpointermove: (e) => {
        const z = b.zug;
        if (!z || !b.gezogen && Math.hypot(e.clientX - z.x, e.clientY - z.y) < 5) return;
        if (!b.gezogen) { b.gezogen = true; b.lauf.setPointerCapture?.(e.pointerId); }
        b.lauf.scrollLeft = z.l + z.x - e.clientX; b.lauf.scrollTop = z.t + z.y - e.clientY;
      },
      onpointerup: () => { b.zug = null; }, onpointercancel: () => { b.zug = null; },
      onwheel: (e) => { e.preventDefault(); this.karteZoomen(b, W, H, Math.exp(-klemmen(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * 0.0025), ...ort(e.clientX, e.clientY)); },
      ontouchstart: (e) => { b.zange = e.touches.length === 2 ? finger(e) : null; },
      ontouchmove: (e) => { if (e.touches.length !== 2 || !b.zange) return; e.preventDefault(); const f = finger(e); b.gezogen = true; this.karteZoomen(b, W, H, f.weit / b.zange.weit, ...ort(f.x, f.y)); b.zange = f; },
      ontouchend: () => { b.zange = null; },
      onscroll: () => { const el = b.lauf; if (el.isConnected && b.gemessen) b.sicht = { x: (el.scrollLeft + el.clientWidth / 2) / b.skala, y: (el.scrollTop + el.clientHeight / 2) / b.skala }; },
    };
  }

  /** Der Punkt unter dem Zeiger bleibt beim Zoomen stehen. */
  karteZoomen(b, W, H, faktor, x = b.lauf.clientWidth / 2, y = b.lauf.clientHeight / 2) {
    const el = b.lauf, rand = (s) => [Math.max(0, (el.clientWidth - W * s) / 2), Math.max(0, (el.clientHeight - H * s) / 2)];
    const alt = b.skala, [ax, ay] = rand(alt), wx = (el.scrollLeft + x - ax) / alt, wy = (el.scrollTop + y - ay) / alt;
    b.skala = alt * faktor;
    this.malen();
    const [nx, ny] = rand(b.skala);
    el.scrollLeft = wx * b.skala + nx - x; el.scrollTop = wy * b.skala + ny - y;
  }

  // ----- Einen Ablauf auf der Karte bauen: Ort antippen, Handlung wählen, nächster Ort -----

  wegBauen(plan) {
    const frage = `Ablauf für ${text(this.figur(plan.figur)?.name, 18)}`;
    this.oeffnen({ art: 'karte', weg: plan, modus: { frage, arten: ['figur', 'ort', 'platz', 'viertel'], fertig: (ziel) => {
      const b = this.blatt;
      b.wahl = null; b.stopp = ziel.figur === plan.figur ? null : ziel;
      this.malen();
    } } });
  }

  /** Wo ein Schritt auf dieser Karte liegt, sonst null. */
  schrittPunkt(z) {
    if (!z) return null;
    const f = z.figur && this.figur(z.figur), v = z.viertel && this.karte().viertel.find((x) => x.id === z.viertel);
    const p = f ? (f.karte === this.karteId() ? f : null) : v ? { x: v.x + v.b / 2, y: v.y + v.h / 2 } : z.platz ? this.halle(z.platz) ?? (this.karteId() === 'stadt' ? this.platz(z.platz) : null) : this.ortPunkt(z.ort);
    return p && { x: p.x, y: p.y };
  }

  wegDetail(b) {
    const plan = b.weg, l = plan.schritte, f = this.figur(plan.figur);
    if (!f) return h('p.leise', { key: 'weg' }, 'Die Person ist nicht mehr hier.');
    if (b.stopp) {
      const nimm = (handlung, was) => { if (l.length < 12) l.push(this.vorbelegen(handlung, b.stopp, was ? { was } : {})); b.stopp = null; this.malen(); };
      const wahl = this.handlungenBei(f, b.stopp).flatMap((x) => (['holen', 'bringen'].includes(x) ? (x === 'holen' && (b.stopp.platz || this.halle(b.stopp.ort)) ? ['ware'] : ['geld', 'ware']).map((was) => [x, was, was === 'geld' ? 'geld' : 'ware', `${was === 'geld' ? 'Geld' : 'Ware'} ${x}`]) : [[x, null, HANDLUNGEN[x].zeichen, HANDLUNGEN[x].name]]));
      return h('div', { key: 'stopp' }, h('h3', null, gross(this.zielText(b.stopp))),
        wahl.length ? h('div.handlungen.klein', { key: 'w' }, wahl.map(([x, was, zeichen, name]) => h('button.handlung', { key: name, type: 'button', onclick: () => nimm(x, was) }, ic(zeichen), h('span', null, name)))) : h('p.leise', { key: 'n' }, 'Hier kann die Person nichts tun.'));
    }
    const fertig = () => {
      plan.stelle = -1;
      if (this.stapel.at(-1)?.plan === plan) return this.zurueck();
      this.stapel = this.stapel.filter((x) => !UNTERWEGS.has(x.art));
      this.zeigen({ art: 'los', plan });
    };
    return h('div', { key: 'kette' }, l.length ? h('ol.wegliste', { key: 'l' }, l.map((s, i) => h('li', { key: i }, h('b', null, i + 1), h('span', null, gross(this.schrittText(s))),
      h('button.rund', { type: 'button', 'aria-label': 'Schritt entfernen', onclick: () => { l.splice(i, 1); this.malen(); } }, ic('zu'))))) : h('p', { key: 'n' }, 'Tippe an, wo es zuerst hingeht.'),
      (l.length === 1 || l.length >= 12) && h('p.leise', { key: 'm' }, l.length < 12 ? 'Tippe den nächsten Ort an.' : 'Mehr als zwölf Schritte merkt sich niemand.'),
      l.length > 0 && !plan.anhaengen && this.haken('Danach von vorn', plan.wiederholen, (an) => { plan.wiederholen = an; }),
      l.length > 0 && h('div.reihe', { key: 'r' }, this.knopf('weiter', 'Mengen prüfen und los', fertig, { klasse: 'haupt' })));
  }

  // ----- Minikarte -----

  minikarte() {
    const knopf = document.createElement('button'), boden = document.createElement('canvas'), punkte = document.createElement('canvas');
    knopf.type = 'button'; knopf.className = 'minikarte'; knopf.setAttribute('aria-label', 'Karte öffnen'); knopf.title = 'Karte öffnen';
    knopf.append(boden, punkte);
    knopf.addEventListener('click', () => this.umschalten('karte'));
    this.mini = { knopf, boden, punkte, groesse: 0, ab: 0 };
    new ResizeObserver(() => { this.mini.groesse = knopf.clientWidth; this.mini.bild = null; this.mini.ab = 0; }).observe(knopf);
    return knopf;
  }

  /** Die Stadt wird einmal gemalt, Reviere nur bei Änderung, die Punkte höchstens fünfmal je Sekunde. */
  miniMalen() {
    const m = this.mini, k = this.karte(), kid = this.karteId(), jetzt = performance.now();
    if (jetzt < m.ab) return;
    m.ab = jetzt + 190;
    if (m.karte !== kid) { m.karte = kid; m.bild = null; m.knopf.style.setProperty('--seite', (k.breite / k.hoehe).toFixed(4)); m.groesse = m.knopf.clientWidth; }
    if (!m.groesse) return;
    if (!m.bild) {
      const dicht = Math.min(3, devicePixelRatio || 1), gross = document.createElement('canvas');
      m.s = (m.groesse * dicht) / (k.breite * FELD); m.dicht = dicht;
      for (const c of [m.boden, m.punkte, m.bild = document.createElement('canvas')]) { c.width = Math.round(m.groesse * dicht); c.height = Math.round(k.hoehe * FELD * m.s); }
      kartenbild(gross, k, 4);
      const c = m.bild.getContext('2d');
      c.imageSmoothingQuality = 'high'; c.drawImage(gross, 0, 0, m.bild.width, m.bild.height);
      m.reviere = null;
    }
    const { s } = m, wem = this.gebiete().map((v) => (this.kennt(v.id) ? this.besitzerKlasse(this.imp.gebiete.get(v.id)?.besitzer) : '')), stand = wem.join();
    if (stand !== m.reviere) {
      m.reviere = stand;
      const c = m.boden.getContext('2d');
      c.drawImage(m.bild, 0, 0);
      this.gebiete().forEach((v, i) => { const farbe = eigen(GEBIETSFARBE, wem[i]); if (!farbe) return; c.fillStyle = farbe; c.globalAlpha = 0.38; c.fillRect(v.x * s, v.y * s, v.b * s, v.h * s); c.globalAlpha = 1; c.strokeStyle = farbe; c.lineWidth = m.dicht; c.strokeRect(v.x * s, v.y * s, v.b * s, v.h * s); });
    }
    const c = m.punkte.getContext('2d'), { ich, fahren } = this.imp, gross = (m.groesse > 120 ? 1.3 : 1) * m.dicht;
    const punkt = (x, y, r, farbe, rand) => { c.beginPath(); c.arc(x * s, y * s, r * gross, 0, 7); if (rand) { c.lineWidth = 1.6 * gross; c.strokeStyle = rand; c.stroke(); } c.fillStyle = farbe; c.fill(); };
    const kasten = (x, y, r, farbe) => { c.fillStyle = '#2b1a10'; c.fillRect(x * s - (r + 0.8) * gross, y * s - (r + 0.8) * gross, (r + 0.8) * 2 * gross, (r + 0.8) * 2 * gross); c.fillStyle = farbe; c.fillRect(x * s - r * gross, y * s - r * gross, r * 2 * gross, r * 2 * gross); };
    c.clearRect(0, 0, m.punkte.width, m.punkte.height);
    for (const id of this.haeuser()) { const t = this.haus(id); if (k.tueren?.includes(t)) kasten(t.x, t.y, 1.5, '#fff2d2'); }
    if (kid === 'stadt') for (const [id] of this.bauten()) { const p = this.platz(id); if (p) kasten(p.x, p.y, 1.5, '#fff2d2'); }
    for (const z of this.zielpunkte(k)) { punkt(z.x, z.y, 3.4, 'rgba(255,196,67,.25)', '#2b1a10'); punkt(z.x, z.y, 1.6, '#ffc443', '#2b1a10'); }
    for (const x of this.sichtungen(kid)) { c.globalAlpha = x.blass; punkt(x.x, x.y, 1.9, '#26324c', '#fff'); }
    c.globalAlpha = 1;
    if (kid === 'stadt') for (const f of this.fahrzeuge()) if (f.besitzer === 'ich') punkt(f.x, f.y, 1.5, '#1c5c74', '#fff');
    const wo = fahren?.auto ?? ich, heim = this.zuhause();
    // Köpfe der eigenen Leute mit dem Rand ihrer Aufgabe. Wo es eng wird, bleibt vom Nächsten ein Punkt.
    const r = 4.6 * gross, belegt = [[wo.x * s, wo.y * s]];
    for (const f of this.leute()) {
      if (f.karte !== kid || this.istBote(f)) continue;
      const x = f.x * s, y = f.y * s, farbe = eigen(ROLLENGRUPPEN, f.art)?.[1] ?? '#6b5138', bild = belegt.some(([a, b]) => Math.hypot(a - x, b - y) < r * 1.5) ? null : this.kopfbild(f);
      if (!bild) { punkt(f.x, f.y, 1.5, farbe, '#fff'); continue; }
      belegt.push([x, y]);
      const w = bild.naturalWidth, n = bild.naturalHeight;
      c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#f0dcae'; c.fill(); c.clip(); c.drawImage(bild, w * 0.25, n * 0.14, w * 0.5, n * 0.5, x - r, y - r, r * 2, r * 2); c.restore();
      c.beginPath(); c.arc(x, y, r, 0, 7); c.lineWidth = 1.5 * gross; c.strokeStyle = farbe; c.stroke();
    }
    if (heim) this.miniHaus(c, heim.x * s, heim.y * s, 4 * gross);
    punkt(wo.x, wo.y, 2.7, '#c8391f', '#fff');
  }

  /** Gelbes Häuschen: das eigene Zuhause, als einziges Zeichen in dieser Form. */
  miniHaus(c, x, y, r) {
    c.beginPath();
    for (const [i, [a, b]] of [[0, -1.25], [1.25, -0.1], [0.85, -0.1], [0.85, 1], [-0.85, 1], [-0.85, -0.1], [-1.25, -0.1]].entries()) c[i ? 'lineTo' : 'moveTo'](x + a * r, y + b * r);
    c.closePath(); c.lineWidth = r * 0.55; c.lineJoin = 'round'; c.strokeStyle = '#2b1a10'; c.stroke(); c.fillStyle = '#ffc443'; c.fill();
  }

  /** Wohin die offenen Ziele führen, soweit sie einen Ort haben. */
  zielpunkte(k) {
    return (this.imp.auftraege ?? []).filter((a) => !a.fertig).map(({ ziel: z }) => {
      if (Number.isFinite(z?.x + z?.y)) return !z.karte || KARTEN[z.karte] === k ? z : null;
      const v = k.viertel.find((x) => x.id === z?.viertel);
      return (z?.ort === 'versteck' ? this.zuhause() : eigen(k.orte, z?.ort)) ?? (v ? { x: v.x + v.b / 2, y: v.y + v.h / 2 } : null);
    }).filter(Boolean);
  }

  karteMitte(b, p) {
    const el = b.lauf;
    if (!el?.isConnected) return;
    p ??= (b.wahl?.art === 'fahrzeug' && this.imp.logistik?.fahrzeuge?.get(b.wahl.id)) || this.imp.ich;
    el.scrollLeft = p.x * b.skala - el.clientWidth / 2;
    el.scrollTop = p.y * b.skala - el.clientHeight * (b.wahl?.art === 'fahrzeug' ? 0.22 : 0.5);   // unten liegt das Fenster zum Laster
  }

  /** Ein Tipp nimmt das nächste Ziel im Umkreis eines Fingers, sonst das Viertel. */
  karteKlick(e, b) {
    if (e.detail === 0 || b.gezogen) return; // Tastatur, siehe karteAnsicht, oder das Ende eines Zugs
    const r = b.lauf.querySelector('.kartenblatt').getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, x = px / b.skala, y = py / b.skala;
    const arten = b.modus?.arten, passt = (p) => !arten || arten.includes(p.art) || p.teile?.some((t) => arten.includes(t.art));
    const naechste = b.punkte.filter(passt).map((p) => ({ p, d: Math.hypot(p.px - px, p.py - py) * (p.art === 'fahrzeug' ? 0.6 : 1) })).filter((q) => q.d < 30).sort((p, q) => p.d - q.d)[0];
    if (naechste) return this.karteGetippt(b, naechste.p);
    const v = this.viertelAn(x, y);
    if (arten?.includes('punkt')) return b.modus.fertig({ x: Math.round(x), y: Math.round(y) });
    if (v && v.id !== 'umland') this.karteGetippt(b, { art: 'viertel', id: v.id });
  }

  karteGetippt(b, p) {
    if (p.art === 'haufen') {
      // Erst näher heran. Liegt dann immer noch alles aufeinander, hilft eine Liste.
      const k = this.karte(), W = k.breite * FELD, H = k.hoehe * FELD, { max } = this.kartenmass(b, W, H), xs = p.teile.map((t) => t.x), ys = p.teile.map((t) => t.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), weit = Math.max(x1 - x0, y1 - y0);
      if (b.skala < max * 0.98 && weit * max > 30) { b.skala = Math.min(max, Math.max(b.skala * 1.6, 60 / weit)); this.malen(); return this.karteMitte(b, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }); }
      b.wahl = { art: 'haufen', id: p.id, teile: p.teile };
      return this.malen();
    }
    if (b.modus) { if (!b.modus.arten || b.modus.arten.includes(p.art)) b.modus.fertig({ [p.art]: p.id }); return; }
    if (p.art === 'platz') return this.oeffnen({ art: 'platz', id: p.id });
    if (p.art === 'haus') return this.oeffnen({ art: 'ort', id: p.id });
    b.wahl = { art: p.art, id: p.id };
    this.antwort = null;
    this.malen();
  }

  kartendetail(b) {
    const { wahl } = b;
    if (wahl.art === 'figur') {
      const f = this.figur(wahl.id);
      if (!f) return h('p.leise', { key: 'weg' }, 'Die Person ist nicht mehr hier.');
      return h('div', { key: wahl.id }, this.personKopf(f, [f.vermerk && h('small.vermerk', { key: 'v' }, text(f.vermerk, 30)), h('small', { key: 'w' }, this.eigene(f) ? this.schutz(f) ?? this.wort(f) : ''), this.eigene(f) && this.bestand(f)]),
        h('div.reihe', null, this.knopf('folgen', 'Hingehen', () => this.hingehen(f.id), { klasse: 'haupt' }), this.knopf('auge', 'Ansehen', () => this.oeffnen({ art: 'figur', id: f.id })), this.eigene(f) && !f.vorarbeiter && this.knopf('weiter', 'Losschicken', () => this.oeffnen({ art: 'schicken', figur: f.id }))));
    }
    if (wahl.art === 'fahrzeug') return this.lasterDetail(this.imp.logistik?.fahrzeuge?.get(wahl.id), b);
    if (wahl.art === 'ort') {
      const loch = this.imp.loecher?.find((l) => l.id === wahl.id);
      if (loch) return h('div', { key: loch.id }, h('h3', null, `Vergraben: ${dollar(loch.geld)}`), this.knopf('folgen', 'Hingehen', () => this.hingehen(loch.id), { klasse: 'haupt breit' }));
      const auto = this.imp.fahren?.autos?.get(wahl.id), o = this.karte().orte[wahl.id];
      if (this.halle(wahl.id)) return h('div', { key: wahl.id }, h('h3', null, this.ortName(wahl.id)), this.hallenTeil(this.halle(wahl.id)));
      if (this.feld(wahl.id)) return h('div', { key: wahl.id }, this.feldAnsicht(wahl.id, this.moeglich(wahl.id)).inhalt);
      return h('div', { key: wahl.id }, h('h3', null, auto ? FAHRZEUGE[auto.art] : wahl.id === 'versteck' ? this.ortName('versteck') : o?.name), !auto && h('p.leise', null, (ORTE[wahl.id] ?? ORTE[ortsart(wahl.id)])?.[1] ?? ''), h('div.reihe', null,
        this.knopf('folgen', 'Hingehen', () => this.hingehen(wahl.id), { klasse: 'haupt' }), !GELDSPIELE.has(ortsart(wahl.id)) && this.knopf('auge', 'Ansehen', () => this.oeffnen({ art: 'ort', id: wahl.id }))));
    }
    const v = this.viertel(wahl.id), g = this.imp.gebiete.get(wahl.id), w = this.weiss('hitze', wahl.id), bekannt = this.kennt(wahl.id), strasse = this.imp.logistik?.strassen?.get(wahl.id);
    const infos = this.wissen().filter((x) => x.viertel === wahl.id && x.thema !== 'hitze').sort((x, y) => y.zeit - x.zeit).slice(0, 3);
    return h('div', { key: wahl.id }, h('h3', null, v?.name),
      h('p.leise', null, `${this.besitzerZeile(wahl.id)}. ${bekannt ? { 1: 'Arme Gegend', 2: 'Normale Gegend', 3: 'Reiche Gegend' }[v?.wohlstand] ?? '' : ''}${strasse > 0 ? `, Straßen Stufe ${strasse}` : ''}`),
      bekannt && g?.besitzer === 'ich' && this.balken((g.einfluss ?? 0) / 100, 'Dein Einfluss'),
      h('p.hitzezeile', { klasse: w ? `h${w.wert}` : '' }, ic('fahndung'), h('span', null, h('b', null, w ? `Das Viertel ist ${this.hitzeWort(w.wert)}` : 'Wie die Polizei hier drauf ist, weißt du nicht'), h('small', null, w ? `${this.quelle(w)}, ${this.alter(w.zeit)}. ${w.wert >= 2 ? 'Verkaufspause, Schulen und Spielplätze beruhigen.' : ''}` : 'Frag jemanden, der dort lebt.'))),
      infos.map((x) => h('p.wissen', { key: x.id }, ic(THEMEN[x.thema]?.[0] ?? 'ohr'), h('span', null, h('span', null, text(x.text, 160)), h('small', null, `${this.quelle(x)}, ${this.alter(x.zeit)}`)))),
      this.preisTeil(wahl.id), this.sache({ id: wahl.id, liste: this.moeglich(wahl.id).filter((a) => !['preisSetzen', 'zustaendig'].includes(a.befehl)) }), this.schickReihe({ viertel: wahl.id }, [], g?.besitzer === 'ich' ? ['verkaufen'] : ['verkaufen', 'angreifen']));
  }

  lasterDetail(f, b) {
    if (!f) return h('p.leise', { key: 'weg' }, 'Der Laster ist nicht mehr da.');
    const alle = this.moeglich(f.id), kurz = ['umleiten', 'anhalten', 'weiterfahren', 'fliehen', 'schmieren'], unterwegs = f.auftrag && ['faehrt', 'wartet', 'flucht'].includes(f.zustand);
    const tippen = (frage, arten, daten) => () => this.punktWaehlen(frage, (z) => { if (this.tun('umleiten', { fahrzeug: f.id, ...daten(z) }).ok !== false) this.zurueckMitAntwort(); }, arten);
    return h('div', { key: f.id }, h('h3', null, ic('laster'), FAHRZEUGE[f.art] ?? 'Laster'), h('p.leise', null, `${eigen(ZUSTAND, f.zustand) ?? ''}, ${gewicht(f.ladung)}, Ziel: ${this.lasterZiel(f)}${f.wache ? ', mit Begleitschutz' : ''}`),
      f.besitzer === 'ich' && this.knopf('laster', 'Ziel und Route', () => this.oeffnen({ art: 'laster', id: f.id }), { klasse: 'haupt breit' }),
      unterwegs && h('div.reihe', { key: 'r' }, this.knopf('ziel', 'Neues Ziel', tippen('Wohin soll der Laster?', ['platz'], (z) => ({ nach: z.platz }))), this.knopf('ueber', 'Über …', tippen('Über welche Stelle soll er fahren?', ['punkt'], (z) => ({ ueber: [z] })))),
      this.sache({ id: f.id, liste: [...alle.filter((a) => kurz.includes(a.befehl) && !a.daten.nach), ...alle.filter((a) => !kurz.includes(a.befehl) || a.daten.nach).map((a) => ({ ...a, mehr: true }))] }));
  }
}

// ---------- Straßenkarte zeichnen, einmal je Karte ----------

const BODENFARBE = { g: '#cfd3a0', d: '#a3b380', m: '#a9b795', f: '#c4b196', w: '#8fc0bd', q: '#8fc0bd', s: '#f0dcae', e: '#dcc596', k: '#e6d6b2', t: '#ecdcb8', p: '#eadfc2', b: '#ddd0b4', h: '#c49a66', a: '#fff8e4', r: '#d5c9b2' };

/** Schiebt ein Zeichen aus den Namensfeldern der Viertel heraus, auf den nächsten freien Rand. Ist keiner frei, bleibt es stehen (zu: true). */
function ausweichen(px, py, radius, felder) {
  const treffer = (x, y) => felder.find((n) => x > n.x0 - radius && x < n.x1 + radius && y > n.y0 - radius && y < n.y1 + radius), f = treffer(px, py);
  if (!f) return { px, py };
  const r = radius + 0.5, frei = [[px, f.y0 - r], [px, f.y1 + r], [f.x0 - r, py], [f.x1 + r, py]].filter(([x, y]) => !treffer(x, y)).sort((a, b) => Math.hypot(a[0] - px, a[1] - py) - Math.hypot(b[0] - px, b[1] - py))[0];
  return frei ? { px: frei[0], py: frei[1] } : { px, py, zu: true };
}

/** Stadtplan mit F Bildpunkten je Feld. */
function kartenbild(el, k, F) {
  el.width = k.breite * F; el.height = k.hoehe * F;
  const c = el.getContext('2d'), L = Math.min(1.5, F * 0.15), bei = (x, y) => k.boden[y]?.[x] ?? 'w', hell = (x, y) => 0.035 * (((x * 73856093) ^ (y * 19349663)) & 3) / 3;
  const strasse = (z) => z === 'a' || z === 'r';
  for (let y = 0; y < k.hoehe; y++) for (let x = 0; x < k.breite; x++) {
    const z = bei(x, y);
    c.fillStyle = BODENFARBE[z] ?? '#e0d2ae';
    c.fillRect(x * F, y * F, F, F);
    if (!strasse(z)) { c.fillStyle = `rgba(70,45,20,${hell(x, y)})`; c.fillRect(x * F, y * F, F, F); }
  }
  // Ufer und Straßenränder als gedruckte Linie
  for (let y = 0; y < k.hoehe; y++) for (let x = 0; x < k.breite; x++) {
    const z = bei(x, y), nass = z === 'w' || z === 'q';
    if (!nass && !strasse(z)) continue;
    c.fillStyle = nass ? '#4d8a8a' : '#b08d5a';
    const anders = (a, b) => { const n = k.boden[b]?.[a]; return n !== undefined && (nass ? n !== 'w' && n !== 'q' && n !== 'h' : !strasse(n)); };
    if (anders(x - 1, y)) c.fillRect(x * F, y * F, L, F);
    if (anders(x + 1, y)) c.fillRect(x * F + F - L, y * F, L, F);
    if (anders(x, y - 1)) c.fillRect(x * F, y * F, F, L);
    if (anders(x, y + 1)) c.fillRect(x * F, y * F + F - L, F, L);
  }
  for (const o of k.objekte) {
    if (!o.solide || o.solide[2] < 90) continue;
    const [x0, y0, b, h0] = o.solide.map((n) => (n / FELD) * F), x = (o.x / FELD) * F + x0, y = (o.y / FELD) * F + y0;
    c.fillStyle = 'rgba(80,50,25,.35)'; c.fillRect(x + 1.5, y + 1.5, b, h0);
    c.fillStyle = '#c9a274'; c.fillRect(x, y, b, h0);
    c.strokeStyle = '#8c6239'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, b - 1, h0 - 1);
  }
}
