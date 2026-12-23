// Das Relay auf Cloudflare: verwaltet Konten, leitet Nachrichten zwischen den Spielern eines Raums
// weiter und speichert Spielstände. Es kennt keine Spielregeln, die stehen alle im Browser-Code.
import { DurableObject } from 'cloudflare:workers';

const ERLAUBT = /^(https:\/\/schwarzrene\.github\.io|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
const MAX_KONTEN = 200;
const MAX_VERSUCHE = 10; // falsche Anmeldungen und neue Konten pro Anschluss in 15 Minuten
const ANMELDUNG_TAGE = 90;
const MAX_SPIELER = 20; // pro Raum
const MAX_ZEICHEN = 4096; // pro Nachricht
const MAX_ZEICHEN_ABLAGE = 100_000; // pro Eintrag in der Ablage
const MAX_PRO_SEKUNDE = 60; // Nachrichten pro Spieler
const MAX_WELT = 20_000; // Einträge, die beim Beitreten geladen werden
const MAX_SPEICHER = 200_000_000; // Bytes pro Raum; kostenlos sind 5 GB für alle Räume zusammen
const MAX_STILLE = 120_000; // ms ohne Lebenszeichen

export default {
  async fetch(req, env) {
    const herkunft = req.headers.get('Origin') ?? '';
    if (!ERLAUBT.test(herkunft)) return new Response('Nicht erlaubt', { status: 403 });
    const pfad = new URL(req.url).pathname;
    const konten = env.KONTEN.get(env.KONTEN.idFromName('alle'));

    const aktion = pfad.match(/^\/konto\/(registrieren|anmelden|abmelden)$/)?.[1];
    if (aktion && req.method === 'POST') {
      const text = await req.text();
      let daten;
      try { daten = JSON.parse(text.slice(0, 1000)); } catch { /* bleibt undefined */ }
      const antwort = await konten[aktion](daten ?? {}, req.headers.get('CF-Connecting-IP') ?? '');
      return Response.json(antwort, {
        status: antwort.fehler ? 400 : 200,
        headers: { 'Access-Control-Allow-Origin': herkunft, Vary: 'Origin' },
      });
    }

    const raum = pfad.match(/^\/(solo|raum\/[a-z0-9-]{1,30})$/)?.[1];
    if (!raum) return new Response('Nicht gefunden', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket erwartet', { status: 426 });
    // Browser können bei WebSockets nur auf diesem Weg etwas mitschicken: "spiel, <token>"
    const token = req.headers.get('Sec-WebSocket-Protocol')?.split(',')[1]?.trim();
    const name = await konten.pruefen(token);
    if (!name) return ablehnen(4004, 'Bitte neu anmelden');
    const weiter = new Request(req);
    weiter.headers.set('X-Name', name);
    // Der private Raum hängt am Konto, nicht an der Adresse: Niemand kann einen fremden öffnen.
    return env.RAUM.get(env.RAUM.idFromName(raum === 'solo' ? `solo:${name}` : raum.slice(5))).fetch(weiter);
  },
};

const verbunden = (browser) =>
  new Response(null, { status: 101, webSocket: browser, headers: { 'Sec-WebSocket-Protocol': 'spiel' } });

/** Den Grund kann ein Browser nur lesen, wenn die Verbindung erst zustande kommt. */
function ablehnen(code, grund) {
  const [browser, ws] = Object.values(new WebSocketPair());
  ws.accept();
  ws.close(code, grund);
  return verbunden(browser);
}

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const zufall = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const sha256 = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

/** Alle Konten, genau einmal vorhanden. Das Passwort selbst kommt nie an, siehe konto.js. */
export class Konten extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS konten (name TEXT PRIMARY KEY, salz TEXT NOT NULL, hash TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS anmeldungen (hash TEXT PRIMARY KEY, name TEXT NOT NULL, bis INTEGER NOT NULL)');
    this.versuche = new Map(); // Anschluss -> { ab, anzahl }
  }

  async registrieren({ name, schluessel }, anschluss) {
    if (typeof name !== 'string' || !/^[a-z0-9_-]{2,12}$/.test(name))
      return { fehler: 'Der Name braucht 2 bis 12 Zeichen: Kleinbuchstaben, Zahlen, - oder _' };
    if (typeof schluessel !== 'string' || !/^[0-9a-f]{64}$/.test(schluessel)) return { fehler: 'Ungültige Anfrage' };
    if (this.zuViele(anschluss)) return { fehler: 'Zu viele Versuche, bitte in 15 Minuten noch einmal.' };
    const salz = zufall();
    const hash = await sha256(salz + schluessel);
    if (this.sql.exec('SELECT 1 FROM konten WHERE name = ?', name).toArray().length)
      return { fehler: 'Diesen Namen gibt es schon.' };
    if (this.sql.exec('SELECT COUNT(*) AS n FROM konten').one().n >= MAX_KONTEN)
      return { fehler: 'Es sind keine neuen Konten mehr möglich.' };
    this.sql.exec('INSERT INTO konten VALUES (?, ?, ?)', name, salz, hash);
    this.zaehlen(anschluss);
    return this.neueAnmeldung(name);
  }

  async anmelden({ name, schluessel }, anschluss) {
    if (this.zuViele(anschluss)) return { fehler: 'Zu viele Versuche, bitte in 15 Minuten noch einmal.' };
    this.zaehlen(anschluss); // vor dem Prüfen, damit gleichzeitige Versuche mitzählen
    const [konto] = this.sql.exec('SELECT salz, hash FROM konten WHERE name = ?', String(name)).toArray();
    if (!konto || (await sha256(konto.salz + schluessel)) !== konto.hash)
      return { fehler: 'Name oder Passwort ist falsch.' };
    this.versuche.delete(anschluss);
    return this.neueAnmeldung(name);
  }

  async abmelden({ token }) {
    this.sql.exec('DELETE FROM anmeldungen WHERE hash = ?', await sha256(String(token)));
    return {};
  }

  /** Gibt den Namen zum Token zurück oder null. */
  async pruefen(token) {
    if (!token) return null;
    const hash = await sha256(token);
    return this.sql.exec('SELECT name FROM anmeldungen WHERE hash = ? AND bis > ?', hash, Date.now()).toArray()[0]?.name ?? null;
  }

  async neueAnmeldung(name) {
    const token = zufall();
    const hash = await sha256(token);
    this.sql.exec('DELETE FROM anmeldungen WHERE bis < ?', Date.now());
    this.sql.exec('INSERT INTO anmeldungen VALUES (?, ?, ?)', hash, name, Date.now() + ANMELDUNG_TAGE * 86_400_000);
    return { name, token };
  }

  zuViele(anschluss) {
    const v = this.versuche.get(anschluss);
    if (v && Date.now() - v.ab > 15 * 60_000) this.versuche.delete(anschluss);
    return (this.versuche.get(anschluss)?.anzahl ?? 0) >= MAX_VERSUCHE;
  }

  zaehlen(anschluss) {
    const v = this.versuche.get(anschluss) ?? { ab: Date.now(), anzahl: 0 };
    v.anzahl++;
    this.versuche.set(anschluss, v);
  }
}

/** Ein Raum: ein privater Spielstand oder ein gemeinsames Spiel. */
export class Raum extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS welt (name TEXT PRIMARY KEY, wert TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS ablage (name TEXT PRIMARY KEY, wert TEXT NOT NULL)');
    this.zaehler = new Map(); // WebSocket -> { ab, anzahl }
    // Pings beantwortet Cloudflare selbst, ohne den Raum aufzuwecken.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  fetch(req) {
    this.aufraeumen();
    const andere = this.ctx.getWebSockets().filter((a) => a.readyState === WebSocket.OPEN);
    if (andere.length >= MAX_SPIELER) return ablehnen(4001, 'Raum ist voll');
    const [browser, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);

    const name = req.headers.get('X-Name');
    const id = crypto.randomUUID().slice(0, 8);
    ws.serializeAttachment({ id, name, seit: Date.now() });
    const spieler = andere.map((a) => a.deserializeAttachment()).filter(Boolean);
    this.senden(ws, { typ: 'hallo', id, name, spieler: spieler.map((a) => [a.id, a.name, a.daten]) });
    this.anAndere(ws, { typ: 'da', id, name });
    let werte = [];
    for (const z of this.sql.exec('SELECT name, wert FROM welt')) {
      werte.push([z.name, JSON.parse(z.wert)]);
      if (werte.length === 500) { this.senden(ws, { typ: 'welt', werte }); werte = []; }
    }
    if (werte.length) this.senden(ws, { typ: 'welt', werte });
    this.senden(ws, { typ: 'bereit' });
    return verbunden(browser);
  }

  webSocketMessage(ws, text) {
    const ich = ws.deserializeAttachment();
    if (!ich || typeof text !== 'string' || text.length > MAX_ZEICHEN_ABLAGE) return;
    if (this.zuSchnell(ws)) return ws.close(4002, 'Zu viele Nachrichten');
    let n;
    try { n = JSON.parse(text); } catch { return; }
    if (text.length > MAX_ZEICHEN && n?.typ !== 'ablegen')
      return this.senden(ws, { typ: 'fehler', text: 'Eine Nachricht war zu lang.' });

    if (n?.typ === 'zustand' && n.daten !== undefined) {
      ws.serializeAttachment({ ...ich, daten: n.daten }); // für alle, die später beitreten
      this.anAndere(ws, { typ: 'zustand', id: ich.id, daten: n.daten });
    } else if (n?.typ === 'ereignis') {
      this.anAndere(ws, { typ: 'ereignis', id: ich.id, name: n.name, daten: n.daten });
    } else if (typeof n?.name !== 'string' || n.name.length > 100) {
      // alles Weitere braucht einen gültigen Namen
    } else if (n.typ === 'speichern') {
      if (this.schreiben(ws, 'welt', n)) this.anAndere(ws, { typ: 'welt', werte: [[n.name, n.wert ?? null]] });
    } else if (n.typ === 'ablegen') {
      this.schreiben(ws, 'ablage', n);
    } else if (n.typ === 'holen') {
      const [z] = this.sql.exec('SELECT wert FROM ablage WHERE name = ?', n.name).toArray();
      this.senden(ws, { typ: 'geholt', nr: n.nr, wert: z ? JSON.parse(z.wert) : null });
    }
  }

  /** Schreibt oder löscht einen Eintrag. Die Zahl der Welt-Einträge läuft mit, statt jedes Mal alle zu zählen. */
  schreiben(ws, tabelle, { name, wert }) {
    const neu = !this.sql.exec(`SELECT 1 FROM ${tabelle} WHERE name = ?`, name).toArray().length;
    const loeschen = wert === null || wert === undefined;
    if (loeschen && neu) return false;
    const anzahl = this.ctx.storage.kv.get('eintraege') ?? 0;
    if (!loeschen && (this.sql.databaseSize > MAX_SPEICHER || (neu && tabelle === 'welt' && anzahl >= MAX_WELT))) {
      this.senden(ws, { typ: 'fehler', text: 'Der Speicher dieses Raums ist voll.' });
      return false;
    }
    if (loeschen) this.sql.exec(`DELETE FROM ${tabelle} WHERE name = ?`, name);
    else this.sql.exec(`INSERT OR REPLACE INTO ${tabelle} VALUES (?, ?)`, name, JSON.stringify(wert));
    if (tabelle === 'welt' && (neu || loeschen)) this.ctx.storage.kv.put('eintraege', anzahl + (loeschen ? -1 : 1));
    return true;
  }

  webSocketClose(ws) {
    this.zaehler.delete(ws);
    const ich = ws.deserializeAttachment();
    if (ich) this.anAndere(ws, { typ: 'weg', id: ich.id });
  }

  webSocketError(ws) {
    this.webSocketClose(ws);
  }

  zuSchnell(ws) {
    const jetzt = Date.now();
    let z = this.zaehler.get(ws);
    if (!z || jetzt - z.ab > 1000) this.zaehler.set(ws, (z = { ab: jetzt, anzahl: 0 }));
    return ++z.anzahl > MAX_PRO_SEKUNDE;
  }

  /** Trennt Browser, die ohne Abmeldung verschwunden sind (z. B. Handy ohne Netz). */
  aufraeumen() {
    for (const ws of this.ctx.getWebSockets()) {
      const zuletzt = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? ws.deserializeAttachment()?.seit ?? 0;
      if (Date.now() - zuletzt < MAX_STILLE) continue;
      this.webSocketClose(ws);
      ws.serializeAttachment(null);
      ws.close(4003, 'Keine Antwort');
    }
  }

  anAndere(ich, inhalt) {
    for (const ws of this.ctx.getWebSockets()) if (ws !== ich) this.senden(ws, inhalt);
  }

  senden(ws, inhalt) {
    try { ws.send(JSON.stringify(inhalt)); } catch { /* schon getrennt, webSocketClose folgt */ }
  }
}
