// Startet das Relay lokal und prüft es mit echten WebSockets.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { unstable_startWorker } from 'wrangler';

let worker, url;
before(async () => {
  worker = await unstable_startWorker({ config: 'wrangler.jsonc', dev: { server: { port: 0 }, persist: false } });
  url = (await worker.url).href.replace('http', 'ws');
});
after(() => worker.dispose());

async function client(raum, origin = 'http://localhost:8000') {
  const ws = new WebSocket(`${url}raum/${raum}`, { headers: { Origin: origin } });
  const post = [];
  ws.onmessage = ({ data }) => post.push(JSON.parse(data));
  const warten = async (typ) => {
    for (let i = 0; i < 100; i++) {
      const n = post.findIndex((p) => p.typ === typ);
      if (n >= 0) return post.splice(n, 1)[0];
      await new Promise((r) => setTimeout(r, 30));
    }
    throw new Error(`Keine Nachricht: ${typ}`);
  };
  return { ws, post, warten, schicken: (n) => ws.send(typeof n === 'string' ? n : JSON.stringify(n)) };
}

test('Zustand, Ereignisse, Welt und Abmelden', async () => {
  const a = await client('eins');
  const { id } = await a.warten('hallo');
  await a.warten('bereit');
  a.schicken('kein json');
  a.schicken('null');
  a.schicken({ typ: 'zustand', daten: { x: 1 } });
  a.schicken({ typ: 'speichern', name: 'block:1,1', wert: 'rot' });
  a.schicken({ typ: 'speichern', name: 'weg', wert: 1 });
  a.schicken({ typ: 'speichern', name: 'weg', wert: null });
  await new Promise((r) => setTimeout(r, 200));

  const b = await client('eins');
  assert.deepEqual((await b.warten('hallo')).spieler, [[id, { x: 1 }]]);
  assert.deepEqual((await b.warten('welt')).werte, [['block:1,1', 'rot']]);
  a.schicken({ typ: 'zustand', daten: { x: 2 } });
  assert.deepEqual(await b.warten('zustand'), { typ: 'zustand', id, daten: { x: 2 } });
  a.schicken({ typ: 'ereignis', name: 'hupen', daten: 3 });
  assert.deepEqual(await b.warten('ereignis'), { typ: 'ereignis', id, name: 'hupen', daten: 3 });

  const fremd = await client('zwei');
  assert.deepEqual((await fremd.warten('hallo')).spieler, []);
  a.ws.close();
  assert.equal((await b.warten('weg')).id, id);
  b.ws.close();
  fremd.ws.close();
});

test('fremde Webseiten und Nachrichtenfluten werden abgewiesen', async () => {
  const fremd = await client('drei', 'https://boese.example');
  await new Promise((r) => { fremd.ws.onclose = r; });
  assert.equal(fremd.post.length, 0);

  const flut = await client('drei');
  await flut.warten('bereit');
  const zu = new Promise((r) => { flut.ws.onclose = (e) => r(e.code); });
  for (let i = 0; i < 200; i++) flut.schicken({ typ: 'ereignis', name: 'x' });
  assert.equal(await zu, 4002);
});
