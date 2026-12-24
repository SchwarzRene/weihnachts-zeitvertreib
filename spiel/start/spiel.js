// Verbindet alles: Regeln (Imperium), Zeichnen (Bühne), Menüs (Oberfläche, Geldspiele) und Netz.
import { Buehne } from '../anzeige/buehne.js';
import { Geldspiele } from '../geld/geldspiele.js';
import { Imperium } from '../regeln/imperium.js';
import { Oberflaeche } from '../anzeige/oberflaeche.js';
import { FELD, KARTEN, blockiert, weg } from '../stadt/welt.js';

const TASTEN = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const VORSATZ = 'reich:'; // so heißen unsere Einträge im gemeinsamen Speicher des Raums
const SPEICHERN = 20000;
const NAH = 420; // so weit trägt die Stimme

export class Spiel {
  constructor(netz, raum) {
    this.netz = netz;
    this.raum = raum;
    this.platz = `reich:${netz.name}`;
    this.gedrueckt = new Set();
    this.effekte = [];
    this.auswahl = null;
    this.zielWahl = null;
    this.ziel = null;
    this.route = [];
    this.zustaende = new Map(); // Netz-ID -> zuletzt verarbeiteter Zustand
    this.canvas = document.getElementById('feld');
    this.buehne = new Buehne(this.canvas);
    this.status = document.getElementById('status');

    const bereit = new Promise((ok) => { netz.beiBereit = ok; });
    this.starten(bereit);
  }

  async starten(bereit) {
    const bilder = this.buehne.laden((anteil) => { this.status.textContent = `Lade Stadt … ${Math.round(anteil * 100)} %`; });
    await bereit;
    const stand = await this.standHolen();
    await bilder;
    this.status.textContent = '';

    this.imperium = new Imperium({ name: this.netz.name, stand, saat: this.raum ?? `solo-${this.netz.name}` });
    const befehl = (typ, daten) => this.imperium.befehl(typ, daten);
    this.geldspiele = new Geldspiele(document.getElementById('geldspiele'), { befehl });
    this.oberflaeche = new Oberflaeche(document.getElementById('oberflaeche'), {
      befehl,
      moeglich: (id) => this.imperium.moeglich(id),
      auswahl: (id) => { this.auswahl = id; },
      ortWaehlen: (id) => this.hingehen(id),
      geldspiel: (ort) => { this.anhalten(); this.geldspiele.oeffnen(ort, this.imperium, this.imperium.saat); },
      zielWaehlen: (wahl) => { this.zielWahl = wahl; },
    });

    this.allesAnwenden();
    this.netz.beiBereit = () => { this.zustaende.clear(); this.allesAnwenden(); };
    this.netz.beiWert = (name, wert) => this.wertAnwenden(name, wert);
    this.netz.beiEreignis = (name, daten, id) => this.imperium.netzRein(name, daten, id);

    this.eingabeVerbinden();
    setInterval(() => this.gebieteTeilen(), 1000);
    setInterval(() => this.anzeigen(), 200);
    setInterval(() => this.speichern(), SPEICHERN);
    addEventListener('visibilitychange', () => { if (document.hidden) this.speichern(); });
    addEventListener('pagehide', () => this.speichern());
    this.anzeigen();
    if (!stand) this.oberflaeche.einstieg?.();
    this.letztesBild = performance.now();
    requestAnimationFrame((t) => this.bild(t));
  }

  /** Ohne sicheren Stand nicht starten, sonst überschreibt ein leerer Anfang das alte Reich. */
  async standHolen() {
    for (;;) {
      try { return await this.netz.holen(this.platz); } catch { await new Promise((ok) => setTimeout(ok, 1000)); }
    }
  }

  speichern() {
    this.netz.ablegen(this.platz, this.imperium.stand());
  }

  // --- Jedes Bild ---

