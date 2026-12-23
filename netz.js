// Verbindung zu den Mitspielern. Normalerweise müsst ihr hier nichts ändern, nur benutzen:
//
//   const netz = new Netz('anna', 'mein-raum');   mit Freunden
//   const netz = new Netz('anna');                alleine, mit eigenem Spielstand
//   netz.name                                eigener Name
//   netz.namen                               Map: ID -> Name aller anderen im Raum
//   netz.senden({ x: 5, y: 2 });             eigener Zustand, darf in jedem Bild aufgerufen werden
//   netz.mitspieler                          Map: ID -> letzter Zustand der anderen
//   netz.rufen('hupen', { laut: true });     einmaliges Ereignis an alle anderen
//   netz.beiEreignis = (name, daten, id) => { ... };
//   netz.speichern('block:3,4', 'rot');      für alle und dauerhaft; null löscht
//   netz.welt                                Map: Name -> gespeicherter Wert
//   netz.beiWert = (name, wert) => { ... };  jemand anderes hat etwas gespeichert (wert null = gelöscht)
//   netz.ablegen('karte:1', { ... });       für Großes (bis 100.000 Zeichen); wird nicht automatisch geladen
//   await netz.holen('karte:1')              lädt es bei Bedarf; null, wenn es nichts gibt
//   netz.beiBereit = () => { ... };          verbunden, die Welt ist geladen

const RELAY = 'wss://spiel-relay.rene3-schwarz.workers.dev';
const PRO_SEKUNDE = 5; // mehr verbraucht das kostenlose Cloudflare-Kontingent schneller

export class Netz {
  constructor(name, raum, relay = RELAY) {
    this.adresse = `${relay}/${raum ? `raum/${raum}` : 'solo'}?name=${encodeURIComponent(name)}`;
    this.id = null;
    this.name = name;
    this.bereit = false;
    this.namen = new Map();
    this.mitspieler = new Map();
    this.welt = new Map();
    this.beiEreignis = () => {};
    this.beiBereit = () => {};
    this.beiWert = () => {};
    this.beiStatus = () => {}; // Text für die Anzeige, leer = alles gut
    this.anfragen = new Map(); // Nummer -> { ja, nein }, für holen()
    this.nummer = 0;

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

  /** Gibt false zurück, wenn gerade keine Verbindung besteht. Andere erfahren davon nichts, dafür gibt es rufen(). */
  ablegen(name, wert) {
    if (this.bereit) this.schicken({ typ: 'ablegen', name, wert });
    return this.bereit;
  }

  holen(name) {
    return new Promise((ja, nein) => {
      if (!this.bereit) return nein(new Error('Keine Verbindung'));
      const nr = ++this.nummer;
      this.anfragen.set(nr, { ja, nein });
      this.schicken({ typ: 'holen', nr, name });
    });
  }

  // --- ab hier nur intern ---

  verbinden() {
    this.beiStatus('Verbinde …');
    this.ws = new WebSocket(this.adresse);
    this.ws.onmessage = ({ data }) => { if (data !== 'pong') this.empfangen(JSON.parse(data)); };
    this.ws.onclose = ({ code, reason }) => {
      this.bereit = false;
      this.mitspieler.clear();
      this.namen.clear();
      for (const { nein } of this.anfragen.values()) nein(new Error('Verbindung verloren'));
      this.anfragen.clear();
      this.beiStatus(code === 4001 ? reason : 'Verbindung verloren, neuer Versuch …');
      setTimeout(() => this.verbinden(), code === 4001 ? 10000 : 2000);
    };
  }

  empfangen(n) {
    if (n.typ === 'hallo') {
      this.id = n.id;
      this.namen = new Map(n.spieler.map(([id, name]) => [id, name]));
      this.mitspieler = new Map(n.spieler.filter((s) => s[2]).map(([id, , daten]) => [id, daten]));
      this.welt.clear();
      this.zuletzt = undefined;
    } else if (n.typ === 'zustand') this.mitspieler.set(n.id, n.daten);
    else if (n.typ === 'da') {
      this.namen.set(n.id, n.name);
      this.zuletzt = undefined; // damit der Neue erfährt, wo wir stehen
    } else if (n.typ === 'weg') {
      this.namen.delete(n.id);
      this.mitspieler.delete(n.id);
    } else if (n.typ === 'geholt') {
      this.anfragen.get(n.nr)?.ja(n.wert);
      this.anfragen.delete(n.nr);
    }
    else if (n.typ === 'ereignis') this.beiEreignis(n.name, n.daten, n.id);
    else if (n.typ === 'welt') for (const [name, wert] of n.werte) {
      this.merken(name, wert);
      if (this.bereit) this.beiWert(name, wert);
    }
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
    if (!this.namen.size) return; // allein im Raum: spart Cloudflare-Kontingent
    if (!this.bereit || !this.zustand || this.zustand === this.zuletzt) return;
    this.ws.send(this.zuletzt = this.zustand);
  }

  schicken(inhalt) {
    if (this.offen) this.ws.send(JSON.stringify(inhalt));
  }
}
