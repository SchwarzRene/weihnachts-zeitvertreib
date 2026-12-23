// Zeichnet den Zustand vom Server und schickt Eingaben zurück. Hier stehen keine Spielregeln.
const FELD = 40; // wie in spiel.js
const FARBEN = ['#d62839', '#1d6fd1', '#1f8a4c', '#e08a00', '#8a3ffc', '#00838f', '#d6418f', '#5d4037'];

const $ = (id) => document.getElementById(id);
const canvas = $('feld');
const ctx = canvas.getContext('2d');
const farbe = (id) => FARBEN[id % FARBEN.length];

let ws, ichId, karte, maxLeben, zustand;
const sichtbar = new Map(); // geglättete Positionen, Schlüssel ist die ID
const eingabe = { x: 0, y: 0, winkel: 0, wirft: false };

// --- Raum ---

// Jeder Link hat einen eigenen Raum: ?raum=abc123. Ohne Angabe entsteht ein neuer.
let raum = new URLSearchParams(location.search).get('raum')?.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
if (!raum) {
  raum = Array.from(crypto.getRandomValues(new Uint8Array(6)), (z) => (z % 36).toString(36)).join('');
  history.replaceState(null, '', `?raum=${raum}`);
}

$('einladen').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('einladen').textContent = 'Link kopiert';
    setTimeout(() => { $('einladen').textContent = 'Freunde einladen'; }, 2000);
  } catch {
    prompt('Diesen Link an Freunde schicken:', location.href);
  }
});

// --- Verbindung ---

$('name').value = localStorage.getItem('name') ?? '';
$('start').addEventListener('submit', (e) => {
  e.preventDefault();
  localStorage.setItem('name', $('name').value);
  $('start').hidden = true;
  verbinden();
});