  bild(jetzt) {
    const dt = Math.min(0.1, (jetzt - this.letztesBild) / 1000);
    this.letztesBild = jetzt;
    const { imperium } = this;
    this.mitspielerAnwenden();
    imperium.tick(dt, { ...this.richtung(), vollgas: this.vollgas, rennen: this.vollgas || this.oberflaeche.richtung().rennen === true });
    for (const e of imperium.abholen()) {
      if (e.typ === 'meldung') this.oberflaeche.meldung(e);
      else this.effekte.push(e);
    }
    for (const { name, daten } of imperium.netzRaus()) this.netz.rufen(name, daten);
    this.netz.senden(imperium.sicht());
    this.buehne.zeichnen(this.szene(), dt);
    this.effekte = [];
    requestAnimationFrame((t) => this.bild(t));
  }

  szene() {
    const { imperium } = this, { ich, fahren, logistik } = imperium, auto = fahren.auto ?? null, { karte } = ich;
    const figuren = [];
    for (const f of imperium.figuren.values()) if (f.karte === karte && !f.imFahrzeug && !f.drinnen && !(auto && f === ich)) figuren.push(f);
    for (const { figuren: fremde = [] } of imperium.fremde.values()) for (const f of fremde) if (f.karte === karte) figuren.push(f);
    const stadt = karte === 'stadt';
    return {
      karte, kamera: auto ?? ich, figuren, ich: ich.id, auto, auswahl: this.auswahl, ziel: this.ziel,
      autos: stadt ? fahren.autos : null, buendel: fahren.buendel, fahrzeuge: stadt ? logistik.fahrzeuge : null,
      strassen: logistik.strassen, sperren: stadt ? logistik.sperren : [],
      zug: stadt ? logistik.zug : null, schranken: stadt ? logistik.schranken : null, unfaelle: stadt ? logistik.unfaelle : null, gebiete: imperium.gebiete, bauten: imperium.bauten,
      haeuser: imperium.haeuser, fenster: stadt ? imperium.bewohner?.fenster : null, felder: imperium.markt?.felder, tageszeit: imperium.konto.tageszeit, effekte: this.effekte,
    };
  }

  anzeigen() {
    const { imperium, netz, canvas } = this, { ich } = imperium, zoom = this.buehne.zoom || 1;
    const breite = canvas.clientWidth, hoehe = canvas.clientHeight;
    // Auf kleinen Schirmen weniger Leute, sonst ruckelt es
    imperium.bewohner?.anzeige({ max: Math.min(breite, hoehe) < 600 ? 35 : 70, breite: breite / zoom, hoehe: hoehe / zoom });
    const spieler = [...imperium.fremde].map(([id, p]) => {
      const f = p.figuren?.find((x) => x.art === 'spieler');
      return { id, name: p.name, klan: p.klan, nah: !!f && f.karte === ich.karte && Math.hypot(f.x - ich.x, f.y - ich.y) < NAH };
    });
    this.oberflaeche.aktualisieren(imperium, { bereit: netz.bereit, status: this.status.textContent, raum: this.raum, spieler });
    if (this.geldspiele.offen) this.geldspiele.aktualisieren(imperium);
    this.schiessKnopf.hidden = ich.waffe === 'keine' || !!imperium.fahren.auto || !!this.geldspiele.offen || !!this.zielWahl;
  }

  // --- Mitspieler ---

  mitspielerAnwenden() {
    const { imperium, netz } = this;
    for (const id of [...imperium.fremde.keys()]) if (!netz.mitspieler.has(id)) { imperium.sichtRein(id, '', null); this.zustaende.delete(id); }
    for (const [id, daten] of netz.mitspieler) {
      if (this.zustaende.get(id) === daten) continue;
      this.zustaende.set(id, daten);
      imperium.sichtRein(id, netz.namen.get(id), daten);
    }
  }

  allesAnwenden() {
    for (const [name, wert] of this.netz.welt) this.wertAnwenden(name, wert);
  }

