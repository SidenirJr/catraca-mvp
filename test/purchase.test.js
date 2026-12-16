import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { insertEvent, insertTicket, http, login, SEED, startTestApp } from './helpers.js';

let app; let web;
before(async () => {
  app = await startTestApp({ gatewayDelayScale: 0.05 }); // 0001 => ~100–225 ms; 0003/0004 => ~1,5–1,95 s (+ tick de 250 ms)
  web = http(app.baseUrl);
});
after(async () => { await app.close(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const count = () => app.db.prepare('SELECT COUNT(*) AS n FROM tickets').get().n;
async function newParticipant(name = 'Maria') {
  const email = `p${Math.random().toString(36).slice(2)}@test.local`;
  const res = await web.post('/signup', { name, email, password: 'senha123' });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => c.startsWith('sid='));
  return http(app.baseUrl, cookie);
}
const rows = (html) => [...html.matchAll(/<tr data-testid="ticket-row">([\s\S]*?)<\/tr>/g)].map((m) => ({
  html: m[1],
  status: m[1].match(/data-testid="ticket-status">([^<]*)</)[1],
  code: m[1].match(/data-testid="ticket-code">([^<]*)</)[1],
}));

test('F03-A13/C13: visitante vai ao login; organizador recebe 403', async () => {
  const ev = insertEvent(app.db);
  for (const res of [await web.get(`/events/${ev.id}/buy`), await web.post(`/events/${ev.id}/buy`, { cardNumber: '4000000000000001' })]) {
    assert.equal(res.status, 302);
    assert.ok(res.location.startsWith('/login?next='));
  }
  const org = http(app.baseUrl, await login(app.baseUrl, SEED.orgA.email, SEED.orgA.password));
  assert.equal((await org.get(`/events/${ev.id}/buy`)).status, 403);
  assert.equal((await org.post(`/events/${ev.id}/buy`, { cardNumber: '4000000000000001' })).status, 403);
  assert.equal(count(), 0);
});

test('F03-A1/A2/A8/A9 e X-02: compra 0001 => pendente => confirmado; só o dono vê', async () => {
  const ev = insertEvent(app.db, { name: 'Jazz no Porão' });
  const p = await newParticipant();
  const form = await p.get(`/events/${ev.id}/buy`);
  assert.equal(form.status, 200);
  assert.match(form.text, /name="cardNumber"/);
  assert.match(form.text, />Comprar</);
  const t0 = Date.now();
  const res = await p.post(`/events/${ev.id}/buy`, { cardNumber: '4000 0000-0000 0001' });
  assert.ok(Date.now() - t0 < 1000);
  assert.equal(res.status, 302);
  assert.equal(res.location, '/my-tickets');
  let list = rows((await p.get('/my-tickets')).text);
  assert.equal(list.length, 1);
  assert.equal(list[0].status, 'pendente');
  assert.match(list[0].html, /Jazz no Porão/);
  assert.match(list[0].code, /^[A-Z2-9]{8}$/);
  await sleep(1000);
  list = rows((await p.get('/my-tickets')).text);
  assert.equal(list[0].status, 'confirmado');
  const row = app.db.prepare('SELECT * FROM tickets WHERE event_id = ?').get(ev.id);
  assert.equal(row.channel, 'storefront');
  assert.ok(row.user_id);
  assert.equal(rows((await (await newParticipant()).get('/my-tickets')).text).length, 0);
  assert.equal((await web.get('/my-tickets')).status, 302);
});

test('F03-A3/A4: 0002 recusado libera a vaga; 0004 pendente ocupa até responder', async () => {
  const ev = insertEvent(app.db, { capacity: 1 });
  const p = await newParticipant();
  await p.post(`/events/${ev.id}/buy`, { cardNumber: '4000000000000004' });
  const other = await newParticipant();
  const full = await other.get(`/events/${ev.id}/buy`);
  assert.match(full.text, /Ingressos esgotados/);
  assert.doesNotMatch(full.text, /name="cardNumber"/);
  await sleep(2600);
  assert.equal(rows((await p.get('/my-tickets')).text)[0].status, 'recusado');
  assert.doesNotMatch((await other.get(`/events/${ev.id}/buy`)).text, /Ingressos esgotados/);
  await other.post(`/events/${ev.id}/buy`, { cardNumber: '4000000000000002' });
  await sleep(1000);
  assert.equal(rows((await other.get('/my-tickets')).text)[0].status, 'recusado');
  assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM tickets WHERE event_id = ? AND status IN ('pending','confirmed')").get(ev.id).n, 0);
});

test('F03-A5/C05: esgotado => 409 com texto e nada criado', async () => {
  const ev = insertEvent(app.db, { capacity: 1 });
  insertTicket(app.db, { eventId: ev.id, status: 'confirmed' });
  const p = await newParticipant();
  const before = count();
  const res = await p.post(`/events/${ev.id}/buy`, { cardNumber: '4000000000000001' });
  assert.equal(res.status, 409);
  assert.match(res.text, /Ingressos esgotados/);
  assert.equal(count(), before);
  assert.equal(rows((await p.get('/my-tickets')).text).length, 0);
});

test('F03-A7/C07: cartão inválido => 422 e nenhum ingresso', async () => {
  const ev = insertEvent(app.db);
  const p = await newParticipant();
  const before = count();
  for (const cardNumber of ['123', '40000000000000011', 'abcdabcdabcdabcd', '']) {
    const res = await p.post(`/events/${ev.id}/buy`, { cardNumber });
    assert.equal(res.status, 422);
    assert.match(res.text, /Número do cartão inválido: informe 16 dígitos/);
  }
  assert.equal((await p.post(`/events/${ev.id}/buy`, {})).status, 422);
  assert.equal(count(), before);
});

test('F03-A11/C11: rascunho, cancelado e inexistente => 404 "Evento não encontrado"', async () => {
  const p = await newParticipant();
  const before = count();
  for (const id of [insertEvent(app.db, { status: 'draft' }).id, insertEvent(app.db, { status: 'cancelled' }).id, 'evt_nada']) {
    for (const res of [await p.get(`/events/${id}/buy`), await p.post(`/events/${id}/buy`, { cardNumber: '4000000000000001' }),
      await p.post(`/events/${id}/buy`, { cardNumber: '1' })]) {
      assert.equal(res.status, 404);
      assert.match(res.text, /Evento não encontrado/);
    }
  }
  assert.equal(count(), before);
});

test('/my-tickets: rótulos em português para os cinco status', async () => {
  const ev = insertEvent(app.db, { name: 'Show X' });
  const p = await newParticipant();
  const userId = app.db.prepare('SELECT id FROM users ORDER BY created_at DESC, rowid DESC LIMIT 1').get().id;
  const labels = { pending: 'pendente', confirmed: 'confirmado', declined: 'recusado', cancelled: 'cancelado', refunded: 'estornado' };
  for (const status of Object.keys(labels)) insertTicket(app.db, { eventId: ev.id, userId, status, gatewayDueAt: Date.now() + 9e6 });
  const list = rows((await p.get('/my-tickets')).text);
  assert.deepEqual(list.map((r) => r.status).sort(), Object.values(labels).sort());
});
