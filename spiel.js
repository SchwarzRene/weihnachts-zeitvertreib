// Das eigentliche Spiel. Hier könnt ihr alles umbauen.
import { Spieler } from './spieler.js';

const BREITE = 800;
const HOEHE = 600;
const FELD = 40;
const FARBEN = ['#e4572e', '#2e86ab', '#3a9d5d', '#e0a100', '#8e5bd0', '#d6418f'];
const TASTEN = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

export class Spiel {
  constructor(canvas, netz) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.netz = netz;
    this.gedrueckt = new Set();
    this.ziehen = null; // Finger oder Maus: { x0, y0, x, y, laeuft }

    this.platz = `platz:${netz.name}`; // hier merkt sich der Raum deine Position
    const farbe = FARBEN[[...netz.name].reduce((summe, c) => summe + c.charCodeAt(0), 0) % FARBEN.length];
    this.ich = new Spieler({ x: BREITE / 2, y: HOEHE / 2, name: netz.name, farbe });
    this.andere = new Map(); // ID -> Spieler

    let geladen = false;
    netz.beiBereit = () => {
      if (!geladen) Object.assign(this.ich, netz.welt.get(this.platz));
      geladen = true;
    };
    setInterval(() => this.platzSpeichern(), 10000);
    addEventListener('visibilitychange', () => { if (document.hidden) this.platzSpeichern(); });

    this.eingabeVerbinden();
    this.letztesBild = performance.now();
    requestAnimationFrame((t) => this.bild(t));
  }

  /** Läuft bei jedem Bild, meist 60-mal pro Sekunde. */
  bild(jetzt) {
    const dt = Math.min(0.1, (jetzt - this.letztesBild) / 1000);
    this.letztesBild = jetzt;
    if (this.netz.bereit) {
      this.ich.laufen(...this.richtung(), dt, BREITE, HOEHE);
      this.netz.senden(this.ich.daten());
    }
    this.mitspielerAktualisieren(dt);
    this.zeichnen();
    requestAnimationFrame((t) => this.bild(t));
  }

  mitspielerAktualisieren(dt) {
    for (const id of this.andere.keys()) if (!this.netz.mitspieler.has(id)) this.andere.delete(id);
    for (const [id, daten] of this.netz.mitspieler) {
      if (!this.andere.has(id)) this.andere.set(id, new Spieler({ ...daten, name: this.netz.namen.get(id) }));
      this.andere.get(id).folgen(daten, dt);
    }
  }

  /** Setzt oder entfernt einen Block. Alle sehen ihn, und er bleibt gespeichert. */
  blockUmschalten(x, y) {
    const name = `block:${Math.floor(x / FELD)},${Math.floor(y / FELD)}`;
    this.netz.speichern(name, this.netz.welt.has(name) ? null : this.ich.farbe);
  }

  platzSpeichern() {
    const { x, y } = this.ich.daten();
    const alt = this.netz.welt.get(this.platz);
    if (alt?.x !== x || alt?.y !== y) this.netz.speichern(this.platz, { x, y });
  }

  zeichnen() {
    const { ctx } = this;
    ctx.fillStyle = '#eef4ea';
    ctx.fillRect(0, 0, BREITE, HOEHE);
    ctx.strokeStyle = '#d5e0cf';
    ctx.lineWidth = 1;
    for (let x = FELD; x < BREITE; x += FELD) ctx.strokeRect(x, -1, 0, HOEHE + 2);
    for (let y = FELD; y < HOEHE; y += FELD) ctx.strokeRect(-1, y, BREITE + 2, 0);
    for (const [name, farbe] of this.netz.welt) {
      if (!name.startsWith('block:')) continue;
      const [x, y] = name.slice(6).split(',');
      ctx.fillStyle = farbe;
      ctx.fillRect(x * FELD + 1, y * FELD + 1, FELD - 2, FELD - 2);
    }
    for (const spieler of this.andere.values()) spieler.zeichnen(ctx);
    this.ich.zeichnen(ctx);
  }

  richtung() {
    if (this.ziehen?.laeuft) return [this.ziehen.x - this.ziehen.x0, this.ziehen.y - this.ziehen.y0];
    let dx = 0, dy = 0;
    for (const taste of this.gedrueckt) { dx += TASTEN[taste][0]; dy += TASTEN[taste][1]; }
    return [dx, dy];
  }

  eingabeVerbinden() {
    addEventListener('keydown', (e) => {
      if (!TASTEN[e.code]) return;
      e.preventDefault();
      this.gedrueckt.add(e.code);
    });
    addEventListener('keyup', (e) => this.gedrueckt.delete(e.code));
    addEventListener('blur', () => { this.gedrueckt.clear(); this.ziehen = null; });

    // Tippen setzt einen Block, Ziehen läuft in diese Richtung.
    this.canvas.addEventListener('pointerdown', (e) => {
      this.canvas.setPointerCapture(e.pointerId);
      this.ziehen = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, laeuft: false };
    });
    this.canvas.addEventListener('pointermove', (e) => {
      const z = this.ziehen;
      if (!z) return;
      z.x = e.clientX;
      z.y = e.clientY;
      if (Math.hypot(z.x - z.x0, z.y - z.y0) > 12) z.laeuft = true;
    });
    this.canvas.addEventListener('pointerup', (e) => {
      if (this.ziehen && !this.ziehen.laeuft) {
        const r = this.canvas.getBoundingClientRect();
        this.blockUmschalten(((e.clientX - r.left) / r.width) * BREITE, ((e.clientY - r.top) / r.height) * HOEHE);
      }
      this.ziehen = null;
    });
    this.canvas.addEventListener('pointercancel', () => { this.ziehen = null; });
  }
}