function verbinden() {
  let voll = false;
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${raum}`);
  ws.onopen = () => ws.send(JSON.stringify({ typ: 'beitreten', name: $('name').value }));
  ws.onmessage = ({ data }) => {
    const n = JSON.parse(data);
    if (n.typ === 'voll') {
      voll = true;
      $('meldung').textContent = 'Dieser Raum ist gerade voll.';
      $('start').hidden = false;
      ws.close();
    } else if (n.typ === 'willkommen') {
      ({ id: ichId, karte, maxLeben } = n);
      sichtbar.clear();
      $('meldung').textContent = '';
    } else if (n.typ === 'siege') {
      $('siege').replaceChildren(...n.liste.map(({ name, anzahl }) => {
        const li = document.createElement('li');
        const stand = document.createElement('b');
        stand.textContent = anzahl;
        li.append(name, stand);
        return li;
      }));
      $('siegebox').hidden = !n.liste.length;
    } else if (karte && !voll) {
      zustand = n;
      $('meldung').textContent = n.sieger ? `${n.sieger} gewinnt!` : '';
      punkteZeigen();
    }
  };
  ws.onclose = () => {
    if (voll) return;
    $('meldung').textContent = 'Verbindung wird wiederhergestellt …';
    setTimeout(verbinden, 1000);
  };
}

function punkteZeigen() {
  const liste = [...zustand.spieler].sort((a, b) => b.punkte - a.punkte);
  $('punkte').replaceChildren(...liste.map((s) => {
    const li = document.createElement('li');
    const punkt = document.createElement('i');
    punkt.style.background = farbe(s.id);
    const stand = document.createElement('b');
    stand.textContent = s.punkte;
    li.append(punkt, s.id === ichId ? `${s.name} (du)` : s.name, stand);
    return li;
  }));
}

// --- Eingabe ---

const TASTEN = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const gedrueckt = new Set();
const maus = { x: 0, y: 0 };
const finger = new Map(); // pointerId -> { seite, x0, y0, x, y }

addEventListener('keydown', (e) => {
  if (!TASTEN[e.code] || !$('start').hidden) return;
  e.preventDefault();
  gedrueckt.add(e.code);
});
addEventListener('keyup', (e) => gedrueckt.delete(e.code));
addEventListener('blur', () => { gedrueckt.clear(); finger.clear(); eingabe.wirft = false; });

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  const { clientX: x, clientY: y } = e;
  if (e.pointerType === 'mouse') { Object.assign(maus, { x, y }); eingabe.wirft = true; }
  else finger.set(e.pointerId, { seite: x < innerWidth / 2 ? 'laufen' : 'werfen', x0: x, y0: y, x, y });
});
canvas.addEventListener('pointermove', (e) => {
  const ziel = e.pointerType === 'mouse' ? maus : finger.get(e.pointerId);
  if (ziel) Object.assign(ziel, { x: e.clientX, y: e.clientY });
});
for (const ende of ['pointerup', 'pointercancel'])
  canvas.addEventListener(ende, (e) => {
    if (e.pointerType === 'mouse') eingabe.wirft = false;
    else finger.delete(e.pointerId);
  });

let zuletztGesendet = '';
let sendezeit = 0;
setInterval(() => {
  if (ws?.readyState !== WebSocket.OPEN || !zustand) { zuletztGesendet = ''; return; }
  eingabe.x = eingabe.y = 0;
  for (const t of gedrueckt) { eingabe.x += TASTEN[t][0]; eingabe.y += TASTEN[t][1]; }

  const ich = sichtbar.get(ichId);
  if (matchMedia('(pointer: fine)').matches && ich) {
    const { s, ox, oy } = ansicht();
    eingabe.winkel = Math.atan2(maus.y - (oy + ich.y * s), maus.x - (ox + ich.x * s));
  }
  let fingerWirft = false;
  for (const f of finger.values()) {
    const dx = f.x - f.x0, dy = f.y - f.y0;
    if (f.seite === 'laufen') { eingabe.x = dx / 40; eingabe.y = dy / 40; }
    else if (Math.hypot(dx, dy) > 12) { eingabe.winkel = Math.atan2(dy, dx); fingerWirft = true; }
  }
  const text = JSON.stringify({ typ: 'eingabe', ...eingabe, wirft: eingabe.wirft || fingerWirft });
  // Auch ohne Änderung alle 5 Sekunden melden, sonst hält der Server uns für weg.
  if (text === zuletztGesendet && performance.now() - sendezeit < 5000) return;
  ws.send(zuletztGesendet = text);
  sendezeit = performance.now();
}, 1000 / 15); // Cloudflare zählt eingehende Nachrichten, darum nicht öfter

// --- Zeichnen ---

/** Maßstab und Rand, damit die ganze Karte ins Fenster passt. */
function ansicht() {
  const b = karte[0].length * FELD, h = karte.length * FELD;
  const s = Math.min(innerWidth / b, innerHeight / h);
  return { b, h, s, ox: (innerWidth - b * s) / 2, oy: (innerHeight - h * s) / 2 };
}

function kreis(x, y, r, fuellung) {
  ctx.fillStyle = fuellung;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function baum(x, y) {
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(x - 3, y + 12, 6, 7);
  for (const [oben, breite] of [[-2, 17], [-10, 13], [-18, 9]]) {
    ctx.fillStyle = '#1f6b43';
    ctx.beginPath();
    ctx.moveTo(x, y + oben);
    ctx.lineTo(x + breite, y + oben + 15);
    ctx.lineTo(x - breite, y + oben + 15);
    ctx.fill();
  }
  kreis(x - 5, y + 9, 2, '#d62839');
  kreis(x + 5, y + 2, 2, '#ffd166');
  kreis(x, y - 18, 3, '#ffd166');
}

function karteZeichnen({ b, h }) {
  ctx.fillStyle = '#eaf3fb';
  ctx.fillRect(0, 0, b, h);
  karte.forEach((zeile, zy) => [...zeile].forEach((c, zx) => {
    const x = zx * FELD, y = zy * FELD;
    if (c === '#') {
      ctx.fillStyle = '#7fb2d9';
      ctx.fillRect(x, y, FELD, FELD);
      ctx.fillStyle = '#a9d0ec';
      ctx.fillRect(x + 2, y + 2, FELD - 4, FELD - 10);
    } else if (c === 'T') baum(x + FELD / 2, y + FELD / 2);
  }));
}

function schneemann(s, { x, y }) {
  ctx.globalAlpha = s.geschuetzt ? 0.5 : 1;
  if (s.id === ichId) kreis(x, y, 18, '#ffd166');
  kreis(x, y, 14, '#52708f');
  kreis(x, y, 12.5, '#fff');
  // Mütze und Karottennase zeigen in Blickrichtung
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(s.winkel);
  kreis(-3, 0, 8, farbe(s.id));
  kreis(-3, 0, 3, '#fff');
  ctx.fillStyle = '#f77f00';
  ctx.beginPath();
  ctx.moveTo(8, -3); ctx.lineTo(19, 0); ctx.lineTo(8, 3);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#12263f';
  ctx.font = '600 13px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(s.name, x, y - 28);
  for (let i = 0; i < maxLeben; i++)
    kreis(x + (i - (maxLeben - 1) / 2) * 9, y - 21, 3, i < s.leben ? '#d62839' : '#b8c7d6');
  ctx.globalAlpha = 1;
}

let letztesBild = performance.now();
function zeichnen(jetzt) {
  requestAnimationFrame(zeichnen);
  const dt = (jetzt - letztesBild) / 1000;
  letztesBild = jetzt;
  const dpr = devicePixelRatio || 1;
  const breite = Math.round(innerWidth * dpr), hoehe = Math.round(innerHeight * dpr);
  if (canvas.width !== breite || canvas.height !== hoehe) Object.assign(canvas, { width: breite, height: hoehe });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, breite, hoehe);
  if (!zustand) return;

  // Der Server schickt 30 Bilder pro Sekunde; dazwischen gleiten die Figuren weich nach.
  const alle = [...zustand.spieler, ...zustand.baelle];
  const ids = new Set(alle.map((o) => o.id));
  for (const id of sichtbar.keys()) if (!ids.has(id)) sichtbar.delete(id);
  for (const o of alle) {
    const p = sichtbar.get(o.id);
    if (!p || Math.hypot(o.x - p.x, o.y - p.y) > 100) { sichtbar.set(o.id, { x: o.x, y: o.y }); continue; }
    const anteil = 1 - Math.exp(-25 * dt);
    p.x += (o.x - p.x) * anteil;
    p.y += (o.y - p.y) * anteil;
  }

  const a = ansicht();
  ctx.setTransform(a.s * dpr, 0, 0, a.s * dpr, a.ox * dpr, a.oy * dpr);
  karteZeichnen(a);
  for (const s of zustand.spieler) schneemann(s, sichtbar.get(s.id));
  for (const b of zustand.baelle) {
    const p = sichtbar.get(b.id);
    kreis(p.x, p.y, 6, '#52708f');
    kreis(p.x, p.y, 4.5, '#fff');
  }
}
requestAnimationFrame(zeichnen);
