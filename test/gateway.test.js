import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { gatewayPlan, resolveDueTickets, startGatewayWorker } from '../src/services/gateway.js';
import { insertEvent, insertTicket, startTestApp } from './helpers.js';

let app;
before(async () => { app = await startTestApp(); });
after(async () => { await app.close(); });

const card = (last4) => `40000000000${String(last4).padStart(5, '0')}`;
const sample = (last4, scale) => Array.from({ length: 300 }, () => gatewayPlan(card(last4), scale));

test('F03-A3: resultado por final de cartão', () => {
  const want = { '0001': 'approved', '0002': 'declined', '0003': 'approved', '0004': 'declined', '0009': 'declined', '1234': 'declined' };
  for (const [last4, outcome] of Object.entries(want)) assert.equal(gatewayPlan(card(last4)).outcome, outcome, last4);
});

test('F03-A3: faixas de atraso (rápidos 2–5 s, lentos 30–40 s) e escala', () => {
  for (const last4 of ['0001', '0002', '0009']) {
    for (const p of sample(last4)) assert.ok(p.delayMs >= 2000 && p.delayMs <= 5000, `${last4}: ${p.delayMs}`);
  }
  for (const last4 of ['0003', '0004']) {
    for (const p of sample(last4)) assert.ok(p.delayMs >= 30000 && p.delayMs <= 40000, `${last4}: ${p.delayMs}`);
  }
  for (const p of sample('0003', 0.01)) assert.ok(p.delayMs >= 300 && p.delayMs <= 400);
  const delays = new Set(sample('0001').map((p) => p.delayMs));
  assert.ok(delays.size > 50, 'atraso uniforme, não constante');
});

test('resolveDueTickets: vencidos resolvem pelo outcome; futuros ficam pendentes', () => {
  const ev = insertEvent(app.db);
  const now = Date.now();
  const ok = insertTicket(app.db, { eventId: ev.id, gatewayOutcome: 'approved', gatewayDueAt: now - 1 });
  const no = insertTicket(app.db, { eventId: ev.id, gatewayOutcome: 'declined', gatewayDueAt: now - 1 });
  const later = insertTicket(app.db, { eventId: ev.id, gatewayOutcome: 'approved', gatewayDueAt: now + 60000 });
  assert.equal(resolveDueTickets(app.db, now), 2);
  const st = (t) => app.db.prepare('SELECT status FROM tickets WHERE id = ?').get(t.id).status;
  assert.deepEqual([st(ok), st(no), st(later)], ['confirmed', 'declined', 'pending']);
});

test('F03-A9: resposta tardia não altera cancelled/refunded (R11)', () => {
  const ev = insertEvent(app.db);
  const mk = (status, gatewayOutcome) => insertTicket(app.db, { eventId: ev.id, status, gatewayOutcome, gatewayDueAt: Date.now() - 1000 });
  const a = mk('cancelled', 'approved');
  const b = mk('refunded', 'declined');
  const c = mk('cancelled', 'declined');
  const d = mk('confirmed', 'declined'); // já confirmado também não regride
  resolveDueTickets(app.db, Date.now());
  const st = (t) => app.db.prepare('SELECT status FROM tickets WHERE id = ?').get(t.id).status;
  assert.deepEqual([st(a), st(b), st(c), st(d)], ['cancelled', 'refunded', 'cancelled', 'confirmed']);
});

test('F03-A12: novo worker resolve pendente vencido sem outra ação', async () => {
  const ev = insertEvent(app.db);
  const t = insertTicket(app.db, { eventId: ev.id, gatewayOutcome: 'approved', gatewayDueAt: Date.now() - 5000 });
  const stop = startGatewayWorker(app, { intervalMs: 20 });
  try {
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(app.db.prepare('SELECT status FROM tickets WHERE id = ?').get(t.id).status, 'confirmed');
  } finally { stop(); }
});
