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

test('HTTP: dono libera, repete, pendente, recusado, inexistente, minúsculas (C01/F05-A1/A2)', async () => {
  const ev = evt();
  const t = tkt(ev.id);
  const r1 = await go(A, ev.id, t.code);
  assert.equal(r1.status, 200);
  assert.equal(result(r1.text), MSG.ok);
  assert.equal(result((await go(A, ev.id, t.code)).text), MSG.used);
  assert.equal(result((await go(A, ev.id, tkt(ev.id, { status: 'pending' }).code)).text), MSG.notConfirmed);
  assert.equal(result((await go(A, ev.id, tkt(ev.id, { status: 'declined' }).code)).text), MSG.notConfirmed);
  assert.equal(result((await go(A, ev.id, 'ZZZZZZZZ')).text), MSG.invalid);
  assert.equal(result((await go(A, ev.id, tkt(ev.id).code.toLowerCase())).text), MSG.ok);
  assert.equal(getTicket(app.db, t.id).checked_in, 1);
});

test('HTTP: código de outro evento do mesmo organizador é inválido (C02/F05-A3)', async () => {
  const ev = evt(); const other = evt();
  const t = tkt(other.id);
  assert.equal(result((await go(A, ev.id, t.code)).text), MSG.invalid);
  assert.equal(getTicket(app.db, t.id).checked_in, 0);
});

test('HTTP: evento cancelado mantém o campo e vale a ordem (C03)', async () => {
  const ev = evt({ status: 'cancelled' });
  const t = tkt(ev.id, { status: 'refunded' });
  const r = await go(A, ev.id, t.code);
  assert.equal(result(r.text), MSG.cancelled);
  assert.match((await A.get(`/organizer/events/${ev.id}`)).text, /data-testid="checkin-code"/);
  assert.equal(result((await go(A, ev.id, 'NAOEXISTE')).text), MSG.invalid);
  assert.equal(getTicket(app.db, t.id).checked_in, 0);
});

test('10 check-ins simultâneos do mesmo código: só um libera (C04/F05-A2)', async () => {
  const ev = evt();
  const t = tkt(ev.id);
  const rs = await Promise.all(Array.from({ length: 10 }, () => go(A, ev.id, t.code)));
  const msgs = rs.map((r) => result(r.text));
  assert.equal(msgs.filter((m) => m === MSG.ok).length, 1);
  assert.equal(msgs.filter((m) => m === MSG.used).length, 9);
});

test('serviço: corrida entre conexões distintas libera só uma (R10)', async () => {
  const { openDb } = await import('../src/db.js');
  const ev = evt();
  const t = tkt(ev.id);
  const dbs = Array.from({ length: 5 }, () => openDb(app.config.dbPath));
  try {
    const msgs = await Promise.all(dbs.map(async (d) => checkIn(d, { eventId: ev.id, code: t.code }).message));
    assert.equal(msgs.filter((m) => m === MSG.ok).length, 1);
  } finally { dbs.forEach((d) => d.close()); }
});

test('outro organizador: 404 sem dados e sem alterar estado (C05/F05-A4)', async () => {
  const ev = evt();
  const t = tkt(ev.id);
  const r = await go(B, ev.id, t.code);
  assert.equal(r.status, 404);
  assert.ok(!r.text.includes(MSG.ok));
  assert.ok(!r.text.includes(ev.name));
  assert.equal(getTicket(app.db, t.id).checked_in, 0);
  assert.equal((await go(B, 'evt_inexistente', t.code)).status, 404);
  assert.equal(result((await go(A, ev.id, t.code)).text), MSG.ok);
});

test('seção na gestão do dono; B 404; participante 403; visitante vai ao login (C08/X-05)', async () => {
  const ev = evt();
  const page = await A.get(`/organizer/events/${ev.id}`);
  assert.match(page.text, /data-testid="checkin-code"/);
  assert.match(page.text, /Fazer check-in/);
  assert.ok(!page.text.includes('data-testid="checkin-result"'));
  assert.equal((await B.get(`/organizer/events/${ev.id}`)).status, 404);
  assert.equal((await P.get(`/organizer/events/${ev.id}`)).status, 403);
  assert.equal((await go(P, ev.id, 'X')).status, 403);
  assert.equal((await go(http(app.baseUrl), ev.id, 'X')).status, 302);
});

test('check-in não altera status e grava checked_in, base do checkedIn da API (C06/F05-A5)', async () => {
  const ev = evt();
  const t = tkt(ev.id);
  await go(A, ev.id, t.code);
  const row = getTicket(app.db, t.id);
  assert.equal(row.status, 'confirmed');
  assert.equal(row.checked_in, 1);
  assert.ok(row.checked_in_at > 0);
});

test('X-06: ingressos da vitrine e de parceiro; pendente lento não passa (C07)', async () => {
  const ev = evt({ capacity: 10 });
  const buy = (card, channel, userId = null) => purchaseTicket(app.db, {
    eventId: ev.id, buyerEmail: 'c@test.local', cardNumber: card, channel, userId,
  }, Date.now(), 0.05).ticket;
  const user = createUser(app.db).id;
  const web = buy('4000000000000001', 'storefront', user);
  const partner = buy('4000000000000001', 'partner');
  const slow = buy('4000000000000003', 'partner');
  await sleep(900);
  assert.equal(getTicket(app.db, web.id).status, 'confirmed');
  assert.equal(result((await go(A, ev.id, web.code)).text), MSG.ok);
  assert.equal(result((await go(A, ev.id, partner.code)).text), MSG.ok);
  assert.equal(getTicket(app.db, slow.id).status, 'pending');
  assert.equal(result((await go(A, ev.id, slow.code)).text), MSG.notConfirmed);
});
