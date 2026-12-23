// Das Relay auf Cloudflare: leitet Nachrichten zwischen den Spielern eines Raums weiter und
// speichert Spielstände. Es kennt keine Spielregeln, die stehen alle im Browser-Code.
import { DurableObject } from 'cloudflare:workers';

const ERLAUBT = /^(https:\/\/schwarzrene\.github\.io|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
const MAX_SPIELER = 20; // pro Raum
const MAX_ZEICHEN = 4096; // pro Nachricht
const MAX_ZEICHEN_ABLAGE = 100_000; // pro Eintrag in der Ablage
const MAX_PRO_SEKUNDE = 60; // Nachrichten pro Spieler
const MAX_WELT = 20_000; // Einträge, die beim Beitreten geladen werden
const MAX_SPEICHER = 200_000_000; // Bytes pro Raum; kostenlos sind 5 GB für alle Räume zusammen
const MAX_STILLE = 120_000; // ms ohne Lebenszeichen

export default {
  fetch(req, env) {
    if (!ERLAUBT.test(req.headers.get('Origin') ?? '')) return new Response('Nicht erlaubt', { status: 403 });
    const adresse = new URL(req.url);
    const raum = adresse.pathname.match(/^\/(solo|raum\/[a-z0-9-]{1,30})$/)?.[1];
    if (!raum) return new Response('Nicht gefunden', { status: 404 });
    const name = adresse.searchParams.get('name') ?? '';
    if (!/^[\p{L}\p{N}_-]{1,12}$/u.test(name)) return new Response('Ungültiger Name', { status: 400 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket erwartet', { status: 426 });
    return env.RAUM.get(env.RAUM.idFromName(raum === 'solo' ? `solo:${name}` : raum.slice(5))).fetch(req);
  },
};

/** Ein Raum: der Spielstand eines Spielers oder ein gemeinsames Spiel. */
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
    const [browser, ws] = Object.values(new WebSocketPair());
    const antwort = new Response(null, { status: 101, webSocket: browser });
    if (andere.length >= MAX_SPIELER) {
      ws.accept();
      ws.close(4001, 'Raum ist voll');
      return antwort;
    }
    this.ctx.acceptWebSocket(ws);

    const name = new URL(req.url).searchParams.get('name');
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
    return antwort;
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
