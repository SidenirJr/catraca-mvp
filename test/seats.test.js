import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { availableSeats, occupiedSeats } from '../src/lib/seats.js';
import { insertEvent, insertTicket, startTestApp } from './helpers.js';

let app;
before(async () => { app = await startTestApp(); });
after(async () => { await app.close(); });

test('R05: pendentes e confirmados ocupam; demais status não', () => {
  const ev = insertEvent(app.db, { capacity: 5 });
  assert.equal(availableSeats(app.db, ev), 5);
  for (const status of ['pending', 'confirmed']) insertTicket(app.db, { eventId: ev.id, status });
  for (const status of ['declined', 'cancelled', 'refunded']) insertTicket(app.db, { eventId: ev.id, status });
  assert.equal(occupiedSeats(app.db, ev.id), 2);
  assert.equal(availableSeats(app.db, ev), 3);
});

test('R05: evento cancelado tem 0 vagas e lotação cheia nunca fica negativa', () => {
  const ev = insertEvent(app.db, { capacity: 1, status: 'cancelled' });
  assert.equal(availableSeats(app.db, ev), 0);
  const full = insertEvent(app.db, { capacity: 1 });
  insertTicket(app.db, { eventId: full.id, status: 'confirmed' });
  insertTicket(app.db, { eventId: full.id, status: 'confirmed' });
  assert.equal(availableSeats(app.db, full), 0);
});
