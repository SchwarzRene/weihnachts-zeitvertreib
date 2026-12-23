// Anmelden und Konten. Normalerweise müsst ihr hier nichts ändern.

export const RELAY = 'https://spiel-relay.rene3-schwarz.workers.dev';

export class Konto {
  constructor(relay = RELAY) {
    this.relay = relay;
    ({ name: this.name, token: this.token } = JSON.parse(localStorage.konto ?? '{}'));
  }

  get angemeldet() {
    return Boolean(this.token);
  }

  registrieren(name, passwort) {
    return this.eintreten('registrieren', name, passwort);
  }

  anmelden(name, passwort) {
    return this.eintreten('anmelden', name, passwort);
  }

  abmelden() {
    this.fragen('abmelden', { token: this.token }).catch(() => {}); // hier abgemeldet ist man auch ohne Netz
    this.vergessen();
  }

  vergessen() {
    delete localStorage.konto;
    this.name = this.token = undefined;
  }

  // --- ab hier nur intern ---

  async eintreten(aktion, name, passwort) {
    name = name.trim().toLowerCase();
    const antwort = await this.fragen(aktion, { name, schluessel: await this.schluessel(name, passwort) });
    Object.assign(this, antwort);
    localStorage.konto = JSON.stringify(antwort);
  }

  /** Das Passwort verlässt den Browser nie, verschickt wird nur dieser daraus berechnete Schlüssel. */
  async schluessel(name, passwort) {
    const text = new TextEncoder();
    const roh = await crypto.subtle.importKey('raw', text.encode(passwort), 'PBKDF2', false, ['deriveBits']);
    const salt = text.encode(`weihnachts-zeitvertreib:${name}`);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600_000 }, roh, 256);
    return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async fragen(aktion, daten) {
    let res;
    try {
      res = await fetch(`${this.relay}/konto/${aktion}`, { method: 'POST', body: JSON.stringify(daten) });
    } catch {
      throw new Error('Keine Verbindung. Bitte später noch einmal versuchen.');
    }
    const antwort = await res.json();
    if (antwort.fehler) throw new Error(antwort.fehler);
    return antwort;
  }
}
