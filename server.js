// Läuft auf Cloudflare. Die Dateien aus public/ liefert Cloudflare selbst aus,
// hier kommen nur die WebSocket-Verbindungen an: /ws/<raum>
import { DurableObject } from 'cloudflare:workers';
import karte from './karte.js';
import { Spiel } from './spiel.js';

const TICK = 1 / 30;
const MAX_STILLE = 20; // Sekunden ohne Nachricht, danach gilt ein Browser als weg

export default {
  fetch(req, env) {
    const raum = new URL(req.url).pathname.match(/^\/ws\/([a-z0-9]{1,20})$/)?.[1];
    if (!raum) return new Response('Nicht gefunden', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket erwartet', { status: 426 });
    return env.RAUM.get(env.RAUM.idFromName(raum)).fetch(req);
  },
};

/** Ein Raum = ein laufendes Spiel mit eigener, dauerhaft gespeicherter Siegerliste. */
export class Raum extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS siege (name TEXT PRIMARY KEY, anzahl INTEGER NOT NULL)');
    this.spiel = new Spiel(karte);
    this.clients = new Map(); // WebSocket -> { id, stille }
    this.uhr = null;
  }

  fetch() {
    const [browser, ws] = Object.values(new WebSocketPair());
    ws.accept();
    this.clients.set(ws, { id: null, stille: 0 });
    ws.addEventListener('message', ({ data }) => this.nachricht(ws, data));
    ws.addEventListener('close', () => this.trennen(ws));
    ws.addEventListener('error', () => this.trennen(ws));
    this.uhr ??= setInterval(() => this.tick(), TICK * 1000);
    return new Response(null, { status: 101, webSocket: browser });
  }

  nachricht(ws, daten) {
    const client = this.clients.get(ws);
    if (!client || typeof daten !== 'string' || daten.length > 1024) return;
    let n;
    try { n = JSON.parse(daten); } catch { return; }
    client.stille = 0;
    if (n?.typ === 'eingabe') this.spiel.eingabe(client.id, n);
    if (n?.typ === 'beitreten' && client.id === null) {
      client.id = this.spiel.beitreten(n.name);
      if (client.id === null) return this.senden(ws, { typ: 'voll' });
      this.senden(ws, { typ: 'willkommen', id: client.id, karte: this.spiel.karte, maxLeben: this.spiel.e.leben });
      this.senden(ws, this.siegerliste());
    }
  }

  tick() {
    const vorher = this.spiel.sieger;
    this.spiel.tick(TICK);
    if (this.spiel.sieger && !vorher) {
      this.sql.exec('INSERT INTO siege VALUES (?, 1) ON CONFLICT (name) DO UPDATE SET anzahl = anzahl + 1', this.spiel.sieger);
      this.anAlle(this.siegerliste());
    }
    for (const [ws, client] of this.clients) {
      client.stille += TICK;
      if (client.stille > MAX_STILLE) this.trennen(ws);
    }
    this.anAlle({ typ: 'zustand', ...this.spiel.zustand() });
  }

  siegerliste() {
    return { typ: 'siege', liste: this.sql.exec('SELECT name, anzahl FROM siege ORDER BY anzahl DESC, name LIMIT 5').toArray() };
  }

  anAlle(inhalt) {
    for (const ws of [...this.clients.keys()]) this.senden(ws, inhalt);
  }

  senden(ws, inhalt) {
    try { ws.send(JSON.stringify(inhalt)); } catch { this.trennen(ws); }
  }

  trennen(ws) {
    const client = this.clients.get(ws);
    if (!client) return;
    this.clients.delete(ws);
    this.spiel.verlassen(client.id);
    try { ws.close(); } catch { /* war schon zu */ }
    // Ohne Spieler die Uhr anhalten, sonst verbraucht der leere Raum weiter Rechenzeit.
    if (!this.clients.size) { clearInterval(this.uhr); this.uhr = null; }
  }
}
