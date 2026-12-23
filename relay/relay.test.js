// Startet das Relay lokal und prüft es mit echten Verbindungen.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { unstable_startWorker } from 'wrangler';

const HIER = 'http://localhost:8000';
const SCHLUESSEL = 'a'.repeat(64);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let worker, url;

before(async () => {
  worker = await unstable_startWorker({ config: 'wrangler.jsonc', dev: { server: { port: 0 }, persist: false } });
  url = (await worker.url).href;
});
after(() => worker.dispose());

const konto = async (aktion, daten, anschluss = 'test', origin = HIER) => {
  const res = await fetch(`${url}konto/${aktion}`, { method: 'POST', body: JSON.stringify(daten), headers: { Origin: origin, 'CF-Connecting-IP': anschluss } });
  return res.status === 403 ? 403 : res.json();
};
const neu = async (name) => (await konto('registrieren', { name, schluessel: SCHLUESSEL }, `ip-${name}`)).token;

function client(pfad, token, origin = HIER) {
  const ws = new WebSocket(url.replace('http', 'ws') + pfad, { protocols: ['spiel', token], headers: { Origin: origin } });
  const post = [];
  ws.onmessage = ({ data }) => post.push(JSON.parse(data));
  const zu = new Promise((r) => { ws.onclose = (e) => r(e.code); });
  const warten = async (typ) => {
    for (let i = 0; i < 150; i++) {
      const n = post.findIndex((p) => p.typ === typ);
      if (n >= 0) return post.splice(n, 1)[0];
      await pause(20);
    }
    throw new Error(`Keine Nachricht: ${typ}`);
  };
  return { ws, post, zu, warten, schicken: (n) => ws.send(typeof n === 'string' ? n : JSON.stringify(n)) };
}

test('Konten', async () => {
  const { token } = await konto('registrieren', { name: 'anna', schluessel: SCHLUESSEL });
  assert.match(token, /^[0-9a-f]{64}$/);
  assert.match((await konto('registrieren', { name: 'anna', schluessel: 'b'.repeat(64) })).fehler, /gibt es schon/);
  assert.ok((await konto('registrieren', { name: 'solo:x', schluessel: SCHLUESSEL })).fehler);
  assert.ok((await konto('registrieren', { name: 'berta', schluessel: '123' })).fehler);
  assert.ok((await konto('anmelden', { name: 'anna', schluessel: 'b'.repeat(64) })).fehler);
  assert.ok((await konto('anmelden', null)).fehler);
  assert.equal(await konto('anmelden', { name: 'anna', schluessel: SCHLUESSEL }, 'x', 'https://boese.example'), 403);
  const zweites = await konto('anmelden', { name: 'anna', schluessel: SCHLUESSEL });
  assert.equal(zweites.name, 'anna');

  await konto('abmelden', { token });
  assert.equal(await client('solo', token).zu, 4004);
  assert.equal(await client('raum/eins', 'falsch').zu, 4004);
  const ok = client('solo', zweites.token);
  await ok.warten('bereit');
  ok.ws.close();
});

test('nach 10 falschen Passwörtern ist Schluss', async () => {
  await neu('opfer');
  for (let i = 0; i < 10; i++) await konto('anmelden', { name: 'opfer', schluessel: 'c' }, 'dieb');
  assert.match((await konto('anmelden', { name: 'opfer', schluessel: SCHLUESSEL }, 'dieb')).fehler, /Zu viele/);
  assert.ok((await konto('anmelden', { name: 'opfer', schluessel: SCHLUESSEL }, 'zuhause')).token);
});

test('gemeinsamer Raum: Zustand, Ereignisse, Welt, Ablage, Abmelden', async () => {
  const [ta, tb] = [await neu('carl'), await neu('dora')];
  const a = client('raum/eins', ta);
  const { id } = await a.warten('hallo');
  await a.warten('bereit');
  a.schicken('kein json');
  a.schicken('null');
  a.schicken({ typ: 'zustand', daten: { x: 1 } });
  a.schicken({ typ: 'speichern', name: 'block:1,1', wert: 'rot' });
  a.schicken({ typ: 'speichern', name: 'weg', wert: 1 });
  a.schicken({ typ: 'speichern', name: 'weg', wert: null });
  a.schicken({ typ: 'ablegen', name: 'karte', wert: 'x'.repeat(90_000) });
  await pause(200);

  const b = client('raum/eins', tb);
  assert.deepEqual((await b.warten('hallo')).spieler, [[id, 'carl', { x: 1 }]]);
  assert.equal((await a.warten('da')).name, 'dora');
  assert.deepEqual((await b.warten('welt')).werte, [['block:1,1', 'rot']]);
  b.schicken({ typ: 'holen', nr: 7, name: 'karte' });
  const geholt = await b.warten('geholt');
  assert.equal(geholt.nr, 7);
  assert.equal(geholt.wert.length, 90_000);
  a.schicken({ typ: 'zustand', daten: { x: 2 } });
  assert.deepEqual(await b.warten('zustand'), { typ: 'zustand', id, daten: { x: 2 } });
  a.schicken({ typ: 'ereignis', name: 'hupen', daten: 3 });
  assert.deepEqual(await b.warten('ereignis'), { typ: 'ereignis', id, name: 'hupen', daten: 3 });
  a.ws.close();
  assert.equal((await b.warten('weg')).id, id);
  b.ws.close();
});

test('der private Spielstand gehört nur einem Konto und bleibt erhalten', async () => {
  const [ta, tb] = [await neu('emil'), await neu('frida')];
  const a = client('solo', ta);
  await a.warten('bereit');
  a.schicken({ typ: 'speichern', name: 'level', wert: 5 });
  await pause(100);
  a.ws.close();
  const b = client('solo', tb);
  await b.warten('bereit');
  assert.equal(b.post.filter((p) => p.typ === 'welt').length, 0);
  b.ws.close();
  const wieder = client('solo', ta);
  assert.deepEqual((await wieder.warten('welt')).werte, [['level', 5]]);
  wieder.ws.close();
  const adresse = client('raum/solo:emil', tb);
  await adresse.zu;
  assert.equal(adresse.post.length, 0);
});

test('20 Spieler in einem Raum, der 21. wird abgewiesen', async () => {
  const token = await neu('gustav');
  const alle = Array.from({ length: 20 }, () => client('raum/voll', token));
  await Promise.all(alle.map((c) => c.warten('bereit')));
  assert.equal(await client('raum/voll', token).zu, 4001);
  // 3 Sekunden lang schicken alle 10-mal pro Sekunde ihre Position
  for (let i = 0; i < 30; i++) {
    for (const c of alle) c.schicken({ typ: 'zustand', daten: { x: i, y: i } });
    await pause(100);
  }
  await pause(300);
  for (const c of alle) assert.equal(c.post.filter((p) => p.typ === 'zustand').length, 19 * 30);
  for (const c of alle) c.ws.close();
});

test('fremde Webseiten und Nachrichtenfluten werden abgewiesen', async () => {
  const token = await neu('hugo');
  const fremd = client('raum/drei', token, 'https://boese.example');
  await fremd.zu;
  assert.equal(fremd.post.length, 0);
  const flut = client('raum/drei', token);
  await flut.warten('bereit');
  for (let i = 0; i < 200; i++) flut.schicken({ typ: 'ereignis', name: 'x' });
  assert.equal(await flut.zu, 4002);
});
