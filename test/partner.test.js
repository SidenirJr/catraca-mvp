import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { insertEvent, insertTicket, http, login, SEED, startTestApp } from './helpers.js';

let app; let web;
before(async () => {
  app = await startTestApp({ gatewayDelayScale: 0.05 });
  web = http(app.baseUrl);
});
after(async () => { await app.close(); });

const KEY = { 'x-api-key': SEED.partnerKey };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (p, headers = KEY) => web.get(`/api/partner${p}`, { headers });
const buy = (eventId, body, headers = KEY) => web.postJson(`/api/partner/events/${eventId}/purchases`, body, { headers });
const OK = { buyerEmail: 'ana@example.com', cardNumber: '4000000000000001' };
const json = (r) => JSON.parse(r.text);
const raw = (path, body, headers = KEY) => fetch(app.baseUrl + path, { method: 'POST', headers, body })
  .then(async (r) => ({ status: r.status, body: await r.json() }));

test('F04-A1/C01: sem chave ou chave errada => 401 nas 3 rotas (e em rota inexistente)', async () => {
  const ev = insertEvent(app.db);
  const calls = [
    (h) => get('/events', h),
    (h) => get('/tickets/tkt_x', h),
    (h) => buy(ev.id, OK, h),
    (h) => get('/nada', h),
  ];
  for (const call of calls) {
    for (const h of [{}, { 'x-api-key': 'errada' }, { 'x-api-key': '' }]) {
      const res = await call(h);
      assert.equal(res.status, 401);
      assert.equal(res.text, '{"error":"unauthorized"}');
    }
  }
  // chave vem antes da validação do corpo: JSON malformado sem chave continua 401
  const bad = await raw(`/api/partner/events/${ev.id}/purchases`, '{oops', { 'content-type': 'application/json' });
  assert.equal(bad.status, 401);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM tickets WHERE event_id = ?').get(ev.id).n, 0);
});

test('F04-A2/X-03/C02/C09: lista só publicados não cancelados, com o formato do contrato', async () => {
  const pub = insertEvent(app.db, { name: 'Jazz no Porão', capacity: 2, priceCents: 10000 });
  const draft = insertEvent(app.db, { status: 'draft' });
  const cancelled = insertEvent(app.db, { status: 'cancelled' });
  const res = await get('/events');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /json/);
  const list = json(res);
  const ids = list.map((e) => e.id);
  assert.ok(ids.includes(pub.id));
  assert.ok(!ids.includes(draft.id) && !ids.includes(cancelled.id));
  const e = list.find((x) => x.id === pub.id);
  assert.deepEqual(Object.keys(e), ['id', 'name', 'startsAt', 'priceCents', 'availableSeats']);
  assert.equal(e.name, 'Jazz no Porão');
  assert.equal(e.priceCents, 10000);
  assert.equal(e.availableSeats, 2);
  assert.match(e.startsAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-03:00$/);
  // X-03: edição de lotação/preço reflete
  app.db.prepare('UPDATE events SET capacity = 3, price_cents = 15000 WHERE id = ?').run(pub.id);
  const e2 = json(await get('/events')).find((x) => x.id === pub.id);
  assert.equal(e2.availableSeats, 3);
  assert.equal(e2.priceCents, 15000);
});

test('F04-A3/A7/X-04/C03/C07: compra => 202 pending, ocupa vaga, sem user_id, não aparece em Meus ingressos', async () => {
  const ev = insertEvent(app.db, { capacity: 2 });
  const res = await buy(ev.id, OK);
  assert.equal(res.status, 202);
  const b = json(res);
  assert.deepEqual(Object.keys(b), ['ticketId', 'code', 'status']);
  assert.match(b.ticketId, /^tkt_/);
  assert.match(b.code, /^[A-Z0-9]{8}$/);
  assert.equal(b.status, 'pending');
  assert.equal(json(await get('/events')).find((x) => x.id === ev.id).availableSeats, 1);
  const row = app.db.prepare('SELECT * FROM tickets WHERE id = ?').get(b.ticketId);
  assert.equal(row.user_id, null);
  assert.equal(row.channel, 'partner');
  assert.equal(row.buyer_email, 'ana@example.com');
  const part = http(app.baseUrl, await login(app.baseUrl, SEED.participant.email, SEED.participant.password));
  const mine = await part.get('/my-tickets');
  assert.ok(!mine.text.includes(b.code));
});

