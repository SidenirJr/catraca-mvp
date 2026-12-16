import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { cancelEvent } from '../src/services/cancel.js';
import { getDashboard } from '../src/services/dashboard.js';
import { resolveDueTickets } from '../src/services/gateway.js';
import { insertEvent, insertTicket, http, login, SEED, startTestApp } from './helpers.js';

let app; let web; let orgA; let orgB; let idA;
before(async () => {
  app = await startTestApp({ gatewayDelayScale: 0.05 });
  web = http(app.baseUrl);
  orgA = http(app.baseUrl, await login(app.baseUrl, SEED.orgA.email, SEED.orgA.password));
  orgB = http(app.baseUrl, await login(app.baseUrl, SEED.orgB.email, SEED.orgB.password));
  idA = app.db.prepare('SELECT id FROM users WHERE email = ?').get(SEED.orgA.email).id;
});
after(async () => { await app.close(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = (o = {}) => insertEvent(app.db, { organizerId: idA, ...o });
const fresh = (id) => app.db.prepare('SELECT * FROM events WHERE id = ?').get(id);
const dash = (id) => getDashboard(app.db, fresh(id));
// Lê os seis números exibidos na gestão.
const panel = async (client, id) => {
  const res = await client.get(`/organizer/events/${id}`);
  assert.equal(res.status, 200);
  const o = {};
  for (const k of ['confirmed', 'pending', 'checkins', 'available', 'revenue', 'refunded']) {
    o[k] = res.text.match(new RegExp(`data-testid="panel-${k}">([^<]*)<`))?.[1];
  }
  return { ...o, html: res.text };
};
async function newParticipant() {
  const email = `p${Math.random().toString(36).slice(2)}@test.local`;
  const res = await web.post('/signup', { name: 'Maria', email, password: 'senha123' });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => c.startsWith('sid='));
  return http(app.baseUrl, cookie);
}

test('F07-A1/A2/A4: contagens por status, canais misturados, check-in dentro de confirmados', () => {
  const e = ev({ capacity: 20 });
  insertTicket(app.db, { eventId: e.id, status: 'confirmed', channel: 'storefront' });
  insertTicket(app.db, { eventId: e.id, status: 'confirmed', channel: 'partner', checkedIn: 1 });
  insertTicket(app.db, { eventId: e.id, status: 'pending', channel: 'partner' });
  insertTicket(app.db, { eventId: e.id, status: 'refunded' });
  insertTicket(app.db, { eventId: e.id, status: 'declined' });
  insertTicket(app.db, { eventId: e.id, status: 'cancelled' });
  insertTicket(app.db, { eventId: ev().id, status: 'confirmed' }); // outro evento
  assert.deepEqual({ ...dash(e.id) }, {
    confirmed: 2, pending: 1, checkins: 1, available: 17, revenueCents: 20000, refunded: 1,
  });
});

test('F07-A3: receita usa o preço de cada ingresso, não o do evento; estornados fora', () => {
  const e = ev({ capacity: 10, priceCents: 99900 });
  for (const p of [10000, 10000, 15000]) insertTicket(app.db, { eventId: e.id, status: 'confirmed', priceCents: p });
  insertTicket(app.db, { eventId: e.id, status: 'refunded', priceCents: 15000 });
  insertTicket(app.db, { eventId: e.id, status: 'pending', priceCents: 15000 });
  assert.equal(dash(e.id).revenueCents, 35000);
});

test('F07-A5: evento sem ingressos zera tudo e cancelado tem 0 vagas', () => {
  const e = ev({ capacity: 4 });
  assert.deepEqual({ ...dash(e.id) }, { confirmed: 0, pending: 0, checkins: 0, available: 4, revenueCents: 0, refunded: 0 });
  assert.equal(dash(ev({ capacity: 4, status: 'cancelled' }).id).available, 0);
});

test('C01/X-09: compra pela vitrine e pela API aparece no painel HTML', async () => {
  const e = ev({ capacity: 2, priceCents: 10000, name: 'Painel C01' });
  const p = await newParticipant();
  assert.equal((await p.post(`/events/${e.id}/buy`, { cardNumber: '4000000000000001' })).status, 302);
  const api = await web.postJson(`/api/partner/events/${e.id}/purchases`,
    { buyerEmail: 'ana@example.com', cardNumber: '4000000000000001' }, { headers: { 'x-api-key': SEED.partnerKey } });
  assert.equal(api.status, 202);
  assert.equal((await panel(orgA, e.id)).pending, '2');
  await sleep(1000);
  resolveDueTickets(app.db);
  const r = await panel(orgA, e.id);
  assert.deepEqual({ ...r, html: undefined }, {
    confirmed: '2', pending: '0', checkins: '0', available: '0', revenue: 'R$ 200,00', refunded: '0', html: undefined,
  });
  for (const label of ['Confirmados', 'Pendentes', 'Check-ins', 'Vagas disponíveis', 'Receita', 'Estornados']) {
    assert.ok(r.html.includes(`${label}: <strong`), label);
  }
});

test('C02: pendente ocupa vaga; recusa devolve a vaga', async () => {
  const e = ev({ capacity: 3 });
  const t = insertTicket(app.db, { eventId: e.id, status: 'pending', gatewayOutcome: 'declined', gatewayDueAt: Date.now() + 100 });
  let r = await panel(orgA, e.id);
  assert.deepEqual([r.pending, r.available, r.revenue], ['1', '2', 'R$ 0,00']);
  resolveDueTickets(app.db, Date.now() + 1000);
  assert.equal(app.db.prepare('SELECT status FROM tickets WHERE id = ?').get(t.id).status, 'declined');
  r = await panel(orgA, e.id);
  assert.deepEqual([r.pending, r.available], ['0', '3']);
});

test('C03/X-11: check-in sobe Check-ins e mantém Confirmados', async () => {
  const e = ev({ capacity: 5 });
  const t = insertTicket(app.db, { eventId: e.id, status: 'confirmed' });
  insertTicket(app.db, { eventId: e.id, status: 'confirmed' });
  assert.deepEqual((await panel(orgA, e.id)).checkins, '0');
  assert.equal((await orgA.post(`/organizer/events/${e.id}/checkin`, { code: t.code })).status, 200);
  const r = await panel(orgA, e.id);
  assert.deepEqual([r.confirmed, r.checkins], ['2', '1']);
});

test('C04/X-10: mudar o preço entre compras soma o preço vigente de cada ingresso', async () => {
  const e = ev({ capacity: 2, priceCents: 10000 });
  const buy = async () => {
    const p = await newParticipant();
    assert.equal((await p.post(`/events/${e.id}/buy`, { cardNumber: '4000000000000001' })).status, 302);
  };
  await buy(); await buy();
  const form = (price, capacity) => ({ name: e.name, startsAt: '2099-01-01T10:00', location: 'X', capacity, price });
  assert.equal((await orgA.post(`/organizer/events/${e.id}/edit`, form('150,00', '3'))).status, 302);
  await buy();
  await sleep(1000);
  resolveDueTickets(app.db);
  const r = await panel(orgA, e.id);
  assert.deepEqual([r.confirmed, r.revenue], ['3', 'R$ 350,00']);
});

test('C05/X-12: cancelamento zera confirmados/pendentes/vagas/receita e conta estornados', async () => {
  const e = ev({ capacity: 5 });
  insertTicket(app.db, { eventId: e.id, status: 'confirmed' });
  insertTicket(app.db, { eventId: e.id, status: 'pending', gatewayDueAt: Date.now() + 60000 });
  cancelEvent(app.db, idA, e.id);
  const r = await panel(orgA, e.id);
  assert.deepEqual({ ...r, html: undefined }, {
    confirmed: '0', pending: '0', checkins: '0', available: '0', revenue: 'R$ 0,00', refunded: '1', html: undefined,
  });
});

test('C05: estornado com check-in não conta como check-in nem receita', async () => {
  const e = ev({ capacity: 5 });
  insertTicket(app.db, { eventId: e.id, status: 'confirmed', checkedIn: 1 });
  cancelEvent(app.db, idA, e.id);
  const r = await panel(orgA, e.id);
  assert.deepEqual([r.checkins, r.revenue, r.refunded], ['0', 'R$ 0,00', '1']);
});

test('F07-A6/C06: só o dono vê o painel (outro organizador 404, participante 403, anônimo /login)', async () => {
  const e = ev();
  insertTicket(app.db, { eventId: e.id, status: 'confirmed' });
  const url = `/organizer/events/${e.id}`;
  const b = await orgB.get(url);
  assert.equal(b.status, 404);
  assert.ok(!b.text.includes('panel-'));
  const p = await (await newParticipant()).get(url);
  assert.equal(p.status, 403);
  assert.ok(!p.text.includes('panel-'));
  const anon = await web.get(url);
  assert.equal(anon.status, 302);
  assert.ok(anon.location.startsWith('/login'));
});
