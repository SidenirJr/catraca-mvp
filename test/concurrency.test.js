import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Worker } from 'node:worker_threads';
import { occupiedSeats } from '../src/lib/seats.js';
import { insertEvent, startTestApp } from './helpers.js';

let app;
before(async () => { app = await startTestApp(); });
after(async () => { await app.close(); });

const THREADS = 10;
const PER_THREAD = 3; // 30 tentativas por rodada
const ROUNDS = 2;

// Cada thread abre a SUA conexão ao mesmo arquivo (openDb) e espera a largada numa barreira compartilhada.
const WORKER_SRC = `
const { workerData, parentPort } = require('node:worker_threads');
(async () => {
  const { openDb } = await import(workerData.dbUrl);
  const { purchaseTicket } = await import(workerData.ticketsUrl);
  const db = openDb(workerData.dbPath);
  const flag = new Int32Array(workerData.barrier);
  parentPort.postMessage('ready');
  Atomics.wait(flag, 0, 0);
  const out = [];
  for (let i = 0; i < workerData.n; i++) {
    const r = purchaseTicket(db, { eventId: workerData.eventId, buyerEmail: 'c@example.com',
      cardNumber: '4000000000000003', channel: 'partner' }, Date.now(), 1);
    out.push(r.ok ? 'ok' : r.error);
  }
  db.close();
  parentPort.postMessage(out);
})().catch((e) => parentPort.postMessage({ crash: String(e.stack || e) }));
`;

function round(eventId) {
  const barrier = new SharedArrayBuffer(4);
  let ready = 0;
  const results = [];
  return new Promise((resolve, reject) => {
    const workers = Array.from({ length: THREADS }, () => {
      const w = new Worker(WORKER_SRC, {
        eval: true,
        workerData: {
          dbPath: app.config.dbPath, eventId, barrier, n: PER_THREAD,
          dbUrl: new URL('../src/db.js', import.meta.url).href,
          ticketsUrl: new URL('../src/services/tickets.js', import.meta.url).href,
        },
      });
      w.on('error', reject);
      w.on('message', (m) => {
        if (m === 'ready') {
          if (++ready === THREADS) { Atomics.store(new Int32Array(barrier), 0, 1); Atomics.notify(new Int32Array(barrier), 0); }
        } else if (m.crash) reject(new Error(m.crash));
        else if (results.push(...m) === THREADS * PER_THREAD) resolve(results);
      });
      return w;
    });
    void workers;
  });
}

test('F03-A6/R07: 30 compras em 10 conexões distintas, lotação 5, em 2 rodadas => 5 ok e 25 sold_out', async () => {
  for (let i = 0; i < ROUNDS; i++) {
    const ev = insertEvent(app.db, { capacity: 5 });
    const results = await round(ev.id);
    const tally = results.reduce((a, r) => ({ ...a, [r]: (a[r] || 0) + 1 }), {});
    assert.deepEqual(tally, { ok: 5, sold_out: 25 }, `rodada ${i + 1}`);
    assert.equal(occupiedSeats(app.db, ev.id), 5);
    assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM tickets WHERE event_id = ?').get(ev.id).n, 5);
  }
});