  wertAnwenden(name, wert) {
    if (name.startsWith(VORSATZ)) this.imperium.gebietRein(name.slice(VORSATZ.length), wert);
  }

  gebieteTeilen() {
    if (!this.netz.bereit) return; // die Änderungen bleiben im Imperium liegen
    for (const { id, wert } of this.imperium.gebietRaus()) this.netz.speichern(VORSATZ + id, wert);
  }

  // --- Eingabe ---

  /** Tasten und Steuerkreis gehen vor, sonst läuft die Figur zum angetippten Punkt. */
  richtung() {
    let { dx, dy } = this.oberflaeche.richtung();
    for (const taste of this.gedrueckt) { dx += TASTEN[taste][0]; dy += TASTEN[taste][1]; }
    if (dx || dy) { this.anhalten(); const l = Math.max(1, Math.hypot(dx, dy)); return { dx: dx / l, dy: dy / l }; }
    return this.aufRoute();
  }

  aufRoute() {
    const { ich, fahren } = this.imperium;
    if (fahren.auto || ich.karte !== this.routenKarte) this.anhalten();
    while (this.route.length && Math.hypot(this.route[0].x - ich.x, this.route[0].y - ich.y) < 3) this.route.shift();
    const punkt = this.route[0];
    if (!punkt) { if (this.route.gestartet) this.anhalten(); return { dx: 0, dy: 0 }; }
    // Kommt die Figur nicht voran, neu planen, nach dem dritten Mal aufgeben
    const jetzt = performance.now(), r = this.route;
    if (!r.seit || Math.hypot(ich.x - r.x, ich.y - r.y) > 8) Object.assign(r, { seit: jetzt, x: ich.x, y: ich.y });
    else if (jetzt - r.seit > 700) {
      const versuche = (r.versuche ?? 0) + 1;
      if (versuche > 3 || !this.ziel) this.anhalten();
      else { this.laufenZu(this.ziel); this.route.versuche = versuche; }
      return { dx: 0, dy: 0 };
    }
    // Kurz vor dem Punkt langsamer, sonst schießt sie darüber hinaus
    const x = punkt.x - ich.x, y = punkt.y - ich.y, l = Math.hypot(x, y), tempo = Math.min(1, l / 8);
    return { dx: (x / l) * tempo, dy: (y / l) * tempo };
  }

  anhalten() {
    if (this.route.length || this.route.gestartet) this.ziel = null;
    this.route = [];
  }

  laufenZu(punkt) {
    const { ich, fahren } = this.imperium;
    this.anhalten();
    this.ziel = { x: punkt.x, y: punkt.y };
    if (fahren.auto) return; // im Auto zeigt der Pfeil nur die Richtung
    this.route = weg(ich.karte, ich, punkt);
    this.route.gestartet = true;
    this.routenKarte = ich.karte;
  }

  hingehen(id) {
    const { imperium } = this, karte = KARTEN[imperium.ich.karte];
    const punkt = karte.orte[id] ?? karte.bauplaetze?.find((b) => b.id === id) ?? karte.tueren?.find((t) => t.id === id) ?? imperium.figuren.get(id);
    if (!punkt) return;
    this.oberflaeche.schliessen();
    this.laufenZu(punkt);
  }

  tippen(x, y) {
    const { buehne, imperium, oberflaeche } = this;
    const figur = buehne.figurBei(x, y), fahrzeug = figur ? null : buehne.fahrzeugBei(x, y), ort = figur || fahrzeug ? null : buehne.ortBei(x, y);
    const punkt = buehne.zuWelt(x, y);
    if (this.zielWahl) {
      const ziel = figur ? { figur } : ort ? { [/^b(\d|_)/.test(ort) ? 'platz' : 'ort']: ort } : punkt;
      this.zielWahl.fertig(ziel);
    } else if (figur && figur !== imperium.ich.id) oberflaeche.figurOeffnen(figur);
    else if (fahrzeug) { if (imperium.fahren.autos.has(fahrzeug)) oberflaeche.ortOeffnen(fahrzeug); else oberflaeche.fahrzeugOeffnen(fahrzeug); }
    else if (ort) oberflaeche.ortOeffnen(ort);
    else if (!blockiert(imperium.ich.karte, punkt.x, punkt.y)) { oberflaeche.schliessen(); this.laufenZu(punkt); }
  }