test('F04-A4/C04: ordem dos erros 422 > 404 > 409', async () => {
  const ev = insertEvent(app.db, { capacity: 1 });
  const draft = insertEvent(app.db, { status: 'draft' });
  const cancelled = insertEvent(app.db, { status: 'cancelled' });
  const url = (id) => `/api/partner/events/${id}/purchases`;
  const JH = { ...KEY, 'content-type': 'application/json' };
  const inv = { status: 422, error: 'invalid_request' };
  const check = async (res, exp) => { assert.equal(res.status, exp.status); assert.deepEqual(json(res), { error: exp.error }); };
  // corpo inválido
  for (const body of [{}, { buyerEmail: 'abc', cardNumber: OK.cardNumber }, { buyerEmail: 'a@b.co', cardNumber: '123' },
    { buyerEmail: 'a@b.co' }, { cardNumber: OK.cardNumber }, { buyerEmail: 1, cardNumber: 2 },
    { buyerEmail: 'a@b.co', cardNumber: '400000000000000A' }, { buyerEmail: 'a@b.co', cardNumber: '40000000000000011' }]) {
    await check(await buy(ev.id, body), inv);
  }
  // JSON malformado, ausente, não objeto, tipo de conteúdo errado
  for (const [body, h] of [['{oops', JH], ['', JH], ['"texto"', JH], ['42', JH], ['null', JH], ['[]', JH],
    [JSON.stringify(OK), { ...KEY, 'content-type': 'text/plain' }], [undefined, KEY]]) {
    const r = await raw(url(ev.id), body, h);
    assert.deepEqual([r.status, r.body], [422, { error: 'invalid_request' }], String(body));
  }
  // evento indisponível
  await check(await buy('evt_nope', OK), { status: 404, error: 'event_not_available' });
  await check(await buy(draft.id, OK), { status: 404, error: 'event_not_available' });
  await check(await buy(cancelled.id, OK), { status: 404, error: 'event_not_available' });
  // 409 só com corpo válido e evento ok; inválido tem precedência
  assert.equal((await buy(ev.id, OK)).status, 202);
  await check(await buy(ev.id, OK), { status: 409, error: 'sold_out' });
  await check(await buy(ev.id, {}), inv);
  await check(await buy('evt_nope', {}), inv);
  await check(await buy(draft.id, {}), inv);
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM tickets WHERE event_id IN (?,?,?)').get(draft.id, cancelled.id, 'evt_nope').n, 0);
});

test('F04-A5/C05: consulta de ingresso por qualquer canal, checkedIn e 404', async () => {
  const ev = insertEvent(app.db);
  const b = json(await buy(ev.id, OK));
  const res = await get(`/tickets/${b.ticketId}`);
  assert.equal(res.status, 200);
  assert.deepEqual(json(res), { ticketId: b.ticketId, code: b.code, eventId: ev.id, status: 'pending', checkedIn: false });
  // ingresso da vitrine
  const part = await login(app.baseUrl, SEED.participant.email, SEED.participant.password);
  const user = app.db.prepare('SELECT id FROM users WHERE email = ?').get(SEED.participant.email);
  const store = insertTicket(app.db, { eventId: ev.id, userId: user.id, channel: 'storefront', status: 'confirmed', checkedIn: 1 });
  void part;
  assert.deepEqual(json(await get(`/tickets/${store.id}`)),
    { ticketId: store.id, code: store.code, eventId: ev.id, status: 'confirmed', checkedIn: true });
  const nope = await get('/tickets/tkt_nope');
  assert.equal(nope.status, 404);
  assert.equal(nope.text, '{"error":"ticket_not_found"}');
});

test('F04-X-04/C08: gateway confirma (0001) e recusa (0004) e a vaga volta', async () => {
  const ev = insertEvent(app.db, { capacity: 2 });
  const ok = json(await buy(ev.id, OK));
  const no = json(await buy(ev.id, { ...OK, cardNumber: '4000000000000004' }));
  assert.equal(json(await get('/events')).find((x) => x.id === ev.id).availableSeats, 0);
  const until = async (id, status) => {
    for (let i = 0; i < 60; i++) {
      if (json(await get(`/tickets/${id}`)).status === status) return;
      await sleep(100);
    }
    assert.fail(`ingresso ${id} não chegou a ${status}`);
  };
  await until(ok.ticketId, 'confirmed');
  await until(no.ticketId, 'declined');
  assert.equal(json(await get('/events')).find((x) => x.id === ev.id).availableSeats, 1);
});

test('F04-A6/C06: 30 compras HTTP simultâneas em evento de lotação 5 => 5x202 e 25x409 (2 rodadas)', async () => {
  for (let round = 0; round < 2; round++) {
    const ev = insertEvent(app.db, { capacity: 5 });
    const codes = await Promise.all(Array.from({ length: 30 }, () => buy(ev.id, { ...OK, cardNumber: '4000000000000003' }).then((r) => r.status)));
    assert.equal(codes.filter((c) => c === 202).length, 5, `rodada ${round}: ${codes}`);
    assert.equal(codes.filter((c) => c === 409).length, 25, `rodada ${round}: ${codes}`);
    assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM tickets WHERE event_id = ? AND status IN ('pending','confirmed')").get(ev.id).n, 5);
  }
});
