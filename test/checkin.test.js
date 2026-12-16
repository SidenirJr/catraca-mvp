import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { checkIn } from '../src/services/checkin.js';
import { getTicket, purchaseTicket } from '../src/services/tickets.js';
import { createUser, http, insertEvent, insertTicket, login, SEED, startTestApp } from './helpers.js';

let app; let A; let B; let P; let idB;
const MSG = {
  invalid: 'Ingresso inválido para este evento', cancelled: 'Evento cancelado',
  notConfirmed: 'Ingresso não confirmado', used: 'Ingresso já utilizado', ok: 'Entrada liberada',
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const result = (html) => html.match(/data-testid="checkin-result">([^<]*)</)?.[1];
const go = async (client, eventId, code) => client.post(`/organizer/events/${eventId}/checkin`, { code });

before(async () => {
  app = await startTestApp({ gatewayDelayScale: 0.05 });
  A = http(app.baseUrl, await login(app.baseUrl, SEED.orgA.email, SEED.orgA.password));
  B = http(app.baseUrl, await login(app.baseUrl, SEED.orgB.email, SEED.orgB.password));
  P = http(app.baseUrl, await login(app.baseUrl, SEED.participant.email, SEED.participant.password));
  idB = app.db.prepare('SELECT id FROM users WHERE email = ?').get(SEED.orgB.email).id;
});
after(async () => { await app.close(); });

const evt = (o) => insertEvent(app.db, o);
const tkt = (eventId, o = {}) => insertTicket(app.db, { eventId, status: 'confirmed', ...o });

test('serviço: cada mensagem de R10 (F05-A1/A3)', () => {
  const ev = evt();
  const ok = tkt(ev.id);
  assert.deepEqual(checkIn(app.db, { eventId: ev.id, code: ok.code }), { ok: true, message: MSG.ok });
  assert.equal(checkIn(app.db, { eventId: ev.id, code: ok.code }).message, MSG.used);
  assert.equal(checkIn(app.db, { eventId: ev.id, code: tkt(ev.id, { status: 'pending' }).code }).message, MSG.notConfirmed);
  assert.equal(checkIn(app.db, { eventId: ev.id, code: tkt(ev.id, { status: 'declined' }).code }).message, MSG.notConfirmed);
  assert.equal(checkIn(app.db, { eventId: ev.id, code: 'ZZZZZZZZ' }).message, MSG.invalid);
  assert.equal(checkIn(app.db, { eventId: ev.id, code: undefined }).message, MSG.invalid);
  assert.equal(checkIn(app.db, { eventId: ev.id, code: tkt(evt().id).code }).message, MSG.invalid);
});

test('serviço: normaliza o código (trim + maiúsculas) e grava checked_in_at sem mudar status', () => {
  const ev = evt();
  const t = tkt(ev.id);
  assert.equal(checkIn(app.db, { eventId: ev.id, code: `  ${t.code.toLowerCase()} ` }, 1234).message, MSG.ok);
  const after = getTicket(app.db, t.id);
  assert.equal(after.checked_in, 1);
  assert.equal(after.checked_in_at, 1234);
  assert.equal(after.status, 'confirmed');
});

test('serviço: ordem inválido > cancelado > não confirmado > usado (F05-A1)', () => {
  const ev = evt({ status: 'cancelled' });
  const refunded = tkt(ev.id, { status: 'refunded' });
  const used = tkt(ev.id, { checkedIn: 1 });
  assert.equal(checkIn(app.db, { eventId: ev.id, code: refunded.code }).message, MSG.cancelled);
  assert.equal(checkIn(app.db, { eventId: ev.id, code: used.code }).message, MSG.cancelled);
  assert.equal(checkIn(app.db, { eventId: ev.id, code: tkt(ev.id).code }).message, MSG.cancelled);
  assert.equal(checkIn(app.db, { eventId: ev.id, code: 'ZZZZZZZZ' }).message, MSG.invalid);
  const other = evt({ status: 'cancelled' });
  assert.equal(checkIn(app.db, { eventId: ev.id, code: tkt(other.id).code }).message, MSG.invalid);
  assert.equal(getTicket(app.db, refunded.id).checked_in, 0);
  // não confirmado vence usado (checked_in=1 em ingresso pendente)
  const ev2 = evt();
  assert.equal(checkIn(app.db, { eventId: ev2.id, code: tkt(ev2.id, { status: 'pending', checkedIn: 1 }).code }).message, MSG.notConfirmed);
});