  /** E: ins nächste Auto steigen oder aussteigen. */
  auto() {
    const { imperium } = this, { ich, fahren } = imperium;
    if (fahren.auto) return this.melden(imperium.befehl('aussteigen', {}));
    const nah = [...fahren.autos.values()].map((a) => ({ a, d: Math.hypot(a.x - ich.x, a.y - ich.y) })).sort((p, q) => p.d - q.d)[0];
    if (nah && nah.d < 3 * FELD) this.melden(imperium.befehl('einsteigen', { auto: nah.a.id }));
  }

  /** Schießen auf die ausgewählte Person, sonst auf den nächsten Gegner. */
  feuern(halten) {
    const { imperium } = this, { ich } = imperium, f = this.auswahl ? imperium.figur(this.auswahl) : null;
    if (ich.waffe === 'keine' || imperium.fahren.auto) return;
    const gewaehlt = f && f !== ich && f.karte === ich.karte && f.besitzer !== 'ich';
    if (gewaehlt && Math.hypot(f.x - ich.x, f.y - ich.y) < 420) this.melden(imperium.befehl('schiessen', { x: f.x, y: f.y }));
    else this.melden(imperium.befehl('schiessen', { voraus: true, nurZiel: halten }));
  }

  melden(antwort) {
    if (antwort?.text) this.oberflaeche.meldung({ text: antwort.text, art: antwort.ok ? 'info' : 'schlecht' });
  }

  eingabeVerbinden() {
    addEventListener('keydown', (e) => {
      if (this.geldspiele.offen || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input, textarea, select')) return;
      if (e.key === 'Shift') this.vollgas = true;
      if (e.code === 'KeyE' && !e.repeat) this.auto();
      // Leertaste schießt; nur wer mit der Tastatur auf einem Knopf steht, drückt damit den Knopf
      if (e.code === 'Space' && !e.target.matches?.('button:focus-visible')) { e.preventDefault(); this.feuern(e.repeat); return; }
      if (!TASTEN[e.code]) return;
      e.preventDefault();
      this.gedrueckt.add(e.code);
    });
    addEventListener('keyup', (e) => {
      if (e.key === 'Shift') this.vollgas = false;
      this.gedrueckt.delete(e.code);
    });
    addEventListener('blur', () => { this.gedrueckt.clear(); this.vollgas = false; });

    this.canvas.addEventListener('click', (e) => this.tippen(e.clientX, e.clientY));
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Knopf fürs Handy: halten schießt weiter, solange ein Gegner da ist
    const knopf = this.schiessKnopf = document.createElement('button');
    let takt = 0;
    const los = () => { clearInterval(takt); knopf.classList.remove('gedrueckt'); };
    knopf.type = 'button'; knopf.className = 'schiessknopf'; knopf.hidden = true;
    knopf.setAttribute('aria-label', 'Schießen');
    knopf.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/><path d="M12 1v6M12 17v6M1 12h6M17 12h6"/></svg>';
    knopf.addEventListener('pointerdown', (e) => { e.preventDefault(); los(); knopf.classList.add('gedrueckt'); this.feuern(false); takt = setInterval(() => this.feuern(true), 100); });
    for (const n of ['pointerup', 'pointercancel', 'pointerleave', 'contextmenu']) knopf.addEventListener(n, (e) => { e.preventDefault(); los(); });
    addEventListener('blur', los);
    document.getElementById('oberflaeche').after(knopf);
  }
}
