// Eine Spielfigur: du selbst oder ein Mitspieler.

const TEMPO = 200; // Pixel pro Sekunde

export class Spieler {
  constructor({ x, y, name, farbe }) {
    Object.assign(this, { x, y, name, farbe });
  }

  /** Für dich selbst: dx und dy geben die Richtung an. */
  laufen(dx, dy, dt, breite, hoehe) {
    const laenge = Math.hypot(dx, dy);
    if (!laenge) return;
    this.x = Math.min(breite, Math.max(0, this.x + (dx / laenge) * TEMPO * dt));
    this.y = Math.min(hoehe, Math.max(0, this.y + (dy / laenge) * TEMPO * dt));
  }

  /** Für Mitspieler: weich zur zuletzt empfangenen Position gleiten. */
  folgen(daten, dt) {
    const anteil = 1 - Math.exp(-15 * dt);
    this.x += (daten.x - this.x) * anteil;
    this.y += (daten.y - this.y) * anteil;
    this.name = daten.name;
    this.farbe = daten.farbe;
  }

  /** Das wird an die anderen geschickt. Neue Eigenschaften hier ergänzen. */
  daten() {
    return { x: Math.round(this.x), y: Math.round(this.y), name: this.name, farbe: this.farbe };
  }

  zeichnen(ctx) {
    ctx.fillStyle = this.farbe;
    ctx.beginPath();
    ctx.arc(this.x, this.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#1b2a3a';
    ctx.stroke();
    ctx.fillStyle = '#1b2a3a';
    ctx.font = '600 14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(this.name, this.x, this.y - 22);
  }
}
