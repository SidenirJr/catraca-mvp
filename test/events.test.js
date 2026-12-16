import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createEvent, getOwnedEvent, listEventsByOrganizer, listPublishedEvents, publishEvent, updateEvent } from '../src/services/events.js';
import { toInputValue } from '../src/lib/time.js';
import { insertEvent, insertTicket, startTestApp } from './helpers.js';

let app; let db; let orgA; let orgB;
const future = () => toInputValue(Date.now() + 30 * 86400e3);
const valid = (o = {}) => ({ name: 'Jazz', startsAt: future(), location: 'Porão', capacity: '2', price: '100,00', ...o });
const idOf = (email) => db.prepare('SELECT id FROM users WHERE email = ?').get(email).id;

before(async () => {
  app = await startTestApp(); db = app.db;
  orgA = idOf('organizador.a@catraca.test'); orgB = idOf('organizador.b@catraca.test');
});
after(async () => { await app.close(); });

test('createEvent: nasce rascunho com valores convertidos (F02-A1)', () => {
  const r = createEvent(db, orgA, valid());
  assert.equal(r.ok, true);
  assert.equal(r.event.status, 'draft');
  assert.equal(r.event.price_cents, 10000);
  assert.equal(r.event.capacity, 2);
  assert.equal(r.event.organizer_id, orgA);
});

test('createEvent: rejeita entradas inválidas e não cria nada (F02-A2)', () => {
  const before = listEventsByOrganizer(db, orgA).length;
  const cases = {
    startsAt: [toInputValue(Date.now() - 86400e3), '', 'ontem'],
    capacity: ['0', '1.5', '-1', 'abc', '', '2e3'],
    price: ['0', '0,00', 'abc', '-5', ''],
    name: ['', '   '],
    location: [''],
  };
  for (const [field, values] of Object.entries(cases)) {
    for (const v of values) {
      const r = createEvent(db, orgA, valid({ [field]: v }));
      assert.equal(r.ok, false, `${field}=${JSON.stringify(v)}`);
      assert.ok(r.errors[field], `${field}=${JSON.stringify(v)}`);
    }
  }
  assert.equal(listEventsByOrganizer(db, orgA).length, before);
});

test('updateEvent: data no passado rejeitada na edição (F02-A2)', () => {
  const ev = createEvent(db, orgA, valid()).event;
  const r = updateEvent(db, orgA, ev.id, valid({ startsAt: toInputValue(Date.now() - 86400e3) }));
  assert.equal(r.ok, false);
  assert.ok(r.errors.startsAt);
});

test('updateEvent: reduzir abaixo das ocupadas rejeitado, aumentar aceito (F02-A5)', () => {
  const ev = insertEvent(db, { organizerId: orgA, capacity: 2, status: 'published' });
  insertTicket(db, { eventId: ev.id, status: 'pending' });
  insertTicket(db, { eventId: ev.id, status: 'confirmed' });
  insertTicket(db, { eventId: ev.id, status: 'declined' }); // não ocupa
  const low = updateEvent(db, orgA, ev.id, valid({ capacity: '1' }));
  assert.equal(low.ok, false);
  assert.match(low.errors.capacity, /menor que as vagas ocupadas/);
  assert.equal(updateEvent(db, orgA, ev.id, valid({ capacity: '2' })).ok, true);
  assert.equal(updateEvent(db, orgA, ev.id, valid({ capacity: '3' })).event.capacity, 3);
});

test('updateEvent: preço novo não altera ingressos antigos (F02-A6)', () => {
  const ev = insertEvent(db, { organizerId: orgA, priceCents: 10000 });
  const t = insertTicket(db, { eventId: ev.id, status: 'confirmed', priceCents: 10000 });
  const r = updateEvent(db, orgA, ev.id, valid({ price: '150,00' }));
  assert.equal(r.event.price_cents, 15000);
  assert.equal(db.prepare('SELECT price_cents FROM tickets WHERE id = ?').get(t.id).price_cents, 10000);
});

test('publishEvent: draft→published, repetir e cancelado rejeitados (F02-A3, A10)', () => {
  const ev = createEvent(db, orgA, valid()).event;
  assert.equal(publishEvent(db, orgA, ev.id).event.status, 'published');
  assert.equal(publishEvent(db, orgA, ev.id).code, 'already_published');
  assert.ok(listPublishedEvents(db).some((e) => e.id === ev.id));
  assert.equal(publishEvent(db, orgB, ev.id).code, 'not_found');
});

test('cancelado: updateEvent e publishEvent rejeitam, nada muda (F02-A10)', () => {
  const ev = insertEvent(db, { organizerId: orgA, status: 'cancelled', name: 'Original' });
  assert.equal(updateEvent(db, orgA, ev.id, valid()).code, 'cancelled');
  assert.equal(publishEvent(db, orgA, ev.id).code, 'cancelled');
  const draftCancelled = insertEvent(db, { organizerId: orgA, status: 'cancelled' });
  assert.equal(publishEvent(db, orgA, draftCancelled.id).code, 'cancelled');
  assert.equal(getOwnedEvent(db, orgA, ev.id).name, 'Original');
  assert.equal(getOwnedEvent(db, orgA, ev.id).status, 'cancelled');
  assert.ok(!listPublishedEvents(db).some((e) => e.id === ev.id));
});

test('serviços de outro organizador: not_found (F02-A7)', () => {
  const ev = insertEvent(db, { organizerId: orgA, name: 'Do A' });
  assert.equal(updateEvent(db, orgB, ev.id, valid()).code, 'not_found');
  assert.equal(getOwnedEvent(db, orgB, ev.id), null);
  assert.ok(!listEventsByOrganizer(db, orgB).some((e) => e.id === ev.id));
  assert.equal(getOwnedEvent(db, orgA, ev.id).name, 'Do A');
});
