import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { occupiedSeats } from '../src/lib/seats.js';
import { resolveDueTickets } from '../src/services/gateway.js';
import { STATUS_LABELS, getTicket, listTicketsByUser, purchaseTicket } from '../src/services/tickets.js';
import { createUser, insertEvent, startTestApp } from './helpers.js';

let app;
before(async () => { app = await startTestApp(); });
after(async () => { await app.close(); });

const GOOD = { buyerEmail: 'ana@example.com', cardNumber: '4000000000000001', channel: 'partner' };
const count = () => app.db.prepare('SELECT COUNT(*) AS n FROM tickets').get().n;

test('F03-A1: compra nasce pending, ocupa vaga, sem esperar o gateway', () => {
  const ev = insertEvent(app.db, { capacity: 2 });
  const t0 = Date.now();
  const r = purchaseTicket(app.db, { ...GOOD, eventId: ev.id }, t0, 1);
  assert.equal(r.ok, true);
  assert.equal(r.ticket.status, 'pending');
  assert.equal(r.ticket.channel, 'partner');
  assert.equal(r.ticket.user_id, null);
  assert.ok(Date.now() - t0 < 1000);
  assert.ok(r.ticket.gateway_due_at >= t0 + 2000);
  assert.equal(occupiedSeats(app.db, ev.id), 1);
  assert.equal(getTicket(app.db, r.ticket.id).code, r.ticket.code);
  assert.equal(getTicket(app.db, 'tkt_nada'), null);
});

test('F03-A4/A3: pendente ocupa vaga; recusa libera; aprovação mantém', () => {
  const ev = insertEvent(app.db, { capacity: 1 });
  const slow = purchaseTicket(app.db, { ...GOOD, eventId: ev.id, cardNumber: '4000000000000004' }, 1000, 1).ticket;
  assert.equal(purchaseTicket(app.db, { ...GOOD, eventId: ev.id }, 1000, 1).error, 'sold_out');
  resolveDueTickets(app.db, 1000 + 29999);
  assert.equal(getTicket(app.db, slow.id).status, 'pending');
  assert.equal(purchaseTicket(app.db, { ...GOOD, eventId: ev.id }, 1000, 1).error, 'sold_out');
  resolveDueTickets(app.db, 1000 + 40000);
  assert.equal(getTicket(app.db, slow.id).status, 'declined');
  const ok = purchaseTicket(app.db, { ...GOOD, eventId: ev.id }, 50000, 1).ticket;
  resolveDueTickets(app.db, 50000 + 5000);
  assert.equal(getTicket(app.db, ok.id).status, 'confirmed');
  assert.equal(occupiedSeats(app.db, ev.id), 1);
});

test('F03-A5: sem vaga => sold_out e nada é criado', () => {
  const ev = insertEvent(app.db, { capacity: 1 });
  assert.equal(purchaseTicket(app.db, { ...GOOD, eventId: ev.id }).ok, true);
  const before = count();
  assert.deepEqual(purchaseTicket(app.db, { ...GOOD, eventId: ev.id }), { ok: false, error: 'sold_out' });
  assert.equal(count(), before);
});

test('F03-A7: corpo inválido é rejeitado antes de criar ingresso', () => {
  const ev = insertEvent(app.db);
  const before = count();
  const bad = [
    { cardNumber: '123' }, { cardNumber: '40000000000000011' }, { cardNumber: 'abcdabcdabcdabcd' },
    { cardNumber: 4000000000000001 }, { cardNumber: undefined }, { buyerEmail: 'sem-arroba' },
    { buyerEmail: undefined }, { buyerEmail: 5 }, { channel: 'web' }, { channel: undefined },
  ];
  for (const o of bad) {
    assert.deepEqual(purchaseTicket(app.db, { ...GOOD, eventId: ev.id, ...o }), { ok: false, error: 'invalid_request' }, JSON.stringify(o));
  }
  assert.equal(count(), before);
});

test('ordem: invalid_request vence event_not_available, que vence sold_out', () => {
  const full = insertEvent(app.db, { capacity: 1, status: 'cancelled' });
  assert.equal(purchaseTicket(app.db, { ...GOOD, eventId: 'evt_nada', cardNumber: '1' }).error, 'invalid_request');
  assert.equal(purchaseTicket(app.db, { ...GOOD, eventId: full.id }).error, 'event_not_available');
});

test('F03-A8: 20 códigos distintos de 8 caracteres [A-Z2-9]', () => {
  const ev = insertEvent(app.db, { capacity: 20 });
  const codes = Array.from({ length: 20 }, () => purchaseTicket(app.db, { ...GOOD, eventId: ev.id }).ticket.code);
  assert.equal(new Set(codes).size, 20);
  for (const c of codes) assert.match(c, /^[A-Z2-9]{8}$/);
});

test('F03-A10: preço snapshot no ingresso', () => {
  const ev = insertEvent(app.db, { priceCents: 10000 });
  const a = purchaseTicket(app.db, { ...GOOD, eventId: ev.id }).ticket;
  app.db.prepare('UPDATE events SET price_cents = 15000 WHERE id = ?').run(ev.id);
  const b = purchaseTicket(app.db, { ...GOOD, eventId: ev.id }).ticket;
  assert.deepEqual(app.db.prepare('SELECT price_cents FROM tickets WHERE event_id = ? ORDER BY created_at, rowid').all(ev.id).map((x) => x.price_cents), [10000, 15000]);
  assert.equal(getTicket(app.db, a.id).price_cents, 10000);
  assert.equal(b.price_cents, 15000);
});

test('F03-A11: rascunho, cancelado e inexistente => event_not_available, sem ingresso', () => {
  const before = count();
  for (const id of [insertEvent(app.db, { status: 'draft' }).id, insertEvent(app.db, { status: 'cancelled' }).id, 'evt_nada', undefined]) {
    assert.deepEqual(purchaseTicket(app.db, { ...GOOD, eventId: id }), { ok: false, error: 'event_not_available' });
  }
  assert.equal(count(), before);
});

test('listTicketsByUser: só do dono, com evento, mais novos primeiro; rótulos', () => {
  const ev = insertEvent(app.db, { name: 'Jazz' });
  const u1 = createUser(app.db); const u2 = createUser(app.db);
  const mk = (u, now) => purchaseTicket(app.db, { ...GOOD, eventId: ev.id, userId: u.id, channel: 'storefront' }, now).ticket;
  const a = mk(u1, 1000); const b = mk(u1, 2000); mk(u2, 3000);
  const list = listTicketsByUser(app.db, u1.id);
  assert.deepEqual(list.map((t) => t.id), [b.id, a.id]);
  assert.equal(list[0].event_name, 'Jazz');
  assert.deepEqual(STATUS_LABELS, { pending: 'pendente', confirmed: 'confirmado', declined: 'recusado', cancelled: 'cancelado', refunded: 'estornado' });
});
