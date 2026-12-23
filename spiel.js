// Spielregeln. Läuft nur auf dem Server und kennt weder Netzwerk noch Browser.
import standard from './einstellungen.js';

export const FELD = 40;
export const SPIELER_RADIUS = 14;
export const BALL_RADIUS = 6;

const abstand = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Spiel {
  constructor(karte, einstellungen = standard) {
    this.karte = karte.trim().split(/\r?\n/);
    this.e = einstellungen;
    if (this.karte.some((z) => z.length !== this.karte[0].length))
      throw new Error('karte.js: Alle Zeilen müssen gleich lang sein.');
    this.startpunkte = this.karte.flatMap((zeile, y) =>
      [...zeile].flatMap((c, x) => (c === 'S' ? [{ x: (x + 0.5) * FELD, y: (y + 0.5) * FELD }] : [])));
    if (!this.startpunkte.length) throw new Error('karte.js: Es fehlt ein Startpunkt (S).');
    this.spieler = new Map();
    this.baelle = [];
    this.naechsteId = 1;
    this.sieger = null;
    this.pause = 0;
  }

  /** Gibt die Spieler-ID zurück oder null, wenn das Spiel voll ist. */
  beitreten(name) {
    if (this.spieler.size >= this.e.maxSpieler) return null;
    const id = this.naechsteId++;
    const s = {
      id, name: String(name ?? '').trim().slice(0, 12) || 'Wichtel', punkte: 0,
      eingabe: { x: 0, y: 0, winkel: 0, wirft: false },
    };
    this.starten(s);
    this.spieler.set(id, s);
    return id;
  }

  verlassen(id) {
    this.spieler.delete(id);
    this.baelle = this.baelle.filter((b) => b.von !== id);
  }

  /** Eingaben kommen aus dem Browser und können beliebigen Unsinn enthalten. */
  eingabe(id, { x, y, winkel, wirft }) {
    const s = this.spieler.get(id);
    if (!s || ![x, y, winkel].every(Number.isFinite)) return;
    const laenge = Math.max(1, Math.hypot(x, y));
    s.eingabe = { x: x / laenge, y: y / laenge, winkel, wirft: wirft === true };
  }

  tick(dt) {
    if (this.sieger) {
      this.pause -= dt;
      if (this.pause <= 0) this.neueRunde();
      return;
    }
    for (const s of this.spieler.values()) this.bewegen(s, dt);
    this.baelle = this.baelle.filter((b) => this.fliegen(b, dt));
  }

  zustand() {
    return {
      spieler: [...this.spieler.values()].map((s) => ({
        id: s.id, name: s.name, x: Math.round(s.x), y: Math.round(s.y),
        winkel: s.eingabe.winkel, leben: s.leben, punkte: s.punkte, geschuetzt: s.schutz > 0,
      })),
      baelle: this.baelle.map((b) => ({ id: b.id, x: Math.round(b.x), y: Math.round(b.y) })),
      sieger: this.sieger,
    };
  }

  /** Setzt den Spieler auf den Startpunkt, der am weitesten von allen anderen weg ist. */
  starten(s) {
    const andere = [...this.spieler.values()].filter((a) => a !== s);
    const platz = (p) => Math.min(...andere.map((a) => abstand(a, p)));
    const ort = this.startpunkte.reduce((a, b) => (platz(b) > platz(a) ? b : a));
    Object.assign(s, { x: ort.x, y: ort.y, leben: this.e.leben, schutz: this.e.schutzNachStart, wurfPause: 0 });
  }

  neueRunde() {
    this.sieger = null;
    this.baelle = [];
    for (const s of this.spieler.values()) {
      s.punkte = 0;
      this.starten(s);
    }
  }

  bewegen(s, dt) {
    s.schutz -= dt;
    s.wurfPause -= dt;
    // Achsen einzeln prüfen, damit man an Wänden entlanggleitet.
    const x = s.x + s.eingabe.x * this.e.tempo * dt;
    if (!this.blockiert(x, s.y, SPIELER_RADIUS)) s.x = x;
    const y = s.y + s.eingabe.y * this.e.tempo * dt;
    if (!this.blockiert(s.x, y, SPIELER_RADIUS)) s.y = y;

    if (s.eingabe.wirft && s.wurfPause <= 0) {
      s.wurfPause = this.e.wurfPause;
      this.baelle.push({
        id: this.naechsteId++, von: s.id, x: s.x, y: s.y, rest: this.e.ballReichweite,
        dx: Math.cos(s.eingabe.winkel), dy: Math.sin(s.eingabe.winkel),
      });
    }
  }

  /** Gibt false zurück, wenn der Ball verschwindet. */
  fliegen(b, dt) {
    const weg = this.e.ballTempo * dt;
    b.x += b.dx * weg;
    b.y += b.dy * weg;
    b.rest -= weg;
    if (b.rest <= 0 || this.sieger || this.blockiert(b.x, b.y, BALL_RADIUS)) return false;
    for (const s of this.spieler.values()) {
      if (s.id === b.von || abstand(s, b) > SPIELER_RADIUS + BALL_RADIUS) continue;
      if (s.schutz <= 0) this.treffen(s, this.spieler.get(b.von));
      return false;
    }
    return true;
  }

  treffen(opfer, werfer) {
    if (--opfer.leben > 0) return;
    werfer.punkte++;
    if (werfer.punkte >= this.e.punkteZumSieg) {
      this.sieger = werfer.name;
      this.pause = this.e.siegerPause;
    }
    this.starten(opfer);
  }

  blockiert(x, y, r) {
    return [[x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r]].some(([px, py]) => {
      const feld = this.karte[Math.floor(py / FELD)]?.[Math.floor(px / FELD)];
      return feld === undefined || feld === '#' || feld === 'T';
    });
  }
}
