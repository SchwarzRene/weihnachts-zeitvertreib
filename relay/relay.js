// Das Relay auf Cloudflare: leitet Nachrichten zwischen den Spielern eines Raums weiter und
// speichert die gemeinsame Welt. Es kennt keine Spielregeln, die stehen alle im Browser-Code.
import { DurableObject } from 'cloudflare:workers';

const ERLAUBT = /^(https:\/\/schwarzrene\.github\.io|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
const MAX_SPIELER = 16;
const MAX_ZEICHEN = 4096; // pro Nachricht
const MAX_PRO_SEKUNDE = 60; // Nachrichten pro Spieler
const MAX_SPEICHER = 5_000_000; // Bytes pro Raum
const MAX_STILLE = 120_000; // ms ohne Lebenszeichen

export default {
  fetch(req, env) {
    const raum = new URL(req.url).pathname.match(/^\/raum\/([a-z0-9-]{1,30})$/)?.[1];
    if (!raum) return new Response('Nicht gefunden. Räume: /raum/<name>', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket erwartet', { status: 426 });
    if (!ERLAUBT.test(req.headers.get('Origin') ?? '')) return new Response('Nicht erlaubt', { status: 403 });
    return env.RAUM.get(env.RAUM.idFromName(raum)).fetch(req);
  },
};

export class Raum extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS welt (name TEXT PRIMARY KEY, wert TEXT NOT NULL)');
    this.zaehler = new Map(); // WebSocket -> { ab, anzahl }
    // Pings beantwortet Cloudflare selbst, ohne den Raum aufzuwecken.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  fetch() {
    this.aufraeumen();
    const andere = this.ctx.getWebSockets();
    const [browser, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    if (andere.length >= MAX_SPIELER) {
      ws.close(4001, 'Raum ist voll');
      return new Response(null, { status: 101, webSocket: browser });
    }

    const id = crypto.randomUUID().slice(0, 8);
    ws.serializeAttachment({ id, seit: Date.now() });
    const spieler = andere.map((a) => a.deserializeAttachment()).filter((a) => a?.daten !== undefined);
    this.senden(ws, { typ: 'hallo', id, spieler: spieler.map((a) => [a.id, a.daten]) });
    const welt = this.sql.exec('SELECT name, wert FROM welt').toArray().map((z) => [z.name, JSON.parse(z.wert)]);
    for (let i = 0; i < welt.length; i += 500) this.senden(ws, { typ: 'welt', werte: welt.slice(i, i + 500) });
    this.senden(ws, { typ: 'bereit' });
    return new Response(null, { status: 101, webSocket: browser });
  }

  webSocketMessage(ws, text) {
    const ich = ws.deserializeAttachment();
    if (!ich || typeof text !== 'string' || text.length > MAX_ZEICHEN) return;
    if (this.zuSchnell(ws)) return ws.close(4002, 'Zu viele Nachrichten');
    let n;
    try { n = JSON.parse(text); } catch { return; }

    if (n?.typ === 'zustand' && n.daten !== undefined) {
      ws.serializeAttachment({ ...ich, daten: n.daten }); // für alle, die später beitreten
      this.anAndere(ws, { typ: 'zustand', id: ich.id, daten: n.daten });
    } else if (n?.typ === 'ereignis') {
      this.anAndere(ws, { typ: 'ereignis', id: ich.id, name: n.name, daten: n.daten });
    } else if (n?.typ === 'speichern' && typeof n.name === 'string' && n.name.length <= 100) {
      const wert = n.wert ?? null;
      if (wert === null) this.sql.exec('DELETE FROM welt WHERE name = ?', n.name);
      else if (this.sql.databaseSize < MAX_SPEICHER)
        this.sql.exec('INSERT OR REPLACE INTO welt VALUES (?, ?)', n.name, JSON.stringify(wert));
      else return this.senden(ws, { typ: 'fehler', text: 'Der Speicher dieses Raums ist voll.' });
      this.anAndere(ws, { typ: 'welt', werte: [[n.name, wert]] });
    }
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
