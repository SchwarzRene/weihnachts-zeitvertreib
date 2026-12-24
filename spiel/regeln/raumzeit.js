// Raumzeit: echte Zeit minus Pausen. Alleine steht sie, wenn man nicht spielt; im Raum, wenn alle weg sind.
// Wer spielt, schreibt alle 30 s `reich:takt` in den Speicher des Raums, wer dazukommt, macht dort weiter.
// Verglichen werden nur Abstände und Raumzeiten, nie die Uhren zweier Geräte. Rückwärts geht nichts.
export const TAKT = 'reich:takt';
const SCHREIBEN = 30000, LUECKE = 5000, SPRUNG = 30 * 864e5;
const gueltig = (t) => Number.isFinite(t) && t > 0 && t < 1e14;

export class Raumzeit {
  constructor(netz, echt = () => Date.now()) {
    Object.assign(this, { netz, echt, pause: 0, zuletzt: 0, gespielt: null, geschrieben: null, da: new Set() });
  }

  /** Millisekunden. An Imperium({ jetzt }) weitergeben. */
  jetzt = () => {
    let e = this.echt();
    if (this.gespielt !== null && !this.netz.namen.size) e = Math.min(e, this.gespielt + LUECKE);
    const t = e - this.pause;
    if (t < this.zuletzt) { this.pause -= this.zuletzt - t; return this.zuletzt; } // eine zurückgestellte Uhr zählt nicht
    return (this.zuletzt = t);
  };

  /** Vor dem Spielen: dort weiter, wo der Raum und der eigene Stand aufgehört haben. Ältere Räume laufen mit der echten Zeit weiter. */
  beginnen(stand) {
    const t = Math.max(0, ...[this.netz.welt.get(TAKT), stand?.raumzeit].filter(gueltig));
    this.pause = t ? this.echt() - t : 0;
    this.zuletzt = 0;
  }

  /** Jedes gezeichnete Bild. Eine Lücke (verdeckter Reiter, Rechner schläft) zählt allein nicht. */
  schlag() {
    const e = this.echt(), weg = this.gespielt === null ? 0 : e - this.gespielt;
    if (weg > LUECKE && !this.netz.namen.size) this.pause += weg - LUECKE;
    this.gespielt = e;
  }

  /** Jede Sekunde: Sind andere weiter, geht es dort weiter. Schreibt alle 30 s und gleich, wenn jemand dazukommt. */
  pflegen() {
    const { netz } = this;
    if (!netz.bereit) return;
    const t = netz.welt.get(TAKT), vor = gueltig(t) ? t - this.jetzt() : 0;
    if (vor > 1000 && vor < SPRUNG) this.pause -= vor;
    const neu = [...netz.namen.keys()].some((id) => !this.da.has(id));
    this.da = new Set(netz.namen.keys());
    // Wer in einen belebten Raum kommt, hört erst zu.
    if (this.geschrieben === null) { if (netz.namen.size) this.geschrieben = this.echt(); else this.schreiben(); return; }
    if (neu || this.echt() - this.geschrieben >= SCHREIBEN) this.schreiben();
  }

  schreiben() {
    if (!this.netz.bereit) return;
    this.geschrieben = this.echt();
    this.netz.speichern(TAKT, Math.round(this.jetzt()));
  }
}
