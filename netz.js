// Verbindung zu den Mitspielern. Normalerweise müsst ihr hier nichts ändern, nur benutzen:
//
//   const netz = new Netz('mein-raum');
//   netz.senden({ x: 5, y: 2 });             eigener Zustand, darf in jedem Bild aufgerufen werden
//   netz.mitspieler                          Map: ID -> letzter Zustand der anderen
//   netz.rufen('hupen', { laut: true });     einmaliges Ereignis an alle anderen
//   netz.beiEreignis = (name, daten, id) => { ... };
//   netz.speichern('block:3,4', 'rot');      für alle und dauerhaft; null löscht
//   netz.welt                                Map: Name -> gespeicherter Wert
//   netz.beiBereit = () => { ... };          verbunden, die Welt ist geladen

const RELAY = 'wss://spiel-relay.rene3-schwarz.workers.dev';
const PRO_SEKUNDE = 15; // mehr verbraucht das kostenlose Cloudflare-Kontingent schneller

export class Netz {
  constructor(raum, relay = RELAY) {
    this.adresse = `${relay}/raum/${raum}`;
    this.id = null;
    this.bereit = false;
    this.mitspieler = new Map();
    this.welt = new Map();
    this.beiEreignis = () => {};
    this.beiBereit = () => {};
    this.beiStatus = () => {}; // Text für die Anzeige, leer = alles gut

    this.zustand = undefined;
    this.zuletzt = undefined;
    setInterval(() => this.zustandSchicken(), 1000 / PRO_SEKUNDE);
    setInterval(() => { if (this.offen) this.ws.send('ping'); }, 20000);
    this.verbinden();
  }

  get offen() {
    return this.ws.readyState === WebSocket.OPEN;
  }

  senden(zustand) {
    this.zustand = JSON.stringify({ typ: 'zustand', daten: zustand });
  }

  rufen(name, daten) {
    this.schicken({ typ: 'ereignis', name, daten });
  }

  /** Gibt false zurück, wenn gerade keine Verbindung besteht. */
  speichern(name, wert) {
    if (!this.bereit) return false;
    this.merken(name, wert);
    this.schicken({ typ: 'speichern', name, wert });
    return true;
  }

  // --- ab hier nur intern ---

  verbinden() {
    this.beiStatus('Verbinde …');
    this.ws = new WebSocket(this.adresse);
    this.ws.onmessage = ({ data }) => { if (data !== 'pong') this.empfangen(JSON.parse(data)); };
    this.ws.onclose = ({ code, reason }) => {
      this.bereit = false;
      this.mitspieler.clear();
      this.beiStatus(code === 4001 ? reason : 'Verbindung verloren, neuer Versuch …');
      setTimeout(() => this.verbinden(), code === 4001 ? 10000 : 2000);
    };
  }

  empfangen(n) {
    if (n.typ === 'hallo') {
      this.id = n.id;
      this.mitspieler = new Map(n.spieler);
      this.welt.clear();
      this.zuletzt = undefined;
    } else if (n.typ === 'zustand') this.mitspieler.set(n.id, n.daten);
    else if (n.typ === 'weg') this.mitspieler.delete(n.id);
    else if (n.typ === 'ereignis') this.beiEreignis(n.name, n.daten, n.id);
    else if (n.typ === 'welt') for (const [name, wert] of n.werte) this.merken(name, wert);
    else if (n.typ === 'fehler') this.beiStatus(n.text);
    else if (n.typ === 'bereit') {
      this.bereit = true;
      this.beiStatus('');
      this.beiBereit();
    }
  }

  merken(name, wert) {
    if (wert === null || wert === undefined) this.welt.delete(name);
    else this.welt.set(name, wert);
  }

  zustandSchicken() {
    if (!this.bereit || !this.zustand || this.zustand === this.zuletzt) return;
    this.ws.send(this.zuletzt = this.zustand);
  }

  schicken(inhalt) {
    if (this.offen) this.ws.send(JSON.stringify(inhalt));
  }
}
